# trajectoryui — vendored dsh-client-ui-trajectory（上游轨迹视图）for gaea

两板的「轨迹」tab 渲染上游 DSH 官方轨迹视图（事件账本 + 时间轴 Overview + 记录检查器），
替换 2026-11 起的手写模仿版 `TrajectoryView.tsx`（2026-12-07 删除）。数据源是
**原始日志条目分页**（不经 fold 折叠——折叠会丢工具 schema/重试/流式 delta/无损文本），
由前端直译成上游 `SessionEvent` 流，喂给 vendored 的对话引擎。

## 布局

- `vendor/` — 上游字节级拷贝（TS 带 `// @ts-nocheck` 头），四个根：
  - `ui-trajectory/src` — 轨迹视图 + 8 个会话事件定义 + 快照 builder + watch-tool-result
  - `ui-conversation/src/client/{conversation,contract}` — 对话视图引擎（装配器/
    位置索引/注册表；UI 侧 input/skeleton/queue 不取）
  - `store/src` — zustand vanilla+immer 快照 store 引擎
  - `util-values/src` — PartialArguments 流式参数解析 + WeakMapWithValues 等
  写入者 `scripts/sync-dsh-trajectory.mjs`（git archive 按 tag 抽取，**不动
  harness 克隆的 checkout**）。出处 + 逐文件 sha256 在 `vendor/UPSTREAM.json`。
  当前钉：`dsh-v0.2.3-alpha.4`（commit da0d9842，2026-12-07 sync）。
- `shim/` — `@deepseek-ai/*` 模块替换面（类型桩 + 上游运行时函数忠实拷贝）。
  `uiRendererModule.ts` 带 `useSyncExternalStoreWithSelector` 移植（上游
  `ui-renderer/bind.ts` 的选择器桥；gaea 未装 use-sync-external-store 包）。
  `primitives.tsx` 对轨迹视图单独接官方
  `@deepseek-ai/dsh-client-ui-primitives@0.2.3-alpha.4`：工具栏图标、Tooltip、
  JSON 树、文件图标与剪贴板都走上游源码；`DshIconSprite` 补齐 DSH 壳原本注入的
  产品图标 sprite。Markdown 与代码块保留 gaea 的 GFM/KaTeX 依赖，但结构与字号
  按同一版 DSH primitives 对齐。
- `adapter/` — 手写接缝：
  - `events.ts` — **唯一形状翻译点**：有状态直译器 `TrajectoryTranslator`
    （LogEntry[] → SessionEvent[]，小数 seq 合成事件）。
  - `feed.ts` — `SessionEventSource` 契约的 gaea 实现（`TrajectoryFeed`）。
  - `host.ts` — shim ctx 装配 + vendored `apply()` 真身执行 + 视图 props 合成。
- `mount/` — `TrajectoryMount`（板无关；板 Switch 注入取数器）。视图按会话×语言重挂载；
  `trajectory-view-shim.css` 保持上游 0.5px 线宽，颜色映射到 gaea 的
  hairline/soft/strong/max 四级语义线令牌；所有面层继续读 gaea surface 令牌，
  不硬编码白/黑底色。
- `testing/mockLog.ts` — 浏览器开发 mock（`?mock=1`）的两板共用数据源。

## 数据流

```
Go trajectory.PageEvents（分页）                  前端
  尾窗：按「非增量条目」计页宽（800/页，可放大到 12000）  → feed.open()     → 整窗直译 → replace
  增量：AfterIndex=上次末下标+1，同一直译器续译        → feed.catchUp()  → append
  更旧：页宽 +800 后整窗重建                          → feed.loadOlder()
```

- 页宽按非增量条目计：真实日志 97% 是流式增量（`reasoning`/`text`），按行数取尾窗
  几乎全是增量、取不到完整的轮与步。页内把连续同类增量合并成一条、与前一请求头
  逐字节相同的 `system`/`tools` 换成 `systemSame`/`toolsSame` 标记（64 工具时每个
  请求头约 200KB）。
- 轮/步号是日志绝对值：页带 `turnBase`/`stepBase`/`turnOpen`（页首之前的边界计数），
  翻更旧/增量时同一轮身份不变。游标是日志下标（真实日志有重复 seq）。
- `feed.tick(running)` 是唯一推进入口（Switch 的 useLiveReload 回调）：运行边沿
  （静止↔运行）整窗重建；运行中增量追平；静止态幂等收尾（孤儿轮补 `interrupted`
  + `session/end-seed`）。取数失败记入 `feed.state.error`，mount 显示错误条，
  下个 tick 自动重试。
- 首开在途：`feed` 新建起报 `opening`，host 映射成上游会话 `openState='loading'`——
  上游表格没有它会提前初始化滚动位置，数据到达后停在顶部（症状=换会话后账本落在
  第 1 轮）。首开成功/失败即清除，整窗重建与「加载更旧」不报。

## 数据合同（LogEntry kind → 上游事件）

