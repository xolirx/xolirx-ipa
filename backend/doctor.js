const fs = require("fs");
const path = require("path");
const { app, net, dialog } = require("electron");
const paths = require("./paths");
const settings = require("./settings");
const logger = require("./logger");
const coreUpdate = require("./core-update");
const ipatool = require("./ipatool");

const IDS = ["ipatool", "core", "drivers", "network", "github", "folder"];
const REPO = "xolirx/xolirx-ipa";
const GITHUB_API = `https://api.github.com/repos/${REPO}/releases/latest`;
const NETWORK_URL = "https://itunes.apple.com/lookup?id=284882215&country=us";

let lastResults = null;

function L(lang, ru, en) {
  return lang === "en" ? en : ru;
}

function trimText(value, n = 200) {
  const s = String(value == null ? "" : value).replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

async function httpProbe(url, headers, timeout = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  const started = Date.now();
  try {
    const res = await net.fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "XOLIRX-IPA-Doctor/2.1", ...(headers || {}) },
      cache: "no-store"
    });
    let body = "";
    try { body = await res.text(); } catch { body = ""; }
    return { ok: !!res.ok, status: Number(res.status) || 0, ms: Date.now() - started, body };
  } catch (e) {
    const msg = String(e && e.message ? e.message : e);
    return { ok: false, status: 0, ms: Date.now() - started, error: /abort/i.test(msg) ? "timeout" : msg };
  } finally {
    clearTimeout(timer);
  }
}

async function checkIpatool(lang) {
  const exe = paths.ipatool();
  let ok = false;
  let size = 0;
  try {
    size = fs.statSync(exe).size;
    ok = size > 100000;
  } catch { ok = false; }
  const base = path.basename(exe || "");
  const ver = (base.match(/(\d+\.\d+\.\d+)/) || [])[1] || "";
  if (!ok) {
    return {
      id: "ipatool",
      status: "error",
      fixable: true,
      detail: L(lang, "ipatool не найден в папке bin", "ipatool was not found in the bin folder")
    };
  }
  return {
    id: "ipatool",
    status: "ok",
    detail: `${ver ? "v" + ver + " · " : ""}${base}`
  };
}

async function checkCore(lang) {
  let st = null;
  try { st = coreUpdate.getState(); } catch { st = null; }
  const cur = (st && st.current) || {};
  const version = String(cur.version || "");
  if (!version) {
    return {
      id: "core",
      status: "error",
      fixable: true,
      detail: L(lang, "Ядро IPA_Downloader не найдено", "IPA_Downloader core is missing")
    };
  }
  if (st.phase === "error") {
    return {
      id: "core",
      status: "error",
      fixable: true,
      detail: L(lang, `Ошибка обновления ядра: ${trimText(st.error, 140)}`, `Core update error: ${trimText(st.error, 140)}`)
    };
  }
  const source = cur.source === "update"
    ? L(lang, "обновлённое", "updated")
    : L(lang, "встроенное", "bundled");
  const pending = st.pending && st.pending.version ? String(st.pending.version) : "";
  let detail = L(lang, `Ядро v${version} · ${source}`, `Core v${version} · ${source}`);
  if (pending) detail += L(lang, ` · готово к установке: v${pending}`, ` · ready to install: v${pending}`);
  return { id: "core", status: "ok", detail };
}

async function checkDrivers(lang) {
  const exeId = paths.ideviceId();
  const binDir = path.dirname(exeId);
  const required = ["idevice_id", "ideviceinfo", "ideviceinstaller"];
  const missing = required.filter((name) => !paths.exists(paths.tool(name)));
  const dlls = ["libimobiledevice-1.0.dll", "libplist-2.0.dll"].filter((f) => !fs.existsSync(path.join(binDir, f)));
  if (missing.length || dlls.length) {
    const parts = [...missing.map((m) => m + ".exe"), ...dlls];
    return {
      id: "drivers",
      status: "error",
      fixable: true,
      detail: L(lang, `Не найдены: ${parts.join(", ")}`, `Missing: ${parts.join(", ")}`)
    };
  }
  return {
    id: "drivers",
    status: "ok",
    detail: L(lang, "idevice_id, ideviceinfo, ideviceinstaller · DLL на месте", "idevice_id, ideviceinfo, ideviceinstaller · DLLs present")
  };
}

