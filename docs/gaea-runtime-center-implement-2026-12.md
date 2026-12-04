# gaea「运行中心」实现方案（2026-12）

> 数据来源：`C:\AI\re\herdsman-0.9.1\docs\herdsman-runtime-center-contract.md`（契约与 UI 结构）
> 机器可读：`C:\AI\re\herdsman-0.9.1\work\runtime-center.json`
> 只读原则：本文只出落点清单与验收判据，**不含任何代码改动**。

---

## 0. 先说结论（对着现有实现给缺口，不从零设计）

gaea 现在有**模型视角**（CLI catalog：`installed` / `running` 两个布尔）和**服务视角**（`HealthCheck` 端口+API+能力归类），**没有运行时视角、没有单模型运行态、没有运行时安装/修复**。

「运行中心」在 gaea 的落点 = **给已有三件套补一层数据源 + 一个新 tab**，不是新开一个页面：

| 档 | 缺口 | 现实现 | 落点 |
|---|---|---|---|
| **① 运行时矩阵** | 完全没有。gaea 全仓 `runtime_info` / `install_status` / `installed_versions` / `env.runtime*` **零命中** | — | 新增 `internal/app/herdsman_runtime.go` + 「引擎管理」tab 顶部一张运行时矩阵 |
| **② 模型运行态** | 只有 CLI catalog 的 `installed`/`running`；模型卡 162 字段只用了个位数；没有 `port` / `launch_report.args` / `start_time` / `options` | `herdsman_catalog.go`（CLI `skill models list`）+ `HerdsmanCatalogModel` 结构 | 扩 `HerdsmanCatalogModel`（或加 `RuntimeDetail` 子结构），前端 `HerdsmanCatalogSection` 加"运行态"列/抽屉 |
| **③ 启停/安装/修复** | 启停有（CLI 子进程）；**安装运行时/卸载运行时/环境修复：gaea 完全没有** | `internal/app/herdsman_lifecycle.go`（`HerdsmanModelStart/Stop/Download/Uninstall`） | 新增 IPC 客户端 + 动作层；保留 CLI 作兜底（见 §3 路线选型） |

---

## 1. 三档缺口的现状证据（行号）

### 1.1 gaea 已有（不要重做）

| 能力 | 文件:行 | 机制 |
|---|---|---|
| 模型启停/下载/卸载 | `internal/app/herdsman_lifecycle.go:312`（Start，`--wait`，20 min）、`:326`（Stop，`--force`，3 min）、`:340`（Download，60 min）、`:354`（Uninstall，5 min） | `herdsman.exe skill models …` 子进程 |
| 串行化 | `herdsman_lifecycle.go:30` `herdsmanOpMu sync.Mutex`（注释：herdsman `local_concurrency=1`） | 进程内互斥 |
| CLI 错误归一 | `herdsman_lifecycle.go:46` `herdsmanEnvelopeError`（error 字符串/对象两态）、`:73` `herdsmanErrorHint`（含"Herdsman 以管理员运行 → 普通权限 gaea 连不上管道"的定向提示） | — |
| 超时清树 | `herdsman_lifecycle.go:86` `killProcessTree`（`taskkill /T /F`）、`:117` `runHerdsmanCLI`（不用 CommandContext，超时杀整树） | — |
| 目录 106 条 | `internal/app/herdsman_catalog.go:182` `HerdsmanModelCatalog()`；结构 `:21` `HerdsmanCatalogModel`（`Installed`/`Running`/`Status`/`RunStatus`，**无 port/start_time/options/launch_report**） | CLI `skill models list --json` |
| 最近异步操作 | `internal/app/herdsman_operations.go:74`（读 `skill-operations.json`，最多 20 条） | 文件 |
| 服务健康 | `internal/app/gaea_herdsman_health.go:17` → `internal/herdsman/health.go:90` `HealthCheck`（端口拨号 → `GET {base}/v1/models` → 能力归类；`modelUsable` 认 `Status==""` 或 `running`） | HTTP |
| 引擎探活 | `internal/modelengine/health_probe.go:146` `probeOne`（2xx=Connected，连续失败计数） | HTTP |
| 环境/契约探测 | `internal/app/gaea_herdsman_probe.go:18`（config.yaml/CLI/HTTP/launch_records 一次性探测） | 文件+HTTP |
| 前端：模型中心 3 tab | `frontend/src/pages/ModelCenterPage.tsx:44-47`（`models` 模型一览 / `bind` 功能绑定 / `engine` 引擎管理） | — |
| 前端：引擎管理 | `frontend/src/pages/modelcenter/EngineSection.tsx`（11 KB）、`EngineCard.tsx`（12 KB）、`LocalEngineLifecycle.tsx:164`（"引擎运行中" / "引擎已停止"，只覆盖 strata/llama/whirl 三个 gaea 自管引擎） | — |
| 前端：herdsman 目录 | `HerdsmanCatalogSection.tsx:23-25`（筛选项 已安装/运行中/未安装）、`:329-330` **三态文案 `运行中` / `已安装 · 未运行` / `未安装`**，tone `ok`/`warn`/`neutral` | — |

