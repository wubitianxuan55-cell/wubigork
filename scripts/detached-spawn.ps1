# detached-spawn.ps1 -- start a process that outlives the caller (2026-12-28).
# Dot-sourced by start-v5-app.ps1 (host wrapper, natapp client, natapp watchdog,
# caddy all go through Start-Detached). ASCII only (ps1 BOM rule).
#
# Why this exists: Start-Process goes through ShellExecute, and the child inherits
# the caller's Windows Job. Launched from Explorer or a plain console there is no
# such job. But an agent host can run its shell commands inside a
# JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE job with breakaway disallowed (ZCode's Bash
# tool does exactly that, LimitFlags 0x2000): everything started from that shell --
# the 3094 host, its sidecars, the natapp watchdog -- dies silently the moment
# the app quits. No stderr, no event-log entry, no exit line. 2026-12-28 08:51:
# host and watchdog vanished together when ZCode restarted; the natapp / caddy
# processes that Explorer had started the day before were untouched.
#
# How: when the caller sits in such a job, the child is created through WMI
# (Win32_Process.Create). The spawn is performed by WmiPrvSE.exe, which is outside
# the job (measured: child reports LimitFlags 0x1800 -- breakaway allowed, no
# kill-on-close -- instead of the caller's 0x2000). WMI does not inherit this
# shell's environment, so the whole environment is handed over explicitly.
# Any failure falls back to Start-Process: the worst case is the old behaviour,
# never a launch that does not happen.
#
# Shape: Start-Detached -Exe <name or path> -Arguments '<one string>' [-WorkDir <dir>]
#          -> object with .Id, like Start-Process -PassThru. Window hidden.

function Test-KillOnJobClose {
  # True when this process belongs to a job that kills its members on job close.
  # False when there is no job or the job is benign (the common case).
  try {
    if (-not ('GaeaJobProbe' -as [type])) {
      Add-Type -ErrorAction Stop -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class GaeaJobProbe {
  [StructLayout(LayoutKind.Sequential)]
  public struct Basic {
    public long PerProcessUserTimeLimit, PerJobUserTimeLimit;
    public uint LimitFlags;
    public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
    public uint ActiveProcessLimit;
    public UIntPtr Affinity;
    public uint PriorityClass, SchedulingClass;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct IoCounters {
    public ulong ReadOperationCount, WriteOperationCount, OtherOperationCount;
    public ulong ReadTransferCount, WriteTransferCount, OtherTransferCount;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct Extended {
    public Basic BasicLimitInformation;
    public IoCounters IoInfo;
    public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
  }
  [DllImport("kernel32.dll", SetLastError = true)]
  private static extern bool QueryInformationJobObject(IntPtr hJob, int infoClass, out Extended info, int cb, out int returnLength);
  public static bool KillOnJobClose() {
    Extended info; int returned;
    if (!QueryInformationJobObject(IntPtr.Zero, 9, out info, Marshal.SizeOf(typeof(Extended)), out returned)) return false;
    return (info.BasicLimitInformation.LimitFlags & 0x2000) != 0;
  }
}
"@
    }
    return [GaeaJobProbe]::KillOnJobClose()
  } catch {
    return $false
  }
}

function Start-Detached {
  param(
    [Parameter(Mandatory = $true)][string]$Exe,
    [Parameter(Mandatory = $true)][AllowEmptyString()][string]$Arguments,
    [string]$WorkDir = (Get-Location).ProviderPath,
    # Window target (the desktop shell, a browser) starts shown; services stay hidden.
    [switch]$Visible,
    # Test hook: force the plain Start-Process path even inside a kill-on-close job.
    [switch]$NoWmi
  )
  # Resolve a bare name against this shell's PATH (WMI only sees the environment
  # it is handed, and an absolute path removes even that dependency).
  $exePath = if ($Exe -match '[\\/]') { $Exe } else { (Get-Command $Exe -ErrorAction Stop | Select-Object -First 1).Source }
  $inKillJob = (-not $NoWmi) -and (Test-KillOnJobClose)

  if ($inKillJob) {
    try {
      $envList = [string[]]@(Get-ChildItem env: | Where-Object { $_.Name -and $null -ne $_.Value } | ForEach-Object { $_.Name + '=' + $_.Value })
      $show = if ($Visible) { [uint16]1 } else { [uint16]0 }
      $startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -ErrorAction Stop -Property @{ ShowWindow = $show; EnvironmentVariables = $envList }
      $created = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -ErrorAction Stop -Arguments @{
        CommandLine = ('"{0}" {1}' -f $exePath, $Arguments)
        CurrentDirectory = $WorkDir
        ProcessStartupInformation = $startup
      }
      if ($created.ReturnValue -ne 0) { throw ('Win32_Process.Create returned ' + $created.ReturnValue) }
      # Status lines go to the host, never to the output stream: this function's
      # output IS its return value, and the launcher reads .Id off it.
      Write-Host ('detached spawn via WMI (this process sits in a kill-on-close job): pid ' + $created.ProcessId)
      return [pscustomobject]@{ Id = [int]$created.ProcessId }
    } catch {
      Write-Host ('detached spawn via WMI failed (' + $_.Exception.Message + '); falling back to Start-Process -- the child will share the launcher''s lifetime')
    }
  }
  $plain = @{ FilePath = $exePath; ArgumentList = $Arguments; WorkingDirectory = $WorkDir; PassThru = $true }
  if (-not $Visible) { $plain.WindowStyle = 'Hidden' }
  return (Start-Process @plain)
}
