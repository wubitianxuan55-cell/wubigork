# 众神殿原生 DSH Session 架构（方案 A）

状态：A 方案主路径与 V5 原生界面均已落地（原生会话、官方右栏、四席工具、DSH 自动议事、Public Journal / Context Receipt、原生工作空间栏 / 众神模式 / 自动拓扑 / 论证阅读）；四席全剧本加固仍在进行  
日期：2026-12-18  
范围：Gaea V5 / 众神殿 / DSH 0.3.0-rc.2

实施注记（2026-12-18 第二批）：自动轮次已由 Host 通过真实 DSH 根/Child Session、`sendMessage`、`session/event` 驱动；并行盲轮屏障、Journal 窗口注入、逐席 Context Receipt 与私有直聊隔离均已在 3094 真机场 `pan_mxstgvll8q7k` 验收。Codex full-access 仍是临时安全例外。

实施注记（2026-12-18 最终修正）：导航改由 `dsh-better-sidebar` + DSH 原生工作空间栏承担，自建议题栏已撤下；原生新建会话使用 `agentPreset: 'pantheon'`（「众神模式」），输入框下方席位设置通过官方 `conversation.composer.dock` / hero portal 注入，开始议事绑定当前 Session 为根且**不切走原生对话**。根会话是**独立主席 / 主对话**，不兼任任何参会席位，并承载主席专属工具面（9 件 `pantheon_*`）与专属技能 `pantheon-chair`；轮间小结、派工、台账治理、终局 Verdict 全部由根主对话亲自完成。Gaea 即使被选为 chairman 也只是 `pantheon-gaea` 参会子席，只做自己的 opening/discussion，绝不再代行主席职责。根会话从 0 个外部子席变为 N 时，前端调用 better-sidebar 公开面自动打开原生「任务管理」工作流图；拓扑节点「查看转录」进入官方 `subagentchat` 真实子会话。顶部视图为 `对话 / 轨迹 / 上下文 / 编队 / 众神殿`，众神殿固定 order 31 紧邻编队 30，按轮展示各席正式陈词与主席小结。

## 1. 结论

众神殿不再维护一套与 DSH 平行自演的“伪会话”，而是把一场议题直接建成一棵真实的
DSH Agent 树：

- 主席是一个真实的 **DSH 父 Session / 父 Agent**，也是议题根 Session；新流程直接复用原生
  「众神模式」空白会话（`agentPreset: pantheon`）作为根，而不是另建脱离界面的第二棵根；
- 根 Session 是**独立主席 / 主对话**（`pantheon` preset，专属工具面 + `pantheon-chair`
  技能），不兼任任何参会席位；Gaea、Codex、Grok、ZCode 都是根下面的真实 **DSH 子
  Session**。Gaea 子席（`pantheon-gaea`）只发表自己的 opening/discussion；轮间小结与终局
  永远不由 Gaea 子席承接；
- 外部引擎通过适配器接管子 Session 的轮次，但用户、工具、消息、用量、状态和续接都
  写回 DSH Session 日志，不再由众神殿另存一份完整对话；
- Host 上的众神殿服务负责议事基础设施与下限：议题、轮次预算、名册、Public Journal、
  Context Receipt、停车门、停机判据与溯源；独立主席根通过专属工具/技能/信封负责编排判断、
  派工、轮间小结与终局 Verdict。Host 保留确定性轮次与共识门/预算终裁，防止失控；主席
  无法把任何主席任务转交给子席；
- 原生右侧栏同时承载两条视图：父会话首次派生子席时自动展开 better-sidebar 的原生
  「任务管理」工作流图；点击节点的「查看转录」再打开 DSH 官方 `subagentchat` 资源，
  不再挂自绘 `SeatConversationPane`。

这里的“外部引擎”不是 DSH `subagent-acp` 那种一次性外部执行条目。众神殿席位需要
可冷恢复、可继续输入、可在官方右侧 Conversation 中查看的真实本地 Session，因此目标
是 **本地 DSH Child Session + 预设内的 ACP 引擎适配器**。社区
`@goodjin2/dsh-acp-agent` 的“接管 preset 会话轮次”方向符合这一要求，但它当前只声明
支持 DSH `<0.3`，必须先隔离移植和验收，不能直接装进主 profile。

## 2. 为什么必须改

当前实现有三个结构性缺口：

1. 右侧 `SeatConversationPane` 是把众神殿贡献、trace、live 数据重新拼出来的 UI，
   不是 DSH Conversation。它看起来像聊天，但不是真实 Session、没有官方工具卡、输入、
   附件、用量、续跑与恢复语义。
2. 外部席位由众神殿 runner 直接拉起 CLI/API，再把文本写成 contribution。对话源在
   引擎或 runner 进程里，DSH Session 只是落结果，父子关系、工具过程与会话目录都不存在。
3. 众神殿现在占据全局 `main` 面板。DSH 官方右栏只在 Conversation 占据主栏、存在
   on-screen Session 时可用；全局面板下 `ctx.sidebarRight.mounted` 为 `undefined`。
   因此“只把自绘右栏换成 `openResource`”仍然打不开。

目标不是把现有自绘画布换成另一套自绘聊天，而是让众神殿进入 DSH 的 Session、Agent、
Conversation 和 Sidebar 模型。

## 3. 架构总览

```text
浏览器
  ├─ DSH 原生工作空间栏（众神殿板块 / 工作空间 / 原生会话树）
  ├─ 原生新会话（agentPreset = pantheon，众神模式）
  │    └─ 输入框下方 PantheonComposerDock（席位 / 主席 / 轮次 / 路径）
  ├─ 主席根 Session 的原生 Conversation
  │    ├─ 顶部视图：对话 / 轨迹 / 上下文 / 编队(30) / 众神殿(31)
  │    └─ 众神殿 View：动态拓扑 + 轮次轨道 + 每轮论证阅读 + 人工控制
  └─ DSH 官方右侧 Sidebar
       ├─ better-sidebar 原生「任务管理」工作流图（派生子席时自动展开）
       └─ 官方 subagentchat（点拓扑「查看转录」或 V5 席位节点）
            └─ Gaea / ZCode / Codex / Grok 等真实 Child Session

Host / DSH
  ├─ Pantheon Domain Service
  │    ├─ 议题档案 / 名册 / 轮次 / 判据
  │    ├─ Public Journal（publicSeq）
  │    ├─ Context Broker（快照 / 投递回执）
  │    └─ 溯源 / Verdict / 结果导出
  ├─ Pantheon Session Orchestrator
  │    ├─ 创建 / 恢复主席根 Agent
  │    ├─ spawn 真实子 Session（agentPreset 指定引擎）
  │    ├─ subagents.startActivation / sendMessage / interrupt
  │    └─ 观察 Session 活动并提交轮次结果
  └─ Agent Presets
       ├─ pantheon            众神模式独立主席根 / 主对话（不兼任席位）
       ├─ pantheon-gaea       Gaea 参会子席（DSH 工具；只做 opening/discussion）
       ├─ pantheon-codex       Codex ACP 引擎
       ├─ pantheon-grok        Grok Build CLI 引擎
       └─ pantheon-zcode       ZCode ACP 引擎（BigModel Individual Coding Plan）
```

