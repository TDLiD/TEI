# TEI release script: bump version.json -> commit -> pull --rebase -> tag -> push
# Usage:  powershell -ExecutionPolicy Bypass -File .\release.ps1 -m "change summary" [-Bump patch|minor|major]
param(
  [Alias('m')][string]$Message = "update",
  [ValidateSet('patch','minor','major')][string]$Bump = 'patch'
)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$vf = Join-Path $PSScriptRoot 'version.json'
$cur = (Get-Content $vf -Raw | ConvertFrom-Json).version
$p = $cur.Split('.') | ForEach-Object { [int]$_ }
switch ($Bump) {
  'major' { $p[0]++; $p[1] = 0; $p[2] = 0 }
  'minor' { $p[1]++; $p[2] = 0 }
  default { $p[2]++ }
}
$new = "$($p[0]).$($p[1]).$($p[2])"
$tz = [TimeZoneInfo]::FindSystemTimeZoneById('SE Asia Standard Time')   # WIB (UTC+7)
$build = [TimeZoneInfo]::ConvertTimeFromUtc([DateTime]::UtcNow, $tz).ToString('yyyy-MM-dd HH:mm')
$note = $Message.Replace('\', '\\').Replace('"', '\"')
$json = "{`n  `"version`": `"$new`",`n  `"build`": `"$build`",`n  `"note`": `"$note`"`n}`n"
[IO.File]::WriteAllText($vf, $json, (New-Object Text.UTF8Encoding $false))
Write-Host "version $cur -> $new ($build WIB)" -ForegroundColor Cyan

git add -A
git commit -m "v${new}: $Message"
if ($LASTEXITCODE -ne 0) { throw "commit failed" }
git pull --rebase --autostash origin main
if ($LASTEXITCODE -ne 0) { throw "pull --rebase failed: resolve conflicts, then run 'git rebase --continue' and 'git push'" }
git tag -a "v$new" -m "v${new}: $Message"
git push origin main
if ($LASTEXITCODE -ne 0) { throw "push failed" }
git push origin "v$new"
Write-Host "Released v$new" -ForegroundColor Green
