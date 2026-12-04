# gaea 绘梦 · Herdsman 出图契约对齐与实现方案（2026-12）

> 上游取证：`C:\AI\re\herdsman-0.9.1\docs\herdsman-image-generation-contract.md`
> 机器可读：`C:\AI\re\herdsman-0.9.1\work\image-params.json`
> 上游版本：Herdsman `v0.9.1-0-g568a5b81`，模型 `zimage-turbo`（`aidaptiv-dit` / `sd-cpp`）
> 本文只读核验 gaea 现状后写的缺口清单 + 实现顺序，**不含任何代码改动**。

---

## 一、一句话结论

gaea 已有完整的出图链路（`ImageGenPage` → `GenerateFreeImage` / `GenerateMedia` → `ai.ImageGenerationRequest`
→ `OpenAIImageBackend`），**但发给 herdsman 的报文只有 5~8 个字段是对端认识的**。
最要命的三条不是「没做功能」，而是「做了但静默失效」：

1. `negative` ≠ `negative_prompt` → 负向提示词从来没生效过（不报错）。
2. `lora:"a,b"` ≠ `loras:[{path,multiplier}]` → LoRA 从来没生效过（不报错）。
3. `denoise` ≠ `denoising_strength`，且 img2img 分支用的是独立 5 字段 struct → 0.65 是个空约定。
   另外 `edit` 走 multipart，herdsman 只吃 JSON → 编辑链路直接 400。

所以这一轮的主线不是「加板块」，是**把报文对齐 + 把参数分层的 UI 口径立起来**。

---

## 二、现状对照表（gaea 发的 vs herdsman 认的）

### 2.1 文生图 `POST /v1/images/generations`

gaea 报文由 `internal\ai\image_openai.go:75` 的 `json.Marshal(req)` 决定，字段来自
`internal\ai\types.go:261` 的 `ImageGenerationRequest`。

| herdsman 字段 | 类型 | gaea 现状 | 判定 |
|---|---|---|---|
| `model` | string | ✅ `Model` | 通 |
| `prompt` | string | ✅ `Prompt` | 通 |
| `n` | int | ✅ `N` | 通 |
| `size` | string | ✅ `Size` | 通 |
| `seed` | int64 | ✅ `Seed` | 通 |
| `response_format` | string | ✅ `ResponseFormat` | 通（需确认 handler 是否置值） |
| `negative_prompt` | string | ❌ 发的是 `negative` | **静默失效** |
| `steps` | int | ❌ 无对应字段 | 永远用 launch 默认 9 |
| `cfg_scale` | float64 | ❌ 无对应字段 | 永远用 launch 默认 1 |
| `sampling_method` | string | ❌ 无对应字段 | 永远引擎默认 |
| `scheduler` | string | ❌ 无对应字段 | 永远引擎默认 |
| `loras` | `[]ImageLoraRequest` | ❌ 发的是 `lora` 字符串 | **静默失效** |
| `workspace_id` | string | ❌ 无对应字段 | history 无法分组 |
| `request_id` | string | ❌ 无对应字段 | 进度事件无法归因 |
| `quality` / `style` | string | ❌ 无 | 上游语义 unknown，可先不填 |

### 2.2 图生图 `POST /v1/images/img2img`

gaea 报文由 `image_openai.go:254` `buildImg2ImgBody` 决定，struct `img2imgRequest` **只有 5 个字段**：

```go
// internal\ai\image_openai.go:245
type img2imgRequest struct {
    Model  string `json:"model,omitempty"`
    Prompt string `json:"prompt"`
    Image  string `json:"image"`
    N      int    `json:"n,omitempty"`
    Size   string `json:"size,omitempty"`
}
```

herdsman 的 `ImageEditRequest`（img2img 与 edits 共用）还认：`steps`、`cfg_scale`、
`sampling_method`、`denoising_strength`、`loras`、`extra_images`、`workspace_id`、`mask`。
**gaea 一个都没发。**

