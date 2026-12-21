# Build the Gaea Android shell APK from the command line, without Gradle or AndroidX:
# aapt2 + javac + d8 + apksigner from the Android SDK and the JDK. The shell is a probe
# (2026-12-21): a thin WebView around the host, for Huawei phones on HarmonyOS 5+, where
# Android packages are installed through the "Zhuoyitong" compatibility layer.
#   powershell -File scripts\build-android-shell.ps1
# Sources: tools\gaea-android-shell (manifest, one activity, two small classes). The icon
# and the reading fonts come from the HarmonyOS shell (tools\gaea-mobile-shell), so the
# two shells cannot drift apart on those.
# Signing material: home\mobile\signing\android\ (git-ignored; created on first run with a
# random password that is never printed). Keep that key: an update installs over the old
# build only when both are signed with the same one.
# Output: home\mobile\shell\android\gaea-shell-<versionName>.apk, with version.json next to it
# ({versionCode, versionName, apk, sha256, size}). Gaea's host half serves that folder on every base
# (/gaea-mobile/shell-android.json and /gaea-mobile/android/<name>.apk, plugins\gaea-desktop), and the
# shell checks it when it starts: a newer versionCode shows an update card that downloads the package
# and opens the system installer — the remote update of the Android shell, no cable, no store.
#   -Debug   mark the package debuggable (WebView DevTools over adb for emulator tests); handed-out packages are built without it.
#            A debug build is written to home\run\android-shell-build\ only: it is never copied into the served folder, so
#            version.json keeps pointing at the last non-debug build.
# ASCII only (ps1 BOM rule).
param(
  [string]$Sdk = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { 'C:\AI\android-sdk' }),
  [string]$Jdk = $(if ($env:JAVA_HOME) { $env:JAVA_HOME } else { 'C:\AI\jdk-17\jdk-17.0.21.1+2' }),
  [switch]$Debug
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$proj = Join-Path $root 'tools\gaea-android-shell'
$harmony = Join-Path $root 'tools\gaea-mobile-shell'
$platform = 'android-35'
$buildTools = '35.0.0'
$bt = Join-Path $Sdk "build-tools\$buildTools"
$androidJar = Join-Path $Sdk "platforms\$platform\android.jar"
foreach ($p in @($androidJar, (Join-Path $bt 'aapt2.exe'), (Join-Path $bt 'apksigner.bat'), (Join-Path $bt 'zipalign.exe'), (Join-Path $bt 'd8.bat'), (Join-Path $Jdk 'bin\javac.exe'))) {
  if (-not (Test-Path $p)) { throw "Missing build component: $p (platforms;$platform and build-tools;$buildTools come with the Android SDK's sdkmanager; -Sdk / -Jdk override the locations)" }
}
$signing = Join-Path $root 'home\mobile\signing\android'
$deliver = Join-Path $root 'home\mobile\shell\android'
$env:JAVA_HOME = $Jdk
$env:Path = (Join-Path $Jdk 'bin') + ';' + $env:Path

# Intermediates stay out of the served folder (the public entry serves *.apk from $deliver).
$out = Join-Path $root 'home\run\android-shell-build'
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
$stage = Join-Path $out 'stage'
$res = Join-Path $stage 'res'
$assets = Join-Path $stage 'assets'
# Fonts sit directly under assets/: aapt2 on Windows names files in nested asset folders
# with backslashes ("assets\fonts\x.woff2"), which Android's AssetManager cannot open.
New-Item -ItemType Directory -Force -Path (Join-Path $res 'values'), (Join-Path $res 'mipmap-xxxhdpi'), $assets | Out-Null
Copy-Item (Join-Path $proj 'res\values\strings.xml') (Join-Path $res 'values\strings.xml') -Force
Copy-Item (Join-Path $harmony 'AppScope\resources\base\media\app_icon.png') (Join-Path $res 'mipmap-xxxhdpi\ic_launcher.png') -Force
foreach ($font in @('kai', 'song')) {
  Copy-Item (Join-Path $harmony "fonts\$font.woff2") (Join-Path $assets "$font.woff2") -Force
}

