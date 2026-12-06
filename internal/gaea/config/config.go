// Package config loads Tianxuan's runtime configuration from TOML. Resolution order:
// flag > project ./gaea.toml > user ~/.config/gaea/config.toml > built-in defaults.
// Secrets come from the environment via api_key_env and are never stored in
// config files.
package config

import (
	"fmt"
	"log/slog"
	"os"
	"strings"
	"time"

	"github.com/BurntSushi/toml"

	"github.com/gaea/gaea/internal/gaea/fileutil"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/spaces"
	"github.com/gaea/gaea/internal/gaea/tool"
	"github.com/gaea/gaea/internal/netclient"
)

// Config is Tianxuan's runtime configuration.
type Config struct {
	DefaultModel string        `toml:"default_model"`
	Language     string        `toml:"language"`  // ui/model language tag (e.g. "zh"); empty = auto-detect from $LANG / $TIANXUAN_LANG
	Workspace    string        `toml:"workspace"` // 办公工作空间目录（空 = 进程启动目录）
	Agent        AgentConfig   `toml:"agent"`
	Session      SessionConfig `toml:"session"` // 3.0 Step 1: 会话持久化格式（事件日志回退开关）
	// Space 是双空间分区开关（S2）：[space] mode = "on"|"off"，默认 on。
	Space SpaceConfig `toml:"space"`
	// SpaceProfiles 是按空间装配 profile（S1.3-A/S1.5-A）：[space_profiles.<space>]。
	// 缺省（段缺失/空 map）= 零值 = 现状逐字节回退；space.mode=off 时整体不读。
	SpaceProfiles map[string]SpaceProfile `toml:"space_profiles"`
	Providers     []ProviderEntry         `toml:"providers"`
	Tools         ToolsConfig             `toml:"tools"`
	// ComputerUse 是电脑操控配置（施工单 W3，2026-11-20）：[computer_use] 段。
	// 默认关——Enabled=false 时 computer_windows/state/launch 三件不注册，
	// Registry.Schemas() 与现状逐字节一致；关闭即回现状。
	ComputerUse ComputerUseConfig `toml:"computer_use"`
	Permissions PermissionsConfig `toml:"permissions"`
	// Guardian 是动作级自动评审配置（codex 蒸馏 T11）：[guardian] 段。默认
	// 关——关时审批仍是纯人工（现状逐字节）。
	Guardian GuardianConfig `toml:"guardian"`
	Sandbox  SandboxConfig  `toml:"sandbox"`
	Plugins  []PluginEntry  `toml:"plugins"`
	Skills   SkillsConfig   `toml:"skills"`
	Search   SearchConfig   `toml:"search"`
	Network  NetworkConfig  `toml:"network"`
	Memory   MemoryConfig   `toml:"memory"`
	// Telemetry 是本地观测最小集（codex 蒸馏 B10 折算，第四批 P7）：
	// [telemetry] 段。默认关——关闭时 Record 单布尔短路（零成本）；
	// 开启后事实流落 whisperDataRoot/telemetry 按日 ndjson，保留 14 天。
	Telemetry TelemetryConfig `toml:"telemetry"`
	// Tasks 是通用任务调度器配置（S1.4 按空间分账；v4.5.1a 红线补课把内核
	// 接线进生产）：[tasks] 段。缺省（零值）= 应用层启用空间分账默认值
	// （work/play 各 1 条并发跑道 + 价格抓取优先于文件索引）。
	Tasks TasksConfig `toml:"tasks"`
	// Dag 是办公多文件流水线配置（2026-11-08 众神殿办公板块子代理裁决）：
	// [dag] 段。零值 = 波内串行缺省（冻结过渡态）+ 节点数缺省上限。
	Dag DagConfig `toml:"dag"`
	// 3.0 Step 3d Provider Seam：embed/rerank/vision/markdown_converter 后端选择。
	// 零值 = 全默认（本地 herdsman 兼容端点 + 各自默认模型），切换后端只改配置。
	Retrieval         RetrievalConfig         `toml:"retrieval"`
	Vision            VisionConfig            `toml:"vision"`
	MarkdownConverter MarkdownConverterConfig `toml:"markdown_converter"`
	// OfficeCom 是 dsh-office COM 实时协同档的体验设置（波3：把波1 硬编码在
	// office_com_tools.go 顶部的开关上收为 [office_com] 设置段）。零值/缺段 =
	// 上游 DEFAULTS 口径（见 OfficeComNormalized）。
	OfficeCom OfficeComConfig `toml:"office_com"`
	// Office 是办公板块运行模式配置（2026-11-21 众神殿 pan_1795202763988 终案）：
	// [office] run_mode = "standard"|"cost"|"proposal"。零值/缺段/非法值 =
	// standard（现状逐字节）。语义=默认档位登记：新会话（含建会话时的引擎
	// 重建）按它装配工具面/技能面/L1 模式行；当前会话不中途切换（DSH 同构）。
	Office OfficeConfig `toml:"office"`
}

// OfficeConfig 是办公板块运行模式设置段（[office]）。run_mode 三档：
//   - standard：通用办公（默认）。专用面（造价 cost_*/cost_project*/cost_audit、
//     方案 longdoc_*）装配后 Registry.Hide——schema 不可见、协议层按名可调。
//   - cost：标准全量 + 造价专用工具 + 造价技能 extras。
//   - proposal：标准全量 + 长文方案专用工具 + 方案技能 extras。
//
// 组合表在 app 层 office_runmode.go（名单随工具面演进）；boot 只收
// ToolHide/ModeLine/SkillExtras 三条通用缝，不认识档名。
type OfficeConfig struct {
	RunMode string `toml:"run_mode"` // standard | cost | proposal（空=standard）
	// ToolFace 是工具面双轴的第二轴（2026-11-21 众神殿 pan_1795224680124 终案）：
	//   lean     精简（新建会话默认）：另关 browser(12)+COM(10)+cad+schedule
	//   standard 标准（一键回退）：browser 开、产图开、COM 跟随本机；CAD/进度仍关
	// 非法值/空 = lean（用户拍板：新建会话默认精简）。
	ToolFace string `toml:"tool_face"`
	// ToolGroups 是组级覆盖（[office.tool_groups]）：group_id = true|false。
	// 键必须是 tool.ToolGroups() 在册组；未知组在归一层丢弃（fail-closed）。
	// 改动=登记默认值，新会话生效（会话创建时定面，不中途切）。
	ToolGroups map[string]bool `toml:"tool_groups"`
	// SystemPromptCost / SystemPromptProposal 是造价/方案模式的专属身份提示词
	// （2026-11-21 用户拍板「参照标准模式配专属系统提示词」，wenxue_system_prompt
	// 同构）：非空顶替内置默认作为该档 L1 基底；空=内置默认（app 层
	// officeModeSystemPrompt 解析）。standard 档不吃这两键（沿用全局
	// agent.system_prompt 现状）。
	SystemPromptCost     string `toml:"system_prompt_cost"`
	SystemPromptProposal string `toml:"system_prompt_proposal"`
}

// OfficeModeSystemPromptConfigured 返回模式专属提示词的配置值（""=未配置，
// app 层落内置默认；standard 恒 ""）。mode 须已归一（cost|proposal）。
func (c *Config) OfficeModeSystemPromptConfigured(mode string) string {
	if c == nil {
		return ""
	}
	switch mode {
	case "cost":
		return strings.TrimSpace(c.Office.SystemPromptCost)
	case "proposal":
		return strings.TrimSpace(c.Office.SystemPromptProposal)
	default:
		return ""
	}
}

// OfficeRunMode 返回运行模式生效值（nil 安全 + 非法值归一 standard，惯例同
// OfficeComNormalized 的取值点而非改写配置）。
func (c *Config) OfficeRunMode() string {
	if c == nil {
		return "standard"
	}
	switch strings.ToLower(strings.TrimSpace(c.Office.RunMode)) {
	case "cost", "proposal":
		return strings.ToLower(strings.TrimSpace(c.Office.RunMode))
	default:
		return "standard"
	}
}

// OfficeToolFace 返回工具面生效值（nil 安全 + 非法值归一 lean——用户拍板
// 新建会话默认精简）。
func (c *Config) OfficeToolFace() string {
	if c == nil {
		return "lean"
	}
	if strings.EqualFold(strings.TrimSpace(c.Office.ToolFace), "standard") {
		return "standard"
	}
	return "lean"
}

// OfficeToolGroupOverrides 返回组覆盖生效值（nil 安全 + 未知组丢弃 fail-closed
// + 布尔原样透传；false=显式关，true=显式开，缺省=组默认）。
func (c *Config) OfficeToolGroupOverrides() map[string]bool {
	out := map[string]bool{}
	if c == nil {
		return out
	}
	for g, on := range c.Office.ToolGroups {
		if tool.ValidToolGroup(tool.ToolGroupName(g)) {
			out[g] = on
		}
	}
	return out
}

