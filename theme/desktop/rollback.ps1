param(
  [string]$ProfileDir = 'D:\Program\Joplin\JoplinProfile',
  [string]$BackupRoot = (Join-Path $PSScriptRoot 'backups')
)

$ErrorActionPreference = 'Stop'
if (Get-Process -Name 'Joplin' -ErrorAction SilentlyContinue) {
  throw 'Joplin is running. Fully quit Joplin (including the tray icon), then run this script again.'
}

$profilePath = (Resolve-Path -LiteralPath $ProfileDir).Path
$baselineDir = Join-Path $BackupRoot 'baseline'
if (-not (Test-Path -LiteralPath $baselineDir)) {
  throw "No baseline backup found at $baselineDir. Nothing was changed."
}

$baselineChrome = Join-Path $baselineDir 'userchrome.css'
$baselineChromeAbsent = Join-Path $baselineDir 'userchrome.absent'
$baselineStyle = Join-Path $baselineDir 'userstyle.css'
$baselineStyleAbsent = Join-Path $baselineDir 'userstyle.absent'
$profileChrome = Join-Path $profilePath 'userchrome.css'
$profileStyle = Join-Path $profilePath 'userstyle.css'

if (Test-Path -LiteralPath $baselineChrome) {
  Copy-Item -LiteralPath $baselineChrome -Destination $profileChrome -Force
} elseif (Test-Path -LiteralPath $profileChrome) {
  Add-Type -AssemblyName Microsoft.VisualBasic
  [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($profileChrome, 'OnlyErrorDialogs', 'SendToRecycleBin')
}

if (Test-Path -LiteralPath $baselineStyle) {
  Copy-Item -LiteralPath $baselineStyle -Destination $profileStyle -Force
} elseif (Test-Path -LiteralPath $profileStyle) {
  Add-Type -AssemblyName Microsoft.VisualBasic
  [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($profileStyle, 'OnlyErrorDialogs', 'SendToRecycleBin')
}

Write-Output "Restored the pre-Soft-Card profile CSS in $profilePath"
Write-Output "Restart Joplin to load the restored CSS."
