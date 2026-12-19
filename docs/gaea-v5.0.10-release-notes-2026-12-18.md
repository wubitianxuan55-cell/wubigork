# Gaea V5.0.10 发布记录（2026-12-18）

发布线自 V5.0.9 升到 V5.0.10。主题：**众神殿主席改上游 Goal 自主主持（取消轮次上限 + 圆桌栏杆）、Grok 席鉴权根因修复、ZCode 席原生 ACP、开机套件接入、首页工作台索引**。

本包点之前，V5.0.9 分支在上一包（`1d9002c`）之后已落七笔未随包的提交（后端自驱编排改版及其入账、议题删除、ZCode 席原生 ACP、开机套件两笔），本包一并带出。

## 众神殿：主席改上游 Goal 自主主持（`c0df38d`）

- **编排换上游件**：主席回合由 `@deepseek-ai/dsh-goal` + `goal-round-driver` 驱动——目标 active+armed 时上游自动投入下一条 `goal_round`；宿主不再向主席发消息、不自写续跑循环（`armChairGoal` / `syncChairGoal` / `extendChairGoal`，变更包走 `agents.withInitiator` 以免 cancel 在途回合）。`b1f3aff` 的「后端自驱编排」是中间态，本包内已被取代。
- **取消轮次上限**：`config.rounds=0`，何时收口由主席判断；`untilConsensus` 未达一致的出口是用户豁免（面板「带缺口收口」/ `waive` RPC / `complete` 带 `waive`）→ Partial。
- **圆桌栏杆**（宿主只在工具边界立）：全员圆桌、一圈点完才小结、先小结再收口、一轮一席一次、停车/结束后不点名、预算耗尽不再点名、互盲独立开场轮并行。
- **会议流程写进技能 `pantheon-chair`**：人设、工具描述、面板文案同文。
- **可靠性**：15s 看门狗（8 分钟无在途工具调用判停）、中断恢复（宿主重启后 running→interrupted，`resume` 走目标 edit+resume）、终局信号 `completed` 不再要求 detail（两场真机主席照格式无 detail 被判 malformed 的根因）。

## Grok 席鉴权根因（`c0df38d`）

- **现象**：Grok 席连续缺席，报「模型选择器里选中的 acp:pantheon-grok / grok-4.7 不由 pantheon-grok 预设提供」。
- **根因**：vendored `dsh-acp-agent` 裸拉 `grok agent serve` 并继承宿主 env，而 `~/.grok/auth.json` 是 external 模式——引擎没有鉴权上下文、模型目录缓存不刷新，`session/new` 只报 grok-4.6/4.5，grok-4.7 被回合开始的模型对账拒掉。
- **修法是送鉴权而不是降模型**：`seats.js armGrokAcpAuth`（`GROK_AUTH_PROVIDER_COMMAND` → PowerShell `-EncodedCommand` 助手读 `home/xai-oauth.json` 令牌；Windows 下该命令串经 cmd 执行，不能带引号）；预设模型表 = 已鉴权目录四模型（grok-4.7 默认 / grok-4.7-build-fast / grok-4.6 / grok-4.5，256k）。
- **守门**：`scripts/check-acp-seat-models.mjs` 用同一份 env 问引擎，模型表与鉴权两头对账，已进 verify-all；席位失败警示保留原话并指出成因与修法。

## ZCode 席原生 ACP（`2cd4062`，上一包之后入库）

- 社区桥 `zcode-acp-server` 以 ACP 驱动桌面同款官方 app-server：真会话 / 真工具 / 真续接；根 `package.json` 增 `zcode-acp-server`，vendored `@goodjin2/dsh-acp-agent@0.3.2-gaea.1` 随本包入库（`UPSTREAM.md` 记来源，嵌套 `node_modules` 不入库）。

## 议题删除与开机套件（上一包之后入库）

