# Gaea 自我进化——模型自主反馈 + 夜间自动消化（2026-12-25 立项）

> **改名注记（2027-01-01，用户令「反馈插件改名为进化插件」）**：插件 `gaea-feedback` → **`gaea-selfevo`**（进化插件，版本 2.0.0）——插件 id/目录（`plugins/gaea-selfevo/`）/存储根（`home/storages/gaea-selfevo/`）/量具名（`gaea-selfevo-resolve.mjs` / `gaea-selfevo-probe.mjs` / `host-smoke/gaea-selfevo.test.mjs`）随改；**工具名 `ai_feedback` 与桌面用户反馈路由 `/api/gaea-feedback` 不变**（前者在预设 allow 清单里动它要冷重启，后者是 2026-12-13 并入 gaea-desktop 的用户反馈通道，另一码事）。本文以下历史小节里的旧名照写时点事实保留语境，现行路径以本注记为准。

用户令（2026-12-25，「收敛期告别」同日）：

1. 「对 gaea 像 V4 一样增加模型自主反馈工具，本软件设置定时任务，每天晚上 12 点以后，自动获取这些反馈后，优化修复这些反馈，实现 gaea 的自我进化迭代」；
2. 形态澄清：「我说的是你 zcode 自己的自动化」——定时与执行**不用 Gaea 内部机制**，用 ZCode 的 CronCreate 自动化（每天 00:30 在本工作区唤醒 ZCode 开发者代理跑消化链）；
3. 面拓宽：「父代理，子代理都要可以反馈，反馈不限于工具，也可以是技能、提示词、插件、MCP 等的不足与建议、增减」；
4. 时点用意：「我选择半夜就是为了避开平时工作，除非有并行会话，其它你不用在意」——树上有在途改动是常态，按路径精确暂存绕开即可，**唯一让路条件是并行会话真的在跑**。

## 一、资产盘点（立项三处，2026-12-25 两路只读调研）

### V4 原型：`ai_feedback`（完整可蒸馏）

V4（`C:\AI\wubigrok`）2026-11-20 立项、11-29 加强为独立库，两条用户定调红线：

- **反馈不是记忆，永不进模型上下文**；
- **提不提由模型自主决定，不问用户**。

可蒸馏件：schema（title≤80/detail≤8KiB/tool/category/severity）、报错签名归一化去重（NFKC 折全角、路径折 `<path>`、数字折 `#`、去空白、截 200 rune；同工具+同报错命中未结条目即并入累计 `Occurrences`）、七条密钥正则脱敏（`mnemo.Sanitize`）、ID 形态闸防路径穿越、原子写、坏文件跳过、**上下文程序附带不信模型自报**（V4 实盘：模型自报板块 6 条错 4 条）、循环守卫提醒（连续工具失败达阈值建议模型提反馈，每串一次）。

V4 **没有**自动消化：消费端是人工分诊面板（`FeedbackPanel.tsx`）+ 批次导出 Markdown，批次文档明令不自动注入会话（2026-11-28 拍板）。夜间自动消化是本次要建的新半环。

### DSH 上游（rc.4）：schedule/goal 结论留档

