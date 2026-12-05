package app

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	goruntime "runtime"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/wails/v2/pkg/runtime"

	"github.com/gaea/gaea/internal/ai"
	"github.com/gaea/gaea/internal/assistant"
	"github.com/gaea/gaea/internal/auth"
	"github.com/gaea/gaea/internal/channels/weixin"
	"github.com/gaea/gaea/internal/characterlib"
	"github.com/gaea/gaea/internal/chat"
	"github.com/gaea/gaea/internal/config"
	"github.com/gaea/gaea/internal/docmd"
	"github.com/gaea/gaea/internal/gaea/computer"
	gaeacfg "github.com/gaea/gaea/internal/gaea/config"
	gaeadb "github.com/gaea/gaea/internal/gaea/db"
	"github.com/gaea/gaea/internal/gaea/echartbridge"
	"github.com/gaea/gaea/internal/gaea/filewatch"
	"github.com/gaea/gaea/internal/gaea/secure"
	"github.com/gaea/gaea/internal/gaea/tasks"
	"github.com/gaea/gaea/internal/gaea/telemetry"
	"github.com/gaea/gaea/internal/gaea/tool"
	"github.com/gaea/gaea/internal/gaea/vecindex"
	"github.com/gaea/gaea/internal/gaea/vision"
	"github.com/gaea/gaea/internal/gaea/workbench"
	"github.com/gaea/gaea/internal/httpbridge"
	"github.com/gaea/gaea/internal/intent"
	"github.com/gaea/gaea/internal/modelengine"
	"github.com/gaea/gaea/internal/project"
	"github.com/gaea/gaea/internal/prompt"
	"github.com/gaea/gaea/internal/skill"
	"github.com/gaea/gaea/internal/whisper"
	whisperdb "github.com/gaea/gaea/internal/whisper/db"
	"io"
)

// core 是所有子服务共享的基础依赖（ctx/client/cfg/engineMgr 等）。
// 通过指针嵌入到 App 与各子服务，保证同一实例、方法体零改动。
type core struct {
	// 普通对话流式取消登记（P1-5 对话条：runID → cancel）。协程退出独占清表，
	// 取消只调 cancel 不删条目。归 core：chat 域生命周期与 App 装配同步。
	chatStreamMu      sync.Mutex
	chatStreamCancels map[string]context.CancelFunc

	ctx    context.Context
	cfg    *config.Config
	client *ai.Client

	// clientMu 守护 client 指针的换入换出（审计 P1 AP8-01）：Login/重建链在
	// goroutine 里整体替换 client，而 30+ 生成链在各自 goroutine 读它——裸
	// 字段读写是数据竞争（两枚 client 并存时流式回复可能用旧凭证）。生产码
	// 一律经 clientRef()/setClient()；测试构造可直接填字段（同包、无并发）。
	clientMu sync.RWMutex

	// 模型引擎管理器
	engineMgr *modelengine.Manager

	// OCR 激活引擎 + 模型（空=自动选择 Herdsman PaddleOCR/MinerU）
	activeOCREngine string
	activeOCRModel  string
	activeOCRLocal  string // docmd 本地引擎定点（active_ocr_local；空=默认链；合法值仅 uocr2）

	// 统一聊天会话存储（聊天/轻语合并：话题 + 消息）
	chatStore *chat.Store

	// 全局统一角色库（小说 × 聊天共享的角色资产）
	charLib *characterlib.Store

	// 技能加载器懒构造守卫（审计 P1 AP8-05）：绑定方法体不得裸写共享字段，
	// 懒构造一律 sync.Once（并发首调只构造一次）。
	skillLoaderOnce sync.Once

	// 技能加载器（ListSkills 绑定面 + SetPromptFS 时代归 core：写作域
	// writingState 已随小说板块退役拆除，2026-11-15）。
	skillLoader *skill.Loader

	// 共享 prompt 引擎（磁盘 prompts/ 优先 + SetPromptFS 内置兜底）。
	// 原 writingState.eng；小说板块退役后由角色库生成面消费
	//（character-generate-single 等模板），2026-11-15 起归 core。
	eng *prompt.Engine

	// 前端静态资源
	distFS fs.FS
}

// writingState 是小说写作域状态（章节/角色/大纲/世界观/分析/图谱）。
// projectState 是书架/项目管理的共享态（原 writingState 收缩：小说写作流
// 2026-11-15 随板块退役整体拆除后，pm 仅服务书架遍历、项目开关与角色库
// 「加入项目」导入链）。
type projectState struct {
	*core

	// app 反向引用：跨域调用经 App 协调。
	app *App

	mu sync.RWMutex // 保护 pm 的并发读写

	// 项目管理
	pm *project.Manager
}

// mediaState 是媒体域状态（图像生成/TTS/语音/ComfyUI 进程）。
type mediaState struct {
	*core

	// app 反向引用：跨域调用（写作/轻语）经 App 协调。
	app *App

	// TTS 语音朗读（模型中心选择）
	activeTTSEngine     string
	activeTTSModel      string
	activeTTSVoice      string
	activePersonalityID string
	voicePersonalityMu  sync.RWMutex
	chatVoiceEngine     string
	chatVoiceModel      string

	// ASR 语音识别（模型中心选择）
	activeASREngine string
	activeASRModel  string

	// ComfyUI 进程管理（comfyProcMu 保护；写侧有 UI 线程/回收 goroutine/状态轮询
	// 三路并发，v4.421 P0-2 收口，访问一律走 comfyProcRef* 方法）
	comfyProcMu   sync.Mutex
	comfyUICancel context.CancelFunc
	comfyUICmd    *exec.Cmd

	// 当前图片/视频生成任务（前端生成队列逐条提交，这里只保留取消句柄）
	imageGenMu      sync.Mutex
	imageGenCancel  context.CancelFunc
	imageGenRunning bool
	imageGenID      uint64

	// ComfyUI 任务实时状态（前端轮询 GetComfyUITaskProgress）
	comfyTaskMu      sync.RWMutex
	comfyTaskStatus  string
	comfyTaskElapsed int
	comfyTaskPercent int
	comfyTaskNode    string
}

func (a *mediaState) currentVoicePersonality() string {
	a.voicePersonalityMu.RLock()
	defer a.voicePersonalityMu.RUnlock()
	return a.activePersonalityID
}

