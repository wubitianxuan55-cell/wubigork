# Gaea V5 语音输入 / 输出记录（2026-12-20）

> 用户令（按时序）：
> 1. 「使用上游内置的语音插件接入我们的本地模型，实现语音输入和输出」
> 2. 「不要自己手搓语音编排！，V4 就花了巨大代价」
> 3. 「你去看看V4怎么处理的编排」
> 4. 「dsh自带的语音插件不能使用吗？他的编排不能用还是什么原因」
> 5. 「使用dsh自带插件，我们做桥，」——定界线：编排全是上游的，Gaea 只做方言翻译的桥
> 6. 「测试一下使用云端的语音速度」
>
> 现状一句话：**语音输入与输出都已通。两头的界面、调度、切段、播放全是上游件；输入用上游自带的本地
> SenseVoice，输出经一座约 390 行的桥走本机 Breeze-TTS-2。本机与云端都实测零卡顿（§2.5）。**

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

**页面已核**：聊天板块的输入框里有上游的「开始录音」按钮。**未核**：真实录音（测试用的内置浏览器里没有对着麦克风
说话）；手机侧的已知约束——局域网 `http://192.168.2.24:3094` 不是安全上下文，浏览器不给 `getUserMedia`，隧道 HTTPS
没这个问题，但壳还得声明并放行麦克风权限（壳 1.3.0 未核）。

## 2. 语音输出（已通：上游朗读 + 一座桥）

### 2.1 上游带什么、缺什么

- 上游朗读 bundle `@deepseek-ai/dsh-read-aloud-bundle` 四个条目 active：`text-to-speech`（**一份 Provider 注册表**，
  配置只有 `defaultProvider` 与保存的 `voice`）、`text-to-speech-deepseek`（合成器）、`read-aloud`（把回复切段、
  向注册表要音频的 Remote 服务）、`ui-read-aloud`（回复下方的喇叭按钮与播放器）。
- **上游整个仓库只有一件东西会发声**：`text-to-speech-deepseek`（`packages/experimental` 下对 `textToSpeech.register`
  的实现只此一处；识别侧反而自带本地 `speech-to-text-sensevoice` 与云端两件）。它是 DeepSeek 云端合成，按字符计费。
- **自带朗读为什么指不到本机 Breeze**（用户追问后对源钉死）：件本身只有 `providerId` / `idleTimeoutMs`
  两个配置项；接口地址来自 DSH 凭据服务（账号走 `DEEPSEEK_BASE_URL` 或官方站，API Key 走官方站或模型路由插件连的
  部署），但请求形状写死为 DeepSeek 方言——`POST <origin>/v1/tools/tts`，请求体
  `{text, voice_id, format:'pcm', filter_markdown:false}`（`text-to-speech-deepseek/src/request.ts`）；本机 Breeze 只开
  `POST /v1/audio/speech`（OpenAI 方言，见其 `docs/server.md`），实测对 `/v1/tools/tts` 回 404。两头之间缺一个方言
  翻译，上游没带。
- **社区市场（awesome-dsh-plugin.com 索引 16,552 件，描述涉及 TTS/ASR/朗读的 283 件）没有这座翻译的现成件**——
  没有「注册进上游 `textToSpeech` 的本地 / OpenAI 兼容 Provider」。语音件都自带一套朗读管线（自己的喇叭按钮、
  设置页、回退链），装了就得停用上游朗读界面：

| 件 | 装机 | 核实结论 |
|---|---|---|
| `dsh-xiaomi-tts`（音色工坊） | 2.1 万 | 描述写「支持 Breeze」，代码里是 **Breeze 云端 API**（`api.breeze.blue`，要 Key），不是本机 breeze-server；合成走自己的 `speechSynthesis`，只在识别侧挂上游 `speechToText`；市场标注其 HTTP 路由无 DSH 访问检查 |
| `@goodandready/dsh-tts` | 8.6 千 | 有 `custom` 引擎 = 任意 OpenAI 兼容 `/v1/audio/speech`（可指本机 Breeze），兼容 rc.2；但它是 20 家服务商 + 回退链编辑器的一整套朗读，自带按钮 |
| `@dsh-ai-providers/openai` | 4.2 千 | OpenAI 兼容的 TTS/STT 提供商框架，不挂上游语音注册表 |
| `dsh-whale-tts` / `dsh-voice-engine` / `dsh-multi-tts` 等 | 千级 | 同类：自定义 Provider + 自带朗读界面；`dsh-multi-tts` 尚未发 npm |

### 2.2 桥（`plugins/gaea-speech`）

- **只做一件事**：按上游 `SynthesisProvider` 契约（`info` / `availability` / `synthesize`）把本机 Breeze 登记成
  `breeze-local`。`lib/bridge.js` 361 行 + `lib/index.js` 26 行（含注释），`package.json` 21 行、`cordis.patch.yml`
  13 行；没有浏览器半边，不注册工具、HTTP 路由、会话页签，源码对宿主只碰 `textToSpeech`。