async function checkNetwork(lang) {
  const r = await httpProbe(NETWORK_URL, { Accept: "application/json" }, 8000);
  if (r.ok) {
    return {
      id: "network",
      status: "ok",
      detail: L(lang, `Apple Store API · HTTP ${r.status} · ${r.ms} мс`, `Apple Store API · HTTP ${r.status} · ${r.ms} ms`)
    };
  }
  const reason = r.error === "timeout"
    ? L(lang, "превышено время ожидания", "timed out")
    : (r.error || `HTTP ${r.status}`);
  return {
    id: "network",
    status: "error",
    fixable: false,
    detail: L(lang, `Нет доступа к Apple Store API: ${trimText(reason, 120)}`, `Apple Store API is unreachable: ${trimText(reason, 120)}`)
  };
}

async function checkGitHub(lang) {
  const r = await httpProbe(GITHUB_API, { Accept: "application/vnd.github+json" }, 8000);
  if (r.ok) {
    let tag = "";
    try { tag = String(JSON.parse(r.body).tag_name || ""); } catch { tag = ""; }
    return {
      id: "github",
      status: "ok",
      detail: `GitHub API${tag ? " · " + tag : ""} · HTTP ${r.status} · ${r.ms} ${L(lang, "мс", "ms")}`
    };
  }
  if (r.status === 403 || r.status === 429) {
    return {
      id: "github",
      status: "warn",
      fixable: false,
      detail: L(lang, `GitHub API временно ограничил запросы (HTTP ${r.status})`, `GitHub API is rate-limited (HTTP ${r.status})`)
    };
  }
  const reason = r.error === "timeout"
    ? L(lang, "превышено время ожидания", "timed out")
    : (r.error || `HTTP ${r.status}`);
  return {
    id: "github",
    status: "error",
    fixable: false,
    detail: L(lang, `Нет доступа к GitHub API: ${trimText(reason, 120)}`, `GitHub API is unreachable: ${trimText(reason, 120)}`)
  };
}

async function checkFolder(lang) {
  let dir = "";
  try { dir = settings.downloadsDir(); } catch (e) { dir = String(settings.load().downloadsDir || ""); }
  try {
    fs.mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, ".xolirx-doctor-write-test");
    fs.writeFileSync(probe, "ok");
    fs.unlinkSync(probe);
  } catch (e) {
    const msg = trimText(e && e.message ? e.message : e, 120);
    return {
      id: "folder",
      status: "error",
      fixable: true,
      detail: L(lang, `Нет доступа на запись: ${dir} (${msg})`, `Folder is not writable: ${dir} (${msg})`)
    };
  }
  let freeGB = 0;
  try {
    const st = fs.statfsSync(dir);
    freeGB = +((Number(st.bavail) * Number(st.bsize)) / 1073741824).toFixed(1);
  } catch { freeGB = 0; }
  return {
    id: "folder",
    status: "ok",
    detail: L(
      lang,
      `Доступна для записи${freeGB ? ` · свободно ${freeGB} ГБ` : ""}`,
      `Writable${freeGB ? ` · ${freeGB} GB free` : ""}`
    )
  };
}

const CHECKS = {
  ipatool: checkIpatool,
  core: checkCore,
  drivers: checkDrivers,
  network: checkNetwork,
  github: checkGitHub,
  folder: checkFolder
};

function orderResults(list) {
  const byId = new Map(list.map((r) => [r.id, r]));
  return IDS.map((id) => byId.get(id)).filter(Boolean);
}

async function run(opts = {}) {
  const lang = opts.lang === "en" ? "en" : "ru";
  const out = [];
  const tasks = IDS.map(async (id) => {
    let r = null;
    try {
      r = await CHECKS[id](lang);
    } catch (e) {
      r = {
        id,
        status: "error",
        fixable: false,
        detail: L(lang, `Ошибка проверки: ${trimText(e && e.message ? e.message : e, 140)}`, `Check failed: ${trimText(e && e.message ? e.message : e, 140)}`)
      };
    }
    if (!r || !r.id) r = { id, status: "error", fixable: false, detail: "—" };
    out.push(r);
    if (typeof opts.onUpdate === "function") {
      try { opts.onUpdate(orderResults(out.slice())); } catch { }
    }
    return r;
  });
  const results = orderResults(await Promise.all(tasks));
  lastResults = {
    ok: true,
    checks: results,
    checkedAt: Date.now(),
    errors: results.filter((r) => r.status === "error").length,
    warns: results.filter((r) => r.status === "warn").length
  };
  return { ...lastResults, checks: results.map((r) => ({ ...r })) };
}