// OfficeComConfig 是 COM 实时协同档的设置段（internal/app/office_com_tools.go
// 经 officeComSettings 单点消费）。字段口径对齐上游 dsh-office 设置页。
type OfficeComConfig struct {
	// Suite 选择 Office 套件："auto"（默认，装了 MS Office 用它否则 WPS）|
	// "office"（强制 Microsoft Office）| "wps"（强制 WPS）。非法值归一 auto。
	Suite string `toml:"suite"` // auto | office | wps
	// Silent 静默模式：文档后台打开、无窗口完成，回合结束由 settle 收尾
	// 自动保存关闭（office_com_settle.go）。默认 false（打开即见窗口是本档
	// 核心体验）。
	Silent bool `toml:"silent"`
	// Follow 跟随：Office 窗口滚动到 AI 正在改的位置。默认 true。
	Follow bool `toml:"follow"`
	// Typing 逐字写入（像打字）。默认 true。
	Typing bool `toml:"typing"`
	// RenderWidth 是 office_render 出图宽度像素（缺省 1100，非法值夹 [600,2000]）。
	RenderWidth int `toml:"render_width"`
}

// OfficeComNormalized 返回 COM 档体验设置的生效值（nil 安全 + 非法值归一，
// 惯例同 BashMode 的取值点而非改写配置）：
//   - suite：auto/空/缺省/非法 → "auto"，仅显式 "office"/"wps" 保留（大小写不敏感）；
//   - render_width：0/缺省 → 1100；越界夹回 [600,2000]；
//   - silent/follow/typing：布尔原样透传（Default() 已按上游口径播 true 的
//     follow/typing；零值 Config 视同用户显式关闭，不强行回填）。
func (c *Config) OfficeComNormalized() OfficeComConfig {
	const defWidth = 1100
	out := OfficeComConfig{Suite: "auto", Follow: true, Typing: true, RenderWidth: defWidth}
	if c == nil {
		return out
	}
	oc := c.OfficeCom
	switch strings.ToLower(strings.TrimSpace(oc.Suite)) {
	case "office", "wps":
		out.Suite = strings.ToLower(strings.TrimSpace(oc.Suite))
	case "auto", "":
		// auto/缺省：保持 "auto"
	}
	out.Silent = oc.Silent
	out.Follow = oc.Follow
	out.Typing = oc.Typing
	switch {
	case oc.RenderWidth == 0:
		// 缺省 1100
	case oc.RenderWidth < 600:
		out.RenderWidth = 600
	case oc.RenderWidth > 2000:
		out.RenderWidth = 2000
	default:
		out.RenderWidth = oc.RenderWidth
	}
	return out
}

// SessionConfig 是会话持久化行为配置（3.0 Step 1 回退开关）。
// 缺省 event = 追加式事件日志（<id>.gaea-log.jsonl），轨迹/上下文/Agent
// 网络看板的数据源；显式配置 log_format = "legacy" 才退回旧行为（整文件
// 重写 JSONL，事件日志不写）。
type SessionConfig struct {
	// LogFormat 选择会话持久化格式：""/缺省 = "event"（默认，事件日志）|
	// "event"（事件日志）| "legacy"（旧行为，整文件重写 JSONL）。
	LogFormat string `toml:"log_format"`
	// Space 是新建会话的空间落点（S2 双空间）："work"（默认）| "play"。
	// 仅 space.mode=on 时生效；space.mode=off 时所有读写路径回退平铺目录。
	Space string `toml:"space"`
}

// SpaceConfig 是双空间分区开关（S2 回退开关，仿 session.log_format 三件套）。
type SpaceConfig struct {
	// Mode 控制会话空间分区："on"（默认）| "off"。off 时所有会话读写路径
	// 忽略空间（新会话回平铺目录、日志不写 space 字段），行为整体回退；
	// 旧分区数据仍可读（读端按目录归属降级）。
	Mode string `toml:"mode"`
}

// TasksConfig 是通用任务调度器配置（S1.4 按空间分账）。
type TasksConfig struct {
	// MaxConcurrent 全局 worker 数（0 = 默认 1，对齐 herdsman
	// local_concurrency=1）。PerSpace 启用时 worker 数自动取
	// max(MaxConcurrent, Σ PerSpace)，保证各空间额度可真正并行。
	MaxConcurrent int `toml:"max_concurrent"`
	// PerSpace 每空间并发上限（键=space_id，值=上限）。nil/缺省 =
	// 应用层启用默认 {work=1, play=1}：空间分账（某空间额度占满不阻塞
	// 其他空间出队）；显式空表 `per_space = {}` = 关闭分账回退全局 sem
	// （旧行为）。未列入的空间不设专项额度（仅受 worker 总数兜底）。
	PerSpace map[string]int `toml:"per_space"`
	// Priority 按 kind 的出队优先级（值越大越先出队，缺省 0 = FIFO）。
	// nil/缺省 = 应用层启用默认 {office_batch=15, file_index=10}：用户显式提交的
	// 办公批处理优先于后台文件索引维护。
	Priority map[string]int `toml:"priority"`
}

// DagConfig 是办公多文件流水线配置（2026-11-08 众神殿办公板块子代理裁决
// pan_1794121254456 冻结刀）：[dag] 段。裁决条件逐字落约——0/缺失配置解释
// 为 1，显式 N 为波宽；回滚使用显式大 N，不引入 -1 哨兵。
type DagConfig struct {
	// WaveConcurrency 波内并发额度：0/缺失 = 1（波内串行，冻结过渡态——
	// 计划期同波写路径闸与逐调用路径包含校验齐备前不开放并行写）；显式
	// N = 波内 N 路并行。[tasks].max_concurrent 显式 >0 时作为合取上界
	// （两者取小，审计 P0#10 的闸口同源口径保留）。
	WaveConcurrency int `toml:"wave_concurrency"`
	// MaxNodes 单条流水线节点数上限：0/缺失 = 应用层缺省（dag.DefaultMaxNodes）；
	// 显式 N 覆盖（新建与改图同闸，超出即拒绝规划）。
	MaxNodes int `toml:"max_nodes"`
}

// SpaceModeIsOn 报告会话空间分区是否启用（缺省 on；仅显式 "off" 关闭）。
func (c *Config) SpaceModeIsOn() bool {
	return c == nil || c.Space.Mode != "off"
}

// SessionSpace 解析 session.space 配置（trim + 小写；空/非法 → work）。
func (c *Config) SessionSpace() string {
	if c == nil {
		return spaces.SpaceWork
	}
	return spaces.Normalize(strings.ToLower(strings.TrimSpace(c.Session.Space)))
}

// EffectiveSessionSpace 返回写入侧生效空间："work" | "play"；
// space.mode=off 时返回 ""（调用方据此回退平铺目录、日志不写 space 字段）。
func (c *Config) EffectiveSessionSpace() string {
	if !c.SpaceModeIsOn() {
		return ""
	}
	return c.SessionSpace()
}

// EffectiveLogFormat 返回会话持久化格式的生效值：显式 "legacy" 退回旧行为；
// 空/缺省与显式 "event" 均为事件日志（轨迹/上下文看板的数据源，产品默认）。
func (c *Config) EffectiveLogFormat() string {
	if c != nil && strings.EqualFold(strings.TrimSpace(c.Session.LogFormat), "legacy") {
		return "legacy"
	}
	return "event"
}

// LogFormatIsEvent 报告是否启用事件日志模式：缺省开启，仅显式 "legacy" 关闭
// （大小写不敏感）。
func (c *Config) LogFormatIsEvent() bool {
	return c.EffectiveLogFormat() == "event"
}

// ── 按空间装配（S1.3-A 模型 profile + S1.5-A 权限策略）────────────────

// SpacePermissionsConfig 是 [space_profiles.<space>.permissions] 子段（S1.5-A）。
// 字段语义对齐顶层 [permissions]；nil 指针 = 段未配置（逐字段回退现状）。
type SpacePermissionsConfig struct {
	// Mode 是该空间的 writer 回退决策（"ask"|"allow"|"deny"；空 = 回退顶层/空间缺省）。
	Mode string `toml:"mode"`
	// HardAsk 是逐条强制审批的工具名列表（覆盖 control 包默认集）。TOML 显式
	// 空数组 = 清空（play 不弹审批卡）；未写 = 按空间缺省（play 空集 / work 默认集）。
	HardAsk []string `toml:"hard_ask"`
	// ApprovalTimeoutSecs 是审批等待超时（0 = 回退 agent.approval_timeout_secs）。
	ApprovalTimeoutSecs int      `toml:"approval_timeout_secs"`
	Allow               []string `toml:"allow"`
	Ask                 []string `toml:"ask"`
	Deny                []string `toml:"deny"`
	// DenyUnapproved 同顶层 [permissions] 同名字段（空间级显式 true 开启；
	// 不支持按空间关闭）。语义见 PermissionsConfig。
	DenyUnapproved bool `toml:"deny_unapproved"`
}