- **做的事**：探测 Breeze（`/health` 在根路径、`/voices` 在 `/v1` 下）→ 发布可用性 → 登记音色清单（默认
  `char_artistic` 排首位，清单变了注销重登，朗读进行中推迟到收尾）→ 每次合成把文本按 OpenAI 方言
  （`{input, voice, response_format:'pcm', stream_format:'audio'}`）交给 Breeze，把流回的 24kHz 裸 PCM 重帧成
  200 毫秒块（与上游朗读 Remote 的帧长一致）→ 失败按上游的 `SpeechSynthesisError` 分类（400 → text-rejected、
  409 重试、429/503 → rate-limited、空闲超时 → timeout、连不上 → service-unavailable 并转 failed 短间隔重探）。
- **地址来源**：条目配置 `baseUrl` → 模型中心 breeze 引擎行（`home/storages/gaea-modelcenter/engines.json` 的地址
  与启用位）→ 种子 `http://127.0.0.1:8012/v1`。模型中心里停用该引擎 = 朗读按钮不出现。
- **接线**（`home/profiles/web/package.json` + `cordis.patch.yml`）：依赖行与 bundle 各加 `gaea-speech`；主补丁
  `text-to-speech` 行 `defaultProvider: breeze-local`、云端合成行 `text-to-speech-deepseek` `disabled: true`——
  **朗读不出本机、不按字符计费**。
- **每路合成一行账**（不含文本，进宿主启动日志 `home/logs/v5-app-launch-<时间>.log`）：
  `[gaea-speech] 合成 21 字 → 168960 字节 PCM，完成（4949ms，音色 char_artistic）`——点喇叭后看这行就知道
  走没走桥。（这里的毫秒数是服务端这路请求存活的时长，含等使用方取完尾帧，不等于出声耗时；出声耗时见 §2.5。）
- **冒烟**：`scripts/host-smoke/speech-bridge.test.mjs` 34 项（回环 Breeze 替身）：就绪探测与登记、请求形状、
  PCM 逐字节一致与重帧、流式与取消、409 重试、失败分类、流中途断开、服务掉线恢复、清单变更换登记与推迟、
  地址来源三级、停用引擎、stop 注销。

### 2.3 桥的来去（同一天）

我先自建桥（真机已通）→ 第二道令「不要自己手搓语音编排」后撤掉，并把「不自研」写死成「profile 里不得挂任何
自建语音件」→ 用户追问「dsh 自带的不能用吗」→ 对源讲清：上游朗读的编排都在用，缺的只是方言翻译 → 第五道令
「使用 dsh 自带插件，我们做桥」→ 装回。

**界线**：用户反对的是编排（界面、调度、切段、播放、状态机——V4 栽的地方），不是薄适配。缺翻译可以做桥，缺编排不做。
`scripts/check-patch-yaml.mjs` 把界线钉成四条：

1. 上游语音输入与朗读两个 bundle 都在；
2. 识别与合成都钉本机、云端行禁用；
3. 自建语音件只许 `gaea-speech` 这一座桥；
4. 桥必须是桥——没有 `dsh.client`、自己的补丁只登记 `text-to-speech-breeze` 一个条目、源码里对宿主的访问只许
   `inject` / `effect` / `textToSpeech`。

负向验证（沙箱 + `GAEA_ROOT`）七种各中对应断言、原样沙箱通过：多挂 `gaea-voice`、放开云端合成、默认 Provider 改回
云端、桥加 `dsh.client`、桥源码碰 `ctx.conversation`、桥补丁多登记一条、桥被摘掉。

### 2.4 怎么验的

内置浏览器开 `127.0.0.1:3094` → 聊天板块 → 历史「问候」会话 → 回复下方是上游的「朗读」按钮（上游只在合成器 ready
时显示它——按钮出现本身就是「桥被注册表认作就绪的发声器」的证据）→ 点下去按钮变「停止朗读」→ 宿主日志出现上面那行
「合成 21 字…」→ 3.5 秒音频播完按钮复原、无失败提示。麦克风按钮同样在页面上核到（§1）。

计时法：在页面里给 `AudioBufferSourceNode.prototype.start` 挂钩，记上游播放器每次排程的时刻、音频时钟与块时长，
得到首帧延迟、到齐时间、音频时长与欠载帧数（排到队尾已空）。内置浏览器的页面级 `evaluate` 与定位器级 `evaluate`
不是同一个执行上下文，钩子与点击都走页面级。上游播放器每 200 毫秒一帧、来一帧排一帧、只留 30 毫秒提前量
（`client-ui-read-aloud/src/client/player.ts`）——出声不比播放快就会欠载，所以「到达速度」直接决定听感。

