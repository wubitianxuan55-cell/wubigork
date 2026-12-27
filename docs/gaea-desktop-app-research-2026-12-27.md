# Gaea 桌面端调研与方案定案（2026-12-27）

## 背景与问题

用户令：「开始开发 gaea 的桌面端，你先社区思路，拿一个方案处理」——先盘社区做法，再定一条路线开工。

前史（`.gaea/progress.md` 2026-12-13 两节）：

- 12-12 系统规划决策 15「品牌只到窗口内，不出自建桌面包」；同日探查官方桌面端，放弃「注入路线」
  （壳起不全、品牌仍 DeepSeek、其自带 dsh 版本会写我们的生产 home）。
- 12-13 自建过一版裸 WebView2 轻壳 `tools\gaea-shell\`（Go 约 60 行，固定窗口，无托盘 / 无单实例 /
  无窗口状态），**用户当晚弃用**，改回默认浏览器直开；Edge `--app` 分支也撤了。
- 此后桌面入口 = `Gaea.lnk` → `scripts\start-v5-app.ps1`（保障 3094 服务 → 解析带 token 的 URL →
  `Start-Process $url`）。手机端走了另一条线：鸿蒙 / 安卓薄壳 + 网页侧手机模式（12-19 起）。

本文只记调研事实与定案，不含施工。操作手册见 `docs/gaea-desktop-shell-build.md`。

取证方式：三路只读子代理（上游官方桌面 / Gaea 现状与 V4 资产 / 社区目录与通用方案）分头读源码与文档，
主代理逐条复核决定结论的引证；未经主代理复核的条目标「子代理读」。凭据不入文。

## 结论

1. **形态 = 薄壳包住现有 3094**。上游与社区指向同一个形态：窗口只是壳，页面就是 Gaea 自己的 Web
   界面，服务照旧由 `start-v5-app.ps1` 保障（手机壳的局域网 / 直连 / 隧道三条入口不受影响）。
   **不重新打包 dsh，不做第二个宿主。**
2. **不装社区壳，不 fork 官方桌面，蒸馏清单见下文。** 最接近的社区件品牌写死、面向旧契约、无许可证，
   且都不认识 Gaea 的启动器与 token 交接；官方桌面没有「连已有宿主」的口子。
3. **壳的技术栈 = Electron 44 薄壳**（与官方桌面同栈、同大版本）。Tauri 2 是社区 DSH 壳里用得最多的
   栈，已评估、**不同时做**；要换栈的触发条件写在「为什么是 Electron」一节末。
4. 第一批范围与边界见文末；构建、装机、守门与排障在手册。

## 上游自带面（`apps/desktop` 0.3.0-rc.4，本机装着实装版）

| 事实 | 出处 | 对 Gaea 的含义 |
|---|---|---|
| 官方桌面是完整 Electron 产品：壳内 RunAsNode 子进程起自己的 Host（`profiles/desktop`、系统分配端口、私有 cookie 鉴权），窗口加载打包内的 `dsh-app://app/` 而不是 Host URL | `apps/desktop/README.zh.md`「应用概览」「安装归属」；`apps/desktop-host/src/index.ts:55-67` | 宿主在壳里。Gaea 的 3094 是常驻服务（手机壳靠它），模型对不上 |
| **壳只认自己拉起的宿主**：就绪地址必须恰是 `http(s)://127.0.0.1/` 根路径、无查询串；没有任何环境变量 / 参数能指向外部 URL | `apps/desktop/src/host-process.ts:86-96`（`isOwnedHostUrl`，主代理复核） | 要复用就得 fork 主进程改宿主模型与鉴权转发 |
| 品牌多处硬编码：`productName: 'DeepSeek Harness'`、协议名、托盘 / 菜单 / 安装器八语文案、作者；窗口标题烘焙在前端产物（`DSH_CLIENT_TITLE`） | `apps/desktop/scripts/electron-builder-config.mjs:119-128`（复核）、`installer/locales/*.json`、`apps/web/vite.config.ts:24` | 改名要动几十处，基座每升一次重来 |
| 本地出 Windows 包的门槛：Node 24 + pnpm 11.28.5 + PowerShell 7 + Python + VC++ Build Tools + Windows SDK + .NET SDK（本机无）；`.env.windows` 必填 appId 与**强更源站（未签名包也不能免）**；运行时从 nodejs.org / GitHub Releases 拉取 | `apps/desktop/packaging/README.zh.md:192-200`（子代理读）、`.env.windows.example:17-22`（复核） | 出一次包是一次发布工程，不是日常构建 |
| 产物体积：本机实装 1.2 GB，其中 `resources\` 772 MB（Electron 44.11.5 + 内置 Python / Node / pnpm） | 本机 `%LOCALAPPDATA%\Programs\DeepSeek Harness` 实测 | — |
| 上游没有「下游产品 / 白标」的成文支持，只有「不挂 `ui-brand-official`、自己占品牌插槽」这一条 | `packages/client/ui-brand-official/README.md`（子代理读）；许可证 MIT | 与 Gaea 现行做法（`gaea-desktop` 占四个品牌插槽）一致 |
| **桌面专属能力全部是特性检测、逐级降级**：原生目录选择、`@` 路径引用、文件拖出、原生保存、可编辑键位、内嵌平台页、共享纹理——没有 `dshDesktop` 桥时都走浏览器同款路径，没有一项硬失败 | `apps/desktop/src/preload-app.ts`、`packages/client/ui-*`（子代理读） | **薄壳加载 3094 的网页，对比浏览器几乎不丢功能**；对比官方桌面少的那些都是增强项 |

可以蒸馏的壳行为（上游源码直读）：托盘全程常驻、单击找回窗口、菜单只有「打开 / 退出」
（`src/tray.ts`）；关窗先进托盘、首次确认后落标记文件，重复关窗只聚焦已有弹窗
（`src/background-notice.ts`）；弹窗与 `window.open` 的 http(s) 地址一律交系统浏览器
（`src/main.ts:305-306, 376-382`）；F12 / Ctrl+Shift+I 开发者工具打包版照常可用。

## 社区件（市场目录 `home\dsh-market\catalog-served\v1`，17,665 条）

关键词（desktop / electron / tauri / tray / notification / launcher / window / pwa / 桌面 / 托盘 / 通知 /
快捷键 / 窗口 / 客户端）命中 3,815 条，与「把 DSH 网页变成桌面窗口」相关的约 40 件。按角色分三类：

**① 整窗壳（包住运行中的 web 宿主或自己拉起 dsh）**

| 件 | 栈 | 做法 | 为什么不直接装 |
|---|---|---|---|
| `dsh-desktop-shell`（zerorigin-studio 0.6.3） | Wails v3 + WebView2，约 13 MB exe 包在 npm 包里 | 插件探测 web 端口 → 写协议文件 `~/.dsh/dsh-web-port.json` → 启动包内 exe；托盘设置、桌面 / 开始菜单快捷方式、HKCU Run 自启、壳可隐藏拉起 dsh；`window.dsh.desktop` SDK 供别的插件开窗 | 最接近的一件（同样包住运行中的宿主）。但图标 / 名字写死、面向 dsh 0.1.x 设置契约、**无许可证**、数据目录写死 `%LOCALAPPDATA%\dsh-desktop-shell-client\`；旧桥把带 token 的地址注入每个页面 |
| `dsh-tauri-launcher`（cilis 1.1.5，MIT） | Tauri 2 | 检测 / 安装全局 dsh、自己启动并嵌入；心跳文件判活、`.dsh-quit` 标记停机 | 自己管 dsh 生命周期，会和 Gaea 启动器抢（token 交接、手机信任清单、natapp / caddy） |
| `dsh-desktop-windowos`（RAFOLIE 1.5.12，MIT） | Tauri v2 + React，4.5 MB 单文件 | 钉 3080 端口；托盘常驻、关窗进托盘、带 AUMID 的完成通知；**从 GitHub Releases 自动装 / 升级 exe** | 钉默认端口与默认 home；自动下载可执行件 |
| `dsh-window`（ZichengGurrr，MIT） | C# WebView2，系统自带 csc 编译 | 连 3080，没起就 `dsh --profile web`；关窗进托盘；插件模式从 Releases 自动取 exe | 同上 |
| `dsh-webdesk`（sunclxxx，MIT） | WebView2 + .NET Framework | 经命名管道接插件起的回环服务；托盘带任务数 / 内存、通知里直接批 / 驳 | 同上，且要往 profile 装一件带本地路由的插件 |
| `dsh-desktop-tauriapp`（hyperion2144） | Tauri 2 + Node 侧车 | 整个 dsh 依赖树打进去（200–240 MB） | 10 月已归档；与「不重新打包 dsh」相悖 |
| PWA 启动器（`dsh-native-launcher` 已退役、`dsh-pwa-launcher`） | VBS / PowerShell 链 + Edge / Chrome「安装为应用」 | 把浏览器建的 PWA 快捷方式改写成启动器链 | PWA 无托盘、网页沙箱起不了本地服务；Gaea 清单与启动器早就有（`gaea-desktop` 接管 `/manifest.webmanifest`） |

**② 任务通知 / 状态提醒**（多数面向官方桌面，个别注明「web 不支持」）：`dsh-notify-desktop`（回合结束 /
审批 / 提问 / 催办，点通知拉回前台）、`dsh-session-toast-notification`、`dsh-desktop-notify` 多个同名件、
`dsh-plugins#dsh-client-notify`（24 ★，通知 + 提示音 + PWA 角标）、`dsh-windows-taskbar-attention`
（任务栏闪烁 + 托盘常驻指示）。目录对其中两件自带告示：「**其 HTTP 路由未做 DSH 权限校验，浏览器中打开的
任意网页都可能直接调用**」。

