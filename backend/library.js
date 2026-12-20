const fs = require("fs");
const path = require("path");
const { shell } = require("electron");
const settings = require("./settings");

function safeName(s) {
  return String(s || "app")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80) || "app";
}

function parseIpaName(file) {
  const base = path.basename(file, ".ipa");
  const m = base.match(/(?:^|[_\-\s])(\d{6,})(?:[_\-\s]|$)/);
  return {
    appId: m ? Number(m[1]) : 0,
    version: (base.match(/v?(\d+(?:\.\d+){1,3})/) || [])[1] || "",
    name: base.replace(/[_-]+/g, " ").trim()
  };
}

function list() {
  const dir = settings.downloadsDir();
  let files = [];
  try {
    files = fs.readdirSync(dir).filter((f) => /\.ipa$/i.test(f));
  } catch {
    return { ok: false, dir, files: [] };
  }
  const items = files.map((f) => {
    const full = path.join(dir, f);
    let stat = null;
    try { stat = fs.statSync(full); } catch {  }
    const meta = parseIpaName(full);
    return {
      file: full,
      name: f,
      appId: meta.appId,
      version: meta.version,
      size: stat ? +(stat.size / 1048576).toFixed(1) : 0,
      mtime: stat ? stat.mtime.toISOString() : "",
      date: stat ? stat.mtime.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""
    };
  }).sort((a, b) => String(b.mtime).localeCompare(String(a.mtime)));
  return { ok: true, dir, files: items };
}

function outputPath(name, appId, version) {
  const dir = settings.downloadsDir();
  const parts = [safeName(name || "app")];
  if (version) parts.push(safeName(version));
  if (appId) parts.push(String(appId));
  let file = path.join(dir, parts.join("_") + ".ipa");
  let i = 2;
  while (fs.existsSync(file)) {
    file = path.join(dir, parts.join("_") + "_" + i + ".ipa");
    i++;
  }
  return file;
}

function remove(file) {
  try {
    const full = path.resolve(file);
    const dir = path.resolve(settings.downloadsDir());
    if (!full.toLowerCase().startsWith(dir.toLowerCase())) {
      return { ok: false, error: "Файл вне папки загрузок" };
    }
    fs.unlinkSync(full);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
}

function reveal(file) {
  try {
    if (file && fs.existsSync(file)) shell.showItemInFolder(file);
    else shell.openPath(settings.downloadsDir());
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

module.exports = { list, outputPath, remove, reveal, parseIpaName, safeName };
