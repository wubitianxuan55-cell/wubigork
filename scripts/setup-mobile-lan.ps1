# Gaea V5 mobile LAN entry (2026-12-19, mobile plan phase 1). One-time admin
# setup, idempotent. Opens the loopback-only Gaea web host (default 3094) to
# the local LAN:
#   - portproxy (IP Helper): ONE ROW PER PHYSICAL NIC IPv4, each forwarding to
#     127.0.0.1:<port>. The host listener itself never leaves loopback. The
#     first draft used a wildcard 0.0.0.0 row with per-NIC as fallback; the
#     live test killed that design -- the wildcard row's exclusive socket
#     blocks the host's own loopback bind at every restart (WSAEACCES 10013),
#     and iphlpsvc idled out taking the listener with it. Per-NIC is the only
#     mode; any legacy wildcard row is removed on setup.
#   - firewall: inbound TCP <port>, private profile, local subnet only.
#   - iphlpsvc is started if stopped (the portproxy listener dies with it).
# The host also needs the per-boot trusted-host list (computed by
# scripts\start-v5-app.ps1 into DSH_WEB_TRUSTED_HOSTS); this script only opens
# the transport. The red-team instance (3096) is never touched here.
# Stale rows (2026-12-21): the router moved to AP mode, this machine's IPv4
# changed, and the old row kept listening on an address that no longer existed
# -- the LAN entry went silent with no error anywhere. Setup now drops every
# row on this port whose listen address is not a current physical IPv4, -Check
# flags them, and -Check also compares the shell's compile-time LAN address
# with the machine (the shell has to be rebuilt when the subnet changes).
#   powershell -File scripts\setup-mobile-lan.ps1           set up (admin)
#   powershell -File scripts\setup-mobile-lan.ps1 -Check    read-only report
#   powershell -File scripts\setup-mobile-lan.ps1 -Remove   uninstall both rows
# ASCII only (ps1 BOM rule).
param(
  [switch]$Check,
  [switch]$Remove,
  [int]$Port = 3094
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$ruleName = "Gaea V5 mobile LAN (TCP $Port)"

function Test-IsAdmin {
  $id = [Security.Principal.WindowsIdentity]::GetCurrent()
  return (New-Object Security.Principal.WindowsPrincipal($id)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Get-PortProxyRows {
  # Parse "netsh interface portproxy show all" data rows (headers are
  # localized; data rows are numeric columns, language-independent).
  $rows = @()
  $out = netsh interface portproxy show all 2>$null
  if (-not $out) { return ,$rows }
  foreach ($line in ($out | ForEach-Object { [string]$_ })) {
    if ($line -match '^\s*([\d.]+)\s+(\d+)\s+([\d.]+)\s+(\d+)\s*$') {
      $rows += [pscustomobject]@{
        ListenAddress  = $Matches[1]; ListenPort = [int]$Matches[2]
        ConnectAddress = $Matches[3]; ConnectPort = [int]$Matches[4]
      }
    }
  }
  return ,$rows
}

function Get-PhysicalIPv4 {
  # Same filter as the launcher's trusted-host list: physical, connected,
  # IPv4, no loopback/APIPA. Virtual adapters (Hyper-V, VirtualNet) excluded
  # by -Physical.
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

function Add-PortProxy([string]$listenAddress) {
  # Idempotent: drop any row for this listen address/port, then add fresh.
  netsh interface portproxy delete v4tov4 listenaddress=$listenAddress listenport=$Port 2>$null | Out-Null
  $null = netsh interface portproxy add v4tov4 listenaddress=$listenAddress listenport=$Port connectaddress=127.0.0.1 connectport=$Port
}

function Remove-AllPortProxies([string[]]$addresses) {
  foreach ($a in $addresses) {
    netsh interface portproxy delete v4tov4 listenaddress=$a listenport=$Port 2>$null | Out-Null
  }
}

function Remove-StalePortProxies([string[]]$live) {
  $all = Get-PortProxyRows
  foreach ($r in ($all | Where-Object { $_.ListenPort -eq $Port -and $live -notcontains $_.ListenAddress })) {
    Remove-AllPortProxies @($r.ListenAddress)
    Write-Output ("removed stale portproxy row: " + $r.ListenAddress + ":" + $Port + " -> " + $r.ConnectAddress + ":" + $r.ConnectPort)
  }
}

function Test-ListenerMaterialized([string]$localAddress) {
  # The portproxy rule can exist while its underlying bind silently failed;
  # only a live LISTEN row proves the transport works.
  for ($i = 0; $i -lt 8; $i++) {
    Start-Sleep -Milliseconds 500
    $hit = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue |
      Where-Object { $_.LocalAddress -eq $localAddress }
    if ($hit) { return $true }
  }
  return $false
}

function Read-HttpStatus([string]$hostHeader, [string]$connectIp) {
  # Raw TCP probe: avoids Invoke-WebRequest's restricted Host header handling
  # and returns the bare status line, which is all the fence checks need.
  try {
    $client = New-Object Net.Sockets.TcpClient
    $task = $client.ConnectAsync($connectIp, $Port)
    try { $null = $task.Wait(3000) } catch { $client.Close(); return 'no-conn' }
    if (-not $client.Connected) { $client.Close(); return 'no-conn' }
    $stream = $client.GetStream()
    $stream.ReadTimeout = 3000
    $req = "GET / HTTP/1.1`r`nHost: $hostHeader`r`nConnection: close`r`nUser-Agent: gaea-setup-probe`r`n`r`n"
    $bytes = [Text.Encoding]::ASCII.GetBytes($req)
    $stream.Write($bytes, 0, $bytes.Length)
    $buf = New-Object byte[] 256
    $n = $stream.Read($buf, 0, $buf.Length)
    $client.Close()
    if ($n -lt 12) { return 'short-read' }
    return (([Text.Encoding]::ASCII.GetString($buf, 0, $n)) -split "`r`n")[0]
  } catch {
    return "error: $($_.Exception.Message)"
  }
}

$iphlpsvc = Get-Service -Name iphlpsvc -ErrorAction SilentlyContinue
$nicIps = Get-PhysicalIPv4

if ($Check) {
  Write-Output "== mobile LAN entry check (port $Port) =="
  Write-Output ("admin shell: " + (Test-IsAdmin))
  Write-Output ("iphlpsvc: " + $(if ($iphlpsvc) { [string]$iphlpsvc.Status } else { 'missing' }))
  Write-Output ("physical IPv4: " + ($nicIps -join ', '))
  foreach ($p in (Get-NetConnectionProfile -ErrorAction SilentlyContinue)) {
    Write-Output ("network: " + $p.InterfaceAlias + " category=" + $p.NetworkCategory)
  }
  $rows = Get-PortProxyRows
  Write-Output ("portproxy rows: " + $rows.Count)
  foreach ($r in $rows) {
    $stale = ($r.ListenPort -eq $Port) -and ($nicIps -notcontains $r.ListenAddress)
    $mark = if ($stale) { "   STALE: listen address is not on any physical NIC (rerun the setup)" } else { "" }
    Write-Output ("  listen " + $r.ListenAddress + ":" + $r.ListenPort + " -> " + $r.ConnectAddress + ":" + $r.ConnectPort + $mark)
  }
  if ($rows | Where-Object { $_.ListenAddress -eq '0.0.0.0' }) {
    Write-Output "  WARNING: wildcard row holds the port exclusively and blocks the host's 127.0.0.1 bind; rerun the setup (elevated) -- it removes the wildcard row first"
  }
  # The shell carries the LAN address as a compile-time constant: a subnet
  # change strands it silently, and the phone then falls through to the tunnel
  # even at home.
  $netEts = Join-Path $root 'tools\gaea-mobile-shell\entry\src\main\ets\common\GaeaNet.ets'
  if (Test-Path $netEts) {
    $m = [regex]::Match((Get-Content $netEts -Raw -Encoding UTF8), "lanBaseUrl:\s*string\s*=\s*'([^']+)'")
    $shellLan = if ($m.Success) { $m.Groups[1].Value } else { '' }
    $shellHost = if ($shellLan -match '^https?://([^:/]+)') { $Matches[1] } else { '' }
    if ($nicIps.Count -gt 0 -and $nicIps -notcontains $shellHost) {
      Write-Output ("WARNING: shell lanBaseUrl " + $shellLan + " matches no physical IPv4 -- rebuild the shell (scripts\build-mobile-shell.ps1)")
    } else {
      Write-Output ("shell lanBaseUrl: " + $shellLan + " (matches this machine)")
    }
  } else {
    Write-Output "shell lanBaseUrl: GaeaNet.ets not found under tools\gaea-mobile-shell"
  }
  $rule = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
  if ($rule) {
    $portFilter = $rule | Get-NetFirewallPortFilter
    $addrFilter = $rule | Get-NetFirewallAddressFilter
    Write-Output ("firewall rule: present enabled=" + $rule.Enabled + " profile=" + ($rule.Profile -join ',') +
      " action=" + $rule.Action + " port=" + ($portFilter.LocalPort -join ',') +
      " remote=" + ($addrFilter.RemoteAddress -join ','))
  } else {
    Write-Output "firewall rule: absent"
  }
  Write-Output "listeners:"
  foreach ($l in (Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)) {
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$($l.OwningProcess)" -ErrorAction SilentlyContinue
    Write-Output ("  " + $l.LocalAddress + ":" + $l.LocalPort + " pid=" + $l.OwningProcess +
      " (" + $(if ($proc) { $proc.Name } else { '?' }) + ")")
  }
  Write-Output ("probe 127.0.0.1 Host=127.0.0.1 -> " + (Read-HttpStatus '127.0.0.1' '127.0.0.1'))
  if ($nicIps.Count -gt 0) {
    Write-Output ("probe " + $nicIps[0] + " Host=" + $nicIps[0] + " -> " + (Read-HttpStatus $nicIps[0] $nicIps[0]) +
      "  (401 = portproxy+fence both work; 403 = host not yet restarted with the trusted-host list)")
  }
  Write-Output ("probe 127.0.0.1 Host=untrusted.example -> " + (Read-HttpStatus 'untrusted.example' '127.0.0.1') +
    "  (403 expected)")
  return
}

if ($Remove) {
  if (-not (Test-IsAdmin)) { throw "remove needs an elevated shell (netsh + firewall)" }
  $every = @((Get-PortProxyRows | Where-Object { $_.ListenPort -eq $Port }) | Select-Object -ExpandProperty ListenAddress)
  Remove-AllPortProxies (@('0.0.0.0') + $nicIps + $every)
  Remove-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
  Write-Output "removed portproxy rows and firewall rule"
  return
}

if (-not (Test-IsAdmin)) {
  throw "setup needs an elevated shell (netsh + firewall). Open an elevated PowerShell and rerun scripts\setup-mobile-lan.ps1"
}
if (-not $iphlpsvc) { throw "IP Helper service (iphlpsvc) is missing; portproxy depends on it" }
# The portproxy listener lives inside iphlpsvc and dies with it (2026-12-19:
# the service idle-stopped mid-reconfig and the LAN entry went silent). The
# setup runs elevated, so it can bring the service back itself.
if ($iphlpsvc.Status -ne 'Running') {
  Start-Service -Name iphlpsvc
  (Get-Service -Name iphlpsvc).WaitForStatus('Running', '00:00:15')
}
if ($nicIps.Count -eq 0) { throw "no physical IPv4 found; nothing to open" }

# Firewall first (so the forward path is never half-open), idempotent recreate.
Remove-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port `
  -RemoteAddress LocalSubnet -Profile Private | Out-Null
Write-Output ("firewall rule created: " + $ruleName + " (private profile, local subnet only)")

# Per-NIC rows only (see header). A wildcard row's exclusive socket would block
# the host's own loopback bind at every restart, so it is always removed first
# -- including when switching an older wildcard setup over.
Remove-AllPortProxies @('0.0.0.0')
foreach ($ip in $nicIps) {
  Add-PortProxy $ip
  if (Test-ListenerMaterialized $ip) {
    Write-Output "portproxy: $ip`:$Port -> 127.0.0.1:$Port (listener materialized)"
  } else {
    Remove-AllPortProxies $nicIps
    throw ("portproxy for " + $ip + " did not materialize; rows cleared. " +
      "Mobile plan phase-1 stop condition: report, do not work around")
  }
}
# Rows for addresses this machine no longer has (subnet change) are dead weight:
# drop them once the live ones are up.
Remove-StalePortProxies $nicIps

# Post-setup probes: loopback must still answer; the LAN path exercises the
# portproxy. 403 on the LAN probe is expected until the host restarts with the
# trusted-host list (fence admits the NIC IPs only via --trusted-host).
$loop = Read-HttpStatus '127.0.0.1' '127.0.0.1'
Write-Output ("probe 127.0.0.1 -> " + $loop)
$lan = Read-HttpStatus $nicIps[0] $nicIps[0]
Write-Output ("probe " + $nicIps[0] + " -> " + $lan + "  (401 after host restart with trusted hosts; 403 before)")
Write-Output "done. now restart the host via scripts\start-v5-app.ps1 so DSH_WEB_TRUSTED_HOSTS takes effect"
