/**
 * FitnessKind Cloud Bridge (Firebase Firestore)
 * Schema 100% kompatibel mit FitnessKindV6 (Projekt: fitnessapp-c2e81).
 *
 * WICHTIG: Kein API-Key im Quellcode!
 * Der API-Key wird ausschließlich aus der gitignored Datei `cloud-config.local.js`
 * (window.FITNESSKIND_CLOUD_CONFIG) oder optional aus dem lokalen Gerätespeicher geladen.
 */
(function (global) {
  "use strict";

  const DEFAULT_PROJECT_META = {
    authDomain: "fitnessapp-c2e81.firebaseapp.com",
    projectId: "fitnessapp-c2e81",
    storageBucket: "fitnessapp-c2e81.firebasestorage.app",
    messagingSenderId: "528142173067",
    appId: "1:528142173067:web:fitnesskind-webapp"
  };

  let db = null;
  let storage = null;
  let status = "uninitialized";
  let lastError = null;
  let activeUnsubs = [];
  const TICKET_AUTO_CLOSE_MS = 48 * 60 * 60 * 1000;
  const TICKET_AUTO_CLOSE_REASON = "auto_inactivity_48h";
  const TICKET_AUTO_CLOSE_ACTOR = "Auto-Schließung (48 Std. Inaktivität)";
  const autoClosingTicketIds = new Set();
  const MAIL_SERVICE_URL = "http://localhost:8765";
  const dispatchingOutboxIds = new Set();
  let unsubEmailOutboxDispatcher = null;
  let emailOutboxRetryTimer = null;
  let cachedPendingOutboxDocs = [];
  let cachedMailCloudConfig = null;
  let activeAdminUid = "";

  function getCurrentAuthUid() {
    try {
      const u = global.firebase && typeof global.firebase.auth === "function" && global.firebase.auth().currentUser;
      if (u && u.uid) return String(u.uid);
    } catch (_) {}
    return String(activeAdminUid || "");
  }

  function classifyMailMessage(from, subject, snippet, labels) {
    const f = String(from || "");
    const text = `${f} ${subject || ""} ${snippet || ""}`.toLowerCase();
    const addr = ((f.match(/<([^>]+)>/) || [null, f])[1] || "").toLowerCase();
    if (Array.isArray(labels) && labels.includes("SPAM")) return "spam";
    if (/no[-_.]?reply|noreply|do[-_.]?not[-_.]?reply|nicht[-_.]?antworten/.test(addr)) return "noreply";
    if (/gewinnspiel|gewonnen|glueckwunsch.*preis|preis gewonnen|lotterie|jackpot|casino|wetten/.test(text)) return "gewinnspiel";
    if (/newsletter|abbestellen|unsubscribe|im browser ansehen|view in browser/.test(text)) return "newsletter";
    if (/^[a-z0-9]{16,}@/.test(addr) || /(mailer|bulk|marketing|promo|angebot|sale|rabatt|gutschein)/.test(addr)) return "newsletter";
    return "kunde";
  }

  function extractGmailHeader(headers, name) {
    const target = String(name || "").toLowerCase();
    const h = (Array.isArray(headers) ? headers : []).find(x => String(x && x.name || "").toLowerCase() === target);
    return h ? String(h.value || "") : "";
  }

  function decodeBase64UrlToUint8(data) {
    const norm = String(data || "").replace(/-/g, "+").replace(/_/g, "/");
    const pad = norm.length % 4 === 0 ? "" : "=".repeat(4 - (norm.length % 4));
    const bin = atob(norm + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function decodeBase64UrlUtf8(data) {
    try {
      const bytes = decodeBase64UrlToUint8(data);
      return typeof TextDecoder !== "undefined"
        ? new TextDecoder("utf-8").decode(bytes)
        : decodeURIComponent(escape(String.fromCharCode.apply(null, bytes)));
    } catch (_) {
      return "";
    }
  }

  function encodeBase64Utf8(str, urlSafe) {
    const txt = String(str == null ? "" : str);
    let bytes;
    if (typeof TextEncoder !== "undefined") {
      bytes = new TextEncoder().encode(txt);
    } else {
      const utf8 = unescape(encodeURIComponent(txt));
      bytes = new Uint8Array(utf8.length);
      for (let i = 0; i < utf8.length; i++) bytes[i] = utf8.charCodeAt(i);
    }
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    const b64 = btoa(bin);
    return urlSafe ? b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : b64;
  }

  function stripMimeBreaks(val) {
    return String(val == null ? "" : val).replace(/[\r\n]+/g, " ").trim();
  }

  function encodeMimeSubjectB64(subject) {
    const clean = stripMimeBreaks(subject || "Kundenservice");
    if (/^[\x20-\x7E]*$/.test(clean)) return clean;
    return `=?UTF-8?B?${encodeBase64Utf8(clean, false)}?=`;
  }

  function loadGoogleGsiScript() {
    if (global.google && global.google.accounts && global.google.accounts.oauth2) {
      return Promise.resolve(global.google);
    }
    if (global._fkGsiLoadPromise) return global._fkGsiLoadPromise;
    global._fkGsiLoadPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.defer = true;
      s.onload = () => {
        if (global.google && global.google.accounts && global.google.accounts.oauth2) resolve(global.google);
        else reject(new Error("Google OAuth-Client konnte nicht initialisiert werden."));
      };
      s.onerror = () => {
        global._fkGsiLoadPromise = null;
        reject(new Error("Google Identity Services konnte nicht geladen werden (Internetverbindung prüfen)."));
      };
      document.head.appendChild(s);
    });
    return global._fkGsiLoadPromise;
  }

  function cleanCredentialInput(val) {
    return String(val == null ? "" : val).trim().replace(/^["']+|["']+$/g, "").trim();
  }

  function validateGoogleOAuthInputs(opts) {
    const o = opts || {};
    const cid = cleanCredentialInput(o.clientId);
    const csec = cleanCredentialInput(o.clientSecret);
    const rt = cleanCredentialInput(o.refreshToken);
    if (!cid) {
      throw new Error("Bitte Google Client-ID eingeben.");
    }
    if (/^GOCSPX-/i.test(cid) || /\.apps\.googleusercontent\.com$/i.test(csec)) {
      throw new Error("Client-ID und Client-Secret sind vertauscht: Die Client-ID endet auf .apps.googleusercontent.com, das Client-Secret beginnt mit GOCSPX-.");
    }
    if (!/\.apps\.googleusercontent\.com$/i.test(cid)) {
      throw new Error("Ungültiges Format der Google Client-ID: Sie muss auf .apps.googleusercontent.com enden (aus Google Cloud Console → Anmeldedaten → OAuth-2.0-Client-IDs).");
    }
    if (o.requireSecret && !csec) {
      throw new Error("Bitte Google Client-Secret eingeben.");
    }
    if (rt) {
      if (/\s/.test(rt)) {
        throw new Error("Der Refresh-Token enthält Leerzeichen oder Zeilenumbrüche – bitte ohne Leerzeichen einfügen oder das Feld leer lassen.");
      }
      if (/^ya29\./i.test(rt)) {
        throw new Error("Das eingefügte Feld ist ein kurzlebiger Access-Token (ya29....), kein Refresh-Token. Lass das Feld „Refresh-Token“ am besten leer und klicke auf „In Cloud speichern & verbinden“.");
      }
      if (/^4\/0/i.test(rt)) {
        throw new Error("Das eingefügte Feld ist ein einmaliger Autorisierungscode (4/0...), kein Refresh-Token. Lass das Feld „Refresh-Token“ leer – der dauerhafte Token wird beim Google-Login automatisch geholt.");
      }
      if (/^GOCSPX-/i.test(rt)) {
        throw new Error("Im Feld „Refresh-Token“ wurde ein Client-Secret eingefügt. Lass das Feld „Refresh-Token“ leer, wenn du dich direkt über Google anmelden möchtest.");
      }
    }
    return { clientId: cid, clientSecret: csec, refreshToken: rt };
  }

  function formatGoogleOAuthError(status, data, context) {
    const payload = data && typeof data === "object" ? data : {};
    const code = String(payload.error || "").trim().toLowerCase();
    const desc = String(payload.error_description || payload.message || "").trim();
    const ctx = String(context || "").trim().toLowerCase();
    const origin = (global.location && /^https?:$/i.test(String(global.location.protocol || "")) && global.location.origin)
      ? String(global.location.origin)
      : "";

    if (code === "invalid_grant" && ctx === "refresh_token") {
      return "Google hat den Refresh-Token abgelehnt (invalid_grant): Token ist abgelaufen, widerrufen oder gehört zu einer anderen Client-ID/Client-Secret. Lass das Feld „Refresh-Token“ leer und melde dich per „In Cloud speichern & verbinden“ neu an.";
    }
    if (code === "invalid_grant" && ctx === "authorization_code") {
      return "Google hat den Anmeldecode abgelehnt (invalid_grant): Code abgelaufen/bereits verwendet oder OAuth-Client falsch konfiguriert. Prüfe in der Google Cloud Console, dass der OAuth-Client vom Typ „Webanwendung“ ist" +
        (origin
          ? ` und „${origin}“ unter „Autorisierte JavaScript-Quellen“ eingetragen ist.`
          : " und die aktuelle Adresse unter „Autorisierte JavaScript-Quellen“ eingetragen ist.");
    }
    if (code === "invalid_grant") {
      return "Google hat die Autorisierung abgelehnt (invalid_grant): Token oder Code ist ungültig bzw. gehört nicht zu diesem OAuth-Client. Bitte Eingaben prüfen oder ohne Refresh-Token neu anmelden.";
    }
    if (code === "redirect_uri_mismatch" || code === "origin_mismatch") {
      return `Weiterleitungs- bzw. Herkunfts-URL nicht freigegeben (${code}): Trage in der Google Cloud Console beim OAuth-Web-Client` +
        (origin
          ? ` unter „Autorisierte JavaScript-Quellen“ exakt „${origin}“ ein.`
          : " deine aktuelle Browser-Adresse unter „Autorisierte JavaScript-Quellen“ ein.");
    }
    if (code === "invalid_client" || code === "unauthorized_client") {
      return `Google Client-ID oder Client-Secret ungültig (${code}): Prüfe, dass beide Werte ohne Leerzeichen exakt vom selben OAuth-Client (Typ „Webanwendung“) kopiert wurden.`;
    }
    if (code === "access_denied") {
      return "Google-Zugriff verweigert (access_denied): Anmeldung abgebrochen oder diese E-Mail-Adresse ist in der Google Cloud Console unter „OAuth-Zustimmungsbildschirm → Testnutzer“ noch nicht freigegeben.";
    }
    if (code === "invalid_request") {
      const cleanDesc = desc && !/^bad request$/i.test(desc) ? `: ${desc}` : "";
      return `Ungültige Google-OAuth-Anfrage (invalid_request${cleanDesc}). Bitte Client-ID, Client-Secret und Redirect-/JavaScript-Quellen prüfen.`;
    }
    const meaningfulDesc = desc && !/^bad request$/i.test(desc) ? desc : "";
    const statusLabel = status ? `HTTP ${status}` : "OAuth-Fehler";
    if (code && meaningfulDesc) {
      return `Google-Anmeldung fehlgeschlagen (${code} · ${statusLabel}): ${meaningfulDesc}`;
    }
    if (code) {
      return `Google-Anmeldung fehlgeschlagen (${code} · ${statusLabel}): Prüfe Client-ID, Client-Secret, Typ „Webanwendung“ und freigegebene Herkunfts-URLs.`;
    }
    if (meaningfulDesc) {
      return `Google-Anmeldung fehlgeschlagen (${statusLabel}): ${meaningfulDesc}`;
    }
    return `Google-Anmeldung fehlgeschlagen (${statusLabel}): Google hat die Anfrage abgewiesen – prüfe Client-ID, Client-Secret und unter „Autorisierte JavaScript-Quellen“ freigegebene Herkunft.`;
  }

  function getDefaultMailCloudFunctionUrl() {
    return `https://europe-west3-${DEFAULT_PROJECT_META.projectId}.cloudfunctions.net/mailGateway`;
  }

  function getMailCloudFunctionUrl(cfg) {
    const custom = cfg && cfg.cloudFunctionUrl ? String(cfg.cloudFunctionUrl || "").trim() : "";
    return custom || getDefaultMailCloudFunctionUrl();
  }

  function isImapCloudConfig(cfg) {
    if (!cfg || typeof cfg !== "object") return false;
    const am = String(cfg.authMode || "").trim().toLowerCase();
    if (am === "imap_smtp") return true;
    if (am === "oauth_google") return false;
    const pid = String(cfg.providerId || cfg.provider || "").trim().toLowerCase();
    return !!(pid && pid !== "gmail" && pid !== "googleworkspace" && cfg.imapHost);
  }

  function resolveActiveAdminId() {
    if (activeAdminUid) return activeAdminUid;
    try {
      return String(global.localStorage?.getItem("fk_active_admin_uid") || "").trim();
    } catch (_) {
      return "";
    }
  }

  // ---- Pure-JS SHA-256 Fallback (funktioniert auch auf file:// oder HTTP, identisch zu SecurityHelper.kt) ----
  function sha256Fallback(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const maxWord = Math.pow(2, 32);
    let result = "";
    const words = [];
    const asciiBitLength = ascii.length * 8;
    let hash = (sha256Fallback.h = sha256Fallback.h || []);
    const k = (sha256Fallback.k = sha256Fallback.k || []);
    let primeCounter = k.length;

    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    ascii += "\x80";
    while ((ascii.length % 64) - 56) ascii += "\x00";
    for (let i = 0; i < ascii.length; i++) {
      const j = ascii.charCodeAt(i);
      if (j >> 8) return "";
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;

    const H = hash.slice(0, 8);
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16));
      const oldHash = H.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = H[0], e = H[4];
        const temp1 =
          H[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & H[5]) ^ (~e & H[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & H[1]) ^ (a & H[2]) ^ (H[1] & H[2]));
        H.unshift((temp1 + temp2) | 0);
        H[4] = (H[4] + temp1) | 0;
        H.pop();
      }
      for (let i = 0; i < 8; i++) H[i] = (H[i] + oldHash[i]) | 0;
    }

    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (H[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  function toUtf8BytesString(str) {
    return unescape(encodeURIComponent(str));
  }

  async function hashPassword(password) {
    try {
      if (global.crypto && global.crypto.subtle) {
        const data = new TextEncoder().encode(password);
        const buf = await global.crypto.subtle.digest("SHA-256", data);
        return Array.from(new Uint8Array(buf))
          .map(b => b.toString(16).padStart(2, "0"))
          .join("");
      }
    } catch (_) {}
    return sha256Fallback(toUtf8BytesString(password));
  }

  function resolveConfig() {
    const fileCfg = global.FITNESSKIND_CLOUD_CONFIG;
    if (fileCfg && fileCfg.apiKey && fileCfg.apiKey !== "YOUR_FIREBASE_WEB_API_KEY") {
      return Object.assign({}, DEFAULT_PROJECT_META, fileCfg);
    }
    try {
      const storedKey = sessionStorage.getItem("fk_cloud_api_key") || localStorage.getItem("fk_cloud_api_key");
      if (storedKey && storedKey.trim().length > 10) {
        return Object.assign({}, DEFAULT_PROJECT_META, { apiKey: storedKey.trim() });
      }
    } catch (_) {}
    return null;
  }

  function init() {
    if (db) return true;
    const cfg = resolveConfig();
    if (!cfg) {
      status = "missing_key";
      lastError = "Kein Cloud-API-Key gefunden (cloud-config.local.js fehlt).";
      return false;
    }
    if (typeof global.firebase === "undefined" || !global.firebase.firestore) {
      status = "sdk_offline";
      lastError = "Firebase SDK konnte nicht geladen werden (offline?).";
      return false;
    }
    try {
      const app = global.firebase.apps && global.firebase.apps.length
        ? global.firebase.apps[0]
        : global.firebase.initializeApp(cfg);
      db = app.firestore();
      try {
        storage = typeof app.storage === "function" ? app.storage() : null;
      } catch (_) {
        storage = null;
      }
      status = "connected";
      lastError = null;
      return true;
    } catch (e) {
      status = "error";
      lastError = e && e.message ? e.message : String(e);
      return false;
    }
  }

  function clearListeners() {
    activeUnsubs.forEach(fn => {
      try { if (typeof fn === "function") fn(); } catch (_) {}
    });
    activeUnsubs = [];
  }

  function trackUnsub(fn) {
    if (typeof fn === "function") activeUnsubs.push(fn);
    return fn;
  }

  // ---- Mapping: FitnessKindV6 UserProfile <-> WebApp User ----
  function formatMemberSince(ts) {
    if (!ts) return "—";
    const ms = typeof ts === "number" ? ts : (ts && ts.toMillis ? ts.toMillis() : 0);
    if (!ms) return "—";
    return new Date(ms).toLocaleDateString("de-DE", { day: "2-digit", month: "long", year: "2-digit" });
  }

  // Vier Stufen: member (Mitglied), prospect (Interessent), guest (Gast) und
  // former_member (Interessent (ehemalig)). former_member ist NUR aus member
  // erreichbar (Vertragsende), niemals durch Registrierung und niemals aus
  // prospect/guest. Von former_member geht es maximal zurück auf member.
  const VALID_ACCOUNT_STATUSES = ["member", "prospect", "guest", "former_member"];

  function normalizeAccountStatus(val) {
    const s = String(val || "").trim().toLowerCase();
    return VALID_ACCOUNT_STATUSES.indexOf(s) >= 0 ? s : null;
  }

  function buildAccountStatusFields(status, updatedBy, nowMs) {
    const st = normalizeAccountStatus(status) || "prospect";
    const ts = Number(nowMs || Date.now());
    const by = String(updatedBy || "webtool_admin");
    if (st === "member") {
      return {
        accountStatus: "member",
        accountStatusUpdatedAt: ts,
        accountStatusUpdatedBy: by,
        isMember: true,
        isGuest: false,
        userLabel: "First_Level User"
      };
    }
    if (st === "former_member") {
      return {
        accountStatus: "former_member",
        accountStatusUpdatedAt: ts,
        accountStatusUpdatedBy: by,
        isMember: false,
        isGuest: false,
        userLabel: "Interessent (ehemalig)"
      };
    }
    if (st === "guest") {
      return {
        accountStatus: "guest",
        accountStatusUpdatedAt: ts,
        accountStatusUpdatedBy: by,
        isMember: false,
        isGuest: true,
        userLabel: "Gast"
      };
    }
    return {
      accountStatus: "prospect",
      accountStatusUpdatedAt: ts,
      accountStatusUpdatedBy: by,
      isMember: false,
      isGuest: false,
      userLabel: "Second_Stage User"
    };
  }

  function mapFirestoreUser(docId, data) {
    if (!data) return null;
    const uid = data.uid || docId;
    const saveUsername = (data.save_username || "").trim().toLowerCase();
    const viewUsername = data.view_username || data.profileName || saveUsername || "Nutzer";
    const rawTier = data.membershipTier || data.contract || data.tariff || data.membershipName || "";
    const tierStr = String(rawTier).trim();
    const cleanTier = (tierStr.toLowerCase() === "vorname" || tierStr.toLowerCase() === "kein vertrag") ? "" : tierStr;
    const durRaw = data.contractDurationMonths != null ? data.contractDurationMonths : data.minDuration;
    const durNum = (durRaw != null && durRaw !== "" && !isNaN(Number(durRaw)) && Number(durRaw) > 0)
      ? Number(durRaw)
      : null;

    // Verbindliche Regel: Status kommt AUSSCHLIESSLICH aus accountStatus (keine Heuristik!)
    const validStatus = normalizeAccountStatus(data.accountStatus);
    const needsAccountStatusMigration = !validStatus;
    const accountStatus = validStatus || "prospect";
    const isMember = accountStatus === "member";
    const isGuest = accountStatus === "guest";
    const derivedUserLabel = isMember ? "First_Level User" : (isGuest ? "Gast" : (accountStatus === "former_member" ? "Interessent (ehemalig)" : "Second_Stage User"));
    const hasConflict = !!data.accountStatusConflict || needsAccountStatusMigration;
    const conflictReason = String(data.accountStatusConflictReason || "").trim()
      || (needsAccountStatusMigration ? "Noch nicht migriert (accountStatus fehlt)" : "");

    return {
      uid: uid,
      docId: docId,
      save_username: saveUsername,
      view_username: viewUsername,
      profileName: data.profileName || viewUsername,
      firstName: data.firstName || "",
      lastName: data.lastName || "",
      birthDate: data.birthDate || "",
      isMinor: !!data.isMinor,
      guardianFirstName: data.guardianFirstName || "",
      guardianLastName: data.guardianLastName || "",
      guardianGender: data.guardianGender || "keine Angabe",
      gender: data.gender || "keine Angabe",
      city: data.city || "",
      zipCode: data.zipCode || "",
      street: data.street || "",
      houseNumber: data.houseNumber || "",
      email: data.email || "",
      phoneMobile: data.phoneMobile || "",
      phoneLandline: data.phoneLandline || "",
      accountHolder: data.accountHolder || "",
      iban: data.iban || "",
      bic: data.bic || "",
      profilePicUrl: data.profilePicUrl || "default",
      photoUpdatedAt: Number(data.photoUpdatedAt || 0),
      internalPhotoUrl: data.internalPhotoUrl || "",
      bio: data.bio || "",
      instagram: data.instagram || "",
      tiktok: data.tiktok || "",
      xPlatform: data.xPlatform || "",
      kundenserviceEmailCopy: !!data.kundenserviceEmailCopy,
      statusList: Array.isArray(data.statusList) ? data.statusList.map(String) : [],
      studios: Array.isArray(data.studios) ? data.studios.map(String) : [],
      showOnMap: !!data.showOnMap,
      accountStatus: accountStatus,
      accountStatusUpdatedAt: Number(data.accountStatusUpdatedAt || 0),
      accountStatusUpdatedBy: String(data.accountStatusUpdatedBy || ""),
      accountStatusConflict: hasConflict,
      accountStatusConflictReason: conflictReason,
      needsAccountStatusMigration: needsAccountStatusMigration,
      isMember: isMember,
      isGuest: isGuest,
      isAdmin: !!data.isAdmin,
      isServiceAccount: !!data.isServiceAccount,
      isVerified: !!data.isVerified,
      userLabel: derivedUserLabel,
      isDiscoverable: data.isDiscoverable !== false,
      isOnline: !!data.isOnline,
      showStatus: data.showStatus !== false,
      favStudio: data.favoriteStudio || data.currentStudio || (Array.isArray(data.studios) && data.studios[0]) || "Bergheim",
      favoriteStudio: data.favoriteStudio || "",
      currentStudio: data.currentStudio || "",
      contract: cleanTier || (isMember ? "Mitgliedschaft aktiv" : (isGuest ? "Gastzugang" : "Kein Vertrag (Interessent)")),
      membershipTier: cleanTier,
      membershipPrice: Number(data.membershipPrice || 0),
      contractDurationMonths: durNum,
      starterPackagePrice: Number(data.starterPackagePrice || 0),
      discountedMonthsCount: Number(data.discountedMonthsCount || 0),
      discountedPrice: Number(data.discountedPrice || 0),
      isDiscountAtStart: data.isDiscountAtStart !== undefined ? !!data.isDiscountAtStart : true,
      membershipServices: data.membershipServices || "",
      contractAcceptedAt: Number(data.contractAcceptedAt || 0),
      createdAt: Number(data.createdAt || data.account_since_date || data.contractAcceptedAt || 0),
      memberSince: formatMemberSince(data.contractAcceptedAt || data.account_since_date || data.createdAt),
      ownTrainingPlans: Array.isArray(data.ownTrainingPlans) ? data.ownTrainingPlans.map(String) : [],
      savedTrainingPlans: Array.isArray(data.savedTrainingPlans) ? data.savedTrainingPlans.map(String) : [],
      subscribedTrainingPlans: Array.isArray(data.subscribedTrainingPlans) ? data.subscribedTrainingPlans.map(String) : [],
      friendCount: data.friendCount || 0,
      // Community-Metadaten (wer mit wem befreundet / in welchen Gruppen).
      // Bewusst KEINE Chat-Inhalte: Mitlesen privater Nachrichten ist tabu.
      friendIds: Array.isArray(data.friendIds) ? data.friendIds.map(String)
        : (Array.isArray(data.friends) ? data.friends.map(f => String((f && (f.uid || f.id)) || f)) : []),
      groupIds: Array.isArray(data.groupIds) ? data.groupIds.map(String)
        : (Array.isArray(data.groups) ? data.groups.map(g => String((g && (g.id || g.name)) || g)) : []),
      // CrownBot nur als Nutzungs-Metadaten, niemals Verlauf/Inhalte
      // (kann Gesundheitsdaten enthalten, Art. 9 DSGVO).
      crownBotSessionsTotal: Number(data.crownBotSessionsTotal || 0),
      lastLoginAt: Number(data.lastLoginAt || data.lastLogin || 0),
      checkInsTotal: data.checkInsTotal || 0,
      bitme: data.bitMeConfig && typeof data.bitMeConfig === "object"
        ? Object.assign({
            selectedStandardModel: "m1",
            isPersonalized: false,
            skinColor: 0xFFFFDBAC,
            hairColor: 0xFF4E342E,
            skin: "#ffdbac",
            shirt: "#e11",
            crown: false
          }, data.bitMeConfig)
        : {
            selectedStandardModel: "m1",
            isPersonalized: false,
            skinColor: 0xFFFFDBAC,
            hairColor: 0xFF4E342E,
            skin: "#ffdbac",
            shirt: "#e11",
            crown: false
          },
      startDate: data.startDate || "",
      earliestTermination: data.earliestTermination || "",
      termReason: data.termReason || "",
      openPayments: Number(data.openPayments || 0),
      lastCheckIn: Number(data.lastCheckIn || 0),
      checkInQrCode: String(data.checkInQrCode || ""),
      checkInQrUpdatedAt: Number(data.checkInQrUpdatedAt || 0),
      chipUid: String(data.chipUid || ""),
      chipUidNormalized: String(data.chipUidNormalized || ""),
      chipType: String(data.chipType || "card"),
      chipStatus: String(data.chipStatus || (data.chipUid ? "active" : "none")),
      chipNote: String(data.chipNote || ""),
      chipUpdatedAt: Number(data.chipUpdatedAt || 0),
      chipUpdatedBy: String(data.chipUpdatedBy || ""),
      sepaStatus: String(data.sepaStatus || "nicht_eingerichtet"),
      sepaIbanLast4: String(data.sepaIbanLast4 || ""),
      sepaMandateRef: String(data.sepaMandateRef || ""),
      telegramChatId: String(data.telegramChatId || ""),
      telegramLinkCode: String(data.telegramLinkCode || ""),
      whatsappPhone: String(data.whatsappPhone || ""),
      webtoolBookings: Array.isArray(data.webtoolBookings) ? data.webtoolBookings : null,
      webtoolPayments: Array.isArray(data.webtoolPayments) ? data.webtoolPayments : null,
      isBlocked: !!data.isBlocked,
      adminNotes: data.adminNotes || "",
      userCategory: data.userCategory || "kunde",
      bitMeProfile: (data.bitMeProfile && typeof data.bitMeProfile === "object") ? data.bitMeProfile : null,
      bitMeImageUrl: String(data.bitMeImageUrl || ""),
      bitMeImagePath: String(data.bitMeImagePath || ""),
      useBitMeAvatar: !!data.useBitMeAvatar,
      bitMeUpdatedAt: Number(data.bitMeUpdatedAt || 0),
      profileDisplayMode: (data.profileDisplayMode === "photo" || data.profileDisplayMode === "bitme" || data.profileDisplayMode === "flip")
        ? data.profileDisplayMode
        : "",
      profileDisplayModeUpdatedAt: Number(data.profileDisplayModeUpdatedAt || 0),
      isStayLoggedIn: true,
      isCloud: true
    };
  }

  const LATIN_NAME_REGEX = /^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u1E00-\u1EFF]+$/;

  function isLatinNameOnly(val) {
    return LATIN_NAME_REGEX.test(String(val == null ? "" : val).trim());
  }

  function normalizePersonnelNumber(raw) {
    return String(raw == null ? "" : raw).trim().toLowerCase();
  }

  function formatPersonnelNumber(num) {
    const n = Math.max(1, Math.floor(Number(num) || 1));
    return String(n).padStart(4, "0");
  }

  function parsePersonnelNumeric(raw) {
    const s = String(raw == null ? "" : raw).trim();
    if (!/^\d+$/.test(s)) return 0;
    const n = parseInt(s, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function capitalizeFirst(raw) {
    const s = String(raw == null ? "" : raw).trim();
    return s ? (s.charAt(0).toUpperCase() + s.slice(1)) : "";
  }

  const REQUIRED_STAFF_CATEGORY_DEFS = [
    { key: "studioleitung", label: "Studioleitung" },
    { key: "trainer", label: "Trainer" },
    { key: "redakteur", label: "Redakteur / Marketing" },
    { key: "kundenservice", label: "Kundenservice" },
    { key: "empfang", label: "Empfang & Service" }
  ];

  function slugifyLoginPart(raw) {
    return String(raw == null ? "" : raw)
      .trim()
      .toLowerCase()
      .replace(/ä/g, "ae")
      .replace(/ö/g, "oe")
      .replace(/ü/g, "ue")
      .replace(/ß/g, "ss")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");
  }

  function extractStaffLastName(explicitLast, fullName) {
    const direct = String(explicitLast || "").trim();
    if (direct && direct.toLowerCase() !== "kundenservice") return direct;
    const cleanFull = String(fullName || "").trim();
    if (!cleanFull || cleanFull.toLowerCase() === "kundenservice") return "";
    const parts = cleanFull.split(/\s+/).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : "";
  }

  function isDsgvoRetentionMessageText(rawText) {
    const s = String(rawText || "");
    if (!s) return false;
    if (/datenschutzgrundverordnung/i.test(s)) return true;
    return /dsgvo/i.test(s) && /(gespeichert|speichern|aufbewahr|pflicht|nicht\s+l[oö]sch|gesetzlich)/i.test(s);
  }

  function mapWebToolAdminDoc(docId, d) {
    if (!d) return null;
    const role = d.role === "staff" ? "staff" : "studio_admin";
    const isAdmin = role === "studio_admin" || !!d.isAdmin;
    const cats = Array.isArray(d.categories) ? d.categories : [];
    const catsLower = cats.map(c => String(c || "").trim().toLowerCase());
    const defaultPerms = isAdmin
      ? { webapp: true, inhalte: true, webseite: true, kunden: true, intern: true, chat: true, finanzen: true }
      : { webapp: true, inhalte: true, webseite: false, kunden: true, intern: false, chat: catsLower.includes("kundenservice"), finanzen: false };
    const perms = (d.permissions && typeof d.permissions === "object")
      ? Object.assign({}, defaultPerms, d.permissions)
      : defaultPerms;
    const backupCats = Array.isArray(d.backupCategories) ? d.backupCategories : [];
    const rawSaveUser = String(d.save_username || "").trim().toLowerCase();
    const isKeineOnly = cats.length > 0 && cats.every(c => String(c || "").trim().toLowerCase() === "keine");
    const rawLoginId = (isKeineOnly && !rawSaveUser) ? "" : (String(d.loginId || "").trim() || rawSaveUser);
    return {
      docId: docId,
      uid: d.uid || docId,
      view_username: d.view_username || d.profileName || d.email || "Nutzer",
      profileName: d.profileName || d.view_username || d.email || "Nutzer",
      save_username: rawSaveUser,
      loginId: rawLoginId,
      firstName: d.firstName || "",
      lastName: d.lastName || "",
      personnelNumber: d.personnelNumber || "",
      email: d.email || "",
      phone: d.phone || "",
      phoneLandline: d.phoneLandline || "",
      role: role,
      staffTitle: d.staffTitle || (role === "studio_admin" ? "Administrator" : "Mitarbeiter"),
      studio: d.studio || "Alle Studios",
      isAdmin: isAdmin,
      isWebToolAdmin: true,
      verified: !!d.verified,
      isBlocked: !!d.isBlocked,
      permissions: perms,
      categories: cats,
      backupCategories: backupCats,
      notes: d.notes || "",
      profilePicUrl: d.profilePicUrl || "default",
      photoUpdatedAt: Number(d.photoUpdatedAt || 0),
      lastCheckIn: Number(d.lastCheckIn || 0),
      checkInQrCode: String(d.checkInQrCode || ""),
      checkInQrUpdatedAt: Number(d.checkInQrUpdatedAt || 0),
      chipUid: String(d.chipUid || ""),
      chipUidNormalized: String(d.chipUidNormalized || ""),
      chipType: String(d.chipType || "card"),
      chipStatus: String(d.chipStatus || (d.chipUid ? "active" : "none")),
      chipNote: String(d.chipNote || ""),
      chipUpdatedAt: Number(d.chipUpdatedAt || 0),
      chipUpdatedBy: String(d.chipUpdatedBy || ""),
      createdAt: Number(d.createdAt || 0),
      lastLoginAt: Number(d.lastLoginAt || 0),
      updatedAt: Number(d.updatedAt || d.createdAt || 0)
    };
  }

  function mapMembershipDoc(docId, data) {
    if (!data) return null;
    const name = data.membershipTier || data.name || docId;
    return {
      id: docId,
      name: String(name),
      price: Number(data.membershipPrice != null ? data.membershipPrice : (data.price || 0)),
      minDuration: Number(data.contractDurationMonths != null ? data.contractDurationMonths : (data.minDuration || 0)),
      starterPackagePrice: Number(data.starterPackagePrice || 0),
      discountedMonthsCount: Number(data.discountedMonthsCount || 0),
      discountedPrice: Number(data.discountedPrice || 0),
      isDiscountAtStart: data.isDiscountAtStart !== undefined ? !!data.isDiscountAtStart : true,
      promotionName: data.promotionName || null,
      baseContractName: data.baseContractName || null,
      category: data.category || "Mitglieder",
      services: String(data.Service || data.services || "• Inklusive Training\n• Cloud-Synchronisiert"),
      validFrom: data.validFrom || "01.01.2024",
      validUntil: data.validUntil || null,
      orderIndex: Number(data.orderIndex || 0),
      isActive: data.isActive !== false
    };
  }

  // ---- Pure-JS PDF Generator (1:1 zu FitnessKindV6 ContractGenerator.kt) ----
  function encodeWinAnsiPdfLiteral(text) {
    const str = String(text == null ? "" : text);
    const bytes = [0x28]; // '('
    const winAnsiMap = {
      0x20AC: 0x80, // €
      0x201A: 0x82,
      0x201E: 0x84,
      0x2026: 0x85,
      0x2022: 0x95, // •
      0x2013: 0x96, // –
      0x2014: 0x97, // —
      0x2018: 0x91,
      0x2019: 0x92,
      0x201C: 0x93,
      0x201D: 0x94
    };
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      let b;
      if (code >= 0x20 && code <= 0xFF) {
        b = code;
      } else if (winAnsiMap[code] != null) {
        b = winAnsiMap[code];
      } else {
        b = 0x3F; // '?'
      }
      if (b === 0x28 || b === 0x29 || b === 0x5C) { // (, ), \
        bytes.push(0x5C);
      }
      bytes.push(b);
    }
    bytes.push(0x29); // ')'
    return bytes;
  }

  function asciiBytes(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) out.push(str.charCodeAt(i) & 0xFF);
    return out;
  }

  function formatEuroDe(val) {
    return Number(val || 0).toFixed(2).replace(".", ",") + "€";
  }

  function generateMembershipContractPdfBlob(profile) {
    const pageH = 842;
    const margin = 50;
    const lineSpacing = 20;
    let y = 50;
    const streamBytes = [];

    function pushAscii(s) {
      for (let i = 0; i < s.length; i++) streamBytes.push(s.charCodeAt(i) & 0xFF);
    }
    function drawText(text, x, topY, fontRef, size) {
      const pdfY = Math.max(30, pageH - topY);
      pushAscii("BT /" + fontRef + " " + size + " Tf 1 0 0 1 " + x.toFixed(1) + " " + pdfY.toFixed(1) + " Tm ");
      const lit = encodeWinAnsiPdfLiteral(text);
      for (let i = 0; i < lit.length; i++) streamBytes.push(lit[i]);
      pushAscii(" Tj ET\n");
    }

    // Title
    drawText("MITGLIEDSCHAFTSVERTRAG", margin, y, "F2", 18);
    y += 40;

    // Contract Partner
    drawText("FitnessKing GmbH & Co. KG", margin, y, "F2", 14);
    y += lineSpacing;
    drawText("Musterstraße 123, 12345 Musterstadt", margin, y, "F2", 14);
    y += 40;

    // Member Data
    drawText("MITGLIEDSDATEN:", margin, y, "F2", 14);
    y += lineSpacing;
    drawText("Name: " + (profile.firstName || "") + " " + (profile.lastName || ""), margin, y, "F1", 12);
    y += lineSpacing;
    drawText("Geburtsdatum: " + (profile.birthDate || ""), margin, y, "F1", 12);
    y += lineSpacing;
    drawText("Anschrift: " + (profile.street || "") + " " + (profile.houseNumber || "") + ", " + (profile.zipCode || "") + " " + (profile.city || ""), margin, y, "F1", 12);
    y += lineSpacing;
    drawText("E-Mail: " + (profile.email || ""), margin, y, "F1", 12);
    y += lineSpacing;
    drawText("Telefon: " + (profile.phoneMobile || ""), margin, y, "F1", 12);
    y += 40;

    // Guardian if minor
    if (profile.isMinor) {
      drawText("ERZIEHUNGSBERECHTIGTER:", margin, y, "F2", 12);
      y += lineSpacing;
      drawText("Name: " + (profile.guardianFirstName || "") + " " + (profile.guardianLastName || ""), margin, y, "F1", 12);
      y += 40;
    }

    // Membership Details
    drawText("TARIFDETAILS:", margin, y, "F2", 12);
    y += lineSpacing;
    drawText("Gewählter Tarif: " + (profile.membershipTier || ""), margin, y, "F1", 12);
    y += lineSpacing;

    if (profile.membershipServices && String(profile.membershipServices).trim()) {
      drawText("Inklusive Leistungen:", margin, y, "F1", 12);
      y += lineSpacing;
      String(profile.membershipServices).split("\n").forEach(service => {
        const s = service.trim();
        if (s) {
          drawText(s, margin + 10, y, "F1", 10);
          y += 15;
        }
      });
      y += 5;
    }

    const duration = profile.contractDurationMonths;
    if (duration != null && Number(duration) > 0) {
      drawText("Mindestvertragslaufzeit: " + duration + " Monate", margin, y, "F1", 12);
    } else {
      drawText("Mindestvertragslaufzeit: Keine (monatlich kündbar)", margin, y, "F1", 12);
    }
    y += lineSpacing;

    if (Number(profile.starterPackagePrice || 0) > 0) {
      drawText("Starterpaket (einmalig): " + formatEuroDe(profile.starterPackagePrice), margin, y, "F1", 12);
      y += lineSpacing;
    }

    if (Number(profile.discountedMonthsCount || 0) > 0) {
      const timing = profile.isDiscountAtStart ? "die ersten" : "ab dem";
      drawText("Aktionspreis (" + timing + " " + profile.discountedMonthsCount + " Mon.): " + formatEuroDe(profile.discountedPrice), margin, y, "F1", 12);
      y += lineSpacing;
      drawText("Regulärer Preis danach: " + formatEuroDe(profile.membershipPrice), margin, y, "F1", 12);
    } else {
      drawText("Monatlicher Beitrag: " + formatEuroDe(profile.membershipPrice), margin, y, "F1", 12);
    }
    y += 40;

    // Payment
    drawText("BANKVERBINDUNG (SEPA-Lastschrift):", margin, y, "F2", 12);
    y += lineSpacing;
    drawText("Kontoinhaber: " + (profile.accountHolder || ""), margin, y, "F1", 12);
    y += lineSpacing;
    drawText("IBAN: " + (profile.iban || ""), margin, y, "F1", 12);
    y += lineSpacing;
    drawText("BIC: " + (profile.bic || ""), margin, y, "F1", 12);
    y += 50;

    // Agreement Text (word-wrapped ~88 chars per line at 10pt Helvetica)
    const agreement = "Mit Abschluss dieses Vertrages erkennt das Mitglied die AGB und die Hausordnung an. " +
      "Der Beitrag wird monatlich im Voraus per Lastschrift eingezogen. " +
      "Die Kündigungsfrist richtet sich nach dem gewählten Tarif.";
    const words = agreement.split(" ");
    let line = "";
    words.forEach(w => {
      if ((line + " " + w).trim().length <= 86) {
        line = (line ? line + " " : "") + w;
      } else {
        drawText(line, margin, y, "F1", 10);
        y += 15;
        line = w;
      }
    });
    if (line) {
      drawText(line, margin, y, "F1", 10);
      y += 35;
    }

    // Date and Signature
    const acceptedDate = new Date(profile.contractAcceptedAt || Date.now());
    const pad = n => String(n).padStart(2, "0");
    const dateStr = pad(acceptedDate.getDate()) + "." + pad(acceptedDate.getMonth() + 1) + "." + acceptedDate.getFullYear() +
      " " + pad(acceptedDate.getHours()) + ":" + pad(acceptedDate.getMinutes());
    drawText("Akzeptiert am: " + dateStr, margin, y, "F1", 12);
    y += 35;

    drawText("Dieses Dokument wurde digital erstellt und ist ohne Unterschrift gültig.", margin, y, "F3", 12);

    // Assemble PDF objects with exact byte offsets
    const chunks = [];
    let offset = 0;
    const xrefOffsets = [0];

    function appendBytes(arr) {
      chunks.push(new Uint8Array(arr));
      offset += arr.length;
    }
    function appendStr(s) {
      appendBytes(asciiBytes(s));
    }
    function addObj(num, contentBuilder) {
      xrefOffsets[num] = offset;
      appendStr(num + " 0 obj\n");
      contentBuilder();
      appendStr("\nendobj\n");
    }

    appendStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    addObj(1, () => appendStr("<< /Type /Catalog /Pages 2 0 R >>"));
    addObj(2, () => appendStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
    addObj(3, () => appendStr("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>"));
    addObj(4, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
    addObj(5, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"));
    addObj(6, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>"));
    addObj(7, () => {
      appendStr("<< /Length " + streamBytes.length + " >>\nstream\n");
      appendBytes(streamBytes);
      appendStr("endstream");
    });

    const xrefStart = offset;
    appendStr("xref\n0 8\n0000000000 65535 f \n");
    for (let i = 1; i <= 7; i++) {
      appendStr(String(xrefOffsets[i]).padStart(10, "0") + " 00000 n \n");
    }
    appendStr("trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n" + xrefStart + "\n%%EOF");

    return new Blob(chunks, { type: "application/pdf" });
  }

  function formatDePdfDateTime(ts) {
    const ms = Number(ts || 0);
    if (!ms) return "—";
    try {
      const d = new Date(ms);
      return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) +
        ", " + d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr";
    } catch (_) {
      return "—";
    }
  }

  function generateTicketArchivePdfBlob(entries, options) {
    const list = Array.isArray(entries) ? entries.filter(Boolean) : [];
    const opts = options || {};
    const comp = opts.company || {};
    const companyName = String(comp.companyName || "FitnessKind Studiomanagement").trim() || "FitnessKind Studiomanagement";
    const companyDept = String(comp.department || "").trim();
    const companyStreet = String(comp.street || "Musterstraße 123").trim();
    const companyZipCity = [String(comp.zipCode || "").trim(), String(comp.city || "").trim()].filter(Boolean).join(" ") || "12345 Musterstadt";
    const companyCountry = String(comp.country || "Deutschland").trim();
    const companyEmail = String(comp.email || "").trim();
    const companyPhone = String(comp.phone || "").trim();
    const footerNote = String(comp.footerNote || "DSGVO-konforme Ticket-Dokumentation").trim();
    const generatedAt = Number(opts.generatedAt || Date.now());
    const generatedBy = String(opts.generatedBy || "WebTool System").trim();
    const documentRef = String(opts.documentRef || ("TK-PDF-" + new Date(generatedAt).toISOString().slice(0, 10))).trim();

    const PAGE_W = 595;
    const PAGE_H = 842;
    const MARGIN = 46;
    const BODY_BOTTOM = 775;
    const pages = [];
    let curStream = [];
    let y = 48;

    function startNewPage() {
      curStream = [];
      pages.push(curStream);
      y = 48;
    }
    startNewPage();

    function pushAscii(s, targetStream) {
      const target = targetStream || curStream;
      for (let i = 0; i < s.length; i++) target.push(s.charCodeAt(i) & 0xFF);
    }
    function setRgbFill(rgb, targetStream) {
      const r = rgb || [0.07, 0.09, 0.15];
      pushAscii(r[0].toFixed(3) + " " + r[1].toFixed(3) + " " + r[2].toFixed(3) + " rg ", targetStream);
    }
    function setRgbStroke(rgb, targetStream) {
      const r = rgb || [0.82, 0.84, 0.87];
      pushAscii(r[0].toFixed(3) + " " + r[1].toFixed(3) + " " + r[2].toFixed(3) + " RG ", targetStream);
    }
    function drawText(text, x, topY, fontRef, size, rgb, targetStream) {
      const target = targetStream || curStream;
      const pdfY = Math.max(24, PAGE_H - topY);
      if (rgb) setRgbFill(rgb, target);
      else setRgbFill([0.07, 0.09, 0.15], target);
      pushAscii("BT /" + fontRef + " " + size + " Tf 1 0 0 1 " + x.toFixed(1) + " " + pdfY.toFixed(1) + " Tm ", target);
      const lit = encodeWinAnsiPdfLiteral(String(text == null ? "" : text));
      for (let i = 0; i < lit.length; i++) target.push(lit[i]);
      pushAscii(" Tj ET\n", target);
    }
    function drawLine(x1, topY1, x2, topY2, lineW, rgb) {
      setRgbStroke(rgb || [0.82, 0.84, 0.87]);
      pushAscii((lineW || 0.75).toFixed(2) + " w " + x1.toFixed(1) + " " + (PAGE_H - topY1).toFixed(1) + " m " + x2.toFixed(1) + " " + (PAGE_H - topY2).toFixed(1) + " l S\n");
    }
    function drawRect(x, topY, w, h, fillRgb, strokeRgb, lineW) {
      const pdfY = PAGE_H - (topY + h);
      pushAscii((lineW || 0.6).toFixed(2) + " w ");
      if (fillRgb && strokeRgb) {
        setRgbFill(fillRgb);
        setRgbStroke(strokeRgb);
        pushAscii(x.toFixed(1) + " " + pdfY.toFixed(1) + " " + w.toFixed(1) + " " + h.toFixed(1) + " re B\n");
      } else if (fillRgb) {
        setRgbFill(fillRgb);
        pushAscii(x.toFixed(1) + " " + pdfY.toFixed(1) + " " + w.toFixed(1) + " " + h.toFixed(1) + " re f\n");
      } else {
        setRgbStroke(strokeRgb || [0.82, 0.84, 0.87]);
        pushAscii(x.toFixed(1) + " " + pdfY.toFixed(1) + " " + w.toFixed(1) + " " + h.toFixed(1) + " re S\n");
      }
    }
    function wrapText(raw, maxChars) {
      const clean = String(raw == null ? "" : raw).replace(/\r/g, "").replace(/\t/g, "  ");
      if (!clean.trim()) return ["—"];
      const out = [];
      const limit = Math.max(8, Number(maxChars) || 70);
      clean.split("\n").forEach(para => {
        const trimmed = para.replace(/\s+/g, " ").trim();
        if (!trimmed) return;
        const words = trimmed.split(" ");
        let line = "";
        words.forEach(w => {
          if (w.length > limit) {
            if (line) { out.push(line); line = ""; }
            for (let i = 0; i < w.length; i += limit) {
              out.push(w.slice(i, i + limit));
            }
            return;
          }
          const cand = line ? (line + " " + w) : w;
          if (cand.length <= limit) {
            line = cand;
          } else {
            if (line) out.push(line);
            line = w;
          }
        });
        if (line) out.push(line);
      });
      return out.length ? out : ["—"];
    }
    function ensureSpace(neededH) {
      if (y + neededH > BODY_BOTTOM) {
        startNewPage();
        return true;
      }
      return false;
    }

    function drawCompanyRightBlock(startTopY) {
      const rx = 325;
      let ry = startTopY;
      drawText(companyName, rx, ry, "F2", 11, [0.86, 0.15, 0.15]);
      ry += 14;
      if (companyDept) {
        drawText(companyDept, rx, ry, "F1", 9, [0.22, 0.25, 0.31]);
        ry += 12;
      }
      drawText(companyStreet, rx, ry, "F1", 9, [0.22, 0.25, 0.31]);
      ry += 12;
      drawText(companyZipCity, rx, ry, "F1", 9, [0.22, 0.25, 0.31]);
      ry += 12;
      if (companyCountry) {
        drawText(companyCountry, rx, ry, "F1", 9, [0.22, 0.25, 0.31]);
        ry += 12;
      }
      if (companyPhone) {
        drawText("Tel.: " + companyPhone, rx, ry, "F1", 8.5, [0.35, 0.39, 0.46]);
        ry += 11;
      }
      if (companyEmail) {
        drawText("E-Mail: " + companyEmail, rx, ry, "F1", 8.5, [0.35, 0.39, 0.46]);
        ry += 11;
      }
      ry += 4;
      drawText("Datum: " + formatDePdfDateTime(generatedAt), rx, ry, "F2", 8.5, [0.07, 0.09, 0.15]);
      ry += 11;
      drawText("Ref.: " + documentRef, rx, ry, "F1", 8, [0.42, 0.45, 0.50]);
      return ry + 8;
    }

    function statusLabelOf(st) {
      const s = String(st || "offen").toLowerCase();
      if (s === "bearbeitung") return "In Bearbeitung";
      if (s === "beantwortet") return "Beantwortet";
      if (s === "erledigt") return "Erledigt";
      return "Offen";
    }

    if (!list.length) {
      drawCompanyRightBlock(50);
      drawText("Ticket-Archiv · Keine Tickets ausgewählt", MARGIN, 150, "F2", 14);
    } else {
      // Deckblatt bei Sammel-PDF (mehr als 1 Ticket)
      if (list.length > 1) {
        const rightEnd = drawCompanyRightBlock(50);
        drawText(companyName.toUpperCase(), MARGIN, 52, "F2", 15, [0.07, 0.09, 0.15]);
        drawText("TICKET-ARCHIV · SAMMEL-ZUSAMMENFASSUNG", MARGIN, 72, "F2", 11, [0.86, 0.15, 0.15]);
        drawText("Umfang: " + list.length + " Tickets", MARGIN, 92, "F1", 10);
        drawText("Erstellt durch: " + generatedBy, MARGIN, 106, "F1", 10);
        if (opts.modeLabel) drawText("Modus: " + opts.modeLabel, MARGIN, 120, "F1", 10);
        y = Math.max(rightEnd + 14, 156);
        drawLine(MARGIN, y, PAGE_W - MARGIN, y, 1.5, [0.86, 0.15, 0.15]);
        y += 18;

        const sumCols = [
          { label: "Ticket-Nr.", x: MARGIN, w: 88, maxC: 15 },
          { label: "Kunde", x: MARGIN + 88, w: 145, maxC: 25 },
          { label: "Erstellt am", x: MARGIN + 233, w: 105, maxC: 18 },
          { label: "Status", x: MARGIN + 338, w: 82, maxC: 14 },
          { label: "Nachr.", x: MARGIN + 420, w: 40, maxC: 6 },
          { label: "DSGVO", x: MARGIN + 460, w: 43, maxC: 7 }
        ];
        const drawSummaryHeader = () => {
          drawRect(MARGIN, y, 503, 20, [0.95, 0.96, 0.97], [0.78, 0.80, 0.84], 0.6);
          sumCols.forEach(c => drawText(c.label, c.x + 4, y + 13, "F2", 8.5));
          y += 20;
        };
        drawSummaryHeader();

        list.forEach(entry => {
          const tk = entry.ticket || {};
          const cust = entry.customer || null;
          const msgs = Array.isArray(entry.messages) ? entry.messages : [];
          const cName = cust ? ([cust.firstName, cust.lastName].filter(Boolean).join(" ").trim() || cust.view_username || tk.userName || "Kunde") : (tk.userName || "Kunde");
          const rowH = 20;
          if (ensureSpace(rowH + 10)) drawSummaryHeader();
          drawRect(MARGIN, y, 503, rowH, null, [0.86, 0.88, 0.91], 0.5);
          sumCols.forEach((c, idx) => {
            if (idx > 0) drawLine(c.x, y, c.x, y + rowH, 0.4, [0.86, 0.88, 0.91]);
          });
          drawText("#" + String(tk.ticketNumber || "Chat").slice(0, 14), sumCols[0].x + 4, y + 13, "F2", 8.5);
          drawText(String(cName).slice(0, 24), sumCols[1].x + 4, y + 13, "F1", 8.5);
          drawText(formatDePdfDateTime(tk.createdAt || tk.lastMessageTimestamp).slice(0, 17), sumCols[2].x + 4, y + 13, "F1", 8);
          drawText(statusLabelOf(tk.status), sumCols[3].x + 4, y + 13, "F1", 8.5);
          drawText(String(msgs.length), sumCols[4].x + 6, y + 13, "F1", 8.5);
          drawText(tk.dsgvoRetention ? "JA" : "Nein", sumCols[5].x + 6, y + 13, tk.dsgvoRetention ? "F2" : "F1", 8.5, tk.dsgvoRetention ? [0.60, 0.11, 0.11] : [0.35, 0.39, 0.46]);
          y += rowH;
        });

        startNewPage();
      }

      // Einzelne Ticket-Dokumentationen (jeweils Briefkopf + Tabelle)
      list.forEach((entry, entryIdx) => {
        if (entryIdx > 0) startNewPage();
        const tk = entry.ticket || {};
        const cust = entry.customer || {};
        const msgs = Array.isArray(entry.messages) ? entry.messages : [];
        const ticketNo = String(tk.ticketNumber || "Legacy-Chat");
        const fullName = [cust.firstName, cust.lastName].filter(Boolean).join(" ").trim() ||
          cust.view_username || cust.profileName || tk.userName || "Kunde";
        const addrStreetLine = [cust.street, cust.houseNumber].filter(Boolean).join(" ").trim() || "Anschrift nicht hinterlegt";
        const addrCityLine = [cust.zipCode, cust.city].filter(Boolean).join(" ").trim();
        const addrContact = cust.email || cust.phoneMobile || "";
        const dsgvoActive = !!(tk.dsgvoRetention || msgs.some(m => isDsgvoRetentionMessageText(m && m.text)));
        const createdStr = formatDePdfDateTime(tk.createdAt || tk.lastMessageTimestamp);
        const closedStr = tk.closedAt
          ? (formatDePdfDateTime(tk.closedAt) + (tk.closedBy ? " (" + tk.closedBy + ")" : ""))
          : "Noch offen";

        // Unternehmens-Briefkopf oben rechts
        const rightEndY = drawCompanyRightBlock(48);

        // Kundenanschrift (Briefkopf links nach DIN-Muster)
        drawText(companyName + " · " + companyStreet + " · " + companyZipCity, MARGIN, 56, "F1", 7.5, [0.42, 0.45, 0.50]);
        drawLine(MARGIN, 60, 295, 60, 0.5, [0.75, 0.78, 0.82]);
        let ly = 76;
        drawText(fullName, MARGIN, ly, "F2", 11, [0.07, 0.09, 0.15]);
        ly += 15;
        drawText(addrStreetLine, MARGIN, ly, "F1", 10, [0.22, 0.25, 0.31]);
        ly += 14;
        if (addrCityLine) {
          drawText(addrCityLine, MARGIN, ly, "F1", 10, [0.22, 0.25, 0.31]);
          ly += 14;
        }
        if (addrContact) {
          drawText(addrContact, MARGIN, ly, "F1", 9, [0.38, 0.42, 0.48]);
          ly += 13;
        }
        if (tk.uid) {
          drawText("Kunden-ID: " + tk.uid, MARGIN, ly, "F1", 8, [0.45, 0.48, 0.54]);
          ly += 12;
        }

        y = Math.max(rightEndY + 12, ly + 14);
        drawLine(MARGIN, y, PAGE_W - MARGIN, y, 1.5, [0.86, 0.15, 0.15]);
        y += 18;

        // Betreff & Einleitungstext
        drawText("Ticket #" + ticketNo + " — Ticket-Zusammenfassung & Chat-Protokoll", MARGIN, y, "F2", 13, [0.07, 0.09, 0.15]);
        y += 18;

        const intro = "Dies ist die offizielle Dokumentation zu Ticket #" + ticketNo + ", erstellt am " + createdStr +
          " für " + fullName + ". Aktueller Status: " + statusLabelOf(tk.status) +
          (tk.assignedTo ? " (Bearbeiter: " + tk.assignedTo + ")" : "") +
          ". Nachfolgend finden Sie die tabellarische Aufstellung der Ticketdaten sowie den vollständigen Kommunikationsverlauf.";
        wrapText(intro, 92).forEach(line => {
          ensureSpace(14);
          drawText(line, MARGIN, y, "F1", 9.5, [0.18, 0.22, 0.28]);
          y += 13;
        });

        if (dsgvoActive) {
          y += 4;
          ensureSpace(26);
          drawRect(MARGIN, y, 503, 22, [0.99, 0.94, 0.94], [0.86, 0.15, 0.15], 0.8);
          drawText("DSGVO-Aufbewahrungspflicht aktiv: Dieser Ticket-Chat unterliegt der gesetzlichen Speicherung.", MARGIN + 8, y + 14, "F2", 9, [0.60, 0.11, 0.11]);
          y += 28;
        } else {
          y += 8;
        }

        // Tabelle 1: Ticket-Stammdaten
        ensureSpace(44);
        drawText("1. Ticket-Daten im Überblick", MARGIN, y, "F2", 10.5, [0.07, 0.09, 0.15]);
        y += 8;
        const metaRows = [
          ["Ticket-Nummer", "#" + ticketNo],
          ["Erstellt am", createdStr],
          ["Status / Bearbeiter", statusLabelOf(tk.status) + " · " + (tk.assignedTo || "Nicht zugewiesen")],
          ["Geschlossen am", closedStr],
          ["Kunde / Login-ID", fullName + (cust.save_username ? " (@" + cust.save_username + ")" : "")],
          ["Kundenanschrift", addrStreetLine + (addrCityLine ? ", " + addrCityLine : "")],
          ["DSGVO-Status", dsgvoActive ? "Aufbewahrungspflicht aktiv (nicht löschbar)" : "Standard"],
          ["Nachrichtenanzahl", String(msgs.length) + " Einträge"]
        ];
        metaRows.forEach(([k, v]) => {
          const valLines = wrapText(v, 58);
          const rowH = Math.max(18, valLines.length * 12 + 6);
          ensureSpace(rowH + 6);
          drawRect(MARGIN, y, 138, rowH, [0.96, 0.97, 0.98], [0.80, 0.82, 0.86], 0.5);
          drawRect(MARGIN + 138, y, 365, rowH, null, [0.80, 0.82, 0.86], 0.5);
          drawText(k, MARGIN + 6, y + 12, "F2", 8.5, [0.22, 0.25, 0.31]);
          valLines.forEach((vl, vi) => {
            drawText(vl, MARGIN + 144, y + 12 + vi * 12, "F1", 8.5, [0.07, 0.09, 0.15]);
          });
          y += rowH;
        });

        y += 18;
        ensureSpace(46);
        drawText("2. Tabellarischer Kommunikationsverlauf", MARGIN, y, "F2", 10.5, [0.07, 0.09, 0.15]);
        y += 8;

        const msgCols = [
          { label: "Datum / Zeit", x: MARGIN, w: 92, maxC: 16 },
          { label: "Absender", x: MARGIN + 92, w: 112, maxC: 19 },
          { label: "Nachricht / Anhang", x: MARGIN + 204, w: 299, maxC: 55 }
        ];
        const drawMsgTableHeader = () => {
          drawRect(MARGIN, y, 503, 20, [0.93, 0.94, 0.96], [0.76, 0.78, 0.83], 0.6);
          msgCols.forEach(c => drawText(c.label, c.x + 5, y + 13, "F2", 8.5));
          y += 20;
        };
        drawMsgTableHeader();

        if (!msgs.length) {
          drawRect(MARGIN, y, 503, 24, null, [0.82, 0.84, 0.88], 0.5);
          drawText("Keine Nachrichten im Verlauf vorhanden.", MARGIN + 8, y + 15, "F3", 9, [0.42, 0.45, 0.50]);
          y += 24;
        } else {
          msgs.forEach(m => {
            const mTime = formatDePdfDateTime(m.timestamp).replace(" Uhr", "");
            const senderLabel = m.isSystemMessage
              ? "Ticket-System"
              : (m.staffName
                ? ("Kundenservice (" + m.staffName + ")")
                : (m.senderUid === "kundenservice" || m.sender === "Kundenservice" ? "Kundenservice" : fullName));
            const attachParts = [];
            if (Array.isArray(m.mediaUrls) && m.mediaUrls.length) {
              const hasPdf = m.mediaMime === "application/pdf" || m.mediaUrls.some(u => /\.pdf(\?|$)/i.test(String(u || "")));
              attachParts.push(hasPdf ? "[PDF-Anhang]" : "[Medien-Anhang (" + m.mediaUrls.length + ")]");
            }
            if (m.audioUrl) attachParts.push("[Sprachnachricht]");
            const rawMsgText = [m.text || "", attachParts.join(" ")].filter(Boolean).join(" ").trim() || "—";

            const timeLines = wrapText(mTime, msgCols[0].maxC);
            const senderLines = wrapText(senderLabel, msgCols[1].maxC);
            const bodyLines = wrapText(rawMsgText, msgCols[2].maxC);
            const maxLines = Math.max(timeLines.length, senderLines.length, bodyLines.length, 1);
            const rowH = Math.max(19, maxLines * 11.5 + 7);

            if (ensureSpace(rowH + 6)) {
              drawMsgTableHeader();
            }

            const rowFill = m.isSystemMessage ? [0.99, 0.96, 0.91] : null;
            drawRect(MARGIN, y, 503, rowH, rowFill, [0.83, 0.85, 0.89], 0.5);
            drawLine(msgCols[1].x, y, msgCols[1].x, y + rowH, 0.4, [0.83, 0.85, 0.89]);
            drawLine(msgCols[2].x, y, msgCols[2].x, y + rowH, 0.4, [0.83, 0.85, 0.89]);

            timeLines.forEach((tl, idx) => drawText(tl, msgCols[0].x + 4, y + 12 + idx * 11.5, "F1", 8, [0.35, 0.39, 0.46]));
            senderLines.forEach((sl, idx) => drawText(sl, msgCols[1].x + 5, y + 12 + idx * 11.5, "F2", 8.2, [0.07, 0.09, 0.15]));
            bodyLines.forEach((bl, idx) => drawText(bl, msgCols[2].x + 5, y + 12 + idx * 11.5, m.isSystemMessage ? "F3" : "F1", 8.5, [0.12, 0.15, 0.21]));
            y += rowH;
          });
        }
      });
    }

    // Fußzeile auf jeder Seite ergänzen
    const totalPages = pages.length;
    pages.forEach((stream, idx) => {
      const lineY = 796;
      const pdfLineY = PAGE_H - lineY;
      pushAscii("0.820 0.840 0.870 RG 0.60 w 46.0 " + pdfLineY.toFixed(1) + " m 549.0 " + pdfLineY.toFixed(1) + " l S\n", stream);
      drawText(companyName + " · " + footerNote, MARGIN, 810, "F1", 8, [0.42, 0.45, 0.50], stream);
      drawText("Seite " + (idx + 1) + " von " + totalPages, 488, 810, "F1", 8, [0.42, 0.45, 0.50], stream);
    });

    const chunks = [];
    let offset = 0;
    const xrefOffsets = [0];
    function appendBytes(arr) { chunks.push(new Uint8Array(arr)); offset += arr.length; }
    function appendStr(s) { appendBytes(asciiBytes(s)); }
    function addObj(num, contentBuilder) {
      xrefOffsets[num] = offset;
      appendStr(num + " 0 obj\n");
      contentBuilder();
      appendStr("\nendobj\n");
    }

    const kidRefs = pages.map((_, i) => (6 + i * 2) + " 0 R").join(" ");
    appendStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    addObj(1, () => appendStr("<< /Type /Catalog /Pages 2 0 R >>"));
    addObj(2, () => appendStr("<< /Type /Pages /Kids [" + kidRefs + "] /Count " + totalPages + " >>"));
    addObj(3, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
    addObj(4, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"));
    addObj(5, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>"));
    pages.forEach((stream, i) => {
      const pageObjNum = 6 + i * 2;
      const contentObjNum = 7 + i * 2;
      addObj(pageObjNum, () => appendStr("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents " + contentObjNum + " 0 R >>"));
      addObj(contentObjNum, () => {
        appendStr("<< /Length " + stream.length + " >>\nstream\n");
        appendBytes(stream);
        appendStr("endstream");
      });
    });

    const totalObjs = 5 + totalPages * 2;
    const xrefStart = offset;
    appendStr("xref\n0 " + (totalObjs + 1) + "\n0000000000 65535 f \n");
    for (let i = 1; i <= totalObjs; i++) {
      appendStr(String(xrefOffsets[i]).padStart(10, "0") + " 00000 n \n");
    }
    appendStr("trailer\n<< /Size " + (totalObjs + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefStart + "\n%%EOF");
    return new Blob(chunks, { type: "application/pdf" });
  }

  // ---- Parsing & Serialization für FitnessKindV6 exercisesJson ----
  // Unterstützt sowohl natives V6-Format ("Brustpresse|3 x 12 - 60kg [S: 2] {Notiz};...") als auch JSON-Arrays
  function parseExercisesJson(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw.map(e => ({
        name: String(e.name || e.originalName || "Übung"),
        sets: String(e.sets || "3"),
        reps: String(e.reps || "12"),
        weight: String(e.weight || "0"),
        settings: String(e.settings || e.machineSettings || ""),
        note: String(e.note || "")
      }));
    }
    const str = String(raw).trim();
    if (!str) return [];
    if (str.startsWith("[")) {
      try {
        const arr = JSON.parse(str);
        if (Array.isArray(arr)) return parseExercisesJson(arr);
      } catch (_) {}
    }
    const cleaned = str.replace(/METADATA\{.*?\}/g, "").trim();
    return cleaned.split(";").map(s => s.trim()).filter(Boolean).map(entry => {
      const parts = entry.split("|");
      const name = (parts[0] || "Übung").trim();
      let rest = (parts.slice(1).join("|") || "").trim();

      let note = "";
      const noteMatch = rest.match(/\{([^}]*)\}/);
      if (noteMatch) {
        note = noteMatch[1].trim();
        rest = rest.replace(noteMatch[0], "").trim();
      }

      let settings = "";
      const setMatch = rest.match(/\[([^\]]*)\]/);
      if (setMatch) {
        settings = setMatch[1].trim().replace(/\|/g, " | ").replace(/:\s*/g, ": ");
        rest = rest.replace(setMatch[0], "").trim();
      }

      const rawStats = rest;
      let sets = "3", reps = "12", weight = "0";
      const srMatch = rest.match(/(\d+)\s*[x×]\s*([^\s-]+)/i);
      if (srMatch) {
        sets = srMatch[1];
        reps = srMatch[2];
      } else if (rest) {
        reps = rest;
      }

      const wMatch = rest.match(/-\s*([\d.,]+)\s*kg/i) || rest.match(/([\d.,]+)\s*kg/i);
      if (wMatch) weight = wMatch[1].replace(",", ".");

      return { name, stats: rawStats, sets, reps, weight, settings, note };
    });
  }

  function serializeExercisesJson(exercises) {
    return (exercises || []).map(ex => {
      const name = String(ex.name || "Übung").replace(/[|;]/g, " ").trim();
      const sets = String(ex.sets || "3").trim();
      const reps = String(ex.reps || "12").trim();
      const weight = String(ex.weight || "0").trim();
      let line = name + "|" + sets + " x " + reps + " - " + weight + "kg";
      if (ex.settings && String(ex.settings).trim()) line += " [" + String(ex.settings).trim() + "]";
      if (ex.note && String(ex.note).trim()) line += " {" + String(ex.note).trim() + "}";
      return line;
    }).join(";");
  }

  function arrayContainsPlanId(arr, id, docId) {
    if (!Array.isArray(arr) || !arr.length) return false;
    const idStr = String(id || "").trim();
    const docStr = String(docId || "").trim();
    return arr.some(v => {
      const s = String(v == null ? "" : v).trim();
      return (idStr && s === idStr) || (docStr && s === docStr);
    });
  }

  function mapTrainingPlan(docId, data, currentUser) {
    const id = String(data.id !== undefined && data.id !== null && String(data.id).trim() !== "" ? data.id : docId);
    const exercises = parseExercisesJson(data.exercisesJson || data.exercises);
    const warmup = (data.warmupMinutes !== undefined && data.warmupMinutes !== null) ? Number(data.warmupMinutes) : 5;
    const cooldown = (data.cooldownMinutes !== undefined && data.cooldownMinutes !== null) ? Number(data.cooldownMinutes) : 5;
    const estDuration = Math.max(15, exercises.length * 8 + warmup + cooldown);
    const uid = currentUser ? currentUser.uid : "";
    const mySaveName = currentUser ? (currentUser.save_username || "").toLowerCase() : "";
    const isMine = !!(uid && (
      data.creatorUid === uid ||
      (currentUser && arrayContainsPlanId(currentUser.ownTrainingPlans, id, docId)) ||
      (data.creatorName && mySaveName && String(data.creatorName).toLowerCase() === mySaveName)
    ));
    const isSaved = !!(currentUser && (
      arrayContainsPlanId(currentUser.savedTrainingPlans, id, docId) ||
      arrayContainsPlanId(currentUser.subscribedTrainingPlans, id, docId)
    ));
    let musclesStr = "";
    if (Array.isArray(data.muscles)) {
      musclesStr = data.muscles.map(m => String(m || "").trim()).filter(Boolean).join(", ");
    } else if (data.musclesJson !== undefined && data.musclesJson !== null) {
      musclesStr = String(data.musclesJson).trim();
    } else if (typeof data.muscles === "string") {
      musclesStr = data.muscles.trim();
    }
    return {
      id: id,
      docId: String(docId),
      name: data.name || "Trainingsplan",
      group: data.category || data.group || "Ganzkörper",
      description: data.description || "",
      creatorName: data.creatorName || "FitnessKind",
      creatorUid: data.creatorUid || "",
      creatorAvatarUrl: data.creatorAvatarUrl || "",
      publishDate: data.publishDate || formatMemberSince(data.lastUpdated || data.createdAt || Date.now()),
      warmupMinutes: isNaN(warmup) ? 5 : warmup,
      cooldownMinutes: isNaN(cooldown) ? 5 : cooldown,
      restBasicSeconds: (data.restBasicSeconds !== undefined && data.restBasicSeconds !== null) ? Number(data.restBasicSeconds) : 120,
      restIsoSeconds: (data.restIsoSeconds !== undefined && data.restIsoSeconds !== null) ? Number(data.restIsoSeconds) : 60,
      originalJson: data.originalJson || "",
      musclesJson: musclesStr,
      duration: Number(data.duration) || estDuration,
      exercises: exercises,
      exercisesJson: data.exercisesJson || serializeExercisesJson(exercises),
      isMine: isMine,
      isSaved: isSaved,
      isCloud: true
    };
  }

  async function resolveUserDocRef(userOrUid) {
    if (!db || !userOrUid) return null;
    if (typeof userOrUid === "object") {
      const explicitDocId = userOrUid.docId || userOrUid.uid;
      if (!explicitDocId) return null;
      const directRef = db.collection("users").doc(String(explicitDocId));
      if (userOrUid.docId) return directRef;
      try {
        const snap = await directRef.get();
        if (snap.exists) return directRef;
        if (userOrUid.uid) {
          const q = await db.collection("users").where("uid", "==", userOrUid.uid).limit(1).get();
          if (!q.empty) return q.docs[0].ref;
        }
      } catch (_) {}
      return directRef;
    }
    const uidStr = String(userOrUid);
    const directRef = db.collection("users").doc(uidStr);
    try {
      const snap = await directRef.get();
      if (snap.exists) return directRef;
      const q = await db.collection("users").where("uid", "==", uidStr).limit(1).get();
      if (!q.empty) return q.docs[0].ref;
    } catch (_) {}
    return directRef;
  }

  function sortedPairId(uidA, uidB) {
    return [String(uidA), String(uidB)].sort().join("_");
  }

  function formatTimeShort(ts) {
    if (!ts) return "";
    const ms = typeof ts === "number" ? ts : (ts.toMillis ? ts.toMillis() : 0);
    if (!ms) return "";
    const d = new Date(ms);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    return sameDay
      ? d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
  }

  function formatDateTime(ts) {
    if (!ts) return "—";
    const ms = typeof ts === "number" ? ts : (ts.toMillis ? ts.toMillis() : 0);
    if (!ms) return "—";
    const d = new Date(ms);
    return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) +
      " · " + d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  }

  async function fetchUsersByUids(uids) {
    if (!db || !uids || !uids.length) return {};
    const unique = Array.from(new Set(uids.filter(Boolean)));
    const map = {};
    for (let i = 0; i < unique.length; i += 10) {
      const chunk = unique.slice(i, i + 10);
      try {
        const snap = await db.collection("users").where("uid", "in", chunk).get();
        snap.forEach(doc => {
          const u = mapFirestoreUser(doc.id, doc.data());
          if (u) map[u.uid] = u;
        });
      } catch (_) {}
      // Fallback: falls Dokument-ID = uid und Feld uid fehlt
      const missing = chunk.filter(id => !map[id]);
      for (const mid of missing) {
        try {
          const d = await db.collection("users").doc(mid).get();
          if (d.exists) {
            const u = mapFirestoreUser(d.id, d.data());
            if (u) map[u.uid] = u;
          }
        } catch (_) {}
      }
    }
    return map;
  }

  const DEFAULT_WIDGET_DESIGN_MODEL = "fitness_dark";
  const BANNER_WIDGET_DESIGN_MODELS = [
    {
      id: "fitness_dark",
      name: "FitnessKind Sport Dark",
      badge: "Sportlich & Kontrast",
      desc: "Dunkle Carbon-Fläche (#141418), roter Akzentrahmen, Live-Badge & große KPI rechts."
    },
    {
      id: "glass_hero",
      name: "Glassmorphism Hero",
      badge: "Modern & Glasig",
      desc: "Verlauf mit Akzent-Glow, glasige Info-Pills und zentrierte Hero-Darstellung."
    },
    {
      id: "split_kpi",
      name: "Split-Dashboard KPI",
      badge: "Daten-Fokus 2-Spalten",
      desc: "Links Titel & Kontext, rechts hervorgehobene KPI-Kachel mit Icon und Kennzahl."
    },
    {
      id: "minimal_clean",
      name: "Minimal Clean",
      badge: "Klar & Kompakt",
      desc: "Kontraststarker Akzentstreifen links, klare Typografie & kompakte Meta-Chips."
    }
  ];

  const DEFAULT_WIDGET_API_CONFIG = {
    weatherProvider: "openweathermap",
    weatherApiKey: "",
    weatherUnits: "metric",
    weatherFallbackToOpenMeteo: true,
    customFeedUrl: "",
    customFeedApiKey: ""
  };

  const DEFAULT_BANNER_WIDGETS = [
    {
      id: "w_weather",
      type: "weather",
      label: "Studio-Wetter",
      icon: "🌤️",
      title: "Studio-Wetter",
      subtitle: "Wetter & Trainings-Check für dein Studio",
      apiSource: "weather_api",
      enabled: true,
      order: 0,
      accentColor: "#F59E0B",
      customText: "",
      weeklyGoal: 3
    },
    {
      id: "w_occupancy",
      type: "studio_occupancy",
      label: "Studio-Auslastung",
      icon: "🏢",
      title: "Studio-Auslastung",
      subtitle: "Live-Status & Öffnungszeiten",
      apiSource: "firestore_studios",
      enabled: true,
      order: 1,
      accentColor: "#10B981",
      customText: "",
      weeklyGoal: 3
    },
    {
      id: "w_week",
      type: "weekly_training",
      label: "Diese Woche",
      icon: "🏋️",
      title: "Diese Woche",
      subtitle: "Geplante Workouts & Gym-Besuche",
      apiSource: "user_profile",
      enabled: true,
      order: 2,
      accentColor: "#3B82F6",
      customText: "",
      weeklyGoal: 3
    },
    {
      id: "w_last",
      type: "last_workout",
      label: "Letztes Training",
      icon: "💪",
      title: "Letztes Training",
      subtitle: "Deine letzte absolvierte Einheit",
      apiSource: "user_profile",
      enabled: true,
      order: 3,
      accentColor: "#8B5CF6",
      customText: "",
      weeklyGoal: 3
    },
    {
      id: "w_course",
      type: "next_course",
      label: "Nächster Kurs / Event",
      icon: "🗓️",
      title: "Nächster Studio-Kurs",
      subtitle: "Aktuelle Kurse & Termine aus der Cloud",
      apiSource: "firestore_courses",
      enabled: true,
      order: 4,
      accentColor: "#EC4899",
      customText: "",
      weeklyGoal: 3
    },
    {
      id: "w_discover",
      type: "discover_studio",
      label: "Studio entdecken",
      icon: "📍",
      title: "Studio entdecken",
      subtitle: "Weitere Standorte mit Adresse & Auslastung",
      apiSource: "firestore_studios",
      enabled: false,
      order: 5,
      accentColor: "#06B6D4",
      customText: "",
      weeklyGoal: 3
    },
    {
      id: "w_streak",
      type: "training_streak",
      label: "Wochenziel & Streak",
      icon: "🔥",
      title: "Wochenziel & Streak",
      subtitle: "Check-In-Fortschritt diese Woche",
      apiSource: "user_profile",
      enabled: false,
      order: 6,
      accentColor: "#EF4444",
      customText: "",
      weeklyGoal: 3
    },
    {
      id: "w_tip",
      type: "studio_tip",
      label: "Studio-Tipp",
      icon: "💡",
      title: "Studio-Tipp",
      subtitle: "Fitness-Hinweis aus dem Inhalts-Manager",
      apiSource: "cloud_config",
      enabled: false,
      order: 7,
      accentColor: "#EAB308",
      customText: "",
      weeklyGoal: 3
    }
  ];

  function normalizeWidgetDesignModel(val) {
    const s = String(val || "").trim();
    return BANNER_WIDGET_DESIGN_MODELS.some(m => m.id === s) ? s : DEFAULT_WIDGET_DESIGN_MODEL;
  }

  function normalizeWidgetApiConfig(raw) {
    const r = raw && typeof raw === "object" ? raw : {};
    return {
      weatherProvider: r.weatherProvider === "open_meteo" ? "open_meteo" : "openweathermap",
      weatherApiKey: String(r.weatherApiKey || "").trim(),
      weatherUnits: r.weatherUnits === "imperial" ? "imperial" : "metric",
      weatherFallbackToOpenMeteo: r.weatherFallbackToOpenMeteo !== false,
      customFeedUrl: String(r.customFeedUrl || "").trim(),
      customFeedApiKey: String(r.customFeedApiKey || "").trim()
    };
  }

  function normalizeBannerWidgets(list) {
    const incoming = Array.isArray(list) ? list : [];
    const byType = new Map();
    incoming.forEach(item => {
      if (item && item.type) byType.set(String(item.type).trim(), item);
    });
    const merged = DEFAULT_BANNER_WIDGETS.map((def, idx) => {
      const ov = byType.get(def.type) || {};
      return {
        id: String(ov.id || def.id),
        type: def.type,
        label: def.label,
        icon: String(ov.icon || def.icon),
        title: String(ov.title != null ? ov.title : def.title).trim() || def.title,
        subtitle: String(ov.subtitle != null ? ov.subtitle : def.subtitle).trim(),
        apiSource: def.apiSource,
        enabled: ov.enabled !== undefined ? !!ov.enabled : !!def.enabled,
        order: Number.isFinite(Number(ov.order)) ? Number(ov.order) : idx,
        accentColor: String(ov.accentColor || def.accentColor || "#FF0000").trim() || def.accentColor,
        customText: String(ov.customText || "").trim(),
        weeklyGoal: Math.max(1, Math.min(14, Number(ov.weeklyGoal || def.weeklyGoal || 3)))
      };
    });
    merged.sort((a, b) => (a.order - b.order));
    return merged.map((w, idx) => Object.assign({}, w, { order: idx }));
  }

  // ================= PUBLIC API =================
  const FKCloud = {
    init,
    clearListeners,
    hashPassword,
    parseExercisesJson,
    serializeExercisesJson,
    sortedPairId,
    formatTimeShort,
    formatDateTime,
    BANNER_WIDGET_DESIGN_MODELS,
    DEFAULT_WIDGET_API_CONFIG,
    DEFAULT_BANNER_WIDGETS,
    normalizeWidgetDesignModel,
    normalizeWidgetApiConfig,
    normalizeBannerWidgets,

    isReady() { return !!db; },
    getStatus() { return status; },
    getLastError() { return lastError; },
    getProjectId() { return DEFAULT_PROJECT_META.projectId; },
    hasApiKey() { return !!resolveConfig(); },

    setManualApiKey(key) {
      const trimmed = String(key || "").trim().replace(/^["']+|["']+$/g, "").trim();
      if (!trimmed || trimmed === "YOUR_FIREBASE_WEB_API_KEY") return false;
      try { sessionStorage.setItem("fk_cloud_api_key", trimmed); } catch (_) {}
      try { localStorage.setItem("fk_cloud_api_key", trimmed); } catch (_) {}
      global.FITNESSKIND_CLOUD_CONFIG = Object.assign({}, DEFAULT_PROJECT_META, global.FITNESSKIND_CLOUD_CONFIG || {}, { apiKey: trimmed });
      db = null;
      status = "uninitialized";
      lastError = null;
      return init();
    },

    async saveAndConnectApiKey(key) {
      const trimmed = String(key || "").trim().replace(/^["']+|["']+$/g, "").trim();
      if (!trimmed || trimmed === "YOUR_FIREBASE_WEB_API_KEY") {
        throw new Error("Bitte einen gültigen Firebase Web API-Key eingeben.");
      }
      try { sessionStorage.setItem("fk_cloud_api_key", trimmed); } catch (_) {}
      try { localStorage.setItem("fk_cloud_api_key", trimmed); } catch (_) {}
      global.FITNESSKIND_CLOUD_CONFIG = Object.assign({}, DEFAULT_PROJECT_META, global.FITNESSKIND_CLOUD_CONFIG || {}, { apiKey: trimmed });

      const bridge = global.FKDesktop || global.FKAppDesktop;
      if (bridge && typeof bridge.saveCloudApiKey === "function") {
        const saved = await bridge.saveCloudApiKey(trimmed);
        if (saved && saved.ok === false && saved.error) {
          throw new Error(saved.error);
        }
      }

      if (global.firebase && Array.isArray(global.firebase.apps) && global.firebase.apps.length) {
        const currentOpts = (global.firebase.apps[0] && global.firebase.apps[0].options) || {};
        if (currentOpts.apiKey !== trimmed) {
          await Promise.all(global.firebase.apps.map(a => {
            try { return a.delete(); } catch (_) { return Promise.resolve(); }
          })).catch(() => {});
        }
      }
      db = null;
      status = "uninitialized";
      lastError = null;
      const connected = init();
      return { connected, status, lastError: lastError || "" };
    },

    // ---- FIREBASE CUSTOM-TOKEN AUTH BRIDGE (erhaelt alle bestehenden Daten 1:1) ----
    _getAuthBridgeBaseUrl() {
      const cfg = (typeof global !== "undefined" && global.FITNESSKIND_CLOUD_CONFIG) ? global.FITNESSKIND_CLOUD_CONFIG : {};
      const custom = String(cfg.authBridgeUrl || cfg.bitmeWorkerUrl || "").trim().replace(/\/+$/, "");
      if (custom && /^https:\/\//i.test(custom)) return custom;
      return "https://fitnesskind-bitme-3d-worker-528142173067.europe-west3.run.app";
    },

    async _signInWithCustomToken(customToken) {
      if (!customToken) return false;
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const authApi = (global.firebase && typeof global.firebase.auth === "function") ? global.firebase.auth() : auth;
      if (!authApi || typeof authApi.signInWithCustomToken !== "function") {
        throw new Error("Firebase Auth SDK nicht geladen – bitte Seite mit Strg+F5 neu laden.");
      }
      try {
        if (global.firebase && global.firebase.auth && global.firebase.auth.Auth && global.firebase.auth.Auth.Persistence) {
          await authApi.setPersistence(global.firebase.auth.Auth.Persistence.LOCAL).catch(() => {});
        }
      } catch (_) {}
      await authApi.signInWithCustomToken(String(customToken));
      return true;
    },

    async _callAuthBridge(path, method, body) {
      const base = this._getAuthBridgeBaseUrl();
      const resp = await fetch(base + path, {
        method: method || "GET",
        headers: body ? { "Content-Type": "application/json", "Accept": "application/json" } : { "Accept": "application/json" },
        body: body ? JSON.stringify(body) : undefined
      });
      let data = null;
      try { data = await resp.json(); } catch (_) {}
      return { httpStatus: resp.status, ok: resp.ok, data: data || {} };
    },

    async signOutFirebase() {
      try {
        const authApi = (global.firebase && typeof global.firebase.auth === "function") ? global.firebase.auth() : auth;
        if (authApi && typeof authApi.signOut === "function") {
          await authApi.signOut();
        }
      } catch (_) {}
    },

    async waitForFirebaseAuth(timeoutMs) {
      try {
        if (!init()) return null;
        const authApi = (global.firebase && typeof global.firebase.auth === "function") ? global.firebase.auth() : auth;
        if (!authApi) return null;
        if (authApi.currentUser) return authApi.currentUser;
        if (typeof authApi.onAuthStateChanged !== "function") return null;
        return await new Promise((resolve) => {
          let settled = false;
          let unsub = null;
          const finish = (u) => {
            if (settled) return;
            settled = true;
            try { if (typeof unsub === "function") unsub(); } catch (_) {}
            resolve(u || null);
          };
          const timer = setTimeout(() => finish(authApi.currentUser || null), Number(timeoutMs) || 2500);
          unsub = authApi.onAuthStateChanged((u) => {
            clearTimeout(timer);
            finish(u || null);
          });
        });
      } catch (_) {
        return null;
      }
    },

    // ---- AUTH & USER PROFILE ----
    async loginUser(rawUsername, rawPassword) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const rawUserTrim = String(rawUsername || "").trim();
      const pwRaw = String(rawPassword == null ? "" : rawPassword);
      if (!rawUserTrim || !pwRaw) return { ok: false, reason: "not_found" };

      const bridge = await this._callAuthBridge("/api/auth/login-user", "POST", {
        username: rawUserTrim,
        password: pwRaw,
        isAlreadyHashed: false
      });
      const res = bridge.data || {};
      if (!bridge.ok || !res.ok) {
        if (res.reason === "not_found" || res.reason === "wrong_password" || res.reason === "blocked") {
          return { ok: false, reason: res.reason, errorGerman: res.errorGerman || "" };
        }
        throw new Error(res.errorGerman || `Anmeldung fehlgeschlagen (HTTP ${bridge.httpStatus}).`);
      }

      await this._signInWithCustomToken(res.customToken);
      const mapped = mapFirestoreUser(res.docId || res.uid, res.user || {});
      return { ok: true, user: mapped };
    },

    // ---- WEBTOOL-EXKLUSIVE ADMIN-KONTEN (betrifft ausschließlich das WebTool, nie WebApp/Android) ----
    async _readAdminUniquenessState(excludeDocId) {
      const excl = String(excludeDocId || "").trim();
      const snap = await db.collection("webtool_admins").get();
      const pnrMap = new Map();
      const allPnrSeen = new Set();
      const userSet = new Set();
      let maxExistingNum = 0;
      let hasMissingPnr = false;
      let hasDuplicatePnr = false;
      snap.docs.forEach(doc => {
        const d = doc.data() || {};
        const pnrRaw = String(d.personnelNumber || "").trim();
        const num = parsePersonnelNumeric(pnrRaw);
        if (num > maxExistingNum) maxExistingNum = num;
        const normPnrAll = normalizePersonnelNumber(pnrRaw);
        if (!normPnrAll) {
          hasMissingPnr = true;
        } else if (allPnrSeen.has(normPnrAll)) {
          hasDuplicatePnr = true;
        } else {
          allPnrSeen.add(normPnrAll);
        }
        if (doc.id === excl) return;
        if (normPnrAll) {
          const dispName = [d.firstName, d.lastName].filter(Boolean).join(" ").trim() || d.view_username || d.save_username || doc.id;
          pnrMap.set(normPnrAll, { docId: doc.id, name: dispName });
        }
        const su = String(d.save_username || "").trim().toLowerCase();
        if (su) userSet.add(su);
      });
      return { pnrMap, userSet, maxExistingNum, hasMissingPnr, hasDuplicatePnr };
    },

    async ensurePersonnelNumbersAssigned() {
      if (!init()) return { changed: false, maxNumber: 0 };
      try {
        const snap = await db.collection("webtool_admins").get();
        const docs = (snap.docs || []).map(doc => ({ docId: doc.id, data: doc.data() || {} }));
        if (!docs.length) return { changed: false, maxNumber: 0 };

        const sorted = docs.slice().sort((x, y) => {
          const tx = Number(x.data.createdAt || 0) || Number.MAX_SAFE_INTEGER;
          const ty = Number(y.data.createdAt || 0) || Number.MAX_SAFE_INTEGER;
          if (tx !== ty) return tx - ty;
          const rx = x.data.role === "staff" ? 1 : 0;
          const ry = y.data.role === "staff" ? 1 : 0;
          if (rx !== ry) return rx - ry;
          return String(x.docId).localeCompare(String(y.docId));
        });

        const usedNorm = new Set();
        const assignedUpdates = new Map();
        const needsAssign = [];

        const firstAdmin = sorted.find(x => x.data.role !== "staff") || null;
        const firstAdminHasNoPnr = !!(firstAdmin && !normalizePersonnelNumber(firstAdmin.data.personnelNumber));
        const norm0001 = normalizePersonnelNumber("0001");
        const nonAdminHolds0001 = firstAdminHasNoPnr && sorted.some(x =>
          x !== firstAdmin && normalizePersonnelNumber(x.data.personnelNumber) === norm0001
        );

        if (nonAdminHolds0001 && firstAdmin) {
          usedNorm.add(norm0001);
          assignedUpdates.set(firstAdmin.docId, "0001");
        }

        sorted.forEach(item => {
          if (assignedUpdates.has(item.docId)) return;
          const rawPnr = String(item.data.personnelNumber || "").trim();
          const norm = normalizePersonnelNumber(rawPnr);
          if (!norm || usedNorm.has(norm) || (nonAdminHolds0001 && norm === norm0001)) {
            needsAssign.push(item);
          } else {
            usedNorm.add(norm);
          }
        });

        let nextNum = 1;
        needsAssign.forEach(item => {
          while (usedNorm.has(normalizePersonnelNumber(formatPersonnelNumber(nextNum)))) {
            nextNum++;
          }
          const nextPnr = formatPersonnelNumber(nextNum);
          usedNorm.add(normalizePersonnelNumber(nextPnr));
          assignedUpdates.set(item.docId, nextPnr);
          nextNum++;
        });

        if (assignedUpdates.size > 0) {
          const now = Date.now();
          const batch = db.batch();
          assignedUpdates.forEach((pnr, docId) => {
            batch.set(db.collection("webtool_admins").doc(docId), {
              personnelNumber: pnr,
              updatedAt: now
            }, { merge: true });
          });
          await batch.commit();
        }

        let maxNum = 0;
        sorted.forEach(item => {
          const finalPnr = assignedUpdates.get(item.docId) || String(item.data.personnelNumber || "").trim();
          const n = parsePersonnelNumeric(finalPnr);
          if (n > maxNum) maxNum = n;
        });
        if (maxNum > 0) {
          await this._bumpPersonnelCounterIfNeeded(maxNum);
        }

        return { changed: assignedUpdates.size > 0, maxNumber: maxNum };
      } catch (err) {
        console.warn("ensurePersonnelNumbersAssigned:", err);
        return { changed: false, maxNumber: 0 };
      }
    },

    async previewNextPersonnelNumber() {
      if (!init()) return "0001";
      try {
        let uniq = await this._readAdminUniquenessState("");
        if (uniq.hasMissingPnr || uniq.hasDuplicatePnr) {
          await this.ensurePersonnelNumbersAssigned().catch(() => {});
          uniq = await this._readAdminUniquenessState("");
        }
        const counterSnap = await db.collection("webtool_config").doc("personnel_counter").get().catch(() => null);
        const storedLast = counterSnap && counterSnap.exists ? Number((counterSnap.data() || {}).lastNumber || 0) : 0;
        let candidate = Math.max(storedLast, uniq.maxExistingNum) + 1;
        while (uniq.pnrMap.has(normalizePersonnelNumber(formatPersonnelNumber(candidate)))) {
          candidate++;
        }
        return formatPersonnelNumber(candidate);
      } catch (_) {
        return "0001";
      }
    },

    async _allocateNextPersonnelNumber(excludeDocId) {
      let uniq = await this._readAdminUniquenessState(excludeDocId);
      if (!excludeDocId && (uniq.hasMissingPnr || uniq.hasDuplicatePnr)) {
        await this.ensurePersonnelNumbersAssigned().catch(() => {});
        uniq = await this._readAdminUniquenessState(excludeDocId);
      }
      const counterRef = db.collection("webtool_config").doc("personnel_counter");
      try {
        return await db.runTransaction(async tx => {
          const snap = await tx.get(counterRef);
          const storedLast = snap.exists ? Number((snap.data() || {}).lastNumber || 0) : 0;
          let candidate = Math.max(storedLast, uniq.maxExistingNum) + 1;
          while (uniq.pnrMap.has(normalizePersonnelNumber(formatPersonnelNumber(candidate)))) {
            candidate++;
          }
          const formatted = formatPersonnelNumber(candidate);
          tx.set(counterRef, {
            lastNumber: candidate,
            lastFormatted: formatted,
            updatedAt: Date.now()
          }, { merge: true });
          return formatted;
        });
      } catch (_) {
        let candidate = uniq.maxExistingNum + 1;
        while (uniq.pnrMap.has(normalizePersonnelNumber(formatPersonnelNumber(candidate)))) {
          candidate++;
        }
        return formatPersonnelNumber(candidate);
      }
    },

    async _bumpPersonnelCounterIfNeeded(numVal) {
      const n = Number(numVal || 0);
      if (!Number.isFinite(n) || n <= 0) return;
      const counterRef = db.collection("webtool_config").doc("personnel_counter");
      await db.runTransaction(async tx => {
        const snap = await tx.get(counterRef);
        const storedLast = snap.exists ? Number((snap.data() || {}).lastNumber || 0) : 0;
        if (n > storedLast) {
          tx.set(counterRef, {
            lastNumber: n,
            lastFormatted: formatPersonnelNumber(n),
            updatedAt: Date.now()
          }, { merge: true });
        }
      }).catch(() => {});
    },

    async hasWebToolAdmin() {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      try {
        const bridge = await this._callAuthBridge("/api/auth/bootstrap-status", "GET", null);
        if (bridge.ok && bridge.data && bridge.data.ok) {
          return Boolean(bridge.data.hasWebToolAdmin);
        }
      } catch (_) {}
      const snap = await db.collection("webtool_admins").limit(1).get();
      return !snap.empty;
    },

    async createWebToolAdmin(payload) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const firstName = String((payload && payload.firstName) || "").trim();
      const lastName = String((payload && payload.lastName) || "").trim();
      const email = String((payload && payload.email) || "").trim();
      const phone = String((payload && payload.phone) || "").trim();
      const viewUsername = String((payload && payload.username) || "").trim();
      const rawPassword = String((payload && payload.password) == null ? "" : payload.password);

      if (!firstName || !lastName || !email || !phone || !viewUsername || !rawPassword) {
        return { ok: false, reason: "missing_fields" };
      }
      if (!isLatinNameOnly(firstName) || !isLatinNameOnly(lastName)) {
        return { ok: false, reason: "invalid_name_chars" };
      }

      const loginId = viewUsername.replace(/\s+/g, "");
      const saveUsername = loginId.toLowerCase();
      const uniq = await this._readAdminUniquenessState("");
      if (uniq.userSet.has(saveUsername)) {
        return { ok: false, reason: "username_taken" };
      }
      const dupSnap = await db.collection("webtool_admins").where("save_username", "==", saveUsername).limit(1).get();
      if (!dupSnap.empty) {
        return { ok: false, reason: "username_taken" };
      }

      const reqPnr = String((payload && payload.personnelNumber) || "").trim();
      let personnelNumber = "";
      if (reqPnr) {
        const conflict = uniq.pnrMap.get(normalizePersonnelNumber(reqPnr));
        if (conflict) {
          return { ok: false, reason: "personnel_number_taken", conflictName: conflict.name };
        }
        personnelNumber = reqPnr;
        await this._bumpPersonnelCounterIfNeeded(parsePersonnelNumeric(personnelNumber));
      } else {
        personnelNumber = await this._allocateNextPersonnelNumber("");
      }

      const hashedPassword = (await hashPassword(rawPassword)).toLowerCase();
      const uid = "WT-ADMIN-" + Date.now();
      const docData = {
        uid,
        view_username: viewUsername,
        loginId,
        save_username: saveUsername,
        password: hashedPassword,
        firstName,
        lastName,
        personnelNumber,
        email,
        phone,
        role: "studio_admin",
        isAdmin: true,
        isWebToolAdmin: true,
        verified: false,
        profilePicUrl: "default",
        categories: ["admin"],
        backupCategories: [],
        createdByInitialUid: String((payload && payload.createdByInitialUid) || ""),
        createdByInitialUser: String((payload && payload.createdByInitialUser) || ""),
        createdAt: Date.now()
      };

      const docRef = await db.collection("webtool_admins").add(docData);
      await this.ensureCategoryAdminBackups().catch(() => {});
      const freshDoc = await db.collection("webtool_admins").doc(docRef.id).get().catch(() => null);
      return {
        ok: true,
        admin: mapWebToolAdminDoc(docRef.id, (freshDoc && freshDoc.exists) ? freshDoc.data() : docData)
      };
    },

    async loginWebToolAdmin(rawUsername, rawPassword) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const rawUserTrim = String(rawUsername || "").trim();
      const pwRaw = String(rawPassword == null ? "" : rawPassword);
      if (!rawUserTrim || !pwRaw) return { ok: false, reason: "not_found" };

      const bridge = await this._callAuthBridge("/api/auth/login-admin", "POST", {
        username: rawUserTrim,
        password: pwRaw
      });
      const res = bridge.data || {};
      if (!bridge.ok || !res.ok) {
        if (res.reason === "not_found" || res.reason === "wrong_password" || res.reason === "blocked") {
          return { ok: false, reason: res.reason, errorGerman: res.errorGerman || "" };
        }
        throw new Error(res.errorGerman || `Admin-Anmeldung fehlgeschlagen (HTTP ${bridge.httpStatus}).`);
      }

      await this._signInWithCustomToken(res.customToken);
      return {
        ok: true,
        user: mapWebToolAdminDoc(res.uid, Object.assign({}, res.admin || {}, { lastLoginAt: Date.now() }))
      };
    },

    async getAllWebToolAdmins() {
      if (!init()) return [];
      try {
        const snap = await db.collection("webtool_admins").get();
        return snap.docs
          .map(doc => mapWebToolAdminDoc(doc.id, doc.data()))
          .filter(Boolean)
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      } catch (_) {
        return [];
      }
    },

    subscribeWebToolAdmins(onUpdate) {
      if (!init()) return () => {};
      return db.collection("webtool_admins").onSnapshot(snap => {
        const list = snap.docs
          .map(doc => mapWebToolAdminDoc(doc.id, doc.data()))
          .filter(Boolean)
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        onUpdate(list);
      }, () => {});
    },

    subscribeWebToolAdminById(docId, onChange, onDeleted) {
      if (!init() || !docId) return () => {};
      const ref = db.collection("webtool_admins").doc(String(docId));
      const unsub = ref.onSnapshot(
        { includeMetadataChanges: true },
        async doc => {
          if (doc.exists) {
            const mapped = mapWebToolAdminDoc(doc.id, doc.data());
            if (mapped && typeof onChange === "function") onChange(mapped);
            return;
          }
          if (typeof onDeleted !== "function") return;
          if (!doc.metadata.fromCache) {
            onDeleted("deleted");
            return;
          }
          try {
            const srv = await ref.get({ source: "server" });
            if (!srv.exists) onDeleted("deleted");
          } catch (_) {}
        },
        () => {}
      );
      return trackUnsub(unsub);
    },

    async saveWebToolAdmin(payload) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const p = payload || {};
      const docId = String(p.docId || "").trim();
      const firstName = String(p.firstName || "").trim();
      const lastName = String(p.lastName || "").trim();
      const email = String(p.email || "").trim();
      const phone = String(p.phone || "").trim();
      const rawLoginId = String(p.loginId || p.save_username || p.username || p.view_username || "").trim();
      const profileName = String(p.profileName || p.view_username || rawLoginId).trim();
      const rawPassword = String(p.password == null ? "" : p.password);
      const role = p.role === "staff" ? "staff" : "studio_admin";
      const isAdmin = role === "studio_admin";
      const staffTitle = String(p.staffTitle || "").trim() || (isAdmin ? "Administrator" : "Mitarbeiter");
      const studio = String(p.studio || "").trim() || "Alle Studios";
      const notes = String(p.notes || "").trim();
      const verified = p.verified !== undefined ? !!p.verified : true;
      const isBlocked = !!p.isBlocked;
      const rawCats = Array.isArray(p.categories) ? p.categories.map(c => String(c || "").trim()).filter(Boolean) : [];
      const catsLowerForPerms = rawCats.map(c => c.toLowerCase());
      const defaultPerms = isAdmin
        ? { webapp: true, inhalte: true, webseite: true, kunden: true, intern: true, chat: true, finanzen: true }
        : { webapp: true, inhalte: true, webseite: false, kunden: true, intern: false, chat: catsLowerForPerms.includes("kundenservice"), finanzen: false };
      const permissions = (p.permissions && typeof p.permissions === "object")
        ? Object.assign({}, defaultPerms, p.permissions)
        : defaultPerms;

      const realCats = rawCats.filter(c => c.toLowerCase() !== "keine");
      const finalCats = realCats.length ? realCats : (rawCats.length ? ["keine"] : []);
      const isKeineCategory = !realCats.length && finalCats.includes("keine");
      const normRealSet = new Set(realCats.map(c => c.toLowerCase()));
      const preservedBackupCats = isKeineCategory
        ? []
        : (Array.isArray(p.backupCategories)
            ? p.backupCategories.map(c => String(c || "").trim().toLowerCase()).filter(c => normRealSet.has(c))
            : []);
      const backupCatSet = new Set(preservedBackupCats);

      if (!firstName || !lastName || !isLatinNameOnly(firstName) || !isLatinNameOnly(lastName)) {
        return { ok: false, reason: "invalid_name_chars" };
      }
      if (!isKeineCategory && !rawLoginId) return { ok: false, reason: "missing_username" };
      if (!docId && rawPassword.length < 6) return { ok: false, reason: "password_too_short" };
      if (docId && rawPassword.length > 0 && rawPassword.length < 6) return { ok: false, reason: "password_too_short" };

      const uniq = await this._readAdminUniquenessState(docId);

      let finalLoginId = isKeineCategory ? "" : rawLoginId.replace(/\s+/g, "");
      let saveUsername = isKeineCategory ? "" : finalLoginId.toLowerCase();
      if (!isKeineCategory) {
        if (p.autoGenerateLoginId && uniq.userSet.has(saveUsername)) {
          const fCap = capitalizeFirst(slugifyLoginPart(firstName));
          const lCap = capitalizeFirst(slugifyLoginPart(lastName));
          const cCap = capitalizeFirst(slugifyLoginPart(p.primaryCategoryKey || ""));
          const altWithLast = (fCap && lCap && cCap) ? `${fCap}.${lCap}.${cCap}` : "";
          if (altWithLast && !uniq.userSet.has(altWithLast.toLowerCase())) {
            finalLoginId = altWithLast;
            saveUsername = altWithLast.toLowerCase();
          } else {
            let suffix = 2;
            while (uniq.userSet.has((finalLoginId + suffix).toLowerCase())) suffix++;
            finalLoginId = `${finalLoginId}${suffix}`;
            saveUsername = finalLoginId.toLowerCase();
          }
        }
        if (uniq.userSet.has(saveUsername)) {
          return { ok: false, reason: "username_taken" };
        }
        const dupSnap = await db.collection("webtool_admins").where("save_username", "==", saveUsername).limit(5).get();
        const hasConflict = dupSnap.docs.some(d => d.id !== docId);
        if (hasConflict) return { ok: false, reason: "username_taken" };
      }

      const beforeSnap = docId ? await db.collection("webtool_admins").doc(docId).get() : null;
      const beforeData = (beforeSnap && beforeSnap.exists) ? (beforeSnap.data() || {}) : {};
      const existingPnr = docId ? String(beforeData.personnelNumber || "").trim() : "";
      const requestedPnr = String(p.personnelNumber || "").trim();

      let finalPnr = "";
      if (docId && existingPnr) {
        if (requestedPnr && normalizePersonnelNumber(requestedPnr) !== normalizePersonnelNumber(existingPnr) && !p.forceChangePersonnelNumber) {
          return { ok: false, reason: "personnel_number_immutable", personnelNumber: existingPnr };
        }
        finalPnr = existingPnr;
      } else if (p.autoAssignPersonnelNumber || !requestedPnr) {
        finalPnr = await this._allocateNextPersonnelNumber(docId);
      } else {
        const pnrConflict = uniq.pnrMap.get(normalizePersonnelNumber(requestedPnr));
        if (pnrConflict) {
          return { ok: false, reason: "personnel_number_taken", conflictName: pnrConflict.name };
        }
        finalPnr = requestedPnr;
        await this._bumpPersonnelCounterIfNeeded(parsePersonnelNumeric(finalPnr));
      }

      if (finalPnr) {
        const finalConflict = uniq.pnrMap.get(normalizePersonnelNumber(finalPnr));
        if (finalConflict) {
          return { ok: false, reason: "personnel_number_taken", conflictName: finalConflict.name };
        }
      }

      const now = Date.now();
      const resolvedDisplayName = profileName || finalLoginId || saveUsername || (isKeineCategory ? "Keine" : firstName);
      const baseData = {
        view_username: resolvedDisplayName,
        profileName: resolvedDisplayName,
        loginId: finalLoginId,
        save_username: saveUsername,
        firstName,
        lastName,
        personnelNumber: finalPnr,
        email,
        phone,
        phoneLandline: String(p.phoneLandline || "").trim(),
        role,
        staffTitle,
        studio,
        isAdmin,
        isWebToolAdmin: true,
        verified,
        isBlocked,
        permissions,
        categories: finalCats,
        backupCategories: preservedBackupCats,
        notes,
        updatedAt: now
      };

      if (rawPassword) {
        baseData.password = (await hashPassword(rawPassword)).toLowerCase();
      }

      if (docId) {
        const prevRealCats = (Array.isArray(beforeData.categories) ? beforeData.categories : [])
          .map(c => String(c || "").trim().toLowerCase())
          .filter(c => c && c !== "keine");
        const normCats = realCats.map(c => c.toLowerCase()).filter(Boolean);
        const photoSyncCats = normCats.filter(c => !backupCatSet.has(c));
        const primaryCatChanged = !!(prevRealCats.length && photoSyncCats.length && prevRealCats[0] !== photoSyncCats[0]);

        if (isKeineCategory || primaryCatChanged) {
          // Kategorie auf "Keine" zurückgesetzt oder Erst-Kategorie gewechselt: Mitarbeiter-Foto auf Standard zurücksetzen
          baseData.profilePicUrl = "default";
          baseData.photoUpdatedAt = 0;
        }

        const curPic = isKeineCategory || primaryCatChanged ? "" : String(beforeData.profilePicUrl || "").trim();
        const hasOwnPic = !!(curPic && curPic !== "default");
        const ownPicAt = Number(beforeData.photoUpdatedAt || beforeData.updatedAt || 0);
        if (!hasOwnPic && photoSyncCats.length && !isKeineCategory) {
          let inheritedPic = "";
          let inheritedAt = 0;
          for (const cat of photoSyncCats) {
            try {
              const catSnap = await db.collection("users").doc(cat).get();
              const cd = catSnap.exists ? (catSnap.data() || {}) : null;
              const pic = cd && cd.profilePicUrl ? String(cd.profilePicUrl).trim() : "";
              const ts = Number((cd && (cd.photoUpdatedAt || cd.updatedAt)) || 0);
              if (pic && pic !== "default" && ts >= inheritedAt) {
                inheritedPic = pic;
                inheritedAt = ts;
              }
            } catch (_) {}
          }
          if (inheritedPic) {
            baseData.profilePicUrl = inheritedPic;
            baseData.photoUpdatedAt = inheritedAt || now;
          }
        }
        await db.collection("webtool_admins").doc(docId).set(baseData, { merge: true });
        if (hasOwnPic && photoSyncCats.length && !isKeineCategory) {
          const catLabels = {
            kundenservice: "Kundenservice",
            trainer: "Trainer",
            studioleitung: "Studioleitung",
            redakteur: "Redakteur / Marketing",
            empfang: "Empfang & Service",
            service: "Service",
            admin: "Admin"
          };
          for (const cat of photoSyncCats) {
            try {
              const catRef = db.collection("users").doc(cat);
              const catSnap = await catRef.get();
              const cd = catSnap.exists ? (catSnap.data() || {}) : {};
              const catPic = String(cd.profilePicUrl || "").trim();
              if (!catPic || catPic === "default") {
                const label = catLabels[cat] || cat;
                const catPayload = {
                  profilePicUrl: curPic,
                  photoUpdatedAt: ownPicAt || now,
                  updatedAt: now,
                  isServiceAccount: true
                };
                if (!cd.uid) catPayload.uid = cat;
                if (!cd.save_username) catPayload.save_username = cat;
                if (!cd.view_username) catPayload.view_username = label;
                if (!cd.profileName) catPayload.profileName = label;
                if (!cd.accountStatus) {
                  catPayload.accountStatus = "member";
                  catPayload.isMember = true;
                  catPayload.isGuest = false;
                }
                await catRef.set(catPayload, { merge: true });
              }
            } catch (_) {}
          }
        }
        await this.ensureCategoryAdminBackups().catch(() => {});
        const fresh = await db.collection("webtool_admins").doc(docId).get();
        return { ok: true, admin: mapWebToolAdminDoc(docId, fresh.exists ? fresh.data() : baseData) };
      } else {
        const uid = (isAdmin ? "WT-ADMIN-" : "WT-STAFF-") + now;
        let initialPic = "default";
        let initialPicAt = 0;
        const normNewCats = realCats.map(c => c.toLowerCase()).filter(c => c && !backupCatSet.has(c));
        for (const cat of normNewCats) {
          try {
            const catSnap = await db.collection("users").doc(String(cat)).get();
            const cd = catSnap.exists ? (catSnap.data() || {}) : null;
            const pic = cd && cd.profilePicUrl ? String(cd.profilePicUrl).trim() : "";
            const ts = Number((cd && (cd.photoUpdatedAt || cd.updatedAt)) || 0);
            if (pic && pic !== "default" && ts >= initialPicAt) {
              initialPic = pic;
              initialPicAt = ts;
            }
          } catch (_) {}
        }
        const newDoc = Object.assign({
          uid,
          profilePicUrl: initialPic,
          photoUpdatedAt: initialPicAt,
          createdAt: now,
          lastLoginAt: 0
        }, baseData);
        const ref = await db.collection("webtool_admins").add(newDoc);
        await this.ensureCategoryAdminBackups().catch(() => {});
        const freshNew = await db.collection("webtool_admins").doc(ref.id).get().catch(() => null);
        return { ok: true, admin: mapWebToolAdminDoc(ref.id, (freshNew && freshNew.exists) ? freshNew.data() : newDoc) };
      }
    },

    async ensureCategoryAdminBackups() {
      if (!init()) return { changed: false, backupAdminId: "", backupCategories: [] };
      try {
        const snap = await db.collection("webtool_admins").get();
        const docs = (snap.docs || []).map(doc => ({ docId: doc.id, data: doc.data() || {} }));
        const sortedAdmins = docs
          .filter(x => x.data.role !== "staff")
          .sort((x, y) => {
            const tx = Number(x.data.createdAt || 0) || Number.MAX_SAFE_INTEGER;
            const ty = Number(y.data.createdAt || 0) || Number.MAX_SAFE_INTEGER;
            return (tx - ty) || String(x.docId).localeCompare(String(y.docId));
          });
        const backupAdminDoc = sortedAdmins.find(x => !x.data.isBlocked) || sortedAdmins[0] || null;
        const explicitByDocId = new Map();
        const coveredActiveCats = new Set();

        docs.forEach(item => {
          const rawCats = Array.isArray(item.data.categories)
            ? item.data.categories.map(c => String(c || "").trim().toLowerCase()).filter(Boolean)
            : [];
          const prevBackupSet = new Set(
            Array.isArray(item.data.backupCategories)
              ? item.data.backupCategories.map(c => String(c || "").trim().toLowerCase()).filter(Boolean)
              : []
          );
          const explicitCats = rawCats.filter(c => c !== "keine" && !prevBackupSet.has(c));
          explicitByDocId.set(item.docId, explicitCats);
          if (!item.data.isBlocked) {
            explicitCats.forEach(c => coveredActiveCats.add(c));
          }
        });

        const neededBackupCats = REQUIRED_STAFF_CATEGORY_DEFS
          .map(c => c.key)
          .filter(k => !coveredActiveCats.has(k));

        const now = Date.now();
        let changed = false;
        const batch = db.batch();
        const sameArr = (x, y) => x.length === y.length && x.every((v, idx) => v === y[idx]);

        docs.forEach(item => {
          const rawCats = Array.isArray(item.data.categories)
            ? item.data.categories.map(c => String(c || "").trim().toLowerCase()).filter(Boolean)
            : [];
          const prevBackups = Array.isArray(item.data.backupCategories)
            ? item.data.backupCategories.map(c => String(c || "").trim().toLowerCase()).filter(Boolean)
            : [];
          const explicitCats = explicitByDocId.get(item.docId) || [];

          if (backupAdminDoc && item.docId === backupAdminDoc.docId) {
            const explicitSet = new Set(explicitCats);
            const nextBackupCats = neededBackupCats.filter(k => !explicitSet.has(k));
            const nextCats = explicitCats.slice();
            if (!nextCats.includes("admin") && item.data.role !== "staff") {
              nextCats.unshift("admin");
            }
            nextBackupCats.forEach(k => {
              if (!nextCats.includes(k)) nextCats.push(k);
            });
            if (!sameArr(rawCats, nextCats) || !sameArr(prevBackups, nextBackupCats)) {
              batch.set(db.collection("webtool_admins").doc(item.docId), {
                categories: nextCats,
                backupCategories: nextBackupCats,
                updatedAt: now
              }, { merge: true });
              changed = true;
            }
          } else if (prevBackups.length > 0) {
            const nextCats = explicitCats.length
              ? explicitCats
              : (item.data.role !== "staff" ? ["admin"] : (rawCats.includes("keine") ? ["keine"] : []));
            if (!sameArr(rawCats, nextCats) || prevBackups.length > 0) {
              batch.set(db.collection("webtool_admins").doc(item.docId), {
                categories: nextCats,
                backupCategories: [],
                updatedAt: now
              }, { merge: true });
              changed = true;
            }
          }
        });

        if (changed) {
          await batch.commit();
        }

        const backupUid = backupAdminDoc ? String(backupAdminDoc.data.uid || backupAdminDoc.docId || "") : "";
        const backupName = backupAdminDoc
          ? ([backupAdminDoc.data.firstName, backupAdminDoc.data.lastName].filter(Boolean).join(" ").trim() ||
             backupAdminDoc.data.profileName || backupAdminDoc.data.view_username || "Admin")
          : "";
        const serviceDefs = REQUIRED_STAFF_CATEGORY_DEFS.concat([{ key: "admin", label: "Admin" }]);
        for (const cat of serviceDefs) {
          try {
            const catRef = db.collection("users").doc(cat.key);
            const catSnap = await catRef.get();
            const existing = catSnap.exists ? (catSnap.data() || {}) : null;
            const isBackupForCat = neededBackupCats.includes(cat.key);
            if (!existing) {
              await catRef.set({
                uid: cat.key,
                save_username: cat.key,
                view_username: cat.label,
                profileName: cat.label,
                firstName: cat.label,
                lastName: "",
                profilePicUrl: "default",
                isServiceAccount: true,
                accountStatus: "member",
                isMember: true,
                isGuest: false,
                backupAdminUid: isBackupForCat ? backupUid : "",
                backupAdminName: isBackupForCat ? backupName : "",
                backupAdminActive: isBackupForCat,
                updatedAt: now
              }, { merge: true });
            } else {
              const patch = {};
              if (!existing.uid) patch.uid = cat.key;
              if (!existing.save_username) patch.save_username = cat.key;
              if (!existing.view_username) patch.view_username = cat.label;
              if (!existing.profileName) patch.profileName = cat.label;
              if (existing.isServiceAccount !== true) patch.isServiceAccount = true;
              if (!existing.accountStatus) {
                patch.accountStatus = "member";
                patch.isMember = true;
                patch.isGuest = false;
              }
              const targetUid = isBackupForCat ? backupUid : "";
              const targetName = isBackupForCat ? backupName : "";
              if (String(existing.backupAdminUid || "") !== targetUid ||
                  String(existing.backupAdminName || "") !== targetName ||
                  Boolean(existing.backupAdminActive) !== isBackupForCat) {
                patch.backupAdminUid = targetUid;
                patch.backupAdminName = targetName;
                patch.backupAdminActive = isBackupForCat;
              }
              if (Object.keys(patch).length) {
                patch.updatedAt = now;
                await catRef.set(patch, { merge: true });
              }
            }
          } catch (_) {}
        }

        return {
          changed,
          backupAdminId: backupAdminDoc ? backupAdminDoc.docId : "",
          backupCategories: neededBackupCats
        };
      } catch (err) {
        console.warn("ensureCategoryAdminBackups:", err);
        return { changed: false, backupAdminId: "", backupCategories: [] };
      }
    },

    async setWebToolAdminBlocked(docId, blocked) {
      if (!init() || !docId) throw new Error("Cloud nicht verfügbar");
      await db.collection("webtool_admins").doc(String(docId)).set({
        isBlocked: !!blocked,
        updatedAt: Date.now()
      }, { merge: true });
      await this.ensureCategoryAdminBackups().catch(() => {});
      return true;
    },

    async deleteWebToolAdmin(docId) {
      if (!init() || !docId) throw new Error("Cloud nicht verfügbar");
      await db.collection("webtool_admins").doc(String(docId)).delete();
      await this.ensureCategoryAdminBackups().catch(() => {});
      return true;
    },

    // ---- WEBSEITE KONFIGURATION (gesteuert über WebTool FK) ----
    async getWebseiteConfig() {
      if (!init()) return null;
      try {
        const doc = await db.collection("webtool_config").doc("webseite").get();
        return doc.exists ? (doc.data() || null) : null;
      } catch (_) {
        return null;
      }
    },

    async saveWebseiteConfig(config) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const payload = {
        websiteDomainUrl: String((config && config.websiteDomainUrl) || "").trim(),
        pricingBannerUrl: String((config && config.pricingBannerUrl) || ""),
        footerCategories: Array.isArray(config && config.footerCategories) ? config.footerCategories : [],
        updatedAt: Date.now()
      };
      await db.collection("webtool_config").doc("webseite").set(payload, { merge: true });
      return payload;
    },

    async getWebsiteBuilderProject() {
      if (!init()) return null;
      try {
        const doc = await db.collection("webtool_config").doc("webseite_builder").get();
        return doc.exists ? (doc.data() || null) : null;
      } catch (_) {
        return null;
      }
    },

    async saveWebsiteBuilderProject(project) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const payload = {
        version: Number((project && project.version) || 1),
        savedAt: Number((project && project.savedAt) || Date.now()),
        note: String((project && project.note) || ""),
        current: (project && project.current) || null,
        history: Array.isArray(project && project.history) ? project.history.slice(-15) : []
      };
      await db.collection("webtool_config").doc("webseite_builder").set(payload, { merge: true });
      return payload;
    },

    async getLiveWebseiteProject() {
      if (!init()) return null;
      try {
        const doc = await db.collection("webtool_config").doc("webseite_live").get();
        return doc.exists ? (doc.data() || null) : null;
      } catch (_) {
        return null;
      }
    },

    async saveLiveWebseiteProject(project) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const payload = {
        version: Number((project && project.version) || 1),
        savedAt: Number((project && project.savedAt) || Date.now()),
        note: String((project && project.note) || ""),
        current: (project && project.current) || null,
        history: Array.isArray(project && project.history) ? project.history.slice(-15) : []
      };
      await db.collection("webtool_config").doc("webseite_live").set(payload, { merge: true });
      return payload;
    },

    // ---- KI-AGENT GELERNTE BEARBEITUNGSFUNKTIONEN ----
    async getAgentLearnedTools() {
      if (!init()) return [];
      try {
        const doc = await db.collection("webtool_config").doc("webseite_agent_tools").get();
        if (!doc.exists) return [];
        const d = doc.data() || {};
        return Array.isArray(d.tools) ? d.tools : [];
      } catch (_) {
        return [];
      }
    },

    async saveAgentLearnedTools(tools) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const payload = {
        tools: Array.isArray(tools) ? tools : [],
        updatedAt: Date.now()
      };
      await db.collection("webtool_config").doc("webseite_agent_tools").set(payload, { merge: true });
      return payload;
    },

    // ---- WEBSEITE VERÖFFENTLICHUNGS- & ZEITPLANER ----
    async getWebseiteSchedules() {
      if (!init()) return [];
      try {
        const doc = await db.collection("webtool_config").doc("webseite_schedules").get();
        if (!doc.exists) return [];
        const d = doc.data() || {};
        return Array.isArray(d.plans) ? d.plans : [];
      } catch (_) {
        return [];
      }
    },

    async saveWebseiteSchedules(plans) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const payload = {
        plans: Array.isArray(plans) ? plans : [],
        updatedAt: Date.now()
      };
      await db.collection("webtool_config").doc("webseite_schedules").set(payload, { merge: true });
      return payload;
    },

    subscribeLiveWebseiteProject(onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("webtool_config").doc("webseite_live").onSnapshot(
        doc => { onUpdate(doc.exists ? (doc.data() || null) : null); },
        err => console.warn("subscribeLiveWebseiteProject:", err)
      );
      return trackUnsub(unsub);
    },

    subscribeWebseiteConfig(onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("webtool_config").doc("webseite").onSnapshot(
        doc => { onUpdate(doc.exists ? (doc.data() || null) : null); },
        err => console.warn("subscribeWebseiteConfig:", err)
      );
      return trackUnsub(unsub);
    },

    subscribeWebseiteSchedules(onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("webtool_config").doc("webseite_schedules").onSnapshot(
        doc => {
          const d = doc.exists ? (doc.data() || {}) : {};
          onUpdate(Array.isArray(d.plans) ? d.plans : []);
        },
        err => console.warn("subscribeWebseiteSchedules:", err)
      );
      return trackUnsub(unsub);
    },

    // ---- WEBTOOL BANKVERBINDUNG (webtool_config/bank_details) ----
    async getBankDetails() {
      if (!init()) return null;
      try {
        const doc = await db.collection("webtool_config").doc("bank_details").get();
        return doc.exists ? (doc.data() || null) : null;
      } catch (_) {
        return null;
      }
    },

    async saveBankDetails(details) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const payload = {
        accountHolder: String((details && details.accountHolder) || "").trim(),
        iban: String((details && details.iban) || "").trim(),
        bic: String((details && details.bic) || "").trim(),
        bankName: String((details && details.bankName) || "").trim(),
        updatedAt: Date.now()
      };
      await db.collection("webtool_config").doc("bank_details").set(payload, { merge: true });
      return payload;
    },

    // ---- WEBTOOL UNTERNEHMENSADRESSE & TICKET-PDF-ZEITPLAN / ARCHIV ----
    async getCompanyProfile() {
      if (!init()) return null;
      try {
        const doc = await db.collection("webtool_config").doc("company_profile").get();
        if (!doc.exists) return null;
        const d = doc.data() || {};
        return {
          companyName: String(d.companyName || ""),
          department: String(d.department || ""),
          street: String(d.street || ""),
          houseNumber: String(d.houseNumber || ""),
          zipCode: String(d.zipCode || ""),
          city: String(d.city || ""),
          country: String(d.country || "Deutschland"),
          email: String(d.email || ""),
          phone: String(d.phone || ""),
          footerNote: String(d.footerNote || ""),
          updatedAt: Number(d.updatedAt || 0)
        };
      } catch (_) {
        return null;
      }
    },

    async saveCompanyProfile(profile) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const p = profile || {};
      const payload = {
        companyName: String(p.companyName || "").trim(),
        department: String(p.department || "").trim(),
        street: String(p.street || "").trim(),
        houseNumber: String(p.houseNumber || "").trim(),
        zipCode: String(p.zipCode || "").trim(),
        city: String(p.city || "").trim(),
        country: String(p.country || "Deutschland").trim() || "Deutschland",
        email: String(p.email || "").trim(),
        phone: String(p.phone || "").trim(),
        footerNote: String(p.footerNote || "").trim(),
        updatedAt: Date.now()
      };
      await db.collection("webtool_config").doc("company_profile").set(payload, { merge: true });
      return payload;
    },

    subscribeCompanyProfile(onUpdate, onError) {
      const LS_KEY = "fk_webtool_company_profile_v1";
      const readLocal = () => {
        try {
          const parsed = JSON.parse(localStorage.getItem(LS_KEY) || "null");
          return parsed && typeof parsed === "object" ? parsed : null;
        } catch (_) {
          return null;
        }
      };
      const normalize = d => ({
        companyName: String(d.companyName || ""),
        department: String(d.department || ""),
        street: String(d.street || ""),
        houseNumber: String(d.houseNumber || ""),
        zipCode: String(d.zipCode || ""),
        city: String(d.city || ""),
        country: String(d.country || "Deutschland"),
        email: String(d.email || ""),
        phone: String(d.phone || ""),
        footerNote: String(d.footerNote || ""),
        updatedAt: Number(d.updatedAt || 0)
      });
      const localCached = readLocal();
      if (localCached && typeof onUpdate === "function") {
        onUpdate(normalize(localCached), { source: "Lokaler Cache", syncedAt: Date.now(), error: null });
      }
      if (!init()) {
        const errMsg = lastError || "Cloud nicht verfügbar";
        if (typeof onError === "function") onError(new Error(errMsg));
        return () => {};
      }
      const unsub = db.collection("webtool_config").doc("company_profile").onSnapshot(doc => {
        const data = doc.exists ? normalize(doc.data() || {}) : (localCached ? normalize(localCached) : null);
        if (data) {
          try { localStorage.setItem(LS_KEY, JSON.stringify(data)); } catch (_) {}
        }
        if (typeof onUpdate === "function") {
          onUpdate(data, { source: "Cloud (webtool_config/company_profile)", syncedAt: Date.now(), error: null });
        }
      }, err => {
        const msg = String((err && err.message) || err || "Listener-Fehler");
        if (typeof onError === "function") onError(new Error(msg));
      });
      return () => { try { unsub(); } catch (_) {} };
    },

    async getTicketPdfSchedule() {
      const def = { enabled: false, runHour: 0, scope: "alle", lastRunDate: "", lastRunAt: 0, lastRunCount: 0 };
      if (!init()) return def;
      try {
        const doc = await db.collection("webtool_config").doc("ticket_pdf_schedule").get();
        if (!doc.exists) return def;
        const d = doc.data() || {};
        return {
          enabled: !!d.enabled,
          runHour: Number.isFinite(Number(d.runHour)) ? Number(d.runHour) : 0,
          scope: String(d.scope || "alle"),
          lastRunDate: String(d.lastRunDate || ""),
          lastRunAt: Number(d.lastRunAt || 0),
          lastRunCount: Number(d.lastRunCount || 0)
        };
      } catch (_) {
        return def;
      }
    },

    async saveTicketPdfSchedule(cfg) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const c = cfg || {};
      const payload = {
        enabled: !!c.enabled,
        runHour: Number.isFinite(Number(c.runHour)) ? Number(c.runHour) : 0,
        scope: String(c.scope || "alle").trim() || "alle",
        lastRunDate: String(c.lastRunDate || ""),
        lastRunAt: Number(c.lastRunAt || 0),
        lastRunCount: Number(c.lastRunCount || 0),
        updatedAt: Date.now()
      };
      await db.collection("webtool_config").doc("ticket_pdf_schedule").set(payload, { merge: true });
      return payload;
    },

    async saveTicketPdfArchiveEntry(entry, pdfBlob) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const e = entry || {};
      const nowMs = Number(e.createdAt || Date.now());
      const archiveId = String(e.archiveId || ("tkpdf_" + nowMs + "_" + Math.random().toString(36).slice(2, 6)));
      let sha256Hex = "";
      let pdfUrl = "";
      if (pdfBlob) {
        try {
          if (global.crypto && global.crypto.subtle && typeof pdfBlob.arrayBuffer === "function") {
            const buf = await pdfBlob.arrayBuffer();
            const digest = await global.crypto.subtle.digest("SHA-256", buf);
            sha256Hex = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, "0")).join("");
          }
        } catch (_) {}
        if (storage) {
          try {
            const ref = storage.ref().child("ticket_pdfs/" + archiveId + ".pdf");
            await ref.put(pdfBlob, { contentType: "application/pdf" });
            pdfUrl = await ref.getDownloadURL();
          } catch (_) {
            pdfUrl = "";
          }
        }
      }
      const d = new Date(nowMs);
      const pad = n => String(n).padStart(2, "0");
      const dateKey = String(e.dateKey || (d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())));
      const payload = {
        archiveId: archiveId,
        type: String(e.type || "single"),
        title: String(e.title || "Ticket-PDF"),
        dateKey: dateKey,
        createdAt: nowMs,
        createdBy: String(e.createdBy || "WebTool"),
        ticketIds: Array.isArray(e.ticketIds) ? e.ticketIds.map(String) : [],
        ticketNumbers: Array.isArray(e.ticketNumbers) ? e.ticketNumbers.map(String) : [],
        customerNames: Array.isArray(e.customerNames) ? e.customerNames.map(String) : [],
        messageCount: Number(e.messageCount || 0),
        sha256: sha256Hex,
        pdfUrl: pdfUrl,
        companySnapshot: e.companySnapshot || null
      };
      await db.collection("ticket_pdf_archives").doc(archiveId).set(payload, { merge: true });
      return payload;
    },

    async getTicketPdfArchives(limitCount) {
      if (!init()) return [];
      const lim = Math.max(1, Math.min(100, Number(limitCount || 30)));
      try {
        let snap;
        try {
          snap = await db.collection("ticket_pdf_archives").orderBy("createdAt", "desc").limit(lim).get();
        } catch (_) {
          snap = await db.collection("ticket_pdf_archives").get();
        }
        const list = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          list.push(Object.assign({ docId: doc.id }, d, {
            archiveId: String(d.archiveId || doc.id),
            createdAt: Number(d.createdAt || 0)
          }));
        });
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        return list.slice(0, lim);
      } catch (_) {
        return [];
      }
    },

    generateTicketArchivePdfBlob,

    // ---- WEBTOOL SERVICE-ANFRAGEN (Collection: "service_requests") ----
    subscribeServiceRequests(onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("service_requests").onSnapshot(
        snap => {
          const list = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            list.push({
              id: String(d.id || doc.id),
              docId: doc.id,
              studio: String(d.studio || "Unbekannt"),
              topic: String(d.topic || "Anfrage"),
              status: String(d.status || "Offen"),
              priority: String(d.priority || "Mittel"),
              date: String(d.date || ""),
              description: String(d.description || ""),
              updatedAt: Number(d.updatedAt || 0)
            });
          });
          list.sort((a, b) => (b.updatedAt - a.updatedAt) || a.id.localeCompare(b.id));
          onUpdate(list);
        },
        err => console.warn("subscribeServiceRequests:", err)
      );
      return trackUnsub(unsub);
    },

    async saveServiceRequest(req) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const id = String((req && (req.docId || req.id)) || ("SR-" + Date.now())).replace(/\//g, "_");
      const payload = {
        id: String((req && req.id) || id),
        studio: String((req && req.studio) || "Bergheim"),
        topic: String((req && req.topic) || "Service Anfrage"),
        status: String((req && req.status) || "Offen"),
        priority: String((req && req.priority) || "Mittel"),
        date: String((req && req.date) || new Date().toLocaleDateString("de-DE")),
        description: String((req && req.description) || ""),
        updatedAt: Date.now()
      };
      await db.collection("service_requests").doc(id).set(payload, { merge: true });
      return Object.assign({ docId: id }, payload);
    },

    // =========================================================================
    // CLOUD-MEDIEN-SPEICHER FÜR GROSSE GIFS & HD-BANNER (Firebase Storage + Firestore-Chunks Fallback)
    // Kein 550-KB- oder 1-MB-Limit mehr – GIF-Animation bleibt zu 100 % erhalten!
    // =========================================================================
    _mediaRamCache: {},

    _openMediaCacheDb() {
      return new Promise((resolve, reject) => {
        if (typeof indexedDB === "undefined") return reject(new Error("no_idb"));
        const req = indexedDB.open("fk_cloud_media_cache_v1", 1);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains("blobs")) d.createObjectStore("blobs");
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },

    async _readIdbMedia(key) {
      try {
        const d = await this._openMediaCacheDb();
        return await new Promise(res => {
          const tx = d.transaction("blobs", "readonly");
          const r = tx.objectStore("blobs").get(key);
          r.onsuccess = () => res(typeof r.result === "string" ? r.result : "");
          r.onerror = () => res("");
        });
      } catch (_) { return ""; }
    },

    async _writeIdbMedia(key, val) {
      try {
        const d = await this._openMediaCacheDb();
        await new Promise(res => {
          const tx = d.transaction("blobs", "readwrite");
          tx.objectStore("blobs").put(val, key);
          tx.oncomplete = () => res();
          tx.onerror = () => res();
        });
      } catch (_) {}
    },

    _fileToDataUrl(fileOrBlob) {
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onerror = () => reject(new Error("Datei konnte nicht gelesen werden"));
        r.onload = () => resolve(String(r.result || ""));
        r.readAsDataURL(fileOrBlob);
      });
    },

    _dataUrlToBlob(dataUrl) {
      const m = String(dataUrl || "").match(/^data:([^;]+);base64,(.+)$/);
      if (!m) return null;
      const mime = m[1];
      const bin = atob(m[2]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return new Blob([arr], { type: mime });
    },

    async uploadBannerMedia(fileOrDataUrl, folder) {
      const dir = String(folder || "app").replace(/[^a-z0-9_-]/gi, "");
      let blob = null;
      let dataUrl = "";
      let fileName = "banner_" + Date.now();
      let mimeType = "image/gif";

      if (typeof fileOrDataUrl === "string") {
        const s = fileOrDataUrl.trim();
        if (!s || /^https?:\/\//i.test(s) || s.startsWith("fkblob://")) {
          return { url: s, previewUrl: s, via: "direct" };
        }
        dataUrl = s;
        blob = this._dataUrlToBlob(s);
        if (blob && blob.type) mimeType = blob.type;
        const ext = /gif/i.test(mimeType) ? "gif" : (/png/i.test(mimeType) ? "png" : (/webp/i.test(mimeType) ? "webp" : "jpg"));
        fileName += "." + ext;
      } else if (fileOrDataUrl && typeof fileOrDataUrl === "object") {
        blob = fileOrDataUrl;
        mimeType = blob.type || (/\.gif$/i.test(blob.name || "") ? "image/gif" : "image/jpeg");
        const safeBase = String(blob.name || "banner.gif").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-48);
        fileName = Date.now() + "_" + safeBase;
        dataUrl = await this._fileToDataUrl(blob);
      } else {
        return { url: "", previewUrl: "", via: "empty" };
      }

      if (blob && blob.size > 25 * 1024 * 1024) {
        throw new Error("Datei ist größer als 25 MB. Bitte eine Datei unter 25 MB verwenden.");
      }

      // 1. Primär: Firebase Storage (echte HTTPS-URL für Android Glide, WebApp & Webseite – unbegrenzt für GIFs!)
      if (init() && storage && blob) {
        try {
          const ref = storage.ref().child("banners/" + dir + "/" + fileName);
          const putPromise = ref.put(blob, { contentType: mimeType }).then(() => ref.getDownloadURL());
          const timeoutPromise = new Promise((_, rej) => setTimeout(() => rej(new Error("storage_timeout")), 12000));
          const downloadUrl = await Promise.race([putPromise, timeoutPromise]);
          if (downloadUrl) {
            return { url: downloadUrl, previewUrl: downloadUrl, via: "firebase_storage" };
          }
        } catch (err) {
          console.warn("Firebase Storage banner upload fallback -> Firestore Chunks:", err && err.message ? err.message : err);
        }
      }

      // 2. Kleine Dateien (< 620 KB Base64) direkt als Data-URL
      if (dataUrl.length <= 620000) {
        return { url: dataUrl, previewUrl: dataUrl, via: "inline_data" };
      }

      const dataSig = dataUrl.length + ":" + dataUrl.slice(0, 64) + ":" + dataUrl.slice(-32);
      if (this._mediaSigCache && this._mediaSigCache[dataSig]) {
        const cachedRef = this._mediaSigCache[dataSig];
        return { url: cachedRef, previewUrl: dataUrl, via: cachedRef.startsWith("https://") ? "firebase_storage" : "firestore_chunks" };
      }
      this._mediaSigCache = this._mediaSigCache || {};

      // 3. Fallback für große GIFs (wenn Firebase Storage lokal/CORS/Rules blockiert):
      //    Sauber in 420-KB-Chunks in Firestore (media_blobs/{id}/chunks/{i}) + IndexedDB-Cache speichern!
      const blobId = dir + "_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
      const refStr = "fkblob://" + blobId;
      this._mediaRamCache[refStr] = dataUrl;
      this._mediaSigCache[dataSig] = refStr;
      await this._writeIdbMedia(refStr, dataUrl);

      if (init() && db) {
        const CHUNK_SIZE = 420000;
        const totalChunks = Math.ceil(dataUrl.length / CHUNK_SIZE);
        await db.collection("media_blobs").doc(blobId).set({
          id: blobId,
          folder: dir,
          mimeType: mimeType,
          totalChunks: totalChunks,
          totalLength: dataUrl.length,
          createdAt: Date.now()
        });
        for (let i = 0; i < totalChunks; i++) {
          const part = dataUrl.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
          await db.collection("media_blobs").doc(blobId).collection("chunks").doc(String(i)).set({
            index: i,
            data: part
          });
        }
      }
      return { url: refStr, previewUrl: dataUrl, via: "firestore_chunks" };
    },

    async ensureCompactMediaUrl(rawUrl, folder, maxInlineChars) {
      const s = String(rawUrl || "").trim();
      if (!s || /^https?:\/\//i.test(s) || s.startsWith("fkblob://")) return s;
      const limit = Number(maxInlineChars) || 620000;
      if (s.startsWith("data:") && s.length > limit) {
        const sig = s.length + ":" + s.slice(0, 64) + ":" + s.slice(-32);
        if (this._mediaSigCache && this._mediaSigCache[sig]) return this._mediaSigCache[sig];
        const res = await this.uploadBannerMedia(s, folder || "app");
        if (res && res.url) {
          this._mediaSigCache = this._mediaSigCache || {};
          this._mediaSigCache[sig] = res.url;
        }
        return (res && res.url) || "";
      }
      return s;
    },

    async resolveMediaUrl(rawUrl) {
      return await this.resolveMediaRef(rawUrl);
    },

    async fetchStudioWeatherForWidget(studioOrCoords, apiConfig) {
      const cfg = normalizeWidgetApiConfig(apiConfig);
      const st = studioOrCoords && typeof studioOrCoords === "object" ? studioOrCoords : {};
      const studioName = String(st.name || st.studio || "Bergheim").trim() || "Bergheim";
      const lat = Number(st.latitude || 0) || (
        /koblenz/i.test(studioName) ? 50.3569 :
        /euskirchen/i.test(studioName) ? 50.6608 :
        /lohmar/i.test(studioName) ? 50.8386 :
        /bendorf/i.test(studioName) ? 50.4258 :
        /mühlheim|muehlheim/i.test(studioName) ? 50.3867 :
        /groß-gerau|gross-gerau|grosgerau/i.test(studioName) ? 49.9219 : 50.9547
      );
      const lon = Number(st.longitude || 0) || (
        /koblenz/i.test(studioName) ? 7.5890 :
        /euskirchen/i.test(studioName) ? 6.7875 :
        /lohmar/i.test(studioName) ? 7.2169 :
        /bendorf/i.test(studioName) ? 7.5719 :
        /mühlheim|muehlheim/i.test(studioName) ? 7.4956 :
        /groß-gerau|gross-gerau|grosgerau/i.test(studioName) ? 8.4819 : 6.6394
      );

      this._weatherWidgetCache = this._weatherWidgetCache || new Map();
      const cacheKey = `${cfg.weatherProvider}:${cfg.weatherApiKey ? "key" : "nokey"}:${lat.toFixed(3)}:${lon.toFixed(3)}`;
      const cached = this._weatherWidgetCache.get(cacheKey);
      if (cached && (Date.now() - cached.fetchedAt) < 10 * 60 * 1000) {
        return Object.assign({ studio: studioName }, cached.data);
      }

      const classifyFitnessWeather = (tempC, mainCond, descText) => {
        const low = String(mainCond || descText || "").toLowerCase();
        const rainy = /rain|drizzle|thunder|storm|regen|gewitter|schauer|sturm|niesel/.test(low);
        const snowy = /snow|schnee/.test(low);
        if (rainy) return { emoji: "🌧️", fitnessHint: "Regen draußen – perfekte Zeit für dein Indoor-Training!" };
        if (snowy) return { emoji: "❄️", fitnessHint: "Frostiges Wetter – wärm dich heute gründlich im Gym auf!" };
        if (tempC >= 16 && tempC <= 26 && !/cloud|bewölkt/.test(low)) {
          return { emoji: "☀️", fitnessHint: "Top Wetter fürs Warm-Up im Freien & Session im Studio!" };
        }
        if (tempC >= 12) return { emoji: "⛅", fitnessHint: "Angenehme Bedingungen für deinen Studiobesuch heute." };
        return { emoji: "🏋️", fitnessHint: "Ideales Gym-Wetter: drinnen wartet dein Training!" };
      };

      const fetchWithTimeout = async (url) => {
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 7000) : null;
        try {
          const resp = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
          if (!resp.ok) throw new Error("HTTP " + resp.status);
          return await resp.json();
        } finally {
          if (timer) clearTimeout(timer);
        }
      };

      try {
        if (cfg.weatherProvider === "openweathermap" && cfg.weatherApiKey) {
          const units = cfg.weatherUnits === "imperial" ? "imperial" : "metric";
          const url = `https://api.openweathermap.org/data/2.5/weather?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&appid=${encodeURIComponent(cfg.weatherApiKey)}&units=${units}&lang=de`;
          const json = await fetchWithTimeout(url);
          const tempRaw = Number(json && json.main && json.main.temp);
          if (Number.isFinite(tempRaw)) {
            const tempC = Math.round(tempRaw);
            const mainCond = (json.weather && json.weather[0] && json.weather[0].main) || "Clear";
            const desc = (json.weather && json.weather[0] && json.weather[0].description) || mainCond;
            const unitLabel = units === "imperial" ? "°F" : "°C";
            const cls = classifyFitnessWeather(tempC, mainCond, desc);
            const resData = {
              ok: true,
              provider: "OpenWeatherMap",
              temp: tempC,
              tempLabel: tempC + unitLabel,
              condition: capitalizeFirst(desc),
              emoji: cls.emoji,
              fitnessHint: cls.fitnessHint
            };
            this._weatherWidgetCache.set(cacheKey, { fetchedAt: Date.now(), data: resData });
            return Object.assign({ studio: studioName }, resData);
          }
        }
      } catch (e) {
        if (!cfg.weatherFallbackToOpenMeteo && cfg.weatherProvider === "openweathermap") {
          return {
            ok: false,
            studio: studioName,
            provider: "OpenWeatherMap",
            error: e && e.message ? e.message : "API-Abruf fehlgeschlagen"
          };
        }
      }

      if (cfg.weatherProvider === "open_meteo" || cfg.weatherFallbackToOpenMeteo) {
        try {
          const omUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current_weather=true&timezone=Europe%2FBerlin`;
          const omJson = await fetchWithTimeout(omUrl);
          const cw = omJson && omJson.current_weather;
          if (cw && Number.isFinite(Number(cw.temperature))) {
            const tempC = Math.round(Number(cw.temperature));
            const code = Number(cw.weathercode || 0);
            const codeDesc = code === 0 ? "Klar & sonnig"
              : (code <= 3 ? "Leicht bewölkt"
              : (code >= 51 && code <= 67 ? "Regen"
              : (code >= 71 && code <= 77 ? "Schneefall"
              : (code >= 80 && code <= 82 ? "Regenschauer"
              : (code >= 95 ? "Gewitter" : "Bewölkt")))));
            const cls = classifyFitnessWeather(tempC, codeDesc, codeDesc);
            const resData = {
              ok: true,
              provider: "Open-Meteo",
              temp: tempC,
              tempLabel: tempC + "°C",
              condition: codeDesc,
              emoji: cls.emoji,
              fitnessHint: cls.fitnessHint
            };
            this._weatherWidgetCache.set(cacheKey, { fetchedAt: Date.now(), data: resData });
            return Object.assign({ studio: studioName }, resData);
          }
        } catch (e2) {
          return {
            ok: false,
            studio: studioName,
            provider: "Open-Meteo",
            error: e2 && e2.message ? e2.message : "Wetterdienst nicht erreichbar"
          };
        }
      }

      return {
        ok: false,
        studio: studioName,
        provider: cfg.weatherProvider,
        error: "Kein Wetter-API-Key hinterlegt"
      };
    },

    async resolveMediaRef(rawUrl) {
      const s = String(rawUrl || "").trim();
      if (!s || !s.startsWith("fkblob://")) return s;
      if (this._mediaRamCache[s]) return this._mediaRamCache[s];

      const localCached = await this._readIdbMedia(s);
      if (localCached) {
        this._mediaRamCache[s] = localCached;
        return localCached;
      }

      if (!init() || !db) return "";
      try {
        const blobId = s.slice("fkblob://".length);
        const snap = await db.collection("media_blobs").doc(blobId).collection("chunks").get();
        if (snap.empty) return "";
        const parts = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          parts.push({ index: Number(d.index != null ? d.index : doc.id), data: String(d.data || "") });
        });
        parts.sort((a, b) => a.index - b.index);
        const joined = parts.map(p => p.data).join("");
        if (joined) {
          this._mediaRamCache[s] = joined;
          await this._writeIdbMedia(s, joined);
        }
        return joined;
      } catch (err) {
        console.warn("resolveMediaRef error:", err);
        return "";
      }
    },

    // =========================================================================
    // ANDROID APP & WEBAPP INHALTS-STEUERUNG (FitnessKindV6 Firestore-Schema)
    // =========================================================================

    // 1. News & Home-Banner (Collection: "news" – entspricht NewsEntity.kt)
    async getAppNews() {
      if (!init()) return [];
      try {
        const snap = await db.collection("news").get();
        const list = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          list.push({
            id: doc.id,
            title: String(d.title || ""),
            content: String(d.content || ""),
            imageUrl: String(d.imageUrl || ""),
            bannerCrop: d.bannerCrop || null,
            theme: String(d.theme || "Gym"),
            bgColor: String(d.bgColor || "#1A1A1A"),
            startTime: Number(d.startTime || 0),
            endTime: Number(d.endTime || 0),
            isActive: d.isActive !== false,
            createdAt: Number(d.createdAt || Date.now()),
            updatedAt: Number(d.updatedAt || d.createdAt || Date.now())
          });
        });
        for (const item of list) {
          if (item.imageUrl && item.imageUrl.startsWith("fkblob://")) {
            item.imageRef = item.imageUrl;
            item.imageUrl = (await this.resolveMediaRef(item.imageUrl)) || item.imageUrl;
          }
        }
        list.sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
        return list;
      } catch (_) {
        return [];
      }
    },

    subscribeAppNews(onUpdate) {
      if (!init()) return () => {};
      const self = this;
      const unsub = db.collection("news").onSnapshot(
        async snap => {
          const list = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            list.push({
              id: doc.id,
              title: String(d.title || ""),
              content: String(d.content || ""),
              imageUrl: String(d.imageUrl || ""),
              bannerCrop: d.bannerCrop || null,
              theme: String(d.theme || "Gym"),
              bgColor: String(d.bgColor || "#1A1A1A"),
              startTime: Number(d.startTime || 0),
              endTime: Number(d.endTime || 0),
              isActive: d.isActive !== false,
              createdAt: Number(d.createdAt || Date.now())
            });
          });
          for (const item of list) {
            if (item.imageUrl && item.imageUrl.startsWith("fkblob://")) {
              item.imageRef = item.imageUrl;
              item.imageUrl = (await self.resolveMediaRef(item.imageUrl)) || item.imageUrl;
            }
          }
          list.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
          onUpdate(list);
        },
        () => {}
      );
      return trackUnsub(unsub);
    },

    async saveAppNews(item) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const id = String((item && item.id) || ("news_" + Date.now()));
      const rawImg = String(item.imageUrl || "").trim();
      const storedImg = await this.ensureCompactMediaUrl(rawImg, "news");
      const payload = {
        id: id,
        title: String(item.title || "").trim(),
        content: String(item.content || "").trim(),
        imageUrl: storedImg,
        bannerCrop: item.bannerCrop || null,
        theme: String(item.theme || "Gym"),
        bgColor: String(item.bgColor || "#1A1A1A"),
        startTime: Number(item.startTime || 0),
        endTime: Number(item.endTime || 0),
        isActive: item.isActive !== false,
        createdAt: Number(item.createdAt || Date.now()),
        updatedAt: Date.now()
      };
      await db.collection("news").doc(id).set(payload, { merge: true });
      const resolvedUrl = storedImg.startsWith("fkblob://") ? ((await this.resolveMediaRef(storedImg)) || rawImg) : storedImg;
      return Object.assign({}, payload, { imageUrl: resolvedUrl, imageRef: storedImg });
    },

    async deleteAppNews(id) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      await db.collection("news").doc(String(id)).delete();
    },

    // 2. Globale Dashboard-Inhalte & In-App-Banner (admin_config/global_dashboard & admin_config/app_content)
    async getAppDashboardConfig() {
      if (!init()) return null;
      try {
        const [dashDoc, contentDoc] = await Promise.all([
          db.collection("admin_config").doc("global_dashboard").get(),
          db.collection("admin_config").doc("app_content").get()
        ]);
        const d1 = dashDoc.exists ? (dashDoc.data() || {}) : {};
        const d2 = contentDoc.exists ? (contentDoc.data() || {}) : {};
        const merged = Object.assign({}, d1, d2);
        const mediaKeys = ["homeHeroBannerUrl", "trainingBannerUrl", "topHotbarBannerUrl", "loginBannerUrl", "startupBannerUrl"];
        for (const k of mediaKeys) {
          if (merged[k] && String(merged[k]).startsWith("fkblob://")) {
            merged[k] = (await this.resolveMediaRef(merged[k])) || merged[k];
          }
        }
        merged.bannerWidgetDesignModel = normalizeWidgetDesignModel(merged.bannerWidgetDesignModel);
        merged.bannerWidgetAccentColor = String(merged.bannerWidgetAccentColor || "#FF0000").trim() || "#FF0000";
        merged.widgetApiConfig = normalizeWidgetApiConfig(merged.widgetApiConfig);
        merged.bannerWidgets = normalizeBannerWidgets(merged.bannerWidgets);
        return merged;
      } catch (_) {
        return null;
      }
    },

    subscribeAppDashboardConfig(onUpdate) {
      if (!init()) return () => {};
      const self = this;
      const unsub = db.collection("admin_config").doc("global_dashboard").onSnapshot(
        async doc => {
          if (!doc.exists) return;
          const d = Object.assign({}, doc.data() || {});
          const mediaKeys = ["homeHeroBannerUrl", "trainingBannerUrl", "topHotbarBannerUrl", "loginBannerUrl", "startupBannerUrl"];
          for (const k of mediaKeys) {
            if (d[k] && String(d[k]).startsWith("fkblob://")) {
              d[k] = (await self.resolveMediaRef(d[k])) || d[k];
            }
          }
          d.bannerWidgetDesignModel = normalizeWidgetDesignModel(d.bannerWidgetDesignModel);
          d.bannerWidgetAccentColor = String(d.bannerWidgetAccentColor || "#FF0000").trim() || "#FF0000";
          d.widgetApiConfig = normalizeWidgetApiConfig(d.widgetApiConfig);
          d.bannerWidgets = normalizeBannerWidgets(d.bannerWidgets);
          onUpdate(d);
        },
        () => {}
      );
      return trackUnsub(unsub);
    },

    async saveAppDashboardConfig(cfg) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const now = Date.now();
      const [storedHero, storedTr, storedTopHotbar, storedLogin, storedStartup] = await Promise.all([
        this.ensureCompactMediaUrl(cfg.homeHeroBannerUrl || "", "dashboard"),
        this.ensureCompactMediaUrl(cfg.trainingBannerUrl || "", "dashboard"),
        this.ensureCompactMediaUrl(cfg.topHotbarBannerUrl || "", "dashboard"),
        this.ensureCompactMediaUrl(cfg.loginBannerUrl || "", "dashboard"),
        this.ensureCompactMediaUrl(cfg.startupBannerUrl || "", "dashboard")
      ]);
      const startupDur = Math.max(800, Math.min(5000, Math.round(Number(cfg.startupDurationMs || 1500))));
      const pickFit = (explicitFit, cropObj, defFit) => {
        if (explicitFit === "contain" || explicitFit === "cover") return explicitFit;
        if (cropObj && (cropObj.fit === "contain" || cropObj.fit === "cover")) return cropObj.fit;
        return defFit;
      };
      const pickBg = (explicitBg, cropObj, defBg) => {
        if (typeof explicitBg === "string" && explicitBg.trim()) return explicitBg.trim();
        if (cropObj && typeof cropObj.bgColor === "string" && cropObj.bgColor.trim()) return cropObj.bgColor.trim();
        return defBg;
      };
      const homeHeroFit = pickFit(cfg.homeHeroBannerFit, cfg.homeHeroBannerCrop, "cover");
      const homeHeroBg = pickBg(cfg.homeHeroBannerBgColor, cfg.homeHeroBannerCrop, "#14141c");
      const trainingFit = pickFit(cfg.trainingBannerFit, cfg.trainingBannerCrop, "cover");
      const trainingBg = pickBg(cfg.trainingBannerBgColor, cfg.trainingBannerCrop, "#14141c");
      const topHotbarFit = pickFit(cfg.topHotbarBannerFit, cfg.topHotbarBannerCrop, "cover");
      const topHotbarBg = pickBg(cfg.topHotbarBannerBgColor, cfg.topHotbarBannerCrop, "#14141c");
      const loginFit = pickFit(cfg.loginBannerFit, cfg.loginBannerCrop, "cover");
      const loginBg = pickBg(cfg.loginBannerBgColor, cfg.loginBannerCrop, "#14141c");
      const startupFit = pickFit(cfg.startupBannerFit, cfg.startupBannerCrop, "contain");
      const startupBg = pickBg(cfg.startupBannerBgColor, cfg.startupBannerCrop, "#000000");

      const dashPayload = {
        tipOfTheDayTitle: String(cfg.tipOfTheDayTitle || "").trim(),
        tipOfTheDayContent: String(cfg.tipOfTheDayContent || "").trim(),
        tipOfTheDayBgColor: String(cfg.tipOfTheDayBgColor || "#2D1E05"),
        rotatorIntervalSec: Math.max(3, Math.min(60, Number(cfg.rotatorIntervalSec || 8))),
        welcomeSubtext: String(cfg.welcomeSubtext || ""),
        bannerWidgetDesignModel: normalizeWidgetDesignModel(cfg.bannerWidgetDesignModel),
        bannerWidgetAccentColor: String(cfg.bannerWidgetAccentColor || "#FF0000").trim() || "#FF0000",
        widgetApiConfig: normalizeWidgetApiConfig(cfg.widgetApiConfig),
        bannerWidgets: normalizeBannerWidgets(cfg.bannerWidgets),
        homeHeroBannerUrl: storedHero,
        homeHeroBannerCrop: cfg.homeHeroBannerCrop || null,
        homeHeroBannerFit: homeHeroFit,
        homeHeroBannerBgColor: homeHeroBg,
        homeHeroBannerActive: !!cfg.homeHeroBannerActive,
        trainingBannerUrl: storedTr,
        trainingBannerCrop: cfg.trainingBannerCrop || null,
        trainingBannerFit: trainingFit,
        trainingBannerBgColor: trainingBg,
        trainingBannerText: String(cfg.trainingBannerText || ""),
        trainingBannerActive: !!cfg.trainingBannerActive,
        topHotbarBannerUrl: storedTopHotbar,
        topHotbarBannerCrop: cfg.topHotbarBannerCrop || null,
        topHotbarBannerFit: topHotbarFit,
        topHotbarBannerBgColor: topHotbarBg,
        topHotbarBannerActive: !!cfg.topHotbarBannerActive,
        loginBannerUrl: storedLogin,
        loginBannerCrop: cfg.loginBannerCrop || null,
        loginBannerFit: loginFit,
        loginBannerBgColor: loginBg,
        loginBannerActive: !!cfg.loginBannerActive,
        startupBannerUrl: storedStartup,
        startupBannerCrop: cfg.startupBannerCrop || null,
        startupBannerFit: startupFit,
        startupBannerBgColor: startupBg,
        startupBannerActive: !!cfg.startupBannerActive,
        startupDurationMs: startupDur,
        communityNoticeTitle: String(cfg.communityNoticeTitle || ""),
        communityNoticeText: String(cfg.communityNoticeText || ""),
        communityNoticeActive: !!cfg.communityNoticeActive,
        voucherPromoTitle: String(cfg.voucherPromoTitle || ""),
        voucherPromoCode: String(cfg.voucherPromoCode || ""),
        voucherPromoDesc: String(cfg.voucherPromoDesc || ""),
        voucherPromoActive: !!cfg.voucherPromoActive,
        contentVersion: Number(cfg.contentVersion || 1),
        lastPublishedNote: String(cfg.lastPublishedNote || ""),
        updatedAt: now
      };
      await Promise.all([
        db.collection("admin_config").doc("global_dashboard").set(dashPayload, { merge: true }),
        db.collection("admin_config").doc("app_content").set(dashPayload, { merge: true })
      ]);
      const resolveOut = async (stored, orig) =>
        stored.startsWith("fkblob://") ? ((await this.resolveMediaRef(stored)) || orig || "") : stored;
      const [resHero, resTr, resTopHotbar, resLogin, resStartup] = await Promise.all([
        resolveOut(storedHero, cfg.homeHeroBannerUrl),
        resolveOut(storedTr, cfg.trainingBannerUrl),
        resolveOut(storedTopHotbar, cfg.topHotbarBannerUrl),
        resolveOut(storedLogin, cfg.loginBannerUrl),
        resolveOut(storedStartup, cfg.startupBannerUrl)
      ]);
      return Object.assign({}, dashPayload, {
        homeHeroBannerUrl: resHero,
        trainingBannerUrl: resTr,
        topHotbarBannerUrl: resTopHotbar,
        loginBannerUrl: resLogin,
        startupBannerUrl: resStartup
      });
    },

    // 2b. Android App-Update / Release-Metadaten (nur admin_config/global_dashboard, merge: true)
    async getAppReleaseMetadata() {
      if (!init()) return null;
      try {
        const doc = await db.collection("admin_config").doc("global_dashboard").get();
        const d = doc.exists ? (doc.data() || {}) : {};
        return {
          androidLatestVersionCode: Math.max(0, parseInt(d.androidLatestVersionCode, 10) || 0),
          androidLatestVersionName: String(d.androidLatestVersionName || "").trim(),
          androidReleaseTag: String(d.androidReleaseTag || "").trim(),
          androidUpdateCommitCount: Math.max(0, parseInt(d.androidUpdateCommitCount, 10) || 0),
          androidApkDownloadUrl: String(d.androidApkDownloadUrl || "").trim(),
          androidApkSizeBytes: Math.max(0, parseInt(d.androidApkSizeBytes, 10) || 0),
          androidApkSha256: String(d.androidApkSha256 || "").trim().toLowerCase(),
          androidReleaseNotes: String(d.androidReleaseNotes || "").trim(),
          updatedAt: Number(d.androidReleaseUpdatedAt || d.updatedAt || 0) || 0,
          source: "Firestore admin_config/global_dashboard"
        };
      } catch (err) {
        throw new Error("Release-Metadaten konnten nicht geladen werden: " + (err && err.message ? err.message : String(err)));
      }
    },

    async saveAppReleaseMetadata(meta) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const m = meta && typeof meta === "object" ? meta : {};
      const vc = Number(m.androidLatestVersionCode);
      if (!Number.isInteger(vc) || vc < 1) {
        throw new Error("versionCode muss eine positive ganze Zahl (>= 1) sein.");
      }
      const url = String(m.androidApkDownloadUrl || "").trim();
      if (!/^https:\/\/[^\s]+$/i.test(url)) {
        throw new Error("Download-Link muss eine gültige https://-URL sein.");
      }
      const sha = String(m.androidApkSha256 || "").trim().toLowerCase();
      if (sha !== "" && !/^[0-9a-f]{64}$/.test(sha)) {
        throw new Error("SHA-256 muss genau 64 Hex-Zeichen enthalten oder leer bleiben.");
      }
      const sizeRaw = m.androidApkSizeBytes === "" || m.androidApkSizeBytes === null || m.androidApkSizeBytes === undefined
        ? 0
        : Number(m.androidApkSizeBytes);
      if (!Number.isInteger(sizeRaw) || sizeRaw < 0) {
        throw new Error("Dateigröße (Bytes) muss eine ganze Zahl >= 0 sein.");
      }
      const commitsRaw = m.androidUpdateCommitCount === "" || m.androidUpdateCommitCount === null || m.androidUpdateCommitCount === undefined
        ? 0
        : Number(m.androidUpdateCommitCount);
      if (!Number.isInteger(commitsRaw) || commitsRaw < 0) {
        throw new Error("Commit-Zahl muss eine ganze Zahl >= 0 sein.");
      }
      const now = Date.now();
      const payload = {
        androidLatestVersionCode: vc,
        androidLatestVersionName: String(m.androidLatestVersionName || "").trim(),
        androidReleaseTag: String(m.androidReleaseTag || "").trim(),
        androidUpdateCommitCount: commitsRaw,
        androidApkDownloadUrl: url,
        androidApkSizeBytes: sizeRaw,
        androidApkSha256: sha,
        androidReleaseNotes: String(m.androidReleaseNotes || "").trim(),
        androidReleaseUpdatedAt: now,
        updatedAt: now
      };
      await db.collection("admin_config").doc("global_dashboard").set(payload, { merge: true });
      return Object.assign({}, payload, { source: "Firestore admin_config/global_dashboard" });
    },

    // 3. Kurse (Collection: "courses" – entspricht CourseEntity.kt)
    async getAllCourses() {
      if (!init()) return [];
      try {
        const snap = await db.collection("courses").get();
        const list = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          list.push({
            id: doc.id,
            title: String(d.title || d.name || ""),
            instructor: String(d.instructor || d.trainer || ""),
            date: String(d.date || ""),
            time: String(d.time || ""),
            duration: String(d.duration || "60 Min"),
            description: String(d.description || ""),
            studio: String(d.studio || d.studioName || "Alle Studios"),
            bannerImageUrl: String(d.bannerImageUrl || ""),
            bannerColor: String(d.bannerColor || "#4444FF"),
            participants: Number(d.participants || 0),
            maxParticipants: Number(d.maxParticipants || 20),
            isActive: d.isActive !== false,
            updatedAt: Number(d.updatedAt || d.createdAt || 0)
          });
        });
        for (const item of list) {
          if (item.bannerImageUrl && item.bannerImageUrl.startsWith("fkblob://")) {
            item.bannerImageUrl = (await this.resolveMediaRef(item.bannerImageUrl)) || item.bannerImageUrl;
          }
        }
        list.sort((a, b) => String(a.title).localeCompare(String(b.title), "de"));
        return list;
      } catch (_) {
        return [];
      }
    },

    async saveCourseAdmin(item) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const id = String((item && item.id) || ("co_" + Date.now()));
      const rawBanner = String(item.bannerImageUrl || item.imageUrl || "").trim();
      const storedBanner = await this.ensureCompactMediaUrl(rawBanner, "courses");
      const payload = {
        id: id,
        title: String(item.title || "").trim(),
        instructor: String(item.instructor || item.trainer || "").trim(),
        trainer: String(item.instructor || item.trainer || "").trim(),
        date: String(item.date || item.dayOfWeek || "").trim(),
        time: String(item.time || "").trim(),
        duration: String(item.duration || "60 Min").trim(),
        description: String(item.description || "").trim(),
        studio: String(item.studio || "Alle Studios").trim(),
        bannerImageUrl: storedBanner,
        bannerCrop: item.bannerCrop || null,
        bannerColor: String(item.bannerColor || "#4444FF"),
        maxParticipants: Math.max(1, Number(item.maxParticipants || 20)),
        isActive: item.isActive !== false,
        updatedAt: Date.now()
      };
      await db.collection("courses").doc(id).set(payload, { merge: true });
      const resBanner = storedBanner.startsWith("fkblob://") ? ((await this.resolveMediaRef(storedBanner)) || rawBanner) : storedBanner;
      return Object.assign({}, payload, { bannerImageUrl: resBanner });
    },

    async deleteCourseAdmin(id) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      await db.collection("courses").doc(String(id)).delete();
    },

    // 4. Wettkämpfe & Challenges (Collection: "challenges" – entspricht ChallengeEntity.kt)
    async getAllChallenges() {
      if (!init()) return [];
      try {
        const snap = await db.collection("challenges").get();
        const list = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          list.push({
            id: doc.id,
            title: String(d.title || d.name || ""),
            description: String(d.description || d.info || ""),
            category: String(d.category || "Wettkampf"),
            date: String(d.date || ""),
            duration: String(d.duration || ""),
            difficulty: String(d.difficulty || "Mittel"),
            studio: String(d.studio || d.studioName || "Alle Studios"),
            bannerImageUrl: String(d.bannerImageUrl || ""),
            bannerCrop: d.bannerCrop || null,
            bannerColor: String(d.bannerColor || "#FF4444"),
            participants: Number(d.participants || 0),
            isActive: d.isActive !== false,
            updatedAt: Number(d.updatedAt || d.createdAt || 0)
          });
        });
        for (const item of list) {
          if (item.bannerImageUrl && item.bannerImageUrl.startsWith("fkblob://")) {
            item.bannerImageUrl = (await this.resolveMediaRef(item.bannerImageUrl)) || item.bannerImageUrl;
          }
        }
        list.sort((a, b) => String(a.title).localeCompare(String(b.title), "de"));
        return list;
      } catch (_) {
        return [];
      }
    },

    async saveChallengeAdmin(item) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const id = String((item && item.id) || ("ch_" + Date.now()));
      const rawBanner = String(item.bannerImageUrl || item.imageUrl || "").trim();
      const storedBanner = await this.ensureCompactMediaUrl(rawBanner, "challenges");
      const payload = {
        id: id,
        title: String(item.title || "").trim(),
        description: String(item.description || "").trim(),
        info: String(item.description || "").trim(),
        category: String(item.category || "Wettkampf").trim(),
        date: String(item.date || "").trim(),
        duration: String(item.duration || "").trim(),
        difficulty: String(item.difficulty || "Mittel").trim(),
        studio: String(item.studio || "Alle Studios").trim(),
        bannerImageUrl: storedBanner,
        bannerCrop: item.bannerCrop || null,
        bannerColor: String(item.bannerColor || "#FF4444"),
        isActive: item.isActive !== false,
        updatedAt: Date.now()
      };
      await db.collection("challenges").doc(id).set(payload, { merge: true });
      const resBanner = storedBanner.startsWith("fkblob://") ? ((await this.resolveMediaRef(storedBanner)) || rawBanner) : storedBanner;
      return Object.assign({}, payload, { bannerImageUrl: resBanner });
    },

    async deleteChallengeAdmin(id) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      await db.collection("challenges").doc(String(id)).delete();
    },

    // 5. Preise & Mitgliedschafts-Verträge (Collection: "memberships" – nutzt mapMembershipDoc für volle FitnessKindV6-Kompatibilität)
    async getAllMembershipsAdmin() {
      if (!init()) return [];
      try {
        const snap = await db.collection("memberships").get();
        const list = [];
        snap.forEach(doc => {
          const m = mapMembershipDoc(doc.id, doc.data());
          if (m) {
            list.push(Object.assign({ docId: doc.id }, m, {
              validUntil: m.validUntil ? String(m.validUntil) : "",
              promotionName: m.promotionName ? String(m.promotionName) : ""
            }));
          }
        });
        list.sort((a, b) => (a.orderIndex - b.orderIndex) || a.name.localeCompare(b.name, "de"));
        return list;
      } catch (_) {
        return [];
      }
    },

    subscribeMembershipsAdmin(onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("memberships").onSnapshot(
        snap => {
          const list = [];
          snap.forEach(doc => {
            const m = mapMembershipDoc(doc.id, doc.data());
            if (m) {
              list.push(Object.assign({ docId: doc.id }, m, {
                validUntil: m.validUntil ? String(m.validUntil) : "",
                promotionName: m.promotionName ? String(m.promotionName) : ""
              }));
            }
          });
          list.sort((a, b) => (a.orderIndex - b.orderIndex) || a.name.localeCompare(b.name, "de"));
          onUpdate(list);
        },
        err => console.warn("subscribeMembershipsAdmin:", err)
      );
      return trackUnsub(unsub);
    },

    async saveMembershipAdmin(item) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const cleanName = String(item.name || "").trim();
      if (!cleanName) throw new Error("Vertragsname fehlt");
      const docId = String(item.docId || cleanName).replace(/\//g, "_");
      const priceNum = Number(item.price || 0);
      const durNum = Math.max(0, Math.min(24, Number(item.minDuration != null ? item.minDuration : 12)));
      const svcStr = String(item.services || "").trim();
      const payload = {
        name: cleanName,
        membershipTier: cleanName,
        price: priceNum,
        membershipPrice: priceNum,
        starterPackagePrice: Number(item.starterPackagePrice || 0),
        discountedMonthsCount: Number(item.discountedMonthsCount || 0),
        discountedPrice: Number(item.discountedPrice || 0),
        isDiscountAtStart: item.isDiscountAtStart !== false,
        minDuration: durNum,
        contractDurationMonths: durNum,
        services: svcStr,
        Service: svcStr,
        validFrom: String(item.validFrom || "").trim(),
        validUntil: item.validUntil ? String(item.validUntil).trim() : null,
        promotionName: item.promotionName ? String(item.promotionName).trim() : null,
        baseContractName: item.baseContractName ? String(item.baseContractName).trim() : null,
        category: String(item.category || "Mitglieder").trim(),
        orderIndex: Number(item.orderIndex || 0),
        isActive: item.isActive !== false,
        updatedAt: Date.now()
      };
      await db.collection("memberships").doc(docId).set(payload, { merge: true });
      return Object.assign({ docId }, payload, {
        validUntil: payload.validUntil || "",
        promotionName: payload.promotionName || ""
      });
    },

    async deleteMembershipAdmin(docId) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      await db.collection("memberships").doc(String(docId)).delete();
    },

    // 6. Studios & Live-Auslastung (Collection: "studios" – entspricht StudioEntity.kt)
    async getAllStudiosAdmin() {
      if (!init()) return [];
      try {
        const snap = await db.collection("studios").get();
        const list = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          const street = String(d.street || "").trim();
          const houseNumber = String(d.houseNumber || "").trim();
          const zipCode = String(d.zipCode || "").trim();
          const city = String(d.city || "").trim();
          const composed = [[street, houseNumber].filter(Boolean).join(" ").trim(), [zipCode, city].filter(Boolean).join(" ").trim()].filter(Boolean).join(", ");
          list.push({
            docId: doc.id,
            name: String(d.name || doc.id),
            street,
            houseNumber,
            zipCode,
            city,
            address: composed || String(d.address || ""),
            phone: String(d.phone || ""),
            website: String(d.website || ""),
            occupancy: String(d.occupancy || d.status || "gut besucht"),
            openingHours: String(d.openingHours || "Mo–So: 06:00 – 23:00"),
            latitude: Number(d.latitude || 0),
            longitude: Number(d.longitude || 0),
            reviewUrl: String(d.reviewUrl || ""),
            googleMapsUrl: String(d.googleMapsUrl || ""),
            bannerImageUrl: String(d.bannerImageUrl || "")
          });
        });
        list.sort((a, b) => a.name.localeCompare(b.name, "de"));
        return list;
      } catch (_) {
        return [];
      }
    },

    async saveStudioAdmin(item) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const cleanName = String(item.name || "").trim();
      if (!cleanName) throw new Error("Studio-Name fehlt");
      const docId = String(item.docId || cleanName).replace(/\//g, "_");
      const street = String(item.street || "").trim();
      const houseNumber = String(item.houseNumber || "").trim();
      const zipCode = String(item.zipCode || "").trim();
      const city = String(item.city || "").trim();
      const derivedAddr = [[street, houseNumber].filter(Boolean).join(" ").trim(), [zipCode, city].filter(Boolean).join(" ").trim()].filter(Boolean).join(", ");
      const payload = {
        name: cleanName,
        street,
        houseNumber,
        zipCode,
        city,
        address: derivedAddr || String(item.address || "").trim(),
        phone: String(item.phone || "").trim(),
        website: String(item.website || "").trim(),
        occupancy: String(item.occupancy || "gut besucht").trim(),
        status: String(item.occupancy || "gut besucht").trim(),
        openingHours: String(item.openingHours || "").trim(),
        latitude: Number(item.latitude || 0),
        longitude: Number(item.longitude || 0),
        reviewUrl: String(item.reviewUrl || "").trim(),
        googleMapsUrl: String(item.googleMapsUrl || "").trim(),
        bannerImageUrl: String(item.bannerImageUrl || "").trim(),
        lastUpdate: Date.now()
      };
      await db.collection("studios").doc(docId).set(payload, { merge: true });
      return Object.assign({ docId }, payload);
    },

    async deleteStudioAdmin(docId) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      await db.collection("studios").doc(String(docId)).delete();
    },

    // 7. Offizielle Trainingspläne (Collection: "training_plans" – entspricht TrainingPlanEntity.kt)
    async getAllTrainingPlansAdmin() {
      if (!init()) return [];
      try {
        const snap = await db.collection("training_plans").get();
        const list = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          list.push({
            docId: doc.id,
            id: d.id != null ? d.id : doc.id,
            name: String(d.name || d.title || "Trainingsplan"),
            category: String(d.category || "Ganzkörper"),
            description: String(d.description || ""),
            creatorName: String(d.creatorName || "FitnessKind Studio"),
            location: String(d.location || "Alle Studios"),
            warmupMinutes: Number(d.warmupMinutes != null ? d.warmupMinutes : 5),
            cooldownMinutes: Number(d.cooldownMinutes != null ? d.cooldownMinutes : 5),
            restBasicSeconds: Number(d.restBasicSeconds != null ? d.restBasicSeconds : 120),
            restIsoSeconds: Number(d.restIsoSeconds != null ? d.restIsoSeconds : 60),
            exercisesJson: String(d.exercisesJson || "[]")
          });
        });
        list.sort((a, b) => a.name.localeCompare(b.name, "de"));
        return list;
      } catch (_) {
        return [];
      }
    },

    async saveTrainingPlanAdmin(item) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const name = String(item.name || "").trim();
      if (!name) throw new Error("Planname fehlt");
      const docId = String(item.docId || ("plan_" + Date.now()));
      const payload = {
        id: item.id || docId,
        name: name,
        category: String(item.category || "Ganzkörper").trim(),
        description: String(item.description || "").trim(),
        creatorName: String(item.creatorName || "FitnessKind Studio").trim(),
        location: String(item.location || "Alle Studios").trim(),
        warmupMinutes: Math.max(0, Number(item.warmupMinutes || 5)),
        cooldownMinutes: Math.max(0, Number(item.cooldownMinutes || 5)),
        restBasicSeconds: Math.max(15, Number(item.restBasicSeconds || 120)),
        restIsoSeconds: Math.max(15, Number(item.restIsoSeconds || 60)),
        exercisesJson: String(item.exercisesJson || "[]"),
        isOfficial: true,
        lastUpdated: Date.now()
      };
      await db.collection("training_plans").doc(docId).set(payload, { merge: true });
      return Object.assign({ docId }, payload);
    },

    async deleteTrainingPlanAdmin(docId) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      await db.collection("training_plans").doc(String(docId)).delete();
    },

    // Cloud-Sync-Protokoll für Android-Inhalts-Updates
    async getAndroidContentSyncLog() {
      if (!init()) return [];
      try {
        const doc = await db.collection("webtool_config").doc("android_content_log").get();
        if (!doc.exists) return [];
        const d = doc.data() || {};
        return Array.isArray(d.entries) ? d.entries : [];
      } catch (_) {
        return [];
      }
    },

    async appendAndroidContentSyncLog(entry) {
      if (!init()) return;
      try {
        const current = await this.getAndroidContentSyncLog();
        const next = [Object.assign({ ts: Date.now() }, entry || {})].concat(current).slice(0, 25);
        await db.collection("webtool_config").doc("android_content_log").set({
          entries: next,
          updatedAt: Date.now()
        }, { merge: true });
      } catch (_) {}
    },

    async refreshUser(userOrUid) {
      if (!init() || !userOrUid) return null;
      const isObj = typeof userOrUid === "object" && userOrUid !== null;
      const docId = isObj ? String(userOrUid.docId || "").trim() : "";
      const uid = isObj ? String(userOrUid.uid || "").trim() : String(userOrUid).trim();
      const saveUser = isObj ? String(userOrUid.save_username || "").trim().toLowerCase() : "";
      try {
        let doc = null;
        if (docId) {
          const d = await db.collection("users").doc(docId).get();
          if (d.exists) doc = d;
        }
        if (!doc && uid && uid !== docId) {
          const d = await db.collection("users").doc(uid).get();
          if (d.exists) doc = d;
        }
        if (!doc && uid) {
          const q = await db.collection("users").where("uid", "==", uid).limit(1).get();
          if (!q.empty) doc = q.docs[0];
        }
        if (!doc && saveUser) {
          const d = await db.collection("users").doc(saveUser).get();
          if (d.exists) doc = d;
        }
        if (!doc && saveUser) {
          const q = await db.collection("users").where("save_username", "==", saveUser).limit(1).get();
          if (!q.empty) doc = q.docs[0];
        }
        return doc && doc.exists ? mapFirestoreUser(doc.id, doc.data()) : null;
      } catch (_) {
        return null;
      }
    },

    async verifyUserExistsOnServer(userOrUid) {
      if (!init() || !userOrUid) return { exists: null, offline: true };
      const isObj = typeof userOrUid === "object" && userOrUid !== null;
      const docId = isObj ? String(userOrUid.docId || "").trim() : "";
      const uid = isObj ? String(userOrUid.uid || "").trim() : String(userOrUid).trim();
      const saveUser = isObj ? String(userOrUid.save_username || "").trim().toLowerCase() : "";
      try {
        let doc = null;
        if (docId) {
          const d = await db.collection("users").doc(docId).get({ source: "server" });
          if (d.exists) doc = d;
        }
        if (!doc && uid && uid !== docId) {
          const d = await db.collection("users").doc(uid).get({ source: "server" });
          if (d.exists) doc = d;
        }
        if (!doc && uid) {
          const q = await db.collection("users").where("uid", "==", uid).limit(1).get({ source: "server" });
          if (!q.empty) doc = q.docs[0];
        }
        if (!doc && saveUser) {
          const q = await db.collection("users").where("save_username", "==", saveUser).limit(1).get({ source: "server" });
          if (!q.empty) doc = q.docs[0];
        }
        if (doc && doc.exists) {
          return { exists: true, user: mapFirestoreUser(doc.id, doc.data()) };
        }
        return { exists: false, reason: "deleted" };
      } catch (err) {
        return { exists: null, offline: true, error: err && err.message ? err.message : String(err) };
      }
    },

    subscribeCurrentUser(userOrUid, onChange, onDeleted, onError) {
      if (!init() || !userOrUid) return () => {};
      const isObj = typeof userOrUid === "object" && userOrUid !== null;
      const uid = isObj ? String(userOrUid.uid || "").trim() : String(userOrUid).trim();
      const docId = isObj ? String(userOrUid.docId || userOrUid.uid || "").trim() : String(userOrUid).trim();
      if (!docId && !uid) return () => {};

      let cancelled = false;
      let innerUnsub = null;
      let deletedNotified = false;
      const fireDeleted = reason => {
        if (cancelled || deletedNotified) return;
        deletedNotified = true;
        if (typeof onDeleted === "function") onDeleted(reason || "deleted");
      };

      resolveUserDocRef(userOrUid).then(ref => {
        if (cancelled || !ref) return;
        innerUnsub = ref.onSnapshot(
          { includeMetadataChanges: true },
          async doc => {
            if (cancelled) return;
            if (doc.exists) {
              const mapped = mapFirestoreUser(doc.id, doc.data());
              if (mapped && typeof onChange === "function") onChange(mapped);
              return;
            }
            if (typeof onDeleted !== "function") return;
            try {
              if (!doc.metadata.fromCache) {
                if (uid) {
                  const q = await db.collection("users").where("uid", "==", uid).limit(1).get({ source: "server" }).catch(() => null);
                  if (q && !q.empty) return;
                }
                fireDeleted("deleted");
              } else {
                const srv = await ref.get({ source: "server" });
                if (!srv.exists) {
                  if (uid) {
                    const q = await db.collection("users").where("uid", "==", uid).limit(1).get({ source: "server" }).catch(() => null);
                    if (q && !q.empty) return;
                  }
                  fireDeleted("deleted");
                }
              }
            } catch (_) {
              // Offline: keinen fälschlichen Logout auslösen
            }
          },
          err => {
            if (!cancelled && typeof onError === "function") onError(err);
          }
        );
      }).catch(err => {
        if (!cancelled && typeof onError === "function") onError(err);
      });

      return trackUnsub(() => {
        cancelled = true;
        if (typeof innerUnsub === "function") {
          try { innerUnsub(); } catch (_) {}
        }
      });
    },

    subscribeAllUsers(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error(lastError || "Cloud nicht verfügbar"));
        return () => {};
      }
      const unsub = db.collection("users").onSnapshot(
        snap => {
          const list = [];
          snap.forEach(doc => {
            const u = mapFirestoreUser(doc.id, doc.data());
            if (u) list.push(u);
          });
          onUpdate(list);
        },
        err => {
          console.warn("all users listener:", err);
          if (typeof onError === "function") onError(err);
        }
      );
      return trackUnsub(unsub);
    },

    // ---- MEMBERSHIPS (Cloud Collection 'memberships' wie JoinActivity.kt) ----
    async fetchActiveMemberships() {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const snap = await db.collection("memberships").where("isActive", "==", true).get();
      const list = [];
      snap.forEach(doc => {
        const mapped = mapMembershipDoc(doc.id, doc.data());
        if (mapped && mapped.name) list.push(mapped);
      });
      list.sort((a, b) => (a.orderIndex - b.orderIndex) || a.name.localeCompare(b.name, "de"));
      return list;
    },

    subscribeActiveMemberships(onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("memberships").where("isActive", "==", true).onSnapshot(
        snap => {
          const list = [];
          snap.forEach(doc => {
            const mapped = mapMembershipDoc(doc.id, doc.data());
            if (mapped && mapped.name) list.push(mapped);
          });
          list.sort((a, b) => (a.orderIndex - b.orderIndex) || a.name.localeCompare(b.name, "de"));
          onUpdate(list);
        },
        err => console.warn("memberships listener:", err)
      );
      return trackUnsub(unsub);
    },

    async isUsernameAvailable(name) {
      if (!init()) return true;
      const normalized = String(name || "").toLowerCase().replace(/\s+/g, "");
      if (!normalized) return false;
      try {
        const snap = await db.collection("users").where("save_username", "==", normalized).limit(1).get();
        return snap.empty;
      } catch (_) {
        return true;
      }
    },

    async findAvailableUsername(base) {
      const cleanBase = String(base || "Mitglied").replace(/[^A-Za-zÄÖÜäöüß]/g, "") || "Mitglied";
      let suffix = 1;
      while (suffix < 500) {
        const candidate = suffix === 1 ? cleanBase : (cleanBase + suffix);
        const ok = await FKCloud.isUsernameAvailable(candidate);
        if (ok) return candidate;
        suffix++;
      }
      return cleanBase + Date.now().toString().slice(-4);
    },

    async getNextSequentialUid(prefix, counterDoc) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const counterRef = db.collection("metadata").doc(counterDoc);
      return await db.runTransaction(async tx => {
        const snap = await tx.get(counterRef);
        const currentMax = (snap.exists && Number(snap.data().currentMax)) || 0;
        const next = currentMax + 1;
        tx.set(counterRef, { currentMax: next }, { merge: true });
        const fullUid = prefix + next;
        tx.set(db.collection("uid_registry").doc(fullUid), {
          assignedAt: global.firebase.firestore.FieldValue.serverTimestamp(),
          status: "reserved"
        });
        return fullUid;
      });
    },

    generateMembershipContractPdfBlob,

    generateTrainingPlanPdfBlob(plan) {
      const pageH = 842;
      const margin = 50;
      let y = 55;
      const streamBytes = [];
      function pushAscii(s) { for (let i = 0; i < s.length; i++) streamBytes.push(s.charCodeAt(i) & 0xFF); }
      function drawText(text, x, topY, fontRef, size) {
        const pdfY = Math.max(30, pageH - topY);
        pushAscii("BT /" + fontRef + " " + size + " Tf 1 0 0 1 " + x.toFixed(1) + " " + pdfY.toFixed(1) + " Tm ");
        const lit = encodeWinAnsiPdfLiteral(text);
        for (let i = 0; i < lit.length; i++) streamBytes.push(lit[i]);
        pushAscii(" Tj ET\n");
      }

      drawText("TRAININGSPLAN: " + (plan.name || "FitnessKind Plan"), margin, y, "F2", 18);
      y += 28;
      drawText("Kategorie: " + (plan.group || "Ganzkörper") + "  |  Von: " + (plan.creatorName || "FitnessKind"), margin, y, "F1", 12);
      y += 22;
      if (plan.description) {
        drawText(String(plan.description).slice(0, 95), margin, y, "F3", 11);
        y += 22;
      }
      y += 10;
      if (Number(plan.warmupMinutes || 5) > 0) {
        drawText("Warm-up: " + Number(plan.warmupMinutes || 5) + " Min", margin, y, "F2", 12);
        y += 22;
      }
      drawText("ÜBUNGEN:", margin, y, "F2", 14);
      y += 22;
      (plan.exercises || []).forEach((ex, i) => {
        if (y > 760) return;
        const line = (i + 1) + ". " + (ex.name || "Übung") + " — " + (ex.sets || 3) + " x " + (ex.reps || 12) + " (" + (ex.weight || 0) + " kg)";
        drawText(line, margin, y, "F1", 12);
        y += 18;
        if (ex.settings) {
          drawText("   Einstellungen: " + ex.settings, margin + 8, y, "F3", 10);
          y += 15;
        }
        if (ex.note) {
          drawText("   Notiz: " + ex.note, margin + 8, y, "F3", 10);
          y += 15;
        }
      });
      if (Number(plan.cooldownMinutes || 5) > 0 && y < 780) {
        y += 10;
        drawText("Cool-down: " + Number(plan.cooldownMinutes || 5) + " Min", margin, y, "F2", 12);
      }

      const chunks = [];
      let offset = 0;
      const xrefOffsets = [0];
      function appendBytes(arr) { chunks.push(new Uint8Array(arr)); offset += arr.length; }
      function appendStr(s) { appendBytes(asciiBytes(s)); }
      function addObj(num, fn) { xrefOffsets[num] = offset; appendStr(num + " 0 obj\n"); fn(); appendStr("\nendobj\n"); }
      appendStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
      addObj(1, () => appendStr("<< /Type /Catalog /Pages 2 0 R >>"));
      addObj(2, () => appendStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
      addObj(3, () => appendStr("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>"));
      addObj(4, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
      addObj(5, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"));
      addObj(6, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>"));
      addObj(7, () => { appendStr("<< /Length " + streamBytes.length + " >>\nstream\n"); appendBytes(streamBytes); appendStr("endstream"); });
      const xrefStart = offset;
      appendStr("xref\n0 8\n0000000000 65535 f \n");
      for (let i = 1; i <= 7; i++) appendStr(String(xrefOffsets[i]).padStart(10, "0") + " 00000 n \n");
      appendStr("trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n" + xrefStart + "\n%%EOF");
      return new Blob(chunks, { type: "application/pdf" });
    },

    async uploadContractPdf(uid, pdfBlob) {
      if (!init() || !storage || !pdfBlob) return null;
      try {
        const ref = storage.ref().child("contracts/" + uid + "_contract.pdf");
        await ref.put(pdfBlob, { contentType: "application/pdf" });
        return await ref.getDownloadURL();
      } catch (err) {
        console.warn("Contract PDF upload warning:", err);
        return null;
      }
    },

    // Studiofoto (intern): nur Mitarbeiter, nur WebTool, getrennt vom
    // Community-Profilbild. Eigener Storage-Ordner internal_photos/.
    // Zentrale Profile je Kategorie (Kundenservice etc.): nur Admins im WebTool pflegen
    async getCentralProfile(key) {
      if (!init() || !key) return null;
      try {
        const snap = await db.collection("users").doc(String(key)).get();
        return snap.exists ? snap.data() : null;
      } catch (_) { return null; }
    },
    async saveCentralProfile(key, fields) {
      if (!init() || !key) return false;
      await db.collection("users").doc(String(key)).set(
        Object.assign({}, fields, { isServiceAccount: true, updatedAt: Date.now() }),
        { merge: true });
      return true;
    },
    async _prepareAvatarBlob(fileOrBlob) {
      if (!fileOrBlob) return fileOrBlob;
      try {
        const size = Number(fileOrBlob.size || 0);
        const type = String(fileOrBlob.type || "").toLowerCase();
        if (size > 0 && size <= 1500 * 1024 && (type === "image/jpeg" || type === "image/png" || type === "image/webp")) {
          return fileOrBlob;
        }
        if (typeof document === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) {
          return fileOrBlob;
        }
        return await new Promise(resolve => {
          const objUrl = URL.createObjectURL(fileOrBlob);
          const img = new Image();
          img.onload = () => {
            try {
              const maxSide = 1024;
              const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
              const w = Math.max(1, Math.round((img.naturalWidth || maxSide) * scale));
              const h = Math.max(1, Math.round((img.naturalHeight || maxSide) * scale));
              const canvas = document.createElement("canvas");
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext("2d");
              if (!ctx) { URL.revokeObjectURL(objUrl); resolve(fileOrBlob); return; }
              ctx.drawImage(img, 0, 0, w, h);
              canvas.toBlob(outBlob => {
                URL.revokeObjectURL(objUrl);
                resolve(outBlob || fileOrBlob);
              }, "image/jpeg", 0.88);
            } catch (_) {
              URL.revokeObjectURL(objUrl);
              resolve(fileOrBlob);
            }
          };
          img.onerror = () => {
            URL.revokeObjectURL(objUrl);
            resolve(fileOrBlob);
          };
          img.src = objUrl;
        });
      } catch (_) {
        return fileOrBlob;
      }
    },

    async syncCategoryPhotosFromStaff() {
      if (!init()) return 0;
      try {
        const catLabels = {
          kundenservice: "Kundenservice",
          trainer: "Trainer",
          studioleitung: "Studioleitung",
          redakteur: "Redakteur / Marketing",
          empfang: "Empfang & Service",
          service: "Service"
        };
        const snap = await db.collection("webtool_admins").get();
        const bestByCat = {};
        snap.docs.forEach(d => {
          const data = d.data() || {};
          const pic = String(data.profilePicUrl || "").trim();
          if (!pic || pic === "default") return;
          const ts = Number(data.photoUpdatedAt || data.updatedAt || data.createdAt || 0);
          const backupSet = new Set(
            Array.isArray(data.backupCategories)
              ? data.backupCategories.map(c => String(c || "").trim().toLowerCase())
              : []
          );
          const cats = Array.isArray(data.categories)
            ? data.categories.map(c => String(c || "").trim().toLowerCase()).filter(Boolean)
            : [];
          cats.forEach(cat => {
            if (!catLabels[cat] || backupSet.has(cat)) return;
            if (!bestByCat[cat] || ts >= bestByCat[cat].ts) {
              bestByCat[cat] = { url: pic, ts: ts || Date.now() };
            }
          });
        });
        let updated = 0;
        const now = Date.now();
        for (const catKey of Object.keys(bestByCat)) {
          try {
            const catRef = db.collection("users").doc(catKey);
            const existing = await catRef.get();
            const existingData = existing.exists ? (existing.data() || {}) : {};
            const curPic = String(existingData.profilePicUrl || "").trim();
            const curTs = Number(existingData.photoUpdatedAt || existingData.updatedAt || 0);
            const best = bestByCat[catKey];
            if (!curPic || curPic === "default" || best.ts > curTs) {
              const label = catLabels[catKey] || catKey;
              const payload = {
                profilePicUrl: best.url,
                photoUpdatedAt: best.ts || now,
                updatedAt: now,
                isServiceAccount: true
              };
              if (!existingData.uid) payload.uid = catKey;
              if (!existingData.save_username) payload.save_username = catKey;
              if (!existingData.view_username) payload.view_username = label;
              if (!existingData.profileName) payload.profileName = label;
              if (!existingData.accountStatus) {
                payload.accountStatus = "member";
                payload.isMember = true;
                payload.isGuest = false;
              }
              await catRef.set(payload, { merge: true });
              updated++;
            }
          } catch (_) {}
        }
        return updated;
      } catch (err) {
        console.warn("syncCategoryPhotosFromStaff warning:", err);
        return 0;
      }
    },

    async uploadCentralPhoto(key, fileOrBlob) {
      if (!init() || !storage || !fileOrBlob || !key) return null;
      try {
        const uploadBlob = await this._prepareAvatarBlob(fileOrBlob);
        const catKey = String(key).trim().toLowerCase();
        const catLabels = {
          kundenservice: "Kundenservice",
          trainer: "Trainer",
          studioleitung: "Studioleitung",
          redakteur: "Redakteur / Marketing",
          empfang: "Empfang & Service",
          service: "Service",
          admin: "Admin"
        };
        const ref = storage.ref().child("profile_pics/" + catKey + ".jpg");
        await ref.put(uploadBlob, {
          contentType: (uploadBlob && uploadBlob.type) || "image/jpeg",
          cacheControl: "no-cache"
        });
        const url = await ref.getDownloadURL();
        const now = Date.now();
        const docRef = db.collection("users").doc(catKey);
        const existing = await docRef.get();
        const existingData = existing.exists ? (existing.data() || {}) : {};
        const label = catLabels[catKey] || catKey;
        const payload = {
          profilePicUrl: url,
          photoUpdatedAt: now,
          updatedAt: now,
          isServiceAccount: true
        };
        if (!existingData.uid) payload.uid = catKey;
        if (!existingData.save_username) payload.save_username = catKey;
        if (!existingData.view_username) payload.view_username = label;
        if (!existingData.profileName) payload.profileName = label;
        if (!existingData.accountStatus) {
          payload.accountStatus = "member";
          payload.isMember = true;
          payload.isGuest = false;
        }
        await docRef.set(payload, { merge: true });
        // Auch alle Mitarbeiter dieser Kategorie aktualisieren (letzte Aenderung gewinnt), Backup-Admins auslassen
        try {
          const snap = await db.collection("webtool_admins").where("categories", "array-contains", catKey).get();
          const batch = db.batch();
          let anyWrite = false;
          snap.docs.forEach(d => {
            const bList = Array.isArray((d.data() || {}).backupCategories)
              ? (d.data() || {}).backupCategories.map(c => String(c || "").trim().toLowerCase())
              : [];
            if (bList.includes(catKey)) return;
            batch.set(d.ref, { profilePicUrl: url, photoUpdatedAt: now, updatedAt: now }, { merge: true });
            anyWrite = true;
          });
          if (anyWrite) await batch.commit();
        } catch (_) {}
        return url;
      } catch (err) {
        console.warn("Central photo upload warning:", err);
        return null;
      }
    },

    async uploadStaffPhoto(docId, fileOrBlob, categories) {
      if (!init() || !storage || !fileOrBlob || !docId) return null;
      try {
        const uploadBlob = await this._prepareAvatarBlob(fileOrBlob);
        const catLabels = {
          kundenservice: "Kundenservice",
          trainer: "Trainer",
          studioleitung: "Studioleitung",
          redakteur: "Redakteur / Marketing",
          empfang: "Empfang & Service",
          service: "Service",
          admin: "Admin"
        };
        const cats = Array.isArray(categories)
          ? categories.map(c => String(c || "").trim().toLowerCase()).filter(Boolean)
          : [];
        const key = cats.length ? cats[0] : ("webtool_" + docId);
        const ref = storage.ref().child("profile_pics/" + key + ".jpg");
        await ref.put(uploadBlob, {
          contentType: (uploadBlob && uploadBlob.type) || "image/jpeg",
          cacheControl: "no-cache"
        });
        const url = await ref.getDownloadURL();
        const now = Date.now();
        // Kategorie-Foto gilt fuer alle Mitarbeiter dieser Kategorie.
        // Mehrfach-Kategorie: letzte Aenderung gewinnt, weil sie zuletzt ueberschreibt.
        for (const cat of cats) {
          const catRef = db.collection("users").doc(cat);
          const existing = await catRef.get();
          const existingData = existing.exists ? (existing.data() || {}) : {};
          const label = catLabels[cat] || cat;
          const catPayload = {
            profilePicUrl: url,
            photoUpdatedAt: now,
            updatedAt: now,
            isServiceAccount: true
          };
          if (!existingData.uid) catPayload.uid = cat;
          if (!existingData.save_username) catPayload.save_username = cat;
          if (!existingData.view_username) catPayload.view_username = label;
          if (!existingData.profileName) catPayload.profileName = label;
          if (!existingData.accountStatus) {
            catPayload.accountStatus = "member";
            catPayload.isMember = true;
            catPayload.isGuest = false;
          }
          await catRef.set(catPayload, { merge: true });
          const snap = await db.collection("webtool_admins").where("categories", "array-contains", cat).get();
          const batch = db.batch();
          let anyWrite = false;
          snap.docs.forEach(d => {
            const bList = Array.isArray((d.data() || {}).backupCategories)
              ? (d.data() || {}).backupCategories.map(c => String(c || "").trim().toLowerCase())
              : [];
            if (d.id !== String(docId) && bList.includes(cat)) return;
            batch.set(d.ref, { profilePicUrl: url, photoUpdatedAt: now, updatedAt: now }, { merge: true });
            anyWrite = true;
          });
          if (anyWrite) await batch.commit();
        }
        await db.collection("webtool_admins").doc(String(docId)).set(
          { profilePicUrl: url, photoUpdatedAt: now, updatedAt: now }, { merge: true });
        return url;
      } catch (err) {
        console.warn("Staff photo upload warning:", err);
        return null;
      }
    },

    async uploadInternalPhoto(uid, fileOrBlob) {
      if (!init() || !storage || !fileOrBlob || !uid) return null;
      try {
        const ref = storage.ref().child("internal_photos/" + uid + ".jpg");
        await ref.put(fileOrBlob, { contentType: fileOrBlob.type || "image/jpeg" });
        const url = await ref.getDownloadURL();
        await db.collection("users").doc(String(uid)).set(
          { internalPhotoUrl: url, internalPhotoUpdatedAt: Date.now() }, { merge: true });
        return url;
      } catch (err) {
        console.warn("Internal photo upload warning:", err);
        return null;
      }
    },

    async uploadProfilePic(uid, fileOrBlob) {
      if (!init() || !storage || !fileOrBlob) return null;
      try {
        const ref = storage.ref().child("profile_pics/" + uid + ".jpg");
        await ref.put(fileOrBlob, { contentType: fileOrBlob.type || "image/jpeg" });
        return await ref.getDownloadURL();
      } catch (err) {
        console.warn("Profile pic upload warning:", err);
        return null;
      }
    },

    // ---- VOLLSTÄNDIGE MITGLIEDSCHAFT (1:1 zu FitnessKindV6 JoinActivity.kt) ----
    async registerFullMember(input, options) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const opts = options || {};
      const existingUid = opts.existingInteressentUid || null;
      let uid = existingUid;

      if (!uid) {
        try {
          uid = await FKCloud.getNextSequentialUid("FS-UID ", "member_counter");
        } catch (_) {
          uid = "FS-UID " + Date.now();
        }
      }

      const chosenUsername = String(input.technicalUsername || input.save_username || "").trim().toLowerCase().replace(/\s+/g, "");
      const chosenProfileName = String(input.profileName || input.view_username || chosenUsername).trim();
      const hashedPassword = await hashPassword(input.password);
      const nowMs = Date.now();
      const membership = input.membership || {};

      const statusFields = buildAccountStatusFields("member", opts.updatedBy || "webapp_join", nowMs);
      const profile = Object.assign({
        uid: uid,
        save_username: chosenUsername,
        view_username: chosenProfileName,
        profileName: chosenProfileName,
        firstName: String(input.firstName || "").trim(),
        lastName: String(input.lastName || "").trim(),
        birthDate: String(input.birthDate || ""),
        isMinor: !!input.isMinor,
        guardianFirstName: input.isMinor ? String(input.guardianFirstName || "").trim() : "",
        guardianLastName: input.isMinor ? String(input.guardianLastName || "").trim() : "",
        guardianGender: input.isMinor ? String(input.guardianGender || "keine Angabe") : "keine Angabe",
        gender: String(input.gender || "keine Angabe"),
        city: String(input.city || "").trim(),
        zipCode: String(input.zipCode || "").trim(),
        street: String(input.street || "").trim(),
        houseNumber: String(input.houseNumber || "").trim(),
        email: String(input.email || "").trim(),
        phoneMobile: String(input.phoneMobile || "").trim(),
        phoneLandline: String(input.phoneLandline || "").trim(),
        accountHolder: String(input.accountHolder || "").trim(),
        iban: String(input.iban || "").trim().toUpperCase(),
        bic: String(input.bic || "").trim().toUpperCase(),
        isAdmin: false,
        accountStatusConflict: false,
        accountStatusConflictReason: "",
        membershipTier: String(membership.name || input.membershipTier || ""),
        membershipPrice: Number(membership.price != null ? membership.price : (input.membershipPrice || 0)),
        starterPackagePrice: Number(membership.starterPackagePrice || 0),
        discountedMonthsCount: Number(membership.discountedMonthsCount || 0),
        discountedPrice: Number(membership.discountedPrice || 0),
        isDiscountAtStart: membership.isDiscountAtStart !== undefined ? !!membership.isDiscountAtStart : true,
        membershipServices: String(membership.services || ""),
        contractDurationMonths: membership.minDuration != null ? Number(membership.minDuration) : null,
        contractAcceptedAt: nowMs,
        password: hashedPassword,
        profilePicUrl: "default",
        bio: "",
        instagram: "",
        isDiscoverable: true,
        isOnline: true,
        showStatus: true,
        favoriteStudio: input.favoriteStudio || "Bergheim",
        currentStudio: "",
        studios: [input.favoriteStudio || "Bergheim"],
        createdAt: nowMs,
        account_since_date: nowMs,
        ownTrainingPlans: [],
        savedTrainingPlans: [],
        subscribedTrainingPlans: [],
        friendCount: 0,
        friendRequestsReceivedCount: 0,
        friendRequestsPendingCount: 0,
        friendRequestsRejectedCount: 0,
        checkInsTotal: 0,
        checkOutsTotal: 0
      }, statusFields);

      // 1. Vertrags-PDF generieren (1:1 ContractGenerator.kt) & in Firebase Storage hochladen
      let pdfBlob = null;
      try {
        pdfBlob = generateMembershipContractPdfBlob(profile);
        if (pdfBlob) {
          await FKCloud.uploadContractPdf(uid, pdfBlob);
        }
      } catch (err) {
        console.warn("Contract PDF generation/upload skipped:", err);
      }

      // 2. Optionales Profilbild in Firebase Storage hochladen
      if (opts.profileImageFile) {
        const uploadedUrl = await FKCloud.uploadProfilePic(uid, opts.profileImageFile);
        if (uploadedUrl) {
          profile.profilePicUrl = uploadedUrl;
        } else if (opts.profileImageDataUrl) {
          profile.profilePicUrl = opts.profileImageDataUrl;
        }
      }

      // 3. In Firestore speichern (Merge falls bestehender Interessent auf Mitglied hochgestuft wird)
      if (existingUid) {
        const upgradePayload = Object.assign({}, profile);
        delete upgradePayload.createdAt;
        delete upgradePayload.account_since_date;
        delete upgradePayload.ownTrainingPlans;
        delete upgradePayload.savedTrainingPlans;
        delete upgradePayload.subscribedTrainingPlans;
        delete upgradePayload.friendCount;
        delete upgradePayload.friendRequestsReceivedCount;
        delete upgradePayload.friendRequestsPendingCount;
        delete upgradePayload.friendRequestsRejectedCount;
        delete upgradePayload.checkInsTotal;
        delete upgradePayload.checkOutsTotal;
        await db.collection("users").doc(uid).set(upgradePayload, { merge: true });
      } else {
        await db.collection("users").doc(uid).set(profile);
      }

      return { user: mapFirestoreUser(uid, profile), pdfBlob: pdfBlob };
    },

    async registerUser({ firstName, lastName, email, displayName, password, isMember, contract, accountStatus, accountStatusUpdatedBy }) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const saveUsername = String(displayName || "").replace(/\s+/g, "").toLowerCase();
      const authApi = (global.firebase && typeof global.firebase.auth === "function") ? global.firebase.auth() : auth;
      if (!authApi || !authApi.currentUser) {
        const bridge = await this._callAuthBridge("/api/auth/register-user", "POST", {
          firstName,
          lastName,
          email,
          view_username: displayName,
          save_username: saveUsername,
          password
        });
        const res = bridge.data || {};
        if (!bridge.ok || !res.ok) {
          throw new Error(res.errorGerman || "Registrierung fehlgeschlagen.");
        }
        await this._signInWithCustomToken(res.customToken);
        return mapFirestoreUser(res.docId || res.uid, res.user || {});
      }
      const dup = await db.collection("users").where("save_username", "==", saveUsername).limit(1).get();
      if (!dup.empty) throw new Error("Dieser Nutzername ist bereits vergeben.");

      const targetStatus = normalizeAccountStatus(accountStatus) || (isMember ? "member" : "prospect");
      const updatedBy = accountStatusUpdatedBy || (targetStatus === "member" ? "webtool_admin" : "webapp_register");
      const isMem = targetStatus === "member";

      let uid = "";
      const prefix = isMem ? "FS-UID " : "SeS UID ";
      const counterDoc = isMem ? "member_counter" : "second_stage_counter";
      try {
        uid = await FKCloud.getNextSequentialUid(prefix, counterDoc);
      } catch (_) {
        uid = prefix + Date.now();
      }

      const hashedPassword = await hashPassword(password);
      const nowMs = Date.now();
      const statusFields = buildAccountStatusFields(targetStatus, updatedBy, nowMs);
      const profile = Object.assign({
        uid: uid,
        save_username: saveUsername,
        view_username: displayName,
        profileName: displayName,
        firstName: firstName,
        lastName: lastName,
        email: email,
        password: hashedPassword,
        profilePicUrl: "default",
        bio: "",
        instagram: "",
        createdAt: nowMs,
        account_since_date: nowMs,
        contractAcceptedAt: isMem ? nowMs : 0,
        isDiscoverable: true,
        isAdmin: false,
        accountStatusConflict: false,
        accountStatusConflictReason: "",
        isOnline: true,
        showStatus: true,
        favoriteStudio: "Bergheim",
        currentStudio: "",
        studios: ["Bergheim"],
        membershipTier: isMem ? (contract || "Basis") : "",
        ownTrainingPlans: [],
        savedTrainingPlans: [],
        subscribedTrainingPlans: [],
        friendCount: 0,
        friendRequestsReceivedCount: 0,
        friendRequestsPendingCount: 0,
        friendRequestsRejectedCount: 0,
        checkInsTotal: 0,
        checkOutsTotal: 0
      }, statusFields);

      await db.collection("users").doc(uid).set(profile);
      return mapFirestoreUser(uid, profile);
    },

    async updateUserProfile(userOrUid, updates) {
      if (!init() || !userOrUid) return false;
      const isObj = typeof userOrUid === "object" && userOrUid !== null;
      let targetDocId = isObj ? String(userOrUid.docId || userOrUid.uid || "").trim() : String(userOrUid).trim();
      const uid = isObj ? String(userOrUid.uid || "").trim() : String(userOrUid).trim();
      if (!targetDocId) return false;
      try {
        const direct = await db.collection("users").doc(targetDocId).get();
        if (!direct.exists && uid) {
          const q = await db.collection("users").where("uid", "==", uid).limit(1).get();
          if (!q.empty) targetDocId = q.docs[0].id;
        }
      } catch (_) {}
      await db.collection("users").doc(targetDocId).set(updates, { merge: true });
      return true;
    },

    async changeUserPassword(uid, oldPassword, newPassword) {
      if (!init() || !uid) throw new Error("Cloud nicht verbunden");
      const docRef = db.collection("users").doc(uid);
      const doc = await docRef.get();
      if (!doc.exists) throw new Error("Benutzerkonto nicht gefunden.");
      const data = doc.data() || {};
      const storedPw = String(data.password || "");
      const oldHash = await hashPassword(oldPassword);
      if (storedPw && storedPw !== oldHash && storedPw !== oldPassword) {
        return { ok: false, reason: "wrong_password" };
      }
      const newHash = await hashPassword(newPassword);
      await docRef.set({ password: newHash }, { merge: true });
      return { ok: true };
    },

    async setOffline(uid) {
      if (!db || !uid) return;
      try { await db.collection("users").doc(uid).update({ isOnline: false }); } catch (_) {}
    },

    async getAllUsersAdmin() {
      if (!init()) return [];
      try {
        const snap = await db.collection("users").get();
        return snap.docs
          .map(d => mapFirestoreUser(d.id, d.data()))
          .filter(Boolean)
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      } catch (_) {
        return [];
      }
    },

    normalizeAccountStatus(val) {
      return normalizeAccountStatus(val);
    },

    buildAccountStatusFields(status, updatedBy, nowMs) {
      return buildAccountStatusFields(status, updatedBy, nowMs);
    },

    // Einmalige, idempotente Migration aller bestehenden Dokumente in `users` auf `accountStatus`
    // Verändert KEINE anderen Felder (kein Löschen, kein Überschreiben von Vertrag, Passwort, Profil, Plänen)
    async migrateUsersAccountStatus(onProgress) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const snap = await db.collection("users").get();
      const docs = snap.docs || [];
      const total = docs.length;

      // Doppelte save_username & doppelte E-Mail-Adressen über alle Dokumente erkennen
      const usernameCounts = Object.create(null);
      const emailCounts = Object.create(null);
      docs.forEach(doc => {
        const d = doc.data() || {};
        const su = String(d.save_username || "").trim().toLowerCase();
        const em = String(d.email || "").trim().toLowerCase();
        if (su) usernameCounts[su] = (usernameCounts[su] || 0) + 1;
        if (em) emailCounts[em] = (emailCounts[em] || 0) + 1;
      });

      let checked = 0;
      let migrated = 0;
      let members = 0;
      let prospects = 0;
      let guests = 0;
      const conflictUsers = [];
      const pendingWrites = [];
      const nowMs = Date.now();

      for (const doc of docs) {
        const d = doc.data() || {};
        const uid = d.uid || doc.id;
        checked++;

        const existingValid = normalizeAccountStatus(d.accountStatus);
        if (existingValid) {
          // Idempotent: Dokumente mit gültigem accountStatus werden NICHT angefasst!
          if (d.accountStatusConflict) {
            conflictUsers.push({
              docId: doc.id,
              uid: uid,
              view_username: d.view_username || d.profileName || d.save_username || "Nutzer",
              save_username: d.save_username || "",
              accountStatus: existingValid,
              reason: String(d.accountStatusConflictReason || "Konflikt noch nicht bestätigt")
            });
          }
          continue;
        }

        // Alte Marker einmalig auswerten (exakte Reihenfolge laut Spezifikation 1.2)
        const hasGuestMarker = !!d.isGuest || String(uid).startsWith("T-Uid");
        const rawTier = String(d.membershipTier || d.contract || d.tariff || d.membershipName || "").trim();
        const tierLow = rawTier.toLowerCase();
        const hasActiveTier = rawTier.length > 0 &&
          tierLow !== "vorname" &&
          !tierLow.includes("kein vertrag") &&
          !tierLow.includes("gastzugang");
        const hasMemberMarker =
          !!d.isMember ||
          String(uid).startsWith("FS-UID") ||
          String(uid).startsWith("M-Uid") ||
          Number(d.contractAcceptedAt || 0) > 0 ||
          hasActiveTier ||
          d.userLabel === "First_Level User";

        // Mitglied-Belege (Vertrag/Tier/isMember) schlagen alte Gast-Marker:
        // Wer als Gast gestartet ist und später Mitglied wurde, darf nicht
        // als "guest" migriert werden (Konflikt wird unten trotzdem markiert).
        let determined = "prospect";
        if (hasMemberMarker) {
          determined = "member";
          members++;
        } else if (hasGuestMarker) {
          determined = "guest";
          guests++;
        } else {
          determined = "prospect";
          prospects++;
        }

        // Konflikte erkennen statt raten
        const reasons = [];
        if (hasGuestMarker && hasMemberMarker) {
          reasons.push("Gast-Marker und Mitglied-Marker gleichzeitig vorhanden");
        }
        const normUser = String(d.save_username || "").trim().toLowerCase();
        if (normUser && usernameCounts[normUser] > 1) {
          reasons.push(`Doppelter Nutzername (${normUser}) in mehreren Dokumenten`);
        }
        const normEmail = String(d.email || "").trim().toLowerCase();
        if (normEmail && emailCounts[normEmail] > 1) {
          reasons.push(`Doppelte E-Mail (${normEmail}) in mehreren Dokumenten`);
        }
        if (determined === "member" && !hasActiveTier) {
          reasons.push("Mitglied ohne aktiven Vertrag/Tarif");
        }
        if (determined === "prospect" && hasActiveTier) {
          reasons.push("Interessent mit aktivem Vertrag/Tarif");
        }

        const patch = buildAccountStatusFields(determined, "webtool_migration", nowMs);
        if (reasons.length > 0) {
          patch.accountStatusConflict = true;
          patch.accountStatusConflictReason = reasons.join(" · ");
          conflictUsers.push({
            docId: doc.id,
            uid: uid,
            view_username: d.view_username || d.profileName || d.save_username || "Nutzer",
            save_username: d.save_username || "",
            accountStatus: determined,
            reason: patch.accountStatusConflictReason
          });
        }

        pendingWrites.push({ ref: doc.ref, patch });
        migrated++;
      }

      // Batch-Writes (merge) in Blöcken zu je max. 400 Dokumenten
      const BATCH_LIMIT = 400;
      for (let i = 0; i < pendingWrites.length; i += BATCH_LIMIT) {
        const chunk = pendingWrites.slice(i, i + BATCH_LIMIT);
        const batch = db.batch();
        chunk.forEach(item => batch.set(item.ref, item.patch, { merge: true }));
        await batch.commit();
        if (typeof onProgress === "function") {
          onProgress({
            checked,
            total,
            written: Math.min(i + chunk.length, pendingWrites.length),
            migrated,
            members,
            prospects,
            guests,
            conflicts: conflictUsers.length
          });
        }
      }

      const summary = {
        checked,
        total,
        migrated,
        members,
        prospects,
        guests,
        conflicts: conflictUsers.length,
        conflictUsers
      };
      if (typeof onProgress === "function") onProgress(summary);
      return summary;
    },

    async resolveAccountStatusConflict(userOrUid, confirmedStatus) {
      if (!init() || !userOrUid) throw new Error(lastError || "Cloud nicht verfügbar");
      const isObj = typeof userOrUid === "object" && userOrUid !== null;
      let targetDocId = isObj ? String(userOrUid.docId || userOrUid.uid || "").trim() : String(userOrUid).trim();
      const uid = isObj ? String(userOrUid.uid || "").trim() : String(userOrUid).trim();
      if (!targetDocId) throw new Error("Ungültige Nutzer-ID");
      try {
        const direct = await db.collection("users").doc(targetDocId).get();
        if (!direct.exists && uid) {
          const q = await db.collection("users").where("uid", "==", uid).limit(1).get();
          if (!q.empty) targetDocId = q.docs[0].id;
        }
      } catch (_) {}

      const statusFields = buildAccountStatusFields(confirmedStatus, "webtool_admin", Date.now());
      const patch = Object.assign({
        accountStatusConflict: false,
        accountStatusConflictReason: "",
        updatedAt: Date.now()
      }, statusFields);
      await db.collection("users").doc(targetDocId).set(patch, { merge: true });
      const fresh = await db.collection("users").doc(targetDocId).get();
      return { ok: true, user: fresh.exists ? mapFirestoreUser(targetDocId, fresh.data()) : null };
    },

    async createCustomerUser(payload) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const p = payload || {};
      const rawLoginId = String(p.loginId || p.save_username || p.username || "").trim();
      const profileName = String(p.profileName || p.view_username || rawLoginId).trim();
      const rawPassword = String(p.password == null ? "" : p.password);
      if (!rawLoginId) return { ok: false, reason: "missing_username" };
      if (rawPassword.length < 4) return { ok: false, reason: "password_too_short" };

      const saveUsername = rawLoginId.replace(/\s+/g, "").toLowerCase();
      const dupSnap = await db.collection("users").where("save_username", "==", saveUsername).limit(1).get();
      if (!dupSnap.empty) return { ok: false, reason: "username_taken" };

      const now = Date.now();
      const statusType = normalizeAccountStatus(p.accountStatus || p.customerStatus) || "prospect";
      const uidPrefix = statusType === "member" ? "FS-UID-" : (statusType === "guest" ? "T-Uid-" : "I-Uid-");
      const uid = uidPrefix + now;
      const hashedPassword = (await hashPassword(rawPassword)).toLowerCase();
      const favStudio = String(p.favoriteStudio || p.studio || "Bergheim").trim() || "Bergheim";
      const tier = statusType === "member" ? String(p.membershipTier || p.contract || "FitnessKind Mitgliedschaft").trim() : "";
      const statusFields = buildAccountStatusFields(statusType, p.accountStatusUpdatedBy || "webtool_admin", now);

      const profile = Object.assign({
        uid,
        view_username: profileName || saveUsername,
        save_username: saveUsername,
        profileName: profileName || saveUsername,
        password: hashedPassword,
        firstName: String(p.firstName || "").trim(),
        lastName: String(p.lastName || "").trim(),
        birthDate: String(p.birthDate || "").trim(),
        gender: String(p.gender || "keine Angabe"),
        email: String(p.email || "").trim(),
        phoneMobile: String(p.phoneMobile || "").trim(),
        phoneLandline: String(p.phoneLandline || "").trim(),
        street: String(p.street || "").trim(),
        houseNumber: String(p.houseNumber || "").trim(),
        zipCode: String(p.zipCode || "").trim(),
        city: String(p.city || "").trim(),
        favoriteStudio: favStudio,
        studios: [favStudio],
        isAdmin: false,
        isBlocked: !!p.isBlocked,
        userCategory: "kunde",
        accountStatusConflict: false,
        accountStatusConflictReason: "",
        membershipTier: tier,
        contract: tier || (statusType === "guest" ? "Gastzugang" : "Kein Vertrag (Interessent)"),
        membershipPrice: Number(p.membershipPrice || 0),
        contractDurationMonths: Number(p.contractDurationMonths || 0) || null,
        openPayments: Number(p.openPayments || 0),
        adminNotes: String(p.adminNotes || "").trim(),
        contractAcceptedAt: statusType === "member" ? now : 0,
        createdAt: now,
        account_since_date: now,
        profilePicUrl: "default",
        isDiscoverable: true,
        showStatus: true,
        isOnline: false
      }, statusFields);

      await db.collection("users").doc(uid).set(profile);
      return { ok: true, user: mapFirestoreUser(uid, profile) };
    },

    async updateCustomerUserAdmin(userOrUid, payload) {
      if (!init() || !userOrUid) throw new Error(lastError || "Cloud nicht verfügbar");
      const p = payload || {};
      const isObj = typeof userOrUid === "object" && userOrUid !== null;
      let targetDocId = isObj ? String(userOrUid.docId || userOrUid.uid || "").trim() : String(userOrUid).trim();
      const uid = isObj ? String(userOrUid.uid || "").trim() : String(userOrUid).trim();
      if (!targetDocId) throw new Error("Ungültige Nutzer-ID");

      try {
        const direct = await db.collection("users").doc(targetDocId).get();
        if (!direct.exists && uid) {
          const q = await db.collection("users").where("uid", "==", uid).limit(1).get();
          if (!q.empty) targetDocId = q.docs[0].id;
        }
      } catch (_) {}

      const now = Date.now();
      const updates = { updatedAt: now };
      const rawLoginId = p.loginId !== undefined ? p.loginId : (p.save_username !== undefined ? p.save_username : p.username);
      if (rawLoginId !== undefined) {
        const su = String(rawLoginId || "").trim().replace(/\s+/g, "").toLowerCase();
        if (su) {
          const dupSnap = await db.collection("users").where("save_username", "==", su).limit(5).get();
          if (dupSnap.docs.some(d => d.id !== targetDocId)) {
            return { ok: false, reason: "username_taken" };
          }
          updates.save_username = su;
        }
      }
      const rawProfile = p.profileName !== undefined ? p.profileName : p.view_username;
      if (rawProfile !== undefined) {
        const pn = String(rawProfile || "").trim() || updates.save_username || "";
        if (pn) {
          updates.profileName = pn;
          updates.view_username = pn;
        }
      }
      ["firstName", "lastName", "birthDate", "gender", "email", "phoneMobile", "phoneLandline", "street", "houseNumber", "zipCode", "city", "adminNotes"].forEach(k => {
        if (p[k] !== undefined) updates[k] = String(p[k] || "").trim();
      });
      if (p.favoriteStudio !== undefined) {
        const fs = String(p.favoriteStudio || "").trim();
        updates.favoriteStudio = fs;
        if (fs) updates.studios = [fs];
      }
      const rawStatus = p.accountStatus !== undefined ? p.accountStatus : p.customerStatus;
      if (rawStatus !== undefined) {
        const st = normalizeAccountStatus(rawStatus) || "prospect";
        Object.assign(updates, buildAccountStatusFields(st, p.accountStatusUpdatedBy || "webtool_admin", now));
        updates.accountStatusConflict = false;
        updates.accountStatusConflictReason = "";
        if (st === "member" && !Number(p.contractAcceptedAt || 0)) {
          updates.contractAcceptedAt = now;
        }
      }
      if (p.membershipTier !== undefined) {
        const t = String(p.membershipTier || "").trim();
        updates.membershipTier = t;
        const stEff = updates.accountStatus || (isObj ? userOrUid.accountStatus : "prospect");
        updates.contract = t || (stEff === "member" ? "Mitgliedschaft aktiv" : (stEff === "guest" ? "Gastzugang" : "Kein Vertrag (Interessent)"));
      }
      if (p.membershipPrice !== undefined) updates.membershipPrice = Number(p.membershipPrice || 0);
      if (p.contractDurationMonths !== undefined) updates.contractDurationMonths = Number(p.contractDurationMonths || 0) || null;
      if (p.openPayments !== undefined) updates.openPayments = Number(p.openPayments || 0);
      if (p.isBlocked !== undefined) updates.isBlocked = !!p.isBlocked;
      if (p.newPassword && String(p.newPassword).length >= 4) {
        updates.password = (await hashPassword(String(p.newPassword))).toLowerCase();
      }

      await db.collection("users").doc(targetDocId).set(updates, { merge: true });
      const fresh = await db.collection("users").doc(targetDocId).get();
      return { ok: true, user: fresh.exists ? mapFirestoreUser(targetDocId, fresh.data()) : null };
    },

    async deleteUserAccount(uidOrUser) {
      if (!init() || !uidOrUser) return false;
      const isObj = typeof uidOrUser === "object" && uidOrUser !== null;
      let targetDocId = isObj ? String(uidOrUser.docId || uidOrUser.uid || "").trim() : String(uidOrUser).trim();
      const uid = isObj ? String(uidOrUser.uid || targetDocId).trim() : String(uidOrUser).trim();
      if (!targetDocId) return false;
      try {
        const direct = await db.collection("users").doc(targetDocId).get();
        if (!direct.exists && uid) {
          const q = await db.collection("users").where("uid", "==", uid).limit(1).get();
          if (!q.empty) targetDocId = q.docs[0].id;
        }
      } catch (_) {}
      const fsSnap = await db.collection("friendships").where("uids", "array-contains", uid).get();
      const batch = db.batch();
      fsSnap.forEach(d => batch.delete(d.ref));
      batch.delete(db.collection("users").doc(targetDocId));
      await batch.commit();
      return true;
    },

    // ---- TRAINING: TRAININGSPLÄNE ----
    subscribeTrainingPlans(userOrGetter, onUpdate) {
      if (!init()) return () => {};
      const getUser = typeof userOrGetter === "function" ? userOrGetter : () => userOrGetter;
      let globalRaw = [];
      let userRaw = [];

      const emit = () => {
        const u = getUser();
        const merged = new Map();
        globalRaw.forEach(item => {
          const p = mapTrainingPlan(item.docId, item.data, u);
          merged.set(p.id, p);
        });
        userRaw.forEach(item => {
          const p = mapTrainingPlan(item.docId, item.data, u);
          p.isMine = true;
          merged.set(p.id, p);
        });
        onUpdate(Array.from(merged.values()));
      };

      const u1 = db.collection("training_plans").onSnapshot(
        snap => {
          globalRaw = [];
          snap.forEach(doc => globalRaw.push({ docId: doc.id, data: doc.data() || {} }));
          emit();
        },
        err => console.warn("training_plans listener:", err)
      );
      trackUnsub(u1);

      let u2 = () => {};
      const initialUser = getUser();
      const userDocId = initialUser && !initialUser.isGuest ? (initialUser.docId || initialUser.uid) : "";
      if (userDocId) {
        u2 = db.collection("users").doc(String(userDocId)).collection("training_plans").onSnapshot(
          snap => {
            userRaw = [];
            snap.forEach(doc => userRaw.push({ docId: doc.id, data: doc.data() || {} }));
            emit();
          },
          () => {}
        );
        trackUnsub(u2);
      }

      return () => { u1(); u2(); };
    },

    async fetchTrainingPlans(currentUser) {
      if (!init()) return [];
      const merged = new Map();
      const snap = await db.collection("training_plans").get();
      snap.forEach(doc => {
        const p = mapTrainingPlan(doc.id, doc.data() || {}, currentUser);
        merged.set(p.id, p);
      });
      const userDocId = currentUser && !currentUser.isGuest ? (currentUser.docId || currentUser.uid) : "";
      if (userDocId) {
        try {
          const uSnap = await db.collection("users").doc(String(userDocId)).collection("training_plans").get();
          uSnap.forEach(doc => {
            const p = mapTrainingPlan(doc.id, doc.data() || {}, currentUser);
            p.isMine = true;
            merged.set(p.id, p);
          });
        } catch (_) {}
      }
      return Array.from(merged.values());
    },

    async fetchCloudExercises(studioName) {
      if (!init()) return [];
      const out = [];
      const readSnap = snap => {
        snap.forEach(doc => {
          const d = doc.data() || {};
          const cat = String(d.category || "Geräte").trim();
          const musc = String(d.name || "").trim();
          const exArr = Array.isArray(d.exercises)
            ? d.exercises
            : String(d.exercises || "").split(",");
          exArr.map(s => String(s || "").trim()).filter(Boolean).forEach(exName => {
            out.push({ name: exName, muskelgruppe: musc, category: cat });
          });
        });
      };
      try {
        if (studioName) {
          const sSnap = await db.collection("studios").doc(String(studioName)).collection("muscles").get();
          readSnap(sSnap);
        }
      } catch (_) {}
      try {
        const gSnap = await db.collection("muscles").get();
        readSnap(gSnap);
      } catch (_) {}
      return out;
    },

    async saveTrainingPlan(plan, currentUser) {
      if (!init()) throw new Error("Cloud nicht verbunden");
      const id = String(plan.id || Date.now());
      const docKey = String(plan.docId || id);
      const exercisesJson = plan.exercisesJson && !Array.isArray(plan.exercises)
        ? String(plan.exercisesJson)
        : serializeExercisesJson(plan.exercises);
      const todayDe = new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
      const docData = {
        id: id,
        name: plan.name,
        category: plan.group || "Benutzerdefiniert",
        location: plan.location || "",
        description: plan.description !== undefined ? String(plan.description) : ("Erstellt von " + (currentUser ? currentUser.view_username : "Mitglied")),
        exercisesJson: exercisesJson,
        musclesJson: plan.musclesJson || plan.group || "Ganzkörper",
        weekdaysJson: plan.weekdaysJson || "[]",
        creatorName: plan.creatorName || (currentUser ? currentUser.view_username : "Mitglied"),
        creatorUid: plan.creatorUid !== undefined ? plan.creatorUid : (currentUser ? currentUser.uid : ""),
        publishDate: plan.publishDate || todayDe,
        warmupMinutes: plan.warmupMinutes !== undefined ? Number(plan.warmupMinutes) : 5,
        cooldownMinutes: plan.cooldownMinutes !== undefined ? Number(plan.cooldownMinutes) : 5,
        restBasicSeconds: plan.restBasicSeconds !== undefined ? Number(plan.restBasicSeconds) : 120,
        restIsoSeconds: plan.restIsoSeconds !== undefined ? Number(plan.restIsoSeconds) : 60,
        lastUpdated: global.firebase.firestore.FieldValue.serverTimestamp()
      };
      const isPublic = plan.isPublic !== false;
      const userRef = (currentUser && currentUser.uid && !currentUser.isGuest)
        ? await resolveUserDocRef(currentUser)
        : null;

      if (isPublic || !userRef) {
        await db.collection("training_plans").doc(docKey).set(docData, { merge: true });
      } else {
        await userRef.collection("training_plans").doc(docKey).set(docData, { merge: true });
      }

      if (userRef) {
        try {
          const updates = {
            savedTrainingPlans: global.firebase.firestore.FieldValue.arrayUnion(id),
            subscribedTrainingPlans: global.firebase.firestore.FieldValue.arrayUnion(id)
          };
          if (!plan.creatorUid || plan.creatorUid === currentUser.uid || plan.isMine) {
            updates.ownTrainingPlans = global.firebase.firestore.FieldValue.arrayUnion(id);
          }
          await userRef.set(updates, { merge: true });
        } catch (_) {}
      }
      const mapped = mapTrainingPlan(docKey, docData, currentUser);
      mapped.isSaved = true;
      return mapped;
    },

    async toggleSavePlan(userOrUid, planId, currentlySaved, extraPlanDocId) {
      if (!init() || !userOrUid) throw new Error("Cloud nicht verbunden");
      const userRef = await resolveUserDocRef(userOrUid);
      if (!userRef) throw new Error("Benutzerprofil in Cloud nicht gefunden");
      const idStr = String(planId);
      const FV = global.firebase.firestore.FieldValue;
      if (currentlySaved) {
        const toRemove = [idStr];
        if (extraPlanDocId && String(extraPlanDocId) !== idStr) toRemove.push(String(extraPlanDocId));
        if (/^\d+$/.test(idStr)) toRemove.push(Number(idStr));
        const remOp = FV.arrayRemove.apply(FV, toRemove);
        await userRef.set({
          savedTrainingPlans: remOp,
          subscribedTrainingPlans: remOp
        }, { merge: true });
        return { ok: true, subscribed: false };
      } else {
        const addOp = FV.arrayUnion(idStr);
        await userRef.set({
          savedTrainingPlans: addOp,
          subscribedTrainingPlans: addOp
        }, { merge: true });
        return { ok: true, subscribed: true };
      }
    },

    async deleteTrainingPlan(userOrUid, planId, extraPlanDocId) {
      if (!init()) return;
      const id = String(planId);
      const docKey = String(extraPlanDocId || planId);
      await db.collection("training_plans").doc(docKey).delete();
      if (userOrUid) {
        try {
          const userRef = await resolveUserDocRef(userOrUid);
          if (userRef) {
            const toRemove = [id];
            if (docKey !== id) toRemove.push(docKey);
            if (/^\d+$/.test(id)) toRemove.push(Number(id));
            const remOp = global.firebase.firestore.FieldValue.arrayRemove.apply(global.firebase.firestore.FieldValue, toRemove);
            await userRef.set({
              ownTrainingPlans: remOp,
              savedTrainingPlans: remOp,
              subscribedTrainingPlans: remOp
            }, { merge: true });
          }
        } catch (_) {}
      }
    },

    // ---- TRAINING: WORKOUT-HISTORIE ----
    subscribeWorkoutLogs(uid, onUpdate) {
      if (!init() || !uid) return () => {};
      const unsub = db.collection("users").doc(uid).collection("workout_logs")
        .orderBy("timestamp", "desc")
        .limit(50)
        .onSnapshot(
          snap => {
            const list = [];
            snap.forEach(doc => {
              const d = doc.data();
              list.push({
                id: doc.id,
                date: d.date || formatDateTime(d.timestamp),
                timestamp: d.timestamp || 0,
                plan: d.planName || d.plan || "Training",
                duration: Number(d.durationMinutes || d.duration || 0),
                exercises: Number(d.exercisesCompleted || d.exercises || 0),
                volume: Number(d.totalVolume || d.volume || 0),
                exercisesCompletedJson: d.exercisesCompletedJson || ""
              });
            });
            onUpdate(list);
          },
          () => {}
        );
      return trackUnsub(unsub);
    },

    async saveWorkoutLog(uid, log) {
      if (!init() || !uid) return;
      const payload = {
        planId: String(log.planId || ""),
        planName: log.plan || "Training",
        date: log.date,
        timestamp: Date.now(),
        durationMinutes: Number(log.duration || 0),
        exercisesCompleted: Number(log.exercises || 0),
        totalVolume: Number(log.volume || 0),
        exercisesCompletedJson: String(log.exercisesCompletedJson || "")
      };
      await db.collection("users").doc(uid).collection("workout_logs").add(payload);
    },

    // ---- TRAINING & HOME: CHECK-INS (exakt wie ProfileActivity.kt:660) ----
    subscribeCheckIns(uid, onUpdate) {
      if (!init() || !uid) return () => {};
      const unsub = db.collection("users").doc(uid).collection("check_ins")
        .orderBy("timestampIn", "desc")
        .limit(50)
        .onSnapshot(
          snap => {
            const list = [];
            snap.forEach(doc => {
              const d = doc.data();
              const tIn = d.timestampIn || 0;
              const tOut = d.timestampOut || null;
              let duration = "Aktiv";
              if (tOut && tIn) {
                const mins = Math.max(1, Math.round((tOut - tIn) / 60000));
                duration = mins >= 60 ? (Math.floor(mins / 60) + "h " + (mins % 60) + "m") : (mins + " Min.");
              }
              list.push({
                id: doc.id,
                studio: d.studioName || "FitnessKing",
                date: formatDateTime(tIn),
                timestampIn: tIn,
                timestampOut: tOut,
                duration: duration
              });
            });
            onUpdate(list);
          },
          () => {}
        );
      return trackUnsub(unsub);
    },

    async updateUserCheckInQrCode(uid, qrToken) {
      if (!init() || !uid || !qrToken) return false;
      try {
        await db.collection("users").doc(String(uid)).set({
          checkInQrCode: String(qrToken),
          checkInQrUpdatedAt: Date.now()
        }, { merge: true });
        return true;
      } catch (_) {
        return false;
      }
    },

    async checkIn(uid, studioName, opts) {
      if (!init() || !uid) return null;
      const nowMs = Date.now();
      const o = opts && typeof opts === "object" ? opts : {};
      const method = String(o.method || "qr").toLowerCase();
      const ref = await db.collection("users").doc(uid).collection("check_ins").add({
        studioName: studioName,
        method: method,
        turnstileId: String(o.turnstileId || ""),
        turnstileName: String(o.turnstileName || ""),
        entrance: String(o.entrance || "Haupteingang"),
        timestampIn: nowMs,
        timestampOut: null
      });
      let userData = null;
      try {
        const uSnap = await db.collection("users").doc(uid).get();
        if (uSnap.exists) userData = uSnap.data() || null;
      } catch (_) {}
      try {
        await db.collection("users").doc(uid).set({
          currentStudio: studioName,
          lastCheckIn: nowMs,
          lastGymVisit: nowMs,
          checkInsTotal: global.firebase.firestore.FieldValue.increment(1)
        }, { merge: true });
      } catch (_) {}
      if (!o.skipAccessEventLog) {
        try {
          const fullName = userData
            ? ([userData.firstName, userData.lastName].filter(Boolean).join(" ").trim() || userData.view_username || userData.save_username || uid)
            : (o.userName || uid);
          const studioPhotoUrl = (userData && (userData.internalPhotoUrl || (userData.profilePicUrl && userData.profilePicUrl !== "default" ? userData.profilePicUrl : ""))) || String(o.studioPhotoUrl || "");
          await db.collection("access_checkin_events").add({
            timestamp: nowMs,
            studio: String(studioName || "Bergheim"),
            turnstileId: String(o.turnstileId || ""),
            turnstileName: String(o.turnstileName || "App QR-Check-in"),
            entrance: String(o.entrance || "Haupteingang"),
            method: method,
            result: "allowed",
            reason: String(o.reason || "Check-in erfolgreich"),
            userType: "kunde",
            userUid: String(uid),
            userDocId: String(uid),
            userName: String(fullName),
            studioPhotoUrl: String(studioPhotoUrl),
            chipType: String(o.chipType || ""),
            credentialHint: String(o.credentialHint || (method === "qr" ? "QR-Code" : "App")),
            checkInDocId: ref.id
          });
        } catch (_) {}
      }
      return ref.id;
    },

    async checkOut(uid, activeCheckInId) {
      if (!init() || !uid) return;
      const nowMs = Date.now();
      if (activeCheckInId) {
        try {
          await db.collection("users").doc(uid).collection("check_ins").doc(activeCheckInId).update({
            timestampOut: nowMs
          });
        } catch (_) {}
      }
      try {
        await db.collection("users").doc(uid).set({
          currentStudio: "",
          lastCheckOut: nowMs,
          checkOutsTotal: global.firebase.firestore.FieldValue.increment(1)
        }, { merge: true });
      } catch (_) {}
    },

    // ---- TRAINING: WETTKÄMPFE, KURSE & STUDIOS ----
    subscribeChallenges(myUid, onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("challenges").onSnapshot(
        snap => {
          const list = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            const uids = Array.isArray(d.participantUids) ? d.participantUids : [];
            list.push({
              id: doc.id,
              title: d.title || d.name || "Wettkampf",
              description: d.description || d.info || "",
              category: d.category || "Wettkampf",
              date: d.date || "01.10.2024",
              duration: d.duration || "",
              difficulty: d.difficulty || "",
              bannerColor: d.bannerColor || "#FF4444",
              bannerImageUrl: d.bannerImageUrl || "",
              studio: d.studio || d.studioName || "Alle Studios",
              info: d.info || d.description || "",
              participants: typeof d.participants === "number" ? d.participants : uids.length,
              joined: !!(myUid && uids.includes(myUid)),
              isCloud: true
            });
          });
          onUpdate(list);
        },
        () => {}
      );
      return trackUnsub(unsub);
    },

    async createChallenge(item, myUid) {
      if (!init()) throw new Error("Cloud nicht verbunden");
      const id = String(item.id || ("ch_" + Date.now()));
      const payload = {
        id: id,
        title: item.title,
        description: item.description || "",
        category: item.category || "Wettkampf",
        date: item.date || "",
        duration: item.duration || "",
        difficulty: item.difficulty || "Mittel",
        bannerColor: item.bannerColor || "#FF4444",
        bannerImageUrl: item.bannerImageUrl || "",
        studio: item.studio || "Alle Studios",
        participantUids: myUid ? [myUid] : [],
        participants: myUid ? 1 : 0,
        createdAt: Date.now()
      };
      await db.collection("challenges").doc(id).set(payload, { merge: true });
      return Object.assign({}, payload, { joined: !!myUid, isCloud: true });
    },

    async toggleChallengeJoin(challengeId, myUid, currentlyJoined) {
      if (!init() || !myUid) return;
      const FV = global.firebase.firestore.FieldValue;
      await db.collection("challenges").doc(String(challengeId)).set({
        participantUids: currentlyJoined ? FV.arrayRemove(myUid) : FV.arrayUnion(myUid),
        participants: FV.increment(currentlyJoined ? -1 : 1)
      }, { merge: true });
    },

    subscribeCourses(myUid, onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("courses").onSnapshot(
        snap => {
          const list = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            const uids = Array.isArray(d.participantUids) ? d.participantUids : [];
            const maxP = Number(d.maxParticipants || 20);
            const curP = typeof d.participants === "number" ? d.participants : uids.length;
            const free = Math.max(0, maxP - curP);
            list.push({
              id: doc.id,
              title: d.title || d.name || "Kurs",
              instructor: d.instructor || d.trainer || "Coach",
              trainer: d.instructor || d.trainer || "Coach",
              date: d.date || "01.10.2024",
              time: d.time || d.schedule || "",
              duration: d.duration || "60 Min",
              description: d.description || "",
              bannerColor: d.bannerColor || "#4444FF",
              bannerImageUrl: d.bannerImageUrl || "",
              studio: d.studio || d.studioName || "FitnessKing",
              participants: curP,
              maxParticipants: maxP,
              spots: free > 0 ? (free + " Plätze frei") : "Ausgebucht",
              joined: !!(myUid && uids.includes(myUid)),
              isCloud: true
            });
          });
          onUpdate(list);
        },
        () => {}
      );
      return trackUnsub(unsub);
    },

    async createCourse(item, myUid) {
      if (!init()) throw new Error("Cloud nicht verbunden");
      const id = String(item.id || ("co_" + Date.now()));
      const payload = {
        id: id,
        title: item.title,
        instructor: item.instructor || item.trainer || "Coach",
        date: item.date || "",
        time: item.time || "",
        duration: item.duration || "60 Min",
        description: item.description || "",
        bannerColor: item.bannerColor || "#4444FF",
        bannerImageUrl: item.bannerImageUrl || "",
        studio: item.studio || "FitnessKing",
        participantUids: myUid ? [myUid] : [],
        participants: myUid ? 1 : 0,
        maxParticipants: Number(item.maxParticipants || 20),
        createdAt: Date.now()
      };
      await db.collection("courses").doc(id).set(payload, { merge: true });
      return Object.assign({}, payload, { trainer: payload.instructor, joined: !!myUid, isCloud: true });
    },

    async toggleCourseJoin(courseId, myUid, currentlyJoined) {
      if (!init() || !myUid) return;
      const FV = global.firebase.firestore.FieldValue;
      await db.collection("courses").doc(String(courseId)).set({
        participantUids: currentlyJoined ? FV.arrayRemove(myUid) : FV.arrayUnion(myUid),
        participants: FV.increment(currentlyJoined ? -1 : 1)
      }, { merge: true });
    },

    subscribeStudios(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("studios").onSnapshot(
        snap => {
          const map = {};
          snap.forEach(doc => {
            const d = doc.data() || {};
            const name = String(d.name || doc.id);
            const lat = Number(d.latitude != null ? d.latitude : (d.lat != null ? d.lat : 0)) || 0;
            const lng = Number(d.longitude != null ? d.longitude : (d.lng != null ? d.lng : 0)) || 0;
            const street = String(d.street || "").trim();
            const houseNumber = String(d.houseNumber || "").trim();
            const zipCode = String(d.zipCode || "").trim();
            const city = String(d.city || "").trim();
            const composed = [[street, houseNumber].filter(Boolean).join(" ").trim(), [zipCode, city].filter(Boolean).join(" ").trim()].filter(Boolean).join(", ");
            map[name.toLowerCase()] = {
              docId: doc.id,
              name: name,
              street: street,
              houseNumber: houseNumber,
              zipCode: zipCode,
              city: city,
              address: composed || String(d.address || ""),
              phone: String(d.phone || ""),
              website: String(d.website || ""),
              occupancy: String(d.occupancy || d.status || ""),
              openingHours: String(d.openingHours || ""),
              lat: lat,
              lng: lng,
              latitude: lat,
              longitude: lng,
              reviewUrl: String(d.reviewUrl || ""),
              googleMapsUrl: String(d.googleMapsUrl || ""),
              bannerImageUrl: String(d.bannerImageUrl || ""),
              lastUpdate: Number(d.lastUpdate || 0)
            };
          });
          onUpdate(map, { source: "Cloud (studios)", syncedAt: Date.now() });
        },
        err => {
          if (typeof onError === "function") onError(err);
        }
      );
      return trackUnsub(unsub);
    },

    // ---- COMMUNITY: NUTZERSUCHE (exakt wie UserSearchManager.kt) ----
    async searchUsers(query, myUid) {
      if (!init()) throw new Error("Cloud nicht verbunden");
      const trimmed = (query || "").trim().replace(/^@/, "");
      const lower = trimmed.toLowerCase();
      const normalizedLower = lower.replace(/\s+/g, "");

      const docs = [];
      if (!trimmed) {
        const snap = await db.collection("users").limit(30).get();
        snap.forEach(d => docs.push(d));
      } else {
        const queries = [
          db.collection("users")
            .where("save_username", ">=", normalizedLower)
            .where("save_username", "<=", normalizedLower + "\uf8ff")
            .limit(30)
            .get(),
          db.collection("users")
            .where("view_username", ">=", trimmed)
            .where("view_username", "<=", trimmed + "\uf8ff")
            .limit(30)
            .get()
        ];
        if (trimmed !== lower) {
          queries.push(
            db.collection("users")
              .where("save_username", ">=", trimmed)
              .where("save_username", "<=", trimmed + "\uf8ff")
              .limit(30)
              .get()
          );
        }
        const snaps = await Promise.all(queries);
        snaps.forEach(s => s.forEach(d => docs.push(d)));
      }

      const seen = new Set();
      const users = [];
      docs.forEach(d => {
        const u = mapFirestoreUser(d.id, d.data());
        if (!u || seen.has(u.uid)) return;
        seen.add(u.uid);
        if (u.uid === myUid) return;
        if (u.save_username === "fitnessking") return;
        if (u.isDiscoverable === false) return;
        if (!u.save_username || !u.view_username) return;
        if (trimmed) {
          const matches =
            u.save_username.includes(normalizedLower) ||
            u.view_username.toLowerCase().includes(lower) ||
            (u.favStudio || "").toLowerCase().includes(lower);
          if (!matches) return;
        }
        users.push(u);
      });

      users.sort((a, b) => a.save_username.localeCompare(b.save_username));
      return users;
    },

    // ---- COMMUNITY: FREUNDE & ANFRAGEN (exakt wie MenuHelper.kt & FriendSearchHelper.kt) ----
    // Kundenservice: EIN Service-Profil, jeder Nutzer automatisch befreundet
    async ensureKundenserviceFriendship(uid) {
      if (!init() || !uid || uid === "kundenservice") return;
      // Mitarbeiter brauchen keinen Kundenservice: WT-Konten und Staff-Rollen auslassen
      if (String(uid).startsWith("WT-")) return;
      try {
        const me = await db.collection("users").doc(uid).get();
        const md = me.exists ? (me.data() || {}) : {};
        if (md.isWebToolAdmin || md.isStaff || md.role === "staff" || md.role === "studio_admin") return;
        const ksRef = db.collection("users").doc("kundenservice");
        const ksSnap = await ksRef.get();
        if (!ksSnap.exists) await ksRef.set({
          uid: "kundenservice",
          view_username: "Kundenservice",
          profileName: "Kundenservice",
          save_username: "kundenservice",
          firstName: "Kundenservice",
          lastName: "",
          accountStatus: "member",
          isMember: true,
          isGuest: false,
          isServiceAccount: true,
          profilePicUrl: "default",
          bio: "Dein Kundenservice. Schreib uns, wir helfen dir.",
          email: "",
          isOnline: true,
          showStatus: true,
          isDiscoverable: false,
          isAdmin: false,
          accountStatusConflict: false,
          accountStatusConflictReason: "",
          favoriteStudio: "Bergheim",
          currentStudio: "",
          studios: ["Bergheim"],
          membershipTier: "",
          ownTrainingPlans: [],
          savedTrainingPlans: [],
          subscribedTrainingPlans: [],
          friendCount: 0,
          friendRequestsReceivedCount: 0,
          friendRequestsPendingCount: 0,
          friendRequestsRejectedCount: 0,
          checkInsTotal: 0,
          checkOutsTotal: 0,
          createdAt: Date.now(),
          account_since_date: Date.now(),
          contractAcceptedAt: 0,
          favStudio: "FitnessKing"
        }, { merge: true });
        const docId = [uid, "kundenservice"].sort().join("_");
        await db.collection("friendships").doc(docId).set({
          uids: [uid, "kundenservice"],
          status: "accepted",
          fromUid: "kundenservice",
          toUid: uid,
          timestamp: Date.now(),
          isKundenservice: true
        }, { merge: true });
        const chatId = [uid, "kundenservice"].sort().join("_");
        const chatRef = db.collection("direct_chats").doc(chatId);
        const chatSnap = await chatRef.get();
        if (!chatSnap.exists) {
          const ksPic = (ksSnap.exists && ksSnap.data() && ksSnap.data().profilePicUrl) ? String(ksSnap.data().profilePicUrl) : "default";
          await chatRef.set({
            uids: [uid, "kundenservice"],
            users: [uid, "kundenservice"],
            userNames: { kundenservice: "Kundenservice" },
            userAvatars: { kundenservice: ksPic },
            lastMessageText: "Schreib uns, wir helfen dir.",
            lastMessageTimestamp: Date.now(),
            isKundenservice: true,
            createdAt: Date.now()
          });
        }
      } catch (err) {
        console.warn("ensureKundenserviceFriendship:", err);
      }
    },

    normalizeTicketStatus(raw) {
      const s = String(raw || "").trim().toLowerCase();
      if (s === "offen" || s === "open" || s === "neu" || s === "new") return "offen";
      if (s === "bearbeitung" || s === "in_bearbeitung" || s === "in_progress" || s === "progress") return "bearbeitung";
      if (s === "beantwortet" || s === "answered" || s === "replied") return "beantwortet";
      if (s === "erledigt" || s === "geschlossen" || s === "closed" || s === "abgeschlossen" || s === "done") return "erledigt";
      return "offen";
    },

    mapSupportTicketDoc(doc) {
      const d = doc.data ? (doc.data() || {}) : (doc || {});
      const id = doc.id || d.ticketId || "";
      const uid = String(d.customerUid || d.uid || "");
      const chatId = d.chatId || (uid ? [uid, "kundenservice"].sort().join("_") : "");
      return {
        ticketId: id,
        ticketNumber: String(d.ticketNumber || ("TK-" + String(id).slice(-6).toUpperCase())),
        chatId,
        uid,
        userName: String(d.customerName || d.customerUsername || uid || "Kunde"),
        userUsername: String(d.customerUsername || ""),
        userAvatar: String(d.customerAvatar || "default"),
        status: this.normalizeTicketStatus(d.status),
        assignedTo: String(d.assignedTo || ""),
        subject: String(d.subject || d.lastMessageText || ""),
        lastMessageText: String(d.lastMessageText || ""),
        lastMessageSender: String(d.lastMessageSender || ""),
        lastMessageSenderUid: String(d.lastMessageSenderUid || ""),
        lastMessageTimestamp: Number(d.lastMessageTimestamp || d.updatedAt || d.createdAt || 0),
        createdAt: Number(d.createdAt || 0),
        updatedAt: Number(d.updatedAt || d.lastMessageTimestamp || d.createdAt || 0),
        closedAt: Number(d.closedAt || 0),
        closedBy: String(d.closedBy || ""),
        messageCount: Number(d.messageCount || 0),
        unreadByAdmin: Number(d.unreadByAdmin || 0),
        unreadByCustomer: Number(d.unreadByCustomer || 0),
        channel: String(d.channel || "app_chat"),
        lastActivityAt: Number(d.lastActivityAt || 0),
        autoClosed: !!d.autoClosed,
        closedReason: String(d.closedReason || ""),
        dsgvoRetention: !!(d.dsgvoRetention || d.dsgvoHold || d.legalHold || d.dsgvoRequired),
        dsgvoRetentionAt: Number(d.dsgvoRetentionAt || 0),
        dsgvoRetentionBy: String(d.dsgvoRetentionBy || ""),
        emailCopyEnabled: !!d.emailCopyEnabled,
        customerEmail: String(d.customerEmail || ""),
        isTicket: true
      };
    },

    TICKET_AUTO_CLOSE_MS,

    getTicketActivityTimestamp(tk) {
      if (!tk) return 0;
      const explicit = Number(tk.lastActivityAt || 0);
      if (explicit > 0) return explicit;
      if (Number(tk.lastMessageTimestamp || 0) > 0 && tk.lastMessageSenderUid !== "system") {
        return Number(tk.lastMessageTimestamp);
      }
      return Number(tk.createdAt || tk.updatedAt || 0);
    },

    getTicketCountdownInfo(tk, nowMs) {
      const now = Number(nowMs || Date.now());
      const st = tk ? this.normalizeTicketStatus(tk.status) : "offen";
      const isOpenReal = !!(tk && tk.isTicket && tk.ticketId && st !== "erledigt");
      const baseTs = this.getTicketActivityTimestamp(tk);
      const expiresAt = baseTs > 0 ? baseTs + TICKET_AUTO_CLOSE_MS : 0;
      const remainingMs = !isOpenReal
        ? 0
        : (expiresAt > 0 ? Math.max(0, expiresAt - now) : TICKET_AUTO_CLOSE_MS);
      const percent = !isOpenReal
        ? 0
        : Math.max(0, Math.min(100, (remainingMs / TICKET_AUTO_CLOSE_MS) * 100));
      const isExpired = isOpenReal && expiresAt > 0 && now >= expiresAt;
      const totalSec = remainingMs <= 0 ? 0 : Math.ceil(remainingMs / 1000);
      const h = Math.floor(totalSec / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      const pad = n => String(n).padStart(2, "0");
      const remainingLabel = `${h} Std. ${pad(m)} Min. ${pad(s)} Sek.`;
      let expiresAtFull = "—";
      let expiresAtCompact = "—";
      if (expiresAt > 0) {
        const d = new Date(expiresAt);
        expiresAtFull = d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) +
          " um " + d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) + " Uhr";
        expiresAtCompact = d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }) +
          ", " + d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr";
      }
      return {
        isOpenReal,
        baseTs,
        expiresAt,
        remainingMs,
        percent,
        isExpired,
        remainingLabel,
        expiresAtFull,
        expiresAtCompact
      };
    },

    async autoCloseExpiredSupportTicket(tk) {
      if (!init() || !tk || !tk.ticketId || !tk.isTicket || autoClosingTicketIds.has(tk.ticketId)) return false;
      autoClosingTicketIds.add(tk.ticketId);
      try {
        const closedResult = await db.runTransaction(async tx => {
          const ticketRef = db.collection("support_tickets").doc(String(tk.ticketId));
          const snap = await tx.get(ticketRef);
          if (!snap.exists) return null;
          const fresh = this.mapSupportTicketDoc(snap);
          const nowMs = Date.now();
          const info = this.getTicketCountdownInfo(fresh, nowMs);
          if (fresh.status === "erledigt" || !info.isExpired) return null;
          const refTs = this.getTicketActivityTimestamp(fresh);
          const sysMsgId = "sys_autoclose_" + refTs;
          tx.set(ticketRef, {
            status: "erledigt",
            closedAt: nowMs,
            closedBy: TICKET_AUTO_CLOSE_ACTOR,
            closedReason: TICKET_AUTO_CLOSE_REASON,
            autoClosed: true,
            updatedAt: nowMs,
            lastMessageText: "🔒 Automatisch geschlossen (48 Std. Inaktivität)",
            lastMessageSender: "Ticket-System",
            lastMessageSenderUid: "system",
            lastMessageTimestamp: nowMs,
            unreadByAdmin: 0,
            unreadByCustomer: 0
          }, { merge: true });
          tx.set(ticketRef.collection("messages").doc(sysMsgId), {
            sender: "Ticket-System",
            senderUid: "system",
            isSystemMessage: true,
            text: `🔒 Ticket #${fresh.ticketNumber} wurde automatisch nach 48 Stunden ohne neue Nachricht geschlossen.`,
            timestamp: nowMs,
            status: 1,
            ticketId: String(fresh.ticketId),
            ticketNumber: String(fresh.ticketNumber || "")
          });
          return { fresh, nowMs };
        });
        if (!closedResult) return false;
        const { fresh, nowMs } = closedResult;
        const resolvedChatId = fresh.chatId && !String(fresh.chatId).startsWith("service_")
          ? String(fresh.chatId)
          : (fresh.uid ? [String(fresh.uid), "kundenservice"].sort().join("_") : "");
        if (resolvedChatId) {
          const chatRef = db.collection("direct_chats").doc(resolvedChatId);
          const chatSnap = await chatRef.get().catch(() => null);
          if (chatSnap && chatSnap.exists && (chatSnap.data() || {}).activeTicketId === fresh.ticketId) {
            await chatRef.set({
              activeTicketId: "",
              activeTicketStatus: "erledigt",
              lastMessageText: `Ticket #${fresh.ticketNumber} automatisch geschlossen`,
              lastMessageTimestamp: nowMs
            }, { merge: true }).catch(() => {});
          }
        }
        return true;
      } catch (err) {
        console.warn("autoCloseExpiredSupportTicket:", err);
        return false;
      } finally {
        autoClosingTicketIds.delete(tk.ticketId);
      }
    },

    async setKundenserviceOnline(online) {
      if (!init()) return;
      try {
        await db.collection("users").doc("kundenservice").set({
          uid: "kundenservice",
          view_username: "Kundenservice",
          save_username: "kundenservice",
          isServiceAccount: true,
          isOnline: !!online,
          showStatus: true,
          lastActive: Date.now()
        }, { merge: true });
      } catch (_) {}
    },

    subscribeKundenserviceTickets(onUpdate) {
      if (!init()) return () => {};
      let ticketRows = [];
      let legacyRows = [];
      const emit = () => {
        const uidsWithTickets = new Set(ticketRows.map(t => t.uid).filter(Boolean));
        const merged = ticketRows.concat(legacyRows.filter(l => l.uid && !uidsWithTickets.has(l.uid)));
        merged.sort((a, b) => Math.max(b.lastMessageTimestamp || 0, b.updatedAt || 0) - Math.max(a.lastMessageTimestamp || 0, a.updatedAt || 0));
        if (typeof onUpdate === "function") onUpdate(merged);
      };

      // Einmalig Legacy-Chats (vor Ticket-System) laden, falls ein Kunde noch kein Ticket hat
      db.collection("direct_chats").where("uids", "array-contains", "kundenservice").get()
        .then(snap => {
          const out = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            const uid = (Array.isArray(d.uids) ? d.uids : []).find(u => u !== "kundenservice") || "";
            if (!uid) return;
            const lastText = String(d.lastMessageText || "");
            if (!lastText || lastText === "Schreib uns, wir helfen dir.") return;
            out.push({
              ticketId: "",
              ticketNumber: "Legacy-Chat",
              chatId: doc.id,
              uid,
              userName: (d.userNames && d.userNames[uid]) || uid,
              userAvatar: (d.userAvatars && d.userAvatars[uid]) || "default",
              status: "offen",
              assignedTo: "",
              subject: lastText,
              lastMessageText: lastText,
              lastMessageTimestamp: Number(d.lastMessageTimestamp || 0),
              createdAt: Number(d.createdAt || d.lastMessageTimestamp || 0),
              updatedAt: Number(d.lastMessageTimestamp || 0),
              unreadByAdmin: Number(d["unreadCount_kundenservice"] || 0),
              isTicket: false
            });
          });
          legacyRows = out;
          emit();
        })
        .catch(() => {});

      const unsub = db.collection("support_tickets").onSnapshot(
        snap => {
          const rows = [];
          snap.forEach(doc => rows.push(this.mapSupportTicketDoc(doc)));
          ticketRows = rows;
          emit();
        },
        err => console.warn("subscribeKundenserviceTickets:", err)
      );
      return () => { try { unsub(); } catch (_) {} };
    },

    subscribeSupportTicketMessages(ticketId, onUpdate) {
      if (!init() || !ticketId) return () => {};
      return db.collection("support_tickets").doc(String(ticketId)).collection("messages")
        .orderBy("timestamp", "asc")
        .onSnapshot(snap => {
          const msgs = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            const isSystem = !!d.isSystemMessage || d.senderUid === "system";
            const mine = !isSystem && (d.senderUid === "kundenservice" || d.sender === "Kundenservice");
            msgs.push({
              id: doc.id,
              sourceCol: "ticket",
              ticketId: String(ticketId),
              isSystemMessage: isSystem,
              from: isSystem ? "system" : (mine ? "me" : "other"),
              sender: d.sender || "",
              staffName: d.staffName || "",
              staffLastName: d.staffLastName || extractStaffLastName("", d.staffName),
              text: d.text || d.message || d.content || "",
              mediaUrls: Array.isArray(d.mediaUrls) ? d.mediaUrls.filter(Boolean) : [],
              audioUrl: d.audioUrl || "",
              audioDurationMs: Number(d.audioDurationMs || 0),
              reactions: d.reactions && typeof d.reactions === "object" ? d.reactions : {},
              mediaOverlayJson: d.mediaOverlayJson || "",
              mediaMime: d.mediaMime || "",
              isHd: !!d.isHd,
              replyToId: d.replyToId || "",
              replyToSender: d.replyToSender || "",
              replyToText: d.replyToText || "",
              isStarred: !!d.isStarred,
              starredBy: Array.isArray(d.starredBy) ? d.starredBy : [],
              status: typeof d.status === "number" ? d.status : 1,
              time: formatTimeShort(d.timestamp),
              timestamp: Number(d.timestamp || 0)
            });
          });
          if (typeof onUpdate === "function") onUpdate(msgs);
        }, err => console.warn("subscribeSupportTicketMessages:", err));
    },

    async fetchTicketMessagesSnapshot(tk) {
      if (!init() || !tk) return [];
      const mapDoc = (doc, sourceCol, ticketId) => {
        const d = doc.data ? (doc.data() || {}) : {};
        const isSystem = !!d.isSystemMessage || d.senderUid === "system";
        const mine = !isSystem && (d.senderUid === "kundenservice" || d.sender === "Kundenservice");
        return {
          id: doc.id,
          sourceCol,
          ticketId: ticketId ? String(ticketId) : "",
          isSystemMessage: isSystem,
          from: isSystem ? "system" : (mine ? "me" : "other"),
          sender: d.sender || "",
          staffName: d.staffName || "",
          staffLastName: d.staffLastName || extractStaffLastName("", d.staffName),
          text: d.text || d.message || d.content || "",
          mediaUrls: Array.isArray(d.mediaUrls) ? d.mediaUrls.filter(Boolean) : [],
          audioUrl: d.audioUrl || "",
          audioDurationMs: Number(d.audioDurationMs || 0),
          mediaMime: d.mediaMime || "",
          replyToText: d.replyToText || "",
          time: formatTimeShort(d.timestamp),
          timestamp: Number(d.timestamp || 0)
        };
      };
      const readCol = async (colRef, sourceCol, ticketId) => {
        try {
          const snap = await colRef.orderBy("timestamp", "asc").get();
          return snap.docs.map(d => mapDoc(d, sourceCol, ticketId));
        } catch (_) {
          try {
            const snap = await colRef.get();
            return snap.docs.map(d => mapDoc(d, sourceCol, ticketId));
          } catch (__) {
            return [];
          }
        }
      };
      try {
        if (tk.ticketId) {
          const list = await readCol(
            db.collection("support_tickets").doc(String(tk.ticketId)).collection("messages"),
            "ticket",
            tk.ticketId
          );
          return list.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
        }
        const resolvedChatId = tk.chatId && !String(tk.chatId).startsWith("service_")
          ? String(tk.chatId)
          : (tk.uid ? [String(tk.uid), "kundenservice"].sort().join("_") : "");
        const parts = [];
        if (resolvedChatId) {
          parts.push(readCol(db.collection("direct_chats").doc(resolvedChatId).collection("messages"), "direct", ""));
        }
        if (tk.uid) {
          parts.push(readCol(db.collection("service_requests").doc(String(tk.uid)).collection("messages"), "service", ""));
        }
        const lists = await Promise.all(parts);
        return lists.flat().sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
      } catch (_) {
        return [];
      }
    },

    async markSupportTicketRead(ticketId, chatId) {
      if (!init()) return;
      try {
        if (ticketId) {
          await db.collection("support_tickets").doc(String(ticketId)).set({ unreadByAdmin: 0 }, { merge: true });
        }
        if (chatId && !String(chatId).startsWith("service_")) {
          await db.collection("direct_chats").doc(String(chatId)).set({
            ["readBy_kundenservice"]: true,
            ["unreadCount_kundenservice"]: 0
          }, { merge: true });
        }
      } catch (err) {
        console.warn("markSupportTicketRead:", err);
      }
    },

    async updateSupportTicketStatus(ticketId, newStatus, extra) {
      if (!init() || !ticketId) throw new Error("Ticket-ID fehlt");
      const opts = extra && typeof extra === "object" ? extra : {};
      const norm = this.normalizeTicketStatus(newStatus);
      const nowMs = Date.now();
      const actor = String(opts.actorName || "Kundenservice");
      const ticketNumber = String(opts.ticketNumber || "");
      const chatId = String(opts.chatId || "");
      const prevSnap = await db.collection("support_tickets").doc(String(ticketId)).get().catch(() => null);
      const prevData = (prevSnap && prevSnap.exists) ? (prevSnap.data() || {}) : {};
      const prevNorm = prevSnap && prevSnap.exists ? this.normalizeTicketStatus(prevData.status) : "";
      const targetCustomerUid = String(opts.customerUid || prevData.customerUid || prevData.uid || "").trim();

      const updates = {
        status: norm,
        updatedAt: nowMs
      };
      if (opts.assignedTo !== undefined) {
        updates.assignedTo = String(opts.assignedTo || "");
        updates.assignedLastName = extractStaffLastName(opts.assignedLastName, opts.assignedTo);
      }
      if (norm === "erledigt") {
        updates.closedAt = nowMs;
        updates.closedBy = actor;
        updates.closedReason = String(opts.closedReason || "manual_staff");
        updates.autoClosed = !!opts.autoClosed;
        updates.unreadByAdmin = 0;
        updates.unreadByCustomer = 0;
        updates.lastMessageText = "🔒 Ticket geschlossen";
        updates.lastMessageSender = "Ticket-System";
        updates.lastMessageSenderUid = "system";
        updates.lastMessageTimestamp = nowMs;
      } else {
        if (prevSnap && prevSnap.exists && prevNorm === "erledigt") {
          updates.lastActivityAt = nowMs;
          updates.autoClosed = false;
          updates.closedReason = "";
        }
        updates.closedAt = 0;
        updates.closedBy = "";
      }

      await db.collection("support_tickets").doc(String(ticketId)).set(updates, { merge: true });

      if (opts.addSystemMessage) {
        const label = norm === "erledigt"
          ? `🔒 Ticket ${ticketNumber ? "#" + ticketNumber + " " : ""}wurde von ${actor} geschlossen.`
          : norm === "bearbeitung"
            ? `🛠️ Ticket ${ticketNumber ? "#" + ticketNumber + " " : ""}wird jetzt von ${actor} bearbeitet.`
            : norm === "beantwortet"
              ? `✅ Ticket ${ticketNumber ? "#" + ticketNumber + " " : ""}wurde von ${actor} auf „Beantwortet“ gesetzt.`
              : `🔓 Ticket ${ticketNumber ? "#" + ticketNumber + " " : ""}wurde von ${actor} auf „Offen“ gesetzt.`;
        await db.collection("support_tickets").doc(String(ticketId)).collection("messages").add({
          sender: "Ticket-System",
          senderUid: "system",
          isSystemMessage: true,
          text: label,
          timestamp: nowMs,
          status: 1,
          ticketId: String(ticketId),
          ticketNumber
        });
      }

      if (chatId && !chatId.startsWith("service_")) {
        const chatSummary = {
          activeTicketStatus: norm,
          lastMessageTimestamp: nowMs
        };
        if (norm === "erledigt") {
          chatSummary.activeTicketId = "";
          chatSummary.lastMessageText = `Ticket ${ticketNumber ? "#" + ticketNumber + " " : ""}geschlossen`;
        } else {
          chatSummary.activeTicketId = String(ticketId);
          if (ticketNumber) chatSummary.activeTicketNumber = ticketNumber;
        }
        await db.collection("direct_chats").doc(chatId).set(chatSummary, { merge: true }).catch(() => {});
      }

      if (targetCustomerUid && prevNorm !== norm && (norm === "erledigt" || norm === "beantwortet")) {
        const tkRefLabel = ticketNumber ? ("#" + ticketNumber) : "Support";
        this.sendUserNotification(targetCustomerUid, {
          type: "message_kundenservice",
          senderUid: "kundenservice",
          senderName: actor || "Kundenservice",
          title: norm === "erledigt" ? `Ticket ${tkRefLabel} geschlossen` : `Ticket ${tkRefLabel} beantwortet`,
          message: norm === "erledigt"
            ? `Dein Ticket ${tkRefLabel} wurde von ${actor} als erledigt geschlossen.`
            : `Dein Ticket ${tkRefLabel} wurde von ${actor} auf „Beantwortet“ gesetzt.`,
          source: "webtool",
          extraData: { ticketId: String(ticketId), ticketNumber, chatId }
        }).catch(() => {});
      }
    },

    async getKundenserviceTickets() {
      if (!init()) return [];
      try {
        const out = [];
        const uidsWithTickets = new Set();
        try {
          const tkSnap = await db.collection("support_tickets").get();
          tkSnap.forEach(doc => {
            const mapped = this.mapSupportTicketDoc(doc);
            out.push(mapped);
            if (mapped.uid) uidsWithTickets.add(mapped.uid);
          });
        } catch (err) { console.warn("support_tickets:", err); }

        const snap = await db.collection("direct_chats").where("uids", "array-contains", "kundenservice").get();
        snap.forEach(doc => {
          const d = doc.data() || {};
          const uid = (Array.isArray(d.uids) ? d.uids : []).find(u => u !== "kundenservice") || "";
          if (!uid || uidsWithTickets.has(uid)) return;
          const lastText = String(d.lastMessageText || "");
          if (!lastText || lastText === "Schreib uns, wir helfen dir.") return;
          out.push({
            ticketId: "",
            ticketNumber: "Legacy-Chat",
            chatId: doc.id,
            uid,
            userName: (d.userNames && d.userNames[uid]) || uid,
            userAvatar: (d.userAvatars && d.userAvatars[uid]) || "default",
            status: "offen",
            subject: lastText,
            lastMessageText: lastText,
            lastMessageTimestamp: Number(d.lastMessageTimestamp || 0),
            unreadByAdmin: Number(d["unreadCount_kundenservice"] || 0),
            isTicket: false
          });
        });
        return out.sort((a, b) => (b.lastMessageTimestamp || b.updatedAt || 0) - (a.lastMessageTimestamp || a.updatedAt || 0));
      } catch (err) {
        console.warn("getKundenserviceTickets:", err);
        return [];
      }
    },

    subscribeServiceMessages(customerUid, onUpdate) {
      if (!init() || !customerUid) return () => {};
      return db.collection("service_requests").doc(customerUid).collection("messages")
        .orderBy("timestamp", "asc")
        .onSnapshot(snap => {
          const msgs = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            const mine = d.senderUid === "kundenservice" || d.sender === "Kundenservice";
            msgs.push({
              id: doc.id,
              sourceCol: "service",
              from: mine ? "me" : "other",
              sender: d.sender || "",
              staffName: d.staffName || "",
              staffLastName: d.staffLastName || extractStaffLastName("", d.staffName),
              text: d.text || d.message || d.content || "",
              mediaUrls: Array.isArray(d.mediaUrls) ? d.mediaUrls : [],
              audioUrl: d.audioUrl || "",
              reactions: d.reactions && typeof d.reactions === "object" ? d.reactions : {},
              mediaOverlayJson: d.mediaOverlayJson || "",
              mediaMime: d.mediaMime || "",
              isHd: !!d.isHd,
              replyToId: d.replyToId || "",
              replyToSender: d.replyToSender || "",
              replyToText: d.replyToText || "",
              isStarred: !!d.isStarred,
              starredBy: Array.isArray(d.starredBy) ? d.starredBy : [],
              status: typeof d.status === "number" ? d.status : 1,
              time: formatTimeShort(d.timestamp),
              timestamp: d.timestamp || 0
            });
          });
          onUpdate(msgs);
        }, err => console.warn("service messages:", err));
    },

    async sendKundenserviceMedia(chatId, customerUid, staffName, url, caption, extra) {
      if (!init() || !url) return;
      const nowMs = Date.now();
      const opts = extra && typeof extra === "object" ? extra : {};
      const isAudio = !!(opts.isAudio || (opts.mediaMime && opts.mediaMime.startsWith("audio/")));
      const previewText = caption || (isAudio ? "🎤 Sprachnachricht" : (opts.mediaMime === "application/pdf" ? "📄 PDF-Anhang" : "📎 Medien"));
      const FV = global.firebase.firestore.FieldValue;
      const staffLastName = extractStaffLastName(opts.staffLastName, staffName);
      const msg = {
        sender: "Kundenservice", senderUid: "kundenservice",
        staffName: staffName || "Kundenservice",
        staffLastName,
        text: caption || "",
        timestamp: nowMs, status: 1,
        mediaUrls: isAudio ? [] : [url],
        audioUrl: isAudio ? url : "",
        isHd: !!opts.isHd,
        mediaMime: opts.mediaMime || "",
        mediaOverlayJson: opts.mediaOverlayJson || "",
        replyToId: opts.replyToId || "",
        replyToSender: opts.replyToSender || "",
        replyToText: opts.replyToText || "",
        reactions: {}
      };
      if (opts.ticketId) {
        msg.ticketId = String(opts.ticketId);
        if (opts.ticketNumber) msg.ticketNumber = String(opts.ticketNumber);
        await db.collection("support_tickets").doc(String(opts.ticketId)).collection("messages").add(msg);
        await db.collection("support_tickets").doc(String(opts.ticketId)).set({
          lastMessageText: previewText,
          lastMessageSender: staffName || "Kundenservice",
          lastMessageSenderUid: "kundenservice",
          lastMessageTimestamp: nowMs,
          updatedAt: nowMs,
          lastActivityAt: nowMs,
          messageCount: FV.increment(1),
          unreadByAdmin: 0,
          unreadByCustomer: FV.increment(1)
        }, { merge: true }).catch(() => {});
        const resolvedChatId = chatId && !String(chatId).startsWith("service_")
          ? String(chatId)
          : [String(customerUid), "kundenservice"].sort().join("_");
        await db.collection("direct_chats").doc(resolvedChatId).set({
          lastUpdate: FV.serverTimestamp(),
          lastMessageText: previewText,
          lastMessageSender: "Kundenservice",
          lastMessageSenderUid: "kundenservice",
          lastMessageTimestamp: nowMs,
          isKundenservice: true,
          activeTicketId: String(opts.ticketId),
          ["readBy_kundenservice"]: true,
          ["unreadCount_kundenservice"]: 0,
          ["readBy_" + customerUid]: false,
          ["unreadCount_" + customerUid]: FV.increment(1)
        }, { merge: true }).catch(() => {});
        if (customerUid && customerUid !== "kundenservice") {
          const senderLabel = staffLastName ? ("Kundenservice (" + staffLastName + ")") : "Kundenservice";
          this.sendUserNotification(customerUid, {
            type: "message_kundenservice",
            senderUid: "kundenservice",
            senderName: senderLabel,
            title: "Antwort vom Kundenservice",
            message: senderLabel + ": " + previewText.slice(0, 100),
            source: "webtool",
            extraData: { chatId: resolvedChatId, ticketId: String(opts.ticketId || ""), ticketNumber: String(opts.ticketNumber || "") }
          }).catch(() => {});
        }
        let emailCopy = { enabled: false, queued: false, sent: false };
        try {
          emailCopy = await this.enqueueAndSendChatEmailCopy({
            customerUid,
            chatId: resolvedChatId,
            ticketId: String(opts.ticketId || ""),
            ticketNumber: String(opts.ticketNumber || ""),
            staffName: staffName || "Kundenservice",
            staffLastName,
            text: caption || "",
            previewText,
            mediaUrls: isAudio ? [] : [url],
            audioUrl: isAudio ? url : "",
            mediaMime: opts.mediaMime || "",
            timestamp: nowMs
          });
        } catch (_) {}
        return { emailCopy };
      }
      if (String(chatId).startsWith("service_")) {
        await db.collection("service_requests").doc(customerUid).collection("messages").add(msg);
      } else {
        await db.collection("direct_chats").doc(chatId).collection("messages").add(msg);
        await db.collection("direct_chats").doc(chatId).set({
          lastUpdate: FV.serverTimestamp(),
          lastMessageText: previewText,
          lastMessageSender: "Kundenservice",
          lastMessageSenderUid: "kundenservice",
          lastMessageTimestamp: nowMs
        }, { merge: true }).catch(() => {});
      }
      if (customerUid && customerUid !== "kundenservice") {
        const senderLabel = staffLastName ? ("Kundenservice (" + staffLastName + ")") : "Kundenservice";
        this.sendUserNotification(customerUid, {
          type: "message_kundenservice",
          senderUid: "kundenservice",
          senderName: senderLabel,
          title: "Antwort vom Kundenservice",
          message: senderLabel + ": " + previewText.slice(0, 100),
          source: "webtool",
          extraData: { chatId: String(chatId || "") }
        }).catch(() => {});
      }
      let emailCopy = { enabled: false, queued: false, sent: false };
      try {
        emailCopy = await this.enqueueAndSendChatEmailCopy({
          customerUid,
          chatId: String(chatId || ""),
          ticketId: "",
          ticketNumber: "",
          staffName: staffName || "Kundenservice",
          staffLastName,
          text: caption || "",
          previewText,
          mediaUrls: isAudio ? [] : [url],
          audioUrl: isAudio ? url : "",
          mediaMime: opts.mediaMime || "",
          timestamp: nowMs
        });
      } catch (_) {}
      return { emailCopy };
    },

    resolveChatMessageRef(params) {
      if (params.sourceCol === "ticket" && params.ticketId) {
        return db.collection("support_tickets").doc(String(params.ticketId)).collection("messages").doc(String(params.messageId));
      }
      return params.sourceCol === "service"
        ? db.collection("service_requests").doc(String(params.customerUid)).collection("messages").doc(String(params.messageId))
        : db.collection("direct_chats").doc(
            String(params.chatId || "").startsWith("service_")
              ? [String(params.customerUid), "kundenservice"].sort().join("_")
              : String(params.chatId)
          ).collection("messages").doc(String(params.messageId));
    },

    async toggleChatMessageReaction(params) {
      if (!init() || !params || !params.messageId || !params.emoji) return;
      const actor = String(params.actorUid || "kundenservice");
      const FV = global.firebase.firestore.FieldValue;
      const ref = this.resolveChatMessageRef(params);
      const snap = await ref.get();
      const cur = snap.exists && snap.data() && snap.data().reactions ? snap.data().reactions[actor] : null;
      await ref.update({
        ["reactions." + actor]: cur === params.emoji ? FV.delete() : params.emoji
      });
    },

    async toggleChatMessageStar(params) {
      if (!init() || !params || !params.messageId) return;
      const actor = String(params.actorUid || "kundenservice");
      const FV = global.firebase.firestore.FieldValue;
      const ref = this.resolveChatMessageRef(params);
      const snap = await ref.get();
      const data = snap.exists ? (snap.data() || {}) : {};
      const starred = !!data.isStarred || (Array.isArray(data.starredBy) && data.starredBy.includes(actor));
      await ref.update({
        isStarred: !starred,
        starredBy: starred ? FV.arrayRemove(actor) : FV.arrayUnion(actor)
      });
    },

    async deleteChatMessage(params) {
      if (!init() || !params || !params.messageId) return;
      await this.resolveChatMessageRef(params).delete();
    },

    async sendKundenserviceReply(chatId, customerUid, staffName, text, extra) {
      if (!init() || !text) throw new Error("Cloud nicht verbunden");
      const nowMs = Date.now();
      const opts = extra && typeof extra === "object" ? extra : {};
      const FV = global.firebase.firestore.FieldValue;
      const staffLastName = extractStaffLastName(opts.staffLastName, staffName);
      const msg = {
        sender: "Kundenservice",
        senderUid: "kundenservice",
        staffName: staffName || "Kundenservice",
        staffLastName,
        text,
        timestamp: nowMs,
        status: 1,
        mediaUrls: [],
        replyToId: opts.replyToId || "",
        replyToSender: opts.replyToSender || "",
        replyToText: opts.replyToText || ""
      };
      if (opts.ticketId) {
        msg.ticketId = String(opts.ticketId);
        if (opts.ticketNumber) msg.ticketNumber = String(opts.ticketNumber);
        await db.collection("support_tickets").doc(String(opts.ticketId)).collection("messages").add(msg);
        await db.collection("support_tickets").doc(String(opts.ticketId)).set({
          lastMessageText: text,
          lastMessageSender: staffName || "Kundenservice",
          lastMessageSenderUid: "kundenservice",
          lastMessageTimestamp: nowMs,
          updatedAt: nowMs,
          lastActivityAt: nowMs,
          messageCount: FV.increment(1),
          unreadByAdmin: 0,
          unreadByCustomer: FV.increment(1)
        }, { merge: true }).catch(() => {});
        const resolvedChatId = chatId && !String(chatId).startsWith("service_")
          ? String(chatId)
          : [String(customerUid), "kundenservice"].sort().join("_");
        await db.collection("direct_chats").doc(resolvedChatId).set({
          lastUpdate: FV.serverTimestamp(),
          lastMessageText: text,
          lastMessageSender: "Kundenservice",
          lastMessageSenderUid: "kundenservice",
          lastMessageTimestamp: nowMs,
          isKundenservice: true,
          activeTicketId: String(opts.ticketId),
          ["readBy_kundenservice"]: true,
          ["unreadCount_kundenservice"]: 0,
          ["readBy_" + customerUid]: false,
          ["unreadCount_" + customerUid]: FV.increment(1)
        }, { merge: true }).catch(() => {});
        if (customerUid && customerUid !== "kundenservice") {
          const senderLabel = staffLastName ? ("Kundenservice (" + staffLastName + ")") : "Kundenservice";
          this.sendUserNotification(customerUid, {
            type: "message_kundenservice",
            senderUid: "kundenservice",
            senderName: senderLabel,
            title: "Antwort vom Kundenservice",
            message: senderLabel + ": " + String(text).trim().slice(0, 100),
            source: "webtool",
            extraData: { chatId: resolvedChatId, ticketId: String(opts.ticketId || ""), ticketNumber: String(opts.ticketNumber || "") }
          }).catch(() => {});
        }
        let emailCopy = { enabled: false, queued: false, sent: false };
        try {
          emailCopy = await this.enqueueAndSendChatEmailCopy({
            customerUid,
            chatId: resolvedChatId,
            ticketId: String(opts.ticketId || ""),
            ticketNumber: String(opts.ticketNumber || ""),
            staffName: staffName || "Kundenservice",
            staffLastName,
            text: String(text || ""),
            previewText: String(text || "").trim().slice(0, 120),
            timestamp: nowMs
          });
        } catch (_) {}
        return { emailCopy };
      }
      if (!chatId) throw new Error("Chat-ID fehlt");
      if (String(chatId).startsWith("service_")) {
        await db.collection("service_requests").doc(customerUid).collection("messages").add(msg);
      } else {
        await db.collection("direct_chats").doc(chatId).collection("messages").add(msg);
        await db.collection("direct_chats").doc(chatId).set({
          lastMessageText: text,
          lastMessageSender: "Kundenservice",
          lastMessageSenderUid: "kundenservice",
          lastMessageTimestamp: nowMs,
          isKundenservice: true,
          ["readBy_kundenservice"]: true,
          ["unreadCount_kundenservice"]: 0,
          ["readBy_" + customerUid]: false,
          ["unreadCount_" + customerUid]: FV.increment(1)
        }, { merge: true });
      }
      if (customerUid && customerUid !== "kundenservice") {
        const senderLabel = staffLastName ? ("Kundenservice (" + staffLastName + ")") : "Kundenservice";
        this.sendUserNotification(customerUid, {
          type: "message_kundenservice",
          senderUid: "kundenservice",
          senderName: senderLabel,
          title: "Antwort vom Kundenservice",
          message: senderLabel + ": " + String(text).trim().slice(0, 100),
          source: "webtool",
          extraData: { chatId: String(chatId || "") }
        }).catch(() => {});
      }
      let emailCopy = { enabled: false, queued: false, sent: false };
      try {
        emailCopy = await this.enqueueAndSendChatEmailCopy({
          customerUid,
          chatId: String(chatId || ""),
          ticketId: "",
          ticketNumber: "",
          staffName: staffName || "Kundenservice",
          staffLastName,
          text: String(text || ""),
          previewText: String(text || "").trim().slice(0, 120),
          timestamp: nowMs
        });
      } catch (_) {}
      return { emailCopy };
    },

    // Admin: Freunde eines Kunden aus friendships (nur Metadaten)
    async getFriendshipsAdmin(uid) {
      if (!init() || !uid) return [];
      await this.ensureKundenserviceFriendship(uid);
      try {
        const snap = await db.collection("friendships")
          .where("uids", "array-contains", uid).get();
        const out = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          if ((d.status || "") !== "accepted") return;
          const other = (Array.isArray(d.uids) ? d.uids : []).find(id => id !== uid);
          if (other) out.push({ uid: other, since: Number(d.timestamp || d.acceptedAt || d.createdAt || 0) });
        });
        return out;
      } catch (err) {
        console.warn("getFriendshipsAdmin:", err);
        return [];
      }
    },

    subscribeFriendships(myUid, callbacks) {
      if (!init() || !myUid) return () => {};
      this.ensureKundenserviceFriendship(myUid);
      let runSeq = 0;

      const unsub = db.collection("friendships")
        .where("uids", "array-contains", myUid)
        .onSnapshot(
          async snap => {
            const seq = ++runSeq;
            const acceptedUids = [];
            const incomingReqs = [];
            const statusMap = {};

            snap.forEach(doc => {
              const d = doc.data();
              const uids = Array.isArray(d.uids) ? d.uids : [];
              const otherUid = uids.find(id => id !== myUid);
              if (!otherUid) return;
              const st = d.status || "none";
              if (st === "accepted") {
                acceptedUids.push(otherUid);
                statusMap[otherUid] = "accepted";
              } else if (st === "pending") {
                if (d.fromUid === myUid) {
                  statusMap[otherUid] = "pending_sent";
                } else {
                  statusMap[otherUid] = "pending_received";
                  incomingReqs.push({
                    docId: doc.id,
                    fromUid: d.fromUid || otherUid,
                    toUid: d.toUid || myUid,
                    fromUser: d.fromUser || "",
                    timestamp: d.timestamp || 0
                  });
                }
              }
            });

            const allUids = acceptedUids.concat(incomingReqs.map(r => r.fromUid));
            const profiles = await fetchUsersByUids(allUids);
            if (seq !== runSeq) return; // neuere Snapshot-Version liegt bereits vor

            const friends = acceptedUids
              .map(id => profiles[id])
              .filter(Boolean)
              .sort((a, b) => (a.uid === "kundenservice" ? -1 : b.uid === "kundenservice" ? 1 : a.view_username.localeCompare(b.view_username)));

            const requests = incomingReqs.map(r => ({
              docId: r.docId,
              fromUid: r.fromUid,
              toUid: r.toUid,
              fromUser: r.fromUser,
              profile: profiles[r.fromUid] || {
                uid: r.fromUid,
                view_username: r.fromUser || "Nutzer",
                save_username: r.fromUser || r.fromUid,
                favStudio: "FitnessKing",
                profilePicUrl: "default"
              }
            }));

            if (callbacks.onUpdate) {
              callbacks.onUpdate({ friends, requests, statusMap });
            }
          },
          err => console.warn("friendships listener:", err)
        );
      return trackUnsub(unsub);
    },

    // ---- ZIELGERICHTETE CLOUD-MITTEILUNGEN (users/{recipientDocId}/notifications) ----
    async _resolveExactUserTarget(recipientOrUid) {
      if (!init() || !recipientOrUid) return null;
      const isObj = typeof recipientOrUid === "object" && recipientOrUid !== null;
      const docIdCand = isObj ? String(recipientOrUid.docId || "").trim() : "";
      const uidCand = isObj ? String(recipientOrUid.uid || "").trim() : String(recipientOrUid).trim();
      const saveUserCand = isObj ? String(recipientOrUid.save_username || "").trim().toLowerCase() : "";
      const checkId = docIdCand || uidCand;
      if (!checkId || checkId.startsWith("T-Uid") || uidCand.startsWith("T-Uid")) return null;

      let snap = null;
      try {
        if (docIdCand) {
          const d = await db.collection("users").doc(docIdCand).get();
          if (d.exists) snap = d;
        }
        if (!snap && uidCand && uidCand !== docIdCand) {
          const d = await db.collection("users").doc(uidCand).get();
          if (d.exists) snap = d;
        }
        if (!snap && uidCand) {
          const q = await db.collection("users").where("uid", "==", uidCand).limit(1).get();
          if (!q.empty) snap = q.docs[0];
        }
        if (!snap && saveUserCand) {
          const q = await db.collection("users").where("save_username", "==", saveUserCand).limit(1).get();
          if (!q.empty) snap = q.docs[0];
        }
      } catch (_) {
        snap = null;
      }
      if (!snap || !snap.exists) return null;
      const d = snap.data() || {};
      const resolvedUid = String(d.uid || snap.id).trim();
      if (!resolvedUid || resolvedUid.startsWith("T-Uid") || d.isGuest === true || d.accountStatus === "guest") {
        return null;
      }
      return {
        docId: snap.id,
        ref: snap.ref,
        uid: resolvedUid,
        username: String(d.save_username || d.view_username || resolvedUid).trim(),
        displayName: String(d.view_username || d.save_username || resolvedUid).trim()
      };
    },

    async sendUserNotification(recipientOrUid, payload) {
      if (!init()) return { ok: false, reason: "offline" };
      const p = payload && typeof payload === "object" ? payload : {};
      const target = await this._resolveExactUserTarget(recipientOrUid);
      if (!target || !target.uid) {
        return { ok: false, reason: "invalid_recipient" };
      }
      const title = String(p.title || "Mitteilung").trim();
      const message = String(p.message || p.body || p.text || "").trim();
      if (!title && !message) {
        return { ok: false, reason: "empty_content" };
      }
      const nowMs = Number(p.timestamp || Date.now());
      const docData = {
        recipientUid: target.uid,
        recipientDocId: target.docId,
        recipientUsername: target.username,
        senderUid: String(p.senderUid || "").trim(),
        senderName: String(p.senderName || "FitnessKind").trim() || "FitnessKind",
        title: title || "Mitteilung",
        message,
        type: String(p.type || "INFO").trim() || "INFO",
        timestamp: nowMs,
        isRead: false,
        isProtected: !!p.isProtected,
        source: String(p.source || "webapp").trim() || "webapp",
        extraData: p.extraData && typeof p.extraData === "object" ? p.extraData : {}
      };
      const addedRef = await target.ref.collection("notifications").add(docData);
      return { ok: true, id: addedRef.id, recipientUid: target.uid, recipientUsername: target.username };
    },

    subscribeUserNotifications(user, onUpdate) {
      if (!init() || !user || !user.uid || user.isGuest || String(user.uid).startsWith("T-Uid")) {
        return () => {};
      }
      const expectedUid = String(user.uid).trim();
      let cancelled = false;
      let innerUnsub = null;

      this._resolveExactUserTarget(user).then(target => {
        if (cancelled || !target || !target.ref) return;
        const mapSnap = snap => {
          const nowMs = Date.now();
          const expireThreshold = nowMs - 24 * 60 * 60 * 1000;
          const items = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            const docRecUid = String(d.recipientUid || "").trim();
            // Harter Empfänger-Filter: nur Mitteilungen exakt für den eingeloggten User
            if (!docRecUid || docRecUid !== expectedUid) return;
            const ts = Number(d.timestamp || 0);
            const isProt = !!d.isProtected;
            if (!isProt && ts > 0 && ts < expireThreshold) {
              doc.ref.delete().catch(() => {});
              return;
            }
            const msg = String(d.message || d.body || d.text || "");
            items.push({
              id: doc.id,
              recipientUid: docRecUid,
              recipientUsername: String(d.recipientUsername || target.username || ""),
              senderUid: String(d.senderUid || ""),
              senderName: String(d.senderName || ""),
              title: String(d.title || "Mitteilung"),
              text: msg,
              message: msg,
              type: String(d.type || "INFO"),
              timestamp: ts,
              time: formatTimeShort(ts),
              isRead: !!d.isRead,
              protected: isProt,
              isProtected: isProt,
              source: String(d.source || "cloud"),
              extraData: (d.extraData && typeof d.extraData === "object") ? d.extraData : {}
            });
          });
          items.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
          if (!cancelled && typeof onUpdate === "function") onUpdate(items);
        };

        innerUnsub = target.ref.collection("notifications")
          .orderBy("timestamp", "desc")
          .limit(100)
          .onSnapshot(
            snap => mapSnap(snap),
            () => {
              if (cancelled) return;
              innerUnsub = target.ref.collection("notifications")
                .limit(100)
                .onSnapshot(snap => mapSnap(snap), () => {});
            }
          );
      }).catch(() => {});

      return trackUnsub(() => {
        cancelled = true;
        if (typeof innerUnsub === "function") {
          try { innerUnsub(); } catch (_) {}
        }
      });
    },

    async markUserNotificationsRead(user) {
      if (!init() || !user || !user.uid || user.isGuest) return;
      const target = await this._resolveExactUserTarget(user);
      if (!target) return;
      const snap = await target.ref.collection("notifications").where("isRead", "==", false).get().catch(() => null);
      if (!snap || snap.empty) return;
      const batch = db.batch();
      let count = 0;
      snap.forEach(doc => {
        const d = doc.data() || {};
        if (String(d.recipientUid || "") === target.uid) {
          batch.update(doc.ref, { isRead: true });
          count++;
        }
      });
      if (count > 0) await batch.commit().catch(() => {});
    },

    async setUserNotificationProtected(user, notifId, isProtected) {
      if (!init() || !user || !user.uid || user.isGuest || !notifId) return;
      const target = await this._resolveExactUserTarget(user);
      if (!target) return;
      await target.ref.collection("notifications").doc(String(notifId)).set({ isProtected: !!isProtected }, { merge: true });
    },

    async deleteUserNotification(user, notifId) {
      if (!init() || !user || !user.uid || user.isGuest || !notifId) return;
      const target = await this._resolveExactUserTarget(user);
      if (!target) return;
      await target.ref.collection("notifications").doc(String(notifId)).delete();
    },

    async sendFriendRequest(myUser, targetUser) {
      if (!init() || !myUser || !targetUser) throw new Error("Cloud nicht verbunden");
      const sorted = [String(myUser.uid), String(targetUser.uid)].sort();
      const docId = sorted[0] + "_" + sorted[1];
      const data = {
        uids: sorted,
        users: [myUser.save_username.toLowerCase().trim(), targetUser.save_username.toLowerCase().trim()],
        fromUid: myUser.uid,
        toUid: targetUser.uid,
        fromUser: myUser.save_username.toLowerCase().trim(),
        toUser: targetUser.save_username.toLowerCase().trim(),
        status: "pending",
        timestamp: Date.now()
      };
      await db.collection("friendships").doc(docId).set(data);
      const FV = global.firebase.firestore.FieldValue;
      try {
        await db.collection("users").doc(myUser.uid).update({ friendRequestsPendingCount: FV.increment(1) });
        await db.collection("users").doc(targetUser.uid).update({ friendRequestsReceivedCount: FV.increment(1) });
      } catch (_) {}
      const senderLabel = String(myUser.view_username || myUser.save_username || "Jemand").trim();
      const senderHandle = String(myUser.save_username || senderLabel).trim();
      this.sendUserNotification(targetUser, {
        type: "friend_request",
        senderUid: myUser.uid,
        senderName: senderLabel,
        title: "Freundschaftsanfrage",
        message: "@" + senderHandle + " möchte sich mit dir vernetzen.",
        source: "webapp",
        extraData: { senderUsername: senderHandle, friendshipDocId: docId }
      }).catch(() => {});
    },

    async respondFriendRequest(docId, fromUid, toUid, accept, actorName) {
      if (!init()) throw new Error("Cloud nicht verbunden");
      const FV = global.firebase.firestore.FieldValue;
      if (accept) {
        await db.collection("friendships").doc(docId).update({ status: "accepted" });
        try {
          await db.runTransaction(async tx => {
            const myRef = db.collection("users").doc(toUid);
            const otherRef = db.collection("users").doc(fromUid);
            tx.update(myRef, {
              friendCount: FV.increment(1),
              friendRequestsReceivedCount: FV.increment(-1)
            });
            tx.update(otherRef, {
              friendCount: FV.increment(1),
              friendRequestsPendingCount: FV.increment(-1)
            });
          });
        } catch (_) {}
        let resolvedName = String(actorName || "").trim();
        let resolvedHandle = "";
        if (!resolvedName && toUid) {
          const meProf = await this.fetchUserProfile(toUid).catch(() => null);
          if (meProf) {
            resolvedName = String(meProf.view_username || meProf.save_username || "").trim();
            resolvedHandle = String(meProf.save_username || "").trim();
          }
        }
        const label = resolvedName || "Ein Mitglied";
        this.sendUserNotification(fromUid, {
          type: "friend_accepted",
          senderUid: String(toUid || ""),
          senderName: label,
          title: "Freundschaft angenommen",
          message: "@" + (resolvedHandle || label) + " hat deine Freundschaftsanfrage angenommen!",
          source: "webapp",
          extraData: { senderUsername: resolvedHandle || label, friendshipDocId: docId }
        }).catch(() => {});
      } else {
        await db.collection("friendships").doc(docId).delete();
        try {
          await db.runTransaction(async tx => {
            const myRef = db.collection("users").doc(toUid);
            const otherRef = db.collection("users").doc(fromUid);
            tx.update(myRef, {
              friendRequestsReceivedCount: FV.increment(-1),
              friendRequestsRejectedCount: FV.increment(1)
            });
            tx.update(otherRef, {
              friendRequestsPendingCount: FV.increment(-1)
            });
          });
        } catch (_) {}
      }
    },

    async removeFriend(myUid, targetUid) {
      if (!init()) throw new Error("Cloud nicht verbunden");
      const docId = sortedPairId(myUid, targetUid);
      await db.collection("friendships").doc(docId).delete();
      const FV = global.firebase.firestore.FieldValue;
      try {
        await db.collection("users").doc(myUid).update({ friendCount: FV.increment(-1) });
        await db.collection("users").doc(targetUid).update({ friendCount: FV.increment(-1) });
      } catch (_) {}
    },

    // ---- COMMUNITY: DIREKT-CHATS & GRUPPEN (exakt wie MessagesActivity / DirectChatActivity / GroupChatActivity) ----
    subscribeDirectChats(myUid, onUpdate) {
      if (!init() || !myUid) return () => {};
      this.ensureKundenserviceFriendship(myUid);
      let runSeq = 0;

      const unsub = db.collection("direct_chats")
        .where("uids", "array-contains", myUid)
        .onSnapshot(
          async snap => {
            const seq = ++runSeq;
            const otherUids = [];
            snap.forEach(doc => {
              const uids = doc.data().uids || [];
              const other = uids.find(u => u !== myUid);
              if (other) otherUids.push(other);
            });
            const profiles = await fetchUsersByUids(otherUids);
            if (seq !== runSeq) return;

            const list = [];
            snap.forEach(doc => {
              const d = doc.data();
              const uids = d.uids || [];
              const otherUid = uids.find(u => u !== myUid) || "";
              const profile = profiles[otherUid];
              const namesMap = d.userNames || {};
              const avatarsMap = d.userAvatars || {};
              const isRead = d["readBy_" + myUid] !== false;
              const unread = isRead ? 0 : Number(d["unreadCount_" + myUid] || 1);
              const ts = d.lastMessageTimestamp || 0;

              list.push({
                id: doc.id,
                type: "direct",
                targetUid: otherUid,
                targetUser: profile || {
                  uid: otherUid,
                  view_username: namesMap[otherUid] || "Nutzer",
                  save_username: (Array.isArray(d.users) ? d.users.find(x => x !== myUid) : "") || otherUid,
                  profilePicUrl: avatarsMap[otherUid] || "default"
                },
                title: (profile && profile.view_username) || namesMap[otherUid] || "Chat",
                avatar: (profile && profile.profilePicUrl) || avatarsMap[otherUid] || "default",
                lastMessage: d.lastMessageText || "Neuer Chat",
                lastTime: formatTimeShort(ts),
                timestamp: ts,
                unread: unread,
                isCloud: true
              });
            });

            list.sort((a, b) => (a.targetUid === "kundenservice" ? -1 : b.targetUid === "kundenservice" ? 1 : b.timestamp - a.timestamp));
            onUpdate(list);
          },
          err => console.warn("direct_chats listener:", err)
        );
      return trackUnsub(unsub);
    },

    subscribeGroups(myUid, onUpdate) {
      if (!init() || !myUid) return () => {};
      const unsub = db.collection("groups")
        .where("memberUids", "array-contains", myUid)
        .onSnapshot(
          snap => {
            const list = [];
            snap.forEach(doc => {
              const d = doc.data();
              const isRead = d["readBy_" + myUid] !== false;
              const unread = isRead ? 0 : Number(d["unreadCount_" + myUid] || 1);
              const ts = d.lastMessageTimestamp || d.createdAt || 0;
              list.push({
                id: doc.id,
                type: "group",
                title: d.name || "Gruppe",
                avatar: d.groupPicUrl || "default_group",
                memberUids: Array.isArray(d.memberUids) ? d.memberUids : [],
                lastMessage: d.lastMessageText || "Keine Nachrichten",
                lastTime: formatTimeShort(ts),
                timestamp: ts,
                unread: unread,
                isCloud: true
              });
            });
            list.sort((a, b) => b.timestamp - a.timestamp);
            onUpdate(list);
          },
          err => console.warn("groups listener:", err)
        );
      return trackUnsub(unsub);
    },

    async fetchUserProfile(uidOrUsername) {
      if (!init() || !uidOrUsername) return null;
      const key = String(uidOrUsername).trim();
      try {
        let doc = await db.collection("users").doc(key).get();
        if (doc.exists) return mapFirestoreUser(doc.id, doc.data());
        let q = await db.collection("users").where("uid", "==", key).limit(1).get();
        if (!q.empty) return mapFirestoreUser(q.docs[0].id, q.docs[0].data());
        q = await db.collection("users").where("save_username", "==", key.toLowerCase()).limit(1).get();
        if (!q.empty) return mapFirestoreUser(q.docs[0].id, q.docs[0].data());
      } catch (_) {}
      return null;
    },

    subscribeUserStatus(targetUid, onChange) {
      if (!init() || !targetUid) return () => {};
      let unsub = () => {};
      db.collection("users").where("uid", "==", String(targetUid)).limit(1).get().then(q => {
        const ref = !q.empty ? q.docs[0].ref : db.collection("users").doc(String(targetUid));
        unsub = ref.onSnapshot(
        doc => {
          if (!doc.exists) { onChange(null); return; }
          const d = doc.data() || {};
          onChange({
            isOnline: !!d.isOnline,
            isTyping: d.isTyping || null,
            showStatus: d.showStatus !== false,
            profile: mapFirestoreUser(doc.id, d)
          });
        },
        () => {}
        );
      }).catch(() => {});
      return () => unsub();
    },

    async setTypingStatus(myUser, targetUidOrNull) {
      if (!init() || !myUser) return;
      try {
        const ref = await resolveUserDocRef(myUser);
        if (ref) await ref.set({ isTyping: targetUidOrNull || null, isTypingAt: Date.now() }, { merge: true });
      } catch (_) {}
    },

    uploadChatImage(chatId, file, onProgress) {
      if (!init() || !storage || !file) return Promise.resolve("");
      const ext = (file.name && file.name.includes("."))
        ? file.name.split(".").pop().toLowerCase()
        : file.type === "application/pdf" ? "pdf"
        : file.type && file.type.startsWith("audio/") ? "webm"
        : file.type && file.type.startsWith("video/") ? "mp4" : "jpg";
      const ref = storage.ref().child("chat_images/" + String(chatId) + "/" + Date.now() + "_" + Math.random().toString(36).slice(2, 7) + "." + ext);
      const task = ref.put(file, { contentType: file.type || "image/jpeg" });
      return new Promise((resolve, reject) => {
        task.on(
          "state_changed",
          snap => {
            if (typeof onProgress === "function") {
              const total = snap.totalBytes || file.size || 0;
              const transferred = snap.bytesTransferred || 0;
              const pct = total > 0 ? Math.min(100, Math.round((transferred / total) * 100)) : 0;
              onProgress({ progress: pct, bytesTransferred: transferred, totalBytes: total });
            }
          },
          err => {
            console.warn("Chat image upload failed:", err);
            reject(err);
          },
          async () => {
            try {
              const url = await ref.getDownloadURL();
              resolve(url);
            } catch (e) {
              reject(e);
            }
          }
        );
      });
    },

    async deleteDirectChat(chatId) {
      if (!init() || !chatId) return;
      await db.collection("direct_chats").doc(String(chatId)).delete();
    },

    isDsgvoRetentionMessageText,

    async checkTicketDsgvoRetention(tk) {
      if (!init() || !tk) return { locked: false, reasonText: "" };
      if (tk.dsgvoRetention || tk.dsgvoHold || tk.legalHold || tk.dsgvoRequired) {
        return { locked: true, reasonText: "DSGVO-Aufbewahrungspflicht aktiviert" };
      }
      if (isDsgvoRetentionMessageText(tk.lastMessageText) || isDsgvoRetentionMessageText(tk.subject)) {
        return { locked: true, reasonText: "Hinweis zur Datenschutzgrundverordnung im Verlauf" };
      }
      try {
        if (tk.ticketId) {
          const snap = await db.collection("support_tickets").doc(String(tk.ticketId)).collection("messages").get();
          let matched = false;
          snap.forEach(doc => {
            const d = doc.data() || {};
            if (isDsgvoRetentionMessageText(d.text || d.message || d.content || "")) matched = true;
          });
          if (matched) return { locked: true, reasonText: "Meldung zur Datenschutzgrundverordnung im Ticket-Verlauf" };
          const tkSnap = await db.collection("support_tickets").doc(String(tk.ticketId)).get();
          const td = tkSnap.exists ? (tkSnap.data() || {}) : {};
          if (td.dsgvoRetention || td.dsgvoHold || td.legalHold || td.dsgvoRequired) {
            return { locked: true, reasonText: "DSGVO-Aufbewahrungspflicht aktiviert" };
          }
        } else {
          const resolvedChatId = tk.chatId || (tk.uid ? [String(tk.uid), "kundenservice"].sort().join("_") : "");
          if (resolvedChatId && !String(resolvedChatId).startsWith("service_")) {
            const dSnap = await db.collection("direct_chats").doc(String(resolvedChatId)).get();
            const dd = dSnap.exists ? (dSnap.data() || {}) : {};
            if (dd.dsgvoRetention || dd.dsgvoHold || dd.legalHold) {
              return { locked: true, reasonText: "DSGVO-Aufbewahrungspflicht aktiviert" };
            }
            const mSnap = await db.collection("direct_chats").doc(String(resolvedChatId)).collection("messages").get();
            let matched = false;
            mSnap.forEach(doc => {
              const d = doc.data() || {};
              if (isDsgvoRetentionMessageText(d.text || d.message || d.content || "")) matched = true;
            });
            if (matched) return { locked: true, reasonText: "Meldung zur Datenschutzgrundverordnung im Chat-Verlauf" };
          }
          if (tk.uid) {
            const sSnap = await db.collection("service_requests").doc(String(tk.uid)).collection("messages").get();
            let matched = false;
            sSnap.forEach(doc => {
              const d = doc.data() || {};
              if (isDsgvoRetentionMessageText(d.text || d.message || d.content || "")) matched = true;
            });
            if (matched) return { locked: true, reasonText: "Meldung zur Datenschutzgrundverordnung im Verlauf" };
          }
        }
      } catch (err) {
        console.warn("checkTicketDsgvoRetention:", err);
      }
      return { locked: false, reasonText: "" };
    },

    async setTicketDsgvoRetentionNotice(tk, actorName) {
      if (!init() || !tk) throw new Error("Cloud nicht verbunden");
      const nowMs = Date.now();
      const actor = String(actorName || "Mitarbeiter");
      const ticketLabel = tk.ticketNumber ? `#${tk.ticketNumber} ` : "";
      const noticeText = `🔒 Aufbewahrungspflicht: Ticket-/Chat-Verlauf ${ticketLabel}muss aufgrund der Datenschutzgrundverordnung (DSGVO) gespeichert werden und kann nicht gelöscht werden.`;
      const metaUpdate = {
        dsgvoRetention: true,
        dsgvoRetentionAt: nowMs,
        dsgvoRetentionBy: actor,
        updatedAt: nowMs
      };
      if (tk.ticketId) {
        const ref = db.collection("support_tickets").doc(String(tk.ticketId));
        await ref.set(metaUpdate, { merge: true });
        await ref.collection("messages").add({
          sender: "Ticket-System",
          senderUid: "system",
          isSystemMessage: true,
          dsgvoRetention: true,
          text: noticeText,
          timestamp: nowMs,
          status: 1,
          ticketId: String(tk.ticketId),
          ticketNumber: String(tk.ticketNumber || "")
        });
      } else {
        const resolvedChatId = tk.chatId || (tk.uid ? [String(tk.uid), "kundenservice"].sort().join("_") : "");
        if (resolvedChatId && !String(resolvedChatId).startsWith("service_")) {
          const cRef = db.collection("direct_chats").doc(String(resolvedChatId));
          await cRef.set(metaUpdate, { merge: true });
          await cRef.collection("messages").add({
            sender: "Ticket-System",
            senderUid: "system",
            isSystemMessage: true,
            dsgvoRetention: true,
            text: noticeText,
            timestamp: nowMs,
            status: 1
          });
        } else if (tk.uid) {
          await db.collection("service_requests").doc(String(tk.uid)).collection("messages").add({
            sender: "Ticket-System",
            senderUid: "system",
            isSystemMessage: true,
            dsgvoRetention: true,
            text: noticeText,
            timestamp: nowMs,
            status: 1
          });
        }
      }
      return { ok: true, noticeText, timestamp: nowMs };
    },

    async deleteSupportTicketChat(tk, opts) {
      if (!init() || !tk) throw new Error("Cloud nicht verbunden");
      const forceAdmin = !!(opts && opts.forceAdminOverride);
      if (!forceAdmin) {
        const guard = await this.checkTicketDsgvoRetention(tk);
        if (guard.locked) {
          return { ok: false, reason: "dsgvo_protected", message: guard.reasonText };
        }
      }
      const deleteCollectionDocs = async colRef => {
        const snap = await colRef.get();
        if (snap.empty) return;
        const docs = snap.docs || [];
        for (let i = 0; i < docs.length; i += 400) {
          const batch = db.batch();
          docs.slice(i, i + 400).forEach(d => batch.delete(d.ref));
          await batch.commit();
        }
      };
      if (tk.ticketId) {
        const tkRef = db.collection("support_tickets").doc(String(tk.ticketId));
        await deleteCollectionDocs(tkRef.collection("messages"));
        await tkRef.delete();
        const resolvedChatId = tk.chatId && !String(tk.chatId).startsWith("service_")
          ? String(tk.chatId)
          : (tk.uid ? [String(tk.uid), "kundenservice"].sort().join("_") : "");
        if (resolvedChatId) {
          const chatRef = db.collection("direct_chats").doc(resolvedChatId);
          const chatSnap = await chatRef.get().catch(() => null);
          if (chatSnap && chatSnap.exists && (chatSnap.data() || {}).activeTicketId === String(tk.ticketId)) {
            await chatRef.set({
              activeTicketId: "",
              activeTicketStatus: ""
            }, { merge: true }).catch(() => {});
          }
        }
        return { ok: true };
      }
      const resolvedChatId = tk.chatId || (tk.uid ? [String(tk.uid), "kundenservice"].sort().join("_") : "");
      if (resolvedChatId && !String(resolvedChatId).startsWith("service_")) {
        const chatRef = db.collection("direct_chats").doc(String(resolvedChatId));
        await deleteCollectionDocs(chatRef.collection("messages"));
        await chatRef.delete().catch(() => {});
      }
      if (tk.uid) {
        await deleteCollectionDocs(db.collection("service_requests").doc(String(tk.uid)).collection("messages")).catch(() => {});
      }
      return { ok: true };
    },

    async leaveGroupChat(groupId, myUid, mySaveUsername) {
      if (!init() || !groupId || !myUid) return;
      const FV = global.firebase.firestore.FieldValue;
      const updates = { memberUids: FV.arrayRemove(String(myUid)) };
      if (mySaveUsername) updates.members = FV.arrayRemove(String(mySaveUsername));
      await db.collection("groups").doc(String(groupId)).set(updates, { merge: true });
    },

    subscribeChatMessages(type, chatId, myUid, mySaveUsername, onUpdate) {
      if (!init() || !chatId) return () => {};
      const col = type === "group" ? "groups" : "direct_chats";
      return db.collection(col).doc(chatId).collection("messages")
        .orderBy("timestamp", "asc")
        .onSnapshot(
          snap => {
            const msgs = [];
            snap.forEach(doc => {
              const d = doc.data() || {};
              const isMe = d.senderUid === myUid || (mySaveUsername && d.sender === mySaveUsername);
              const mediaUrls = Array.isArray(d.mediaUrls) ? d.mediaUrls.filter(Boolean) : [];
              msgs.push({
                id: doc.id,
                sourceCol: type === "group" ? "group" : "direct",
                from: isMe ? "me" : "other",
                sender: d.sender || "",
                staffName: d.staffName || "",
                staffLastName: d.staffLastName || extractStaffLastName("", d.staffName),
                text: d.text || d.message || d.content || d.body || "",
                mediaUrls: mediaUrls,
                audioUrl: d.audioUrl || "",
                reactions: d.reactions && typeof d.reactions === "object" ? d.reactions : {},
                mediaOverlayJson: d.mediaOverlayJson || "",
                mediaMime: d.mediaMime || "",
                isHd: !!d.isHd,
                replyToId: d.replyToId || "",
                replyToSender: d.replyToSender || "",
                replyToText: d.replyToText || "",
                isStarred: !!d.isStarred,
                starredBy: Array.isArray(d.starredBy) ? d.starredBy : [],
                status: typeof d.status === "number" ? d.status : 1,
                time: formatTimeShort(d.timestamp),
                timestamp: d.timestamp || 0
              });
            });
            onUpdate(msgs);
          },
          err => console.warn("messages listener:", err)
        );
    },

    async markChatRead(type, chatId, myUid) {
      if (!init() || !chatId || !myUid) return;
      const col = type === "group" ? "groups" : "direct_chats";
      try {
        await db.collection(col).doc(chatId).update({
          ["readBy_" + myUid]: true,
          ["unreadCount_" + myUid]: 0
        });
      } catch (_) {}
    },

    async sendDirectMessage(myUser, targetUser, text, mediaUrls) {
      if (!init() || !myUser || !targetUser) throw new Error("Cloud nicht verbunden");
      const chatId = sortedPairId(myUser.uid, targetUser.uid);
      const nowMs = Date.now();
      const FV = global.firebase.firestore.FieldValue;
      const imgs = Array.isArray(mediaUrls) ? mediaUrls.filter(Boolean) : [];
      const previewText = (text && text.trim()) ? text.trim() : (imgs.length ? "📷 Bild" : "");

      const msg = {
        sender: myUser.save_username,
        senderUid: myUser.uid,
        text: text || "",
        timestamp: nowMs,
        status: 1,
        mediaUrls: imgs
      };

      await db.collection("direct_chats").doc(chatId).collection("messages").add(msg);

      const summary = {
        lastUpdate: FV.serverTimestamp(),
        uids: [myUser.uid, targetUser.uid],
        users: [myUser.save_username, targetUser.save_username || ""],
        lastMessageText: previewText,
        lastMessageSender: myUser.save_username,
        lastMessageSenderUid: myUser.uid,
        lastMessageTimestamp: nowMs,
        ["readBy_" + myUser.uid]: true,
        ["unreadCount_" + myUser.uid]: 0,
        ["readBy_" + targetUser.uid]: false,
        ["unreadCount_" + targetUser.uid]: FV.increment(1),
        userNames: {
          [myUser.uid]: myUser.view_username,
          [targetUser.uid]: targetUser.view_username || targetUser.save_username || "Nutzer"
        },
        userAvatars: {
          [myUser.uid]: myUser.profilePicUrl || "default",
          [targetUser.uid]: targetUser.profilePicUrl || "default"
        }
      };

      await db.collection("direct_chats").doc(chatId).set(summary, { merge: true });
      if (targetUser.uid && targetUser.uid !== "kundenservice" && targetUser.uid !== myUser.uid) {
        const senderLabel = String(myUser.view_username || myUser.save_username || "Nachricht").trim();
        this.sendUserNotification(targetUser, {
          type: "message_friend",
          senderUid: myUser.uid,
          senderName: senderLabel,
          title: "Neue Nachricht",
          message: senderLabel + ": " + previewText.slice(0, 90),
          source: "webapp",
          extraData: { chatId, senderUsername: String(myUser.save_username || "") }
        }).catch(() => {});
      }
      return chatId;
    },

    async sendGroupMessage(myUser, groupId, text, mediaUrls) {
      if (!init() || !myUser || !groupId) throw new Error("Cloud nicht verbunden");
      const nowMs = Date.now();
      const FV = global.firebase.firestore.FieldValue;
      const imgs = Array.isArray(mediaUrls) ? mediaUrls.filter(Boolean) : [];
      const previewText = (text && text.trim()) ? text.trim() : (imgs.length ? "📷 Bild" : "");

      await db.collection("groups").doc(groupId).collection("messages").add({
        sender: myUser.save_username,
        senderUid: myUser.uid,
        text: text || "",
        timestamp: nowMs,
        status: 1,
        mediaUrls: imgs
      });

      const doc = await db.collection("groups").doc(groupId).get();
      const groupData = doc.exists ? (doc.data() || {}) : {};
      const groupName = String(groupData.name || "").trim();
      const members = Array.isArray(groupData.memberUids) ? groupData.memberUids : [];
      const summary = {
        lastUpdate: FV.serverTimestamp(),
        lastMessageText: previewText,
        lastMessageSender: myUser.save_username,
        lastMessageSenderUid: myUser.uid,
        lastMessageTimestamp: nowMs,
        ["readBy_" + myUser.uid]: true,
        ["unreadCount_" + myUser.uid]: 0
      };
      members.forEach(mUid => {
        if (mUid && mUid !== myUser.uid) {
          summary["readBy_" + mUid] = false;
          summary["unreadCount_" + mUid] = FV.increment(1);
        }
      });
      await db.collection("groups").doc(groupId).set(summary, { merge: true });
      const senderLabel = String(myUser.view_username || myUser.save_username || "Mitglied").trim();
      members.forEach(mUid => {
        if (mUid && mUid !== myUser.uid) {
          this.sendUserNotification(String(mUid), {
            type: "message_group",
            senderUid: myUser.uid,
            senderName: senderLabel,
            title: groupName ? ("Gruppe: " + groupName) : "Neue Gruppennachricht",
            message: senderLabel + ": " + previewText.slice(0, 80),
            source: "webapp",
            extraData: { groupId: String(groupId), groupName }
          }).catch(() => {});
        }
      });
    },

    async createGroupChat(myUser, selectedFriends, customName) {
      if (!init() || !myUser || !selectedFriends.length) throw new Error("Cloud nicht verbunden");
      const memberUids = Array.from(new Set([myUser.uid].concat(selectedFriends.map(f => f.uid))));
      const members = Array.from(new Set([myUser.save_username].concat(selectedFriends.map(f => f.save_username))));
      const groupName = (customName || "").trim() ||
        (selectedFriends[0].view_username + (selectedFriends.length > 1 ? (" +" + (selectedFriends.length - 1) + " weitere") : ""));
      const ref = await db.collection("groups").add({
        name: groupName,
        isGroup: true,
        members: members,
        memberUids: memberUids,
        groupPicUrl: "default_group",
        createdAt: Date.now(),
        createdBy: myUser.save_username,
        createdByUid: myUser.uid,
        lastMessageText: "Gruppe erstellt",
        lastMessageTimestamp: Date.now()
      });
      return { id: ref.id, name: groupName };
    },

    // =========================================================================
    // CLOUD-MAIL ENGINE (webtool_config/mail_cloud), DUAL BACKUP & AUTO-OUTBOX
    // =========================================================================
    async loadMailCloudConfig(forceRefresh) {
      if (!init()) return null;
      if (cachedMailCloudConfig && !forceRefresh) return cachedMailCloudConfig;
      try {
        const doc = await db.collection("webtool_config").doc("mail_cloud").get();
        if (!doc.exists) {
          cachedMailCloudConfig = null;
          return null;
        }
        const d = doc.data() || {};
        const pid = String(d.providerId || d.provider || "gmail");
        const authMode = String(d.authMode || (pid !== "gmail" && pid !== "googleworkspace" && d.imapHost ? "imap_smtp" : "oauth_google"));
        const fnUrl = String(d.cloudFunctionUrl || "");
        cachedMailCloudConfig = {
          email: String(d.email || "").trim(),
          provider: pid,
          providerId: String(d.providerId || ""),
          providerName: String(d.providerName || ""),
          authMode,
          cloudFunctionUrl: fnUrl,
          imapHost: String(d.imapHost || ""),
          imapPort: Number(d.imapPort || 993),
          smtpHost: String(d.smtpHost || ""),
          smtpPort: Number(d.smtpPort || 465),
          clientId: String(d.clientId || "").trim(),
          clientSecret: String(d.clientSecret || "").trim(),
          refreshToken: String(d.refreshToken || "").trim(),
          accessToken: String(d.accessToken || "").trim(),
          expiresAt: Number(d.expiresAt || 0),
          connected: !!(d.connected && (d.refreshToken || d.accessToken || (authMode === "imap_smtp" && fnUrl))),
          connectedAt: Number(d.connectedAt || 0),
          updatedAt: Number(d.updatedAt || 0)
        };
        return cachedMailCloudConfig;
      } catch (err) {
        console.warn("loadMailCloudConfig:", err);
        return cachedMailCloudConfig;
      }
    },

    async saveMailCloudConfig(cfg) {
      if (!init()) throw new Error("Cloud nicht verbunden");
      const prev = await this.loadMailCloudConfig(true).catch(() => null) || {};
      const nextProv = cfg && cfg.provider ? String(cfg.provider) : (prev.provider || "gmail");
      const nextProvId = cfg && cfg.providerId !== undefined ? String(cfg.providerId || "") : String(prev.providerId || "");
      const defaultMode = (nextProv === "gmail" || nextProvId === "gmail" || nextProvId === "googleworkspace") ? "oauth_google" : "imap_smtp";
      const next = {
        email: cfg && cfg.email !== undefined ? String(cfg.email || "").trim() : String(prev.email || ""),
        provider: nextProv,
        providerId: nextProvId,
        providerName: cfg && cfg.providerName !== undefined ? String(cfg.providerName || "") : String(prev.providerName || ""),
        authMode: cfg && cfg.authMode ? String(cfg.authMode) : String(prev.authMode || defaultMode),
        cloudFunctionUrl: cfg && cfg.cloudFunctionUrl !== undefined ? String(cfg.cloudFunctionUrl || "").trim() : String(prev.cloudFunctionUrl || ""),
        imapHost: cfg && cfg.imapHost !== undefined ? String(cfg.imapHost || "").trim() : String(prev.imapHost || ""),
        imapPort: cfg && cfg.imapPort !== undefined ? Number(cfg.imapPort || 993) : Number(prev.imapPort || 993),
        smtpHost: cfg && cfg.smtpHost !== undefined ? String(cfg.smtpHost || "").trim() : String(prev.smtpHost || ""),
        smtpPort: cfg && cfg.smtpPort !== undefined ? Number(cfg.smtpPort || 465) : Number(prev.smtpPort || 465),
        clientId: cfg && cfg.clientId !== undefined ? String(cfg.clientId || "").trim() : String(prev.clientId || ""),
        clientSecret: cfg && cfg.clientSecret !== undefined ? String(cfg.clientSecret || "").trim() : String(prev.clientSecret || ""),
        refreshToken: cfg && cfg.refreshToken !== undefined ? String(cfg.refreshToken || "").trim() : String(prev.refreshToken || ""),
        accessToken: cfg && cfg.accessToken !== undefined ? String(cfg.accessToken || "").trim() : String(prev.accessToken || ""),
        expiresAt: cfg && cfg.expiresAt !== undefined ? Number(cfg.expiresAt || 0) : Number(prev.expiresAt || 0),
        connectedAt: cfg && cfg.connectedAt !== undefined ? Number(cfg.connectedAt || 0) : Number(prev.connectedAt || Date.now()),
        updatedAt: Date.now()
      };
      next.connected = !!(
        cfg && cfg.connected === false
          ? false
          : (next.refreshToken || next.accessToken || (next.authMode === "imap_smtp" && next.cloudFunctionUrl && (cfg && cfg.connected === true || prev.connected)))
      );
      await db.collection("webtool_config").doc("mail_cloud").set(next, { merge: true });
      cachedMailCloudConfig = next;
      if (next.connected) {
        setTimeout(() => { this.tryFlushPendingEmailOutbox().catch(() => {}); }, 250);
      }
      return next;
    },

    async clearMailCloudConfig() {
      const cur = await this.loadMailCloudConfig(false).catch(() => null);
      if (cur && isImapCloudConfig(cur)) {
        await this.cloudMailGatewayFetch("/disconnect", { method: "POST" }, cur).catch(() => {});
      }
      return this.saveMailCloudConfig({
        connected: false,
        accessToken: "",
        refreshToken: "",
        expiresAt: 0
      });
    },

    setActiveAdminId(uid) {
      activeAdminUid = String(uid || "").trim();
      try {
        if (activeAdminUid) global.localStorage?.setItem("fk_active_admin_uid", activeAdminUid);
      } catch (_) {}
      return activeAdminUid;
    },

    getMailCloudFunctionUrl(cfg) {
      return getMailCloudFunctionUrl(cfg);
    },

    isImapCloudConfig(cfg) {
      return isImapCloudConfig(cfg);
    },

    async cloudMailGatewayFetch(pathname, fetchOpts, cfgOverride) {
      const cfg = cfgOverride || await this.loadMailCloudConfig(false).catch(() => null);
      const baseUrl = getMailCloudFunctionUrl(cfg).replace(/\/+$/, "");
      const url = baseUrl + (pathname.startsWith("/") ? pathname : "/" + pathname);
      const opts = Object.assign({}, fetchOpts || {});
      const headers = Object.assign({}, opts.headers || {});
      const adminId = resolveActiveAdminId();
      if (adminId) headers["X-FK-Admin-Id"] = adminId;
      opts.headers = headers;

      let res;
      try {
        res = await fetch(url, opts);
      } catch (_) {
        throw Object.assign(
          new Error("CLOUD_BACKEND_NOT_DEPLOYED: Die serverseitige Cloud-Mail-Funktion ist im Cloud-Projekt noch nicht ausgerollt oder nicht erreichbar."),
          { code: "CLOUD_BACKEND_NOT_DEPLOYED" }
        );
      }
      if (res.status === 404) {
        const maybeText = await res.clone().text().catch(() => "");
        if (!maybeText || !maybeText.trim().startsWith("{")) {
          throw Object.assign(
            new Error("CLOUD_BACKEND_NOT_DEPLOYED: Die Cloud-Mail-Funktion antwortet mit 404 (noch nicht deployt)."),
            { code: "CLOUD_BACKEND_NOT_DEPLOYED" }
          );
        }
      }
      if (opts.rawResponse) {
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error((errJson && errJson.error) || `Cloud-Mail-Fehler (${res.status})`);
        }
        return res;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        throw new Error((data && data.error) || `Cloud-Mail-Fehler (HTTP ${res.status})`);
      }
      return data;
    },

    async connectImapViaCloudFunction(opts) {
      const o = opts || {};
      await this.cloudMailGatewayFetch("/connect-imap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(o.email || "").trim(),
          password: String(o.password || ""),
          providerId: String(o.providerId || "custom").trim(),
          providerName: String(o.providerName || "IMAP/SMTP").trim(),
          imapHost: String(o.imapHost || "").trim(),
          imapPort: Number(o.imapPort || 993),
          smtpHost: String(o.smtpHost || "").trim(),
          smtpPort: Number(o.smtpPort || 465)
        })
      }, { cloudFunctionUrl: getDefaultMailCloudFunctionUrl() });
      return await this.loadMailCloudConfig(true);
    },

    async checkLocalMailServiceStatus() {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const tid = ctrl ? setTimeout(() => ctrl.abort(), 2400) : null;
      try {
        const res = await fetch(`${MAIL_SERVICE_URL}/api/mail/status`, {
          signal: ctrl ? ctrl.signal : undefined
        });
        if (tid) clearTimeout(tid);
        const d = await res.json().catch(() => ({}));
        return {
          reachable: res.ok && !!d.ok,
          connected: !!d.connected,
          hasConfig: !!d.hasConfig,
          clientId: String(d.clientId || ""),
          email: String(d.email || "")
        };
      } catch (_) {
        if (tid) clearTimeout(tid);
        return { reachable: false, connected: false, hasConfig: false, clientId: "", email: "" };
      }
    },

    async pushCredentialsToLocalMailService(creds) {
      try {
        const res = await fetch(`${MAIL_SERVICE_URL}/api/mail/config`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: String((creds && creds.email) || "").trim(),
            clientId: String((creds && creds.clientId) || "").trim(),
            clientSecret: String((creds && creds.clientSecret) || "").trim()
          })
        });
        const d = await res.json().catch(() => ({}));
        return { ok: !!(res.ok && d.ok), hasConfig: !!d.hasConfig };
      } catch (_) {
        return { ok: false, hasConfig: false };
      }
    },

    async syncLocalMailServiceToCloud(extraOverrides) {
      const ov = extraOverrides && typeof extraOverrides === "object" ? extraOverrides : {};
      const res = await fetch(`${MAIL_SERVICE_URL}/api/mail/cloud-bundle`);
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) {
        throw new Error(d.error || "Lokaler Mail-Dienst nicht verbunden");
      }
      const saved = await this.saveMailCloudConfig({
        email: String(ov.email || d.email || "").trim(),
        provider: "gmail",
        providerId: "gmail",
        providerName: "Gmail",
        imapHost: "imap.gmail.com",
        imapPort: 993,
        smtpHost: "smtp.gmail.com",
        smtpPort: 465,
        clientId: cleanCredentialInput(ov.clientId || d.clientId || ""),
        clientSecret: cleanCredentialInput(ov.clientSecret || d.clientSecret || ""),
        refreshToken: cleanCredentialInput(d.refreshToken || ""),
        accessToken: cleanCredentialInput(d.accessToken || ""),
        expiresAt: Number(d.expiresAt || 0),
        connected: true,
        connectedAt: Date.now()
      });
      return { ok: true, config: saved };
    },

    validateGoogleOAuthInputs(opts) {
      return validateGoogleOAuthInputs(opts);
    },

    formatGoogleOAuthError(status, data, context) {
      return formatGoogleOAuthError(status, data, context);
    },

    async verifyAndSaveGmailRefreshToken(opts) {
      const o = opts || {};
      const { clientId: cid, clientSecret: csec, refreshToken: rt } = validateGoogleOAuthInputs({
        clientId: o.clientId,
        clientSecret: o.clientSecret,
        refreshToken: o.refreshToken,
        requireSecret: false
      });
      if (!rt) {
        throw new Error("Bitte Refresh-Token angeben oder das Feld leer lassen.");
      }
      const params = {
        client_id: cid,
        refresh_token: rt,
        grant_type: "refresh_token"
      };
      if (csec) params.client_secret = csec;
      const res = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(params)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.access_token) {
        throw new Error(formatGoogleOAuthError(res.status, data, "refresh_token"));
      }
      let resolvedEmail = String(o.email || "").trim();
      try {
        const profRes = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
          headers: { Authorization: "Bearer " + data.access_token }
        });
        const prof = await profRes.json().catch(() => ({}));
        if (prof && prof.emailAddress) resolvedEmail = prof.emailAddress;
      } catch (_) {}
      return await this.saveMailCloudConfig({
        email: resolvedEmail,
        provider: "gmail",
        providerId: "gmail",
        providerName: "Gmail",
        imapHost: o.imapHost || "imap.gmail.com",
        imapPort: Number(o.imapPort || 993),
        smtpHost: o.smtpHost || "smtp.gmail.com",
        smtpPort: Number(o.smtpPort || 465),
        clientId: cid,
        clientSecret: csec,
        refreshToken: rt,
        accessToken: String(data.access_token || ""),
        expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
        connected: true,
        connectedAt: Date.now()
      });
    },

    async connectGmailDirectInBrowser({ email, clientId, clientSecret }) {
      const { clientId: cid, clientSecret: csec } = validateGoogleOAuthInputs({
        clientId,
        clientSecret,
        requireSecret: false
      });
      const addr = String(email || "").trim();
      if (global.location && global.location.protocol === "file:") {
        throw new Error("Direkte Google-Anmeldung im Browser benötigt http:// oder https:// (nicht file://). Öffne die Anwendung über einen Webserver/Hosting oder nutze den lokalen Backup-Dienst.");
      }
      const g = await loadGoogleGsiScript();
      const prevCfg = await this.loadMailCloudConfig(true).catch(() => null);
      const scope = "https://mail.google.com/";
      if (csec && g.accounts.oauth2.initCodeClient) {
        const code = await new Promise((resolve, reject) => {
          let settled = false;
          const finish = (fn, val) => {
            if (settled) return;
            settled = true;
            fn(val);
          };
          const client = g.accounts.oauth2.initCodeClient({
            client_id: cid,
            scope,
            ux_mode: "popup",
            callback: resp => {
              if (resp && resp.code) finish(resolve, resp.code);
              else if (resp && resp.error) finish(reject, new Error(formatGoogleOAuthError(400, resp, "authorization_code")));
              else finish(reject, new Error("Google-Anmeldung abgebrochen."));
            },
            error_callback: err => {
              const errCode = (err && (err.error || err.type)) || "";
              const msg = errCode && /popup|closed|blocked/i.test(String(errCode))
                ? "Google-Anmeldefenster wurde blockiert oder geschlossen."
                : formatGoogleOAuthError(400, { error: errCode, error_description: (err && err.message) || "" }, "authorization_code");
              finish(reject, new Error(msg));
            }
          });
          client.requestCode();
        });
        const tokRes = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: cid,
            client_secret: csec,
            redirect_uri: "postmessage",
            grant_type: "authorization_code"
          })
        });
        const tokData = await tokRes.json().catch(() => ({}));
        if (!tokRes.ok || !tokData.access_token) {
          throw new Error(formatGoogleOAuthError(tokRes.status, tokData, "authorization_code"));
        }
        let resolvedEmail = addr;
        try {
          const profRes = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
            headers: { Authorization: "Bearer " + tokData.access_token }
          });
          const prof = await profRes.json().catch(() => ({}));
          if (prof && prof.emailAddress) resolvedEmail = prof.emailAddress;
        } catch (_) {}
        const keepRefresh = String(
          tokData.refresh_token ||
          (prevCfg && prevCfg.clientId === cid ? prevCfg.refreshToken : "") ||
          ""
        );
        return await this.saveMailCloudConfig({
          email: resolvedEmail,
          provider: "gmail",
          providerId: "gmail",
          providerName: "Gmail",
          imapHost: "imap.gmail.com",
          imapPort: 993,
          smtpHost: "smtp.gmail.com",
          smtpPort: 465,
          clientId: cid,
          clientSecret: csec,
          refreshToken: keepRefresh,
          accessToken: String(tokData.access_token || ""),
          expiresAt: Date.now() + Number(tokData.expires_in || 3600) * 1000,
          connected: true,
          connectedAt: Date.now()
        });
      }
      const tokenResp = await new Promise((resolve, reject) => {
        let settled = false;
        const finish = (fn, val) => {
          if (settled) return;
          settled = true;
          fn(val);
        };
        const client = g.accounts.oauth2.initTokenClient({
          client_id: cid,
          scope,
          prompt: "consent",
          callback: resp => {
            if (resp && resp.access_token) finish(resolve, resp);
            else if (resp && resp.error) finish(reject, new Error(formatGoogleOAuthError(400, resp, "authorization_code")));
            else finish(reject, new Error("Google-Anmeldung fehlgeschlagen."));
          },
          error_callback: err => {
            const errCode = (err && (err.error || err.type)) || "";
            const msg = errCode && /popup|closed|blocked/i.test(String(errCode))
              ? "Google-Anmeldefenster wurde blockiert oder geschlossen."
              : formatGoogleOAuthError(400, { error: errCode, error_description: (err && err.message) || "" }, "authorization_code");
            finish(reject, new Error(msg));
          }
        });
        client.requestAccessToken();
      });
      let resolvedEmail = addr;
      try {
        const profRes = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
          headers: { Authorization: "Bearer " + tokenResp.access_token }
        });
        const prof = await profRes.json().catch(() => ({}));
        if (prof && prof.emailAddress) resolvedEmail = prof.emailAddress;
      } catch (_) {}
      const keepRefresh = String((prevCfg && prevCfg.clientId === cid ? prevCfg.refreshToken : "") || "");
      return await this.saveMailCloudConfig({
        email: resolvedEmail,
        provider: "gmail",
        providerId: "gmail",
        providerName: "Gmail",
        imapHost: "imap.gmail.com",
        imapPort: 993,
        smtpHost: "smtp.gmail.com",
        smtpPort: 465,
        clientId: cid,
        clientSecret: csec,
        refreshToken: keepRefresh,
        accessToken: String(tokenResp.access_token || ""),
        expiresAt: Date.now() + Number(tokenResp.expires_in || 3600) * 1000,
        connected: true,
        connectedAt: Date.now()
      });
    },

    async ensureCloudMailAccessToken(forceRefresh) {
      const cfg = await this.loadMailCloudConfig(true);
      if (!cfg || !cfg.connected) {
        throw new Error("Kein Cloud-E-Mail-Konto verknüpft.");
      }
      if (!forceRefresh && cfg.accessToken && Number(cfg.expiresAt || 0) > Date.now() + 60000) {
        return cfg.accessToken;
      }
      if (cfg.refreshToken && cfg.clientId) {
        const { clientId: cid, clientSecret: csec, refreshToken: rt } = validateGoogleOAuthInputs({
          clientId: cfg.clientId,
          clientSecret: cfg.clientSecret,
          refreshToken: cfg.refreshToken,
          requireSecret: false
        });
        const params = {
          client_id: cid,
          refresh_token: rt,
          grant_type: "refresh_token"
        };
        if (csec) params.client_secret = csec;
        const res = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams(params)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.access_token) {
          throw new Error(formatGoogleOAuthError(res.status, data, "refresh_token"));
        }
        const nextExpires = Date.now() + Number(data.expires_in || 3600) * 1000;
        await this.saveMailCloudConfig({
          accessToken: data.access_token,
          expiresAt: nextExpires,
          connected: true
        });
        return data.access_token;
      }
      throw new Error("Cloud-Sitzung abgelaufen – bitte unter E-Mail-Konto verbinden erneuern (oder Client-Secret + Refresh-Token hinterlegen).");
    },

    async gmailCloudFetch(pathname, fetchOpts) {
      let token = await this.ensureCloudMailAccessToken(false);
      const run = async tk => {
        const opts = Object.assign({}, fetchOpts || {});
        opts.headers = Object.assign({ Authorization: "Bearer " + tk }, opts.headers || {});
        return await fetch("https://gmail.googleapis.com/gmail/v1/users/me" + pathname, opts);
      };
      let res = await run(token);
      if (res.status === 401) {
        token = await this.ensureCloudMailAccessToken(true);
        res = await run(token);
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error((data.error && data.error.message) || "Gmail-Cloud-Fehler");
        err.status = res.status;
        throw err;
      }
      return data;
    },

    async loadCloudMailTickets(label) {
      const cfg = await this.loadMailCloudConfig(false);
      const lbl = label || "INBOX";
      if (cfg && isImapCloudConfig(cfg)) {
        return await this.cloudMailGatewayFetch(`/tickets?label=${encodeURIComponent(lbl)}`, {}, cfg);
      }
      const extraTrash = (lbl === "TRASH" || lbl === "SPAM") ? "&includeSpamTrash=true" : "";
      const list = await this.gmailCloudFetch(`/messages?maxResults=25&labelIds=${encodeURIComponent(lbl)}${extraTrash}`);
      const ids = Array.isArray(list.messages) ? list.messages.map(m => m.id).filter(Boolean) : [];
      const tickets = [];
      const chunkSize = 6;
      for (let i = 0; i < ids.length; i += chunkSize) {
        const batch = ids.slice(i, i + chunkSize);
        const metas = await Promise.all(
          batch.map(id => this.gmailCloudFetch(`/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`).catch(() => null))
        );
        metas.forEach(full => {
          if (!full || !full.id) return;
          const headers = full.payload && full.payload.headers;
          const from = extractGmailHeader(headers, "From");
          const subject = extractGmailHeader(headers, "Subject");
          const snippet = full.snippet || "";
          const labels = Array.isArray(full.labelIds) ? full.labelIds : [];
          tickets.push({
            id: full.id,
            threadId: full.threadId,
            folderLabel: lbl,
            from,
            subject,
            date: extractGmailHeader(headers, "Date"),
            snippet,
            unread: labels.includes("UNREAD"),
            category: classifyMailMessage(from, subject, snippet, labels)
          });
        });
      }
      return { ok: true, email: (cfg && cfg.email) || "", tickets };
    },

    async loadCloudMailTicketDetail(id, label) {
      const cfg = await this.loadMailCloudConfig(false);
      if (cfg && isImapCloudConfig(cfg)) {
        const lbl = label || "INBOX";
        return await this.cloudMailGatewayFetch(`/ticket/${encodeURIComponent(id)}?label=${encodeURIComponent(lbl)}`, {}, cfg);
      }
      const full = await this.gmailCloudFetch(`/messages/${encodeURIComponent(id)}?format=full`);
      const headers = full.payload && full.payload.headers;
      let body = "";
      let html = "";
      const attachments = [];
      const walk = part => {
        if (!part) return;
        if (part.mimeType === "text/plain" && part.body && part.body.data) body += decodeBase64UrlUtf8(part.body.data);
        if (part.mimeType === "text/html" && part.body && part.body.data) html += decodeBase64UrlUtf8(part.body.data);
        if (part.filename) {
          attachments.push({
            name: part.filename,
            type: part.mimeType || "application/octet-stream",
            size: Number((part.body && part.body.size) || 0),
            attachmentId: String((part.body && part.body.attachmentId) || "")
          });
        }
        (Array.isArray(part.parts) ? part.parts : []).forEach(walk);
      };
      walk(full.payload);
      return {
        ok: true,
        ticket: {
          id: full.id,
          threadId: full.threadId,
          from: extractGmailHeader(headers, "From"),
          subject: extractGmailHeader(headers, "Subject"),
          date: extractGmailHeader(headers, "Date"),
          body: body || full.snippet || "",
          html,
          attachments
        }
      };
    },

    async fetchCloudMailAttachmentBlob(messageId, attachmentId, mimeType, label) {
      const cfg = await this.loadMailCloudConfig(false);
      if (cfg && isImapCloudConfig(cfg)) {
        const lbl = label || "INBOX";
        const res = await this.cloudMailGatewayFetch(
          `/attachment/${encodeURIComponent(messageId)}/${encodeURIComponent(attachmentId)}?label=${encodeURIComponent(lbl)}`,
          { rawResponse: true },
          cfg
        );
        return await res.blob();
      }
      const data = await this.gmailCloudFetch(`/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`);
      const bytes = decodeBase64UrlToUint8(data.data || "");
      return new Blob([bytes], { type: mimeType || "application/octet-stream" });
    },

    async sendCloudMailMessage({ to, subject, body, threadId, replyTo, fromName }) {
      const cfg = await this.loadMailCloudConfig(false);
      const toAddr = stripMimeBreaks(to);
      if (!toAddr || !toAddr.includes("@")) throw new Error("Gültige Empfänger-Adresse fehlt.");
      const replyToAddr = stripMimeBreaks(replyTo || "");
      const cleanFromName = stripMimeBreaks(fromName || "").replace(/["<>]/g, "").trim();
      if (cfg && isImapCloudConfig(cfg)) {
        const reqBody = { to: toAddr, subject, body, threadId };
        if (replyToAddr && replyToAddr.includes("@")) reqBody.replyTo = replyToAddr;
        if (cleanFromName) reqBody.fromName = cleanFromName;
        return await this.cloudMailGatewayFetch("/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reqBody)
        }, cfg);
      }
      const bodyB64 = encodeBase64Utf8(String(body || ""), false);
      const mimeHeaders = [
        `To: ${toAddr}`,
        `Subject: ${encodeMimeSubjectB64(subject || "Kundenservice")}`
      ];
      if (replyToAddr && replyToAddr.includes("@")) {
        mimeHeaders.push(cleanFromName ? `Reply-To: ${encodeMimeSubjectB64(cleanFromName)} <${replyToAddr}>` : `Reply-To: ${replyToAddr}`);
      }
      mimeHeaders.push(
        "MIME-Version: 1.0",
        "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: base64",
        "",
        bodyB64
      );
      const mime = mimeHeaders.join("\r\n");
      const raw = encodeBase64Utf8(mime, true);
      const payload = { raw };
      if (threadId) payload.threadId = threadId;
      const out = await this.gmailCloudFetch("/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      return { ok: true, id: out.id || "" };
    },

    async sendMailViaConnectedChannel({ to, subject, body, threadId, replyTo, fromName }) {
      const toAddr = stripMimeBreaks(to);
      if (!toAddr || !toAddr.includes("@")) throw new Error("Gültige Empfänger-Adresse fehlt.");
      let cloudErrMsg = "";
      let connectedEmail = "";
      const cloudCfg = await this.loadMailCloudConfig(false).catch(() => null);
      if (cloudCfg && cloudCfg.connected) {
        connectedEmail = String(cloudCfg.email || cloudCfg.user || "").trim();
        try {
          const out = await this.sendCloudMailMessage({ to: toAddr, subject, body, threadId, replyTo, fromName });
          return {
            ok: true,
            id: (out && out.id) || "",
            channel: "cloud",
            connectedEmail,
            replyTo: stripMimeBreaks(replyTo || "")
          };
        } catch (err) {
          cloudErrMsg = String((err && err.message) || err || "");
        }
      }
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const tid = ctrl ? setTimeout(() => ctrl.abort(), 6000) : null;
      try {
        const localSt = await this.checkLocalMailServiceStatus().catch(() => null);
        const localEmail = String((localSt && localSt.email) || connectedEmail || "").trim();
        const res = await fetch(`${MAIL_SERVICE_URL}/api/mail/send`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl ? ctrl.signal : undefined,
          body: JSON.stringify({ to: toAddr, subject, body, threadId, replyTo, fromName })
        });
        if (tid) clearTimeout(tid);
        const out = await res.json().catch(() => ({}));
        if (res.ok && out.ok) {
          return {
            ok: true,
            id: out.id || "",
            channel: "local_backup",
            connectedEmail: localEmail,
            replyTo: stripMimeBreaks(replyTo || "")
          };
        }
        throw new Error(out.error || cloudErrMsg || "Kein aktiver E-Mail-Versandweg verfügbar. Bitte zuerst ein Postfach im E-Mail-Management verbinden.");
      } catch (localErr) {
        if (tid) clearTimeout(tid);
        throw new Error(cloudErrMsg || String((localErr && localErr.message) || localErr || "Kein E-Mail-Postfach verbunden (Cloud und lokaler Mail-Dienst nicht erreichbar)."));
      }
    },

    async trashCloudMailTicket(id, label) {
      const cfg = await this.loadMailCloudConfig(false);
      if (cfg && isImapCloudConfig(cfg)) {
        const lbl = label || "INBOX";
        return await this.cloudMailGatewayFetch(`/trash/${encodeURIComponent(id)}?label=${encodeURIComponent(lbl)}`, { method: "POST" }, cfg);
      }
      await this.gmailCloudFetch(`/messages/${encodeURIComponent(id)}/trash`, { method: "POST" });
      return { ok: true };
    },

    async emptyCloudMailTrash(fallbackIds) {
      const cfg = await this.loadMailCloudConfig(false);
      if (cfg && isImapCloudConfig(cfg)) {
        return await this.cloudMailGatewayFetch("/trash/empty", { method: "POST" }, cfg);
      }
      let ids = [];
      try {
        const list = await this.gmailCloudFetch("/messages?maxResults=500&labelIds=TRASH&includeSpamTrash=true");
        ids = Array.isArray(list.messages) ? list.messages.map(m => m.id).filter(Boolean) : [];
      } catch (err) {
        if (err && (err.status === 403 || /insufficient|scope|permission/i.test(String(err.message || err)))) {
          throw new Error("Für das endgültige Leeren des Gmail-Papierkorbs wird die erweiterte Berechtigung (https://mail.google.com/) benötigt. Bitte dein Google-Konto einmal kurz neu verbinden – danach funktioniert „Papierkorb endgültig leeren“ dauerhaft.");
        }
      }
      const mergedIds = Array.from(new Set([...ids, ...(Array.isArray(fallbackIds) ? fallbackIds.filter(Boolean) : [])]));
      if (!mergedIds.length) return { ok: true, deletedCount: 0 };
      try {
        for (let i = 0; i < mergedIds.length; i += 1000) {
          await this.gmailCloudFetch("/messages/batchDelete", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ids: mergedIds.slice(i, i + 1000) })
          });
        }
      } catch (err) {
        const msg = String((err && err.message) || err || "");
        if ((err && err.status === 403) || /insufficient|scope|permission/i.test(msg)) {
          throw new Error("Für das endgültige Leeren des Gmail-Papierkorbs wird die erweiterte Berechtigung (https://mail.google.com/) benötigt. Bitte dein Google-Konto einmal kurz neu verbinden – danach funktioniert „Papierkorb endgültig leeren“ dauerhaft.");
        }
        throw err;
      }
      return { ok: true, deletedCount: mergedIds.length };
    },

    async getCustomerEmailCopyPreference(customerUid, ticketId) {
      if (!init() || !customerUid || customerUid === "kundenservice") {
        return { enabled: false, email: "", customerName: "" };
      }
      let userCopy = null;
      let email = "";
      let customerName = "";
      try {
        const uDoc = await db.collection("users").doc(String(customerUid)).get();
        if (uDoc.exists) {
          const d = uDoc.data() || {};
          if (typeof d.kundenserviceEmailCopy === "boolean") userCopy = d.kundenserviceEmailCopy;
          email = String(d.email || "").trim();
          customerName = String(d.view_username || [d.firstName, d.lastName].filter(Boolean).join(" ") || "").trim();
        }
      } catch (_) {}

      let tkCopy = null;
      let tkEmail = "";
      let tkName = "";
      if (ticketId) {
        try {
          const tDoc = await db.collection("support_tickets").doc(String(ticketId)).get();
          if (tDoc.exists) {
            const td = tDoc.data() || {};
            if (typeof td.emailCopyEnabled === "boolean") tkCopy = td.emailCopyEnabled;
            tkEmail = String(td.customerEmail || "").trim();
            tkName = String(td.customerName || "").trim();
          }
        } catch (_) {}
      }

      const finalEmail = email || tkEmail;
      const enabledPref = userCopy !== null ? userCopy : !!tkCopy;
      return {
        enabled: !!(enabledPref && finalEmail && finalEmail.includes("@")),
        email: finalEmail,
        customerName: customerName || tkName || "Mitglied"
      };
    },

    async dispatchEmailOutboxItem(item) {
      if (!init() || !item || !item.id) return { ok: false, error: "Ungültiger Eintrag" };
      if (item.status === "sent") return { ok: true, id: item.gmailMessageId || "" };
      if (dispatchingOutboxIds.has(item.id)) return { ok: false, error: "Versand läuft bereits" };
      dispatchingOutboxIds.add(item.id);
      const ref = db.collection("email_outbox").doc(String(item.id));
      const FV = global.firebase.firestore.FieldValue;
      try {
        if (typeof db.runTransaction === "function") {
          const claimed = await db.runTransaction(async tx => {
            const snap = await tx.get(ref);
            if (!snap.exists) return true;
            const d = snap.data() || {};
            if (d.status !== "pending") return false;
            tx.set(ref, { status: "processing", lastAttemptAt: Date.now() }, { merge: true });
            return true;
          }).catch(() => true);
          if (!claimed) {
            return { ok: true, skipped: true };
          }
        }
        let sentResult = null;
        let usedChannel = "";
        let cloudErrMsg = "";

        const cloudCfg = await this.loadMailCloudConfig(false);
        if (cloudCfg && cloudCfg.connected) {
          try {
            sentResult = await this.sendCloudMailMessage({
              to: item.toEmail,
              subject: item.subject,
              body: item.body
            });
            usedChannel = "cloud";
          } catch (cloudErr) {
            cloudErrMsg = String((cloudErr && cloudErr.message) || cloudErr || "");
          }
        }

        if (!sentResult || !sentResult.ok) {
          const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
          const tid = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
          try {
            const res = await fetch(`${MAIL_SERVICE_URL}/api/mail/send`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: ctrl ? ctrl.signal : undefined,
              body: JSON.stringify({
                to: item.toEmail,
                subject: item.subject,
                body: item.body
              })
            });
            if (tid) clearTimeout(tid);
            const out = await res.json().catch(() => ({}));
            if (res.ok && out.ok) {
              sentResult = { ok: true, id: out.id || "" };
              usedChannel = "local_backup";
            } else {
              throw new Error(out.error || cloudErrMsg || "Kein aktiver E-Mail-Versandweg verfügbar");
            }
          } catch (localErr) {
            if (tid) clearTimeout(tid);
            throw new Error(cloudErrMsg || String((localErr && localErr.message) || localErr || "Mail-Dienst nicht erreichbar"));
          }
        }

        await ref.set({
          status: "sent",
          sentAt: Date.now(),
          deliveryChannel: usedChannel,
          gmailMessageId: String(sentResult.id || ""),
          errorMessage: "",
          attempts: FV.increment(1)
        }, { merge: true }).catch(() => {});

        if (item.customerUid && item.customerUid !== "kundenservice") {
          this.sendUserNotification(item.customerUid, {
            type: "email_copy_sent",
            senderUid: "kundenservice",
            senderName: item.staffLabel || "Kundenservice",
            title: "Nachricht auch per E-Mail gesendet",
            message: (item.ticketNumber ? `Ticket #${item.ticketNumber}: ` : "") + `Kopie wurde an ${item.toEmail} verschickt.`,
            source: "webtool",
            extraData: {
              chatId: String(item.chatId || ""),
              ticketId: String(item.ticketId || ""),
              ticketNumber: String(item.ticketNumber || ""),
              toEmail: String(item.toEmail || "")
            }
          }).catch(() => {});
        }
        return { ok: true, id: sentResult.id || "", channel: usedChannel };
      } catch (err) {
        const errMsg = String((err && err.message) || err || "Versand fehlgeschlagen");
        await ref.set({
          status: "pending",
          lastAttemptAt: Date.now(),
          errorMessage: errMsg,
          attempts: FV.increment(1)
        }, { merge: true }).catch(() => {});
        return { ok: false, error: errMsg };
      } finally {
        dispatchingOutboxIds.delete(item.id);
      }
    },

    async enqueueAndSendChatEmailCopy(params) {
      if (!init() || !params || !params.customerUid) return { enabled: false, queued: false, sent: false };
      const pref = await this.getCustomerEmailCopyPreference(params.customerUid, params.ticketId);
      if (!pref.enabled || !pref.email) return { enabled: false, queued: false, sent: false };

      const nowMs = Number(params.timestamp || Date.now());
      const staffLabel = params.staffLastName ? `Kundenservice (${params.staffLastName})` : (params.staffName || "Kundenservice");
      const ticketTag = params.ticketNumber ? `Ticket #${params.ticketNumber}` : "Kundenservice-Chat";
      const timeLabel = new Date(nowMs).toLocaleString("de-DE", {
        timeZone: "Europe/Berlin",
        day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
      });
      const lines = [
        `Hallo ${pref.customerName},`,
        "",
        `du hast eine neue Nachricht vom ${staffLabel} (${ticketTag} · ${timeLabel} Uhr MEZ):`,
        ""
      ];
      if (params.text && String(params.text).trim()) {
        lines.push(String(params.text).trim());
        lines.push("");
      }
      if (params.audioUrl) {
        lines.push(`Sprachnachricht anhören: ${params.audioUrl}`);
        lines.push("");
      } else if (Array.isArray(params.mediaUrls) && params.mediaUrls.length) {
        const label = params.mediaMime === "application/pdf" ? "PDF-Anhang" : "Medien-Anhang";
        lines.push(`${label}: ${params.mediaUrls[0]}`);
        lines.push("");
      }
      lines.push("—");
      lines.push("Hinweis: Diese automatische E-Mail-Kopie hast du in der FitnessKind App im Kundenservice-Chat-Menü aktiviert.");

      const outboxId = `eout_${nowMs}_${Math.floor(1000 + Math.random() * 9000)}`;
      const item = {
        id: outboxId,
        customerUid: String(params.customerUid),
        customerName: pref.customerName,
        toEmail: pref.email,
        chatId: String(params.chatId || ""),
        ticketId: String(params.ticketId || ""),
        ticketNumber: String(params.ticketNumber || ""),
        staffLabel,
        subject: `FitnessKind Kundenservice · ${ticketTag}`,
        previewText: String(params.previewText || params.text || "").trim().slice(0, 140),
        body: lines.join("\n"),
        status: "pending",
        createdAt: nowMs,
        sentAt: 0,
        lastAttemptAt: 0,
        attempts: 0,
        deliveryChannel: "",
        gmailMessageId: "",
        errorMessage: ""
      };
      await db.collection("email_outbox").doc(outboxId).set(item);
      const dispRes = await this.dispatchEmailOutboxItem(item);
      return {
        enabled: true,
        queued: true,
        sent: !!(dispRes && dispRes.ok),
        channel: (dispRes && dispRes.channel) || "",
        toEmail: pref.email,
        outboxId,
        error: (dispRes && dispRes.error) || ""
      };
    },

    subscribeEmailOutbox(onUpdate) {
      if (!init()) return () => {};
      const emitSnap = snap => {
        const rows = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          rows.push(Object.assign({}, d, { id: doc.id }));
        });
        rows.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
        if (typeof onUpdate === "function") onUpdate(rows);
      };
      let unsub = db.collection("email_outbox").orderBy("createdAt", "desc").limit(100)
        .onSnapshot(emitSnap, () => {
          unsub = db.collection("email_outbox").onSnapshot(emitSnap, () => {});
        });
      return () => { try { unsub(); } catch (_) {} };
    },

    async tryFlushPendingEmailOutbox() {
      if (!init() || !cachedPendingOutboxDocs.length) return;
      const cloudCfg = await this.loadMailCloudConfig(false);
      let canSend = !!(cloudCfg && cloudCfg.connected);
      if (!canSend) {
        const localSt = await this.checkLocalMailServiceStatus();
        canSend = !!(localSt && localSt.reachable && localSt.connected);
      }
      if (!canSend) return;
      for (const item of cachedPendingOutboxDocs.slice()) {
        if (item.status === "sent") continue;
        await this.dispatchEmailOutboxItem(item);
      }
    },

    startEmailOutboxAutoDispatcher() {
      if (!init()) return;
      this.stopEmailOutboxAutoDispatcher();
      this.loadMailCloudConfig(true).catch(() => {});
      unsubEmailOutboxDispatcher = db.collection("email_outbox")
        .where("status", "==", "pending")
        .onSnapshot(snap => {
          const list = [];
          snap.forEach(doc => list.push(Object.assign({}, doc.data() || {}, { id: doc.id })));
          list.sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));
          cachedPendingOutboxDocs = list;
          if (list.length) this.tryFlushPendingEmailOutbox().catch(() => {});
        }, () => {});
      emailOutboxRetryTimer = setInterval(() => {
        if (cachedPendingOutboxDocs.length) this.tryFlushPendingEmailOutbox().catch(() => {});
      }, 25000);
    },

    stopEmailOutboxAutoDispatcher() {
      if (unsubEmailOutboxDispatcher) {
        try { unsubEmailOutboxDispatcher(); } catch (_) {}
        unsubEmailOutboxDispatcher = null;
      }
      if (emailOutboxRetryTimer) {
        clearInterval(emailOutboxRetryTimer);
        emailOutboxRetryTimer = null;
      }
      cachedPendingOutboxDocs = [];
    },

    subscribeEmailTicketMeta(onUpdate) {
      const LS_KEY = "fk_webtool_email_ticket_meta_v1";
      const readLocal = () => {
        try { return JSON.parse(localStorage.getItem(LS_KEY) || "{}") || {}; } catch (_) { return {}; }
      };
      if (typeof onUpdate === "function") onUpdate(readLocal());
      if (!init()) return () => {};
      const unsub = db.collection("email_ticket_meta").onSnapshot(snap => {
        const merged = readLocal();
        snap.forEach(doc => {
          merged[doc.id] = Object.assign({}, merged[doc.id] || {}, doc.data() || {}, { id: doc.id });
        });
        try { localStorage.setItem(LS_KEY, JSON.stringify(merged)); } catch (_) {}
        if (typeof onUpdate === "function") onUpdate(merged);
      }, () => {});
      return () => { try { unsub(); } catch (_) {} };
    },

    async saveEmailTicketMeta(gmailId, updates) {
      if (!gmailId) return;
      const LS_KEY = "fk_webtool_email_ticket_meta_v1";
      const payload = Object.assign({}, updates || {}, { updatedAt: Date.now() });
      try {
        const cur = JSON.parse(localStorage.getItem(LS_KEY) || "{}") || {};
        cur[String(gmailId)] = Object.assign({}, cur[String(gmailId)] || {}, payload);
        localStorage.setItem(LS_KEY, JSON.stringify(cur));
      } catch (_) {}
      if (init()) {
        await db.collection("email_ticket_meta").doc(String(gmailId)).set(payload, { merge: true });
      }
    },

    // ================= WIEDERVORLAGEN (webtool_followups) =================

    subscribeFollowUps(onUpdate, onError) {
      const LS_KEY = "fk_webtool_followups_v1";
      const readLocal = () => {
        try {
          const arr = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
          return Array.isArray(arr) ? arr : [];
        } catch (_) {
          return [];
        }
      };
      const normalizeItem = (id, d) => {
        const raw = d || {};
        return {
          id: String(id || raw.id || ""),
          sourceType: String(raw.sourceType || "manuell"),
          sourceId: String(raw.sourceId || ""),
          sourceNumber: String(raw.sourceNumber || ""),
          sourceSubject: String(raw.sourceSubject || ""),
          customerName: String(raw.customerName || ""),
          customerEmail: String(raw.customerEmail || ""),
          customerUid: String(raw.customerUid || ""),
          assignee: String(raw.assignee || ""),
          reason: String(raw.reason || ""),
          dueAt: Number(raw.dueAt || 0),
          status: String(raw.status || "open") === "done" ? "done" : "open",
          doneAt: Number(raw.doneAt || 0),
          doneBy: String(raw.doneBy || ""),
          createdAt: Number(raw.createdAt || 0),
          createdBy: String(raw.createdBy || ""),
          updatedAt: Number(raw.updatedAt || 0)
        };
      };
      const localList = readLocal().map(it => normalizeItem(it.id, it));
      localList.sort((a, b) => Number(a.dueAt || 0) - Number(b.dueAt || 0));
      if (typeof onUpdate === "function") {
        onUpdate(localList, { source: "Lokaler Cache", syncedAt: Date.now(), error: null });
      }
      if (!init()) {
        const errMsg = lastError || "Cloud nicht verfügbar (lokaler Cache aktiv)";
        if (typeof onError === "function") onError(new Error(errMsg));
        return () => {};
      }
      const unsub = db.collection("webtool_followups").onSnapshot(snap => {
        const rows = [];
        snap.forEach(doc => rows.push(normalizeItem(doc.id, doc.data())));
        rows.sort((a, b) => Number(a.dueAt || 0) - Number(b.dueAt || 0));
        try { localStorage.setItem(LS_KEY, JSON.stringify(rows)); } catch (_) {}
        if (typeof onUpdate === "function") {
          onUpdate(rows, { source: "Cloud (webtool_followups)", syncedAt: Date.now(), error: null });
        }
      }, err => {
        const msg = String((err && err.message) || err || "Listener-Fehler (webtool_followups)");
        if (typeof onError === "function") onError(new Error(msg));
      });
      return () => { try { unsub(); } catch (_) {} };
    },

    async saveFollowUp(item) {
      const LS_KEY = "fk_webtool_followups_v1";
      const nowMs = Date.now();
      const raw = item || {};
      const id = String(raw.id || `fup_${nowMs}_${Math.floor(1000 + Math.random() * 9000)}`);
      const payload = {
        id,
        sourceType: String(raw.sourceType || "manuell").trim(),
        sourceId: String(raw.sourceId || "").trim(),
        sourceNumber: String(raw.sourceNumber || "").trim(),
        sourceSubject: String(raw.sourceSubject || "").trim(),
        customerName: String(raw.customerName || "").trim(),
        customerEmail: String(raw.customerEmail || "").trim(),
        customerUid: String(raw.customerUid || "").trim(),
        assignee: String(raw.assignee || "").trim(),
        reason: String(raw.reason || "").trim(),
        dueAt: Number(raw.dueAt || nowMs),
        status: String(raw.status || "open") === "done" ? "done" : "open",
        doneAt: Number(raw.doneAt || 0),
        doneBy: String(raw.doneBy || "").trim(),
        createdAt: Number(raw.createdAt || nowMs),
        createdBy: String(raw.createdBy || "").trim(),
        updatedAt: nowMs
      };
      try {
        const cur = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
        const arr = Array.isArray(cur) ? cur.filter(x => x && x.id !== id) : [];
        arr.push(payload);
        arr.sort((a, b) => Number(a.dueAt || 0) - Number(b.dueAt || 0));
        localStorage.setItem(LS_KEY, JSON.stringify(arr));
      } catch (_) {}
      if (!init()) {
        throw new Error(lastError || "Cloud nicht verfügbar (nur lokal zwischengespeichert)");
      }
      await db.collection("webtool_followups").doc(id).set(payload, { merge: true });
      return payload;
    },

    async updateFollowUp(id, patch) {
      const LS_KEY = "fk_webtool_followups_v1";
      if (!id) throw new Error("Wiedervorlagen-ID fehlt");
      const docId = String(id);
      const upd = Object.assign({}, patch || {}, { updatedAt: Date.now() });
      try {
        const cur = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
        if (Array.isArray(cur)) {
          const next = cur.map(x => (x && x.id === docId ? Object.assign({}, x, upd) : x));
          localStorage.setItem(LS_KEY, JSON.stringify(next));
        }
      } catch (_) {}
      if (!init()) {
        throw new Error(lastError || "Cloud nicht verfügbar (nur lokal aktualisiert)");
      }
      await db.collection("webtool_followups").doc(docId).set(upd, { merge: true });
      return Object.assign({ id: docId }, upd);
    },

    async deleteFollowUp(id) {
      const LS_KEY = "fk_webtool_followups_v1";
      if (!id) return false;
      const docId = String(id);
      try {
        const cur = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
        if (Array.isArray(cur)) {
          localStorage.setItem(LS_KEY, JSON.stringify(cur.filter(x => x && x.id !== docId)));
        }
      } catch (_) {}
      if (!init()) {
        throw new Error(lastError || "Cloud nicht verfügbar");
      }
      await db.collection("webtool_followups").doc(docId).delete();
      return true;
    },

    // ================= SYSTEM-MAIL-VORLAGEN (webtool_system_mail_templates) =================

    subscribeSystemMailTemplates(onUpdate, onError) {
      const LS_KEY = "fk_webtool_system_mail_templates_v1";
      const readLocal = () => {
        try {
          const arr = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
          return Array.isArray(arr) ? arr : [];
        } catch (_) {
          return [];
        }
      };
      const normalizeTpl = (id, d) => {
        const raw = d || {};
        return {
          id: String(id || raw.id || ""),
          name: String(raw.name || "Unbenannte Vorlage"),
          category: String(raw.category || "sonstiges"),
          active: typeof raw.active === "boolean" ? raw.active : true,
          fromName: String(raw.fromName || ""),
          fromAddress: String(raw.fromAddress || ""),
          subject: String(raw.subject || ""),
          body: String(raw.body || ""),
          updatedAt: Number(raw.updatedAt || 0),
          updatedBy: String(raw.updatedBy || ""),
          createdAt: Number(raw.createdAt || 0)
        };
      };
      const localList = readLocal().map(it => normalizeTpl(it.id, it));
      localList.sort((a, b) => String(a.name).localeCompare(String(b.name), "de"));
      if (typeof onUpdate === "function") {
        onUpdate(localList, { source: "Lokaler Cache", syncedAt: Date.now(), error: null });
      }
      if (!init()) {
        const errMsg = lastError || "Cloud nicht verfügbar (lokaler Cache aktiv)";
        if (typeof onError === "function") onError(new Error(errMsg));
        return () => {};
      }
      const unsub = db.collection("webtool_system_mail_templates").onSnapshot(snap => {
        const rows = [];
        snap.forEach(doc => rows.push(normalizeTpl(doc.id, doc.data())));
        rows.sort((a, b) => String(a.name).localeCompare(String(b.name), "de"));
        try { localStorage.setItem(LS_KEY, JSON.stringify(rows)); } catch (_) {}
        if (typeof onUpdate === "function") {
          onUpdate(rows, { source: "Cloud (webtool_system_mail_templates)", syncedAt: Date.now(), error: null });
        }
      }, err => {
        const msg = String((err && err.message) || err || "Listener-Fehler (webtool_system_mail_templates)");
        if (typeof onError === "function") onError(new Error(msg));
      });
      return () => { try { unsub(); } catch (_) {} };
    },

    async saveSystemMailTemplate(tpl) {
      const LS_KEY = "fk_webtool_system_mail_templates_v1";
      const nowMs = Date.now();
      const raw = tpl || {};
      const id = String(raw.id || `smt_${nowMs}_${Math.floor(1000 + Math.random() * 9000)}`);
      const payload = {
        id,
        name: String(raw.name || "Neue Vorlage").trim(),
        category: String(raw.category || "sonstiges").trim(),
        active: typeof raw.active === "boolean" ? raw.active : true,
        fromName: String(raw.fromName || "").trim(),
        fromAddress: String(raw.fromAddress || "").trim(),
        subject: String(raw.subject || "").trim(),
        body: String(raw.body || ""),
        updatedAt: nowMs,
        updatedBy: String(raw.updatedBy || "").trim(),
        createdAt: Number(raw.createdAt || nowMs)
      };
      try {
        const cur = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
        const arr = Array.isArray(cur) ? cur.filter(x => x && x.id !== id) : [];
        arr.push(payload);
        localStorage.setItem(LS_KEY, JSON.stringify(arr));
      } catch (_) {}
      if (!init()) {
        throw new Error(lastError || "Cloud nicht verfügbar (nur lokal zwischengespeichert)");
      }
      await db.collection("webtool_system_mail_templates").doc(id).set(payload, { merge: true });
      return payload;
    },

    async deleteSystemMailTemplate(id) {
      const LS_KEY = "fk_webtool_system_mail_templates_v1";
      if (!id) return false;
      const docId = String(id);
      try {
        const cur = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
        if (Array.isArray(cur)) {
          localStorage.setItem(LS_KEY, JSON.stringify(cur.filter(x => x && x.id !== docId)));
        }
      } catch (_) {}
      if (!init()) {
        throw new Error(lastError || "Cloud nicht verfügbar");
      }
      await db.collection("webtool_system_mail_templates").doc(docId).delete();
      return true;
    },

    // ================= EXPERIENCE (1:1 Schema zu FitnessKindV6) =================

    subscribeExperiencePosts(onUpdate, limitCount = 60, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error(lastError || "Cloud nicht verfügbar"));
        return () => {};
      }
      const mapPost = doc => {
        const d = doc.data() || {};
        const likedBy = Array.isArray(d.likedBy) ? d.likedBy.map(String) : [];
        const mediaUrls = Array.isArray(d.mediaUrls) && d.mediaUrls.length
          ? d.mediaUrls.map(String)
          : (d.mediaUrl ? [String(d.mediaUrl)] : []);
        return {
          id: doc.id,
          authorUid: String(d.authorUid || ""),
          authorName: String(d.authorName || "Mitglied"),
          studioName: String(d.studioName || ""),
          location: String(d.location || ""),
          type: String(d.type || "moment"),
          mediaType: String(d.mediaType || "image"),
          caption: String(d.caption || ""),
          mediaUrls,
          isAiGenerated: !!d.isAiGenerated,
          pollQuestion: String(d.pollQuestion || ""),
          pollOptions: Array.isArray(d.pollOptions) ? d.pollOptions.map(String) : [],
          pollVotes: d.pollVotes && typeof d.pollVotes === "object" ? d.pollVotes : {},
          taggedUids: Array.isArray(d.taggedUids) ? d.taggedUids.map(String) : [],
          taggedUsernames: Array.isArray(d.taggedUsernames) ? d.taggedUsernames.map(String) : [],
          timestamp: Number(d.timestamp || 0),
          likesCount: Number(d.likesCount != null ? d.likesCount : likedBy.length),
          commentsCount: Number(d.commentsCount || 0),
          likedBy
        };
      };
      return trackUnsub(
        db.collection("experience_posts")
          .orderBy("timestamp", "desc")
          .limit(Number(limitCount || 60))
          .onSnapshot(snap => {
            const list = [];
            snap.forEach(doc => list.push(mapPost(doc)));
            if (typeof onUpdate === "function") {
              onUpdate(list, { source: "Cloud (experience_posts)", syncedAt: Date.now(), error: null });
            }
          }, err => {
            console.warn("experience_posts:", err);
            if (typeof onError === "function") onError(err);
          })
      );
    },

    subscribeExperienceStories(onUpdate) {
      if (!init()) return () => {};
      return trackUnsub(
        db.collection("experience_stories")
          .orderBy("timestamp", "desc")
          .limit(120)
          .onSnapshot(snap => {
            const nowMs = Date.now();
            const allStories = [];
            snap.forEach(doc => {
              const d = doc.data() || {};
              allStories.push({
                id: doc.id,
                authorUid: String(d.authorUid || ""),
                authorName: String(d.authorName || "Mitglied"),
                authorPicUrl: String(d.authorPicUrl || "default"),
                studioName: String(d.studioName || ""),
                text: String(d.text || ""),
                mediaUrl: String(d.mediaUrl || ""),
                mediaType: String(d.mediaType || "image"),
                timestamp: Number(d.timestamp || 0),
                expiresAt: Number(d.expiresAt || 0),
                viewedBy: Array.isArray(d.viewedBy) ? d.viewedBy.map(String) : []
              });
            });
            const activeStories = allStories.filter(s => Number(s.expiresAt || 0) > nowMs);
            if (typeof onUpdate === "function") onUpdate({ activeStories, allStories });
          }, err => { console.warn("experience_stories:", err); })
      );
    },

    subscribeExperienceHighlights(uid, onUpdate) {
      if (!init() || !uid) return () => {};
      return trackUnsub(
        db.collection("experience_highlights")
          .where("authorUid", "==", String(uid))
          .limit(60)
          .onSnapshot(snap => {
            const items = [];
            snap.forEach(doc => {
              const d = doc.data() || {};
              items.push(Object.assign({}, d, { id: doc.id }));
            });
            items.sort((a, b) => Number(b.timestamp || b.createdAt || 0) - Number(a.timestamp || a.createdAt || 0));
            if (typeof onUpdate === "function") onUpdate(items);
          }, () => {})
      );
    },

    subscribeExperienceFollows(uid, onUpdate) {
      if (!init() || !uid) return () => {};
      const targetUid = String(uid);
      const followersSet = new Set();
      const followingSet = new Set();
      const emit = () => {
        if (typeof onUpdate === "function") {
          onUpdate({
            followersCount: followersSet.size,
            followingCount: followingSet.size,
            followerUids: Array.from(followersSet),
            followingUids: Array.from(followingSet)
          });
        }
      };
      const u1 = db.collection("experience_follows")
        .where("followingUid", "==", targetUid)
        .onSnapshot(snap => {
          followersSet.clear();
          snap.forEach(doc => {
            const d = doc.data() || {};
            if (d.followerUid) followersSet.add(String(d.followerUid));
          });
          emit();
        }, () => {});
      const u2 = db.collection("experience_follows")
        .where("followerUid", "==", targetUid)
        .onSnapshot(snap => {
          followingSet.clear();
          snap.forEach(doc => {
            const d = doc.data() || {};
            if (d.followingUid) followingSet.add(String(d.followingUid));
          });
          emit();
        }, () => {});
      return trackUnsub(() => {
        try { u1(); } catch (_) {}
        try { u2(); } catch (_) {}
      });
    },

    async toggleExperienceFollow(myUid, targetUid) {
      if (!init() || !myUid || !targetUid || myUid === targetUid) return { following: false };
      const docId = `${String(myUid)}_${String(targetUid)}`;
      const ref = db.collection("experience_follows").doc(docId);
      const snap = await ref.get();
      if (snap.exists) {
        await ref.delete();
        return { following: false };
      }
      await ref.set({
        followerUid: String(myUid),
        followingUid: String(targetUid),
        timestamp: Date.now()
      });
      return { following: true };
    },

    async toggleExperienceLike(postId, myUid) {
      if (!init() || !postId || !myUid) return null;
      const uidStr = String(myUid);
      const ref = db.collection("experience_posts").doc(String(postId));
      return db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        const d = snap.data() || {};
        const list = Array.isArray(d.likedBy) ? d.likedBy.map(String) : [];
        const idx = list.indexOf(uidStr);
        const liked = idx === -1;
        if (liked) list.push(uidStr);
        else list.splice(idx, 1);
        tx.update(ref, { likedBy: list, likesCount: list.length });
        return { liked, likesCount: list.length };
      });
    },

    async voteExperiencePoll(postId, myUid, optionIndex) {
      if (!init() || !postId || !myUid) return false;
      const ref = db.collection("experience_posts").doc(String(postId));
      await ref.set({ pollVotes: { [String(myUid)]: Number(optionIndex) } }, { merge: true });
      return true;
    },

    subscribeExperienceComments(postId, onUpdate, onError) {
      if (!postId) return () => {};
      if (!init()) {
        if (typeof onError === "function") onError(new Error(lastError || "Cloud nicht verfügbar"));
        return () => {};
      }
      const mapComment = doc => {
        const d = doc.data() || {};
        const likedBy = Array.isArray(d.likedBy) ? d.likedBy.map(String) : [];
        const reactions = d.reactions && typeof d.reactions === "object" ? d.reactions : {};
        const reactionsCount = Number(d.reactionsCount != null ? d.reactionsCount : Object.keys(reactions).length);
        return {
          id: doc.id,
          authorUid: String(d.authorUid || ""),
          authorName: String(d.authorName || "Mitglied"),
          authorIsInternal: !!d.authorIsInternal,
          text: String(d.text || ""),
          mediaType: String(d.mediaType || "none"),
          mediaUrl: String(d.mediaUrl || ""),
          stickerId: String(d.stickerId || ""),
          stickerLabel: String(d.stickerLabel || ""),
          audioDurationSec: Number(d.audioDurationSec || 0),
          parentCommentId: String(d.parentCommentId || ""),
          replyToName: String(d.replyToName || ""),
          likedBy,
          likesCount: Number(d.likesCount != null ? d.likesCount : likedBy.length),
          reactions,
          reactionsCount,
          repliesCount: Number(d.repliesCount || 0),
          reportedCount: Number(d.reportedCount || 0),
          timestamp: Number(d.timestamp || 0)
        };
      };
      return db.collection("experience_posts")
        .doc(String(postId))
        .collection("comments")
        .orderBy("timestamp", "asc")
        .limit(250)
        .onSnapshot(snap => {
          const list = [];
          snap.forEach(doc => list.push(mapComment(doc)));
          if (typeof onUpdate === "function") {
            onUpdate(list, { source: "Cloud (experience_posts/comments)", syncedAt: Date.now(), error: null });
          }
        }, err => {
          console.warn("experience_comments:", err);
          if (typeof onError === "function") onError(err);
        });
    },

    async addExperienceComment(postId, authorUidOrPayload, authorName, text) {
      if (!init() || !postId) throw new Error("Cloud nicht bereit");
      const payload = (authorUidOrPayload && typeof authorUidOrPayload === "object")
        ? authorUidOrPayload
        : { authorUid: authorUidOrPayload, authorName, text };
      const authorUid = String(payload.authorUid || "").trim();
      if (!authorUid) throw new Error("Nutzer-ID fehlt");
      const cleanText = String(payload.text || "").trim();
      const mediaType = String(payload.mediaType || "none").trim() || "none";
      const mediaUrl = String(payload.mediaUrl || "").trim();
      const stickerId = String(payload.stickerId || "").trim();
      const stickerLabel = String(payload.stickerLabel || "").trim();
      if (!cleanText && !mediaUrl && !stickerId) return null;

      const parentCommentId = String(payload.parentCommentId || "").trim();
      const nowMs = Number(payload.timestamp || Date.now());
      const docData = {
        authorUid,
        authorName: String(payload.authorName || "Mitglied").trim() || "Mitglied",
        authorIsInternal: !!payload.authorIsInternal,
        text: cleanText,
        mediaType,
        mediaUrl,
        stickerId,
        stickerLabel,
        audioDurationSec: Number(payload.audioDurationSec || 0),
        parentCommentId,
        replyToName: String(payload.replyToName || "").trim(),
        likedBy: [],
        likesCount: 0,
        reactions: {},
        reactionsCount: 0,
        repliesCount: 0,
        reportedCount: 0,
        timestamp: nowMs
      };
      const postRef = db.collection("experience_posts").doc(String(postId));
      const addedRef = await postRef.collection("comments").add(docData);
      const FV = global.firebase && global.firebase.firestore && global.firebase.firestore.FieldValue;
      if (FV && typeof FV.increment === "function") {
        postRef.set({ commentsCount: FV.increment(1) }, { merge: true }).catch(() => {});
        if (parentCommentId) {
          postRef.collection("comments").doc(parentCommentId).set({ repliesCount: FV.increment(1) }, { merge: true }).catch(() => {});
        }
      }
      return Object.assign({ id: addedRef.id }, docData);
    },

    async toggleExperienceCommentLike(postId, commentId, myUid) {
      if (!init() || !postId || !commentId || !myUid) return null;
      const uidStr = String(myUid);
      const ref = db.collection("experience_posts").doc(String(postId)).collection("comments").doc(String(commentId));
      return db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        const d = snap.data() || {};
        const list = Array.isArray(d.likedBy) ? d.likedBy.map(String) : [];
        const idx = list.indexOf(uidStr);
        const liked = idx === -1;
        if (liked) list.push(uidStr);
        else list.splice(idx, 1);
        tx.update(ref, { likedBy: list, likesCount: list.length });
        return { liked, likesCount: list.length, likedBy: list };
      });
    },

    async toggleExperienceCommentReaction(postId, commentId, myUid, emoji) {
      if (!init() || !postId || !commentId || !myUid || !emoji) return null;
      const uidStr = String(myUid);
      const em = String(emoji).trim();
      const ref = db.collection("experience_posts").doc(String(postId)).collection("comments").doc(String(commentId));
      return db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        const d = snap.data() || {};
        const reactions = Object.assign({}, d.reactions && typeof d.reactions === "object" ? d.reactions : {});
        if (reactions[uidStr] === em) {
          delete reactions[uidStr];
        } else {
          reactions[uidStr] = em;
        }
        const count = Object.keys(reactions).length;
        tx.update(ref, { reactions, reactionsCount: count });
        return { reactions, reactionsCount: count, mine: reactions[uidStr] || "" };
      });
    },

    async uploadExperienceCommentMedia(postId, uid, file, mediaKind) {
      if (!file || !postId) return "";
      const mime = String(file.type || "").toLowerCase();
      const readDataUrlFallback = () => new Promise((resolve, reject) => {
        if (file.size > 1.5 * 1024 * 1024) {
          return reject(new Error("Datei zu groß ohne Cloud Storage (max. 1,5 MB für lokalen Fallback)."));
        }
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ""));
        r.onerror = () => reject(new Error("Datei konnte nicht gelesen werden."));
        r.readAsDataURL(file);
      });
      if (!init() || !storage) return readDataUrlFallback();
      const isAudio = mediaKind === "audio" || mime.startsWith("audio/");
      const nameExt = (file.name && file.name.includes(".")) ? file.name.split(".").pop().toLowerCase() : "";
      const ext = isAudio
        ? (mime.includes("mp4") || mime.includes("m4a") || nameExt === "m4a" ? "m4a" : mime.includes("ogg") ? "ogg" : "webm")
        : (mime === "image/gif" || nameExt === "gif") ? "gif"
        : (mime === "image/png" || nameExt === "png") ? "png"
        : (mime === "image/webp" || nameExt === "webp") ? "webp" : "jpg";
      const safePost = String(postId).replace(/[^a-z0-9_-]/gi, "_");
      const safeUid = String(uid || "user").replace(/[^a-z0-9_-]/gi, "_");
      const storagePath = `experience_comments/${safePost}/${safeUid}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;
      const contentType = file.type || (isAudio ? (ext === "m4a" ? "audio/mp4" : "audio/webm") : (ext === "gif" ? "image/gif" : "image/jpeg"));
      try {
        const ref = storage.ref().child(storagePath);
        await ref.put(file, { contentType });
        return await ref.getDownloadURL();
      } catch (err) {
        if (file.size <= 1.5 * 1024 * 1024) {
          return readDataUrlFallback();
        }
        throw err;
      }
    },

    async reportExperienceComment(payload) {
      if (!init() || !payload || !payload.postId || !payload.commentId) throw new Error("Cloud nicht bereit");
      const nowMs = Date.now();
      const reportData = {
        postId: String(payload.postId),
        postAuthorName: String(payload.postAuthorName || ""),
        postCaption: String(payload.postCaption || "").slice(0, 160),
        commentId: String(payload.commentId),
        commentAuthorUid: String(payload.commentAuthorUid || ""),
        commentAuthorName: String(payload.commentAuthorName || "Mitglied"),
        commentText: String(payload.commentText || "").slice(0, 500),
        commentMediaType: String(payload.commentMediaType || "none"),
        commentMediaUrl: String(payload.commentMediaUrl || ""),
        reporterUid: String(payload.reporterUid || ""),
        reporterName: String(payload.reporterName || "Mitglied"),
        reason: String(payload.reason || "Unangemessener Inhalt"),
        note: String(payload.note || "").trim().slice(0, 300),
        status: "open",
        timestamp: nowMs,
        resolvedAt: 0,
        resolvedBy: ""
      };
      const added = await db.collection("experience_comment_reports").add(reportData);
      const FV = global.firebase && global.firebase.firestore && global.firebase.firestore.FieldValue;
      if (FV && typeof FV.increment === "function") {
        db.collection("experience_posts").doc(String(payload.postId))
          .collection("comments").doc(String(payload.commentId))
          .set({ reportedCount: FV.increment(1) }, { merge: true }).catch(() => {});
      }
      return Object.assign({ id: added.id }, reportData);
    },

    subscribeExperienceCommentReports(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error(lastError || "Cloud nicht verfügbar"));
        return () => {};
      }
      const unsub = db.collection("experience_comment_reports")
        .onSnapshot(snap => {
          const rows = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            rows.push(Object.assign({}, d, {
              id: doc.id,
              status: String(d.status || "open"),
              timestamp: Number(d.timestamp || 0)
            }));
          });
          rows.sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));
          if (typeof onUpdate === "function") {
            onUpdate(rows, { source: "Cloud (experience_comment_reports)", syncedAt: Date.now(), error: null });
          }
        }, err => {
          console.warn("experience_comment_reports:", err);
          if (typeof onError === "function") onError(err);
        });
      return () => { try { unsub(); } catch (_) {} };
    },

    async resolveExperienceCommentReport(reportId, status, resolvedBy, removeCommentOpts) {
      if (!init() || !reportId) throw new Error("Cloud nicht bereit");
      const nextStatus = status === "removed" ? "removed" : "resolved";
      if (nextStatus === "removed" && removeCommentOpts && removeCommentOpts.postId && removeCommentOpts.commentId) {
        const postRef = db.collection("experience_posts").doc(String(removeCommentOpts.postId));
        await postRef.collection("comments").doc(String(removeCommentOpts.commentId)).delete().catch(() => {});
        const FV = global.firebase && global.firebase.firestore && global.firebase.firestore.FieldValue;
        if (FV && typeof FV.increment === "function") {
          postRef.set({ commentsCount: FV.increment(-1) }, { merge: true }).catch(() => {});
        }
      }
      await db.collection("experience_comment_reports").doc(String(reportId)).set({
        status: nextStatus,
        resolvedAt: Date.now(),
        resolvedBy: String(resolvedBy || "Admin")
      }, { merge: true });
      return true;
    },

    async reportExperiencePost(postId, reporterUid, reporterName, reason) {
      if (!init() || !postId) return false;
      await db.collection("experience_reports").add({
        postId: String(postId),
        reporterUid: String(reporterUid || ""),
        reporterName: String(reporterName || ""),
        reason: String(reason || "Gemeldet"),
        timestamp: Date.now()
      });
      return true;
    },

    subscribeFirstPostAlert(subscriberUid, targetUid, onUpdate) {
      if (!init() || !subscriberUid || !targetUid) return () => {};
      return trackUnsub(
        db.collection("experience_post_alerts")
          .doc(`${String(subscriberUid)}_${String(targetUid)}`)
          .onSnapshot(snap => {
            const active = !!(snap.exists && snap.data() && snap.data().active);
            if (typeof onUpdate === "function") onUpdate(active);
          }, () => {})
      );
    },

    async toggleFirstPostAlert(subscriberUid, targetUid, targetName, active) {
      if (!init() || !subscriberUid || !targetUid) return false;
      const docId = `${String(subscriberUid)}_${String(targetUid)}`;
      await db.collection("experience_post_alerts").doc(docId).set({
        subscriberUid: String(subscriberUid),
        targetUid: String(targetUid),
        targetName: String(targetName || ""),
        active: !!active,
        updatedAt: Date.now()
      });
      return !!active;
    },

    async uploadExperienceMedia(bucketPrefix, uid, file) {
      if (!file) return "";
      const readDataUrlFallback = () => new Promise((resolve, reject) => {
        if (file.size > 1.5 * 1024 * 1024 || !(file.type || "").startsWith("image/")) {
          return reject(new Error("Datei zu groß ohne Cloud Storage (max. 1,5 MB für Offline-Fallback)."));
        }
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ""));
        r.onerror = () => reject(new Error("Datei konnte nicht gelesen werden."));
        r.readAsDataURL(file);
      });
      if (!init() || !storage) return readDataUrlFallback();
      const mime = String(file.type || "").toLowerCase();
      const nameExt = (file.name && file.name.includes(".")) ? file.name.split(".").pop().toLowerCase() : "";
      const ext = mime.startsWith("video/")
        ? (mime.includes("webm") ? "webm" : (mime.includes("quicktime") || nameExt === "mov") ? "mov" : "mp4")
        : (mime === "image/gif" || nameExt === "gif") ? "gif"
        : (mime === "image/png" || nameExt === "png") ? "png" : "jpg";
      const safePrefix = String(bucketPrefix || "exp_post").replace(/[^a-z0-9_-]/gi, "_");
      const safeUid = String(uid || "user").replace(/[^a-z0-9_-]/gi, "_");
      const storagePath = `chat_media/${safePrefix}_${safeUid}/${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;
      try {
        const ref = storage.ref().child(storagePath);
        await ref.put(file, { contentType: file.type || (ext === "mp4" ? "video/mp4" : "image/jpeg") });
        return await ref.getDownloadURL();
      } catch (err) {
        if ((file.type || "").startsWith("image/") && file.size <= 1.5 * 1024 * 1024) {
          return readDataUrlFallback();
        }
        throw err;
      }
    },

    async createExperiencePost(payload) {
      if (!init() || !payload || !payload.authorUid) throw new Error("Cloud nicht bereit");
      const nowMs = Date.now();
      const authorUid = String(payload.authorUid);
      const authorName = String(payload.authorName || "Mitglied");
      const postData = {
        authorUid,
        authorName,
        studioName: String(payload.studioName || ""),
        location: String(payload.location || ""),
        type: String(payload.type || "moment"),
        mediaType: String(payload.mediaType || "image"),
        caption: String(payload.caption || ""),
        mediaUrls: Array.isArray(payload.mediaUrls) ? payload.mediaUrls.map(String) : [],
        isAiGenerated: !!payload.isAiGenerated,
        pollQuestion: String(payload.pollQuestion || ""),
        pollOptions: Array.isArray(payload.pollOptions) ? payload.pollOptions.map(String) : [],
        pollVotes: {},
        taggedUids: Array.isArray(payload.taggedUids) ? payload.taggedUids.map(String) : [],
        taggedUsernames: Array.isArray(payload.taggedUsernames) ? payload.taggedUsernames.map(String) : [],
        timestamp: nowMs,
        likesCount: 0,
        likedBy: []
      };
      const addedRef = await db.collection("experience_posts").add(postData);

      try {
        const alertSnap = await db.collection("experience_post_alerts")
          .where("targetUid", "==", authorUid)
          .where("active", "==", true)
          .get();
        for (const alertDoc of alertSnap.docs) {
          const ad = alertDoc.data() || {};
          const subscriberUid = String(ad.subscriberUid || "").trim();
          if (!subscriberUid) continue;
          await this.sendUserNotification(subscriberUid, {
            type: "EXPERIENCE_FIRST_POST",
            senderUid: authorUid,
            senderName: authorName,
            title: `Neuer Beitrag von ${authorName}`,
            message: `${authorName} hat den ersten Beitrag in Experience gepostet.`,
            source: "webapp",
            extraData: { postId: addedRef.id, authorUid }
          }).catch(() => {});
          await alertDoc.ref.update({ active: false }).catch(() => {});
        }
      } catch (_) {}

      return Object.assign({ id: addedRef.id }, postData);
    },

    async createExperienceStory(payload) {
      if (!init() || !payload || !payload.authorUid) throw new Error("Cloud nicht bereit");
      const nowMs = Date.now();
      const data = {
        authorUid: String(payload.authorUid),
        authorName: String(payload.authorName || "Mitglied"),
        authorPicUrl: String(payload.authorPicUrl || "default"),
        studioName: String(payload.studioName || ""),
        text: String(payload.text || ""),
        mediaUrl: String(payload.mediaUrl || ""),
        mediaType: String(payload.mediaType || "image"),
        timestamp: nowMs,
        expiresAt: nowMs + 24 * 60 * 60 * 1000,
        viewedBy: []
      };
      const added = await db.collection("experience_stories").add(data);
      return Object.assign({ id: added.id }, data);
    },

    async deleteExperienceStory(storyId) {
      if (!init() || !storyId) return false;
      await db.collection("experience_stories").doc(String(storyId)).delete();
      return true;
    },

    async markExperienceStoryViewed(storyId, viewerUid) {
      if (!init() || !storyId || !viewerUid) return;
      const ref = db.collection("experience_stories").doc(String(storyId));
      try {
        await ref.update({
          viewedBy: firebase.firestore.FieldValue.arrayUnion(String(viewerUid))
        });
      } catch (_) {}
    },

    async setKundenserviceEmailCopy(uid, enabled, email) {
      if (!init() || !uid) return false;
      const on = !!enabled;
      const cleanEmail = String(email || "").trim();
      await this.updateUserProfile(uid, { kundenserviceEmailCopy: on });
      try {
        const snap = await db.collection("support_tickets")
          .where("customerUid", "==", String(uid))
          .get();
        for (const doc of snap.docs) {
          const d = doc.data() || {};
          if (String(d.status || "").toLowerCase() !== "erledigt") {
            const patch = { emailCopyEnabled: on };
            if (cleanEmail) patch.customerEmail = cleanEmail;
            await doc.ref.set(patch, { merge: true }).catch(() => {});
          }
        }
      } catch (_) {}
      return true;
    },

    // =========================================================================
    // ZUGANGSKONTROLLE: BACKUP-CHIP, RFID-DREHKREUZE, HEARTBEAT & LIVE-HISTORIE
    // =========================================================================
    normalizeChipUid(raw) {
      return String(raw == null ? "" : raw)
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");
    },

    maskChipUid(raw) {
      const norm = this.normalizeChipUid(raw);
      if (!norm) return "—";
      if (norm.length <= 4) return "****";
      return "****" + norm.slice(-4);
    },

    evaluateTurnstileOnline(turnstile, nowMs) {
      const t = turnstile || {};
      const now = Number(nowMs || Date.now());
      const hb = Number(t.lastHeartbeatAt || 0);
      const intervalSec = Math.max(10, Number(t.heartbeatIntervalSec || 30));
      const staleThresholdMs = Math.max(90, Math.round(intervalSec * 2.5)) * 1000;
      const err = String(t.lastError || "").trim();
      if (t.enabled === false) {
        return { online: false, state: "disabled", reason: "Deaktiviert", ageSec: hb > 0 ? Math.floor((now - hb) / 1000) : null };
      }
      if (err) {
        return { online: false, state: "error", reason: err, ageSec: hb > 0 ? Math.floor((now - hb) / 1000) : null };
      }
      if (!hb || hb <= 0) {
        return { online: false, state: "offline", reason: "Noch kein Heartbeat empfangen", ageSec: null };
      }
      const ageMs = Math.max(0, now - hb);
      if (ageMs > staleThresholdMs) {
        return {
          online: false,
          state: "offline",
          reason: `Heartbeat abgelaufen (${Math.floor(ageMs / 1000)} Sek. alt, Limit ${Math.round(staleThresholdMs / 1000)} Sek.)`,
          ageSec: Math.floor(ageMs / 1000)
        };
      }
      return { online: true, state: "online", reason: "Heartbeat aktiv", ageSec: Math.floor(ageMs / 1000) };
    },

    async checkChipUidDuplicate(chipUid, excludeCollection, excludeDocId) {
      const norm = this.normalizeChipUid(chipUid);
      if (!norm) return { duplicate: false };
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const [userSnap, adminSnap] = await Promise.all([
        db.collection("users").where("chipUidNormalized", "==", norm).limit(5).get(),
        db.collection("webtool_admins").where("chipUidNormalized", "==", norm).limit(5).get()
      ]);
      for (const doc of userSnap.docs) {
        if (excludeCollection === "users" && String(doc.id) === String(excludeDocId || "")) continue;
        const d = doc.data() || {};
        const name = [d.firstName, d.lastName].filter(Boolean).join(" ").trim() || d.view_username || d.save_username || doc.id;
        return { duplicate: true, ownerCollection: "users", ownerDocId: doc.id, ownerName: name, ownerType: "Kunde" };
      }
      for (const doc of adminSnap.docs) {
        if (excludeCollection === "webtool_admins" && String(doc.id) === String(excludeDocId || "")) continue;
        const d = doc.data() || {};
        const name = [d.firstName, d.lastName].filter(Boolean).join(" ").trim() || d.view_username || d.save_username || doc.id;
        return { duplicate: true, ownerCollection: "webtool_admins", ownerDocId: doc.id, ownerName: name, ownerType: "Intern" };
      }
      return { duplicate: false };
    },

    async saveUserChipCredential(opts) {
      const o = opts || {};
      const actorRole = String(o.actorRole || "").toLowerCase();
      if (actorRole === "staff") {
        throw new Error("Zugriff verweigert: Chip-Kennungen dürfen nur von Admins bearbeitet werden.");
      }
      const collectionName = o.collectionName === "webtool_admins" ? "webtool_admins" : "users";
      const docId = String(o.docId || "").trim();
      if (!docId) throw new Error("Nutzer-ID fehlt.");
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");

      const rawUid = String(o.chipUid || "").trim();
      const normUid = this.normalizeChipUid(rawUid);
      const chipType = o.chipType === "wristband" ? "wristband" : "card";
      const requestedStatus = String(o.chipStatus || (normUid ? "active" : "none")).toLowerCase();
      const chipStatus = !normUid ? "none" : (requestedStatus === "blocked" ? "blocked" : "active");
      const chipNote = String(o.chipNote || "").trim().slice(0, 200);
      const actorName = String(o.actorName || "Admin").trim();
      const actorUid = String(o.actorUid || "webtool_admin").trim();
      const nowMs = Date.now();

      if (normUid) {
        const dup = await this.checkChipUidDuplicate(normUid, collectionName, docId);
        if (dup.duplicate) {
          throw new Error(`Doppelte Chip-Kennung verhindert: bereits vergeben an ${dup.ownerName} (${dup.ownerType}).`);
        }
      }

      const ref = db.collection(collectionName).doc(docId);
      const prevSnap = await ref.get().catch(() => null);
      const prev = prevSnap && prevSnap.exists ? (prevSnap.data() || {}) : {};
      const prevNorm = String(prev.chipUidNormalized || this.normalizeChipUid(prev.chipUid || ""));
      const prevStatus = String(prev.chipStatus || (prevNorm ? "active" : "none"));

      let action = "updated";
      if (!prevNorm && normUid) action = "assigned";
      else if (prevNorm && !normUid) action = "removed";
      else if (prevStatus !== "blocked" && chipStatus === "blocked") action = "blocked";
      else if (prevStatus === "blocked" && chipStatus === "active") action = "unblocked";
      else if (prevNorm !== normUid) action = "changed";

      const patch = {
        chipUid: normUid ? rawUid : "",
        chipUidNormalized: normUid,
        chipType: normUid ? chipType : "",
        chipStatus: chipStatus,
        chipNote: chipNote,
        chipUpdatedAt: nowMs,
        chipUpdatedBy: actorName
      };
      await ref.set(patch, { merge: true });

      const auditEntry = {
        timestamp: nowMs,
        action: action,
        targetCollection: collectionName,
        targetUserType: collectionName === "webtool_admins" ? "intern" : "kunde",
        targetDocId: docId,
        targetName: String(o.userName || prev.view_username || docId),
        actorUid: actorUid,
        actorName: actorName,
        previousChipMasked: this.maskChipUid(prevNorm),
        newChipMasked: this.maskChipUid(normUid),
        chipType: normUid ? chipType : "",
        previousStatus: prevStatus,
        newStatus: chipStatus,
        reason: String(o.reason || chipNote || "").trim()
      };
      await db.collection("access_chip_audit").add(auditEntry);
      return Object.assign({ ok: true, action }, patch, { auditEntry });
    },

    subscribeChipAuditLogs(onUpdate, onError, limitCount = 80) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("access_chip_audit")
        .orderBy("timestamp", "desc")
        .limit(limitCount)
        .onSnapshot(
          snap => {
            const list = snap.docs.map(doc => Object.assign({ id: doc.id }, doc.data() || {}));
            onUpdate(list, { source: "Cloud (access_chip_audit)", syncedAt: Date.now() });
          },
          err => { if (typeof onError === "function") onError(err); }
        );
      return trackUnsub(unsub);
    },

    subscribeTurnstiles(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("access_turnstiles")
        .orderBy("studio", "asc")
        .onSnapshot(
          snap => {
            const list = snap.docs.map(doc => {
              const d = doc.data() || {};
              return {
                id: doc.id,
                studio: String(d.studio || "Bergheim"),
                name: String(d.name || "Drehkreuz 1"),
                entrance: String(d.entrance || "Haupteingang"),
                vendorId: String(d.vendorId || "generic_rfid"),
                vendorLabel: String(d.vendorLabel || "Universelles RFID-System"),
                protocol: String(d.protocol || "RFID / NFC"),
                connectionMode: String(d.connectionMode || "rest_webhook"),
                endpointUrl: String(d.endpointUrl || ""),
                readerPort: String(d.readerPort || ""),
                heartbeatIntervalSec: Math.max(10, Number(d.heartbeatIntervalSec || 30)),
                lastHeartbeatAt: Number(d.lastHeartbeatAt || 0),
                lastHeartbeatSource: String(d.lastHeartbeatSource || ""),
                lastLatencyMs: Number(d.lastLatencyMs || 0),
                lastError: String(d.lastError || ""),
                firmware: String(d.firmware || ""),
                enabled: d.enabled !== false,
                notes: String(d.notes || ""),
                updatedAt: Number(d.updatedAt || 0),
                updatedBy: String(d.updatedBy || "")
              };
            });
            onUpdate(list, { source: "Cloud (access_turnstiles)", syncedAt: Date.now() });
          },
          err => { if (typeof onError === "function") onError(err); }
        );
      return trackUnsub(unsub);
    },

    async saveTurnstile(payload) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const p = payload || {};
      const nowMs = Date.now();
      const docData = {
        studio: String(p.studio || "Bergheim").trim(),
        name: String(p.name || "Drehkreuz 1").trim(),
        entrance: String(p.entrance || "Haupteingang").trim(),
        vendorId: String(p.vendorId || "generic_rfid").trim(),
        vendorLabel: String(p.vendorLabel || "Universelles RFID-System").trim(),
        protocol: String(p.protocol || "RFID / NFC").trim(),
        connectionMode: String(p.connectionMode || "rest_webhook").trim(),
        endpointUrl: String(p.endpointUrl || "").trim(),
        readerPort: String(p.readerPort || "").trim(),
        heartbeatIntervalSec: Math.max(10, Math.min(600, Number(p.heartbeatIntervalSec || 30))),
        enabled: p.enabled !== false,
        notes: String(p.notes || "").trim(),
        updatedAt: nowMs,
        updatedBy: String(p.updatedBy || "Admin").trim()
      };
      if (p.id) {
        await db.collection("access_turnstiles").doc(String(p.id)).set(docData, { merge: true });
        return Object.assign({ id: String(p.id) }, docData);
      }
      docData.lastHeartbeatAt = 0;
      docData.lastError = "";
      docData.createdAt = nowMs;
      const added = await db.collection("access_turnstiles").add(docData);
      return Object.assign({ id: added.id }, docData);
    },

    async deleteTurnstile(id) {
      if (!init() || !id) return false;
      await db.collection("access_turnstiles").doc(String(id)).delete();
      return true;
    },

    async sendTurnstileHeartbeat(turnstileId, info) {
      if (!init() || !turnstileId) throw new Error("Drehkreuz-ID oder Cloud fehlt.");
      const i = info || {};
      const nowMs = Date.now();
      const ok = !!i.ok;
      const patch = ok
        ? {
            lastHeartbeatAt: nowMs,
            lastHeartbeatSource: String(i.source || "heartbeat"),
            lastLatencyMs: Math.max(0, Number(i.latencyMs || 0)),
            firmware: String(i.firmware || ""),
            lastError: "",
            updatedAt: nowMs
          }
        : {
            lastError: String(i.errorMsg || "Verbindung zum Drehkreuz fehlgeschlagen"),
            lastHeartbeatSource: String(i.source || "connection_test"),
            updatedAt: nowMs
          };
      await db.collection("access_turnstiles").doc(String(turnstileId)).set(patch, { merge: true });
      return Object.assign({ id: String(turnstileId), ok }, patch);
    },

    async verifyAndRecordAccessCheckIn(opts) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const o = opts || {};
      const nowMs = Date.now();
      const method = (o.method === "chip" || o.method === "manual") ? o.method : "qr";
      const tokenRaw = String(o.tokenOrUid || "").trim();
      const studio = String(o.studio || "Bergheim").trim();
      const turnstileId = String(o.turnstileId || "").trim();
      let turnstileName = String(o.turnstileName || "").trim() || (method === "chip" ? "RFID-Leser" : "QR-Drehkreuz");
      let entrance = String(o.entrance || "Haupteingang").trim();

      let turnstileObj = null;
      if (turnstileId) {
        const tSnap = await db.collection("access_turnstiles").doc(turnstileId).get().catch(() => null);
        if (tSnap && tSnap.exists) {
          turnstileObj = Object.assign({ id: tSnap.id }, tSnap.data() || {});
          turnstileName = turnstileObj.name || turnstileName;
          entrance = turnstileObj.entrance || entrance;
        }
      }

      // Nutzer in users + webtool_admins suchen
      let matchedUser = null;
      let matchedType = "unbekannt";
      let matchedCollection = "";

      if (method === "chip") {
        const norm = this.normalizeChipUid(tokenRaw);
        if (norm) {
          const [uSnap, aSnap] = await Promise.all([
            db.collection("users").where("chipUidNormalized", "==", norm).limit(1).get(),
            db.collection("webtool_admins").where("chipUidNormalized", "==", norm).limit(1).get()
          ]);
          if (!uSnap.empty) {
            matchedUser = mapFirestoreUser(uSnap.docs[0].id, uSnap.docs[0].data());
            matchedType = "kunde";
            matchedCollection = "users";
          } else if (!aSnap.empty) {
            matchedUser = mapWebToolAdminDoc(aSnap.docs[0].id, aSnap.docs[0].data());
            matchedType = "intern";
            matchedCollection = "webtool_admins";
          }
        }
      } else if (method === "qr") {
        if (tokenRaw) {
          const [uSnap, aSnap] = await Promise.all([
            db.collection("users").where("checkInQrCode", "==", tokenRaw).limit(1).get(),
            db.collection("webtool_admins").where("checkInQrCode", "==", tokenRaw).limit(1).get()
          ]);
          if (!uSnap.empty) {
            matchedUser = mapFirestoreUser(uSnap.docs[0].id, uSnap.docs[0].data());
            matchedType = "kunde";
            matchedCollection = "users";
          } else if (!aSnap.empty) {
            matchedUser = mapWebToolAdminDoc(aSnap.docs[0].id, aSnap.docs[0].data());
            matchedType = "intern";
            matchedCollection = "webtool_admins";
          } else {
            // Fallback: direkter UID-Abgleich bei manuellem QR-Token-Test (FK-CHECKIN:<studio>:<uid>)
            const uDoc = await db.collection("users").doc(tokenRaw).get().catch(() => null);
            if (uDoc && uDoc.exists) {
              matchedUser = mapFirestoreUser(uDoc.id, uDoc.data());
              matchedType = "kunde";
              matchedCollection = "users";
            } else {
              const aDoc = await db.collection("webtool_admins").doc(tokenRaw).get().catch(() => null);
              if (aDoc && aDoc.exists) {
                matchedUser = mapWebToolAdminDoc(aDoc.id, aDoc.data());
                matchedType = "intern";
                matchedCollection = "webtool_admins";
              }
            }
          }
        }
      } else if (method === "manual" && tokenRaw) {
        const uDoc = await db.collection("users").doc(tokenRaw).get().catch(() => null);
        if (uDoc && uDoc.exists) {
          matchedUser = mapFirestoreUser(uDoc.id, uDoc.data());
          matchedType = "kunde";
          matchedCollection = "users";
        } else {
          const aDoc = await db.collection("webtool_admins").doc(tokenRaw).get().catch(() => null);
          if (aDoc && aDoc.exists) {
            matchedUser = mapWebToolAdminDoc(aDoc.id, aDoc.data());
            matchedType = "intern";
            matchedCollection = "webtool_admins";
          }
        }
      }

      let result = "allowed";
      let reason = method === "chip" ? "Zugang erlaubt (Backup-Chip)" : (method === "qr" ? "Zugang erlaubt (QR-Code)" : "Zugang erlaubt (Manuell)");

      if (o.requireOnlineTurnstile && turnstileObj) {
        const st = this.evaluateTurnstileOnline(turnstileObj, nowMs);
        if (!st.online) {
          result = "denied";
          reason = `Drehkreuz offline: ${st.reason}`;
        }
      }
      if (result === "allowed" && !matchedUser) {
        result = "denied";
        reason = method === "chip" ? "Unbekannte Chip-Kennung" : (method === "qr" ? "Ungültiger oder abgelaufener QR-Code" : "Nutzer nicht gefunden");
      } else if (result === "allowed" && matchedUser.isBlocked) {
        result = "denied";
        reason = "Nutzerkonto ist gesperrt";
      } else if (result === "allowed" && method === "chip" && matchedUser.chipStatus === "blocked") {
        result = "denied";
        reason = "Backup-Chip ist gesperrt";
      }

      const userName = matchedUser
        ? ([matchedUser.firstName, matchedUser.lastName].filter(Boolean).join(" ").trim() || matchedUser.profileName || matchedUser.view_username || matchedUser.save_username || matchedUser.uid)
        : "Unbekannt";
      const studioPhotoUrl = matchedUser
        ? (matchedUser.internalPhotoUrl || (matchedUser.profilePicUrl && matchedUser.profilePicUrl !== "default" ? matchedUser.profilePicUrl : ""))
        : "";
      const credHint = method === "chip"
        ? this.maskChipUid(tokenRaw)
        : (method === "qr" ? "QR-Code" : `Manuell (${String(o.actorName || "Admin")})`);

      let checkInDocId = "";
      if (result === "allowed" && matchedUser) {
        if (matchedCollection === "users") {
          checkInDocId = await this.checkIn(matchedUser.docId || matchedUser.uid, studio, {
            method,
            turnstileId,
            turnstileName,
            entrance,
            reason,
            userName,
            studioPhotoUrl,
            chipType: matchedUser.chipType || "",
            credentialHint: credHint,
            skipAccessEventLog: true
          });
        } else if (matchedCollection === "webtool_admins") {
          await db.collection("webtool_admins").doc(matchedUser.docId || matchedUser.uid).set({
            lastCheckIn: nowMs,
            currentStudio: studio
          }, { merge: true }).catch(() => {});
        }
      }

      const eventPayload = {
        timestamp: nowMs,
        studio: studio,
        turnstileId: turnstileId,
        turnstileName: turnstileName,
        entrance: entrance,
        method: method,
        result: result,
        reason: reason,
        userType: matchedType,
        userUid: matchedUser ? String(matchedUser.uid || matchedUser.docId) : "",
        userDocId: matchedUser ? String(matchedUser.docId || matchedUser.uid) : "",
        userName: userName,
        studioPhotoUrl: studioPhotoUrl,
        chipType: method === "chip" ? String((matchedUser && matchedUser.chipType) || "") : "",
        credentialHint: credHint,
        checkInDocId: checkInDocId
      };
      const evRef = await db.collection("access_checkin_events").add(eventPayload);
      return Object.assign({ id: evRef.id }, eventPayload);
    },

    subscribeAccessCheckInEvents(onUpdate, onError, limitCount = 150) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("access_checkin_events")
        .orderBy("timestamp", "desc")
        .limit(limitCount)
        .onSnapshot(
          snap => {
            const list = snap.docs.map(doc => Object.assign({ id: doc.id }, doc.data() || {}));
            onUpdate(list, { source: "Cloud (access_checkin_events)", syncedAt: Date.now() });
          },
          err => { if (typeof onError === "function") onError(err); }
        );
      return trackUnsub(unsub);
    },

    // =========================================================================
    // AUFGABE 1–4: EINHEITLICHES TICKET MANAGEMENT, WHATSAPP/TELEGRAM, BOT & UMFRAGEN
    // =========================================================================

    maskSecretValue(raw) {
      const s = String(raw == null ? "" : raw).trim();
      if (!s) return "—";
      if (s.length <= 4) return "••••";
      return "••••••••" + s.slice(-4);
    },

    maskIban(raw) {
      const clean = String(raw == null ? "" : raw).replace(/\s+/g, "").toUpperCase();
      if (!clean) return "—";
      const last4 = clean.slice(-4);
      const prefix = clean.slice(0, 2);
      return `${prefix}•• •••• •••• •••• ${last4}`;
    },

    normalizePhoneDigits(raw) {
      return String(raw == null ? "" : raw).replace(/[^0-9]/g, "");
    },

    hasFinanceRight(actor) {
      if (!actor) return false;
      const role = String(actor.role || "").toLowerCase();
      if (role === "studio_admin" || role === "admin" || actor.isAdmin === true) return true;
      return !!(actor.permissions && actor.permissions.finanzen === true);
    },

    assertNoRawCardData(obj) {
      if (obj && (obj.cvv || obj.cvc || obj.cardNumber || obj.pan)) {
        throw new Error("Sicherheitsregel verletzt: Keine Roh-Kartendaten oder CVV auf FitnessKind-Servern zulässig.");
      }
      const jsonStr = JSON.stringify(obj || {});
      if (/\b(?:\d[ -]*?){13,19}\b/.test(jsonStr)) {
        // Ignore IBAN-prefixed strings (compact or space-grouped) and epoch-ms timestamps
        const cleaned = jsonStr
          .replace(/[A-Z]{2}\d{2}(?:[\s-]?[A-Z0-9]){10,30}/gi, "")
          .replace(/\b1[6-9]\d{11}\b/g, "");
        if (/\b(?:\d[ -]*?){13,19}\b/.test(cleaned)) {
          throw new Error("Sicherheitsregel verletzt: Vollständige Kartennummern dürfen niemals gespeichert werden (nur Anbieter-Token / Hosted Checkout).");
        }
      }
    },

    generateReadableTicketNumber(nowMs) {
      const d = new Date(Number(nowMs || Date.now()));
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const rand = Math.floor(1000 + Math.random() * 9000);
      return `FK-TK-${y}${m}${day}-${rand}`;
    },

    async findCustomerForChannel(opts) {
      if (!init()) return null;
      const o = opts || {};
      const medium = String(o.medium || "chat").toLowerCase();
      if (o.customerUid) {
        const snap = await db.collection("users").doc(String(o.customerUid)).get().catch(() => null);
        if (snap && snap.exists) return mapFirestoreUser(snap.id, snap.data());
      }
      const allSnap = await db.collection("users").get().catch(() => null);
      if (!allSnap) return null;
      const users = allSnap.docs.map(d => mapFirestoreUser(d.id, d.data())).filter(Boolean);

      if (medium === "email" && o.senderAddress) {
        const needle = String(o.senderAddress).trim().toLowerCase();
        const found = users.find(u => String(u.email || "").trim().toLowerCase() === needle);
        if (found) return found;
      }
      if (medium === "whatsapp" && o.senderPhone) {
        const needle = this.normalizePhoneDigits(o.senderPhone);
        const tail = needle.slice(-9);
        if (tail.length >= 6) {
          const found = users.find(u => {
            const p1 = this.normalizePhoneDigits(u.whatsappPhone || "");
            const p2 = this.normalizePhoneDigits(u.phoneMobile || "");
            const p3 = this.normalizePhoneDigits(u.phoneLandline || "");
            return (p1 && p1.endsWith(tail)) || (p2 && p2.endsWith(tail)) || (p3 && p3.endsWith(tail));
          });
          if (found) return found;
        }
      }
      if (medium === "telegram") {
        const tgId = String(o.telegramId || "").trim();
        if (tgId) {
          const found = users.find(u => String(u.telegramChatId || "").trim() === tgId);
          if (found) return found;
        }
        const text = String(o.text || "").trim();
        const codeMatch = /\bFK-TG-[A-Z0-9]{6}\b/i.exec(text);
        if (codeMatch) {
          const code = codeMatch[0].toUpperCase();
          const found = users.find(u => String(u.telegramLinkCode || "").toUpperCase() === code);
          if (found && tgId) {
            await db.collection("users").doc(found.docId || found.uid).set({
              telegramChatId: tgId,
              telegramLinkedAt: Date.now()
            }, { merge: true }).catch(() => {});
            found.telegramChatId = tgId;
          }
          if (found) return found;
        }
      }
      return null;
    },

    async routeIncomingTicketMessage(opts) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const o = opts || {};
      const nowMs = Number(o.timestamp || Date.now());
      const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
      const medium = ["email", "chat", "whatsapp", "telegram"].includes(String(o.medium || "").toLowerCase())
        ? String(o.medium).toLowerCase()
        : "chat";
      const category = String(o.category || "Allgemein").trim() || "Allgemein";
      const text = String(o.text || "").trim();
      const matchedCustomer = await this.findCustomerForChannel(o);
      const customerUid = matchedCustomer ? String(matchedCustomer.uid || matchedCustomer.docId) : String(o.customerUid || "");
      const customerName = matchedCustomer
        ? ([matchedCustomer.firstName, matchedCustomer.lastName].filter(Boolean).join(" ").trim() || matchedCustomer.view_username || matchedCustomer.save_username)
        : (String(o.customerName || o.senderAddress || o.senderPhone || o.telegramId || "Unbekannter Kontakt").trim());
      const senderKey = customerUid
        || (medium === "email" ? String(o.senderAddress || "").trim().toLowerCase() : "")
        || (medium === "whatsapp" ? this.normalizePhoneDigits(o.senderPhone || "") : "")
        || (medium === "telegram" ? String(o.telegramId || "").trim() : "")
        || customerName.toLowerCase();

      // Bestehende Tickets desselben Kunden laden (eine Quelle der Wahrheit: support_tickets)
      const snap = await db.collection("support_tickets").get().catch(() => ({ docs: [] }));
      const allTickets = (snap.docs || []).map(d => Object.assign({ id: d.id }, d.data() || {}));
      const sameCustomerTickets = allTickets.filter(t => {
        if (t.archived) return false;
        if (customerUid && String(t.customerUid || "") === customerUid) return true;
        if (senderKey && String(t.senderKey || "") === senderKey) return true;
        return false;
      });
      const sameCategoryTickets = sameCustomerTickets
        .filter(t => String(t.category || "Allgemein").toLowerCase() === category.toLowerCase())
        .sort((a, b) => Number(b.updatedAt || b.lastActivityAt || 0) - Number(a.updatedAt || a.lastActivityAt || 0));

      const isClosedStatus = st => {
        const s = String(st || "offen").toLowerCase();
        return s === "erledigt" || s === "closed" || s === "geschlossen";
      };

      const openMatch = sameCategoryTickets.find(t => !isClosedStatus(t.status));
      const recentClosedMatch = !openMatch
        ? sameCategoryTickets.find(t => {
            const closedAt = Number(t.closedAt || t.updatedAt || t.lastActivityAt || 0);
            return isClosedStatus(t.status) && closedAt > 0 && (nowMs - closedAt) <= SEVEN_DAYS_MS;
          })
        : null;

      let targetTicketId = "";
      let action = "created";
      let ticketData = null;

      if (openMatch) {
        targetTicketId = openMatch.id;
        action = "appended";
        ticketData = Object.assign({}, openMatch, {
          lastMessage: text || (o.mediaName ? `[Anhang: ${o.mediaName}]` : ""),
          lastMedium: medium,
          lastActivityAt: nowMs,
          updatedAt: nowMs,
          unreadCount: Number(openMatch.unreadCount || 0) + 1
        });
        await db.collection("support_tickets").doc(targetTicketId).set({
          lastMessage: ticketData.lastMessage,
          lastMedium: medium,
          lastActivityAt: nowMs,
          updatedAt: nowMs,
          unreadCount: ticketData.unreadCount
        }, { merge: true });
      } else if (recentClosedMatch) {
        targetTicketId = recentClosedMatch.id;
        action = "reopened_within_7d";
        ticketData = Object.assign({}, recentClosedMatch, {
          status: "offen",
          reopenedAt: nowMs,
          reopenReason: "Neue Nachricht innerhalb von 7 Tagen in gleicher Kategorie",
          lastMessage: text || (o.mediaName ? `[Anhang: ${o.mediaName}]` : ""),
          lastMedium: medium,
          lastActivityAt: nowMs,
          updatedAt: nowMs,
          unreadCount: Number(recentClosedMatch.unreadCount || 0) + 1
        });
        await db.collection("support_tickets").doc(targetTicketId).set({
          status: "offen",
          reopenedAt: nowMs,
          reopenReason: ticketData.reopenReason,
          lastMessage: ticketData.lastMessage,
          lastMedium: medium,
          lastActivityAt: nowMs,
          updatedAt: nowMs,
          unreadCount: ticketData.unreadCount
        }, { merge: true });
      } else {
        const ticketNumber = this.generateReadableTicketNumber(nowMs);
        const relatedIds = sameCustomerTickets.map(t => t.ticketNumber || t.id).slice(0, 10);
        ticketData = {
          ticketNumber,
          customerUid,
          customerName,
          contactUnknown: !matchedCustomer,
          senderKey,
          senderAddress: String(o.senderAddress || (matchedCustomer && matchedCustomer.email) || ""),
          senderPhone: String(o.senderPhone || (matchedCustomer && (matchedCustomer.whatsappPhone || matchedCustomer.phoneMobile)) || ""),
          telegramId: String(o.telegramId || (matchedCustomer && matchedCustomer.telegramChatId) || ""),
          medium,
          lastMedium: medium,
          category,
          subject: String(o.subject || `${category} (${medium.toUpperCase()})`).trim(),
          status: "offen",
          assignedToUid: "",
          assignedToName: "",
          assignedAt: 0,
          botPaused: false,
          archived: false,
          relatedTicketIds: relatedIds,
          lastMessage: text || (o.mediaName ? `[Anhang: ${o.mediaName}]` : ""),
          unreadCount: 1,
          createdAt: nowMs,
          updatedAt: nowMs,
          lastActivityAt: nowMs,
          closedAt: 0
        };
        const ref = await db.collection("support_tickets").add(ticketData);
        targetTicketId = ref.id;
        ticketData.id = targetTicketId;
        action = "created";
      }

      const msgPayload = {
        timestamp: nowMs,
        medium,
        senderRole: String(o.senderRole || "customer"),
        senderName: o.senderRole === "bot" ? "FitnessKind Service-Bot (automatisch)" : (o.staffName || customerName),
        staffName: String(o.staffName || ""),
        text,
        mediaUrl: String(o.mediaUrl || ""),
        mediaType: String(o.mediaType || ""),
        mediaName: String(o.mediaName || ""),
        internalOnly: false,
        deliveryStatus: o.senderRole === "customer" ? "empfangen" : String(o.deliveryStatus || "gesendet"),
        deliveryError: String(o.deliveryError || ""),
        externalMessageId: String(o.externalMessageId || "")
      };
      const msgRef = await db.collection("support_tickets").doc(targetTicketId).collection("messages").add(msgPayload);

      return {
        ok: true,
        action,
        ticketId: targetTicketId,
        ticket: Object.assign({ id: targetTicketId }, ticketData),
        message: Object.assign({ id: msgRef.id }, msgPayload)
      };
    },

    subscribeUnifiedTickets(onUpdate, onError, limitCount = 200) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("support_tickets")
        .orderBy("lastActivityAt", "desc")
        .limit(limitCount)
        .onSnapshot(
          snap => {
            const list = snap.docs.map(doc => {
              const d = doc.data() || {};
              const med = String(d.medium || d.channel || (d.source === "email" ? "email" : "chat")).toLowerCase();
              return Object.assign({
                id: doc.id,
                ticketNumber: d.ticketNumber || ("FK-TK-" + doc.id.slice(0, 8).toUpperCase()),
                medium: ["email", "chat", "whatsapp", "telegram"].includes(med) ? med : "chat",
                category: d.category || "Allgemein",
                status: d.status || "offen",
                customerName: d.customerName || d.senderName || d.senderAddress || "Unbekannter Kontakt",
                customerUid: d.customerUid || "",
                assignedToName: d.assignedToName || d.assignedAdminName || "",
                assignedAt: Number(d.assignedAt || 0),
                botPaused: !!d.botPaused,
                archived: !!d.archived,
                unreadCount: Number(d.unreadCount || 0),
                relatedTicketIds: Array.isArray(d.relatedTicketIds) ? d.relatedTicketIds : [],
                createdAt: Number(d.createdAt || d.lastActivityAt || 0),
                updatedAt: Number(d.updatedAt || d.lastActivityAt || 0),
                lastActivityAt: Number(d.lastActivityAt || d.updatedAt || d.createdAt || 0)
              }, d, { id: doc.id });
            });
            onUpdate(list, { source: "Cloud (support_tickets)", syncedAt: Date.now() });
          },
          err => { if (typeof onError === "function") onError(err); }
        );
      return trackUnsub(unsub);
    },

    subscribeUnifiedTicketMessages(ticketId, onUpdate, onError) {
      if (!init() || !ticketId) {
        if (typeof onError === "function") onError(new Error("Ticket-ID oder Cloud fehlt"));
        return () => {};
      }
      const unsub = db.collection("support_tickets").doc(String(ticketId))
        .collection("messages")
        .orderBy("timestamp", "asc")
        .onSnapshot(
          snap => {
            const list = snap.docs.map(doc => Object.assign({ id: doc.id }, doc.data() || {}));
            onUpdate(list, { source: `Cloud (support_tickets/${ticketId}/messages)`, syncedAt: Date.now() });
          },
          err => { if (typeof onError === "function") onError(err); }
        );
      return trackUnsub(unsub);
    },

    async sendUnifiedTicketReply(opts) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const o = opts || {};
      const ticketId = String(o.ticketId || "").trim();
      if (!ticketId) throw new Error("Ticket-ID fehlt.");
      const nowMs = Date.now();
      const isInternalNote = !!o.isInternalNote;
      const senderRole = isInternalNote ? "internal_note" : String(o.senderRole || "staff");
      const staffName = String(o.staffName || "Mitarbeiter").trim();

      const tRef = db.collection("support_tickets").doc(ticketId);
      const tSnap = await tRef.get().catch(() => null);
      const tData = (tSnap && tSnap.exists) ? (tSnap.data() || {}) : {};
      const medium = String(o.medium || tData.lastMedium || tData.medium || "chat").toLowerCase();

      let deliveryStatus = isInternalNote ? "intern" : String(o.deliveryStatus || "gesendet");
      let deliveryError = String(o.deliveryError || "");

      // Bei externen Kanaelen ehrlich pruefen, ob Live-Anbindung eingerichtet ist
      if (!isInternalNote && (medium === "whatsapp" || medium === "telegram") && !o.deliveryStatus) {
        const connSnap = await db.collection("webtool_channel_connections").doc(medium).get().catch(() => null);
        const conn = (connSnap && connSnap.exists) ? (connSnap.data() || {}) : null;
        if (!conn || !conn.connected) {
          deliveryStatus = "fehlgeschlagen";
          deliveryError = `${medium === "whatsapp" ? "WhatsApp Business" : "Telegram Bot"} noch nicht live verbunden – bitte im Verbindungs-Tool einrichten und erneut senden.`;
        } else {
          deliveryStatus = "gesendet";
        }
      }

      const msgPayload = {
        timestamp: nowMs,
        medium: isInternalNote ? "intern" : medium,
        senderRole,
        senderName: senderRole === "bot" ? "FitnessKind Service-Bot (automatisch)" : staffName,
        staffName: senderRole === "bot" ? "" : staffName,
        text: String(o.text || "").trim(),
        mediaUrl: String(o.mediaUrl || ""),
        mediaType: String(o.mediaType || ""),
        mediaName: String(o.mediaName || ""),
        internalOnly: isInternalNote,
        deliveryStatus,
        deliveryError
      };
      const msgRef = await tRef.collection("messages").add(msgPayload);

      const ticketPatch = { updatedAt: nowMs, lastActivityAt: nowMs };
      if (!isInternalNote) {
        ticketPatch.lastMessage = msgPayload.text || (msgPayload.mediaName ? `[Anhang: ${msgPayload.mediaName}]` : "");
        ticketPatch.lastMedium = medium;
        ticketPatch.unreadCount = 0;
        if (senderRole === "staff") {
          ticketPatch.botPaused = true;
          ticketPatch.status = o.nextStatus || "wartet_auf_kunde";
        }
      }
      await tRef.set(ticketPatch, { merge: true });
      return Object.assign({ id: msgRef.id }, msgPayload);
    },

    async claimUnifiedTicket(ticketId, actor) {
      if (!init() || !ticketId) throw new Error("Ticket-ID oder Cloud fehlt.");
      const nowMs = Date.now();
      const staffName = String((actor && actor.staffName) || "Mitarbeiter").trim();
      const staffUid = String((actor && actor.staffUid) || "").trim();
      await db.collection("support_tickets").doc(String(ticketId)).set({
        assignedToUid: staffUid,
        assignedToName: staffName,
        assignedAt: nowMs,
        status: "in_bearbeitung",
        botPaused: true,
        updatedAt: nowMs
      }, { merge: true });
      await db.collection("support_tickets").doc(String(ticketId)).collection("messages").add({
        timestamp: nowMs,
        medium: "intern",
        senderRole: "system",
        senderName: "System",
        staffName,
        text: `${staffName} hat dieses Ticket übernommen. Automatischer Bot wurde in diesem Ticket pausiert.`,
        internalOnly: true,
        deliveryStatus: "intern"
      });
      return { ok: true, assignedToName: staffName, assignedAt: nowMs, botPaused: true };
    },

    async setTicketBotPaused(ticketId, paused, actorName) {
      if (!init() || !ticketId) throw new Error("Ticket-ID oder Cloud fehlt.");
      const nowMs = Date.now();
      await db.collection("support_tickets").doc(String(ticketId)).set({
        botPaused: !!paused,
        updatedAt: nowMs
      }, { merge: true });
      await db.collection("support_tickets").doc(String(ticketId)).collection("messages").add({
        timestamp: nowMs,
        medium: "intern",
        senderRole: "system",
        senderName: "System",
        staffName: String(actorName || "Mitarbeiter"),
        text: paused
          ? `Bot durch ${actorName || "Mitarbeiter"} pausiert.`
          : `Bot durch ${actorName || "Mitarbeiter"} für dieses Ticket wieder freigegeben.`,
        internalOnly: true,
        deliveryStatus: "intern"
      });
      return { ok: true, botPaused: !!paused };
    },

    async updateUnifiedTicketFields(ticketId, patch) {
      if (!init() || !ticketId) throw new Error("Ticket-ID oder Cloud fehlt.");
      const p = Object.assign({}, patch || {}, { updatedAt: Date.now() });
      if (p.status === "erledigt" && !p.closedAt) p.closedAt = Date.now();
      await db.collection("support_tickets").doc(String(ticketId)).set(p, { merge: true });
      return { ok: true, patch: p };
    },

    async deleteUnifiedTicket(ticketId) {
      if (!init() || !ticketId) throw new Error("Ticket-ID oder Cloud fehlt.");
      const tRef = db.collection("support_tickets").doc(String(ticketId));
      const msgs = await tRef.collection("messages").get().catch(() => ({ docs: [] }));
      for (const m of (msgs.docs || [])) {
        await tRef.collection("messages").doc(m.id).delete().catch(() => {});
      }
      await tRef.delete();
      return { ok: true };
    },

    async linkTicketToCustomer(ticketId, customerDocId) {
      if (!init() || !ticketId || !customerDocId) throw new Error("Ticket-ID oder Kunden-ID fehlt.");
      const cSnap = await db.collection("users").doc(String(customerDocId)).get();
      if (!cSnap.exists) throw new Error("Kundenkonto nicht gefunden.");
      const cust = mapFirestoreUser(cSnap.id, cSnap.data());
      const fullName = [cust.firstName, cust.lastName].filter(Boolean).join(" ").trim() || cust.view_username || cust.save_username;
      const tRef = db.collection("support_tickets").doc(String(ticketId));
      const tSnap = await tRef.get();
      const tData = tSnap.exists ? (tSnap.data() || {}) : {};
      await tRef.set({
        customerUid: String(cust.uid || cust.docId),
        customerName: fullName,
        contactUnknown: false,
        updatedAt: Date.now()
      }, { merge: true });
      const userPatch = {};
      if (tData.telegramId && !cust.telegramChatId) userPatch.telegramChatId = String(tData.telegramId);
      if (tData.senderPhone && !cust.whatsappPhone) userPatch.whatsappPhone = String(tData.senderPhone);
      if (Object.keys(userPatch).length) {
        await db.collection("users").doc(String(customerDocId)).set(userPatch, { merge: true });
      }
      return { ok: true, customerUid: String(cust.uid || cust.docId), customerName: fullName };
    },

    // --- Channel Connections (WhatsApp Business API & Telegram Bot API) ---
    subscribeChannelConnections(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("webtool_channel_connections").onSnapshot(
        snap => {
          const map = {};
          snap.docs.forEach(doc => { map[doc.id] = Object.assign({ id: doc.id }, doc.data() || {}); });
          onUpdate(map, { source: "Cloud (webtool_channel_connections)", syncedAt: Date.now() });
        },
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    async saveChannelConnection(channelId, cfg) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const id = String(channelId || "").toLowerCase();
      if (!["whatsapp", "telegram"].includes(id)) throw new Error("Unbekannter Kanal.");
      const c = cfg || {};
      const nowMs = Date.now();
      const payload = Object.assign({}, c, {
        channelId: id,
        updatedAt: nowMs
      });
      // Niemals ungeschützte Roh-Tokens in Firestore oder Logs speichern; nur maskierte Vorschau + Konfigurationsstatus!
      if (payload.accessToken) {
        payload.accessTokenMasked = this.maskSecretValue(payload.accessToken);
        payload.hasAccessTokenConfigured = true;
      }
      if (payload.botToken) {
        payload.botTokenMasked = this.maskSecretValue(payload.botToken);
        payload.hasBotTokenConfigured = true;
      }
      if (payload.webhookSecret) {
        payload.webhookSecretMasked = this.maskSecretValue(payload.webhookSecret);
        payload.hasWebhookSecretConfigured = true;
      }
      delete payload.accessToken;
      delete payload.botToken;
      delete payload.webhookSecret;
      delete payload.apiKey;
      delete payload.secretKey;
      await db.collection("webtool_channel_connections").doc(id).set(payload, { merge: true });
      return Object.assign({ id }, payload);
    },

    async disconnectChannelConnection(channelId) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const id = String(channelId || "").toLowerCase();
      await db.collection("webtool_channel_connections").doc(id).set({
        connected: false,
        status: "offline",
        accessTokenMasked: "—",
        botTokenMasked: "—",
        hasAccessTokenConfigured: false,
        hasBotTokenConfigured: false,
        hasWebhookSecretConfigured: false,
        lastError: "Verbindung durch Admin getrennt",
        updatedAt: Date.now()
      }, { merge: true });
      return { ok: true };
    },

    async generateTelegramLinkCode(customerDocId) {
      if (!init() || !customerDocId) throw new Error("Kunden-ID oder Cloud fehlt.");
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let rnd = "";
      for (let i = 0; i < 6; i++) rnd += chars[Math.floor(Math.random() * chars.length)];
      const code = `FK-TG-${rnd}`;
      await db.collection("users").doc(String(customerDocId)).set({
        telegramLinkCode: code,
        telegramLinkCodeCreatedAt: Date.now()
      }, { merge: true });
      return { ok: true, code };
    },

    // --- Unified Bot Config & Freigabe-Entwürfe ---
    subscribeUnifiedBotConfig(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("webtool_config").doc("unified_bot").onSnapshot(
        snap => {
          onUpdate(snap.exists ? (snap.data() || {}) : {}, { source: "Cloud (webtool_config/unified_bot)", syncedAt: Date.now() });
        },
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    async saveUnifiedBotConfig(cfg) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const payload = Object.assign({}, cfg || {}, { updatedAt: Date.now() });
      await db.collection("webtool_config").doc("unified_bot").set(payload, { merge: true });
      return payload;
    },

    async queueBotDraftForApproval(draft) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const d = draft || {};
      const payload = {
        ticketId: String(d.ticketId || ""),
        ticketNumber: String(d.ticketNumber || ""),
        medium: String(d.medium || "email"),
        customerName: String(d.customerName || "Kunde"),
        category: String(d.category || "Allgemein"),
        incomingText: String(d.incomingText || ""),
        suggestedReply: String(d.suggestedReply || ""),
        reason: String(d.reason || "Freigabe vor Versand erforderlich"),
        status: "pending",
        createdAt: Date.now(),
        resolvedAt: 0,
        resolvedBy: ""
      };
      const ref = await db.collection("bot_approval_drafts").add(payload);
      return Object.assign({ id: ref.id }, payload);
    },

    subscribeBotDrafts(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("bot_approval_drafts")
        .orderBy("createdAt", "desc")
        .limit(100)
        .onSnapshot(
          snap => {
            const list = snap.docs.map(doc => Object.assign({ id: doc.id }, doc.data() || {}));
            onUpdate(list, { source: "Cloud (bot_approval_drafts)", syncedAt: Date.now() });
          },
          err => { if (typeof onError === "function") onError(err); }
        );
      return trackUnsub(unsub);
    },

    async resolveBotDraft(draftId, decision, actorName, editedReply) {
      if (!init() || !draftId) throw new Error("Entwurfs-ID oder Cloud fehlt.");
      const ref = db.collection("bot_approval_drafts").doc(String(draftId));
      const snap = await ref.get();
      if (!snap.exists) throw new Error("Entwurf nicht gefunden.");
      const d = snap.data() || {};
      const finalText = String(editedReply || d.suggestedReply || "").trim();
      const nowMs = Date.now();
      if (decision === "approved" && d.ticketId && finalText) {
        await this.sendUnifiedTicketReply({
          ticketId: d.ticketId,
          text: finalText,
          medium: d.medium || "email",
          senderRole: "staff",
          staffName: String(actorName || "Mitarbeiter")
        });
      }
      await ref.set({
        status: decision === "approved" ? "approved" : "rejected",
        finalReply: finalText,
        resolvedAt: nowMs,
        resolvedBy: String(actorName || "Mitarbeiter")
      }, { merge: true });
      return { ok: true, status: decision === "approved" ? "approved" : "rejected" };
    },

    // --- Bot-Umfragen (Surveys / Polls) ---
    async createBotSurvey(payload) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const p = payload || {};
      const question = String(p.question || "").trim();
      if (!question) throw new Error("Bitte eine Umfrage-Frage eingeben.");
      const rawOpts = Array.isArray(p.options) ? p.options : [];
      const cleanOpts = rawOpts
        .map((opt, idx) => {
          const label = typeof opt === "string" ? opt.trim() : String((opt && opt.label) || "").trim();
          return label ? { id: `opt_${idx + 1}`, label } : null;
        })
        .filter(Boolean);
      if (cleanOpts.length < 2) throw new Error("Mindestens 2 Antwort-Optionen erforderlich.");
      const nowMs = Date.now();
      const docData = {
        question,
        options: cleanOpts,
        targetAudience: String(p.targetAudience || "alle"),
        anonymous: !!p.anonymous,
        showResultsToParticipants: p.showResultsToParticipants !== false,
        allowVoteChange: p.allowVoteChange !== false,
        channels: Array.isArray(p.channels) && p.channels.length ? p.channels : ["app", "whatsapp", "telegram"],
        status: "active",
        expiresAt: Number(p.expiresAt || (nowMs + 7 * 24 * 60 * 60 * 1000)),
        createdAt: nowMs,
        createdBy: String(p.createdBy || "Admin"),
        votesByUser: {}
      };
      const ref = await db.collection("bot_surveys").add(docData);
      return Object.assign({ id: ref.id }, docData);
    },

    subscribeBotSurveys(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("bot_surveys")
        .orderBy("createdAt", "desc")
        .limit(80)
        .onSnapshot(
          snap => {
            const list = snap.docs.map(doc => Object.assign({ id: doc.id }, doc.data() || {}));
            onUpdate(list, { source: "Cloud (bot_surveys)", syncedAt: Date.now() });
          },
          err => { if (typeof onError === "function") onError(err); }
        );
      return trackUnsub(unsub);
    },

    async castBotSurveyVote(opts) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const o = opts || {};
      const surveyId = String(o.surveyId || "").trim();
      const voterUid = String(o.voterUid || "").trim();
      const optionId = String(o.optionId || "").trim();
      if (!surveyId || !voterUid || !optionId) throw new Error("Umfrage-ID, Nutzer-ID und Option erforderlich.");

      const ref = db.collection("bot_surveys").doc(surveyId);
      const snap = await ref.get();
      if (!snap.exists) throw new Error("Umfrage nicht gefunden.");
      const s = snap.data() || {};
      const nowMs = Date.now();
      if (s.status !== "active" || (s.expiresAt && nowMs > Number(s.expiresAt))) {
        throw new Error("Diese Umfrage ist bereits beendet.");
      }
      const validOpt = (Array.isArray(s.options) ? s.options : []).some(x => x.id === optionId);
      if (!validOpt) throw new Error("Ungültige Antwort-Option.");

      const voteRef = ref.collection("votes").doc(String(voterUid));
      const existingVote = await voteRef.get();
      if (existingVote.exists && !s.allowVoteChange) {
        throw new Error("Stimme wurde bereits abgegeben – Änderung ist bei dieser Umfrage gesperrt.");
      }
      const votePayload = {
        uid: String(voterUid),
        optionId,
        medium: String(o.medium || "app"),
        voterName: s.anonymous ? "Anonym" : String(o.voterName || voterUid),
        votedAt: nowMs
      };
      await voteRef.set(votePayload, { merge: true });
      return { ok: true, surveyId, vote: votePayload };
    },

    async closeBotSurvey(surveyId, actorName) {
      if (!init() || !surveyId) throw new Error("Umfrage-ID fehlt.");
      await db.collection("bot_surveys").doc(String(surveyId)).set({
        status: "closed",
        closedAt: Date.now(),
        closedBy: String(actorName || "Admin")
      }, { merge: true });
      return { ok: true };
    },

    // =========================================================================
    // AUFGABE 5: BEZAHLUNG, SEPA-SCHUTZDOKUMENT, ANBIETER & AUDIT-LOG
    // =========================================================================

    subscribePaymentProviders(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("payment_providers").onSnapshot(
        snap => {
          const map = {};
          snap.docs.forEach(doc => { map[doc.id] = Object.assign({ id: doc.id }, doc.data() || {}); });
          onUpdate(map, { source: "Cloud (payment_providers)", syncedAt: Date.now() });
        },
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    async savePaymentProviderConfig(providerId, cfg, actor) {
      if (!this.hasFinanceRight(actor)) {
        throw new Error("Zugriff verweigert: Nur Admins mit Finanzen-Recht dürfen Zahlungsanbieter verwalten.");
      }
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const id = String(providerId || "").trim().toLowerCase();
      if (!id) throw new Error("Anbieter-ID fehlt.");
      this.assertNoRawCardData(cfg);
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Admin");
      const payload = {
        providerId: id,
        label: String((cfg && cfg.label) || id),
        enabled: !!(cfg && cfg.enabled),
        mode: (cfg && cfg.mode === "live") ? "live" : "test",
        publicKeyMasked: this.maskSecretValue(cfg && cfg.publicKey),
        secretKeyMasked: this.maskSecretValue(cfg && cfg.secretKey),
        webhookSecretMasked: this.maskSecretValue(cfg && cfg.webhookSecret),
        hasSecretConfigured: !!(cfg && (cfg.secretKey || cfg.hasSecretConfigured)),
        webhookUrl: String((cfg && cfg.webhookUrl) || "").trim(),
        creditorId: String((cfg && cfg.creditorId) || "").trim(),
        accountNote: String((cfg && cfg.accountNote) || "").trim(),
        status: (cfg && cfg.status) || ((cfg && cfg.hasSecretConfigured) ? "bereit_einrichtung_pruefen" : "nicht_verbunden"),
        lastCheckedAt: Number((cfg && cfg.lastCheckedAt) || nowMs),
        lastError: String((cfg && cfg.lastError) || ""),
        updatedAt: nowMs,
        updatedBy: actorName
      };
      await db.collection("payment_providers").doc(id).set(payload, { merge: true });
      await db.collection("payment_audit_log").add({
        timestamp: nowMs,
        actorUid: getCurrentAuthUid(),
        action: "provider_config_saved",
        providerId: id,
        actorName,
        details: `Anbieter ${payload.label} (${payload.mode}) aktualisiert · Status: ${payload.status}`
      });
      return payload;
    },

    async getCustomerSepaMandate(customerUid, actor) {
      if (!this.hasFinanceRight(actor)) {
        throw new Error("Zugriff verweigert: SEPA-Mandate sind nur für Admins mit Finanzen-Recht sichtbar.");
      }
      if (!init() || !customerUid) return null;
      const snap = await db.collection("payment_sepa_mandates").doc(String(customerUid)).get();
      if (!snap.exists) return null;
      const d = snap.data() || {};
      return Object.assign({ id: snap.id }, d, {
        ibanMasked: d.ibanMasked || this.maskIban(d.iban || ""),
        ibanLast4: d.ibanLast4 || String(d.iban || "").slice(-4)
      });
    },

    async saveCustomerSepaMandate(customerUid, mandate, actor) {
      if (!this.hasFinanceRight(actor)) {
        throw new Error("Zugriff verweigert: Nur Admins mit Finanzen-Recht dürfen SEPA-Mandate speichern.");
      }
      if (!init() || !customerUid) throw new Error("Kunden-ID oder Cloud fehlt.");
      this.assertNoRawCardData(mandate);
      const m = mandate || {};
      const cleanIban = String(m.iban || "").replace(/\s+/g, "").toUpperCase();
      if (cleanIban && !/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(cleanIban)) {
        throw new Error("Ungültiges IBAN-Format (z. B. DE89370400440532013000).");
      }
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Admin");
      const last4 = cleanIban ? cleanIban.slice(-4) : String(m.ibanLast4 || "");
      const masked = cleanIban ? this.maskIban(cleanIban) : (m.ibanMasked || "—");
      const status = String(m.status || (cleanIban ? "aktiv" : "nicht_eingerichtet"));
      const mandateRef = String(m.mandateRef || `FK-SEPA-${String(customerUid).slice(0, 6).toUpperCase()}-${new Date(nowMs).getFullYear()}`).trim();

      const sepaDoc = {
        customerUid: String(customerUid),
        customerName: String(m.customerName || ""),
        accountHolder: String(m.accountHolder || "").trim(),
        bic: String(m.bic || "").replace(/\s+/g, "").toUpperCase(),
        ibanMasked: masked,
        ibanLast4: last4,
        ibanProtected: cleanIban ? ("ENC_LOCAL_PROTECTED:" + btoa(unescape(encodeURIComponent(cleanIban)))) : "",
        mandateRef,
        creditorId: String(m.creditorId || "DE98ZZZ09999999999").trim(),
        mandateDate: String(m.mandateDate || new Date(nowMs).toISOString().slice(0, 10)),
        status,
        updatedAt: nowMs,
        updatedBy: actorName
      };
      await db.collection("payment_sepa_mandates").doc(String(customerUid)).set(sepaDoc, { merge: true });

      // In der Kundenliste (users) ausschliesslich Status + letzte 4 Ziffern speichern (NIE volle IBAN!)
      await db.collection("users").doc(String(customerUid)).set({
        sepaStatus: status,
        sepaIbanLast4: last4,
        sepaMandateRef: mandateRef
      }, { merge: true });

      await db.collection("payment_audit_log").add({
        timestamp: nowMs,
        actorUid: getCurrentAuthUid(),
        action: "sepa_mandate_updated",
        customerUid: String(customerUid),
        customerName: sepaDoc.customerName,
        actorName,
        details: `SEPA-Mandat ${mandateRef} (${status}) · IBAN ${masked}`
      });
      return sepaDoc;
    },

    async recalculateCustomerOpenPayments(customerUid) {
      if (!init() || !customerUid) return 0;
      const snap = await db.collection("payment_transactions")
        .where("customerUid", "==", String(customerUid))
        .get()
        .catch(() => ({ docs: [] }));
      let openSum = 0;
      (snap.docs || []).forEach(doc => {
        const d = doc.data() || {};
        const st = String(d.status || "offen").toLowerCase();
        if (st === "offen" || st === "fehlgeschlagen" || st === "rueckgebucht") {
          openSum += Math.max(0, Number(d.amount || 0) - Number(d.paidAmount || 0));
        }
      });
      openSum = Math.round(openSum * 100) / 100;
      await db.collection("users").doc(String(customerUid)).set({ openPayments: openSum }, { merge: true }).catch(() => {});
      return openSum;
    },

    subscribePaymentTransactions(onUpdate, onError, limitCount = 200) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("payment_transactions")
        .orderBy("createdAt", "desc")
        .limit(limitCount)
        .onSnapshot(
          snap => {
            const list = snap.docs.map(doc => Object.assign({ id: doc.id }, doc.data() || {}));
            onUpdate(list, { source: "Cloud (payment_transactions)", syncedAt: Date.now() });
          },
          err => { if (typeof onError === "function") onError(err); }
        );
      return trackUnsub(unsub);
    },

    async recordPaymentTransaction(tx, actor) {
      if (!this.hasFinanceRight(actor)) {
        throw new Error("Zugriff verweigert: Nur Admins mit Finanzen-Recht dürfen Zahlungen buchen.");
      }
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      this.assertNoRawCardData(tx);
      const t = tx || {};
      const customerUid = String(t.customerUid || "").trim();
      if (!customerUid) throw new Error("Kunde muss ausgewählt werden.");
      const amount = Math.round(Number(t.amount || 0) * 100) / 100;
      if (!(amount > 0)) throw new Error("Betrag muss größer als 0,00 EUR sein.");
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Admin");
      const status = ["offen", "bezahlt", "fehlgeschlagen", "rueckgebucht", "erstattet", "storniert"].includes(String(t.status || "").toLowerCase())
        ? String(t.status).toLowerCase()
        : "offen";
      const invoiceNumber = String(t.invoiceNumber || `RE-${new Date(nowMs).getFullYear()}-${String(Math.floor(10000 + Math.random() * 90000))}`);
      const payload = {
        invoiceNumber,
        customerUid,
        customerName: String(t.customerName || customerUid),
        studio: String(t.studio || "Bergheim"),
        paymentMethod: String(t.paymentMethod || "sepa"),
        providerId: String(t.providerId || "eigenes_system"),
        providerLabel: String(t.providerLabel || "Eigenes System (SEPA / Rechnung)"),
        purpose: String(t.purpose || "Mitgliedsbeitrag"),
        amount,
        paidAmount: status === "bezahlt" ? amount : Math.max(0, Number(t.paidAmount || 0)),
        currency: "EUR",
        status,
        dueDate: String(t.dueDate || new Date(nowMs + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)),
        dunningLevel: Number(t.dunningLevel || 0),
        installmentInfo: String(t.installmentInfo || ""),
        note: String(t.note || ""),
        createdAt: nowMs,
        updatedAt: nowMs,
        createdBy: actorName
      };
      const ref = await db.collection("payment_transactions").add(payload);
      await this.recalculateCustomerOpenPayments(customerUid);
      await db.collection("payment_audit_log").add({
        timestamp: nowMs,
        actorUid: getCurrentAuthUid(),
        action: "payment_recorded",
        transactionId: ref.id,
        invoiceNumber,
        customerUid,
        customerName: payload.customerName,
        actorName,
        details: `${payload.purpose} über ${amount.toFixed(2)} EUR (${payload.paymentMethod} / ${payload.providerLabel}) · Status: ${status}`
      });
      return Object.assign({ id: ref.id }, payload);
    },

    async updatePaymentTransactionStatus(txId, patch, actor) {
      if (!this.hasFinanceRight(actor)) {
        throw new Error("Zugriff verweigert: Nur Admins mit Finanzen-Recht dürfen Zahlungsstatus ändern.");
      }
      if (!init() || !txId) throw new Error("Transaktions-ID fehlt.");
      this.assertNoRawCardData(patch);
      const ref = db.collection("payment_transactions").doc(String(txId));
      const snap = await ref.get();
      if (!snap.exists) throw new Error("Buchung nicht gefunden.");
      const prev = snap.data() || {};
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Admin");
      const nextStatus = String((patch && patch.status) || prev.status || "offen").toLowerCase();
      const nextPaid = nextStatus === "bezahlt"
        ? Number(prev.amount || 0)
        : (patch && patch.paidAmount != null ? Number(patch.paidAmount) : Number(prev.paidAmount || 0));
      const updateObj = {
        status: nextStatus,
        paidAmount: Math.round(nextPaid * 100) / 100,
        dunningLevel: patch && patch.dunningLevel != null ? Number(patch.dunningLevel) : Number(prev.dunningLevel || 0),
        statusReason: String((patch && patch.reason) || ""),
        updatedAt: nowMs,
        updatedBy: actorName
      };
      await ref.set(updateObj, { merge: true });
      if (prev.customerUid) await this.recalculateCustomerOpenPayments(prev.customerUid);
      await db.collection("payment_audit_log").add({
        timestamp: nowMs,
        actorUid: getCurrentAuthUid(),
        action: "payment_status_changed",
        transactionId: String(txId),
        invoiceNumber: prev.invoiceNumber || "",
        customerUid: prev.customerUid || "",
        customerName: prev.customerName || "",
        actorName,
        details: `Status ${prev.status} -> ${nextStatus} (Bezahlt: ${updateObj.paidAmount.toFixed(2)} EUR · Mahnstufe: ${updateObj.dunningLevel})${updateObj.statusReason ? " · Grund: " + updateObj.statusReason : ""}`
      });
      return Object.assign({ id: String(txId) }, prev, updateObj);
    },

    subscribePaymentAuditLogs(onUpdate, onError, limitCount = 120) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("payment_audit_log")
        .orderBy("timestamp", "desc")
        .limit(limitCount)
        .onSnapshot(
          snap => {
            const list = snap.docs.map(doc => Object.assign({ id: doc.id }, doc.data() || {}));
            onUpdate(list, { source: "Cloud (payment_audit_log)", syncedAt: Date.now() });
          },
          err => { if (typeof onError === "function") onError(err); }
        );
      return trackUnsub(unsub);
    },

    // =========================================================================
    // BEZAHLUNG ERWEITERUNG: STUDIO-BANKKONTO, KASSE, ALLE SEPA-MANDATE, TRENNEN
    // =========================================================================
    async disconnectPaymentProvider(providerId, actor) {
      if (!this.hasFinanceRight(actor)) {
        throw new Error("Zugriff verweigert: Nur Admins mit Finanzen-Recht dürfen Zahlungsanbieter trennen.");
      }
      if (!init() || !providerId) throw new Error("Anbieter-ID fehlt.");
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Admin");
      await db.collection("payment_providers").doc(String(providerId)).set({
        enabled: false,
        status: "nicht_verbunden",
        publicKeyMasked: "",
        secretKeyMasked: "",
        webhookSecretMasked: "",
        hasSecretConfigured: false,
        lastCheckedAt: nowMs,
        lastError: "Verbindung getrennt",
        updatedAt: nowMs,
        updatedBy: actorName
      }, { merge: true });
      await db.collection("payment_audit_log").add({
        timestamp: nowMs,
        actorUid: getCurrentAuthUid(),
        action: "provider_disconnected",
        providerId: String(providerId),
        actorName,
        details: `Zahlungsanbieter ${providerId} getrennt und Schlüssel entfernt.`
      });
    },

    subscribeStudioBankAccount(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("admin_config").doc("studio_bank").onSnapshot(
        snap => onUpdate(snap.exists ? (snap.data() || {}) : {}, { source: "Cloud (admin_config/studio_bank)", syncedAt: Date.now() }),
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    async saveStudioBankAccount(data, actor) {
      if (!this.hasFinanceRight(actor)) {
        throw new Error("Zugriff verweigert: Nur Admins mit Finanzen-Recht dürfen das Studio-Bankkonto bearbeiten.");
      }
      if (!init()) throw new Error("Cloud nicht initialisiert");
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Admin");
      const rawIban = String((data && data.iban) || "").replace(/\s+/g, "").toUpperCase();
      const payload = {
        accountHolder: String((data && data.accountHolder) || "").trim(),
        bankName: String((data && data.bankName) || "").trim(),
        bic: String((data && data.bic) || "").trim().toUpperCase(),
        creditorId: String((data && data.creditorId) || "").trim(),
        purposePrefix: String((data && data.purposePrefix) || "FitnessKind Beitrag").trim(),
        updatedAt: nowMs,
        updatedBy: actorName
      };
      if (rawIban) {
        payload.ibanLast4 = rawIban.slice(-4);
        payload.ibanMasked = rawIban.slice(0, 4) + " •••• •••• " + rawIban.slice(-4);
        payload.hasIbanConfigured = true;
      }
      await db.collection("admin_config").doc("studio_bank").set(payload, { merge: true });
      await db.collection("payment_audit_log").add({
        timestamp: nowMs,
        actorUid: getCurrentAuthUid(),
        action: "studio_bank_updated",
        actorName,
        details: `Studio-Bankkonto aktualisiert (${payload.accountHolder || "—"} · IBAN: ${payload.ibanMasked || "unverändert"} · Gläubiger-ID: ${payload.creditorId || "—"})`
      });
      return payload;
    },

    subscribeAllSepaMandates(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("payment_sepa_mandates").onSnapshot(
        snap => {
          const list = snap.docs.map(doc => {
            const d = doc.data() || {};
            const last4 = d.ibanLast4 || (d.iban ? String(d.iban).replace(/\s+/g, "").slice(-4) : "");
            return {
              id: doc.id,
              customerUid: d.customerUid || doc.id,
              customerName: d.customerName || d.accountHolder || doc.id,
              accountHolder: d.accountHolder || "",
              ibanLast4: last4,
              ibanMasked: d.ibanMasked || (last4 ? "DE•• •••• •••• " + last4 : "—"),
              bic: d.bic || "",
              mandateRef: d.mandateRef || "",
              creditorId: d.creditorId || "",
              mandateDate: d.mandateDate || "",
              status: d.status || "aktiv",
              updatedAt: Number(d.updatedAt || 0)
            };
          });
          onUpdate(list, { source: "Cloud (payment_sepa_mandates)", syncedAt: Date.now() });
        },
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    subscribeCashEntries(onUpdate, onError, limitCount = 200) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("payment_cash_entries")
        .orderBy("createdAt", "desc")
        .limit(limitCount)
        .onSnapshot(
          snap => {
            const list = snap.docs.map(doc => Object.assign({ id: doc.id }, doc.data() || {}));
            onUpdate(list, { source: "Cloud (payment_cash_entries)", syncedAt: Date.now() });
          },
          err => { if (typeof onError === "function") onError(err); }
        );
      return trackUnsub(unsub);
    },

    async recordCashEntry(entry, actor) {
      if (!this.hasFinanceRight(actor)) {
        throw new Error("Zugriff verweigert: Nur Admins mit Finanzen-Recht dürfen Kassenbuchungen erfassen.");
      }
      if (!init()) throw new Error("Cloud nicht initialisiert");
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Admin");
      const receiptNo = "FK-Q-" + new Date(nowMs).toISOString().slice(0, 10).replace(/-/g, "") + "-" + Math.floor(1000 + Math.random() * 9000);
      const amount = Math.round(Number((entry && entry.amount) || 0) * 100) / 100;
      const payload = {
        receiptNo,
        type: String((entry && entry.type) || "bar"), // bar | ec | gutschein
        customerUid: String((entry && entry.customerUid) || ""),
        customerName: String((entry && entry.customerName) || "Laufkunde").trim(),
        studio: String((entry && entry.studio) || "").trim(),
        purpose: String((entry && entry.purpose) || "Kassenzahlung").trim(),
        amount,
        note: String((entry && entry.note) || "").trim(),
        dayClosed: false,
        createdAt: nowMs,
        createdBy: actorName
      };
      const ref = await db.collection("payment_cash_entries").add(payload);
      await db.collection("payment_audit_log").add({
        timestamp: nowMs,
        actorUid: getCurrentAuthUid(),
        action: "cash_entry_recorded",
        actorName,
        details: `Kasse (${payload.type.toUpperCase()}) ${amount.toFixed(2)} EUR · ${payload.customerName} · ${payload.purpose} (${receiptNo})`
      });
      return Object.assign({ id: ref.id }, payload);
    },

    // =========================================================================
    // MODERNER CLOUD-ANRUFBEANTWORTER (AUFGABEN 1 & 2)
    // =========================================================================
    subscribeVoicemailProviders(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("voicemail_providers").onSnapshot(
        snap => {
          const map = {};
          snap.docs.forEach(doc => { map[doc.id] = Object.assign({ id: doc.id }, doc.data() || {}); });
          onUpdate(map, { source: "Cloud (voicemail_providers)", syncedAt: Date.now() });
        },
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    async saveVoicemailProviderConfig(providerId, cfg, actor) {
      if (!init() || !providerId) throw new Error("Anbieter-ID fehlt.");
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Admin");
      const maskVal = (val) => {
        const s = String(val || "").trim();
        if (!s) return "";
        return s.length <= 6 ? "••••••" : s.slice(0, 3) + "••••••" + s.slice(-3);
      };
      const payload = {
        providerId: String(providerId),
        label: String((cfg && cfg.label) || providerId),
        enabled: !!(cfg && cfg.enabled),
        connected: !!(cfg && cfg.connected),
        status: String((cfg && cfg.status) || "nicht_verbunden"),
        phoneNumber: String((cfg && cfg.phoneNumber) || "").trim(),
        numberMode: String((cfg && cfg.numberMode) || "new_number"),
        studioName: String((cfg && cfg.studioName) || "").trim(),
        sipHost: String((cfg && cfg.sipHost) || "").trim(),
        sipUser: String((cfg && cfg.sipUser) || "").trim(),
        forwardingTarget: String((cfg && cfg.forwardingTarget) || "").trim(),
        webhookUrl: String((cfg && cfg.webhookUrl) || "").trim(),
        lastCheckedAt: Number((cfg && cfg.lastCheckedAt) || nowMs),
        lastError: String((cfg && cfg.lastError) || ""),
        updatedAt: nowMs,
        updatedBy: actorName
      };
      if (cfg && cfg.apiKey) {
        payload.apiKeyMasked = maskVal(cfg.apiKey);
        payload.hasApiKey = true;
      }
      if (cfg && cfg.apiSecret) {
        payload.apiSecretMasked = maskVal(cfg.apiSecret);
        payload.hasApiSecret = true;
      }
      if (cfg && cfg.webhookSecret) {
        payload.webhookSecretMasked = maskVal(cfg.webhookSecret);
        payload.hasWebhookSecret = true;
      }
      if (cfg && cfg.disconnect) {
        payload.enabled = false;
        payload.connected = false;
        payload.status = "nicht_verbunden";
        payload.apiKeyMasked = "";
        payload.apiSecretMasked = "";
        payload.webhookSecretMasked = "";
        payload.hasApiKey = false;
        payload.hasApiSecret = false;
        payload.hasWebhookSecret = false;
        payload.lastError = "Verbindung getrennt";
      }
      await db.collection("voicemail_providers").doc(String(providerId)).set(payload, { merge: true });
      await db.collection("voicemail_audit_log").add({
        timestamp: nowMs,
        action: cfg && cfg.disconnect ? "voicemail_provider_disconnected" : "voicemail_provider_updated",
        providerId: String(providerId),
        actorUid: getCurrentAuthUid(),
        actorName,
        details: `${payload.label} · Status: ${payload.status} · Nummer: ${payload.phoneNumber || "—"}`
      });
      return payload;
    },

    subscribeVoicemailConfig(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("webtool_config").doc("voicemail_flow").onSnapshot(
        snap => onUpdate(snap.exists ? (snap.data() || {}) : {}, { source: "Cloud (webtool_config/voicemail_flow)", syncedAt: Date.now() }),
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    async saveVoicemailConfig(cfg, actor) {
      if (!init()) throw new Error("Cloud nicht initialisiert");
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Admin");
      const payload = Object.assign({}, cfg || {}, {
        updatedAt: nowMs,
        updatedBy: actorName
      });
      await db.collection("webtool_config").doc("voicemail_flow").set(payload, { merge: true });
      await db.collection("voicemail_audit_log").add({
        timestamp: nowMs,
        action: "voicemail_flow_updated",
        actorUid: getCurrentAuthUid(),
        actorName,
        details: `Anrufablauf & Datenschutz aktualisiert (Einwilligung: ${payload.consentRequired !== false ? "Pflicht" : "Aus"}, Aufbewahrung: ${payload.retentionDays || 90} Tage, Bot: ${payload.botEnabled ? "Aktiv" : "Aus"})`
      });
      return payload;
    },

    subscribeVoicemailTickets(onUpdate, onError, limitCount = 150) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("voicemail_tickets")
        .orderBy("createdAt", "desc")
        .limit(limitCount)
        .onSnapshot(
          snap => {
            const list = snap.docs.map(doc => Object.assign({ id: doc.id }, doc.data() || {}));
            onUpdate(list, { source: "Cloud (voicemail_tickets)", syncedAt: Date.now() });
          },
          err => { if (typeof onError === "function") onError(err); }
        );
      return trackUnsub(unsub);
    },

    async createVoicemailTicket(data, actor) {
      if (!init()) throw new Error("Cloud nicht initialisiert");
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "System");
      const ticketNumber = "AB-" + new Date(nowMs).toISOString().slice(2, 10).replace(/-/g, "") + "-" + Math.floor(100 + Math.random() * 900);
      const consentGiven = data && data.consentGiven !== false;
      const payload = {
        ticketNumber,
        medium: "anruf",
        phoneNumber: String((data && data.phoneNumber) || "").trim(),
        studio: String((data && data.studio) || "").trim(),
        customerUid: String((data && data.customerUid) || "").trim(),
        customerName: String((data && data.customerName) || "Unbekannter Anrufer").trim(),
        isNewContact: !(data && data.customerUid),
        category: String((data && data.category) || "Allgemein").trim(),
        status: String((data && data.status) || "neu"), // neu | gehoert | rueckruf_faellig | verpasst | erledigt
        assignedToUid: String((data && data.assignedToUid) || ""),
        assignedToName: String((data && data.assignedToName) || ""),
        audioUrl: String((data && data.audioUrl) || ""),
        audioStoragePath: String((data && data.audioStoragePath) || ""),
        durationSec: Number((data && data.durationSec) || 0),
        consentAnnouncementPlayed: consentGiven,
        transcript: consentGiven ? String((data && data.transcript) || "") : "",
        transcriptStatus: consentGiven ? String((data && data.transcriptStatus) || "fertig") : "gesperrt_ohne_einwilligung",
        transcriptError: String((data && data.transcriptError) || ""),
        summary: String((data && data.summary) || ""),
        callbackRequested: !!(data && data.callbackRequested),
        callbackPreferredTime: String((data && data.callbackPreferredTime) || ""),
        callbackOutcome: String((data && data.callbackOutcome) || ""),
        missedCall: !!(data && data.missedCall),
        botHandled: !!(data && data.botHandled),
        isSimulatedTest: !!(data && data.isSimulatedTest),
        internalNote: String((data && data.internalNote) || ""),
        history: Array.isArray(data && data.history) ? data.history : [{
          at: nowMs,
          actor: (data && data.botHandled) ? "FitnessKind Service-Bot (automatisch)" : actorName,
          text: (data && data.missedCall) ? "Verpasster Anruf ohne Sprachnachricht eingegangen." : "Sprachnachricht nach Datenschutz-Ansage aufgezeichnet."
        }],
        createdAt: nowMs,
        updatedAt: nowMs
      };
      const ref = await db.collection("voicemail_tickets").add(payload);

      // Einheitliche Ticket-Verbindung (7-Tage-Regel): in support_tickets spiegeln
      try {
        await db.collection("support_tickets").doc("vm_" + ref.id).set({
          ticketNumber,
          medium: "anruf",
          voicemailTicketId: ref.id,
          phoneNumber: payload.phoneNumber,
          studio: payload.studio,
          customerUid: payload.customerUid,
          customerName: payload.customerName,
          category: payload.category,
          status: payload.status === "erledigt" ? "erledigt" : "offen",
          assignedToUid: payload.assignedToUid,
          assignedToName: payload.assignedToName,
          lastMessage: payload.summary || payload.transcript || (payload.missedCall ? "Verpasster Anruf" : "Neue Sprachnachricht"),
          callbackRequested: payload.callbackRequested,
          archived: false,
          createdAt: nowMs,
          updatedAt: nowMs
        }, { merge: true });
      } catch (_) {}

      await db.collection("voicemail_audit_log").add({
        timestamp: nowMs,
        action: payload.isSimulatedTest ? "voicemail_test_call_created" : "voicemail_ticket_created",
        ticketId: ref.id,
        actorUid: getCurrentAuthUid(),
        actorName,
        details: `${ticketNumber} · ${payload.phoneNumber || "unbekannt"} · ${payload.category} · Einwilligung: ${consentGiven ? "Ja" : "Nein"}`
      });
      return Object.assign({ id: ref.id }, payload);
    },

    async updateVoicemailTicket(ticketId, patch, actor) {
      if (!init() || !ticketId) throw new Error("Ticket-ID fehlt.");
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Mitarbeiter");
      const updateObj = Object.assign({}, patch || {}, { updatedAt: nowMs, updatedBy: actorName });
      await db.collection("voicemail_tickets").doc(String(ticketId)).set(updateObj, { merge: true });
      try {
        const supPatch = { updatedAt: nowMs };
        if (updateObj.status) supPatch.status = updateObj.status === "erledigt" ? "erledigt" : (updateObj.assignedToName ? "in_bearbeitung" : "offen");
        if (updateObj.assignedToName !== undefined) supPatch.assignedToName = updateObj.assignedToName;
        if (updateObj.assignedToUid !== undefined) supPatch.assignedToUid = updateObj.assignedToUid;
        if (updateObj.customerUid !== undefined) supPatch.customerUid = updateObj.customerUid;
        if (updateObj.customerName !== undefined) supPatch.customerName = updateObj.customerName;
        await db.collection("support_tickets").doc("vm_" + String(ticketId)).set(supPatch, { merge: true });
      } catch (_) {}
      await db.collection("voicemail_audit_log").add({
        timestamp: nowMs,
        action: "voicemail_ticket_updated",
        ticketId: String(ticketId),
        actorUid: getCurrentAuthUid(),
        actorName,
        details: `Ticket aktualisiert (${Object.keys(patch || {}).join(", ")})`
      });
    },

    async deleteVoicemailTicket(ticketId, audioStoragePath, actor) {
      if (!init() || !ticketId) throw new Error("Ticket-ID fehlt.");
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Admin");
      await db.collection("voicemail_tickets").doc(String(ticketId)).delete();
      try { await db.collection("support_tickets").doc("vm_" + String(ticketId)).delete(); } catch (_) {}
      if (audioStoragePath && storage) {
        try { await storage.ref(String(audioStoragePath)).delete(); } catch (_) {}
      }
      await db.collection("voicemail_audit_log").add({
        timestamp: nowMs,
        action: "voicemail_ticket_deleted",
        ticketId: String(ticketId),
        actorUid: getCurrentAuthUid(),
        actorName,
        details: `Anruf-Ticket & Audio echt in Cloud/Storage gelöscht (${ticketId})`
      });
    },

    subscribeVoicemailBlocklist(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("voicemail_blocklist").orderBy("createdAt", "desc").onSnapshot(
        snap => {
          const list = snap.docs.map(doc => Object.assign({ id: doc.id }, doc.data() || {}));
          onUpdate(list, { source: "Cloud (voicemail_blocklist)", syncedAt: Date.now() });
        },
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    async addVoicemailBlockedNumber(phone, reason, actor) {
      if (!init()) throw new Error("Cloud nicht initialisiert");
      const clean = String(phone || "").trim();
      if (!clean) throw new Error("Rufnummer fehlt.");
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Admin");
      await db.collection("voicemail_blocklist").add({
        phoneNumber: clean,
        reason: String(reason || "Spam / unerwünscht").trim(),
        createdAt: nowMs,
        createdBy: actorName
      });
      await db.collection("voicemail_audit_log").add({
        timestamp: nowMs,
        action: "voicemail_number_blocked",
        actorUid: getCurrentAuthUid(),
        actorName,
        details: `Nummer gesperrt: ${clean} (${reason || "Spam"})`
      });
    },

    async removeVoicemailBlockedNumber(docId, actor) {
      if (!init() || !docId) return;
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Admin");
      await db.collection("voicemail_blocklist").doc(String(docId)).delete();
      await db.collection("voicemail_audit_log").add({
        timestamp: nowMs,
        action: "voicemail_number_unblocked",
        actorUid: getCurrentAuthUid(),
        actorName,
        details: `Sperre aufgehoben (${docId})`
      });
    },

    subscribeVoicemailAuditLogs(onUpdate, onError, limitCount = 80) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("voicemail_audit_log").orderBy("timestamp", "desc").limit(limitCount).onSnapshot(
        snap => {
          const list = snap.docs.map(doc => Object.assign({ id: doc.id }, doc.data() || {}));
          onUpdate(list, { source: "Cloud (voicemail_audit_log)", syncedAt: Date.now() });
        },
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    async uploadVoicemailGreetingAudio(file) {
      if (!init() || !file) throw new Error("Datei fehlt.");
      if (!storage) throw new Error("Firebase Storage nicht initialisiert.");
      const safeName = String(file.name || "ansage.mp3").replace(/[^a-zA-Z0-9._-]/g, "_");
      const storagePath = `voicemail_audio/greetings/${Date.now()}_${safeName}`;
      const ref = storage.ref(storagePath);
      await ref.put(file, { contentType: file.type || "audio/mpeg" });
      const url = await ref.getDownloadURL();
      return { url, storagePath, fileName: safeName };
    },

    // =========================================================================
    // MEIN FITNESSSTUDIO (MARKE, UNTERNEHMENSDATEN & GALERIE – AUFGABE 7)
    // =========================================================================
    subscribeBrandProfile(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("admin_config").doc("brand_profile").onSnapshot(
        snap => onUpdate(snap.exists ? (snap.data() || {}) : {}, { source: "Cloud (admin_config/brand_profile)", syncedAt: Date.now() }),
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    async saveBrandProfile(profile, actor) {
      if (!init()) throw new Error("Cloud nicht initialisiert");
      const cu = actor || {};
      if (cu.role === "staff" && !(cu.permissions && cu.permissions.admin)) {
        throw new Error("Zugriff verweigert: Nur Admins dürfen 'Mein Fitnessstudio' ändern.");
      }
      const nowMs = Date.now();
      const actorName = String(cu.view_username || cu.firstName || "Admin");
      const companyName = String((profile && profile.companyName) || "").trim();
      const legalForm = String((profile && profile.legalForm) || "").trim();
      const legalFormCustom = String((profile && profile.legalFormCustom) || "").trim();
      const effectiveLegalForm = legalForm === "sonstige" ? legalFormCustom : legalForm;
      const fullLegalName = [companyName, effectiveLegalForm].filter(Boolean).join(" ").trim() || companyName;
      const shortName = String((profile && profile.shortName) || "").trim() || companyName || "FitnessKind";

      // Getrennte Adressfelder (wie im Rest der Software: street, houseNumber, zipCode, city)
      const street = String((profile && profile.street) || "").trim();
      const houseNumber = String((profile && profile.houseNumber) || "").trim();
      const zipCode = String((profile && profile.zipCode) || "").trim();
      const city = String((profile && profile.city) || "").trim();
      const streetLine = [street, houseNumber].filter(Boolean).join(" ").trim();
      const cityLine = [zipCode, city].filter(Boolean).join(" ").trim();
      const composedAddress = [streetLine, cityLine].filter(Boolean).join(", ").trim()
        || String((profile && profile.address) || "").trim();

      // Hauptbild-URL & Typ immer durchgaengig mitschreiben (Android-Fix + Heilung alter Dokumente)
      const mediaItems = Array.isArray(profile && profile.mediaItems) ? profile.mediaItems : [];
      const primaryMediaId = String((profile && profile.primaryMediaId) || "");
      const primaryItem = mediaItems.find(m => m && m.id === primaryMediaId) || mediaItems[0] || null;
      const primaryMediaUrl = primaryItem && primaryItem.url ? String(primaryItem.url).trim() : "";
      const primaryMediaType = primaryItem && primaryItem.type ? String(primaryItem.type).trim() : "";

      const payload = {
        companyName,
        legalForm,
        legalFormCustom,
        effectiveLegalForm,
        fullLegalName,
        shortName,
        street,
        houseNumber,
        zipCode,
        city,
        address: composedAddress,
        phone: String((profile && profile.phone) || "").trim(),
        email: String((profile && profile.email) || "").trim(),
        website: String((profile && profile.website) || "").trim(),
        managingDirector: String((profile && profile.managingDirector) || "").trim(),
        commercialRegister: String((profile && profile.commercialRegister) || "").trim(),
        vatId: String((profile && profile.vatId) || "").trim(),
        openingHours: String((profile && profile.openingHours) || "").trim(),
        socialInstagram: String((profile && profile.socialInstagram) || "").trim(),
        socialTiktok: String((profile && profile.socialTiktok) || "").trim(),
        socialFacebook: String((profile && profile.socialFacebook) || "").trim(),
        socialYoutube: String((profile && profile.socialYoutube) || "").trim(),
        syncToBriefkopf: profile && profile.syncToBriefkopf !== false,
        mediaItems,
        primaryMediaId: primaryItem ? String(primaryItem.id || primaryMediaId) : "",
        primaryMediaUrl,
        primaryMediaType,
        updatedAt: nowMs,
        updatedBy: actorName
      };
      await db.collection("admin_config").doc("brand_profile").set(payload, { merge: true });
      if (payload.syncToBriefkopf && payload.fullLegalName) {
        try {
          const briefkopfPayload = {
            companyName: payload.fullLegalName,
            street: streetLine || undefined,
            streetName: street || undefined,
            houseNumber: houseNumber || undefined,
            zipCode: zipCode || undefined,
            city: city || undefined,
            address: composedAddress || undefined,
            phone: payload.phone || undefined,
            email: payload.email || undefined,
            website: payload.website || undefined,
            managingDirector: payload.managingDirector || undefined,
            commercialRegister: payload.commercialRegister || undefined,
            vatId: payload.vatId || undefined,
            updatedAt: nowMs,
            updatedBy: actorName
          };
          Object.keys(briefkopfPayload).forEach(k => { if (briefkopfPayload[k] === undefined) delete briefkopfPayload[k]; });
          await db.collection("webtool_config").doc("briefkopf").set(briefkopfPayload, { merge: true });
        } catch (_) {}
      }
      await db.collection("brand_audit_log").add({
        timestamp: nowMs,
        action: "brand_profile_saved",
        actorUid: getCurrentAuthUid(),
        actorName,
        details: `Langname: ${payload.fullLegalName || "—"} · Kurzname: ${payload.shortName} · Adresse: ${composedAddress || "—"} · Medien: ${payload.mediaItems.length} · Hauptbild: ${primaryMediaUrl ? "gesetzt" : "keins"}`
      });
      return payload;
    },

    subscribeLegalTexts(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("admin_config").doc("legal_texts").onSnapshot(
        snap => {
          const data = snap.exists ? (snap.data() || {}) : {};
          onUpdate(data, { source: "Cloud (admin_config/legal_texts)", syncedAt: Date.now() });
        },
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    async saveLegalTexts(textsMap, actor) {
      if (!init()) throw new Error("Cloud nicht initialisiert");
      const cu = actor || {};
      if (cu.role === "staff" && !(cu.permissions && cu.permissions.admin)) {
        throw new Error("Zugriff verweigert: Nur Admins dürfen Rechtstexte ändern.");
      }
      const nowMs = Date.now();
      const actorName = String(cu.view_username || cu.firstName || "Admin");
      const cleanTexts = {};
      const src = textsMap && typeof textsMap === "object" ? textsMap : {};
      Object.keys(src).slice(0, 15).forEach(key => {
        const item = src[key] || {};
        cleanTexts[key] = {
          key: String(key),
          title: String(item.title || key).trim().slice(0, 120),
          content: String(item.content || "").trim().slice(0, 40000),
          versionDate: String(item.versionDate || "").trim().slice(0, 40),
          active: item.active !== false,
          webUrl: String(item.webUrl || "").trim().slice(0, 500),
          updatedAt: Number(item.updatedAt || nowMs) || nowMs,
          updatedBy: String(item.updatedBy || actorName).slice(0, 120)
        };
      });
      const payload = {
        texts: cleanTexts,
        updatedAt: nowMs,
        updatedBy: actorName
      };
      await db.collection("admin_config").doc("legal_texts").set(payload, { merge: true });
      const activeCount = Object.values(cleanTexts).filter(t => t.active && t.content).length;
      await db.collection("brand_audit_log").add({
        timestamp: nowMs,
        action: "legal_texts_saved",
        actorUid: getCurrentAuthUid(),
        actorName,
        details: `Rechtstexte gespeichert · Aktiv & befüllt: ${activeCount} von ${Object.keys(cleanTexts).length}`
      });
      return payload;
    },

    subscribeBrandAuditLogs(onUpdate, onError, limitCount = 60) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("brand_audit_log").orderBy("timestamp", "desc").limit(limitCount).onSnapshot(
        snap => {
          const list = snap.docs.map(doc => Object.assign({ id: doc.id }, doc.data() || {}));
          onUpdate(list, { source: "Cloud (brand_audit_log)", syncedAt: Date.now() });
        },
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    async uploadBrandMedia(file, mediaType) {
      if (!init() || !file) throw new Error("Datei fehlt.");
      const safeName = String(file.name || "brand_media").replace(/[^a-zA-Z0-9._-]/g, "_");
      const storagePath = `brand_media/${mediaType || "photo"}/${Date.now()}_${safeName}`;
      if (storage) {
        try {
          const ref = storage.ref(storagePath);
          await ref.put(file, { contentType: file.type || "image/png" });
          const url = await ref.getDownloadURL();
          return { url, storagePath, fileName: safeName, contentType: file.type || "image/png" };
        } catch (_) {}
      }
      if (typeof this.uploadBannerMedia === "function") {
        const res = await this.uploadBannerMedia(file, "brand_" + (mediaType || "photo"));
        return { url: (res && res.url) || "", storagePath: (res && res.path) || "", fileName: safeName, contentType: file.type || "image/png" };
      }
      throw new Error("Cloud-Medien-Upload nicht verfügbar.");
    },

    async deleteBrandMedia(storagePath) {
      if (!storagePath || !init() || !storage) return;
      try { await storage.ref(String(storagePath)).delete(); } catch (_) {}
    },

    // =========================================================================
    // BITME NEU: CLOUD STORAGE & STRUKTURIERTE DATEN (kein natives 3D)
    // =========================================================================
    async uploadBitMeRender(ownerId, blob, ext, isTemplate) {
      if (!init() || !blob) throw new Error("Render-Daten fehlen.");
      const safeExt = String(ext || "png").toLowerCase() === "gif" ? "gif" : "png";
      const contentType = safeExt === "gif" ? "image/gif" : "image/png";
      const safeOwner = String(ownerId || getCurrentAuthUid() || "studio").replace(/[^a-zA-Z0-9_-]/g, "_");
      const storagePath = isTemplate
        ? `bitme_templates/tpl_${Date.now()}_${safeOwner}.${safeExt}`
        : `bitme_renders/${safeOwner}/avatar_${Date.now()}.${safeExt}`;
      if (storage) {
        const ref = storage.ref(storagePath);
        await ref.put(blob, { contentType });
        const url = await ref.getDownloadURL();
        return { url, storagePath, contentType, ext: safeExt };
      }
      throw new Error("Firebase Storage nicht initialisiert.");
    },

    async saveUserBitMe(uid, bitMeProfile, imageUrl, storagePath, useBitMeAvatar) {
      if (!init() || !uid) throw new Error("Benutzer-ID fehlt.");
      const nowMs = Date.now();
      const baseProfile = (typeof window !== "undefined" && window.FKBitMe && typeof window.FKBitMe.toCloudProfile === "function")
        ? window.FKBitMe.toCloudProfile(bitMeProfile || {})
        : Object.assign({}, bitMeProfile || {});
      const cleanProfile = Object.assign({}, baseProfile, {
        updatedAt: nowMs
      });
      // WICHTIG: profilePicUrl bleibt zu 100 % unberuehrt!
      await db.collection("users").doc(String(uid)).set({
        bitMeProfile: cleanProfile,
        bitMeImageUrl: String(imageUrl || ""),
        bitMeImagePath: String(storagePath || ""),
        useBitMeAvatar: useBitMeAvatar !== false,
        bitMeUpdatedAt: nowMs
      }, { merge: true });
      return { ok: true, updatedAt: nowMs, bitMeImageUrl: String(imageUrl || ""), bitMeProfile: cleanProfile };
    },

    async deleteUserBitMe(uid, storagePath) {
      if (!init() || !uid) throw new Error("Benutzer-ID fehlt.");
      if (storagePath && storage) {
        try { await storage.ref(String(storagePath)).delete(); } catch (_) {}
      }
      // WICHTIG: Normales Community-Profilbild (profilePicUrl) bleibt unveraendert erhalten!
      await db.collection("users").doc(String(uid)).set({
        useBitMeAvatar: false,
        bitMeImageUrl: "",
        bitMeImagePath: "",
        bitMeUpdatedAt: Date.now()
      }, { merge: true });
      return { ok: true };
    },

    async saveProfileDisplayMode(userOrUid, mode) {
      if (!init()) throw new Error("Cloud nicht initialisiert.");
      const cleanMode = (mode === "photo" || mode === "bitme" || mode === "flip") ? mode : "";
      if (!cleanMode) throw new Error("Ungültige Anzeige-Auswahl (erwartet: Mein Foto, Mein BitMe oder Abwechselnd).");
      const ref = await resolveUserDocRef(userOrUid);
      if (!ref) throw new Error("Nutzerkonto in der Cloud nicht gefunden.");
      const nowMs = Date.now();
      await ref.set({
        profileDisplayMode: cleanMode,
        profileDisplayModeUpdatedAt: nowMs,
        useBitMeAvatar: cleanMode === "bitme",
        updatedAt: nowMs
      }, { merge: true });
      return { ok: true, profileDisplayMode: cleanMode, updatedAt: nowMs };
    },

    subscribeBitMeTemplates(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert – bitte Verbindung prüfen."));
        return () => {};
      }
      const unsub = db.collection("bitme_templates").orderBy("updatedAt", "desc").limit(80).onSnapshot(
        snap => {
          const list = snap.docs.map(doc => Object.assign({ id: doc.id }, doc.data() || {}));
          const fromCache = Boolean(snap.metadata && snap.metadata.fromCache);
          onUpdate(list, {
            source: fromCache
              ? "Cloud Cache (Firestore bitme_templates · Firebase Storage)"
              : "Cloud Live (Firestore bitme_templates + Firebase Storage)",
            syncedAt: Date.now(),
            fromCache
          });
        },
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    async fetchBitMeTemplatesFresh() {
      if (!init()) throw new Error("Cloud nicht initialisiert.");
      const snap = await db.collection("bitme_templates").orderBy("updatedAt", "desc").limit(80).get({ source: "server" });
      const list = snap.docs.map(doc => Object.assign({ id: doc.id }, doc.data() || {}));
      return {
        list,
        meta: {
          source: "Cloud Live Server (Firestore bitme_templates + Firebase Storage, ohne Cache)",
          syncedAt: Date.now(),
          fromCache: false
        }
      };
    },

    async replaceBitMeCloudSprite(docId, fileBlob, actor, existingDoc) {
      if (!init() || !docId || !fileBlob) throw new Error("Vorlagen-ID oder Sprite-Datei fehlt.");
      if (!storage) throw new Error("Firebase Storage nicht initialisiert.");
      const nowMs = Date.now();
      const nowBerlin = new Date(nowMs).toLocaleString("de-DE", {
        timeZone: "Europe/Berlin",
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      }) + " Uhr (MEZ)";
      const nextVersion = Math.max(1, Number((existingDoc && existingDoc.version) || 1) + 1);
      const safeId = String(docId).replace(/[^a-zA-Z0-9_-]/g, "_");
      const storagePath = `bitme_templates/${safeId}_v${nextVersion}_${nowMs}.png`;
      const ref = storage.ref(storagePath);
      await ref.put(fileBlob, {
        contentType: "image/png",
        cacheControl: "public, max-age=300, must-revalidate"
      });
      const url = await ref.getDownloadURL();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Studio Admin");
      const prevCfg = (existingDoc && existingDoc.config && typeof existingDoc.config === "object")
        ? JSON.parse(JSON.stringify(existingDoc.config))
        : {};
      const prevCm = (prevCfg.cloudModel && typeof prevCfg.cloudModel === "object") ? prevCfg.cloudModel : {};
      const nextCatalogVer = `v${nextVersion}.${new Date(nowMs).toISOString().slice(0, 10).replace(/-/g, "")}`;
      prevCfg.updatedAt = nowMs;
      prevCfg.cloudModel = Object.assign({}, prevCm, {
        modelId: prevCm.modelId || safeId,
        title: prevCm.title || (existingDoc && existingDoc.name) || safeId,
        spriteFullUrl: url,
        spriteHeadUrl: url,
        spriteFullPath: storagePath,
        spriteHeadPath: storagePath,
        catalogVersion: nextCatalogVer,
        syncedAtMs: nowMs,
        syncedAtBerlin: nowBerlin,
        storageBackend: "Firebase Storage (fitnessapp-c2e81.firebasestorage.app)"
      });
      const payload = {
        name: String((existingDoc && existingDoc.name) || safeId).slice(0, 120),
        promptUsed: String((existingDoc && existingDoc.promptUsed) || "Cloud-Sprite (Admin-Update)").slice(0, 600),
        imageUrl: url,
        storagePath,
        ext: "png",
        version: nextVersion,
        license: String((existingDoc && existingDoc.license) || "Meshy AI (fk.erik23, Seite 1) · FitnessKind Cloud-Sprite").slice(0, 200),
        config: prevCfg,
        updatedAt: nowMs,
        updatedBy: actorName
      };
      await db.collection("bitme_templates").doc(String(docId)).set(payload, { merge: true });
      return Object.assign({ id: String(docId) }, payload);
    },

    async saveBitMeTemplate(tpl, actor) {
      if (!init()) throw new Error("Cloud nicht initialisiert.");
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.firstName)) || "Studio Manager");
      const docId = tpl && tpl.id ? String(tpl.id) : ("tpl_" + nowMs);
      const rawCfg = (tpl && tpl.config && typeof tpl.config === "object") ? tpl.config : {};
      const compactCfg = (typeof window !== "undefined" && window.FKBitMe && typeof window.FKBitMe.toCloudProfile === "function")
        ? window.FKBitMe.toCloudProfile(rawCfg)
        : rawCfg;
      const payload = {
        name: String((tpl && tpl.name) || "BitMe Vorlage").trim().slice(0, 100),
        promptUsed: String((tpl && tpl.promptUsed) || "").trim().slice(0, 600),
        imageUrl: String((tpl && tpl.imageUrl) || ""),
        storagePath: String((tpl && tpl.storagePath) || ""),
        ext: String((tpl && tpl.ext) || "png"),
        version: Math.max(1, Number((tpl && tpl.version) || 1)),
        license: "FitnessKind Eigenentwicklung (lizenzfrei)",
        config: compactCfg,
        updatedAt: nowMs,
        updatedBy: actorName
      };
      await db.collection("bitme_templates").doc(docId).set(payload, { merge: true });
      return Object.assign({ id: docId }, payload);
    },

    async deleteBitMeTemplate(docId, storagePath) {
      if (!init() || !docId) throw new Error("Vorlagen-ID fehlt.");
      await db.collection("bitme_templates").doc(String(docId)).delete();
      if (storagePath && storage) {
        try { await storage.ref(String(storagePath)).delete(); } catch (_) {}
      }
      return { ok: true };
    },

    subscribeBitMeRenderProvider(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("webtool_config").doc("bitme_render_provider").onSnapshot(
        snap => onUpdate(snap.exists ? (snap.data() || {}) : {}, { source: "Cloud (webtool_config/bitme_render_provider)", syncedAt: Date.now() }),
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    subscribeBitMeGeneratorPublicConfig(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("public_config").doc("bitme_generator").onSnapshot(
        snap => {
          const fromCache = Boolean(snap.metadata && snap.metadata.fromCache);
          onUpdate(snap.exists ? (snap.data() || {}) : {}, {
            source: fromCache
              ? "Cloud Cache (Firestore public_config/bitme_generator)"
              : "Cloud Live (Firestore public_config/bitme_generator)",
            syncedAt: Date.now(),
            fromCache
          });
        },
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    async fetchBitMeGeneratorPublicConfigFresh() {
      if (!init()) throw new Error("Cloud nicht initialisiert.");
      const snap = await db.collection("public_config").doc("bitme_generator").get({ source: "server" });
      return {
        config: snap.exists ? (snap.data() || {}) : {},
        meta: {
          source: "Cloud Live Server (Firestore public_config/bitme_generator)",
          syncedAt: Date.now()
        }
      };
    },

    async saveBitMeRenderProvider(cfg, actor) {
      if (!init()) throw new Error("Cloud nicht initialisiert.");
      const nowMs = Date.now();
      const nowBerlin = new Date(nowMs).toLocaleString("de-DE", {
        timeZone: "Europe/Berlin",
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      }) + " Uhr (MEZ)";
      const rawActorName = String((actor && (actor.view_username || actor.firstName)) || "Studio Admin").trim();
      const safeActorName = rawActorName.replace(/@.*/, "").replace(/[\r\n]/g, " ").trim().slice(0, 100) || "Studio Admin";
      const c = cfg && typeof cfg === "object" ? cfg : {};
      const allowedMotors = ["disabled", "motor_a_meshy", "motor_a_tripo", "motor_b_gpu"];
      const activeMotor = allowedMotors.includes(c.activeMotor) ? c.activeMotor : "disabled";
      const enabled = activeMotor === "disabled" ? false : Boolean(c.enabled);
      const killSwitch = Boolean(c.killSwitch);
      const stylizeEnabled = c.stylizeEnabled !== false;
      const monthlyLimitDefault = Math.max(0, Math.min(50, Math.round(Number(c.monthlyLimitDefault != null ? c.monthlyLimitDefault : 3) || 0)));
      const globalMonthlyBudgetEur = Math.max(0, Math.min(10000, Number(c.globalMonthlyBudgetEur != null ? c.globalMonthlyBudgetEur : 50) || 0));
      const estimatedCostPerJobEur = Math.max(0, Math.min(50, Number(c.estimatedCostPerJobEur != null ? c.estimatedCostPerJobEur : 0.35) || 0.35));
      const workerBaseUrl = String(c.workerBaseUrl || "").trim().replace(/\/+$/, "");
      if (workerBaseUrl && !/^https:\/\//i.test(workerBaseUrl)) {
        throw new Error("Die Worker-URL muss mit https:// beginnen.");
      }
      const cleanTariffs = {};
      const rawTariffs = (c.tariffLimits && typeof c.tariffLimits === "object") ? c.tariffLimits : {};
      ["standard", "basic", "premium", "vip"].forEach(k => {
        const val = rawTariffs[k];
        if (val !== undefined && val !== null && val !== "") {
          cleanTariffs[k] = Math.max(0, Math.min(50, Math.round(Number(val) || 0)));
        }
      });
      if (!Object.keys(cleanTariffs).length) {
        cleanTariffs.standard = monthlyLimitDefault;
        cleanTariffs.basic = monthlyLimitDefault;
        cleanTariffs.premium = Math.min(50, Math.max(monthlyLimitDefault, 5));
        cleanTariffs.vip = Math.min(50, Math.max(monthlyLimitDefault, 8));
      }
      const secretRefRe = /^projects\/[A-Za-z0-9_-]+\/secrets\/[A-Za-z0-9_-]+(\/versions\/[A-Za-z0-9_-]+)?$/;
      const secretRefMeshy = String(c.secretRefMeshy || "").trim();
      const secretRefTripo = String(c.secretRefTripo || "").trim();
      if (secretRefMeshy && !secretRefRe.test(secretRefMeshy)) {
        throw new Error("Ungültige Secret-Manager-Referenz für Meshy (erwartet: projects/<projekt>/secrets/<name>/versions/latest).");
      }
      if (secretRefTripo && !secretRefRe.test(secretRefTripo)) {
        throw new Error("Ungültige Secret-Manager-Referenz für Tripo3D (erwartet: projects/<projekt>/secrets/<name>/versions/latest).");
      }
      const privacyNoticeText = String(
        c.privacyNoticeText ||
        "Dein Selfie wird privat hochgeladen, optional über Google Vertex AI (EU) im FitnessKind-Stil vereinheitlicht und zur 3D-Erzeugung an den externen 3D-Dienst (Motor A: Meshy / Tripo3D, USA/Global; Aufbewahrung gemäß Anbieter-API, keine Weitergabe an Dritte durch FitnessKind) übertragen. Dein Roh-Selfie wird direkt nach Abschluss oder Fehler sowie automatisch spätestens nach 24 Stunden gelöscht. Dein normales Profilbild (profilePicUrl) wird niemals überschrieben."
      ).trim().slice(0, 1180);

      // Strikt KEIN Klartext-API-Key in Firestore!
      const adminPayload = {
        contractVersion: "1.0.0",
        activeMotor,
        enabled,
        killSwitch,
        workerBaseUrl,
        stylizeEnabled,
        stylizeModel: String(c.stylizeModel || "gemini-2.5-flash-image").trim().slice(0, 120),
        stylizeRegion: String(c.stylizeRegion || "europe-west4").trim().slice(0, 64),
        monthlyLimitDefault,
        tariffLimits: cleanTariffs,
        globalMonthlyBudgetEur,
        estimatedCostPerJobEur,
        motorAPreferred: (c.motorAPreferred === "tripo" ? "tripo" : "meshy"),
        motorBStatus: "phase_2_prepared",
        secretRefMeshy: secretRefMeshy || "projects/fitnessapp-c2e81/secrets/MESHY_API_KEY/versions/latest",
        secretRefTripo: secretRefTripo || "projects/fitnessapp-c2e81/secrets/TRIPO_API_KEY/versions/latest",
        status: killSwitch
          ? "not_aus_aktiv"
          : (enabled ? "aktiv" : "deaktiviert"),
        updatedAt: nowMs,
        updatedAtBerlin: nowBerlin,
        updatedBy: safeActorName
      };

      const publicPayload = {
        contractVersion: "1.0.0",
        enabled,
        killSwitch,
        activeMotor,
        workerBaseUrl,
        stylizeEnabled,
        monthlyLimitDefault,
        tariffLimits: cleanTariffs,
        privacyNoticeText,
        updatedAt: nowMs,
        updatedAtBerlin: nowBerlin,
        updatedBy: safeActorName
      };

      await db.collection("webtool_config").doc("bitme_render_provider").set(adminPayload, { merge: true });
      await db.collection("public_config").doc("bitme_generator").set(publicPayload, { merge: true });
      return Object.assign({}, adminPayload, { privacyNoticeText });
    },

    subscribeBitMeGenerationJob(jobId, onUpdate, onError) {
      if (!init() || !jobId) return () => {};
      const unsub = db.collection("bitme_generation_jobs").doc(String(jobId)).onSnapshot(
        snap => {
          if (!snap.exists) return;
          onUpdate(Object.assign({ jobId: snap.id }, snap.data() || {}));
        },
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    subscribeBitMeUserUsage(uid, monthKey, onUpdate, onError) {
      if (!init() || !uid) return () => {};
      const mk = monthKey || (() => {
        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Europe/Berlin",
          year: "numeric",
          month: "2-digit"
        }).formatToParts(new Date());
        const y = (parts.find(p => p.type === "year") || {}).value || String(new Date().getFullYear());
        const m = (parts.find(p => p.type === "month") || {}).value || String(new Date().getMonth() + 1).padStart(2, "0");
        return `${y}-${m}`;
      })();
      const docId = `${uid}_${mk}`;
      const unsub = db.collection("bitme_usage").doc(docId).onSnapshot(
        snap => {
          onUpdate(snap.exists ? (snap.data() || {}) : { uid, monthKey: mk, usedCount: 0, activeJobId: "" }, {
            source: "Cloud Live (Firestore bitme_usage)",
            syncedAt: Date.now()
          });
        },
        err => { if (typeof onError === "function") onError(err); }
      );
      return trackUnsub(unsub);
    },

    async getFirebaseIdToken(forceRefresh) {
      if (!init() || !auth || !auth.currentUser) {
        throw new Error("Bitte zuerst mit deinem FitnessKind-Konto anmelden.");
      }
      return await auth.currentUser.getIdToken(!!forceRefresh);
    },

    async uploadBitMeSelfieInput(uid, blob) {
      if (!init() || !uid || !blob) throw new Error("Selfie-Datei oder Benutzer-ID fehlt.");
      if (!storage) throw new Error("Firebase Storage nicht initialisiert.");
      const maxBytes = 5 * 1024 * 1024;
      if (Number(blob.size || 0) > maxBytes) {
        throw new Error("Das Foto ist größer als 5 MB. Bitte kleineres Bild wählen.");
      }
      const mime = String(blob.type || "image/jpeg").toLowerCase();
      const allowed = ["image/jpeg", "image/png", "image/webp"];
      const finalMime = allowed.includes(mime) ? mime : "image/jpeg";
      const ext = finalMime === "image/png" ? "png" : (finalMime === "image/webp" ? "webp" : "jpg");
      const rand = Math.random().toString(36).slice(2, 10);
      const storagePath = `bitme_selfie_inputs/${uid}/selfie_${Date.now()}_${rand}.${ext}`;
      const ref = storage.ref(storagePath);
      // Strikte Privatsphaere: KEIN getDownloadURL() — der Worker liest ueber Admin-SDK und loescht sofort!
      await ref.put(blob, {
        contentType: finalMime,
        cacheControl: "no-store, private"
      });
      return { storagePath, sizeBytes: Number(blob.size || 0), contentType: finalMime };
    },

    async deleteBitMeSelfieInput(storagePath) {
      if (!init() || !storage || !storagePath) return { ok: false };
      try {
        await storage.ref(String(storagePath)).delete();
        return { ok: true };
      } catch (_) {
        return { ok: false };
      }
    },

    async callBitMeWorker(workerBaseUrl, path, opts) {
      const base = String(workerBaseUrl || "").trim().replace(/\/+$/, "");
      if (!base || !/^https:\/\//i.test(base)) {
        throw new Error("Kein gültiger Cloud-Worker konfiguriert (public_config/bitme_generator.workerBaseUrl fehlt).");
      }
      const options = opts || {};
      const headers = Object.assign({ "Accept": "application/json" }, options.headers || {});
      if (options.auth !== false) {
        const token = await this.getFirebaseIdToken(false);
        headers["Authorization"] = "Bearer " + token;
      }
      if (options.body && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
      }
      const resp = await fetch(base + path, {
        method: options.method || "GET",
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined
      });
      let data = null;
      try { data = await resp.json(); } catch (_) {}
      if (!resp.ok) {
        const msg = (data && (data.errorGerman || data.messageDe || data.error)) || `Worker-Fehler (HTTP ${resp.status})`;
        const err = new Error(msg);
        err.status = resp.status;
        err.code = (data && (data.errorCode || data.code)) || "WORKER_ERROR";
        err.nextStepDe = (data && (data.nextStepGerman || data.nextStepDe)) || "";
        err.payload = data;
        throw err;
      }
      return data || {};
    },

    async checkBitMeWorkerHealth(workerBaseUrl) {
      return await this.callBitMeWorker(workerBaseUrl, "/api/bitme/health", { method: "GET", auth: false });
    },

    async fetchBitMeActiveJob(workerBaseUrl) {
      return await this.callBitMeWorker(workerBaseUrl, "/api/bitme/jobs/active", { method: "GET", auth: true });
    },

    async startBitMeGenerationJob(workerBaseUrl, payload) {
      const p = payload && typeof payload === "object" ? payload : {};
      const body = {
        inputStoragePath: String(p.inputStoragePath || p.selfieStoragePath || "").trim(),
        stylePreset: String(p.stylePreset || "sport_fitness").trim(),
        consentAccepted: Boolean(p.consentAccepted),
        idempotencyKey: String(p.idempotencyKey || "").trim()
      };
      return await this.callBitMeWorker(workerBaseUrl, "/api/bitme/generate", {
        method: "POST",
        auth: true,
        headers: body.idempotencyKey ? { "X-Idempotency-Key": body.idempotencyKey } : {},
        body
      });
    },

    async cleanupBitMeSelfieViaWorker(workerBaseUrl, selfieStoragePath) {
      let ok = false;
      if (workerBaseUrl && /^https:\/\//i.test(String(workerBaseUrl))) {
        try {
          await this.callBitMeWorker(workerBaseUrl, "/api/bitme/cleanup-selfie", {
            method: "POST",
            auth: true,
            body: { inputStoragePath: String(selfieStoragePath || "").trim() }
          });
          ok = true;
        } catch (_) {}
      }
      if (!ok) {
        await this.deleteBitMeSelfieInput(selfieStoragePath);
      }
      return { ok: true };
    },


    // ========================================================================
    // COMMUNITY MAP v4.0 (PRIVACY-FIRST PRESENCE, ANONYMIZED HEATMAP, SETTINGS)
    // ========================================================================
    async saveUserMapSettings(uid, mapSettings, discoveredCells) {
      if (!init() || !uid) throw new Error("Benutzer-ID fehlt.");
      const nowMs = Date.now();
      const s = mapSettings && typeof mapSettings === "object" ? mapSettings : {};
      const shareMode = ["none", "friends", "community"].includes(s.shareMode) ? s.shareMode : "none";
      const precision = s.precision === "exact" ? "exact" : "approx";
      const cleanSettings = {
        shareMode,
        precision,
        ghostMode: s.ghostMode !== false && shareMode === "none" ? true : !!s.ghostMode,
        layerWeather: s.layerWeather !== false,
        layerHeatmap: !!s.layerHeatmap,
        layerStudios: s.layerStudios !== false,
        layerFriends: s.layerFriends !== false,
        discoverEnabled: !!s.discoverEnabled,
        mapNotifications: !!s.mapNotifications,
        consentAcceptedAt: Number(s.consentAcceptedAt || 0) || 0,
        discoveredCells: Array.isArray(discoveredCells) ? discoveredCells.slice(0, 500).map(String) : [],
        updatedAt: nowMs
      };
      // Datenschutz: strikt in owner-only Subcollection (Mitarbeiter haben KEINEN Lesezugriff!)
      await db.collection("users").doc(String(uid)).collection("private_map").doc("settings").set(cleanSettings, { merge: false });
      return cleanSettings;
    },

    async loadUserMapSettings(uid) {
      if (!init() || !uid) return null;
      try {
        const snap = await db.collection("users").doc(String(uid)).collection("private_map").doc("settings").get();
        return snap.exists ? (snap.data() || null) : null;
      } catch (_) {
        return null;
      }
    },

    async saveCommunityMapPresence(uid, raw) {
      if (!init() || !uid) throw new Error("Benutzer-ID fehlt.");
      const nowMs = Date.now();
      const d = raw && typeof raw === "object" ? raw : {};
      const shareMode = ["none", "friends", "community"].includes(d.shareMode) ? d.shareMode : "none";
      const precision = d.precision === "exact" ? "exact" : "approx";
      const ghostMode = shareMode === "none" ? true : !!d.ghostMode;

      let lat = Number.isFinite(Number(d.lat)) ? Number(d.lat) : null;
      let lng = Number.isFinite(Number(d.lng)) ? Number(d.lng) : null;
      if (ghostMode || shareMode === "none") {
        // Datenschutz: im Geist-Modus / bei Niemand keine Standortdaten fuer andere speichern
        lat = null;
        lng = null;
      } else if (lat != null && lng != null && precision === "approx") {
        // Stadtteil-Genauigkeit (~1,2 km Raster) statt exakter Adresse
        lat = Math.round(lat / 0.012) * 0.012;
        lng = Math.round(lng / 0.015) * 0.015;
      }

      const compactBitMe = (d.bitMeProfile && typeof d.bitMeProfile === "object")
        ? ((typeof window !== "undefined" && window.FKBitMe && typeof window.FKBitMe.toCloudProfile === "function")
            ? window.FKBitMe.toCloudProfile(d.bitMeProfile)
            : d.bitMeProfile)
        : null;

      // Sozialer Graph wird NUR bei shareMode == "friends" hinterlegt — niemals im Community-Modus!
      const allowedFriends = (shareMode === "friends" && !ghostMode && Array.isArray(d.allowedFriendUids))
        ? Array.from(new Set(d.allowedFriendUids.map(String).filter(Boolean))).slice(0, 500)
        : [];

      const payload = {
        uid: String(uid),
        displayName: String(d.displayName || "Mitglied").trim().slice(0, 80),
        studio: String(d.studio || "").trim().slice(0, 120),
        shareMode,
        precision,
        ghostMode,
        lat,
        lng,
        areaLabel: String(d.areaLabel || "").trim().slice(0, 120),
        bitMeImageUrl: String(d.bitMeImageUrl || "").trim().slice(0, 2048),
        bitMeUpdatedAt: Number(d.bitMeUpdatedAt || 0) || nowMs,
        allowedFriendUids: allowedFriends,
        expiresAt: nowMs + (2 * 60 * 60 * 1000),
        updatedAt: nowMs
      };
      if (compactBitMe) payload.bitMeProfile = compactBitMe;

      await db.collection("community_map_presence").doc(String(uid)).set(payload, { merge: false });
      return payload;
    },

    async deleteCommunityMapPresence(uid) {
      if (!init() || !uid) return { ok: false };
      try {
        await db.collection("community_map_presence").doc(String(uid)).delete();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: (err && err.message) || String(err) };
      }
    },

    subscribeCommunityMapPresence(myUid, onUpdate, onError) {
      if (!init() || !myUid) {
        if (typeof onError === "function") onError(new Error("Cloud oder Benutzer-ID nicht verfuegbar"));
        return () => {};
      }
      const bucket = { own: null, friends: new Map(), community: new Map() };
      const nowFilterMs = Date.now();
      const emit = () => {
        const merged = new Map();
        bucket.community.forEach((v, k) => merged.set(k, v));
        bucket.friends.forEach((v, k) => merged.set(k, v));
        if (bucket.own) merged.set(String(myUid), bucket.own);
        const nowMs = Date.now();
        const active = Array.from(merged.values()).filter(item => {
          if (!item || !item.uid) return false;
          if (item.uid === String(myUid)) return true;
          if (item.ghostMode || item.shareMode === "none") return false;
          if (item.expiresAt && Number(item.expiresAt) <= nowMs) return false;
          return Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lng));
        });
        onUpdate(active, { source: "Cloud (community_map_presence)", syncedAt: nowMs });
      };

      const handleErr = (label, err) => {
        if (typeof onError === "function") {
          const msg = (err && err.message) ? err.message : String(err || "Unbekannter Fehler");
          onError(new Error(`${label}: ${msg}`));
        }
      };

      const u1 = db.collection("community_map_presence").doc(String(myUid)).onSnapshot(
        snap => { bucket.own = snap.exists ? Object.assign({ uid: snap.id }, snap.data() || {}) : null; emit(); },
        err => handleErr("Eigener Standort", err)
      );
      const u2 = db.collection("community_map_presence")
        .where("allowedFriendUids", "array-contains", String(myUid))
        .where("shareMode", "==", "friends")
        .where("ghostMode", "==", false)
        .where("expiresAt", ">", nowFilterMs)
        .limit(150)
        .onSnapshot(
          snap => {
            bucket.friends.clear();
            snap.docs.forEach(doc => bucket.friends.set(doc.id, Object.assign({ uid: doc.id }, doc.data() || {})));
            emit();
          },
          err => handleErr("Freunde-Standorte", err)
        );
      const u3 = db.collection("community_map_presence")
        .where("shareMode", "==", "community")
        .where("ghostMode", "==", false)
        .where("expiresAt", ">", nowFilterMs)
        .limit(150)
        .onSnapshot(
          snap => {
            bucket.community.clear();
            snap.docs.forEach(doc => bucket.community.set(doc.id, Object.assign({ uid: doc.id }, doc.data() || {})));
            emit();
          },
          err => handleErr("Community-Standorte", err)
        );

      return trackUnsub(() => {
        try { u1(); } catch (_) {}
        try { u2(); } catch (_) {}
        try { u3(); } catch (_) {}
      });
    },

    subscribeCommunityMapHeatmap(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      // Serverseitig erzwungene k-Anonymitaet: nur Zellen mit mindestens 3 aktiven Personen
      const unsub = db.collection("community_map_heatmap")
        .where("activeCount", ">=", 3)
        .limit(200)
        .onSnapshot(
          snap => {
            const list = snap.docs.map(doc => Object.assign({ cellId: doc.id }, doc.data() || {}));
            onUpdate(list, { source: "Cloud (community_map_heatmap)", syncedAt: Date.now() });
          },
          err => { if (typeof onError === "function") onError(err); }
        );
      return trackUnsub(unsub);
    },

    async reportHeatmapCell(lat, lng, studioHint) {
      if (!init() || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return null;
      // Anonymisiertes ~2 km Raster — KEINE Benutzer-ID, KEINE exakte Adresse
      const qLat = Math.round(Number(lat) / 0.02) * 0.02;
      const qLng = Math.round(Number(lng) / 0.025) * 0.025;
      const cellId = `${qLat.toFixed(2)}_${qLng.toFixed(2)}`.replace(/[^0-9.\-_]/g, "");
      const ref = db.collection("community_map_heatmap").doc(cellId);
      const nowMs = Date.now();
      await db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) {
          tx.set(ref, {
            cellId,
            cellLat: Number(qLat.toFixed(4)),
            cellLng: Number(qLng.toFixed(4)),
            activeCount: 1,
            studioHint: String(studioHint || "").trim().slice(0, 120),
            source: "Aggregierte Aktivitaet (anonymisiert)",
            updatedAt: nowMs
          });
        } else {
          const prev = snap.data() || {};
          const prevTs = Number(prev.updatedAt || 0);
          const stale = (nowMs - prevTs) > (2 * 60 * 60 * 1000);
          const nextCount = stale ? 1 : Math.min(100000, Math.max(1, Number(prev.activeCount || 0) + 1));
          const upd = { activeCount: nextCount, updatedAt: nowMs };
          if (!prev.studioHint && studioHint) {
            upd.studioHint = String(studioHint).trim().slice(0, 120);
          }
          tx.update(ref, upd);
        }
      });
      return { cellId, cellLat: qLat, cellLng: qLng };
    },

    // --- Zentrale Karten-API-Konfiguration (admin_config/map_config) ---
    maskApiKey(rawKey) {
      const k = String(rawKey || "").trim();
      if (!k) return "";
      if (k.length <= 8) return k.slice(0, 2) + "…" + k.slice(-2);
      return k.slice(0, 4) + "…" + k.slice(-4);
    },

    subscribeMapConfig(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error("Cloud nicht initialisiert"));
        return () => {};
      }
      const unsub = db.collection("admin_config").doc("map_config").onSnapshot(
        snap => {
          const data = snap.exists ? (snap.data() || {}) : {};
          const apiKey = String(data.apiKey || "").trim();
          const cfg = {
            provider: String(data.provider || "carto").trim() || "carto",
            providerLabel: String(data.providerLabel || "CARTO Basemaps").trim() || "CARTO Basemaps",
            apiKey,
            apiKeyMasked: String(data.apiKeyMasked || this.maskApiKey(apiKey)).trim(),
            configured: !!apiKey,
            lastTestOk: !!data.lastTestOk,
            lastTestMessage: String(data.lastTestMessage || "").trim(),
            lastTestedAt: Number(data.lastTestedAt || 0),
            unrestrictedWarningAck: !!data.unrestrictedWarningAck,
            updatedAt: Number(data.updatedAt || 0),
            updatedBy: String(data.updatedBy || "").trim(),
            source: snap.exists ? "Cloud (admin_config/map_config)" : "Cloud (noch nicht eingerichtet)"
          };
          if (typeof onUpdate === "function") onUpdate(cfg, { source: cfg.source, syncedAt: Date.now() });
        },
        err => {
          if (typeof onError === "function") onError(err);
        }
      );
      return trackUnsub(unsub);
    },

    async getMapConfigFresh() {
      if (!init()) throw new Error("Cloud nicht initialisiert");
      const snap = await db.collection("admin_config").doc("map_config").get({ source: "server" }).catch(() =>
        db.collection("admin_config").doc("map_config").get()
      );
      const data = snap && snap.exists ? (snap.data() || {}) : {};
      const apiKey = String(data.apiKey || "").trim();
      return {
        provider: String(data.provider || "carto").trim() || "carto",
        providerLabel: String(data.providerLabel || "CARTO Basemaps").trim() || "CARTO Basemaps",
        apiKey,
        apiKeyMasked: String(data.apiKeyMasked || this.maskApiKey(apiKey)).trim(),
        configured: !!apiKey,
        lastTestOk: !!data.lastTestOk,
        lastTestMessage: String(data.lastTestMessage || "").trim(),
        lastTestedAt: Number(data.lastTestedAt || 0),
        unrestrictedWarningAck: !!data.unrestrictedWarningAck,
        updatedAt: Number(data.updatedAt || 0),
        updatedBy: String(data.updatedBy || "").trim(),
        source: snap && snap.exists ? "Cloud (admin_config/map_config)" : "Cloud (noch nicht eingerichtet)"
      };
    },

    isStrictAdminActor(actor) {
      if (!actor || typeof actor !== "object") return false;
      if (actor.isAdmin === true) return true;
      if (actor.permissions && actor.permissions.admin === true) return true;
      const role = String(actor.role || "").trim().toLowerCase();
      if (role === "staff" || role === "member" || role === "user" || role === "kunde" || role === "guest") return false;
      return role === "admin" || role === "studio_admin" || role === "owner" || role === "superadmin" || role === "inhaber" || role === "geschaeftsfuehrer" || role === "leitung";
    },

    getFirebaseAuthStatus() {
      try {
        const hasSdk = !!(global.firebase && typeof global.firebase.auth === "function");
        const curUser = hasSdk ? global.firebase.auth().currentUser : null;
        return {
          sdkLoaded: hasSdk,
          signedIn: !!(curUser && !curUser.isAnonymous),
          uid: curUser ? String(curUser.uid || "") : "",
          isAnonymous: !!(curUser && curUser.isAnonymous),
          lastAuthAttemptError: ""
        };
      } catch (e) {
        return { sdkLoaded: false, signedIn: false, uid: "", isAnonymous: false, lastAuthAttemptError: String((e && e.message) || e) };
      }
    },

    async saveMapConfig(payload, actor) {
      if (!init()) throw new Error("Cloud nicht initialisiert");
      if (!this.isStrictAdminActor(actor)) {
        throw new Error("Zugriff verweigert: Nur angemeldete Administratoren dürfen den Karten-API-Key ändern.");
      }
      const apiKey = String((payload && payload.apiKey) || "").trim();
      const masked = this.maskApiKey(apiKey);
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.displayName || actor.username)) || "Admin").replace(/@.*$/, "").trim().slice(0, 120) || "Admin";
      const actorUid = String((typeof getCurrentAuthUid === "function" ? getCurrentAuthUid() : "") || (actor && (actor.uid || actor.id || actor.save_username)) || "admin").trim().slice(0, 120);
      const docData = {
        provider: String((payload && payload.provider) || "carto").trim().slice(0, 40),
        providerLabel: String((payload && payload.providerLabel) || "CARTO Basemaps").trim().slice(0, 80),
        apiKey: apiKey.slice(0, 512),
        apiKeyMasked: masked.slice(0, 64),
        lastTestOk: !!(payload && payload.lastTestOk),
        lastTestMessage: String((payload && payload.lastTestMessage) || "").trim().slice(0, 400),
        lastTestedAt: Number((payload && payload.lastTestedAt) || nowMs),
        unrestrictedWarningAck: !!(payload && payload.unrestrictedWarningAck),
        updatedAt: nowMs,
        updatedBy: actorName
      };
      await db.collection("admin_config").doc("map_config").set(docData, { merge: true });
      // Audit-Log im strikten brand_audit_log-Schema OHNE Schluesselwert!
      try {
        await db.collection("brand_audit_log").add({
          timestamp: nowMs,
          action: "map_config_updated",
          actorUid,
          actorName,
          details: `Karten-API (${docData.providerLabel}) aktualisiert (${masked || "leer"}) · Einschränkung bestätigt: ${docData.unrestrictedWarningAck ? "Ja" : "Noch offen"} · Test: ${docData.lastTestOk ? "OK" : "Fehler/Ausstehend"}`
        });
      } catch (_) {}
      return Object.assign({ configured: !!apiKey }, docData);
    },

    async deleteMapConfig(actor) {
      if (!init()) throw new Error("Cloud nicht initialisiert");
      if (!this.isStrictAdminActor(actor)) {
        throw new Error("Zugriff verweigert: Nur angemeldete Administratoren dürfen den Karten-API-Key löschen.");
      }
      const nowMs = Date.now();
      const actorName = String((actor && (actor.view_username || actor.displayName || actor.username)) || "Admin").replace(/@.*$/, "").trim().slice(0, 120) || "Admin";
      const actorUid = String((typeof getCurrentAuthUid === "function" ? getCurrentAuthUid() : "") || (actor && (actor.uid || actor.id || actor.save_username)) || "admin").trim().slice(0, 120);
      await db.collection("admin_config").doc("map_config").set({
        provider: "carto",
        providerLabel: "CARTO Basemaps",
        apiKey: "",
        apiKeyMasked: "",
        lastTestOk: false,
        lastTestMessage: "Karten-API-Key wurde vom Admin entfernt.",
        lastTestedAt: nowMs,
        unrestrictedWarningAck: false,
        updatedAt: nowMs,
        updatedBy: actorName
      }, { merge: true });
      try {
        await db.collection("brand_audit_log").add({
          timestamp: nowMs,
          action: "map_config_deleted",
          actorUid,
          actorName,
          details: "Karten-API-Key entfernt"
        });
      } catch (_) {}
      return { ok: true, updatedAt: nowMs };
    }
  };

  global.FKCloud = FKCloud;
})(window);
