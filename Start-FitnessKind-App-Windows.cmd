@echo off
setlocal EnableExtensions
chcp 65001 >nul
title FitnessKind App (Native Windows-App)
cd /d "%~dp0"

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

echo [2/2] Starte FitnessKind App...
call npm.cmd start
