# gaea 编程板块：DSH Web、REA 与桌面插件迁移记录（2026-11-08）

> 状态：✅ 已落地。初版为产品版本 `4.534.0`；2026-12-11 已把隔离栈切到
> DSH `0.2.3-alpha.4`、dsh-wubi `2.2.0`、Node `24.24.0`，REA 升 `7.1.0`。
> 本记录覆盖隔离 DSH Web、REA MCP、插件、同源认证以及 cmd 黑窗问题。

## 结果摘要

- gaea「编程」板块直接内嵌 npm `alpha` DSH Web `0.2.3-alpha.4`。
- REA `7.1.0` 已作为隔离 MCP 接入，当前技能模板暴露 `285` 个工具。
- Web profile 当前加载 10 个插件依赖，包含 dsh-wubi 2.2.0、增强侧栏
  `0.34.0-alpha.4` 与 Memory Nebula 2.11.5。
- DSH 与官方桌面版在安装、home、agents、profile、插件和补丁层面完全分离。
- 已修复编程板块运行时周期出现的 PowerShell/cmd 黑窗。
- 最终 gaea 冒烟通过并安装到 `C:\AI\gaea-app`。

## 隔离 DSH

| 项目 | 路径或值 |
|---|---|
| 安装根 | `C:\AI\dsh` |
| DSH 版本 | `0.2.3-alpha.4`（npm `alpha`） |
| Node 运行时 | `C:\AI\dsh\runtime\node-v24.24.0-win-x64\node.exe` |
| `DSH_HOME` | `C:\AI\dsh\home` |
| `DSH_AGENTS_HOME` | `C:\AI\dsh\home\agents` |
| `DSH_BASE` | `C:\AI\dsh\node_modules\@deepseek-ai` |
| Web profile | `C:\AI\dsh\home\profiles\web` |
| 监听 | `127.0.0.1:3091` |
| iframe authority | `http://dsh.wails.localhost:3091` |
| dsh-wubi 源码 | `C:\AI\wubigrok\dsh-wubi`（2.2.0） |

DSH 绑定仍是回环地址。浏览器侧使用 `dsh.wails.localhost:3091`，与 gaea
WebView 的 `wails.localhost` 保持同站点，避免 `SameSite=Strict` 登录 Cookie
在跨站 iframe 中被拦截。

## REA

| 项目 | 路径或值 |
|---|---|
| npm 包 | `C:\AI\dsh\rea\node_modules\rea-agents` |
| 版本 | `7.1.0` |
| 源码克隆 | `C:\AI\re\rea` |
| Node | `C:\AI\dsh\runtime\node-v24.24.0-win-x64\node.exe` |
| MCP 注册 | `C:\AI\dsh\home\.agent-presets\redteam\agent.cordis.yml` 的 `rea-mcp` 行 |
| 技能 | `C:\AI\dsh\home\agents\skills\reverse-engineer-anything` |
| MCP 命名空间 | `mcp__rea__*` |
| 实测工具数 | `285` |

REA 的静态 JavaScript/Electron、桌面包、PE/ELF、模型文件、.NET、APK
签名分析可直接使用。Ghidra、IDA、JADX、Kuna 等可选原生分析引擎未安装，
因此不承诺原生反编译能力。

## 当前 Web profile

桌面 profile 原位置：`C:\Users\wubi\.dsh\profiles\desktop`。只读取其
`package.json`、`cordis.patch.yml` 和已安装包元数据，没有写入桌面 profile。
2026-12-11 的 `dsh plugin` 升级显式设置了 `DSH_HOME=C:\AI\dsh\home`，并复核
个人 profile 路径未被写入。

| 包 | 当前 Web 版本 | 状态 |
|---|---:|---|
| `dshmarket` | `1.88.0` | npm latest |
| `@changfenhuang/dsh-genui` | `0.18.0` | npm latest |
| `dsh-ops` | `0.5.7` | npm latest；仅对 alpha.4 授予精确版本豁免 |
| `@michengai/dsh-skills-manager` | `1.5.9` | npm latest |
| `dsh-better-sidebar` | `0.34.0-alpha.4` | alpha.4 兼容线 |
| `dsh-context` | `0.93.0` | npm latest |
| `dsh-unlag` | `1.17.18` | npm latest |
| `dsh-bloom-theme` | `0.33.0` | npm latest |
| `dsh-nebula-memory` | `2.11.5` | 本地隔离安装；端口固定 8930 |
| `dsh-wubi` | `2.2.0` | 本地 link，alpha.4 适配 |

Memory Nebula 的默认端口范围与官方桌面版旧插件重叠；官方桌面当前占用
`127.0.0.1:8898`。隔离 Web profile 的 host/client/server 已固定使用
`8930` 起，避免面板误连桌面版。重装步骤与补丁清单见
`C:\AI\dsh\home\plugins\dsh-nebula-memory\work\gaea-isolated-port-8930.md`。升级该插件后必须重新核对：

```text
http://127.0.0.1:8898/healthz  # 桌面版，可为旧版
http://127.0.0.1:8930/healthz  # gaea 隔离 Web，应为 dsh-nebula-memory 2.11.5
```