### 1.2 三档缺口具体缺什么

| 缺口 | 缺的字段/能力 | 数据在哪（本轮已取证） |
|---|---|---|
| ① 运行时矩阵 | 15 条运行时 × {`version`, `installed_versions[]`, `latest_version`, `install_status`, `backend`, `vendor`, `running`, `health`}；每条运行时的 `models_running[]` | IPC `env.runtime_list`（list 的 `models_running`/`health` 是空值，必须逐条 `env.runtime_status`） |
| ② 模型运行态 | `port`、`start_time`、`last_health_check`、`context_size`、`options{}`、`launch_report.args[]`、`install_path`、`recommended_kv_quant` | IPC `models.status` → `.model.runtime_info`（**注意在 `.model` 下**） |
| ③ 运行时安装/修复 | `runtime_install(runtime, variant_id)`、`runtime_uninstall(runtime)`、`runtime_cancel_install(runtime)`、`env.repair(issues, apply)`、`env.check(scope)` | IPC 独有；Wails 侧对应 `Mt(802477258)` / `Mt(1520008064)` / `Mt(119437102)`，外部不可达 |

---

## 2. UI 版式（与 herdsman 对齐，但用 gaea 的措辞）

### 2.1 落位建议：**新增 1 个 tab，不新增页面**

`ModelCenterPage.tsx:44` 的 `TABS` 现在 3 项。建议**扩成 4 项**，新 tab `runtime`「运行中心」排在「引擎管理」之后：

```ts
// ModelCenterPage.tsx:44 TABS 追加（示意，不改代码）
{ key: 'runtime', icon: <MonitorOutlined />, label: '运行中心' }
```

理由：
- herdsman 自己是「标题栏挂件 + 对话框」，gaea 没有标题栏挂件的宿主，对话框同样不自然；
- gaea 的模型中心已经是 tab 布局，运行中心的三块内容（运行时矩阵 / 模型运行态 / 环境健康）正好对应 tab 内三段；
- `ModelCenterPage.tsx:71` 已有一个「运行监测」按钮（`emitFrontendEvent(NAVIGATE, {page:'runtime'})`）—— **注意**：那个 `runtime` 是 gaea 自己的运行监测页，与本 tab 不是一回事，命名上要避开（本 tab 用 `引擎运行时` 或 `Runtime`，避免同页两个"运行"）。

### 2.2 版式（三段式，对齐 herdsman 的 overview/models/environment）