**③ 其它形态**：`dsh-summon`（全局热键在任意应用上方唤出助手 + 截图）、`dsh-session-overlay`
（会话进度浮窗，最小化 / 收托盘 / 失焦时显示）、`dsh-desktop-ball`（悬浮球 + 快问窗）、
`dsh-desktop-quit-guard` / `dsh-window`（lczment）的关闭行为开关（询问 / 托盘 / 退出，记住选择）。

`dsh-mobile-plugin` 作者的 `WNLUO/dsh-mobile-shell`：「远程电脑」功能的桌面显示窗，Tauri 2 + 系统 WebView，
按平台打成 npm 可选依赖（win32-x64 解包约 4.5 MB），以一次性地址为参数起原生窗口。

**社区的技术栈分布**：独立壳作者首选 Tauri 2（体积分发是硬约束——4.5 MB 才打得进 npm 包），其次裸
WebView2（C#）、Wails v3，少数走浏览器 app 模式 / PWA；Electron 主要出现在官方桌面已有的场景。

## 通用方案对照（Windows，包一个已在 `127.0.0.1` 起好的网页）

| | Electron 44 | Tauri v2 | Wails v2.13 | Wails v3 | 裸 WebView2 | PWA |
|---|---|---|---|---|---|---|
| 安装体积 | 约 250 MB（随包 Chromium） | 3–10 MB（系统 WebView2） | 8–12 MB | 8–12 MB | 0.5–5 MB | ≈0 |
| 引擎更新 | 随 Electron 手动升 | 系统 WebView2 自动 | 系统 WebView2 自动 | 同左 | 同左 | 浏览器 |
| 托盘 | 内置 | 内置 | **无**（上游 issue #1521 / #4990） | 内置 | 手写 | **无** |
| 通知 / 协议 / 自启 / 单实例 | 全内置 | 官方插件 | 单实例、关窗拦截内置，其余手写 | 部分 | 全手写 | 无（起不了本地服务） |
| 麦克风 / 剪贴板 / 通知权限按源放行 | 内置 handler | 要 COM 钩子 | 无（V4 靠启动旗标全局放行） | 同 v2 | 手写 | 浏览器提示 |
| 本机工具链 | 零新增（缓存里有 v44.0.0 整包 151 MB，npmmirror 可取 44.11.5） | Rust 仅 1.75，要升；MSVC 2022 在位 | Go + Wails CLI 在位 | 要升 Wails CLI | — | — |
| 维护语言 | JS / TS（与插件同一门） | Rust（新引入） | Go | Go | Go + COM | — |

