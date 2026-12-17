@echo off
setlocal EnableExtensions
chcp 65001 >nul
title FitnessKind Member App - Windows Setup
cd /d "%~dp0"

set "SETUP_EXE=dist\FitnessKind-Member-App-Setup-1.0.0.exe"

if not exist "package.json" (
  if exist "%SETUP_EXE%" goto :launch_setup
  echo [FEHLER] package.json wurde im aktuellen Ordner nicht gefunden!
  echo Aktueller Ordner: %CD%
  echo Bitte die ZIP-Datei zuerst vollstaendig entpacken ^(Rechtsklick -^> Alle extrahieren...^)
  echo und Setup-Installieren.cmd danach im entpackten Ordner starten.
  pause
  exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
  if exist "%SETUP_EXE%" goto :launch_setup
  echo [FEHLER] Node.js fehlt! Download: https://nodejs.org/de/download
  pause
  exit /b 2
)

where npm.cmd >nul 2>&1
if errorlevel 1 (
  if exist "%SETUP_EXE%" goto :launch_setup
  echo [FEHLER] npm.cmd wurde nicht im PATH gefunden! Bitte Node.js LTS neu installieren.
  pause
  exit /b 2
)

set "NEED_BUILD=1"
if exist "%SETUP_EXE%" (
  node -e "const fs=require('fs'),p=require('path');const exeT=fs.statSync(process.argv[1]).mtimeMs;let maxT=0;const scan=d=>{if(!fs.existsSync(d))return;const st=fs.statSync(d);if(st.isDirectory()){for(const f of fs.readdirSync(d))scan(p.join(d,f));}else if(st.mtimeMs>maxT)maxT=st.mtimeMs;};['renderer','main.js','preload.js','package.json'].forEach(scan);process.exit(maxT>exeT?1:0);" "%SETUP_EXE%"
  if not errorlevel 1 set "NEED_BUILD=0"
)

if "%NEED_BUILD%"=="0" goto :launch_setup

set "NEED_INSTALL=0"
if not exist "node_modules\electron" set "NEED_INSTALL=1"
if not exist "node_modules\electron-builder" set "NEED_INSTALL=1"
if "%NEED_INSTALL%"=="1" (
  echo [1/2] Installiere Electron- und Setup-Abhaengigkeiten ^(einmalig^)...
  call npm.cmd install
  if errorlevel 1 (
    echo [FEHLER] npm install fehlgeschlagen.
    pause
    exit /b 1
  )
)

echo [2/2] Erstelle aktuellen Windows Setup-Installer ^(%SETUP_EXE%^)...
call npm.cmd run build:win
if errorlevel 1 (
  echo [FEHLER] Erstellung des Windows Setup-Installers fehlgeschlagen.
  pause
  exit /b 1
)

:launch_setup
if not exist "%SETUP_EXE%" (
  for %%F in (dist\*Setup*.exe) do set "SETUP_EXE=%%F"
)
if not exist "%SETUP_EXE%" (
  echo [FEHLER] Setup-Datei wurde nicht gefunden: %SETUP_EXE%
  echo Inhalt von dist\:
  if exist "dist" dir /b "dist"
  pause
  exit /b 1
)
echo Starte Standard-Windows-Setup: %SETUP_EXE%
start "" "%SETUP_EXE%"
