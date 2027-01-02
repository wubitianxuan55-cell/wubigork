# Gaea 桌面壳手册（2026-12-27 建；壳 0.2.3）

调研、方案定案与蒸馏清单见 `docs/gaea-desktop-app-research-2026-12-27.md`。本文只管操作：构建、入口、行为、工具箱、守门、验收与排障。

壳是 **Electron 44 薄壳**（`tools\gaea-desktop-shell\`）：只给 Gaea 自己的 Web 界面一个归 Gaea 的原生窗口。页面就是 3094 上的那一份，服务照旧由 `scripts\start-v5-app.ps1` 保障；手机壳的局域网 / 直连 / 隧道入口不受影响。**壳不重新打包 dsh、不做第二个宿主、退出不停服务。**

第二批（0.2.0，同日晚）把官方 Windows 桌面的几处逐条对齐：无原生标题栏 + 覆盖条、系统通知、拖入文件 `@` 路径引用、快捷键登记方式；另补了页内查找、`gaea://` 与任务栏跳转列表、开机自启、壳版本检测、快捷方式与 exe 图标。

第三批（0.2.1，同日深夜）定下桌面端左侧的样子：**退回网页版布局**——一级导轨照旧在左、工作区树照旧按板块过滤，只改两处：导轨在桌面壳里常驻不隐藏；插件 / 插件市场 / 自动化任务 / 上下文洞察回到左列官方面板清单的原位（工作区列表上方）。同夜追加（0.2.2）：**工作区归属做成主区面板**，入口在导轨。细节见「壳的行为 › 第三批」。

第四批（2026-12-28，壳不变仍是 0.2.2；gaea-desktop 1.7.0、侧栏包 1.6.0）改的是点板块这件事与归属的存放：**点板块不再新建会话，切到各自板块的首页；左列不跟着折叠；工作区归属存在宿主、桌面壳 / 浏览器 / 手机共用一份**。细节见「壳的行为 › 第四批」。

0.2.3（2026-12-28 上午）补的是**壳与宿主同生共死的那一头**：页面在位而宿主整个没了（拉起宿主的程序退出、崩溃、被结束）时，壳会守望到并在约 45 秒后自动重新交接、经启动器把宿主拉回来；同批启动器的六处 spawn 改成真正脱离调用者的 Windows Job。细节见「壳的行为 › 宿主守望」与「排障」头两条。

## 前置（一次性）

```powershell
cd C:\AI\Gaea\tools\gaea-desktop-shell
npm install            # 锁 Electron 44.11.5 与 rcedit，写 package-lock.json
```

- Node 在仓库根已有；不需要 Rust / Go / .NET。
- **Electron 包不带 postinstall**：二进制（约 330 MB）是它第一次被调用时按需下载的（走 `.npmrc` 里的 npmmirror，`@electron/get` 有缓存）。`npm install` / `npm ci` 之后 `node_modules\electron\dist` 还不存在是正常的——`build.mjs` 会先核、缺了就调它自己的 `install.js`。干净树验证走的就是这条路。
- `rcedit`（出包依赖）自带可执行件，不联网、不装服务；上游仓库已归档不再维护，钉 `^5.0.2`。
- 品牌图标 `runtime\gaea.ico`（9 档：16 / 20 / 24 / 32 / 40 / 48 为 DIB，64 / 128 / 256 为 PNG）与 `runtime\gaea-icon.png`（256）由 `scripts\make-gaea-ico.mjs` 生成（底图 `plugins\gaea-desktop\assets\gaea-icon-512.png`；缩放借用 Electron 的 `nativeImage`，逐级对半缩，小工具 `tools\gaea-desktop-shell\icon-resize.cjs`）。构建时缺会自动生成；`--self-test` 验 ICO 拼装与回读。

## 构建

```powershell
node tools\gaea-desktop-shell\build.mjs
```

