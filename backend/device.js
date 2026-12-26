const { run, track, clean } = require("./proc");
const paths = require("./paths");

const IPHONE_MODELS = {
  "iPhone8,1": "iPhone 6s",
  "iPhone8,2": "iPhone 6s Plus",
  "iPhone8,4": "iPhone SE (1-го поколения)",
  "iPhone9,1": "iPhone 7",
  "iPhone9,2": "iPhone 7 Plus",
  "iPhone9,3": "iPhone 7",
  "iPhone9,4": "iPhone 7 Plus",
  "iPhone10,1": "iPhone 8",
  "iPhone10,2": "iPhone 8 Plus",
  "iPhone10,3": "iPhone X",
  "iPhone10,4": "iPhone 8",
  "iPhone10,5": "iPhone 8 Plus",
  "iPhone10,6": "iPhone X",
  "iPhone11,2": "iPhone XS",
  "iPhone11,4": "iPhone XS Max",
  "iPhone11,6": "iPhone XS Max",
  "iPhone11,8": "iPhone XR",
  "iPhone12,1": "iPhone 11",
  "iPhone12,3": "iPhone 11 Pro",
  "iPhone12,5": "iPhone 11 Pro Max",
  "iPhone12,8": "iPhone SE (2-го поколения)",
  "iPhone13,1": "iPhone 12 mini",
  "iPhone13,2": "iPhone 12",
  "iPhone13,3": "iPhone 12 Pro",
  "iPhone13,4": "iPhone 12 Pro Max",
  "iPhone14,2": "iPhone 13 Pro",
  "iPhone14,3": "iPhone 13 Pro Max",
  "iPhone14,4": "iPhone 13 mini",
  "iPhone14,5": "iPhone 13",
  "iPhone14,6": "iPhone SE (3-го поколения)",
  "iPhone14,7": "iPhone 14",
  "iPhone14,8": "iPhone 14 Plus",
  "iPhone15,2": "iPhone 14 Pro",
  "iPhone15,3": "iPhone 14 Pro Max",
  "iPhone15,4": "iPhone 15",
  "iPhone15,5": "iPhone 15 Plus",
  "iPhone16,1": "iPhone 15 Pro",
  "iPhone16,2": "iPhone 15 Pro Max",
  "iPhone17,3": "iPhone 16",
  "iPhone17,4": "iPhone 16 Plus",
  "iPhone17,1": "iPhone 16 Pro",
  "iPhone17,2": "iPhone 16 Pro Max",
  "iPhone17,5": "iPhone 16e",
  "iPhone18,3": "iPhone 17",
  "iPhone18,4": "iPhone Air",
  "iPhone18,1": "iPhone 17 Pro",
  "iPhone18,2": "iPhone 17 Pro Max"
};

function modelName(product, fallback) {
  const p = String(product || "").trim();
  if (p && /^iPhone/i.test(p) && !IPHONE_MODELS[p]) return p;
  return IPHONE_MODELS[p] || p || fallback || "iPhone";
}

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
  const unique = Array.from(new Set(udids));
  const devices = [];
  for (const udid of unique) {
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
    return { udid, name: "iPhone", ios: "", product: "", model: "iPhone", build: "", totalGB: 0, freeGB: 0, battery: -1, charging: false, connected: true };
  }
  const [name, ios, product, build, totalRaw, freeRaw] = await Promise.all([
    read("DeviceName"),
    read("ProductVersion"),
    read("ProductType"),
    read("BuildVersion"),
    read("TotalDiskCapacity"),
    read("TotalDataAvailable")
  ]);
  const [total, free, batteryRaw, chargingRaw] = await Promise.all([
    totalRaw ? Promise.resolve(totalRaw) : readDomain("com.apple.disk_usage", "TotalDiskCapacity"),
    freeRaw ? Promise.resolve(freeRaw) : readDomain("com.apple.disk_usage", "TotalDataAvailable"),
    readDomain("com.apple.mobile.battery", "BatteryCurrentCapacity"),
    readDomain("com.apple.mobile.battery", "BatteryIsCharging")
  ]);
  const gb = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? +(n / 1073741824).toFixed(1) : 0;
  };
  const batteryNum = Number(String(batteryRaw || "").replace(/[^\d.-]/g, ""));
  const battery = Number.isFinite(batteryNum) && batteryNum >= 0 && batteryNum <= 100 ? Math.round(batteryNum) : -1;
  const charging = /^(true|1|yes)$/i.test(String(chargingRaw || "").trim());
  return {
    udid,
    name: name || "iPhone",
    ios: ios || "",
    product: product || "",
    model: modelName(product, product),
    build: build || "",
    totalGB: gb(total),
    freeGB: gb(free),
    battery,
    charging,
    connected: true
  };
}

