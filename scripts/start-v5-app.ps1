# Gaea V5 desktop launcher (this-machine install; desktop shortcut entry).
# ASCII only (ps1 BOM rule).
# Flow: ensure the web host is running on 3094 (start detached via the repo-root
# start-v5-web.ps1 --no-open, log home/logs/v5-app-launch-<timestamp>.log), resolve
# the app URL with token (home/run/web-url.txt handoff; fallback = newest token
# line in home/logs/v5-*.log), then open it in a window:
#   runtime\desktop-shell\Gaea.exe when that shell is built (2026-12-27, thin Electron
#   window over this same host), else the default browser as before.
# Re-running while the host is up reuses it (no second server) -- but only when
# the handoff token still works; a stale handoff is replaced by a fresh launch
# (2026-12-15 live hit: the reuse path rewrote a stale token as if current).

# -NoOpen : hand the URL to a caller instead of opening a window (the desktop shell's
#           own bootstrap prints one line GAEA_URL=<url> and nothing else is opened).
# -Browser: force the default browser even when the desktop shell is built.
param(
  [switch]$NoOpen,
  [switch]$Browser
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$port = if ($env:DSH_WEB_PORT) { $env:DSH_WEB_PORT } else { "3094" }
$base = "http://127.0.0.1:$port"
$urlFile = Join-Path $root "home\run\web-url.txt"
# Per-boot log name. A past host's panel daemons inherit its stdout/stderr
# handles (opened deny-write) and can outlive the host as parent-dead orphans;
# one such orphan (gaea-wenxue-sidecar, born 12-16 10:05) held
# v5-app-launch.log for a day, so every later spawn's `cmd > log` died with
# exit 1 BEFORE running anything -- the 12-16 "wrapper dies instantly" failures
# (root-caused 2026-12-17). A fresh name per boot cannot collide with any
# inherited handle. Token recovery below globs v5-*.log by LastWriteTime, so
# the older fixed names still resolve.
$logFile = Join-Path $root ("home\logs\v5-app-launch-{0}.log" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
$logsDir = Join-Path $root "home\logs"
# Every spawn below goes through Start-Detached (2026-12-28): launched from an
# agent host's shell (a kill-on-close Windows Job with no breakaway), the host,
# sidecars and watchdogs started by plain Start-Process died silently the moment
# that app quit. Start-Detached creates them outside such a job via WMI and
# falls back to Start-Process everywhere else. No bare Start-Process in here
# (scripts/host-smoke/detached-spawn.test.mjs keeps it that way).
. (Join-Path $root 'scripts\detached-spawn.ps1')
. (Join-Path $root 'scripts\host-maintenance.ps1')

# Maintenance hold (2026-12-28): while home\run\host-maintenance.lock exists, refuse to ensure
# or start anything and exit 3 before the first probe. The desktop shell's host watch hands
# off to this script after about 45 s of a missing host; without the hold, any deliberate
# downtime longer than that (a DSH base upgrade, a storage repair) is cut short by a launcher
# booting a half-switched tree. Create / clear: scripts\host-maintenance.ps1 -HoldSet / -HoldClear.
$hold = Get-HostMaintenanceHold
if ($hold) {
  Write-Output ('host start held: ' + $hold.Path + $(if ($hold.Reason) { ' (' + $hold.Reason + ')' } else { '' }) + ' -- clear with: powershell -File scripts\host-maintenance.ps1 -HoldClear')
  exit 3
}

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
# the process dies -- 2026-12-13 cold-start test). The host is "alive" only when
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

# Command-line shape of a dsh web server bound to port $p (forward slashes in
# the real command line are normalised away). Shared by the listener identity
# check and the boot-in-progress scan below.
function Test-DshWebCommandLine([string]$rawCommandLine, [int]$p) {
  if (-not $rawCommandLine) { return $false }
  $cmd = $rawCommandLine -replace '/', '\'
  if ($cmd -notmatch '(?i)@deepseek-ai\\dsh\\lib\\bin\.js["'']?\s+web(?:\s|$)') { return $false }
  if ($cmd -match '(?i)--port(?:=|\s+)(\d+)') { return ([int]$Matches[1] -eq $p) }
  return $true
}

function Test-DshWebProcess([int]$ownerProcessId, [int]$p) {
  $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$ownerProcessId" -ErrorAction SilentlyContinue
  if (-not $proc -or -not $proc.CommandLine) { return $false }
  if ([IO.Path]::GetFileName([string]$proc.ExecutablePath) -ine 'node.exe') { return $false }
  return (Test-DshWebCommandLine ([string]$proc.CommandLine) $p)
}

# Cold boot on this machine measured 72-90s (see Wait-GaeaReady). A dsh web
# listener younger than this grace is somebody else's launch in progress, not
# a stuck or stale server -- wait for it, never kill it. The desktop shell now
# hands over to the launcher whenever the host goes silent for a while
# (2026-12-28), so a second launcher can arrive while a restart is still
# booting; without this grace the two launchers killed each other's server,
# the same shape as the 2026-12-15 "innocent boot murdered" failure.
$bootGraceSeconds = 150
function Test-DshWebBooting([int]$p) {
  $owners = @(Get-ListeningPids $p)
  if ($owners.Count -eq 0) { return $false }
  foreach ($ownerProcessId in $owners) {
    if (-not (Test-DshWebProcess $ownerProcessId $p)) { return $false }
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$ownerProcessId" -ErrorAction SilentlyContinue
    if (-not $proc -or -not $proc.CreationDate) { return $false }
    if (((Get-Date) - $proc.CreationDate).TotalSeconds -gt $bootGraceSeconds) { return $false }
  }
  return $true
}

# "Not listening yet" is not "nobody is booting": a dsh web process spends
# 40-60 s activating plugins before it binds its port. The desktop shell's host
# watch hands over to this launcher about 45 s after the host goes silent --
# the middle of every deliberate cold restart made with the shell open -- and
# the launcher that arrived then saw a closed port and started a second server,
# which died on EADDRINUSE and dumped a 2.5k-line startup diagnostic
# (2027-01-01 live, desktop-shell.log 00:28:45Z; the same dump sits in every
# retained startup-*.log back to 12-22 -- the "double launch log" written off
# as a two-stage transient on 12-30 was this). Returns the pid of the youngest
# dsh web process for this port that is still inside the boot grace, else 0.
# Fails open to 0 (then the spawn below happens exactly as before).
function Find-DshWebBooting([int]$p) {
  try {
    $cut = (Get-Date).AddSeconds(-$bootGraceSeconds)
    $found = 0
    $newest = [datetime]::MinValue
    foreach ($proc in @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue)) {
      if ($proc.ProcessId -eq $PID) { continue }
      if ([string]$proc.Name -ine 'node.exe') { continue }
      if (-not (Test-DshWebCommandLine ([string]$proc.CommandLine) $p)) { continue }
      if (-not $proc.CreationDate -or $proc.CreationDate -le $cut) { continue }
      if ($proc.CreationDate -gt $newest) { $newest = $proc.CreationDate; $found = [int]$proc.ProcessId }
    }
    return $found
  } catch { return 0 }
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

# Newest token candidate: handoff file first, then the newest prior launch logs.
function Resolve-TokenCandidate {
  $candidate = Read-TokenUrl $urlFile
  if (-not $candidate) {
    $latest = Get-ChildItem $logsDir -Filter 'v5-*.log' -ErrorAction SilentlyContinue |
      Sort-Object LastWriteTime -Descending | Select-Object -First 6
    foreach ($f in $latest) { $candidate = Read-TokenUrl $f.FullName; if ($candidate) { break } }
  }
  return $candidate
}

# The reuse path must not hand back a stale token: the handoff file survives
# server replacements, so "the file says token X" proves nothing. Probe the
# authenticated root -- 200 = the token works; 401/anything else = stale.
function Test-TokenAlive([string]$tokenUrl) {
  if (-not $tokenUrl) { return $false }
  try {
    $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 -Uri $tokenUrl
    return ([int]$r.StatusCode -eq 200)
  } catch {
    return $false
  }
}

$started = $false
$maxAttempts = 4
$childPid = 0

# Mobile LAN entry (2026-12-19): compute the per-boot trusted-host list for the
# /api browser-trust fence and hand it to the service wrapper via
# DSH_WEB_TRUSTED_HOSTS (space-separated; start-v5-web.ps1 expands it into
# repeated --trusted-host flags). Only physical, connected adapters count --
# this machine also carries Hyper-V and VirtualNet virtual adapters, and the
# fence would otherwise admit addresses that vanish with a hypervisor reboot.
# Loopback and APIPA (169.254/16 self-assigned) are excluded. The natapp
# domain joins this same list in the mobile phase 3 via home\mobile\channel.json.
# No list (no physical adapter up) = unset = loopback-only launcher as before.
function Get-MobileTrustedHosts {
  $found = @()
  $adapters = Get-NetAdapter -Physical -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'Up' }
  foreach ($ad in $adapters) {
    $ips = Get-NetIPAddress -InterfaceIndex $ad.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue
    foreach ($ip in $ips) {
      $addr = [string]$ip.IPAddress
      if (-not $addr -or $addr -match '^(127\.|169\.254\.|0\.0\.0\.0)') { continue }
      if ($found -notcontains $addr) { $found += $addr }
    }
  }
  return ,$found
}

$mobileHosts = Get-MobileTrustedHosts
if ($mobileHosts.Count -gt 0) {
  $env:DSH_WEB_TRUSTED_HOSTS = ($mobileHosts -join ' ')
  Write-Output ("mobile trusted hosts: " + ($mobileHosts -join ', '))
}

# Mobile phase 3 (2026-12-19): natapp tunnel management. The config lives in
# home\mobile\channel.json -- the whole home\ tree is git-ignored, so the
# authtoken never enters the repo or the conversation. enabled=true adds the
# public domain to the trusted-host list and keeps ONE natapp client alive
# (hidden console, per-boot log, detached watchdog for liveness + memory --
# the OA-project lesson: natapp without a console environment balloons).
$channelFile = Join-Path $root "home\mobile\channel.json"
if (Test-Path $channelFile) {
  try {
    $channel = Get-Content $channelFile -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($channel.enabled -and $channel.domain) {
      $domain = [string]$channel.domain
      if ($mobileHosts -notcontains $domain) { $mobileHosts += $domain }
      $env:DSH_WEB_TRUSTED_HOSTS = ($mobileHosts -join ' ')
      Write-Output ("natapp channel: " + $domain + " (trusted host added)")
      $clientPath = if ($channel.client) { Join-Path $root $channel.client } else { Join-Path $root "home\mobile\natapp\natapp.exe" }
      $configPath = if ($channel.config) { Join-Path $root $channel.config } else { Join-Path $root "home\mobile\natapp\config.ini" }
      if ((Test-Path $clientPath) -and (Test-Path $configPath)) {
        $natappProc = Get-CimInstance Win32_Process -Filter "Name='natapp.exe'" -ErrorAction SilentlyContinue |
          Where-Object { $_.ExecutablePath -eq $clientPath } | Select-Object -First 1
        if (-not $natappProc) {
          $natLog = Join-Path $root ("home\logs\natapp-{0}.log" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
          Start-Detached -Exe 'cmd.exe' -Arguments ('/c {0} -config={1} > {2} 2> {2}.err' -f $clientPath, $configPath, $natLog) -WorkDir $root | Out-Null
          Write-Output ("natapp client started (log: " + $natLog + ")")
        } else {
          Write-Output "natapp client already running (reused)"
        }
        $maxMem = if ($channel.maxMemoryMB) { [string][int]$channel.maxMemoryMB } else { "600" }
        $wd = Join-Path $root "scripts\natapp-watchdog.ps1"
        Start-Detached -Exe 'powershell.exe' -Arguments ('-NoProfile -ExecutionPolicy Bypass -File "{0}" -MaxMemoryMB {1}' -f $wd, $maxMem) -WorkDir $root | Out-Null
      } else {
        Write-Output "natapp channel enabled but client/config missing under home\mobile\natapp\ - tunnel NOT started"
      }
    }
  } catch {
    Write-Output ("natapp channel config unreadable: " + $_.Exception.Message)
  }
}

# Mobile direct entry (2026-12-21): the route wuDesk opened -- public IPv6 + a
# dynamic domain -- carries Gaea over HTTPS without the tunnel. The "direct"
# object of home\mobile\channel.json names the public domain, the public port
# and the Caddy binary + Caddyfile under home\mobile\caddy (scripts\
# setup-mobile-direct.ps1 generates the Caddyfile and opens the firewall). The
# domain joins the trusted-host list (Caddy passes the Host header through)
# and ONE caddy process is kept alive. Its certificates live beside the
# binary: the XDG dirs are set only around the spawn and restored right after,
# so the service child started below never sees them. Missing or disabled =
# nothing happens; the tunnel above stays as the shell's fallback.
if (Test-Path $channelFile) {
  try {
    $channel = Get-Content $channelFile -Raw -Encoding UTF8 | ConvertFrom-Json
    $direct = $channel.direct
    if ($direct -and $direct.enabled -and $direct.domain) {
      $directDomain = [string]$direct.domain
      $directPort = if ($direct.publicPort) { [int]$direct.publicPort } else { 443 }
      $directAuthority = if ($directPort -eq 443) { $directDomain } else { $directDomain + ':' + $directPort }
      if ($mobileHosts -notcontains $directAuthority) { $mobileHosts += $directAuthority }
      $env:DSH_WEB_TRUSTED_HOSTS = ($mobileHosts -join ' ')
      Write-Output ("direct channel: https://" + $directAuthority + " (trusted host added)")
      $directBin = if ($direct.bin) { Join-Path $root $direct.bin } else { Join-Path $root 'home\mobile\caddy\caddy.exe' }
      $directConfig = if ($direct.config) { Join-Path $root $direct.config } else { Join-Path $root 'home\mobile\caddy\Caddyfile' }
      if ((Test-Path $directBin) -and (Test-Path $directConfig)) {
        $caddyProc = Get-CimInstance Win32_Process -Filter "Name='caddy.exe'" -ErrorAction SilentlyContinue |
          Where-Object { $_.ExecutablePath -eq $directBin } | Select-Object -First 1
        if (-not $caddyProc) {
          # Same detached spawn as the natapp client (cmd carries the redirection:
          # no caller handle is inherited). Caddy needs no console.
          $caddyLog = Join-Path $root ("home\logs\caddy-{0}.log" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
          $xdgData = $env:XDG_DATA_HOME
          $xdgConfig = $env:XDG_CONFIG_HOME
          $env:XDG_DATA_HOME = Join-Path $root 'home\mobile\caddy\data'
          $env:XDG_CONFIG_HOME = Join-Path $root 'home\mobile\caddy\config'
          try {
            Start-Detached -Exe 'cmd.exe' -Arguments ('/c {0} run --config={1} > {2} 2> {2}.err' -f $directBin, $directConfig, $caddyLog) -WorkDir $root | Out-Null
          } finally {
            $env:XDG_DATA_HOME = $xdgData
            $env:XDG_CONFIG_HOME = $xdgConfig
          }
          Write-Output ("caddy started (log: " + $caddyLog + ")")
        } else {
          Write-Output "caddy already running (reused)"
        }
      } else {
        Write-Output "direct channel enabled but caddy binary / Caddyfile missing under home\mobile\caddy - direct entry NOT started"
      }
    }
  } catch {
    Write-Output ("direct channel config unreadable: " + $_.Exception.Message)
  }
}

# Ready poll with a 120s budget: this machine's cold boot measured 72-90s when
# sidecar engines and plugin activation pile up -- the old 90s poll was a
# knife-edge and the retry then killed our own booting server (2026-12-15:
# two innocent boots were murdered before the third squeaked through).
function Wait-GaeaReady([string]$p, [int]$wrapperPid) {
  for ($i = 0; $i -lt 80; $i++) {
    Start-Sleep -Milliseconds 1500
    if (Test-GaeaV5Host $p) { return $true }
    if ($wrapperPid -gt 0 -and -not (Get-Process -Id $wrapperPid -ErrorAction SilentlyContinue)) { return $false }
  }
  return $false
}

for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
  if (Test-GaeaV5Host $port) {
    # Verified Gaea V5 host. Reuse it only when a candidate token actually
    # works; otherwise replace it (Stop-NonGaeaDsh re-verifies the dsh-web
    # shape before stopping) and relaunch for a fresh one -- an unprovable
    # token must not fall through to the URL resolution below, which would
    # rewrite the stale handoff as if current (2026-12-15 live hit).
    $candidate = Resolve-TokenCandidate
    if (Test-TokenAlive $candidate) { break }
    Stop-NonGaeaDsh ([int]$port)
    $childPid = 0
  }
  elseif (Test-PortOpen $port) {
    # Port taken. If it is our own still-booting wrapper, do NOT kill it --
    # just keep waiting (the retry below re-decides by ownership). Another
    # launcher's dsh web process still inside its cold-boot grace gets the
    # same patience (Wait-GaeaReady below polls until it is ready). Past that
    # grace it is treated as stuck: replace a verified dsh web process;
    # unknown owners fail closed inside.
    $oursAlive = ($childPid -gt 0) -and (Get-Process -Id $childPid -ErrorAction SilentlyContinue)
    if (-not $oursAlive -and (Test-DshWebBooting $port)) {
      Write-Output "port $port is held by a dsh web process still inside its cold-boot grace; waiting for it instead of replacing it"
    } elseif (-not $oursAlive) {
      if (-not (Test-HostAlive $port)) { Start-Sleep -Seconds 1 }
      Stop-NonGaeaDsh ([int]$port)
      $childPid = 0
    }
  }
  if (-not (Test-PortOpen $port)) {
    # A boot already in flight (ours from an earlier attempt, or another
    # launcher's) is waited for, never duplicated -- see Find-DshWebBooting.
    $bootingPid = Find-DshWebBooting ([int]$port)
    if ($bootingPid -gt 0) {
      Write-Output "port $port is not listening yet, but dsh web pid $bootingPid is still inside its cold-boot grace; waiting for it instead of starting another"
      # Wait-GaeaReady gives up early once that process is gone: a failed boot
      # falls through to the next attempt, which then starts a fresh one.
      if (Wait-GaeaReady $port $bootingPid) { break }
      continue
    }
    if (-not (Test-Path $logsDir)) { New-Item -ItemType Directory -Path $logsDir -Force | Out-Null }
    # Detached spawn without caller-handle inheritance: cmd carries the output
    # redirection itself and Start-Process without -Redirect* goes through
    # ShellExecute, which leaks no pipe handles. The previous
    # -RedirectStandardOutput spawn made the service child inherit the
    # caller's stdout pipe, so any `launcher | tail` hung until the server
    # stopped (2026-12-15 live hit).
    $wrapper = '/c powershell -NoProfile -ExecutionPolicy Bypass -File "{0}" --no-open > "{1}" 2> "{1}.err"' -f (Join-Path $root 'start-v5-web.ps1'), $logFile
    $childPid = (Start-Detached -Exe 'cmd.exe' -Arguments $wrapper -WorkDir $root).Id
    $started = $true
  }
  if (Wait-GaeaReady $port $childPid) { break }
  # Not ready within the budget; loop and re-decide kill vs wait by ownership.
}

if (-not (Test-GaeaV5Host $port)) { throw "Gaea V5 did not come up on $port within its budget (log: $logFile)" }

# Resolve the app URL: a server we just started wins (poll its fresh token --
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

# Retention for the per-boot logs: keep the newest 8 files (log+err pairs count
# as separate files; the legacy fixed-name pair is not matched by this glob).
Get-ChildItem $logsDir -Filter 'v5-app-launch-*.log*' -ErrorAction SilentlyContinue |
  Sort-Object LastWriteTime -Descending | Select-Object -Skip 8 |
  ForEach-Object { Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue }

# Channel log retention (2026-12-26): natapp-*/caddy-* get a fresh pair per
# (re)start and nothing else cleaned them (31 files had piled up). The watchdog
# prunes them too, but it only runs while the natapp channel is enabled -- caddy
# keeps logging under the direct channel without it. Keep 14 days.
$cutoff = (Get-Date).AddDays(-14)
foreach ($pattern in @('natapp-*.log', 'natapp-*.log.err', 'caddy-*.log', 'caddy-*.log.err')) {
  Get-ChildItem $logsDir -Filter $pattern -ErrorAction SilentlyContinue |
    Where-Object { $_.LastWriteTime -lt $cutoff -and $_.Name -notlike 'natapp-watch-*' } |
    ForEach-Object { Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue }
}

# Hand-off only: the caller (the desktop shell) opens its own window.
if ($NoOpen) {
  Write-Output ('GAEA_URL=' + $url)
  return
}

# Window target (2026-12-27): the desktop shell when it is built -- a thin Electron
# window over this same host; the service never depends on it and quitting the shell
# leaves the host running. The token URL carries auth either way, the gaea-desktop
# plugin brands the page. Not built, or -Browser: the default browser, as before.
# Both go through Start-Detached too (-Visible): a shell or browser started from an
# agent host's shell would otherwise die with that app, like the host did.
$shellExe = Join-Path $root 'runtime\desktop-shell\Gaea.exe'
if (-not $Browser -and (Test-Path $shellExe)) {
  Start-Detached -Exe $shellExe -Arguments ('"' + $url + '"') -WorkDir $root -Visible | Out-Null
  return
}
# Default browser = ShellExecute of the URL. WMI can only create an image, so the
# URL goes through cmd's START, quoted so nothing in it is read as a command.
Start-Detached -Exe 'cmd.exe' -Arguments ('/c start "" "' + $url + '"') -WorkDir $root | Out-Null