## 4. 四个不可混淆的事实源

### 4.1 DSH Session 日志：对话事实源

每个主席和席位的真实 DSH Session 是以下事实的唯一权威来源：

- 用户消息、Host/主席发给席位的任务消息；
- assistant 最终消息、流式草稿与 attempt；
- 工具调用、工具结果和审批记录；
- 模型选择、用量、时间、运行状态；
- preset、父子血缘、子代理目录与冷恢复所需状态。

众神殿不再在 `session.json` 中复制完整 transcript。UI 不把 Pantheon 贡献渲染成聊天；
它只显示议事视图中的摘要、状态与引用，点击后由官方 Conversation 读取 Session 日志。

### 4.2 Pantheon 档案：议事事实源

`session.json` 继续保存纯业务状态：

- 议题、补充简报、工作空间、配置与预算；
- 主席根 `parentSessionId`；
- 席位映射 `seatId -> sessionId` 与引擎/preset；
- 轮次、发言顺序、盲评/独立/讨论路径；
- 公共台账条目与 `publicSeq`；
- 本轮上下文边界与投递回执；
- 停车门、人工指令、判据判定与失败记录；
- Verdict、保留异议、证据引用、最终结果哈希。

可保存从 DSH Session 提取的短摘要和消息引用，但必须带
`{ sessionId, seq, messageId?, sha256 }`，并能发现引用失效；长正文仍以 Session 为准。

### 4.3 Public Journal：公共传播事实源

一件事只有进入 Public Journal 才能被其他席位在后续轮次看见：

- `publicSeq` 单调递增、只追加；
- 每条记录有类型、作者、轮次、时间、正文摘要或 Session 引用、内容哈希；
- 流式片段、失败尝试、工具中间输出、私有用户直聊默认不进入；
- 正式陈词在轮次校验成功后一次性提交；
- 并行/盲评轮固定在轮次屏障后批量提交，避免先完成者影响后完成者。

### 4.4 Context Receipt：“这个席位本轮究竟看到了什么”的审计事实源

每个发往主席或席位的议事轮次都记录一份回执：

```text
turnId / seatId / sessionId
stableContextHash
roundId / fromPublicSeq / toPublicSeq
assignmentHash
deliveryKind              host | chair | user-private | user-public
messageRef                DSH Session 内的实际入站消息
createdAt / settledAt
outcome                   completed | failed | interrupted | needs-input
```

回执记录投递边界和哈希，不复制完整 prompt。prompt 的规范化内容由 Host 生成，实际入站
文本以对应 DSH Session 日志为准；若需公平性复核，可按内容哈希保存一轮的共享快照。

## 5. 上下文共享与独立

上下文分成四层，避免“全共享导致污染”和“全独立导致失忆”两个极端。

### 5.1 稳定共享上下文

议题卷、补充材料、工作空间/文件清单、成功标准、角色规则和输出契约，在立题时冻结成
`stableContext`。所有席位按同一哈希获得同一版本；后续改题必须产生新版本，不篡改旧轮次
所见的快照。

### 5.2 动态共享上下文

公共台账是唯一共享动态上下文。每轮开始时由 Context Broker 冻结窗口：

```text
public journal [fromPublicSeq, toPublicSeq)
```

- 同一并行轮的所有席位看到同一窗口，结果在屏障后一起提交；
- 下一轮从前一窗口的 `toPublicSeq` 继续，不重复灌入整个历史；
- 席位自己的 DSH Session 历史天然保留其私有一致性；公共台账仍是跨席位对齐的权威记录；
- 自己先前公开发言可能在公共窗口与会话历史中各出现一次。这是公告与私人记忆的语义区别，
  不把两者合并成一个不可审计的“拼接上下文”。

### 5.3 席位私有上下文

以下内容只属于该 Child Session，不自动进入公共台账，也不被其他席位或主席读取：

- 该席位的完整 history、工具输出、失败重试和内部推理；
- 用户从官方右侧输入框直接发给该席位的消息；
- 该席位未被明确发布的草稿、附件和文件改动。

用户直聊默认是私有指令。要在会议中公开一条用户输入，必须走众神殿议题栏/面板的
“公开发言”入口，由 Host 写入 Public Journal，再按轮次投递。

### 5.4 主席上下文

主席根 Session 自有完整主席对话和周会记录。Host 只把公共台账、阶段摘要、需裁决的
保留异议和规则判据送给主席，不注入席位的私有直聊。主席形成的 moderation / verdict
本身写入根 Session，并作为公共条目发布。

### 5.5 记忆

长期记忆仍只走 `gaea-memory` 的显式 `remember` / `memory_search`。记忆不等于会议
上下文，不自动作为“所有席位共享历史”召回；若某条记忆要影响一场会议，应作为补充材料
进入冻结的 `stableContext`，留下来源与哈希。

## 6. 父子交互沿用 DSH 原生机制

| 需求 | DSH 原生能力 | 众神殿职责 |
|---|---|---|
| 创建主席根 | Host Agent/Session 创建与预设挂载 | 保证议题和根 Session 一一对应 |
| 首个席位任务 | `ctx.subagents.startActivation({ provider: 'spawn', parent, agentPreset, prompt, delivery: 'caller' })` | 选择席位、preset、初始上下文 |
| 后续轮次/追问 | `ctx.subagents.sendMessage(chairAgent, childId, content, options)` | 构造本轮 prompt、登记 Context Receipt |
| 用户直聊子席 | 官方 `subagents/prompt` 与右侧 composer | 不截获、不自动公开 |
| 停止当前轮 | `ctx.subagents.interrupt(...)` / `interruptByUser` | 把人工终止映射为轮次状态 |
| 目录与拓扑 | `subagentCatalog`、Session status/token/timing 投影 | 映射为席位节点和轮次轨道 |
| 冷恢复 | 根在线时由 `sendMessage`/官方 prompt 恢复目标 | 需要编排时先恢复根 Agent |
| 右侧对话 | `ctx.sidebarRight.openResource(...)` | 只负责构造地址和选中席位 |