产物 `runtime\desktop-shell\`（不入库，368 MB）：`Gaea.exe`、`resources\app\`（壳源码）、`resources\gaea.ico` / `gaea-icon.png`、`version.json`。

- `Gaea.exe` 是 electron.exe 改名后经 **rcedit** 换上品牌图标与版本信息（产品名 Gaea、描述「Gaea 桌面端」、文件版本 0.2.3.0）——资源管理器里的文件图标、属性页、开始菜单搜索结果看的就是它。代价：Electron 原厂的代码签名随之作废，状态是干净的「未签名」（本机自建件本来也不签名）；`LegalCopyright` 不动，随包的 LICENSE 照旧满足 MIT 署名。
- 壳在运行时重建不停进程：被占用的文件改名 `<名>~` 让路，下次构建与下次壳启动自动清。
- 托盘菜单「重建桌面壳」在壳里一键做这件事，完了重启自己（只保留 `--autostart`，调试口与交接地址不带过去）。

`runtime\desktop-shell\Gaea.exe` 也是启动器的开关——**在位时启动器开壳，不在位时照旧开浏览器**。

## 入口与快捷方式

| 入口 | 指向 | 谁维护 |
|---|---|---|
| 桌面 `Gaea.lnk` | `runtime\desktop-shell\Gaea.exe` | 壳自己（见下） |
| 开始菜单 `Programs\Gaea.lnk` | 同上 | 同上 |
| `scripts\start-v5-app.ps1`（不带旗标） | 服务保障 → 壳在位开壳，否则浏览器 | 启动器自己 |

- 两条快捷方式都直接指向壳、都带应用身份标记 `com.gaea.desktop`：**开始菜单那条是 Windows 系统通知的归属依据**（名字、图标、点了算谁），桌面那条就是双击的入口。壳自己会连服务，所以不用再经过 PowerShell 启动器。
- 壳在**打包态、正式用户数据**下每次启动核一遍：缺就建、挪了位置就按新位置重写。手动：`powershell -File scripts\install-gaea-shortcut.ps1`（调 `Gaea.exe --install-shortcuts`，`-Force` 强制重写；不开窗口、不走单实例）或托盘菜单「创建桌面与开始菜单快捷方式」。
- 2026-12-27 之前桌面上指向 PowerShell 启动器的 `gaea.lnk`（网页端入口）已由壳自动识别并删除——判定条件写死为「目标含 powershell 且参数里有 start-v5-app.ps1」，别的快捷方式不碰。
- 想回浏览器入口：启动器带 `-Browser`，或删掉 `runtime\desktop-shell\`（启动器三选一的细节不变：`-NoOpen` 只打印一行 `GAEA_URL=`）。

## 壳的行为

### 宿主守望（0.2.3，2026-12-28 上午）

用户报「文学板块无法加载书架和历史会话」。文学板块本身没病——真因是**整个宿主没了**：12-27 18:30 那次冷重启是经 ZCode 会话跑的启动器，而 ZCode 的 Bash 工具把命令跑在一个 `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` 且禁 breakaway 的 Windows Job 里，`Start-Process` 起的宿主整树与 natapp 看门狗都继承了这个 Job；08:52 用户从托盘退出 ZCode，宿主被静默杀死（无 stderr / 无 WER / 无事件 / 无退出行）。壳此前只认「加载失败 / 401 / 渲染进程退出」三路重连，页面在、宿主没了就一直停在离线页。

- **壳这边（0.2.3）**：`src\host-watch.js`——应用页面就位时每 15 秒探一次匿名图标路由（`probeHost`），连续 3 次不应答就 `scheduleReconnect(0)` → `openGaea`：宿主不在位时它会交给启动器把宿主拉回来。只在页面就位时守望（启动中 / 连接页 / 失败页 / 退出中都不算）；系统唤醒后重新计数（回环网络栈与宿主都可能要一两拍）。15 秒 × 3 是刻意留的：宿主只是短暂重启的话页面自己会连回来，守望不动，也避开一次正常重启的停机窗口。调试口 `__gaeaShellDebug.hostWatch`（`misses` / `running`）。
- **同批修掉的既有缺陷**：「两分钟内至多自动重连三次」的计数原先清在页面加载**之前**——启动器给了地址而页面加载失败时计数已归零，保护形同虚设，「加载失败 → 重连 → 启动器 → 再失败」会无限转（活体首轮里转了 11 次）。改到页面真加载成之后才清（守门 `reconnect-cap-after-load`）：启动器拉不起来时三次后停在失败页，等人在托盘点「重新连接」。
- **启动器那边**：`scripts\detached-spawn.ps1` 的 `Start-Detached`——调用者在 kill-on-close Job 里时经 WMI `Win32_Process.Create` 建进程（由 WmiPrvSE 创建、在 Job 之外；环境变量整表显式传递，WMI 不继承调用者的环境），别处照旧 `Start-Process`，WMI 失败也回退到它。`scripts\start-v5-app.ps1` 六处 spawn（宿主包装 / natapp 客户端 / natapp 看门狗 / caddy / 开壳 / 开浏览器）一律经它；另加 150 秒冷启动宽限——端口被一个不是自己拉起的、年龄不到 150 秒的 dsh web 进程占着时等它而不杀（壳会守望之后，第二个启动器可能撞上正在进行的重启，没有宽限两个启动器会互杀）。**从今往后经 ZCode（或任何 agent 工具的 shell）重启 3094，宿主不再随那个程序退出而死。**
- **守望落在刻意重启的冷启动窗口里（2027-01-01 根因钉死）**：壳开着的时候每次刻意重启都会触发守望——停宿主到新宿主应答要 50 多秒，守望 45 秒就到，于是第二个启动器在「进程在、端口还没在听」的窗口里进来，看端口关着就又拉起一个 dsh web：它撞口 `EADDRINUSE`、写出一份 2497 行的 `home\logs\startup-*.log` 诊断后退场（留档的五份 startup 转储从 12-22 起全是这个形态；12-30 记的「双份 launch 日志是两段瞬态」是误诊）。结果一直无害——150 秒宽限保证两个启动器不互杀、活下来的是先起的那份——但每次白拉一个宿主。**启动器已修**：端口没在听时先扫进程表（`Find-DshWebBooting`，命令行形状与监听者身份证同一个函数），有宽限期内、本端口的 dsh web 进程在启动就等它就绪，不再 spawn；查询出错放行到老路。回归 `node scripts/host-smoke/launcher-boot-wait.test.mjs`（假进程表 + 宽限判定对照 + 静态钉子，21 项）。**验证判据**（壳开着重启一次）：那次只有一份 `v5-app-launch-*.log`、没有新的 `startup-*.log`，而 `natapp-watch-*.log` 仍多一份（证明第二个启动器确实来过、只是没再拉宿主）、`desktop-shell.log` 里交接照旧发生。
- **活体**（`scripts\desktop-shell-host-watch.mjs`，假宿主 + 假启动器 + 探针壳，不碰真宿主）：关掉假宿主 38 秒后壳日志 `宿主连续 3 次不应答…重新交接 → 交给启动器 → 已连接（启动器）`；再关一次且不重开 → 三轮加载失败后 `两分钟内自动重连已达三次，停止自动重连`，停在失败页。真宿主侧：09:20 经新启动器在 ZCode Bash 里拉起，服务树的根 `parent = WmiPrvSE.exe`，ZCode Job 的成员表里没有任何 Gaea 服务进程。

### 第五批（2027-01-01）：左列交还官方 ui-sidebar + 悬浮导航条

用户令「gaea 的左侧面板能不能改成官方插件，导轨变成单独的悬浮导航条，同时保留工作空间的筛选」。壳本身没动（0.2.3）；`scripts\fork-sidebar.mjs`（对官方 `@deepseek-ai/dsh-client-ui-sidebar` 压缩包做字符串手术的 fork，基座每升一次都要重新找锚点）**已删**，`plugins\gaea-sidebar` 重写成 2.0.0（自带 esbuild `build.mjs`，`client\` 下的源码即真相），`gaea-desktop` 1.11.0。**profile 补丁里 `ui-sidebar` 的停用行撤了**（单次写入、宿主自己热重载即生效，3094 没重启）；客户端包按盘上文件出包，页面重载即拿到。

- **左列 = 官方 `ui-sidebar` 原样**：品牌行（Gaea 标 + 名字走 `sidebar.brand.*` 槽）、新会话、面板清单、工作区树、底部账号菜单全是官方件。官方面板清单（工作区树上方）照旧列 插件 / 插件市场 / 自动化任务 / 上下文洞察 / 造价数据库 / 方案库；入口在悬浮导轨上的 8 个 Gaea 面板（首页 / 文学 / 绘梦 / 众神殿 / 模型中心 / 工具箱 / 记忆库 / 工作区归属）按行从清单里摘掉——官方侧栏没有「默认不钉」的口子（钉选表在它内存里），只能用常驻样式 `[class*="_frame"] nav > div:has(> button[aria-describedby][aria-label="<名>"]){display:none!important;}` 摘行：选择器锚在面板行上，上游改了行结构最坏是这几行重新露出、不会多藏。
- **悬浮导航条**：登记进上游布局的**壳层槽 `shell.overlay`**（追加条目 `gaea-rail`，与官方自带的浮层并列、不替换谁；那一层 `position:absolute; inset:0; pointer-events:none`，直接子元素 `pointer-events:auto`）。停靠层 0 宽不占布局，导轨 56px 固定视口左缘、`translateX(-103%)` 藏在视口外，左缘 10px 触发带悬停弹入（190ms，收回带 300ms 延迟防误滑），顶边让出 `--dsh-frame-top-clearance`（桌面壳标题栏模式下 40px），手机档（视口 <768）不画。**独立于左列的展开 / 收起**：浏览器模式收起 56px / 桌面壳标题栏模式收起 0px（上游自己的口径，不再改官方栅格），收起态导轨首钮是「展开侧边栏」。上游在标题栏模式自己的左上角也有侧栏开关钮，收起后不只有悬停一条路。
- **条目组件必须把槽注入的标准属性原样转发**（`<RailDock {...props} ctx={ctx} />`）：漏转 `{...props}` 时导轨拿到空快照，树过滤器把全部行判成「不在板块」藏光——活体首验抓到的，守门 `rail-floating-overlay` 钉着。
- **板块标签挪到新会话行旁**：官方 `sidebar.session.action` 是 hoc 槽（官方新会话钮作 children 传入），占位者必须原样渲染 children、在旁边画 `data-gaea-board-chip`（收起态 `wide=false` 不画）。
- **板块行为全保留，改走源码**（`plugins\gaea-sidebar\client\`）：`boards.ts` 目录与板块状态（对外契约逐字不变：`window.__GAEA_BOARD__` 等三个全局、`gaea.board-current.v2`、事件 `gaea-board-changed` / `gaea-open-board`）；`rail.tsx` 导轨 + 工作空间树按归属过滤（常驻 `<style>` 按官方树的 `data-row-key` 生成规则，面板型板块不过滤、隐私书任何板块都摘）+ 板块跟随活动面板 + 进板块自动展开 + 文学建书；`policy.ts` 新会话按板块预设——**装在 `uiWorkspace.startSession` 一处收口**（官方新会话钮 / 快捷键 / 树行「在 X 中新建会话」全汇到它；装在 cordis 可追踪代理的本体上 `Symbol.for('cordis.original')`，挂代理上装不住；显式带 `agentPreset` 的调用与面板型板块原样放行；判断「板块有没有工作区」前先等归属跟宿主对过）。
- **rAF 兜底**：内置浏览器窗格「visible 但不绘制」，rAF 1.5 秒零触发（实测）——树过滤的重算原先只挂 `requestAnimationFrame`，后到的行（「未分组」）永远等不到重算而露出来。现在 `scheduleFrame` 并排挂 rAF 与 200ms 定时器、谁先到谁执行；全幅视图折左列同一只。**教训**：页面上任何「等下一帧再算」的逻辑，在被遮挡 / 后台的 webview 里都可能永远等不到。
- **手机档「更多 → 设置」按官方 DOM 重写**：官方侧栏列里**没有**独立的设置钮，设置入口在列底部的「账号菜单」（列里最后一枚 `aria-haspopup="menu"` 钮，行菜单与「更多」也是 menu 钮、不能点到）→ 页级菜单里的「设置」项（指针打开时上游不打 `data-dsh-automatic-focus`，按文案认：「设置」后不接另一个汉字）→ 全屏模态的设置面板。链 = 开抽屉（官方收起态的开关是 `button[data-sidebar-toggle]`「打开侧边栏」，fork 时代的 `data-sidebar-opener` 已不存在）→ 点账号钮（不连点）→ 点「设置」→ **同步收抽屉**（设置模态挂上来后它的焦点陷阱给侧栏列打 `inert`，之后点它的钮不动，轮询那一刀要等上游自己放开、晚约一秒；面板是页级模态、不在侧栏列里，抽屉收了它照样在，关掉设置直接回页面）。两段轮询改短定时器（同上 rAF 坑）；期限按「有进展就续」算（抽屉开了 / 账号钮点了之后各再等两秒，总上限六秒——菜单弹出慢的页面也走得到）。`openDrawer` 同一枚开关钮，底栏再点当前板块 = 开抽屉照旧。
- **守门 / 冒烟随行**：`check-desktop-shell` 从「钉 fork 压缩产物」改成「钉 `client\` 源码 + 官方件在场」，45 条钉子逐条改坏全中（新：`official-sidebar-restored` / `rail-floating-overlay` / `board-chip` / `panel-list-rail-only` / `session-policy` / `tree-filter` / `rail-board-behavior`）；`check-patch-yaml` 的板块目录块改读 `boards.ts / policy.ts / rail.tsx / index.tsx`，并钉补丁不得停用 `ui-sidebar`；`verify-all` 删「fork-sidebar 语法」步（41 → 40）；面板冒烟新增 `sidebar.mjs`（46 断言 + `late-host` 变体 7：注册面 / 点板块不建会话 / 三类行过滤 / 隐私 / 文学建书链 / 新会话策略四种放行 / 板块跟随 / 收起态 / **rAF 不跑时 450ms 内被规则盖住** / 新工作区自动归入），`phone.mjs` 的设置直达场景照官方 DOM 重摆（变异对照：选择器退回 fork 旧标记恰好红三条）。
- **活体**：内置浏览器 1280×720（桌面）与 390×844（手机）两档 + 探针壳（标题栏模式，真指针）：悬停弹入 / 移开收回、收起 0px + 「展开侧边栏」钮、点板块开板块首页且树按归属过滤（造价只见 5 个）、记忆库不过滤、活动面板反推板块、手机底栏切板块抽屉不展开、「更多 → 设置」终态 = 设置面板开着 + 抽屉已收。
- **没动的**：聊天板块左列树在「默认工作区」没归入聊天时是空的（fork 时代同样如此——树只按归属过滤，聊天不特判）；`_shared\client\boardAssignments.ts` 与 `gaea-pantheon` 里几处注释仍提 fork（纯注释，免升版）。

### 第四批（2026-12-28）：点板块不建会话 + 板块首页 + 归属各端共用

用户令「点击板块不再新建会话，切到各自板块的首页，同时工作空间列不用折叠。归属要各端共用」。壳本身没动（0.2.2），改的全在网页侧与宿主半边；**页面重载即加载，宿主半边靠一次主补丁重载生效**（见下方「活体」）。

- **点板块 = 切板块 + 开它的首页，仅此而已**（`scripts\fork-sidebar.mjs` 的 `openBoard`）。此前点一次工作区型板块会开两个 0 轮空白会话（`openWorkspace` 一个默认档 + `startSession` 一个板块预设档）并把左列收起；造价 / 方案还各自有一张「启动器」面板，一挂出来就再起一个。现在：会话型的四个板块（聊天 / 编程 / 造价 / 方案）开**板块首页**；文学（书架）与众神殿自带的主区面板就是它们的首页；入口面板型板块照旧只开面板。`openBoard` 里不再有 `openWorkspace` / `startSession` / `toggleSidebar`（守门 `board-click-no-session` 钉着）。
- **左列不跟着折叠**：上游 `selectPanel` 本身不动侧栏，原先的收起 / 展开全是 fork 自己调的 `toggleSidebar`——现在点板块、点导轨上的「Gaea 首页」都不动它，列照用户留下的样子（要收自己点列头的收起钮）。唯一保留的自动动作是众神殿：在收起态点它会把列展开（它的会话树要看得见）。
- **板块首页**（`plugins\gaea-desktop\client\boardHome.tsx`，main 槽 `gaea-board-home`，不进官方面板清单——入口是导轨上的板块本身）：板块标题与一句话说明、主按钮「新会话」、快捷开始三个（点下去**预填进输入框、不直接发**——走上游 `startSession(workspaceId, { agentPreset, prompt, whenDraftExists: 'replace' })`，不再戳 DOM）、「继续「最近的一个会话」」；名下工作区与左列同一口径（归属里有这个板块的；聊天在谁都没归属时退回 `default-workspace`）。（这是 1.7.x 的首版结构；1.8.0 已把会话从工作区卡里拆出，见下一条。）板块名下没有工作区时是空态：「去归属」（切到工作区归属面板）与「新建「板块」工作区」（经 fork 挂的全局桥 `window.__gaeaBoardCreateWorkspace`：板块名同名的目录不在默认工作区根下就建一个、注册并归入本板块，建完直接起会话）。**板块默认工作区的首建从「点板块」挪到了「点新会话 / 新建工作区」**：列头的「新会话」在板块还没有工作区时先建工作区再按板块预设起会话（`createBoardWorkspace`，原 `switchBoard` 的建目录部分，不再顺带开会话）。
- **板块首页视觉重做（2026-12-28 下午，gaea-desktop 1.8.0）**：用户指出首版「就是工作空间的回放，非常低端」，要求聊天 / 编程 / 造价 / 方案四块简约大气、有高级感、不硬编码颜色。现在首页先给板块气质与开始入口，再给内容：左侧是板块大字标、主张与一句说明，右侧是双层面板的「新会话 / 继续上次 / 三个快捷起点」；下方「最近继续」把名下所有工作区的有效会话**跨工作区聚合成 6 条**（空白 / 子代理 / 归档仍不列，按更新时间倒序），工作台只留名称、路径、会话数与「新会话」的紧凑卡片，不再逐工作区回放会话。四个板块共用一套版式与一个强调色，只用各自的中文大字、英文题签和线稿母题区分。颜色全部来自 DSH 语义令牌与 `color-mix`，无 `#hex` / `rgb` / `hsl` / 命名色；`board-click-no-session` 守门同步拦住回写。交互与数据口径未变，`board-home.mjs` 五个变体（默认 / empty / offline / fresh-profile / late-host）全绿；另用隔离渲染页检查了明暗主题、1100px 窄桌面、移动端宽度与空态。
- **造价 / 方案的启动器面板撤下**：`CostLaunch` / `ProposalLaunch`（main 槽里一挂出来就按板块预设起会话、带 12s 看门狗与重试面）连同它们在官方面板清单里的「造价」「方案」两项一起删除——点板块开的是板块首页，「新会话」按 `cost` / `proposal` 预设建档。顺带删掉方案包里从没被挂过的死组件 `ProposalHome`（启动器撤下后它成了 `startProposalConversation` 的最后一处引用——守门抓到的）。造价数据库 / 方案库两张会话页签不受影响（仍经门卫挂在会话里）。
- **归属存在宿主、各端共用**（此前只在各浏览器配置的 `localStorage` 里，桌面壳 / 浏览器 / 手机各一份）：
  - 宿主半边（`plugins\gaea-desktop\lib\index.js`）：`GET /api/gaea-board-assignments` 回整表；`POST` 收 `{ assign?: { 工作区id: 板块名[] }（按键整替，空表 = 移出所有板块）, settle?: [id]（记成「已定」）, import?: { assignments, settled } }`，回合并后的整表。整单在一个串行段里读-改-写（两端同时改不同的键互不覆盖），落 `home/storages/gaea-desktop/board-assignments.json`（tmp+rename；坏文件挪到 `.corrupt-<时间>` 后从空表重来）。`import` 是各端首次接入时把本地旧数据并进来用的：**宿主这一键为空才采纳**，先到的那一端定底、后到的只补缺。
  - 共享客户端模块（`plugins\_shared\client\boardAssignments.ts`，被多个插件的包各打一份，实例挂 `window.__gaeaBoardAssignments`——全页面只有一份缓存、一个轮询）：读是同步的（首屏用 `localStorage` 的旧键当缓存）；写按键送宿主、以宿主回的整表为准（先乐观更新）；页面回到前台 / 每 15 秒拉一次，别的端改了这边就跟上；宿主路由不在（旧宿主半边 / 回包不是归属表）时退回 `localStorage` 口径，界面照常能用。
  - **迁移的顺序是个坑**（复核时抓到）：路由可能晚于页面起来（先发了客户端包、宿主半边后热重载）。页面起来那一刻把本地旧数据 capture 进内存，之后每一次拉取 / 写入都**先并旧数据再以宿主为准**——顺序反了会拿宿主（可能还是空的）那一份把本地缓存盖掉，旧数据从此没了。回归 `board-home.mjs --variant=late-host` 钉着。
  - 读写方全部改经共享模块：fork 侧栏（字符串补丁包，不能 import，走 `window.__gaeaBoardAssignments`，没有就退回本地）、工作区归属面板、众神殿 `assignPantheonWorkspaces`、造价 / 方案（它们不再直接读这个键）。`settled` 照旧跟着每次写入走（守门 `workspace-assign-settled`）。`localStorage` 的 `gaea.board-workspaces.v1` 还在写（首屏缓存 + 旧数据来源），另有一枚 `gaea.board-workspaces.host-migrated.v1` 记「本配置已并进宿主」。
