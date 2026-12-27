# 上游 / 社区件问题——issue 脱敏稿（2026-12-27，**发前须用户过目**）

- **用途**：2026-12-27 四板块工具自测里核实的上游与社区件缺陷，按「一条 issue 一稿」写好，等用户决定报不报、以什么身份报。核实事实见 `docs/gaea-next-stage-optimization-plan-2026-12-27.md` 第四节。
- **脱敏**：稿子里只有产品自身的复现步骤——真实项目路径、文件名、客户名、模型与引擎名、会话内容、书稿与方案正文、造价数字一律没有；示例目录统一用 `/work/alpha`、`/work/beta`，示例形状用 `a` / `b`。每稿上方有一行「内部对应」（反馈池条目号），**贴 issue 时不要带这一行**。
- **两处目标**：① DeepSeek Harness 官方仓库 `deepseek-ai/deepseek-harness`（版本 `0.3.0-rc.4`，Windows 复现；包名见各稿）；② 社区插件 `SamyiHu/dsh-visio`（`1.24.16`）。
- **发之前的三件事（给用户）**：issue 就是「公开的问题反馈帖」——写清楚怎么复现，作者修好后随新版本发布；**发帖是对外动作，要用一个 GitHub 账号**（可以用现有账号，也可以另注册一个不带个人信息的账号；不想公开的话，把这份稿私下转交 DeepSeek 对接人也是一条路）。稿子你逐条过目，删改都行；说「发哪几条、用哪个账号」再动。

## 组一：DeepSeek Harness 官方（`deepseek-ai/deepseek-harness`）

### U1 glob：带目录段的 pattern 相对会话 cwd 锚定，`path` 与会话目录不同时恒回 No files

内部对应：量具 `scripts/upstream-glob-anchor-repro.mjs`（可随 issue 附上）。勘误：此前以为是「中文路径缺陷」，实为 cwd 锚定、与中文无关。

