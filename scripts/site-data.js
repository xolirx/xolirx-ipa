const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "site", "data.json");
const REPO = "xolirx/xolirx-ipa";
const LISTS = [
  "https://raw.githubusercontent.com/kda2495/IPA_Downloader/main/Files/AppsList.txt",
  "https://raw.githubusercontent.com/kda2495/IPA_Downloader/main/Files/AppsListCustom.txt"
];

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function restoreCounts() {
  try {
    const code = fs.readFileSync(path.join(ROOT, "restore-data.js"), "utf8");
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox, { timeout: 5000 });
    const data = (sandbox.window && sandbox.window.PREVIEW_RESTORE) || {};
    const groups = Array.isArray(data.groups) ? data.groups : [];
    let masks = 0;
    let banks = 0;
    let originals = 0;
    groups.forEach((g) => {
      if (!g) return;
      masks += Array.isArray(g.masks) ? g.masks.length : 0;
      if (g.bank) banks += 1;
      if (g.original && g.original.id) originals += 1;
    });
    if (!groups.length) return null;
    return { brands: groups.length, masks, banks, services: groups.length - banks, originals };
  } catch {
    return null;
  }
}

async function fetchRelease() {
  const headers = { "User-Agent": "xolirx-site", Accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = "Bearer " + process.env.GITHUB_TOKEN;
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers });
  if (!r.ok) throw new Error("github " + r.status);
  const j = await r.json();
  const assets = Array.isArray(j.assets) ? j.assets : [];
  const exe = assets.find((a) => /^XOLIRX-IPA-Setup-.+-x64\.exe$/i.test(String(a && a.name)));
  const sums = assets.find((a) => a && a.name === "SHA256SUMS.txt");
  const yml = assets.find((a) => a && a.name === "latest.yml");
  let sha256 = "";
  let sha512 = "";
  try {
    if (sums && sums.browser_download_url) {
      const t = await (await fetch(sums.browser_download_url, { headers: { "User-Agent": "xolirx-site" } })).text();
      const m = t.match(/\b([a-f0-9]{64})\b/i);
      if (m) sha256 = m[1].toLowerCase();
    }
  } catch { }
  try {
    if (yml && yml.browser_download_url) {
      const t = await (await fetch(yml.browser_download_url, { headers: { "User-Agent": "xolirx-site" } })).text();
      const m = t.match(/sha512:\s*([^\r\n]+)/);
      if (m) sha512 = m[1].trim();
    }
  } catch { }
  const tag = String(j.tag_name || "");
  const version = tag.replace(/^v/i, "");
  if (!version) throw new Error("release without tag");
  const notes = String(j.body || "").replace(/\r/g, "").split("\n")
    .map((line) => line.trim())
    .filter((line) => /^[-*•]\s+/.test(line))
    .map((line) => line.replace(/^[-*•]\s+/, "").replace(/[*_`#]/g, "").trim())
    .filter(Boolean)
    .slice(0, 8);
  return {
    tag,
    version,
    name: String(j.name || `XOLIRX IPA ${version}`),
    publishedAt: String(j.published_at || ""),
    url: String(j.html_url || ""),
    notes,
    installer: exe && exe.browser_download_url ? {
      name: String(exe.name),
      size: Number(exe.size) || 0,
      url: String(exe.browser_download_url),
      sha256,
      sha512
    } : null
  };
}

function parseList(text) {
  const out = [];
  const seen = new Set();
  String(text || "").replace(/\r/g, "").split("\n").forEach((line) => {
    const s = line.trim();
    if (!s || s.startsWith("#")) return;
    const m = s.match(/^(.*?):\s*(\d{4,})\s*$/);
    if (!m) return;
    const id = Number(m[2]);
    const name = m[1].trim().replace(/^["']+|["']+$/g, "").trim();
    if (!id || !name || seen.has(id)) return;
    seen.add(id);
    out.push({ id, name });
  });
  return out;
}

async function getText(url) {
  try {
    const r = await fetch(url, { headers: { "User-Agent": "xolirx-site" } });
    if (!r.ok) return "";
    return await r.text();
  } catch {
    return "";
  }
}

async function lookupCount(ids, country) {
  const chunks = [];
  for (let i = 0; i < ids.length; i += 40) chunks.push(ids.slice(i, i + 40));
  const found = new Set();
  let idx = 0;
  const worker = async () => {
    while (idx < chunks.length) {
      const chunk = chunks[idx++];
      const url = `https://itunes.apple.com/lookup?id=${chunk.join(",")}&country=${encodeURIComponent(country)}&entity=software`;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const r = await fetch(url, { headers: { "User-Agent": "XOLIRX-IPA/2.1", Accept: "application/json" } });
          if (!r.ok) continue;
          const data = await r.json();
          if (data && Array.isArray(data.results)) {
            data.results.forEach((item) => {
              if (item && item.trackId) found.add(Number(item.trackId));
            });
            break;
          }
        } catch { }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, chunks.length) }, worker));
  return found.size;
}

async function catalogCount() {
  const [main, custom] = await Promise.all([getText(LISTS[0]), getText(LISTS[1])]);
  const entries = parseList(main);
  const seen = new Set(entries.map((e) => e.id));
  parseList(custom).forEach((e) => {
    if (seen.has(e.id)) return;
    seen.add(e.id);
    entries.push(e);
  });
  if (!entries.length) return null;
  const apps = await lookupCount(entries.map((e) => e.id), "us");
  return { apps, sourceTotal: entries.length, storefront: "us" };
}

(async () => {
  const prev = readJson(OUT) || {};
  let release = null;
  try {
    release = await fetchRelease();
  } catch (e) {
    console.error("release:", e.message);
  }
  let restore = restoreCounts();
  if (!restore) restore = prev.restore || null;
  let catalog = null;
  try {
    catalog = await catalogCount();
  } catch (e) {
    console.error("catalog:", e.message);
  }
  if (!catalog || !catalog.apps) catalog = prev.catalog || null;
  const version = (release && release.version) || prev.version || "2.1.1";
  const data = {
    generatedAt: new Date().toISOString(),
    version,
    release: release || prev.release || null,
    restore,
    catalog
  };
  fs.writeFileSync(OUT, JSON.stringify(data, null, 2) + "\n", "utf8");
  console.log("site data:", JSON.stringify({
    version: data.version,
    release: data.release ? data.release.tag : null,
    installer: data.release && data.release.installer ? data.release.installer.size : null,
    restore: data.restore,
    catalog: data.catalog
  }));
})().catch((e) => {
  console.error("site-data failed:", e.message);
  process.exit(1);
});
