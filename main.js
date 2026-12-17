"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { app, BrowserWindow, Menu, Notification, dialog, ipcMain, nativeImage, screen, session, shell } = require("electron");

const IS_SMOKE_TEST = process.argv.includes("--smoke-test");
const RENDERER_DIR = path.join(__dirname, "renderer");
const UNPACKED_RENDERER_DIR = RENDERER_DIR.replace("app.asar", "app.asar.unpacked");
const APP_ICON_PNG = path.join(__dirname, "build", "icon.png");
const PREFERRED_PORT = 47820;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".bin": "application/octet-stream",
  ".wasm": "application/wasm",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8"
};

let mainWindow = null;
let splashWindow = null;
let staticServer = null;
let staticBaseUrl = "";
let localHttpErrors = [];
let cachedAppIcon = null;

if (!IS_SMOKE_TEST) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  } else {
    app.on("second-instance", () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        if (!mainWindow.isVisible()) mainWindow.show();
        mainWindow.focus();
      } else if (splashWindow && !splashWindow.isDestroyed()) {
        splashWindow.focus();
      }
    });
  }
}

function getWindowIcon() {
  if (cachedAppIcon) return cachedAppIcon;
  try {
    if (fs.existsSync(APP_ICON_PNG)) {
      const img = nativeImage.createFromPath(APP_ICON_PNG);
      if (img && !img.isEmpty()) {
        cachedAppIcon = img;
        return cachedAppIcon;
      }
    }
  } catch (_) {}
  return undefined;
}

function getAppInstallDir() {
  return app.isPackaged ? path.dirname(process.execPath) : __dirname;
}

function getWindowStatePath() {
  return path.join(app.getPath("userData"), "window-state.json");
}

function resolveLocalCloudConfigPath() {
  const candidates = [
    path.join(app.getPath("userData"), "cloud-config.local.js"),
    path.join(getAppInstallDir(), "cloud-config.local.js"),
    path.join(RENDERER_DIR, "cloud-config.local.js"),
    path.resolve(__dirname, "..", "WebToolFK", "app", "cloud-config.local.js")
  ];
  return candidates.find(p => {
    try { return fs.existsSync(p); } catch (_) { return false; }
  }) || "";
}

function resolveSafeRendererFile(relPath) {
  const cleaned = String(relPath || "").replace(/^\/+/, "");
  const bases = UNPACKED_RENDERER_DIR !== RENDERER_DIR
    ? [UNPACKED_RENDERER_DIR, RENDERER_DIR]
    : [RENDERER_DIR];

  for (const base of bases) {
    const candidate = path.resolve(base, cleaned);
    if (candidate !== base && !candidate.startsWith(base + path.sep)) {
      return { forbidden: true, filePath: "" };
    }
    try {
      const st = fs.statSync(candidate);
      if (st.isFile()) {
        return { forbidden: false, filePath: candidate, stat: st };
      }
    } catch (_) {}
  }
  return { forbidden: false, filePath: "" };
}

function recordHttpError(method, urlPath, code, detail) {
  if (localHttpErrors.length < 50) {
    localHttpErrors.push({ method, url: urlPath, status: code, detail: detail || "" });
  }
}

function createStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const method = String(req.method || "GET").toUpperCase();
      if (method !== "GET" && method !== "HEAD") {
        res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("Method Not Allowed");
      }

      const rawUrl = String(req.url || "/").split("?")[0];
      let relPath = "/";
      try {
        relPath = decodeURIComponent(rawUrl);
      } catch (_) {
        res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("Bad Request");
      }
      if (relPath === "/") relPath = "/webapp.html";

      if (relPath === "/cloud-config.local.js") {
        const cfgPath = resolveLocalCloudConfigPath();
        if (cfgPath) {
          try {
            const st = fs.statSync(cfgPath);
            res.writeHead(200, {
              "Content-Type": "application/javascript; charset=utf-8",
              "Content-Length": st.size,
              "Cache-Control": "no-store"
            });
            if (method === "HEAD") return res.end();
            const stream = fs.createReadStream(cfgPath);
            stream.on("error", () => { if (!res.headersSent) res.writeHead(500); res.end(); });
            return stream.pipe(res);
          } catch (_) {}
        }
        const stub = Buffer.from("// Keine lokale cloud-config.local.js hinterlegt.\n", "utf8");
        res.writeHead(200, {
          "Content-Type": "application/javascript; charset=utf-8",
          "Content-Length": stub.length,
          "Cache-Control": "no-store"
        });
        return method === "HEAD" ? res.end() : res.end(stub);
      }

      const resolved = resolveSafeRendererFile(relPath);
      if (resolved.forbidden) {
        recordHttpError(method, rawUrl, 403, "Path traversal blocked");
        res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("Forbidden");
      }
      if (!resolved.filePath || !resolved.stat) {
        recordHttpError(method, rawUrl, 404, "Not found");
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("Datei nicht gefunden");
      }

      const filePath = resolved.filePath;
      const totalSize = resolved.stat.size;
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";
      const rangeHeader = req.headers && req.headers.range ? String(req.headers.range) : "";

      if (rangeHeader) {
        const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
        if (!match) {
          res.writeHead(416, { "Content-Range": `bytes */${totalSize}` });
          return res.end();
        }
        let start = match[1] ? parseInt(match[1], 10) : 0;
        let end = match[2] ? parseInt(match[2], 10) : totalSize - 1;
        if (!match[1] && match[2]) {
          const suffixLen = parseInt(match[2], 10);
          start = Math.max(0, totalSize - suffixLen);
          end = totalSize - 1;
        }
        if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= totalSize) {
          res.writeHead(416, { "Content-Range": `bytes */${totalSize}` });
          return res.end();
        }
        end = Math.min(end, totalSize - 1);
        const chunkSize = (end - start) + 1;
        res.writeHead(206, {
          "Content-Type": contentType,
          "Content-Length": chunkSize,
          "Content-Range": `bytes ${start}-${end}/${totalSize}`,
          "Accept-Ranges": "bytes",
          "Cache-Control": "no-cache"
        });
        if (method === "HEAD") return res.end();
        const stream = fs.createReadStream(filePath, { start, end });
        stream.on("error", err => {
          recordHttpError(method, rawUrl, 500, err && err.message);
          if (!res.headersSent) res.writeHead(500);
          res.end();
        });
        return stream.pipe(res);
      }

      res.writeHead(200, {
        "Content-Type": contentType,
        "Content-Length": totalSize,
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-cache"
      });
      if (method === "HEAD") return res.end();
      const stream = fs.createReadStream(filePath);
      stream.on("error", err => {
        recordHttpError(method, rawUrl, 500, err && err.message);
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
      stream.pipe(res);
    });

    const onError = err => {
      if (err && err.code === "EADDRINUSE") {
        server.listen(0, "127.0.0.1", () => {
          const addr = server.address();
          resolve({ server, url: `http://127.0.0.1:${addr.port}` });
        });
      } else {
        reject(err);
      }
    };
    server.once("error", onError);
    server.listen(PREFERRED_PORT, "127.0.0.1", () => {
      server.removeListener("error", onError);
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function importCloudConfig() {
  const res = await dialog.showOpenDialog(mainWindow || undefined, {
    title: "cloud-config.local.js auswählen",
    defaultPath: app.getPath("downloads"),
    filters: [{ name: "JavaScript-Konfiguration (*.js)", extensions: ["js"] }],
    properties: ["openFile"]
  });
  if (res.canceled || !res.filePaths || !res.filePaths[0]) {
    return { ok: false, canceled: true };
  }
  const src = res.filePaths[0];
  try {
    const content = fs.readFileSync(src, "utf8");
    if (!content.includes("FITNESSKIND_CLOUD_CONFIG")) {
      return { ok: false, error: "Die gewählte Datei enthält keine gültige FITNESSKIND_CLOUD_CONFIG." };
    }
    const dstDir = app.getPath("userData");
    fs.mkdirSync(dstDir, { recursive: true });
    const dst = path.join(dstDir, "cloud-config.local.js");
    fs.writeFileSync(dst, content, "utf8");
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.reload();
    }
    return { ok: true, path: dst };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : "Konfiguration konnte nicht importiert werden." };
  }
}

