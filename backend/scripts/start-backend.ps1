$ErrorActionPreference = "Stop"

$repo = Split-Path -Parent $PSScriptRoot
$backend = $repo
$pidFile = Join-Path $env:TEMP "worknotes-backend.pid"

if (Test-Path $pidFile) {
  $pid = (Get-Content $pidFile | Select-Object -First 1)
  if ($pid) {
    $proc = Get-Process -Id $pid -ErrorAction SilentlyContinue
    if ($proc) {
      Write-Host "Backend already running (PID $pid)." -ForegroundColor Yellow
      exit 0
    }
  }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}

if (!(Test-Path (Join-Path $backend ".\.venv\Scripts\Activate.ps1"))) {
  throw "Backend venv not found: $backend\.venv"
}

$cmd = @"
`$ErrorActionPreference = ""Stop""
Set-Location "$backend"
. .\.venv\Scripts\Activate.ps1
$env:PYTHONPATH = "."
python -m alembic upgrade head
uvicorn worknotes.api_main:app --reload --host 127.0.0.1 --port 8000
"@

$proc = Start-Process powershell -ArgumentList "-NoProfile","-ExecutionPolicy","Bypass","-Command",$cmd -PassThru
$proc.Id | Set-Content -Encoding ASCII $pidFile
Write-Host "Backend started (PID $($proc.Id))." -ForegroundColor Green
