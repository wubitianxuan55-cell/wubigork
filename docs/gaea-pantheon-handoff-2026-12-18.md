# 众神殿交接单（2026-12-18 深夜第九批，下个会话先读）

## 0. 硬规则（用户当天多次纠正，先读这一节）

- **主席用的是 Gaea 自己的 DeepSeek**：原生 `deepseek-account` 档，由模型中心「板块绑定」的 `pantheon` 条目钉住（现为 `deepseek-account / deepseek-flash / high`）。**`acp:pantheon-codex / deepseek-flash` 是 V4 时代「DeepSeek 经 Codex 引擎」的旧路由，不是主席默认**——不得当现状提、不得写成主席的常态或「所选模型」。`scripts/check-patch-yaml.mjs` 守三处。
- **宿主不冒充用户向主席发消息**（「为什么还是由编排向主席发信息？？？」）：主席持上游 Goal（`@deepseek-ai/dsh-goal` + `goal-round-driver`）自主续跑，主对话里的 user 消息只有 `source.kind=goal` 的目标回合与 DSH 原生上下文注入。旧「唤醒任务书」（`assembleChairWakePrompt` / `primeDshRoot` / `driveChairman`）已删。
- **不造轮子**（「你不会是在自己造轮子吧」）：续跑循环、回合节拍、失联/停止/恢复的目标生命周期全是上游 Goal 机制；宿主自写的只剩会议领域逻辑（圆桌栏杆、落档、台账、停车同步）。
- **会议没有轮次上限，何时收口由主席判断**：会议流程、圆桌发言规则与各种变局的处理办法写在技能 `pantheon-chair`，人设与工具描述同文。宿主在工具边界立栏杆：全员圆桌（不许闲置在席席位）、一圈点完才小结、小结后才进下一轮、先小结再收口。
- **Grok 席跑 grok-4.7**（Build 订阅目录默认档）。别照着**未鉴权**引擎吐的旧目录去降模型——「本机 Grok CLI 实际只提供 grok-4.6 / grok-4.5？？」是用户对我误修的纠正，见 §2 第 6 条。
- **ZCode 席是 yolo**：用户令「zcode 取消 plan 模式」。

## 1. 当前最终口径

主席与子席不直接对话，全部经宿主中转，底层是 DSH 上游 `dsh-subagent` 的父子会话：

- **主席根 / 主对话**：根 Session 用 `agentPreset: 'pantheon'`（众神模式），是整棵 Agent 树与用户主对话，不兼任任何参会席位。挂 9 件 `pantheon_*` 工具 + `pantheon-chair` 技能，**身上挂一个主持目标**。
- **参会子席**：Gaea / Codex / Grok / ZCode 全是根的真实 Child Session。Gaea = `pantheon-gaea`（原生预设）；Codex / Grok / ZCode = `@goodjin2/dsh-acp-agent@0.3.2-gaea.1` 的 ACP 接管。
- **一次会议的链路**：`start` / `resume` → 宿主建主席根、钉模型、`ctx.goals.create / edit / resume`（objective = 场次定位 + 会议流程 + 事由）→ 上游投入第一条 `<goal_round>` → 主席加载技能、`pantheon_session_get` 读态、`pantheon_chair_dispatch` 逐席点名 → 宿主取/建该席 Child Session、组装任务书、经 `subagents.sendMessage` 投给子席 → 子席用自己的模型与工具跑回合 → 宿主落档并把陈词正文 + 协议信号作为工具返回值交还主席 → 一圈走完主席 `pantheon_chair_summary` 落小结 → 主席自行判断继续或 `pantheon_chair_verdict` 收口 → 宿主 `goals.complete`。主席回合结束而目标仍 active+armed 时，上游自动投入下一条目标回合。

### 主席引擎（`plugins/gaea-pantheon/lib/index.js`）

| 件 | 作用 |
|---|---|
| `armChairGoal` | 建立或恢复主持目标（非 running 直接返回；无宿主工具 / 无 Goal 服务 → 降级点名单） |
| `syncChairGoal` | completed → complete；failed → block；停车 → pause。变更包在 `agents.withInitiator` 里做（否则上游把运行中的主席回合当宿主取消） |
| `watchChairRoots` | 直播缓冲 + 15s 看门狗：目标回合内 8 分钟无在途工具调用 → 取消该回合 |
| `chairTurnSettled` | 回合结算：无进展计数；连续 3 个目标回合无进展 → `chairTakeover`（只代执行本轮点名，下一轮交还）；3 次接管 → 降级宿主自驱 |
| `extendChairGoal` | 上游 `round-limit` 而会议仍 running → 抬 cap 并 resume（默认 200，最多扩 10 次） |
| `chairDispatch` / `chairSummary` / `completeVerdict` | 圆桌栏杆与落档；`dispatchConcurrencySafe` 让互盲 / 独立开场轮并行点名 |

