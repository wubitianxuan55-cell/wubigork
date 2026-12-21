# Build the Gaea mobile shell HAP (HarmonyOS ArkTS, mobile phase 5c) from the
# command line -- no DevEco GUI needed. Injects the three things the GUI would
# set up for you (SDK home, bundled node, bundled JBR on PATH), runs hvigor
# assembleHap, then signs the unsigned HAP when signing material is present.
# ASCII only (ps1 BOM rule).
#
#   build-mobile-shell.ps1             build; sign when material is present
#   build-mobile-shell.ps1 -Install    ... and hdc install the signed HAP when the phone is connected
#   build-mobile-shell.ps1 -GenKey     one-time: create the debug keystore + CSR under home\mobile\signing\
#   build-mobile-shell.ps1 -GenReleaseKey  one-time: the release keystore + CSR under home\mobile\signing\release\
#   build-mobile-shell.ps1 -Release    build a RELEASE-signed .app for AGC (invited testing)
#   publish-mobile-shell.ps1           the shell the phone actually updates from: designated device
#                                      distribution (release HAP + signed manifest + version.json)
#
# -Publish is refused on purpose: version.json (what the shell's update check reads) belongs to
# publish-mobile-shell.ps1 since 2026-12-21. A debug build writing it would advertise a version
# the store installer cannot deliver, and drop the manifest url the card needs.
#
# Debug material lives in home\mobile\signing\ (git-ignored, never in the repo):
#   key.p12, cert.cer, profile.p7b, key.properties (keyAlias / storePassword / keyPassword).
# -GenKey makes key.p12, key.properties and certreq.csr; upload the CSR to AGC for the
# debug certificate (cert.cer) and create the debug profile (profile.p7b) bound to the
# phone's UDID. Signing runs after the build with hap-sign-tool, so no password
# ever enters the tracked build-profile.json5.
# The release material lives in home\mobile\signing\release\ with the same file
# names: upload its certreq.csr to AGC for a RELEASE certificate; publish-mobile-shell.ps1
# signs with that certificate and the designated-device profile (profile-device.p7b), -Release
# lets hvigor sign an .app (see the release section below) for AGC's invited testing.
param(
  [switch]$Publish,
  [switch]$Install,
  [switch]$GenKey,
  [switch]$GenReleaseKey,
  [switch]$Release
)
$ErrorActionPreference = 'Stop'
if ($Publish) {
  throw '-Publish is gone: the shell on the phone takes its updates through designated device distribution. Bump AppScope\app.json5 and run scripts\publish-mobile-shell.ps1 (it writes home\mobile\shell\version.json and the manifest the update card opens). For a cable install of a debug build use -Install alone.'
}
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$project = Join-Path $root 'tools\gaea-mobile-shell'
$signingDir = Join-Path $root 'home\mobile\signing'
$shellDir = Join-Path $root 'home\mobile\shell'

# DevEco Studio location; override with DEVECO_HOME if installed elsewhere.
$deveco = if ($env:DEVECO_HOME) { $env:DEVECO_HOME } else { 'C:\Program Files\Huawei\DevEco Studio' }
$sdk = Join-Path $deveco 'sdk'
$node = Join-Path $deveco 'tools\node\node.exe'
$hvigorw = Join-Path $deveco 'tools\hvigor\bin\hvigorw.js'
$jbrBin = Join-Path $deveco 'jbr\bin'
$java = Join-Path $jbrBin 'java.exe'
$keytool = Join-Path $jbrBin 'keytool.exe'
$toolchains = Join-Path $sdk 'default\openharmony\toolchains'
$signTool = Join-Path $toolchains 'lib\hap-sign-tool.jar'
$hdc = Join-Path $toolchains 'hdc.exe'
foreach ($p in @($node, $hvigorw, $java, $keytool, $signTool, $hdc)) {
  if (-not (Test-Path $p)) { throw "Missing DevEco component: $p (set DEVECO_HOME if DevEco Studio lives elsewhere)" }
}

# compatibleSdkVersion of the shell project in API terms (5.0.0(12) -> 12); hap-sign-tool wants it for hap input.
$compatibleApi = 12

