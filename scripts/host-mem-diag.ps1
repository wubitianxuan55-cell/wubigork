# host-mem-diag.ps1 — 3094 内存排障量具（只读，不改任何状态）
# 来源：2027-01-01「内存占用越来越多」取证批——当时在 work\ 下摸出来的五个临时脚本合并固化。
# 用法：
#   host-mem-diag.ps1                 # 快照：总览 + 按名聚合 + Top 进程 + 引擎/旁车/孤儿核查
#   host-mem-diag.ps1 -History 7      # 最近 N 天系统级内存耗尽记录（2004 事件带元凶名单）
#   host-mem-diag.ps1 -Sample 20      # 每 60 秒采宿主/壳主进程内存，写 work\mem-trend-<date>.csv
# 排障口径：先 -History 看有没有真实耗尽（2004 带元凶名单），再 -Snapshot 看当下谁在占，
#           疑似泄漏才 -Sample 看趋势（V8 懒回收的正常形态=锯齿，涨上去会收回；单调爬不回=真泄漏）。
param(
    [int]$HistoryDays = 0,
    [int]$SampleMinutes = 0,
    [switch]$Snapshot
)
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Find-DshHostPid {
    # 宿主 = node 跑 dsh/lib/bin.js web（不硬编码 pid）
    $p = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'dsh.lib.bin\.js.*web' } | Select-Object -First 1
    if ($p) { $p.ProcessId } else { $null }
}

function Find-ShellMainPid {
    # 桌面壳主进程 = Gaea.exe 不带 --type 的那个
    $p = Get-CimInstance Win32_Process -Filter "Name='Gaea.exe'" | Where-Object { $_.CommandLine -notmatch '--type=' } | Select-Object -First 1
    if ($p) { $p.ProcessId } else { $null }
}

if ($HistoryDays -gt 0) {
    "== Resource-Exhaustion-Detector service start/stop + low-VM notifications, last $HistoryDays day(s) =="
    Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-Resource-Exhaustion-Detector/Operational'; StartTime=(Get-Date).AddDays(-$HistoryDays)} | ForEach-Object {
        $what = switch ($_.Id) { 1001 {'detector started (memory pressure around this time)'} 1002 {'detector stopped (idle timeout)'} 1003 {'LOW VIRTUAL MEMORY notification'} default {''} }
        "{0}  id={1}  {2}" -f $_.TimeCreated, $_.Id, $what
    }
    ""
    "== Event 2004 (named top consumers) =="
    $ev = Get-WinEvent -FilterHashtable @{LogName='System'; ProviderName='Microsoft-Windows-Resource-Exhaustion-Detector'; StartTime=(Get-Date).AddDays(-$HistoryDays)}
    if (-not $ev) { "(none)" }
    foreach ($e in $ev) { "{0}`n  {1}" -f $e.TimeCreated, ($e.Message -split "`r?`n" | Where-Object { $_ -match 'consumed the most' } | ForEach-Object { $_.Trim() }) }
    exit 0
}

if ($SampleMinutes -gt 0) {
    $csv = "C:\AI\Gaea\work\mem-trend-$(Get-Date -Format 'yyyyMMdd-HHmm').csv"
    $hostPid = Find-DshHostPid
    $shellPid = Find-ShellMainPid
    "host pid=$hostPid, shell main pid=$shellPid, writing $csv"
    "time,host_ws_mb,host_priv_mb,shell_main_ws_mb,commit_gb,free_gb" | Out-File -Encoding ascii $csv
    1..$SampleMinutes | ForEach-Object {
        $h = Get-Process -Id $hostPid -ErrorAction SilentlyContinue
        $g = Get-Process -Id $shellPid -ErrorAction SilentlyContinue
        $perf = Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory
        $os = Get-CimInstance Win32_OperatingSystem
        "{0},{1},{2},{3},{4:N1},{5:N1}" -f (Get-Date -Format 'HH:mm:ss'), [math]::Round($h.WS/1MB), [math]::Round($h.PrivateMemorySize64/1MB), [math]::Round($g.WS/1MB), ($perf.CommittedBytes/1GB), ($os.FreePhysicalMemory/1MB) | Out-File -Append -Encoding ascii $csv
        Start-Sleep -Seconds 60
    }
    "done -> $csv"
    exit 0
}

# 默认 / -Snapshot
$os = Get-CimInstance Win32_OperatingSystem
"== Physical =="
"Free {0:N1} GB / Total {1:N1} GB" -f ($os.FreePhysicalMemory/1MB), ($os.TotalVisibleMemorySize/1MB)
$perf = Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory
"Committed {0:N1} GB / Limit {1:N1} GB" -f ($perf.CommittedBytes/1GB), ($perf.CommitLimit/1GB)
"Host pid: $(Find-DshHostPid)   Shell main pid: $(Find-ShellMainPid)"
""
$procs = Get-CimInstance Win32_Process
"== Grouped by name (Top 15 by total WS) =="
$procs | Group-Object Name | ForEach-Object { [pscustomobject]@{ Name=$_.Name; Count=$_.Count; WS_MB=[math]::Round(($_.Group | Measure-Object WorkingSetSize -Sum).Sum/1MB) } } | Sort-Object WS_MB -Descending | Select-Object -First 15 | Format-Table -AutoSize | Out-String -Width 120
""
"== Engines / sidecars / python (parent liveness check) =="
$ids = @{}
foreach ($p in $procs) { $ids[[uint32]$p.ProcessId] = $p }
foreach ($p in ($procs | Where-Object {
    ($_.ExecutablePath -and $_.ExecutablePath -match 'Gaea\\runtime\\bin') -or
    ($_.Name -match '^(python|soffice|llama|qwenox|breeze|dsh-|cost|proposal|wenxue|gis)') })) {
  $par = $ids[[uint32]$p.ParentProcessId]
  $pname = if ($par) { $par.Name } else { 'ORPHAN (parent gone)' }
  "{0,-28} pid={1,-6} ws={2,6}MB  ppid={3,-6} parent={4}" -f $p.Name, $p.ProcessId, [math]::Round($p.WorkingSetSize/1MB), $p.ParentProcessId, $pname
}
""
"== Top 25 by WS =="
$procs | Sort-Object WorkingSetSize -Descending | Select-Object -First 25 | ForEach-Object {
  $cmd = $_.CommandLine
  if ($cmd -and $cmd.Length -gt 120) { $cmd = $cmd.Substring(0,120) }
  $start = if ($_.CreationDate) { $_.CreationDate.ToString('MM-dd HH:mm') } else { '?' }
  [pscustomobject]@{ WS_MB=[math]::Round($_.WorkingSetSize/1MB); PID=$_.ProcessId; PPID=$_.ParentProcessId; Start=$start; Name=$_.Name; Cmd=$cmd }
} | Format-Table -AutoSize | Out-String -Width 220
