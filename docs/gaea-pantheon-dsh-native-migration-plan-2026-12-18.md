# 众神殿原生 DSH Session 迁移计划

状态：P1–P5 主路径与 V5 原生界面已完成并上 3094（第三批：原生工作空间栏 / 众神模式 / 自动拓扑 / 众神殿论证页签）；P6 真机两席自动闭环与拓扑/子会话链路已过，四席多轮/停车/重启全剧本与 P7 收尾待继续  
日期：2026-12-18  
架构依据：`docs/gaea-pantheon-dsh-native-architecture-2026-12-18.md`

## 1. 迁移原则

1. **先验证，后替换。** 社区 ACP 插件在 DSH 0.3 的兼容性未过闸前，不改主 profile、
   不删现有 runner、不切生产 3094。
2. **隔离优先。** 所有兼容实验放 `work/pantheon-dsh-spike/`，使用独立 host 副本、
   `DSH_HOME`、profile、端口和临时工作区，不复制真实会话/凭据。
3. **DSH Session 为对话源。** 新增实现只写消息引用和哈希，不再复制完整 transcript。
4. **小步可回退。** 新调度与新 UI 由同一迁移开关控制；未过端到端闸前，旧场次和旧
   runner 继续只读/运行。
5. **每一步都有可执行验收。** 不以“插件加载了”“UI 看起来像”判定通过，必须检查真实
   Session、catalog、官方右栏和外部引擎往返。

## 2. 阶段总览

| 阶段 | 目标 | 出口闸 | 状态 |
|---|---|---|---|
| P0 | 架构决策与迁移计划 | 文档落库、待办登记 | ✅ 本批 |
| P1 | DSH 0.3 隔离兼容实验 | 社区插件最小链路可启动，得到兼容缺口清单 | ✅ 2026-12-18 |
| P2 | ACP preset 适配 | Codex/Grok/ZCode 至少目标矩阵通过，Gaea 仍作原生对照 | ✅ 四席自有工具已真验；Codex full-access 为临时安全例外 |
| P3 | 会话域与 Host 编排 | 真实根/子 Session、后续消息、中断、重启恢复通过 | ✅ 主路径：DSH `followup/sendMessage` + Session 事件自动轮次已替换；⏳ 自动重试与重启全剧本加固 |
| P4 | Public Journal 与 Context Broker | 快照一致、回执可审计、盲评屏障与私有边界通过 | ✅ 2026-12-18 第二批；确定性 exit-gate 全过 |
| P5 | Conversation View 与官方右栏 | 议题执行页迁入根 Session；删自绘会话 | ✅ 2026-12-18 最终收敛：原生工作空间栏 + `pantheon` 众神模式 + composer dock + 原生任务图自动展开 + 官方右栏；⏳ 旧自绘死代码清理 |
| P6 | 真实引擎端到端与迁移 | 四席/多轮/直聊/停车/收口/重启全过 | ⏳ Gaea+ZCode 真机自动一轮全闭环已过；四席多轮/停车/重启全剧本待继续 |
| P7 | 切换、清理与文档 | 默认走新架构，旧 runner 退役策略明确，全链绿 | 待 P6 |

## 2.1 2026-12-18 已实现与真机证据

### 隔离兼容闸

- `work/pantheon-dsh-spike/` 在 DSH `0.3.0-rc.2` 上装社区
  `@goodjin2/dsh-acp-agent@0.3.2`；原 engine 范围 `<0.3` 在实验副本先放宽到 `<0.4`。
- 假 ACP 链路验证通过：真实根 Agent → `spawn` 真实 Child Session → 首轮 → 工具卡 →
  `sendMessage` 续轮 → `interrupt` → catalog → 宿主重启冷恢复；外部会话映射丢失时，
  适配器按 DSH Child Session 历史文本重放接续，同一 DSH childId 延续到第 5 轮。
- 兼容断点三项已修入本地 fork：
  1. engine 接受 DSH 0.3；
  2. `allowDelegatedChild` 显式 opt-in（默认仍保持上游把受委派孩子留原生）；
  3. DSH 0.3 把首个 surface `system/message` 保护为 prompt head；ACP live-status 不再写成
     后续 `system/message`，避免真实引擎子 Session 无法重载。

