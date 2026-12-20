# Gaea V5 语音输入 / 输出记录（2026-12-20）

> 用户令「使用上游内置的语音插件接入我们的本地模型，实现语音输入和输出」。
> 过程中两道纠偏：**「不要自己手搓语音编排，V4 就花了巨大代价」**、**「去看看 V4 怎么处理的编排」**。
> 现状一句话：**语音输入已通（全上游件 + 本机模型）；语音输出没有「接本机模型」的现成件，
> 现走上游出厂的 DeepSeek 云端合成，本机 Breeze 接入等上游 / 社区出件，不自研。**

## 1. 语音输入（已通）

全部是上游自带件，Gaea 只动了配置：

- bundle `@deepseek-ai/dsh-experimental-voice-input-bundle`（用户 2026-12-20 11:53 在插件页启用）。五个条目
  `speech-to-text` / `speech-to-text-sensevoice` / `api-speech-to-text` / `ui-voice-input` active，
  `speech-to-text-deepseek`（云端识别）禁用。
- 主补丁覆盖行：`speech-to-text` → `defaultProvider: sensevoice-local`、`autoOrder: [sensevoice-local]`
  （上游出厂是 auto、云端 deepseek-asr 排在本地前）——**录音不出本机**。
- 识别模型是上游 Provider 自己管的缓存：`home/speech-to-text/sensevoice/`（`model.int8.onnx` 239,233,841 字节、
  `tokens.txt`、`silero_vad.onnx`），经上游的「下载并准备」流程取得（本次经 RPC `speech/prepare` 触发，
  两个源 huggingface.co / hf-mirror.com 直连可达，约 20 秒下完），大小与 SHA-256 由上游校验；重启宿主后复用不重下。
- 入口：输入框里模型选择器与发送按钮之间的麦克风（上游挂在 `conversation.input.activity` 槽），语言提示
  中 / 英 / 粤 / 日 / 韩 / 自动。

实测（经宿主 RPC `speech/transcribe`，测试件 = Breeze 念出的句子转 16k 单声道规范 WAV）：

| 语料 | 时长 | 转写 | 推理耗时 |
|---|---|---|---|
| 今天下午三点开会，请带上方案初稿。 | 3.20s | 今天下午3点开会，请带上方案初稿。 | 94ms（重启后首跑 4.5s 含冷加载，推理 91ms） |
| The quick brown fox jumps over the lazy dog. | 2.40s | The quick brown fox jumps over the lazy door. | 71ms |

响应时间的一条已知特性（上游源码 `speech-to-text-sensevoice/src/config.ts`、`recognizer.ts`）：识别 worker 闲置 5 分钟
（`idleTimeoutMs` 出厂 300000）就回收，下一句先重载模型——实测闲置后的第一次调用总耗时约 2.5 秒（推理只占 0.09 秒），
紧接着的下一句 0.12 秒。要常驻可把该项设 0（换常驻内存），Gaea 没改。

**未核**（留给真机）：真实页面里的麦克风按钮我只走到首页启动器、没开会话，按钮在不在、手机壳里能不能用都没验。
手机侧的已知约束：局域网 `http://192.168.2.24:3094` 不是安全上下文，浏览器不给 `getUserMedia`；隧道 HTTPS 没这个问题，
但壳还得声明并放行麦克风权限（壳 1.3.0 未核）。

## 2. 语音输出（未接本机模型）

- 上游朗读 bundle `@deepseek-ai/dsh-read-aloud-bundle`（用户同日启用）：四个条目 active，出厂默认
  `defaultProvider: deepseek-tts`——**DeepSeek 云端合成，按提交字符计费**。本机的 DeepSeek 账号路由在用，
  按上游逻辑喇叭按钮应当出现（未在页面上核）；点一次才合成、才计费。Gaea 没有改这一行。
- **上游只带 DeepSeek 云端合成 Provider，没有本地合成 Provider**（上游仓库 `packages/experimental` 下
  `text-to-speech` 只有注册表与 `text-to-speech-deepseek` 一件）。
