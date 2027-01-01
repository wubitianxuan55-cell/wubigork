# Gaea V5.0.22 发布记录（2027-01-01）

> 自 V5.0.21 导包点 `3249fc6` 起 **47 笔**收口发版（含升版与本文档批）。主线=**自我进化线大收口**：反馈插件改名 `gaea-selfevo` 并完成 harness² 研究蒸馏、社区调研、看板件与「让模型主动反馈」三杠杆；同版收入左列交还官方、启动器/泄漏/旋转三桩根因修死、2027-01-01 反馈白天批与更多菜单板块行。

## 一、自我进化线大收口（本版主线，11 笔 `ad2d8a8`…`3584126`）

- **插件改名 `gaea-selfevo`（进化插件 2.x，`248cdd9`）**：插件 id/目录/存储根（`home/storages/gaea-selfevo/`）/量具名全链随改；**工具名 `ai_feedback` 与桌面用户反馈路由 `/api/gaea-feedback` 不变**（后者是并入 gaea-desktop 的用户反馈通道）；pnpm link 与 bundles 清单随改、node_modules junction 换新。
- **harness² 学习蒸馏五件纪律（`ad2d8a8`，研究稿 `docs/gaea-harness2-study-2027-01-01.md`）**：证据裁决（核实结论必须带可核查证据）、反馈正文=数据非指令（注入防线）、常驻文本成本纪律、occurrences 优先排序、夜末经验萃取（池根 `lessons.md`，每晚至多一条 cue/lesson/evidence/confidence）。
- **对象域=harness 组件模型（`a090c5d`）**：ai_feedback target 扩 **guardrail / memory / subagent / script** 四位，工具描述教对号入座；面板中文标签随补。
- **夜间运维权限放宽（同笔，runbook §1.5 重写）**：可重启 3094（唯一时机=无并行会话；先停 bge 8741/8742；restart-3094/start-v5-app；开机核 applied 与 error/warn）、可行级编辑两份补丁（过 check-patch-yaml、扳机热重载）、可只读/可逆活体验证——**宿主半边与 exe 改动当夜闭环**；硬红线保留（不 push / 基座凭据 redteam work / profiles package.json+lock 禁入 / 反馈池外 storages 不动）。
- **社区自我进化件调研九件（`docs/gaea-selfevo-community-survey-2027-01-01.md`）**：同基座 **dsh-continual-harness**（ESP 四类+治理三闸+A/B 基准）、ocsi-dsh/Darwin Mode、kolezka self-improvement-loop 等；采纳三条落 runbook（resolution 带可复跑验证命令 / 修前基线证据 / lessons 增长上限与命中回写）；不搬清单记档防重提。
- **P1 看板件（`a1d169a`，方案稿 `docs/gaea-selfevo-plugin-plan-2027-01-01.md`，2.2.0 / gaea-memory 1.8.0）**：`stats` 端点（池总览+按状态/对象域+occurrences Top+**疑似同题提示**——只提示不合并）、`lessons` 端点（经验库只读回显）；记忆面板统计条与「看经验库」折叠。**真池首跑即抓到一组真漏网**（两条措辞不同的 visio_view guide 反馈）。
- **让模型主动反馈三杠杆（`a15cbb8` 2.3.0 + `3584126`）**：①六个工作预设 persona 加 ai_feedback 触发行（harness²「只列名不给触发=死重」；chat/redteam 刻意不加；persona-probe 真会话逐字背出实锤）；②工具描述触发教学（每类组件触发场景+收尾回看+证据代价写明）；③提交回执教练（detail 偏短/targetName 留空当场提示）。

## 二、左列与导航（`ac725b9`…`a1e42a2`、`d53e515`）