// PlayGuardrails 是 [space_profiles.<space>.guardrails] 子段（S1.5-B）：
// play 域直连生成点（轻语人格对话/章节/支线/角色卡/生图）的参数钳制配置。
// 护栏不走 permission 引擎（这些点本来没有闸），只钳参数/加安全段，不改
// 生成逻辑语义。零值字段 = 不钳制（现状逐字节）。
type PlayGuardrails struct {
	// Enabled 是护栏总开关：false（含段未配置）= 全部钳制不生效。
	Enabled bool `toml:"enabled"`
	// TemperatureMax 是生成温度上限（0 = 不钳制）：生成温度超过它时钳到它，
	// 只降不升（该点未显式传温度时不注入新参数）。
	TemperatureMax float64 `toml:"temperature_max"`
	// MaxOutputTokens 是单次生成 max_tokens 上限（0 = 不钳制）：超过它的点
	// 钳到它；对未设置 max_tokens 的直连 ChatRequest 点显式下发该上限。
	MaxOutputTokens int `toml:"max_output_tokens"`
	// ImageSafeMode 是绘梦/生图安全模式：提交前为提示词注入安全段。
	ImageSafeMode bool `toml:"image_safe_mode"`
	// PersonaLock 是轻语人格锁：人格一致性参数（dims/voiceGuide）注入时
	// 追加人格锁定段（防系统层覆盖人格）并锁温度上限（上限取
	// TemperatureMax，0 = 不设温度上限）。
	PersonaLock bool `toml:"persona_lock"`
}

// SpaceProfile 是单个空间的装配 profile。模型字段引用现有模型选择键体系
// （feature_model_handler 功能域：chat/whisper/novel/office/gaea/characterlib/
// routine），值经 ResolveModel 既有链解析为 provider entry；空 = 该域维持现状
// （零值 = 现状逐字节回退）。桌面端 play 域模型走既有 bridge_feature 功能绑定
// （零新增绑定），boot 装配层消费 gaea 键（办公 agent 功能域）。
type SpaceProfile struct {
	Chat         string `toml:"chat"`
	Whisper      string `toml:"whisper"`
	Office       string `toml:"office"`
	Gaea         string `toml:"gaea"`
	CharacterLib string `toml:"characterlib"`
	Routine      string `toml:"routine"`
	// Permissions 是该空间的权限策略段（S1.5-A）；nil = 未配置。
	Permissions *SpacePermissionsConfig `toml:"permissions"`
	// Guardrails 是该空间的内容护栏段（S1.5-B，仅 play 域生成点消费）；
	// nil = 未配置（零钳制 = 现状逐字节）。
	Guardrails *PlayGuardrails `toml:"guardrails"`
}

// SpacePermissions 是空间生效的权限装配值（S1.5-A，PermissionsForSpace 返回）。
type SpacePermissions struct {
	// Mode 是 writer 回退决策（permission.ParseDecision 解析，缺省 ask）。
	Mode string
	// Allow/Ask/Deny 是生效规则列表（顶层 + 空间段叠加，precedence 引擎天然处理）。
	Allow []string
	Ask   []string
	Deny  []string
	// HardAsk 是逐条强制审批工具集：nil = 未按空间配置（control 用包级默认集，
	// 现状）；非 nil（可为空集）= 按空间策略生效（play 产品默认 = 空集，不弹审批卡）。
	HardAsk []string
	// ApprovalTimeoutSecs 是审批等待超时（0 = 未配置，boot 回退 agent.approval_timeout_secs）。
	ApprovalTimeoutSecs int
	// DenyUnapproved 是 deny_unapproved 策略生效值（2026-11-08 众神殿结论第五
	// 步）：true 时无人值守 Ask/hard_ask 拒绝而非自治放行。空间级显式 true 可
	// 开启，不支持按空间关闭（顶层默认 false）。
	DenyUnapproved bool
	// ApprovalMode 是审批模式生效值（T4，仅顶层，不按空间覆盖）："never"=
	// Ask 硬拒；""/其他=现状。
	ApprovalMode string
}

// SpaceProfile 返回空间的装配 profile（S1.3-A）。space 为 "work"/"play"
// （大小写不敏感）；空串（space.mode=off 回退形态）或该空间未配置段 → 零值
// profile + nil error（现状回退）；其他值 → 错误。
func (c *Config) SpaceProfile(space string) (*SpaceProfile, error) {
	space = strings.ToLower(strings.TrimSpace(space))
	if space == "" {
		return &SpaceProfile{}, nil
	}
	if !spaces.Valid(space) {
		return nil, fmt.Errorf("space profile: 非法空间 %q（仅 work|play）", space)
	}
	if c == nil {
		return &SpaceProfile{}, nil
	}
	for k, p := range c.SpaceProfiles {
		if strings.ToLower(strings.TrimSpace(k)) == space {
			cp := p
			return &cp, nil
		}
	}
	return &SpaceProfile{}, nil
}

// PermissionsForSpace 返回空间生效的权限装配值（S1.5-A）。缺省 = 现状单 Policy：
//   - space 为空（space.mode=off）或非法 → 顶层 [permissions] 原样（HardAsk=nil、
//     Timeout=0，boot 据此走现状路径）；
//   - work 未配置段 → 现状；
//   - play 未配置段 → 产品默认：mode="allow" + hard_ask 空集（不弹审批卡，与
//     S1.2 play 记忆隔离配套，产品已确认）；规则列表继承顶层（deny 硬拒绝仍生效）；
//   - 配置了 [space_profiles.<space>.permissions] 段 → mode 非空覆盖（否则按
//     空间缺省）、规则列表 = 顶层 + 段叠加、hard_ask 已配置（含空数组）用段值、
//     approval_timeout_secs > 0 覆盖。
func (c *Config) PermissionsForSpace(space string) SpacePermissions {
	flat := SpacePermissions{
		Mode:           c.Permissions.Mode,
		Allow:          c.Permissions.Allow,
		Ask:            c.Permissions.Ask,
		Deny:           c.Permissions.Deny,
		DenyUnapproved: c.Permissions.DenyUnapproved,
		ApprovalMode:   c.Permissions.ApprovalMode,
	}
	space = strings.ToLower(strings.TrimSpace(space))
	if c == nil || space == "" || !spaces.Valid(space) {
		return flat // mode=off / 异常值：现状逐字节回退
	}
	prof, err := c.SpaceProfile(space)
	if err != nil {
		return flat
	}
	out := flat
	if space == spaces.SpacePlay {
		out.Mode = "allow"       // play 产品默认（显式段 mode 仍可覆盖）
		out.HardAsk = []string{} // 显式空集：其余硬确认工具在 play 不弹卡（remember 除外，
		// 见下）
		// 2026-11-29 记忆体系重建：remember 写的是跨会话生效的长期记忆，在聊天席
		// 同样要逐条确认——它列入 control 的恒确认集，不随这里的空集放行。
	}
	if perm := prof.Permissions; perm != nil {
		if perm.Mode != "" {
			out.Mode = perm.Mode
		}
		out.Allow = concatRuleLists(flat.Allow, perm.Allow)
		out.Ask = concatRuleLists(flat.Ask, perm.Ask)
		out.Deny = concatRuleLists(flat.Deny, perm.Deny)
		if perm.HardAsk != nil {
			out.HardAsk = perm.HardAsk
		}
		if perm.ApprovalTimeoutSecs > 0 {
			out.ApprovalTimeoutSecs = perm.ApprovalTimeoutSecs
		}
		if perm.DenyUnapproved {
			out.DenyUnapproved = true // 只能按空间开启，不能关闭顶层开关
		}
	}
	return out
}

// PlayGuardrails 返回空间生效的 play 内容护栏值（S1.5-B，五个 play 域直连
// 生成点共用的取值点）。零值 = 零钳制 = 现状逐字节回退：
//   - space 非 "play"（含空串 = space.mode=off 回退形态）→ 零值；
//   - space.mode=off → 零值（空间维度整体关闭，恒等现状）；
//   - guardrails 段未配置或 enabled=false → 零值（总开关关 = 全部不钳制）；
//   - 段配置且 enabled=true → 段值原样（0/""/false 字段仍不钳制）。
func (c *Config) PlayGuardrails(space string) PlayGuardrails {
	if c == nil {
		return PlayGuardrails{}
	}
	space = strings.ToLower(strings.TrimSpace(space))
	if space != spaces.SpacePlay || !c.SpaceModeIsOn() {
		return PlayGuardrails{}
	}
	prof, err := c.SpaceProfile(space)
	if err != nil || prof == nil || prof.Guardrails == nil {
		return PlayGuardrails{}
	}
	g := *prof.Guardrails
	if !g.Enabled {
		return PlayGuardrails{}
	}
	return g
}

// concatRuleLists 拼接两个规则列表（base 在前、空间段在后），base 为空时直接
// 返回空间的切片（避免为纯空间配置多复制一层）。
func concatRuleLists(base, extra []string) []string {
	if len(extra) == 0 {
		return base
	}
	if len(base) == 0 {
		return extra
	}
	out := make([]string, 0, len(base)+len(extra))
	out = append(out, base...)
	out = append(out, extra...)
	return out
}

// RetrievalConfig 配置本地检索后端（3.0 Step 3d #2/#3 Provider Seam）。
// 零值 = 全默认：kind=openai（OpenAI 兼容 /v1/embeddings、/v1/rerank），
// base_url 默认 http://localhost:8080，模型默认 bge-m3 / bge-reranker-v2-m3。
type RetrievalConfig struct {
	EmbedKind     string `toml:"embed_kind"`
	EmbedBaseURL  string `toml:"embed_base_url"`
	EmbedModel    string `toml:"embed_model"`
	RerankKind    string `toml:"rerank_kind"`
	RerankBaseURL string `toml:"rerank_base_url"`
	RerankModel   string `toml:"rerank_model"`
}