# ---------------------------------------------------------------- one-time key material
function New-KeyMaterial([string]$dir, [string]$alias, [string]$what, [int]$validityDays) {
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $p12 = Join-Path $dir 'key.p12'
  $props = Join-Path $dir 'key.properties'
  $csr = Join-Path $dir 'certreq.csr'
  if ((Test-Path $p12) -or (Test-Path $props)) {
    throw "Signing material already exists in $dir - delete it by hand if you really want a new key."
  }
  # Random hex password, never printed. PKCS12 keeps one password for store and key.
  $bytes = New-Object byte[] 18
  ([System.Security.Cryptography.RandomNumberGenerator]::Create()).GetBytes($bytes)
  $password = ($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
  & $keytool -genkeypair -alias $alias -keyalg EC -sigalg SHA256withECDSA -keysize 256 -keystore $p12 -storetype PKCS12 -validity $validityDays -dname 'CN=Gaea Shell, OU=gaea, O=gaea, C=CN' -storepass $password -keypass $password
  if ($LASTEXITCODE -ne 0) { throw 'keytool -genkeypair failed' }
  # -sigalg on -certreq is spelled out on purpose: this JBR defaults the CSR to
  # SHA384withECDSA, AGC documents SHA256withECDSA.
  & $keytool -certreq -alias $alias -keyalg EC -sigalg SHA256withECDSA -keystore $p12 -storepass $password -file $csr
  if ($LASTEXITCODE -ne 0) { throw 'keytool -certreq failed' }
  Set-Content -Path $props -Encoding ASCII -Value @("keyAlias=$alias", "storePassword=$password", "keyPassword=$password")
  Write-Host "$what keystore: $p12"
  Write-Host "$what CSR (upload to AGC): $csr"
}
if ($GenKey) {
  New-KeyMaterial $signingDir 'gaeashell' 'Debug' 3650
  Write-Host 'AGC: certificate management > new > DEBUG certificate > upload the CSR; then a DEBUG profile bound to the phone UDID.'
  return
}
$releaseSigningDir = Join-Path $signingDir 'release'
if ($GenReleaseKey) {
  # AGC's certificate page asks for 25 years or more on the key behind a release CSR
  # ("25 years refers to the CSR file", developer FAQ on upload and signing); 30 years here.
  New-KeyMaterial $releaseSigningDir 'gaeashell-release' 'Release' 10950
  Write-Host 'AGC: certificate management > new > RELEASE certificate > upload the CSR; then a RELEASE profile for com.gaea.shell.'
  Write-Host 'Keep this key: a lost release key means a new release certificate before the next update.'
  return
}

# versionCode / versionName of the shell, for the names of what gets handed out.
function Read-AppVersion {
  $appJson = Get-Content (Join-Path $project 'AppScope\app.json5') -Raw
  $code = [regex]::Match($appJson, '"versionCode"\s*:\s*(\d+)').Groups[1].Value
  $name = [regex]::Match($appJson, '"versionName"\s*:\s*"([^"]+)"').Groups[1].Value
  if (-not $code -or -not $name) { throw 'Could not read versionCode / versionName from AppScope\app.json5' }
  return @{ Code = $code; Name = $name }
}

# ---------------------------------------------------------------- boot film (mobile portrait asset)
# The shell bundles its own mobile boot film: a portrait 9:16 clip (H.264 + AAC, with
# narration) generated with xAI through Gaea's video chain -- the same way the desktop
# film was made (see docs\gaea-boot-suite-guide-2026-12-18.md). The tracked source lives
# at tools\gaea-mobile-shell\boot\boot-film.mp4; this script copies it into rawfile
# (the rawfile copy is a generated file, git-ignored) and writes boot-film.json with a
# short fingerprint the shell logs at film start. The desktop template chain
# (home\dsh-startup.json -> home\startup-templates) is no longer consulted: the mobile
# film only changes when the shell is rebuilt, so the versionCode bump in
# AppScope\app.json5 already covers update detection (no splashRev in the manifest).
$rawDir = Join-Path $project 'entry\src\main\resources\rawfile'
$filmFile = Join-Path $rawDir 'boot-film.mp4'
$filmInfo = Join-Path $rawDir 'boot-film.json'
$filmSrc = Join-Path $project 'boot\boot-film.mp4'
if (-not (Test-Path $filmSrc)) {
  throw "Mobile boot film missing: $filmSrc. Generate a portrait clip (9:16, H.264 + AAC, about 5-8s, with narration) and save it there (see docs\gaea-mobile-shell-build.md)."
}
New-Item -ItemType Directory -Force -Path $rawDir | Out-Null
Copy-Item $filmSrc $filmFile -Force
$filmRev = (Get-FileHash $filmFile -Algorithm SHA256).Hash.ToLower().Substring(0, 16)
$info = "{`n  `"rev`": `"$filmRev`"`n}`n"
[IO.File]::WriteAllText($filmInfo, $info, (New-Object Text.UTF8Encoding $false))
Write-Host ("Boot film: {0} ({1:N2} MB, rev {2}) -> bundled" -f $filmSrc, ((Get-Item $filmSrc).Length / 1MB), $filmRev)

# ---------------------------------------------------------------- bundled reading fonts
# HarmonyOS ships a single CJK face, so the reader's font picker is a no-op on the
# phone. The shell bundles two open-licence reading fonts (subset WOFF2, sources and
# provenance in tools\gaea-mobile-shell\fonts\README.md): the page fetches
# ${origin}/__gaea_fonts/<key>.woff2 and the shell answers from rawfile (onInterceptRequest).
# The key list has one source of truth -- GaeaAssets.FONT_KEYS in GaeaAssets.ets.
$assetsEts = Get-Content -Raw (Join-Path $project 'entry\src\main\ets\common\GaeaAssets.ets')
$keyMatch = [regex]::Match($assetsEts, 'FONT_KEYS:\s*Array<string>\s*=\s*\[(.*?)\]')
if (-not $keyMatch.Success) { throw 'Could not read GaeaAssets.FONT_KEYS from GaeaAssets.ets' }
$fontKeys = [regex]::Matches($keyMatch.Groups[1].Value, "'([^']+)'") | ForEach-Object { $_.Groups[1].Value }
if (@($fontKeys).Count -eq 0) { throw 'GaeaAssets.FONT_KEYS is empty' }
$fontsSrc = Join-Path $project 'fonts'
$fontsRaw = Join-Path $rawDir 'fonts'
New-Item -ItemType Directory -Force -Path $fontsRaw | Out-Null
foreach ($key in $fontKeys) {
  $fontSrc = Join-Path $fontsSrc "$key.woff2"
  if (-not (Test-Path $fontSrc)) { throw "Bundled font missing: $fontSrc (see tools\gaea-mobile-shell\fonts\README.md)" }
  Copy-Item $fontSrc (Join-Path $fontsRaw "$key.woff2") -Force
  Write-Host ("Font: {0} ({1:N2} MB) -> bundled" -f $key, ((Get-Item $fontSrc).Length / 1MB))
}

# ---------------------------------------------------------------- release .app (AGC)
# AGC (invited testing = remote updates) only takes a release-signed .app. hvigor does
# the whole chain itself -- SignHap, PackageApp, SignApp -- once it finds a signing
# config: the product names it ("signingConfig": "release" in build-profile.json5) and
# the material comes from the git-ignored .sign\sign-config.json5, written here with the
# passwords in hvigor's encrypted form (scripts\hvigor-sign-config.mjs). The signed .app
# carries one app-level signature; the HAP inside it is the unsigned build output by
# design (checked against hvigor's own output), so nothing is signed by hand here.
# The config is removed afterwards so the debug flow below never sees it.
$signConfigDir = Join-Path $project '.sign'
if ($Release) {
  if ($Install) { throw '-Release cannot be combined with -Install (that is for the debug HAP)' }
  $missing = @(@('key.p12', 'cert.cer', 'profile.p7b', 'key.properties') | ForEach-Object { Join-Path $releaseSigningDir $_ } | Where-Object { -not (Test-Path $_) })
  if ($missing.Count -gt 0) {
    throw ("Release signing material missing (run -GenReleaseKey once, then fetch the RELEASE cert.cer / profile.p7b from AGC): " + (($missing | ForEach-Object { Split-Path -Leaf $_ }) -join ', '))
  }
  $env:DEVECO_SDK_HOME = $sdk
  $env:Path = "$jbrBin;$env:Path"
  try {
    & $node (Join-Path $root 'scripts\hvigor-sign-config.mjs') --signing-dir $releaseSigningDir --name release --out (Join-Path $signConfigDir 'sign-config.json5')
    if ($LASTEXITCODE -ne 0) { throw 'hvigor-sign-config.mjs failed' }
    Push-Location $project
    try {
      & $node $hvigorw --mode project -p product=default -p buildMode=release assembleApp --no-daemon
      $buildExit = $LASTEXITCODE
    } finally {
      Pop-Location
    }
    if ($buildExit -ne 0) { throw "hvigor assembleApp failed (exit $buildExit)" }
  } finally {
    if (Test-Path $signConfigDir) { Remove-Item -Recurse -Force $signConfigDir }
  }
  $appOutDir = Join-Path $project 'build\outputs\default'
  $apps = @(Get-ChildItem $appOutDir -Filter '*-signed.app' -File -ErrorAction SilentlyContinue)
  if ($apps.Count -ne 1) { throw "Expected exactly one signed .app under $appOutDir, found $($apps.Count)" }
  $signedApp = $apps[0].FullName
  # Verify the app-level signature with the signing tool itself before handing the file out.
  $verifyCer = Join-Path $env:TEMP 'gaea-shell-verify.cer'
  $verifyP7b = Join-Path $env:TEMP 'gaea-shell-verify.p7b'
  & $java -jar $signTool verify-app -inFile $signedApp -outCertChain $verifyCer -outProfile $verifyP7b
  $verifyExit = $LASTEXITCODE
  Remove-Item $verifyCer, $verifyP7b -Force -ErrorAction SilentlyContinue
  if ($verifyExit -ne 0) { throw "verify-app failed on $signedApp (exit $verifyExit)" }
  $version = Read-AppVersion
  # The file keeps the name hvigor gave it and moves into a versioned folder: AGC's
  # package check (error 1015) fails an .app that was renamed after Build App.
  New-Item -ItemType Directory -Force -Path $shellDir | Out-Null
  $deliverDir = Join-Path $shellDir ("gaea-shell-{0}-{1}" -f $version.Name, $version.Code)
  New-Item -ItemType Directory -Force -Path $deliverDir | Out-Null
  Copy-Item $signedApp $deliverDir -Force
  Write-Host ''
  Write-Host ("Release .app (signed, verified): {0}" -f (Join-Path $deliverDir (Split-Path -Leaf $signedApp)))
  Write-Host 'Upload it to AGC as a test version (invited testing) under its own name. The debug build on the phone has to be uninstalled first: different certificate.'
  return
}

# ---------------------------------------------------------------- build (debug HAP)
if (Test-Path $signConfigDir) { Remove-Item -Recurse -Force $signConfigDir }
$env:DEVECO_SDK_HOME = $sdk
$env:Path = "$jbrBin;$env:Path"
$outDir = Join-Path $project 'entry\build\default\outputs\default'
$unsigned = Join-Path $outDir 'entry-default-unsigned.hap'
$signed = Join-Path $outDir 'entry-default-signed.hap'
Push-Location $project
try {
  & $node $hvigorw --mode module -p product=default assembleHap --no-daemon
  $buildExit = $LASTEXITCODE
} finally {
  Pop-Location
}
if ($buildExit -ne 0) { throw "hvigor build failed (exit $buildExit)" }
if (-not (Test-Path $unsigned)) { throw "Build produced no HAP: $unsigned" }

# ---------------------------------------------------------------- sign (only when material is complete)
$keyP12 = Join-Path $signingDir 'key.p12'
$cert = Join-Path $signingDir 'cert.cer'
$profile = Join-Path $signingDir 'profile.p7b'
$propsFile = Join-Path $signingDir 'key.properties'
$missing = @(@($keyP12, $cert, $profile, $propsFile) | Where-Object { -not (Test-Path $_) })
if ($missing.Count -gt 0) {
  if ($Publish -or $Install) {
    throw ("Signing material missing (run -GenKey once, then fetch cert.cer / profile.p7b from AGC): " + ($missing -join ', '))
  }
  Write-Host ''
  Write-Host "Unsigned HAP: $unsigned"
  Write-Host ("Not signed, missing under $signingDir : " + (($missing | ForEach-Object { Split-Path -Leaf $_ }) -join ', '))
  return
}
$kv = @{}
Get-Content $propsFile | ForEach-Object {
  if ($_ -match '^([^=#\s]+)\s*=\s*(.*)$') { $kv[$matches[1]] = $matches[2] }
}
if (Test-Path $signed) { Remove-Item $signed -Force }
& $java -jar $signTool sign-app -mode localSign -keyAlias $kv['keyAlias'] -keyPwd $kv['keyPassword'] -appCertFile $cert -profileFile $profile -inFile $unsigned -outFile $signed -signAlg SHA256withECDSA -keystoreFile $keyP12 -keystorePwd $kv['storePassword'] -compatibleVersion $compatibleApi
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $signed)) { throw 'hap-sign-tool failed' }
Write-Host ''
Write-Host "Signed HAP: $signed"

# ---------------------------------------------------------------- install over USB
# (version.json is not written here any more: see the note on -Publish at the top.)
if ($Install) {
  $targets = (@(& $hdc list targets) -join ' ').Trim()
  if (-not $targets -or $targets -match 'Empty') {
    throw 'No device: turn on USB debugging on the phone, plug it in, then retry (hdc list targets is empty).'
  }
  Write-Host "Installing to: $targets"
  & $hdc install -r $signed
  if ($LASTEXITCODE -ne 0) { throw 'hdc install failed' }
  Write-Host 'Installed.'
}