func (a *mediaState) setVoicePersonality(personalityID string) {
	a.voicePersonalityMu.Lock()
	a.activePersonalityID = personalityID
	a.voicePersonalityMu.Unlock()
}

// whisperState 是轻语域状态（AI 人格/虚拟助手/微信通道）。
type whisperState struct {
	*core

	// app 反向引用：跨域调用（媒体）经 App 协调。
	app *App

	// 轻语模块数据根目录（SQLite 持久化）
	whisperDataRoot string

	// 长期日志（v4.163）：启动时刻（Shutdown 记运行时长）与日志文件关闭钩子
	startedAt time.Time
	logClose  func()
	// restoreSummary 记录 setupLogging 之前的数据恢复/迁移结论（该阶段日志
	// 尚未建立、GUI 不可见 stderr），日志就绪后由 Startup 回放进日志文件。
	restoreSummary string

	// 虚拟助手管理器
	assistantMgr *assistant.Manager
	// 微信通道（多实例：assistantID → Server）
	weixinServers map[string]*weixin.Server
	weixinMu      sync.Mutex

	// Voice V2 外部生成轮的后端收尾串行闸：同一 response_id 的 WebSocket
	// 重试/前端重复回执必须只落一次聊天、一次状态推进。
	voiceV2CommitMu sync.Mutex
	// V2 生成前已推进的 PreLLMTurn 台账（M5 前置，2026-11-05 单槽重构）：
	// key = itemID（协议权威关联键；旧 sidecar 无 itemID 用 "" 兼容键）。提交时
	// 消费同一快照；上游失败/生成中关闭/下一轮抢先到来时回滚，禁止幽灵回合
	// 污染人格状态。当前行为等价约束：新预推进抢先回滚全部存量（容量恒 ≤1）
	// ——M5 推测生成（同 turn 多 revision）只需放开本约束，容器与关联键已就位。
	voiceV2PrepareMu      sync.Mutex
	voiceV2PreparedLedger map[string]*voiceV2PreparedTurn

	// v4.3c：主动关心定时推送（频控 + 作息尊重 + 特殊日期，play 空间）。
	// proactiveMu 保护配置与「当天已发生日祝福」标记；频控实例各自带锁。
	proactiveMu       sync.Mutex
	proactiveCfgInit  bool
	proactiveCfg      proactivePushCfg
	proactiveStop     chan struct{}
	proactiveOnce     sync.Once
	proactiveStopOnce sync.Once
	attentionMu       sync.Mutex
	attentionManagers map[string]*whisper.AttentionManager // personalityID → 每会话独立频控
	birthdayGreetedMu sync.Mutex
	birthdayGreeted   map[string]string // personalityID → YYYY-MM-DD（当天已发生日祝福）

	// v4.4：微信「离线代办」提醒（书房触点，weixin_reminder.go）。
	remindersMu       sync.Mutex
	reminders         []wxReminder
	remindersLoaded   bool
	reminderStop      chan struct{}
	reminderOnce      sync.Once
	wxPushFunc        wxPushFn // 回推实现（nil = 默认走 weixinServers[].Push；测试注入）
	weixinTaskCfgMu   sync.Mutex
	weixinTaskCfg     weixinTaskCfg
	weixinTaskCfgInit bool
}

// officeState 是办公域状态（桌面动作执行 + 价格源定时抓取 + 文件语义索引）。
type officeState struct {
	*core

	// app 反向引用：跨域调用经 App 协调。
	app *App

	// 造价库向量索引的后台索引器：启动先对一轮，之后写入打脏标记唤醒 + 定时兜底对账。
	costIndexer       *vecindex.Indexer
	costIndexOnce     sync.Once
	costIndexStop     context.CancelFunc
	costIndexStopOnce sync.Once

	// 造价库检索时向量路最近一次的结果（按类目）：模型不可用时界面要明示（noteCostVec）。
	costVecMu   sync.Mutex
	costVecLast map[string]costVecState

	// 文件语义索引自动维护：每 10 分钟增量重建（Ensure 内容感知）。
	fileIndexStop     chan struct{}
	fileIndexOnce     sync.Once
	fileIndexStopOnce sync.Once

	// 阶段 5 T5-1：通用任务调度器（持久任务表 + 进度事件 + 取消/重试/重启续跑）。
	tasks    *tasks.Manager
	taskOnce sync.Once

	// 阶段 5 T5-2：工作区实时文件监听（fsnotify 增量索引，失败回退轮询）。
	fileWatch *filewatch.Watcher
	// 文件工作台：展开目录实时监听与分块上传（按需启动，Shutdown 收口）。
	fileTreeWatchMu  sync.Mutex
	fileTreeWatch    *workbench.DirWatch
	workspaceUploads *workbench.UploadManager
	// 回退轮询的停止钩子（2026-09-19 审计：原实现 _ = 丢弃，轮询 goroutine
	// 启动后无人能停）。
	fileWatchPollStop func()

	// 阶段 5 T5-3a：本地模型保活（keep-warm）。每 5 分钟一轮，对 catalog 中
	// Running 的 herdsman 模型发轻量探针，防止空闲卸载/降温。开关
	// keep_warm_enabled 关闭时整轮跳过；只探不启（local_concurrency=1）。
	keepWarmStop     chan struct{}
	keepWarmOnce     sync.Once
	keepWarmStopOnce sync.Once

	// keepAliveAt 各模型最近一次成功探针时间（内存态，重启即失；供诊断/展示）。
	keepAliveMu sync.RWMutex
	keepAliveAt map[string]string

	// 阶段 5 T5-3b：启动自动预载（auto_preload）。Startup 后延迟 10s，按功能
	// 绑定 gaea→office→chat 预载一个已安装且未运行的 herdsman 模型。
	preloadOnce sync.Once
}