// VisionConfig 配置视觉识别后端（3.0 Step 3d #4 Provider Seam）。
// 零值 = 全默认：kind=openai，base_url 默认 http://127.0.0.1:8080/v1，
// model 默认本地 Qwen3.6 视觉模型（等价旧 GAEA_VISION_* 环境变量缺省行为）。
type VisionConfig struct {
	Kind    string `toml:"kind"`
	BaseURL string `toml:"base_url"`
	Model   string `toml:"model"`
}

// MarkdownConverterConfig 配置文档转换后端（3.0 Step 3d #7 Provider Seam）。
// kind 空 = 关闭转换（二进制文件走旧"提示安装 markitdown"错误路径）；
// kind="cli" = markitdown CLI→python -m markitdown 两级回退（默认）。
type MarkdownConverterConfig struct {
	Kind string `toml:"kind"`
}

// MemoryConfig 是办公记忆开关（记忆可控性：用户可一键关闭记忆注入）。
type MemoryConfig struct {
	// Enabled 控制自动记忆（画像/规则/事实）是否注入系统提示词与逐轮上下文。
	// 关闭后记忆不写入提示词（文档记忆文件仍保留在磁盘，重新开启即恢复）。
	Enabled bool `toml:"enabled"`
	// ArchivedRetentionDays 是归档事实的保留期（天）：归档超过该时长的事实由
	// GaeaMemoryCleanupArchived 硬删（0/缺省 = 90 天默认，钳制 [1,730]）。
	// 记忆统一层第二刀：保留期从常量改为可配置，误归档在保留期内可恢复。
	ArchivedRetentionDays int `toml:"archived_retention_days"`
}

// SearchConfig configures web search engines.

// SearchConfig configures web search engines. Resolution order: local SearXNG
// (fastest, private) → Tavily API → Brave Search API → public SearXNG instances.
// Each engine requires its own credentials; only configured engines are tried.
type SearchConfig struct {
	// LocalSearXNGURL is the base URL of a self-hosted SearXNG instance
	// (e.g. "http://localhost:8080"). Empty disables it.
	LocalSearXNGURL string `toml:"local_searxng_url"`
	// TavilyAPIKeyEnv names the environment variable holding a Tavily API key
	// (free tier: 1000 searches/month). Empty disables Tavily.
	TavilyAPIKeyEnv string `toml:"tavily_api_key_env"`
	// BraveAPIKeyEnv names the environment variable holding a Brave Search API key
	// (free tier: 2000 searches/month). Empty disables Brave.
	BraveAPIKeyEnv string `toml:"brave_api_key_env"`
	// TimeoutSeconds is the per-engine HTTP timeout in seconds (default 10).
	TimeoutSeconds int `toml:"timeout_seconds"`
	// AllowDomains restricts web_fetch to only these domains (supports *.example.com wildcards).
	// Empty means all non-blocked domains are allowed. Takes precedence after deny.
	AllowDomains []string `toml:"allow_domains"`
	// DenyDomains blocks web_fetch from accessing these domains (supports *.example.com wildcards).
	// Deny always takes precedence over allow.
	DenyDomains []string `toml:"deny_domains"`
	// EngineOrder overrides the fallback engine priority (3.0 Step 3d #1):
	// registry kinds like "local-searxng","tavily","brave","public-searxng","bing","duckduckgo-lite".
	// Empty = the built-in default order (local SearXNG → Tavily → Brave → public SearXNG → Bing → DDG).
	EngineOrder []string `toml:"engine_order"`
}

// TavilyKey resolves the Tavily API key from the configured environment variable.
func (c *SearchConfig) TavilyKey() string {
	if c.TavilyAPIKeyEnv == "" {
		return ""
	}
	return os.Getenv(c.TavilyAPIKeyEnv)
}

// BraveKey resolves the Brave Search API key.
func (c *SearchConfig) BraveKey() string {
	if c.BraveAPIKeyEnv == "" {
		return ""
	}
	return os.Getenv(c.BraveAPIKeyEnv)
}

// SearchTimeout returns the configured timeout with a safe floor of 5s.
func (c *SearchConfig) SearchTimeout() time.Duration {
	if c.TimeoutSeconds < 5 {
		return 10 * time.Second
	}
	return time.Duration(c.TimeoutSeconds) * time.Second
}

// ── Network proxy (V10.31) ──────────────────────────────────────────

// NetworkConfig controls how outgoing HTTP requests reach the internet.
// ProxyMode selects the strategy: "auto" (system proxy), "env" (HTTP_PROXY/
// HTTPS_PROXY/all_proxy env vars), "custom" (ProxyURL), or "off" (direct).
// Proxy is the structured alternative; when both ProxyURL and Proxy are set,
// Proxy takes precedence.
type NetworkConfig struct {
	ProxyMode string             `toml:"proxy_mode"` // auto | env | custom | off
	ProxyURL  string             `toml:"proxy_url"`  // http://host:port or socks5://host:port
	NoProxy   string             `toml:"no_proxy"`   // comma-separated host suffixes excluded from proxying
	Proxy     NetworkProxyConfig `toml:"proxy"`      // structured alternative to ProxyURL
	// OutboundMode/OutboundAllowedHosts 是出网许可层（codex 蒸馏 B9 刀1，
	// 第四批 P4）：restricted 时仅 https 出网且主机须在白名单（回环豁免），
	// 重定向跨源剥凭据头。默认空=unrestricted，行为与现状逐字节等价。
	OutboundMode         string   `toml:"outbound_mode"`          // unrestricted | restricted
	OutboundAllowedHosts []string `toml:"outbound_allowed_hosts"` // 精确主机或子域后缀
	// GateAmendment/GateHostAllow 是断网闸逐主机修正案（codex 蒸馏差距档案
	// 刀1，NetworkPolicyAmendment 折算）：gate_amendment=true 时，[sandbox]
	// network=false 拦截的网络工具弹卡四选（本次/本会话/永久此主机/拒绝），
	// 「永久此主机」落 gate_host_allow 台账（精确主机或子域后缀，亦可记工具
	// 名）。默认 false=拦截行为与现状逐字节等价。
	GateAmendment bool     `toml:"gate_amendment"`
	GateHostAllow []string `toml:"gate_host_allow"`
}

// NetworkProxyConfig is the structured form of proxy configuration.
type NetworkProxyConfig struct {
	Type     string `toml:"type"` // http | https | socks5 | socks5h
	Server   string `toml:"server"`
	Port     int    `toml:"port"`
	Username string `toml:"username"`
	Password string `toml:"password"`
}

// NetworkProxySpec returns a netclient.ProxySpec suitable for configuring

// NetworkProxySpec returns a netclient.ProxySpec suitable for configuring
// HTTP clients throughout gaea. An empty spec means no proxy.
func (c *Config) NetworkProxySpec() netclient.ProxySpec {
	return netclient.ProxySpec{
		Mode:     c.Network.ProxyMode,
		URL:      c.Network.ProxyURL,
		NoProxy:  c.Network.NoProxy,
		Type:     c.Network.Proxy.Type,
		Server:   c.Network.Proxy.Server,
		Port:     c.Network.Proxy.Port,
		Username: c.Network.Proxy.Username,
		Password: c.Network.Proxy.Password,
	}
}

// NetworkOutboundPolicy 折算出网许可策略；mode 为空或 unrestricted 时返回
// unrestricted 策略（关闸形态，netclient 装配侧据此跳过 guard 安装）。
func (c *Config) NetworkOutboundPolicy() netclient.OutboundPolicy {
	return netclient.OutboundPolicy{
		Mode:         c.Network.OutboundMode,
		AllowedHosts: c.Network.OutboundAllowedHosts,
	}
}

// TelemetryConfig 是本地观测最小集配置（第四批 P7）。
type TelemetryConfig struct {
	// Enabled 开关（默认 false=现状：不记录、不落盘）。
	Enabled bool `toml:"enabled"`
}

// SkillsConfig configures skill discovery. Paths adds extra "custom"-scope skill
// roots — each a directory of SKILL.md / <name>.md playbooks — scanned between
// the project roots (config.ConventionDirs under the workspace) and the global
// root. Under the home dir only the canonical .gaea is scanned, so another
// agent tool's global skill store does not leak in (see package skill). ~ and
// relative paths and ${VAR} expansion are supported.
type SkillsConfig struct {
	Paths []string `toml:"paths"`
}

// SkillCustomPaths returns the configured custom skill roots with ${VAR}
// expanded; empty entries are dropped.
func (c *Config) SkillCustomPaths() []string {
	var out []string
	for _, p := range c.Skills.Paths {
		if p = ExpandVars(p); strings.TrimSpace(p) != "" {
			out = append(out, p)
		}
	}
	return out
}