```
┌ 运行中心 ────────────────────────────────────────────────────────────┐
│ KPI 条（4 卡，横排 grid）                                              │
│ [运行时 8/15 已装] [模型 12 已装 / 8 运行] [运行环境 正常|建议|异常] [需修复 2] │
├──────────────────────────────────────────────────────────────────────┤
│ §A 运行时矩阵（表格，15 行）                                           │
│ 运行时 | 后端 | 版本(生效) | 已装版本数 | 最新版 | 状态 | 在服务模型 | 操作 │
├──────────────────────────────────────────────────────────────────────┤
│ §B 模型运行态（表格，默认只列已装的 12 行；可切"全部 106"）              │
│ 模型 | 类型 | 运行时 | 状态 | 端口 | 启动时间 | 健康检查 | ctx | 操作     │
│ 行展开 → launch_report.args 全文 + options 键值表（只读代码块）          │
├──────────────────────────────────────────────────────────────────────┤
│ §C 环境健康（分组列表 errors/warnings/information + 重新检测/一键修复）  │
└──────────────────────────────────────────────────────────────────────┘
```

**控件清单（控件 → 动作 → 后端）**

| 区域 | 控件 | 动作 | 后端（首选 IPC / 兜底 CLI） |
|---|---|---|---|
| KPI | （只读） | — | 来自 A/B/C 的派生值 |
| A 矩阵 | 行内「安装/更新」 | 确认后安装 variant | `env.runtime_install{runtime,variant_id}` / — |
| A 矩阵 | 行内「卸载」 | 二次确认（"依赖该组件的模型将无法启动"） | `env.runtime_uninstall{runtime}` / — |
| A 矩阵 | 行内「刷新」 | 单条刷新 | `env.runtime_status{runtime}` / — |
| A 矩阵 | 顶栏「全部刷新」 | 全量刷（**必须 per-runtime 8 s 超时 + 跳过 comfyui**） | `env.runtime_list` + N×`env.runtime_status` |
| B 表格 | 行内「启动」 | 长事务：提交后轮询 | `models.start{model}` + `operations.status{id}` / `herdsman.exe skill models start --model X --wait` |
| B 表格 | 行内「停止」 | 二次确认，**必须 force** | `models.stop{model,force:true}` / `… stop --force` |
| B 表格 | 行内「启动参数」 | 展开抽屉 | 同 `models.status` 的 `launch_report.args` / `HerdsmanLaunchPresets()`（已有） |
| B 表格 | 筛选（已装/运行中/未安装） | 本地过滤 | 沿用 `HerdsmanCatalogSection` 现有筛选项 |
| C 环境 | 「重新检测」 | 重跑体检 | `env.check{scope}`（**只用 api/models/work**） / — |
| C 环境 | 「一键修复」 | 只对 `repair=automatic` 的 check | `env.repair{issues:[id…], apply:true}` / — |

**明确不要做的**
- 不在 gaea 里做 herdsman 的「屏幕监控」「工作运行时（ffmpeg/git/node/pnpm/python/uv）安装」——后者是 `env.check(scope=work)` 的一部分，只做**只读展示**。
- 不做运行时配置读写（`hpn/gpn/Cpn/Spn/_pn`），那是系统设置页的活，且外部只能靠 Wails（不可达）。
- 不做 `runtime_cancel_install`：本轮实测该类调用风险高（非法入参下服务端挂死），且没有"取消"的真实使用场景。

---

## 3. 路线选型：CLI 子进程 vs IPC 管道

