param([int]$Watch = 0, [switch]$Names, [uint32]$TargetPid = 4, [int]$Top = 14, [switch]$NoDrivers)
# memory-look.ps1 -- read-only answer to "why is memory so high". Nothing here changes system state.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\memory-look.ps1
#       ... -Watch 30        per-second delta of the handle count of -TargetPid (the leak rate)
#       ... -Names           (elevated) sample the paths behind the file handles of -TargetPid
#       ... -NoDrivers       skip the list of running non-Microsoft kernel drivers
#
# Prints: physical memory split, kernel pool sizes and the biggest pool tags, processes by private
# bytes, processes by handle count (all handles and file handles only), running third-party drivers.
# How to read it (2026-12-22, when this was written): an app can only grow its own working set; a
# multi-GB non-paged pool, or millions of handles under the System process (pid 4), is a driver.
# Process count x handles tells who holds them; pool tags tell what kind of kernel object; the
# paths (-Names) tell which files and so which software -- unless a self-protection driver refuses
# OpenProcess on the System process (then it answers "failed, error 5" even when elevated).
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class MemLook {
  [DllImport("ntdll.dll")] static extern int NtQuerySystemInformation(int cls, IntPtr buf, int len, out int retLen);
  [DllImport("ntdll.dll")] static extern int NtQueryObject(IntPtr h, int cls, IntPtr buf, int len, out int retLen);
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool DuplicateHandle(IntPtr srcProc, IntPtr srcHandle, IntPtr dstProc, out IntPtr dstHandle, uint access, bool inherit, uint options);
  [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll")] static extern uint GetFileType(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern uint GetFinalPathNameByHandleW(IntPtr h, StringBuilder path, uint len, uint flags);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateFileW(string name, uint access, uint share, IntPtr sa, uint disp, uint flags, IntPtr tmpl);
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateEventW(IntPtr sa, bool manual, bool state, string name);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool OpenProcessToken(IntPtr proc, uint access, out IntPtr token);
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool LookupPrivilegeValueW(string system, string name, out long luid);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool AdjustTokenPrivileges(IntPtr token, bool disableAll, ref TokPriv newState, int len, IntPtr prev, IntPtr retLen);
  [StructLayout(LayoutKind.Sequential)] struct TokPriv { public uint Count; public uint LuidLow; public int LuidHigh; public uint Attributes; }

  public static List<string> Lines = new List<string>();
  static int lastStatus;

  // NtQuerySystemInformation with grow-and-retry. Returns a buffer the caller frees, or Zero.
  static IntPtr Query(int cls, int startLen) {
    int len = startLen, ret, st;
    for (int i = 0; i < 20; i++) {
      IntPtr buf = Marshal.AllocHGlobal(len);
      st = NtQuerySystemInformation(cls, buf, len, out ret);
      if (st == 0) return buf;
      Marshal.FreeHGlobal(buf);
      if (st != unchecked((int)0xC0000004)) { lastStatus = st; return IntPtr.Zero; }
      len = ret + (1 << 20);
    }
    lastStatus = -1;
    return IntPtr.Zero;
  }
  static string Gb(long bytes) { return (bytes / 1073741824.0).ToString("N2"); }
  static string PName(uint pid) {
    if (pid == 0) return "(pid 0)";
    if (pid == 4) return "System";
    try { return System.Diagnostics.Process.GetProcessById((int)pid).ProcessName; }
    catch { return "?"; }
  }
  static void Inc(Dictionary<uint, long> d, uint k) { long c; d.TryGetValue(k, out c); d[k] = c + 1; }

  // Kernel pool per tag (class 22 = SystemPoolTagInformation). Entry: tag[4], PagedAllocs, PagedFrees,
  // PagedUsed, NonPagedAllocs, NonPagedFrees, NonPagedUsed; 40 bytes on x64, first entry at offset 8.
  public static void PoolTags(int top) {
    IntPtr buf = Query(22, 1 << 18);
    if (buf == IntPtr.Zero) { Lines.Add("  pool tag query failed, NTSTATUS 0x" + lastStatus.ToString("X8")); return; }
    int count = Marshal.ReadInt32(buf, 0);
    long baseAddr = buf.ToInt64();
    List<object[]> rows = new List<object[]>();
    long tp = 0, tn = 0;
    for (int i = 0; i < count; i++) {
      IntPtr e = new IntPtr(baseAddr + 8 + 40L * i);
      byte[] tb = new byte[4];
      Marshal.Copy(e, tb, 0, 4);
      StringBuilder sb = new StringBuilder();
      for (int k = 0; k < 4; k++) sb.Append((tb[k] >= 32 && tb[k] < 127) ? (char)tb[k] : '.');
      long pu = Marshal.ReadInt64(e, 16), nu = Marshal.ReadInt64(e, 32);
      tp += pu; tn += nu;
      rows.Add(new object[] { sb.ToString(), pu, nu, Marshal.ReadInt32(e, 4) - Marshal.ReadInt32(e, 8), Marshal.ReadInt32(e, 24) - Marshal.ReadInt32(e, 28) });
    }
    Marshal.FreeHGlobal(buf);
    Lines.Add("--- kernel pool tags: " + count + " tags, paged " + Gb(tp) + " GB, non-paged " + Gb(tn) + " GB (outstanding = allocs - frees)");
    List<object[]> byN = new List<object[]>(rows); byN.Sort(delegate(object[] x, object[] y) { return ((long)y[2]).CompareTo((long)x[2]); });
    List<object[]> byP = new List<object[]>(rows); byP.Sort(delegate(object[] x, object[] y) { return ((long)y[1]).CompareTo((long)x[1]); });
    for (int i = 0; i < top && i < byN.Count; i++) Lines.Add("  non-paged " + Gb((long)byN[i][2]).PadLeft(7) + " GB  outstanding " + ((int)byN[i][4]).ToString().PadLeft(11) + "  tag " + byN[i][0]);
    for (int i = 0; i < top && i < byP.Count; i++) Lines.Add("  paged     " + Gb((long)byP[i][1]).PadLeft(7) + " GB  outstanding " + ((int)byP[i][3]).ToString().PadLeft(11) + "  tag " + byP[i][0]);
  }

  // Handle table (class 64 = SystemExtendedHandleInformation), x64 entry: Object, Pid, Handle, Access,
  // BackTraceIndex, TypeIndex, Attributes, Reserved = 40 bytes; first entry at offset 16.
  // The type index of "File" is learned from a file/directory handle this process opens itself.
  public static void Handles(int top, bool withNames, uint targetPid) {
    if (IntPtr.Size != 8) { Lines.Add("  handle table scan is x64 only"); return; }
    IntPtr pf = CreateFileW(@"C:\Windows\win.ini", 0x80000000, 7, IntPtr.Zero, 3, 0, IntPtr.Zero);
    IntPtr pd = CreateFileW(@"C:\Windows", 0x80000000, 7, IntPtr.Zero, 3, 0x02000000, IntPtr.Zero);
    int me = System.Diagnostics.Process.GetCurrentProcess().Id;
    long fl = pf.ToInt64(), dl = pd.ToInt64();
    IntPtr buf = Query(64, 1 << 24);
    if (buf == IntPtr.Zero) { Lines.Add("  handle table query failed, NTSTATUS 0x" + lastStatus.ToString("X8")); CloseHandle(pf); CloseHandle(pd); return; }
    int count = (int)Marshal.ReadInt64(buf, 0);
    int bytes = 16 + 40 * count;
    byte[] data = new byte[bytes];
    Marshal.Copy(buf, data, 0, bytes);
    Marshal.FreeHGlobal(buf);
    int fileIdx = 0;
    Dictionary<uint, long> all = new Dictionary<uint, long>();
    for (int i = 0; i < count; i++) {
      int o = 16 + 40 * i;
      uint p = (uint)BitConverter.ToUInt64(data, o + 8);
      Inc(all, p);
      if (p == me) {
        long hv = BitConverter.ToInt64(data, o + 16);
        if (hv == fl || hv == dl) fileIdx = BitConverter.ToUInt16(data, o + 30);
      }
    }
    CloseHandle(pf); CloseHandle(pd);
    Dictionary<uint, long> file = new Dictionary<uint, long>();
    Dictionary<long, uint> access = new Dictionary<long, uint>();
    Dictionary<uint, long> masks = new Dictionary<uint, long>();
    List<long> target = new List<long>();
    long fileTotal = 0;
    for (int i = 0; i < count; i++) {
      int o = 16 + 40 * i;
      ushort t = BitConverter.ToUInt16(data, o + 30);
      if (t != fileIdx) continue;
      uint p = (uint)BitConverter.ToUInt64(data, o + 8);
      long hv = BitConverter.ToInt64(data, o + 16);
      uint a = (uint)BitConverter.ToUInt32(data, o + 24);
      Inc(file, p);
      fileTotal++;
      if (p == targetPid) { target.Add(hv); access[hv] = a; Inc(masks, a); }
    }
    Lines.Add("--- handle table: " + count + " entries; file-type handles " + fileTotal + " (type index " + fileIdx + ")");
    List<KeyValuePair<uint, long>> la = new List<KeyValuePair<uint, long>>(all); la.Sort(delegate(KeyValuePair<uint, long> x, KeyValuePair<uint, long> y) { return y.Value.CompareTo(x.Value); });
    List<KeyValuePair<uint, long>> lf = new List<KeyValuePair<uint, long>>(file); lf.Sort(delegate(KeyValuePair<uint, long> x, KeyValuePair<uint, long> y) { return y.Value.CompareTo(x.Value); });
    for (int i = 0; i < top && i < la.Count; i++) Lines.Add("  all  handles " + la[i].Value.ToString().PadLeft(10) + "  pid " + la[i].Key.ToString().PadLeft(7) + "  " + PName(la[i].Key));
    for (int i = 0; i < top && i < lf.Count; i++) Lines.Add("  file handles " + lf[i].Value.ToString().PadLeft(10) + "  pid " + lf[i].Key.ToString().PadLeft(7) + "  " + PName(lf[i].Key));
    if (masks.Count > 0) {
      List<KeyValuePair<uint, long>> lm = new List<KeyValuePair<uint, long>>(masks); lm.Sort(delegate(KeyValuePair<uint, long> x, KeyValuePair<uint, long> y) { return y.Value.CompareTo(x.Value); });
      StringBuilder sb = new StringBuilder("  pid " + targetPid + " file handles by access mask:");
      for (int i = 0; i < 5 && i < lm.Count; i++) sb.Append(" 0x" + lm[i].Key.ToString("X8") + " x" + lm[i].Value);
      Lines.Add(sb.ToString());
    }
    if (!withNames || target.Count == 0) return;
    IntPtr tok;
    bool dbg = false;
    if (OpenProcessToken(GetCurrentProcess(), 0x0028, out tok)) {
      TokPriv tp = new TokPriv(); long luid;
      LookupPrivilegeValueW(null, "SeDebugPrivilege", out luid);
      tp.Count = 1; tp.LuidLow = (uint)(luid & 0xffffffff); tp.LuidHigh = (int)(luid >> 32); tp.Attributes = 2;
      dbg = AdjustTokenPrivileges(tok, false, ref tp, 0, IntPtr.Zero, IntPtr.Zero) && Marshal.GetLastWin32Error() == 0;
      CloseHandle(tok);
    }
    IntPtr proc = OpenProcess(0x0040, false, targetPid);
    Lines.Add("  -Names: SeDebugPrivilege " + (dbg ? "on" : "off") + "; OpenProcess(pid " + targetPid + ", DUP_HANDLE) " + (proc != IntPtr.Zero ? "ok" : "FAILED, error " + Marshal.GetLastWin32Error() + " (not elevated, or a self-protection driver is refusing)"));
    if (proc == IntPtr.Zero) return;
    target.Sort();
    List<long> picks = new List<long>();
    for (int i = 0; i < 40 && target.Count > 0; i++) picks.Add(target[(int)((long)i * target.Count / 40)]);
    for (int i = Math.Max(0, target.Count - 20); i < target.Count; i++) picks.Add(target[i]);
    foreach (long hv in picks) {
      IntPtr dup;
      if (!DuplicateHandle(proc, (IntPtr)hv, GetCurrentProcess(), out dup, 0, false, 2)) { Lines.Add("    0x" + hv.ToString("X") + "  duplicate failed, error " + Marshal.GetLastWin32Error()); continue; }
      uint ft = GetFileType(dup);
      string name;
      if (ft == 1) {
        StringBuilder sb = new StringBuilder(4096);
        uint n = GetFinalPathNameByHandleW(dup, sb, 4096, 0);
        name = (n > 0 && n < 4096) ? sb.ToString() : "(final path failed, error " + Marshal.GetLastWin32Error() + ")";
      } else {
        // NtQueryObject can block on a pipe someone is reading from, so ask on a throwaway thread.
        string res = null;
        System.Threading.Thread th = new System.Threading.Thread(delegate() { try { res = QueryName(dup); } catch (Exception e) { res = "(error " + e.Message + ")"; } });
        th.IsBackground = true; th.Start();
        name = th.Join(1500) ? res : "(name query timed out)";
      }
      uint a; access.TryGetValue(hv, out a);
      Lines.Add("    0x" + hv.ToString("X") + "  access 0x" + a.ToString("X8") + "  " + name);
      CloseHandle(dup);
    }
    CloseHandle(proc);
  }
  static string ReadUniString(IntPtr p) {
    ushort len = (ushort)Marshal.ReadInt16(p, 0);
    IntPtr sp = Marshal.ReadIntPtr(p, 8);
    if (sp == IntPtr.Zero || len == 0) return "";
    return Marshal.PtrToStringUni(sp, len / 2);
  }
  static string QueryName(IntPtr h) {
    IntPtr buf = Marshal.AllocHGlobal(8192);
    try {
      int ret;
      int st = NtQueryObject(h, 1, buf, 8192, out ret);
      if (st != 0) return "(NTSTATUS 0x" + st.ToString("X8") + ")";
      return ReadUniString(buf);
    } finally { Marshal.FreeHGlobal(buf); }
  }
}
'@

$os = Get-CimInstance Win32_OperatingSystem
$m = Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory
$total = $os.TotalVisibleMemorySize / 1MB
$avail = $os.FreePhysicalMemory / 1MB
'=== memory-look  {0:yyyy-MM-dd HH:mm:ss}  (uptime {1:dd\.hh\:mm} since {2:MM-dd HH:mm})' -f (Get-Date), ((Get-Date) - $os.LastBootUpTime), $os.LastBootUpTime
'in use {0:N1} GB of {1:N1} GB (available {2:N1} GB) | committed {3:N1} GB / limit {4:N1} GB' -f ($total - $avail), $total, $avail, ($m.CommittedBytes/1GB), ($m.CommitLimit/1GB)
'kernel: pool non-paged {0:N1} GB | pool paged {1:N1} GB committed, {2:N1} GB resident | system cache {3:N1} GB | standby {4:N1} GB' -f ($m.PoolNonpagedBytes/1GB), ($m.PoolPagedBytes/1GB), ($m.PoolPagedResidentBytes/1GB), ($m.SystemCacheResidentBytes/1GB), (($m.StandbyCacheReserveBytes+$m.StandbyCacheNormalPriorityBytes+$m.StandbyCacheCoreBytes)/1GB)
'--- processes by private bytes (grouped by name; top ' + $Top + ')'
$procs = Get-CimInstance Win32_Process
$procs | Group-Object Name | ForEach-Object {
  [pscustomobject]@{ Name = $_.Name; Count = $_.Count; Ws = (($_.Group | Measure-Object WorkingSetSize -Sum).Sum); Priv = (($_.Group | Measure-Object PrivatePageCount -Sum).Sum) }
} | Sort-Object Priv -Descending | Select-Object -First $Top | ForEach-Object { '  {0,-28} x{1,-3} working set {2,6:N2} GB   private {3,6:N2} GB' -f $_.Name, $_.Count, ($_.Ws/1GB), ($_.Priv/1GB) }
'  (all processes: working set {0:N1} GB, private {1:N1} GB)' -f ((($procs | Measure-Object WorkingSetSize -Sum).Sum)/1GB), ((($procs | Measure-Object PrivatePageCount -Sum).Sum)/1GB)
[MemLook]::PoolTags($Top)
[MemLook]::Handles($Top, [bool]$Names, $TargetPid)
if (-not $NoDrivers) {
  '--- running kernel drivers not from Microsoft (the only code that can grow kernel pools / System handles)'
  Get-CimInstance Win32_SystemDriver | Where-Object State -eq 'Running' | ForEach-Object {
    $path = ([string]$_.PathName) -replace '^\\\?\?\\', ''
    $company = ''
    $desc = ''
    if ($path -and (Test-Path $path -ErrorAction SilentlyContinue)) { $vi = (Get-Item $path).VersionInfo; $company = [string]$vi.CompanyName; $desc = [string]$vi.FileDescription }
    if ($company -notmatch 'Microsoft') { '  {0,-18} {1,-30} {2}' -f $_.Name, $company, $desc }
  } | Sort-Object
}
[MemLook]::Lines
if ($Watch -gt 0) {
  $t = Get-Process -Id $TargetPid -ErrorAction SilentlyContinue
  if ($t) {
    $prev = $t.Handles
    $series = @()
    for ($i = 0; $i -lt $Watch; $i++) { Start-Sleep -Seconds 1; $cur = (Get-Process -Id $TargetPid).Handles; $series += ($cur - $prev); $prev = $cur }
    '--- -Watch {0}: pid {1} ({2}) handle delta per second: {3}' -f $Watch, $TargetPid, $t.ProcessName, ($series -join ' ')
  } else { 'pid ' + $TargetPid + ' not found' }
}
[Environment]::Exit(0)
