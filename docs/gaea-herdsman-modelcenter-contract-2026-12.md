# Herdsman v0.9.1 契约 → gaea 模型中心消费方案（2026-12）

> **2026-12-05 第二轮更新（先读这段）**：本轮把控制面彻底拆开了，本文 §三/§五/C 档里
> "HTTP 侧加载卸载未取证"的判断已被**否证**——Herdsman 有**三条互不相通的通道**：
> ①业务面 `127.0.0.1:8080/v1/*`（OpenAI 兼容，只给已装模型与推理）；
> ②**Wails RPC** `POST 127.0.0.1:8080/wails/runtime`（桌面 UI 的模型全生命周期，`methodID` 烘死）；
> ③**IPC 命名管道** `\\.\pipe\Herdsman-skill-v1`（CLI/外部 agent 的 25 条操作，自定界 JSON、
> DACL 仅限同 Windows 用户）；④运维面 `/v1/admin/*` 在 **`127.0.0.1:16621`（token-router 侧车）**，
> 与 herdsman 无关。`/v1/herdsman/{preload,unload}` 在三条通道里都不存在。
> 代码侧精确改造清单见 `docs\gaea-herdsman-modelcenter-gap-2026-12.md`。

> 上游取证与全部证据：`C:\AI\re\herdsman-0.9.1\`（`README.md` 入口、
> `docs\herdsman-0.9.1-reverse.md` 全量逆向、`docs\herdsman-ipc-protocol.md` IPC 协议规范、
> `data\herdsman-contract-0.9.1.json` 机器可读契约、
> `data\herdsman-catalog-0.9.1.json` 106 条目录蒸馏）。
> 本文只讲**模型中心该怎么消费这套契约、现有代码哪里对不上、按什么顺序改**。

## 一、一句话结论

Herdsman 的 HTTP 面（`/v1/models` 等）只暴露**已装模型 + 运行状态**，
真正的"模型库 + 生命周期 + 真启动参数"在 **CLI 控制面**
（`herdsman.exe skill models {list,status,start,stop}`，RPC 打运行中的桌面进程）。
模型中心现在三条链各拿一半：`modelengine.fetchModels` 拿 HTTP 列表、
`app.HerdsmanModelCatalog` 拿 CLI 目录、`internal/herdsman.HealthCheck` 拿自造能力判定
——**三者词表不统一**，产生了 3 个可复现的判型/判活缺陷（见 §三）。

## 二、事实源分层（每层给什么，别混用）

| 层 | 入口 | 给什么 | 不给什么 |
|---|---|---|---|
| HTTP 列表 | `GET /v1/models` | 已装模型 12 条：`id/object/created/owned_by/status(running\|stopped)` | 可下载目录、`type`、`capabilities`、量化、大小 |
| HTTP 详情 | `GET /v1/models/{id}` | 同上字段 | **本地权重类模型 `status` 恒空串**（不可用于状态判定） |
| HTTP 遥测 | `GET /v1/model-stats/summary` | 聚合成功率/延迟分位/时间序列；`?model=` 有效 | `total_requests` 封顶 20000；`range` 只认 `7d/30d` |
| CLI 目录 | `herdsman.exe skill models list --json` | **106 条全量模型**：`type/runtime/capabilities/installed/running/run_status/quantization/parameter_count/file_size/source_type` | 启动参数细节 |
| CLI 模型卡 | `herdsman.exe skill models status --model X --json` | 模型卡 + `runtime_info.{port,context_size,launch_report.args,last_health_check}` + `scenarios/tags/meta` | 批量（需逐个查） |
| CLI 生命周期 | `skill models start/stop/download/uninstall` | 显式加载/卸载/安装（可覆盖 `--llamacpp-json`） | — |
| 数据文件 | `launch_records\<model>.json` | 每次启动尝试：`options`(77 键)、`port`、`status`、`error_message`、`app_version` | 实时状态（历史） |
| 数据文件 | `model_stats\events.jsonl` | 逐请求 26 字段：`capability/status/error_type/error_stage/tokens/ttft/auto_started` | 聚合（需自己算） |
| 路由上游 | `token-router` `GET /v1/models`（16621，Bearer） | 模型卡级元数据：`context_window/input_modalities/supported_reasoning_levels/...` | herdsman 自身条目 |

实测的关键关系：**`/v1/models` 的 12 条 == 目录里 `installed=true` 的 12 条**；
`running` 7 条里含 3 个云 stub 与 1 个路由别名。

## 三、现有代码对不上的三处（可复现）

### 3.1 `herdsman-hybrid` 被判成"没有聊天模型" → `Healthy=false`

[internal/herdsman/health.go:135](internal/herdsman/health.go#L135) 的结论是
`Healthy = PortOpen && APIReachable && Capabilities["chat"]`；
`chat` 只能由 [:209 ClassifyModelCapability](internal/herdsman/health.go#L209) 的关键词给出
（`qwen/llama/gemma/hermes`）。`herdsman-hybrid` 一个都不含 → `chat=false`。
而它正是本机唯一常驻的聊天路由（`skill models status --model herdsman-hybrid` 报
`run_status=running`，上游 `token-router` 的 `/health` 为 `ok`）。
**现状**：H0-2 健康检查会对"其实能用"的机器报"未发现可用 聊天 模型"。

### 3.2 视频 stub 被判成 `llm` → 出现在聊天模型下拉里

[internal/modelengine/engine_models.go:229 ClassifyModelKind](internal/modelengine/engine_models.go#L229)
关键词表无视频判据，`ark-seedance` / `minimax-h3` / `videogen-stub` 全部落到兜底 `llm`。
目录里它们是 `type=video-generation`、`runtime=videogen-cloud`、`capabilities=[text-to-video]`
（`minimax-h3-local` 是本地 `aidaptiv-dit`）。
**现状**：模型中心把三个视频模型当聊天模型展示，选中必然失败；
事件流里它们**从未产生过任何请求**（`events.jsonl` 零记录）——这也是"running 不等于可用"的最强反例。

### 3.3 判活只发"自定义小请求"，放着现成的 `last_health_check` 不用

[internal/modelengine/health_probe.go:53](internal/modelengine/health_probe.go#L53) 用
`localProbeTimeout=15s` 对在跑的向量/精排模型各发一次真实请求（这一设计是 2026-11-27
`bge-m3` 静默失效 20 小时换来的，必须保留）。但同一份真机数据里，CLI
`skill models status --model X` 直接给 `runtime_info.last_health_check` 与 `run_status`，
且 HTTP `model-stats` 给成功率——**两处都是零业务成本的旁证**，现在都没用上。

## 四、词表映射（模型中心应采用的单一真相）

### 4.1 herdsman `type` → gaea `kind`

| herdsman `type`（目录实测条数） | gaea kind | 备注 |
|---|---|---|
| `text-generation`(46)、`multimodal`(27) | `llm` | 现有关键词命中 |
| `embedding`(3) | `embedding` | `bge*`/`*embedding*` |
| `reranking`(3) | `rerank` | `rerank` 判定须先于 embedding |
| `ocr`(2) | `ocr` | `paddleocr`/`ocr`/`mineru` |
| `asr`(8) | `stt` | `sherpa`/`whisper`/`zipformer`/`asr`/`funasr` |
| `tts`(9) | `tts` | 含 `edge-tts`/`qwen3-tts-*`/`voxcpm2` |
| `image-generation`(1) | `image` | `zimage-turbo` 同时承担 image-to-image / image-edit |
| **`video-generation`(4)** | **无（现判 `llm`）** | 需新增 kind 或明确"非聊天" |
| **`media-retrieval`(2)** | **无** | `media-onnx`（镜头检测/视频分段） |
| **`audio-generation`(1)** | **无** | `ace-step-1.5-turbo`（text-to-music） |

### 4.2 herdsman `capabilities` 词表（目录实测 19 个）

`agent-work`(47)、`text-to-speech`(9)、`speech-to-text`(8)、`transcription`(8)、
`text-to-video`(4)、`translation`(3)、`ocr`(2)、`image-to-text`(2)、`image-to-video`(2)、
`voice-clone`(2)、`audio-generation`、`text-to-music`、`image-embedding`、`text-embedding`、
`document-parse`、`shot-detection`、`video-segmentation`、`text-to-image`、`image-to-image`。

> 结论：**能力判型优先用目录的 `type`/`capabilities`，关键词表只做兜底**。
> 关键词表永远追不上 106 条目录的增生（`minimax-h3-local`、`ace-step-1.5-turbo` 这类名字不会命中任何旧词）。

## 五、改动建议（三档）

### A 档：立即可做（不动词表结构、不改前端契约）

1. **`internal/herdsman` 补路由别名判型**：`ClassifyModelCapability` 增 `hybrid`/`router`/`auto`
   → `chat`；同时把视频/媒体类（`seedance`/`minimax-h*`/`videogen`/`*-stub`）显式判为"非 chat"
   并在 `Summary` 里说明"该模型为视频/占位，不参与聊天"。目标：`Healthy` 不再误报。
2. **`modelengine` 对 herdsman 引擎补"非聊天过滤"**：`fetchModels` 对 `EngineHerdsman`
   过滤 `seedance|minimax-h|videogen` 的 stub（或统一标注 `Kind="video"` 但**不进聊天下拉**）。
   判定依据优先取 `app.HerdsmanModelCatalog` 的 `type`（已解析 CLI 目录），关键词兜底。
3. **巡检加"成功率"旁证**：`probeOne` 里对 herdsman 追加
   `GET /v1/model-stats/summary?model=<id>&range=7d`，当 `total_requests ≥ 50` 且
   `success_requests/total_requests < 0.5` 时把"近期成功率偏低（xx%）"写进 `Status.Error`
   （连通性仍为 true，不触发故障转移）——这是比"发一次小请求"更早发现 `bge-m3` 那种
   "连通但大量 5xx"的形态。
4. **文档化超时口径**：`localProbeTimeout=15s` 与实测冷启动（embeddings 3.9 s / rerank 3.4 s）
   对齐，别再往下压；`stopped` 是正常态。

### B 档：需拍板（会动前端/路由/成本口径）

1. **是否引入 `video` / `media` / `music` 三类 kind**：目录里共 7 条（视频 4、媒体检索 2、音乐 1）。
   需要同步：聊天下拉过滤、`engine_builtin_type_test` 的 kind 白名单、成本估算（本地恒 0）、
   前端图标/分组。
2. **模型中心是否暴露"加载/卸载"按钮**（走 CLI `skill models start/stop --wait`）：
   收益是能主动让位显存（当前只有冷启动/自动卸载）；成本是新增一种"N 秒长事务"交互与失败态。
3. **是否消费 `token-router` 的模型卡元数据**（`context_window`、`input_modalities`、
   `supported_reasoning_levels`）：这是目前唯一能填"上下文 262144 / 支持图片输入 / 推理档位"的事实源；
   代价是多一个本地依赖（16621）与其 Bearer key 管理。

### C 档：后续（依赖本轮未取证的缺口）

> **2026-12-05 第二轮已结清前两条**（结论与原猜测不同，以上面 §0 的三条通道为准）。
> 详细取证：`C:\AI\re\herdsman-0.9.1\docs\herdsman-ipc-protocol.md`、
> `work\frontend-lifecycle-contract.md`、`work\route-truth-table.md`；
> 代码侧改造清单：`docs\gaea-herdsman-modelcenter-gap-2026-12.md`。

- ~~HTTP 侧加载/卸载真实形态（`/v1/herdsman/{preload,unload}`）~~ **已否证**：这两个路径在 `:8080`
  和 IPC 词表里都不存在（IPC 回 `unknown_operation`）。真正的生命周期控制面有两条且都不是 REST：
  **桌面 UI 走 Wails RPC**（`POST /wails/runtime`，`methodID` 3091929735 起 / 2448655591 停）、
  **外部进程走命名管道** `\\.\pipe\Herdsman-skill-v1`（`models.start/stop/list/status` …，25 条操作）。
  → 模型中心"不依赖 exe 路径做生命周期控制"是**可做的**，路径是 IPC（同 Windows 用户即可，无需 token）。
- ~~`/v1/admin/*` 未取证~~ **已定位**：不在 `:8080`，在 `127.0.0.1:16621`（另一进程 `token-router.exe`）；
  前端契约完整 14 条（`/health`、`/v1/admin/{status,stats,stats/timeline,setup,agents,wsl,auth-keys,restart}`）。
  → 这是"混合路由/网关"的运维面，**与模型生命周期无关**，不并入模型中心。
- 仍开放：`herdsman-hybrid` 的单请求路由可见性（实际落到 edge 还是 cloud）——`events.jsonl` 的
  `variant_id` 可能是线索，需 cloud 上游在场时复测。

## 六、消费口径骨架（照抄即可）

```go
// 模型中心：目录判型（优先目录事实，关键词兜底）
func KindFromCatalog(m CatalogModel) string {
    switch m.Type {
    case "text-generation", "multimodal":
        return "llm"
    case "embedding":
        return "embedding"
    case "reranking":
        return "rerank"
    case "ocr":
        return "ocr"
    case "asr":
        return "stt"
    case "tts":
        return "tts"
    case "image-generation":
        return "image"
    case "video-generation", "media-retrieval", "audio-generation":
        return "non-chat" // B 档拍板前：显式排除出聊天路由
    }
    return ClassifyModelKind("herdsman", m.Name) // 兜底
}

// 健康判据：三层，从便宜到贵
// 1) 端口 + GET /api/version 2xx            → 进程活着
// 2) GET /v1/models 2xx + 目标能力模型存在    → 网关与清单可用（status 只作展示）
// 3) 该能力模型真实小请求（15s）或 model-stats 成功率 → 真可用
//
// 注意：
//   - stopped ≠ 故障，首请求冷启动 3~6s
//   - GET /v1/models/{id} 的 status 对本地权重模型恒空串，只能信列表
//   - total_requests 封顶 20000，只算比例不算总量
//   - rerank 的 relevance_score 是裸 logit（可为负），阈值不能按 0..1 设
```

## 七、验收清单（真机可跑）

1. `herdsman.exe skill models list --json` → 106 条，`installed=12`，`running=7`。
2. `GET /v1/models` → 12 条，与目录 `installed=true` 集合逐条相等。
3. `GET /api/version` → `v0.9.1-0-g568a5b81`；`GET /health` → **404**（别再加 /health 探测）。
4. `POST /v1/embeddings {"model":"bge-m3","input":"x"}` → 200，冷启动 3~6 s，响应含 `usage.prompt_tokens`。
5. `POST /v1/rerank` → `results[].relevance_score` 可为负（实测 5.76 / -9.30）。
6. `GET /v1/model-stats/summary?range=90d` → 回落 `range=7d`；`total_requests ≤ 20000`。
7. 修完 3.1 后：`herdsman-hybrid` 在 `HerdsmanHealth` 里计入 `chat`，`Healthy=true`（端口+API 正常时）。
8. 修完 3.2 后：`ark-seedance`/`minimax-h3`/`videogen-stub` 不出现在聊天可选模型里。

## 八、数据落盘约定

原始数据全部在 `C:\AI\re\herdsman-0.9.1\`（不进仓库、不进 git）：
`evidence\http\`（45 条 GET + 24 条 POST 探面原文）、`evidence\data\`（config/registry/manifest/
launch_record 样本/events 首末行/sqlite DDL/CLI help+catalog+status 原文/进程端口快照/exe SHA256）、
`work\`（7 份可重生成分析）、`data\`（两份成品契约）。
本仓库只放本文件与消费口径代码。
