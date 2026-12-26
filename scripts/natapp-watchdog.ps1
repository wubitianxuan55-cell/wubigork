# natapp channel watchdog (2026-12-19, mobile plan phase 3). Detached loop,
# spawned by scripts\start-v5-app.ps1 only when home\mobile\channel.json is
# enabled. Keeps ONE natapp client alive (restart on death, with backoff on
# consecutive not-running rounds so a broken config cannot loop at full speed),
# restarts it when its memory stays over the threshold (OA-project lesson:
# natapp without a console environment balloons until the tunnel dies), and
# probes the public domain every minute (HTTP 401 = tunnel + host fence both
# alive; the probe never carries credentials and bypasses the system proxy --
# the answer must come from the machine's own listener, same reason
# setup-mobile-direct.ps1 probes with Proxy = $null). Single watchdog: a new
# one kills the old via the PID handoff file, identified before the kill (pid
# files survive reboots and Windows reuses pids). Also prunes natapp-/caddy-
# logs older than 14 days (each (re)start of either writes a fresh pair and
# nothing else cleaned them). ASCII only (ps1 BOM rule).
param([int]$MaxMemoryMB = 600)
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$channelFile = Join-Path $root "home\mobile\channel.json"
if (-not (Test-Path $channelFile)) { exit 0 }
try { $channel = Get-Content $channelFile -Raw -Encoding UTF8 | ConvertFrom-Json } catch { exit 0 }
if (-not $channel.enabled -or -not $channel.domain) { exit 0 }
$clientPath = if ($channel.client) { Join-Path $root $channel.client } else { Join-Path $root "home\mobile\natapp\natapp.exe" }
$configPath = if ($channel.config) { Join-Path $root $channel.config } else { Join-Path $root "home\mobile\natapp\config.ini" }
$domain = [string]$channel.domain
$logDir = Join-Path $root "home\logs"
$log = Join-Path $logDir ("natapp-watch-{0}.log" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))

# Log retention: natapp and caddy write a new pair of files per (re)start and
# nothing else cleaned them (31 files had piled up by 2026-12-26). Keep 14
# days; the watchdog's own logs stay under their keep-newest-4 rule below and
# are excluded here so a long-running round's open log is never deleted.
function Remove-OldChannelLogs {
  $cutoff = (Get-Date).AddDays(-14)
  foreach ($pattern in @('natapp-*.log', 'natapp-*.log.err', 'caddy-*.log', 'caddy-*.log.err')) {
    Get-ChildItem $logDir -Filter $pattern -ErrorAction SilentlyContinue |
      Where-Object { $_.LastWriteTime -lt $cutoff -and $_.Name -notlike 'natapp-watch-*' } |
      ForEach-Object { Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue }
  }
}
Remove-OldChannelLogs

# PID handoff: exactly one watchdog at a time. The pid file survives reboots
# and Windows reuses pids on long-running machines, so the old value may
# belong to an unrelated process by now -- identify it before stopping (a
# PowerShell whose command line names this script), same discipline as
# start-v5-app.ps1's Test-DshWebProcess.
$pidFile = Join-Path $root "home\run\natapp-watchdog.pid"
function Test-WatchdogProcess([int]$processId) {
  $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$processId" -ErrorAction SilentlyContinue
  if (-not $proc) { return $false }
  $name = [IO.Path]::GetFileName([string]$proc.Name)
  if ($name -ine 'powershell.exe' -and $name -ine 'pwsh.exe') { return $false }
  return (([string]$proc.CommandLine) -match 'natapp-watchdog\.ps1')
}
if (Test-Path $pidFile) {
  $old = Get-Content $pidFile -ErrorAction SilentlyContinue
  $oldPid = 0
  if ($old -and -not [int]::TryParse(([string]$old).Trim(), [ref]$oldPid)) { $oldPid = 0 }
  if ($oldPid -gt 0 -and $oldPid -ne $PID -and (Test-WatchdogProcess $oldPid)) {
    Stop-Process -Id $oldPid -Force -ErrorAction SilentlyContinue
  }
}
Set-Content -Path $pidFile -Value $PID -Encoding ASCII
# Retention: keep the newest 4 watchdog logs.
Get-ChildItem $logDir -Filter 'natapp-watch-*.log' -ErrorAction SilentlyContinue |
  Sort-Object LastWriteTime -Descending | Select-Object -Skip 4 |
  ForEach-Object { Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue }

