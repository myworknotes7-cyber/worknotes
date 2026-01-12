$ErrorActionPreference = "Stop"

$ruleName = "WorkNotes-API-DOWN-8000"
netsh advfirewall firewall delete rule name="$ruleName" | Out-Null

Write-Host "API UP restored: firewall block removed (rule: $ruleName)."
