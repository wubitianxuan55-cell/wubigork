# host-maintenance.ps1 -- maintenance hold for the Gaea web host (2026-12-28). ASCII only.
# Why: the desktop shell (0.2.3, tools\gaea-desktop-shell\src\host-watch.js) probes the host
# every 15 s while its page is in place and, after about 45 s of no answer, hands off to
# scripts\start-v5-app.ps1 to bring the host back. Any deliberate host downtime longer than
# that (a DSH base upgrade, a storage repair) would be cut short by a launcher that boots
# whatever is half-switched on disk. The hold is one file: while
#   <root>\home\run\host-maintenance.lock
# exists, the launcher exits 3 before probing or spawning anything (no host start, no
# watchdogs, no window). The host itself never reads it, so a forgotten lock only blocks the
# launcher; the refusal line prints the lock path and its reason.
#   powershell -File scripts\host-maintenance.ps1 -HoldSet -HoldReason "DSH upgrade"   create
#   powershell -File scripts\host-maintenance.ps1 -HoldClear                          remove
#   powershell -File scripts\host-maintenance.ps1                                    status (3 = held)
# This file is dot-sourced by start-v5-app.ps1, and PowerShell variables are scope-shared
# and case-insensitive: every name here is Hold-prefixed so nothing clobbers the launcher's
# own $root / $port / $url (a plain -Root parameter dot-sourced with no argument blanked
# the launcher's $root -- caught by scripts/host-smoke/host-maintenance.test.mjs).
param(
  [switch]$HoldSet,
  [switch]$HoldClear,
  [string]$HoldReason = '',
  [string]$HoldRoot = ''
)
$ErrorActionPreference = 'Stop'
$script:MaintenanceHoldRoot = if ($HoldRoot) { $HoldRoot } else { Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path) }

# The hold record for a root: $null when free; otherwise @{ Path; Reason } (Reason = first
# line of the lock file, '' when empty). Only a regular file counts. The path is built by
# string concatenation on purpose: Join-Path resolves providers and throws for a root on a
# drive that does not exist, and this check must never be the thing that stops the launcher.
function Get-HostMaintenanceHoldAt([string]$holdAtRoot) {
  $lock = ([string]$holdAtRoot).TrimEnd('\', '/') + '\home\run\host-maintenance.lock'
  if (-not (Test-Path -LiteralPath $lock -PathType Leaf -ErrorAction SilentlyContinue)) { return $null }
  $reason = ''
  try {
    $first = Get-Content -LiteralPath $lock -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($null -ne $first) { $reason = ([string]$first).Trim() }
  } catch { $reason = '' }
  return @{ Path = $lock; Reason = $reason }
}
function Get-HostMaintenanceHold { return (Get-HostMaintenanceHoldAt $script:MaintenanceHoldRoot) }

# Dot-sourced by the launcher: only the functions above are exported, nothing runs here.
if ($MyInvocation.InvocationName -ne '.') {
  if ($HoldSet -and $HoldClear) { [Console]::Error.WriteLine('use either -HoldSet or -HoldClear, not both'); exit 2 }
  $holdRunDir = Join-Path $script:MaintenanceHoldRoot 'home\run'
  $holdLock = Join-Path $holdRunDir 'host-maintenance.lock'
  if ($HoldSet) {
    if (-not (Test-Path -LiteralPath $holdRunDir)) { New-Item -ItemType Directory -Path $holdRunDir -Force | Out-Null }
    $holdStamp = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    Set-Content -LiteralPath $holdLock -Value @($HoldReason, ('set ' + $holdStamp)) -Encoding UTF8
    Write-Output ('host start held: ' + $holdLock + $(if ($HoldReason) { ' (' + $HoldReason + ')' } else { '' }))
    exit 3
  }
  if ($HoldClear) {
    $hold = Get-HostMaintenanceHoldAt $script:MaintenanceHoldRoot
    if ($hold) { Remove-Item -LiteralPath $hold.Path -Force; Write-Output ('hold cleared: ' + $hold.Path) }
    else { Write-Output 'no hold to clear' }
    exit 0
  }
  $hold = Get-HostMaintenanceHoldAt $script:MaintenanceHoldRoot
  if ($hold) {
    Write-Output ('host start held: ' + $hold.Path + $(if ($hold.Reason) { ' (' + $hold.Reason + ')' } else { '' }) + ' -- clear with: powershell -File scripts\host-maintenance.ps1 -HoldClear')
    exit 3
  }
  Write-Output 'no maintenance hold'
  exit 0
}
