"use strict";

const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile, spawn } = require("child_process");
const { app, BrowserWindow, Menu, Notification, dialog, ipcMain, nativeImage, screen, session, shell } = require("electron");

const IS_SMOKE_TEST = process.argv.includes("--smoke-test");
const RENDERER_DIR = path.join(__dirname, "renderer");
const UNPACKED_RENDERER_DIR = RENDERER_DIR.replace("app.asar", "app.asar.unpacked");
const APP_ICON_PNG = path.join(__dirname, "build", "icon.png");
const REPO_SLUG = "erikgoersch0401-design/WebAppFKWindowsApp";
const SETUP_PREFIX = "FitnessKind-Member-App-Setup-";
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
let splashCreatedAt = 0;
let updateCheckTimer = null;
let lastNotifiedUpdateCommit = "";
let latestUpdateCheckResult = null;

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

function getWebtoolRootCandidates() {
  const candidates = [path.resolve(__dirname, "..", "WebToolFK")];
  try {
    candidates.push(path.join(app.getPath("desktop"), "WebToolFK"));
  } catch (_) {}
  return Array.from(new Set(candidates));
}

function getLocalDesktopRepoCandidates() {
  const candidates = [];
  if (!app.isPackaged) candidates.push(__dirname);
  try {
    candidates.push(path.join(app.getPath("desktop"), "WebAppFKWindowsApp"));
  } catch (_) {}
  return Array.from(new Set(candidates));
}

function getResolvedLocalRepoDir() {
  return getLocalDesktopRepoCandidates().find(dir => {
    try { return fs.existsSync(path.join(dir, ".git")) && fs.existsSync(path.join(dir, "package.json")); } catch (_) { return false; }
  }) || "";
}

function migrateLegacyUserDataDir() {
  try {
    const newDir = app.getPath("userData");
    const legacyDir = path.join(app.getPath("appData"), "FitnessKind App");
    if (legacyDir === newDir || !fs.existsSync(legacyDir)) return;
    fs.mkdirSync(newDir, { recursive: true });
    for (const fileName of ["cloud-config.local.js", "window-state.json"]) {
      const src = path.join(legacyDir, fileName);
      const dst = path.join(newDir, fileName);
      if (!fs.existsSync(dst) && fs.existsSync(src)) {
        fs.copyFileSync(src, dst);
      }
    }
  } catch (_) {}
}

function resolveLocalCloudConfigPath() {
  const userCfg = path.join(app.getPath("userData"), "cloud-config.local.js");
  const legacyCfg = path.join(app.getPath("appData"), "FitnessKind App", "cloud-config.local.js");
  const candidates = [
    userCfg,
    legacyCfg,
    path.join(getAppInstallDir(), "cloud-config.local.js"),
    path.join(RENDERER_DIR, "cloud-config.local.js"),
    ...getWebtoolRootCandidates().map(dir => path.join(dir, "app", "cloud-config.local.js"))
  ];
  const found = candidates.find(p => {
    try { return fs.existsSync(p); } catch (_) { return false; }
  }) || "";
  if (found && found !== userCfg) {
    try {
      if (!fs.existsSync(userCfg)) {
        fs.mkdirSync(path.dirname(userCfg), { recursive: true });
        fs.copyFileSync(found, userCfg);
      }
    } catch (_) {}
  }
  return found;
}

function getLiveRendererDir() {
  try {
    const dir = path.join(app.getPath("userData"), "live-renderer");
    if (fs.existsSync(path.join(dir, "webapp.html"))) return dir;
  } catch (_) {}
  return "";
}

