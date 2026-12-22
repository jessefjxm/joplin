param(
  [string]$BaseApk = (Join-Path $PSScriptRoot '..\modern-card-ui-android-2026-12-22\joplin-3.7.15-softcard-v2.apk'),
  [string]$Apktool = 'D:\工作综合区\joplin-migration\work\tools\apktool_3.0.3.jar',
  [string]$Keystore = 'D:\工作综合区\joplin-migration\work\modern-card-ui\signing\modern-card.p12',
  [string]$PasswordFile = 'D:\工作综合区\joplin-migration\work\modern-card-ui\signing\keystore-password.txt',
  [string]$OutputApk = (Join-Path $PSScriptRoot 'joplin-3.7.15-softcard-v2-debuggable.apk'),
  [string]$WorkDir = (Join-Path $PSScriptRoot 'build-debuggable'),
  [string]$Java = 'C:\Program Files\Java\jdk-17\bin\java.exe',
  [string]$AndroidSdk = 'D:\Program\Android\Sdk'
)

# 生成同签名的 debuggable 助手 APK（只改 AndroidManifest 的 android:debuggable）。
# 仅用于让 push_profile_direct.py 通过 adb run-as 临时写入数据；迁移完请换回正常版。
$ErrorActionPreference = 'Stop'
$buildTools = Join-Path $AndroidSdk 'build-tools\36.0.0'
$decoded = Join-Path $WorkDir 'apktool'
$unsigned = Join-Path $WorkDir 'joplin-debug-unsigned.apk'
$aligned = Join-Path $WorkDir 'joplin-debug-aligned.apk'
$manifest = Join-Path $decoded 'AndroidManifest.xml'

if (-not (Test-Path -LiteralPath $BaseApk)) { throw "Base APK not found: $BaseApk" }
if (-not (Test-Path -LiteralPath $Apktool)) { throw "apktool not found: $Apktool" }
if (-not (Test-Path -LiteralPath $Keystore)) { throw "Keystore not found: $Keystore" }
if (-not (Test-Path -LiteralPath $PasswordFile)) { throw "Password file not found: $PasswordFile" }
New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null

Write-Output 'Decoding APK...'
& $Java -jar $Apktool d -f -s -o $decoded $BaseApk
if ($LASTEXITCODE -ne 0) { throw 'apktool decode failed' }

$content = [System.IO.File]::ReadAllText($manifest)
if ($content -match 'android:debuggable="[^"]*"') {
  $content = $content -replace 'android:debuggable="[^"]*"', 'android:debuggable="true"'
} else {
  $content = $content -replace '<application\s', '<application android:debuggable="true" '
}
[System.IO.File]::WriteAllText($manifest, $content, (New-Object System.Text.UTF8Encoding($false)))

Write-Output 'Building APK...'
& $Java -jar $Apktool b $decoded -o $unsigned
if ($LASTEXITCODE -ne 0) { throw 'apktool build failed' }

Write-Output 'Aligning and signing...'
& (Join-Path $buildTools 'zipalign.exe') -f -p 4 $unsigned $aligned
if ($LASTEXITCODE -ne 0) { throw 'zipalign failed' }
$password = (Get-Content -LiteralPath $PasswordFile -Raw).Trim()
$apksigner = Join-Path $buildTools 'lib\apksigner.jar'
& $Java -jar $apksigner sign --ks $Keystore --ks-type PKCS12 --ks-pass "pass:$password" --key-pass "pass:$password" --ks-key-alias softcard --out $OutputApk $aligned
if ($LASTEXITCODE -ne 0) { throw 'apksigner failed' }
& $Java -jar $apksigner verify --verbose --print-certs $OutputApk | Select-Object -First 12
if ($LASTEXITCODE -ne 0) { throw 'apksigner verify failed' }

$hash = (Get-FileHash -LiteralPath $OutputApk -Algorithm SHA256).Hash
Write-Output "Built: $OutputApk"
Write-Output "SHA256: $hash"
