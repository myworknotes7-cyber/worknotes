$ErrorActionPreference = "Stop"

# Block outbound traffic to backend API port (simulate API down)
$ruleName = "WorkNotes-API-DOWN-8000"

# Remove if exists
netsh advfirewall firewall delete rule name="$ruleName" | Out-Null

netsh advfirewall firewall add rule name="$ruleName" `
  dir=out action=block protocol=TCP remoteip=127.0.0.1 remoteport=8000

Write-Host "API DOWN simulated: outbound to 127.0.0.1:8000 is blocked (rule: $ruleName)."
