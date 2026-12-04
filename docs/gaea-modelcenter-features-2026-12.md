# Herdsman 三块功能（运行中心 / 调用统计 / 生成图片）→ gaea 落位总图（2026-12）

> **本文是索引与落位图，不是细则**。三条线各自的完整契约、字段表、UI 版式、证据行号在：
> - 运行中心：[gaea-runtime-center-implement-2026-12.md](gaea-runtime-center-implement-2026-12.md)
>   （上游 `C:\AI\re\herdsman-0.9.1\docs\herdsman-runtime-center-contract.md` 46 KB + `work\runtime-center.json`）
> - 调用统计：[gaea-usage-stats-implement-2026-12.md](gaea-usage-stats-implement-2026-12.md)
>   （上游 `C:\AI\re\herdsman-0.9.1\docs\herdsman-usage-stats-contract.md` 58.9 KB + `work\stats-metrics.json` + 582 项对账 0 差异）
> - 生成图片：[gaea-image-generation-implement-2026-12.md](gaea-image-generation-implement-2026-12.md)
>   （上游 `C:\AI\re\herdsman-0.9.1\docs\herdsman-image-generation-contract.md` 51 KB + `work\image-params.json` + 一张实测真图）
> - 契约总表与代码差距：[gaea-herdsman-modelcenter-contract-2026-12.md](gaea-herdsman-modelcenter-contract-2026-12.md)、
>   [gaea-herdsman-modelcenter-gap-2026-12.md](gaea-herdsman-modelcenter-gap-2026-12.md)
> - 控制面三通道与 IPC 协议：`C:\AI\re\herdsman-0.9.1\docs\herdsman-ipc-protocol.md`

## 一、先说结论：三块都不是从零建，是在既有骨架上补口径

gaea 已有这三块的**骨架**，缺的是「herdsman 侧真值 + 口径对齐 + 几个静默失效」：

| 功能 | gaea 已有 | 真实缺口 |
|---|---|---|
| 运行中心 | `internal/app/herdsman_lifecycle.go`（CLI 子进程启停，含串行锁/错误提示/进程树清理）、`herdsman_operations.go`（异步操作）、`LocalEngineLifecycle.tsx`（只覆盖 strata/llama/whirl）、`EngineSection.tsx` | **运行时视角完全没有**（15 条 runtime × `installed_versions`）；模型只有 `installed/running` 两态，没有 `port`/`start_time`/`launch_report.args`；安装/卸载/修复**只有 IPC 有**（CLI 无此能力） |
| 调用统计 | `internal/app/herdsman_stats.go`（已解析 `events.jsonl`）、合并层 `gaea_usage_overview.go:68-136`、`StatsSection.tsx`、`RuntimePage.tsx` | 只取 12/26 个字段、**canceled 混进 failed**、均值分母与整除错、**无分位/无时间序列/无 capability 与 error_stage 维度/无 range 过滤**；`os.ReadFile` 每次全量读 42 MB |
| 生成图片 | `ImageGenPage.tsx`（绘梦）、`modelcenter\ImageSection.tsx`、`internal/ai/image_openai.go`、`ImageBackend/ImageModel` | **报文字段名错三个**（见 §四，全部静默失效）、**edits 走 multipart 必 400**、无 `steps/cfg_scale/sampling_method/scheduler/workspace_id`、无 LoRA 与自定义底模 UI |

## 二、信息架构落位（板块 / 页签 / 文件）

| 功能 | 落位 | 说明 |
|---|---|---|
| 运行中心 | **模型中心新增第 4 个页签「运行中心」**（`ModelCenterPage.tsx:44` 的 `TABS` 现为 `模型一览/功能绑定/引擎管理`） | 注意 `ModelCenterPage.tsx:71` 已有一个跳「运行监测」板块的按钮，命名要区分：页签叫「运行中心」，板块叫「运行监测」 |
| 调用统计 | **两处，口径不同**：模型中心 `StatsSection.tsx` 新增「Herdsman 本地遥测」独立区块（B 套：本机全史）；运行监测页 `RuntimePage.tsx` 保持 A 套（gaea 自己发起的调用 + 费用） | **A+B 不可相加**：gaea 调 herdsman 时两边各记一条；交集只在「云端/本地分流」卡，已走二选一分支（`gaea_usage_overview.go:97-113`），该设计保留 |
| 生成图片 | 绘梦板块（`ImageGenPage.tsx`）+ 模型中心 `ImageSection.tsx` 新增「ZImage 底模」启动级区块 | 参考图门控 `refImages>0` 才发 img2img **仍然正确**（对端 `image` 是 binding:required） |

## 三、三块共享的事实（写进代码注释的那种）

