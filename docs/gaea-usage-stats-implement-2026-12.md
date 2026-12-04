# gaea 接入 Herdsman「调用统计」实现方案（2026-12）

> **本文是什么**：把 herdsman v0.9.1 的请求级遥测（`events.jsonl`）与统计面板口径接到 gaea 模型中心
> 的落地方案 —— **UI 版式 + 代码落点 + 实现顺序 + 验收判据**。
>
> **上游规格（必读，本文不重复其数字）**：
> `C:\AI\re\herdsman-0.9.1\docs\herdsman-usage-stats-contract.md`
> —— 26 字段指标字典、聚合定义式、与 `GET /v1/model-stats/summary` 的 582 项逐字段对账（0 差异）、
> 统计页 UI 结构、i18n 文案。机器可读版：`C:\AI\re\herdsman-0.9.1\work\stats-metrics.json`。
>
> **复跑脚本**：`C:\AI\re\herdsman-0.9.1\scripts\analyze-usage-stats.py`
>
> **本文定位**：**只做设计，不改代码**。所有落点都是「文件:行 + 一句话」。

---

## 〇、一句话结论

gaea **已经有一份 herdsman 调用统计**（`internal\app\herdsman_stats.go`，187 行），但它只取了 26 个
事件字段里的 12 个、只算了「按模型 × 调用数/成功/失败/平均耗时」，**且把 canceled 并入 failed、
均值分母用全部调用数、整型截断、每次都全量读 42 MB 文件**。

要补的不是「从零设计」，是**三件事**：
1. **补字段 + 修口径**（`herdsman_stats.go`，让它和 herdsman 官方口径逐位对齐）；
2. **补视图**（模型中心新增「本地遥测」区块，9 个区域，不含费用，一条都不与 gaea 自有统计相加）；
3. **定分工**（`GaeaUsageOverview` 已经是合并层，保持它不变，只修一个 `cloudEngineSet` 漏项）。

---

## 一、现状盘点（两套统计，各自边界）

| | **A. gaea 自有调用记录** | **B. herdsman 本地遥测** |
|---|---|---|
| 落盘 | `%APPDATA%\gaea\whisper_data\model_stats.json`（v3） | `%USERPROFILE%\.herdsman\model_stats\events.jsonl` |
| 后端 | `internal\modelengine\stats.go` → `App.GetModelCallStats`（`internal\app\bindings_core.go:35`） | `internal\app\herdsman_stats.go` → `App.HerdsmanModelStats`（`internal\app\bindings_model.go:44`） |
| 采集方式 | gaea 每次调模型后主动 `RecordCall` | herdsman 网关自己写，gaea **被动读文件** |
| 粒度 | `feature × engine × model` 三维桶 + 小时趋势桶 | 逐请求事件（26 字段），**无预聚合** |
| 有费用 | ✅ 有（价格目录、编码套餐积分、USD→CNY） | ❌ 无 cost 概念 |
| 快照实况 | **22,094 calls / 21,628 ok / 466 fail / 2,537,228,106 tokens**；62 桶；231 小时桶（11-04T20:00→12-04T20:00）；since 2026-08-08 | **104,355 条事件 / 35 模型桶**；since 2026-07-25T00:46 |
| 前端消费 | `StatsSection.tsx` 5 KPI + 按引擎分组表 + 用量趋势；`RuntimePage.tsx:1620+`「调用统计」块 | 仅经 `GaeaUsageOverview` → `StatsSection.tsx:98-159`「云端/本地分流」卡 |

> **量级关系**：B 是 A 的 4.7 倍。原因是 B 含 herdsman 桌面 UI 直连、其它应用直连、以及所有
> embedding/rerank/tts/asr 调用；A 只含 gaea 自己发起的。
> **交集**：gaea 调 herdsman 时 A 记一条（`engine=herdsman`，实测 990 次），B 也记一条
> （`entrypoint=openai-compatible-api`）。**A 的 herdsman 桶 ⊂ B**。

---

## 二、UI 版式（模型中心 → 模型调用统计）

### 2.1 页面分块总览

现有 `StatsSection.tsx`（441 行）从上到下已经是：

