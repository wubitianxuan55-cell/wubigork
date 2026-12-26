# Gaea V5 系统性规划（讨论稿 v0.12）

> **状态：讨论稿（2026-12-12）。§0.1 是用户拍板，其余待拍板。未动 V4 代码，未动 DSH 克隆源码。**
> 基座：DSH `dsh-v0.3.0-alpha.1`（master `741a7ae1a`，`C:\AI\Gaea\deepseek-harness`）；隔离契约见 `C:\AI\Gaea\README.md`。
> v0.4 → v0.5 的变化（用户第三轮三条）：whisper 丢弃；文档工具就是方案、造价两个预设各自的专属工具，不另立「包」；**一级导航保留**（推翻第二轮的「取消」）。
> v0.5 → v0.6 的变化：聊天预设要有，但用 DSH 自带的 chat 预设，轻装上阵，不带大量工具与技能；Gaea 自建的预设降为 3 个（造价、方案、文学）。
> v0.6 → v0.7 的变化：众神殿暂时挂名，首期不实现，后续处理。
> v0.7 → v0.8 的更正：**聊天预设是 Gaea 单独做的自定义预设，目的就是不带 DSH 的那些工具。** v0.6 的「用 DSH 自带的 chat 预设」是我理解错了，作废。
> v0.8 → v0.9 的变化：用户看过 DSH 自带 chat 预设的内容后拍板——**聊天就用 DSH 自带的 chat 预设**。Gaea 自建预设 3 个（造价、方案、文学）。
> v0.9 → v0.10 的变化（用户两条纠正）：**Windows 上的命令行走 dsh-ops 的 bash**，不是 pwsh（新增 §3.13）；**V4 的本地识图保留**，不用 DSH 的 read_image（§3.4、§3.12）。
> v0.10 → v0.11 的变化（用户三轮）：**工具先走旁车、先跑起来，后续再逐步移植内置**（用户拍板）；**品牌与开机动画纳入 V5，都做成插件**（用户指出规划漏了这两样，新增 §3.14）；**长期计划**另立 `gaea-v5-longterm-plan-2026-12-12.md`，§6 改为指向它。
> v0.11 → v0.12 的变化（用户收尾五条）：开机动画直接用上游 `dsh-boot-video`；品牌只到窗口内；CAD 不丢弃；系统提示词整体修改、把 Gaea 好的移植过来（新增 §3.15）；下个会话开工。开工单见 `gaea-v5-kickoff.md`。

## 0. 结论与拍板

**一句话**：Gaea V5 = **DSH 原生内核 + 3 个自建预设（造价、方案、文学）+ 聊天（用 DSH 自带的 chat 预设，提示词换成 Gaea 的）+ 2 个接入件（绘梦、模型中心）+ 品牌插件 + 上游开机动画插件 + 众神殿挂名 + 一个 Go 旁车 + 一条一级导航**。

### 0.1 用户拍板（2026-12-12，逐轮累计）

| # | 拍板 | 推翻了什么 |
|---|---|---|
| 1 | 不设「编程」预设，DSH 自带 | 规划稿 v0.2 的「编程」预设 |
| 2 | 增 4 个自定义预设：聊天、造价、方案、文学，各带专属工具与技能 | v0.2 的「办公」预设（不再有泛化的办公预设） |
| 3 | 丢弃：进度计划、CAD、微信助手、记忆中枢；后期可用市场插件。**CAD 已被第 16 条收回** | v0.2 把它们列为旁车或面板 |
| 4 | 并入预设：造价库 → 造价，方案库 → 方案，角色库 → 文学 | v0.2 的独立全局面板 |
| 5 | 接入：绘梦、模型中心、众神殿 | — |
| 6 | ~~一级导航取消~~ | 已被第 9 条推翻 |
| 7 | whisper（情绪、数字生命，1.36 万行）丢弃 | 关闭了「聊天预设是否带 whisper」这个待定项 |
| 8 | 文档能力不是单独的包：就是方案、造价两个预设各自的专属工具 | v0.3 / v0.4 的「文档能力包」提法 |
| 9 | **一级导航保留**，方便使用 | 第 6 条 |
| 10 | **聊天预设要有，用 DSH 自带的 chat 预设**。插件清单照用，系统提示词整个换成 Gaea 的（第 17 条） | 历程：先提出用自带的；中途一度改为「Gaea 单独做、不带 DSH 的工具」；用户看完自带预设的内容（身份一句、每轮提醒、联网搜索与抓取、上下文压缩）后定回用自带的 |
| 11 | **众神殿暂时挂名，后续处理** | 关闭「众神殿形态」这个待定项；首期不实现 |
| 12 | **工具先走旁车，先让 V5 跑起来，后续再逐步移植内置** | 关闭「旁车还是重写成插件」这个待定项 |
| 13 | **品牌与开机动画属于 V5，都做成插件**（用户指出规划漏了这两样，并问「我们的不能做成插件」） | v0.2 到 v0.10 整份规划的遗漏；新增 §3.14 |
| 14 | **开机动画直接用上游 `dsh-boot-video`**，不自研 | 我建议的自研 `boot-gaea` 作废 |
| 15 | **品牌只到窗口内**，用插件，不出自建桌面包 | 窗口标题、程序图标、安装包仍是 DeepSeek 的 |
| 16 | **CAD 不丢弃**（用户原话「CAD 是否不真的丢弃」，我按「保留、并入造价预设」理解，开工时确认一句） | 第 3 条里的 CAD；我的异议一了结 |
| 17 | **系统提示词整体修改，把 Gaea 好的系统提示词移植过来**（聊天预设也在内） | 第 10 条的「原样不动」；我的异议二从「盖一句身份」扩大为整份重做。见 §3.15 |
| 18 | **下个会话开工**（我按「开 M0 验证」理解） | 关闭「是否开工 M0」 |
| 19 | **V5 是主线，V4 只做维护，后期可能退役**（2026-12-14） | 长期计划 §9 原文的「V4 不冻结」 |
| 20 | **V4 与 V5 的库现阶段各自独立**，不做同步（2026-12-14） | 长期计划 §9 原文的「数据不迁，旁车直接读原位」 |
| 21 | **微信助手不要**，社区有更好的插件（2026-12-14） | 第 3 条里的微信助手从此是定论，不再回看 |
| 22 | **下个会话直接把基座升到 `0.3.0-rc.2`**（2026-12-14）；升级前的只读预检已做完 | 本文头部的基座版本（`dsh-v0.3.0-alpha.1`）在升级后更新 |
| 23 | **先对齐 V4 功能，再优化**；同时继续 V4 功能的移植（2026-12-14）。清单见 `gaea-v5-v4-parity-2026-12-14.md` | — |

说明：第 3 条原文写「三个」但列了四个，本稿按**四个都丢弃**处理。

### 0.2 我的意见与要您知道的后果

**同意的**
- 编程不设预设：DSH 的标准预设本来就是编程智能体。
- 一级导航保留：造价库、方案库、角色库这些并入预设的库，直接做成导航上的页面，比挤在跟会话走的右栏里好用。
- 文档工具归两个预设：产品上不再有「包」这个概念。旁车里它们是同一套 Go 引擎，那是实现细节。

**要您知道的事**

- **聊天用 DSH 自带的 chat 预设，插件清单照用，系统提示词换成 Gaea 的。** 它带四样：一句 DeepSeek 身份、每轮提醒、联网搜索与抓取（`tool-web`）、上下文压缩（`packages/bundle/web-app/presets/chat.patch.yml`）；没有文件读写、命令行、技能、子代理。Gaea 不改它的插件清单，也不接旁车。
- **本地语音对话不在首期。** V4 的语音（本地识别、本地合成、角色音色）主要服务聊天；聊天轻装后它没有归属。后期要的话，做成 DSH 原生「语音输入 / 朗读」接缝的提供方，不往预设里加工具。
- **不属于造价、方案的零散文档活，默认没有 Gaea 的真编辑工具。** 例如「把这个 PDF 转成 Word」「改一份周报」。这类活会落到 DSH 标准预设，只有 DSH 原生文档工具（模型现写 python-docx 脚本，保真度低）。我的默认是把同一套 Gaea 文档工具也挂给 DSH 标准预设，见 §7。
- **丢弃记忆中枢后，四个预设没有长期记忆**，直到接入市场插件。编程板块在用的 dsh-nebula-memory 是现成候选。
- **Windows 上的命令行：用上游插件 dsh-ops 的 bash。** 用户指出，本机用 DSH 都加装 dsh-ops 来适配 Windows，核实属实（§3.13）。我原先写的「Windows 上只有 pwsh」只看了 DSH 自带的包，是错的。
- **V4 的本地识图保留。** 用户纠正：vision 主要是用本地识图模型省成本。DSH 的 read_image 是把图片放进会话请求，之后每次请求重复计费。见 §3.4。
- **丢弃进度计划的后果**：方案预设少了 V4 方案档里的进度工具（V4 是「方案族 + 进度」），技术标的进度章节退回文字加表格。这条我同意丢弃。

