# Gaea V5 mobile direct entry -- the HTTPS certificate (2026-12-21). Caddy's own
# ACME cannot validate on this line: Let's Encrypt only reaches ports 80/443 and
# both are blocked upstream here (the capture is in the manual). So the
# certificate is obtained by DNS-01 through the domain provider instead, and
# Caddy serves the files (the "cert" / "key" entries of the "direct" object in
# home\mobile\channel.json; scripts\setup-mobile-direct.ps1 -CaddyfileOnly puts
# them into the Caddyfile).
#
# The client is acme.sh -- one shell script run by Git Bash -- because its
# dynv6 provider is the ready-made piece for this domain's provider and speaks
# the same HTTP token the wuDesk DDNS task already uses (the token is READ from
# that task's file; acme.sh then keeps its own copy in its account.conf). Two
# files are downloaded at a pinned version and verified by SHA256: the script
# itself and its dynv6 provider (acme.sh loads providers from <home>\dnsapi\).
# acme.sh keeps everything under home\mobile\acme (git-ignored). After every
# (re)issue acme.sh copies the full chain and the key to the files above and
# reloads caddy; a daily scheduled task runs "acme.sh --cron" to renew.
#   powershell -File scripts\setup-mobile-cert.ps1          set up / repair (no elevation)
#   powershell -File scripts\setup-mobile-cert.ps1 -Check   read-only report (ends with the entry check)
#   powershell -File scripts\setup-mobile-cert.ps1 -Renew   force a renewal now
#   powershell -File scripts\setup-mobile-cert.ps1 -Cron    what the daily task runs: pins, then "acme.sh --cron"
# ASCII only (ps1 BOM rule).
param(
  [switch]$Check,
  [switch]$Renew,
  [switch]$Cron
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$channelFile = Join-Path $root 'home\mobile\channel.json'
$acmeDir = Join-Path $root 'home\mobile\acme'
$acmeSh = Join-Path $acmeDir 'acme.sh'
$acmeDnsApiDir = Join-Path $acmeDir 'dnsapi'
$acmeDnsApi = Join-Path $acmeDnsApiDir 'dns_dynv6.sh'
$acmeVersion = '3.1.8'
# pinned per file: acme.sh loads DNS providers from <home>\dnsapi\
$acmeBase = 'https://raw.githubusercontent.com/acmesh-official/acme.sh/' + $acmeVersion + '/'
$acmeShHash = 'b605e8d65db2002d4c54d1f065d67c3317b7758cf1fe2ebb61bbefc5635d2c7b'
$acmeDnsApiHash = '6dbf8e686a1ad506459a1d474fe6a880d0fa9c09c111376d288589df970bf6de'
$taskName = 'Gaea V5 mobile certificate (acme.sh)'
$defaultTokenFile = 'C:\dev\rustdesk-server\data\ddns.txt'
# the hosts acme.sh's curl has to reach; pinned to IPv6 when the direct route is up
$pinHosts = @('dynv6.com', 'acme-v02.api.letsencrypt.org')

function Set-CurlPins {
  # acme.sh talks HTTP with curl. On this machine the default route is a TUN
  # adapter (fake-ip DNS, proxied IPv4): slow, and now and then a TLS handshake
  # dies there (curl 35, seen 2026-12-21 on the record write). IPv6 is not
  # captured, so the two hosts acme.sh needs are pinned to their real AAAA
  # addresses in a curl default file that only the acme.sh process sees
  # (CURL_HOME). The addresses are resolved fresh on every run through the
  # default gateway (the ONT: the only resolver here that answers AAAA). No
  # IPv6 route = no pins = the proxied route, which also works, only slower.
  $curlHome = Join-Path $acmeDir 'curl'
  New-Item -ItemType Directory -Force -Path $curlHome | Out-Null
  $curlRc = Join-Path $curlHome '.curlrc'
  $lines = @()
  # InterNetworkV6: a default TcpClient is IPv4-only and rejects an IPv6 literal.
  $probe = New-Object Net.Sockets.TcpClient([Net.Sockets.AddressFamily]::InterNetworkV6)
  $v6up = $false
  try {
    $task = $probe.ConnectAsync('2400:3200::1', 443)
    try { $null = $task.Wait(3000) } catch { }
    $v6up = $probe.Connected
  } catch { $v6up = $false } finally { $probe.Close() }
  if ($v6up) {
    try {
      $gateway = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction Stop |
        Where-Object { $_.NextHop -ne '0.0.0.0' } | Select-Object -First 1).NextHop
      foreach ($h in $pinHosts) {
        $aaaa = $null
        try {
          $aaaa = (Resolve-DnsName $h -Type AAAA -Server $gateway -DnsOnly -ErrorAction Stop |
            Where-Object { $_.Type -eq 'AAAA' } | Select-Object -First 1).IPAddress
        } catch { }
        if ($aaaa) { $lines += ('--resolve "{0}:443:[{1}]"' -f $h, $aaaa) }
      }
    } catch { }
  }
  if ($lines.Count -gt 0) {
    [IO.File]::WriteAllText($curlRc, (($lines -join "`n") + "`n"), (New-Object Text.UTF8Encoding($false)))
  } elseif (Test-Path -LiteralPath $curlRc) {
    Remove-Item -LiteralPath $curlRc
  }
  $note = 'IPv6 direct for ' + (($lines | ForEach-Object { if ($_ -match '"([^:]+):443') { $matches[1] } }) -join ', ')
  if ($lines.Count -eq 0) { $note = 'none (no IPv6 route or no AAAA answer) -- the proxied route' }
  return @{ Home = $curlHome; Note = $note }
}