### 主软件 3094 已接线

- Host RPC 新增：
  - `prepareRoom`：为议题创建/恢复独立 `pantheon` 主席根 / 主对话 Session；
  - `prepareSeat`：按席位建/复用真实 Child Session；`fresh=true` 可强制新一代；
  - `room`：按 rootSessionId 反查所属议题。
- 持久化 `dshRoom.rootSessionId` 与 `seatSessions`（包含 childSessionId / presetId /
  mode / subagent name）。根是独立主席/主对话，不兼任任何席位；Gaea、Codex、Grok、ZCode
  都是根下真实 Child Session；旧 `mode:root` 的 Gaea 记录在下一次使用时自动迁移为
  `pantheon-gaea` 子席；`fresh=true` 会避开 catalog 旧名称，如 `codex-2`。
- 根与四席共五个 preset 已真跑：
  - `pantheon` → 独立主席根 / 主对话（`众神模式`），只承载主对话与根 Agent 身份；
  - `pantheon-gaea` → Gaea 真子席，保留 Gaea 人设与 DSH 原生文件/命令/检索/网页工具；
  - `pantheon-codex` → `@agentclientprotocol/codex-acp@2.16.1` + 系统 Codex CLI 自有工具；
  - `pantheon-grok` → 官方 Grok Build CLI 自有 terminal/fs 工具；
  - `pantheon-zcode` → `zcode-acp-server@0.118.1` + 新 `zcode-acp` 方言，模型为
    `account:bigmodel-individual-coding-plan\GLM-5.3-Flash`、mode=plan；
- 主席是独立根主对话 `pantheon`：`config.chairman=gaea` 仅保留为兼容/身份标签；Gaea
  始终是 `pantheon-gaea` 参会子席，只做 opening/discussion，不承接 moderation / verdict。
- V5 节点点击不再挂自绘聊天：RPC 建席后打开官方
  `dsh-resource://subagentchat/session/...` 真实子会话；导航由原生工作空间栏承担。
- 官方右栏里对 Gaea 真聊已成功；Grok 真读 `go.mod` 返回 `github.com/gaea/gaea`；
  Codex 真跑 shell 返回 `PANTHEON_CODEX_TOOL_OK`；ZCode 在 plan/GLM-5.3-Flash 下真读
  `go.mod` 返回同一 module 路径。
- **第二批自动议事**：`runDshSeat` 用真实根 `followup` / `subagents.sendMessage` 投递
  正式任务，订阅 `session/event` 收集入站消息、turn、工具、assistant 与 usage；所有
  席位（含 Gaea）均走真实 continuable Child Session，根只承载独立主对话。
- **Public Journal / Context Receipt**：`publicSeq` 追加写入；并行盲轮冻结上下文并在
  屏障后按名册顺序发布；`buildPublicJournalHistory` 只渲染 Receipt 对应窗口并注入
  实际任务书；`contextCursors` 让下一轮只投递 delta；失败、gate、私有直聊不产生公开
  条目。`messageRef.seq` 以真实 `user/message` 事件坐标回填。
- **真机证据**：3094 议题 `pan_mxstgvll8q7k`（Gaea+ZCode，独立 1 轮）completed。
  Gaea 用 DSH `read`、ZCode 用其 ACP `Read` 各自读到 `package.json` 的
  `name=gaea-v5-base`；ZCode 配置帧确认 BigModel Individual Coding Plan /
  GLM-5.3-Flash / plan。Journal 1–4 为 Gaea、ZCode、主席小结、终局；4 条 Receipt
  message seq 25/49/38/46，边界 0→0（同窗同 hash）、0→2、2→3。并行阶段 Gaea 先
  收声时 Journal 仍为 0，直到 ZCode 收声明屏障后才发布 2 条。

### 2026-12-18 第三批：V5 界面最终收敛（已上 3094）

用户拍板「新建会话使用众神模式 + 输入框下方席位设置；开始后进入 DSH 原生对话；父对话
派子代理时右侧自动打开原生拓扑；编队旁加众神殿页签阅读逐轮论证」。本批已全部落主软件：

