const { app, BrowserWindow, ipcMain, dialog, shell, Menu, net, Tray, Notification, clipboard, nativeImage } = require("electron");
const path = require("path");
const fs = require("fs");

const settings = require("./backend/settings");
const logger = require("./backend/logger");
const ipatool = require("./backend/ipatool");
const device = require("./backend/device");
const library = require("./backend/library");
const appstore = require("./backend/appstore");
const coreUpdate = require("./backend/core-update");
const appUpdate = require("./backend/app-update");
const icons = require("./backend/icons");
const proc = require("./backend/proc");
const queue = require("./backend/queue");
const doctor = require("./backend/doctor");
const throttle = require("./backend/throttle");

let win = null;
let tray = null;
let autoCoreTimer = null;
let autoAppTimer = null;
let quitting = false;
const startHidden = process.argv.includes("--hidden");
const RESTART_BLOCK = { ok: false, error: "Приложение перезапускается для применения обновления", restarting: true };
const guardRestart = () => quitting || coreUpdate.isRestarting() || appUpdate.isRestarting();
const notified = { core: "", app: "", tray: false };

function isEn() {
  try { return settings.load().lang === "en"; } catch { return false; }
}

function trimText(value, n = 180) {
  const s = String(value == null ? "" : value).replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

function versionNewer(a, b) {
  const pa = String(a || "").replace(/^v/i, "").split(/[^0-9]+/).filter(Boolean).map(Number);
  const pb = String(b || "").replace(/^v/i, "").split(/[^0-9]+/).filter(Boolean).map(Number);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i += 1) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) {
    win.webContents.send(channel, payload);
  }
}

function showWindow() {
  try {
    if (!win || win.isDestroyed()) {
      createWindow();
      return;
    }
    if (win.isMinimized()) win.restore();
    if (!win.isVisible()) win.show();
    win.focus();
    if (tray) tray.setToolTip("XOLIRX IPA");
  } catch { }
}

function quitApp() {
  quitting = true;
  try { app.quit(); } catch { }
}

function notify(title, body) {
  try {
    if (settings.load().notifications === false) return;
    if (!Notification.isSupported()) return;
    const n = new Notification({
      title: String(title || "XOLIRX IPA"),
      body: String(body || ""),
      icon: trayIconPath(),
      silent: false
    });
    n.on("click", () => showWindow());
    n.show();
  } catch { }
}

function trayIconPath() {
  const ico = path.join(__dirname, "assets", "icon.ico");
  try {
    if (fs.existsSync(ico)) return ico;
  } catch { }
  return path.join(__dirname, "assets", "icon-64.png");
}

function trayImage() {
  try {
    const img = nativeImage.createFromPath(trayIconPath());
    if (!img.isEmpty()) return img.resize({ width: 16, height: 16 });
  } catch { }
  try {
    return nativeImage.createFromPath(path.join(__dirname, "assets", "icon.png"));
  } catch { return nativeImage.createEmpty(); }
}

function refreshTray() {
  if (!tray || tray.isDestroyed()) return;
  const en = isEn();
  const items = [
    { label: en ? "Open XOLIRX IPA" : "Открыть XOLIRX IPA", click: () => showWindow() },
    {
      label: en ? "Downloads" : "Загрузки",
      click: () => {
        showWindow();
        send("app:navigate", "downloads");
      }
    },
    { type: "separator" },
    {
      label: en ? "Check for updates" : "Проверить обновления",
      click: () => {
        showWindow();
        checkAllUpdates();
      }
    },
    { type: "separator" },
    { label: en ? "Quit" : "Выход", click: () => quitApp() }
  ];
  try {
    tray.setToolTip("XOLIRX IPA");
    tray.setContextMenu(Menu.buildFromTemplate(items));
  } catch { }
}

