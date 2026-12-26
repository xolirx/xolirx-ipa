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

function uniqueInDir(dir, baseName) {
  const parsed = path.parse(baseName);
  let dest = path.join(dir, baseName);
  let i = 2;
  while (fs.existsSync(dest)) {
    dest = path.join(dir, `${parsed.name}_${i}${parsed.ext}`);
    i += 1;
  }
  return dest;
}

function importFile(file) {
  try {
    const src = path.resolve(String(file || ""));
    if (!src || !fs.existsSync(src)) return { ok: false, error: "Файл не найден" };
    let stat = null;
    try { stat = fs.statSync(src); } catch { stat = null; }
    if (!stat || !stat.isFile()) return { ok: false, error: "Это не файл" };
    if (!/\.ipa$/i.test(src)) return { ok: false, error: "Поддерживаются только файлы .ipa" };
    const dir = path.resolve(settings.downloadsDir());
    fs.mkdirSync(dir, { recursive: true });
    const srcDir = path.dirname(src);
    if (srcDir.toLowerCase() === dir.toLowerCase()) {
      return {
        ok: true,
        existing: true,
        file: src,
        name: path.basename(src),
        size: +(stat.size / 1048576).toFixed(1),
        meta: parseIpaName(src)
      };
    }
    const baseName = path.basename(src).replace(/[\\/:*?"<>|]+/g, " ").trim() || "app.ipa";
    const dest = uniqueInDir(dir, baseName);
    fs.copyFileSync(src, dest);
    let size = 0;
    try { size = +(fs.statSync(dest).size / 1048576).toFixed(1); } catch { size = +(stat.size / 1048576).toFixed(1); }
    return { ok: true, existing: false, file: dest, name: path.basename(dest), size, meta: parseIpaName(dest) };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
}

module.exports = { list, outputPath, remove, reveal, importFile, parseIpaName, safeName };