Web bundle 顺序：

```text
@deepseek-ai/dsh-base
@deepseek-ai/dsh-web-app
dshmarket
@changfenhuang/dsh-genui
dsh-ops
@michengai/dsh-skills-manager
dsh-better-sidebar
dsh-context
dsh-unlag
dsh-wubi
dsh-bloom-theme
dsh-nebula-memory
```

`dsh-wubi` 位于主题与记忆插件之前，以维持其宿主覆盖优先级。`pnpm peers check` 会报告缺少
DSH 宿主 peers，这是 `autoInstallPeers: false` 的预期形态：这些包由 DSH
运行时提供，不应在 profile 内重复安装。

## cmd 黑窗根因与修复

### gaea GPU 遥测（主因）

编程板块打开后，gaea 的 GPU 遥测会周期启动 PowerShell：

- `gpu_perf_windows.go` 每 15 秒左右调用一次 `Get-Counter`；
- `image_comfyui_proc.go` 通过注册表查询 AMD VRAM，并提供 CIM 兜底。

原实现使用裸 `syscall.SysProcAttr{HideWindow: true}`。Windows 会先创建
控制台再尝试隐藏，因此出现短暂黑色窗口。已把两个文件内共 6 处子进程启动
统一改为 `proc.HideWindow(...)`；该封装同时设置 `CREATE_NO_WINDOW`，从创建
阶段就不产生可见控制台。

覆盖的进程包括：

- `powershell.exe` GPU 计数器与 VRAM 查询
- `nvidia-smi`
- `netstat`
- ComfyUI Python 进程

### dshmarket 热重启 helper（次因）

`dshmarket@1.73.15` 的历史问题在 Windows 上表现为 detached 启动
重启 helper 时漏了 `windowsHide: true`。已在 Web profile 内用 pnpm patch
修复：

```text
C:\AI\dsh\home\profiles\web\patches\dshmarket@1.73.15.patch
```

该历史补丁已随上游修复退役；当前 `dshmarket@1.85.0` 原生包含修复：

- Web 修复后 `restart.js` SHA256：
  `AE6ADF4793D85266F145880209B7985C11C74C894655E04C337858A7D6CAF015`
- 桌面原版 `restart.js` SHA256：
  `FFB8420E6BCF3D018D0902538EC9E9F7A1234877F16C030E3A91A0AF39B11DA3`

### 验收证据

真实打开编程板块并监听进程创建，观察到 GPU `powershell.exe`、DSH 插件
启动的 `reg.exe` 以及对应 `conhost.exe`，`MainWindowHandle` 均为 0，
`visible=False`。GPU 遥测仍正常返回读数，功能没有为了消除黑窗而关闭。

## 构建与产物

按 `docs/gaea-build-guide.md` 执行：

1. `frontend/npm.cmd run build`
2. 使用系统默认 `TMP/TEMP`，前置 MSYS2 ucrt64 GCC，执行：
   `wails build -s -ldflags "-s -w" -trimpath`
3. 复制三个 voice DLL 到 `build\bin`
4. 冒烟 `/api/health` 返回 200
5. `scripts/gaea_install.ps1` 返回 `INSTALL OK`

最终产物：

```text
path: C:\AI\gaea-app\gaea.exe
version: 4.534.0
size: 61,556,736 bytes
sha256: 9D0178BE67E6D501397B0A8CCC3E8BB0F10F56960855176F15E531B8898F7FDD
```

## 桌面隔离核对

- 桌面 DSH 安装目录未写入。
- 桌面 profile 未出现 `.dshwubi.bak`。
- `C:\Users\wubi\.dsh\prompt-inject.md` 不存在。
- `C:\Users\wubi\.agents\skills\reverse-engineer-anything` 不存在。
- REA 技能只存在于 `C:\AI\dsh\home\agents`。
- Web 的 `dshmarket` patch 与桌面原文件哈希不同。

## 更新注意事项

1. 升级 DSH 后先跑 REA：

   ```powershell
   $env:DSH_HOME = 'C:\AI\dsh\home'
   $env:DSH_AGENTS_HOME = 'C:\AI\dsh\home\agents'
   & 'C:\AI\dsh\runtime\node-v24.22.1-win-x64\node.exe' `
     'C:\AI\dsh\rea\node_modules\rea-agents\scripts\rea.mjs' `
     doctor --client dsh --skill --json
   ```

2. 手动运行 `dsh plugin` 时必须显式设置 `DSH_HOME=C:\AI\dsh\home`；CLI 默认
   解析 `%USERPROFILE%\.dsh`，不会按当前工作目录自动隔离。
3. 新增任何 Windows 控制台子进程时，必须使用
   `internal/gaea/proc.HideWindow`，禁止裸 `SysProcAttr{HideWindow:true}`。
4. 不要把桌面 profile 的旧版插件直接复制到 DSH `0.2.2-rc.5`；升级后用
   `dsh plugin --profile web list` 与 `/api/health`、DSH HTTP 200 联合验收。