// App Wails 应用实例 — 聚合各域子服务，方法经嵌入提升到 App 供前端绑定。
// Wails 要求绑定单对象：所有子服务方法通过 Go 嵌入自动提升，前端调用不变。
type App struct {
	*core
	*projectState
	*mediaState
	*whisperState
	*officeState
	*pantheonState

	modules *ModuleRegistry

	// 外部本地引擎进程引用——gaea 代启时登记，停止/状态走 *_proc.go。
	// 外部启动器起的实例不登记（netstat 停止）。
	strataProc    localEngineProc
	llamaProc     localEngineProc
	llamaEnsureMu sync.Mutex
	whirlProc     localEngineProc
	whirlEnsureMu sync.Mutex

	// intentClassifierFn 意图 LLM 兜底分类 seam（v4.8，测试注入点；nil=内置 LLM 分类器）。
	intentClassifierFn func(text string) *intent.Intent

	// wenxuePrivacyState 图文私密保护会话态（解锁/退避计数；零值可用，
	// 见 wenxue_privacy.go——重启回锁，内存不持久化）。
	wenxuePrivacyState wenxuePrivacyState
}

// clientRef 读当前 AI client（审计 P1 AP8-01：读侧统一走读锁快照；并发换入
// 时拿到的是完整的新或旧实例，绝不撕裂）。
func (c *core) clientRef() *ai.Client {
	c.clientMu.RLock()
	defer c.clientMu.RUnlock()
	return c.client
}

// setClient 整体换入 AI client（Login/引擎重建链唯一写入口）。
func (c *core) setClient(c2 *ai.Client) {
	c.clientMu.Lock()
	c.client = c2
	c.clientMu.Unlock()
}

// emit 统一事件发射 — 发送到 Wails 前端。定义在 core 上，
// 子服务内嵌 core 后直接可用（App 经嵌入也获得该方法）。
func (c *core) emit(eventName string, data map[string]interface{}) {
	// 本地 HTTP 桥接订阅（网页/移动端调试）：无 Wails 上下文也发布。
	httpbridge.Publish(eventName, data)
	if c.ctx == nil {
		return
	}
	// Wails runtime 要求 ctx 携带生命周期值（"events"）；非 Wails 上下文（测试等）
	// 直接调用会 log.Fatalf 退出进程，这里预检后跳过发射。
	if c.ctx.Value("events") == nil {
		return
	}
	runtime.EventsEmit(c.ctx, eventName, data)
}

