# gaea 模型中心 × Herdsman v0.9.1 —— 差距核验与改造清单（2026-12）

> **本文性质**：只读调研产物。本轮**未改任何代码**（除本文件）。所有断言都可指到 `文件:行号`
> 或数据集里的具体 JSON 字段；查不到的写 `unknown`。
> **代码基线**：`C:\AI\wubigrok` @ `cbb86ca0`（工作树有与本任务无关的未提交改动，未触碰）。
> **上游事实源**：`C:\AI\re\herdsman-0.9.1\`（`README.md`、`docs\herdsman-0.9.1-reverse.md`、
> `data\herdsman-contract-0.9.1.json`、`data\herdsman-catalog-0.9.1.json`（106 条）、
> `evidence\data\status-all-installed.json`（12 条真机模型卡原文，本轮新增）、
> `work\model-card-summary.json`、`work\model-card-fields.json`（162 字段）、
> `work\events-capability-models.json`、`work\launch-latest-per-model.csv`）。
> **上一轮消费方案**：`docs\gaea-herdsman-modelcenter-contract-2026-12.md`（A/B/C 三档）。
> 本文把它 A 档落成**可执行最小改动集**，并核验其事实、修正其三处结论、补齐"模型卡字段缺口"。
> **本轮混淆矩阵复跑程序**：`C:\AI\re\herdsman-0.9.1\work\classify-confusion\main.go`
> （函数体逐字复制自仓库源码，只读运行，不落仓库；§6 有复跑命令）。

---

## 一、核验结论

### 1.1 上一轮 8 条验收清单 × 现状

| # | 上轮验收项 | 现状 | 证据（文件:行 / 数据字段） |
|---|---|---|---|
| 1 | CLI 目录 106 条、`installed=12`、`running=7` | **已漂移**：106/12 成立，`running` 现值 **8** | `data\herdsman-catalog-0.9.1.json` → `total:106, installed:12, running:7`（12-04 早些时候）；`evidence\data\status-all-installed.json` 逐条 `result.run_status` 统计 = running 8 / stopped 4；差异模型是 `qwen3-embedding-4b`（目录 stopped → 现 running）。**结论：`running` 数是随时间变的状态量，不得写成常量断言** |
| 2 | `GET /v1/models` 12 条 == 目录 `installed=true` 12 条 | **仍成立** | `evidence\http\v1-models.full.json` 的 12 个 id 与 `status-all-installed.json` 的 12 个 key 逐条相等（`Qwen3.6-…-whirlfix2 / ark-seedance / bge-m3 / bge-reranker-v2-m3 / edge-tts / herdsman-hybrid / minimax-h3 / qwen3-embedding-4b / qwen3-reranker-4b / sherpa-onnx-streaming-zipformer-zh-14m / videogen-stub / zimage-turbo`） |
| 3 | 探活用 `/api/version`；`/health` 是 404，别再加 | **仍成立，且代码已合规** | [internal/herdsman/health.go:176-194](internal/herdsman/health.go#L176-L194) `pingModelsAPI` 只 GET `{base}/models`；[internal/herdsman/probe.go:213-220](internal/herdsman/probe.go#L213-L220) 数据契约只查目录/文件；全仓无 `/health` 探测（`grep -rn "/health" internal/herdsman` 零命中） |
| 4 | 冷启动 3~6 s，调用方超时 ≥15 s | **仍成立** | [internal/modelengine/health_probe.go:53](internal/modelengine/health_probe.go#L53) `localProbeTimeout = 15 * time.Second`；[:147-150](internal/modelengine/health_probe.go#L147-L150) 预算 `8s + 2×15s`；实测 3.9 s（embeddings）/3.4 s（rerank）见 `data\herdsman-contract-0.9.1.json` → `status_semantics.stopped` |
| 5 | rerank `relevance_score` 是裸 logit（可为负），不能按 0..1 判 | **已规避（代码本来就对，且主动防退化）** | [internal/gaea/retrieval/rerank.go:94-95](internal/gaea/retrieval/rerank.go#L94-L95)「得分可能为负（cross-encoder logits），**仅用于排序**」，无阈值；[internal/gaea/mnemo/search.go:35](internal/gaea/mnemo/search.go#L35) `MinRerank` 注释「bge-reranker-v2-m3 的原始 logit，0 = 五五开；期望条目最低 1.6，负例最高 −5.45」、[:52](internal/gaea/mnemo/search.go#L52) 默认 `0`、[:86-87](internal/gaea/mnemo/search.go#L86-L87) 只在「未设」时补默认（负值 `-3` 合法），[:326](internal/gaea/mnemo/search.go#L326) 是 logit 刻度阈值；[:408-417](internal/gaea/mnemo/search.go#L408-L417) `saneRerankScale` 还会把"非 logit 刻度"（真机 `qwen3-reranker-4b` 给 `1e-13`）判为退化、改走融合名次 |
| 6 | `model-stats` 只认 `7d/30d`；`total_requests` 封顶 20000 | **未消费（既没踩坑也没用上）** | 全仓 `grep -n "/model-stats\|total_requests"` **0 命中** —— 即 `GET /v1/model-stats/summary` 从未被调用（仅有的 `herdsman-model-stats` 是 [herdsman_stats.go:64/180/184](internal/app/herdsman_stats.go#L61-L64) 的数据源标签字符串，指本地 `events.jsonl` 文件，不是该端点）→ 门槛与封顶规则无从违反，但 P1-1 的"成功率旁证"因此完全缺失 |
| 7 | 修完 3.1 后 `herdsman-hybrid` 计入 `chat`、`Healthy=true` | **未修**；且**根因判定要改**（见 1.2-①） | [internal/herdsman/health.go:135](internal/herdsman/health.go#L135) `Healthy = PortOpen && APIReachable && Capabilities["chat"]`；`chat` 只能来自 [:209-232](internal/herdsman/health.go#L209-L232) 的关键词表，其 `mt`/`qwen` 分支顺序见 §2.5 |
| 8 | 修完 3.2 后 3 个视频 stub 不出现在聊天可选模型里 | **未修，且危害已实际发生**（不是理论风险） | 真机快照 running 8 条里含 3 个 `type=video-generation`（`ark-seedance`/`minimax-h3`/`videogen-stub`）；按现判型，[internal/modelengine/engine_models.go:132](internal/modelengine/engine_models.go#L132) 给它们 `Kind="llm"` → [internal/app/gaea_ui_meta.go:143](internal/app/gaea_ui_meta.go#L143) `if mdl.Kind != "llm" { continue }` 放行 → 聊天下拉/LLM 分区/运行时页都会出现它们（实测口径见 §2.3：运行中现判 `llm` 共 **4** 条，其中 **3** 条是视频 stub） |

### 1.2 上一轮 doc 需要修正的三处事实（以本轮真机快照为准）

**① `herdsman-hybrid` 不是"无类型"，它是 `type=multimodal` → 根因是"取源错误"，不是"关键词缺失"。**

- `data\herdsman-catalog-0.9.1.json` → `herdsman-hybrid`: `type=multimodal`, `capabilities=[]`, `runtime=openai-compatible`；
  `evidence\data\status-all-installed.json` → `herdsman-hybrid`: `type=multimodal`, `scenarios=["chat","summary","work"]`,
  `parameters={"base_url":"http://127.0.0.1:16621/v1","context_size":262144,"hybrid":true,"import_mode":"external_ref","import_source":"openai-compatible","model_id":"auto","supports_image_input":true}`。
- 按契约 §4.1 的映射 `multimodal → llm`，它**本来就能正确判型**。它之所以 `chat=false`，是因为
  gaea 的判定链**根本不读目录 type**：`/v1/models` 只给 `id/status`（`modelsListResponse`，
  [engine_models.go:48-54](internal/modelengine/engine_models.go#L48-L54)），`fetchModels` 只拿名字喂关键词表
  （[:132](internal/modelengine/engine_models.go#L132)），`HerdsmanHealth` 又把 `Kind` 折回能力键时把 `llm` 抹成空串
  （[gaea_herdsman_health.go:46-60](internal/app/gaea_herdsman_health.go#L46-L60) 的 `modelKindToCapability`），
  最终落回 [health.go:209](internal/herdsman/health.go#L209) 的关键词表，`herdsman-hybrid` 一个关键词都不含。
- **修法定性**：补 `hybrid|router|auto` 关键词只是**止血**；**取源**（目录 `type` 作主源、关键词兜底）才是修法。
  本文 P0-1/P0-2 按"取源"写，P0-3 把关键词表的 5 个硬伤单独列出（它仍是 CLI 不可用时的唯一兜底）。

**② `runtime_info.port` 对 llama.cpp 模型是真值，模型卡可直接给监听端口。**

`evidence\data\status-all-installed.json`：`bge-m3 → port 39775`、`bge-reranker-v2-m3 → port 47163`、
`qwen3-embedding-4b → port 20261`；stopped 的 4 条 `port=0`（运行时没起来）。
→ 用途：模型卡展示"当前监听端口"；模型中心若要做**旁路直连**（绕过 8080 网关、按模型直打各 llama-server），
事实源就在这里。**注意 `port` 只在 `run_status=running` 时可信**（stopped 恒 0，不能当"端口号未知"以外的含义）。

**③ `launch_report.args` 在 status 里**不是**空的——只是统计口径把它算成了 0。**

`work\model-card-fields.json` 里 `result.model.runtime_info.launch_report.args` 记为 `{"types":["list"],"count":0}`，
看着像"没有 args"；但 `bge-m3` 的原文有 **26 个 token 的真命令行**：
`["--jinja","-m","C:\\ProgramData\\herdsman\\mapping\\b3bdd444-…\\bge-m3-Q4_K_M.gguf","--port","39775","-fa","off",
"--batch-size","1024","--ubatch-size","1024","--ctx-size","1024","--embedding","--cache-ram","0","--load-mode","none",
"-np","1","--cache-type-k","f16","--cache-type-v","f16","--cache-reuse","256"]`（`bge-reranker-v2-m3` 28 token）。
所以上一轮"status 给真命令行"的结论**成立**，但要补两条限定：
- 只有 **llama.cpp 运行档**有 args（3 条：bge-m3 / bge-reranker / qwen3-embedding；其余 9 条 args 为空）；
- `work\model-card-fields.json` 的 `count` 是"标量样例计数"，**不能用它判字段是否存在**（本轮据此差点误判）。

**顺带两条新事实（会影响判型与模型卡设计）**：
- `status` 里 `capabilities` 对**本地权重模型与 hybrid 是空的**（`bge-m3`/`herdsman-hybrid`/35B 均为 `[]`，
  只有云/stub 类有 `text-to-video`/`text-to-speech`）。→ **判型不能依赖 status.capabilities**；
  应依赖 `type`（恒有）+ `scenarios`（`chat`/`embedding`/`retrieval`/`video`…）+ `parameters`（`supports_image_input` 等）。
- `meta.hash_mismatch = true` 只出现在 **`bge-m3`** 一条（`manifest_validation_reason` 写明 gguf 期望/实际 sha256 不一致），
  而 `bge-m3` 正是 7d 成功率 **16.1%** 那个模型。→ 现成的"活着但坏了"旁证（P1-1 可白拿）。

### 1.3 模型中心当前的基础设施盘点（改动前的"现有件"）

| 件 | 位置 | 现状事实 |
|---|---|---|
| 引擎模型卡字段集 | [internal/modelengine/engine.go:124-152](internal/modelengine/engine.go#L124-L152) `ModelInfo` | `id/owned_by/status/kind/name/alias_of/context_length/max_output/price_in/price_out/currency/unit/free/caps/price_note/points_in/points_cached/points_out/points_peak`。**herdsman 引擎实际只有 `id/status/kind` 三个字段有值**——`context_length` 等全靠 `enrichCatalogMeta`（[catalog_models.go:247-249](internal/modelengine/catalog_models.go#L247-L249)），而内嵌目录 `model_catalog.json` 只有 `deepseek`/`xai` 两个 key（**无 herdsman**） |
| 模型库卡字段集（CLI 目录） | [internal/app/herdsman_catalog.go:21-42](internal/app/herdsman_catalog.go#L21-L42) `HerdsmanCatalogModel` | `name/display_name/type/runtime/inference_engines/capabilities/installed/running/status/run_status/quantization/parameter_count/active_parameters/is_moe/file_size/variants/hint`，源 = `herdsman.exe skill models list --json`（[:182-215](internal/app/herdsman_catalog.go#L182-L215)），25 s 超时（[:177-179](internal/app/herdsman_catalog.go#L177-L179)），**无缓存** |
| CLI 目录怎么取 | [internal/app/herdsman_catalog.go:149-174](internal/app/herdsman_catalog.go#L149-L174) `herdsmanExePath` | `HERDSMAN_EXE` → `%ProgramFiles%\starwave\Herdsman\herdsman.exe` → PATH；**纯子进程**（[herdsman_lifecycle.go:117](internal/app/herdsman_lifecycle.go#L117) `runHerdsmanCLI`） |
| CLI 目录被谁用 | [gaea_schedule.go:121-146](internal/app/gaea_schedule.go#L121-L146) keep-warm、[:196-213](internal/app/gaea_schedule.go#L196-L213) 自动预载、前端模型库 tab | **只消费 `Running`/`Installed`，`Type`/`Capabilities` 从未回流到 `modelengine`**（`HerdsmanCatalogModel` 仅出现在 app 包；`modelengine` 侧的两个 `*CatalogModels`——`glmCatalogModels`/`managedCatalogModels`——分别服务 GLM 静态目录与 llama/strata 档位，与 herdsman CLI 目录无关） |
| 模型卡（status/162 字段） | `work\model-card-fields.json` | **模型中心 0 消费**（见 §4） |
| `Kind` 白名单（后端） | 无显式白名单常量；语义集合在 [engine_models.go:223](internal/modelengine/engine_models.go#L223) 注释与各 `== "llm"` 消费者 | 消费点：[:132](internal/modelengine/engine_models.go#L132)、[engine_crud.go:90](internal/modelengine/engine_crud.go#L90)、[health_probe.go:416](internal/modelengine/health_probe.go#L416)、[gaea_ui_meta.go:143](internal/app/gaea_ui_meta.go#L143)、[gaea_vision.go:114](internal/app/gaea_vision.go#L114)、[gaea_route_suggestions.go:104-114](internal/app/gaea_route_suggestions.go#L104-L114) |
| `Kind` 白名单（前端） | [frontend/src/pages/modelcenter/utils.tsx:40](frontend/src/pages/modelcenter/utils.tsx#L40) `type ModelKind = 'llm'\|'tts'\|'stt'\|'image'\|'embedding'\|'rerank'\|'ocr'\|'vision'` | **无 `video`/`media`/`music`**；另有一份**重复关键词表**在 [:42-51](frontend/src/pages/modelcenter/utils.tsx#L42-L51) `classifyModel`，`kindOf`（[:195](frontend/src/pages/modelcenter/utils.tsx#L195)）在后端 `kind` 为空时才用它 → **第二处双源** |
| 本地=0 成本口径 | [internal/modelengine/modelprice.go:109-126](internal/modelengine/modelprice.go#L109-L126) | `if BuiltinEngineTypeOf(engineID).IsLocal() { return modelPrice{} }`；`IsLocal()` 见 [engine.go:77-85](internal/modelengine/engine.go#L77-L85)（herdsman/breeze/strata/llama/whirl）。→ **新增 kind 不影响计价**（按引擎判，不按 kind） |
| H0-2 健康检查的消费者 | [internal/app/gaea_herdsman_health.go:17](internal/app/gaea_herdsman_health.go#L17) | **零前端调用**：`HerdsmanHealth` 在 [bindings_completeness_test.go:34](internal/app/bindings_completeness_test.go#L34) 的 `excludedBindings`（"A1① 零调用摘除"），`frontend/wailsjs/go/app/*` 与 `frontend/src/types/wails.d.ts` 均无此绑定 → **P0-2 是纯后端改动、无前端契约面**，同时也意味着"修完没有 UI 可见效果，要见效必须同时接线" |

---

## 二、混淆矩阵与误判清单（106 条目录实跑）

复跑程序：`C:\AI\re\herdsman-0.9.1\work\classify-confusion\main.go`
（`ClassifyModelKind`/`ClassifyModelCapability`/`modelUsable`/`modelKindToCapability` 四个函数**逐字复制**自仓库源码，
只读运行；源码若漂移，重跑即可发现）。输出留档：同目录 `out.txt`。

### 2.1 混淆矩阵：目录 `type` × 现判 `kind`（`ClassifyModelKind(EngineHerdsman, name)`）

| type \ kind | embedding | image | llm | ocr | rerank | stt | tts | 合计 |
|---|---|---|---|---|---|---|---|---|
| `asr` | 0 | 0 | **1** | 0 | 0 | 6 | **1** | 8 |
| `audio-generation` | 0 | **1** | 0 | 0 | 0 | 0 | 0 | 1 |
| `embedding` | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |
| `image-generation` | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |
| `media-retrieval` | 0 | 0 | **2** | 0 | 0 | 0 | 0 | 2 |
| `multimodal` | 0 | 0 | 27 | 0 | 0 | 0 | 0 | 27 |
| `ocr` | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 2 |
| `reranking` | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 3 |
| `text-generation` | 0 | 0 | 46 | 0 | 0 | 0 | 0 | 46 |
| `tts` | 0 | 0 | 0 | 0 | 0 | **2** | 7 | 9 |
| `video-generation` | 0 | 0 | **4** | 0 | 0 | 0 | 0 | 4 |
| **合计** | 3 | 2 | 80 | 2 | 3 | 8 | 8 | **106** |

### 2.2 误判清单：**11 / 106 条**（按契约 §4.1 期望 kind 对照）

| # | 模型 | 目录 type | 现判 kind | 误判原因（关键词） | 危害 |
|---|---|---|---|---|---|
| 1 | `ark-seedance` | video-generation | **llm** | 无任何关键词命中 → 兜底 llm | **已实际发生**：running + llm → 进聊天下拉 |
| 2 | `minimax-h3` | video-generation | **llm** | 同上 | 同上 |
| 3 | `minimax-h3-local` | video-generation | **llm** | 同上 | 未装；装了同样进下拉 |
| 4 | `videogen-stub` | video-generation | **llm** | 同上 | **已实际发生** |
| 5 | `fg-clip2-base` | media-retrieval | **llm** | 同上 | 未装；`runtime=media-onnx` |
| 6 | `transnetv2` | media-retrieval | **llm** | 同上 | 未装 |
| 7 | `ace-step-1.5-turbo` | audio-generation | **image** | 名字含 `turbo` → 命中 [engine_models.go:264](internal/modelengine/engine_models.go#L264) 的 image 分支 | 未装；会被塞进生图分区 |
| 8 | `sensevoice-small` | asr | **tts** | 名字含 `voice` → 命中 [:232](internal/modelengine/engine_models.go#L232) 的 tts 分支（tts 判定在 stt 之前） | 会被塞进语音合成分区 |
| 9 | `voxtral-realtime` | asr | **llm** | 无关键词命中（`voxtral` 不含 `asr`/`voice`） | 落进聊天分区 |
| 10 | `sherpa-onnx-kokoro-int8-multi-lang-v1_1` | tts | **stt** | 含 `sherpa` → 命中 [:237](internal/modelengine/engine_models.go#L237) 的 stt 分支（先于 tts） | 真 TTS 模型被塞进语音识别分区 |
| 11 | `sherpa-onnx-vits-piper-en-us-glados` | tts | **stt** | 同上 | 同上 |

> 说明：1–7 是"**目录里根本没有对应 kind**"（上一轮 B 档的 `video/media/music` 三类），8–11 是现有关键词表在**已有 kind** 上的排序/过宽错误。
> 二者修法不同：1–7 必须靠 P0-1（取源 + 非聊天过滤）；8–11 靠 P0-3（关键词表收紧，兜底路径）。

### 2.3 健康链复现：真机 12 条（`/v1/models` 全量）× 现代码

运行态取 `evidence\data\status-all-installed.json` 的 `result.run_status`（**不用**目录里的旧 `running` 标记）：

| 模型 | type | run_status | 现判 kind | 折回能力键 | 计入可用 |
|---|---|---|---|---|---|
| `ark-seedance` | video-generation | running | llm | `""` | 否（未识别） |
| `bge-m3` | embedding | running | embedding | embedding | ✅ |
| `bge-reranker-v2-m3` | reranking | running | rerank | rerank | ✅ |
| `edge-tts` | tts | running | tts | tts | ✅ |
| `herdsman-hybrid` | multimodal | running | llm | `""` | **否 → chat=false** |
| `minimax-h3` | video-generation | running | llm | `""` | 否 |
| `qwen3-embedding-4b` | embedding | running | embedding | embedding | ✅ |
| `qwen3-reranker-4b` | reranking | stopped | rerank | rerank | 否（stopped） |
| `Qwen3.6-35B-…-MTP-r2-whirlfix2` | multimodal | stopped | llm | **translation** | 否（stopped；且即便 running 也只会点亮 translation） |
| `sherpa-onnx-streaming-zipformer-zh-14m` | asr | stopped | stt | asr | 否（stopped） |
| `videogen-stub` | video-generation | running | llm | `""` | 否 |
| `zimage-turbo` | image-generation | stopped | image | imagegen | 否（stopped） |

实跑结果（`out.txt`）：

```
Capabilities 命中的键: [embedding rerank tts]
Healthy = chat && ... → chat=false ⇒ Healthy=false
Summary 会报「未发现可用…」的键(7): [chat vision ocr parse asr imagegen translation]
```

**两个可执行结论**：
1. `chat=false` → `Healthy=false`，且 `herdsman-hybrid`（本机唯一常驻聊天路由，`run_status=running`）**不被识别**。
   上轮 doc 的 3.1 **仍成立**，只是根因改写成"取源"（§1.2-①）。
2. **上轮 doc 没发现的一条**：`Qwen3.6-35B-A3B-Uncensored-…-MTP-r2-whirlfix2`（真聊天模型，`type=multimodal`）
   在 `ClassifyModelCapability` 里被判成 **`translation`** —— 因为名字含 `MTP`，命中 [health.go:226](internal/herdsman/health.go#L226) 的
   `strings.Contains(l, "mt")`，而该分支排在 `qwen` 分支（[:228](internal/herdsman/health.go#L228)）**之前**。
   → **即便真聊天模型在跑，`chat` 依然是 false。这是比 hybrid 更强的误报证据。**
   同族还有 `Qwen3.5-35B-A3B-MTP`、`Tiel-Coder-35B-A3B-APEX-MTP-I-Quality`、`Qwen3.6-35B-A3B-MTP`（共 4 条）全部落 `translation`。

**按目录 `type` 判型的对照**（契约 §6 的 `KindFromCatalog`，同样 12 条）：

| 口径 | 运行中判为 `llm` 的条数 | 明细 |
|---|---|---|
| 现（关键词） | **4** | `ark-seedance`、`herdsman-hybrid`、`minimax-h3`、`videogen-stub` |
| 目录 `type` 优先 | **1** | `herdsman-hybrid` |

→ P0-1 的**直接判据**就是这张表：`4 → 1`，且剩下那 1 条正是本机唯一该在聊天里的路由别名。

### 2.4 三个"无映射 type"的落点（本轮专项）

| type | 条数 | 模型 | 现判 kind | 现判能力键 |
|---|---|---|---|---|
| `video-generation` | 4 | `ark-seedance`、`minimax-h3`、`minimax-h3-local`（`aidaptiv-dit` 本地）、`videogen-stub` | 全部 **llm** | 全部 `""` |
| `media-retrieval` | 2 | `fg-clip2-base`、`transnetv2`（均 `media-onnx`） | 全部 **llm** | 全部 `""` |
| `audio-generation` | 1 | `ace-step-1.5-turbo`（`audio.cpp`） | **image**（`turbo` 关键词） | `""` |

### 2.5 关键词表的 5 个硬伤（P0-3 的修复对象，逐条带真机证据）

| # | 位置 | 现写法 | 打到的真机模型 | 证据 |
|---|---|---|---|---|
| A | [health.go:226](internal/herdsman/health.go#L226) | `strings.Contains(l,"mt")` 且**排在 `qwen` 之前** | 4 个 `…-MTP` 真聊天模型 → `translation` | §2.3 |
| B | [engine_models.go:231-236](internal/modelengine/engine_models.go#L231-L236) | tts 判定（`voice`/`edge`）在 stt 之前 | `sensevoice-small`(asr)→tts；`voxtral-realtime`(asr)→llm | §2.2 #8/#9 |
| C | [engine_models.go:237-241](internal/modelengine/engine_models.go#L237-L241) | `sherpa` 命中即 stt，先于 tts | 2 个 `sherpa-onnx-*-vits/kokoro-*`（type=tts）→stt | §2.2 #10/#11 |
| D | [engine_models.go:264](internal/modelengine/engine_models.go#L264) | `strings.Contains(l,"turbo")` 单独命中 image | `ace-step-1.5-turbo`(audio-generation)→image | §2.2 #7 |
| E | [health.go:220](internal/herdsman/health.go#L220) | stt 关键词缺 `zipformer`/`funasr`（`ClassifyModelCapability` 比 `ClassifyModelKind` 窄） | 真机 `sherpa-onnx-paraformer-zh-small` 靠 `sherpa` 命中；但 `funasr-nano` 靠 `asr` 命中、`qwen3-asr-*` 靠 `asr` 命中——**目前不漏，但与 `ClassifyModelKind` 已是两套词表（双源）** | `out.txt` 的 capability 落点表（asr 10 条里 2 条靠 `asr` 子串） |

> 另有 1 条"过宽但当前无害"：`health.go:218` 的 `parse` 会命中任何含 `parse` 的名字；`engine_models.go:265` 的 `sd`
> 会命中任何含 `sd` 的名字（`Qwen3.5_122B_A10B` 之类含 `a10b` 不触发，但 `*-sd-*` 会）。这两个不列 P0，登记备查。

---

## 三、改造清单（P0 / P1 / P2）

> 排序原则：P0 = 判型/判活误报（用户已可见、已实际发生）；P1 = 判活旁证与四坑核验；
> P2 = 结构性升级（目录作主源、模型卡补齐、Lifecycle 接口）。
> 每条给：**文件:行 → 现状 → 改法 → 判据（怎么证明改对了）→ 影响面/风险**。

### P0（判型/判活误报，共 3 条）

#### P0-1 判型取源改为"目录 type 优先，关键词兜底"（视频/媒体/音乐类不进聊天）

- **文件:行**：[internal/modelengine/engine_models.go:132](internal/modelengine/engine_models.go#L132)（`Kind: ClassifyModelKind(engine.Type, d.ID)`）
- **现状**：herdsman 分支只按模型名字喂关键词表；`/v1/models` 只有 `id/status`（[:48-54](internal/modelengine/engine_models.go#L48-L54)），
  唯一过滤分支是 OpenCode（[:125-127](internal/modelengine/engine_models.go#L125-L127)），herdsman **零过滤**。
  真机 8 个 running 里判出 4 个 `llm`，其中 3 个是视频 stub（§2.3）。
- **改法（最小可执行集，4 处）**：
  1. 新增 `internal/herdsman/kind.go`：`func KindOfCatalogType(typ string) (kind string, chat bool)`，
     表按契约 §4.1：`text-generation|multimodal→llm`、`embedding→embedding`、`reranking→rerank`、`ocr→ocr`、
     `asr→stt`、`tts→tts`、`image-generation→image`；`video-generation|media-retrieval|audio-generation→("",false)`。
     **放在 `internal/herdsman` 是为了单源**：`internal/herdsman` 当前只 import `internal/netclient`
     （health.go:18，已核），`modelengine → herdsman` 不成环。
  2. `Manager` 增字段 + 注入方法（仿 [engine_custom.go:132](internal/modelengine/engine_custom.go#L132) `SetCustomEngineKeys` 范式）：
     `herdsmanTypes map[string]string`（模型名→type）与 `func (m *Manager) SetHerdsmanTypeIndex(idx map[string]string)`，
     写入 [engine.go:192-214](internal/modelengine/engine.go#L192-L214) 的 `Manager` 结构体。
  3. `fetchModels` 内改一行：`Kind: m.kindFor(engine, d.ID)` —— herdsman 且索引命中 → 用 `KindOfCatalogType`；否则回落 `ClassifyModelKind`。
  4. 非聊天 type（`chat==false`）→ **不 append 进 `models`**（照 OpenCode 的做法在 [:137-145](internal/modelengine/engine_models.go#L137-L145) 的压缩段一并处理）。
     **P0 选"过滤"而不是"新增 kind"**：前端 `ModelKind` 联合类型（[utils.tsx:40](frontend/src/pages/modelcenter/utils.tsx#L40)）没有 `video`，
     新增 kind 会让这些模型从 LLMSection/SpecialtySection 全部消失且没有任何分区接住它们；而"模型库"tab 走 CLI 目录、不经过这里，信息不丢。
- **判据**：
  1. 单测：以 `evidence\http\v1-models.full.json` 的 12 条 + 真机 type 索引为 fixture → 断言 `len(models)==9`、
     `Kind=="llm"` 的只剩 `herdsman-hybrid`（35B 若 running 则 2 条）、四个视频/媒体类 id **不在**列表里。
  2. **反向对照**（必须写）：不调用 `SetHerdsmanTypeIndex` → 断言 3 个 stub 回到 `Kind=="llm"` 且 `len(models)==12`
     （证明测试真能捕捉回归，而不是恒绿）。
  3. `go test ./internal/modelengine/ -run 'TestClassifyModelKind'` 仍绿（关键词表不动）。
  4. 真机：模型中心"模型"分区聊天列表 = `herdsman-hybrid`（+ 35B）；"模型库"tab 仍显示 4 条 `video-generation`。
- **影响面/风险**：受益消费者 = [gaea_ui_meta.go:143](internal/app/gaea_ui_meta.go#L143)（聊天下拉）/
  [engine_crud.go:90](internal/modelengine/engine_crud.go#L90)（悬空默认接班取首个 llm——**这条最危险**：
  真机清单顺序第二名就是 `ark-seedance`，一旦 35B 未装/改名，默认模型会被自动设成视频 stub）/
  [health_probe.go:416](internal/modelengine/health_probe.go#L416)（故障转移候选）/
  [gaea_route_suggestions.go:114](internal/app/gaea_route_suggestions.go#L114)（路由建议）/ 前端 `useEngineState.ts:330`、`RuntimePage.tsx:803`。
  **风险**：type 索引来自 CLI（25 s 超时、需桌面进程在跑）——**绝不能在 `fetchModels` 里同步调 CLI**
  （`probeOne` 每 10 min 会调 `fetchModels`，[health_probe.go:164](internal/modelengine/health_probe.go#L164)）。
  索引为空时**必须完全回落现行为**（等价于"没改"），保证 CLI 不可用不是新故障面。

#### P0-2 判活取源：`HerdsmanHealth` 的能力判定改"目录 type 优先"

- **文件:行**：[internal/app/gaea_herdsman_health.go:30-37](internal/app/gaea_herdsman_health.go#L30-L37)（构造 `herdsman.ModelInfo` 时 `Capability` 恒为 `""`）
  → [internal/herdsman/health.go:126-133](internal/herdsman/health.go#L126-L133)（回落 `ClassifyModelCapability`）
- **现状**：`modelKindToCapability`（[gaea_herdsman_health.go:46-60](internal/app/gaea_herdsman_health.go#L46-L60)）把 `llm`/`ocr` 故意映射成空串，
  再由关键词表二次归类 → `herdsman-hybrid`（type=multimodal）与 35B（type=multimodal，名字含 MTP）双双拿不到 `chat`。
  真机复现：`Capabilities = [embedding rerank tts]`、`Healthy=false`、Summary 报 7 项缺失。
- **改法**：
  1. `herdsman.ModelInfo`（[health.go:35-39](internal/herdsman/health.go#L35-L39)）增 `Type string`（目录 type，可空）；
  2. `HealthCheck` 归类顺序改为 **type → Capability 字段 → 关键词**：
     先 `kind, ok := KindOfCatalogType(m.Type)`（P0-1 那张表），再 `cap := modelKindToCapability(kind)`
     ——其中要给 `llm → chat` 补一条（现在是空串，见 [gaea_herdsman_health.go:46-60](internal/app/gaea_herdsman_health.go#L46-L60)）；
     `kind==""` 时取 `m.Capability`，再空则 `ClassifyModelCapability(m.ID)`。
     **一个必须保留关键词的例外**：目录 `type=ocr` 把 `paddleocr-ppocrv5-server` 与 `minerU` 归成同一类，
     而 health 侧要把它们分成 `ocr` 与 `parse` —— 所以 `ocr` 分支仍需按名字二次细分（`mineru|parse` → `parse`，其余 → `ocr`）。
  3. app 层（[gaea_herdsman_health.go:30-37](internal/app/gaea_herdsman_health.go#L30-L37)）从 `HerdsmanModelCatalog()` 的 `type` 填进去。
     **注意**：本次已核 `HerdsmanHealth` 是**零前端调用的摘除绑定**（[bindings_completeness_test.go:34](internal/app/bindings_completeness_test.go#L34)），
     所以 app 层多调一次 CLI 目录不产生 UI 现象，要控制成本（复用一次 `HerdsmanModelCatalog()` 结果，勿逐模型调 `status`）。
- **判据**：
  1. 单测喂 12 条真机 fixture（type + run_status）→ `Capabilities["chat"]==true && Healthy==true`；
  2. 断言 3 个 `video-generation` 模型**不会点亮任何能力键**（尤其不得点亮 `chat`/`imagegen`）；
  3. **反向对照**：把 `Type` 全置空 → 回到 `chat=false`（证明修复来自取源，而不是别处的巧合）。
- **影响面/风险**：`health_test.go:67` 的 `len(Summary)==1+len(capabilityKeys)` 断言、`:126-151`（stopped 不计入）、
  `:195-219`（Summary 文案）三条要同步改；无前端契约面。

#### P0-3 关键词表收紧（兜底路径止血，独立于 P0-1/P0-2）

- **文件:行**：见 §2.5 表 A–E（[health.go:220/226](internal/herdsman/health.go#L220-L228)、
  [engine_models.go:231-241/264](internal/modelengine/engine_models.go#L231-L241)）
- **现状**：本项修两类东西——① 106 条判型误判里的 #8–#11（asr/tts 两类共 4 条，全部由排序/过宽子串造成）；
  ② 4 个 `…-MTP` 真聊天模型在 `ClassifyModelCapability` 里被判成 `translation` 的能力误判（§2.3，A 条）。
- **改法**（逐条对应 §2.5）：
  - A：`mt` 收窄成 `hy-mt` / `hunyuan-mt` / `translate`（真机 translation 类只有 `Hunyuan-MT:7B`、`Hy-MT1.5:1.8B`、`Hy-MT2:7B`），或把 translation 分支挪到 `qwen` 之后；
  - B：把 stt 判定提到 tts **之前**，或给 tts 分支排除 `asr|sensevoice|realtime`；
  - C：`sherpa` 命中时先查 `vits|kokoro|tts` 再判 stt；
  - D：删掉 `turbo` 单独命中（真机 `zimage-turbo` 仍靠 `zimage`/`image` 命中；`glm-5-turbo` 已由 [:256-261](internal/modelengine/engine_models.go#L256-L261) 的 GLM 分支挡住）；
  - E：`ClassifyModelCapability` 与 `ClassifyModelKind` 的 stt/tts 词表对齐（或直接让前者调后者，消双源）。
- **判据**：重跑 §2 的混淆矩阵程序 → 误判从 **11** 降到 **7**（只剩三类的 `NONCHAT` 聚合）；MTP 系 4 条从 `translation` 变 `chat`。
  单测表（[engine_test.go:585-632](internal/modelengine/engine_test.go#L585-L632)）逐条补真机名。
- **影响面/风险**：`ClassifyModelByName` 的旁支消费者会跟着变 —— [gaea_vision.go:154](internal/app/gaea_vision.go#L154)
  （`ClassifyModelByName(def)!="llm"` 闸，决定识图是否走 herdsman 兜底）、voice_handler 的 `isSTTModel`。
  **改 B/C 时注意** [engine_test.go:594](internal/modelengine/engine_test.go#L594) `{EngineHerdsman,"edge-tts","tts"}`
  与 `:596 qwen3-tts-*` 不能破（这两个名字不含 asr 类关键词，安全）。

### P1（巡检旁证 + 四坑核验，共 6 条；其中 3 条是"已规避，只需登记"）

#### P1-1 巡检补 `model-stats` 成功率旁证（唯一新增能力）

- **文件:行**：[internal/modelengine/health_probe.go:162-169](internal/modelengine/health_probe.go#L162-L169)（herdsman 连通后只调 `probeLocalRetrieval`）
- **现状**：只对"在运行的 embedding/rerank"各发一次真实小请求（[:224-245](internal/modelengine/health_probe.go#L224-L245)）；
  **chat 模型完全不在探针范围**，`bge-m3` 那种"连通但 16.1% 5xx"只有单次请求的证据（一次通过就当健康）。
  `GET /v1/model-stats/summary` **从未被调用**（`grep -n "/model-stats"` 全仓 0 命中；app 层只在读本地 `events.jsonl`）。
- **改法**：`probeLocalRetrieval` 之后追加一轮遥测旁证：`GET {baseURL}/model-stats/summary?range=7d&model=<id>`
  （对本轮关心的 2~4 个模型逐个发，本地服务毫秒级）；判据 `total_requests >= 50 && success_requests/total_requests < 0.5`
  → 写进 `Status.Error`（**Connected 仍为 true**，走 [:186-200](internal/modelengine/health_probe.go#L186-L200) 已有的"连通但坏了"通道，不触发故障转移）。
  代码注释必须写死两条口径：`total_requests` **封顶 20000（只算比例）**、`range` **只认 `7d/30d`**。
- **判据**：
  1. 单测 httptest 假服务返回 `{total_requests:20000, success_requests:3218}` → `Status.Error` 含「近期成功率 16.1%」；
  2. 对照 `{total_requests:20000, success_requests:19999}` → Error 为空；
  3. 样本不足 `{total_requests:10}` → 不报（避免新装模型误报）；
  4. **反向对照**：阈值改 `0.9` → 99.9% 的模型也开始报（证明门槛真的在起作用）。
- **影响面/风险**：只增 `Status.Error` 文本；[health_probe.go:211-217](internal/modelengine/health_probe.go#L211-L217) 已有"仅在变化时记日志"的节流。
  **备选（更省 HTTP 但跨层）**：app 层 [herdsman_stats.go:61-155](internal/app/herdsman_stats.go#L61-L155) 已在读 `events.jsonl` 全量聚合（含 `succeeded`/`failed`/`calls`），
  且前端模型库 tab 已展示成功率（`HerdsmanCatalogSection.tsx:354/380`）——但 `modelengine` 不该读 herdsman 的数据目录，故**推荐 HTTP summary**。

#### P1-2 `stopped ≠ 故障` 在 H0-2 的落点（真机 4 条 stopped 被报成"缺失"）

- **文件:行**：[internal/herdsman/health.go:141-144](internal/herdsman/health.go#L141-L144) `modelUsable` + [:243-247](internal/herdsman/health.go#L243-L247) `buildSummary`
- **现状**：`stopped` 一律不计入能力 → 摘要逐条报「未发现可用 X 模型」。真机 stopped 4 条里
  `qwen3-reranker-4b`(rerank)/`sherpa-…`(asr)/`zimage-turbo`(imagegen) **都是装了只是没加载**（首请求 3.9 s 自起），
  报"缺失"误导；只有 `ocr/parse/translation` 是**真没装**（目录里 `installed=false`）。
- **改法**：`ModelInfo` 增 `Installed bool`（app 从目录填）；`buildSummary` 三态文案：
  「未安装」/「已安装 · 未加载（首请求按需冷启动 3~6 s）」/「运行中但不可用」。`Healthy` 判据**不变**（仍只认 chat 就绪）。
- **判据**：单测 12 条真机 fixture → Summary 里"已安装·未加载"3 条（rerank/asr/imagegen）、"未安装"3 条（ocr/parse/translation）、
  "chat 缺失"0 条；**反向**：`Installed` 全 false → 文案回退旧形态。
- **影响面/风险**：[health_test.go:67](internal/herdsman/health_test.go#L67)、`:126-151`、`:195-219` 三条断言必须同步改（这是一次**有意的契约变更**）。

#### P1-3 `/v1/models/{id}` 的 `status` 空串 —— **已规避，登记**

- 现状：全仓无 `/models/{id}` 调用（`grep -rn '"/models/"'` 零命中）；状态一律取列表端点（[health.go:176-194](internal/herdsman/health.go#L176-L194)、
  [engine_models.go:115-134](internal/modelengine/engine_models.go#L115-L134)、[probe.go](internal/herdsman/probe.go)）。
- 改法：无。**建议**在 `modelsListResponse`（[engine_models.go:48-54](internal/modelengine/engine_models.go#L48-L54)）旁加一行注释，
  写明"status 只信列表端点"（防未来有人为了"更准的状态"去加 detail 调用）。
- 判据：`grep -rn '/v1/models/' internal` 仍为 0。

#### P1-4 `total_requests` 封顶 20000 —— **未消费，登记**

- 现状：未消费该端点（同 P1-1）。改法：无；**P1-1 落地时**必须把"只算比例"写进注释与单测（`total_requests=20000` 的 fixture）。
- 判据：P1-1 的单测 1 就是这条的判据。

#### P1-5 rerank 裸 logit —— **已正确规避，登记**

- 证据：§1.1 #5（`rerank.go:94-95` 只排序 + `mnemo/search.go:35/52/86-87` 的 logit 刻度默认值与负值放行 + `local.go:7` 换模型重校准警示）。
- 额外加固（本轮新查到的）：[mnemo/search.go:408-417](internal/gaea/mnemo/search.go#L408-L417) `saneRerankScale` —— 检测"分数刻度不是 logit 量级"（真机 `qwen3-reranker-4b` 给 `1e-13` 量级）时**当没精排、走融合名次**，
  即 gaea 对这种退化形态是**主动规避**而非等注释。→ P1-5 结论：这一坑**已闭环**，无需改代码。

#### P1-6 巡检覆盖面：每类只探第一个 + chat 不在探针内

- **文件:行**：[health_probe.go:248-255](internal/modelengine/health_probe.go#L248-L255) `firstRunningOfKind`（每类只取首个）、[:224-227](internal/modelengine/health_probe.go#L224-L227) `retrievalKinds`（只有 embedding/rerank）
- **现状**：真机 2 个 embedding 同时 running（`bge-m3` + `qwen3-embedding-4b`，成功率 16.1% vs 68.9%），只探第一个；
  35B（13.6% 成功率）无任何旁证。
- **改法**：不改探针数量（每类一次真请求的控制是对的），而是**用 P1-1 的遥测覆盖全部在运行模型**（零业务成本）。
  若要更细：探针只保证"链路通"，成功率完全交给遥测。
- **判据**：P1-1 的单测再加一条：`qwen3-embedding-4b` 成功率 68.9% 不报、`bge-m3` 16.1% 报（同一轮里两条不同结论）。

### P2（结构性升级，共 4 条）

#### P2-1 目录 `type/capabilities` 升级为判型主源（P0-1 的完整版：缓存 + TTL + 全量注入）

- **文件:行**：[internal/modelengine/engine_models.go:58-168](internal/modelengine/engine_models.go#L58-L168) `fetchModels`；
  [internal/app/herdsman_catalog.go:182-215](internal/app/herdsman_catalog.go#L182-L215)（现无缓存）
- **改法**：app 层加一个带 TTL（建议 60~120 s）的目录快照缓存，`RefreshModels`/`probeRound` 前异步刷新；
  把 `name→type` 与 `name→capabilities` 一起注入 Manager；`capabilities` 用于模型卡徽标（`text-to-video`/`voice-clone` 等 19 个词）。
- **判据**：① CLI 不可用时模型清单与 Kind 与现状逐字节一致（回归钉）；② CLI 可用时 12 条 kind 全对（§2.3 对照表 `4→1`）；
  ③ 注入的 capabilities 能在模型卡上看到（与目录 json 一致）。
- **影响面/风险**：CLI 是 RPC 到桌面进程、25 s 超时（[herdsman_catalog.go:177-179](internal/app/herdsman_catalog.go#L177-L179)）——**必须异步 + 缓存**，
  禁止在 `fetchModels` 内同步调用（会拖住 10 min 巡检与 UI 刷新）。

#### P2-2 `launch_records` 启动参数进模型卡（"这个模型实际以什么上下文/量化跑"）

- **文件:行**：[internal/app/herdsman_lifecycle.go:249-309](internal/app/herdsman_lifecycle.go#L249-L309) 已有 `HerdsmanLaunchPresets`；
  消费面仅 [HerdsmanCatalogSection.tsx:205-216](frontend/src/pages/modelcenter/HerdsmanCatalogSection.tsx#L205-L216) 的一个 tooltip chip
- **现状**：`ModelInfo.ContextLength`（[engine.go:139](internal/modelengine/engine.go#L139)）对 herdsman **恒为 0**（目录不含 herdsman）；
  启动参数只在"模型库"tab 的一次性 tooltip 里，引擎模型卡（聊天分区）看不到。
- **改法（零新增字段的最小改法）**：用 launch preset 的 `options.context_size` 填 `ModelInfo.ContextLength`；
  新增三个可选字段承载量化/并行/引擎变体：`kv_quant`（`options.cache_type_k`）、`gpu_layers`（`options.gpu_layers`）、
  `engine_variant`（`launch_records.llama_cpp_variant` / `status.runtime_info.llama_cpp_variant`）。
  **优先级**：当前值 > 历史值 —— 先取 `status.runtime_info.options`（真机有 `cache_type_k=f16`/`sequence_length=8192`/`type=embedding`），
  取不到再用 `launch_records` 最近一次 success，并在 UI 标注"上次启动实测"。
- **判据**：真机 35B preset `options.context_size=262144` → 模型卡 `context_length=262144`（现为 0）；
  `bge-m3` 显示 `kv_quant=f16`；**反向**：删掉 `launch_records` 目录 → 字段回 0/空且不报错（不阻塞模型中心）。
- **影响面/风险**：`launch_records` 是历史成功记录（可能已过期，例如模型改名/换权重）→ 必须带"实测于 <started_at>"标注，不能当实时状态。

#### P2-3 模型卡字段补齐（详见 §4 表）

- **文件:行**：`internal/modelengine/engine.go:124-152`（`ModelInfo`）+ 新增 `internal/app/herdsman_card.go` 聚合层
- **改法/判据**：见 §4 的"可填/缺口"两栏；最高性价比三项 =
  `context_length ← parameters.context_size`、`name ← display_name.zh`、`caps(vision) ← parameters.supports_image_input`。
- **风险**：`runtime_info.port` / `last_health_check` 只在 `running` 时可信（stopped 为 `0` / `0001-01-01T00:00:00Z`），
  前端必须按三态渲染，不得把零值当"端口 0""刚检查过"。

#### P2-4 生命周期接口抽象（见 §5，与上游阻塞点合并写）

---

## 四、模型卡字段缺口（162 项事实源 vs 模型中心现有字段集）

事实源：`C:\AI\re\herdsman-0.9.1\work\model-card-fields.json`（162 个叶子路径，来自 12 条 `skill models status --json` 原文）
与 `evidence\data\status-all-installed.json`（原文）。下表按"模型中心能不能填"分三类。

### 4.1 现在就能填、且模型卡上有位置的（缺口 = 未接线）

| herdsman 字段（真机样例） | 现有承载字段 | 现状 | 备注 |
|---|---|---|---|
| `type`（`multimodal`/`embedding`/…） | `ModelInfo.Kind` | **空转**：目录 type 从未进 `modelengine` | P0-1/P2-1 的核心 |
| `parameters.context_size`（hybrid `262144`）/ `runtime_info.context_size` | `ModelInfo.ContextLength` | herdsman 恒 0 | 35B 的 `runtime_info.context_size=0` 但 `parameters.context_size=262144` → **必须两处兜底** |
| `display_name.zh`（`Ark Seedance`/…，11 条有） | `ModelInfo.Name` | 恒空（只有 GLM 目录填） | `HerdsmanCatalogModel.DisplayName` 已有中文回退（[herdsman_catalog.go:103-108](internal/app/herdsman_catalog.go#L103-L108)），引擎侧没有 |
| `parameters.supports_image_input`（hybrid / 35B = true） | `ModelInfo.Caps`（`vision`） | 恒空；`caps` 只在 llama/strata 的 `managedCatalogModels` 里按 mmproj 标（[managed_engine_catalog.go:81](internal/app/managed_engine_catalog.go#L81)） | herdsman 不经那条路 → 模型卡无"视觉"徽标 |
| `quantization`（`Q4_K_M`/`int8`/`Q4_K`） | `HerdsmanCatalogModel.Quantization` | 模型库卡已有；引擎卡无 | 引擎卡要显示需 P2-2 的 `kv_quant`/量化字段 |
| `parameter_count` / `is_moe` / `active_parameters`（`0.568`/`0.014`） | `HerdsmanCatalogModel.*` | 模型库卡已有 | 引擎卡无 |
| `file_size` | 同上 | 模型库卡已有；另有 `installed_bytes` 汇总 | 引擎卡无 |
| `tags`（`video`/`embedding`/`retrieval`/`edge-tts`…）| 无 | **完全未消费** | 可用于分组/检索 |
| `scenarios`（`chat`/`summary`/`work`/`embedding`/`retrieval`/`video`） | 无 | **完全未消费** | **判型的第二可靠源**（比 `capabilities` 可靠，见 4.3） |
| `icon`（`/model_logo/bge.png`） | 无 | 未消费 | 前端图标可直接用 |

### 4.2 需要新增字段才有位置的（建议纳入 P2-3）

| herdsman 字段（真机样例） | 建议新字段 | 价值 | 注意 |
|---|---|---|---|
| `runtime_info.port`（bge-m3 `39775`/bge-reranker `47163`/qwen3-embedding `20261`） | `listen_port` | 模型卡显示监听端口；为"旁路直连单模型"（绕过 8080 网关）提供事实源 | `stopped` 恒 `0` → 三态渲染 |
| `runtime_info.last_health_check`（多数 `2026-12-04T18:52:55+08:00`，4 条 `0001-01-01T00:00:00Z`） | `last_health_check` | 与 P1-1 的成功率互补：一个说"最近被探过"，一个说"最近真的成功" | 零值 = 从未检查，不是"刚检查过" |
| `meta.hash_mismatch` + `manifest_validation_reason`（**仅 bge-m3 = true**） | `integrity_warning` | **零成本拿到"活着但坏了"的一条硬旁证**，且命中的正是 16.1% 那个模型 | 需措辞谨慎（可能是用户自换权重导致，非故障） |
| `runtime_info.llama_cpp_variant`（`standard`）/ `runtime_info.options.cache_type_k`（`f16`）/ `sequence_length`（`8192`）/ `dimension`（`1024`）/ `top_n`（`10`） | `kv_quant`/`engine_variant`（或复用 P2-2） | "实际以什么量化/上下文跑" | 与 launch_records 同源，先取当前值 |
| `recommended_kv_quant`（12 条全有：`turbo3`/`f16`） | `recommended_kv_quant` | 建议值 vs 实际值的对比（bge-m3 推荐 `turbo3`、实际 `f16`） | 仅建议，勿自动应用 |
| `estimated_tps`（只有 35B 有值 `6.506`）、`fit_level`（`perfect`）、`fit_score`（`100`）、`required_mem_gb`（`19.62`）、`available_mem_gb`（`63.83`）、`run_mode`（`gpu`） | `estimated_tps`/`fit_level`/`required_mem_gb` | 模型卡"跑得动吗/多快" | 仅 1 条模型有值，需空态设计 |
| `playground.parameters`（只有 **edge-tts** 有：`voice` select，含 zh/en/ja/ko 选项 + 三语 label）、`playground.{modality,streaming,realtime,features.*}` | 语音板块的音色/参数 UI 事实源 | 现在 edge-tts 的音色选择是 gaea 侧自造 | 只有 1 条，样本薄 |
| `author`/`vendor`/`version`/`arch`/`os`/`created_at`/`install_time`/`last_used`/`sha_256`/`selection_scope`（`general`） | 展示用可选 | 溯源信息 | `install_time`/`last_used` 真机**全为零值** → 不能当"最近使用"，不要做"按最近使用排序" |

### 4.3 明确**不要**消费的（会误判）

| 字段 | 为什么不 | 证据 |
|---|---|---|
| `status.capabilities` | **对本地权重模型与 hybrid 为空数组**（只有云/stub 有值）→ 用它判型会把 `bge-m3`/35B/hybrid 全判成"无能力" | `status-all-installed.json`：`bge-m3.capabilities=[]`、`herdsman-hybrid.capabilities=[]`、`ark-seedance.capabilities=["text-to-video"]` |
| `result.model.run_status` | 该路径**不存在**（`null`）；真正的 run_status 在 `result.run_status` | `model-card-fields.json` 有 `result.run_status`（12 条）、无 `result.model.run_status`；`bge-m3.result.model.run_status` 实为 `null` |
| `install_path`/`source_main_path`/`source_mmproj_path`/`runtime_install_path` | 本机绝对路径（含 `C:\ProgramData\herdsman\mapping\<uuid>\`），前端不需要，且属敏感路径 | 真机样例 |
| `launch_report.args` 的存在性由 `model-card-fields.json` 的 `count` 判断 | 该 `count` 是"标量样例计数"，列表字段被算成 0 → 会误判"没有 args"（实际 bge-m3 有 26 token） | §1.2-③ |
| `meta.install_source`/`size_verified` | 内部安装记账，语义未取证 | `unknown` |

---

## 五、依赖上游 / 架构的阻塞点

### 5.1 控制面不在 HTTP —— 这是设计，不是"缺取证"（**修正上一轮 §十 的表述**）

| 事实 | 证据 | 对模型中心的含义 |
|---|---|---|
| HTTP 侧**没有**模型加载/卸载控制面 | `/v1/herdsman/preload`、`/v1/herdsman/unload` 空体 POST **404**（`data\herdsman-contract-0.9.1.json` → `endpoints` 里 `verified:false` + `unregistered_route_shape` 404/`404 page not found`） | **不要再等这一块**；`preload/unload` 的"真实形态"不存在于 HTTP 面 |
| 真正的控制面是 CLI → **命名管道** | `herdsman.exe skill models {list,status,start,stop,download,uninstall}` 走 `\\.\pipe\Herdsman-skill-v1`（`aipc` 协议；操作 ID 如 `models.start`/`models.list`/`runtime.list`）；本轮由 lead 侧确认 | 模型中心要主动 start/stop，只有两条路（5.2） |
| `/v1/admin/*`（restart/status/stats/setup/wsl/auth-keys）仍未取证 | `route_literals_from_binary` 有字面量，行为未知（restart/shutdown 破坏性） | 模型中心**不做**"重启服务/占用查看"；等隔离机取证 |

### 5.2 两条路 + 接口抽象建议

```go
// internal/herdsman/lifecycle.go（建议新增，纯接口，无实现细节）
// 目的：把"只有 app 层能用的 CLI 控制面"变成任何包可注入的能力（+ 未来换 IPC 实现零改调用方）。
type Lifecycle interface {
    List(ctx context.Context) ([]CatalogEntry, error)                  // skill models list
    Status(ctx context.Context, model string) (ModelCard, error)       // skill models status --model X
    Start(ctx context.Context, model string, opts StartOptions) error  // skill models start --model X [--engine --variant --llamacpp-json --wait]
    Stop(ctx context.Context, model string, force bool) error          // skill models stop --model X [--force]
}

// (a) CLILifecycle —— 先落地。现成件：runHerdsmanCLI(herdsman_lifecycle.go:117) +
//     killProcessTree(:86) + parseHerdsmanOpResult(:213) + parseHerdsmanModelList(herdsman_catalog.go:87)。
//     争议点：这些都在 internal/app（不能从 lower 包 import app）→ 两种收敛方式：
//       ① 接口留在 internal/herdsman，实现留在 app 的 adapter 里（推荐，零搬迁、零回归风险）；
//       ② 把 runHerdsmanCLI/killProcessTree 下沉到 internal/herdsman（要搬家 + 改测试，不建议本轮做）。
//
// (b) IPCLifecycle —— 待协议。依赖点（当前 unknown）：命名管道帧头/序列化（JSON?）/请求-响应配对/
//     超时与取消语义/错误码表/是否需要桌面进程在前台。取证到位后实现同一接口，调用方零改动。
```

**现状其实已具备 80%**：app 层已有 `HerdsmanModelStart`（[herdsman_lifecycle.go:312](internal/app/herdsman_lifecycle.go#L312)）/
`HerdsmanModelStop`（[:326](internal/app/herdsman_lifecycle.go#L326)）/`Download`（[:340](internal/app/herdsman_lifecycle.go#L340)）/
`Uninstall`（[:354](internal/app/herdsman_lifecycle.go#L354)），前端已接线（`api/engines.ts` → `startHerdsmanModel`/`stopHerdsmanModel`，
`HerdsmanCatalogSection.tsx:170-203`）。**P2-4 是"接口化重构"而不是新功能**，收益是让 `internal/herdsman` 与未来其它包
（如内网/远程模型中心）不用穿过 `App`。

### 5.3 其它依赖上游的阻塞点（本轮不做，登记）

| 阻塞项 | 依赖什么 | 影响 |
|---|---|---|
| 视频链路（`/v1/videos/*`、`ark-seedance`/`minimax-h3` 的真实契约） | 端点响应体未取证（只有二进制字面量 `/v1/videos/generations`、`/v1/videos/jobs/request`、`/v1/video/forward`） | P0-1 只做"**排除出聊天**"，**不引入 video kind**；将来引入需拍板（B 档） |
| `documents/parse`、`ocr` 的真实响应体 | 只有入参校验证据 | gaea 已有实现，暂无缺口 |
| `herdsman-hybrid` 单请求路由可见性（实际落 edge 还是 cloud） | `events.jsonl` 的 `variant_id` 可能是线索，需 cloud 上游在场复测 | 模型卡上"混合路由"只能标注，不能展示"这次落到哪" |
| `api.lan_accessible=true` 的暴露面 | 本轮不涉及 | 已有 `HerdsmanSecurityCheck`（[frontend/src/types/wails.d.ts:276](frontend/src/types/wails.d.ts#L276)） |

---

## 六、复跑方式（只读，不落仓库）

```powershell
# 混淆矩阵 + 健康链复现（106 条目录 × 12 条真机 status 快照）
cd C:\AI\re\herdsman-0.9.1\work\classify-confusion
go run main.go > out.txt 2>&1
Get-Content out.txt
```

- 程序：`C:\AI\re\herdsman-0.9.1\work\classify-confusion\main.go`（函数体逐字复制自
  `engine_models.go:229-270`、`health.go:209-232`、`health.go:141-144`、`gaea_herdsman_health.go:46-60`）；
- 输入：`C:\AI\re\herdsman-0.9.1\data\herdsman-catalog-0.9.1.json`、
  `C:\AI\re\herdsman-0.9.1\evidence\data\status-all-installed.json`；
- 输出：同目录 `out.txt`（§2 的全部数字都出自它）；
- 仓库内**没有**新增任何文件（本 doc 除外），未 `commit`/`push`，未跑 `wails build`。

### 待验收数据缺口（供下一轮）

- `internal/herdsman` 的 `HealthResult` 若按 P0-2/P1-2 改造，需要一份**真机 fixture**（12 条 `{name,type,installed,run_status}`）
  进 `internal/herdsman/testdata/`——本轮遵守"不落仓库数据"纪律，未创建；落地改动时按 AGENTS.md 从
  `C:\AI\re\herdsman-0.9.1\evidence\data\status-all-installed.json` 取字段重新拼一个最小 fixture（只 4 个字段，不是整份 42 KB）。
