/* ==========================================================================
 * FitnessKind Unified Community Map v4.0 (C.Map & Home Studios & Studio Manager)
 * Ein einziger gemeinsamer Karten-Kern fuer:
 *   - WebApp Member & Windows Member App:
 *       mode = "community" (BitMes, Cluster, Wetter, Heatmap, 3D-Globus,
 *                           Entdeckt-Prozent, Datenschutz, C.Map-Einstellungen)
 *       mode = "studios"   (gleiche Map-Logik, gleiche Marker, Studio-Leiste)
 *   - WebTool & Windows Studio Manager:
 *       mode = "manager"   (gleiche Map-Logik fuer Studios + anonymisierte
 *                           Heatmap + Live-Wetter + Globus, OHNE private
 *                           Kundenstandorte!)
 *
 * Grundsaetze:
 *   - Eigener FitnessKind-Stil, keine Fremd-Assets, keine UI-Emojis.
 *   - Keine leere beige Karte (Tile-Fallback + Offline-Vektorraster + Fehlerbar).
 *   - Keine Fake-Werte (echtes Open-Meteo Wetter, echte Cluster-Zahlen,
 *     anonymisierte Heatmap >= 3, ehrliches Opt-in Entdeckt-Prozent).
 *   - Jede Zahl mit Quelle und Zeitpunkt (Europe/Berlin).
 *   - Datenschutz: Standard "Niemand", Genauigkeit "Ungefaehr" (empfohlen),
 *     Geist-Modus sofort, Mitarbeiter ohne private Kundenstandorte.
 *   - Menue in der C.Map enthaelt nur C.Map-Einstellungen (kein App-Menue).
 * ========================================================================== */