同类 AI 客户端：Cherry Studio、Chatbox、Open WebUI desktop、Cursor 与官方 DSH 桌面都是 Electron；
Jan 在 0.6.0 从 Electron 迁到 Tauri，是轻量路线的旗舰样本。

## V4 / V5 现有资产

- **V4 壳**（`C:\AI\wubigrok`，Wails v2.13 + WebView2）：只有窗口、资产服务与 12 个绑定门面；**没有托盘 /
  单实例 / 自启 / 系统通知**；麦克风靠 `--use-fake-ui-for-media-stream`、开机音效靠
  `--autoplay-policy=no-user-gesture-required` 两个启动旗标（`main.go:55-98`）。可复用的是经验：麦克风在
  WebView 壳里默认被拒、自播放要放行。（`main.go` 注释记「disable-features 非空时恒开 9333 调试口」，本次在
  wails v2.13.0 / go-webview2 v1.0.22 源码里没检到该字面量，出处待核，不影响选型。）
- **V5 裸壳** `tools\gaea-shell\`：60 行 `jchv/go-webview2`，即 12-13 被弃用的那版；本批由新壳取代。
- **启动器** `scripts\start-v5-app.ps1`：服务保障（TCP + HTTP 双探活、`Test-GaeaV5Host` 认
  `/gaea-desktop/icon-256.png`）、token 解析（新启动日志 → `home\run\web-url.txt` → 历史日志）、120 秒就绪
  预算、natapp / caddy 保活——**壳只替换最后一行「打开窗口」，其余原样复用**。
- **手机桥** `plugins\gaea-desktop\client\mobile\shellBridge.ts`：只认 UA 里的 `GaeaShell` 标记，与视口
  无关；页面 → 壳走 console（`GaeaShell:b:` 的 `busy` / `done` / `ask`），壳 → 页面走
  `window.__gaeaShell.emit({t:'open', sessionId})`。手机界面另有一道门，只认视口 ≤767px。随包字体
  （`plugins\gaea-wenxue\client\index.tsx:1503`）同样只认 `GaeaShell`——**桌面壳用独立标记
  `GaeaDesktop`，桥两个标记都认，字体仍只在手机壳里请求**。

## 为什么是 Electron 薄壳

社区壳的形态全部照搬（薄壳 / 托盘 / 通知 / 一键拉起服务 / 关窗行为开关 / 外链外送）。栈上偏离社区的
「Tauri 优先」，理由三条：

1. **社区选 Tauri 的主因对 Gaea 不成立。** 独立壳要把 4–13 MB 的可执行件打进 npm 包或 GitHub Releases
   分发；Gaea 是本机安装、绿色目录、不出安装包，体积不是约束。
2. **Electron 是官方桌面的同栈**：壳行为可以照 `src/tray.ts`、`background-notice.ts`、外链策略逐条对齐；
   托盘、权限按源放行、下载、协议、自启全是内置能力，不需要手写原生胶水——12-13 那版被弃用，根子就是
   裸绑定上手搓。往后若要解锁官方桌面的增强项（原生目录选择、`@` 路径引用、拖出），`dshDesktop` 桥契约
   在同栈上实现最省。
3. **维护语言同一门**：主进程是 JS / TS，与插件、启动器脚本同一套工具链；Rust 进仓库是一笔长期账
   （V4 / V5 至今零 Rust，Rust 重写旁车的判定也是不立项）。

代价如实记：多约 250 MB 磁盘、比 WebView2 壳多一个主进程（实测数记在手册验收表）；Chromium 随
Electron 走，安全更新要手动升版（壳只加载回环页面，面很小）。**换栈触发条件**：用户要求壳本体 ≤10 MB、
或要把它当独立安装包对外分发——届时行为逻辑（纯函数模块）可平移到 Tauri 2，壳行为不变。

## 蒸馏清单

**本批落地**

| 来源 | 蒸馏什么 |
|---|---|
| 官方桌面 `tray.ts` | 托盘全程常驻；单击显示并聚焦；右键菜单「打开 Gaea / 退出 Gaea」 |
| 官方桌面 `background-notice.ts` | 关窗先进托盘，首次弹确认，勾选后不再问；托盘菜单可切「关闭时直接退出」 |
| 官方桌面 `main.ts:305-382` | `window.open` 与页内跳转的外部 http(s) 地址交系统浏览器，不把 Gaea 窗口顶掉；其余协议拒绝 |
| 官方桌面 README | F12 / Ctrl+Shift+I 开发者工具、Ctrl+R 重载、F11 全屏照常可用 |
| `dsh-desktop-shell` / `dsh-tauri-launcher` / `dsh-window` | 探测宿主 → 没起就隐藏拉起；窗口先进「正在启动」页，好了再切到界面 |
| 鸿蒙壳 `GaeaNotify.ets` + 手机桥 | 窗口藏着或没焦点时「答完了 / 在等你确认」才提醒（在场不吵、一轮不足 10 秒不吵、同会话两分钟不重复）；点提醒回到那个会话 |
| `dsh-windows-taskbar-attention` | 等确认时任务栏闪烁 + 托盘提示带「N 个会话在等你确认」，窗口回前台即停 |
| 社件关闭行为开关 | 关窗 = 托盘 / 退出，记住选择 |
| 目录安全告示 | 壳不开任何本地 HTTP 路由；壳 ↔ 页面只走 console 与注入式调用，没有可被网页调用的接口 |

**第二批落地（2026-12-27 同日夜，壳 0.2.0；用户令「继续完善」→「继续对齐官方桌面端」）**

| 来源 | 蒸馏什么 |
|---|---|
| 官方桌面 `main.ts:277-279` + `windows-layout.ts` + 上游 `ui-layout` / `ui-sidebar` | Windows 上不要原生标题栏：`titleBarStyle: 'hidden'` + 覆盖条（高 40），网页靠 `data-windows-titlebar` 让位——上游本来就带整套方案，壳只是开开关、打标记 |
| 官方 `preload-windows.ts` | 覆盖条的底色 / 符号色跟页面主题：隐身探针读主题变量、 MutationObserver 盯主题切换、IPC 报主进程 |
| 官方 `preload-app.ts:114-119` | `__DSH_HOST_PATHS__.pathFor`：拖入 / 选入的文件给真实路径，网页写成 `@` 路径引用（上游 `apply.ts` 的 addFiles 据此不传字节、文件夹可拖）——不需要宿主侧任何开关 |
| 官方 `main.ts:1318-1327` | 快捷键登记在一组不可见菜单项上（`visible: false` + accelerator），没有可见菜单栏；加速键只在页面自己没处理这个键时触发 |
| 官方 `update-attention.ts` | 系统通知写法：`Notification.isSupported()` 先问、挂 `click` / `failed`、任务栏闪烁；归属靠带应用身份标记的快捷方式 |
| 官方 `setAsDefaultProtocolClient('dsh')` | 协议唤起（`gaea://`）只在打包态登记 |
| 官方桌面 `background-notice.ts` 之外没做的 | 官方桌面主进程里没有「答完了」通知——那是 Gaea 自己从鸿蒙壳蒸馏的增强，这批换成系统通知并加了开关 |
| 官方安装器 | 桌面 + 开始菜单快捷方式：官方靠安装器，薄壳在打包态首次启动自建（`shell.writeShortcutLink` 能写应用身份标记），挪了位置自动重写 |