- **顺带修的工具箱缺陷**：宿主配置重载（主补丁 / 插件页回写）会把工具箱宿主半边重新 apply 一遍，那一刻重组还在进行、`ctx.get` 回空——抓到的空服务句柄一直留到下次重启，能力面恒为 null、面板里「原生 0」。现在 `buildFace` 每次经本插件的 ctx 现取（`refreshServices`），重组完成就能拿到现行的注册表与工具面。
- **活体**：`home/profiles/web/cordis.patch.yml` 在 00:13 被运行中的宿主（插件市场）回写过一次 → 宿主自己重载了宿主半边，新路由那时就活了（我没动主补丁）；为了把工具箱修复吃进活体，又按老办法在 `home\cordis.patch.yml` 加了一行重载标记（当晚第二次重载）。重载后工具箱能力面 11 个预设的原生 / MCP 工具数齐全（造价 31、方案 37 + sculta 4、文学 25、编程 sculta 4），归属路由 200。引擎当时都没在跑（重载会清引擎托管登记，事前核过）。

**共享表被测试配置带脏的经过与纪律**（2026-12-28）：路由在 00:13 就活了，而探针壳（隔离配置，`localStorage` 里是此前各轮测试扫出来的测试归属）在 00:16 重载时把自己那份旧数据并了进去——正式壳的页面还在跑旧包、没并，于是共享表先被探针的测试归属定了底。处置：读正式壳 localStorage 的最新值（`desktop-shell-ls-peek.mjs`，13 次写入取最后一次：20 个工作区、12 个已定），经路由按键整表覆盖回正式壳的值（31 个键里改 24 个），再逐键对账「宿主 == 正式壳」。**纪律**：① 归属改成各端共用之后，**任何跑着新包的页面都会往同一张表里写**——探针 / 内置浏览器这类测试配置在宿主半边起来之前先把本地的 `gaea.board-workspaces.v1` 清掉再重载（旧数据为空，并进去的就是空的）；② 让正式壳先并入（正式壳页面重载拿新包之后再动测试配置）；③ **验证共享表只用读 + 完整可逆的写**——`assign` 空表可逆，`settle` 不可逆（没有「取消已定」的动作），别拿 `settle` 当探针（当晚就这么留下过两枚测试键，只能直接改文件摘掉）。

