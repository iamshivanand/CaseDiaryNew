@echo off
setlocal enabledelayedexpansion

title Advocase Super Launcher
cls
echo ==============================================================================
echo      ADVOCASE - COMPLETE APPLICATION STACK SUPER LAUNCHER
echo ==============================================================================
echo.

REM 1. Dynamically retrieve the active Wi-Fi / Local Area IPv4 Address
for /f "tokens=*" %%a in ('powershell -NoProfile -Command "(Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias 'Wi-Fi*' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty IPAddress -First 1)"') do (
    set "LAN_IP=%%a"
)

if "%LAN_IP%"=="" (
    for /f "tokens=*" %%a in ('powershell -NoProfile -Command "(Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias 'Ethernet*' -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notmatch '172\.' } | Select-Object -ExpandProperty IPAddress -First 1)"') do (
        set "LAN_IP=%%a"
    )
)

if "%LAN_IP%"=="" (
    for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4 Address"') do (
        for /f "tokens=1" %%b in ("%%a") do (
            if not "%%b"=="" set "LAN_IP=%%b"
        )
    )
)

if "%LAN_IP%"=="" set "LAN_IP=localhost"

echo [NETWORK CONFIGURATION]
echo   - Local PC URL:      http://localhost:3000
echo   - Wi-Fi LAN URL:     http://%LAN_IP%:3000 (Open on other phones / laptops)
echo   - Backend REST API:  http://%LAN_IP%:3000/api
echo   - Metro Bundler:     http://%LAN_IP%:8081
echo   - PostgreSQL DB:     localhost:5432
echo   - pgAdmin 4:         http://localhost:5050
echo.
echo ==============================================================================
echo   LAUNCHING 4 VISIBLE DESKTOP WINDOWS...
echo ==============================================================================
echo.

echo [1/4] Starting PostgreSQL and pgAdmin in Docker...
start "Advocase [1. Docker and DB]" powershell.exe -NoExit -ExecutionPolicy Bypass -File "%~dp0scripts\launcher\run-docker.ps1"

echo [2/4] Starting Next.js Web App and REST API (:3000 on 0.0.0.0)...
start "Advocase [2. Next.js Web & API :3000]" powershell.exe -NoExit -ExecutionPolicy Bypass -File "%~dp0scripts\launcher\run-web.ps1"

echo [3/4] Starting React Native Metro Bundler (:8081)...
start "Advocase [3. Metro Bundler :8081]" powershell.exe -NoExit -ExecutionPolicy Bypass -File "%~dp0scripts\launcher\run-metro.ps1"

echo [4/4] Starting Android Emulator and Advocase App...
start "Advocase [4. Android Emulator & App]" powershell.exe -NoExit -ExecutionPolicy Bypass -File "%~dp0scripts\launcher\run-android.ps1"

echo.
echo ==============================================================================
echo   [SUCCESS] ALL 4 SERVICES LAUNCHED IN SEPARATE WINDOWS ON YOUR SCREEN!
echo.
echo   To access from any phone or laptop on your Wi-Fi:
echo   --^> Open Chrome / Safari and go to: http://%LAN_IP%:3000
echo ==============================================================================
echo.
if not "%1"=="--no-pause" pause
