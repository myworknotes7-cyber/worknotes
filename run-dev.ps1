$ErrorActionPreference = "Stop"

$repo = Split-Path -Parent $MyInvocation.MyCommand.Path

$backendScript  = Join-Path $repo "backend\scripts\run-backend.ps1"
$frontendScript = Join-Path $repo "frontend\scripts\run-frontend.ps1"

if (!(Test-Path $backendScript))  { throw "Not found: $backendScript" }
if (!(Test-Path $frontendScript)) { throw "Not found: $frontendScript" }

Start-Process powershell -ArgumentList "-NoExit","-ExecutionPolicy","Bypass","-File",$backendScript
Start-Process powershell -ArgumentList "-NoExit","-ExecutionPolicy","Bypass","-File",$frontendScript
