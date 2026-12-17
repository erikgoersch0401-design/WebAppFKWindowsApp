@echo off
setlocal EnableExtensions
chcp 65001 >nul
title FitnessKind Member App (Native Windows-App)
cd /d "%~dp0"

if not exist "package.json" (
  echo [FEHLER] package.json nicht gefunden! Bitte die ZIP-Datei zuerst vollstaendig entpacken.
  pause
  exit /b 1
)

set "PACKAGED_EXE=dist\win-unpacked\FitnessKind Member App.exe"
if exist "%PACKAGED_EXE%" (
  echo Starte FitnessKind Member App...
  start "" "%PACKAGED_EXE%"
  exit /b 0
)

where node >nul 2>&1
if errorlevel 1 (
  echo [FEHLER] Node.js fehlt! Download: https://nodejs.org/de/download
  pause
  exit /b 2
)

if not exist "node_modules\electron" (
  echo [1/2] Installiere Electron-Abhaengigkeiten ^(einmalig^)...
  call npm.cmd install
  if errorlevel 1 (
    echo [FEHLER] npm install fehlgeschlagen.
    pause
    exit /b 1
  )
)

if not exist "node_modules\electron\dist\electron.exe" (
  echo [1b/2] Vervollstaendige Electron-Laufzeit...
  call node node_modules\electron\install.js
  if errorlevel 1 (
    echo [FEHLER] Electron-Download fehlgeschlagen.
    pause
    exit /b 1
  )
)

echo [2/2] Starte FitnessKind Member App...
call npm.cmd start
if errorlevel 1 (
  echo [FEHLER] FitnessKind Member App konnte nicht gestartet werden.
  pause
  exit /b 1
)
