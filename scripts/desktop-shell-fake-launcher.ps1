# Fake launcher for the desktop shell's cold-start verification (ASCII only).
#
# Behaves like scripts\start-v5-app.ps1 -NoOpen from the shell's point of view: prints some
# noise, takes a few seconds (cold-boot feel), then ONE line GAEA_URL=<url>. The URL is the real
# handoff line from home\run\web-url.txt, so the shell ends up on the real page -- while the
# real launcher and the real host are never touched.
#
#   node scripts\desktop-shell-probe.mjs launch --no-url --cold scripts\desktop-shell-fake-launcher.ps1
#   set GAEA_ROOT=<an empty dir>          -> the quick path finds no handoff file -> the launcher path runs
#   set FAKE_LAUNCHER_FAIL_ONCE=1         -> the first call exits 1 (failed page), the next one succeeds
param([switch]$NoOpen)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$handoff = Join-Path $root 'home\run\web-url.txt'
$marker = Join-Path $env:TEMP 'gaea-desktop-shell-fake-launcher-failed-once.marker'
Write-Output 'fake launcher: mobile trusted hosts: 192.0.2.10'
Write-Output 'fake launcher: waiting for the host to come up'
Start-Sleep -Seconds 5
if ($env:FAKE_LAUNCHER_FAIL_ONCE -eq '1' -and -not (Test-Path $marker)) {
  Set-Content -Path $marker -Value 'failed once'
  [Console]::Error.WriteLine('Gaea V5 did not come up on 3094 within its budget (fake launcher)')
  exit 1
}
$url = Get-Content $handoff | Where-Object { $_ -match 'token=' } | Select-Object -Last 1
if (-not $url) { [Console]::Error.WriteLine('fake launcher: no handoff url'); exit 1 }
Write-Output ('GAEA_URL=' + $url.Trim())
