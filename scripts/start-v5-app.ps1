# Gaea V5 desktop launcher (this-machine install; desktop shortcut entry).
# ASCII only (ps1 BOM rule).
# Flow: ensure the web host is running on 3094 (start detached via
# start-v5-web.ps1 --no-open, log home/logs/v5-app-launch.log), resolve the
# app URL with token (home/run/web-url.txt handoff; fallback = newest token
# line in home/logs/*.log), then open an Edge --app window (no address bar;
# fallback Chrome --app, then default browser).
# Re-running while the host is up reuses it (no second server).

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$port = if ($env:DSH_WEB_PORT) { $env:DSH_WEB_PORT } else { "3094" }
$base = "http://127.0.0.1:$port"
$urlFile = Join-Path $root "home\run\web-url.txt"
$logFile = Join-Path $root "home\logs\v5-app-launch.log"
$logsDir = Join-Path $root "home\logs"

function Test-PortOpen([string]$p) {
  try {
    $client = New-Object Net.Sockets.TcpClient
    $task = $client.ConnectAsync('127.0.0.1', [int]$p)
    if ($task.Wait(800) -and $client.Connected) { $client.Close(); return $true }
    $client.Close()
  } catch { }
  return $false
}

# TCP accept alone can lie (a dying listener still accepts for a moment, then
# the process dies — 2026-12-13 cold-start test). The host is "alive" only when
# it also answers HTTP (any status, including the 401 pair page).
function Test-HostAlive([string]$p) {
  if (-not (Test-PortOpen $p)) { return $false }
  try {
    Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri "http://127.0.0.1:$p/" | Out-Null
    return $true
  } catch {
    if ($_.Exception.Response) { return $true } # 401/redirect = server answered
    return $false
  }
}

function Read-TokenUrl([string]$file) {
  if (-not (Test-Path $file)) { return $null }
  $hit = Select-String -Path $file -Pattern 'token=' -SimpleMatch | Select-Object -Last 1
  if ($hit -and $hit.Line -match 'http://[^\s]*token=[A-Za-z0-9_\-]+') { return $Matches[0] }
  return $null
}

$started = $false
if (-not (Test-HostAlive $port)) {
  if (-not (Test-Path $logsDir)) { New-Item -ItemType Directory -Path $logsDir -Force | Out-Null }
  Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -WorkingDirectory $root `
    -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',(Join-Path $root 'start-v5-web.ps1'),'--no-open') `
    -RedirectStandardOutput $logFile -RedirectStandardError "$logFile.err" | Out-Null
  $started = $true
  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Milliseconds 1500
    if (Test-HostAlive $port) { $ready = $true; break }
  }
  if (-not $ready) { throw "web host did not come up on $port within 90s (log: $logFile)" }
}

# Resolve the app URL: a server we just started wins (poll its fresh token —
# the old handoff file is stale by definition), then file handoff, then newest
# prior log, then the bare base URL (pairing flow).
$url = $null
if ($started) {
  for ($i = 0; $i -lt 8 -and -not $url; $i++) {
    Start-Sleep -Milliseconds 1200
    $url = Read-TokenUrl $logFile
  }
}
if (-not $url -and (Test-Path $urlFile)) { $url = (Get-Content $urlFile -ErrorAction SilentlyContinue | Select-Object -Last 1) }
if (-not $url -or -not ($url -match '^http://')) {
  if (-not $url) {
    # Host already running but no handoff file: recover the newest token from any prior launch log.
    $latest = Get-ChildItem $logsDir -Filter 'v5-*.log' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 6
    foreach ($f in $latest) { $u = Read-TokenUrl $f.FullName; if ($u) { $url = $u; break } }
  }
  if (-not $url) { $url = $base }
}
$dir = Split-Path -Parent $urlFile
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
Set-Content -Path $urlFile -Value $url -Encoding ASCII

# Open the app window: our WebView2 shell first (Gaea icon + "Gaea" title baked in
# the exe; WebView2 data persists under runtime/shell-webview-data). Fallbacks:
# Edge --app with a dedicated profile, Chrome --app, then the default browser.
$shell = Join-Path $root 'runtime\bin\gaea-shell.exe'
if (Test-Path $shell) {
  Start-Process -FilePath $shell -ArgumentList @($url) | Out-Null
  exit 0
}

$edge = $null
$reg = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe' -ErrorAction SilentlyContinue
if ($reg -and $reg.'(default)' -and (Test-Path $reg.'(default)')) { $edge = $reg.'(default)' }
elseif (Test-Path 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe') { $edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe' }
elseif (Test-Path 'C:\Program Files\Microsoft\Edge\Application\msedge.exe') { $edge = 'C:\Program Files\Microsoft\Edge\Application\msedge.exe' }

$appArgs = @('--no-first-run','--no-default-browser-check',"--user-data-dir=$root\runtime\edge-profile","--app=$url")
if ($edge) {
  Start-Process -FilePath $edge -ArgumentList $appArgs | Out-Null
} elseif (Test-Path 'C:\Program Files\Google\Chrome\Application\chrome.exe') {
  Start-Process -FilePath 'C:\Program Files\Google\Chrome\Application\chrome.exe' -ArgumentList $appArgs | Out-Null
} else {
  Start-Process -FilePath $url | Out-Null
}