默认使用 **spawn** 而不是 fork：子席不继承主席私有历史，以稳定共享上下文和公开公告作为
自足输入。需要继承特定历史时也不得整树 fork 主席，应由 Context Broker 明确投影一段
公共材料，避免私有上下文泄漏。

`delivery: 'caller'` 让 Host 收集席位结果并作为工具返回值交还主席；不使用 `delivery: 'parent'`
让子席完成后自动触发主席模型。主席何时继续由主席身上的上游 Goal 决定（见 §7），
Host 不向主席投递任何消息。

### 6.1 席位运行时现状图（2026-12-27 补记）

上表是设计口径；本节是实现现状——每一项用的是哪个上游接口、哪几处是手搓的、为什么。
**动席位层（`plugins/gaea-pantheon/lib/index.js` 的 `runDshSeat` 一带）或拿众神殿对比上游
subagent / Team 之前，先读本节，再读源码。** 行号是 2026-12-27 的，以函数名为准。

| 需求 | 现状 | 位置（`lib/index.js`） | 备注 |
|---|---|---|---|
| 建席 | 原生 `subagents.startActivation({ provider: 'spawn', name, parent: root, agentPreset, agentOptions?, prompt, delivery: 'caller' })` | `ensureSeatSessionUnlocked`（约 2643–2722） | Gaea 席经 `agentOptions` 钉模型中心给该预设的绑定；返回的 activation 只留 `childId` / `name` 入 `room.seats`，`result` 与 `dispose()` 没用 |
| 席名去重 | 原生 `subagents.listDescendants(root.id)` | 同上（约 2684） | 重名时加 `-2`、`-3` 后缀 |
| 派任务书 | 原生 `subagents.sendMessage(root, targetId, blocks, { signal })` | `runDshSeat`（约 3180） | 席位日志里是 `agent-message/relay from lead`（2026-12-27 08:55 场四席各 3 回合实证） |
| 等就位轮 | 原生 `agent.whenIdle()` + 超时与中止包装 | 导出函数 `waitForAgentIdle`（约 202） | 超时是 2026-12-19 审计补的 |
| 等本轮收声 | **手搓**：按 `sentMessageId → user/message → turn/start → targetTurn → turn/end` 做事件关联，监听 `session/event` 与 `agent/assistant-stream` | `runDshSeat` 的 `consumeTargetEvent` / `bindTargetTurn` / `findSentMessageSeq`（约 2996–3207） | 约 200 行；为什么手搓见下 |
| 掐席 | 原生 `subagents.interrupt(targetId, { kind: 'ancestor', agent: root })`；掐主席根用 `root.cancel({ kind: 'user' })` | `cancelTarget`（约 3137）、看门狗 `watchChairRoots`（约 1668） | |
| 主席挡结算通知 | **手搓滤网**：在主席根的 `agent/pre-step` 上摘掉 `source.kind = subagent-settled`；摘完没有真实输入的回合直接空转结束 | `installChairSettlementFilter`（约 2492） | 2026-12-18 根因：冷恢复子席的结算通知挤进主席回合 |
| 主席续跑 | 上游 Goal（`goals.create / edit / resume / pause / complete / block`） | `armChairGoal` 等，见 §7 | 主席主驱线宿主不给主席发消息；只有宿主自驱 / 应急线用 `root.followup` |

「等本轮收声」手搓的原因（2026-12-27 对照 rc.4 源码核实，三处都没有可用的宿主侧接口）：

- `sendMessage` 只返回收件箱 `messageId`，不返回、也不等回复；
- `SubagentActivation.result` 是「该次驻留期结束后」的结果，句柄只对应首次激活——之后的冷恢复
  是新的 Activation，不归宿主（`packages/subagent/subagent/src/types.ts` 的 `SubagentActivation`）；
- 模型侧 `wait_agent` 等的是调用者的任意下一条收件箱输入，只回 `{timedOut}`，而且是给模型用的
  工具、不是宿主接口（`packages/subagent/tool-subagent-control/src/wait-agent.ts`）。

众神殿要的是「点名工具同步返回该席陈词」，所以只能自己按消息绑回合。这是上游缺口；提 issue / PR
属于对外动作，待用户同意。

### 6.2 刻意不用的原生件

| 原生件 | 不用的原因 |
|---|---|
| `subagent_fork` | 继承父的已完成历史，与席位隔离相反（见 §6 上文） |
| 模型侧 `send_message` / `list_agents` / `wait_agent` / `interrupt_agent` | 2026-12-19 用户令：主席编排唯一通道是 `pantheon_chair_dispatch`，通用子代理族会绕过圆桌栏杆与分歧台账。`pantheon` 与四个席位预设的清单里都没有这些行 |
| `subagents.selectModel` | 建席时已用 `agentOptions` 钉模型，没有事后改的需求 |
| Team 任务板（`ctx.agentTeams`、`team_task_*`、`team:policy`、`agentTeam` 投影） | 见 6.3 |

### 6.3 与原生 Team 的关系（2026-12-27 评估）

rc.4 的 `@deepseek-ai/dsh-agent-team` 只剩共享任务板（`team_task_create / list / get / update`
+ `team:policy` 提示段 + `agentTeam` 投影 + `ui-agent-team`「共享任务」分栏）。`spawn_teammate`
与 Team 专属的消息、列举、中断在 rc.2 已删，创建 / 通信 / 等待都是 §6.1 用的标准 subagent 件。

**众神殿不接 Team 任务板**，四条原因：

1. `pantheon` 预设是摊平清单，不含 `agent-team` / `tool-agent-team` 两行——接入等于改预设；
2. Team 模式按整棵树生效，一开主席与 Gaea 席同时拿到四个 `team_task_*`，这是绕过
   `pantheon_chair_dispatch` 栏杆的第二个写入口，撞 2026-12-19 的令与「所有落档只通过专属工具」；
3. `team:policy` 是写给并行写文件的执行队（要求拆分写入范围），与圆桌相反；
4. 台账的分歧 / 证据引用 / 少数意见装不进 `pending / in_progress / completed`。

席位间直聊也开不了：三家 ACP 席在 DSH 侧零工具（见 §8.3），Gaea 席禁 subagent 族；而且宿主只给
自己派发的回合落档，直聊不进公共档案，互盲轮守不住。

唯一真实的衔接点在下游：收口终局的行动项可以落到一个执行会话的 Team 任务板（`createTask` 的
caller 必须是该树的活成员，宿主要有执行根的 Agent）。这是新功能，待有「会议结论派工」的需求再立项。

