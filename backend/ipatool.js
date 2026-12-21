const { spawn } = require("child_process");
const path = require("path");
const { ipatool, exists } = require("./paths");
const { run, track, killTree, clean } = require("./proc");
const log = require("./logger");

const alive = new Map();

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
    return { ok: false, code: -1, stdout: "", stderr: "ipatool не найден: " + exe, missing: true };
  }
  const res = await run(exe, args, { timeout: options.timeout || 180000 });
  const text = clean(res.stdout + "\n" + res.stderr);
  log.log("ipatool", redactArgs(args).join(" ") + " → code " + res.code);
  return { ok: res.code === 0, code: res.code, stdout: res.stdout, stderr: res.stderr, text };
}

async function authInfo() {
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
  const needCode = /2fa|two.factor|verification code|auth code|code.*required|код/i.test(res.text) && !res.ok;
  return { ok: res.ok, needCode, text: res.text, error: res.ok ? "" : res.text };
}

async function revoke() {
  const res = await call(["auth", "revoke"], { timeout: 60000 });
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

async function listPurchases(all = false) {
  const year = new Date().getFullYear();
  const args = ["list-purchases", "--format", "json"];
  args.push(all ? "--all" : "--range", ...(all ? [] : [String(year) + "-all"]));
  const res = await call(args, { timeout: all ? 300000 : 90000 });
  const data = parseJson(res.stdout) || parseJson(res.text);
  let apps = (data && Array.isArray(data.apps) ? data.apps : []).map((a) => ({
    id: Number(a.id),
    name: a.name || "",
    kind: a.kind || "",
    price: a.price || "",
    date: a.purchaseDate || ""
  })).filter((a) => a.id);
  if (!apps.length && !all) {
    const full = await listPurchases(true);
    return full;
  }
  return { ok: res.ok || apps.length > 0, apps, text: res.text, error: res.ok ? "" : res.text };
}

async function listVersions(appId, bundle) {
  const args = ["list-versions"];
  if (bundle) args.push("-b", bundle);
  else args.push("-i", String(appId));
  args.push("--purchase");
  const res = await call(args, { timeout: 120000 });
  const m = res.text.match(/externalVersionIdentifiers=\[([^\]]*)\]/);
  let ids = [];
  if (m) {
    ids = m[1].split(",").map((s) => s.trim().replace(/^"|"$/g, "")).filter(Boolean);
  }
  return { ok: res.ok && ids.length > 0, ids, text: res.text, error: res.ok ? "" : res.text };
}

async function versionMetadata(appId, externalId) {
  const res = await call(["get-version-metadata", "-i", String(appId), "--external-version-id", String(externalId), "--format", "json"], { timeout: 90000 });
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

async function versionsWithMeta(appId, bundle, max = 8) {
  const listed = await listVersions(appId, bundle);
  if (!listed.ok) return { ok: false, versions: [], text: listed.text };
  const tail = listed.ids.slice(-max).reverse();
  const metas = await Promise.all(tail.map((id) => versionMetadata(appId, id)));
  const versions = metas
    .filter((meta) => meta.ok)
    .map((meta) => ({
      externalId: meta.externalId,
      version: meta.version || meta.externalId,
      releaseDate: meta.releaseDate || "",
      minOS: meta.minOS || ""
    }));
  return { ok: true, versions, total: listed.ids.length };
}

function downloadStream(opts, onLine) {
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
      child = track(spawn(exe, args, { windowsHide: true, cwd: opts.cwd || path.dirname(opts.output || exe) }));
    } catch (e) {
      resolve({ ok: false, error: String(e && e.message ? e.message : e) });
      return;
    }
    const jobId = opts.jobId;
    if (jobId) alive.set(String(jobId), child);
    let text = "";
    const emit = (chunk) => {
      const s = clean(chunk.toString());
      if (!s) return;
      text += s + "\n";
      if (typeof onLine === "function") onLine(s);
    };
    child.stdout.on("data", emit);
    child.stderr.on("data", emit);
    child.on("error", (e) => {
      if (jobId) alive.delete(String(jobId));
      resolve({ ok: false, error: String(e), text, file: opts.output });
    });
    child.on("close", (code) => {
      if (jobId) alive.delete(String(jobId));
      log.log("ipatool", args.join(" ") + " → code " + code);
      resolve({ ok: code === 0, code, text, file: opts.output });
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
  kv
};
