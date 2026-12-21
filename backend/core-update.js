const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const paths = require("./paths");
const proc = require("./proc");

const REPO = "kda2495/IPA_Downloader";
const RELEASES_API = `https://api.github.com/repos/${REPO}/releases/latest`;
const RELEASES_LATEST = `https://github.com/${REPO}/releases/latest`;
const RELEASES_PAGE = `https://github.com/${REPO}/releases`;
const BUNDLED_CORE_VERSION = "1.3.7";
const USER_AGENT = "XOLIRX-IPA";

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
  current: { version: BUNDLED_CORE_VERSION, source: "bundled", dir: "" },
  latest: null,
  pending: null,
  error: "",
  checkedAt: 0,
  updatedAt: 0,
  appliedVersion: ""
};

function appDir() {
  const { app } = require("electron");
  return app.getPath("userData");
}

function coreRoot() {
  if (!activeRoot) activeRoot = path.join(appDir(), "core");
  return activeRoot;
}

function versionsDir() {
  return path.join(coreRoot(), "versions");
}

function downloadsDir() {
  return path.join(coreRoot(), "downloads");
}

function activeFile() {
  return path.join(coreRoot(), "active.json");
}

function pendingFile() {
  return path.join(coreRoot(), "pending.json");
}

function readJson(file) {
  try {
    const raw = fs.readFileSync(file, "utf8");
    const data = JSON.parse(raw);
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

function parseRelease(json) {
  if (!json || typeof json !== "object") return null;
  const tag = String(json.tag_name || json.name || "").trim();
  const version = normalizeVersion(tag);
  if (!version) return null;
  const assets = Array.isArray(json.assets) ? json.assets : [];
  const preferred = `IPA_Downloader_${version}.zip`;
  const asset =
    assets.find((a) => a && String(a.name || "").toLowerCase() === preferred.toLowerCase()) ||
    assets.find((a) => a && /^IPA_Downloader_.*\.zip$/i.test(String(a.name || ""))) ||
    assets.find((a) => a && /\.zip$/i.test(String(a.name || "")));
  if (!asset || !asset.browser_download_url) return null;
  return {
    version,
    tag,
    name: json.name || tag,
    publishedAt: json.published_at || "",
    assetName: asset.name || preferred,
    assetUrl: asset.browser_download_url,
    size: Number(asset.size) || 0
  };
}

function hasCoreBin(dir) {
  try {
    if (!dir || !fs.existsSync(dir)) return false;
    const files = fs.readdirSync(dir);
    return files.some((f) => /^ipatool.*\.exe$/i.test(f)) || files.some((f) => /^ideviceinstaller\.exe$/i.test(f));
  } catch {
    return false;
  }
}

function findCoreBin(root, depth = 0) {
  if (!root || depth > 4) return "";
  try {
    if (!fs.existsSync(root)) return "";
    const direct = path.join(root, "MainApp", "windows_amd64");
    if (hasCoreBin(direct)) return direct;
    if (depth > 2) return "";
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (entry.name === "Files" || entry.name === "__MACOSX") continue;
      const hit = findCoreBin(path.join(root, entry.name), depth + 1);
      if (hit) return hit;
    }
  } catch {

  }
  return "";
}

function resolveDir(rel) {
  if (!rel) return "";
  const abs = path.isAbsolute(rel) ? rel : path.join(coreRoot(), rel);
  try {
    const root = realpathSafe(coreRoot());
    const real = realpathSafe(abs);
    if (!real || !root) return "";
    const back = path.relative(root, real);
    if (back.startsWith("..") || path.isAbsolute(back)) return "";
    return real;
  } catch {
    return "";
  }
}

function realpathSafe(p) {
  try {
    return fs.realpathSync(p);
  } catch {
    return "";
  }
}

function cleanupVersions(keepDirs) {
  const keep = new Set((keepDirs || []).filter(Boolean).map((d) => (path.isAbsolute(d) ? path.resolve(d) : path.resolve(coreRoot(), d))));
  try {
    const dir = versionsDir();
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir)) {
      const full = path.resolve(dir, entry);
      if (keep.has(full)) continue;
      rmrf(full);
    }
  } catch {

  }
  try {
    const dir = downloadsDir();
    if (fs.existsSync(dir)) {
      for (const entry of fs.readdirSync(dir)) {
        if (/\.part$/i.test(entry)) rmrf(path.join(dir, entry));
      }
    }
  } catch {

  }
}

function cleanupDownloadZip(version) {
  try {
    const dir = downloadsDir();
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir)) {
      if (entry === `${version}.zip` || entry.startsWith(`${version}.zip.`)) rmrf(path.join(dir, entry));
    }
  } catch {

  }
}