- **导航原生**：`fork-sidebar` 把「众神殿」改为 `mode:'workspace', preset:'pantheon'`，
  左侧原生工作空间栏承担场次树；`V5IssueRail` 与自建建题拦截入口撤出运行路径。
- **众神模式**：`preset-pantheon` 以 `id: pantheon`、名称「众神模式」注册，绑定
  `zai-coding-cn / glm-5.3-flash`；原生新建会话直接得到该预设。`PantheonComposerDock`
  挂在 `conversation.composer.dock`，hero 空会话由 `PantheonHeroSeatPortal` portal 同一
  dock；开始把当前原生 Session 作为 `rootSessionId` 绑定，成功后保持「对话」页签。
- **自动原生拓扑**：`PantheonTabGate` 观察 `room.dshRoom.seats`，根会话首次 0→N 外部子席
  时调用 `betterSidebar.openTab({ type:'subagent', title:'任务管理' }, { sessionId: root })`，
  自动展开默认 graph 工作流图；每根仅一次，手动选席位会话后不抢回，禁用任务页签时不越权。
  拓扑节点「查看转录」走官方 `subagentchat`，显示真实 Child Session 与自有模型/工具/composer。
- **顶部五页签**：对话 / 轨迹 / 上下文 / 编队(order 30) / 众神殿(order 31)。众神殿 View
  新增 `gp5-arguments` 逐轮阅读区，展示当前轮的逐席 Markdown 正式陈词、贡献 ID、时间与
  共识/置信度/剩余分歧协议 chips；窄屏折叠到「更多会话视图」时顺序不变。
- **3094 真机**：议题 `pan_mxsuxousuxhj`（Gaea+ZCode 单轮）从原生侧栏新建，
  root `session-2e503b6c-6790-4d33-aa44-0d6f141062b8`，child
  `11babe58-b34b-4173-b71c-62885b2595cf`。观察链：开始后原生「对话」仍选中 → 右栏自动
  出现工作流图（主代理 + ZCode）→ 节点「查看转录」右栏出现真实 ZCode 会话（模型
  `BigModel · GLM-5.3-Flash`）→ 顶部众神殿页签读到 Gaea 开场、ZCode 开场、Gaea 主席小结
  共 3 条正式记录。验收场留 `waiting_input` 供查看。
- **回归**：host smoke 160；panel 17 景全绿（V5 主 22 / live 9 / error 3 / 新 topology 8，
  topology 覆盖 0→N 自动开一次、不重复抢焦点、order 31 与论证 Markdown）；verify-all
  `--checks` 6 步全绿。

### 2026-12-18 最终修正：独立主席 / Gaea 子席彻底分离 + 主席专属编排栈（已上 3094）

用户先后纠正「Gaea 作为主席也要另派一个 Gaea 子席；主席独立为主对话」与「`chairman=gaea`
时轮间小结/终局不能由 Gaea 子席完成，主席要拥有自己的编排能力/工具/技能/提示词」。最终
落地为“根主席 + 全子席”彻底分轨：

- **独立主席根**：`ensureDshRoot` 创建根统一 `agentPreset:'pantheon'`；persona 改为
  众神殿独立主席（根主对话），不兼任任何席位。原生新会话 `rootSessionId` 绑定议题时
  由 `primeDshRoot` 补初始化轮“会场已就绪”；空根不再退化为新会话欢迎页。
- **Gaea 只做参会子席**：`pantheon-gaea`（Gaea 人设 + DSH 原生 pwsh/fs/search/web 工具）
  始终是根的真实 Child Session；`ensureSeatSession` 删除任何 `gaea→root` 兼任分支，
  四席全部 spawn 为子席。Gaea 子席不挂主席工具面/技能，提示词明确非主席、只做陈词。
- **主席任务只走根**：DSH 主路径 `runSeat` 把 `phase=moderation`（轮间小结与 verdict）
  路由到 `runDshSeat(seatId:'chairman', asChair)` → `root.followup`；`driveLoop`/`closeOut`
  的主席阶段不再调用任何子席。贡献 `seatId=chairman`、`seatName=众神殿主席`、
  `chairmanSeat=chairman`、`engineSessionId=rootSessionId`；Context Receipt/Cursor 使用
  独立 `chairman` 游标，不污染 Gaea 子席游标。旧 `GAEA_PANTHEON_DSH_LOOP=0` CLI 回退线
  保留旧语义，不影响主路径。
