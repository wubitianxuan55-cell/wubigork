# Gaea V5 工作区

此目录是 Gaea V5 后续开发的**主工作区**：

- V5 根仓库：`C:\AI\Gaea`
- 当前分支：`V5.0.10`（2026-12-18 自 V5.0.9 开：众神殿主席改上游 Goal 自主主持——取消轮次上限、圆桌栏杆、技能 `pantheon-chair`；Grok 席鉴权根因修复（`armGrokAcpAuth`）与模型表对账 `check-acp-seat-models`；ZCode 席原生 ACP 接管；议题删除、后端自驱编排、首页工作场卡；开机套件 `dsh-boot-suite` 接入；V5.0.9 为上一发布线。2026-12-19 凌晨补修线随导包点重导：三板块/主席预设对齐标准清单（DSH 原生 goal 栈、plan-mode、web、后台作业、子代理族/ask/todo——`check-patch-yaml` 守门「standard 全集 − 刻意不挂」）、众神殿场次视图桌面化、工作区树列按板块归属过滤）
- V5 远端：`v4-origin`
- DSH 基座：`C:\AI\Gaea\deepseek-harness`，上游 tag `dsh-v0.3.0-rc.2`

V4 不在本目录，固定保留在：

- V4 源码仓库：`C:\AI\wubigrok`
- V4 装机位：`C:\AI\gaea-app`
- V4 编程隔离栈：`C:\AI\dsh`

详细长期规则见 `.gaea/AGENTS.md`，进度与待办见 `.gaea/progress.md` 和 `.gaea/todos.md`。
迁移记录见 `docs/workspace-migration-2026-12-12.md`。

**当前交接（2026-12-18 深夜，众神殿 Goal 驱动终态，下个会话先读）**：众神殿根 Session 是独立主席/主对话（`pantheon`，不兼任席位，模型=Gaea 自己的 DeepSeek 原生档），Gaea/Codex/Grok/ZCode 全是根的真实 Child Session（Gaea `pantheon-gaea` 原生预设，只做 opening/discussion；其余三席 vendored `dsh-acp-agent` ACP 接管）。**主席持上游 Goal 自主主持到收口**（`@deepseek-ai/dsh-goal` + `goal-round-driver`；宿主不冒充用户向主席发消息，不自写续跑循环）；**会议没有轮次上限**，何时收口由主席判断，会议流程与圆桌规则写在技能 `pantheon-chair`（人设、工具描述同文），宿主在工具边界立栏杆（全员圆桌/一圈点完才小结/先小结再收口）；`untilConsensus` 未达一致的出口是用户豁免（面板「带缺口收口」/ `waive`）。Grok 席跑 grok-4.7，鉴权经 `seats.js armGrokAcpAuth` 送给 ACP 子进程（根因=裸起的 grok 没有鉴权上下文、目录缓存不刷新；别照旧目录降模型），`scripts/check-acp-seat-models.mjs` 守模型表与鉴权两头。最新验证：host smoke 12 份（pantheon 182 / chair 46）、panel smoke 17/17、3094 真机 `pan_mxt4d1zcdxtl`（真实 UI 开场，四席两轮零缺席，Grok 以 grok-4.7 两次收声，主席两轮后自行收口；主对话 user 消息只有 `source.kind=goal`）。交接单：`docs/gaea-pantheon-handoff-2026-12-18.md`；架构 `docs/gaea-pantheon-dsh-native-architecture-2026-12-18.md`（§7 / §8.5 / §13）；过程见 `.gaea/progress.md` 顶部，待办见 `.gaea/todos.md` 顶部。下批优先死代码清理（经典 V4 面板未挂载）、schemaVersion/rounds[]、DSH 轮级重试、四席多轮/停车/重启全剧本。

下一步：V4 对齐大头已收官（文档工具族 15 件 / 能力消费接线 / 浏览器与电脑操控 / 文学隐私 / 编程专属+红队+wubi——2026-12-15；产物页四件做过当晚按拍板撤下）；按 `docs/gaea-v5-v4-parity-2026-12-14.md` **第五节待核清单逐项核实**再定做不做。服务启动/重启一律走 `scripts\start-v5-app.ps1`——它是编排层（探活+身份校验+令牌新鲜度校验+开浏览器），服务子进程由**仓库根**的 `start-v5-web.ps1` 承担（钉隔离环境后起 dsh web，`--no-open` 等参数透传给它；它在仓库根不在 scripts\，2026-12-15 曾因在 scripts\ 找不到而误判「不存在」）。

当前方向（2026-12-15，覆盖上面的旧“下一步”）：进入系统收敛期，暂停新增功能与 V4 `❓` 对齐项。红队清洗分叉在独立 `redteam\` 实例（`scripts\start-gaea-redteam.ps1`，端口 3096）；`dsh-wubi` 2026-12-16 起主 V5 **装载但只作编程/文学两板块的破甲注入通道**（injectPresets 恰 [code, wenxue]、契约文本随 profile 行走——编程执行契约/文学写作执行契约、清洗三开关与三扳手全关）——上游审批/沙箱默认值没动，清洗动作仍锁红队岛（CLI 岛闸无条件）。产物只保留 DSH 官方 `present` / changed-files / changes-review，自建产物页、验收账本、打包与回滚入口已撤下。详见 `docs\gaea-redteam-isolation-2026-12-15.md` 与 `docs\gaea-deliverables-official-only-2026-12-15.md`。

长期记忆（2026-12-16 定稿，收敛期里用户明确放开的一项）：Gaea 唯一的记忆件是自建 `plugins\gaea-memory`——记忆按「全局 / 模式 / 工作空间」三层硬隔离，`remember` / `memory_search` 两个原生工具，检索走本机引擎，会话开头带常驻小索引、模型按需检索（不做每轮自动召回）。选型经过与设计见 `docs\gaea-memory-plugin-2026-12-16.md`。

插件页与插件市场会改写 `home\profiles\web\package.json` 与 `cordis.patch.yml`（开关、装卸、兼容性发现），**提交前先看这两份的 diff**——2026-12-16 `dsh-boot-video` 在插件页被切回「开」的写入混进了整树提交，桌面插件被重复挂载撞死、品牌标全灭（fix `39ab36e`）。**2026-12-18 起开机动画已升级为独立上游件 `dsh-boot-suite@2.16.19`**（旧 `dsh-boot-video` 退场；`dsh.profile.bundles` 独立启动层，不嵌进 `gaea-desktop`，不改安装包）。当前 Gaea 成片 `Gaea · 初醒` 的画面由 Gaea 调本机 xAI `grok-imagine-video-1.5` 生成、旁白由本机 Breeze-TTS-2 的沉稳叙事男声 `char_artistic` 生成；全部设置、文件地图、换片/升级/回退流程见 `docs\gaea-boot-suite-guide-2026-12-18.md`。`check-patch-yaml` 钉新版精确版本并禁旧件/内嵌件回潮；`gaea-desktop` 只保留 brand / titlebar / feedback 三件第一方客户端半边。

新 V5 功能默认在 `C:\AI\Gaea` 开发；`C:\AI\wubigrok` 只做 V4 维护、回溯和发布。
