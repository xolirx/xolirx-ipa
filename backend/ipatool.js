const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { ipatool, exists } = require("./paths");
const { run, track, killTree, clean } = require("./proc");
const log = require("./logger");

const alive = new Map();
let sessionInvalid = false;
let revokeInflight = null;
const AUTH_FAILURE_RE = /not logged in|session expired|session (?:is )?invalid|invalid session|log in again|re-?login|sign in again|re-?authenticate|two-factor|2fa|auth code|verification code|authentication (?:failed|required)|failed to authenticate|unauthorized|unauthenticated|not authorized|login required|invalid credentials|incorrect password|wrong password|bad credentials|password[^\r\n]{0,40}(?:invalid|incorrect|changed|expired)|(?:invalid|incorrect)[^\r\n]{0,20}password|account file (?:is )?(?:corrupted|empty|too short)|failed to decrypt|wrong device or passphrase|not protected|run '?auth login'?|auth login -e|(?:\bHTTP\b|\bstatus\b|\bcode\b)[^\r\n]{0,16}\b(401|403)\b/i;
const VERSIONS_TTL = 6 * 60 * 60 * 1000;
const VERSIONS_MAX_ACTIVE = 2;
const VERSIONS_CACHE_MAX = 200;
const VERSIONS_CACHE_VERSION = 1;
const versionCache = new Map();
const versionInflight = new Map();
const versionsQueue = [];
let versionCacheLoaded = false;
let versionCacheTimer = 0;
let versionsActive = 0;

function userDataDir() {
  try {
    const { app } = require("electron");
    return app.getPath("userData");
  } catch {
    return "";
  }
}

function versionCacheFile() {
  const dir = userDataDir();
  return dir ? path.join(dir, "versions-cache.json") : "";
}

function loadVersionCache() {
  if (versionCacheLoaded) return;
  versionCacheLoaded = true;
  const file = versionCacheFile();
  if (!file) return;
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const items = raw && raw.items && typeof raw.items === "object" ? raw.items : {};
    for (const [key, entry] of Object.entries(items)) {
      if (!key || !entry || typeof entry !== "object") continue;
      if (!Number.isFinite(Number(entry.at)) || !entry.data || typeof entry.data !== "object") continue;
      if (!Array.isArray(entry.data.versions)) continue;
      versionCache.set(String(key).slice(0, 40), {
        at: Number(entry.at) || 0,
        data: {
          ok: !!entry.data.ok,
          versions: entry.data.versions.map((v) => ({
            externalId: String((v && v.externalId) || ""),
            version: String((v && v.version) || ""),
            releaseDate: String((v && v.releaseDate) || ""),
            minOS: String((v && v.minOS) || "")
          })).filter((v) => v.externalId || v.version),
          total: Number(entry.data.total) || 0
        }
      });
    }
  } catch {
    versionCache.clear();
  }
}

function saveVersionCacheNow() {
  if (versionCacheTimer) {
    clearTimeout(versionCacheTimer);
    versionCacheTimer = 0;
  }
  const file = versionCacheFile();
  if (!file) return;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const items = {};
    const keys = Array.from(versionCache.keys()).sort((a, b) => (versionCache.get(b).at || 0) - (versionCache.get(a).at || 0));
    for (const key of keys.slice(0, VERSIONS_CACHE_MAX)) items[key] = versionCache.get(key);
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify({ version: VERSIONS_CACHE_VERSION, items }), "utf8");
    fs.renameSync(tmp, file);
  } catch {

  }
}

function scheduleVersionCacheSave() {
  if (versionCacheTimer) return;
  versionCacheTimer = setTimeout(() => {
    versionCacheTimer = 0;
    saveVersionCacheNow();
  }, 500);
  if (versionCacheTimer && typeof versionCacheTimer.unref === "function") versionCacheTimer.unref();
}

function versionKey(appId, bundle) {
  const id = Number(appId);
  if (Number.isFinite(id) && id > 0) return String(id);
  return "b:" + String(bundle || "").trim().toLowerCase();
}

function readVersionCache(key) {
  loadVersionCache();
  const entry = versionCache.get(key);
  if (!entry || !entry.data || !entry.data.ok || !entry.data.versions.length) return null;
  return entry;
}