function setActiveFromMeta(meta) {
  const dir = meta && meta.dir ? resolveDir(meta.dir) : "";
  const bin = dir ? findCoreBin(dir) : "";
  if (!bin) return null;
  return { version: String(meta.version || ""), tag: String(meta.tag || ""), dir, bin };
}

function activatePending() {
  const pending = readJson(pendingFile());
  if (!pending || !pending.version) return "";
  const dir = resolveDir(pending.dir || "");
  const bin = dir ? findCoreBin(dir) : "";
  if (!bin) {
    try { fs.unlinkSync(pendingFile()); } catch { }
    return "";
  }
  const prev = readJson(activeFile());
  const rel = path.relative(coreRoot(), dir).replace(/\\/g, "/");
  writeJson(activeFile(), {
    version: String(pending.version),
    tag: String(pending.tag || ""),
    dir: rel,
    appliedAt: Date.now(),
    previous: prev && prev.version ? String(prev.version) : ""
  });
  try { fs.unlinkSync(pendingFile()); } catch { }
  return String(pending.version);
}

function init() {
  fs.mkdirSync(coreRoot(), { recursive: true });
  let applied = "";
  let pending = readJson(pendingFile());
  const activeMeta = readJson(activeFile());
  if (pending && pending.version) {
    const pdir = resolveDir(pending.dir || "");
    const hasBin = pdir ? findCoreBin(pdir) : "";
    if (hasBin && (!activeMeta || activeMeta.version !== pending.version || !setActiveFromMeta(activeMeta))) {
      applied = activatePending();
    } else if (hasBin) {
      try { fs.unlinkSync(pendingFile()); } catch { }
    } else {
      try { fs.unlinkSync(pendingFile()); } catch { }
    }
  }
  const active = setActiveFromMeta(readJson(activeFile()));
  if (active) {
    state.current = { version: active.version || BUNDLED_CORE_VERSION, source: "update", dir: active.dir };
    paths.setActiveCoreDir(active.bin);
  } else {
    state.current = { version: BUNDLED_CORE_VERSION, source: "bundled", dir: "" };
    paths.setActiveCoreDir("");
  }
  pending = readJson(pendingFile());
  let pd = pending && pending.version ? resolveDir(pending.dir || "") : "";
  if (pending && pending.version && pending.version !== state.current.version && pd && findCoreBin(pd)) {
    state.pending = {
      version: String(pending.version),
      tag: String(pending.tag || ""),
      size: Number(pending.size) || 0,
      downloadedAt: Number(pending.downloadedAt) || 0,
      dir: path.relative(coreRoot(), pd).replace(/\\/g, "/")
    };
  } else {
    if (pending) { try { fs.unlinkSync(pendingFile()); } catch { } }
    state.pending = null;
  }
  state.appliedVersion = applied;
  state.phase = state.pending ? "ready" : "idle";
  state.progress = state.pending ? 100 : 0;
  state.loaded = 0;
  state.total = 0;
  state.error = "";
  state.latest = null;
  state.checkedAt = 0;
  cleanupVersions([state.current.dir, state.pending && state.pending.dir]);
  initialized = true;
  if (state.pending && state.phase === "ready") scheduleForcedRelaunch(1200);
  return getState();
}

function isRestarting() {
  return relaunching || !!relaunchTimer;
}

function setBeforeRelaunch(fn) {
  beforeRelaunch = typeof fn === "function" ? fn : null;
}

function getState() {
  const auto = settingsAuto();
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
    auto,
    busy: !!busyPromise,
    repo: REPO,
    releasesPage: RELEASES_PAGE,
    bundledVersion: BUNDLED_CORE_VERSION
  };
}

function settingsAuto() {
  try {
    const settings = require("./settings");
    return settings.load().autoCoreUpdate !== false;
  } catch {
    return true;
  }
}