function createTray() {
  if (tray && !tray.isDestroyed()) return;
  try {
    tray = new Tray(trayImage());
    tray.on("click", () => showWindow());
    tray.on("double-click", () => showWindow());
    refreshTray();
  } catch (e) {
    logger.log("tray", "create failed: " + String(e && e.message ? e.message : e));
    tray = null;
  }
}

function checkAllUpdates() {
  if (guardRestart()) return;
  try { coreUpdate.checkNow().catch(() => { }); } catch { }
  try { appUpdate.checkNow().catch(() => { }); } catch { }
}

function applyLoginItem(enabled) {
  if (!app.isPackaged) return;
  try {
    if (process.platform === "win32") {
      app.setLoginItemSettings({ openAtLogin: !!enabled, path: process.execPath, args: ["--hidden"] });
    } else {
      app.setLoginItemSettings({ openAtLogin: !!enabled });
    }
  } catch { }
}

function notifyTrayHint() {
  if (notified.tray) return;
  notified.tray = true;
  const en = isEn();
  notify(
    en ? "XOLIRX IPA is still running" : "XOLIRX IPA свёрнута в трей",
    en ? "Downloads and auto-install keep working. Click the tray icon to open." : "Загрузки и автоустановка продолжают работать. Нажмите на значок в трее, чтобы открыть."
  );
}