// New 创建 App 实例
func New() *App {
	t0 := time.Now()
	cfg := config.Load()
	c := &core{cfg: cfg, client: ai.NewClient(cfg)}
	// 共享 prompt 引擎（角色库生成面消费；磁盘 prompts/ 优先，SetPromptFS 兜底内置）。
	c.eng = prompt.NewEngine(filepath.Join(cfg.ResourceDir, "prompts"))
	a := &App{core: c}
	// echart_render 事件桥（2026-12-03）：生产壳无 CDP 调试口，工具渲染走
	// Wails 事件 → 前端离屏渲染 → GenuiEchartRenderResult 绑定回传（echartbridge）。
	echartbridge.SetEmitter(func(job echartbridge.Job) {
		a.emit("genui:echart:render", map[string]interface{}{
			"id":         job.ID,
			"option":     job.Option,
			"width":      job.Width,
			"height":     job.Height,
			"pixelRatio": job.PixelRatio,
			"background": job.Background,
			"assetPath":  job.AssetPath,
		})
	})
	a.projectState = &projectState{core: c, app: a, mu: sync.RWMutex{}}
	a.mediaState = &mediaState{core: c, app: a}
	a.whisperState = &whisperState{
		core:            c,
		app:             a,
		whisperDataRoot: filepath.Join(config.DataRoot(), "whisper_data"),
		weixinServers:   map[string]*weixin.Server{},
	}
	a.officeState = &officeState{core: c, app: a}
	a.pantheonState = &pantheonState{app: a}
	// 冷启动基线（瘦身轨道五）：构造链耗时（config.Load 磁盘 IO + prompt 引擎加载）。
	slog.Info("app.New 完成", "cost", time.Since(t0).Round(time.Millisecond).String())
	return a
}
func (a *App) Startup(ctx context.Context) {
	a.ctx = ctx

	// 电脑操控状态条（施工单 W6）：动作工具经 NotifyStatus → core.emit
	// （Wails + httpbridge 双通道）。开关默认关=工具不注册=永不发射。
	computer.SetStatusHook(func(state, appName, window string) {
		a.emit("computer-status", computer.StatusHookPayload(state, appName, window))
	})

	// P7 本地观测最小集（codex 蒸馏 B10 折算）：[telemetry] enabled（默认
	// 关）时开启事实流，落 whisperDataRoot/telemetry 按日 ndjson、保留 14 天。
	// 关闭时 Record 单布尔短路（零成本）。
	if gcfg, err := gaeacfg.Load(); err == nil && gcfg != nil && gcfg.Telemetry.Enabled {
		telemetry.Default().Enable(filepath.Join(a.whisperDataRoot, "telemetry"))
	}

	// 冷启动基线打点（瘦身轨道五）：各阶段耗时落长期日志，真机数据随日常
	// 启动自然积累；零行为变化，仅观测。
	stageAt := time.Now()
	startupBegin := stageAt
	var stages []string
	stage := func(name string) {
		stages = append(stages, name+"="+time.Since(stageAt).Round(time.Millisecond).String())
		stageAt = time.Now()
	}

	// 图像域登记运行态武装（image_domain.go）：仅真实 App 生命周期置位，
	// 测试进程不调用 Startup，登记永不落盘。
	imageHubRuntimeArmed.Store(true)

	// CU1 ComfyUI 预热运行态武装（image_handler.go）：同款显式武装位。
	comfyWarmArmed.Store(true)

	// 卡死诊断端口（仅本机）：即使 Wails 调用队列死锁，这个独立 HTTP
	// 服务仍可访问，用于抓取 Go 协程栈定位进程级死锁。
	startDebugServer(a)

	// 统一检索核委托缝（众神殿 2026-11-05 网络搜索刀1：四入口收敛）：
	// whisper agent loop 的 web_search 工具改走办公 builtin 同一条链
	// （SSRF 防护/域名策略/引擎扇出/逐引擎诊断一处生效）；whisper 不 import
	// builtin，由 boot 注入。模型提交的结构化 query 原样透传（清洗归聊天 adapter）。
	whisper.WebSearchToolExec = func(ctx context.Context, query string) (string, error) {
		b, ok := tool.LookupBuiltin("web_search")
		if !ok || b == nil {
			return "", fmt.Errorf("web_search 工具未注册")
		}
		args, _ := json.Marshal(map[string]string{"query": query})
		return b.Execute(ctx, args)
	}

	// 数据根迁移：旧版本把 whisper_data 放在 ResourceDir（exe 相对路径），
	// 桌面副本会因找不到 prompts 而分裂数据目录。新版本统一到用户级
	// DataRoot，首次启动时把旧目录内容搬过去（目标已存在则跳过）。
	a.migrateLegacyDataRoot()

	// P4-3 数据可迁移：应用待恢复数据（恢复前先备份当前数据；必须在打开任何数据库/日志前执行）
	a.applyPendingRestore()
	stage("migrate")

	// 长期日志机制（v4.163）：按日分文件 <DataRoot>/logs/gaea-YYYYMMDD.log，
	// 启动清理过期（保留 365 天）+ 总量兜底 + 一次性迁移旧 whisper_data/gaea.log；
	// 前端诊断（GaeaLogFrontendError → slog）自动落同一文件。
	a.startedAt = time.Now()
	if closeLog, err := setupLogging(config.DataRoot(), AppVersion); err == nil {
		// 先关旧句柄再换新（2026-09-20 审计：Startup 不幂等，二次调用覆盖
		// 式赋值会让首个日志句柄永不关闭）。
		if a.logClose != nil {
			a.logClose()
		}
		a.logClose = closeLog
	} else {
		fmt.Fprintf(os.Stderr, "[gaea] 日志初始化失败: %v\n", err)
	}
	// 回放日志建立前的恢复/迁移结论（GUI 阶段 stderr 不可见——2026-09-19 审计）
	if a.restoreSummary != "" {
		slog.Warn("启动早期数据操作结论回放", "summary", a.restoreSummary)
	}
	stage("logging")
	// AI client 复用 New() 构造的实例（2026-09-20 审计：此前 Startup 整个换
	// 新——HTTP 桥接在 OnStartup 前已开始服务，窗口内请求拿到的是未挂
	// engineMgr/OnEvent 的旧实例；复用后同一实例贯穿进程生命周期，下方
	// configureClient 统一接线。Login 重建路径不变）。token 由 GetToken 懒加载。
	if a.clientRef() == nil {
		a.setClient(ai.NewClient(a.cfg))
	}

	// 密钥保护：旧版明文一次性迁移为 DPAPI 密文，再解密供内存使用
	encryptSecretIfLegacy(config.KeyDeepseekAPIKey, &a.cfg.DeepseekAPIKey)
	encryptSecretIfLegacy(config.KeyGLMAPIKey, &a.cfg.GLMAPIKey)
	encryptSecretIfLegacy(config.KeyOpencodeGoAPIKey, &a.cfg.OpenCodeGoAPIKey)
	deepseekKey, _ := secure.DecryptString(a.cfg.DeepseekAPIKey)
	glmKey, _ := secure.DecryptString(a.cfg.GLMAPIKey)
	opencodeGoKey, _ := secure.DecryptString(a.cfg.OpenCodeGoAPIKey)

	// 初始化模型引擎管理器，尝试恢复已保存的 xAI token
	a.engineMgr = modelengine.NewManager("", deepseekKey)
	a.engineMgr.UpdateGLMKey(glmKey)
	a.engineMgr.UpdateOpencodeKey(opencodeGoKey)
	// A 刀自定义引擎：custom_engine_keys 密文解密为明文后注入 Manager（Key 只存
	// 内存；引擎本体由下方 LoadState 从状态文件恢复，Key 与引擎分离存储）。
	a.engineMgr.SetCustomEngineKeys(decryptCustomEngineKeys(a.cfg.CustomEngineKeys))
	if err := a.engineMgr.LoadState(filepath.Join(a.whisperDataRoot, "engines.json")); err != nil {
		slog.Warn("加载引擎状态失败（回退预置默认）", "error", err)
	}
	// 办公识图功能绑定（模型中心「识图」卡）：挂动态解析钩子——绑定生效时
	// 识图改走绑定引擎端点（改绑即生效），未绑定回落 gaea.toml [vision] 静态
	// 注入（boot 装配，默认本机 herdsman 视觉模型）。
	vision.SetVisionRuntimeResolver(a.visionBoundRuntime)
	// OCR 专属大卡（2026-11-18）：docmd OCR 进度钩子 → gaea-event，转录流
	// OCRCard 大卡消费（引擎拉起/页进度/缓存命中/终态）。包级单点注册；
	// 文件预览面板的 preview_progress 专用通道不受影响（双通道并存）。
	docmd.SetOCRProgressHook(a.emitOCRProgress)
	a.engineMgr.SetStatsPath(modelengine.StatsPathFor(filepath.Join(a.whisperDataRoot, "engines.json")))
	// T6-6.2 汇率配置：把 ~/.gaea_config.json 的 usd_cny_rate 注入统计折算
	// （config.Load 含磁盘 IO，只在启动/用户修改时注入一次，避免逐调用读取）。
	a.engineMgr.SetUsdCnyRate(a.cfg.UsdCnyRate)
	// GLM 目录覆盖文件（模型中心成本层）：启动注入一次，照 SetUsdCnyRate
	// 先例（非绑定方法）；空=只用内嵌目录。
	a.engineMgr.SetGLMCatalogPath(a.cfg.GLMCatalogPath)
	// B 刀 GLM 目录远程热更新：缓存文件 glm_catalog_remote.json 与 engines.json
	// 同目录（加载器按 mtime 感知，生效优先级 覆盖文件 > 远程缓存 > 内嵌）；
	// glm_catalog_url 非空时再启动异步拉取循环（10s 超时 / 24h 周期，ctx 随
	// app 生命周期）。远程目录仅影响展示与费用估算，不影响请求路由/alias/鉴权。
	a.engineMgr.StartGLMCatalogRemote(a.ctx, a.cfg.GLMCatalogURL,
		filepath.Join(a.whisperDataRoot, "glm_catalog_remote.json"))
	// C 刀：引擎健康巡检（首轮延迟 1 分钟 / 周期 10 分钟，只探 enabled 非本地
	// 引擎；ctx 随 app 生命周期，Shutdown 经 StopHealthProbe 停止）。状态相对
	// 上次变化时经回调 emit engine-health-changed（Manager 不直接 emit）。
	a.engineMgr.SetHealthNotifyFunc(func(id string, connected bool) {
		a.emit("engine-health-changed", map[string]interface{}{"id": id, "connected": connected})
	})
	a.engineMgr.StartHealthProbe(a.ctx)
	// 外部引擎空闲自动退出巡检（llama/Strata/ComfyUI；model_idle_exit_minutes，默认 5
	// 分钟无真实使用即停——不占机器；gaea 退出另有 Job Object 兜底杀整树）。
	a.startManagedEngineIdleReaper(a.ctx)
	// 确保 xAI 引擎始终提供内置语音模型 grok-tts（TTS API 不返回在 /v1/models 列表）
	a.engineMgr.EnsureModel("xai", "grok-tts")
	// Breeze-TTS-2（breeze-server 托管）：单模型目录种子（服务端忽略模型名，
	// 恒发 breeze-tts-2）。不加开机自启——884cdd10 口径：合成前按需拉起。
	a.engineMgr.EnsureModel("breeze", "breeze-tts-2")
	// 外部单模型引擎的完整档位目录（Herdsman 式模型目录）：启动时就写入
	// 引擎模型列表，语言模型页与功能绑定不必等进程起来才看到候选。
	_ = a.StrataEngineStatus()
	if tok, err := auth.NewTokenStore(a.cfg.TokenStorePath).Load(); err == nil && tok != nil && !tok.IsExpired() {
		a.engineMgr.UpdateXAIKey(tok.AccessToken)
	}
	a.configureClient()
	a.initImageBackend()
	stage("engine")

	// 恢复模型中心语音模型选择（持久化自 ~/.gaea_config.json）
	a.activeASREngine = a.cfg.ActiveASREngine
	a.activeASRModel = a.cfg.ActiveASRModel
	a.activeTTSEngine = a.cfg.ActiveTTSEngine
	a.activeTTSModel = a.cfg.ActiveTTSModel
	a.activeTTSVoice = a.cfg.TTSVoice
	a.activeOCREngine = a.cfg.ActiveOCREngine
	a.activeOCRModel = a.cfg.ActiveOCRModel
	a.activeOCRLocal = normalizeLocalOCRKind(a.cfg.ActiveOCRLocal) // 残留的已退役引擎值在此清掉
	a.setVoicePersonality(a.cfg.VoicePersonality)
	a.chatVoiceEngine = a.cfg.FuncChatVoiceEngine
	a.chatVoiceModel = a.cfg.FuncChatVoiceModel

	a.initWeixin()
	stage("voice+weixin") // 语音管理器（V1）已退役——voice 域只剩 V2 realtime/朗读 TTS/轻语域

	// 全局角色库：内置人格 + 助手全部种子化为统一角色
	a.charLib = characterlib.NewStore(filepath.Join(a.whisperDataRoot, "characterlib"))
	if n := a.charLib.MigratePortraitsToFiles(); n > 0 {
		slog.Info("角色库剧照已迁移为文件", "count", n)
	}
	// 远程剧照（xAI 临时图等会过期）本地化，避免角色卡裂图。
	// 刀H v4.252（普查二遍#3）：改前同步串行下载（每张 30s 超时，N×30s
	// 全算进冷启动）。异步化安全前提：下载期间不占库连接（先收集 todo 再
	// 逐条下载+短 Exec），与启动期其他角色库操作在单连接池上安全交错；
	// 迁移完成前角色卡显示远程 URL——与迁移前的既有状态一致，语义零变化。
	// 幂等（本版未迁移的下轮启动重试），本体已有测试覆盖。
	go func() {
		defer func() {
			if r := recover(); r != nil {
				slog.Error("角色库远程剧照后台迁移 panic", "panic", r)
			}
		}()
		if n := a.charLib.MigrateRemotePortraits(); n > 0 {
			slog.Info("角色库剧照已本地化（后台）", "count", n)
		}
	}()
	// 台词语音初始文件批量补齐（后台，幂等跳过已有键）：保证全量角色开箱即有
	// 语音文件，试听=纯播文件。引擎不可用整批早退（只 log，不阻塞启动）。
	go func(ms *mediaState) {
		defer func() {
			if r := recover(); r != nil {
				slog.Error("台词语音批量生成外层 panic", "panic", r)
			}
		}()
		ms.bootstrapVoiceLineAudio()
	}(a.mediaState)
	if a.charLib != nil {
		if err := a.charLib.EnsureBuiltins(whisper.PersonalityPresets); err != nil {
			slog.Error("角色库种子化内置角色失败", "error", err)
		}
		if err := a.charLib.EnsureAssistants(a.assistantMgr.List(), whisper.PersonalityPresets); err != nil {
			slog.Error("角色库同步助手失败", "error", err)
		}
		// 助手记录同步本地化后的剧照路径（聊天人格头像与角色库一致）
		if a.assistantMgr != nil {
			chatChars, err := a.charLib.ListChatEnabled()
			if err != nil {
				slog.Warn("角色库可聊天角色读取失败（跳过剧照同步）", "error", err)
			}
			for _, c := range chatChars {
				if c.AssistantID == "" || c.PortraitURL == "" {
					continue
				}
				if ast := a.assistantMgr.Get(c.AssistantID); ast != nil && ast.PortraitURL != c.PortraitURL {
					ast.PortraitURL = c.PortraitURL
					if err := a.assistantMgr.Update(ast.ID, *ast); err != nil {
						slog.Warn("同步助手剧照失败", "assistantID", ast.ID, "error", err)
					}
				}
			}
		}
	}

	// 统一聊天会话存储（chat.db）
	a.chatStore = chat.NewStore(filepath.Join(a.whisperDataRoot, "chat"))
	a.initModules()
	stage("charlib+stores")
	// Voice V2（刀6）：8792 记忆网关已退役——LLM 腿进程内直连聊天板块功能绑定
	// （voice_v2_go_legs.go），无独立本地服务。旧 sidecar 的 8123 直连残留由
	// VoiceV2Stop 统一收尸。
	if a.cfg != nil && a.cfg.VoiceBackend == "v2" {
		a.VoiceV2Stop()
	}

	// 本地 TTS 服务不再开机自动拉起（884cdd10 口径；2026-11-04 起 cosyvoice
	// 引擎亦已退役，breeze 为唯一按需拉起的本地 TTS）：平时不占内存；合成链路
	// （tts_handler/voice_handler）与模型中心「启动」按钮都有幂等兜底，真用语音
	// 时按需拉起。

	// 阶段 5 T5-1：通用任务调度器（文件索引/办公批处理等长任务统一异步化）。
	a.startTaskScheduler()
	// 阶段 5 T5-3a/b：本地模型调度纵深——保活（keep-warm）+ 启动自动预载。
	// 放在任务调度器之后装配（幂等；只探已 Running 模型 / 只预载一个，互不影响）。
	a.startKeepWarm()
	a.startAutoPreload()
	// v4.3c：主动关心定时推送循环（轻语会客厅，play 空间）——按配置间隔评估
	// 已就绪轻语会话，门控/频控/作息/生日四信号齐全时推前端主动消息事件。
	a.startProactiveTicker()
	// 文件语义索引自动维护：启动后立即增量重建一次，之后每 10 分钟（实时监听
	// 可用时轮询仅作兜底，见 startFileWatch）。
	a.startFileIndexCron()
	// 造价库向量索引：后台增量对账（清单 / 定额 / 工料机三类；检索走内存矩阵，不在这里建）。
	a.startCostIndexer()
	// 阶段 5 T5-2：工作区实时文件监听（fsnotify 增量索引，秒级可搜）。
	// go 化（2026-09-20 审计）：startFileWatch 内部对整树同步 WalkDir+逐目录
	// Add，大工作区拖慢 Startup 临界路径——移入 goroutine；进程退出路径
	// （Shutdown）下若 goroutine 尚未建好 watcher，随进程退出回收，无泄漏。
	go a.startFileWatch()
	stage("schedulers")

	slog.Info("startup 阶段耗时（冷启动基线，总=Synchronous Startup 链；模型刷新/预载/巡检为异步不计）",
		"total", time.Since(startupBegin).Round(time.Millisecond).String(),
		"stages", strings.Join(stages, " "))

	// 后台刷新所有引擎模型列表
	for _, eid := range []string{"xai", "herdsman", "deepseek"} {
		go func(id string) {
			defer func() {
				if r := recover(); r != nil {
					slog.Error("app: refresh models goroutine panic recovered", "engine", id, "panic", r)
				}
			}()
			eng, ok := a.engineMgr.GetEngine(id)
			if !ok || !eng.Enabled {
				return
			}
			if _, err := a.engineMgr.RefreshModels(context.Background(), id); err != nil {
				slog.Warn("刷新"+id+"模型列表失败", "error", err)
			} else {
				// 模型列表就绪后刷新（ASR 重配面随 V1 退役）
				_ = id
			}
		}(eid)
	}
}

