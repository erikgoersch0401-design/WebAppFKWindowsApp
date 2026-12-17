# WebAppFK Windows App (`WebAppFKWindowsApp`)

Eigenständige Windows-Desktop-Anwendung für Mitglieder, Kundenservice & Webseite (`webapp.html` & `webseite.html`) als separates Desktop-Programm – unabhängig vom Studiomanager (`WebToolFKWindowsApp`).

## Funktionen
- **Separates Desktop-Programm (`127.0.0.1:47820`):** Lädt die FitnessKind WebApp inklusive BitME 3D-Avatare (`models/`), Firebase Cloud-Sync und integrierter Webseiten-Ansicht im eigenen Windows-Fenster.
- **Native Windows-Integration (`window.FKAppDesktop`):** Menüwechsel zwischen Mitglieder-App und Webseite, direktes Öffnen von App-Datenordner & App-Programmordner über das Menü **Ordner** bzw. `openFolder`, Systembenachrichtigungen und externes Link-Handling.
- **Kein Geheimnis im Git-Repo:** `cloud-config.local.js` ist per `.gitignore` ausgeschlossen und wird lokal aus `%APPDATA%\FitnessKind App` bzw. dem Nachbarordner nachgeladen.

## Schnellstart unter Windows
1. Doppelklick auf **`Start-FitnessKind-App-Windows.cmd`** (prüft Node.js, installiert beim Erststart Electron und öffnet die App).
2. Aktuellen Stand aus `..\WebToolFK\app` übernehmen:
   ```cmd
   npm run sync-web
   ```
3. Fertige `.exe` (NSIS-Installer + Portable) erstellen:
   ```cmd
   npm run build:win
   ```