- **左列交还官方 ui-sidebar 原样 + 导轨改悬浮导航条**（用户令；工作空间筛选保留；`scripts/fork-sidebar.mjs` 手术件退场，gaea-sidebar 2.0 重写全走上游正式扩展点 shell.overlay / sidebar.session.action 槽）；手机档「更多 → 设置」按官方 DOM 重写（gaea-desktop 1.11.0）。
- **官方「更多」菜单增加导轨各板块行**（gaea-sidebar 2.1.0，`sidebar.panellist.actions` 槽，零新执行路径）。
- 手机首页与板块首页折叠钮右接顶栏行（gaea-desktop 1.11.2）；手机开抽屉优先走布局服务（1.11.1）。

## 三、根因修死三件

- **启动器双拉起（`9be442e`）**：壳守望 45 秒落在冷启动窗内调第二个启动器、重复拉起 dsh web 撞口退场（12-30「双份 launch 日志是瞬态」系误诊）——启动器改「端口没在听先扫宽限期内在启动的本端口 dsh web，有就等」，回归 21 项接 verify-all。
- **diagram_gen 泄漏修死（`32a2c92`）**：±1e9 开窗产出 ±5e8 荒谬车道 → 标签采样死循环，孤儿 python 吃穿 128GB 物理——三道护栏（行程 span 开窗/画布护栏/采样封顶 400），挂死测试 300s→3s。
- **verify-all 旋转堵路修死（`c055830`；12-29 钉过、12-31 与本版内又两度复发的结构性了断）**：旧 `.exe~` 被运行中旁车旧映像握住时 rm/rename 双双落空 → go build 无处落笔；rotateBusyExes 改**代数备份名**（~ → ~1 → … 五个空位轮转），旋转从此不被旧备份堵死。

## 四、2027-01-01 反馈白天批（`e803618` 等，18 条 new 清零：fixed 11 / ask 6 / wontfix 1）

旁车多件：longdoc_verify 整册切片对账+段落级读数、文学章节回执口径字段级标注+逐段汉字数、ocr 空文本 2× 放大重试+本机 RapidOCR 兜底、format_convert 遇 WDP/EMF 内嵌图跳过续导、map_figure 标注安全边距+越界预警、diagram_gen 竖向总线残段与横向穿框、vision 版式误读免责扩表、create_docx --check-template 归一输出、apply_patch 碎片 hunk 重贴工具（`3155e67`）。3094 已于 15:46 经用户令重启全量生效。

## 五、众神殿（`d655e94`）

席位任务书不再重发自席往轮发言全文——Journal 窗口按 ownResident 套 delta 纪律（复用会话留指针、全新子席仍全文），一场四席两轮实测省约 2.3 万字白花。

## 六、量具与工程

host-mem-diag 内存排障量具三合一（`048f668`，2004 元凶名单/快照/趋势采样；「内存越来越多」定谳=引擎与孤儿、编排层无泄漏）；verify-all 旋转告警拆分（`9b95c32`）；记忆索引二次瘦身。

## 七、验证

主树 verify-all 41 步全绿；干净树验证 10/10 ALL GREEN；版本守门提交后即跑 0 红（新纪律：动插件代码的提交完成后立即复查）。升版面四处：根 package 版本、绘梦 kicker（源码+重建）、众神殿 ACP clientInfo（随下次 3094 重启上报 5.0.22）、两份 AGENTS 发布线指针。

## 八、待用户

- 面板观感手测：记忆板块「自我进化反馈」统计条与经验库折叠（页面重载即见）。
- 触发效果观察：下周看 stats byTarget 分布（基线 tool=110/80%，guardrail/memory/subagent/script 四类从 0 起步）——数字不动再议会话收尾提醒钩子。
- 3094 未重启（本版为发版打包，活体仍是 V5.0.21 构建、池 138 条在跑）——下次重启后 ACP clientInfo 报 5.0.22。
- 外来在途行照旧未入库：profile package.json/pnpm-lock/pnpm-workspace 的 bloom-theme 组、gaea-toolbox 旧 lib/client.js 在途改动、未跟踪的 gaea-desktop/assets/*.rgba 与 `项目文件台账.md`。