"== natapp watchdog start pid=$PID $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') domain=$domain ==" | Out-File -Encoding utf8 $log

function Start-Client([string]$reason) {
  $natLog = Join-Path $logDir ("natapp-{0}.log" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
  # Paths under C:\AI\Gaea carry no spaces, so the cmd wrapper goes bare.
  Start-Process cmd.exe -WindowStyle Hidden -ArgumentList ('/c {0} -config={1} > {2} 2> {2}.err' -f $clientPath, $configPath, $natLog) | Out-Null
  ("restart (" + $reason + ") log: " + $natLog) | Out-File -Append -Encoding utf8 $log
}

$overCount = 0
# Consecutive not-running rounds. The restart itself stays immediate; from the
# second miss on, the loop backs off before restarting (doubling, capped at
# 15 minutes) so a broken config cannot spawn a client + log pair every minute.
$absentStreak = 0
while ($true) {
  Start-Sleep -Seconds 60
  try {
    $proc = Get-CimInstance Win32_Process -Filter "Name='natapp.exe'" -ErrorAction SilentlyContinue |
      Where-Object { $_.ExecutablePath -eq $clientPath } | Select-Object -First 1
    if (-not $proc) {
      $absentStreak += 1
      if ($absentStreak -gt 1) {
        $wait = [int][Math]::Min(60 * [Math]::Pow(2, $absentStreak - 2), 900)
        ("client still absent after " + $absentStreak + " rounds; backing off " + $wait + "s before restarting") | Out-File -Append -Encoding utf8 $log
        Start-Sleep -Seconds $wait
      }
      Start-Client ('client not running (x' + $absentStreak + ')')
      $overCount = 0
      continue
    }
    # Up for a while = past the crash loop: the streak only measures consecutive misses.
    if ($null -ne $proc.CreationDate -and ((Get-Date) - $proc.CreationDate).TotalSeconds -gt 600) { $absentStreak = 0 }
    $memMB = [int]([double]$proc.WorkingSetSize / 1MB)
    if ($memMB -gt $MaxMemoryMB) {
      $overCount += 1
      ("memory over threshold: " + $memMB + " MB (x" + $overCount + ")") | Out-File -Append -Encoding utf8 $log
      if ($overCount -ge 3) {
        Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 3
        Start-Client 'memory over threshold x3'
        $overCount = 0
      }
    } else {
      $overCount = 0
    }
    try {
      $req = [Net.WebRequest]::Create("https://" + $domain + "/")
      $req.Method = 'HEAD'
      $req.Timeout = 8000
      # Bypass the system proxy: a TUN/proxy would answer (or swallow) from its own
      # vantage and the probe would not say whether THIS machine's tunnel is alive.
      $req.Proxy = $null
      $resp = $req.GetResponse()
      ("probe https://" + $domain + "/ -> " + [int]$resp.StatusCode) | Out-File -Append -Encoding utf8 $log
      $resp.Close()
    } catch [Net.WebException] {
      $code = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 'no-conn' }
      ("probe https://" + $domain + "/ -> " + $code) | Out-File -Append -Encoding utf8 $log
    } catch {
      ("probe error: " + $_.Exception.Message) | Out-File -Append -Encoding utf8 $log
    }
    ("heartbeat " + (Get-Date -Format 'HH:mm:ss') + " mem=" + $memMB + " MB") | Out-File -Append -Encoding utf8 $log
  } catch {
    ("loop error: " + $_.Exception.Message) | Out-File -Append -Encoding utf8 $log
  }
}