// SandboxConfig bounds the blast radius of tool calls (Phase 0: file-writer
// confinement). WorkspaceRoot is the directory the built-in file writers
// (write_file / edit_file / multi_edit) may modify; empty means the current
// working directory, so writes stay inside the project by default. AllowWrite
// lists extra directories writers may also touch (e.g. a sibling repo or a temp
// dir). Both support ${VAR} / ${VAR:-default} expansion. Reads are unrestricted;
// confining `bash` is Phase 1 (OS-level sandbox).
type SandboxConfig struct {
	WorkspaceRoot string   `toml:"workspace_root"`
	AllowWrite    []string `toml:"allow_write"`
	AllowRead     []string `toml:"allow_read"`
	// Bash is the OS-sandbox mode for the bash tool: "enforce" (default) jails
	// each command, "off" runs it unconfined. Phase 1; macOS only for now, with
	// a graceful fallback elsewhere (see internal/sandbox).
	Bash string `toml:"bash"`
	// Network allows network egress from inside the bash sandbox. Defaults true
	// so module/package downloads keep working; the boundary is then writes.
	Network bool `toml:"network"`
	// FailClosed flips the enforce-but-unavailable fallback (2026-11-08 众神殿
	// 结论第四步): without it, a platform that cannot confine (Windows without
	// WSL2/container) runs bash commands unconfined after a startup warning.
	// With it, those commands are refused instead — 执行链隔离失败必须拒绝而非
	// 裸跑. Defaults false to preserve the warned-unconfined behaviour.
	FailClosed bool `toml:"fail_closed"`
}

// WriteRoots returns the directories file-writer tools may modify: the
// workspace root (defaulting to the current working directory when unset) plus
// any AllowWrite extras, with ${VAR} expanded. The roots are returned as given
// (relative or absolute); the confiner resolves them to absolute, symlink-free
// paths. The result is always non-empty, so confinement is on by default.
func (c *Config) WriteRoots() []string {
	return c.WriteRootsAt("")
}

// WriteRootsAt is WriteRoots with an explicit workspace fallback. Desktop boot
// passes its per-session cwd so confinement never silently follows the
// process-wide working directory.
func (c *Config) WriteRootsAt(workspace string) []string {
	root := ExpandVars(c.Sandbox.WorkspaceRoot)
	if root == "" {
		root = workspace
		if root == "" {
			if wd, err := os.Getwd(); err == nil {
				root = wd
			} else {
				root = "."
			}
		}
	}
	roots := []string{root}
	for _, d := range c.Sandbox.AllowWrite {
		if d = ExpandVars(d); d != "" {
			roots = append(roots, d)
		}
	}
	return roots
}

// ReadRoots returns every directory file-reading tools may access. Writable
// roots are always readable, so allow_write never creates a write-only hole.
// AllowRead extends reads only and never appears in WriteRoots.
func (c *Config) ReadRoots() []string {
	return c.ReadRootsAt("")
}

// ReadRootsAt is ReadRoots with an explicit workspace fallback.
func (c *Config) ReadRootsAt(workspace string) []string {
	roots := c.WriteRootsAt(workspace)
	for _, d := range c.Sandbox.AllowRead {
		if d = ExpandVars(d); d != "" {
			roots = append(roots, d)
		}
	}
	return roots
}

// BashMode normalises the bash-sandbox mode: only an explicit "off" disables
// it; empty or any other value resolves to "enforce", so the sandbox is on by
// default and fails safe.
func (c *Config) BashMode() string {
	if c.Sandbox.Bash == "off" {
		return "off"
	}
	return "enforce"
}

// AgentConfig configures the harness loop. SubagentModel is the optional default
// for runAs=subagent skills; SubagentModels overrides it per skill name.
type AgentConfig struct {
	SystemPrompt     string `toml:"system_prompt"`
	SystemPromptFile string `toml:"system_prompt_file"`
	// WenxueSystemPrompt / WenxueSystemPromptFile 是图文板块身份提示词
	// （2026-11-16 图文身份分板）：图文引擎经 boot.Options.SystemPrompt 装配
	// 自己的身份，不再吃办公的 system_prompt（双键先例与办公一致——文件键
	// 优先，空 = DefaultWenxueSystemPrompt 代码默认）。
	WenxueSystemPrompt     string            `toml:"wenxue_system_prompt"`
	WenxueSystemPromptFile string            `toml:"wenxue_system_prompt_file"`
	MaxSteps               int               `toml:"max_steps"` // tool-call rounds per turn; 0 = unlimited
	Temperature            float64           `toml:"temperature"`
	SubagentModel          string            `toml:"subagent_model"`
	SubagentModels         map[string]string `toml:"subagent_models"`
	// SubagentTemperature overrides Temperature for task-tool sub-agents.
	// 0 means "use Temperature". Negative means "use Temperature".
	SubagentTemperature float64 `toml:"subagent_temperature"`
	// Effort overrides the reasoning effort for the executor.
	// "" means provider default. For DeepSeek: "high" (default) or "max".
	Effort string `toml:"effort"`
	// SubagentEffort overrides Effort for task-tool sub-agents.
	// "" means "use Effort" (or provider default). For DeepSeek: "high" or "max".
	SubagentEffort string `toml:"subagent_effort"`
	// startup (a built-in like "explanatory"/"learning"/"concise", or a custom
	// .gaea/output-styles/<name>.md). Empty = the unmodified prompt.
	OutputStyle string `toml:"output_style"`
	// DrainEnabled 开启优雅关闭（codex 蒸馏 B1，第四批 P1）：应用退出时先
	// 关闸两板块控制器——在飞回合收敛（默认 3s，超时强退）+ 排队未跑消息
	// 逐条通知作废 + SessionEnd 钩子——再走其余 teardown。默认 false=现状
	//（Shutdown 不等回合、控制器不随退出 Close）。
	DrainEnabled bool `toml:"drain_enabled"`
	// PromptPrefix/PromptSuffix 是部署级系统提示词首尾拼接（v4.542 刀14，
	// dsh-context promptPrefix/promptSuffix 蒸馏）：非空时拼接在**所有会话**
	// 系统提示词的最前/最后（含 task/run_skill 子代理——子代理 L1 从同一
	// compiler Fork 派生，一处缝合全覆盖）。走 gaeaApplyCfg 通道改值后重建
	// controller 即时生效（下游对话开始应用）。空串=不启用（默认）。
	PromptPrefix string `toml:"prompt_prefix"`
	PromptSuffix string `toml:"prompt_suffix"`
	// ApprovalTimeoutSecs 是工具审批等待超时（C4 TimedOut，蒸馏 codex
	// ReviewDecision::TimedOut）：无人值守场景下审批请求等待超过该秒数按拒绝
	// 处理并发 Notice（回合继续，不静默放行）。0 = 不超时（默认，交互等待）。
	ApprovalTimeoutSecs int `toml:"approval_timeout_secs"`
	// ToolSpill 开启泄洪（v4.379，dsh spill-policy 蒸馏）：≥24KB 的成功工具
	// 结果全文存会话泄洪库、内联文本附 locator，模型经 read_spill 分页取回，
	// 大结果不再被截断管线销毁中段。缺省开（nil = true），false 关闭=旧行为。
	ToolSpill *bool `toml:"tool_spill"`
	// DynamicTools 是 A2 动态工具目录模式（dsh-ops 蒸馏 2026-11-10）：
	//   "auto"（缺省/空）：仅当 MCP 工具 schema 超阈值（≈8K tokens）时把
	//     mcp__* 转为可发现、其余全常驻——标准会话零变化（工具面 10-15K 且
	//     前缀缓存稳定命中，激活一次=整段前缀缓存失效，默认全开可能净亏），
	//     MCP 重载面（REA 式 60K schema）才是无争议收益；
	//   "on"：激进两级（核心常驻，其余经 discover_tools 激活）——A/B 评测用；
	//   "off"：关闭。
	DynamicTools string `toml:"dynamic_tools"`
	// SubagentMaxParallel 是子代理有限并行上限（2026-10，对标 ZCode 编排的
	// max_concurrency）：同一回合 task/run_skill 前台派生共享的并发槽位数，
	// 超出的调用排队等槽（transcript 侧车标 queued，前端可见）。≤0 = 默认 3；
	// 硬帽 8（与批次并行度对齐），装配在 agent.SetSubagentMaxParallel 钳制。
	SubagentMaxParallel int `toml:"subagent_max_parallel"`
	// StreamIdleTimeoutSecs 是流式请求的空闲超时（秒）：两次收到数据之间的最长
	// 间隔，兼作响应头等待上限。0 = 内置默认（10 分钟，见 ai 包
	// defaultStreamIdleTimeout）。2026-11-25 紧急修复：原默认 60s 会把推理模型
	// 的长时间思考当成空闲切断（办公造价档尤甚）。
	StreamIdleTimeoutSecs int `toml:"stream_idle_timeout_secs"`
	// SubagentRoutes 是 task 子代理按调用的授权路由清单（2026-11，dsh
	// model-selection 蒸馏 P2：「无授权政策时显式选择只许父路由；显式未授权
	// 委派必须失败」）。形如 ["engine/model", ...]；空 = 路由关闭（task 的
	// engine/model 参数一律拒绝，子代理恒继承父路由——现状行为）。授权在
	// 配置层一次性给出：task 调用时逐字对清单核验，未授权 fail-loud 点名
	// 可用路由。窗口元数据缺省继承父（K1 溢出自学习兜真实窗口）。
	SubagentRoutes []string `toml:"subagent_routes"`
	// SubagentMaxDepth 是嵌套委派深度上限（2026-11-18，dsh 完整智能体形态：
	// 子智能体可再派孙代，dsh 本机 maxDepth=10）。口径：主会话直派=级别 1，
	// 允许派生判据=子代理自身级别 < 上限——3=主→子→孙三级；1=关闭（子代理
	// 不见 task 等协调元工具，平面工兵现行为）。0/未配置=缺省 3；>10 钳到
	// 硬帽 10（SubagentMaxDepth()）。嵌套层的容量语义=槽满快拒不排队（防
	// 「持槽等后代」全树自锁，见 agent 包 subagent_limit.go 头注）。
	SubagentMaxDepth int `toml:"subagent_max_depth"`
	// ── 压缩阈值（阶段九 9.1「双阈值可配置」）────────────────────
	// 三层水位（占 ContextWindow 比例）：Soft 预警通知 / Ratio 触发压缩 /
	// Force 强制压缩（高水位）。0 值 = 用 agent 包内置缺省（0.5/0.8/0.9，
	// Reasonix/dsh 蒸馏实证值；调研建议的 0.75/0.88 经此配置即可达成，不改
	// 内置缺省——存量实证优先）。非法值（≥1 或 Soft>Ratio>Force 关系破坏）
	// 由装配侧钳制回落缺省。
	CompactionSoftRatio  float64 `toml:"compaction_soft_ratio"`
	CompactionRatio      float64 `toml:"compaction_ratio"`
	CompactionForceRatio float64 `toml:"compaction_force_ratio"`
	// CompactionNewWindow 开启 token-budget 压缩形态（codex 蒸馏 T9）：允许
	// 「不摘要、直接换窗口」的压缩通道（含切小窗口模型时的降档预压缩）。
	// 默认 false = 只有原有摘要式压缩，行为逐字节不变。
	CompactionNewWindow bool `toml:"compaction_new_window"`
}

