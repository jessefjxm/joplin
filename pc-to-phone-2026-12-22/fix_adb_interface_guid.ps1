param(
  [switch]$CheckOnly,
  [string]$Adb = 'D:\Program\Android\Sdk\platform-tools\adb.exe',
  [string]$VendorIdProductId = 'VID_12D1&PID_107E'
)

# Fix "adb devices is empty while Device Manager shows ADB Interface Status OK".
# Root cause: the WinUSB ADB interface is not registered under the Google ADB
# device interface GUID, so adb's USB enumeration silently skips it.
# Fix: append that GUID to the matching ADB interface, then restart the device.
# No driver replacement, no phone-assistant software, no change to other devices.
# Reversible: remove DeviceInterfaceGUIDs and restart the device.

$ErrorActionPreference = 'Stop'
$GOOGLE_GUID = '{f72fe0d4-cbcb-407d-8814-9ed673d0dd6b}'
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator)
$logPath = Join-Path $PSScriptRoot 'fix-adb-interface-guid.log'

if (-not $isAdmin -and -not $CheckOnly) {
  Write-Output 'Requesting administrator permission (UAC). Please click Yes on the prompt.'
  $self = (Get-Process -Id $PID).Path
  $args = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath)
  Start-Process -FilePath $self -Verb RunAs -ArgumentList $args -Wait
  Write-Output 'Elevated process finished.'
  if (Test-Path -LiteralPath $logPath) {
    Get-Content -LiteralPath $logPath -Encoding UTF8
  }
  exit 0
}

if ($isAdmin) {
  try { Start-Transcript -Path $logPath -Force | Out-Null } catch { }
}

function Finish([int]$Code) {
  if ($isAdmin) {
    try { Stop-Transcript | Out-Null } catch { }
  }
  exit $Code
}

$devices = @(Get-PnpDevice -PresentOnly | Where-Object {
  $_.InstanceId -like "USB\${VendorIdProductId}*" -and $_.FriendlyName -match 'ADB'
})

Write-Output ("ADB interface candidates: {0}" -f $devices.Count)
if ($devices.Count -eq 0) {
  Write-Output "No ADB interface for ${VendorIdProductId}. Check cable / USB debugging / USB mode."
  Finish 2
}

$changed = $false
foreach ($d in $devices) {
  $key = 'HKLM:\SYSTEM\CurrentControlSet\Enum\' + $d.InstanceId + '\Device Parameters'
  $current = $null
  if (Test-Path -LiteralPath $key) {
    $current = Get-ItemProperty -LiteralPath $key
  }
  $values = @()
  if ($current) {
    if ($current.DeviceInterfaceGUID) { $values += $current.DeviceInterfaceGUID }
    if ($current.DeviceInterfaceGUIDs) { $values += $current.DeviceInterfaceGUIDs }
  }
  $has = @($values | Where-Object { $_ -ieq $GOOGLE_GUID }).Count -gt 0
  Write-Output ("{0} | {1} | adb GUID registered: {2}" -f $d.Status, $d.InstanceId, $has)
  if ($CheckOnly -or $has) { continue }

  if (-not $isAdmin) {
    Write-Output 'Administrator permission is required to write the registry.'
    Finish 3
  }

  if (-not (Test-Path -LiteralPath $key)) {
    New-Item -Path $key -Force | Out-Null
  }
  $list = @(@($values) + $GOOGLE_GUID | Where-Object { $_ } | Select-Object -Unique)
  New-ItemProperty -LiteralPath $key -Name DeviceInterfaceGUIDs -PropertyType MultiString -Value $list -Force | Out-Null
  Write-Output ("  wrote DeviceInterfaceGUIDs: {0}" -f ($list -join ', '))
  Write-Output ("  restarting device: {0}" -f $d.InstanceId)
  & pnputil /restart-device $d.InstanceId | Out-Host
  $changed = $true
}

if ($CheckOnly) {
  Finish 0
}

if ($changed) {
  Start-Sleep -Seconds 3
  if (Test-Path -LiteralPath $Adb) {
    & $Adb kill-server 2>$null | Out-Null
    & $Adb start-server 2>$null | Out-Null
    Write-Output '--- adb devices ---'
    & $Adb devices -l
  } else {
    Write-Output "adb not found: $Adb"
  }
}

Finish 0