- 三条驱动线：`chairman`（正路径）/ `plan` 点名单（主席根停在 `acp:*` 外部代理或无 Goal 服务时的兜底，这条线宿主仍向主席投任务）/ `host` 宿主自驱（`GAEA_PANTHEON_DSH_LOOP=0` 旧 CLI 回退线与降级线）。env `GAEA_PANTHEON_CHAIR=chairman|plan|host` 可强制；运行中落档 `session.orchestration.driver`。
- 没有轮次上限：`config.rounds=0`（旧场次的非 0 值只作兜底线安全轮数）。`untilConsensus` 场未达全员一致时主席不能收口，只能继续讨论或停车请用户裁决；出口 = 用户豁免（面板「带缺口收口」/ `waive` RPC / `complete` 带 `waive:true`），豁免后收口标记 Partial。
- 用户在主对话按停止或 `/goal pause` → 目标暂停、会议转 `interrupted`；`resume` 恢复目标并把事由写进 objective。

### 模型钉死与席位鉴权

- **主席根**：`pinChairModel` 按板块绑定钉模型（含推理档位）；用户已经在用的根不强切。
- **Gaea 子席**：建席 `agentOptions` 钉到预设的板块绑定。
- **Grok 子席**：vendored 适配器直接拉 `grok agent serve`、继承宿主 env。`seats.js armGrokAcpAuth` 在进席前把订阅 OAuth 的外接鉴权助手挂进宿主进程 env（PowerShell `-EncodedCommand`，与无头通道同一条命令串 `grokAuthHelperCommand`）。预设模型表 = 已鉴权 CLI 的目录：grok-4.7（默认）/ grok-4.7-build-fast / grok-4.6 / grok-4.5，窗口 256000。

## 2. 当次钉死的真机根因（对照实验闭环，勿再犯）

1. **Gaea 首轮失败**：子席继承父会话当前模型，主席根当时停在 `acp:*` 上 → 原生预设子席被 ACP 接管，却收不到 human 消息。修法：建席钉模型 + 全局默认模型改回原生 DeepSeek。
2. **主席第二轮失败**：冷恢复的子席向父根投结算通知并唤醒它 → 主席回合被凭空打断。修法：主席根 `agent/pre-step` 滤网摘掉结算通知。
3. **ZCode 第二轮 unavailable**：失败工具调用后的幽灵卡 → 会话日志 v4 关系校验不过、整份不可加载。修法：vendored `runner` / `content-writer` 补丁（`UPSTREAM.md` 第 5 条）+ 同轮自动以全新子席重试。
4. **循环空转 / 派工全丢**：永久失败被无限重试；信封 `agentId` 大小写敏感。修法：本轮缺席 + 无进展守卫；`normalizeSeatRef` 别名归一。
5. **宿主冒充用户催主席**：旧设计由宿主向主席投「唤醒任务书」。用户两次纠正后整条线换成上游 Goal；教训见全局记忆「社区现成件优先」补记四。
6. **Grok 席连续缺席**（2026-12-18 深夜）：症状是「模型选择器里选中的 acp:pantheon-grok / grok-4.7 不由 pantheon-grok 预设提供（该预设提供的模型：grok-4.6、grok-4.5）」。**根因 = 鉴权没送达 ACP 席**：`~/.grok/auth.json` 是 external 模式，裸起的 grok 自报 Not signed in——① 无权刷新 `~/.grok/models_cache.json`，`session/new` 一直吐旧目录（只有 4.6 / 4.5），预设声明的 grok-4.7 被 vendored 接管对账拒掉（`follow.ts` 把声明表第一个模型写成会话的模型选择，`selection.ts` 拿引擎报告对账）；② 模型对上了也开口即 401「no auth context」。**我中途的误修**：照着未鉴权引擎的旧报告把预设降到 grok-4.6 / 500k——用户质疑后补做判别实验（`grok update --check` = 最新；`-m grok-4.7` 强制真跑通，用量记 `grok-4.7-build`；那次已鉴权运行把目录缓存刷新后 `session/new` 报四个模型、默认 4.7）才定位到真因。修法 = `armGrokAcpAuth` 送鉴权，预设恢复 grok-4.7 / 256000。结构性守卫 = `scripts/check-acp-seat-models.mjs`（进 `verify-all`）：用席位在产线上的同一份 env 问引擎目录并与声明表对账，验助手命令串经 shell 跑得通、令牌被 cli-chat-proxy 认；只发 `session/new`，不花令牌。
7. **收口时的噪声警告**：「第 N 轮主席终局信号无法识别，按『继续』处理」——主席照小结格式示例写 `{"decision":"completed","alignment":"on-track","driftNote":""}`，解析器却要求终局带 `detail`。修法：`parseChairDecision` 对 `completed` 不要求 detail（needs-input / blocked 仍必须带）。

