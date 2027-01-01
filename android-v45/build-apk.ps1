param(
  [string]$SourceDir = 'D:\工作综合区\joplin-migration\work\joplin-android-3.7.15',
  [string]$BaseApk = 'D:\工作综合区\joplin-migration\modern-card-ui-android-2026-12-23-v44\joplin-3.7.15-softcard-v44.apk',
  [string]$Workspace = 'D:\工作综合区\joplin-migration',
  [string]$Keystore = 'D:\工作综合区\joplin-migration\work\modern-card-ui\signing\modern-card.p12',
  [string]$PasswordFile = 'D:\工作综合区\joplin-migration\work\modern-card-ui\signing\keystore-password.txt',
  [string]$OutputApk = (Join-Path $PSScriptRoot 'joplin-3.7.15-softcard-v45.apk'),
  [string]$Dex = 'D:\工作综合区\joplin-migration\work\android-v45-features-20270101\build-native\dexout\classes.dex',
  [string]$Node = 'D:\Program\nodejs\node.exe',
  [string]$Java = 'C:\Program Files\Java\jdk-17\bin\java.exe',
  [string]$AndroidSdk = 'D:\Program\Android\Sdk',
  [string]$Python = 'python',
  [switch]$Prepare
)

# joplin-android-lock-wrapper v1: serialize Android source/build/install work across sessions.
$androidLockScript = Join-Path (Split-Path $PSScriptRoot -Parent) 'work\android-lock.ps1'
if (-not (Test-Path -LiteralPath $androidLockScript)) {
  throw "Android lock helper not found: $androidLockScript"
}
$androidLock = & $androidLockScript acquire -Purpose ("build " + (Split-Path $PSScriptRoot -Leaf)) -TtlMinutes 90 -PassThru
if (-not $androidLock -or -not $androidLock.ok) {
  throw 'Could not acquire the Android build lock.'
}
try {

$ErrorActionPreference = 'Stop'
$buildTools = Join-Path $AndroidSdk 'build-tools\36.0.0'
$buildDir = Join-Path $PSScriptRoot 'build'
$sourceInfo = Get-Item -LiteralPath $SourceDir
$sourceReal = if ($sourceInfo.LinkType -eq 'Junction') { @($sourceInfo.Target)[0] } else { $sourceInfo.FullName }

if (-not (Test-Path -LiteralPath (Join-Path $sourceReal 'packages\app-mobile\node_modules\react-native\package.json'))) {
  throw "Source dependencies are not installed in $sourceReal. Run yarn install first (see README.md)."
}
if (-not (Test-Path -LiteralPath $BaseApk)) { throw "Base APK not found: $BaseApk" }
if (-not (Test-Path -LiteralPath $Dex)) { throw "New classes5.dex not found: $Dex" }

New-Item -ItemType Directory -Force -Path $buildDir | Out-Null

if ($Prepare) {
  Write-Output 'Preparing local packages and app-mobile TypeScript output...'
  Push-Location $SourceDir
  try {
    $yarn = '.yarn\releases\yarn-4.16.0.cjs'
    & $Node $yarn workspaces foreach -R --topological-dev --from @joplin/app-mobile --jobs 2 run build
    if ($LASTEXITCODE -ne 0) { throw 'Dependency build failed' }
    & $Node $yarn workspace @joplin/app-mobile tsc
    if ($LASTEXITCODE -ne 0) { throw 'app-mobile tsc failed' }
    & $Node $yarn workspaces foreach --worktree --parallel --interlaced --jobs 2 run tsc
    if ($LASTEXITCODE -ne 0) { throw 'Workspace tsc failed' }
  } finally {
    Pop-Location
  }
}

$appMobile = Join-Path $sourceReal 'packages\app-mobile'
$jsBundle = Join-Path $buildDir 'index.android.js'
Write-Output 'Bundling JavaScript (Metro)...'
$env:NODE_ENV = 'production'
$env:NODE_OPTIONS = '--max-old-space-size=8192'
$env:CI = '1'
Push-Location $appMobile
try {
  & $Node '.\node_modules\react-native\cli.js' bundle --platform android --dev false --reset-cache `
    --entry-file (Join-Path $appMobile 'index.js') `
    --config (Join-Path $appMobile 'metro.config.js') `
    --bundle-output $jsBundle `
    --assets-dest (Join-Path $buildDir 'assets')
  if ($LASTEXITCODE -ne 0) { throw 'Metro bundle failed' }
} finally {
  Pop-Location
}

Write-Output 'Compiling Hermes bytecode...'
$hermes = Join-Path $appMobile 'node_modules\react-native\sdks\hermesc\win64-bin\hermesc.exe'
$hbc = Join-Path $buildDir 'index.android.bundle'
$hermesErr = Join-Path $buildDir 'hermes.stderr.txt'
$hermesOut = Join-Path $buildDir 'hermes.stdout.txt'
& $hermes -emit-binary -O "-out=$hbc" $jsBundle 2> $hermesErr
if ($LASTEXITCODE -ne 0) {
  throw "hermesc failed (exit $LASTEXITCODE); see $hermesErr"
}

Write-Output 'Patching APK...'
$unsigned = Join-Path $buildDir 'joplin-softcard-unsigned.apk'
$aligned = Join-Path $buildDir 'joplin-softcard-aligned.apk'
& $Python (Join-Path $PSScriptRoot 'tools\patch-apk.py') $BaseApk $hbc $Dex $unsigned
if ($LASTEXITCODE -ne 0) { throw 'APK patch failed' }
& (Join-Path $buildTools 'zipalign.exe') -f -p 4 $unsigned $aligned
if ($LASTEXITCODE -ne 0) { throw 'zipalign failed' }

Write-Output 'Signing APK...'
$password = (Get-Content -LiteralPath $PasswordFile -Raw).Trim()
$apksigner = Join-Path $buildTools 'lib\apksigner.jar'
& $Java -jar $apksigner sign --ks $Keystore --ks-type PKCS12 --ks-pass "pass:$password" --key-pass "pass:$password" --ks-key-alias softcard --out $OutputApk $aligned
if ($LASTEXITCODE -ne 0) { throw 'apksigner failed' }
& $Java -jar $apksigner verify --verbose --print-certs $OutputApk
if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed' }

Write-Output "Built and verified: $OutputApk"

} finally {
  if ($androidLock -and $androidLock.acquiredByThisCall) {
    try { & $androidLockScript release -Owner $androidLock.owner -Token $androidLock.token 2>$null | Out-Null }
    catch { Write-Warning "Android lock release failed: $($_.Exception.Message)" }
  }
}