```
[工具条]  统计自…  价格目录…        | 排序(调用最多/Token最多/费用最高)  刷新  清空统计
[分流卡]  云端/本地占比条 + 云端费用 + 本地用量 + 已节省 + KV 命中率     ← 唯一用 B 的地方
[KPI 5]   总调用 / Token 用量 / 估算费用 / 成功率 / 平均耗时            ← 全部 A
[引擎小计] 按引擎 → Token / 估算费用                                   ← A
[趋势双图] 请求趋势 + Token 趋势（今日/7d/30d）                        ← A
[引擎分组] 每个引擎一块：4 指标头 + 模型明细表（6 列，含费用/积分）      ← A
```

**要新增的区块（B 专属）插在 `:159` 之后、「KPI 5」之前**，用一条分隔标题与 A 的部分隔开：

```
[新] Herdsman 本地遥测   ← 全部来自 B，不含费用、不与 A 相加
     ① 范围 tab：24 小时 / 最近 7 天 / 最近 30 天   +  数据截止时间 chip  +  刷新
     ② 核心指标 6 卡
     ③ 请求趋势（uPlot 三线：请求 / 失败 / 平均延迟，双 y 轴）
     ④ 运行时分布（横条榜 top 6）  |  能力分布（表 4 列 top 6）
     ⑤ 错误分布（表 2 列 top 10）  |  模型排行（榜 top 6）
     ⑥ 按模型统计（表 8 列）
```

### 2.2 区域 → 图表/表格 → 字段映射

数字标「B」= herdsman 本地遥测；标「A」= gaea 自有记录。**同一屏内不混算。**

| # | 区域 | 形态 | 字段来源（B 的后端字段） | 备注 |
|---|---|---|---|---|
| ① | 工具条 | 3 tab + chip + 刷新 | tab → `range`（`24h`/`7d`/`30d`）；chip ← `from`/`to` | 三个值都是 herdsman 合法值，别再自造 `today`/`d7` |
| ② | 核心指标 6 卡 | KPI 网格 | 见 §2.3 | 卡 2/4/5 是新增口径（错误率/分位/TTFT） |
| ③ | 请求趋势 | uPlot 折线 640×200，双 y 轴 | `time_series[].bucket / .requests / .failed_requests / .avg_duration_ms` | 现有 `RequestsTrendChart` 只有 calls/failures，**需新增** `LatencyTrendChart` |
| ④a | 运行时分布 | 横条榜 top 6，条宽 `req/max`（下限 3%） | `runtime_breakdown[].key / .requests` | key 形如 `llama.cpp/standard` |
| ④b | 能力分布 | 表 4 列 top 6 | `capability_breakdown[].key / .requests / .avg_duration_ms / .total_tokens` | 9 个能力枚举 |
| ⑤a | 错误分布 | 表 2 列 top 10 | `error_breakdown[].key / .requests` | key 形如 `upstream:server_error` |
| ⑤b | 模型排行 | 排名榜 top 6，前三名彩色徽章 | `top_models[].key / .requests / .avg_duration_ms / (input_tokens+output_tokens)` | — |
| ⑥ | 按模型统计 | 表 **8 列** | `model_breakdown[]` 全行 | 见 §2.4 |

### 2.3 核心指标 6 卡

| 卡 | label | value | hint | 格式 |
|---|---|---|---|---|
| 1 | 总调用 | `total_requests` | `成功 {success_requests}` | 千分位 |
| 2 | 错误率 | `failed_requests / total_requests` | `取消 {canceled_requests}` | `1 位小数 %`；分母 0 → `0%` |
| 3 | Tokens | `total_tokens` | `输入 {input_tokens} · 输出 {output_tokens}` | 千分位 |
| 4 | P95 | `latency_percentiles.p95` | `P99 {latency_percentiles.p99}` | `round() ms` |
| 5 | TTFT | `avg_ttft_ms` | `TPS {avg_output_tps}` | `round() ms`；TPS `toFixed(1)`，0 → `0` |
| 6 | 自动启动 | `auto_started` | `流式 {stream_requests}` | 千分位 |

> 「错误率」的分母是 `total`（**含** canceled），所以 `成功率 + 错误率 ≠ 100%`（差 canceled 份额）。
> 这是上游原样口径，**不要「修」成互补**，否则与 herdsman 面板对不上。

### 2.4 「按模型统计」8 列

| 列 | 字段 | 规则 |
|---|---|---|
| 模型 | `model_breakdown[].key` | 缺失归 `unknown` |
| 调用 | `.requests` | 千分位 |
| 成功率 | `.success_requests / .requests` | `>=95%` 绿；否则红；分母 0 → `0%` |
| 失败/取消 | `.failed_requests` + ` / ` + `.canceled_requests` | — |
| 流式 | `.stream_requests` | 0 → `—` |
| 输入 | `.input_tokens` | 人读化 K/M/B |
| 输出 | `.output_tokens` | 0 → `—` |
| 缓存 | `.cached_tokens` | 0 → `—`；否则 `+{n}` |

