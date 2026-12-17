$base = "http://localhost:3000"
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

$c1 = Invoke-RestMethod "$base/api/v1/auth/csrf" -WebSession $session
$body = '{"email":"admin@bemotion.local","password":"BeMotion-Live-2026!k7Qz"}'
$null = Invoke-RestMethod "$base/api/v1/auth/session" -Method Post -WebSession $session -Body $body -ContentType "application/json" -Headers @{"X-CSRF-Token"=$c1.data.csrfToken;"Origin"=$base}

$pages = @(
  "/admin","/admin/products","/admin/categories","/admin/brands","/admin/collections",
  "/admin/attributes","/admin/inventory","/admin/orders","/admin/customers","/admin/bulk-orders",
  "/admin/coupons","/admin/payments","/admin/shipping","/admin/reports","/admin/users",
  "/admin/roles","/admin/audit-logs","/admin/settings","/admin/media",
  "/admin/content/hero-slider","/admin/content/banners","/admin/content/pages",
  "/admin/content/blogs","/admin/content/faqs","/admin/content/testimonials",
  "/admin/content/features","/admin/content/contact-queries"
)

foreach ($page in $pages) {
  try {
    $r = Invoke-WebRequest -Uri "$base$page" -WebSession $session -UseBasicParsing -TimeoutSec 20 -MaximumRedirection 0
    $status = $r.StatusCode
    $has_content = if ($r.Content.Length -gt 500) { "RENDERED" } else { "EMPTY" }
    Write-Host "OK   $page => $status $has_content"
  } catch {
    $code = $_.Exception.Response.StatusCode.Value__
    Write-Host "FAIL $page => $code"
  }
}