// ToolSpillEnabled 返回泄洪的生效开关：nil（未配置）= 默认开。
func (a AgentConfig) ToolSpillEnabled() bool {
	return a.ToolSpill == nil || *a.ToolSpill
}

// CompactionTiers 返回压缩三层水位的生效值（soft, ratio, force，占窗口比例）。
// 0 值/非法值回落内置缺省（0.5/0.8/0.9）——合法性=三者 ∈ (0,1) 且 soft < ratio
// < force（等值也拒：水位重叠会让分层语义失效），任一破坏整组回落（不做单值
// 修补——部分信任的配置比全缺省更难排查）。
func (a AgentConfig) CompactionTiers() (soft, ratio, force float64) {
	const (
		defSoft  = 0.5
		defRatio = 0.8
		defForce = 0.9
	)
	if a.CompactionSoftRatio <= 0 || a.CompactionSoftRatio >= 1 ||
		a.CompactionRatio <= 0 || a.CompactionRatio >= 1 ||
		a.CompactionForceRatio <= 0 || a.CompactionForceRatio >= 1 ||
		a.CompactionSoftRatio >= a.CompactionRatio || a.CompactionRatio >= a.CompactionForceRatio {
		return defSoft, defRatio, defForce
	}
	return a.CompactionSoftRatio, a.CompactionRatio, a.CompactionForceRatio
}

// SubagentTemp returns the effective temperature for task-tool sub-agents.
// Falls back to Temperature when SubagentTemperature is zero or negative.
func (a AgentConfig) SubagentTemp() float64 {
	if a.SubagentTemperature > 0 {
		return a.SubagentTemperature
	}
	return a.Temperature
}

// SubagentEffortVal returns the effective reasoning effort for sub-agents.
// Falls back to Effort when SubagentEffort is empty.
func (a AgentConfig) SubagentEffortVal() string {
	if a.SubagentEffort != "" {
		return a.SubagentEffort
	}
	return a.Effort
}

// SubagentMaxDepthVal returns the effective nested-delegation depth cap.
// 0/未配置 → 缺省 3（主→子→孙）；1=显式关闭；>10 钳到硬帽 10。装配在
// agent.TaskTool.SetSubagentMaxDepth 再钳一次（防御 [1,10] 边界）。
func (a AgentConfig) SubagentMaxDepthVal() int {
	const (
		defaultMaxDepth = 3
		hardCap         = 10
	)
	if a.SubagentMaxDepth <= 0 {
		return defaultMaxDepth
	}
	if a.SubagentMaxDepth > hardCap {
		return hardCap
	}
	return a.SubagentMaxDepth
}

// ProviderEntry declares a model provider instance. ContextWindow is the model's
// token budget; the harness compacts older history as a turn's prompt approaches
// it (see agent compaction). 0 disables compaction for the instance.
type ProviderEntry struct {
	Name       string   `toml:"name"`
	Kind       string   `toml:"kind"`
	BaseURL    string   `toml:"base_url"`
	Model      string   `toml:"model"`   // a single model (back-compat)
	Models     []string `toml:"models"`  // a vendor's model list (one base_url/key, many models)
	Default    string   `toml:"default"` // default model when Models is set (else Models[0])
	APIKeyEnv  string   `toml:"api_key_env"`
	BalanceURL string   `toml:"balance_url"` // optional; a provider-specific wallet-balance endpoint (DeepSeek: https://api.deepseek.com/user/balance). Empty = no balance readout.
	// BalanceKind 是余额查询后端的注册 kind（billing 包按 kind 注册形状；
	// 3.0 Step 3d #8 + Wave 4 收官：从 ProviderEntry 贯通到 controller，不再
	// 硬编码 deepseek）。空 = 历史默认 "deepseek" 形状。未知 kind fail-closed。
	BalanceKind   string            `toml:"balance_kind"`
	ContextWindow int               `toml:"context_window"`
	Price         *provider.Pricing `toml:"price"`
	// Prices holds per-model pricing when a single provider exposes multiple
	// models with different rates. The TOML key "prices" maps model names to
	// their Pricing. ModelList() includes these keys and ResolveModel picks
	// the matching Price when resolving "provider/model".
	Prices map[string]*provider.Pricing `toml:"prices"`
	// Thinking / Effort are provider-kind-specific knobs forwarded to the provider
	// via Config.Extra. The anthropic provider reads Thinking="adaptive" to enable
	// extended thinking and Effort ("low".."max") to tune depth. The
	// openai-compatible provider forwards Effort as reasoning_effort for
	// thinking-capable models (e.g. MiMo) and ignores Thinking. Empty = provider default.
	Thinking string `toml:"thinking"`
	Effort   string `toml:"effort"`
}

// ModelList returns the models this provider exposes: the explicit `models` list,
// the single `model` (back-compat), or the keys from `prices` (per-model pricing
// map). Empty if none are set.
func (e *ProviderEntry) ModelList() []string {
	if len(e.Models) > 0 {
		return e.Models
	}
	if e.Model != "" {
		return []string{e.Model}
	}
	if len(e.Prices) > 0 {
		out := make([]string, 0, len(e.Prices))
		for k := range e.Prices {
			out = append(out, k)
		}
		return out
	}
	return nil
}

// DefaultModel returns the provider's default model: the explicit `default`, else
// the first of ModelList.
func (e *ProviderEntry) DefaultModel() string {
	if e.Default != "" {
		return e.Default
	}
	if l := e.ModelList(); len(l) > 0 {
		return l[0]
	}
	return ""
}

// HasModel reports whether m is one of the provider's models.
func (e *ProviderEntry) HasModel(m string) bool {
	for _, x := range e.ModelList() {
		if x == m {
			return true
		}
	}
	return false
}

// ToolsConfig selects which built-in tools are enabled. Empty means all of them.
type ToolsConfig struct {
	Enabled []string `toml:"enabled"`
	// Compact enables V6.0 P8 reduced toolset (hides redundant tools from model view).
	// Hidden tools remain callable by name but don't appear in the schema list,
	// reducing model cognitive load from ~41 to ~25 visible tools.
	Compact bool `toml:"compact"`
	// SchemaBudget 是工具 schema 描述字节预算（codex 蒸馏 T5）：Enabled 开启后
	// 首轮 schema 的描述文本按共享预算截断（名字优先全额保留，见 tool/budget.go）。
	// Bytes <=0 时用保守默认 12KiB。默认关闭 = 下发与现状逐字节等价。
	SchemaBudget SchemaBudgetConfig `toml:"schema_budget"`
	// Deferred 是延迟工具名单（codex 蒸馏 T8）：名单内的工具隐藏出首轮 schema
	// 列表但保持可按名调用；仅当 [tools.search] enabled=true 时生效（否则工具
	// 会无声消失）。默认空 = 现状。
	Deferred []string `toml:"deferred"`
	// Search 是检索展开开关（codex 蒸馏 T8）：开启后注册 tool_search 工具，
	// 模型按查询取回延迟工具的 schema 文本。
	Search ToolsSearchConfig `toml:"search"`
}