### 2.5 空 / 加载 / 失败态

| 态 | 条件 | 呈现 |
|---|---|---|
| 加载 | 首次 | **块内骨架**（4 条灰条），不要用整页 spinner，避免与 A 的 KPI 抢视觉 |
| 空 | `total_requests === 0` | 图标 + `暂无本地调用记录` + 副文案「Herdsman 发起调用后这里会出现统计」（**不要**复用 A 的空态文案，避免用户误以为 gaea 没统计） |
| 失败 | 读文件失败 / `Error` 字段非空 | 内联告警条 + `重试`；**不隐藏 A 的部分**（A 与 B 数据源独立） |
| 局部空 | 某个 breakdown 数组为空 | 该卡显示 `—`；错误分布显示 `当前区间无错误记录` |

### 2.6 i18n

gaea 前端是中文单语（`StatsSection.tsx` 全中文硬编码，无 i18n 框架），所以**照现状写中文**即可。
需要与上游语义对齐的 4 个词：

| gaea 中文 | 上游简体原词 | 说明 |
|---|---|---|
| 总调用 | 总调用 | 一致 |
| 错误率 | 错误率 | 一致（分母含 canceled） |
| 自动启动 | 自动启动 | 冷启动计数，别写成「自动加载」 |
| TTFT | TTFT | 保留英文缩写，上游也未翻译 |

### 2.7 与 A 的视觉分界（必须做）

两块数据同源不同口径，并排出现会被当成同一件事。做法：

1. 新块用**独立面板**（`mc-panel`），标题带来源徽标：`Herdsman 本地遥测 · 本机全史`；
2. 块内右上角常驻一行小字：**`含 Herdsman 桌面端与其它客户端的直连调用，与上方 gaea 自有记录不可相加`**；
3. 分流卡（现有）保持原位不动 —— 它是**唯一**允许 A+B 同框的地方，且已有二选一保护。

---

## 三、落点清单（文件:行 + 一句话，按实现顺序）

### 阶段 1：后端解析与口径（`internal\app\herdsman_stats.go`）

| 序 | 位置 | 改动 |
|---|---|---|
| 1 | `:45-58` `herdsmanStatEvent` | 补齐 14 个字段：`capability, entrypoint, http_status, variant_id, error_type, error_stage, total_tokens, cached_tokens, params, prompt_ms, predicted_ms, stream, auto_started, request_id` |
| 2 | `:19-34` `HerdsmanModelStat` | 加 `canceled, total_tokens, cached_tokens, stream_calls, auto_started, last_error_stage, p50/p90/p95/p99, ttft_p50/p90/p95/p99`；`avg_duration_ms` 类型改 `float64` |
| 3 | `:88-92` status 判定 | 改三分支：`succeeded` / `failed` / `canceled`，canceled 单列（**现在 `else` 把 canceled 算 failed**） |
| 4 | `:132-134` avg 计算 | 分母从 `s.calls` 改成「有 duration 的条数」；去掉 `int64` 整除 |
| 5 | `:96-107` ttft/tps | 保持 `>0` 过滤即可（实测 `>0` 与「字段非空」等价，因 0 值不写）；但 TTFT 要额外收集原始值数组供分位用 |
| 6 | `:79-81` 空 model | 不再 `continue` 丢弃，归到 `unknown` 桶（实测全量 15 条全 failed，丢弃会让失败数偏低） |
| 7 | `:182` 读盘 | `os.ReadFile` 全量 → `bufio.Scanner` 流式 + 环形缓冲只留末尾 `N` 行（`N` 默认 20000，对齐上游 cap，可配） |
| 8 | 新函数 | `percentileLinear(vals []float64, q float64) float64`：`pos=(n-1)*q`，`v=lo+(hi-lo)*(pos-lo)`；`n==0 → 0` |
| 9 | 新类型 | `HerdsmanStatsSummary`：与 HTTP 同构 25 字段（顶层聚合 + `time_series` + 5 组 breakdown） |
| 10 | 新函数 | `buildTimeSeries(events, gran)`：桶 = **绝对时间截断**（Go `t.Truncate(gran)`），`gran = range=="24h" ? time.Hour : 24*time.Hour`，空桶**不补** |
| 11 | `:177` `HerdsmanModelStats()` | 加 `range string, model string` 入参；非法 range 回落 `7d`；`model` 精确等值（不归一 `unknown`） |

