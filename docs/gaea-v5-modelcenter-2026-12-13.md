# Gaea V5 模型中心真面板（M5，2026-12-13）

> 拍板：引擎域收进宿主插件（纯社区插件形态，无旁车 exe）；参考社区件
> dsh-skill-mcp-center / dsh-sider-task-reviewer / dsh-context 的验证过的模式。

## 架构（纯宿主三层职责）

| 域 | 实现 | 存储 |
|---|---|---|
| 板块绑定（聊天/编程/造价/方案/文学 × 预设模型） | 宿主 `lib/index.js`：`ctx.loader.update('preset-model', {config})` 热生效 + home 层覆盖块持久化 | `$DSH_HOME/cordis.patch.yml` 顶格 `- id: preset-model` 块 |
| 引擎注册表（十类引擎，V4 modelengine 预置子集） | 宿主 `lib/engines.js`（node 重写：种子/分类/探活/GLM 静态目录） | `$DSH_HOME/storages/gaea-modelcenter/engines.json` |
| 引擎 Key | `lib/keys.js`：ctx.credentials 引用半边（官方凭据缝） | DSH 凭据体系（`GAEA_MC_KEY_<引擎>` 引用名） |
| 能力包绑定（生图/识图/TTS/ASR/OCR/向量/精排） | `lib/caps.js` | `$DSH_HOME/storages/gaea-modelcenter/config.json`（消费方直读文件） |

唯一通道：`connection.fetch.register('/api/gaea-modelcenter')` POST `{endpoint, payload}`，
信封 `{ok, value | error}`；浏览器同源裸 fetch；挂载拉一次+写后重拉，不轮询。

## 关键机制（源码实证）

- **config 整对象替换**：cordis-plugin-include `applyEntryPatches` 的
  `target[key] = value`——home 层覆盖块必须带完整 bindings 表（面板发全量）。
- **热生效**：`ctx.loader.update(id, {config})` 走 ordinary update（dispose→重挂载，
  `ctx.on` 监听器 cordis 自动回收）；改完新会话即用新绑定，用户手选仍优先。
- **运行时树读配置**：`loader.entries()` 的条目配置在 `entry.options.config`
  （Entry 类字段），不是 `entry.config`；服务属性访问必须声明
  `export const inject = ['loader']`（cordis "cannot get property without inject"）。
- **模型候选同源**：`ctx.llm.listProviders()/listModels()/resolveModelInfo()`
  ——与原生「模型」设置页同一数据源（系统规划 §3.11 口径）。
- **home 层覆盖块**：只追加/删除顶格 `- id:` 块，不碰 insert 子条目（社区
  mcp-center 行手术口径）；该层在所有 bundle/profile 层之后应用、不受
  profile-seed 改写。

## 引擎清单（V4 全量预置）

xai（grok）/ herdsman（本机 8080，生图+LLM+embedding+rerank+TTS+STT 多面手）/
deepseek / glm（智谱，std/coding 双端点+静态目录 47 模型）/ breeze（本机 TTS）/
opencode-go / strata / llama / whirl（本地推理，本机未装如实 down）+ custom-*
（OpenAI 兼容自定义）。模型分类：llm/image/tts/stt/ocr/rerank/embedding
（V4 ClassifyModelKind 关键词表逐条迁移，GLM 目录优先判型）。

## 面板三页签

1. **板块绑定**：五板块行（供应商/模型/推理档 off·low·high·max/恢复默认）+
   全局默认模型只读卡；保存=全量 bindings 热生效+持久化。
2. **模型一览**：七路能力绑定卡（engine+model 按 kind 过滤）+ 引擎模型目录
   按 kind 分组折叠。
3. **引擎管理**：九引擎卡（启停 Switch/地址编辑/测试连接/刷新目录/默认模型/
   Key 存取/GLM 标准与编码套餐端点切换）+ 自定义引擎增删 + 本地探活。

## 能力消费接线

- `sidecar/internal/portraitgen`：env 全缺时读 config.json 的 image 绑定 +
  engines.json 的引擎地址（`ConfigFromStore`）；env 显式设置仍最高优先
  （逃生口）；单测锁定格式（store_test.go 四例）。
- 实测：面板设 image=herdsman/zimage-turbo → `/gaea/wapi/portrait/config`
  返回 `available:true backend:herdsman model:zimage-turbo`（消费闭环）。

