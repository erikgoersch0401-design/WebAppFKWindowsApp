# WebAppFK Windows App (`WebAppFKWindowsApp`)

> **Letzter GitHub-Upload:** Zuletzt am **17. Dezember 2026 um 09:30 Uhr (MEZ)** auf GitHub (`origin/main`) hochgeladen – inklusive nativer Blitz-/Glühbirnen-Startanimation („FitnessKind · MEMBER-APP“), automatischer Update-Meldung mit Zahlen-Counter, rotem Energie-Wellen-Ladebalken ohne Zeitlogik und bestandenem gepacktem `--smoke-test`.

> **Automatisierter Monitoring- & WhatsApp-Reminder (10-Minuten-Intervall):**  
> Dieses README sowie die READMEs von [`FitnessKindV6`](https://github.com/erikgoersch0401-design/FitnessKindV6), [`WebToolFK`](https://github.com/erikgoersch0401-design/WebToolFK) und [`WebToolFKWindowsApp`](https://github.com/erikgoersch0401-design/WebToolFKWindowsApp) werden alle **10 Minuten** über GitHub ausgelesen, sodass der KI-Bot alle **10 Minuten** eine Status-Erinnerung per **WhatsApp** senden kann.

Eigenständige **native Windows-Desktop-Anwendung (Electron)** für Mitglieder, Kundenservice & Webseite (`webapp.html` & `webseite.html`) als separates Desktop-Programm – unabhängig vom Studiomanager (`WebToolFKWindowsApp`) und funktional 1:1 identisch mit der Browser-WebApp sowie dem aktuellen `FitnessKindV6`-Standard.

## So startest du es
- **Richtiger Desktop-Ordner:** Öffne auf deinem PC den Ordner **`WebAppFKWindowsApp`**.
- **Option 1 – Richtig auf Windows installieren (empfohlen):** Doppelklick auf **`Setup-Installieren.cmd`** (oder direkt auf **`dist\FitnessKind-App-Setup-1.0.0.exe`**). Damit startet der Standard-Windows-Setup-Assistent. Nach der Installation findest du das Programm **FitnessKind App** dauerhaft auf dem **Desktop** und im **Startmenü → FitnessKind**.
- **Option 2 – Direkt ohne Installation starten:** Doppelklick auf **`Start-FitnessKind-App-Windows.cmd`** direkt im Ordner **`WebAppFKWindowsApp`** (startet sofort `dist\win-unpacked\FitnessKind App.exe`, falls gebaut, bzw. richtet die lokale Laufzeit einmalig ein und hält bei Fehlern sauber an).

## Einmalige Installation & Start unter Windows
### Variante A – Standard Windows Setup-Assistent (empfohlen)
1. **Setup direkt starten:** Doppelklick auf **`Setup-Installieren.cmd`** (oder direkt `dist\FitnessKind-App-Setup-1.0.0.exe` starten, falls bereits gebaut).
2. **Standard-Setup-Bildschirme durchklicken:** Sprache wählen (Deutsch/Englisch), Willkommen-Bildschirm, Lizenz-/Nutzungshinweis annehmen, Installationsordner wählen und Desktop- sowie Startmenü-Verknüpfungen (`FitnessKind App`) anlegen.
3. **Automatischer Abschluss & Deinstallation:** Die App startet direkt mit dem nativen Startup-Splashscreen (`splash.html`), eigenem Windows-Icon (`build\icon.ico`) und lässt sich regulär über **Windows Apps & Features** sauber deinstallieren.
   *(Optional die Datei `cloud-config.local.js` über das App-Menü **FitnessKind App → Cloud-Konfiguration importieren…** auswählen oder nach `%APPDATA%\FitnessKind App\` legen.)*

### Variante B – Direktstart aus dem Quellordner / GitHub Actions Build
1. **Node.js einmalig installieren:** Mindestens **Node.js 18 LTS / 20 LTS** von `https://nodejs.org/de/download` herunterladen und installieren (falls noch nicht auf dem PC vorhanden).
2. **Repository herunterladen / klonen:**
   ```cmd
   git clone https://github.com/erikgoersch0401-design/WebAppFKWindowsApp.git
   ```
3. **App oder Setup lokal erzeugen:**
   - Doppelklick auf **`Start-FitnessKind-App-Windows.cmd`** (prüft Node.js, richtet Electron ein und startet direkt) **oder**
   - **`npm.cmd run build:win`** (erzeugt `dist\FitnessKind-App-Setup-1.0.0.exe`; automatische CI-Builds laufen ebenfalls über `.github/workflows/build-windows-setup.yml`).

## Enthaltene Funktionen (1:1 zu WebApp & Android `FitnessKindV6`)
- **Separates Desktop-Programm (`127.0.0.1:47820`):** Lädt die komplette FitnessKind WebApp (`webapp.html`), Webseite (`webseite.html`) sowie alle BitME 3D-Avatare (`models/`) mit Firebase Echtzeit-Cloud-Sync.
- **Community = Experience:** Zentrierter Header mit „Deine Storie“, volle 24h-Stories-Leiste (Mehrfachauswahl & Vollbild-Viewer), schwebende Experience Left Bar mit Augen-Toggle, Feed Full-Bleed, Moments 15er-Endlos-Mosaik + vergrößerte Blur-Vorschau, 3-Schritt-Beitrags-Flow (6 Live-Filter, Umfrage & KI-Banner) sowie „Mein Bereich“ & Fremdprofil mit rotierenden Orbit-Blasen, 160-Zeichen-Bio-Vorschau, Social-Icons, Highlights-Wechselcontainer, 1×2-Raster, Erste-Beitrags-Glocke und Kundenservice-E-Mail-Kopie-Schalter.
- **Native Windows-Integration (`window.FKAppDesktop`):** Menüwechsel zwischen Mitglieder-App und Webseite, direktes Öffnen von App-Datenordner & App-Programmordner über das Menü **Ordner** (`openFolder`), Systembenachrichtigungen und externes Link-Handling.
- **Kein Geheimnis im Git-Repo:** `cloud-config.local.js` ist per `.gitignore` ausgeschlossen und wird lokal aus `%APPDATA%\FitnessKind App` bzw. dem Nachbarordner nachgeladen.

## Synchronisation mit `WebToolFK`
```cmd
npm.cmd run sync-web
```

## Offene Folgepunkte (Abgleich & Desktop-Benennung)
- [ ] **Member-App noch genauer an Android (`FitnessKindV6`) anpassen:** Die **Member-App** (`webapp.html` / `WebAppFKWindowsApp`) muss später noch einmal Punkt für Punkt gegen die aktuelle Android-App (`FitnessKindV6`) gegengeprüft und angeglichen werden – einige Funktionen stehen noch auf älterem Stand und neuere Android-Funktionen sind teils noch nicht vollständig bzw. nicht exakt umgesetzt.
- [ ] **App auf dem Desktop passend zum Start-Untertitel benennen:** Künftig vor einem Build bzw. Update-Release den Windows-App- und Desktop-Verknüpfungsnamen (`productName` / Verknüpfung inklusive `%APPDATA%`-Migration) passend zum Untertitel der Startanimation als **FitnessKind Member-App** festlegen, damit Desktop-Name und Startscreen exakt übereinstimmen.

## Update-Log

- **2026-12-17, ca. 07:30 Uhr CET (Coding Bro):** Coding Bro wertet ab jetzt alle 10 Minuten alle vier FitnessKind-Projekte auf GitHub aus (FitnessKindV6, WebToolFK, WebToolFKWindowsApp, WebAppFKWindowsApp) und gibt Erik eine Zusammenfassung. Ab hier hatte Coding Bro keine neueste Information mehr als die Stände App/WebTool 7-Uhr-Update vom 17.12.2026 und die beiden neu dazugekommenen Windows-Apps. Neue Stände bitte wie bisher mit Zeitstempel hier eintragen, damit die 10-Minuten-Auswertung sie sicher findet.
- [x] 2026-12-17 07:43 Merge mit Coding Bro (`fecb236`) & 1:1-Experience-Sync abgeschlossen (`webapp.html`, `webapp-experience.js`, `cloud-sync.js`, BitME 3D, `window.FKAppDesktop.openFolder`, einmalige Windows-Installationsanleitung & 10-Minuten-Monitoring-Regel auf `origin/main` gepusht).
- [x] 2026-12-17 08:16 Produktives Windows-Desktop-Upgrade & Standard-NSIS-Setup abgeschlossen: Multi-Auflösungs-Icon (`build/icon.ico`), NSIS-Assistentengrafiken (`installerSidebar.bmp`, `installerHeader.bmp`, `license.txt`), `Setup-Installieren.cmd`, `rcedit`-`afterPack`-Hook, nativer Startup-Splashscreen (`splash.html`), Single-Instance-Lock, Fensterzustands-Persistenz (`window-state.json`), gepackter Static-Server (`app.asar` + `app.asar.unpacked` mit `HEAD`/`Range 206` für BitME-3D-GLBs), Berechtigungs- & Kontextmenü-Integration, `cloud-config.local.js`-Import-Menü, GitHub-Actions-Workflow (`.github/workflows/build-windows-setup.yml`) sowie erfolgreicher Build (`FitnessKind-App-Setup-1.0.0.exe`) und verifizierter `--smoke-test` der gepackten `.exe` (`ok: true`, `webappDomOk: true`, `webseiteDomOk: true`, `glbRangeOk: true`, `httpErrors: []`).
- [x] 2026-12-17 08:26 `Start-FitnessKind-App-Windows.cmd` gehärtet (direkter Start der gebauten `dist\win-unpacked\FitnessKind App.exe` mit Fallback & Fehler-Pause) und `## So startest du es`-Anleitung ganz oben im `README.md` ergänzt.
- [x] 2026-12-17 08:43 Cloud-Key-Problem in installierten Windows-Apps behoben & App-Updater ergänzt: Automatische Erkennung/Übernahme von `cloud-config.local.js` aus `Desktop\WebToolFK` nach `%APPDATA%`, neue IPC-Methoden `saveCloudApiKey`, `checkForUpdates` (ignoriert reine README-Commits) und `installAppUpdate` in `main.js`/`preload.js`, Dialog **Cloud-Key & App-Updater** (`#s-updater`) + **System & Daten** (`#s-sys`) in App-Einstellungen & Burger-Menü, Menüpunkt **Nach Updates suchen…**, `build-meta.json`-Tracking, vollständiger Neu-Build (`FitnessKind-App-Setup-1.0.0.exe`) sowie gepackter Live-Smoke-Test bestanden (`ok: true`, `updaterDomOk: true`, `webappDomOk: true`, `webseiteDomOk: true`, `glbRangeOk: true`, `httpErrors: []`).
- [x] 2026-12-17 08:53 Einheitliches neues FitnessKind-Desktop- & Setup-Icon (Schild mit Hantel & Glühbirne, synchron zu Android `FitnessKindV6` und `WebToolFKWindowsApp`) in `build\icon.ico`, `build\icon.png`, `build\installerSidebar.bmp` und `build\installerHeader.bmp` eingebunden, `FitnessKind-App-Setup-1.0.0.exe` neu gebaut (`425.427.330` Bytes) und per `--smoke-test` verifiziert (`ok: true`, `updaterDomOk: true`, `webappDomOk: true`, `webseiteDomOk: true`, `glbRangeOk: true`, `httpErrors: []`).
- [x] 2026-12-17 09:07 Updater in **App Einstellungen** (`#btnLoginSheetUpdater`) & **Menü** (`#btnMenuHeaderUpdater`) oben links auf Header-Höhe als reines Download-Vektor-SVG ohne Textbeschriftung platziert sowie Live-Fortschrittsbalken mit Restzeit-Anzeige (`onUpdateProgress` / `fk-app-desktop:update-progress` in `main.js` & `preload.js`) integriert, `renderer/` per SHA-256 1:1 mit `WebToolFK` synchronisiert, `FitnessKind-App-Setup-1.0.0.exe` neu gebaut (`425.430.221` Bytes) und per gepacktem `--smoke-test` verifiziert (`ok: true`, `webappDomOk: true`, `updaterDomOk: true`, `menuPlacementOk: true`, `progressBarOk: true`, `webseiteDomOk: true`, `glbRangeOk: true`, `httpErrors: []`).
- [x] 2026-12-17 09:30 Native Startanimation (`splash.html` / `splash-preload.js`, lautlos, ohne Desktop-Vorspann) mit Blitz-Zündung, Glühbirnen-Flash, Funken, **FitnessKind** + roter Leuchtlinie + Untertitel **MEMBER-APP** und rotem Energie-Ladebalken umgesetzt; Zeit-/Restzeitlogik im Updater komplett entfernt (`onUpdateProgress`), automatische Update-Prüfung mit Windows-Benachrichtigung, Banner (`#waUpdateBanner`) und Zahlen-Counter (`updateCount` / `onUpdateAvailable` in `main.js` & `preload.js`) eingebaut, `FitnessKind-App-Setup-1.0.0.exe` neu gebaut (`425.433.653` Bytes) und per `--smoke-test` verifiziert (`ok: true`, `webappDomOk: true`, `updaterDomOk: true`, `menuPlacementOk: true`, `progressBarOk: true`, `updateCounterOk: true`, `webseiteDomOk: true`, `glbRangeOk: true`, `httpErrors: []`). Offene Folgepunkte für Android-Detailabgleich und künftige Desktop-Benennung als **FitnessKind Member-App** ergänzt.
