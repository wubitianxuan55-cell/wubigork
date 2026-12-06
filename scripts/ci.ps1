# gaea 本地快闸：构建 + 静态检查 + lint + 全量测试 + 前端 lint/build/test + E 系列守卫 + 绑定漂移闸
# 2026-09-10：补齐前端 lint/vitest（此前本脚本不跑——本地「CI OK」与 GitHub
# Actions 门禁不等价），并把原生命令的 stderr 处理修正（见 Invoke-Native）。
# 2026-09-27（审计 P0-1）：口径声明——本脚本=「本地快闸」，GitHub Actions
# (.github/workflows/ci.yml) 三 job（backend/race/frontend）为远端门禁：两侧
# 不等价，对外表述须写明是哪一侧（禁无定语「CI 绿」）。race 检测两侧都跑、
# 包清单同一份（scripts\race-packages.txt）：远端在 ubuntu job 跑全清单 + windows
# runner 单跑 internal/app 竞态子集；本机全量档在 go test 之后跑全清单（原先
# 写「本机无 gcc 跑不了 -race」已过时——2026-12-06 审计 PN1-02 起接上）。
# 2026-09-27 追加：-Quick 迭代档——构建/vet/门禁 lint/静态守卫全保留，测试改
# 「受影响面定向」（scripts/test-related.ps1：Go 吃结果缓存 + vitest related），
# 跳前端 build 与全量 vitest。全量档行为不变（-count=1 + build + 全量 vitest），
# push 前/发版前必跑全量档；两档口径见 AGENTS「CI 绿」定语。
param([switch]$Quick)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# 避免 Windows 应用控制策略拦截 Temp 目录（与 build.bat 一致）。这条后来风向
# 反了——现在受限的是仓内 .tmp，所以 go test 步骤会把 TMP/TEMP 还给系统临时目录
# （scripts\go-test-env.ps1）；其余步骤维持原样，.tmp 卫生守卫也仍按此口径。
$tmp = Join-Path $root '.tmp'
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
# 原值留底给 go test（含子进程 test-related.ps1）还原用。调用方若已把 TMP 指进
# 仓内（外层脚本 export 过之类），退回用户级临时目录——仓内目录正是要躲的。
$sysTmp = $env:TMP
if (-not $sysTmp -or $sysTmp.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) {
    $sysTmp = [System.Environment]::GetEnvironmentVariable('TMP', 'User')
    if (-not $sysTmp) { $sysTmp = Join-Path $env:LOCALAPPDATA 'Temp' }
}
$env:GAEA_TEST_SYSTEM_TMP = $sysTmp
$env:TMP = $tmp
$env:TEMP = $tmp

# cgo 工具链：CC 指到 ucrt64 的 gcc（绝对路径）。不把 ucrt64\bin 前置进 PATH——
# 那会顶掉系统 python / bash，markitdown 一类用例假红。调用方已设 CC 则不动；
# 机器上没有 ucrt64 时保持原样（cgo 静默降级成语音空壳的坑见构建指南）。
if (-not $env:CC -and (Test-Path 'C:\msys64\ucrt64\bin\gcc.exe')) {
    $env:CC = 'C:\msys64\ucrt64\bin\gcc.exe'
}
Write-Host ("[ci] cgo: CGO_ENABLED={0} CC={1}" -f (& go env CGO_ENABLED), (& go env CC))

# 原生命令（go/npm）把进度、警告、Vite 构建汇总写到 stderr——那属于正常输出。
# $ErrorActionPreference='Stop' 会把任何 stderr 当终止错误：实测 vite build 的
# 产物汇总走 stderr，脚本在构建**已成功**后中断（NativeCommandError）。
# 故原生命令段统一放行 stderr，成败只认 $LASTEXITCODE。
function Invoke-Native {
    param([string]$Name, [string]$Exe, [string[]]$Arguments)
    Write-Host "=== $Name ==="
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { & $Exe @Arguments } finally { $ErrorActionPreference = $prev }
    if ($LASTEXITCODE -ne 0) { throw "$Name failed (exit $LASTEXITCODE)" }
}

# 版本三处漂移闸门（v4.334 入：v4.324~v4.333 十版未跑 sync-version，exe 内嵌
# 版本停在 4.323.0 而闸门不在 CI 内从未拦截——收进 CI 防再犯）
Invoke-Native 'version drift check' 'powershell' @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'check-version-drift.ps1'))

# .tmp 卫生守卫（v4.360，2026-09-20 发现）：堆积超阈值时清理瞬态模式——
# v4.359 实证 .tmp 堆到 2.4GB 后 vitest worker 间歇失败（连续两轮 CI 挂）。
Invoke-Native '.tmp hygiene guard' 'powershell' @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'clean-tmp.ps1'))

Invoke-Native 'go build' 'go' @('build', './...')
Invoke-Native 'go vet' 'go' @('vet', './...')

# golangci-lint 门禁（2026-09-27 入：审计 P0-1 证据③——v1 配置 + action「version:
# latest」此前从未跑通，CHANGELOG 零 golangci 生效记录）。钉 v2.14.0 与 ci.yml
# 同版；本机缺二进制时一次性 go install 补齐（首次需网络）。
$gopath = (go env GOPATH | Select-Object -First 1).Trim()
$golangci = Join-Path $gopath 'bin\golangci-lint.exe'
if (-not (Test-Path $golangci)) {
    Invoke-Native 'install golangci-lint v2.14.0' 'go' @('install', 'github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.14.0')
}
Invoke-Native 'golangci-lint (pinned v2.14.0)' $golangci @('run', '--timeout=8m', './...')

