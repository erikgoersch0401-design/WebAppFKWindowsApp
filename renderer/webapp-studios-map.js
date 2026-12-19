/* ==========================================================================
 * FitnessKind Unified Map (Community Map & Home Studios Map – 1:1 Android)
 * Eine einzige Karten-Anwendung für:
 *   - Home -> Studios (mode = "studios"): ausgewählte Studios markiert &
 *     anklickbar, vertikaler Check-in-Button (vorhandene Check-in-Logik),
 *     untere Community-Taskleiste, darüber horizontal verschiebbare
 *     Studio-Items (Tippen zentriert Marker, Marker-Klick scrollt zum Item).
 *   - Community -> Map (mode = "community"): gleiche Map-Engine mit
 *     Community-Nutzern, Freunde-Leiste unten, Studios-Toggle, Routenplaner,
 *     Kompass, Eigene Position, Check-in & BitME 3D.
 * ========================================================================== */
(function (global) {
  "use strict";

  // Keine hart einprogrammierten Alt-Studios: Standorte kommen ausschließlich live aus Firestore ("studios")

  const SVG = {
    back: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>`,
    menu: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z"/></svg>`,
    loc: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 8a4 4 0 100 8 4 4 0 000-8zm8.94 3A8.994 8.994 0 0013 3.06V1h-2v2.06A8.994 8.994 0 003.06 11H1v2h2.06A8.994 8.994 0 0011 20.94V23h2v-2.06A8.994 8.994 0 0020.94 13H23v-2h-2.06zM12 19a7 7 0 110-14 7 7 0 010 14z"/></svg>`,
    compass: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1010 10A10 10 0 0012 2zm2.19 12.19L6 18l3.81-8.19L18 6l-3.81 8.19zM12 10.9a1.1 1.1 0 101.1 1.1 1.1 1.1 0 00-1.1-1.1z"/></svg>`,
    building: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>`,
    route: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.71 11.29l-9-9a1 1 0 00-1.42 0l-9 9a1 1 0 000 1.42l9 9a1 1 0 001.42 0l9-9a1 1 0 000-1.42zM14 14.5V12h-4v3H8v-4a1 1 0 011-1h5V7.5l3.5 3.5-3.5 3.5z"/></svg>`,
    checkin: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>`,
    bitme: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 12a4 4 0 100-8 4 4 0 000 8zm0 2c-3 0-8 1.5-8 4v2h16v-2c0-2.5-5-4-8-4z"/></svg>`,
    star: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.27 5.82 22 7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>`,
    plus: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>`,
    minus: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 13H5v-2h14v2z"/></svg>`
  };

  let bridge = null;
  let hostEl = null;
  let mode = "studios"; // "studios" | "community"
  let isStudiosVisible = true;
  let isRoutePlannerActive = false;
  let selectedRouteStudio = null;
  let focusedStudioKey = "";
  let mapCenter = { lat: 50.9375, lng: 6.9603 };
  let mapZoom = 8.5;
  let studiosMeta = { source: "Cloud (studios)", syncedAt: Date.now(), error: "" };
  let checkInTimer = null;
  let qrRotateTimer = null;
  let dragState = null;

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

  function getAllStudios() {
    const raw = (bridge && typeof bridge.getStudiosData === "function" ? bridge.getStudiosData() : []) || [];
    const user = bridge && typeof bridge.getCurrentUser === "function" ? bridge.getCurrentUser() : null;
    const favKey = normalizeKey((user && user.favStudio) || "");
    const savedRaw = Array.isArray(user && user.studios) ? user.studios : [];
    const savedKeys = new Set(savedRaw.map(normalizeKey).filter(Boolean));
    if (favKey && savedKeys.size > 0) savedKeys.add(favKey);

    return raw.filter(s => s && s.name).map(s => {
      const key = normalizeKey(s.name);
      const lat = Number(s.lat || s.latitude || 0) || 0;
      const lng = Number(s.lng || s.longitude || 0) || 0;
      const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001);
      return {
        key,
        name: s.name,
        displayName: s.name,
        address: s.address || "",
        phone: s.phone || "",
        occupancy: s.occupancy || "gut besucht",
        openingHours: s.openingHours || "",
        bannerImageUrl: s.bannerImageUrl || "",
        googleMapsUrl: s.googleMapsUrl || "",
        reviewUrl: s.reviewUrl || s.googleMapsUrl || ("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(s.address || s.name)),
        lat,
        lng,
        hasCoords,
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

  // Web Mercator projection helpers (256px tile world)
  function lngToWorldX(lng, zoom) {
    return ((lng + 180) / 360) * 256 * Math.pow(2, zoom);
  }
  function latToWorldY(lat, zoom) {
    const rad = (lat * Math.PI) / 180;
    const n = Math.log(Math.tan(Math.PI / 4 + rad / 2));
    return ((1 - n / Math.PI) / 2) * 256 * Math.pow(2, zoom);
  }
  function worldToLatLng(wx, wy, zoom) {
    const scale = 256 * Math.pow(2, zoom);
    const lng = (wx / scale) * 360 - 180;
    const n = Math.PI - (2 * Math.PI * wy) / scale;
    const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    return { lat: Math.max(-85, Math.min(85, lat)), lng: Math.max(-180, Math.min(180, lng)) };
  }

  function occColorInfo(occ) {
    const lower = String(occ || "").toLowerCase();
    if (lower.includes("wenig") || lower.includes("gering") || lower.includes("leer")) {
      return { color: "#22c55e", pct: 25 };
    }
    if (lower.includes("stark") || lower.includes("hoch")) {
      return { color: "#f97316", pct: 80 };
    }
    if (lower.includes("voll") || lower.includes("ausgelastet")) {
      return { color: "#ef4444", pct: 100 };
    }
    return { color: "#eab308", pct: 50 };
  }

  function centerOn(lat, lng, zoom) {
    mapCenter = { lat: Number(lat), lng: Number(lng) };
    if (typeof zoom === "number" && Number.isFinite(zoom)) {
      mapZoom = Math.max(6, Math.min(16, zoom));
    }
    renderMapCanvas();
  }

  function focusStudioFromStrip(key, scrollStrip) {
    const selected = getSelectedStudiosSorted();
    const target = selected.find(s => s.key === key) || getAllStudios().find(s => s.key === key);
    if (!target) return null;
    focusedStudioKey = target.key;
    if (!isStudiosVisible) {
      isStudiosVisible = true;
    }
    if (target.hasCoords) {
      centerOn(target.lat, target.lng, Math.max(mapZoom, 13.5));
    }
    if (isRoutePlannerActive) {
      selectedRouteStudio = target;
    }
    renderOverlaysAndBars();
    if (scrollStrip) {
      scrollHorizontalStripToKey(target.key);
    }
    return target;
  }

  function scrollHorizontalStripToKey(key) {
    if (!hostEl) return;
    const strip = hostEl.querySelector("#fkMapStudiosStrip");
    if (!strip) return;
    const card = strip.querySelector(`[data-studio-key="${CSS && CSS.escape ? CSS.escape(key) : key}"]`);
    if (card && typeof card.scrollIntoView === "function") {
      try {
        card.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      } catch (_) {}
    }
  }

  function onMarkerClicked(key) {
    const selected = getSelectedStudiosSorted();
    const target = selected.find(s => s.key === key) || getAllStudios().find(s => s.key === key);
    if (!target) return null;
    focusedStudioKey = target.key;
    if (isRoutePlannerActive) {
      selectedRouteStudio = target;
    }
    renderOverlaysAndBars();
    scrollHorizontalStripToKey(target.key);
    return target;
  }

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
    const existing = document.getElementById("fkMapCheckInModal");
    if (existing) existing.remove();
    if (qrRotateTimer) { clearInterval(qrRotateTimer); qrRotateTimer = null; }

    const active = getActiveCheckIn();
    const selected = getSelectedStudiosSorted();
    const target = selected.find(s => s.key === focusedStudioKey) || selected.find(s => s.isFavorite) || selected[0];
    const targetName = (active && active.studio) || (target && target.name) || "Kein Studio hinterlegt";
    const timeLbl = formatBerlinTime(Date.now());
    const user = (bridge && typeof bridge.getCurrentUser === "function" && bridge.getCurrentUser()) || {};
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim()
      || user.view_username || user.save_username || "Mitglied";
    const rawInternal = String(user.internalPhotoUrl || "").trim();
    const rawProfile = String(user.profilePicUrl || "").trim();
    const studioPhoto = (rawInternal && rawInternal !== "default")
      ? rawInternal
      : ((rawProfile && rawProfile !== "default") ? rawProfile : "");
    const hasStudioPhoto = !!(rawInternal && rawInternal !== "default");
    const chipUid = String(user.chipUid || "").trim();
    const chipTypeLabel = String(user.chipType || "card") === "wristband" ? "Armband" : "Karte";
    const chipStatus = chipUid ? (String(user.chipStatus || "active") === "blocked" ? "blocked" : "active") : "none";
    const maskedChip = chipUid
      ? (window.FKCloud && typeof window.FKCloud.maskChipUid === "function"
          ? window.FKCloud.maskChipUid(chipUid)
          : "••••" + chipUid.slice(-4))
      : "";
    const chipStatusText = chipStatus === "active"
      ? `Aktiv (${chipTypeLabel} · ${maskedChip})`
      : (chipStatus === "blocked" ? `Gesperrt (${chipTypeLabel} · ${maskedChip})` : "Nicht hinterlegt (Admin in Stammdaten)");
    const chipColor = chipStatus === "active" ? "#15803d" : (chipStatus === "blocked" ? "#b91c1c" : "#6b7280");
    const isBlocked = !!user.isBlocked;

    const modal = document.createElement("div");
    modal.id = "fkMapCheckInModal";
    modal.className = "fk-map-modal-backdrop";
    modal.innerHTML = `
      <div class="fk-map-fixed-modal" role="dialog" aria-modal="true" aria-label="Studio Check-in">
        <div class="fk-map-modal-head">
          <h3>Studio Check-in</h3>
          <button type="button" class="fk-map-modal-x" id="fkMapCiClose" aria-label="Schließen">×</button>
        </div>
        <div class="fk-map-modal-body">
          <div style="display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:10px;border:1px solid #e5e7eb;background:#f9fafb;margin-bottom:10px;">
            ${studioPhoto
              ? `<img src="${esc(studioPhoto)}" alt="Studiofoto" style="width:54px;height:54px;border-radius:50%;object-fit:cover;flex:0 0 auto;border:2px solid #dc2626;">`
              : `<span style="display:inline-flex;width:54px;height:54px;border-radius:50%;align-items:center;justify-content:center;background:#e5e7eb;color:#111827;font-weight:800;font-size:16px;flex:0 0 auto;">${esc(fullName.slice(0, 2).toUpperCase())}</span>`}
            <div style="min-width:0;flex:1;text-align:left;">
              <div style="font-weight:800;font-size:14px;color:#111827;">${esc(fullName)}</div>
              <div style="font-size:11.5px;color:#6b7280;">${hasStudioPhoto ? "Studiofoto aktiv (Check-in-Prüfung)" : "Profilfoto (kein internes Studiofoto hinterlegt)"}</div>
              <div style="font-size:12px;font-weight:700;color:${chipColor};margin-top:2px;">Backup-Chip: ${esc(chipStatusText)}</div>
            </div>
          </div>
          <div class="fk-map-ci-status-box">
            <strong>${isBlocked ? "Zugang gesperrt (Konto blockiert)" : (active ? "Eingecheckt in: " + esc(active.studio) : "Bereit zum Einchecken: " + esc(targetName))}</strong>
            <span id="fkMapCiSourceMeta">Quelle: ${bridge && bridge.isCloudConnected && bridge.isCloudConnected() ? "Cloud (users / access_checkin_events)" : "Lokal"} · Stand: ${esc(timeLbl)} Uhr</span>
          </div>
          ${isBlocked ? `
            <div style="padding:12px;border-radius:10px;border:1px solid #fecaca;background:#fef2f2;color:#991b1b;font-size:13px;font-weight:600;margin:10px 0;">
              Dein Konto ist aktuell gesperrt. Bitte wende dich an den Studio-Empfang.
            </div>
          ` : `
            <div class="fk-map-qr-wrap">
              <img id="fkMapQrImg" alt="Check-in QR-Code" width="180" height="180">
              <div class="fk-map-qr-sub" id="fkMapQrSub">Drehkreuz-Code wird alle 2,5 Sek. mit der Nutzer-Datenbank synchronisiert</div>
            </div>
          `}
          <div class="fk-map-ci-note">QR-Code und hinterlegter Backup-Chip führen zum selben Check-in inklusive Studiofoto und Live-Historie.</div>
        </div>
        <div class="fk-map-modal-foot">
          <button type="button" class="fk-map-btn-sec" id="fkMapCiCancel">Schließen</button>
          <button type="button" class="fk-map-btn-red" id="fkMapCiToggleBtn" ${isBlocked ? "disabled" : ""}>${active ? "Jetzt auschecken" : "In " + esc(targetName) + " einchecken"}</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    const updateQr = () => {
      if (isBlocked) return;
      const token = generateQrToken();
      const img = modal.querySelector("#fkMapQrImg");
      const sub = modal.querySelector("#fkMapQrSub");
      if (img) {
        img.src = "https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=" + encodeURIComponent(token);
      }
      if (bridge && bridge.isCloudConnected && bridge.isCloudConnected() && window.FKCloud && typeof window.FKCloud.updateUserCheckInQrCode === "function" && user.uid && !user.isGuest) {
        window.FKCloud.updateUserCheckInQrCode(user.uid, token).then(ok => {
          if (!modal.isConnected || !sub) return;
          const nowLbl = formatBerlinTime(Date.now());
          if (ok) {
            sub.textContent = "Quelle: Cloud (users) · QR synchronisiert: " + nowLbl + " Uhr";
            sub.style.color = "#15803d";
          } else {
            sub.textContent = "QR-Sync-Fehler (Cloud users) · Stand: " + nowLbl + " Uhr";
            sub.style.color = "#b91c1c";
          }
        }).catch(err => {
          if (!modal.isConnected || !sub) return;
          sub.textContent = "QR-Sync-Fehler: " + ((err && err.message) || err);
          sub.style.color = "#b91c1c";
        });
      }
    };
    if (!isBlocked) {
      updateQr();
      qrRotateTimer = setInterval(updateQr, 2500);
    }

    const closeModal = () => {
      if (qrRotateTimer) { clearInterval(qrRotateTimer); qrRotateTimer = null; }
      modal.remove();
    };
    modal.addEventListener("click", e => { if (e.target === modal) closeModal(); });
    modal.querySelector("#fkMapCiClose").onclick = closeModal;
    modal.querySelector("#fkMapCiCancel").onclick = closeModal;
    modal.querySelector("#fkMapCiToggleBtn").onclick = async e => {
      if (isBlocked) return;
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        if (bridge && typeof bridge.toggleCheckIn === "function") {
          await bridge.toggleCheckIn(targetName);
        }
        renderOverlaysAndBars();
        closeModal();
      } catch (err) {
        btn.disabled = false;
        if (bridge && bridge.toast) bridge.toast("Check-in fehlgeschlagen: " + ((err && err.message) || err));
      }
    };
  }

  function openManageStudiosModal() {
    const existing = document.getElementById("fkMapManageStudiosModal");
    if (existing) existing.remove();
    const all = getAllStudios();
    const modal = document.createElement("div");
    modal.id = "fkMapManageStudiosModal";
    modal.className = "fk-map-modal-backdrop";
    modal.innerHTML = `
      <div class="fk-map-fixed-modal" role="dialog" aria-modal="true" aria-label="Studios auswählen">
        <div class="fk-map-modal-head">
          <h3>Studios auswählen (${all.filter(s => s.isSelected).length} / ${all.length})</h3>
          <button type="button" class="fk-map-modal-x" id="fkMapMsClose" aria-label="Schließen">×</button>
        </div>
        <div class="fk-map-modal-body">
          <div class="fk-map-ms-hint">Ausgewählte Studios werden auf der Karte markiert und in der horizontalen Leiste über der Taskleiste angezeigt.</div>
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

    const closeModal = () => modal.remove();
    modal.addEventListener("click", e => { if (e.target === modal) closeModal(); });
    modal.querySelector("#fkMapMsClose").onclick = closeModal;
    modal.querySelector("#fkMapMsCancel").onclick = closeModal;
    modal.querySelector("#fkMapMsSave").onclick = async () => {
      if (!all.length) {
        closeModal();
        return;
      }
      const picked = Array.from(modal.querySelectorAll("[data-ms-name]:checked")).map(el => el.getAttribute("data-ms-name"));
      if (!picked.length) {
        if (bridge && bridge.toast) bridge.toast("Bitte mindestens ein Studio ausgewählt lassen.");
        return;
      }
      if (bridge && typeof bridge.saveSelectedStudios === "function") {
        await bridge.saveSelectedStudios(picked);
      }
      studiosMeta.syncedAt = Date.now();
      closeModal();
      renderAll();
    };
  }

  function renderMapCanvas() {
    if (!hostEl) return;
    const viewport = hostEl.querySelector("#fkMapViewport");
    const tileLayer = hostEl.querySelector("#fkMapTiles");
    const markerLayer = hostEl.querySelector("#fkMapMarkers");
    if (!viewport || !tileLayer || !markerLayer) return;

    const w = viewport.clientWidth || 420;
    const h = viewport.clientHeight || 520;
    const zInt = Math.max(6, Math.min(16, Math.round(mapZoom)));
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

    const tilesHtml = [];
    for (let tx = minTx; tx <= maxTx; tx++) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        if (ty < 0 || ty >= maxIndex) continue;
        const wrapTx = ((tx % maxIndex) + maxIndex) % maxIndex;
        const left = Math.round(tx * tilePx - leftWorld);
        const top = Math.round(ty * tilePx - topWorld);
        const sz = Math.ceil(tilePx) + 1;
        tilesHtml.push(
          `<img class="fk-map-tile" src="https://tile.openstreetmap.org/${zInt}/${wrapTx}/${ty}.png" alt="" draggable="false" style="left:${left}px;top:${top}px;width:${sz}px;height:${sz}px;">`
        );
      }
    }
    tileLayer.innerHTML = tilesHtml.join("");

    // Render studio markers + community friend markers
    const markersHtml = [];
    const allStudios = getAllStudios();
    allStudios.forEach(s => {
      if (!s.hasCoords) return;
      if (!isStudiosVisible && !s.isFavorite) return;
      const mx = Math.round(lngToWorldX(s.lng, mapZoom) - leftWorld);
      const my = Math.round(latToWorldY(s.lat, mapZoom) - topWorld);
      const isFocused = s.key === focusedStudioKey;
      const cls = [
        "fk-map-pin",
        s.isFavorite ? "is-fav" : (s.isSelected ? "is-sel" : "is-cat"),
        isFocused ? "is-focused" : ""
      ].filter(Boolean).join(" ");
      markersHtml.push(`
        <button type="button" class="${cls}" data-pin-studio="${esc(s.key)}" style="left:${mx}px;top:${my}px;" title="${esc(s.displayName)} · ${esc(s.occupancy)}" aria-label="${esc(s.displayName)}">
          <span class="fk-map-pin-dot"></span>
          <span class="fk-map-pin-lbl">${esc(s.name)}</span>
        </button>`);
    });

    if (mode === "community" && bridge && typeof bridge.getFriends === "function") {
      const friends = bridge.getFriends() || [];
      friends.forEach(fr => {
        if (!fr || fr.latitude == null || fr.longitude == null) return;
        const mx = Math.round(lngToWorldX(Number(fr.longitude), mapZoom) - leftWorld);
        const my = Math.round(latToWorldY(Number(fr.latitude), mapZoom) - topWorld);
        const nm = fr.view_username || fr.save_username || "Freund";
        markersHtml.push(`
          <button type="button" class="fk-map-friend-pin" data-pin-friend="${esc(fr.uid || nm)}" style="left:${mx}px;top:${my}px;" title="${esc(nm)}">
            <span>${esc(nm.slice(0, 2).toUpperCase())}</span>
          </button>`);
      });
    }

    markerLayer.innerHTML = markersHtml.join("");
    markerLayer.querySelectorAll("[data-pin-studio]").forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        onMarkerClicked(btn.getAttribute("data-pin-studio"));
      };
    });
  }

  function renderOverlaysAndBars() {
    if (!hostEl) return;
    const selected = getSelectedStudiosSorted();
    const activeCi = getActiveCheckIn();
    const timeLbl = formatBerlinTime(studiosMeta.syncedAt);
    const sourceLbl = studiosMeta.source || "Cloud (studios)";

    // Meta & Error
    const metaEl = hostEl.querySelector("#fkMapMetaPill");
    if (metaEl) {
      metaEl.textContent = mode === "studios"
        ? `Studios: ${selected.length} ausgewählt · Quelle: ${sourceLbl} · Stand: ${timeLbl} Uhr`
        : `Community Map · Studios: ${selected.length} · Quelle: ${sourceLbl} · Stand: ${timeLbl} Uhr`;
    }
    const errEl = hostEl.querySelector("#fkMapErrBar");
    if (errEl) {
      if (studiosMeta.error) {
        errEl.style.display = "block";
        errEl.textContent = `Listener-Fehler (${sourceLbl}): ${studiosMeta.error} · Stand: ${timeLbl} Uhr`;
      } else {
        errEl.style.display = "none";
        errEl.textContent = "";
      }
    }

    // Vertical buttons state
    const bBuild = hostEl.querySelector("#fkMapBtnBuilding");
    if (bBuild) {
      bBuild.classList.toggle("is-green", isStudiosVisible);
      bBuild.classList.toggle("is-red", !isStudiosVisible);
    }
    const bCi = hostEl.querySelector("#fkMapBtnCheckIn");
    if (bCi) {
      bCi.classList.toggle("is-green", !!activeCi);
      bCi.classList.toggle("is-red", !activeCi);
      bCi.title = activeCi ? `Auschecken (${activeCi.studio})` : "Einchecken";
      bCi.setAttribute("aria-label", activeCi ? `Auschecken (${activeCi.studio})` : "Einchecken");
    }

    // Route Planner Banner
    const routeBar = hostEl.querySelector("#fkMapRouteBar");
    if (routeBar) {
      if (isRoutePlannerActive) {
        routeBar.style.display = "flex";
        const rTxt = routeBar.querySelector("#fkMapRouteText");
        const rBtns = routeBar.querySelector("#fkMapRouteBtns");
        if (selectedRouteStudio) {
          if (rTxt) rTxt.textContent = `Zu (${selectedRouteStudio.displayName}) navigieren?`;
          if (rBtns) rBtns.style.display = "flex";
        } else {
          if (rTxt) rTxt.textContent = "Bitte wähle ein Studio auf der Karte oder in der Leiste aus";
          if (rBtns) rBtns.style.display = "none";
        }
      } else {
        routeBar.style.display = "none";
      }
    }

    // Horizontal Studio Strip above Taskbar (Home Studios Modus)
    const stripWrap = hostEl.querySelector("#fkMapStudiosStripWrap");
    const stripHeader = hostEl.querySelector("#fkMapStripHeader");
    const stripList = hostEl.querySelector("#fkMapStudiosStrip");
    if (stripWrap && stripList) {
      stripWrap.style.display = mode === "studios" ? "flex" : "none";
      if (stripHeader) {
        stripHeader.textContent = `Ausgewählte Studios (${selected.length}) · Quelle: ${sourceLbl} · Stand: ${timeLbl} Uhr`;
      }
      stripList.innerHTML = selected.length ? selected.map(s => {
        const isFocused = s.key === focusedStudioKey;
        const occ = occColorInfo(s.occupancy);
        return `
          <div class="fk-map-studio-card${isFocused ? " is-focused" : ""}" data-studio-key="${esc(s.key)}" role="button" tabindex="0">
            <div class="fk-map-sc-top">
              <strong>${esc(s.displayName)}</strong>
              ${s.isFavorite ? `<span class="fk-map-fav-pill">Favorit</span>` : ""}
              <button type="button" class="fk-map-fav-btn${s.isFavorite ? " on" : ""}" data-fav-studio="${esc(s.name)}" title="Als Favorit setzen" aria-label="Als Favorit setzen">${SVG.star}</button>
            </div>
            <div class="fk-map-sc-addr">${esc(s.address)}</div>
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
          if (bridge && typeof bridge.setFavoriteStudio === "function") {
            await bridge.setFavoriteStudio(name);
          }
          studiosMeta.syncedAt = Date.now();
          renderAll();
        };
      });
    }

    // Bottom Taskbar (identical structure to Community Map)
    const friendsBar = hostEl.querySelector("#fkMapFriendsBar");
    const studiosTaskbar = hostEl.querySelector("#fkMapStudiosTaskbar");
    if (friendsBar && studiosTaskbar) {
      if (mode === "community") {
        friendsBar.style.display = "flex";
        studiosTaskbar.style.display = "none";
        const friends = (bridge && typeof bridge.getFriends === "function" ? bridge.getFriends() : []) || [];
        friendsBar.innerHTML = friends.length
          ? friends.map(fr => {
              const nm = fr.view_username || fr.save_username || "Freund";
              return `<button type="button" class="fk-map-friend-av" data-fr-uid="${esc(fr.uid || nm)}" title="${esc(nm)}">${esc(nm.slice(0, 2).toUpperCase())}</button>`;
            }).join("")
          : `<span class="fk-map-tb-empty">Keine Freunde mit Standort aktiv</span>`;
        friendsBar.querySelectorAll("[data-fr-uid]").forEach(btn => {
          btn.onclick = () => {
            const uid = btn.getAttribute("data-fr-uid");
            const fr = friends.find(x => (x.uid || x.view_username) === uid);
            if (fr && fr.latitude != null && fr.longitude != null) {
              centerOn(Number(fr.latitude), Number(fr.longitude), 15);
            } else if (bridge && bridge.toast) {
              bridge.toast("Kein Live-Standort für diesen Freund hinterlegt.");
            }
          };
        });
      } else {
        friendsBar.style.display = "none";
        studiosTaskbar.style.display = "flex";
        const focusedObj = selected.find(s => s.key === focusedStudioKey) || selected[0];
        const ciTitle = activeCi
          ? `Eingecheckt: ${activeCi.studio}`
          : `Nicht eingecheckt (${focusedObj ? focusedObj.name : "Studio"})`;
        studiosTaskbar.innerHTML = `
          <div class="fk-map-tb-meta">
            <strong>${esc(ciTitle)}</strong>
            <span>Ausgewählte Studios: ${selected.length} · Quelle: ${esc(sourceLbl)} · Stand: ${esc(timeLbl)} Uhr</span>
          </div>
          <button type="button" class="fk-map-tb-manage" id="fkMapTbManageBtn">Studios wählen</button>`;
        studiosTaskbar.querySelector("#fkMapTbManageBtn").onclick = openManageStudiosModal;
      }
    }

    renderMapCanvas();
  }

  function renderAll() {
    if (!hostEl) return;
    if (!hostEl.querySelector(".fk-map-shell")) {
      hostEl.innerHTML = `
        <div class="fk-map-shell">
          <div class="fk-map-viewport" id="fkMapViewport">
            <div class="fk-map-tiles" id="fkMapTiles"></div>
            <div class="fk-map-markers" id="fkMapMarkers"></div>
          </div>

          <button type="button" class="fk-map-circle fk-map-back" id="fkMapBackBtn" aria-label="Zurück" title="Zurück">${SVG.back}</button>

          <div class="fk-map-top-status">
            <div class="fk-map-meta-pill" id="fkMapMetaPill">Studios werden geladen…</div>
            <div class="fk-map-err-bar" id="fkMapErrBar" style="display:none;" role="alert"></div>
          </div>

          <div class="fk-map-zoom-stack">
            <button type="button" class="fk-map-zoom-btn" id="fkMapZoomIn" aria-label="Hineinzoomen">${SVG.plus}</button>
            <button type="button" class="fk-map-zoom-btn" id="fkMapZoomOut" aria-label="Herauszoomen">${SVG.minus}</button>
          </div>

          <!-- Rechte vertikale Button-Leiste (1:1 Community Map + eigener Check-in-Button) -->
          <div class="fk-map-right-bar" id="fkMapRightBar">
            <button type="button" class="fk-map-circle" id="fkMapBtnLoc" title="Eigene Position" aria-label="Eigene Position">${SVG.loc}</button>
            <button type="button" class="fk-map-circle" id="fkMapBtnCompass" title="Kompass / Ausrichtung zurücksetzen" aria-label="Kompass">${SVG.compass}</button>
            <button type="button" class="fk-map-circle is-green" id="fkMapBtnBuilding" title="Studios ein-/ausblenden" aria-label="Studios anzeigen">${SVG.building}</button>
            <button type="button" class="fk-map-circle" id="fkMapBtnRoute" title="Routenplaner" aria-label="Routenplaner">${SVG.route}</button>
            <button type="button" class="fk-map-circle is-red" id="fkMapBtnCheckIn" title="Einchecken" aria-label="Einchecken">${SVG.checkin}</button>
            <button type="button" class="fk-map-circle" id="fkMapBtnBitMe" title="3D Avatar (BitME)" aria-label="3D Avatar">${SVG.bitme}</button>
          </div>

          <!-- Routenplaner-Hinweis -->
          <div class="fk-map-route-bar" id="fkMapRouteBar" style="display:none;">
            <span id="fkMapRouteText">Bitte wähle ein Studio aus</span>
            <div class="fk-map-route-btns" id="fkMapRouteBtns" style="display:none;">
              <button type="button" class="fk-map-route-yes" id="fkMapRouteYes">Ja</button>
              <button type="button" class="fk-map-route-no" id="fkMapRouteNo">Nein</button>
            </div>
          </div>

          <!-- Horizontal verschiebbare Leiste der ausgewählten Studios direkt über der unteren Taskleiste -->
          <div class="fk-map-studios-strip-wrap" id="fkMapStudiosStripWrap">
            <div class="fk-map-strip-head">
              <span id="fkMapStripHeader">Ausgewählte Studios</span>
              <button type="button" class="fk-map-strip-manage" id="fkMapStripManageBtn">Studios wählen</button>
            </div>
            <div class="fk-map-studios-strip" id="fkMapStudiosStrip"></div>
          </div>

          <!-- Rote Trennlinie -->
          <div class="fk-map-divider"></div>

          <!-- Untere Taskleiste (65px schwarz wie Community Map) -->
          <div class="fk-map-bottom-bar">
            <button type="button" class="fk-map-menu-btn" id="fkMapBtnMenu" aria-label="Hauptmenü" title="Hauptmenü">${SVG.menu}</button>
            <div class="fk-map-friends-bar" id="fkMapFriendsBar" style="display:none;"></div>
            <div class="fk-map-studios-taskbar" id="fkMapStudiosTaskbar"></div>
          </div>
        </div>`;

      // Bind static controls once
      hostEl.querySelector("#fkMapBackBtn").onclick = () => { if (bridge && bridge.onClose) bridge.onClose(); };
      hostEl.querySelector("#fkMapBtnMenu").onclick = () => { if (bridge && bridge.onOpenMenu) bridge.onOpenMenu(); };
      hostEl.querySelector("#fkMapStripManageBtn").onclick = openManageStudiosModal;
      hostEl.querySelector("#fkMapZoomIn").onclick = () => centerOn(mapCenter.lat, mapCenter.lng, mapZoom + 1);
      hostEl.querySelector("#fkMapZoomOut").onclick = () => centerOn(mapCenter.lat, mapCenter.lng, mapZoom - 1);

      hostEl.querySelector("#fkMapBtnLoc").onclick = () => {
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            pos => centerOn(pos.coords.latitude, pos.coords.longitude, 14),
            () => {
              const fav = getSelectedStudiosSorted().find(s => s.hasCoords);
              if (fav) centerOn(fav.lat, fav.lng, 14);
            },
            { timeout: 5000 }
          );
        } else {
          const fav = getSelectedStudiosSorted().find(s => s.hasCoords);
          if (fav) centerOn(fav.lat, fav.lng, 14);
        }
      };
      hostEl.querySelector("#fkMapBtnCompass").onclick = () => {
        const fav = getSelectedStudiosSorted().find(s => s.hasCoords);
        if (fav) centerOn(fav.lat, fav.lng, 12.5);
        else centerOn(50.9375, 6.9603, 8.5);
      };
      hostEl.querySelector("#fkMapBtnBuilding").onclick = () => {
        isStudiosVisible = !isStudiosVisible;
        renderOverlaysAndBars();
      };
      hostEl.querySelector("#fkMapBtnRoute").onclick = () => {
        isRoutePlannerActive = !isRoutePlannerActive;
        if (isRoutePlannerActive && !isStudiosVisible) isStudiosVisible = true;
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

      // Pan & Wheel Zoom on viewport
      const vp = hostEl.querySelector("#fkMapViewport");
      vp.addEventListener("pointerdown", e => {
        if (e.target.closest("button")) return;
        dragState = { x: e.clientX, y: e.clientY, startLat: mapCenter.lat, startLng: mapCenter.lng };
        try { vp.setPointerCapture(e.pointerId); } catch (_) {}
      });
      vp.addEventListener("pointermove", e => {
        if (!dragState) return;
        const dx = e.clientX - dragState.x;
        const dy = e.clientY - dragState.y;
        const startWx = lngToWorldX(dragState.startLng, mapZoom);
        const startWy = latToWorldY(dragState.startLat, mapZoom);
        const next = worldToLatLng(startWx - dx, startWy - dy, mapZoom);
        mapCenter = next;
        renderMapCanvas();
      });
      const endDrag = () => { dragState = null; };
      vp.addEventListener("pointerup", endDrag);
      vp.addEventListener("pointercancel", endDrag);
      vp.addEventListener("wheel", e => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.6 : -0.6;
        centerOn(mapCenter.lat, mapCenter.lng, mapZoom + delta);
      }, { passive: false });
    }

    renderOverlaysAndBars();
  }

  function init(cfg) {
    bridge = cfg || {};
    hostEl = document.getElementById("fkUnifiedMapHost");
  }

  function open(nextMode) {
    mode = nextMode === "community" ? "community" : "studios";
    isStudiosVisible = mode === "studios" ? true : isStudiosVisible;
    isRoutePlannerActive = false;
    selectedRouteStudio = null;
    hostEl = document.getElementById("fkUnifiedMapHost");

    const selected = getSelectedStudiosSorted();
    if (selected.length) {
      const fav = selected.find(s => s.isFavorite) || selected[0];
      focusedStudioKey = fav.key;
      if (fav.hasCoords) {
        mapCenter = { lat: fav.lat, lng: fav.lng };
        mapZoom = mode === "studios" ? 10.5 : 10;
      }
    } else {
      focusedStudioKey = "";
    }
    renderAll();
    setTimeout(renderMapCanvas, 60);
  }

  function setStudiosMeta(meta) {
    if (!meta) return;
    studiosMeta = Object.assign({}, studiosMeta, meta);
    if (hostEl && hostEl.closest(".pg.on")) {
      renderOverlaysAndBars();
    }
  }

  function refresh() {
    if (hostEl && hostEl.closest(".pg.on")) {
      renderOverlaysAndBars();
    }
  }

  global.FKUnifiedMap = {
    init,
    open,
    refresh,
    setStudiosMeta,
    focusStudioFromStrip,
    onMarkerClicked,
    openCheckInModal,
    openManageStudiosModal,
    getSelectedStudiosSorted,
    getState() {
      return {
        mode,
        isStudiosVisible,
        focusedStudioKey,
        mapCenter: Object.assign({}, mapCenter),
        mapZoom,
        studiosMeta: Object.assign({}, studiosMeta)
      };
    }
  };
})(window);