本机基线另有一支不依赖浏览器的脚本：`node scripts/breeze-timing.mjs timeline [遍数] | idle <秒,秒,…> | spaced <间隔秒> <次数>`，
直接打本机 Breeze 量首包、实时率与波动（Gaea 正在朗读时别跑，会抢生成槽）。

### 2.5 本机 vs 云端（用户令测云端）

同一条回复、同一个喇叭按钮、同一套计时点。云端 = 上游自带的 `deepseek-tts`（临时把 `defaultProvider` 切过去、放开
云端行、重启；测完切回本机）。本机 = 桥 → Breeze（GPU 空闲、连续朗读时的数值；波动见 §2.6）。

短句（21 字「你好！我是 gaea，有什么可以帮你的吗？」），各两遍：

| | 第一帧出声 | 整句音频到齐 | 播完 | 卡顿 | 音频时长 |
|---|---|---|---|---|---|
| 本机 Breeze | 0.34 秒 | 2.3 秒 | 3.9 秒 | 0 | 3.52 秒（两遍一致） |
| 云端 DeepSeek | 1.0–1.3 秒 | 1.3–1.6 秒 | 4.7–5.4 秒 | 0 | 4.12 / 3.72 秒（两遍不同） |

长回复（594 字，点后前 20 秒窗口，到点手动停）：

| | 第一帧出声 | 到达速度 | 最大到达间隔 | 卡顿 |
|---|---|---|---|---|
| 本机 Breeze | 0.39 秒 | 20 秒内到齐 33.8 秒音频 ≈ 1.7 倍实时 | 1.2 秒 | 0 |
| 云端 DeepSeek | 1.2 秒 | 6.4 秒内到齐 37.4 秒音频（首段）≈ 7 倍实时 | 0.4 秒 | 0 |

怎么读：

- **两条路都不卡**（五次读全零欠载）。本机出声 1.7 倍实时，帧间隔最大 1.2 秒也没把缓冲耗尽；云端 7 倍实时，
  整段几乎瞬间到齐。
- **GPU 空闲时本机出声更快**：首帧 0.34 秒对 1.0–1.3 秒（省掉网络往返与云端排队），短句整句听完也是本机更早
  （3.9 秒对 4.7–5.4 秒）；GPU 被占时本机首帧会到 2 秒多（§2.6），这一档云端更稳。
- **云端的优势在长文本**：音频到得快，后面每一段都不会等；本机靠 1.7 倍实时的余量也够，余量小得多。
- 云端每遍合成的音频时长不一样（4.12 / 3.72 秒），本机同一句两遍一致（3.52 秒）。
- 云端这次一共合成了两遍短句与长回复的首段，计费量很小。

### 2.6 已知特性与未核

- **本机首帧平时稳，偶尔会慢——跟 GPU 占用走**：直接打 Breeze（`scripts/breeze-timing.mjs`，不经宿主与页面），隔 8 / 12 / 16 秒
  连发 26 次，首包全在 0.17–0.20 秒（其中一段宿主侧正跑 verify-all、CPU 满载也不影响）；闲置 150 / 240 秒后同样
  0.17–0.19 秒。但 13:16–13:21 那一阵（宿主刚重启、启动器在默认浏览器里又开了一个 Gaea 页面之后）五次首包都是
  1.6–2.7 秒，之后不换任何设置自己恢复；「闲置 20 / 45 / 90 秒后慢」那三次恰好落在这一阵里，不是闲置造成的。
  那几分钟没抓到 GPU 现行；已知的同卡常客是 ZCode 桌面端（约 26%，渲染流式输出）与 ToDesk 远程桌面（约 10%），
  Breeze 推理就在同一块 GPU 上。Breeze 文档（`performance.md`）同此说法：「某一次明显比上次慢 → 多半是 GPU 上
  别的程序，查占用再跑一遍」。所以偶尔点朗读要等两秒多，是那一刻 GPU 上有别的活，不是桥或 DSH 的问题；这一档
  云端（1.0–1.3 秒）更稳。`breeze-server` 启动参数里没有保温开关。查 GPU 占用：PowerShell
  `Get-Counter '\GPU Engine(*)\Utilization Percentage'` 按 pid 聚合。
- **人耳听感没核**：只能量到帧到达与排程零欠载，音质、断续感、音色是否合意要人听。上游朗读详情里可以换音色
  （桥登记的 36 条，选过的保存在上游 `text-to-speech` 行的 `voice`）。
- **手机壳没核**：壳里的麦克风权限与朗读。
- 云端 DeepSeek 合成保持上游出厂可用（一行配置切回），只是默认不走它。

### 2.7 Breeze 引擎进程进模型中心的托管位（2026-12-22，用户令「breeze-server 不要常驻，改成引擎位置启动停止」）