1. **控制面三通道**：业务 HTTP `:8080/v1/*`｜Wails RPC `http://wails.localhost/wails/runtime`（**外部不可达，只给桌面 UI**）｜IPC 管道 `\\.\pipe\Herdsman-skill-v1`（外部可达，同 Windows 用户即可，无 token）。`/v1/admin/*` 在 `:16621` token-router，与这三块无关。
2. **IPC 三个坑**：`env.runtime_list` 的 `models_running/health` **恒为空**，真值只在 `env.runtime_status`；`models.stop` **必须 `force:true`**（否则恒 `force_required`）；`models.start` 是**异步**（3 ms 返回 operation，模型不存在也回 `ok:true`，错误藏在 operation 里）。`env.runtime_status{"comfyui"}` 会**挂死**（>180 s），`env.check` 的 `all|system|runtime` >90 s 无响应。
3. **统计口径**：`canceled` 单列（不算 failed）；分位是**线性插值** `pos=(n-1)*q`；均值分母是**字段有值的条数**不是 total；`non_stream = total - stream`（`stream`/`auto_started` 是省略式布尔，只有 true 才写）；bucket 是对 `started_at` 的**绝对截断**（24h→小时桶，7d/30d→**UTC 日桶**），空桶不补。
4. **`total_requests` 封顶 20000（读文件末 20000 行，cap 在过滤之前）** → 近 7 天量超 2 万时 **`range=30d` 与 `7d` 画出来完全一样**。`range` 实测只认 `24h/7d/30d`，其余静默回落 7d。**gaea 自算不要复刻这个封顶**（那是 herdsman 的内存保护，不是业务口径），UI 标「本机全史」。
5. **生成图片的字段名以 herdsman 为准**：`size`（不是 width/height）、`negative_prompt`（不是 negative）、`loras[]`（不是 `lora` 字符串）、`denoising_strength`（不是 denoise），`sampling_method`/`scheduler` 不传就写空串。
6. **状态机 7 态**：未安装 / 已安装未加载 / 启动中 / 运行中 / 停止中（**后端无此态，只前端 busy**）/ 失败 / 需修复。gaea 现有措辞「已安装 · 未运行」可直接沿用。

## 四、已复核的三个静默失效（会被拿去改代码，已独立验证）

| # | 位置 | 现状 | herdsman 实际要求 | 后果 |
|---|---|---|---|---|
| 1 | `internal\ai\types.go:264` | `json:"negative,omitempty"` | `negative_prompt` | 负向提示词**丢弃且不报错** |
| 2 | `internal\ai\types.go:269` | `json:"lora,omitempty"`（逗号分隔字符串） | `loras: [{path, multiplier}]` | LoRA **丢弃且不报错** |
| 3 | `internal\ai\image_openai.go:247-250` | img2img 独立结构体只有 `prompt/image/size` | `denoising_strength` + `mask` + `n` + `loras` | 图生图**强度不可控**；且 `edits` 走 multipart → 对端 `400 EOF`，**编辑链路整体不通** |

另有一条统计口径 bug：`internal\app\gaea_usage_overview.go:56-57` 的 `cloudEngineSet` 只有 `xai/deepseek/glm/opencode-go`，而实盘云端引擎是 **`opencode-zen`**（148 次 / 651 万 token）→ 被算成「本地免费用量」，**「已节省」金额虚高**。

## 五、依赖顺序（为什么不能三块一起动）

1. **先 后端口径（调用统计）**：`canceled` 混进 `failed` 会让成功率系统性偏低；先做 UI 会被误判成「UI 算错」。后端先行后，UI 只是换数据源。
2. **再 运行中心**：它给「调用统计」提供状态旁证（`run_status`/`port`/`last_health_check`），也给「图片」提供"模型是否在跑"的依据；且它引入 IPC 客户端（`internal/herdsman/ipc.go`），是后面所有 herdsman 读接口的地基。
3. **最后 生成图片**：改的是**已有出图链路的报文层**（三条静默失效 + edits 走 JSON），风险最集中，要单独一轮并配真机出图验收。

## 六、路线选型（一句话版）

- **读**（运行时矩阵 / 模型运行态 / 环境体检）→ 走 IPC（毫秒级，且是唯一来源）。
- **写·模型启停** → **保留 CLI 子进程**（`herdsmanOpMu` 串行锁 + `killProcessTree` 已打好补丁；IPC 异步反而要重写超时清理）。
- **写·运行时安装/卸载/修复** → **IPC 唯一**（CLI 没有这些命令）。
- **健康判定** → 现有 `HealthCheck`/`probeOne` 不动，只补一条 `env.check(scope=api)` 里 `device.skill_control=="connected"` 作管道可达信号（HTTP 面分不出"管道被拒"）。

## 七、验收入口

三份细则 doc 各自带验收判据（合计 60+ 条），关键锚点：
- 统计：与 `/v1/model-stats/summary` **逐字段复算全等**（已实测 582/582 项 0 差异，脚本 `C:\AI\re\herdsman-0.9.1\scripts\analyze-usage-stats.py` 可复跑）。
- 运行中心：断开 herdsman 后矩阵降级提示、catalog 自动回落 CLI、页面不白屏。
- 图片：真机出一张图并比对 `history` 新条目（已有一张实测图：512×512、418,946 B、`SHA256 676c4db7…`）。
