# Gaea V5 工作空间文件存放规范（2026-12-23）

> 用户令：「各个模式应该建立一套文件存放规范，随工作空间建立同步完成，方便统一使用」；同日补令：「根据不同模式单独设计它们的文件树，因为有时一个工作空间会被不同模式共同使用」。本档是这套规范的事实源记录；落到每个工作空间的内容以该工作区 `AGENTS.md` 的「文件存放规范」节为准（gaea-workspace 插件播种并维护）。

## 一、机制（插件 `plugins/gaea-workspace`，宿主半边）

- **挂点**：`agent/created`（普通 `ctx.on`；接住新建 / 恢复 / 清空 / 压缩各路——agent-loop 工厂在交出 agent 之前 `ctx.serial` 逐个 await 监听器）+ `agent-preset/selected`（活体切预设：空白草稿被别的板块认领时 `presets.select` 作用在已存在的 agent 上，不走 `agent/created`，带着新预设重播一次）+ `systemPrompt.context` 回调（兜底，首条消息装配时 cwd 已定、同步播种，保证首回合就带规范）+ 插件加载时对在场会话补播。
  - **勘误（2026-12-26 审计）**：本档与 progress 12-23 节原先写「普通 `ctx.on('agent/created')` 收不到，因为 agent 是 cordis Service、按 agentLoop 隔离键过滤」——**是误诊**。上游 dsh-agent 的载体是 `scopeTarget(agent, agent)`，`agent`（ReactLoopAgent）是普通对象、不带 `Context.filter`；dsh-scope 的过滤只看监听器有没有别的 agent 的 scope 标签，**挂在 profile 根上的插件不带标签、普通 `ctx.on` 一律收得到**（上游 cua 件给每个新 agent 挂工具就是这个挂法；12-22～12-25 的会话日志里，没有 `agent-preset/selected` 事件的新建会话与子代理会话，首轮 `runtime-context` 照样带记忆块）。12-23 当次「单挂它不播种」另有缘故（同一节记录了 fiber 因缺 `inject` 声明整支 failed、profile 读盘被追加的列表项炸掉两起），不是派发机制；当天早些时候据误诊加的 `{ global: true }` 已撤回。回归里用真 cordis + 真 dsh-scope 按上游真实形态钉住：`memory.test.mjs`「真 cordis」一条、`workspace-scaffold.test.mjs`「接线」四条。
  - **判断监听器有没有收到，别拿「上下文里没有记忆块 / 没播种」当证据**：先核这个会话的范围里本来有没有可见记忆（`node scripts/host-call.mjs gaea-memory preview`，给 mode 与 wsPath）——范围里一条都没有时块就是空的，属三层隔离按设计工作（2026-12-26 上午在 standard 预设 + 仓库根上自己踩了一回）。
  - **模式取会话的现行预设，不取创建时的 header**：上游约定读 `agentPreset` 投影（`agentPresets.presetForSession`，= header + 之后每条 `agent-preset/selected`；`agent-preset-registry/session.ts`：「Reconstruction reads the agentPreset Session projection, never the header alone」）。header 记的是创建时的预设且不可变，空白草稿被别的板块认领后只有日志在变——本机日志里带选档事件的根会话九成 header ≠ 现行（板块草稿被聊天认领是常态）。此前读 header：认领后的会话在恢复 / 清空 / 压缩时按原板块再播一遍，gaea-memory 的可见范围、gaea-feedback 的归属预设同病，2026-12-26 一并改取投影。
- **播种内容**（幂等，只写缺的）：
  1. 该模式的**模式命名树**（见下表；`mkdir -p` 语义）；
  2. 造价/方案另附**根目录 `项目文件台账.md`** 模板（已存在则一字不碰；2026-12-26 起模板写明**「现行版本」标记约定**——同一份成果改版新增一行、不删旧行，说明开头写 `**现行版本**`，被替代那行标 `已被 <日期> 版替代`；此前方案块与 proposal-longform 技能都引用「台账登记的现行版本」，模板里却没有这一约定。旧台账没有标记时方案会话退回「最后一行登记进候选卡请用户确认」）；
  3. **工作区 `AGENTS.md` 规范块**：文件不存在=建壳+规范块；有本模式块=同版本跳过；同模式旧版本=只换那一块；只有别的模式块=追加本模式块；**无任何标记（用户自己写的）=一字不碰**。上游 `dsh-agent-instructions` 每会话自动注入 AGENTS.md，模型开局即见规范（真机实证：会话第二回合的 `user/agent-instructions` 事件含完整规范块）。
- **硬边界（跳过）**：预设不在白名单（文学/众神殿/ACP 席/杂预设）；目录不存在；盘根；`DSH_HOME` 之内；有 `书籍信息.md` 的文学书工作区（骨架归 gaea-wenxue 建书链路）。
- **规范正文**：内嵌在插件 `lib/index.js` 的 `MODE_SPECS`（与 V4 一样内嵌防双源漂移；改文案 bump `CONVENTIONS_VERSION` 即按模式整块刷新已播种工作区）。

## 二、各模式文件树（单独设计，多模式并存）

| 模式 | 模式树 | 共用面 |
| --- | --- | --- |
| 造价 | `造价/交付/`（只放最终版，归档→`造价/交付/归档-<日期>/`）、`造价/交互文件/`（COM 实时交互稿）、`造价/原始文件/`（批量新收资料） | `.gaea/work/<任务名>/`（过程件）、根 `项目文件台账.md` |
| 方案 | `方案/交付/`（可再分层如 `方案/交付/南岸/`）、`方案/交互文件/`、`方案/原始文件/` | 同上 |
| 聊天 | `聊天/交付/`（用户要的成品） | `.gaea/work/<任务名>/` |
| 编程 | **不建模式目录**（仓库即成品域，改动按仓库惯例） | `.gaea/work/<任务名>/`（一次性脚本/补丁；`.gaea/` 不提交） |