- **此前**：没有任何东西管这个进程——12-17 被手工拉起后成了孤儿进程跑了五天（私有提交 3.99 GB）。§2.5–2.6 里「本机 Breeze 常驻在 8012」的前提到此为止。
- **现在**：`plugins/gaea-modelcenter/lib/breeze-proc.js`（规格：装机 `C:\AI\breeze-tts2`、`breeze-server.exe <模型> --host 127.0.0.1 --port 8012 --voices-dir <exe 目录>\voices`、就绪 = `GET /health`）跑在共用的生命周期核 `lib/engine-proc.js` 上；端点 `breezeStatus / breezeStart / breezeStop`（`node scripts/modelcenter-call.mjs breezeStart`），面板「引擎管理」页运行卡里第三张「本地引擎进程托管（Breeze TTS）」。**默认不跑**：用朗读前点启动（约 8 秒就绪、约 4 GB 提交），不用点停止。
- **对桥与朗读的影响**：桥不改逻辑——引擎没在跑时可用性是 failed（文案里多了去处），上游朗读件在非 ready 时不画喇叭按钮，桥每 15 秒重探，启动后最多 15 秒回来。`scripts/breeze-timing.mjs` 这类直打脚本要先确认引擎在跑。
- **声线**：36 条全是已保存的（`voices` 目录），停机不丢；缓存声线仍随重启消失。
- **验证**：假引擎回归 `scripts/host-smoke/breeze-proc.test.mjs` 31 项；真机停孤儿 → 托管启动 8.1 秒 → 直打合成首包 212 ms、80 字 14.6 秒音频用时 8.4 秒（与 §2.5 基线一致）→ 桥重新认出 → 幂等 → 停止；真浏览器里卡片的 DOM 量化与页面上点启动 / 停止都验过。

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

**对 V5 的含义**：V5 有上游原生的语音 bundle，V4 栽跟头的那些环节（界面、调度、切段、播放、打断）在这里都是上游的，
Gaea 一概不碰。上游缺的那一块如果也是编排，就不做；缺的只是方言翻译（§2.1），就做一座薄桥——这是用户第五道令定的界线。

## 4. 验证与过程记录

- **守门**：`check-patch-yaml` 的语音断言（§2.3 四条）正负向都验；`node scripts/verify-all.mjs --checks` 8 步全绿
  （host smoke 17 份含桥的 34 项、panel smoke 18 场景）。
- **重启**：3094 于 12:20、12:33、13:02（装桥）、13:12（切云端）、13:16（切回）五次经 `work\mem-eval\restart-3094.ps1` +
  `scripts\start-v5-app.ps1` 重启。11:53–11:55 另有一次不是本会话做的重启（无启动日志、令牌交接文件未更新）。
- **探针** `scripts/speech-probe.mjs`（`plugins` / `catalog` / `prepare` / `fixture` / `transcribe` / `raw`，2026-12-20
  对活体逐一实测通过；配对读 `home/run/web-url.txt`，cookie 只落系统临时目录、跑完即删）。它走过的信封与坑：
  `POST /api/<裸路由>`，`{type:'client-request', rpcId, method, payload:{args:{…}}}`；语音路由是 `speech/catalog`、
  `speech/prepare`、`speech/transcribe`（参数名 `providerId` / `request.audioBase64`）；流式 Remote（`readAloud/*`、
  `speech/follow`）不能走普通 POST（网关要求 stream carrier，是一条 WebSocket 多路复用，本次没有自写客户端，
  朗读验证走真实页面）；上游只认规范 44 字节头的 16k 单声道 PCM16 WAV（ffmpeg 默认输出的扩展头会被拒）；带音频的
  请求体要走文件（Windows 命令行长度上限）。
- **沙箱做法**：守门负向测试在 `%TEMP%` 下搭 `GAEA_ROOT` 沙箱——`plugins/` 做真目录，其余插件各一条 junction 指回
  真树，`gaea-speech` 用真拷贝（改坏不得碰真插件）；清沙箱用 lstat 遍历、先摘链接再删（`rm -rf` 会顺 junction
  追进真树）。
- **pnpm 一步的插曲**：加桥的依赖后 `pnpm install` 报「Packages: -5」——清掉的是不在锁里的孤儿包；随即核对活体
  307 个条目里启用着的 251 个全部 active，没碰坏东西。
- 一次事故：探针脚本配对失败时的异常栈把带启动令牌的 URL 回显进了会话记录。启动令牌按次生效，12:33 的重启已让它
  作废；脚本已改成只报退出码与 HTTP 状态。
- 顺带看到的旧状况（非本次引入）：`[gaea-memory] 向量化不可用，本轮只走字面检索：HTTP 400`——记忆件的本地向量
  引擎报 400，未查。