- 议题删除补全（`a360955`）：档案栏行悬停删除钮 + 全删除口确认与审计。
- 开机套件（`880a3b0` / `48103cc`）：`dsh-boot-suite@2.16.19` 独立启动层接入，旧 `dsh-boot-video` 退场；绘梦接本机 xAI `grok-imagine-video-1.5` 生视频 + Breeze-TTS-2 生旁白。详见 `docs/gaea-boot-suite-guide-2026-12-18.md`。

## 首页与导轨（`82812cd`）

- Gaea 首页重做为编辑部式工作台索引（工作场卡，视觉只依赖系统令牌），众神殿进首页卡片。
- 导轨：众神殿加入可赋牌板块；赋牌变更跨实例同步；折叠态进众神殿自动展开；溢出行纳入板块过滤。

## 装机清单（`d9c85a3`，随工作树入库）

- profile：`@agentclientprotocol/codex-acp 2.16.1` 与 `@goodjin2/dsh-acp-agent`（link 本仓库 vendored 目录）进清单与 bundles；插件市场升级 dsh-bloom-theme ^0.34.0 / dsh-context 0.97.0 / dshmarket 1.88.4；设置页写入的 `subagent-model-selection-settings`（allowedModels 含四席模型）。
- `home/cordis.patch.yml`：主席 `pantheon` = 原生 `deepseek-account`；新增 `pantheon-gaea` 绑定；`cost` 绑定改 `deepseek-account / deepseek-flash`。
- 两处刻意不入包：`.gaea/renders/`（旁车文档渲染输出，用户数据，已加忽略规则）；`home/profiles/web/cordis.patch.yml` 尾部插件页回写的 `- id: dsh-ops / disabled: false`（已删——后行覆盖前行会解挂 dsh-ops，`check-patch-yaml` 守其必须恰为一条挂起行）。

## 测试与守门

- host-smoke 12 份全绿：`pantheon` 182 项（Goal 变更包 / 终局信号 / armGrokAcpAuth 命令串与 shell 往返 / 席位失败警示 / 循环六景）+ `pantheon-chair` 46 项 + 其余十份。
- panel-smoke 17 场景全绿：神殿夹具随「不限轮次」更新（轮次轨道按真实走过的轮数生成、共识门豁免钮走 `waive` RPC），新增 `pantheon-v5` / `pantheon-topology`。
- verify-all 21 步全绿（11 面板重建后工作树零漂移；`check-patch-yaml`、`acp-seat-models` 在列）。
- 干净树验证见下「验证」节。

## 提交清单（1d9002c → 导包点，docs 批为导包点，完整提交号见 zip 档案注释）

- `b1f3aff` feat(pantheon)：改后端自驱编排（中间态，被 `c0df38d` 取代）
- `f092226` / `67dd66f` docs(gaea)：后端自驱编排改版入账、神殿 UI 文档注记
- `a360955` feat(pantheon)：议题删除补全
- `2cd4062` feat(pantheon)：ZCode 席接通原生 ACP
- `880a3b0` feat(boot-suite)：接入最新版开机套件与本机生成链
- `48103cc` docs(gaea)：记录开机套件与本机多媒体生成终态
- `ba464c9` chore(v5)：升版 V5.0.10
- `c0df38d` feat(pantheon)：主席改上游 Goal 自主主持 + Grok 席鉴权根因修复
- `82812cd` feat(desktop)：首页工作台索引 + 导轨众神殿入口
- `d9c85a3` chore(profile)：装机清单随工作树入库
- 本次 docs 提交的哈希见 zip 档案注释与 PACKAGE-INFO（导包点=最终 docs 批）

## 验证

- 主树 verify-all 21 步全绿；干净树验证 ALL GREEN（worktree 重装依赖 + go build 三旁车 + 十一面板 build + 静态检查 + 双冒烟 + 3095 boot 探活）。
- 真机 3094 三场：
  - `pan_mxt34o7cmpgf`：真实 UI 开场，rounds=0；主席根日志里 user 消息来源只有 `goal` 与 DSH 原生注入，无宿主投递；中途被重启打断后 `resume` → 目标 edit+resume → completed。
  - `pan_mxt4d1zcdxtl`：第 1、2 轮 codex / gaea / grok / zcode 各发言一次 + 主席小结，`absent={}`；Grok 子会话 `model/selection` = `acp:pantheon-grok / grok-4.7`。
  - `pan_mxt4s3qimyhh`：终局信号修复后单席一场，completed、`warnings: []`。