function createWindow() {
  const saved = settings.load().lastWindow || {};
  win = new BrowserWindow({
    width: saved.width || 1360,
    height: saved.height || 900,
    x: saved.x,
    y: saved.y,
    minWidth: 1040,
    minHeight: 680,
    show: false,
    backgroundColor: "#121212",
    autoHideMenuBar: true,
    title: "XOLIRX IPA",
    icon: path.join(__dirname, "assets", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  });

  Menu.setApplicationMenu(null);
  win.webContents.on("did-finish-load", () => {
    win.webContents.setVisualZoomLevelLimits(1, 1);
  });
  win.loadFile(path.join(__dirname, "index.html"));

  win.once("ready-to-show", () => {
    if (!win) return;
    if (!startHidden || !tray) win.show();
  });

  win.on("close", (e) => {
    if (!win) return;
    try {
      const b = win.getBounds();
      settings.save({ lastWindow: b });
    } catch { }
    if (quitting || coreUpdate.isRestarting() || appUpdate.isRestarting()) return;
    try {
      if (settings.load().minimizeToTray) {
        e.preventDefault();
        win.hide();
        notifyTrayHint();
      }
    } catch { }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });

  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith("file://")) {
      e.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  win.webContents.on("render-process-gone", (_e, details) => {
    logger.log("renderer", "process gone: " + JSON.stringify(details));
  });
}

function onQueueEvent(ev) {
  try { send("queue:event", ev); } catch { }
  if (!ev || !ev.job) return;
  try {
    const active = !!(win && !win.isDestroyed() && win.isVisible() && win.isFocused() && !win.isMinimized());
    if (active || settings.load().notifications === false) return;
    const en = isEn();
    const name = ev.job.name || (en ? "App" : "Приложение");
    if (ev.type === "done" && !ev.auto) {
      notify(
        en ? `Download complete · ${name}` : `Загрузка завершена · ${name}`,
        en ? "IPA is saved to the downloads folder." : "IPA сохранён в папку загрузок."
      );
    } else if (ev.type === "error") {
      notify(
        en ? `Download failed · ${name}` : `Ошибка загрузки · ${name}`,
        trimText(ev.job.error || "—", 160)
      );
    } else if (ev.type === "installed") {
      const dev = ev.job.deviceName || ev.job.targetUdid || "iPhone";
      notify(
        en ? `Installed · ${name}` : `Установлено · ${name}`,
        en ? `Device: ${dev}` : `Устройство: ${dev}`
      );
    } else if (ev.type === "install-error") {
      const err = ev.error || ev.job.installError || "";
      if (err === "no-device") {
        notify(
          en ? `Install skipped · ${name}` : `Установка пропущена · ${name}`,
          en ? "No iPhone is connected." : "iPhone не подключён."
        );
      } else if (err && err !== "no-file") {
        notify(en ? `Install failed · ${name}` : `Ошибка установки · ${name}`, trimText(err, 160));
      }
    }
  } catch { }
}

function maybeNotifyCore(snap) {
  try {
    if (!snap || !snap.latest || !snap.latest.version) return;
    const latest = String(snap.latest.version);
    const current = String((snap.current && snap.current.version) || "");
    if (!current || !versionNewer(latest, current)) return;
    const key = `${latest}:${current}`;
    if (notified.core === key) return;
    notified.core = key;
    const en = isEn();
    notify(
      en ? `Core update ${latest} is available` : `Доступно обновление ядра ${latest}`,
      en ? `Installed ${current}. It will be applied after restart.` : `Установлено ${current}. Обновление применится после перезапуска.`
    );
  } catch { }
}

function maybeNotifyApp(snap) {
  try {
    if (!snap || !snap.available) return;
    const latest = String((snap.latest && snap.latest.version) || "");
    const current = String((snap.current && snap.current.version) || "");
    if (!latest || !current || !versionNewer(latest, current)) return;
    const key = `${latest}:${current}`;
    if (notified.app === key) return;
    notified.app = key;
    const en = isEn();
    notify(
      en ? `XOLIRX IPA update ${latest} is available` : `Доступно обновление XOLIRX IPA ${latest}`,
      en ? `Installed ${current}. The app will update automatically.` : `Установлено ${current}. Приложение обновится автоматически.`
    );
  } catch { }
}

function applySettingsPatch(patch, saved) {
  try {
    if (patch && (patch.maxParallel != null || patch.speedLimitKBps != null)) queue.onSettings(patch);
    if (patch && patch.launchAtLogin != null) applyLoginItem(!!saved.launchAtLogin);
    if (patch && (patch.lang != null || patch.minimizeToTray != null)) refreshTray();
  } catch { }
}

function registerIpc() {
  ipcMain.handle("net:fetchText", async (_e, { url } = {}) => {
    let target;
    try {
      target = new URL(String(url || ""));
    } catch {
      return { ok: false, error: "Некорректный адрес" };
    }
    const allowed = new Set(["raw.githubusercontent.com", "cdn.jsdelivr.net", "itunes.apple.com"]);
    if (!/^https?:$/.test(target.protocol) || !allowed.has(target.hostname)) {
      return { ok: false, error: "Адрес не разрешён" };
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    try {
      const res = await net.fetch(target.href, {
        signal: ctrl.signal,
        headers: { "User-Agent": "XOLIRX-IPA/2.1" },
        cache: "no-store"
      });
      const text = await res.text();
      return { ok: res.ok, status: res.status, text: text.slice(0, 8 * 1024 * 1024) };
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    } finally {
      clearTimeout(timer);
    }
  });

  ipcMain.handle("app:info", async () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    platform: process.platform,
    downloadsDir: settings.downloadsDir(),
    binDir: path.dirname(ipatoolPath()),
    loggedIn: (await ipatool.authInfo()).ok
  }));

  ipcMain.handle("app:copy", (_e, { text } = {}) => {
    try {
      clipboard.writeText(String(text == null ? "" : text));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });

  ipcMain.handle("auth:info", () => ipatool.authInfo());
  ipcMain.handle("auth:login", (_e, { email, password, code }) => {
    if (guardRestart()) return RESTART_BLOCK;
    return ipatool.login(email, password, code);
  });
  ipcMain.handle("auth:revoke", () => {
    if (guardRestart()) return RESTART_BLOCK;
    return ipatool.revoke();
  });

  ipcMain.handle("store:search", async (_e, { term, limit = 25, country }) => {
    if (guardRestart()) return RESTART_BLOCK;
    const storefront = country || (await ipatool.authInfo()).storefront || "us";
    const [native, itunes] = await Promise.all([
      ipatool.search(term, limit),
      appstore.search(term, storefront, limit)
    ]);
    const seen = new Set();
    const apps = [];
    const itunesById = new Map(itunes.map((a) => [a.id, a]));
    native.apps.forEach((a) => {
      if (!a.id || seen.has(a.id)) return;
      seen.add(a.id);
      const meta = itunesById.get(a.id) || {};
      apps.push({
        ...meta,
        ...a,
        icon: meta.icon || "",
        dev: meta.dev || "",
        genre: meta.genre || "",
        rating: meta.rating || 0,
        votes: meta.votes || 0,
        size: meta.size || 0,
        min: meta.min || "",
        source: "ipatool"
      });
    });
    itunes.forEach((a) => {
      if (!a.id || seen.has(a.id)) return;
      seen.add(a.id);
      apps.push({ ...a, source: "itunes" });
    });
    return { ok: true, apps, storefront, native: native.apps };
  });

  ipcMain.handle("store:lookup", async (_e, { ids = [], country } = {}) => {
    if (guardRestart()) return RESTART_BLOCK;
    const info = country ? { storefront: country } : await ipatool.authInfo();
    const map = await appstore.lookup(ids, info.storefront || "us");
    return { ok: true, apps: Array.from(map.values()) };
  });

  ipcMain.handle("purchases:list", async (_e, { all = false } = {}) => {
    if (guardRestart()) return RESTART_BLOCK;
    const info = await ipatool.authInfo();
    const res = await ipatool.listPurchases(all);
    const authExpired = !!res.authInvalid || res.errorKind === "auth";
    const country = info.storefront || "us";
    let meta = new Map();
    if (!authExpired) {
      try {
        meta = await appstore.lookup(res.apps.map((a) => a.id), country);
      } catch {

      }
    }
    const apps = res.apps.map((a) => {
      const m = meta.get(a.id) || {};
      return {
        ...a,
        ...m,
        id: a.id,
        name: m.name || a.name,
        purchaseDate: a.date,
        store: country,
        delisted: a.kind === "iOS App" && !m.name
      };
    });
    return {
      ok: res.ok,
      apps,
      count: apps.length,
      storefront: country,
      error: res.ok ? "" : (res.error || ""),
      errorKind: res.ok ? "" : (res.errorKind || "other"),
      authExpired,
      loggedIn: authExpired ? false : info.ok
    };
  });

  ipcMain.handle("versions:list", async (_e, { appId, bundle, prefetch } = {}) => {
    if (guardRestart()) return RESTART_BLOCK;
    const id = Number(appId) || 0;
    const r = await ipatool.versionsWithMeta(id, bundle, 8, {
      background: !!prefetch,
      onFresh: (fresh) => send("versions:updated", { appId: id, result: fresh })
    });
    return r;
  });

  ipcMain.handle("ipa:download", async (e, opts = {}) => {
    if (guardRestart()) return RESTART_BLOCK;
    const auth = await ipatool.authInfo();
    if (!auth.ok) {
      return { ok: false, error: "Сначала войдите в Apple ID", needsAuth: true };
    }
    const file = opts.output || library.outputPath(opts.name, opts.appId, opts.version);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    logger.log("download", `start id=${opts.appId} ver=${opts.version || "current"} → ${file}`);
    send("download:line", { jobId: opts.jobId, line: "Старт загрузки: " + (opts.name || opts.appId) });
    const res = await ipatool.downloadStream({
      jobId: opts.jobId,
      appId: opts.appId,
      bundle: opts.bundle,
      versionId: opts.versionId,
      output: file,
      purchase: !!opts.purchase
    }, (line) => send("download:line", { jobId: opts.jobId, line }));
    let actual = file;
    if (res.ok && !fs.existsSync(actual)) {
      try {
        const dir = path.dirname(file);
        const candidates = fs.readdirSync(dir)
          .filter((f) => /\.ipa$/i.test(f))
          .map((f) => ({ f: path.join(dir, f), t: fs.statSync(path.join(dir, f)).mtimeMs }))
          .sort((a, b) => b.t - a.t);
        if (candidates.length && Date.now() - candidates[0].t < 15 * 60 * 1000) actual = candidates[0].f;
      } catch {

      }
    }
    let size = 0;
    try {
      if (fs.existsSync(actual)) size = +(fs.statSync(actual).size / 1048576).toFixed(1);
    } catch {

    }
    logger.log("download", `finish ok=${res.ok} code=${res.code} file=${actual} size=${size}`);
    const authInvalid = !!res.authInvalid;
    const out = {
      ...res,
      ok: !!res.ok && fs.existsSync(actual),
      file: fs.existsSync(actual) ? actual : "",
      size,
      error: res.ok
        ? (fs.existsSync(actual) ? "" : "IPA не создан. Проверьте, что приложение есть в покупках.")
        : (authInvalid ? "Сессия Apple ID истекла — войдите снова." : (res.error || res.text || "Ошибка ipatool"))
    };
    if (authInvalid) out.needsAuth = true;
    return out;
  });

  ipcMain.handle("ipa:cancel", (_e, { jobId }) => {
    if (guardRestart()) return RESTART_BLOCK;
    return { ok: ipatool.cancel(jobId) };
  });

  ipcMain.handle("queue:state", () => {
    try {
      return { ok: true, ...queue.getState() };
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e), jobs: [], active: 0, maxParallel: 2, speedLimitKBps: 0 };
    }
  });
  ipcMain.handle("queue:add", (_e, opts = {}) => {
    if (guardRestart()) return RESTART_BLOCK;
    try {
      return queue.add(opts || {});
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle("queue:pause", (_e, { id } = {}) => {
    try { return queue.pause(id); } catch (e) { return { ok: false, error: String(e && e.message ? e.message : e) }; }
  });
  ipcMain.handle("queue:resume", (_e, { id } = {}) => {
    try { return queue.resume(id); } catch (e) { return { ok: false, error: String(e && e.message ? e.message : e) }; }
  });
  ipcMain.handle("queue:retry", (_e, { id } = {}) => {
    try { return queue.retry(id); } catch (e) { return { ok: false, error: String(e && e.message ? e.message : e) }; }
  });
  ipcMain.handle("queue:remove", (_e, { id } = {}) => {
    try { return queue.remove(id); } catch (e) { return { ok: false, error: String(e && e.message ? e.message : e) }; }
  });
  ipcMain.handle("queue:clearDone", () => {
    try { return queue.clearDone(); } catch (e) { return { ok: false, error: String(e && e.message ? e.message : e) }; }
  });
  ipcMain.handle("queue:install", async (_e, { id, udid } = {}) => {
    if (guardRestart()) return RESTART_BLOCK;
    try {
      return await queue.install(id, udid || "");
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle("queue:reveal", (_e, { id } = {}) => {
    try { return queue.reveal(id); } catch (e) { return { ok: false, error: String(e && e.message ? e.message : e) }; }
  });

  ipcMain.handle("library:list", () => library.list());
  ipcMain.handle("library:remove", (_e, { file }) => {
    if (guardRestart()) return RESTART_BLOCK;
    return library.remove(file);
  });
  ipcMain.handle("library:reveal", (_e, { file }) => {
    if (guardRestart()) return RESTART_BLOCK;
    return library.reveal(file);
  });
  ipcMain.handle("library:openDir", () => {
    if (guardRestart()) return RESTART_BLOCK;
    shell.openPath(settings.downloadsDir());
    return { ok: true, dir: settings.downloadsDir() };
  });
  ipcMain.handle("library:import", (_e, { file } = {}) => {
    if (guardRestart()) return RESTART_BLOCK;
    return library.importFile(file);
  });

  ipcMain.handle("device:list", () => device.list());
  ipcMain.handle("device:install", async (_e, { udid, file, jobId } = {}) => {
    if (guardRestart()) return RESTART_BLOCK;
    logger.log("device", "install start job=" + (jobId || "-") + " udid=" + (udid || "-"));
    const res = await device.install(udid, file, (line) => send("install:line", { jobId: jobId || "", line }));
    logger.log("device", "install finish job=" + (jobId || "-") + " ok=" + !!(res && res.ok) + " code=" + (res && res.code));
    return res;
  });
  ipcMain.handle("device:installedApps", async (_e, { udid } = {}) => {
    if (guardRestart()) return RESTART_BLOCK;
    try {
      return await device.installedApps(udid || "");
    } catch (e) {
      return { ok: false, apps: [], error: String(e && e.message ? e.message : e) };
    }
  });

  ipcMain.handle("doctor:run", async (_e, { lang } = {}) => {
    if (guardRestart()) return RESTART_BLOCK;
    try {
      return await doctor.run({ lang: lang === "en" ? "en" : "ru" });
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e), checks: [] };
    }
  });
  ipcMain.handle("doctor:fix", async (_e, { lang } = {}) => {
    if (guardRestart()) return RESTART_BLOCK;
    try {
      return await doctor.fix({ lang: lang === "en" ? "en" : "ru" });
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e), fixed: [], failed: [], remaining: [], restartRequired: false, staged: false };
    }
  });
  ipcMain.handle("doctor:export", async (_e, { lang } = {}) => {
    try {
      return await doctor.exportLog({ lang: lang === "en" ? "en" : "ru", win });
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });

  ipcMain.handle("core:status", () => coreUpdate.getState());
  ipcMain.handle("core:check", () => {
    if (guardRestart()) return coreUpdate.getState();
    return coreUpdate.checkNow();
  });
  ipcMain.handle("core:relaunch", () => {
    coreUpdate.relaunch();
    return { ok: true, restarting: true };
  });

  ipcMain.handle("appUpdate:status", () => appUpdate.getState());
  ipcMain.handle("appUpdate:check", () => {
    if (guardRestart()) return appUpdate.getState();
    return appUpdate.checkNow();
  });
  ipcMain.handle("appUpdate:install", () => {
    if (quitting) return RESTART_BLOCK;
    return appUpdate.installAndRelaunch();
  });

  ipcMain.handle("icons:resolve", async (_e, item = {}) => {
    if (guardRestart()) return { ...RESTART_BLOCK, key: item && item.key ? String(item.key) : "", dataUrl: "" };
    return icons.resolve(item);
  });

  ipcMain.handle("settings:get", () => settings.load());
  ipcMain.handle("settings:set", (_e, patch) => {
    if (guardRestart()) return RESTART_BLOCK;
    try {
      const saved = settings.save(patch || {});
      applySettingsPatch(patch || {}, saved);
      return saved;
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle("settings:pickFolder", async () => {
    if (guardRestart()) return RESTART_BLOCK;
    const res = await dialog.showOpenDialog(win, {
      title: "Папка для IPA",
      defaultPath: settings.downloadsDir(),
      properties: ["openDirectory", "createDirectory"]
    });
    if (res.canceled || !res.filePaths.length) return { ok: false };
    settings.save({ downloadsDir: res.filePaths[0] });
    return { ok: true, dir: res.filePaths[0] };
  });

  ipcMain.handle("app:openExternal", (_e, { url }) => {
    if (guardRestart()) return RESTART_BLOCK;
    if (/^https?:/i.test(String(url || ""))) shell.openExternal(url);
    return { ok: true };
  });

  ipcMain.handle("log:read", (_e, { lines = 300 } = {}) => ({ text: logger.read(lines), path: logger.pathOf() }));
}

function stopBackground() {
  if (autoCoreTimer) {
    clearInterval(autoCoreTimer);
    autoCoreTimer = null;
  }
  if (autoAppTimer) {
    clearInterval(autoAppTimer);
    autoAppTimer = null;
  }
}

function shutdownChildren() {
  try { queue.shutdown(); } catch { }
  try { throttle.stop(); } catch { }
  try { ipatool.cancelAll(); } catch { }
  try { proc.killAll(); } catch { }
}

function saveWindowBounds() {
  try {
    const b = win && !win.isDestroyed() ? win.getBounds() : null;
    if (b) settings.save({ lastWindow: b });
  } catch { }
}

function shutdownForRelaunch() {
  stopBackground();
  shutdownChildren();
  saveWindowBounds();
  try {
    if (tray && !tray.isDestroyed()) {
      tray.destroy();
      tray = null;
    }
  } catch { }
  try {
    if (win && !win.isDestroyed()) {
      win.removeAllListeners("close");
      win.removeAllListeners("closed");
      win.destroy();
    }
  } catch { }
  win = null;
}

function ipatoolPath() {
  return require("./backend/paths").ipatool();
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    showWindow();
  });

  app.whenReady().then(() => {
    app.setAppUserModelId("app.xolirx.ipa");
    coreUpdate.setBeforeRelaunch(shutdownForRelaunch);
    appUpdate.setBeforeRelaunch(shutdownForRelaunch);
    coreUpdate.init();
    appUpdate.init();
    icons.init();
    coreUpdate.onState((snap) => {
      send("core:state", snap);
      maybeNotifyCore(snap);
    });
    coreUpdate.onProgress((p) => send("core:progress", p));
    appUpdate.onState((snap) => {
      send("appUpdate:state", snap);
      maybeNotifyApp(snap);
    });
    appUpdate.onProgress((p) => send("appUpdate:progress", p));
    registerIpc();
    createTray();
    createWindow();
    try {
      queue.init({
        onState: (snap) => send("queue:state", snap),
        onInstallLine: (payload) => send("install:line", payload),
        onEvent: (ev) => onQueueEvent(ev)
      });
      queue.onSettings({ maxParallel: settings.load().maxParallel, speedLimitKBps: settings.load().speedLimitKBps });
    } catch (e) {
      logger.log("queue", "init failed: " + String(e && e.message ? e.message : e));
    }
    try {
      if (settings.load().launchAtLogin) applyLoginItem(true);
    } catch { }
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
      else showWindow();
    });
    const bgEnabled = () => {
      try { return settings.load().backgroundChecks !== false; } catch { return true; }
    };
    setTimeout(() => {
      if (guardRestart() || !bgEnabled()) return;
      coreUpdate.autoCheck().catch(() => {});
    }, 3500);
    autoCoreTimer = setInterval(() => {
      try {
        if (guardRestart() || !bgEnabled()) return;
        if (settings.load().autoCoreUpdate !== false) coreUpdate.autoCheck().catch(() => {});
      } catch {

      }
    }, 6 * 60 * 60 * 1000);
    setTimeout(() => {
      if (guardRestart() || !bgEnabled()) return;
      appUpdate.autoCheck().catch(() => {});
    }, 7000);
    autoAppTimer = setInterval(() => {
      try {
        if (guardRestart() || !bgEnabled()) return;
        if (settings.load().autoAppUpdate !== false) appUpdate.autoCheck().catch(() => {});
      } catch {

      }
    }, 6 * 60 * 60 * 1000);
  });
}

app.on("window-all-closed", () => {
  if (coreUpdate.isRestarting() || appUpdate.isRestarting()) return;
  if (quitting) return;
  try {
    if (tray && !tray.isDestroyed() && settings.load().minimizeToTray) return;
  } catch { }
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  quitting = true;
  stopBackground();
  shutdownChildren();
  saveWindowBounds();
  try {
    if (tray && !tray.isDestroyed()) tray.destroy();
  } catch { }
  tray = null;
});