function logLine(message) {
  try {
    require("./logger").log("core", message);
  } catch {

  }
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

async function fetchLatest() {
  const { net } = require("electron");
  const headers = { "User-Agent": USER_AGENT, Accept: "application/vnd.github+json" };
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    try {
      const res = await net.fetch(RELEASES_API, { headers, signal: ctrl.signal, cache: "no-store" });
      if (res && res.ok) {
        const rel = parseRelease(await res.json());
        if (rel && rel.assetUrl) return rel;
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {

  }
  const res = await net.fetch(RELEASES_LATEST, { headers: { "User-Agent": USER_AGENT }, cache: "no-store" });
  const finalUrl = String((res && res.url) || "");
  const match = finalUrl.match(/\/releases\/tag\/([^/?#]+)/);
  if (!match) throw new Error("Не удалось получить список выпусков GitHub");
  const tag = decodeURIComponent(match[1]);
  const version = normalizeVersion(tag);
  if (!version) throw new Error("Не удалось определить версию выпуска");
  const assetName = `IPA_Downloader_${version}.zip`;
  return {
    version,
    tag,
    name: `IPA_Downloader ${version}`,
    publishedAt: "",
    assetName,
    assetUrl: `https://github.com/${REPO}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(assetName)}`,
    size: 0
  };
}

function tarPath() {
  const root = process.env.SystemRoot || process.env.windir || "C:\\Windows";
  const candidate = path.join(root, "System32", "tar.exe");
  return fs.existsSync(candidate) ? candidate : "tar";
}

function runTar(args, timeout = 300000) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    let child;
    try {
      child = proc.track(spawn(tarPath(), args, { windowsHide: true }));
    } catch (e) {
      reject(e);
      return;
    }
    const timer = setTimeout(() => {
      try { if (child.pid) proc.killTree(child.pid, true); } catch { }
      try { child.kill(); } catch { }
      reject(new Error("Распаковка архива заняла слишком много времени"));
    }, timeout);
    child.stdout.on("data", (d) => { stdout += d.toString(); });
    child.stderr.on("data", (d) => { stderr += d.toString(); });
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve({ code, stdout, stderr });
      else reject(new Error((stderr || stdout || `tar exited with code ${code}`).trim().slice(0, 300)));
    });
  });
}

async function extractZip(zipPath, finalDir) {
  const tmpDir = finalDir + ".tmp";
  rmrf(tmpDir);
  fs.mkdirSync(tmpDir, { recursive: true });
  try {
    await runTar(["-xf", zipPath, "-C", tmpDir]);
    let src = tmpDir;
    const entries = fs.readdirSync(tmpDir, { withFileTypes: true }).filter((e) => e.name !== "__MACOSX");
    if (entries.length === 1 && entries[0].isDirectory()) src = path.join(tmpDir, entries[0].name);
    const bin = findCoreBin(src);
    if (!bin) throw new Error("В архиве обновления не найдены файлы ядра");
    rmrf(finalDir);
    fs.mkdirSync(path.dirname(finalDir), { recursive: true });
    fs.renameSync(src, finalDir);
    if (src !== tmpDir) rmrf(tmpDir);
    return findCoreBin(finalDir);
  } catch (e) {
    rmrf(tmpDir);
    throw e;
  }
}

async function downloadAndStage(rel, finalDir) {
  const { net } = require("electron");
  const dlDir = downloadsDir();
  fs.mkdirSync(dlDir, { recursive: true });
  const partFile = path.join(dlDir, `${rel.version}.zip.part`);
  const zipFile = path.join(dlDir, `${rel.version}.zip`);
  rmrf(partFile);
  rmrf(zipFile);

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
    assetName: rel.assetName || `IPA_Downloader_${rel.version}.zip`,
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
    if (relaunching) throw new Error("Обновление применяется при перезапуске");
    if (!res || !res.ok) throw new Error(`GitHub вернул ${res ? res.status : "пустой ответ"}`);
    const total = Number((res.headers && res.headers.get && res.headers.get("content-length")) || rel.size || 0);
    state.total = total > 0 ? total : state.total;
    fd = fs.openSync(partFile, "w");
    let loaded = 0;
    let lastEmit = 0;
    const push = (buf) => {
      if (!buf || !buf.length) return;
      if (relaunching) throw new Error("Обновление применяется при перезапуске");
      fs.writeSync(fd, buf, 0, buf.length);
      loaded += buf.length;
      state.loaded = loaded;
      const pct = state.total > 0 ? Math.min(99, Math.floor((loaded / state.total) * 100)) : 0;
      state.progress = pct;
      const now = Date.now();
      if (now - lastEmit > 120) {
        lastEmit = now;
        emitProgress();
      }
    };
    if (res.body && typeof res.body.getReader === "function") {
      const reader = res.body.getReader();
      for (;;) {
        if (relaunching) throw new Error("Обновление применяется при перезапуске");
        const chunk = await reader.read();
        if (chunk.done) break;
        push(Buffer.from(chunk.value));
      }
    } else {
      push(Buffer.from(await res.arrayBuffer()));
    }
    fs.closeSync(fd);
    fd = -1;
    if (relaunching) throw new Error("Обновление применяется при перезапуске");
    state.loaded = loaded;
    if (loaded < 1024) throw new Error("Загруженный архив слишком мал");
    const head = Buffer.alloc(2);
    const hfd = fs.openSync(partFile, "r");
    try { fs.readSync(hfd, head, 0, 2, 0); } finally { fs.closeSync(hfd); }
    if (head[0] !== 0x50 || head[1] !== 0x4b) throw new Error("Загруженный файл не является ZIP-архивом");
    fs.renameSync(partFile, zipFile);
    emitProgress();

    state.phase = "extracting";
    state.progress = 100;
    emitState();
    logLine(`extracting ${rel.version} (${loaded} bytes)`);
    if (relaunching) throw new Error("Обновление применяется при перезапуске");
    await extractZip(zipFile, finalDir);
    const pendingDir = path.relative(coreRoot(), finalDir).replace(/\\/g, "/");
    const sizeOnDisk = Number(rel.size) || loaded;
    const meta = {
      version: rel.version,
      tag: rel.tag || rel.version,
      dir: pendingDir,
      size: sizeOnDisk,
      downloadedAt: Date.now(),
      asset: rel.assetName || ""
    };
    const prevPendingDir = state.pending && state.pending.dir ? state.pending.dir : "";
    writeJson(pendingFile(), meta);
    state.pending = meta;
    state.phase = "ready";
    state.progress = 100;
    cleanupDownloadZip(rel.version);
    cleanupVersions([state.current.dir, pendingDir, prevPendingDir]);
    logLine(`staged ${rel.version} at ${pendingDir}`);
  } catch (e) {
    if (fd >= 0) {
      try { fs.closeSync(fd); } catch { }
    }
    rmrf(partFile);
    cleanupDownloadZip(rel.version);
    rmrf(finalDir);
    throw e;
  } finally {
    if (activeAbort === ctrl) activeAbort = null;
  }
}