**我不同意的三条（2026-12-12 用户指出「只记录不判断」后补）。三条用户已处理：CAD 收回，保留；身份句扩大为整份系统提示词重做；零散文档活见 §7。**

- **丢弃 CAD。** 这与您 11-21 的拍板冲突：那次把 CAD 并进了造价档，造价档的任务说明写的是「聚焦工程造价成本测算与图纸算量」（V4 `internal/app/office_runmode.go:75-79,162`）。后端很小：一个工具 `cad_ask`，引擎包 `internal/gaea/cad` 非测试 889 行，走旁车与其他造价工具同一条通道。我没见到能读 DWG 的市场插件。您实际用过、觉得不好用，丢弃就合理；只是觉得它不核心的话，我建议留。看图的界面另算。
- **聊天预设「原样不动」。** 自带的 chat 带一句身份「该助手为DeepSeek，由深度求索公司创造。」（`packages/bundle/web-app/presets/chat.patch.yml:14`）。gaea 给别人用时，只要模型不是 DeepSeek，聊天就会自称是 DeepSeek。轻装我同意，但这句应该盖掉，一行配置的事。
- **没有预设接「零散文档活」。** 聊天预设没有文件工具，标准预设是编程智能体。「PDF 转 Word、改份周报」在 V5 里没有好去处。我的意见是把 Gaea 文档工具挂给标准预设（§7 第 1 项）。

**对第 12 条的看法**

- 「先走旁车、先跑起来」对。
- 「后续再逐步移植内置」建议不设成目标，按需移。旁车不会消失：三个库的数据接口本来就要走它，工具留在旁车不增加部署负担。该移的只有需要 DSH 原生界面卡片的（生图、文档预览）和调用极频繁的小工具。文档、表格、造价计算、成册这些重引擎留在 Go，全移等于把当初否掉的重写拉长了再做一遍。

**对第 14 条的看法**

- 同意直接用 `dsh-boot-video`，换来的是零自研。
- 丢的是 V4 开机才有的两样：DOM 的标与进度、四槽位动画包。标和进度可以烤进片子，动画包不再做。
- Gaea 要做的只有一件：把 V4 的成片和配乐合成一条 mp4。

**您没点名的，我的默认分配（可改）**

| 事项 | 默认 |
|---|---|
| 运行监测 | 并入模型中心 |
| 工位 / 乐园双空间 | 随板块制一起作废 |
| 没点名的 V4 组件（任务收件箱、技能蒸馏、AI 反馈库等） | 默认不迁 |
| 聊天预设 | 用 DSH 自带的 `chat` 预设，插件清单照用，不接旁车；系统提示词换成 Gaea 的 |
| 本地语音对话 | 首期不迁；后期可选 |
| 「丢弃」的含义 | 不迁入 V5；V4 原样保留，数据不动 |
| Windows 上的命令行 | 用 dsh-ops 的 `ops_bash`；M0 验不过再退 pwsh（§3.13） |
| 本地识图 | 保留 V4 的 vision，不用 DSH 的 read_image（§3.4） |

## 1. 取舍原则（草案）

| # | 原则 | 判据 |
|---|---|---|
| P1 | **原生优先** | DSH 已有的能力一律用原生：运行时、通用工具、壳、设置、主题、插件管理。不再自写，也不再蒸馏移植。 |
| P2 | **只搬独有资产** | 进 V5 的只有 Gaea 区别于 DSH 的领域资产。 |
| P3 | **领域逻辑不换语言** | Go 域引擎原样保留为「能力服务」（旁车），经一种协议接入；不在 TS 里重写。 |
| P4 | **分板靠预设，不靠拷贝** | 一个领域 = 一个预设（专属工具 + 技能 + 身份提示词 + 工作区），共享同一套内核与界面。禁止前端整树拷贝。 |
| P5 | **界面归壳** | 导航用 DSH 左侧栏的钉选入口，不自绘。Gaea 自有界面只做四类插件：导航面板、右栏页签、会话视图、设置节。 |
| P6 | **上游只读** | V5 代码全部在 Gaea 自己的包里（profile + bundle + 插件 + 旁车），不改 `deepseek-harness` 源码；要换行为用 profile patch。 |
| P7 | **隔离不破** | V4 与本机其它 DSH 不动；V5 数据家独立（`C:\AI\Gaea\home`）。 |

## 2. V4 现状底数（2026-12-12 实测）

技术栈：Wails v2.13（Go 1.26 + WebView2）+ React/TypeScript/Vite；产品版本 4.544.0。
规模：Go 非测试 27.9 万行 + 测试 21.1 万行；前端非测试 39.5 万行（其中 vendor 约 8.8 万行）+ 测试约 7.9 万行。

### 2.1 一级板块（14 个业务板块 + 设置，共 15 条，`frontend/src/boards/manifests.ts`）

| # | 板块 | 前端 | 后端 | 备注 |
|---|---|---|---|---|
| 1 | 聊天 | `pages/chat` | `internal/chat`、`internal/whisper`（1.36 万行） | whisper 管情绪、数字生命、主动行为 |
| 2 | 文学 | `src/wenxue`（6.9 万行） | `internal/app/wenxue_*`、`WenxueB` | 办公前端的整树拷贝；独立引擎；21 个 `wenxue_*` 工具 |
| 3 | 绘梦 | `ImageGenPage` | `internal/ai`（0.5 万行） | ComfyUI、GLM、OpenAI 兼容、抠图、扩图 |
| 4 | 办公 | `src/gaea`（16.6 万行，含 vendor） | `internal/app`、`OfficeB` | 默认落点；运行模式三档（标准 / 造价 / 方案） |
| 5 | 造价数据库 | `CostLibraryPage` | `internal/gaea/workcost`（1.5 万行） | 清单 → 定额 → 工料机；语义索引 |
| 6 | 方案库 | `ProposalLibraryPage` | `internal/gaea/proposal`（0.5 万行） | 四级标题、三路检索、图片内容寻址 |
| 7 | 编程 | `ProgrammingPage` | 无（DSH 隔离栈） | 现跑 DSH 0.2.3-alpha.4，`C:\AI\dsh` |
| 8 | 众神殿 | `PantheonPage` | `internal/pantheon`（1.26 万行） | 多席辩论、父子代理、裁决 |
| 9 | 记忆中枢 | `MemoryHubPage` | `internal/gaea/mnemo`（0.5 万行） | 一条记忆一个 Markdown 文件 |
| 10 | 模型中心 | `ModelCenterPage` | `internal/modelengine`（0.4 万行） | 本地引擎管理、推荐位、量化 |
| 11 | 角色库 | `CharacterLibraryPage` | `internal/characterlib` | 角色卡、剧照、音色 |
| 12 | 设置 | `SettingsPage` | — | 8 个子类；不在菜单 |
| 13 | 微信助手 | `WeixinPage` | `internal/app/wx_*` | 扫码绑定、离线代办 |
| 14 | 进度计划 | `src/schedule`（2.3 万行） | `internal/schedule`（0.5 万行） | CPM、MS Project 导入、基准 |
| 15 | 运行监测 | `RuntimePage` | `internal/app` | 资源与引擎状态仪表盘 |

### 2.2 绑定面（12 个门面，全部是指向同一个 `App` 的纯委托）

| 门面 | 方法数 | 门面 | 方法数 |
|---|---|---|---|
| OfficeB | 224 | ImageB | 29 |
| WenxueB | 111 | CostB | 32 |
| CoreB | 62 | VoiceB | 32 |
| ModelB | 51 | MemoryB | 32 |
| ChatB | 23 | PantheonB | 22 |
| CharlibB | 22 | ProposalB | 13 |

按方法签名正则实测合计 653；`.gaea/AGENTS.md` 记 689（漂移守卫口径）。

### 2.3 工具面（123 行，`docs/gaea-tool-registry-map-2026-11.md`）

| 来源 | 数量 | 含义 | 代表 |
|---|---|---|---|
| builtin-workspace | 23 | 通用工作区工具 | read_file、write_file、edit_file、grep、bash、web_search、web_fetch、format_convert、chart_gen |
| builtin-domain | 42 | 领域工具 | browser_*（12）、computer_*（6）、cost_*、proposal_*、schedule_*、todo_write |
| build-internal | 15 | 内核内部 | task、run_skill、remember、memory_search、ask、request_permission、session_search |
| extra-app | 42 | 应用层装配 | office_*、docx_/xlsx_/pptx_apply、wenxue_*（21）、longdoc_*、ocr、image_gen、vision |
| plugin-mcp | 1 | 动态 MCP | `mcp__<server>__<tool>` |

