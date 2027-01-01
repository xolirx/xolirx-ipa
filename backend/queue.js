const fs = require("fs");
const path = require("path");
const { app } = require("electron");
const settings = require("./settings");
const ipatool = require("./ipatool");
const library = require("./library");
const device = require("./device");
const throttle = require("./throttle");
const logger = require("./logger");

const MAX_ATTEMPTS = 3;
const RETRY_BASE_MS = 1600;
const EMIT_INTERVAL = 160;
const SAVE_INTERVAL = 4000;

let jobs = [];
let seq = 0;
let activeCount = 0;
let initialized = false;
let shuttingDown = false;
let emitStateFn = () => {};
let emitLineFn = () => {};
let emitEventFn = () => {};
let lastEmitAt = 0;
let emitTimer = null;
let lastSaveAt = 0;
let saveTimer = null;
const retryTimers = new Map();
const lineAt = new Map();

function filePath() {
  return path.join(app.getPath("userData"), "queue.json");
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function trimText(value, n = 300) {
  const s = String(value == null ? "" : value).replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

function publicJob(job) {
  return {
    id: job.id,
    appId: job.appId,
    bundle: job.bundle || "",
    name: job.name || "",
    version: job.version || "",
    versionId: job.versionId || "",
    purchase: !!job.purchase,
    status: job.status,
    progress: Number(job.progress) || 0,
    loaded: Number(job.loaded) || 0,
    total: Number(job.total) || 0,
    speed: Number(job.speed) || 0,
    eta: Number(job.eta) || 0,
    attempts: Number(job.attempts) || 0,
    maxAttempts: MAX_ATTEMPTS,
    error: job.error || "",
    needsAuth: !!job.needsAuth,
    file: job.file || "",
    size: Number(job.size) || 0,
    createdAt: Number(job.createdAt) || 0,
    startedAt: Number(job.startedAt) || 0,
    finishedAt: Number(job.finishedAt) || 0,
    installing: !!job.installing,
    installed: !!job.installed,
    installError: job.installError || "",
    installLine: job.installLine || "",
    targetUdid: job.targetUdid || "",
    deviceName: job.deviceName || "",
    deleted: !!job.deleted,
    retrying: Number(job.attempts) > 0 && job.status === "queued" && !!job.error
  };
}

function getState() {
  const s = settings.load();
  return {
    jobs: jobs.filter((j) => !j._removed).map(publicJob),
    active: activeCount,
    maxParallel: clamp(Number(s.maxParallel) || 2, 1, 4),
    speedLimitKBps: Math.max(0, Number(s.speedLimitKBps) || 0)
  };
}

function emitState(force = false) {
  const now = Date.now();
  if (!force && now - lastEmitAt < EMIT_INTERVAL) {
    if (!emitTimer) {
      emitTimer = setTimeout(() => {
        emitTimer = null;
        emitState(true);
      }, EMIT_INTERVAL);
    }
    return;
  }
  lastEmitAt = now;
  try { emitStateFn(getState()); } catch { }
}

function serializable(job) {
  const out = {};
  for (const key of Object.keys(job)) {
    if (key.startsWith("_")) continue;
    out[key] = job[key];
  }
  return out;
}

function saveNow() {
  try {
    const file = filePath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const data = { v: 1, jobs: jobs.filter((j) => !j._removed).map(serializable) };
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(tmp, file);
    lastSaveAt = Date.now();
  } catch { }
}

function saveSoon(force = false) {
  const now = Date.now();
  if (force) {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    saveNow();
    return;
  }
  if (now - lastSaveAt >= SAVE_INTERVAL) {
    saveNow();
    return;
  }
  if (!saveTimer) {
    saveTimer = setTimeout(() => {
      saveTimer = null;
      saveNow();
    }, SAVE_INTERVAL);
  }
}

function findJob(id) {
  return jobs.find((j) => j.id === String(id || ""));
}

function maxParallel() {
  return clamp(Number(settings.load().maxParallel) || 2, 1, 4);
}

function clearRetry(id) {
  const t = retryTimers.get(id);
  if (t) {
    clearTimeout(t);
    retryTimers.delete(id);
  }
}

function init(opts = {}) {
  if (initialized) return;
  initialized = true;
  emitStateFn = typeof opts.onState === "function" ? opts.onState : () => {};
  emitLineFn = typeof opts.onInstallLine === "function" ? opts.onInstallLine : () => {};
  emitEventFn = typeof opts.onEvent === "function" ? opts.onEvent : () => {};
  try {
    const raw = JSON.parse(fs.readFileSync(filePath(), "utf8"));
    const list = raw && Array.isArray(raw.jobs) ? raw.jobs : [];
    for (const item of list) {
      if (!item || !item.id || !item.appId) continue;
      const job = {
        id: String(item.id),
        appId: Number(item.appId) || 0,
        bundle: String(item.bundle || ""),
        name: String(item.name || ""),
        version: String(item.version || ""),
        versionId: String(item.versionId || ""),
        purchase: !!item.purchase,
        status: "paused",
        progress: clamp(Number(item.progress) || 0, 0, 100),
        loaded: Number(item.loaded) || 0,
        total: Number(item.total) || 0,
        sizeHint: Number(item.sizeHint) || 0,
        speed: 0,
        eta: 0,
        attempts: Number(item.attempts) || 0,
        error: "",
        needsAuth: false,
        file: String(item.file || ""),
        size: Number(item.size) || 0,
        createdAt: Number(item.createdAt) || Date.now(),
        startedAt: Number(item.startedAt) || 0,
        finishedAt: Number(item.finishedAt) || 0,
        installing: false,
        installed: !!item.installed,
        installError: String(item.installError || ""),
        installLine: "",
        installJobId: "",
        targetUdid: String(item.targetUdid || ""),
        deviceName: String(item.deviceName || ""),
        deleted: !!item.deleted,
        jobId: "",
        _cancelReason: "",
        _removed: false
      };
      if (item.status === "done") {
        job.status = "done";
        job.progress = 100;
      } else if (item.status === "error") {
        job.status = "error";
        job.error = String(item.error || "");
      } else if (item.status === "queued") {
        job.status = "queued";
        job.progress = 0;
        job.loaded = 0;
        job.attempts = 0;
        job.error = "";
      } else {
        job.status = "paused";
        job.error = "";
      }
      jobs.push(job);
    }
  } catch { }
  jobs.sort((a, b) => a.createdAt - b.createdAt);
  emitState(true);
  pump();
}

function outputFor(job) {
  return library.outputPath(job.name, job.appId, job.version);
}

function isAuthError(res) {
  const text = String((res && (res.error || res.text)) || "");
  return /not\s+(logged|signed)\s+in|not\s+authenticated|auth.*(required|failed|expired)|login|no\s+account|unauthor/i.test(text);
}

function candidateFile(output, startedAt) {
  if (output && fs.existsSync(output)) return output;
  try {
    const dir = path.dirname(output);
    const taken = new Set(jobs.filter((j) => j !== null && j.file).map((j) => path.resolve(j.file)));
    const found = fs.readdirSync(dir)
      .filter((f) => /\.ipa$/i.test(f))
      .map((f) => path.join(dir, f))
      .filter((f) => !taken.has(path.resolve(f)))
      .map((f) => {
        let mtime = 0;
        try { mtime = fs.statSync(f).mtimeMs; } catch { }
        return { f, mtime };
      })
      .filter((x) => x.mtime >= startedAt - 3000)
      .sort((a, b) => b.mtime - a.mtime);
    if (found.length) return found[0].f;
  } catch { }
  return "";
}

function pump() {
  if (!initialized || shuttingDown) return;
  const limit = maxParallel();
  while (activeCount < limit) {
    const next = jobs
      .filter((j) => j.status === "queued" && !j._removed && !retryTimers.has(j.id))
      .sort((a, b) => a.createdAt - b.createdAt)[0];
    if (!next) break;
    runJob(next);
  }
}

async function runJob(job) {
  activeCount += 1;
  const jobId = `qjob-${job.id}-${Date.now()}`;
  job.jobId = jobId;
  job._cancelReason = "";
  job.status = "downloading";
  job.attempts = (Number(job.attempts) || 0) + 1;
  job.error = "";
  job.needsAuth = false;
  job.progress = 0;
  job.loaded = 0;
  job.total = Number(job.sizeHint) || 0;
  job.speed = 0;
  job.eta = 0;
  job.startedAt = Date.now();
  job.finishedAt = 0;
  emitState(true);
  saveSoon(true);

  let output = "";
  let res = null;
  try {
    const auth = await ipatool.authInfo();
    if (job._removed || job._cancelReason === "pause" || shuttingDown) {
      job.jobId = "";
      activeCount = Math.max(0, activeCount - 1);
      if (!job._removed) {
        job._cancelReason = "";
        job.status = "paused";
        job.speed = 0;
        job.eta = 0;
        emitState(true);
        saveSoon(true);
      }
      pump();
      return;
    }
    if (!auth.ok) {
      res = { ok: false, error: "Сначала войдите в Apple ID", needsAuth: true };
    } else {
      output = outputFor(job);
      fs.mkdirSync(path.dirname(output), { recursive: true });
      const proxyUrl = await throttle.configure(settings.load().speedLimitKBps);
      if (job._removed || job._cancelReason === "pause" || job._cancelReason === "cancel" || shuttingDown) {
        job.jobId = "";
        activeCount = Math.max(0, activeCount - 1);
        if (!job._removed) {
          job._cancelReason = "";
          job.status = "paused";
          job.speed = 0;
          job.eta = 0;
          emitState(true);
          saveSoon(true);
        }
        pump();
        return;
      }
      const env = throttle.envFor(proxyUrl);
      logger.log("queue", `start ${job.name} (${job.appId}) v${job.version || "current"} → ${output}`);
      res = await ipatool.downloadStream({
        jobId,
        appId: job.appId,
        bundle: job.bundle,
        versionId: job.versionId,
        output,
        purchase: !!job.purchase,
        env
      }, null, (p) => onProgress(job, p));
    }
  } catch (e) {
    res = { ok: false, error: String(e && e.message ? e.message : e) };
  }

  if (res && res.authInvalid) {
    res.needsAuth = true;
    res.error = "Сессия Apple ID истекла — войдите снова.";
    res.text = "";
  }

  job.jobId = "";
  activeCount = Math.max(0, activeCount - 1);

  if (job._removed) {
    pump();
    return;
  }

  if (job._cancelReason === "pause" || shuttingDown) {
    job._cancelReason = "";
    job.status = "paused";
    job.speed = 0;
    job.eta = 0;
    emitState(true);
    saveSoon(true);
    pump();
    return;
  }

  const actual = res && res.ok ? candidateFile(output, job.startedAt) : "";
  if (res && res.ok && actual) {
    let size = 0;
    try { size = +(fs.statSync(actual).size / 1048576).toFixed(1); } catch { }
    job.file = actual;
    job.size = size;
    job.progress = 100;
    job.loaded = size || job.total;
    job.total = job.loaded;
    job.speed = 0;
    job.eta = 0;
    job.status = "done";
    job.finishedAt = Date.now();
    job.attempts = 0;
    job.error = "";
    logger.log("queue", `done ${job.name} file=${actual} size=${size}`);
    let auto = false;
    try { auto = !!settings.load().autoInstall; } catch { auto = false; }
    if (auto) job._postPending = true;
    emitState(true);
    saveSoon(true);
    try { emitEventFn({ type: "done", job: publicJob(job), auto }); } catch { }
    pump();
    if (auto) {
      try {
        await installInternal(job, "", true);
      } catch { }
      job._postPending = false;
      saveSoon(true);
    }
    return;
  }

  try {
    if (output && fs.existsSync(output)) fs.unlinkSync(output);
  } catch { }
  if (output) {
    const part = output + ".part";
    try { if (fs.existsSync(part)) fs.unlinkSync(part); } catch { }
  }

  const detail = res && res.needsAuth
    ? (res.error || "Сначала войдите в Apple ID")
    : (res && res.ok ? "IPA не создан. Проверьте, что приложение есть в покупках." : (res && (res.error || res.text || "Ошибка ipatool")) || "Ошибка ipatool");
  logger.log("queue", `fail ${job.name} attempt=${job.attempts} error=${trimText(detail, 200)}`);

  if (res && res.needsAuth) {
    job.status = "error";
    job.needsAuth = true;
    job.error = detail;
    job.speed = 0;
    job.eta = 0;
    job.finishedAt = Date.now();
    emitState(true);
    saveSoon(true);
    try { emitEventFn({ type: "error", job: publicJob(job), final: true }); } catch { }
    pump();
    return;
  }

  if (job.attempts < MAX_ATTEMPTS) {
    job.status = "queued";
    job.error = trimText(detail, 240);
    job.speed = 0;
    job.eta = 0;
    emitState(true);
    saveSoon(true);
    clearRetry(job.id);
    const delay = RETRY_BASE_MS * job.attempts;
    const timer = setTimeout(() => {
      retryTimers.delete(job.id);
      if (job._removed || job.status !== "queued") return;
      pump();
    }, delay);
    retryTimers.set(job.id, timer);
    pump();
    return;
  }

  job.status = "error";
  job.error = trimText(detail, 300);
  job.speed = 0;
  job.eta = 0;
  job.finishedAt = Date.now();
  emitState(true);
  saveSoon(true);
  try { emitEventFn({ type: "error", job: publicJob(job), final: true }); } catch { }
  pump();
}

function onProgress(job, p) {
  if (!p || job._removed || job.status !== "downloading") return;
  const total = Number(p.total) > 0 ? Number(p.total) : (Number(job.total) || Number(job.sizeHint) || 0);
  let percent = job.progress;
  if (Number.isFinite(Number(p.percent))) percent = Number(p.percent);
  percent = clamp(percent, 0, 99.5);
  const loaded = p.loaded != null && Number.isFinite(Number(p.loaded))
    ? Number(p.loaded)
    : (total > 0 ? (total * percent) / 100 : 0);
  const speed = p.speed != null && Number.isFinite(Number(p.speed)) && Number(p.speed) >= 0
    ? Number(p.speed)
    : Number(job.speed) || 0;
  const eta = speed > 0.001 && total > loaded ? Math.round((total - loaded) / speed) : 0;
  job.progress = percent;
  if (total > 0) job.total = total;
  job.loaded = Math.max(0, loaded);
  job.speed = speed;
  job.eta = eta;
  emitState();
  saveSoon();
}

function add(opts = {}) {
  const appId = Number(opts.appId) || 0;
  if (!appId) return { ok: false, error: "Не указан ID приложения" };
  const existing = jobs.find((j) => j.appId === appId && !j._removed && j.status !== "error");
  if (existing) return { ok: true, job: publicJob(existing), existing: true };
  const errored = jobs.filter((j) => j.appId === appId && j.status === "error" && !j.installing);
  for (const j of errored) remove(j.id);
  seq += 1;
  const job = {
    id: `q-${Date.now()}-${seq}`,
    appId,
    bundle: String(opts.bundle || ""),
    name: String(opts.name || "app"),
    version: String(opts.version || ""),
    versionId: String(opts.versionId || ""),
    purchase: opts.purchase !== false,
    status: "queued",
    progress: 0,
    loaded: 0,
    total: Number(opts.size) || 0,
    sizeHint: Number(opts.size) || 0,
    speed: 0,
    eta: 0,
    attempts: 0,
    error: "",
    needsAuth: false,
    file: "",
    size: 0,
    createdAt: Date.now(),
    startedAt: 0,
    finishedAt: 0,
    installing: false,
    installed: false,
    installError: "",
    installLine: "",
    installJobId: "",
    targetUdid: "",
    deviceName: "",
    deleted: false,
    jobId: "",
    _cancelReason: "",
    _removed: false
  };
  jobs.push(job);
  logger.log("queue", `add ${job.name} (${appId}) v${job.version || "current"}`);
  emitState(true);
  saveSoon(true);
  pump();
  return { ok: true, job: publicJob(job) };
}

function pause(id) {
  const job = findJob(id);
  if (!job) return { ok: false, error: "not-found" };
  if (job.status === "queued") {
    clearRetry(job.id);
    job.status = "paused";
    job.error = "";
    emitState(true);
    saveSoon(true);
    return { ok: true };
  }
  if (job.status === "downloading") {
    job._cancelReason = "pause";
    job.speed = 0;
    job.eta = 0;
    try { ipatool.cancel(job.jobId); } catch { }
    return { ok: true };
  }
  return { ok: false, error: "not-active" };
}

function resume(id) {
  const job = findJob(id);
  if (!job) return { ok: false, error: "not-found" };
  if (job.status !== "paused") return { ok: false, error: "not-paused" };
  clearRetry(job.id);
  job.status = "queued";
  job.attempts = 0;
  job.error = "";
  job.needsAuth = false;
  job.progress = 0;
  job.loaded = 0;
  job.total = Number(job.sizeHint) || 0;
  job.speed = 0;
  job.eta = 0;
  emitState(true);
  saveSoon(true);
  pump();
  return { ok: true };
}

function retry(id) {
  const job = findJob(id);
  if (!job) return { ok: false, error: "not-found" };
  if (job.status !== "error") return { ok: false, error: "not-error" };
  clearRetry(job.id);
  job.status = "queued";
  job.attempts = 0;
  job.error = "";
  job.needsAuth = false;
  job.progress = 0;
  job.loaded = 0;
  job.total = Number(job.sizeHint) || 0;
  job.speed = 0;
  job.eta = 0;
  emitState(true);
  saveSoon(true);
  pump();
  return { ok: true };
}

function remove(id) {
  const idx = jobs.findIndex((j) => j.id === String(id || ""));
  if (idx < 0) return { ok: false, error: "not-found" };
  const job = jobs[idx];
  if (job.installing) return { ok: false, error: "installing" };
  clearRetry(job.id);
  job._removed = true;
  job._cancelReason = "cancel";
  jobs.splice(idx, 1);
  if (job.status === "downloading") {
    try { ipatool.cancel(job.jobId); } catch { }
  }
  emitState(true);
  saveSoon(true);
  pump();
  return { ok: true };
}

function clearDone() {
  const keep = [];
  for (const job of jobs) {
    const removable = (job.status === "done" || job.status === "error") && !job.installing && !job._postPending;
    if (removable) {
      clearRetry(job.id);
      job._removed = true;
      continue;
    }
    keep.push(job);
  }
  const changed = keep.length !== jobs.length;
  jobs = keep;
  if (changed) {
    emitState(true);
    saveSoon(true);
  }
  return { ok: true, removed: changed };
}

async function pickDevice(pref) {
  let list = [];
  try {
    const res = await device.list();
    if (res && res.ok && Array.isArray(res.devices)) list = res.devices;
  } catch { list = []; }
  if (!list.length) return null;
  const want = String(pref || "").trim();
  if (want && want !== "last") {
    const hit = list.find((d) => d.udid === want);
    if (hit) return hit;
  }
  if (want === "last") {
    const last = String(settings.load().lastDeviceUdid || "");
    const hit = list.find((d) => d.udid === last);
    if (hit) return hit;
  }
  return list[0];
}

async function installInternal(job, prefUdid, auto) {
  if (!job || job._removed) return { ok: false, error: "not-found" };
  if (job.status !== "done") return { ok: false, error: "not-done" };
  if (job.installing || job.installed) return { ok: false, error: "busy" };
  if (!job.file || !fs.existsSync(job.file)) {
    job.installError = "no-file";
    emitState(true);
    saveSoon(true);
    return { ok: false, error: "no-file" };
  }
  const pref = prefUdid || (auto ? settings.load().autoInstallDevice : "") || "";
  const dev = await pickDevice(pref);
  if (job._removed) return { ok: false, error: "not-found" };
  if (!dev) {
    job.installError = "no-device";
    emitState(true);
    saveSoon(true);
    try { emitEventFn({ type: auto ? "install-skip" : "install-error", job: publicJob(job), auto }); } catch { }
    return { ok: false, error: "no-device" };
  }
  const installJobId = `qi-${job.id}-${Date.now()}`;
  job.installing = true;
  job.installError = "";
  job.installLine = "";
  job.installJobId = installJobId;
  job.targetUdid = dev.udid || "";
  job.deviceName = dev.name || "iPhone";
  emitState(true);
  saveSoon(true);
  let res = null;
  try {
    res = await device.install(dev.udid || "", job.file, (line) => {
      const text = trimText(line, 140);
      if (!text || job.installLine === text) return;
      job.installLine = text;
      const now = Date.now();
      const last = lineAt.get(job.id) || 0;
      if (now - last >= EMIT_INTERVAL) {
        lineAt.set(job.id, now);
        try { emitLineFn({ id: job.id, line: text, jobId: installJobId }); } catch { }
      }
    });
  } catch (e) {
    res = { ok: false, error: String(e && e.message ? e.message : e) };
  }
  job.installing = false;
  job.installJobId = "";
  job.installLine = "";
  if (res && res.ok) {
    job.installed = true;
    job.installError = "";
    try { settings.save({ lastDeviceUdid: dev.udid || "" }); } catch { }
    let removeFile = false;
    try { removeFile = !!settings.load().autoDeleteAfterInstall; } catch { removeFile = false; }
    if (removeFile) {
      try {
        if (job.file && fs.existsSync(job.file)) {
          fs.unlinkSync(job.file);
          job.deleted = true;
          logger.log("queue", `deleted ipa after install: ${job.file}`);
        }
      } catch { job.deleted = false; }
    }
    logger.log("queue", `installed ${job.name} on ${dev.name || dev.udid}`);
    emitState(true);
    saveSoon(true);
    try { emitEventFn({ type: "installed", job: publicJob(job), auto, deleted: job.deleted }); } catch { }
    return { ok: true, job: publicJob(job) };
  }
  const detail = trimText((res && (res.error || res.text)) || "Ошибка установки", 260);
  job.installed = false;
  job.installError = detail;
  logger.log("queue", `install fail ${job.name}: ${detail}`);
  emitState(true);
  saveSoon(true);
  try { emitEventFn({ type: auto ? "install-error" : "install-error", job: publicJob(job), auto, error: detail }); } catch { }
  return { ok: false, error: detail, job: publicJob(job) };
}

async function install(id, udid) {
  const job = findJob(id);
  if (!job) return { ok: false, error: "not-found" };
  return installInternal(job, String(udid || ""), false);
}

function reveal(id) {
  const job = findJob(id);
  if (!job || !job.file) return { ok: false, error: "not-found" };
  if (fs.existsSync(job.file)) return library.reveal(job.file);
  return library.reveal("");
}

function onSettings(patch) {
  if (patch && patch.maxParallel != null) pump();
  if (patch && patch.speedLimitKBps != null) {
    throttle.configure(Math.max(0, Number(patch.speedLimitKBps) || 0)).catch(() => {});
  }
  emitState(true);
}

function shutdown() {
  shuttingDown = true;
  for (const t of retryTimers.values()) clearTimeout(t);
  retryTimers.clear();
  if (emitTimer) {
    clearTimeout(emitTimer);
    emitTimer = null;
  }
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  for (const job of jobs) {
    if (job.status === "downloading") {
      job._cancelReason = "pause";
      job.status = "paused";
      job.speed = 0;
      job.eta = 0;
    } else if (job.status === "queued") {
      job.status = "paused";
      job.error = "";
    }
  }
  saveNow();
  try { ipatool.cancelAll(); } catch { }
  throttle.stop();
}

function activeJobs() {
  return jobs.filter((j) => j.status === "queued" || j.status === "downloading" || j.status === "paused").length;
}

module.exports = {
  init,
  getState,
  add,
  pause,
  resume,
  retry,
  remove,
  clearDone,
  install,
  reveal,
  onSettings,
  shutdown,
  activeJobs,
  pump
};
