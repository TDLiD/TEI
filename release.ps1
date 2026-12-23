# TEI release: commit -> pull --rebase -> version.json(vYYYY.MM.DD.N + build sha) -> tag -> push
# Usage: powershell -ExecutionPolicy Bypass -File .\release.ps1 -m "change summary"
param([Alias('m')][string]$Message = "update")
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$vf = Join-Path $PSScriptRoot 'version.json'
$tz = [TimeZoneInfo]::FindSystemTimeZoneById('SE Asia Standard Time')   # WIB (UTC+7)

function Git-Ok($what) { if ($LASTEXITCODE -ne 0) { throw "$what failed" } }

# 1) commit working changes
git add -A
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) { git commit -m "$Message"; Git-Ok "commit" }

for ($try = 1; $try -le 3; $try++) {
  # 2) sync with remote (GitHub Actions bot commits data/evnews.json)
  git pull --rebase --autostash origin main
  Git-Ok "pull --rebase (resolve conflicts, 'git rebase --continue', then run this script again)"

  # 3) version = vYYYY.MM.DD.N , build = code commit sha
  $now   = [TimeZoneInfo]::ConvertTimeFromUtc([DateTime]::UtcNow, $tz)
  $day   = $now.ToString('yyyy.MM.dd')
  $prev  = (Get-Content $vf -Raw | ConvertFrom-Json).version
  $n = 1
  if ($prev -like "$day.*") { $n = [int]($prev.Split('.')[3]) + 1 }
  $ver   = "$day.$n"
  $sha   = (git rev-parse --short=7 HEAD).Trim()
  $date  = $now.ToString('yyyy-MM-dd HH:mm')
  $note  = $Message.Replace('\', '\\').Replace('"', '\"')
  $json  = "{`n  `"version`": `"$ver`",`n  `"build`": `"$sha`",`n  `"date`": `"$date`",`n  `"note`": `"$note`"`n}`n"
  [IO.File]::WriteAllText($vf, $json, (New-Object Text.UTF8Encoding $false))

  git add version.json
  git commit -m "release v$ver (build $sha): $Message"; Git-Ok "release commit"
  git tag -a "v$ver" -m "v$ver build $sha : $Message"; Git-Ok "tag"

  # 4) push (if remote moved meanwhile, undo release commit and retry so the sha stays valid)
  git push origin main
  if ($LASTEXITCODE -eq 0) {
    git push origin "v$ver"
    Write-Host "Released v$ver  build $sha  ($date WIB)" -ForegroundColor Green
    exit 0
  }
  Write-Host "push rejected - retrying ($try/3)" -ForegroundColor Yellow
  git tag -d "v$ver" | Out-Null
  git reset --hard HEAD~1 | Out-Null
}
throw "push failed 3 times"
