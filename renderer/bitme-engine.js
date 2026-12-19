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

  const ENGINE_VERSION = "3.1.0";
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
    { id: "lean_fit", label: "Definiert" },
    { id: "athletic", label: "Athletisch" },
    { id: "broad", label: "Kraeftig" },
    { id: "curvy", label: "Kurvig" }
  ];

  const FACE_SHAPES = [
    { id: "oval", label: "Oval" },
    { id: "round", label: "Weich Rund" },
    { id: "square", label: "Markant" },
    { id: "heart", label: "Herzform" },
    { id: "diamond", label: "Schmal" }
  ];

  const EAR_STYLES = [
    { id: "standard", label: "Normal" },
    { id: "small", label: "Klein" },
    { id: "large", label: "Gross" },
    { id: "pointed", label: "Spitz" }
  ];

  const EAR_ACCESSORIES = [
    { id: "none", label: "Ohne" },
    { id: "hearing_left", label: "Hoergeraet L" },
    { id: "hearing_right", label: "Hoergeraet R" },
    { id: "hearing_both", label: "Hoergeraet L+R" }
  ];

  const PIERCING_EAR_STYLES = [
    { id: "none", label: "Kein Ohr-Piercing" },
    { id: "stud", label: "Ohrstecker" },
    { id: "ring", label: "Ohr-Ring" },
    { id: "double_ring", label: "Doppel-Ring" },
    { id: "helix", label: "Helix-Cuff" }
  ];

  const PIERCING_NOSE_STYLES = [
    { id: "none", label: "Kein Nasen-Piercing" },
    { id: "stud", label: "Nasen-Stecker" },
    { id: "ring", label: "Nasen-Ring" },
    { id: "septum", label: "Septum" }
  ];

  const PIERCING_BROW_STYLES = [
    { id: "none", label: "Kein Brauen-Piercing" },
    { id: "barbell", label: "Brauen-Stecker" },
    { id: "ring", label: "Brauen-Ring" }
  ];

  const PIERCING_COLORS = [
    { id: "silver", label: "Silber", hex: "#e2e8f0" },
    { id: "gold", label: "Gold", hex: "#f59e0b" },
    { id: "rosegold", label: "Rosegold", hex: "#f4a3a8" },
    { id: "black", label: "Schwarz", hex: "#16181f" },
    { id: "fk_red", label: "FK Akzent", hex: "#cc1818" }
  ];

  const PET_STYLES = [
    { id: "none", label: "Kein Haustier" },
    { id: "dog_puppy", label: "Hund (Welpe)" },
    { id: "cat", label: "Katze" },
    { id: "shiba", label: "Sport-Hund" },
    { id: "bunny", label: "Kaninchen" },
    { id: "parrot", label: "Papagei" }
  ];

  const PET_COLORS = [
    { id: "caramel", label: "Karamell", hex: "#d49a6a" },
    { id: "espresso", label: "Schoko", hex: "#4a3327" },
    { id: "snow", label: "Schneeweiss", hex: "#f1f5f9" },
    { id: "ginger", label: "Fuchsrot", hex: "#c86d32" },
    { id: "slate", label: "Silbergrau", hex: "#64748b" },
    { id: "emerald", label: "Smaragd", hex: "#10b981" }
  ];

  const SELFIE_POSES = [
    { id: "smile_wave", label: "Freundlich", pose: "wave", mouth: "broad_smile", eye: "natural" },
    { id: "peace_wink", label: "Peace & Zwinkern", pose: "peace", mouth: "smile", eye: "wink" },
    { id: "thumbs_grin", label: "Daumen hoch", pose: "thumbs_up", mouth: "broad_smile", eye: "wide" },
    { id: "selfie_classic", label: "Selfie-Hand", pose: "selfie", mouth: "selfie_grin", eye: "natural" },
    { id: "happy_laugh", label: "Lachen", pose: "cheer", mouth: "laugh", eye: "relaxed" },
    { id: "sport_focus", label: "Fokus", pose: "arms_crossed", mouth: "determined", eye: "sport" },
    { id: "cool_smirk", label: "Cool", pose: "stand", mouth: "smirk", eye: "relaxed" },
    { id: "gym_pump", label: "Training", pose: "training", mouth: "broad_smile", eye: "sport" }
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
    { id: "stand", label: "Stehen", group: "stand" },
    { id: "sit", label: "Sitzen", group: "sit" },
    { id: "wave", label: "Winken", group: "stand" },
    { id: "thumbs_up", label: "Daumen hoch", group: "stand" },
    { id: "training", label: "Training", group: "sport" },
    { id: "selfie", label: "Selfie-Pose", group: "selfie" },
    { id: "peace", label: "Peace", group: "selfie" },
    { id: "arms_crossed", label: "Stark", group: "sport" },
    { id: "cheer", label: "Jubel", group: "sport" }
  ];

  const SCENES = [
    { id: "aurora", label: "Nordlicht", group: "place" },
    { id: "cozy_room", label: "Lounge", group: "place" },
    { id: "studio", label: "Fitness-Studio", group: "place" },
    { id: "park", label: "Stadtpark", group: "place" },
    { id: "beach", label: "Strand", group: "place" },
    { id: "city", label: "Skyline", group: "place" },
    { id: "gradient_sky", label: "Pastell-Himmel", group: "gradient" },
    { id: "gradient_sunset", label: "Abendrot", group: "gradient" },
    { id: "gradient_slate", label: "Neutral Edel", group: "gradient" },
    { id: "gradient_crimson", label: "FK Akzent", group: "gradient" },
    { id: "transparent", label: "Transparent", group: "gradient" }
  ];

  const CAMERA_VIEWS = [
    { id: "full", label: "Ganz" },
    { id: "upper", label: "Ober" },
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
      faceShape: "oval",
      earStyle: "standard",
      earAccessory: "none",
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
      piercingEar: "none",
      piercingNose: "none",
      piercingBrow: "none",
      piercingColor: "#e2e8f0",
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
      petStyle: "none",
      petColor: "#d49a6a",
      pose: "stand",
      cameraView: "full",
      bgStyle: "aurora",
      selfiePose: "smile_wave",
      selfieCamera: "face",
      selfieBg: "use_scene",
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
    if (raw.selfie && typeof raw.selfie === "object") Object.assign(flat, raw.selfie);
    const rawCloudModel = (raw.cloudModel && typeof raw.cloudModel === "object") ? Object.assign({}, raw.cloudModel) : null;
    delete flat.face;
    delete flat.layer;
    delete flat.acc;
    delete flat.selfie;
    const out = Object.assign({}, d, flat);
    if (rawCloudModel && (rawCloudModel.spriteFullUrl || rawCloudModel.modelId)) {
      out.cloudModel = rawCloudModel;
    } else if (!out.cloudModel || (!out.cloudModel.spriteFullUrl && !out.cloudModel.modelId)) {
      out.cloudModel = null;
    }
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

  // Kompaktes Cloud-Schema (27-28 Top-Level-Keys, Firestore Rules <= 35 Keys, 100 % verlustfrei Android/Web/Windows)
  function toCloudProfile(raw) {
    const c = normalizeConfig(raw);
    const payload = {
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
        faceShape: c.faceShape || "oval",
        earStyle: c.earStyle || "standard",
        earAccessory: c.earAccessory || "none",
        hairHighlightColor: c.hairHighlightColor || "",
        eyeStyle: c.eyeStyle,
        eyebrowStyle: c.eyebrowStyle,
        noseStyle: c.noseStyle,
        mouthStyle: c.mouthStyle,
        beardStyle: c.beardStyle,
        beardColor: c.beardColor,
        piercingEar: c.piercingEar || "none",
        piercingNose: c.piercingNose || "none",
        piercingBrow: c.piercingBrow || "none",
        piercingColor: c.piercingColor || "#e2e8f0",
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
        jewelry: c.jewelry,
        petStyle: c.petStyle || "none",
        petColor: c.petColor || "#d49a6a"
      },
      selfie: {
        selfiePose: c.selfiePose || "smile_wave",
        selfieCamera: c.selfieCamera || "face",
        selfieBg: c.selfieBg || "use_scene"
      }
    };
    if (c.cloudModel && (c.cloudModel.spriteFullUrl || c.cloudModel.modelId)) {
      payload.cloudModel = {
        modelId: String(c.cloudModel.modelId || ""),
        title: String(c.cloudModel.title || ""),
        spriteFullUrl: String(c.cloudModel.spriteFullUrl || ""),
        spriteHeadUrl: String(c.cloudModel.spriteHeadUrl || ""),
        catalogVersion: String(c.cloudModel.catalogVersion || ""),
        syncedAtBerlin: String(c.cloudModel.syncedAtBerlin || "")
      };
    }
    return payload;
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

    if (bgStyle === "cozy_room") {
      // Warme moderne Studio-Lounge (eigene Illustration)
      const wall = ctx.createLinearGradient(0, 0, 0, S * 0.78);
      wall.addColorStop(0, "#f5d7b0");
      wall.addColorStop(0.55, "#e6b883");
      wall.addColorStop(1, "#c8925b");
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, S, S * 0.78);
      // Warmes Fensterlicht links
      const sun = ctx.createRadialGradient(S * 0.18, S * 0.22, 10, S * 0.22, S * 0.28, S * 0.56);
      sun.addColorStop(0, "rgba(255, 251, 235, 0.62)");
      sun.addColorStop(1, "rgba(255, 251, 235, 0)");
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, S, S * 0.78);
      // Dezente Wandleiste & Teppich-Holzboden
      ctx.fillStyle = "#b07948";
      ctx.fillRect(0, S * 0.74, S, S * 0.04);
      const wood = ctx.createLinearGradient(0, S * 0.78, 0, S);
      wood.addColorStop(0, "#a47148");
      wood.addColorStop(1, "#6f472b");
      ctx.fillStyle = wood;
      ctx.fillRect(0, S * 0.78, S, S * 0.22);
      // Teppich-Akzent
      ctx.fillStyle = "rgba(187, 224, 209, 0.72)";
      ctx.beginPath();
      ctx.roundRect(S * 0.14, S * 0.83, S * 0.72, S * 0.13, 12);
      ctx.fill();
      return;
    }

    if (bgStyle === "gradient_sky") {
      const g = ctx.createLinearGradient(0, 0, S, S);
      g.addColorStop(0, "#dbeafe");
      g.addColorStop(0.5, "#c7d2fe");
      g.addColorStop(1, "#e0e7ff");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
      const glow = ctx.createRadialGradient(S * 0.5, S * 0.28, 12, S * 0.5, S * 0.35, S * 0.55);
      glow.addColorStop(0, "rgba(255,255,255,0.65)");
      glow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, S, S);
      return;
    }

    if (bgStyle === "gradient_sunset") {
      const g = ctx.createLinearGradient(0, 0, S, S);
      g.addColorStop(0, "#3b1d5a");
      g.addColorStop(0.45, "#be4b6a");
      g.addColorStop(1, "#f59e6c");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
      const glow = ctx.createRadialGradient(S * 0.5, S * 0.34, 10, S * 0.5, S * 0.38, S * 0.56);
      glow.addColorStop(0, "rgba(254, 240, 138, 0.35)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, S, S);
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

  // ---------------------------------------------------------------------------
  // CLOUD-SPRITE 2D CACHE & COMPOSITING (kein GLB/STL im Client, kein 3D)
  // ---------------------------------------------------------------------------
  const cloudSpriteImgCache = new Map();

  function selectCloudSpriteUrl(cfg, view) {
    const cm = cfg && cfg.cloudModel && typeof cfg.cloudModel === "object" ? cfg.cloudModel : null;
    if (!cm) return "";
    const full = String(cm.spriteFullUrl || "").trim();
    const head = String(cm.spriteHeadUrl || "").trim();
    if (!full && !head) return "";
    if (view === "face" || view === "head" || view === "selfie") return head || full;
    return full || head;
  }

  function loadCloudSpriteImage(url) {
    const clean = String(url || "").trim();
    if (!clean || !clean.startsWith("https://")) return Promise.resolve(null);
    const cached = cloudSpriteImgCache.get(clean);
    if (cached && cached.status === "ok" && cached.img) return Promise.resolve(cached.img);
    if (cached && cached.promise) return cached.promise;
    const entry = { status: "loading", img: null, promise: null };
    entry.promise = new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        entry.status = "ok";
        entry.img = img;
        resolve(img);
      };
      img.onerror = () => {
        entry.status = "err";
        entry.img = null;
        resolve(null);
      };
      img.src = clean;
    });
    cloudSpriteImgCache.set(clean, entry);
    return entry.promise;
  }

  function getCachedCloudSpriteImage(url) {
    const clean = String(url || "").trim();
    const entry = clean ? cloudSpriteImgCache.get(clean) : null;
    return (entry && entry.status === "ok" && entry.img) ? entry.img : null;
  }

  function drawCloudSpriteOnCanvas(ctx, img, S, H, view, activeBg) {
    const sw = img.naturalWidth || img.width || 512;
    const sh = img.naturalHeight || img.height || 512;
    if (sw <= 0 || sh <= 0) return;

    if (view === "full" && activeBg !== "transparent") {
      ctx.save();
      ctx.translate(S * 0.50, H * 0.90);
      ctx.scale(1, 0.30);
      const rg = ctx.createRadialGradient(0, 0, 2, 0, 0, S * 0.24);
      rg.addColorStop(0, "rgba(0,0,0,0.38)");
      rg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, S * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    let sx = 0, sy = 0, sW = sw, sH = sh;
    if (view === "upper") {
      sx = Math.round(sw * 0.14); sy = Math.round(sh * 0.02);
      sW = Math.round(sw * 0.72); sH = Math.round(sh * 0.60);
    } else if (view === "lower") {
      sx = Math.round(sw * 0.16); sy = Math.round(sh * 0.44);
      sW = Math.round(sw * 0.68); sH = Math.round(sh * 0.54);
    } else if (view === "shoes") {
      sx = Math.round(sw * 0.22); sy = Math.round(sh * 0.72);
      sW = Math.round(sw * 0.56); sH = Math.round(sh * 0.28);
    }
    const padX = (view === "face" || view === "head" || view === "selfie") ? S * 0.05 : S * 0.06;
    const padY = H * 0.06;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sW, sH, padX, padY, S - padX * 2, H - padY * 2);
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

    // 1. Hintergrund / Szenerie (im Selfie-Modus optional getrennter Selfie-Hintergrund)
    const activeBg = opts.overrideBg || (view === "selfie" && cfg.selfieBg && cfg.selfieBg !== "use_scene" ? cfg.selfieBg : cfg.bgStyle);
    drawSceneBackground(ctx, activeBg, Math.max(S, H));

    // 1b. Cloud-Sprite Rendering (einheitliche 512x512 2D-PNG-Sprites direkt aus Firebase Storage)
    const spriteUrl = selectCloudSpriteUrl(cfg, view);
    if (spriteUrl) {
      const spriteImg = opts.cloudSpriteImg || getCachedCloudSpriteImage(spriteUrl);
      if (spriteImg) {
        drawCloudSpriteOnCanvas(ctx, spriteImg, S, H, view, activeBg);
        return;
      }
      // Asynchron nachladen & Canvas automatisch neu zeichnen (kein leeres/schwarzes Bild)
      loadCloudSpriteImage(spriteUrl).then(loaded => {
        if (loaded && typeof opts.onSpriteReady === "function") {
          opts.onSpriteReady(loaded);
        } else if (loaded && canvas && canvas.getContext) {
          drawBitMe(canvas, cfg, Object.assign({}, opts, { cloudSpriteImg: loaded }));
        }
      });
    }

    // 2. Einheitliche Kamera-Transformation (Zoom: full / upper / face / selfie)
    // Wichtig: Fuer Cloud-Speicherung (opts.forceUniformMap) immer 100 % einheitlicher Massstab!
    const bob = frameIndex ? Math.sin((frameIndex / 6) * Math.PI * 2) * 3.0 : 0;
    const isFemale = cfg.gender === "f";
    const shape = cfg.bodyShape || "athletic";
    const shoulderMult = shape === "broad" ? 1.14 : (shape === "slim" ? 0.89 : (shape === "lean_fit" ? 0.96 : (shape === "curvy" ? 0.95 : 1.03)));
    const waistMult = shape === "broad" ? 1.11 : (shape === "slim" ? 0.87 : (shape === "lean_fit" ? 0.90 : (shape === "curvy" ? 0.85 : 0.96)));
    const hipMult = shape === "curvy" ? 1.17 : (shape === "broad" ? 1.09 : (shape === "slim" ? 0.89 : (shape === "lean_fit" ? 0.94 : (isFemale ? 1.05 : 0.97))));
    const hScale = opts.forceUniformMap ? 1.0 : cfg.heightScale;

    ctx.save();
    // Base coordinate space is 512x512 centered at x=256
    const scaleBase = Math.min(S, H) / 512;
    ctx.translate((S - 512 * scaleBase) / 2, (H - 512 * scaleBase) / 2);
    ctx.scale(scaleBase, scaleBase);

    if (view === "face") {
      ctx.translate(256, 266);
      ctx.scale(2.05, 2.05);
      ctx.translate(-256, -142);
    } else if (view === "selfie") {
      const sCam = opts.selfieCamera || cfg.selfieCamera || "face";
      if (sCam === "face") {
        ctx.translate(256, 268);
        ctx.scale(1.92, 1.92);
        ctx.translate(-256, -150);
      } else {
        ctx.translate(256, 262);
        ctx.scale(1.48, 1.48);
        ctx.translate(-256, -192);
      }
    } else if (view === "upper") {
      ctx.translate(256, 264);
      ctx.scale(1.38, 1.38);
      ctx.translate(-256, -200);
    } else if (view === "lower") {
      ctx.translate(256, 256);
      ctx.scale(1.48, 1.48);
      ctx.translate(-256, -372);
    } else if (view === "shoes") {
      ctx.translate(256, 256);
      ctx.scale(1.95, 1.95);
      ctx.translate(-256, -424);
    } else {
      // Full body: komfortabler Kopfraum oben, damit Top-Buttons niemals den Kopf ueberlappen!
      ctx.translate(256, 474);
      ctx.scale(0.90, 0.90 * hScale);
      ctx.translate(-256, -460);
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

    // Sitz-Hocker im Hintergrund fuer Sitz-Pose
    if (pose === "sit" && (view === "full" || view === "lower")) {
      const benchG = ctx.createLinearGradient(cx - 72, 336, cx + 72, 462);
      benchG.addColorStop(0, "#334155");
      benchG.addColorStop(1, "#0f172a");
      ctx.fillStyle = benchG;
      ctx.beginPath();
      ctx.roundRect(cx - 68, 344, 136, 24, 9);
      ctx.fill();
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(cx - 56, 368, 12, 92);
      ctx.fillRect(cx + 44, 368, 12, 92);
      ctx.fillStyle = "#cc1818";
      ctx.fillRect(cx - 42, 353, 84, 4);
    }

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

    // Meshy-Abgleich: Weiche Stoff-Falten, Brust-Kontur & Saum-Schatten am Oberteil
    ctx.save();
    ctx.strokeStyle = rgba("#000000", 0.16);
    ctx.lineWidth = 2.0;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - waistHalf * 0.52, torsoTopY + 38);
    ctx.quadraticCurveTo(cx - waistHalf * 0.44, torsoTopY + 72, cx - waistHalf * 0.56, torsoBotY - 12);
    ctx.moveTo(cx + waistHalf * 0.52, torsoTopY + 38);
    ctx.quadraticCurveTo(cx + waistHalf * 0.44, torsoTopY + 72, cx + waistHalf * 0.56, torsoBotY - 12);
    ctx.stroke();
    // Subtiler Brust-/Schluesselbein-Lichtakzent
    const chestSpec = ctx.createRadialGradient(cx, torsoTopY + 34, 4, cx, torsoTopY + 40, shHalf * 0.72);
    chestSpec.addColorStop(0, rgba("#ffffff", 0.14));
    chestSpec.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = chestSpec;
    ctx.fillRect(cx - shHalf, torsoTopY + 8, shHalf * 2, 68);
    ctx.restore();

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
    // 4f. HALS & KOPF (Meshy-Abgleich: Schluesselbein, Wangenknochen, Rim-Light)
    // -------------------------------------------------------------------------
    // Hals mit Kinn-Schatten & Schluesselbein-Modellierung
    const neckG = makeCylinderGrad(ctx, cx - 18, cx + 18, skin, 0.14, 0.26);
    ctx.fillStyle = neckG;
    ctx.beginPath();
    ctx.roundRect(cx - 17, 178, 34, 42, 12);
    ctx.fill();
    // Weicher Kinn-Schatten auf dem Hals
    const chinAO = ctx.createRadialGradient(cx, 190, 4, cx, 192, 24);
    chinAO.addColorStop(0, rgba(skinDeep, 0.68));
    chinAO.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = chinAO;
    ctx.fillRect(cx - 22, 178, 44, 30);
    // Dezente Schluesselbein-Schatten/Highlights (wie Meshy-Referenz)
    ctx.strokeStyle = rgba(skinDeep, 0.34);
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 22, 214); ctx.quadraticCurveTo(cx - 10, 219, cx - 3, 217);
    ctx.moveTo(cx + 22, 214); ctx.quadraticCurveTo(cx + 10, 219, cx + 3, 217);
    ctx.stroke();

    // Ohren (links & rechts mit einstellbarer Form/Groesse, Hoergeraet & Ohr-Piercings)
    const earRx = cfg.earStyle === "small" ? 8 : (cfg.earStyle === "large" ? 13 : 10);
    const earRy = cfg.earStyle === "small" ? 12 : (cfg.earStyle === "large" ? 19 : 15);
    const pCol = cfg.piercingColor || "#e2e8f0";
    [-1, 1].forEach(dir => {
      const ex = cx + dir * (cfg.earStyle === "large" ? 59 : 57);
      const ey = 136;
      ctx.fillStyle = makeCylinderGrad(ctx, ex - earRx, ex + earRx, skin, 0.12, 0.25);
      ctx.beginPath();
      if (cfg.earStyle === "pointed") {
        ctx.moveTo(ex - dir * 4, ey - 10);
        ctx.quadraticCurveTo(ex + dir * 16, ey - 20, ex + dir * 13, ey - 4);
        ctx.quadraticCurveTo(ex + dir * 10, ey + 15, ex - dir * 2, ey + 14);
        ctx.closePath();
      } else {
        ctx.ellipse(ex, ey, earRx, earRy, dir * 0.14, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.strokeStyle = rgba(skinDark, 0.55);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ex - dir * 1, ey, Math.max(4, earRx * 0.55), 0, Math.PI * 2);
      ctx.stroke();

      // Optionales Hoergeraet (Ohr-Accessoire)
      const hasHear = (cfg.earAccessory === "hearing_both") ||
        (cfg.earAccessory === "hearing_left" && dir === -1) ||
        (cfg.earAccessory === "hearing_right" && dir === 1);
      if (hasHear) {
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(ex + dir * 2, ey - 2, earRy * 0.72, dir < 0 ? Math.PI * 0.75 : -Math.PI * 0.25, dir < 0 ? Math.PI * 1.45 : Math.PI * 0.35);
        ctx.stroke();
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath();
        ctx.arc(ex - dir * 2, ey + 4, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ohrringe / Ohr-Piercings
      const earP = cfg.piercingEar || "none";
      if (earP === "stud" || cfg.jewelry === "earrings_stud" || cfg.jewelry === "necklace_and_studs") {
        ctx.fillStyle = earP !== "none" ? pCol : "#f8fafc";
        ctx.beginPath();
        ctx.arc(ex + dir * 1, ey + earRy * 0.74, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (earP === "ring" || earP === "double_ring" || cfg.jewelry === "earrings_hoop") {
        ctx.strokeStyle = earP !== "none" ? pCol : "#f59e0b";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(ex + dir * 1, ey + earRy * 0.96, 5.8, 0, Math.PI * 2);
        ctx.stroke();
        if (earP === "double_ring") {
          ctx.lineWidth = 2.1;
          ctx.beginPath();
          ctx.arc(ex + dir * 5, ey + earRy * 0.56, 4.2, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      if (earP === "helix") {
        ctx.strokeStyle = pCol;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(ex + dir * (earRx * 0.6), ey - earRy * 0.42, 4.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    // Geformter 3D-Kopf mit 5 Gesichtsformen (oval, round, square, heart, diamond)
    const fShape = cfg.faceShape || "oval";
    const cheekW = fShape === "round" ? 61 : (fShape === "diamond" ? 54 : (fShape === "square" ? 59 : 57));
    const jawWidth = fShape === "square" ? 60 : (fShape === "round" ? 56 : (fShape === "heart" ? 39 : (fShape === "diamond" ? 41 : (isFemale ? 48 : 53))));
    const chinY = fShape === "round" ? 193 : (fShape === "diamond" ? 200 : 196);
    const faceGrad = ctx.createRadialGradient(cx - 18, 106, 12, cx, 134, 78);
    faceGrad.addColorStop(0, skinLight);
    faceGrad.addColorStop(0.55, skin);
    faceGrad.addColorStop(0.92, skinDark);
    faceGrad.addColorStop(1, shadeHex(skin, -0.28));

    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.moveTo(cx, 66);
    ctx.bezierCurveTo(cx + 48, 66, cx + cheekW + 3, 96, cx + cheekW, 134);
    ctx.bezierCurveTo(cx + cheekW - 2, 166, cx + jawWidth * 0.56, chinY - 4, cx, chinY);
    ctx.bezierCurveTo(cx - jawWidth * 0.56, chinY - 4, cx - cheekW + 2, 166, cx - cheekW, 134);
    ctx.bezierCurveTo(cx - cheekW - 3, 96, cx - 48, 66, cx, 66);
    ctx.closePath();
    ctx.fill();
    // Feine Kiefer- & Gesichtskontur (hebt das Gesicht gegen jeden Hintergrund ab)
    ctx.strokeStyle = rgba(skinDeep, 0.34);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Rim-Light rechts am Gesicht fuer echten 3D-Studioschein
    ctx.strokeStyle = rgba("#ffffff", 0.24);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx + 4, 132, 54, -0.55, 0.72);
    ctx.stroke();

    // Stirn-, Wangenknochen- & Kinn-Glanzlichter (Meshy Sculpted Look)
    const foreheadHi = ctx.createRadialGradient(cx - 6, 94, 2, cx - 4, 96, 22);
    foreheadHi.addColorStop(0, rgba("#ffffff", 0.16));
    foreheadHi.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = foreheadHi;
    ctx.beginPath();
    ctx.ellipse(cx - 4, 96, 22, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warmer Wangen-Glow (Subsurface Scattering Look) + Wangenknochen-Highlight
    [-1, 1].forEach(dir => {
      const ch = ctx.createRadialGradient(cx + dir * 30, 148, 2, cx + dir * 30, 148, 19);
      ch.addColorStop(0, "rgba(232, 105, 95, 0.22)");
      ch.addColorStop(1, "rgba(232, 105, 95, 0)");
      ctx.fillStyle = ch;
      ctx.beginPath();
      ctx.arc(cx + dir * 30, 148, 19, 0, Math.PI * 2);
      ctx.fill();

      const cb = ctx.createRadialGradient(cx + dir * 28, 139, 1, cx + dir * 28, 140, 11);
      cb.addColorStop(0, rgba("#ffffff", 0.15));
      cb.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = cb;
      ctx.beginPath();
      ctx.ellipse(cx + dir * 28, 140, 11, 6, dir * -0.25, 0, Math.PI * 2);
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

    // Nasen- & Brauen-Piercings (eigene Designs)
    if (cfg.piercingNose && cfg.piercingNose !== "none") {
      ctx.save();
      ctx.fillStyle = pCol;
      ctx.strokeStyle = pCol;
      if (cfg.piercingNose === "stud") {
        ctx.beginPath();
        ctx.arc(cx + 9.5, 145.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (cfg.piercingNose === "ring") {
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(cx + 10, 146.5, 3.6, -0.3, Math.PI * 1.4);
        ctx.stroke();
      } else if (cfg.piercingNose === "septum") {
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.arc(cx, 150.5, 4.4, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (cfg.piercingBrow && cfg.piercingBrow !== "none") {
      ctx.save();
      ctx.fillStyle = pCol;
      ctx.strokeStyle = pCol;
      if (cfg.piercingBrow === "barbell") {
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(cx + 31, 104);
        ctx.lineTo(cx + 33, 114);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + 31, 104, 1.9, 0, Math.PI * 2);
        ctx.arc(cx + 33, 114, 1.9, 0, Math.PI * 2);
        ctx.fill();
      } else if (cfg.piercingBrow === "ring") {
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(cx + 32, 109, 4.2, -0.6, Math.PI * 1.3);
        ctx.stroke();
      }
      ctx.restore();
    }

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

    // -------------------------------------------------------------------------
    // 4i. OPTIONALES HAUSTIER (eigene FitnessKind 3D-Look Assets, einheitliche Position)
    // -------------------------------------------------------------------------
    if (cfg.petStyle && cfg.petStyle !== "none" && (view === "full" || view === "upper" || view === "selfie")) {
      drawPet3D(ctx, cx, cfg.petStyle, cfg.petColor || "#d49a6a", view);
    }

    ctx.restore();
  }

  function drawPet3D(ctx, cx, petStyle, petHex, view) {
    ctx.save();
    const dark = shadeHex(petHex, -0.26);
    const light = shadeHex(petHex, 0.24);
    if (petStyle === "parrot") {
      // Papagei sitzt elegant auf der linken Schulter (auch im Oberkoerper/Selfie sichtbar!)
      const px = cx - 72;
      const py = 198;
      // Koerper
      ctx.fillStyle = makeCylinderGrad(ctx, px - 18, px + 18, petHex, 0.24, 0.24);
      ctx.beginPath();
      ctx.ellipse(px, py, 16, 24, -0.18, 0, Math.PI * 2);
      ctx.fill();
      // Fluegel
      ctx.fillStyle = shadeHex(petHex, -0.18);
      ctx.beginPath();
      ctx.ellipse(px - 6, py + 4, 10, 18, 0.15, 0, Math.PI * 2);
      ctx.fill();
      // Kopf & Schnabel
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.arc(px + 2, py - 24, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.moveTo(px + 13, py - 26);
      ctx.quadraticCurveTo(px + 24, py - 22, px + 16, py - 15);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(px + 6, py - 26, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(px + 5.2, py - 27, 1.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (view !== "full") {
      ctx.restore();
      return;
    }

    // Einheitliche Bodenposition rechts neben der Figur (Community-Karte bleibt 100 % einheitlich gross)
    const px = cx + 114;
    const py = 436;
    // Bodenschatten Haustier
    const sh = ctx.createRadialGradient(px, py + 26, 4, px, py + 26, 40);
    sh.addColorStop(0, "rgba(0,0,0,0.42)");
    sh.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(px, py + 26, 38, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Schwanz
    ctx.strokeStyle = dark;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (petStyle === "cat") {
      ctx.moveTo(px + 22, py + 8);
      ctx.bezierCurveTo(px + 44, py - 4, px + 40, py - 32, px + 28, py - 36);
    } else if (petStyle === "bunny") {
      ctx.fillStyle = light;
      ctx.arc(px + 24, py + 12, 8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.moveTo(px + 20, py + 8);
      ctx.quadraticCurveTo(px + 38, py - 8, px + 34, py - 22);
    }
    if (petStyle !== "bunny") ctx.stroke();

    // 3D-Koerper
    ctx.fillStyle = makeCylinderGrad(ctx, px - 26, px + 26, petHex, 0.22, 0.24);
    ctx.beginPath();
    ctx.ellipse(px, py + 4, 26, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    // Heller Bauchfleck
    ctx.fillStyle = rgba(light, 0.72);
    ctx.beginPath();
    ctx.ellipse(px - 2, py + 8, 13, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    // Pfoten
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(px - 12, py + 22, 8, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(px + 10, py + 22, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // FK-Halsband-Akzent
    if (petStyle === "dog_puppy" || petStyle === "shiba" || petStyle === "cat") {
      ctx.strokeStyle = "#cc1818";
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(px - 15, py - 14);
      ctx.quadraticCurveTo(px, py - 8, px + 15, py - 14);
      ctx.stroke();
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.arc(px, py - 9, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3D-Kopf & Ohren
    const hx = px - 2;
    const hy = py - 30;
    ctx.fillStyle = dark;
    if (petStyle === "bunny") {
      ctx.beginPath();
      ctx.ellipse(hx - 10, hy - 28, 7, 20, -0.15, 0, Math.PI * 2);
      ctx.ellipse(hx + 10, hy - 28, 7, 20, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fda4af";
      ctx.beginPath();
      ctx.ellipse(hx - 10, hy - 27, 3.5, 13, -0.15, 0, Math.PI * 2);
      ctx.ellipse(hx + 10, hy - 27, 3.5, 13, 0.15, 0, Math.PI * 2);
      ctx.fill();
    } else if (petStyle === "cat" || petStyle === "shiba") {
      ctx.beginPath();
      ctx.moveTo(hx - 20, hy - 6); ctx.lineTo(hx - 16, hy - 28); ctx.lineTo(hx - 4, hy - 14); ctx.closePath();
      ctx.moveTo(hx + 20, hy - 6); ctx.lineTo(hx + 16, hy - 28); ctx.lineTo(hx + 4, hy - 14); ctx.closePath();
      ctx.fill();
    } else {
      // Schlappohren Welpe
      ctx.beginPath();
      ctx.ellipse(hx - 21, hy + 2, 7, 15, 0.25, 0, Math.PI * 2);
      ctx.ellipse(hx + 21, hy + 2, 7, 15, -0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    const headG = ctx.createRadialGradient(hx - 6, hy - 6, 4, hx, hy, 26);
    headG.addColorStop(0, light);
    headG.addColorStop(0.65, petHex);
    headG.addColorStop(1, dark);
    ctx.fillStyle = headG;
    ctx.beginPath();
    ctx.ellipse(hx, hy, 22, 19, 0, 0, Math.PI * 2);
    ctx.fill();

    // Schnauze, Augen, Glanzpunkte
    ctx.fillStyle = rgba("#ffffff", 0.72);
    ctx.beginPath();
    ctx.ellipse(hx, hy + 6, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.arc(hx - 8, hy - 2, 3.3, 0, Math.PI * 2);
    ctx.arc(hx + 8, hy - 2, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(hx - 9, hy - 3.2, 1.2, 0, Math.PI * 2);
    ctx.arc(hx + 7, hy - 3.2, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = petStyle === "bunny" || petStyle === "cat" ? "#f472b6" : "#0f172a";
    ctx.beginPath();
    ctx.ellipse(hx, hy + 4, 3.4, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function computeArmPose(cx, shHalf, torsoTopY, pose, frameIndex) {
    const waveDelta = frameIndex ? Math.sin((frameIndex / 6) * Math.PI * 2) * 14 : 0;
    const lSh = { x: cx - shHalf + 4, y: torsoTopY + 18 };
    const rSh = { x: cx + shHalf - 4, y: torsoTopY + 18 };
    if (pose === "sit") {
      return {
        left: { sh: lSh, el: { x: lSh.x - 16, y: lSh.y + 46 }, wr: { x: cx - 34, y: torsoTopY + 114 } },
        right: { sh: rSh, el: { x: rSh.x + 16, y: rSh.y + 46 }, wr: { x: cx + 34, y: torsoTopY + 114 } }
      };
    }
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

    // Geformte Hand mit Handflaeche & Daumen (Meshy-Abgleich statt Kugel-Kreis)
    const hy = arm.wr.y + (pose === "stand" ? 6 : 0);
    const thumbDir = side === "left" ? 1 : -1;
    const handG = ctx.createRadialGradient(arm.wr.x - 3, hy - 3, 2, arm.wr.x, hy, 14);
    handG.addColorStop(0, shadeHex(skin, 0.18));
    handG.addColorStop(1, shadeHex(skin, -0.22));
    ctx.fillStyle = handG;
    ctx.beginPath();
    ctx.ellipse(arm.wr.x, hy + 1, 9.5, 12.2, thumbDir * -0.08, 0, Math.PI * 2);
    ctx.fill();
    // Daumen-Kontur
    ctx.beginPath();
    ctx.ellipse(arm.wr.x + thumbDir * 8.5, hy - 2, 4.2, 7.2, thumbDir * 0.42, 0, Math.PI * 2);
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
    const w = style === "boots" ? 38 : 41;
    const h = style === "high_tops" || style === "boots" ? 27 : 20;
    // Bodenschatten direkt unter dem Schuh
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.ellipse(0, 11.5, w * 0.56, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    const sg = makeCylinderGrad(ctx, -w / 2, w / 2, hex, 0.24, 0.26);
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h + 8, w, h, [12, 12, 7, 7]);
    ctx.fill();
    // Fersenkragen / Knöchel-Detail
    ctx.fillStyle = shadeHex(hex, -0.22);
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 5, -h + 5, w - 10, 6, 3);
    ctx.fill();
    // Zehenkappen-Glanz (Meshy Sneaker-Look)
    ctx.fillStyle = rgba("#ffffff", 0.22);
    ctx.beginPath();
    ctx.ellipse(dir * 5, -1, 10, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    // 3D-Mittelsohle + Profilkante
    ctx.fillStyle = style === "boots" ? "#1e293b" : "#f8fafc";
    ctx.beginPath();
    ctx.roundRect(-w / 2 - 2.5, 3.5, w + 5, 8.5, 4.5);
    ctx.fill();
    ctx.strokeStyle = "rgba(15,23,42,0.22)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-w / 2, 8.5); ctx.lineTo(w / 2, 8.5);
    ctx.stroke();
    // FitnessKind roter Fersen-Akzent
    ctx.fillStyle = "#cc1818";
    ctx.fillRect(dir < 0 ? w / 2 - 10 : -w / 2 + 2, 0, 8, 4);
    // Schnuersenkel
    if (style !== "slides" && style !== "loafers") {
      ctx.strokeStyle = rgba("#e2e8f0", 0.88);
      ctx.lineWidth = 1.7;
      [-5, -1, 3].forEach(oy => {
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
    const view = (config && config.cameraView === "selfie") ? "selfie" : "full";
    const spriteUrl = selectCloudSpriteUrl(config, view);
    const spritePromise = spriteUrl ? loadCloudSpriteImage(spriteUrl) : Promise.resolve(null);
    return spritePromise.then(cloudSpriteImg => new Promise((resolve, reject) => {
      const c = renderToCanvas(config, CANVAS_SIZE, {
        cameraView: view,
        forceUniformMap: true,
        cloudSpriteImg: cloudSpriteImg || undefined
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
    }));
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
    selfie: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
    pet: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="9" r="2"/><circle cx="17" cy="9" r="2"/><circle cx="10.5" cy="6" r="2"/><circle cx="13.5" cy="6" r="2"/><path d="M12 11c-3.5 0-6 2.5-6 5.5 0 1.8 1.5 3 3.3 2.5l2.7-.7 2.7.7c1.8.5 3.3-.7 3.3-2.5 0-3-2.5-5.5-6-5.5z"/></svg>',
    scene: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/></svg>',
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
      .fkb-stage{position:relative;width:100%;height:360px;background:#0b111c;display:flex;align-items:center;justify-content:center;overflow:hidden;border-bottom:1px solid rgba(255,255,255,0.08);}
      .fkb-stage canvas{width:100%;height:100%;object-fit:contain;display:block;}
      .fkb-topbar{position:absolute;top:10px;left:12px;right:12px;display:flex;align-items:center;justify-content:space-between;gap:8px;z-index:3;pointer-events:none;}
      .fkb-topbar>*{pointer-events:auto;}
      .fkb-zoom-bar{display:flex;gap:3px;background:rgba(15,23,42,0.78);backdrop-filter:blur(8px);padding:3px;border-radius:999px;border:1px solid rgba(255,255,255,0.14);}
      .fkb-zoom-btn{border:none;background:transparent;color:#cbd5e1;font-size:11px;font-weight:700;padding:4px 9px;border-radius:999px;cursor:pointer;}
      .fkb-zoom-btn.on{background:#e50914;color:#fff;}
      .fkb-pill-btn{border:1px solid rgba(255,255,255,0.18);background:rgba(15,23,42,0.78);backdrop-filter:blur(8px);color:#f8fafc;font-size:12px;font-weight:700;padding:6px 13px;border-radius:999px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;}
      .fkb-pill-btn.primary{background:#e50914;border-color:#ff4d58;color:#fff;box-shadow:0 4px 14px rgba(229,9,20,0.42);}
      .fkb-pill-btn:disabled{opacity:0.5;cursor:not-allowed;}
      .fkb-stage-bottom{position:absolute;bottom:10px;left:12px;right:12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;z-index:3;pointer-events:none;}
      .fkb-stage-bottom>*{pointer-events:auto;display:flex;gap:5px;align-items:center;}
      .fkb-icon-round{width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,0.18);background:rgba(15,23,42,0.80);color:#f8fafc;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;}
      .fkb-icon-round:disabled{opacity:0.35;cursor:not-allowed;}
      .fkb-main-tabs{display:flex;overflow-x:auto;background:#161a24;border-bottom:1px solid rgba(255,255,255,0.08);scrollbar-width:thin;}
      .fkb-main-tab{flex:1 0 auto;min-width:86px;border:none;background:transparent;color:#94a3b8;padding:10px 8px;font-size:12px;font-weight:700;display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;border-bottom:3px solid transparent;white-space:nowrap;}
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
    let mainTab = "fashion"; // cloud_models | fashion | wardrobe | avatar | selfie | pet | scene | render
    let cloudCategoryFilter = "all";
    let fashionFilter = "all"; // all | sport | street | casual | saved | cloud
    let wardrobeCat = "top"; // top | jacket | bottom | dress | shoes | sport | glasses | headwear | watch | backpack | jewelry
    let avatarCat = "face_cam"; // face_cam | hair | beard_piercing | skin_ears | eyes_brows | nose_mouth | body
    let selfieCat = "poses"; // poses | framing | bg
    let sceneCat = "places"; // places | gradients | poses
    let templatesList = Array.isArray(opts.templates) ? opts.templates.slice() : [];
    let templatesMeta = { source: opts.sourceLabel || "Cloud Firestore (bitme_templates) + Firebase Storage", syncedAt: 0 };
    let templatesError = "";
    let cloudRefreshing = false;
    let aiCfg = Object.assign({
      activeMotor: "disabled",
      enabled: false,
      killSwitch: false,
      workerBaseUrl: "",
      stylizeEnabled: true,
      stylizeModel: "gemini-2.5-flash-image",
      stylizeRegion: "europe-west4",
      monthlyLimitDefault: 3,
      tariffLimits: { standard: 3, basic: 3, premium: 5, vip: 8 },
      globalMonthlyBudgetEur: 50,
      estimatedCostPerJobEur: 0.35,
      motorAPreferred: "meshy",
      motorBStatus: "phase_2_prepared",
      secretRefMeshy: "projects/fitnessapp-c2e81/secrets/MESHY_API_KEY/versions/latest",
      secretRefTripo: "projects/fitnessapp-c2e81/secrets/TRIPO_API_KEY/versions/latest",
      privacyNoticeText: ""
    }, opts.aiProviderCfg || {});
    let genPublicCfg = Object.assign({
      enabled: false,
      killSwitch: false,
      activeMotor: "disabled",
      workerBaseUrl: "",
      stylizeEnabled: true,
      monthlyLimitDefault: 3,
      tariffLimits: { standard: 3, basic: 3, premium: 5, vip: 8 },
      privacyNoticeText: "Dein Selfie wird privat hochgeladen, optional über Google Vertex AI (EU) im FitnessKind-Stil vereinheitlicht und zur 3D-Erzeugung an den externen 3D-Dienst (Motor A: Meshy / Tripo3D, USA/Global; Aufbewahrung gemäß Anbieter-API) übertragen. Dein Roh-Selfie wird direkt nach Abschluss oder Fehler sowie automatisch spätestens nach 24 Stunden gelöscht. Dein normales Profilbild (profilePicUrl) wird niemals überschrieben.",
      updatedAtBerlin: ""
    }, opts.generatorPublicCfg || {});
    let genPublicMeta = { source: "Cloud (public_config/bitme_generator)", syncedAt: 0 };
    let genUsage = Object.assign({ usedCount: 0, activeJobId: "", monthKey: "" }, opts.generatorUsage || {});
    let genUsageMeta = { source: "Cloud (Firestore bitme_usage)", syncedAt: 0 };
    let genActiveJob = opts.activeJob || null;
    let genSelectedBlob = null;
    let genSelectedPreviewUrl = "";
    let genStylePreset = "sport_fitness";
    let genConsentChecked = false;
    let genBusy = false;
    let genErrorMsg = "";
    let genWorkerHealth = null;
    let genHealthChecking = false;
    let dirty = false;

    hostEl.innerHTML = `
      <div class="fkb-root">
        <div class="fkb-stage">
          <div class="fkb-topbar">
            <button type="button" class="fkb-pill-btn" id="fkbBtnCancel">Abbrechen</button>
            <button type="button" class="fkb-pill-btn primary" id="fkbBtnSave">Speichern</button>
          </div>
          <canvas id="fkbMainCanvas" width="512" height="512"></canvas>
          <div class="fkb-stage-bottom">
            <div>
              <button type="button" class="fkb-icon-round" id="fkbBtnUndo" title="Rueckgaengig" aria-label="Rueckgaengig">${ICONS.undo}</button>
              <button type="button" class="fkb-icon-round" id="fkbBtnRedo" title="Wiederholen" aria-label="Wiederholen">${ICONS.redo}</button>
            </div>
            <div class="fkb-zoom-bar" id="fkbZoomBar"></div>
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

    function getSortedCloudModels() {
      return (templatesList || [])
        .filter(t => t && ((t.config && t.config.cloudModel && t.config.cloudModel.spriteFullUrl) || t.imageUrl))
        .slice()
        .sort((a, b) => {
          const ia = Number((a.config && a.config.cloudModel && a.config.cloudModel.index) || 999);
          const ib = Number((b.config && b.config.cloudModel && b.config.cloudModel.index) || 999);
          if (ia !== ib) return ia - ib;
          return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
        });
    }

    function renderMainTabs() {
      const cloudCount = getSortedCloudModels().length;
      const tabs = [
        { id: "photo_3d", label: "Foto zu 3D", icon: ICONS.selfie },
        { id: "cloud_models", label: cloudCount > 0 ? `Cloud-Sprites (${cloudCount})` : "Cloud-Sprites", icon: ICONS.spark },
        { id: "fashion", label: "Fashion", icon: ICONS.fashion },
        { id: "wardrobe", label: "Kleiderschrank", icon: ICONS.wardrobe },
        { id: "avatar", label: "Avatar", icon: ICONS.avatar },
        { id: "selfie", label: "Selfie", icon: ICONS.selfie },
        { id: "pet", label: "Haustier", icon: ICONS.pet },
        { id: "scene", label: "Szenerie", icon: ICONS.scene }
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
          // Auto-Zoom-Komfort wie im Detail-Referenzvideo
          if (mainTab === "photo_3d" || mainTab === "cloud_models" || mainTab === "fashion" || mainTab === "pet" || mainTab === "scene") cfg.cameraView = "full";
          else if (mainTab === "selfie") cfg.cameraView = "selfie";
          else if (mainTab === "avatar") cfg.cameraView = avatarCat === "body" ? "full" : "face";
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
        overrideBg: (previewPatch && previewPatch.bgStyle) ? previewPatch.bgStyle : ((previewPatch && previewPatch.selfieBg && previewPatch.selfieBg !== "use_scene") ? previewPatch.selfieBg : "gradient_slate")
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

    function renderCloudModelsPanel() {
      const allModels = getSortedCloudModels();
      let latestVersion = "";
      let latestBerlin = "";
      let latestMs = 0;
      allModels.forEach(t => {
        const cm = (t.config && t.config.cloudModel) || {};
        const ms = Number(cm.syncedAtMs || t.updatedAt || 0);
        if (ms > latestMs) {
          latestMs = ms;
          if (cm.catalogVersion) latestVersion = cm.catalogVersion;
          if (cm.syncedAtBerlin) latestBerlin = cm.syncedAtBerlin;
        }
      });
      if (!latestBerlin && latestMs > 0) {
        try {
          latestBerlin = new Date(latestMs).toLocaleString("de-DE", {
            timeZone: "Europe/Berlin",
            day: "2-digit", month: "2-digit", year: "numeric",
            hour: "2-digit", minute: "2-digit"
          }) + " Uhr (MEZ)";
        } catch (_) {}
      }
      const fetchedBerlin = templatesMeta.syncedAt
        ? (new Date(templatesMeta.syncedAt).toLocaleString("de-DE", {
            timeZone: "Europe/Berlin",
            day: "2-digit", month: "2-digit", year: "numeric",
            hour: "2-digit", minute: "2-digit"
          }) + " Uhr (MEZ)")
        : formatBerlinNow();

      const headerCard = document.createElement("div");
      headerCard.className = "fkb-swatches-box";
      headerCard.style.marginTop = "0";
      headerCard.style.marginBottom = "12px";
      headerCard.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">
          <div>
            <div style="font-size:13px;font-weight:800;color:#fff;">
              Cloud-Sprites: ${allModels.length} Modelle live aus der Cloud (512x512 PNG, kein 3D/GLB im Client)
            </div>
            <div style="font-size:11.5px;color:#94a3b8;margin-top:4px;line-height:1.45;">
              <strong>Quelle:</strong> ${(templatesMeta.source || "Cloud Firestore (bitme_templates) + Firebase Storage").replace(/</g, "&lt;")}
              ${latestVersion ? ` · <strong>Version:</strong> ${String(latestVersion).replace(/</g, "&lt;")}` : ""}<br>
              <strong>Stand Cloud-Sync:</strong> ${latestBerlin ? String(latestBerlin).replace(/</g, "&lt;") : "Wird geladen"} · <strong>Abgerufen:</strong> ${fetchedBerlin}<br>
              ${mode === "studio"
                ? "<strong>Admin-Modus (Studio Manager):</strong> Du kannst Cloud-Sprites versioniert ersetzen (neue Version ersetzt Alt-Stand ohne Cache-Falle) oder loeschen."
                : "<strong>Member-Ansicht:</strong> Nur Anzeige &amp; Auswahl. Modelle austauschen duerfen ausschliesslich Admins im Studio Manager."}
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="fkb-pill-btn primary" id="fkbBtnRefreshCloud" ${cloudRefreshing ? "disabled" : ""}>${cloudRefreshing ? "Laedt…" : "Cloud neu laden"}</button>
            ${cfg.cloudModel && cfg.cloudModel.spriteFullUrl ? `<button type="button" class="fkb-pill-btn" id="fkbBtnClearCloudSprite">Zurueck zu 2D-BitMe</button>` : ""}
          </div>
        </div>
      `;
      panelEl.appendChild(headerCard);

      const btnRef = headerCard.querySelector("#fkbBtnRefreshCloud");
      if (btnRef) {
        btnRef.onclick = async () => {
          if (typeof opts.onRefreshTemplates !== "function") {
            setStatus("Live-Sync ist aktiv (Firestore onSnapshot).", false);
            return;
          }
          cloudRefreshing = true;
          renderSubcatsAndPanel();
          try {
            const res = await opts.onRefreshTemplates();
            if (res && Array.isArray(res.list)) {
              templatesList = res.list.slice();
              if (res.meta) templatesMeta = res.meta;
              templatesError = "";
              setStatus(`${getSortedCloudModels().length} Cloud-Sprites frisch vom Server geladen (${formatBerlinNow()}).`, false);
            }
          } catch (err) {
            templatesError = "Cloud-Sprites konnten nicht frisch abgerufen werden (" + (err && err.message ? err.message : "Verbindungsfehler") + "). Nächster Schritt: Internetverbindung prüfen und erneut auf „Cloud neu laden“ klicken.";
            setStatus(templatesError, true);
          } finally {
            cloudRefreshing = false;
            renderMainTabs();
            renderSubcatsAndPanel();
          }
        };
      }
      const btnClr = headerCard.querySelector("#fkbBtnClearCloudSprite");
      if (btnClr) {
        btnClr.onclick = () => {
          commitChange(c => { c.cloudModel = null; });
          setStatus("Eigener 2D-BitMe wieder aktiv.", false);
          renderSubcatsAndPanel();
        };
      }

      if (templatesError) {
        const errBox = document.createElement("div");
        errBox.setAttribute("role", "alert");
        errBox.style.cssText = "padding:12px 14px;border-radius:12px;border:1px solid #dc2626;background:#2a1318;color:#fecaca;font-size:12.5px;margin-bottom:12px;line-height:1.45;";
        errBox.textContent = templatesError;
        panelEl.appendChild(errBox);
      }

      if (!allModels.length) {
        const empty = document.createElement("div");
        empty.style.cssText = "padding:14px;color:#94a3b8;font-size:13px;";
        empty.textContent = templatesError
          ? "Keine Cloud-Sprites geladen. Dein eigener 2D-BitMe bleibt ohne Einschränkung nutzbar."
          : "Lade Cloud-Sprites aus Firestore (bitme_templates) & Firebase Storage…";
        panelEl.appendChild(empty);
        return;
      }

      const filtered = allModels.filter(t => {
        const cm = (t.config && t.config.cloudModel) || {};
        const cat = String(cm.category || "");
        const g = String((t.config && t.config.gender) || "");
        if (cloudCategoryFilter === "female") return cat.startsWith("female") || g === "f";
        if (cloudCategoryFilter === "male") return cat.startsWith("male");
        if (cloudCategoryFilter === "coach") return cat === "coach" || cat === "personal";
        if (cloudCategoryFilter === "anatomie") return cat === "anatomie";
        return true;
      });

      const grid = document.createElement("div");
      grid.className = "fkb-grid";
      if (mode === "studio") {
        grid.style.gridTemplateColumns = "repeat(auto-fill, minmax(156px, 1fr))";
      }

      filtered.forEach(tpl => {
        const cm = (tpl.config && tpl.config.cloudModel) || {};
        const spriteUrl = String(cm.spriteFullUrl || tpl.imageUrl || "");
        const headUrl = String(cm.spriteHeadUrl || spriteUrl);
        const modelId = String(cm.modelId || tpl.id || "");
        const title = String(cm.title || tpl.name || "Cloud-Sprite");
        const isSel = Boolean(cfg.cloudModel && cfg.cloudModel.modelId && cfg.cloudModel.modelId === modelId);

        const card = document.createElement("div");
        card.className = "fkb-tile" + (isSel ? " on" : "");
        card.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:5px;padding:8px;cursor:pointer;position:relative;text-align:center;";

        const imgWrap = document.createElement("div");
        imgWrap.style.cssText = "width:104px;height:104px;border-radius:10px;background:radial-gradient(circle at 50% 35%,#1e293b,#0f172a);display:flex;align-items:center;justify-content:center;overflow:hidden;";
        const img = document.createElement("img");
        img.crossOrigin = "anonymous";
        img.alt = title;
        img.loading = "lazy";
        img.style.cssText = "width:100%;height:100%;object-fit:contain;display:block;";
        img.src = spriteUrl;
        img.onerror = () => {
          imgWrap.innerHTML = `<div style="font-size:10px;color:#fca5a5;padding:6px;">Sprite Ladefehler – erneut versuchen</div>`;
        };
        imgWrap.appendChild(img);
        card.appendChild(imgWrap);

        const lbl = document.createElement("span");
        lbl.className = "fkb-tile-lbl";
        lbl.textContent = cm.index ? `#${String(cm.index).padStart(2, "0")} ${title}` : title;
        card.appendChild(lbl);

        const sub = document.createElement("span");
        sub.style.cssText = "font-size:10px;color:#94a3b8;";
        const subParts = [];
        if (cm.meshyDate) subParts.push(cm.meshyDate);
        if (cm.hasStlReference) subParts.push("STL-Ref");
        if (cm.glbSizeBytes) subParts.push((Number(cm.glbSizeBytes) / (1024 * 1024)).toFixed(1) + " MB GLB");
        sub.textContent = subParts.join(" · ") || "Cloud-Sprite";
        card.appendChild(sub);

        if (isSel) {
          const badge = document.createElement("span");
          badge.className = "fkb-tile-badge";
          badge.textContent = "OK";
          badge.style.fontSize = "9px";
          card.appendChild(badge);
        }

        card.onclick = () => {
          const tCfg = normalizeConfig(tpl.config || {});
          commitChange(c => {
            Object.assign(c, tCfg, {
              bgStyle: c.bgStyle,
              selfieBg: c.selfieBg,
              cameraView: c.cameraView,
              savedOutfits: c.savedOutfits,
              cloudModel: {
                modelId,
                title,
                spriteFullUrl: spriteUrl,
                spriteHeadUrl: headUrl,
                catalogVersion: String(cm.catalogVersion || ""),
                syncedAtBerlin: String(cm.syncedAtBerlin || "")
              }
            });
          });
          loadCloudSpriteImage(spriteUrl).then(() => redrawMain());
          loadCloudSpriteImage(headUrl);
          setStatus(`Cloud-Sprite „${title}“ ausgewählt (einheitlich 512x512 PNG).`, false);
          renderSubcatsAndPanel();
        };

        // Nur Admins im Studio Manager duerfen Modelle/Sprites austauschen oder loeschen
        if (mode === "studio") {
          const adminRow = document.createElement("div");
          adminRow.style.cssText = "display:flex;gap:4px;flex-wrap:wrap;justify-content:center;margin-top:4px;width:100%;";
          if (typeof opts.onReplaceCloudSprite === "function") {
            const repBtn = document.createElement("button");
            repBtn.type = "button";
            repBtn.className = "fkb-pill-btn";
            repBtn.style.cssText = "font-size:10px;padding:3px 7px;";
            repBtn.textContent = "Sprite ersetzen";
            repBtn.onclick = ev => {
              ev.stopPropagation();
              const inp = document.createElement("input");
              inp.type = "file";
              inp.accept = "image/png,image/webp";
              inp.onchange = async () => {
                const file = inp.files && inp.files[0];
                if (!file) return;
                try {
                  setStatus(`Lade neues Sprite für „${title}“ hoch…`, false);
                  const updated = await opts.onReplaceCloudSprite(tpl.id, file, tpl);
                  if (updated) {
                    templatesList = templatesList.map(x => x.id === tpl.id ? updated : x);
                    setStatus(`Cloud-Sprite „${title}“ auf Version ${updated.version} aktualisiert (sofort ohne Cache-Falle aktiv).`, false);
                    renderSubcatsAndPanel();
                  }
                } catch (err) {
                  setStatus("Sprite-Austausch fehlgeschlagen: " + (err && err.message ? err.message : String(err)), true);
                }
              };
              inp.click();
            };
            adminRow.appendChild(repBtn);
          }
          if (cm.glbDownloadUrl) {
            const glbA = document.createElement("a");
            glbA.href = cm.glbDownloadUrl;
            glbA.target = "_blank";
            glbA.rel = "noopener noreferrer";
            glbA.className = "fkb-pill-btn";
            glbA.style.cssText = "font-size:10px;padding:3px 7px;text-decoration:none;";
            glbA.textContent = "GLB (Cloud)";
            glbA.onclick = ev => ev.stopPropagation();
            adminRow.appendChild(glbA);
          }
          if (adminRow.childNodes.length) card.appendChild(adminRow);
        }

        grid.appendChild(card);
      });
      panelEl.appendChild(grid);
    }

    function renderSubcatsAndPanel() {
      panelEl.innerHTML = "";
      if (mainTab === "photo_3d") {
        subcatsEl.innerHTML = "";
        renderPhoto3DPanel();
        return;
      }
      if (mainTab === "cloud_models") {
        const subs = [
          { id: "all", label: "Alle Cloud-Modelle" },
          { id: "female", label: "Damen" },
          { id: "male", label: "Herren" },
          { id: "coach", label: "Coach & Personal" },
          { id: "anatomie", label: "Anatomie" }
        ];
        subcatsEl.innerHTML = subs.map(s =>
          `<button type="button" class="fkb-subcat ${cloudCategoryFilter === s.id ? "on" : ""}" data-sub="${s.id}">${s.label}</button>`
        ).join("");
        subcatsEl.querySelectorAll("[data-sub]").forEach(b => {
          b.onclick = () => { cloudCategoryFilter = b.dataset.sub; renderSubcatsAndPanel(); };
        });
        renderCloudModelsPanel();
        return;
      }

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
          { id: "face_cam", label: "Kamera / Gesicht", cam: "face" },
          { id: "hair", label: "Haare & Farben", cam: "face" },
          { id: "beard_piercing", label: "Bart & Piercings", cam: "face" },
          { id: "skin_ears", label: "Haut & Ohren", cam: "face" },
          { id: "eyes_brows", label: "Augen & Brauen", cam: "face" },
          { id: "nose_mouth", label: "Nase & Mund", cam: "face" },
          { id: "body", label: "Koerperbau", cam: "full" }
        ];
        subcatsEl.innerHTML = subs.map(s =>
          `<button type="button" class="fkb-subcat ${avatarCat === s.id ? "on" : ""}" data-sub="${s.id}" data-cam="${s.cam}">${s.label}</button>`
        ).join("");
        subcatsEl.querySelectorAll("[data-sub]").forEach(b => {
          b.onclick = () => {
            avatarCat = b.dataset.sub;
            cfg.cameraView = b.dataset.cam || "face";
            renderZoomBar();
            redrawMain();
            renderSubcatsAndPanel();
          };
        });
        renderAvatarPanel();
        return;
      }

      if (mainTab === "selfie") {
        const subs = [
          { id: "poses", label: "Selfie-Posen" },
          { id: "framing", label: "Kamera-Ausschnitt" },
          { id: "bg", label: "Selfie-Hintergruende" }
        ];
        subcatsEl.innerHTML = subs.map(s =>
          `<button type="button" class="fkb-subcat ${selfieCat === s.id ? "on" : ""}" data-sub="${s.id}">${s.label}</button>`
        ).join("");
        subcatsEl.querySelectorAll("[data-sub]").forEach(b => {
          b.onclick = () => { selfieCat = b.dataset.sub; renderSubcatsAndPanel(); };
        });
        renderSelfiePanel();
        return;
      }

      if (mainTab === "pet") {
        subcatsEl.innerHTML = `<span class="fkb-subcat on">${ICONS.pet}<span>Haustier neben deiner Figur (einheitliche Groesse)</span></span>`;
        renderPetPanel();
        return;
      }

      if (mainTab === "scene") {
        const subs = [
          { id: "places", label: "Szenerien & Orte" },
          { id: "gradients", label: "Farbverlaeufe" },
          { id: "poses", label: "Posen (Stand / Sitz / Sport)" }
        ];
        subcatsEl.innerHTML = subs.map(s =>
          `<button type="button" class="fkb-subcat ${sceneCat === s.id ? "on" : ""}" data-sub="${s.id}">${s.label}</button>`
        ).join("");
        subcatsEl.querySelectorAll("[data-sub]").forEach(b => {
          b.onclick = () => { sceneCat = b.dataset.sub; renderSubcatsAndPanel(); };
        });
        renderScenePosePanel();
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

      if (avatarCat === "face_cam") {
        // Gesichtsform (5 Formen als echte Kacheln)
        FACE_SHAPES.forEach(fs => {
          grid.appendChild(makeTileElement("Gesicht: " + fs.label, cfg.faceShape === fs.id, { faceShape: fs.id, glassesStyle: "none" }, "face", true, () => {
            commitChange(c => { c.faceShape = fs.id; });
            renderSubcatsAndPanel();
          }));
        });
        // 12 Basis-Archetypen m1-m6 / f1-f6
        ARCHETYPES.forEach(a => {
          grid.appendChild(makeTileElement(a.label, cfg.archetype === a.id, {
            archetype: a.id, gender: a.gender, bodyShape: a.bodyShape, heightScale: a.heightScale,
            skinTone: a.skinTone, hairStyle: a.hairStyle, hairColor: a.hairColor, eyebrowStyle: a.eyebrowStyle,
            mouthStyle: a.mouthStyle, beardStyle: a.beardStyle
          }, "face", false, () => {
            commitChange(c => {
              c.archetype = a.id; c.gender = a.gender; c.bodyShape = a.bodyShape; c.heightScale = a.heightScale;
              c.skinTone = a.skinTone; c.hairStyle = a.hairStyle; c.hairColor = a.hairColor;
              c.eyebrowStyle = a.eyebrowStyle; c.mouthStyle = a.mouthStyle; c.beardStyle = a.beardStyle;
            });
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

      if (avatarCat === "beard_piercing") {
        BEARD_STYLES.forEach(bs => {
          grid.appendChild(makeTileElement(bs.label, cfg.beardStyle === bs.id, { beardStyle: bs.id }, "face", false, () => {
            commitChange(c => { c.beardStyle = bs.id; });
            renderSubcatsAndPanel();
          }));
        });
        PIERCING_EAR_STYLES.forEach(pe => {
          grid.appendChild(makeTileElement(pe.label, cfg.piercingEar === pe.id, { piercingEar: pe.id }, "face", false, () => {
            commitChange(c => { c.piercingEar = pe.id; });
            renderSubcatsAndPanel();
          }));
        });
        PIERCING_NOSE_STYLES.forEach(pn => {
          grid.appendChild(makeTileElement(pn.label, cfg.piercingNose === pn.id, { piercingNose: pn.id }, "face", false, () => {
            commitChange(c => { c.piercingNose = pn.id; });
            renderSubcatsAndPanel();
          }));
        });
        PIERCING_BROW_STYLES.forEach(pb => {
          grid.appendChild(makeTileElement(pb.label, cfg.piercingBrow === pb.id, { piercingBrow: pb.id, glassesStyle: "none" }, "face", false, () => {
            commitChange(c => { c.piercingBrow = pb.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        appendSwatchSection(panelEl, "Bartfarbe", HAIR_COLORS.slice(0, 11), cfg.beardColor, hex => {
          commitChange(c => { c.beardColor = hex; });
          renderSubcatsAndPanel();
        });
        appendSwatchSection(panelEl, "Piercing-Farbe", PIERCING_COLORS, cfg.piercingColor, hex => {
          commitChange(c => { c.piercingColor = hex; });
          renderSubcatsAndPanel();
        });
        const brBox = document.createElement("div");
        brBox.className = "fkb-swatches-box";
        brBox.innerHTML = `<div class="fkb-swatches-title">Brille &amp; Toenung (Schnellwahl)</div><div class="fkb-toggle-row" id="fkbQuickGlassRow"></div>`;
        const qRow = brBox.querySelector("#fkbQuickGlassRow");
        GLASSES_STYLES.forEach(gs => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "fkb-chip" + (cfg.glassesStyle === gs.id ? " on" : "");
          b.textContent = gs.label;
          b.onclick = () => { commitChange(c => { c.glassesStyle = gs.id; }); renderSubcatsAndPanel(); };
          qRow.appendChild(b);
        });
        const tBtn = document.createElement("button");
        tBtn.type = "button";
        tBtn.className = "fkb-chip" + (cfg.glassesTinted ? " on" : "");
        tBtn.textContent = cfg.glassesTinted ? "Toenung: An" : "Toenung: Aus";
        tBtn.onclick = () => { commitChange(c => { c.glassesTinted = !c.glassesTinted; if (c.glassesStyle === "none") c.glassesStyle = "wayfarer"; }); renderSubcatsAndPanel(); };
        qRow.appendChild(tBtn);
        panelEl.appendChild(brBox);
        return;
      }

      if (avatarCat === "skin_ears") {
        SKIN_TONES.forEach(st => {
          grid.appendChild(makeTileElement(st.label, cfg.skinTone.toLowerCase() === st.hex.toLowerCase(), { skinTone: st.hex }, "face", true, () => {
            commitChange(c => { c.skinTone = st.hex; });
            renderSubcatsAndPanel();
          }));
        });
        EAR_STYLES.forEach(ea => {
          grid.appendChild(makeTileElement("Ohren: " + ea.label, cfg.earStyle === ea.id, { earStyle: ea.id, headwear: "none" }, "face", false, () => {
            commitChange(c => { c.earStyle = ea.id; });
            renderSubcatsAndPanel();
          }));
        });
        EAR_ACCESSORIES.forEach(ec => {
          grid.appendChild(makeTileElement(ec.label, cfg.earAccessory === ec.id, { earAccessory: ec.id, headwear: "none" }, "face", false, () => {
            commitChange(c => { c.earAccessory = ec.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        const detBox = document.createElement("div");
        detBox.className = "fkb-swatches-box";
        detBox.innerHTML = `
          <div class="fkb-swatches-title">Haut-Details (optional)</div>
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

      if (avatarCat === "eyes_brows") {
        EYE_STYLES.forEach(es => {
          grid.appendChild(makeTileElement("Auge: " + es.label, cfg.eyeStyle === es.id, { eyeStyle: es.id, glassesStyle: "none" }, "face", false, () => {
            commitChange(c => { c.eyeStyle = es.id; });
            renderSubcatsAndPanel();
          }));
        });
        EYEBROW_STYLES.forEach(eb => {
          grid.appendChild(makeTileElement("Braue: " + eb.label, cfg.eyebrowStyle === eb.id, { eyebrowStyle: eb.id, glassesStyle: "none" }, "face", false, () => {
            commitChange(c => { c.eyebrowStyle = eb.id; });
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

      if (avatarCat === "nose_mouth") {
        NOSE_STYLES.forEach(ns => {
          grid.appendChild(makeTileElement("Nase: " + ns.label, cfg.noseStyle === ns.id, { noseStyle: ns.id }, "face", false, () => {
            commitChange(c => { c.noseStyle = ns.id; });
            renderSubcatsAndPanel();
          }));
        });
        MOUTH_STYLES.forEach(ms => {
          grid.appendChild(makeTileElement("Mund: " + ms.label, cfg.mouthStyle === ms.id, { mouthStyle: ms.id }, "face", false, () => {
            commitChange(c => { c.mouthStyle = ms.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        return;
      }

      if (avatarCat === "body") {
        BODY_SHAPES.forEach(bs => {
          grid.appendChild(makeTileElement(bs.label, cfg.bodyShape === bs.id, { bodyShape: bs.id }, "full", false, () => {
            commitChange(c => { c.bodyShape = bs.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        const bodyBox = document.createElement("div");
        bodyBox.className = "fkb-swatches-box";
        bodyBox.innerHTML = `
          <div class="fkb-swatches-title">Koerpergroesse (Community-Karte bleibt immer einheitlich gross)</div>
          <div style="margin-top:6px;display:flex;align-items:center;gap:10px;font-size:12px;">
            <span>Groesse:</span>
            <input type="range" id="fkbHeightRange" min="92" max="108" value="${Math.round((cfg.heightScale || 1) * 100)}" style="flex:1;">
            <strong id="fkbHeightVal">${Math.round((cfg.heightScale || 1) * 100)} %</strong>
          </div>
        `;
        const range = bodyBox.querySelector("#fkbHeightRange");
        range.oninput = () => {
          const val = Number(range.value) / 100;
          bodyBox.querySelector("#fkbHeightVal").textContent = range.value + " %";
          commitChange(c => { c.heightScale = val; });
        };
        panelEl.appendChild(bodyBox);
      }
    }

    function renderSelfiePanel() {
      const grid = document.createElement("div");
      grid.className = "fkb-grid";

      if (selfieCat === "poses") {
        SELFIE_POSES.forEach(sp => {
          grid.appendChild(makeTileElement(sp.label, cfg.selfiePose === sp.id, {
            pose: sp.pose, mouthStyle: sp.mouth, eyeStyle: sp.eye, selfiePose: sp.id
          }, "selfie", true, () => {
            commitChange(c => {
              c.selfiePose = sp.id;
              c.pose = sp.pose;
              c.mouthStyle = sp.mouth;
              c.eyeStyle = sp.eye;
              c.cameraView = "selfie";
            });
            renderZoomBar();
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        return;
      }

      if (selfieCat === "framing") {
        [
          { id: "face", label: "Gesicht (Nahaufnahme)" },
          { id: "upper", label: "Oberkoerper & Pose" }
        ].forEach(fr => {
          grid.appendChild(makeTileElement(fr.label, (cfg.selfieCamera || "face") === fr.id, { selfieCamera: fr.id }, "selfie", true, () => {
            commitChange(c => { c.selfieCamera = fr.id; c.cameraView = "selfie"; });
            renderZoomBar();
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        return;
      }

      // Selfie-Hintergruende getrennt von der Haupt-Szenerie waehlbar
      const bgList = [{ id: "use_scene", label: "Wie Szenerie" }].concat(SCENES);
      bgList.forEach(sc => {
        const effBg = sc.id === "use_scene" ? cfg.bgStyle : sc.id;
        grid.appendChild(makeTileElement(sc.label, (cfg.selfieBg || "use_scene") === sc.id, { selfieBg: sc.id, bgStyle: effBg }, "selfie", true, () => {
          commitChange(c => { c.selfieBg = sc.id; c.cameraView = "selfie"; });
          renderZoomBar();
          renderSubcatsAndPanel();
        }));
      });
      panelEl.appendChild(grid);
    }

    function renderPetPanel() {
      const grid = document.createElement("div");
      grid.className = "fkb-grid";
      PET_STYLES.forEach(ps => {
        grid.appendChild(makeTileElement(ps.label, (cfg.petStyle || "none") === ps.id, { petStyle: ps.id }, "full", false, () => {
          commitChange(c => { c.petStyle = ps.id; c.cameraView = "full"; });
          renderZoomBar();
          renderSubcatsAndPanel();
        }));
      });
      panelEl.appendChild(grid);
      appendSwatchSection(panelEl, "Haustier-Farbe", PET_COLORS, cfg.petColor, hex => {
        commitChange(c => { c.petColor = hex; if (c.petStyle === "none") c.petStyle = "dog_puppy"; });
        renderSubcatsAndPanel();
      });
    }

    function renderScenePosePanel() {
      const grid = document.createElement("div");
      grid.className = "fkb-grid";

      if (sceneCat === "places") {
        SCENES.filter(s => s.group === "place").forEach(sc => {
          grid.appendChild(makeTileElement(sc.label, cfg.bgStyle === sc.id, { bgStyle: sc.id }, "full", false, () => {
            commitChange(c => { c.bgStyle = sc.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        return;
      }

      if (sceneCat === "gradients") {
        SCENES.filter(s => s.group === "gradient").forEach(sc => {
          grid.appendChild(makeTileElement(sc.label, cfg.bgStyle === sc.id, { bgStyle: sc.id }, "full", false, () => {
            commitChange(c => { c.bgStyle = sc.id; });
            renderSubcatsAndPanel();
          }));
        });
        panelEl.appendChild(grid);
        return;
      }

      // Posen getrennt vom Hintergrund waehlbar (inkl. Stand, Sitzen, Sport & Selfie)
      POSES.forEach(ps => {
        grid.appendChild(makeTileElement(ps.label, cfg.pose === ps.id, { pose: ps.id }, "full", false, () => {
          commitChange(c => { c.pose = ps.id; });
          renderSubcatsAndPanel();
        }));
      });
      panelEl.appendChild(grid);
    }

    function escHtml(s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function isUserActiveMemberOrAdmin() {
      if (mode === "studio") return { allowed: true, isAdmin: true, reason: "Studio Admin" };
      const u = opts.currentUser || {};
      const role = String(u.role || "").toLowerCase();
      const isAdmin = Boolean(u.isAdmin || role === "admin" || role === "superadmin" || role === "studio_admin" || role === "owner");
      if (isAdmin) return { allowed: true, isAdmin: true, reason: "Admin" };
      if (u.isGuest) return { allowed: false, isAdmin: false, reason: "Gast-Zugang" };
      const st = String(u.accountStatus || "").toLowerCase().trim();
      const blocked = ["interessent", "gast", "guest", "ehemalig", "ehemaliges_mitglied", "former", "gekündigt", "gekuendigt", "inaktiv", "inactive", "gesperrt", "blocked", "pending"];
      if (st && blocked.some(b => st.includes(b))) {
        return { allowed: false, isAdmin: false, reason: `Status „${u.accountStatus}“` };
      }
      const allowed = ["aktiv", "active", "mitglied", "member", "bestandsmitglied", "vip", "premium", "basic", "standard"];
      const ok = !st ? Boolean(u.membershipActive || u.isMember) : allowed.some(a => st.includes(a));
      return { allowed: ok, isAdmin: false, reason: ok ? "Aktives Mitglied" : `Status „${u.accountStatus || "unbekannt"}“` };
    }

    function resolveUserMonthlyLimit() {
      const u = opts.currentUser || {};
      const tariffRaw = String(u.membershipTariffId || u.membershipId || u.membershipType || u.tariff || u.tarif || "standard").toLowerCase().trim();
      const limits = (genPublicCfg && genPublicCfg.tariffLimits && typeof genPublicCfg.tariffLimits === "object")
        ? genPublicCfg.tariffLimits
        : {};
      if (tariffRaw && Object.prototype.hasOwnProperty.call(limits, tariffRaw)) {
        return Math.max(0, Number(limits[tariffRaw]) || 0);
      }
      return Math.max(0, Number(genPublicCfg && genPublicCfg.monthlyLimitDefault != null ? genPublicCfg.monthlyLimitDefault : 3) || 0);
    }

    function compressSelfieFileToBlob(file) {
      return new Promise((resolve, reject) => {
        if (!file || !/^image\/(jpeg|png|webp)$/i.test(file.type || "")) {
          reject(new Error("Bitte ein JPG-, PNG- oder WebP-Foto auswählen."));
          return;
        }
        const img = new Image();
        const objUrl = URL.createObjectURL(file);
        img.onload = () => {
          try {
            const maxDim = 1024;
            let w = img.naturalWidth || img.width || 1024;
            let h = img.naturalHeight || img.height || 1024;
            if (w > maxDim || h > maxDim) {
              const scale = Math.min(maxDim / w, maxDim / h);
              w = Math.max(128, Math.round(w * scale));
              h = Math.max(128, Math.round(h * scale));
            }
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            const ctx = c.getContext("2d");
            ctx.fillStyle = "#11141c";
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            c.toBlob(blob => {
              URL.revokeObjectURL(objUrl);
              if (!blob) { reject(new Error("Bild konnte nicht komprimiert werden.")); return; }
              if (blob.size > 5 * 1024 * 1024) { reject(new Error("Komprimiertes Foto überschreitet 5 MB.")); return; }
              resolve({ blob, dataUrl: c.toDataURL("image/jpeg", 0.85), width: w, height: h });
            }, "image/jpeg", 0.86);
          } catch (err) {
            URL.revokeObjectURL(objUrl);
            reject(err);
          }
        };
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          reject(new Error("Das ausgewählte Foto konnte nicht gelesen werden."));
        };
        img.src = objUrl;
      });
    }

    function renderPhoto3DPanel() {
      const eligibility = isUserActiveMemberOrAdmin();
      const isEnabled = Boolean(genPublicCfg && genPublicCfg.enabled && genPublicCfg.activeMotor && genPublicCfg.activeMotor !== "disabled");
      const isKilled = Boolean(genPublicCfg && genPublicCfg.killSwitch);
      const workerUrl = String((genPublicCfg && genPublicCfg.workerBaseUrl) || "").trim();
      const monthlyLimit = resolveUserMonthlyLimit();
      const usedCount = Math.max(0, Number((genUsage && genUsage.usedCount) || 0));
      const remaining = eligibility.isAdmin ? null : Math.max(0, monthlyLimit - usedCount);
      const hasActiveJob = Boolean(genActiveJob && ["queued", "stylizing", "generating_3d", "rendering_sprites"].includes(genActiveJob.status));
      const presets = [
        { id: "sport_fitness", label: "Sport & Fitness" },
        { id: "casual_street", label: "Casual Street" },
        { id: "studio_coach", label: "Studio Coach" },
        { id: "athletic", label: "Athletisch" }
      ];
      const statusLabels = {
        queued: "In Warteschlange (Cloud-Worker)",
        stylizing: "Schritt 1/3: Einheitliche FitnessKind-Vorlage (Vertex AI)",
        generating_3d: "Schritt 2/3: 3D-Figur wird in der Cloud erzeugt",
        rendering_sprites: "Schritt 3/3: 512x512 Sprites & Qualitäts-Check",
        completed: "Fertig – 3D-BitMe erfolgreich übernommen",
        failed: "Fehlgeschlagen – Kontingent wurde zurückgebucht"
      };
      const progressPct = genActiveJob
        ? Math.max(0, Math.min(100, Number(genActiveJob.progress || (genActiveJob.status === "completed" ? 100 : 12))))
        : 0;
      const canStart = eligibility.allowed
        && !isKilled
        && (isEnabled || eligibility.isAdmin)
        && Boolean(workerUrl)
        && !hasActiveJob
        && !genBusy
        && (eligibility.isAdmin || remaining > 0)
        && Boolean(genSelectedBlob)
        && genConsentChecked;

      let stateBanner = "";
      if (!eligibility.allowed) {
        stateBanner = `<div role="alert" style="background:rgba(229,9,20,0.14);border:1px solid rgba(229,9,20,0.55);color:#fecaca;border-radius:10px;padding:12px;font-size:12px;line-height:1.5;margin-bottom:10px;">
          <strong>Nur für aktive FitnessKind-Mitglieder</strong><br>
          Dein Konto hat aktuell den Status (${escHtml(eligibility.reason)}). Die 1-Klick-Foto-zu-3D-BitMe-Generierung steht ausschließlich aktiven Mitgliedern zur Verfügung – für Gäste, Interessenten und ehemalige Mitglieder wird kein Job gestartet und es entstehen keine Kosten.<br>
          <strong>Nächster Schritt:</strong> Du kannst weiterhin die kostenlosen Cloud-Sprites und den Baukasten nutzen oder am Studio-Empfang eine aktive Mitgliedschaft freischalten.
        </div>`;
      } else if (isKilled) {
        stateBanner = `<div role="alert" style="background:rgba(229,9,20,0.16);border:1px solid rgba(229,9,20,0.6);color:#fecaca;border-radius:10px;padding:10px 12px;font-size:12px;margin-bottom:10px;">
          <strong>Not-Aus-Schalter aktiv:</strong> Die 3D-Cloud-Generierung wurde vom Studio-Admin vorübergehend gestoppt.
        </div>`;
      } else if (!isEnabled) {
        stateBanner = `<div style="background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.5);color:#fde68a;border-radius:10px;padding:10px 12px;font-size:12px;line-height:1.45;margin-bottom:10px;">
          <strong>Aktuell im Studio Manager deaktiviert</strong> (System startet standardmäßig deaktiviert bis nach bestandenem Live-Test).
          ${eligibility.isAdmin ? '<br><span style="color:#86efac;">Admin-Hinweis: Mit konfiguriertem Worker kannst du hier den internen Admin-End-to-End-Test ausführen.</span>' : ""}
        </div>`;
      }

      const activeJobBox = genActiveJob ? `
        <div style="background:#0f172a;border:1px solid ${genActiveJob.status === "failed" ? "rgba(239,68,68,0.6)" : (genActiveJob.status === "completed" ? "rgba(34,197,94,0.6)" : "rgba(59,130,246,0.5)")};border-radius:10px;padding:12px;margin-bottom:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;color:#f8fafc;margin-bottom:6px;">
            <span>${escHtml(statusLabels[genActiveJob.status] || genActiveJob.status || "Status")}</span>
            <span>${progressPct} %</span>
          </div>
          <div style="height:8px;background:#1e293b;border-radius:999px;overflow:hidden;margin-bottom:8px;">
            <div style="height:100%;width:${progressPct}%;background:${genActiveJob.status === "failed" ? "#ef4444" : (genActiveJob.status === "completed" ? "#22c55e" : "#e50914")};transition:width .3s ease;"></div>
          </div>
          <div style="font-size:11px;color:#94a3b8;">
            Job-ID: ${escHtml(genActiveJob.jobId || "-")} · Stand: ${escHtml(genActiveJob.updatedAtBerlin || formatBerlinNow())}
          </div>
          ${genActiveJob.status === "failed" ? `<div role="alert" style="margin-top:8px;font-size:12px;color:#fca5a5;">
            <strong>Ursache:</strong> ${escHtml(genActiveJob.errorGerman || genActiveJob.errorMessageDe || "Erzeugung fehlgeschlagen.")}<br>
            <strong>Nächster Schritt:</strong> ${escHtml(genActiveJob.nextStepGerman || genActiveJob.nextStepDe || "Bitte erneut mit einem gut beleuchteten Frontfoto versuchen.")}
            ${genActiveJob.quotaRefunded ? "<br>Dein Monatskontingent wurde automatisch zurückgebucht." : ""}
          </div>` : ""}
          ${genActiveJob.status === "completed" && genActiveJob.spriteFullUrl ? `<div style="margin-top:8px;font-size:12px;color:#86efac;">
            Dein 3D-BitMe (512x512 Sprite) wurde automatisch übernommen. Dein normales Profilbild bleibt unberührt.
          </div>` : ""}
        </div>
      ` : "";

      panelEl.innerHTML = `
        <div class="fkb-swatches-box" style="margin-top:0;">
          <div class="fkb-swatches-title">1-Klick Foto zu 3D-BitMe (Cloud-Generierung)</div>
          ${stateBanner}
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;background:#0f172a;border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:10px 12px;margin-bottom:10px;font-size:12px;">
            <div>
              <strong style="color:#f8fafc;">Monatskontingent:</strong>
              <span style="color:${eligibility.isAdmin ? "#86efac" : (remaining > 0 ? "#f8fafc" : "#fca5a5")};font-weight:700;">
                ${eligibility.isAdmin ? "Unbegrenzt (Admin)" : `${remaining} von ${monthlyLimit} frei (verbraucht: ${usedCount})`}
              </span>
              <div style="font-size:11px;color:#94a3b8;margin-top:2px;">Max. 1 aktiver Job gleichzeitig · Fehler buchen automatisch zurück</div>
            </div>
            <div style="text-align:right;font-size:11px;color:#94a3b8;">
              <div>Quelle: ${escHtml((genUsageMeta && genUsageMeta.source) || "Cloud Live")}</div>
              <div>Stand: ${escHtml((genPublicCfg && genPublicCfg.updatedAtBerlin) || formatBerlinNow())}</div>
            </div>
          </div>
          ${activeJobBox}
          ${genErrorMsg ? `<div role="alert" style="background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.5);color:#fecaca;border-radius:10px;padding:10px 12px;font-size:12px;margin-bottom:10px;">${escHtml(genErrorMsg)}</div>` : ""}
          ${eligibility.allowed ? `
            <div style="margin-bottom:10px;">
              <div style="font-size:12px;font-weight:700;color:#e2e8f0;margin-bottom:6px;">1. Stil-Vorlage wählen</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                ${presets.map(p => `<button type="button" class="fkb-chip ${genStylePreset === p.id ? "on" : ""}" data-gen-preset="${p.id}">${p.label}</button>`).join("")}
              </div>
            </div>
            <div style="margin-bottom:10px;">
              <div style="font-size:12px;font-weight:700;color:#e2e8f0;margin-bottom:6px;">2. Front-Selfie wählen (privat, max. 5 MB, automatische Löschung)</div>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <label class="fkb-pill-btn" style="cursor:pointer;display:inline-flex;align-items:center;">
                  Foto auswählen
                  <input type="file" id="fkbSelfieFileInput" accept="image/jpeg,image/png,image/webp" style="display:none;">
                </label>
                ${genSelectedPreviewUrl
                  ? `<img src="${genSelectedPreviewUrl}" alt="Gewähltes Foto" style="width:48px;height:48px;object-fit:cover;border-radius:8px;border:1px solid rgba(255,255,255,0.2);">
                     <span style="font-size:11px;color:#86efac;">Foto bereit (${Math.round((genSelectedBlob ? genSelectedBlob.size : 0) / 1024)} KB)</span>`
                  : `<span style="font-size:11px;color:#94a3b8;">Noch kein Foto ausgewählt (JPG, PNG oder WebP)</span>`}
              </div>
            </div>
            <label style="display:flex;align-items:flex-start;gap:8px;background:#0f172a;border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:10px;font-size:11px;color:#cbd5e1;line-height:1.45;margin-bottom:10px;cursor:pointer;">
              <input type="checkbox" id="fkbGenConsentChk" ${genConsentChecked ? "checked" : ""} style="margin-top:2px;">
              <span><strong>Einwilligung &amp; Datenschutz:</strong> ${escHtml(genPublicCfg.privacyNoticeText || "")}</span>
            </label>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
              <button type="button" class="fkb-pill-btn primary" id="fkbBtnStartPhoto3D" ${canStart ? "" : "disabled"} style="opacity:${canStart ? "1" : "0.45"};">
                ${genBusy ? "Startet Cloud-Job…" : "3D-BitMe jetzt erstellen"}
              </button>
              <button type="button" class="fkb-pill-btn" id="fkbBtnRefreshGenState">Status aktualisieren</button>
            </div>
          ` : ""}
        </div>
      `;

      panelEl.querySelectorAll("[data-gen-preset]").forEach(btn => {
        btn.onclick = () => {
          genStylePreset = btn.dataset.genPreset;
          renderPhoto3DPanel();
        };
      });
      const fileInp = panelEl.querySelector("#fkbSelfieFileInput");
      if (fileInp) {
        fileInp.onchange = async ev => {
          const f = ev.target && ev.target.files && ev.target.files[0];
          if (!f) return;
          genErrorMsg = "";
          try {
            const compressed = await compressSelfieFileToBlob(f);
            genSelectedBlob = compressed.blob;
            genSelectedPreviewUrl = compressed.dataUrl;
            renderPhoto3DPanel();
          } catch (err) {
            genErrorMsg = err && err.message ? err.message : "Foto konnte nicht verarbeitet werden.";
            renderPhoto3DPanel();
          }
        };
      }
      const consentChk = panelEl.querySelector("#fkbGenConsentChk");
      if (consentChk) {
        consentChk.onchange = () => {
          genConsentChecked = Boolean(consentChk.checked);
          renderPhoto3DPanel();
        };
      }
      const refreshBtn = panelEl.querySelector("#fkbBtnRefreshGenState");
      if (refreshBtn && typeof opts.onRefreshGeneratorState === "function") {
        refreshBtn.onclick = async () => {
          genErrorMsg = "";
          try {
            await opts.onRefreshGeneratorState();
            setStatus("Cloud-Generator-Status aktualisiert.", false);
          } catch (err) {
            genErrorMsg = (err && err.message) || "Status konnte nicht aktualisiert werden.";
          }
          renderPhoto3DPanel();
        };
      }
      const startBtn = panelEl.querySelector("#fkbBtnStartPhoto3D");
      if (startBtn && typeof opts.onStartPhoto3DGeneration === "function") {
        startBtn.onclick = async () => {
          if (!canStart || genBusy) return;
          genBusy = true;
          genErrorMsg = "";
          renderPhoto3DPanel();
          const idempotencyKey = `gen_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
          try {
            const jobRes = await opts.onStartPhoto3DGeneration({
              blob: genSelectedBlob,
              stylePreset: genStylePreset,
              consentAccepted: true,
              idempotencyKey,
              workerBaseUrl: workerUrl
            });
            if (jobRes && jobRes.job) genActiveJob = jobRes.job;
            genSelectedBlob = null;
            genSelectedPreviewUrl = "";
            setStatus("3D-BitMe-Job gestartet! Du kannst die App schließen – der Fortschritt wird automatisch fortgesetzt.", false);
          } catch (err) {
            const detail = err && err.nextStepDe ? ` Nächster Schritt: ${err.nextStepDe}` : "";
            genErrorMsg = ((err && err.message) || "Job konnte nicht gestartet werden.") + detail;
            setStatus(genErrorMsg, true);
          } finally {
            genBusy = false;
            renderPhoto3DPanel();
          }
        };
      }
    }

    function renderStudioRenderPanel() {
      const tariffs = (aiCfg && aiCfg.tariffLimits && typeof aiCfg.tariffLimits === "object")
        ? aiCfg.tariffLimits
        : { standard: 3, basic: 3, premium: 5, vip: 8 };
      const motorVal = aiCfg.activeMotor || "disabled";
      const healthBox = genWorkerHealth ? `
        <div style="margin-top:8px;padding:10px;border-radius:8px;background:#0f172a;border:1px solid ${genWorkerHealth.ok ? "rgba(34,197,94,0.5)" : "rgba(239,68,68,0.5)"};font-size:11px;color:#e2e8f0;line-height:1.5;">
          <strong>Live-Health-Check (${escHtml(genWorkerHealth.checkedAtBerlin || formatBerlinNow())}):</strong>
          ${genWorkerHealth.ok ? "Erreichbar (HTTP 200)" : `Fehler: ${escHtml(genWorkerHealth.error || "Nicht erreichbar")}`}<br>
          ${genWorkerHealth.ok ? `
            Vertrag: v${escHtml(genWorkerHealth.contractVersion || "1.0.0")} · Region: ${escHtml(genWorkerHealth.region || genWorkerHealth.workerRegion || "europe-west3")} · Vertex: ${escHtml(genWorkerHealth.vertexRegion || "europe-west4")} (${escHtml(genWorkerHealth.vertexModel || "gemini-2.5-flash-image")})<br>
            Queue: ${escHtml(genWorkerHealth.queueMode || "Cloud Pub/Sub Push")} · Aktiv für Mitglieder: <strong>${genWorkerHealth.enabled ? "Ja" : "Nein (Deaktiviert)"}</strong> · Not-Aus: <strong>${genWorkerHealth.killSwitch ? "AKTIV" : "Aus"}</strong><br>
            Secret Manager Keys vorhanden: Meshy = <strong>${(genWorkerHealth.secretsStatus && genWorkerHealth.secretsStatus.meshyConfigured) ? "Ja" : "Nein"}</strong> · Tripo3D = <strong>${(genWorkerHealth.secretsStatus && genWorkerHealth.secretsStatus.tripoConfigured) ? "Ja" : "Nein"}</strong> · Motor B: <strong>${escHtml(genWorkerHealth.motorBStatus || "phase_2_prepared")}</strong>
          ` : ""}
        </div>
      ` : "";

      panelEl.innerHTML = `
        <div class="fkb-swatches-box" style="margin-top:0;">
          <div class="fkb-swatches-title">Prompt-Rendersystem (Asset per Beschreibung erzeugen &amp; in Vorschau prüfen)</div>
          <div style="display:flex;gap:8px;margin-bottom:8px;">
            <input type="text" class="fkb-input" id="fkbPromptInput" placeholder="z. B. Athletin mit Zopf, gelbe Sonnenbrille, Trainingsjacke, Strand, Selfie" value="${escHtml(cfg.promptUsed || "")}">
            <button type="button" class="fkb-pill-btn primary" id="fkbBtnRunPrompt" style="white-space:nowrap;">Rendern</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px;">
            <span style="font-size:12px;color:#94a3b8;">Ausgabeformat:</span>
            <button type="button" class="fkb-chip ${cfg.outputFormat !== "gif" ? "on" : ""}" data-fmt="png">PNG (512x512)</button>
            <button type="button" class="fkb-chip ${cfg.outputFormat === "gif" ? "on" : ""}" data-fmt="gif">Animiertes GIF89a</button>
          </div>
          <div style="margin-top:10px;display:flex;gap:8px;align-items:center;">
            <input type="text" class="fkb-input" id="fkbTemplateName" placeholder="Vorlagen-Name für Studio-Bibliothek (bitme_templates)...">
          </div>
        </div>

        <div class="fkb-swatches-box">
          <div class="fkb-swatches-title">BitMe Cloud-Generierung (Admin-Steuerung · API-Vertrag v1.0.0)</div>
          <div style="font-size:11px;color:#94a3b8;margin-bottom:10px;line-height:1.45;">
            Quelle: Cloud Firestore (<code>webtool_config/bitme_render_provider</code> + öffentlicher Auszug <code>public_config/bitme_generator</code>) · Stand: ${escHtml(aiCfg.updatedAtBerlin || formatBerlinNow())}<br>
            Sicherheit: API-Keys liegen ausschließlich im <strong>Google Cloud Secret Manager</strong> (niemals im Code, Git, Firestore, README oder PDF).
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-bottom:10px;">
            <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#cbd5e1;">
              <span>Aktiver 3D-Motor</span>
              <select class="fkb-input" id="fkbGenMotor">
                <option value="disabled" ${motorVal === "disabled" ? "selected" : ""}>Deaktiviert (Standard vor Live-Test)</option>
                <option value="motor_a_meshy" ${motorVal === "motor_a_meshy" ? "selected" : ""}>Motor A: Meshy API (Cloud)</option>
                <option value="motor_a_tripo" ${motorVal === "motor_a_tripo" ? "selected" : ""}>Motor A: Tripo3D API (Cloud)</option>
                <option value="motor_b_gpu" ${motorVal === "motor_b_gpu" ? "selected" : ""}>Motor B: Eigene GPU [Phase 2 – vorbereitet, noch nicht live]</option>
              </select>
            </label>
            <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#cbd5e1;">
              <span>Cloud-Worker Basis-URL (nur Admin, HTTPS)</span>
              <input type="url" class="fkb-input" id="fkbGenWorkerUrl" placeholder="https://fitnesskind-bitme-3d-worker-...run.app" value="${escHtml(aiCfg.workerBaseUrl || "")}">
            </label>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:14px;margin-bottom:10px;padding:10px;border-radius:8px;background:#0f172a;border:1px solid rgba(255,255,255,0.08);font-size:12px;color:#e2e8f0;">
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
              <input type="checkbox" id="fkbGenEnabled" ${aiCfg.enabled && motorVal !== "disabled" && motorVal !== "motor_b_gpu" ? "checked" : ""}>
              <span>Für aktive Mitglieder freischalten</span>
            </label>
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;color:#fca5a5;">
              <input type="checkbox" id="fkbGenKillSwitch" ${aiCfg.killSwitch ? "checked" : ""}>
              <span><strong>Not-Aus-Schalter (Kill-Switch)</strong></span>
            </label>
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
              <input type="checkbox" id="fkbGenStylize" ${aiCfg.stylizeEnabled !== false ? "checked" : ""}>
              <span>Vertex-AI-Stilisierung vor 3D-Stufe (EU)</span>
            </label>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-bottom:10px;">
            <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#cbd5e1;">
              <span>Standard-Limit / Monat</span>
              <input type="number" min="0" max="50" class="fkb-input" id="fkbGenLimitDef" value="${Number(aiCfg.monthlyLimitDefault != null ? aiCfg.monthlyLimitDefault : 3)}">
            </label>
            <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#cbd5e1;">
              <span>Tarif: Basic</span>
              <input type="number" min="0" max="50" class="fkb-input" id="fkbGenLimitBasic" value="${Number(tariffs.basic != null ? tariffs.basic : 3)}">
            </label>
            <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#cbd5e1;">
              <span>Tarif: Premium</span>
              <input type="number" min="0" max="50" class="fkb-input" id="fkbGenLimitPremium" value="${Number(tariffs.premium != null ? tariffs.premium : 5)}">
            </label>
            <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#cbd5e1;">
              <span>Tarif: VIP</span>
              <input type="number" min="0" max="50" class="fkb-input" id="fkbGenLimitVip" value="${Number(tariffs.vip != null ? tariffs.vip : 8)}">
            </label>
            <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#cbd5e1;">
              <span>Monats-Budgetlimit (€)</span>
              <input type="number" min="0" max="10000" step="1" class="fkb-input" id="fkbGenBudgetEur" value="${Number(aiCfg.globalMonthlyBudgetEur != null ? aiCfg.globalMonthlyBudgetEur : 50)}">
            </label>
            <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#cbd5e1;">
              <span>Schätzkosten/Job (€)</span>
              <input type="number" min="0" max="50" step="0.05" class="fkb-input" id="fkbGenCostEur" value="${Number(aiCfg.estimatedCostPerJobEur != null ? aiCfg.estimatedCostPerJobEur : 0.35)}">
            </label>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-bottom:10px;">
            <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#94a3b8;">
              <span>Secret-Manager-Referenz Meshy (kein Klartext-Key!)</span>
              <input type="text" class="fkb-input" id="fkbGenSecMeshy" value="${escHtml(aiCfg.secretRefMeshy || "projects/fitnessapp-c2e81/secrets/MESHY_API_KEY/versions/latest")}">
            </label>
            <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#94a3b8;">
              <span>Secret-Manager-Referenz Tripo3D (kein Klartext-Key!)</span>
              <input type="text" class="fkb-input" id="fkbGenSecTripo" value="${escHtml(aiCfg.secretRefTripo || "projects/fitnessapp-c2e81/secrets/TRIPO_API_KEY/versions/latest")}">
            </label>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;">
            <button type="button" class="fkb-pill-btn" id="fkbBtnCheckWorkerHealth" ${genHealthChecking ? "disabled" : ""}>
              ${genHealthChecking ? "Prüfe Worker…" : "Live-Health-Check prüfen"}
            </button>
            <button type="button" class="fkb-pill-btn primary" id="fkbBtnSaveAi">Cloud-Generator-Setup speichern</button>
          </div>
          ${healthBox}
        </div>
      `;

      panelEl.querySelector("#fkbBtnRunPrompt").onclick = () => {
        const txt = panelEl.querySelector("#fkbPromptInput").value;
        commitChange(c => Object.assign(c, parsePromptToConfig(txt, c)));
        renderZoomBar();
        setStatus("Prompt gerendert – bitte Vorschau prüfen und bei Zufriedenheit oben auf Speichern klicken.", false);
      };
      panelEl.querySelectorAll("[data-fmt]").forEach(b => {
        b.onclick = () => { commitChange(c => { c.outputFormat = b.dataset.fmt; }); renderStudioRenderPanel(); };
      });
      const healthBtn = panelEl.querySelector("#fkbBtnCheckWorkerHealth");
      if (healthBtn) {
        healthBtn.onclick = async () => {
          const wUrl = panelEl.querySelector("#fkbGenWorkerUrl").value.trim();
          if (!wUrl) { setStatus("Bitte zuerst eine HTTPS Worker-URL eintragen.", true); return; }
          if (typeof opts.onCheckWorkerHealth !== "function") { setStatus("Health-Check-Handler nicht verfügbar.", true); return; }
          genHealthChecking = true;
          renderStudioRenderPanel();
          try {
            genWorkerHealth = await opts.onCheckWorkerHealth(wUrl);
            setStatus("Live-Health-Check erfolgreich abgeschlossen.", false);
          } catch (err) {
            genWorkerHealth = { ok: false, error: (err && err.message) || "Nicht erreichbar", checkedAtBerlin: formatBerlinNow() };
            setStatus("Health-Check fehlgeschlagen: " + genWorkerHealth.error, true);
          } finally {
            genHealthChecking = false;
            renderStudioRenderPanel();
          }
        };
      }
      panelEl.querySelector("#fkbBtnSaveAi").onclick = async () => {
        if (typeof opts.onSaveAiProvider !== "function") return;
        const motor = panelEl.querySelector("#fkbGenMotor").value;
        const enabledRaw = panelEl.querySelector("#fkbGenEnabled").checked;
        if (motor === "motor_b_gpu" && enabledRaw) {
          setStatus("Motor B (Eigene GPU) ist Phase 2 (vorbereitet, noch nicht live) und kann nicht für Mitglieder freigeschaltet werden.", true);
          return;
        }
        const limitDef = Math.max(0, Math.min(50, parseInt(panelEl.querySelector("#fkbGenLimitDef").value, 10) || 0));
        const limitBasic = Math.max(0, Math.min(50, parseInt(panelEl.querySelector("#fkbGenLimitBasic").value, 10) || 0));
        const limitPrem = Math.max(0, Math.min(50, parseInt(panelEl.querySelector("#fkbGenLimitPremium").value, 10) || 0));
        const limitVip = Math.max(0, Math.min(50, parseInt(panelEl.querySelector("#fkbGenLimitVip").value, 10) || 0));
        const payload = {
          activeMotor: motor,
          enabled: motor === "disabled" || motor === "motor_b_gpu" ? false : enabledRaw,
          killSwitch: panelEl.querySelector("#fkbGenKillSwitch").checked,
          stylizeEnabled: panelEl.querySelector("#fkbGenStylize").checked,
          workerBaseUrl: panelEl.querySelector("#fkbGenWorkerUrl").value.trim(),
          monthlyLimitDefault: limitDef,
          tariffLimits: {
            standard: limitDef,
            basic: limitBasic,
            premium: limitPrem,
            vip: limitVip
          },
          globalMonthlyBudgetEur: Math.max(0, Math.min(10000, Number(panelEl.querySelector("#fkbGenBudgetEur").value) || 0)),
          estimatedCostPerJobEur: Math.max(0, Math.min(50, Number(panelEl.querySelector("#fkbGenCostEur").value) || 0.35)),
          motorAPreferred: motor === "motor_a_tripo" ? "tripo" : "meshy",
          secretRefMeshy: panelEl.querySelector("#fkbGenSecMeshy").value.trim(),
          secretRefTripo: panelEl.querySelector("#fkbGenSecTripo").value.trim()
        };
        try {
          aiCfg = await opts.onSaveAiProvider(payload);
          genPublicCfg = Object.assign({}, genPublicCfg, {
            enabled: aiCfg.enabled,
            killSwitch: aiCfg.killSwitch,
            activeMotor: aiCfg.activeMotor,
            workerBaseUrl: aiCfg.workerBaseUrl,
            stylizeEnabled: aiCfg.stylizeEnabled,
            monthlyLimitDefault: aiCfg.monthlyLimitDefault,
            tariffLimits: aiCfg.tariffLimits,
            updatedAtBerlin: aiCfg.updatedAtBerlin
          });
          setStatus("Cloud-Generator-Konfiguration sicher gespeichert (ohne Klartext-Keys).", false);
          renderStudioRenderPanel();
        } catch (err) {
          setStatus("Speichern fehlgeschlagen: " + (err && err.message ? err.message : String(err)), true);
        }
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
      setTemplates: (nextList, meta) => {
        templatesList = Array.isArray(nextList) ? nextList.slice() : [];
        if (meta && typeof meta === "object") templatesMeta = Object.assign({}, templatesMeta, meta);
        templatesError = "";
        renderMainTabs();
        if (mainTab === "cloud_models" || mainTab === "fashion") renderSubcatsAndPanel();
      },
      setTemplatesError: msg => {
        templatesError = String(msg || "Cloud-Sprites konnten nicht geladen werden. Nächster Schritt: Verbindung prüfen und auf „Cloud neu laden“ klicken.");
        renderMainTabs();
        if (mainTab === "cloud_models") renderSubcatsAndPanel();
      },
      setGeneratorPublicConfig: (nextCfg, meta) => {
        if (nextCfg && typeof nextCfg === "object") genPublicCfg = Object.assign({}, genPublicCfg, nextCfg);
        if (meta && typeof meta === "object") genPublicMeta = Object.assign({}, genPublicMeta, meta);
        if (mainTab === "photo_3d") renderPhoto3DPanel();
      },
      setGeneratorUsage: (nextUsage, meta) => {
        if (nextUsage && typeof nextUsage === "object") genUsage = Object.assign({}, genUsage, nextUsage);
        if (meta && typeof meta === "object") genUsageMeta = Object.assign({}, genUsageMeta, meta);
        if (mainTab === "photo_3d") renderPhoto3DPanel();
      },
      setActiveJob: job => {
        genActiveJob = job || null;
        if (job && job.status === "completed" && job.spriteFullUrl) {
          cfg.cloudModel = Object.assign({}, cfg.cloudModel || {}, {
            modelId: job.jobId || "generated_3d",
            title: "Mein 3D-BitMe",
            spriteFullUrl: job.spriteFullUrl,
            spriteHeadUrl: job.spriteHeadUrl || job.spriteFullUrl,
            spriteFullPath: job.spriteFullPath || "",
            spriteHeadPath: job.spriteHeadPath || "",
            catalogVersion: String(job.spriteVersion || Date.now()),
            syncedAtMs: Date.now(),
            syncedAtBerlin: job.updatedAtBerlin || formatBerlinNow()
          });
          savedSnapshot = JSON.stringify(cfg);
          dirty = false;
          redrawMain();
        }
        if (mainTab === "photo_3d") renderPhoto3DPanel();
      },
      setAiProviderConfig: nextAi => {
        if (nextAi && typeof nextAi === "object") aiCfg = Object.assign({}, aiCfg, nextAi);
        if (mainTab === "render") renderStudioRenderPanel();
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
