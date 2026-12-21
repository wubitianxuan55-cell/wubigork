# Gaea mobile shell -- on-device toolbox over hdc (ASCII only: ps1 BOM rule).
# Everything that cost an evening of fumbling on 2026-12-19 is one subcommand here.
# Read the recipes in docs\gaea-mobile-shell-build.md: its last two sections (toolbox + troubleshooting).
#
#   mobile-shell-phone.ps1 targets              devices hdc sees (COMx rows are Bluetooth serial ports) + installed shell version
#   mobile-shell-phone.ps1 forward              re-forward DevTools tcp:9222 to the running shell (drop stale forwards) + list page targets
#   mobile-shell-phone.ps1 unforward            drop the DevTools forwards when the testing session is over
#   mobile-shell-phone.ps1 eval -Eval "<js>"    evaluate in the shell page (does forward first)
#   mobile-shell-phone.ps1 evalfile -File f.js   same from a file (ONE expression, e.g. "(async () => {...})()"); long probes go here
#   mobile-shell-phone.ps1 cache                clear the WebView HTTP cache (forces a true first load next time)
#   mobile-shell-phone.ps1 shot [-Path x.jpeg]  system-level screenshot -> file (native layers + keyboard included; keep it private)
#   mobile-shell-phone.ps1 callui               pixel probe: is an incoming/ongoing call screen in front? (screenshot deleted, never shown)
#   mobile-shell-phone.ps1 back                 system Back key (closes the keyboard first, then leaves at the root view)
#   mobile-shell-phone.ps1 click -X 656 -Y 1596 uiInput click at physical pixels (screen is 1316x2832)
#   mobile-shell-phone.ps1 wifi -Wanted on|off   turn Wi-Fi on/off yourself (control center, WLAN tile), then print the shell's reaction
#   mobile-shell-phone.ps1 wifistate            wlan0: connected <ip> | off
#   mobile-shell-phone.ps1 quiet | unquiet      stop / restore the web engine's chromium debug log flood (temporary device setting, gone on reboot)
#   mobile-shell-phone.ps1 coldstart [-Wait 14] force-stop + start, wait, then print the shell's own log lines of that start
#   mobile-shell-phone.ps1 log [-Tail 20]       print the shell's own log lines still in the hilog buffer (run quiet first)
#   mobile-shell-phone.ps1 keepscreen           SCREEN running-lock count (1 while the shell is in front = keep-screen-on works)
#   mobile-shell-phone.ps1 start | stop         bring the shell to the foreground / force-stop it
#
# Log capture = quiet first, then dump the buffer. Measured 2026-12-19: the web engine's chromium
# debug logs fill the whole app buffer at ~110 KB/s (16 MB = 2.5 minutes), so without quiet every
# cold-start line is gone before you look, whatever the buffer size.
#
# hdc server: HiSuite leaves an elevated orphan hdc server on 127.0.0.1:8900 and the default-port
# server cannot start next to it. Pass -Server or set OHOS_HDC_SERVER_PORT (8900 on this machine).
param(
  [string]$Command = 'help',
  [string]$Server = $(if ($env:OHOS_HDC_SERVER_PORT) { '127.0.0.1:' + $env:OHOS_HDC_SERVER_PORT } else { '' }),
  [int]$Port = 9222,
  [string]$Path,
  [string]$Eval,
  [string]$File,
  [int]$X = -1,
  [int]$Y = -1,
  [string]$Wanted,
  [int]$Wait = 14,
  [int]$Tail = 20
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$deveco = if ($env:DEVECO_HOME) { $env:DEVECO_HOME } else { 'C:\Program Files\Huawei\DevEco Studio' }
$hdc = Join-Path $deveco 'sdk\default\openharmony\toolchains\hdc.exe'
$cdp = Join-Path $root 'scripts\mobile-shell-cdp.mjs'
$bundle = 'com.gaea.shell'
$ability = 'EntryAbility'
if (-not (Test-Path $hdc)) { throw "hdc not found: $hdc (set DEVECO_HOME)" }
$nodeExe = if (Get-Command node -ErrorAction SilentlyContinue) { 'node' } else { Join-Path $deveco 'tools\node\node.exe' }

function Get-HdcArgs { param([string[]]$Rest) $argv = @(); if ($Server) { $argv += @('-s', $Server) }; $argv += (($Rest -join ' ') -split '\s+' | Where-Object { $_ }); return ,$argv }
function Hdc {
  param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Rest)
  # hdc writes an empty line to stderr; under Stop that would become a terminating NativeCommandError
  $ErrorActionPreference = 'Continue'
  # every word is its own argument: hdc treats "list targets" passed as one word as an unknown command
  $argv = Get-HdcArgs $Rest
  (& $hdc @argv 2>&1 | ForEach-Object { "$_" }) -join "`n"
}
function ShellPid { $p = (Hdc shell "pidof $bundle").Trim() -split '\s+' | Select-Object -Last 1; if ($p -match '^\d+$') { return [int]$p } return 0 }
function Format-ShellLog {
  # "12-19 22:25:23.145 64208 64383 I A00000/GaeaShell: msg" -> "22:25:23.145 msg"
  param([string]$Line)
  if ($Line -match 'GaeaShell:') { $Line -replace '^\d+-\d+ (\d+:[\d:.]+)\s+\d+\s+\d+\s+[IWEDF]\s+\S*GaeaShell:\s*', '$1 ' }
}
function Get-ShellLog {
  (Hdc shell 'hilog -x -T GaeaShell') -split "`n" | ForEach-Object { Format-ShellLog $_ } | Where-Object { $_ }
}
function Test-ChromiumFlood {
  # more than 2000 web-engine lines in the buffer tail = the flood is on and pushes the shell's lines out within minutes
  $n = ((Hdc shell 'hilog -x -z 3000 -D 0x04510,0x04511') -split "`n" | Where-Object { $_.Trim() }).Count
  return ($n -gt 2000)
}
function Enable-ShellInfoLogs {
  # A release-signed shell follows the device's global log level (hilog.loggable.global = W on
  # this phone), so its info lines never reach the buffer; a debug build prints them regardless
  # (2026-12-21). Lift the level for the shell's tag only -- a temporary setting, gone on reboot.
  Hdc shell 'hilog -b I -T GaeaShell' | Out-Null
}
function Forward {
  # drop every forward on this port first: stale ones make every call fail with "fetch failed"
  foreach ($line in ((Hdc fport ls) -split "`n")) {
    $parts = $line.Trim() -split '\s+'
    if ($parts.Count -ge 3 -and $parts[1] -eq "tcp:$Port") { Hdc fport rm $parts[1] $parts[2] | Out-Null }
  }
  $shellPid = ShellPid
  if ($shellPid -eq 0) { throw 'the shell is not running (mobile-shell-phone.ps1 start)' }
  $r = Hdc fport "tcp:$Port" "localabstract:webview_devtools_remote_$shellPid"
  if ($r -notmatch 'OK') { throw "fport failed: $r" }
  return $shellPid
}
function Shot {
  param([string]$Out)
  Hdc shell "snapshot_display -f /data/local/tmp/gaea-probe.jpeg" | Out-Null
  try {
    $r = Hdc file recv /data/local/tmp/gaea-probe.jpeg $Out
    if ($r -notmatch 'finish') { throw "recv failed: $r" }
  } finally { Hdc shell "rm -f /data/local/tmp/gaea-probe.jpeg" | Out-Null }
}
function FocusWindow {
  $wms = Hdc shell 'hidumper -s WindowManagerService -a -a'
  $id = [regex]::Match($wms, 'Focus window:\s*(\d+)').Groups[1].Value
  foreach ($line in ($wms -split "`n")) {
    $parts = $line.Trim() -split '\s+'
    if ($parts.Count -ge 4 -and $parts[3] -eq $id) { return $parts[0] }
  }
  return "window $id"
}
function WlanState {
  $if = Hdc shell 'ifconfig wlan0'
  $ip = [regex]::Match($if, 'inet addr:(\d+\.\d+\.\d+\.\d+)').Groups[1].Value
  if ($ip) { return "connected $ip" }
  return 'off'
}
function TileIsOn {
  # the WLAN tile's circle: blue when on, dark gray when off (physical pixels of the 1316x2832 screen)
  param([string]$Image)
  Add-Type -AssemblyName System.Drawing
  $bmp = New-Object System.Drawing.Bitmap $Image
  $c = $bmp.GetPixel(798, 574)
  $bmp.Dispose()
  return ($c.B -gt 150 -and $c.R -lt 110)
}
function Wait-ShellLog {
  param([int]$Before, [int]$Seconds)
  $deadline = (Get-Date).AddSeconds($Seconds)
  do { Start-Sleep -Milliseconds 800; $lines = @(Get-ShellLog) } while (($lines.Count -le $Before) -and ((Get-Date) -lt $deadline))
  return ,$lines
}