**未结一问**：vendored ACP 网关的 `gateway-feed.ts` 只把 `source.kind === 'user'` 当人类输入，
而席位任务书在日志里是 `agent-message` 却被三家 ACP 席照常处理——两者对不上，没查清它走的是哪条
路径。动 ACP 席投递之前先查这个，别拿任何一边当依据。

## 7. 主席自主主持与宿主栏杆（2026-12-18 晚改版：上游 Goal 驱动，无轮次上限）

会议钟在主席身上，宿主只做秘书与安全网：

1. **主持目标**：`start` / `resume` 建档后，宿主为主席根建立或恢复一个上游 Goal
   （`@deepseek-ai/dsh-goal`，`ctx.goals.create / edit / resume`；objective = 场次定位 +
   会议流程 + 本次事由）。主席回合结束、目标仍 active+armed 时，`goal-round-driver` 自动
   投入下一条 `<goal_round>` 目标回合。**宿主不冒充用户向主席发消息**：主对话里的 user
   消息只有 `source.kind=goal` 的目标回合与 DSH 原生上下文注入（agent-instructions、
   runtime-context、time-context 等）；旧「唤醒任务书」`assembleChairWakePrompt` 与
   `primeDshRoot` 已删。目标回合提示里的 `Round n/m` 是上游续跑节拍（默认上限 200，
   到顶自动扩容最多 10 次），不是会议轮次。
2. **主席用工具主持**（技能 `pantheon-chair`）：`pantheon_session_get` 读态 →
   `pantheon_chair_dispatch` 逐席点名 → 一圈走完 `pantheon_chair_summary` 落轮间小结 →
   自行判断继续还是 `pantheon_chair_verdict` 收口。独立开场 / 互盲轮可在同一条回复里
   并行点名（工具 `isConcurrencySafe`），圆桌接力第 1 轮按发言顺序点名。
3. **工具边界的栏杆**（`chairDispatch` / `chairSummary` / `completeVerdict`，与技能同文）：
   全员圆桌（名册里本轮未缺席的席位每轮各发言一次，主席漏点的在席席位按名册补在最后）；
   一圈点完才小结；小结后才进下一轮；先小结再收口；一轮一席一次；停车 / 结束后不点名；
   墙钟预算耗尽不再点名。被拒的调用返回原因与下一步提示，不落档。
4. **没有轮次上限**：`config.rounds=0`（旧场次的非 0 值只作兜底线安全轮数）。何时收口
   由主席判断，判据写在技能里（全员共识且无阻塞分歧、成功标准逐条回应、继续讨论已无
   新证据与新核验动作）。`untilConsensus` 场未达全员一致时主席不能收口，只能继续讨论
   或停车请用户裁决；出口是用户豁免（面板「带缺口收口」/ `waive` RPC / `complete` 带
   `waive:true`），豁免后收口标记 Partial 并留警示。
5. **宿主仍是落档与生命周期的主人**：发言原子提交进档案；停车（决策门 / NEEDS INPUT）、
   失败、终止、收口同步到目标生命周期（pause / block / complete，变更包在
   `agents.withInitiator` 里做，避免上游把运行中的主席回合当宿主取消）。主席失联
   （目标回合内 8 分钟无在途工具调用）看门狗取消该回合；连续 3 个目标回合无进展 →
   宿主只代为执行本轮点名后交还主席；3 次接管 → 降级宿主自驱。
6. **三条驱动线**：`chairman`（正路径，主席持 Goal）/ `plan` 点名单（主席根停在 `acp:*`
   外部代理或宿主没有 Goal 服务时的兜底，这条线宿主仍向主席投任务）/ `host` 宿主自驱
   （旧 CLI 回退线与降级线）。env `GAEA_PANTHEON_CHAIR=chairman|plan|host` 可强制驱动；
   运行中落档为 `session.orchestration.driver`。
7. 用户在主对话按停止或 `/goal pause` → 目标暂停、会议转 `interrupted`（可续跑）；`resume`
   恢复目标并把事由写进 objective。

### 7.1 顺序、独立、盲评

- 顺序讨论：每成功一席即可提交，但只影响之后构造的上下文窗口；
- independent：一轮内所有席看到相同窗口，不互相读取本轮结果；
- blind：同样冻结输入并在轮次屏障后提交；是否在后续揭盲由配置决定；
- 中途失败：保留失败记录，不把半截文本当贡献；按配置重试、跳过或停车；
- 人工收口：终止在途轮，固定当前公共台账作为终局输入，再生成 Verdict。

### 7.2 收口后续议：同室续议（2026-12-27）

来由：用户报「结论出来以后想在此基础上续议论下一个问题，结果无法继续」。真机（`pan_my54zodgalgh`，
09:08 收口）：用户在主对话说「各席论证后你在回答」，主席把它当第 3 轮点名，被宿主以「本场已结束，
不能再点名」拒绝，只好让用户去面板另开一场并手粘承接说明——而面板根本没有承接入口
（`parentId` 只剩一个类型声明）。

口径：**一个会场（主席根 + 四席的席位会话）可以连续开多场。** 场次收口即封档（不能再点名），
续议 = 在本会场开一场**承接场次**：

- 主席根与四席的席位会话都不变（各席此前的发言与取证仍在各自的会话里）；
- 新场次 `parentId` = 父场，父场写 `continuedBy` = 新场次（一场只续一次，链式续议顺着走）；
- 父场终局（摘要 ≤800 字、保留分歧、风险）与未闭合 / 保留异议进新场简报，另加一句「同室续议」
  说明；轮次从第 1 轮重新起算；议事设置不传就沿用父场；
- 之后照常由主席主持到收口，收口后主席在主对话里把结论答给用户。

入口两个：

1. **主对话（主路径）**：主席工具 `pantheon_session_continue`（技能 pantheon-chair §六 / §七）。
   用户在收口后的主对话里提出新问题并要各席论证 → 主席调它开续议场次 → 结束本次回复 →
   主持目标自动续跑。用户只是问结论、或要主席个人解答 → 直接回答，不开续议。
2. **`start`**：带主席根（`rootSessionId`）而根上那场已收口 → 自动同室续议（返回
   `continued: true`）；根上那场没结束 → 照旧拒绝「已经绑定议题」。

实现要点（`plugins/gaea-pantheon/lib/index.js`）：

- `continueSession(parent, payload)`：校验（父场已收口、有会场、没续议过、会场里没有别的场在
  进行）→ `store.create` → `dshRoom` 沿用父场的根与席位并记 `continuedFrom` →
  `carryParentContext`（与 `start` 共用）→ 父场写 `continuedBy` → 主席根索引改指新场次（在途的
  主席回合一并迁过去）→ `openMeeting`（与 `start` 共用：探针名册 → running → 点火；席位全部
  不可用时停在 briefing）。
