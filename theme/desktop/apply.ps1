param(
  [string]$ProfileDir = 'D:\Program\Joplin\JoplinProfile',
  [string]$BackupRoot = (Join-Path $PSScriptRoot 'backups'),
  [switch]$Force
)

$ErrorActionPreference = 'Stop'
if (Get-Process -Name 'Joplin' -ErrorAction SilentlyContinue) {
  throw 'Joplin is running. Fully quit Joplin (including the tray icon), then run this script again.'
}

$profilePath = (Resolve-Path -LiteralPath $ProfileDir).Path
$chromeSource = Join-Path $PSScriptRoot 'userchrome.css'
$modernSource = Join-Path $PSScriptRoot 'userstyle.modern.css'
$marker = '/* >>> Soft Card modern typography >>> */'
$chromeMarker = 'Joplin "Soft Card" desktop UI theme'

if (-not (Test-Path -LiteralPath $chromeSource)) { throw "Missing $chromeSource" }
if (-not (Test-Path -LiteralPath $modernSource)) { throw "Missing $modernSource" }

$profileChrome = Join-Path $profilePath 'userchrome.css'
$profileStyle = Join-Path $profilePath 'userstyle.css'
$baselineDir = Join-Path $BackupRoot 'baseline'

if (-not (Test-Path -LiteralPath $baselineDir)) {
  New-Item -ItemType Directory -Force -Path $baselineDir | Out-Null
  if (Test-Path -LiteralPath $profileChrome) {
    Copy-Item -LiteralPath $profileChrome -Destination (Join-Path $baselineDir 'userchrome.css')
  } else {
    Set-Content -LiteralPath (Join-Path $baselineDir 'userchrome.absent') -Value 'userchrome.css did not exist before Soft Card was installed.'
  }
  if (Test-Path -LiteralPath $profileStyle) {
    Copy-Item -LiteralPath $profileStyle -Destination (Join-Path $baselineDir 'userstyle.css')
  } else {
    Set-Content -LiteralPath (Join-Path $baselineDir 'userstyle.absent') -Value 'userstyle.css did not exist before Soft Card was installed.'
  }
  Write-Output "Baseline backup created: $baselineDir"
} else {
  Write-Output "Baseline backup already exists (kept unchanged): $baselineDir"
}

if (Test-Path -LiteralPath $profileChrome) {
  $existingChrome = Get-Content -LiteralPath $profileChrome -Raw
  if (($existingChrome -notmatch [regex]::Escape($chromeMarker)) -and (-not $Force)) {
    throw "A different userchrome.css already exists in the profile. Back it up and rerun with -Force if you really want to replace it."
  }
}

Copy-Item -LiteralPath $chromeSource -Destination $profileChrome -Force

$existingStyle = if (Test-Path -LiteralPath $profileStyle) {
  Get-Content -LiteralPath $profileStyle -Raw
} else {
  ''
}
$markerIndex = $existingStyle.IndexOf($marker, [System.StringComparison]::Ordinal)
if ($markerIndex -ge 0) {
  $existingStyle = $existingStyle.Substring(0, $markerIndex).TrimEnd()
}
$modern = Get-Content -LiteralPath $modernSource -Raw
$combined = $existingStyle
if ($combined) { $combined += "`r`n`r`n" }
$combined += $modern
[System.IO.File]::WriteAllText($profileStyle, $combined, [System.Text.UTF8Encoding]::new($false))

Write-Output "Installed Soft Card desktop theme into $profilePath"
Write-Output "Restart Joplin to load userchrome.css/userstyle.css."
Write-Output "Rollback: close Joplin, then run rollback.ps1."