switch ($Command) {
  'targets' {
    $rows = (Hdc 'list targets') -split "`n" | Where-Object { $_ -and $_ -notmatch '^\s*COM\d' }
    Write-Output ($rows -join "`n")
    $dump = Hdc shell "bm dump -n $bundle"
    # the dump carries nested zero versionCodes: the real one is the largest
    $codes = [regex]::Matches($dump, '"versionCode":\s*(\d+)') | ForEach-Object { [int]$_.Groups[1].Value }
    $vc = ($codes | Measure-Object -Maximum).Maximum
    $vn = [regex]::Match($dump, '"versionName":\s*"([^"]+)"').Groups[1].Value
    Write-Output "installed shell: $bundle versionCode=$vc versionName=$vn"
  }
  'forward' {
    $p = Forward
    Write-Output "forwarded tcp:$Port -> webview_devtools_remote_$p"
    & $nodeExe $cdp targets
  }
  'unforward' {
    # end of a testing session: leave no DevTools forward behind on this port
    $dropped = 0
    foreach ($line in ((Hdc fport ls) -split "`n")) {
      $parts = $line.Trim() -split '\s+'
      if ($parts.Count -ge 3 -and $parts[1] -eq "tcp:$Port") { Hdc fport rm $parts[1] $parts[2] | Out-Null; $dropped++ }
    }
    Write-Output "removed $dropped forward(s) on tcp:$Port"
  }
  'eval' {
    if (-not $Eval) { throw 'pass -Eval "<js expression>"' }
    Forward | Out-Null
    & $nodeExe $cdp eval $Eval
  }
  'evalfile' {
    if (-not $File) { throw 'pass -File <script.js> (one expression)' }
    Forward | Out-Null
    & $nodeExe $cdp evalfile $File
  }
  'cache' {
    Forward | Out-Null
    & $nodeExe $cdp raw Network.clearBrowserCache
    Write-Output 'WebView HTTP cache cleared: the next page load is a true first load'
  }
  'shot' {
    if (-not $Path) { $Path = Join-Path $env:TEMP ('gaea-shell-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.jpeg') }
    Shot $Path
    Write-Output "screenshot: $Path"
  }
  'callui' {
    $tmp = Join-Path $env:TEMP ('gaea-callui-' + [Guid]::NewGuid().ToString('N') + '.jpeg')
    Shot $tmp
    try {
      Add-Type -AssemblyName System.Drawing
      $bmp = New-Object System.Drawing.Bitmap $tmp
      $w = $bmp.Width; $h = $bmp.Height
      # call buttons sit at ~91% of the height: red (decline) at 25% width, green (answer) at 73%
      $pts = @(@{ x = [int](0.735 * $w); y = [int](0.912 * $h) }, @{ x = [int](0.249 * $w); y = [int](0.912 * $h) })
      $callUi = $false
      foreach ($q in $pts) {
        $c = $bmp.GetPixel($q.x, $q.y)
        if (($c.G -gt 130 -and $c.R -lt 120 -and $c.B -lt 130) -or ($c.R -gt 150 -and $c.G -lt 100 -and $c.B -lt 100)) { $callUi = $true }
      }
      $bmp.Dispose()
      Write-Output "callUi=$callUi"
    } finally { Remove-Item $tmp -Force -ErrorAction SilentlyContinue }
  }
  'back' { Write-Output (Hdc shell 'uitest uiInput keyEvent Back') }
  'click' {
    if ($X -lt 0 -or $Y -lt 0) { throw 'pass -X <x> -Y <y> in physical pixels (1316x2832)' }
    Write-Output (Hdc shell "uitest uiInput click $X $Y")
  }
  'start' { Write-Output (Hdc shell "aa start -a $ability -b $bundle") }
  'stop' { Write-Output (Hdc shell "aa force-stop $bundle") }
  'wifi' {
    if ($Wanted -ne 'on' -and $Wanted -ne 'off') { throw 'pass -Wanted on or -Wanted off' }
    $want = ($Wanted -eq 'on')
    $before = @(Get-ShellLog).Count
    $tmp = Join-Path $env:TEMP ('gaea-cc-' + [Guid]::NewGuid().ToString('N') + '.jpeg')
    $opened = $false
    $isOn = $false
    try {
      # the control center opens with a swipe down from the top-right corner of the status bar
      Hdc shell 'uitest uiInput swipe 1180 25 1180 1500 800' | Out-Null
      Start-Sleep -Milliseconds 1200
      $focus = FocusWindow
      if ($focus -notmatch 'Dropdown') { throw "control center did not open (focus: $focus); is the screen on and unlocked?" }
      $opened = $true
      Shot $tmp
      $isOn = TileIsOn $tmp
      if ($isOn -ne $want) { Hdc shell 'uitest uiInput click 798 574' | Out-Null }
    } finally {
      # Back closes the panel and does not reach the shell page (verified 2026-12-19)
      if ($opened) { Hdc shell 'uitest uiInput keyEvent Back' | Out-Null }
      Remove-Item $tmp -Force -ErrorAction SilentlyContinue
    }
    $state = 'unknown'
    $deadline = (Get-Date).AddSeconds(20)
    do { Start-Sleep -Milliseconds 700; $state = WlanState } while ((($state -ne 'off') -ne $want) -and ((Get-Date) -lt $deadline))
    Write-Output "wlan0: $state (tile was $(if ($isOn) { 'on' } else { 'off' }), wanted $Wanted)"
    Start-Sleep -Seconds 5
    $lines = Wait-ShellLog $before 10
    if ($lines.Count -gt $before) { $lines | Select-Object -Skip $before } else { Write-Output '(no new shell log line)' }
  }
  'wifistate' { Write-Output ('wlan0: ' + (WlanState)) }
  'quiet' {
    # the web engine logs under the app's domains 0x04510 / 0x04511; the shell's own lines live in domain 0x0000 (tag GaeaShell)
    Write-Output (Hdc shell 'hilog -b W -D 0x04510')
    Write-Output (Hdc shell 'hilog -b W -D 0x04511')
    Enable-ShellInfoLogs
    Write-Output 'web engine debug/info logs are off until reboot (unquiet restores them); log / coldstart now see every shell line'
  }
  'unquiet' {
    Write-Output (Hdc shell 'hilog -b D -D 0x04510')
    Write-Output (Hdc shell 'hilog -b D -D 0x04511')
    Write-Output (Hdc shell 'hilog -b W -T GaeaShell')
  }
  'coldstart' {
    if (Test-ChromiumFlood) { Write-Output 'note: web engine log flood is on (run mobile-shell-phone.ps1 quiet first); early lines may be pushed out' }
    Enable-ShellInfoLogs
    Hdc shell "aa force-stop $bundle" | Out-Null
    Start-Sleep -Milliseconds 1200
    $before = @(Get-ShellLog).Count
    Hdc shell "aa start -a $ability -b $bundle" | Out-Null
    Write-Output "started, waiting $Wait s"
    Start-Sleep -Seconds $Wait
    @(Get-ShellLog) | Select-Object -Skip $before
  }
  'log' {
    $lines = @(Get-ShellLog)
    if ($lines.Count -eq 0) {
      Write-Output 'no shell lines in the buffer'
      if (Test-ChromiumFlood) { Write-Output 'the web engine log flood is on and has pushed them out: run mobile-shell-phone.ps1 quiet, then reproduce' }
    } else { $lines | Select-Object -Last $Tail }
  }
  'keepscreen' {
    # the WMS dump's Flag column does NOT carry the keep-screen-on bit; the power manager's lock count does
    $power = Hdc shell 'hidumper -s PowerManagerService -a -a'
    $count = [regex]::Match($power, '(?m)^\s*SCREEN:\s*(\d+)').Groups[1].Value
    $shellPid = ShellPid
    $wms = Hdc shell 'hidumper -s WindowManagerService -a -a'
    $win = [regex]::Match($wms, "(?m)^shell\d*\s+\d+\s+$shellPid\s+(\d+)").Groups[1].Value
    Write-Output "shell pid=$shellPid windowId=$win SCREEN running locks=$count (1 while the shell is in front = keep-screen-on works; 0 after a stop)"
  }
  default {
    # the whole leading comment block, however long it is
    $src = Get-Content $MyInvocation.MyCommand.Path
    $n = 0; while ($n -lt $src.Count -and $src[$n].StartsWith('#')) { $n++ }
    $src | Select-Object -First $n | ForEach-Object { $_ -replace '^#\s?', '' }
  }
}
