# Gaea V5 工作区

此目录是 Gaea V5 后续开发的**主工作区**：

- V5 根仓库：`C:\AI\Gaea`
- 当前分支：`V5.0.8`（2026-12-17 自 V5.0.7 开：众神殿板块（异构四席圆桌议事台，单插件双激活+两预设+导轨）+ 造价 025A 实测建议批（旁车九件与人格/技能口径）+ 记忆写入门完全权限问答卡兜底 + 启动器日志按次命名（孤儿守护锁日志根因修复）；V5.0.7 为上一发布线）
- V5 远端：`v4-origin`
- DSH 基座：`C:\AI\Gaea\deepseek-harness`，上游 tag `dsh-v0.3.0-rc.2`

V4 不在本目录，固定保留在：

- V4 源码仓库：`C:\AI\wubigrok`
- V4 装机位：`C:\AI\gaea-app`
- V4 编程隔离栈：`C:\AI\dsh`

详细长期规则见 `.gaea/AGENTS.md`，进度与待办见 `.gaea/progress.md` 和 `.gaea/todos.md`。
迁移记录见 `docs/workspace-migration-2026-12-12.md`。

下一步：V4 对齐大头已收官（文档工具族 15 件 / 能力消费接线 / 浏览器与电脑操控 / 文学隐私 / 编程专属+红队+wubi——2026-12-15；产物页四件做过当晚按拍板撤下）；按 `docs/gaea-v5-v4-parity-2026-12-14.md` **第五节待核清单逐项核实**再定做不做。服务启动/重启一律走 `scripts\start-v5-app.ps1`——它是编排层（探活+身份校验+令牌新鲜度校验+开浏览器），服务子进程由**仓库根**的 `start-v5-web.ps1` 承担（钉隔离环境后起 dsh web，`--no-open` 等参数透传给它；它在仓库根不在 scripts\，2026-12-15 曾因在 scripts\ 找不到而误判「不存在」）。

当前方向（2026-12-15，覆盖上面的旧“下一步”）：进入系统收敛期，暂停新增功能与 V4 `❓` 对齐项。红队清洗分叉在独立 `redteam\` 实例（`scripts\start-gaea-redteam.ps1`，端口 3096）；`dsh-wubi` 2026-12-16 起主 V5 **装载但只作编程/文学两板块的破甲注入通道**（injectPresets 恰 [code, wenxue]、契约文本随 profile 行走——编程执行契约/文学写作执行契约、清洗三开关与三扳手全关）——上游审批/沙箱默认值没动，清洗动作仍锁红队岛（CLI 岛闸无条件）。产物只保留 DSH 官方 `present` / changed-files / changes-review，自建产物页、验收账本、打包与回滚入口已撤下。详见 `docs\gaea-redteam-isolation-2026-12-15.md` 与 `docs\gaea-deliverables-official-only-2026-12-15.md`。

长期记忆（2026-12-16 定稿，收敛期里用户明确放开的一项）：Gaea 唯一的记忆件是自建 `plugins\gaea-memory`——记忆按「全局 / 模式 / 工作空间」三层硬隔离，`remember` / `memory_search` 两个原生工具，检索走本机引擎，会话开头带常驻小索引、模型按需检索（不做每轮自动召回）。选型经过与设计见 `docs\gaea-memory-plugin-2026-12-16.md`。

插件页与插件市场会改写 `home\profiles\web\package.json` 与 `cordis.patch.yml`（开关、装卸、兼容性发现），**提交前先看这两份的 diff**——2026-12-16 `dsh-boot-video` 在插件页被切回「开」的写入混进了整树提交，桌面插件被重复挂载撞死、品牌标全灭（fix `39ab36e`）。开机动画当晚已拆回**独立官方市场件**（`dsh.profile.bundles` 独立启动层，插件页里正常显示启用、可正常开关——只影响片头与设置页，不再连累别的件；`check-patch-yaml` 守「bundles 必须列它、disabled 行不得回提交树、内嵌工厂体不得回潮」）。并入 `gaea-desktop` 的只剩 brand / titlebar / feedback 三件的客户端半边，插件页里没有独立条目，不存在「已停用」误开问题。

新 V5 功能默认在 `C:\AI\Gaea` 开发；`C:\AI\wubigrok` 只做 V4 维护、回溯和发布。
