# Installs the Gaea desktop-client shortcuts on this machine: Desktop\Gaea.lnk and
# Start Menu\Programs\Gaea.lnk, both pointing at runtime\desktop-shell\Gaea.exe and both stamped
# with the AppUserModelID that Windows needs to attribute the app's notifications.
# The job is handed to the shell itself (Gaea.exe --install-shortcuts): only the running shell can
# stamp that id (Electron's shell.writeShortcutLink). The shell also retires the old web-era
# shortcut that pointed at the PowerShell launcher, and rewrites its own shortcuts if it moved.
#   powershell -File scripts\install-gaea-shortcut.ps1          create / repair
#   powershell -File scripts\install-gaea-shortcut.ps1 -Force   rewrite both
# The packaged shell does the same automatically on first launch (production user data only),
# so this script is for repairing by hand. ASCII only.

param([switch]$Force)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$exe = Join-Path $root 'runtime\desktop-shell\Gaea.exe'
if (-not (Test-Path $exe)) { throw "desktop shell not built: $exe (run node tools/gaea-desktop-shell/build.mjs first)" }

$shellArgs = @('--install-shortcuts')
if ($Force) { $shellArgs += '--force' }
$process = Start-Process -FilePath $exe -ArgumentList $shellArgs -Wait -PassThru
if ($process.ExitCode -ne 0) { throw ("Gaea.exe --install-shortcuts failed with exit code " + $process.ExitCode + "; see home\logs\desktop-shell.log") }

# Report what is on disk now (target + icon + app id of each).
$wsh = New-Object -ComObject WScript.Shell
$shApp = New-Object -ComObject Shell.Application
$programs = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
foreach ($dir in @([Environment]::GetFolderPath('Desktop'), $programs)) {
  $path = Join-Path $dir 'Gaea.lnk'
  if (-not (Test-Path $path)) { throw "shortcut missing after install: $path" }
  $lnk = $wsh.CreateShortcut($path)
  $item = $shApp.Namespace($dir).ParseName('Gaea.lnk')
  $aumid = $item.ExtendedProperty('System.AppUserModel.ID')
  Write-Output ("{0} -> {1} | icon={2} | app id={3}" -f $path, $lnk.TargetPath, $lnk.IconLocation, $aumid)
}
