# inbound-port-capture.ps1 -- is a TCP port of THIS machine blocked upstream, or
# is something local dropping it? Captures the given ports for a fixed window
# and counts, per port and direction, the IPv6 packets that reached the network
# stack. Start the external probe right after launching (ping.pe in a browser,
# or any client outside): packets that never show up as Rx never got here, so
# the block is upstream of this machine (ONT or carrier).
#   powershell -File scripts\inbound-port-capture.ps1 -Ports 443,21116 -Seconds 60
#       capture (elevation needed: pktmon, one UAC per run). A control port that
#       is known to be reachable belongs in -Ports every time.
#   powershell -File scripts\inbound-port-capture.ps1 -ParseOnly home\run\port-capture.txt -Ports 443,21116
#       summarize an existing decoded capture (no elevation).
# Read on 2026-12-21: with the firewall rule, the listener and caddy all
# verified, 21116 showed 130 Rx in the same window in which 443 showed none.
# Leaves the decoded capture next to the given -Out path (home\run, git-ignored)
# and prints the summary. ASCII only (ps1 BOM rule).
param(
  [string]$Ports = '443,21116',
  [int]$Seconds = 60,
  [string]$Out = 'home\run\port-capture',
  [string]$ParseOnly = ''
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$want = @($Ports.Split(',') | ForEach-Object { $_.Trim() } | Where-Object { $_ })
if ($want.Count -lt 2) { throw 'give at least two ports: the one in question and a control that is known to be reachable' }

function Read-Capture([string]$file, [string[]]$ports) {
  # pktmon format writes UTF-16; the header line of every packet carries its
  # direction, and only the Ethernet-framed lines carry IPv6 packets.
  $counts = @{}
  $dir = ''
  foreach ($l in (Get-Content -LiteralPath $file -Encoding Unicode)) {
    if ($l -match 'PktGroupId' -and $l -match '\b(Rx|Tx)\b') {
      $dir = $matches[1] + $(if ($l -match 'DropReason') { ' (dropped here)' } else { '' })
      continue
    }
    if ($l -notmatch 'ethertype IPv6 \(0x86dd\)') { continue }
    if ($l -notmatch '([0-9a-fA-F:]+)\.(\d+) > ([0-9a-fA-F:]+)\.(\d+):') { continue }
    $sport = $matches[2]
    $dport = $matches[4]
    $port = if ($ports -contains $dport) { $dport } elseif ($ports -contains $sport) { $sport } else { continue }
    $key = $port + '|' + $dir
    $counts[$key] = 1 + [int]$counts[$key]
  }
  return $counts
}

function Write-Summary([hashtable]$counts, [string[]]$ports, [string]$source) {
  Write-Output ("decoded capture: " + $source)
  foreach ($p in $ports) {
    $rx = [int]$counts[$p + '|Rx']
    $tx = [int]$counts[$p + '|Tx']
    $drop = [int]$counts[$p + '|Rx (dropped here)']
    $verdict = if ($rx -gt 0 -and $tx -gt 0) { 'arrived and answered' }
      elseif ($rx -gt 0) { 'arrived, no answer seen on the wire' }
      elseif ($drop -gt 0) { 'arrived but dropped here -- the local firewall' }
      else { 'NO packet arrived -- blocked upstream of this machine' }
    Write-Output ("TCP " + $p + ": Rx " + $rx + ", Tx " + $tx + ", dropped here " + $drop + "  -> " + $verdict)
  }
}

if ($ParseOnly) {
  Write-Summary (Read-Capture $ParseOnly $want) $want $ParseOnly
  return
}

$id = [Security.Principal.WindowsIdentity]::GetCurrent()
if (-not (New-Object Security.Principal.WindowsPrincipal($id)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'capture needs an elevated shell (pktmon); use -ParseOnly to summarize an existing capture'
}
$etl = Join-Path $root ($Out + '.etl')
$txt = Join-Path $root ($Out + '.txt')
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $etl) | Out-Null
Remove-Item -LiteralPath $etl, $txt -ErrorAction SilentlyContinue

pktmon filter remove | Out-Null
foreach ($p in $want) { pktmon filter add -p $p | Out-Null }
pktmon start --etw --pkt-size 128 --file-name $etl | Out-Null
$started = Get-Date
Write-Output ("capturing TCP " + ($want -join ', ') + " for $Seconds seconds -- probe them from outside now")
while ($true) {
  $elapsed = [int]((Get-Date) - $started).TotalSeconds
  if ($elapsed -ge $Seconds) { break }
  Start-Sleep -Seconds ([Math]::Min(10, $Seconds - $elapsed))
  Write-Output ('  ... ' + $elapsed + 's')
}
pktmon stop | Out-Null
pktmon filter remove | Out-Null
pktmon format $etl -o $txt | Out-Null
Remove-Item -LiteralPath $etl -ErrorAction SilentlyContinue
Write-Summary (Read-Capture $txt $want) $want $txt
