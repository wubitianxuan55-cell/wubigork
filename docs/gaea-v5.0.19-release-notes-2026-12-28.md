# Gaea V5.0.19 发布记录（2026-12-28）

**发版线**：DSH 基座 0.3.0-rc.4 → 0.4.0-rc.1 升级 + 自检插件同步适配 + 桌面端薄壳 + 归属同步闸门修复。

**V5.0.18 导包点 `97d5768` 之后的内容随本版首次出包**：V5.0.18 的发布四件停在导包点，其后远端分支 `V5.0.18`（头 `d68cd36`）上前进过 16 笔——桌面端薄壳四批、空白会话量具、插件市场升级与主题偏好——此前没有进过任何包。本包从 `97d5768` 起全部收口。

**基座变了**：`@deepseek-ai/dsh` 0.3.0-rc.4 → **0.4.0-rc.1**（上游 tag `dsh-v0.4.0-rc.1`，克隆 `a27af8b27`）。这是继 12-22（rc.2 → rc.4）之后第二次基座升级，升级须知见文末「使用注意」第 1 条。

导出提交见 zip 档案注释与 PACKAGE-INFO；本记录所在的 docs 批即导包点。

## 提交构成（自 V5.0.18 导包点 `97d5768`）

| 段 | 提交区间 | 笔数 | 变更 |
| --- | --- | --- | --- |
| V5.0.18 导包点之后、远端分支已有（首次出包） | `96249ed` → `d68cd36` | 16 | 100 文件 +8616 / −1287 |
| 本线 | `a052b1e` → `4264871`（升版） | 12 | 61 文件 +5752 / −4170 |
| 合计（至升版提交） | | 28 | 132 文件 +14275 / −5364 |

两段相加文件数不等于合计（同一些文件两段都改过）。另有本记录所在的 docs 批。

## 一、DSH 基座 0.3.0-rc.4 → 0.4.0-rc.1（`1021c0d` / `8db9c5b` / `2ca13c8` / `8cff5d8` / `26c437d`）

用户令「gaea内的dsh升级到官方最新版，自检插件同步适配」。先在 3095 端口用独立数据家预演，再切主树（停机约 3 分钟）。

**预设与配置**

- 主包 `@deepseek-ai/dsh` / `dsh-atomic-write` 0.4.0-rc.1；预设照官方 `standard.patch.yml` 同步。
- 上游工具组重组：`delegation` 组解散为 `tool-subagent-control` / `tool-subagent` / `tool-subagent-fork`；新增 `progress-updates`（进 standard / code / cost / proposal，文学与众神殿不挂）；workflow / ralph 退场。
- 会话标题模型改为会话主模型（`auxiliary-model-session-title: model: primary`）；上游默认开启的两行遥测（`desktop-product-telemetry` / `product-analytics`）关闭。
- `compatibility.json` 按 0.4.0-rc.1 登记 `dsh-visio@1.24.16` 豁免（上游声明 `<0.4.0-0`，实际装载验证过）。
- `acorn` / `acorn-walk` 声明为仓库自己的依赖（0.4.0 起不再是上游的传递依赖），锁文件随主树安装对齐。

**自建插件适配**（四种接口变更，两种形状都认，rc.4 上照旧）

- gaea-desktop 1.7.1：`Workspace.path` 没了，改走 `workspaceRegistry.environments.mainDirectory()`。
- gaea-pantheon 1.4.5：`roomCwd` 走 workspaceRegistry。
- dsh-wubi 2.5.1：`agent/request-finish` 监听。
- dsh-acp-agent 0.3.2-gaea.2：`workspace/session-stop` 带 `sessionIds`、engines 放宽到 `<0.5`。

**守门与量具**

- `check-patch-yaml` 改为与官方 preset-standard 逐项对账 + 0.4.0 钉块（负向自测 31 条）。
- `route-probe` 等量具改读 `session/events`（`session/page` 已没有）。
- `dsh-upgrade-precheck` 钉 0.4.0-rc.1；干净树验证出图标前先装桌面壳依赖。

**存储**：工作区登记 `workspace.json` v2 → v3 **单向**迁移（本机 13 工作区 / 13 环境 / 612 归档）。回退到 0.3 基座之前要连旧版存储一起回。

**启动器维护锁**（`934feb4`）：`scripts\host-maintenance.ps1`——计划内要停宿主超过 45 秒的维护先 `-HoldSet`，否则桌面壳 0.2.3 的宿主守望会把装到一半的树拉起来；做完 `-HoldClear`。

## 二、桌面端薄壳（`96249ed` → `6f7ab5c`、`fcf337e`；壳 0.2.3，首次出包）

形态 = Electron 44 薄壳，只连已有的 3094 宿主，不做第二个宿主、不直接起 `dsh web`、退出不停服务。手册 `docs/gaea-desktop-shell-build.md`，调研定案 `docs/gaea-desktop-app-research-2026-12-27.md`。

