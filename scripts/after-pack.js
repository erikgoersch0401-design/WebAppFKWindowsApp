"use strict";

const path = require("path");
const fs = require("fs");
const rceditMod = require("rcedit");

const rcedit = typeof rceditMod === "function" ? rceditMod : (rceditMod && rceditMod.rcedit);

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "win32") return;
  if (typeof rcedit !== "function") {
    throw new Error("rcedit function export not found");
  }
  const pkg = require(path.join(context.packager.projectDir, "package.json"));
  const exeName = `${context.packager.appInfo.productFilename}.exe`;
  const exePath = path.join(context.appOutDir, exeName);
  const iconPath = path.join(context.packager.projectDir, "build", "icon.ico");
  if (!fs.existsSync(exePath)) return;

  const opts = {
    "version-string": {
      ProductName: pkg.productName || pkg.name,
      FileDescription: pkg.description || pkg.productName || pkg.name,
      CompanyName: "FitnessKind",
      OriginalFilename: exeName,
      InternalName: pkg.name
    },
    "file-version": pkg.version || "1.0.0",
    "product-version": pkg.version || "1.0.0"
  };
  if (fs.existsSync(iconPath)) {
    opts.icon = iconPath;
  }

  await rcedit(exePath, opts);
  console.log(`[after-pack] Windows-Icon & Metadaten gesetzt: ${exeName}`);
};
