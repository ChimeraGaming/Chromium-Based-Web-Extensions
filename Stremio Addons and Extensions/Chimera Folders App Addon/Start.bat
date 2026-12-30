@echo off
title Chimera Folders App Addon
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required.
  echo Install it from https://nodejs.org and run this file again.
  pause
  exit /b 1
)
set CHIMERA_OPEN_PAGE=1
node addon.js
pause
