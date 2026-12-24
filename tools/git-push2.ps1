$ErrorActionPreference = "Continue"
Set-Location "C:\dev\live.internmate\"

git add -A 2>&1 | Out-Null

Write-Output "=== staged ==="
git diff --cached --name-only

Write-Output "=== secret scan ==="
$found = $false
foreach ($p in @("cfut_", "ghp_", "DdsW4ec8", "API2Nnygh", "kiransavireddy", "kBeTTxSHL61K6NKHSeFFPgYk16SpOHHw")) {
  $hits = git grep -I --cached -n -F "$p" 2>&1
  if ($hits) { Write-Output "HIT [$p]"; $hits; $found = $true }
}
if (-not $found) { Write-Output "(clean)" }

Write-Output "=== commit ==="
git commit -F "C:\Users\Savir\AppData\Roaming\ai.awmate.desktop\runtime\tmp\awmate\commit-msg2.txt" 2>&1 | Select-Object -Last 3

Write-Output "=== push ==="
git -c http.extraheader="AUTHORIZATION: basic eC1hY2Nlc3MtdG9rZW46Z2hwX2dPeWFmQU02aVI4Qkc1RkY2N0cwNzR3MVVGZ2sxSjA2VEZkWg==" push origin main 2>&1 | Select-Object -Last 6