// debugServerPort 诊断端口（仅本机回环）。
const debugServerPort = "127.0.0.1:18123"

// startDebugServer 启动独立诊断 HTTP 服务：
//
//	GET /healthz → "ok"（进程存活探针）
//	GET /stack   → 全部 goroutine 栈（死锁定位）
//
// 独立 goroutine + 独立端口，不经过 Wails IPC，卡死时仍能响应。
func startDebugServer(a *App) {
	mux := http.NewServeMux()
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("ok"))
	})
	mux.HandleFunc("/stack", func(w http.ResponseWriter, _ *http.Request) {
		buf := make([]byte, 1<<20)
		n := goruntime.Stack(buf, true)
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		_, _ = w.Write(buf[:n])
	})
	// GET /genui-echart-probe → echart_render 事件桥全链自检（2026-12-03）：
	// emit 事件 → 前端监听者离屏渲染 echarts → GenuiEchartRenderResult 回传
	// dataURL → 本 handler 校验 PNG 魔数并回 JSON。前端未就绪/桥断时返回
	// ok:false 与原因，供装机后实测「能不能工作」。
	mux.HandleFunc("/genui-echart-probe", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		out := map[string]interface{}{"ok": false}
		defer func() {
			_ = json.NewEncoder(w).Encode(out)
		}()
		option := `{"xAxis":{"type":"category","data":["甲","乙","丙"]},"yAxis":{"type":"value"},"series":[{"type":"bar","data":[3,7,4]}],"grid":{"left":40,"top":20,"right":10,"bottom":30}}`
		renderCtx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
		defer cancel()
		dataURL, err := echartbridge.Render(renderCtx, echartbridge.Job{
			Option:     option,
			Width:      480,
			Height:     320,
			PixelRatio: 2,
			Background: "#ffffff",
			AssetPath:  "/genui-assets/echarts-full.js",
		})
		if err != nil {
			out["error"] = err.Error()
			return
		}
		const prefix = "data:image/png;base64,"
		if !strings.HasPrefix(dataURL, prefix) {
			out["error"] = "回执不是 PNG dataURL"
			return
		}
		png, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(dataURL, prefix))
		if err != nil || len(png) < 8 || string(png[:4]) != "\x89PNG" {
			out["error"] = "PNG 解码/魔数校验失败"
			return
		}
		out["ok"] = true
		out["bytes"] = len(png)
	})
	// GET /genui-echart-debug → 桥可观测快照（emitter/jobs/mount ping 计数）。
	mux.HandleFunc("/genui-echart-debug", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_ = json.NewEncoder(w).Encode(echartbridge.Snapshot())
	})
	// GET /doc-chart-probe → 「图表进 docx」整链装机实测（debug_probes.go）。
	addDocChartProbes(mux)
	// GET /sidebar-host-probe → dsh-better-sidebar 宿主路由真壳自检（sidebar_probe.go）。
	addSidebarHostProbe(mux, a)
	go func() {
		defer func() {
			if r := recover(); r != nil {
				slog.Error("debug server panic recovered", "panic", r)
			}
		}()
		// v4.374（Reasonix hostguard 蒸馏）：/stack 会倾倒全部 goroutine 栈，
		// Host 白名单挡 DNS-rebinding（恶意网页把域名解析到 127.0.0.1 变同源）。
		srv := &http.Server{Addr: debugServerPort, Handler: httpbridge.HostGuard(debugServerPort, mux)}
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Warn("诊断端口启动失败（不影响主程序）", "error", err)
		}
	}()
}