- **主席专属工具面**：`preset-pantheon` 挂 `gaea-pantheon` `face:tool`，注册 9 件工具：
  `pantheon_session_list / pantheon_session_get / pantheon_chair_dispatch /
  pantheon_chair_brief / pantheon_chair_summary / pantheon_chair_verdict /
  pantheon_ledger_set / pantheon_note_add / pantheon_seats`。`dispatch/brief` 仅接受
  Gaea/Codex/Grok/ZCode 的 opening/discussion，拒绝 moderation；`summary/verdict` 仅主席
  工具面提供。`serviceFor(ctx,false)` 防止工具面 ctx 覆盖宿主级 DSH runtime。
- **主席专属技能**：`plugins/gaea-pantheon/skills/pantheon-chair/SKILL.md`（角色边界、
  自动/手工编排流程、9 工具、主席信封、Verdict 纪律与决策表）；`preset-pantheon` 增
  `skill-filesystem` + `tool-skill`，package.json `files` 增 `skills`。
- **主席专属提示词**：`assembleChairPrompt` / `assembleVerdictPrompt` 对 `CHAIRMAN_DEF`
  用独立主席文案（不兼任席位、不得让子席代写、专属技能/工具在位、自动轮 Host 直接收声
  不重复落档）；`assembleSeatPrompt` 增 `【角色边界】`，`buildBrief` 独立显示
  “主席（独立主席 / 主对话，不兼任参会席位）：众神殿主席”。
- **档案迁移与守门**：旧 `mode:root` Gaea 记录下一次 `prepareSeat`/续跑时自动迁移为
  `pantheon-gaea` 子席并覆盖映射；`check-patch-yaml` 正向要求根 + Gaea 子席 + 根上工具面/
  技能目录/`tool-skill`，并断言 Gaea 子席不得挂主席工具面；modelcenter/home 增
  `pantheon-gaea` 绑定。
- **前端对齐**：`PantheonComposerDock` 移除子席“主席”下拉，固定显示「独立主席 · 主对话」；
  V5 结果节点按 `live.chairman` 显示主席在播，不再把 `config.chairman` 映射到座位。
- **回归**：pantheon host smoke **168 passed**（9 件工具面/边界、`pantheon_session_get`/
  `pantheon_chair_summary`/`pantheon_chair_verdict` 实际执行、独立主席/终局/参会席提示词、根主对话收 moderation+verdict 而 Gaea 子席只收
  opening/discussion、Receipt/Cursor 归属、旧 `mode:root` 迁移）；V5 panel 主 23 / live 9 /
  error 3 / topology 8，全 panel 17 景全绿；`verify-all --checks` 6 步全绿。
- **3094 真机**：重启后当前 PID `36248`，新建「验收：独立主席主持与 Gaea 参席分离」（仅 Gaea
  参会、单轮）completed。根 `session-2abc8a02-0e5a-4a6f-bdb5-53d7b91e380a` 主对话
  输出初始化 → 轮间小结 → 终局；Gaea 子席 `247c036d-4969-43b6-85cf-97f7ec666b94`
  只完成 opening。三条贡献：`gaea:opening`（engine=Gaea child）、`chairman:moderation`
  与 `chairman:verdict`（engine=root、chairmanSeat=chairman）；Receipt seq=24（Gaea
  child）/29、37（均 root），outcome 均 completed。随后在根主对话实测调用
  `pantheon_session_get · pan_mxsvqgp3usus` 成功返回 completed 与 2 条主席小结，
  并成功加载 `pantheon-chair` 技能。

### 当前未完成 / 风险

- 旧 `runner` 仍在 `GAEA_PANTHEON_DSH_LOOP=0` 回退线保留；默认自动议事已走 DSH 原生
  根/子 Session 与事件。旧 `SeatConversationPane` 仅剩未挂载死代码。
- `schemaVersion` / `rounds[]` 正式数据模型、DSH 轮级自动重试，以及四席多轮、人工
  停车、宿主重启后续跑的真实全剧本尚未补齐；`dshRoom/seatSessions/publicJournal/
  contextReceipts/contextCursors` 已持久化。