- **自带朗读为什么指不到本机 Breeze**（2026-12-20 用户追问后对源钉死）：件本身只有 `providerId` / `idleTimeoutMs`
  两个配置项；接口地址来自 DSH 凭据服务（账号走 `DEEPSEEK_BASE_URL` 或官方站，API Key 走官方站或模型路由插件连的
  部署），但请求形状写死为 DeepSeek 方言——`POST <origin>/v1/tools/tts`，请求体
  `{text, voice_id, format:'pcm', filter_markdown:false}`（`text-to-speech-deepseek/src/request.ts`）；本机 Breeze 只开
  `POST /v1/audio/speech`（OpenAI 方言，见其 `docs/server.md`），实测对 `/v1/tools/tts` 回 404。两头之间缺一个方言
  翻译，上游没带——之前手搓的桥就是这个翻译。
- **社区市场（awesome-dsh-plugin.com 索引 16,552 件，描述涉及 TTS/ASR/朗读的 283 件）没有「注册进上游
  `text-to-speech` 的本地 / OpenAI 兼容 Provider」**。语音件都是自带一套朗读管线（自己的喇叭按钮、设置页、回退链）：

| 件 | 装机 | 核实结论 |
|---|---|---|
| `dsh-xiaomi-tts`（音色工坊） | 2.1 万 | 描述写「支持 Breeze」，代码里是 **Breeze 云端 API**（`api.breeze.blue`，要 Key），不是本机 breeze-server；合成走自己的 `speechSynthesis`，只在识别侧挂上游 `speechToText`；市场标注其 HTTP 路由无 DSH 访问检查 |
| `@goodandready/dsh-tts` | 8.6 千 | 有 `custom` 引擎 = 任意 OpenAI 兼容 `/v1/audio/speech`（可指本机 Breeze），兼容 rc.2；但它是 20 家服务商 + 回退链编辑器的一整套朗读，自带按钮——装了就得停用上游朗读 bundle，免得双喇叭 |
| `@dsh-ai-providers/openai` | 4.2 千 | OpenAI 兼容的 TTS/STT 提供商框架，不挂上游语音注册表 |
| `dsh-whale-tts` / `dsh-voice-engine` / `dsh-multi-tts` 等 | 千级 | 同类：自定义 Provider + 自带朗读界面；`dsh-multi-tts` 尚未发 npm |

- 本机 Breeze-TTS-2（`breeze-server` v0.1.6，`127.0.0.1:8012`）接口事实，供日后接现成件用：`GET /health` 在根路径；
  `GET /v1/voices` 36 条声线；`POST /v1/audio/speech` 走 OpenAI 兼容 JSON，`response_format: pcm` 即流式回
  24kHz 裸 PCM；实测首包约 0.2 秒、实时率约 1.7；默认单生成槽，占用时回 409。

### 自研桥已撤

