const { app, BrowserWindow, ipcMain, dialog, shell, Menu, net } = require("electron");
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

let win = null;
let autoCoreTimer = null;
let autoAppTimer = null;
let quitting = false;
const RESTART_BLOCK = { ok: false, error: "Приложение перезапускается для применения обновления", restarting: true };
const guardRestart = () => quitting || coreUpdate.isRestarting() || appUpdate.isRestarting();

function send(channel, payload) {
  if (win && !win.isDestroyed()) {
    win.webContents.send(channel, payload);
  }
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
    win.show();
  });

  win.on("close", () => {
    if (!win) return;
    const b = win.getBounds();
    settings.save({ lastWindow: b });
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
        headers: { "User-Agent": "XOLIRX-IPA/2.0" },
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
    const country = info.storefront || "us";
    let meta = new Map();
    try {
      meta = await appstore.lookup(res.apps.map((a) => a.id), country);
    } catch {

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
    return { ok: res.ok, apps, count: apps.length, storefront: country, error: res.error, loggedIn: info.ok };
  });

  ipcMain.handle("versions:list", async (_e, { appId, bundle }) => {
    if (guardRestart()) return RESTART_BLOCK;
    const r = await ipatool.versionsWithMeta(appId, bundle, 8);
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
    return {
      ...res,
      ok: !!res.ok && fs.existsSync(actual),
      file: fs.existsSync(actual) ? actual : "",
      size,
      error: res.ok ? (fs.existsSync(actual) ? "" : "IPA не создан. Проверьте, что приложение есть в покупках.") : (res.error || res.text || "Ошибка ipatool")
    };
  });

  ipcMain.handle("ipa:cancel", (_e, { jobId }) => {
    if (guardRestart()) return RESTART_BLOCK;
    return { ok: ipatool.cancel(jobId) };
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

  ipcMain.handle("device:list", () => device.list());
  ipcMain.handle("device:install", async (_e, { udid, file, jobId } = {}) => {
    if (guardRestart()) return RESTART_BLOCK;
    logger.log("device", "install start job=" + (jobId || "-") + " udid=" + (udid || "-"));
    const res = await device.install(udid, file, (line) => send("install:line", { jobId: jobId || "", line }));
    logger.log("device", "install finish job=" + (jobId || "-") + " ok=" + !!(res && res.ok) + " code=" + (res && res.code));
    return res;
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
    return settings.save(patch);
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
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    app.setAppUserModelId("app.xolirx.ipa");
    coreUpdate.setBeforeRelaunch(shutdownForRelaunch);
    appUpdate.setBeforeRelaunch(shutdownForRelaunch);
    coreUpdate.init();
    appUpdate.init();
    icons.init();
    coreUpdate.onState((snap) => send("core:state", snap));
    coreUpdate.onProgress((p) => send("core:progress", p));
    appUpdate.onState((snap) => send("appUpdate:state", snap));
    appUpdate.onProgress((p) => send("appUpdate:progress", p));
    registerIpc();
    createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
    setTimeout(() => {
      if (guardRestart()) return;
      coreUpdate.autoCheck().catch(() => {});
    }, 3500);
    autoCoreTimer = setInterval(() => {
      try {
        if (guardRestart()) return;
        if (settings.load().autoCoreUpdate !== false) coreUpdate.autoCheck().catch(() => {});
      } catch {

      }
    }, 6 * 60 * 60 * 1000);
    setTimeout(() => {
      if (guardRestart()) return;
      appUpdate.autoCheck().catch(() => {});
    }, 7000);
    autoAppTimer = setInterval(() => {
      try {
        if (guardRestart()) return;
        if (settings.load().autoAppUpdate !== false) appUpdate.autoCheck().catch(() => {});
      } catch {

      }
    }, 6 * 60 * 60 * 1000);
  });
}

app.on("window-all-closed", () => {
  if (coreUpdate.isRestarting() || appUpdate.isRestarting()) return;
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  quitting = true;
  stopBackground();
  shutdownChildren();
  saveWindowBounds();
});
