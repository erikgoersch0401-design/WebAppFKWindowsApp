"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { app, BrowserWindow, Menu, Notification, ipcMain, shell } = require("electron");

const RENDERER_DIR = path.join(__dirname, "renderer");
const PREFERRED_PORT = 47820;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".glb": "model/gltf-binary",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon"
};

let mainWindow = null;
let staticServer = null;
let staticBaseUrl = "";

function resolveLocalCloudConfigPath() {
  const candidates = [
    path.join(app.getPath("userData"), "cloud-config.local.js"),
    path.join(RENDERER_DIR, "cloud-config.local.js"),
    path.resolve(__dirname, "..", "WebToolFK", "app", "cloud-config.local.js")
  ];
  return candidates.find(p => {
    try { return fs.existsSync(p); } catch (_) { return false; }
  }) || "";
}

function createStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rawUrl = String(req.url || "/").split("?")[0];
      let relPath = decodeURIComponent(rawUrl);
      if (relPath === "/") relPath = "/webapp.html";

      if (relPath === "/cloud-config.local.js") {
        const cfgPath = resolveLocalCloudConfigPath();
        if (cfgPath) {
          res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store" });
          return fs.createReadStream(cfgPath).pipe(res);
        }
        res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
        return res.end("// Keine lokale cloud-config.local.js hinterlegt.");
      }

      const safePath = path.resolve(RENDERER_DIR, relPath.replace(/^\/+/, ""));
      if (safePath !== RENDERER_DIR && !safePath.startsWith(RENDERER_DIR + path.sep)) {
        res.writeHead(403);
        return res.end("Forbidden");
      }
      fs.stat(safePath, (err, st) => {
        if (err || !st.isFile()) {
          res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
          return res.end("Datei nicht gefunden");
        }
        const ext = path.extname(safePath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
          "Cache-Control": "no-cache"
        });
        fs.createReadStream(safePath).pipe(res);
      });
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

function buildAppMenu() {
  const template = [
    {
      label: "FitnessKind App",
      submenu: [
        { label: "Mitglieder-App (Home)", click: () => mainWindow && mainWindow.loadURL(`${staticBaseUrl}/webapp.html`) },
        { label: "FitnessKind Webseite", click: () => mainWindow && mainWindow.loadURL(`${staticBaseUrl}/webseite.html`) },
        { type: "separator" },
        { label: "Neu laden", accelerator: "CmdOrCtrl+R", click: () => mainWindow && mainWindow.reload() },
        { label: "Beenden", accelerator: "Alt+F4", click: () => app.quit() }
      ]
    },
    {
      label: "Ordner",
      submenu: [
        { label: "App-Datenordner öffnen", click: () => shell.openPath(app.getPath("userData")) },
        { label: "App-Programmordner öffnen", click: () => shell.openPath(__dirname) }
      ]
    },
    {
      label: "Ansicht",
      submenu: [
        { role: "togglefullscreen", label: "Vollbild" },
        { role: "toggleDevTools", label: "Entwicklertools" }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 420,
    minHeight: 680,
    title: "FitnessKind App",
    backgroundColor: "#0e0e14",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow.loadURL(`${staticBaseUrl}/webapp.html`);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!url || url === "about:blank" || (staticBaseUrl && url.startsWith(staticBaseUrl))) {
      return { action: "allow" };
    }
    shell.openExternal(url).catch(() => {});
    return { action: "deny" };
  });
  mainWindow.on("closed", () => { mainWindow = null; });
}

ipcMain.handle("fk-app-desktop:status", () => ({
  isNativeDesktop: true,
  appUrl: staticBaseUrl,
  appDir: __dirname,
  userDataDir: app.getPath("userData")
}));

ipcMain.handle("fk-app-desktop:open-folder", async (_ev, target) => {
  const folderMap = {
    data: app.getPath("userData"),
    app: __dirname,
    downloads: app.getPath("downloads")
  };
  const dir = folderMap[target] || __dirname;
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
  return await shell.openPath(dir);
});

ipcMain.handle("fk-app-desktop:open-view", (_ev, page) => {
  if (!mainWindow || !staticBaseUrl) return false;
  const file = page === "webseite" ? "webseite.html" : "webapp.html";
  mainWindow.loadURL(`${staticBaseUrl}/${file}`);
  return true;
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

app.whenReady().then(async () => {
  if (process.platform === "win32") {
    app.setAppUserModelId("de.fitnesskind.webapp.desktop");
  }
  const srv = await createStaticServer();
  staticServer = srv.server;
  staticBaseUrl = srv.url;
  buildAppMenu();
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
