const fs = require("fs");
const path = require("path");

let activeCoreDir = "";

function setActiveCoreDir(dir) {
  activeCoreDir = dir || "";
}

function binDirs() {
  const list = [];
  const add = (dir) => {
    if (!dir) return;
    const norm = path.resolve(dir);
    if (list.some((x) => x.toLowerCase() === norm.toLowerCase())) return;
    list.push(norm);
  };
  add(activeCoreDir);
  add(path.join(process.resourcesPath || "", "bin", "win"));
  add(path.join(__dirname, "..", "bin", "win"));
  add(path.join(process.cwd(), "bin", "win"));
  return list;
}

function binDir() {
  for (const dir of binDirs()) {
    try {
      if (fs.existsSync(dir)) return dir;
    } catch {

    }
  }
  return path.join(__dirname, "..", "bin", "win");
}

function ipatool() {
  for (const dir of binDirs()) {
    try {
      if (!fs.existsSync(dir)) continue;
      const matches = fs.readdirSync(dir)
        .filter((f) => /^ipatool.*\.exe$/i.test(f))
        .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
      if (matches.length) {
        const cpp = matches.filter((f) => /^ipatool-cpp/i.test(f));
        const pool = cpp.length ? cpp : matches;
        return path.join(dir, pool[pool.length - 1]);
      }
    } catch {

    }
  }
  return path.join(binDir(), process.platform === "win32" ? "ipatool-cpp-1.3.7-windows-amd64.exe" : "ipatool");
}

function tool(name) {
  const exe = process.platform === "win32" ? name + ".exe" : name;
  for (const dir of binDirs()) {
    try {
      const p = path.join(dir, exe);
      if (fs.existsSync(p)) return p;
    } catch {

    }
  }
  return path.join(binDir(), exe);
}

function exists(file) {
  try {
    return !!file && fs.existsSync(file);
  } catch {
    return false;
  }
}

module.exports = {
  binDir,
  binDirs,
  ipatool,
  tool,
  exists,
  setActiveCoreDir,
  ideviceId: () => tool("idevice_id"),
  ideviceInfo: () => tool("ideviceinfo"),
  ideviceInstaller: () => tool("ideviceinstaller")
};
