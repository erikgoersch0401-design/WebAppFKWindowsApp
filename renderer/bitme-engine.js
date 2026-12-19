/**
 * FitnessKind BitMe Avatar Engine, Prompt Render System & Interactive Editor
 *
 * Lizenz & Herkunft:
 * 100 % eigene FitnessKind Vektor-/Canvas-Eigenentwicklung (kein Bitmoji/Snapchat-Nachbau,
 * keine fremden Assets, Marken oder geschuetzten Designs). Rendert einheitliche 512x512 PNG-
 * sowie echte animierte GIF89a-Dateien direkt ohne natives 3D (SceneView/Filament-frei).
 */
(function (global) {
  "use strict";

  const ENGINE_VERSION = "2.0.0";
  const CANVAS_SIZE = 512;

  const SKIN_TONES = [
    { id: "s1", label: "Sehr hell", hex: "#fde2cc" },
    { id: "s2", label: "Hell", hex: "#f6cfb2" },
    { id: "s3", label: "Hell-Mittel", hex: "#e8b892" },
    { id: "s4", label: "Mittel", hex: "#d49b6a" },
    { id: "s5", label: "Gebraeunt", hex: "#b57a4c" },
    { id: "s6", label: "Warm-Braun", hex: "#8d5732" },
    { id: "s7", label: "Dunkelbraun", hex: "#6b3e22" },
    { id: "s8", label: "Tiefbraun", hex: "#4a2915" }
  ];

  const HAIR_STYLES = [
    { id: "short_sport", label: "Kurz Sport" },
    { id: "undercut", label: "Undercut" },
    { id: "side_part", label: "Seitenscheitel" },
    { id: "curly", label: "Locken" },
    { id: "middle_part", label: "Mittelscheitel" },
    { id: "long_straight", label: "Lang Glatt" },
    { id: "high_bun", label: "Zopf / Bun" },
    { id: "bald", label: "Glatze" }
  ];

  const HAIR_COLORS = [
    { id: "black", label: "Schwarz", hex: "#14161b" },
    { id: "dark_brown", label: "Dunkelbraun", hex: "#332118" },
    { id: "brown", label: "Braun", hex: "#63412b" },
    { id: "blonde", label: "Blond", hex: "#e4be57" },
    { id: "platinum", label: "Platinblond", hex: "#f1e3b4" },
    { id: "red", label: "Rot", hex: "#b73720" },
    { id: "copper", label: "Kupfer", hex: "#c9682a" },
    { id: "gray", label: "Grau", hex: "#9ca3af" },
    { id: "white", label: "Silberweiss", hex: "#e5e7eb" },
    { id: "blue", label: "Blau-Akzent", hex: "#2563eb" }
  ];

  const EYE_STYLES = [
    { id: "sport", label: "Sportlich" },
    { id: "round", label: "Rund" },
    { id: "almond", label: "Mandelform" },
    { id: "focused", label: "Fokussiert" }
  ];

  const EYE_COLORS = [
    { id: "brown", label: "Braun", hex: "#4d2f1a" },
    { id: "blue", label: "Blau", hex: "#2563eb" },
    { id: "green", label: "Gruen", hex: "#15803d" },
    { id: "gray", label: "Grau", hex: "#64748b" },
    { id: "amber", label: "Bernstein", hex: "#b45309" },
    { id: "hazel", label: "Haselnuss", hex: "#7c5832" }
  ];

  const MOUTH_STYLES = [
    { id: "smile", label: "Freundlich" },
    { id: "broad_smile", label: "Breites Laecheln" },
    { id: "determined", label: "Entschlossen" },
    { id: "neutral", label: "Neutral" },
    { id: "smirk", label: "Sport-Grinsen" }
  ];

  const BEARD_STYLES = [
    { id: "none", label: "Kein Bart" },
    { id: "stubble", label: "Dreitagebart" },
    { id: "full_beard", label: "Vollbart" },
    { id: "mustache", label: "Schnurrbart" },
    { id: "goatee", label: "Kinnbart" }
  ];

  const GLASSES_STYLES = [
    { id: "none", label: "Keine Brille" },
    { id: "sport", label: "Sportbrille" },
    { id: "round", label: "Rund" },
    { id: "square", label: "Eckig" }
  ];

  const GLASSES_COLORS = [
    { id: "black", label: "Schwarz", hex: "#111827" },
    { id: "yellow", label: "Gelb", hex: "#eab308" },
    { id: "red", label: "Rot", hex: "#dc2626" },
    { id: "silver", label: "Silber", hex: "#94a3b8" },
    { id: "blue", label: "Blau", hex: "#2563eb" },
    { id: "gold", label: "Gold", hex: "#ca8a04" }
  ];

  const WATCH_SIDES = [
    { id: "none", label: "Keine Uhr" },
    { id: "left", label: "Uhr links" },
    { id: "right", label: "Uhr rechts" },
    { id: "both", label: "Beide Seiten" }
  ];

  const WATCH_COLORS = [
    { id: "black", label: "Schwarz", hex: "#111827" },
    { id: "red", label: "FitnessKind Rot", hex: "#dc2626" },
    { id: "silver", label: "Silber", hex: "#cbd5e1" },
    { id: "gold", label: "Gold", hex: "#d97706" },
    { id: "blue", label: "Blau", hex: "#2563eb" }
  ];

  const BACKPACK_COLORS = [
    { id: "charcoal", label: "Anthrazit", hex: "#1f2937" },
    { id: "red", label: "FitnessKind Rot", hex: "#dc2626" },
    { id: "navy", label: "Navy", hex: "#1e3a8a" },
    { id: "olive", label: "Oliv", hex: "#3f6212" },
    { id: "slate", label: "Grau", hex: "#475569" }
  ];

  const HEADWEAR_STYLES = [
    { id: "none", label: "Ohne" },
    { id: "headband", label: "Stirnband" },
    { id: "cap", label: "Sport-Cap" }
  ];

  const TOP_STYLES = [
    { id: "tshirt", label: "T-Shirt" },
    { id: "tanktop", label: "Tanktop" },
    { id: "hoodie", label: "Hoodie" },
    { id: "track_jacket", label: "Trainingsjacke" },
    { id: "compression", label: "Compression-Shirt" }
  ];

  const BOTTOM_STYLES = [
    { id: "shorts", label: "Shorts" },
    { id: "joggers", label: "Jogginghose" },
    { id: "leggings", label: "Leggings" },
    { id: "track_pants", label: "Trainingshose" }
  ];

  const SHOE_STYLES = [
    { id: "sneaker", label: "Sneaker" },
    { id: "runner", label: "Laufschuhe" },
    { id: "trainer", label: "Trainingsschuhe" }
  ];

  const CLOTHING_COLORS = [
    { id: "fk_red", label: "FitnessKind Rot", hex: "#cc1818" },
    { id: "black", label: "Schwarz", hex: "#18181b" },
    { id: "charcoal", label: "Anthrazit", hex: "#334155" },
    { id: "white", label: "Weiss", hex: "#f1f5f9" },
    { id: "navy", label: "Navy", hex: "#1e3a8a" },
    { id: "royal", label: "Sportblau", hex: "#2563eb" },
    { id: "emerald", label: "Smaragd", hex: "#047857" },
    { id: "olive", label: "Oliv", hex: "#4d7c0f" },
    { id: "amber", label: "Gelb / Gold", hex: "#d97706" },
    { id: "violet", label: "Violett", hex: "#6d28d9" }
  ];

  const BG_STYLES = [
    { id: "transparent", label: "Transparent", c1: "transparent", c2: "transparent" },
    { id: "dark_studio", label: "Studio Dunkel", c1: "#18181f", c2: "#09090d" },
    { id: "light_minimal", label: "Hell Minimal", c1: "#f8fafc", c2: "#e2e8f0" },
    { id: "fk_red", label: "FitnessKind Rot", c1: "#991b1b", c2: "#18181b" },
    { id: "sport_blue", label: "Sport Blau", c1: "#1d4ed8", c2: "#0f172a" },
    { id: "emerald", label: "Energie Gruen", c1: "#047857", c2: "#064e3b" },
    { id: "warm_gold", label: "Warm Gold", c1: "#b45309", c2: "#292524" },
    { id: "neutral_gray", label: "Neutral Grau", c1: "#475569", c2: "#1e293b" }
  ];

  const STUDIO_OUTFIT_PRESETS = [
    {
      id: "fk_pro",
      label: "FitnessKind Pro",
      patch: { topStyle: "compression", topColor: "#cc1818", bottomStyle: "joggers", bottomColor: "#18181b", shoesStyle: "trainer", shoesColor: "#f1f5f9", headwear: "none" }
    },
    {
      id: "cardio_runner",
      label: "Cardio Runner",
      patch: { topStyle: "tanktop", topColor: "#2563eb", bottomStyle: "shorts", bottomColor: "#1e293b", shoesStyle: "runner", shoesColor: "#d97706", headwear: "headband", headwearColor: "#cc1818" }
    },
    {
      id: "powerlifting_dark",
      label: "Powerlifting Dark",
      patch: { topStyle: "hoodie", topColor: "#18181b", bottomStyle: "track_pants", bottomColor: "#334155", shoesStyle: "trainer", shoesColor: "#cc1818", headwear: "cap", headwearColor: "#18181b" }
    },
    {
      id: "yoga_balance",
      label: "Yoga Balance",
      patch: { topStyle: "tshirt", topColor: "#047857", bottomStyle: "leggings", bottomColor: "#18181b", shoesStyle: "sneaker", shoesColor: "#f1f5f9", headwear: "none" }
    },
    {
      id: "street_athleisure",
      label: "Street Athleisure",
      patch: { topStyle: "track_jacket", topColor: "#1e3a8a", bottomStyle: "joggers", bottomColor: "#334155", shoesStyle: "sneaker", shoesColor: "#cc1818", headwear: "cap", headwearColor: "#cc1818" }
    }
  ];

  const EXTERNAL_AI_PROVIDERS = [
    {
      id: "openai_image",
      label: "OpenAI Image (gpt-image-1)",
      recommended: true,
      suitability: "Sehr gut fuer stilisierte Fitness-Avatare mit sauberem Prompt-Verstaendnis.",
      costs: "Ca. 0,04 - 0,08 EUR pro gerendertem Bild (direkte Abrechnung beim Anbieter).",
      steps: [
        "1. Konto unter platform.openai.com anlegen und Abrechnung hinterlegen.",
        "2. Unter API Keys einen neuen Key nur fuer Bild-Generierung erstellen.",
        "3. Key hier eintragen (wird im Client nur maskiert gespeichert; Live-Aufruf ueber geschuetzten Server-Endpunkt).",
        "4. Verbindung testen und gewuenschtes Standard-Format waehlen."
      ]
    },
    {
      id: "stability_ai",
      label: "Stability AI (Stable Image Core)",
      recommended: false,
      suitability: "Gut fuer einheitliche Illustrations-Stile und schnelle Batch-Vorlagen.",
      costs: "Ca. 0,03 EUR pro Bild ueber Stability Credits.",
      steps: [
        "1. Konto unter platform.stability.ai erstellen und Credits aufladen.",
        "2. API-Schluessel im Dashboard kopieren.",
        "3. Schluessel hier hinterlegen und serverseitigen Proxy verbinden."
      ]
    },
    {
      id: "fal_ai",
      label: "fal.ai (Flux Schnell / Dev)",
      recommended: false,
      suitability: "Sehr schnelle Generierung von Vorlagen-Stilen fuer Studio-Kampagnen.",
      costs: "Nutzungsbasiert ab ca. 0,01 - 0,03 EUR pro Bild.",
      steps: [
        "1. Konto unter fal.ai anlegen und API-Key erzeugen.",
        "2. Key hier maskiert konfigurieren und Endpoint-URL hinterlegen."
      ]
    }
  ];

  function defaultConfig() {
    return {
      version: 1,
      engineVersion: ENGINE_VERSION,
      license: "FitnessKind Eigenentwicklung (lizenzfrei / eigene Vektor-Engine)",
      skinTone: "#e8b892",
      hairStyle: "short_sport",
      hairColor: "#332118",
      eyeStyle: "sport",
      eyeColor: "#4d2f1a",
      mouthStyle: "smile",
      beardStyle: "none",
      glassesStyle: "none",
      glassesColor: "#111827",
      glassesTinted: false,
      watchSide: "none",
      watchColor: "#111827",
      hasBackpack: false,
      backpackColor: "#1f2937",
      headwear: "none",
      headwearColor: "#cc1818",
      topStyle: "tshirt",
      topColor: "#cc1818",
      bottomStyle: "joggers",
      bottomColor: "#18181b",
      shoesStyle: "trainer",
      shoesColor: "#f1f5f9",
      bgStyle: "dark_studio",
      outputFormat: "png",
      promptUsed: "",
      updatedAt: 0
    };
  }

  function normalizeConfig(raw) {
    const base = defaultConfig();
    if (!raw || typeof raw !== "object") return base;
    const out = Object.assign({}, base);
    Object.keys(base).forEach(k => {
      if (raw[k] !== undefined && raw[k] !== null) out[k] = raw[k];
    });
    out.glassesTinted = !!out.glassesTinted;
    out.hasBackpack = !!out.hasBackpack;
    out.version = Math.max(1, Number(out.version || 1));
    return out;
  }

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatBerlinTs(ts) {
    if (!ts) return "Noch nicht gespeichert";
    try {
      return new Date(Number(ts)).toLocaleString("de-DE", {
        timeZone: "Europe/Berlin",
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      }) + " Uhr (MEZ)";
    } catch (_) {
      return "—";
    }
  }

  function shadeHex(hex, percent) {
    const clean = String(hex || "#888888").replace("#", "");
    if (clean.length !== 6) return hex || "#888888";
    const num = parseInt(clean, 16);
    const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + Math.round(255 * percent)));
    const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + Math.round(255 * percent)));
    const b = Math.max(0, Math.min(255, (num & 255) + Math.round(255 * percent)));
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // =========================================================================
  // 100 % EIGENE VEKTOR-CANVAS-ENGINE (Einheitliche 512x512 Safe-Zone)
  // =========================================================================
  function renderToCanvas(canvas, rawCfg, options) {
    if (!canvas) return;
    const cfg = normalizeConfig(rawCfg);
    const opts = options || {};
    const size = Number(opts.size || CANVAS_SIZE);
    const animFrame = Number(opts.frame || 0); // 0 = neutral, 1 = subtle breath/blink for GIF
    if (canvas.width !== size || canvas.height !== size) {
      canvas.width = size;
      canvas.height = size;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);

    const scale = size / 512;
    ctx.save();
    ctx.scale(scale, scale);

    // 1. Hintergrund (transparent oder Studio-Verlauf)
    const bgDef = BG_STYLES.find(b => b.id === cfg.bgStyle) || BG_STYLES[1];
    if (bgDef.id !== "transparent") {
      const grad = ctx.createLinearGradient(0, 0, 512, 512);
      grad.addColorStop(0, bgDef.c1);
      grad.addColorStop(1, bgDef.c2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);

      // Dezenter FitnessKind Lichtkreis in Safe-Zone
      const rad = ctx.createRadialGradient(256, 220, 20, 256, 220, 220);
      rad.addColorStop(0, "rgba(255,255,255,0.12)");
      rad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, 512, 512);
    }

    const breathY = animFrame === 1 ? -3 : 0;
    const skin = cfg.skinTone;
    const skinShadow = shadeHex(skin, -0.11);
    const hair = cfg.hairColor;
    const hairDark = shadeHex(hair, -0.14);
    const topCol = cfg.topColor;
    const topDark = shadeHex(topCol, -0.14);
    const botCol = cfg.bottomColor;
    const botDark = shadeHex(botCol, -0.14);
    const shoeCol = cfg.shoesColor;

    // Boden-Schatten innerhalb der 10% Safe-Zone (y <= 466)
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.beginPath();
    ctx.ellipse(256, 462, 74, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Rucksack hinter dem Koerper (falls aktiv)
    if (cfg.hasBackpack) {
      ctx.fillStyle = shadeHex(cfg.backpackColor, -0.1);
      roundedRectPath(ctx, 174, 212 + breathY, 164, 134, 30);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 3;
      ctx.stroke();
      // Seitentaschen
      ctx.fillStyle = cfg.backpackColor;
      roundedRectPath(ctx, 164, 246 + breathY, 22, 66, 10);
      ctx.fill();
      roundedRectPath(ctx, 326, 246 + breathY, 22, 66, 10);
      ctx.fill();
    }

    // 3. Lange Haare / Zopf Hinterkopf-Schicht
    if (cfg.hairStyle === "long_straight") {
      ctx.fillStyle = hairDark;
      roundedRectPath(ctx, 178, 104 + breathY, 156, 160, 48);
      ctx.fill();
    } else if (cfg.hairStyle === "high_bun") {
      ctx.fillStyle = hairDark;
      ctx.beginPath();
      ctx.arc(256, 76 + breathY, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(256, 92 + breathY, 18, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }

    // 4. Beine & Hose (Safe-Zone y: 330..446)
    const isShorts = cfg.bottomStyle === "shorts";
    const isLeggings = cfg.bottomStyle === "leggings";
    const legW = isLeggings ? 24 : 30;
    // Haut-Unterschenkel bei Shorts
    if (isShorts) {
      ctx.fillStyle = skin;
      roundedRectPath(ctx, 216, 368, 22, 74, 10);
      ctx.fill();
      roundedRectPath(ctx, 274, 368, 22, 74, 10);
      ctx.fill();
      // Hose kurz
      ctx.fillStyle = botCol;
      roundedRectPath(ctx, 206, 330 + breathY, 46, 56, 12);
      ctx.fill();
      roundedRectPath(ctx, 260, 330 + breathY, 46, 56, 12);
      ctx.fill();
      roundedRectPath(ctx, 206, 326 + breathY, 100, 26, 10);
      ctx.fill();
    } else {
      ctx.fillStyle = botCol;
      roundedRectPath(ctx, 212, 328 + breathY, legW, 114, 12);
      ctx.fill();
      roundedRectPath(ctx, 300 - legW, 328 + breathY, legW, 114, 12);
      ctx.fill();
      roundedRectPath(ctx, 210, 324 + breathY, 92, 28, 10);
      ctx.fill();
      if (cfg.bottomStyle === "track_pants") {
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.fillRect(214, 336 + breathY, 4, 96);
        ctx.fillRect(294, 336 + breathY, 4, 96);
      }
      if (cfg.bottomStyle === "joggers") {
        ctx.fillStyle = botDark;
        roundedRectPath(ctx, 213, 430, legW - 2, 12, 5);
        ctx.fill();
        roundedRectPath(ctx, 301 - legW, 430, legW - 2, 12, 5);
        ctx.fill();
      }
    }

    // 5. Schuhe (y: 438..460)
    ctx.fillStyle = shoeCol;
    roundedRectPath(ctx, 198, 438, 48, 20, 9);
    ctx.fill();
    roundedRectPath(ctx, 266, 438, 48, 20, 9);
    ctx.fill();
    // Sohle
    ctx.fillStyle = cfg.shoesStyle === "runner" ? "#dc2626" : "#111827";
    roundedRectPath(ctx, 196, 452, 52, 7, 4);
    ctx.fill();
    roundedRectPath(ctx, 264, 452, 52, 7, 4);
    ctx.fill();

    // 6. Arme (Links = Betrachter links x~178, Rechts = Betrachter rechts x~334)
    const isShortSleeve = cfg.topStyle === "tshirt" || cfg.topStyle === "tanktop";
    ctx.fillStyle = skin;
    // Linker Arm (Anatomisch rechts, Betrachter links)
    roundedRectPath(ctx, 174, 224 + breathY, 26, 104, 13);
    ctx.fill();
    // Rechter Arm (Betrachter rechts)
    roundedRectPath(ctx, 312, 224 + breathY, 26, 104, 13);
    ctx.fill();
    // Haende
    ctx.fillStyle = skinShadow;
    ctx.beginPath();
    ctx.arc(187, 330 + breathY, 13, 0, Math.PI * 2);
    ctx.arc(325, 330 + breathY, 13, 0, Math.PI * 2);
    ctx.fill();

    // Lange Aermel falls Hoodie / Jacket / Compression
    if (!isShortSleeve) {
      ctx.fillStyle = topCol;
      roundedRectPath(ctx, 172, 220 + breathY, 30, 88, 13);
      ctx.fill();
      roundedRectPath(ctx, 310, 220 + breathY, 30, 88, 13);
      ctx.fill();
      ctx.fillStyle = topDark;
      roundedRectPath(ctx, 173, 300 + breathY, 28, 10, 4);
      ctx.fill();
      roundedRectPath(ctx, 311, 300 + breathY, 28, 10, 4);
      ctx.fill();
    } else if (cfg.topStyle === "tshirt") {
      ctx.fillStyle = topCol;
      roundedRectPath(ctx, 172, 220 + breathY, 32, 42, 12);
      ctx.fill();
      roundedRectPath(ctx, 308, 220 + breathY, 32, 42, 12);
      ctx.fill();
    }

    // 7. Uhr links / rechts / beide Seiten (Handgelenk bei y ~ 308)
    const drawWatch = cx => {
      ctx.fillStyle = cfg.watchColor;
      roundedRectPath(ctx, cx - 15, 304 + breathY, 30, 12, 4);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      roundedRectPath(ctx, cx - 9, 302 + breathY, 18, 16, 4);
      ctx.fill();
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(cx - 5, 306 + breathY, 10, 8);
    };
    // Hinweis: aus Nutzersicht "links" = Betrachter rechts (x=325), "rechts" = Betrachter links (x=187)
    // Fuer intuitive visuelle Kontrolle zeigen wir konsistent: links -> linker Bildschirmarm, rechts -> rechter Bildschirmarm
    if (cfg.watchSide === "left" || cfg.watchSide === "both") drawWatch(187);
    if (cfg.watchSide === "right" || cfg.watchSide === "both") drawWatch(325);

    // 8. Oberkoerper / Oberteil
    ctx.fillStyle = topCol;
    roundedRectPath(ctx, 198, 214 + breathY, 116, 122, 26);
    ctx.fill();

    // Oberteil-Details
    if (cfg.topStyle === "tanktop") {
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.arc(256, 214 + breathY, 28, 0, Math.PI);
      ctx.fill();
    } else if (cfg.topStyle === "hoodie") {
      // Kordeln + Bauchtasche
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(244, 226 + breathY);
      ctx.lineTo(244, 264 + breathY);
      ctx.moveTo(268, 226 + breathY);
      ctx.lineTo(268, 264 + breathY);
      ctx.stroke();
      ctx.fillStyle = topDark;
      roundedRectPath(ctx, 222, 284 + breathY, 68, 34, 10);
      ctx.fill();
    } else if (cfg.topStyle === "track_jacket") {
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(256, 216 + breathY);
      ctx.lineTo(256, 334 + breathY);
      ctx.stroke();
    } else if (cfg.topStyle === "compression") {
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(212, 250 + breathY);
      ctx.quadraticCurveTo(256, 266 + breathY, 300, 250 + breathY);
      ctx.stroke();
    }

    // Dezentes FitnessKind Geometrie-Emblem auf der Brust (eigenes Design)
    ctx.fillStyle = "rgba(255,255,255,0.82)";
    ctx.beginPath();
    ctx.moveTo(278, 240 + breathY);
    ctx.lineTo(292, 240 + breathY);
    ctx.lineTo(285, 252 + breathY);
    ctx.closePath();
    ctx.fill();

    // Rucksack-Traeger vorne ueber den Schultern
    if (cfg.hasBackpack) {
      ctx.fillStyle = cfg.backpackColor;
      roundedRectPath(ctx, 208, 214 + breathY, 16, 94, 7);
      ctx.fill();
      roundedRectPath(ctx, 288, 214 + breathY, 16, 94, 7);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(212, 272 + breathY, 8, 6);
      ctx.fillRect(292, 272 + breathY, 8, 6);
    }

    // 9. Hals
    ctx.fillStyle = skinShadow;
    roundedRectPath(ctx, 238, 188 + breathY, 36, 34, 12);
    ctx.fill();

    // 10. Ohren
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(194, 152 + breathY, 11, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(318, 152 + breathY, 11, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // 11. Kopf (saubere moderne Proportion)
    ctx.fillStyle = skin;
    roundedRectPath(ctx, 198, 86 + breathY, 116, 122, 54);
    ctx.fill();

    // Wangen-Licht
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath();
    ctx.ellipse(234, 120 + breathY, 18, 10, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // 12. Augenbrauen
    ctx.strokeStyle = hairDark;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    const browDip = cfg.eyeStyle === "focused" ? 4 : 0;
    ctx.beginPath();
    ctx.moveTo(219, 134 + breathY);
    ctx.quadraticCurveTo(234, 128 + breathY + browDip, 246, 134 + breathY + browDip);
    ctx.moveTo(266, 134 + breathY + browDip);
    ctx.quadraticCurveTo(278, 128 + breathY + browDip, 293, 134 + breathY);
    ctx.stroke();

    // 13. Augen (mit sanftem Blinzeln im Frame 1 bei GIF)
    const blink = animFrame === 1;
    const drawEye = cx => {
      if (blink) {
        ctx.strokeStyle = "#1f2937";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx - 10, 149 + breathY);
        ctx.quadraticCurveTo(cx, 153 + breathY, cx + 10, 149 + breathY);
        ctx.stroke();
        return;
      }
      const rx = cfg.eyeStyle === "almond" ? 11 : 10;
      const ry = cfg.eyeStyle === "round" ? 10 : (cfg.eyeStyle === "focused" ? 7 : 8.5);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(cx, 149 + breathY, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = cfg.eyeColor;
      ctx.beginPath();
      ctx.arc(cx, 149 + breathY, Math.min(rx, ry) * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(cx, 149 + breathY, Math.min(rx, ry) * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx + 2.5, 146.5 + breathY, 2.2, 0, Math.PI * 2);
      ctx.fill();
    };
    drawEye(234);
    drawEye(278);

    // 14. Nase
    ctx.strokeStyle = skinShadow;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(256, 150 + breathY);
    ctx.lineTo(252, 167 + breathY);
    ctx.lineTo(260, 168 + breathY);
    ctx.stroke();

    // 15. Bart
    if (cfg.beardStyle === "stubble") {
      ctx.fillStyle = "rgba(25,25,30,0.22)";
      ctx.beginPath();
      ctx.arc(256, 166 + breathY, 44, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.fill();
    } else if (cfg.beardStyle === "full_beard") {
      ctx.fillStyle = hairDark;
      ctx.beginPath();
      ctx.moveTo(202, 160 + breathY);
      ctx.quadraticCurveTo(202, 214 + breathY, 256, 216 + breathY);
      ctx.quadraticCurveTo(310, 214 + breathY, 310, 160 + breathY);
      ctx.lineTo(294, 168 + breathY);
      ctx.quadraticCurveTo(256, 186 + breathY, 218, 168 + breathY);
      ctx.closePath();
      ctx.fill();
    } else if (cfg.beardStyle === "mustache") {
      ctx.fillStyle = hairDark;
      ctx.beginPath();
      ctx.moveTo(234, 177 + breathY);
      ctx.quadraticCurveTo(256, 167 + breathY, 278, 177 + breathY);
      ctx.quadraticCurveTo(256, 181 + breathY, 234, 177 + breathY);
      ctx.fill();
    } else if (cfg.beardStyle === "goatee") {
      ctx.fillStyle = hairDark;
      roundedRectPath(ctx, 238, 182 + breathY, 36, 26, 14);
      ctx.fill();
    }

    // 16. Mund
    ctx.strokeStyle = "#7f1d1d";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    if (cfg.mouthStyle === "smile") {
      ctx.beginPath();
      ctx.moveTo(239, 182 + breathY);
      ctx.quadraticCurveTo(256, 194 + breathY, 273, 182 + breathY);
      ctx.stroke();
    } else if (cfg.mouthStyle === "broad_smile") {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(236, 180 + breathY);
      ctx.quadraticCurveTo(256, 198 + breathY, 276, 180 + breathY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (cfg.mouthStyle === "determined") {
      ctx.beginPath();
      ctx.moveTo(242, 185 + breathY);
      ctx.lineTo(270, 185 + breathY);
      ctx.stroke();
    } else if (cfg.mouthStyle === "smirk") {
      ctx.beginPath();
      ctx.moveTo(242, 185 + breathY);
      ctx.quadraticCurveTo(260, 188 + breathY, 273, 179 + breathY);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(244, 184 + breathY);
      ctx.quadraticCurveTo(256, 187 + breathY, 268, 184 + breathY);
      ctx.stroke();
    }

    // 17. Brille (Gelb, Schwarz, weitere — MIT Toenung und OHNE Toenung!)
    if (cfg.glassesStyle !== "none") {
      const gCol = cfg.glassesColor || "#111827";
      const tintFill = cfg.glassesTinted
        ? (gCol.toLowerCase() === "#eab308" ? "rgba(234,179,8,0.45)" : "rgba(15,23,42,0.58)")
        : "rgba(255,255,255,0.14)";
      ctx.strokeStyle = gCol;
      ctx.lineWidth = 4.5;
      ctx.fillStyle = tintFill;
      if (cfg.glassesStyle === "round") {
        ctx.beginPath();
        ctx.arc(233, 149 + breathY, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(279, 149 + breathY, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(251, 149 + breathY);
        ctx.lineTo(261, 149 + breathY);
        ctx.stroke();
      } else if (cfg.glassesStyle === "sport") {
        // Durchgehende Sportbrille
        roundedRectPath(ctx, 208, 134 + breathY, 96, 28, 12);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.4)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(218, 140 + breathY);
        ctx.lineTo(240, 140 + breathY);
        ctx.stroke();
      } else {
        // Eckig
        roundedRectPath(ctx, 212, 134 + breathY, 39, 28, 6);
        ctx.fill();
        ctx.stroke();
        roundedRectPath(ctx, 261, 134 + breathY, 39, 28, 6);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(251, 146 + breathY);
        ctx.lineTo(261, 146 + breathY);
        ctx.stroke();
      }
      // Buegel
      ctx.strokeStyle = gCol;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(212, 146 + breathY);
      ctx.lineTo(196, 148 + breathY);
      ctx.moveTo(300, 146 + breathY);
      ctx.lineTo(316, 148 + breathY);
      ctx.stroke();
    }

    // 18. Haare (Vorderseite)
    if (cfg.hairStyle !== "bald") {
      ctx.fillStyle = hair;
      if (cfg.hairStyle === "short_sport") {
        ctx.beginPath();
        ctx.moveTo(196, 132 + breathY);
        ctx.quadraticCurveTo(196, 74 + breathY, 256, 74 + breathY);
        ctx.quadraticCurveTo(316, 74 + breathY, 316, 132 + breathY);
        ctx.quadraticCurveTo(286, 108 + breathY, 256, 110 + breathY);
        ctx.quadraticCurveTo(224, 108 + breathY, 196, 132 + breathY);
        ctx.fill();
      } else if (cfg.hairStyle === "undercut") {
        ctx.beginPath();
        ctx.moveTo(202, 120 + breathY);
        ctx.quadraticCurveTo(210, 64 + breathY, 266, 68 + breathY);
        ctx.quadraticCurveTo(312, 74 + breathY, 310, 122 + breathY);
        ctx.quadraticCurveTo(270, 96 + breathY, 202, 120 + breathY);
        ctx.fill();
      } else if (cfg.hairStyle === "side_part") {
        ctx.beginPath();
        ctx.moveTo(196, 136 + breathY);
        ctx.quadraticCurveTo(196, 72 + breathY, 258, 72 + breathY);
        ctx.quadraticCurveTo(318, 76 + breathY, 316, 136 + breathY);
        ctx.lineTo(294, 114 + breathY);
        ctx.quadraticCurveTo(248, 124 + breathY, 222, 102 + breathY);
        ctx.closePath();
        ctx.fill();
      } else if (cfg.hairStyle === "curly") {
        const curls = [
          [206, 112, 20], [224, 92, 22], [250, 82, 24], [278, 86, 23],
          [300, 104, 21], [236, 104, 18], [268, 102, 18]
        ];
        curls.forEach(([cx, cy, cr]) => {
          ctx.beginPath();
          ctx.arc(cx, cy + breathY, cr, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (cfg.hairStyle === "middle_part") {
        ctx.beginPath();
        ctx.moveTo(196, 144 + breathY);
        ctx.quadraticCurveTo(194, 74 + breathY, 256, 76 + breathY);
        ctx.quadraticCurveTo(318, 74 + breathY, 316, 144 + breathY);
        ctx.lineTo(294, 118 + breathY);
        ctx.lineTo(256, 98 + breathY);
        ctx.lineTo(218, 118 + breathY);
        ctx.closePath();
        ctx.fill();
      } else if (cfg.hairStyle === "long_straight" || cfg.hairStyle === "high_bun") {
        ctx.beginPath();
        ctx.moveTo(196, 142 + breathY);
        ctx.quadraticCurveTo(196, 76 + breathY, 256, 76 + breathY);
        ctx.quadraticCurveTo(316, 76 + breathY, 316, 142 + breathY);
        ctx.quadraticCurveTo(286, 106 + breathY, 256, 106 + breathY);
        ctx.quadraticCurveTo(226, 106 + breathY, 196, 142 + breathY);
        ctx.fill();
      }
    }

    // 19. Kopf-Accessoire (Stirnband / Cap)
    if (cfg.headwear === "headband") {
      ctx.fillStyle = cfg.headwearColor || "#cc1818";
      roundedRectPath(ctx, 195, 108 + breathY, 122, 16, 8);
      ctx.fill();
    } else if (cfg.headwear === "cap") {
      const capCol = cfg.headwearColor || "#18181b";
      ctx.fillStyle = capCol;
      ctx.beginPath();
      ctx.arc(256, 116 + breathY, 62, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = shadeHex(capCol, -0.15);
      roundedRectPath(ctx, 188, 108 + breathY, 146, 15, 7);
      ctx.fill();
    }

    ctx.restore();
  }

  function renderToDataUrl(cfg, size) {
    const c = document.createElement("canvas");
    renderToCanvas(c, cfg, { size: size || CANVAS_SIZE, frame: 0 });
    return c.toDataURL("image/png");
  }

  function renderToPngBlob(cfg, size) {
    return new Promise((resolve, reject) => {
      const c = document.createElement("canvas");
      renderToCanvas(c, cfg, { size: size || CANVAS_SIZE, frame: 0 });
      if (c.toBlob) {
        c.toBlob(blob => (blob ? resolve(blob) : reject(new Error("PNG-Export fehlgeschlagen"))), "image/png");
      } else {
        reject(new Error("Canvas toBlob nicht verfuegbar"));
      }
    });
  }

  // =========================================================================
  // ECHTER GIF89a ENCODER (2-Frame Animation, 100 % Browser-seitig, kein Fake)
  // =========================================================================
  function encodeGif89a(framesRgba, width, height, delayCs) {
    // 6x6x6 Web-Safe Palette (216 Farben) + 1 Transparent-Index (216) -> 256-Farben-Tabelle
    const palette = new Uint8Array(256 * 3);
    let idx = 0;
    for (let r = 0; r < 6; r++) {
      for (let g = 0; g < 6; g++) {
        for (let b = 0; b < 6; b++) {
          palette[idx++] = Math.round(r * 51);
          palette[idx++] = Math.round(g * 51);
          palette[idx++] = Math.round(b * 51);
        }
      }
    }
    const transIndex = 216;
    const out = [];
    const pushStr = s => { for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); };
    const pushU16 = v => { out.push(v & 0xff, (v >> 8) & 0xff); };

    pushStr("GIF89a");
    pushU16(width);
    pushU16(height);
    out.push(0xf7, transIndex, 0); // Global Color Table 256 colors
    for (let i = 0; i < palette.length; i++) out.push(palette[i]);

    // Netscape 2.0 Loop Extension (infinite)
    out.push(0x21, 0xff, 0x0b);
    pushStr("NETSCAPE2.0");
    out.push(0x03, 0x01, 0x00, 0x00, 0x00);

    function lzwEncode(indices, minCodeSize) {
      const clearCode = 1 << minCodeSize;
      const eoiCode = clearCode + 1;
      const bytes = [];
      let bitBuf = 0;
      let bitCnt = 0;
      let codeSize = minCodeSize + 1;
      let nextCode = eoiCode + 1;
      let dict = new Map();

      const emit = code => {
        bitBuf |= (code << bitCnt);
        bitCnt += codeSize;
        while (bitCnt >= 8) {
          bytes.push(bitBuf & 0xff);
          bitBuf >>= 8;
          bitCnt -= 8;
        }
      };

      emit(clearCode);
      let prefix = indices[0];
      for (let i = 1; i < indices.length; i++) {
        const k = indices[i];
        const key = (prefix << 8) | k;
        if (dict.has(key)) {
          prefix = dict.get(key);
        } else {
          emit(prefix);
          if (nextCode < 4096) {
            dict.set(key, nextCode++);
            if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
          } else {
            emit(clearCode);
            dict = new Map();
            codeSize = minCodeSize + 1;
            nextCode = eoiCode + 1;
          }
          prefix = k;
        }
      }
      emit(prefix);
      emit(eoiCode);
      if (bitCnt > 0) bytes.push(bitBuf & 0xff);
      return bytes;
    }

    framesRgba.forEach(rgba => {
      const indices = new Uint8Array(width * height);
      for (let i = 0, p = 0; i < rgba.length; i += 4, p++) {
        if (rgba[i + 3] < 64) {
          indices[p] = transIndex;
        } else {
          const r = Math.min(5, Math.round(rgba[i] / 51));
          const g = Math.min(5, Math.round(rgba[i + 1] / 51));
          const b = Math.min(5, Math.round(rgba[i + 2] / 51));
          indices[p] = r * 36 + g * 6 + b;
        }
      }
      // Graphic Control Extension (disposal=2, transparency on)
      out.push(0x21, 0xf9, 0x04, 0x09);
      pushU16(delayCs);
      out.push(transIndex, 0x00);

      // Image Descriptor
      out.push(0x2c);
      pushU16(0); pushU16(0); pushU16(width); pushU16(height);
      out.push(0x00);

      // LZW Data
      const minCode = 8;
      out.push(minCode);
      const encoded = lzwEncode(indices, minCode);
      for (let pos = 0; pos < encoded.length; pos += 255) {
        const chunkLen = Math.min(255, encoded.length - pos);
        out.push(chunkLen);
        for (let j = 0; j < chunkLen; j++) out.push(encoded[pos + j]);
      }
      out.push(0x00);
    });

    out.push(0x3b); // Trailer
    return new Blob([new Uint8Array(out)], { type: "image/gif" });
  }

  function renderToAnimatedGifBlob(cfg, size) {
    const dim = Number(size || 256);
    const c = document.createElement("canvas");
    const frames = [0, 1].map(frameIdx => {
      renderToCanvas(c, cfg, { size: dim, frame: frameIdx });
      return c.getContext("2d").getImageData(0, 0, dim, dim).data;
    });
    return encodeGif89a(frames, dim, dim, 55); // 550ms per frame
  }

  // =========================================================================
  // AUFGABE 3: PROMPT-RENDERSYSTEM (Prompt -> Parameter -> Echtes PNG/GIF)
  // =========================================================================
  function parsePromptToConfig(promptText, currentCfg) {
    const raw = String(promptText || "").trim();
    const p = raw.toLowerCase();
    const next = normalizeConfig(currentCfg);
    const matched = [];

    if (!p) return { config: next, matched: [] };

    // Haarform
    if (/glatze|ohne haare|kahl/.test(p)) { next.hairStyle = "bald"; matched.push("Haare: Glatze"); }
    else if (/zopf|bun|dutt|pferdeschwanz/.test(p)) { next.hairStyle = "high_bun"; matched.push("Haare: Zopf / Bun"); }
    else if (/lang|lange haare|long/.test(p)) { next.hairStyle = "long_straight"; matched.push("Haare: Lang Glatt"); }
    else if (/locken|lockig|curly/.test(p)) { next.hairStyle = "curly"; matched.push("Haare: Locken"); }
    else if (/undercut/.test(p)) { next.hairStyle = "undercut"; matched.push("Haare: Undercut"); }
    else if (/mittelscheitel/.test(p)) { next.hairStyle = "middle_part"; matched.push("Haare: Mittelscheitel"); }
    else if (/seitenscheitel/.test(p)) { next.hairStyle = "side_part"; matched.push("Haare: Seitenscheitel"); }
    else if (/kurz|sportlich.*haar/.test(p)) { next.hairStyle = "short_sport"; matched.push("Haare: Kurz Sport"); }

    // Haarfarbe
    if (/platin/.test(p)) { next.hairColor = "#f1e3b4"; matched.push("Haarfarbe: Platinblond"); }
    else if (/blond/.test(p)) { next.hairColor = "#e4be57"; matched.push("Haarfarbe: Blond"); }
    else if (/kupfer/.test(p)) { next.hairColor = "#c9682a"; matched.push("Haarfarbe: Kupfer"); }
    else if (/rote haare|rothaar|rot(?:e|es)?\s+haar/.test(p)) { next.hairColor = "#b73720"; matched.push("Haarfarbe: Rot"); }
    else if (/dunkelbraun/.test(p)) { next.hairColor = "#332118"; matched.push("Haarfarbe: Dunkelbraun"); }
    else if (/braune haare|braunhaar|braun/.test(p) && /haar/.test(p)) { next.hairColor = "#63412b"; matched.push("Haarfarbe: Braun"); }
    else if (/graue haare|grauhaar|silberhaar/.test(p)) { next.hairColor = "#9ca3af"; matched.push("Haarfarbe: Grau"); }
    else if (/schwarze haare|schwarzhaar/.test(p)) { next.hairColor = "#14161b"; matched.push("Haarfarbe: Schwarz"); }
    else if (/blaue haare/.test(p)) { next.hairColor = "#2563eb"; matched.push("Haarfarbe: Blau-Akzent"); }

    // Hautfarbe
    if (/sehr helle haut/.test(p)) { next.skinTone = "#fde2cc"; matched.push("Hautfarbe: Sehr hell"); }
    else if (/helle haut/.test(p)) { next.skinTone = "#f6cfb2"; matched.push("Hautfarbe: Hell"); }
    else if (/gebr[aä]unt/.test(p)) { next.skinTone = "#b57a4c"; matched.push("Hautfarbe: Gebraeunt"); }
    else if (/dunkle haut|tiefbraun/.test(p)) { next.skinTone = "#6b3e22"; matched.push("Hautfarbe: Dunkelbraun"); }

    // Augenfarbe
    if (/blaue augen/.test(p)) { next.eyeColor = "#2563eb"; matched.push("Augen: Blau"); }
    else if (/gr[uü]ne augen/.test(p)) { next.eyeColor = "#15803d"; matched.push("Augen: Gruen"); }
    else if (/graue augen/.test(p)) { next.eyeColor = "#64748b"; matched.push("Augen: Grau"); }
    else if (/braune augen/.test(p)) { next.eyeColor = "#4d2f1a"; matched.push("Augen: Braun"); }

    // Bart
    if (/kein bart|ohne bart|glattrasiert/.test(p)) { next.beardStyle = "none"; matched.push("Bart: Kein Bart"); }
    else if (/vollbart/.test(p)) { next.beardStyle = "full_beard"; matched.push("Bart: Vollbart"); }
    else if (/dreitagebart|stoppel/.test(p)) { next.beardStyle = "stubble"; matched.push("Bart: Dreitagebart"); }
    else if (/schnurrbart|schnauzer/.test(p)) { next.beardStyle = "mustache"; matched.push("Bart: Schnurrbart"); }
    else if (/kinnbart/.test(p)) { next.beardStyle = "goatee"; matched.push("Bart: Kinnbart"); }

    // Brille (gelb/schwarz/weitere + Toenung)
    if (/ohne brille|keine brille/.test(p)) {
      next.glassesStyle = "none";
      next.glassesTinted = false;
      matched.push("Brille: Keine");
    } else if (/brille|sonnenbrille/.test(p)) {
      if (/sportbrille/.test(p)) next.glassesStyle = "sport";
      else if (/rund/.test(p)) next.glassesStyle = "round";
      else next.glassesStyle = "square";

      if (/gelb/.test(p)) next.glassesColor = "#eab308";
      else if (/schwarz/.test(p)) next.glassesColor = "#111827";
      else if (/rot/.test(p)) next.glassesColor = "#dc2626";
      else if (/silber/.test(p)) next.glassesColor = "#94a3b8";
      else if (/blau/.test(p)) next.glassesColor = "#2563eb";

      if (/ohne t[oö]nung|klar|unget[oö]nt/.test(p)) next.glassesTinted = false;
      else if (/t[oö]nung|get[oö]nt|sonnenbrille/.test(p)) next.glassesTinted = true;
      matched.push(`Brille: ${next.glassesStyle} (${next.glassesTinted ? "getoent" : "klar"})`);
    }

    // Uhr links/rechts
    if (/ohne uhr|keine uhr/.test(p)) { next.watchSide = "none"; matched.push("Uhr: Keine"); }
    else if (/uhr.*beide|beide.*uhr/.test(p)) { next.watchSide = "both"; matched.push("Uhr: Beide Seiten"); }
    else if (/uhr.*links|linke.*uhr/.test(p)) { next.watchSide = "left"; matched.push("Uhr: Links"); }
    else if (/uhr.*rechts|rechte.*uhr/.test(p)) { next.watchSide = "right"; matched.push("Uhr: Rechts"); }
    else if (/\buhr\b|smartwatch|tracker/.test(p)) { next.watchSide = "left"; matched.push("Uhr: Links"); }

    // Rucksack
    if (/ohne rucksack|kein rucksack/.test(p)) { next.hasBackpack = false; matched.push("Rucksack: Ohne"); }
    else if (/rucksack|gym[- ]?bag|tasche/.test(p)) { next.hasBackpack = true; matched.push("Rucksack: Mit"); }

    // Kopf-Accessoire
    if (/stirnband/.test(p)) { next.headwear = "headband"; matched.push("Accessoire: Stirnband"); }
    else if (/\bcap\b|kappe|m[uü]tze/.test(p)) { next.headwear = "cap"; matched.push("Accessoire: Sport-Cap"); }

    // Oberteil & Farbe
    if (/hoodie|kapuzenpulli/.test(p)) { next.topStyle = "hoodie"; matched.push("Oberteil: Hoodie"); }
    else if (/tanktop|muskelshirt/.test(p)) { next.topStyle = "tanktop"; matched.push("Oberteil: Tanktop"); }
    else if (/jacke|trainingsjacke/.test(p)) { next.topStyle = "track_jacket"; matched.push("Oberteil: Trainingsjacke"); }
    else if (/compression/.test(p)) { next.topStyle = "compression"; matched.push("Oberteil: Compression"); }
    else if (/t-?shirt|shirt/.test(p)) { next.topStyle = "tshirt"; matched.push("Oberteil: T-Shirt"); }

    if (/(rot(?:er|es)?|fitnesskind)\s+(hoodie|shirt|t-?shirt|tanktop|jacke|oberteil)/.test(p)) { next.topColor = "#cc1818"; matched.push("Oberteil-Farbe: Rot"); }
    else if (/schwarz(?:er|es)?\s+(hoodie|shirt|t-?shirt|tanktop|jacke|oberteil)/.test(p)) { next.topColor = "#18181b"; matched.push("Oberteil-Farbe: Schwarz"); }
    else if (/blau(?:er|es)?\s+(hoodie|shirt|t-?shirt|tanktop|jacke|oberteil)/.test(p)) { next.topColor = "#2563eb"; matched.push("Oberteil-Farbe: Blau"); }
    else if (/gr[uü]n(?:er|es)?\s+(hoodie|shirt|t-?shirt|tanktop|jacke|oberteil)/.test(p)) { next.topColor = "#047857"; matched.push("Oberteil-Farbe: Gruen"); }
    else if (/wei[sß](?:er|es)?\s+(hoodie|shirt|t-?shirt|tanktop|jacke|oberteil)/.test(p)) { next.topColor = "#f1f5f9"; matched.push("Oberteil-Farbe: Weiss"); }

    // Hose
    if (/shorts|kurze hose/.test(p)) { next.bottomStyle = "shorts"; matched.push("Hose: Shorts"); }
    else if (/leggings/.test(p)) { next.bottomStyle = "leggings"; matched.push("Hose: Leggings"); }
    else if (/trainingshose/.test(p)) { next.bottomStyle = "track_pants"; matched.push("Hose: Trainingshose"); }
    else if (/jogginghose|jogger/.test(p)) { next.bottomStyle = "joggers"; matched.push("Hose: Jogginghose"); }

    // Hintergrund
    if (/transparent/.test(p)) { next.bgStyle = "transparent"; matched.push("Hintergrund: Transparent"); }
    else if (/heller hintergrund|weiss.*hintergrund/.test(p)) { next.bgStyle = "light_minimal"; matched.push("Hintergrund: Hell Minimal"); }
    else if (/roter hintergrund|fitnesskind hintergrund/.test(p)) { next.bgStyle = "fk_red"; matched.push("Hintergrund: FitnessKind Rot"); }
    else if (/blauer hintergrund/.test(p)) { next.bgStyle = "sport_blue"; matched.push("Hintergrund: Sport Blau"); }
    else if (/dunkler hintergrund|studio hintergrund/.test(p)) { next.bgStyle = "dark_studio"; matched.push("Hintergrund: Studio Dunkel"); }

    // Format
    if (/\bgif\b|animiert/.test(p)) { next.outputFormat = "gif"; matched.push("Format: Animiertes GIF"); }
    else if (/\bpng\b|statisch/.test(p)) { next.outputFormat = "png"; matched.push("Format: PNG"); }

    next.promptUsed = raw;
    return { config: next, matched };
  }

  function randomConfig() {
    const pick = arr => arr[Math.floor(Math.random() * arr.length)];
    return normalizeConfig({
      skinTone: pick(SKIN_TONES).hex,
      hairStyle: pick(HAIR_STYLES).id,
      hairColor: pick(HAIR_COLORS).hex,
      eyeStyle: pick(EYE_STYLES).id,
      eyeColor: pick(EYE_COLORS).hex,
      mouthStyle: pick(MOUTH_STYLES).id,
      beardStyle: Math.random() > 0.65 ? pick(BEARD_STYLES).id : "none",
      glassesStyle: Math.random() > 0.55 ? pick(GLASSES_STYLES.slice(1)).id : "none",
      glassesColor: pick(GLASSES_COLORS).hex,
      glassesTinted: Math.random() > 0.5,
      watchSide: pick(WATCH_SIDES).id,
      watchColor: pick(WATCH_COLORS).hex,
      hasBackpack: Math.random() > 0.55,
      backpackColor: pick(BACKPACK_COLORS).hex,
      headwear: Math.random() > 0.7 ? pick(HEADWEAR_STYLES.slice(1)).id : "none",
      headwearColor: pick(CLOTHING_COLORS).hex,
      topStyle: pick(TOP_STYLES).id,
      topColor: pick(CLOTHING_COLORS).hex,
      bottomStyle: pick(BOTTOM_STYLES).id,
      bottomColor: pick(CLOTHING_COLORS.slice(1, 5)).hex,
      shoesStyle: pick(SHOE_STYLES).id,
      shoesColor: pick(CLOTHING_COLORS).hex,
      bgStyle: pick(BG_STYLES).id
    });
  }

  // =========================================================================
  // INTERAKTIVER BITME-EDITOR (Fuer Studio Manager & Member WebApp / Windows)
  // =========================================================================
  function renderEditor(container, opts) {
    if (!container) return;
    const o = opts || {};
    const mode = o.mode === "studio" ? "studio" : "member"; // studio = Inhalt-Editor Vorlagen + KI-Setup
    const initialCfg = normalizeConfig(o.initialConfig);
    let currentCfg = normalizeConfig(initialCfg);
    let savedSnapshot = JSON.stringify(initialCfg);
    const undoStack = [];
    let activeTab = "face";
    let previewMode = "standard"; // standard | phone | map
    let templates = Array.isArray(o.templates) ? o.templates.slice() : [];
    let aiProviderCfg = o.aiProviderCfg || {};
    let statusBanner = "";
    let statusIsErr = false;

    const isDirty = () => JSON.stringify(currentCfg) !== savedSnapshot;

    function pushUndo() {
      undoStack.push(JSON.stringify(currentCfg));
      if (undoStack.length > 40) undoStack.shift();
    }

    function applyPatch(patch, label) {
      pushUndo();
      currentCfg = normalizeConfig(Object.assign({}, currentCfg, patch));
      if (label) { statusBanner = label; statusIsErr = false; }
      draw();
    }

    function swatchRow(items, activeVal, dataAttr, label) {
      return `
        <div style="margin-bottom:12px;">
          <div style="font-size:12px;font-weight:700;margin-bottom:6px;opacity:.85;">${esc(label)}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${items.map(it => {
              const sel = String(activeVal).toLowerCase() === String(it.hex).toLowerCase();
              return `<button type="button" ${dataAttr}="${esc(it.hex)}" title="${esc(it.label)}" style="width:30px;height:30px;border-radius:50%;background:${esc(it.hex)};border:${sel ? "3px solid #dc2626" : "2px solid rgba(148,163,184,0.6)"};cursor:pointer;box-shadow:${sel ? "0 0 0 2px #fff inset" : "none"};"></button>`;
            }).join("")}
          </div>
        </div>
      `;
    }

    function chipRow(items, activeVal, dataAttr, label) {
      return `
        <div style="margin-bottom:12px;">
          <div style="font-size:12px;font-weight:700;margin-bottom:6px;opacity:.85;">${esc(label)}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${items.map(it => {
              const sel = String(activeVal) === String(it.id);
              return `<button type="button" ${dataAttr}="${esc(it.id)}" style="padding:6px 11px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;border:1px solid ${sel ? "#dc2626" : "rgba(148,163,184,0.45)"};background:${sel ? "#dc2626" : "transparent"};color:${sel ? "#ffffff" : "inherit"};">${esc(it.label)}</button>`;
            }).join("")}
          </div>
        </div>
      `;
    }

    function draw() {
      const dirty = isDirty();
      let controlsHtml = "";

      if (activeTab === "face") {
        controlsHtml = `
          ${swatchRow(SKIN_TONES, currentCfg.skinTone, "data-bm-skin", "Hautfarbe")}
          ${chipRow(HAIR_STYLES, currentCfg.hairStyle, "data-bm-hair-style", "Haare (Form)")}
          ${swatchRow(HAIR_COLORS, currentCfg.hairColor, "data-bm-hair-color", "Haarfarbe")}
          ${chipRow(EYE_STYLES, currentCfg.eyeStyle, "data-bm-eye-style", "Augenform")}
          ${swatchRow(EYE_COLORS, currentCfg.eyeColor, "data-bm-eye-color", "Augenfarbe")}
          ${chipRow(MOUTH_STYLES, currentCfg.mouthStyle, "data-bm-mouth", "Mund / Ausdruck")}
          ${chipRow(BEARD_STYLES, currentCfg.beardStyle, "data-bm-beard", "Bart")}
        `;
      } else if (activeTab === "accessories") {
        controlsHtml = `
          ${chipRow(GLASSES_STYLES, currentCfg.glassesStyle, "data-bm-glasses-style", "Brille hinzufuegen / entfernen")}
          ${currentCfg.glassesStyle !== "none" ? `
            ${swatchRow(GLASSES_COLORS, currentCfg.glassesColor, "data-bm-glasses-color", "Brillenfarbe (Gelb, Schwarz, weitere)")}
            <div style="margin-bottom:12px;display:flex;gap:8px;">
              <button type="button" data-bm-glasses-tint="false" style="padding:7px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid ${!currentCfg.glassesTinted ? "#dc2626" : "rgba(148,163,184,0.5)"};background:${!currentCfg.glassesTinted ? "#dc2626" : "transparent"};color:${!currentCfg.glassesTinted ? "#fff" : "inherit"};">Ohne Toenung (Klar)</button>
              <button type="button" data-bm-glasses-tint="true" style="padding:7px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid ${currentCfg.glassesTinted ? "#dc2626" : "rgba(148,163,184,0.5)"};background:${currentCfg.glassesTinted ? "#dc2626" : "transparent"};color:${currentCfg.glassesTinted ? "#fff" : "inherit"};">Mit Toenung (Sonnenbrille)</button>
            </div>
          ` : ""}
          ${chipRow(WATCH_SIDES, currentCfg.watchSide, "data-bm-watch-side", "Uhr / Fitness-Tracker (links & rechts)")}
          ${currentCfg.watchSide !== "none" ? swatchRow(WATCH_COLORS, currentCfg.watchColor, "data-bm-watch-color", "Uhr-Farbe") : ""}
          <div style="margin-bottom:12px;">
            <div style="font-size:12px;font-weight:700;margin-bottom:6px;opacity:.85;">Rucksack / Gym-Bag</div>
            <div style="display:flex;gap:8px;">
              <button type="button" data-bm-backpack="false" style="padding:7px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid ${!currentCfg.hasBackpack ? "#dc2626" : "rgba(148,163,184,0.5)"};background:${!currentCfg.hasBackpack ? "#dc2626" : "transparent"};color:${!currentCfg.hasBackpack ? "#fff" : "inherit"};">Ohne Rucksack</button>
              <button type="button" data-bm-backpack="true" style="padding:7px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid ${currentCfg.hasBackpack ? "#dc2626" : "rgba(148,163,184,0.5)"};background:${currentCfg.hasBackpack ? "#dc2626" : "transparent"};color:${currentCfg.hasBackpack ? "#fff" : "inherit"};">Mit Rucksack</button>
            </div>
          </div>
          ${currentCfg.hasBackpack ? swatchRow(BACKPACK_COLORS, currentCfg.backpackColor, "data-bm-backpack-color", "Rucksack-Farbe") : ""}
          ${chipRow(HEADWEAR_STYLES, currentCfg.headwear, "data-bm-headwear", "Kopf-Accessoire")}
          ${currentCfg.headwear !== "none" ? swatchRow(CLOTHING_COLORS, currentCfg.headwearColor, "data-bm-headwear-color", "Farbe Kopf-Accessoire") : ""}
        `;
      } else if (activeTab === "outfits") {
        controlsHtml = `
          <div style="margin-bottom:14px;">
            <div style="font-size:12px;font-weight:700;margin-bottom:6px;opacity:.85;">Studio- &amp; Fitness-Outfits (1-Klick-Presets)</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${STUDIO_OUTFIT_PRESETS.map(pr => `<button type="button" data-bm-preset="${esc(pr.id)}" style="padding:7px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid #dc2626;background:rgba(220,38,38,0.1);color:inherit;">${esc(pr.label)}</button>`).join("")}
            </div>
          </div>
          ${chipRow(TOP_STYLES, currentCfg.topStyle, "data-bm-top-style", "Oberteil")}
          ${swatchRow(CLOTHING_COLORS, currentCfg.topColor, "data-bm-top-color", "Oberteil-Farbe")}
          ${chipRow(BOTTOM_STYLES, currentCfg.bottomStyle, "data-bm-bottom-style", "Hose")}
          ${swatchRow(CLOTHING_COLORS, currentCfg.bottomColor, "data-bm-bottom-color", "Hosen-Farbe")}
          ${chipRow(SHOE_STYLES, currentCfg.shoesStyle, "data-bm-shoe-style", "Schuhe")}
          ${swatchRow(CLOTHING_COLORS, currentCfg.shoesColor, "data-bm-shoe-color", "Schuh-Farbe")}
        `;
      } else if (activeTab === "background") {
        controlsHtml = `
          ${chipRow(BG_STYLES, currentCfg.bgStyle, "data-bm-bg-style", "Hintergrund (transparent oder Studio-Verlauf)")}
          <div style="margin-bottom:12px;">
            <div style="font-size:12px;font-weight:700;margin-bottom:6px;opacity:.85;">Ausgabeformat fuer Cloud-Speicherung</div>
            <div style="display:flex;gap:8px;">
              <button type="button" data-bm-format="png" style="padding:7px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid ${currentCfg.outputFormat !== "gif" ? "#dc2626" : "rgba(148,163,184,0.5)"};background:${currentCfg.outputFormat !== "gif" ? "#dc2626" : "transparent"};color:${currentCfg.outputFormat !== "gif" ? "#fff" : "inherit"};">PNG (512x512 gestochen scharf)</button>
              <button type="button" data-bm-format="gif" style="padding:7px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid ${currentCfg.outputFormat === "gif" ? "#dc2626" : "rgba(148,163,184,0.5)"};background:${currentCfg.outputFormat === "gif" ? "#dc2626" : "transparent"};color:${currentCfg.outputFormat === "gif" ? "#fff" : "inherit"};">Animiertes GIF (GIF89a)</button>
            </div>
          </div>
          <div style="padding:12px;border-radius:10px;border:1px solid rgba(148,163,184,0.35);font-size:12px;line-height:1.5;">
            <strong>Einheitliche Groesse &amp; Lizenz-Nachweis:</strong><br>
            Alle BitMes werden immer im festen 1:1-Format (512x512 mit 10 % Safe-Zone) gerendert und erscheinen in Community-Karte, Profil, Freunden und Chat exakt gleich gross. Alle Grafiken sind 100 % eigene FitnessKind Vektor-Erstellung (kein Bitmoji-Nachbau).
          </div>
        `;
      } else if (activeTab === "prompt") {
        controlsHtml = `
          <div style="margin-bottom:14px;">
            <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Prompt-Rendersystem (Beschreibung -> Parameter -> Echtes PNG/GIF)</div>
            <textarea id="fkBmPromptInput" rows="3" placeholder="Beispiel: Blonde lange Haare, gelbe getoente Brille, Uhr rechts, mit Rucksack, roter Hoodie, schwarze Jogginghose, transparenter Hintergrund, GIF" style="width:100%;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid rgba(148,163,184,0.5);background:transparent;color:inherit;font-family:inherit;font-size:13px;">${esc(currentCfg.promptUsed || "")}</textarea>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
              <button type="button" id="fkBmApplyPromptBtn" style="padding:8px 14px;border-radius:8px;border:none;background:#dc2626;color:#fff;font-weight:700;font-size:12px;cursor:pointer;">Prompt anwenden &amp; live rendern</button>
              <button type="button" id="fkBmTestGifBtn" style="padding:8px 14px;border-radius:8px;border:1px solid rgba(148,163,184,0.5);background:transparent;color:inherit;font-weight:600;font-size:12px;cursor:pointer;">GIF-Vorschau testen</button>
            </div>
            <div id="fkBmGifTestBox" style="margin-top:10px;"></div>
          </div>

          <div style="margin-bottom:14px;">
            <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Cloud-Vorlagen aus dem Studio Manager (${templates.length} verfuegbar)</div>
            ${templates.length ? `
              <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;">
                ${templates.map(t => `
                  <div style="padding:8px;border-radius:10px;border:1px solid rgba(148,163,184,0.35);text-align:center;">
                    ${t.imageUrl ? `<img src="${esc(t.imageUrl)}" alt="${esc(t.name)}" style="width:68px;height:68px;border-radius:10px;object-fit:contain;background:rgba(0,0,0,0.08);">` : ""}
                    <div style="font-size:12px;font-weight:700;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(t.name || "Vorlage")}</div>
                    <div style="font-size:10px;opacity:.7;">v${Number(t.version || 1)}</div>
                    <div style="display:flex;gap:4px;justify-content:center;margin-top:6px;">
                      <button type="button" data-bm-load-tpl="${esc(t.id)}" style="padding:4px 8px;border-radius:6px;border:1px solid #dc2626;background:transparent;color:inherit;font-size:11px;cursor:pointer;">Uebernehmen</button>
                      ${mode === "studio" ? `<button type="button" data-bm-del-tpl="${esc(t.id)}" style="padding:4px 8px;border-radius:6px;border:1px solid rgba(220,38,38,0.5);background:transparent;color:#dc2626;font-size:11px;cursor:pointer;">Loeschen</button>` : ""}
                    </div>
                  </div>
                `).join("")}
              </div>
            ` : `<div style="font-size:12px;opacity:.75;padding:10px;border-radius:8px;border:1px dashed rgba(148,163,184,0.4);">Noch keine Studio-Vorlagen in der Cloud (bitme_templates). Im Studio Manager koennen Vorlagen direkt erstellt und gespeichert werden.</div>`}
          </div>

          ${mode === "studio" ? `
            <div style="padding:12px;border-radius:10px;border:1px solid rgba(148,163,184,0.4);margin-top:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                <div>
                  <div style="font-size:13px;font-weight:800;">Optionales externes KI-Render-Einrichtungs-Tool</div>
                  <div style="font-size:11px;opacity:.8;">Status: <strong>${aiProviderCfg && aiProviderCfg.connected ? "Konfiguriert (" + esc(aiProviderCfg.providerLabel || aiProviderCfg.providerId) + ")" : "Bereit, Live-Verbindung braucht Einrichtung"}</strong> · Lokal-Renderer laeuft sofort ohne externen Key.</div>
                </div>
                <span style="font-size:11px;opacity:.75;">Quelle: Cloud (webtool_config/bitme_render_provider) · Stand: ${esc(formatBerlinTs(aiProviderCfg && aiProviderCfg.updatedAt))}</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-bottom:10px;">
                ${EXTERNAL_AI_PROVIDERS.map(prov => `
                  <div style="padding:9px;border-radius:8px;border:1px solid ${aiProviderCfg && aiProviderCfg.providerId === prov.id ? "#dc2626" : "rgba(148,163,184,0.35)"};font-size:11.5px;">
                    <div style="font-weight:700;">${esc(prov.label)} ${prov.recommended ? "(Empfohlen)" : ""}</div>
                    <div style="opacity:.8;margin:4px 0;">${esc(prov.suitability)}</div>
                    <div style="opacity:.75;">Kosten: ${esc(prov.costs)}</div>
                    <div style="margin-top:6px;font-size:11px;opacity:.85;">${prov.steps.map(s => esc(s)).join("<br>")}</div>
                  </div>
                `).join("")}
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                <select id="fkBmAiProvSelect" style="padding:7px 10px;border-radius:8px;border:1px solid rgba(148,163,184,0.5);">
                  ${EXTERNAL_AI_PROVIDERS.map(p => `<option value="${esc(p.id)}" ${aiProviderCfg && aiProviderCfg.providerId === p.id ? "selected" : ""}>${esc(p.label)}</option>`).join("")}
                </select>
                <input type="password" id="fkBmAiKeyInput" placeholder="Neuen API-Key eingeben (wird nur maskiert gespeichert)" style="flex:1;min-width:200px;padding:7px 10px;border-radius:8px;border:1px solid rgba(148,163,184,0.5);">
                <button type="button" id="fkBmAiSaveBtn" style="padding:7px 12px;border-radius:8px;border:none;background:#111827;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Anbieter speichern</button>
                <button type="button" id="fkBmAiDisconnectBtn" style="padding:7px 12px;border-radius:8px;border:1px solid #dc2626;background:transparent;color:#dc2626;font-size:12px;font-weight:700;cursor:pointer;">Trennen</button>
              </div>
            </div>
          ` : ""}
        `;
      }

      container.innerHTML = `
        <div class="fk-bitme-editor-root" style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div>
              <h3 style="margin:0;font-size:18px;">${mode === "studio" ? "BitMe Vorlagen-Editor & Prompt-Rendersystem" : "Mein BitMe bearbeiten"}</h3>
              <div style="font-size:12px;opacity:.78;">
                Version v${Number(currentCfg.version || 1)} · Format: ${currentCfg.outputFormat === "gif" ? "Animiertes GIF" : "PNG 512x512"} ·
                Quelle: ${esc(o.sourceLabel || "Cloud (users / Storage bitme_renders)")} · Stand: ${esc(formatBerlinTs(currentCfg.updatedAt))}
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" id="fkBmUndoBtn" ${undoStack.length === 0 ? "disabled" : ""} style="padding:7px 11px;border-radius:8px;border:1px solid rgba(148,163,184,0.5);background:transparent;color:inherit;font-size:12px;font-weight:600;cursor:pointer;opacity:${undoStack.length ? 1 : 0.45};">Rueckgaengig (${undoStack.length})</button>
              <button type="button" id="fkBmRandomBtn" style="padding:7px 11px;border-radius:8px;border:1px solid rgba(148,163,184,0.5);background:transparent;color:inherit;font-size:12px;font-weight:600;cursor:pointer;">Zufall</button>
              <button type="button" id="fkBmResetBtn" style="padding:7px 11px;border-radius:8px;border:1px solid rgba(148,163,184,0.5);background:transparent;color:inherit;font-size:12px;font-weight:600;cursor:pointer;">Zuruecksetzen</button>
              ${typeof o.onCancel === "function" ? `<button type="button" id="fkBmCancelBtn" style="padding:7px 11px;border-radius:8px;border:1px solid rgba(148,163,184,0.5);background:transparent;color:inherit;font-size:12px;font-weight:600;cursor:pointer;">Abbrechen${dirty ? " *" : ""}</button>` : ""}
            </div>
          </div>

          ${statusBanner ? `<div role="alert" style="padding:9px 12px;border-radius:8px;font-size:12.5px;border:1px solid ${statusIsErr ? "#dc2626" : "#16a34a"};background:${statusIsErr ? "rgba(220,38,38,0.12)" : "rgba(22,163,74,0.12)"};color:${statusIsErr ? "#dc2626" : "#15803d"};">${esc(statusBanner)}</div>` : ""}

          <div style="display:grid;grid-template-columns:minmax(240px,310px) 1fr;gap:16px;align-items:start;">
            <div style="padding:14px;border-radius:14px;border:1px solid rgba(148,163,184,0.35);display:flex;flex-direction:column;align-items:center;gap:10px;">
              <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
                <button type="button" data-bm-prev="standard" style="padding:5px 9px;border-radius:7px;font-size:11px;font-weight:700;cursor:pointer;border:1px solid ${previewMode === "standard" ? "#dc2626" : "rgba(148,163,184,0.45)"};background:${previewMode === "standard" ? "#dc2626" : "transparent"};color:${previewMode === "standard" ? "#fff" : "inherit"};">1:1 Standard</button>
                <button type="button" data-bm-prev="phone" style="padding:5px 9px;border-radius:7px;font-size:11px;font-weight:700;cursor:pointer;border:1px solid ${previewMode === "phone" ? "#dc2626" : "rgba(148,163,184,0.45)"};background:${previewMode === "phone" ? "#dc2626" : "transparent"};color:${previewMode === "phone" ? "#fff" : "inherit"};">Handy 9:16</button>
                <button type="button" data-bm-prev="map" style="padding:5px 9px;border-radius:7px;font-size:11px;font-weight:700;cursor:pointer;border:1px solid ${previewMode === "map" ? "#dc2626" : "rgba(148,163,184,0.45)"};background:${previewMode === "map" ? "#dc2626" : "transparent"};color:${previewMode === "map" ? "#fff" : "inherit"};">Karte &amp; Chat</button>
              </div>

              ${previewMode === "phone" ? `
                <div style="width:180px;height:320px;border-radius:22px;border:3px solid #334155;background:#0f172a;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;gap:10px;">
                  <div style="font-size:11px;color:#94a3b8;font-weight:700;">Profil-Vorschau (9:16)</div>
                  <canvas id="fkBmLiveCanvas" width="256" height="256" style="width:144px;height:144px;border-radius:50%;border:3px solid #dc2626;background:repeating-conic-gradient(#334155 0% 25%, #1e293b 0% 50%) 50% / 14px 14px;"></canvas>
                  <div style="font-size:12px;color:#fff;font-weight:700;">Einheitliche Groesse</div>
                </div>
              ` : previewMode === "map" ? `
                <div style="width:100%;display:flex;flex-direction:column;align-items:center;gap:12px;padding:12px 0;">
                  <div style="display:flex;align-items:center;gap:16px;">
                    <div style="text-align:center;">
                      <canvas id="fkBmLiveCanvas" width="120" height="120" style="width:84px;height:84px;border-radius:50%;border:3px solid #dc2626;background:repeating-conic-gradient(#cbd5e1 0% 25%, #e2e8f0 0% 50%) 50% / 12px 12px;"></canvas>
                      <div style="font-size:11px;opacity:.8;margin-top:4px;">Community-Karte</div>
                    </div>
                    <div style="text-align:center;">
                      <canvas id="fkBmMiniCanvas" width="64" height="64" style="width:52px;height:52px;border-radius:50%;border:2px solid #dc2626;background:repeating-conic-gradient(#cbd5e1 0% 25%, #e2e8f0 0% 50%) 50% / 10px 10px;"></canvas>
                      <div style="font-size:11px;opacity:.8;margin-top:4px;">Chat &amp; Freunde</div>
                    </div>
                  </div>
                  <div style="font-size:11px;opacity:.75;text-align:center;">Alle BitMes nutzen identische Safe-Zone &amp; Proportionen.</div>
                </div>
              ` : `
                <canvas id="fkBmLiveCanvas" width="256" height="256" style="width:236px;height:236px;border-radius:16px;border:2px solid #dc2626;background:repeating-conic-gradient(#cbd5e1 0% 25%, #e2e8f0 0% 50%) 50% / 16px 16px;"></canvas>
              `}

              ${mode === "studio" ? `
                <input type="text" id="fkBmTplNameInput" placeholder="Vorlagen-Name (z. B. Trainer Pro)" value="${esc(o.templateName || "")}" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid rgba(148,163,184,0.5);font-size:12.5px;">
              ` : ""}

              <button type="button" id="fkBmSaveBtn" style="width:100%;padding:10px 14px;border-radius:10px;border:none;background:#dc2626;color:#fff;font-weight:800;font-size:13px;cursor:pointer;">
                ${mode === "studio" ? "Als Cloud-Vorlage rendern & speichern" : "BitMe rendern & in Cloud speichern"}
              </button>

              ${mode === "member" && typeof o.onDeleteBitMe === "function" ? `
                <button type="button" id="fkBmDeleteBtn" style="width:100%;padding:8px 12px;border-radius:10px;border:1px solid rgba(220,38,38,0.6);background:transparent;color:#dc2626;font-weight:700;font-size:12px;cursor:pointer;">
                  BitMe loeschen &amp; wieder Community-Foto nutzen
                </button>
              ` : ""}
            </div>

            <div style="padding:14px;border-radius:14px;border:1px solid rgba(148,163,184,0.35);">
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;border-bottom:1px solid rgba(148,163,184,0.3);padding-bottom:10px;">
                ${[
                  ["face", "Gesicht & Haare"],
                  ["accessories", "Accessoires"],
                  ["outfits", "Klamotten & Outfits"],
                  ["background", "Hintergrund & Format"],
                  ["prompt", "Prompt & Vorlagen"]
                ].map(([k, lbl]) => `
                  <button type="button" data-bm-tab="${k}" style="padding:7px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid ${activeTab === k ? "#dc2626" : "rgba(148,163,184,0.45)"};background:${activeTab === k ? "#dc2626" : "transparent"};color:${activeTab === k ? "#fff" : "inherit"};">${lbl}</button>
                `).join("")}
              </div>
              <div style="max-height:430px;overflow-y:auto;padding-right:4px;">
                ${controlsHtml}
              </div>
            </div>
          </div>
        </div>
      `;

      const liveCanvas = container.querySelector("#fkBmLiveCanvas");
      if (liveCanvas) renderToCanvas(liveCanvas, currentCfg, { size: 256, frame: 0 });
      const miniCanvas = container.querySelector("#fkBmMiniCanvas");
      if (miniCanvas) renderToCanvas(miniCanvas, currentCfg, { size: 128, frame: 0 });

      // Tab & Preview Switches
      container.querySelectorAll("[data-bm-tab]").forEach(b => b.addEventListener("click", () => { activeTab = b.getAttribute("data-bm-tab"); draw(); }));
      container.querySelectorAll("[data-bm-prev]").forEach(b => b.addEventListener("click", () => { previewMode = b.getAttribute("data-bm-prev"); draw(); }));

      // Controls Binding
      const bindAttr = (attr, key, transform) => {
        container.querySelectorAll("[" + attr + "]").forEach(b => b.addEventListener("click", () => {
          const val = b.getAttribute(attr);
          applyPatch({ [key]: transform ? transform(val) : val });
        }));
      };
      bindAttr("data-bm-skin", "skinTone");
      bindAttr("data-bm-hair-style", "hairStyle");
      bindAttr("data-bm-hair-color", "hairColor");
      bindAttr("data-bm-eye-style", "eyeStyle");
      bindAttr("data-bm-eye-color", "eyeColor");
      bindAttr("data-bm-mouth", "mouthStyle");
      bindAttr("data-bm-beard", "beardStyle");
      bindAttr("data-bm-glasses-style", "glassesStyle");
      bindAttr("data-bm-glasses-color", "glassesColor");
      bindAttr("data-bm-glasses-tint", "glassesTinted", v => v === "true");
      bindAttr("data-bm-watch-side", "watchSide");
      bindAttr("data-bm-watch-color", "watchColor");
      bindAttr("data-bm-backpack", "hasBackpack", v => v === "true");
      bindAttr("data-bm-backpack-color", "backpackColor");
      bindAttr("data-bm-headwear", "headwear");
      bindAttr("data-bm-headwear-color", "headwearColor");
      bindAttr("data-bm-top-style", "topStyle");
      bindAttr("data-bm-top-color", "topColor");
      bindAttr("data-bm-bottom-style", "bottomStyle");
      bindAttr("data-bm-bottom-color", "bottomColor");
      bindAttr("data-bm-shoe-style", "shoesStyle");
      bindAttr("data-bm-shoe-color", "shoesColor");
      bindAttr("data-bm-bg-style", "bgStyle");
      bindAttr("data-bm-format", "outputFormat");

      container.querySelectorAll("[data-bm-preset]").forEach(b => b.addEventListener("click", () => {
        const pr = STUDIO_OUTFIT_PRESETS.find(x => x.id === b.getAttribute("data-bm-preset"));
        if (pr) applyPatch(pr.patch, `Studio-Outfit „${pr.label}“ uebernommen.`);
      }));

      // Undo / Random / Reset / Cancel
      container.querySelector("#fkBmUndoBtn")?.addEventListener("click", () => {
        if (!undoStack.length) return;
        currentCfg = normalizeConfig(JSON.parse(undoStack.pop()));
        statusBanner = "Letzte Aenderung rueckgaengig gemacht.";
        statusIsErr = false;
        draw();
      });
      container.querySelector("#fkBmRandomBtn")?.addEventListener("click", () => {
        pushUndo();
        currentCfg = randomConfig();
        statusBanner = "Zufaelliges BitMe generiert.";
        statusIsErr = false;
        draw();
      });
      container.querySelector("#fkBmResetBtn")?.addEventListener("click", () => {
        pushUndo();
        currentCfg = defaultConfig();
        statusBanner = "Auf Standard-Konfiguration zurueckgesetzt.";
        statusIsErr = false;
        draw();
      });
      container.querySelector("#fkBmCancelBtn")?.addEventListener("click", () => {
        if (isDirty()) {
          const ok = global.confirm("Du hast ungespeicherte Aenderungen am BitMe. Wirklich abbrechen und verwerfen?");
          if (!ok) return;
        }
        if (typeof o.onCancel === "function") o.onCancel();
      });

      // Prompt apply & GIF preview
      container.querySelector("#fkBmApplyPromptBtn")?.addEventListener("click", () => {
        const txt = (container.querySelector("#fkBmPromptInput")?.value || "").trim();
        if (!txt) {
          statusBanner = "Bitte zuerst eine Prompt-Beschreibung eingeben.";
          statusIsErr = true;
          draw();
          return;
        }
        const res = parsePromptToConfig(txt, currentCfg);
        pushUndo();
        currentCfg = res.config;
        statusBanner = res.matched.length
          ? `Prompt angewendet (${res.matched.length} Merkmale erkannt: ${res.matched.join(", ")}).`
          : "Prompt uebernommen. Tipp: Nenne z. B. Haarfarbe, Brille (gelb/getoent), Uhr links/rechts, Rucksack oder Hoodie.";
        statusIsErr = false;
        draw();
      });

      container.querySelector("#fkBmTestGifBtn")?.addEventListener("click", () => {
        const box = container.querySelector("#fkBmGifTestBox");
        if (!box) return;
        try {
          const gifBlob = renderToAnimatedGifBlob(currentCfg, 220);
          const url = URL.createObjectURL(gifBlob);
          box.innerHTML = `<div style="display:flex;align-items:center;gap:10px;padding:8px;border-radius:8px;border:1px solid rgba(148,163,184,0.35);"><img src="${url}" alt="Animierte GIF-Vorschau" style="width:76px;height:76px;border-radius:10px;border:2px solid #dc2626;"><div style="font-size:11.5px;"><strong>Echtes animiertes GIF89a gerendert</strong> (${Math.round(gifBlob.size / 1024)} KB, 2 Frames).</div></div>`;
        } catch (err) {
          box.innerHTML = `<div role="alert" style="color:#dc2626;font-size:12px;">GIF-Vorschau fehlgeschlagen: ${esc(err && err.message || err)}</div>`;
        }
      });

      // Load / Delete Cloud Template
      container.querySelectorAll("[data-bm-load-tpl]").forEach(b => b.addEventListener("click", () => {
        const tpl = templates.find(x => x.id === b.getAttribute("data-bm-load-tpl"));
        if (tpl && tpl.config) applyPatch(tpl.config, `Vorlage „${tpl.name || tpl.id}“ geladen.`);
      }));
      container.querySelectorAll("[data-bm-del-tpl]").forEach(b => b.addEventListener("click", async () => {
        const id = b.getAttribute("data-bm-del-tpl");
        if (!id || typeof o.onDeleteTemplate !== "function") return;
        try {
          await o.onDeleteTemplate(id);
          templates = templates.filter(x => x.id !== id);
          statusBanner = "Vorlage aus Cloud geloescht.";
          statusIsErr = false;
          draw();
        } catch (err) {
          statusBanner = "Loeschen fehlgeschlagen: " + (err && err.message || err);
          statusIsErr = true;
          draw();
        }
      }));

      // Optional External AI Provider Setup (Studio Manager)
      container.querySelector("#fkBmAiSaveBtn")?.addEventListener("click", async () => {
        if (typeof o.onSaveAiProvider !== "function") return;
        const provId = container.querySelector("#fkBmAiProvSelect")?.value || "openai_image";
        const keyVal = (container.querySelector("#fkBmAiKeyInput")?.value || "").trim();
        const prov = EXTERNAL_AI_PROVIDERS.find(x => x.id === provId) || EXTERNAL_AI_PROVIDERS[0];
        try {
          const saved = await o.onSaveAiProvider({
            providerId: prov.id,
            providerLabel: prov.label,
            apiKey: keyVal
          });
          aiProviderCfg = saved || aiProviderCfg;
          statusBanner = `Externer KI-Anbieter (${prov.label}) maskiert gespeichert. Status: Bereit, Live-Verbindung braucht Server-Proxy.`;
          statusIsErr = false;
          draw();
        } catch (err) {
          statusBanner = "Speichern fehlgeschlagen: " + (err && err.message || err);
          statusIsErr = true;
          draw();
        }
      });
      container.querySelector("#fkBmAiDisconnectBtn")?.addEventListener("click", async () => {
        if (typeof o.onSaveAiProvider !== "function") return;
        try {
          aiProviderCfg = await o.onSaveAiProvider({ disconnect: true });
          statusBanner = "Externer KI-Anbieter getrennt.";
          statusIsErr = false;
          draw();
        } catch (err) {
          statusBanner = "Trennen fehlgeschlagen: " + (err && err.message || err);
          statusIsErr = true;
          draw();
        }
      });

      // Save & Render to Cloud
      container.querySelector("#fkBmSaveBtn")?.addEventListener("click", async () => {
        if (typeof o.onSave !== "function") return;
        const btn = container.querySelector("#fkBmSaveBtn");
        if (btn) { btn.disabled = true; btn.textContent = "Rendere & lade in Cloud hoch..."; }
        try {
          const nextVer = Number(currentCfg.version || 0) + 1;
          const finalCfg = normalizeConfig(Object.assign({}, currentCfg, {
            version: nextVer,
            updatedAt: Date.now()
          }));
          const isGif = finalCfg.outputFormat === "gif";
          const blob = isGif ? renderToAnimatedGifBlob(finalCfg, 256) : await renderToPngBlob(finalCfg, CANVAS_SIZE);
          const dataUrl = renderToDataUrl(finalCfg, 256);
          const tplName = mode === "studio" ? (container.querySelector("#fkBmTplNameInput")?.value || "").trim() : "";
          await o.onSave({
            config: finalCfg,
            blob,
            ext: isGif ? "gif" : "png",
            previewDataUrl: dataUrl,
            templateName: tplName || ("BitMe Vorlage v" + nextVer)
          });
          currentCfg = finalCfg;
          savedSnapshot = JSON.stringify(finalCfg);
          statusBanner = `BitMe v${nextVer} erfolgreich als ${isGif ? "GIF" : "PNG"} gerendert und in der Cloud gespeichert.`;
          statusIsErr = false;
          draw();
        } catch (err) {
          statusBanner = "Speichern fehlgeschlagen: " + (err && err.message || err);
          statusIsErr = true;
          draw();
        }
      });

      // Delete BitMe & restore normal Community Photo
      container.querySelector("#fkBmDeleteBtn")?.addEventListener("click", async () => {
        if (typeof o.onDeleteBitMe !== "function") return;
        const ok = global.confirm("BitMe wirklich loeschen und wieder dein normales Community-Profilbild anzeigen?");
        if (!ok) return;
        try {
          await o.onDeleteBitMe();
          statusBanner = "BitMe geloescht – dein normales Profilbild bleibt unveraendert aktiv.";
          statusIsErr = false;
          draw();
        } catch (err) {
          statusBanner = "Loeschen fehlgeschlagen: " + (err && err.message || err);
          statusIsErr = true;
          draw();
        }
      });
    }

    draw();
    return {
      isDirty,
      getConfig: () => normalizeConfig(currentCfg),
      setTemplates: nextList => { templates = Array.isArray(nextList) ? nextList.slice() : []; draw(); }
    };
  }

  global.FKBitMe = {
    ENGINE_VERSION,
    CANVAS_SIZE,
    SKIN_TONES,
    HAIR_STYLES,
    HAIR_COLORS,
    EYE_STYLES,
    EYE_COLORS,
    MOUTH_STYLES,
    BEARD_STYLES,
    GLASSES_STYLES,
    GLASSES_COLORS,
    WATCH_SIDES,
    WATCH_COLORS,
    BACKPACK_COLORS,
    HEADWEAR_STYLES,
    TOP_STYLES,
    BOTTOM_STYLES,
    SHOE_STYLES,
    CLOTHING_COLORS,
    BG_STYLES,
    STUDIO_OUTFIT_PRESETS,
    EXTERNAL_AI_PROVIDERS,
    defaultConfig,
    normalizeConfig,
    renderToCanvas,
    renderToDataUrl,
    renderToPngBlob,
    renderToAnimatedGifBlob,
    parsePromptToConfig,
    randomConfig,
    renderEditor
  };
})(window);
