# WebAppFK Windows App (`WebAppFKWindowsApp`)

> **Letzter GitHub-Upload:** Zuletzt am **17. Dezember 2026 um 07:36 Uhr (MEZ)** auf GitHub (`origin/main`) hochgeladen – 100 % synchron mit der Browser-WebApp (`WebToolFK/app/webapp.html`) und dem neuesten Android-Stand von `FitnessKindV6`.

> **Automatisierter Monitoring- & WhatsApp-Reminder (10-Minuten-Intervall):**  
> Dieses README sowie die READMEs von [`FitnessKindV6`](https://github.com/erikgoersch0401-design/FitnessKindV6), [`WebToolFK`](https://github.com/erikgoersch0401-design/WebToolFK) und [`WebToolFKWindowsApp`](https://github.com/erikgoersch0401-design/WebToolFKWindowsApp) werden alle **10 Minuten** über GitHub ausgelesen, sodass der KI-Bot alle **10 Minuten** eine Status-Erinnerung per **WhatsApp** senden kann.

Eigenständige **native Windows-Desktop-Anwendung (Electron)** für Mitglieder, Kundenservice & Webseite (`webapp.html` & `webseite.html`) als separates Desktop-Programm – unabhängig vom Studiomanager (`WebToolFKWindowsApp`) und funktional 1:1 identisch mit der Browser-WebApp sowie dem aktuellen `FitnessKindV6`-Standard.

## Einmalige Installation & Start unter Windows
1. **Node.js einmalig installieren:** Mindestens **Node.js 18 LTS** von `https://nodejs.org/de/download` herunterladen und installieren (falls noch nicht auf dem PC vorhanden).
2. **Repository herunterladen / klonen:**
   ```cmd
   git clone https://github.com/erikgoersch0401-design/WebAppFKWindowsApp.git
   ```
   *(Optional die Datei `cloud-config.local.js` für Firebase nach `%APPDATA%\FitnessKind App\` legen.)*
3. **App starten (automatische Ersteinrichtung):** Doppelklick auf **`Start-FitnessKind-App-Windows.cmd`**.
   - Beim ersten Start prüft das Skript automatisch Node.js, lädt einmalig Electron herunter (`npm install`) und öffnet anschließend die **FitnessKind App** im eigenen Windows-Fenster.
   - Jeder weitere Start per Doppelklick öffnet die App sofort.
4. **Optional – Fertige `.exe` (Installer & Portable) bauen:**
   ```cmd
   npm.cmd run build:win
   ```
   Erzeugt im Ordner `dist\` den Windows-Installer (`FitnessKind-App-Setup-1.0.0.exe`) und eine direkt ausführbare Portable-Version.

## Enthaltene Funktionen (1:1 zu WebApp & Android `FitnessKindV6`)
- **Separates Desktop-Programm (`127.0.0.1:47820`):** Lädt die komplette FitnessKind WebApp (`webapp.html`), Webseite (`webseite.html`) sowie alle BitME 3D-Avatare (`models/`) mit Firebase Echtzeit-Cloud-Sync.
- **Community = Experience:** Zentrierter Header mit „Deine Storie“, volle 24h-Stories-Leiste (Mehrfachauswahl & Vollbild-Viewer), schwebende Experience Left Bar mit Augen-Toggle, Feed Full-Bleed, Moments 15er-Endlos-Mosaik + vergrößerte Blur-Vorschau, 3-Schritt-Beitrags-Flow (6 Live-Filter, Umfrage & KI-Banner) sowie „Mein Bereich“ & Fremdprofil mit rotierenden Orbit-Blasen, 160-Zeichen-Bio-Vorschau, Social-Icons, Highlights-Wechselcontainer, 1×2-Raster, Erste-Beitrags-Glocke und Kundenservice-E-Mail-Kopie-Schalter.
- **Native Windows-Integration (`window.FKAppDesktop`):** Menüwechsel zwischen Mitglieder-App und Webseite, direktes Öffnen von App-Datenordner & App-Programmordner über das Menü **Ordner** (`openFolder`), Systembenachrichtigungen und externes Link-Handling.
- **Kein Geheimnis im Git-Repo:** `cloud-config.local.js` ist per `.gitignore` ausgeschlossen und wird lokal aus `%APPDATA%\FitnessKind App` bzw. dem Nachbarordner nachgeladen.

## Synchronisation mit `WebToolFK`
```cmd
npm.cmd run sync-web
```