- Codex 的 Windows sandbox provisioning service 在 DSH 子进程不可用；当前
  `pantheon-codex` 临时用 `agent-full-access` 才能执行自有工具，不能视为终态安全配置。
- `SeatConversationPane` 仍留作未挂载的 V4 历史源码与样式，V5 运行路径已不使用；P5 收尾
  时删除。

## 3. P0：文档与任务登记

交付：

- 原生架构文档；
- 本迁移计划；
- `.gaea/todos.md` 登记主线；
- 固定社区包来源、版本和许可证审计记录。

## 4. P1：隔离兼容实验

### 4.1 实验环境

- 目录：`work/pantheon-dsh-spike/`
- Host：使用当前 V5 同版本 `@deepseek-ai/dsh@0.3.0-rc.2` 的独立副本或精确安装；
- Home：实验目录内独立 `home/`，`DSH_HOME` 仅对该进程设置；
- Profile：单独 `profiles/web`，只装 Web 基座、subagent 相关包和待测社区包；
- 端口：专用端口（例如 3097），不得占用 3094；
- 工作区：实验目录内临时 workspace，不放真实凭据或用户会话；
- 社区包：从已下载的 `@goodjin2/dsh-acp-agent@0.3.2` tarball 开始，记录 SHA256 与
  许可证；不直接改 `node_modules` 作为最终方案。

### 4.2 静态兼容审计

对照 DSH 0.2 假设与 0.3 实际 API，列清断点，至少覆盖：

- preset row schema、scope 隔离与 leaked-service 审计；
- `agent/created`、`agent/pre-step`、`session/event` 的签名与 scope；
- Agent 私有 `step` 接管点、函数参数形状 `PreparedStep`；
- `session.append(type, data, surfaceIntent)` 与 `assistant/message` 事件形状；
- `agent/model-selection`、projection、session store、session controller 服务名；
- `subagent` → `subagents` 服务与父子目录 API；
- 官方 subagent catalog 投影能否看到这些真实 Child Session；
- 浏览器 ACP 过程视图是否和新版 slot/runner 冲突。

产出 `work/pantheon-dsh-spike/COMPATIBILITY.md`，每一项标“可原样/需适配/不可用/待动态
验证”，并附证据路径与最小复现。

### 4.3 动态验收矩阵（必须逐项有日志或自动化）

| # | 场景 | 通过标准 |
|---|---|---|
| G1 | 宿主装载 | 宿主启动无致命错误；目标 preset 出现在 registry；插件 health 报挂载成功 |
| G2 | 真实父子创建 | 活的根 Agent 能指定 `agentPreset` spawn 子席，返回稳定 `childId` |
| G3 | 本地 Session | `sessionQuery` 能查到子 Session；header 的 parent/preset 正确；catalog 列出该子席 |
| G4 | 工具与终态 | 子席的 assistant 消息、工具调用/结果、结束状态全部进入该 Child Session |
| G5 | 续聊 | Host `sendMessage` 与官方子会话 composer 都能在下一轮到达同一外部引擎会话 |
| G6 | 中断与观测 | interrupt、catalog、status、usage/token/timing 可在官方投影中观察 |
| G7 | 冷恢复 | Host 重启后根可恢复；根在线时能从 catalog 恢复并继续子席 |
| G8 | 官方右栏 | 在真实 DSH Conversation 中点击/打开子席，官方 `subagentchat` 渲染该 Session，而非空页或外部 entry |

### 4.4 首次实验顺序

1. 建独立 home/profile，先不装社区包，跑 Web + 官方 subagent 最小组合，确认基线；
2. 安装社区 tarball 到实验 profile，仅启动宿主，收 boot/stderr/health；
3. 按兼容报告做最小 patch（只修可证明的 API 漂移）；
4. 用假 ACP 可执行文件先跑通 `initialize → session/new → prompt` 与 DSH 落档，避免模型
   授权和网络变量掩盖协议问题；
5. 再逐个切真实 Codex、Grok、ZCode（按本机授权可用性）；
6. 最后做重启、冷恢复和官方 UI。

### 4.5 P1 止损线

