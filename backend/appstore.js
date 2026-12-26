const https = require("https");

const GENRE_MAP = new Map([
  ["games", "Игры"], ["game", "Игры"], ["игры", "Игры"], ["игра", "Игры"],
  ["аркады", "Игры"], ["arcade", "Игры"], ["головоломки", "Игры"], ["puzzle", "Игры"],
  ["казуальные", "Игры"], ["casual", "Игры"], ["экшен", "Игры"], ["action", "Игры"],
  ["стратегии", "Игры"], ["strategy", "Игры"], ["симуляторы", "Игры"], ["simulation", "Игры"],
  ["гонки", "Игры"], ["racing", "Игры"], ["приключения", "Игры"], ["adventure", "Игры"],
  ["семейные", "Игры"], ["family", "Игры"], ["настольные", "Игры"], ["board", "Игры"],
  ["карточные", "Игры"], ["card", "Игры"], ["казино", "Игры"], ["casino", "Игры"],
  ["словесные", "Игры"], ["word", "Игры"], ["викторины", "Игры"], ["trivia", "Игры"],
  ["social networking", "Соцсети"], ["social", "Соцсети"], ["социальные сети", "Соцсети"], ["соцсети", "Соцсети"],
  ["music", "Музыка"], ["музыка", "Музыка"],
  ["video", "Видео"], ["видео", "Видео"], ["photo & video", "Видео"], ["фото и видео", "Видео"],
  ["entertainment", "Видео"], ["развлечения", "Видео"],
  ["shopping", "Покупки"], ["покупки", "Покупки"],
  ["productivity", "Работа"], ["производительность", "Работа"], ["business", "Работа"], ["бизнес", "Работа"],
  ["utilities", "Утилиты"], ["утилиты", "Утилиты"],
  ["navigation", "Навигация"], ["навигация", "Навигация"], ["travel", "Навигация"], ["путешествия", "Навигация"],
  ["finance", "Финансы"], ["финансы", "Финансы"],
  ["education", "Обучение"], ["обучение", "Обучение"], ["books", "Обучение"], ["книги", "Обучение"]
]);

function getJson(url, timeout = 12000) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      resolve(value);
    };
    try {
      const req = https.get(url, {
        headers: { "User-Agent": "XOLIRX-IPA/2.1", Accept: "application/json" },
        timeout
      }, (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (d) => {
          body += d;
          if (body.length > 8 * 1024 * 1024) {
            try { req.destroy(); } catch { }
            finish(null);
          }
        });
        res.on("end", () => {
          try { finish(JSON.parse(body)); } catch { finish(null); }
        });
        res.on("error", () => finish(null));
      });
      req.on("timeout", () => {
        try { req.destroy(); } catch { }
        finish(null);
      });
      req.on("error", () => finish(null));
    } catch {
      finish(null);
    }
  });
}

function normalizeGenre(r) {
  const raw = [];
  if (r && r.primaryGenreName) raw.push(r.primaryGenreName);
  if (r && Array.isArray(r.genres)) raw.push(...r.genres);
  for (const g of raw) {
    const key = String(g || "").trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
    const hit = GENRE_MAP.get(key);
    if (hit) return hit;
  }
  return "Приложения";
}

function normalize(r) {
  const icon = r.artworkUrl512 || r.artworkUrl100 || r.artworkUrl60 || "";
  return {
    id: Number(r.trackId),
    name: r.trackName || "",
    bundle: r.bundleId || "",
    dev: r.sellerName || r.artistName || "",
    genre: normalizeGenre(r),
    icon,
    ver: r.version || "",
    size: r.fileSizeBytes ? +(Number(r.fileSizeBytes) / 1048576).toFixed(1) : 0,
    min: r.minimumOsVersion || "",
    rating: Number(r.averageUserRating) || 0,
    votes: Number(r.userRatingCount) || 0,
    price: Number(r.price) || 0,
    free: !Number(r.price),
    desc: r.description || "",
    storeUrl: r.trackViewUrl || ""
  };
}

async function lookup(ids, country = "us", opts = {}) {
  const list = Array.from(new Set((ids || []).map(Number).filter(Boolean)));
  const out = new Map();
  const chunks = [];
  for (let i = 0; i < list.length; i += 40) chunks.push(list.slice(i, i + 40));
  if (!chunks.length) return out;
  const concurrency = Math.max(1, Math.min(6, Number(opts.concurrency) || 4));
  let idx = 0;
  const worker = async () => {
    while (idx < chunks.length) {
      const chunk = chunks[idx++];
      const url = `https://itunes.apple.com/lookup?id=${chunk.join(",")}&country=${encodeURIComponent(country || "us")}&entity=software`;
      let data = await getJson(url);
      if (!data || !Array.isArray(data.results)) data = await getJson(url);
      if (data && Array.isArray(data.results)) {
        data.results.forEach((r) => {
          if (r && r.trackId) out.set(Number(r.trackId), normalize(r));
        });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, chunks.length) }, worker));
  return out;
}

async function search(term, country = "us", limit = 25) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=${encodeURIComponent(country || "us")}&entity=software&limit=${limit}`;
  const data = await getJson(url);
  return (data && Array.isArray(data.results) ? data.results : []).map(normalize);
}

async function iconFor(id, country = "us") {
  const map = await lookup([id], country);
  const app = map.get(Number(id));
  return app ? app.icon : "";
}

module.exports = { lookup, search, iconFor, normalize, normalizeGenre };
