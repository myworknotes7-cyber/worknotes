$ErrorActionPreference = "Stop"

Write-Host "[1/3] Backend tests"
Push-Location backend
py -m pytest -q
Pop-Location

Write-Host "[2/3] Frontend typecheck/build"
Push-Location frontend
npm exec -- tsc --noEmit
npm run build
Pop-Location

Write-Host "[3/3] Frontend e2e"
Push-Location frontend
npm run test:e2e
Pop-Location

Write-Host "OK"