### 第三批（0.2.1）：左列与导轨

**定案 = 网页版布局**（用户令「退回网页版」）：一级导轨在左列左侧、工作区树按当前板块过滤，与浏览器里完全一致。中途试过三种「桌面壳另起一套左列」的做法都被否了（见「没做的」），代码已全部撤回。网页侧只改两处，都在 `scripts\fork-sidebar.mjs`（产物 `plugins\gaea-sidebar\lib\client.js`，1.3.1 → 1.4.0）；**3094 不用重启，页面重载即加载**（Ctrl+R，浏览器里同理；还是旧样子就 Ctrl+Shift+R 硬重载）。

- **导轨常驻左侧不隐藏**。根因在上游布局（`dsh-client-ui-layout`）：标题栏覆盖条模式下，「收起的侧栏」是整列 0 宽——
  `const collapsedWidth=!sidebarOccupied||drawer||darwin||windowsTitlebar?0:56`——官方靠标题栏上一枚切换钮代替收起态的窄条。Gaea 的一级导轨就住在那一列里，列一收（开入口面板时自动收起、全幅面板自动收起、用户手动收起）就被 `overflow:hidden` 夹没。
  修法在 fork 尾部：只在 `html[data-windows-titlebar]` 下（浏览器没有这个标记，不受影响——浏览器里收起态上游本来就留 56px 窄条），`MutationObserver` 盯布局框的行内列宽，处于收起态时把第一列从 `0px` 改回 `56px`（顺带把 `--dsh-windows-sidebar-width` 从 `0px` 改回）。上游每次渲染都会把列宽写回去，所以要盯着；自己的写回不会再触发改写（只认开头的 `0px`），不成环。
- **另一半：窗口不许缩进抽屉模式**。视口窄过 1024（上游 `SIDEBAR_AUTO_COLLAPSE`）时整个侧栏连同导轨会被收进抽屉——壳的最小窗口宽度从 900 提到 **1024**（`window-state.js` 的 `MIN_SIZE`）；旧版存下的窄窗口抬到最小宽度，右缘探出屏幕的拉回屏内，用户自己摆的半出屏窗口照用。
- **插件 / 插件市场 / 自动化任务 / 上下文洞察回到工作区列表上方**。官方侧栏有一份「钉住的面板」清单，渲染在「新会话」行与工作区树之间；fork 给它种的 `NO_PANELS` 现在只列 Gaea 自己的面板与首页（不钉——入口在导轨上，列里再列一遍是重复，留在「更多」里），DSH 四件照旧钉着，原先藏掉这份清单的样式撤了。展开态的导轨只有 首页 + 10 个板块；**收起态**（列里看不到清单）导轨上保留这四件入口（分隔线以下）。
- **入口面板型板块的列**（Gaea 首页 / 绘梦 / 模型中心 / 工具箱 / 记忆库）：列里没有工作区树，也就没有官方面板清单——列里补一排「工具」入口（`data-gaea-tool-rows`），板块头与「入口面板」说明之下。（第三批时点导轨进这类板块会顺带把侧栏收起；**2026-12-28 起不再收起**，见第四批。）

- **工作区归属是主区面板**（同夜追加，壳 0.2.2、gaea-desktop 1.6.0、侧栏包 1.5.0；用户令「像工具箱这种一样，把工作空间归属做成一个面板」）。导轨末尾多一项「工作区归属」（fork 的 `RAIL` + `__GAEA_BOARD_META`，面板型），点开在主区整面显示：每个工作区一行，点板块标签勾选或取消（可多板块共用），带「全部 / 未归属 / 按板块」筛选与搜索；书库（`C:\AI\tuwen`）下的工作区按左列的路径规则固定列在「文学」下，标签画成锁定。面板本体在 `plugins\gaea-desktop\client\workspaceAssign.tsx`，与工具箱同构（main 槽按板块 id + `sidebar.panellist` 登记）。**归属数据与左列工作区树是同一份**——第三批时是 `localStorage` 的 `gaea.board-workspaces.v1`（**2026-12-28 起真源在宿主、各端共用，见第四批**；这个键只剩首屏缓存），写后广播 `gaea-board-assignments-changed`，左列过滤器即时重算；键名与事件名两边逐字一致，守门对账。原先只在列头（聊天 / 入口面板型板块 / 收起态都点不到）的归属弹窗整套撤掉。同一项在首页卡片、手机「更多」、壳的任务栏跳转列表（「工具」行）里都有，`check-phone-entries` 与 `check-desktop-shell` 钉着四处清单一致。**归属设好重启不能被改回去**（用户抓到的第二个缺陷）：左列的自动归入原先只认内存里「见过的工作区」（每次启动都是空的），工作区列表又晚一拍才到，于是每次加载都把所有没归属的工作区扫进当前板块——取消掉的归属重启就回来了（探针复现：取消「南岸」→ 重启 → 又归回「造价」）。现在归属键里多一栏 `settled`（哪些工作区的归属已定过：用户设的、或此前自动归入过的），启动时的自动归入只认没定过的——这一刻在册的全部记成已定，此后只对此后新建的工作区生效；修后同一实验：重启仍是未归属。**归属键有三处写入**（fork 侧栏、工作区归属面板、众神殿客户端 `assignPantheonWorkspaces`），每一处都必须带上 `settled`——众神殿那处原先会把这一栏冲掉，已修，守门钉着。

真机验收见下方「第三批」表；守门 `check-desktop-shell.mjs` 的「左列与导轨」五条钉着这几处。

### 第二批新增（0.2.0）