function resolveSafeRendererFile(relPath) {
  const cleaned = String(relPath || "").replace(/^\/+/, "");
  const liveDir = getLiveRendererDir();
  const bases = [];
  if (liveDir) bases.push(liveDir);
  if (UNPACKED_RENDERER_DIR !== RENDERER_DIR) bases.push(UNPACKED_RENDERER_DIR);
  bases.push(RENDERER_DIR);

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

function buildCloudConfigFileContent(apiKey) {
  const cfg = {
    apiKey: String(apiKey || "").trim(),
    authDomain: "fitnessapp-c2e81.firebaseapp.com",
    projectId: "fitnessapp-c2e81",
    storageBucket: "fitnessapp-c2e81.firebasestorage.app",
    messagingSenderId: "528142173067",
    appId: "1:528142173067:web:fitnesskind-webapp"
  };
  return "window.FITNESSKIND_CLOUD_CONFIG = " + JSON.stringify(cfg, null, 2) + ";\n";
}

function saveCloudApiKey(rawKey) {
  const clean = String(rawKey || "").trim().replace(/^["']+|["']+$/g, "").trim();
  if (!clean || clean === "YOUR_FIREBASE_WEB_API_KEY" || /[\r\n]/.test(clean)) {
    return { ok: false, error: "Bitte einen gültigen Firebase Web API-Key eingeben." };
  }
  const dstDir = app.getPath("userData");
  fs.mkdirSync(dstDir, { recursive: true });
  const dst = path.join(dstDir, "cloud-config.local.js");
  fs.writeFileSync(dst, buildCloudConfigFileContent(clean), "utf8");
  return { ok: true, path: dst };
}

function execFilePromise(file, args, options = {}) {
  return new Promise(resolve => {
    execFile(file, args, Object.assign({ windowsHide: true, timeout: 60000, maxBuffer: 4 * 1024 * 1024 }, options), (err, stdout, stderr) => {
      resolve({
        ok: !err,
        code: err && typeof err.code === "number" ? err.code : (err ? 1 : 0),
        stdout: String(stdout || ""),
        stderr: String(stderr || "")
      });
    });
  });
}

function resolveGhCli() {
  const candidates = [
    "C:\\Program Files\\GitHub CLI\\gh.exe",
    "C:\\Program Files (x86)\\GitHub CLI\\gh.exe",
    "gh"
  ];
  for (const c of candidates) {
    if (c === "gh" || fs.existsSync(c)) return c;
  }
  return "";
}

function readLocalBuildMeta() {
  let meta = { version: app.getVersion(), commit: "", webtoolCommit: "", builtAt: "" };
  try {
    const raw = fs.readFileSync(path.join(__dirname, "build-meta.json"), "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") meta = Object.assign(meta, parsed);
  } catch (_) {}
  if (!meta.commit) {
    const repoDir = getResolvedLocalRepoDir();
    if (repoDir) {
      try {
        const headRef = fs.readFileSync(path.join(repoDir, ".git", "HEAD"), "utf8").trim();
        if (headRef.startsWith("ref: ")) {
          const refPath = path.join(repoDir, ".git", headRef.slice(5).trim());
          if (fs.existsSync(refPath)) meta.commit = fs.readFileSync(refPath, "utf8").trim();
        } else if (/^[0-9a-f]{40}$/i.test(headRef)) {
          meta.commit = headRef;
        }
      } catch (_) {}
    }
  }
  return meta;
}

async function checkForUpdates() {
  const meta = readLocalBuildMeta();
  const localRepoDir = getResolvedLocalRepoDir();
  const ghExe = resolveGhCli();
  let remoteCommit = "";
  let remoteMessage = "";
  let remoteDate = "";
  let remoteVersion = meta.version || app.getVersion();
  let hasReleaseExe = false;
  let releaseTag = "";

  if (ghExe) {
    const commitRes = await execFilePromise(ghExe, ["api", `repos/${REPO_SLUG}/commits/main`]);
    if (commitRes.ok && commitRes.stdout.trim()) {
      try {
        const cData = JSON.parse(commitRes.stdout);
        remoteCommit = String(cData.sha || "").trim();
        remoteMessage = String((cData.commit && cData.commit.message) || "").split("\n")[0].trim();
        remoteDate = String((cData.commit && cData.commit.committer && cData.commit.committer.date) || "").trim();
      } catch (_) {}
    }
    const pkgRes = await execFilePromise(ghExe, ["api", `repos/${REPO_SLUG}/contents/package.json`]);
    if (pkgRes.ok && pkgRes.stdout.trim()) {
      try {
        const pData = JSON.parse(pkgRes.stdout);
        if (pData && pData.content) {
          const decoded = JSON.parse(Buffer.from(pData.content, "base64").toString("utf8"));
          if (decoded && decoded.version) remoteVersion = String(decoded.version);
        }
      } catch (_) {}
    }
    const relRes = await execFilePromise(ghExe, ["release", "list", "--repo", REPO_SLUG, "--limit", "1", "--json", "tagName"]);
    if (relRes.ok && relRes.stdout.trim()) {
      try {
        const relArr = JSON.parse(relRes.stdout);
        if (Array.isArray(relArr) && relArr[0] && relArr[0].tagName) {
          releaseTag = String(relArr[0].tagName);
          hasReleaseExe = true;
        }
      } catch (_) {}
    }
  }

  if (!remoteCommit && localRepoDir) {
    const lsRes = await execFilePromise("git", ["ls-remote", "origin", "refs/heads/main"], { cwd: localRepoDir });
    if (lsRes.ok && lsRes.stdout.trim()) {
      remoteCommit = lsRes.stdout.trim().split(/\s+/)[0] || "";
    }
  }

  if (!remoteCommit) {
    return {
      ok: false,
      currentVersion: app.getVersion(),
      currentCommit: meta.commit || "",
      error: "GitHub konnte nicht abgefragt werden (gh CLI oder Internet prüfen).",
      releaseUrl: `https://github.com/${REPO_SLUG}`
    };
  }

  let hasUpdate = Boolean(remoteVersion && remoteVersion !== app.getVersion());
  let codeCommitCount = 0;
  if (meta.commit && remoteCommit && meta.commit !== remoteCommit) {
    let codeChanged = true;
    if (ghExe) {
      const cmpRes = await execFilePromise(ghExe, ["api", `repos/${REPO_SLUG}/compare/${meta.commit}...${remoteCommit}`]);
      if (cmpRes.ok && cmpRes.stdout.trim()) {
        try {
          const cmpData = JSON.parse(cmpRes.stdout);
          const files = Array.isArray(cmpData.files) ? cmpData.files : [];
          codeChanged = files.some(f => f && f.filename && !/^(README\.md|\.github\/)/i.test(String(f.filename)));
          const commits = Array.isArray(cmpData.commits) ? cmpData.commits : [];
          codeCommitCount = commits.filter(c => {
            const msg = String((c && c.commit && c.commit.message) || "").split("\n")[0].trim();
            return msg && !/^(docs:\s*update README|Merge\b|Coding Bro)/i.test(msg);
          }).length;
          if (codeChanged && codeCommitCount === 0) {
            codeCommitCount = Number(cmpData.ahead_by) || 1;
          }
        } catch (_) {}
      }
    }
    if (!hasUpdate) hasUpdate = codeChanged;
  }
  const updateCount = hasUpdate ? Math.max(1, codeCommitCount || 1) : 0;
  const checkedAtMillis = Date.now();
  let checkedAtBerlin = "";
  let remoteDateBerlin = "";
  try {
    checkedAtBerlin = new Date(checkedAtMillis).toLocaleString("de-DE", {
      timeZone: "Europe/Berlin",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }) + " Uhr (MEZ)";
  } catch (_) {
    checkedAtBerlin = new Date(checkedAtMillis).toISOString();
  }
  if (remoteDate) {
    try {
      const rd = new Date(remoteDate);
      if (!isNaN(rd.getTime())) {
        remoteDateBerlin = rd.toLocaleString("de-DE", {
          timeZone: "Europe/Berlin",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit"
        }) + " Uhr (MEZ)";
      }
    } catch (_) {}
  }

  return {
    ok: true,
    repo: REPO_SLUG,
    currentVersion: app.getVersion(),
    currentCommit: meta.commit || "",
    currentBuiltAt: meta.builtAt || "",
    remoteVersion,
    remoteCommit,
    remoteShortSha: remoteCommit.slice(0, 7),
    remoteDate,
    remoteDateBerlin,
    remoteMessage,
    hasUpdate,
    updateCount,
    source: ghExe ? "GitHub Releases & Compare API" : "Git Remote",
    checkedAtMillis,
    checkedAtBerlin,
    hasReleaseExe,
    releaseTag,
    canAutoUpdate: Boolean(localRepoDir || hasReleaseExe),
    localRepoDir,
    releaseUrl: `https://github.com/${REPO_SLUG}`
  };
}

function emitUpdateAvailable(res) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    try { mainWindow.webContents.send("fk-app-desktop:update-available", res); } catch (_) {}
  }
}

async function runBackgroundUpdateCheck() {
  if (IS_SMOKE_TEST) return;
  try {
    const res = await checkForUpdates();
    if (!res || !res.ok) return;
    latestUpdateCheckResult = res;
    emitUpdateAvailable(res);
    if (res.hasUpdate && res.remoteCommit && res.remoteCommit !== lastNotifiedUpdateCommit) {
      lastNotifiedUpdateCommit = res.remoteCommit;
      const count = Math.max(1, Number(res.updateCount) || 1);
      if (Notification.isSupported()) {
        const n = new Notification({
          title: "FitnessKind Member-App – Update verfügbar",
          body: count === 1
            ? `1 neues Update verfügbar (${res.remoteShortSha || res.remoteVersion || "neu"}).`
            : `${count} neue Updates verfügbar (${res.remoteShortSha || res.remoteVersion || "neu"}).`
        });
        n.on("click", () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            if (!mainWindow.isVisible()) mainWindow.show();
            mainWindow.focus();
          }
        });
        n.show();
      }
    }
  } catch (_) {}
}