## 实机验证（3094，三轮重启）

- 读口：getBindings（四绑定+默认模型 flash）/getModels（deepseek-account 目录
  动态枚举）/listEngines（九引擎）/listCapabilities/listKeys。
- 写口：setBindings 全链（loader.update 热生效 + home 层文件落盘，重启后仍在）/
  setCapability（文件落盘+消费方读到）/setKey（credentials describe 布尔闭环）。
- 引擎：herdsman 测试连接连通 12 模型 13ms；probeLocal herdsman/breeze up、
  strata/llama/whirl down 如实。
- 浏览器：三页签全渲染（截图在案）；重启后绑定与引擎状态双双持久。

## 边界（声明）

- 巡检不自动跑（周期真实请求耗云端配额），面板测试按钮按需探。
- 本地推理引擎进程托管不迁（V4 proc 层与 Wails 耦合+本机未装）；只探活+目录。
- V4 测评/成本归因/运行策略/用户价目不迁。
- profile 层 preset-model bindings 四行保留为种子；home 层覆盖块出现时覆盖之。

## xAI 订阅接入（2026-12-13 增补，用户指路：社区现成插件）

- **登录本体不自制**：装社区插件 **dsh-xai-oauth**（MIT，tonylee2022，v0.1.5，
  npm 安装；0.3.0-alpha.1 宿主按 CLI 指引 `plugin allow-version --accept-risk`
  显式豁免——其三个 peer API（credentialRef/withFileLock+writeFileAtomic/
  resolveDshHome）在宿主 0.3.0-alpha.1 签名原样存在，逐一核对后放行）。
- **插件职责**：xAI 设备码授权（RFC 8628，与 xAI CLI 同公共 client_id
  b1a00492…，scope 含 grok-cli:access/api:access）→ token 落
  $DSH_HOME/xai-oauth.json（0600 原子写）→ ctx.credentials 注入
  `XAI_OAUTH_TOKEN` → 60s 巡检、提前 5 分钟 refresh 续期。登录入口在
  DSH 原生设置页：**设置 → 模型提供方 → xAI（Grok/X）**。
- **bundle patch 随插件生效**：llm-pi-ai 的 `xai` 路由配
  `apiKeyEnv: XAI_OAUTH_TOKEN`——订阅登录后 DSH 对话路由原生可出 grok 模型，
  模型中心绑定行供应商下拉即出现 xai（未登录时零模型不显示，聚合口径）。
- **模型中心消费端**（lib/xai-oauth.js 收编为纯消费）：xAI 引擎取 Key 兜底链
  XAI_OAUTH_TOKEN（订阅）→ GAEA_MC_KEY_XAI（手贴）→ XAI_API_KEY env；
  xaiAuthStatus 面板状态（订阅 OAuth 已就绪+有效期 / API Key / env / 未接入
  + 登录引导）；grok-tts 伪模型随 xAI 目录刷新自动补（/v1/tts 专用，V4 口径）。
- **V4 原型的取舍**：V4 是 OAuth PKCE loopback（127.0.0.1:56121 回环 +
  plan=generic/referrer=wubigork 命门参数 + 提前 1h 刷新）——设备码流是
  hermes-agent 社区的新主流程（无端口冲突/无浏览器拉起/无命门参数），且
  dsh-xai-oauth 已把它做成免维护插件，V5 直接采用；loopback 自写实现已删。

## 引擎 → 对话路由全景（2026-12-13 补全，用户反馈「还有好几个引擎没有看到」）

绑定下拉的供应商 = pi-ai 路由；路由经 profile patch insert 行（provider 插件
款，按路由键合并不覆盖 dsh-xai-oauth 的 providers 字典）：

