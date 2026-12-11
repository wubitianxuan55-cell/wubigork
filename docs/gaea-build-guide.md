# gaea 桌面端构建指南

> 日常构建 + 装机的标准流程与坑清单。发版流程另见 `scripts/release.ps1` 与 CHANGELOG.md 发版约定。

## 标准流程（日常装机）

```bash
# 1. ucrt64 gcc 前置（必须）
export PATH="/c/msys64/ucrt64/bin:$PATH"

# 2. 仓根构建
wails build                  # 产物 build/bin/gaea.exe（约 60MB）

# 3. 装机（exe + 3 DLL → C:\AI\gaea-app，桌面刷新 gaea.lnk 并清散件）
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/gaea_install.ps1
```

`gaea_install.ps1` 可选参数：`-Launch`（装完拉起）、`-KeepDesktopFiles`（保留桌面散件，仅取证用）。

首次构建前前端依赖：`cd frontend && npm install`。开发热加载用 `wails dev`。

## 交付包收尾：build/bin 回写（2026-11-25 补纪律）

干净工作树打包 + payload 装机后，**必须把包版四件（exe + 三 DLL）复制回主树
`build/bin`**，并与装机位逐一哈希对账。原因：`build/bin` 不只是构建产物，它是
（a）测试 DLL wrapper（`cgo_test_dll_prep.cmd`）与 go test / wails build 的
PATH 前置引用源，（b）`gaea_install.ps1` 缺省 `-SourceDir`（主树构建→默认装机
链路的入口）。漏了这步，`build/bin` 就停留在旧版（2026-11-25 实测落后两个交付
批），测试与后续默认装机都吃旧件。

- 主树干净（无未提交业务改动）→ 也可在主树重跑同提交构建代替回写。
- 主树压着未提交改动（如另一条线在途）→ **只用包版文件回写**，禁止改在主树
  重建——重建会把未提交改动混编进 `build/bin`，破坏「build/bin = 最近装机版」。

## 交付布局（2026-11-05 拍板）

- **exe + 三个 DLL 同装 `C:\AI\gaea-app`**：`gaea.exe` + `onnxruntime.dll` + `sherpa-onnx-c-api.dll` + `sherpa-onnx-cxx-api.dll`
- **桌面只留 `gaea.lnk` 一个快捷方式**，散件默认清掉
- **单文件 exe 不可行**：语音 DLL 是 load-time 链接（Windows loader 要求与 exe 同目录；go:embed 盖不住 load-time import；sherpa-onnx 上游只有 DLL 无静态库，k2-fsa 同理）
- 必须走 ucrt64 gcc：**缺 gcc 时 `wails build` 不报错、cgo 静默降级 stub**，产物能起但语音链路是空壳

## 坑清单