本次曾自建 `plugins/gaea-speech`（把本机 Breeze 按上游 `SynthesisProvider` 契约登记进 `text-to-speech`，约 300 行 +
34 项冒烟，真机已通）——用户令撤下：插件目录、链接、冒烟、补丁行全部移除，宿主已重启。
代码留底在仓库外 `%TEMP%\gaea-voice\removed\`（不入库）。`scripts/check-patch-yaml.mjs` 新增断言：
profile 里不得出现自建的 `gaea-*speech|tts|voice|asr` 件（负向验证过：完整登记的自建语音件会被拦）。

### 待用户定

1. 维持上游出厂：朗读走 DeepSeek 云端合成（零自研、零社区依赖，按字符计费）。
2. 等上游出本地合成 Provider（上游识别侧已有本地 SenseVoice 的先例）。
3. 装社区件 `@goodandready/dsh-tts`，用其 `custom` 引擎指本机 Breeze，并停用上游朗读 bundle——能用本机模型，
   但换的是一套社区朗读界面。

## 3. V4 语音编排回顾（用户令「去看看 V4 怎么处理的编排」）

V4（`C:\AI\wubigrok`，Wails + Go）没有上游语音件可依，整条语音线是自建的：

- **规模**（含测试）：Go 侧 `internal/voice`（实时管线 7093 行：管线 1479、轮次 545、VAD 496、sherpa-onnx cgo 绑定 399…）+
  `internal/tts`（edge / herdsman / xai / sapi / breeze 五家 + 回退链 3149 行）；前端 `frontend/src/voice` 6267 行
  （`useVoiceChatV2` 948、语音球 749、播放队列、两个 AudioWorklet）；`scripts/voice_v2` 等探针脚本 3180 行。
  合计约 2 万行。提交 3150 个里标题沾语音的约 280 个，从 2026-07-26（v5.22.0 语音聊天）一直到 2026-12-06 的清理，
  四个半月；高峰 11-04 一天 46 个、11-07 一天 28 个。
- **做的事**：全双工实时语音对话——麦克风 → VAD → 轮次控制器（推测轮次、语义 EOT）→ STT → 快模型 → 流式 TTS →
  带代际的播放路由（打断、回声门），前端是 OpenAI Realtime 风格事件协议 + 语音球界面。
- **走过的弯路**（V4 文档原话）：
  1. 先手调单点阈值（静音门、句号切分）——「停止继续微调单点阈值」；
  2. 2026-11-01 社区蒸馏：从 Pipecat / LiveKit Agents / TEN / FireRedChat / HF speech-to-speech 提架构，用 Python
     sidecar 起步——冷启动 70 秒，其中 48 秒是 torch 全家桶 import；
  3. 用户拍板「sidecar 用 Go 重写，植入 gaea 语音系统，不要再搞这种了，严重影响使用」→ 先手写一版，用户再令
     「不要手搓，看复刻源码」→ **推倒重写为上游源码同构拓扑**（六队列四阶段、代际取消照搬 `cancel_scope.py`）；
  4. 真机连续翻车（回声自打断、散文中段被掐、无声取消、答非所问、语速变快杂音）→ 逐行对源审计，台账里
     高危 2 项、中危 15 项全是「移植漏抄 / 自创机制」；
  5. 2026-11-07 用户拍板「解决不了就搁置」，当晚定位到播放面才复开收官。
- **代价的来源**：原生依赖（onnxruntime / sherpa-onnx DLL 随 exe 派发、cgo 工具链，「否则 cgo 可能静默降级成语音空壳」）、
  假麦 / 合成语料绿而真机不可用、多响应排队与客户端播放面的听感问题查不到底。
- **V4 收敛出来的纪律**（原文在 `docs/gaea-voice-upstream-audit-20261107.md`、`进度计划/gaea-voice-go-native-pipeline-20261104.md`）：
  「症状先对源再动刀，禁症状→补一层」「移植审计必须含发送循环 / 队列 / 状态机全行为面」「上游答疑优先读源码原文」
  「每改一处 → 构建 + 单测 + 探针单场景，一次一刀」。

**对 V5 的含义**：V5 有上游原生的语音 bundle，V4 那套「对齐上游、不自创」在这里就是「上游 bundle 原样用」。
上游缺的那一块（本地合成 Provider）自己补，就是重走 V4 的路；等上游或社区出件。

## 4. 验证与过程记录

- `node scripts/verify-all.mjs --checks` 8 步全绿（host smoke 16 份、panel smoke 18 场景）；`check-patch-yaml` 新增
  语音断言正负向都验过。
- 3094 于 12:20 与 12:33 两次经 `work\mem-eval\restart-3094.ps1` + `scripts\start-v5-app.ps1` 重启（第一次装桥验证、
  第二次撤桥）。11:53–11:55 还有一次不是本会话做的重启（无启动日志、令牌交接文件未更新）。
- 探针已固化成 `scripts/speech-probe.mjs`（`plugins` / `catalog` / `prepare` / `fixture` / `transcribe` / `raw` 六个子命令，
  2026-12-20 对活体逐一实测通过；cookie 只落系统临时目录、跑完即删）。它走过的信封与坑：`POST /api/<裸路由>`，`{type:'client-request', rpcId, method, payload:{args:{<参数名>:…}}}`；
  语音路由是 `speech/catalog`、`speech/prepare`、`speech/transcribe`（参数名 `providerId` / `request.audioBase64`）；
  流式 Remote（`readAloud/*`、`speech/follow`）不能走普通 POST（网关要求 stream carrier）；
  上游只认规范 44 字节头的 16k 单声道 PCM16 WAV（ffmpeg 默认输出的扩展头会被拒）；带音频的请求体要走文件
  （Windows 命令行长度上限）。
- 一次事故：探针脚本配对失败时的异常栈把带启动令牌的 URL 回显进了会话记录。启动令牌按次生效，12:33 的重启已让它
  作废；脚本已改成只报退出码与 HTTP 状态。
- 顺带看到的旧状况（非本次引入）：`[gaea-memory] 向量化不可用，本轮只走字面检索：HTTP 400`——记忆件的本地向量
  引擎报 400，未查。