async function fix(opts = {}) {
  const lang = opts.lang === "en" ? "en" : "ru";
  const before = await run({ lang });
  const fixed = [];
  const failed = [];
  const badIds = before.checks.filter((c) => c.status === "error").map((c) => c.id);

  if (badIds.includes("folder")) {
    let ok = false;
    try {
      const dir = settings.downloadsDir();
      fs.mkdirSync(dir, { recursive: true });
      const probe = path.join(dir, ".xolirx-doctor-write-test");
      fs.writeFileSync(probe, "ok");
      fs.unlinkSync(probe);
      ok = true;
    } catch (e) {
      failed.push({ id: "folder", error: trimText(e && e.message ? e.message : e, 160) });
    }
    if (ok) fixed.push("folder");
  }

  const coreIds = badIds.filter((id) => id === "ipatool" || id === "drivers" || id === "core");
  let staged = false;
  if (coreIds.length) {
    try {
      const st = await coreUpdate.checkNow();
      staged = !!(st && ((st.pending && st.pending.version) || st.phase === "ready"));
      for (const id of coreIds) {
        let after = null;
        try { after = await CHECKS[id](lang); } catch { after = null; }
        if (after && after.status === "ok") fixed.push(id);
        else if (staged) fixed.push(id);
        else failed.push({ id, error: after ? after.detail : "—" });
      }
    } catch (e) {
      for (const id of coreIds) failed.push({ id, error: trimText(e && e.message ? e.message : e, 160) });
    }
  }

  for (const id of badIds) {
    if (id === "folder" || coreIds.includes(id)) continue;
    const chk = before.checks.find((c) => c.id === id);
    failed.push({ id, error: chk ? chk.detail : "—" });
  }

  const after = await run({ lang });
  const remaining = after.checks.filter((c) => c.status === "error").map((c) => c.id);
  const restartRequired = !!staged && remaining.some((id) => id === "core" || id === "ipatool" || id === "drivers");
  return {
    ok: true,
    fixed,
    failed,
    remaining,
    restartRequired,
    staged,
    results: after
  };
}

function stampNow() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

async function exportLog(opts = {}) {
  const lang = opts.lang === "en" ? "en" : "ru";
  let results = lastResults;
  if (!results || !Array.isArray(results.checks) || !results.checks.length) {
    results = await run({ lang });
  }
  let info = {};
  try {
    info = await ipatool.authInfo();
  } catch { info = { ok: false }; }
  let st = {};
  try { st = coreUpdate.getState(); } catch { st = {}; }
  const cur = st.current || {};
  const lines = [];
  lines.push("XOLIRX IPA · " + L(lang, "отчёт Доктора", "Doctor report"));
  lines.push(L(lang, "Дата", "Date") + ": " + new Date().toISOString());
  lines.push(L(lang, "Приложение", "App") + `: v${app.getVersion()} · Electron ${process.versions.electron} · Node ${process.versions.node} · ${process.platform}`);
  lines.push(L(lang, "Ядро", "Core") + `: v${cur.version || "—"} (${cur.source || "—"})`);
  lines.push("Apple ID: " + (info.ok ? L(lang, "подключён", "connected") : L(lang, "не подключён", "not connected")) + (info.storefront ? " · " + info.storefront : ""));
  lines.push(L(lang, "Папка загрузок", "Downloads folder") + `: ${settings.load().downloadsDir || "—"}`);
  lines.push("");
  lines.push(L(lang, "Проверки", "Checks") + ":");
  for (const c of results.checks || []) {
    const mark = c.status === "ok" ? "OK" : c.status === "warn" ? "WARN" : "ERROR";
    lines.push(`[${mark}] ${c.id}: ${c.detail}`);
  }
  lines.push("");
  lines.push(L(lang, "Журнал", "Log") + ":");
  lines.push(logger.read(500) || "(empty)");
  const text = lines.join("\r\n") + "\r\n";

  const stamp = stampNow();
  const defaultPath = path.join(app.getPath("documents"), `XOLIRX-IPA-log-${stamp}.txt`);
  let picked = null;
  try {
    picked = await dialog.showSaveDialog(opts.win || undefined, {
      title: L(lang, "Экспорт лога Доктора", "Export Doctor log"),
      defaultPath,
      filters: [{ name: "TXT", extensions: ["txt"] }]
    });
  } catch (e) {
    return { ok: false, error: trimText(e && e.message ? e.message : e, 160) };
  }
  if (!picked || picked.canceled || !picked.filePath) return { ok: false, canceled: true };
  try {
    fs.writeFileSync(picked.filePath, text, "utf8");
    logger.log("doctor", "log exported " + picked.filePath);
    return { ok: true, path: picked.filePath };
  } catch (e) {
    return { ok: false, error: trimText(e && e.message ? e.message : e, 160) };
  }
}

module.exports = { run, fix, exportLog, IDS };