# ---------------------------------------------------------------- signing key (once)
New-Item -ItemType Directory -Force -Path $signing | Out-Null
$keystore = Join-Path $signing 'key.jks'
$propsFile = Join-Path $signing 'key.properties'
if (-not (Test-Path $propsFile)) {
  if (Test-Path $keystore) { throw "Keystore exists without key.properties: $keystore (restore the properties file, a new key cannot update the installed app)" }
  $bytes = New-Object byte[] 16
  ([System.Security.Cryptography.RandomNumberGenerator]::Create()).GetBytes($bytes)
  $password = ($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
  $ErrorActionPreference = 'Continue'
  & (Join-Path $Jdk 'bin\keytool.exe') -genkeypair -keystore $keystore -storetype PKCS12 -alias gaea -keyalg RSA -keysize 2048 -sigalg SHA256withRSA -validity 10950 -dname 'CN=Gaea Shell, OU=gaea, O=gaea, C=CN' -storepass $password -keypass $password 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'keytool -genkeypair failed' }
  $ErrorActionPreference = 'Stop'
  Set-Content -Path $propsFile -Encoding ASCII -Value @('keyAlias=gaea', "storePassword=$password", "keyPassword=$password")
  Write-Host "Signing key created: $keystore (keep it; updates must be signed with the same key)"
}
$kv = @{}
Get-Content $propsFile | ForEach-Object { if ($_ -match '^([^=#\s]+)\s*=\s*(.*)$') { $kv[$matches[1]] = $matches[2] } }
if (-not $kv['storePassword'] -or -not $kv['keyAlias']) { throw "key.properties incomplete: $propsFile" }

# ---------------------------------------------------------------- build (native tools log to stderr: keep going and check exit codes)
$ErrorActionPreference = 'Continue'
function Step([string]$title, [string]$exe, [string[]]$arguments) {
  $text = & $exe @arguments 2>&1 | ForEach-Object { "$_" }
  $code = $LASTEXITCODE
  if ($code -ne 0) {
    $text | Select-Object -Last 12 | ForEach-Object { Write-Host "   $_" }
    throw "$title failed (exit $code)"
  }
  $warn = @($text | Where-Object { $_ -match 'warning|Warning|WARN' })
  if ($warn.Count -gt 0) { $warn | Select-Object -First 4 | ForEach-Object { Write-Host "   $_" } }
}

$compiled = Join-Path $out 'compiled.zip'
Step 'aapt2 compile' (Join-Path $bt 'aapt2.exe') @('compile', '--dir', $res, '-o', $compiled)
$gen = Join-Path $out 'gen'
$baseApk = Join-Path $out 'base.apk'
# --debug-mode sets android:debuggable; the shell opens WebView DevTools only for such a package.
$linkArgs = @('link', '-o', $baseApk, '-I', $androidJar, '--manifest', (Join-Path $proj 'AndroidManifest.xml'), '--java', $gen, '-A', $assets, $compiled)
if ($Debug) { $linkArgs += '--debug-mode' }
Step 'aapt2 link' (Join-Path $bt 'aapt2.exe') $linkArgs

$sources = @((Get-ChildItem (Join-Path $proj 'src') -Recurse -Filter *.java) + (Get-ChildItem $gen -Recurse -Filter *.java) | ForEach-Object { $_.FullName })
$classes = Join-Path $out 'classes'
New-Item -ItemType Directory -Force -Path $classes | Out-Null
$javacArgs = @('--release', '8', '-encoding', 'UTF-8', '-classpath', $androidJar, '-d', $classes) + $sources
Step 'javac' (Join-Path $Jdk 'bin\javac.exe') $javacArgs

$classFiles = @(Get-ChildItem $classes -Recurse -Filter *.class | ForEach-Object { $_.FullName })
$dex = Join-Path $out 'dex'
New-Item -ItemType Directory -Force -Path $dex | Out-Null
$d8Args = @('--release', '--min-api', '26', '--lib', $androidJar, '--output', $dex) + $classFiles
Step 'd8' (Join-Path $bt 'd8.bat') $d8Args

