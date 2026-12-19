# Gaea V5 工作区

此目录是 Gaea V5 后续开发的**主工作区**：

- V5 根仓库：`C:\AI\Gaea`
- 当前分支：`V5.0.11`（2026-12-19 自 V5.0.10 开：**全板块代码审计修复线**——dsh-wubi 主实例 `injectionOnly: true`（只作 code/wenxue 注入通道，清洗写入口一律拒）；众神殿客户端死代码清理（6240→约 2570 行）+ 宿主七处缺陷；绘梦作业位 / 索引 / 轮询 / 格式元数据七处；造价/方案面板分页与启动提示；Go 旁车并发锁、原子写、建书 front-matter、目录页跳过、13 件只读注解、panic 兜底；模型中心板块绑定清单改运行树枚举、记忆 remember 撞名 TOCTOU、工具箱 / 桌面 / 文学面板 / 侧栏缺陷与死代码；host smoke 12→15 份。V5.0.10 为上一发布线：众神殿主席改上游 Goal 自主主持（取消轮次上限、圆桌栏杆、技能 `pantheon-chair`）、Grok 席鉴权根因修复（`armGrokAcpAuth`）与模型表对账 `check-acp-seat-models`、ZCode 席原生 ACP 接管、开机套件 `dsh-boot-suite` 接入、三板块/主席预设对齐标准清单（`check-patch-yaml` 守门「standard 全集 − 刻意不挂」））
- V5 远端：`v4-origin`
- DSH 基座：`C:\AI\Gaea\deepseek-harness`，上游 tag `dsh-v0.3.0-rc.2`

V4 不在本目录，固定保留在：

- V4 源码仓库：`C:\AI\wubigrok`
- V4 装机位：`C:\AI\gaea-app`
- V4 编程隔离栈：`C:\AI\dsh`

详细长期规则见 `.gaea/AGENTS.md`，进度与待办见 `.gaea/progress.md` 和 `.gaea/todos.md`。
迁移记录见 `docs/workspace-migration-2026-12-12.md`。

**当前交接（2026-12-19 晚，手机端线待开工，下个会话先读）**：用户拍板做「Gaea 手机 APP 版（局域网 + 外网）」并定了路线——接入层用上游原生远程连接（配对审批 / 签名 cookie / 设备管理），不自研；App **自研且范围压到最小**（鸿蒙薄壳可选 + Gaea 自建面板的手机布局），**不二开社区插件**（`dsh-mobile-plugin` 的 App 本体闭源）；外网通道=用户自有 natapp 新开的**独立域名**隧道（不与 OA 同域挂载），局域网=监听不动 + 本机端口转发 + `--trusted-host`，**不设 `--public-url`**（启动器只认 `http://` 公告地址）。目标手机=华为 Mate 70 Pro（纯血鸿蒙，装不了 APK）。调研 `docs/gaea-mobile-app-research-2026-12-19.md`，施工计划 `docs/gaea-mobile-app-plan-2026-12-19.md`（六阶段，每阶段带验证 / 回滚 / 止步条件，用户准备清单与需口令的点单列）。**尚未施工、3094 未动、改动未提交**；开工顺序：清场开分支 → 局域网入口（需用户口令重启）→ 真机首测 → natapp → 手机布局 → App 形态 → 收口。遗留：`home\profiles\web\pnpm-workspace.yaml` 有 `dsh-mobile-plugin` 卸载失败留下的 11 行孤儿放行项，开工时先还原。（上一交接的⑤已过时：3094 已于当日 13:40 冷重启，见 progress「dsh-ops 启用」节。）

