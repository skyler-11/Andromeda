@echo off
setlocal enableextensions
rem ===========================================================================
rem  run.bat  --  BLACKBOX mode: start the app again in THIS window (no install steps).
rem  Serves http://127.0.0.1:<APP_PORT>/ until Ctrl+C or the window is closed.
rem  Run setup.bat first, and again after copying in a new release.
rem ===========================================================================
title App running
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy.ps1" -Action Run
set "RC=%ERRORLEVEL%"
echo.
pause
endlocal & exit /b %RC%
