# Gaea V5 进度记录

## 2026-12-12 M2.1：造价读链（Go 旁车 + 造价预设 + 板块=预设）

### 已落地

- **`sidecar/` Go 旁车（新）**：MCP stdio 服务 `gaea-cost-sidecar`，把 V4 workcost 工料机数据面挂进 DSH 会话（`mcp__gaea-cost__cost_project`）。`cost_project` 只读七 action（projects/items/summary/quotas/quota/resources/bills）从 V4 `office_cost_tools.go` 逐字移植，重接线 `hubWorkcostStore/costSearcher` → 注入的 `store/searcher`。
- **领域内核拷贝**：`internal/db`（47 版迁移链+`schema_version.go` 旁车新增）、`internal/strutil`（含 embed 数据）、`internal/vecindex`（暂未接线）、`internal/workcost`（30 文件）逐字节拷自 V4，仅机械改导入路径 `gaea-sidecar/internal/X`；同步规矩见 `sidecar/README.md`。V4 仓库只读未动。
- **只读红线**：SQLite `mode=ro` + busy_timeout 5000 + 4 连接；不跑迁移，schema 版本≠47 拒绝服务（迁移由 V4 应用负责）。
- **检索**：`workcost.NewSearcher` 向量依赖全 nil，自然退化关键词路（与 V4 无索引口径一致）；语义检索 M2.x 接入。
- **造价预设 `preset-cost`**（cordis.patch.yml `- insert`）：persona `complete:true` = V4 `officeCostSystemPromptDefault` 迁移 + 顶部 M2.1 工具面说明（只开 cost_project 读口，未开通工具如实告知）+ 中文语言规则；精简插件面（agent-instructions/time-context/pwsh/fs/fs-search/skills/compaction/ask-user/todo/mcp-cost）；`mcp-cost` 行指向 `runtime/bin/gaea-cost-sidecar.exe`，env 显式 `GAEA_COST_DB`，`toolCallTimeoutMs:120000`、`failOnStartupError:true`。
- **preset-model bindings 加 `cost:` 行**（deepseek-chat/high）；`check-patch-yaml.mjs` 扩展校验 preset-cost/mcp-cost/bindings.cost。
- **板块=预设（用户指正后补）**：`BOARD_META` 造价加 `preset:"cost"`；Fork-7 拦截 `injectProps.startSession`（`__gaeaPresetStart`）——workspace 型板块列内「新会话」（官方按钮全部入口）在带 preset 的板块（聊天=chat、造价=cost）改为在板块工作区按 `agentPreset` 建会话并打开，其余透传。方案/文学随 M3/M4 追加。

### 构建与验证（真机全过）

- `go vet`/`go build` → `runtime/bin/gaea-cost-sidecar.exe`；`sidecar/build.mjs` 入验证链。
- stdio 冒烟（`scripts/mcp-smoke.mjs`）：initialize/tools/list/tools/call 全通；真实库读出 9 项目；#22 沿江包1 summary 现算链完整（分部小计+取费链，含税合计 2,903,652.99）；keyword「挖掘机」命中 2 条；伪编码 fail-closed 报「不存在」。
- 宿主激活证据：启动日志 `gaea-cost-sidecar ready db=...Hephaestus.db schema=47`（mcp-cost 行被 DSH 拉起）。
- 预设菜单出现「造价」；新会话宿主日志 `[preset-model] cost -> deepseek-account/deepseek-chat/high`。
- **会话内端到端**：造价预设会话发问，模型真实调用 `mcp__gaea-cost__cost_project`，回复「9 个；第一个 #30 达州市渠县福达利…」与冒烟数据一致。
- `check-patch-yaml.mjs` 通过；重启后 patch 尾部无 dshmarket 回写。
- 对数口径：旁车与 V4 同代码（逐字移植）同库，数值由构造一致；V4 侧可抽验 summary。

### 关键文件

- `sidecar/`（go.mod、main.go、build.mjs、README.md、internal/{db,strutil,vecindex,workcost,costtools}）
- `home/profiles/web/cordis.patch.yml`（preset-cost + bindings.cost）
- `scripts/check-patch-yaml.mjs`、`scripts/fork-sidebar.mjs`（Fork-7 + BOARD_META）、`plugins/gaea-sidebar/lib/client.js`
- `scripts/mcp-smoke.mjs`、`runtime/bin/gaea-cost-sidecar.exe`（构建产物，不入库）

### 已知边界

- 旁车对库只读；写路径（M2.2）开工前需与用户确认写库策略。
- persona 未收录 V4 ModeLine 全文（工具纪律/交付落盘段随 M2.2+ 工具开通逐步并入）；技能（cost-estimation-playbook 等）未移植。
- 语义检索、计量库同步（写）均未接；`gaea-test` 预设保留作回归参照。
- `startSession` 拦截对显式传 workspaceId 的调用不生效（现无此调用方）。

## 2026-12-12 V5.0.1：工作区归属面板（多板块共用）

### 已落地

