$host.UI.RawUI.WindowTitle = "Advocase [Metro Bundler :8081]"
$RootPath = (Resolve-Path "$PSScriptRoot\..\..").Path
Set-Location $RootPath

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   [TAB 3] React Native CLI Metro Packager (:8081)        " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Bundler URL: http://localhost:8081" -ForegroundColor Green
Write-Host "Press 'r' in this window to reload the app at any time." -ForegroundColor DarkYellow
Write-Host ""

npx react-native start