**下一批候选（未立项）**：壳随包字体（阅读室楷 / 宋两档）、退出时可选「并停止服务」、通知带按钮、
`dshDesktop` 其余契约（拖出、保存对话框）。**不做**：原生目录选择（`__DSH_DIRECTORY_PICKER__`）——
宿主按「是否允许远程访问方」选后端（`directory-picker-auto/resolve.ts`），Gaea 开着手机入口走宿主自己的
目录浏览面，客户端这座桥挂了也不会被选中；深色标题栏随主题已由覆盖条颜色同步覆盖；全局热键唤出 /
悬浮球 / 进度浮窗仍按下面的「明确不搬」。

**明确不搬**：全局热键唤出 / 悬浮球 / 进度浮窗（另开界面层，与「工作空间功能用官方件」的界面规则
冲突，要单独立项）；从远端自动下载可执行件自更新；PWA 角标；官方的 `data-platform` 标记与配套的
原生键盘契约（`dshDesktop.keyboard`）——打了标记上游快捷键系统就切到桌面运行时，薄壳不提供那套契约。

## 第一批范围与边界

- 壳 `tools\gaea-desktop-shell\`（Electron 44）→ `runtime\desktop-shell\Gaea.exe`，绿色目录、不入库。
- 行为：窗口状态记忆、单实例、托盘与关窗行为、外链外送、下载落保存对话框、权限按源放行、任务提醒。
- 接线：`start-v5-app.ps1` 加 `-NoOpen` / `-Browser`；**壳在位时启动器开壳，壳不在位或带 `-Browser`
  时照旧开浏览器**——浏览器路径不删，是兜底。桌面快捷方式不动（仍指向启动器）。
- 网页侧：`shellBridge.ts` 加认 `GaeaDesktop`；不改宿主半边，不重启 3094。
- 纪律不变：**壳不直接起 `dsh web`、不杀任何进程、不碰 3094 的生命周期**——拉起服务只经启动器脚本，
  停服务仍走原有脚本。壳退出只关窗口，服务照跑。
- 守门：`scripts\check-desktop-shell.mjs`（含负向自测）+ 纯逻辑单测进 verify-all；干净树验证的壳构建
  步骤换成新壳。

## 没做 / 待用户

- 托盘提醒与系统通知的真机点按（出现、点通知回会话）留给用户手测。
- 桌面端左侧（用户同日夜提出「回官方侧栏 / 一级导轨改到桌面」）：试过三种都被否，定案退回网页版布局 +
  导轨常驻左侧 + DSH 面板回面板清单（第三批），见手册「第三批（0.2.1）」与「没做的 / 下一批候选」。

## 落地记录（2026-12-27 同日）

第一批已按本文落地并真机验收（对运行中的 3094；冷启动 / 失败 / 重试用假启动器，没碰宿主）：壳 0.1.0 /
Electron 44.11.5、启动器接线、桥认桌面标记、守门与单测进 verify-all。行为清单、构建、工具箱与验收表见
`docs/gaea-desktop-shell-build.md`。实测内存（首页闲态）：五个进程合计约 1.0 GB——渲染 371 MB 是 DSH 网页
本身（浏览器标签同量级），多出来的主进程 + GPU + 工具进程约 640 MB。

第二批同日夜落地并真机验收（壳 0.2.0，仍对运行中的 3094、宿主没动）：官方同款的无标题栏窗口 + 覆盖条、
系统通知、拖入文件 `@` 路径引用、不可见菜单项上的快捷键；另补页内查找、`gaea://` 与任务栏跳转列表、
开机自启、壳版本检测、桌面 / 开始菜单快捷方式（带应用身份标记）、多尺寸图标与 exe 内嵌图标。行为、
工具箱与验收表见 `docs/gaea-desktop-shell-build.md`。**用户追问「为什么不用 V4 那种桌面端」已答**：
V4 是 Wails v2 单体（前端编进 exe、Go 绑定直连内核），形态上搬不进「DSH 宿主 + 薄壳」的 V5；能搬的
只有栈，而 V4 自己的代码里就记着那个栈当薄壳用的代价（麦克风只能加旗标全局放行、调试口恒开、没有
托盘 / 单实例 / 自启）。V4 真赢的是体积（108 MB 对 368 MB 目录），内存不赢（同页实测）。换栈触发条件
仍是「壳本体 ≤10 MB」或「要对外发安装包」。

第三批同日深夜落地并真机验收（壳 0.2.1、侧栏包 1.4.0）：左列定案——用户否掉了「桌面壳另起一套左列」的三种
试做（官方 `SidebarRoot` 直出 / 官方侧栏样式 + 树按板块 / 壳自带右侧原生导轨），改令「退回网页版」：一级导轨
常驻左侧不隐藏（上游在标题栏覆盖条模式下把收起的侧栏做成 0 宽，fork 把布局框第一列改回 56px；壳最小宽度
1024 = 上游抽屉断点），插件 / 插件市场 / 自动化任务 / 上下文洞察回官方面板清单（工作区树上方）。验收表与排障
见手册。
