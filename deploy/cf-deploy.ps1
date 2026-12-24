<#
  Build and deploy live.internmate to Cloudflare Workers.

  Requires CLOUDFLARE_API_TOKEN in the environment. The token needs, on account
  099a2e5072e9f958346ffeeb4ebf094b:
    - Workers Scripts:Edit
    - D1:Edit
    - Zone:Read  (to bind the custom domain)

  Usage:
    $env:CLOUDFLARE_API_TOKEN = "..."
    powershell -ExecutionPolicy Bypass -File deploy\cf-deploy.ps1
#>

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not $env:CLOUDFLARE_API_TOKEN) {
  throw "CLOUDFLARE_API_TOKEN is not set. Export it before running this script."
}

# NEXT_PUBLIC_* values are inlined into the client bundle at build time, so they
# must be present here — setting them only in wrangler.jsonc is not enough.
$env:NEXT_PUBLIC_APP_URL = "https://live.internmate.org"
$env:NEXT_PUBLIC_LIVEKIT_URL = "wss://live-internmate-u5ud2q47.livekit.cloud"
$env:NEXT_PUBLIC_HLS_VIEWER_THRESHOLD = "200"

$env:CLOUDFLARE_ACCOUNT_ID = "099a2e5072e9f958346ffeeb4ebf094b"
$env:WRANGLER_HIDE_BANNER = "true"

Write-Host "==> building (OpenNext)"
npx opennextjs-cloudflare build
if ($LASTEXITCODE -ne 0) { throw "build failed" }

Write-Host "==> deploying"
npx wrangler deploy
if ($LASTEXITCODE -ne 0) { throw "deploy failed" }

Write-Host "==> health"
try {
  $h = Invoke-RestMethod "https://live.internmate.org/api/health" -TimeoutSec 20
  Write-Host ($h | ConvertTo-Json -Compress)
} catch {
  Write-Warning "health check failed: $_"
}

Write-Host "==> done"