- `ctx.schedule`（`packages\schedule\`）是完整的「定时驱动会话」原生机制：daily/cron/rrule + `target:new/new_once`，到期由宿主进程内定时器建会话投 prompt 直接开工；持久化、错过补投最近一次、投递限流。**「每天某时刻无人值守开一轮会话工作」上游原生可做**——但本线不用它（消费端是 ZCode 不是 Gaea 会话），留档备用：哪天要 Gaea **产品内**的无人值守环（不依赖开发机）再启用。
- goal 族（`@deepseek-ai/dsh-goal` + goal-round-driver）：同会话单目标自动续轮到 complete/blocked/轮数上限。众神殿主席同款轨道。同样留档不用。
- 上游**没有**模型自报告反馈工具（只有给人用的 `/feedback`、消息评分）；`packages\jobs` 是后台任务控制不是队列；全仓库无第二个 cron——**不自造调度器**。

### Gaea 现有：gaea-desktop 的用户反馈通道

`plugins\gaea-desktop` 里有 2026-12-13 迁入的**用户反馈**库（`home/storages/gaea-selfevo/feedback.jsonl` 追加制 JSONL，`{type:'suggestion'|'bug'|'other', text, sessionId?, preset?}`，撤回/导出 md）——给人用的通道，与本线的**模型自主反馈**是两回事。存储设计 therefore 一池三源：同一个 `home/storages/gaea-selfevo/` 根下，`feedback.jsonl`（用户，属 gaea-desktop）、`model/*.json`（模型+开发者播种，属本插件）、`reports/*.md`（夜间晨报）互不读写，夜间代理整根同吃。

## 二、架构：两层一池

```
Gaea 会话内采集 ──→ 反馈池 ──→ ZCode 自动化消化 ──→ 晨报 + 用户晨间合入
 ai_feedback 工具    JSON 文件    每天 00:30 CronCreate      人工裁量合主线
 (plugins/gaea-selfevo)  storages/gaea-selfevo/  （ZCode 带全部项目纪律）
```

### 采集侧：`plugins/gaea-selfevo`（2026-12-25 落地）

- 工具 `ai_feedback`，根级注册（父代理与子代理全预设可用）。参数：`title`（必）、`detail`（必，≤8KiB 截断）、`target`（对象域 `tool|skill|prompt|plugin|mcp|ui|workflow|model|other`）、`targetName`（具体名，定位用）、`kind`（性质 `bug|friction|missing|excess|change|other`——含建议增/减/改）、`severity`（`low|medium|high`）。
- 存储：`home/storages/gaea-selfevo/model/<id>.json` 一条一文件。条目：`id/title/detail/target/targetName/kind/severity/origin(model|developer)/status/resolution/occurrences/context{preset,sessionId,rootSessionId,model,sessionIds[],source}/createdAt/updatedAt`。状态机 `new → triaging → fixed|wontfix|blocked|ask`——`ask`=夜间代理拿不准、留白天问用户裁决（2026-12-25 用户令「遇到无法判断的保留到白天询问」，不硬判不硬修；ask 未裁决期间同题反馈继续并入）。
- 去重：签名 =（`targetName`，缺则 `target`）+ 归一化报错首行；命中 `new|triaging|blocked` 未结条目 → 并入 `occurrences++`、`sessionIds` 追加（留最近 10 个）；不建新文件。措辞不同的疑似同题留给夜间代理/人工合并，不用向量自动合并（并错丢信息，V4 口径）。
- 脱敏：七条密钥形态 → `[REDACTED]`（title/detail/targetName 全过）。
- 上下文程序附带、不信模型自报：`preset`、调用会话 `sessionId`、**`rootSessionId`**（子代理沿 `parentSession` 上溯到根，gaea-memory 同款走法）、`model`。
- 红线照守：本插件**不挂 systemPrompt、不读池回灌**（反馈永不进模型上下文）；不走确认卡（提交是零副作用写自家存储，提不提模型自主）。

### 消化侧：ZCode CronCreate 自动化

- 「Gaea 自我进化·夜间反馈消化」，cron `30 0 * * *`（每天 00:30），常驻直到用户删。
- 提示词只做三件事：读 `docs/gaea-selfevo-night.md` 并严格执行 → 消化池里 `status=new` 条目（软上限 5/晚）→ 写晨报到 `reports/<日期>.md`。池空则一行晨报即收，不烧额度。
- **runbook 版本化在仓库**，ZCode 白天可迭代它——进化机制自身也在进化。

## 三、栏杆（写进 runbook，夜间代理必须逐条遵守）

| 风险 | 栏杆 |
|---|---|
| 并行施工冲突 | 开工先查本工作区并行会话，**有会话在跑 → 今晚收工**；树的在途改动是常态，提交按路径精确暂存只拿自己碰过的文件 |
| 夜间改坏活体 | 夜间只跑静态+单测门（go vet/build、host-smoke、panel-smoke 带 `GAEA_SMOKE_NODE_MODULES`）；**活体验证一律留早晨**；改了宿主半边在晨报标「待重启」 |
| 夜间重启宿主 | **永不重启 3094**——重启口令永远在用户手里 |
| 越权 | **永不 push**；不碰 `deepseek-harness/`、凭据/签名材料、`redteam/`、`work/`、两份 `cordis.patch.yml` 与 `profiles/web` 的 `package.json`+lockfile（插件页写入区夜间禁入）、`.gaea/progress.md`/`todos.md`（晨报即夜间记录，合入时主会话再记账） |
| 反馈是幻觉 / 坏反馈 | **核实与评估两道关，修不修夜间代理说了算**（2026-12-25 用户令「不是所有反馈都是好反馈」）：真伪（复现/对照代码，不过 → `wontfix`）+ 值不值得（与既定拍板冲突、收益不配成本 → `wontfix` 带理由；大改高风险 → `blocked` 留人）；判断理由进 resolution，面板可见 | 流程+判断 |
| 成本失控 | 软上限 5 条/晚，修不完留 `new` 下晚继续 |

## 四、分期与本期落地

- **M1 采集侧（2026-12-25 已落地）**：
  - `plugins/gaea-selfevo/`（package.json + cordis.patch.yml + lib/core.js 纯库 + lib/index.js 接线）；
  - 接线：`home/profiles/web/package.json`（deps link + bundles）+ `pnpm install`；主补丁注释行触发热重载（两次 applied；实证 `pluginManager/listPlugins` 列的是插件页 UI 组件，宿主半边-only bundle 不进那张表——装载判据=启动日志 `applied` 行）；
  - 回归：`scripts/host-smoke/gaea-selfevo.test.mjs` 40 项全绿；探针 `scripts/gaea-selfevo-probe.mjs` 两档全绿（主代理档：落盘+脱敏 `[REDACTED]`；子代理档：`rootSessionId` 精确归属父会话）；活体去重实证（同签名二次提交 → occ=2 并入）。
- **M2 夜间闭环（2026-12-25 同日建）**：runbook `docs/gaea-selfevo-night.md` + CronCreate 自动化；池播种 2 条开发者今日真实观察；首夜用户看晨报验收。
- **M3 分诊/监督面（2026-12-25 当日提前落地其只读半边）**：记忆板块「自我进化反馈」节（gaea-memory 客户端 + gaea-selfevo 的 `/api/gaea-selfevo` 只读路由 pool/reports/report）——状态筛选、条目徽标、resolution 回写可见、用户反馈折叠行、晨报列表与点读；夜间代理回写条目 JSON 与晨报文件，面板展开/刷新现读即见（零缓存零同步层）。真机 IAB 验证过（池数据渲染 + 截图），panel smoke memory 场景 47→54 断言。剩余 M3：分诊操作面（wontfix/合并编辑钮）、设置面「自我进化」开关、循环守卫提醒、ZCode 主会话双入口投池。

## 五、验证记录（2026-12-25）

| 项 | 结果 |
|---|---|
| `go vet`（无涉） / 单元 `gaea-selfevo.test.mjs` | 40 通过 / 0 失败 |
| 探针主代理档（standard 预设，云端模型轮 4.8s） | 落盘 `fb…` 字段齐、假密钥 `[REDACTED]`、会话归档 |
| 探针子代理档（9.0s，delegation） | `sessionId`=子代理、`rootSessionId`=父会话，归属正确 |
| 活体去重（同签名二跑） | occ=2 并入，`sessionIds` 双会话留痕，不建新文件 |
| 装载 | 主补丁扳机→热重载 `applied` ×2，无需重启 |

探针自检件已从池中删除（测试产物不进真实池）。