function decodeXml(s) {
  return String(s || "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseAppsPlist(xml) {
  const src = String(xml || "");
  const apps = [];
  const seen = new Set();
  const dictRe = /<dict>([\s\S]*?)<\/dict>/g;
  let m;
  while ((m = dictRe.exec(src))) {
    const body = m[1];
    const vals = {};
    const keyRe = /<key>([^<]+)<\/key>\s*(?:<string>([\s\S]*?)<\/string>|<integer>([^<]*)<\/integer>|<real>([^<]*)<\/real>|<true\s*\/>|<false\s*\/>)/g;
    let k;
    while ((k = keyRe.exec(body))) {
      vals[k[1]] = decodeXml(k[2] != null ? k[2] : (k[3] != null ? k[3] : (k[4] != null ? k[4] : "1")));
    }
    const bundle = String(vals.CFBundleIdentifier || "").trim();
    if (!bundle || seen.has(bundle)) continue;
    seen.add(bundle);
    apps.push({
      bundle,
      name: String(vals.CFBundleDisplayName || vals.CFBundleName || bundle).trim(),
      version: String(vals.CFBundleShortVersionString || vals.CFBundleVersion || "").trim(),
      build: String(vals.CFBundleVersion || "").trim(),
      type: String(vals.ApplicationType || "").trim()
    });
  }
  apps.sort((a, b) => a.name.localeCompare(b.name, "ru", { sensitivity: "base" }));
  return apps;
}

function parseAppsText(text) {
  const apps = [];
  const seen = new Set();
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z0-9_.-]+\.[A-Za-z0-9_.-]+)(?:\s*-\s*|\s*,\s*|\s+)(.+)$/);
    if (!m) continue;
    const bundle = m[1];
    if (seen.has(bundle)) continue;
    seen.add(bundle);
    const rest = m[2].trim();
    const vm = rest.match(/(\d+(?:\.\d+){1,3})/);
    const name = rest.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim() || bundle;
    apps.push({ bundle, name, version: vm ? vm[1] : "", build: "", type: "" });
  }
  return apps;
}

async function installedApps(udid) {
  const exe = paths.ideviceInstaller();
  if (!paths.exists(exe)) {
    return { ok: false, apps: [], error: "ideviceinstaller.exe не найден: " + exe };
  }
  const xmlArgs = [];
  if (udid) xmlArgs.push("--udid", udid);
  xmlArgs.push("list", "--xml");
  let res = await run(exe, xmlArgs, { timeout: 45000 });
  let apps = parseAppsPlist(res.stdout);
  if (!apps.length) {
    const plainArgs = [];
    if (udid) plainArgs.push("--udid", udid);
    plainArgs.push("list");
    const plain = await run(exe, plainArgs, { timeout: 45000 });
    apps = parseAppsText(plain.stdout);
    if (!res.stdout && !res.stderr) res = plain;
  }
  const err = clean(res.stderr || "");
  if (!apps.length && res.code !== 0) {
    return { ok: false, apps: [], error: err || clean(res.stdout) || "Не удалось получить список приложений", code: res.code };
  }
  return { ok: true, apps, count: apps.length };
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

module.exports = { list, info, install, installedApps, parseAppsPlist, parseAppsText, modelName };