- 共同纪律（写进每块规范）：**源文件原位不动**（不移动/重命名/覆盖用户放进来的资料）；过程件不散落根目录；交付回执给可点击链接 `[文件名](相对路径)`；`.gaea/` 是 Gaea 工作数据目录不手动整理；**一个工作空间可能被多个模式共同使用——各模式用各模式的树，不混放**。
- **混合需求（同一项目既出方案又出造价，2026-12-23 定案）**：**不建混合会话、不做跨板块编排**——两个模式各开各的会话、共用本工作空间，交接面就是本规范已有的三样：各模式树（`方案/`、`造价/`）、根台账（两侧交付都登记）、`.gaea/work/<任务名>/`。两侧规范块（CONVENTIONS_VERSION 2 起）各带一条协作行：**造价块**=范围/工艺/工程量以方案文档为准（先查台账登记的方案交付）、方案与投资估算里的**价格一律不取**；**方案块**=投资估算/造价数字**只从造价成果取**（关键数字读造价 README，整簿对账用 format_convert 读费用汇总表）、不自编造价数字、造价改版按其 README 修订记录回流。已播种工作区随版本刷新自动拿到（热重载补播把在场会话的工作区也一并刷了，真机实证太化南厂 / 丰宁皮革 v1→v2）。设计依据与被否选项见 progress 同日节：混合预设（53 工具双旁车、两侧面板门卫都不认）与跨板块委派（delegation 未挂两预设、两写入闸都要用户确认）均被三问过滤否掉；跨读能力两侧工具面本就有（format_convert），机制面零改动。
- 文学板块不归本插件：书工作区的骨架（章节/角色/时间线/设定/定稿 + 书籍信息.md + AGENTS.md 引用）由 gaea-wenxue 建书链路（`/gaea/wapi/book/create`）与 `wenxue-workbench` 技能负责，规范不重复。
- 跨工作空间的库不进任何工作空间（与 V4 同款分层）：方案库/造价库/记忆库/神殿议事数据在 `home/storages/`。

## 三、配套口径的同步（防双源漂移）

- **事实源**：工作区 `AGENTS.md` 规范块。技能只指路 + 写技能特有的纪律。
- 已同步的技能文本（2026-12-23）：
  - `gaea-cost/skills/cost-estimate`：过程版归档「主目录/`归档-`」→「`造价/交付/` 只放最终版、`造价/交付/归档-<日期>/`」。
  - `gaea-cost/skills/cost-estimate`（2026-12-23 混合协作）：第一步「读什么」补方案树指路（混合需求先查台账登记的方案交付；方案与投资估算的价格一律不取）；README 标准加「关键数字（直接费 / 含税合计，从簿现算）」——这是方案档引用造价数字的文本源。
  - `gaea-cost/skills/cost-estimation-playbook`：交付三律·落盘 →「正式交付写 `造价/交付/`」。
  - `gaea-proposal/skills/proposal-longform`：交付落点纪律「工作区根下 交付/（交付面板收录）」→「`方案/交付/`」；**V4 的「交付面板」未迁 V5，删除失实表述**，终验走 longdoc_verify（panel 收集语义随 V4 留下，2026-11-24 用户拍板的「成品进交付目录」精神保留在模式树里）。
  - `gaea-proposal/skills/proposal-longform`（2026-12-23 混合协作）：新增「与造价模式协作（投资估算 / 造价数字来源）」节——数字只从造价成果取、禁自编、改版回流、方案文档是造价的范围真源（soil-remediation-proposal 第 5 / 11 段「造价走造价板块会话，方案档只引用其结论」口径的通用化）。
- 预设提示词（patch 行）无需改：造价/方案只有「绝对路径口径」与「落用户指定位置」，无落盘目录主张；旁车工具（costtools/proposaltools）无硬编码输出目录，路径全部来自模型按规范显式声明。上游 office-kit 的 `~/.dsh/office-kit/outputs` 是宿主数据域缺省，不是交付落点。

## 四、排障速查

- 看一个工作空间有没有播种：`ls <工作区>`（模式目录 + AGENTS.md + 项目文件台账.md）。
- 播种日志：宿主日志 grep `gaea-workspace`（只在有实际变更时打一行）。
- 插件相位：RPC `pluginManager/listPlugins` 查 `fiberPhase`（信封 `{type:'client-request',rpcId,method,payload:{args}}`；注意 `args` 里参数要嵌在 `request` 键下）。
- 规范文案要改：改 `lib/index.js` 的 `MODE_SPECS` + bump `CONVENTIONS_VERSION` → 下次会话该模式块自动整块刷新（同模式有多份块的异常文件全换；替换走函数，块文本里的 `$&` / `$1` 不会被当替换模式展开）。
- 会话到底跑在哪个模式 / 记忆块在不在：`node scripts/session-log-scan.mjs --since <日期> --roots-only`——每会话一行，header 预设 ≠ 现行预设的行就是被认领的草稿，`mem=` 列是每条 runtime-context 里的记忆块；单个会话 `--id <子串>` 看详情。
- 回归：`node scripts/host-smoke/workspace-scaffold.test.mjs plugins/gaea-workspace/lib`（45 项，2026-12-26）。
