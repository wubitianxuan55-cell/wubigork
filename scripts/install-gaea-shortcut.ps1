# Installs the desktop Gaea shortcut (this-machine install). ASCII only.
# Idempotent: re-running overwrites the same Gaea.lnk. Icon = runtime/gaea.ico
# (regenerate via scripts/make-gaea-ico.mjs if brand logo changes).

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$ico = Join-Path $root 'runtime\gaea.ico'
$launcher = Join-Path $root 'scripts\start-v5-app.ps1'
if (-not (Test-Path $ico)) { throw "icon missing: $ico (run node scripts/make-gaea-ico.mjs first)" }

$desktop = [Environment]::GetFolderPath('Desktop')
$shell = New-Object -ComObject WScript.Shell
$lnkPath = Join-Path $desktop 'Gaea.lnk'
$lnk = $shell.CreateShortcut($lnkPath)
$lnk.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$lnk.Arguments = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $launcher + '"'
$lnk.WorkingDirectory = $root
$lnk.IconLocation = "$ico,0"
$lnk.Description = 'Gaea V5'
$lnk.Save()
Write-Output "shortcut installed: $lnkPath"
