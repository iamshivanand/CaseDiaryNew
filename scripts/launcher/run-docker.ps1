$host.UI.RawUI.WindowTitle = "Advocase [Docker and DB]"
$RootPath = (Resolve-Path "$PSScriptRoot\..\..").Path
Set-Location $RootPath

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   [TAB 1] Docker PostgreSQL and pgAdmin                  " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Starting PostgreSQL and pgAdmin containers..." -ForegroundColor Cyan
docker compose up -d postgres pgadmin

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "[OK] PostgreSQL running at: localhost:5432" -ForegroundColor Green
    Write-Host "[OK] pgAdmin 4 available at: http://localhost:5050" -ForegroundColor Green
    Write-Host "     (Login: admin@casediary.com / adminpassword)" -ForegroundColor DarkGray
    Write-Host ""
    Write-Host "Streaming live PostgreSQL logs (Press Ctrl+C to stop log stream)..." -ForegroundColor Yellow
    docker compose logs -f postgres
} else {
    Write-Host ""
    Write-Host "[ERROR] Failed to start Docker. Make sure Docker Desktop is running." -ForegroundColor Red
}