| 维度 | CLI 子进程（现状） | IPC 管道（本轮打通） | 判据 |
|---|---|---|---|
| 单次开销 | 每次几百 ms + 进程启动 + Wails 初始化 | 毫秒级（`models.list` 10 ms / `runtime_list` 28 ms） | **IPC 胜** |
| 数据粒度 | `skill models list` 给 14 字段（无 port / 无 launch_report / 无 options） | `models.status` 给整张卡 + `runtime_info` + `launch_report.args` | **IPC 胜（这是②档唯一来源）** |
| 运行时视角 | **CLI 没有 `skill runtimes …` 子命令**（只有 `env.runtime_*` 在 IPC 上） | 15 条全字段 | **IPC 唯一** |
| 安装/修复 | CLI 无 | `runtime_install/uninstall`、`env.repair` | **IPC 唯一** |
| 长事务 | 天然同步 `--wait`，gaea 现有超时/清树逻辑齐全（`runHerdsmanCLI`） | 异步 operation + 自己实现轮询；进程杀不掉（无子进程可控） | **CLI 更省心** |
| 错误文案 | 结构化（`herdsmanEnvelopeError` 两态兼容）+ 定向 hint | `{code,message}`；`force_required`/`not_found` 语义清晰 | 平手 |
| 并发/串行 | `herdsmanOpMu` 串行 + 进程级隔离 | 需自己保证（herdsman `local_concurrency=1`） | 平手（都要串行） |
| 前置条件 | 需要 `herdsman.exe` 路径（`herdsmanExePath`，支持 `HERDSMAN_EXE`） | 需要**同 Windows 用户**（DACL `D:P(A;;GA;;;OW)`）；herdsman 以管理员跑、gaea 普通权限 → `Access is denied` | **CLI 更鲁棒** |
| 版本漂移 | CLI 参数可能变 | 管道名 `Herdsman-skill-v1` 带协议版本，大版本变 `-v2` 就连不上 | 都要做自检+降级 |

**结论（建议的混合路线）**：

1. **读**（① 运行时矩阵、② 模型运行态）→ **走 IPC**，CLI 兜底。判定顺序：管道可连 → IPC；否则 → CLI catalog（此时②降级为"只有 installed/running"）。
2. **写·模型启停** → **保留 CLI**（`herdsmanOpMu` + `killProcessTree` 已经是打过补丁的实现，异步 IPC 反而要重写超时与清理）；IPC `models.start/stop` 作为"CLI 不可用时的第二选择"。
3. **写·运行时安装/卸载/修复** → **IPC 唯一**（CLI 没有），必须：二次确认 + 串行 + 硬超时 + 失败提示原文。
4. **健康** → 维持 `HealthCheck`（HTTP 端口/API/能力）+ 新增 IPC `env.check(scope=api)` 的 `skill_control:"connected"` 作为**管道自身可达性**信号（比 `GET /v1/models` 更准：能区分"HTTP 活着但管道被拒"这种 gaea 特有的坑，参考 `herdsmanErrorHint` 里那条管理员权限注释）。

### 3.1 与现有 `HealthCheck` / `probeOne` 的分工（明确边界，避免重复探活）

| 关注点 | 归属 | 理由 |
|---|---|---|
| herdsman **服务活着吗**（端口 + `/v1/models` 2xx） | `internal/herdsman/health.go:90` `HealthCheck`（现状保留） | 已有、有测试、`modelUsable` 语义已定 |
| **能力链是否就绪**（chat/embedding/…） | `HealthCheck`（现状保留） | 依赖 `classifyModelKind` |
| **IPC 管道是否可达** | 新增：`env.check{scope:"api"}` → `report.checks[0].device.skill_control=="connected"` | 只有 IPC 能给；HTTP 探活分不出"管道被拒" |
| 引擎 http 探活 | `internal/modelengine/health_probe.go:146` `probeOne`（**不动**） | 它是 models 路由层的连通性，与运行时无关 |
| **运行时安装态/版本** | 新增 `herdsman_runtime.go` | `HealthCheck` 完全没有运行时概念 |
| **单模型运行态（port/args/options）** | 新增 `herdsman_runtime.go`（`models.status`） | catalog 的 `Running` 只是布尔 |
| **环境体检明细** | 新增（`env.check`），`gaea_herdsman_probe.go` 保持"数据契约探测"不动 | 一个探"契约形态"，一个探"环境健康"，别混 |

**别做的事**：不要让 `probeOne` 去拨 herdsman 的模型端口（`port` 是动态的、每次启动变），也不要拿 `port>0` 当健康信号 —— 用 `models.status` 的 `run_status`。

---

## 4. 落点清单（新增/改造，逐条一句话）

### 4.1 后端 · 新增（3 个文件）