注意 herdsman 的 img2img/edit **没有** `seed`、`scheduler`、`negative_prompt` ——
图生图天然不可复现，别在 UI 上给「固定种子」的假承诺。

### 2.3 指令编辑 `POST /v1/images/edits`

`image_openai.go:106 editImage` 发 **multipart/form-data**（model/prompt/n/size/image/mask）。
herdsman 实测：`400 {"message":"Invalid request: EOF"}` —— 它只吃 JSON。

> 允许范围：这条 `editImage` 是给「Qwen-Image-Edit 系云端网关」写的，对那类网关 multipart 是对的。
> 所以不要改掉它，**给 herdsman 加 JSON 分支**。

---

## 三、参数分层：必须落到 gaea

### 3.1 分层事实（来自上游三证据交集）

| 键 | 启动级值（launch options） | 模型卡同义键 | 请求级可覆盖 |
|---|---|---|---|
| `steps` | 9 | `default_steps: 9` | ✅ |
| `cfg_scale` | 1 | `cfg_scale: 1` | ✅ |
| `width` | 1024 | `default_width: 1024` | ✅（经 `size`） |
| `height` | 1024 | `default_height: 1024` | ✅（经 `size`） |
| `diffusion_model` | `z_image_turbo-Q4_K.gguf` | — | ❌ 只能重启 |
| `vae` | `diffusion_pytorch_model.safetensors` | — | ❌ 只能重启 |
| `llm` | `Qwen3-4B-Instruct-2507-Q4_K_M.gguf` | — | ❌ 只能重启 |
| `diffusion_fa` | `true` | — | ❌ 只能重启 |
| `offload_to_cpu` | `false` | — | ❌ 只能重启 |
| LoRA 文件集 | 启动时装载 | — | ❌ 重启才装载（权重可请求级调） |

判据：模型卡把 launch 里那批数字命名成 `default_*`，这就是「launch 值 = 请求默认值」的书面证据。

### 3.2 gaea 该怎么分开呈现

> **请求级给控件；启动级给「需重启」提示；两者永不放同一个面板。**

| 类别 | 字段 | 呈现 | 落点 |
|---|---|---|---|
| 请求级 | `prompt` `negative_prompt` `size(steps/cfg/seed)` `sampling_method` `scheduler` `loras[].multiplier` `workspace_id` `n` | 绘梦主面板 + 高级抽屉，改完立刻生效 | `frontend\src\pages\ImageGenPage.tsx`（`ControlPanel` / 高级参数区） |
| 启动级 | 自定义底模 `diffusion_model`、`vae`、`llm`、`diffusion_fa`、`offload_to_cpu`、LoRA 文件集 | 只读展示 + 跳转按钮；改动后挂黄条「需重启当前模型后生效」 | `frontend\src\pages\modelcenter\ImageSection.tsx`（新增 ZImage 区块） |
| 混合 | LoRA | 未装载的 LoRA：灰checkbox + 「重启后生效」徽标；已装载：可勾选 + 权重滑杆 0–2 | 绘梦高级抽屉 |

黄条文案直接照抄上游口径：「ZImage 模型选择已变更，需重启当前模型后生效。」
后端动作语义 = `models.stop` → `models.start`（gaea 现有引擎启停绑定，不新增绑定）。

### 3.3 UI 版式（建议照抄上游分区，gaea 已有组件可复用）

