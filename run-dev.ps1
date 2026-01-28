param(
  [Parameter(Position = 0)]
  [ValidateSet("up","down","seed","test","test-backend","test-frontend","test-e2e","test-chrome","api-down","api-up","help")]
  [string]$Task = "up",
  [Parameter(Position = 1)]
  [ValidateSet("local","docker")]
  [string]$Mode = "local",
  [switch]$Detach,
  [int]$ChromePort = 9223
)

$ErrorActionPreference = "Stop"

$repo = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendRunScript = Join-Path $repo "backend\scripts\run-backend.ps1"
$backendStartScript = Join-Path $repo "backend\scripts\start-backend.ps1"
$backendStopScript = Join-Path $repo "backend\scripts\stop-backend.ps1"
$frontendScript = Join-Path $repo "frontend\scripts\run-frontend.ps1"
$seedScript = Join-Path $repo "backend\scripts\seed.ps1"
$apiDownScript = Join-Path $repo "scripts\api-down.ps1"
$apiUpScript = Join-Path $repo "scripts\api-up.ps1"
$chromeScript = Join-Path $repo "scripts\start-test-chrome.ps1"

function Assert-Path([string]$path, [string]$label) {
  if (!(Test-Path $path)) {
    throw "Not found: $label ($path)"
  }
}

function Write-Usage {
  Write-Host "Usage:"
  Write-Host "  .\\run-dev.ps1 [task] [mode] [-Detach] [-ChromePort 9223]"
  Write-Host ""
  Write-Host "Tasks: up, down, seed, test, test-backend, test-frontend, test-e2e, test-chrome, api-down, api-up, help"
  Write-Host "Modes: local (venv + npm), docker (docker compose + npm)"
  Write-Host ""
  Write-Host "Examples:"
  Write-Host "  .\\run-dev.ps1"
  Write-Host "  .\\run-dev.ps1 up docker"
  Write-Host "  .\\run-dev.ps1 down docker"
  Write-Host "  .\\run-dev.ps1 seed"
  Write-Host "  .\\run-dev.ps1 test"
  Write-Host "  .\\run-dev.ps1 test-chrome -ChromePort 9224"
  Write-Host ""
  Write-Host "Notes:"
  Write-Host "  - test-e2e expects backend + frontend already running."
  Write-Host "  - -Detach uses docker compose -d (docker mode) or start-backend.ps1 (local mode)."
}

function Invoke-InDir([string]$path, [scriptblock]$action) {
  Push-Location $path
  try {
    & $action
  } finally {
    Pop-Location
  }
}

function Start-Frontend {
  Assert-Path $frontendScript "frontend script"
  $argList = "-NoExit -ExecutionPolicy Bypass -File `"$frontendScript`""
  Start-Process powershell -ArgumentList $argList
}

function Start-LocalBackend {
  $script = $backendRunScript
  if ($Detach) {
    $script = $backendStartScript
  }
  Assert-Path $script "backend script"
  $argList = "-NoExit -ExecutionPolicy Bypass -File `"$script`""
  Start-Process powershell -ArgumentList $argList
}

