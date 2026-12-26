const fs = require("fs");
const path = require("path");
const { app } = require("electron");

let cache = null;

function defaults() {
  return {
    downloadsDir: path.join(app.getPath("documents"), "XOLIRX IPA"),
    autoCoreUpdate: true,
    autoAppUpdate: true,
    maxParallel: 2,
    purchaseOnDownload: true,
    autoInstall: false,
    autoInstallDevice: "",
    autoDeleteAfterInstall: false,
    speedLimitKBps: 0,
    launchAtLogin: false,
    notifications: true,
    backgroundChecks: true,
    lastDeviceUdid: "",
    lang: "ru",
    uiScale: 100,
    confirmDelete: true,
    minimizeToTray: false,
    storefront: "us",
    useProxy: false,
    proxyUrl: "",
    lastWindow: null,
    searchHistory: [],
    favorites: [],
    collections: [],
    notes: {}
  };
}

function filePath() {
  return path.join(app.getPath("userData"), "settings.json");
}

function load() {
  if (cache) return cache;
  const def = defaults();
  try {
    const raw = JSON.parse(fs.readFileSync(filePath(), "utf8"));
    cache = { ...def, ...raw };
  } catch {
    cache = def;
  }
  if (!cache.downloadsDir) cache.downloadsDir = def.downloadsDir;
  return cache;
}

function save(patch) {
  cache = { ...load(), ...(patch || {}) };
  fs.mkdirSync(path.dirname(filePath()), { recursive: true });
  fs.writeFileSync(filePath(), JSON.stringify(cache, null, 2), "utf8");
  return cache;
}

function downloadsDir() {
  const dir = load().downloadsDir;
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

module.exports = { defaults, load, save, downloadsDir, filePath };