function checkNow() {
  if (relaunching) return Promise.resolve(getState());
  if (busyPromise) return busyPromise;
  busyPromise = (async () => {
    state.error = "";
    state.phase = "checking";
    state.progress = 0;
    state.loaded = 0;
    emitState();
    try {
      const rel = await fetchLatest();
      if (initialized === false) init();
      if (relaunching) return getState();
      state.latest = {
        version: rel.version,
        tag: rel.tag,
        name: rel.name || rel.tag || rel.version,
        publishedAt: rel.publishedAt || "",
        assetName: rel.assetName || "",
        size: Number(rel.size) || 0
      };
      state.checkedAt = Date.now();
      logLine(`latest release ${rel.version} (current ${state.current.version})`);
      if (compareVersions(rel.version, state.current.version) > 0) {
        let ready = false;
        if (state.pending && state.pending.version === rel.version) {
          const pd = resolveDir(state.pending.dir || "");
          if (pd && findCoreBin(pd)) ready = true;
        }
        if (!ready) {
          const finalDir = path.join(versionsDir(), rel.version);
          await downloadAndStage(rel, finalDir);
          state.pending = {
            ...(state.pending || {}),
            version: rel.version,
            tag: rel.tag || rel.version,
            dir: path.relative(coreRoot(), finalDir).replace(/\\/g, "/")
          };
        }
        state.phase = "ready";
        state.progress = 100;
      } else {
        state.phase = state.pending ? "ready" : "idle";
        if (state.pending) state.progress = 100;
      }
      if (state.pending && state.phase === "ready") scheduleForcedRelaunch();
      return getState();
    } catch (e) {
      if (!relaunching) {
        state.phase = "error";
        state.error = String(e && e.message ? e.message : e);
        logLine("check failed: " + state.error);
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
  if (relaunching || relaunchTimer) return Promise.resolve(getState());
  if (settingsAuto() === false) return Promise.resolve(getState());
  return checkNow();
}

function scheduleForcedRelaunch(delay = 900) {
  if (relaunching || relaunchTimer) return;
  relaunchTimer = setTimeout(() => {
    relaunchTimer = 0;
    relaunch();
  }, Math.max(200, Number(delay) || 900));
  try { emitState(); } catch { }
}

function relaunch() {
  const { app } = require("electron");
  if (relaunching) return { ok: true, restarting: true };
  relaunching = true;
  if (relaunchTimer) {
    clearTimeout(relaunchTimer);
    relaunchTimer = 0;
  }
  try { if (activeAbort) activeAbort.abort(); } catch { }
  try { require("./ipatool").cancelAll(); } catch { }
  try { require("./proc").killAll(); } catch { }
  try { emitState(); } catch { }
  setImmediate(() => {
    logLine("relaunching");
    let scheduled = false;
    try {
      app.relaunch();
      scheduled = true;
    } catch {
      scheduled = false;
    }
    try { if (beforeRelaunch) beforeRelaunch(); } catch { }
    const shutdown = () => {
      try { app.exit(0); } catch { try { process.exit(0); } catch { } }
    };
    if (scheduled) setTimeout(shutdown, 180);
    else shutdown();
  });
  return { ok: true, restarting: true };
}

module.exports = {
  REPO,
  BUNDLED_CORE_VERSION,
  init,
  getState,
  checkNow,
  autoCheck,
  relaunch,
  isRestarting,
  setBeforeRelaunch,
  onState,
  onProgress,
  _pure: {
    versionParts,
    compareVersions,
    normalizeVersion,
    parseRelease,
    findCoreBin,
    hasCoreBin,
    extractZip,
    tarPath,
    scheduleForcedRelaunch
  }
};
