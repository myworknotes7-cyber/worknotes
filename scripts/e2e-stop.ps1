<#
.SYNOPSIS
  Stops backend/frontend started by scripts\e2e-run.ps1, using saved PIDs in .dev\e2e-pids.json.
#>

[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

function Write-Step([string]$msg) {
  $ts = (Get-Date).ToString("HH:mm:ss")
  Write-Host "[$ts] $msg"
}

function Stop-ByPid([int]$pid) {
  try {
    $p = Get-Process -Id $pid -ErrorAction Stop
    if ($p -and -not $p.HasExited) {
      Stop-Process -Id $pid -Force -ErrorAction Stop
    }
  } catch {
    # ignore
  }
}

function Resolve-RepoRoot() {
  $here = Split-Path -Parent $PSCommandPath
  $root = Resolve-Path (Join-Path $here "..")
  return $root.Path
}

$repoRoot = Resolve-RepoRoot
$stateFile = Join-Path $repoRoot ".dev\e2e-pids.json"

if (!(Test-Path -LiteralPath $stateFile)) {
  Write-Step "No state file found at $stateFile. Nothing to stop."
  exit 0
}

$state = Get-Content -LiteralPath $stateFile -Encoding UTF8 | ConvertFrom-Json
Write-Step "Stopping processes from state file: $stateFile"

if ($state.backend) {
  Write-Step "Stopping backend PID=$($state.backend)"
  Stop-ByPid -pid [int]$state.backend
}
if ($state.frontend) {
  Write-Step "Stopping frontend PID=$($state.frontend)"
  Stop-ByPid -pid [int]$state.frontend
}

Write-Step "Done."
exit 0