// ToolsSearchConfig 是 [tools.search] 段。
type ToolsSearchConfig struct {
	Enabled bool `toml:"enabled"`
	// Limit 是单次检索默认返回数；<=0 用内置 8。
	Limit int `toml:"limit"`
}

// ComputerUseConfig 是 [computer_use] 段（电脑操控施工单 W3）。
type ComputerUseConfig struct {
	// Enabled 总开关：开启后注册 computer_windows / computer_state /
	// computer_launch 三件（输入注入族 W5 另行）。
	Enabled bool `toml:"enabled"`
	// Apps 是可操控 app 白名单（process:<exe 全路径>）。空=不限制（读树与
	// 启动全量可见）；非空时 computer_state 与 computer_launch 对白名单外的
	// app 拒绝（对齐 codex「未授权 app 连读树都拒」语义；computer_windows
	// 仅标题清单，保留可发现性）。
	Apps []string `toml:"apps"`
	// IdleTTLSeconds 会话空闲释放（懒回收）秒；<=0 用包默认 600。
	IdleTTLSeconds int `toml:"idle_ttl_sec"`
}

// GuardianConfig 是 [guardian] 段（codex 蒸馏 T11）。零值 = 关闭（审批纯人工）。
type GuardianConfig struct {
	Enabled bool `toml:"enabled"`
	// TimeoutMs 是单次评审超时；<=0 用 guardian 包默认 20s。超时回落用户卡。
	TimeoutMs int `toml:"timeout_ms"`
	// InputBudget 是评审输入（待评审动作 + 用户指令）的字节预算；<=0 用
	// guardian 包默认 24KiB。超限即评审失败，回落用户卡。
	InputBudget int `toml:"input_budget"`
}

// SchemaBudgetConfig 是 [tools.schema_budget] 段。
type SchemaBudgetConfig struct {
	Enabled bool `toml:"enabled"`
	// Bytes 是共享预算字节数；<=0 走 tool 包内保守默认。
	Bytes int `toml:"bytes"`
}

// PermissionsConfig declares the per-call permission policy (see
// internal/permission). Mode is the fallback decision for writer tools when no
// rule matches ("ask" | "allow" | "deny"; default "ask"); read-only tools always
// fall back to allow. Allow/Ask/Deny are rule lists of the form "ToolName" or
// "ToolName(glob)". Precedence: deny > ask > allow > fallback.
type PermissionsConfig struct {
	Mode  string   `toml:"mode"`
	Allow []string `toml:"allow"`
	Ask   []string `toml:"ask"`
	Deny  []string `toml:"deny"`
	// DenyUnapproved flips nil-Approver Ask/hard_ask from autonomous allow to
	// refuse (audited) — 无人值守的执行链不能靠「没人守门」获得写面（2026-11-08
	// 众神殿结论第五步）。Defaults false to preserve `gaea run` autonomy.
	DenyUnapproved bool `toml:"deny_unapproved"`
	// ApprovalMode 是审批模式归一（codex 蒸馏 T4）："never"=绝不弹窗——策略
	// 命中「需批准」时硬拒绝并给理由（模型可换法子）；""/其他=现状。无人值守
	// 会话的部署档用。仅顶层生效（不按空间覆盖）。
	ApprovalMode string `toml:"approval_mode"`
}

// PluginEntry declares an external MCP server. Type selects the transport:
// "stdio" (default) launches Command/Args/Env as a subprocess; "http"
// (a.k.a. streamable-http) and "sse" connect to a remote URL with optional
// static Headers. String fields support ${VAR} / ${VAR:-default} expansion so
// secrets (bearer tokens, keys) come from the environment, not the file. The
// fields mirror Claude Code's mcpServers spec, so entries can come from either
// gaea.toml's [[plugins]] or a project-root .mcp.json (see loadMCPJSON).
type PluginEntry struct {
	Name    string            `toml:"name"`
	Type    string            `toml:"type"` // "stdio" (default) | "http" | "sse"
	Command string            `toml:"command"`
	Args    []string          `toml:"args"`
	Env     map[string]string `toml:"env"`
	URL     string            `toml:"url"`
	Headers map[string]string `toml:"headers"`
	// AutoStart controls whether the server connects during session startup.
	// Nil preserves historical behavior: configured servers start automatically.
	AutoStart *bool `toml:"auto_start"`
	// Per-server timeouts (codex 蒸馏差距档案刀2, names mirror codex
	// mcp_types.rs). Nil = 包默认：启动用 15s 全局值；工具调用不设超时
	// （沿用上层回合 ctx，历史行为逐字节等价）。
	StartupTimeoutSec *float64 `toml:"startup_timeout_sec,omitempty"`
	ToolTimeoutSec    *float64 `toml:"tool_timeout_sec,omitempty"`
}

// StartupTimeout 返回 per-server 启动预算秒数；nil/<=0 返回 0（调用方落包默认）。
func (e PluginEntry) StartupTimeout() float64 {
	if e.StartupTimeoutSec == nil || *e.StartupTimeoutSec <= 0 {
		return 0
	}
	return *e.StartupTimeoutSec
}

// ToolTimeout 返回 per-server 工具调用预算秒数；nil/<=0 返回 0（不设超时）。
func (e PluginEntry) ToolTimeout() float64 {
	if e.ToolTimeoutSec == nil || *e.ToolTimeoutSec <= 0 {
		return 0
	}
	return *e.ToolTimeoutSec
}

func (e PluginEntry) ShouldAutoStart() bool {
	return e.AutoStart == nil || *e.AutoStart
}

func (c *Config) AutoStartPlugins() []PluginEntry {
	out := make([]PluginEntry, 0, len(c.Plugins))
	for _, p := range c.Plugins {
		if p.ShouldAutoStart() {
			out = append(out, p)
		}
	}
	return out
}

// DefaultSystemPrompt is used when config provides none.
var loaderOverride func() (*Config, error)

// SetLoader 注入配置加载器。传入 nil 恢复默认文件加载。
func SetLoader(f func() (*Config, error)) { loaderOverride = f }

func Default() *Config {
	return &Config{
		DefaultModel: "deepseek-flash",
		Agent: AgentConfig{
			SystemPrompt: DefaultSystemPrompt,
			// 0 = no step cap: the agent loops until the model gives a final answer,
			// the user cancels, or the provider errors. Context stays bounded by
			// compaction, not by a round count. Set a positive agent.max_steps only
			// if you want a hard guard against runaway.
			MaxSteps: 0,
		},
		// Mode "ask" with no rules keeps `gaea run` autonomous (no TTY → ask
		// resolves to allow) while `gaea chat` prompts before writers. Users add
		// deny/allow rules to harden or quiet specific tools.
		Permissions: PermissionsConfig{Mode: "ask", Allow: []string{"run_skill"}},
		// 办公记忆默认开启；用户在记忆面板可一键关闭（记忆可控性）。
		// 归档保留期默认 90 天（0 = 走默认值，见 memoryRetentionDays）。
		Memory: MemoryConfig{Enabled: true, ArchivedRetentionDays: 90},
		// COM 实时协同档（波3）：上游 DEFAULTS 口径——suite=auto、follow=true、
		// typing=true、render_width=1100；silent 默认关（打开即见窗口是核心体验）。
		OfficeCom: OfficeComConfig{Suite: "auto", Follow: true, Typing: true, RenderWidth: 1100},
		// Sandbox on by default: bash is jailed (macOS), network allowed so
		// builds/downloads work. Set bash = "off" to disable. Network=true here
		// so an absent [sandbox] in a user's file keeps egress (zero value would
		// wrongly deny it).
		Sandbox: SandboxConfig{Bash: "enforce", Network: true},
		// CodeGraph code-intelligence on by default: when it resolves it is injected
		// as a built-in MCP server, and AutoInstall fetches it into the cache on
		// first use. Set enabled = false to opt out, or auto_install = false to
		// require an explicit `gaea codegraph install`.
		Tools: ToolsConfig{Enabled: []string{
			"read_file", "write_file", "edit_file", "move_file",
			"ls", "grep", "bash",
			"web_fetch", "web_search",
			"todo_write", "complete_step",
			"memory_search",
		}},
		Providers: []ProviderEntry{
			{Name: "deepseek-flash", Kind: "openai", BaseURL: "https://api.deepseek.com", Model: "deepseek-v4-flash", APIKeyEnv: "DEEPSEEK_API_KEY", BalanceURL: "https://api.deepseek.com/user/balance", ContextWindow: 1_000_000, Price: &provider.Pricing{CacheHit: 0.02, Input: 1, Output: 2, Currency: "¥"}},
			{Name: "deepseek-pro", Kind: "openai", BaseURL: "https://api.deepseek.com", Model: "deepseek-v4-pro", APIKeyEnv: "DEEPSEEK_API_KEY", BalanceURL: "https://api.deepseek.com/user/balance", ContextWindow: 1_000_000, Price: &provider.Pricing{CacheHit: 0.025, Input: 3, Output: 6, Currency: "¥"}},
			{Name: "mimo-pro", Kind: "openai", BaseURL: "https://token-plan-cn.xiaomimimo.com/v1", Model: "mimo-v2.5-pro", APIKeyEnv: "MIMO_API_KEY", ContextWindow: 1_000_000, Price: &provider.Pricing{CacheHit: 0.025, Input: 3, Output: 6, Currency: "¥"}},
			{Name: "mimo-flash", Kind: "openai", BaseURL: "https://token-plan-cn.xiaomimimo.com/v1", Model: "mimo-v2.5", APIKeyEnv: "MIMO_API_KEY", ContextWindow: 1_000_000, Price: &provider.Pricing{CacheHit: 0.02, Input: 1, Output: 2, Currency: "¥"}},
			{Name: "xai-oauth", Kind: "xai", BaseURL: "https://api.x.ai/v1", Model: "grok-4.3", APIKeyEnv: "", ContextWindow: 1_000_000},
		},
	}
}

