const { run, track, clean } = require("./proc");
const paths = require("./paths");

async function list() {
  const exe = paths.ideviceId();
  if (!paths.exists(exe)) {
    return { ok: false, devices: [], error: "idevice_id.exe не найден: " + exe };
  }
  const res = await run(exe, ["-l"], { timeout: 15000 });
  const udids = clean(res.stdout)
    .split(/\s+/)
    .map((s) => s.trim())
    .filter((s) => /^[0-9a-f-]{20,}$/i.test(s));
  const devices = [];
  for (const udid of udids) {
    const dev = await info(udid);
    devices.push(dev);
  }
  return { ok: true, devices };
}

async function info(udid) {
  const exe = paths.ideviceInfo();
  const read = async (key) => {
    const r = await run(exe, ["-u", udid, "-k", key], { timeout: 12000 });
    return clean(r.stdout).split("\n")[0] || "";
  };
  const readDomain = async (domain, key) => {
    const r = await run(exe, ["-u", udid, "-q", domain, "-k", key], { timeout: 12000 });
    return clean(r.stdout).split("\n")[0] || "";
  };
  if (!paths.exists(exe)) {
    return { udid, name: "iPhone", ios: "", product: "", connected: true };
  }
  const [name, ios, product, totalRaw, freeRaw] = await Promise.all([
    read("DeviceName"),
    read("ProductVersion"),
    read("ProductType"),
    read("TotalDiskCapacity"),
    read("TotalDataAvailable")
  ]);
  const total = totalRaw || await readDomain("com.apple.disk_usage", "TotalDiskCapacity");
  const free = freeRaw || await readDomain("com.apple.disk_usage", "TotalDataAvailable");
  const gb = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? +(n / 1073741824).toFixed(1) : 0;
  };
  return {
    udid,
    name: name || "iPhone",
    ios: ios || "",
    product: product || "",
    totalGB: gb(total),
    freeGB: gb(free),
    connected: true
  };
}

async function install(udid, file, onLine) {
  const exe = paths.ideviceInstaller();
  if (!paths.exists(exe)) {
    return { ok: false, error: "ideviceinstaller.exe не найден: " + exe };
  }
  if (!paths.exists(file)) {
    return { ok: false, error: "IPA-файл не найден: " + file };
  }
  const args = [];
  if (udid) args.push("--udid", udid);
  args.push("--notify-wait", "install", file);
  const res = await new Promise((resolve) => {
    let text = "";
    let child;
    try {
      const { spawn } = require("child_process");
      child = track(spawn(exe, args, { windowsHide: true }));
    } catch (e) {
      resolve({ ok: false, code: -1, text: String(e) });
      return;
    }
    child.stdout.on("data", (d) => {
      const s = clean(d.toString());
      text += s + "\n";
      if (onLine && s) onLine(s);
    });
    child.stderr.on("data", (d) => {
      const s = clean(d.toString());
      text += s + "\n";
      if (onLine && s) onLine(s);
    });
    child.on("error", (e) => resolve({ ok: false, code: -1, text: text + String(e) }));
    child.on("close", (code) => resolve({ ok: code === 0, code, text }));
  });
  return res;
}

module.exports = { list, info, install };