| 坑 | 处置 |
|---|---|
| PATH 无 ucrt64 gcc → cgo 静默降级 stub | 构建前 `export PATH="/c/msys64/ucrt64/bin:$PATH"`；gcc 在 `C:\msys64\ucrt64\bin` |
| 旧壳占锁 build/bin | 构建前杀 gaea.exe；`gaea_install.ps1` 自带杀壳+杀残留校验（KILL FAIL 即退出） |
| `build.bat` 在 **Generating bindings** 报 `frontend/wailsjs/runtime/package.json: Access is denied` | 已复现为 `.tmp` 的 `TMP/TEMP` 重定向触发 Wails 清理/解压 runtime 冲突。先完成 `frontend\npm.cmd run build`，再在**使用系统默认 TMP/TEMP 的新终端**按同一 `CGO_ENABLED=1`/`CC`/`PATH` 运行裸 `wails build -s -ldflags "-s -w" -trimpath`。不要再跳过 bindings。 |
| 独立 `.worktrees` 工作树内可直接构建，但 `Start-Process` 启动其 `build/bin/gaea.exe` 被本机策略拦截（2026-11-12） | 将**同一构建**的 exe+三 DLL 复制到 `releases/<package>/payload/` 正式路径，以绝对路径运行 `scripts\smoke.ps1 -ExePath <payload>\gaea.exe`；核验哈希后用该 payload 打包。不要把启动策略拦截误判为构建失败，也不要改从 `.tmp` 启动。 |
| System32 ORT 劫持 DLL | ucrt64 bin 必须前置在 PATH，防止劫持 DLL 随 exe |
| **ucrt64 前置 PATH 抢走 python（2026-11-27）**：ucrt64/bin 里自带 MSYS2 python.exe（无 markitdown）；构建纪律把 ucrt64 前置后，go test 进程的 `exec.LookPath("python")` 命中它 → docx 图片转换族测试（builtin/app 包 markitdown 依赖测试）报「markitdown 不可用」假红，间歇与否取决于同进程里谁先跑探针 | 走 `scripts\ci.ps1`（全量档）或 `scripts\test-related.ps1` 不必手工排——2026-12-06 起两者自动套 `scripts\go-test-env.ps1`（CC 走绝对路径、把 ucrt64\bin 从测试进程的 PATH 摘掉）；手跑单包时测试命令把真 Python 排到 ucrt64 前：`export PATH="/c/AI/wubigrok/build/bin:/c/Users/wubi/AppData/Local/Programs/Python/Python313:/c/msys64/ucrt64/bin:$PATH"`；构建不受影响（wails 不调 python） |
| **System32 自带 onnxruntime.dll 1.17.1（2026-11-11 起 Windows 系统组件「germanium」）**：go test 的临时 exe 与 wails 的 gen_bindings 子进程无同目录 DLL 时按搜索序吃到 System32 ORT——语音 cgo 测试族必崩（0xc0000005，"requested API version [28] not available"），gen_bindings 报 0xc0000135 连带 wails build 失败 | `scripts\ci.ps1`（全量档）与 `scripts\test-related.ps1` 自 2026-12-06 起自动套 `scripts\go-test-env.ps1`（系统 TMP、APPDATA 一次性沙箱、本包装器、PATH 前置 build\bin——此前本机全量 go test 的红分不清是环境假红还是真红）；手跑单包：`go test -exec 'C:\AI\wubigrok\scripts\cgo_test_dll_prep.cmd' <pkg>`（wrapper 把 DLL 三件套复制到测试 exe 旁，exe 目录搜索序第一优先；`GAEA_TEST_DLL_DIR` 可覆盖来源，缺省 build\bin）；构建：PATH 前置 `build/bin`（含与 go.mod 配对的 sherpa v2.0.2 + ORT 1.31.1 三件套）再跑 `wails build` |
| **本机 `-race` 二进制起不来：`ThreadSanitizer failed to allocate … (error code: 87)`（2026-12-06）**：`go test -race` 链接时 cmd/link 靠一次试链接探测 `--disable-dynamicbase` 可不可用，探测进程吃的是原样环境；PATH 上没有 ucrt64\bin 时 gcc 的 cc1 找不到自己的 DLL（libisl / libmpc / libgmp 只在 ucrt64\bin），探测失败，Go 按「老编译器」处理不加参数，产出的二进制带 ASLR（PE DllCharacteristics 0x8160），TSan 影子内存映射不上。编译 cgo 文件不受影响（那一步 cmd/go 自己会把 CC 所在目录补进 PATH），所以只有 `-race` 暴露 | 只在 `-race` 这一步把 ucrt64\bin 放回 PATH（链接期需要，运行期不需要）。`scripts\ci.ps1` 全量档自 2026-12-06 起在 go test 之后跑 `go test -race`：包清单在 `scripts\race-packages.txt`（与远端 ci.yml 的 race job 同一份），并临时把 CC 所在目录前置、跑完还原。手跑：`export PATH="/c/msys64/ucrt64/bin:$PATH"` 再 `go test -race -count=1 <pkg>` |
| 版本号真源 = `wails.json` 的 `productVersion` | `versioninfo.rc` 是死文件，改它无效 |
| 测试/运行 exe 找不到 DLL | exe 与三 DLL 必须同目录 |
| 桌面散件旧 exe（2026-10-31 事故） | 用户跑的一直是桌面旧壳；装机脚本默认清桌面散件 |
| 拉起验证 | 壳起来后验 PID 启动时间 > 构建时刻（CIM `CreationDate`），防旧壳假象 |
| **孤儿检查别用 Git Bash 的 `tasklist //FI`（2026-12-09）**：它列不出正在跑的 gaea.exe（CIM `Get-CimInstance Win32_Process -Filter "Name='gaea.exe'"` 才看得到），据此判「没有残留壳」会错。连带症状：冒烟报「进程启动后即退出，ExitCode=1」、直接跑 exe 的日志里有 `error creating controller with 8007139f` = 另一个 gaea 实例在跑（WebView2 用户目录按 exe 名共享，第二实例即退），不是构建坏了 | 孤儿/残留检查一律走 CIM；先关残留实例再冒烟/装机 |
| **真壳没有 CDP（2026-12-09 复核）**：`GAEA_WEBVIEW_DEBUG=1` 只关渲染器代码完整性，不带 9333 调试口；`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port` 也无效——Wails v2.13 的 Go WebView2Loader 创建环境时清空该变量，`windows.Options` 没有 `AdditionalBrowserArgs` | 装机版的显示问题走诊断口 `127.0.0.1:18123` 的只读探针：`curl http://127.0.0.1:18123/theme-probe`（主题令牌链，见 `frontend/src/gaea/bloomTheme/README.md`）、`/sidebar-host-probe`；mock / 无头全绿不等于真机可用 |
| 挂死 wails.exe/go.exe 孤儿连环锁（2026-11-07） | 构建 Cancel/失败会遗留 wails.exe+go.exe 孤儿持句柄，后续绑定生成子进程重抽 `frontend/wailsjs/runtime/` 报「package.json: Access is denied」连环假象（文件 ACL 实为全 Allow，`cat`/改名/重建全通）；处置=CIM 找 wails.exe/go.exe/gaea.exe 孤儿 taskkill /T /F 后按本指南 `wails build` 流程走即通 |
| 干净树打包后 `build/bin` 停在旧版（2026-11-25：装机已 0f600f5f、build/bin 还 7ccdc1cc） | 交付包收尾把包版四件回写主树 `build/bin` 并与装机位哈希对账；主树有未提交改动时禁止用主树重建代替回写（见「交付包收尾」节） |
| 干净树 `wails build` 后 `frontend/wailsjs/*`、`go.mod` 一片 M（2026-11-28 实证） | 多半是 autocrlf 行尾幻影（检出 CRLF、生成器写 LF），不是绑定漂移。判法：`git diff --ignore-cr-at-eol --stat`——为空或只剩「同一行文本的 +/-」即无漂移，不必补绑定同步提交；有实质差异才按 `b4a1e508` 先例补「绑定再生成同步」 |
| **干净树包版 exe 与主树同提交构建哈希不同（2026-12-09 实证）**：提交 `7fa27177` 干净树出 `23616A4D…`，主树同源码出 `BFC1D7DC…`——字节数相同却约 80% 字节不同。根因=仓库 `core.autocrlf=false`，blob 多为 LF，主树里两千多个文本文件是历史遗留的 CRLF 工作副本，干净检出还原成 LF；`//go:embed` 的 `prompts/*.json`、`glm_catalog.json` 内嵌后主树版多 340 字节（连同对齐填充 = `.rdata` +352 / `.data` +64，被节对齐掩盖故总字节数不变），数据地址整体后移，每条引用数据的指令位移随之改变 | 属正常，别当构建异常去追，也别拿「同哈希」当包版=提交的判据。判等三件：`go version -m` 两版设置与依赖逐行一致；前端 `dist` 两树 `diff -rq` 逐字节相同；主树与干净检出按 `git ls-files` 逐文件读字节对比，归一 `\r\n` 后相等即只差行尾。历史上干净树包一直是 LF 版、主树构建一直是 CRLF 版 |

