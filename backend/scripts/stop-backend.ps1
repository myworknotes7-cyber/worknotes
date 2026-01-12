$ErrorActionPreference = "Stop"

$pidFile = Join-Path $env:TEMP "worknotes-backend.pid"

function Stop-BackendProcess([int]$processId) {
  $proc = Get-Process -Id $processId -ErrorAction SilentlyContinue
  if ($proc) {
    Stop-Process -Id $processId -Force
    Write-Host "Backend stopped (PID $processId)." -ForegroundColor Green
    return $true
  }
  return $false
}

if (Test-Path $pidFile) {
  $pidValue = (Get-Content $pidFile | Select-Object -First 1)
  if ($pidValue -and (Stop-BackendProcess -processId $pidValue)) {
    Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    exit 0
  }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}

$candidates = Get-CimInstance Win32_Process -Filter "Name = 'python.exe' OR Name = 'pythonw.exe' OR Name = 'uvicorn.exe'"
$match = $candidates | Where-Object { $_.CommandLine -match "uvicorn" -and $_.CommandLine -match "worknotes.api_main:app" }
if ($match) {
  foreach ($proc in $match) {
    if (Stop-BackendProcess -processId $proc.ProcessId) {
      continue
    }
  }
  exit 0
}

$listener = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($listener) {
  $proc = Get-Process -Id $listener.OwningProcess -ErrorAction SilentlyContinue
  if ($proc -and ($proc.ProcessName -match "python|uvicorn")) {
    if (Stop-BackendProcess -processId $proc.Id) { exit 0 }
  }
  Write-Host "Port 8000 is in use by PID $($listener.OwningProcess). Refusing to stop unknown process." -ForegroundColor Yellow
  exit 0
}

Write-Host "Backend process not found. Nothing to stop." -ForegroundColor Yellow