- **标题栏照官方 Windows 桌面**：不要原生标题栏（`titleBarStyle: 'hidden'`），系统的最小化 / 最大化 / 关闭以覆盖条压在右上角（高 40 = 官方 `WINDOWS_TITLEBAR_HEIGHT`）。网页侧靠 preload 打的 `html[data-windows-titlebar]` 与 `--dsh-windows-titlebar-height` 让位——上游 AppFrame 自己会留出拖拽条、内容区圆角、侧栏切「标题栏模式」，一行网页代码没改。覆盖条的底色与符号色由 preload 读页面主题上报、随深浅色切换；全屏时同步 `data-fullscreen`，让位取消。连接页自带拖拽条。**不打 `data-platform`**：那个标记会让上游快捷键系统切到桌面运行时、等薄壳没有的原生键盘契约。
- **在浏览器中打开**：标题栏条右侧的按钮（紧贴系统按钮左侧）、托盘菜单、失败页都有。浏览器没有壳的 cookie，壳给它一条带凭据的交接地址——现成的直接给，宿主不在位也照走启动器（那条路本来就是为浏览器准备的）。
- **拖入文件 → `@` 路径引用**（官方 preload 同一份契约 `__DSH_HOST_PATHS__.pathFor`）：拖 / 选进输入框的文件给出宿主机上的真实路径，网页把它写成 `@C:\…` 引用而不是上传；**拖文件夹从此可用**（网页里是「仅桌面端支持」）。页面自己用字节构造的 File 拿到空串、照旧上传；只有 Gaea 自己的页面暴露这座桥。
- **页内查找**：Ctrl+F 开查找条，Enter / Shift+Enter 下一个 / 上一个，F3 / Shift+F3 同义，Esc 关；大小写开关；计数「当前 / 总数」。查找条画在 preload 的隔离世界里（closed shadow root，主题跟页面底色）。**快捷键登记在不可见的菜单项上**（官方 Windows 菜单的做法）——加速键只在页面自己没处理这个键时触发：上游侧栏的源码预览里 Ctrl+F 归编辑器的「文件内查找」，其余地方归壳。Alt 叫不出菜单栏。
- **`gaea://` 协议**：`gaea://open` 找回窗口，`gaea://board/<板块id>` 找回窗口并进入那个板块（与首页卡片同一条 `gaea-open-board` 事件）。壳在跑时经单实例转交；壳没跑时先起壳、连上后再进。协议只在打包态登记，每次启动重登记（壳挪了位置也跟着对）。
- **任务栏跳转列表**：右键任务栏图标——「板块」（聊天 / 编程 / 造价 / 方案 / 文学 / 绘梦 / 众神殿）、「工具」（模型中心 / 工具箱 / 工作区归属）、「系统」（记忆库 / 插件 / 插件市场 / 自动化任务 / 上下文洞察）。托盘菜单「进入板块」同一份目录。目录在 `src\boards.js`，守门对账网页首页的 `LAUNCHER_BOARDS`（id / 名称 / 分组逐项一致）。
- **开机自启**：托盘菜单勾「登录 Windows 后自动启动 Gaea」（`HKCU\…\Run`，值名 Gaea）。自启的壳带 `--autostart`：窗口不出，服务在后台起好，通知报一声就绪；点托盘 / 再启动一次 / 深链才出窗口。连接失败一定出失败页。
- **任务提醒**：改用系统通知（`Notification`，官方 `update-attention.ts` 同款写法：先问 `isSupported`、挂 `click` / `failed`，发不出去退回托盘气泡）。答完了 / 在等你确认时窗口藏着或没焦点就发，点通知回到那个会话，等确认时任务栏闪烁。托盘菜单有「任务提醒」开关（只管通不通告，托盘的在跑计数照旧）。在场不吵、一轮不足 10 秒不吵、同会话两分钟内不重复。
- **壳版本检测**：仓库里 `tools\gaea-desktop-shell\` 的源码（`src\` 全部 + `build.mjs` + `package.json`）比运行中的 `version.json` 新 → 启动时通知一声，托盘菜单那项标成「重建桌面壳（源码有更新）」。

### 第一批起就有

- **连接**：先走毫秒级快路径（探 `/gaea-desktop/icon-256.png` → 读 `home\run\web-url.txt` → 带它发的 cookie 再请求根路径，200 才算凭据活着），不成就交给启动器 `-NoOpen`。启动器跑的时候窗口停在本地「正在启动 Gaea…」页，好了自动进界面；失败停在「连不上 Gaea」页，带原因与「重试 / 在浏览器中打开」。页面报 401/403 或连不上时自动重新交接，两分钟内至多三次。
- **窗口**：默认 1440×900、最小 1024×600（0.2.1 起从 900 提上来，原因见「第三批」）；位置 / 大小 / 最大化记在 `%APPDATA%\gaea-desktop-shell\window-state.json`。旧版存下的窄窗口抬到最小宽度，右缘探出屏幕的拉回屏内。
- **单实例**：再点一次图标只是找回窗口（Electron 的单实例锁按用户数据目录算）。
- **关窗**：默认先问「隐藏到托盘 / 退出 Gaea / 取消」，可记住；托盘菜单有「关闭窗口时直接退出」。两种选择都**不停服务**。
- **托盘**：常驻，单击找回窗口；悬停提示带「N 个会话在跑 / 在等你确认」。
- **外链**：外部 http(s) 交系统浏览器，其余协议拒绝；登录流程的 `about:blank` 弹窗放行成子窗口（同样加固）。拖文件到页面没接的地方，Chromium 默认想「打开这个文件」，壳一律拒。侧栏内嵌浏览器（`<webview>`）不开。
- **权限按源放行**：麦克风、剪贴板读写、通知、全屏、指针锁只给 `http://127.0.0.1:<port>` 的页面。
- **下载**：与浏览器同款弹保存对话框。
- **快捷键**：F12 / Ctrl+Shift+I 开发者工具、Ctrl+R 重载（Ctrl+Shift+R 忽略缓存）、Ctrl+0 / +/- 缩放、F11 全屏。
- **窗口进托盘后页面照常跑**（不节流）。

## 真机工具箱

```powershell
node scripts\desktop-shell-probe.mjs launch [--cold <假启动器.ps1>] [--no-url] [--autostart]   # 带调试口起壳（隔离用户数据）；--autostart 不出窗口、留在托盘
node scripts\desktop-shell-probe.mjs status            # 窗口与壳状态（主进程）
node scripts\desktop-shell-probe.mjs eval '<js>'       # 主进程表达式；globalThis.__gaeaShellDebug：windows / close / show / hide / quit / openGaea / openBrowser / find / deepLink / autostart / stale / shortcuts / toast / relaunch / hostWatch
node scripts\desktop-shell-probe.mjs page '<js>'       # 页面表达式（CDP）
node scripts\desktop-shell-probe.mjs shot <out.png>    # 页面截图（拍不到原生覆盖条上的系统按钮）
node scripts\desktop-shell-probe.mjs key <ctrl+shift+f3>   # 合成按键（认 a f r i f3 f11 f12 escape enter tab）
node scripts\desktop-shell-probe.mjs click <x> <y>     # 页面坐标点击
node scripts\desktop-shell-probe.mjs hover <x> <y> [等待毫秒]   # 真指针悬停（不按下）——验悬浮导轨的悬停弹入 / 移开收回；JS 派发 mouseover 不算
node scripts\desktop-shell-probe.mjs type <text>       # 往焦点元素输入文字
node scripts\desktop-shell-probe.mjs drag <x> <y> <文件…>   # 把本机文件拖到页面上（先在页面挂 dragover 的 preventDefault）
node scripts\desktop-shell-probe.mjs quit              # 退出并核实进程已清
node scripts/desktop-shell-stage.mjs gaea-sidebar=<候选包> gaea-desktop=<候选包>   # 把候选客户端包换进探针壳页面（盘上线上包不动）
node scripts/desktop-shell-ls-peek.mjs "<leveldb 目录>" <键名> [--full]   # 只读：壳的 localStorage 里某个键的历次取值
node scripts/host-raw.mjs GET api/gaea-board-assignments   # 对宿主发原始 HTTP（裸 JSON 的路由用这把；面板路由的信封用 host-call.mjs）
node scripts/blank-sessions.mjs [--archive] [--json]   # 列出（默认）/ 归档空白会话：宿主标空白 + 日志零回合零消息的根会话；上游只有归档、没有永久删除
```

