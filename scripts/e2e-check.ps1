$base = "http://localhost:3000"
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

Write-Host "--- 1. Health ---"
$h = Invoke-RestMethod "$base/api/v1/health"
Write-Host "HEALTH: $($h.data.status)"

Write-Host "--- 2. Pre-auth CSRF ---"
$c1 = Invoke-RestMethod "$base/api/v1/auth/csrf" -WebSession $session
Write-Host "CSRF_PRE: len=$($c1.data.csrfToken.Length)"

Write-Host "--- 3. Login ---"
$body = '{"email":"admin@bemotion.local","password":"BeMotion-Live-2026!k7Qz"}'
$login = Invoke-RestMethod "$base/api/v1/auth/session" -Method Post -WebSession $session -Body $body -ContentType "application/json" -Headers @{"X-CSRF-Token"=$c1.data.csrfToken;"Origin"=$base}
Write-Host "LOGIN: success=$($login.success) email=$($login.data.admin.email)"

Write-Host "--- 4. Session CSRF ---"
$c2 = Invoke-RestMethod "$base/api/v1/auth/csrf" -WebSession $session
Write-Host "CSRF_SESSION: len=$($c2.data.csrfToken.Length)"

Write-Host "--- 5. /me ---"
$me = Invoke-RestMethod "$base/api/v1/auth/me" -WebSession $session
Write-Host "ME: isSuperAdmin=$($me.data.isSuperAdmin) perms=$($me.data.permissions.Count)"

$endpoints = @(
  "users?limit=10", "roles?limit=25", "products?limit=10",
  "audit-logs?limit=5", "permissions", "brands?limit=10",
  "categories?limit=10", "attributes?limit=10", "inventory?limit=10",
  "warehouses?limit=10", "orders?limit=10", "customers?limit=10",
  "payments?limit=10", "media?limit=10", "settings/store",
  "reports?limit=5", "bulk-orders?limit=5", "shipping/rates?limit=5",
  "content/hero-slider?limit=5", "content/blogs?limit=5", "content/pages?limit=5"
)

Write-Host "--- 6. Admin endpoints ---"
foreach ($ep in $endpoints) {
  try {
    $r = Invoke-WebRequest -Uri "$base/api/v1/admin/$ep" -WebSession $session -UseBasicParsing -TimeoutSec 20
    $json = $r.Content | ConvertFrom-Json
    if ($json.success) {
      $count = if ($null -ne $json.data.items) { "items=$($json.data.items.Count)" }
               elseif ($null -ne $json.data.permissions) { "perms=$($json.data.permissions.Count)" }
               elseif ($null -ne $json.data.rates) { "rates=$($json.data.rates.Count)" }
               else { "ok" }
      Write-Host "  OK   $ep => $count"
    } else {
      Write-Host "  FAIL $ep => $($json.error.code): $($json.error.message)"
    }
  } catch {
    Write-Host "  ERR  $ep => $($_.Exception.Message -replace '\n.*','')"
  }
}

Write-Host "--- 7. Mutation: Create Role ---"
$tok = $c2.data.csrfToken
$roleBody = '{"name":"E2E Test Role","description":"Created by E2E check","permissionKeys":["dashboard.view"]}'
try {
  $cr = Invoke-RestMethod "$base/api/v1/admin/roles" -Method Post -WebSession $session -Body $roleBody -ContentType "application/json" -Headers @{"X-CSRF-Token"=$tok;"Origin"=$base}
  Write-Host "  CREATE_ROLE: id=$($cr.data.id) name=$($cr.data.name)"
  $roleId = $cr.data.id

  Write-Host "--- 8. Mutation: Archive that role ---"
  $ar = Invoke-RestMethod "$base/api/v1/admin/roles/$roleId/archive" -Method Post -WebSession $session -Headers @{"X-CSRF-Token"=$tok;"Origin"=$base} -Body "{}" -ContentType "application/json"
  Write-Host "  ARCHIVE_ROLE: success=$($ar.success)"
} catch {
  Write-Host "  ROLE_MUTATION_ERR: $($_.Exception.Message -replace '\n.*','')"
}

Write-Host "--- 9. Logout ---"
try {
  $lo = Invoke-RestMethod "$base/api/v1/auth/session" -Method Delete -WebSession $session -Headers @{"X-CSRF-Token"=$tok;"Origin"=$base}
  Write-Host "LOGOUT: signedOut=$($lo.data.signedOut)"
} catch {
  Write-Host "LOGOUT_ERR: $($_.Exception.Message -replace '\n.*','')"
}

Write-Host "--- 10. Verify session revoked ---"
try {
  $post = Invoke-RestMethod "$base/api/v1/auth/me" -WebSession $session -ErrorAction Stop
  Write-Host "SESSION_REVOKE: FAIL - still authenticated!"
} catch {
  Write-Host "SESSION_REVOKE: OK - 401 as expected"
}

Write-Host "=== E2E COMPLETE ==="
