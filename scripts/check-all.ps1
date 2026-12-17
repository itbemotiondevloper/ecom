$base = "http://localhost:3000"
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$c1 = Invoke-RestMethod "$base/api/v1/auth/csrf" -WebSession $session
$body = '{"email":"admin@bemotion.local","password":"BeMotion-Live-2026!k7Qz"}'
$null = Invoke-RestMethod "$base/api/v1/auth/session" -Method Post -WebSession $session -Body $body -ContentType "application/json" -Headers @{"X-CSRF-Token"=$c1.data.csrfToken;"Origin"=$base}

$apis = @(
  "coupons?limit=5","orders?limit=5","shipping/zones?limit=5","shipping/rates?limit=5",
  "products?limit=5","categories?limit=5","brands?limit=5","inventory?limit=5",
  "customers?limit=5","payments?limit=5","reports?limit=5","audit-logs?limit=5",
  "users?limit=5","roles?limit=5","settings/store","permissions","bulk-orders?limit=5"
)
foreach ($api in $apis) {
  try {
    $r = Invoke-WebRequest "$base/api/v1/admin/$api" -WebSession $session -UseBasicParsing -TimeoutSec 15
    $j = $r.Content | ConvertFrom-Json
    $info = if ($j.data.items) { "items=$($j.data.items.Count)" } elseif ($j.success) { "ok" } else { "FAIL: $($j.error.code)" }
    Write-Host "OK   /api/v1/admin/$api => $info"
  } catch {
    $code = $_.Exception.Response.StatusCode.Value__
    Write-Host "ERR  /api/v1/admin/$api => HTTP $code"
  }
}
