/**
 * FitnessKind BitMe 3D-Look Avatar Engine v3.0, Prompt Render System & Avatar Manager UI
 *
 * Lizenz & Herkunft (vollstaendig dokumentiert in docs/memory/BITME_ASSETS_LICENSE_2026-12-19.md):
 * 100 % eigene, lizenzfreie FitnessKind Eigenentwicklung (prozedurales 3-Punkt-Licht-/Schatten-Rendering
 * mit weichen Uebergaengen, Tiefenwirkung, Layering, 12 Archetypen m1-m6/f1-f6, Fashion/Kleiderschrank/Avatar,
 * Posen/Selfie/Szenerien, PNG 512x512 & echtem GIF89a-Encoder).
 * Kein Bitmoji-/Snapchat-Nachbau, keine fremden Assets, keine Markenlogos, keine UI-Emojis,
 * kein natives 3D (SceneView/Filament-frei -> 16-KB-sicher).
 */
(function (global) {
  "use strict";

  const ENGINE_VERSION = "3.0.0";
  const CANVAS_SIZE = 512;

  // ---------------------------------------------------------------------------
  // 1. KATALOGE (100 % eigenstaendig, FitnessKind-Stil, lizenzfrei)
  // ---------------------------------------------------------------------------
  const SKIN_TONES = [
    { id: "s1", label: "Porzellan", hex: "#fce2cf" },
    { id: "s2", label: "Hell", hex: "#f5ccb0" },
    { id: "s3", label: "Warm-Hell", hex: "#e7b58e" },
    { id: "s4", label: "Gold-Mittel", hex: "#d59a6a" },
    { id: "s5", label: "Gebraeunt", hex: "#b87b4c" },
    { id: "s6", label: "Karamell", hex: "#935a34" },
    { id: "s7", label: "Espresso", hex: "#6d3f22" },
    { id: "s8", label: "Tiefbraun", hex: "#4a2915" }
  ];

  const ARCHETYPES = [
    { id: "m1", label: "M1 Athlet", gender: "m", bodyShape: "athletic", heightScale: 1.0, skinTone: "#e7b58e", hairStyle: "short_sport", hairColor: "#332118", eyebrowStyle: "sport", mouthStyle: "smile", beardStyle: "stubble" },
    { id: "m2", label: "M2 Coach", gender: "m", bodyShape: "broad", heightScale: 1.04, skinTone: "#d59a6a", hairStyle: "undercut", hairColor: "#14161b", eyebrowStyle: "thick", mouthStyle: "determined", beardStyle: "short_boxed" },
    { id: "m3", label: "M3 Runner", gender: "m", bodyShape: "slim", heightScale: 1.0, skinTone: "#f5ccb0", hairStyle: "quiff", hairColor: "#d9b04c", eyebrowStyle: "natural", mouthStyle: "broad_smile", beardStyle: "none" },
    { id: "m4", label: "M4 Urban", gender: "m", bodyShape: "athletic", heightScale: 1.02, skinTone: "#935a34", hairStyle: "curly", hairColor: "#14161b", eyebrowStyle: "thick", mouthStyle: "smirk", beardStyle: "goatee" },
    { id: "m5", label: "M5 Classic", gender: "m", bodyShape: "athletic", heightScale: 0.98, skinTone: "#fce2cf", hairStyle: "side_part", hairColor: "#63412b", eyebrowStyle: "natural", mouthStyle: "smile", beardStyle: "none" },
    { id: "m6", label: "M6 Power", gender: "m", bodyShape: "broad", heightScale: 1.06, skinTone: "#6d3f22", hairStyle: "bald", hairColor: "#14161b", eyebrowStyle: "sport", mouthStyle: "broad_smile", beardStyle: "full_beard" },
    { id: "f1", label: "F1 Fit", gender: "f", bodyShape: "athletic", heightScale: 0.98, skinTone: "#f5ccb0", hairStyle: "ponytail", hairColor: "#63412b", eyebrowStyle: "arched", mouthStyle: "smile", beardStyle: "none" },
    { id: "f2", label: "F2 Studio", gender: "f", bodyShape: "slim", heightScale: 0.96, skinTone: "#e7b58e", hairStyle: "long_waves", hairColor: "#e4be57", eyebrowStyle: "soft", mouthStyle: "broad_smile", beardStyle: "none" },
    { id: "f3", label: "F3 Yoga", gender: "f", bodyShape: "slim", heightScale: 0.95, skinTone: "#d59a6a", hairStyle: "high_bun", hairColor: "#14161b", eyebrowStyle: "arched", mouthStyle: "smile", beardStyle: "none" },
    { id: "f4", label: "F4 Street", gender: "f", bodyShape: "curvy", heightScale: 0.98, skinTone: "#935a34", hairStyle: "curly", hairColor: "#14161b", eyebrowStyle: "thick", mouthStyle: "laugh", beardStyle: "none" },
    { id: "f5", label: "F5 Energy", gender: "f", bodyShape: "athletic", heightScale: 1.0, skinTone: "#fce2cf", hairStyle: "long_straight", hairColor: "#b73720", eyebrowStyle: "natural", mouthStyle: "selfie_grin", beardStyle: "none" },
    { id: "f6", label: "F6 Pro", gender: "f", bodyShape: "curvy", heightScale: 1.02, skinTone: "#6d3f22", hairStyle: "braids", hairColor: "#14161b", eyebrowStyle: "arched", mouthStyle: "smile", beardStyle: "none" }
  ];

  const BODY_SHAPES = [
    { id: "slim", label: "Schlank" },
    { id: "athletic", label: "Athletisch" },
    { id: "broad", label: "Kraeftig" },
    { id: "curvy", label: "Kurvig" }
  ];

  const HAIR_STYLES = [
    { id: "short_sport", label: "Kurz Sport" },
    { id: "undercut", label: "Undercut" },
    { id: "quiff", label: "Volumen-Toller" },
    { id: "side_part", label: "Seitenscheitel" },
    { id: "curly", label: "Locken" },
    { id: "wavy_mid", label: "Mittel Wellig" },
    { id: "long_straight", label: "Lang Glatt" },
    { id: "long_waves", label: "Lang Wellig" },
    { id: "ponytail", label: "Zopf" },
    { id: "high_bun", label: "Dutt" },
    { id: "braids", label: "Flechtzopf" },
    { id: "bald", label: "Glatze" }
  ];

  const HAIR_COLORS = [
    { id: "black", label: "Schwarz", hex: "#16181f" },
    { id: "dark_brown", label: "Dunkelbraun", hex: "#332118" },
    { id: "brown", label: "Braun", hex: "#65422a" },
    { id: "chestnut", label: "Kastanie", hex: "#7d3b22" },
    { id: "blonde", label: "Blond", hex: "#dfb956" },
    { id: "honey", label: "Honigblond", hex: "#c89643" },
    { id: "platinum", label: "Platin", hex: "#efe3be" },
    { id: "red", label: "Rot", hex: "#b53620" },
    { id: "copper", label: "Kupfer", hex: "#cc6c2e" },
    { id: "gray", label: "Grau", hex: "#8e96a3" },
    { id: "silver", label: "Silber", hex: "#dbe1e8" },
    { id: "blue", label: "Ozeanblau", hex: "#2563eb" },
    { id: "violet", label: "Violett", hex: "#7c3aed" },
    { id: "emerald", label: "Smaragd", hex: "#059669" }
  ];

  const HIGHLIGHT_COLORS = [
    { id: "none", label: "Keine Straehnen", hex: "" },
    { id: "gold", label: "Gold-Straehnen", hex: "#f5d77f" },
    { id: "platinum", label: "Platin", hex: "#f8f1d5" },
    { id: "copper", label: "Kupfer", hex: "#e07a3b" },
    { id: "crimson", label: "Rot-Akzent", hex: "#e11d48" },
    { id: "cyan", label: "Eisblau", hex: "#38bdf8" },
    { id: "lavender", label: "Lavendel", hex: "#a78bfa" }
  ];

  const EYE_STYLES = [
    { id: "natural", label: "Natuerlich" },
    { id: "sport", label: "Sportlich" },
    { id: "almond", label: "Mandelform" },
    { id: "wide", label: "Offen" },
    { id: "relaxed", label: "Entspannt" },
    { id: "wink", label: "Zwinkern" }
  ];

  const EYE_COLORS = [
    { id: "brown", label: "Braun", hex: "#4d2f1a" },
    { id: "hazel", label: "Haselnuss", hex: "#7c5832" },
    { id: "amber", label: "Bernstein", hex: "#b45309" },
    { id: "blue", label: "Blau", hex: "#2563eb" },
    { id: "ice", label: "Eisblau", hex: "#0ea5e9" },
    { id: "green", label: "Gruen", hex: "#15803d" },
    { id: "gray", label: "Grau", hex: "#64748b" },
    { id: "dark", label: "Tiefschwarz", hex: "#1e293b" }
  ];

  const EYEBROW_STYLES = [
    { id: "natural", label: "Natuerlich" },
    { id: "arched", label: "Geschwungen" },
    { id: "thick", label: "Markant" },
    { id: "sport", label: "Dynamisch" },
    { id: "soft", label: "Sanft" }
  ];

  const NOSE_STYLES = [
    { id: "straight", label: "Gerade" },
    { id: "button", label: "Fein" },
    { id: "defined", label: "Markant" },
    { id: "wide", label: "Kraeftig" }
  ];

  const MOUTH_STYLES = [
    { id: "smile", label: "Freundlich" },
    { id: "broad_smile", label: "Breites Laecheln" },
    { id: "laugh", label: "Lachen" },
    { id: "selfie_grin", label: "Selfie-Grinsen" },
    { id: "smirk", label: "Cool" },
    { id: "determined", label: "Fokussiert" },
    { id: "neutral", label: "Neutral" }
  ];

  const BEARD_STYLES = [
    { id: "none", label: "Kein Bart" },
    { id: "stubble", label: "Dreitagebart" },
    { id: "short_boxed", label: "Kurz-Bart" },
    { id: "full_beard", label: "Vollbart" },
    { id: "goatee", label: "Kinnbart" },
    { id: "mustache", label: "Schnurrbart" }
  ];

  const TOP_STYLES = [
    { id: "tshirt", label: "T-Shirt" },
    { id: "athletic_tee", label: "Sport-Shirt" },
    { id: "hoodie", label: "Hoodie" },
    { id: "sweater", label: "Pullover" },
    { id: "polo", label: "Polo" },
    { id: "tank_top", label: "Tanktop" },
    { id: "longsleeve", label: "Longsleeve" },
    { id: "crop_top", label: "Sport-Crop" }
  ];

  const JACKET_STYLES = [
    { id: "none", label: "Keine Jacke" },
    { id: "zip_jacket", label: "Zip-Jacke" },
    { id: "bomber", label: "Bomberjacke" },
    { id: "track_jacket", label: "Trainingsjacke" },
    { id: "denim_jacket", label: "Jeansjacke" },
    { id: "coach_vest", label: "Coach-Weste" },
    { id: "leather_jacket", label: "Bikerjacke" }
  ];

  const BOTTOM_STYLES = [
    { id: "jeans", label: "Jeans" },
    { id: "joggers", label: "Jogger" },
    { id: "cargo", label: "Cargo-Hose" },
    { id: "shorts", label: "Sport-Shorts" },
    { id: "leggings", label: "Leggings" },
    { id: "pleated_skirt", label: "Faltenrock" },
    { id: "sport_dress", label: "Sport-Kleid" },
    { id: "casual_dress", label: "Freizeit-Kleid" }
  ];

  const SHOE_STYLES = [
    { id: "sneakers", label: "Sneaker" },
    { id: "running", label: "Laufschuh" },
    { id: "high_tops", label: "High-Tops" },
    { id: "boots", label: "Boots" },
    { id: "loafers", label: "Casual" },
    { id: "slides", label: "Studio-Slides" }
  ];

  const GLASSES_STYLES = [
    { id: "none", label: "Keine Brille" },
    { id: "wayfarer", label: "Klassik" },
    { id: "sport", label: "Sportbrille" },
    { id: "round", label: "Rund" },
    { id: "aviator", label: "Pilot" },
    { id: "cat_eye", label: "Modern-Slim" }
  ];

  const HEADWEAR_STYLES = [
    { id: "none", label: "Ohne" },
    { id: "cap", label: "Cap" },
    { id: "beanie", label: "Beanie" },
    { id: "bucket_hat", label: "Bucket Hat" },
    { id: "headband", label: "Stirnband" },
    { id: "visor", label: "Sport-Visor" }
  ];

  const JEWELRY_STYLES = [
    { id: "none", label: "Kein Schmuck" },
    { id: "chain_silver", label: "Silberkette" },
    { id: "chain_gold", label: "Goldkette" },
    { id: "earrings_stud", label: "Ohrstecker" },
    { id: "earrings_hoop", label: "Creolen" },
    { id: "necklace_and_studs", label: "Kette + Stecker" }
  ];

  const WATCH_SIDES = [
    { id: "none", label: "Keine Uhr" },
    { id: "left", label: "Links" },
    { id: "right", label: "Rechts" },
    { id: "both", label: "Beide" }
  ];

  const CLOTHING_COLORS = [
    { id: "white", label: "Weiss", hex: "#f1f5f9" },
    { id: "sand", label: "Sand-Beige", hex: "#cbb799" },
    { id: "charcoal", label: "Anthrazit", hex: "#262b36" },
    { id: "black", label: "Schwarz", hex: "#14161c" },
    { id: "indigo", label: "Denim-Blau", hex: "#294166" },
    { id: "navy", label: "Navy", hex: "#1e3a5f" },
    { id: "olive", label: "Oliv", hex: "#4a5d3b" },
    { id: "slate", label: "Steingrau", hex: "#64748b" },
    { id: "fk_red", label: "FK Akzent-Rot", hex: "#cc1818" },
    { id: "burgundy", label: "Bordeaux", hex: "#7f1d1d" },
    { id: "teal", label: "Petrol", hex: "#0f766e" },
    { id: "cobalt", label: "Kobalt", hex: "#2563eb" },
    { id: "amber", label: "Senf-Gold", hex: "#d97706" },
    { id: "sage", label: "Salbei", hex: "#6b8e78" }
  ];

  const ACC_COLORS = [
    { id: "black", label: "Schwarz", hex: "#16181f" },
    { id: "yellow", label: "Gelb", hex: "#eab308" },
    { id: "sand", label: "Beige", hex: "#b89f7d" },
    { id: "silver", label: "Silber", hex: "#cbd5e1" },
    { id: "gold", label: "Gold", hex: "#d97706" },
    { id: "red", label: "FK Rot", hex: "#cc1818" },
    { id: "navy", label: "Navy", hex: "#1e3a8a" },
    { id: "olive", label: "Oliv", hex: "#4d5d3b" },
    { id: "white", label: "Weiss", hex: "#f1f5f9" }
  ];

  const POSES = [
    { id: "stand", label: "Stehen" },
    { id: "wave", label: "Winken" },
    { id: "thumbs_up", label: "Daumen hoch" },
    { id: "training", label: "Training" },
    { id: "selfie", label: "Selfie-Pose" },
    { id: "peace", label: "Peace" },
    { id: "arms_crossed", label: "Stark" },
    { id: "cheer", label: "Jubel" }
  ];

  const SCENES = [
    { id: "aurora", label: "Nordlicht" },
    { id: "studio", label: "Fitness-Studio" },
    { id: "park", label: "Stadtpark" },
    { id: "beach", label: "Strand" },
    { id: "city", label: "Skyline" },
    { id: "gradient_slate", label: "Neutral Edel" },
    { id: "gradient_crimson", label: "FK Akzent" },
    { id: "transparent", label: "Transparent" }
  ];

  const CAMERA_VIEWS = [
    { id: "full", label: "Ganzkoerper" },
    { id: "upper", label: "Oberkoerper" },
    { id: "face", label: "Gesicht" },
    { id: "selfie", label: "Selfie" }
  ];

  // Kuratierte Outfits (Fashion & Sport-Outfits, 100 % eigenstaendig, keine fremden Markenlogos)
  const FASHION_OUTFITS = [
    {
      id: "urban_layer",
      label: "Urban Layer",
      group: "street",
      desc: "Beige Zip-Jacke, weisses Shirt, dunkle Jeans, Sneaker",
      patch: { topStyle: "tshirt", topColor: "#f1f5f9", jacketStyle: "zip_jacket", jacketColor: "#cbb799", bottomStyle: "jeans", bottomColor: "#294166", shoesStyle: "sneakers", shoesColor: "#f1f5f9", headwear: "cap", headwearColor: "#b89f7d", glassesStyle: "wayfarer", glassesColor: "#16181f", glassesTinted: true }
    },
    {
      id: "fk_pro_athlete",
      label: "FK Pro Athlete",
      group: "sport",
      desc: "Anthrazit Sport-Shirt, FK-Akzent, Jogger, Laufschuhe",
      patch: { topStyle: "athletic_tee", topColor: "#262b36", jacketStyle: "none", bottomStyle: "joggers", bottomColor: "#14161c", shoesStyle: "running", shoesColor: "#f1f5f9", watchSide: "left", watchColor: "#cc1818", headwear: "none", glassesStyle: "none" }
    },
    {
      id: "fk_studio_coach",
      label: "Studio Coach",
      group: "sport",
      desc: "Coach-Weste ueber Longsleeve, Cargo-Jogger, Uhr",
      patch: { topStyle: "longsleeve", topColor: "#f1f5f9", jacketStyle: "coach_vest", jacketColor: "#1e293b", bottomStyle: "joggers", bottomColor: "#262b36", shoesStyle: "running", shoesColor: "#262b36", watchSide: "left", watchColor: "#16181f", headwear: "none" }
    },
    {
      id: "fk_runner",
      label: "Outdoor Runner",
      group: "sport",
      desc: "Petrol Trainingsjacke, Sport-Shorts, Sportbrille",
      patch: { topStyle: "athletic_tee", topColor: "#f1f5f9", jacketStyle: "track_jacket", jacketColor: "#0f766e", bottomStyle: "shorts", bottomColor: "#14161c", shoesStyle: "running", shoesColor: "#f1f5f9", glassesStyle: "sport", glassesColor: "#eab308", glassesTinted: true, headwear: "visor", headwearColor: "#16181f" }
    },
    {
      id: "fk_yoga_flow",
      label: "Studio Flow",
      group: "sport",
      desc: "Salbei Sport-Crop, dunkle Leggings, Stirnband",
      patch: { topStyle: "crop_top", topColor: "#6b8e78", jacketStyle: "none", bottomStyle: "leggings", bottomColor: "#14161c", shoesStyle: "running", shoesColor: "#f1f5f9", headwear: "headband", headwearColor: "#f1f5f9", watchSide: "right", watchColor: "#cbd5e1" }
    },
    {
      id: "fk_power_lift",
      label: "Power Lift",
      group: "sport",
      desc: "Dunkles Tanktop, Sport-Shorts, High-Tops, Rucksack",
      patch: { topStyle: "tank_top", topColor: "#14161c", jacketStyle: "none", bottomStyle: "shorts", bottomColor: "#262b36", shoesStyle: "high_tops", shoesColor: "#cc1818", hasBackpack: true, backpackColor: "#16181f", watchSide: "both", watchColor: "#16181f" }
    },
    {
      id: "street_bomber",
      label: "Street Bomber",
      group: "street",
      desc: "Oliv Bomberjacke, Hoodie, Cargo-Hose, High-Tops",
      patch: { topStyle: "hoodie", topColor: "#262b36", jacketStyle: "bomber", jacketColor: "#4a5d3b", bottomStyle: "cargo", bottomColor: "#14161c", shoesStyle: "high_tops", shoesColor: "#f1f5f9", headwear: "beanie", headwearColor: "#16181f", jewelry: "chain_silver" }
    },
    {
      id: "denim_casual",
      label: "Denim Casual",
      group: "casual",
      desc: "Jeansjacke ueber weissem Shirt, Anthrazit-Hose, Sneaker",
      patch: { topStyle: "tshirt", topColor: "#f1f5f9", jacketStyle: "denim_jacket", jacketColor: "#294166", bottomStyle: "jeans", bottomColor: "#14161c", shoesStyle: "sneakers", shoesColor: "#f1f5f9", glassesStyle: "round", glassesColor: "#d97706", glassesTinted: false }
    },
    {
      id: "smart_evening",
      label: "Smart Night",
      group: "casual",
      desc: "Schwarze Bikerjacke, Pullover, Jeans, Boots",
      patch: { topStyle: "sweater", topColor: "#64748b", jacketStyle: "leather_jacket", jacketColor: "#14161c", bottomStyle: "jeans", bottomColor: "#1e3a5f", shoesStyle: "boots", shoesColor: "#14161c", jewelry: "chain_gold", watchSide: "left", watchColor: "#d97706" }
    },
    {
      id: "sport_dress_chic",
      label: "Active Dress",
      group: "sport",
      desc: "Sport-Kleid in Navy, weisse Sneaker, Ohrstecker",
      patch: { topStyle: "tshirt", topColor: "#1e3a5f", jacketStyle: "none", bottomStyle: "sport_dress", bottomColor: "#1e3a5f", shoesStyle: "sneakers", shoesColor: "#f1f5f9", jewelry: "earrings_stud", watchSide: "left", watchColor: "#cbd5e1", headwear: "none" }
    }
  ];

  // ---------------------------------------------------------------------------
  // 2. FARB- & SHADING-HELFER (3-Punkt-Licht, weiche Schatten, Rim-Light)
  // ---------------------------------------------------------------------------
  function hexToRgb(hex) {
    const clean = String(hex || "#334155").replace("#", "").trim();
    const full = clean.length === 3 ? clean.split("").map(c => c + c).join("") : clean.padEnd(6, "0").slice(0, 6);
    const n = parseInt(full, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgbToHex(r, g, b) {
    const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
    return "#" + c(r) + c(g) + c(b);
  }

  function shadeHex(hex, factor) {
    const { r, g, b } = hexToRgb(hex);
    if (factor >= 0) {
      return rgbToHex(r + (255 - r) * factor, g + (255 - g) * factor, b + (255 - b) * factor);
    }
    const f = 1 + factor;
    return rgbToHex(r * f, g * f, b * f);
  }

  function rgba(hex, a) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  function defaultConfig() {
    return {
      version: 3,
      engineVersion: ENGINE_VERSION,
      license: "FitnessKind Eigenentwicklung (lizenzfrei)",
      archetype: "m1",
      gender: "m",
      bodyShape: "athletic",
      heightScale: 1.0,
      skinTone: "#e7b58e",
      hairStyle: "short_sport",
      hairColor: "#332118",
      hairHighlightColor: "",
      eyeStyle: "natural",
      eyeColor: "#4d2f1a",
      eyebrowStyle: "natural",
      noseStyle: "straight",
      mouthStyle: "smile",
      beardStyle: "none",
      beardColor: "#332118",
      hasFreckles: false,
      hasWrinkles: false,
      topStyle: "tshirt",
      topColor: "#f1f5f9",
      jacketStyle: "zip_jacket",
      jacketColor: "#cbb799",
      bottomStyle: "jeans",
      bottomColor: "#294166",
      shoesStyle: "sneakers",
      shoesColor: "#f1f5f9",
      glassesStyle: "none",
      glassesColor: "#16181f",
      glassesTinted: false,
      headwear: "none",
      headwearColor: "#b89f7d",
      watchSide: "left",
      watchColor: "#16181f",
      hasBackpack: false,
      backpackColor: "#262b36",
      jewelry: "none",
      pose: "stand",
      cameraView: "full",
      bgStyle: "aurora",
      outputFormat: "png",
      savedOutfits: [],
      promptUsed: "",
      updatedAt: 0
    };
  }

  function normalizeConfig(raw) {
    const d = defaultConfig();
    if (!raw || typeof raw !== "object") return d;
    const flat = Object.assign({}, raw);
    if (raw.face && typeof raw.face === "object") Object.assign(flat, raw.face);
    if (raw.layer && typeof raw.layer === "object") Object.assign(flat, raw.layer);
    if (raw.acc && typeof raw.acc === "object") Object.assign(flat, raw.acc);
    delete flat.face;
    delete flat.layer;
    delete flat.acc;
    const out = Object.assign({}, d, flat);
    // Abwaertskompatibilitaet fuer v2-Eintraege: flach-rotes Standard-Shirt auf neuen 3D-Look anheben,
    // wenn Nutzer noch kein v3-Profil gespeichert hatte (Version < 3 und default rot ohne Jacke).
    const rawVer = Number(flat.version || 0);
    if (rawVer < 3 && flat.topColor === "#cc1818" && !flat.jacketStyle) {
      out.topColor = "#f1f5f9";
      out.jacketStyle = "zip_jacket";
      out.jacketColor = "#cbb799";
    }
    if (out.bgStyle === "dark_studio") out.bgStyle = "studio";
    if (out.bgStyle === "gym_red") out.bgStyle = "gradient_crimson";
    if (out.bgStyle === "light_clean") out.bgStyle = "gradient_slate";
    if (out.bgStyle === "blue_energy") out.bgStyle = "aurora";
    if (out.shoesStyle === "trainer") out.shoesStyle = "sneakers";
    if (out.glassesStyle === "square") out.glassesStyle = "wayfarer";
    if (out.topStyle === "tank") out.topStyle = "tank_top";
    if (out.topStyle === "zip_jacket") {
      out.topStyle = "tshirt";
      out.jacketStyle = "zip_jacket";
      if (!flat.jacketColor) out.jacketColor = flat.topColor || "#cbb799";
    }
    out.heightScale = Math.max(0.92, Math.min(1.08, Number(out.heightScale) || 1.0));
    out.beardColor = out.beardColor || out.hairColor || "#332118";
    out.savedOutfits = Array.isArray(flat.savedOutfits) ? flat.savedOutfits.slice(0, 20) : [];
    out.engineVersion = ENGINE_VERSION;
    out.license = "FitnessKind Eigenentwicklung (lizenzfrei)";
    return out;
  }

  // Kompaktes Cloud-Schema mit exakt 26 Top-Level-Keys (Firestore Rules <= 35 Keys, 100 % verlustfrei Android/Web/Windows)
  function toCloudProfile(raw) {
    const c = normalizeConfig(raw);
    return {
      version: Math.max(3, Number(c.version) || 3),
      engineVersion: ENGINE_VERSION,
      license: "FitnessKind Eigenentwicklung (lizenzfrei)",
      archetype: c.archetype,
      gender: c.gender,
      bodyShape: c.bodyShape,
      heightScale: c.heightScale,
      skinTone: c.skinTone,
      hairStyle: c.hairStyle,
      hairColor: c.hairColor,
      eyeColor: c.eyeColor,
      topStyle: c.topStyle,
      topColor: c.topColor,
      bottomStyle: c.bottomStyle,
      bottomColor: c.bottomColor,
      shoesStyle: c.shoesStyle,
      shoesColor: c.shoesColor,
      bgStyle: c.bgStyle,
      pose: c.pose,
      cameraView: c.cameraView,
      outputFormat: c.outputFormat,
      savedOutfits: Array.isArray(c.savedOutfits) ? c.savedOutfits.slice(0, 20) : [],
      updatedAt: Number(c.updatedAt) || Date.now(),
      face: {
        hairHighlightColor: c.hairHighlightColor || "",
        eyeStyle: c.eyeStyle,
        eyebrowStyle: c.eyebrowStyle,
        noseStyle: c.noseStyle,
        mouthStyle: c.mouthStyle,
        beardStyle: c.beardStyle,
        beardColor: c.beardColor,
        hasFreckles: Boolean(c.hasFreckles),
        hasWrinkles: Boolean(c.hasWrinkles)
      },
      layer: {
        jacketStyle: c.jacketStyle,
        jacketColor: c.jacketColor
      },
      acc: {
        glassesStyle: c.glassesStyle,
        glassesColor: c.glassesColor,
        glassesTinted: Boolean(c.glassesTinted),
        headwear: c.headwear,
        headwearColor: c.headwearColor,
        watchSide: c.watchSide,
        watchColor: c.watchColor,
        hasBackpack: Boolean(c.hasBackpack),
        backpackColor: c.backpackColor,
        jewelry: c.jewelry
      }
    };
  }

  function cloneConfig(cfg) {
    return JSON.parse(JSON.stringify(normalizeConfig(cfg)));
  }

  // ---------------------------------------------------------------------------
  // 3. SZENERIEN / HINTERGRUENDE (3D-Tiefenwirkung, weiche Lichter, Bokeh)
  // ---------------------------------------------------------------------------
  function drawSceneBackground(ctx, bgStyle, S) {
    if (bgStyle === "transparent") return;

    if (bgStyle === "aurora") {
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, "#06101c");
      g.addColorStop(0.55, "#0d2938");
      g.addColorStop(1, "#091520");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
      // Nordlicht-Schleier
      const a1 = ctx.createRadialGradient(S * 0.28, S * 0.24, 10, S * 0.34, S * 0.32, S * 0.56);
      a1.addColorStop(0, "rgba(45, 224, 165, 0.55)");
      a1.addColorStop(0.45, "rgba(24, 165, 148, 0.22)");
      a1.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = a1;
      ctx.fillRect(0, 0, S, S);
      const a2 = ctx.createRadialGradient(S * 0.74, S * 0.28, 8, S * 0.68, S * 0.30, S * 0.48);
      a2.addColorStop(0, "rgba(104, 240, 198, 0.42)");
      a2.addColorStop(0.5, "rgba(56, 189, 248, 0.16)");
      a2.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = a2;
      ctx.fillRect(0, 0, S, S);
      // Weicher Horizontboden
      const floor = ctx.createLinearGradient(0, S * 0.78, 0, S);
      floor.addColorStop(0, "rgba(10, 26, 36, 0.0)");
      floor.addColorStop(0.35, "rgba(8, 22, 32, 0.78)");
      floor.addColorStop(1, "#050d15");
      ctx.fillStyle = floor;
      ctx.fillRect(0, S * 0.75, S, S * 0.25);
      return;
    }

    if (bgStyle === "studio") {
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, "#151924");
      g.addColorStop(0.65, "#1f2533");
      g.addColorStop(1, "#0f121a");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
      // Studio-Deckenlicht
      const spot = ctx.createRadialGradient(S * 0.5, S * 0.16, 10, S * 0.5, S * 0.34, S * 0.62);
      spot.addColorStop(0, "rgba(255, 255, 255, 0.22)");
      spot.addColorStop(0.5, "rgba(148, 163, 184, 0.08)");
      spot.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, S, S);
      // Dezente FitnessKind-Akzent-Lichtlinie im Hintergrund
      const rim = ctx.createLinearGradient(0, S * 0.76, S, S * 0.76);
      rim.addColorStop(0, "rgba(204, 24, 24, 0)");
      rim.addColorStop(0.5, "rgba(204, 24, 24, 0.52)");
      rim.addColorStop(1, "rgba(204, 24, 24, 0)");
      ctx.fillStyle = rim;
      ctx.fillRect(0, S * 0.75, S, 4);
      // Studio-Boden mit weicher Spiegelung
      const floor = ctx.createLinearGradient(0, S * 0.76, 0, S);
      floor.addColorStop(0, "#1b202d");
      floor.addColorStop(1, "#0b0e14");
      ctx.fillStyle = floor;
      ctx.fillRect(0, S * 0.76, S, S * 0.24);
      return;
    }

    if (bgStyle === "park") {
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, "#60a5fa");
      g.addColorStop(0.55, "#bae6fd");
      g.addColorStop(0.76, "#dcfce7");
      g.addColorStop(1, "#15803d");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
      // Sonne & Bokeh
      const sun = ctx.createRadialGradient(S * 0.8, S * 0.18, 6, S * 0.8, S * 0.18, S * 0.35);
      sun.addColorStop(0, "rgba(254, 249, 195, 0.92)");
      sun.addColorStop(0.4, "rgba(253, 224, 71, 0.25)");
      sun.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, S, S);
      // Weiche Baum-Silhouetten im Hintergrund
      ctx.fillStyle = "rgba(22, 101, 52, 0.32)";
      [0.12, 0.32, 0.76, 0.92].forEach((rx, idx) => {
        ctx.beginPath();
        ctx.arc(S * rx, S * (0.64 - (idx % 2) * 0.05), S * 0.16, 0, Math.PI * 2);
        ctx.fill();
      });
      const grass = ctx.createLinearGradient(0, S * 0.74, 0, S);
      grass.addColorStop(0, "#22c55e");
      grass.addColorStop(1, "#14532d");
      ctx.fillStyle = grass;
      ctx.fillRect(0, S * 0.75, S, S * 0.25);
      return;
    }

    if (bgStyle === "beach") {
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, "#1d4ed8");
      g.addColorStop(0.38, "#f97316");
      g.addColorStop(0.62, "#fde68a");
      g.addColorStop(1, "#d9a566");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
      const sun = ctx.createRadialGradient(S * 0.5, S * 0.58, 8, S * 0.5, S * 0.58, S * 0.32);
      sun.addColorStop(0, "rgba(255, 251, 235, 0.95)");
      sun.addColorStop(0.45, "rgba(251, 146, 60, 0.35)");
      sun.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = "rgba(14, 116, 144, 0.72)";
      ctx.fillRect(0, S * 0.64, S, S * 0.14);
      const sand = ctx.createLinearGradient(0, S * 0.76, 0, S);
      sand.addColorStop(0, "#eab87b");
      sand.addColorStop(1, "#a67540");
      ctx.fillStyle = sand;
      ctx.fillRect(0, S * 0.76, S, S * 0.24);
      return;
    }

    if (bgStyle === "city") {
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, "#0f172a");
      g.addColorStop(0.52, "#312e81");
      g.addColorStop(0.78, "#7c2d12");
      g.addColorStop(1, "#111827");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
      // Skyline-Silhouette
      ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
      const bld = [
        [0.02, 0.44, 0.12], [0.15, 0.35, 0.10], [0.27, 0.48, 0.11],
        [0.64, 0.38, 0.12], [0.78, 0.30, 0.11], [0.90, 0.46, 0.10]
      ];
      bld.forEach(([x, y, w]) => ctx.fillRect(S * x, S * y, S * w, S * (0.78 - y)));
      ctx.fillStyle = "rgba(253, 224, 71, 0.35)";
      for (let i = 0; i < 18; i++) {
        ctx.fillRect(S * (0.04 + (i * 0.053) % 0.92), S * (0.48 + (i * 0.07) % 0.24), 4, 6);
      }
      const road = ctx.createLinearGradient(0, S * 0.76, 0, S);
      road.addColorStop(0, "#1e293b");
      road.addColorStop(1, "#090d16");
      ctx.fillStyle = road;
      ctx.fillRect(0, S * 0.76, S, S * 0.24);
      return;
    }

    if (bgStyle === "gradient_crimson") {
      const g = ctx.createLinearGradient(0, 0, S, S);
      g.addColorStop(0, "#14141c");
      g.addColorStop(0.55, "#231218");
      g.addColorStop(1, "#0d0e14");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
      const glow = ctx.createRadialGradient(S * 0.5, S * 0.38, 12, S * 0.5, S * 0.42, S * 0.58);
      glow.addColorStop(0, "rgba(229, 9, 20, 0.30)");
      glow.addColorStop(0.6, "rgba(229, 9, 20, 0.07)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, S, S);
      return;
    }

    // Default: gradient_slate (edler neutraler Verlauf)
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, "#242c3c");
    g.addColorStop(0.6, "#1a202d");
    g.addColorStop(1, "#10141d");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    const gl = ctx.createRadialGradient(S * 0.5, S * 0.35, 10, S * 0.5, S * 0.35, S * 0.55);
    gl.addColorStop(0, "rgba(255,255,255,0.14)");
    gl.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gl;
    ctx.fillRect(0, 0, S, S);
  }

  // ---------------------------------------------------------------------------
  // 4. VOLUMETRISCHER 3D-LOOK AVATAR-RENDERER (512x512 koordiniert)
  // ---------------------------------------------------------------------------
  function makeCylinderGrad(ctx, x1, x2, baseHex, lightBoost, shadowDepth) {
    const g = ctx.createLinearGradient(x1, 0, x2, 0);
    g.addColorStop(0, shadeHex(baseHex, -(shadowDepth || 0.24)));
    g.addColorStop(0.32, shadeHex(baseHex, lightBoost || 0.22));
    g.addColorStop(0.62, baseHex);
    g.addColorStop(0.88, shadeHex(baseHex, -((shadowDepth || 0.24) * 1.15)));
    g.addColorStop(1, shadeHex(baseHex, 0.14)); // Cool Studio Rim-Light rechts!
    return g;
  }

  function drawRoundedCapsule(ctx, x1, y1, x2, y2, radius, fillStyle, strokeStyle) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.roundRect(-radius, -radius, len + radius * 2, radius * 2, radius);
    ctx.fillStyle = fillStyle;
    ctx.fill();
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBitMe(canvas, rawConfig, options) {
    const cfg = normalizeConfig(rawConfig);
    const opts = options || {};
    const frameIndex = Number(opts.frameIndex || 0);
    const view = opts.cameraView || cfg.cameraView || "full";
    const S = canvas.width || CANVAS_SIZE;
    const H = canvas.height || S;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, S, H);

    // 1. Hintergrund / Szenerie
    drawSceneBackground(ctx, opts.overrideBg || cfg.bgStyle, Math.max(S, H));

    // 2. Einheitliche Kamera-Transformation (Zoom: full / upper / face / selfie)
    // Wichtig: Fuer Cloud-Speicherung (opts.forceUniformMap) immer 100 % einheitlicher Massstab!
    const bob = frameIndex ? Math.sin((frameIndex / 6) * Math.PI * 2) * 3.0 : 0;
    const isFemale = cfg.gender === "f";
    const shape = cfg.bodyShape || "athletic";
    const shoulderMult = shape === "broad" ? 1.13 : (shape === "slim" ? 0.90 : (shape === "curvy" ? 0.95 : 1.0));
    const waistMult = shape === "broad" ? 1.10 : (shape === "slim" ? 0.88 : (shape === "curvy" ? 0.86 : 0.96));
    const hipMult = shape === "curvy" ? 1.16 : (shape === "broad" ? 1.08 : (shape === "slim" ? 0.90 : (isFemale ? 1.05 : 0.96)));
    const hScale = opts.forceUniformMap ? 1.0 : cfg.heightScale;

    ctx.save();
    // Base coordinate space is 512x512 centered at x=256
    const scaleBase = Math.min(S, H) / 512;
    ctx.translate((S - 512 * scaleBase) / 2, (H - 512 * scaleBase) / 2);
    ctx.scale(scaleBase, scaleBase);

    if (view === "face") {
      ctx.translate(256, 256);
      ctx.scale(2.15, 2.15);
      ctx.translate(-256, -148);
    } else if (view === "selfie") {
      ctx.translate(256, 256);
      ctx.scale(1.68, 1.68);
      ctx.translate(-256, -182);
    } else if (view === "upper") {
      ctx.translate(256, 256);
      ctx.scale(1.42, 1.42);
      ctx.translate(-256, -206);
    } else if (view === "lower") {
      ctx.translate(256, 256);
      ctx.scale(1.48, 1.48);
      ctx.translate(-256, -372);
    } else if (view === "shoes") {
      ctx.translate(256, 256);
      ctx.scale(1.95, 1.95);
      ctx.translate(-256, -424);
    } else {
      // Full body (einheitlicher Massstab mit 10% Safe-Zone oben & unten)
      ctx.translate(256, 470);
      ctx.scale(0.95, 0.95 * hScale);
      ctx.translate(-256, -470);
    }
    ctx.translate(0, bob);

    const cx = 256;
    const skin = cfg.skinTone;
    const skinDark = shadeHex(skin, -0.22);
    const skinDeep = shadeHex(skin, -0.35);
    const skinLight = shadeHex(skin, 0.18);
    const hairHex = cfg.hairColor;
    const topHex = cfg.topColor;
    const jacketHex = cfg.jacketColor;
    const bottomHex = cfg.bottomColor;
    const shoeHex = cfg.shoesColor;
    const isDress = cfg.bottomStyle === "sport_dress" || cfg.bottomStyle === "casual_dress";
    const isSkirt = cfg.bottomStyle === "pleated_skirt";
    const pose = cfg.pose || "stand";

    // Boden-Kontaktschatten (3D-Verankerung)
    if (view === "full" || view === "lower" || view === "shoes") {
      const sh = ctx.createRadialGradient(cx, 464, 10, cx, 464, 72);
      sh.addColorStop(0, "rgba(0,0,0,0.46)");
      sh.addColorStop(0.55, "rgba(0,0,0,0.18)");
      sh.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx, 464, 76, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // -------------------------------------------------------------------------
    // 4a. RUCKSACK (Hintergrund-Koerper vor Torso)
    // -------------------------------------------------------------------------
    if (cfg.hasBackpack) {
      const bp = cfg.backpackColor;
      const bpGrad = makeCylinderGrad(ctx, cx - 72, cx + 72, bp, 0.16, 0.28);
      ctx.fillStyle = bpGrad;
      ctx.beginPath();
      ctx.roundRect(cx - 64, 212, 128, 126, 26);
      ctx.fill();
      ctx.strokeStyle = rgba("#000000", 0.35);
      ctx.lineWidth = 2;
      ctx.stroke();
      // Seitentasche
      ctx.fillStyle = shadeHex(bp, -0.18);
      ctx.beginPath();
      ctx.roundRect(cx - 72, 264, 14, 48, 7);
      ctx.roundRect(cx + 58, 264, 14, 48, 7);
      ctx.fill();
    }

    // -------------------------------------------------------------------------
    // 4b. LANGES HAAR (Rueckseiten-Volumen hinter Hals & Schultern)
    // -------------------------------------------------------------------------
    drawHairBack(ctx, cx, cfg.hairStyle, hairHex, cfg.hairHighlightColor);

    // -------------------------------------------------------------------------
    // 4c. BEINE, HOSE / ROCK / KLEID & SCHUHE (3D-Zylinder-Shading)
    // -------------------------------------------------------------------------
    const hipHalf = 37 * hipMult;
    const legTopY = 326;
    const legMidY = 392;
    const ankleY = 446;
    const legSpread = pose === "training" || pose === "cheer" ? 8 : 3;
    const lx = cx - 22 - legSpread * 0.4;
    const rx = cx + 22 + legSpread * 0.4;

    if (isDress || isSkirt || cfg.bottomStyle === "shorts") {
      // Beine (Haut mit 3D-Shading)
      const leftLegG = makeCylinderGrad(ctx, lx - 15, lx + 15, skin, 0.18, 0.22);
      const rightLegG = makeCylinderGrad(ctx, rx - 15, rx + 15, skin, 0.18, 0.22);
      drawRoundedCapsule(ctx, lx, legTopY + 12, lx - 2, ankleY, 13.5, leftLegG);
      drawRoundedCapsule(ctx, rx, legTopY + 12, rx + 2, ankleY, 13.5, rightLegG);
      // Knie-Weichzeichnung
      ctx.fillStyle = rgba(skinDark, 0.22);
      ctx.beginPath();
      ctx.ellipse(lx - 1, legMidY, 7, 3.5, 0, 0, Math.PI * 2);
      ctx.ellipse(rx + 1, legMidY, 7, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (cfg.bottomStyle === "shorts") {
      const shG = makeCylinderGrad(ctx, cx - hipHalf, cx + hipHalf, bottomHex, 0.16, 0.28);
      ctx.fillStyle = shG;
      ctx.beginPath();
      ctx.moveTo(cx - hipHalf, legTopY - 8);
      ctx.lineTo(cx + hipHalf, legTopY - 8);
      ctx.lineTo(cx + hipHalf + 5, 386);
      ctx.lineTo(cx + 6, 386);
      ctx.lineTo(cx, 356);
      ctx.lineTo(cx - 6, 386);
      ctx.lineTo(cx - hipHalf - 5, 386);
      ctx.closePath();
      ctx.fill();
      // FitnessKind Seitenstreifen-Akzent
      ctx.fillStyle = rgba("#e50914", 0.72);
      ctx.fillRect(cx - hipHalf - 1, legTopY, 3, 52);
      ctx.fillRect(cx + hipHalf - 2, legTopY, 3, 52);
    } else if (isSkirt || isDress) {
      const skG = makeCylinderGrad(ctx, cx - hipHalf - 16, cx + hipHalf + 16, bottomHex, 0.20, 0.26);
      ctx.fillStyle = skG;
      ctx.beginPath();
      ctx.moveTo(cx - hipHalf * 0.92, legTopY - 12);
      ctx.lineTo(cx + hipHalf * 0.92, legTopY - 12);
      ctx.quadraticCurveTo(cx + hipHalf + 18, 366, cx + hipHalf + 14, 398);
      ctx.quadraticCurveTo(cx, 406, cx - hipHalf - 14, 398);
      ctx.quadraticCurveTo(cx - hipHalf - 18, 366, cx - hipHalf * 0.92, legTopY - 12);
      ctx.closePath();
      ctx.fill();
      // Falten-Schatten fuer 3D-Tiefe
      ctx.strokeStyle = rgba("#000000", 0.20);
      ctx.lineWidth = 2;
      [-26, -10, 10, 26].forEach(ox => {
        ctx.beginPath();
        ctx.moveTo(cx + ox * 0.7, legTopY - 4);
        ctx.lineTo(cx + ox * 1.15, 398);
        ctx.stroke();
      });
    } else {
      // Lange Hose (Jeans, Jogger, Cargo, Leggings) mit 3D-Volumen, Knie-Falte & Innen-Schatten
      const legRadius = cfg.bottomStyle === "leggings" ? 14 : (cfg.bottomStyle === "cargo" ? 18 : 16.5);
      const lGrad = makeCylinderGrad(ctx, lx - legRadius, lx + legRadius, bottomHex, 0.16, 0.28);
      const rGrad = makeCylinderGrad(ctx, rx - legRadius, rx + legRadius, bottomHex, 0.16, 0.28);
      // Becken-Verbindung
      ctx.fillStyle = makeCylinderGrad(ctx, cx - hipHalf, cx + hipHalf, bottomHex, 0.16, 0.26);
      ctx.beginPath();
      ctx.roundRect(cx - hipHalf, legTopY - 12, hipHalf * 2, 46, 16);
      ctx.fill();
      drawRoundedCapsule(ctx, lx, legTopY + 10, lx - 2, ankleY, legRadius, lGrad);
      drawRoundedCapsule(ctx, rx, legTopY + 10, rx + 2, ankleY, legRadius, rGrad);
      // Hosenbund & Details
      ctx.fillStyle = shadeHex(bottomHex, -0.22);
      ctx.fillRect(cx - hipHalf + 2, legTopY - 10, hipHalf * 2 - 4, 8);
      if (cfg.bottomStyle === "jeans") {
        // Jeans-Naht & Reissverschluss-Schatten
        ctx.strokeStyle = rgba("#f5d08a", 0.45);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx, legTopY - 2);
        ctx.lineTo(cx, legTopY + 22);
        ctx.stroke();
        // Knie-Aufhellung (Denim Wash)
        ctx.fillStyle = rgba("#ffffff", 0.08);
        ctx.beginPath();
        ctx.ellipse(lx, legMidY, 10, 16, 0, 0, Math.PI * 2);
        ctx.ellipse(rx, legMidY, 10, 16, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (cfg.bottomStyle === "cargo") {
        ctx.fillStyle = shadeHex(bottomHex, -0.14);
        ctx.beginPath();
        ctx.roundRect(lx - legRadius - 2, 366, 10, 26, 4);
        ctx.roundRect(rx + legRadius - 8, 366, 10, 26, 4);
        ctx.fill();
      } else if (cfg.bottomStyle === "joggers") {
        // Buendchen am Knoechel
        ctx.fillStyle = shadeHex(bottomHex, -0.25);
        ctx.beginPath();
        ctx.roundRect(lx - 15, ankleY - 8, 26, 11, 5);
        ctx.roundRect(rx - 11, ankleY - 8, 26, 11, 5);
        ctx.fill();
      }
      // Knie-Falten-Akzent
      ctx.strokeStyle = rgba("#000000", 0.18);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(lx - 9, legMidY);
      ctx.quadraticCurveTo(lx, legMidY + 3, lx + 8, legMidY - 1);
      ctx.moveTo(rx - 8, legMidY - 1);
      ctx.quadraticCurveTo(rx, legMidY + 3, rx + 9, legMidY);
      ctx.stroke();
    }

    // 3D-Schuhe
    drawShoe3D(ctx, lx - 4, ankleY + 8, -1, cfg.shoesStyle, shoeHex);
    drawShoe3D(ctx, rx + 4, ankleY + 8, 1, cfg.shoesStyle, shoeHex);

    // -------------------------------------------------------------------------
    // 4d. ARME, HAENDE & POSEN (mit 3D-Volumen, Uhr & Trainings-Hantel)
    // -------------------------------------------------------------------------
    const shHalf = (isFemale ? 44 : 52) * shoulderMult;
    const torsoTopY = 212;
    const torsoBotY = 330;
    const armCol = (cfg.jacketStyle !== "none" && cfg.jacketStyle !== "coach_vest")
      ? jacketHex
      : (cfg.topStyle === "tank_top" || cfg.topStyle === "tshirt" || cfg.topStyle === "athletic_tee" || cfg.topStyle === "polo" || cfg.topStyle === "crop_top"
        ? skin
        : topHex);
    const sleeveShort = cfg.jacketStyle === "none" && (cfg.topStyle === "tshirt" || cfg.topStyle === "athletic_tee" || cfg.topStyle === "polo" || cfg.topStyle === "crop_top");

    // Linker & Rechter Arm je nach Pose
    const armPose = computeArmPose(cx, shHalf, torsoTopY, pose, frameIndex);
    drawArm3D(ctx, armPose.left, armCol, skin, topHex, sleeveShort, cfg.watchSide === "left" || cfg.watchSide === "both", cfg.watchColor, pose, "left");
    drawArm3D(ctx, armPose.right, armCol, skin, topHex, sleeveShort, cfg.watchSide === "right" || cfg.watchSide === "both", cfg.watchColor, pose, "right");

    // -------------------------------------------------------------------------
    // 4e. TORSO: OBERTEIL + JACKE (Layering, Reissverschluss, Kragen, Schatten)
    // -------------------------------------------------------------------------
    const waistHalf = (isFemale ? 34 : 42) * waistMult;
    const topFillColor = isDress ? bottomHex : topHex;
    const torsoG = makeCylinderGrad(ctx, cx - shHalf, cx + shHalf, topFillColor, 0.20, 0.24);
    ctx.fillStyle = torsoG;
    ctx.beginPath();
    ctx.moveTo(cx - shHalf, torsoTopY + 14);
    ctx.quadraticCurveTo(cx - shHalf + 4, torsoTopY - 2, cx - 22, torsoTopY - 4);
    ctx.lineTo(cx + 22, torsoTopY - 4);
    ctx.quadraticCurveTo(cx + shHalf - 4, torsoTopY - 2, cx + shHalf, torsoTopY + 14);
    ctx.quadraticCurveTo(cx + waistHalf + 4, (torsoTopY + torsoBotY) * 0.55, cx + hipHalf, torsoBotY + (cfg.topStyle === "crop_top" ? -20 : 2));
    ctx.quadraticCurveTo(cx, torsoBotY + (cfg.topStyle === "crop_top" ? -16 : 10), cx - hipHalf, torsoBotY + (cfg.topStyle === "crop_top" ? -20 : 2));
    ctx.quadraticCurveTo(cx - waistHalf - 4, (torsoTopY + torsoBotY) * 0.55, cx - shHalf, torsoTopY + 14);
    ctx.closePath();
    ctx.fill();

    // Crop-Top Bauch-Haut
    if (cfg.topStyle === "crop_top" && !isDress && cfg.jacketStyle === "none") {
      ctx.fillStyle = makeCylinderGrad(ctx, cx - waistHalf, cx + waistHalf, skin, 0.16, 0.20);
      ctx.beginPath();
      ctx.roundRect(cx - waistHalf * 0.92, torsoBotY - 22, waistHalf * 1.84, 24, 6);
      ctx.fill();
    }

    // Oberteil-Details (Kragen, Hoodie-Kordeln, Brustnaht, subtiler FK-Akzent)
    if (cfg.topStyle === "hoodie") {
      ctx.fillStyle = shadeHex(topFillColor, -0.18);
      ctx.beginPath();
      ctx.ellipse(cx, torsoTopY + 8, 30, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba("#ffffff", 0.72);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - 10, torsoTopY + 16);
      ctx.lineTo(cx - 12, torsoTopY + 54);
      ctx.moveTo(cx + 10, torsoTopY + 16);
      ctx.lineTo(cx + 12, torsoTopY + 54);
      ctx.stroke();
      // Kaenguru-Tasche
      ctx.fillStyle = rgba("#000000", 0.14);
      ctx.beginPath();
      ctx.roundRect(cx - 28, torsoBotY - 40, 56, 28, 10);
      ctx.fill();
    } else if (cfg.topStyle === "athletic_tee") {
      // Dezentes FitnessKind-Akzent-V-Band (nur Akzent, nicht ganze Flaeche)
      ctx.strokeStyle = "#e50914";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 28, torsoTopY + 34);
      ctx.lineTo(cx, torsoTopY + 46);
      ctx.lineTo(cx + 28, torsoTopY + 34);
      ctx.stroke();
    } else if (cfg.topStyle === "polo") {
      ctx.fillStyle = shadeHex(topFillColor, -0.16);
      ctx.beginPath();
      ctx.moveTo(cx - 20, torsoTopY - 2);
      ctx.lineTo(cx - 4, torsoTopY + 22);
      ctx.lineTo(cx - 24, torsoTopY + 16);
      ctx.closePath();
      ctx.moveTo(cx + 20, torsoTopY - 2);
      ctx.lineTo(cx + 4, torsoTopY + 22);
      ctx.lineTo(cx + 24, torsoTopY + 16);
      ctx.closePath();
      ctx.fill();
    }

    // Jacken-Layer ueber dem Oberteil (Zip-Jacke, Bomber, Trainingsjacke, Jeansjacke, Coach-Weste, Bikerjacke)
    if (cfg.jacketStyle !== "none") {
      drawJacketLayer(ctx, cx, shHalf, waistHalf, hipHalf, torsoTopY, torsoBotY, cfg.jacketStyle, jacketHex);
    }

    // Rucksack-Trageriemen ueber den Schultern
    if (cfg.hasBackpack) {
      ctx.strokeStyle = shadeHex(cfg.backpackColor, -0.15);
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - shHalf + 14, torsoTopY + 4);
      ctx.quadraticCurveTo(cx - waistHalf + 6, torsoTopY + 62, cx - waistHalf + 2, torsoBotY - 12);
      ctx.moveTo(cx + shHalf - 14, torsoTopY + 4);
      ctx.quadraticCurveTo(cx + waistHalf - 6, torsoTopY + 62, cx + waistHalf - 2, torsoBotY - 12);
      ctx.stroke();
      ctx.strokeStyle = rgba("#ffffff", 0.16);
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Schmuck: Kette auf Brust
    if (cfg.jewelry === "chain_silver" || cfg.jewelry === "chain_gold" || cfg.jewelry === "necklace_and_studs") {
      const chHex = cfg.jewelry === "chain_gold" ? "#f59e0b" : "#e2e8f0";
      ctx.strokeStyle = chHex;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(cx, torsoTopY + 4, 24, 0.25 * Math.PI, 0.75 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = shadeHex(chHex, 0.25);
      ctx.beginPath();
      ctx.arc(cx, torsoTopY + 28, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // -------------------------------------------------------------------------
    // 4f. HALS & KOPF (Volumetrisches 3D-Gesicht mit Subsurface-Licht & Schatten)
    // -------------------------------------------------------------------------
    // Hals mit Kinn-Schatten
    const neckG = makeCylinderGrad(ctx, cx - 18, cx + 18, skin, 0.12, 0.24);
    ctx.fillStyle = neckG;
    ctx.beginPath();
    ctx.roundRect(cx - 17, 178, 34, 42, 12);
    ctx.fill();
    // Weicher Kinn-Schatten auf dem Hals
    const chinAO = ctx.createRadialGradient(cx, 190, 4, cx, 192, 24);
    chinAO.addColorStop(0, rgba(skinDeep, 0.65));
    chinAO.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = chinAO;
    ctx.fillRect(cx - 22, 178, 44, 30);

    // Ohren (links & rechts mit innerer Tiefe)
    [-1, 1].forEach(dir => {
      const ex = cx + dir * 57;
      const ey = 136;
      ctx.fillStyle = makeCylinderGrad(ctx, ex - 10, ex + 10, skin, 0.10, 0.25);
      ctx.beginPath();
      ctx.ellipse(ex, ey, 10, 15, dir * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(skinDark, 0.55);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ex - dir * 1, ey, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      // Ohrringe / Stecker
      if (cfg.jewelry === "earrings_stud" || cfg.jewelry === "necklace_and_studs") {
        ctx.fillStyle = "#f8fafc";
        ctx.beginPath();
        ctx.arc(ex + dir * 1, ey + 11, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (cfg.jewelry === "earrings_hoop") {
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(ex + dir * 1, ey + 15, 6.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    // Geformter 3D-Kopf (natuerliche Wangen & weiche Kinnlinie statt rundem Kreis!)
    const jawWidth = isFemale ? 48 : 53;
    const faceGrad = ctx.createRadialGradient(cx - 18, 106, 12, cx, 134, 78);
    faceGrad.addColorStop(0, skinLight);
    faceGrad.addColorStop(0.55, skin);
    faceGrad.addColorStop(0.92, skinDark);
    faceGrad.addColorStop(1, shadeHex(skin, -0.28));

    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.moveTo(cx, 66);
    ctx.bezierCurveTo(cx + 48, 66, cx + 60, 96, cx + 57, 134);
    ctx.bezierCurveTo(cx + 55, 166, cx + jawWidth * 0.52, 192, cx, 196);
    ctx.bezierCurveTo(cx - jawWidth * 0.52, 192, cx - 55, 166, cx - 57, 134);
    ctx.bezierCurveTo(cx - 60, 96, cx - 48, 66, cx, 66);
    ctx.closePath();
    ctx.fill();

    // Rim-Light rechts am Gesicht fuer echten 3D-Studioschein
    ctx.strokeStyle = rgba("#ffffff", 0.22);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx + 4, 132, 54, -0.55, 0.72);
    ctx.stroke();

    // Warmer Wangen-Glow (Subsurface Scattering Look)
    [-1, 1].forEach(dir => {
      const ch = ctx.createRadialGradient(cx + dir * 30, 148, 2, cx + dir * 30, 148, 19);
      ch.addColorStop(0, "rgba(232, 105, 95, 0.22)");
      ch.addColorStop(1, "rgba(232, 105, 95, 0)");
      ctx.fillStyle = ch;
      ctx.beginPath();
      ctx.arc(cx + dir * 30, 148, 19, 0, Math.PI * 2);
      ctx.fill();
    });

    // Optionale Sommersprossen
    if (cfg.hasFreckles) {
      ctx.fillStyle = rgba(skinDeep, 0.55);
      const pts = [[-32, 142], [-25, 145], [-19, 142], [-28, 149], [19, 142], [25, 145], [32, 142], [28, 149], [-8, 141], [8, 141]];
      pts.forEach(([ox, oy]) => {
        ctx.beginPath();
        ctx.arc(cx + ox, oy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Optionale Charakter-Falten
    if (cfg.hasWrinkles) {
      ctx.strokeStyle = rgba(skinDeep, 0.36);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - 22, 98);
      ctx.quadraticCurveTo(cx, 95, cx + 22, 98);
      ctx.moveTo(cx - 18, 104);
      ctx.quadraticCurveTo(cx, 102, cx + 18, 104);
      ctx.moveTo(cx - 26, 154);
      ctx.quadraticCurveTo(cx - 28, 166, cx - 22, 174);
      ctx.moveTo(cx + 26, 154);
      ctx.quadraticCurveTo(cx + 28, 166, cx + 22, 174);
      ctx.stroke();
    }

    // Bart (vor Mund, damit Lippen klar bleiben)
    drawBeard3D(ctx, cx, cfg.beardStyle, cfg.beardColor || hairHex);

    // Augen, Brauen, Nase, Mund
    const isBlink = frameIndex === 3;
    drawEyes3D(ctx, cx, cfg.eyeStyle, cfg.eyeColor, isBlink);
    drawEyebrows3D(ctx, cx, cfg.eyebrowStyle, hairHex);
    drawNose3D(ctx, cx, cfg.noseStyle, skinLight, skinDark);
    drawMouth3D(ctx, cx, cfg.mouthStyle, skinDark, isFemale);

    // -------------------------------------------------------------------------
    // 4g. HAARE (Vorderseite mit 3D-Volumen, Glanzbogen & optionalen Straehnen)
    // -------------------------------------------------------------------------
    drawHairFront(ctx, cx, cfg.hairStyle, hairHex, cfg.hairHighlightColor);

    // -------------------------------------------------------------------------
    // 4h. BRILLE & KOPFBEDECKUNG (mit diagonaler 3D-Glasreflexion)
    // -------------------------------------------------------------------------
    if (cfg.glassesStyle !== "none") {
      drawGlasses3D(ctx, cx, cfg.glassesStyle, cfg.glassesColor, cfg.glassesTinted);
    }
    if (cfg.headwear !== "none") {
      drawHeadwear3D(ctx, cx, cfg.headwear, cfg.headwearColor);
    }

    ctx.restore();
  }

  function computeArmPose(cx, shHalf, torsoTopY, pose, frameIndex) {
    const waveDelta = frameIndex ? Math.sin((frameIndex / 6) * Math.PI * 2) * 14 : 0;
    const lSh = { x: cx - shHalf + 4, y: torsoTopY + 18 };
    const rSh = { x: cx + shHalf - 4, y: torsoTopY + 18 };
    if (pose === "wave") {
      return {
        left: { sh: lSh, el: { x: lSh.x - 14, y: lSh.y + 52 }, wr: { x: lSh.x - 10, y: lSh.y + 102 } },
        right: { sh: rSh, el: { x: rSh.x + 36, y: rSh.y - 10 }, wr: { x: rSh.x + 54 + waveDelta, y: rSh.y - 62 } }
      };
    }
    if (pose === "thumbs_up") {
      return {
        left: { sh: lSh, el: { x: lSh.x - 14, y: lSh.y + 52 }, wr: { x: lSh.x - 8, y: lSh.y + 100 } },
        right: { sh: rSh, el: { x: rSh.x + 28, y: rSh.y + 42 }, wr: { x: rSh.x + 24, y: rSh.y + 2 } }
      };
    }
    if (pose === "training") {
      return {
        left: { sh: lSh, el: { x: lSh.x - 38, y: lSh.y + 14 }, wr: { x: lSh.x - 42, y: lSh.y - 34 } },
        right: { sh: rSh, el: { x: rSh.x + 38, y: rSh.y + 14 }, wr: { x: rSh.x + 42, y: rSh.y - 34 } }
      };
    }
    if (pose === "selfie") {
      return {
        left: { sh: lSh, el: { x: lSh.x - 24, y: lSh.y + 48 }, wr: { x: lSh.x - 4, y: lSh.y + 24 } },
        right: { sh: rSh, el: { x: rSh.x + 36, y: rSh.y + 18 }, wr: { x: rSh.x + 48, y: rSh.y - 26 } }
      };
    }
    if (pose === "peace") {
      return {
        left: { sh: lSh, el: { x: lSh.x - 12, y: lSh.y + 52 }, wr: { x: lSh.x - 8, y: lSh.y + 100 } },
        right: { sh: rSh, el: { x: rSh.x + 32, y: rSh.y + 20 }, wr: { x: rSh.x + 28, y: rSh.y - 30 } }
      };
    }
    if (pose === "arms_crossed") {
      return {
        left: { sh: lSh, el: { x: lSh.x - 16, y: lSh.y + 48 }, wr: { x: cx + 22, y: lSh.y + 46 } },
        right: { sh: rSh, el: { x: rSh.x + 16, y: rSh.y + 48 }, wr: { x: cx - 22, y: rSh.y + 52 } }
      };
    }
    if (pose === "cheer") {
      return {
        left: { sh: lSh, el: { x: lSh.x - 36, y: lSh.y - 14 }, wr: { x: lSh.x - 46, y: lSh.y - 66 } },
        right: { sh: rSh, el: { x: rSh.x + 36, y: rSh.y - 14 }, wr: { x: rSh.x + 46, y: rSh.y - 66 } }
      };
    }
    // stand
    return {
      left: { sh: lSh, el: { x: lSh.x - 14, y: lSh.y + 54 }, wr: { x: lSh.x - 8, y: lSh.y + 104 } },
      right: { sh: rSh, el: { x: rSh.x + 14, y: rSh.y + 54 }, wr: { x: rSh.x + 8, y: rSh.y + 104 } }
    };
  }

  function drawArm3D(ctx, arm, armCol, skin, topHex, sleeveShort, hasWatch, watchColor, pose, side) {
    const upperCol = sleeveShort ? topHex : armCol;
    const lowerCol = sleeveShort ? skin : armCol;
    const upperG = makeCylinderGrad(ctx, Math.min(arm.sh.x, arm.el.x) - 14, Math.max(arm.sh.x, arm.el.x) + 14, upperCol, 0.18, 0.24);
    const lowerG = makeCylinderGrad(ctx, Math.min(arm.el.x, arm.wr.x) - 12, Math.max(arm.el.x, arm.wr.x) + 12, lowerCol, 0.18, 0.24);
    drawRoundedCapsule(ctx, arm.sh.x, arm.sh.y, arm.el.x, arm.el.y, 13.5, upperG);
    drawRoundedCapsule(ctx, arm.el.x, arm.el.y, arm.wr.x, arm.wr.y, 11.5, lowerG);

    // Uhr am Handgelenk
    if (hasWatch) {
      ctx.save();
      ctx.translate(arm.wr.x, arm.wr.y);
      ctx.fillStyle = watchColor;
      ctx.beginPath();
      ctx.roundRect(-12, -6, 24, 12, 5);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Hand (3D-Shading)
    const handG = ctx.createRadialGradient(arm.wr.x - 3, arm.wr.y - 3, 2, arm.wr.x, arm.wr.y, 13);
    handG.addColorStop(0, shadeHex(skin, 0.16));
    handG.addColorStop(1, shadeHex(skin, -0.22));
    ctx.fillStyle = handG;
    ctx.beginPath();
    ctx.arc(arm.wr.x, arm.wr.y + (pose === "stand" ? 6 : 0), 11, 0, Math.PI * 2);
    ctx.fill();

    // Posen-Extras (Hantel bei Training, Daumen hoch, Peace-Finger)
    if (pose === "training") {
      ctx.fillStyle = "#334155";
      ctx.fillRect(arm.wr.x - 16, arm.wr.y - 4, 32, 8);
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.roundRect(arm.wr.x - 22, arm.wr.y - 13, 8, 26, 3);
      ctx.roundRect(arm.wr.x + 14, arm.wr.y - 13, 8, 26, 3);
      ctx.fill();
      ctx.fillStyle = "#e50914";
      ctx.fillRect(arm.wr.x - 19, arm.wr.y - 8, 2, 16);
      ctx.fillRect(arm.wr.x + 17, arm.wr.y - 8, 2, 16);
    } else if (pose === "thumbs_up" && side === "right") {
      drawRoundedCapsule(ctx, arm.wr.x, arm.wr.y - 4, arm.wr.x, arm.wr.y - 19, 4.2, handG);
    } else if (pose === "peace" && side === "right") {
      drawRoundedCapsule(ctx, arm.wr.x - 3, arm.wr.y - 4, arm.wr.x - 9, arm.wr.y - 22, 3.2, handG);
      drawRoundedCapsule(ctx, arm.wr.x + 3, arm.wr.y - 4, arm.wr.x + 9, arm.wr.y - 22, 3.2, handG);
    }
  }

  function drawJacketLayer(ctx, cx, shHalf, waistHalf, hipHalf, topY, botY, style, hex) {
    const leftG = makeCylinderGrad(ctx, cx - shHalf - 4, cx - 4, hex, 0.20, 0.26);
    const rightG = makeCylinderGrad(ctx, cx + 4, cx + shHalf + 4, hex, 0.20, 0.26);
    const openGap = style === "zip_jacket" || style === "track_jacket" ? 9 : 15;

    // Linke Jackenhaelfte
    ctx.fillStyle = leftG;
    ctx.beginPath();
    ctx.moveTo(cx - shHalf - 2, topY + 12);
    ctx.quadraticCurveTo(cx - shHalf + 4, topY - 4, cx - 20, topY - 6);
    ctx.lineTo(cx - openGap, topY + 14);
    ctx.lineTo(cx - openGap, botY + 4);
    ctx.lineTo(cx - hipHalf - 3, botY + 2);
    ctx.quadraticCurveTo(cx - waistHalf - 6, (topY + botY) * 0.55, cx - shHalf - 2, topY + 12);
    ctx.closePath();
    ctx.fill();

    // Rechte Jackenhaelfte
    ctx.fillStyle = rightG;
    ctx.beginPath();
    ctx.moveTo(cx + shHalf + 2, topY + 12);
    ctx.quadraticCurveTo(cx + shHalf - 4, topY - 4, cx + 20, topY - 6);
    ctx.lineTo(cx + openGap, topY + 14);
    ctx.lineTo(cx + openGap, botY + 4);
    ctx.lineTo(cx + hipHalf + 3, botY + 2);
    ctx.quadraticCurveTo(cx + waistHalf + 6, (topY + botY) * 0.55, cx + shHalf + 2, topY + 12);
    ctx.closePath();
    ctx.fill();

    // Reissverschluss-Kante / Kragen / Taschen
    ctx.strokeStyle = style === "leather_jacket" ? "#cbd5e1" : shadeHex(hex, -0.32);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - openGap, topY + 14);
    ctx.lineTo(cx - openGap, botY + 4);
    ctx.moveTo(cx + openGap, topY + 14);
    ctx.lineTo(cx + openGap, botY + 4);
    ctx.stroke();

    // Stehkragen
    ctx.fillStyle = shadeHex(hex, -0.14);
    ctx.beginPath();
    ctx.roundRect(cx - 24, topY - 10, 14, 18, 5);
    ctx.roundRect(cx + 10, topY - 10, 14, 18, 5);
    ctx.fill();

    // Dezenter Brust-Akzent (FitnessKind-Badge-Linie, kein Fremdlogo)
    if (style === "zip_jacket" || style === "track_jacket" || style === "coach_vest") {
      ctx.fillStyle = "#e50914";
      ctx.beginPath();
      ctx.roundRect(cx + openGap + 12, topY + 34, 14, 4, 2);
      ctx.fill();
    }
    // Seitentaschen-Schatten
    ctx.strokeStyle = rgba("#000000", 0.25);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - hipHalf + 10, botY - 26);
    ctx.lineTo(cx - openGap - 10, botY - 20);
    ctx.moveTo(cx + hipHalf - 10, botY - 26);
    ctx.lineTo(cx + openGap + 10, botY - 20);
    ctx.stroke();
  }

  function drawShoe3D(ctx, x, y, dir, style, hex) {
    ctx.save();
    ctx.translate(x, y);
    const w = style === "boots" ? 36 : 38;
    const h = style === "high_tops" || style === "boots" ? 26 : 19;
    const sg = makeCylinderGrad(ctx, -w / 2, w / 2, hex, 0.22, 0.24);
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h + 8, w, h, [11, 11, 7, 7]);
    ctx.fill();
    // 3D-Sohle
    ctx.fillStyle = style === "boots" ? "#1e293b" : "#ffffff";
    ctx.beginPath();
    ctx.roundRect(-w / 2 - 2, 4, w + 4, 8, 4);
    ctx.fill();
    // FitnessKind roter Fersen-Akzent
    ctx.fillStyle = "#cc1818";
    ctx.fillRect(dir < 0 ? w / 2 - 9 : -w / 2 + 1, 0, 8, 4);
    // Schnuersenkel
    if (style !== "slides" && style !== "loafers") {
      ctx.strokeStyle = rgba("#94a3b8", 0.8);
      ctx.lineWidth = 1.6;
      [-4, 0, 4].forEach(oy => {
        ctx.beginPath();
        ctx.moveTo(-7, oy - 3);
        ctx.lineTo(7, oy - 3);
        ctx.stroke();
      });
    }
    ctx.restore();
  }

  function drawEyes3D(ctx, cx, style, eyeColor, isBlink) {
    const ey = 128;
    [-1, 1].forEach(dir => {
      const ex = cx + dir * 21;
      const shouldWink = (style === "wink" && dir === 1) || isBlink;
      if (shouldWink) {
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(ex - 11, ey + 2);
        ctx.quadraticCurveTo(ex, ey - 6, ex + 11, ey + 2);
        ctx.stroke();
        return;
      }
      const rx = style === "wide" ? 12.5 : (style === "almond" ? 13 : 11.5);
      const ry = style === "wide" ? 11.5 : (style === "relaxed" ? 7.5 : (style === "sport" ? 8.5 : 9.5));

      // Oberlid-Weichschatten
      ctx.fillStyle = "rgba(0,0,0,0.14)";
      ctx.beginPath();
      ctx.ellipse(ex, ey - 1, rx + 1.5, ry + 2.2, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // Sclera (Augenweiss mit sanfter 3D-Toenung oben)
      const scG = ctx.createLinearGradient(0, ey - ry, 0, ey + ry);
      scG.addColorStop(0, "#cbd5e1");
      scG.addColorStop(0.28, "#ffffff");
      scG.addColorStop(1, "#f1f5f9");
      ctx.fillStyle = scG;
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Iris (3D Radial-Gradient)
      const irR = Math.min(rx, ry) * 0.78;
      const irG = ctx.createRadialGradient(ex - 2, ey - 2, 1, ex, ey, irR);
      irG.addColorStop(0, shadeHex(eyeColor, 0.32));
      irG.addColorStop(0.65, eyeColor);
      irG.addColorStop(1, shadeHex(eyeColor, -0.42));
      ctx.fillStyle = irG;
      ctx.beginPath();
      ctx.arc(ex, ey, irR, 0, Math.PI * 2);
      ctx.fill();

      // Pupille
      ctx.fillStyle = "#0b0f19";
      ctx.beginPath();
      ctx.arc(ex, ey, irR * 0.48, 0, Math.PI * 2);
      ctx.fill();

      // Doppelte Glanzlichter (Catchlights -> lebendiger 3D-Blick!)
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ex - irR * 0.34, ey - irR * 0.34, 2.6, 0, Math.PI * 2);
      ctx.arc(ex + irR * 0.28, ey + irR * 0.24, 1.1, 0, Math.PI * 2);
      ctx.fill();

      // Oberer Wimpernrand
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx, ry, 0, Math.PI * 1.06, Math.PI * 1.94);
      ctx.stroke();
    });
  }

  function drawEyebrows3D(ctx, cx, style, hairHex) {
    const col = shadeHex(hairHex, -0.15);
    ctx.strokeStyle = col;
    ctx.lineCap = "round";
    ctx.lineWidth = style === "thick" ? 5.6 : (style === "soft" ? 3.2 : 4.4);
    const by = 111;
    [-1, 1].forEach(dir => {
      const bx = cx + dir * 21;
      ctx.beginPath();
      if (style === "arched") {
        ctx.moveTo(bx - dir * 13, by + 2);
        ctx.quadraticCurveTo(bx + dir * 2, by - 7, bx + dir * 14, by + 1);
      } else if (style === "sport") {
        ctx.moveTo(bx - dir * 13, by + 3);
        ctx.lineTo(bx + dir * 14, by - 3);
      } else {
        ctx.moveTo(bx - dir * 13, by + 1);
        ctx.quadraticCurveTo(bx, by - 4, bx + dir * 13, by + 1);
      }
      ctx.stroke();
    });
  }

  function drawNose3D(ctx, cx, style, skinLight, skinDark) {
    const ny = 144;
    const nw = style === "wide" ? 11 : (style === "button" ? 6.5 : 8.5);
    // Nasenruecken-Highlight
    ctx.strokeStyle = rgba(skinLight, 0.65);
    ctx.lineWidth = style === "defined" ? 3.4 : 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 1, 128);
    ctx.lineTo(cx - 1, ny);
    ctx.stroke();
    // Weicher Schatten unter Nasenspitze
    ctx.strokeStyle = rgba(skinDark, 0.72);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - nw, ny + 3);
    ctx.quadraticCurveTo(cx, ny + 8, cx + nw, ny + 3);
    ctx.stroke();
  }

  function drawMouth3D(ctx, cx, style, skinDark, isFemale) {
    const my = 166;
    const lipHex = isFemale ? "#c9666b" : "#b86b64";
    ctx.save();
    if (style === "broad_smile" || style === "laugh" || style === "selfie_grin") {
      const mw = style === "laugh" ? 23 : 20;
      const mh = style === "laugh" ? 15 : 11;
      ctx.fillStyle = "#5c1d24";
      ctx.beginPath();
      ctx.moveTo(cx - mw, my - 2);
      ctx.quadraticCurveTo(cx, my + 2, cx + mw, my - 2);
      ctx.quadraticCurveTo(cx, my + mh * 1.7, cx - mw, my - 2);
      ctx.closePath();
      ctx.fill();
      // Saubere helle Zaehne
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.roundRect(cx - mw + 3, my - 2, (mw - 3) * 2, Math.min(7, mh * 0.62), 3);
      ctx.fill();
      // Unterlippen-Glanz
      ctx.strokeStyle = lipHex;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - mw, my - 2);
      ctx.quadraticCurveTo(cx, my + mh * 1.55, cx + mw, my - 2);
      ctx.stroke();
    } else if (style === "determined" || style === "neutral") {
      ctx.strokeStyle = lipHex;
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - 15, my + 1);
      ctx.quadraticCurveTo(cx, my + (style === "determined" ? -1 : 2), cx + 15, my + 1);
      ctx.stroke();
    } else if (style === "smirk") {
      ctx.strokeStyle = lipHex;
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - 14, my + 2);
      ctx.quadraticCurveTo(cx + 4, my + 4, cx + 17, my - 4);
      ctx.stroke();
    } else {
      // Freundliches 3D-Laecheln mit Ober-/Unterlippe
      ctx.strokeStyle = lipHex;
      ctx.lineWidth = 3.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - 17, my - 1);
      ctx.quadraticCurveTo(cx, my + 11, cx + 17, my - 1);
      ctx.stroke();
      ctx.strokeStyle = rgba("#ffffff", 0.35);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 8, my + 6);
      ctx.quadraticCurveTo(cx, my + 9, cx + 8, my + 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBeard3D(ctx, cx, style, hex) {
    if (!style || style === "none") return;
    ctx.save();
    if (style === "stubble") {
      ctx.fillStyle = rgba(hex, 0.28);
      ctx.beginPath();
      ctx.moveTo(cx - 50, 146);
      ctx.bezierCurveTo(cx - 48, 178, cx - 22, 198, cx, 198);
      ctx.bezierCurveTo(cx + 22, 198, cx + 48, 178, cx + 50, 146);
      ctx.quadraticCurveTo(cx, 166, cx - 50, 146);
      ctx.closePath();
      ctx.fill();
    } else if (style === "short_boxed" || style === "full_beard") {
      const bG = makeCylinderGrad(ctx, cx - 54, cx + 54, hex, 0.14, 0.25);
      ctx.fillStyle = bG;
      const chinDrop = style === "full_beard" ? 212 : 201;
      ctx.beginPath();
      ctx.moveTo(cx - 53, 142);
      ctx.bezierCurveTo(cx - 54, 182, cx - 28, chinDrop, cx, chinDrop + 3);
      ctx.bezierCurveTo(cx + 28, chinDrop, cx + 54, 182, cx + 53, 142);
      ctx.quadraticCurveTo(cx + 30, 162, cx + 18, 158);
      ctx.quadraticCurveTo(cx, 153, cx - 18, 158);
      ctx.quadraticCurveTo(cx - 30, 162, cx - 53, 142);
      ctx.closePath();
      ctx.fill();
    } else if (style === "goatee") {
      ctx.fillStyle = makeCylinderGrad(ctx, cx - 24, cx + 24, hex, 0.14, 0.24);
      ctx.beginPath();
      ctx.ellipse(cx, 182, 22, 19, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === "mustache") {
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.moveTo(cx, 155);
      ctx.quadraticCurveTo(cx - 14, 152, cx - 22, 162);
      ctx.quadraticCurveTo(cx - 8, 160, cx, 159);
      ctx.quadraticCurveTo(cx + 8, 160, cx + 22, 162);
      ctx.quadraticCurveTo(cx + 14, 152, cx, 155);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHairBack(ctx, cx, style, hex, highlightHex) {
    if (style === "bald") return;
    const hG = makeCylinderGrad(ctx, cx - 72, cx + 72, hex, 0.16, 0.28);
    ctx.fillStyle = hG;
    if (style === "long_straight" || style === "long_waves") {
      ctx.beginPath();
      ctx.moveTo(cx - 64, 96);
      ctx.quadraticCurveTo(cx - 78, 178, cx - 64, 266);
      ctx.quadraticCurveTo(cx, 276, cx + 64, 266);
      ctx.quadraticCurveTo(cx + 78, 178, cx + 64, 96);
      ctx.closePath();
      ctx.fill();
    } else if (style === "ponytail") {
      ctx.beginPath();
      ctx.ellipse(cx + 50, 134, 24, 58, -0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === "high_bun") {
      ctx.beginPath();
      ctx.arc(cx, 54, 28, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === "braids") {
      [-1, 1].forEach(dir => {
        for (let k = 0; k < 6; k++) {
          ctx.beginPath();
          ctx.arc(cx + dir * 56, 154 + k * 20, 12, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    } else if (style === "wavy_mid" || style === "curly") {
      ctx.beginPath();
      ctx.ellipse(cx, 122, 72, 62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (highlightHex && (style === "long_straight" || style === "long_waves")) {
      ctx.strokeStyle = rgba(highlightHex, 0.45);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - 52, 160);
      ctx.lineTo(cx - 56, 254);
      ctx.moveTo(cx + 52, 160);
      ctx.lineTo(cx + 56, 254);
      ctx.stroke();
    }
  }

  function drawHairFront(ctx, cx, style, hex, highlightHex) {
    if (style === "bald") {
      // Natuerlicher Glanzpunkt auf der Stirn
      const sh = ctx.createRadialGradient(cx - 18, 84, 2, cx - 18, 84, 22);
      sh.addColorStop(0, "rgba(255,255,255,0.28)");
      sh.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.arc(cx - 18, 84, 22, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    const hG = ctx.createRadialGradient(cx - 16, 70, 10, cx, 94, 76);
    hG.addColorStop(0, shadeHex(hex, 0.28));
    hG.addColorStop(0.55, hex);
    hG.addColorStop(1, shadeHex(hex, -0.32));
    ctx.fillStyle = hG;

    if (style === "curly") {
      const puffs = [[-44, 88, 22], [-24, 68, 25], [0, 62, 26], [24, 68, 25], [44, 88, 22], [-54, 108, 17], [54, 108, 17]];
      puffs.forEach(([ox, oy, r]) => {
        ctx.beginPath();
        ctx.arc(cx + ox, oy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (style === "quiff") {
      ctx.beginPath();
      ctx.moveTo(cx - 56, 118);
      ctx.bezierCurveTo(cx - 64, 66, cx - 22, 42, cx + 10, 46);
      ctx.bezierCurveTo(cx + 52, 50, cx + 62, 78, cx + 56, 118);
      ctx.quadraticCurveTo(cx + 34, 88, cx, 88);
      ctx.quadraticCurveTo(cx - 34, 88, cx - 56, 118);
      ctx.closePath();
      ctx.fill();
    } else if (style === "undercut") {
      ctx.beginPath();
      ctx.moveTo(cx - 48, 102);
      ctx.bezierCurveTo(cx - 54, 60, cx - 18, 48, cx, 50);
      ctx.bezierCurveTo(cx + 26, 52, cx + 54, 64, cx + 50, 102);
      ctx.quadraticCurveTo(cx + 20, 84, cx - 48, 102);
      ctx.closePath();
      ctx.fill();
    } else if (style === "side_part") {
      ctx.beginPath();
      ctx.moveTo(cx - 58, 122);
      ctx.bezierCurveTo(cx - 62, 66, cx - 20, 52, cx + 12, 54);
      ctx.bezierCurveTo(cx + 52, 58, cx + 62, 86, cx + 58, 122);
      ctx.quadraticCurveTo(cx + 24, 92, cx - 18, 92);
      ctx.quadraticCurveTo(cx - 42, 98, cx - 58, 122);
      ctx.closePath();
      ctx.fill();
    } else if (style === "long_straight" || style === "long_waves" || style === "wavy_mid" || style === "braids") {
      ctx.beginPath();
      ctx.moveTo(cx - 60, 134);
      ctx.bezierCurveTo(cx - 66, 68, cx - 26, 52, cx, 54);
      ctx.bezierCurveTo(cx + 26, 52, cx + 66, 68, cx + 60, 134);
      ctx.quadraticCurveTo(cx + 42, 94, cx, 84);
      ctx.quadraticCurveTo(cx - 42, 94, cx - 60, 134);
      ctx.closePath();
      ctx.fill();
    } else {
      // short_sport / ponytail / high_bun
      ctx.beginPath();
      ctx.moveTo(cx - 58, 120);
      ctx.bezierCurveTo(cx - 62, 68, cx - 26, 54, cx, 54);
      ctx.bezierCurveTo(cx + 26, 54, cx + 62, 68, cx + 58, 120);
      ctx.quadraticCurveTo(cx + 32, 90, cx, 88);
      ctx.quadraticCurveTo(cx - 32, 90, cx - 58, 120);
      ctx.closePath();
      ctx.fill();
    }

    // 3D-Glanzbogen (Specular Hair Crown)
    ctx.strokeStyle = rgba("#ffffff", 0.24);
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, 102, 38, Math.PI * 1.18, Math.PI * 1.72);
    ctx.stroke();

    // Optionale Straehnen
    if (highlightHex) {
      ctx.strokeStyle = rgba(highlightHex, 0.78);
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(cx - 26, 66);
      ctx.quadraticCurveTo(cx - 36, 86, cx - 42, 104);
      ctx.moveTo(cx + 16, 64);
      ctx.quadraticCurveTo(cx + 28, 84, cx + 38, 102);
      ctx.stroke();
    }
  }

  function drawGlasses3D(ctx, cx, style, hex, tinted) {
    const gy = 128;
    const lensFill = tinted ? "rgba(15, 23, 42, 0.80)" : "rgba(226, 232, 240, 0.20)";
    ctx.save();
    ctx.strokeStyle = hex;
    ctx.lineWidth = style === "sport" ? 4.2 : 3.6;

    [-1, 1].forEach(dir => {
      const lx = cx + dir * 22;
      ctx.fillStyle = lensFill;
      ctx.beginPath();
      if (style === "round") {
        ctx.arc(lx, gy, 15, 0, Math.PI * 2);
      } else if (style === "aviator") {
        ctx.moveTo(lx - 16, gy - 10);
        ctx.lineTo(lx + 16, gy - 10);
        ctx.quadraticCurveTo(lx + 17, gy + 14, lx, gy + 15);
        ctx.quadraticCurveTo(lx - 17, gy + 14, lx - 16, gy - 10);
        ctx.closePath();
      } else if (style === "sport") {
        ctx.roundRect(lx - 19, gy - 11, 38, 20, 7);
      } else if (style === "cat_eye") {
        ctx.moveTo(lx - 16, gy - 9 - (dir < 0 ? 3 : 0));
        ctx.lineTo(lx + 16, gy - 9 - (dir > 0 ? 3 : 0));
        ctx.quadraticCurveTo(lx + 14, gy + 12, lx, gy + 12);
        ctx.quadraticCurveTo(lx - 14, gy + 12, lx - 16, gy - 9);
        ctx.closePath();
      } else {
        // wayfarer
        ctx.roundRect(lx - 17, gy - 11, 34, 22, 6);
      }
      ctx.fill();
      ctx.stroke();
      // Diagonale 3D-Glasreflexion
      ctx.strokeStyle = rgba("#ffffff", tinted ? 0.35 : 0.45);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(lx - 9, gy - 6);
      ctx.lineTo(lx - 2, gy + 5);
      ctx.stroke();
      ctx.strokeStyle = hex;
      ctx.lineWidth = style === "sport" ? 4.2 : 3.6;
    });

    // Nasensteg & Buegel
    ctx.beginPath();
    ctx.moveTo(cx - 6, gy - 3);
    ctx.lineTo(cx + 6, gy - 3);
    ctx.moveTo(cx - 39, gy - 4);
    ctx.lineTo(cx - 56, gy + 1);
    ctx.moveTo(cx + 39, gy - 4);
    ctx.lineTo(cx + 56, gy + 1);
    ctx.stroke();
    ctx.restore();
  }

  function drawHeadwear3D(ctx, cx, style, hex) {
    const g = makeCylinderGrad(ctx, cx - 64, cx + 64, hex, 0.22, 0.26);
    ctx.save();
    ctx.fillStyle = g;
    if (style === "cap") {
      ctx.beginPath();
      ctx.arc(cx, 94, 60, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      // 3D-Schirm mit Schatten darunter
      ctx.fillStyle = shadeHex(hex, -0.22);
      ctx.beginPath();
      ctx.ellipse(cx, 96, 68, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba("#000000", 0.18);
      ctx.fillRect(cx - 52, 98, 104, 5);
    } else if (style === "beanie") {
      ctx.beginPath();
      ctx.arc(cx, 94, 61, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = shadeHex(hex, -0.15);
      ctx.beginPath();
      ctx.roundRect(cx - 62, 82, 124, 18, 9);
      ctx.fill();
    } else if (style === "bucket_hat") {
      ctx.beginPath();
      ctx.roundRect(cx - 50, 48, 100, 46, [22, 22, 4, 4]);
      ctx.fill();
      ctx.fillStyle = shadeHex(hex, -0.16);
      ctx.beginPath();
      ctx.ellipse(cx, 94, 74, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === "headband") {
      ctx.beginPath();
      ctx.roundRect(cx - 58, 84, 116, 14, 7);
      ctx.fill();
      ctx.fillStyle = "#e50914";
      ctx.fillRect(cx - 10, 88, 20, 4);
    } else if (style === "visor") {
      ctx.beginPath();
      ctx.roundRect(cx - 58, 84, 116, 12, 6);
      ctx.fill();
      ctx.fillStyle = shadeHex(hex, -0.20);
      ctx.beginPath();
      ctx.ellipse(cx, 96, 66, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 5. PROMPT-ZU-PARAMETER-PARSER (Deutsch & Englisch)
  // ---------------------------------------------------------------------------
  function parsePromptToConfig(promptText, baseConfig) {
    const cfg = cloneConfig(baseConfig || defaultConfig());
    const p = String(promptText || "").toLowerCase();
    cfg.promptUsed = String(promptText || "").trim();
    if (!p) return cfg;

    if (/\b(frau|weiblich|female|maedchen|dame)\b/.test(p)) {
      cfg.gender = "f";
      cfg.archetype = "f1";
      cfg.beardStyle = "none";
    } else if (/\b(mann|maennlich|male|junge|herr)\b/.test(p)) {
      cfg.gender = "m";
      cfg.archetype = "m1";
    }
    if (/\b(locken|curly|lockig)\b/.test(p)) cfg.hairStyle = "curly";
    else if (/\b(glatze|bald)\b/.test(p)) cfg.hairStyle = "bald";
    else if (/\b(undercut)\b/.test(p)) cfg.hairStyle = "undercut";
    else if (/\b(zopf|ponytail)\b/.test(p)) cfg.hairStyle = "ponytail";
    else if (/\b(dutt|bun)\b/.test(p)) cfg.hairStyle = "high_bun";
    else if (/\b(lang|long)\b/.test(p)) cfg.hairStyle = "long_waves";
    else if (/\b(kurz|short)\b/.test(p)) cfg.hairStyle = "short_sport";

    if (/\b(blond|blonde)\b/.test(p)) cfg.hairColor = "#dfb956";
    else if (/\b(schwarz|black)\b/.test(p) && /haar|hair/.test(p)) cfg.hairColor = "#16181f";
    else if (/\b(braun|brown)\b/.test(p) && /haar|hair/.test(p)) cfg.hairColor = "#65422a";
    else if (/\b(rot|red|rothaar)\b/.test(p) && /haar|hair/.test(p)) cfg.hairColor = "#b53620";
    else if (/\b(grau|silber|gray)\b/.test(p) && /haar|hair/.test(p)) cfg.hairColor = "#8e96a3";

    if (/\b(vollbart|beard)\b/.test(p)) cfg.beardStyle = "full_beard";
    else if (/\b(dreitagebart|stubble)\b/.test(p)) cfg.beardStyle = "stubble";
    else if (/\b(ohne bart|kein bart)\b/.test(p)) cfg.beardStyle = "none";

    if (/\b(sonnenbrille|getoent|tinted)\b/.test(p)) {
      cfg.glassesStyle = "wayfarer";
      cfg.glassesTinted = true;
    } else if (/\b(sportbrille)\b/.test(p)) {
      cfg.glassesStyle = "sport";
      cfg.glassesTinted = true;
    } else if (/\b(brille|glasses)\b/.test(p)) {
      cfg.glassesStyle = "wayfarer";
      cfg.glassesTinted = false;
    }
    if (/gelbe?\s*(sonnen)?brille|brille\s*gelb/.test(p)) cfg.glassesColor = "#eab308";
    if (/schwarze?\s*(sonnen)?brille|brille\s*schwarz/.test(p)) cfg.glassesColor = "#16181f";

    if (/\b(cap|kappe|muetze)\b/.test(p)) cfg.headwear = "cap";
    else if (/\b(beanie)\b/.test(p)) cfg.headwear = "beanie";
    else if (/\b(stirnband|headband)\b/.test(p)) cfg.headwear = "headband";

    if (/\b(rucksack|backpack)\b/.test(p)) cfg.hasBackpack = !/ohne rucksack|kein rucksack/.test(p);
    if (/\b(uhr rechts)\b/.test(p)) cfg.watchSide = "right";
    else if (/\b(uhr links)\b/.test(p)) cfg.watchSide = "left";
    else if (/\b(uhr|watch)\b/.test(p)) cfg.watchSide = "left";

    if (/\b(hoodie)\b/.test(p)) { cfg.topStyle = "hoodie"; cfg.jacketStyle = "none"; }
    else if (/\b(bomber)\b/.test(p)) cfg.jacketStyle = "bomber";
    else if (/\b(jeansjacke)\b/.test(p)) cfg.jacketStyle = "denim_jacket";
    else if (/\b(biker|lederjacke)\b/.test(p)) cfg.jacketStyle = "leather_jacket";
    else if (/\b(coach|weste)\b/.test(p)) cfg.jacketStyle = "coach_vest";
    else if (/\b(kleid|dress)\b/.test(p)) { cfg.bottomStyle = "sport_dress"; cfg.jacketStyle = "none"; }
    else if (/\b(rock|skirt)\b/.test(p)) cfg.bottomStyle = "pleated_skirt";

    if (/\b(winken|wave)\b/.test(p)) cfg.pose = "wave";
    else if (/\b(daumen hoch|thumbs)\b/.test(p)) cfg.pose = "thumbs_up";
    else if (/\b(training|hantel|gym|fitness)\b/.test(p)) cfg.pose = "training";
    else if (/\b(selfie)\b/.test(p)) { cfg.pose = "selfie"; cfg.cameraView = "selfie"; }
    else if (/\b(peace)\b/.test(p)) cfg.pose = "peace";

    if (/\b(strand|beach)\b/.test(p)) cfg.bgStyle = "beach";
    else if (/\b(park|wald)\b/.test(p)) cfg.bgStyle = "park";
    else if (/\b(stadt|city|skyline)\b/.test(p)) cfg.bgStyle = "city";
    else if (/\b(nordlicht|aurora)\b/.test(p)) cfg.bgStyle = "aurora";
    else if (/\b(studio)\b/.test(p)) cfg.bgStyle = "studio";
    else if (/\b(transparent)\b/.test(p)) cfg.bgStyle = "transparent";

    return cfg;
  }

  // ---------------------------------------------------------------------------
  // 6. PURE-JS GIF89a & PNG EXPORT (einheitliche 512x512 Cloud-Groesse!)
  // ---------------------------------------------------------------------------
  function renderToCanvas(config, size, opts) {
    const c = document.createElement("canvas");
    c.width = size || CANVAS_SIZE;
    c.height = size || CANVAS_SIZE;
    drawBitMe(c, config, Object.assign({ forceUniformMap: true }, opts || {}));
    return c;
  }

  function renderToPngBlob(config) {
    return new Promise((resolve, reject) => {
      const c = renderToCanvas(config, CANVAS_SIZE, {
        cameraView: config.cameraView === "selfie" ? "selfie" : "full",
        forceUniformMap: true
      });
      const dataUrl = c.toDataURL("image/png");
      if (c.toBlob) {
        c.toBlob(blob => {
          if (blob) resolve({ blob, ext: "png", dataUrl });
          else reject(new Error("PNG-Export fehlgeschlagen."));
        }, "image/png");
      } else {
        const bin = atob(dataUrl.split(",")[1]);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        resolve({ blob: new Blob([arr], { type: "image/png" }), ext: "png", dataUrl });
      }
    });
  }

  // Kompakter Pure-JS GIF89a Encoder (6 Frames, 256x256, 6x6x6 Web-Palette + Transparenz)
  function renderToGifBlob(config) {
    const W = 256;
    const H = 256;
    const palette = new Uint8Array(256 * 3);
    let pIdx = 0;
    for (let r = 0; r < 6; r++) {
      for (let g = 0; g < 6; g++) {
        for (let b = 0; b < 6; b++) {
          palette[pIdx * 3] = Math.round(r * 51);
          palette[pIdx * 3 + 1] = Math.round(g * 51);
          palette[pIdx * 3 + 2] = Math.round(b * 51);
          pIdx++;
        }
      }
    }
    const transIdx = 255;
    const bytes = [];
    const pushStr = s => { for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i)); };
    const pushU16 = v => { bytes.push(v & 255, (v >> 8) & 255); };

    pushStr("GIF89a");
    pushU16(W); pushU16(H);
    bytes.push(0xF7, transIdx, 0x00);
    for (let i = 0; i < palette.length; i++) bytes.push(palette[i]);
    // Netscape 2.0 loop
    bytes.push(0x21, 0xFF, 0x0B); pushStr("NETSCAPE2.0"); bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

    function encodeLzw(indices) {
      const minCode = 8;
      const clearCode = 1 << minCode;
      const eoiCode = clearCode + 1;
      const out = [minCode];
      let bitBuf = 0, bitLen = 0, sub = [];
      const flushSub = () => {
        if (!sub.length) return;
        out.push(sub.length);
        for (let i = 0; i < sub.length; i++) out.push(sub[i]);
        sub = [];
      };
      const emit = (code, size) => {
        bitBuf |= code << bitLen;
        bitLen += size;
        while (bitLen >= 8) {
          sub.push(bitBuf & 255);
          bitBuf >>= 8;
          bitLen -= 8;
          if (sub.length === 255) flushSub();
        }
      };
      let dict = new Map();
      let nextCode = eoiCode + 1;
      let codeSize = minCode + 1;
      emit(clearCode, codeSize);
      let prefix = indices[0];
      for (let i = 1; i < indices.length; i++) {
        const k = indices[i];
        const key = (prefix << 8) | k;
        if (dict.has(key)) {
          prefix = dict.get(key);
        } else {
          emit(prefix, codeSize);
          if (nextCode < 4096) {
            dict.set(key, nextCode++);
            if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
          } else {
            emit(clearCode, codeSize);
            dict.clear();
            nextCode = eoiCode + 1;
            codeSize = minCode + 1;
          }
          prefix = k;
        }
      }
      emit(prefix, codeSize);
      emit(eoiCode, codeSize);
      if (bitLen > 0) sub.push(bitBuf & 255);
      flushSub();
      out.push(0x00);
      return out;
    }

    const frameCanvas = document.createElement("canvas");
    frameCanvas.width = W;
    frameCanvas.height = H;
    const fCtx = frameCanvas.getContext("2d");

    for (let f = 0; f < 6; f++) {
      drawBitMe(frameCanvas, config, {
        frameIndex: f,
        cameraView: config.cameraView === "selfie" ? "selfie" : "full",
        forceUniformMap: true
      });
      const img = fCtx.getImageData(0, 0, W, H).data;
      const idxArr = new Uint8Array(W * H);
      for (let i = 0, j = 0; i < img.length; i += 4, j++) {
        if (img[i + 3] < 40) {
          idxArr[j] = transIdx;
        } else {
          const r = Math.min(5, Math.round(img[i] / 51));
          const g = Math.min(5, Math.round(img[i + 1] / 51));
          const b = Math.min(5, Math.round(img[i + 2] / 51));
          idxArr[j] = r * 36 + g * 6 + b;
        }
      }
      bytes.push(0x21, 0xF9, 0x04, 0x09);
      pushU16(18);
      bytes.push(transIdx, 0x00);
      bytes.push(0x2C); pushU16(0); pushU16(0); pushU16(W); pushU16(H); bytes.push(0x00);
      const lzw = encodeLzw(idxArr);
      for (let i = 0; i < lzw.length; i++) bytes.push(lzw[i]);
    }
    bytes.push(0x3B);
    const blob = new Blob([new Uint8Array(bytes)], { type: "image/gif" });
    return new Promise(resolve => {
      const reader = new FileReader();
      reader.onloadend = () => resolve({ blob, ext: "gif", dataUrl: String(reader.result || "") });
      reader.readAsDataURL(blob);
    });
  }

  // ---------------------------------------------------------------------------
  // 7. SVG-ICONS (0 UI-Emojis, reine geometrische Linien-Icons)
  // ---------------------------------------------------------------------------
  const ICONS = {
    fashion: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a2 2 0 0 1 2 2c0 1.2-2 1.8-2 3l8 5a2 2 0 0 1-1 3.7H5a2 2 0 0 1-1-3.7l8-5"/></svg>',
    wardrobe: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l4-3h8l4 3-3 4-1-1v10H8V10l-1 1-3-4z"/></svg>',
    avatar: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
    render: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/></svg>',
    undo: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
    redo: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14l5-5-5-5"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/></svg>',
    top: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 6l4-2 3 2 3-2 4 2-2 4-2-1v11H9V9L7 10 5 6z"/></svg>',
    jacket: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 5l4-2 3 3 3-3 4 2 2 6-3 1v9H6v-9l-3-1 2-6z"/><line x1="12" y1="6" x2="12" y2="21"/></svg>',
    pants: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3h12l-1 18h-4l-1-9-1 9H7L6 3z"/></svg>',
    dress: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 3h6l-1 5 4 13H6l4-13-1-5z"/></svg>',
    shoes: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 15l3-6 4 2 5 2 6 2v4H3v-4z"/></svg>',
    glasses: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="7" cy="12" r="4"/><circle cx="17" cy="12" r="4"/><line x1="11" y1="12" x2="13" y2="12"/></svg>',
    hat: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 14a7 7 0 0 1 14 0"/><line x1="2" y1="15" x2="22" y2="15"/></svg>',
    watch: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M9 3h6v4H9zM9 17h6v4H9z"/></svg>',
    backpack: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="7" width="12" height="14" rx="3"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/><rect x="9" y="13" width="6" height="5" rx="1"/></svg>',
    jewelry: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 3 19 9 12 21 5 9 12 3"/></svg>',
    spark: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4"/></svg>'
  };

  function injectStylesOnce() {
    if (document.getElementById("fkBitMeV3Styles")) return;
    const st = document.createElement("style");
    st.id = "fkBitMeV3Styles";
    st.textContent = `
      .fkb-root{display:flex;flex-direction:column;gap:0;background:#11141c;color:#f1f5f9;border-radius:16px;overflow:hidden;border:1px solid rgba(255,255,255,0.10);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:100%;}
      .fkb-stage{position:relative;width:100%;height:340px;background:#0b111c;display:flex;align-items:center;justify-content:center;overflow:hidden;border-bottom:1px solid rgba(255,255,255,0.08);}
      .fkb-stage canvas{width:100%;height:100%;object-fit:contain;display:block;}
      .fkb-topbar{position:absolute;top:10px;left:12px;right:12px;display:flex;align-items:center;justify-content:space-between;gap:8px;z-index:3;pointer-events:none;}
      .fkb-topbar>*{pointer-events:auto;}
      .fkb-zoom-bar{display:flex;gap:4px;background:rgba(15,23,42,0.72);backdrop-filter:blur(8px);padding:4px;border-radius:999px;border:1px solid rgba(255,255,255,0.12);}
      .fkb-zoom-btn{border:none;background:transparent;color:#cbd5e1;font-size:11.5px;font-weight:700;padding:5px 10px;border-radius:999px;cursor:pointer;}
      .fkb-zoom-btn.on{background:#e50914;color:#fff;}
      .fkb-pill-btn{border:1px solid rgba(255,255,255,0.18);background:rgba(15,23,42,0.76);backdrop-filter:blur(8px);color:#f8fafc;font-size:12.5px;font-weight:700;padding:7px 14px;border-radius:999px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;}
      .fkb-pill-btn.primary{background:#e50914;border-color:#ff4d58;color:#fff;box-shadow:0 4px 14px rgba(229,9,20,0.42);}
      .fkb-pill-btn:disabled{opacity:0.5;cursor:not-allowed;}
      .fkb-stage-bottom{position:absolute;bottom:10px;left:12px;right:12px;display:flex;align-items:center;justify-content:space-between;gap:8px;z-index:3;pointer-events:none;}
      .fkb-stage-bottom>*{pointer-events:auto;display:flex;gap:6px;align-items:center;}
      .fkb-icon-round{width:36px;height:36px;border-radius:50%;border:1px solid rgba(255,255,255,0.18);background:rgba(15,23,42,0.78);color:#f8fafc;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;}
      .fkb-icon-round:disabled{opacity:0.35;cursor:not-allowed;}
      .fkb-main-tabs{display:flex;background:#161a24;border-bottom:1px solid rgba(255,255,255,0.08);}
      .fkb-main-tab{flex:1;border:none;background:transparent;color:#94a3b8;padding:12px 8px;font-size:13px;font-weight:700;display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;border-bottom:3px solid transparent;}
      .fkb-main-tab.on{color:#ffffff;border-bottom-color:#e50914;background:rgba(229,9,20,0.08);}
      .fkb-subcats{display:flex;gap:6px;overflow-x:auto;padding:10px 12px;background:#131720;border-bottom:1px solid rgba(255,255,255,0.06);scrollbar-width:thin;}
      .fkb-subcat{flex:0 0 auto;border:1px solid rgba(255,255,255,0.10);background:#1b202d;color:#cbd5e1;border-radius:10px;padding:7px 11px;font-size:12px;font-weight:600;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;}
      .fkb-subcat.on{background:#e50914;border-color:#ff4d58;color:#fff;}
      .fkb-panel{padding:12px;max-height:390px;overflow-y:auto;background:#11141c;}
      .fkb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:10px;}
      .fkb-tile{position:relative;border:2px solid rgba(255,255,255,0.10);background:#1a202d;border-radius:14px;padding:6px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:5px;transition:transform 0.12s,border-color 0.12s;}
      .fkb-tile:hover{border-color:rgba(255,255,255,0.32);transform:translateY(-1px);}
      .fkb-tile.on{border-color:#e50914;background:rgba(229,9,20,0.14);box-shadow:0 0 0 1px #e50914;}
      .fkb-tile canvas{width:84px;height:84px;border-radius:10px;background:#0f131c;display:block;}
      .fkb-tile.circle canvas{border-radius:50%;}
      .fkb-tile-lbl{font-size:11px;font-weight:700;color:#e2e8f0;text-align:center;line-height:1.2;}
      .fkb-tile-badge{position:absolute;top:6px;right:6px;width:18px;height:18px;border-radius:50%;background:#16a34a;color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;}
      .fkb-swatches-box{margin-top:12px;padding:10px 12px;border-radius:12px;background:#181d29;border:1px solid rgba(255,255,255,0.08);}
      .fkb-swatches-title{font-size:11.5px;font-weight:700;color:#94a3b8;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.4px;}
      .fkb-swatches{display:flex;flex-wrap:wrap;gap:8px;align-items:center;}
      .fkb-swatch{width:30px;height:30px;border-radius:50%;border:2px solid rgba(255,255,255,0.22);cursor:pointer;position:relative;}
      .fkb-swatch.on{border-color:#ffffff;box-shadow:0 0 0 2px #e50914;transform:scale(1.10);}
      .fkb-toggle-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;align-items:center;}
      .fkb-chip{border:1px solid rgba(255,255,255,0.14);background:#202736;color:#e2e8f0;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;}
      .fkb-chip.on{background:#e50914;border-color:#ff4d58;color:#fff;}
      .fkb-meta-bar{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding:8px 12px;background:#0d1018;border-top:1px solid rgba(255,255,255,0.08);font-size:11.5px;color:#94a3b8;}
      .fkb-status{padding:8px 12px;font-size:12px;font-weight:600;display:none;}
      .fkb-status.ok{display:block;background:rgba(22,163,74,0.16);color:#86efac;}
      .fkb-status.err{display:block;background:rgba(220,38,38,0.18);color:#fca5a5;}
      .fkb-input{width:100%;box-sizing:border-box;background:#0f131c;border:1px solid rgba(255,255,255,0.16);color:#f8fafc;border-radius:10px;padding:9px 11px;font-size:13px;}
    `;
    document.head.appendChild(st);
  }

  function formatBerlinNow() {
    try {
      return new Date().toLocaleString("de-DE", {
        timeZone: "Europe/Berlin",
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      }) + " Uhr (MEZ)";
    } catch (_) {
      return new Date().toISOString();
    }
  }

  // ---------------------------------------------------------------------------
  // 8. INTERAKTIVER BITME AVATAR MANAGER (WebApp, Windows & Studio Manager)
  // ---------------------------------------------------------------------------
  function renderEditor(hostEl, options) {
    injectStylesOnce();
    const opts = options || {};
    const mode = opts.mode || "member"; // member | studio
    let cfg = normalizeConfig(opts.initialConfig || null);
    let savedSnapshot = JSON.stringify(cfg);
    let undoStack = [];
    let redoStack = [];
    let mainTab = "fashion"; // fashion | wardrobe | avatar | render
    let fashionFilter = "all"; // all | sport | street | casual | saved
    let wardrobeCat = "top"; // top | jacket | bottom | dress | shoes | sport | glasses | headwear | watch | backpack | jewelry
    let avatarCat = "archetype"; // archetype | skin | hair | eyes | brows_nose | mouth | beard | details | poses | scenes
    let templatesList = Array.isArray(opts.templates) ? opts.templates.slice() : [];
    let aiCfg = Object.assign({ provider: "none", endpointUrl: "", modelName: "", maskedKey: "" }, opts.aiProviderCfg || {});
    let dirty = false;

    hostEl.innerHTML = `
      <div class="fkb-root">
        <div class="fkb-stage">
          <div class="fkb-topbar">
            <button type="button" class="fkb-pill-btn" id="fkbBtnCancel">Abbrechen</button>
            <div class="fkb-zoom-bar" id="fkbZoomBar"></div>
            <button type="button" class="fkb-pill-btn primary" id="fkbBtnSave">Speichern</button>
          </div>
          <canvas id="fkbMainCanvas" width="512" height="512"></canvas>
          <div class="fkb-stage-bottom">
            <div>
              <button type="button" class="fkb-icon-round" id="fkbBtnUndo" title="Rueckgaengig" aria-label="Rueckgaengig">${ICONS.undo}</button>
              <button type="button" class="fkb-icon-round" id="fkbBtnRedo" title="Wiederholen" aria-label="Wiederholen">${ICONS.redo}</button>
            </div>
            <div>
              <button type="button" class="fkb-pill-btn" id="fkbBtnRandom">Zufall</button>
              <button type="button" class="fkb-pill-btn" id="fkbBtnReset">Standard</button>
              ${mode === "member" ? '<button type="button" class="fkb-pill-btn" id="fkbBtnDelete" style="border-color:rgba(239,68,68,0.55);color:#fca5a5;">Foto nutzen</button>' : ""}
            </div>
          </div>
        </div>
        <div class="fkb-status" id="fkbStatusMsg" role="status"></div>
        <div class="fkb-main-tabs" id="fkbMainTabs"></div>
        <div class="fkb-subcats" id="fkbSubcats"></div>
        <div class="fkb-panel" id="fkbPanel"></div>
        <div class="fkb-meta-bar">
          <span>Engine v${ENGINE_VERSION} · 3D-Look Eigenentwicklung (lizenzfrei, 512x512 Safe-Zone)</span>
          <span id="fkbSourceInfo">Quelle: ${opts.sourceLabel || "Cloud"} · Stand: ${formatBerlinNow()}</span>
        </div>
      </div>
    `;

    const mainCanvas = hostEl.querySelector("#fkbMainCanvas");
    const zoomBar = hostEl.querySelector("#fkbZoomBar");
    const tabsEl = hostEl.querySelector("#fkbMainTabs");
    const subcatsEl = hostEl.querySelector("#fkbSubcats");
    const panelEl = hostEl.querySelector("#fkbPanel");
    const statusEl = hostEl.querySelector("#fkbStatusMsg");
    const btnUndo = hostEl.querySelector("#fkbBtnUndo");
    const btnRedo = hostEl.querySelector("#fkbBtnRedo");
    const btnSave = hostEl.querySelector("#fkbBtnSave");
    const btnCancel = hostEl.querySelector("#fkbBtnCancel");
    const btnRandom = hostEl.querySelector("#fkbBtnRandom");
    const btnReset = hostEl.querySelector("#fkbBtnReset");
    const btnDelete = hostEl.querySelector("#fkbBtnDelete");

    function setStatus(msg, isErr) {
      if (!statusEl) return;
      if (!msg) {
        statusEl.className = "fkb-status";
        statusEl.textContent = "";
        return;
      }
      statusEl.className = "fkb-status " + (isErr ? "err" : "ok");
      statusEl.textContent = msg;
    }

    function commitChange(mutator) {
      undoStack.push(cloneConfig(cfg));
      if (undoStack.length > 40) undoStack.shift();
      redoStack = [];
      mutator(cfg);
      dirty = JSON.stringify(cfg) !== savedSnapshot;
      redrawMain();
      updateHistoryButtons();
    }

    function redrawMain() {
      drawBitMe(mainCanvas, cfg, { cameraView: cfg.cameraView || "full" });
    }

    function updateHistoryButtons() {
      if (btnUndo) btnUndo.disabled = undoStack.length === 0;
      if (btnRedo) btnRedo.disabled = redoStack.length === 0;
    }

    function renderZoomBar() {
      zoomBar.innerHTML = CAMERA_VIEWS.map(v =>
        `<button type="button" class="fkb-zoom-btn ${cfg.cameraView === v.id ? "on" : ""}" data-zoom="${v.id}">${v.label}</button>`
      ).join("");
      zoomBar.querySelectorAll("[data-zoom]").forEach(b => {
        b.onclick = () => {
          cfg.cameraView = b.dataset.zoom;
          renderZoomBar();
          redrawMain();
        };
      });
    }

    function renderMainTabs() {
      const tabs = [
        { id: "fashion", label: "Fashion", icon: ICONS.fashion },
        { id: "wardrobe", label: "Kleiderschrank", icon: ICONS.wardrobe },
        { id: "avatar", label: "Avatar", icon: ICONS.avatar }
      ];
      if (mode === "studio") {
        tabs.push({ id: "render", label: "Rendersystem", icon: ICONS.render });
      }
      tabsEl.innerHTML = tabs.map(t =>
        `<button type="button" class="fkb-main-tab ${mainTab === t.id ? "on" : ""}" data-tab="${t.id}">${t.icon}<span>${t.label}</span></button>`
      ).join("");
      tabsEl.querySelectorAll("[data-tab]").forEach(b => {
        b.onclick = () => {
          mainTab = b.dataset.tab;
          // Auto-Zoom-Komfort wie im Referenzvideo (Avatar-Kopf zoomt sanft ran, Fashion zeigt Ganzkoerper)
          if (mainTab === "fashion") cfg.cameraView = "full";
          else if (mainTab === "avatar" && (avatarCat === "hair" || avatarCat === "eyes" || avatarCat === "brows_nose" || avatarCat === "mouth" || avatarCat === "beard" || avatarCat === "details" || avatarCat === "skin")) cfg.cameraView = "face";
          renderZoomBar();
          renderMainTabs();
          renderSubcatsAndPanel();
          redrawMain();
        };
      });
    }

    function makeTileElement(label, isSelected, previewPatch, previewCamera, isCircle, onClick) {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "fkb-tile" + (isSelected ? " on" : "") + (isCircle ? " circle" : "");
      const cv = document.createElement("canvas");
      cv.width = 128;
      cv.height = 128;
      const previewCfg = Object.assign(cloneConfig(cfg), previewPatch || {});
      drawBitMe(cv, previewCfg, {
        cameraView: previewCamera || "full",
        overrideBg: (previewPatch && previewPatch.bgStyle) ? previewPatch.bgStyle : "gradient_slate"
      });
      tile.appendChild(cv);
      const lbl = document.createElement("span");
      lbl.className = "fkb-tile-lbl";
      lbl.textContent = label;
      tile.appendChild(lbl);
      if (isSelected) {
        const badge = document.createElement("span");
        badge.className = "fkb-tile-badge";
        badge.textContent = "OK";
        badge.style.fontSize = "9px";
        tile.appendChild(badge);
      }
      tile.onclick = onClick;
      return tile;
    }

    function appendSwatchSection(container, title, list, activeHex, onPick) {
      const box = document.createElement("div");
      box.className = "fkb-swatches-box";
      box.innerHTML = `<div class="fkb-swatches-title">${title}</div><div class="fkb-swatches"></div>`;
      const row = box.querySelector(".fkb-swatches");
      list.forEach(item => {
        const b = document.createElement("button");
        b.type = "button";
        const sel = String(activeHex || "").toLowerCase() === String(item.hex || "").toLowerCase();
        b.className = "fkb-swatch" + (sel ? " on" : "");
        b.title = item.label;
        b.style.background = item.hex || "linear-gradient(135deg,#1e293b 45%,#ef4444 50%,#1e293b 55%)";
        b.onclick = () => onPick(item.hex);
        row.appendChild(b);
      });
      container.appendChild(box);
      return box;
    }

    function renderSubcatsAndPanel() {
      panelEl.innerHTML = "";
      if (mainTab === "fashion") {
        const subs = [
          { id: "all", label: "Alle Styles" },
          { id: "sport", label: "Sport & Fitness" },
          { id: "street", label: "Streetwear" },
          { id: "casual", label: "Casual & Smart" },
          { id: "saved", label: `Meine Outfits (${(cfg.savedOutfits || []).length})` }
        ];
        if (templatesList.length > 0) subs.push({ id: "cloud", label: `Studio-Vorlagen (${templatesList.length})` });
        subcatsEl.innerHTML = subs.map(s =>
          `<button type="button" class="fkb-subcat ${fashionFilter === s.id ? "on" : ""}" data-sub="${s.id}">${s.label}</button>`
        ).join("");
        subcatsEl.querySelectorAll("[data-sub]").forEach(b => {
          b.onclick = () => { fashionFilter = b.dataset.sub; renderSubcatsAndPanel(); };
        });
        renderFashionPanel();
        return;
      }

      if (mainTab === "wardrobe") {
        const subs = [
          { id: "top", label: "Oberteil", icon: ICONS.top, cam: "upper" },
          { id: "jacket", label: "Jacke", icon: ICONS.jacket, cam: "upper" },
          { id: "bottom", label: "Hose", icon: ICONS.pants, cam: "lower" },
          { id: "dress", label: "Rock/Kleid", icon: ICONS.dress, cam: "full" },
          { id: "shoes", label: "Schuhe", icon: ICONS.shoes, cam: "shoes" },
          { id: "sport", label: "Sport-Outfit", icon: ICONS.spark, cam: "full" },
          { id: "glasses", label: "Brille", icon: ICONS.glasses, cam: "face" },
          { id: "headwear", label: "Hut", icon: ICONS.hat, cam: "face" },
          { id: "watch", label: "Uhr", icon: ICONS.watch, cam: "upper" },
          { id: "backpack", label: "Rucksack", icon: ICONS.backpack, cam: "upper" },
          { id: "jewelry", label: "Schmuck", icon: ICONS.jewelry, cam: "face" }
        ];
        subcatsEl.innerHTML = subs.map(s =>
          `<button type="button" class="fkb-subcat ${wardrobeCat === s.id ? "on" : ""}" data-sub="${s.id}" data-cam="${s.cam}">${s.icon}<span>${s.label}</span></button>`
        ).join("");
        subcatsEl.querySelectorAll("[data-sub]").forEach(b => {
          b.onclick = () => {
            wardrobeCat = b.dataset.sub;
            if (b.dataset.cam === "face" || b.dataset.cam === "upper" || b.dataset.cam === "full") {
              cfg.cameraView = b.dataset.cam;
              renderZoomBar();
              redrawMain();
            }
            renderSubcatsAndPanel();
          };
        });
        renderWardrobePanel();
        return;
      }

      if (mainTab === "avatar") {
        const subs = [
          { id: "archetype", label: "Figur m1-f6", cam: "full" },
          { id: "skin", label: "Hautton", cam: "face" },
          { id: "hair", label: "Haare", cam: "face" },
          { id: "eyes", label: "Augen", cam: "face" },
          { id: "brows_nose", label: "Brauen & Nase", cam: "face" },
          { id: "mouth", label: "Mund", cam: "face" },
          { id: "beard", label: "Bart", cam: "face" },
          { id: "details", label: "Details", cam: "face" },
          { id: "poses", label: "Posen & Selfie", cam: "full" },
          { id: "scenes", label: "Szenerie", cam: "full" }
        ];
        subcatsEl.innerHTML = subs.map(s =>
          `<button type="button" class="fkb-subcat ${avatarCat === s.id ? "on" : ""}" data-sub="${s.id}" data-cam="${s.cam}">${s.label}</button>`
        ).join("");
        subcatsEl.querySelectorAll("[data-sub]").forEach(b => {
          b.onclick = () => {
            avatarCat = b.dataset.sub;
            cfg.cameraView = b.dataset.cam || "full";
            renderZoomBar();
            redrawMain();
            renderSubcatsAndPanel();
          };
        });
        renderAvatarPanel();
        return;
      }

      // Studio Rendersystem Tab
      subcatsEl.innerHTML = `<span class="fkb-subcat on">${ICONS.render}<span>Prompt-Rendersystem, PNG/GIF89a & KI-Anbieter</span></span>`;
      renderStudioRenderPanel();
    }

    function renderFashionPanel() {
      // Speichern-Zeile fuer eigene Outfits
      const saveRow = document.createElement("div");
      saveRow.className = "fkb-swatches-box";
      saveRow.style.marginTop = "0";
      saveRow.style.marginBottom = "12px";
      saveRow.innerHTML = `
        <div style="display:flex;gap:8px;align-items:center;">
          <input type="text" class="fkb-input" id="fkbOutfitNameInput" placeholder="Aktuelles Outfit benennen (z. B. Gym Favorit)...">
          <button type="button" class="fkb-pill-btn primary" id="fkbBtnSaveOutfit" style="white-space:nowrap;">Outfit sichern</button>
        </div>
      `;
      panelEl.appendChild(saveRow);
      saveRow.querySelector("#fkbBtnSaveOutfit").onclick = () => {
        const inp = saveRow.querySelector("#fkbOutfitNameInput");
        const name = String(inp.value || "").trim() || ("Mein Outfit " + ((cfg.savedOutfits || []).length + 1));
        const outfitPatch = {
          topStyle: cfg.topStyle, topColor: cfg.topColor,
          jacketStyle: cfg.jacketStyle, jacketColor: cfg.jacketColor,
          bottomStyle: cfg.bottomStyle, bottomColor: cfg.bottomColor,
          shoesStyle: cfg.shoesStyle, shoesColor: cfg.shoesColor,
          glassesStyle: cfg.glassesStyle, glassesColor: cfg.glassesColor, glassesTinted: cfg.glassesTinted,
          headwear: cfg.headwear, headwearColor: cfg.headwearColor,
          watchSide: cfg.watchSide, watchColor: cfg.watchColor,
          hasBackpack: cfg.hasBackpack, backpackColor: cfg.backpackColor,
          jewelry: cfg.jewelry
        };
        commitChange(c => {
          c.savedOutfits = [{ id: "uo_" + Date.now(), name, patch: outfitPatch }].concat(c.savedOutfits || []).slice(0, 20);
        });
        inp.value = "";
        setStatus(`Outfit „${name}“ in deiner Garderobe vorgemerkt (zum dauerhaften Sichern oben auf Speichern klicken).`, false);
        renderSubcatsAndPanel();
      };

      const grid = document.createElement("div");
      grid.className = "fkb-grid";

      if (fashionFilter === "saved") {
        const list = cfg.savedOutfits || [];
        if (!list.length) {
          panelEl.innerHTML += `<div style="padding:16px;color:#94a3b8;font-size:13px;">Noch keine eigenen Outfits gespeichert. Kombiniere Teile im Kleiderschrank und sichere sie oben mit Namen.</div>`;
          return;
        }
        list.forEach(item => {
          const tile = makeTileElement(item.name, false, item.patch, "full", false, () => {
            commitChange(c => Object.assign(c, item.patch));
            setStatus(`Eigenes Outfit „${item.name}“ geladen.`, false);
            renderSubcatsAndPanel();
          });
          const del = document.createElement("button");
          del.type = "button";
          del.textContent = "X";
          del.title = "Entfernen";
          del.style.cssText = "position:absolute;top:5px;left:5px;width:20px;height:20px;border-radius:50%;border:none;background:rgba(220,38,38,0.85);color:#fff;font-size:10px;font-weight:800;cursor:pointer;";
          del.onclick = ev => {
            ev.stopPropagation();
            commitChange(c => { c.savedOutfits = (c.savedOutfits || []).filter(x => x.id !== item.id); });
            renderSubcatsAndPanel();
          };
          tile.appendChild(del);
          grid.appendChild(tile);
        });
      } else if (fashionFilter === "cloud") {
        templatesList.forEach(tpl => {
          const tCfg = normalizeConfig(tpl.config || {});
          const tile = makeTileElement(tpl.name || "Studio-Vorlage", false, tCfg, "full", false, () => {
            commitChange(c => Object.assign(c, tCfg, { savedOutfits: c.savedOutfits }));
            setStatus(`Studio-Vorlage „${tpl.name || "Vorlage"}“ uebernommen.`, false);
            renderSubcatsAndPanel();
          });
          if (mode === "studio" && typeof opts.onDeleteTemplate === "function") {
            const del = document.createElement("button");
            del.type = "button";
            del.textContent = "X";
            del.style.cssText = "position:absolute;top:5px;left:5px;width:20px;height:20px;border-radius:50%;border:none;background:rgba(220,38,38,0.85);color:#fff;font-size:10px;font-weight:800;cursor:pointer;";
            del.onclick = async ev => {
              ev.stopPropagation();
              await opts.onDeleteTemplate(tpl.id);
              templatesList = templatesList.filter(x => x.id !== tpl.id);
              renderSubcatsAndPanel();
            };
            tile.appendChild(del);
          }
          grid.appendChild(tile);
        });
      } else {
        const items = FASHION_OUTFITS.filter(o => fashionFilter === "all" || o.group === fashionFilter);
        items.forEach(o => {
          const isMatch = o.patch.topStyle === cfg.topStyle && o.patch.jacketStyle === cfg.jacketStyle && o.patch.bottomStyle === cfg.bottomStyle;
          grid.appendChild(makeTileElement(o.label, isMatch, o.patch, "full", false, () => {
            commitChange(c => Object.assign(c, o.patch));
            setStatus(`Style „${o.label}“ angewendet.`, false);
            renderSubcatsAndPanel();
          }));
        });
      }
      panelEl.appendChild(grid);
    }

    function renderWardrobePanel() {
      const grid = document.createElement("div");
      grid.className = "fkb-grid";

      if (wardrobeCat === "top") {
        TOP_STYLES.forEach(item => {
          grid.appendChild(makeTileElement(item.label, cfg.topStyle === item.id, { topStyle: item.id, jacketStyle: "none" }, "upper", false, () => {
            commitChange(c => { c.topStyle = item.id; if (c.bottomStyle === "sport_dress" || c.bottomStyle === "casual_dress") c.bottomStyle = "jeans"; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        appendSwatchSection(panelEl, "Oberteil-Farbe", CLOTHING_COLORS, cfg.topColor, hex => {
          commitChange(c => { c.topColor = hex; });
          renderSubcatsAndPanel();
        });
        return;
      }

      if (wardrobeCat === "jacket") {
        JACKET_STYLES.forEach(item => {
          grid.appendChild(makeTileElement(item.label, cfg.jacketStyle === item.id, { jacketStyle: item.id }, "upper", false, () => {
            commitChange(c => { c.jacketStyle = item.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        appendSwatchSection(panelEl, "Jacken-Farbe", CLOTHING_COLORS, cfg.jacketColor, hex => {
          commitChange(c => { c.jacketColor = hex; });
          renderSubcatsAndPanel();
        });
        return;
      }

      if (wardrobeCat === "bottom") {
        BOTTOM_STYLES.filter(b => b.id !== "pleated_skirt" && b.id !== "sport_dress" && b.id !== "casual_dress").forEach(item => {
          grid.appendChild(makeTileElement(item.label, cfg.bottomStyle === item.id, { bottomStyle: item.id }, "lower", false, () => {
            commitChange(c => { c.bottomStyle = item.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        appendSwatchSection(panelEl, "Hosen-Farbe", CLOTHING_COLORS, cfg.bottomColor, hex => {
          commitChange(c => { c.bottomColor = hex; });
          renderSubcatsAndPanel();
        });
        return;
      }

      if (wardrobeCat === "dress") {
        BOTTOM_STYLES.filter(b => b.id === "pleated_skirt" || b.id === "sport_dress" || b.id === "casual_dress" || b.id === "leggings").forEach(item => {
          grid.appendChild(makeTileElement(item.label, cfg.bottomStyle === item.id, { bottomStyle: item.id, jacketStyle: "none" }, "full", false, () => {
            commitChange(c => { c.bottomStyle = item.id; if (item.id.includes("dress")) c.jacketStyle = "none"; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        appendSwatchSection(panelEl, "Rock / Kleid Farbe", CLOTHING_COLORS, cfg.bottomColor, hex => {
          commitChange(c => { c.bottomColor = hex; });
          renderSubcatsAndPanel();
        });
        return;
      }

      if (wardrobeCat === "shoes") {
        SHOE_STYLES.forEach(item => {
          grid.appendChild(makeTileElement(item.label, cfg.shoesStyle === item.id, { shoesStyle: item.id }, "shoes", false, () => {
            commitChange(c => { c.shoesStyle = item.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        appendSwatchSection(panelEl, "Schuh-Farbe", CLOTHING_COLORS, cfg.shoesColor, hex => {
          commitChange(c => { c.shoesColor = hex; });
          renderSubcatsAndPanel();
        });
        return;
      }

      if (wardrobeCat === "sport") {
        FASHION_OUTFITS.filter(o => o.group === "sport").forEach(o => {
          const isMatch = o.patch.topStyle === cfg.topStyle && o.patch.bottomStyle === cfg.bottomStyle;
          grid.appendChild(makeTileElement(o.label, isMatch, o.patch, "full", false, () => {
            commitChange(c => Object.assign(c, o.patch));
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        return;
      }

      if (wardrobeCat === "glasses") {
        GLASSES_STYLES.forEach(item => {
          grid.appendChild(makeTileElement(item.label, cfg.glassesStyle === item.id, { glassesStyle: item.id }, "face", false, () => {
            commitChange(c => { c.glassesStyle = item.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        const sw = appendSwatchSection(panelEl, "Brillen-Farbe & Toenung", ACC_COLORS, cfg.glassesColor, hex => {
          commitChange(c => { c.glassesColor = hex; if (c.glassesStyle === "none") c.glassesStyle = "wayfarer"; });
          renderSubcatsAndPanel();
        });
        const tRow = document.createElement("div");
        tRow.className = "fkb-toggle-row";
        tRow.innerHTML = `
          <button type="button" class="fkb-chip ${!cfg.glassesTinted ? "on" : ""}" data-tint="0">Klare Glaeser (ohne Toenung)</button>
          <button type="button" class="fkb-chip ${cfg.glassesTinted ? "on" : ""}" data-tint="1">Sonnenbrille (mit Toenung)</button>
        `;
        tRow.querySelectorAll("[data-tint]").forEach(b => {
          b.onclick = () => {
            commitChange(c => { c.glassesTinted = b.dataset.tint === "1"; if (c.glassesStyle === "none") c.glassesStyle = "wayfarer"; });
            renderSubcatsAndPanel();
          };
        });
        sw.appendChild(tRow);
        return;
      }

      if (wardrobeCat === "headwear") {
        HEADWEAR_STYLES.forEach(item => {
          grid.appendChild(makeTileElement(item.label, cfg.headwear === item.id, { headwear: item.id }, "face", false, () => {
            commitChange(c => { c.headwear = item.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        appendSwatchSection(panelEl, "Kopfbedeckung-Farbe", ACC_COLORS, cfg.headwearColor, hex => {
          commitChange(c => { c.headwearColor = hex; if (c.headwear === "none") c.headwear = "cap"; });
          renderSubcatsAndPanel();
        });
        return;
      }

      if (wardrobeCat === "watch") {
        WATCH_SIDES.forEach(item => {
          grid.appendChild(makeTileElement(item.label, cfg.watchSide === item.id, { watchSide: item.id }, "upper", false, () => {
            commitChange(c => { c.watchSide = item.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        appendSwatchSection(panelEl, "Uhr-Farbe", ACC_COLORS, cfg.watchColor, hex => {
          commitChange(c => { c.watchColor = hex; if (c.watchSide === "none") c.watchSide = "left"; });
          renderSubcatsAndPanel();
        });
        return;
      }

      if (wardrobeCat === "backpack") {
        [
          { id: false, label: "Ohne Rucksack" },
          { id: true, label: "Mit Rucksack" }
        ].forEach(item => {
          grid.appendChild(makeTileElement(item.label, Boolean(cfg.hasBackpack) === item.id, { hasBackpack: item.id }, "upper", false, () => {
            commitChange(c => { c.hasBackpack = item.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        appendSwatchSection(panelEl, "Rucksack-Farbe", ACC_COLORS, cfg.backpackColor, hex => {
          commitChange(c => { c.backpackColor = hex; c.hasBackpack = true; });
          renderSubcatsAndPanel();
        });
        return;
      }

      if (wardrobeCat === "jewelry") {
        JEWELRY_STYLES.forEach(item => {
          grid.appendChild(makeTileElement(item.label, cfg.jewelry === item.id, { jewelry: item.id }, "upper", false, () => {
            commitChange(c => { c.jewelry = item.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
      }
    }

    function renderAvatarPanel() {
      const grid = document.createElement("div");
      grid.className = "fkb-grid";

      if (avatarCat === "archetype") {
        ARCHETYPES.forEach(a => {
          grid.appendChild(makeTileElement(a.label, cfg.archetype === a.id, {
            archetype: a.id, gender: a.gender, bodyShape: a.bodyShape, heightScale: a.heightScale,
            skinTone: a.skinTone, hairStyle: a.hairStyle, hairColor: a.hairColor, eyebrowStyle: a.eyebrowStyle,
            mouthStyle: a.mouthStyle, beardStyle: a.beardStyle
          }, "full", false, () => {
            commitChange(c => {
              c.archetype = a.id; c.gender = a.gender; c.bodyShape = a.bodyShape; c.heightScale = a.heightScale;
              c.skinTone = a.skinTone; c.hairStyle = a.hairStyle; c.hairColor = a.hairColor;
              c.eyebrowStyle = a.eyebrowStyle; c.mouthStyle = a.mouthStyle; c.beardStyle = a.beardStyle;
            });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        const bodyBox = document.createElement("div");
        bodyBox.className = "fkb-swatches-box";
        bodyBox.innerHTML = `
          <div class="fkb-swatches-title">Koerperform &amp; Groesse (Community-Karte bleibt einheitlich gross)</div>
          <div class="fkb-toggle-row" id="fkbShapeRow"></div>
          <div style="margin-top:10px;display:flex;align-items:center;gap:10px;font-size:12px;">
            <span>Groesse:</span>
            <input type="range" id="fkbHeightRange" min="92" max="108" value="${Math.round((cfg.heightScale || 1) * 100)}" style="flex:1;">
            <strong id="fkbHeightVal">${Math.round((cfg.heightScale || 1) * 100)} %</strong>
          </div>
        `;
        const sRow = bodyBox.querySelector("#fkbShapeRow");
        BODY_SHAPES.forEach(bs => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "fkb-chip" + (cfg.bodyShape === bs.id ? " on" : "");
          b.textContent = bs.label;
          b.onclick = () => { commitChange(c => { c.bodyShape = bs.id; }); renderSubcatsAndPanel(); };
          sRow.appendChild(b);
        });
        const range = bodyBox.querySelector("#fkbHeightRange");
        range.oninput = () => {
          const val = Number(range.value) / 100;
          bodyBox.querySelector("#fkbHeightVal").textContent = range.value + " %";
          commitChange(c => { c.heightScale = val; });
        };
        panelEl.appendChild(bodyBox);
        return;
      }

      if (avatarCat === "skin") {
        SKIN_TONES.forEach(st => {
          grid.appendChild(makeTileElement(st.label, cfg.skinTone.toLowerCase() === st.hex.toLowerCase(), { skinTone: st.hex }, "face", true, () => {
            commitChange(c => { c.skinTone = st.hex; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        return;
      }

      if (avatarCat === "hair") {
        HAIR_STYLES.forEach(hs => {
          grid.appendChild(makeTileElement(hs.label, cfg.hairStyle === hs.id, { hairStyle: hs.id, headwear: "none" }, "face", false, () => {
            commitChange(c => { c.hairStyle = hs.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        appendSwatchSection(panelEl, "Haarfarbe", HAIR_COLORS, cfg.hairColor, hex => {
          commitChange(c => { c.hairColor = hex; });
          renderSubcatsAndPanel();
        });
        appendSwatchSection(panelEl, "Straehnen (optional)", HIGHLIGHT_COLORS, cfg.hairHighlightColor, hex => {
          commitChange(c => { c.hairHighlightColor = hex; });
          renderSubcatsAndPanel();
        });
        return;
      }

      if (avatarCat === "eyes") {
        EYE_STYLES.forEach(es => {
          grid.appendChild(makeTileElement(es.label, cfg.eyeStyle === es.id, { eyeStyle: es.id, glassesStyle: "none" }, "face", false, () => {
            commitChange(c => { c.eyeStyle = es.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        appendSwatchSection(panelEl, "Augenfarbe", EYE_COLORS, cfg.eyeColor, hex => {
          commitChange(c => { c.eyeColor = hex; });
          renderSubcatsAndPanel();
        });
        return;
      }

      if (avatarCat === "brows_nose") {
        EYEBROW_STYLES.forEach(eb => {
          grid.appendChild(makeTileElement("Braue: " + eb.label, cfg.eyebrowStyle === eb.id, { eyebrowStyle: eb.id, glassesStyle: "none" }, "face", false, () => {
            commitChange(c => { c.eyebrowStyle = eb.id; });
            renderSubcatsAndPanel();
          }));
        });
        NOSE_STYLES.forEach(ns => {
          grid.appendChild(makeTileElement("Nase: " + ns.label, cfg.noseStyle === ns.id, { noseStyle: ns.id }, "face", false, () => {
            commitChange(c => { c.noseStyle = ns.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        return;
      }

      if (avatarCat === "mouth") {
        MOUTH_STYLES.forEach(ms => {
          grid.appendChild(makeTileElement(ms.label, cfg.mouthStyle === ms.id, { mouthStyle: ms.id }, "face", false, () => {
            commitChange(c => { c.mouthStyle = ms.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        return;
      }

      if (avatarCat === "beard") {
        BEARD_STYLES.forEach(bs => {
          grid.appendChild(makeTileElement(bs.label, cfg.beardStyle === bs.id, { beardStyle: bs.id }, "face", false, () => {
            commitChange(c => { c.beardStyle = bs.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        appendSwatchSection(panelEl, "Bartfarbe", HAIR_COLORS.slice(0, 11), cfg.beardColor, hex => {
          commitChange(c => { c.beardColor = hex; });
          renderSubcatsAndPanel();
        });
        return;
      }

      if (avatarCat === "details") {
        const detBox = document.createElement("div");
        detBox.className = "fkb-swatches-box";
        detBox.style.marginTop = "0";
        detBox.innerHTML = `
          <div class="fkb-swatches-title">Gesichts-Details (optional)</div>
          <div class="fkb-toggle-row">
            <button type="button" class="fkb-chip ${cfg.hasFreckles ? "on" : ""}" id="fkbBtnFreckles">Sommersprossen: ${cfg.hasFreckles ? "An" : "Aus"}</button>
            <button type="button" class="fkb-chip ${cfg.hasWrinkles ? "on" : ""}" id="fkbBtnWrinkles">Charakter-Falten: ${cfg.hasWrinkles ? "An" : "Aus"}</button>
          </div>
        `;
        detBox.querySelector("#fkbBtnFreckles").onclick = () => { commitChange(c => { c.hasFreckles = !c.hasFreckles; }); renderSubcatsAndPanel(); };
        detBox.querySelector("#fkbBtnWrinkles").onclick = () => { commitChange(c => { c.hasWrinkles = !c.hasWrinkles; }); renderSubcatsAndPanel(); };
        panelEl.appendChild(detBox);
        return;
      }

      if (avatarCat === "poses") {
        // Runde Selfie- & Posen-Kacheln wie im Referenzvideo!
        POSES.forEach(ps => {
          grid.appendChild(makeTileElement(ps.label, cfg.pose === ps.id, { pose: ps.id }, ps.id === "selfie" ? "selfie" : "full", ps.id === "selfie", () => {
            commitChange(c => {
              c.pose = ps.id;
              if (ps.id === "selfie") c.cameraView = "selfie";
            });
            renderZoomBar();
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        return;
      }

      if (avatarCat === "scenes") {
        SCENES.forEach(sc => {
          grid.appendChild(makeTileElement(sc.label, cfg.bgStyle === sc.id, { bgStyle: sc.id }, "full", false, () => {
            commitChange(c => { c.bgStyle = sc.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
      }
    }

    function renderStudioRenderPanel() {
      panelEl.innerHTML = `
        <div class="fkb-swatches-box" style="margin-top:0;">
          <div class="fkb-swatches-title">Prompt-Rendersystem (Asset per Beschreibung erzeugen &amp; in Vorschau pruefen)</div>
          <div style="display:flex;gap:8px;margin-bottom:8px;">
            <input type="text" class="fkb-input" id="fkbPromptInput" placeholder="z. B. Athletin mit Zopf, gelbe Sonnenbrille, Trainingsjacke, Strand, Selfie" value="${(cfg.promptUsed || "").replace(/"/g, "&quot;")}">
            <button type="button" class="fkb-pill-btn primary" id="fkbBtnRunPrompt" style="white-space:nowrap;">Rendern</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px;">
            <span style="font-size:12px;color:#94a3b8;">Ausgabeformat:</span>
            <button type="button" class="fkb-chip ${cfg.outputFormat !== "gif" ? "on" : ""}" data-fmt="png">PNG (512x512)</button>
            <button type="button" class="fkb-chip ${cfg.outputFormat === "gif" ? "on" : ""}" data-fmt="gif">Animiertes GIF89a</button>
          </div>
          <div style="margin-top:10px;display:flex;gap:8px;align-items:center;">
            <input type="text" class="fkb-input" id="fkbTemplateName" placeholder="Vorlagen-Name fuer Studio-Bibliothek (bitme_templates)...">
          </div>
        </div>
        <div class="fkb-swatches-box">
          <div class="fkb-swatches-title">Optionaler externer KI-Render-Anbieter</div>
          <div style="font-size:12px;color:#fbbf24;margin-bottom:8px;">Status: Bereit, Live-Verbindung braucht Einrichtung (keine Keys im Repo, kein Fake-Render).</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;">
            <input type="text" class="fkb-input" id="fkbAiProvider" placeholder="Anbieter (z. B. Vertex / OpenAI)" value="${(aiCfg.provider || "").replace(/"/g, "&quot;")}">
            <input type="text" class="fkb-input" id="fkbAiModel" placeholder="Modell-ID" value="${(aiCfg.modelName || "").replace(/"/g, "&quot;")}">
            <input type="password" class="fkb-input" id="fkbAiKey" placeholder="API-Key (wird maskiert gespeichert)">
          </div>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;">
            <button type="button" class="fkb-pill-btn" id="fkbBtnSaveAi">Anbieter-Setup speichern</button>
          </div>
        </div>
      `;
      panelEl.querySelector("#fkbBtnRunPrompt").onclick = () => {
        const txt = panelEl.querySelector("#fkbPromptInput").value;
        commitChange(c => Object.assign(c, parsePromptToConfig(txt, c)));
        renderZoomBar();
        setStatus("Prompt gerendert – bitte Vorschau pruefen und bei Zufriedenheit oben auf Speichern klicken.", false);
      };
      panelEl.querySelectorAll("[data-fmt]").forEach(b => {
        b.onclick = () => { commitChange(c => { c.outputFormat = b.dataset.fmt; }); renderStudioRenderPanel(); };
      });
      panelEl.querySelector("#fkbBtnSaveAi").onclick = async () => {
        if (typeof opts.onSaveAiProvider !== "function") return;
        const prov = panelEl.querySelector("#fkbAiProvider").value.trim();
        const mod = panelEl.querySelector("#fkbAiModel").value.trim();
        const rawKey = panelEl.querySelector("#fkbAiKey").value.trim();
        const masked = rawKey ? ("****" + rawKey.slice(-4)) : (aiCfg.maskedKey || "");
        aiCfg = await opts.onSaveAiProvider({ provider: prov, modelName: mod, maskedKey: masked, status: "Bereit, Live-Verbindung braucht Einrichtung" });
        setStatus("KI-Anbieter-Setup maskiert gespeichert (Bereit, Live-Verbindung braucht Einrichtung).", false);
      };
    }

    // Globale Aktionen
    btnUndo.onclick = () => {
      if (!undoStack.length) return;
      redoStack.push(cloneConfig(cfg));
      cfg = undoStack.pop();
      dirty = JSON.stringify(cfg) !== savedSnapshot;
      renderZoomBar();
      renderSubcatsAndPanel();
      redrawMain();
      updateHistoryButtons();
    };

    btnRedo.onclick = () => {
      if (!redoStack.length) return;
      undoStack.push(cloneConfig(cfg));
      cfg = redoStack.pop();
      dirty = JSON.stringify(cfg) !== savedSnapshot;
      renderZoomBar();
      renderSubcatsAndPanel();
      redrawMain();
      updateHistoryButtons();
    };

    btnRandom.onclick = () => {
      const pick = arr => arr[Math.floor(Math.random() * arr.length)];
      const arch = pick(ARCHETYPES);
      const outf = pick(FASHION_OUTFITS);
      commitChange(c => {
        Object.assign(c, {
          archetype: arch.id, gender: arch.gender, bodyShape: arch.bodyShape,
          skinTone: pick(SKIN_TONES).hex,
          hairStyle: pick(HAIR_STYLES).id, hairColor: pick(HAIR_COLORS).hex,
          hairHighlightColor: Math.random() > 0.7 ? pick(HIGHLIGHT_COLORS).hex : "",
          eyeStyle: pick(EYE_STYLES).id, eyeColor: pick(EYE_COLORS).hex,
          mouthStyle: pick(MOUTH_STYLES).id,
          beardStyle: arch.gender === "m" ? pick(BEARD_STYLES).id : "none",
          pose: pick(POSES).id,
          bgStyle: pick(SCENES.filter(s => s.id !== "transparent")).id
        }, outf.patch);
      });
      renderSubcatsAndPanel();
      setStatus("Zufalls-Look erstellt.", false);
    };

    btnReset.onclick = () => {
      commitChange(c => {
        const keepOutfits = c.savedOutfits || [];
        Object.assign(c, defaultConfig(), { savedOutfits: keepOutfits });
      });
      renderZoomBar();
      renderSubcatsAndPanel();
      setStatus("Auf FitnessKind-Standard zurueckgesetzt.", false);
    };

    if (btnDelete && typeof opts.onDeleteBitMe === "function") {
      btnDelete.onclick = async () => {
        if (!window.confirm("BitMe wirklich entfernen und wieder dein normales Profilfoto verwenden?")) return;
        btnDelete.disabled = true;
        try {
          await opts.onDeleteBitMe();
          dirty = false;
          setStatus("BitMe entfernt – dein normales Profilfoto bleibt aktiv.", false);
        } catch (err) {
          setStatus("Fehler beim Entfernen: " + (err && err.message ? err.message : String(err)), true);
        } finally {
          btnDelete.disabled = false;
        }
      };
    }

    function requestCancel() {
      if (dirty && !window.confirm("Du hast ungespeicherte Aenderungen am BitMe. Wirklich verwerfen?")) {
        return false;
      }
      if (typeof opts.onCancel === "function") opts.onCancel();
      return true;
    }
    btnCancel.onclick = requestCancel;

    btnSave.onclick = async () => {
      if (typeof opts.onSave !== "function") return;
      btnSave.disabled = true;
      btnSave.textContent = "Rendert…";
      setStatus("Rendere einheitliche 512x512 Cloud-Datei…", false);
      try {
        cfg.version = Math.max(3, (Number(cfg.version) || 2) + 1);
        cfg.updatedAt = Date.now();
        const rendered = cfg.outputFormat === "gif" ? await renderToGifBlob(cfg) : await renderToPngBlob(cfg);
        const tplNameInp = hostEl.querySelector("#fkbTemplateName");
        const tplName = (tplNameInp && tplNameInp.value.trim()) || ("BitMe Style " + formatBerlinNow());
        await opts.onSave({
          config: toCloudProfile(cfg),
          blob: rendered.blob,
          ext: rendered.ext,
          previewDataUrl: rendered.dataUrl,
          templateName: tplName
        });
        savedSnapshot = JSON.stringify(cfg);
        dirty = false;
        const srcEl = hostEl.querySelector("#fkbSourceInfo");
        if (srcEl) srcEl.textContent = `Quelle: ${opts.sourceLabel || "Cloud"} · Gespeichert: ${formatBerlinNow()}`;
        setStatus("BitMe erfolgreich gerendert & in der Cloud gespeichert!", false);
      } catch (err) {
        setStatus("Speichern fehlgeschlagen: " + (err && err.message ? err.message : String(err)), true);
      } finally {
        btnSave.disabled = false;
        btnSave.textContent = "Speichern";
      }
    };

    // Initial render
    renderZoomBar();
    renderMainTabs();
    renderSubcatsAndPanel();
    redrawMain();
    updateHistoryButtons();

    return {
      hasUnsavedChanges: () => dirty,
      requestCancel,
      setConfig: nextCfg => {
        cfg = normalizeConfig(nextCfg);
        savedSnapshot = JSON.stringify(cfg);
        undoStack = [];
        redoStack = [];
        dirty = false;
        renderZoomBar();
        renderSubcatsAndPanel();
        redrawMain();
        updateHistoryButtons();
      },
      setTemplates: nextList => {
        templatesList = Array.isArray(nextList) ? nextList.slice() : [];
        if (mainTab === "fashion") renderSubcatsAndPanel();
      }
    };
  }

  global.FKBitMe = {
    ENGINE_VERSION,
    CANVAS_SIZE,
    ARCHETYPES,
    SKIN_TONES,
    HAIR_STYLES,
    HAIR_COLORS,
    HIGHLIGHT_COLORS,
    FASHION_OUTFITS,
    POSES,
    SCENES,
    CAMERA_VIEWS,
    defaultConfig,
    normalizeConfig,
    toCloudProfile,
    parsePromptToConfig,
    drawBitMe,
    renderToCanvas,
    renderToPngBlob,
    renderToGifBlob,
    renderEditor
  };
})(typeof window !== "undefined" ? window : globalThis);
