# go-test-env.ps1 — go test 的运行环境（2026-12-06 审计补；dot-source 使用）
#
# 用法（ci.ps1 全量档与 test-related.ps1 迭代档共用）：
#   . (Join-Path $PSScriptRoot 'go-test-env.ps1')
#   Enter-GoTestEnv            # 切环境；$GoTestExec = 要拼到 go test 命令行尾的参数
#   try { & go test <pkgs> @GoTestExec } finally { Exit-GoTestEnv }
#
# 四条都是本机实证过的假红/污染（ci.ps1 全量 go test 曾 10 个包 18 例红，换干净
# 环境后只剩过期断言），第五条是构建指南在册的 python 抢位：
# ① TMP/TEMP 还给系统临时目录。ci.ps1 为了与 build.bat 一致把 TMP 指到仓内 .tmp，
#    但那个目录受本机应用控制策略限权：测试从临时目录再拉起辅助进程（把测试
#    二进制自身当子进程重跑等）时被拦，整批假红——与 AGENTS.md 冒烟项「不要从
#    被本机策略拦截的 .tmp 路径运行 exe」同一条。原值经环境变量
#    GAEA_TEST_SYSTEM_TMP 传进来（ci.ps1 留的底；独立运行时没有就不动 TMP）。
# ② APPDATA 指到一次性沙箱。除 app 包（自带 TestMain 沙箱）外，其余包的测试
#    会静默打开真实库与真实配置。
# ③ -exec 包装器（scripts\cgo_test_dll_prep.cmd）。go 的测试二进制放在没有 DLL 的
#    临时目录，按 DLL 搜索序先吃到 System32 的旧 onnxruntime.dll（2026-11-11 起的
#    系统组件），语音 cgo 测试族必崩；包装器把 build\bin 的 DLL 三件套复制到测试
#    二进制旁。包装器会吃掉 -run 里的 |——带「或」的过滤别经它跑。
# ④ PATH 前置 build\bin（装机位 DLL 三件套是测试与 wails build 的引用源）。
# ⑤ PATH 里前置的 ucrt64\bin 摘掉（见函数内注释）。
# cgo 工具链不在这里管：ci.ps1 把 CC 指到 ucrt64 的 gcc（不走 PATH 前置，那会
# 顶掉系统 python / bash）。

# 本文件所在目录在 dot-source 期间取一次：函数体里的 $PSScriptRoot 解析到的是
# 调用方脚本所在目录，两个脚本恰好同在 scripts\ 才碰巧对——不靠巧合。
$script:GoTestEnvDir = $PSScriptRoot

function Enter-GoTestEnv {
    $script:goTestSaved = @{
        TMP     = $env:TMP
        TEMP    = $env:TEMP
        APPDATA = $env:APPDATA
        PATH    = $env:PATH
    }
    $sysTmp = $env:GAEA_TEST_SYSTEM_TMP
    if ($sysTmp) {
        $env:TMP = $sysTmp
        $env:TEMP = $sysTmp
    }
    $sandbox = Join-Path $env:TMP ('gaea-ci-appdata-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force -Path $sandbox | Out-Null
    $script:goTestSandbox = $sandbox
    $env:APPDATA = $sandbox
    $binDir = Join-Path (Split-Path -Parent $script:GoTestEnvDir) 'build\bin'
    if (Test-Path $binDir) { $env:PATH = "$binDir;$env:PATH" }
    # ⑤ 调用方 PATH 里前置的 ucrt64\bin 摘掉（只在 CC 已指到 gcc 时摘——没有 CC
    #    就摘会把 cgo 整个静默关掉）：那里面自带 MSYS2 的 python.exe，会顶掉系统
    #    python，markitdown 一类用例假红（构建指南在册）。cgo 走 CC 绝对路径，
    #    仓里没有任何测试依赖 ucrt64 在 PATH 上。
    if ($env:CC) {
        $ucrt = 'C:\msys64\ucrt64\bin'
        $env:PATH = (@($env:PATH -split ';' | Where-Object {
            $_ -and -not $_.TrimEnd('\').Equals($ucrt, [StringComparison]::OrdinalIgnoreCase)
        }) -join ';')
    }
    $script:GoTestExec = @()
    $wrapper = Join-Path $script:GoTestEnvDir 'cgo_test_dll_prep.cmd'
    if (Test-Path $wrapper) { $script:GoTestExec = @('-exec', $wrapper) }
}

function Exit-GoTestEnv {
    $saved = $script:goTestSaved
    $env:TMP = $saved.TMP
    $env:TEMP = $saved.TEMP
    $env:APPDATA = $saved.APPDATA
    $env:PATH = $saved.PATH
    if ($script:goTestSandbox) {
        Remove-Item -Recurse -Force $script:goTestSandbox -ErrorAction SilentlyContinue
    }
}