- 一个根对应多场之后必须守的三条（回归里带负向对照：撤掉任何一条，续议进行中一收掉父场，
  续议场次就被误停）：
  1. `chairGoalOf`：根上现在的目标不是这一场的（场次记了 `chairGoalId`）就不认领——否则父场的
     收尾会把续议场次的目标完成掉；
  2. `stopChair`：根不属于这一场时，不掐根的回合、不摘根的索引（删父场档案不能伤续议场次）；
  3. `onChairGoalChanged`：先按目标 id 认场次、再按根索引——父场旧目标的迟到事件不会把续议
     场次转成 interrupted。
- `roomByRoot`：一个根的现行场次 = 没结束的优先，都结束了取最新。
- `resume`：已续议的父场不能回到它续跑；会场里有别的场在用时不能续跑。
- 面板：场次头部「查看续议场次」/「承接的上一场」两个跳转。

回归：`scripts/host-smoke/pantheon-chair.test.mjs` 的 M1–M13；
`scripts/panel-smoke/pantheon-v5.mjs` 的 `continued` 变体。

生效边界：宿主半边与新工具随宿主重载；主席人设里补的工具名要冷重启才进既有会话。

## 8. 真实 Session 的引擎预设

### 8.1 为什么需要 ACP 适配进 preset

DSH 0.3 的进程内 `spawn` 创建的是真实本地 Child Session，支持 `agentPreset`、后续
`sendMessage`、冷恢复、catalog 和官方 Conversation UI。外部 `subagent-acp` 后端则只
产生一次性的 external entry，没有本地 Child Session，不能满足“右侧打开真实子代理会话”。

所以外部引擎需要在某个本地 preset 内接管该 Session 的 step：输入仍从 DSH Session 进入，
适配器把消息发给引擎，把工具卡、assistant 消息、usage 和结束状态写回同一 Session；用户
后续从官方 composer 输入时仍走同一个 Session 与同一个外部 ACP session。

社区 `@goodjin2/dsh-acp-agent@0.3.2` 已是这条路线的成熟参考，提供 Codex、Grok、
ZCode 等 preset、ACP 进程管理、恢复与浏览器过程视图。限制是它声明
`dsh >=0.2.1-rc.2 <0.3`，并依赖 DSH 0.2 的会话/预设内部形状。Gaea 主宿主是
`0.3.0-rc.2`，因此：

- 不在主 profile 直接安装；
- 先在独立 DSH_HOME/profile/host 副本中跑兼容矩阵；
- 仅做 0.3 API 适配，不绕过版本闸，不静默产出“假会话”；
- 验收通过后再决定 pin 哪个社区版本/适配包，并保留 MIT 与上游来源。

### 8.2 目标预设

| 席位 | 目标 Session 形态 | 说明 |
|---|---|---|
| 众神殿原生新会话 / 独立主席根 | 原生本地 DSH Session，`agentPreset: pantheon` | 名称「众神模式」。从原生新会话开始绑定 `rootSessionId`；它是树根与用户主对话，不兼任任何参会席位。**模型=Gaea 自己的 DeepSeek（模型中心板块绑定 `pantheon` → 原生 `deepseek-account`，`check-patch-yaml` 守卫）**。挂主席专属 9 件 `pantheon_*` 工具与 `pantheon-chair` 技能，是本场唯一的编排者：用工具亲自点名、落轮间小结、按停机判据收口，不代写任何子席陈词 |
| Gaea | 独立原生 Child Session，`agentPreset: pantheon-gaea` | Gaea 参会子席：只完成自己的 opening/discussion 陈词与取证，无主席职责、无主席工具面/技能；即使 `config.chairman=gaea` 也不接收、不代写轮间小结/终局 |
| Codex | 本地 DSH Child Session + `pantheon-codex` | 以 Codex ACP 入口作为 preset 引擎；Windows sandbox 例外见 §8.3 |
| Grok | 本地 DSH Child Session + `pantheon-grok` | 以官方 Grok Build CLI 作为 preset 引擎，经 ACP 方言接入 |
| ZCode | 本地 DSH Child Session + `pantheon-zcode` | 必须继续选桌面授权的 `account:bigmodel-individual-coding-plan\GLM-5.3-Flash`；会话模式 `yolo`（2026-12-18 用户令「zcode 取消 plan 模式」——plan 下写类/命令类工具一律被自家门禁拒，取证常以失败收尾），保留原生工具与会话续接 |

引擎能力以适配器实际返回的工具、模型和会话为准。没有通过验证的 preset 不进入可立题名册，
不再以隐藏的 API 直连冒充目标引擎。

### 8.3 当前落地与“工具归谁”（2026-12-18）

独立主席根与四个席位都已在主软件 `3094` 的真实 DSH Session / 官方 `subagentchat` 右栏中
跑过一轮或以上；四席均实际调用了各自工具：

| 席位 | DSH Session | 工具执行方 | 已核验动作 |
|---|---|---|---|
| 独立主席根 / 主对话 | 根原生 DSH Session，`pantheon`（旧场保留其原 root preset） | DSH 原生工具 + 主席专属 9 件 `pantheon_*` 工具面 + `pantheon-chair` 技能 | 初始化主对话；**主席主驱编排的正路径：被宿主唤醒后用 `pantheon_chair_dispatch` 逐席点名（同步收声）、`pantheon_chair_summary` 落轮间小结、按停机信号 `pantheon_chair_verdict` 收口**；宿主只守轮次上限/预算/共识门并在主席失联时接管。绝不把主席任务交给子席 |
| Gaea 席 | 根下的真实 Child Session，`pantheon-gaea`（DSH 原生工具；旧场 `mode:root` 记录自动迁移） | DSH 自己的 `pwsh`/文件/搜索/网页等原生工具；不挂主席工具面/技能 | 只参与 opening / discussion 陈词；即使 `config.chairman=gaea` 也不接收 moderation / verdict，不代写主席小结或终局 |
| Codex | `pantheon-codex` ACP preset | Codex 自己的 app-server / shell / 文件工具 | 真工具执行 `Write-Output PANTHEON_CODEX_TOOL_OK` 并返回输出 |
| Grok | `pantheon-grok` ACP preset | Grok Build CLI 自己的 terminal/fs 工具 | 真实读取工作区 `go.mod` 并返回 `github.com/gaea/gaea` |
| ZCode | `pantheon-zcode` ACP preset | ZCode 0.18.4 app-server 自己的 Bash/文件等原生工具 | `BigModel Individual Coding Plan\GLM-5.3-Flash`，真实读取 `go.mod` 并返回 module 路径（当时为 `plan` 模式；2026-12-18 晚按用户令改 `yolo`） |

