@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || (
  echo Cannot open the gm-llm-wiki folder.
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 from https://nodejs.org/ and try again.
  popd
  pause
  exit /b 1
)
call npm start -- --open
set "RESULT=%ERRORLEVEL%"
popd
if not "%RESULT%"=="0" pause
exit /b %RESULT%
