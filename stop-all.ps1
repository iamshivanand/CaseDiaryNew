<#
.SYNOPSIS
  Advocase Clean Stop Script: Terminates all running project services and frees ports.
.PARAMETER Docker
  Optional switch. If specified, also stops Docker PostgreSQL and pgAdmin containers.
#>

param (
    [switch]$Docker
)

$ErrorActionPreference = "Continue"

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   🛑 ADVOCASE - STOPPING ALL RUNNING SERVICES            " -ForegroundColor Red
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

# Helper to kill process by port
function Stop-ProcessOnPort {
    param([int]$Port, [string]$ServiceName)
    
    $conns = Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue
    if ($conns) {
        $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -gt 0 }
        foreach ($procId in $pids) {
            try {
                $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
                if ($p) {
                    Write-Host "Stopping $ServiceName (PID $procId, Process: $($p.ProcessName)) on port $Port..." -ForegroundColor Yellow
                    Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
                }
            } catch {
                # Ignore if process already exited
            }
        }
        Write-Host "[OK] Port $Port freed for $ServiceName." -ForegroundColor Green
    } else {
        Write-Host "[OK] Port $Port ($ServiceName) was already free." -ForegroundColor DarkGray
    }
}

# 1. Kill Next.js on port 3000
Stop-ProcessOnPort -Port 3000 -ServiceName "Next.js Web / API"

# 2. Kill Metro Bundler on port 8081
Stop-ProcessOnPort -Port 8081 -ServiceName "Expo Metro Bundler"

# 3. Kill any lingering adb logcat streaming processes
$logcats = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match "adb logcat" -and $_.Name -match "adb|powershell" }
if ($logcats) {
    foreach ($lc in $logcats) {
        Write-Host "Stopping orphaned logcat stream (PID $($lc.ProcessId))..." -ForegroundColor Yellow
        Stop-Process -Id $lc.ProcessId -Force -ErrorAction SilentlyContinue
    }
}

# 4. Optional: Stop Docker containers if requested
if ($Docker) {
    Write-Host "Stopping Docker containers (postgres, pgadmin)..." -ForegroundColor Yellow
    docker compose stop postgres pgadmin
    Write-Host "[OK] Docker containers stopped." -ForegroundColor Green
} else {
    Write-Host "[INFO] Docker containers kept running (pass -Docker to stop them as well)." -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "[COMPLETE] All application services stopped and ports freed." -ForegroundColor Green
Write-Host ""
