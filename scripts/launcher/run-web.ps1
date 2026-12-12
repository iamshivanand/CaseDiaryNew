$host.UI.RawUI.WindowTitle = "Advocase [Next.js Web & API :3000]"
$WebPath = (Resolve-Path "$PSScriptRoot\..\..\casediary-web").Path
Set-Location $WebPath

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   [TAB 2] Next.js Web Application and API Server (:3000) " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""
# Robust LAN IP detection (Wi-Fi / Ethernet)
$lanIp = (Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias 'Wi-Fi*' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty IPAddress -First 1)
if (-not $lanIp) {
    $lanIp = (Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias 'Ethernet*' -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notmatch '172\.' } | Select-Object -ExpandProperty IPAddress -First 1)
}
if (-not $lanIp) {
    try {
        $ipLines = ipconfig | Select-String "IPv4 Address"
        foreach ($line in $ipLines) {
            if ($line -match ':\s*([0-9]+\.[0-9]+\.[0-9]+\.[0-9]+)') {
                $cand = $matches[1].Trim()
                if ($cand -notmatch '^(169\.254|127\.|172\.)') {
                    $lanIp = $cand
                    break
                }
            }
        }
    } catch {}
}
if (-not $lanIp) {
    $lanIp = "192.168.1.8"
}

# Auto-whitelist current LAN IP in next.config.ts if missing
$nextConfigPath = Join-Path $WebPath "next.config.ts"
if ((Test-Path $nextConfigPath) -and ($lanIp -ne "localhost")) {
    try {
        $content = Get-Content $nextConfigPath -Raw
        if ($content -notmatch [regex]::Escape("`"$lanIp`"")) {
            $replacement = "    `"$lanIp:3000`",`r`n    `"$lanIp`",`r`n    `"localhost:3000`","
            $content = $content -replace '    "localhost:3000",', $replacement
            Set-Content -Path $nextConfigPath -Value $content -NoNewline
        }
    } catch {}
}

Write-Host "Local URL:    http://localhost:3000" -ForegroundColor Green
Write-Host "LAN URL:      http://$($lanIp):3000 (Open on other laptops / phones on same Wi-Fi)" -ForegroundColor Green
Write-Host "API Endpoint: http://$($lanIp):3000/api" -ForegroundColor Green
Write-Host ""
Write-Host "Starting Next.js server bound to 0.0.0.0 (all network interfaces)..." -ForegroundColor Cyan

npm run dev
