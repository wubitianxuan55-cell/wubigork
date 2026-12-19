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

# ---------------------------------------------------------------- boot film (the shell's own opening)
# The shell plays the boot animation from its own package instead of streaming it.
# On a phone the web animation re-downloads its 12.5MB film on every cold start
# (media range requests skip the HTTP cache) -- about 50s over the tunnel -- so the
# web side never plays it on mobile (gaea-desktop head gate) and the shell bundles
# the host's current film as a rawfile. The host stays the single source of truth:
#   home\dsh-startup.json -> template id -> home\startup-templates\<id>\template.json
# Only a pure single-video template can be bundled (every layer a panel or a video,
# exactly one video layer, no second act). Anything else (code-drawn acts, two acts,
# animation switched off on the host) bundles nothing and the shell plays no opening.
# Both rawfiles are generated and git-ignored: rerun this script after changing the
# film on the host, with -Publish so the shell notices it.
$rawDir = Join-Path $project 'entry\src\main\resources\rawfile'
$filmFile = Join-Path $rawDir 'boot-film.mp4'
$filmInfo = Join-Path $rawDir 'boot-film.json'
$startupCfg = Join-Path $root 'home\dsh-startup.json'
$filmRev = ''
foreach ($generated in @($filmFile, $filmInfo)) { if (Test-Path $generated) { Remove-Item $generated -Force } }
if (-not (Test-Path $startupCfg)) {
  Write-Host "Boot film: no $startupCfg on this machine -> the shell plays no opening animation"
} else {
  try {
    $cfg = [IO.File]::ReadAllText($startupCfg, [Text.Encoding]::UTF8) | ConvertFrom-Json
    $tplDir = Join-Path $root ('home\startup-templates\' + $cfg.template)
    $tplFile = Join-Path $tplDir 'template.json'
    $videoLayers = @()
    $otherLayers = @()
    $durationMs = 0
    if (Test-Path $tplFile) {
      $tpl = [IO.File]::ReadAllText($tplFile, [Text.Encoding]::UTF8) | ConvertFrom-Json
      $videoLayers = @($tpl.layers | Where-Object { $_.type -eq 'video' })
      $otherLayers = @($tpl.layers | Where-Object { $_.type -ne 'video' -and $_.type -ne 'panel' })
      $durationMs = [int]$tpl.duration
    }
    if ($cfg.enabled -eq $false) {
      Write-Host 'Boot film: the host has the boot animation switched off -> the shell plays no opening animation'
    } elseif ($videoLayers.Count -ne 1 -or $otherLayers.Count -gt 0 -or $cfg.act2 -or $durationMs -le 0) {
      Write-Host "Boot film: template '$($cfg.template)' is not a pure single-video template -> the shell plays no opening animation"
    } else {
      $src = Join-Path $tplDir ('assets\' + $videoLayers[0].src)
      if (-not (Test-Path $src)) { throw "template layer src not found: $src" }
      New-Item -ItemType Directory -Force -Path $rawDir | Out-Null
      Copy-Item $src $filmFile
      $filmRev = (Get-FileHash $filmFile -Algorithm SHA256).Hash.ToLower().Substring(0, 16)
      $info = "{`n  `"rev`": `"$filmRev`",`n  `"template`": `"$($cfg.template)`",`n  `"durationMs`": $durationMs`n}`n"
      [IO.File]::WriteAllText($filmInfo, $info, (New-Object Text.UTF8Encoding $false))
      Write-Host ("Boot film: {0} ({1:N2} MB, {2} ms, rev {3}) -> bundled" -f $videoLayers[0].src, ((Get-Item $filmFile).Length / 1MB), $durationMs, $filmRev)
    }
  } catch {
    Write-Host "Boot film: could not resolve the host's film ($($_.Exception.Message)) -> the shell plays no opening animation"
  }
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
  # splashRev = fingerprint of the film bundled in this build ('' = no film); the shell
  # compares it with its own bundled rev to notice that the host changed the film.
  $json = "{`n  `"versionCode`": $versionCode,`n  `"versionName`": `"$versionName`",`n  `"splashRev`": `"$filmRev`"`n}`n"
  Set-Content -Path (Join-Path $shellDir 'version.json') -Value $json -Encoding ASCII
  Write-Host "Published version.json -> $shellDir (versionCode $versionCode, $versionName, splashRev '$filmRev')"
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
