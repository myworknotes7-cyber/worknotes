param(
  [string]$FrontendUrl = "http://localhost:5173"
)
$env:PLAYWRIGHT_BASE_URL = $FrontendUrl
Push-Location frontend
npm run test:e2e
Pop-Location