// initImageBackend 根据配置初始化图片生成后端。构造统一走 resolveImageBackend
// （IN2-03 收敛）；本函数只保留启动口径的策略——glm 不可用回退 xAI（照记日志），
// 其余不可用静默跳过（恢复交由用户在设置页重选），与收敛前各分支行为一致。
func (a *App) initImageBackend() {
	r, err := resolveImageBackend(a.cfg.ImageBackend, a.cfg, a.engineMgr)
	if err != nil {
		if r.Kind == ai.ImageBackendTypeGLM {
			a.clientRef().SetImageBackend(nil, ai.ImageBackendTypeXAI)
			slog.Warn("图片后端: GLM 不可用（引擎未启用或 Key 未配置），回退 xAI")
		}
		return
	}
	a.clientRef().SetImageBackend(r.Backend, r.Kind)
	switch r.Kind {
	case ai.ImageBackendTypeComfyUI:
		slog.Info("图片后端: ComfyUI", "url", a.cfg.ComfyUIURL)
	case ai.ImageBackendTypeHerdsman:
		slog.Info("图片后端: Herdsman", "url", r.BaseURL)
	case ai.ImageBackendTypeGLM:
		slog.Info("图片后端: GLM", "url", r.BaseURL)
	default:
		slog.Info("图片后端: xAI")
	}
}

