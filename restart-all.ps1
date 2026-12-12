<#
.SYNOPSIS
  Advocase Clean Restart Script: Stops all services and restarts them fresh.
.PARAMETER Windows
  Optional switch. Opens separate native PowerShell windows instead of tabs.
.PARAMETER Docker
  Optional switch. Also restarts Docker containers.
#>

param (
    [switch]$Windows,
    [switch]$Docker
)

$ErrorActionPreference = "Continue"
$RootPath = $PSScriptRoot
if (-not $RootPath) {
    $RootPath = (Get-Location).Path
}

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   🔄 ADVOCASE - CLEAN RESTART (STOP & REBOOT)            " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Stop all services
$stopScript = Join-Path $RootPath "stop-all.ps1"
if ($Docker) {
    & $stopScript -Docker
} else {
    & $stopScript
}

# 2. Wait for OS socket cleanup
Write-Host "Waiting 2 seconds for network sockets to recycle..." -ForegroundColor DarkGray
Start-Sleep -Seconds 2

# 3. Smart Start
$startScript = Join-Path $RootPath "start-all.ps1"
if ($Windows) {
    & $startScript -Windows -Force
} else {
    & $startScript -Force
}
