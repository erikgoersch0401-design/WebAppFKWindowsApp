/* FitnessKind Experience & Profile Module (1:1 Android-Parität zu CommunityFragment, ExperienceProfileHelper & ExperiencePostComposeActivity) */
(function (global) {
  "use strict";

  const ORBIT_INIT_DELAY_MS = 3000;
  const ORBIT_ENTER_MS = 650;
  const ORBIT_HOLD_MS = 5000;
  const ORBIT_EXIT_MS = 650;
  const ORBIT_REPEAT_MS = 15000;
  const PAGE_SIZE_MOSAIC = 15;

  const LIVE_FILTERS = [
    { id: "orig", label: "Original", css: "none" },
    { id: "contrast", label: "Kontrast", css: "contrast(1.28) saturate(1.12)" },
    { id: "warm", label: "Warm", css: "sepia(0.28) saturate(1.25) brightness(1.04)" },
    { id: "cool", label: "Kühl", css: "hue-rotate(190deg) saturate(0.88) contrast(1.08)" },
    { id: "bw", label: "S/W", css: "grayscale(1) contrast(1.2)" },
    { id: "glow", label: "Studio Glow", css: "brightness(1.12) saturate(1.3) contrast(1.06)" }
  ];

  const SVG = {
    eyeOpen: "<svg viewBox='0 0 24 24' width='15' height='15' fill='none' stroke='currentColor' stroke-width='2.1' stroke-linecap='round' stroke-linejoin='round'><path d='M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z'/><circle cx='12' cy='12' r='3'/></svg>",
    eyeClosed: "<svg viewBox='0 0 24 24' width='15' height='15' fill='none' stroke='currentColor' stroke-width='2.1' stroke-linecap='round' stroke-linejoin='round'><path d='M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a21.77 21.77 0 0 1 5.06-5.94'/><path d='M9.9 4.24A10.94 10.94 0 0 1 12 5c7 0 11 7 11 7a21.8 21.8 0 0 1-3.17 4.35'/><path d='M14.12 14.12a3 3 0 1 1-4.24-4.24'/><line x1='1' y1='1' x2='23' y2='23'/></svg>",
    feed: "<svg viewBox='0 0 24 24' width='20' height='20' fill='currentColor'><path d='M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8 12.5v-9l6 4.5-6 4.5z'/></svg>",
    moments: "<svg viewBox='0 0 24 24' width='20' height='20' fill='currentColor'><path d='M3 3h8v8H3V3zm10 0h8v8h-8V3zM3 13h8v8H3v-8zm10 0h8v8h-8v-8z'/></svg>",
    pin: "<svg viewBox='0 0 24 24' width='20' height='20' fill='currentColor'><path d='M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z'/></svg>",
    comment: "<svg viewBox='0 0 24 24' width='20' height='20' fill='currentColor'><path d='M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z'/></svg>",
    heart: "<svg viewBox='0 0 24 24' width='20' height='20' fill='currentColor'><path d='M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z'/></svg>",
    share: "<svg viewBox='0 0 24 24' width='20' height='20' fill='currentColor'><path d='M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z'/></svg>",
    dots: "<svg viewBox='0 0 24 24' width='20' height='20' fill='currentColor'><circle cx='12' cy='5' r='2'/><circle cx='12' cy='12' r='2'/><circle cx='12' cy='19' r='2'/></svg>",
    sparkle: "<svg viewBox='0 0 24 24' width='20' height='20' fill='currentColor'><path d='M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z'/></svg>",
    triangle: "<svg viewBox='0 0 24 24' width='12' height='12' fill='currentColor'><path d='M8 5v14l11-7z'/></svg>",
    bell: "<svg viewBox='0 0 24 24' width='22' height='22' fill='currentColor'><path d='M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6v-5c0-3.1-1.6-5.6-4.5-6.3V4a1.5 1.5 0 0 0-3 0v.7C7.6 5.4 6 7.9 6 11v5l-2 2v1h16v-1z'/></svg>",
    instagram: "<svg viewBox='0 0 24 24' width='16' height='16' fill='none' stroke='currentColor' stroke-width='2'><rect x='2' y='2' width='20' height='20' rx='5'/><circle cx='12' cy='12' r='4'/><circle cx='17.5' cy='6.5' r='1' fill='currentColor'/></svg>",
    tiktok: "<svg viewBox='0 0 24 24' width='16' height='16' fill='currentColor'><path d='M16.5 3a4.5 4.5 0 0 0 4 3.9V10a7.2 7.2 0 0 1-4-1.2V15a5.5 5.5 0 1 1-5-5.48v3.1a2.4 2.4 0 1 0 2 2.38V3h3z'/></svg>",
    x: "<svg viewBox='0 0 24 24' width='16' height='16' fill='currentColor'><path d='M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z'/></svg>"
  };

  let bridge = null;
  let activeTab = "moments";
  let leftBarCollapsed = false;
  let feedIndex = 0;
  let momentsPages = 1;
  let momentsOverlaysVisible = false;
  let momentsIdleTimer = null;
  let posts = [];
  let activeStories = [];
  let allStories = [];
  let myFollowStats = { followersCount: 0, followingCount: 0, followingUids: [] };
  let myHighlights = [];
  let myHighlightsOpen = false;
  let myFirstPostBell = false;
  let otherFollowStats = { followersCount: 0, followingCount: 0, followingUids: [] };
  let otherHighlights = [];
  let otherHighlightsOpen = false;
  let otherFirstPostBell = false;
  let activeOtherProfileUser = null;
  let myOrbitCtrl = null;
  let otherOrbitCtrl = null;
  let activeUnsubs = [];
  let otherUnsubs = [];

  function esc(v) {
    return bridge && bridge.escapeHtml ? bridge.escapeHtml(v) : String(v == null ? "" : v);
  }

  function toast(msg) {
    if (bridge && typeof bridge.showToast === "function") bridge.showToast(msg);
  }

  function formatDate(ts) {
    if (!ts) return "Gerade eben";
    try {
      return new Date(Number(ts)).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
    } catch (_) {
      return "";
    }
  }

  function formatDateTime(ts) {
    if (!ts) return "Gerade eben";
    try {
      return new Date(Number(ts)).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    } catch (_) {
      return "";
    }
  }

  function isVideoPost(p) {
    if (!p) return false;
    const mt = String(p.mediaType || "").toLowerCase();
    const u = String((p.mediaUrls && p.mediaUrls[0]) || "").toLowerCase();
    return mt === "video" || /\.(mp4|webm|mov)(\?|$)/i.test(u);
  }

  function buildAuthorPicMap() {
    const map = {};
    const me = bridge ? bridge.getCurrentUser() : null;
    if (me && me.uid) map[me.uid] = me.profilePicUrl || "default";
    const pool = [].concat((bridge && bridge.getFriends && bridge.getFriends()) || [], (bridge && bridge.getAllUsers && bridge.getAllUsers()) || []);
    pool.forEach(u => { if (u && u.uid && u.profilePicUrl) map[u.uid] = u.profilePicUrl; });
    allStories.forEach(s => { if (s.authorUid && s.authorPicUrl && !map[s.authorUid]) map[s.authorUid] = s.authorPicUrl; });
    return map;
  }

  function renderAvatar(url, sym) {
    if (bridge && typeof bridge.resolveAvatarHtml === "function") return bridge.resolveAvatarHtml(url, sym || "#i-user");
    return `<svg viewBox="0 0 24 24"><use href="${sym || "#i-user"}"/></svg>`;
  }

  function renderMediaHtml(post, opts) {
    const o = opts || {};
    const url = (post && post.mediaUrls && post.mediaUrls[0]) || "";
    const cssClass = esc(o.className || "exp-media-el");
    const vidAttrs = o.autoplay ? "autoplay loop playsinline muted" : "muted playsinline";
    const ctrlAttr = o.controls ? " controls" : "";
    if (!url) {
      return `<div class="exp-media-placeholder">${esc((post && post.caption) || "Cloud-Moment")}</div>`;
    }
    if (isVideoPost(post)) {
      return `<video class="${cssClass}" src="${esc(url)}" ${vidAttrs}${ctrlAttr} preload="metadata"></video>`;
    }
    return `<img class="${cssClass}" src="${esc(url)}" alt="${esc((post && post.authorName) || "Beitrag")}" loading="lazy">`;
  }

  function renderSocialIconsHtml(userObj) {
    if (!userObj) return "";
    const links = [];
    const ig = String(userObj.instagram || "").trim().replace(/^@/, "");
    const tt = String(userObj.tiktok || "").trim().replace(/^@/, "");
    const xp = String(userObj.xPlatform || "").trim().replace(/^@/, "");
    if (ig) links.push({ title: "Instagram", url: `https://instagram.com/${encodeURIComponent(ig)}`, svg: SVG.instagram });
    if (tt) links.push({ title: "TikTok", url: `https://tiktok.com/@${encodeURIComponent(tt)}`, svg: SVG.tiktok });
    if (xp) links.push({ title: "X", url: `https://x.com/${encodeURIComponent(xp)}`, svg: SVG.x });
    if (!links.length) return "";
    return links.map(l =>
      `<a class="exp-social-icon-btn" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" title="${esc(l.title)}" aria-label="${esc(l.title)}">${l.svg}</a>`
    ).join("");
  }

  function createOrbitController(topEl, bottomEl, rx, ry) {
    let active = false;
    let initTimer = null;
    let repeatTimer = null;
    let exitTimer = null;
    let rafId = 0;

    function resetHidden() {
      [topEl, bottomEl].forEach(el => {
        if (!el) return;
        el.style.opacity = "0";
        el.style.visibility = "hidden";
        el.style.transform = "translate(-50%, -50%) scale(0.55)";
      });
    }

    function applyState(el, deg, scale, alpha) {
      if (!el) return;
      const rad = (deg * Math.PI) / 180;
      const dx = Math.cos(rad) * rx;
      const dy = Math.sin(rad) * ry;
      el.style.visibility = "visible";
      el.style.opacity = String(Math.max(0, Math.min(1, alpha)));
      el.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px)) scale(${scale.toFixed(3)})`;
    }

    function animatePhase(durationMs, onStep, onDone) {
      const startTs = performance.now();
      const tick = now => {
        if (!active) return;
        const p = Math.min(1, (now - startTs) / durationMs);
        onStep(p);
        if (p < 1) rafId = requestAnimationFrame(tick);
        else if (onDone) onDone();
      };
      rafId = requestAnimationFrame(tick);
    }

    function runCycle() {
      if (!active) return;
      clearTimeout(exitTimer);
      clearTimeout(repeatTimer);
      cancelAnimationFrame(rafId);
      repeatTimer = setTimeout(runCycle, ORBIT_REPEAT_MS);

      animatePhase(ORBIT_ENTER_MS, rawP => {
        const p = 1 - Math.pow(1 - rawP, 2.2);
        applyState(topEl, 180 + 90 * p, 0.55 + 0.45 * p, p);
        applyState(bottomEl, 0 + 90 * p, 0.55 + 0.45 * p, p);
      });

      exitTimer = setTimeout(() => {
        if (!active) return;
        animatePhase(ORBIT_EXIT_MS, rawP => {
          const p = rawP * rawP;
          applyState(topEl, 270 + 90 * p, 1 - 0.45 * p, 1 - p);
          applyState(bottomEl, 90 + 90 * p, 1 - 0.45 * p, 1 - p);
        }, resetHidden);
      }, ORBIT_ENTER_MS + ORBIT_HOLD_MS);
    }

    return {
      start() {
        if (active) return;
        active = true;
        resetHidden();
        initTimer = setTimeout(runCycle, ORBIT_INIT_DELAY_MS);
      },
      stop() {
        active = false;
        clearTimeout(initTimer);
        clearTimeout(repeatTimer);
        clearTimeout(exitTimer);
        cancelAnimationFrame(rafId);
        resetHidden();
      }
    };
  }

  function removeDynamicModal(id) {
    document.getElementById(id)?.remove();
  }

  function openAuthorProfile(uid, fallbackName) {
    const me = bridge ? bridge.getCurrentUser() : null;
    if (me && uid && uid === me.uid) {
      activeTab = "mine";
      renderHeaderAndBar();
      renderActiveTab();
      return;
    }
    const pool = [].concat((bridge && bridge.getFriends && bridge.getFriends()) || [], (bridge && bridge.getAllUsers && bridge.getAllUsers()) || []);
    const found = pool.find(u => u && (u.uid === uid || u.docId === uid));
    const target = found || { uid: uid || "", view_username: fallbackName || "Mitglied", save_username: (fallbackName || "mitglied").toLowerCase().replace(/\s+/g, ""), isMember: true };
    if (bridge && typeof bridge.openOtherUserProfile === "function") bridge.openOtherUserProfile(target);
  }

  async function handleToggleLike(post) {
    const me = bridge ? bridge.getCurrentUser() : null;
    if (!post || !me || me.isGuest) { toast("Bitte anmelden, um Beiträge zu liken."); return; }
    if (!bridge.isCloudConnected() || !global.FKCloud || typeof global.FKCloud.toggleExperienceLike !== "function") {
      toast("Likes nur bei aktiver Cloud-Verbindung.");
      return;
    }
    try {
      await global.FKCloud.toggleExperienceLike(post.id, me.uid);
    } catch (err) {
      toast("Like fehlgeschlagen: " + ((err && err.message) || err));
    }
  }

  function openCommentsModal(post) {
    if (!post) return;
    removeDynamicModal("expCommentsModal");
    let unsub = null;
    const modal = document.createElement("div");
    modal.id = "expCommentsModal";
    modal.className = "exp-blur-modal";
    modal.innerHTML = `
      <div class="exp-modal-card exp-comments-card" role="dialog" aria-modal="true" aria-label="Kommentare">
        <div class="exp-modal-head">
          <h3>Kommentare</h3>
          <button type="button" class="exp-modal-x" id="expCommClose" aria-label="Schließen">✕</button>
        </div>
        <div id="expCommList" class="exp-comm-list"><div class="exp-empty-hint">Lade Kommentare…</div></div>
        <div class="exp-comm-compose">
          <input type="text" id="expCommInp" placeholder="Kommentar schreiben…" maxlength="500">
          <button type="button" class="exp-btn-red" id="expCommSend">Senden</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    const closeFn = () => {
      if (typeof unsub === "function") { try { unsub(); } catch (_) {} }
      modal.remove();
    };
    modal.addEventListener("click", e => { if (e.target === modal) closeFn(); });
    modal.querySelector("#expCommClose").onclick = closeFn;

    const listEl = modal.querySelector("#expCommList");
    if (bridge && bridge.isCloudConnected() && global.FKCloud && typeof global.FKCloud.subscribeExperienceComments === "function") {
      unsub = global.FKCloud.subscribeExperienceComments(post.id, items => {
        if (!items.length) {
          listEl.innerHTML = `<div class="exp-empty-hint">Noch keine Kommentare vorhanden.</div>`;
          return;
        }
        listEl.innerHTML = items.map(c => `
          <div class="exp-comm-row">
            <div class="exp-comm-meta"><strong>${esc(c.authorName)}</strong> · <span>${esc(formatDateTime(c.timestamp))}</span></div>
            <div class="exp-comm-body">${esc(c.text)}</div>
          </div>`).join("");
        listEl.scrollTop = listEl.scrollHeight;
      });
    } else {
      listEl.innerHTML = `<div class="exp-empty-hint">Kommentare werden über die Cloud synchronisiert.</div>`;
    }

    const sendBtn = modal.querySelector("#expCommSend");
    const inp = modal.querySelector("#expCommInp");
    const submitComment = async () => {
      const me = bridge ? bridge.getCurrentUser() : null;
      const txt = (inp.value || "").trim();
      if (!txt) return;
      if (!me || me.isGuest) { toast("Für Gäste nicht verfügbar."); return; }
      sendBtn.disabled = true;
      try {
        await global.FKCloud.addExperienceComment(post.id, me.uid, me.view_username || me.save_username || "Mitglied", txt);
        inp.value = "";
      } catch (err) {
        toast("Kommentar fehlgeschlagen: " + ((err && err.message) || err));
      } finally {
        sendBtn.disabled = false;
      }
    };
    sendBtn.onclick = submitComment;
    inp.addEventListener("keydown", e => { if (e.key === "Enter") submitComment(); });
  }

  function handleShareOrCopy(post, mode) {
    const shareTxt = `${post.authorName}: ${post.caption || "FitnessKind Experience Beitrag"}`.trim();
    if (mode === "copy" && navigator.clipboard) {
      navigator.clipboard.writeText(shareTxt + (post.mediaUrls && post.mediaUrls[0] ? `\n${post.mediaUrls[0]}` : "")).then(() => toast("In Zwischenablage kopiert.")).catch(() => {});
      return;
    }
    if (navigator.share) {
      navigator.share({ title: "FitnessKind Experience", text: shareTxt, url: (post.mediaUrls && post.mediaUrls[0]) || undefined }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(shareTxt).then(() => toast("Beitragsinfo kopiert – bereit zum Weiterleiten.")).catch(() => {});
    }
  }

  async function handleReportPost(post) {
    const reason = window.prompt("Warum möchtest du diesen Beitrag melden?", "Unangemessener Inhalt");
    if (!reason || !reason.trim()) return;
    const me = bridge ? bridge.getCurrentUser() : null;
    try {
      if (global.FKCloud && typeof global.FKCloud.reportExperiencePost === "function") {
        await global.FKCloud.reportExperiencePost(post.id, (me && me.uid) || "", (me && me.view_username) || "Mitglied", reason.trim());
      }
      toast("Beitrag wurde gemeldet. Vielen Dank.");
    } catch (_) {
      toast("Meldung konnte nicht gesendet werden.");
    }
  }

  function openPostOptionsMenu(post) {
    removeDynamicModal("expPostOptionsModal");
    const modal = document.createElement("div");
    modal.id = "expPostOptionsModal";
    modal.className = "exp-blur-modal";
    modal.innerHTML = `
      <div class="exp-modal-card exp-options-card" role="dialog" aria-modal="true">
        <div class="exp-modal-head">
          <h3>Beitrags-Optionen</h3>
          <button type="button" class="exp-modal-x" id="expOptClose">✕</button>
        </div>
        <div class="exp-opt-list">
          <button type="button" class="exp-opt-btn" id="expOptCopy">Text &amp; Link kopieren</button>
          <button type="button" class="exp-opt-btn danger" id="expOptReport">Beitrag melden</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener("click", e => { if (e.target === modal) modal.remove(); });
    modal.querySelector("#expOptClose").onclick = () => modal.remove();
    modal.querySelector("#expOptCopy").onclick = () => { modal.remove(); handleShareOrCopy(post, "copy"); };
    modal.querySelector("#expOptReport").onclick = () => { modal.remove(); handleReportPost(post); };
  }

  function renderPollBlockHtml(post) {
    if (!post || !post.pollQuestion || !Array.isArray(post.pollOptions) || !post.pollOptions.length) return "";
    const me = bridge ? bridge.getCurrentUser() : null;
    const myUid = me && me.uid ? String(me.uid) : "";
    const votes = post.pollVotes && typeof post.pollVotes === "object" ? post.pollVotes : {};
    const counts = post.pollOptions.map(() => 0);
    Object.values(votes).forEach(v => {
      const idx = Number(v);
      if (Number.isInteger(idx) && idx >= 0 && idx < counts.length) counts[idx]++;
    });
    const total = counts.reduce((a, b) => a + b, 0);
    const myVote = myUid && votes[myUid] != null ? Number(votes[myUid]) : -1;
    return `
      <div class="exp-poll-box">
        <div class="exp-poll-q">${esc(post.pollQuestion)}</div>
        ${post.pollOptions.map((opt, idx) => {
          const pct = total > 0 ? Math.round((counts[idx] / total) * 100) : 0;
          const active = idx === myVote;
          return `<button type="button" class="exp-poll-opt${active ? " is-voted" : ""}" data-poll-opt="${idx}">
            <span class="exp-poll-fill" style="width:${pct}%"></span>
            <span class="exp-poll-txt">${esc(opt)}</span>
            <span class="exp-poll-pct">${total > 0 ? pct + "%" : ""}</span>
          </button>`;
        }).join("")}
      </div>`;
  }

  function openEnlargedPostPreview(post) {
    if (!post) return;
    removeDynamicModal("expEnlargedPreviewModal");
    const me = bridge ? bridge.getCurrentUser() : null;
    const myUid = me && me.uid ? String(me.uid) : "";
    const picMap = buildAuthorPicMap();
    const isLiked = Array.isArray(post.likedBy) && myUid && post.likedBy.includes(myUid);

    const modal = document.createElement("div");
    modal.id = "expEnlargedPreviewModal";
    modal.className = "exp-blur-modal";
    modal.innerHTML = `
      <div class="exp-preview-rect" role="dialog" aria-modal="true" aria-label="Beitragsvorschau">
        <div class="exp-prev-head">
          <div class="exp-prev-author" id="expPrevAuthor">
            <div class="exp-prev-av">${renderAvatar(picMap[post.authorUid] || "default")}</div>
            <div class="exp-prev-author-txt">
              <strong>${esc(post.authorName || "Mitglied")}</strong>
              <span>${esc(formatDate(post.timestamp))}${post.location ? ` · ${esc(post.location)}` : ""}</span>
            </div>
          </div>
          <button type="button" class="exp-modal-x" id="expPrevClose" aria-label="Schließen">✕</button>
        </div>
        <div class="exp-prev-media">
          ${renderMediaHtml(post, { autoplay: true, controls: true, className: "exp-prev-media-el" })}
          ${post.isAiGenerated ? `<span class="exp-ai-badge">KI</span>` : ""}
        </div>
        ${(post.caption || post.pollQuestion) ? `
        <div class="exp-prev-caption">
          ${post.caption ? `<p>${esc(post.caption)}</p>` : ""}
          ${Array.isArray(post.taggedUsernames) && post.taggedUsernames.length ? `<div class="exp-prev-tags">@${post.taggedUsernames.map(esc).join(" · @")}</div>` : ""}
          ${renderPollBlockHtml(post)}
        </div>` : ""}
        <div class="exp-prev-divider"></div>
        <div class="exp-prev-actions">
          <button type="button" class="exp-prev-act-btn" id="expPrevCommentBtn" aria-label="Kommentare">${SVG.comment}</button>
          <button type="button" class="exp-prev-act-btn${isLiked ? " is-liked" : ""}" id="expPrevLikeBtn" aria-label="Liken">${SVG.heart}<span id="expPrevLikeCnt">${Number(post.likesCount || 0)}</span></button>
          <button type="button" class="exp-prev-act-btn" id="expPrevShareBtn" aria-label="Weiterleiten">${SVG.share}</button>
          <button type="button" class="exp-prev-act-btn" id="expPrevMoreBtn" aria-label="Mehr">${SVG.dots}</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    modal.addEventListener("click", e => { if (e.target === modal) modal.remove(); });
    modal.querySelector("#expPrevClose").onclick = () => modal.remove();
    modal.querySelector("#expPrevAuthor").onclick = () => { modal.remove(); openAuthorProfile(post.authorUid, post.authorName); };
    modal.querySelector("#expPrevCommentBtn").onclick = () => openCommentsModal(post);
    modal.querySelector("#expPrevLikeBtn").onclick = async e => {
      const btn = e.currentTarget;
      await handleToggleLike(post);
      const updated = posts.find(x => x.id === post.id) || post;
      const likedNow = Array.isArray(updated.likedBy) && myUid && updated.likedBy.includes(myUid);
      btn.classList.toggle("is-liked", !!likedNow);
      const cntEl = modal.querySelector("#expPrevLikeCnt");
      if (cntEl) cntEl.textContent = String(Number(updated.likesCount || 0));
    };
    modal.querySelector("#expPrevShareBtn").onclick = () => handleShareOrCopy(post, "share");
    modal.querySelector("#expPrevMoreBtn").onclick = () => openPostOptionsMenu(post);
    modal.querySelectorAll("[data-poll-opt]").forEach(btn => {
      btn.onclick = async () => {
        if (!me || me.isGuest || !global.FKCloud || typeof global.FKCloud.voteExperiencePoll !== "function") return;
        const idx = Number(btn.getAttribute("data-poll-opt"));
        await global.FKCloud.voteExperiencePoll(post.id, me.uid, idx).catch(() => {});
        const updated = posts.find(x => x.id === post.id) || post;
        if (!updated.pollVotes) updated.pollVotes = {};
        updated.pollVotes[myUid] = idx;
        modal.remove();
        openEnlargedPostPreview(updated);
      };
    });
  }

  function openBioPreviewModal(userObj, editable) {
    if (!userObj) return;
    removeDynamicModal("expBioPreviewModal");
    const bioText = String(userObj.bio || "").trim();
    const displayName = userObj.view_username || userObj.save_username || "Mitglied";

    const modal = document.createElement("div");
    modal.id = "expBioPreviewModal";
    modal.className = "exp-blur-modal";
    modal.innerHTML = `
      <div class="exp-modal-card exp-bio-card" role="dialog" aria-modal="true" aria-label="Biografie">
        <div class="exp-modal-head">
          <h3>Biografie · ${esc(displayName)}</h3>
          <button type="button" class="exp-modal-x" id="expBioClose">✕</button>
        </div>
        <div class="exp-bio-preview-body">
          ${editable ? `
            <textarea id="expBioEditInp" class="finput" rows="5" maxlength="160" placeholder="Schreibe hier deine Biografie (max. 160 Zeichen)…">${esc(bioText)}</textarea>
            <div class="exp-bio-counter-row">
              <span id="expBioEditCount">${bioText.length} / 160 Zeichen</span>
              <button type="button" class="exp-btn-red" id="expBioSaveBtn">Biografie speichern</button>
            </div>
          ` : `
            <div class="exp-bio-full-text">${esc(bioText || "Noch keine Biografie hinterlegt.")}</div>
          `}
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener("click", e => { if (e.target === modal) modal.remove(); });
    modal.querySelector("#expBioClose").onclick = () => modal.remove();

    if (editable) {
      const inp = modal.querySelector("#expBioEditInp");
      const cnt = modal.querySelector("#expBioEditCount");
      const updateCnt = () => {
        const len = (inp.value || "").length;
        cnt.textContent = `${len} / 160 Zeichen`;
        cnt.style.color = len >= 160 ? "var(--red)" : "var(--mut)";
      };
      inp.addEventListener("input", updateCnt);
      updateCnt();
      setTimeout(() => inp.focus(), 50);

      modal.querySelector("#expBioSaveBtn").onclick = async () => {
        const nextBio = String(inp.value || "").trim().slice(0, 160);
        const me = bridge.getCurrentUser();
        if (!me) return;
        me.bio = nextBio;
        if (bridge.upsertSavedUser) bridge.upsertSavedUser(me);
        if (bridge.isCloudConnected() && global.FKCloud && me.uid && !me.isGuest) {
          try { await global.FKCloud.updateUserProfile(me, { bio: nextBio }); } catch (_) {}
        }
        toast("Biografie gespeichert.");
        modal.remove();
        if (activeTab === "mine") renderActiveTab();
      };
    }
  }

  function openStoryViewer(storiesList, startIndex) {
    if (!storiesList || !storiesList.length) return;
    removeDynamicModal("expStoryViewerModal");
    let idx = Math.max(0, Math.min(storiesList.length - 1, Number(startIndex || 0)));
    const me = bridge ? bridge.getCurrentUser() : null;
    const modal = document.createElement("div");
    modal.id = "expStoryViewerModal";
    modal.className = "exp-blur-modal exp-story-viewer";
    document.body.appendChild(modal);

    function draw() {
      const s = storiesList[idx];
      if (!s) { modal.remove(); return; }
      if (me && me.uid && global.FKCloud && typeof global.FKCloud.markExperienceStoryViewed === "function") {
        global.FKCloud.markExperienceStoryViewed(s.id, me.uid);
      }
      const isMine = me && me.uid && s.authorUid === me.uid;
      const isVid = String(s.mediaType || "").toLowerCase() === "video" || /\.(mp4|webm|mov)(\?|$)/i.test(s.mediaUrl || "");
      modal.innerHTML = `
        <div class="exp-sv-shell">
          <div class="exp-sv-bars">${storiesList.map((_, i) => `<span class="exp-sv-bar${i <= idx ? " on" : ""}"></span>`).join("")}</div>
          <div class="exp-sv-head">
            <div class="exp-sv-author" id="expSvAuthor">
              <div class="exp-sv-av">${renderAvatar(s.authorPicUrl || "default")}</div>
              <div>
                <strong>${esc(s.authorName || "Mitglied")}</strong>
                <span>${esc(formatDateTime(s.timestamp))}${s.studioName ? " · " + esc(s.studioName) : ""}</span>
              </div>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              ${isMine ? `<button type="button" class="exp-sv-del" id="expSvDelete">Löschen</button>` : ""}
              <button type="button" class="exp-modal-x" id="expSvClose">✕</button>
            </div>
          </div>
          <div class="exp-sv-stage">
            ${isVid
              ? `<video src="${esc(s.mediaUrl)}" autoplay controls playsinline class="exp-sv-media"></video>`
              : `<img src="${esc(s.mediaUrl)}" alt="Storie" class="exp-sv-media">`}
            ${s.text ? `<div class="exp-sv-text">${esc(s.text)}</div>` : ""}
            <button type="button" class="exp-sv-nav prev" id="expSvPrev" aria-label="Vorherige"></button>
            <button type="button" class="exp-sv-nav next" id="expSvNext" aria-label="Nächste"></button>
          </div>
        </div>`;

      modal.querySelector("#expSvClose").onclick = () => modal.remove();
      modal.querySelector("#expSvAuthor").onclick = () => { modal.remove(); openAuthorProfile(s.authorUid, s.authorName); };
      modal.querySelector("#expSvPrev").onclick = () => { if (idx > 0) { idx--; draw(); } };
      modal.querySelector("#expSvNext").onclick = () => { if (idx < storiesList.length - 1) { idx++; draw(); } else modal.remove(); };
      modal.querySelector("#expSvDelete")?.addEventListener("click", async () => {
        if (!confirm("Diese Storie wirklich löschen?")) return;
        await global.FKCloud?.deleteExperienceStory?.(s.id).catch(() => {});
        toast("Storie gelöscht.");
        modal.remove();
      });
    }
    draw();
  }

  function openStoryCreateModal() {
    const me = bridge ? bridge.getCurrentUser() : null;
    if (!me || me.isGuest) { toast("Für Gäste nicht verfügbar."); return; }
    removeDynamicModal("expStoryCreateModal");
    let chosenFiles = [];
    const modal = document.createElement("div");
    modal.id = "expStoryCreateModal";
    modal.className = "exp-blur-modal";
    modal.innerHTML = `
      <div class="exp-modal-card" role="dialog" aria-modal="true" aria-label="Deine Storie">
        <div class="exp-modal-head">
          <h3>Deine Storie teilen</h3>
          <button type="button" class="exp-modal-x" id="expScClose">✕</button>
        </div>
        <div class="exp-sc-body">
          <input type="file" id="expStoryFilesInp" accept="image/*,video/*" multiple class="hidden">
          <button type="button" class="exp-btn-outline" id="expScPickBtn">Fotos, GIFs oder Videos auswählen (Mehrfachauswahl)</button>
          <div id="expScPreviewCount" class="exp-sc-hint">Keine Dateien gewählt.</div>
          <textarea id="expScTextInp" class="finput" rows="2" maxlength="200" placeholder="Optionaler Storie-Text…"></textarea>
          <button type="button" class="exp-btn-red" id="expScUploadBtn" disabled>Stories veröffentlichen (24h)</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener("click", e => { if (e.target === modal) modal.remove(); });
    modal.querySelector("#expScClose").onclick = () => modal.remove();

    const fileInp = modal.querySelector("#expStoryFilesInp");
    const uploadBtn = modal.querySelector("#expScUploadBtn");
    const countEl = modal.querySelector("#expScPreviewCount");
    modal.querySelector("#expScPickBtn").onclick = () => fileInp.click();
    fileInp.onchange = () => {
      chosenFiles = Array.from(fileInp.files || []);
      countEl.textContent = chosenFiles.length
        ? `${chosenFiles.length} Datei(en) ausgewählt: ${chosenFiles.map(f => f.name).slice(0, 3).join(", ")}${chosenFiles.length > 3 ? "…" : ""}`
        : "Keine Dateien gewählt.";
      uploadBtn.disabled = !chosenFiles.length;
    };
    uploadBtn.onclick = async () => {
      if (!chosenFiles.length || !global.FKCloud) return;
      uploadBtn.disabled = true;
      uploadBtn.textContent = "Lade hoch…";
      const txt = (modal.querySelector("#expScTextInp").value || "").trim();
      try {
        for (const f of chosenFiles) {
          const url = await global.FKCloud.uploadExperienceMedia("exp_story", me.uid, f);
          const isVid = String(f.type || "").startsWith("video/");
          await global.FKCloud.createExperienceStory({
            authorUid: me.uid,
            authorName: me.view_username || me.save_username || "Mitglied",
            authorPicUrl: me.profilePicUrl || "default",
            studioName: me.favStudio || "",
            text: txt,
            mediaUrl: url,
            mediaType: isVid ? "video" : "image"
          });
        }
        toast("Deine Storie wurde veröffentlicht.");
        modal.remove();
      } catch (err) {
        uploadBtn.disabled = false;
        uploadBtn.textContent = "Stories veröffentlichen (24h)";
        toast("Upload fehlgeschlagen: " + ((err && err.message) || err));
      }
    };
  }

  function openPostComposeFlow() {
    const me = bridge ? bridge.getCurrentUser() : null;
    if (!me || me.isGuest) { toast("Für Gäste nicht verfügbar."); return; }
    removeDynamicModal("expComposeModal");
    let step = 1;
    let chosenMediaKind = "image";
    let chosenFile = null;
    let previewUrl = "";
    let chosenFilter = "orig";
    let aiChoice = null; // null until user picks true/false

    const modal = document.createElement("div");
    modal.id = "expComposeModal";
    modal.className = "exp-blur-modal";
    document.body.appendChild(modal);

    const cleanup = () => {
      if (previewUrl) { try { URL.revokeObjectURL(previewUrl); } catch (_) {} }
      modal.remove();
    };
    modal.addEventListener("click", e => { if (e.target === modal) cleanup(); });

    function draw() {
      if (step === 1) {
        modal.innerHTML = `
          <div class="exp-modal-card exp-compose-card" role="dialog" aria-modal="true" aria-label="Beitrag erstellen">
            <div class="exp-modal-head">
              <h3>Beitrag erstellen</h3>
              <button type="button" class="exp-modal-x" id="expCompClose">✕</button>
            </div>
            <div class="exp-comp-type-grid">
              <button type="button" class="exp-comp-type-btn" data-kind="image"><strong>Foto</strong><span>Für Moments &amp; Profil</span></button>
              <button type="button" class="exp-comp-type-btn" data-kind="gif"><strong>GIF</strong><span>Animierte Aufnahme</span></button>
              <button type="button" class="exp-comp-type-btn" data-kind="video"><strong>Video</strong><span>Für Feed &amp; Moments</span></button>
            </div>
            <input type="file" id="expCompFileInp" class="hidden">
          </div>`;
        modal.querySelector("#expCompClose").onclick = cleanup;
        const fInp = modal.querySelector("#expCompFileInp");
        modal.querySelectorAll("[data-kind]").forEach(btn => {
          btn.onclick = () => {
            chosenMediaKind = btn.getAttribute("data-kind") || "image";
            fInp.accept = chosenMediaKind === "video" ? "video/*" : (chosenMediaKind === "gif" ? "image/gif" : "image/*");
            fInp.click();
          };
        });
        fInp.onchange = () => {
          const f = fInp.files && fInp.files[0];
          if (!f) return;
          chosenFile = f;
          if (previewUrl) { try { URL.revokeObjectURL(previewUrl); } catch (_) {} }
          previewUrl = URL.createObjectURL(f);
          step = 2;
          draw();
        };
        return;
      }

      if (step === 2) {
        const activeFilterObj = LIVE_FILTERS.find(x => x.id === chosenFilter) || LIVE_FILTERS[0];
        modal.innerHTML = `
          <div class="exp-modal-card exp-compose-card" role="dialog" aria-modal="true" aria-label="Medien-Editor">
            <div class="exp-modal-head">
              <button type="button" class="exp-comp-back" id="expCompBack1">Zurück</button>
              <h3>Editor &amp; Filter</h3>
              <button type="button" class="exp-btn-red" id="expCompNext3">Weiter</button>
            </div>
            <div class="exp-comp-stage">
              ${chosenMediaKind === "video"
                ? `<video src="${esc(previewUrl)}" controls autoplay loop muted playsinline style="filter:${activeFilterObj.css};max-width:100%;max-height:100%;border-radius:14px;"></video>`
                : `<img src="${esc(previewUrl)}" alt="Vorschau" style="filter:${activeFilterObj.css};max-width:100%;max-height:100%;object-fit:contain;border-radius:14px;">`}
            </div>
            <div class="exp-comp-filters">
              ${LIVE_FILTERS.map(flt => `<button type="button" class="exp-flt-btn${flt.id === chosenFilter ? " on" : ""}" data-flt="${esc(flt.id)}">${esc(flt.label)}</button>`).join("")}
            </div>
          </div>`;
        modal.querySelector("#expCompBack1").onclick = () => { step = 1; draw(); };
        modal.querySelector("#expCompNext3").onclick = () => { step = 3; draw(); };
        modal.querySelectorAll("[data-flt]").forEach(btn => {
          btn.onclick = () => { chosenFilter = btn.getAttribute("data-flt") || "orig"; draw(); };
        });
        return;
      }

      const poolUsers = [].concat((bridge.getFriends && bridge.getFriends()) || [], (bridge.getAllUsers && bridge.getAllUsers()) || [])
        .filter((u, i, arr) => u && u.uid && u.uid !== me.uid && arr.findIndex(x => x && x.uid === u.uid) === i)
        .slice(0, 20);
      modal.innerHTML = `
        <div class="exp-modal-card exp-compose-card is-tall" role="dialog" aria-modal="true" aria-label="Zusammenfassung">
          <div class="exp-modal-head">
            <button type="button" class="exp-comp-back" id="expCompBack2">Zurück</button>
            <h3>Zusammenfassung</h3>
            <button type="button" class="exp-modal-x" id="expCompClose3">✕</button>
          </div>
          <div class="exp-comp-form">
            <label class="exp-lbl" for="expCompCaption">Bildunterschrift (max. 5000 Zeichen)</label>
            <textarea id="expCompCaption" class="finput" rows="3" maxlength="5000" placeholder="Beschreibe deinen Beitrag…"></textarea>
            <div id="expCompCapCount" class="exp-sc-hint" style="text-align:right;">0 / 5000 Zeichen</div>

            <label class="exp-lbl" for="expCompLoc">Ort / Studio (optional)</label>
            <input type="text" id="expCompLoc" class="finput" value="${esc(me.favStudio || "")}" placeholder="z. B. FitnessKing Bergheim">

            ${poolUsers.length ? `
            <div class="exp-lbl">Nutzer markieren (optional)</div>
            <div class="exp-tag-chips">
              ${poolUsers.map(u => `<label class="exp-tag-chip"><input type="checkbox" data-tag-uid="${esc(u.uid)}" data-tag-name="${esc(u.save_username || u.view_username)}"><span>@${esc(u.save_username || u.view_username)}</span></label>`).join("")}
            </div>` : ""}

            <label class="exp-chk-line"><input type="checkbox" id="expCompPollToggle"><span>Umfrage hinzufügen (bis zu 4 Optionen)</span></label>
            <div id="expCompPollFields" class="hidden" style="display:flex;flex-direction:column;gap:6px;">
              <input type="text" id="expCompPollQ" class="finput" placeholder="Umfrage-Frage…">
              <input type="text" class="finput exp-poll-opt-inp" placeholder="Option 1">
              <input type="text" class="finput exp-poll-opt-inp" placeholder="Option 2">
              <input type="text" class="finput exp-poll-opt-inp" placeholder="Option 3 (optional)">
              <input type="text" class="finput exp-poll-opt-inp" placeholder="Option 4 (optional)">
            </div>

            <div class="exp-ai-req-box">
              <div class="exp-lbl" style="margin-top:0;">KI-Inhalt-Kennzeichnung (Pflichtangabe) *</div>
              <div class="exp-ai-choice-row">
                <button type="button" class="exp-ai-choice-btn${aiChoice === false ? " on" : ""}" id="expAiNo">Kein KI-Inhalt</button>
                <button type="button" class="exp-ai-choice-btn${aiChoice === true ? " on" : ""}" id="expAiYes">KI-generierter Inhalt (zeigt KI-Banner)</button>
              </div>
            </div>

            <button type="button" class="exp-btn-red" id="expCompPublishBtn" style="margin-top:8px;">Beitrag teilen</button>
          </div>
        </div>`;

      modal.querySelector("#expCompBack2").onclick = () => { step = 2; draw(); };
      modal.querySelector("#expCompClose3").onclick = cleanup;
      const capEl = modal.querySelector("#expCompCaption");
      const capCnt = modal.querySelector("#expCompCapCount");
      capEl.oninput = () => { capCnt.textContent = `${capEl.value.length} / 5000 Zeichen`; };

      const pollBox = modal.querySelector("#expCompPollFields");
      modal.querySelector("#expCompPollToggle").onchange = e => {
        pollBox.classList.toggle("hidden", !e.target.checked);
      };
      modal.querySelector("#expAiNo").onclick = () => {
        aiChoice = false;
        modal.querySelector("#expAiNo").classList.add("on");
        modal.querySelector("#expAiYes").classList.remove("on");
      };
      modal.querySelector("#expAiYes").onclick = () => {
        aiChoice = true;
        modal.querySelector("#expAiYes").classList.add("on");
        modal.querySelector("#expAiNo").classList.remove("on");
      };

      modal.querySelector("#expCompPublishBtn").onclick = async e => {
        if (aiChoice === null) {
          toast("Bitte zuerst auswählen, ob der Beitrag KI-generiert ist.");
          return;
        }
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = "Wird geteilt…";
        try {
          const mediaUrl = await global.FKCloud.uploadExperienceMedia("exp_post", me.uid, chosenFile);
          const pollOn = modal.querySelector("#expCompPollToggle").checked;
          const pollQ = pollOn ? (modal.querySelector("#expCompPollQ").value || "").trim() : "";
          const pollOpts = pollOn
            ? Array.from(modal.querySelectorAll(".exp-poll-opt-inp")).map(x => x.value.trim()).filter(Boolean)
            : [];
          const taggedEls = Array.from(modal.querySelectorAll("[data-tag-uid]:checked"));
          await global.FKCloud.createExperiencePost({
            authorUid: me.uid,
            authorName: me.view_username || me.save_username || "Mitglied",
            studioName: me.favStudio || "",
            location: (modal.querySelector("#expCompLoc").value || "").trim(),
            type: chosenMediaKind === "video" ? "feed" : "moment",
            mediaType: chosenMediaKind === "video" ? "video" : "image",
            caption: (capEl.value || "").trim(),
            mediaUrls: [mediaUrl],
            isAiGenerated: !!aiChoice,
            pollQuestion: pollQ,
            pollOptions: pollOpts,
            taggedUids: taggedEls.map(x => x.getAttribute("data-tag-uid")),
            taggedUsernames: taggedEls.map(x => x.getAttribute("data-tag-name"))
          });
          toast("Beitrag geteilt!");
          cleanup();
          activeTab = chosenMediaKind === "video" ? "feed" : "moments";
          renderHeaderAndBar();
          renderActiveTab();
        } catch (err) {
          btn.disabled = false;
          btn.textContent = "Beitrag teilen";
          toast("Teilen fehlgeschlagen: " + ((err && err.message) || err));
        }
      };
    }
    draw();
  }

  function renderProfileGridHtml(userPosts, emptyName, isBellActive) {
    if (!userPosts.length) {
      return `
        <div class="exp-profile-empty">
          <p>${esc(emptyName || "Mitglied")} hat noch keinen Beitrag gepostet.</p>
          <button type="button" class="exp-bell-btn${isBellActive ? " active" : ""}" id="expFirstPostBellBtn" title="Benachrichtigung beim ersten Beitrag">
            ${SVG.bell}
            <span>${isBellActive ? "Mitteilung aktiv" : "Bei erstem Beitrag erinnern"}</span>
          </button>
        </div>`;
    }
    return `
      <div class="exp-my-grid">
        ${userPosts.map(p => `
          <div class="exp-my-tile" data-exp-post-id="${esc(p.id)}">
            ${renderMediaHtml(p, { className: "exp-my-tile-media" })}
            ${p.isAiGenerated ? `<span class="exp-ai-badge sm">KI</span>` : ""}
          </div>`).join("")}
      </div>`;
  }

  function buildProfilePanelHtml(cfg) {
    const u = cfg.user || {};
    const bioTxt = String(u.bio || "").trim();
    const displayName = u.view_username || u.save_username || "Mitglied";
    const handle = "@" + (u.save_username || "user");
    const prefix = cfg.prefix;
    const socialHtml = renderSocialIconsHtml(u);
    const hasHighlights = Array.isArray(cfg.highlights) && cfg.highlights.length > 0;
    const statsHtml = `
      <div class="exp-stats-row">
        <div class="exp-stat"><b>${cfg.posts.length}</b><span>Beiträge</span></div>
        <div class="exp-stat"><b>${cfg.followersCount}</b><span>Follower</span></div>
        <div class="exp-stat"><b>${cfg.followingCount}</b><span>Gefolgt</span></div>
        ${cfg.showFriendsStat ? `<button type="button" class="exp-stat exp-stat-btn" id="${prefix}FriendsStatBtn"><b>${cfg.friendsCount}</b><span>Freunde</span></button>` : ""}
      </div>`;

    return `
      <div class="exp-profile-card">
        <div class="exp-prof-top-row">
          <div class="exp-prof-avatar-zone">
            ${socialHtml ? `<div class="exp-social-col">${socialHtml}</div>` : ""}
            <div class="exp-orbit-stage">
              <div class="exp-prof-avatar-76">${renderAvatar(u.profilePicUrl)}</div>
              <div class="exp-orbit-bubble" id="${prefix}OrbitTop">${esc(displayName)}</div>
              <div class="exp-orbit-bubble" id="${prefix}OrbitBot">${esc(handle)}</div>
            </div>
          </div>
          <div class="exp-bio-col" id="${prefix}BioWrap">
            <div class="exp-bio-clamp${bioTxt ? "" : " is-empty"}" id="${prefix}BioText">${esc(bioTxt || "Noch keine Biografie hinterlegt.")}</div>
            <span class="exp-bio-more hidden" id="${prefix}BioMore">Mehr</span>
            ${cfg.followButtonHtml || ""}
          </div>
        </div>
        <div class="exp-prof-divider"></div>
        <div class="exp-bottom-swap-row">
          ${hasHighlights ? `
            <button type="button" class="exp-hl-toggle-btn${cfg.highlightsOpen ? " open" : ""}" id="${prefix}HlToggleBtn" title="Highlights">
              <span class="exp-hl-ring"></span>
              <span class="exp-hl-core">${SVG.sparkle}</span>
              <span class="exp-hl-tri">${SVG.triangle}</span>
            </button>` : ""}
          <div class="exp-swap-slot${cfg.highlightsOpen && hasHighlights ? " show-hl" : ""}" id="${prefix}SwapSlot">
            <div class="exp-swap-pane exp-swap-stats">${statsHtml}</div>
            <div class="exp-swap-pane exp-swap-hl">
              <div class="exp-hl-strip">
                ${(cfg.highlights || []).map((hl, i) => `
                  <button type="button" class="exp-hl-chip" data-hl-idx="${i}">
                    <span class="exp-hl-chip-ring">${hl.mediaUrl ? `<img src="${esc(hl.mediaUrl)}" alt="">` : SVG.sparkle}</span>
                    <span>${esc(hl.title || hl.studioName || "Highlight")}</span>
                  </button>`).join("")}
              </div>
            </div>
          </div>
        </div>
      </div>
      ${renderProfileGridHtml(cfg.posts, displayName, cfg.isBellActive)}`;
  }

  function wireProfilePanelEvents(container, cfg) {
    if (!container || !cfg || !cfg.user) return;
    const prefix = cfg.prefix;
    const u = cfg.user;

    const bioTextEl = container.querySelector(`#${prefix}BioText`);
    const bioMoreEl = container.querySelector(`#${prefix}BioMore`);
    if (bioTextEl && bioMoreEl && (bioTextEl.scrollHeight > bioTextEl.clientHeight + 2 || (u.bio || "").length > 90)) {
      bioMoreEl.classList.remove("hidden");
    }
    container.querySelector(`#${prefix}BioWrap`)?.addEventListener("click", e => {
      if (e.target.closest("button[data-follow-toggle]")) return;
      openBioPreviewModal(u, !!cfg.editableBio);
    });
    container.querySelector(`#${prefix}FriendsStatBtn`)?.addEventListener("click", () => {
      if (bridge && typeof bridge.openFriendsSheet === "function") bridge.openFriendsSheet();
    });
    container.querySelector(`#${prefix}HlToggleBtn`)?.addEventListener("click", () => {
      if (cfg.onToggleHighlights) cfg.onToggleHighlights();
    });
    container.querySelectorAll("[data-hl-idx]").forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.getAttribute("data-hl-idx") || 0);
        if (cfg.highlights && cfg.highlights.length) openStoryViewer(cfg.highlights, idx);
      };
    });
    container.querySelector("#expFirstPostBellBtn")?.addEventListener("click", async () => {
      const me = bridge ? bridge.getCurrentUser() : null;
      if (!me || me.isGuest || !global.FKCloud) { toast("Für Gäste nicht verfügbar."); return; }
      const next = !cfg.isBellActive;
      await global.FKCloud.toggleFirstPostAlert(me.uid, u.uid, u.view_username || u.save_username || "Mitglied", next).catch(() => {});
      if (cfg.onBellChanged) cfg.onBellChanged(next);
    });

    container.querySelectorAll("[data-exp-post-id]").forEach(tile => {
      const pid = tile.getAttribute("data-exp-post-id");
      const post = cfg.posts.find(x => x.id === pid);
      if (!post) return;
      let lpTimer = null;
      let lpTriggered = false;
      tile.addEventListener("pointerdown", () => {
        lpTriggered = false;
        lpTimer = setTimeout(() => { lpTriggered = true; openEnlargedPostPreview(post); }, 450);
      });
      ["pointerup", "pointerleave", "pointercancel"].forEach(ev => tile.addEventListener(ev, () => clearTimeout(lpTimer)));
      tile.addEventListener("click", () => {
        if (lpTriggered) { lpTriggered = false; return; }
        openEnlargedPostPreview(post);
      });
    });

    const topB = container.querySelector(`#${prefix}OrbitTop`);
    const botB = container.querySelector(`#${prefix}OrbitBot`);
    const ctrl = createOrbitController(topB, botB, 68, 42);
    ctrl.start();
    return ctrl;
  }

  function renderHeaderAndBar() {
    const me = bridge ? bridge.getCurrentUser() : null;
    const ownAv = document.getElementById("expOwnStoryAvatar");
    const barAv = document.getElementById("expBarMyAvatar");
    const avHtml = renderAvatar(me && me.profilePicUrl);
    if (ownAv) ownAv.innerHTML = avHtml;
    if (barAv) barAv.innerHTML = avHtml;

    const barEl = document.getElementById("expLeftBar");
    const eyeEl = document.getElementById("btnExpLeftBarEye");
    if (barEl) barEl.classList.toggle("is-collapsed", leftBarCollapsed);
    if (eyeEl) {
      eyeEl.innerHTML = leftBarCollapsed ? SVG.eyeClosed : SVG.eyeOpen;
      eyeEl.setAttribute("aria-pressed", String(!leftBarCollapsed));
    }
    document.querySelectorAll("[data-exp-tab]").forEach(btn => {
      btn.classList.toggle("on", btn.getAttribute("data-exp-tab") === activeTab);
    });
  }

  function renderStories() {
    const strip = document.getElementById("expStoriesStrip");
    if (!strip) return;
    if (!activeStories.length) {
      strip.innerHTML = `<div class="exp-stories-empty">Keine Stories verfügbar</div>`;
      return;
    }
    const friends = (bridge && bridge.getFriends && bridge.getFriends()) || [];
    const friendUids = new Set(friends.map(f => f && f.uid).filter(Boolean));
    const sorted = activeStories.slice().sort((a, b) => {
      const af = friendUids.has(a.authorUid) ? 0 : 1;
      const bf = friendUids.has(b.authorUid) ? 0 : 1;
      if (af !== bf) return af - bf;
      return Number(b.timestamp || 0) - Number(a.timestamp || 0);
    });
    const picMap = buildAuthorPicMap();
    strip.innerHTML = sorted.map((s, idx) => `
      <button type="button" class="exp-story-item" data-story-idx="${idx}">
        <span class="exp-story-ring">${renderAvatar(picMap[s.authorUid] || s.authorPicUrl || "default")}</span>
        <span class="exp-story-lbl">${esc(s.authorName || "Storie")}</span>
      </button>`).join("");
    strip.querySelectorAll("[data-story-idx]").forEach(btn => {
      btn.onclick = () => openStoryViewer(sorted, Number(btn.getAttribute("data-story-idx") || 0));
    });
  }

  function renderFeedView(stage) {
    const videos = posts.filter(isVideoPost);
    const list = videos.length ? videos : posts;
    if (!list.length) {
      stage.innerHTML = `<div class="exp-empty-stage">Noch keine Beiträge im Feed. Tippe links auf + um den ersten Beitrag zu teilen.</div>`;
      return;
    }
    if (feedIndex >= list.length) feedIndex = 0;
    if (feedIndex < 0) feedIndex = list.length - 1;
    const p = list[feedIndex];
    const me = bridge ? bridge.getCurrentUser() : null;
    const myUid = me && me.uid ? String(me.uid) : "";
    const liked = Array.isArray(p.likedBy) && myUid && p.likedBy.includes(myUid);
    const picMap = buildAuthorPicMap();

    stage.innerHTML = `
      <div class="exp-feed-card">
        ${renderMediaHtml(p, { autoplay: true, className: "exp-feed-media" })}
        <div class="exp-feed-scrim-top">
          <div class="exp-feed-author" id="expFeedAuthorBtn">
            <div class="exp-feed-av">${renderAvatar(picMap[p.authorUid] || "default")}</div>
            <div>
              <strong>${esc(p.authorName || "Mitglied")}</strong>
              <span>${esc(formatDate(p.timestamp))}${p.location ? " · " + esc(p.location) : ""}</span>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            ${p.isAiGenerated ? `<span class="exp-ai-badge">KI</span>` : ""}
            <button type="button" class="exp-feed-more-btn" id="btnFeedSingleMore" aria-label="Optionen">${SVG.dots}</button>
          </div>
        </div>
        <div class="exp-feed-right-rail">
          <button type="button" class="exp-feed-rail-btn" id="btnFeedComment" aria-label="Kommentare">${SVG.comment}</button>
          <button type="button" class="exp-feed-rail-btn${liked ? " is-liked" : ""}" id="btnFeedLike" aria-label="Liken">${SVG.heart}</button>
          <button type="button" class="exp-feed-rail-btn" id="btnFeedShare" aria-label="Teilen">${SVG.share}</button>
        </div>
        <div class="exp-feed-scrim-bottom">
          ${p.caption ? `<div class="exp-feed-cap">${esc(p.caption)}</div>` : ""}
          ${list.length > 1 ? `
            <div class="exp-feed-pager">
              <button type="button" class="exp-feed-nav-btn" id="btnFeedPrev">Zurück</button>
              <span>${feedIndex + 1} / ${list.length}</span>
              <button type="button" class="exp-feed-nav-btn" id="btnFeedNext">Weiter</button>
            </div>` : ""}
        </div>
      </div>`;

    stage.querySelector("#expFeedAuthorBtn").onclick = () => openAuthorProfile(p.authorUid, p.authorName);
    stage.querySelector("#btnFeedSingleMore").onclick = () => openPostOptionsMenu(p);
    stage.querySelector("#btnFeedComment").onclick = () => openCommentsModal(p);
    stage.querySelector("#btnFeedLike").onclick = () => handleToggleLike(p);
    stage.querySelector("#btnFeedShare").onclick = () => handleShareOrCopy(p, "share");
    stage.querySelector("#btnFeedPrev")?.addEventListener("click", () => { feedIndex--; renderFeedView(stage); });
    stage.querySelector("#btnFeedNext")?.addEventListener("click", () => { feedIndex++; renderFeedView(stage); });

    let lpTimer = null;
    const mediaEl = stage.querySelector(".exp-feed-media");
    mediaEl?.addEventListener("pointerdown", () => { lpTimer = setTimeout(() => openEnlargedPostPreview(p), 450); });
    ["pointerup", "pointerleave", "pointercancel"].forEach(ev => mediaEl?.addEventListener(ev, () => clearTimeout(lpTimer)));
  }

  function renderMomentCellHtml(post, slotIdx, extraClass, picMap) {
    if (!post) {
      return `<div class="exp-m-cell is-placeholder ${extraClass || ""}" data-slot-idx="${slotIdx}"><span>Cloud-Moment</span></div>`;
    }
    const me = bridge ? bridge.getCurrentUser() : null;
    const myUid = me && me.uid ? String(me.uid) : "";
    const liked = Array.isArray(post.likedBy) && myUid && post.likedBy.includes(myUid);
    return `
      <div class="exp-m-cell ${extraClass || ""}${momentsOverlaysVisible ? " show-ov" : ""}" data-moment-id="${esc(post.id)}">
        ${renderMediaHtml(post, { className: "exp-m-media" })}
        ${post.isAiGenerated ? `<span class="exp-ai-badge sm">KI</span>` : ""}
        <div class="exp-m-ov-top">
          <div class="exp-m-ov-av">${renderAvatar(picMap[post.authorUid] || "default")}</div>
          <div class="exp-m-ov-meta"><strong>${esc(post.authorName || "Mitglied")}</strong><span>${esc(formatDate(post.timestamp))}</span></div>
        </div>
        <div class="exp-m-ov-bot">
          <div class="exp-m-ov-line"></div>
          <div class="exp-m-ov-btns">
            <button type="button" data-m-act="comment" aria-label="Kommentare">${SVG.comment}</button>
            <button type="button" class="${liked ? "is-liked" : ""}" data-m-act="like" aria-label="Liken">${SVG.heart}</button>
            <button type="button" data-m-act="share" aria-label="Teilen">${SVG.share}</button>
            <button type="button" data-m-act="more" aria-label="Mehr">${SVG.dots}</button>
          </div>
        </div>
      </div>`;
  }

  function scheduleMomentsIdleOverlays(stage) {
    clearTimeout(momentsIdleTimer);
    momentsIdleTimer = setTimeout(() => {
      momentsOverlaysVisible = true;
      stage.querySelectorAll(".exp-m-cell[data-moment-id]").forEach(c => c.classList.add("show-ov"));
    }, 3000);
  }

  function renderMomentsView(stage) {
    const picMap = buildAuthorPicMap();
    const totalSlots = Math.max(momentsPages * PAGE_SIZE_MOSAIC, posts.length);
    const slots = [];
    for (let i = 0; i < totalSlots; i++) {
      slots.push(posts.length ? posts[i % posts.length] : null);
    }

    let html = `<div class="exp-mosaic-scroll" id="expMosaicScroll">`;
    for (let offset = 0; offset < slots.length; offset += PAGE_SIZE_MOSAIC) {
      const c = slots.slice(offset, offset + PAGE_SIZE_MOSAIC);
      if (c[0] !== undefined) html += `<div class="exp-m-row-3x3">${renderMomentCellHtml(c[0], offset, "is-3x3", picMap)}</div>`;
      if (c[1] !== undefined) {
        html += `<div class="exp-m-row-triple">${[1, 2, 3].map(j => c[j] !== undefined ? renderMomentCellHtml(c[j], offset + j, "is-1x1", picMap) : "").join("")}</div>`;
      }
      if (c[4] !== undefined) {
        html += `<div class="exp-m-row-2x2left">
          ${renderMomentCellHtml(c[4], offset + 4, "is-2x2-main", picMap)}
          <div class="exp-m-right-stack">
            ${c[5] !== undefined ? renderMomentCellHtml(c[5], offset + 5, "is-1x1", picMap) : ""}
            ${c[6] !== undefined ? renderMomentCellHtml(c[6], offset + 6, "is-1x1", picMap) : ""}
          </div>
        </div>`;
      }
      if (c[7] !== undefined) html += `<div class="exp-m-row-3x3">${renderMomentCellHtml(c[7], offset + 7, "is-3x3", picMap)}</div>`;
      if (c[8] !== undefined) {
        html += `<div class="exp-m-row-2x2left">
          ${renderMomentCellHtml(c[8], offset + 8, "is-2x2-main", picMap)}
          <div class="exp-m-right-stack">
            ${c[9] !== undefined ? renderMomentCellHtml(c[9], offset + 9, "is-1x1", picMap) : ""}
            ${c[10] !== undefined ? renderMomentCellHtml(c[10], offset + 10, "is-1x1", picMap) : ""}
          </div>
        </div>`;
      }
      if (c[11] !== undefined) html += `<div class="exp-m-row-3x3">${renderMomentCellHtml(c[11], offset + 11, "is-3x3", picMap)}</div>`;
      if (c[12] !== undefined) {
        html += `<div class="exp-m-row-triple">${[12, 13, 14].map(j => c[j] !== undefined ? renderMomentCellHtml(c[j], offset + j, "is-1x1", picMap) : "").join("")}</div>`;
      }
      html += `<div class="exp-m-loading-footer"><span class="exp-m-spinner" aria-label="Lädt"></span></div>`;
    }
    html += `</div>`;
    stage.innerHTML = html;

    const scrollEl = stage.querySelector("#expMosaicScroll");
    let loadingCooldown = false;
    scrollEl?.addEventListener("scroll", () => {
      if (momentsOverlaysVisible) {
        momentsOverlaysVisible = false;
        stage.querySelectorAll(".exp-m-cell[data-moment-id]").forEach(c => c.classList.remove("show-ov"));
      }
      scheduleMomentsIdleOverlays(stage);
      if (!loadingCooldown && scrollEl.scrollTop + scrollEl.clientHeight >= scrollEl.scrollHeight - 80) {
        loadingCooldown = true;
        momentsPages++;
        const prevTop = scrollEl.scrollTop;
        renderMomentsView(stage);
        const newScroll = stage.querySelector("#expMosaicScroll");
        if (newScroll) newScroll.scrollTop = prevTop;
      }
    });
    scheduleMomentsIdleOverlays(stage);

    stage.querySelectorAll(".exp-m-cell[data-moment-id]").forEach(cell => {
      const pid = cell.getAttribute("data-moment-id");
      const post = posts.find(x => x.id === pid);
      if (!post) return;
      let lpTimer = null;
      let lpDone = false;
      cell.addEventListener("pointerdown", e => {
        if (e.target.closest("[data-m-act]")) return;
        lpDone = false;
        lpTimer = setTimeout(() => { lpDone = true; openEnlargedPostPreview(post); }, 450);
      });
      ["pointerup", "pointerleave", "pointercancel"].forEach(ev => cell.addEventListener(ev, () => clearTimeout(lpTimer)));
      cell.addEventListener("click", e => {
        const actBtn = e.target.closest("[data-m-act]");
        if (actBtn) {
          e.stopPropagation();
          const act = actBtn.getAttribute("data-m-act");
          if (act === "comment") openCommentsModal(post);
          else if (act === "like") handleToggleLike(post);
          else if (act === "share") handleShareOrCopy(post, "share");
          else if (act === "more") openPostOptionsMenu(post);
          return;
        }
        if (lpDone) { lpDone = false; return; }
        openEnlargedPostPreview(post);
      });
    });
  }

  function renderMineView(stage) {
    if (myOrbitCtrl) { myOrbitCtrl.stop(); myOrbitCtrl = null; }
    const me = bridge ? bridge.getCurrentUser() : null;
    if (!me) { stage.innerHTML = ""; return; }
    const myPosts = posts.filter(p => p.authorUid === me.uid);
    const friends = (bridge.getFriends && bridge.getFriends()) || [];
    const realFriendsCount = friends.filter(f => f && f.uid !== "kundenservice" && String(f.save_username || "").toLowerCase() !== "kundenservice").length;
    const archivedOwn = allStories.filter(s => s.authorUid === me.uid);
    const combinedHl = myHighlights.length ? myHighlights : archivedOwn;

    stage.innerHTML = `<div class="exp-mine-scroll">${buildProfilePanelHtml({
      prefix: "expMy",
      user: me,
      posts: myPosts,
      followersCount: myFollowStats.followersCount,
      followingCount: myFollowStats.followingCount,
      showFriendsStat: true,
      friendsCount: realFriendsCount,
      highlights: combinedHl,
      highlightsOpen: myHighlightsOpen,
      editableBio: true,
      isBellActive: myFirstPostBell
    })}</div>`;

    myOrbitCtrl = wireProfilePanelEvents(stage, {
      prefix: "expMy",
      user: me,
      posts: myPosts,
      highlights: combinedHl,
      editableBio: true,
      isBellActive: myFirstPostBell,
      onToggleHighlights: () => { myHighlightsOpen = !myHighlightsOpen; renderMineView(stage); },
      onBellChanged: next => { myFirstPostBell = next; renderMineView(stage); }
    });
  }

  function renderActiveTab() {
    clearTimeout(momentsIdleTimer);
    if (myOrbitCtrl) { myOrbitCtrl.stop(); myOrbitCtrl = null; }
    const stage = document.getElementById("expMainStage");
    if (!stage) return;
    if (activeTab === "feed") renderFeedView(stage);
    else if (activeTab === "mine") renderMineView(stage);
    else renderMomentsView(stage);
  }

  function renderOtherUserExperience(userObj) {
    activeOtherProfileUser = userObj;
    const slot = document.getElementById("ouExperienceSlot");
    if (!slot || !userObj) return;
    otherUnsubs.forEach(fn => { try { fn(); } catch (_) {} });
    otherUnsubs = [];
    if (otherOrbitCtrl) { otherOrbitCtrl.stop(); otherOrbitCtrl = null; }
    otherFollowStats = { followersCount: 0, followingCount: 0, followingUids: [] };
    otherHighlights = [];
    otherHighlightsOpen = false;
    otherFirstPostBell = false;

    const me = bridge ? bridge.getCurrentUser() : null;
    const isSelf = !!(me && me.uid && me.uid === userObj.uid);

    const drawOther = () => {
      if (!activeOtherProfileUser || activeOtherProfileUser.uid !== userObj.uid) return;
      if (otherOrbitCtrl) { otherOrbitCtrl.stop(); otherOrbitCtrl = null; }
      const uPosts = posts.filter(p => p.authorUid === userObj.uid);
      const isFollowing = !!(me && me.uid && otherFollowStats.followerUids && otherFollowStats.followerUids.includes(me.uid));
      const followBtnHtml = !isSelf
        ? `<button type="button" class="exp-follow-btn${isFollowing ? " following" : ""}" data-follow-toggle="1">${isFollowing ? "Gefolgt" : "Folgen"}</button>`
        : "";
      const archived = allStories.filter(s => s.authorUid === userObj.uid);
      const combinedHl = otherHighlights.length ? otherHighlights : archived;

      slot.innerHTML = buildProfilePanelHtml({
        prefix: "expOu",
        user: userObj,
        posts: uPosts,
        followersCount: otherFollowStats.followersCount,
        followingCount: otherFollowStats.followingCount,
        showFriendsStat: false,
        highlights: combinedHl,
        highlightsOpen: otherHighlightsOpen,
        editableBio: false,
        isBellActive: otherFirstPostBell,
        followButtonHtml: followBtnHtml
      });

      slot.querySelector("[data-follow-toggle]")?.addEventListener("click", async () => {
        if (!me || me.isGuest || !global.FKCloud) { toast("Für Gäste nicht verfügbar."); return; }
        await global.FKCloud.toggleExperienceFollow(me.uid, userObj.uid).catch(() => {});
      });

      otherOrbitCtrl = wireProfilePanelEvents(slot, {
        prefix: "expOu",
        user: userObj,
        posts: uPosts,
        highlights: combinedHl,
        editableBio: false,
        isBellActive: otherFirstPostBell,
        onToggleHighlights: () => { otherHighlightsOpen = !otherHighlightsOpen; drawOther(); },
        onBellChanged: next => { otherFirstPostBell = next; drawOther(); }
      });
    };

    drawOther();
    if (bridge && bridge.isCloudConnected() && global.FKCloud && userObj.uid) {
      if (global.FKCloud.subscribeExperienceFollows) {
        otherUnsubs.push(global.FKCloud.subscribeExperienceFollows(userObj.uid, st => {
          otherFollowStats = st || otherFollowStats;
          drawOther();
        }));
      }
      if (global.FKCloud.subscribeExperienceHighlights) {
        otherUnsubs.push(global.FKCloud.subscribeExperienceHighlights(userObj.uid, list => {
          otherHighlights = Array.isArray(list) ? list : [];
          drawOther();
        }));
      }
      if (me && me.uid && global.FKCloud.subscribeFirstPostAlert) {
        otherUnsubs.push(global.FKCloud.subscribeFirstPostAlert(me.uid, userObj.uid, act => {
          otherFirstPostBell = !!act;
          drawOther();
        }));
      }
    }
  }

  function stopOtherProfile() {
    if (otherOrbitCtrl) { otherOrbitCtrl.stop(); otherOrbitCtrl = null; }
    otherUnsubs.forEach(fn => { try { fn(); } catch (_) {} });
    otherUnsubs = [];
    activeOtherProfileUser = null;
  }

  function stopSubscriptions() {
    clearTimeout(momentsIdleTimer);
    if (myOrbitCtrl) { myOrbitCtrl.stop(); myOrbitCtrl = null; }
    stopOtherProfile();
    activeUnsubs.forEach(fn => { try { fn(); } catch (_) {} });
    activeUnsubs = [];
  }

  function startCloudSubscriptions(user) {
    stopSubscriptions();
    posts = [];
    activeStories = [];
    allStories = [];
    myFollowStats = { followersCount: 0, followingCount: 0, followingUids: [] };
    myHighlights = [];
    myFirstPostBell = false;

    if (!bridge || !bridge.isCloudConnected() || !global.FKCloud) {
      renderHeaderAndBar();
      renderStories();
      renderActiveTab();
      return;
    }
    if (global.FKCloud.subscribeExperiencePosts) {
      activeUnsubs.push(global.FKCloud.subscribeExperiencePosts(list => {
        posts = Array.isArray(list) ? list : [];
        if (activeTab !== "mine" || document.getElementById("community")?.classList.contains("on")) {
          renderActiveTab();
        }
        if (activeOtherProfileUser && document.getElementById("p-other-user")?.classList.contains("on")) {
          renderOtherUserExperience(activeOtherProfileUser);
        }
      }, 60));
    }
    if (global.FKCloud.subscribeExperienceStories) {
      activeUnsubs.push(global.FKCloud.subscribeExperienceStories(res => {
        activeStories = (res && res.activeStories) || [];
        allStories = (res && res.allStories) || [];
        renderStories();
        if (activeTab === "mine") renderActiveTab();
      }));
    }
    if (user && !user.isGuest && user.uid) {
      if (global.FKCloud.subscribeExperienceFollows) {
        activeUnsubs.push(global.FKCloud.subscribeExperienceFollows(user.uid, st => {
          myFollowStats = st || myFollowStats;
          if (activeTab === "mine") renderActiveTab();
        }));
      }
      if (global.FKCloud.subscribeExperienceHighlights) {
        activeUnsubs.push(global.FKCloud.subscribeExperienceHighlights(user.uid, list => {
          myHighlights = Array.isArray(list) ? list : [];
          if (activeTab === "mine") renderActiveTab();
        }));
      }
      if (global.FKCloud.subscribeFirstPostAlert) {
        activeUnsubs.push(global.FKCloud.subscribeFirstPostAlert(user.uid, user.uid, act => {
          myFirstPostBell = !!act;
          if (activeTab === "mine") renderActiveTab();
        }));
      }
    }
    renderHeaderAndBar();
    renderStories();
    renderActiveTab();
  }

  function init(cfg) {
    bridge = cfg || {};
    document.getElementById("llExpOwnStory")?.addEventListener("click", openStoryCreateModal);
    document.getElementById("btnExpSearch")?.addEventListener("click", () => bridge.openUserSearch && bridge.openUserSearch(""));
    document.getElementById("btnExpLeftBarEye")?.addEventListener("click", () => {
      leftBarCollapsed = !leftBarCollapsed;
      renderHeaderAndBar();
    });
    document.querySelectorAll("[data-exp-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        activeTab = btn.getAttribute("data-exp-tab") || "moments";
        renderHeaderAndBar();
        renderActiveTab();
      });
    });
    document.getElementById("btnExpCreatePost")?.addEventListener("click", openPostComposeFlow);
    document.getElementById("tileMap")?.addEventListener("click", () => bridge.openMapBlockedModal && bridge.openMapBlockedModal());
    document.getElementById("tileMessages")?.addEventListener("click", () => bridge.openMessagesPage && bridge.openMessagesPage());
    renderHeaderAndBar();
    renderStories();
    renderActiveTab();
  }

  global.FKWebAppExperience = {
    init,
    startCloudSubscriptions,
    stopSubscriptions,
    render() { renderHeaderAndBar(); renderStories(); renderActiveTab(); },
    onProfileUpdated() { renderHeaderAndBar(); if (activeTab === "mine") renderActiveTab(); },
    renderOtherUserExperience,
    stopOtherProfile
  };
})(window);