| gaea 日志 kind | 上游事件 | 备注 |
| --- | --- | --- |
| `turn_started` / `turn_done` | `turn/start` / `turn/end{reason}` | err 含 `context canceled` → `aborted(user)`（gaea `abortedErr` 同口径），否则 `error{message}` |
| `request_header` | `system/message`（首次/变化时）+ `step/start`（新步时）+ `request/header` | 走上游 `inspectSystemPrompt`/`inspectRequestPrompt` 原生路径；tools[].schema → `{name, description, parameters}` 进 callSchemas；provider/model 进 `config` |
| `user_message` | `user/message` | 写端口序是 user_message 先于 turn_started 落盘且同 seq——恒延迟到 `turn/start` 之后 |
| `reasoning` / `text` / `assistant_delta` | `assistant/live-chunk` | 流式部分文本 + 首 token 时刻（日志时间戳 1 秒分辨率） |
| `message` / `assistant_message` | `assistant/message` | **工具调用并入本消息的 tool-call 块**（上游布局的工具行锚点；没有块的结果会被当孤儿并进第 1 轮）；`stream` 压缩记录；`usage` 是消息字段 |
| `usage` | 并入 `assistant/message.usage` | **互斥桶**：`promptTokens − cacheHitTokens` 进 `inputTokens`，命中进 `cacheReadTokens`；日志不记缓存写入 |
| `tool_dispatch` + `tool_result` | `tool/call` + `tool/result` | args 原文；output 无损；`parentId` 已知的调用挂父调用树（`tool/ptc-dispatch-start`/`tool/ptc-dispatch`，带 `rootCallId`） |
| `approval_request/resolved`、`ask_request/resolved` | 合成 tool 调用对（名 approval/ask） | 完整问答/裁决 JSON 进检查器 |
| `subagent_message` | `tool/ptc-dispatch`（subagent 子调用挂父 task） | 父调用不在窗口内时降级成上下文行 |
| `notice` | `user/message`（`source.kind='notice'`） | 上下文行 |
| `compaction_started` / `compaction_done` | `compaction/start` / `summary`+`end` | 回合内 `turn=N`，轮间 `turn=null` |
| `retrying` | `llm/retry` | 上游口径：重试在**同一步内**——其后的请求头不收步、不另起 `step/start` |
| `system_message` | `system/message` | 旧格式迁移条目 |
| `approval_auto` | 不映射 | 见「已记录偏差」 |
| `steer` / `phase` | 不传输 | Go 分页直接略去 |

## 已记录偏差 / 降级

- **approval_auto 不单独成行**：真实语料 9483 条全部是 headless 模式的 gate 放行
  （每次特权调用一条），单独成行只会把账本翻倍；被放行的调用本身已作为工具行可见。
  需要审计自动放行记录时用别的入口（原有折叠投影不受影响）。
- **zustand 版本**：gaea 用 5.0.15（上游 ~4.5.7）。vendored store 只用稳定子集。
- **推送改事件驱动增量**：DSH 服务端推流；gaea 侧 useLiveReload 事件（运行中 1.2s
  节流）驱动 `feed.tick` → 增量 `append`（引擎原生增量路径），不再全量重放。
- **live tool-result watcher 不可用**：需要 DSH Gateway 通道；host 的 remote 桩让
  流立即结束，视图按窗口里已存的结果渲染（gaea 的结果整份随事件进窗口）。
- **模型名**：日志的 `request_header` 只有 provider 没有 model，`source.model` 省略
  （视图不显示「模型」行）。
- **时间分辨率**：日志 ts 是整秒，TTFT/时长/吞吐量都是秒级近似。
- **图片**：语料里的 user_message 只有文本；`fetchImageB64` 接缝保留但无数据路径。
- **jsdom 测试边界**：虚拟表在 jsdom 量不到高度。mount 测试覆盖非虚拟化面 + 行内容
  （小会话不触发虚拟化），折叠结果由 snapshot 测试直接断言快照；真实布局靠真机走查。

## 同步

```
node scripts/sync-dsh-trajectory.mjs [--tag dsh-v0.2.3-alpha.4]
cd frontend && ./node_modules/.bin/tsc -p tsconfig.trajectoryui.json
```

换 tag 后核对脚本尾部的「外部依赖清单」报告：新 `@deepseek-ai/*` 缺口要同时补
`vite.config.ts` SHIM_ALIAS、`tsconfig.app.json` + `tsconfig.trajectoryui.json`
两处 paths、shim 文件。

## 接线清单（全仓共 6 处）

1. `vite.config.ts` SHIM_ALIAS（对象 alias 是前缀匹配，**长键必须在 root 键之前**）
2. `tsconfig.app.json` paths（主程序）
3. `tsconfig.trajectoryui.json` paths + include（vendor 边界检查）
4. `frontend/package.json` deps（@deepseek-ai/dsh-client-ui-primitives、clsx、
   @tanstack/react-virtual、diff、immer、zustand）
5. 两板 `App.tsx` 挂 `TrajectorySwitch`（tab id `trajectory` 不变）
6. 桥面四件套（Go 绑定 + mappings + core + spaceBindings + mock）——
   `GaeaTrajectoryEvents`/`WenxueTrajectoryEvents`，签名
   `(sessionPath string, query trajectory.EventsQuery)`；改签名后依次跑
   `go run ./scripts/gen_bindings`（门面）、`-legacy-ts`、`-signatures-ts`（三段互斥，
   各跑一次），`wails build` 再生 wailsjs。