# 绑定面漂移闸（T6-10.3）：bindingNames.ts ↔ Go 绑定面逐项对照 + legacy 面死绑定检测。
# 本脚本标题一直写着这一道闸，正文却从未调用——只有远端 ci.yml 在跑；2026-12-06 审计
# 补接。放在测试之前：静态闸先红先停，不必等几分钟的 go test / vitest 跑完。
Invoke-Native 'bindings drift check (bindingNames.ts vs Go surface)' 'powershell' @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'check-bindings-drift.ps1'))

# go test 环境守卫自检（2026-12-06 审计补）：TMP 还原 / APPDATA 沙箱 / -exec 包装器
# 里坏任何一面，后面的 go test 红绿都不可信（或碰真实用户数据）——先自检再跑。
Invoke-Native 'go test env smoke' 'powershell' @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'go-test-env.smoke.ps1'))

if ($Quick) {
    # 迭代档：受影响面定向测试（Go 包映射吃结果缓存 + 前端 vitest related）。
    # go test 的环境（系统 TMP / APPDATA 沙箱 / -exec 包装器）由 test-related.ps1
    # 经 scripts\go-test-env.ps1 自己切换，这里只把 TMP 原值用环境变量传下去。
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'test-related.ps1')
    if ($LASTEXITCODE -ne 0) { throw "test-related failed (exit $LASTEXITCODE)" }
} else {
    # 口径对齐（2026-10-02，审计 X1-12）：本地快闸是**单次** go test，本就没有
    # 「整批重试」这一步；远端 .github/workflows/ci.yml 的 backend job 已改为
    # 「失败包集合 ⊆ scripts/go-known-flaky.txt 才隔离复跑」
    # （scripts/classify-go-failures.mjs）。此处刻意不引入重试——本地红即红。
    # 运行环境见 scripts\go-test-env.ps1：系统 TMP、APPDATA 一次性沙箱、
    # -exec DLL 包装器（2026-12-06 审计补——此前本机全量 go test 的红分不清
    # 是真红还是环境假红）。
    . (Join-Path $PSScriptRoot 'go-test-env.ps1')
    Enter-GoTestEnv
    try {
        Invoke-Native 'go test' 'go' (@('test', './...', '-count=1') + $GoTestExec)

        # 并发门禁：-race 包清单与远端 race job 同一份（scripts\race-packages.txt）。
        # 2026-12-06 审计 PN1-02 补：internal/pantheon 的三处数据竞争一直没被报
        # 出来，就是因为本机不跑 -race、清单又只在 ci.yml 里。
        #
        # 这一步必须把 ucrt64\bin 放回 PATH（Enter-GoTestEnv 刚摘掉它），且只在
        # 这一步放：cmd/link 靠一次试链接探测 --disable-dynamicbase 是否可用，
        # 探测进程吃的是原样环境，gcc 的 cc1 找不到自己的 DLL 就失败，Go 便按
        # 「老编译器」处理不加参数，产出的 -race 二进制带 ASLR，ThreadSanitizer
        # 起不来（ThreadSanitizer failed to allocate，error code 87——本机实证）。
        # 编译 cgo 文件不受影响：那一步 cmd/go 自己会把 CC 所在目录补进 PATH。
        $racePkgs = @(Get-Content -Encoding UTF8 (Join-Path $PSScriptRoot 'race-packages.txt') | Where-Object { $_ -match '^\./' })
        if ($racePkgs.Count -eq 0) { throw 'scripts\race-packages.txt 里没有包' }
        if (-not $env:CC -or -not (Test-Path $env:CC)) { throw "race 检测需要 gcc：CC=$env:CC 不可用（ucrt64 构建见 docs\gaea-build-guide.md）" }
        $pathBeforeRace = $env:PATH
        $env:PATH = "$(Split-Path -Parent $env:CC);$env:PATH"
        try {
            Invoke-Native 'go test -race (scripts\race-packages.txt)' 'go' (@('test', '-race', '-count=1') + $racePkgs + $GoTestExec)
        } finally {
            $env:PATH = $pathBeforeRace
        }
    } finally {
        Exit-GoTestEnv
    }
}

Push-Location frontend
# 2026-09-27（审计 P0-1 证据①）：v4.371 起唯一 lockfile 是 pnpm-lock.yaml，
# npm install 无锁可依＝依赖树漂移风险；改 pnpm --frozen-lockfile 与 ci.yml 同口径。
if (-not (Test-Path node_modules)) { Invoke-Native 'frontend install' 'pnpm.cmd' @('install', '--frozen-lockfile') }
Invoke-Native 'frontend lint' 'npm.cmd' @('run', 'lint')
# 2026-10-04 (round-3 audit 3.5): knip guard - unused exports/files/deps, findings regressed from clean baseline must fail
Invoke-Native 'frontend knip (unused exports guard)' 'npm.cmd' @('run', 'knip')
if (-not $Quick) {
    Invoke-Native 'frontend build' 'npm.cmd' @('run', 'build')
    Invoke-Native 'frontend tests (vitest)' 'npm.cmd' @('run', 'test')
} else {
    Write-Host '=== frontend build + full vitest (skipped in -Quick; related already run) ==='
}
Pop-Location

Invoke-Native 'frontend E-series regression guard' 'node' @('scripts\frontend-e-check.mjs')
Invoke-Native 'repo hygiene guard (docs + script encoding)' 'node' @('scripts\check-docs.mjs')

if (-not $Quick -and -not (Test-Path (Join-Path $root 'dist\index.html'))) { throw 'dist/index.html missing' }
Write-Host 'CI OK'
