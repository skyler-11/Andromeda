@echo off
setlocal enableextensions
rem ===========================================================================
rem  setup.bat  --  BLACKBOX mode: prepare this folder and run the app in THIS window.
rem
rem    setup.bat [--no-start] [--admin <name>] [--python "<path>\python.exe"]
rem
rem  Creates .env (generated secret) and .venv, checks the configuration, backs up and
rem  migrates the database, asks for the first administrator on a new database, then serves
rem  the app on http://127.0.0.1:<APP_PORT>/ until you press Ctrl+C or close the window.
rem  Safe to re-run; this is also how a new release is applied. Later starts: run.bat.
rem  For a Windows service use service.bat instead. See README.txt.
rem ===========================================================================
set "HERE=%~dp0"
set "PSARGS="

:parse
if "%~1"=="" goto run
if /i "%~1"=="--no-start" goto opt_nostart
if /i "%~1"=="--admin" goto opt_admin
if /i "%~1"=="--python" goto opt_python
goto usage

:opt_nostart
set PSARGS=%PSARGS% -NoStart
shift
goto parse

:opt_admin
if "%~2"=="" goto usage
set PSARGS=%PSARGS% -AdminUser "%~2"
shift
shift
goto parse

:opt_python
if "%~2"=="" goto usage
set PSARGS=%PSARGS% -Python "%~2"
shift
shift
goto parse

:run
title App setup
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%HERE%deploy.ps1" -Action Setup %PSARGS%
set "RC=%ERRORLEVEL%"
echo.
pause
endlocal & exit /b %RC%

:usage
echo Usage: setup.bat [--no-start] [--admin name] [--python "path\python.exe"]
echo   --no-start   Prepare everything but do not start (start later with run.bat)
echo   --admin      First administrator username (default: admin)
echo   --python     Python 3.12+ x64 to build .venv with
pause
endlocal & exit /b 2
