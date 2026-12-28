@echo off
title Vinyl Room - TV trial
cd /d "%~dp0"

set "NODE=node"
where node >nul 2>nul
if errorlevel 1 set "NODE=%ProgramFiles%\nodejs\node.exe"
if "%NODE%"=="node" goto check
if exist "%NODE%" goto check
echo.
echo   Vinyl Room needs Node.js, which isn't installed yet.
echo   1. Go to https://nodejs.org and download the LTS version.
echo   2. Run the installer and keep the default choices.
echo   3. Double-click start.bat again.
echo.
pause
exit /b 1

:check
rem First run: make the settings file your Client ID goes in.
if not exist config.json copy config.example.json config.json >nul

rem If this version is already running, just open it. The normal one must be closed first.
curl -s -I --max-time 2 http://127.0.0.1:8000/ | findstr /i /c:"X-Vinyl-Room: 1" >nul
if not errorlevel 1 (
  echo.
  echo   Your normal Vinyl Room is still running.
  echo   Close its black window, then double-click this start.bat again.
  echo.
  pause
  exit /b 1
)
curl -s -I --max-time 2 http://127.0.0.1:8000/ | findstr /i "X-Vinyl-Room" >nul
if not errorlevel 1 (
  start "" http://127.0.0.1:8000
  exit /b 0
)

rem Open the browser a moment after the server starts.
start "" /b cmd /c "ping -n 2 127.0.0.1 >nul & curl -s -I --max-time 5 http://127.0.0.1:8000/ | findstr /i X-Vinyl-Room >nul && start http://127.0.0.1:8000"
"%NODE%" server.mjs
pause