## 编程板块与 Windows 子进程

- 编程板块使用隔离 DSH：`C:\AI\dsh`、`DSH_HOME=C:\AI\dsh\home`、
  `DSH_AGENTS_HOME=C:\AI\dsh\home\agents`。
- DSH `0.2.3-alpha.4` 的 Node 发动机范围是 `^24.22.3 || >=26.13.1`；
  固定运行时为 `C:\AI\dsh\runtime\node-v24.24.0-win-x64\node.exe`。
  系统 Node 25.x 不满足该范围，启动与手动插件管理都必须把隔离 Node 放到
  `PATH` 首位。
- 浏览器侧 authority 固定为 `dsh.wails.localhost:3091`，否则 DSH 的
  `SameSite=Strict` Cookie 会被跨站 iframe 拒绝。
- 外部浏览器模式是持久会话：点击入口后由 `OpenProgrammingWebExternal` 保存
  PID/令牌，经 `proc.ReleaseTracked` 清除 Job 的 `KILL_ON_JOB_CLOSE` 并关闭句柄；
  node 的 stdout/stderr 必须直接继承日志文件，不能使用只由 gaea 读取的
  `StdoutPipe`。下次启动 gaea 从 `.gaea-web-session.json` 重接管；停止时无
  `exec.Cmd` 的会话按 PID 调 `taskkill /T` 回收。
- 启动任何可能带控制台的 Windows 子进程时必须使用
  `internal/gaea/proc.HideWindow`。裸 `syscall.SysProcAttr{HideWindow:true}`
  会先显示再隐藏，表现为周期性 cmd 黑窗。
- 当前 GPU 遥测的 PowerShell、`nvidia-smi`、`netstat`、ComfyUI Python
  启动点均已走该封装；新增路径照此执行。
- 旧 `dshmarket` detached helper 的 `windowsHide` 本地 patch 已退役；
  当前 `1.88.0` 原生包含该修复，升级时不要恢复旧 patch。
- 完整环境、REA 与插件版本记录见
  `docs/gaea-programming-rea-plugin-integration-20261108.md`。

## 构建后验收

1. `build/bin/gaea.exe` 修改时间 = 构建时刻
2. 装机脚本输出 `INSTALL OK`，四个文件 sha256 打印且与 build/bin 一致
3. 桌面散件已清（只余 gaea.lnk）
4. 需要实弹时：从 `C:\AI\gaea-app\gaea.exe` 或桌面 gaea.lnk 拉起，验 PID 启动时间 > 构建时刻

## 版本号

- 日常装机不抬版本；产品号只在用户可感批次落地时动（见 README 发版约定）
- 版本源：`wails.json` → `productVersion`；`scripts/sync-version.ps1` 同步三处
