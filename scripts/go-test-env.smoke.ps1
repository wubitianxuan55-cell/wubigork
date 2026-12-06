# go-test-env.ps1 冒烟：dot-source → 切环境 → 核对四个面 → 还原。
# 用法：powershell -NoProfile -ExecutionPolicy Bypass -File scripts\go-test-env.smoke.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

$parseErrors = $null
$tokens = $null
foreach ($f in 'go-test-env.ps1', 'ci.ps1', 'test-related.ps1') {
    [void][System.Management.Automation.Language.Parser]::ParseFile((Join-Path $root "scripts\$f"), [ref]$tokens, [ref]$parseErrors)
    if ($parseErrors.Count -gt 0) { throw "$f 语法错：$($parseErrors | Out-String)" }
    Write-Host "[smoke] $f 语法 OK"
}

# ① ci.ps1 口径：调用方 TMP 已被指到别处（这里模拟仓内 .tmp），系统临时目录的
#    原值经环境变量传入。系统临时目录取用户级环境变量——不走当前进程的 TMP，
#    经 ci.ps1 调用时它已经是仓内 .tmp。
$realTmp = [System.Environment]::GetEnvironmentVariable('TMP', 'User')
if (-not $realTmp) { $realTmp = Join-Path $env:LOCALAPPDATA 'Temp' }
if (-not (Test-Path $realTmp)) { throw "系统临时目录不存在：$realTmp" }
$env:TMP = Join-Path $root '.tmp'
$env:GAEA_TEST_SYSTEM_TMP = $realTmp
$savedAppData = $env:APPDATA
$savedPath = $env:PATH

. (Join-Path $root 'scripts\go-test-env.ps1')
Enter-GoTestEnv
if ($env:TMP -ne $realTmp -or $env:TEMP -ne $realTmp) { throw "TMP 未还原：$env:TMP" }
if (-not (Test-Path $env:APPDATA)) { throw "APPDATA 沙箱不存在：$env:APPDATA" }
if ($env:APPDATA -eq $savedAppData) { throw 'APPDATA 未进沙箱' }
$binDir = Join-Path $root 'build\bin'
if ((Test-Path $binDir) -and -not $env:PATH.StartsWith($binDir, [StringComparison]::OrdinalIgnoreCase)) {
    throw "PATH 未前置 build\bin：$($env:PATH.Substring(0, 80))"
}
if ($GoTestExec.Count -ne 2 -or $GoTestExec[0] -ne '-exec' -or -not (Test-Path $GoTestExec[1])) { throw "GoTestExec 不对：$($GoTestExec -join ' ')" }
$sandbox = $env:APPDATA
Exit-GoTestEnv
if ($env:TMP -ne (Join-Path $root '.tmp')) { throw "TMP 未还原到调用方值：$env:TMP" }
if ($env:APPDATA -ne $savedAppData -or $env:PATH -ne $savedPath) { throw 'APPDATA / PATH 未还原' }
if (Test-Path $sandbox) { throw "沙箱未清理：$sandbox" }
Write-Host '[smoke] ci 口径（系统 TMP 还原 / APPDATA 沙箱 / PATH / -exec 包装器 / 还原与清理）OK'

# ② test-related.ps1 独立运行口径：没有 GAEA_TEST_SYSTEM_TMP 时 TMP 不动
Remove-Item Env:\GAEA_TEST_SYSTEM_TMP
Enter-GoTestEnv
if ($env:TMP -ne (Join-Path $root '.tmp')) { throw "独立运行不应改 TMP：$env:TMP" }
if ($env:APPDATA -eq $savedAppData) { throw '独立运行 APPDATA 也应进沙箱' }
Exit-GoTestEnv
Write-Host '[smoke] 独立运行口径（TMP 不动 / APPDATA 沙箱）OK'
Write-Host 'go-test-env smoke OK'