| 区域 | 控件 | 请求字段 | 默认 |
|---|---|---|---|
| 提示词区 | 多行 textarea，autosize 3–8 行，Enter 提交 / Shift+Enter 换行，右下 `len / 1000` | `prompt` | 空 |
| 尺寸区 | 一个按钮（比例图标 + `1024×1024`）开 popover；chips `1:1 / 16:9 / 9:16 / 4:3 / 3:4 / 自定义`；自定义 W/H `el-input-number` 64–2048 step 8 | `size` | `1:1` = `1024x1024` |
| 高级抽屉 | 负面提示词 textarea（2–4 行） | `negative_prompt` | `""` |
| | 步数 `1–80` | `steps` | 9 |
| | CFG 开关 + `0.1–6` step 0.1（关时不下发） | `cfg_scale` | 关 / 1 |
| | Sampler 下拉 12 项（每项一行说明） | `sampling_method` | `euler` |
| | Scheduler 下拉 10 项 | `scheduler` | `discrete` |
| | 种子 `-1 .. 9007199254740991` | `seed` | `-1` |
| | ZImage 底模单选（**启动级**，带需重启提示） | — | 默认模型 |
| | LoRA 复选 + 权重 `0–2` step 0.05 | `loras[{path,multiplier}]` | 0.8 |
| 底栏 | 尺寸按钮 + 高级参数按钮 + 后端运行时 chip + 生成按钮（`生成图片` / `加入队列`） | — | — |
| 进度/队列 | 活动任务条（进度条 + `%` + prompt + 取消）× + 排队列表（`排队中 · 第 N 个` + 移除） | — | — |
| 结果画廊 | 搜索 + 视图切换（瀑布流默认 / 网格 / 列表）+ 悬浮（下载/复制/删除） | — | 瀑布流 |
| 历史侧栏 | `GET /v1/images/history?limit=80&workspace_id=` | `workspace_id` | `game-assets` |

「非默认值」红点判据（照抄）：

```
negative_prompt 非空 || steps≠9 || cfgScaleEnabled || sampling_method≠"euler"
|| scheduler≠"discrete" || seed≠-1
```

### 3.4 状态机（gaea 侧要对齐的）

```
idle ─提交─▶ queued ─▶ preparing ─┬─▶ model_loading ─▶ model_ready ─┐
                                  └─▶ （模型已 running）直接 generation  │
                                                                        ▼
                     generation_start ─▶ sampling ─▶ generation_complete
                                              └────▶ generation_error（1.6 s 后隐藏）
```

- 冷启动在 `model_loading` 阶段，进度被压到 **≤99%**，100% 只由 `generation_complete` 给。
  上游实测冷启动 **19.5 s**（历史 10~60 s）→ gaea 侧超时给 **≥60 s，建议 180 s**。
- 进度来源是 **Wails 事件 `image_generation_progress`**（`{request_id, model_name, phase, progress, message}`），
  不是 HTTP。gaea 没有这条事件通道 → 只能做「假进度 + 耗时计时」，UI 上不要画百分比骗人，
  或者用 `elapsed / 20s` 的乐观条并标注「估算」。
- 错误文案映射：`/model is not installed/i` → 「图片生成模型尚未安装」；
  `AbortError` / `generation canceled` / `context canceled` → 静默转「已取消」；
  `data[]` 既无 `url` 也无 `b64_json` → 「图片生成失败：未返回图片数据」。

---

## 四、custom-models / loras / history / cache 四件

| 能力 | gaea 现状 | 建议挂点 |
|---|---|---|
| `custom-models` 自定义底模 | **无**（`ImageSection` 只有 backend/model/saveDir） | `frontend\src\pages\modelcenter\ImageSection.tsx` 新增「ZImage 底模」区块：列表 / 导入（`*.gguf;*.safetensors`）/ 选择 / 删除 / 开目录 + 需重启提示。选择结果写回引擎启动参数，不走请求体。 |
| `loras` | **只有 ComfyUI**（`ImageGenPage.tsx:412` `loraOptions` 只在 comfyui 下给） | 复用同一 LoRA UI 组件，数据源按 backend 分流：herdsman → `GET /v1/images/loras?model=` + `POST /v1/images/loras/import` / `DELETE`。注意对端无 LoRA 时返回 `{"data":null}`（不是 `[]`）。 |
| `history` | **无 herdsman 侧**；gaea 用自己的 `ImageHubAssets` 台账 | 二选一：(a) 绘梦侧栏加「Herdsman 历史」tab；(b) 只做一次性导入到台账（推荐，避免两套历史打架）。**注意 history 里的 `url` 硬编码 `http://127.0.0.1:8080`，要按配置 baseURL 重拼。** |
| `cache/:filename` | `image_openai.go:173 parseImageResponse` 已能把 `url` 下载转 data URL | 保留。注意对端「文件不存在」回的是 **19 B 纯文本 `404 page not found`** 而不是 JSON，判错要看 Content-Type。 |
| `paste-temp` / `local-preview` | 无 | 「剪贴板图直接进参考槽」时再做，优先级最低。 |

