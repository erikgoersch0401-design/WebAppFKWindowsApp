/**
 * FitnessKind Webseite Live-Editor Bridge
 * - Im normalen Aufruf (webseite.html): wendet gespeicherte Anpassungen (Banner, Kategorien,
 *   Custom-HTML-Blöcke, Element-Farben, Verläufe, Einzelzeichen, Lesbarkeit, Animationen & Texteditor)
 *   sauber im Nur-Lesen-Modus an.
 * - Im Bearbeitungsmodus (webseite.html?edit=1 innerhalb von WebTool FK): aktiviert die direkte
 *   Element-Auswahl, Text-Bearbeitung, Größer/Kleiner-Ziehen und Live-Synchronisation via postMessage.
 */
(function () {
  "use strict";

  const LIVE_EDITS_KEY = "fk_webseite_live_edits";
  const WEBSEITE_CONTENT_KEY = "fk_webseite_content";
  const IS_EDIT_MODE = /(?:^|[?&])edit=1(?:&|$)/.test(window.location.search || "");
  const ACCENT = "#ef4444";

  const EFFECTS_CSS = `
    @keyframes fkWbBounce {
      0%, 100% { transform: translateY(0); }
      40% { transform: translateY(-12px); }
      65% { transform: translateY(-4px); }
    }
    @keyframes fkWbInflate {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.16); }
    }
    @keyframes fkWbPop {
      0%, 100% { transform: scale(1); opacity: 1; }
      45% { transform: scale(1.24); opacity: 1; }
      60% { transform: scale(1.38); opacity: 0.12; }
      72% { transform: scale(0.82); opacity: 1; }
      85% { transform: scale(1.06); opacity: 1; }
    }
    @keyframes fkWbSpin {
      0% { transform: perspective(600px) rotateY(0deg); }
      100% { transform: perspective(600px) rotateY(360deg); }
    }
    .wb-anim-bounce { animation: fkWbBounce 1.3s ease-in-out infinite; }
    .wb-anim-inflate { animation: fkWbInflate 1.8s ease-in-out infinite; }
    .wb-anim-pop { animation: fkWbPop 2.1s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
    .wb-anim-spin { animation: fkWbSpin 3.2s linear infinite; transform-style: preserve-3d; }
    .wb-anim-mirror { transform: scaleX(-1) !important; }
    span.wb-anim-bounce, a.wb-anim-bounce, b.wb-anim-bounce, small.wb-anim-bounce,
    span.wb-anim-inflate, a.wb-anim-inflate, b.wb-anim-inflate, small.wb-anim-inflate,
    span.wb-anim-pop, a.wb-anim-pop, b.wb-anim-pop, small.wb-anim-pop,
    span.wb-anim-spin, a.wb-anim-spin, b.wb-anim-spin, small.wb-anim-spin,
    span.wb-anim-mirror, a.wb-anim-mirror, b.wb-anim-mirror, small.wb-anim-mirror { display: inline-block; }

    .wb-read-lighter { filter: brightness(1.38) !important; }
    .wb-read-darker { filter: brightness(0.62) !important; }
    .wb-read-faded { opacity: 0.45 !important; filter: saturate(0.55) !important; }
    .wb-read-bold { font-weight: 900 !important; filter: contrast(1.22) saturate(1.28) !important; text-shadow: 0 0 1px currentColor; }

    .wb-txt-grad {
      background-clip: text !important;
      -webkit-background-clip: text !important;
      color: transparent !important;
      -webkit-text-fill-color: transparent !important;
      display: inline;
    }
    .wb-ch { display: inline; }
    .wb-ch-grad {
      background-clip: text !important;
      -webkit-background-clip: text !important;
      color: transparent !important;
      -webkit-text-fill-color: transparent !important;
    }
    .wb-dec-strike { text-decoration-line: line-through !important; text-decoration-thickness: 2px; }
    .wb-dec-underline { text-decoration-line: underline !important; text-underline-offset: 4px; text-decoration-thickness: 2px; }
    .wb-dec-strike.wb-dec-underline { text-decoration-line: underline line-through !important; }
    .wb-dec-highlight {
      background-color: var(--wb-hl-color, #facc15) !important;
      color: #111827;
      padding: 2px 8px;
      border-radius: 6px;
      box-decoration-break: clone;
      -webkit-box-decoration-break: clone;
    }
    .wb-dec-circle {
      border: 3px solid var(--wb-circle-color, #ef4444) !important;
      border-radius: 999px !important;
      padding: 4px 16px !important;
      display: inline-block;
    }
    .wb-overpaint-wrap {
      position: relative;
      display: inline-block;
      padding: 0 4px;
    }
    .wb-overpaint-wrap::after {
      content: '';
      position: absolute;
      left: -5px;
      right: -5px;
      top: 50%;
      height: 7px;
      margin-top: -3.5px;
      background: var(--wb-op-color, #ef4444);
      border-radius: 99px;
      transform: rotate(-7deg);
      opacity: 0.92;
      pointer-events: none;
      box-shadow: 0 1px 4px rgba(0,0,0,0.3);
    }
    .wb-overpaint-new {
      display: inline-block;
      margin-left: 10px;
      padding: 2px 10px;
      border-radius: 8px;
      background: var(--wb-op-color, #ef4444);
      color: #ffffff !important;
      -webkit-text-fill-color: #ffffff !important;
      font-weight: 800;
      text-decoration: none !important;
      vertical-align: middle;
    }
    .gif-banner-media.has-src {
      display: block !important;
      z-index: 1 !important;
      opacity: 1 !important;
      visibility: visible !important;
    }
    .banner-controls { z-index: 5 !important; }
    .wb-custom-live-block {
      width: 100%;
      margin: 24px 0;
    }
    .wb-sec-hidden-live { display: none !important; }
  `;

  const EDIT_MODE_CSS = `
    .wb-el-hover { outline: 1.5px dashed ${ACCENT} !important; outline-offset: 2px; cursor: pointer !important; }
    .wb-el-active { outline: 2.5px solid ${ACCENT} !important; outline-offset: 2px; }
    .wb-el-editing { outline: 2.5px solid #22c55e !important; background: rgba(34,197,94,0.1) !important; cursor: text !important; }
    #fkWbOverlayBox {
      position: fixed; z-index: 99990; pointer-events: none;
      border: 2px solid ${ACCENT}; box-sizing: border-box; display: none;
    }
    #fkWbFloatingBar {
      position: fixed; z-index: 99995; display: none;
      align-items: center; gap: 4px; padding: 4px 6px;
      border-radius: 8px; background: #111827; color: #fff;
      border: 1px solid ${ACCENT}; box-shadow: 0 8px 22px rgba(0,0,0,0.45);
      font-family: 'Segoe UI', sans-serif; font-size: 11px; font-weight: 600;
    }
    #fkWbFloatingBar button {
      border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.08);
      color: #fff; border-radius: 5px; padding: 3px 7px; font-size: 11px;
      font-weight: 700; cursor: pointer; line-height: 1.2;
    }
    #fkWbFloatingBar button:hover { background: ${ACCENT}; border-color: ${ACCENT}; }
    #fkWbResizeHandle {
      position: fixed; z-index: 99996; width: 16px; height: 16px;
      border-radius: 4px; background: ${ACCENT}; border: 2px solid #ffffff;
      box-shadow: 0 2px 8px rgba(0,0,0,0.45); cursor: nwse-resize; display: none;
    }
    #fkWbResizeHandle::after {
      content: ''; position: absolute; right: 2px; bottom: 2px;
      width: 6px; height: 6px; border-right: 2px solid #fff; border-bottom: 2px solid #fff;
    }
  `;

  const styleEl = document.createElement("style");
  styleEl.id = "fkWbLiveEffectsCss";
  styleEl.textContent = EFFECTS_CSS + (IS_EDIT_MODE ? EDIT_MODE_CSS : "");
  document.head.appendChild(styleEl);

  const EDITABLE_SEL = [
    ".gif-banner-placeholder span",
    ".gif-banner-placeholder small",
    ".carousel-card .card-num",
    ".carousel-card .card-title",
    "h1", "h2", "h3", "h4", "p", "b", "small", "li", "td", "th",
    ".footer-brand-name",
    ".footer-webapp-cta",
    ".footer-legal a",
    ".footer-bottom > span",
    ".photo-banner-slot",
    ".carousel-card",
    ".review-card",
    ".review-quote",
    ".review-author",
    ".footer-dynamic-empty",
    ".wb-custom-live-block *",
    ".wb-custom-live-block"
  ].join(",");

  function hasOnlyWbWrappers(el) {
    for (let i = 0; i < el.children.length; i++) {
      const ch = el.children[i];
      if (!ch.classList.contains("wb-ch") &&
          !ch.classList.contains("wb-txt-grad") &&
          !ch.classList.contains("wb-overpaint-wrap") &&
          !ch.classList.contains("wb-overpaint-new")) {
        return false;
      }
    }
    return true;
  }

  function wbIsTextLeaf(el) {
    if (!el) return false;
    if (el.getAttribute("data-wb-is-text") === "1") return true;
    if (el.children.length > 0 && !hasOnlyWbWrappers(el)) return false;
    return (el.textContent || "").trim().length > 0;
  }

  function wbCaptureOrig(el) {
    if (!el || el.hasAttribute("data-wb-orig-saved")) return;
    el.setAttribute("data-wb-orig-saved", "1");
    if (wbIsTextLeaf(el)) {
      el.setAttribute("data-wb-is-text", "1");
      el.setAttribute("data-wb-orig-text", el.textContent || "");
    }
    el.setAttribute("data-wb-orig-style", el.getAttribute("style") || "");
  }

  function wbApplyOverrideToEl(el, ov) {
    if (!el) return;
    if (!ov && !el.hasAttribute("data-wb-applied")) return;
    wbCaptureOrig(el);

    el.classList.remove(
      "wb-anim-bounce","wb-anim-inflate","wb-anim-pop","wb-anim-spin","wb-anim-mirror",
      "wb-read-lighter","wb-read-darker","wb-read-faded","wb-read-bold",
      "wb-dec-strike","wb-dec-underline","wb-dec-highlight","wb-dec-circle"
    );

    const isCarouselCard = el.classList.contains("carousel-card");
    const savedTransform = isCarouselCard ? el.style.transform : "";
    const savedOpacity = isCarouselCard ? el.style.opacity : "";
    const savedZ = isCarouselCard ? el.style.zIndex : "";

    const origStyle = el.getAttribute("data-wb-orig-style") || "";
    el.setAttribute("style", origStyle);
    if (isCarouselCard) {
      if (savedTransform) el.style.transform = savedTransform;
      if (savedOpacity) el.style.opacity = savedOpacity;
      if (savedZ) el.style.zIndex = savedZ;
    }

    const isText = el.getAttribute("data-wb-is-text") === "1";
    const baseText = (ov && typeof ov.text === "string") ? ov.text : (el.getAttribute("data-wb-orig-text") || el.textContent || "");

    if (!ov) {
      el.removeAttribute("data-wb-applied");
      if (isText) el.textContent = baseText;
      return;
    }
    el.setAttribute("data-wb-applied", "1");

    if (ov.width) el.style.width = ov.width;
    if (ov.maxWidth) el.style.maxWidth = ov.maxWidth;
    if (ov.height) el.style.height = ov.height;
    if (ov.minHeight) el.style.minHeight = ov.minHeight;
    if (ov.fontSize) el.style.fontSize = ov.fontSize;

    if (ov.readability === "lighter") el.classList.add("wb-read-lighter");
    else if (ov.readability === "darker") el.classList.add("wb-read-darker");
    else if (ov.readability === "faded") el.classList.add("wb-read-faded");
    else if (ov.readability === "bold") el.classList.add("wb-read-bold");

    if (ov.animation === "bounce") el.classList.add("wb-anim-bounce");
    else if (ov.animation === "inflate") el.classList.add("wb-anim-inflate");
    else if (ov.animation === "pop") el.classList.add("wb-anim-pop");
    else if (ov.animation === "spin") el.classList.add("wb-anim-spin");
    else if (ov.animation === "mirror") el.classList.add("wb-anim-mirror");

    const colorMode = ov.colorMode || "none";
    const colorTarget = ov.colorTarget || (isText ? "text" : "bg");
    const decor = ov.decor || {};

    if (colorTarget === "bg" || !isText) {
      if (colorMode === "solid" && ov.solidColor) {
        el.style.background = ov.solidColor;
      } else if (colorMode === "gradient" && ov.gradStart && ov.gradEnd) {
        el.style.background = "linear-gradient(" + (ov.gradAngle || "90deg") + ", " + ov.gradStart + ", " + ov.gradEnd + ")";
      }
    }

    if (isText) {
      if (decor.strike) el.classList.add("wb-dec-strike");
      if (decor.underline) el.classList.add("wb-dec-underline");
      if (decor.highlight) {
        el.classList.add("wb-dec-highlight");
        el.style.setProperty("--wb-hl-color", decor.highlightColor || "#facc15");
      }
      if (decor.circle) {
        el.classList.add("wb-dec-circle");
        el.style.setProperty("--wb-circle-color", decor.circleColor || "#ef4444");
      }

      const useChars = colorMode === "chars" && ov.charStyles && Object.keys(ov.charStyles).length > 0;
      const useTextGrad = colorMode === "gradient" && colorTarget === "text" && ov.gradStart && ov.gradEnd;
      const useOverpaint = !!decor.overpaint;

      if (colorMode === "solid" && colorTarget === "text" && ov.solidColor) {
        el.style.color = ov.solidColor;
      }

      if (useChars || useTextGrad || useOverpaint) {
        el.textContent = "";
        let contentHost = el;
        if (useOverpaint) {
          const opWrap = document.createElement("span");
          opWrap.className = "wb-overpaint-wrap";
          opWrap.style.setProperty("--wb-op-color", decor.overpaintColor || "#ef4444");
          el.appendChild(opWrap);
          contentHost = opWrap;
        }

        if (useChars) {
          Array.from(baseText).forEach(function (ch, idx) {
            const sp = document.createElement("span");
            sp.className = "wb-ch";
            sp.textContent = ch;
            const cs = ov.charStyles[String(idx)];
            if (cs) {
              if (cs.mode === "gradient" && cs.start && cs.end) {
                sp.classList.add("wb-ch-grad");
                sp.style.backgroundImage = "linear-gradient(" + (cs.angle || "135deg") + ", " + cs.start + ", " + cs.end + ")";
              } else if (cs.color) {
                sp.style.color = cs.color;
              }
            }
            contentHost.appendChild(sp);
          });
        } else if (useTextGrad) {
          const gSpan = document.createElement("span");
          gSpan.className = "wb-txt-grad";
          gSpan.style.backgroundImage = "linear-gradient(" + (ov.gradAngle || "90deg") + ", " + ov.gradStart + ", " + ov.gradEnd + ")";
          gSpan.textContent = baseText;
          contentHost.appendChild(gSpan);
        } else {
          contentHost.textContent = baseText;
        }

        if (useOverpaint && decor.overpaintNewText && String(decor.overpaintNewText).trim()) {
          const np = document.createElement("span");
          np.className = "wb-overpaint-new";
          np.style.setProperty("--wb-op-color", decor.overpaintColor || "#ef4444");
          np.textContent = String(decor.overpaintNewText).trim();
          el.appendChild(np);
        }
      } else {
        el.textContent = baseText;
      }
    }
  }

  let currentState = {
    gifBannerUrl: "",
    pricingBannerUrl: "",
    footerCategories: [],
    hiddenSections: {},
    customBlocks: [],
    elementOverrides: {}
  };

  function getSectionKey(el) {
    if (!el) return "page";
    const sec = el.closest("header.top-banner, #secHighlights, #secPricing, #secReviews, #secOverview, .wb-custom-live-block");
    if (!sec) return "page";
    if (sec.matches("header.top-banner")) return "secBanner";
    if (sec.classList.contains("wb-custom-live-block")) return sec.getAttribute("data-custom-id") || "custom";
    return sec.id || "page";
  }

  function assignEditableIds() {
    const all = document.querySelectorAll(EDITABLE_SEL);
    const counter = {};
    all.forEach(function (el) {
      if (el.closest("#fkWbFloatingBar, #siteMenuPanel, #appearanceSheet, #itemPopup") ||
          el.id === "fkWbOverlayBox" || el.id === "fkWbResizeHandle") return;
      if (el.closest(".banner-controls")) return;
      if (el.classList.contains("wb-ch") || el.classList.contains("wb-txt-grad") ||
          el.classList.contains("wb-overpaint-wrap") || el.classList.contains("wb-overpaint-new")) return;
      const secKey = getSectionKey(el);
      const tag = el.tagName.toLowerCase();
      const base = secKey + "__" + tag;
      counter[base] = (counter[base] || 0) + 1;
      el.setAttribute("data-wb-el", base + "_" + counter[base]);
      wbCaptureOrig(el);
    });
  }

  // ---- Medien-Auflösung (ls:// dedicated localStorage Slot, idb:// auf http(s), Direkt-URL & Data-URL) ----
  const MEDIA_DB_NAME = "fk_webseite_media_db";
  const MEDIA_STORE = "media";

  function openMediaDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB || window.location.protocol === "file:") {
        return reject(new Error("IndexedDB übersprungen"));
      }
      let settled = false;
      const timer = setTimeout(() => { if (!settled) { settled = true; reject(new Error("IDB Timeout")); } }, 600);
      try {
        const req = indexedDB.open(MEDIA_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(MEDIA_STORE)) db.createObjectStore(MEDIA_STORE);
        };
        req.onsuccess = () => { if (!settled) { settled = true; clearTimeout(timer); resolve(req.result); } };
        req.onerror = () => { if (!settled) { settled = true; clearTimeout(timer); reject(req.error); } };
        req.onblocked = () => { if (!settled) { settled = true; clearTimeout(timer); reject(new Error("IDB Blocked")); } };
      } catch (e) {
        if (!settled) { settled = true; clearTimeout(timer); reject(e); }
      }
    });
  }

  async function resolveMediaUrl(rawUrl) {
    const str = String(rawUrl || "").trim();
    if (!str) return "";
    if (str.startsWith("ls://")) {
      const lsKey = str.slice(5);
      try { return localStorage.getItem(lsKey) || ""; } catch (_) { return ""; }
    }
    if (!str.startsWith("idb://")) return str;
    const key = str.slice(6);
    try {
      const db = await openMediaDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(MEDIA_STORE, "readonly");
        const getReq = tx.objectStore(MEDIA_STORE).get(key);
        getReq.onsuccess = () => resolve(typeof getReq.result === "string" ? getReq.result : "");
        getReq.onerror = () => resolve("");
      });
    } catch (_) {
      return "";
    }
  }

  function applyMediaToImg(imgEl, rawUrl, onResolved) {
    if (!imgEl) return;
    const clean = String(rawUrl || "").trim();
    if (!clean) {
      imgEl.removeAttribute("src");
      imgEl.removeAttribute("data-wb-media-sig");
      imgEl.classList.remove("has-src");
      if (onResolved) onResolved(false);
      return;
    }
    const setResolved = (resolved) => {
      if (resolved) {
        const sig = clean.startsWith("data:") ? ("data:" + resolved.length + ":" + resolved.slice(0, 48)) : clean;
        if (imgEl.getAttribute("data-wb-media-sig") !== sig || !imgEl.getAttribute("src")) {
          imgEl.src = resolved;
          imgEl.setAttribute("data-wb-media-sig", sig);
        }
        imgEl.classList.add("has-src");
        if (onResolved) onResolved(true);
      } else {
        imgEl.removeAttribute("src");
        imgEl.removeAttribute("data-wb-media-sig");
        imgEl.classList.remove("has-src");
        if (onResolved) onResolved(false);
      }
    };
    if (clean.startsWith("fkblob://")) {
      const cloud = window.FKCloud || (window.parent && window.parent.FKCloud);
      if (cloud && typeof cloud.resolveMediaRef === "function") {
        try { if (typeof cloud.init === "function") cloud.init(); } catch (_) {}
        cloud.resolveMediaRef(clean).then(resolved => setResolved(resolved));
      } else if (typeof indexedDB !== "undefined") {
        try {
          const req = indexedDB.open("fk_cloud_media_cache_v1", 1);
          req.onupgradeneeded = () => {
            if (!req.result.objectStoreNames.contains("blobs")) req.result.createObjectStore("blobs");
          };
          req.onsuccess = () => {
            try {
              const tx = req.result.transaction("blobs", "readonly");
              const g = tx.objectStore("blobs").get(clean);
              g.onsuccess = () => setResolved(typeof g.result === "string" ? g.result : "");
              g.onerror = () => setResolved("");
            } catch (_) { setResolved(""); }
          };
          req.onerror = () => setResolved("");
        } catch (_) { setResolved(""); }
      } else {
        setResolved("");
      }
      return;
    }
    if (clean.startsWith("ls://")) {
      let resolved = "";
      try { resolved = localStorage.getItem(clean.slice(5)) || ""; } catch (_) {}
      setResolved(resolved);
      return;
    }
    if (clean.startsWith("idb://")) {
      resolveMediaUrl(clean).then(resolved => setResolved(resolved));
    } else {
      setResolved(clean);
    }
  }

  let forcedPreviewDevice = ""; // "" (auto via viewport width) | "desktop" | "tablet" | "mobile"

  function setForcedPreviewDevice(dev) {
    forcedPreviewDevice = (dev === "desktop" || dev === "tablet" || dev === "mobile") ? dev : "";
    if (forcedPreviewDevice) {
      document.documentElement.setAttribute("data-wb-preview-device", forcedPreviewDevice);
    } else {
      document.documentElement.removeAttribute("data-wb-preview-device");
    }
  }

  function detectDeviceKey() {
    if (forcedPreviewDevice === "desktop" || forcedPreviewDevice === "tablet" || forcedPreviewDevice === "mobile") {
      return forcedPreviewDevice;
    }
    const w = window.innerWidth || document.documentElement.clientWidth || 1280;
    if (w <= 540) return "mobile";
    if (w <= 960) return "tablet";
    return "desktop";
  }

  function normalizeSingleCrop(crop) {
    const c = (crop && typeof crop === "object") ? crop : {};
    const fit = c.fit === "contain" ? "contain" : "cover";
    const posX = Number.isFinite(Number(c.posX)) ? Math.max(0, Math.min(100, Number(c.posX))) : 50;
    const posY = Number.isFinite(Number(c.posY)) ? Math.max(0, Math.min(100, Number(c.posY))) : 50;
    const zoom = Number.isFinite(Number(c.zoom)) ? Math.max(0.25, Math.min(3, Number(c.zoom))) : 1;
    const bgColor = typeof c.bgColor === "string" && c.bgColor.trim() ? c.bgColor.trim() : "";
    return { fit, posX, posY, zoom, bgColor };
  }

  function resolveCropForDevice(crop, deviceKey) {
    if (!crop || typeof crop !== "object") return normalizeSingleCrop(null);
    const dk = deviceKey || detectDeviceKey();
    if (crop.desktop || crop.tablet || crop.mobile) {
      return normalizeSingleCrop(crop[dk] || crop.desktop || crop.tablet || crop.mobile);
    }
    return normalizeSingleCrop(crop);
  }

  function applyBannerCrop(imgEl, containerEl, crop, hasMedia, deviceOverride) {
    if (!imgEl) return;
    if (!hasMedia) {
      imgEl.style.removeProperty("object-fit");
      imgEl.style.removeProperty("object-position");
      imgEl.style.removeProperty("transform");
      imgEl.style.removeProperty("transform-origin");
      if (containerEl) containerEl.style.removeProperty("background");
      return;
    }
    const c = resolveCropForDevice(crop, deviceOverride);
    imgEl.style.setProperty("object-fit", c.fit, "important");
    imgEl.style.setProperty("object-position", `${c.posX}% ${c.posY}%`, "important");
    imgEl.style.setProperty("transform-origin", `${c.posX}% ${c.posY}%`, "important");
    if (c.zoom !== 1) {
      imgEl.style.setProperty("transform", `scale(${c.zoom})`, "important");
    } else {
      imgEl.style.removeProperty("transform");
    }
    if (containerEl) {
      if ((c.fit === "contain" || c.zoom < 1) && c.bgColor) {
        containerEl.style.setProperty("background", c.bgColor, "important");
      } else {
        containerEl.style.removeProperty("background");
      }
    }
  }

  function reapplyAllBannerCrops() {
    const gifHeader = document.querySelector("header.top-banner");
    const gifImg = document.getElementById("gifBannerImg");
    if (gifImg && gifImg.classList.contains("has-src")) {
      applyBannerCrop(gifImg, gifHeader, currentState.gifBannerCrop, true);
    }
    const priceSlot = document.getElementById("pricingPhotoBanner");
    const priceImg = document.getElementById("pricingPhotoBannerImg");
    if (priceImg && priceImg.classList.contains("has-src")) {
      applyBannerCrop(priceImg, priceSlot, currentState.pricingBannerCrop, true);
    }
  }

  function applyLiveState(state) {
    currentState = Object.assign({
      gifBannerUrl: "",
      gifBannerPreviewData: "",
      gifBannerCrop: null,
      pricingBannerUrl: "",
      pricingBannerPreviewData: "",
      pricingBannerCrop: null,
      previewDevice: "",
      footerCategories: [],
      hiddenSections: {},
      customBlocks: [],
      elementOverrides: {}
    }, state || {});

    if (currentState.previewDevice === "desktop" || currentState.previewDevice === "tablet" || currentState.previewDevice === "mobile") {
      setForcedPreviewDevice(currentState.previewDevice);
    }

    // 1. GIF-Banner (unterstützt Direkt-URL, Data-URL & große GIFs + exakten Geräte-Zuschnitt ohne Animationsverlust)
    const gifHeader = document.querySelector("header.top-banner");
    const gifImg = document.getElementById("gifBannerImg");
    const gifPh = document.getElementById("gifBannerPlaceholder");
    if (gifImg) {
      const gSrc = String(currentState.gifBannerPreviewData || currentState.gifBannerUrl || "").trim();
      applyMediaToImg(gifImg, gSrc, (hasMedia) => {
        if (gifPh) gifPh.style.display = hasMedia ? "none" : "";
        applyBannerCrop(gifImg, gifHeader, currentState.gifBannerCrop, hasMedia);
      });
    }

    // 2. Foto-Banner (Preise und Leistung)
    const priceSlot = document.getElementById("pricingPhotoBanner");
    const priceImg = document.getElementById("pricingPhotoBannerImg");
    if (priceImg) {
      const pSrc = String(currentState.pricingBannerPreviewData || currentState.pricingBannerUrl || "").trim();
      applyMediaToImg(priceImg, pSrc, (hasMedia) => {
        if (priceSlot) priceSlot.classList.toggle("has-media", !!hasMedia);
        applyBannerCrop(priceImg, priceSlot, currentState.pricingBannerCrop, hasMedia);
      });
    }

    // 3. Footer-Kategorien
    const footerWrap = document.getElementById("footerDynamicCategories");
    if (footerWrap) {
      const cats = Array.isArray(currentState.footerCategories)
        ? currentState.footerCategories.filter(c => c && String(c.title || "").trim())
        : [];
      if (cats.length > 0) {
        footerWrap.innerHTML = "";
        cats.forEach(c => {
          const col = document.createElement("div");
          col.className = "footer-dyn-col";
          const h3 = document.createElement("h3");
          h3.textContent = String(c.title).trim();
          col.appendChild(h3);
          const ul = document.createElement("ul");
          (Array.isArray(c.items) ? c.items : []).forEach(it => {
            const li = document.createElement("li");
            li.textContent = String(it).trim();
            if (li.textContent) ul.appendChild(li);
          });
          col.appendChild(ul);
          footerWrap.appendChild(col);
        });
      } else {
        footerWrap.innerHTML = `
          <div class="footer-dynamic-empty">
            <b>Kategorien-Übersicht (WebTool FK)</b>
            <small>Die hier angezeigten Kategorien und Inhalte werden vom Hoster über das WebTool gesteuert.</small>
          </div>
        `;
      }
    }

    // 4. Eingefügte HTML-Blöcke
    const customHost = document.getElementById("webseiteCustomBlocks");
    if (customHost) {
      const blocks = Array.isArray(currentState.customBlocks) ? currentState.customBlocks : [];
      customHost.innerHTML = "";
      blocks.forEach(b => {
        if (!b || b.visible === false) return;
        const wrap = document.createElement("section");
        wrap.className = "site-section wb-custom-live-block";
        wrap.setAttribute("data-custom-id", b.id || "custom");
        wrap.innerHTML = b.html || "";
        customHost.appendChild(wrap);
      });
    }

    // 5. Sichtbarkeit der Hauptbereiche
    const hidden = currentState.hiddenSections || {};
    const secMap = {
      secBanner: document.querySelector("header.top-banner"),
      secHighlights: document.getElementById("secHighlights"),
      secPricing: document.getElementById("secPricing"),
      secReviews: document.getElementById("secReviews"),
      secOverview: document.getElementById("secOverview")
    };
    Object.keys(secMap).forEach(k => {
      if (secMap[k]) secMap[k].classList.toggle("wb-sec-hidden-live", !!hidden[k]);
    });

    // 6. Gelernte Agent-Funktionen (CSS / Attribute) & Externe-Link-Korrekturen anwenden
    let learnedStyleTag = document.getElementById("fkWbLearnedCss");
    if (!learnedStyleTag) {
      learnedStyleTag = document.createElement("style");
      learnedStyleTag.id = "fkWbLearnedCss";
      document.head.appendChild(learnedStyleTag);
    }
    learnedStyleTag.textContent = String(currentState.learnedCss || "");

    const openAllDetails = !!currentState.openAllDetails;
    if (openAllDetails) {
      document.querySelectorAll("details").forEach(d => d.setAttribute("open", ""));
    }

    const blankHrefs = Array.isArray(currentState.externalBlankHrefs) ? currentState.externalBlankHrefs : [];
    const forceAllExtBlank = !!currentState.forceAllExternalBlank;
    if (forceAllExtBlank || blankHrefs.length) {
      document.querySelectorAll("a[href]").forEach(a => {
        const h = (a.getAttribute("href") || "").trim();
        const isExt = /^https?:\/\//i.test(h) || /^\/\//.test(h);
        if ((forceAllExtBlank && isExt) || blankHrefs.includes(h)) {
          a.setAttribute("target", "_blank");
          a.setAttribute("rel", "noopener noreferrer");
        }
      });
    }

    // 7. Element-IDs neu zuweisen & Element-Overrides anwenden
    assignEditableIds();
    const ovMap = currentState.elementOverrides || {};
    document.querySelectorAll("[data-wb-el]").forEach(el => {
      const id = el.getAttribute("data-wb-el");
      wbApplyOverrideToEl(el, ovMap[id] || null);
    });
    // Banner-Zuschnitte NACH Element-Overrides erneut anwenden, damit nichts überschrieben wird
    reapplyAllBannerCrops();
  }

  const SCHEDULES_KEY = "fk_webseite_publish_plans";
  const LIVE_PROJECT_KEY = "fk_webseite_live_project";
  const BUILDER_PROJECT_KEY = "fk_webseite_builder_project";

  // In-Memory Cloud-Cache (funktioniert auch komplett ohne localStorage / im Inkognito / auf fremden Geräten)
  const cloudCache = {
    loaded: false,
    liveProj: null,
    builderProj: null,
    webCfg: null,
    schedules: null
  };

  function getEffectiveSchedules() {
    if (Array.isArray(cloudCache.schedules)) return cloudCache.schedules;
    try {
      const raw = localStorage.getItem(SCHEDULES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    return [];
  }

  function getEffectiveLiveProject() {
    if (cloudCache.liveProj) return cloudCache.liveProj;
    try {
      return JSON.parse(localStorage.getItem(LIVE_PROJECT_KEY) || "null");
    } catch (_) {
      return null;
    }
  }

  function getEffectiveBuilderProject() {
    if (cloudCache.builderProj) return cloudCache.builderProj;
    try {
      return JSON.parse(localStorage.getItem(BUILDER_PROJECT_KEY) || "null");
    } catch (_) {
      return null;
    }
  }

  function resolveScheduledVersionState(liveUpdatedAt) {
    if (IS_EDIT_MODE) return null;
    const plans = getEffectiveSchedules();
    if (!Array.isArray(plans) || !plans.length) return null;

    const now = Date.now();
    const activePlans = plans.filter(p => p && !p.paused && Number(p.startAt || 0) <= now);
    if (!activePlans.length) return null;

    // Neuesten gestarteten Plan prüfen
    activePlans.sort((a, b) => Number(b.startAt || 0) - Number(a.startAt || 0));
    const latest = activePlans[0];

    let planEffectiveAt = Math.max(Number(latest.startAt || 0), Number(latest.createdAt || 0));
    let targetVersionKey = latest.versionKey;
    if (latest.durationType === "range" && latest.endAt && now > Number(latest.endAt)) {
      planEffectiveAt = Math.max(planEffectiveAt, Number(latest.endAt || 0));
      // Zeitraum abgelaufen -> Nachfolge-Regel anwenden
      if (latest.afterAction === "specific" && latest.afterVersionKey) {
        targetVersionKey = latest.afterVersionKey;
      } else if (latest.afterAction === "previous" && latest.previousVersionKey) {
        targetVersionKey = latest.previousVersionKey;
      } else {
        return null;
      }
    }

    // Falls der Nutzer NACH dem Plan manuell neuere Änderungen gespeichert/übernommen hat, gewinnen die neueren Änderungen!
    if (liveUpdatedAt && Number(liveUpdatedAt) > planEffectiveAt) {
      return null;
    }

    if (!targetVersionKey || targetVersionKey === "standard_original") {
      return {
        kind: "live",
        state: {
          gifBannerUrl: "",
          pricingBannerUrl: "",
          footerCategories: [],
          hiddenSections: {},
          customBlocks: [],
          elementOverrides: {},
          learnedCss: ""
        }
      };
    }

    if (targetVersionKey.startsWith("live:")) {
      const verNum = Number(targetVersionKey.split(":")[1]);
      try {
        const proj = getEffectiveLiveProject();
        if (proj) {
          if (Number(proj.version) === verNum && proj.current) return { kind: "live", state: proj.current };
          const h = (proj.history || []).find(x => Number(x.version) === verNum);
          if (h && h.state) return { kind: "live", state: h.state };
        }
      } catch (_) {}
    }

    if (targetVersionKey.startsWith("builder:")) {
      const verNum = Number(targetVersionKey.split(":")[1]);
      try {
        const proj = getEffectiveBuilderProject();
        if (proj) {
          let st = null;
          if (Number(proj.version) === verNum && proj.current) st = proj.current;
          else {
            const h = (proj.history || []).find(x => Number(x.version) === verNum);
            if (h && h.state) st = h.state;
          }
          if (st && latest.cachedBuilderHtml) {
            return { kind: "builder_html", html: latest.cachedBuilderHtml };
          }
        }
      } catch (_) {}
    }
    return null;
  }

  function loadSavedLiveEdits() {
    let saved = null;
    try {
      const raw = localStorage.getItem(LIVE_EDITS_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch (_) {}

    // Cloud-Stand priorisieren, wenn vorhanden und nicht älter als lokaler Cache
    const cloudLive = cloudCache.liveProj && cloudCache.liveProj.current ? cloudCache.liveProj.current : null;
    const cloudSavedAt = Number((cloudCache.liveProj && cloudCache.liveProj.savedAt) || (cloudLive && cloudLive.updatedAt) || 0);
    const localSavedAt = Number((saved && saved.updatedAt) || 0);
    if (cloudLive && (!saved || cloudSavedAt >= localSavedAt)) {
      saved = Object.assign({}, cloudLive, { updatedAt: cloudSavedAt || Date.now() });
    }

    // 1. Aktiven Veröffentlichungs-Plan auswerten (nur falls neuer als letzte manuelle Speicherung)
    const liveUpdatedAt = saved && Number(saved.updatedAt || 0) ? Number(saved.updatedAt) : 0;
    const scheduled = resolveScheduledVersionState(liveUpdatedAt);
    if (scheduled) {
      if (scheduled.kind === "builder_html" && scheduled.html) {
        document.open();
        document.write(scheduled.html);
        document.close();
        return;
      }
      if (scheduled.kind === "live" && scheduled.state) {
        applyLiveState(scheduled.state);
        return;
      }
    }

    if (!saved) {
      let c = cloudCache.webCfg || null;
      if (!c) {
        try {
          const rawC = localStorage.getItem(WEBSEITE_CONTENT_KEY);
          if (rawC) c = JSON.parse(rawC);
        } catch (_) {}
      }
      if (c) {
        saved = {
          gifBannerUrl: "",
          gifBannerCrop: c.gifBannerCrop || null,
          pricingBannerUrl: c.pricingBannerUrl || "",
          pricingBannerCrop: c.pricingBannerCrop || null,
          footerCategories: Array.isArray(c.footerCategories) ? c.footerCategories : [],
          hiddenSections: {},
          customBlocks: [],
          elementOverrides: {}
        };
      }
    }
    if (saved) applyLiveState(saved);
    else assignEditableIds();
  }

  // Sicherstellen, dass nach asynchronem Bild-Load der Crop immer exakt sitzt
  ["gifBannerImg", "pricingPhotoBannerImg"].forEach(id => {
    const img = document.getElementById(id);
    if (img) img.addEventListener("load", reapplyAllBannerCrops);
  });

  loadSavedLiveEdits();

  // Echte Firebase-Cloud-Synchronisation für Besucher & andere Geräte (nur im normalen Ansichts-Modus)
  async function initCloudSyncForWebseite() {
    if (IS_EDIT_MODE) return;
    const cloud = window.FKCloud || (window.parent && window.parent.FKCloud);
    if (!cloud || typeof cloud.init !== "function") return;
    if (!cloud.init()) return;

    try {
      const [liveProj, webCfg, schedules, builderProj] = await Promise.all([
        typeof cloud.getLiveWebseiteProject === "function" ? cloud.getLiveWebseiteProject().catch(() => null) : null,
        typeof cloud.getWebseiteConfig === "function" ? cloud.getWebseiteConfig().catch(() => null) : null,
        typeof cloud.getWebseiteSchedules === "function" ? cloud.getWebseiteSchedules().catch(() => null) : null,
        typeof cloud.getWebsiteBuilderProject === "function" ? cloud.getWebsiteBuilderProject().catch(() => null) : null
      ]);
      cloudCache.loaded = true;
      if (liveProj) cloudCache.liveProj = liveProj;
      if (webCfg) cloudCache.webCfg = webCfg;
      if (Array.isArray(schedules)) cloudCache.schedules = schedules;
      if (builderProj) cloudCache.builderProj = builderProj;
      loadSavedLiveEdits();

      // Echtzeit-Updates abonnieren (sofortige Übernahme bei Speichern im WebTool)
      if (typeof cloud.subscribeLiveWebseiteProject === "function") {
        cloud.subscribeLiveWebseiteProject(proj => {
          if (proj) {
            cloudCache.liveProj = proj;
            loadSavedLiveEdits();
          }
        });
      }
      if (typeof cloud.subscribeWebseiteConfig === "function") {
        cloud.subscribeWebseiteConfig(cfg => {
          if (cfg) {
            cloudCache.webCfg = cfg;
            if (!cloudCache.liveProj || !cloudCache.liveProj.current) loadSavedLiveEdits();
          }
        });
      }
      if (typeof cloud.subscribeWebseiteSchedules === "function") {
        cloud.subscribeWebseiteSchedules(plans => {
          if (Array.isArray(plans)) {
            cloudCache.schedules = plans;
            loadSavedLiveEdits();
          }
        });
      }
    } catch (err) {
      console.warn("Webseite Cloud-Sync Fehler:", err);
    }
  }

  initCloudSyncForWebseite();

  window.addEventListener("storage", function (e) {
    if (!IS_EDIT_MODE && (
      e.key === LIVE_EDITS_KEY ||
      e.key === WEBSEITE_CONTENT_KEY ||
      e.key === SCHEDULES_KEY ||
      e.key === "fk_webseite_gif_banner" ||
      e.key === "fk_webseite_pricing_banner"
    )) {
      loadSavedLiveEdits();
    }
  });

  window.addEventListener("resize", function () {
    reapplyAllBannerCrops();
  });

  window.addEventListener("message", function (ev) {
    if (!ev || !ev.data) return;
    if (ev.data.type === "fk_wb_set_preview_device") {
      setForcedPreviewDevice(ev.data.device || "");
      reapplyAllBannerCrops();
    }
  });

  if (!IS_EDIT_MODE) return;

  // ================= INTERAKTIVER BEARBEITUNGSMODUS (?edit=1) =================
  const overlay = document.createElement("div");
  overlay.id = "fkWbOverlayBox";
  const bar = document.createElement("div");
  bar.id = "fkWbFloatingBar";
  bar.innerHTML = `
    <span id="fkWbBarTag" style="opacity:0.85; margin-right:4px;">Element</span>
    <button type="button" id="fkWbBtnEditTxt" title="Text direkt bearbeiten">Text ändern</button>
    <button type="button" id="fkWbBtnSmaller" title="Kleiner">−</button>
    <button type="button" id="fkWbBtnBigger" title="Größer">+</button>
    <button type="button" id="fkWbBtnResetEl" title="Element zurücksetzen">Reset</button>
  `;
  const handle = document.createElement("div");
  handle.id = "fkWbResizeHandle";
  handle.title = "Ziehen zum Vergrößern / Verkleinern";
  document.body.appendChild(overlay);
  document.body.appendChild(bar);
  document.body.appendChild(handle);

  const barTag = document.getElementById("fkWbBarTag");
  let activeEl = null;
  let editingEl = null;

  function getPlainText(el) {
    if (!el) return "";
    const id = el.getAttribute("data-wb-el");
    const ov = currentState.elementOverrides && currentState.elementOverrides[id];
    if (ov && typeof ov.text === "string") return ov.text;
    if (el.hasAttribute("data-wb-orig-text")) return el.getAttribute("data-wb-orig-text") || "";
    return el.textContent || "";
  }

  function positionControls() {
    if (!activeEl || !document.body.contains(activeEl)) {
      overlay.style.display = "none";
      bar.style.display = "none";
      handle.style.display = "none";
      return;
    }
    const r = activeEl.getBoundingClientRect();
    overlay.style.display = "block";
    overlay.style.left = Math.max(0, r.left - 2) + "px";
    overlay.style.top = Math.max(0, r.top - 2) + "px";
    overlay.style.width = Math.max(16, r.width + 4) + "px";
    overlay.style.height = Math.max(16, r.height + 4) + "px";

    handle.style.display = "block";
    handle.style.left = Math.min(window.innerWidth - 18, Math.max(0, r.right - 8)) + "px";
    handle.style.top = Math.min(window.innerHeight - 18, Math.max(0, r.bottom - 8)) + "px";

    bar.style.display = "flex";
    let barTop = r.top - 36;
    if (barTop < 6) barTop = Math.min(window.innerHeight - 36, r.bottom + 8);
    bar.style.top = barTop + "px";
    bar.style.left = Math.min(window.innerWidth - 260, Math.max(6, r.left)) + "px";
    barTag.textContent = activeEl.tagName.toLowerCase();
    document.getElementById("fkWbBtnEditTxt").style.display = wbIsTextLeaf(activeEl) ? "" : "none";
  }

  function notifyOverride(elId, patch) {
    currentState.elementOverrides = currentState.elementOverrides || {};
    currentState.elementOverrides[elId] = Object.assign({}, currentState.elementOverrides[elId] || {}, patch);
    if (window.parent) {
      window.parent.postMessage({
        type: "fk_wb_live_el_override",
        elId: elId,
        override: currentState.elementOverrides[elId]
      }, "*");
    }
  }

  function selectEl(el) {
    if (editingEl && editingEl !== el) finishTextEdit();
    if (activeEl) activeEl.classList.remove("wb-el-active");
    activeEl = el;
    if (activeEl) {
      activeEl.classList.add("wb-el-active");
      const elId = activeEl.getAttribute("data-wb-el");
      const secKey = getSectionKey(activeEl);
      if (window.parent) {
        window.parent.postMessage({
          type: "fk_wb_live_select",
          sectionKey: secKey,
          elId: elId,
          tag: activeEl.tagName.toLowerCase(),
          isText: wbIsTextLeaf(activeEl),
          text: wbIsTextLeaf(activeEl) ? getPlainText(activeEl) : ""
        }, "*");
      }
    }
    positionControls();
  }

  function startTextEdit(el) {
    if (!el || !wbIsTextLeaf(el)) return;
    if (editingEl && editingEl !== el) finishTextEdit();
    editingEl = el;
    el.textContent = getPlainText(el);
    el.setAttribute("contenteditable", "true");
    el.classList.add("wb-el-editing");
    el.focus();
    try {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (_) {}
  }

  function finishTextEdit() {
    if (!editingEl) return;
    const el = editingEl;
    editingEl = null;
    el.removeAttribute("contenteditable");
    el.classList.remove("wb-el-editing");
    const elId = el.getAttribute("data-wb-el");
    const newTxt = el.textContent || "";
    if (elId) {
      notifyOverride(elId, { text: newTxt });
      wbApplyOverrideToEl(el, currentState.elementOverrides[elId]);
    }
    positionControls();
  }

  document.addEventListener("mouseover", function (e) {
    const el = e.target.closest("[data-wb-el]");
    document.querySelectorAll(".wb-el-hover").forEach(n => n.classList.remove("wb-el-hover"));
    if (el && el !== activeEl) el.classList.add("wb-el-hover");
  });

  document.addEventListener("click", function (e) {
    if (e.target.closest("#fkWbFloatingBar") || e.target === handle) return;
    if (e.target.closest(".banner-controls, .carousel-controls, .reviews-controls")) return;
    const el = e.target.closest("[data-wb-el]");
    if (el) {
      e.preventDefault();
      e.stopPropagation();
      if (editingEl === el) return;
      selectEl(el);
    }
  }, true);

  document.addEventListener("dblclick", function (e) {
    if (e.target.closest("#fkWbFloatingBar") || e.target === handle) return;
    const el = e.target.closest("[data-wb-el]");
    if (el && wbIsTextLeaf(el)) {
      e.preventDefault();
      e.stopPropagation();
      selectEl(el);
      startTextEdit(el);
    }
  }, true);

  document.addEventListener("keydown", function (e) {
    if (editingEl && e.key === "Escape") finishTextEdit();
  });
  document.addEventListener("focusout", function (e) {
    if (editingEl && e.target === editingEl) setTimeout(finishTextEdit, 50);
  });

  document.getElementById("fkWbBtnEditTxt").addEventListener("click", function () {
    if (activeEl) startTextEdit(activeEl);
  });

  function stepResize(delta) {
    if (!activeEl) return;
    const elId = activeEl.getAttribute("data-wb-el");
    if (!elId) return;
    const cs = window.getComputedStyle(activeEl);
    if (wbIsTextLeaf(activeEl)) {
      const curFs = parseFloat(cs.fontSize) || 16;
      const nextFs = Math.max(10, Math.min(96, Math.round(curFs + delta * 3)));
      activeEl.style.fontSize = nextFs + "px";
      notifyOverride(elId, { fontSize: nextFs + "px" });
    } else {
      const r = activeEl.getBoundingClientRect();
      const nextW = Math.max(80, Math.round(r.width + delta * 28));
      const nextH = Math.max(40, Math.round(r.height + delta * 20));
      activeEl.style.width = nextW + "px";
      activeEl.style.maxWidth = "100%";
      activeEl.style.minHeight = nextH + "px";
      notifyOverride(elId, { width: nextW + "px", maxWidth: "100%", minHeight: nextH + "px" });
    }
    positionControls();
  }

  document.getElementById("fkWbBtnBigger").addEventListener("click", function () { stepResize(1); });
  document.getElementById("fkWbBtnSmaller").addEventListener("click", function () { stepResize(-1); });
  document.getElementById("fkWbBtnResetEl").addEventListener("click", function () {
    if (!activeEl) return;
    const elId = activeEl.getAttribute("data-wb-el");
    if (!elId) return;
    if (currentState.elementOverrides) delete currentState.elementOverrides[elId];
    wbApplyOverrideToEl(activeEl, null);
    positionControls();
    if (window.parent) {
      window.parent.postMessage({ type: "fk_wb_live_el_reset", elId: elId }, "*");
    }
  });

  // Größer / kleiner ziehen
  let dragging = false;
  let startX = 0, startY = 0, startW = 0, startH = 0, startFs = 16;

  handle.addEventListener("mousedown", function (e) {
    if (!activeEl) return;
    e.preventDefault();
    e.stopPropagation();
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    const r = activeEl.getBoundingClientRect();
    startW = r.width;
    startH = r.height;
    startFs = parseFloat(window.getComputedStyle(activeEl).fontSize) || 16;
  });

  window.addEventListener("mousemove", function (e) {
    if (!dragging || !activeEl) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (wbIsTextLeaf(activeEl)) {
      const scale = Math.max(10, Math.min(96, Math.round(startFs + (dx + dy) * 0.18)));
      activeEl.style.fontSize = scale + "px";
      if (Math.abs(dx) > 12) {
        activeEl.style.width = Math.max(60, Math.round(startW + dx)) + "px";
        activeEl.style.maxWidth = "100%";
      }
    } else {
      activeEl.style.width = Math.max(80, Math.round(startW + dx)) + "px";
      activeEl.style.maxWidth = "100%";
      activeEl.style.minHeight = Math.max(40, Math.round(startH + dy)) + "px";
    }
    positionControls();
  });

  window.addEventListener("mouseup", function () {
    if (!dragging || !activeEl) return;
    dragging = false;
    const elId = activeEl.getAttribute("data-wb-el");
    if (!elId) return;
    const patch = {};
    if (activeEl.style.width) { patch.width = activeEl.style.width; patch.maxWidth = "100%"; }
    if (activeEl.style.minHeight) patch.minHeight = activeEl.style.minHeight;
    if (activeEl.style.fontSize) patch.fontSize = activeEl.style.fontSize;
    notifyOverride(elId, patch);
    positionControls();
  });

  function measureBannerMetrics() {
    const gifEl = document.querySelector("header.top-banner");
    const priceEl = document.getElementById("pricingPhotoBanner");
    const gr = gifEl ? gifEl.getBoundingClientRect() : null;
    const pr = priceEl ? priceEl.getBoundingClientRect() : null;
    return {
      gif: {
        w: gr && gr.width > 40 ? Math.round(gr.width) : 1200,
        h: gr && gr.height > 40 ? Math.round(gr.height) : 220
      },
      pricing: {
        w: pr && pr.width > 40 ? Math.round(pr.width) : 1000,
        h: pr && pr.height > 40 ? Math.round(pr.height) : 260
      }
    };
  }

  function sendBannerMetrics() {
    if (window.parent) {
      window.parent.postMessage({
        type: "fk_wb_live_metrics",
        metrics: measureBannerMetrics()
      }, "*");
    }
  }

  const pageScroll = document.getElementById("pageScroll");
  if (pageScroll) pageScroll.addEventListener("scroll", positionControls, { passive: true });
  window.addEventListener("scroll", positionControls, true);
  window.addEventListener("resize", function () {
    positionControls();
    sendBannerMetrics();
    reapplyAllBannerCrops();
  });

  // Befehle vom WebTool-Parent empfangen
  window.addEventListener("message", function (ev) {
    if (!ev || !ev.data) return;
    const msg = ev.data;
    if (msg.type === "fk_wb_live_state") {
      applyLiveState(msg.state);
      if (activeEl && !document.body.contains(activeEl)) activeEl = null;
      positionControls();
    } else if (msg.type === "fk_wb_apply_banner_crop") {
      if (msg.previewDevice === "desktop" || msg.previewDevice === "tablet" || msg.previewDevice === "mobile") {
        setForcedPreviewDevice(msg.previewDevice);
      }
      if (msg.target === "gif") {
        currentState.gifBannerCrop = msg.crop;
      } else if (msg.target === "pricing") {
        currentState.pricingBannerCrop = msg.crop;
      }
      reapplyAllBannerCrops();
    } else if (msg.type === "fk_wb_request_metrics") {
      sendBannerMetrics();
    } else if (msg.type === "fk_wb_apply_override" && msg.elId) {
      const tEl = document.querySelector('[data-wb-el="' + msg.elId + '"]');
      if (tEl) {
        currentState.elementOverrides = currentState.elementOverrides || {};
        if (msg.override) {
          currentState.elementOverrides[msg.elId] = msg.override;
          wbApplyOverrideToEl(tEl, msg.override);
        } else {
          delete currentState.elementOverrides[msg.elId];
          wbApplyOverrideToEl(tEl, null);
        }
        if (activeEl === tEl) positionControls();
      }
    } else if (msg.type === "fk_wb_step_resize" && msg.elId) {
      const rEl = document.querySelector('[data-wb-el="' + msg.elId + '"]');
      if (rEl) {
        activeEl = rEl;
        stepResize(msg.delta || 0);
      }
    } else if (msg.type === "fk_wb_scroll_to" && msg.sectionKey) {
      let target = null;
      if (msg.sectionKey === "secBanner") target = document.querySelector("header.top-banner");
      else target = document.getElementById(msg.sectionKey) || document.querySelector('[data-custom-id="' + msg.sectionKey + '"]');
      if (target && pageScroll && msg.sectionKey !== "secBanner") {
        const sr = pageScroll.getBoundingClientRect();
        const tr = target.getBoundingClientRect();
        pageScroll.scrollTo({ top: Math.max(0, pageScroll.scrollTop + (tr.top - sr.top) - 16), behavior: "smooth" });
      }
    } else if (msg.type === "fk_wb_get_html") {
      // Bereinigten HTML-Snapshot (ohne Editor-Overlays) zurücksenden
      const clone = document.documentElement.cloneNode(true);
      ["fkWbOverlayBox", "fkWbFloatingBar", "fkWbResizeHandle"].forEach(id => {
        const n = clone.querySelector("#" + id);
        if (n) n.remove();
      });
      clone.querySelectorAll(".wb-el-hover,.wb-el-active,.wb-el-editing").forEach(n => {
        n.classList.remove("wb-el-hover", "wb-el-active", "wb-el-editing");
      });
      if (window.parent) {
        window.parent.postMessage({
          type: "fk_wb_live_html_snapshot",
          html: "<!DOCTYPE html>\n" + clone.outerHTML
        }, "*");
      }
    }
  });

  // Bereitschaft + exakte Anzeigebereich-Maße an Parent melden
  if (window.parent) {
    window.parent.postMessage({
      type: "fk_wb_live_ready",
      metrics: measureBannerMetrics()
    }, "*");
  }
})();