其中办公文档族 28 个，浏览器与电脑操控 19 个。

### 2.4 后端包规模（非测试行）

| 类别 | 包 | 行数 |
|---|---|---|
| 应用层 | `internal/app` | 76,228 |
| 内核+域混合 | `internal/gaea`（约 60 个子包） | 126,758 |
| Agent 运行时（17 个子包） | tool 22,131、agent 20,279、control 5,025、trajectory、tasks、permission、sessionquery、provider、cache、hook、dag、jobs、event、sandbox、guardian、context、command | 59,011 |
| 独有域引擎 | whisper 13,566、pantheon 12,566、office 9,637、docmd 7,077、schedule 5,234、ai 5,033、voice 4,336、modelengine 3,989、characterlib 1,568、tts 1,498 | 约 64,600 |
| `internal/gaea` 内域包 | workcost 15,418、mnemo 5,138、proposal 4,952、browser 2,245、computer 1,791、vecindex 1,063、cad 889 | 约 31,400 |

### 2.5 上游插件挂载现状（V4 已经在做的事）

- 6 条同步脚本：`scripts/sync-dsh-{better-sidebar,bloom-theme,context,genui,preview-plugins,trajectory}.mjs`。
- 为挂上游插件自写的挂载/适配代码约 1.4 万行（非测试）：betterSidebar 6,551、contextui 3,472、trajectoryui 3,087、bloomTheme 1,333。
- vendor 进来的上游代码约 8.8 万行。

### 2.6 文学与办公的现行分离方式

| 维度 | 现状 |
|---|---|
| 前端 | 文学 = 办公的整树拷贝（436 个文件），各自一份对话/轨迹/上下文/记忆/洞察页签 |
| 引擎 | 已是独立引擎：独立工作目录、独立会话目录、独立事件通道（`internal/app/wenxue_engine.go`） |
| 工具 | 文学 21 个 `wenxue_*` 专属工具；办公工具靠过滤名单隔离 |
| 技能 | 文学走白名单子集 |
| 身份提示词 | 两稿独立成文，零共用正文 |

## 3. 取舍总表

处置标签：**原生** = 用 DSH 已有能力，V4 对应代码退役；**预设** = 一段 YAML 配置；**插件** = 移植为 Gaea 的 DSH 插件；**旁车** = Go 原样保留，作为能力服务接入；**丢弃** = 不迁入 V5；**待定** = 需验证或需拍板。

### 3.1 汇总

| 处置 | 涉及的 V4 规模 | V5 的活是什么 |
|---|---|---|
| 原生 | Agent 运行时 17 包 5.9 万行；通用工具；壳、绑定、设置框架；垫片 1.4 万行 + vendor 8.8 万行 | 删代码，不做迁移 |
| 预设 | 聊天（用 DSH 自带）、造价、方案、文学 | 写三段 YAML |
| 插件 | 一级导航上的 6 个面板、文学右栏页签 | 前端重皮与重组（工作量最大的一项） |
| 旁车 | 约 4.8 万行 Go | 原样搬入一个旁车 exe，加一层 MCP 入口 |
| 挂名 | 众神殿（Go 1.26 万行） | 首期不实现，后续处理 |
| 后期可选 | 本地语音对话（voice + tts，约 0.6 万行） | 做成 DSH 原生语音接缝的提供方 |
| 丢弃 | 进度计划（Go 0.5 万 + 前端 2.3 万）、CAD、微信助手、记忆中枢、whisper（1.36 万） | 留在 V4 |
| 待定 | 证据回滚等价性、两个翻译类小工具 | 验证后定 |

### 3.2 壳与基座

| V4 组件 | 处置 | 落点 |
|---|---|---|
| Wails 壳、WebView2、`main.go` | 原生 | DSH 桌面端 / Web |
| 12 个绑定门面、绑定生成器、`bridge.ts` 的 Wails 传输 | 原生（退役） | 换成两条通道：MCP（模型用）+ 宿主路由（界面用），见 §3.10 |
| 一级导航 `MainLayout`、板块 manifest | 原生 | DSH 左侧栏的钉选面板入口承载，见 §5 |
| 设置中枢 | 插件（薄） | 通用设置用原生；Gaea 自有项注册为 `settings.section` |
| 主题（玄墨、bloom 别名） | 原生 + 插件 | `ctx.theme` 别名令牌覆盖 |
| 三语 i18n | 插件 | `ctx.locale.register`；DSH 要求 zh 与 en 两本词典都齐 |
| 6 条上游同步脚本、挂载垫片、vendor | 原生（退役） | 上游插件直接装 |
| 编程板块的隔离栈管理页 | 原生 | 就是 DSH 标准预设 |

### 3.3 Agent 运行时（全部原生）

| V4 | DSH 原生 |
|---|---|
| agent loop、单 executor | `agent-loop` |
| 工具注册表、分发器、动态目录 | `core/tools` |
| 会话日志、sink、断点补拉 | `session`（JSONL 持久化、代际迁移、投影） |
| 审批三档、`request_permission`、headlessGate | `permission-presets`、`user-approval` |
| 沙箱 | `sandbox`（**Windows 后端为 partial**，成色待验证） |
| 子代理 `task` / `run_skill` 及控制族 | `subagent`、`subagent_fork`、`subagent-control` |
| DAG | `workflow`、`agent-team`（等价性待验证） |
| 后台任务、`bash_output`、`wait`、`kill_shell` | `jobs` 与 `job_*` |
| bash 执行 | DSH 自带的 bash 只支持 POSIX；Windows 上用上游插件 dsh-ops 的 `ops_bash`（§3.13） |
| 证据卡、回滚、产物登记 | `deliverables`（`present`、`workspace-changes`）+ 会话日志；**hash 与回滚等价性待验证** |
| 轨迹、上下文、GenUI | 原生 + 上游插件（dsh-context、dsh-trajectory、dsh-genui） |
| 计划模式、`todo_write` | `plan-mode`、`tool-todo` |
| hook、guardian | `guard`；hooks 只有实验性实现（待验证） |
| 溢出、大文件 | `spill`、`compaction` |

### 3.4 V4 的通用工具：不要、保留、DSH 替代

V4 的通用工具（不含造价、方案、文学、办公文档这些领域工具）分三类处置。判定依据是 DSH 对应件的实际能力，不是名字对得上。

#### 不要（7 个）：V5 不需要，DSH 也没有对应

| V4 工具 | 为什么不要 |
|---|---|
| complete_step | 步骤裁决，随 V4 运行时退役 |
| discover_tools | 动态工具目录；DSH 用预设管理工具面 |
| quarantine_list | 发布边界隔离账本，随 V4 的 bash 机制退役 |
| remember、memory_search、recall_archived | 记忆中枢已丢弃 |
| install_skill | 技能按目录放，或走插件市场装 |

#### DSH 替代（V4 的退役）

| V4 工具 | DSH 原生 | 差别 |
|---|---|---|
| ls | glob | |
| grep | grep（打包的 ripgrep） | 没有凭据围栏，见「保留」 |
| move_file | apply_patch 的移动，或命令行 | |
| edit_file | edit | 等价：DSH 有「先读后写」策略与版本守卫，相当于 V4 的 expected_revision |
| write_file | write | 等价同上；证据卡与回滚见「保留」 |
| read_file | read | **DSH 的 read 只认 UTF-8**，见「保留」 |
| bash、bash_output、kill_shell、wait | dsh-ops 的 `ops_bash`，后台任务走 `job_*`；退路是 DSH 的 pwsh | DSH 自带的 bash 不支持 Windows（`packages/shell/bash-local/README.md:141`），所以它在 Windows 上只给 pwsh。社区插件 dsh-ops 专门补这一块，见 §3.13 |
| web_search、web_fetch | 同名工具 | 搜索提供方要换成 V4 现用的；网页抓取 DSH 是整页转 Markdown，V4 是正文主提取 |
| browser_*（12 个） | browser-use | 实验性，默认不挂 |
| computer_*（6 个）、screen_capture | computer-use 与 cua-windows | 实验性；V4 的是成熟件，成色待实测 |
| read_skill | skill | |
| run_skill | skill 加 subagent | 形态不同：V4 是在子会话里跑技能 |
| ask | ask_user_question | |
| request_permission | user-approval | 审批走工具流水线，不再让模型调工具申请 |
| exit_plan_mode | plan-mode | |
| todo_write | todo_write | |
| session_search | session-query | 默认关闭，要开 |
| summarize_file、read_spill | spill 与 compaction | |
| task | subagent、subagent_fork | V4 的六道闸在 DSH 里是否保得住，待验证 |
| send_message、interrupt_agent、subagent_list | subagent-control 的 send_message、interrupt_agent、list_agents | |
| read_subagent_result | 子代理直接回传结果 | 形态不同 |
| `mcp__*` | mcp-client、mcp-manager | |
| sidebar_open | 右栏原生 | |
| routine_llm | 子代理选便宜模型 | 形态不同，成本更高 |
| genui_validate | 上游 dsh-genui 插件 | |
| 聊天板块的话题、重发、版本、导出、人格流 | DSH 会话原生 | |