- 不允许修改主树 `home/profiles/web/*` 来过闸；
- 不允许通过去掉版本检查后只证明“模块能 import”；
- 不允许用 Pantheon 自建事件冒充子 Session 工具卡；
- 若社区实现依赖的某个私有 step 接管点在 0.3 已无法稳定接入，停止硬 patch，改为：
  - 优先寻找 DSH 0.3 官方/社区等效 preset 适配层；
  - 其次在 `plugins/` 维护带许可证和上游 pin 的最小兼容适配器；
  - 仍不满足时，保留该引擎的旧 runner 作为明确标注的降级通道，不伪造 DSH 对话。

## 5. P2：引擎 preset 与适配器

### 5.1 工作包

- 定义 `pantheon-chair`、`pantheon-gaea`、`acp-codex`、`acp-grok`、`acp-zcode` 的
  preset 组合；
- 为每个 preset 写“引擎入口、授权、模型目录、工具、审批、cwd、恢复”配置说明；
- ZCode 保持桌面授权默认模型 `account:bigmodel-individual-coding-plan\GLM-5.3-Flash`，
  若不能从 ACP 运行时目录验证则不加入可选名册；
- 为 ACP 假引擎写集成夹具，覆盖流式文本、工具调用、失败、NEEDS INPUT、取消、续接；
- 为适配器保留许可证与上游版本 pin；若做 compat patch，记录精确 diff。

### 5.2 出口闸

- G2–G5 对至少 Codex + ZCode 双向通过；Grok 以本机真实授权态实测，不可用要明示；
- ZCode 工具结果进入 Session，且续轮使用同一外部 session；
- 任一被记住的“外部引擎预设”若实际仍是 API 直连，必须在 preset 元数据中标注降级且
  不进入正式四席验收。

## 6. P3：会话域与 Host 编排器

### 6.1 数据模型升级

在 `session.json` 增加并版本化：

- `schemaVersion`；
- `rootSessionId`（兼容现有 `parentSessionId` 命名时提供迁移别名）；
- `seatSessions[seatId] = { sessionId, presetId, mode, createdAt, lastMessageRef }`；
- `rounds[] = { roundId, kind, contextWindow, assignments, barrier, outcomes }`；
- `journal[] = { publicSeq, kind, actor, sessionRef?, hash, body | summary }`；
- `contextReceipts[]`；
- `artifacts[]` / `verdictSessionRef`。

旧档案读取后不原地破坏；首次在新架构续写时写迁移版本和 `legacy` 证据。

### 6.2 Host 服务

- `ensureRootAgent(issue)`: 创建或恢复 `pantheon-chair` 根 Agent；
- `createSeat(issue, seat)`: `spawn` 本地子 Session，绑定 preset 与 `name`；
- `sendRoundTurn(issue, seat, prompt)`: `sendMessage`/首轮 activation，写 Receipt；
- `awaitTurn(...)`: 观察 Session 事件与状态，不依赖 Pantheon runner 进程；
- `interruptSeat(...)`: 调 DSH interrupt，并收敛业务状态；
- `runRound(...)`: 计划、并行/串行、屏障、判据；
- `assembleVerdict(...)`: 向主席根投递真实任务，读取其 Session 最终消息；
- `resumeIssue(...)`: 恢复根并验证全部 catalog 成员。

所有“等结束”逻辑必须处理取消、超时、进程退出、根离线、冷恢复和重复事件；不能只等
一次 `subagent/end` 或假定目标必驻留。

### 6.3 出口闸

- 使用假引擎建一场 2 席、2 轮议题，可从 Host 与 Session 日志核对每条入站/出站；
- 一席超时/失败不影响记录完整性，重试生成新 attempt 而非覆盖旧消息；
- interrupt 后 Session 与议题状态一致；
- 重启 Host 后可恢复根并继续未完成轮次；
- Host smoke 全覆盖，不触真实引擎/真实 home。

## 7. P4：Public Journal 与 Context Broker

### 7.1 工作包

- `appendPublic(entry)` 独占写入并分配 `publicSeq`；
- `freezeWindow(from, to)` 生成不可变快照哈希；
- 每个席位 prompt builder 只接受快照与自身 assignment；
- 并行轮收集暂存结果，屏障后按确定顺序原子提交；
- 轮次提交与 `contextReceipt.settledAt/outcome` 同事务写档案；
- 私有用户输入路由不经过 `appendPublic`；
- 人工公开发言走显式入口，创建 public entry 与目标范围。