| 引擎 | 对话路由 | Key | 状态 |
|---|---|---|---|
| deepseek-account | 官方账户路由 | OAuth（原生） | ✅ |
| xai | 出厂目录路由（dsh-xai-oauth patch） | XAI_OAUTH_TOKEN（订阅） | ✅ 登录即出 grok 系 |
| herdsman | 自托管路由 127.0.0.1:8080/v1（精选三对话模型） | 免 | ✅ 本地 35B 实测出话 |
| glm | 出厂 zai-coding-cn 路由（编码套餐端点） | GAEA_MC_KEY_GLM（面板贴） | ✅ 贴 Key 即出 glm 系 |
| opencode-go | 出厂目录路由 | GAEA_MC_KEY_OPENCODE_GO（面板贴） | ✅ 贴 Key 即出 |
| mimo | 出厂 xiaomi-token-plan-cn 路由（=V4 mimo 同端点） | GAEA_MC_KEY_MIMO（面板贴） | ✅ 贴 Key 即出（引擎卡新增） |
| strata / llama / whirl | 无路由 | — | 未装机；装机后加行 |
| breeze | 无路由（TTS 专用） | — | 能力域（语音绑定） |

语义：引擎页签贴 Key = 引擎测试/连通 与 绑定下拉出现该供应商 同时点亮
（apiKeyEnv 指向同一凭据引用）。glm 目录静态模型（无 /models 端点，V4 同口径）。

## 本地引擎进程托管首迁：WHIRL（2026-12-13，用户拍板「先迁 whirl 单引擎」）