---

## 五、`refImages>0 才发 img2img` + `denoise 0.65` 约定核对

### 5.1 门控：仍然正确，保留

| 证据 | 内容 |
|---|---|
| `internal\app\image_handler.go:567` | img2img 只允许 `comfyui` / `herdsman` |
| `internal\app\image_handler.go:570` | `mode=="img2img" && InitImage=="" && len(RefImages)==0` → 报错 |
| `internal\ai\image_openai.go:66` | `InitImage` 空时取 `RefImages[0]` 作图生图种子 |
| 上游契约 | `/v1/images/img2img` 的 `image` 是 `binding:"required"`（实测 `POST {}` → 400 `Key: 'ImageEditRequest.Image' … 'required'`） |

三处一致：**先有图再发 img2img** 这条门控与对端契约吻合，不需要改。

### 5.2 denoise 0.65：对 herdsman **完全无效**

| 事实 | 证据 |
|---|---|
| 字段名不是 `denoise` | 类型探针：`denoise` / `strength` 在 img2img/edit 上均 **absent**，真名是 `denoising_strength`（float64） |
| gaea 的 img2img 分支根本不带它 | `image_openai.go:245` `img2imgRequest` 只有 model/prompt/image/n/size |
| `Denoise` 只到 `ImageGenerationRequest` 就被截断 | `image_openai.go:69` 走 `buildImg2ImgBody(&r)`，`r.Denoise` 无人读取 |
| 0.65 的真实消费点只有 ComfyUI | `internal\ai\image_comfyui.go:327` 缺省 0.65；`useImageGenConfig.ts:28` UI 初值；`gaea_tools.go:49` 工具描述自述「仅 ComfyUI 消费」 |

结论：
1. 「0.65」目前只是 UI 上的数字，herdsman 侧拿不到 → 想生效必须映射成 `denoising_strength`
   并发在 img2img 请求体里。
2. herdsman 的 `denoising_strength` **默认值 unknown**（要真跑一次 img2img 才知道）。
   所以「不传 = 0.65」这个假设**无证据支持**，UI 上应显示「模型默认」而不是假装 0.65。
3. `edits` 链路在 herdsman 上完全不通（multipart 400 EO）。
4. herdsman 的 img2img/edit **没有 `seed`** 字段 → 图生图不可复现；`image_handler.go:653`
   media 路径还主动 `Seed: 0`，双重不可复现。别再给「固定种子」选项。

---

## 六、实现顺序（按性价比排，每步都能单独验收）

