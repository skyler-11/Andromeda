@echo off
rem Build a deployable release into deploy\staging\ (folder + zip). Run on a build machine
rem with Node.js, npm and uv. Options: -NoZip. See deploy\README.md.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0build.ps1" %*
exit /b %ERRORLEVEL%
