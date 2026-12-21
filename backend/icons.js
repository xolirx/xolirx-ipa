const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const MAX_BYTES = 1024 * 1024;
const MAX_MEM = 160;
const MAX_CACHE = 600;
const TIMEOUT = 12000;
const INDEX_VERSION = 1;

const mem = new Map();
const inflight = new Map();
let cacheDirPath = "";
let indexData = null;
let saveTimer = 0;

function appDir() {
  try {
    const { app } = require("electron");
    return app.getPath("userData");
  } catch {
    return "";
  }
}

function cacheDir() {
  if (cacheDirPath) return cacheDirPath;
  const base = appDir();
  cacheDirPath = path.join(base || process.cwd(), "icon-cache");
  return cacheDirPath;
}

function indexFile() {
  return path.join(cacheDir(), "index.json");
}

function readIndex() {
  if (indexData) return indexData;
  indexData = { version: INDEX_VERSION, items: {} };
  try {
    const raw = JSON.parse(fs.readFileSync(indexFile(), "utf8"));
    if (raw && typeof raw === "object" && raw.items && typeof raw.items === "object") {
      const items = {};
      for (const [key, value] of Object.entries(raw.items)) {
        if (!key || !value || typeof value !== "object") continue;
        if (typeof value.file !== "string" || !/^[a-f0-9]{40}\.(png|jpg|gif|webp|ico)$/i.test(value.file)) continue;
        items[String(key).slice(0, 160)] = {
          file: value.file,
          source: String(value.source || "").slice(0, 80),
          at: Number(value.at) || 0
        };
      }
      indexData.items = items;
    }
  } catch {

  }
  return indexData;
}

function writeIndex() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = 0;
  }
  try {
    fs.mkdirSync(cacheDir(), { recursive: true });
    const file = indexFile();
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(indexData || { version: INDEX_VERSION, items: {} }), "utf8");
    fs.renameSync(tmp, file);
  } catch {

  }
}

function scheduleIndexSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = 0;
    writeIndex();
  }, 400);
  if (saveTimer && typeof saveTimer.unref === "function") saveTimer.unref();
}

function sniff(buf) {
  if (!buf || buf.length < 32) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { ext: "png", mime: "image/png" };
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return { ext: "gif", mime: "image/gif" };
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
  if (buf[0] === 0 && buf[1] === 0 && (buf[2] === 1 || buf[2] === 2) && buf[3] === 0) return { ext: "ico", mime: "image/x-icon" };
  return null;
}

function remember(key, dataUrl) {
  if (mem.has(key)) mem.delete(key);
  mem.set(key, dataUrl);
  while (mem.size > MAX_MEM) {
    const first = mem.keys().next().value;
    mem.delete(first);
  }
}

function memGet(key) {
  if (!mem.has(key)) return "";
  const value = mem.get(key);
  mem.delete(key);
  mem.set(key, value);
  return value;
}

function prune(idx) {
  const keys = Object.keys(idx.items);
  if (keys.length <= MAX_CACHE) return;
  keys.sort((a, b) => (idx.items[a].at || 0) - (idx.items[b].at || 0));
  const remove = keys.slice(0, keys.length - MAX_CACHE);
  for (const key of remove) {
    const entry = idx.items[key];
    delete idx.items[key];
    if (entry && entry.file) {
      try { fs.unlinkSync(path.join(cacheDir(), entry.file)); } catch { }
    }
  }
}

function readCached(key) {
  const cached = memGet(key);
  if (cached) return cached;
  const idx = readIndex();
  const entry = idx.items[key];
  if (!entry) return "";
  try {
    const buf = fs.readFileSync(path.join(cacheDir(), entry.file));
    if (!buf.length || buf.length > MAX_BYTES) throw new Error("size");
    const type = sniff(buf);
    if (!type) throw new Error("type");
    const dataUrl = `data:${type.mime};base64,${buf.toString("base64")}`;
    remember(key, dataUrl);
    return dataUrl;
  } catch {
    delete idx.items[key];
    scheduleIndexSave();
    return "";
  }
}

function store(key, img, source) {
  try {
    fs.mkdirSync(cacheDir(), { recursive: true });
    const idx = readIndex();
    const hash = crypto.createHash("sha1").update(key).digest("hex");
    const file = `${hash}.${img.ext}`;
    const full = path.join(cacheDir(), file);
    const tmp = full + ".tmp";
    fs.writeFileSync(tmp, img.buf);
    fs.renameSync(tmp, full);
    const prev = idx.items[key];
    if (prev && prev.file && prev.file !== file) {
      try { fs.unlinkSync(path.join(cacheDir(), prev.file)); } catch { }
    }
    idx.items[key] = { file, source: String(source || "").slice(0, 80), at: Date.now() };
    prune(idx);
    scheduleIndexSave();
  } catch {

  }
  const dataUrl = `data:${img.mime};base64,${img.buf.toString("base64")}`;
  remember(key, dataUrl);
  return dataUrl;
}

