const { contextBridge, ipcRenderer } = require("electron");

function subscribe(channel, cb) {
  if (typeof cb !== "function") return () => {};
  const handler = (_event, payload) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld("xolirx", {
  isElectron: true,
  platform: process.platform,
  appInfo: () => ipcRenderer.invoke("app:info"),

  auth: {
    info: () => ipcRenderer.invoke("auth:info"),
    login: (email, password, code) => ipcRenderer.invoke("auth:login", { email, password, code }),
    revoke: () => ipcRenderer.invoke("auth:revoke")
  },

  search: (term, limit = 25, country) => ipcRenderer.invoke("store:search", { term, limit, country }),
  lookup: (ids, country) => ipcRenderer.invoke("store:lookup", { ids, country }),
  purchases: (all = false) => ipcRenderer.invoke("purchases:list", { all }),
  versions: (appId, bundle) => ipcRenderer.invoke("versions:list", { appId, bundle }),

  download: (opts) => ipcRenderer.invoke("ipa:download", opts),
  cancel: (jobId) => ipcRenderer.invoke("ipa:cancel", { jobId }),
  onDownloadLine: (cb) => subscribe("download:line", cb),

  library: {
    list: () => ipcRenderer.invoke("library:list"),
    remove: (file) => ipcRenderer.invoke("library:remove", { file }),
    reveal: (file) => ipcRenderer.invoke("library:reveal", { file }),
    openDir: () => ipcRenderer.invoke("library:openDir")
  },

  device: {
    list: () => ipcRenderer.invoke("device:list"),
    install: (udid, file, jobId) => ipcRenderer.invoke("device:install", { udid, file, jobId: jobId || "" }),
    onLine: (cb) => subscribe("install:line", cb)
  },

  core: {
    status: () => ipcRenderer.invoke("core:status"),
    check: () => ipcRenderer.invoke("core:check"),
    relaunch: () => ipcRenderer.invoke("core:relaunch"),
    onState: (cb) => subscribe("core:state", cb),
    onProgress: (cb) => subscribe("core:progress", cb)
  },

  appUpdate: {
    status: () => ipcRenderer.invoke("appUpdate:status"),
    check: () => ipcRenderer.invoke("appUpdate:check"),
    install: () => ipcRenderer.invoke("appUpdate:install"),
    onState: (cb) => subscribe("appUpdate:state", cb),
    onProgress: (cb) => subscribe("appUpdate:progress", cb)
  },

  settings: {
    get: () => ipcRenderer.invoke("settings:get"),
    set: (patch) => ipcRenderer.invoke("settings:set", patch),
    pickFolder: () => ipcRenderer.invoke("settings:pickFolder")
  },

  openExternal: (url) => ipcRenderer.invoke("app:openExternal", { url }),
  fetchText: (url) => ipcRenderer.invoke("net:fetchText", { url }),
  icons: {
    resolve: (item) => ipcRenderer.invoke("icons:resolve", item || {})
  },
  log: (lines = 300) => ipcRenderer.invoke("log:read", { lines })
});
