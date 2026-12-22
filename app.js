(() => {
  "use strict";

  const api = window.xolirx || null;
  const REAL = !!(api && api.auth && api.download && api.library);
  const iconWrapOf = (target) => {
    const wrap = target && target.tagName === "IMG" ? target.parentElement : null;
    if (!wrap) return null;
    return wrap.classList.contains("app-icon") || wrap.classList.contains("brand-ava") ? wrap : null;
  };
  document.addEventListener("error", (e) => {
    const wrap = iconWrapOf(e.target);
    if (wrap) wrap.classList.add("is-fallback");
    if (e.target && e.target.tagName === "IMG" && e.target.dataset.iconKey) requestIcon(e.target.dataset.iconKey);
  }, true);
  document.addEventListener("load", (e) => {
    const wrap = iconWrapOf(e.target);
    if (!wrap) return;
    wrap.classList.remove("is-fallback");
    if (wrap.classList.contains("brand-ava")) wrap.classList.add("has-img");
  }, true);
  const SYNTH_APPS = new Map();
  const CATALOG_STORE_KEY = "xolirx.catalog.v1";
  const CATALOG_SOURCES = {
    main: "https://raw.githubusercontent.com/kda2495/IPA_Downloader/main/Files/AppsList.txt",
    custom: "https://raw.githubusercontent.com/kda2495/IPA_Downloader/main/Files/AppsListCustom.txt"
  };
  const trimText = (value, n = 220) => {
    const s = String(value == null ? "" : value).replace(/\s+/g, " ").trim();
    return s.length > n ? s.slice(0, n - 1) + "…" : s;
  };
  const errText = (e, n = 220) => trimText(e && e.message ? e.message : e, n) || "—";




  const APPS = window.PREVIEW_APPS || [];
  const SEED = window.PREVIEW_SEED || {};
  const RESTORE = window.PREVIEW_RESTORE || { stats: {}, groups: [] };
  const RESTORE_GROUPS = RESTORE.groups || [];
  const RESTORE_STATS = RESTORE.stats || { brands: RESTORE_GROUPS.length, masks: 0, banks: 0, services: 0 };
  const DICT = window.I18N || { ru: {}, en: {} };
  const PAGE_SIZE = 20;
  const VIEWS = ["home", "catalog", "masked", "purchases", "downloads", "ipa", "settings"];
  const STORE_KEY = "xolirx.preview.v1";
  const HOME_NAMES = ["Spotify", "ChatGPT", "Telegram", "YouTube", "Wildberries", "Google Gemini", "2ГИС", "Minecraft"];

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const escAttr = esc;




  const RESTORE_BRAND_ICON_RULES = [
    [/^Т-Банк(?:\s|$)|^Т-Бизнес|^Т-Инвестиции|^Т-Учебник/i, "assets/icons/brand-tbank.jpg"],
    [/^Сбер/i, "assets/icons/brand-sber.jpg"],
    [/^Альфа/i, "assets/icons/brand-alfa.jpg"],
    [/^ВТБ(?:\s|$)/i, "assets/icons/brand-vtb.jpg"],
    [/^Совкомбанк/i, "assets/icons/brand-sovcom.png"],
    [/^Газпромбанк/i, "assets/icons/brand-gazprom.png"],
    [/^Россельхозбанк/i, "assets/icons/brand-rshb.png"],
    [/^Почта Банк/i, "assets/icons/brand-pochta.png"],
    [/^Ак Барс/i, "assets/icons/brand-akbars.png"],
    [/^Банк ДОМ\.РФ/i, "assets/icons/brand-domrf.png"],
    [/^ДОМ\.РФ(?:\s|$)/i, "assets/icons/brand-domrf.png"],
    [/^Банк Русский Стандарт/i, "assets/icons/brand-rsb.png"],
    [/^БКС/i, "assets/icons/brand-bcs.jpg"],
    [/^МТС(?:\s|$)/i, "assets/icons/brand-mts.png"],
    [/^Синара/i, "assets/icons/brand-sinara.png"],
    [/^ЮMoney/i, "assets/icons/brand-yoomoney.png"],
    [/^Банк Зенит/i, "assets/icons/brand-zenit.png"],
    [/^Банк Санкт-Петербург/i, "assets/icons/brand-bspb.png"],
    [/^Уралсиб/i, "assets/icons/brand-uralsib.png"],
    [/^Локо-Банк/i, "assets/icons/brand-locko.png"],
    [/^Точка Банк/i, "assets/icons/brand-tochka.png"],
    [/^МКБ/i, "assets/icons/brand-mkb.png"],
    [/^ПСБ/i, "assets/icons/brand-psb.png"],
    [/^Рокетбанк/i, "assets/icons/brand-rocket.jpg"],
    [/^Челябинвестбанк/i, "assets/icons/brand-chelinvest.png"],
    [/^Датабанк/i, "assets/icons/brand-databank.png"],
    [/^ББР/i, "assets/icons/brand-bbr.png"],
    [/^Авито/i, "assets/icons/brand-avito.png"],
    [/^Ozon/i, "assets/icons/brand-ozon.png"],
    [/^ВКонтакте|^ВК(?:\s|$)/i, "assets/icons/brand-vk.png"],
    [/^Rutube/i, "assets/icons/brand-rutube.png"],
    [/^S7 Airlines/i, "assets/icons/brand-s7.png"],
    [/^Макс(?:\s|$)/i, "assets/icons/brand-max.png"],
    [/^Авиакомпания АЛРОСА/i, "assets/icons/brand-alrosa.png"],
    [/^Квадратный метр/i, "assets/icons/brand-m2.png"],
    [/^ПИК(?:\s|$)/i, "assets/icons/brand-pik.png"],
    [/^Premier/i, "assets/icons/brand-premier.png"],
    [/^Столото/i, "assets/icons/brand-stoloto.png"],
    [/^Учи\.Ру/i, "assets/icons/brand-uchi.png"],
    [/^Еаптека/i, "assets/icons/brand-eapteka.png"],
    [/^Дом\.ру/i, "assets/icons/brand-domru.png"],
    [/^ДомКлик/i, "assets/icons/brand-domclick.png"],
    [/^Купер/i, "assets/icons/brand-kuper.png"],
    [/^Карта Стрелка/i, "assets/icons/brand-strelka.png"],
    [/^Единый ЦУПИС/i, "assets/icons/brand-1cupis.png"],
    [/^Атол/i, "assets/icons/brand-atol.png"],
    [/^Ингосстрах/i, "assets/icons/brand-ingos.png"],
    [/^Yota/i, "assets/icons/brand-yota.png"],
    [/^Au\.ru/i, "assets/icons/brand-au.png"],
    [/^GigaChat/i, "assets/icons/brand-giga.png"],
    [/^Лента/i, "assets/icons/brand-lenta.png"],
    [/^Модульбанк/i, "assets/icons/brand-modul.png"],
    [/^СОГАЗ/i, "assets/icons/brand-sogaz.png"],
    [/^АЗС Teboil/i, "assets/icons/brand-teboil.png"],
    [/^Utair/i, "assets/icons/brand-utair.png"],
    [/^Финуслуги/i, "assets/icons/brand-finuslugi.png"]
  ];
  const BRAND_DOMAIN_RULES = [
    [/^Сбер/i, "sberbank.ru"],
    [/^Т-Банк|^Т-Бизнес|^Т-Инвестиции|^Т-Учебник/i, "tbank.ru"],
    [/^ВТБ/i, "vtb.ru"],
    [/^Альфа/i, "alfabank.ru"],
    [/^Совкомбанк/i, "sovcombank.ru"],
    [/^Газпромбанк/i, "gazprombank.ru"],
    [/^Россельхозбанк/i, "rshb.ru"],
    [/^Почта Банк/i, "pochta.ru"],
    [/^Ак Барс/i, "akbars.ru"],
    [/^Банк ДОМ\.РФ/i, "domrfbank.ru"],
    [/^ДОМ\.РФ(?:\s|$)/i, "domrf.ru"],
    [/^Банк Русский Стандарт/i, "rsb.ru"],
    [/^БКС/i, "bcs.ru"],
    [/^МТС(?:\s|$)/i, "mts.ru"],
    [/^Синара/i, "sinarabank.ru"],
    [/^Финуслуги/i, "finuslugi.ru"],
    [/^Цифра банк/i, "cifra-bank.ru"],
    [/^ЮMoney/i, "yoomoney.ru"],
    [/^Банк Зенит/i, "zenit.ru"],
    [/^Банк Санкт-Петербург/i, "bspb.ru"],
    [/^Бланк Банк/i, "blankbank.ru"],
    [/^Датабанк/i, "databank.ru"],
    [/^ДомКлик/i, "domclick.ru"],
    [/^Локо-Банк/i, "lockobank.ru"],
    [/^Металлинвестбанк/i, "metallinvestbank.ru"],
    [/^МКБ/i, "mkb.ru"],
    [/^Модульбанк/i, "modulbank.ru"],
    [/^Новикомбанк/i, "novikom.ru"],
    [/^ПСБ/i, "psbank.ru"],
    [/^Рокетбанк/i, "rocketbank.ru"],
    [/^Солид Банк/i, "solidbank.ru"],
    [/^Сургутнефтегазбанк/i, "sngb.ru"],
    [/^Точка Банк/i, "tochka.com"],
    [/^Уралсиб/i, "uralsib.ru"],
    [/^Челябинвестбанк/i, "chelinvest.ru"],
    [/^ББР/i, "bbr.ru"],
    [/^УБРиР/i, "ubrir.ru"],
    [/^Авиакомпания АЛРОСА/i, "alrosa.aero"],
    [/^Авито/i, "avito.ru"],
    [/^АЗС Газпромнефть/i, "gazpromneft.ru"],
    [/^АЗС Teboil/i, "teboil.ru"],
    [/^Атол/i, "atol.ru"],
    [/^ВКонтакте|^ВК(?:\s|$)/i, "vk.com"],
    [/^Дом\.ру/i, "domru.ru"],
    [/^Еаптека/i, "eapteka.ru"],
    [/^Единый ЦУПИС/i, "1cupis.ru"],
    [/^Ингосстрах/i, "ingos.ru"],
    [/^Карта Стрелка/i, "strelkacard.ru"],
    [/^Квадратный метр/i, "m2.ru"],
    [/^Купер/i, "kuper.ru"],
    [/^Лента/i, "lenta.com"],
    [/^Макс(?:\s|$)/i, "max.ru"],
    [/^Пенсионный Фонд/i, "pfr.gov.ru"],
    [/^ПИК(?:\s|$)/i, "pik.ru"],
    [/^Привет Мир/i, "privetmir.ru"],
    [/^СОГАЗ/i, "sogaz.ru"],
    [/^Столото/i, "stoloto.ru"],
    [/^Учи\.Ру/i, "uchi.ru"],
    [/^Au\.ru/i, "au.ru"],
    [/^GigaChat/i, "gigachat.ru"],
    [/^Google Keyboard/i, "google.com"],
    [/^HippoparkingRu/i, "hippoparking.ru"],
    [/^Ozon/i, "ozon.ru"],
    [/^Premier/i, "premier.one"],
    [/^Rutube/i, "rutube.ru"],
    [/^S7 Airlines/i, "s7.ru"],
    [/^Utair/i, "utair.ru"],
    [/^Yota/i, "yota.ru"]
  ];
  const brandKeyOf = (name) => "b:" + String(name || "").trim().toLowerCase();
  function appIconKey(app) {
    if (app.brand || app.masked || app.delisted) return brandKeyOf(app.brand || app.name);
    return "a:" + Number(app.id);
  }
  function domainsForNames(names) {
    const out = [];
    for (const raw of names) {
      const s = String(raw || "").trim();
      if (!s) continue;
      for (const [re, domain] of BRAND_DOMAIN_RULES) {
        if (re.test(s) && !out.includes(domain)) {
          out.push(domain);
          break;
        }
      }
    }
    return out.slice(0, 4);
  }
  function domainsForApp(app) {
    return domainsForNames([app.brand, app.name, app.storeName, ...(app.aliases || [])]);
  }
  const ICON_CACHE = new Map();
  const ICON_FAILED = new Set();
  const ICON_BUSY = new Set();
  const ICON_QUEUE = [];
  const ICON_QUEUE_KEYS = new Set();
  const ICON_CONCURRENCY = 2;
  let ICON_ACTIVE = 0;
  let ICON_PUMP_SCHEDULED = false;
  function iconItemFor(key) {
    const raw = String(key || "");
    if (raw.startsWith("a:")) {
      const id = Number(raw.slice(2));
      const app = appById(id);
      if (!app) return null;
      return {
        key: raw,
        id,
        name: app.name || "",
        aliases: [app.brand, app.storeName, app.dev].filter(Boolean),
        domains: domainsForApp(app)
      };
    }
    if (raw.startsWith("b:")) {
      const name = raw.slice(2).trim().toLowerCase();
      const g = RESTORE_GROUPS.find((item) => String(item.brand || "").trim().toLowerCase() === name || brandKeyOf(item.title) === brandKeyOf(name));
      if (!g) return null;
      const masks = (g.masks || []).map((m) => m.store).filter(Boolean);
      const aliases = [g.brand, g.title, ...(g.aliases || []), ...masks].filter(Boolean);
      const oid = g.original && g.original.id ? Number(g.original.id) : (g.masks && g.masks[0] ? Number(g.masks[0].id) : 0);
      return {
        key: raw,
        id: oid,
        brand: g.brand || g.title || "",
        name: g.title || g.brand || "",
        storeName: masks[0] || "",
        aliases,
        domains: domainsForNames(aliases)
      };
    }
    return null;
  }
  function scheduleIconPump() {
    if (ICON_PUMP_SCHEDULED) return;
    ICON_PUMP_SCHEDULED = true;
    window.setTimeout(() => {
      ICON_PUMP_SCHEDULED = false;
      pumpIcons();
    }, 30);
  }
  function requestIcon(key) {
    if (!key || !api || !api.icons || typeof api.icons.resolve !== "function") return;
    if (ICON_CACHE.has(key) || ICON_FAILED.has(key) || ICON_BUSY.has(key) || ICON_QUEUE_KEYS.has(key)) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    const item = iconItemFor(key);
    if (!item) return;
    ICON_QUEUE.push(item);
    ICON_QUEUE_KEYS.add(key);
    scheduleIconPump();
  }
  function pumpIcons() {
    while (ICON_ACTIVE < ICON_CONCURRENCY && ICON_QUEUE.length) {
      const item = ICON_QUEUE.shift();
      ICON_QUEUE_KEYS.delete(item.key);
      if (!item.key || ICON_CACHE.has(item.key) || ICON_FAILED.has(item.key) || ICON_BUSY.has(item.key)) continue;
      ICON_BUSY.add(item.key);
      ICON_ACTIVE += 1;
      Promise.resolve()
        .then(() => api.icons.resolve(item))
        .then((res) => {
          if (res && res.ok && res.dataUrl && /^data:image\//i.test(res.dataUrl)) {
            ICON_CACHE.set(item.key, res.dataUrl);
            ICON_FAILED.delete(item.key);
            applyIconData(item.key, res.dataUrl);
          } else {
            ICON_FAILED.add(item.key);
          }
        })
        .catch(() => { ICON_FAILED.add(item.key); })
        .finally(() => {
          ICON_BUSY.delete(item.key);
          ICON_ACTIVE = Math.max(0, ICON_ACTIVE - 1);
          pumpIcons();
        });
    }
  }
  function applyIconData(key, dataUrl) {
    if (!key || !dataUrl) return;
    let nodes;
    try { nodes = document.querySelectorAll("[data-icon-key]"); } catch { return; }
    for (const el of nodes) {
      if (el.dataset.iconKey !== key) continue;
      try {
        if (el.tagName === "IMG") {
          const wrap = iconWrapOf(el);
          if (wrap) wrap.classList.remove("is-fallback");
          if (wrap && wrap.classList.contains("brand-ava")) wrap.classList.add("has-img");
          if (el.getAttribute("src") !== dataUrl) el.src = dataUrl;
          continue;
        }
        let img = el.querySelector("img");
        if (!img) {
          img = document.createElement("img");
          img.alt = "";
          img.loading = "lazy";
          img.dataset.iconKey = key;
          el.insertBefore(img, el.firstChild);
        }
        el.classList.remove("is-fallback");
        if (el.classList.contains("brand-ava")) el.classList.add("has-img");
        if (img.getAttribute("src") !== dataUrl) img.src = dataUrl;
      } catch { }
    }
  }
  function hydrateIcons(root) {
    if (!root || !api || !api.icons) return;
    let nodes;
    try { nodes = root.querySelectorAll("[data-icon-key]"); } catch { return; }
    for (const el of nodes) {
      if (el.tagName === "IMG") {
        const wrap = iconWrapOf(el);
        if (wrap && wrap.classList.contains("is-fallback")) requestIcon(el.dataset.iconKey);
        continue;
      }
      if (!el.classList.contains("app-icon") && !el.classList.contains("brand-ava")) continue;
      const img = el.querySelector("img");
      if (!img || el.classList.contains("is-fallback")) requestIcon(el.dataset.iconKey);
    }
  }
  window.addEventListener("online", () => {
    if (!api || !api.icons) return;
    ICON_FAILED.clear();
    hydrateIcons(document);
  });
  function restoreBrandIcon(g) {
    if (!g) return "";
    if (g.icon) return g.icon;
    const name = String(g.brand || g.title || "").trim();
    for (const [re, icon] of RESTORE_BRAND_ICON_RULES) {
      if (re.test(name)) return icon;
    }
    return "";
  }
  function maskApp(g, m) {
    const id = Number(m.id);
    return {
      id, name: g.title, storeName: m.store, masked: true, delisted: false,
      dev: g.title, genre: g.genre || "Финансы", ver: m.ver || "", min: "15.0",
      size: m.size || 0,
      rating: m.rating || Math.round((4.1 + ((id % 79) / 100)) * 100) / 100,
      votes: m.votes || 700 + (id % 21000),
      free: true, icon: restoreBrandIcon(g), bundle: g.bundle || "", desc: g.desc || "",
      aliases: g.aliases || [], brand: g.brand, mono: g.mono, c1: g.c1, c2: g.c2, ink: g.ink,
      owned: !!m.primary, primary: !!m.primary
    };
  }
  function originalApp(g) {
    const o = g.original;
    return {
      id: Number(o.id), name: g.title, storeName: "", masked: false, delisted: true,
      dev: g.title, genre: g.genre || "Финансы", ver: o.ver || "", min: "15.0",
      size: o.size || 0, rating: o.rating || 4.4, votes: o.votes || 50000,
      free: true, icon: restoreBrandIcon(g), bundle: g.bundle || "", desc: g.desc || "",
      aliases: g.aliases || [], brand: g.brand, mono: g.mono, c1: g.c1, c2: g.c2, ink: g.ink,
      owned: true, primary: false
    };
  }
  const RESTORE_BY_ID = new Map();
  const BUNDLE_TO_GROUP = new Map();
  RESTORE_GROUPS.forEach((g) => {
    g.icon = restoreBrandIcon(g);
    if (g.bundle) BUNDLE_TO_GROUP.set(String(g.bundle).toLowerCase(), g);
    if (g.original && g.original.id) RESTORE_BY_ID.set(Number(g.original.id), originalApp(g));
    (g.masks || []).forEach((m) => {
      const app = maskApp(g, m);
      RESTORE_BY_ID.set(app.id, app);
    });
  });

  function applyOwnership(ownedSet) {
    const set = ownedSet instanceof Set ? ownedSet : new Set(Array.isArray(ownedSet) ? ownedSet : []);
    const seen = new Set();
    const mark = (app) => {
      if (!app || seen.has(app)) return;
      seen.add(app);
      const owned = set.has(Number(app.id));
      app.owned = owned;
      if (!owned) app.primary = false;
    };
    APPS.forEach(mark);
    RESTORE_BY_ID.forEach(mark);
    SYNTH_APPS.forEach(mark);
  }
  function clearOwnership() {
    applyOwnership(new Set());
  }
  function ownPillHTML(owned) {
    const on = !!owned;
    return `<span class="own-pill ${on ? "is-owned" : "is-missing"}"><i></i>${esc(t(on ? "restore.owned" : "restore.notOwned"))}</span>`;
  }
  function applyOwnPill(el, owned) {
    if (!el) return;
    const on = !!owned;
    el.className = `own-pill ${on ? "is-owned" : "is-missing"}`;
    el.innerHTML = `<i></i>${esc(t(on ? "restore.owned" : "restore.notOwned"))}`;
  }
  function refreshOwnershipUi() {
    renderCatalog();
    renderHomeGrid();
    renderPurchases();
    renderStats(false);
    syncAppActions();
    refreshMaskedView();
    refreshOpenBrandModal();
    if (state.modalAppId) {
      populateModal(state.modalAppId);
      updateModalButton();
    }
  }
  function upsertApp(data) {
    if (!data || !data.id) return null;
    const id = Number(data.id);
    let app = appById(id);
    if (!app) {
      app = {
        id,
        name: data.name || data.title || "Приложение",
        storeName: "",
        masked: false,
        dev: data.dev || "App Store",
        genre: data.genre || "Приложения",
        ver: data.ver || data.version || "",
        size: Number(data.size) || 0,
        min: data.min || "",
        rating: Number(data.rating) || 0,
        votes: Number(data.votes) || 0,
        free: data.free !== false,
        icon: data.icon || "",
        bundle: data.bundle || "",
        desc: data.desc || "",
        delisted: !!data.delisted,
        owned: false,
        primary: false,
        synthetic: true
      };
      SYNTH_APPS.set(id, app);
    } else {
      if (!app.icon && data.icon) app.icon = data.icon;
      if (!app.ver && (data.ver || data.version)) app.ver = data.ver || data.version;
      if (!app.size && data.size) app.size = Number(data.size) || 0;
      if (!app.bundle && data.bundle) app.bundle = data.bundle;
      if ((!app.dev || app.synthetic) && data.dev) app.dev = data.dev;
      if (app.synthetic && data.delisted) app.delisted = true;
      if (app.synthetic && data.name) app.name = data.name;
    }
    return app;
  }

  const appById = (id) => {
    const n = Number(id);
    return APPS.find((a) => a.id === n) || RESTORE_BY_ID.get(n) || SYNTH_APPS.get(n) || null;
  };
  const appByName = (name) => APPS.find((a) => a.name === name) || Array.from(SYNTH_APPS.values()).find((a) => a.name === name) || null;
  const shortVer = (v) => String(v || "").split(".").slice(0, 2).join(".");
  const initialOf = (app) => String(app.name || "?").trim().charAt(0).toUpperCase() || "?";
  const isFinePointer = () => window.matchMedia("(hover:hover) and (pointer:fine)").matches;
  const prefersReduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const GENRE_EN = {
    "Музыка": "Music", "Работа": "Work", "Видео": "Video", "Соцсети": "Social",
    "Покупки": "Shopping", "Обучение": "Education", "Утилиты": "Utilities",
    "Финансы": "Finance", "Навигация": "Navigation", "Игры": "Games"
  };
  const GENRE_ORDER = ["Игры", "Соцсети", "Музыка", "Видео", "Покупки", "Работа", "Утилиты", "Навигация", "Финансы", "Обучение"];




  const strokeSvg = (inner, width = 1.8) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

  const ICON = {
    download: strokeSvg('<path d="M12 4v11"/><path d="m7.5 11 4.5 4.5L16.5 11"/><path d="M5 19.5h14"/>'),
    check: strokeSvg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 2),
    loader: strokeSvg('<path d="M12 3.5a8.5 8.5 0 1 1-8.5 8.5"/>', 2),
    x: strokeSvg('<path d="m7 7 10 10"/><path d="M17 7 7 17"/>'),
    chevronLeft: strokeSvg('<path d="m14.5 6-6 6 6 6"/>', 2),
    chevronRight: strokeSvg('<path d="m9.5 6 6 6-6 6"/>', 2),
    star: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3.6l2.55 5.2 5.75.84-4.16 4.05.98 5.72L12 16.7l-5.12 2.7.98-5.72L3.7 9.64l5.75-.84z"/></svg>'
  };




  function readPrefs() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || "{}") || {}; } catch { return {}; }
  }
  const prefs = readPrefs();

  const state = {
    lang: prefs.lang === "en" ? "en" : "ru",
    scale: [80, 90, 100].includes(Number(prefs.scale)) ? Number(prefs.scale) : 80,
    autoUpdate: prefs.autoUpdate !== false,
    autoInstall: prefs.autoInstall === true,
    purchaseOnDownload: prefs.purchaseOnDownload !== false,
    downloadsDir: "",
    appInfo: null,
    auth: { ok: false, email: "", name: "", storefront: "" },
    authLoaded: false,
    device: null,
    lastCheckAt: 0,
    selectedVersion: null,
    modalVersions: [],
    versionsBusy: false,
    versionsError: "",
    loginBusy: false,
    accountBusy: false,
    core: null,
    coreAuto: true,
    coreChecking: false,
    coreAppliedNotified: false,
    appUpdate: null,
    appAuto: true,
    appChecking: false,
    appAppliedNotified: false,
    restartLocked: false,
    restartKind: "",
    restartFlags: { core: false, app: false },
    view: "home",
    catalog: { q: "", genre: "all", sort: "popular", page: 1 },
    purchases: { q: "", filter: "all" },
    downloads: [],
    files: [],
    checkedNow: false,
    checking: false,
    refreshing: false,
    checkPromise: null,
    purchasesBusy: false,
    modalAppId: null,
    lastFocus: null,
    dlSeq: 0,
    statsAnimated: false,
    masked: {
      step: 1,
      mode: null,
      scope: null,
      input: "",
      resultIds: [],
      shown: 0,
      progress: 0,
      analyzing: false,
      run: 0,
      raf: 0,
      finishTimer: 0
    }
  };

  const PURCHASES = [];

  if (REAL) {
    clearOwnership();
  } else {
    (SEED.downloads || []).forEach((d) => {
      const app = appByName(d.name);
      if (!app) return;
      state.downloads.push({
        key: ++state.dlSeq,
        appId: app.id,
        progress: Number(d.progress) || 0,
        status: d.status === "done" ? "done" : "active",
        installing: false,
        installed: !!d.installed
      });
    });

    (SEED.files || []).forEach((f, i) => {
      const app = appByName(f.name);
      if (!app) return;
      state.files.push({
        id: i + 1,
        appId: app.id,
        file: f.file,
        added: f.added || "today",
        size: Math.round(app.size * 0.62),
        installing: false,
        installed: false
      });
    });

    [...(SEED.purchases || []).map((name) => ({ name, hidden: false })),
      ...(SEED.hidden || []).map((name) => ({ name, hidden: true }))
    ].map((p) => {
      const app = appByName(p.name);
      return app ? { app, hidden: p.hidden } : null;
    }).filter(Boolean).forEach((p) => PURCHASES.push(p));

    (SEED.hiddenMasks || []).forEach((id) => {
      const app = RESTORE_BY_ID.get(Number(id));
      if (app && app.masked) PURCHASES.push({ app, hidden: true });
    });

    const seededOwned = new Set();
    PURCHASES.forEach((p) => { if (p && p.app) seededOwned.add(Number(p.app.id)); });
    const seedNames = new Set([...(SEED.purchases || []), ...(SEED.hidden || [])].map((n) => String(n || "").trim().toLowerCase()).filter(Boolean));
    [...APPS, ...RESTORE_BY_ID.values(), ...SYNTH_APPS.values()].forEach((app) => {
      if (!app) return;
      const name = String(app.name || "").trim().toLowerCase();
      if (seedNames.has(name)) seededOwned.add(Number(app.id));
    });
    applyOwnership(seededOwned);

    try {
      const saved = JSON.parse(localStorage.getItem(CATALOG_STORE_KEY) || "null");
      if (saved && Number(saved.lastCheckAt)) state.lastCheckAt = Number(saved.lastCheckAt);
    } catch { }
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        lang: state.lang, scale: state.scale, autoUpdate: state.autoUpdate,
        autoInstall: state.autoInstall, purchaseOnDownload: state.purchaseOnDownload,
        view: state.view
      }));
    } catch { }
  }

  function saveCatalogState() {
    try {
      localStorage.setItem(CATALOG_STORE_KEY, JSON.stringify({ lastCheckAt: state.lastCheckAt }));
    } catch { }
  }




  function t(key, vars) {
    const table = DICT[state.lang] || DICT.ru || {};
    let s = table[key];
    if (s == null) s = (DICT.ru && DICT.ru[key]) || key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
    return s;
  }
  const locale = () => (state.lang === "ru" ? "ru-RU" : "en-US");
  const fmtNum = (n, decimals = 0) =>
    new Intl.NumberFormat(locale(), { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);
  const fmtRating = (r) => fmtNum(Number(r) || 0, 1);
  const genreLabel = (g) => (state.lang === "en" ? (GENRE_EN[g] || g) : g);

  function sizeLabel(mb) {
    if (!mb) return "—";
    if (mb >= 1000) return `${fmtNum(mb / 1000, 2)} ${t("unit.gb")}`;
    return `${fmtNum(Math.round(mb))} ${t("unit.mb")}`;
  }
  function formatStorage(mb) {
    if (mb >= 1024) return `${fmtNum(mb / 1024, 1)} ${t("unit.gb")}`;
    return `${fmtNum(Math.round(mb))} ${t("unit.mb")}`;
  }

  function iconHTML(app, size = "") {
    const cls = size ? `app-icon app-icon--${size}` : "app-icon";
    const data = `data-icon-key="${escAttr(appIconKey(app))}"`;
    if (!app.icon) {
      const mono = String(app.mono || initialOf(app));
      const c1 = /^#[0-9a-f]{3,8}$/i.test(app.c1 || "") ? app.c1 : "#202b2d";
      const c2 = /^#[0-9a-f]{3,8}$/i.test(app.c2 || "") ? app.c2 : "#182022";
      const ink = /^#[0-9a-f]{3,8}$/i.test(app.ink || "") ? app.ink : "#ffffff";
      return `<span class="${cls} is-fallback" ${data}><span class="fallback${mono.length > 1 ? " is-long" : ""}" style="background:linear-gradient(145deg, ${c1}, ${c2});color:${ink}">${esc(mono)}</span></span>`;
    }
    return `<span class="${cls}" ${data}><img src="${escAttr(app.icon)}" alt="" loading="lazy" ${data}><span class="fallback">${esc(initialOf(app))}</span></span>`;
  }




  const downloadFor = (appId) => state.downloads.find((d) => d.appId === Number(appId));

  function dlMetaHTML(d) {
    const app = appById(d.appId);
    if (!app) return "";
    if (d.status === "done") {
      const key = d.installed ? "downloads.installedMeta" : "downloads.doneMeta";
      const size = REAL && d.size ? Math.round(d.size) : Math.round(app.size);
      return esc(t(key, { size }));
    }
    const pct = Math.floor(d.progress);
    const total = REAL && d.total ? d.total : app.size;
    const loaded = Math.round((total * pct) / 100);
    return `<b>${pct}%</b> · ${esc(t("downloads.of", { loaded, total: Math.round(total) }))}`;
  }

  function cardActionLabel(app, busy, done) {
    if (busy) return t("card.inDownloads");
    if (done) return t("card.ready");
    return app.masked || app.delisted ? t("masked.restoreAria", { name: app.name }) : t("card.download", { name: app.name });
  }

  function cardActionHTML(app) {
    const d = downloadFor(app.id);
    const busy = !!d && d.status === "active";
    const done = !!d && d.status === "done";
    const cls = busy ? " is-busy" : done ? " is-done" : "";
    const icon = busy ? ICON.loader : done ? ICON.check : ICON.download;
    const label = cardActionLabel(app, busy, done);
    return `<button class="card-action${cls}" type="button" data-card-action="${app.id}" title="${escAttr(label)}" aria-label="${escAttr(label)}">${icon}</button>`;
  }

  function cardHTML(app, i) {
    return `<article class="app-card" style="--i:${i}" data-app-id="${app.id}" tabindex="0" aria-label="${escAttr(app.name)}">
      ${iconHTML(app)}
      <div class="app-info">
        <h3 class="app-name">${esc(app.name)}</h3>
        <div class="app-dev">${esc(app.dev)}</div>
        <div class="app-meta"><span class="star">${ICON.star}${fmtRating(app.rating)}</span><i></i><span>${esc(sizeLabel(app.size))}</span><i></i><span>v${esc(shortVer(app.ver))}</span></div>
        <div class="app-status">${ownPillHTML(app.owned)}</div>
      </div>
      ${cardActionHTML(app)}
    </article>`;
  }

  function syncAppActions() {
    $$(".card-action[data-card-action]").forEach((btn) => {
      const app = appById(Number(btn.dataset.cardAction));
      if (!app) return;
      const d = downloadFor(app.id);
      const busy = !!d && d.status === "active";
      const done = !!d && d.status === "done";
      btn.classList.toggle("is-busy", busy);
      btn.classList.toggle("is-done", done);
      btn.innerHTML = busy ? ICON.loader : done ? ICON.check : ICON.download;
      const label = cardActionLabel(app, busy, done);
      btn.title = label;
      btn.setAttribute("aria-label", label);
    });
  }

  function updateDockBadge() {
    const badge = $("#dockBadge");
    if (!badge) return;
    const active = state.downloads.filter((d) => d.status === "active").length;
    badge.textContent = String(active);
    badge.style.display = active ? "inline-flex" : "none";
  }




  function filteredCatalog() {
    const q = state.catalog.q.trim().toLowerCase();
    const genre = state.catalog.genre;
    const sort = state.catalog.sort;
    let list = APPS.filter((a) => {
      if (genre !== "all" && a.genre !== genre) return false;
      if (!q) return true;
      return a.name.toLowerCase().includes(q) ||
        a.dev.toLowerCase().includes(q) ||
        genreLabel(a.genre).toLowerCase().includes(q);
    });
    if (sort === "popular") list = list.slice().sort((a, b) => b.votes - a.votes);
    else if (sort === "rating") list = list.slice().sort((a, b) => b.rating - a.rating || b.votes - a.votes);
    else list = list.slice().sort((a, b) => a.name.localeCompare(b.name, locale(), { sensitivity: "base" }));
    return list;
  }

  function catMetaText() {
    const filtered = !!(state.catalog.q.trim() || state.catalog.genre !== "all");
    return filtered
      ? t("catalog.foundOf", { n: filteredCatalog().length, total: APPS.length })
      : t("catalog.totalMeta", { n: APPS.length });
  }

  function pagerTokens(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const set = new Set([1, total, current, current - 1, current + 1]);
    if (current <= 3) [2, 3, 4].forEach((p) => set.add(p));
    if (current >= total - 2) [total - 1, total - 2, total - 3].forEach((p) => set.add(p));
    const pages = [...set].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
    const out = [];
    let prev = 0;
    for (const p of pages) {
      if (p - prev > 1) out.push("…");
      out.push(p);
      prev = p;
    }
    return out;
  }

  function pagerHTML(page, pages) {
    const nums = pagerTokens(page, pages).map((p) =>
      p === "…"
        ? '<span class="page-ellipsis" aria-hidden="true">…</span>'
        : `<button class="page-btn${p === page ? " active" : ""}" type="button" data-page="${p}" aria-label="${escAttr(t("pager.page", { n: p }))}"${p === page ? ' aria-current="page"' : ""}>${p}</button>`
    ).join("");
    return `<span class="pager-info">${esc(t("catalog.pageOf", { page, pages }))}</span>
      <div class="pager-nav">
        <button class="page-btn page-btn--arrow" type="button" data-page="${page - 1}"${page <= 1 ? " disabled" : ""} aria-label="${escAttr(t("pager.prev"))}">${ICON.chevronLeft}<span>${esc(t("pager.prev"))}</span></button>
        ${nums}
        <button class="page-btn page-btn--arrow" type="button" data-page="${page + 1}"${page >= pages ? " disabled" : ""} aria-label="${escAttr(t("pager.next"))}"><span>${esc(t("pager.next"))}</span>${ICON.chevronRight}</button>
      </div>`;
  }

  function renderCatalog() {
    const grid = $("#catGrid");
    const empty = $("#catEmpty");
    const pager = $("#catPager");
    if (!grid || !empty || !pager) return;

    const counts = {};
    APPS.forEach((a) => { counts[a.genre] = (counts[a.genre] || 0) + 1; });
    const order = [...GENRE_ORDER.filter((g) => counts[g]), ...Object.keys(counts).filter((g) => !GENRE_ORDER.includes(g))];
    const genre = state.catalog.genre;
    const chips = [
      `<button class="chip${genre === "all" ? " active" : ""}" type="button" data-genre="all">${esc(t("chips.all"))}<span class="n">${APPS.length}</span></button>`,
      ...order.map((g) => `<button class="chip${genre === g ? " active" : ""}" type="button" data-genre="${escAttr(g)}">${esc(genreLabel(g))}<span class="n">${counts[g]}</span></button>`)
    ].join("");
    const chipsWrap = $("#catChips");
    if (chipsWrap) chipsWrap.innerHTML = chips;

    $$("#sortSeg button").forEach((b) => b.classList.toggle("active", b.dataset.sort === state.catalog.sort));

    const all = filteredCatalog();
    const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
    state.catalog.page = Math.min(Math.max(1, state.catalog.page), pages);
    const page = state.catalog.page;
    const slice = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    if (!all.length) {
      grid.innerHTML = "";
      grid.hidden = true;
      empty.hidden = false;
      pager.hidden = true;
      pager.innerHTML = "";
    } else {
      grid.hidden = false;
      empty.hidden = true;
      grid.innerHTML = slice.map((a, i) => cardHTML(a, i)).join("");
      syncAppActions();
      if (pages > 1) {
        pager.hidden = false;
        pager.innerHTML = pagerHTML(page, pages);
      } else {
        pager.hidden = true;
        pager.innerHTML = "";
      }
    }

    const clear = $("#catClear");
    if (clear) clear.hidden = !state.catalog.q;
    const meta = $("#catMeta");
    if (meta) meta.textContent = catMetaText();
    hydrateIcons(grid);
  }




  function renderHomeGrid() {
    const grid = $("#homeGrid");
    if (!grid) return;
    grid.innerHTML = HOME_NAMES.map((name, i) => {
      const app = appByName(name);
      return app ? cardHTML(app, i) : "";
    }).join("");
    syncAppActions();
    hydrateIcons(grid);
  }

  function statTargets() {
    if (!REAL) {
      return [
        { count: SEED.catalogTotal || 503, decimals: 0 },
        { count: 1248, decimals: 0 },
        { count: (SEED.files || []).length || 5, decimals: 0 },
        { count: Number((SEED.account && SEED.account.free) || 24.6), decimals: 1 }
      ];
    }
    return [
      { count: APPS.length, decimals: 0 },
      { count: PURCHASES.length, decimals: 0 },
      { count: state.files.length, decimals: 0 },
      { count: state.device ? Number(state.device.freeGB) || 0 : 0, decimals: 1 }
    ];
  }
  let statsRaf = 0;

  function renderStats(animate) {
    const elems = $$("#statsStrip .stat-num");
    if (!elems.length) return;
    if (REAL) {
      updateDeviceUi();
    } else {
      const free = $("#freeValue");
      if (free) free.textContent = `${fmtNum(statTargets()[3].count, 1)} ${t("unit.gb")}`;
    }
    const targets = statTargets();
    const finalVals = targets.map((s) => fmtNum(s.count, s.decimals));
    if (!animate || state.statsAnimated || prefersReduced()) {
      cancelAnimationFrame(statsRaf);
      elems.forEach((el, i) => { if (finalVals[i] != null) el.textContent = finalVals[i]; });
      state.statsAnimated = true;
      return;
    }
    state.statsAnimated = true;
    cancelAnimationFrame(statsRaf);
    const start = performance.now();
    const dur = 950;
    const step = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      elems.forEach((el, i) => {
        const s = targets[i];
        if (!s) return;
        el.textContent = p >= 1 ? finalVals[i] : fmtNum(s.count * e, s.decimals);
      });
      if (p < 1) statsRaf = requestAnimationFrame(step);
    };
    statsRaf = requestAnimationFrame(step);
  }




  function purchaseHay(p) {
    const a = p.app;
    return [a.name, a.dev, a.storeName || "", ...(a.aliases || []), genreLabel(a.genre), String(a.id)].join(" ").toLowerCase();
  }

  function filteredPurchases() {
    const q = state.purchases.q.trim().toLowerCase();
    return PURCHASES.filter((p) => {
      if (state.purchases.filter === "hidden" && !p.hidden) return false;
      if (!q) return true;
      return purchaseHay(p).includes(q);
    });
  }

  function purActionHTML(app, hidden) {
    const d = downloadFor(app.id);
    if (d && d.status === "active") {
      return `<button class="btn btn-ghost btn-sm is-busy" type="button" data-pur-action="${app.id}">${ICON.loader}<span>${esc(t("card.inDownloads"))}</span></button>`;
    }
    if (d && d.status === "done") {
      return `<button class="btn btn-ghost btn-sm" type="button" data-pur-action="${app.id}">${ICON.check}<span>${esc(t("purchases.open"))}</span></button>`;
    }
    const restoreLike = !!(app.masked || app.delisted);
    const label = restoreLike ? t("purchases.restore") : t("purchases.download");
    const cls = restoreLike ? "btn btn-soft btn-sm" : "btn btn-ghost btn-sm";
    return `<button class="${cls}" type="button" data-pur-action="${app.id}">${ICON.download}<span>${esc(label)}</span></button>`;
  }

  function renderPurchasesBusy() {
    const btn = $("#purRefresh");
    if (!btn) return;
    btn.classList.toggle("is-busy", !!state.purchasesBusy);
    btn.disabled = !!state.purchasesBusy;
    const span = btn.querySelector("span");
    if (span) span.textContent = state.purchasesBusy ? t("purchases.refreshBusy") : t("purchases.refresh");
  }

  function renderPurchases() {
    const list = $("#purList");
    const empty = $("#purEmpty");
    if (!list || !empty) return;
    const items = filteredPurchases();
    const meta = $("#purMeta");
    if (meta) meta.textContent = t("purchases.found", { shown: items.length, total: PURCHASES.length });
    $$("#purFilter button").forEach((b) => b.classList.toggle("active", b.dataset.filter === state.purchases.filter));

    if (!items.length) {
      list.innerHTML = "";
      list.hidden = true;
      empty.hidden = false;
    } else {
      list.hidden = false;
      empty.hidden = true;
      list.innerHTML = items.map((p, i) => {
        const a = p.app;
        const masked = !!a.masked;
        const extra = masked
          ? `<span class="pill pill-teal"><i></i>${esc(t("purchases.statusMask"))}</span>`
          : p.hidden
            ? `<span class="pill">${esc(t("purchases.statusHidden"))}</span>`
            : "";
        const status = `<div class="status-stack">${ownPillHTML(true)}${extra}</div>`;
        const sub = masked
          ? `${esc(t("purchases.maskSub", { store: a.storeName }))} · ${esc(genreLabel(a.genre))}`
          : `${esc(a.dev)} · ${esc(genreLabel(a.genre))}`;
        return `<div class="row row--pur${p.hidden ? " is-hidden" : ""}${masked ? " is-masked" : ""}" style="--i:${i}">
          <div class="row-file">
            ${iconHTML(a, "sm")}
            <div class="row-main">
              <div class="row-name">${esc(a.name)}</div>
              <div class="row-sub">${sub}</div>
            </div>
          </div>
          <div class="row-cell mono row-version">v${esc(shortVer(a.ver))}</div>
          <div class="row-status">${status}</div>
          <div class="row-action">${purActionHTML(a, p.hidden)}</div>
        </div>`;
      }).join("");
    }
    renderPurchasesBusy();
    hydrateIcons(list);
  }




  function dlRowHTML(d, i) {
    const app = appById(d.appId);
    if (!app) return "";
    const done = d.status === "done";
    let actions = "";
    if (!done) {
      actions = `<button class="icon-btn icon-btn--danger" type="button" data-dl-cancel="${d.key}" title="${escAttr(t("downloads.cancel"))}" aria-label="${escAttr(t("downloads.cancel"))}">${ICON.x}</button>`;
    } else if (d.installed) {
      actions = `<span class="pill teal">${ICON.check}${esc(t("downloads.installed"))}</span>`;
    } else if (d.installing) {
      const line = d.installLine ? ` title="${escAttr(trimText(d.installLine, 120))}"` : "";
      actions = `<button class="btn btn-ghost btn-sm is-busy" type="button" disabled${line}>${ICON.loader}<span>${esc(t("downloads.installing"))}</span></button>`;
    } else {
      actions = `<button class="btn btn-primary btn-sm" type="button" data-dl-install="${d.key}">${ICON.download}<span>${esc(t("downloads.install"))}</span></button>`;
    }
    return `<div class="dl-card${done ? " is-done" : ""}" data-dl-key="${d.key}" style="--i:${i}">
      ${iconHTML(app)}
      <div class="dl-main">
        <div class="dl-top"><span class="dl-name">${esc(app.name)}</span><span class="dl-meta">${dlMetaHTML(d)}</span></div>
        <div class="dl-bar"><span class="dl-fill" style="width:${Math.max(0, Math.min(100, d.progress))}%"></span></div>
      </div>
      <div class="dl-actions">${actions}</div>
    </div>`;
  }

  function renderDownloads() {
    const list = $("#dlList");
    const empty = $("#dlEmpty");
    if (!list || !empty) return;
    const active = state.downloads.filter((d) => d.status === "active");
    const done = state.downloads.filter((d) => d.status === "done");
    const meta = $("#dlMeta");
    if (meta) meta.textContent = state.downloads.length ? t(active.length === 1 ? "downloads.summaryOne" : "downloads.summary", { active: active.length, done: done.length }) : "";
    const clear = $("#dlClear");
    if (clear) clear.disabled = !done.length;

    const sorted = [...active, ...done];
    if (!sorted.length) {
      list.innerHTML = "";
      list.hidden = true;
      empty.hidden = false;
    } else {
      list.hidden = false;
      empty.hidden = true;
      list.innerHTML = sorted.map((d, i) => dlRowHTML(d, i)).join("");
    }
    updateDockBadge();
    hydrateIcons(list);
  }

  function tickDownloads() {
    if (REAL || document.hidden) return;
    let completed = false;
    for (const d of state.downloads) {
      if (d.status !== "active") continue;
      d.progress = Math.min(100, d.progress + (0.8 + Math.random() * 1.4));
      if (d.progress >= 100) {
        d.progress = 100;
        d.status = "done";
        completed = true;
        const app = appById(d.appId);
        if (app) toast(app.masked ? t("toast.restoreDone", { name: app.name }) : t("toast.downloadDone", { name: app.name }), "success");
      }
    }
    if (completed) {
      if (state.view === "downloads") renderDownloads();
      syncAppActions();
      updateDockBadge();
      if (state.modalAppId) updateModalButton();
      return;
    }
    if (state.view !== "downloads") return;
    for (const d of state.downloads) {
      if (d.status !== "active") continue;
      const row = $(`.dl-card[data-dl-key="${d.key}"]`);
      if (!row) continue;
      const fill = row.querySelector(".dl-fill");
      if (fill) fill.style.width = `${d.progress.toFixed(1)}%`;
      const meta = row.querySelector(".dl-meta");
      if (meta) meta.innerHTML = dlMetaHTML(d);
    }
  }




  function ipaActionHTML(f, app) {
    if (f.installed) return `<span class="pill teal">${ICON.check}${esc(t("ipa.installed"))}</span>`;
    if (f.installing) {
      const line = f.installLine ? ` title="${escAttr(trimText(f.installLine, 120))}"` : "";
      return `<button class="btn btn-ghost btn-sm is-busy" type="button" disabled${line}>${ICON.loader}<span>${esc(t("ipa.installing"))}</span></button>`;
    }
    return `<button class="btn btn-ghost btn-sm" type="button" data-ipa-install="${f.id}">${ICON.download}<span>${esc(t("ipa.install"))}</span></button>`;
  }

  function renderIpa() {
    const list = $("#ipaList");
    const meta = $("#ipaMeta");
    if (!list) return;
    const total = state.files.reduce((sum, f) => sum + f.size, 0);
    if (meta) meta.textContent = t("ipa.summary", { n: state.files.length, size: formatStorage(total) });

    list.innerHTML = state.files.map((f, i) => {
      const app = appById(f.appId);
      if (!app) return "";
      const addedLabel = f.dateText || t(`date.${f.added || "today"}`);
      return `<div class="row row--ipa" data-ipa-row="${f.id}" style="--i:${i}">
        <div class="row-file">
          ${iconHTML(app, "sm")}
          <div class="row-main">
            <div class="row-name" title="${escAttr(f.file)}">${esc(f.fileName || f.file)}</div>
            <div class="row-sub">${esc(app.name)} · ${esc(app.dev)}</div>
          </div>
        </div>
        <div class="row-cell mono ipa-min">${esc(f.minOS || app.min || "15.0")}</div>
        <div class="row-cell muted">${esc(sizeLabel(f.size))}</div>
        <div class="row-cell muted ipa-added">${esc(addedLabel)}</div>
        <div class="row-status"><span class="pill teal">${ICON.check}${esc(t("ipa.checked"))}</span></div>
        <div class="row-action">${ipaActionHTML(f, app)}</div>
      </div>`;
    }).join("");
    hydrateIcons(list);
  }




  function applyInitialScale() {
    const z = state.scale / 100;
    document.documentElement.style.zoom = String(z);
    document.documentElement.style.setProperty("--inv-zoom", String(1 / z));
  }

  function renderSettingsState() {
    $$(".lang-switch button, #setLang button").forEach((b) => b.classList.toggle("active", b.dataset.lang === state.lang));
    $$("#setScale button").forEach((b) => b.classList.toggle("active", Number(b.dataset.scale) === state.scale));
    const syncToggle = (id, on) => {
      const el = $(id);
      if (!el) return;
      el.classList.toggle("active", !!on);
      el.setAttribute("aria-checked", String(!!on));
    };
    syncToggle("#autoToggle", state.autoUpdate);
    syncToggle("#autoInstallToggle", state.autoInstall);
    syncToggle("#autoPurchaseToggle", state.purchaseOnDownload);
    syncToggle("#coreAutoToggle", state.core ? state.core.auto !== false : state.coreAuto !== false);
    syncToggle("#appAutoToggle", state.appUpdate ? state.appUpdate.auto !== false : state.appAuto !== false);
    const checkBtn = $("#checkBtn");
    const label = $("#checkBtnLabel");
    if (checkBtn && label) {
      checkBtn.classList.toggle("is-busy", !!state.checking);
      checkBtn.disabled = !!state.checking;
      label.textContent = state.checking ? t("settings.checking") : t("settings.checkBtn");
    }
    const status = $("#checkStatus");
    if (status) {
      const n = REAL ? APPS.length : (SEED.catalogTotal || 503);
      status.textContent = state.checkedNow && !state.checking ? t("settings.checkedNow", { n }) : t("settings.checkSub");
    }
    if (REAL) {
      renderCoreState();
      updatePathsUi();
      const sub = $("#setAccountSub");
      if (sub) sub.textContent = state.auth.ok ? (state.auth.email || state.auth.name || "Apple ID") : t("settings.accountNotConnected");
      const accBtn = $("#setAccountBtn");
      if (accBtn) accBtn.textContent = state.auth.ok ? t("settings.accountCheck") : t("settings.accountLogin");
      const outBtn = $("#setLogoutBtn");
      if (outBtn) outBtn.hidden = !state.auth.ok;
    }
  }




  function applyI18n() {
    document.documentElement.lang = state.lang;
    $$("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
    $$("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    $$("[data-i18n-title]").forEach((el) => { el.title = t(el.dataset.i18nTitle); });
    $$("[data-i18n-aria]").forEach((el) => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
    $$(".dock-item").forEach((item) => {
      const v = item.dataset.nav;
      const label = item.querySelector(".dock-label");
      if (label) label.textContent = t(`dock.${v}`);
      item.setAttribute("aria-label", t(`dock.${v}`));
    });
    const heroSearch = $("#heroSearch");
    if (heroSearch) heroSearch.setAttribute("aria-label", t("hero.searchPh"));
    const catSearch = $("#catSearch");
    if (catSearch) catSearch.setAttribute("aria-label", t("catalog.searchPh"));
    const purSearch = $("#purSearch");
    if (purSearch) purSearch.setAttribute("aria-label", t("purchases.searchPh"));
    const catClear = $("#catClear");
    if (catClear) catClear.setAttribute("aria-label", t("common.clear"));
    if (REAL) {
      refreshAuthUi();
      updateDeviceUi();
      updateAccountUi();
    } else {
      const heroEyebrow = $("#heroEyebrow");
      if (heroEyebrow) heroEyebrow.textContent = t("hero.eyebrow");
    }
    const loginModalNow = $("#loginModal");
    if (loginModalNow && !loginModalNow.hidden) {
      const codeWrapNow = $("#loginCodeWrap");
      setLoginStep(!!(codeWrapNow && !codeWrapNow.hidden));
      const passNow = $("#loginPassword");
      loginPasswordEye(!!(passNow && passNow.type === "text"));
    }
    syncRestartLockText();
  }

  function setStatusBusy(busy) {
    const pill = $("#statusPill");
    if (!pill) return;
    pill.classList.toggle("is-busy", !!busy);
    const text = $("#statusText");
    if (text) text.textContent = busy ? t("status.updating") : t("status.updated");
  }

  function positionWave() {
    const dock = $("#dock");
    const wave = $("#dockWave");
    if (!dock || !wave) return;
    const active = dock.querySelector(".dock-item.active");
    if (!active) return;
    wave.style.width = `${active.offsetWidth}px`;
    const x = active.offsetLeft - dock.clientLeft;
    wave.style.transform = `translateX(${x}px)`;
  }

  function syncWaveExpanded() {
    const dock = $("#dock");
    const wave = $("#dockWave");
    if (!dock || !wave) return;
    const active = dock.querySelector(".dock-item.active");
    if (!active) return;
    const expanded = isFinePointer() && active.matches(":hover");
    wave.classList.toggle("is-expanded", expanded);
    requestAnimationFrame(positionWave);
  }

  function setLanguage(lang) {
    if (lang !== "ru" && lang !== "en") return;
    state.lang = lang;
    savePrefs();
    applyI18n();
    updateRestoreStatic();
    setStatusBusy(state.refreshing);
    renderSettingsState();
    renderHomeGrid();
    renderStats(false);
    renderCatalog();
    renderMasked();
    renderPurchases();
    renderIpa();
    renderDownloads();
    renderPurchasesBusy();
    updateDockBadge();
    if (state.modalAppId) {
      populateModal(state.modalAppId);
      updateModalButton();
      if (REAL) renderVersionList();
    }
    document.title = REAL ? "XOLIRX IPA" : (lang === "en" ? "XOLIRX IPA — minimal redesign" : "XOLIRX IPA — минимальный редизайн");
    requestAnimationFrame(positionWave);
  }

  function setScale(value, opts = {}) {
    const n = Number(value);
    const val = [80, 90, 100].includes(n) ? n : 80;
    state.scale = val;
    savePrefs();
    const z = val / 100;
    document.documentElement.style.zoom = String(z);
    document.documentElement.style.setProperty("--inv-zoom", String(1 / z));
    $$("#setScale button").forEach((b) => b.classList.toggle("active", Number(b.dataset.scale) === val));
    requestAnimationFrame(positionWave);
    window.setTimeout(positionWave, 80);
    if (!opts.silent) toast(t("toast.scale", { n: val }), "info");
  }




  const TOAST_MAX = 5;
  const TOAST_ICON = {
    success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/></svg>',
    warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.6 2.8 19.4h18.4L12 3.6Z"/><path d="M12 9.6v4.1"/><circle cx="12" cy="16.4" r=".7" fill="currentColor" stroke="none"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".7" fill="currentColor" stroke="none"/></svg>'
  };
  const TOAST_CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  const TOAST_DURATION = { success: 3800, info: 4000, warning: 4800, error: 5600 };
  const activeToasts = new Set();
  function toast(msg, type = "info", opts = {}) {
    const stack = $("#toastStack");
    if (!stack) return null;
    const text = trimText(msg == null ? "" : String(msg), 640);
    if (!text) return null;
    const kind = TOAST_ICON[type] ? type : "info";
    while (activeToasts.size >= TOAST_MAX) {
      const first = activeToasts.values().next().value;
      if (!first || typeof first._close !== "function") { activeToasts.delete(first); break; }
      first._close(true);
    }
    const el = document.createElement("div");
    el.className = `toast-banner toast-banner--${kind}`;
    el.setAttribute("role", kind === "error" ? "alert" : "status");
    el.innerHTML = `<span class="toast-ico" aria-hidden="true">${TOAST_ICON[kind]}</span><div class="toast-msg"></div><button class="toast-close" type="button" data-i18n-aria="toast.close" aria-label="${escAttr(t("toast.close"))}">${TOAST_CLOSE}</button>`;
    const msgEl = el.querySelector(".toast-msg");
    if (msgEl) msgEl.textContent = text;
    stack.appendChild(el);
    activeToasts.add(el);
    let timer = 0;
    let remaining = Number(opts.duration) > 0 ? Number(opts.duration) : (TOAST_DURATION[kind] || 4000);
    let startedAt = 0;
    let closed = false;
    const clearTimer = () => {
      if (timer) {
        window.clearTimeout(timer);
        timer = 0;
      }
    };
    const removeNow = () => {
      try { el.remove(); } catch { }
    };
    const close = (instant = false) => {
      if (closed) return;
      closed = true;
      clearTimer();
      activeToasts.delete(el);
      if (instant) {
        removeNow();
        return;
      }
      el.classList.remove("is-in");
      el.classList.add("is-out");
      window.setTimeout(removeNow, 380);
    };
    el._close = close;
    const schedule = (ms) => {
      if (closed) return;
      clearTimer();
      startedAt = Date.now();
      timer = window.setTimeout(() => {
        timer = 0;
        close();
      }, Math.max(600, ms));
    };
    const closeBtn = el.querySelector(".toast-close");
    if (closeBtn) closeBtn.addEventListener("click", () => close());
    el.addEventListener("mouseenter", () => {
      if (closed || !timer) return;
      remaining -= Date.now() - startedAt;
      if (remaining < 900) remaining = 900;
      clearTimer();
    });
    el.addEventListener("mouseleave", () => {
      if (closed) return;
      schedule(remaining);
    });
    if (!opts.sticky) schedule(remaining);
    const reveal = () => {
      if (!closed) el.classList.add("is-in");
    };
    if (typeof window.requestAnimationFrame === "function") window.requestAnimationFrame(() => window.requestAnimationFrame(reveal));
    else window.setTimeout(reveal, 20);
    return el;
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch { }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch { return false; }
  }

  function runCatalogCheck() {
    if (state.restartLocked) return Promise.resolve(false);
    if (state.checkPromise) return state.checkPromise;
    state.refreshing = true;
    setStatusBusy(true);
    const catBtn = $("#catRefresh");
    if (catBtn) catBtn.classList.add("is-busy");
    const finish = (ok, n) => {
      state.refreshing = false;
      state.checkedNow = !!ok;
      state.checkPromise = null;
      if (catBtn) catBtn.classList.remove("is-busy");
      setStatusBusy(false);
      const meta = $("#catMeta");
      if (meta) meta.textContent = catMetaText();
      renderSettingsState();
      if (ok) toast(t("toast.catalogUpdated", { n: n != null ? n : APPS.length }), "success");
    };
    if (REAL) {
      state.checkPromise = (async () => {
        let ok = false;
        let error = "";
        try {
          const results = await Promise.allSettled([
            api.fetchText(CATALOG_SOURCES.main),
            api.fetchText(CATALOG_SOURCES.custom)
          ]);
          const mainRes = results[0].status === "fulfilled" ? results[0].value : null;
          const customRes = results[1].status === "fulfilled" ? results[1].value : null;
          const good = (r) => !!(r && r.ok && typeof r.text === "string" && r.text.trim().length > 0);
          ok = good(mainRes) || good(customRes);
          if (!ok) {
            error = (mainRes && mainRes.error) || (customRes && customRes.error) || "network error";
          }
        } catch (e) {
          ok = false;
          error = errText(e);
        }
        if (ok) {
          state.lastCheckAt = Date.now();
          saveCatalogState();
          finish(true, APPS.length);
        } else {
          finish(false);
          toast(t("toast.catalogError", { error: trimText(error || "network error", 160) }), "error");
        }
        return ok;
      })();
      return state.checkPromise;
    }
    state.checkPromise = new Promise((resolve) => {
      window.setTimeout(() => {
        finish(true, SEED.catalogTotal || 503);
        resolve(true);
      }, 850);
    });
    return state.checkPromise;
  }

  function resetCatalogFilters() {
    state.catalog = { q: "", genre: "all", sort: "popular", page: 1 };
    const cat = $("#catSearch");
    if (cat) cat.value = "";
    const hero = $("#heroSearch");
    if (hero) hero.value = "";
    renderCatalog();
  }

  function setCatalogQuery(q, focusSearch = false) {
    state.catalog.q = q;
    state.catalog.genre = "all";
    state.catalog.sort = "popular";
    state.catalog.page = 1;
    const cat = $("#catSearch");
    if (cat) cat.value = q;
    const hero = $("#heroSearch");
    if (hero) hero.value = "";
    switchView("catalog");
    if (focusSearch && cat) {
      cat.focus({ preventScroll: true });
      try { cat.setSelectionRange(q.length, q.length); } catch { }
    }
  }

  function goCatalogPage(n) {
    const total = filteredCatalog().length;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(Math.max(1, Number(n) || 1), pages);
    if (page === state.catalog.page) return;
    state.catalog.page = page;
    renderCatalog();
    window.scrollTo({ top: 0, behavior: "smooth" });
    requestAnimationFrame(positionWave);
  }




  function renderView(name) {
    if (name === "home") {
      renderHomeGrid();
      renderStats(true);
    } else if (name === "catalog") {
      renderCatalog();
    } else if (name === "masked") {
      renderMasked();
    } else if (name === "purchases") {
      renderPurchases();
    } else if (name === "downloads") {
      renderDownloads();
    } else if (name === "ipa") {
      renderIpa();
    } else if (name === "settings") {
      renderSettingsState();
    }
  }

  function switchView(name, opts = {}) {
    if (!VIEWS.includes(name)) name = "home";
    state.view = name;
    $$(".view").forEach((v) => v.classList.toggle("active", v.dataset.view === name));
    $$(".dock-item").forEach((b) => b.classList.toggle("active", b.dataset.nav === name));
    if (!opts.keepHash) {
      try { history.replaceState(null, "", `#${name}`); } catch { }
    }
    renderView(name);
    savePrefs();
    if (!opts.silent) window.scrollTo({ top: 0, behavior: "auto" });
    syncWaveExpanded();
    requestAnimationFrame(positionWave);
    window.setTimeout(positionWave, 130);
  }




  function populateModal(appId) {
    const app = appById(appId);
    if (!app) return;
    const wrap = $("#modalIconWrap");
    const img = $("#modalIcon");
    const iconKey = appIconKey(app);
    wrap.dataset.iconKey = iconKey;
    wrap.classList.remove("is-fallback");
    img.onerror = () => {
      wrap.classList.add("is-fallback");
      requestIcon(iconKey);
    };
    img.dataset.iconKey = iconKey;
    if (app.icon) img.src = app.icon;
    else {
      img.removeAttribute("src");
      wrap.classList.add("is-fallback");
      requestIcon(iconKey);
    }
    img.alt = app.name;
    $("#modalInitial").textContent = initialOf(app);
    $("#modalName").textContent = app.name;
    applyOwnPill($("#modalOwn"), app.owned);
    const masked = !!app.masked;
    $("#modalDev").textContent = masked ? t("restore.modalDev", { store: app.storeName }) : app.dev;
    $("#modalGenre").textContent = genreLabel(app.genre);
    const tag = $("#modalTag");
    if (tag) {
      tag.hidden = !masked;
      if (masked) tag.textContent = t("restore.modalTag");
    }
    const note = $("#modalNote");
    if (note) {
      note.hidden = !masked;
      if (masked) note.textContent = t("restore.modalNote", { store: app.storeName, name: app.name });
    }
    $("#modalVer").textContent = `v${app.ver}`;
    $("#modalSize").textContent = sizeLabel(app.size);
    $("#modalRating").textContent = fmtRating(app.rating);
    $("#modalVotes").textContent = fmtNum(app.votes);
  }

  function updateModalButton() {
    const app = appById(state.modalAppId);
    if (!app) return;
    const d = downloadFor(app.id);
    const ico = $("#modalBtnIco");
    const label = $("#modalBtnLabel");
    const btn = $("#modalDownload");
    btn.classList.remove("is-busy");
    btn.disabled = false;
    if (d && d.status === "active") {
      ico.innerHTML = ICON.loader;
      ico.classList.add("is-busy");
      label.textContent = t("modal.inDownloads");
    } else if (d && d.status === "done") {
      ico.innerHTML = ICON.check;
      ico.classList.remove("is-busy");
      label.textContent = t("modal.ready");
    } else {
      ico.innerHTML = ICON.download;
      ico.classList.remove("is-busy");
      label.textContent = app.masked || app.delisted ? t("modal.restore") : t("modal.download");
    }
  }

  let modalOpenRaf = 0;
  function openModal(appId) {
    const app = appById(appId);
    if (!app) return;
    state.modalAppId = app.id;
    state.lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    populateModal(app.id);
    updateModalButton();
    if (REAL) prepareVersions(app);
    const modal = $("#modal");
    modal.hidden = false;
    document.body.classList.add("modal-open");
    cancelAnimationFrame(modalOpenRaf);
    modalOpenRaf = requestAnimationFrame(() => {
      const card = modal.querySelector(".modal-card");
      if (card) card.focus({ preventScroll: true });
    });
  }

  function closeModal() {
    const modal = $("#modal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove("modal-open");
    state.modalAppId = null;
    state.selectedVersion = null;
    state.modalVersions = [];
    state.versionsBusy = false;
    state.versionsError = "";
    if (state.lastFocus && document.contains(state.lastFocus)) {
      try { state.lastFocus.focus({ preventScroll: true }); } catch { }
    }
    state.lastFocus = null;
  }




  function startDownload(appId, opts = {}) {
    if (state.restartLocked) return null;
    const app = appById(appId);
    if (!app) return null;
    const existing = downloadFor(appId);
    if (existing) {
      switchView("downloads");
      return existing;
    }
    if (REAL) return startRealDownload(app, opts);
    const dl = {
      key: ++state.dlSeq,
      appId: app.id,
      progress: 0,
      status: "active",
      installing: false,
      installed: false
    };
    state.downloads.unshift(dl);
    toast(app.masked ? t("toast.restoreStarted", { store: app.storeName }) : t("toast.downloadStarted", { name: app.name }), "info");
    syncAppActions();
    updateDockBadge();
    switchView("downloads");
    return dl;
  }

  function handleCardAction(appId) {
    const d = downloadFor(appId);
    if (REAL) {
      if (d) switchView("downloads");
      else openModal(appId);
      return;
    }
    if (d) switchView("downloads");
    else startDownload(appId);
  }




  const RESTORE_EXTRA_ALIASES = {
    "t-bank": "Т-Банк", "tbank": "Т-Банк", "tinkoff": "Т-Банк",
    "sber": "СберБанк Онлайн", "sberbank": "СберБанк Онлайн", "sber bank": "СберБанк Онлайн", "sberbank online": "СберБанк Онлайн",
    "alfa": "Альфа-Банк", "alfa-bank": "Альфа-Банк", "alfa bank": "Альфа-Банк", "alpha bank": "Альфа-Банк", "alpha-bank": "Альфа-Банк",
    "vtb": "ВТБ", "vtb online": "ВТБ",
    "sovcom": "Совкомбанк", "sovcombank": "Совкомбанк",
    "gazprombank": "Газпромбанк", "rshb": "Россельхозбанк", "psb": "ПСБ", "mkb": "МКБ"
  };

  function restoreHay(g) {
    return [g.brand, g.title, g.genre || "", ...(g.aliases || []), ...(g.masks || []).map((m) => m.store), g.bundle || ""].join(" ").toLowerCase();
  }

  function restoreMatchCount(query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return RESTORE_GROUPS.length;
    return RESTORE_GROUPS.filter((g) => restoreHay(g).includes(q)).length;
  }

  function brandIconHTML(g, size = "") {
    const mono = String(g.mono || g.title || "?").charAt(0).toUpperCase();
    const c1 = /^#[0-9a-f]{3,8}$/i.test(g.c1 || "") ? g.c1 : "#242829";
    const c2 = /^#[0-9a-f]{3,8}$/i.test(g.c2 || "") ? g.c2 : "#161819";
    const ink = /^#[0-9a-f]{3,8}$/i.test(g.ink || "") ? g.ink : "#ffffff";
    const cls = `brand-ava${size ? " brand-ava--" + size : ""}${mono.length > 1 ? " is-long" : ""}`;
    const style = `background:linear-gradient(145deg, ${c1}, ${c2});color:${ink}`;
    const data = `data-icon-key="${escAttr(brandKeyOf(g.brand || g.title))}"`;
    const icon = g.icon || restoreBrandIcon(g);
    if (icon) {
      return `<span class="${cls} has-img" style="${style}" ${data} aria-hidden="true"><img src="${escAttr(icon)}" alt="" loading="lazy" ${data}><span class="brand-ava-mono">${esc(mono)}</span></span>`;
    }
    return `<span class="${cls}" style="${style}" ${data} aria-hidden="true"><span class="brand-ava-mono">${esc(mono)}</span></span>`;
  }

  function brandItems(g) {
    const out = [];
    if (g.original && g.original.id) {
      const o = RESTORE_BY_ID.get(Number(g.original.id));
      if (o) out.push(o);
    }
    (g.masks || []).forEach((m) => {
      const a = RESTORE_BY_ID.get(Number(m.id));
      if (a) out.push(a);
    });
    return out.sort((a, b) => Number(!!b.owned) - Number(!!a.owned));
  }

  function brandRowHTML(g) {
    const n = (g.masks || []).length + (g.original ? 1 : 0);
    const alias = (g.aliases || []).slice(0, 2).join(", ");
    const sub = t("restore.brandCards", { n }) + (alias ? ` · ${alias}` : "");
    return `<button class="r-row" type="button" data-brand-open="${escAttr(g.brand)}">
      ${brandIconHTML(g)}
      <span class="r-main">
        <span class="r-name">${esc(g.title)}</span>
        <span class="r-meta">${esc(sub)}</span>
      </span>
      <span class="r-arrow">${ICON.chevronRight}</span>
    </button>`;
  }

  function maskRowHTML(a) {
    const tag = a.masked
      ? `<span class="r-tag">${esc(t("restore.maskTag"))}</span>`
      : `<span class="r-tag r-tag--muted">${esc(t("restore.originalTag"))}</span>`;
    const name = a.masked ? `«${esc(a.storeName)}»` : esc(a.name);
    const ver = a.ver ? `<span>v${esc(a.ver)}</span>` : "";
    const meta = `${ownPillHTML(a.owned)}<span>ID ${esc(String(a.id))}</span>${ver}<span>${esc(sizeLabel(a.size))}</span>`;
    const label = a.owned ? t("restore.actionRestore") : t("restore.actionDownload");
    const cls = a.owned ? "btn-soft" : "btn-ghost";
    return `<div class="r-row" role="button" tabindex="0" data-mask-open="${a.id}">
      ${iconHTML(a, "sm")}
      <div class="r-main">
        <div class="r-name">${name}${tag}</div>
        <div class="r-meta r-meta--row">${meta}</div>
      </div>
      <button class="btn ${cls} btn-sm r-action" type="button" data-mask-dl="${a.id}">${ICON.download}<span>${esc(label)}</span></button>
    </div>`;
  }

  function restoreResolve(raw) {
    let value = String(raw || "").trim();
    if (!value) return { type: "none" };
    const idMatch = value.match(/id(\d{5,})/i);
    if (idMatch) value = idMatch[1];
    if (/^\d{5,}$/.test(value)) {
      const a = appById(Number(value));
      return a ? { type: "app", app: a } : { type: "unknown-id", id: Number(value) };
    }
    const lower = value.toLowerCase();

    const bundleGroup = BUNDLE_TO_GROUP.get(lower);
    if (bundleGroup) return { type: "brand", group: bundleGroup };

    const exactMask = Array.from(RESTORE_BY_ID.values()).find((a) => a.masked && a.storeName && a.storeName.toLowerCase() === lower);
    if (exactMask) return { type: "app", app: exactMask };

    const aliasBrand = RESTORE_EXTRA_ALIASES[lower];
    if (aliasBrand) {
      const g = RESTORE_GROUPS.find((x) => x.brand === aliasBrand || x.title === aliasBrand);
      if (g) return { type: "brand", group: g };
    }

    const exactBrand = RESTORE_GROUPS.find((g) => [g.brand, g.title, ...(g.aliases || [])].some((v) => String(v || "").toLowerCase() === lower));
    if (exactBrand) return { type: "brand", group: exactBrand };

    if (lower.length >= 2) {
      const groups = RESTORE_GROUPS.filter((g) => restoreHay(g).includes(lower));
      if (groups.length === 1) return { type: "brand", group: groups[0] };
      if (groups.length > 1) return { type: "brands", groups };
    }

    const appHit = APPS.find((x) => x.name.toLowerCase() === lower) || APPS.find((x) => x.name.toLowerCase().includes(lower));
    if (appHit) return { type: "app", app: appHit };

    if (lower.length >= 3) {
      const maskHit = Array.from(RESTORE_BY_ID.values()).find((a) => a.masked && a.storeName && a.storeName.toLowerCase().includes(lower));
      if (maskHit) return { type: "app", app: maskHit };
    }
    return { type: "none" };
  }

  function restoreQuery(raw) {
    const value = String(raw || "").trim();
    if (!value) {
      const input = $("#restoreInput");
      if (input) input.focus();
      return { type: "none" };
    }
    const r = restoreResolve(value);
    if (r.type === "app") {
      if (r.app.masked || r.app.delisted) openModal(r.app.id);
      else startDownload(r.app.id);
      return r;
    }
    if (r.type === "brand") { openBrandModal(r.group.brand); return r; }
    if (r.type === "brands") { openBrandPicker(r.groups, value); return r; }
    if (r.type === "unknown-id") { toast(t("toast.idNotFound", { id: r.id }), "warning"); return r; }
    toast(t("toast.notFound"), "warning");
    return r;
  }

  let restoreModalRaf = 0;
  let restoreLastFocus = null;

  function showRestoreModal(html) {
    const modal = $("#restoreModal");
    const body = $("#restoreBody");
    if (!modal || !body) return;
    if (modal.hidden) {
      restoreLastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      modal.hidden = false;
      document.body.classList.add("modal-open");
    }
    body.innerHTML = html;
    hydrateIcons(body);
    const card = modal.querySelector(".modal-card");
    if (card) card.scrollTop = 0;
    cancelAnimationFrame(restoreModalRaf);
    restoreModalRaf = requestAnimationFrame(() => { if (card) card.focus({ preventScroll: true }); });
  }

  function closeRestoreModal() {
    const modal = $("#restoreModal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    restoreModalCtx = null;
    const appModal = $("#modal");
    if (!appModal || appModal.hidden) syncBodyModalClass();
    if (restoreLastFocus && document.contains(restoreLastFocus)) {
      try { restoreLastFocus.focus({ preventScroll: true }); } catch { }
    }
    restoreLastFocus = null;
  }

  function openBrandModal(brand) {
    const g = RESTORE_GROUPS.find((x) => x.brand === brand);
    if (!g) return;
    restoreModalCtx = { type: "brand", brand };
    const items = brandItems(g);
    const owned = items.filter((a) => a.owned).length;
    const bundle = g.bundle ? ` · <span class="mono">${esc(g.bundle)}</span>` : "";
    const html = `
      <div class="r-head">
        ${brandIconHTML(g, "lg")}
        <div class="r-head-copy">
          <h2 class="r-title" id="restoreModalTitle">${esc(g.title)}</h2>
          <div class="r-sub">${esc(t("restore.brandSub", { cards: items.length, owned }))}${bundle}</div>
        </div>
      </div>
      <div class="r-note">${esc(t("restore.brandNote"))}</div>
      <div class="r-label"><span>${esc(t("restore.brandListTitle"))}</span><span>${items.length}</span></div>
      <div class="r-list">${items.map(maskRowHTML).join("")}</div>
      ${g.desc ? `<p class="r-desc">${esc(g.desc)}</p>` : ""}
    `;
    showRestoreModal(html);
  }

  function openBrandPicker(groups, query) {
    restoreModalCtx = { type: "picker", groups, query };
    const html = `
      <div class="r-head">
        <div class="r-head-copy">
          <h2 class="r-title" id="restoreModalTitle">${esc(t("restore.brandsTitle"))}</h2>
          <div class="r-sub">${esc(t("restore.brandsFound", { q: query || "", n: groups.length }))}</div>
        </div>
      </div>
      <div class="r-note">${esc(t("restore.brandsDesc"))}</div>
      <div class="r-list">${groups.map(brandRowHTML).join("")}</div>
    `;
    showRestoreModal(html);
  }

  function brandsListHTML(query) {
    const q = String(query || "").trim().toLowerCase();
    const list = q ? RESTORE_GROUPS.filter((g) => restoreHay(g).includes(q)) : RESTORE_GROUPS;
    if (!list.length) return `<div class="r-empty">${esc(t("restore.allEmpty"))}</div>`;
    const banks = list.filter((g) => g.bank);
    const services = list.filter((g) => !g.bank);
    let out = "";
    if (banks.length) {
      out += `<div class="r-section">${esc(t("restore.groupBanks", { n: banks.length }))}</div><div class="r-list">${banks.map(brandRowHTML).join("")}</div>`;
    }
    if (services.length) {
      out += `<div class="r-section">${esc(t("restore.groupServices", { n: services.length }))}</div><div class="r-list">${services.map(brandRowHTML).join("")}</div>`;
    }
    return out;
  }

  function renderAllBrands(query) {
    const list = $("#allBrandsList");
    const meta = $("#allBrandsMeta");
    const q = String(query || "").trim();
    if (list) list.innerHTML = brandsListHTML(q);
    if (meta) meta.textContent = q
      ? t("restore.allFound", { n: restoreMatchCount(q), total: RESTORE_GROUPS.length })
      : t("restore.allDesc", { brands: RESTORE_STATS.brands, masks: RESTORE_STATS.masks });
  }

  function openAllBrands() {
    restoreModalCtx = { type: "all" };
    const ph = escAttr(t("restore.allSearchPh"));
    const html = `
      <div class="r-head">
        <div class="r-head-copy">
          <h2 class="r-title" id="restoreModalTitle">${esc(t("restore.allTitle"))}</h2>
          <div class="r-sub" id="allBrandsMeta">${esc(t("restore.allDesc", { brands: RESTORE_STATS.brands, masks: RESTORE_STATS.masks }))}</div>
        </div>
      </div>
      <label class="search r-search">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
        <input id="brandsSearch" type="search" autocomplete="off" placeholder="${ph}" aria-label="${ph}">
      </label>
      <div id="allBrandsList" class="r-brands">${brandsListHTML("")}</div>
    `;
    showRestoreModal(html);
    const input = $("#brandsSearch");
    if (input) {
      input.addEventListener("input", () => renderAllBrands(input.value));
      requestAnimationFrame(() => { try { input.focus({ preventScroll: true }); } catch { } });
    }
  }

  function updateRestoreStatic() {
    const badge = $("#restoreBadge");
    if (badge) badge.textContent = t("restore.badge", { brands: RESTORE_STATS.brands, masks: RESTORE_STATS.masks });
    const count = $("#restoreAllCount");
    if (count) count.textContent = String(RESTORE_STATS.brands);
  }




  const MASKED_PAGE = 12;
  const MASKED_COMM_BRANDS = ["ВКонтакте", "ВК Мессенджер", "ВК Знакомства", "Ozon Chat", "Макс", "Привет Мир"];
  const STORE_COMM_GENRES = ["Соцсети"];
  const STORE_BANK_GENRES = ["Финансы"];
  const MASKED_ALL_WORDS = new Set(["все", "все подряд", "all", "*"]);
  const MASKED_COMM_WORDS = new Set(["общение", "общения", "мессенджеры", "соцсети", "чаты", "communication", "social", "messengers"]);
  const MASKED_BANK_WORDS = new Set(["банки", "банк", "финансы", "banks", "bank", "finance"]);
  const STORE_APP_ALIASES = {
    "Telegram": ["телеграм", "телеграмм", "тг", "tg"],
    "WhatsApp": ["ватсап", "вацап", "вотсап"],
    "YouTube": ["ютуб"],
    "Instagram": ["инстаграм", "инста", "insta"],
    "Viber": ["вайбер"],
    "Facebook": ["фейсбук", "фб"],
    "ChatGPT": ["чатгпт", "чат gpt"],
    "Google Gemini": ["джемини", "гемини", "gemini"],
    "Google Drive": ["гугл диск", "гугл драйв"],
    "Google Карты": ["гугл карты", "гугл мапс"],
    "Ozon Банк": ["озон", "озон банк", "ozon bank"],
    "Госуслуги": ["гос услуги", "gosuslugi"],
    "Налоги ФЛ": ["налоги", "налог"],
    "Яндекс": ["yandex"],
    "Wildberries": ["вайлдберриз", "вб"],
    "AliExpress": ["алиэкспресс"],
    "TikTok": ["тикток"],
    "Discord": ["дискорд"],
    "DeepSeek": ["дипсик"],
    "Claude": ["клод"],
    "Spotify": ["спотифай"],
    "Pinterest": ["пинтерест"],
    "LinkedIn": ["линкедин"],
    "HeadHunter": ["хедхантер", "хэдхантер"]
  };

  const MASKED_ICONS = {
    mask: strokeSvg('<path d="M3.5 8.3c2.8-1.5 5.7-2.3 8.5-2.3s5.7.8 8.5 2.3c.4 3.7-.7 6.5-3.1 8.3-1.2.9-2.5.9-3.7.1L12 15.3l-1.7 1.4c-1.2.8-2.5.8-3.7-.1-2.4-1.8-3.5-4.6-3.1-8.3z"/><path d="M7.1 11.1c.8-.5 1.8-.5 2.6 0"/><path d="M14.3 11.1c.8-.5 1.8-.5 2.6 0"/>', 1.7),
    cloud: strokeSvg('<path d="M7.2 18.5h9.6a4.1 4.1 0 0 0 .8-8.1A6 6 0 0 0 5.9 11.2a3.7 3.7 0 0 0 1.3 7.3z"/><path d="M12 10.3v6"/><path d="m9.4 13.9 2.6 2.6 2.6-2.6"/>', 1.8),
    store: strokeSvg('<path d="M4.4 9.6 5.8 5h12.4l1.4 4.6"/><path d="M4.4 9.6a2.55 2.55 0 0 0 5.1 0a2.55 2.55 0 0 0 5 0a2.55 2.55 0 0 0 5.1 0"/><path d="M5.6 12.5v5.9a1.1 1.1 0 0 0 1.1 1.1h10.6a1.1 1.1 0 0 0 1.1-1.1v-5.9"/><path d="M9.8 19.5v-3.9h4.4v3.9"/>', 1.75),
    chat: strokeSvg('<path d="M4.5 6.8a2.3 2.3 0 0 1 2.3-2.3h10.4a2.3 2.3 0 0 1 2.3 2.3v6.2a2.3 2.3 0 0 1-2.3 2.3h-6.3l-4.2 3.3v-3.3h-.2a2.3 2.3 0 0 1-2.3-2.3z"/><circle cx="8.7" cy="9.9" r=".8" fill="currentColor" stroke="none"/><circle cx="12" cy="9.9" r=".8" fill="currentColor" stroke="none"/><circle cx="15.3" cy="9.9" r=".8" fill="currentColor" stroke="none"/>', 1.75),
    bank: strokeSvg('<path d="M3.5 9.4 12 4l8.5 5.4"/><path d="M5.3 9.8h13.4"/><path d="M6.6 10v6.2"/><path d="M10 10v6.2"/><path d="M14 10v6.2"/><path d="M17.4 10v6.2"/><path d="M4.5 19.5h15"/>', 1.75),
    layers: strokeSvg('<path d="m12 4 8 4.4-8 4.4-8-4.4z"/><path d="m4.6 12.2 7.4 4.1 7.4-4.1"/><path d="m4.6 16 7.4 4 7.4-4"/>', 1.75),
    user: strokeSvg('<circle cx="12" cy="8" r="3.4"/><path d="M5.5 19.4a6.7 6.7 0 0 1 13 0"/>', 1.8),
    eyeOff: strokeSvg('<path d="M3.5 12s3.2-6.2 8.5-6.2S20.5 12 20.5 12s-3.2 6.2-8.5 6.2S3.5 12 3.5 12z"/><circle cx="12" cy="12" r="2.6"/><path d="m4.5 4.5 15 15"/>', 1.75),
    restart: strokeSvg('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.8v4.4h-4.4"/>', 1.8),
    arrow: strokeSvg('<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>', 1.9),
    chevronDown: strokeSvg('<path d="m6 9.5 6 6 6-6"/>', 2)
  };
  const MASKED_STEP_KEYS = ["masked.stepMode", "masked.stepCatalog", "masked.stepAnalysis", "masked.stepResult"];
  let maskPickTimer = 0;

  function normMasked(value) {
    return String(value == null ? "" : value)
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/\s+/g, " ")
      .trim();
  }

  function cleanMaskedQuery(raw) {
    return String(raw == null ? "" : raw)
      .trim()
      .replace(/^[«»"'`]+|[«»"'`]+$/g, "")
      .trim();
  }

  function countWord(n, unit) {
    const forms = [t(`masked.${unit}One`), t(`masked.${unit}Few`), t(`masked.${unit}Many`)];
    let idx = 2;
    if (state.lang === "ru") {
      const n10 = n % 10;
      const n100 = n % 100;
      if (n10 === 1 && n100 !== 11) idx = 0;
      else if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) idx = 1;
    } else {
      idx = n === 1 ? 0 : 2;
    }
    return forms[idx].replace(/\{n\}/g, fmtNum(n));
  }

  function restoreGroupHay(g) {
    const extra = g.bank ? " банк банки финансы bank banks finance" : "";
    return normMasked([
      g.brand, g.title, ...(g.aliases || []), g.genre, genreLabel(g.genre), extra,
      ...((g.masks || []).map((m) => m.store)), g.bundle || ""
    ].join(" "));
  }

  function storeAppHay(a) {
    const aliases = (STORE_APP_ALIASES[a.name] || []).slice();
    if (a.name.includes("Яндекс")) aliases.push("yandex");
    if (a.name.includes("Ozon")) aliases.push("ozon");
    if (a.name.includes("Google")) aliases.push("google", "гугл");
    return normMasked([a.name, a.dev, a.genre, GENRE_EN[a.genre] || "", ...aliases, String(a.id)].join(" "));
  }

  function maskedScopeFromQuery(raw) {
    const value = cleanMaskedQuery(raw);
    const n = normMasked(value);
    if (!n) return null;
    if (MASKED_ALL_WORDS.has(n)) return { kind: "all", query: "" };
    if (MASKED_COMM_WORDS.has(n)) return { kind: "communication", query: "" };
    if (MASKED_BANK_WORDS.has(n)) return { kind: "banks", query: "" };
    return { kind: "query", query: value };
  }

  function maskedScopeLabel(scope) {
    if (!scope) return "«»";
    if (scope.kind === "all") return `«${t("masked.scopeAll")}»`;
    if (scope.kind === "communication") return `«${t("masked.scopeComm")}»`;
    if (scope.kind === "banks") return `«${t("masked.scopeBanks")}»`;
    return `«${scope.query}»`;
  }

  function maskedScopeCount(mode, kind) {
    if (mode === "restore") {
      if (kind === "communication") return RESTORE_GROUPS.filter((g) => MASKED_COMM_BRANDS.includes(g.brand)).length;
      if (kind === "banks") return RESTORE_GROUPS.filter((g) => g.bank).length;
      return RESTORE_GROUPS.length;
    }
    if (kind === "communication") return APPS.filter((a) => STORE_COMM_GENRES.includes(a.genre)).length;
    if (kind === "banks") return APPS.filter((a) => STORE_BANK_GENRES.includes(a.genre)).length;
    return APPS.length;
  }

  function restoreGroupStrong(g, q) {
    const fields = [g.brand, g.title, ...(g.aliases || []), ...((g.masks || []).map((m) => m.store)), g.bundle || ""];
    return fields.some((field) => {
      const value = normMasked(field);
      if (!value) return false;
      if (value === q || value.startsWith(q)) return true;
      return value.split(/[^a-zа-я0-9]+/).some((tok) => tok && tok.startsWith(q));
    });
  }

  const MASKED_QUERY_SYNONYMS = {
    "vk": ["vk", "вк"],
    "вк": ["вк", "vk"],
    "t-bank": ["t-bank", "т-банк", "tbank", "тбанк"],
    "т-банк": ["т-банк", "t-bank", "тбанк", "tbank"],
    "tbank": ["tbank", "тбанк", "t-bank", "т-банк"],
    "тбанк": ["тбанк", "tbank", "т-банк", "t-bank"],
    "sbol": ["sbol", "сбол"],
    "сбол": ["сбол", "sbol"]
  };

  function restoreGroupsForQuery(raw) {
    const q = normMasked(raw);
    if (!q) return [];
    const variants = Array.from(new Set([q, ...(MASKED_QUERY_SYNONYMS[q] || [])]));
    const loose = RESTORE_GROUPS.filter((g) => {
      const hay = restoreGroupHay(g);
      return variants.some((v) => hay.includes(v));
    });
    if (!loose.length) return [];
    const strong = loose.filter((g) => variants.some((v) => restoreGroupStrong(g, v)));
    return strong.length ? strong : loose;
  }

  function computeMaskedResults(mode, scope) {
    if (!scope || !scope.kind) return [];
    if (mode === "restore") {
      let groups;
      if (scope.kind === "all") groups = RESTORE_GROUPS;
      else if (scope.kind === "communication") groups = RESTORE_GROUPS.filter((g) => MASKED_COMM_BRANDS.includes(g.brand));
      else if (scope.kind === "banks") groups = RESTORE_GROUPS.filter((g) => !!g.bank);
      else groups = restoreGroupsForQuery(scope.query);
      const out = [];
      groups.forEach((g) => {
        if (g.original && g.original.id) {
          const original = RESTORE_BY_ID.get(Number(g.original.id));
          if (original && original.owned) out.push(original);
        }
        (g.masks || []).forEach((m) => {
          const app = RESTORE_BY_ID.get(Number(m.id));
          if (app && app.owned) out.push(app);
        });
      });
      return out;
    }
    const q = scope.kind === "query" ? normMasked(scope.query) : "";
    return APPS.filter((a) => {
      if (scope.kind === "all") return true;
      if (scope.kind === "communication") return STORE_COMM_GENRES.includes(a.genre);
      if (scope.kind === "banks") return STORE_BANK_GENRES.includes(a.genre);
      return !!q && storeAppHay(a).includes(q);
    }).sort((a, b) => (b.votes || 0) - (a.votes || 0));
  }

  function maskedStageText(mode, progress, scope) {
    if (progress >= 100) return t("masked.stageDone");
    const keys = mode === "restore"
      ? ["masked.stageRestore1", "masked.stageRestore2", "masked.stageRestore3"]
      : ["masked.stageStore1", "masked.stageStore2", "masked.stageStore3"];
    const key = keys[progress < 34 ? 0 : progress < 70 ? 1 : 2];
    return t(key, { scope: maskedScopeLabel(scope) });
  }

  function renderMaskedStepper() {
    const wrap = $("#maskSteps");
    if (!wrap) return;
    const cur = state.masked.step;
    wrap.setAttribute("aria-label", t("masked.stepsAria"));
    wrap.innerHTML = MASKED_STEP_KEYS.map((key, i) => {
      const n = i + 1;
      const cls = n < cur ? " is-done" : n === cur ? " is-active" : "";
      return `<li class="mstep${cls}"${n === cur ? ' aria-current="step"' : ""}>
        <span class="mstep-dot" aria-hidden="true">${n < cur ? ICON.check : n}</span>
        <span class="mstep-label">${esc(t(key))}</span>
      </li>`;
    }).join("");
  }

  function maskedModeHTML() {
    return `<div class="mask-step mask-step--mode" data-step="1" tabindex="-1">
      <div class="mask-step-intro">
        <h2 id="maskStepTitle">${esc(t("masked.q1Title"))}</h2>
        <p>${esc(t("masked.q1Sub"))}</p>
      </div>
      <div class="mode-grid" role="group" aria-labelledby="maskStepTitle">
        <button class="mode-card" type="button" data-mask-mode="restore">
          <span class="mode-ico">${MASKED_ICONS.cloud}</span>
          <span class="mode-kicker">${esc(t("masked.modeRestoreKicker"))}</span>
          <span class="mode-title">${esc(t("masked.modeRestoreTitle"))}</span>
          <span class="mode-desc">${esc(t("masked.modeRestoreDesc"))}</span>
          <span class="mode-points">
            <span>${ICON.check}${esc(t("masked.modeRestorePoint1"))}</span>
            <span>${ICON.check}${esc(t("masked.modeRestorePoint2"))}</span>
          </span>
          <span class="mode-go">${esc(t("masked.modeRestoreGo"))}${MASKED_ICONS.arrow}</span>
        </button>
        <button class="mode-card mode-card--store" type="button" data-mask-mode="store">
          <span class="mode-ico">${MASKED_ICONS.store}</span>
          <span class="mode-kicker">${esc(t("masked.modeStoreKicker"))}</span>
          <span class="mode-title">${esc(t("masked.modeStoreTitle"))}</span>
          <span class="mode-desc">${esc(t("masked.modeStoreDesc"))}</span>
          <span class="mode-points">
            <span>${ICON.check}${esc(t("masked.modeStorePoint1"))}</span>
            <span>${ICON.check}${esc(t("masked.modeStorePoint2"))}</span>
          </span>
          <span class="mode-go">${esc(t("masked.modeStoreGo"))}${MASKED_ICONS.arrow}</span>
        </button>
      </div>
      <p class="mask-account-note">${MASKED_ICONS.user}<span>${esc(t("masked.accountNote"))}</span></p>
    </div>`;
  }

  function maskedScopeHTML() {
    const m = state.masked;
    const mode = m.mode || "restore";
    const isRestore = mode === "restore";
    const unit = isRestore ? "brand" : "app";
    const selected = m.scope && m.scope.kind !== "query" ? m.scope.kind : "";
    const count = (kind) => countWord(maskedScopeCount(mode, kind), unit);
    const cards = [
      { kind: "communication", ico: MASKED_ICONS.chat, title: t("masked.scopeComm"), sub: t("masked.scopeCommSub") },
      { kind: "banks", ico: MASKED_ICONS.bank, title: t("masked.scopeBanks"), sub: t("masked.scopeBanksSub") },
      { kind: "all", ico: MASKED_ICONS.layers, title: t("masked.scopeAll"), sub: t(isRestore ? "masked.scopeAllSubRestore" : "masked.scopeAllSubStore") }
    ].map((c) => `<button class="scope-card${selected === c.kind ? " is-selected" : ""}" type="button" data-mask-scope="${c.kind}">
        <span class="scope-ico">${c.ico}</span>
        <span class="scope-copy"><b>${esc(c.title)}</b><span>${esc(c.sub)}</span></span>
        <span class="scope-count">${esc(count(c.kind))}</span>
      </button>`).join("");
    const queries = isRestore
      ? [["ВК", t("masked.chipVk")], ["Т-Банк", t("masked.chipTbank")], ["СБОЛ", t("masked.chipSbol")], ["all", t("masked.scopeAll")]]
      : [["Telegram", "Telegram"], ["Яндекс", t("masked.chipYandex")], ["Ozon", "Ozon"], ["all", t("masked.scopeAll")]];
    const chips = queries.map(([q, label]) =>
      `<button class="mask-chip" type="button" data-mask-query="${escAttr(q)}" data-mask-input="${escAttr(label)}">${esc(label)}</button>`
    ).join("");
    return `<div class="mask-step mask-step--scope" data-step="2" tabindex="-1">
      <div class="mask-step-bar">
        <button class="btn btn-ghost btn-sm mask-back" type="button" data-mask-back>${ICON.chevronLeft}<span>${esc(t("masked.back"))}</span></button>
        <span class="mask-mode-pill">${isRestore ? MASKED_ICONS.cloud : MASKED_ICONS.store}<span>${esc(t(isRestore ? "masked.modeRestoreShort" : "masked.modeStoreShort"))}</span></span>
      </div>
      <div class="mask-step-intro">
        <h2 id="maskStepTitle">${esc(t(isRestore ? "masked.q2RestoreTitle" : "masked.q2StoreTitle"))}</h2>
        <p>${esc(t(isRestore ? "masked.q2RestoreSub" : "masked.q2StoreSub"))}</p>
      </div>
      <div class="scope-grid" role="group" aria-labelledby="maskStepTitle">${cards}</div>
      <div class="mask-or"><span>${esc(t("masked.orType"))}</span></div>
      <form class="mask-query-form" id="maskQueryForm" autocomplete="off" role="search">
        <label class="search mask-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
          <input id="maskQuery" type="search" autocomplete="off" placeholder="${escAttr(t(isRestore ? "masked.queryPhRestore" : "masked.queryPhStore"))}" aria-label="${escAttr(t("masked.queryAria"))}">
        </label>
        <button class="btn btn-primary" type="submit"><span>${esc(t("masked.analyze"))}</span>${MASKED_ICONS.arrow}</button>
      </form>
      <div class="mask-quick">
        <span class="quick-label">${esc(t("masked.examples"))}</span>${chips}
      </div>
      <p class="mask-hint">${esc(t(isRestore ? "masked.hintRestore" : "masked.hintStore"))}</p>
    </div>`;
  }

  function maskedAnalysisHTML() {
    const m = state.masked;
    const isRestore = m.mode === "restore";
    const checkKeys = isRestore
      ? ["masked.checkRestore1", "masked.checkRestore2", "masked.checkRestore3"]
      : ["masked.checkStore1", "masked.checkStore2", "masked.checkStore3"];
    return `<div class="mask-step mask-step--analysis" data-step="3" tabindex="-1">
      <div class="mask-step-bar">
        <button class="btn btn-ghost btn-sm mask-back" type="button" data-mask-cancel>${ICON.chevronLeft}<span>${esc(t("masked.cancel"))}</span></button>
        <span class="mask-mode-pill">${isRestore ? MASKED_ICONS.cloud : MASKED_ICONS.store}<span>${esc(t(isRestore ? "masked.modeRestoreShort" : "masked.modeStoreShort"))}</span></span>
      </div>
      <div class="ana-wrap">
        <div class="ana-visual" aria-hidden="true">
          <span class="ana-ring"></span><span class="ana-ring ana-ring--b"></span><span class="ana-ring ana-ring--c"></span>
          <span class="ana-core">${isRestore ? MASKED_ICONS.mask : MASKED_ICONS.store}</span>
        </div>
        <div class="ana-pct"><span id="maskPct">0</span><span class="ana-pct-sign">%</span></div>
        <h2 class="ana-title" id="maskStepTitle">${esc(t(isRestore ? "masked.anaRestoreTitle" : "masked.anaStoreTitle"))}</h2>
        <p class="ana-sub" id="maskAnaSub" role="status" aria-live="polite">${esc(maskedStageText(m.mode, m.progress, m.scope))}</p>
        <div class="ana-bar" id="maskBar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="${escAttr(t("masked.anaProgressAria"))}"><span class="ana-fill" id="maskFill"></span></div>
        <div class="ana-foot"><span class="ana-query" id="maskAnaScope">${esc(t("masked.anaScope", { scope: maskedScopeLabel(m.scope) }))}</span><span class="ana-count" id="maskAnaCount"></span></div>
        <div class="ana-checks" id="maskAnaChecks">${checkKeys.map((k, i) =>
          `<div class="ana-check" data-ana-check="${i}"><span class="ana-check-ico" data-n="${i + 1}"></span><span>${esc(t(k))}</span></div>`
        ).join("")}</div>
      </div>
    </div>`;
  }

  function paintMaskedAnalysis() {
    const m = state.masked;
    const pctEl = $("#maskPct");
    if (!pctEl) return;
    const p = Math.max(0, Math.min(100, Number(m.progress) || 0));
    const pctText = String(p >= 100 ? 100 : Math.floor(p));
    if (pctEl.textContent !== pctText) pctEl.textContent = pctText;
    const fill = $("#maskFill");
    if (fill) fill.style.width = `${p.toFixed(2)}%`;
    const bar = $("#maskBar");
    if (bar) bar.setAttribute("aria-valuenow", String(p >= 100 ? 100 : Math.floor(p)));
    const sub = $("#maskAnaSub");
    if (sub) sub.textContent = maskedStageText(m.mode, p, m.scope);
    const done = p >= 100 ? 3 : p >= 70 ? 2 : p >= 34 ? 1 : 0;
    const count = $("#maskAnaCount");
    if (count) count.textContent = t("masked.anaProgress", { done: Math.min(3, done + 1), total: 3 });
    $$("#maskAnaChecks .ana-check").forEach((el, i) => {
      const isDone = i < done;
      const isActive = !isDone && i === done && p < 100;
      el.classList.toggle("is-done", isDone);
      el.classList.toggle("is-active", isActive);
      const ico = el.querySelector(".ana-check-ico");
      if (!ico) return;
      const iconState = isDone ? "done" : isActive ? "active" : "pending";
      if (ico.dataset.state === iconState) return;
      ico.dataset.state = iconState;
      ico.innerHTML = isDone ? ICON.check : isActive ? ICON.loader : "";
    });
  }

  function maskedResultCardHTML(app, index, mode) {
    if (mode === "restore") {
      const isMask = !!app.masked;
      const aria = isMask
        ? t("masked.cardAria", { name: app.name, store: app.storeName })
        : t("masked.restoreAria", { name: app.name });
      return `<article class="app-card app-card--masked" style="--i:${index}" data-app-id="${app.id}" tabindex="0" aria-label="${escAttr(aria)}">
        <span class="res-icon-wrap">${iconHTML(app)}<span class="res-check" aria-hidden="true">${ICON.check}</span></span>
        <div class="app-info">
          <h3 class="app-name">${esc(app.name)}</h3>
          <div class="app-dev">${esc(isMask ? t("masked.cardMask", { store: app.storeName }) : t("masked.cardOriginal"))}</div>
          <div class="app-meta"><span class="star">${ICON.star}${fmtRating(app.rating)}</span><i></i><span>${esc(sizeLabel(app.size))}</span><i></i><span>v${esc(shortVer(app.ver))}</span></div>
          <div class="app-status">${ownPillHTML(app.owned)}</div>
        </div>
        ${cardActionHTML(app)}
      </article>`;
    }
    return `<article class="app-card app-card--store" style="--i:${index}" data-app-id="${app.id}" tabindex="0" aria-label="${escAttr(app.name)}">
      ${iconHTML(app)}
      <div class="app-info">
        <h3 class="app-name">${esc(app.name)}</h3>
        <div class="app-dev">${esc(app.dev)}</div>
        <div class="app-meta"><span class="star">${ICON.star}${fmtRating(app.rating)}</span><i></i><span>${esc(sizeLabel(app.size))}</span><i></i><span>v${esc(shortVer(app.ver))}</span></div>
        <div class="app-status">${ownPillHTML(app.owned)}</div>
      </div>
      ${cardActionHTML(app)}
    </article>`;
  }

  function maskedResultsHTML() {
    const m = state.masked;
    const mode = m.mode || "restore";
    const isRestore = mode === "restore";
    const ids = m.resultIds.filter((id) => appById(id));
    const total = ids.length;
    const scopeLabel = maskedScopeLabel(m.scope);
    const top = `<div class="mask-res-top">
      <button class="btn btn-ghost btn-sm mask-back" type="button" data-mask-back>${ICON.chevronLeft}<span>${esc(t("masked.resBack"))}</span></button>
      <button class="btn btn-ghost btn-sm mask-restart" type="button" data-mask-restart>${MASKED_ICONS.restart}<span>${esc(t("masked.restart"))}</span></button>
    </div>`;
    if (!total) {
      const other = isRestore ? "store" : "restore";
      return `<div class="mask-step mask-step--results" data-step="4" tabindex="-1">
        ${top}
        <div class="mask-empty" id="maskEmpty">
          <span class="mask-empty-ico">${MASKED_ICONS.eyeOff}</span>
          <div class="eyebrow">${esc(t(isRestore ? "masked.resRestoreEyebrow" : "masked.resStoreEyebrow"))}</div>
          <h2 id="maskStepTitle">${esc(t(isRestore ? "masked.emptyRestoreTitle" : "masked.emptyStoreTitle"))}</h2>
          <p>${esc(t(isRestore ? "masked.emptyRestoreSub" : "masked.emptyStoreSub", { scope: scopeLabel }))}</p>
          <div class="mask-empty-actions">
            <button class="btn btn-ghost btn-sm" type="button" data-mask-back>${esc(t("masked.emptyBack"))}</button>
            <button class="btn btn-soft btn-sm" type="button" data-mask-switch-mode="${other}">${isRestore ? MASKED_ICONS.store : MASKED_ICONS.mask}<span>${esc(t(isRestore ? "masked.emptyRestoreSwitch" : "masked.emptyStoreSwitch"))}</span></button>
          </div>
        </div>
      </div>`;
    }
    const shownCount = Math.min(total, m.shown > 0 ? m.shown : MASKED_PAGE);
    const cards = ids.slice(0, shownCount).map((id, i) => {
      const app = appById(id);
      return app ? maskedResultCardHTML(app, i, mode) : "";
    }).join("");
    const left = total - shownCount;
    return `<div class="mask-step mask-step--results" data-step="4" tabindex="-1">
      ${top}
      <div class="mask-res-head">
        <div class="mask-res-copy">
          <div class="eyebrow"><span class="pulse-dot"></span><span>${esc(t(isRestore ? "masked.resRestoreEyebrow" : "masked.resStoreEyebrow"))}</span></div>
          <h2 id="maskStepTitle">${esc(t(isRestore ? "masked.resRestoreTitle" : "masked.resStoreTitle"))}</h2>
          <p class="mask-res-sub">${esc(t(isRestore ? "masked.resRestoreSub" : "masked.resStoreSub", { scope: scopeLabel }))}</p>
        </div>
        <div class="mask-res-pills">
          <span class="pill pill-teal mask-res-pill"><i></i>${esc(t(isRestore ? "masked.resRestorePill" : "masked.resStorePill"))}</span>
          <span class="pill mask-res-count">${esc(t("masked.resCount", { n: fmtNum(total) }))}</span>
        </div>
      </div>
      <div class="app-grid mask-res-grid" id="maskResGrid">${cards}</div>
      <div class="mask-more" id="maskMore"${left > 0 ? "" : " hidden"}>
        <button class="btn btn-ghost" id="maskMoreBtn" type="button" data-mask-more>${MASKED_ICONS.chevronDown}<span>${esc(t("masked.more", { n: Math.min(MASKED_PAGE, Math.max(0, left)) }))}</span></button>
        <span class="mask-more-meta" id="maskShownMeta">${esc(t("masked.shown", { shown: shownCount, total }))}</span>
      </div>
    </div>`;
  }

  function renderMasked(focusStep = false) {
    const body = $("#maskBody");
    if (!body) return;
    const m = state.masked;
    renderMaskedStepper();
    if (m.step === 1) body.innerHTML = maskedModeHTML();
    else if (m.step === 2) body.innerHTML = maskedScopeHTML();
    else if (m.step === 3) body.innerHTML = maskedAnalysisHTML();
    else body.innerHTML = maskedResultsHTML();
    hydrateIcons(body);
    if (m.step === 2) {
      const input = $("#maskQuery");
      if (input) input.value = m.scope && m.scope.kind === "query" ? m.scope.query : (m.input || "");
    }
    if (m.step === 3) paintMaskedAnalysis();
    if (focusStep && state.view === "masked") {
      const stepEl = body.querySelector(".mask-step");
      if (stepEl) requestAnimationFrame(() => { try { stepEl.focus({ preventScroll: true }); } catch { } });
    }
  }

  function updateMaskedMore() {
    const m = state.masked;
    const more = $("#maskMore");
    if (!more) return;
    const total = m.resultIds.length;
    const left = total - m.shown;
    const meta = $("#maskShownMeta");
    if (meta) meta.textContent = t("masked.shown", { shown: Math.min(m.shown, total), total });
    more.hidden = left <= 0;
    const btn = $("#maskMoreBtn");
    if (btn) btn.innerHTML = `${MASKED_ICONS.chevronDown}<span>${esc(t("masked.more", { n: Math.min(MASKED_PAGE, Math.max(0, left)) }))}</span>`;
  }

  function showMoreMasked() {
    const m = state.masked;
    const grid = $("#maskResGrid");
    if (!grid || m.step !== 4) return;
    const total = m.resultIds.length;
    const start = m.shown;
    const end = Math.min(total, start + MASKED_PAGE);
    if (end <= start) return;
    const html = m.resultIds.slice(start, end).map((id, i) => {
      const app = appById(id);
      return app ? maskedResultCardHTML(app, i, m.mode) : "";
    }).join("");
    grid.insertAdjacentHTML("beforeend", html);
    hydrateIcons(grid);
    m.shown = end;
    syncAppActions();
    updateMaskedMore();
    const firstNew = grid.children[start];
    if (firstNew && firstNew.scrollIntoView) {
      firstNew.scrollIntoView({ block: "nearest", behavior: prefersReduced() ? "auto" : "smooth" });
    }
  }

  function stopMaskedRun() {
    const m = state.masked;
    m.run += 1;
    if (m.raf) cancelAnimationFrame(m.raf);
    if (m.finishTimer) window.clearTimeout(m.finishTimer);
    m.raf = 0;
    m.finishTimer = 0;
    m.analyzing = false;
  }

  function runMaskedProgress() {
    const m = state.masked;
    const run = m.run;
    const dur = prefersReduced() ? 650 : 2300;
    const start = performance.now();
    const step = (now) => {
      if (m.run !== run) return;
      const p = Math.min(1, Math.max(0, (now - start) / dur));
      const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      m.progress = eased * 100;
      paintMaskedAnalysis();
      if (p < 1) {
        m.raf = requestAnimationFrame(step);
        return;
      }
      m.progress = 100;
      m.raf = 0;
      paintMaskedAnalysis();
      m.finishTimer = window.setTimeout(() => {
        if (m.run !== run) return;
        m.finishTimer = 0;
        m.analyzing = false;
        m.step = 4;
        m.shown = Math.min(m.resultIds.length, MASKED_PAGE);
        renderMasked(true);
      }, prefersReduced() ? 30 : 320);
    };
    m.raf = requestAnimationFrame(step);
  }

  function startMaskedAnalysis(scope) {
    if (state.restartLocked) return;
    const m = state.masked;
    if (!scope || !scope.kind) return;
    if (!m.mode) m.mode = "restore";
    stopMaskedRun();
    m.scope = scope.kind === "query"
      ? { kind: "query", query: cleanMaskedQuery(scope.query) }
      : { kind: scope.kind, query: "" };
    if (m.scope.kind === "query") m.input = m.scope.query;
    else if (m.scope.kind) m.input = "";
    m.step = 3;
    m.analyzing = true;
    m.progress = 0;
    m.shown = 0;
    m.resultIds = computeMaskedResults(m.mode, m.scope).map((a) => a.id);
    const run = m.run;
    renderMasked(true);
    if (m.run === run && m.analyzing) runMaskedProgress();
  }

  function chooseMaskedMode(mode) {
    const m = state.masked;
    if (m.step !== 1 || !["restore", "store"].includes(mode)) return;
    if (maskPickTimer) {
      window.clearTimeout(maskPickTimer);
      maskPickTimer = 0;
    }
    const cards = $$("#maskBody .mode-card");
    cards.forEach((b) => {
      const picked = b.dataset.maskMode === mode;
      b.classList.toggle("is-picked", picked);
      b.classList.toggle("is-dimmed", !picked);
      b.disabled = true;
    });
    const go = () => {
      maskPickTimer = 0;
      if (m.step !== 1 || m.mode) return;
      m.mode = mode;
      m.step = 2;
      m.scope = null;
      m.input = "";
      m.resultIds = [];
      m.shown = 0;
      m.progress = 0;
      renderMasked(true);
    };
    if (prefersReduced()) go();
    else maskPickTimer = window.setTimeout(go, 240);
  }

  function resetMasked() {
    stopMaskedRun();
    if (maskPickTimer) { window.clearTimeout(maskPickTimer); maskPickTimer = 0; }
    const m = state.masked;
    m.step = 1;
    m.mode = null;
    m.scope = null;
    m.input = "";
    m.resultIds = [];
    m.shown = 0;
    m.progress = 0;
    renderMasked(true);
  }

  function maskedBack() {
    const m = state.masked;
    if (maskPickTimer) { window.clearTimeout(maskPickTimer); maskPickTimer = 0; }
    if (m.step === 3) {
      stopMaskedRun();
      m.step = 2;
      m.progress = 0;
      m.resultIds = [];
      m.shown = 0;
      renderMasked(true);
      return;
    }
    if (m.step === 4) {
      m.step = 2;
      m.resultIds = [];
      m.shown = 0;
      m.progress = 0;
      renderMasked(true);
      return;
    }
    if (m.step === 2) resetMasked();
  }

  function submitMaskedQuery(raw) {
    const m = state.masked;
    const scope = maskedScopeFromQuery(raw);
    if (!scope) {
      const form = $("#maskQueryForm");
      if (form) {
        form.classList.remove("is-invalid");
        void form.offsetWidth;
        form.classList.add("is-invalid");
      }
      const input = $("#maskQuery");
      if (input) input.focus({ preventScroll: true });
      toast(t("masked.needQuery"), "warning");
      return null;
    }
    if (scope.kind === "query") m.input = scope.query;
    startMaskedAnalysis(scope);
    return scope;
  }

  function maskedSwitchMode(mode) {
    const m = state.masked;
    if (!["restore", "store"].includes(mode) || m.step !== 4) return;
    m.mode = mode;
    startMaskedAnalysis(m.scope || { kind: "all" });
  }

  function initMaskedEvents() {
    const body = $("#maskBody");
    if (!body) return;
    body.addEventListener("click", (e) => {
      const m = state.masked;
      const modeBtn = e.target.closest("[data-mask-mode]");
      if (modeBtn) { chooseMaskedMode(modeBtn.dataset.maskMode); return; }
      if (e.target.closest("[data-mask-back]")) { maskedBack(); return; }
      if (e.target.closest("[data-mask-cancel]")) { maskedBack(); return; }
      if (e.target.closest("[data-mask-restart]")) { resetMasked(); return; }
      const scopeBtn = e.target.closest("[data-mask-scope]");
      if (scopeBtn) {
        const kind = scopeBtn.dataset.maskScope;
        if (m.step !== 2 || m.analyzing) return;
        if (maskPickTimer) { window.clearTimeout(maskPickTimer); maskPickTimer = 0; }
        $$("#maskBody .scope-card").forEach((b) => {
          const on = b === scopeBtn;
          b.classList.toggle("is-selected", on);
          b.classList.toggle("is-dimmed", !on);
        });
        const goScope = () => {
          maskPickTimer = 0;
          if (m.step !== 2) return;
          startMaskedAnalysis({ kind, query: "" });
        };
        if (prefersReduced()) goScope();
        else maskPickTimer = window.setTimeout(goScope, 200);
        return;
      }
      const queryBtn = e.target.closest("[data-mask-query]");
      if (queryBtn) {
        const raw = queryBtn.dataset.maskQuery || "";
        const label = queryBtn.dataset.maskInput || raw;
        m.input = label;
        const input = $("#maskQuery");
        if (input) input.value = label;
        const scope = maskedScopeFromQuery(raw);
        if (scope && scope.kind === "query" && label && label !== raw) scope.query = cleanMaskedQuery(label);
        startMaskedAnalysis(scope);
        return;
      }
      if (e.target.closest("[data-mask-more]")) { showMoreMasked(); return; }
      const switchBtn = e.target.closest("[data-mask-switch-mode]");
      if (switchBtn) { maskedSwitchMode(switchBtn.dataset.maskSwitchMode); }
    });
    body.addEventListener("submit", (e) => {
      if (!e.target || e.target.id !== "maskQueryForm") return;
      e.preventDefault();
      const input = $("#maskQuery");
      state.masked.input = input ? input.value : "";
      submitMaskedQuery(input ? input.value : "");
    });
    body.addEventListener("input", (e) => {
      if (!e.target || e.target.id !== "maskQuery") return;
      state.masked.input = e.target.value;
      const form = $("#maskQueryForm");
      if (form) form.classList.remove("is-invalid");
    });
  }




  let restoreModalCtx = null;
  let loginLastFocus = null;
  let accountLastFocus = null;
  let realBooted = false;
  let installSeq = 0;

  function newInstallJobId(prefix) {
    installSeq += 1;
    return `inst-${prefix}-${Date.now()}-${installSeq}`;
  }

  function syncBodyModalClass() {
    const anyOpen = ["#modal", "#restoreModal", "#loginModal", "#accountModal"].some((sel) => {
      const el = $(sel);
      return !!(el && !el.hidden);
    });
    document.body.classList.toggle("modal-open", anyOpen);
  }

  function updatePathsUi() {
    if (!REAL) return;
    const dir = state.downloadsDir || (state.appInfo && state.appInfo.downloadsDir) || "";
    ["#setFolderPath", "#dlFolderPath", "#ipaPath"].forEach((sel) => {
      const el = $(sel);
      if (el) el.textContent = dir || "—";
    });
    const footV = $("#footVersion");
    if (footV) footV.textContent = `XOLIRX IPA ${(state.appInfo && state.appInfo.version) || "2.0.3"}`;
    const footP = $("#footPlatform");
    if (footP) footP.textContent = `Electron ${(state.appInfo && state.appInfo.electron) || "—"} · Windows x64`;
  }

  function restartCopy(kind) {
    return kind === "app"
      ? { eyebrow: t("app.restartEyebrow"), title: t("app.restartTitle"), sub: t("app.restartSub") }
      : { eyebrow: t("core.restartEyebrow"), title: t("core.restartTitle"), sub: t("core.restartSub") };
  }
  function syncRestartLockText() {
    if (!state.restartLocked) return;
    const copy = restartCopy(state.restartKind);
    const eyebrow = $("#updateLock .update-lock-eyebrow");
    const title = $("#updateLockTitle");
    const sub = $("#updateLockText");
    if (eyebrow) eyebrow.textContent = copy.eyebrow;
    if (title) title.textContent = copy.title;
    if (sub) sub.textContent = copy.sub;
  }
  function updateRestartLock(kind, on) {
    if (!state.restartFlags || typeof state.restartFlags !== "object") state.restartFlags = { core: false, app: false };
    state.restartFlags[kind === "app" ? "app" : "core"] = !!on;
    const active = state.restartFlags.app ? "app" : (state.restartFlags.core ? "core" : "");
    setRestartLock(!!active, active);
  }
  function setRestartLock(on, kind) {
    const locked = !!on;
    const nextKind = locked ? (kind === "app" ? "app" : "core") : "";
    if (state.restartLocked === locked && state.restartKind === nextKind) return;
    state.restartLocked = locked;
    state.restartKind = nextKind;
    const app = $(".app");
    const lock = $("#updateLock");
    if (app) {
      try { app.inert = locked; } catch { }
      if (locked) app.setAttribute("aria-hidden", "true");
      else app.removeAttribute("aria-hidden");
    }
    if (lock) {
      lock.hidden = !locked;
      if (locked) {
        lock.tabIndex = -1;
        try { lock.focus({ preventScroll: true }); } catch { }
      }
    }
    if (locked) {
      ["#modal", "#restoreModal", "#loginModal", "#accountModal"].forEach((sel) => {
        const el = $(sel);
        if (!el || el.hidden) return;
        try {
          if (sel === "#modal") closeModal();
          else if (sel === "#restoreModal") closeRestoreModal();
          else if (sel === "#loginModal") closeLoginModal();
          else closeAccountModal(true);
        } catch { el.hidden = true; }
      });
      document.body.classList.remove("modal-open");
    }
    if (locked) syncRestartLockText();
    renderCoreState();
    renderAppUpdateState();
  }
  function renderCoreState() {
    if (!REAL) return;
    const c = state.core;
    const row = $("#coreUpdateRow");
    const pill = $("#coreVersionPill");
    const ver = $("#coreVersionText");
    const sub = $("#coreUpdateSub");
    const prog = $("#coreProgress");
    const fill = $("#coreProgressFill");
    const btn = $("#coreCheckBtn");
    const lab = $("#coreCheckLabel");
    const restart = $("#coreRestartBtn");
    const current = c && c.current ? String(c.current.version || "") : "";
    const pending = c && c.pending && c.pending.version ? c.pending : null;
    const latest = c && c.latest ? c.latest : null;
    const phase = c && c.phase ? String(c.phase) : "idle";
    const activeVersion = String((latest && latest.version) || (pending && pending.version) || "");
    const busy = phase === "checking" || phase === "downloading" || phase === "extracting";
    const ready = phase === "ready" && !!pending;
    if (ver) ver.textContent = current ? `v${current}` : "—";
    if (pill) {
      pill.classList.toggle("is-ready", ready || phase === "downloading" || phase === "extracting");
      pill.classList.toggle("is-busy", phase === "checking" || phase === "downloading" || phase === "extracting");
    }
    if (row) row.classList.toggle("is-ready", ready);
    let text = "";
    let pct = 0;
    if (phase === "checking") {
      text = t("core.statusChecking");
    } else if (phase === "downloading") {
      pct = Math.max(0, Math.min(100, Number(c.progress) || 0));
      text = t("core.statusDownloading", { version: activeVersion || "—", percent: pct });
    } else if (phase === "extracting") {
      pct = 100;
      text = t("core.statusExtracting", { version: activeVersion || "—" });
    } else if (ready) {
      pct = 100;
      text = t("core.statusReady", { version: pending.version });
      if (ver) ver.textContent = `v${current} → v${pending.version}`;
    } else if (phase === "error" && c && c.error) {
      text = t("core.statusError", { error: trimText(c.error, 160) });
    } else if (c && c.checkedAt && current) {
      text = t("core.statusUpToDate", { current });
    } else {
      text = t("core.statusIdle", { current: current || "—" });
    }
    if (sub) sub.textContent = text;
    if (prog) {
      const showBar = phase === "downloading" || phase === "extracting" || ready;
      prog.hidden = !showBar;
      if (fill) fill.style.width = `${pct}%`;
    }
    if (restart) restart.hidden = true;
    const working = busy || !!state.coreChecking;
    if (btn) {
      btn.disabled = working || ready || !!state.restartLocked;
      btn.classList.toggle("is-busy", working);
    }
    if (lab) {
      const updating = phase === "downloading" || phase === "extracting";
      lab.textContent = ready ? t("core.readyLabel") : (updating ? t("core.updatingLabel") : (working ? t("core.checking") : t("core.check")));
    }
  }

  function applyCoreState(next, opts = {}) {
    if (!REAL || !next || typeof next !== "object") return;
    const prev = state.core;
    state.core = next;
    if (typeof next.auto === "boolean") state.coreAuto = next.auto;
    const mustRestart = !!(next.restarting === true || (next.phase === "ready" && next.pending && next.pending.version));
    updateRestartLock("core", mustRestart);
    renderCoreState();
    if (opts.quiet) return;
    const prevPhase = prev && prev.phase ? prev.phase : "";
    const prevPending = prev && prev.pending && prev.pending.version ? String(prev.pending.version) : "";
    if (next.phase === "ready" && next.pending && next.pending.version) {
      const pv = String(next.pending.version);
      if (prevPhase !== "ready" || prevPending !== pv) toast(t("core.toastReady", { version: pv }), "success");
    } else if (next.phase === "error" && prevPhase !== "error" && next.error) {
      toast(t("core.toastError", { error: trimText(next.error, 140) }), "error");
    }
  }

  function initCore() {
    if (!api || !api.core) return;
    try { api.core.onState((snap) => applyCoreState(snap)); } catch { }
    try {
      if (typeof api.core.onProgress === "function") {
        api.core.onProgress((p) => {
          if (!p || !state.core) return;
          state.core = {
            ...state.core,
            phase: p.phase || state.core.phase,
            progress: Number(p.percent) || 0,
            loaded: Number(p.loaded) || 0,
            total: Number(p.total) || 0
          };
          renderCoreState();
        });
      }
    } catch { }
    Promise.resolve()
      .then(() => api.core.status())
      .then((snap) => {
        applyCoreState(snap, { quiet: true });
        if (snap && snap.appliedVersion && !state.coreAppliedNotified) {
          state.coreAppliedNotified = true;
          window.setTimeout(() => {
            toast(t("core.toastApplied", { version: snap.appliedVersion }), "success");
          }, 1400);
        }
      })
      .catch(() => { });
  }

  function renderAppUpdateState() {
    if (!REAL) return;
    const a = state.appUpdate;
    const row = $("#appUpdateRow");
    const pill = $("#appVersionPill");
    const ver = $("#appVersionText");
    const sub = $("#appUpdateSub");
    const prog = $("#appProgress");
    const fill = $("#appProgressFill");
    const btn = $("#appCheckBtn");
    const lab = $("#appCheckLabel");
    const install = $("#appInstallBtn");
    const current = a && a.current ? String(a.current.version || "") : ((state.appInfo && state.appInfo.version) || "");
    const pending = a && a.pending && a.pending.version ? a.pending : null;
    const phase = a && a.phase ? String(a.phase) : "idle";
    const available = !a || a.available !== false;
    const busy = phase === "checking" || phase === "downloading";
    const ready = phase === "ready" && !!pending;
    const installing = phase === "installing";
    const blocked = !!(ready && a && a.autoBlocked);
    const target = String((pending && pending.version) || (a && a.latest && a.latest.version) || "");
    if (ver) ver.textContent = current ? `v${current}` : "—";
    if (pill) {
      pill.classList.toggle("is-ready", ready || installing || phase === "downloading");
      pill.classList.toggle("is-busy", busy || installing);
    }
    if (row) row.classList.toggle("is-ready", ready || installing);
    let text = "";
    let pct = 0;
    if (!available) {
      text = t("app.statusDev");
    } else if (phase === "checking") {
      text = t("app.statusChecking");
    } else if (phase === "downloading") {
      pct = Math.max(0, Math.min(100, Number(a.progress) || 0));
      text = t("app.statusDownloading", { version: target || "—", percent: pct });
    } else if (installing) {
      pct = 100;
      text = t("app.statusInstalling", { version: target || "—" });
    } else if (ready) {
      pct = 100;
      text = blocked ? t("app.statusBlocked", { version: pending.version }) : t("app.statusReady", { version: pending.version });
      if (ver) ver.textContent = `v${current} → v${pending.version}`;
    } else if (phase === "error" && a && a.error) {
      text = t("app.statusError", { error: trimText(a.error, 160) });
    } else if (a && a.checkedAt && current) {
      text = t("app.statusUpToDate", { current });
    } else {
      text = t("app.statusIdle", { current: current || "—" });
    }
    if (sub) sub.textContent = text;
    if (prog) {
      const showBar = phase === "downloading" || ready || installing;
      prog.hidden = !showBar;
      if (fill) fill.style.width = `${pct}%`;
    }
    const working = busy || !!state.appChecking;
    if (btn) {
      btn.hidden = blocked;
      btn.disabled = !available || working || ready || installing || !!state.restartLocked;
      btn.classList.toggle("is-busy", working);
    }
    if (lab) {
      lab.textContent = phase === "downloading" ? t("app.updatingLabel") : (working ? t("app.checking") : t("app.check"));
    }
    if (install) {
      install.hidden = !blocked;
      install.disabled = !available || installing || !!state.restartLocked;
    }
  }

  function applyAppUpdateState(next, opts = {}) {
    if (!REAL || !next || typeof next !== "object") return;
    const prev = state.appUpdate;
    state.appUpdate = next;
    if (typeof next.auto === "boolean") state.appAuto = next.auto;
    const mustRestart = !!(next.restarting === true || next.phase === "installing" || (next.phase === "ready" && next.pending && next.pending.version && !next.autoBlocked));
    updateRestartLock("app", mustRestart);
    renderAppUpdateState();
    if (opts.quiet) return;
    const prevPhase = prev && prev.phase ? prev.phase : "";
    const prevPending = prev && prev.pending && prev.pending.version ? String(prev.pending.version) : "";
    if (next.phase === "ready" && next.pending && next.pending.version && !next.autoBlocked) {
      const pv = String(next.pending.version);
      if (prevPhase !== "ready" || prevPending !== pv) toast(t("app.toastReady", { version: pv }), "success");
    } else if (next.phase === "error" && prevPhase !== "error" && next.error) {
      toast(t("app.toastError", { error: trimText(next.error, 140) }), "error");
    }
  }

  function initAppUpdate() {
    if (!api || !api.appUpdate) return;
    try { api.appUpdate.onState((snap) => applyAppUpdateState(snap)); } catch { }
    try {
      if (typeof api.appUpdate.onProgress === "function") {
        api.appUpdate.onProgress((p) => {
          if (!p || !state.appUpdate) return;
          state.appUpdate = {
            ...state.appUpdate,
            phase: p.phase || state.appUpdate.phase,
            progress: Number(p.percent) || 0,
            loaded: Number(p.loaded) || 0,
            total: Number(p.total) || 0
          };
          renderAppUpdateState();
        });
      }
    } catch { }
    Promise.resolve()
      .then(() => api.appUpdate.status())
      .then((snap) => {
        applyAppUpdateState(snap, { quiet: true });
        if (snap && snap.appliedVersion && !state.appAppliedNotified) {
          state.appAppliedNotified = true;
          window.setTimeout(() => {
            toast(t("app.toastApplied", { version: snap.appliedVersion }), "success");
          }, 2600);
        }
      })
      .catch(() => { });
  }

  function refreshAuthUi() {
    if (!REAL) return;
    const ok = !!(state.auth && state.auth.ok);
    const store = String((state.auth && state.auth.storefront) || "us").toUpperCase();
    const hero = $("#heroEyebrow");
    if (hero) {
      hero.textContent = ok ? t("auth.heroOn", { store }) : t("auth.heroOff");
      hero.classList.toggle("is-off", !ok);
    }
    const acc = $("#homeAccountEmail");
    if (acc) acc.textContent = ok ? ((state.auth && (state.auth.email || state.auth.name)) || "Apple ID") : t("auth.notConnectedShort");
    const accBtn = $("#homeAccountBtn");
    if (accBtn) {
      accBtn.classList.toggle("is-off", !ok);
      const label = ok ? t("account.title") : t("auth.signIn");
      accBtn.title = label;
      accBtn.setAttribute("aria-label", label);
    }
    renderSettingsState();
    updateAccountUi();
  }

  async function refreshAuth(showToast) {
    if (!REAL) return state.auth;
    if (state.restartLocked) return state.auth;
    let info = null;
    try { info = await api.auth.info(); } catch (e) { info = { ok: false }; }
    const ok = !!(info && info.ok);
    state.auth = {
      ok,
      email: ok ? String(info.email || "") : "",
      name: ok ? String(info.name || "") : "",
      storefront: ok && info.storefront ? String(info.storefront) : "us"
    };
    state.authLoaded = true;
    refreshAuthUi();
    if (showToast) toast(ok ? t("toast.sessionOk") : t("toast.sessionOff"), ok ? "success" : "warning");
    if (ok) {
      await loadPurchases(false);
    } else {
      PURCHASES.length = 0;
      clearOwnership();
      renderPurchases();
      refreshMaskedView();
      renderStats(false);
      syncAppActions();
    }
    return state.auth;
  }

  function setLoginStatus(text, kind) {
    const el = $("#loginStatus");
    if (!el) return;
    el.textContent = text || "";
    el.classList.remove("is-warn", "is-err", "is-ok", "is-busy");
    if (kind) el.classList.add(`is-${kind}`);
  }

  function setLoginBusy(busy) {
    const btn = $("#loginSubmit");
    const spinner = $("#loginSpinner");
    const lab = $("#loginSubmitLabel");
    if (btn) btn.disabled = !!busy;
    if (spinner) spinner.hidden = !busy;
    if (lab) lab.textContent = busy ? t("login.busy") : t("login.submit");
  }

  function loginPasswordEye(on) {
    const pass = $("#loginPassword");
    const eye = $("#loginModal [data-login-eye]");
    if (pass) pass.type = on ? "text" : "password";
    if (eye) {
      eye.classList.toggle("is-on", !!on);
      eye.setAttribute("aria-pressed", String(!!on));
      eye.setAttribute("aria-label", t(on ? "login.hidePass" : "login.showPass"));
    }
  }

  function setLoginStep(codeStep) {
    const modal = $("#loginModal");
    const wrap = $("#loginCodeWrap");
    const credsStep = $("#loginStepCreds");
    const codeStepEl = $("#loginStepCode");
    const badge = $("#loginStepBadge");
    const on = !!codeStep;
    if (wrap) wrap.hidden = !on;
    if (modal) {
      const card = modal.querySelector(".login-card");
      if (card) card.classList.toggle("is-code", on);
    }
    if (credsStep) {
      credsStep.classList.toggle("is-active", !on);
      credsStep.classList.toggle("is-done", on);
    }
    if (codeStepEl) codeStepEl.classList.toggle("is-active", on);
    if (badge) badge.textContent = t(on ? "login.step2" : "login.step1");
  }

  function openLoginModal() {
    if (!REAL) return;
    const modal = $("#loginModal");
    if (!modal) return;
    if (state.loginBusy) return;
    loginLastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const email = $("#loginEmail");
    const pass = $("#loginPassword");
    const code = $("#loginCode");
    if (email && !email.value && state.auth && state.auth.email) email.value = state.auth.email;
    if (pass) pass.value = "";
    if (code) code.value = "";
    loginPasswordEye(false);
    setLoginStep(false);
    setLoginBusy(false);
    setLoginStatus("");
    modal.hidden = false;
    syncBodyModalClass();
    requestAnimationFrame(() => {
      const target = email && !email.value ? email : (pass || email);
      if (target) { try { target.focus({ preventScroll: true }); } catch { } }
    });
  }

  function closeLoginModal() {
    const modal = $("#loginModal");
    if (!modal || modal.hidden) return;
    if (state.loginBusy) return;
    modal.hidden = true;
    syncBodyModalClass();
    setLoginStatus("");
    if (loginLastFocus && document.contains(loginLastFocus)) {
      try { loginLastFocus.focus({ preventScroll: true }); } catch { }
    }
    loginLastFocus = null;
  }

  async function submitLogin(e) {
    if (e) e.preventDefault();
    if (!REAL || state.loginBusy || state.restartLocked) return;
    const emailEl = $("#loginEmail");
    const passEl = $("#loginPassword");
    const codeEl = $("#loginCode");
    const email = emailEl ? emailEl.value.trim() : "";
    const password = passEl ? passEl.value : "";
    const code = codeEl ? codeEl.value.trim() : "";
    if (!email || !password) {
      setLoginStatus(t("login.errorEmpty"), "err");
      const target = !email ? emailEl : passEl;
      if (target) { try { target.focus({ preventScroll: true }); } catch { } }
      return;
    }
    if (state.restartLocked) return;
    state.loginBusy = true;
    setLoginBusy(true);
    setLoginStatus(t("login.busy"), "busy");
    let res = null;
    try {
      res = await api.auth.login(email, password, code || undefined);
    } catch (err) {
      res = { ok: false, error: errText(err), text: errText(err) };
    }
    state.loginBusy = false;
    if (res && res.ok) {
      setLoginBusy(false);
      setLoginStatus("");
      if (passEl) passEl.value = "";
      if (codeEl) codeEl.value = "";
      loginPasswordEye(false);
      setLoginStep(false);
      closeLoginModal();
      const info = await refreshAuth(false);
      const who = (info && (info.email || info.name)) || email;
      toast(t("login.welcome", { email: who }), "success");
      return;
    }
    if (res && res.needCode && !code) {
      setLoginStep(true);
      setLoginBusy(false);
      setLoginStatus(t("login.needCode"), "warn");
      if (codeEl) { try { codeEl.focus({ preventScroll: true }); } catch { } }
      return;
    }
    setLoginBusy(false);
    if (res && res.needCode) {
      setLoginStatus(t("login.badCode"), "err");
      if (codeEl) { try { codeEl.select(); } catch { } }
      return;
    }
    setLoginStatus(trimText((res && (res.error || res.text)) || t("login.failed"), 420), "err");
  }

  async function performLogout() {
    if (!REAL) return;
    let res = null;
    try { res = await api.auth.revoke(); } catch (e) { res = { ok: false, text: errText(e) }; }
    if (!res || !res.ok) {
      toast(t("account.logoutError", { error: trimText((res && (res.error || res.text)) || "—", 160) }), "error");
      return;
    }
    state.auth = { ok: false, email: "", name: "", storefront: "" };
    state.authLoaded = true;
    PURCHASES.length = 0;
    clearOwnership();
    closeAccountModal(true);
    closeLoginModal();
    refreshAuthUi();
    renderPurchases();
    renderStats(false);
    syncAppActions();
    refreshMaskedView();
    refreshOpenBrandModal();
    renderSettingsState();
    toast(t("account.loggedOut"), "success");
  }


  function updateAccountUi() {
    if (!REAL) return;
    const ok = !!(state.auth && state.auth.ok);
    const set = (sel, value) => { const el = $(sel); if (el) el.textContent = value; };
    set("#accountName", ok ? (state.auth.name || "—") : "—");
    set("#accountEmail", ok ? (state.auth.email || "—") : "—");
    set("#accountStore", ok ? String(state.auth.storefront || "us").toUpperCase() : "—");
    set("#accountStatus", ok ? t("account.active") : t("account.inactive"));
    const pill = $("#accountStatusPill");
    if (pill) {
      pill.classList.toggle("pill-teal", ok);
      pill.classList.toggle("is-off", !ok);
    }
    const check = $("#accountCheck");
    if (check) {
      check.disabled = !!state.accountBusy;
      check.classList.toggle("is-busy", !!state.accountBusy);
      const sp = check.querySelector("span");
      if (sp) sp.textContent = state.accountBusy ? t("account.checking") : t("account.check");
    }
    const out = $("#accountLogout");
    if (out) out.disabled = !ok || !!state.accountBusy;
  }

  function openAccountModal() {
    if (!REAL) return;
    if (!state.auth || !state.auth.ok) { openLoginModal(); return; }
    const modal = $("#accountModal");
    if (!modal) return;
    accountLastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    updateAccountUi();
    modal.hidden = false;
    syncBodyModalClass();
    requestAnimationFrame(() => {
      const card = modal.querySelector(".modal-card");
      if (card) { try { card.focus({ preventScroll: true }); } catch { } }
    });
  }

  function closeAccountModal(force) {
    const modal = $("#accountModal");
    if (!modal || modal.hidden) return;
    if (state.accountBusy && !force) return;
    modal.hidden = true;
    syncBodyModalClass();
    if (accountLastFocus && document.contains(accountLastFocus)) {
      try { accountLastFocus.focus({ preventScroll: true }); } catch { }
    }
    accountLastFocus = null;
  }

  async function checkAccountSession() {
    if (!REAL || state.accountBusy) return;
    state.accountBusy = true;
    updateAccountUi();
    const info = await refreshAuth(false);
    state.accountBusy = false;
    updateAccountUi();
    if (info && info.ok) {
      toast(t("account.sessionActive", { who: info.email || info.name || "Apple ID" }), "success");
    } else {
      toast(t("toast.sessionOff"), "warning");
      closeAccountModal(true);
    }
  }


  function updateDeviceUi() {
    if (!REAL) return;
    const d = state.device;
    const set = (sel, value) => { const el = $(sel); if (el) el.textContent = value; };
    const unit = t("unit.gb");
    set("#homeDevName", d ? (d.name || "iPhone") : t("device.notConnected"));
    set("#homeDevState", d ? t("device.connected") : t("device.offline"));
    const pill = $("#homeDevPill");
    if (pill) {
      pill.classList.toggle("pill-teal", !!d);
      pill.classList.toggle("is-off", !d);
    }
    set("#homeDevIos", d && d.ios ? String(d.ios) : "—");
    const freeEl = $("#freeValue");
    const totalWrap = $("#freeTotalWrap");
    if (freeEl) freeEl.textContent = d ? `${fmtNum(Number(d.freeGB) || 0, 1)} ${unit}` : `— ${unit}`;
    if (totalWrap) {
      totalWrap.hidden = !d;
      if (d) totalWrap.innerHTML = ` / ${fmtNum(Number(d.totalGB) || 0, 1)} <span>${esc(unit)}</span>`;
    }
    const total = d ? Number(d.totalGB) || 0 : 0;
    const free = d ? Number(d.freeGB) || 0 : 0;
    const used = Math.max(0, total - free);
    const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((used / total) * 100))) : 0;
    const fill = $("#homeMeterFill");
    if (fill) fill.style.width = `${pct}%`;
    set("#homeUsed", d ? t("device.used", { used: fmtNum(used, 1) }) : t("device.connectShort"));
    set("#homeUsedPct", d ? `${pct}%` : "—");
    const card = $("#homeDeviceCard");
    if (card) card.classList.toggle("is-offline", !d);
    const refreshBtn = $("#homeDevRefresh");
    if (refreshBtn) {
      refreshBtn.title = t("device.refresh");
      refreshBtn.setAttribute("aria-label", t("device.refresh"));
    }
  }

  async function refreshDevice(showToast) {
    if (!REAL) return null;
    if (state.restartLocked) return null;
    const btn = $("#homeDevRefresh");
    if (btn) { btn.classList.add("is-busy"); btn.disabled = true; }
    let res = null;
    try {
      res = await api.device.list();
    } catch (e) {
      res = { ok: false, devices: [], error: errText(e) };
    }
    const dev = res && res.ok && Array.isArray(res.devices) && res.devices.length ? res.devices[0] : null;
    state.device = dev;
    updateDeviceUi();
    renderStats(false);
    if (btn) { btn.classList.remove("is-busy"); btn.disabled = false; }
    if (showToast) {
      if (dev) toast(t("toast.deviceConnected", { name: dev.name || "iPhone" }), "success");
      else toast(t("toast.installNoDevice"), "warning");
    }
    return dev;
  }

  async function installFile(file, app, jobId) {
    if (!REAL || state.restartLocked) return { ok: false, error: "restarting" };
    if (!state.device) await refreshDevice(false);
    const dev = state.device;
    const appName = app ? app.name : "IPA";
    if (!dev) {
      toast(t("toast.installNoDevice"), "warning");
      return { ok: false, error: "no-device" };
    }
    if (!file) {
      toast(t("toast.installNoFile", { name: appName }), "warning");
      return { ok: false, error: "no-file" };
    }
    toast(t("toast.installStarted", { name: appName, device: dev.name || "iPhone" }), "info");
    let res = null;
    try {
      res = await api.device.install(dev.udid || "", file, jobId || "");
    } catch (e) {
      res = { ok: false, error: errText(e) };
    }
    if (res && res.ok) {
      toast(t("toast.installed", { name: appName, device: dev.name || "iPhone" }), "success");
      return res;
    }
    const detail = (res && (res.error || res.text)) || "—";
    toast(t("toast.installError", { error: trimText(detail, 200) }), "error");
    return res || { ok: false };
  }

  async function installDownloadEntry(dl) {
    if (!REAL || !dl) return { ok: false };
    if (dl.installing || dl.installed) return { ok: false };
    const app = appById(dl.appId);
    const jobId = newInstallJobId("dl");
    dl.installing = true;
    dl.installJobId = jobId;
    dl.installLine = "";
    if (state.view === "downloads") renderDownloads();
    const res = await installFile(dl.file, app, jobId);
    if (dl.installJobId === jobId) {
      dl.installing = false;
      dl.installJobId = "";
      dl.installLine = "";
    }
    dl.installed = !!(res && res.ok);
    if (state.view === "downloads") renderDownloads();
    return res;
  }


  function refreshOpenBrandModal() {
    const modal = $("#restoreModal");
    if (!REAL || !modal || modal.hidden || !restoreModalCtx) return;
    if (restoreModalCtx.type === "brand") openBrandModal(restoreModalCtx.brand);
    else if (restoreModalCtx.type === "picker") openBrandPicker(restoreModalCtx.groups, restoreModalCtx.query);
    else if (restoreModalCtx.type === "all") {
      const input = $("#brandsSearch");
      renderAllBrands(input ? input.value : "");
    }
  }

  function refreshMaskedView() {
    const m = state.masked;
    if (!m.mode || !m.scope) return;
    if (m.step === 3 && m.analyzing) return;
    if (m.step !== 3 && m.step !== 4) return;
    m.resultIds = computeMaskedResults(m.mode, m.scope).map((a) => a.id);
    if (m.step === 4) m.shown = Math.min(m.resultIds.length, Math.max(MASKED_PAGE, m.shown || 0));
    if (state.view === "masked") renderMasked(false);
  }

  async function loadPurchases(showToast, opts = {}) {
    if (!REAL) return null;
    if (state.restartLocked) return null;
    if (state.purchasesBusy) return null;
    if (!state.auth.ok && state.authLoaded) {
      if (showToast) {
        toast(t("toast.purchasesAuth"), "warning");
        openLoginModal();
      }
      return null;
    }
    state.purchasesBusy = true;
    renderPurchasesBusy();
    let res = null;
    try {
      res = await api.purchases(true);
    } catch (e) {
      res = { ok: false, error: errText(e), apps: [] };
    }
    state.purchasesBusy = false;
    renderPurchasesBusy();
    if (!res || !res.ok) {
      const needsAuth = !!(res && res.loggedIn === false);
      if (needsAuth) {
        if (state.auth.ok) {
          state.auth = { ok: false, email: "", name: "", storefront: "" };
          refreshAuthUi();
        }
        PURCHASES.length = 0;
        clearOwnership();
        refreshOwnershipUi();
        if (showToast) toast(t("toast.purchasesAuth"), "warning");
      } else if (showToast) {
        const detail = res && res.error !== undefined && res.error !== "" ? res.error : (res && res.text) || "";
        toast(detail !== "" ? t("toast.purchasesError", { error: trimText(detail, 160) }) : t("toast.purchasesErrorEmpty"), "error");
      }
      return res;
    }
    const list = [];
    const ownedIds = new Set();
    (res.apps || []).forEach((raw) => {
      if (!raw || !raw.id) return;
      const id = Number(raw.id);
      const app = upsertApp({
        id,
        name: raw.name || raw.title || "",
        dev: raw.dev || raw.developer || "",
        genre: raw.genre || "Приложения",
        ver: raw.ver || raw.version || "",
        size: raw.size || 0,
        min: raw.min || "",
        rating: raw.rating || 0,
        votes: raw.votes || 0,
        free: raw.free !== false,
        icon: raw.icon || "",
        bundle: raw.bundle || "",
        delisted: !!raw.delisted
      });
      if (!app) return;
      ownedIds.add(id);
      list.push({ app, hidden: !!raw.delisted || !!app.masked });
    });
    const ownedNames = new Set();
    list.forEach((p) => { if (p.app && p.app.name) ownedNames.add(String(p.app.name).trim().toLowerCase()); });
    [...APPS, ...RESTORE_BY_ID.values(), ...SYNTH_APPS.values()].forEach((app) => {
      if (!app) return;
      const nm = String(app.name || "").trim().toLowerCase();
      if (nm && ownedNames.has(nm)) ownedIds.add(Number(app.id));
    });
    applyOwnership(ownedIds);
    PURCHASES.length = 0;
    list.forEach((p) => PURCHASES.push(p));
    if (res.storefront && state.auth.ok) {
      state.auth.storefront = String(res.storefront);
    }
    refreshAuthUi();
    refreshOwnershipUi();
    if (showToast) toast(t("toast.purchasesUpdated", { n: PURCHASES.length }), "success");
    return res;
  }


  const safeFilePart = (s) => String(s || "app").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "app";

  function appForLibraryFile(rf, fileName) {
    const id = Number(rf && rf.appId) || 0;
    if (id) {
      const hit = appById(id);
      if (hit) return hit;
    }
    const base = String(fileName || "").replace(/\.ipa$/i, "").toLowerCase();
    if (!base) return null;
    const all = [...APPS, ...RESTORE_BY_ID.values(), ...SYNTH_APPS.values()];
    const sorted = all.slice().sort((a, b) => String(b.name || "").length - String(a.name || "").length);
    for (const a of sorted) {
      const nm = safeFilePart(a.name).toLowerCase();
      if (!nm) continue;
      if (base === nm || base.startsWith(nm + "_") || base.startsWith(nm + " ")) return a;
    }
    return null;
  }

  async function loadLibrary(showToast) {
    if (!REAL) return null;
    let res = null;
    try {
      res = await api.library.list();
    } catch (e) {
      res = { ok: false, error: errText(e), files: [] };
    }
    const prevByFile = new Map(state.files.map((f) => [f.file, f]));
    const next = [];
    (res && res.ok ? res.files || [] : []).forEach((rf, i) => {
      const full = String((rf && rf.file) || "");
      const fileName = (rf && rf.name) || full.split(/[\\/]/).pop() || "";
      const app = appForLibraryFile(rf, fileName);
      if (!app) return;
      const prev = prevByFile.get(full);
      next.push({
        id: i + 1,
        appId: app.id,
        file: full,
        fileName,
        name: app.name,
        version: (rf && rf.version) || app.ver || "",
        minOS: app.min || "15.0",
        size: Number(rf && rf.size) || 0,
        dateText: (rf && rf.date) || "—",
        added: "today",
        installing: prev ? !!prev.installing : false,
        installed: prev ? !!prev.installed : false
      });
    });
    state.files = next;
    if (res && res.dir) state.downloadsDir = res.dir;
    updatePathsUi();
    renderIpa();
    renderStats(false);
    if (showToast) {
      if (res && res.ok) toast(t("toast.libraryLoaded", { n: next.length }), "info");
      else toast(t("toast.libraryError", { error: trimText((res && res.error) || "—", 160) }), "error");
    }
    return res;
  }


  async function loadSettings() {
    if (!REAL) return;
    let s = null;
    try { s = await api.settings.get(); } catch { s = null; }
    if (!s || typeof s !== "object") return;
    if (typeof s.autoInstall === "boolean") state.autoInstall = s.autoInstall;
    if (typeof s.purchaseOnDownload === "boolean") state.purchaseOnDownload = s.purchaseOnDownload;
    if (typeof s.autoUpdate === "boolean") state.autoUpdate = s.autoUpdate;
    if (typeof s.downloadsDir === "string" && s.downloadsDir) state.downloadsDir = s.downloadsDir;
    savePrefs();
    renderSettingsState();
    updatePathsUi();
  }

  async function saveSetting(patch) {
    if (!REAL) return null;
    try {
      const res = await api.settings.set(patch);
      if (res && typeof res.downloadsDir === "string" && res.downloadsDir) {
        state.downloadsDir = res.downloadsDir;
        updatePathsUi();
      }
      return res;
    } catch (e) {
      toast(t("toast.settingsError", { error: trimText(errText(e), 140) }), "error");
      return null;
    }
  }

  async function pickDownloadsFolder() {
    if (!REAL) return;
    const btn = $("#setFolderPick");
    if (btn) btn.disabled = true;
    let res = null;
    try { res = await api.settings.pickFolder(); } catch (e) { res = { ok: false, error: errText(e) }; }
    if (btn) btn.disabled = false;
    if (!res || !res.ok) return;
    if (res.dir) {
      state.downloadsDir = res.dir;
      updatePathsUi();
      toast(t("toast.folderPicked", { dir: res.dir }), "success");
      await loadLibrary(false);
    }
  }

  async function openDownloadsFolder() {
    if (!REAL) return;
    let res = null;
    try { res = await api.library.openDir(); } catch (e) { res = { ok: false, error: errText(e) }; }
    if (res && res.ok) {
      if (res.dir) { state.downloadsDir = res.dir; updatePathsUi(); }
      toast(t("toast.folderOpened", { dir: res.dir || state.downloadsDir }), "info");
    } else {
      toast(t("toast.libraryError", { error: trimText((res && res.error) || "—", 160) }), "error");
    }
  }


  function formatVerDate(value) {
    const raw = String(value == null ? "" : value).trim();
    if (!raw) return "";
    const num = Number(raw);
    const d = Number.isFinite(num) && raw.length >= 10 ? new Date(num) : new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    try {
      return d.toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });
    } catch { return raw; }
  }

  function prepareVersions(app) {
    if (!REAL || !app) return;
    state.selectedVersion = { appId: app.id, version: String(app.ver || ""), versionId: "" };
    state.modalVersions = [];
    state.versionsError = "";
    state.versionsBusy = true;
    renderVersionList();
    const appId = app.id;
    const bundle = app.bundle || "";
    let req = null;
    try { req = api.versions(appId, bundle || undefined); } catch (e) {
      req = Promise.resolve({ ok: false, error: errText(e) });
    }
    Promise.resolve(req).then((res) => {
      if (state.modalAppId !== appId) return;
      state.versionsBusy = false;
      const cur = String(app.ver || "");
      if (res && res.ok && Array.isArray(res.versions) && res.versions.length) {
        const list = res.versions
          .map((v) => ({
            version: String((v && v.version) || ""),
            versionId: v && v.externalId != null ? String(v.externalId) : "",
            releaseDate: (v && v.releaseDate) || "",
            minOS: (v && v.minOS) || ""
          }))
          .filter((v) => v.version);
        if (cur && !list.some((v) => v.version === cur)) {
          list.unshift({ version: cur, versionId: "", releaseDate: "", minOS: "" });
        }
        state.modalVersions = list;
      } else {
        state.modalVersions = cur ? [{ version: cur, versionId: "", releaseDate: "", minOS: "" }] : [];
        state.versionsError = t("modal.versionsError");
      }
      renderVersionList();
    }).catch(() => {
      if (state.modalAppId !== appId) return;
      state.versionsBusy = false;
      const cur = String(app.ver || "");
      state.modalVersions = cur ? [{ version: cur, versionId: "", releaseDate: "", minOS: "" }] : [];
      state.versionsError = t("modal.versionsError");
      renderVersionList();
    });
  }

  function renderVersionList() {
    if (!REAL) return;
    const wrap = $("#modalVersions");
    const listEl = $("#modalVersionList");
    const metaEl = $("#modalVersionsMeta");
    if (!wrap || !listEl) return;
    if (!state.modalAppId) {
      wrap.hidden = true;
      listEl.innerHTML = "";
      return;
    }
    const app = appById(state.modalAppId);
    if (!app) { wrap.hidden = true; listEl.innerHTML = ""; return; }
    wrap.hidden = false;
    const curVer = String(app.ver || "");
    if (state.versionsBusy) {
      if (metaEl) metaEl.textContent = "";
      listEl.innerHTML = `<div class="ver-option is-loading" aria-hidden="true"><span class="ver-option-main"><b>${curVer ? `v${esc(curVer)}` : "…"}</b></span><span class="ver-option-check"></span></div>
        <div class="modal-versions-empty">${esc(t("modal.versionsLoading"))}</div>`;
      return;
    }
    const list = state.modalVersions;
    if (!list.length) {
      if (metaEl) metaEl.textContent = "";
      listEl.innerHTML = `<div class="modal-versions-empty">${esc(state.versionsError || t("modal.versionsError"))}</div>`;
      return;
    }
    if (metaEl) metaEl.textContent = t("modal.versionsCount", { n: list.length });
    const sel = state.selectedVersion && state.selectedVersion.appId === state.modalAppId ? state.selectedVersion : null;
    listEl.innerHTML = list.map((v, i) => {
      const isSel = !!sel && String(sel.version) === v.version && String(sel.versionId || "") === String(v.versionId || "");
      const tags = [];
      if (i === 0) tags.push(t("modal.versionLatest"));
      if (curVer && v.version === curVer) tags.push(t("modal.versionCurrent"));
      const parts = [];
      if (v.releaseDate) parts.push(t("modal.versionDate", { date: formatVerDate(v.releaseDate) }));
      if (v.minOS) parts.push(`iOS ${v.minOS}+`);
      const meta = parts.join(" · ");
      return `<button class="ver-option${isSel ? " is-selected" : ""}" type="button" role="radio" aria-checked="${isSel ? "true" : "false"}" data-version-index="${i}">
        <span class="ver-option-main"><b>v${esc(v.version)}</b>${tags.map((x) => `<span class="ver-option-tag">${esc(x)}</span>`).join("")}${meta ? `<span class="ver-option-meta">${esc(meta)}</span>` : ""}</span>
        <span class="ver-option-check">${ICON.check}</span>
      </button>`;
    }).join("");
  }

  function pickVersion(index) {
    if (!REAL) return;
    const v = state.modalVersions[Number(index)];
    if (!v || !state.modalAppId) return;
    state.selectedVersion = { appId: state.modalAppId, version: v.version, versionId: v.versionId || "" };
    renderVersionList();
    updateModalButton();
  }


  function onRealInstallLine(payload) {
    if (!REAL || !payload) return;
    const jobId = String(payload.jobId || "");
    const line = trimText(payload.line || "", 120);
    if (!jobId || !line) return;
    const dl = state.downloads.find((d) => d.installing && d.installJobId === jobId);
    if (dl) {
      dl.installLine = line;
      const btn = document.querySelector(`.dl-card[data-dl-key="${dl.key}"] .dl-actions .is-busy`);
      if (btn) btn.title = line;
      return;
    }
    const f = state.files.find((x) => x.installing && x.installJobId === jobId);
    if (f) {
      f.installLine = line;
      const btn = document.querySelector(`#ipaList [data-ipa-row="${f.id}"] .is-busy`);
      if (btn) btn.title = line;
    }
  }

  function onRealDownloadLine(payload) {
    if (!REAL || !payload || !payload.jobId) return;
    const d = state.downloads.find((x) => x.jobId === payload.jobId && x.status === "active");
    if (!d) return;
    const line = String(payload.line || "");
    const m = line.match(/(\d{1,3}(?:[.,]\d+)?)\s*%/);
    let next = d.progress;
    if (m) {
      const n = Math.min(99.5, Math.max(0, parseFloat(m[1].replace(",", "."))));
      if (n > next) next = n;
    } else if (next < 4) {
      next = Math.min(4, next + 1.2);
    }
    if (next === d.progress) return;
    d.progress = next;
    if (state.view === "downloads") {
      const row = $(`.dl-card[data-dl-key="${d.key}"]`);
      if (row) {
        const fill = row.querySelector(".dl-fill");
        if (fill) fill.style.width = `${d.progress.toFixed(1)}%`;
        const meta = row.querySelector(".dl-meta");
        if (meta) meta.innerHTML = dlMetaHTML(d);
      }
    }
  }

  async function startRealDownload(app, opts = {}) {
    if (state.restartLocked) return null;
    if (!state.auth.ok) {
      toast(t("toast.loginNeeded"), "warning");
      openLoginModal();
      return null;
    }
    const existing = downloadFor(app.id);
    if (existing) {
      switchView("downloads");
      return existing;
    }
    const version = String((opts.version != null ? opts.version : app.ver) || "");
    const versionId = String(opts.versionId || "");
    const seq = ++state.dlSeq;
    const jobId = `dl-${Date.now()}-${seq}`;
    const dl = {
      key: seq,
      jobId,
      appId: app.id,
      version,
      versionId,
      progress: 0,
      status: "active",
      installing: false,
      installed: false,
      dateText: "",
      file: "",
      size: 0,
      real: true
    };
    state.downloads.unshift(dl);
    toast(t("toast.downloadStartedVersion", { version: version || "—", name: app.name }), "info");
    syncAppActions();
    updateDockBadge();
    switchView("downloads");

    let res = null;
    try {
      res = await api.download({
        jobId,
        appId: app.id,
        bundle: app.bundle || "",
        version,
        versionId,
        name: app.name,
        purchase: !!state.purchaseOnDownload
      });
    } catch (e) {
      res = { ok: false, error: errText(e) };
    }
    if (!state.downloads.includes(dl)) return null;
    if (res && res.ok) {
      dl.progress = 100;
      dl.status = "done";
      dl.file = res.file || "";
      dl.size = Number(res.size) || 0;
      dl.dateText = new Date().toLocaleString(locale(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      if (state.view === "downloads") renderDownloads();
      syncAppActions();
      updateDockBadge();
      if (state.modalAppId === app.id) updateModalButton();
      toast(t("toast.downloadDone", { name: app.name }), "success");
      await loadLibrary(false);
      if (state.autoInstall) {
        await loadPurchases(false);
        await installDownloadEntry(dl);
      } else {
        loadPurchases(false);
      }
      return dl;
    }
    state.downloads = state.downloads.filter((x) => x !== dl);
    if (state.view === "downloads") renderDownloads();
    syncAppActions();
    updateDockBadge();
    if (state.modalAppId === app.id) updateModalButton();
    if (res && res.needsAuth) {
      state.auth = { ok: false, email: "", name: "", storefront: "" };
      state.authLoaded = true;
      refreshAuthUi();
      toast(t("login.sessionExpired"), "warning");
      openLoginModal();
    } else {
      const detail = (res && (res.error || res.text)) || "";
      toast(detail ? t("toast.downloadError", { error: trimText(detail, 200) }) : t("toast.downloadFailedGeneric"), "error");
    }
    return dl;
  }


  function initRealEvents() {
    if (!REAL) return;

    const accBtn = $("#homeAccountBtn");
    if (accBtn) accBtn.addEventListener("click", () => {
      if (state.auth.ok) openAccountModal();
      else openLoginModal();
    });
    const devBtn = $("#homeDevRefresh");
    if (devBtn) devBtn.addEventListener("click", () => { refreshDevice(true); });
    const dlFolderBtn = $("#dlFolderOpen");
    if (dlFolderBtn) dlFolderBtn.addEventListener("click", () => { openDownloadsFolder(); });


    const folderOpen = $("#setFolderOpen");
    if (folderOpen) folderOpen.addEventListener("click", () => { openDownloadsFolder(); });
    const folderPick = $("#setFolderPick");
    if (folderPick) folderPick.addEventListener("click", () => { pickDownloadsFolder(); });
    const setAcc = $("#setAccountBtn");
    if (setAcc) setAcc.addEventListener("click", () => {
      if (state.auth.ok) refreshAuth(true);
      else openLoginModal();
    });
    const setOut = $("#setLogoutBtn");
    if (setOut) setOut.addEventListener("click", () => {
      if (!state.auth.ok) return;
      if (window.confirm(t("account.logoutConfirm"))) performLogout();
    });
    const tglInstall = $("#autoInstallToggle");
    if (tglInstall) tglInstall.addEventListener("click", () => {
      state.autoInstall = !state.autoInstall;
      savePrefs();
      renderSettingsState();
      saveSetting({ autoInstall: state.autoInstall });
      toast(t(state.autoInstall ? "toast.autoInstallOn" : "toast.autoInstallOff"), "info");
    });
    const tglPurchase = $("#autoPurchaseToggle");
    if (tglPurchase) tglPurchase.addEventListener("click", () => {
      state.purchaseOnDownload = !state.purchaseOnDownload;
      savePrefs();
      renderSettingsState();
      saveSetting({ purchaseOnDownload: state.purchaseOnDownload });
      toast(t(state.purchaseOnDownload ? "toast.autoPurchaseOn" : "toast.autoPurchaseOff"), "info");
    });


    const loginModal = $("#loginModal");
    if (loginModal) loginModal.addEventListener("click", (e) => {
      if (e.target.closest("[data-login-close]")) { closeLoginModal(); return; }
      if (e.target.closest("[data-login-eye]")) {
        const pass = $("#loginPassword");
        loginPasswordEye(!(pass && pass.type === "text"));
        return;
      }
      if (e.target.closest("[data-login-back]")) {
        if (state.loginBusy) return;
        setLoginStep(false);
        setLoginStatus("");
        const pass = $("#loginPassword");
        if (pass) { try { pass.focus({ preventScroll: true }); } catch { } }
      }
    });
    const loginForm = $("#loginForm");
    if (loginForm) loginForm.addEventListener("submit", submitLogin);
    const loginCodeInput = $("#loginCode");
    if (loginCodeInput) loginCodeInput.addEventListener("input", () => {
      const digits = loginCodeInput.value.replace(/\D+/g, "").slice(0, 6);
      if (digits !== loginCodeInput.value) loginCodeInput.value = digits;
    });


    const coreCheckBtn = $("#coreCheckBtn");
    if (coreCheckBtn) coreCheckBtn.addEventListener("click", async () => {
      if (!api.core || state.coreChecking) return;
      const phaseNow = state.core && state.core.phase ? state.core.phase : "";
      if (phaseNow === "checking" || phaseNow === "downloading" || phaseNow === "extracting") return;
      state.coreChecking = true;
      renderCoreState();
      let res = null;
      try {
        res = await api.core.check();
      } catch (e) {
        toast(t("core.toastError", { error: trimText(errText(e), 140) }), "error");
      }
      state.coreChecking = false;
      if (res) {
        const wasIdle = res.phase === "idle" && res.checkedAt && res.current && res.current.version;
        applyCoreState(res);
        if (wasIdle) toast(t("core.toastUpToDate", { current: res.current.version }), "info");
      } else {
        renderCoreState();
      }
    });
    const coreRestartBtn = $("#coreRestartBtn");
    if (coreRestartBtn) coreRestartBtn.addEventListener("click", async () => {
      if (!api.core || !state.core || !state.core.pending) return;
      coreRestartBtn.disabled = true;
      try { await api.core.relaunch(); } catch (e) {
        coreRestartBtn.disabled = false;
        toast(t("core.toastError", { error: trimText(errText(e), 140) }), "error");
      }
    });
    const coreAutoToggle = $("#coreAutoToggle");
    if (coreAutoToggle) coreAutoToggle.addEventListener("click", async () => {
      const cur = state.core ? state.core.auto !== false : state.coreAuto !== false;
      const next = !cur;
      state.coreAuto = next;
      if (state.core) state.core = { ...state.core, auto: next };
      renderSettingsState();
      await saveSetting({ autoCoreUpdate: next });
      toast(t(next ? "core.toastAutoOn" : "core.toastAutoOff"), "info");
    });
    const appCheckBtn = $("#appCheckBtn");
    if (appCheckBtn) appCheckBtn.addEventListener("click", async () => {
      if (!api.appUpdate || state.appChecking) return;
      const phaseNow = state.appUpdate && state.appUpdate.phase ? state.appUpdate.phase : "";
      if (phaseNow === "checking" || phaseNow === "downloading" || phaseNow === "installing") return;
      state.appChecking = true;
      renderAppUpdateState();
      let res = null;
      try {
        res = await api.appUpdate.check();
      } catch (e) {
        toast(t("app.toastError", { error: trimText(errText(e), 140) }), "error");
      }
      state.appChecking = false;
      if (res) {
        const wasIdle = res.phase === "idle" && res.checkedAt && res.current && res.current.version;
        applyAppUpdateState(res);
        if (wasIdle) toast(t("app.toastUpToDate", { current: res.current.version }), "info");
        if (res.available === false) toast(t("app.statusDev"), "info");
      } else {
        renderAppUpdateState();
      }
    });
    const appInstallBtn = $("#appInstallBtn");
    if (appInstallBtn) appInstallBtn.addEventListener("click", async () => {
      if (!api.appUpdate || !state.appUpdate || !state.appUpdate.pending) return;
      appInstallBtn.disabled = true;
      try {
        const res = await api.appUpdate.install();
        if (res && res.ok === false && res.error) toast(t("app.toastError", { error: trimText(res.error, 140) }), "error");
      } catch (e) {
        appInstallBtn.disabled = false;
        toast(t("app.toastError", { error: trimText(errText(e), 140) }), "error");
      }
    });
    const appAutoToggle = $("#appAutoToggle");
    if (appAutoToggle) appAutoToggle.addEventListener("click", async () => {
      const cur = state.appUpdate ? state.appUpdate.auto !== false : state.appAuto !== false;
      const next = !cur;
      state.appAuto = next;
      if (state.appUpdate) state.appUpdate = { ...state.appUpdate, auto: next };
      renderSettingsState();
      await saveSetting({ autoAppUpdate: next });
      toast(t(next ? "app.toastAutoOn" : "app.toastAutoOff"), "info");
    });


    const accountModal = $("#accountModal");
    if (accountModal) accountModal.addEventListener("click", (e) => {
      if (e.target.closest("[data-account-close]")) closeAccountModal();
    });
    const accCheck = $("#accountCheck");
    if (accCheck) accCheck.addEventListener("click", async () => {
      if (state.accountBusy) return;
      state.accountBusy = true;
      updateAccountUi();
      let info = null;
      try { info = await refreshAuth(false); } catch { info = null; }
      state.accountBusy = false;
      updateAccountUi();
      if (info && info.ok) toast(t("account.sessionActive", { who: info.email || info.name || "Apple ID" }), "success");
      else { toast(t("toast.sessionOff"), "warning"); closeAccountModal(true); }
    });
    const accOut = $("#accountLogout");
    if (accOut) accOut.addEventListener("click", () => {
      if (state.accountBusy) return;
      if (window.confirm(t("account.logoutConfirm"))) performLogout();
    });


    const verList = $("#modalVersionList");
    if (verList) verList.addEventListener("click", (e) => {
      const opt = e.target.closest("[data-version-index]");
      if (!opt) return;
      pickVersion(Number(opt.dataset.versionIndex));
    });
  }

  async function initReal() {
    if (!REAL || realBooted) return;
    realBooted = true;
    document.documentElement.classList.add("is-electron");
    try { api.onDownloadLine(onRealDownloadLine); } catch { }
    if (api.device && typeof api.device.onLine === "function") {
      try { api.device.onLine(onRealInstallLine); } catch { }
    }
    initCore();
    initAppUpdate();
    try {
      const info = await api.appInfo();
      state.appInfo = info || null;
      if (info && info.downloadsDir) state.downloadsDir = info.downloadsDir;
    } catch { state.appInfo = null; }
    updatePathsUi();
    await loadSettings();


    refreshDevice(false).catch(() => {});
    const authPromise = refreshAuth(false).catch(() => null);
    await loadLibrary(false);
    renderStats(false);
    const stale = !state.lastCheckAt || Date.now() - state.lastCheckAt > 6 * 60 * 60 * 1000;
    if (state.autoUpdate && navigator.onLine && stale) {
      window.setTimeout(() => { if (state.autoUpdate) runCatalogCheck(); }, 3500);
    }
    window.setInterval(() => {
      if (state.autoUpdate && navigator.onLine && !document.hidden) runCatalogCheck();
    }, 6 * 60 * 60 * 1000);
    window.addEventListener("online", () => { if (REAL) refreshDevice(false); });
    window.addEventListener("focus", () => { if (REAL && !state.device) refreshDevice(false); });
    authPromise.then((auth) => {
      if (!auth || !auth.ok) {
        window.setTimeout(() => { if (!state.auth.ok) toast(t("toast.loginNeeded"), "warning"); }, 900);
      }
    });
  }




  function initEvents() {
    const stage = $("#stage");
    const dock = $("#dock");

    document.addEventListener("click", (e) => {
      const langBtn = e.target.closest("[data-lang]");
      if (langBtn) { setLanguage(langBtn.dataset.lang); return; }
      const scaleBtn = e.target.closest("[data-scale]");
      if (scaleBtn) { setScale(Number(scaleBtn.dataset.scale)); return; }
      const navEl = e.target.closest("[data-nav]");
      if (navEl) {
        const nav = navEl.dataset.nav;
        if (state.view === nav) window.scrollTo({ top: 0, behavior: "smooth" });
        else switchView(nav);
        return;
      }
      const goto = e.target.closest("[data-goto]");
      if (goto) switchView(goto.dataset.goto);
    });

    $$(".dock-item", dock).forEach((item) => {
      item.addEventListener("pointerenter", syncWaveExpanded);
      item.addEventListener("pointerleave", syncWaveExpanded);
      item.addEventListener("focus", syncWaveExpanded);
      item.addEventListener("blur", syncWaveExpanded);
    });

    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => positionWave());
      $$(".dock-item", dock).forEach((el) => ro.observe(el));
      ro.observe(dock);
    }
    window.addEventListener("resize", positionWave);


    const heroForm = $("#heroForm");
    heroForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = $("#heroSearch").value.trim();
      setCatalogQuery(val, true);
    });


    const restoreForm = $("#restoreForm");
    if (restoreForm) {
      restoreForm.addEventListener("submit", (e) => {
        e.preventDefault();
        restoreQuery($("#restoreInput").value);
      });
    }
    const restoreModal = $("#restoreModal");
    if (restoreModal) {
      restoreModal.addEventListener("click", (e) => {
        if (e.target.closest("[data-restore-close]")) { closeRestoreModal(); return; }
        const dl = e.target.closest("[data-mask-dl]");
        if (dl) {
          const id = Number(dl.dataset.maskDl);
          if (!appById(id)) return;
          closeRestoreModal();
          if (downloadFor(id)) switchView("downloads");
          else startDownload(id);
          return;
        }
        const open = e.target.closest("[data-mask-open]");
        if (open) {
          const id = Number(open.dataset.maskOpen);
          closeRestoreModal();
          openModal(id);
          return;
        }
        const brandOpen = e.target.closest("[data-brand-open]");
        if (brandOpen) { openBrandModal(brandOpen.dataset.brandOpen); return; }
      });
      restoreModal.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const row = e.target.closest(".r-row[data-mask-open]");
        if (!row || e.target !== row) return;
        e.preventDefault();
        const id = Number(row.dataset.maskOpen);
        closeRestoreModal();
        openModal(id);
      });
    }

    stage.addEventListener("click", (e) => {
      const rq = e.target.closest("[data-restore-query]");
      if (rq) {
        const input = $("#restoreInput");
        if (input) input.value = rq.dataset.restoreQuery;
        restoreQuery(rq.dataset.restoreQuery);
        return;
      }
      if (e.target.closest("#restoreAllBtn")) { openAllBrands(); return; }
      const quick = e.target.closest(".quick-chip[data-quick]");
      if (quick) { setCatalogQuery(quick.dataset.quick); return; }
      const action = e.target.closest("[data-card-action]");
      if (action) { handleCardAction(Number(action.dataset.cardAction)); return; }
      const card = e.target.closest(".app-card[data-app-id]");
      if (card) openModal(Number(card.dataset.appId));
    });
    stage.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const card = e.target.closest(".app-card[data-app-id]");
      if (!card || e.target.closest("button")) return;
      e.preventDefault();
      openModal(Number(card.dataset.appId));
    });


    const catSearch = $("#catSearch");
    catSearch.addEventListener("input", (e) => {
      state.catalog.q = e.target.value;
      state.catalog.page = 1;
      renderCatalog();
    });
    $("#catClear").addEventListener("click", () => {
      state.catalog.q = "";
      state.catalog.page = 1;
      catSearch.value = "";
      renderCatalog();
      catSearch.focus({ preventScroll: true });
    });
    $("#catReset").addEventListener("click", resetCatalogFilters);
    $("#sortSeg").addEventListener("click", (e) => {
      const b = e.target.closest("[data-sort]");
      if (!b) return;
      state.catalog.sort = b.dataset.sort;
      state.catalog.page = 1;
      renderCatalog();
    });
    $("#catChips").addEventListener("click", (e) => {
      const b = e.target.closest("[data-genre]");
      if (!b) return;
      state.catalog.genre = b.dataset.genre;
      state.catalog.page = 1;
      renderCatalog();
    });
    $("#catPager").addEventListener("click", (e) => {
      const b = e.target.closest("[data-page]");
      if (!b || b.disabled || b.classList.contains("active")) return;
      goCatalogPage(Number(b.dataset.page));
    });
    $("#catRefresh").addEventListener("click", () => { runCatalogCheck(); });


    $("#purSearch").addEventListener("input", (e) => {
      state.purchases.q = e.target.value;
      renderPurchases();
    });
    $("#purFilter").addEventListener("click", (e) => {
      const b = e.target.closest("[data-filter]");
      if (!b) return;
      state.purchases.filter = b.dataset.filter;
      renderPurchases();
    });
    $("#purList").addEventListener("click", (e) => {
      const b = e.target.closest("[data-pur-action]");
      if (!b) return;
      handleCardAction(Number(b.dataset.purAction));
    });
    $("#purRefresh").addEventListener("click", () => {
      if (REAL) { loadPurchases(true); return; }
      if (state.purchasesBusy) return;
      state.purchasesBusy = true;
      renderPurchasesBusy();
      window.setTimeout(() => {
        state.purchasesBusy = false;
        renderPurchasesBusy();
        toast(t("toast.purchasesUpdated", { n: PURCHASES.length }), "success");
      }, 850);
    });


    $("#dlList").addEventListener("click", (e) => {
      const cancel = e.target.closest("[data-dl-cancel]");
      if (cancel) {
        const key = Number(cancel.dataset.dlCancel);
        const idx = state.downloads.findIndex((d) => d.key === key);
        if (idx >= 0) {
          const removed = state.downloads[idx];
          state.downloads.splice(idx, 1);
          if (REAL && removed && removed.jobId) {
            try { api.cancel(removed.jobId); } catch { }
          }
          toast(t("toast.downloadCanceled"), "info");
          renderDownloads();
          syncAppActions();
          updateDockBadge();
          requestAnimationFrame(positionWave);
        }
        return;
      }
      const install = e.target.closest("[data-dl-install]");
      if (install) {
        const key = Number(install.dataset.dlInstall);
        const d = state.downloads.find((x) => x.key === key);
        if (!d || d.status !== "done" || d.installing || d.installed) return;
        if (REAL) { installDownloadEntry(d); return; }
        d.installing = true;
        renderDownloads();
        window.setTimeout(() => {
          if (!state.downloads.includes(d)) return;
          d.installing = false;
          d.installed = true;
          if (state.view === "downloads") renderDownloads();
          const app = appById(d.appId);
          if (app) toast(t("toast.installed", { name: app.name }), "success");
        }, 1400);
      }
    });
    $("#dlClear").addEventListener("click", () => {
      const before = state.downloads.length;
      state.downloads = state.downloads.filter((d) => !(d.status === "done" && !d.installing));
      if (state.downloads.length === before) return;
      renderDownloads();
      syncAppActions();
      updateDockBadge();
      requestAnimationFrame(positionWave);
    });


    $("#ipaList").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ipa-install]");
      if (!btn) return;
      const id = Number(btn.dataset.ipaInstall);
      const f = state.files.find((x) => x.id === id);
      if (!f || f.installing || f.installed) return;
      if (REAL) {
        if (f.installing || f.installed) return;
        const jobId = newInstallJobId("ipa");
        f.installing = true;
        f.installJobId = jobId;
        f.installLine = "";
        renderIpa();
        installFile(f.file, appById(f.appId), jobId).then((res) => {
          if (f.installJobId === jobId) {
            f.installing = false;
            f.installJobId = "";
            f.installLine = "";
          }
          f.installed = !!(res && res.ok);
          if (state.view === "ipa") renderIpa();
        });
        return;
      }
      f.installing = true;
      renderIpa();
      window.setTimeout(() => {
        if (!state.files.includes(f)) return;
        f.installing = false;
        f.installed = true;
        if (state.view === "ipa") renderIpa();
        const app = appById(f.appId);
        if (app) toast(t("toast.installed", { name: app.name }), "success");
      }, 1400);
    });
    $("#ipaCopy").addEventListener("click", async () => {
      const path = $("#ipaPath").textContent.trim();
      await copyText(path);
      toast(t("toast.pathCopied"), "success");
    });


    $("#autoToggle").addEventListener("click", () => {
      state.autoUpdate = !state.autoUpdate;
      savePrefs();
      renderSettingsState();
      if (REAL) saveSetting({ autoUpdate: state.autoUpdate });
      toast(t(state.autoUpdate ? "toast.autoOn" : "toast.autoOff"), "info");
    });
    $("#checkBtn").addEventListener("click", async () => {
      if (state.checking) return;
      state.checking = true;
      renderSettingsState();
      await runCatalogCheck();
      state.checking = false;
      renderSettingsState();
    });


    $("#modal").addEventListener("click", (e) => {
      if (e.target.closest("[data-modal-close]")) closeModal();
    });
    $("#modalDownload").addEventListener("click", () => {
      const app = appById(state.modalAppId);
      if (!app) return;
      const existing = downloadFor(app.id);
      const sel = REAL && state.selectedVersion && state.selectedVersion.appId === app.id ? { ...state.selectedVersion } : null;
      closeModal();
      if (existing) { switchView("downloads"); return; }
      if (REAL) startDownload(app.id, sel ? { version: sel.version, versionId: sel.versionId } : {});
      else startDownload(app.id);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      const restoreModalEl = $("#restoreModal");
      if (restoreModalEl && !restoreModalEl.hidden) { closeRestoreModal(); return; }
      const loginModalEl = $("#loginModal");
      if (REAL && loginModalEl && !loginModalEl.hidden) { closeLoginModal(); return; }
      const accountModalEl = $("#accountModal");
      if (REAL && accountModalEl && !accountModalEl.hidden) { closeAccountModal(); return; }
      const modal = $("#modal");
      if (modal && !modal.hidden) closeModal();
    });

    window.addEventListener("hashchange", () => {
      const name = location.hash.replace(/^#/, "");
      if (VIEWS.includes(name) && name !== state.view) switchView(name, { keepHash: true, silent: true });
    });

    if (REAL) initRealEvents();
  }




  function blockWhileLocked(e) {
    if (!state.restartLocked) return;
    if (e.target && e.target.closest && e.target.closest("#toastStack")) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  function init() {
    ["click", "keydown", "keypress", "input", "change", "submit", "pointerdown", "mousedown", "wheel", "touchstart"].forEach((type) => {
      document.addEventListener(type, blockWhileLocked, { capture: true, passive: false });
    });
    applyInitialScale();
    applyI18n();
    updateRestoreStatic();
    renderSettingsState();
    setStatusBusy(false);
    updateDockBadge();
    initEvents();
    initMaskedEvents();

    const hashView = location.hash.replace(/^#/, "");
    const initial = VIEWS.includes(hashView) ? hashView : (VIEWS.includes(prefs.view) ? prefs.view : "home");
    switchView(initial, { keepHash: VIEWS.includes(hashView), silent: true });

    document.title = REAL ? "XOLIRX IPA" : (state.lang === "en" ? "XOLIRX IPA — minimal redesign" : "XOLIRX IPA — минимальный редизайн");
    requestAnimationFrame(() => {
      positionWave();
      requestAnimationFrame(() => {
        positionWave();
        const dock = $("#dock");
        if (dock) dock.classList.add("is-ready");
      });
    });
    window.setInterval(tickDownloads, 400);
    if (REAL) initReal();
  }

  window.__xolirxPreview = {
    state, switchView, setLanguage, setScale, openModal, closeModal, runCatalogCheck,
    startDownload, renderCatalog, renderDownloads, toast, t,
    restoreQuery, restoreResolve, openBrandModal, openAllBrands, closeRestoreModal,
    renderMasked, chooseMaskedMode, maskedScopeFromQuery, computeMaskedResults, maskedScopeCount,
    startMaskedAnalysis, submitMaskedQuery, maskedBack, resetMasked, maskedSwitchMode, showMoreMasked
  };

  init();
})();