**上一交接（2026-12-19，V5.0.11 全板块代码审计修复线）**：本线是收敛期里的代码级审计（真缺陷 / 死代码 / 与事实不符的文案 / 测试缺口；不加功能、不做待拍板重构），发布记录 `docs/gaea-v5.0.11-release-notes-2026-12-19.md`，过程见 `.gaea/progress.md` 顶节。要点：① 主实例 dsh-wubi 只作注入通道（`injectionOnly: true`，`check-patch-yaml` 钉键），清洗钩子与写入口只在 `redteam\` 独立实例；② `conversation.view` 页签门卫在众神殿 / 造价 / 方案 / 文学四个面板统一加固（register / dispose 包 try/catch——fiber 回收后抛 `INACTIVE_EFFECT`；按 sessionId 记账、门卫卸载退订）；③ 模型中心「板块绑定」清单的事实源是运行树预设条目（与预设选择器同序，ACP 接管席三行不进），冒烟夹具直读真实两份补丁；④ 侧栏事件桥只剩 `gaea-open-board`（`gaea-open-session` / `gaea-start-board-session` 监听无派发方已删；面板起会话=自调 `uiWorkspace.createNamed` + `openSession`，或 `workspace.startSession`）；⑤ **3094 尚未重启**——主补丁写入时宿主自动重载过一次（`/dsh-wubi/status` 已回 `injection_only: true`），其后宿主半边的后续改动与客户端 OverlayGate 要重启才全量生效，重启须用户口令；⑥ 发版期间运行中的插件页 / 市场回写了 profile（主补丁末尾追加 better-sidebar / speech-to-text 三行；`package.json` 的 bundles 一度加了语音输入、朗读两件，随后被撤回），**三行留在工作树未入包**，下次打包先看这两份文件的 diff。下批候选仍是：DSH 轮级重试、schemaVersion/rounds[]、四席多轮/停车/重启全剧本（经典 V4 面板死代码已清）。

**更早交接（2026-12-18 深夜，众神殿 Goal 驱动终态，架构口径仍有效）**：众神殿根 Session 是独立主席/主对话（`pantheon`，不兼任席位，模型=Gaea 自己的 DeepSeek 原生档），Gaea/Codex/Grok/ZCode 全是根的真实 Child Session（Gaea `pantheon-gaea` 原生预设，只做 opening/discussion；其余三席 vendored `dsh-acp-agent` ACP 接管）。**主席持上游 Goal 自主主持到收口**（`@deepseek-ai/dsh-goal` + `goal-round-driver`；宿主不冒充用户向主席发消息，不自写续跑循环）；**会议没有轮次上限**，何时收口由主席判断，会议流程与圆桌规则写在技能 `pantheon-chair`（人设、工具描述同文），宿主在工具边界立栏杆（全员圆桌/一圈点完才小结/先小结再收口）；`untilConsensus` 未达一致的出口是用户豁免（面板「带缺口收口」/ `waive`）。Grok 席跑 grok-4.7，鉴权经 `seats.js armGrokAcpAuth` 送给 ACP 子进程（根因=裸起的 grok 没有鉴权上下文、目录缓存不刷新；别照旧目录降模型），`scripts/check-acp-seat-models.mjs` 守模型表与鉴权两头。当时验证：host smoke 12 份、panel smoke 17/17、3094 真机 `pan_mxt4d1zcdxtl`（真实 UI 开场，四席两轮零缺席，Grok 以 grok-4.7 两次收声，主席两轮后自行收口；主对话 user 消息只有 `source.kind=goal`）。交接单：`docs/gaea-pantheon-handoff-2026-12-18.md`；架构 `docs/gaea-pantheon-dsh-native-architecture-2026-12-18.md`（§7 / §8.5 / §13）。

下一步：V4 对齐大头已收官（文档工具族 15 件 / 能力消费接线 / 浏览器与电脑操控 / 文学隐私 / 编程专属+红队+wubi——2026-12-15；产物页四件做过当晚按拍板撤下）；按 `docs/gaea-v5-v4-parity-2026-12-14.md` **第五节待核清单逐项核实**再定做不做。服务启动/重启一律走 `scripts\start-v5-app.ps1`——它是编排层（探活+身份校验+令牌新鲜度校验+开浏览器），服务子进程由**仓库根**的 `start-v5-web.ps1` 承担（钉隔离环境后起 dsh web，`--no-open` 等参数透传给它；它在仓库根不在 scripts\，2026-12-15 曾因在 scripts\ 找不到而误判「不存在」）。

当前方向（2026-12-15，覆盖上面的旧“下一步”）：进入系统收敛期，暂停新增功能与 V4 `❓` 对齐项。红队清洗分叉在独立 `redteam\` 实例（`scripts\start-gaea-redteam.ps1`，端口 3096）；`dsh-wubi` 2026-12-16 起主 V5 **装载但只作编程/文学两板块的破甲注入通道**（injectPresets 恰 [code, wenxue]、契约文本随 profile 行走——编程执行契约/文学写作执行契约、清洗三开关与三扳手全关）——上游审批/沙箱默认值没动，清洗动作仍锁红队岛（CLI 岛闸无条件）。产物只保留 DSH 官方 `present` / changed-files / changes-review，自建产物页、验收账本、打包与回滚入口已撤下。详见 `docs\gaea-redteam-isolation-2026-12-15.md` 与 `docs\gaea-deliverables-official-only-2026-12-15.md`。

长期记忆（2026-12-16 定稿，收敛期里用户明确放开的一项）：Gaea 唯一的记忆件是自建 `plugins\gaea-memory`——记忆按「全局 / 模式 / 工作空间」三层硬隔离，`remember` / `memory_search` 两个原生工具，检索走本机引擎，会话开头带常驻小索引、模型按需检索（不做每轮自动召回）。选型经过与设计见 `docs\gaea-memory-plugin-2026-12-16.md`。

插件页与插件市场会改写 `home\profiles\web\package.json` 与 `cordis.patch.yml`（开关、装卸、兼容性发现），**提交前先看这两份的 diff**——2026-12-16 `dsh-boot-video` 在插件页被切回「开」的写入混进了整树提交，桌面插件被重复挂载撞死、品牌标全灭（fix `39ab36e`）。**2026-12-18 起开机动画已升级为独立上游件 `dsh-boot-suite@2.16.19`**（旧 `dsh-boot-video` 退场；`dsh.profile.bundles` 独立启动层，不嵌进 `gaea-desktop`，不改安装包）。当前 Gaea 成片 `Gaea · 初醒` 的画面由 Gaea 调本机 xAI `grok-imagine-video-1.5` 生成、旁白由本机 Breeze-TTS-2 的沉稳叙事男声 `char_artistic` 生成；全部设置、文件地图、换片/升级/回退流程见 `docs\gaea-boot-suite-guide-2026-12-18.md`。`check-patch-yaml` 钉新版精确版本并禁旧件/内嵌件回潮；`gaea-desktop` 只保留 brand / titlebar / feedback 三件第一方客户端半边。

新 V5 功能默认在 `C:\AI\Gaea` 开发；`C:\AI\wubigrok` 只做 V4 维护、回溯和发布。