#### 保留（4 件）：DSH 的对应件缺东西

| 保留什么 | DSH 缺什么 | 证据 |
|---|---|---|
| 回滚与证据卡 | DSH 的改动记录只给每轮的对比，不提供回滚；会话关掉或宿主重启后对比就没了；超过 2MB 的文件没有对比 | `packages/deliverables/workspace-changes/README.md:41,88` |
| GBK 读取 | DSH 的 `read` 只认 UTF-8；中文 Windows 上的清单、报价单导出文本常见 GBK | `packages/fs/tool-fs/README.md:317` |
| 凭据围栏 | V4 的读、搜、写拒绝碰凭据文件；DSH 的文件工具、文件策略、沙箱策略几个包的文档里没看到同类机制 | V4 `internal/gaea/tool/builtin/credential_fence.go` |
| 本地识图（vision） | DSH 的 `read_image` 把图片作为图片块放进会话请求：要求会话绑的模型本身能看图，否则直接拒绝；**之后每次请求都重复计费，直到上下文压缩**。V4 的 vision 是单独调识图模型，只把文字结果交给聊天模型，默认落到本机多模态模型 | `packages/fs/tool-fs/README.md:42,233`；V4 `internal/app/gaea_vision.go:20-28` |

四件都做成 Gaea 的旁车能力或小插件，与 DSH 的工具并存。其中「回滚」一条把 §8 原来挂着的「DSH 的 deliverables 是否够用」定性了：不够用。

#### 待定（2 个）

- ai_feedback：V4 的开发台账（独立库、永不注入）。DSH 有原生的消息反馈（点赞点踩），语义不同。要不要留这本台账？
- translate_text：可能被预设或子代理替代。

#### 3.4.1 对照简表

| V4 工具 | DSH 原生 |
|---|---|
| read_file、write_file、edit_file、move_file、ls、grep | read、write、edit、apply_patch、glob、grep |
| bash 及后台输出族 | dsh-ops 的 ops_bash（Windows）；退路 pwsh |
| web_search、web_fetch | web_search、web_fetch（搜索提供方要接 Gaea 自己的） |
| browser_*（12 个） | browser-use（实验性，提供方可换） |
| computer_*（6 个）、screen_capture | computer-use + cua-windows（实验性，Windows 成色待验证） |
| read_skill、run_skill、install_skill | skill + skill-filesystem |
| `mcp__*` | mcp-client / mcp-manager |
| ask | ask_user_question |
| session_search | session-query |
| summarize_file、read_spill | spill、compaction |
| vision | 保留：本地识图，见上 |
| remember、memory_search、recall_archived | 随记忆中枢丢弃；后期用市场插件 |
| 聊天板块的话题、重发、版本、导出、人格流 | DSH 会话原生（会话、重新生成、分叉、导出） |

### 3.5 四个预设（聊天用 DSH 自带，其余三个自建）

聊天用 DSH 自带的 chat 预设，插件清单照用，系统提示词换成 Gaea 的。其余三个预设各是一段 YAML 的子插件清单：身份提示词、指令文件、技能目录、MCP 工具、权限策略。四个预设的系统提示词见 §3.15。

| 预设 | 专属工具（走旁车） | 专属技能 | 并入的库 | 导航入口 |
|---|---|---|---|---|
| 聊天（DSH 自带） | 联网搜索与抓取（DSH 自带） | 无 | — | 「聊天」 |
| 造价 | 4 个 cost 工具 + `cad_ask`（读图）+ 文档工具（以表格为主：体检、重算、审计、说明文档） | 造价技能（测算口径、清单定额规矩） | 造价数据库（清单 → 定额 → 工料机） | 「造价」 |
| 方案 | 6 个 proposal 工具 + 文档工具（以文档为主：真编辑、成册、图表、WPS 转换） | 方案技能 | 方案库（四级标题、三路检索） | 「方案」 |
| 文学 | 21 个 wenxue 工具 + 绘梦生图 | 文学技能 | 角色库 | 「文学」 |

- 运行模式：V4 办公板块的「三档运行模式」（标准 / 造价 / 方案）被预设取代，切换预设就是切换运行模式。
- 文档工具在两个预设里的偏重是我的默认分法，可改。
- 聊天预设就是 DSH 自带的那条：它带着联网搜索与抓取，Gaea 不给它加工具，只把系统提示词换成 Gaea 的。
- 预设绑模型见 §3.11。

### 3.6 两个接入件、两个品牌件与一个挂名

| 接入件 | 原生部分 | Gaea 旁车 | Gaea 插件 |
|---|---|---|---|
| 模型中心 | 路由、密钥、模型目录用原生「模型」设置页。DSH 模型层支持自托管服务器与 OpenAI 兼容网关手填路由，**本地引擎不用写适配代码**（`packages/llm/llm-pi-ai/README.md:12`）。原生没有「按预设绑模型」，见 §3.11 | 本地引擎进程管理（启停、显存、空闲退出）+ 运行监测；能力包自己的模型（生图、视觉、向量） | 导航面板「模型中心」，内含三张卡：预设模型、能力包模型、本地引擎 |
| 绘梦 | — | `internal/ai`（ComfyUI、GLM、抠图、扩图） | 导航面板（图库 + 生成）；`image_gen` 工具按预设开放 |
| CAD 读图 | — | `cad_ask` + `internal/gaea/cad`（889 行）：图框质量闸，识图走 vision | 右栏 CAD 页签（沿用 V4 的 `CadPanel` 重做）。并入造价预设，见 §3.12 |
| 品牌 | 四个品牌插槽（侧栏的标与名字、首页的标与底层画面）；主题挂上游 dsh-bloom-theme | — | `brand-gaea`：占插槽，关于页。只到窗口内。见 §3.14 |
| 开机动画 | 上游插件 `dsh-boot-video`：首页注入首帧、全屏成片带声音、跳过、设置页、导入 | 不走旁车 | 不另写插件。Gaea 只合成一条 mp4 并导入。见 §3.14 |
| 众神殿（挂名） | — | 首期不迁 | 首期不做。后续处理时再定：保留 Go 旁车，还是改用 DSH 的 `agent-team` |

### 3.7 丢弃（不迁入 V5，V4 原样保留）

| 组件 | 规模 | 后期替代 |
|---|---|---|
| 进度计划 | Go 0.5 万 + 前端 2.3 万行 | 市场插件 |
| 微信助手 | 小 | DSH 自带飞书 / QQ / Telegram 连接器（实验性），没有微信 |
| 记忆中枢 | Go 0.5 万行 + 面板 | 市场插件；dsh-nebula-memory 是现成候选 |
| whisper（情绪、数字生命、主动行为） | Go 1.36 万行 | — |

CAD 已于 2026-12-12 收回，并入造价预设（§3.12 B）。

### 3.8 方案、造价两个预设的文档工具（Gaea 的核心价值，旁车）

DSH 原生只有渲染、格式转换、重算（LibreOffice 引擎）；它的「编辑」是模型现写 python-docx / openpyxl / python-pptx 脚本，技能文档自己列了格式丢失等限制（`packages/skill/skill-office/assets/office/SKILL.md:9-13`）。所以 Gaea 的文档引擎保留，作为这两个预设的专属工具。

| V4 | 处置 | 理由 |
|---|---|---|
| OOXML 真编辑（docx / xlsx / pptx apply，修订制、编号联动、题注、目录域） | 旁车 | DSH 没有等价引擎 |
| WPS / Office 实时编辑档（打开、编辑、选区、划词即改） | 旁车 | 独有 |
| 格式转换（WPS 优先、扫描件在线 OCR） | 旁车主，原生 `document_convert` 兜底 | WPS 的中文保真度是独有资产 |
| 版式渲染给视觉模型 | 原生 `document_render` + 旁车 | |
| 表格体检、成册编制、Markdown 机检 | 旁车 | 独有 |
| 图表、示意图、场地平面图 | 旁车渲染 + 原生 GenUI | |
| OCR | 旁车 | |
| 文档类技能 | 原生 skill-office + Gaea 技能子集 | |
| translate_text、routine_llm | 待定 | 可能被预设或子代理替代 |

### 3.9 文学

见 §4。文学专属的隐私保护（PIN、隐藏、失焦遮罩）与手机阅读随文学预设迁入。

### 3.10 落点与两条通道

