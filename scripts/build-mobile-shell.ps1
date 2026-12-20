# Build the Gaea mobile shell HAP (HarmonyOS ArkTS, mobile phase 5c) from the
# command line -- no DevEco GUI needed. Injects the three things the GUI would
# set up for you (SDK home, bundled node, bundled JBR on PATH), runs hvigor
# assembleHap, then signs the unsigned HAP when signing material is present.
# ASCII only (ps1 BOM rule).
#
#   build-mobile-shell.ps1             build; sign when material is present
#   build-mobile-shell.ps1 -Publish    ... and write home\mobile\shell\version.json (the shell's update check reads it)
#   build-mobile-shell.ps1 -Install    ... and hdc install the signed HAP when the phone is connected
#   build-mobile-shell.ps1 -GenKey     one-time: create the debug keystore + CSR under home\mobile\signing\
#
# Signing material lives in home\mobile\signing\ (git-ignored, never in the repo):
#   key.p12, cert.cer, profile.p7b, key.properties (keyAlias / storePassword / keyPassword).
# -GenKey makes key.p12, key.properties and certreq.csr; upload the CSR to AGC for the
# debug certificate (cert.cer) and create the debug profile (profile.p7b) bound to
# the phone's UDID. Signing runs after the build with hap-sign-tool, so no password
# ever enters the tracked build-profile.json5.
param(
  [switch]$Publish,
  [switch]$Install,
  [switch]$GenKey
)
$ErrorActionPreference = 'Stop'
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
if ($GenKey) {
  New-Item -ItemType Directory -Force -Path $signingDir | Out-Null
  $p12 = Join-Path $signingDir 'key.p12'
  $props = Join-Path $signingDir 'key.properties'
  $csr = Join-Path $signingDir 'certreq.csr'
  if ((Test-Path $p12) -or (Test-Path $props)) {
    throw "Signing material already exists in $signingDir - delete it by hand if you really want a new key."
  }
  # Random hex password, never printed. PKCS12 keeps one password for store and key.
  $bytes = New-Object byte[] 18
  ([System.Security.Cryptography.RandomNumberGenerator]::Create()).GetBytes($bytes)
  $password = ($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
  $alias = 'gaeashell'
  & $keytool -genkeypair -alias $alias -keyalg EC -sigalg SHA256withECDSA -keysize 256 -keystore $p12 -storetype PKCS12 -validity 3650 -dname 'CN=Gaea Shell, OU=gaea, O=gaea, C=CN' -storepass $password -keypass $password
  if ($LASTEXITCODE -ne 0) { throw 'keytool -genkeypair failed' }
  # -sigalg on -certreq is spelled out on purpose: this JBR defaults the CSR to
  # SHA384withECDSA, AGC documents SHA256withECDSA.
  & $keytool -certreq -alias $alias -keyalg EC -sigalg SHA256withECDSA -keystore $p12 -storepass $password -file $csr
  if ($LASTEXITCODE -ne 0) { throw 'keytool -certreq failed' }
  Set-Content -Path $props -Encoding ASCII -Value @("keyAlias=$alias", "storePassword=$password", "keyPassword=$password")
  Write-Host "Keystore: $p12"
  Write-Host "CSR (upload to AGC for the debug certificate): $csr"
  return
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

# ---------------------------------------------------------------- build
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

# ---------------------------------------------------------------- publish version.json
if ($Publish) {
  $appJson = Get-Content (Join-Path $project 'AppScope\app.json5') -Raw
  $versionCode = [regex]::Match($appJson, '"versionCode"\s*:\s*(\d+)').Groups[1].Value
  $versionName = [regex]::Match($appJson, '"versionName"\s*:\s*"([^"]+)"').Groups[1].Value
  if (-not $versionCode -or -not $versionName) { throw 'Could not read versionCode / versionName from AppScope\app.json5' }
  New-Item -ItemType Directory -Force -Path $shellDir | Out-Null
  # Version only: the mobile film ships inside the shell package, so "the film changed"
  # is fully covered by the versionCode bump -- no separate film fingerprint needed.
  $json = "{`n  `"versionCode`": $versionCode,`n  `"versionName`": `"$versionName`"`n}`n"
  Set-Content -Path (Join-Path $shellDir 'version.json') -Value $json -Encoding ASCII
  Write-Host "Published version.json -> $shellDir (versionCode $versionCode, $versionName)"
}

# ---------------------------------------------------------------- install over USB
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