// Shutdown Wails 关闭回调
func (a *App) Shutdown(ctx context.Context) {
	slog.Info("=== gaea shutdown ===", "uptime", time.Since(a.startedAt).Round(time.Second).String())
	defer func() {
		if a.logClose != nil {
			a.logClose()
		}
		// P7：观测缓冲收尾落盘（未开启时 no-op）。
		telemetry.Default().Flush()
	}()

	// B1 优雅关闭（codex 蒸馏第四批 P1，[agent] drain_enabled 默认关=现状）：
	// 先关闸两板块控制器（在飞回合收敛/超时强退 + SessionEnd 钩子），再走
	// 其余 teardown——关闸后新消息拒收，未跑的排队消息逐条通知作废。
	// 开关读 gaea.toml（与代理/出网策略同一配置世界），读失败视为关。
	if gcfg, err := gaeacfg.Load(); err == nil && gcfg != nil && gcfg.Agent.DrainEnabled {
		a.drainControllers()
	}

	if a.pantheonState != nil {
		shutdownStep("pantheon", 5*time.Second, func() error { a.pantheonState.closePantheon(); return nil })
	}

	// 停止 GLM 目录远程拉取循环（B 刀；engineMgr 未初始化时为空操作兜底）。
	if a.engineMgr != nil {
		shutdownStep("glm-catalog", 5*time.Second, func() error { a.engineMgr.StopGLMCatalogRemote(); return nil })
		// 停止引擎健康巡检循环（C 刀 v0）。
		shutdownStep("health-probe", 5*time.Second, func() error { a.engineMgr.StopHealthProbe(); return nil })
	}
	if a.cfg != nil && a.cfg.VoiceBackend == "v2" {
		// 4B/sidecar 是 Gaea 代启进程，应用退出后已失去控制面；同步收尸，
		// 避免 3GB 级模型在后台常驻。breeze 为共享 TTS，不在本停止面。
		shutdownStep("voice-v2", 10*time.Second, func() error { a.VoiceV2Stop(); return nil })
	}
	if a.weixinServers != nil {
		shutdownStep("weixin", 5*time.Second, func() error {
			a.weixinMu.Lock()
			for id, srv := range a.weixinServers {
				srv.Stop()
				delete(a.weixinServers, id)
			}
			a.weixinMu.Unlock()
			return nil
		})
	}
	// T7-1.1 ③：末轮落库——先 drain 异步记忆写入队列再持久化所有轻语会话，
	// 避免进程退出时末轮 LLM 抽取的记忆/状态丢失（H4）。须在关闭 DB 前执行。
	if a.whisperState != nil {
		a.whisperState.drainAndPersistAll()
		// v4.3c：停止主动关心定时推送循环。
		a.whisperState.proactiveStopOnce.Do(func() {
			if a.whisperState.proactiveStop != nil {
				close(a.whisperState.proactiveStop)
			}
		})
		// v4.4：停止微信提醒到点回推循环（reminderStop 由 Startup 同步创建）。
		// Once 闸（2026-09-19 审计：Shutdown 二次调用 close of closed panic，
		// 与 proactiveStopOnce 防护对称）。
		a.whisperState.reminderOnce.Do(func() {
			if a.whisperState.reminderStop != nil {
				close(a.whisperState.reminderStop)
			}
		})
	}
	if err := a.closePM(); err != nil {
		slog.Error("关闭项目失败", "error", err)
	}
	if err := chat.CloseDatabase(filepath.Join(a.whisperDataRoot, "chat")); err != nil {
		slog.Error("关闭 chat.db 失败", "error", err)
	}
	if err := characterlib.CloseDatabase(filepath.Join(a.whisperDataRoot, "characterlib")); err != nil {
		slog.Error("关闭 characterlib.db 失败", "error", err)
	}
	// 停止造价库向量索引的后台索引器。
	a.officeState.costIndexStopOnce.Do(func() {
		if a.officeState.costIndexStop != nil {
			a.officeState.costIndexStop()
		}
	})
	a.officeState.fileIndexStopOnce.Do(func() {
		if a.officeState.fileIndexStop != nil {
			close(a.officeState.fileIndexStop)
		}
	})
	// 停止本地模型保活轮询（T5-3a）。
	a.officeState.keepWarmStopOnce.Do(func() {
		if a.officeState.keepWarmStop != nil {
			close(a.officeState.keepWarmStop)
		}
	})
	a.closeWorkspaceWorkbench()
	// 停止任务调度器（running 任务留待下次启动续跑）与文件监听。
	if a.officeState.tasks != nil {
		a.officeState.tasks.Close()
	}
	if w := a.officeState.fileWatch; w != nil {
		_ = w.Close()
		a.officeState.fileWatch = nil
	}
	if stop := a.officeState.fileWatchPollStop; stop != nil {
		stop()
		a.officeState.fileWatchPollStop = nil
	}
	// 关闭启动时打开的其余数据库（2026-09-19 审计对称性：chat/characterlib
	// 已关，Hephaestus.db 与 whisper.db 漏关——退出时无 WAL checkpoint）。
	if err := gaeadb.CloseDatabase(gaeacfg.MemoryUserDir()); err != nil {
		slog.Error("关闭 Hephaestus.db 失败", "error", err)
	}
	if err := whisperdb.CloseDatabase(a.whisperDataRoot); err != nil {
		slog.Error("关闭 whisper.db 失败", "error", err)
	}
}

