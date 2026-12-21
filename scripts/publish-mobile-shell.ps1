# Publish one build of the Gaea mobile shell through HarmonyOS "designated device
# distribution" (the former internal testing), so the shell on the phone updates
# itself without a cable: build a release HAP, sign it with the release certificate
# plus the device-bound profile, write the distribution manifest, sign the manifest,
# and put everything under home\mobile\shell\harmony where gaea-desktop serves it on
# anonymous routes (the AppGallery installer fetches without cookies). The shell's
# update card opens store://enterprise/manifest?url=<manifest url> (GaeaUpdater.ets).
# scripts\build-mobile-shell.ps1 stays the debug / AGC path.
# ASCII only (ps1 BOM rule).
#
#   publish-mobile-shell.ps1            build + sign + publish (rewrites version.json too)
#   publish-mobile-shell.ps1 -Verify    check what is published (hashes, signatures); changes nothing
#
# Bump AppScope\app.json5 (versionCode and versionName) first: an installed build only
# takes a package whose versionCode is higher.
#
# Why the manifest is signed with the release key and not something of our own: the
# installer checks that the key behind manifest.sign is the key the package is signed
# with (distribution error 10019), so both must come from home\mobile\signing\release.
param(
  [switch]$Verify
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$project = Join-Path $root 'tools\gaea-mobile-shell'
$releaseDir = Join-Path $root 'home\mobile\signing\release'
$shellDir = Join-Path $root 'home\mobile\shell'
$publishDir = Join-Path $shellDir 'harmony'
$toolDir = Join-Path $root 'home\mobile\tools\manifest-sign-tool'

# DevEco Studio location; override with DEVECO_HOME if installed elsewhere.
$deveco = if ($env:DEVECO_HOME) { $env:DEVECO_HOME } else { 'C:\Program Files\Huawei\DevEco Studio' }
$sdk = Join-Path $deveco 'sdk'
$node = Join-Path $deveco 'tools\node\node.exe'
$hvigorw = Join-Path $deveco 'tools\hvigor\bin\hvigorw.js'
$java = Join-Path $deveco 'jbr\bin\java.exe'
$signTool = Join-Path $sdk 'default\openharmony\toolchains\lib\hap-sign-tool.jar'
foreach ($p in @($node, $hvigorw, $java, $signTool)) {
  if (-not (Test-Path $p)) { throw "Missing DevEco component: $p (set DEVECO_HOME if DevEco Studio lives elsewhere)" }
}
$compatibleApi = 12

# ---------------------------------------------------------------- the manifest signing tool
# Huawei's "internal testing" manifest signer, linked from the official guide
# (gitee arkin-internal-testing/internal-testing). It is a 22 KB jar with no network
# code (read before first use: java.security + BouncyCastle + Gson only); its six
# dependencies are stock open-source artifacts whose SHA1 were compared with Maven
# Central. Every file is pinned by SHA256 and re-checked on each run.
$signToolVersion = '1.0.0'
$signToolBase = 'https://gitee.com/arkin-internal-testing/internal-testing/raw/master/'
$pinned = @(
  @{ Rel = "manifest-sign-tool-$signToolVersion.jar"; Hash = '9196039a61b6df1e9cedfece5377f5031d7dac48ad76a210ba3f08d96203dd63' },
  @{ Rel = 'lib/bcprov-jdk18on-1.75.jar'; Hash = '7f24018e9212dbda61c69212f8d7b1524c28efb978f10df590df3b4ccac47bd5' },
  @{ Rel = 'lib/commons-codec-1.15.jar'; Hash = 'b3e9f6d63a790109bf0d056611fbed1cf69055826defeb9894a71369d246ed63' },
  @{ Rel = 'lib/gson-2.9.1.jar'; Hash = '378534e339e6e6d50b1736fb3abb76f1c15d1be3f4c13cec6d536412e23da603' },
  @{ Rel = 'lib/log4j-api-2.23.1.jar'; Hash = '92ec1fd36ab3bc09de6198d2d7c0914685c0f7127ea931acc32fd2ecdd82ea89' },
  @{ Rel = 'lib/log4j-core-2.23.1.jar'; Hash = '7079368005fc34f56248f57f8a8a53361c3a53e9007d556dbc66fc669df081b5' },
  @{ Rel = 'lib/lombok-1.18.26.jar'; Hash = '1ea5ad6c6afcff902d75072b2aaa6695585aebee9f12127e15c0036ba95d2918' }
)
function Ensure-SignTool {
  $downloaded = @()
  foreach ($f in $pinned) {
    $path = Join-Path $toolDir ($f.Rel.Replace('/', '\'))
    if ((Test-Path -LiteralPath $path) -and ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -eq $f.Hash)) { continue }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $path) | Out-Null
    $tmp = $path + '.download'
    # curl.exe rather than Invoke-WebRequest: it ignores the system proxy.
    & curl.exe -s -L -f -m 300 -o $tmp ($signToolBase + $f.Rel)
    if ($LASTEXITCODE -ne 0) { Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue; throw "download failed: $($signToolBase + $f.Rel)" }
    $hash = (Get-FileHash -LiteralPath $tmp -Algorithm SHA256).Hash
    if ($hash -ne $f.Hash) {
      Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue
      throw "downloaded $($f.Rel), but its SHA256 is $hash (pinned: $($f.Hash))"
    }
    Move-Item -Force -LiteralPath $tmp -Destination $path
    $downloaded += $f.Rel
  }
  if ($downloaded.Count -gt 0) { Write-Host ("manifest sign tool $signToolVersion installed, SHA256 verified: " + ($downloaded -join ', ')) }
  return (Join-Path $toolDir "manifest-sign-tool-$signToolVersion.jar")
}

# ---------------------------------------------------------------- helpers
function Read-AppJson([string]$text, [string]$pattern) {
  $m = [regex]::Match($text, $pattern)
  if (-not $m.Success) { throw "could not read $pattern" }
  return $m.Groups[1].Value
}
# The manifest quotes API versions the way the docs do: 50000012 -> 5.0.0(12); from
# API 20 on the dotted form without the level in brackets, 260001026 -> 26.0.1.
function Format-ApiVersion([long]$v) {
  $major = [math]::Floor($v / 10000000)
  $minor = [math]::Floor($v / 100000) % 100
  $patch = [math]::Floor($v / 1000) % 100
  $level = $v % 1000
  if ($major -gt 6) { return "$major.$minor.$patch" }
  return "$major.$minor.$patch($level)"
}
function Read-HapModuleJson([string]$hap) {
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = [System.IO.Compression.ZipFile]::OpenRead($hap)
  try {
    $entry = $zip.GetEntry('module.json')
    if ($null -eq $entry) { throw "no module.json inside $hap" }
    $reader = New-Object System.IO.StreamReader($entry.Open())
    try { return ($reader.ReadToEnd() | ConvertFrom-Json) } finally { $reader.Dispose() }
  } finally { $zip.Dispose() }
}
function Read-DeployDomain {
  # One source of truth for the hosting domain: the shell's tunnel base. deployDomain may
  # not carry a port, and on this line inbound 80/443 is blocked upstream, so the direct
  # entry (port 8443) cannot host the package - only the tunnel domain can.
  $net = Get-Content -Raw -LiteralPath (Join-Path $project 'entry\src\main\ets\common\GaeaNet.ets')
  $host_ = Read-AppJson $net "tunnelBaseUrl: string = 'https://([^']+)'"
  if ($host_ -match ':\d+$') { throw "the tunnel base carries a port ($host_); deployDomain may not" }
  if ($host_ -match '^\d+\.\d+\.\d+\.\d+$') { throw "the tunnel base is an IP literal ($host_); deployDomain must be a domain" }
  return $host_
}

$manifestJar = Ensure-SignTool
# The package name carries the versionCode: every version has its own URL, so a cache
# keyed by URL (the installer, the tunnel gateway) can never hand an old package to a
# new manifest (that is distribution error 10020, the hash does not match).
$manifestOut = Join-Path $publishDir 'manifest.json5'
$domain = Read-DeployDomain

# ---------------------------------------------------------------- verify what is published
if ($Verify) {
  foreach ($f in @($manifestOut, (Join-Path $shellDir 'version.json'))) {
    if (-not (Test-Path -LiteralPath $f)) { throw "not published yet: $f (run without -Verify)" }
  }
  $kv = @{}
  Get-Content -LiteralPath (Join-Path $releaseDir 'key.properties') | ForEach-Object {
    if ($_ -match '^([^=#\s]+)\s*=\s*(.*)$') { $kv[$matches[1]] = $matches[2] }
  }
  $manifest = Get-Content -Raw -LiteralPath $manifestOut | ConvertFrom-Json
  $module = $manifest.app.modules[0]
  if ($manifest.app.deployDomain -ne $domain) { throw "the manifest's deployDomain $($manifest.app.deployDomain) is not the shell's tunnel domain $domain" }
  $hapOut = Join-Path $publishDir ("entry-{0}.hap" -f $manifest.app.versionCode)
  if ($module.packageUrl -ne "https://$domain/gaea-mobile/harmony/$(Split-Path -Leaf $hapOut)") { throw "unexpected packageUrl $($module.packageUrl)" }
  if (-not (Test-Path -LiteralPath $hapOut)) { throw "the package the manifest names is missing: $hapOut" }
  $hash = (Get-FileHash -LiteralPath $hapOut -Algorithm SHA256).Hash
  if ($hash -ne $module.packageHash) { throw "$(Split-Path -Leaf $hapOut) hash $hash differs from the manifest's packageHash $($module.packageHash)" }
  $tmpCer = Join-Path $env:TEMP 'gaea-verify.cer'
  $tmpP7b = Join-Path $env:TEMP 'gaea-verify.p7b'
  # The signing tools log to stderr; under Stop a 2>&1 would turn that into a terminating error.
  & $java -jar $signTool verify-app -inFile $hapOut -outCertChain $tmpCer -outProfile $tmpP7b
  $hapExit = $LASTEXITCODE
  Remove-Item -LiteralPath $tmpCer, $tmpP7b -Force -ErrorAction SilentlyContinue
  if ($hapExit -ne 0) { throw "verify-app failed on $hapOut (exit $hapExit)" }
  & $java -jar $manifestJar -operation verify -inputFile $manifestOut -keystore (Join-Path $releaseDir 'key.p12') -keystorepasswd $kv['storePassword']
  if ($LASTEXITCODE -ne 0) { throw "the manifest signature does not verify against the release key" }
  Write-Host ("published: {0} (versionCode {1}) on {2}" -f $manifest.app.versionName, $manifest.app.versionCode, $domain)
  Write-Host ("{0} sha256 {1}" -f (Split-Path -Leaf $hapOut), $hash)
  Write-Host 'package signature, manifest hash and manifest signature all verified.'
  return
}

# ---------------------------------------------------------------- build (debug prep, then the release HAP)
# The debug script copies the boot film and the fonts into rawfile and proves the
# project still builds and signs; the release HAP below is built from that tree.
& (Join-Path $root 'scripts\build-mobile-shell.ps1')
if ($LASTEXITCODE -ne 0) { throw 'build-mobile-shell.ps1 failed' }
$unsigned = Join-Path $project 'entry\build\default\outputs\default\entry-default-unsigned.hap'
if (Test-Path -LiteralPath $unsigned) { Remove-Item -LiteralPath $unsigned -Force }
$env:DEVECO_SDK_HOME = $sdk
$env:Path = (Join-Path $deveco 'jbr\bin') + ';' + $env:Path
Push-Location $project
try {
  & $node $hvigorw --mode module -p product=default -p buildMode=release assembleHap --no-daemon
  $buildExit = $LASTEXITCODE
} finally {
  Pop-Location
}
if ($buildExit -ne 0) { throw "hvigor release build failed (exit $buildExit)" }
if (-not (Test-Path -LiteralPath $unsigned)) { throw "Build produced no HAP: $unsigned" }

# ---------------------------------------------------------------- sign with the release material
$material = @{}
foreach ($name in @('key.p12', 'key.properties', 'cert.cer', 'profile-device.p7b')) {
  $p = Join-Path $releaseDir $name
  if (-not (Test-Path -LiteralPath $p)) { throw "release material missing: $p (AGC: release certificate from release\certreq.csr, then a profile of type 'designated device distribution' with the phone's UDID)" }
  $material[$name] = $p
}
$kv = @{}
Get-Content -LiteralPath $material['key.properties'] | ForEach-Object {
  if ($_ -match '^([^=#\s]+)\s*=\s*(.*)$') { $kv[$matches[1]] = $matches[2] }
}
New-Item -ItemType Directory -Force -Path $publishDir | Out-Null
$appJson = Get-Content -Raw -LiteralPath (Join-Path $project 'AppScope\app.json5')
$versionCode = [long](Read-AppJson $appJson '"versionCode"\s*:\s*(\d+)')
$hapOut = Join-Path $publishDir ("entry-{0}.hap" -f $versionCode)
if (Test-Path -LiteralPath $hapOut) { Remove-Item -LiteralPath $hapOut -Force }
& $java -jar $signTool sign-app -mode localSign -keyAlias $kv['keyAlias'] -keyPwd $kv['keyPassword'] -appCertFile $material['cert.cer'] -profileFile $material['profile-device.p7b'] -inFile $unsigned -outFile $hapOut -signAlg SHA256withECDSA -keystoreFile $material['key.p12'] -keystorePwd $kv['storePassword'] -compatibleVersion $compatibleApi
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $hapOut)) { throw 'hap-sign-tool failed' }