- **第一批**（`96249ed`）：薄壳 + 启动器接线（`start-v5-app.ps1 -NoOpen` / `-Browser`；壳在位就开壳，`Gaea.lnk` 开的是壳）。
- **第二批 0.2.0**（`18fca75` / `f8843c5` / `dc99818`）：对齐官方 Windows 桌面——无原生标题栏 + 覆盖条、系统通知、拖入文件转 `@` 路径引用、「在浏览器中打开」、页内查找、`gaea://` 深链、任务栏跳转列表、开机自启、壳版本检测；图标 9 档 ICO 与快捷方式改由壳自建。
- **第三批 0.2.1**（`7bd2fe5`）：左列定案——退回网页版布局、一级导轨常驻左侧、DSH 四件回官方面板清单。同夜（`97d2c0e`）：工作区归属做成主区面板，修掉「取消掉的归属重启被改回」。
- **第四批**（`6f7ab5c`）：点板块不再新建会话、切到各板块首页；归属真源搬到宿主、桌面壳 / 浏览器 / 手机共用一份（`/api/gaea-board-assignments`）。
- **0.2.3 宿主守望**（`fcf337e`）：页面在位时每 15 秒探一次宿主，连续 3 次不应答就重新交接（宿主没了约 45 秒自愈）。
- **启动器脱离 Job**（`a052b1e`）：六处 spawn 一律经 `scripts\detached-spawn.ps1`——此前经代理工具拉起的宿主会随那个程序退出被 Windows Job 静默杀死（12-28 08:52 实发）。
- **空白会话量具**（`c1cec45`）：`scripts/blank-sessions.mjs`，默认只列、`--archive` 归档（本机清掉 468 条）。

## 三、归属同步闸门修复（`6d1bb45`）

验证基座升级时，一个清了缓存的测试页面加载 12 秒后，共享归属表里 13 个工作区全被扫进「文学」——本地缓存为空的客户端（全新浏览器配置、清过缓存的手机壳）在宿主表第一次取回之前读到的是空表，左列启动时的自动归入抢在这之前做了决定，写入又排在拉取之后落到宿主，经共享表盖到所有端。

- 共享模块 `_shared/client/boardAssignments.ts` 新增 `synced()` / `whenSynced()`：第一次与宿主打交道（取回整表，或确认路由不在）之后才为真。
- 左列三个自动归入、众神殿起会话前的兜底归入、板块「新会话」建默认工作区的判断、众神殿客户端的归入，全部等同步做完再读表。
- 守门 `board-assign-sync-gate`（负向 11 个改坏用例）；面板冒烟 `board-home` / `pantheon-v5` 各加 `fresh-profile` 变体（旧包实证会把工作区原有的「编程」冲成只剩「众神殿」）；真机重演两轮共享表不变。

## 随包配置现状（本机现状，装机时照包内文件）

- 全局默认模型：`zai-coding-cn`（主补丁 `agent-default-model`）。
- 板块绑定（用户经模型中心面板写入，在 `home/cordis.patch.yml`）：聊天 xai / grok-4.7；编程 / 造价 / 方案 / 众神殿主席 deepseek-account / deepseek-flash；众神殿 Gaea 席与 standard zai-coding-cn / glm-5.3-flash；文学 qwenox / qwen4-heretic。
- 插件市场装的社区件：dsh-boot-suite 2.16.21、dsh-bloom-theme 0.36.0、dsh-context 0.101.0、dsh-xai-oauth 0.1.8、dsh-better-sidebar 0.36.0、dsh-unlag 1.17.20、dsh-visio 1.24.16、dsh-genui 0.22.0 等；主题偏好随系统。
- dsh-ops 零条目（`check-patch-yaml` 守着）。

## 验证

- 主树 `verify-all --checks`：到 `acp-seat-models` 前 19 步绿；该步红（见「使用注意」第 5 条）；其后三步单独补跑——红队隔离 `--check` 过、host smoke 27 份、panel smoke 33 场景全绿。
- 干净树验证：1–7 步绿（装依赖、旁车 vet / test / build、桌面壳、图标、十一个面板）；停在第 8 步「静态检查五项」的席位模型表——同一处；第 9–10 步未跑（主树上已单独跑过同样的冒烟）。
- 真机：3094 于 2026-12-28 11:42 带新版冷启动，开机日志零 error / warn、三个旁车就绪、ACP 行在；两条真实对话路由通、工具面对（默认路由与造价预设于丰宁皮革工作区）；会话标题模型 = 会话主模型。

## 使用注意

1. **基座升级**：装机先在仓库根 `npm install`（锁文件已对齐，别跑 pnpm）。工作区登记首次启动单向迁到 v3——**要退回 0.3 基座，先停宿主、再用升级前的 `workspace.json` / `schedule.json` 覆盖回去**（本机备份在 `work/backup-dsh-0.4.0-rc.1-20261228-1139/`，不入包）。
2. `dsh-visio` 是按精确宿主版本豁免的：上游声明还停在 `<0.4.0-0`，上游支持后把 `compatibility.json` 这一行撤掉。
3. 上游默认行为变化已随预设固定：会话标题模型 = 会话主模型；遥测两行关闭。
4. 桌面壳：`Gaea.lnk` 开的是壳；换了客户端包后页面 Ctrl+R 即生效，壳不用重启。计划内停宿主的维护先 `scripts\host-maintenance.ps1 -HoldSet`。
5. **众神殿 Grok 席（待定）**：预设声明 `grok-4.7`，Grok CLI 引擎目录现在只有 grok-4.6 / grok-4.5——席位会连续缺席，直到目录恢复，或改 `plugins/gaea-pantheon/cordis.patch.yml` 里该预设的 model 后重启宿主。`verify-all` 的 `acp-seat-models` 与干净树验证第 8 步因此是红的，与基座升级无关。
6. ACP `clientInfo` 的 5.0.19 在下次冷重启后、席连接时才对外报。
7. 本机现状：3094 自 11:42 跑的就是本包的代码（除上面那行 clientInfo 字样）；存储已是 v3。
