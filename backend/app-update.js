const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");

const REPO = "xolirx/xolirx-ipa";
const RELEASES_API = `https://api.github.com/repos/${REPO}/releases/latest`;
const RELEASES_LATEST = `https://github.com/${REPO}/releases/latest`;
const RELEASES_PAGE = `https://github.com/${REPO}/releases`;
const USER_AGENT = "XOLIRX-IPA-App-Updater";
const INSTALLER_PREFIX = "XOLIRX-IPA-Setup-";
const MAX_ATTEMPTS = 3;

const listeners = { state: new Set(), progress: new Set() };

let initialized = false;
let busyPromise = null;
let activeRoot = "";
let relaunching = false;
let relaunchTimer = 0;
let activeAbort = null;
let beforeRelaunch = null;

const state = {
  phase: "idle",
  progress: 0,
  loaded: 0,
  total: 0,
  current: { version: "", packaged: false },
  latest: null,
  pending: null,
  error: "",
  checkedAt: 0,
  updatedAt: 0,
  appliedVersion: "",
  available: false,
  autoBlocked: false
};

function updateRoot() {
  if (!activeRoot) {
    const { app } = require("electron");
    activeRoot = path.join(app.getPath("userData"), "app-update");
  }
  return activeRoot;
}

function pendingFile() {
  return path.join(updateRoot(), "pending.json");
}

function readJson(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, file);
}

function rmrf(target) {
  if (!target) return;
  try {
    fs.rmSync(target, { recursive: true, force: true });
  } catch {
    try {
      fs.rmdirSync(target, { recursive: true });
    } catch {

    }
  }
}

function versionParts(v) {
  return String(v || "")
    .trim()
    .replace(/^v/i, "")
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map(Number);
}

