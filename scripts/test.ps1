param(
  [switch]$Playwright
)

$ErrorActionPreference = "Stop"

Remove-Item Env:\DATABASE_URL -ErrorAction SilentlyContinue
$env:USE_EXTERNAL_DB_FOR_TESTS = ""

$code = 0
try {
  pytest -q
  $code = $LASTEXITCODE
} catch {
  $code = 1
}

Write-Host "===PYTEST_END=== exit_code=$code"
Write-Host "===PYTEST_DONE==="

if ($Playwright) {
  $pwCode = 0
  try {
    Push-Location "frontend"
    npx playwright test
    $pwCode = $LASTEXITCODE
  } catch {
    $pwCode = 1
  } finally {
    Pop-Location
  }
  Write-Host "===PW_DONE=== exit_code=$pwCode"
}

$finalCode = $code
if ($Playwright -and $pwCode -ne 0) {
  $finalCode = $pwCode
}

exit $finalCode