这回答了迁移的关键验收问题：Codex/Grok/ZCode 不是借 DSH 的 `standard` 工具壳回答，也不是
Pantheon runner 的旧 CLI 通道；外部引擎原生工具执行，工具事件回写该 DSH Child Session。
Gaea 相反，它就是 DSH 原生参会子席（`pantheon-gaea`），使用 DSH 工具正是其“自己的工具”；
主席根与 Gaea 子席彻底分离。`config.chairman=gaea` 只是主席配置的兼容标记/身份标签，实际轮间
小结与终局由独立根主对话完成，Gaea 子席不接收、也不得代写。

当前实现入口：

- 社区适配 fork 在 `plugins/@goodjin2/dsh-acp-agent`，保 MIT、记录上游 tarball SHA 与
  `UPSTREAM.md`；补了 DSH 0.3 engine 范围、`allowDelegatedChild` 显式开关、真实 Child
  Session 接管与 protected system head 兼容。
- `gaea-pantheon` bundle patch 挂 `pantheon`（独立主席根：`face:tool` 的 9 件 `pantheon_*`
  工具 + `skill-filesystem`/`tool-skill` 暴露 `pantheon-chair`）、`pantheon-gaea`（Gaea
  参会子席，无主席工具面/技能）与三条异引擎 preset（Codex / Grok / ZCode）；社区包根级旧
  浏览器 UI、配额与示例 preset 全部按 id 停用。
- Codex 用 `@agentclientprotocol/codex-acp@2.16.1`，Grok 用本机官方 `grok.exe`；ZCode
  用 `zcode-acp-server` + 新增 `zcode-acp` 方言，独立于社区包里的 GLM API `acp-zcode`。

**Codex 临时安全例外**：本机 DSH 子进程无法接入 Windows Codex sandbox provisioning
service，`workspace-write` 会拒绝启动工具。当前 `pantheon-codex` preset 暂用
`agent-full-access` + `approval_policy=never` 才能让 Codex 自有工具实际执行。该例外只为
打通引擎能力，**不是终态安全策略**；在接入可信沙箱/审批路径前，不应让 Codex 席处理不可信
工作区。Grok 为 `plan`；ZCode 2026-12-18 起按用户令改 `yolo`（plan 下它的写类/命令类工具一律被
自家门禁拒，取证常以失败收尾），席位纪律改由任务书与禁用工具表约束。

### 8.4 权限与安全

- 工具权限使用 DSH 自身审批/策略链；没有交互审批承接时 fail-closed；
- ZCode 会话模式为 `yolo`（2026-12-18 用户令「zcode 取消 plan 模式」）；`Agent` / `Workflow`
  等自动化工具仍在禁用表，席位纪律由任务书约束；
- 外部引擎工作目录绑定该 Session 的 workspace/cwd，不把所有议题混到进程 cwd；
- 子席权限在创建时固定，不允许通过对话把自己提权；
- Codex 当前 full-access 例外见 §8.3，禁止把它误写成“已满足 workspace-only 安全要求”；
- `Agent` / 自动委派类工具不进入会议 preset，防止绕过 Host 拓扑私生子代理；
- 凭据不进入 Session、Journal 或浏览器。

### 8.5 ACP 席的模型表与鉴权（2026-12-18 晚，Grok 席连续缺席排障）

vendored `dsh-acp-agent` 有两条硬机制，预设行必须与引擎实况对得上：

- **接管时写模型选择**（`follow.ts decidePresetFollow`）：子会话被预设接管时，把预设声明表
  的**第一个模型**写成该会话的模型选择；回合开始再拿它与引擎 `session/new` 的报告对账
  （`selection.ts selectionModelsOf`：报告覆盖声明表）——不在报告里的选择直接拒
  「模型选择器里选中的 … 不由 … 预设提供」，每一轮都拒。
- **子进程继承宿主 env**：适配器直接拉外部引擎（Grok 是 `grok agent serve`），预设行没法
  逐次给 env。

Grok 席的根因是鉴权没送达：`~/.grok/auth.json` 是 external 模式（由无头通道的
`GROK_AUTH_PROVIDER_COMMAND` 写入），裸起的 grok 自报 Not signed in——既无权刷新
`~/.grok/models_cache.json` 的目录缓存（`session/new` 一直吐旧目录，当时只有 4.6 / 4.5，
预设声明的 grok-4.7 被拒），开口也是 401「no auth context」。修法是送鉴权而不是降模型：

- `seats.js armGrokAcpAuth`：进席前（`ensureSeatSessionUnlocked`）把订阅 OAuth 的外接鉴权
  助手挂进宿主进程 env，与无头通道 `runner.js grokCommand` 同一份判定（`grokAuthState`）
  与同一条命令串（`grokAuthHelperCommand`）。
- 命令串在 Windows 走 PowerShell `-EncodedCommand`：CLI 经 cmd 执行，引号会被原样转义、
  路径带空格也没救；整段脚本以 base64 传递就没有这些问题（可读版
  `lib/pantheon/grok-auth-helper.mjs`，非 Windows 平台由 node 跑它）。
- 预设 `preset-pantheon-grok` 的模型表 = 已鉴权 CLI 的目录：grok-4.7（默认）/
  grok-4.7-build-fast / grok-4.6 / grok-4.5，窗口 256000。
- `scripts/check-acp-seat-models.mjs`（已进 `verify-all`）两头都守：用席位在产线上的同一份
  env 问引擎目录并与声明表对账；验助手命令串经 shell 跑得通、令牌被 cli-chat-proxy 认。
  只发 `session/new`，不花令牌。

## 9. UI 结构：原生工作空间栏 + 原生 Conversation + 原生右栏

### 9.1 最终信息架构（2026-12-18 收敛）

众神殿不再自建左侧议题栏或自绘聊天，UI 直接使用运行软件（DSH）的结构：

- **导航**：`gaea-sidebar` fork 把「众神殿」注册为原生工作空间板块
  （`mode:"workspace"`、`preset:"pantheon"`）。工作空间、会话行、归属与新建会话全部由
  DSH 原生工作空间栏显示；旧 `V5IssueRail` 已不渲染。Host 在创建根时带
  `workspaceId`，旧场通过 `workspace.attachSession(rootSessionId)` 幂等补挂。