function emitUpdateProgress(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    try { mainWindow.webContents.send("fk-app-desktop:update-progress", payload); } catch (_) {}
  }
}

function runStreamingCommand(cmd, args, options = {}, onLine) {
  return new Promise(resolve => {
    const child = spawn(cmd, args, Object.assign({ windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }, options));
    let outBuf = "";
    let errBuf = "";
    let tail = "";
    const pushChunk = (buf, isErr) => {
      const txt = String(buf || "");
      if (isErr) errBuf = (errBuf + txt).slice(-4000);
      else outBuf = (outBuf + txt).slice(-4000);
      tail += txt;
      const lines = tail.split(/\r?\n/);
      tail = lines.pop() || "";
      for (const line of lines) {
        const t = line.trim();
        if (t && typeof onLine === "function") {
          try { onLine(t); } catch (_) {}
        }
      }
    };
    const timer = options.timeout
      ? setTimeout(() => { try { child.kill(); } catch (_) {} }, options.timeout)
      : null;
    child.stdout.on("data", d => pushChunk(d, false));
    child.stderr.on("data", d => pushChunk(d, true));
    child.on("error", err => {
      if (timer) clearTimeout(timer);
      resolve({ ok: false, code: 1, stdout: outBuf, stderr: err ? err.message : "Process error" });
    });
    child.on("exit", code => {
      if (timer) clearTimeout(timer);
      if (tail.trim() && typeof onLine === "function") {
        try { onLine(tail.trim()); } catch (_) {}
      }
      resolve({ ok: code === 0, code: Number(code || 0), stdout: outBuf, stderr: errBuf });
    });
  });
}

