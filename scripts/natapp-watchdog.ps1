# natapp channel watchdog (2026-12-19, mobile plan phase 3). Detached loop,
# spawned by scripts\start-v5-app.ps1 only when home\mobile\channel.json is
# enabled. Keeps ONE natapp client alive (restart on death), restarts it when
# its memory stays over the threshold (OA-project lesson: natapp without a
# console environment balloons until the tunnel dies), and probes the public
# domain every minute (HTTP 401 = tunnel + host fence both alive; the probe
# never carries credentials). Single watchdog: a new one kills the old via
# the PID handoff file. ASCII only (ps1 BOM rule).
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

# PID handoff: exactly one watchdog at a time.
$pidFile = Join-Path $root "home\run\natapp-watchdog.pid"
if (Test-Path $pidFile) {
  $old = Get-Content $pidFile -ErrorAction SilentlyContinue
  if ($old -and [int]$old -ne $PID) { Stop-Process -Id ([int]$old) -Force -ErrorAction SilentlyContinue }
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
while ($true) {
  Start-Sleep -Seconds 60
  try {
    $proc = Get-CimInstance Win32_Process -Filter "Name='natapp.exe'" -ErrorAction SilentlyContinue |
      Where-Object { $_.ExecutablePath -eq $clientPath } | Select-Object -First 1
    if (-not $proc) {
      Start-Client 'client not running'
      $overCount = 0
      continue
    }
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
