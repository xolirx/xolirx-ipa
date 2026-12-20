const https = require("https");

function getJson(url) {
  return new Promise((resolve) => {
    try {
      https.get(url, { headers: { "User-Agent": "XOLIRX-IPA/1.0" } }, (res) => {
        let body = "";
        res.on("data", (d) => { body += d.toString(); });
        res.on("end", () => {
          try {
            resolve(JSON.parse(body));
          } catch {
            resolve(null);
          }
        });
      }).on("error", () => resolve(null));
    } catch {
      resolve(null);
    }
  });
}

function normalize(r) {
  const icon = r.artworkUrl512 || r.artworkUrl100 || r.artworkUrl60 || "";
  return {
    id: Number(r.trackId),
    name: r.trackName || "",
    bundle: r.bundleId || "",
    dev: r.sellerName || r.artistName || "",
    genre: (r.genres && r.genres[0]) || r.primaryGenreName || "Приложения",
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

async function lookup(ids, country = "us") {
  const list = Array.from(new Set((ids || []).map(Number).filter(Boolean)));
  const out = new Map();
  for (let i = 0; i < list.length; i += 40) {
    const chunk = list.slice(i, i + 40);
    const url = `https://itunes.apple.com/lookup?id=${chunk.join(",")}&country=${encodeURIComponent(country || "us")}&entity=software`;
    const data = await getJson(url);
    if (data && Array.isArray(data.results)) {
      data.results.forEach((r) => {
        if (r && r.trackId) out.set(Number(r.trackId), normalize(r));
      });
    }
  }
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

module.exports = { lookup, search, iconFor };