// Load builds the configuration: defaults, then user config, then project
// config, then any MCP servers from Claude Code's .mcp.json. A .env in the
// working directory is loaded first so api_key_env can resolve.
func Load() (*Config, error) {
	if loaderOverride != nil {
		return loaderOverride()
	}
	loadDotEnv()
	cfg := Default()

	if uc := userConfigPath(); uc != "" {
		if err := mergeUserFile(cfg, uc); err != nil {
			return nil, err
		}
	}
	if err := mergeFile(cfg, "gaea.toml"); err != nil {
		return nil, err
	}
	// GAEA_WALKTHROUGH=1 走查沙箱（真机走查防复发刀，壳侧 gaeaLoadConfig 同款）
	ApplyWalkthroughOverride(cfg)
	// Claude Code's .mcp.json (project root) is read last and merged into
	// [[plugins]], so a server configured for Claude works here unchanged.
	// gaea.toml wins on a name collision (see mergeMCPJSON).
	entries, err := loadMCPJSON(mcpJSONFile)
	if err != nil {
		return nil, err
	}
	cfg.mergeMCPJSON(entries)
	return cfg, nil
}

// LoadForEdit returns a config to seed the `gaea setup` wizard when reconfiguring:
// the built-in defaults with the file at path (if present) decoded on top, so a
// reconfigure preserves the user's existing providers and agent settings instead
// of resetting to defaults. .env is loaded so api_key_env resolution works while
// the wizard decides which keys are still missing.
func LoadForEdit(path string) *Config {
	loadDotEnv()
	cfg := Default()
	if err := mergeFile(cfg, path); err != nil {
		slog.Warn("config: load for edit failed, using defaults", "path", path, "err", err)
	}
	return cfg
}

// mergeFile decodes a TOML file onto cfg if it exists. An absent file is not an error.
func mergeFile(cfg *Config, path string) error {
	if _, err := os.Stat(path); err != nil {
		return nil
	}
	if _, err := toml.DecodeFile(path, cfg); err != nil {
		return fmt.Errorf("config %s: %w", path, err)
	}
	return nil
}

// mergeUserFile merges the user-level config onto cfg, with corrupt-file
// self-healing: a file that fails TOML parsing is quarantined to a
// <path>.corrupt-<ts> sibling copy and skipped, so boot continues on
// defaults instead of failing hard. This mirrors the shell config's
// corrupt-file recovery (T6-9.4) and closes the 2026-10-06 power-loss
// follow-up: a zeroed config.toml must never wedge Load() (headless agent
// or desktop engine) out of startup. A missing file is not an error; an
// I/O read error still is (that's an environment problem, not corruption).
func mergeUserFile(cfg *Config, path string) error {
	if _, err := os.Stat(path); err != nil {
		return nil
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return fmt.Errorf("config %s: %w", path, err)
	}
	if _, err := toml.Decode(string(data), cfg); err != nil {
		if backup, berr := fileutil.BackupCorrupt(path, data); berr != nil {
			slog.Error("config: 用户配置损坏且备份失败，跳过该层按默认继续", "path", path, "err", err, "backup_error", berr)
		} else {
			slog.Warn("config: 用户配置解析失败，已备份损坏件并按默认继续", "path", path, "backup", backup, "err", err)
		}
	}
	return nil
}

// WriteFile writes the configuration to path as annotated TOML.
//
// P0-1 刀：与 SaveTo 同口径——走 RenderTOMLPreserving 保留渲染器不负责的顶层内容，
// 避免整文件重写把未建模的段（[memory]/[network]/…）从磁盘上删掉。
func (c *Config) WriteFile(path string) error {
	return os.WriteFile(path, []byte(RenderTOMLPreserving(c, readFileOrEmpty(path))), 0o644)
}

// Provider returns the named provider entry.
func (c *Config) Provider(name string) (*ProviderEntry, bool) {
	for i := range c.Providers {
		if c.Providers[i].Name == name {
			return &c.Providers[i], true
		}
	}
	return nil, false
}

// ResolveModel resolves a model reference to a provider entry whose Model is the
// selected model string (a copy, so the config's lists stay intact). It accepts:
//   - "provider/model" — that exact model under that provider;
//   - a provider name   — the provider's default model;
//   - a bare model name — the (first) provider that lists it.
//
// The returned entry is ready to build a provider from (NewProvider reads .Model),
// so a single "vendor with many models" entry yields one instance per model
// without duplicating base_url/api_key_env. Single-`model` entries still resolve
// by provider name, keeping older configs working unchanged.
func (c *Config) ResolveModel(ref string) (*ProviderEntry, bool) {
	if ref == "" {
		return nil, false
	}
	// "provider/model"
	if prov, model, ok := strings.Cut(ref, "/"); ok {
		if e, found := c.Provider(prov); found && e.HasModel(model) {
			cp := *e
			cp.Model = model
			// If the provider uses per-model pricing (prices map), pick the
			// matching entry. Falls back to cp.Price when no entry or nil.
			if cp.Prices != nil {
				if p, ok := cp.Prices[model]; ok {
					cp.Price = p
				}
			}
			return &cp, true
		}
	}
	// a provider name → its default model
	if e, found := c.Provider(ref); found {
		cp := *e
		cp.Model = e.DefaultModel()
		return &cp, true
	}
	// a bare model name → the provider that lists it
	for i := range c.Providers {
		if c.Providers[i].HasModel(ref) {
			cp := c.Providers[i]
			cp.Model = ref
			return &cp, true
		}
	}
	return nil, false
}

// APIKey resolves the entry's API key from its api_key_env.
func (e *ProviderEntry) APIKey() string {
	if e.APIKeyEnv == "" {
		return ""
	}
	return os.Getenv(e.APIKeyEnv)
}

// Configured reports whether the provider's api_key_env is set — the same check
// Validate enforces, so pickers can filter on it.
func (e *ProviderEntry) Configured() bool {
	return e.APIKey() != ""
}

// ResolveSystemPrompt returns the system prompt, reading system_prompt_file if set.
func (c *Config) ResolveSystemPrompt() (string, error) {
	if c.Agent.SystemPromptFile != "" {
		b, err := os.ReadFile(c.Agent.SystemPromptFile)
		if err != nil {
			return "", fmt.Errorf("system_prompt_file: %w", err)
		}
		return strings.TrimSpace(string(b)), nil
	}
	if strings.TrimSpace(c.Agent.SystemPrompt) == "" {
		return DefaultSystemPrompt, nil
	}
	return c.Agent.SystemPrompt, nil
}

// ResolveWenxueSystemPrompt returns the wenxue board identity prompt, reading
// wenxue_system_prompt_file if set. Empty keys fall back to the board default
// (DefaultWenxueSystemPrompt) — the wenxue engine must never inherit the office
// persona through the shared config (2026-11-16 图文身份分板).
func (c *Config) ResolveWenxueSystemPrompt() (string, error) {
	if c.Agent.WenxueSystemPromptFile != "" {
		b, err := os.ReadFile(c.Agent.WenxueSystemPromptFile)
		if err != nil {
			return "", fmt.Errorf("wenxue_system_prompt_file: %w", err)
		}
		return strings.TrimSpace(string(b)), nil
	}
	if strings.TrimSpace(c.Agent.WenxueSystemPrompt) == "" {
		return DefaultWenxueSystemPrompt, nil
	}
	return c.Agent.WenxueSystemPrompt, nil
}

// Validate checks that the selected model's provider is usable.
func (c *Config) Validate(model string) error {
	e, ok := c.ResolveModel(model)
	if !ok {
		return fmt.Errorf("unknown model %q (configured: %s)", model, c.providerNames())
	}
	if e.Kind == "" {
		return fmt.Errorf("provider %q: kind is required", model)
	}
	if e.BaseURL == "" {
		return fmt.Errorf("provider %q: base_url is required", model)
	}
	// OAuth providers (kind=xai) manage their own credentials — no api_key_env needed.
	if e.Kind == "xai" {
		return nil
	}
	if e.APIKey() == "" {
		return fmt.Errorf("provider %q: missing env %s", model, e.APIKeyEnv)
	}
	return nil
}

func (c *Config) providerNames() string {
	names := make([]string, len(c.Providers))
	for i, p := range c.Providers {
		names[i] = p.Name
	}
	return strings.Join(names, ", ")
}

// WriteFile writes the configuration to path as annotated TOML.
