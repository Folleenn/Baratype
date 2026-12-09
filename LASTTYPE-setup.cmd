@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "launcher.ps1" -Setup
if errorlevel 1 pause