function writeVersionCache(key, data) {
  if (!key || !data || !data.ok || !Array.isArray(data.versions) || !data.versions.length) return;
  loadVersionCache();
  versionCache.delete(key);
  versionCache.set(key, {
    at: Date.now(),
    data: {
      ok: true,
      versions: data.versions.map((v) => ({
        externalId: String(v.externalId || ""),
        version: String(v.version || ""),
        releaseDate: String(v.releaseDate || ""),
        minOS: String(v.minOS || "")
      })),
      total: Number(data.total) || 0
    }
  });
  while (versionCache.size > VERSIONS_CACHE_MAX) {
    const first = versionCache.keys().next().value;
    versionCache.delete(first);
  }
  scheduleVersionCacheSave();
}

function pumpVersionsQueue() {
  while (versionsActive < VERSIONS_MAX_ACTIVE && versionsQueue.length) {
    const task = versionsQueue.shift();
    versionsActive += 1;
    Promise.resolve()
      .then(() => task.fn())
      .then((res) => task.resolve(res), () => task.resolve({ ok: false, versions: [], total: 0 }))
      .finally(() => {
        versionsActive = Math.max(0, versionsActive - 1);
        pumpVersionsQueue();
      });
  }
}

function enqueueVersions(fn, background) {
  if (background && (versionsActive >= 1 || versionsQueue.length)) return Promise.resolve(null);
  return new Promise((resolve) => {
    if (background) versionsQueue.unshift({ fn, resolve });
    else versionsQueue.push({ fn, resolve });
    pumpVersionsQueue();
  });
}

try {
  process.once("exit", () => {
    if (versionCacheTimer) saveVersionCacheNow();
  });
} catch {

}

function baseArgs() {
  return [];
}

