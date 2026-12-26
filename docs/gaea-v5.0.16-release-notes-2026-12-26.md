# Gaea V5.0.16 发布记录（2026-12-26）

**发版线**：自我进化主线开篇 + 旁车内存批 + 输入框恢复上游 + 文档第三次梳理。
自 V5.0.15（2026-12-23）以来的全部提交收口发版；**本线同时是「收敛期告别」（2026-12-25 用户令）后的第一条功能线**。

> **补修批（2026-12-26 午后重导）**：首包提交 `8baaffb`（当日 08:43）之后本线又落 22 笔（含晨间补推记录 `5d18082`；内容提交 `34a3454`→`cd265f6` 共 21 笔；142 文件，+7942 / −1447）——第二轮全板块审计修复批、记忆索引量具、各模式预设文件树重设计。四件按新提交重导、**不升版**（补修线先例 V5.0.10 / V5.0.13），**用首包装机的要换包**；逐项与使用注意见文末「补修批」节。远端 `V5.0.16` 分支头停在 `5d18082`，**补修批未推送**。

## 自我进化主线（M1+M2+M3 只读半边，当日立项当日落地）

- **采集**：新插件 `plugins/gaea-feedback`——`ai_feedback` 工具，父/子代理全预设可用；对象域 `target`（tool/skill/prompt/plugin/mcp/ui/workflow/model/other）+ `targetName` 两维定位，`kind` 含建议增/减/改；签名去重（同对象+归一化报错首行并入计数）、七条密钥形态脱敏、8KiB 体量闸、原子写、ID 形态闸；上下文程序附带不信模型自报（预设/会话/**根会话**，子代理沿 parentSession 上溯）。V4 `ai_feedback` 蒸馏 + 两条红线照守：**反馈不是记忆永不进模型上下文**（不挂 systemPrompt 不回灌）、**提不提模型自主**（不问用户不走确认卡）。状态机 `new/triaging/fixed/wontfix/blocked/ask`——`ask`=夜间代理拿不准留白天问用户（2026-12-25 用户令）。
- **消化**：ZCode 自动化「Gaea 自我进化·夜间反馈消化（每天00:30）」按 `docs/gaea-selfevo-night.md` runbook 跑。**口径（2026-12-25 用户纠偏）**：流程底线（开工前检/验证门/提交纪律/红线）严守，每条反馈修不修由夜间代理自主判断——真伪 + 值不值得两道关（与既定拍板冲突/收益不配成本 → wontfix 带理由；大改高风险 → blocked；拿不准 → ask 留白天问，理由进 resolution 面板可见）。提交落 `selfevo/<日期>` 本地分支（路径精确暂存），**永不 push、永不重启 3094**，合入主线由用户晨间下令。
- **监督面**：记忆板块新增「自我进化反馈」节（gaea-memory 客户端展示位 + gaea-feedback 只读路由 `/api/gaea-selfevo`：pool/reports/report）——夜间代理回写条目 JSON 与晨报文件，面板展开/刷新现读即见，零缓存零同步层。
- **首夜实弹（2026-12-26 00:30）**：3/3 消化——书架缓存修复（见下，fixed）；旁车孤儿 blocked（根因钉死宿主侧：热重载不关旧 stdio 管道，sidecar EOF 自退正常实测 exit=0，待白天拍板上游方向）；文学会话拿反馈通道当书稿记事本 wontfix（工具描述待补「只提工程/产品反馈」，白天做）。

## Go 旁车内存批（用户驱动「提高响应速度，减少内存使用」）

- 新包 `sidecar/internal/memcap`：进程内堆软顶 24MB + GC 目标 50（GOMEMLIMIT/GOGC 环境变量在场让位），三个 main（cost/proposal/wenxue）统一接线；cost+proposal SQLite 页缓存 8MB→2MB/连接、连接池 4→2。
- 实测：闲态 23.9–26.6MB → 15.6–18MB；带载 73MB 属负载水位非泄漏（帽住的是膨胀上限）。
- **判定留档**：Rust 重写与内置化两问均不立项——账本实测 95% 等待在 soffice 子进程冷启与外部 OCR（语言层零瓶颈，旁车启动 16ms），内置化会把重活请回 Node 宿主（dsh-ops 事故模式）；真正的速度杠杆是 soffice 常驻托管（待拍板第二批）。

## 书架接口缓存（夜间首跑修复，85cfda6）

- `GET /api/shelf` 每请求全量扫描坐实（p50 81ms / p90 1590ms 双峰），加 15s TTL 缓存 + 并发未命中排队合并，空根不缓存自愈新书可见性。活体实测 **1590ms → 2ms 量级**。

## 输入框恢复上游 DSH 样式（用户令）

- 撤 gaea-desktop 观感批的桌面规则（≥701px 强制 composer `min-height: 120px`），输入框回上游自然高度（52px）。手机档 72px 与 `data-gaea-phone` 重塑（12-19/12-22 手机线拍板件）不动。

## 工作空间文档第三次梳理

- 新增 `docs/archive/`：11 份零活引用文档移入（立项期设计单八份、被取代的 memory-2026-12-13、众神殿终稿后失引用两份）；两处活指路随迁改带 archive/ 前缀；docs 顶层 47→36。work/ 引荐扫描后仅归档纯台账件。详见 `docs/gaea-workspace-map-2026-12-20.md`「第三次整理」。

## profiles 在途回写（chore(profiles)，点名）

- `gaea-feedback` link + bundles 行（自进化采集件挂载）；依赖升级 dsh-genui 0.22.0 / dsh-bloom-theme 0.35.3 / dsh-context 0.100.0 与 exclude 调整（并行会话在途）；主补丁 wenxue 绑定改 **qwenox/qwen4-heretic**（用户设置面改，reasoningEffort high）与 dsh-context 0.100.0 行；主补丁注释行含自进化热重载扳机记录。

## 验证

- 单元：`scripts/host-smoke/gaea-feedback.test.mjs` 42/42（挂入 host-smoke 计划）；sidecar `go vet ./...` + `go test ./...` 全绿（新增 `TestShelfCacheMergesBursts`）。
- 面板冒烟：21 场景全套绿（memory 场景 47→54 断言）。
- 真机：探针 `scripts/gaea-feedback-probe.mjs` 主/子代理两档 + 活体去重 occ=2；IAB 面板渲染 + 截图；书架缓存活体 2ms。
- verify-all 22 步 123s、干净树 10/10（发版当日实跑，记录在 `.gaea/progress.md` 12-26 晨节；本行原写「见下节」而全文无此节——2026-12-26 勘误）。

## 已知未决（留白天拍板，不阻塞发版）

1. 旁车孤儿根因在上游 dsh-mcp-client（重载不关旧 stdio 管道）：向上游提 issue 或走宿主补丁线；
2. `ai_feedback` 工具描述补「只提 Gaea 工程/产品反馈」一句（重载扳机在主补丁注释行，随手做）；
3. soffice 常驻托管（响应速度第二批：recalc/doc_render 5–8s → 亚秒，模型中心第四张卡按需启停）待拍板。

## 勘误（2026-12-26 第二轮审计核对，原文保留、以本节为准）

- **监督面路由**不止三个端点：`/api/gaea-selfevo` 随 7c87f8b 入库的是 pool / reports / report / archive / restore / delete 六个动作 + 归档根 `archive/model|reports`；记忆面板有「已归档」页签、批量彻底删除、晨报勾选列表（`panel-smoke/memory.mjs`）。当时发布记录与交接只写了三个、这批零记录。
- **SQLite「2MB×2 连接」只对旁车 MCP 面**（`sidecar/main.go` 与 `cmd/gaea-proposal/main.go`）：两份面板 HTTP 面（`sidecar/httpface.go`、`cmd/gaea-proposal/httpface.go`）仍是 8MB×4（懒拉、按首击才起），hephaestus 的 `internal/db/database.go` 也是旧口径。
- **归档份数**：`docs/archive/` 11 份 = 立项期设计单 **8** 份 + 被取代的 memory 一份 + 失引用两份（原文写「七份」，算不平；`docs/gaea-workspace-map-2026-12-20.md` 同步更正）。
- **验证数字**：「gaea-feedback 42/42」「memory 场景 54 断言」是中间状态的数——随同一提交入库的测试文件当时已有 53 个断言点、memory 场景约 74 个；审计后的实跑值见 `.gaea/progress.md` 12-26 节。
- **已知未决 2**（工具描述补「只提 Gaea 自身的工程/产品问题」）发版当日没做，2026-12-26 审计已做（随 `plugins/gaea-feedback` 修复批入库）。

## 补修批（2026-12-26 午后重导；首包 `8baaffb` 之后共 22 笔，142 文件 +7942 / −1447）

本节之前的正文是首包（当日 08:43，提交 `8baaffb`）的发布记录；其后 22 笔 = 内容提交 21 笔（`34a3454`→`cd265f6`）+ 晨间补推记录 `5d18082`，另加本补修批自己的记账笔。午后按新提交重导四件、**不升版**（补修线先例 V5.0.10 / V5.0.13），**用首包装机的要换包**。远端 `V5.0.16` 分支头停在 `5d18082`（晨间补推的记账笔），**补修批未推送**——本包导出提交见 zip 档案注释与 PACKAGE-INFO。

### 一、第二轮全板块审计修复批（13 笔 + 收尾 3 笔，`34a3454` → `6e5aa75`）

范围 = 上一轮审计导包点 `c1914a0`（V5.0.11）→ `5d18082`（V5.0.16）的变更，179 文件；13 路只读子代理分区审 + 主代理逐条读码核实 + 六路施工并行。逐条处置台账 `work/audit-2026-12-26/findings.md`（不入库，约 150 条：已修 / 不成立 / 记档 / 待拍板 / 待真机）。按主题：

- **gaea-feedback（`34a3454`）**：反馈池以盘为真源（此前启动时扫进内存——夜间改盘要等宿主重载才可见，同签名并入还会拿内存旧副本把已 fixed 条目盖回 new）；脱敏补七条漏网形态；`context.model` 取 `agent.model.current()`（此前读不存在的 header 字段，池内恒空）；工具描述补「只提 Gaea 自身的工程/产品问题」（首夜 wontfix 项）。
- **profiles（`31b5cfe`）**：chat 预设 allow 补 `ai_feedback`（聊天板块主代理此前看不到反馈工具——与 rc.4 升级时记忆两件被剪同一种漏法）；造价 / 方案 persona 的「路径口径」句改准（认工作区锚 / 不认锚两类工具）。
- **gaea-modelcenter（`04a3414`）**：本地引擎互斥卫矩阵（Qwenox↔Llama 全档、Qwenox↔WHIRL、WHIRL↔Llama 的 qwen4 档；Llama qwen3.6 档与 WHIRL 可同跑）+ 启动在途登记（Qwenox 的 API 口要等模型加载完才起，只靠端口探活有分钟级盲窗）+ 停止 / 启动同窗守卫 + 本地引擎未运行如实报；回归 `engine-guards.test.mjs` 47 项（新）。
- **三个插件同病的真缺陷（`34a3454` / `3e7e85c`）**：模式与归属读的是创建时的 `header.agentPreset`，空白草稿被别的板块认领后不变（本机日志 162/181 个根会话 header ≠ 现行）——gaea-memory 的可见范围、gaea-workspace 的播种模式、gaea-feedback 的归属预设一律改取上游投影 `agentPresets.presetForSession`。**勘误**：12-23 记的「`agent/created` 插件普通 `ctx.on` 收不到」是误诊（agent 不是 cordis Service），注释与回归一并更正。
- **gaea-memory 面板（`5c9e1e8`）**：反馈时间解析统一（毫秒 / 秒 / 数字串 / ISO，解析不出如实写「时间未知」）；限制级遮蔽判定与档位文案共用同一查找源。
- **旁车批 A（`6832894`）**：xlsx_audit 版面深检先剥 `[Red]` 一类颜色节再判「数字格式吞小数」（0.05 被判零）；markitdown 的 python 子进程钉 UTF-8；memcap 与两份面板 HTTP 面的接线测试；doc_render 清页与 soffice 树杀的回归测试。
- **旁车批 B（`3ffa838`）**：新文件落点口径（显式 workspace > 同调用绝对路径推出，推不出即拒）接到 chart_gen / diagram_gen / proposal_export / site_plan / map_figure / proposal_save；longdoc 验证与导出链、bundled `create_docx.py` 的修复。
- **面板（`fb35087` / `24bf56d`）**：文学阅读进度服务端合并（多端乱序与旧账盖新账）；桌面图标 404 空体 + no-store、首页启动器卡片、启动提示；造价 / 方案面板启动看门狗与分页、众神殿慢发席场景；手机入口对账脚本 `check-phone-entries.mjs`（含自测）。
- **壳（`ea1cd02`）**：鸿蒙壳 GaeaNotify 长时任务失败后 keeping 回退、GaeaNet `originOf` 严格 origin、console 来源只认主框架、GaeaAssets 复检；安卓壳同款三件；运维脚本审计批（natapp 看门狗、start-v5-app、host-cpu-profile、setup-mobile-lan、build-android-shell）。
- **技能文本（`97d4b6d`）**：proposal-longform 撤 V4「发布边界拦截 / publish-quarantine」在 V5 不存在的失实说法；cost-estimate LJ25「询价待办」改暂估口径。
- **验证接线（`1458a11` / `1a067a1`）**：host-smoke 补挂 llama-proc / qwenox-proc 等写了没挂的回归（24 份）；`scripts/host-call.mjs`（任意面板后端端点的通用调用）；`scripts/session-log-scan.mjs`（会话日志取证：header 预设 → 现行预设、记忆块、工具面，自测接进 verify-all）。
- **记录（`b8d6110` / `6e5aa75` / `684d4d3`）**：审计记账与文档一致性勘正（含本记录上方的勘误节）；冷重启 3094 记账——chat 工具面六件、code 会话首轮记忆块活体核过。

### 二、记忆索引量具（`d1415c5`，开发机工具，不入产品行为）

ZCode 记忆索引硬上限 25,000 字符 / 200 行，超限后排在前面的会话看不到后面的记忆：`scripts/memory-index-check.mjs`（体检 / 瘦身 / 防超限 hook / 自测 58 项），verify-all 加一步「记忆索引量具自测」（共 27 步，本机现况只带到 ✓ 行尾，不卡发版门）。只动 ZCode 自己的记忆目录与本仓库脚本。

### 三、各模式预设文件树重设计（`796d5ef` / `dcc8c66` / `ed4c8c1` / `cd265f6`，规范块 v6）

用户令「优化完善各个模式的预设文件树，现在的过于简单和单一」。v5 及以前造价 / 方案两棵树逐字相同（交付·交互文件·原始文件三格），照两个模式真实的工作方式重画：

- **造价树（测算簿为中心）**：`造价/原始文件/{招标与清单·图纸·技术资料}` + `造价/参考资料/{询价与信息价·历史测算}`（只取价格）+ `造价/工作底稿/{口径与假设·资料梳理·复核与修订}`（过程文档，不进交付）+ `交付` + `交互文件` + `造价/入库记录/`。
- **方案树（章节源稿为中心）**：`方案/原始文件/{招标与任务书·图纸·技术资料}` + `方案/参考资料/{历史方案·模板与样例}` + `方案/编制/{章节·图件·草稿}`（章节清单 `<成果名>_manifest.json` 放编制层）+ `交付` + `交互文件` + `方案/方案库录入/`。
- 规范块开头改成**目录表**（每个目录一行：完整路径 + 用途）；既有目录名不改，存量工作区只增目录、不搬文件、不动台账。
- **聊天退役**（板块固定在 default-workspace、预设没有任何文件工具、也不装 agent-instructions——`聊天/交付/` 是死目录）；`standard` 改按编程对待（此前把空 `聊天/交付/` 种进了仓库根）；存量工作区的旧 chat 规范块与空 `聊天/` 随播种清掉（目录只在为空时删）。`check-patch-yaml` 钉「chat 预设零文件类工具」前提（负向用例 N / O / P）。
- 同步：proposal-longform 技能五处路径（清单 / 章节 / 图件 / 共享事实卡 / 录入备源）；旁车 `longdoc_manifest` 的落点提示改指规范（原先写死 `.gaea/work/longdoc/`）。
- 新量具 `scripts/workspace-upgrade-dryrun.mjs`：真实工作空间的骨架拷到临时目录预演升级（源目录只读）。首跑丰宁皮革 / 太化南厂 / 葫芦岛三个现场各新增 22～26 个目录、只少空 `聊天/`，文件与台账零变动。
- 没做的：文学书工作区骨架（归 gaea-wenxue 建书链路，25 件工具依赖其布局）；`交付/` 不预设按文件类型的子目录（现场按成果 / 标段分组，用规则表达）。全文 `docs/gaea-workspace-file-conventions-2026-12-23.md`。

### 验证

- 审计批：verify-all 25→26 步全绿；三份宿主回归的负向对照各自红；冷重启（11:14）活体——chat 工具面六件、记忆块在、互斥卫 `engine-conflict`。
- 文件树批：回归 `workspace-scaffold.test.mjs` 45→76 项（目录表对齐量具带负向对照）；预演量具三个现场全过。
- 本包：verify-all 27 步全绿（181s）；干净树验证 10/10 ALL GREEN（worktree 从 HEAD 全量重建：根 npm install、profile 依赖改写、旁车 vet / test / build、11 面板、静态检查、双冒烟、boot 冒烟 3095）。

### 使用注意

1. **文件树 v6 要等宿主重载 gaea-workspace 才生效**：3094 自当日 11:14 冷重启后未再重启，审计批的宿主半边已生效、v6 没有——重启后的第一次造价 / 方案 / 编程会话（或加载时对在场会话补播）自动升级存量工作区；旁车 `longdoc_manifest` 的新提示也要重启才换新。
2. 存量工作区升级不搬文件：丰宁皮革 `造价/交付/参考资料/` 里那十来份过程文档要不要搬进 `造价/工作底稿/`，归用户定。
3. 待用户真机两项（壳侧 sourceId 门、长时任务竞态）；Go `-race` 缺 gcc；记录不立项清单见 `.gaea/progress.md` 12-26 上午节（勿重提）。
