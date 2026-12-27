# Native-window probe for the Gaea desktop shell (ASCII only).
#
# Why: when the workstation is locked or behind a remote privacy screen, screen captures return
# only the wallpaper and UI Automation cannot reach Electron's windows. EnumWindows still sees
# them. Use this to confirm that the first-close confirmation (#32770, TaskDialog) is really
# showing, and to press its default button ("hide to tray") by posting Enter to the dialog.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\desktop-shell-windows.ps1 -List
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\desktop-shell-windows.ps1 -List -DialogEnter
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\desktop-shell-windows.ps1 -List -DialogClose
#
# -List         list every top-level window of the running shell (class / visible / owner / rect)
# -DialogEnter  post Enter to the shell's #32770 dialog  = click its default button
# -DialogClose  post WM_CLOSE to that dialog             = cancel (window stays visible)
param(
  [switch]$List,
  [switch]$DialogEnter,
  [switch]$DialogClose
)
$ErrorActionPreference = 'Stop'
Add-Type @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class GaeaShellWindows {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder sb, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  static bool IsDialog(IntPtr h) { var c = new StringBuilder(128); GetClassName(h, c, 128); return c.ToString() == "#32770"; }
  public static List<string> List(uint pid) {
    var r = new List<string>();
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      if (p == pid) {
        var c = new StringBuilder(128); GetClassName(h, c, 128);
        RECT rc; GetWindowRect(h, out rc);
        r.Add(h.ToInt64() + " class=" + c + " visible=" + IsWindowVisible(h) + " owner=" + GetWindow(h, 4).ToInt64() + " rect=" + rc.Left + "," + rc.Top + "," + rc.Right + "," + rc.Bottom);
      }
      return true;
    }, IntPtr.Zero);
    return r;
  }
  public static int Dialog(uint pid, int action) {
    int n = 0;
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      if (p == pid && IsDialog(h)) {
        if (action == 1) { PostMessage(h, 0x0100, new IntPtr(0x0D), new IntPtr(1)); PostMessage(h, 0x0101, new IntPtr(0x0D), new IntPtr(unchecked((int)0xC0000001))); }
        else { PostMessage(h, 0x0010, IntPtr.Zero, IntPtr.Zero); }
        n++;
      }
      return true;
    }, IntPtr.Zero);
    return n;
  }
}
"@
$shells = @(Get-Process Gaea -ErrorAction SilentlyContinue)
if ($shells.Count -eq 0) { Write-Output 'NO_SHELL: the desktop shell is not running'; exit 1 }
# The shell owns one top-level app window; children (gpu / renderer / utility) never own windows.
$mains = @($shells | Where-Object { $_.MainWindowHandle -ne 0 })
if ($mains.Count -eq 0) { $mains = @($shells[0]) }
foreach ($main in $mains) {
  if ($List) { [GaeaShellWindows]::List([uint32]$main.Id) | ForEach-Object { Write-Output $_ } }
  if ($DialogEnter) { Write-Output ('ENTER posted to dialogs: ' + [GaeaShellWindows]::Dialog([uint32]$main.Id, 1)) }
  if ($DialogClose) { Write-Output ('WM_CLOSE posted to dialogs: ' + [GaeaShellWindows]::Dialog([uint32]$main.Id, 2)) }
}
if (-not ($List -or $DialogEnter -or $DialogClose)) { Write-Output 'usage: -List [-DialogEnter | -DialogClose]' }