- **验宿主守望**：`desktop-shell-host-watch.mjs` 起一个随机端口的假宿主（服务 `/` 与 `/gaea-desktop/icon-256.png`），用 `DSH_WEB_PORT` 把探针壳指过去、`GAEA_SHELL_LAUNCHER` 换成记录型假启动器（每次调用写时间戳、第 2 次起睡 4 秒给量具重开假宿主的窗口）。场景 A 关假宿主 → 约 30–45 秒后守望触发 → 启动器被调 → 量具按原端口重开假宿主 → 壳「已连接（启动器）」；场景 B 再关且不重开 → 三轮后停在失败页。断言的日志只看本轮启动之后写的行（`desktop-shell.log` 是追加的）。**探针壳一定带 `--autostart`**：不带它的那轮探针窗口显示着假页面，被人随手关掉，守望没来得及触发。自启模式下壳会在连上时发一条静默的「已在后台就绪」通知；场景 B 的失败页按设计一定会弹出来，量具每 2 秒把它收回托盘。工具输出被取消时，壳日志仍是完整证据。
- **验启动器脱离 Job**：`node scripts\host-smoke\detached-spawn.test.mjs`（在 verify-all 里）——真起进程，探针自报所在最内层 Job 的 `LimitFlags`：在 ZCode 的 shell 里跑（kill-on-close Job）时 `Start-Detached` 的探针不得是 `0x2000`、`-NoWmi` 对照必须是 `0x2000`（量具有牙）。要核一台机器上谁在哪个 Job：`QueryInformationJobObject(NULL, 3)` 列本 Job 成员（缓冲区直接给 64KB）逐个对账——`IsProcessInJob(h, NULL)` 在这台机器上对所有进程都回 True，没有区分度。
- **验「各端共用」**：`host-raw.mjs GET api/gaea-board-assignments` 看宿主那份；在探针壳页面里 `window.__gaeaBoardAssignments.read()` 看这一端的缓存、`refresh()` 手动拉一次。跨配置的写只拿一次性假工作区 id 做、做完 `assign` 空表删掉；**别用 `settle` 做探针**（不可逆，见「第四批」末尾的纪律）。Git Bash 会把 `/api/…` 改写成 Windows 路径——路径写成不带前导斜杠的 `api/…`（脚本会补），或加 `MSYS_NO_PATHCONV=1`。
- **「设置好了不保存 / 重启变回去」先看落盘**：`desktop-shell-ls-peek.mjs` 解 Electron 配置的 localStorage LevelDB 日志（正式壳 `%APPDATA%\gaea-desktop-shell\Local Storage\leveldb`，探针壳在 `work\desktop-shell-test\userdata\…`），列出某个键每次写入的值（越靠后越新）。写进去了就是被代码改回去的（2026-12-27 归属重启被改回就是这么钉到的），没写进去才是存储问题。
- **改插件客户端包先预演再写盘**：候选包构建到临时文件，`desktop-shell-stage.mjs` 经 CDP 拦截把它换进探针壳页面的合并包响应（按与盘上现行包逐字相同的那一段换，不能按「下一个模块」切段——合并包里各家包格式不一）；验过再跑真正的构建写 `plugins\*\lib\client.js`，页面重载即加载，用户的壳在那之前不受影响。**别在活页面上调 `window.__ModuleLoader__.load` 注册模块试探**（2026-12-27 实测：注册后探针壳整个退出）。
- 调试口：`GAEA_SHELL_CDP_PORT`（默认 9333，页面）与 `--inspect=<端口>`（默认 9229，主进程）。
- `--cold` 用 `GAEA_SHELL_LAUNCHER` 换掉启动器脚本，**验冷启动 / 失败 / 重试不碰真实宿主**（假启动器 `scripts\desktop-shell-fake-launcher.ps1`；`GAEA_ROOT` 指到空目录才会落到启动器）。
- 验「启动器把地址交给已在跑的壳」要两边同一个用户数据目录：`GAEA_SHELL_USER_DATA=%APPDATA%\gaea-desktop-shell`。
- **合成按键触发不了菜单加速键**（实测 Ctrl+F / F11 / Ctrl+Shift+I 经 CDP 都不触发菜单）；验加速键用 `scripts\desktop-shell-windows.ps1 -PostKey <vk>`（向窗口投递 WM_KEYDOWN，122 = F11、123 = F12、114 = F3；投递带不了 Ctrl / Shift）。Ctrl+F 这类组合键验三段：实键验裸键能触发菜单、页面世界挂监听看 `defaultPrevented` 是 false、调试口 `find()` 验加速键触发后查找条能开。
- 页面起来后先等开机动画放完（或 `click` 一下跳过）再读主题色——动画覆盖层期间读到的是它的颜色。
- 查找条的输入框在 closed shadow root 里，页面世界够不着：`find()` 只管开和聚焦；页内搜索每跑一次都会把焦点丢回正文（已在 preload 里接回来），若中途直接调过 `findInPage`，焦点会被选择区抢走，要 `click` 进输入框再 `type`。
- **通知的实证**：锁屏下看不到 toast，读 Windows 通知平台库——`%LOCALAPPDATA%\Microsoft\Windows\Notifications\wpndatabase.db`（要连 `-wal` / `-shm` 一起拷出来读，最新记录在 WAL 里），`NotificationHandler.PrimaryId` 应为 `com.gaea.desktop`。
- 桌面锁屏或远程隐私屏时截屏只有壁纸、UI 自动化够不着窗口；要看原生窗口用 `scripts\desktop-shell-windows.ps1 -List`，`-DialogEnter` / `-DialogClose` 操作关窗确认框。
- 验深链时页面会真的切板块（第三批时切板块会在真实工作区里预备空白会话；2026-12-28 起不建了）。只想验到「页面收到事件」为止，就先在页面上把 `window.__gaeaShell.emit` 包一层记录器（不往下调），再发深链。

## 守门与测试（都在 verify-all 里）