function parseJson(text) {
  const src = String(text || "").trim();
  if (!src) return null;
  try {
    return JSON.parse(src);
  } catch {

  }
  const start = src.indexOf("{");
  const end = src.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(src.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  return null;
}

function kv(text) {
  const out = {};
  String(text || "").replace(/\r/g, "").split("\n").forEach((line) => {
    const m = line.match(/([A-Za-z][A-Za-z0-9_]*)=("[^"]*"|\S+)/g);
    if (!m) return;
    m.forEach((pair) => {
      const i = pair.indexOf("=");
      const k = pair.slice(0, i);
      let v = pair.slice(i + 1).trim();
      if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
      out[k] = v;
    });
  });
  return out;
}

function redactArgs(args) {
  const out = [];
  const secret = new Set(["-p", "--password", "-a", "--auth-code", "--keychain-passphrase"]);
  for (let i = 0; i < args.length; i++) {
    out.push(args[i]);
    if (secret.has(args[i]) && i + 1 < args.length) out.push("***");
  }
  return out;
}

async function call(args, options = {}) {
  const exe = ipatool();
  if (!exists(exe)) {
    const msg = "ipatool не найден: " + exe;
    return { ok: false, code: -1, stdout: "", stderr: msg, text: msg, missing: true };
  }
  const res = await run(exe, args, { timeout: options.timeout || 180000 });
  const text = clean(res.stdout + "\n" + res.stderr);
  log.log("ipatool", redactArgs(args).join(" ") + " → code " + res.code);
  return { ok: res.code === 0, code: res.code, stdout: res.stdout, stderr: res.stderr, text, timeout: !!res.timeout };
}

function authErrorText(text) {
  return AUTH_FAILURE_RE.test(String(text || ""));
}

async function invalidateSession() {
  sessionInvalid = true;
  if (!revokeInflight) {
    revokeInflight = call(["auth", "revoke"], { timeout: 30000 }).catch(() => null).finally(() => { revokeInflight = null; });
  }
  try { await revokeInflight; } catch { }
}

async function authInfo() {
  if (sessionInvalid) {
    return { ok: false, email: "", name: "", storefront: "", text: "session expired", error: "session expired" };
  }
  const res = await call(["auth", "info"], { timeout: 60000 });
  const data = kv(res.text);
  const success = /success=true/i.test(res.text) || String(data.success || "").toLowerCase() === "true";
  return {
    ok: success,
    email: data.email || "",
    name: data.name || "",
    storefront: (data.storefront || "").toLowerCase(),
    text: res.text,
    error: success ? "" : res.text
  };
}

async function login(email, password, authCode) {
  const args = ["auth", "login", "-e", String(email || "").trim(), "-p", String(password || "")];
  if (authCode) args.push("-a", String(authCode).trim());
  const res = await call(args, { timeout: 120000 });
  if (res.ok) sessionInvalid = false;
  const needCode = /2fa|two.factor|verification code|auth code|code.*required|код/i.test(res.text) && !res.ok;
  return { ok: res.ok, needCode, text: res.text, error: res.ok ? "" : res.text };
}

async function revoke() {
  const res = await call(["auth", "revoke"], { timeout: 60000 });
  if (res.ok) sessionInvalid = false;
  return { ok: res.ok, text: res.text };
}

async function search(term, limit = 25) {
  const res = await call(["search", String(term || ""), "-l", String(limit), "--format", "json"], { timeout: 90000 });
  const data = parseJson(res.stdout) || parseJson(res.text);
  const apps = (data && Array.isArray(data.apps) ? data.apps : []).map((a) => ({
    id: Number(a.id),
    name: a.name || "",
    bundle: a.bundleID || a.bundleId || "",
    version: a.version || "",
    price: a.price
  })).filter((a) => a.id);
  return { ok: res.ok || apps.length > 0, apps, text: res.text, error: res.ok ? "" : res.text };
}

async function purchase(appId, bundle) {
  const args = ["purchase"];
  if (bundle) args.push("-b", bundle);
  else args.push("-i", String(appId));
  const res = await call(args, { timeout: 120000 });
  return { ok: res.ok, text: res.text, error: res.ok ? "" : res.text };
}

async function listPurchasesOnce(all, timeout) {
  const year = new Date().getFullYear();
  const args = ["list-purchases", "--format", "json"];
  args.push(all ? "--all" : "--range", ...(all ? [] : [String(year) + "-all"]));
  const res = await call(args, { timeout });
  const data = parseJson(res.stdout) || parseJson(res.text);
  const apps = (data && Array.isArray(data.apps) ? data.apps : []).map((a) => ({
    id: Number(a.id),
    name: a.name || "",
    kind: a.kind || "",
    price: a.price || "",
    date: a.purchaseDate || ""
  })).filter((a) => a.id);
  const raw = [res.text, res.stderr, res.stdout].filter(Boolean).join("\n");
  const authInvalid = !res.ok && authErrorText(raw);
  if (authInvalid) await invalidateSession();
  const parsedOk = !!(data && Array.isArray(data.apps));
  const badShape = res.ok && !parsedOk;
  const ok = (res.ok && parsedOk) || apps.length > 0;
  const errorKind = ok ? "" : (authInvalid ? "auth" : (res.timeout ? "timeout" : "other"));
  return {
    ok,
    apps,
    text: res.text,
    error: ok ? "" : (res.timeout ? "timeout" : (badShape ? "list-purchases: неожиданный ответ ipatool" : res.text)),
    authInvalid,
    timeout: !!res.timeout,
    errorKind
  };
}

async function listPurchases(all = false) {
  const timeout = all ? 180000 : 90000;
  let res = await listPurchasesOnce(!!all, timeout);
  if (!res.ok && !res.authInvalid && !res.timeout) {
    const retry = await listPurchasesOnce(!!all, timeout);
    if (retry.ok || retry.authInvalid || retry.errorKind !== "timeout") res = retry;
  }
  if (res.ok && !res.authInvalid && !res.apps.length && !all) {
    res = await listPurchasesOnce(true, 180000);
  }
  return res;
}

async function listVersions(appId, bundle) {
  const args = ["list-versions"];
  if (bundle) args.push("-b", bundle);
  else args.push("-i", String(appId));
  args.push("--purchase");
  const res = await call(args, { timeout: 30000 });
  const m = res.text.match(/externalVersionIdentifiers=\[([^\]]*)\]/);
  let ids = [];
  if (m) {
    ids = m[1].split(",").map((s) => s.trim().replace(/^"|"$/g, "")).filter(Boolean);
  }
  return { ok: res.ok && ids.length > 0, ids, text: res.text, error: res.ok ? "" : res.text };
}

async function versionMetadata(appId, externalId) {
  const res = await call(["get-version-metadata", "-i", String(appId), "--external-version-id", String(externalId), "--format", "json"], { timeout: 25000 });
  const data = parseJson(res.stdout) || parseJson(res.text) || kv(res.text);
  return {
    ok: res.ok,
    externalId: String(externalId),
    version: data.displayVersion || "",
    releaseDate: data.releaseDate || "",
    minOS: data.minimumOSVersion || "",
    text: res.text
  };
}

async function fetchVersionsWithMeta(appId, bundle, max = 8) {
  const listed = await listVersions(appId, bundle);
  if (!listed.ok) return { ok: false, versions: [], total: 0 };
  const tail = listed.ids.slice(-max).reverse();
  const metas = await Promise.all(tail.map((id) => versionMetadata(appId, id).catch(() => ({ ok: false, externalId: id }))));
  const versions = metas
    .filter((meta) => meta && meta.ok)
    .map((meta) => ({
      externalId: meta.externalId,
      version: meta.version || meta.externalId,
      releaseDate: meta.releaseDate || "",
      minOS: meta.minOS || ""
    }));
  return { ok: true, versions, total: listed.ids.length };
}

function refreshVersions(key, appId, bundle, max, onFresh, background) {
  const existing = versionInflight.get(key);
  if (existing) return existing;
  const task = enqueueVersions(async () => {
    const result = await fetchVersionsWithMeta(appId, bundle, max);
    if (result && result.ok && result.versions.length) {
      writeVersionCache(key, result);
      if (onFresh) {
        try { onFresh({ ok: true, versions: result.versions.slice(), total: result.total }); } catch { }
      }
    }
    return result;
  }, background);
  const promise = task.then((res) => {
    versionInflight.delete(key);
    return res;
  }, (err) => {
    versionInflight.delete(key);
    return { ok: false, versions: [], total: 0, error: String(err && err.message ? err.message : err) };
  });
  versionInflight.set(key, promise);
  return promise;
}

async function versionsWithMeta(appId, bundle, max = 8, opts = {}) {
  const key = versionKey(appId, bundle);
  const onFresh = typeof opts.onFresh === "function" ? opts.onFresh : null;
  const background = !!opts.background;
  const cached = readVersionCache(key);
  if (cached) {
    const stale = Date.now() - cached.at > VERSIONS_TTL;
    if (stale) refreshVersions(key, appId, bundle, max, onFresh, true).catch(() => {});
    return { ok: true, versions: cached.data.versions.slice(), total: cached.data.total, cached: true, stale };
  }
  const fresh = await refreshVersions(key, appId, bundle, max, onFresh, background);
  if (!fresh) return { ok: false, versions: [], total: 0, busy: true };
  return { ...fresh, cached: false, stale: false };
}

function parseSizeMB(raw) {
  const s = String(raw || "").trim();
  const m = s.match(/([\d.,]+)\s*(KB|MB|GB|B)?/i);
  if (!m) return null;
  const n = parseFloat(m[1].replace(",", "."));
  if (!Number.isFinite(n)) return null;
  const unit = String(m[2] || "MB").toUpperCase();
  if (unit === "GB") return +(n * 1024).toFixed(2);
  if (unit === "KB") return +(n / 1024).toFixed(3);
  if (unit === "B") return +(n / 1048576).toFixed(4);
  return +n.toFixed(2);
}

function parseSpeedMB(raw, unit) {
  const n = parseFloat(String(raw || "").replace(",", "."));
  if (!Number.isFinite(n)) return null;
  const u = String(unit || "MB").toUpperCase();
  if (u === "KB") return +(n / 1024).toFixed(3);
  if (u === "GB") return +(n * 1024).toFixed(2);
  if (u === "B") return +(n / 1048576).toFixed(4);
  return +n.toFixed(2);
}

function parseProgress(line) {
  const s = String(line || "").replace(/\x1b\[[0-9;]*m/g, "");
  if (!s.trim()) return null;
  const out = {};
  let m = s.match(/PROGRESS:\s*(\d{1,3})/);
  if (m) out.percent = Math.max(0, Math.min(100, Number(m[1])));
  m = s.match(/(\d{1,3}(?:[.,]\d+)?)\s*%/);
  if (m) {
    const n = Math.max(0, Math.min(100, parseFloat(m[1].replace(",", "."))));
    if (Number.isFinite(n)) out.percent = n;
  }
  m = s.match(/\(([^()]*?)\s*\/\s*([^(),]*?),\s*([\d.,]+)\s*(KB|MB|GB)\/s\)/i);
  if (m) {
    out.loaded = parseSizeMB(m[1]);
    out.total = parseSizeMB(m[2]);
    out.speed = parseSpeedMB(m[3], m[4]);
  } else {
    m = s.match(/\(([^(),]+?),\s*([\d.,]+)\s*(KB|MB|GB)\/s\)/i);
    if (m) {
      out.loaded = parseSizeMB(m[1]);
      out.speed = parseSpeedMB(m[2], m[3]);
    }
  }
  if (out.speed == null) {
    m = s.match(/([\d.,]+)\s*(KB|MB|GB)\/s/i);
    if (m) out.speed = parseSpeedMB(m[1], m[2]);
  }
  return Object.keys(out).length ? out : null;
}

function segmentReader(onSegment) {
  let buf = "";
  return {
    push(chunk) {
      buf += chunk.toString();
      if (buf.length > 16384) {
        const part = buf;
        buf = "";
        if (part.trim()) onSegment(part);
        return;
      }
      let idx = buf.search(/[\r\n]/);
      while (idx >= 0) {
        const seg = buf.slice(0, idx);
        let skip = 1;
        if (buf[idx] === "\r" && buf[idx + 1] === "\n") skip = 2;
        buf = buf.slice(idx + skip);
        if (seg.trim()) onSegment(seg);
        idx = buf.search(/[\r\n]/);
      }
    },
    flush() {
      if (buf.trim()) onSegment(buf);
      buf = "";
    }
  };
}

function downloadStream(opts, onLine, onProgress) {
  return new Promise((resolve) => {
    const exe = ipatool();
    if (!exists(exe)) {
      resolve({ ok: false, error: "ipatool не найден: " + exe, missing: true });
      return;
    }
    const args = ["download"];
    if (opts.bundle) args.push("-b", String(opts.bundle));
    else args.push("-i", String(opts.appId));
    if (opts.output) args.push("-o", opts.output);
    if (opts.versionId) args.push("--external-version-id", String(opts.versionId));
    if (opts.purchase) args.push("--purchase");

    let child;
    try {
      const spawnOpts = { windowsHide: true, cwd: opts.cwd || path.dirname(opts.output || exe) };
      if (opts.env && typeof opts.env === "object") spawnOpts.env = { ...process.env, ...opts.env };
      child = track(spawn(exe, args, spawnOpts));
    } catch (e) {
      resolve({ ok: false, error: String(e && e.message ? e.message : e) });
      return;
    }
    const jobId = opts.jobId;
    if (jobId) alive.set(String(jobId), child);
    let text = "";
    const handleSegment = (seg) => {
      const s = clean(seg);
      if (!s) return;
      text += s + "\n";
      if (typeof onLine === "function") onLine(s);
      const p = parseProgress(seg);
      if (p && typeof onProgress === "function") {
        try { onProgress(p); } catch { }
      }
    };
    const outReader = segmentReader(handleSegment);
    const errReader = segmentReader(handleSegment);
    child.stdout.on("data", (d) => outReader.push(d));
    child.stderr.on("data", (d) => errReader.push(d));
    child.on("error", (e) => {
      if (jobId) alive.delete(String(jobId));
      resolve({ ok: false, error: String(e), text, file: opts.output });
    });
    child.on("close", async (code) => {
      const cancelled = !!(jobId && !alive.has(String(jobId)));
      if (jobId) alive.delete(String(jobId));
      try { outReader.flush(); } catch { }
      try { errReader.flush(); } catch { }
      log.log("ipatool", args.join(" ") + " → code " + code);
      let authInvalid = false;
      if (code !== 0 && !cancelled && authErrorText(text)) {
        authInvalid = true;
        try { await invalidateSession(); } catch { }
      }
      resolve({ ok: code === 0, code, text, file: opts.output, authInvalid });
    });
  });
}

function cancel(jobId) {
  const child = alive.get(String(jobId));
  if (!child) return false;
  alive.delete(String(jobId));
  try {
    if (child.pid) killTree(child.pid, true);
  } catch {

  }
  try {
    child.kill();
  } catch {

  }
  return true;
}

function cancelAll() {
  let count = 0;
  for (const [jobId, child] of Array.from(alive.entries())) {
    alive.delete(jobId);
    try {
      if (child && child.pid) killTree(child.pid, true);
      if (child) child.kill();
      count += 1;
    } catch {

    }
  }
  return count;
}

module.exports = {
  authInfo,
  login,
  revoke,
  search,
  purchase,
  listPurchases,
  listVersions,
  versionMetadata,
  versionsWithMeta,
  downloadStream,
  cancel,
  cancelAll,
  parseJson,
  parseProgress,
  kv
};