**踩过的坑**（下次直接用）：vendored 适配器的 Grok 子进程继承宿主 env，预设行没法逐次给 env；Grok CLI 把 `GROK_AUTH_PROVIDER_COMMAND` 交给 cmd 执行，**命令串带引号必挂**（`\"` 被原样转义 →「不是内部或外部命令」）、路径带空格也没救，所以走 PowerShell `-EncodedCommand`；一条最小提示的固定开销约 1.4 万输入 token（约 $0.03），探针别拿真提示，`session/new` 不花令牌；`restart-3094.ps1` 的输出带子进程命令行（含 `--runtime-key`），回显前必须脱敏。

## 3. 关键文件

- `plugins/gaea-pantheon/lib/index.js`：主席引擎（`armChairGoal` / `syncChairGoal` / `watchChairRoots` / `chairTurnSettled` / `chairTakeover` / `extendChairGoal`）、`chairDispatch` / `chairSummary`、`runSeat` / `runDshSeat`、9 件工具面、RPC（含 `waive`）。
- `plugins/gaea-pantheon/lib/pantheon/seats.js`：`grokAuthState`、`grokAuthHelperCommand`、`armGrokAcpAuth`、探针。
- `plugins/gaea-pantheon/lib/pantheon/runner.js`：无头通道命令（`grokCommand` 与 ACP 席共用同一份外接鉴权命令串）。
- `plugins/gaea-pantheon/lib/pantheon/grok-auth-helper.mjs`：外接鉴权助手的可读版（非 Windows 由 node 跑它）。
- `plugins/gaea-pantheon/lib/pantheon/brief.js`：`MODERATION_FORMAT`、`CHAIR_PLAN_FORMAT`、席位 / 终局提示词。
- `plugins/gaea-pantheon/lib/pantheon/protocol.js`：`parseChairDecision`（completed 不要求 detail）、`consensusShortfallWarning`、`normalizeSeatRef`。
- `plugins/gaea-pantheon/cordis.patch.yml`：`pantheon` 主席人设（唯一主持与编排者、自主主持到收口、没有轮次上限）、四席预设（grok 模型表与鉴权注释）。
- `plugins/gaea-pantheon/skills/pantheon-chair/SKILL.md`：驱动方式、标准会议流程与圆桌规则、工具表、小结与信封、何时收口、变局处理表、纪律、快速决策表。
- `plugins/gaea-pantheon/client/index.tsx`：V5 面板（立题卷去轮次输入、静态「独立主席 · 主对话」、不限轮次徽章、共识门豁免钮）。经典 V4 面板（`PantheonPanel` / `SessionView` / `Composer`）是未挂载的死代码，待清理批。
- `scripts/check-acp-seat-models.mjs`：席位模型表 + 鉴权对账（`verify-all` 的 `acp-seat-models` 步）。
- `scripts/host-smoke/pantheon.test.mjs`（182）与 `pantheon-chair.test.mjs`（46）：后者是主席 Goal 引擎的专门回归（假 goals 服务 + 假 goal-round-driver，场景 A–L）。
- `scripts/panel-smoke/pantheon.mjs`（夹具）+ `pantheon-v5.mjs` + `pantheon-topology.mjs`。
- `docs/gaea-pantheon-dsh-native-architecture-2026-12-18.md`：权威架构（§7 主席自主主持与宿主栏杆、§8.5 ACP 席的模型表与鉴权、§13 非目标已按本批改写）。
- `plugins/@goodjin2/dsh-acp-agent/`：vendored ACP 适配件，`UPSTREAM.md` 列 5 条本地补丁。

## 4. 本批改动的用户配置（均在 home 层）