| # | 文件 | 内容 |
|---|---|---|
| 1 | `internal/herdsman/ipc.go` | IPC 管道客户端：自定界 JSON 信封（`version/request_id/operation/input`）、一连接一请求、1 MiB 读、`\n` 收尾、错误码枚举（`operation_failed`/`not_found`/`force_required`/`confirmation_required`）、**per-call 超时**与操作白名单。 |
| 2 | `internal/herdsman/runtime.go` | 契约结构体 + 解析：`RuntimeInfo{runtime,vendor,backend,enabled,installed,install_status,installed_versions[],latest_version,version,running,models_running[],health}`、`ModelRuntimeInfo{run_status,install_status,start_time,last_health_check,port,context_size,options,launch_report{args,values}}`、`EnvReport{run_id,checked_at,status,checks[],automatic_repair_count}`、`Operation{id,kind,model,status,stage,progress,error,completed_at}`；**注意 `runtime_info` 在 `.model.runtime_info`**。 |
| 3 | `internal/app/herdsman_runtime.go` | App 层四个入口：`HerdsmanRuntimeMatrix()`（list + 逐条 status，跳过 comfyui 之类挂起项）、`HerdsmanModelRuntime(model)`（`models.status`）、`HerdsmanEnvReport(scope)`（`env.check`）、`HerdsmanRuntimeInstall/Uninstall/Repair`（写，二次确认由前端做）；每入口都走"IPC 优先、CLI/HTTP 兜底"的降级链。 |

### 4.2 后端 · 改造（4 处）

| # | 文件:位置 | 改什么 |
|---|---|---|
| 4 | `internal/app/herdsman_catalog.go:21` `HerdsmanCatalogModel` | 追加 `Port int` / `StartTime string` / `LastHealthCheck string` / `LaunchArgs []string` / `Options map[string]any`（`omitempty`），来源改为"IPC `models.list` + 按需 `models.status`"，CLI 解析保留为兜底分支。 |
| 5 | `internal/app/herdsman_catalog.go:182` `HerdsmanModelCatalog()` | 抽一层 `catalogSource()`：IPC 可用→IPC，否则→现有 CLI；返回值结构不变（前端零改）。 |
| 6 | `internal/app/bindings_model.go:39-48` | 新增 4 个 Wails 绑定：`HerdsmanRuntimeMatrix`、`HerdsmanModelRuntime`、`HerdsmanEnvReport`、`HerdsmanRuntimeAction`（或拆 3 个动作方法，便于前端禁用态精确）。 |
| 7 | `internal/app/herdsman_lifecycle.go:30` `herdsmanOpMu` | `HerdsmanRuntimeInstall/Uninstall` 必须**共用同一把锁**（herdsman 侧 `local_concurrency=1`），并在注释里补"IPC 写操作同样受此限"。 |

### 4.3 前端 · 改造（4 处）+ 新增（3 个）

| # | 文件 | 改什么 |
|---|---|---|
| 8 | `frontend/src/pages/ModelCenterPage.tsx:44` | `TABS` 追加 `{key:'runtime', label:'运行中心'}`；`:71` 那个「运行监测」按钮文案与路由保持不变（避免与 gaea 自身运行监测页混淆）。 |
| 9 | `frontend/src/pages/modelcenter/context.ts` / `useModelCenterBundle.ts` | 把运行时矩阵与运行态两块数据挂进现有 Context（与 42 个 useState 同层，别另起全局 store）。 |
| 10 | `frontend/src/pages/modelcenter/HerdsmanCatalogSection.tsx:329-330` | 三态文案扩展为七态（见 §5 映射），并加"端口"列；行展开显示 `launch_report.args`。 |
| 11 | `frontend/src/pages/modelcenter/EngineSection.tsx` | 顶部插入「运行时矩阵」表格（15 行，与 `LocalEngineLifecycle` 的三个 gaea 自管引擎并列但分组不同，标题写"Herdsman 推理运行时"）。 |
| 12 | **新增** `frontend/src/pages/modelcenter/RuntimeCenterSection.tsx` | 三段式容器（KPI / 矩阵 / 运行态 / 环境健康），对应 §2.2 版式。 |
| 13 | **新增** `frontend/src/pages/modelcenter/RuntimeMatrixTable.tsx` | 运行时矩阵表 + 行内动作（装/卸/刷新）。 |
| 14 | **新增** `frontend/src/pages/modelcenter/EnvHealthPanel.tsx` | 环境健康分组列表 + 重检/一键修复 + 前后端 `repair` 状态机（`idle/running/success/failed`）。 |

