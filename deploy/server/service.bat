@echo off
setlocal enableextensions
rem ===========================================================================
rem  service.bat  --  SERVICE mode: run the app as a Windows service (WinSW).
rem  Run from an elevated command prompt ("Run as administrator"); status works without.
rem
rem    service.bat install [--python "<path>\python.exe"] [--winsw "<path>\WinSW-x64.exe"] [--admin <name>]
rem    service.bat start      prepare (deps, backup + migrate) and start; applies a new release
rem    service.bat stop
rem    service.bat restart
rem    service.bat status
rem    service.bat remove     uninstall the service; files, .env and data are kept
rem  See README.txt.
rem ===========================================================================
set "HERE=%~dp0"
set "ACTION="
if /i "%~1"=="install" set "ACTION=ServiceInstall"
if /i "%~1"=="start" set "ACTION=ServiceStart"
if /i "%~1"=="stop" set "ACTION=ServiceStop"
if /i "%~1"=="restart" set "ACTION=ServiceRestart"
if /i "%~1"=="status" set "ACTION=ServiceStatus"
if /i "%~1"=="remove" set "ACTION=ServiceRemove"
if not defined ACTION goto usage
shift
set "PSARGS="

:parse
if "%~1"=="" goto run
if not "%ACTION%"=="ServiceInstall" goto usage
if /i "%~1"=="--python" goto opt_python
if /i "%~1"=="--winsw" goto opt_winsw
if /i "%~1"=="--admin" goto opt_admin
goto usage

:opt_python
if "%~2"=="" goto usage
set PSARGS=%PSARGS% -Python "%~2"
shift
shift
goto parse

:opt_winsw
if "%~2"=="" goto usage
set PSARGS=%PSARGS% -WinSW "%~2"
shift
shift
goto parse

:opt_admin
if "%~2"=="" goto usage
set PSARGS=%PSARGS% -AdminUser "%~2"
shift
shift
goto parse

:run
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%HERE%deploy.ps1" -Action %ACTION% %PSARGS%
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" pause
endlocal & exit /b %RC%

:usage
echo Usage (from an elevated command prompt):
echo   service.bat install [--python "path\python.exe"] [--winsw "path\WinSW-x64.exe"] [--admin name]
echo   service.bat start ^| stop ^| restart ^| status ^| remove
echo.
echo   install   Prepare this folder and install it as a Windows service
echo   start     Apply any new release (deps, backup + migrate) and start
echo   stop      Stop the service (do this before copying in a new release)
echo   restart   Stop, then start
echo   status    Show the service state and whether the app answers
echo   remove    Uninstall the service; files, .env and data are kept
pause
endlocal & exit /b 2