### 7.2 出口闸

- 同轮所有席位的 `fromPublicSeq/toPublicSeq/stableContextHash` 相同；
- 早完成席的结果在同轮其他席的 prompt 与 Receipt 中出现次数为 0；
- 下一轮只收到正确的 journal delta；
- 私有直聊后 Journal 无新增，其他席与主席输入无对应文本；
- 人为中断/失败不会产生半条 public entry。

## 8. P5：Pantheon Conversation View 与官方右栏

### 8.1 UI 迁移

- 导航改由 DSH 原生工作空间栏承担（`gaea-sidebar` 的众神殿 = workspace 板块，预设
  `pantheon`）；旧自建议题栏退出运行路径；
- 原生新建会话即「众神模式」，输入框下方通过 `conversation.composer.dock` / hero portal
  提供席位、主席、轮次与路径设置；点「开始议事」把当前 Session 绑为 `rootSessionId`，
  **保持原生「对话」页签选中**；
- 为已绑定根 Session 注册 `conversation.view` 众神殿页签（order 31，紧邻编队 30）：
  动态拓扑 + 轮次轨道 + 逐轮 Markdown 论证阅读 + 人工控制；
- 根会话首次派生外部子席（0→N）时自动前台展开 better-sidebar 原生「任务管理」graph；
  节点「查看转录」与 V5 席位点击统一进入官方 `subagentchat` 真实 Child Session；
- 拓扑/轨道消费 Pantheon 业务档案 + DSH 会话投影，不再读自绘 trace 作为聊天正文；
- 窄屏尊重官方右栏 fullscreen 行为，不复制第二套响应式聊天层；
- 明确标识“私下追问”与“公开发言”。

### 8.2 删除项

- 从运行时撤下 `SeatConversationPane`；
- 删除或隔离其 CSS、活动 turn 聚合和自绘输入框；
- 面板 smoke 改为断言官方服务调用地址、kind 与节点映射，不 snapshot 自绘聊天。

### 8.3 出口闸

- 在真实 DSH 页面打开议题，根 Session 在屏，右栏由官方插件渲染；
- 在众神殿工作空间点原生新建会话：模式为众神模式，输入框下方仅一套席位设置；开始后仍停
  原生对话，右栏首次出现子席时自动展开 better-sidebar 工作流图（每根一次）；
- 点 ZCode/Codex/Gaea 节点分别打开不同真实 `sessionId`；
- 在右栏输入并发送能改变该 Child Session 消息数且引擎收到；
- 顶部顺序为 对话 / 轨迹 / 上下文 / 编队 / 众神殿，且众神殿能按轮读出每个 Agent 的
  正式陈词、贡献 ID、席位与主席小结；
- 关闭/切议题后右栏归属正确，不串到上一场；
- 禁用 JS 面板自绘路径后，应用仍能显示真实对话。

## 9. P6：端到端验收与旧场迁移

### 9.1 真机剧本

1. 新建议题，选主席与四席；
2. 查看每个节点都在 catalog 中且对应真实 Session；
3. 盲评一轮：核对共同窗口、屏障提交、工具与终态；
4. 第二轮：核对 delta、各席独立历史与主席 moderation；
5. 右栏点 ZCode：确认桌面授权模型与 Read 工具，随后追问；
6. 右栏对某席私有追问：确认不公开；
7. 面板公开发言：确认进 Journal 并按规则投递；
8. 触发 NEEDS INPUT / 人工停车 / 继续 / 中断；
9. 收口生成 Verdict，再从主席根 Session 和右栏核对原文；
10. 重启 Host，重新打开议题、冷恢复并续一轮；
11. 至少一个外部引擎临时不可用，核对如实失败/降级，不污染纪要。

### 9.2 旧场

- 扫描 `pantheon-sessions/`，按 `schemaVersion/rootSessionId` 区分新场与旧场；
- 旧场默认只读 Legacy 视图，仍能导出原 Markdown 与 Verdict；
- 提供显式导入命令/按钮，新建真实根/子 Session 并标记 imported，不重写旧档；
- interrupted 旧场不自动当新架构活场恢复，避免双重调度。