```text
gaea/                         V5 自己的仓库（不改 deepseek-harness）
├── profile/                  Gaea profile：bundles 列表 + cordis.patch.yml
├── bundles/gaea/             一个 bundle 包：patch 文件挂所有 Gaea 插件与预设
├── presets/                  cost / proposal / wenxue 三个自建预设（聊天用 DSH 自带）
├── prompts/                 四个预设的系统提示词（聊天、造价、方案、文学），见 §3.15
├── plugins/                  TS 插件（界面端 + 宿主端两半）
│   ├── panel-chat            「聊天」导航面板（新建聊天会话）
│   ├── panel-cost            「造价」导航面板（造价库 + 新建会话）
│   ├── panel-proposal        「方案」导航面板（方案库 + 新建会话）
│   ├── panel-wenxue          「文学」导航面板（角色库、书架 + 新建会话）
│   ├── panel-imagegen        「绘梦」导航面板
│   ├── panel-pantheon      「众神殿」导航面板（后续处理，首期不做）
│   ├── panel-modelcenter     「模型中心」导航面板（三张卡）
│   ├── tab-wenxue            文学右栏页签（插图、时间线）
│   ├── preset-model          预设绑模型（宿主端 + 设置卡）
│   ├── host-gaea             宿主路由 /gaea/api/* + 旁车进程托管
│   └── brand-gaea           品牌：占四个品牌插槽 + 关于页
├── boot/                 开机成片：合成好的一条 mp4，导入上游 dsh-boot-video
└── sidecar/                  Go 能力服务：一个 exe，按预设暴露命名空间
```

- **模型通道 = MCP。** 预设里写 `@deepseek-ai/dsh-mcp-client` 行，指向旁车；造价、方案、文学三个预设开不同的命名空间（聊天用 DSH 自带的，不接旁车）。DSH 文档明说可以按作用域配置（`docs/subsystems/mcp.md:13`）。
- **界面通道 = 宿主路由。** 宿主插件用 `ctx.webServer` 注册带会话凭证的路由，界面端同源 `fetch`。上游 better-sidebar 插件就是这么做的（`/sidebar/api/<method>`），不需要改 DSH 源码。

**性能与配置事实（2026-12-12 实测，加读 `packages/mcp/mcp-client/README.md`）**

- 跨进程不是瓶颈。本机实测（Node 经 stdio 收发按行分隔的 JSON；量的是传输底数，不含 DSH 自己的工具流水线）：回执约 1 KB 时中位 0.03 毫秒、p99 0.18 毫秒；约 100 KB 时中位 0.24 毫秒；约 1 MB 时中位 4.8 毫秒。起子进程到首次应答约 40 毫秒，每次连接只付一次。工具自己的耗时（读表、调 WPS、跑脚本）是几百毫秒到几分钟量级，传输可以忽略。
- MCP 工具走 DSH 的工具流水线：可取消、有权限检查、结果落记录（`docs/subsystems/mcp.md:7`）。沙箱不罩旁车自己的文件写入，写域规则由旁车自己守。
- **每次调用默认 60 秒超时**（`toolCallTimeoutMs`，`mcp-client/README.md:61`）。生图、WPS 转换、成册这类长活要调大。
- **旁车起不来时 DSH 照常启动**，只是没有这些工具（`failOnStartupError` 默认 `false`，`:66`）。要改成启动失败就报错，否则会话里只会看到模型说「没有这个工具」。
- 工具清单在第一轮对话之前就绪，定义前缀稳定（`:102,221`），不打乱前缀缓存。断线自动重连，500 毫秒起退避到 30 秒，最多 10 次（`:68-70`）。
- DSH 原生有按需加载（`toolLoading: on-demand`，`:71,109`）：工具定义不进每次请求，模型用 `mcp__<服务名>__load_tools` 按需加载。等同 V4 的动态工具目录，造价、方案预设工具多时可以开。
- 旁车可以返回一段「服务器说明」进系统提示（上限 32KB，`:65`），V4 的运行模式说明行可以放这里。
- 进程形态我的默认：先按 DSH 的标准做法，stdio、每个会话一个旁车进程，隔离好、零管理；内存或起速成为问题再换常驻服务加 HTTP（DSH 两种传输都支持，旁车协议不变）。
- **后续**：用户拍板「先走旁车，后续再逐步移植内置」。我的看法是按需移，不设全面移植目标，理由见 §0.2 末。
- **进程托管。** 旁车由宿主插件经 `ctx.subprocess` 拉起；V4 的「关闭即杀」语义是否保得住，待验证。

### 3.11 不同预设如何用不同模型（V4「功能绑定」的 V5 形态）

**DSH 原生没有功能绑定。** 它只有两样：

- 一个全局默认模型，整个 profile 一个（`packages/core/agent-default-model/README.md:12`）；创建会话时读它（`packages/api/session-controller/src/commands.ts:301`）。
- 每个会话手动切换（`/model` 弹窗），写进会话日志，恢复会话时保留（`packages/core/agent/README.md:52-56`）。

预设本身不带模型字段：字段只有 id、plugins、name、description、order（`packages/preset/agent-preset/README.md:40-47`）。

**Gaea 的做法：一个小插件，不改上游。** 用 DSH 的三个现成扩展点：

| 扩展点 | 事实 | 用法 |
|---|---|---|
| `agent.model.select()` | 给下一步指定模型与推理档，记入会话日志 | 套用绑定 |
| 串行事件 `agent/created` | 首个步骤开始前会等监听器跑完 | 新建会话时的触发点 |
| 会话事件 `agent-preset/selected` | 切换预设时写入会话日志，并转发到客户端 | 切换预设时的触发点 |

规则（草案）：

1. 新会话的当前预设有绑定 → 用绑定的模型与推理档。
2. 在还没开始对话的会话上切换预设 → 套用新预设的绑定。
3. 用户手动改过模型之后 → 以用户为准，恢复会话不再覆盖（DSH 原生语义）。
4. 没有绑定的预设（含 DSH 自带的标准预设）→ 走 DSH 全局默认，行为不变。

设置卡「预设模型」放在「模型中心」导航面板里：聊天（DSH 自带）、造价、方案、文学各一行，选模型与推理档；候选与原生「模型」设置页同源。

**这一条已读源码，未实跑**，列入 M0 验证。

### 3.12 造价、方案、文学三个预设的工具与技能清单

以 V4 现行口径为底：V4 办公板块的造价档、方案档各自显示哪些工具，是代码里写死的（`internal/app/office_runmode.go`、`internal/gaea/tool/toolgroups.go`）；文学是 21 个专属工具加技能白名单（`internal/app/wenxue_tool_policy.go`、`wenxue_skills.go`）。下面在这套口径上对照 DSH 原生工具做了取舍，标「我的取舍」的几处与 V4 不同。

#### A. DSH 原生工具：三个预设各保留哪些

**行清单口径（2026-12-18 用户令）**：三个预设的插件行 = 官方 `standard` 清单**全集 − 有案可查的刻意不挂**。上游 `dsh-agent-preset` 没有继承（配置只有 `id / name / description / order / plugins`），预设各是摊平清单；此前三板块是照 standard 手抄的「精简面」，手抄时漏了 plan-mode / goal / web / 后台作业。现由 `scripts/check-patch-yaml.mjs` 按行 id 对 `preset-standard` 做包含断言守门，刻意不挂清单在脚本里（改清单须同步改预设行上方注释）。