## 使用注意

- Grok 席依赖本机 Grok Build 订阅鉴权（`home/xai-oauth.json`，或 CLI 登录态）；换机后先跑 `node scripts/check-acp-seat-models.mjs` 对账，别照未鉴权引擎的旧报告降模型。
- 席位预设改动（模型表 / 工具组）热重载不重组预设，必须重启宿主。
- vendored `@goodjin2/dsh-acp-agent` 自带两个依赖（`@deepseek-ai/schemastery`、`proper-lockfile`），由仓库根 `npm install` 落在包目录内的 `node_modules`（不入库）；干净装机后若席位预设加载报缺依赖，在仓库根重跑 `npm install`。
- profile 里 link 依赖是本机绝对路径（`C:/AI/Gaea/...`），跨机器装机需按 `clean-tree-verify` 的做法改写为相对路径。
- 3094 上若在插件页手动开启 dsh-ops，`check-patch-yaml` 会红且下次发包前须删掉回写行。

## 发版后补修（2026-12-19 凌晨，发布件重导）

四批随导包点重导入包（哈希见 zip 档案注释）：

- **三板块预设对齐标准清单**（`4c1bb68`）：造价 / 方案 / 文学补挂 DSH 原生 Goal 栈（`/goal` 命令 + `get_goal` / `create_goal` / `update_goal`）、plan-mode、`web_search` / `web_fetch`，造价与方案另补后台作业 `job_*`。根因=上游 agent-preset 无继承、预设是摊平清单，手抄「精简面」时整批漏掉；`check-patch-yaml` 新增「板块行清单 ⊇ `preset-standard` 全集 − 有案可查的刻意不挂」守门断言。真机实证：三板块 `/goal`、`/plan` 指令面在位，造价整条 Goal 链跑通（建目标→两轮续行→自行收口），请求头工具面 60/61 件。
- **主席预设对齐标准清单**（`36a25d1`）：`preset-pantheon` 补子代理族（subagent / subagent_fork / 管理 / workflow）、`ask_user_question`、`todo_write`、plan-mode、`present`、`job_*`；仍刻意不挂 goal 两件（主持目标由插件宿主侧托管）与 schedule / cordis / document / 插件管理。守门同一断言覆盖主席。
- **修正：主席的通用子代理族撤回**（`c9e2753`，2026-12-19 用户令）：昨晚补子代理族源于误解（以为主席无法与子席交互）——主席编排唯一通道是专属点名工具 `pantheon_chair_dispatch`，圆桌栏杆（全员圆桌 / 一圈点完才小结 / 先小结再收口）全在那个工具边界，通用子代理会绕过圆桌规则与分歧台账。`c0df38d` 重写撤旧后端编排时本就不带 delegation，本次恢复该意图；`check-patch-yaml` 主席刻意不挂清单加 delegation，守门负向测试反转（加回即 FAIL）。与三板块清单的差异只剩 delegation、goal 两件、schedule / cordis / document / 插件管理两件。
- **众神殿场次工作区视图桌面化**（`3012dc8`）：命令甲板（决策摘要+手动收口）+ 轮次板（按轮回放、陈词索引/搜索/筛选）+ 容器查询三档响应；冒烟对齐新结构并加右栏展开助手。
- **工作区树列过滤推广**（`70f4192`）：所有 workspace 型板块按归属过滤树列（原仅文学限书库）；文学仍纳入 tuwen 根与「文学」工作区。

验证：verify-all 全量 21 步绿 + 干净树验证；发布件由导包点重导（`make-release.py`，PACKAGE-INFO 记新哈希）。