- `node scripts\check-desktop-shell.mjs`：40 条静态钉子——启动器接线（含 `launcher-detached-spawn`：六处 spawn 一律经 `Start-Detached`、裸 `Start-Process` 只许在 detached-spawn.ps1 的回退那一处）、安全面（渲染进程零 Node / 只认回环源 / 外链外送 / 权限按源 / 不开本地路由 / preload 只暴露 `__DSH_HOST_PATHS__` 且只对自己人 / 每条 IPC 都验发送方）、宿主边界（不杀进程、不直接起 dsh web、重建只跑 build.mjs、凭据不落日志、`host-watch-wired` 宿主守望接线与默认口径 15 秒 × 3、`reconnect-cap-after-load` 重连计数只在页面加载成之后清）、标记契约（UA、桥、字体、进板块走 `gaea-open-board`、两端板块目录一致）、**左列与导轨**（标题栏覆盖条模式下收起态把布局框第一列改回 56px、DSH 四件钉在官方面板清单且清单不再被 CSS 藏掉 / Gaea 自己的面板不钉 / 收起态导轨保留它们 / 面板型板块的列里有工具入口、壳最小宽度 1024、工作区归属面板：导轨入口 / 面板登记 / 跳转列表同一项、归属键与事件名和 fork 逐字一致、列头弹窗不回潮、归属键三处写入都带 `settled`）、**点板块不建会话**（`board-click-no-session`：fork 的 `openBoard` 里没有 `openWorkspace` / `startSession` / `toggleSidebar`，会话型四个板块进板块首页；板块首页颜色只走主题令牌、没有写死色值；造价 / 方案包里启动器组件不回潮、两块不在官方面板清单里）、**归属各端共用**（`board-assignments-hosted`：宿主路由在、共享模块是键名与事件名的唯一定义处、归属面板 / 众神殿 / fork 的写入都经共享模块、没有谁再直接读写那个 `localStorage` 键）、官方对齐（标题栏、不打 `data-platform`、加速键只登记在不可见菜单项、通知写法）、Windows 集成只在打包态（含快捷方式带身份标记、旧入口只认启动器那一种）、出包清单（`src\` 全部在 `SOURCE_FILES` 里、rcedit 在用）。`--self-test` 逐条改坏。
- `node --test "tools/gaea-desktop-shell/test/*.test.mjs"`：75 项纯逻辑单测（地址策略 / 宿主保障 / 宿主守望 / 提醒判据 / 窗口状态 / 设置 / 路径 / 板块与深链 / 版本检测 / 查找查询 / 标题栏颜色 / 快捷方式），不依赖 Electron；其中一条对账官方 `WINDOWS_TITLEBAR_HEIGHT`，一条钉最小宽度等于上游抽屉断点，守望那 10 条用假钟与注入的探测函数（连续 N 次才回调、中途活过来归零、不在页面上不探测、探测抛错按不应答计、唤醒重置、start 幂等 / stop 清定时器）。
- `node scripts\host-smoke\detached-spawn.test.mjs`（verify-all 单列一步「启动器脱离 Job 回归」）：真起进程验 `Start-Detached`——WMI 路径的探针不在 kill-on-close Job（LimitFlags ≠ `0x2000`）、`-NoWmi` 对照必须在（量具有牙）、环境整表传递、工作目录、返回对象带 `.Id` 且不是数组、WMI 拒建后打出回退并真的走到 `Start-Process`、启动器零裸 `Start-Process`、两份 ps1 纯 ASCII。
- 面板冒烟 `node scripts\panel-smoke\all.mjs`（31 场景；要带依赖目录 `GAEA_SMOKE_NODE_MODULES=%USERPROFILE%\.zcode\smoke-deps\package.json`）里的 Gaea 件：板块首页四个变体（默认 / 名下没有工作区 / 宿主路由不在退回本地 / **路由晚到**——最后一个钉「先并本地旧数据、再以宿主为准」的顺序）、工作区归属面板一场（点标签 → 按键送宿主、带 `settled`）、`shell-bridge-desktop.mjs`（桌面 UA 装桥 + 进板块事件）与 `shell-bridge-none.mjs`（无标记不装）。
- 宿主冒烟 `node scripts\host-smoke\all.mjs`（27 份，各带临时家）里的 `board-assignments.test.mjs`：在真路由上验 GET / POST 的读-改-写口径、`import` 只补宿主为空的键、越界整单拒（400）、坏文件挪 `.corrupt-*`、缺家 503、两端同时改不同的键互不覆盖（15 项）。
- `scripts\make-gaea-ico.mjs --self-test`。
- 干净树验证：`npm ci` → `build.mjs`（含 rcedit）→ 守门 + 自测 + 单测。

## 真机验收记录

**宿主守望（2026-12-28 上午，壳 0.2.3，假宿主 + 假启动器 + 探针壳自启模式，没碰真宿主）**

| 项 | 结果 |
|---|---|
| 宿主活着时守望不误触发 | 连上假宿主后 36 秒：探测在跑、`misses=0`、启动器仍是 1 次 |
| 场景 A：宿主没了 | 关假宿主 38 秒后壳日志 `宿主连续 3 次不应答…重新交接 → 交给启动器`，4.5 秒后 `已连接（启动器）`；之后 20 秒内启动器没再被调 |
| 场景 B：拉不起来 | 再关且不重开：守望触发 → 启动器 → 三轮 `页面加载失败 ERR_CONNECTION_REFUSED` → `两分钟内自动重连已达三次，停止自动重连`，停在失败页（修前同一场景转了 11 次） |
| 启动器脱离 Job（真宿主） | 09:20 在 ZCode 的 shell 里跑 `start-v5-app.ps1 -NoOpen` 56 秒拉起；服务树的根 `parent = WmiPrvSE.exe`；ZCode Job 成员表（25 个，全是 ZCode 与 shell 进程）里 Gaea 服务进程 0 个 |
| 量具 | 守门 39 条 + 负向自测全中；壳单测 75；`detached-spawn.test.mjs` 16 |

**测试留下的**：探针壳在自启模式下发过一条静默的「Gaea 已在后台就绪」通知；探针壳已退出。

**第四批（2026-12-28 凌晨，壳 0.2.2 不变 + 侧栏包 1.6.0 + gaea-desktop 1.7.0 + gaea-cost / gaea-proposal 1.5.0，对运行中的 3094；宿主半边经主补丁重载标记生效、没重启；验完 `verify-all` 35 步全绿）**

| 项 | 结果 |
|---|---|
| 点板块不建会话 | 探针壳里导轨 11 项各点一遍、跑两轮；`session-log-scan --roots-only` 根会话数前后一致（50）。修前同一实验：点造价 / 方案各出一个启动器面板并各起一个空白会话 |
| 左列不折叠 | 展开态点遍 11 项、收起态再点遍 11 项，列宽各自全程不变（众神殿在收起态仍会把列展开——它自带的动作，修前就有，保留） |
| 板块首页 | 聊天 / 编程 / 造价 / 方案四块各开：标题与说明、主按钮「新会话」、三个快捷开始、「继续「…」」、名下工作区与最近会话；名下没有工作区的板块出空态（「去归属」/「新建「…」工作区」）。截图 `work\desktop-shell-test\home-*.png` |
| 首页上的动作 | 「新会话」→ 按板块预设起一个会话（探针里起的是 code 预设档）；快捷开始 → 会话建立、输入框预填那句、不自动发；「继续」→ 打开最近那个会话 |
| 归属各端共用 | 探针配置与内置浏览器配置对宿主各拉一次，回同一张表；拿一次性假工作区 id 在一端 `assign`、另一端拉到、再 `assign` 空表移除，宿主里不留痕 |
| 归属面板 | 点标签 → 宿主表按键改写、`settled` 跟着走；左列即时重排；说明文字改成「保存在宿主，各端共用」 |
| 工具箱 | 重载后能力面 11 个预设的原生 / MCP 工具数齐全（重载前是「原生 0」） |
| 量具 | 守门 36 条 + 负向自测全中；壳单测 65；面板冒烟 31 场景；宿主冒烟 27 份；`verify-all` 35 步 |

**测试留下的**（空白会话那几条已于 12-28 晨按用户令归档——连同此前积下的一共 468 条，量具 `scripts/blank-sessions.mjs`；播种那一处没动）：第一轮点击时旧启动器面板留下的 2 个空白会话；验「新会话」时在 `C:\AI\tuwen\孺子帝` 起的 1 个 code 预设会话；探针配置带着测试归属的那一阵里，`C:\AI\tuwen\文学` 被按编程档播种（`AGENTS.md`）并留了一个 `standard` 档会话。截图 `work\desktop-shell-test\home-*.png`、`launcher-expanded.png`（过程件，不入库）。

**第三批（2026-12-27 深夜，壳 0.2.2 + 侧栏包 1.5.0 + gaea-desktop 1.6.0 + gaea-pantheon 1.4.3，对运行中的 3094，宿主没动、没新建会话）**

| 项 | 结果 |
|---|---|
| 展开态左列 | 导轨在左：首页 + 10 个板块共 11 项、不带 DSH 四件；官方面板清单在列里「新会话」行与工作区树之间——插件 / 插件市场 / 自动化任务 / 上下文洞察 / Visio 图纸 / 更多六行依次在「工作区」标题之上 |
| 工作区树按板块 | 切到文学只列书目，别的板块同理（网页版行为不变） |
| 收起态导轨常驻 | 进记忆库 / 绘梦这类入口面板后侧栏自动收起：布局框列宽 `56px minmax(0px, 1fr) minmax(0px, 0px)`（修前第一列是 `0px`），导轨矩形 56px 宽在窗口左缘、可见；导轨 16 项，分隔线以下带插件 / 插件市场 / 自动化任务 / 上下文洞察；点「展开侧边栏」回到 280px、导轨回到 11 项 |
| 最小窗口 | `[1024, 600]`；视口窄不过 1024，进不了抽屉模式 |
| 面板型板块 + 展开态 | 列里保留上一个板块的工作区树与面板清单（DSH 面板够得着） |
| 量具 | 守门 34 条 + 负向自测全中；壳单测 65；会话数验收前后一致（`session-log-scan --roots-only`） |
| 归属重启保持 | 修前：面板里取消「南岸」的全部归属 → 退出探针壳 → 重开 → 被自动归回当时的板块「造价」（复现用户报的缺陷）；修后同一实验 → 仍是未归属，`settled` 落盘 |
| 工作区归属面板 | 导轨末尾「工作区归属」→ 主区整面打开，侧栏自动收起而导轨仍在；15 个工作区 × 5 个板块标签、统计与筛选齐；点掉「2632丰宁皮革」的「方案」→ `localStorage` 即时改写、方案板块的树里它随即消失，点回又出现；筛选「造价」剩 5 行、搜「葫芦」剩 1 行；首页卡片区有「工作区归属」，点卡片同样进面板；列头弹窗已无 |

截图在 `work\desktop-shell-test\shot-30…33`（过程件，不入库）。

**第二批（2026-12-27 夜，壳 0.2.0，对运行中的 3094，宿主没动）**

| 项 | 结果 |
|---|---|
| 标题栏条 | `data-windows-titlebar` 在、`--dsh-windows-titlebar-height: 40px`、AppFrame `padding-top` 40px、无 `data-platform`；系统按钮覆盖区 137px，「在浏览器中打开」按钮右缘与其间隙 0；截图核过版式（与官方 Windows 桌面同款） |
| 覆盖条颜色 | 页面报 `#eaecef` / `#19232a`（浅色主题）；开机动画期间是覆盖层的颜色，动画结束后随主题更新 |
| exe 身份 | 产品名 Gaea、描述「Gaea 桌面端」、版本 0.2.0.0；签名状态「未签名」；关联图标是 G（不是 Electron） |
| 多尺寸 ICO | Windows 图标加载器按 16 / 20 / 24 / 32 / 40 / 48 / 64 / 128 逐档取到原图；48px 预览边缘干净 |
| 菜单加速键 | 投递 F11 → 全屏开、再投递 → 关（不可见项的加速键生效）；页面不拦 Ctrl+F / F3（`defaultPrevented: false`） |
| 页内查找 | 逐字输入「工作场」焦点全程在输入框、计数随之更新（9 → 3）；Enter / Shift+Enter 在 3 处匹配间移动；Esc 关闭；浅色页面画浅色条 |
| 路径桥 | 页面自造 File → `''`；CDP 拖入真实文件 → `C:\AI\Gaea\…\drag-probe.txt` |
| 拖到页面没接的地方 | Chromium 想「打开文件」，壳拒绝开窗（日志有记录） |
| 深链 | `gaea://board/cost` → 页面收到「造价」，`write` → 「文学」，无效链接不发事件 |
| 快捷方式 | 桌面与开始菜单各一条 → `Gaea.exe`，图标 `resources\gaea.ico`，AUMID `com.gaea.desktop`；旧 `gaea.lnk` 已删 |
| 通知 | `wpndatabase.db` 里有记录，归属 `com.gaea.desktop`、类型 toast |
| 在浏览器中打开 | 日志「已在浏览器中打开（token）」，走快路径 |
| 版本检测 / 自启 | 出包后读数 `stale: false`；自启未开（没替用户勾） |

**第一批（2026-12-27 晚，壳 0.1.0）**：启动到已连接 1.3 秒；UA 末尾 `GaeaDesktop/1`、无手机界面、随包字体请求 0 次；首次关窗弹确认、默认项隐藏到托盘；单实例找回窗口；重载保会话；通知桥「藏着才提醒」；登录弹窗放行成子窗口；冷启动 / 失败重试用假启动器验过；首页闲态约 1.0 GB（渲染 371 MB、GPU 359 MB）。

**没验、留给手测**：托盘气泡与系统通知的实际观感、点通知回会话、任务栏闪烁、下载保存对话框、麦克风放行后的语音输入、把文件夹拖进输入框变成 `@` 引用、右键任务栏看到的三行跳转列表、Alt-Tab 图标、开机自启勾上后的登录体验。另：深链实测时真切过板块，在真实工作区里留下了 3 个 0 轮的空白会话（见 `.gaea\progress.md` 同日节）。

## 排障

