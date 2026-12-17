"use strict";

const fs = require("fs");
const path = require("path");

const DESKTOP_ROOT = path.resolve(__dirname, "..");
const SOURCE_APP = path.resolve(DESKTOP_ROOT, "..", "WebToolFK", "app");
const TARGET_RENDERER = path.join(DESKTOP_ROOT, "renderer");

const WEBAPP_FILES = [
  "webapp.html",
  "webseite.html",
  "style.css",
  "cloud-sync.js",
  "webapp-experience.js",
  "webseite-edit-bridge.js",
  "emoji-catalog.js",
  "cloud-config.example.js",
  "icon_agilea.jpeg",
  "logo_webtool.png"
];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyTree(srcDir, dstDir) {
  ensureDir(dstDir);
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name);
    const dst = path.join(dstDir, entry.name);
    if (entry.isDirectory()) copyTree(src, dst);
    else if (entry.isFile()) fs.copyFileSync(src, dst);
  }
}

function main() {
  if (!fs.existsSync(SOURCE_APP)) {
    if (fs.existsSync(path.join(TARGET_RENDERER, "webapp.html"))) {
      console.log("[sync-webapp] ../WebToolFK/app nicht vorhanden – nutze bereits synchronisierte renderer/-Dateien.");
      return;
    }
    console.error("[sync-webapp] Fehler: Weder ../WebToolFK/app noch renderer/webapp.html gefunden.");
    process.exit(1);
  }
  ensureDir(TARGET_RENDERER);
  for (const file of WEBAPP_FILES) {
    const src = path.join(SOURCE_APP, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(TARGET_RENDERER, file));
    }
  }
  const srcModels = path.join(SOURCE_APP, "models");
  if (fs.existsSync(srcModels)) {
    copyTree(srcModels, path.join(TARGET_RENDERER, "models"));
  }
  console.log("[sync-webapp] WebApp-, Webseite- & BitME-3D-Dateien erfolgreich nach renderer/ synchronisiert (ohne Geheimschluessel).");
}

main();
