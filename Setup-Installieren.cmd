@echo off
setlocal EnableExtensions
chcp 65001 >nul
title FitnessKind Member App - Windows Setup
cd /d "%~dp0"

set "SETUP_EXE=dist\FitnessKind-Member-App-Setup-1.0.0.exe"

if exist "%SETUP_EXE%" goto :launch_setup

where node >nul 2>&1
if errorlevel 1 (
  echo [FEHLER] Node.js fehlt! Download: https://nodejs.org/de/download
  pause
  exit /b 2
)

if not exist "node_modules\electron" (
  echo [1/2] Installiere Electron- und Setup-Abhaengigkeiten ^(einmalig^)...
  call npm.cmd install
  if errorlevel 1 (
    echo [FEHLER] npm install fehlgeschlagen.
    pause
    exit /b 1
  )
)

echo [2/2] Erstelle Windows Setup-Installer ^(%SETUP_EXE%^)...
call npm.cmd run build:win
if errorlevel 1 (
  echo [FEHLER] Erstellung des Windows Setup-Installers fehlgeschlagen.
  pause
  exit /b 1
)

:launch_setup
if not exist "%SETUP_EXE%" (
  echo [FEHLER] Setup-Datei wurde nicht gefunden: %SETUP_EXE%
  pause
  exit /b 1
)
echo Starte Standard-Windows-Setup: %SETUP_EXE%
start "" "%SETUP_EXE%"