| DSH 工具 | 造价 | 方案 | 文学 | 理由 |
|---|---|---|---|---|
| read、glob、grep | 保留 | 保留 | 保留 | 查资料、读文件 |
| write、edit | 保留 | 保留 | 保留 | 过程文件、设定文档。与 V4 一致；有绕过写域的风险，见本节末 |
| apply_patch、str_replace_editor | 不挂 | 不挂 | 不挂 | 与 write、edit 重复 |
| 命令行：`ops_bash`（dsh-ops），后台任务走 `job_*` | 保留 | 保留 | 不挂 | bash 可用时隐藏 pwsh；文学默认不挂命令行（我的取舍）。见 §3.13 |
| web_search、web_fetch | 保留 | 保留 | 保留 | 查规范、查信息价、查资料 |
| read_image（看图） | 默认不挂 | 默认不挂 | 默认不挂 | 识图走 Gaea 的 vision：本地模型，只回文字，省成本。预设绑的模型本身能看图时可以开，做成按预设的开关（我的默认） |
| ask_user_question | 保留 | 保留 | 保留 | |
| todo_write | 保留 | 保留 | 保留 | V4 三边都有 |
| 计划模式（plan-mode） | 保留 | 保留 | 保留 | 2026-12-18 用户令改「保留」：V5 已独立进化，不以 V4 口径为准（原「文学不挂，V4 文学已摘」作废） |
| present（交付） | 保留 | 保留 | 保留 | |
| skill + skill-filesystem | 保留 | 保留 | 保留 | 各挂各的技能目录 |
| agent-instructions（读工作区 AGENTS.md） | 保留 | 保留 | 保留 | V4「行为规矩走板块脑 AGENTS.md」靠它 |
| 每轮提醒（time-context） | 保留 | 保留 | 保留 | |
| 上下文压缩（compaction） | 保留 | 保留 | 保留 | |
| subagent、subagent_fork（派发） | 保留 | 保留 | 保留 | V4 文学保留派发 |
| 子代理管理（list_agents 等 4 个） | 保留 | 保留 | 不挂 | V4 文学已摘 |
| document_render / convert / recalculate | 不挂 | 不挂 | 不挂 | 与 Gaea 文档工具重叠，两套会让模型选错（我的取舍） |
| skill-office（python-docx 编辑） | 不挂 | 不挂 | 不挂 | 与 Gaea 真编辑冲突（我的取舍） |
| workflow、ralph、agent-team | 不挂 | 不挂 | 不挂 | 首期不挂 |
| goal 工具 | 保留 | 保留 | 保留 | 2026-12-18 用户令补挂：V4「GoalCard 系」排除项只针对 V4 自建件，上游原生 Goal 栈照 standard 挂（`/goal` 命令 + `get_goal` / `create_goal` / `update_goal`；服务与续行驱动器在宿主层）。原「不挂」作废 |
| schedule 工具（定时提醒） | 不挂 | 不挂 | 不挂 | |
| lsp、terminal、run_code、cordis_inspect、插件管理 | 不挂 | 不挂 | 不挂 | 编程域 |
| browser-use、computer-use | 不挂 | 不挂 | 不挂 | 同 V4 精简面默认关；后续在能力面板开 |

#### B. 造价预设

| 类别 | 清单 |
|---|---|
| 造价专属（5） | cost_project、cost_project_apply、cost_library、cost_audit、cad_ask（读图：图框质量闸加识图，只读） |
| 表格（4） | xlsx_apply、xlsx_audit、xlsx_recalc、xlsx_profile |
| 文档（4） | office_generate（组价表、测算说明）、docx_apply（修订说明）、format_convert（WPS：报价单和清单的 PDF 转 Excel、扫描件 OCR）、ocr |
| 图面与识图（3） | doc_render（版式给视觉模型核对）、chart_gen、vision（本地模型识图） |
| 技能：造价专属内嵌（2） | cost-estimation-playbook、soil-remediation-costing |
| 技能：通用文档 | xlsx、docx、pdf |
| 不挂 | 进度计划（已丢弃）、方案库、长文编制、PPT、示意图、生图 |

#### C. 方案预设

| 类别 | 清单 |
|---|---|
| 方案库专属（6） | proposal_save、proposal_search、proposal_read、proposal_update、proposal_delete、proposal_export |
| 长文编制（3） | longdoc_manifest、longdoc_build、longdoc_verify |
| 机检（1） | md_validate |
| 文档（6） | office_generate（Word、PPT）、docx_apply、pptx_apply、xlsx_apply（数据表）、format_convert、ocr |
| 图面与识图（6） | doc_render、chart_gen、diagram_gen、site_plan、image_gen（方案配图）、vision（本地模型识图） |
| 技能：方案专属内嵌（3） | proposal-longform、proposal-review、soil-remediation-proposal |
| 技能：通用文档 | docx、pptx、pptx-template、xlsx、pdf、engineering-figures、gongwen-9704 |
| 不挂 | 造价 4 件、cad_ask、进度计划（已丢弃） |

#### D. 文学预设

| 类别 | 清单 |
|---|---|
| 章节族（6） | chapter_write、chapter_read、chapter_list、chapter_deliver、candidate_write、candidate_promote |
| 定稿族（4） | final_write、final_read、final_list、final_sync |
| 角色族（4） | character_write、character_read、character_list、character_import（从角色库导入） |
| 时间线族（2） | timeline_append、timeline_read |
| 成册（1） | book_build |
| 统计与体检（4） | stats、quality_check、style_report、briefing |
| 插图与识图（2） | image_gen（绘梦）、vision（本地模型识图） |
| 技能：内嵌（1） | wenxue-workbench（工作台纪律） |
| 技能：中性（1） | skill-creator |
| 技能：档位专属（1） | novel-chapter-branches（只在无限制档可见，沿用 V4 的档位闸） |
| 不挂 | 办公域全部（文档、造价、方案库、进度、CAD、浏览器、图表、GenUI） |

以上 `wenxue_*` 专属工具共 21 个，全走旁车；image_gen 走绘梦，vision 走识图。

#### E. 三个预设都有的

- 身份提示词各一份。V4 已有两稿独立成文（办公、文学），造价、方案另有运行模式行，可以直接搬。
- 审批策略按预设配置。
- 旁车的 MCP 命名空间按预设开：造价只开造价、CAD 与文档，方案只开方案与文档，文学只开文学与绘梦。

#### F. 五处要说清

1. **通用的 write、edit 会绕过专属工具的写域规则。** 例如文学模型可以直接用 write 把正文写进定稿目录，绕开「定稿只能走 final_write」和字数门禁。V4 文学引擎同样带着 write_file，这是既有口径。V5 默认保留，把「防绕过」列入 M0 验证（靠审批策略或 DSH 的文件策略钩子）。
2. **不挂 DSH 的 document_* 与 skill-office，是有代价的。** 好处是模型不会在两套文档路线之间选错；代价是 WPS 不可用时少了 DSH 的 LibreOffice 兜底（Gaea 自己的本地兜底仍在）。
3. **文学默认不挂命令行是我的取舍。** V4 文学引擎其实带着 bash；V5 默认不挂，需要跑脚本时再开。
4. **Windows 上的命令行靠 dsh-ops。** DSH 自带的 bash 不支持 Windows，bash 是上游插件 dsh-ops 补的（§3.13）。
5. **识图默认不用 DSH 的 read_image，是我的取舍，但做成了按预设的开关。** read_image 把图片放进会话请求，之后每次请求重复计费，还要求会话绑的模型能看图；Gaea 的 vision 单独调识图模型，只回文字，默认走本地模型。识图模型在模型中心的「识图」卡里配。预设绑的模型本身能看图时，read_image 可以开。

### 3.13 Windows 上的命令行：用 dsh-ops 的 bash

**事实（2026-12-12 核对）**

- DSH 自带的 bash 执行器只支持 POSIX，明写 Windows 不支持（`packages/shell/bash-local/README.md:141`）。所以标准预设在 Windows 上关掉 bash、只给 pwsh（`packages/bundle/web-app/presets/standard.patch.yml:21-26`）。
- 本机两处 DSH（官方桌面、编程板块）都装了社区插件 **dsh-ops 0.5.7**（MIT，T-Auto）。它在 Windows 上提供 `ops_bash` 并默认隐藏 pwsh（`README.md:25-26`）；官方桌面的默认预设就是它带的 `ops-ptc`（`~\.dsh\profiles\desktop\cordis.patch.yml:51`）。
- 它解决的不只是「有没有 bash」。DSH 的 Windows 受限令牌下，普通 MSYS 起不来（建不了 signal pipe），Git for Windows 也一样；dsh-ops 随包带固定摘要的 bash 载荷（约 100MB）加 IPC 兼容代理，bash 才能在受限会话里跑。受限模式下只认这份载荷，自定义 bash 路径会被拒绝（`docs/常见问题.md`「受限模式下 ops_bash 无法运行自定义 bashPath」节）。
- 它对自建预设有正式接口：`integration({ preset: <预设 id>, shell: true })`，或在插件行的 `presets` 映射里按预设 id 配。shell 与「用它的文件工具替换官方 read、write」是两个独立开关，默认不替换（`docs/集成接口.md:8-37`）。

**V5 的做法（我的默认）**

- 造价、方案两个预设开 `shell: true`，bash 可用时隐藏 pwsh。文学维持不挂命令行。
- 不替换官方文件工具（`replaceOfficial: false`）。回滚与证据卡建立在 DSH `write`、`edit` 的对比元数据上，换掉会牵连。它另外带的 16 个 `ops_*` 文件工具、结果预算、动态工具加载，首期不用。
- V4 文档技能的命令行不用改。本工作区 `.gaea/skills` 里 docx、pdf、pptx、pptx-template、xlsx 五个技能共 23 段 bash 命令，几乎全是单行的「python 脚本 参数」；bash 专属写法只有 2 处 heredoc 和 1 处续行。造价、方案的内嵌技能在 Go 里，另算。

**风险**

