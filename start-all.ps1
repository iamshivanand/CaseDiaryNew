<#
.SYNOPSIS
  Advocase Smart Super-Launcher: Inspects each service terminal and launches any that are missing.
.PARAMETER Windows
  Optional switch. Opens separate native PowerShell windows instead of tabs.
.PARAMETER Force
  Optional switch. Forces launch of all terminals regardless of current status.
#>

param (
    [switch]$Windows,
    [switch]$Force
)

$ErrorActionPreference = "Continue"
$RootPath = $PSScriptRoot
if (-not $RootPath) {
    $RootPath = (Get-Location).Path
}

$WebPath = Join-Path $RootPath "casediary-web"
$DockerScript = Join-Path $RootPath "scripts\launcher\run-docker.ps1"
$WebScript = Join-Path $RootPath "scripts\launcher\run-web.ps1"
$MetroScript = Join-Path $RootPath "scripts\launcher\run-metro.ps1"
$AndroidScript = Join-Path $RootPath "scripts\launcher\run-android.ps1"

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   ADVOCASE - SMART TERMINAL CHECK & LAUNCHER             " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "Root: $RootPath" -ForegroundColor DarkGray
Write-Host "Web:  $WebPath" -ForegroundColor DarkGray
Write-Host ""

# -------------------------------------------------------------
# 1. SMART PROBING (Checks actual port listeners and container health)
# -------------------------------------------------------------
$toLaunch = @()

# Check 1: Docker & DB Terminal
$dockerRunning = $null
try {
    $dockerRunning = docker ps -q -f "name=casediary-postgres" 2>$null
} catch {}

if ($dockerRunning -and (-not $Force)) {
    Write-Host "[RUNNING] Docker PostgreSQL & pgAdmin are ALREADY healthy." -ForegroundColor Green
} else {
    Write-Host "[LAUNCH]  Docker & DB needs start/check. Queueing..." -ForegroundColor Yellow
    $toLaunch += @{ Name = "Docker and DB"; Path = $RootPath; Script = $DockerScript }
}

# Check 2: Next.js Web Terminal (:3000)
$webConn = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($webConn -and (-not $Force)) {
    Write-Host "[RUNNING] Next.js Web server is ALREADY listening on :3000." -ForegroundColor Green
} else {
    if ($webConn) {
        $pids3000 = $webConn | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -gt 0 }
        Stop-Process -Id $pids3000 -Force -ErrorAction SilentlyContinue
    }
    Write-Host "[LAUNCH]  Next.js Web terminal needs launch (:3000). Queueing..." -ForegroundColor Yellow
    $toLaunch += @{ Name = "Next.js Web and API :3000"; Path = $WebPath; Script = $WebScript }
}

# Check 3: React Native Metro Bundler Terminal (:8081)
$metroConn = Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue
if ($metroConn -and (-not $Force)) {
    Write-Host "[RUNNING] Metro Bundler is ALREADY listening on :8081." -ForegroundColor Green
} else {
    if ($metroConn) {
        $pids8081 = $metroConn | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -gt 0 }
        Stop-Process -Id $pids8081 -Force -ErrorAction SilentlyContinue
    }
    Write-Host "[LAUNCH]  Metro Bundler terminal needs launch (:8081). Queueing..." -ForegroundColor Yellow
    $toLaunch += @{ Name = "Metro Bundler :8081"; Path = $RootPath; Script = $MetroScript }
}

# Check 4: Android App & Logcat Terminal
$devs = $null
try {
    $devs = adb devices 2>$null | Select-String -Pattern "device$"
} catch {}

if ($devs -and (-not $Force)) {
    Write-Host "[RUNNING] Android target device is attached and active." -ForegroundColor Green
} else {
    Write-Host "[LAUNCH]  Android App & Logcat terminal needs launch. Queueing..." -ForegroundColor Yellow
    $toLaunch += @{ Name = "Android App and Logcat"; Path = $RootPath; Script = $AndroidScript }
}

Write-Host ""

# -------------------------------------------------------------
# 2. SELECTIVE EXECUTION
# -------------------------------------------------------------
if ($toLaunch.Count -eq 0) {
    $lanIp = (Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias 'Wi-Fi*', 'Ethernet*' -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notmatch '^(169\.254|127\.|172\.27\.)' } | Select-Object -ExpandProperty IPAddress -First 1)
    if (-not $lanIp) {
        try {
            $ipLines = ipconfig | Select-String "IPv4 Address"
            foreach ($line in $ipLines) {
                if ($line -match ':\s*([0-9]+\.[0-9]+\.[0-9]+\.[0-9]+)') {
                    $cand = $matches[1].Trim()
                    if ($cand -notmatch '^(169\.254|127\.|172\.27\.)') {
                        $lanIp = $cand
                        break
                    }
                }
            }
        } catch {}
    }
    if (-not $lanIp) { $lanIp = "10.44.108.231" }
    Write-Host "==========================================================" -ForegroundColor Green
    Write-Host "  ALL 4 SERVICES ARE ALREADY ACTIVE & READY!              " -ForegroundColor Green
    Write-Host "==========================================================" -ForegroundColor Green
    Write-Host "  Local Web App:    http://localhost:3000" -ForegroundColor Cyan
    Write-Host "  LAN Web App:      http://$($lanIp):3000 (Open on other phones / laptops)" -ForegroundColor Green
    Write-Host "  Backend API:      http://$($lanIp):3000/api" -ForegroundColor Green
    Write-Host "  pgAdmin 4:        http://localhost:5050" -ForegroundColor Cyan
    Write-Host "  Metro Bundler:    http://$($lanIp):8081" -ForegroundColor Cyan
    Write-Host "  Emulator:         App in focus (emulator-5554)" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "To restart all terminals fresh, run: npm run restart:windows" -ForegroundColor DarkGray
    Write-Host ""
    return
}

Write-Host "Launching $($toLaunch.Count) missing terminal(s)..." -ForegroundColor Cyan

$wtAvailable = (Get-Command wt.exe -ErrorAction SilentlyContinue) -ne $null

if ($wtAvailable -and (-not $Windows)) {
    Write-Host "Opening $($toLaunch.Count) tab(s) in Windows Terminal..." -ForegroundColor Green
    
    $argParts = @()
    foreach ($item in $toLaunch) {
        $argParts += "new-tab --title `"$($item.Name)`" -d `"$($item.Path)`" powershell -NoExit -ExecutionPolicy Bypass -File `"$($item.Script)`""
    }
    $fullWtArg = $argParts -join " ; "
    
    Start-Process wt.exe -ArgumentList $fullWtArg
    Write-Host "[OK] $($toLaunch.Count) tab(s) launched in Windows Terminal!" -ForegroundColor Green
} else {
    Write-Host "Opening $($toLaunch.Count) separate PowerShell window(s)..." -ForegroundColor Yellow
    foreach ($item in $toLaunch) {
        cmd.exe /c start "$($item.Name)" powershell.exe -NoExit -ExecutionPolicy Bypass -File "$($item.Script)"
        Write-Host "   -> Opened window: $($item.Name)" -ForegroundColor Green
    }
    Write-Host "[OK] All requested windows opened on desktop!" -ForegroundColor Green
}

Write-Host ""