function Start-DockerBackend {
  if ($Detach) {
    Invoke-InDir $repo { docker compose up -d --build }
    return
  }
  $cmd = "Set-Location `"$repo`"; docker compose up --build"
  Start-Process powershell -ArgumentList "-NoExit","-ExecutionPolicy","Bypass","-Command",$cmd
}

function Stop-LocalBackend {
  Assert-Path $backendStopScript "backend stop script"
  & $backendStopScript
}

function Run-BackendTests {
  $backendPath = Join-Path $repo "backend"
  $venvActivate = Join-Path $backendPath ".venv\Scripts\Activate.ps1"
  Invoke-InDir $backendPath {
    if (Test-Path $venvActivate) {
      . $venvActivate
      python -m pytest -q
    } else {
      py -m pytest -q
    }
  }
}

function Run-FrontendTests {
  Invoke-InDir (Join-Path $repo "frontend") {
    npm exec -- tsc --noEmit
    npm run build
  }
}

function Run-E2ETests {
  $backendPath = Join-Path $repo "backend"
  $frontendPath = Join-Path $repo "frontend"
  $backendPort = 8000
  $frontendPort = 5173
  $backendProc = $null
  $frontendProc = $null

  function Test-PortListening([int]$port) {
    return @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).Count -gt 0
  }

  function Get-FreePort([int]$start, [int]$end) {
    for ($p = $start; $p -le $end; $p++) {
      if (-not (Test-PortListening $p)) {
        return $p
      }
    }
    return 0
  }

  if (Test-PortListening $backendPort) {
    Write-Host "Backend already listening on $backendPort, reusing." -ForegroundColor Yellow
  }
  if (Test-PortListening $frontendPort) {
    Write-Host "Frontend already listening on $frontendPort, reusing." -ForegroundColor Yellow
  }
  Write-Host "E2E ports: backend=$backendPort frontend=$frontendPort" -ForegroundColor Cyan

  try {
    $activate = Join-Path $backendPath ".venv\Scripts\Activate.ps1"
    if (!(Test-Path $activate)) {
      throw "Backend venv not found: $backendPath\.venv"
    }

    if (-not (Test-PortListening $backendPort)) {
      $backendCmd = ". `"$activate`"; alembic upgrade head; uvicorn worknotes.api_main:app --host 127.0.0.1 --port $backendPort"
      $backendProc = Start-Process powershell -WorkingDirectory $backendPath -ArgumentList "-NoProfile","-ExecutionPolicy","Bypass","-Command",$backendCmd -PassThru
    }

    $env:VITE_API_TARGET = "http://127.0.0.1:$backendPort"
    if (-not (Test-PortListening $frontendPort)) {
      $frontendCmd = "npm run dev -- --host 127.0.0.1 --port $frontendPort"
      $frontendProc = Start-Process powershell -WorkingDirectory $frontendPath -ArgumentList "-NoProfile","-ExecutionPolicy","Bypass","-Command",$frontendCmd -PassThru
    }

    $backendReady = $false
    for ($i = 0; $i -lt 20; $i++) {
      try {
        $resp = Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:$backendPort/api/health" -TimeoutSec 2
        if ($resp.ok -eq $true) { $backendReady = $true; break }
      } catch {}
      Start-Sleep -Seconds 1
    }
    if (-not $backendReady) {
      throw "Backend failed to start on port $backendPort."
    }

    $frontendReady = $false
    for ($i = 0; $i -lt 20; $i++) {
      try {
        $resp = Invoke-WebRequest -Uri "http://127.0.0.1:$frontendPort" -TimeoutSec 2
        if ($resp.Content -match "<title>WorkNotes</title>") { $frontendReady = $true; break }
      } catch {}
      Start-Sleep -Seconds 1
    }
    if (-not $frontendReady) {
      throw "Frontend failed to start on port $frontendPort."
    }

    $env:PLAYWRIGHT_BASE_URL = "http://127.0.0.1:$frontendPort"
    Invoke-InDir $frontendPath { npm run test:e2e -- --workers=1 }
  } finally {
    if ($frontendProc -and -not $frontendProc.HasExited) {
      taskkill /PID $frontendProc.Id /T /F | Out-Null
    }
    if ($backendProc -and -not $backendProc.HasExited) {
      taskkill /PID $backendProc.Id /T /F | Out-Null
    }
  }
}

function Invoke-ApiDown {
  Assert-Path $apiDownScript "api-down script"
  & $apiDownScript
}

function Invoke-ApiUp {
  Assert-Path $apiUpScript "api-up script"
  & $apiUpScript
}

function Start-TestChrome {
  Assert-Path $chromeScript "test chrome script"
  & $chromeScript -Port $ChromePort
}

if ($Task -eq "help") {
  Write-Usage
  exit 0
}

switch ($Task) {
  "up" {
    $envFile = Join-Path $repo ".env"
    if (!(Test-Path $envFile)) {
      Write-Host ".env not found. Copy .env.example to .env before starting." -ForegroundColor Yellow
    }
    if ($Mode -eq "docker") {
      Start-DockerBackend
      Start-Frontend
      break
    }
    Start-LocalBackend
    Start-Frontend
  }
  "down" {
    if ($Mode -eq "docker") {
      Invoke-InDir $repo { docker compose down }
      break
    }
    Stop-LocalBackend
    Write-Host "Close the frontend dev server window to stop Vite." -ForegroundColor Yellow
  }
  "seed" {
    Assert-Path $seedScript "seed script"
    & $seedScript
  }
  "test" {
    Run-BackendTests
    Run-FrontendTests
    Run-E2ETests
  }
  "test-backend" {
    Run-BackendTests
  }
  "test-frontend" {
    Run-FrontendTests
  }
  "test-e2e" {
    Run-E2ETests
  }
  "test-chrome" {
    Start-TestChrome
  }
  "api-down" {
    Invoke-ApiDown
  }
  "api-up" {
    Invoke-ApiUp
  }
  default {
    Write-Usage
    exit 1
  }
}