async function fetchImage(url) {
  let target;
  try {
    target = new URL(String(url || ""));
  } catch {
    return null;
  }
  if (target.protocol !== "https:") return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const { net } = require("electron");
    const res = await net.fetch(target.href, {
      signal: ctrl.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) XOLIRX-IPA/2.0",
        Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8,*/*;q=0.5"
      },
      cache: "no-store",
      redirect: "follow"
    });
    if (!res || !res.ok) return null;
    const len = Number((res.headers && res.headers.get && res.headers.get("content-length")) || 0);
    if (len > MAX_BYTES) {
      try { if (res.body && res.body.cancel) await res.body.cancel(); } catch { }
      return null;
    }
    let buf;
    const reader = res.body && typeof res.body.getReader === "function" ? res.body.getReader() : null;
    if (reader) {
      const chunks = [];
      let total = 0;
      try {
        while (true) {
          const part = await reader.read();
          if (!part || part.done) break;
          const chunk = Buffer.from(part.value);
          total += chunk.length;
          if (total > MAX_BYTES) {
            try { await reader.cancel(); } catch { }
            return null;
          }
          chunks.push(chunk);
        }
      } finally {
        try { reader.releaseLock(); } catch { }
      }
      buf = Buffer.concat(chunks, total);
    } else {
      buf = Buffer.from(await res.arrayBuffer());
    }
    if (!buf.length || buf.length > MAX_BYTES) return null;
    const type = sniff(buf);
    if (!type) return null;
    return { buf, ext: type.ext, mime: type.mime };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url) {
  let target;
  try {
    target = new URL(String(url || ""));
  } catch {
    return null;
  }
  if (target.protocol !== "https:") return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const { net } = require("electron");
    const res = await net.fetch(target.href, {
      signal: ctrl.signal,
      headers: { "User-Agent": "XOLIRX-IPA/2.0", Accept: "application/json" },
      cache: "no-store"
    });
    if (!res || !res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function norm(value) {
  return String(value || "").toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/gi, "");
}

function namesFor(item) {
  const raw = [item.brand, item.name, item.storeName, ...(Array.isArray(item.aliases) ? item.aliases : [])];
  const out = [];
  for (const value of raw) {
    const n = norm(value);
    if (n.length >= 3 && !out.includes(n)) out.push(n);
  }
  return out;
}

function nameMatches(candidate, names) {
  const n = norm(candidate);
  if (!n) return false;
  return names.some((x) => n === x || n.startsWith(x) || (n.length >= 3 && x.startsWith(n)));
}

function upscaleArtwork(url) {
  return String(url || "").replace(/\/\d+x\d+(?:bb|sr)?(-\d+)?\.(png|jpg|jpeg|webp)/i, "/512x512bb.$2");
}

async function itunesArtwork(item) {
  const id = Number(item.id) || 0;
  if (id <= 0) return "";
  for (const country of ["ru", "us"]) {
    const data = await fetchJson(`https://itunes.apple.com/lookup?id=${id}&entity=software&country=${country}`);
    const result = data && Array.isArray(data.results) ? data.results[0] : null;
    const url = result ? (result.artworkUrl512 || result.artworkUrl100 || result.artworkUrl60 || "") : "";
    if (url) return upscaleArtwork(url);
  }
  return "";
}

async function itunesSearchArtwork(item) {
  const names = namesFor(item);
  if (!names.length) return "";
  const terms = [];
  for (const value of [item.brand, item.name, item.storeName]) {
    const s = String(value || "").trim();
    if (s && !terms.includes(s)) terms.push(s);
  }
  for (const term of terms.slice(0, 2)) {
    for (const country of ["ru", "us"]) {
      const data = await fetchJson(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=software&limit=6&country=${country}`);
      const list = data && Array.isArray(data.results) ? data.results : [];
      const hit = list.find((r) => r && (nameMatches(r.trackName, names) || nameMatches(r.collectionName, names)));
      if (hit) {
        const url = hit.artworkUrl512 || hit.artworkUrl100 || hit.artworkUrl60 || "";
        if (url) return upscaleArtwork(url);
      }
    }
  }
  return "";
}

function faviconUrls(domains) {
  const out = [];
  for (const domain of domains || []) {
    out.push(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`);
    out.push(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`);
  }
  return out;
}

function hostOf(url) {
  try {
    return new URL(String(url)).hostname.replace(/^www\./i, "").slice(0, 80);
  } catch {
    return "";
  }
}

async function tryUrls(urls) {
  for (const url of urls) {
    if (!url) continue;
    const img = await fetchImage(url);
    if (img) return { img, source: hostOf(url) };
  }
  return null;
}

async function fetchBest(item) {
  const brandMode = !!item.brand;
  const favUrls = faviconUrls(item.domains);
  if (brandMode) {
    const hit = await tryUrls(favUrls);
    if (hit) return hit;
    const art = await itunesSearchArtwork(item);
    return art ? tryUrls([art]) : null;
  }
  const direct = [];
  if (item.url) direct.push(item.url);
  const hit = await tryUrls(direct);
  if (hit) return hit;
  if (item.id > 0) {
    const art = await itunesArtwork(item);
    if (art) {
      const found = await tryUrls([art]);
      if (found) return found;
    }
  }
  const searched = await itunesSearchArtwork(item);
  if (searched) {
    const found = await tryUrls([searched]);
    if (found) return found;
  }
  return tryUrls(favUrls);
}

function cleanDomain(value) {
  const s = String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
  return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(s) && s.length <= 120 ? s : "";
}

function sanitizeItem(item) {
  if (!item || typeof item !== "object") return null;
  const key = String(item.key || "").trim().slice(0, 160);
  if (!key) return null;
  const aliases = Array.isArray(item.aliases)
    ? item.aliases.map((v) => String(v || "").trim().slice(0, 80)).filter(Boolean).slice(0, 8)
    : [];
  const domains = Array.isArray(item.domains)
    ? Array.from(new Set(item.domains.map(cleanDomain).filter(Boolean))).slice(0, 4)
    : [];
  return {
    key,
    id: Number(item.id) || 0,
    brand: String(item.brand || "").trim().slice(0, 80),
    name: String(item.name || "").trim().slice(0, 120),
    storeName: String(item.storeName || "").trim().slice(0, 120),
    aliases,
    domains,
    url: /^https:\/\//i.test(String(item.url || "")) ? String(item.url).slice(0, 600) : ""
  };
}

async function resolveItem(raw, opts = {}) {
  try {
    const item = sanitizeItem(raw);
    if (!item) return { ok: false, key: "", dataUrl: "" };
    const cached = readCached(item.key);
    if (cached) return { ok: true, key: item.key, dataUrl: cached, cached: true };
    if (opts.network === false) return { ok: false, key: item.key, dataUrl: "", offline: true };
    if (inflight.has(item.key)) return await inflight.get(item.key);
    const task = (async () => {
      try {
        const found = await fetchBest(item);
        if (!found) return { ok: false, key: item.key, dataUrl: "" };
        const dataUrl = store(item.key, found.img, found.source);
        return { ok: !!dataUrl, key: item.key, dataUrl, cached: false };
      } catch {
        return { ok: false, key: item.key, dataUrl: "" };
      }
    })();
    inflight.set(item.key, task);
    try {
      return await task;
    } finally {
      inflight.delete(item.key);
    }
  } catch {
    return { ok: false, key: "", dataUrl: "" };
  }
}

function cleanupOrphans(idx) {
  const keep = new Set(Object.values(idx.items).map((entry) => entry && entry.file).filter(Boolean));
  for (const entry of fs.readdirSync(cacheDir())) {
    if (entry === "index.json" || keep.has(entry)) continue;
    try { fs.unlinkSync(path.join(cacheDir(), entry)); } catch { }
  }
}

function init() {
  try {
    fs.mkdirSync(cacheDir(), { recursive: true });
    const idx = readIndex();
    prune(idx);
    cleanupOrphans(idx);
    scheduleIndexSave();
  } catch {

  }
  return { ok: true };
}

try {
  process.once("exit", () => {
    if (saveTimer) writeIndex();
  });
} catch {

}

function clear() {
  try {
    mem.clear();
    indexData = { version: INDEX_VERSION, items: {} };
    writeIndex();
    const dir = cacheDir();
    if (fs.existsSync(dir)) {
      for (const entry of fs.readdirSync(dir)) {
        if (entry === "index.json") continue;
        try { fs.unlinkSync(path.join(dir, entry)); } catch { }
      }
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

module.exports = {
  init,
  clear,
  resolve: resolveItem,
  resolveItem,
  _pure: { sniff, norm, nameMatches, upscaleArtwork, cleanDomain, sanitizeItem, faviconUrls, namesFor }
};