## 10. P7：切换、退役与验证

- 新架构按议题/全局 feature flag 灰度；开关切换只影响新调度，不中断已跑轮次；
- 真实端到端连续通过后，新建议题默认走新架构；
- 旧 custom runner 在保留显式降级 preset 的前提下停用外部直跑编排；
- 移除旧 transcript/live 拼接数据与 UI 代码，减少双事实源；
- 更新 README、`.gaea/progress.md`、`.gaea/todos.md`、ADR 状态；
- 跑：
  - `node scripts/host-smoke/all.mjs`（含新 Pantheon Session 夹具）；
  - 新 `scripts/panel-smoke/pantheon-v5.mjs`；
  - `node scripts/verify-all.mjs --checks`；
- 通过 `scripts/start-v5-app.ps1` 重启与真机走查。

## 11. 首批任务清单

### P1-A 隔离实验骨架

- [ ] 创建 `work/pantheon-dsh-spike/` 生成脚本或实验说明；
- [ ] 建独立 host/home/profile/workspace；
- [ ] 记录社区 tarball SHA256、MIT LICENSE 与上游 commit（若可得）；
- [ ] 启动实验宿主并留 boot/stderr/health 证据。

### P1-B 社区包兼容审计

- [ ] 列出 import / 运行时私有接点；
- [ ] 对照 DSH 0.3 类型与实现逐项判定；
- [ ] 复现第一个真实阻断错误；
- [ ] 写最小补丁并说明为何不能只靠配置解决。

### P1-C 最小真实链路

- [ ] 假 ACP 引擎 → 真实 Child Session → 官方右栏；
- [ ] Host `sendMessage` 续一轮；
- [ ] 重启与冷恢复；
- [ ] 真实 ZCode（优先）验证授权模型、会话与工具；
- [ ] 真实 Codex/Grok 按本机可用性补测。

## 12. 风险与应对

| 风险 | 信号 | 应对 |
|---|---|---|
| ACP 插件依赖 0.2 私有实现 | boot 失败 / step 不被调用 / append 校验失败 | 隔离实验先定位；做薄兼容层；不把可 import 当兼容 |
| 全局面板下官方右栏不可用 | `sidebarRight.mounted === undefined`、openResource throw | 改为根 Session 的 Conversation View，不为绕限制自绘右栏 |
| 根 Agent 离线导致子席无法继续 | `subagent/delivery-unavailable`、根权限校验失败 | Host 先确保根在线/可恢复；右栏入口在会话层补齐恢复 |
| ACP 会话与 DSH 续接错位 | 续轮丢失上下文或串到别席 | 每个本地 Session 绑定外部 sessionId；假引擎验证多次续接/重启 |
| 公共/私有上下文泄漏 | 私有直聊进 Journal 或他席 prompt | 单一公开入口、Receipt 审计、隔离测试 |
| 并行轮出现观察者效应 | 早完成结果进入同轮 prompt | 轮次冻结 + 屏障 + 批量提交，不用“完成即广播” |
| 双调度 | 旧 runner 与新 Host 同时推进同一场 | schema/feature flag 互斥；旧场只读；迁移显式 |
| 外部权限/工具扩大 | 子席出现自动委派或越权 | preset 最小工具面；审批 fail-closed；子席权限创建时固定 |
| 删除议题误删真实会话 | Session 数据丢失 | 业务删除与会话删除分开确认、分别审计 |
| 主服务被实验污染 | 3094 profile/home/凭据变化 | 实验独立目录/端口/DSH_HOME，完成后清理清单化 |

## 13. 回退线

任一切换点都可回退到现有实现：

1. P1/P2 只在 `work/` 实验，没有生产面；
2. P3/P4 先在测试与隐藏 RPC 运行，旧 UI 不改；
3. P5 用 feature flag 在新建议题启用；关闭后新场仍可用 Legacy 视图读取，旧场不受影响；
4. P7 前不物理删除旧 runner 代码，优先解除调度入口；
5. 任何真机异常，先停新场调度并把议题标为 interrupted，不删除任何 Session 或 Pantheon 档案。