- `home/cordis.patch.yml`：`pantheon` 板块绑定由 `zai-coding-cn / glm-5.3-flash` 改为 `deepseek-account / deepseek-flash / high`。
- `home/profiles/web/cordis.patch.yml`：全局默认模型 `agent-default-model` 由 `acp:pantheon-codex / deepseek-flash` 改为 `deepseek-account / deepseek-flash`。
- **不是我改的**（2026-12-18 22:05–22:19 由插件页 / 设置页写入，非我所动）：同文件尾部 `- id: dsh-ops / disabled: false` 与 `subagent-model-selection-settings`（allowedModels 含 `acp:pantheon-grok / grok-4.7`）。前者让 `check-patch-yaml` 报「dsh-ops should be exactly one disabled (suspended) entry」——文件内注记写明 dsh-ops 0.5.7 未适配宿主 0.3.0；当晚 22:45 之后的真机上新建会话未见失败，是否保留由用户定。

## 5. 最近验证结果

- `node scripts/host-smoke/all.mjs`：**12 份全绿**，pantheon 182 passed、pantheon-chair 46 passed。
- `node scripts/panel-smoke/all.mjs`：**17/17 场景**（pantheon-v5 24 + 11、topology 3）。
- `node scripts/check-acp-seat-models.mjs`：OK——订阅 OAuth 在位、助手命令串经 cmd 跑通、令牌经 cli-chat-proxy 身份核验通过；引擎报告 `current=grok-4.7 available=grok-4.7, grok-4.7-build-fast, grok-4.6, grok-4.5 context=256000`，与预设声明一致。
- `node scripts/check-patch-yaml.mjs`：仅因上面那条外来的 `dsh-ops / disabled: false` 失败，其余守卫（含主席模型硬规则）通过。
- **3094 真机第一场 `pan_mxt34o7cmpgf`**（22:30:03 从真实 UI 开场：众神殿 → 新建议题 → 输入框写议题 → 开始议事；`rounds=0`、四席、独立开场）：主席根 `session-e57bb454…` 的会话日志里只有 2 个主席回合，user 消息来源 = `goal`（`<goal_round> Objective: "主持众神殿场次…"`）+ DSH 原生 `agent-instructions / runtime-context / skill-catalog / time-context / ptc-mode` 注入，**没有任何宿主投递的消息**。回合 1：`skill pantheon-chair` → `pantheon_session_get` → 四席并行 `pantheon_chair_dispatch` → `pantheon_chair_summary`（第 1 轮）→ 第 2 轮四席点名；22:32 被他人重启宿主打断（`interrupted`）。22:45:49 `resume` → 目标 `edit` + `resume` → 回合 2：补点 Grok / ZCode → 第 2 轮小结 → `pantheon_chair_verdict` → `goal/change complete` → 22:47:06 `completed`。该场 Grok 两轮缺席（当时鉴权尚未送达）。
- **3094 真机第二场 `pan_mxt4d1zcdxtl`**（23:04:37，同一条 UI 路径，重启加载修复后）：第 1 轮 gaea / codex / zcode / grok + 主席小结；第 2 轮 codex / gaea / grok / zcode + 主席小结；**23:09:16 `completed`，`absent={}`、无席位失败**。Grok 子会话 `3d6a6db2…` 日志：`model/selection {"provider":"acp:pantheon-grok","model":"grok-4.7"}`，两回合 `grok 回合完成`；运行中观测到宿主子进程 `grok.exe agent serve` 与 PowerShell 助手进程，`~/.grok/auth.json` 于 23:05:02 被续期。终局摘要自述「四席均能开口，Grok 席鉴权与模型正常……Grok 以 grok-4.7 两次收声」，覆盖 8 条成功标准，主席按议题要求两轮收口。

## 6. 下个会话待办 / 建议顺序

1. 先读本交接单 §0，再读 `.gaea/progress.md` 顶部与 `.gaea/todos.md` 顶部。
2. 死代码清理：经典 V4 面板（`PantheonPanel` / `SessionView` / `Composer` / `WelcomeHall`，约 2700 行）未挂载；`SeatConversationPane`、`V5Composer` 同。
3. 四席多轮 / 人工停车 / 宿主重启的完整剧本再加 `untilConsensus` 豁免出口的真机场；`schemaVersion / rounds[]` 正式数据模型；DSH 轮级重试。
4. Codex 席仍是 `agent-full-access` 的临时安全例外（架构文档 §8.3），不是终态。
5. 重启：先核对 3094 监听进程命令行，再 `work\mem-eval\restart-3094.ps1`（输出含 `--runtime-key`，脱敏后再看）→ `scripts\start-v5-app.ps1 --no-open`。验证：`node scripts\verify-all.mjs --checks`（面板冒烟依赖 `GAEA_SMOKE_NODE_MODULES`，脚本自带回退）。