> **第 10 条是本方案唯一的「反直觉」点**：`7d`/`30d` 的日桶是 **UTC 日边界**（Go `Truncate` 以零时刻
> 截断，与事件时区无关），渲染成本地偏移后长得像 `2026-11-28T08:00:00+08:00`；`24h` 才是小时桶。
> 别改成「本地日」——那样与 herdsman 面板错位 8 小时。

### 阶段 2：绑定与前端类型

| 序 | 位置 | 改动 |
|---|---|---|
| 12 | `internal\app\bindings_model.go:44` | 新增 `HerdsmanStatsSummary(range, model string) (HerdsmanStatsSummary, error)` |
| 13 | `frontend\src\api\engines.ts:197` | `HerdsmanModelStats` 类型补新字段；新增 `HerdsmanStatsSummary` 接口 + `getHerdsmanStatsSummary(range, model?)` |
| 14 | `frontend\src\pages\modelcenter\hooks\useStatsState.ts` | 新增 `herdsmanRange` / `herdsmanStats` / `loadHerdsmanStats()`（与 `loadCallStats` **并列**，不合并、不共享 loading） |

### 阶段 3：UI

| 序 | 位置 | 改动 |
|---|---|---|
| 15 | `frontend\src\pages\modelcenter\StatsSection.tsx:159` 之后 | 插入「Herdsman 本地遥测」面板（§2.1 的 ①–⑥） |
| 16 | `frontend\src\pages\modelcenter\charts.tsx` | 新增 `LatencyTrendChart`：双 y 轴（左 `requests` 折线 + `failed_requests` 折线，右 `avg_duration_ms` 折线）；现有 `RequestsTrendChart` 无第二轴 |
| 17 | `frontend\src\pages\modelcenter\modelcenter.css` | 复用 `mc-panel` / `mc-kpi` / `mc-table` 现有类；只补 2 个：`.mc-localstats-note`（来源声明行）、`.mc-kpi-grid-6`（6 列自适应） |

### 阶段 4：一个已验证的口径 bug（顺手修）

| 序 | 位置 | 改动 |
|---|---|---|
| 18 | `internal\app\gaea_usage_overview.go:56-58` `cloudEngineSet` | 补 `opencode-zen`。实测 gaea `model_stats.json` 里有 `opencode-zen`：148 calls / **6,501,269 tokens**，当前落进 `default` 分支被算成「本地免费用量」→ `Savings.WouldCostCloud` 把这 650 万 token 折成「省下的钱」，虚高。同时复核 `strata / tianxuan / whirl` 的归属（本次未能判定是本地还是云端） |

**不需要改的**（明确保留现状）：

- `internal\app\gaea_usage_overview.go:97-113` 的「有 B 就丢 A 的 herdsman 桶」二选一分支 —— 这是正确的防重复计数设计；
- `internal\modelengine\stats.go` 全部 —— A 的口径（费用/积分/编码套餐）是 gaea 独有能力，不要动；
- `RuntimePage.tsx` 的「调用统计」块 —— 契约注释（`:44-46`）已写明它用 `RuntimeMonitor` + `GetModelCallStats`，属于运行监测，不该塞本地遥测。

---

## 四、实现顺序与理由

```
① 后端口径（1–11）   ← 先做，因为前端版式完全由字段决定；且这一步做完就能用脚本对账
② 绑定 + 类型（12–14）← 机械工作，1 小时量级
③ 一个视图先打通（15 + ②③ 两块）← 先出「6 卡 + 请求趋势」，能立刻肉眼验收
④ 其余 4 块（④⑤⑥）  ← 都是纯展示，可并行
⑤ 顺手修 cloudEngineSet（18）← 独立一行改动，随时可做
```

**为什么后端必须先做**：`herdsman_stats.go` 现在的 `canceled` 混入 `failed` 会让成功率**系统性偏低**；
如果先做 UI，画出来的成功率是错的，验收时会被误判成「UI 算错」。先在 Go 侧把口径对齐
（用 `analyze-usage-stats.py` 的对账结果做单测夹具），UI 才有可信数据源。

---

## 五、验收判据

### 5.1 口径等价（硬指标）

