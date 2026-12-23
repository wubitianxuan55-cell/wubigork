# Gaea V5 工作空间文件存放规范（2026-12-23）

> 用户令：「各个模式应该建立一套文件存放规范，随工作空间建立同步完成，方便统一使用」；同日补令：「根据不同模式单独设计它们的文件树，因为有时一个工作空间会被不同模式共同使用」。本档是这套规范的事实源记录；落到每个工作空间的内容以该工作区 `AGENTS.md` 的「文件存放规范」节为准（gaea-workspace 插件播种并维护）。

## 一、机制（插件 `plugins/gaea-workspace`，宿主半边）

- **挂点**：`agent-preset/selected`（主，板块建草稿/切预设即发→播种）+ `systemPrompt.context` 回调（兜底，首条消息装配时 cwd 已定、同步播种，保证首回合就带规范）+ `agent/created`（留守）+ 插件加载时对在场会话补播。
  - 为什么主挂点不是 `agent/created`：上游对它是 **scope 载体派发**（dsh-agent `agentEvents` → `ctx.serial(carrier, …)`），只达该 agent scope 链内的监听器或无 scope 标签的全局监听器；**插件 fiber 的 `ctx.on` 收不到**（2026-12-23 真机实证，gaea-memory 同款挂法同样收不到——顺带修复了它的记忆块缺失）。
- **播种内容**（幂等，只写缺的）：
  1. 该模式的**模式命名树**（见下表；`mkdir -p` 语义）；
  2. 造价/方案另附**根目录 `项目文件台账.md`** 模板（已存在则一字不碰）；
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
- 文学板块不归本插件：书工作区的骨架（章节/角色/时间线/设定/定稿 + 书籍信息.md + AGENTS.md 引用）由 gaea-wenxue 建书链路（`/gaea/wapi/book/create`）与 `wenxue-workbench` 技能负责，规范不重复。
- 跨工作空间的库不进任何工作空间（与 V4 同款分层）：方案库/造价库/记忆库/神殿议事数据在 `home/storages/`。

## 三、配套口径的同步（防双源漂移）

- **事实源**：工作区 `AGENTS.md` 规范块。技能只指路 + 写技能特有的纪律。
- 已同步的技能文本（2026-12-23）：
  - `gaea-cost/skills/cost-estimate`：过程版归档「主目录/`归档-`」→「`造价/交付/` 只放最终版、`造价/交付/归档-<日期>/`」。
  - `gaea-cost/skills/cost-estimation-playbook`：交付三律·落盘 →「正式交付写 `造价/交付/`」。
  - `gaea-proposal/skills/proposal-longform`：交付落点纪律「工作区根下 交付/（交付面板收录）」→「`方案/交付/`」；**V4 的「交付面板」未迁 V5，删除失实表述**，终验走 longdoc_verify（panel 收集语义随 V4 留下，2026-11-24 用户拍板的「成品进交付目录」精神保留在模式树里）。
- 预设提示词（patch 行）无需改：造价/方案只有「绝对路径口径」与「落用户指定位置」，无落盘目录主张；旁车工具（costtools/proposaltools）无硬编码输出目录，路径全部来自模型按规范显式声明。上游 office-kit 的 `~/.dsh/office-kit/outputs` 是宿主数据域缺省，不是交付落点。

## 四、排障速查

- 看一个工作空间有没有播种：`ls <工作区>`（模式目录 + AGENTS.md + 项目文件台账.md）。
- 播种日志：宿主日志 grep `gaea-workspace`（只在有实际变更时打一行）。
- 插件相位：RPC `pluginManager/listPlugins` 查 `fiberPhase`（信封 `{type:'client-request',rpcId,method,payload:{args}}`；注意 `args` 里参数要嵌在 `request` 键下）。
- 规范文案要改：改 `lib/index.js` 的 `MODE_SPECS` + bump `CONVENTIONS_VERSION` → 下次会话该模式块自动整块刷新。
- 回归：`node scripts/host-smoke/workspace-scaffold.test.mjs plugins/gaea-workspace/lib`（31 项）。