# The dex goes into the apk with the JDK's own zip tool; zipalign below fixes the alignment afterwards.
$ErrorActionPreference = 'Stop'
Step 'jar (classes.dex into the apk)' (Join-Path $Jdk 'bin\jar.exe') @('uf', $baseApk, '-C', $dex, 'classes.dex')
$entries = & (Join-Path $Jdk 'bin\jar.exe') tf $baseApk 2>&1 | ForEach-Object { "$_" }
if ($LASTEXITCODE -ne 0 -or -not ($entries -contains 'classes.dex')) { throw 'classes.dex is missing from the apk' }
$badEntries = @($entries | Where-Object { $_.Contains('\') })
if ($badEntries.Count -gt 0) { throw ("apk entry names with backslashes (AssetManager cannot open them): " + ($badEntries -join ', ')) }
foreach ($font in @('kai.woff2', 'song.woff2')) { if (-not ($entries -contains "assets/$font")) { throw "asset missing from the apk: $font" } }
$ErrorActionPreference = 'Continue'

$aligned = Join-Path $out 'aligned.apk'
$signed = Join-Path $out 'signed.apk'
Step 'zipalign' (Join-Path $bt 'zipalign.exe') @('-f', '4', $baseApk, $aligned)
Step 'apksigner sign' (Join-Path $bt 'apksigner.bat') @('sign', '--ks', $keystore, '--ks-key-alias', $kv['keyAlias'], '--ks-pass', ('pass:' + $kv['storePassword']), '--key-pass', ('pass:' + $kv['keyPassword']), '--out', $signed, $aligned)

$verify = & (Join-Path $bt 'apksigner.bat') verify --print-certs $signed 2>&1 | ForEach-Object { "$_" }
if ($LASTEXITCODE -ne 0) { $verify | Select-Object -Last 6 | ForEach-Object { Write-Host "   $_" }; throw 'apksigner verify failed' }
$verify | Where-Object { $_ -match 'Signer #1 certificate SHA-256|Signer #1 certificate DN' } | ForEach-Object { Write-Host "   $($_.Trim())" }
# What the package says about itself (package, version, launchable activity, permissions).
$badging = & (Join-Path $bt 'aapt2.exe') dump badging $signed 2>&1 | ForEach-Object { "$_" }
if ($LASTEXITCODE -ne 0) { throw 'aapt2 dump badging failed (is classes.dex in the apk?)' }
$badging | Where-Object { $_ -match "^package:|^launchable-activity:|^targetSdkVersion:|^uses-permission: name='android\.permission\.(CAMERA|RECORD_AUDIO|INTERNET)'" } | ForEach-Object { Write-Host "   $($_.Trim())" }

$manifest = Get-Content (Join-Path $proj 'AndroidManifest.xml') -Raw
$versionName = [regex]::Match($manifest, 'android:versionName="([^"]+)"').Groups[1].Value
$versionCode = [regex]::Match($manifest, 'android:versionCode="(\d+)"').Groups[1].Value
if (-not $versionName -or -not $versionCode) { throw 'AndroidManifest.xml must carry android:versionName and android:versionCode' }
if ($Debug) {
  # A debuggable package stays out of the served folder: it must never be what an update installs.
  $apk = Join-Path $out ("gaea-shell-$versionName-debug.apk")
  Copy-Item $signed $apk -Force
  Write-Host ''
  Write-Host ("APK (debug, not published): {0} ({1:N2} MB)" -f $apk, ((Get-Item $apk).Length / 1MB))
  return
}
New-Item -ItemType Directory -Force -Path $deliver | Out-Null
$apk = Join-Path $deliver ("gaea-shell-$versionName.apk")
Copy-Item $signed $apk -Force
$hash = (Get-FileHash $apk -Algorithm SHA256).Hash.ToLower()
$size = (Get-Item $apk).Length
# What the shell's update check reads (served by the host half as /gaea-mobile/shell-android.json).
$versionJson = "{`n  `"versionCode`": $versionCode,`n  `"versionName`": `"$versionName`",`n  `"apk`": `"gaea-shell-$versionName.apk`",`n  `"sha256`": `"$hash`",`n  `"size`": $size,`n  `"builtAt`": `"$( (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ') )`"`n}`n"
Set-Content -Path (Join-Path $deliver 'version.json') -Value $versionJson -Encoding ASCII
# Keep the current package and the one before it (a way back); anything older goes.
Get-ChildItem $deliver -Filter 'gaea-shell-*.apk' -File | Sort-Object LastWriteTime -Descending | Select-Object -Skip 2 | Remove-Item -Force
Write-Host ''
Write-Host ("APK: {0} ({1:N2} MB)" -f $apk, ($size / 1MB))
Write-Host ("SHA256: " + $hash)
Write-Host "version.json -> $deliver (versionCode $versionCode)"