function compareVersions(a, b) {
  const pa = versionParts(a);
  const pb = versionParts(b);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

function normalizeVersion(tag) {
  const s = String(tag == null ? "" : tag).trim().replace(/^v/i, "");
  if (!/^\d+(?:\.\d+){0,3}(?:[-._][0-9A-Za-z]+)*$/.test(s)) return "";
  return s;
}

function sanitizeName(name) {
  const base = path.basename(String(name || "")).replace(/[<>:"/\\|?*\x00-\x1f]/g, "").trim();
  if (!base || !/\.exe$/i.test(base)) return `${INSTALLER_PREFIX}app-x64.exe`;
  return base;
}

function parseLatestYml(text) {
  const src = String(text || "");
  const pick = (re) => {
    const m = src.match(re);
    return m ? String(m[1] || "").trim() : "";
  };
  const version = normalizeVersion(pick(/^version:\s*['"]?([^'"\r\n]+)/m));
  const url = pick(/^\s*-\s*url:\s*['"]?([^'"\r\n]+)/m);
  const filePath = pick(/^path:\s*['"]?([^'"\r\n]+)/m);
  const sha512 = pick(/^\s*sha512:\s*['"]?([^'"\r\n]+)/m);
  const size = Number(pick(/^\s*size:\s*(\d+)/m)) || 0;
  return { version, url, path: filePath, sha512, size };
}

function parseSha256Sums(text, assetName) {
  const wanted = String(assetName || "").trim();
  for (const line of String(text || "").split(/\r?\n/)) {
    const m = line.trim().match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
    if (!m) continue;
    const name = path.basename(m[2].trim());
    if (!wanted || name === wanted) return m[1].toLowerCase();
  }
  return "";
}

function noReleases() {
  const err = new Error("Релизы xolirx/xolirx-ipa пока не опубликованы");
  err.code = "NO_RELEASES";
  return err;
}

function assetLookup(assets, wanted) {
  const name = String(wanted || "").toLowerCase();
  const hit = (assets || []).find((a) => a && String(a.name || "").toLowerCase() === name);
  if (!hit) return null;
  return { url: String(hit.browser_download_url || ""), size: Number(hit.size) || 0 };
}

async function fetchLatest(base) {
  const cfg = base && typeof base === "object" ? base : {};
  const apiUrl = String(cfg.api || RELEASES_API);
  const latestUrl = String(cfg.latest || RELEASES_LATEST);
  const repo = String(cfg.repo || REPO);
  const { net } = require("electron");
  const headers = { "User-Agent": USER_AGENT, Accept: "application/vnd.github+json" };
  let version = "";
  let tag = "";
  let name = "";
  let publishedAt = "";
  let assets = [];
  let apiError = null;
  try {
    const res = await net.fetch(apiUrl, { headers, cache: "no-store" });
    if (res && res.ok) {
      const json = await res.json();
      tag = String((json && json.tag_name) || (json && json.name) || "").trim();
      version = normalizeVersion(tag);
      name = String((json && json.name) || tag || "");
      publishedAt = String((json && json.published_at) || "");
      assets = json && Array.isArray(json.assets) ? json.assets : [];
    } else if (res && res.status === 404) {
      throw noReleases();
    }
  } catch (e) {
    if (e && e.code === "NO_RELEASES") throw e;
    apiError = e;
  }
  if (!version) {
    let res = null;
    try {
      res = await net.fetch(latestUrl, { headers: { "User-Agent": USER_AGENT }, cache: "no-store" });
    } catch (e) {
      throw apiError || e;
    }
    const finalUrl = String((res && res.url) || "");
    const match = finalUrl.match(/\/releases\/tag\/([^/?#]+)/);
    if (!res || !res.ok || !match) throw noReleases();
    tag = decodeURIComponent(match[1]);
    version = normalizeVersion(tag);
    if (!version) throw new Error("Не удалось определить версию релиза");
    name = `XOLIRX IPA ${version}`;
  }
  const ymlAsset = assetLookup(assets, "latest.yml");
  const ymlUrl = (ymlAsset && ymlAsset.url) || `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/latest.yml`;
  let ymlText = "";
  try {
    const res = await net.fetch(ymlUrl, { headers: { "User-Agent": USER_AGENT }, cache: "no-store" });
    if (res && res.ok) ymlText = await res.text();
  } catch {

  }
  const meta = parseLatestYml(ymlText);
  if (meta.version) version = meta.version;
  let assetName = "";
  if (meta.url) assetName = path.posix.basename(meta.url);
  if (!assetName && meta.path) assetName = path.basename(meta.path);
  if (!assetName) {
    const exeAsset = (assets || []).find((a) => a && /^XOLIRX-IPA-Setup-.*\.exe$/i.test(String(a.name || "")));
    assetName = exeAsset ? String(exeAsset.name) : `${INSTALLER_PREFIX}${version}-x64.exe`;
  }
  assetName = sanitizeName(assetName);
  const exeAsset = assetLookup(assets, assetName);
  const assetUrl = (exeAsset && exeAsset.url) || `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(assetName)}`;
  let sha512 = String(meta.sha512 || "").trim();
  let sha256 = "";
  if (!sha512) {
    const sumsAsset = assetLookup(assets, "SHA256SUMS.txt");
    const sumsUrl = (sumsAsset && sumsAsset.url) || `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/SHA256SUMS.txt`;
    try {
      const res = await net.fetch(sumsUrl, { headers: { "User-Agent": USER_AGENT }, cache: "no-store" });
      if (res && res.ok) sha256 = parseSha256Sums(await res.text(), assetName);
    } catch {

    }
  }
  if (!sha512 && !sha256) throw new Error("В релизе нет контрольной суммы обновления");
  return {
    version,
    tag,
    name: name || `XOLIRX IPA ${version}`,
    publishedAt,
    assetName,
    assetUrl,
    size: Number(meta.size) || Number(exeAsset && exeAsset.size) || 0,
    sha512,
    sha256
  };
}

function hashFile(file, algo) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const hash = crypto.createHash(algo);
    const stream = fs.createReadStream(file);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", (e) => {
      if (settled) return;
      settled = true;
      reject(e);
    });
    stream.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(hash.digest());
    });
  });
}

async function assertInstaller(file, rel) {
  const head = Buffer.alloc(2);
  const fd = fs.openSync(file, "r");
  try {
    fs.readSync(fd, head, 0, 2, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (head[0] !== 0x4d || head[1] !== 0x5a) throw new Error("Файл обновления не является установщиком Windows");
  if (rel.sha512) {
    const got = (await hashFile(file, "sha512")).toString("base64");
    if (got !== String(rel.sha512).trim()) throw new Error("Контрольная сумма обновления не совпадает");
    return;
  }
  if (rel.sha256) {
    const got = (await hashFile(file, "sha256")).toString("hex");
    if (got.toLowerCase() !== String(rel.sha256).trim().toLowerCase()) throw new Error("Контрольная сумма обновления не совпадает");
    return;
  }
  throw new Error("В релизе нет контрольной суммы обновления");
}

function resolvePendingFile(pending) {
  const rel = String((pending && pending.file) || "");
  if (!rel) return "";
  const root = updateRoot();
  const abs = path.resolve(root, rel);
  const back = path.relative(root, abs);
  if (!back || back.startsWith("..") || path.isAbsolute(back)) return "";
  return abs;
}

function pendingFileExists(pending) {
  const file = resolvePendingFile(pending);
  if (!file) return false;
  try {
    return fs.statSync(file).size >= 1024 * 1024;
  } catch {
    return false;
  }
}

function normalizePending(pending) {
  if (!pending || !pending.version) return null;
  const file = resolvePendingFile(pending);
  if (!file || !fs.existsSync(file)) return null;
  let size = Number(pending.size) || 0;
  if (!size) {
    try { size = fs.statSync(file).size; } catch { size = 0; }
  }
  return {
    version: String(pending.version),
    tag: String(pending.tag || pending.version),
    name: String(pending.name || ""),
    file: String(pending.file),
    assetName: String(pending.assetName || pending.file),
    size,
    sha512: String(pending.sha512 || ""),
    sha256: String(pending.sha256 || ""),
    downloadedAt: Number(pending.downloadedAt) || 0,
    attempts: Number(pending.attempts) || 0,
    lastAttemptAt: Number(pending.lastAttemptAt) || 0
  };
}

function canAutoInstall(pending) {
  return !!pending && (Number(pending.attempts) || 0) < MAX_ATTEMPTS;
}

function cleanupInstallers(keepRel) {
  try {
    const root = updateRoot();
    if (!fs.existsSync(root)) return;
    const keep = keepRel ? path.resolve(root, keepRel) : "";
    for (const entry of fs.readdirSync(root)) {
      if (/\.part$/i.test(entry) || /\.tmp$/i.test(entry)) {
        rmrf(path.join(root, entry));
        continue;
      }
      if (!/\.exe$/i.test(entry)) continue;
      const full = path.resolve(root, entry);
      if (keep && full === keep) continue;
      rmrf(full);
    }
  } catch {

  }
}

function clearPending() {
  const file = resolvePendingFile(state.pending);
  state.pending = null;
  try { fs.unlinkSync(pendingFile()); } catch { }
  if (file) rmrf(file);
}

function init() {
  const { app } = require("electron");
  try {
    fs.mkdirSync(updateRoot(), { recursive: true });
  } catch {

  }
  const current = String(app.getVersion() || "");
  let pending = readJson(pendingFile());
  let applied = "";
  if (pending && pending.version) {
    const file = resolvePendingFile(pending);
    if (compareVersions(pending.version, current) <= 0) {
      applied = String(pending.version);
      try { fs.unlinkSync(pendingFile()); } catch { }
      if (file) rmrf(file);
      pending = null;
    } else if (!pendingFileExists(pending)) {
      try { fs.unlinkSync(pendingFile()); } catch { }
      if (file) rmrf(file);
      pending = null;
    }
  }
  state.current = { version: current, packaged: !!app.isPackaged };
  state.available = !!app.isPackaged;
  state.pending = normalizePending(pending);
  state.appliedVersion = applied;
  state.phase = state.pending ? "ready" : "idle";
  state.progress = state.pending ? 100 : 0;
  state.loaded = 0;
  state.total = 0;
  state.error = "";
  state.latest = null;
  state.checkedAt = 0;
  state.autoBlocked = !!(state.pending && !canAutoInstall(state.pending));
  cleanupInstallers(state.pending && state.pending.file);
  initialized = true;
  if (!state.pending && relaunchTimer) {
    clearTimeout(relaunchTimer);
    relaunchTimer = 0;
  }
  if (state.pending && !state.autoBlocked) scheduleForcedRelaunch(1500);
  return getState();
}

function isRestarting() {
  return relaunching || !!relaunchTimer;
}

function setBeforeRelaunch(fn) {
  beforeRelaunch = typeof fn === "function" ? fn : null;
}

function settingsAuto() {
  try {
    const settings = require("./settings");
    return settings.load().autoAppUpdate !== false;
  } catch {
    return true;
  }
}

function logLine(message) {
  try {
    require("./logger").log("app-update", message);
  } catch {

  }
}

function getState() {
  return {
    ok: true,
    phase: state.phase,
    progress: state.progress,
    loaded: state.loaded,
    total: state.total,
    current: { ...state.current },
    latest: state.latest ? { ...state.latest } : null,
    pending: state.pending ? { ...state.pending } : null,
    error: state.error,
    checkedAt: state.checkedAt,
    updatedAt: state.updatedAt,
    appliedVersion: state.appliedVersion,
    restarting: isRestarting(),
    available: !!state.available,
    autoBlocked: !!state.autoBlocked,
    auto: settingsAuto(),
    busy: !!busyPromise,
    repo: REPO,
    releasesPage: RELEASES_PAGE,
    maxAttempts: MAX_ATTEMPTS
  };
}

function emitState() {
  const snap = getState();
  for (const cb of listeners.state) {
    try { cb(snap); } catch { }
  }
}

function emitProgress() {
  const payload = { loaded: state.loaded, total: state.total, percent: state.progress, phase: state.phase };
  for (const cb of listeners.progress) {
    try { cb(payload); } catch { }
  }
}

function onState(cb) {
  if (typeof cb !== "function") return () => {};
  listeners.state.add(cb);
  return () => listeners.state.delete(cb);
}

function onProgress(cb) {
  if (typeof cb !== "function") return () => {};
  listeners.progress.add(cb);
  return () => listeners.progress.delete(cb);
}

async function downloadAndStage(rel) {
  const { net } = require("electron");
  const root = updateRoot();
  fs.mkdirSync(root, { recursive: true });
  const assetName = sanitizeName(rel.assetName || `${INSTALLER_PREFIX}${rel.version}-x64.exe`);
  const partFile = path.join(root, assetName + ".part");
  const finalFile = path.join(root, assetName);
  rmrf(partFile);
  rmrf(finalFile);
  state.phase = "downloading";
  state.progress = 0;
  state.loaded = 0;
  state.total = Number(rel.size) || 0;
  state.error = "";
  state.latest = {
    version: rel.version,
    tag: rel.tag,
    name: rel.name || rel.tag || rel.version,
    publishedAt: rel.publishedAt || "",
    assetName,
    size: Number(rel.size) || 0
  };
  emitState();
  let fd = -1;
  const ctrl = new AbortController();
  activeAbort = ctrl;
  try {
    const res = await net.fetch(rel.assetUrl, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/octet-stream" },
      cache: "no-store",
      signal: ctrl.signal
    });
    if (relaunching) throw new Error("Приложение перезапускается");
    if (!res || !res.ok) throw new Error(`GitHub ответил ${res ? res.status : "ошибкой"}`);
    const total = Number((res.headers && res.headers.get && res.headers.get("content-length")) || rel.size || 0);
    state.total = total > 0 ? total : state.total;
    fd = fs.openSync(partFile, "w");
    let loaded = 0;
    let lastEmit = 0;
    const push = (buf) => {
      if (!buf || !buf.length) return;
      if (relaunching) throw new Error("Приложение перезапускается");
      fs.writeSync(fd, buf, 0, buf.length);
      loaded += buf.length;
      state.loaded = loaded;
      state.progress = state.total > 0 ? Math.min(99, Math.floor((loaded / state.total) * 100)) : 0;
      const now = Date.now();
      if (now - lastEmit > 120) {
        lastEmit = now;
        emitProgress();
      }
    };
    if (res.body && typeof res.body.getReader === "function") {
      const reader = res.body.getReader();
      for (;;) {
        if (relaunching) throw new Error("Приложение перезапускается");
        const chunk = await reader.read();
        if (chunk.done) break;
        push(Buffer.from(chunk.value));
      }
    } else {
      push(Buffer.from(await res.arrayBuffer()));
    }
    fs.closeSync(fd);
    fd = -1;
    if (relaunching) throw new Error("Приложение перезапускается");
    state.loaded = loaded;
    if (loaded < 1024 * 1024) throw new Error("Файл обновления слишком мал");
    await assertInstaller(partFile, rel);
    fs.renameSync(partFile, finalFile);
    const pending = {
      version: String(rel.version),
      tag: String(rel.tag || rel.version),
      name: String(rel.name || rel.tag || rel.version),
      file: assetName,
      assetName,
      size: Number(rel.size) || loaded,
      sha512: String(rel.sha512 || ""),
      sha256: String(rel.sha256 || ""),
      downloadedAt: Date.now(),
      attempts: 0,
      lastAttemptAt: 0
    };
    writeJson(pendingFile(), pending);
    state.pending = pending;
    state.phase = "ready";
    state.progress = 100;
    state.autoBlocked = false;
    cleanupInstallers(assetName);
    logLine(`staged ${rel.version} at ${assetName}`);
  } catch (e) {
    if (fd >= 0) {
      try { fs.closeSync(fd); } catch { }
    }
    rmrf(partFile);
    rmrf(finalFile);
    throw e;
  } finally {
    if (activeAbort === ctrl) activeAbort = null;
  }
}

function checkNow() {
  const { app } = require("electron");
  if (!initialized) init();
  if (!app.isPackaged) return Promise.resolve(getState());
  if (isRestarting()) return Promise.resolve(getState());
  if (busyPromise) return busyPromise;
  busyPromise = (async () => {
    state.error = "";
    state.phase = "checking";
    state.progress = 0;
    state.loaded = 0;
    emitState();
    try {
      const rel = await fetchLatest();
      if (relaunching) return getState();
      state.latest = {
        version: rel.version,
        tag: rel.tag,
        name: rel.name,
        publishedAt: rel.publishedAt,
        assetName: rel.assetName,
        size: Number(rel.size) || 0
      };
      state.checkedAt = Date.now();
      logLine(`latest release ${rel.version} (current ${app.getVersion()})`);
      if (compareVersions(rel.version, app.getVersion()) > 0) {
        const ready = !!(state.pending && state.pending.version === rel.version && pendingFileExists(state.pending));
        if (!ready) await downloadAndStage(rel);
        state.phase = "ready";
        state.progress = 100;
        state.autoBlocked = !canAutoInstall(state.pending);
        if (!state.autoBlocked) scheduleForcedRelaunch(2500);
      } else {
        state.phase = state.pending ? "ready" : "idle";
        state.autoBlocked = state.pending ? !canAutoInstall(state.pending) : false;
        if (state.pending && !state.autoBlocked) scheduleForcedRelaunch(2500);
      }
      return getState();
    } catch (e) {
      if (!relaunching) {
        if (e && e.code === "NO_RELEASES") {
          state.phase = state.pending ? "ready" : "idle";
          state.error = "";
          state.checkedAt = Date.now();
          state.autoBlocked = state.pending ? !canAutoInstall(state.pending) : false;
          if (state.pending && !state.autoBlocked) scheduleForcedRelaunch(2500);
        } else {
          state.phase = "error";
          state.error = String(e && e.message ? e.message : e);
          logLine("check failed: " + state.error);
        }
      }
      return getState();
    } finally {
      busyPromise = null;
      state.updatedAt = Date.now();
      emitState();
    }
  })();
  return busyPromise;
}

function autoCheck() {
  const { app } = require("electron");
  if (!initialized) init();
  if (relaunching || relaunchTimer) return Promise.resolve(getState());
  if (!app.isPackaged) return Promise.resolve(getState());
  if (settingsAuto() === false) return Promise.resolve(getState());
  try {
    if (require("./core-update").isRestarting()) return Promise.resolve(getState());
  } catch {

  }
  return checkNow();
}

function scheduleForcedRelaunch(delay = 2000) {
  if (relaunching || relaunchTimer) return;
  relaunchTimer = setTimeout(() => {
    relaunchTimer = 0;
    installAndRelaunch();
  }, Math.max(400, Number(delay) || 2000));
  try { emitState(); } catch { }
}

function runElevated(file, args, timeoutMs) {
  return new Promise((resolve) => {
    let settled = false;
    let timer = 0;
    let stderr = "";
    const finish = (res) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(res);
    };
    const safeFile = String(file).replace(/'/g, "''");
    const list = (args || []).map((a) => `'${String(a).replace(/'/g, "''")}'`).join(",");
    const script = `$ErrorActionPreference='Stop'; Start-Process -FilePath '${safeFile}' -ArgumentList @(${list}) -Verb RunAs`;
    let ps = null;
    try {
      ps = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script], {
        windowsHide: true,
        stdio: ["ignore", "ignore", "pipe"]
      });
    } catch (e) {
      finish({ ok: false, error: String(e && e.message ? e.message : e) });
      return;
    }
    timer = setTimeout(() => {
      try { ps.kill(); } catch { }
      finish({ ok: false, error: "Запуск установщика не подтверждён" });
    }, Math.max(30000, Number(timeoutMs) || 300000));
    if (ps.stderr) {
      ps.stderr.on("data", (d) => {
        if (stderr.length < 4000) stderr += String(d || "");
      });
    }
    ps.on("error", (e) => finish({ ok: false, error: String(e && e.message ? e.message : e) }));
    ps.on("close", (code) => {
      if (code === 0) {
        finish({ ok: true });
        return;
      }
      const detail = stderr.replace(/\s+/g, " ").trim().slice(0, 240);
      const canceled = /cancel|отмен|1223|operation was canceled|операция была отменена/i.test(detail);
      finish({
        ok: false,
        canceled,
        error: canceled
          ? "Запуск установщика отменён: подтвердите запрос контроля учётных записей Windows (UAC)"
          : (detail || "Не удалось запустить установщик обновления")
      });
    });
  });
}

function launchInstaller(file, args, opts) {
  const a = Array.isArray(args) ? args : ["/S", "--updated", "--force-run"];
  const cfg = opts && typeof opts === "object" ? opts : {};
  if (cfg.elevated) return runElevated(file, a, cfg.timeoutMs);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };
    let child = null;
    try {
      child = spawn(file, a, { detached: true, stdio: "ignore", windowsHide: true });
    } catch (e) {
      const code = String((e && e.code) || "");
      if (code === "EACCES" || code === "EPERM") {
        runElevated(file, a, cfg.timeoutMs).then(finish);
        return;
      }
      finish({ ok: false, error: String(e && e.message ? e.message : e) });
      return;
    }
    let failed = false;
    child.once("error", (e) => {
      failed = true;
      const code = String((e && e.code) || "");
      if (code === "EACCES" || code === "EPERM") {
        runElevated(file, a, cfg.timeoutMs).then(finish);
        return;
      }
      finish({ ok: false, error: String(e && e.message ? e.message : e) });
    });
    child.once("spawn", () => {
      if (failed) return;
      try { child.unref(); } catch { }
      finish({ ok: true });
    });
  });
}

function installAndRelaunch() {
  const { app } = require("electron");
  if (!app.isPackaged) return { ok: false, error: "Обновление доступно только в установленной версии" };
  if (!state.pending) return { ok: false, error: "Обновление не загружено" };
  if (relaunching) return { ok: true, restarting: true };
  try {
    if (require("./core-update").isRestarting()) {
      scheduleForcedRelaunch(10000);
      return { ok: true, deferred: true };
    }
  } catch {

  }
  const file = resolvePendingFile(state.pending);
  if (!file || !fs.existsSync(file)) {
    clearPending();
    state.phase = "error";
    state.error = "Файл обновления не найден";
    emitState();
    return { ok: false, error: state.error };
  }
  relaunching = true;
  if (relaunchTimer) {
    clearTimeout(relaunchTimer);
    relaunchTimer = 0;
  }
  try { if (activeAbort) activeAbort.abort(); } catch { }
  try { require("./ipatool").cancelAll(); } catch { }
  try { require("./proc").killAll(); } catch { }
  state.error = "";
  setImmediate(() => {
    const fail = (message, canceled) => {
      relaunching = false;
      try {
        const prev = Number(state.pending && state.pending.attempts) || 0;
        const attempts = canceled ? Math.max(prev, MAX_ATTEMPTS) : prev;
        state.pending = { ...(state.pending || {}), attempts };
        writeJson(pendingFile(), state.pending);
      } catch {

      }
      state.autoBlocked = true;
      state.phase = "error";
      state.error = String(message || "Не удалось запустить установщик обновления");
      logLine("installer launch failed: " + state.error);
      try { emitState(); } catch { }
    };
    try {
      const pending = { ...(state.pending || {}) };
      pending.attempts = (Number(pending.attempts) || 0) + 1;
      pending.lastAttemptAt = Date.now();
      writeJson(pendingFile(), pending);
      state.pending = pending;
      state.autoBlocked = false;
    } catch {

    }
    launchInstaller(file, ["/S", "--updated", "--force-run"]).then((res) => {
      if (!relaunching) return;
      if (!res || !res.ok) {
        fail(res && res.error, !!(res && res.canceled));
        return;
      }
      state.phase = "installing";
      state.progress = 100;
      try { emitState(); } catch { }
      logLine(`running installer ${file}`);
      setTimeout(() => {
        if (!relaunching) return;
        try { if (beforeRelaunch) beforeRelaunch(); } catch { }
        setTimeout(() => {
          try { app.exit(0); } catch { try { process.exit(0); } catch { } }
        }, 500);
      }, 600);
    }).catch((e) => {
      if (!relaunching) return;
      fail(String(e && e.message ? e.message : e));
    });
  });
  return { ok: true, restarting: true };
}

module.exports = {
  REPO,
  MAX_ATTEMPTS,
  init,
  getState,
  checkNow,
  autoCheck,
  installAndRelaunch,
  relaunch: installAndRelaunch,
  isRestarting,
  setBeforeRelaunch,
  onState,
  onProgress,
  _pure: {
    versionParts,
    compareVersions,
    normalizeVersion,
    sanitizeName,
    parseLatestYml,
    parseSha256Sums,
    fetchLatest,
    downloadAndStage,
    assertInstaller,
    resolvePendingFile,
    canAutoInstall,
    launchInstaller,
    runElevated
  }
};