- **纠错**：此前「strata/llama/whirl 本机未装」判断有误——三引擎实盘在位
  （`C:\AI\gaea-ENGINES\strata`、`...\whirl\whirl-server.exe` 已构建、
  `C:\AI\models\qwen35-uncensored\` whirlfix2 35B+mmproj），端口关闭只是
  V4 应用没在跑（引擎是 V4 按需拉起的进程）。
- **V4 调用方式**（internal/app 三件 proc）：聊天预检发现端口没起 → 按需拉起
  → 至多 300s 就绪 → OpenAI /v1 免鉴权；空闲 5min 自动停；停止=进程树→端口
  PID 两级（外部实例也能停）。whirl 同卡 102.57 tok/s = llama MTP 1.91x。
- **V5 移植**（lib/whirl-proc.js）：whirlStart（幂等，spawn detached + 日志落
  %TEMP%\gaea-voice-v2\ + 1s 轮询就绪 + 超时自动停）/whirlStop（taskkill /T
  → 8126 端口 PID 兜底）/whirlStatus（探活+档位+路径诊断）；面板 whirl 卡
  启动/停止/状态行。偏离声明：空闲自动停不做（对话流量在 DSH 侧宿主看不到
  用量，TouchEngine 记不了账），停止=面板显式操作。
- **对话路由**：pi-ai whirl 路由（8126，模型 id=qwen35_whirl 即 --alias）——
  引擎运行时绑定下拉出现 WHIRL，停机自动隐藏（listModels 失败被聚合过滤）。
- **实测**：启动 40s 内就绪（served=qwen35_whirl，宿主 owned）；直打
  completions 出话（带 reasoning_content 思维链）；绑定下拉出现 whirl；
  引擎测试连接连通 1 模型 14ms。
- llama（llama-server 8124）/strata（python server.py 8091）同构后续迁入。

## 勘误与修复（2026-12-22，「No API key for provider: whirl」）

- **上面「对话路由」一条有两处错**：① whirl 路由并不「引擎运行时出现、停机自动隐藏」——路由行常驻模型选择器，与引擎是否在跑无关；② 更要紧的是这条路由从上线起就发不出请求。whirl / herdsman 两条自托管路由行既不写 `apiKeyEnv` 也不带 `Authorization` 头；上游 `dsh-llm-pi-ai` 对不写 `apiKeyEnv` 的路由不编占位钥匙，pi-ai 的 openai-completions 见不到钥匙或头就在发请求前抛 `No API key for provider: <路由>`——请求不出宿主。上面「实测」里的「直打 completions 出话」验的是引擎直连，不是这条路由。
- **时间线**：行为自 `dsh-v0.1.0-rc.7` 起就在（上游提交 `d6126c25f2`），rc.1 → rc.2 这块一字未改，不是升级打断的；两条路由 12-13 落地起全历史没有过钥匙或头。
- **修法**：两条路由各加一行占位 `headers: { Authorization: 'Bearer local' }`（引擎不校验）；改路由行热重载即生效，不用重启 3094。
- **对照（`scripts/route-probe.mjs`，真机）**：修前 `whirl/qwen35_whirl`、`herdsman/minimax-h3` 都报 `No API key for provider: …（PI_AI_ERROR）`、用量 0；修后引擎未起 → `ECONNREFUSED`；假引擎占 8126 → 通且记到 `authorization="Bearer local"`；真引擎（`whirlStart` 27 秒就绪）→ 出话「好的。」，引擎侧预填充 1510 tok/s、解码 75–90 tok/s、常驻约 40 GB 内存。
- **守门与量具**：`check-patch-yaml.mjs` 末段守「无钥匙的 openai-completions 路由必须带头」，负向自测 `scripts/check-patch-yaml-selfhost-neg.mjs`；量具 `scripts/route-probe.mjs`（建会话 → 选模型 → 发一句 → 读事件 → 出话或失败原因 → 归档）、`scripts/modelcenter-call.mjs`（调面板后端端点）。**`session/selectModel` 会顺手把默认模型写回补丁**，探针自带还原。

## 勘误与修复（2026-12-22 下午，「does not support reasoning effort "high"」）

- **事实**：wenxue 绑定（whirl + `reasoningEffort: high`）在 session/selectModel 即抛 `provider "whirl" model "qwen35_whirl" does not support reasoning effort "high"`（`UNSUPPORTED_REASONING_EFFORT`，请求不出宿主）。根因与上一条同族但不同点：whirl 路由的手写 models 条目没声明推理能力，上游 dsh-llm 对 `reasoning === undefined` 的模型带显式推理档就在宿主内拒——**手写模型不声明 `reasoningEfforts` 就按非思考模型对账**。绑定与界面选模型同一条路，所以新会话开口即撞。
- **线格式对照（引擎直测）**：whirl 是 llama.cpp 系 Qwen3.6（MTP）思考模型——带 `reasoning_effort: high` 照样出 `reasoning_content`（参数被忽略）；带 `chat_template_kwargs.enable_thinking=false` 零思考直出。因此路由补 `reasoningEfforts`（off 空值 + low/high/max）+ `compat.thinkingFormat: qwen-chat-template`：有档=enable_thinking true、off=false，双向真机验过（会话日志里 effort high 带 reasoning 块、默认只 text）。
- **行为变化**：声明后 defaultEffort=off——**whirl 默认会话不思考，要思考给档**；wenxue 绑定钉 high 照旧思考。herdsman 路由的 Qwen 条目同样缺声明，接消费方前先起引擎实测再照抄（补丁注释已记）。
- **面板防复发**：绑定编辑器换供应商/模型时推理档一并清空（草稿此前从原绑定整行带来，档不跟模型走正是坑源）；模型中心冒烟 +3 条（52 全绿）。量具同上：`scripts/route-probe.mjs`（修前复现、修后对照），会话日志取证用 `work/tmp-ops-neg/session-events.mjs`（多帧 zstd 分帧解码）。

## Llama 引擎接入（2026-12-22 深夜，用户令「接入llama引擎」+「qwen4 更换成无限制版」）

- **接入面**：引擎注册表里 llama 一直只有卡位（enabled:false、无托管、无路由）。本批补齐三件：① 进程托管 `lib/llama-proc.js`（engine-proc.js 核上的首个新规格，V4 `qwen35_proc.go` 逐条迁移：装机 `C:\AI\gaea-OCR\uocr2-llama`、`llamaServerArgs` 纯函数、两档、`llamaStatus/llamaStart/llamaStop`）；② 引擎管理页第四张托管卡（档位下拉，换档先停再起）；③ 对话路由 `llm-pi-ai-llama`（占位 Authorization 头规矩同 whirl）。
- **两档**：qwen35 = Qwen3.6-35B MTP whirlfix2（与 WHIRL 8126 同一份 GGUF，单副本原则），ctx 32768，服务级 `--reasoning off`——缺省不思考、显式开走 `enable_thinking`（qwen-chat-template 线格式，真机双向验过：route-probe high 首块 39 秒 vs 默认 2.2 秒）。qwen4 = **无限制版**（用户令；HauhauCS Aggressive Q4_K_P 42.8 GB 单文件，与 qwen35 同家同款量化命名；官方 UD-Q4_K_M 35.5 GB 已按用户令删除），ctx 131072，思考原生，MTP 头内嵌（Qwen 2026-12 新版权重，`--spec-type draft-mtp` 深度 2〔README 通用档；编码 3〕，无外挂 draft）。
- **引擎升级（qwen4 的前置）**：装机 llama-server 原是 2026-11-20 的 0.8.0-dev（f7c01c5），不认 12-04 才出的 qwen4 pre-tokenizer（`unknown pre-tokenizer type: 'qwen4'`，拉起即退）。上游 PR #27739 已合 qwen4/qwen4exp/MTP 支持——升级到 **b13598**（2026-12-22 release，1.2.0-dev；Vulkan 官方构建）换入 `bin\`，旧版整目录存 `bin\bin-mainline-20261120\`（回滚位；更早的 bin-mainline-broken-20261111 是 V4 时代的失败换版）。b13598 双验：qwen35 旧权重全 GPU 起服务应答正常（回归）、官方 qwen4 GGUF vocab+arch 接受。qwen35 经 llama-proc 生产链路在新二进制上回归绿（就绪 45 秒〔下载占 IO 偏慢〕）。
- **量具**：`scripts/host-smoke/llama-proc.test.mjs` 29 项（假装机现造，盖装机解析/两档启动计划逐旗面/缺件/served 映射；生命周期由 breeze-proc 31 项盖过——抓出并修掉 qwen4 档漏迁 specType）；面板冒烟模型中心 60 条全绿（+8 条 Llama 卡场景，抓出并修掉下拉 option value 塌 label 的真 bug）。
- **内存账**：63.6 GB 机器——qwen35（ctx 32K）可与 WHIRL（40 GB）同跑（真机验过）；**qwen4（42.8 GB 权重 + 128K ctx）独跑**，跑它之前先停 WHIRL。验证完就停。

## 补充（2026-12-26 第二轮审计）：本地引擎互斥卫与路由感知

- **互斥卫矩阵**（显存口径，机器 63.6 GB）：Qwenox ↔ Llama 全档互拦；Qwenox ↔ WHIRL 互拦；WHIRL ↔ Llama 的 qwen4 档（约 42.8 GB 权重）互拦；Llama 的 qwen3.6 档（约 19 GB）与 WHIRL 可同跑。被拦时启动端点回 `{ ok:false, reason:'engine-conflict', conflict:{engine, how:'starting'|'listening', profile, port} }`，文案点明「正在运行」还是「正在启动（模型加载中）」。
- **卫的构成**：端口探活（`ENGINE_PORTS`：llama 8124、whirl 8126、qwenox 8731 API 口 + 8730 引擎口）+ 进程内「在途登记」（`claimStart` / `releaseStart` / `engineOccupied`，`lib/engine-proc.js`）。**盲窗**：Qwenox 的 `start_win.sh` 要等模型加载完才起 API 口 8731——只靠端口探活有分钟级窗口，靠在途登记补上（仅同一宿主进程内有效；另一个进程拉起的引擎在盲窗里探不到）。
- **同窗守卫**：「停止」在启动途中按下 → `startOnce` 在最后一次端口确认之后、拉起命令之前再读 `stopRequested`，回 `reason:'stopped'`，不会「停了又自己起来」。
- **路由感知**：对话路由是纯配置、恒在册（`listModels` 走声明模型不碰引擎）；「测试连接」与「刷新」对本地引擎先 TCP 探活（1 秒，`localEngineDown`）——没在听就如实报「本地引擎未运行（host:port 无监听）——先在「引擎管理」页启动它，再测试连接」，失败态落卡；云端路由不探端口。
- **`qwenoxStatus` 带 `facts.activeProfile`**（从 `/v1/models` 读出实际在跑的档，如 `qwen4-heretic`）：WHIRL 的卫靠它判 Llama 现行档，认不出时保守拦下并说明「档位认不出」。
- **量具**：`node scripts/modelcenter-call.mjs <engine>Start …` 的 curl 超时对齐到 960 秒（llama 最长等 900 秒），其余端点 120 秒；本侧超时只会提示「宿主可能仍在拉起引擎」，别急着再点 Start。
- **回归**：`scripts/host-smoke/engine-guards.test.mjs`（端口表、三引擎互斥、在途登记、同窗守卫、`activeProfile`，全用假引擎与临时端口）+ `modelcenter.test.mjs` 的本地引擎探活块；2026-12-26 起 `llama-proc` / `qwenox-proc` 两份也挂进 `host-smoke/all.mjs`，随 `verify-all` 回归。