- **重启后 `home\logs\` 多了一份 `startup-*.log`，里面是 `listen EADDRINUSE 127.0.0.1:3094` / `required plugins did not activate`**：那是**启动失败的诊断转储**（文件头自己写着 Raw diagnostics may contain … credential values）——有一个 dsh web 启动时端口已被占。2027-01-01 之前壳开着重启必出一份（守望调的第二个启动器重复拉起，见「壳的行为 › 宿主守望」）；之后不该再有，再见就核是不是有人手起了第二个宿主。看开机日志别拿它当现状——认那次成功启动的 `v5-app-launch-*.log`（里面有 `dsh web:` 地址行、`applied` 行）。
- **页面在、但什么都加载不出来（书架空、会话列空）**：多半是宿主整个没了而页面停在离线态——0.2.3 起壳会自己守望到并在约 45 秒后重新交接；旧壳（≤ 0.2.2）不会，托盘「重新连接」或 Ctrl+R。核宿主在不在：`curl http://127.0.0.1:3094/gaea-desktop/icon-256.png` 回 200 才算在（**`netstat` 里 `192.168.2.71:3094` 是 portproxy 冒充的，看 `127.0.0.1:3094` 有没有人听**）。
- **宿主静默消失（无报错、无日志、壳停在离线页）**：2026-12-28 起启动器已把服务树建到调用者的 Job 之外，经 ZCode 重启后退出 ZCode 不再带走宿主。若再见：看宿主日志 `home\logs\v5-app-launch-*.log`、natapp 看门狗日志、`desktop-shell.log` 三份的最后一笔是不是同一分钟（是 = 外力）；再拿**最内层 Job 的 LimitFlags** 当指纹核拉起路径（kill-on-close = `0x2000`）——`IsProcessInJob(h, NULL)` 在这台机器上对所有进程都回 True，没有区分度。ZCode 自己的退出看 `~/.zcode/v2/logs/<日期>.log` 的 `app-quit`。处置就是重开壳（它会拉起宿主）或 `scripts\start-v5-app.ps1`。
- **壳自己一直转着重连、停不下来**：0.2.3 之前的构建在「启动器给了地址、页面却加载失败」时会无限重连（计数清早了）；重开壳拿新版，三次后停失败页。
- **点桌面图标开的还是浏览器 / 没反应**：快捷方式指向的 `runtime\desktop-shell\Gaea.exe` 不在——先 `node tools\gaea-desktop-shell\build.mjs`；快捷方式丢了用托盘菜单或 `scripts\install-gaea-shortcut.ps1` 补。
- **通知不出现或挂着别的名字**：看开始菜单 `Programs\Gaea.lnk` 在不在、指向是不是当前的 `Gaea.exe`——它是通知的归属依据。读 `wpndatabase.db`（连同 WAL）核 `PrimaryId`。
- **Ctrl+F 没反应**：焦点在侧栏的源码预览编辑器里时 Ctrl+F 归编辑器；点一下别处再按。
- **查找条输入到一半字丢了**：2026-12-27 之前的构建有这个缺陷（页内搜索把焦点丢回正文），重建即可。
- **快捷方式没写成**：Electron 的 `writeShortcutLink` 的 `update` / `replace` 要求文件已在（`replace` 不是「有则换无则建」）；壳按「新建 create / 走样 update」选操作。日志在 `home\logs\desktop-shell.log`。
- **窗口停在「连不上 Gaea」**：看原因框；日志里有错误码（`LAUNCHER_TIMEOUT` / `LAUNCHER_FAILED` / `LAUNCHER_NO_URL`）。冷启动实测 72–90 秒，壳给启动器的预算 300 秒。
- **页面白屏或行为古怪**：F12 看控制台；Ctrl+Shift+R 硬重载。壳只加载回环页面，问题多半在网页侧——同一地址在浏览器里对照。
- **找不到窗口**：托盘单击；自启的壳本来就不出窗口。
- **侧栏收起后导轨一起没了（桌面壳）**：0.2.1 之前的侧栏包在标题栏覆盖条模式下把收起的侧栏做成整列 0 宽——重载页面拿新包（Ctrl+R；还旧就 Ctrl+Shift+R）。还旧就核 `plugins\gaea-sidebar\package.json` 是不是 1.4.0。
- **窗口缩不窄**：最小宽度 1024 是故意的——再窄上游会把整个侧栏连导轨收进抽屉。
- **工作区没按板块显示 / 某个板块下看不到工作区**：左列只列归入当前板块的工作区。打开导轨的「工作区归属」面板（或首页卡片）给工作区勾板块，左列即时重排。（2026-12-28 起归属保存在宿主、桌面壳 / 浏览器 / 手机共用一份。）
- **归属设好了，重启又变回去**：2026-12-27 深夜之前的侧栏包有这个缺陷（启动时的自动归入把没归属的工作区扫回当前板块）。页面重载拿侧栏包 1.5.0 起即可；旧包扫进去的归属不会自己撤，在面板里再点掉一次就定了。
- **点板块还是建空白会话 / 造价、方案点开还是那张启动器面板 / 点板块左列还收起**：页面还是旧包。Ctrl+R 重载（还旧就 Ctrl+Shift+R），再核 `plugins\gaea-sidebar\package.json` 是不是 1.6.0 起、`gaea-cost` / `gaea-proposal` 是不是 1.5.0 起。
- **归属在另一端看不到 / 这边改了那边不跟**（2026-12-28 起归属真源在宿主）：① 另一端的页面还没重载过、跑的是旧包——旧包只认本机 `localStorage`，不会进共享表，让它重载页面（它起来时会把本地那份并进来，但只补宿主里为空的键）；② 宿主半边没到这一版——`node scripts\host-raw.mjs GET api/gaea-board-assignments` 回 404 就是，主补丁加一行重载标记（或等下次重启）；③ 别急，页面回到前台或每 15 秒才拉一次。落盘在 `home/storages/gaea-desktop/board-assignments.json`，坏文件会被挪成 `.corrupt-<时间>`。
- **共享表里的归属看着不对（混进了别的配置的）**：多半是某个测试配置（探针壳 / 内置浏览器）在正式壳并入之前先并了自己的旧数据——处置与纪律见「壳的行为 › 第四批」末尾。
- **工具箱里原生工具是 0**：2026-12-28 之前的宿主半边在配置重载后会抓到空服务；主补丁加一行重载标记（或重启 3094）拿修复，之后不该再见。
- **列表里一堆空白会话**：2026-12-28 之前点一次工作区型板块会留两个 0 轮空白会话，从 12-12 起一路积。`node scripts/blank-sessions.mjs` 先列（只读），`--archive` 归档——只动宿主标空白、没归档过、不在跑、没置顶、且事件日志里零回合零消息的根会话；在跑的 / 置顶的 / 「标了空白却有内容」的只列不动。上游没有永久删除，归档后在侧栏「仅显示已归档」里可以取消归档。
- **插件 / 插件市场 / 自动化任务 / 上下文洞察找不到**：在左列工作区列表上方；侧栏收起时在导轨下半段（分隔线以下）；停在首页 / 绘梦这类入口面板型板块时先把侧栏展开，列里「入口面板」之下有一排。
- **要回到纯浏览器入口**：见「入口与快捷方式」。

## 没做的 / 下一批候选

- **桌面端左侧的三种改法，试过都撤了**（2026-12-27 夜，用户逐个否掉；代码已回到主线，不留分支）：
  ① 桌面壳里原样渲染官方 `SidebarRoot`（无导轨、工作区树不按板块过滤）——「看不到导轨，工作区也没有按板块区分」；
  ② 官方侧栏样式 + 树按板块过滤——用户要的是「一级导轨改到桌面自带」；
  ③ 壳自带一枚右侧停靠的原生导轨（`WebContentsView` + 独立 IPC）——「这样太复杂了」。
  定案是网页版布局 + 导轨常驻左侧 + DSH 面板回面板清单（已落地，见「第三批」）。**以后别再提「桌面壳另起一套左列」**；用户要的是桌面端和网页端一个样子。
- **一点板块就建会话的入口**（第四批起撤了）：`openWorkspace` + `startSession` 的两连、造价 / 方案的启动器面板都不回来——板块默认工作区的首建挪到「新会话」与「新建工作区」两个按钮上。板块首页上没做归属管理动作（移出板块之类在工作区归属面板）。
- **工作区归属的弹窗式面板**（同夜先做的：导轨按钮 + 贴着按钮的浮层，探针壳里验过、没写盘）——用户要的是像工具箱那样的主区面板，不是弹窗；撤掉重做。**管理类功能一律做成面板**。
- 壳随包字体（阅读室楷 / 宋两档；Windows 自带楷体宋体，价值低）、退出时可选「并停止服务」（要有一个身份校验的停服脚本才做）、通知带按钮、`dshDesktop` 其余契约（拖出、保存对话框）。原生目录选择不做：宿主按「是否允许远程访问方」选后端，Gaea 开着手机入口，走宿主自己的目录浏览面，客户端这座桥挂了也不会被选中。
