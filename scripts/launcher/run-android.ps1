$host.UI.RawUI.WindowTitle = "Advocase [Android App and Logcat]"
$RootPath = (Resolve-Path "$PSScriptRoot\..\..").Path
Set-Location $RootPath

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   [TAB 4] Android Emulator, Reverse and Live Logcat      " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

$AvdName = "Small_Phone"
$EmuPath = "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe"

# 1. Check Emulator
$devices = adb devices
if ($devices -notmatch 'emulator-\d+\s+device') {
    Write-Host "No active emulator found. Launching '$AvdName'..." -ForegroundColor Yellow
    if (Test-Path $EmuPath) {
        Start-Process $EmuPath -ArgumentList "-avd", $AvdName, "-no-snapshot-load"
    } else {
        Start-Process emulator -ArgumentList "@$AvdName"
    }
    Write-Host "Waiting for emulator to connect..." -ForegroundColor Cyan
    adb wait-for-device
    Write-Host "Waiting for Android boot to finish..." -ForegroundColor Cyan
    $booted = $false
    while (-not $booted) {
        Start-Sleep -Seconds 2
        try {
            $prop = (adb shell getprop sys.boot_completed 2>$null)
            if ($prop -and $prop.Trim() -eq "1") {
                $booted = $true
            }
        } catch {}
    }
    Write-Host "[OK] Android OS is fully booted!" -ForegroundColor Green
} else {
    Write-Host "[OK] Android emulator is already connected and online!" -ForegroundColor Green
}

# 2. Port Forwarding
Write-Host ""
Write-Host "Setting up ADB reverse ports (8081 Metro, 3000 Web API)..." -ForegroundColor Cyan
adb reverse tcp:8081 tcp:8081
adb reverse tcp:3000 tcp:3000
Write-Host "[OK] Reverse port forwarding active!" -ForegroundColor Green

# 3. Wait for Metro Bundler to be ready
Write-Host ""
Write-Host "Waiting for Metro Bundler to start listening on port 8081..." -ForegroundColor Cyan
$metroReady = $false
$retries = 0
while (-not $metroReady -and $retries -lt 30) {
    $conn = Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue
    if ($conn) {
        $metroReady = $true
        break
    }
    Start-Sleep -Seconds 1
    $retries++
}

if ($metroReady) {
    Write-Host "[OK] Metro Bundler is online!" -ForegroundColor Green
} else {
    Write-Host "[NOTE] Metro Bundler still starting up, proceeding..." -ForegroundColor Yellow
}

# Re-verify port forwarding after Metro is online
adb reverse tcp:8081 tcp:8081
adb reverse tcp:3000 tcp:3000

# 4. Launch App
Write-Host ""
Write-Host "Launching Advocase app (com.iamshiv.CaseDiary)..." -ForegroundColor Green
adb shell am force-stop com.iamshiv.CaseDiary
adb shell am start -n com.iamshiv.CaseDiary/.MainActivity

# 4. Stream Logcat
Write-Host ""
Write-Host "==========================================================" -ForegroundColor DarkYellow
Write-Host "  STREAMING LIVE REACT NATIVE LOGS AND CRASH TRACES       " -ForegroundColor Yellow
Write-Host "  Press Ctrl+C to stop the log stream                     " -ForegroundColor DarkGray
Write-Host "==========================================================" -ForegroundColor DarkYellow
Write-Host ""
adb logcat -v time -s ReactNative:V ReactNativeJS:V AndroidRuntime:E Advocase:V