对同一台机器、同一时刻（±30 s）取 `GET http://127.0.0.1:8080/v1/model-stats/summary?range=<r>`
与 gaea 自算结果对比：

| # | 判据 | 容差 |
|---|---|---|
| 1 | `success_requests / failed_requests / canceled_requests / input_tokens / output_tokens / total_tokens / cached_tokens / auto_started` 全等 | 整数完全相等 |
| 2 | `avg_ttft_ms / avg_output_tps` 相等 | 相对误差 ≤1e-9 |
| 3 | `latency_percentiles.p50/p90/p95/p99`、`ttft_percentiles.*` 相等 | 相对误差 ≤1e-6 |
| 4 | `time_series` 桶数相等；每桶 `requests/success_requests/failed_requests/total_tokens/avg_duration_ms` 相等 | 桶数严格相等；数值同上 |
| 5 | `avg_duration_ms` 相等 | **注意分母是「有 duration 的条数」**；实测 7d 窗口 20000 条里只有 19602 条有值，用 20000 当分母会差 2% |
| 6 | `avg_output_tps` 必须是**宏平均** `mean(predicted_tps)`；微平均 `Σout/Σ(predicted_ms/1000)` 会高 ~1.2 | 用微平均即判失败 |
| 7 | `model` 缺失的事件落入 `unknown` 桶（不被丢弃） | 该桶 requests > 0 |
| 8 | `stream_requests + non_stream_requests == total_requests` | 严格相等（省格式布尔） |

> **不要拿 20000 封顶当验收目标**：20000 是 herdsman 的内存保护措施，gaea 全量自算得到 10 万+ 是
> **正确的**。要做的是在 UI 上标「本机全史」，并在需要与 herdsman 面板对照时单独按 cap 口径算一份。

### 5.2 参数语义

| # | 输入 | 期望 |
|---|---|---|
| 9 | `range=24h` | 小时桶（不是日桶），窗口 = 24 h |
| 10 | `range=7d` / `30d` | 日桶，桶起点 = **UTC 日**（本地渲染为 `T08:00:00+08:00`） |
| 11 | `range=1d` / `14d` / 空串 | 回落 `7d` |
| 12 | `model=不存在的模型` | `total_requests=0`、所有分位 `0`（**不是 null**）、所有数组 `[]` |
| 13 | `model=unknown` | 返回 0（`unknown` 只是 breakdown 的展示归并，过滤按原始字段） |

### 5.3 性能与稳定性

| # | 判据 |
|---|---|
| 14 | 42 MB / 10 万行下 `HerdsmanModelStats()` 单次 ≤300 ms（现状 `os.ReadFile` + 全量 `json.Unmarshal` 明显更慢） |
| 15 | 内存峰值不随文件大小线性增长（流式 + 定长环形缓冲） |
| 16 | `events.jsonl` 不存在 / 无读权限 / 出现坏行：返回 `Error` 字段 + 空 `per_model`，**不 panic**；坏行跳过不中断 |
| 17 | 文件正在被追加写时读取不报错（只读、按行切分、容忍末尾半行） |
| 18 | BOM 兼容（上游文件可能带 UTF-8 BOM，现有 `:63` 的 `TrimPrefix` 要保留） |

### 5.4 UI

| # | 判据 |
|---|---|
| 19 | `total_requests === 0` 时新块整体不渲染（与 herdsman 空态一致），且**不影响 A 的 5 个 KPI 显示** |
| 20 | 加载中显示块内骨架，不闪空态 |
| 21 | 新块右上角常驻来源声明（含「不可相加」提示） |
| 22 | 「按模型统计」表 8 列齐全；`stream/output/cached` 为 0 时显示 `—` 而非 `0` |
| 23 | 请求趋势图为双 y 轴：延迟线用右轴，否则延迟（毫秒级上万）会把请求数（百级）压成直线 |
| 24 | 切换 range tab 只重取 B，不重取 A（避免 30 s 轮询与手动切换互相触发） |

### 5.5 回归

| # | 判据 |
|---|---|
| 25 | `internal\app\herdsman_stats_test.go`（现有 3 个用例）继续通过；新增夹具覆盖 canceled / 空模型 / 分位 / 小时桶 |
| 26 | `gaea_usage_overview_test.go`（现有 5 个用例）继续通过；新增 `opencode-zen` 归云端的用例 |
| 27 | `frontend` 侧 `StatsSection.test.tsx`（现有）继续通过；新增本地遥测块的空态/满态 2 个用例 |
| 28 | `node scripts\check-docs.mjs` 通过（**注意**：本文档新增后需在 `docs/README.md` 登记，见文末「索引登记」） |