# ---------------------------------------------------------------- manifest
# Every value the installer cross-checks against the package (10024) is read back
# from the signed HAP, never typed in: bundleName, versionCode, minAPIVersion.
$moduleJson = Read-HapModuleJson $hapOut
$appInfo = $moduleJson.app
if ([long]$appInfo.versionCode -ne $versionCode) { throw "the package's versionCode $($appInfo.versionCode) is not the $versionCode read from app.json5" }
$label = Read-AppJson (Get-Content -Raw -LiteralPath (Join-Path $project 'AppScope\resources\base\element\string.json')) '"name":\s*"app_name",\s*"value":\s*"([^"]+)"'
$hash = (Get-FileHash -LiteralPath $hapOut -Algorithm SHA256).Hash
$minApi = Format-ApiVersion ([long]$appInfo.minAPIVersion)
$targetApi = Format-ApiVersion ([long]$appInfo.targetAPIVersion)
$base = "https://$domain"
$unsignedManifest = Join-Path $env:TEMP 'gaea-manifest.unsigned.json5'
$manifestText = @(
  '{',
  '  "app": {',
  ('    "bundleName": "{0}",' -f $appInfo.bundleName),
  '    "bundleType": "app",',
  ('    "versionCode": {0},' -f $appInfo.versionCode),
  ('    "versionName": "{0}",' -f $appInfo.versionName),
  ('    "label": "{0}",' -f $label),
  ('    "deployDomain": "{0}",' -f $domain),
  '    "icons": {',
  ('      "normal": "{0}/gaea-desktop/icon-256.png",' -f $base),
  ('      "large": "{0}/gaea-desktop/icon-512.png"' -f $base),
  '    },',
  ('    "minAPIVersion": "{0}",' -f $minApi),
  ('    "targetAPIVersion": "{0}",' -f $targetApi),
  '    "modules": [',
  '      {',
  '        "name": "entry",',
  '        "type": "entry",',
  '        "deviceTypes": ["phone"],',
  ('        "packageUrl": "{0}/gaea-mobile/harmony/{1}",' -f $base, (Split-Path -Leaf $hapOut)),
  ('        "packageHash": "{0}"' -f $hash),
  '      }',
  '    ]',
  '  },',
  '  "sign": ""',
  '}',
  ''
) -join "`r`n"
# UTF-8 without BOM: the installer reads the file as JSON; a BOM is not JSON.
[IO.File]::WriteAllText($unsignedManifest, $manifestText, (New-Object Text.UTF8Encoding $false))
if (Test-Path -LiteralPath $manifestOut) { Remove-Item -LiteralPath $manifestOut -Force }
try {
  & $java -jar $manifestJar -operation sign -mode localjks -privatekey $kv['keyAlias'] -inputFile $unsignedManifest -outputFile $manifestOut -keystore $material['key.p12'] -keystorepasswd $kv['storePassword'] -keyaliaspasswd $kv['keyPassword']
  $signExit = $LASTEXITCODE
} finally {
  Remove-Item -LiteralPath $unsignedManifest -Force -ErrorAction SilentlyContinue
}
if ($signExit -ne 0 -or -not (Test-Path -LiteralPath $manifestOut)) { throw 'signing the manifest failed' }
$signedManifest = Get-Content -Raw -LiteralPath $manifestOut | ConvertFrom-Json
if ([string]::IsNullOrEmpty($signedManifest.sign)) { throw 'the signed manifest carries no sign' }
# Only the package the manifest names stays: nothing points at the older ones any more.
foreach ($old in @(Get-ChildItem -LiteralPath $publishDir -Filter 'entry-*.hap' -File)) {
  if ($old.FullName -ne $hapOut) { Remove-Item -LiteralPath $old.FullName -Force }
}

# ---------------------------------------------------------------- version.json (what the shell's update check reads)
$versionJson = "{{`n  `"versionCode`": {0},`n  `"versionName`": `"{1}`",`n  `"manifest`": `"{2}/gaea-mobile/harmony/manifest.json5`"`n}}`n" -f $appInfo.versionCode, $appInfo.versionName, $base
[IO.File]::WriteAllText((Join-Path $shellDir 'version.json'), $versionJson, (New-Object Text.UTF8Encoding $false))

Write-Host ''
Write-Host ("Published {0} (versionCode {1}) for designated device distribution on {2}" -f $appInfo.versionName, $appInfo.versionCode, $domain)
Write-Host ("  package  {0}  sha256 {1}" -f $hapOut, $hash)
Write-Host ("  manifest {0}" -f $manifestOut)
Write-Host ("  version.json -> {0} (the shell opens the store installer when it sees this versionCode)" -f (Join-Path $shellDir 'version.json'))
Write-Host 'The published version expires on the phone 90 days after it was installed there (distribution rule): republish within that time.'