(function (global) {
  "use strict";

  const VERSION = "4.0.0";
  const MIN_HEATMAP_GROUP = 3;
  const DEFAULT_CENTER = { lat: 50.9375, lng: 6.9603 }; // Koeln / Rheinland
  const DEFAULT_ZOOM = 10.5;
  const GLOBE_THRESHOLD = 3.25;
  const DACH_REF_CELLS = 12500; // ehrliche Referenz: ~2x2 km Raster DACH-Kernregion
  const WORLD_REF_CELLS = 12750000; // Landflaeche ~148 Mio km2 / ~11,6 km2 pro Rasterfeld

  // Kompakte, lizenzfreie Welt-Kontinent-Polygone fuer den interaktiven 3D-Globus (eigene Daten)
  const WORLD_CONTINENTS = [
    // Europa
    [[36,-9],[43,-9],[44,-2],[48,-4],[51,2],[54,8],[58,5],[63,5],[70,20],[70,31],[66,40],[60,30],[55,21],[54,14],[50,15],[46,14],[44,12],[40,18],[38,24],[41,29],[45,30],[47,39],[55,48],[60,55],[67,58],[58,60],[50,52],[45,40],[42,27],[37,22],[39,15],[43,8],[41,2],[36,-5]],
    // Britische Inseln
    [[50,-5],[53,-4],[58,-5],[58,-2],[53,1],[51,1]],
    // Afrika
    [[36,-6],[37,10],[32,15],[31,32],[22,37],[12,44],[11,51],[2,45],[-10,40],[-26,33],[-34,25],[-34,18],[-22,14],[-12,13],[-4,11],[4,9],[6,2],[5,-8],[14,-17],[21,-17],[28,-13],[34,-7]],
    // Madagaskar
    [[-12,49],[-16,50],[-25,47],[-25,44],[-16,44]],
    // Asien
    [[41,29],[42,41],[47,48],[55,60],[68,68],[72,105],[70,140],[66,175],[60,164],[52,141],[43,132],[38,127],[35,129],[31,122],[22,114],[18,109],[10,106],[1,104],[8,98],[16,96],[22,90],[16,80],[8,77],[22,69],[25,62],[27,56],[30,48],[21,59],[13,45],[29,35],[36,36]],
    // Japan
    [[31,130],[35,136],[40,140],[44,145],[42,141],[36,140],[33,134]],
    // Indonesien / Inseln
    [[5,95],[-6,106],[-8,116],[-7,108],[1,101]],
    // Australien
    [[-12,131],[-12,142],[-19,147],[-28,153],[-38,148],[-38,140],[-34,135],[-32,126],[-34,115],[-22,114],[-16,123]],
    // Nordamerika
    [[70,-162],[71,-135],[68,-95],[60,-64],[47,-53],[42,-70],[35,-76],[25,-80],[30,-85],[29,-95],[21,-97],[15,-88],[9,-80],[8,-77],[15,-93],[23,-106],[32,-117],[40,-124],[49,-125],[58,-137],[61,-150],[60,-165]],
    // Groendland
    [[60,-44],[68,-53],[76,-68],[82,-35],[76,-19],[68,-26]],
    // Suedamerika
    [[11,-75],[10,-62],[5,-52],[0,-50],[-6,-35],[-16,-39],[-23,-43],[-34,-53],[-42,-65],[-54,-68],[-54,-73],[-42,-74],[-18,-71],[-5,-81],[4,-77]]
  ];

  // Klare geometrische SVG-Symbole (0 Emojis!)
  const SVG = {
    back: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 00.12-.64l-1.92-3.32a.5.5 0 00-.6-.22l-2.39.96a7.03 7.03 0 00-1.63-.94l-.36-2.54a.49.49 0 00-.48-.42h-3.84a.49.49 0 00-.48.42l-.36 2.54c-.58.23-1.12.55-1.63.94l-2.39-.96a.5.5 0 00-.6.22L2.71 8.84a.5.5 0 00.12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 00-.12.64l1.92 3.32a.5.5 0 00.6.22l2.39-.96c.51.39 1.05.71 1.63.94l.36 2.54a.49.49 0 00.48.42h3.84a.49.49 0 00.48-.42l.36-2.54c.58-.23 1.12-.55 1.63-.94l2.39.96a.5.5 0 00.6-.22l1.92-3.32a.5.5 0 00-.12-.64l-2.03-1.58zM12 15.6A3.6 3.6 0 1112 8.4a3.6 3.6 0 010 7.2z"/></svg>`,
    loc: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 8a4 4 0 100 8 4 4 0 000-8zm8.94 3A8.994 8.994 0 0013 3.06V1h-2v2.06A8.994 8.994 0 003.06 11H1v2h2.06A8.994 8.994 0 0011 20.94V23h2v-2.06A8.994 8.994 0 0020.94 13H23v-2h-2.06zM12 19a7 7 0 110-14 7 7 0 010 14z"/></svg>`,
    compass: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1010 10A10 10 0 0012 2zm2.19 12.19L6 18l3.81-8.19L18 6l-3.81 8.19zM12 10.9a1.1 1.1 0 101.1 1.1 1.1 1.1 0 00-1.1-1.1z"/></svg>`,
    building: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>`,
    route: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.71 11.29l-9-9a1 1 0 00-1.42 0l-9 9a1 1 0 000 1.42l9 9a1 1 0 001.42 0l9-9a1 1 0 000-1.42zM14 14.5V12h-4v3H8v-4a1 1 0 011-1h5V7.5l3.5 3.5-3.5 3.5z"/></svg>`,
    checkin: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>`,
    bitme: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 12a4 4 0 100-8 4 4 0 000 8zm0 2c-3 0-8 1.5-8 4v2h16v-2c0-2.5-5-4-8-4z"/></svg>`,
    globe: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><line x1="3" y1="12" x2="21" y2="12"/></svg>`,
    layers: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2L2 7l10 5 10-5-10-5zm0 12.2L4.2 10.3 2 11.4l10 5 10-5-2.2-1.1L12 14.2zm0 4L4.2 14.3 2 15.4l10 5 10-5-2.2-1.1L12 18.2z"/></svg>`,
    ghost: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3a7 7 0 00-7 7v10l2.5-2 2.5 2 2-2 2 2 2.5-2L19 20V10a7 7 0 00-7-7z"/><circle cx="9.5" cy="10.5" r="1" fill="currentColor"/><circle cx="14.5" cy="10.5" r="1" fill="currentColor"/></svg>`,
    weather: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 10h-1.26A6 6 0 106 16h12a4 4 0 000-6z"/><line x1="8" y1="19" x2="7" y2="21"/><line x1="12" y1="19" x2="11" y2="21"/><line x1="16" y1="19" x2="15" y2="21"/></svg>`,
    heatmap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3" fill="currentColor"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="10" stroke-dasharray="3 3"/></svg>`,
    friends: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 11a3 3 0 100-6 3 3 0 000 6zM8 11a3 3 0 100-6 3 3 0 000 6zm0 2c-2.67 0-8 1.34-8 4v2h10v-2c0-1.48.78-2.75 2-3.45C10.95 13.2 9.48 13 8 13zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45v2h7v-2c0-2.66-5.33-4-8-4z"/></svg>`,
    star: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.27 5.82 22 7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>`,
    plus: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>`,
    minus: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 13H5v-2h14v2z"/></svg>`,
    ext: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
    shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 2l7 4v6c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-4z"/></svg>`,
    refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 11-2.12-9.36L23 10"/></svg>`
  };

  // State
  let bridge = null;
  let hostEl = null;
  let mode = "studios"; // "studios" | "community" | "manager"
  let mapCenter = { lat: DEFAULT_CENTER.lat, lng: DEFAULT_CENTER.lng };
  let mapZoom = DEFAULT_ZOOM;
  let preGlobeZoom = 10.5;
  let studioFilterKey = "all";
  let focusedStudioKey = "";
  let isRoutePlannerActive = false;
  let selectedRouteStudio = null;
  let studiosMeta = { source: "Cloud (studios)", syncedAt: Date.now(), error: "" };
  let presenceMeta = { source: "Cloud (community_map_presence)", syncedAt: 0, error: "" };
  let heatmapMeta = { source: "Cloud (community_map_heatmap)", syncedAt: 0, error: "" };
  let tileErrorState = { failed: 0, loaded: 0, provider: "CARTO Basemaps", lastErrAt: 0 };
  let mapApiState = {
    provider: "carto",
    providerLabel: "CARTO Basemaps",
    apiKey: "",
    apiKeyMasked: "",
    configured: false,
    status: "checking", // "checking" | "ok" | "missing" | "invalid"
    errorReason: "",
    checkedAt: 0,
    lastTestedAt: 0,
    source: "Cloud (admin_config/map_config)"
  };
  let unsubMapConfig = null;
  let lastProbedApiKey = "__unset__";

  let ownLocation = null; // { lat, lng, accuracy, updatedAt, label }
  let livePresences = []; // Array of community_map_presence docs
  let liveHeatmapCells = []; // Array of community_map_heatmap docs
  let unsubPresence = null;
  let unsubHeatmap = null;
  let qrRotateTimer = null;
  let dragState = null;
  let weatherAnimRaf = null;
  let weatherDebounceTimer = null;
  let weatherParticles = [];
  let layersMenuOpen = false;
  let lastRenderStateHash = "";

  // Live Weather State (keine Fake-Werte!)
  let weatherView = { status: "idle", temp: null, code: null, condition: "", isDay: 1, source: "Open-Meteo", updatedAt: 0, key: "" };
  let weatherStudio = { status: "idle", temp: null, code: null, condition: "", isDay: 1, source: "Open-Meteo", updatedAt: 0, studioName: "", key: "" };
  const weatherCache = new Map();
  const bitMeRenderCache = new Map();

  // Permissions live status
  let permStatus = {
    location: { state: "unknown", label: "Standort", detail: "Noch nicht geprueft", checkedAt: 0 },
    notifications: { state: "unknown", label: "Benachrichtigungen", detail: "Noch nicht geprueft", checkedAt: 0 },
    camera: { state: "unknown", label: "Kamera (Selfie / BitMe)", detail: "Noch nicht geprueft", checkedAt: 0 },
    photos: { state: "unknown", label: "Fotos / Medien", detail: "System-Auswahldialog bei Bedarf", checkedAt: 0 }
  };
  let permBannerDismissedAt = 0;

  // Map Privacy & Layer Settings (Standard: Niemand + Ungefaehr + Entdeckt Aus)
  let settings = loadLocalSettings();
  let discoveredCells = loadLocalDiscoveredCells();

  function lsGet(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (_) { return fallback; }
  }
  function lsSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  function loadLocalSettings() {
    const saved = lsGet("fk_cmap_settings_v4", {}) || {};
    const shareMode = ["none", "friends", "community"].includes(saved.shareMode) ? saved.shareMode : "none";
    return {
      shareMode,
      precision: saved.precision === "exact" ? "exact" : "approx",
      ghostMode: shareMode === "none" ? true : !!saved.ghostMode,
      layerWeather: saved.layerWeather !== false,
      layerHeatmap: !!saved.layerHeatmap,
      layerStudios: saved.layerStudios !== false,
      layerFriends: saved.layerFriends !== false,
      discoverEnabled: !!saved.discoverEnabled,
      mapNotifications: !!saved.mapNotifications,
      consentAcceptedAt: Number(saved.consentAcceptedAt || 0) || 0,
      updatedAt: Number(saved.updatedAt || 0) || Date.now()
    };
  }

  function loadLocalDiscoveredCells() {
    const arr = lsGet("fk_cmap_discovered_v4", []);
    return Array.isArray(arr) ? arr.map(String).slice(0, 500) : [];
  }

  function persistSettings() {
    settings.updatedAt = Date.now();
    lsSet("fk_cmap_settings_v4", settings);
    lsSet("fk_cmap_discovered_v4", settings.discoverEnabled ? discoveredCells : []);
    const user = getCurrentUser();
    if (mode !== "manager" && user && user.uid && !user.isGuest && window.FKCloud && typeof window.FKCloud.saveUserMapSettings === "function") {
      window.FKCloud.saveUserMapSettings(
        user.uid,
        settings,
        settings.discoverEnabled ? discoveredCells : []
      ).catch(() => {});
    }
  }

  function hydrateSettingsFromUser() {
    if (mode === "manager") {
      // Studio Manager: Studios + Heatmap aktiv, niemals private Standort-Freigabe
      settings.layerStudios = true;
      settings.layerHeatmap = true;
      settings.layerFriends = false;
      return;
    }
    const user = getCurrentUser();
    if (user && user.uid && !user.isGuest && window.FKCloud && typeof window.FKCloud.loadUserMapSettings === "function") {
      window.FKCloud.loadUserMapSettings(user.uid).then(ms => {
        if (!ms || typeof ms !== "object") return;
        if (Number(ms.updatedAt || 0) > Number(settings.updatedAt || 0)) {
          const sm = ["none", "friends", "community"].includes(ms.shareMode) ? ms.shareMode : "none";
          settings = Object.assign({}, settings, {
            shareMode: sm,
            precision: ms.precision === "exact" ? "exact" : "approx",
            ghostMode: sm === "none" ? true : !!ms.ghostMode,
            layerWeather: ms.layerWeather !== false,
            layerHeatmap: !!ms.layerHeatmap,
            layerStudios: ms.layerStudios !== false,
            layerFriends: ms.layerFriends !== false,
            discoverEnabled: !!ms.discoverEnabled,
            mapNotifications: !!ms.mapNotifications,
            consentAcceptedAt: Number(ms.consentAcceptedAt || 0) || settings.consentAcceptedAt,
            updatedAt: Number(ms.updatedAt || Date.now())
          });
          lsSet("fk_cmap_settings_v4", settings);
        }
        if (Array.isArray(ms.discoveredCells) && settings.discoverEnabled) {
          discoveredCells = Array.from(new Set(discoveredCells.concat(ms.discoveredCells.map(String)))).slice(0, 500);
          lsSet("fk_cmap_discovered_v4", discoveredCells);
        }
        renderOverlaysAndBars();
      }).catch(() => {});
    }
  }

  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeKey(name) {
    return String(name || "")
      .trim()
      .toLowerCase()
      .replace(/^fitnessking\s+/i, "")
      .replace(/^fitnessqueen\s+/i, "")
      .replace(/^fitnesskind\s+/i, "")
      .trim();
  }

  function formatBerlinTime(ts) {
    try {
      return new Date(Number(ts || Date.now())).toLocaleTimeString("de-DE", {
        timeZone: "Europe/Berlin",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch (_) {
      return "--:--";
    }
  }

  function formatBerlinDate(ts) {
    if (!ts) return "Unbekannt";
    try {
      return new Date(Number(ts)).toLocaleDateString("de-DE", {
        timeZone: "Europe/Berlin",
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
      });
    } catch (_) {
      return "Unbekannt";
    }
  }

  function formatRelativeAge(ts) {
    if (!ts) return "unbekannt";
    const diffMin = Math.max(0, Math.round((Date.now() - Number(ts)) / 60000));
    if (diffMin <= 1) return "jetzt";
    if (diffMin < 60) return `vor ${diffMin} Min.`;
    const hrs = Math.floor(diffMin / 60);
    if (hrs < 24) return `vor ${hrs} Std.`;
    return formatBerlinDate(ts);
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatDistanceKm(km) {
    if (!Number.isFinite(km)) return "";
    if (km < 1) return `${Math.max(50, Math.round(km * 20) * 50)} m`;
    if (km < 10) return `${km.toFixed(1).replace(".", ",")} km`;
    return `${Math.round(km)} km`;
  }

  function getCurrentUser() {
    return (bridge && typeof bridge.getCurrentUser === "function" ? bridge.getCurrentUser() : null) || null;
  }

  function getFriendsList() {
    if (mode === "manager") return [];
    const list = (bridge && typeof bridge.getFriends === "function" ? bridge.getFriends() : []) || [];
    return Array.isArray(list) ? list : [];
  }

  function getBrandFallback() {
    const b = (bridge && typeof bridge.getBrandProfile === "function" ? bridge.getBrandProfile() : null)
      || (global.FKBrandHub && typeof global.FKBrandHub.getBrandDisplay === "function" ? global.FKBrandHub.getBrandDisplay() : null)
      || {};
    const media = Array.isArray(b.mediaItems) ? b.mediaItems : [];
    const prim = media.find(m => m && m.id === b.primaryMediaId) || media[0] || null;
    const primaryUrl = String(b.primaryMediaUrl || b.primaryUrl || (prim && prim.url) || "").trim();
    const shortName = String(b.shortName || b.companyName || "FitnessKind").trim();
    const stLine = [b.street, b.houseNumber].filter(Boolean).join(" ").trim();
    const ctLine = [b.zipCode, b.city].filter(Boolean).join(" ").trim();
    const brandAddr = [stLine, ctLine].filter(Boolean).join(", ").trim() || String(b.address || "").trim();
    return { primaryUrl, shortName, brandAddr };
  }

  function composeStudioAddress(s, brandAddr) {
    const st = String(s.street || "").trim();
    const hn = String(s.houseNumber || "").trim();
    const zp = String(s.zipCode || s.zip || "").trim();
    const ct = String(s.city || "").trim();
    const line1 = [st, hn].filter(Boolean).join(" ").trim();
    const line2 = [zp, ct].filter(Boolean).join(" ").trim();
    const joined = [line1, line2].filter(Boolean).join(", ").trim();
    return joined || String(s.address || "").trim() || brandAddr || "";
  }

  function getAllStudios() {
    const raw = (bridge && typeof bridge.getStudiosData === "function" ? bridge.getStudiosData() : []) || [];
    const user = getCurrentUser();
    const brand = getBrandFallback();
    const favKey = normalizeKey((user && (user.favStudio || user.favoriteStudio)) || "");
    const savedRaw = Array.isArray(user && user.studios) ? user.studios : [];
    const savedKeys = new Set(savedRaw.map(normalizeKey).filter(Boolean));
    if (favKey && savedKeys.size > 0) savedKeys.add(favKey);

    return raw.filter(s => s && s.name).map(s => {
      const key = normalizeKey(s.name);
      const lat = Number(s.lat || s.latitude || 0) || 0;
      const lng = Number(s.lng || s.longitude || 0) || 0;
      const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001);
      const distKm = (hasCoords && ownLocation)
        ? haversineKm(ownLocation.lat, ownLocation.lng, lat, lng)
        : null;
      const composedAddress = composeStudioAddress(s, brand.brandAddr);
      const effectiveBanner = String(s.bannerImageUrl || "").trim() || brand.primaryUrl;
      return {
        key,
        docId: s.docId || s.id || key,
        name: s.name,
        displayName: s.name,
        brandShortName: brand.shortName,
        address: composedAddress,
        phone: s.phone || "",
        occupancy: s.occupancy || "gut besucht",
        occupancyUpdatedAt: Number(s.occupancyUpdatedAt || s.updatedAt || studiosMeta.syncedAt || Date.now()),
        openingHours: s.openingHours || "Mo-So: 06:00 - 23:00",
        bannerImageUrl: effectiveBanner,
        googleMapsUrl: s.googleMapsUrl || "",
        reviewUrl: s.reviewUrl || s.googleMapsUrl || ("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(composedAddress || s.name)),
        lat,
        lng,
        hasCoords,
        distKm,
        isFavorite: !!favKey && key === favKey,
        isSelected: savedKeys.size === 0 ? true : savedKeys.has(key)
      };
    });
  }

  function getSelectedStudiosSorted() {
    const all = getAllStudios();
    const sel = all.filter(s => s.isSelected);
    const list = sel.length ? sel : all;
    return list.slice().sort((a, b) => {
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      return a.name.localeCompare(b.name, "de");
    });
  }

  function getFilteredStudios() {
    const all = getAllStudios();
    if (studioFilterKey === "all") return all;
    return all.filter(s => s.key === studioFilterKey);
  }

  function occColorInfo(occ) {
    const lower = String(occ || "").toLowerCase();
    if (lower.includes("wenig") || lower.includes("gering") || lower.includes("leer")) return { color: "#22c55e", pct: 25 };
    if (lower.includes("stark") || lower.includes("hoch")) return { color: "#f97316", pct: 80 };
    if (lower.includes("voll") || lower.includes("ausgelastet")) return { color: "#ef4444", pct: 100 };
    return { color: "#eab308", pct: 50 };
  }

  // Web Mercator projection helpers
  function lngToWorldX(lng, zoom) {
    return ((lng + 180) / 360) * 256 * Math.pow(2, zoom);
  }
  function latToWorldY(lat, zoom) {
    const clamped = Math.max(-85, Math.min(85, lat));
    const rad = (clamped * Math.PI) / 180;
    const n = Math.log(Math.tan(Math.PI / 4 + rad / 2));
    return ((1 - n / Math.PI) / 2) * 256 * Math.pow(2, zoom);
  }
  function worldToLatLng(wx, wy, zoom) {
    const scale = 256 * Math.pow(2, zoom);
    const lng = ((wx / scale) * 360 - 180 + 540) % 360 - 180;
    const n = Math.PI - (2 * Math.PI * wy) / scale;
    const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    return { lat: Math.max(-85, Math.min(85, lat)), lng: Math.max(-180, Math.min(180, lng)) };
  }

  function isGlobeMode() {
    return mapZoom <= GLOBE_THRESHOLD;
  }

  // ==========================================================================
  // BITME AVATAR MARKER RENDERING (einheitlich gross, live aus FKBitMe)
  // ==========================================================================
  function getBitMeDataUrl(profile, fallbackImageUrl, viewMode) {
    const v = viewMode || "full";
    if (profile && typeof profile === "object" && global.FKBitMe && typeof global.FKBitMe.renderToDataUrl === "function") {
      try {
        const key = v + ":" + JSON.stringify(profile);
        if (bitMeRenderCache.has(key)) return bitMeRenderCache.get(key);
        const merged = Object.assign({}, profile, { scene: "transparent", pose: profile.pose || "wave" });
        const url = global.FKBitMe.renderToDataUrl(merged, { size: v === "head" ? 96 : 168, view: v, bg: "transparent" });
        if (url) {
          if (bitMeRenderCache.size > 80) bitMeRenderCache.clear();
          bitMeRenderCache.set(key, url);
          return url;
        }
      } catch (_) {}
    }
    if (fallbackImageUrl && fallbackImageUrl !== "default") return fallbackImageUrl;
    if (global.FKBitMe && typeof global.FKBitMe.renderToDataUrl === "function") {
      try {
        const defKey = v + ":default";
        if (bitMeRenderCache.has(defKey)) return bitMeRenderCache.get(defKey);
        const url = global.FKBitMe.renderToDataUrl({ scene: "transparent", pose: "wave" }, { size: v === "head" ? 96 : 168, view: v, bg: "transparent" });
        bitMeRenderCache.set(defKey, url);
        return url;
      } catch (_) {}
    }
    return "";
  }

  // ==========================================================================
  // BERECHTIGUNGEN PRUEFEN (sichtbar, ehrlich, kein stilles Schlucken)
  // ==========================================================================
  async function refreshPermissionsStatus() {
    const now = Date.now();
    // 1. Standort
    if (!navigator.geolocation) {
      permStatus.location = { state: "unsupported", label: "Standort", detail: "Standortdienst in diesem Browser nicht verfuegbar", checkedAt: now };
    } else if (navigator.permissions && typeof navigator.permissions.query === "function") {
      try {
        const res = await navigator.permissions.query({ name: "geolocation" });
        permStatus.location = {
          state: res.state, // "granted" | "prompt" | "denied"
          label: "Standort",
          detail: res.state === "granted"
            ? "Freigegeben"
            : (res.state === "denied"
                ? "Dauerhaft verweigert (im Browser/System blockiert). Zum Erlauben in den Browser-/App-Einstellungen unter Website-Berechtigungen -> Standort aktivieren."
                : "Noch nicht freigegeben — deshalb kann dein BitMe noch nicht automatisch auf der Map stehen."),
          checkedAt: now
        };
      } catch (_) {
        permStatus.location = { state: ownLocation ? "granted" : "prompt", label: "Standort", detail: ownLocation ? "Freigegeben" : "Noch nicht freigegeben", checkedAt: now };
      }
    } else {
      permStatus.location = { state: ownLocation ? "granted" : "prompt", label: "Standort", detail: ownLocation ? "Freigegeben" : "Noch nicht freigegeben", checkedAt: now };
    }

    // 2. Benachrichtigungen
    if (typeof Notification === "undefined") {
      permStatus.notifications = { state: "unsupported", label: "Benachrichtigungen", detail: "Nicht unterstuetzt", checkedAt: now };
    } else {
      const nState = Notification.permission === "granted" ? "granted" : (Notification.permission === "denied" ? "denied" : "prompt");
      permStatus.notifications = {
        state: nState,
        label: "Benachrichtigungen",
        detail: nState === "granted" ? "Freigegeben" : (nState === "denied" ? "Dauerhaft blockiert — in Browser-/System-Einstellungen wieder erlauben." : "Optional, aktuell nicht aktiviert"),
        checkedAt: now
      };
    }

    // 3. Kamera (Selfie/BitMe)
    if (navigator.permissions && typeof navigator.permissions.query === "function") {
      try {
        const camRes = await navigator.permissions.query({ name: "camera" });
        permStatus.camera = {
          state: camRes.state,
          label: "Kamera (Selfie / BitMe)",
          detail: camRes.state === "granted" ? "Freigegeben" : (camRes.state === "denied" ? "Blockiert — in Browser-/System-Einstellungen unter Kamera erlauben." : "Bei Bedarf fuer BitMe-Selfie anfragbar"),
          checkedAt: now
        };
      } catch (_) {
        permStatus.camera = { state: "prompt", label: "Kamera (Selfie / BitMe)", detail: "Bei Bedarf anfragbar", checkedAt: now };
      }
    }

    permStatus.photos = {
      state: "granted",
      label: "Fotos / Medien",
      detail: "System-Auswahldialog aktiv (kein Dauerzugriff noetig)",
      checkedAt: now
    };

    renderOverlaysAndBars();
  }

  function openPermissionSettingsHelp(permKey) {
    const p = permStatus[permKey] || permStatus.location;
    const isDesktop = !!(global.FKDesktop || /Electron/i.test(navigator.userAgent || ""));
    const existing = document.getElementById("fkMapPermHelpModal");
    if (existing) existing.remove();
    const modal = document.createElement("div");
    modal.id = "fkMapPermHelpModal";
    modal.className = "fk-map-modal-backdrop";
    modal.innerHTML = `
      <div class="fk-map-fixed-modal" role="dialog" aria-modal="true" aria-label="Berechtigung in Einstellungen oeffnen">
        <div class="fk-map-modal-head">
          <h3>Berechtigung: ${esc(p.label)}</h3>
          <button type="button" class="fk-map-modal-x" id="fkPermHelpClose" aria-label="Schliessen">×</button>
        </div>
        <div class="fk-map-modal-body">
          <div class="fk-map-info-card">
            <strong>Aktueller Status: ${esc(p.state === "granted" ? "Erlaubt" : (p.state === "denied" ? "Dauerhaft verweigert" : "Nicht freigegeben"))}</strong>
            <p>${esc(p.detail)}</p>
            <small>Quelle: Geraete-/Browser-Berechtigungen · Stand: ${esc(formatBerlinTime(p.checkedAt || Date.now()))} Uhr</small>
          </div>
          <div class="fk-map-info-card">
            <strong>So erlaubst du ${esc(p.label)} wieder:</strong>
            <p>${isDesktop
              ? "Oeffne Windows-Einstellungen -> Datenschutz & Sicherheit -> Standort / Kamera und aktiviere den Zugriff fuer FitnessKind."
              : "Klicke links in der Browser-Adresszeile auf das Schloss-/Einstellungs-Symbol, stelle die Berechtigung auf „Zulassen“ und tippe danach hier auf „Erneut pruefen“."}</p>
          </div>
        </div>
        <div class="fk-map-modal-foot">
          <button type="button" class="fk-map-btn-sec" id="fkPermHelpLater">Spaeter</button>
          <button type="button" class="fk-map-btn-red" id="fkPermHelpRecheck">Erneut pruefen</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    const close = () => modal.remove();
    modal.onclick = e => { if (e.target === modal) close(); };
    modal.querySelector("#fkPermHelpClose").onclick = close;
    modal.querySelector("#fkPermHelpLater").onclick = close;
    modal.querySelector("#fkPermHelpRecheck").onclick = async () => {
      close();
      await refreshPermissionsStatus();
      if (permKey === "location" && permStatus.location.state !== "denied") {
        requestRealLocation(true);
      }
    };
  }

  // ==========================================================================
  // DATENSCHUTZ-ERKLAERUNG VOR ERSTER STANDORT-FREIGABE (Aufgabe 8)
  // ==========================================================================
  function openPrivacyConsentDialog(targetShareMode, onAccepted) {
    const existing = document.getElementById("fkMapConsentModal");
    if (existing) existing.remove();
    const modal = document.createElement("div");
    modal.id = "fkMapConsentModal";
    modal.className = "fk-map-modal-backdrop";
    modal.innerHTML = `
      <div class="fk-map-fixed-modal" role="dialog" aria-modal="true" aria-label="Datenschutz-Erklaerung Standort">
        <div class="fk-map-modal-head">
          <h3>Datenschutz: Standort-Freigabe</h3>
          <button type="button" class="fk-map-modal-x" id="fkConsentClose" aria-label="Schliessen">×</button>
        </div>
        <div class="fk-map-modal-body">
          <div class="fk-map-info-card">
            <strong>Wer sieht was?</strong>
            <p>Standardmaessig sieht <b>Niemand</b> deinen Standort. Du waehlst selbst zwischen <b>Niemand</b>, <b>Nur Freunde</b> oder <b>Community</b>. Mitarbeiter im Studio Manager sehen niemals private Kundenstandorte, sondern ausschliesslich eine anonymisierte Heatmap ab mindestens ${MIN_HEATMAP_GROUP} Personen.</p>
          </div>
          <div class="fk-map-info-card">
            <strong>Wie genau?</strong>
            <p>Empfohlen und voreingestellt ist <b>Ungefaehr (Stadtteil)</b> statt exakter Hausadresse. Du kannst jederzeit auf <b>Genau</b> wechseln oder zurueckstellen.</p>
          </div>
          <div class="fk-map-info-card">
            <strong>Wie lange &amp; wie abschalten?</strong>
            <p>Dein Standort laeuft automatisch nach 2 Stunden Inaktivitaet ab. Mit einem Tipp auf den <b>Geist-Modus</b> verschwindet dein BitMe sofort von allen fremden Karten — dein eigener Standort bleibt nur fuer dich sichtbar. Ein Verlauf wird nur gespeichert, wenn du „Entdeckt Prozent“ ausdruecklich einschaltest.</p>
          </div>
        </div>
        <div class="fk-map-modal-foot">
          <button type="button" class="fk-map-btn-sec" id="fkConsentCancel">Spaeter</button>
          <button type="button" class="fk-map-btn-red" id="fkConsentAccept">Verstanden &amp; fortfahren</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    const close = () => modal.remove();
    modal.onclick = e => { if (e.target === modal) close(); };
    modal.querySelector("#fkConsentClose").onclick = close;
    modal.querySelector("#fkConsentCancel").onclick = close;
    modal.querySelector("#fkConsentAccept").onclick = () => {
      settings.consentAcceptedAt = Date.now();
      if (targetShareMode) {
        settings.shareMode = targetShareMode;
        settings.ghostMode = targetShareMode === "none";
      }
      persistSettings();
      close();
      if (typeof onAccepted === "function") onAccepted();
    };
  }

  function requestRealLocation(centerAfter) {
    if (mode === "manager") return;
    if (!settings.consentAcceptedAt) {
      openPrivacyConsentDialog(settings.shareMode, () => requestRealLocation(centerAfter));
      return;
    }
    if (!navigator.geolocation) {
      permStatus.location = {
        state: "unsupported",
        label: "Standort",
        detail: "Standortdienst in diesem Browser nicht verfuegbar.",
        checkedAt: Date.now()
      };
      renderOverlaysAndBars();
      return;
    }
    if (permStatus.location.state === "denied") {
      openPermissionSettingsHelp("location");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      pos => {
        const lat = Number(pos.coords.latitude);
        const lng = Number(pos.coords.longitude);
        ownLocation = {
          lat,
          lng,
          accuracy: Math.round(Number(pos.coords.accuracy || 0)),
          updatedAt: Date.now(),
          label: settings.precision === "approx" ? "Stadtteil (ungefaehr)" : "Genauer Standort"
        };
        permStatus.location = { state: "granted", label: "Standort", detail: "Freigegeben", checkedAt: Date.now() };
        recordDiscoveredCell(lat, lng);
        syncOwnPresenceToCloud();
        if (centerAfter) {
          centerOn(lat, lng, Math.max(13, mapZoom));
        } else {
          renderOverlaysAndBars();
        }
      },
      err => {
        const isDenied = err && err.code === 1;
        permStatus.location = {
          state: isDenied ? "denied" : "prompt",
          label: "Standort",
          detail: isDenied
            ? "Standort-Berechtigung dauerhaft verweigert, deshalb kann dein BitMe nicht auf der Map stehen. Bitte in den Browser-/System-Einstellungen wieder erlauben."
            : `Standort konnte nicht ermittelt werden (${(err && err.message) || "Signal nicht verfuegbar"}).`,
          checkedAt: Date.now()
        };
        permBannerDismissedAt = 0;
        renderOverlaysAndBars();
      },
      { enableHighAccuracy: settings.precision === "exact", timeout: 8000, maximumAge: 30000 }
    );
  }

  // ==========================================================================
  // ENTDECKT PROZENT (ehrlich berechnet, Opt-in, keine Fake-Werte)
  // ==========================================================================
  function getCellIdForCoords(lat, lng) {
    const qLat = Math.round(Number(lat) / 0.02) * 0.02;
    const qLng = Math.round(Number(lng) / 0.025) * 0.025;
    return `${qLat.toFixed(2)}_${qLng.toFixed(2)}`;
  }

  function recordDiscoveredCell(lat, lng) {
    if (mode === "manager" || !settings.discoverEnabled) return;
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return;
    const id = getCellIdForCoords(lat, lng);
    if (!discoveredCells.includes(id)) {
      discoveredCells.push(id);
      if (discoveredCells.length > 500) discoveredCells = discoveredCells.slice(-500);
      persistSettings();
    }
  }

  function computeDiscoveredStats() {
    const count = settings.discoverEnabled ? discoveredCells.length : 0;
    const isGlobe = isGlobeMode();
    const denom = isGlobe ? WORLD_REF_CELLS : DACH_REF_CELLS;
    const pct = denom > 0 ? (count / denom) * 100 : 0;
    const formatted = pct === 0
      ? "0 %"
      : (pct < 0.01 ? `${pct.toFixed(4).replace(".", ",")} %` : `${pct.toFixed(2).replace(".", ",")} %`);
    return {
      enabled: settings.discoverEnabled,
      count,
      denom,
      scopeLabel: isGlobe ? "Erde (Landflaeche)" : "Region DACH (~2 km Raster)",
      formatted
    };
  }

  function openDiscoveredModal() {
    const existing = document.getElementById("fkMapDiscoveredModal");
    if (existing) existing.remove();
    const st = computeDiscoveredStats();
    const modal = document.createElement("div");
    modal.id = "fkMapDiscoveredModal";
    modal.className = "fk-map-modal-backdrop";
    modal.innerHTML = `
      <div class="fk-map-fixed-modal" role="dialog" aria-modal="true" aria-label="Entdeckt Prozent Erklaerung">
        <div class="fk-map-modal-head">
          <h3>Entdeckt Prozent</h3>
          <button type="button" class="fk-map-modal-x" id="fkDiscClose" aria-label="Schliessen">×</button>
        </div>
        <div class="fk-map-modal-body">
          <div class="fk-map-info-card">
            <strong>${st.enabled ? `${esc(st.formatted)} entdeckt (${st.count} Felder)` : "Verlauf deaktiviert (0 %)"}</strong>
            <p>Zaehlgrundlage: Jedes eindeutig besuchte oder auf der Karte erkundete Rasterfeld (~2 km × 2 km) zaehlt genau einmal. Bezugsgroesse: <b>${esc(st.scopeLabel)}</b> (${st.denom.toLocaleString("de-DE")} Felder). Kein geschaetzter oder erfundener Wert.</p>
            <small>Quelle: ${st.enabled ? "Eigener Opt-in-Verlauf (Lokal/Cloud)" : "Ausgeschaltet (kein Verlauf gespeichert)"} · Stand: ${esc(formatBerlinTime(Date.now()))} Uhr</small>
          </div>
          <label class="fk-map-toggle-row">
            <div>
              <strong>Entdeckt Prozent aktivieren</strong>
              <span>Speichert besuchte 2-km-Rasterfelder nur nach deiner Freigabe.</span>
            </div>
            <input type="checkbox" id="fkDiscToggle" ${settings.discoverEnabled ? "checked" : ""}>
          </label>
        </div>
        <div class="fk-map-modal-foot">
          <button type="button" class="fk-map-btn-sec" id="fkDiscClear">Verlauf loeschen</button>
          <button type="button" class="fk-map-btn-red" id="fkDiscDone">Fertig</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    const close = () => modal.remove();
    modal.onclick = e => { if (e.target === modal) close(); };
    modal.querySelector("#fkDiscClose").onclick = close;
    modal.querySelector("#fkDiscDone").onclick = close;
    modal.querySelector("#fkDiscToggle").onchange = e => {
      settings.discoverEnabled = !!e.target.checked;
      if (settings.discoverEnabled && ownLocation) recordDiscoveredCell(ownLocation.lat, ownLocation.lng);
      persistSettings();
      renderOverlaysAndBars();
      close();
      openDiscoveredModal();
    };
    modal.querySelector("#fkDiscClear").onclick = () => {
      discoveredCells = [];
      persistSettings();
      renderOverlaysAndBars();
      if (bridge && bridge.toast) bridge.toast("Entdeckt-Verlauf geloescht.");
      close();
    };
  }

  // ==========================================================================
  // LIVE-WETTER (OPEN-METEO — KEINE FAKE-WERTE!)
  // ==========================================================================
  function classifyOpenMeteo(code) {
    const c = Number(code);
    if (!Number.isFinite(c)) return { label: "Unbekannt", anim: "none" };
    if (c === 0) return { label: "Klar", anim: "sun" };
    if (c <= 3) return { label: "Bewoelkt", anim: "clouds" };
    if (c <= 48) return { label: "Nebel", anim: "clouds" };
    if (c <= 57) return { label: "Nieselregen", anim: "rain" };
    if (c <= 67) return { label: "Regen", anim: "rain" };
    if (c <= 77) return { label: "Schnee", anim: "snow" };
    if (c <= 82) return { label: "Regenschauer", anim: "rain" };
    if (c <= 86) return { label: "Schneeschauer", anim: "snow" };
    return { label: "Gewitter", anim: "storm" };
  }

  async function fetchOpenMeteo(lat, lng) {
    const k = `${Number(lat).toFixed(1)}_${Number(lng).toFixed(1)}`;
    const cached = weatherCache.get(k);
    if (cached && (Date.now() - cached.updatedAt) < 5 * 60 * 1000) {
      return cached;
    }
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(Number(lat).toFixed(4))}&longitude=${encodeURIComponent(Number(lng).toFixed(4))}&current=temperature_2m,weather_code,is_day,precipitation,wind_speed_10m&timezone=Europe%2FBerlin`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const json = await res.json();
    const cur = json && json.current;
    if (!cur || !Number.isFinite(Number(cur.temperature_2m))) {
      throw new Error("Keine aktuellen Wetterdaten");
    }
    const cls = classifyOpenMeteo(cur.weather_code);
    const data = {
      status: "ok",
      temp: Math.round(Number(cur.temperature_2m)),
      code: Number(cur.weather_code),
      condition: cls.label,
      anim: cls.anim,
      isDay: Number(cur.is_day != null ? cur.is_day : 1),
      source: "Open-Meteo",
      updatedAt: Date.now(),
      key: k
    };
    weatherCache.set(k, data);
    return data;
  }

  function scheduleWeatherRefresh(immediate) {
    if (!settings.layerWeather) {
      stopWeatherAnim();
      return;
    }
    if (weatherDebounceTimer) clearTimeout(weatherDebounceTimer);
    weatherDebounceTimer = setTimeout(async () => {
      const targetLat = mapCenter.lat;
      const targetLng = mapCenter.lng;
      try {
        const w = await fetchOpenMeteo(targetLat, targetLng);
        weatherView = w;
        ensureWeatherAnim();
      } catch (_) {
        weatherView = {
          status: "error",
          temp: null,
          code: null,
          condition: "Wetter gerade nicht verfuegbar",
          anim: "none",
          isDay: 1,
          source: "Open-Meteo",
          updatedAt: Date.now(),
          key: ""
        };
      }

      // Studio-Wetter fuer fokussiertes / Favoriten-Studio ebenfalls live abrufen
      const sel = getSelectedStudiosSorted();
      const targetSt = sel.find(s => s.key === focusedStudioKey && s.hasCoords) || sel.find(s => s.isFavorite && s.hasCoords) || sel.find(s => s.hasCoords);
      if (targetSt) {
        try {
          const sw = await fetchOpenMeteo(targetSt.lat, targetSt.lng);
          weatherStudio = Object.assign({}, sw, { studioName: targetSt.name });
        } catch (_) {
          weatherStudio = {
            status: "error",
            temp: null,
            condition: "Wetter gerade nicht verfuegbar",
            source: "Open-Meteo",
            updatedAt: Date.now(),
            studioName: targetSt.name
          };
        }
      }
      renderWeatherPill();
    }, immediate ? 80 : 650);
  }

  function renderWeatherPill() {
    if (!hostEl) return;
    const pill = hostEl.querySelector("#fkMapWeatherPill");
    if (!pill) return;
    if (!settings.layerWeather) {
      pill.style.display = "none";
      return;
    }
    pill.style.display = "flex";
    const locLabel = isGlobeMode() ? "Erde" : (studioFilterKey !== "all" ? (getAllStudios().find(s => s.key === studioFilterKey)?.name || "Kartenausschnitt") : "Ausschnitt");
    if (weatherView.status === "ok") {
      const studioPart = (weatherStudio.status === "ok" && weatherStudio.studioName)
        ? ` · ${weatherStudio.studioName}: ${weatherStudio.temp} °C (${weatherStudio.condition})`
        : "";
      pill.innerHTML = `
        <span class="fk-map-wp-icon">${SVG.weather}</span>
        <span><b>${esc(locLabel)}: ${weatherView.temp} °C, ${esc(weatherView.condition)}</b>${esc(studioPart)} · Quelle: ${esc(weatherView.source)} · Stand: ${esc(formatBerlinTime(weatherView.updatedAt))} Uhr</span>`;
    } else if (weatherView.status === "error") {
      pill.innerHTML = `
        <span class="fk-map-wp-icon">${SVG.weather}</span>
        <span>Wetter gerade nicht verfuegbar · Quelle: ${esc(weatherView.source)} · Stand: ${esc(formatBerlinTime(weatherView.updatedAt))} Uhr</span>`;
    } else {
      pill.innerHTML = `
        <span class="fk-map-wp-icon">${SVG.weather}</span>
        <span>Wetter wird geladen (Open-Meteo)…</span>`;
    }
  }

  function stopWeatherAnim() {
    if (weatherAnimRaf) {
      cancelAnimationFrame(weatherAnimRaf);
      weatherAnimRaf = null;
    }
    const cvs = hostEl && hostEl.querySelector("#fkMapWeatherCanvas");
    if (cvs) {
      const ctx = cvs.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, cvs.width, cvs.height);
    }
  }

  function ensureWeatherAnim() {
    if (!hostEl || !settings.layerWeather || weatherView.status !== "ok" || weatherView.anim === "none" || isGlobeMode()) {
      stopWeatherAnim();
      return;
    }
    const cvs = hostEl.querySelector("#fkMapWeatherCanvas");
    if (!cvs) return;
    const rect = cvs.parentElement.getBoundingClientRect();
    const w = Math.max(200, Math.round(rect.width || 420));
    const h = Math.max(200, Math.round(rect.height || 520));
    if (cvs.width !== w || cvs.height !== h) {
      cvs.width = w;
      cvs.height = h;
    }

    const kind = weatherView.anim;
    const targetCount = kind === "rain" || kind === "storm" ? 68 : (kind === "snow" ? 48 : 8);
    if (weatherParticles.length !== targetCount || weatherParticles._kind !== kind) {
      weatherParticles = [];
      weatherParticles._kind = kind;
      for (let i = 0; i < targetCount; i++) {
        weatherParticles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: kind === "rain" || kind === "storm" ? -2.2 - Math.random() * 1.4 : (kind === "snow" ? (Math.random() - 0.5) * 0.9 : 0.25 + Math.random() * 0.35),
          vy: kind === "rain" || kind === "storm" ? 9 + Math.random() * 6 : (kind === "snow" ? 1.1 + Math.random() * 1.3 : 0),
          len: kind === "rain" || kind === "storm" ? 14 + Math.random() * 14 : (kind === "snow" ? 2 + Math.random() * 2.5 : 80 + Math.random() * 120),
          alpha: kind === "clouds" ? 0.08 + Math.random() * 0.08 : 0.32 + Math.random() * 0.38
        });
      }
    }

    if (weatherAnimRaf) return;
    const ctx = cvs.getContext("2d");
    const step = () => {
      if (!hostEl || !hostEl.isConnected || !settings.layerWeather || isGlobeMode()) {
        weatherAnimRaf = null;
        return;
      }
      ctx.clearRect(0, 0, cvs.width, cvs.height);
      const k = weatherView.anim;
      if (k === "rain" || k === "storm") {
        ctx.strokeStyle = "rgba(186,230,253,0.48)";
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (let i = 0; i < weatherParticles.length; i++) {
          const p = weatherParticles[i];
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 1.8, p.y + p.len);
          p.x += p.vx;
          p.y += p.vy;
          if (p.y > cvs.height) { p.y = -20; p.x = Math.random() * (cvs.width + 60); }
          if (p.x < -30) p.x = cvs.width + 20;
        }
        ctx.stroke();
        if (k === "storm" && Math.random() < 0.008) {
          ctx.fillStyle = "rgba(224,242,254,0.14)";
          ctx.fillRect(0, 0, cvs.width, cvs.height);
        }
      } else if (k === "snow") {
        for (let i = 0; i < weatherParticles.length; i++) {
          const p = weatherParticles[i];
          ctx.fillStyle = `rgba(241,245,249,${p.alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.len, 0, Math.PI * 2);
          ctx.fill();
          p.x += p.vx + Math.sin(p.y * 0.02) * 0.35;
          p.y += p.vy;
          if (p.y > cvs.height + 10) { p.y = -10; p.x = Math.random() * cvs.width; }
        }
      } else if (k === "clouds") {
        for (let i = 0; i < weatherParticles.length; i++) {
          const p = weatherParticles[i];
          const g = ctx.createRadialGradient(p.x, p.y, 8, p.x, p.y, p.len);
          g.addColorStop(0, `rgba(203,213,225,${p.alpha.toFixed(2)})`);
          g.addColorStop(1, "rgba(203,213,225,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.len, 0, Math.PI * 2);
          ctx.fill();
          p.x += p.vx;
          if (p.x - p.len > cvs.width) p.x = -p.len;
        }
      } else if (k === "sun") {
        const g = ctx.createRadialGradient(cvs.width * 0.85, 34, 12, cvs.width * 0.85, 34, 210);
        g.addColorStop(0, "rgba(253,224,71,0.16)");
        g.addColorStop(0.5, "rgba(251,146,60,0.06)");
        g.addColorStop(1, "rgba(251,146,60,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, cvs.width, cvs.height);
      }
      weatherAnimRaf = requestAnimationFrame(step);
    };
    weatherAnimRaf = requestAnimationFrame(step);
  }

  // ==========================================================================
  // CLOUD PRESENCE & ANONYMISIERTE HEATMAP
  // ==========================================================================
  function syncOwnPresenceToCloud() {
    if (mode === "manager") return;
    const user = getCurrentUser();
    if (!user || !user.uid || user.isGuest || !window.FKCloud) return;

    const friends = getFriendsList();
    const allowedFriendUids = friends.map(f => String(f.uid || "")).filter(Boolean);
    const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.view_username || user.save_username || "Mitglied";

    if (settings.shareMode === "none" || settings.ghostMode) {
      // Datenschutz: Geist-Modus oder Niemand -> Standortdaten fuer andere sofort entfernen
      if (typeof window.FKCloud.saveCommunityMapPresence === "function") {
        window.FKCloud.saveCommunityMapPresence(user.uid, {
          displayName,
          studio: user.currentStudio || user.favStudio || user.favoriteStudio || "",
          shareMode: settings.shareMode,
          precision: settings.precision,
          ghostMode: true,
          lat: null,
          lng: null,
          bitMeProfile: user.bitMeProfile || null,
          bitMeImageUrl: user.bitMeImageUrl || "",
          bitMeUpdatedAt: user.bitMeUpdatedAt || Date.now(),
          allowedFriendUids
        }).catch(err => {
          presenceMeta.error = (err && err.message) || String(err);
          renderOverlaysAndBars();
        });
      }
      return;
    }

    if (!ownLocation) return;
    if (typeof window.FKCloud.saveCommunityMapPresence === "function") {
      window.FKCloud.saveCommunityMapPresence(user.uid, {
        displayName,
        studio: user.currentStudio || user.favStudio || user.favoriteStudio || "",
        shareMode: settings.shareMode,
        precision: settings.precision,
        ghostMode: false,
        lat: ownLocation.lat,
        lng: ownLocation.lng,
        areaLabel: settings.precision === "approx" ? "Stadtteil (ungefaehr)" : "Genauer Standort",
        bitMeProfile: user.bitMeProfile || null,
        bitMeImageUrl: user.bitMeImageUrl || "",
        bitMeUpdatedAt: user.bitMeUpdatedAt || Date.now(),
        allowedFriendUids
      }).then(() => {
        presenceMeta.error = "";
        presenceMeta.syncedAt = Date.now();
        if (typeof window.FKCloud.reportHeatmapCell === "function") {
          window.FKCloud.reportHeatmapCell(ownLocation.lat, ownLocation.lng, user.currentStudio || user.favStudio || "").catch(() => {});
        }
      }).catch(err => {
        presenceMeta.error = (err && err.message) || String(err);
        renderOverlaysAndBars();
      });
    }
  }

  function startCloudSubscriptions() {
    stopCloudSubscriptions();
    if (!window.FKCloud) return;
    const user = getCurrentUser();

    // 1. Anonymisierte Heatmap (fuer Member & Studio Manager)
    if (typeof window.FKCloud.subscribeCommunityMapHeatmap === "function") {
      unsubHeatmap = window.FKCloud.subscribeCommunityMapHeatmap(
        (cells, meta) => {
          liveHeatmapCells = Array.isArray(cells) ? cells : [];
          heatmapMeta = { source: (meta && meta.source) || "Cloud (community_map_heatmap)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          renderMapCanvas();
          renderHeatmapLegend();
        },
        err => {
          heatmapMeta.error = (err && err.message) || String(err);
          heatmapMeta.syncedAt = Date.now();
          renderOverlaysAndBars();
        }
      );
    }

    // 2. Live BitMe-Standorte — NIEMALS im Studio Manager (Datenschutz: Mitarbeiter ohne private Kundenstandorte!)
    if (mode !== "manager" && user && user.uid && !user.isGuest && typeof window.FKCloud.subscribeCommunityMapPresence === "function") {
      unsubPresence = window.FKCloud.subscribeCommunityMapPresence(
        user.uid,
        (list, meta) => {
          livePresences = Array.isArray(list) ? list : [];
          presenceMeta = { source: (meta && meta.source) || "Cloud (community_map_presence)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          renderOverlaysAndBars();
        },
        err => {
          presenceMeta.error = (err && err.message) || String(err);
          presenceMeta.syncedAt = Date.now();
          renderOverlaysAndBars();
        }
      );
    }
    // 3. Zentrale Karten-API-Konfiguration (admin_config/map_config) live beobachten
    if (typeof window.FKCloud.subscribeMapConfig === "function") {
      unsubMapConfig = window.FKCloud.subscribeMapConfig(
        (cfg, meta) => {
          const nextKey = String((cfg && cfg.apiKey) || "").trim();
          mapApiState.provider = (cfg && cfg.provider) || "carto";
          mapApiState.providerLabel = (cfg && cfg.providerLabel) || "CARTO Basemaps";
          mapApiState.apiKey = nextKey;
          mapApiState.apiKeyMasked = (cfg && cfg.apiKeyMasked) || "";
          mapApiState.configured = !!nextKey;
          mapApiState.lastTestedAt = Number((cfg && cfg.lastTestedAt) || 0);
          mapApiState.source = (meta && meta.source) || (cfg && cfg.source) || "Cloud (admin_config/map_config)";
          if (!nextKey) {
            mapApiState.status = "missing";
            mapApiState.errorReason = "Karten-API-Key fehlt (CARTO Basemaps).";
            mapApiState.checkedAt = Date.now();
            lastProbedApiKey = "";
            if (hostEl) {
              const tl = hostEl.querySelector("#fkMapTiles");
              if (tl) { tl.dataset.lastKey = ""; tl.innerHTML = ""; }
            }
            renderLoadErrorBar();
          } else if (nextKey !== lastProbedApiKey) {
            lastProbedApiKey = nextKey;
            probeCartoApiKey(nextKey);
          }
        },
        err => {
          mapApiState.status = mapApiState.apiKey ? "invalid" : "missing";
          mapApiState.errorReason = "Cloud-Fehler (map_config): " + String((err && err.message) || err);
          mapApiState.checkedAt = Date.now();
          renderLoadErrorBar();
        }
      );
    } else if (!mapApiState.apiKey) {
      mapApiState.status = "missing";
      mapApiState.errorReason = "Karten-API-Key fehlt (CARTO Basemaps).";
      mapApiState.checkedAt = Date.now();
      renderLoadErrorBar();
    }
  }

  async function probeCartoApiKey(apiKey) {
    const cleanKey = String(apiKey || "").trim();
    if (!cleanKey) {
      mapApiState.status = "missing";
      mapApiState.errorReason = "Karten-API-Key fehlt.";
      mapApiState.checkedAt = Date.now();
      renderLoadErrorBar();
      return;
    }
    mapApiState.status = "checking";
    try {
      const bust = Date.now();
      const [r1, r2] = await Promise.all([
        fetch(`https://a.basemaps.cartocdn.com/dark_all/12/2140/1377.png?key=${encodeURIComponent(cleanKey)}&_t=${bust}`, { mode: "cors", cache: "no-store" }),
        fetch(`https://b.basemaps.cartocdn.com/dark_all/6/25/24.png?key=${encodeURIComponent(cleanKey)}&_t=${bust}`, { mode: "cors", cache: "no-store" })
      ]);
      if (r1.status === 401 || r1.status === 403) {
        mapApiState.status = "invalid";
        mapApiState.errorReason = `Karten-API-Key ungültig oder Domain-Einschränkung blockiert (HTTP ${r1.status}).`;
      } else if (r1.status === 429) {
        mapApiState.status = "invalid";
        mapApiState.errorReason = "Karten-API-Kontingent erschöpft (HTTP 429).";
      } else if (!r1.ok) {
        mapApiState.status = "invalid";
        mapApiState.errorReason = `Kartenanbieter meldet HTTP ${r1.status}.`;
      } else {
        const et1 = String(r1.headers.get("etag") || "").toLowerCase();
        const et2 = String(r2.headers.get("etag") || "").toLowerCase();
        const [a1, a2] = await Promise.all([r1.arrayBuffer(), r2.arrayBuffer()]);
        const b1 = new Uint8Array(a1);
        const b2 = new Uint8Array(a2);
        let same = b1.length === b2.length && b1.length > 0;
        if (same) {
          for (let i = 0; i < b1.length; i++) { if (b1[i] !== b2[i]) { same = false; break; } }
        }
        if (et1.includes("wm-") || et2.includes("wm-") || same) {
          mapApiState.status = "invalid";
          mapApiState.errorReason = "Karten-API-Key abgelehnt (CARTO Wasserzeichen „API KEY REQUIRED“ erkannt).";
        } else {
          mapApiState.status = "ok";
          mapApiState.errorReason = "";
        }
      }
    } catch (_) {
      // Bei Offline/CORS-Probe optimistisch erlauben, echte img.onerror greift sonst
      mapApiState.status = "ok";
      mapApiState.errorReason = "";
    }
    mapApiState.checkedAt = Date.now();
    if (hostEl) {
      const tl = hostEl.querySelector("#fkMapTiles");
      if (tl) tl.dataset.lastKey = "";
    }
    renderMapCanvas();
    renderLoadErrorBar();
  }

  function stopCloudSubscriptions() {
    if (typeof unsubPresence === "function") { try { unsubPresence(); } catch (_) {} }
    if (typeof unsubHeatmap === "function") { try { unsubHeatmap(); } catch (_) {} }
    if (typeof unsubMapConfig === "function") { try { unsubMapConfig(); } catch (_) {} }
    unsubPresence = null;
    unsubHeatmap = null;
    unsubMapConfig = null;
  }

  // ==========================================================================
  // BITME ENTITIES + SMART CLUSTERING (Aufgabe 2 & 3)
  // ==========================================================================
  function getVisibleBitMeEntities() {
    if (mode === "manager") return [];
    const out = [];
    const user = getCurrentUser();
    const myUid = user && user.uid ? String(user.uid) : "";
    const friendsByUid = new Map();
    getFriendsList().forEach(f => {
      if (f && f.uid) friendsByUid.set(String(f.uid), f);
    });

    // 1. Eigener BitMe (sichtbar fuer einen selbst, auch im Geist-Modus!)
    if (ownLocation && user) {
      const myName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.view_username || "Ich";
      out.push({
        uid: myUid || "me",
        isSelf: true,
        isFriend: false,
        displayName: "Ich",
        fullName: myName,
        studio: user.currentStudio || user.favStudio || user.favoriteStudio || "",
        lat: ownLocation.lat,
        lng: ownLocation.lng,
        updatedAt: ownLocation.updatedAt || Date.now(),
        precision: settings.precision,
        ghostMode: settings.ghostMode || settings.shareMode === "none",
        shareMode: settings.shareMode,
        bitMeProfile: user.bitMeProfile || null,
        bitMeImageUrl: user.bitMeImageUrl || "",
        profileObj: user,
        friendSince: null,
        distKm: 0
      });
    }

    // 2. Freunde & Community-Mitglieder mit freigegebenem Standort (nur wenn Ebene Freunde aktiv)
    if (settings.layerFriends) {
      livePresences.forEach(p => {
        if (!p || !p.uid || String(p.uid) === myUid) return;
        if (p.ghostMode || p.shareMode === "none") return;
        const lat = Number(p.lat);
        const lng = Number(p.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        const fr = friendsByUid.get(String(p.uid));
        const distKm = ownLocation ? haversineKm(ownLocation.lat, ownLocation.lng, lat, lng) : null;
        out.push({
          uid: String(p.uid),
          isSelf: false,
          isFriend: !!fr || p.shareMode === "friends",
          displayName: p.displayName || (fr && (fr.view_username || fr.save_username)) || "Mitglied",
          fullName: p.displayName || (fr && (fr.view_username || fr.save_username)) || "Mitglied",
          studio: p.studio || (fr && (fr.currentStudio || fr.favStudio || fr.favoriteStudio)) || "",
          lat,
          lng,
          updatedAt: Number(p.updatedAt || Date.now()),
          precision: p.precision === "exact" ? "exact" : "approx",
          ghostMode: false,
          shareMode: p.shareMode || "friends",
          bitMeProfile: p.bitMeProfile || (fr && fr.bitMeProfile) || null,
          bitMeImageUrl: p.bitMeImageUrl || (fr && fr.bitMeImageUrl) || "",
          profileObj: fr || { uid: p.uid, view_username: p.displayName, bitMeProfile: p.bitMeProfile, bitMeImageUrl: p.bitMeImageUrl },
          friendSince: (p.friendsSince && myUid && p.friendsSince[myUid]) ? p.friendsSince[myUid] : (fr && fr.friendSince) || null,
          distKm
        });
      });
    }
    return out;
  }

  function clusterBitMeEntities(entities, leftWorld, topWorld) {
    const CLUSTER_RADIUS = 58;
    const singles = [];
    const pool = [];

    entities.forEach(ent => {
      const px = lngToWorldX(ent.lng, mapZoom) - leftWorld;
      const py = latToWorldY(ent.lat, mapZoom) - topWorld;
      const item = Object.assign({}, ent, { px, py });
      // Eigener BitMe wird nie im Cluster versteckt, wenn Platz ist (ab Zoom >= 11 immer frei)
      if (ent.isSelf && mapZoom >= 10) {
        singles.push(item);
      } else {
        pool.push(item);
      }
    });

    const visited = new Set();
    const clusters = [];
    for (let i = 0; i < pool.length; i++) {
      if (visited.has(i)) continue;
      const seed = pool[i];
      const group = [seed];
      visited.add(i);
      for (let j = i + 1; j < pool.length; j++) {
        if (visited.has(j)) continue;
        const other = pool[j];
        const dx = seed.px - other.px;
        const dy = seed.py - other.py;
        if (Math.hypot(dx, dy) <= CLUSTER_RADIUS) {
          group.push(other);
          visited.add(j);
        }
      }
      if (group.length === 1) {
        singles.push(group[0]);
      } else {
        const avgLat = group.reduce((s, g) => s + g.lat, 0) / group.length;
        const avgLng = group.reduce((s, g) => s + g.lng, 0) / group.length;
        const avgPx = group.reduce((s, g) => s + g.px, 0) / group.length;
        const avgPy = group.reduce((s, g) => s + g.py, 0) / group.length;
        clusters.push({
          id: "cl_" + group.map(g => g.uid).sort().join("_"),
          lat: avgLat,
          lng: avgLng,
          px: avgPx,
          py: avgPy,
          members: group
        });
      }
    }
    return { singles, clusters };
  }

  // ==========================================================================
  // 3D INTERAKTIVER GLOBUS + HEATMAP CANVAS (Aufgabe 5 & 6)
  // ==========================================================================
  function getSolarSubpointUtc() {
    const now = new Date();
    const start = Date.UTC(now.getUTCFullYear(), 0, 0);
    const dayOfYear = Math.floor((now.getTime() - start) / 86400000);
    const decl = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));
    const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60;
    let subLng = (12 - utcHours) * 15;
    if (subLng > 180) subLng -= 360;
    if (subLng < -180) subLng += 360;
    return { lat: decl, lng: subLng };
  }

  function projectGlobe(lat, lng, centerLat, centerLng, cx, cy, R) {
    const phi = lat * Math.PI / 180;
    const lam = lng * Math.PI / 180;
    const phi0 = centerLat * Math.PI / 180;
    const lam0 = centerLng * Math.PI / 180;
    const dLam = lam - lam0;
    const cosC = Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(dLam);
    const x = cx + R * Math.cos(phi) * Math.sin(dLam);
    const y = cy - R * (Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(dLam));
    return { x, y, visible: cosC >= -0.02, depth: cosC };
  }

  function unprojectGlobe(x, y, centerLat, centerLng, cx, cy, R) {
    const nx = (x - cx) / R;
    const ny = (cy - y) / R;
    const rho = Math.hypot(nx, ny);
    if (rho > 0.995) return null;
    const c = Math.asin(rho);
    const phi0 = centerLat * Math.PI / 180;
    const lam0 = centerLng * Math.PI / 180;
    const sinC = Math.sin(c);
    const cosC = Math.cos(c);
    const lat = rho === 0 ? centerLat : Math.asin(cosC * Math.sin(phi0) + (ny * sinC * Math.cos(phi0)) / rho) * 180 / Math.PI;
    const lng = (lam0 + Math.atan2(nx * sinC, rho * Math.cos(phi0) * cosC - ny * Math.sin(phi0) * sinC)) * 180 / Math.PI;
    return { lat: Math.max(-84, Math.min(84, lat)), lng: ((lng + 540) % 360) - 180 };
  }

  function renderGlobeCanvas(w, h) {
    const cvs = hostEl && hostEl.querySelector("#fkMapGlobeCanvas");
    if (!cvs) return;
    if (cvs.width !== w || cvs.height !== h) {
      cvs.width = w;
      cvs.height = h;
    }
    const ctx = cvs.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    // Weltraum-Hintergrund mit ruhigen Sternen
    const bg = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, Math.max(w, h) * 0.72);
    bg.addColorStop(0, "#0b1222");
    bg.addColorStop(1, "#03050a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 65; i++) {
      const sx = ((i * 197 + 31) % 997) / 997 * w;
      const sy = ((i * 353 + 67) % 991) / 991 * h;
      const sr = (i % 3 === 0) ? 1.4 : 0.9;
      ctx.fillStyle = `rgba(226,232,240,${0.25 + (i % 5) * 0.12})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    const scale = 0.28 + ((mapZoom - 1.0) / (GLOBE_THRESHOLD - 1.0)) * 0.14;
    const R = Math.max(96, Math.min(w, h) * Math.max(0.28, Math.min(0.42, scale)));
    const cx = w / 2;
    const cy = h / 2 - 12;

    // Atmosphaeren-Leuchten
    const atmo = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.18);
    atmo.addColorStop(0, "rgba(56,189,248,0.28)");
    atmo.addColorStop(0.55, "rgba(220,38,38,0.12)");
    atmo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = atmo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Ozean-Kugel
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();

    const ocean = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.25, R * 0.1, cx, cy, R);
    ocean.addColorStop(0, "#123456");
    ocean.addColorStop(0.65, "#0b203a");
    ocean.addColorStop(1, "#050d1a");
    ctx.fillStyle = ocean;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    // Gradnetz
    ctx.strokeStyle = "rgba(148,163,184,0.12)";
    ctx.lineWidth = 0.8;
    for (let lat = -60; lat <= 60; lat += 30) {
      ctx.beginPath();
      let started = false;
      for (let lng = -180; lng <= 180; lng += 10) {
        const pt = projectGlobe(lat, lng, mapCenter.lat, mapCenter.lng, cx, cy, R);
        if (pt.visible) {
          if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
        } else { started = false; }
      }
      ctx.stroke();
    }
    for (let lng = -150; lng <= 180; lng += 30) {
      ctx.beginPath();
      let started = false;
      for (let lat = -85; lat <= 85; lat += 8) {
        const pt = projectGlobe(lat, lng, mapCenter.lat, mapCenter.lng, cx, cy, R);
        if (pt.visible) {
          if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
        } else { started = false; }
      }
      ctx.stroke();
    }

    // Kontinente (eigener FitnessKind Dark-Emerald/Slate-Stil)
    WORLD_CONTINENTS.forEach(poly => {
      const pts = poly.map(([la, lo]) => projectGlobe(la, lo, mapCenter.lat, mapCenter.lng, cx, cy, R));
      if (!pts.some(p => p.visible)) return;
      ctx.beginPath();
      pts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = "#1b3a36";
      ctx.fill();
      ctx.strokeStyle = "rgba(94,234,212,0.34)";
      ctx.lineWidth = 1.1;
      ctx.stroke();
    });

    // Live Tag/Nacht-Seite (astronomische Sonnenposition UTC)
    const sun = getSolarSubpointUtc();
    const sunPt = projectGlobe(sun.lat, sun.lng, mapCenter.lat, mapCenter.lng, cx, cy, R);
    const antiSunPt = projectGlobe(-sun.lat, sun.lng > 0 ? sun.lng - 180 : sun.lng + 180, mapCenter.lat, mapCenter.lng, cx, cy, R);
    const nightGrad = ctx.createRadialGradient(antiSunPt.x, antiSunPt.y, R * 0.12, antiSunPt.x, antiSunPt.y, R * 1.42);
    nightGrad.addColorStop(0, "rgba(2,6,23,0.68)");
    nightGrad.addColorStop(0.55, "rgba(2,6,23,0.40)");
    nightGrad.addColorStop(0.78, "rgba(2,6,23,0.08)");
    nightGrad.addColorStop(1, "rgba(2,6,23,0)");
    ctx.fillStyle = nightGrad;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    // Subtiler Sonnenglanz auf Tagseite
    if (sunPt.visible) {
      const dayGlow = ctx.createRadialGradient(sunPt.x, sunPt.y, 4, sunPt.x, sunPt.y, R * 0.85);
      dayGlow.addColorStop(0, "rgba(253,224,71,0.14)");
      dayGlow.addColorStop(1, "rgba(253,224,71,0)");
      ctx.fillStyle = dayGlow;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    }

    // Anonymisierte Heatmap-Wolken auf dem Globus (nur >= MIN_HEATMAP_GROUP)
    if (settings.layerHeatmap) {
      liveHeatmapCells.filter(c => Number(c.activeCount || 0) >= MIN_HEATMAP_GROUP).forEach(cell => {
        const pt = projectGlobe(Number(cell.cellLat), Number(cell.cellLng), mapCenter.lat, mapCenter.lng, cx, cy, R);
        if (!pt.visible) return;
        const intensity = Math.min(1, Number(cell.activeCount) / 25);
        const rad = 16 + intensity * 26;
        const g = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, rad);
        g.addColorStop(0, "rgba(239,68,68,0.75)");
        g.addColorStop(0.45, "rgba(245,158,11,0.45)");
        g.addColorStop(0.75, "rgba(34,197,94,0.28)");
        g.addColorStop(1, "rgba(6,182,212,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Studios auf Globus als klare Punkte
    if (settings.layerStudios) {
      getFilteredStudios().filter(s => s.hasCoords).forEach(st => {
        const pt = projectGlobe(st.lat, st.lng, mapCenter.lat, mapCenter.lng, cx, cy, R);
        if (!pt.visible) return;
        ctx.fillStyle = st.isFavorite ? "#facc15" : "#ef4444";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      });
    }

    // BitMes auf Globus als helle Punkte
    if (mode !== "manager") {
      getVisibleBitMeEntities().forEach(bm => {
        const pt = projectGlobe(bm.lat, bm.lng, mapCenter.lat, mapCenter.lng, cx, cy, R);
        if (!pt.visible) return;
        ctx.fillStyle = bm.isSelf ? "#38bdf8" : "#22c55e";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, bm.isSelf ? 6.5 : 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.8;
        ctx.stroke();
      });
    }

    ctx.restore();

    // Kugelumriss + Hinweis
    ctx.strokeStyle = "rgba(148,163,184,0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(226,232,240,0.75)";
    ctx.font = "600 11px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Globus drehen · Tippen oder Reinzoomen landet sanft auf der Karte", cx, cy + R + 22);
  }

  function renderHeatmapCanvas(w, h, leftWorld, topWorld) {
    const cvs = hostEl && hostEl.querySelector("#fkMapHeatmapCanvas");
    if (!cvs) return;
    if (cvs.width !== w || cvs.height !== h) {
      cvs.width = w;
      cvs.height = h;
    }
    const ctx = cvs.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    if (!settings.layerHeatmap || isGlobeMode()) return;

    // Nur aggregierte, anonymisierte Zellen >= MIN_HEATMAP_GROUP (Datenschutz!)
    const eligible = liveHeatmapCells.filter(c => Number(c.activeCount || 0) >= MIN_HEATMAP_GROUP);
    eligible.forEach(cell => {
      const lat = Number(cell.cellLat);
      const lng = Number(cell.cellLng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const mx = lngToWorldX(lng, mapZoom) - leftWorld;
      const my = latToWorldY(lat, mapZoom) - topWorld;
      if (mx < -160 || mx > w + 160 || my < -160 || my > h + 160) return;

      const count = Number(cell.activeCount || 0);
      const norm = Math.min(1, Math.max(0.25, count / 20));
      const radius = Math.max(38, Math.min(130, 32 + norm * 64 + (mapZoom - 9) * 5));
      const g = ctx.createRadialGradient(mx, my, 4, mx, my, radius);
      if (norm > 0.72) {
        g.addColorStop(0, "rgba(239,68,68,0.62)");
        g.addColorStop(0.38, "rgba(249,115,22,0.44)");
        g.addColorStop(0.68, "rgba(16,185,129,0.26)");
        g.addColorStop(1, "rgba(6,182,212,0)");
      } else {
        g.addColorStop(0, "rgba(245,158,11,0.52)");
        g.addColorStop(0.45, "rgba(16,185,129,0.34)");
        g.addColorStop(0.75, "rgba(56,189,248,0.20)");
        g.addColorStop(1, "rgba(6,182,212,0)");
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(mx, my, radius, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function renderHeatmapLegend() {
    if (!hostEl) return;
    const leg = hostEl.querySelector("#fkMapHeatmapLegend");
    if (!leg) return;
    if (!settings.layerHeatmap) {
      leg.style.display = "none";
      return;
    }
    const eligibleCount = liveHeatmapCells.filter(c => Number(c.activeCount || 0) >= MIN_HEATMAP_GROUP).length;
    leg.style.display = "flex";
    leg.innerHTML = `
      <div class="fk-map-hl-bar"></div>
      <div class="fk-map-hl-txt">
        <strong>Aktive Mitglieder (anonymisiert, ab ${MIN_HEATMAP_GROUP} Personen)</strong>
        <span>${eligibleCount} aktive Zonen · Quelle: ${esc(heatmapMeta.source)} · Stand: ${esc(formatBerlinTime(heatmapMeta.syncedAt || Date.now()))} Uhr</span>
      </div>`;
  }

  // ==========================================================================
  // KARTEN-ZEICHNEN (Kacheln + Heatmap + Studios + BitMes + Cluster / Globus)
  // ==========================================================================
  function centerOn(lat, lng, zoom) {
    mapCenter = {
      lat: Math.max(-84, Math.min(84, Number(lat))),
      lng: ((Number(lng) + 540) % 360) - 180
    };
    if (typeof zoom === "number" && Number.isFinite(zoom)) {
      const prevGlobe = isGlobeMode();
      mapZoom = Math.max(1.2, Math.min(17, zoom));
      if (!prevGlobe && isGlobeMode()) preGlobeZoom = Math.max(8, zoom);
    }
    if (!isGlobeMode() && mapZoom >= 10) {
      recordDiscoveredCell(mapCenter.lat, mapCenter.lng);
    }
    renderMapCanvas();
    renderOverlaysAndBars();
    scheduleWeatherRefresh(false);
  }

  function renderMapCanvas() {
    if (!hostEl) return;
    const viewport = hostEl.querySelector("#fkMapViewport");
    const tileLayer = hostEl.querySelector("#fkMapTiles");
    const markerLayer = hostEl.querySelector("#fkMapMarkers");
    const globeCanvas = hostEl.querySelector("#fkMapGlobeCanvas");
    const heatCanvas = hostEl.querySelector("#fkMapHeatmapCanvas");
    if (!viewport || !tileLayer || !markerLayer) return;

    const w = viewport.clientWidth || 420;
    const h = viewport.clientHeight || 520;

    if (isGlobeMode()) {
      tileLayer.style.display = "none";
      markerLayer.style.display = "none";
      if (heatCanvas) heatCanvas.style.display = "none";
      if (globeCanvas) {
        globeCanvas.style.display = "block";
        renderGlobeCanvas(w, h);
      }
      stopWeatherAnim();
      return;
    }

    if (globeCanvas) globeCanvas.style.display = "none";
    tileLayer.style.display = "block";
    markerLayer.style.display = "block";
    if (heatCanvas) heatCanvas.style.display = "block";

    const zInt = Math.max(4, Math.min(17, Math.round(mapZoom)));
    const scaleFactor = Math.pow(2, mapZoom - zInt);
    const tilePx = 256 * scaleFactor;
    const cx = lngToWorldX(mapCenter.lng, mapZoom);
    const cy = latToWorldY(mapCenter.lat, mapZoom);
    const leftWorld = cx - w / 2;
    const topWorld = cy - h / 2;

    const minTx = Math.floor(leftWorld / tilePx);
    const maxTx = Math.floor((leftWorld + w) / tilePx);
    const minTy = Math.floor(topWorld / tilePx);
    const maxTy = Math.floor((topWorld + h) / tilePx);
    const maxIndex = Math.pow(2, zInt);

    const tileKey = `${mapApiState.status}_${mapApiState.apiKey ? "k" : "0"}_${zInt}_${minTx}_${maxTx}_${minTy}_${maxTy}_${Math.round(leftWorld)}_${Math.round(topWorld)}`;
    if (tileLayer.dataset.lastKey !== tileKey) {
      tileLayer.dataset.lastKey = tileKey;
      if (!mapApiState.apiKey || mapApiState.status === "missing" || mapApiState.status === "invalid") {
        // Nie wieder schwarze Karte mit "API KEY REQUIRED"-Wasserzeichen anzeigen!
        tileLayer.innerHTML = "";
      } else {
        const keyParam = encodeURIComponent(mapApiState.apiKey);
        const tilesHtml = [];
        for (let tx = minTx; tx <= maxTx; tx++) {
          for (let ty = minTy; ty <= maxTy; ty++) {
            if (ty < 0 || ty >= maxIndex) continue;
            const wrapTx = ((tx % maxIndex) + maxIndex) % maxIndex;
            const left = Math.round(tx * tilePx - leftWorld);
            const top = Math.round(ty * tilePx - topWorld);
            const sz = Math.ceil(tilePx) + 1;
            const sub = ["a", "b", "c", "d"][(Math.abs(tx + ty)) % 4];
            const primaryUrl = `https://${sub}.basemaps.cartocdn.com/dark_all/${zInt}/${wrapTx}/${ty}.png?key=${keyParam}`;
            tilesHtml.push(
              `<img class="fk-map-tile" src="${primaryUrl}" alt="" draggable="false" style="left:${left}px;top:${top}px;width:${sz}px;height:${sz}px;">`
            );
          }
        }
        tileLayer.innerHTML = tilesHtml.join("");
        tileLayer.querySelectorAll("img.fk-map-tile").forEach(img => {
          img.onload = () => {
            tileErrorState.loaded++;
            tileErrorState.failed = 0;
            renderLoadErrorBar();
          };
          img.onerror = () => {
            img.style.display = "none";
            tileErrorState.failed++;
            tileErrorState.lastErrAt = Date.now();
            renderLoadErrorBar();
          };
        });
      }
    }

    // Heatmap unter Studios & BitMes zeichnen
    renderHeatmapCanvas(w, h, leftWorld, topWorld);

    // Marker zusammenstellen: Studios + BitMes + Cluster
    const markersHtml = [];

    // 1. Studios (immer ueber der Heatmap sichtbar & anklickbar)
    if (settings.layerStudios) {
      getFilteredStudios().forEach(s => {
        if (!s.hasCoords) return;
        const mx = Math.round(lngToWorldX(s.lng, mapZoom) - leftWorld);
        const my = Math.round(latToWorldY(s.lat, mapZoom) - topWorld);
        if (mx < -100 || mx > w + 100 || my < -100 || my > h + 100) return;
        const isFocused = s.key === focusedStudioKey;
        const occ = occColorInfo(s.occupancy);
        const distPart = s.distKm != null ? ` · ${formatDistanceKm(s.distKm)}` : "";
        const avatarContent = s.bannerImageUrl
          ? `<img src="${esc(s.bannerImageUrl)}" alt="" onerror="this.style.display='none'">`
          : `<span>FK</span>`;
        markersHtml.push(`
          <button type="button" class="fk-map-studio-pin${s.isFavorite ? " is-fav" : ""}${isFocused ? " is-focused" : ""}" data-pin-studio="${esc(s.key)}" style="left:${mx}px;top:${my}px;" title="${esc(s.displayName)} · ${esc(s.occupancy)}" aria-label="${esc(s.displayName)}">
            <span class="fk-map-studio-badge" style="border-color:${occ.color};">${avatarContent}</span>
            <span class="fk-map-studio-lbl">${esc(s.name)}${esc(distPart)}</span>
          </button>`);
      });
    }

    // 2. BitMes & Cluster (nur im Member/Community Modus — nie im Studio Manager!)
    if (mode !== "manager") {
      const entities = getVisibleBitMeEntities();
      const { singles, clusters } = clusterBitMeEntities(entities, leftWorld, topWorld);

      singles.forEach(ent => {
        if (ent.px < -90 || ent.px > w + 90 || ent.py < -110 || ent.py > h + 90) return;
        const imgUrl = getBitMeDataUrl(ent.bitMeProfile, ent.bitMeImageUrl, "full");
        const ageLbl = ent.isSelf
          ? (ent.ghostMode ? "Geist-Modus" : "jetzt")
          : formatRelativeAge(ent.updatedAt);
        markersHtml.push(`
          <button type="button" class="fk-map-bitme-pin${ent.isSelf ? " is-self" : ""}" data-pin-bitme="${esc(ent.uid)}" style="left:${Math.round(ent.px)}px;top:${Math.round(ent.py)}px;" aria-label="${esc(ent.displayName)}">
            <span class="fk-map-bitme-shadow"></span>
            ${imgUrl
              ? `<img class="fk-map-bitme-fig" src="${imgUrl}" alt="${esc(ent.displayName)}" draggable="false">`
              : `<span class="fk-map-bitme-fallback">${esc(ent.displayName.slice(0, 2).toUpperCase())}</span>`}
            <span class="fk-map-bitme-tag"><b>${esc(ent.displayName)}</b> <small>${esc(ageLbl)}</small></span>
          </button>`);
      });

      clusters.forEach((cl, idx) => {
        if (cl.px < -100 || cl.px > w + 100 || cl.py < -100 || cl.py > h + 100) return;
        const preview = cl.members.slice(0, 3);
        const stackedImgs = preview.map((m, i) => {
          const u = getBitMeDataUrl(m.bitMeProfile, m.bitMeImageUrl, "head");
          return u
            ? `<img class="fk-map-cl-av" style="z-index:${4 - i};" src="${u}" alt="">`
            : `<span class="fk-map-cl-av is-txt" style="z-index:${4 - i};">${esc(m.displayName.slice(0, 2).toUpperCase())}</span>`;
        }).join("");
        markersHtml.push(`
          <button type="button" class="fk-map-cluster-pin" data-pin-cluster="${idx}" style="left:${Math.round(cl.px)}px;top:${Math.round(cl.py)}px;" aria-label="Cluster mit ${cl.members.length} Freunden">
            <span class="fk-map-cl-stack">${stackedImgs}</span>
            <span class="fk-map-cl-pill"><b>${cl.members.length} Freunde</b> · Stand ${esc(formatBerlinTime(presenceMeta.syncedAt || Date.now()))}</span>
          </button>`);
      });

      markerLayer.innerHTML = markersHtml.join("");

      markerLayer.querySelectorAll("[data-pin-bitme]").forEach(btn => {
        btn.onclick = e => {
          e.stopPropagation();
          const uid = btn.getAttribute("data-pin-bitme");
          const ent = entities.find(x => x.uid === uid);
          if (ent) openBitMeCommunityCard(ent);
        };
      });
      markerLayer.querySelectorAll("[data-pin-cluster]").forEach(btn => {
        btn.onclick = e => {
          e.stopPropagation();
          const idx = Number(btn.getAttribute("data-pin-cluster"));
          const cl = clusters[idx];
          if (cl) {
            centerOn(cl.lat, cl.lng, Math.min(16, mapZoom + 2.2));
            openClusterListModal(cl);
          }
        };
      });
    } else {
      markerLayer.innerHTML = markersHtml.join("");
    }

    markerLayer.querySelectorAll("[data-pin-studio]").forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        onStudioMarkerClicked(btn.getAttribute("data-pin-studio"));
      };
    });

    ensureWeatherAnim();
  }

  // ==========================================================================
  // INTERAKTIVE POPUPS (feste einheitliche Groesse, scrollbar, 0 Emojis)
  // ==========================================================================
  function openBitMeCommunityCard(ent) {
    const existing = document.getElementById("fkMapBitMeCardModal");
    if (existing) existing.remove();
    const imgUrl = getBitMeDataUrl(ent.bitMeProfile, ent.bitMeImageUrl, "full");
    const sinceText = ent.isSelf
      ? "Dein eigener BitMe"
      : (ent.friendSince ? `Befreundet seit ${formatBerlinDate(ent.friendSince)}` : (ent.isFriend ? "Befreundet" : "Community-Mitglied"));
    const distText = (!ent.isSelf && ent.distKm != null)
      ? `Entfernung: ca. ${formatDistanceKm(ent.distKm)} (${ent.precision === "approx" ? "ungefaehr" : "genau"})`
      : (ent.isSelf ? `Sichtbarkeit: ${settings.ghostMode || settings.shareMode === "none" ? "Nur fuer dich (Geist-Modus)" : (settings.shareMode === "friends" ? "Nur Freunde" : "Community")}` : "Entfernung nur bei gegenseitiger Standort-Freigabe");

    const modal = document.createElement("div");
    modal.id = "fkMapBitMeCardModal";
    modal.className = "fk-map-modal-backdrop";
    modal.innerHTML = `
      <div class="fk-map-fixed-modal" role="dialog" aria-modal="true" aria-label="Community-Karte ${esc(ent.fullName)}">
        <div class="fk-map-modal-head">
          <h3>${esc(ent.fullName)}</h3>
          <button type="button" class="fk-map-modal-x" id="fkBmClose" aria-label="Schliessen">×</button>
        </div>
        <div class="fk-map-modal-body" style="text-align:center;">
          <div class="fk-map-card-stage">
            ${imgUrl ? `<img src="${imgUrl}" alt="${esc(ent.fullName)}">` : `<div class="fk-map-card-init">${esc(ent.fullName.slice(0, 2).toUpperCase())}</div>`}
          </div>
          <div class="fk-map-info-card" style="text-align:left;">
            <strong>${esc(ent.fullName)}</strong>
            <p>Studio: <b>${esc(ent.studio || "Kein Studio angegeben")}</b></p>
            <p>${esc(sinceText)}</p>
            <p>${esc(distText)}</p>
            <small>Quelle: ${ent.isSelf ? "Eigener Standort / BitMe" : esc(presenceMeta.source)} · Stand: ${esc(formatBerlinTime(ent.updatedAt))} Uhr</small>
          </div>
        </div>
        <div class="fk-map-modal-foot">
          ${ent.isSelf ? `
            <button type="button" class="fk-map-btn-sec" id="fkBmSettings">C.Map-Einstellungen</button>
            <button type="button" class="fk-map-btn-red" id="fkBmEdit">BitMe bearbeiten</button>
          ` : `
            <button type="button" class="fk-map-btn-sec" id="fkBmProfile">Profil</button>
            <button type="button" class="fk-map-btn-red" id="fkBmMessage">Nachricht</button>
          `}
        </div>
      </div>`;
    document.body.appendChild(modal);
    const close = () => modal.remove();
    modal.onclick = e => { if (e.target === modal) close(); };
    modal.querySelector("#fkBmClose").onclick = close;
    if (ent.isSelf) {
      modal.querySelector("#fkBmSettings").onclick = () => { close(); openMapSettingsModal(); };
      modal.querySelector("#fkBmEdit").onclick = () => { close(); if (bridge && bridge.onOpenBitMe) bridge.onOpenBitMe(); };
    } else {
      modal.querySelector("#fkBmProfile").onclick = () => {
        close();
        if (bridge && typeof bridge.openOtherUserProfile === "function") bridge.openOtherUserProfile(ent.profileObj || ent);
        else if (bridge && bridge.toast) bridge.toast("Profil von " + ent.fullName);
      };
      modal.querySelector("#fkBmMessage").onclick = () => {
        close();
        if (bridge && typeof bridge.openDirectChat === "function") bridge.openDirectChat(ent.profileObj || ent);
        else if (bridge && typeof bridge.openMessagesPage === "function") bridge.openMessagesPage();
        else if (bridge && bridge.toast) bridge.toast("Nachricht an " + ent.fullName);
      };
    }
  }

  function openClusterListModal(cl) {
    const existing = document.getElementById("fkMapClusterModal");
    if (existing) existing.remove();
    const modal = document.createElement("div");
    modal.id = "fkMapClusterModal";
    modal.className = "fk-map-modal-backdrop";
    modal.innerHTML = `
      <div class="fk-map-fixed-modal" role="dialog" aria-modal="true" aria-label="Freunde an diesem Ort">
        <div class="fk-map-modal-head">
          <h3>Freunde an diesem Ort (${cl.members.length})</h3>
          <button type="button" class="fk-map-modal-x" id="fkClClose" aria-label="Schliessen">×</button>
        </div>
        <div class="fk-map-modal-body">
          <div class="fk-map-ms-hint">Quelle: ${esc(presenceMeta.source)} · Stand: ${esc(formatBerlinTime(presenceMeta.syncedAt || Date.now()))} Uhr</div>
          <div class="fk-map-ms-list">
            ${cl.members.map(m => {
              const av = getBitMeDataUrl(m.bitMeProfile, m.bitMeImageUrl, "head");
              const dist = m.distKm != null ? ` · ca. ${formatDistanceKm(m.distKm)}` : "";
              return `
                <button type="button" class="fk-map-cluster-row" data-cl-uid="${esc(m.uid)}">
                  ${av ? `<img src="${av}" alt="">` : `<span class="fk-map-cl-row-init">${esc(m.displayName.slice(0, 2).toUpperCase())}</span>`}
                  <div>
                    <strong>${esc(m.fullName)}</strong>
                    <span>${esc(m.studio || "Aktiv")} · ${esc(formatRelativeAge(m.updatedAt))}${esc(dist)}</span>
                  </div>
                </button>`;
            }).join("")}
          </div>
        </div>
        <div class="fk-map-modal-foot">
          <button type="button" class="fk-map-btn-sec" id="fkClDone">Schliessen</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    const close = () => modal.remove();
    modal.onclick = e => { if (e.target === modal) close(); };
    modal.querySelector("#fkClClose").onclick = close;
    modal.querySelector("#fkClDone").onclick = close;
    modal.querySelectorAll("[data-cl-uid]").forEach(btn => {
      btn.onclick = () => {
        const uid = btn.getAttribute("data-cl-uid");
        const m = cl.members.find(x => x.uid === uid);
        close();
        if (m) openBitMeCommunityCard(m);
      };
    });
  }

  function openStudioDetailCard(studio) {
    const existing = document.getElementById("fkMapStudioDetailModal");
    if (existing) existing.remove();
    const occ = occColorInfo(studio.occupancy);
    const distTxt = studio.distKm != null ? `Entfernung: ca. ${formatDistanceKm(studio.distKm)}` : "Entfernung sichtbar nach Standort-Freigabe";
    const mapsUrl = studio.googleMapsUrl || (studio.hasCoords
      ? `https://www.google.com/maps/dir/?api=1&destination=${studio.lat},${studio.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(studio.address || studio.name)}`);
    const routeUrl = studio.hasCoords
      ? `https://www.google.com/maps/dir/?api=1&destination=${studio.lat},${studio.lng}`
      : mapsUrl;

    const modal = document.createElement("div");
    modal.id = "fkMapStudioDetailModal";
    modal.className = "fk-map-modal-backdrop";
    modal.innerHTML = `
      <div class="fk-map-fixed-modal" role="dialog" aria-modal="true" aria-label="${esc(studio.displayName)}">
        <div class="fk-map-modal-head">
          <h3>${esc(studio.displayName)}</h3>
          <button type="button" class="fk-map-modal-x" id="fkStClose" aria-label="Schliessen">×</button>
        </div>
        <div class="fk-map-modal-body">
          ${studio.bannerImageUrl ? `<img class="fk-map-st-banner" src="${esc(studio.bannerImageUrl)}" alt="${esc(studio.displayName)}" onerror="this.style.display='none'">` : ""}
          <div class="fk-map-info-card">
            <strong>Adresse &amp; Oeffnungszeiten</strong>
            <p>${esc(studio.address || "Keine Adresse hinterlegt")}</p>
            <p>Oeffnungszeiten: ${esc(studio.openingHours || "Mo-So: 06:00 - 23:00")}</p>
            <p>${esc(distTxt)}</p>
          </div>
          <div class="fk-map-info-card">
            <strong>Auslastung live: ${esc(studio.occupancy)}</strong>
            <div class="fk-map-sc-occ" style="margin:6px 0 4px;">
              <span class="fk-map-occ-track" style="width:120px;"><i style="width:${occ.pct}%;background:${occ.color};"></i></span>
              <span>${occ.pct} %</span>
            </div>
            <small>Quelle: ${esc(studiosMeta.source)} · Stand: ${esc(formatBerlinTime(studio.occupancyUpdatedAt || studiosMeta.syncedAt))} Uhr</small>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
            <a class="fk-map-btn-sec" href="${esc(mapsUrl)}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:6px;text-decoration:none;">
              <span style="width:15px;height:15px;display:inline-flex;">${SVG.ext}</span> Google Maps
            </a>
            ${mode !== "manager" ? `<button type="button" class="fk-map-btn-sec" id="fkStFav">${studio.isFavorite ? "Favoriten-Studio" : "Als Favorit setzen"}</button>` : ""}
          </div>
        </div>
        <div class="fk-map-modal-foot">
          <a class="fk-map-btn-sec" href="${esc(routeUrl)}" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center;">Route starten</a>
          ${mode !== "manager" ? `<button type="button" class="fk-map-btn-red" id="fkStCheckIn">Check-in</button>` : `<button type="button" class="fk-map-btn-red" id="fkStOk">Schliessen</button>`}
        </div>
      </div>`;
    document.body.appendChild(modal);
    const close = () => modal.remove();
    modal.onclick = e => { if (e.target === modal) close(); };
    modal.querySelector("#fkStClose").onclick = close;
    const favBtn = modal.querySelector("#fkStFav");
    if (favBtn) {
      favBtn.onclick = async () => {
        if (bridge && typeof bridge.setFavoriteStudio === "function") await bridge.setFavoriteStudio(studio.name);
        close();
        renderOverlaysAndBars();
      };
    }
    const ciBtn = modal.querySelector("#fkStCheckIn");
    if (ciBtn) {
      ciBtn.onclick = () => {
        focusedStudioKey = studio.key;
        close();
        openCheckInModal();
      };
    }
    const okBtn = modal.querySelector("#fkStOk");
    if (okBtn) okBtn.onclick = close;
  }

  // ==========================================================================
  // C.MAP-EINSTELLUNGEN MENUE (Aufgabe 9 — KEIN App-Menue!)
  // ==========================================================================
  function openMapSettingsModal() {
    const existing = document.getElementById("fkMapSettingsModal");
    if (existing) existing.remove();
    refreshPermissionsStatus();

    const isMgr = mode === "manager";
    const modal = document.createElement("div");
    modal.id = "fkMapSettingsModal";
    modal.className = "fk-map-modal-backdrop";

    const renderBody = () => {
      const permRows = Object.keys(permStatus).map(k => {
        const p = permStatus[k];
        const statusText = p.state === "granted" ? "Erlaubt" : (p.state === "denied" ? "Dauerhaft verweigert" : (p.state === "unsupported" ? "Nicht verfuegbar" : "Nicht freigegeben"));
        const badgeCls = p.state === "granted" ? "is-ok" : (p.state === "denied" ? "is-err" : "is-warn");
        return `
          <div class="fk-map-perm-row">
            <div>
              <strong>${esc(p.label)}</strong>
              <span class="fk-map-perm-badge ${badgeCls}">${esc(statusText)}</span>
              <small>${esc(p.detail)} · Stand: ${esc(formatBerlinTime(p.checkedAt || Date.now()))} Uhr</small>
            </div>
            <button type="button" class="fk-map-btn-sm" data-open-perm="${esc(k)}">Einstellungen oeffnen</button>
          </div>`;
      }).join("");

      return `
        <div class="fk-map-fixed-modal" role="dialog" aria-modal="true" aria-label="C.Map-Einstellungen">
          <div class="fk-map-modal-head">
            <h3>C.Map-Einstellungen</h3>
            <button type="button" class="fk-map-modal-x" id="fkSetClose" aria-label="Schliessen">×</button>
          </div>
          <div class="fk-map-modal-body">
            ${!isMgr ? `
              <div class="fk-map-set-group">
                <div class="fk-map-set-title">Standort-Freigabe (Standard: Niemand)</div>
                <div class="fk-map-seg" role="radiogroup" aria-label="Standort-Freigabe">
                  <button type="button" data-share="none" class="${settings.shareMode === "none" ? "on" : ""}">Niemand</button>
                  <button type="button" data-share="friends" class="${settings.shareMode === "friends" ? "on" : ""}">Nur Freunde</button>
                  <button type="button" data-share="community" class="${settings.shareMode === "community" ? "on" : ""}">Community</button>
                </div>
                <div class="fk-map-set-note">Mitarbeiter sehen keine privaten Kundenstandorte, nur die anonymisierte Heatmap ab ${MIN_HEATMAP_GROUP} Personen.</div>
              </div>

              <div class="fk-map-set-group">
                <div class="fk-map-set-title">Genauigkeit</div>
                <div class="fk-map-seg" role="radiogroup" aria-label="Genauigkeit">
                  <button type="button" data-prec="approx" class="${settings.precision === "approx" ? "on" : ""}">Ungefaehr (empfohlen · Stadtteil)</button>
                  <button type="button" data-prec="exact" class="${settings.precision === "exact" ? "on" : ""}">Genau</button>
                </div>
              </div>

              <label class="fk-map-toggle-row">
                <div>
                  <strong>Geist-Modus (Sofort pausieren)</strong>
                  <span>BitMe verschwindet sofort von fremden Maps; eigener Standort bleibt nur fuer dich sichtbar.</span>
                </div>
                <input type="checkbox" id="fkSetGhost" ${settings.ghostMode || settings.shareMode === "none" ? "checked" : ""}>
              </label>
            ` : `
              <div class="fk-map-info-card">
                <strong>Studio Manager Datenschutz-Modus</strong>
                <p>Diese Ansicht zeigt ausschliesslich Studios und die anonymisierte Heatmap (ab ${MIN_HEATMAP_GROUP} Personen). Private Kundenstandorte werden nicht geladen oder angezeigt.</p>
              </div>
            `}

            <div class="fk-map-set-group">
              <div class="fk-map-set-title">Karten-Ebenen</div>
              <label class="fk-map-toggle-row">
                <div><strong>Wetter-Ebene</strong><span>Live-Wetter (Open-Meteo) mit sanfter Animation, abschaltbar fuer Datensparen.</span></div>
                <input type="checkbox" id="fkSetWeather" ${settings.layerWeather ? "checked" : ""}>
              </label>
              <label class="fk-map-toggle-row">
                <div><strong>Heatmap-Ebene</strong><span>Anonymisierte Dichte aktiver Mitglieder (ab ${MIN_HEATMAP_GROUP} Personen).</span></div>
                <input type="checkbox" id="fkSetHeatmap" ${settings.layerHeatmap ? "checked" : ""}>
              </label>
              <label class="fk-map-toggle-row">
                <div><strong>Studios-Ebene</strong><span>Alle Cloud-Studios ueber der Heatmap sichtbar und anklickbar.</span></div>
                <input type="checkbox" id="fkSetStudios" ${settings.layerStudios ? "checked" : ""}>
              </label>
              ${!isMgr ? `
                <label class="fk-map-toggle-row">
                  <div><strong>Freunde-Ebene</strong><span>Freigegebene BitMes deiner Freunde und Community anzeigen.</span></div>
                  <input type="checkbox" id="fkSetFriends" ${settings.layerFriends ? "checked" : ""}>
                </label>
              ` : ""}
            </div>

            ${!isMgr ? `
              <div class="fk-map-set-group">
                <div class="fk-map-set-title">Verlauf &amp; Hinweise</div>
                <label class="fk-map-toggle-row">
                  <div><strong>Entdeckt Prozent (Verlauf)</strong><span>Nur aktiv wenn du es hier einschaltest. Kein heimlicher Verlauf.</span></div>
                  <input type="checkbox" id="fkSetDiscover" ${settings.discoverEnabled ? "checked" : ""}>
                </label>
                <label class="fk-map-toggle-row">
                  <div><strong>Benachrichtigungen zur Map</strong><span>Hinweise zu Check-ins und aktiven Freunden im Studio.</span></div>
                  <input type="checkbox" id="fkSetNotif" ${settings.mapNotifications ? "checked" : ""}>
                </label>
              </div>
            ` : ""}

            <div class="fk-map-set-group">
              <div class="fk-map-set-title">Berechtigungen (Live-Status)</div>
              ${permRows}
            </div>

            <div class="fk-map-set-group">
              <div class="fk-map-set-title">Karten-API Status (${esc(mapApiState.providerLabel || "CARTO Basemaps")})</div>
              <div class="fk-map-perm-row">
                <div>
                  <strong>${mapApiState.status === "ok" ? "Karten-API aktiv" : (mapApiState.status === "missing" ? "Karten-API nicht eingerichtet" : "Karten-API-Key ungültig / Fehler")}</strong>
                  <span class="fk-map-perm-badge ${mapApiState.status === "ok" ? "is-ok" : "is-err"}">${mapApiState.status === "ok" ? "Aktiv" : "Fehlt / Ungültig"}</span>
                  <small>${mapApiState.status === "ok"
                    ? `Quelle: ${esc(mapApiState.source)} · Zuletzt geprüft: ${esc(formatBerlinTime(mapApiState.checkedAt || mapApiState.lastTestedAt || Date.now()))} Uhr`
                    : "Im Studio Manager unter Mein Fitnessstudio → Karten & API einrichten."} © CARTO · © OpenStreetMap</small>
                </div>
                ${(isMgr && bridge && typeof bridge.onOpenMapApiSettings === "function")
                  ? `<button type="button" class="fk-map-btn-sec" id="fkSetOpenMapApiBtn" style="padding:5px 10px;font-size:11.5px;">Einrichtung öffnen</button>`
                  : ""}
              </div>
            </div>
          </div>
          <div class="fk-map-modal-foot">
            <button type="button" class="fk-map-btn-red" id="fkSetBackMap">Zurück zur Karte</button>
          </div>
        </div>`;
    };

    modal.innerHTML = renderBody();
    document.body.appendChild(modal);

    const close = () => modal.remove(); // Bleibt auf exakt gleicher Position & Zoomstufe!
    const bindHandlers = () => {
      modal.onclick = e => { if (e.target === modal) close(); };
      modal.querySelector("#fkSetClose").onclick = close;
      modal.querySelector("#fkSetBackMap").onclick = close;
      const openApiBtn = modal.querySelector("#fkSetOpenMapApiBtn");
      if (openApiBtn && bridge && typeof bridge.onOpenMapApiSettings === "function") {
        openApiBtn.onclick = () => {
          close();
          bridge.onOpenMapApiSettings();
        };
      }

      modal.querySelectorAll("[data-share]").forEach(btn => {
        btn.onclick = () => {
          const next = btn.getAttribute("data-share");
          if (next !== "none" && !settings.consentAcceptedAt) {
            openPrivacyConsentDialog(next, () => {
              settings.shareMode = next;
              settings.ghostMode = false;
              persistSettings();
              requestRealLocation(false);
              syncOwnPresenceToCloud();
              modal.innerHTML = renderBody();
              bindHandlers();
              renderOverlaysAndBars();
            });
            return;
          }
          settings.shareMode = next;
          settings.ghostMode = next === "none";
          persistSettings();
          if (next !== "none" && !ownLocation) requestRealLocation(false);
          syncOwnPresenceToCloud();
          modal.innerHTML = renderBody();
          bindHandlers();
          renderOverlaysAndBars();
        };
      });

      modal.querySelectorAll("[data-prec]").forEach(btn => {
        btn.onclick = () => {
          settings.precision = btn.getAttribute("data-prec") === "exact" ? "exact" : "approx";
          persistSettings();
          syncOwnPresenceToCloud();
          modal.innerHTML = renderBody();
          bindHandlers();
          renderOverlaysAndBars();
        };
      });

      const ghostEl = modal.querySelector("#fkSetGhost");
      if (ghostEl) {
        ghostEl.onchange = () => {
          settings.ghostMode = !!ghostEl.checked;
          if (!settings.ghostMode && settings.shareMode === "none") {
            settings.shareMode = "friends";
          }
          persistSettings();
          syncOwnPresenceToCloud();
          renderOverlaysAndBars();
        };
      }
      modal.querySelector("#fkSetWeather").onchange = e => {
        settings.layerWeather = !!e.target.checked;
        persistSettings();
        if (settings.layerWeather) scheduleWeatherRefresh(true);
        else stopWeatherAnim();
        renderOverlaysAndBars();
      };
      modal.querySelector("#fkSetHeatmap").onchange = e => {
        settings.layerHeatmap = !!e.target.checked;
        persistSettings();
        renderOverlaysAndBars();
      };
      modal.querySelector("#fkSetStudios").onchange = e => {
        settings.layerStudios = !!e.target.checked;
        persistSettings();
        renderOverlaysAndBars();
      };
      const frEl = modal.querySelector("#fkSetFriends");
      if (frEl) {
        frEl.onchange = () => {
          settings.layerFriends = !!frEl.checked;
          persistSettings();
          renderOverlaysAndBars();
        };
      }
      const discEl = modal.querySelector("#fkSetDiscover");
      if (discEl) {
        discEl.onchange = () => {
          settings.discoverEnabled = !!discEl.checked;
          if (settings.discoverEnabled && ownLocation) recordDiscoveredCell(ownLocation.lat, ownLocation.lng);
          persistSettings();
          renderOverlaysAndBars();
        };
      }
      const notifEl = modal.querySelector("#fkSetNotif");
      if (notifEl) {
        notifEl.onchange = async () => {
          settings.mapNotifications = !!notifEl.checked;
          if (settings.mapNotifications && typeof Notification !== "undefined" && Notification.permission === "default") {
            try { await Notification.requestPermission(); } catch (_) {}
            await refreshPermissionsStatus();
          }
          persistSettings();
          modal.innerHTML = renderBody();
          bindHandlers();
        };
      }
      modal.querySelectorAll("[data-open-perm]").forEach(btn => {
        btn.onclick = () => openPermissionSettingsHelp(btn.getAttribute("data-open-perm"));
      });
    };
    bindHandlers();
  }

  // ==========================================================================
  // STUDIO CHECK-IN & STUDIO VERWALTUNG (vorhandene Logik wiederverwendet)
  // ==========================================================================
  function getActiveCheckIn() {
    if (!bridge || typeof bridge.getActiveCheckIn !== "function") return null;
    return bridge.getActiveCheckIn();
  }

  function generateQrToken() {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";
    let out = "";
    for (let i = 0; i < 36; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function openCheckInModal() {
    if (mode === "manager") return;
    const existing = document.getElementById("fkMapCheckInModal");
    if (existing) existing.remove();
    if (qrRotateTimer) { clearInterval(qrRotateTimer); qrRotateTimer = null; }

    const active = getActiveCheckIn();
    const selected = getSelectedStudiosSorted();
    const target = selected.find(s => s.key === focusedStudioKey) || selected.find(s => s.isFavorite) || selected[0];
    const targetName = (active && active.studio) || (target && target.name) || "Kein Studio hinterlegt";
    const timeLbl = formatBerlinTime(Date.now());
    const user = getCurrentUser() || {};
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.view_username || "Mitglied";
    const isBlocked = !!user.isBlocked;

    const modal = document.createElement("div");
    modal.id = "fkMapCheckInModal";
    modal.className = "fk-map-modal-backdrop";
    modal.innerHTML = `
      <div class="fk-map-fixed-modal" role="dialog" aria-modal="true" aria-label="Studio Check-in">
        <div class="fk-map-modal-head">
          <h3>Studio Check-in</h3>
          <button type="button" class="fk-map-modal-x" id="fkMapCiClose" aria-label="Schliessen">×</button>
        </div>
        <div class="fk-map-modal-body">
          <div class="fk-map-info-card">
            <strong>${isBlocked ? "Zugang gesperrt (Konto blockiert)" : (active ? "Eingecheckt in: " + esc(active.studio) : "Bereit zum Einchecken: " + esc(targetName))}</strong>
            <small>Mitglied: ${esc(fullName)} · Quelle: ${bridge && bridge.isCloudConnected && bridge.isCloudConnected() ? "Cloud (users / access_checkin_events)" : "Lokal"} · Stand: ${esc(timeLbl)} Uhr</small>
          </div>
          ${isBlocked ? `<div class="fk-map-err-inline">Dein Konto ist aktuell gesperrt. Bitte wende dich an den Studio-Empfang.</div>` : `
            <div class="fk-map-qr-wrap">
              <img id="fkMapQrImg" alt="Check-in QR-Code" width="180" height="180">
              <div class="fk-map-qr-sub" id="fkMapQrSub">Drehkreuz-Code wird alle 2,5 Sek. synchronisiert</div>
            </div>`}
        </div>
        <div class="fk-map-modal-foot">
          <button type="button" class="fk-map-btn-sec" id="fkMapCiCancel">Schliessen</button>
          <button type="button" class="fk-map-btn-red" id="fkMapCiToggleBtn" ${isBlocked ? "disabled" : ""}>${active ? "Jetzt auschecken" : "In " + esc(targetName) + " einchecken"}</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    const updateQr = () => {
      if (isBlocked) return;
      const token = generateQrToken();
      const img = modal.querySelector("#fkMapQrImg");
      const sub = modal.querySelector("#fkMapQrSub");
      if (img) img.src = "https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=" + encodeURIComponent(token);
      if (bridge && bridge.isCloudConnected && bridge.isCloudConnected() && window.FKCloud && typeof window.FKCloud.updateUserCheckInQrCode === "function" && user.uid && !user.isGuest) {
        window.FKCloud.updateUserCheckInQrCode(user.uid, token).then(ok => {
          if (!modal.isConnected || !sub) return;
          sub.textContent = ok
            ? `Quelle: Cloud (users) · QR synchronisiert: ${formatBerlinTime(Date.now())} Uhr`
            : `QR-Sync-Fehler · Stand: ${formatBerlinTime(Date.now())} Uhr`;
        }).catch(() => {});
      }
    };
    if (!isBlocked) {
      updateQr();
      qrRotateTimer = setInterval(updateQr, 2500);
    }
    const close = () => {
      if (qrRotateTimer) { clearInterval(qrRotateTimer); qrRotateTimer = null; }
      modal.remove();
    };
    modal.onclick = e => { if (e.target === modal) close(); };
    modal.querySelector("#fkMapCiClose").onclick = close;
    modal.querySelector("#fkMapCiCancel").onclick = close;
    modal.querySelector("#fkMapCiToggleBtn").onclick = async e => {
      if (isBlocked) return;
      e.currentTarget.disabled = true;
      try {
        if (bridge && typeof bridge.toggleCheckIn === "function") await bridge.toggleCheckIn(targetName);
        renderOverlaysAndBars();
        close();
      } catch (err) {
        e.currentTarget.disabled = false;
        if (bridge && bridge.toast) bridge.toast("Check-in fehlgeschlagen: " + ((err && err.message) || err));
      }
    };
  }

  function openManageStudiosModal() {
    if (mode === "manager") return;
    const existing = document.getElementById("fkMapManageStudiosModal");
    if (existing) existing.remove();
    const all = getAllStudios();
    const modal = document.createElement("div");
    modal.id = "fkMapManageStudiosModal";
    modal.className = "fk-map-modal-backdrop";
    modal.innerHTML = `
      <div class="fk-map-fixed-modal" role="dialog" aria-modal="true" aria-label="Studios auswaehlen">
        <div class="fk-map-modal-head">
          <h3>Studios auswaehlen (${all.filter(s => s.isSelected).length} / ${all.length})</h3>
          <button type="button" class="fk-map-modal-x" id="fkMapMsClose" aria-label="Schliessen">×</button>
        </div>
        <div class="fk-map-modal-body">
          <div class="fk-map-ms-hint">Auswahl ist optional — alle Studios bleiben auf der Karte jederzeit sichtbar.</div>
          <div class="fk-map-ms-list">
            ${all.length ? all.map(s => `
              <label class="fk-map-ms-row">
                <input type="checkbox" data-ms-name="${esc(s.name)}" ${s.isSelected ? "checked" : ""}>
                <div class="fk-map-ms-info">
                  <strong>${esc(s.displayName)}${s.isFavorite ? " (Favorit)" : ""}</strong>
                  <span>${esc(s.address)} · Auslastung: ${esc(s.occupancy)}</span>
                </div>
              </label>
            `).join("") : `<div style="padding:14px 4px;opacity:.75;">Aktuell sind noch keine Studios in der Cloud hinterlegt.</div>`}
          </div>
        </div>
        <div class="fk-map-modal-foot">
          <button type="button" class="fk-map-btn-sec" id="fkMapMsCancel">Abbrechen</button>
          <button type="button" class="fk-map-btn-red" id="fkMapMsSave">Auswahl speichern</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    const close = () => modal.remove();
    modal.onclick = e => { if (e.target === modal) close(); };
    modal.querySelector("#fkMapMsClose").onclick = close;
    modal.querySelector("#fkMapMsCancel").onclick = close;
    modal.querySelector("#fkMapMsSave").onclick = async () => {
      if (!all.length) { close(); return; }
      const picked = Array.from(modal.querySelectorAll("[data-ms-name]:checked")).map(el => el.getAttribute("data-ms-name"));
      if (bridge && typeof bridge.saveSelectedStudios === "function") await bridge.saveSelectedStudios(picked);
      studiosMeta.syncedAt = Date.now();
      close();
      renderOverlaysAndBars();
    };
  }

  function onStudioMarkerClicked(key) {
    const target = getAllStudios().find(s => s.key === key);
    if (!target) return null;
    focusedStudioKey = target.key;
    if (isRoutePlannerActive) {
      selectedRouteStudio = target;
      renderOverlaysAndBars();
      return target;
    }
    renderOverlaysAndBars();
    scrollHorizontalStripToKey(target.key);
    openStudioDetailCard(target);
    return target;
  }

  function focusStudioFromStrip(key, scrollStrip) {
    const target = getAllStudios().find(s => s.key === key);
    if (!target) return null;
    focusedStudioKey = target.key;
    settings.layerStudios = true;
    if (target.hasCoords) centerOn(target.lat, target.lng, Math.max(mapZoom, 13.5));
    if (isRoutePlannerActive) selectedRouteStudio = target;
    renderOverlaysAndBars();
    if (scrollStrip) scrollHorizontalStripToKey(target.key);
    return target;
  }

  function scrollHorizontalStripToKey(key) {
    if (!hostEl) return;
    const strip = hostEl.querySelector("#fkMapStudiosStrip");
    if (!strip) return;
    const card = strip.querySelector(`[data-studio-key="${CSS && CSS.escape ? CSS.escape(key) : key}"]`);
    if (card && typeof card.scrollIntoView === "function") {
      try { card.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); } catch (_) {}
    }
  }

  // ==========================================================================
  // FEHLER- & BERECHTIGUNGS-BANNER (sichtbar, deutsch, Wiederholen)
  // ==========================================================================
  function renderLoadErrorBar() {
    if (!hostEl) return;
    const errEl = hostEl.querySelector("#fkMapErrBar");
    if (!errEl) return;

    const apiKeyBroken = mapApiState.status === "missing" || mapApiState.status === "invalid";
    const errs = [];
    if (studiosMeta.error) errs.push(`Studios-Cloud: ${studiosMeta.error} (Stand ${formatBerlinTime(studiosMeta.syncedAt)} Uhr)`);
    if (presenceMeta.error && mode !== "manager") errs.push(`Standort-Sync: ${presenceMeta.error} (Stand ${formatBerlinTime(presenceMeta.syncedAt)} Uhr)`);
    if (heatmapMeta.error) errs.push(`Heatmap-Cloud: ${heatmapMeta.error} (Stand ${formatBerlinTime(heatmapMeta.syncedAt)} Uhr)`);
    if (!apiKeyBroken && tileErrorState.failed >= 4 && tileErrorState.loaded === 0) {
      errs.push(`Kartenkacheln konnten nicht geladen werden (${tileErrorState.provider}) · Stand: ${formatBerlinTime(tileErrorState.lastErrAt)} Uhr`);
    }

    if (apiKeyBroken) {
      const canOpenSetup = !!(bridge && typeof bridge.onOpenMapApiSettings === "function");
      const reasonDetail = mapApiState.errorReason ? ` (${mapApiState.errorReason})` : "";
      const tsLbl = mapApiState.checkedAt ? ` · Stand: ${formatBerlinTime(mapApiState.checkedAt)} Uhr` : "";
      const extraErrs = errs.length ? `<div style="margin-top:4px;opacity:.9;font-size:10.5px;">Weitere Hinweise: ${esc(errs.join(" · "))}</div>` : "";
      errEl.style.display = "flex";
      errEl.innerHTML = `
        <div style="flex:1;min-width:180px;">
          <div><strong>Karte kann nicht laden: Karten-API-Key fehlt/ist ungültig.</strong> Admin richtet ihn im Studio Manager unter <strong>Einstellungen → Karten &amp; API</strong> ein.${esc(reasonDetail)}${esc(tsLbl)}</div>
          <div style="margin-top:3px;font-size:10.5px;opacity:.9;">Hinweis: Dies ist ein Karten-API-Key-Fehler (kein Standort-Berechtigungsfehler). BitMes, Wetter, Studios und Listen bleiben bedienbar.</div>
          ${extraErrs}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="fk-map-err-retry" id="fkMapApiRecheckBtn">Erneut prüfen</button>
          ${canOpenSetup ? `<button type="button" class="fk-map-err-retry" id="fkMapApiOpenSetupBtn" style="background:#dc2626;border-color:#fca5a5;">Einrichtung öffnen</button>` : ""}
        </div>`;
      const recheckBtn = errEl.querySelector("#fkMapApiRecheckBtn");
      if (recheckBtn) {
        recheckBtn.onclick = async () => {
          lastProbedApiKey = "__force__";
          if (window.FKCloud && typeof window.FKCloud.getMapConfigFresh === "function") {
            try {
              const fresh = await window.FKCloud.getMapConfigFresh();
              mapApiState.apiKey = fresh.apiKey || "";
              mapApiState.configured = !!fresh.apiKey;
              mapApiState.source = fresh.source || mapApiState.source;
            } catch (_) {}
          }
          await probeCartoApiKey(mapApiState.apiKey);
        };
      }
      const openBtn = errEl.querySelector("#fkMapApiOpenSetupBtn");
      if (openBtn && canOpenSetup) {
        openBtn.onclick = () => bridge.onOpenMapApiSettings();
      }
      return;
    }

    if (errs.length) {
      errEl.style.display = "flex";
      errEl.innerHTML = `
        <span>${esc(errs.join(" · "))}</span>
        <button type="button" class="fk-map-err-retry" id="fkMapErrRetryBtn">Wiederholen</button>`;
      errEl.querySelector("#fkMapErrRetryBtn").onclick = () => {
        tileErrorState.failed = 0;
        studiosMeta.error = "";
        presenceMeta.error = "";
        heatmapMeta.error = "";
        const tl = hostEl.querySelector("#fkMapTiles");
        if (tl) tl.dataset.lastKey = "";
        startCloudSubscriptions();
        renderMapCanvas();
        renderOverlaysAndBars();
        scheduleWeatherRefresh(true);
      };
    } else {
      errEl.style.display = "none";
      errEl.innerHTML = "";
    }
  }

  function renderPermissionBanner() {
    if (!hostEl) return;
    const bar = hostEl.querySelector("#fkMapPermBar");
    if (!bar) return;
    if (mode === "manager" || ownLocation || (permBannerDismissedAt && Date.now() - permBannerDismissedAt < 120000)) {
      bar.style.display = "none";
      return;
    }
    const loc = permStatus.location;
    const isDenied = loc.state === "denied";
    const timeLbl = formatBerlinTime(loc.checkedAt || Date.now());
    bar.style.display = "flex";
    bar.innerHTML = `
      <div class="fk-map-perm-msg">
        <strong>${isDenied ? "Standort dauerhaft verweigert" : "Standort ist aus"}</strong>
        <span>${isDenied
          ? `Standort-Berechtigung dauerhaft verweigert, deshalb kann dein BitMe nicht auf der Map stehen. Bitte in den Browser-/App-Einstellungen wieder erlauben. · Stand: ${timeLbl} Uhr`
          : `Standort-Berechtigung fehlt, deshalb kann dein BitMe noch nicht auf der Map stehen. Die Karte funktioniert weiter normal. · Stand: ${timeLbl} Uhr`}</span>
      </div>
      <div class="fk-map-perm-acts">
        <button type="button" class="fk-map-btn-sm is-red" id="fkMapPermActionBtn">${isDenied ? "Einstellungen oeffnen" : "Standort freigeben"}</button>
        <button type="button" class="fk-map-btn-sm" id="fkMapPermLaterBtn">Spaeter</button>
      </div>`;
    bar.querySelector("#fkMapPermActionBtn").onclick = () => {
      if (isDenied) openPermissionSettingsHelp("location");
      else requestRealLocation(true);
    };
    bar.querySelector("#fkMapPermLaterBtn").onclick = () => {
      permBannerDismissedAt = Date.now();
      bar.style.display = "none";
    };
  }

  // ==========================================================================
  // OVERLAYS, FILTER, EBENEN & UNTERE LEISTE
  // ==========================================================================
  function renderOverlaysAndBars() {
    if (!hostEl) return;
    const allStudios = getAllStudios();
    const selected = getSelectedStudiosSorted();
    const activeCi = getActiveCheckIn();
    const timeLbl = formatBerlinTime(studiosMeta.syncedAt);
    const sourceLbl = studiosMeta.source || "Cloud (studios)";
    const isMgr = mode === "manager";

    // Studio-Filterleiste oben (NIEMALS blockierend!)
    const filterEl = hostEl.querySelector("#fkMapStudioFilter");
    if (filterEl) {
      const chips = [
        `<button type="button" class="fk-map-chip${studioFilterKey === "all" ? " on" : ""}" data-sf="all">Alle Studios (${allStudios.length})</button>`
      ].concat(allStudios.slice(0, 8).map(s =>
        `<button type="button" class="fk-map-chip${studioFilterKey === s.key ? " on" : ""}" data-sf="${esc(s.key)}">${esc(s.name)}</button>`
      ));
      filterEl.innerHTML = chips.join("");
      filterEl.querySelectorAll("[data-sf]").forEach(btn => {
        btn.onclick = () => {
          studioFilterKey = btn.getAttribute("data-sf") || "all";
          if (studioFilterKey !== "all") {
            const st = allStudios.find(x => x.key === studioFilterKey);
            if (st && st.hasCoords) {
              focusedStudioKey = st.key;
              centerOn(st.lat, st.lng, Math.max(mapZoom, 13.5));
              return;
            }
          }
          renderMapCanvas();
          renderOverlaysAndBars();
        };
      });
    }

    // Meta Pill (Quelle + Zeitpunkt)
    const metaEl = hostEl.querySelector("#fkMapMetaPill");
    if (metaEl) {
      const bitMeCount = isMgr ? 0 : getVisibleBitMeEntities().length;
      const modeTitle = isMgr ? "Studio Manager Karte" : (isGlobeMode() ? "Erde (Globus)" : (mode === "studios" ? "Studios-Karte" : "Community Map"));
      metaEl.textContent = isMgr
        ? `${modeTitle} · ${allStudios.length} Studios · Anonymisierte Heatmap (ab ${MIN_HEATMAP_GROUP}) · Quelle: ${sourceLbl} · Stand: ${timeLbl} Uhr`
        : `${modeTitle} · ${allStudios.length} Studios · ${bitMeCount} BitMe aktiv · Quelle: ${sourceLbl} · Stand: ${timeLbl} Uhr`;
    }

    renderWeatherPill();
    renderLoadErrorBar();
    renderPermissionBanner();
    renderHeatmapLegend();

    // Entdeckt Prozent Pill (nur Member)
    const discPill = hostEl.querySelector("#fkMapDiscoverPill");
    if (discPill) {
      if (isMgr) {
        discPill.style.display = "none";
      } else {
        const st = computeDiscoveredStats();
        discPill.style.display = "inline-flex";
        discPill.innerHTML = `<span>${st.enabled ? `${esc(st.formatted)} entdeckt (${st.count} Felder)` : "Entdeckt: Aus (Opt-in)"}</span>`;
      }
    }

    // Ebenen-Popover
    const layersPop = hostEl.querySelector("#fkMapLayersPop");
    if (layersPop) {
      layersPop.style.display = layersMenuOpen ? "flex" : "none";
      layersPop.innerHTML = `
        <button type="button" class="fk-map-layer-pill${settings.layerWeather ? " on" : ""}" data-lt="weather">${SVG.weather}<span>Wetter</span></button>
        <button type="button" class="fk-map-layer-pill${settings.layerHeatmap ? " on" : ""}" data-lt="heatmap">${SVG.heatmap}<span>Heatmap</span></button>
        <button type="button" class="fk-map-layer-pill${settings.layerStudios ? " on" : ""}" data-lt="studios">${SVG.building}<span>Studios</span></button>
        ${!isMgr ? `<button type="button" class="fk-map-layer-pill${settings.layerFriends ? " on" : ""}" data-lt="friends">${SVG.friends}<span>Freunde</span></button>` : ""}`;
      layersPop.querySelectorAll("[data-lt]").forEach(btn => {
        btn.onclick = () => {
          const t = btn.getAttribute("data-lt");
          if (t === "weather") {
            settings.layerWeather = !settings.layerWeather;
            if (settings.layerWeather) scheduleWeatherRefresh(true); else stopWeatherAnim();
          } else if (t === "heatmap") settings.layerHeatmap = !settings.layerHeatmap;
          else if (t === "studios") settings.layerStudios = !settings.layerStudios;
          else if (t === "friends") settings.layerFriends = !settings.layerFriends;
          persistSettings();
          renderOverlaysAndBars();
        };
      });
    }

    // Rechte Button-Zustaende
    const bGhost = hostEl.querySelector("#fkMapBtnGhost");
    if (bGhost) {
      bGhost.style.display = isMgr ? "none" : "grid";
      const activeGhost = settings.ghostMode || settings.shareMode === "none";
      bGhost.classList.toggle("is-red", activeGhost);
      bGhost.classList.toggle("is-green", !activeGhost);
      bGhost.title = activeGhost ? "Geist-Modus aktiv (unsichtbar fuer andere)" : "Standort sichtbar — tippen fuer Geist-Modus";
    }
    const bGlobe = hostEl.querySelector("#fkMapBtnGlobe");
    if (bGlobe) bGlobe.classList.toggle("is-green", isGlobeMode());
    const bBuild = hostEl.querySelector("#fkMapBtnBuilding");
    if (bBuild) {
      bBuild.classList.toggle("is-green", settings.layerStudios);
      bBuild.classList.toggle("is-red", !settings.layerStudios);
    }
    const bCi = hostEl.querySelector("#fkMapBtnCheckIn");
    if (bCi) {
      bCi.style.display = isMgr ? "none" : "grid";
      bCi.classList.toggle("is-green", !!activeCi);
      bCi.classList.toggle("is-red", !activeCi);
    }
    const bBitMe = hostEl.querySelector("#fkMapBtnBitMe");
    if (bBitMe) bBitMe.style.display = isMgr ? "none" : "grid";
    const bLoc = hostEl.querySelector("#fkMapBtnLoc");
    if (bLoc) bLoc.style.display = isMgr ? "none" : "grid";

    // Routenplaner-Hinweis
    const routeBar = hostEl.querySelector("#fkMapRouteBar");
    if (routeBar) {
      if (isRoutePlannerActive) {
        routeBar.style.display = "flex";
        const rTxt = routeBar.querySelector("#fkMapRouteText");
        const rBtns = routeBar.querySelector("#fkMapRouteBtns");
        if (selectedRouteStudio) {
          if (rTxt) rTxt.textContent = `Route zu ${selectedRouteStudio.displayName} starten?`;
          if (rBtns) rBtns.style.display = "flex";
        } else {
          if (rTxt) rTxt.textContent = "Tippe auf ein Studio auf der Karte";
          if (rBtns) rBtns.style.display = "none";
        }
      } else {
        routeBar.style.display = "none";
      }
    }

    // Studio-Strip ueber Taskleiste (im Studios- & Manager-Modus)
    const stripWrap = hostEl.querySelector("#fkMapStudiosStripWrap");
    const stripHeader = hostEl.querySelector("#fkMapStripHeader");
    const stripList = hostEl.querySelector("#fkMapStudiosStrip");
    if (stripWrap && stripList) {
      stripWrap.style.display = (mode === "studios" || isMgr) ? "flex" : "none";
      if (stripHeader) {
        stripHeader.textContent = `Studios (${selected.length}) · Quelle: ${sourceLbl} · Stand: ${timeLbl} Uhr`;
      }
      const manageBtn = hostEl.querySelector("#fkMapStripManageBtn");
      if (manageBtn) manageBtn.style.display = isMgr ? "none" : "inline-block";
      stripList.innerHTML = selected.length ? selected.map(s => {
        const isFocused = s.key === focusedStudioKey;
        const occ = occColorInfo(s.occupancy);
        return `
          <div class="fk-map-studio-card${isFocused ? " is-focused" : ""}" data-studio-key="${esc(s.key)}" role="button" tabindex="0">
            <div class="fk-map-sc-top">
              <strong>${esc(s.displayName)}</strong>
              ${s.isFavorite ? `<span class="fk-map-fav-pill">Favorit</span>` : ""}
              ${!isMgr ? `<button type="button" class="fk-map-fav-btn${s.isFavorite ? " on" : ""}" data-fav-studio="${esc(s.name)}" title="Als Favorit setzen" aria-label="Als Favorit setzen">${SVG.star}</button>` : ""}
            </div>
            <div class="fk-map-sc-addr">${esc(s.address || "Adresse nicht hinterlegt")}</div>
            <div class="fk-map-sc-occ">
              <span class="fk-map-occ-track"><i style="width:${occ.pct}%;background:${occ.color};"></i></span>
              <span>${esc(s.occupancy)}</span>
            </div>
          </div>`;
      }).join("") : `<div class="fk-map-tb-empty" style="padding:10px 6px;">Noch keine Studios in der Cloud hinterlegt.</div>`;

      stripList.querySelectorAll(".fk-map-studio-card").forEach(card => {
        card.onclick = e => {
          if (e.target.closest("[data-fav-studio]")) return;
          focusStudioFromStrip(card.getAttribute("data-studio-key"), false);
        };
      });
      stripList.querySelectorAll("[data-fav-studio]").forEach(btn => {
        btn.onclick = async e => {
          e.stopPropagation();
          const name = btn.getAttribute("data-fav-studio");
          if (bridge && typeof bridge.setFavoriteStudio === "function") await bridge.setFavoriteStudio(name);
          studiosMeta.syncedAt = Date.now();
          renderOverlaysAndBars();
        };
      });
    }

    // Untere Taskleiste (C.Map-Einstellungen Button links + Freunde/BitMe-Leiste)
    const friendsBar = hostEl.querySelector("#fkMapFriendsBar");
    const studiosTaskbar = hostEl.querySelector("#fkMapStudiosTaskbar");
    if (friendsBar && studiosTaskbar) {
      if (mode === "community") {
        friendsBar.style.display = "flex";
        studiosTaskbar.style.display = "none";
        const entities = getVisibleBitMeEntities();
        const friends = getFriendsList();
        const items = [];
        // Eigener BitMe zuerst
        const selfEnt = entities.find(e => e.isSelf);
        const user = getCurrentUser();
        if (user) {
          const selfImg = getBitMeDataUrl(user.bitMeProfile, user.bitMeImageUrl, "head");
          items.push(`
            <button type="button" class="fk-map-fr-chip is-self" data-fr-focus="self" title="Mein BitMe">
              ${selfImg ? `<img src="${selfImg}" alt="Ich">` : `<span>IC</span>`}
              <small>Ich</small>
            </button>`);
        }
        friends.forEach(fr => {
          const uid = String(fr.uid || "");
          const live = entities.find(e => e.uid === uid);
          const nm = fr.view_username || fr.save_username || "Freund";
          const img = getBitMeDataUrl((live && live.bitMeProfile) || fr.bitMeProfile, (live && live.bitMeImageUrl) || fr.bitMeImageUrl, "head");
          items.push(`
            <button type="button" class="fk-map-fr-chip${live ? " is-live" : ""}" data-fr-focus="${esc(uid)}" title="${esc(nm)}${live ? " (auf Karte aktiv)" : " (Standort nicht freigegeben)"}">
              ${img ? `<img src="${img}" alt="${esc(nm)}">` : `<span>${esc(nm.slice(0, 2).toUpperCase())}</span>`}
              <small>${esc(nm.split(" ")[0])}</small>
            </button>`);
        });
        friendsBar.innerHTML = items.length ? items.join("") : `<span class="fk-map-tb-empty">Noch keine Freunde verbunden</span>`;
        friendsBar.querySelectorAll("[data-fr-focus]").forEach(btn => {
          btn.onclick = () => {
            const targetUid = btn.getAttribute("data-fr-focus");
            if (targetUid === "self") {
              if (ownLocation) centerOn(ownLocation.lat, ownLocation.lng, 15);
              else requestRealLocation(true);
              return;
            }
            const live = entities.find(e => e.uid === targetUid);
            if (live) {
              centerOn(live.lat, live.lng, 15.5);
              openBitMeCommunityCard(live);
            } else if (bridge && bridge.toast) {
              bridge.toast("Dieser Freund gibt aktuell keinen Standort frei (weiter im Chat & Profil erreichbar).");
            }
          };
        });
      } else {
        friendsBar.style.display = "none";
        studiosTaskbar.style.display = "flex";
        const focusedObj = selected.find(s => s.key === focusedStudioKey) || selected[0];
        const ciTitle = isMgr
          ? `Studio Manager Karte (${allStudios.length} Studios)`
          : (activeCi ? `Eingecheckt: ${activeCi.studio}` : `Nicht eingecheckt (${focusedObj ? focusedObj.name : "Kein Studio"})`);
        studiosTaskbar.innerHTML = `
          <div class="fk-map-tb-meta">
            <strong>${esc(ciTitle)}</strong>
            <span>Quelle: ${esc(sourceLbl)} · Stand: ${esc(timeLbl)} Uhr</span>
          </div>
          ${!isMgr ? `<button type="button" class="fk-map-tb-manage" id="fkMapTbManageBtn">Studios waehlen</button>` : ""}`;
        const mBtn = studiosTaskbar.querySelector("#fkMapTbManageBtn");
        if (mBtn) mBtn.onclick = openManageStudiosModal;
      }
    }

    renderMapCanvas();
  }

  // ==========================================================================
  // SCOPED STYLES (einmalig injiziert fuer WebApp, Windows & Studio Manager)
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById("fkUnifiedMapStylesV4")) return;
    const style = document.createElement("style");
    style.id = "fkUnifiedMapStylesV4";
    style.textContent = `
      .fk-map-shell{position:relative;width:100%;height:100%;min-height:460px;display:flex;flex-direction:column;overflow:hidden;background:#070a12;color:#f8fafc;user-select:none;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
      .fk-map-viewport{position:relative;flex:1;min-height:0;overflow:hidden;background:radial-gradient(circle at 50% 40%,#131c2e 0%,#070a12 100%);cursor:grab;touch-action:none}
      .fk-map-viewport::before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(148,163,184,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(148,163,184,.05) 1px,transparent 1px);background-size:48px 48px;pointer-events:none}
      .fk-map-viewport:active{cursor:grabbing}
      .fk-map-tiles,.fk-map-markers,.fk-map-canvas-layer{position:absolute;inset:0;overflow:hidden}
      .fk-map-canvas-layer{pointer-events:none}
      #fkMapHeatmapCanvas{z-index:3}
      #fkMapMarkers{z-index:5}
      #fkMapWeatherCanvas{z-index:7}
      #fkMapGlobeCanvas{z-index:6;pointer-events:none}
      .fk-map-tile{position:absolute;pointer-events:none;transition:opacity .15s ease}
      .fk-map-tile.is-osm-dark{filter:invert(0.92) hue-rotate(180deg) brightness(0.88) contrast(1.06) saturate(0.85)}

      .fk-map-top-bar{position:absolute;top:12px;left:12px;right:12px;z-index:22;display:flex;flex-direction:column;gap:6px;pointer-events:none}
      .fk-map-top-row{display:flex;align-items:center;gap:8px;pointer-events:none}
      .fk-map-top-row > *{pointer-events:auto}
      .fk-map-circle{width:44px;height:44px;border-radius:50%;background:rgba(9,12,20,.92);border:2px solid rgba(255,255,255,.22);color:#fff;display:grid;place-items:center;box-shadow:0 4px 14px rgba(0,0,0,.55);cursor:pointer;flex:none;transition:transform .12s ease,border-color .15s ease}
      .fk-map-circle.fk-map-labeled-btn{width:54px;height:auto;min-height:44px;border-radius:14px;padding:5px 4px 4px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
      .fk-map-btn-lbl{font-size:9px;font-weight:800;letter-spacing:.01em;line-height:1.05;color:#f1f5f9;white-space:nowrap}
      .fk-map-circle:hover{transform:scale(1.05)}
      .fk-map-circle svg{width:18px;height:18px}
      .fk-map-circle.is-green{border-color:#22c55e}
      .fk-map-circle.is-red{border-color:#dc2626}

      .fk-map-meta-stack{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
      .fk-map-meta-pill{padding:6px 11px;border-radius:11px;background:rgba(9,12,20,.88);border:1px solid rgba(255,255,255,.15);color:#f1f5f9;font-size:11px;font-weight:700;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .fk-map-weather-pill{display:flex;align-items:center;gap:6px;padding:5px 10px;border-radius:10px;background:rgba(15,23,42,.90);border:1px solid rgba(56,189,248,.32);color:#e0f2fe;font-size:11px;line-height:1.3;pointer-events:auto}
      .fk-map-wp-icon{width:16px;height:16px;display:inline-flex;flex:none;color:#38bdf8}
      .fk-map-chip-row{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;pointer-events:auto;scrollbar-width:none}
      .fk-map-chip-row::-webkit-scrollbar{display:none}
      .fk-map-chip{flex:none;padding:5px 11px;border-radius:999px;background:rgba(9,12,20,.86);border:1px solid rgba(255,255,255,.18);color:#e2e8f0;font-size:11.5px;font-weight:700;cursor:pointer}
      .fk-map-chip.on{background:#dc2626;border-color:#f87171;color:#fff}

      .fk-map-err-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 11px;border-radius:10px;background:rgba(153,27,27,.95);border:1px solid #f87171;color:#fff;font-size:11px;font-weight:700;pointer-events:auto}
      .fk-map-err-retry{flex:none;padding:4px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.5);background:rgba(0,0,0,.3);color:#fff;font-size:11px;font-weight:800;cursor:pointer}

      .fk-map-perm-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 11px;border-radius:11px;background:rgba(15,23,42,.94);border:1px solid #f59e0b;color:#fef3c7;font-size:11px;pointer-events:auto}
      .fk-map-perm-msg{display:flex;flex-direction:column;gap:2px;flex:1;min-width:180px}
      .fk-map-perm-msg strong{color:#fde68a;font-size:12px}
      .fk-map-perm-acts{display:flex;gap:6px;flex:none}

      .fk-map-right-bar{position:absolute;right:12px;top:52%;transform:translateY(-54%);z-index:20;display:flex;flex-direction:column;align-items:center;gap:8px}
      .fk-map-zoom-stack{position:absolute;left:12px;top:50%;transform:translateY(-50%);z-index:18;display:flex;flex-direction:column;gap:6px}
      .fk-map-zoom-btn{width:38px;height:38px;border-radius:11px;background:rgba(9,12,20,.9);border:1px solid rgba(255,255,255,.22);color:#fff;display:grid;place-items:center;cursor:pointer}
      .fk-map-zoom-btn svg{width:18px;height:18px}

      .fk-map-layers-pop{position:absolute;right:64px;top:50%;transform:translateY(-50%);z-index:24;display:none;flex-direction:column;gap:6px;padding:8px;border-radius:13px;background:rgba(9,12,20,.96);border:1px solid rgba(255,255,255,.2);box-shadow:0 12px 28px rgba(0,0,0,.65)}
      .fk-map-layer-pill{display:flex;align-items:center;gap:7px;padding:7px 11px;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:rgba(30,41,59,.7);color:#cbd5e1;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}
      .fk-map-layer-pill svg{width:16px;height:16px}
      .fk-map-layer-pill.on{background:rgba(220,38,38,.25);border-color:#ef4444;color:#fff}

      .fk-map-bottom-float{position:absolute;left:12px;right:68px;bottom:10px;z-index:16;display:flex;align-items:flex-end;justify-content:space-between;gap:8px;flex-wrap:wrap;pointer-events:none}
      .fk-map-discover-pill{pointer-events:auto;padding:6px 12px;border-radius:999px;background:linear-gradient(135deg,#6d28d9,#9333ea);border:1px solid rgba(255,255,255,.28);color:#fff;font-size:11.5px;font-weight:800;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.5)}
      .fk-map-heatmap-legend{pointer-events:auto;display:none;align-items:center;gap:8px;padding:6px 10px;border-radius:10px;background:rgba(9,12,20,.92);border:1px solid rgba(255,255,255,.16);font-size:10.5px;color:#e2e8f0}
      .fk-map-hl-bar{width:54px;height:10px;border-radius:999px;background:linear-gradient(90deg,#38bdf8,#10b981,#f59e0b,#ef4444);flex:none}
      .fk-map-hl-txt{display:flex;flex-direction:column;gap:1px}
      .fk-map-hl-txt strong{font-size:11px;color:#fff}

      .fk-map-studio-pin{position:absolute;transform:translate(-50%,-100%);display:inline-flex;flex-direction:column;align-items:center;gap:2px;background:transparent;border:0;padding:0;cursor:pointer;z-index:6}
      .fk-map-studio-badge{width:34px;height:34px;border-radius:50%;overflow:hidden;border:3px solid #dc2626;background:#111827;color:#fff;display:grid;place-items:center;font-size:11px;font-weight:900;box-shadow:0 4px 12px rgba(0,0,0,.65);transition:transform .14s ease}
      .fk-map-studio-badge img{width:100%;height:100%;object-fit:cover}
      .fk-map-studio-pin.is-fav .fk-map-studio-badge{box-shadow:0 0 0 3px rgba(250,204,21,.45),0 4px 12px rgba(0,0,0,.7)}
      .fk-map-studio-pin.is-focused{z-index:10}
      .fk-map-studio-pin.is-focused .fk-map-studio-badge{transform:scale(1.2)}
      .fk-map-studio-lbl{padding:2px 8px;border-radius:999px;background:rgba(9,12,20,.92);border:1px solid rgba(255,255,255,.22);color:#fff;font-size:10.5px;font-weight:800;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.55)}

      .fk-map-bitme-pin{position:absolute;transform:translate(-50%,-88%);display:inline-flex;flex-direction:column;align-items:center;background:transparent;border:0;padding:0;cursor:pointer;z-index:9}
      .fk-map-bitme-pin.is-self{z-index:12}
      .fk-map-bitme-shadow{position:absolute;bottom:22px;width:36px;height:10px;border-radius:50%;background:rgba(0,0,0,.48);filter:blur(2px)}
      .fk-map-bitme-fig{width:68px;height:68px;object-fit:contain;filter:drop-shadow(0 5px 8px rgba(0,0,0,.65));position:relative;z-index:2}
      .fk-map-bitme-fallback{width:46px;height:46px;border-radius:50%;background:#2563eb;border:2px solid #fff;color:#fff;display:grid;place-items:center;font-weight:900;font-size:13px}
      .fk-map-bitme-tag{margin-top:-4px;padding:2px 8px;border-radius:999px;background:rgba(9,12,20,.92);border:1px solid rgba(255,255,255,.24);color:#fff;font-size:10.5px;white-space:nowrap;position:relative;z-index:3;box-shadow:0 2px 8px rgba(0,0,0,.5)}
      .fk-map-bitme-pin.is-self .fk-map-bitme-tag{border-color:#38bdf8;background:#0c2238}
      .fk-map-bitme-tag small{color:#94a3b8;font-weight:600}

      .fk-map-cluster-pin{position:absolute;transform:translate(-50%,-70%);display:inline-flex;flex-direction:column;align-items:center;gap:3px;background:transparent;border:0;padding:0;cursor:pointer;z-index:11}
      .fk-map-cl-stack{display:flex;align-items:center}
      .fk-map-cl-av{width:38px;height:38px;border-radius:50%;object-fit:cover;border:2px solid #fff;background:#1e293b;margin-left:-12px;box-shadow:0 3px 10px rgba(0,0,0,.6)}
      .fk-map-cl-av:first-child{margin-left:0}
      .fk-map-cl-av.is-txt{display:grid;place-items:center;color:#fff;font-size:11px;font-weight:900}
      .fk-map-cl-pill{padding:3px 9px;border-radius:999px;background:rgba(15,23,42,.95);border:1px solid #f59e0b;color:#fff;font-size:10.5px;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,.55)}

      .fk-map-route-bar{flex:none;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 12px;background:rgba(0,0,0,.9);border-top:1px solid rgba(255,255,255,.15);font-size:13px;font-weight:700;z-index:15}
      .fk-map-route-btns{display:flex;gap:10px}
      .fk-map-route-yes,.fk-map-route-no{padding:5px 14px;border-radius:8px;border:0;font-weight:800;cursor:pointer}
      .fk-map-route-yes{background:#dc2626;color:#fff}
      .fk-map-route-no{background:#334155;color:#fff}

      .fk-map-studios-strip-wrap{flex:none;display:flex;flex-direction:column;gap:5px;padding:7px 10px;background:#0b0e17;border-top:1px solid rgba(255,255,255,.1)}
      .fk-map-strip-head{display:flex;align-items:center;justify-content:space-between;font-size:11px;font-weight:700;color:#cbd5e1}
      .fk-map-strip-manage{background:transparent;border:0;color:#f87171;font-weight:800;font-size:11.5px;cursor:pointer}
      .fk-map-studios-strip{display:flex;gap:8px;overflow-x:auto;padding-bottom:2px}
      .fk-map-studio-card{flex:none;width:210px;padding:8px 10px;border-radius:12px;background:#141824;border:1px solid #2b3245;cursor:pointer;text-align:left}
      .fk-map-studio-card.is-focused{background:#241216;border-color:#dc2626}
      .fk-map-sc-top{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12.5px}
      .fk-map-sc-addr{font-size:11px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:3px 0}
      .fk-map-sc-occ{display:flex;align-items:center;gap:6px;font-size:11px;color:#e2e8f0}
      .fk-map-occ-track{display:inline-block;width:54px;height:6px;border-radius:999px;background:#1f2937;overflow:hidden}
      .fk-map-occ-track i{display:block;height:100%}
      .fk-map-fav-pill{padding:1px 6px;border-radius:999px;background:rgba(250,204,21,.2);color:#facc15;font-size:10px;font-weight:800}
      .fk-map-fav-btn{width:22px;height:22px;background:transparent;border:0;color:#94a3b8;cursor:pointer;display:grid;place-items:center}
      .fk-map-fav-btn.on{color:#facc15}

      .fk-map-divider{height:2px;background:#dc2626;flex:none}
      .fk-map-bottom-bar{height:66px;background:#000;display:flex;align-items:center;gap:8px;padding:0 10px;flex:none}
      .fk-map-menu-btn{width:46px;height:46px;border-radius:12px;background:#141824;border:1px solid rgba(255,255,255,.22);color:#fff;display:grid;place-items:center;cursor:pointer;flex:none}
      .fk-map-menu-btn svg{width:22px;height:22px}
      .fk-map-friends-bar{flex:1;min-width:0;display:flex;align-items:center;gap:8px;overflow-x:auto;scrollbar-width:none}
      .fk-map-friends-bar::-webkit-scrollbar{display:none}
      .fk-map-fr-chip{flex:none;display:inline-flex;flex-direction:column;align-items:center;gap:2px;background:transparent;border:0;color:#e2e8f0;cursor:pointer;padding:2px 4px}
      .fk-map-fr-chip img,.fk-map-fr-chip span{width:38px;height:38px;border-radius:50%;object-fit:cover;border:2px solid #475569;background:#1e293b;display:grid;place-items:center;font-weight:800;font-size:11px;color:#fff}
      .fk-map-fr-chip.is-self img,.fk-map-fr-chip.is-self span{border-color:#38bdf8}
      .fk-map-fr-chip.is-live img,.fk-map-fr-chip.is-live span{border-color:#22c55e}
      .fk-map-fr-chip small{font-size:10px;max-width:52px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .fk-map-studios-taskbar{flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:8px}
      .fk-map-tb-meta{display:flex;flex-direction:column;min-width:0}
      .fk-map-tb-meta strong{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .fk-map-tb-meta span{font-size:10.5px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .fk-map-tb-manage{flex:none;padding:7px 11px;border-radius:9px;border:1px solid #dc2626;background:#1f0b0e;color:#fca5a5;font-size:11.5px;font-weight:800;cursor:pointer}
      .fk-map-tb-empty{font-size:12px;color:#94a3b8}

      /* Einheitliche feste scrollbare Popups (alle C.Map Dialoge) */
      .fk-map-modal-backdrop{position:fixed;inset:0;z-index:99999;background:rgba(2,6,23,.76);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px}
      .fk-map-fixed-modal{width:min(440px,94vw);height:min(540px,84vh);background:#0f172a;color:#f8fafc;border:1px solid rgba(255,255,255,.16);border-radius:16px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.7)}
      .fk-map-modal-head{flex:none;display:flex;align-items:center;justify-content:space-between;padding:13px 16px;border-bottom:1px solid rgba(255,255,255,.1);background:#111827}
      .fk-map-modal-head h3{margin:0;font-size:16px;font-weight:800}
      .fk-map-modal-x{width:32px;height:32px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:transparent;color:#fff;font-size:20px;line-height:1;cursor:pointer}
      .fk-map-modal-body{flex:1;min-height:0;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:10px}
      .fk-map-modal-foot{flex:none;display:flex;justify-content:flex-end;gap:8px;padding:12px 16px;border-top:1px solid rgba(255,255,255,.1);background:#111827}
      .fk-map-btn-red{padding:9px 15px;border-radius:10px;border:0;background:#dc2626;color:#fff;font-size:13px;font-weight:800;cursor:pointer}
      .fk-map-btn-sec{padding:9px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.22);background:#1e293b;color:#f1f5f9;font-size:13px;font-weight:700;cursor:pointer}
      .fk-map-btn-sm{padding:5px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:#1e293b;color:#fff;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap}
      .fk-map-btn-sm.is-red{background:#dc2626;border-color:#f87171}

      .fk-map-info-card{padding:10px 12px;border-radius:11px;background:#1e293b;border:1px solid rgba(255,255,255,.1);font-size:12.5px;line-height:1.45}
      .fk-map-info-card strong{display:block;margin-bottom:4px;color:#fff}
      .fk-map-info-card p{margin:3px 0;color:#cbd5e1}
      .fk-map-info-card small{display:block;margin-top:5px;color:#94a3b8;font-size:11px}
      .fk-map-set-group{display:flex;flex-direction:column;gap:6px}
      .fk-map-set-title{font-size:11.5px;font-weight:800;text-transform:uppercase;letter-spacing:.4px;color:#94a3b8}
      .fk-map-set-note{font-size:11px;color:#94a3b8}
      .fk-map-seg{display:flex;gap:6px;flex-wrap:wrap}
      .fk-map-seg button{flex:1;min-width:96px;padding:8px 10px;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:#1e293b;color:#cbd5e1;font-size:12px;font-weight:700;cursor:pointer}
      .fk-map-seg button.on{background:#dc2626;border-color:#f87171;color:#fff}
      .fk-map-toggle-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 11px;border-radius:10px;background:#1e293b;border:1px solid rgba(255,255,255,.08);cursor:pointer}
      .fk-map-toggle-row strong{display:block;font-size:12.5px;color:#fff}
      .fk-map-toggle-row span{display:block;font-size:11px;color:#94a3b8}
      .fk-map-toggle-row input{width:18px;height:18px;accent-color:#dc2626;flex:none}
      .fk-map-perm-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 11px;border-radius:10px;background:#1e293b;border:1px solid rgba(255,255,255,.08)}
      .fk-map-perm-row strong{font-size:12.5px;margin-right:6px}
      .fk-map-perm-row small{display:block;font-size:10.5px;color:#94a3b8;margin-top:2px}
      .fk-map-perm-badge{display:inline-block;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:800}
      .fk-map-perm-badge.is-ok{background:rgba(34,197,94,.2);color:#86efac}
      .fk-map-perm-badge.is-warn{background:rgba(245,158,11,.2);color:#fde68a}
      .fk-map-perm-badge.is-err{background:rgba(239,68,68,.25);color:#fca5a5}
      .fk-map-card-stage{height:170px;border-radius:12px;background:radial-gradient(circle at 50% 60%,#1e293b,#090d16);display:grid;place-items:center;margin-bottom:4px}
      .fk-map-card-stage img{height:155px;width:155px;object-fit:contain}
      .fk-map-card-init{width:76px;height:76px;border-radius:50%;background:#dc2626;color:#fff;display:grid;place-items:center;font-size:26px;font-weight:900}
      .fk-map-cluster-row{display:flex;align-items:center;gap:10px;width:100%;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:#1e293b;color:#fff;text-align:left;cursor:pointer}
      .fk-map-cluster-row img,.fk-map-cl-row-init{width:40px;height:40px;border-radius:50%;object-fit:cover;background:#0f172a;display:grid;place-items:center;font-weight:800;flex:none}
      .fk-map-cluster-row strong{display:block;font-size:13px}
      .fk-map-cluster-row span{display:block;font-size:11px;color:#94a3b8}
      .fk-map-st-banner{width:100%;height:128px;object-fit:cover;border-radius:10px;border:1px solid rgba(255,255,255,.1)}
      .fk-map-qr-wrap{display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px;background:#fff;border-radius:12px;color:#0f172a}
      .fk-map-qr-sub{font-size:11.5px;font-weight:700;text-align:center}
      .fk-map-ms-hint{font-size:11.5px;color:#94a3b8}
      .fk-map-ms-list{display:flex;flex-direction:column;gap:8px}
      .fk-map-ms-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:#1e293b;cursor:pointer}
      .fk-map-ms-info strong{display:block;font-size:13px}
      .fk-map-ms-info span{display:block;font-size:11px;color:#94a3b8}
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // HAUPT-SHELL AUFBAU & GESTEN (Pan, Wheel-Zoom, Globus-Drehen & Antippen)
  // ==========================================================================
  function renderAll() {
    if (!hostEl) return;
    injectStyles();
    if (!hostEl.querySelector(".fk-map-shell")) {
      hostEl.innerHTML = `
        <div class="fk-map-shell">
          <div class="fk-map-viewport" id="fkMapViewport">
            <div class="fk-map-tiles" id="fkMapTiles"></div>
            <canvas class="fk-map-canvas-layer" id="fkMapHeatmapCanvas"></canvas>
            <div class="fk-map-markers" id="fkMapMarkers"></div>
            <canvas class="fk-map-canvas-layer" id="fkMapGlobeCanvas" style="display:none;"></canvas>
            <canvas class="fk-map-canvas-layer" id="fkMapWeatherCanvas"></canvas>

            <div class="fk-map-bottom-float">
              <button type="button" class="fk-map-discover-pill" id="fkMapDiscoverPill" title="Entdeckt Prozent Erklaerung"></button>
              <div class="fk-map-heatmap-legend" id="fkMapHeatmapLegend"></div>
            </div>
          </div>

          <div class="fk-map-top-bar">
            <div class="fk-map-top-row">
              <button type="button" class="fk-map-circle" id="fkMapBackBtn" aria-label="Zurueck" title="Zurueck">${SVG.back}</button>
              <div class="fk-map-meta-stack">
                <div class="fk-map-meta-pill" id="fkMapMetaPill">Karte wird geladen…</div>
                <div class="fk-map-weather-pill" id="fkMapWeatherPill" style="display:none;"></div>
              </div>
            </div>
            <div class="fk-map-chip-row" id="fkMapStudioFilter"></div>
            <div class="fk-map-err-bar" id="fkMapErrBar" style="display:none;" role="alert"></div>
            <div class="fk-map-perm-bar" id="fkMapPermBar" style="display:none;" role="status"></div>
          </div>

          <div class="fk-map-zoom-stack">
            <button type="button" class="fk-map-zoom-btn" id="fkMapZoomIn" aria-label="Hineinzoomen">${SVG.plus}</button>
            <button type="button" class="fk-map-zoom-btn" id="fkMapZoomOut" aria-label="Herauszoomen">${SVG.minus}</button>
          </div>

          <div class="fk-map-layers-pop" id="fkMapLayersPop"></div>

          <div class="fk-map-right-bar" id="fkMapRightBar">
            <button type="button" class="fk-map-circle fk-map-labeled-btn" id="fkMapBtnLoc" title="Mein Standort" aria-label="Mein Standort">${SVG.loc}<span class="fk-map-btn-lbl">Standort</span></button>
            <button type="button" class="fk-map-circle fk-map-labeled-btn" id="fkMapBtnBuilding" title="Mein Studio / Studios" aria-label="Studios">${SVG.building}<span class="fk-map-btn-lbl">Studio</span></button>
            <button type="button" class="fk-map-circle fk-map-labeled-btn" id="fkMapBtnGlobe" title="Erde als Globus" aria-label="Globus">${SVG.globe}<span class="fk-map-btn-lbl">Globus</span></button>
            <button type="button" class="fk-map-circle fk-map-labeled-btn" id="fkMapBtnLayers" title="Ebenen (Wetter, Heatmap, Studios, Freunde)" aria-label="Ebenen">${SVG.layers}<span class="fk-map-btn-lbl">Ebenen</span></button>
            <button type="button" class="fk-map-circle fk-map-labeled-btn" id="fkMapBtnGhost" title="Geist-Modus (Freigabe pausieren)" aria-label="Geist-Modus">${SVG.ghost}<span class="fk-map-btn-lbl">Geist</span></button>
            <button type="button" class="fk-map-circle fk-map-labeled-btn" id="fkMapBtnRoute" title="Routenplaner" aria-label="Routenplaner">${SVG.route}<span class="fk-map-btn-lbl">Route</span></button>
            <button type="button" class="fk-map-circle fk-map-labeled-btn is-red" id="fkMapBtnCheckIn" title="Check-in" aria-label="Check-in">${SVG.checkin}<span class="fk-map-btn-lbl">Check-in</span></button>
            <button type="button" class="fk-map-circle fk-map-labeled-btn" id="fkMapBtnBitMe" title="BitMe Editor" aria-label="BitMe Editor">${SVG.bitme}<span class="fk-map-btn-lbl">BitMe</span></button>
          </div>

          <div class="fk-map-route-bar" id="fkMapRouteBar" style="display:none;">
            <span id="fkMapRouteText">Tippe auf ein Studio</span>
            <div class="fk-map-route-btns" id="fkMapRouteBtns" style="display:none;">
              <button type="button" class="fk-map-route-yes" id="fkMapRouteYes">Route starten</button>
              <button type="button" class="fk-map-route-no" id="fkMapRouteNo">Abbrechen</button>
            </div>
          </div>

          <div class="fk-map-studios-strip-wrap" id="fkMapStudiosStripWrap">
            <div class="fk-map-strip-head">
              <span id="fkMapStripHeader">Studios</span>
              <button type="button" class="fk-map-strip-manage" id="fkMapStripManageBtn">Studios waehlen</button>
            </div>
            <div class="fk-map-studios-strip" id="fkMapStudiosStrip"></div>
          </div>

          <div class="fk-map-divider"></div>

          <div class="fk-map-bottom-bar">
            <button type="button" class="fk-map-menu-btn" id="fkMapBtnMenu" aria-label="C.Map-Einstellungen" title="C.Map-Einstellungen" style="width:auto;padding:0 10px;gap:6px;display:inline-flex;align-items:center;">${SVG.settings}<span style="font-size:11.5px;font-weight:800;white-space:nowrap;">C.Map-Menü</span></button>
            <div class="fk-map-friends-bar" id="fkMapFriendsBar" style="display:none;"></div>
            <div class="fk-map-studios-taskbar" id="fkMapStudiosTaskbar"></div>
          </div>
        </div>`;

      // Bindings
      hostEl.querySelector("#fkMapBackBtn").onclick = () => {
        stopWeatherAnim();
        stopCloudSubscriptions();
        if (bridge && bridge.onClose) bridge.onClose();
      };
      // WICHTIG (Aufgabe 9): Menue in C.Map oeffnet NUR C.Map-Einstellungen, NICHT das allgemeine App-Menue!
      hostEl.querySelector("#fkMapBtnMenu").onclick = () => openMapSettingsModal();
      hostEl.querySelector("#fkMapDiscoverPill").onclick = () => openDiscoveredModal();
      hostEl.querySelector("#fkMapStripManageBtn").onclick = openManageStudiosModal;
      hostEl.querySelector("#fkMapZoomIn").onclick = () => {
        if (isGlobeMode()) centerOn(mapCenter.lat, mapCenter.lng, 5.2);
        else centerOn(mapCenter.lat, mapCenter.lng, mapZoom + 1.1);
      };
      hostEl.querySelector("#fkMapZoomOut").onclick = () => centerOn(mapCenter.lat, mapCenter.lng, mapZoom - 1.1);

      hostEl.querySelector("#fkMapBtnLoc").onclick = () => {
        if (ownLocation) centerOn(ownLocation.lat, ownLocation.lng, 14.5);
        else requestRealLocation(true);
      };
      hostEl.querySelector("#fkMapBtnBuilding").onclick = () => {
        const fav = getSelectedStudiosSorted().find(s => s.hasCoords);
        if (fav) {
          settings.layerStudios = true;
          focusedStudioKey = fav.key;
          centerOn(fav.lat, fav.lng, 14);
        } else {
          settings.layerStudios = !settings.layerStudios;
          persistSettings();
          renderOverlaysAndBars();
        }
      };
      hostEl.querySelector("#fkMapBtnGlobe").onclick = () => {
        if (isGlobeMode()) centerOn(mapCenter.lat, mapCenter.lng, preGlobeZoom || 10.5);
        else {
          preGlobeZoom = Math.max(8, mapZoom);
          centerOn(mapCenter.lat, mapCenter.lng, 2.0);
        }
      };
      hostEl.querySelector("#fkMapBtnLayers").onclick = () => {
        layersMenuOpen = !layersMenuOpen;
        renderOverlaysAndBars();
      };
      hostEl.querySelector("#fkMapBtnGhost").onclick = () => {
        if (mode === "manager") return;
        const currentlyGhost = settings.ghostMode || settings.shareMode === "none";
        if (currentlyGhost) {
          if (!settings.consentAcceptedAt) {
            openPrivacyConsentDialog("friends", () => {
              settings.ghostMode = false;
              settings.shareMode = "friends";
              persistSettings();
              requestRealLocation(false);
              syncOwnPresenceToCloud();
              renderOverlaysAndBars();
            });
            return;
          }
          settings.ghostMode = false;
          if (settings.shareMode === "none") settings.shareMode = "friends";
          persistSettings();
          if (!ownLocation) requestRealLocation(false);
          syncOwnPresenceToCloud();
          if (bridge && bridge.toast) bridge.toast("Geist-Modus aus — sichtbar fuer: " + (settings.shareMode === "community" ? "Community" : "Nur Freunde"));
        } else {
          settings.ghostMode = true;
          persistSettings();
          syncOwnPresenceToCloud();
          if (bridge && bridge.toast) bridge.toast("Geist-Modus aktiv — dein BitMe ist sofort von fremden Maps verschwunden.");
        }
        renderOverlaysAndBars();
      };
      hostEl.querySelector("#fkMapBtnRoute").onclick = () => {
        isRoutePlannerActive = !isRoutePlannerActive;
        if (isRoutePlannerActive) settings.layerStudios = true;
        if (!isRoutePlannerActive) selectedRouteStudio = null;
        renderOverlaysAndBars();
      };
      hostEl.querySelector("#fkMapRouteYes").onclick = () => {
        if (selectedRouteStudio) {
          const url = selectedRouteStudio.hasCoords
            ? `https://www.google.com/maps/dir/?api=1&destination=${selectedRouteStudio.lat},${selectedRouteStudio.lng}`
            : (selectedRouteStudio.googleMapsUrl || `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(selectedRouteStudio.address || selectedRouteStudio.name)}`);
          global.open(url, "_blank", "noopener");
        }
        isRoutePlannerActive = false;
        selectedRouteStudio = null;
        renderOverlaysAndBars();
      };
      hostEl.querySelector("#fkMapRouteNo").onclick = () => {
        isRoutePlannerActive = false;
        selectedRouteStudio = null;
        renderOverlaysAndBars();
      };
      hostEl.querySelector("#fkMapBtnCheckIn").onclick = openCheckInModal;
      hostEl.querySelector("#fkMapBtnBitMe").onclick = () => { if (bridge && bridge.onOpenBitMe) bridge.onOpenBitMe(); };

      // Pan, Globus-Drehen, Antippen zum Reinzoomen & Mausrad
      const vp = hostEl.querySelector("#fkMapViewport");
      vp.addEventListener("pointerdown", e => {
        if (e.target.closest("button")) return;
        layersMenuOpen = false;
        const lp = hostEl.querySelector("#fkMapLayersPop");
        if (lp) lp.style.display = "none";
        dragState = { x: e.clientX, y: e.clientY, moved: false, startLat: mapCenter.lat, startLng: mapCenter.lng };
        try { vp.setPointerCapture(e.pointerId); } catch (_) {}
      });
      vp.addEventListener("pointermove", e => {
        if (!dragState) return;
        const dx = e.clientX - dragState.x;
        const dy = e.clientY - dragState.y;
        if (Math.hypot(dx, dy) > 4) dragState.moved = true;
        if (isGlobeMode()) {
          // 3D-Globus sanft drehen
          mapCenter = {
            lat: Math.max(-80, Math.min(80, dragState.startLat + dy * 0.42)),
            lng: ((dragState.startLng - dx * 0.48) + 540) % 360 - 180
          };
          renderMapCanvas();
        } else {
          const startWx = lngToWorldX(dragState.startLng, mapZoom);
          const startWy = latToWorldY(dragState.startLat, mapZoom);
          mapCenter = worldToLatLng(startWx - dx, startWy - dy, mapZoom);
          renderMapCanvas();
        }
      });
      const endDrag = e => {
        if (!dragState) return;
        const wasTap = !dragState.moved;
        dragState = null;
        if (wasTap && isGlobeMode() && e) {
          const rect = vp.getBoundingClientRect();
          const w = rect.width || 420;
          const h = rect.height || 520;
          const scale = 0.28 + ((mapZoom - 1.0) / (GLOBE_THRESHOLD - 1.0)) * 0.14;
          const R = Math.max(96, Math.min(w, h) * Math.max(0.28, Math.min(0.42, scale)));
          const geo = unprojectGlobe(e.clientX - rect.left, e.clientY - rect.top, mapCenter.lat, mapCenter.lng, w / 2, h / 2 - 12, R);
          if (geo) {
            centerOn(geo.lat, geo.lng, 6.2);
            return;
          }
        }
        if (!isGlobeMode() && mapZoom >= 10) recordDiscoveredCell(mapCenter.lat, mapCenter.lng);
        scheduleWeatherRefresh(false);
      };
      vp.addEventListener("pointerup", endDrag);
      vp.addEventListener("pointercancel", () => { dragState = null; });
      vp.addEventListener("wheel", e => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.65 : -0.65;
        centerOn(mapCenter.lat, mapCenter.lng, mapZoom + delta);
      }, { passive: false });
    }

    renderOverlaysAndBars();
  }

  // Automatisch Berechtigungen neu pruefen nach Rueckkehr aus Einstellungen
  if (typeof global.addEventListener === "function") {
    global.addEventListener("focus", () => {
      if (hostEl && hostEl.isConnected && hostEl.offsetParent !== null) {
        refreshPermissionsStatus();
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && hostEl && hostEl.isConnected && hostEl.offsetParent !== null) {
        refreshPermissionsStatus();
      }
    });
  }

  function init(cfg) {
    bridge = cfg || {};
    hostEl = (cfg && cfg.hostEl) || document.getElementById("fkUnifiedMapHost");
  }

  function open(nextMode, customHost) {
    mode = nextMode === "community" ? "community" : (nextMode === "manager" ? "manager" : "studios");
    hostEl = customHost || (bridge && bridge.hostEl) || document.getElementById("fkUnifiedMapHost");
    if (!hostEl) return;

    hydrateSettingsFromUser();
    if (mode === "studios" || mode === "manager") settings.layerStudios = true;
    isRoutePlannerActive = false;
    selectedRouteStudio = null;
    layersMenuOpen = false;
    studioFilterKey = "all";

    const selected = getSelectedStudiosSorted();
    if (selected.length) {
      const fav = selected.find(s => s.isFavorite && s.hasCoords) || selected.find(s => s.hasCoords);
      if (fav) {
        focusedStudioKey = fav.key;
        mapCenter = { lat: fav.lat, lng: fav.lng };
        mapZoom = mode === "studios" ? 11.5 : 10.5;
      }
    } else if (ownLocation) {
      mapCenter = { lat: ownLocation.lat, lng: ownLocation.lng };
      mapZoom = 12;
    } else {
      mapCenter = { lat: DEFAULT_CENTER.lat, lng: DEFAULT_CENTER.lng };
      mapZoom = DEFAULT_ZOOM;
    }

    renderAll();
    refreshPermissionsStatus();
    startCloudSubscriptions();
    scheduleWeatherRefresh(true);
    setTimeout(renderMapCanvas, 70);
  }

  function setStudiosMeta(meta) {
    if (!meta) return;
    studiosMeta = Object.assign({}, studiosMeta, meta);
    if (hostEl && hostEl.offsetParent !== null) {
      renderOverlaysAndBars();
    }
  }

  function refresh() {
    // BitMe-Cache leeren damit Aenderungen aus dem BitMe Editor sofort live erscheinen!
    bitMeRenderCache.clear();
    if (hostEl && hostEl.offsetParent !== null) {
      syncOwnPresenceToCloud();
      renderOverlaysAndBars();
    }
  }

  global.FKUnifiedMap = {
    VERSION,
    init,
    open,
    refresh,
    setStudiosMeta,
    focusStudioFromStrip,
    onMarkerClicked: onStudioMarkerClicked,
    openCheckInModal,
    openManageStudiosModal,
    openMapSettingsModal,
    openDiscoveredModal,
    getSelectedStudiosSorted,
    getState() {
      return {
        version: VERSION,
        mode,
        isGlobe: isGlobeMode(),
        settings: Object.assign({}, settings),
        focusedStudioKey,
        mapCenter: Object.assign({}, mapCenter),
        mapZoom,
        studiosMeta: Object.assign({}, studiosMeta),
        presenceMeta: Object.assign({}, presenceMeta),
        heatmapMeta: Object.assign({}, heatmapMeta),
        weatherView: Object.assign({}, weatherView),
        discovered: computeDiscoveredStats()
      };
    }
  };
})(window);