---

## 六、风险与未决

| # | 风险/未决 | 影响 | 处置 |
|---|---|---|---|
| 1 | 窗口过滤字段（`started_at` vs `ended_at`）上游未判定 | 边界事件归属可能差几条 | 用 `started_at`（上游 7d/30d 桶与它一致），并在注释标「未取证」 |
| 2 | `top_models` 是否另有上限（top 5？） | 若上游其实截断，gaea 全量返回会让「模型排行」多几行 | 无害，排行本来就取 top 6 |
| 3 | `events.jsonl` 持续增长（取证 20 分钟 +417 行） | 全量自算成本随时间长；cap 又会丢历史 | 建议 `N` 可配 + UI 标「本机全史（截至 T）」 |
| 4 | `strata / tianxuan / whirl` 是本地还是云端 | 分流卡的「云端/本地」归属与「已节省」金额 | 需查 gaea 引擎定义，本轮未判定 |
| 5 | gaea 侧 `herdsman` 引擎的 990 次与 B 的 10.4 万次关系 | 用户会问「为什么差这么多」 | 已在 §2.7 要求 UI 常驻来源声明 |
| 6 | 半小时时区（+05:30）下小时桶错位 | 海外部署时 24h 图错位 30 分钟 | 上游同款问题；建议 gaea 自己按本地小时截断（比上游更正确），但要声明「此处与上游有意不同」 |

---

## 七、索引登记（提交前必做）

`scripts\check-docs.mjs` 要求 `docs/` 顶层 `*.md` 必须登记进 `docs/README.md`，否则报
「孤儿文档」+「自述顶层文档 N 份，实际 N+1 份」。本次按任务要求**未改动 `docs/README.md`**。

实测（2026-12-04 21:1x）`node scripts\check-docs.mjs` 现状：

```
docs 顶层文档 82 份 …
FAIL  docs/README.md 未登记：gaea-image-generation-implement-2026-12.md,
                            gaea-usage-stats-implement-2026-12.md
仓库卫生守卫 FAIL
```

两个孤儿：本文 + 并行的 image-generation 文档（非本任务产物）。提交前需补三处：

1. `docs/README.md` 顶层文档表加一行（照 `:60` 的格式）：

   ```
   | gaea-usage-stats-implement-2026-12.md | Herdsman「调用统计」→ gaea 接入方案（2026-12-04：26 字段指标字典 / 聚合定义式 / 与 /v1/model-stats/summary 的 582 项逐字段对账 0 差异 / 9 区域 UI 版式 / 18 处落点（文件:行）/ 10 条验收判据；证据在 `C:\AI\re\herdsman-0.9.1\`） |
   ```

2. 同表按字母序把 `gaea-image-generation-implement-2026-12.md` 一并登记（或删除该文件）；
3. 若 README 有「顶层文档 N 份」的计数陈述，同步改为实际份数（`check-docs.mjs:90-97` 会校验）。


---

## 附：上游证据索引

| 证据 | 路径 |
|---|---|
| 上游完整规格 | `C:\AI\re\herdsman-0.9.1\docs\herdsman-usage-stats-contract.md` |
| 指标字典（机器可读，26 字段） | `C:\AI\re\herdsman-0.9.1\work\stats-metrics.json` |
| 逐字段对账（582 项，0 差异） | `C:\AI\re\herdsman-0.9.1\work\stats-reconcile.json` |
| 复跑脚本 | `C:\AI\re\herdsman-0.9.1\scripts\analyze-usage-stats.py` |
| HTTP 响应原文 | `C:\AI\re\herdsman-0.9.1\evidence\stats\http-summary-7d.json` |
| 自算结果与采样分母 | `C:\AI\re\herdsman-0.9.1\evidence\stats\self-computed-7d.json` |
| gaea 现口径复刻结果 | `C:\AI\re\herdsman-0.9.1\evidence\stats\gaea-style-full-file.json` |
| gaea 本地统计快照 | `C:\AI\re\herdsman-0.9.1\evidence\stats\gaea-model-stats-snapshot.txt` |
| 统计页组件源码切片 | `C:\AI\re\herdsman-0.9.1\evidence\stats\frontend-modelstats-panel-L14785.txt` |