async function installAppUpdate() {
  const localRepoDir = getResolvedLocalRepoDir();
  const ghExe = resolveGhCli();
  emitUpdateProgress({ percent: 6, active: true });
  const check = await checkForUpdates();

  if (localRepoDir) {
    let nsisTimer = null;
    try {
      emitUpdateProgress({ percent: 16, active: true });
      const wtDir = getWebtoolRootCandidates().find(d => {
        try { return fs.existsSync(path.join(d, ".git")); } catch (_) { return false; }
      });
      if (wtDir) {
        const stWt = await execFilePromise("git", ["status", "--porcelain"], { cwd: wtDir });
        if (stWt.ok && !stWt.stdout.trim()) {
          await execFilePromise("git", ["pull", "--ff-only", "origin", "master"], { cwd: wtDir });
        }
      }
      const stRepo = await execFilePromise("git", ["status", "--porcelain"], { cwd: localRepoDir });
      if (stRepo.ok && !stRepo.stdout.trim()) {
        const pullRes = await execFilePromise("git", ["pull", "--ff-only", "origin", "main"], { cwd: localRepoDir });
        if (!pullRes.ok) {
          emitUpdateProgress({ percent: 0, active: false, error: true });
          return {
            ok: false,
            error: "Git-Pull fehlgeschlagen: " + (pullRes.stderr || pullRes.stdout || "Bitte manuell prüfen."),
            fallbackUrl: `https://github.com/${REPO_SLUG}`
          };
        }
      }

      emitUpdateProgress({ percent: 28, active: true });

      const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
      let currentPct = 36;
      emitUpdateProgress({ percent: currentPct, active: true });

      const buildRes = await runStreamingCommand(npmCmd, ["run", "build:win"], {
        cwd: localRepoDir,
        shell: true,
        timeout: 300000
      }, line => {
        if (/executing @electron\/rebuild/i.test(line)) {
          currentPct = Math.max(currentPct, 42);
          emitUpdateProgress({ percent: currentPct, active: true });
        } else if (/packaging\s+platform=win32/i.test(line)) {
          currentPct = Math.max(currentPct, 52);
          emitUpdateProgress({ percent: currentPct, active: true });
        } else if (/updating asar integrity/i.test(line)) {
          currentPct = Math.max(currentPct, 64);
          emitUpdateProgress({ percent: currentPct, active: true });
        } else if (/\[after-pack\]/i.test(line)) {
          currentPct = Math.max(currentPct, 72);
          emitUpdateProgress({ percent: currentPct, active: true });
        } else if (/building\s+target=nsis/i.test(line)) {
          currentPct = Math.max(currentPct, 78);
          let nsisTick = 0;
          emitUpdateProgress({ percent: currentPct, active: true });
          if (!nsisTimer) {
            nsisTimer = setInterval(() => {
              nsisTick++;
              const nextPct = Math.min(94, 78 + nsisTick);
              emitUpdateProgress({ percent: nextPct, active: true });
            }, 2000);
          }
        } else if (/building block map/i.test(line)) {
          if (nsisTimer) { clearInterval(nsisTimer); nsisTimer = null; }
          currentPct = Math.max(currentPct, 96);
          emitUpdateProgress({ percent: currentPct, active: true });
        }
      });

      if (nsisTimer) { clearInterval(nsisTimer); nsisTimer = null; }
      if (!buildRes.ok) {
        emitUpdateProgress({ percent: 0, active: false, error: true });
        return {
          ok: false,
          error: "Build fehlgeschlagen: " + (buildRes.stderr || buildRes.stdout).slice(-280),
          fallbackUrl: `https://github.com/${REPO_SLUG}`
        };
      }
      const distDir = path.join(localRepoDir, "dist");
      const setupFiles = fs.existsSync(distDir)
        ? fs.readdirSync(distDir).filter(f => f.startsWith(SETUP_PREFIX) && f.endsWith(".exe"))
        : [];
      if (setupFiles.length) {
        const setupPath = path.join(distDir, setupFiles.sort().slice(-1)[0]);
        emitUpdateProgress({ percent: 100, active: false, done: true });
        const child = spawn(setupPath, [], { cwd: distDir, detached: true, stdio: "ignore", windowsHide: false });
        child.unref();
        setTimeout(() => app.quit(), 1200);
        return { ok: true, launchedSetup: true, setupPath, message: "Neuer Setup-Installer wurde gestartet – App schließt kurz für die Installation." };
      }
    } finally {
      if (nsisTimer) { clearInterval(nsisTimer); nsisTimer = null; }
    }
  }

  if (ghExe && check && check.hasReleaseExe && check.releaseTag) {
    emitUpdateProgress({ percent: 25, active: true });
    const tmpDir = path.join(os.tmpdir(), "fk-webapp-update");
    fs.mkdirSync(tmpDir, { recursive: true });
    const dlRes = await execFilePromise(ghExe, ["release", "download", check.releaseTag, "--repo", REPO_SLUG, "--pattern", "*Setup*.exe", "--dir", tmpDir, "--clobber"], { timeout: 180000 });
    const exeName = fs.existsSync(tmpDir) ? fs.readdirSync(tmpDir).find(f => /\.exe$/i.test(f)) : "";
    if (dlRes.ok && exeName) {
      const setupPath = path.join(tmpDir, exeName);
      emitUpdateProgress({ percent: 100, active: false, done: true });
      const child = spawn(setupPath, [], { cwd: tmpDir, detached: true, stdio: "ignore", windowsHide: false });
      child.unref();
      setTimeout(() => app.quit(), 1200);
      return { ok: true, launchedSetup: true, setupPath, message: "GitHub-Setup-Installer wurde geladen und gestartet." };
    }
  }

  emitUpdateProgress({ percent: 0, active: false, error: true });
  return {
    ok: false,
    error: "Kein direkter Update-Pfad gefunden – GitHub-Repository wird geöffnet.",
    fallbackUrl: `https://github.com/${REPO_SLUG}`
  };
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

function setSplashProgress(percent, statusText) {
  if (!splashWindow || splashWindow.isDestroyed()) return;
  try {
    splashWindow.webContents.send("fk-splash:progress", {
      percent: Number(percent || 0),
      statusText: statusText ? String(statusText) : ""
    });
  } catch (_) {}
}

function createSplashWindow() {
  splashCreatedAt = Date.now();
  splashWindow = new BrowserWindow({
    width: 600,
    height: 390,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    movable: false,
    center: true,
    show: true,
    backgroundColor: "#00000000",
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
      label: "FitnessKind Member App",
      submenu: [
        {
          label: "Member App (Home)",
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
              new Notification({ title: "FitnessKind Member App", body: "cloud-config.local.js wurde importiert." }).show();
            }
          }
        },
        {
          label: "Nach Updates suchen…",
          click: async () => {
            const res = await checkForUpdates();
            if (!res.ok) {
              dialog.showMessageBox(mainWindow || undefined, { type: "warning", title: "App-Updater", message: res.error || "Update-Prüfung fehlgeschlagen." });
              return;
            }
            if (res.hasUpdate) {
              const choice = await dialog.showMessageBox(mainWindow || undefined, {
                type: "info",
                buttons: [res.canAutoUpdate ? "Jetzt aktualisieren" : "Auf GitHub öffnen", "Später"],
                defaultId: 0,
                title: "Update verfügbar",
                message: `Neuer Stand auf GitHub (${res.remoteShortSha || res.remoteVersion}): ${res.remoteMessage || ""}`
              });
              if (choice.response === 0) {
                const inst = await installAppUpdate();
                if (!inst.ok && inst.fallbackUrl) shell.openExternal(inst.fallbackUrl).catch(() => {});
              }
            } else {
              dialog.showMessageBox(mainWindow || undefined, {
                type: "info",
                title: "App-Updater",
                message: `FitnessKind Member App v${res.currentVersion} (${res.remoteShortSha || "aktuell"}) ist auf dem neuesten Stand.`
              });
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
  <body><div class="card"><h2>FitnessKind Member App konnte nicht geladen werden</h2><p>${safeMsg}</p>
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
    title: "FitnessKind Member App",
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
      const remaining = Math.max(0, 2000 - (Date.now() - (splashCreatedAt || Date.now())));
      if (remaining > 0) {
        setTimeout(revealMain, remaining);
        return;
      }
      revealDone = true;
      setSplashProgress(100, "Bereit");
      if (saved.isMaximized) mainWindow.maximize();
      mainWindow.show();
      mainWindow.focus();
      setTimeout(() => closeSplashWindow(), 120);
    };
    mainWindow.once("ready-to-show", revealMain);
    setTimeout(revealMain, 8000);
    mainWindow.webContents.on("did-finish-load", () => {
      if (latestUpdateCheckResult) emitUpdateAvailable(latestUpdateCheckResult);
    });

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

ipcMain.handle("fk-app-desktop:status", () => {
  const meta = readLocalBuildMeta();
  return {
    isNativeDesktop: true,
    appVersion: app.getVersion(),
    currentCommit: meta.commit || "",
    currentBuiltAt: meta.builtAt || "",
    appUrl: staticBaseUrl,
    appDir: getAppInstallDir(),
    userDataDir: app.getPath("userData")
  };
});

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

ipcMain.handle("fk-app-desktop:save-cloud-api-key", (_ev, apiKey) => {
  return saveCloudApiKey(apiKey);
});

ipcMain.handle("fk-app-desktop:check-updates", async () => {
  const res = await checkForUpdates();
  if (res && res.ok) {
    latestUpdateCheckResult = res;
    emitUpdateAvailable(res);
  }
  return res;
});

ipcMain.handle("fk-app-desktop:install-update", async () => {
  return await installAppUpdate();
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

  let webappProbe = { webappDomOk: false, updaterDomOk: false, menuPlacementOk: false, progressBarOk: false, updateCounterOk: false, ipcOk: false, cloudBridgeOk: false };
  try {
    webappProbe = await mainWindow.webContents.executeJavaScript(`
      (function () {
        var loginBtn = document.getElementById("btnLoginSheetUpdater");
        var menuBtn = document.getElementById("btnMenuHeaderUpdater");
        var loginPh = document.querySelector("#s-login-settings .ph");
        var menuPh = document.querySelector("#menuPanel .ph");
        var listUpdater = document.querySelector("#s-login-settings .sheet-body [data-open='s-updater'], #menuPanel > [data-open='s-updater']");
        return {
          webappDomOk: Boolean(
            document.getElementById("loginScreen") &&
            document.getElementById("appShell") &&
            document.getElementById("community")
          ),
          updaterDomOk: Boolean(
            loginBtn &&
            menuBtn &&
            document.getElementById("s-updater") &&
            document.getElementById("waCloudApiKeyInput") &&
            document.getElementById("btnWaCheckUpdates")
          ),
          menuPlacementOk: Boolean(
            loginPh && loginPh.contains(loginBtn) &&
            menuPh && menuPh.contains(menuBtn) &&
            !listUpdater &&
            loginBtn.querySelector("svg") &&
            menuBtn.querySelector("svg") &&
            !(loginBtn.textContent || "").trim() &&
            !(menuBtn.textContent || "").trim()
          ),
          progressBarOk: Boolean(
            document.getElementById("waUpdaterProgressWrap") &&
            document.getElementById("waUpdaterProgressBar") &&
            document.getElementById("waUpdaterWaveCanvas") &&
            !document.getElementById("waUpdaterProgressPct") &&
            !document.getElementById("waUpdaterProgressDetail")
          ),
          updateCounterOk: Boolean(
            document.getElementById("waLoginMenuUpdateBadge") &&
            document.getElementById("waMainMenuUpdateBadge") &&
            document.getElementById("waLoginSheetUpdBadge") &&
            document.getElementById("waMenuHeaderUpdBadge") &&
            document.getElementById("waUpdateBanner") &&
            document.getElementById("waUpdateBannerCount")
          ),
          ipcOk: Boolean(
            window.FKAppDesktop &&
            window.FKAppDesktop.isNativeDesktop === true &&
            typeof window.FKAppDesktop.saveCloudApiKey === "function" &&
            typeof window.FKAppDesktop.checkForUpdates === "function" &&
            typeof window.FKAppDesktop.onUpdateProgress === "function" &&
            typeof window.FKAppDesktop.onUpdateAvailable === "function"
          ),
          cloudBridgeOk: typeof window.FKCloud === "object" && typeof window.FKCloud.saveAndConnectApiKey === "function"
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

  const splashAssetOk = fs.existsSync(path.join(__dirname, "build", "splash-emblem.png"));
  const ok = Boolean(
    webappProbe.webappDomOk &&
    webappProbe.updaterDomOk &&
    webappProbe.menuPlacementOk &&
    webappProbe.progressBarOk &&
    webappProbe.updateCounterOk &&
    splashAssetOk &&
    webappProbe.ipcOk &&
    webappProbe.cloudBridgeOk &&
    webseiteProbe.webseiteDomOk &&
    glbRangeOk &&
    localHttpErrors.length === 0
  );

  finalize({
    ok,
    app: "FitnessKind Member App",
    version: app.getVersion(),
    packaged: app.isPackaged,
    webappDomOk: webappProbe.webappDomOk,
    updaterDomOk: webappProbe.updaterDomOk,
    menuPlacementOk: webappProbe.menuPlacementOk,
    progressBarOk: webappProbe.progressBarOk,
    updateCounterOk: webappProbe.updateCounterOk,
    splashAssetOk,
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
  migrateLegacyUserDataDir();

  if (!IS_SMOKE_TEST) {
    createSplashWindow();
    setSplashProgress(18, "App-Server wird gestartet…");
  }

  const srv = await createStaticServer();
  staticServer = srv.server;
  staticBaseUrl = srv.url;
  buildAppMenu();

  if (IS_SMOKE_TEST) {
    await runSmokeTest();
    return;
  }

  setSplashProgress(80, "Member-App wird geladen…");
  createWindow();
  setTimeout(runBackgroundUpdateCheck, 3500);
  updateCheckTimer = setInterval(runBackgroundUpdateCheck, 10 * 60 * 1000);
});

app.on("before-quit", () => {
  if (updateCheckTimer) {
    clearInterval(updateCheckTimer);
    updateCheckTimer = null;
  }
  if (staticServer) {
    try { staticServer.close(); } catch (_) {}
    staticServer = null;
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
