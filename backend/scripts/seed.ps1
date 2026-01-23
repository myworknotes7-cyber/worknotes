param(
  [string]$Dataset
)

$baseUrl = "http://127.0.0.1:8000"
$maxAttempts = 10
$token = $null

for ($i = 1; $i -le $maxAttempts; $i++) {
  try {
    $resp = Invoke-RestMethod -Method Post -Uri "$baseUrl/api/dev/token" -TimeoutSec 3
    if ($resp.access_token) {
      $token = $resp.access_token
      break
    }
  } catch {
    Start-Sleep -Seconds 1
  }
}

if (-not $token) {
  Write-Host "Backend is not reachable on 127.0.0.1:8000"
  exit 1
}

$headers = @{ Authorization = "Bearer $token" }
$seedUrl = "$baseUrl/api/dev/seed?reset=1"
if ($Dataset) {
  $seedUrl = "$seedUrl&dataset=$Dataset"
}
$stats = Invoke-RestMethod -Method Post -Uri $seedUrl -Headers $headers -TimeoutSec 10
$stats | ConvertTo-Json -Depth 6