// getPM/setPM/closePM 已迁移到 project_state.go（projectState 域，原
// writingState 收缩）。App 经嵌入提升，调用方不变。
// initWeixin/startAssistantWx/stopAssistantWx 已迁移到 whisper_state.go。

// SetDistFS 设置前端静态资源 embed.FS（由 main.go 在启动前调用）
func (a *App) SetDistFS(fsys fs.FS) {
	a.distFS = fsys
}

// SetPromptFS 注入内置 prompt 模板（由 main.go 的 go:embed 在启动前调用）。
// 磁盘 prompts/ 仍优先（开发期可直接改模板生效），exe 单独分发（旁边没有
// prompts/ 目录，如桌面快捷副本）时由内置模板兜底，避免“缺少 xxx 模板文件”。
func (a *App) SetPromptFS(fsys fs.FS) {
	if a.core == nil || a.cfg == nil {
		return
	}
	a.eng = prompt.NewEngineWithEmbedded(
		filepath.Join(a.cfg.ResourceDir, "prompts"), fsys)
}

func CLILogin() {
	cfg := config.Load()
	fmt.Println("🚀 gaea — 多功能 AI 助手")
	fmt.Println("============================")

	store := auth.NewTokenStore(cfg.TokenStorePath)
	tok, err := store.Load()
	if err != nil {
		fmt.Printf("⚠️ 读取登录状态失败（将重新登录）: %v\n", err)
		tok = nil
	}
	if tok != nil && !tok.IsExpired() {
		fmt.Println("✅ 已登录，无需重复操作")
		return
	}

	result, err := auth.DoLogin(cfg)
	if err != nil {
		fmt.Printf("❌ 登录失败: %v\n", err)
		return
	}

	if err := store.Save(result.Token); err != nil {
		fmt.Printf("⚠️ 保存 token 失败: %v\n", err)
	}
	fmt.Println("✅ 已成功登录 xAI，可以开始写作！")
}

// encryptSecretIfLegacy 将旧版明文密钥就地加密并落盘（一次性迁移）。
// 已带 "dpapi:" 前缀（密文）或为空时跳过，避免每次启动重复写配置。
func encryptSecretIfLegacy(key string, v *string) {
	if *v == "" || strings.HasPrefix(*v, "dpapi:") {
		return
	}
	enc, err := secure.EncryptString(*v)
	if err != nil || enc == *v {
		return
	}
	if err := config.Save(key, enc); err != nil {
		slog.Warn("迁移密钥为密文失败", "key", key, "error", err)
		return
	}
	*v = enc
}

// migrateLegacyDataRoot 把旧版 ResourceDir/whisper_data 中的数据迁移到
// 用户级 DataRoot/whisper_data（仅当目标不存在或为空时执行，幂等）。
func (a *App) migrateLegacyDataRoot() {
	newRoot := a.whisperDataRoot
	if newRoot == "" {
		return
	}
	// 目标已存在且有内容：不迁移（可能是新版本已在写入，避免覆盖）。
	if entries, err := os.ReadDir(newRoot); err == nil && len(entries) > 0 {
		return
	}
	legacy := filepath.Join(a.cfg.ResourceDir, "whisper_data")
	if legacy == newRoot || legacy == "" {
		return
	}
	if _, err := os.Stat(legacy); err != nil {
		return // 旧目录不存在，无需迁移
	}
	if err := os.MkdirAll(newRoot, 0o755); err != nil {
		a.restoreSummary = fmt.Sprintf("迁移旧数据目录失败：无法创建目标 path=%s err=%v", newRoot, err)
		slog.Warn("迁移旧数据目录失败：无法创建目标", "path", newRoot, "error", err)
		return
	}
	entries, err := os.ReadDir(legacy)
	if err != nil {
		a.restoreSummary = fmt.Sprintf("迁移旧数据目录失败：无法读取旧目录 path=%s err=%v", legacy, err)
		slog.Warn("迁移旧数据目录失败：无法读取旧目录", "path", legacy, "error", err)
		return
	}
	moved := 0
	for _, e := range entries {
		src := filepath.Join(legacy, e.Name())
		dst := filepath.Join(newRoot, e.Name())
		if err := copyPath(src, dst); err != nil {
			slog.Warn("迁移旧数据失败", "src", src, "error", err)
			continue
		}
		moved++
	}
	if moved > 0 {
		a.restoreSummary = fmt.Sprintf("旧数据目录已迁移 from=%s to=%s items=%d", legacy, newRoot, moved)
		slog.Info("旧数据目录已迁移", "from", legacy, "to", newRoot, "items", moved)
	}
}

// copyPath 复制文件或整个目录（用于数据根迁移）。
func copyPath(src, dst string) error {
	info, err := os.Stat(src)
	if err != nil {
		return err
	}
	if info.IsDir() {
		if err := os.MkdirAll(dst, 0o755); err != nil {
			return err
		}
		entries, err := os.ReadDir(src)
		if err != nil {
			return err
		}
		for _, e := range entries {
			if err := copyPath(filepath.Join(src, e.Name()), filepath.Join(dst, e.Name())); err != nil {
				return err
			}
		}
		return nil
	}
	// 流式拷贝（刀G v4.251，普查二遍#10）：改前整文件读入内存再写回，
	// 迁移大文件（SQLite/日志）时启动内存峰值等于最大文件体积。
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer func() { _ = in.Close() }()
	out, err := os.OpenFile(dst, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, info.Mode().Perm())
	if err != nil {
		return err
	}
	_, err = io.Copy(out, in)
	if cerr := out.Close(); err == nil {
		err = cerr
	}
	return err
}