- **新会话**：在众神殿板块点原生「新建会话」调用
  `uiWorkspace.startSession(workspaceId, { agentPreset: 'pantheon' })`，得到真实空白
  `pantheon` Session，模式控件显示「众神模式」，模型默认 `GLM-5.3-Flash`。它是**独立主席
  根 / 主对话**，不兼任 Gaea 或任何席位；Gaea 参会时由 `pantheon-gaea` 真子席出席。
- **席位设置**：`conversation.composer.dock` 注册 `PantheonComposerDock`；空白会话 hero
  形态由 `conversation.hero.options` 的 `PantheonHeroSeatPortal` 将同一个 dock portal 到
  官方 `[data-composer-dock]`。它读取 native composer draft 作为议题，只提供参会席位开关、
  轮次、议事路径与「开始议事」；主席固定显示「独立主席 · 主对话」，不提供子席兼任主席的
  下拉。
- **开始**：调用 Host `start` 并传当前 `rootSessionId`；Host 校验一 Session 只绑定一场，
  把现有原生 Session 直接登记为根，不再另建根，并补一条真实初始化轮次（“会场已就绪”）
  让独立主对话在原生 Conversation 中可见。Gaea/Codex/Grok/ZCode 全部作为根的真实 Child
  Session 派生；成功后保持原生「对话」页签选中，不自动跳众神殿视图；输入区 draft 清空，
  原会话开始真实执行。
- **众神殿视图**：仍注册在 `conversation.view`，但绑定当前根 Session（`room` 按
  `rootSessionId` 反查）。主区 V5 画布保留执行拓扑、轮次轨道、人工控制、收口溯源与
  逐轮论证阅读；空场/旧未绑定场从 `main` 启动台或原生工作空间行进入。

### 9.2 原生拓扑与子代理会话打开规则

#### 父对话派子席 → 自动原生拓扑

`PantheonTabGate` 为当前会话监听 Host `room.dshRoom.seats`。当外部子席数量首次从 0 变为
N（含 start 返回后首轮轮询已见子席的竞态），且该根是当前 on-screen Session，就调用
better-sidebar 的公开服务：

```ts
ctx.get('betterSidebar')?.openTab(
  { type: 'subagent', title: '任务管理' },
  { sessionId: rootSessionId },
)
```

- 不传 `reveal:false`，因此无论右栏原本收起还是停在别的页面，都会直接展开/聚焦原生
  「任务管理」页；其默认 `tasksViewMode: 'graph'` 渲染工作流拓扑（主代理 + 子代理节点）。
- 每个根只自动打开一次；用户关闭后不反复弹回；用户已手动打开某个席位完整会话后，
  watcher 不再抢回拓扑；用户在 better-sidebar 设置里禁用任务管理页签时尊重该选择。
- 若 better-sidebar 服务暂不可用，才在 `sidebarRight.mounted === rootSessionId` 时退到
  `openResource('sidebar://subagent', { kind: 'subagent', revealIfOpened: true })`。

#### 拓扑节点 → 真实子代理会话

- better-sidebar 拓扑节点点击打开其原生「节点详情」；点「查看转录」走官方
  `dsh-resource://subagentchat/session/<childId>?parent=<root>&mode=continuable`
  （`kind: 'subagentchat'`），在右栏创建/聚焦真实 `subagentchat` 页签（原任务管理页签保留）。
- V5 拓扑点任意席位时仍先调用 Host `prepareSeat` 取得真实 Child Session，再切到根会话并
  调用同一个 `sidebarRight.openResource(..., { preferNewPane: true })`；不在前端伪造对话。
- `subagentchat` 是官方 `dsh-client-ui-subagent` 契约，外部引擎模型选择、工具卡、过程、
  输入框与停止按钮都来自该真实 Session；不复制第二套聊天/转录数据。

### 9.3 顶部会话视图与逐轮论证阅读

根会话顶部视图由 `conversation.view` 槽位按 order 排列：

1. `对话`
2. `轨迹`
3. `上下文`
4. `编队`（`dsh-context`，order 30）
5. `众神殿`（`pantheon-v5-room`，**order 31**，固定紧邻编队右侧）

窄宽度下后三项折叠进「更多会话视图」菜单时仍保持 上下文 → 编队 → 众神殿 的顺序。
众神殿页签由 `PantheonV5Panel` 按当前根加载，进入议题画布；`gp5-arguments` 阅读区按
`shownRound` 列出该轮全部正式贡献：

- 逐席 Markdown 全文：开场陈词、讨论陈词、主席小结、终局汇总；
- 席位徽标、贡献 ID、时间与协议 chips（共识 / 置信度 / 剩余分歧）；
- 轮次轨道切换时联动历史切片；实时轮无正式记录时显示如实空态；
- 工具过程、私有直聊与完整真实对话仍在各席原生 Session / 官方右栏，不复制进论证阅读区。

### 9.4 保留与删除

保留：V5 的执行拓扑、轮次轨道、人工控制、收口溯源、逐轮论证阅读与旧场兼容启动台。

删除/停用：`V5IssueRail` 自建议题栏、自建建题拦截入口、`SeatConversationPane` 自绘完整
对话、从 trace/contribution 拼聊天的时间线、第二套 composer/游标/停止按钮，以及以
Pantheon 记录冒充真实会话的文案与测试。旧 V4 样式/`V5Composer` 等未挂载源码留待死代码
清理批次，不在运行路径。

### 9.5 私有直聊的可见语义

右栏官方 composer 发往 Child Session 的消息是用户与该席位的私有对话，不自动公开给其他
席位。UI 必须明确标识它是“私下追问本席”。需要公开时，用户从议题/控制区的公开发言入口
发送，Host 将其写入 Public Journal 并在下一轮或显式唤醒时投递。

## 10. 生命周期与恢复

### 10.1 Host 重启

- Pantheon 从 `session.json` 恢复业务状态，不恢复旧 runner 子进程；
- 需要继续编排时，用户点「继续运行」（`resume`）：Host 先通过 DSH 恢复主席根 Agent，
  再恢复主持目标（objective 带恢复事由）；只有根在线/可恢复时，席位子会话才能冷恢复；
- 在途轮次在重启后标为 interrupted，子 Session 仍可凭 DSH 日志和 catalog 查看；
- 用户从右栏直聊可先恢复该 Child Session，但 Host 下一轮调度前仍验证树根和状态；
- pending activation / inbox 以 DSH 持久化与 subagent 运行时实际能力为准，不能假设跨进程
  内存队列仍在。

### 10.2 归档、删除

- 删除议题默认只删 Pantheon 业务档案，不静默删 DSH Session；UI 要求用户分别确认
  “删议题记录”和“删会话”；