| 序 | 动作 | 文件:行 | 验收判据 |
|---|---|---|---|
| 1 | herdsman 专用请求 DTO + 显式映射（`negative→negative_prompt`、加 `steps/cfg_scale/sampling_method/scheduler/workspace_id/request_id`） | `internal\ai\types.go:261`、`image_openai.go:75` | 抓包/日志里报文出现 `negative_prompt`；对端 history 的 `settings.negative_prompt` 不再恒 `""` |
| 2 | `loras` 数组化：`lora:"a,b"` → `loras:[{path,multiplier}]` | `image_openai.go:245`、`frontend\src\hooks\useImageGenQueue.ts:120`（loraStr） | 对端 history 的 `settings.loras` 不再恒 `null` |
| 3 | img2img 报文补字段（`denoising_strength`/`steps`/`cfg_scale`/`sampling_method`/`workspace_id`/`loras`/`extra_images`） | `image_openai.go:245-265` | 对端真出一张图，`mode=image-to-image` 且 `settings` 里有值 |
| 4 | `edit` 的 herdsman JSON 分支（保留原 multipart 给云端网关） | `image_openai.go:106` | `mode=edit` 对 herdsman 不再 400 EOF |
| 5 | UI 分层：高级抽屉加请求级控件；启动级（底模）挪到模型中心 + 需重启黄条 | `frontend\src\pages\ImageGenPage.tsx`、`pages\modelcenter\ImageSection.tsx` | 改 steps 立刻生效；改底模出现「需重启」提示且重启后生效 |
| 6 | LoRA 数据源分流（非 comfyui 也给） | `ImageGenPage.tsx:412` | backend=herdsman 时 LoRA 下拉有内容 |
| 7 | 冷启动超时与进度文案（≥60 s，冷启动阶段不显示 100%，文案「首次载入可能较久」） | `frontend\src\hooks\useImageGenQueue.ts`、`api/image.ts:38` `NewSimpleClient(10*time.Minute)` 已够 | 冷启动 19.5 s 场景不超时、不卡在 99% 假死 |
| 8 | history 消费（可选） | 绘梦侧栏 或 `ImageHubAssets` 导入 | 能列出对端历史且缩略图可显示（baseURL 重拼） |

**不建议动的**：`ai.ImageGenerationRequest` 直接改字段名（xAI / GLM / ComfyUI 共用同一 struct，
改了会连带影响三条后端）。走「herdsman 专用 DTO + 映射」更安全。

---

## 七、验收判据（可自动化）

1. **负向生效**：同一 prompt + 固定 seed，`negative_prompt=""` 与 `negative_prompt="blurry, watermark"` 两图的
   sha256 必须不同；且对端 history 的 `settings.negative_prompt` 分别为 `""` 与非空。
2. **size 生效**：请求 `size:"512x512"`，对端 history 的 `width/height` 必须是 `512/512`
   （不是 1024/1024 —— 后者说明 `width/height` 被当独立字段发了并被丢弃）。
3. **LoRA 生效**：对端 history 的 `settings.loras` 是数组且元素含 `path`/`multiplier`。
4. **steps 生效**：`steps=4` vs `steps=20` 耗时与图 hash 均不同。
5. **img2img denoise 生效**：`denoising_strength=0.3` 与 `0.9` 两图 hash 不同（当前必定相同，因为字段没发）。
6. **edit 不再 400**：`mode=edit` 对 herdsman 返回 `data[]` 非空。
7. **字段名不错**：所有报文里不得出现 `negative` / `lora`(字符串) / `denoise` / `init_image` / `ref_images`
   —— 这五个名字对 herdsman 等于不存在。
8. **不存绝对 URL**：落库的历史/台账里不得含 `127.0.0.1:8080`。

---

## 八、仍 unknown（上游没测出来的，别在 gaea 里硬编码）

| 项 | 影响 gaea 的哪块 |
|---|---|
| `denoising_strength` 默认值 | img2img UI 默认值只能显示「模型默认」 |
| `mask` 像素语义（灰度/alpha、白=重绘还是黑） | gaea 现有 `grayMaskToOpenAIMask`（白=重绘→alpha）是 **OpenAI 口径**，直接给 herdsman 可能反了 |
| `n>1` 行为（是否共享 seed） | 张数控件 |
| `response_format:"b64_json"` 响应形状 | 解析分支（当前只验证过 `url`） |
| `quality` / `style` 语义 | 不做 |
| `aidaptiv-dit` 引擎下的参数范围 | 引擎切换后的 UI 上下限 |