### 4.4 文档/测试（建议同批做）

| # | 文件 | 内容 |
|---|---|---|
| 15 | `internal/herdsman/ipc.go` 顶部注释块（契约摘要：管道名/信封/25 条操作白名单/同用户约束/挂起清单），权威细节引用 `C:\AI\re\herdsman-0.9.1\docs\herdsman-ipc-protocol.md` 与 `C:\AI\re\herdsman-0.9.1\docs\herdsman-runtime-center-contract.md` |
| 16 | `internal/herdsman/ipc_test.go`（新增） | 用录制的真实响应（`evidence/runtime-center/*.json`）做解析测试：15 条 runtime_list、`.model.runtime_info` 嵌套、operation 三态（queued/failed/completed） |
| 17 | `internal/app/herdsman_runtime_test.go`（新增） | 降级链测试：IPC 不可用 → 回退 CLI catalog；`comfyui` 超时被跳过；`force_required` 文案透出 |

**合计：新增 8 个文件 + 改造 9 处**（后端 3 新增 / 4 改造；前端 3 新增 / 4 改造；文档测试 3 新增）。

---

## 5. 状态矩阵（映射到 gaea 现有三态措辞）

保留 `HerdsmanCatalogSection.tsx:329-330` 的三档 tone/text 作为**主标签**，七态作为**副标签（hint）**，这样不破坏现有视觉与测试：

| herdsman 真值 | 主标签（gaea 现有） | tone | 副标签（新增） | 可操作 |
|---|---|---|---|---|
| `installed=false && status=uninstalled` | **未安装** | neutral | — | 安装（`models.download`） |
| `installed=true && run_status=stopped` | **已安装 · 未运行** | warn | 空闲（Idle） | 启动 / 卸载 |
| operation `queued|running` 或 `run_status∈{starting,loading,initializing,recovering}` | **启动中**（新增主标签） | warn | 阶段（`stage`）+ 进度（`progress`%） | 禁用启动 |
| `run_status=running` 且 `port>0` | **运行中** | ok | `:port` | 停止（force）/ 看启动参数 |
| `run_status=running` 且 `port==0` 且 `source_type=cloud` | **运行中（云端）** | ok | 无本地进程 | 无（不可停本地） |
| 停止请求进行中（本地 busy，后端无此态） | **停止中**（前端本地态） | warn | — | 禁用；超时读 `run_status` 复核 |
| `status=error` 或 `run_status=failed` 或 operation `failed` | **异常** | danger | `operation.error` / `check.detail` | 重试启动 / 环境页修复 |
| `status=repair_required` 或 运行时 `version != latest_version` 或 `install_status=error` | **需修复**（新增主标签） | danger | 具体原因（版本/文件校验） | 重下 / 运行时重装 / `env.repair` |

补充：`status=downloading|installing|updating` → **下载中 / 安装中**（warn，带进度条）；运行时 `health=busy` → **建议项**（warn）。

---

## 6. 实现顺序（5 步，每步可独立验收）