function Read-Direct {
  if (-not (Test-Path $channelFile)) { throw "missing $channelFile" }
  $cfg = Get-Content -LiteralPath $channelFile -Raw -Encoding UTF8 | ConvertFrom-Json
  if (-not $cfg.direct -or -not $cfg.direct.domain) { throw 'no "direct" object with a domain in home\mobile\channel.json' }
  return $cfg
}
function Get-Posix([string]$winPath) {
  # what Git Bash makes of a Windows path: C:\AI\Gaea\x -> /c/AI/Gaea/x
  $p = $winPath.Replace('\', '/')
  if ($p -match '^([A-Za-z]):(.*)$') { return '/' + $matches[1].ToLower() + $matches[2] }
  return $p
}
function Find-GitBash {
  # git.exe may sit in cmd\ or mingw64\bin\; bash.exe is in the Git root's bin\.
  $dir = Split-Path -Parent (Get-Command git.exe -ErrorAction Stop).Source
  while ($dir -and -not (Test-Path (Join-Path $dir 'bin\bash.exe'))) {
    $next = Split-Path -Parent $dir
    if ($next -eq $dir) { $dir = $null; break }
    $dir = $next
  }
  if (-not $dir) { throw 'Git Bash (bash.exe) not found beside git.exe' }
  return (Join-Path $dir 'bin\bash.exe')
}
function Read-Token([string]$path) {
  if (-not (Test-Path -LiteralPath $path)) { throw "token file not found: $path (the wuDesk DDNS task writes it; or set direct.acmeTokenFile in home\mobile\channel.json)" }
  foreach ($l in (Get-Content -LiteralPath $path)) {
    if ($l -match '^\s*Token\s*=\s*(.+?)\s*$') { return $matches[1] }
  }
  throw "no Token line in $path"
}
function Get-PinnedFile([string]$which) {
  # @{ Path; Hash; Url } of one of the two pinned files
  if ($which -eq 'sh') { return @{ Path = $acmeSh; Hash = $acmeShHash; Url = $acmeBase + 'acme.sh' } }
  return @{ Path = $acmeDnsApi; Hash = $acmeDnsApiHash; Url = $acmeBase + 'dnsapi/dns_dynv6.sh' }
}
function Test-Pinned($spec) {
  return ((Test-Path -LiteralPath $spec.Path) -and ((Get-FileHash -LiteralPath $spec.Path -Algorithm SHA256).Hash -eq $spec.Hash))
}
function Ensure-Pinned($spec) {
  if (Test-Pinned $spec) { return }
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $spec.Path) | Out-Null
  $tmp = $spec.Path + '.download'
  # curl.exe rather than Invoke-WebRequest: it ignores the system proxy.
  & curl.exe -s -L -f -m 120 -o $tmp $spec.Url
  if ($LASTEXITCODE -ne 0) { Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue; throw "download failed: $($spec.Url)" }
  $hash = (Get-FileHash -LiteralPath $tmp -Algorithm SHA256).Hash
  if ($hash -ne $spec.Hash) {
    Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue
    throw "downloaded $($spec.Url), but its SHA256 is $hash (pinned: $($spec.Hash))"
  }
  Move-Item -Force -LiteralPath $tmp -Destination $spec.Path
  Write-Output ("installed " + (Split-Path -Leaf $spec.Path) + " $acmeVersion (SHA256 verified)")
}
function Ensure-AcmeSh {
  foreach ($which in @('sh', 'dnsapi')) { Ensure-Pinned (Get-PinnedFile $which) }
  Write-Output "acme.sh $acmeVersion present with its dynv6 provider (SHA256 verified)"
}
function Test-AcmeSh {
  return ((Test-Pinned (Get-PinnedFile 'sh')) -and (Test-Pinned (Get-PinnedFile 'dnsapi')))
}
function Invoke-Acme([string]$bash, [string[]]$arguments, [string]$token, [string]$logPath, [string]$curlHome) {
  # A real process with both streams captured: acme.sh writes progress to both,
  # and a redirected native call under ErrorActionPreference=Stop would turn
  # stderr into a terminating error.
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $bash
  $psi.Arguments = (($arguments | ForEach-Object { '"' + $_ + '"' }) -join ' ')
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.StandardOutputEncoding = [Text.Encoding]::UTF8
  $psi.StandardErrorEncoding = [Text.Encoding]::UTF8
  $psi.EnvironmentVariables['DYNV6_TOKEN'] = $token
  if ($curlHome) { $psi.EnvironmentVariables['CURL_HOME'] = $curlHome }
  $proc = [System.Diagnostics.Process]::Start($psi)
  $stdout = $proc.StandardOutput.ReadToEndAsync()
  $stderr = $proc.StandardError.ReadToEndAsync()
  $proc.WaitForExit()
  $text = $stdout.Result + $stderr.Result
  Add-Content -LiteralPath $logPath -Value $text -Encoding UTF8
  return @{ Code = $proc.ExitCode; Text = $text }
}
function Show-Acme($result) {
  $pem = $false
  foreach ($l in ($result.Text -split "`r?`n")) {
    $t = $l.Trim()
    if ($t -match '-----BEGIN CERTIFICATE-----') { $pem = $true; continue }
    if ($t -match '-----END CERTIFICATE-----') { $pem = $false; continue }
    if ($pem -or -not $t -or $t -match '\] (_debug|_debug2|_debug3)') { continue }
    Write-Output ('  acme.sh: ' + $t)
  }
}
function Install-RenewalTask {
  # Interactive task of the current user (no password, like everything else in
  # this launcher stack). It runs this script in -Cron mode, so the curl pins
  # are resolved fresh before acme.sh --cron.
  $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}" -Cron' -f (Join-Path $root 'scripts\setup-mobile-cert.ps1'))
  $trigger = New-ScheduledTaskTrigger -Daily -At '09:37'
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings `
    -Description 'Renews the Gaea V5 mobile direct-entry certificate (acme.sh, DNS-01) and reloads caddy.' -Force | Out-Null
  Write-Output "renewal task registered: $taskName (daily 09:37)"
}

$cfg = Read-Direct
$domain = [string]$cfg.direct.domain
$tokenFile = if ($cfg.direct.acmeTokenFile) { [string]$cfg.direct.acmeTokenFile } else { $defaultTokenFile }
$certFile = Join-Path $root $(if ($cfg.direct.cert) { [string]$cfg.direct.cert } else { 'home/mobile/acme/' + $domain + '.fullchain.cer' })
$keyFile = Join-Path $root $(if ($cfg.direct.key) { [string]$cfg.direct.key } else { 'home/mobile/acme/' + $domain + '.key' })
$caddyBin = Join-Path $root $(if ($cfg.direct.bin) { [string]$cfg.direct.bin } else { 'home\mobile\caddy\caddy.exe' })
$caddyConfig = Join-Path $root $(if ($cfg.direct.config) { [string]$cfg.direct.config } else { 'home\mobile\caddy\Caddyfile' })
$acmeLog = Join-Path $acmeDir 'acme.sh.log'

if ($Check) {
  Write-Output "== mobile direct certificate check ($domain, DNS-01 through dynv6, acme.sh) =="
  $shOk = Test-Pinned (Get-PinnedFile 'sh')
  $dnsOk = Test-Pinned (Get-PinnedFile 'dnsapi')
  Write-Output ("acme.sh: " + $(if ($shOk) { "$acmeVersion, SHA256 verified" } else { "MISSING or its SHA256 differs from the pinned one (rerun this script to install $acmeVersion)" }) +
    " | dynv6 provider: " + $(if ($dnsOk) { 'pinned file, SHA256 verified' } else { 'MISSING or its SHA256 differs (rerun this script)' }))
  Write-Output ("token file: " + $(if (Test-Path -LiteralPath $tokenFile) { 'present (not printed)' } else { "MISSING $tokenFile" }))
  $curlRc = Join-Path $acmeDir 'curl\.curlrc'
  Write-Output ("curl pins (as last written): " + $(if (Test-Path -LiteralPath $curlRc) { ((Get-Content -LiteralPath $curlRc) -join '; ') } else { 'none' }))
  if ((Test-Path -LiteralPath $certFile) -and (Test-Path -LiteralPath $keyFile)) {
    $cert = New-Object Security.Cryptography.X509Certificates.X509Certificate2($certFile)
    $left = [int]($cert.NotAfter - (Get-Date)).TotalDays
    Write-Output ("certificate files: present -- subject " + $cert.Subject + ', issuer ' + $cert.Issuer + ', expires ' + $cert.NotAfter.ToString('yyyy-MM-dd') + " ($left days left)")
    Write-Output ("  names in channel.json: cert=" + $(if ($cfg.direct.cert) { $cfg.direct.cert } else { '(default) ' + $certFile }) + " key=" + $(if ($cfg.direct.key) { $cfg.direct.key } else { '(default) ' + $keyFile }))
  } else {
    Write-Output ("certificate files: MISSING " + $certFile + " / " + $keyFile + "  (rerun this script to issue)")
  }
  $task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
  if ($task) {
    $info = $task | Get-ScheduledTaskInfo
    Write-Output ("renewal task: " + $task.State + ", last run " + $info.LastRunTime.ToString('yyyy-MM-dd HH:mm') + " (result " + $info.LastTaskResult + "), next run " + $info.NextRunTime.ToString('yyyy-MM-dd HH:mm'))
    Write-Output ("  action: " + $task.Actions[0].Execute + ' ' + $task.Actions[0].Arguments)
  } else {
    Write-Output "renewal task: absent (rerun this script to register it)"
  }
  if (Test-Path -LiteralPath $acmeLog) {
    $tail = @(Get-Content -LiteralPath $acmeLog -Tail 400 -Encoding UTF8 | Where-Object { $_ -match 'Renew|renew|Skip|error|Error|failed|Reload|Domains not changed|success' })
    if ($tail.Count -gt 0) { Write-Output 'acme.sh.log (last relevant lines):'; $tail | Select-Object -Last 6 | ForEach-Object { Write-Output ('  ' + $_.Trim()) } }
  }
  & (Join-Path $root 'scripts\setup-mobile-direct.ps1') -Check
  return
}

$bash = Find-GitBash
$posixHome = Get-Posix $acmeDir
$posixSh = Get-Posix $acmeSh
$common = @('--home', $posixHome, '--config-home', $posixHome, '--log', "$posixHome/acme.sh.log")
Ensure-AcmeSh
$pins = Set-CurlPins
Write-Output ("curl pins for acme.sh: " + $pins.Note)

if ($Cron) {
  # The daily task: acme.sh renews what is due and runs the saved reload itself.
  $token = ''
  try { $token = Read-Token $tokenFile } catch { }
  $result = Invoke-Acme $bash (@($posixSh, '--cron') + $common) $token (Join-Path $root 'home\logs\acme-cron.log') $pins.Home
  $last = @($result.Text -split "`r?`n" | Where-Object { $_.Trim() } | Select-Object -Last 1)
  Write-Output ((Get-Date -Format 'yyyy-MM-dd HH:mm') + ' acme.sh --cron exit ' + $result.Code + ' | ' + (($last -join ' ').Trim()))
  exit $result.Code
}

$token = Read-Token $tokenFile
$logPath = Join-Path $root ('home\logs\acme-{0}.log' -f (Get-Date -Format 'yyyyMMdd-HHmmss'))

if ($Renew -or -not ((Test-Path -LiteralPath $certFile) -and (Test-Path -LiteralPath $keyFile))) {
  if ($Renew) {
    Write-Output "renewing $domain ..."
    $arguments = @($posixSh, '--renew', '-d', $domain, '--ecc', '--force') + $common
  } else {
    # --server letsencrypt: acme.sh defaults to another CA. --keylength: 3.1.8
    # only recommends ec-384. --dnssleep: a fixed wait instead of acme.sh's own
    # propagation check (this machine's DNS is hijacked by a TUN adapter for
    # A/AAAA lookups).
    Write-Output "issuing $domain (DNS-01 through dynv6; about a minute) ..."
    $arguments = @($posixSh, '--issue', '--dns', 'dns_dynv6', '-d', $domain, '--server', 'letsencrypt', '--keylength', 'ec-384', '--dnssleep', '30') + $common
  }
  $result = Invoke-Acme $bash $arguments $token $logPath $pins.Home
  Show-Acme $result
  if ($result.Code -ne 0) { throw "acme.sh failed (exit $($result.Code)); full output: $logPath" }
}

# The files caddy serves, and what to do after every future renewal.
$reload = '{0} reload --config {1} --adapter caddyfile' -f (Get-Posix $caddyBin), (Get-Posix $caddyConfig)
$arguments = @($posixSh, '--install-cert', '-d', $domain, '--ecc', '--key-file', (Get-Posix $keyFile), '--fullchain-file', (Get-Posix $certFile), '--reloadcmd', $reload) + $common
$result = Invoke-Acme $bash $arguments $token $logPath $pins.Home
Show-Acme $result
if ($result.Code -ne 0) { throw "acme.sh --install-cert failed (exit $($result.Code)); full output: $logPath" }

if (-not $cfg.direct.cert -or -not $cfg.direct.key) {
  $cfg.direct | Add-Member -NotePropertyName cert -NotePropertyValue ('home/mobile/acme/' + $domain + '.fullchain.cer') -Force
  $cfg.direct | Add-Member -NotePropertyName key -NotePropertyValue ('home/mobile/acme/' + $domain + '.key') -Force
  # UTF-8 without BOM and the file's own newline style: node readers choke on a BOM.
  $raw = Get-Content -LiteralPath $channelFile -Raw -Encoding UTF8
  $eol = if ($raw -match "`r`n") { "`r`n" } else { "`n" }
  $text = ($cfg | ConvertTo-Json -Depth 10) -replace "`r?`n", $eol
  if ($raw.EndsWith("`n")) { $text += $eol }
  [IO.File]::WriteAllText($channelFile, $text, (New-Object Text.UTF8Encoding($false)))
  Write-Output "channel.json: direct.cert / direct.key now point at the files"
}
Install-RenewalTask
& (Join-Path $root 'scripts\setup-mobile-direct.ps1') -CaddyfileOnly
Write-Output "done. Check with: powershell -File scripts\setup-mobile-cert.ps1 -Check"