```markdown
### 环境
dsh 0.3.0-rc.4，Windows。包：`@deepseek-ai/dsh-tool-fs-search`（glob）。

### 现象
`glob` 的 `pattern` 带目录段时（如 `assets/*.jpg`），匹配是相对**会话工作目录**解释的，而不是相对 `path` 参数。只要 `path` 与会话工作目录不同，就恒返回 No files。

### 复现
会话工作目录 `/work/alpha`；另有目录 `/work/beta/assets/`，内有 `a.jpg`、`b.jpg`。

| 调用 | 结果 |
|---|---|
| `glob({ path: "/work/beta", pattern: "assets/*.jpg" })` | No files found |
| `glob({ path: "/work/beta", pattern: "*.jpg" })` | 命中（不含子目录的文件） |
| `glob({ path: "/work/beta", pattern: "**/assets/*.jpg" })` | 命中 2 |
| 会话 cwd 改为 `/work/beta` 后再调第一行 | 命中 2 |

目录与文件名全为 ASCII 同样复现，与中文路径无关。

### 定位
`runRipgrep` 把 rg 的 `cwd` 设为会话工作目录，搜索根另用 `path` 位置参数；带目录段的 `--glob` 按 cwd 相对路径解释，于是永远匹配不到 `path` 下的文件。

### 期望
1. `pattern` 相对搜索根（`path`）解释——rg 的 cwd 设为搜索根，或把 pattern 改写成相对搜索根的形式；
2. 工具描述里「include a separator to anchor the depth」的说法与实现一致；
3. 补回归用例：`path` ≠ 会话 cwd + 带目录段的 pattern。

### 影响
模型据此判定「文件不存在」，进而重复生成文件或在回执里误报；无命中回执也不区分「目录不存在 / 目录存在但无匹配」。
```

### U2 grep：命中行没有单行长度上限，长行先整体进上下文才给 spill 路径

内部对应：fbmy5frv4c-0（前半）。

```markdown
### 环境
dsh 0.3.0-rc.4，Windows。包：`@deepseek-ai/dsh-tool-fs-search`（grep）。

### 现象
在一个约 5 MB、每行约 600 字节的文本文件上 grep，命中 4879 行。回执先给「Found 250 of 4879」，随后仍把 250 条**完整**长行（约 139 KB）放进工具结果，最后才给 spill 文件路径。

### 期望
按总字节设上限：超出的行截到约 300 字符并以 … 标注、指向 spill 文件；或先给 spill 路径与行数、只附少量预览行。
```

### U3 workflow：`agent()` 因容量不足抛错终止整个脚本，与描述「A throwing thunk resolves to null」不符

内部对应：fbmy5gazjc-0。

```markdown
### 环境
dsh 0.3.0-rc.4，Windows。包：`@deepseek-ai/dsh-tool-workflow`。

### 现象
`parallel()` 里派 `agent()`，当子代理容量（active child limit，本例 8）已被占满时，`agent()` 抛出
`WorkflowError: agent() could not start a child: … subagent limit reached (active child limit: 8)`
并终止整个 workflow run，`parallel` 里已成功的 thunk 结果一并丢失。

工具描述写的是 “A throwing thunk resolves to null”，预期是启动失败的那一项为 null、其余继续。

### 复现
1. 先派 8 个 subagent 把容量占满；
2. `parallel([() => agent('只回复 OK'), …])` → 整脚本失败。

### 期望
启动失败降级为 null（与描述一致），并在结果里标明原因（如 `limit_reached`），便于脚本重试。
```

### U4 workflow：`agent()` 失败只返回 null、不带原因（并发扇出下静默失败）

内部对应：fbmy5gvyfw-0、fbmy5frv27-0。

```markdown
### 环境
dsh 0.3.0-rc.4，Windows。包：`@deepseek-ai/dsh-tool-workflow`。

### 现象
`parallel()` 同时拉起 5 个子代理，各执行「命令行打时间戳 → 一个工具调用 → 命令行打时间戳 → 回一行结果」。结果 2 个正常返回、3 个返回 null，没有任何错误信息。用同样的 prompt 把这 3 个任务**串行**重跑，全部成功——不是任务本身的问题，且失败是静默的。另一个会话里带 schema（type object，required 两个字段）的 `agent()` 调用 9/9 返回 null，同样无原因。

### 期望
1. 区分 超时 / 工具报错 / 被限流 / 上下文超限 / 结果不符合 schema，至少在 workflow 返回里给出每个 null 的原因字段，并透出子代理的收尾消息或错误首行；
2. 若存在并发上限，超限的排队而不是失败。
```

### U5 subagent：`send_message` 唤醒已完成的子代理后，续轮回落到根会话最初的模型选择

内部对应：fbmy5f63rq-0。根因线索是我们自己从会话日志钉的，供上游参考。

```markdown
### 环境
dsh 0.3.0-rc.4，Windows。包：`@deepseek-ai/dsh-tool-subagent`（send_message）。

### 现象
对已完成（inactive）的子代理调用 `send_message`，回执 “message delivered”；被唤醒的子代理新一轮立即以 `Subagent failure (code: TRANSPORT)` 结束、没有收尾消息（2/2 复现）。

会话日志显示：被唤醒的第二轮里，子会话的 `model/selection` 变成了**根会话最初的默认模型**，而不是子会话上一轮用的模型。当根会话的默认模型恰好指向一个当时没在运行的引擎时，底层错误是 `ECONNREFUSED 127.0.0.1:<port>`，但调用方只看得到 TRANSPORT。

### 复现
1. 根会话默认模型设为模型 A（引擎未启动）；
2. 派一个子代理、为它选模型 B（另一个 provider），首轮任务正常完成并回报；
3. `send_message` 给这个已完成的子代理发一条纯文本（不要求调用工具）→ 回执 delivered，随后子代理以 TRANSPORT 失败；日志里第二轮的 model/selection 是模型 A。

### 期望
续轮沿用子会话上一次的模型选择；失败时把底层原因（如连接被拒）带出来，而不是笼统的 TRANSPORT。
```

### U6 goal：`update_goal` 的门禁与描述不符

内部对应：fbmy5gazjm-0。

```markdown
### 环境
dsh 0.3.0-rc.4，Windows。包：`@deepseek-ai/dsh-tool-goal`（update_goal）。

### 现象（描述与实测不符）
1. 描述：“edit, pause, and resume require a direct top-level human request”。实测在「把所有工具都测一遍」的流程里（用户并未直接要求 edit）调用 `action=edit` 成功，objective 被改写，revision 1 → 2。
2. 描述：“blocked is rejected before the configured minimum round count”。实测 `roundsStarted=0` 时 `action=blocked` 成功，phase 变为 blocked、activation disarmed。

### 期望（二选一）
- 按描述实现门禁：edit / pause / resume 校验请求来源；blocked 校验最小轮数；或
- 把描述改成与实际一致（例如 “edit/blocked 没有额外门禁，由调用方自律”）。

另：每次 `create_goal` 都会替换 current goal，旧 goal 的任何操作都返回 stale goal ref——行为合理，但描述里没写「同时只有一个 current goal」，建议补一句。
```

### U7 schedule：`schedule_create` 对缺 `T` 分隔符的 DTSTART 报错指向错误方向

内部对应：fbmy5f01i7-0。

```markdown
### 环境
dsh 0.3.0-rc.4，Windows。包：`@deepseek-ai/dsh-tool-schedule`。

### 现象
rrule 写成
DTSTART;TZID=Asia/Shanghai:20261228090000
RRULE:FREQ=DAILY;COUNT=1
（本地日期与时间之间漏掉 RFC 5545 要求的字母 T），工具返回
`invalid_rule: DTSTART must use UTC with Z or a local date-time with an explicit TZID.`

这行 DTSTART 明明带了 TZID，报错却指向“必须用 Z 或带 TZID”，把排查方向引到换行转义 / TZID 写法上。改成 `20261228T090000` 后创建成功。

### 期望
按 `YYYYMMDDTHHMMSS` 校验本地日期时间；缺 T 时直接提示“本地日期时间须为 YYYYMMDDTHHMMSS（日期与时间之间需有 T）”，与“缺少 TZID / Z”区分开。
```

### U8 MCP 资源工具：发现不了可用服务器名；服务器不支持 templates 时原样透传 -32601

内部对应：fbmy5f498a-0。

```markdown
### 环境
dsh 0.3.0-rc.4，Windows。

### 现象
`list_mcp_resources` 与 `list_mcp_resource_templates` 的 `server` 参数必填，但工具面没有任何途径列出“当前 agent 作用域内可用的 MCP 资源服务器名”，只能猜（先猜一个工具服务器的名字，得到 “MCP resource server … is unavailable in this agent's scope”，再猜才成功）。

另外，服务器不支持 `resources/templates/list` 时，工具原样透传 `JSON-RPC error -32601: method not found: resources/templates/list`，对调用者像故障而不是“该服务器没有模板”。

### 期望
1. 允许省略 `server`，或提供发现入口（无参时列出可用服务器及其资源数）；
2. 服务端返回 -32601 时，工具层转成“服务器 X 不支持资源模板”的明确结果。
```

### U9 apply_patch：多 hunk 补丁里一个 hunk 锚点不匹配时整套拒绝，报错不给差异定位

内部对应：fbmy4drjla-0（前半）。

```markdown
### 环境
dsh 0.3.0-rc.4，Windows。

### 现象
多 hunk 补丁中一个 hunk 的锚点不匹配时整套拒绝，报错只标补丁行号（如 patch line 11），不给文件里的近似原文或差异字符，无法定位是全角空格还是标点差异，只能放弃批量改用二十多次单点 edit。

### 期望
拒绝时附该 hunk 锚点行在文件里的近似内容；或支持按 hunk 报告、可匹配的先行应用。
```

### U10 低优先合集：三处描述与行为的小出入

内部对应：编程场整理时的三条观察（未单独立条）。

```markdown
dsh 0.3.0-rc.4，Windows。
1. `write`（`@deepseek-ai/dsh-tool-fs`）会隐式创建不存在的父目录，描述里没有说明。
2. `sidebar_open` 的回执分不清“已排队”与“已投递”。
3. `cua.listApps`（`@deepseek-ai/dsh-cua`）在 Windows 上返回的 `displayName` 是 exe 路径而不是应用名。
4. 市场插件 dsh-genui 0.21.0：字符串形式的 spec，描述说会失败，实测被接受。
```

## 组二：社区插件 `SamyiHu/dsh-visio`（1.24.16）

### V1 [安全] `connect_styled` 的 `allow_cross_shapes` 放行分支不校验 `user_approved`

内部对应：fbmy5frv2w-0。**建议优先报**——这是用户批准闸。

```markdown
### 环境
dsh-visio 1.24.16，dsh 0.3.0-rc.4，Windows。

### 现象
`visio_connect` `action=connect_styled` 传 `allow_cross_shapes: true` 但**不传** `user_approved`，直接成功创建连线。工具描述明确写 “allow_cross_shapes: allow a segment to pass through an unrelated shape. Requires user_approved=true - ask the user first”。

对照：路径穿过形状且未传 `allow_cross_shapes` 时会正确拒绝并提示“征得用户同意后传 allow_cross_shapes=true + user_approved=true”——拒绝分支在，放行分支没有校验 `user_approved` 必须为 true。

### 复现
`visio_connect({ action: "connect_styled", from: "a", to: "b", allow_cross_shapes: true })`（路径穿过一个无关形状；不带 user_approved）→ 连线创建成功。

### 期望
`allow_cross_shapes=true` 而 `user_approved` 缺省或 false 时拒绝；schema 描述改为“allow_cross_shapes 与 user_approved 必须同时为 true”。
```

### V2 schema 与实现不一致三处

内部对应：fbmy5fdq9a-0、fbmy5f63sj-0、fbmy5fdq9l-0、fbmy5f63sx-0。

```markdown
### 环境
dsh-visio 1.24.16，dsh 0.3.0-rc.4，Windows。三处按 schema 传参被拒、要按报错改参。

1. **`visio_connect` `connect_styled` 的 `points`**：描述是 “orthogonal waypoints … for a deliberate cross-lane route”，读起来是可选项；实现必填——不带 points 报 “points must include both endpoints and at least 2 points”，补上两端点坐标后成功。建议：不带 points 时默认取两形状相对侧边的中点（与 `connect` 的行为一致），或把“必填、须含两端点”写进描述并在 schema 标 required。
2. **`set_end_direction` 的 `direction`**：enum 为 right/left/up/down/top/bottom（与 `route_style` 共用字段），但该 action 只认 top/bottom/left/right，传 `up` 报 “direction must be top/bottom/left/right”。建议按 action 分别写明取值集，或拆成两个字段。
3. **`visio_view` `guide` 的 `which`**：描述示例 “e.g. "swimlane", "connectors", "colour"”，按示例传 `which="connectors"` 报 “no guide for action connectors”；改传动作名 `connect` 与 `swimlane` 均成功。建议描述示例改为动作名，或在报错里列出可用主题名。
```

### V3 边界静默：page 不存在落 page 1、零尺寸静默回落、dpi 区间未声明且触底仍建议降 dpi

内部对应：fbmy5frv3l-0、fbmy5gazk5-0（前半）。

```markdown
### 环境
dsh-visio 1.24.16，dsh 0.3.0-rc.4，Windows。

1. `visio_draw` `add_shape` 传 `page: 2`（文件只有 1 页）不报错，形状被静默加到 page 1；其它越界（负坐标）至少会被 `audit_full` 标成 ERROR，page 越界完全无痕。期望 page 超出页数时返回 tool error。
2. `visio_draw` `create` 传 `width: 0, height: 0` 不报错，静默回落 11×8.5 默认页。期望要么拒绝，要么在 notice 里说明。
3. `visio_export` 的 dpi 实测有效区间为 [30, 400]（请求 3 → 输出 30 dpi；请求 1000 → 输出 400 dpi），描述只写 “max 400” 未写下限；且当 dpi 已触底 30 仍超 40 Mpx 时，报错文案仍是 “lower dpi or the page size”——此时 “lower dpi” 是无效建议（例：100×100 英寸页含越界形状、导出范围 441×341 英寸，30 dpi 下 135 Mpx > 40 Mpx，无任何 dpi 可行）。期望 schema 标注 30–400；报错在 dpi 已达下限时改为 “page too large even at min dpi 30: shrink the page or remove off-page shapes”。
```

### V4 每次写操作落一个整文件 `.bak`，无上限累积

内部对应：fbmy5fdqb8-0。

```markdown
### 环境
dsh-visio 1.24.16，dsh 0.3.0-rc.4，Windows。

### 现象
`visio_draw` / `visio_connect` 每次写操作都在图纸旁留一个整文件备份。对同一张约 5 KB 的小图在 7 分钟内做约 20 次写操作（add_shape / connect / set_text / move / delete / undo / redo / swimlane…），目录里出现 20 个 `<图名>.vsdx.bak-<时间戳>`；三次并行 add_shape 各落一个（时间戳只差几十毫秒）。一个正经绘图任务下来会堆上百个 .bak。undo / redo 栈已经覆盖了会话内回退。

### 建议（任选其一）
1. 同一会话内合并为一个滚动备份，只保留最近 N 个（如 5 个）；
2. 或把 .bak 收进子目录并在 `visio_view list` 里默认不列；
3. 或提供显式开关（默认关）。
```

### V5 写操作每次返回整页形状列表（输出 O(n)）

内部对应：fbmy5gazk5-0（后半）。

```markdown
### 环境
dsh-visio 1.24.16，dsh 0.3.0-rc.4，Windows。

### 现象
每次 `add_shape` / `set_text` / `set_cell` / `move` 都返回整页全部形状列表：38 个形状时每次返回 40+ 行，30 次连续添加累计输出约 600 行，占上下文且无用。

### 期望
写操作默认只返回受影响的形状 + 总数（如 “已添加 #31，当前 31 形状”），完整列表留给 `visio_view list` / `get_shape`。
```

### V6 validate 对「连线穿过泳道底」重复告警（低优先）

内部对应：fbmy5f63sx-0（后半）。

```markdown
dsh-visio 1.24.16。`validate` / `audit_full` 对「连线穿过泳道底」重复报 WARN ×3（泳道由 swimlane 推到节点之后，被穿过是设计使然）。建议把泳道底排除在 connector-crosses-shape 之外，或合并同线段的重复项。
```

## 报不报、怎么报（待用户）

- 建议顺序：V1（安全闸）→ U1（glob，影响面最大，附复现量具）→ U5 / U3 / U4（子代理与 workflow 三条同源，可并成一条）→ 其余。
- 池内此前标下的 13 条上游 / 社区件与这批稿一一对应（U1 另有量具、U9 / U10 来自编程场整理）；条目状态等用户定后再改。
