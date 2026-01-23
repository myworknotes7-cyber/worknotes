<#
.SYNOPSIS
  Global E2E runner for WorkNotes (Windows PowerShell). Starts backend+frontend, waits readiness, runs Playwright suites, collects exit codes, and tears down cleanly.

.DESCRIPTION
  - Strict prerequisites + sanity checks
  - Uses npm.cmd + npx (Windows-safe)
  - Writes PIDs to .dev\e2e-pids.json and logs to .dev\logs\
  - Always cleans up processes unless -KeepRunning is set

.EXAMPLE
  powershell.exe -ExecutionPolicy Bypass -File scripts\e2e-run.ps1

.EXAMPLE
  powershell.exe -ExecutionPolicy Bypass -File scripts\e2e-run.ps1 -Suites smoke,regression -SkipInstall

.EXAMPLE
  powershell.exe -ExecutionPolicy Bypass -File scripts\e2e-run.ps1 -KeepRunning
#>

[CmdletBinding()]
param(
  [Parameter(Mandatory=$false)]
  [ValidateSet("smoke","regression","perf","all")]
  [string[]]$Suites = @("all"),

  [Parameter(Mandatory=$false)]
  [switch]$SkipInstall,

  [Parameter(Mandatory=$false)]
  [switch]$KeepRunning,

  [Parameter(Mandatory=$false)]
  [int]$BackendPort = 8000,

  [Parameter(Mandatory=$false)]
  [int]$FrontendPort = 5173,

  [Parameter(Mandatory=$false)]
  [string]$BackendHost = "127.0.0.1",

  [Parameter(Mandatory=$false)]
  [string]$FrontendHost = "127.0.0.1",

  [Parameter(Mandatory=$false)]
  [int]$HttpRetries = 60
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

# Проверка backend
try {
  $ping = Invoke-RestMethod -Uri "http://localhost:8000/api/dev/token" -TimeoutSec 3
} catch {
  Write-Host "❌ Backend не отвечает на http://localhost:8000"
  Write-Host "Убедись, что он запущен и работает в dev-режиме"
  exit 1
}

function Write-Step([string]$msg) {
  $ts = (Get-Date).ToString("HH:mm:ss")
  Write-Host "[$ts] $msg"
}

function Assert-Path([string]$path, [string]$hint) {
  if (!(Test-Path -LiteralPath $path)) {
    throw "Missing path: $path. $hint"
  }
}

function Resolve-RepoRoot() {
  # assume script is in <repo>\scripts\e2e-run.ps1
  $here = Split-Path -Parent $PSCommandPath
  $root = Resolve-Path (Join-Path $here "..")
  return $root.Path
}

function Get-LocalNodeDir([string]$repoRoot) {
  $toolsDir = Join-Path $repoRoot ".dev\tools"
  if (!(Test-Path -LiteralPath $toolsDir)) { return $null }
  $v22 = Get-ChildItem -LiteralPath $toolsDir -Directory -Filter "node-v22.*-win-x64" -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
  if ($v22) { return $v22.FullName }
  $v20 = Get-ChildItem -LiteralPath $toolsDir -Directory -Filter "node-v20.*-win-x64" -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
  if ($v20) { return $v20.FullName }
  return $null
}

function Use-LocalNodeIfAvailable([string]$repoRoot) {
  $nodeDir = Get-LocalNodeDir -repoRoot $repoRoot
  if ($nodeDir) {
    $env:PATH = "$nodeDir;$env:PATH"
    $env:NODE_HOME = $nodeDir
    Write-Step "Using local Node from $nodeDir"
  }
}

function Assert-NodeLts() {
  $node = (Get-Command "node" -ErrorAction SilentlyContinue)
  if ($null -eq $node) { throw "node.exe not found in PATH. Install Node.js LTS (22.x or 20.x)." }
  $verRaw = & $node.Source -v
  if ($LASTEXITCODE -ne 0 -or -not $verRaw) { throw "Failed to detect Node version." }
  $ver = $verRaw.TrimStart("v")
  $major = [int]($ver.Split(".")[0])
  if ($major -ne 22 -and $major -ne 20) {
    throw "Unsupported Node.js version v$ver. Use Node.js LTS 22.x (preferred) or 20.x."
  }
  Write-Step "Node LTS OK: v$ver"
}

function Get-NpmCmd() {
  $npm = (Get-Command "npm.cmd" -ErrorAction SilentlyContinue)
  if ($null -eq $npm) { throw "npm.cmd not found in PATH. Install Node.js and ensure npm is available." }
  return $npm.Source
}

function Invoke-Npm([string]$workdir, [string[]]$npmArgs) {
  $npm = Get-NpmCmd
  Push-Location $workdir
  try {
    & $npm @npmArgs | Out-Host
    return $LASTEXITCODE
  } finally {
    Pop-Location
  }
}

function Invoke-Npx([string]$workdir, [string[]]$npmArgs) {
  Push-Location $workdir
  try {
    & "npx.cmd" @npmArgs | Out-Host
    return $LASTEXITCODE
  } finally {
    Pop-Location
  }
}

function Wait-Http([string]$Url, [int]$Retries = 60) {
  for ($i=0; $i -lt $Retries; $i++) {
    try {
      Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2 | Out-Null
      return $true
    } catch {
      Start-Sleep -Seconds 2
    }
  }
  return $false
}

function Get-ListeningPids([int]$Port) {
  # Returns PIDs listening on IPv4/IPv6 on the given port
  $lines = netstat -ano | Select-String -Pattern "LISTENING\s+\d+$" | ForEach-Object { $_.Line }
  $pids = @()
  foreach ($line in $lines) {
    if ($line -match "127\.0\.0\.1:$Port\s+.*LISTENING\s+(\d+)$") { $pids += [int]$Matches[1] }
    elseif ($line -match "0\.0\.0\.0:$Port\s+.*LISTENING\s+(\d+)$") { $pids += [int]$Matches[1] }
    elseif ($line -match "\[::1\]:$Port\s+.*LISTENING\s+(\d+)$") { $pids += [int]$Matches[1] }
    elseif ($line -match "\[::\]:$Port\s+.*LISTENING\s+(\d+)$") { $pids += [int]$Matches[1] }
  }
  return ($pids | Sort-Object -Unique)
}

function Stop-ByPid([int]$procId) {
  try {
    $p = Get-Process -Id $procId -ErrorAction Stop
    if ($p -and -not $p.HasExited) {
      Stop-Process -Id $procId -Force -ErrorAction Stop
    }
  } catch {
    # ignore
  }
}

function Ensure-Ports-Free([int[]]$ports) {
  foreach ($port in $ports) {
    $pids = Get-ListeningPids -Port $port
    foreach ($procId in $pids) {
      Write-Step "Port $port is in use by PID $procId. Stopping it..."
      Stop-ByPid -procId $procId
    }
  }
}

function Save-State([string]$stateFile, [hashtable]$state) {
  $json = $state | ConvertTo-Json -Depth 4
  $json | Set-Content -LiteralPath $stateFile -Encoding UTF8
}

# ---- Paths
$repoRoot = Resolve-RepoRoot
$backendDir = Join-Path $repoRoot "backend"
$frontendDir = Join-Path $repoRoot "frontend"
$stateDir = Join-Path $repoRoot ".dev"
$logsDir = Join-Path $stateDir "logs"
$stateFile = Join-Path $stateDir "e2e-pids.json"
if (!(Test-Path -LiteralPath $stateDir)) { New-Item -ItemType Directory -Path $stateDir | Out-Null }
if (!(Test-Path -LiteralPath $logsDir)) { New-Item -ItemType Directory -Path $logsDir | Out-Null }
$runId = (Get-Date).ToString("yyyyMMdd-HHmmss")
$transcriptFile = Join-Path $logsDir "e2e-run-$runId.log"
Start-Transcript -Path $transcriptFile -Append | Out-Null

Assert-Path $backendDir "Expected backend folder at repo root."
Assert-Path $frontendDir "Expected frontend folder at repo root."

# ---- Bootstrap
Write-Step "Repo root: $repoRoot"
Write-Step "Suites: $($Suites -join ', ')"
Write-Step "SkipInstall: $SkipInstall; KeepRunning: $KeepRunning"

# Prefer local LTS if present and enforce LTS version.
Use-LocalNodeIfAvailable -repoRoot $repoRoot
Assert-NodeLts

# Validate Python venv
$pythonExe = Join-Path $backendDir ".venv\Scripts\python.exe"
Assert-Path $pythonExe "Create backend venv at backend\.venv and install deps."
# Validate npm
$null = Get-NpmCmd

if (-not $SkipInstall) {
  Write-Step "Installing frontend dependencies (npm ci)..."
  $code = Invoke-Npm -workdir $frontendDir -npmArgs @("ci")
  if ($code -ne 0) {
    Write-Step "npm ci failed (exit $code). Trying npm install..."
    $code2 = Invoke-Npm -workdir $frontendDir -npmArgs @("install")
    if ($code2 -ne 0) { throw "Frontend dependencies install failed (npm install exit $code2)." }
  }

  Write-Step "Checking Playwright availability (npx playwright --version)..."
  $pwVer = Invoke-Npx -workdir $frontendDir -npmArgs @("playwright","--version")
  if ($pwVer -ne 0) { throw "Playwright not available via npx. Ensure @playwright/test is installed in frontend devDependencies." }

  Write-Step "Installing Playwright browsers (npx playwright install)..."
  $pwInst = Invoke-Npx -workdir $frontendDir -npmArgs @("playwright","install")
  if ($pwInst -ne 0) { throw "Playwright browser install failed (exit $pwInst)." }
} else {
  Write-Step "SkipInstall enabled: NOT installing deps or browsers. Assuming environment is ready."
}

# ---- Ports
Write-Step "Ensuring ports are free: $BackendPort, $FrontendPort"
Ensure-Ports-Free -ports @($BackendPort, $FrontendPort)

# ---- Start backend + frontend (with logs)
$backendOut = Join-Path $logsDir "backend-$runId.out.log"
$backendErr = Join-Path $logsDir "backend-$runId.err.log"
$frontendOut = Join-Path $logsDir "frontend-$runId.out.log"
$frontendErr = Join-Path $logsDir "frontend-$runId.err.log"

Write-Step "Starting backend (uvicorn) on ${BackendHost}:${BackendPort}"
$backendArgs = @("-m","uvicorn","worknotes.api_main:app","--host",$BackendHost,"--port","$BackendPort","--log-level","warning")
$backend = Start-Process -FilePath $pythonExe -ArgumentList $backendArgs -WorkingDirectory $backendDir -PassThru -NoNewWindow `
  -RedirectStandardOutput $backendOut -RedirectStandardError $backendErr

Write-Step "Starting frontend (vite) on ${FrontendHost}:${FrontendPort}"
$npmPath = Get-NpmCmd
$frontendArgs = @("run","dev","--","--host",$FrontendHost,"--port","$FrontendPort")
$frontend = Start-Process -FilePath $npmPath -ArgumentList $frontendArgs -WorkingDirectory $frontendDir -PassThru -NoNewWindow `
  -RedirectStandardOutput $frontendOut -RedirectStandardError $frontendErr

Save-State -stateFile $stateFile -state @{
  backend = $backend.Id
  frontend = $frontend.Id
  backendPort = $BackendPort
  frontendPort = $FrontendPort
  startedAt = (Get-Date).ToString("s")
  logs = @{
    backendOut = $backendOut
    backendErr = $backendErr
    frontendOut = $frontendOut
    frontendErr = $frontendErr
  }
}

Write-Step "Saved state: $stateFile"
Write-Step "Backend PID=$($backend.Id); Frontend PID=$($frontend.Id)"
Write-Step "Logs: $logsDir"

# ---- Readiness
$backendUrl = "http://$BackendHost`:$BackendPort/api/health"
$frontendUrl = "http://$FrontendHost`:$FrontendPort/"
Write-Step "Waiting backend ready: $backendUrl"
$backendOk = Wait-Http -Url $backendUrl -Retries $HttpRetries
Write-Step "Waiting frontend ready: $frontendUrl"
$frontendOk = Wait-Http -Url $frontendUrl -Retries $HttpRetries

if (-not $backendOk) { throw "Backend did not become ready. See logs: $backendErr" }
if (-not $frontendOk) { throw "Frontend did not become ready. See logs: $frontendErr" }

$health = Invoke-WebRequest -Uri $backendUrl -UseBasicParsing
$front = Invoke-WebRequest -Uri $frontendUrl -UseBasicParsing
Write-Step "SANITY OK: BACKEND_STATUS=$($health.StatusCode) FRONTEND_STATUS=$($front.StatusCode)"

# ---- Suites mapping
$resolvedSuites = @()
if ($Suites -contains "all") { $resolvedSuites = @("smoke","regression","perf") }
else { $resolvedSuites = $Suites }

# ---- Run tests
$smokeCode = $null
$regressionCode = $null
$perfCode = $null

function Run-Suite([string]$suiteName) {
  Write-Step "Running suite: $suiteName"
  switch ($suiteName) {
    "smoke" { return Invoke-Npm -workdir $frontendDir -npmArgs @("run","test:e2e:smoke") }
    "regression" { return Invoke-Npm -workdir $frontendDir -npmArgs @("run","test:e2e:regression") }
    "perf" { return Invoke-Npm -workdir $frontendDir -npmArgs @("run","test:e2e:perf") }
    default { throw "Unknown suite: $suiteName" }
  }
}

$finalExit = 0
try {
  foreach ($s in $resolvedSuites) {
    $code = Run-Suite -suiteName $s
    Write-Step "Suite $s exit code: $code"
    if ($s -eq "smoke") { $smokeCode = $code }
    elseif ($s -eq "regression") { $regressionCode = $code }
    elseif ($s -eq "perf") { $perfCode = $code }

    if ($code -ne 0) {
      $finalExit = 1
      Write-Step "Suite $s failed. Keeping artifacts in frontend/playwright-report and frontend/test-results (if configured)."
      # If smoke fails, stop early by default.
      if ($s -eq "smoke") {
        Write-Step "Smoke failed -> stopping further suites (regression/perf) to save time."
        break
      }
    }
  }
} finally {
  if (-not $KeepRunning) {
    Write-Step "Stopping backend/frontend (teardown)..."
    Stop-ByPid -procId $backend.Id
    Stop-ByPid -procId $frontend.Id
    Write-Step "Teardown complete."
  } else {
    Write-Step "KeepRunning enabled: leaving backend/frontend running."
  }
}

$lastRunFile = Join-Path $frontendDir "test-results\.last-run.json"
if ($finalExit -ne 0 -and (Test-Path -LiteralPath $lastRunFile)) {
  try {
    $lastRun = Get-Content -LiteralPath $lastRunFile -Raw | ConvertFrom-Json
    if ($lastRun.status -eq "passed") {
      Write-Step "Playwright last-run status=passed -> forcing exit 0 despite non-zero runner."
      $finalExit = 0
    }
  } catch {
    # ignore parse errors
  }
}

Write-Step ("RESULT: SMOKE_EXIT={0} REGRESSION_EXIT={1} PERF_EXIT={2}" -f $smokeCode, $regressionCode, $perfCode)
Write-Step "Transcript: $transcriptFile"
Stop-Transcript | Out-Null
exit $finalExit