- 归档议题不停止仍运行的 Host 调度；先 cancel 并收敛，再归档；
- Verdict 的结果快照与引用哈希保留，即使原 Session 后续被删除，也不会悄悄变成空证据。

### 10.3 数据迁移

旧 `pantheon-sessions/session.json` 场次保留只读 Legacy 视图：

- 可选择“导入为新架构”，为每席新建真实 Session，并把已公开陈词作为历史种子；
- 不伪造旧轮次曾是真实 DSH 对话，不把旧 trace 伪造成 tool/result 事件；
- 未迁移场次仍能看旧结论与记录，但不再启动新式调度。

## 11. 可复用的插件便利

| 来源 | 复用内容 | 注意 |
|---|---|---|
| `@deepseek-ai/dsh-subagent` | 父子树、activation、消息、中断、catalog、冷恢复 | 父 Agent 必须是准确活实例；Host 持有根生命周期 |
| `@deepseek-ai/dsh-subagent-spawn-in-process` | 真实本地 Child Session 与 `agentPreset` | 默认 spawn，不继承主席私有历史 |
| `@deepseek-ai/dsh-client-ui-subagent` | 官方会话右栏、子会话 composer、目录/用量/状态 UI | 依赖 on-screen Session；全局面板下不可用 |
| `@deepseek-ai/dsh-client-ui-sidebar-right` | 每 Session 多 tab、分栏、全屏与资源打开 | 只操作当前 mounted Session |
| `dsh-better-sidebar` | 原生右侧「任务管理」工作流图、节点详情、展开/聚焦 `openTab` | 默认 `tasksViewMode:'graph'`；众神殿首次 0→N 子席时显式前台展开 |
| DSH 原生工作空间栏（`gaea-sidebar` fork） | 工作空间归属、原生会话树、板块 = preset 新建 | 自建议题栏退场；`众神模式` 走 `agentPreset:'pantheon'` |
| `@deepseek-ai/dsh-agent-preset-registry` | 不同引擎/工具/人设的隔离组合 | preset 是 Host 代码组合，不是安全沙箱 |
| `@goodjin2/dsh-acp-agent` | ACP 引擎接入、preset、进程/会话恢复、过程 UI | 0.2→0.3 兼容闸未过前不得进主 profile |
| 本机 `zcode-acp-server` / ZCode app-server | ZCode 原生会话、工具、模型与授权 | 作为 ZCode preset 的引擎层保留 |
| `gaea-memory` | 显式长期记忆 | 不自动灌入共享上下文 |

## 12. 验收不变量

实现完成后，下列命题必须同时为真：

1. 每个在册席位都有可在 DSH Session 查询中找到的 `sessionId`，header/catalog 的 parent
   指向本场主席根。
2. 在官方右栏点击任意席位，看到的是该 `sessionId` 的真实 Conversation，而不是 Pantheon
   数据重排；工具卡、assistant 消息、用量、状态来自 Session 投影。
3. 官方右栏里向可继续席位发送消息，会进入同一 DSH Session 和同一外部引擎会话；Host
   不截获、不双写。
4. Host 的每轮调度都能在对应 Child Session 中定位实际入站消息；Context Receipt 的
   `toPublicSeq`、哈希与日志一致。
5. 盲评轮所有席位收到的动态公共窗口完全相同；任一早完成结果不会进入同轮其他席输入。
6. 私有直聊不自动出现在 Public Journal、其他席位或主席上下文；公开发言必有
   `publicSeq`。
7. 重启后仍能打开全部历史会话；需要续议时能先恢复主席根，再恢复或继续任意可继续席位。
8. 中断、失败、NEEDS INPUT、人工收口都落到真实 Session 终态与 Pantheon 轮次状态，
   不会留下“UI 已完成但 Session 仍跑”或相反的幽灵状态。
9. ZCode 首轮与续轮仍使用桌面授权的
   `account:bigmodel-individual-coding-plan\GLM-5.3-Flash`，工具结果进入 Child Session。
10. 主前端不再存在自绘 `SeatConversationPane`、第二套聊天 composer 或转录数据副本。
11. 众神殿的新会话来自原生「新建会话」，预设是 `pantheon`（众神模式），输入框下方只出现
    一套席位设置；点开始后仍停在原生「对话」页签，Host 绑定的就是当前 `rootSessionId`。
12. 根对话首次派生外部子席时，右栏自动展开 better-sidebar 原生「任务管理」工作流图；
    点击节点「查看转录」打开的是官方 `subagentchat` 真实 Child Session，且每个根只自动
    展开一次、手动选择会话不被覆盖。
13. 顶部五视图顺序为 对话 / 轨迹 / 上下文 / 编队 / 众神殿；众神殿紧邻编队右侧，能按轮
    读到每个 Agent 的正式 Markdown 陈词、贡献 ID、席位与主席小结。
14. 根 Session 是独立主席/主对话，不映射到任何席位；Gaea 无论 `config.chairman` 是否为
    `gaea`，都只是 `pantheon-gaea` 参会子席。轮间小结与终局 Verdict 的 Receipt
    `sessionId` 必须等于根 `rootSessionId`，Gaea 子席 Receipt 只出现 opening/discussion；
    旧 `mode:root` 档案下一次使用时自动迁移。
15. 独立主席根挂载 9 件 `pantheon_*` 专属工具与 `pantheon-chair` 技能；`pantheon_chair_dispatch`
    / `pantheon_chair_brief` 不接受 moderation/verdict；Gaea 参会子席预设不得挂载主席工具面
    或主席技能，提示词明确其非主席角色。

## 13. 非目标

- 不让主席脱离宿主的落档与安全网：主席负责判断、点名、小结与何时收口（会议没有轮次上限），
  宿主负责圆桌栏杆、墙钟预算、共识门豁免、停车 / 失败 / 收口与目标生命周期的同步；宿主
  不冒充用户向主席发消息，也不自写续跑循环——续跑用上游 `dsh-goal` + `goal-round-driver`
  （2026-12-18 用户纠正后的口径；此前的「宿主投唤醒任务书」是造轮子，已删）；
- 不把其它板块插件直接塞进众神殿会场（需要时按 preset/能力显式授权）；
- 不接入原生 Team 任务板（2026-12-27 评估，原因见 §6.3）；
- 不复制所有用户普通会话进众神殿；
- 不把“共享上下文”实现为所有 Session 共用一个日志或自动共享私人消息；
- 不要求所有外部引擎拥有同一套工具；能力差异要如实展示；
- 不在本轮迁移中修改 DSH 上游或重写官方右栏。