- **宿主版本。** dsh-ops 0.5.7 声明支持的宿主范围是 `>=0.2.2-rc.1 <0.2.3-0 || 0.2.3-alpha.2`，V5 基座 `0.3.0-alpha.1` 不在内。编程板块是对 alpha.4 精确版本豁免才跑起来的（V4 `.gaea/AGENTS.md:131`）。能不能用要在 M0 实测（§8 第 5 条）；验不过的退路是 pwsh，或等上游适配，不 fork。
- bash 在沙箱会话里的成色要实测，同在 §8 第 5 条。官方桌面现在的默认权限档是 `danger-full-access`（同文件 `:46`），日常并不在沙箱里跑，所以这条在现有用法下没暴露过；Gaea 的预设若配成工作区内修改档，就会走到受限模式。
- 多一个要跟着 DSH 升级追的上游插件，以及约 100MB 的随包载荷。

### 3.14 品牌与开机动画

v0.2 到 v0.10 漏了这两样。2026-12-12 用户定案：**品牌只到窗口内，用插件；开机动画直接用上游 `dsh-boot-video`。**

**品牌：`brand-gaea`，只到窗口内**

- DSH 换品牌的唯一途径是占插槽（`packages/client/ui-brand-official/README.md:44`）。可占四处：`sidebar.brand.mark`、`sidebar.brand.name`、`conversation.hero.brand.mark`、`conversation.hero.frame`。Gaea 插件占这四处，profile 里不挂官方的 `ui-brand-official`。
- 主题挂上游 `dsh-bloom-theme`（本机两处 DSH 都装着，声明 `>=0.2.2-rc.1`）。V5 的界面就是 DSH 的界面，上游的材质与动效直接生效，不需要 V4 那套令牌桥。
- 关于页做成设置卡，内容沿用 V4 的 `AboutPanel`。
- 窗口标题、程序图标、安装包名字仍是 DeepSeek 的（构建期决定，`DSH_CLIENT_TITLE`，`apps/web/vite.config.ts:24`）。用户接受，不出自建桌面包。

**开机动画：直接用上游 `dsh-boot-video`（1.0.2）**

- 它怎么做：宿主半边订阅 `webserver/index-inject`，在文档解析阶段写入首帧，盖住 DSH 自己的加载卡；浏览器半边全屏播放、淡出（`packages/host/webserver/README.md:77`）。声明的宿主要求是 DSH >= 0.2.0-rc.1，没有上限。
- 装法：`dsh plugin --profile <profile> add dsh-boot-video`，或在桌面端「设置 → 插件 → 添加插件」。装完必须完全退出再打开，桌面端的首页注入表在宿主启动时收集一次。
- 它能给 Gaea 的：全屏 mp4 带声音（桌面版直接出声）、点击或 Esc 跳过、独立设置页「开机动画」、导入自己的 mp4、预览。
- Gaea 要做的只有一件：把 V4 的成片和配乐合成一条 mp4。它只收 H.264 视频加 AAC 音频，建议 15MB 以内、20 秒以内。V4 的成片是 1600×900、6.04 秒、无音轨，配乐是单独的 wav。
- 丢掉的两样 V4 才有的：DOM 的标与进度、四槽位动画包。标和进度可以烤进片子，换片用它自己的导入。
- 留意三点：导入的片子存在插件自己的 `assets/user/` 里，升级插件可能被覆盖，Gaea 的原片要另存、升级后重新导入；首帧是一块纯黑，不是海报；Electron 窗口刚出来的瞬间仍有一小段空白。

### 3.15 四个预设的系统提示词（整体修改，把 Gaea 好的移植过来）

2026-12-12 用户拍板。聊天预设不再「原样不动」：DSH 自带的 chat 预设带一句身份「该助手为DeepSeek，由深度求索公司创造。」（`packages/bundle/web-app/presets/chat.patch.yml:14`）。DSH 的 persona 插件能把一段文字当成完整的系统提示词（`complete: true`，`packages/preset/persona/README.md:42`），所以聊天可以整份换成 Gaea 的。

V4 的提示词源（已盘点，未细读）：

| 文件 | 是什么 |
|---|---|
| `internal/gaea/boot/sysprompt.go:94` `buildSystemPrompt` | 办公主提示词的装配入口 |
| `internal/prompt/prompt.go:180` `BuildSystemPrompt` | 提示词模板引擎 |
| `internal/app/office_runmode_systemprompt.go:81` | 三档运行模式的说明行（标准、造价、方案） |
| `internal/gaea/agent/wenxue_prompt.go`、`internal/app/wenxue_engine.go:113`、`wenxue_prompt_ui.go` | 文学身份提示词 |
| `internal/gaea/boot/office_live_prompt.go`、`delivery_prompt.go` | 办公的实时注入与交付规则 |
| `internal/gaea/config/config.go:1346,1364` | 用户可覆盖的提示词文件 |
| `internal/pantheon/prompts.go`、`internal/whisper/*prompt*` | 众神殿（挂名）、whisper（已丢弃），不迁 |

做法：

1. 逐个读上面几处，按「身份、原则、工具纪律、交付规则、运行模式说明」拆成条目。
2. 每个预设定一份：聊天（轻，只有身份和对话态度）、造价、方案、文学。
3. 每条标明来自 V4 哪一处，还是新写。
4. 真机看每个预设实际生效的系统提示词，不只看文件。

## 4. 预设之间怎么隔离（文学是硬要求）

### 4.1 现状的问题

V4 是「后端分、前端拷贝」：文学后端已经是独立引擎，前端却是整树拷贝（436 个文件）。V4 自己的记录里写着这条路上的坑：工作目录串根、全局技能解析器把两个引擎串仓。这些是「靠约定隔离」的病。

### 4.2 V5 的做法

造价、方案、文学三个预设**共享同一套内核和界面**，差异全部写在预设里。

| 维度 | V4 | V5 |
|---|---|---|
| 前端 | 整树拷贝 | 同一套界面；页签按预设显隐 |
| 引擎 | 多个引擎实例 | 同一内核；预设各自重组 Agent |
| 工具 | 过滤名单 + 专属工具 | 预设开不同的 MCP 命名空间；旁车内保留写域规则（定稿域、候选域） |
| 技能 | 白名单子集 | 预设的技能目录不同 |
| 身份提示词 | 两稿独立 | 每个预设的 `persona` 各一份 |
| 工作目录 | 靠引擎各自锚定（踩过串根） | 工作区注册表：文学会话的 cwd 就是小说目录 |
| 会话目录 | 自管独立目录 | DSH 会话归属工作区，天然分开 |
| 模型 | 按板块路由 | 预设绑模型，由 Gaea 小插件实现（§3.11） |

### 4.3 隔离强度要说实话

DSH 原话：「预设不是安全沙箱：YAML 和插件都能执行宿主代码」（`packages/preset/agent-preset-registry/README.md:101`）。预设给的是**能力隔离**（看得见哪些工具和技能），不是硬边界。硬隔离由三处补：

1. 旁车工具自带根目录约束——V4 的 `ResolveRelWithin` 与写域规则原样保留，不依赖 DSH。
2. 审批策略按预设配置。
3. Windows 沙箱成色待验证。

**退路**：如果验证发现文学与造价、方案在同一进程里有串扰，文学改走独立 profile、独立进程（DSH 支持多个 profile 多个数据家）。前端仍不拷贝。

### 4.4 文学的八页签去哪

| 页签 | V5 落点 |
|---|---|
| 对话 | DSH 原生会话 |
| 轨迹 | DSH 原生会话视图 + 上游插件 |
| 上下文 | 上游 dsh-context |
| 文件树 | DSH 原生文件侧栏 |
| 书架、新建小说、角色 | 导航面板「文学」 |
| 插图、时间线 | 文学右栏页签 |
| 记忆、洞察、舰队 | 记忆随记忆中枢丢弃后另议；洞察、舰队待定 |

## 5. 一级导航（保留）

用户拍板保留一级导航。做法：**用 DSH 左侧栏的钉选面板入口承载，Gaea 不自绘导航**。

- 每一项 = 一个全局面板（根级 `main` keyed slot）+ 左侧栏里同 id 的图标（`packages/client/ui-layout/README.md:36`、`packages/client/ui-sidebar/README.md:42`）。
- 左侧栏折叠时是一条 56px 的图标轨，形态接近 V4 的图标导航。
- 「新建会话」调 DSH 原生的建会话接口并指定预设（`createSession` 接受预设参数，`packages/api/session-controller/src/agent.ts:216`）。

### 5.1 默认条目（我的默认，可改）

| 导航项 | 点开是什么 |
|---|---|
| 聊天 | 直接新建一个聊天会话（DSH 自带的 chat 预设） |
| 造价 | 造价主页：造价库 + 该预设的最近会话 + 新建会话 |
| 方案 | 方案主页：方案库 + 该预设的最近会话 + 新建会话 |
| 文学 | 文学主页：角色库、书架 + 该预设的最近会话 + 新建会话 |
| 绘梦 | 图库 + 生成 |
| 模型中心 | 三张卡：预设模型、能力包模型、本地引擎 |

