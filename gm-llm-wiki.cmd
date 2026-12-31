@echo off
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 from https://nodejs.org/ and try again.
  pause
  exit /b 1
)
call npm start -- --open
if errorlevel 1 pause
