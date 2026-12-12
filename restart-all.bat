@echo off
REM Advocase Clean Restart Launcher
powershell -ExecutionPolicy Bypass -File "%~dp0stop-all.ps1"
timeout /t 2 /nobreak >nul
call "%~dp0start-all.bat"