- 板块工作区表头新增“归属”控件（聊天固定板块不显示），弹出面板集中管理所有工作空间的板块归属。
- 归属模型从 `workspaceId -> 板块`（单选）升级为 `workspaceId -> 板块数组`（多选）：方案与造价等工作空间可同时归入多个板块。
- 存储键仍为 `localStorage['gaea.board-workspaces.v1']`，格式 `{version:2, assignments:{id:[板块,...]}}`；读取兼容 v1 单板块字符串并自动升级。
- 面板交互（按用户要求从平铺 pill 改为下拉多选）：每行一个下拉触发按钮，显示当前归属板块（顿号联排，未归属显示“选择板块”）；点开为 listbox 多选菜单（勾选框 + “已归属”标记），勾选后菜单保持打开可连续勾选，菜单尾有“全部移除”；表头按钮带未归属计数徽标。
- 自动归属规则同步收紧：仅在目标工作空间尚无任何板块归属时才自动写入（标题种子、新建工作空间、活动会话三处），不再覆盖手工多选归属。
- 工作空间树过滤改为 `.includes(board)`，多板块归属的工作空间在所有归属板块的工作区列均可见。

### 构建与验证

- `node --check scripts/fork-sidebar.mjs`、`node plugins/gaea-sidebar/build.mjs`、`node --check plugins/gaea-sidebar/lib/client.js`、`node scripts/check-patch-yaml.mjs` 通过。
- v1→v2 迁移逻辑单测通过：字符串→数组、数组直通、非法值丢弃、空数据返回 `{}`。
- 实机证据（V5 web 3094，内置浏览器）：编程板块表头「归属」打开面板；每行下拉触发按钮正常（造价行显示“造价、方案”）；listbox 勾选「编程」后触发按钮实时变为“编程、造价、方案”，菜单保持打开；localStorage 落盘 `{version:2, assignments:{...["造价","方案","编程"]}}`；编程板块工作区树即时出现「造价」行；点击面板外部整个面板与下拉一并关闭。v1 数据升级后已有归属（编程/方案/文学/聊天）无损。

### 关键文件

- `scripts\fork-sidebar.mjs`（`GaeaRailWrap` 模板：`__gaeaLoadAssignments` / `__gaeaSaveAssignments` / `toggleAssignment` / `boardsOf` / 归属面板）
- `plugins\gaea-sidebar\lib\client.js`（构建产物）

## 2026-12-12 V5.0.1：左侧导航与工作空间

### 主工作区迁移

- 用户拍板：后续 V5 开发主工作区为 `C:\AI\Gaea`。
- V4 固定保留在 `C:\AI\wubigrok`；V4 装机位 `C:\AI\gaea-app` 与编程隔离栈 `C:\AI\dsh` 不变。
- V5 独立仓库分支 `V5.0.1`，远端 `v4-origin/V5.0.1`。
- 迁移详情：`docs/workspace-migration-2026-12-12.md`。

### 后续修正与远端

- `c923092`：官方工作区列顶部显示当前板块名称；工作区列内重复的用户/设置入口移除，只保留左侧导轨底部入口。
- V5 根仓库新增远端 `v4-origin=https://github.com/wubitianxuan55-cell/wubigork`。
- 从 `V5.0.1` 新建并推送同名独立分支，不覆盖 V4 `main`；HTTPS 推送使用 HTTP/1.1 以避开本机当前 HTTP/2 连接重置。

### 已落地

- `gaea-sidebar` 正式壳改为 56px Gaea 板块轨加官方 `SidebarRoot`。
- 轨道补齐聊天、编程、造价、方案、文学、绘梦、模型中心、首页与 DSH 工具入口，加入选中态、侧标、键盘焦点和 reduced-motion 降级。
- 聊天固定 `default-workspace`，隐藏新增工作空间入口，保留官方会话栏。
- 编程、造价、方案、文学使用各自独立的工作空间集合；大量已有、导入或新创建工作空间可同时存在。
- 工作空间归属改为 `workspaceId -> 板块` 持久映射，不再依赖目录名。新工作空间自动归入当前板块；选择已有未归属工作空间时按活动会话自动归档。
- 官方工作区侧栏只显示当前板块归属行和对应会话；其他板块行不显示。模型中心、绘梦、首页不显示工作空间列。
- `gaea-cost` 退役内部 260px 会话列，只保留板块内容；会话统一回到官方工作区栏。
- `gaea-sidebar/build.mjs` 改为委托 `scripts/fork-sidebar.mjs`，避免旧 spike 覆盖正式 bundle。
- profile 禁用 `ui-sidebar` 与重复品牌槽的 `dsh-logo-swap`；`dshmarket` 回写风险已记入规则。

### 实机证据

- 编程板块可见 `wuyuyang`、`wubigrok`、`编程` 三个独立工作空间；`wuyuyang` 在其他板块不显示。
- 聊天显示固定“默认工作区”和会话栏，“添加工作区”按钮隐藏。
- 造价、方案、文学、编程均保留官方工作区搜索、添加、分组和会话行操作。
- 模型中心进入后第二列收起。
- 1440、1024 宽屏正常；760 宽自动收成 56px 轨道。
- `node --check`、插件重建和 `node scripts/check-patch-yaml.mjs` 通过。

### 关键文件

- `scripts\fork-sidebar.mjs`
- `plugins\gaea-sidebar\lib\client.js`
- `plugins\gaea-sidebar\build.mjs`
- `plugins\gaea-cost\lib\client.js`
- `home\profiles\web\cordis.patch.yml`
- `docs\gaea-v5-m0-evidence-2026-12-12.md`

### 已知边界

- 工作空间归属存浏览器 `localStorage`，属于当前 V5 origin；不是 DSH 官方快照字段。
- 现有官方 workspace 行通过数据快照加显示过滤限定板块，官方数据与动作模型不改。
- 当前只发源码分支/源码包；V5 桌面安装包尚未进入本版交付。
