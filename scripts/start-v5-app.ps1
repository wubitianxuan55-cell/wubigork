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

# A DSH web server on 3094 is not necessarily Gaea V5: launching bare
# "dsh web" with the official home has the same host and can answer HTTP.
# gaea-desktop owns this anonymous route, so only the Gaea V5 profile serves it.
function Test-GaeaV5Host([string]$p) {
  if (-not (Test-PortOpen $p)) { return $false }
  try {
    $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 -Uri "http://127.0.0.1:$p/gaea-desktop/icon-256.png"
    return ([int]$r.StatusCode -eq 200 -and $r.RawContentLength -gt 100)
  } catch {
    return $false
  }
}

function Get-ListeningPids([int]$p) {
  return @(Get-NetTCPConnection -State Listen -LocalPort $p -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique)
}

function Test-DshWebProcess([int]$ownerProcessId, [int]$p) {
  $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$ownerProcessId" -ErrorAction SilentlyContinue
  if (-not $proc -or -not $proc.CommandLine) { return $false }
  if ([IO.Path]::GetFileName([string]$proc.ExecutablePath) -ine 'node.exe') { return $false }
  $cmd = ([string]$proc.CommandLine) -replace '/', '\'
  if ($cmd -notmatch '(?i)@deepseek-ai\\dsh\\lib\\bin\.js["'']?\s+web(?:\s|$)') { return $false }
  if ($cmd -match '(?i)--port(?:=|\s+)(\d+)') { return ([int]$Matches[1] -eq $p) }
  return $true
}

function Stop-NonGaeaDsh([int]$p) {
  $owners = @(Get-ListeningPids $p)
  if ($owners.Count -eq 0) {
    throw "port $p is answering, but its listening process could not be identified"
  }
  foreach ($ownerProcessId in $owners) {
    if (-not (Test-DshWebProcess $ownerProcessId $p)) {
      $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$ownerProcessId" -ErrorAction SilentlyContinue
      $name = if ($proc) { [string]$proc.Name } else { 'unknown' }
      throw "port $p is serving non-Gaea content and belongs to $name (PID $ownerProcessId); refusing to stop an unknown process"
    }
  }
  foreach ($ownerProcessId in $owners) {
    Stop-Process -Id $ownerProcessId -Force -ErrorAction SilentlyContinue
  }
  for ($i = 0; $i -lt 40; $i++) {
    if (@(Get-ListeningPids $p).Count -eq 0) { return }
    Start-Sleep -Milliseconds 250
  }
  throw "the non-Gaea dsh web process did not release port $p"
}

function Read-TokenUrl([string]$file) {
  if (-not (Test-Path $file)) { return $null }
  $hit = Select-String -Path $file -Pattern 'token=' -SimpleMatch | Select-Object -Last 1
  if ($hit -and $hit.Line -match 'http://[^\s]*token=[A-Za-z0-9_\-]+') { return $Matches[0] }
  return $null
}

$started = $false
$maxAttempts = 4
for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
  if (Test-GaeaV5Host $port) { break }
  if (Test-PortOpen $port) {
    # Give a half-started HTTP listener a moment to answer; then replace only
    # a verified bare dsh web process. Unknown port owners fail closed above.
    if (-not (Test-HostAlive $port)) { Start-Sleep -Seconds 1 }
    Stop-NonGaeaDsh ([int]$port)
  }
  if (-not (Test-Path $logsDir)) { New-Item -ItemType Directory -Path $logsDir -Force | Out-Null }
  $v5Process = Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -WorkingDirectory $root `
    -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',(Join-Path $root 'start-v5-web.ps1'),'--no-open') `
    -RedirectStandardOutput $logFile -RedirectStandardError "$logFile.err" -PassThru
  $started = $true
  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Milliseconds 1500
    if (Test-GaeaV5Host $port) { $ready = $true; break }
    if ($v5Process.HasExited) { break }
  }
  if ($ready) { break }
  # A bare "dsh web" from another shell can race the restart and win 3094.
  # Remove only that verified dsh process, then retry the V5 launch.
  if ($attempt -lt $maxAttempts -and (Test-PortOpen $port) -and -not (Test-GaeaV5Host $port)) {
    Stop-NonGaeaDsh ([int]$port)
    $started = $false
    continue
  }
  throw "Gaea V5 did not come up on $port within 90s (log: $logFile)"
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

# Open in the default browser (user decision 2026-12-13: no desktop shell; the
# token URL carries auth, gaea-desktop plugin brands the page; title suffix & feedback tab live there too since 2026-12-13).
Start-Process -FilePath $url | Out-Null