| 步 | 内容 | 产出 | 验收 |
|---|---|---|---|
| S1 | `internal/herdsman/ipc.go` + `runtime.go` + 录制回放测试 | IPC 客户端可读 `env.runtime_list` / `models.status` / `env.check` | 单测跑通 15 条 + 12 条；`comfyui` 超时不阻塞（8 s 内返回并标记 skip） |
| S2 | `herdsman_runtime.go` 三个读入口 + 绑定 | `HerdsmanRuntimeMatrix` 返回 15 条、`HerdsmanModelRuntime` 返回 `port/args/options` | 手工对比 herdsman 前端同一时刻的值（端口/start_time 一致） |
| S3 | 前端 `RuntimeCenterSection` + 矩阵表 + 运行态表（只读） | 新 tab 可看 | 15 行矩阵、12 行运行态、端口列有值、展开能看到 `launch_report.args` |
| S4 | 写动作：模型启停（沿用 CLI）+ 运行时安装/卸载（IPC）+ `env.repair` | 动作按钮 + 二次确认 + 串行锁 | 启停一次可逆往返、前后 catalog 零差异；安装/卸载只在隔离机验；`env.repair` 只对 `automatic` 项 |
| S5 | 环境健康面板 + 降级链 + 文档 | `EnvHealthPanel` + `internal/herdsman/ipc.go` 顶部契约注释块 | 断开 herdsman 后：矩阵降级为"不可用"提示、catalog 自动回退 CLI、页面不白屏 |

---

## 7. 验收判据（可执行）

1. **运行时矩阵**：新 tab 显示 **15 行**，列 = {运行时, 后端, 生效版本, 已装版本数, 最新版, 状态, 在服务模型, 操作}；`llama.cpp` 行显示"8 个已装版本 / 生效 `llama-b10837-…`"、"在服务模型 3 个"。
2. **模型运行态**：已装 12 行；`bge-m3` 行显示 `运行中 · :39775`，展开后 `launch_report.args` 含 `--ctx-size 1024 --embedding`；`sherpa-…` 行显示 `已安装 · 未运行`。
3. **云端模型不误判**：`edge-tts` / `ark-seedance` / `minimax-h3` / `videogen-stub` / `herdsman-hybrid` 显示"运行中（云端）"，**不显示端口、不给停止按钮**。
4. **`context_size` 不当作实际 ctx**：`herdsman-hybrid` 的 262144 只做配置展示，不当"运行时上下文"用（契约 §2.5）。
5. **挂起防护**：把 `comfyui` 放回扫描列表，整表刷新仍在 10 s 内完成，该行状态显示"不可用（超时）"。
6. **写操作安全**：模型停止请求**必带 force**（否则 herdsman 回 `force_required`，前端要能透出原文）；运行时卸载必须二次确认且文案含"依赖该组件的模型将无法启动"。
7. **降级链**：停掉 herdsman 桌面端 → 矩阵区显示"Herdsman 未运行/管道不可达"，模型一览仍通过 CLI 兜底（或明确提示 CLI 也不可用），页面无未捕获异常。
8. **不与既有探活重复**：`/api/health` 仍只反映 gaea 自身；`HealthCheck` / `probeOne` 行为零变化（跑 `go test ./internal/herdsman/... ./internal/modelengine/...` 全绿）。

---

## 8. 坑位速查（实现时最容易踩的 8 条）

1. `models.status` 的 `runtime_info` 在 **`.model.runtime_info`**，不在顶层。
2. `env.runtime_list` 的 `models_running` / `health` **恒为空**，真值只在 `env.runtime_status`。
3. `models.stop` **必须 `force:true`**，否则恒 `force_required`（且在校验模型是否存在之前）。
4. `models.start` 对不存在的模型也回 `ok:true`，错误在 `operation.status=failed` 的 `error` 里 —— 不能只看 start 返回。
5. `operations.status` 的字段名是 **`id`**（`operation`/`operation_id`/`op_id`/`task_id` 全部无效）。
6. `env.check` 只用 `scope=api|models|work`；`all|system|runtime` >90 s 无响应。
7. `env.runtime_status{comfyui}` 会**挂起**（无响应、连接不关），必须有 per-call 超时 + 跳过清单。
8. `port` 每次启动动态变（`bge-m3` 39775 / `bge-reranker` 47163 / `qwen3-embedding` 20261 / `zimage-turbo` 51247），**不要缓存 port 做健康判断**，每次读 `models.status`。
