param(
  [int]$Port = 9223
)

$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
if (-not (Test-Path $chrome)) {
  throw "Chrome not found at: $chrome"
}

$profile = Join-Path $env:TEMP "codex-chrome-profile"
New-Item -ItemType Directory -Force -Path $profile | Out-Null

# If port is already taken, fail fast
$existing = netstat -ano | Select-String ":$Port\s"
if ($existing) {
  Write-Host "Port $Port already in use. Output:" -ForegroundColor Yellow
  $existing | ForEach-Object { $_.Line } | Write-Host
  throw "Choose another port: .\scripts\start-test-chrome.ps1 -Port 9224"
}

Start-Process -FilePath $chrome -ArgumentList @(
  "--remote-debugging-address=127.0.0.1",
  "--remote-debugging-port=$Port",
  "--user-data-dir=$profile",
  "--new-window",
  "about:blank"
)

Start-Sleep -Seconds 1

Write-Host "Test Chrome started." -ForegroundColor Green
Write-Host "Debug endpoint: http://127.0.0.1:$Port/json/version"
