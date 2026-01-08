$ErrorActionPreference = "Stop"

$repo = Split-Path -Parent $PSScriptRoot
$frontend = Join-Path $repo "frontend"

Write-Host "Starting frontend..." -ForegroundColor Cyan
Set-Location $frontend

if (!(Test-Path ".\node_modules")) {
  Write-Host "node_modules not found -> running npm ci" -ForegroundColor Yellow
  npm ci
}

npm run dev
