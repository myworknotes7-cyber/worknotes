$ErrorActionPreference = "Stop"

$repo = Split-Path -Parent $PSScriptRoot
$backend = $repo

Write-Host "Starting backend..." -ForegroundColor Cyan
Set-Location $backend

if (!(Test-Path ".\.venv\Scripts\Activate.ps1")) {
  throw "Backend venv not found: $backend\.venv"
}

. .\.venv\Scripts\Activate.ps1
$env:PYTHONPATH = "."
python -m alembic upgrade head
uvicorn worknotes.api_main:app --reload --host 127.0.0.1 --port 8000