设置用 DSH 原生入口，Gaea 自有设置注册成设置节。

众神殿暂时挂名：首期不占导航位，后续处理时再加为第 7 条。

### 5.2 「库并入预设」与导航的关系

库属于预设：数据、工具、技能都在预设里。导航上的「造价」「方案」「文学」只是各自预设的门面——看库不需要先开会话。

右栏页签只留给贴着会话走的东西（文学的插图、时间线）。

## 6. 分期

以长期计划为准：`archive/gaea-v5-longterm-plan-2026-12-12.md`（2026-12-25 第三次梳理移入 docs/archive/） §3（分期与估时）、§4（M0 清单）、§5（止损点）、§8（与 V4 的关系）。本节只留梗概，不重复维护。

M0 验证 → M1 能打开（品牌、开机动画、导航空壳）→ M2 造价 → M3 方案 → M4 文学 → M5 绘梦与模型中心 → M6 收尾。粗估合计 4～7 个月，是我的估计，M0 做完重估。V4 不冻结，V5 与它长期并行。

## 7. 待拍板

已定的不再列：M0 开工、开机动画用 dsh-boot-video、品牌只到窗口内、CAD 不丢弃、系统提示词整体修改（§0.1 第 14～18 条）。

1. **CAD 的口径**：用户原话「CAD 是否不真的丢弃」，我按「保留、并入造价预设」理解。开工时确认一句。
2. **系统提示词的范围**：我理解「整个系统提示词要修改」指四个预设都重做，聊天预设明确在内。
3. **零散文档活走哪**：我的默认是把 Gaea 文档工具也挂给 DSH 标准预设；不挂的话这类活只有 DSH 原生文档工具，保真度低。
4. **一级导航的 6 个默认条目**是否认可。
5. **文档工具在两个预设里的偏重**（造价以表格为主、方案以文档为主）是否认可。
6. **§0.2 的其余默认**是否认可（运行监测并入模型中心、双空间作废、没点名的组件不迁、本地语音首期不迁）。
7. **Windows 上的命令行走 dsh-ops 的 bash**（§3.13）是否认可；验不过时退到 pwsh 能不能接受。
## 8. 待验证的假设与已知代价

| # | 事项 | 性质 |
|---|---|---|
| 1 | 「造价」导航面板（造价库 + 新建会话），零垫片跑通，令牌别名化不与主题打架 | 翻盘项 |
| 2 | 两条通道：MCP 工具进会话；宿主路由通到旁车；审批对旁车工具生效（文档说生效，`docs/subsystems/mcp.md:7`，未实跑）；长活超过 60 秒默认超时要调大 | 翻盘项 |
| 3 | 文学预设与造价、方案预设互不可见对方工具，文学 21 个工具走旁车无串扰 | 翻盘项 |
| 4 | 升一个小版本，量 Gaea 插件的断点数与修复时长 | 翻盘项 |
| 5 | Windows：沙箱成色、WPS COM 在 DSH 子进程模型下可用、本地引擎进程托管、**dsh-ops 的 bash 在 0.3.0-alpha.1 上能否用**（§3.13） | 翻盘项 |
| 6 | 预设绑模型的实现（§3.11）：在 `agent/created` 里调 `agent.model.select()` 是否赶得上首个请求；切预设后能否重新套用 | 已读源码，未实跑 |
| 7 | 文学右栏页签按当前会话的预设显隐：`agent-preset/selected` 事件已转发到客户端（`packages/api/remotes/src/remote-events.ts:28`），有依据 | 未实跑 |
| 8 | 回滚与证据卡：已查实 DSH 的改动记录不够用（只给对比、不提供回滚、不持久），保留 Gaea 的做成插件（§3.4） | 已定性，待实现 |
| 9 | i18n：DSH 要求 zh、en 词典都齐，V4 页面内容是 zh 单语 | 迁移税：要补英文词典 |
| 10 | 样式：DSH 的界面规矩是 CSS Modules + `--dsw-alias-*` 令牌、不加组件库与 Tailwind（`docs/web-styling.md:19-20`）。这是仓内门禁，对仓外插件不强制，但不守就会跟主题打架 | 迁移税：要迁的界面都要重皮（这一条是我的推断） |
| 11 | 窗口标题是构建期常量，不是运行时插槽（`ui-brand-official/README.md:89`） | 用官方桌面端时标题栏仍是 DeepSeek Harness |
| 12 | 本地无鉴权引擎接 DSH 模型层需要占位凭据（`llm-pi-ai/README.md:309`） | 配置细节 |
| 13 | 导航面板的钉选状态是否持久、能否预设默认钉选（0.2.3 的文档写的是不持久，0.3.0 待核） | 影响一级导航的默认形态 |
| 14 | 界面重建的工作量没估：造价库、方案库、角色库、文学页签、绘梦、模型中心都要按 DSH 的样式与双语规矩重做（V4 前端自有代码约 30 万行） | 可能是 V5 最大的一块工，待估 |
| 15 | 首页注入 `webserver/index-inject` 在 0.3.0-alpha.1 上可用，首帧能盖住 DSH 的加载卡。上游 `dsh-boot-video` 的宿主要求是 `>=0.2.0-rc.1`，没有上限 | 翻盘项：不过则开机动画退成「加载完再播」 |
| 16 | 不挂 `ui-brand-official`、由 `brand-gaea` 占四个品牌插槽，在官方桌面端上生效；`dsh-app-row-brand` 能否改窗口标题栏 | 影响品牌能做到哪一层 |

## 附：锚点索引

- 预设定义与字段：`packages/preset/agent-preset/README.md:12,40-47`；隔离域 `agent-preset-registry/README.md:58`；非安全沙箱 `:101`；第三方新增走 bundle patch `:48`。
- 预设样例：`packages/bundle/web-app/presets/{standard,chat,ptc,minimal,cordis}.patch.yml`。
- 导航面板：`packages/client/ui-layout/README.md:36`、`packages/client/ui-sidebar/README.md:42,46`；建会话可指定预设 `packages/api/session-controller/src/agent.ts:216`。
- 右栏：`docs/subsystems/sidebar-right.md:3`（每个会话一片）、`:94`（全屏）、`:112`（页签要求前台会话）。
- 设置：`packages/client/ui-settings/README.md:45-49`；主题 `packages/client/ui-theme/README.md:44`；品牌 `packages/client/ui-brand-official/README.md:44,89`。
- 模型层：`packages/llm/llm-pi-ai/README.md:12,309`；原生模型设置页 `packages/client/ui-settings-models/README.md:12`。
- 预设绑模型：全局默认 `packages/core/agent-default-model/README.md:12`；会话模型 API `packages/core/agent/README.md:52-56`；预设无模型字段 `packages/preset/agent-preset/README.md:40-47`；预设选择写入会话日志 `packages/api/session-controller/src/agent.ts:413`；创建时读全局默认 `packages/api/session-controller/src/commands.ts:301`；`agent/created` 监听先例 `packages/api/session-controller/src/state/listener.ts:46`。
- 宿主路由：`packages/host/webserver/README.md:63`。
- 办公原生栈：`packages/document/office-kit/README.md:12`、`packages/skill/skill-office/assets/office/SKILL.md:9-13`。
- 沙箱 Windows 为 partial：`docs/subsystems/sandbox.md:30`。
- MCP 按作用域配置：`docs/subsystems/mcp.md:13`。
- Windows 命令行：DSH 自带 bash 仅 POSIX `packages/shell/bash-local/README.md:141`，标准预设按平台开关 `packages/bundle/web-app/presets/standard.patch.yml:21-26`；dsh-ops（本机实装 `C:\AI\dsh\home\profiles\web\node_modules\dsh-ops`，0.5.7）`README.md:25-26`、`docs/Bash与PowerShell共存.md:5,18-20`、`docs/集成接口.md:8-37`、`docs/常见问题.md`「受限模式下 ops_bash 无法运行自定义 bashPath」节、`package.json` 的 peerDependencies；宿主豁免记录 V4 `.gaea/AGENTS.md:131`。
- 识图：`packages/fs/tool-fs/README.md:42,233`；V4 `internal/app/gaea_vision.go:20-28`。
- 首页注入：`packages/host/webserver/README.md:77`；注入行类型 `packages/host/webserver/src/injections.ts:12-29`；主题插件的用法 `packages/client/ui-theme/src/boot-theme.ts:55-64`。
- 品牌：`packages/client/ui-brand-official/README.md:32,44,65-66,89`；窗口标题 `apps/web/vite.config.ts:24`；市场目录 `https://awesome-dsh-plugin.com/index.json`（2026-12-12 取，共 8117 个插件）。