function loadWindowState() {
  const fallback = { width: 1280, height: 860, isMaximized: false };
  try {
    const raw = fs.readFileSync(getWindowStatePath(), "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return fallback;
    const width = Math.max(420, Number(parsed.width) || 1280);
    const height = Math.max(680, Number(parsed.height) || 860);
    const state = { width, height, isMaximized: Boolean(parsed.isMaximized) };
    if (typeof parsed.x === "number" && typeof parsed.y === "number") {
      const center = { x: parsed.x + Math.round(width / 2), y: parsed.y + Math.round(height / 2) };
      const disp = screen.getDisplayNearestPoint(center);
      const wa = disp && disp.workArea;
      if (wa && center.x >= wa.x && center.x <= wa.x + wa.width && center.y >= wa.y && center.y <= wa.y + wa.height) {
        state.x = parsed.x;
        state.y = parsed.y;
      }
    }
    return state;
  } catch (_) {
    return fallback;
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed() || IS_SMOKE_TEST) return;
  try {
    const isMax = win.isMaximized();
    const bounds = isMax ? win.getNormalBounds() : win.getBounds();
    const payload = {
      width: Math.max(420, bounds.width || 1280),
      height: Math.max(680, bounds.height || 860),
      x: bounds.x,
      y: bounds.y,
      isMaximized: isMax
    };
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.writeFileSync(getWindowStatePath(), JSON.stringify(payload, null, 2), "utf8");
  } catch (_) {}
}

function attachStandardContextMenu(wc) {
  if (!wc || wc.isDestroyed()) return;
  wc.on("context-menu", (_event, params) => {
    const template = [];
    if (params.isEditable) {
      template.push(
        { label: "Ausschneiden", role: "cut", enabled: params.editFlags && params.editFlags.canCut },
        { label: "Kopieren", role: "copy", enabled: params.editFlags && params.editFlags.canCopy },
        { label: "Einfügen", role: "paste", enabled: params.editFlags && params.editFlags.canPaste },
        { type: "separator" },
        { label: "Alles auswählen", role: "selectAll", enabled: params.editFlags && params.editFlags.canSelectAll }
      );
    } else if (params.selectionText && params.selectionText.trim()) {
      template.push(
        { label: "Kopieren", role: "copy" },
        { label: "Alles auswählen", role: "selectAll" }
      );
    } else {
      template.push(
        { label: "Zurück", enabled: wc.canGoBack(), click: () => wc.goBack() },
        { label: "Neu laden", click: () => wc.reload() },
        { type: "separator" },
        { label: "Alles auswählen", role: "selectAll" }
      );
    }
    Menu.buildFromTemplate(template).popup({ window: BrowserWindow.fromWebContents(wc) || undefined });
  });
}

function configurePermissions() {
  const allowedPerms = new Set([
    "media",
    "notifications",
    "clipboard-read",
    "clipboard-sanitized-write",
    "fullscreen",
    "geolocation"
  ]);
  const isTrustedOrigin = origin => {
    if (!origin) return false;
    if (staticBaseUrl && origin.startsWith(staticBaseUrl)) return true;
    return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(origin);
  };
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const url = (webContents && webContents.getURL()) || "";
    callback(isTrustedOrigin(url) && allowedPerms.has(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission, requestingOrigin) => {
    return isTrustedOrigin(requestingOrigin) && allowedPerms.has(permission);
  });
}

function setSplashStatus(text) {
  if (!splashWindow || splashWindow.isDestroyed()) return;
  try {
    splashWindow.webContents.send("fk-splash:status", String(text || ""));
  } catch (_) {}
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 460,
    height: 290,
    frame: false,
    resizable: false,
    movable: true,
    center: true,
    show: true,
    backgroundColor: "#14141c",
    icon: getWindowIcon(),
    webPreferences: {
      preload: path.join(__dirname, "splash-preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  splashWindow.loadFile(path.join(__dirname, "splash.html"), {
    query: { version: app.getVersion() }
  });
  splashWindow.on("closed", () => { splashWindow = null; });
}

function closeSplashWindow() {
  if (splashWindow && !splashWindow.isDestroyed()) {
    try { splashWindow.close(); } catch (_) {}
    splashWindow = null;
  }
}

function buildAppMenu() {
  const template = [
    {
      label: "FitnessKind App",
      submenu: [
        {
          label: "Mitglieder-App (Home)",
          accelerator: "Alt+Home",
          click: () => mainWindow && staticBaseUrl && mainWindow.loadURL(`${staticBaseUrl}/webapp.html`)
        },
        {
          label: "FitnessKind Webseite",
          click: () => mainWindow && staticBaseUrl && mainWindow.loadURL(`${staticBaseUrl}/webseite.html`)
        },
        { type: "separator" },
        {
          label: "Cloud-Konfiguration importieren (cloud-config.local.js)…",
          click: async () => {
            const res = await importCloudConfig();
            if (res && res.error) {
              dialog.showErrorBox("Cloud-Konfiguration", res.error);
            } else if (res && res.ok && Notification.isSupported()) {
              new Notification({ title: "FitnessKind App", body: "cloud-config.local.js wurde importiert." }).show();
            }
          }
        },
        { label: "Neu laden", accelerator: "CmdOrCtrl+R", click: () => mainWindow && mainWindow.reload() },
        { type: "separator" },
        { label: "Beenden", accelerator: "Alt+F4", click: () => app.quit() }
      ]
    },
    {
      label: "Bearbeiten",
      submenu: [
        { label: "Rückgängig", role: "undo" },
        { label: "Wiederholen", role: "redo" },
        { type: "separator" },
        { label: "Ausschneiden", role: "cut" },
        { label: "Kopieren", role: "copy" },
        { label: "Einfügen", role: "paste" },
        { label: "Alles auswählen", role: "selectAll" }
      ]
    },
    {
      label: "Ordner",
      submenu: [
        { label: "App-Datenordner öffnen", click: () => shell.openPath(app.getPath("userData")) },
        { label: "App-Installationsordner öffnen", click: () => shell.openPath(getAppInstallDir()) }
      ]
    },
    {
      label: "Ansicht",
      submenu: [
        { role: "zoomIn", label: "Vergrößern", accelerator: "CmdOrCtrl+Plus" },
        { role: "zoomOut", label: "Verkleinern", accelerator: "CmdOrCtrl+-" },
        { role: "resetZoom", label: "Originalgröße", accelerator: "CmdOrCtrl+0" },
        { type: "separator" },
        { role: "togglefullscreen", label: "Vollbild", accelerator: "F11" },
        { role: "toggleDevTools", label: "Entwicklertools", accelerator: "CmdOrCtrl+Shift+I" }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function showLoadErrorFallback(win, errDesc) {
  if (!win || win.isDestroyed()) return;
  const safeMsg = String(errDesc || "Seite konnte nicht geladen werden.")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>Ladefehler</title>
  <style>body{margin:0;background:#0e0e14;color:#fff;font-family:"Segoe UI",system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh}
  .card{max-width:460px;padding:28px;border:1px solid #2c2c38;border-radius:14px;background:#1b1b22;text-align:center}
  h2{margin:0 0 10px;font-size:20px}p{margin:0 0 18px;color:#b4b4c6;font-size:14px;line-height:1.5}
  button{background:#e50914;color:#fff;border:0;border-radius:8px;padding:10px 20px;font-size:14px;font-weight:600;cursor:pointer}</style></head>
  <body><div class="card"><h2>FitnessKind App konnte nicht geladen werden</h2><p>${safeMsg}</p>
  <button onclick="location.href='${staticBaseUrl}/webapp.html'">Erneut laden</button></div></body></html>`;
  win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

function createWindow(options = {}) {
  const saved = loadWindowState();
  const winOpts = {
    width: saved.width,
    height: saved.height,
    minWidth: 420,
    minHeight: 680,
    show: false,
    title: "FitnessKind App",
    icon: getWindowIcon(),
    backgroundColor: "#0e0e14",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  };
  if (typeof saved.x === "number" && typeof saved.y === "number") {
    winOpts.x = saved.x;
    winOpts.y = saved.y;
  }

  mainWindow = new BrowserWindow(winOpts);
  attachStandardContextMenu(mainWindow.webContents);

  if (!options.smokeTest) {
    let revealDone = false;
    const revealMain = () => {
      if (revealDone || !mainWindow || mainWindow.isDestroyed()) return;
      revealDone = true;
      if (saved.isMaximized) mainWindow.maximize();
      mainWindow.show();
      mainWindow.focus();
      closeSplashWindow();
    };
    mainWindow.once("ready-to-show", revealMain);
    setTimeout(revealMain, 8000);

    let saveTimer = null;
    const scheduleSave = () => {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => saveWindowState(mainWindow), 250);
    };
    mainWindow.on("resize", scheduleSave);
    mainWindow.on("move", scheduleSave);
    mainWindow.on("close", () => saveWindowState(mainWindow));
  }

  mainWindow.webContents.on("did-fail-load", (_ev, errorCode, errorDescription, _url, isMainFrame) => {
    if (!isMainFrame || errorCode === -3 || options.smokeTest) return;
    showLoadErrorFallback(mainWindow, errorDescription);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!url || url === "about:blank" || (staticBaseUrl && url.startsWith(staticBaseUrl))) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 1280,
          height: 860,
          icon: getWindowIcon(),
          backgroundColor: "#0e0e14",
          webPreferences: {
            preload: path.join(__dirname, "preload.js"),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
          }
        }
      };
    }
    shell.openExternal(url).catch(() => {});
    return { action: "deny" };
  });

  mainWindow.webContents.on("did-create-window", childWin => {
    if (childWin && !childWin.isDestroyed()) {
      attachStandardContextMenu(childWin.webContents);
    }
  });

  mainWindow.on("closed", () => { mainWindow = null; });
  mainWindow.loadURL(`${staticBaseUrl}/webapp.html`);
  return mainWindow;
}

ipcMain.handle("fk-app-desktop:version", () => app.getVersion());

ipcMain.handle("fk-app-desktop:status", () => ({
  isNativeDesktop: true,
  appVersion: app.getVersion(),
  appUrl: staticBaseUrl,
  appDir: getAppInstallDir(),
  userDataDir: app.getPath("userData")
}));

ipcMain.handle("fk-app-desktop:open-folder", async (_ev, target) => {
  const installDir = getAppInstallDir();
  const folderMap = {
    data: app.getPath("userData"),
    app: installDir,
    downloads: app.getPath("downloads")
  };
  const dir = folderMap[target] || installDir;
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
  return await shell.openPath(dir);
});

ipcMain.handle("fk-app-desktop:open-view", (_ev, page) => {
  if (!mainWindow || !staticBaseUrl) return false;
  const file = page === "webseite" ? "webseite.html" : "webapp.html";
  mainWindow.loadURL(`${staticBaseUrl}/${file}`);
  return true;
});

ipcMain.handle("fk-app-desktop:import-cloud-config", async () => {
  return await importCloudConfig();
});

ipcMain.handle("fk-app-desktop:notify", (_ev, payload) => {
  if (Notification.isSupported() && payload && payload.title) {
    new Notification({ title: String(payload.title), body: String(payload.body || "") }).show();
    return true;
  }
  return false;
});

ipcMain.handle("fk-app-desktop:open-external", async (_ev, url) => {
  if (/^https?:\/\//i.test(String(url || ""))) {
    await shell.openExternal(String(url));
    return true;
  }
  return false;
});

function httpRequestProbe(urlStr, method, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(urlStr, { method, headers, timeout: 4000 }, res => {
      const chunks = [];
      res.on("data", c => chunks.push(c));
      res.on("end", () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks)
        });
      });
    });
    req.on("timeout", () => { req.destroy(); reject(new Error("timeout")); });
    req.on("error", reject);
    req.end();
  });
}

async function runSmokeTest() {
  const consoleErrors = [];
  let finished = false;

  const finalize = result => {
    if (finished) return;
    finished = true;
    console.log("SMOKE_RESULT: " + JSON.stringify(result));
    if (staticServer) {
      try { staticServer.close(); } catch (_) {}
      staticServer = null;
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      try { mainWindow.destroy(); } catch (_) {}
    }
    app.exit(result.ok ? 0 : 1);
  };

  setTimeout(() => {
    finalize({
      ok: false,
      error: "Smoke test timeout",
      localHttpErrors,
      consoleErrors
    });
  }, 25000);

  let glbRangeOk = false;
  try {
    const glbUrl = `${staticBaseUrl}/models/BitME_Standard_F1.glb`;
    const headRes = await httpRequestProbe(glbUrl, "HEAD");
    const rangeRes = await httpRequestProbe(glbUrl, "GET", { Range: "bytes=0-3" });
    glbRangeOk =
      headRes.statusCode === 200 &&
      Number(headRes.headers["content-length"] || 0) > 1000000 &&
      rangeRes.statusCode === 206 &&
      rangeRes.body.toString("ascii") === "glTF";
  } catch (_) {
    glbRangeOk = false;
  }

  createWindow({ smokeTest: true });

  mainWindow.webContents.on("console-message", (_ev, level, message) => {
    if (level >= 3) {
      const msg = String(message || "");
      if (/firebase|gstatic|model-viewer|googleapis|offline|YOUR_FIREBASE_WEB_API_KEY|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED/i.test(msg)) {
        return;
      }
      if (consoleErrors.length < 25) consoleErrors.push(msg);
    }
  });

  await new Promise(r => mainWindow.webContents.once("did-finish-load", r));
  await new Promise(r => setTimeout(r, 1500));

  let webappProbe = { webappDomOk: false, ipcOk: false, cloudBridgeOk: false };
  try {
    webappProbe = await mainWindow.webContents.executeJavaScript(`
      (function () {
        return {
          webappDomOk: Boolean(
            document.getElementById("loginScreen") &&
            document.getElementById("appShell") &&
            document.getElementById("community")
          ),
          ipcOk: Boolean(window.FKAppDesktop && window.FKAppDesktop.isNativeDesktop === true),
          cloudBridgeOk: typeof window.FKCloud === "object"
        };
      })();
    `);
  } catch (err) {
    webappProbe.evalError = err && err.message ? err.message : String(err);
  }

  mainWindow.loadURL(`${staticBaseUrl}/webseite.html`);
  await new Promise(r => mainWindow.webContents.once("did-finish-load", r));
  await new Promise(r => setTimeout(r, 1000));

  let webseiteProbe = { webseiteDomOk: false };
  try {
    webseiteProbe = await mainWindow.webContents.executeJavaScript(`
      (function () {
        return {
          webseiteDomOk: Boolean(
            document.querySelector(".top-banner") &&
            document.getElementById("siteSwitchToWebApp")
          )
        };
      })();
    `);
  } catch (err) {
    webseiteProbe.evalError = err && err.message ? err.message : String(err);
  }

  const ok = Boolean(
    webappProbe.webappDomOk &&
    webappProbe.ipcOk &&
    webappProbe.cloudBridgeOk &&
    webseiteProbe.webseiteDomOk &&
    glbRangeOk &&
    localHttpErrors.length === 0
  );

  finalize({
    ok,
    app: "FitnessKind App",
    version: app.getVersion(),
    packaged: app.isPackaged,
    webappDomOk: webappProbe.webappDomOk,
    webseiteDomOk: webseiteProbe.webseiteDomOk,
    ipcOk: webappProbe.ipcOk,
    cloudBridgeOk: webappProbe.cloudBridgeOk,
    glbRangeOk,
    httpErrors: localHttpErrors,
    consoleErrors
  });
}

app.whenReady().then(async () => {
  if (process.platform === "win32") {
    app.setAppUserModelId("de.fitnesskind.webapp.desktop");
  }
  configurePermissions();

  if (!IS_SMOKE_TEST) {
    createSplashWindow();
    setSplashStatus("App-Server wird gestartet…");
  }

  const srv = await createStaticServer();
  staticServer = srv.server;
  staticBaseUrl = srv.url;
  buildAppMenu();

  if (IS_SMOKE_TEST) {
    await runSmokeTest();
    return;
  }

  setSplashStatus("Mitglieder-App wird geladen…");
  createWindow();
});

app.on("before-quit", () => {
  if (staticServer) {
    try { staticServer.close(); } catch (_) {}
    staticServer = null;
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
