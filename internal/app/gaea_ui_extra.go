package app

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/gaea/gaea/internal/gaea/echartbridge"
	"io"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	stdruntime "runtime"
	"strings"
	"sync"
	"time"

	gaeaTool "github.com/gaea/gaea/internal/gaea/tool/builtin"

	"github.com/gaea/gaea/internal/ai"
	"github.com/gaea/gaea/internal/auth"
	"github.com/gaea/gaea/internal/config"
	gaeaAttachment "github.com/gaea/gaea/internal/gaea/attachment"
	gaeaConfig "github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/control"
	"github.com/gaea/gaea/internal/gaea/filefilter"
	"github.com/gaea/gaea/internal/gaea/fileutil"
	"github.com/gaea/gaea/internal/gaea/tool"
	"github.com/gaea/gaea/internal/gaea/wspath"
	"github.com/gaea/gaea/internal/modelengine"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// ── 设置面板视图（对齐 gaeaW desktop/settings_app.go）────────────────

// ProviderView 是设置面板的引擎条目（gaea 侧映射模型中心引擎）。
type ProviderView struct {
	Name          string   `json:"name"`
	Kind          string   `json:"kind"`
	BaseURL       string   `json:"baseUrl"`
	Models        []string `json:"models"`
	Default       string   `json:"default"`
	APIKeyEnv     string   `json:"apiKeyEnv"`
	KeySet        bool     `json:"keySet"`
	BalanceURL    string   `json:"balanceUrl"`
	ContextWindow int      `json:"contextWindow"`
	OAuthKind     string   `json:"oauthKind"`
	OAuthReady    bool     `json:"oauthReady"`
}

// PermissionsView 是权限设置。
type PermissionsView struct {
	Mode  string   `json:"mode"`
	Allow []string `json:"allow"`
	Ask   []string `json:"ask"`
	Deny  []string `json:"deny"`
}

// SandboxView 是沙箱设置。
type SandboxView struct {
	Bash          string   `json:"bash"`
	Network       bool     `json:"network"`
	WorkspaceRoot string   `json:"workspaceRoot"`
	AllowWrite    []string `json:"allowWrite"`
}

// AgentView 是 agent 参数设置。
type AgentView struct {
	Temperature         float64 `json:"temperature"`
	MaxSteps            int     `json:"maxSteps"`
	SystemPrompt        string  `json:"systemPrompt"`
	SubagentTemperature float64 `json:"subagentTemperature"`
	Effort              string  `json:"effort"`
	SubagentEffort      string  `json:"subagentEffort"`
}

// SettingsView 是设置面板完整负载。
type SettingsView struct {
	DefaultModel   string            `json:"defaultModel"`
	SubagentModel  string            `json:"subagentModel"`
	SubagentModels map[string]string `json:"subagentModels"`
	SubagentSkills []string          `json:"subagentSkills"`
	Providers      []ProviderView    `json:"providers"`
	Permissions    PermissionsView   `json:"permissions"`
	Sandbox        SandboxView       `json:"sandbox"`
	Agent          AgentView         `json:"agent"`
	ConfigPath     string            `json:"configPath"`
	ProviderKinds  []string          `json:"providerKinds"`
	Bypass         bool              `json:"bypass"`
	// PromptPrefix/Suffix 是部署级系统提示词首尾拼接（刀14，dsh-context
	// promptPrefix/promptSuffix 蒸馏；顶层字段——写回显式含空串=停用，
	// 不吃 Agent 段的「空跳过」守卫）。
	PromptPrefix string `json:"promptPrefix"`
	PromptSuffix string `json:"promptSuffix"`
	// OfficeCom 是 dsh-office COM 实时协同档设置段（波3；json tag 与前端
	// 约定键 office_com 一致，snake_case）。nil=旧前端/未涉及，写回跳过。
	OfficeCom *OfficeComView `json:"office_com,omitempty"`
}

// OfficeComView COM 档设置面板视图（office_com 段；键名与 config
// OfficeComConfig toml 键一致：suite/silent/follow/typing/render_width）。
type OfficeComView struct {
	Suite       string `json:"suite"`
	Silent      bool   `json:"silent"`
	Follow      bool   `json:"follow"`
	Typing      bool   `json:"typing"`
	RenderWidth int    `json:"render_width"`
}

// GaeaSettings 返回设置面板数据（引擎来自模型中心，agent 参数来自 gaea 配置）。
func (a *App) GaeaSettings() SettingsView {
	ga.mu.Lock()
	cfg := ga.cfg
	ga.mu.Unlock()
	if cfg == nil {
		var err error
		cfg, err = gaeaLoadConfig()
		if err != nil {
			cfg = gaeaConfig.Default()
		}
	}
	view := SettingsView{
		Providers:      []ProviderView{},
		SubagentModels: map[string]string{},
		SubagentSkills: []string{},
		ProviderKinds:  []string{"wubigrok"}, // 内部 provider 注册名（bridge provider）
		DefaultModel:   a.GaeaModel(),
	}
	if a.engineMgr != nil {
		for _, eng := range a.engineMgr.GetEngines() {
			if !eng.Enabled {
				continue
			}
			pv := ProviderView{Name: eng.ID, Kind: string(eng.Type), BaseURL: eng.BaseURL, Default: eng.DefaultModel}
			if eng.DefaultModel != "" {
				pv.Models = append(pv.Models, eng.DefaultModel)
			}
			pv.KeySet = eng.APIKey != ""
			view.Providers = append(view.Providers, pv)
		}
	}
	view.Permissions = PermissionsView{Mode: cfg.Permissions.Mode, Allow: cfg.Permissions.Allow, Ask: cfg.Permissions.Ask, Deny: cfg.Permissions.Deny}
	view.Sandbox = SandboxView{Bash: cfg.Sandbox.Bash, Network: cfg.Sandbox.Network, WorkspaceRoot: cfg.WriteRoots()[0], AllowWrite: cfg.WriteRoots()}
	view.Agent = AgentView{
		Temperature:         cfg.Agent.Temperature,
		MaxSteps:            cfg.Agent.MaxSteps,
		SystemPrompt:        cfg.Agent.SystemPrompt,
		Effort:              cfg.Agent.Effort,
		SubagentEffort:      cfg.Agent.SubagentEffort,
		SubagentTemperature: cfg.Agent.SubagentTemperature,
	}
	view.SubagentModel = cfg.Agent.SubagentModel
	view.SubagentModels = cfg.Agent.SubagentModels
	view.PromptPrefix = cfg.Agent.PromptPrefix
	view.PromptSuffix = cfg.Agent.PromptSuffix
	oc := cfg.OfficeComNormalized()
	view.OfficeCom = &OfficeComView{Suite: oc.Suite, Silent: oc.Silent, Follow: oc.Follow, Typing: oc.Typing, RenderWidth: oc.RenderWidth}
	view.ConfigPath = gaeaConfig.UserConfigPath()
	if c := gaeaCtrl(); c != nil {
		view.Bypass = c.PermLevel() != "ask"
	}
	return view
}

// GaeaSetDefaultModel 设置模型中心引擎的默认模型。
func (a *App) GaeaSetDefaultModel(ref string) error {
	engine, model := ref, ""
	if i := strings.IndexByte(ref, '/'); i > 0 {
		engine, model = ref[:i], ref[i+1:]
	}
	if model == "" || a.engineMgr == nil {
		return fmt.Errorf("无法设置默认模型: 引擎或模型无效（ref=%q）", ref)
	}
	return a.engineMgr.SetDefaultModel(engine, model)
}

// gaeaApplyCfg 修改当前办公引擎配置并持久化，然后重建 controller 使变更生效。
// 权限/沙箱/Agent 参数等引擎级设置统一走此通道：改 ga.cfg → Save → Rebuild。
func (a *App) gaeaApplyCfg(mutate func(cfg *gaeaConfig.Config)) error {
	if err := a.GaeaInit(); err != nil {
		return err
	}
	ga.mu.Lock()
	if ga.cfg == nil {
		ga.mu.Unlock()
		return errors.New("gaea: 办公引擎配置未初始化")
	}
	mutate(ga.cfg)
	if err := gaeaConfig.Save(ga.cfg); err != nil {
		ga.mu.Unlock()
		return fmt.Errorf("gaea: 保存配置失败: %w", err)
	}
	rebuildErr := a.gaeaRebuildLocked()
	ga.mu.Unlock()
	// 2026-11-15 刀1：图文独立引擎跟随重建（全局配置面变更同步生效；
	// 图文引擎未初始化时跳过，首次 WenxueEngineInit 自然取新配置）。
	// 2026-11-16 审查批1：挪出 ga.mu 临界区——wx 构建经全局 loader 读
	// ga.cfg，持锁跨 Build 是④号自死锁同族（纪律同 applyOfficeFeatureModel）；
	// 先办公后图文与旧实现顺序相反，两侧各读已落盘的 ga.cfg 无依赖。
	a.wenxueReloadIfInit()
	return rebuildErr
}

// GaeaSaveSettings 保存办公引擎设置（模型 / Agent 参数 / 权限 / 沙箱），
// 经 gaeaApplyCfg 通道：改 ga.cfg → Save → 重建 controller 即时生效。
// 空字段/零值跳过，不覆盖已配置项；Network 布尔显式写入。
func (a *App) GaeaSaveSettings(view SettingsView) error {
	return a.gaeaApplyCfg(func(cfg *gaeaConfig.Config) {
		if view.DefaultModel != "" {
			cfg.DefaultModel = view.DefaultModel
		}
		if view.SubagentModel != "" {
			cfg.Agent.SubagentModel = view.SubagentModel
		}
		if view.Agent.SystemPrompt != "" {
			cfg.Agent.SystemPrompt = view.Agent.SystemPrompt
		}
		// max_steps 语义：0 = 不限制（无限工具调用轮次）。0 是合法值，
		// 不能用 >0 守卫跳过，否则设置面板无法把轮次限制改回「无限」。
		cfg.Agent.MaxSteps = view.Agent.MaxSteps
		if view.Agent.Temperature > 0 {
			cfg.Agent.Temperature = view.Agent.Temperature
		}
		if view.Agent.SubagentTemperature > 0 {
			cfg.Agent.SubagentTemperature = view.Agent.SubagentTemperature
		}
		if view.Agent.Effort != "" {
			cfg.Agent.Effort = view.Agent.Effort
		}
		if view.Agent.SubagentEffort != "" {
			cfg.Agent.SubagentEffort = view.Agent.SubagentEffort
		}
		if view.Permissions.Mode != "" {
			cfg.Permissions.Mode = view.Permissions.Mode
		}
		if view.Permissions.Allow != nil {
			cfg.Permissions.Allow = view.Permissions.Allow
		}
		if view.Permissions.Ask != nil {
			cfg.Permissions.Ask = view.Permissions.Ask
		}
		if view.Permissions.Deny != nil {
			cfg.Permissions.Deny = view.Permissions.Deny
		}
		if view.Sandbox.Bash != "" {
			cfg.Sandbox.Bash = view.Sandbox.Bash
		}
		cfg.Sandbox.Network = view.Sandbox.Network
		if view.Sandbox.WorkspaceRoot != "" {
			cfg.Sandbox.WorkspaceRoot = view.Sandbox.WorkspaceRoot
		}
		// 刀14 promptPrefix/Suffix：显式写回（空串=停用是合法值，不吃
		// 「空跳过」守卫；上游语义留空则不启用）。
		cfg.Agent.PromptPrefix = view.PromptPrefix
		cfg.Agent.PromptSuffix = view.PromptSuffix
		// 波3 office_com：显式写回（布尔/宽度零值是合法设置，不吃「空跳过」
		// 守卫；suite 非法值在读侧 OfficeComNormalized 兜底 auto）。
		if view.OfficeCom != nil {
			cfg.OfficeCom.Suite = view.OfficeCom.Suite
			cfg.OfficeCom.Silent = view.OfficeCom.Silent
			cfg.OfficeCom.Follow = view.OfficeCom.Follow
			cfg.OfficeCom.Typing = view.OfficeCom.Typing
			cfg.OfficeCom.RenderWidth = view.OfficeCom.RenderWidth
		}
	})
}

// GaeaSaveProvider 保存模型中心引擎配置（更新已有引擎）。
// 模型中心引擎为固定预置清单（xai/herdsman/deepseek 等），不支持新增。
func (a *App) GaeaSaveProvider(p ProviderView) error {
	if a.engineMgr == nil {
		return errors.New("gaea: 模型中心未初始化")
	}
	cfg := modelengine.EngineConfig{
		ID:           p.Name,
		Name:         p.Name,
		Type:         modelengine.EngineType(p.Kind),
		BaseURL:      p.BaseURL,
		DefaultModel: p.Default,
		Enabled:      true,
	}
	return a.engineMgr.SaveEngine(cfg)
}

// GaeaDeleteProvider 删除模型中心引擎。模型中心引擎固定，不支持删除。
func (a *App) GaeaDeleteProvider(name string) error {
	return fmt.Errorf("模型中心引擎 %s 为内置固定引擎，不支持删除", name)
}

// GaeaLoginProvider 触发 xAI OAuth 登录（办公板块 provider 面板入口）。
// 仅 xai 引擎支持 OAuth 登录，其余引擎走 API Key 配置。
func (a *App) GaeaLoginProvider(name string) error {
	if name != "xai" && name != "xAI (Grok)" {
		return fmt.Errorf("引擎 %s 不支持 OAuth 登录，请直接配置 API Key", name)
	}
	return a.Login()
}

// GaeaLogoutProvider 登出 xAI（清除本地 token）。
func (a *App) GaeaLogoutProvider(name string) error {
	if name != "xai" && name != "xAI (Grok)" {
		return fmt.Errorf("引擎 %s 不支持 OAuth 登出", name)
	}
	if a.cfg == nil || a.cfg.TokenStorePath == "" {
		return errors.New("gaea: token 存储路径未配置")
	}
	store := auth.NewTokenStore(a.cfg.TokenStorePath)
	if err := store.Delete(); err != nil {
		return fmt.Errorf("清除 xAI token 失败: %w", err)
	}
	if a.engineMgr != nil {
		a.engineMgr.UpdateXAIKey("")
	}
	a.setClient(ai.NewClient(a.cfg))
	a.configureClient()
	return nil
}

// GaeaSetProviderKey 设置引擎 API Key（按引擎映射到模型中心的 key 槽位）。
func (a *App) GaeaSetProviderKey(apiKeyEnv, value string) error {
	if a.engineMgr == nil {
		return errors.New("gaea: 模型中心未初始化")
	}
	env := strings.ToLower(apiKeyEnv)
	switch {
	case strings.Contains(env, "xai") || strings.Contains(env, "grok"):
		a.engineMgr.UpdateXAIKey(value)
		return nil
	case strings.Contains(env, "deepseek") || strings.Contains(env, "deep"):
		a.engineMgr.UpdateDeepseekKey(value)
		return nil
	case strings.Contains(env, "glm") || strings.Contains(env, "zhipu") || strings.Contains(env, "bigmodel"):
		a.engineMgr.UpdateGLMKey(value)
		return nil
	default:
		return fmt.Errorf("不支持的引擎 Key 环境变量 %q", apiKeyEnv)
	}
}

// GaeaSetPermissionMode 设置权限模式（ask/auto/yolo），持久化并重建。
func (a *App) GaeaSetPermissionMode(mode string) error {
	return a.gaeaApplyCfg(func(cfg *gaeaConfig.Config) {
		cfg.Permissions.Mode = mode
	})
}

// GaeaAddPermissionRule 追加权限规则（allow/ask/deny 列表）。
func (a *App) GaeaAddPermissionRule(list, rule string) error {
	if rule == "" {
		return errors.New("规则不能为空")
	}
	return a.gaeaApplyCfg(func(cfg *gaeaConfig.Config) {
		perms := &cfg.Permissions
		switch list {
		case "allow":
			perms.Allow = appendUnique(perms.Allow, rule)
		case "ask":
			perms.Ask = appendUnique(perms.Ask, rule)
		case "deny":
			perms.Deny = appendUnique(perms.Deny, rule)
		}
	})
}

// GaeaRemovePermissionRule 移除权限规则。
func (a *App) GaeaRemovePermissionRule(list, rule string) error {
	return a.gaeaApplyCfg(func(cfg *gaeaConfig.Config) {
		perms := &cfg.Permissions
		switch list {
		case "allow":
			perms.Allow = removeString(perms.Allow, rule)
		case "ask":
			perms.Ask = removeString(perms.Ask, rule)
		case "deny":
			perms.Deny = removeString(perms.Deny, rule)
		}
	})
}

// GaeaSetSandbox 设置沙箱参数（bash 模式/网络/写入根），持久化并重建。
func (a *App) GaeaSetSandbox(bash string, network bool, workspaceRoot string, allowWrite []string) error {
	return a.gaeaApplyCfg(func(cfg *gaeaConfig.Config) {
		cfg.Sandbox.Bash = bash
		cfg.Sandbox.Network = network
		if workspaceRoot != "" {
			cfg.Sandbox.WorkspaceRoot = workspaceRoot
		}
		if allowWrite != nil {
			cfg.Sandbox.AllowWrite = allowWrite
		}
	})
}

// GaeaSetAgentParams 设置 agent 核心参数（温度/最大步数/系统提示词），持久化并重建。
func (a *App) GaeaSetAgentParams(temperature float64, maxSteps int, systemPrompt string) error {
	return a.gaeaApplyCfg(func(cfg *gaeaConfig.Config) {
		cfg.Agent.Temperature = temperature
		cfg.Agent.MaxSteps = maxSteps
		if systemPrompt != "" {
			cfg.Agent.SystemPrompt = systemPrompt
		}
	})
}

// GaeaSetSubagentEffort 设置子代理推理强度。
func (a *App) GaeaSetSubagentEffort(effort string) error {
	return a.gaeaApplyCfg(func(cfg *gaeaConfig.Config) { cfg.Agent.SubagentEffort = effort })
}

// GaeaSetSubagentModelForSkill 设置指定技能的子代理模型。
// GaeaSetSubagentModelForSkill 设置指定技能的子代理模型。
func (a *App) GaeaSetSubagentModelForSkill(skill, ref string) error {
	return a.gaeaApplyCfg(func(cfg *gaeaConfig.Config) {
		if cfg.Agent.SubagentModels == nil {
			cfg.Agent.SubagentModels = map[string]string{}
		}
		cfg.Agent.SubagentModels[skill] = ref
	})
}

// appendUnique 追加元素（去重）。

// appendUnique 追加元素（去重）。
func appendUnique(list []string, v string) []string {
	for _, x := range list {
		if x == v {
			return list
		}
	}
	return append(list, v)
}

// removeString 移除元素。
func removeString(list []string, v string) []string {
	out := list[:0]
	for _, x := range list {
		if x != v {
			out = append(out, x)
		}
	}
	return out
}

// GaeaSetPermLevel 设置权限级别（ask/auto/yolo），真实生效。
// P5（codex 蒸馏 B4）：回合进行中被拒（在跑回合按开始时级别跑完），
// 拒绝理由透给前端。
func (a *App) GaeaSetPermLevel(level string) error {
	if c := gaeaCtrl(); c != nil {
		if status, reason := c.SetPermLevelReported(level); status == control.StepRejected {
			return errors.New(reason)
		}
	}
	return nil
}

func (a *App) GaeaPermLevel() string {
	if c := gaeaCtrl(); c != nil {
		return c.PermLevel()
	}
	return "ask"
}

// OfficeRunModeView 是办公运行模式的只读视图（GaeaOfficeRunMode 返回）。
// 「查看配置」诚实面（众神殿 pan_1795202763988 终案 §八）：前端模式卡据此
// 渲染该档隐藏的工具面与追加的技能清单。
type OfficeRunModeView struct {
	// Configured 是配置默认档（standard|cost|proposal）——新会话生效。
	Configured string `json:"configured"`
	// Active 是当前引擎实际装配档；≠ Configured 时前端提示「新会话生效」。
	Active string `json:"active"`
	// Hide 是当前档装配后隐藏的专用工具名（schema 不可见、协议层按名可调）。
	Hide []string `json:"hide"`
	// Extras 是当前档追加的内嵌技能名。
	Extras []string `json:"extras"`
}

// GaeaSetOfficeRunMode 登记办公运行模式默认档（standard|cost|proposal）。
// 2026-11-21 众神殿终案（pan_1795202763988）应用语义=DSH 同构：切换=持久化
// 默认值并立即返回，**不重建引擎**——当前会话保持现有档不中断（零重建零
// 缓存损失）；GaeaNewSession 发现配置档≠引擎档时先重建再建会话（「新会话
// 生效」）。回合中切换无副作用（只写默认值），不设运行闸。
func (a *App) GaeaSetOfficeRunMode(mode string) error {
	m := normalizeOfficeRunMode(mode)
	if !strings.EqualFold(strings.TrimSpace(mode), m) {
		return fmt.Errorf("未知运行模式 %q（可选 standard|cost|proposal）", mode)
	}
	ga.mu.Lock()
	defer ga.mu.Unlock()
	if ga.cfg == nil {
		return errors.New("gaea: 办公引擎配置未初始化")
	}
	ga.cfg.Office.RunMode = m
	return gaeaConfig.Save(ga.cfg)
}

// GaeaOfficeRunMode 返回运行模式视图（配置默认档 + 引擎当前档 + 该档专用面
// 只读清单）。引擎未初始化时 Active=Configured（装配即配置档，诚实缺省）。
func (a *App) GaeaOfficeRunMode() OfficeRunModeView {
	cfgMode := normalizeOfficeRunMode(ga.cfg.OfficeRunMode())
	view := OfficeRunModeView{Configured: cfgMode, Active: cfgMode, Hide: []string{}, Extras: []string{}}
	ga.mu.Lock()
	if ga.ctrl != nil && ga.runMode != "" {
		view.Active = ga.runMode
	}
	ga.mu.Unlock()
	view.Hide = officeRunModeHide(view.Active)
	for _, sk := range officeRunModeSkillExtras(view.Active) {
		view.Extras = append(view.Extras, sk.Name)
	}
	return view
}

// ToolSurfaceView 是能力面板「工具」tab 的装配面视图（2026-11-21 面板缝）：
// 从引擎主注册表活取（含模式藏面灰显），不再吃前端硬编码清单。
type ToolSurfaceView struct {
	Board string                     `json:"board"` // gaea | wenxue
	Mode  string                     `json:"mode"`  // 办公运行模式生效值（引擎实际档；wenxue 恒空）
	Tools []control.ToolSurfaceEntry `json:"tools"`
}

// GaeaToolSurface 返回办公引擎装配面（引擎未初始化时 Tools 空、Mode=配置默认
// 档——前端落静态清单兜底）。
func (a *App) GaeaToolSurface() ToolSurfaceView {
	view := ToolSurfaceView{Board: "gaea", Mode: normalizeOfficeRunMode(ga.cfg.OfficeRunMode()), Tools: []control.ToolSurfaceEntry{}}
	ga.mu.Lock()
	defer ga.mu.Unlock()
	if ga.ctrl != nil {
		if ga.runMode != "" {
			view.Mode = ga.runMode
		}
		view.Tools = ga.ctrl.ToolSurface()
	}
	return view
}

// WenxueToolSurface 返回图文引擎装配面（未初始化同上；Mode 恒空——运行模式
// 是办公板块维度，图文引擎模式中立）。
func (a *App) WenxueToolSurface() ToolSurfaceView {
	view := ToolSurfaceView{Board: "wenxue", Mode: "", Tools: []control.ToolSurfaceEntry{}}
	if c := wenxueCtrl(); c != nil {
		view.Tools = c.ToolSurface()
	}
	return view
}

// ToolFaceGroupView 是工具面组开关视图的一组（能力面板工具页开关数据源，
// 2026-11-21 众神殿 pan_1795224680124 终案）。
type ToolFaceGroupView struct {
	// ID 是组标识（cad/schedule/browser/com/computer/cost/longdoc/media）。
	ID string `json:"id"`
	// Label 是组中文名。
	Label string `json:"label"`
	// Count 是组注册成员数（未注册成员不计——COM 未装机=0）。
	Count int `json:"count"`
	// Enabled 是当前启用状态（=组未整体隐藏）。
	Enabled bool `json:"enabled"`
	// Overridable 报告组是否可经组开关切换（computer=false：它是注册闸组）。
	Overridable bool `json:"overridable"`
	// Gate 报告组开关走 [computer_use].enabled 注册闸绑定（GaeaSetComputerUseEnabled
	// 而非 GaeaSetToolGroup，2026-11-21 用户问询后补的 UI 面：注册闸不再只读）。
	Gate bool `json:"gate"`
	// Note 是组语义说明（面板 title 直显）。
	Note string `json:"note"`
}

// ToolFaceView 是工具面双轴视图（GaeaToolFace 返回）。
type ToolFaceView struct {
	// Face 是引擎当前工具面档（lean|standard）。
	Face string `json:"face"`
	// Mode 是引擎当前运行模式（standard|cost|proposal）。
	Mode string `json:"mode"`
	// Groups 是全部可配置组的状态（稳定序）。
	Groups []ToolFaceGroupView `json:"groups"`
	// Overrides 是用户组覆盖（已归一，键=组 id）。
	Overrides map[string]bool `json:"overrides"`
}

// gaeaToolFaceView 按给定配置计算组状态视图（cfg=nil 时 lean/standard 兜底）。
// cuEnabled 是 [computer_use].enabled 当前值（computer 组的启用判据与注册计数
// 开关——关=整族不注册，Count 显 0）。
func gaeaToolFaceView(face, mode string, overrides map[string]bool, cuEnabled bool) ToolFaceView {
	view := ToolFaceView{Face: face, Mode: mode, Groups: []ToolFaceGroupView{}, Overrides: overrides}
	hide := composeToolHide(mode, face, overrides)
	hideSet := map[string]bool{}
	for _, n := range hide {
		hideSet[n] = true
	}
	for _, g := range tool.ToolGroups() {
		members := tool.ToolGroupMembers(g)
		count := 0
		for _, n := range members {
			if _, ok := tool.RegistryMap[n]; ok {
				count++ // 注册面计数（RegistryMap 在册=装配面真实存在）
			}
		}
		gv := ToolFaceGroupView{
			ID:      string(g),
			Label:   ToolGroupLabel(g),
			Count:   count,
			Enabled: !toolGroupFullyHidden(hideSet, g),
		}
		switch g {
		case tool.ToolGroupComputer:
			// 注册闸组：Enabled=[computer_use].enabled，关=整族不注册（Count 0）。
			// 开关走 Gate 绑定（GaeaSetComputerUseEnabled），不占组覆盖。
			gv.Overridable = false
			gv.Gate = true
			gv.Enabled = cuEnabled
			if !cuEnabled {
				gv.Count = 0
			}
			gv.Note = "电脑操控注册闸：开=注册 computer_windows/state/launch/click/type/key 六件（engine 重启或新会话重建后生效）；Apps 白名单与空闲 TTL 仍在 [computer_use] 段配置"
		case tool.ToolGroupCOM:
			gv.Overridable = true
			if count == 0 {
				gv.Note = "本机未检测到 Office/WPS，COM 族未注册"
			} else {
				gv.Note = "COM 实时协同族；精简档关、标准档开（跟随本机装机）"
			}
		case tool.ToolGroupMedia:
			gv.Overridable = true
			gv.Note = "产图两档默认开（用户签注不改默认）"
		case tool.ToolGroupCAD:
			gv.Overridable = true
			gv.Note = "造价档默认开（用户拍板：CAD 并入造价）；标准/方案档关，开启后 cad-takeoff 技能同步恢复"
		case tool.ToolGroupSchedule:
			gv.Overridable = true
			gv.Note = "方案档默认开（用户拍板：进度并入方案）；标准/造价档关，开启后 schedule-edit 技能同步恢复"
		default:
			gv.Overridable = true
			gv.Note = "按运行模式自动收放（造价/方案档开本族）"
		}
		view.Groups = append(view.Groups, gv)
	}
	return view
}

// GaeaToolFace 返回工具面双轴视图（引擎当前装配口径）。
func (a *App) GaeaToolFace() ToolFaceView {
	face := normalizeOfficeToolFace(ga.cfg.OfficeToolFace())
	mode := normalizeOfficeRunMode(ga.cfg.OfficeRunMode())
	overrides := ga.cfg.OfficeToolGroupOverrides()
	cuEnabled := false
	if ga.cfg != nil {
		cuEnabled = ga.cfg.ComputerUse.Enabled
	}
	ga.mu.Lock()
	if ga.ctrl != nil {
		if ga.toolFace != "" {
			face = ga.toolFace
		}
		if ga.runMode != "" {
			mode = ga.runMode
		}
	}
	ga.mu.Unlock()
	return gaeaToolFaceView(face, mode, overrides, cuEnabled)
}

// GaeaSetComputerUseEnabled 登记电脑操控注册闸（[computer_use].enabled）。
// 2026-11-21 用户问询「开关在哪里」后补的 UI 面：此前只有配置文件一条路。
// 不重建——GaeaNewSession 判 (runMode, toolFace, groupSig, cuEnabled) 四元组
// 重建后整族注册（boot 期注册闸）。
func (a *App) GaeaSetComputerUseEnabled(enabled bool) error {
	ga.mu.Lock()
	defer ga.mu.Unlock()
	if ga.cfg == nil {
		return errors.New("gaea: 办公引擎配置未初始化")
	}
	ga.cfg.ComputerUse.Enabled = enabled
	return gaeaConfig.Save(ga.cfg)
}

// GaeaSetToolFace 登记工具面档（lean|standard）。不重建——新会话生效
// （GaeaNewSession 判三元组重建）；非法值报错（UI 两态固定）。
func (a *App) GaeaSetToolFace(face string) error {
	f := normalizeOfficeToolFace(face)
	if !strings.EqualFold(strings.TrimSpace(face), f) {
		return fmt.Errorf("未知工具面 %q（可选 lean|standard）", face)
	}
	ga.mu.Lock()
	defer ga.mu.Unlock()
	if ga.cfg == nil {
		return errors.New("gaea: 办公引擎配置未初始化")
	}
	ga.cfg.Office.ToolFace = f
	return gaeaConfig.Save(ga.cfg)
}

// GaeaSetToolGroup 登记组开关覆盖（enabled=true=强制开/false=强制关）。
// 未知组 fail-closed 报错；不重建——新会话生效。
func (a *App) GaeaSetToolGroup(group string, enabled bool) error {
	g := tool.ToolGroupName(strings.ToLower(strings.TrimSpace(group)))
	if !tool.ValidToolGroup(g) {
		return fmt.Errorf("未知功能组 %q（可选 cad/schedule/browser/com/computer/cost/longdoc/media）", group)
	}
	if g == tool.ToolGroupComputer {
		return errors.New("computer 组走 [computer_use] 注册闸，不经组开关")
	}
	ga.mu.Lock()
	defer ga.mu.Unlock()
	if ga.cfg == nil {
		return errors.New("gaea: 办公引擎配置未初始化")
	}
	if ga.cfg.Office.ToolGroups == nil {
		ga.cfg.Office.ToolGroups = map[string]bool{}
	}
	ga.cfg.Office.ToolGroups[string(g)] = enabled
	return gaeaConfig.Save(ga.cfg)
}

// GaeaResetToolGroups 清空组覆盖（回到 tool_face 默认矩阵）。不重建——新会话生效。
func (a *App) GaeaResetToolGroups() error {
	ga.mu.Lock()
	defer ga.mu.Unlock()
	if ga.cfg == nil {
		return errors.New("gaea: 办公引擎配置未初始化")
	}
	ga.cfg.Office.ToolGroups = nil
	return gaeaConfig.Save(ga.cfg)
}

// ── 工作区文件（对齐 gaeaW desktop/app_workspace.go）────────────────

// DirEntry 是工作区目录条目。
type DirEntry struct {
	Name  string `json:"name"`
	IsDir bool   `json:"isDir"`
	Size  int64  `json:"size"`
}

// FilePreview 是文件预览。
type FilePreview struct {
	Path     string `json:"path"`
	Markdown string `json:"markdown"`
	Size     int64  `json:"size"`
}

// gaeaCwd 返回办公引擎工作目录：优先当前工作空间配置，回退进程启动目录。
// 走查态 fail-closed（2026-10-26 沙箱走查实弹事故根修）：gaea 引擎未登录
// 未装配时 ga.cfg 为 nil，回退 os.Getwd() 会把走查绑定静默打进真实目录
// （实弹：GaeaScheduleProjectCreate 以 cwd=仓库根 启动时实写了真实
// .gaea/schedule/index.json 与 进度计划/）。同 userHome 纪律：走查态宁可
// 落沙箱 workspace，绝不回落真实目录。
func gaeaCwd() string {
	if ga.cfg != nil && ga.cfg.Workspace != "" {
		return ga.cfg.Workspace
	}
	if config.IsWalkthrough() {
		dir := gaeaConfig.WalkthroughWorkspaceDir()
		if err := os.MkdirAll(dir, 0o755); err != nil {
			slog.Error("创建走查沙箱 workspace 失败（工作目录拒绝回落真实目录）", "error", err)
		}
		return dir
	}
	cwd, _ := os.Getwd()
	return cwd
}

// GaeaListDir 列出工作区目录：rel 为空 = 工作区根，相对路径 Join 工作区根
// （旧行为不变），绝对路径直接使用（v4.96 登记缺口补齐）。错误不再吞：
// 带 GAEADIR_* 结构化错误码透传（实现与码表见 gaea_listdir.go）。签名例外
// （[]DirEntry → ([]DirEntry, error)，主代理拍板）：方法名/绑定数 581 不变，
// 失败从 resolve 空切片改为 reject 错误串（前端调用点均有 catch）。
func (a *App) GaeaListDir(rel string) ([]DirEntry, error) {
	return listDirEntries(rel)
}

// FileSearchHit 工作区文件名搜索结果（@ 引用增强用）。
type FileSearchHit struct {
	Path    string `json:"path"` // 工作区相对路径（/ 分隔）
	Name    string `json:"name"`
	IsDir   bool   `json:"isDir"`
	Size    int64  `json:"size"`
	ModTime int64  `json:"modTime"` // unix 毫秒（资料概览排序用）
}

// GaeaFileSearch 工作区文件名搜索（跨目录定位资料）：按名称子串匹配、
// 不区分大小写，限制深度与数量，与文件树共用默认/用户排除规则。
func (a *App) GaeaFileSearch(query string, limit int, exclude []string) []FileSearchHit {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	q := strings.ToLower(strings.TrimSpace(query))
	root := gaeaCwd()
	matcher := filefilter.Compile(exclude)
	out := []FileSearchHit{}
	matched := 0

	var walk func(dir, rel string, depth int)
	walk = func(dir, rel string, depth int) {
		if matched >= limit || depth > 6 {
			return
		}
		entries, err := os.ReadDir(dir)
		if err != nil {
			return
		}
		for _, e := range entries {
			if matched >= limit {
				return
			}
			name := e.Name()
			relPath := name
			if rel != "" {
				relPath = rel + "/" + name
			}
			if matcher.Match(relPath, name) {
				continue
			}
			if e.IsDir() {
				if q == "" || strings.Contains(strings.ToLower(name), q) {
					out = append(out, FileSearchHit{Path: relPath, Name: name, IsDir: true})
					matched++
				}
				walk(filepath.Join(dir, name), relPath, depth+1)
				continue
			}
			if q == "" || strings.Contains(strings.ToLower(name), q) {
				info, _ := e.Info()
				size := int64(0)
				if info != nil {
					size = info.Size()
				}
				out = append(out, FileSearchHit{Path: relPath, Name: name, IsDir: false, Size: size})
				matched++
			}
		}
	}
	walk(root, "", 0)
	return out
}

// materialExts 资料概览收录的扩展名（办公 + 文本类）。
var materialExts = map[string]bool{
	".docx": true, ".doc": true, ".xlsx": true, ".xls": true,
	".pptx": true, ".ppt": true, ".pdf": true, ".md": true,
	".markdown": true, ".txt": true, ".csv": true,
}

// GaeaMaterials 工作区资料概览：office/文本类文件按修改时间倒序返回
// （开工前「有哪些资料可用」视图，配合一键 @ 引用）。
func (a *App) GaeaMaterials(limit int) []FileSearchHit {
	if limit <= 0 || limit > 200 {
		limit = 100
	}
	root := gaeaCwd()
	matcher := filefilter.Compile(nil)
	out := []FileSearchHit{}
	var walk func(dir, rel string, depth int)
	walk = func(dir, rel string, depth int) {
		if len(out) >= limit || depth > 5 {
			return
		}
		entries, err := os.ReadDir(dir)
		if err != nil {
			return
		}
		for _, e := range entries {
			if len(out) >= limit {
				return
			}
			name := e.Name()
			relPath := name
			if rel != "" {
				relPath = rel + "/" + name
			}
			if matcher.Match(relPath, name) {
				continue
			}
			if e.IsDir() {
				dirRel := name
				if rel != "" {
					dirRel = rel + "/" + name
				}
				walk(filepath.Join(dir, name), dirRel, depth+1)
				continue
			}
			if !materialExts[strings.ToLower(filepath.Ext(name))] {
				continue
			}
			info, err := e.Info()
			if err != nil {
				continue
			}
			out = append(out, FileSearchHit{
				Path:    relPath,
				Name:    name,
				IsDir:   false,
				Size:    info.Size(),
				ModTime: info.ModTime().UnixMilli(),
			})
		}
	}
	walk(root, "", 0)
	// 修改时间倒序（最新在前）
	for i := 1; i < len(out); i++ {
		for j := i; j > 0 && out[j].ModTime > out[j-1].ModTime; j-- {
			out[j], out[j-1] = out[j-1], out[j]
		}
	}
	return out
}

// GaeaReadFile 读取工作区相对路径的文件文本。
// 2026-09-19 审计 P1：原实现无任何路径约束（写端 GaeaWriteFile 有完整防线而
// 读端是没上锁的孪生兄弟）——相对路径穿越/绝对路径可读任意文件且无大小上限。
// 现对齐写端口径：拒绝绝对/.. 穿越 + withinWriteRoots + maxTextEditBytes 截断。
func (a *App) GaeaReadFile(rel string) FilePreview {
	rel = strings.TrimSpace(rel)
	clean := filepath.Clean(filepath.FromSlash(rel))
	if rel == "" || clean == "." {
		return FilePreview{Path: rel, Markdown: "非法工作区相对路径: " + rel}
	}
	// 审计 2026-10-02 AP5-09：判据改调唯一原语（原为手写 IsAbs + Clean +
	// `..` 前缀/片段，与 GaeaWriteFile 逐字重复的两份之一）；绝对/卷相对/
	// 穿越一律由原语拒绝，措辞不变。
	abs, err := wspath.ResolveRelWithin(gaeaCwd(), rel)
	if err != nil {
		return FilePreview{Path: rel, Markdown: "非法工作区相对路径: " + rel}
	}
	if !withinWriteRoots(abs) {
		return FilePreview{Path: rel, Markdown: "路径不在可读范围内（工作区/allow_write）: " + rel}
	}
	b, err := os.ReadFile(abs)
	if err != nil {
		return FilePreview{Path: rel}
	}
	truncated := false
	if len(b) > maxTextEditBytes {
		b = b[:maxTextEditBytes]
		truncated = true
	}
	body := string(b)
	if truncated {
		body += "\n\n…（内容过大，已截断至 2MB）"
	}
	return FilePreview{Path: rel, Markdown: body, Size: int64(len(b))}
}

// textEditExts 是允许内联编辑的文本扩展名白名单（C5：工作区内联编辑）。
// 白名单避免把二进制/大文件通过 UI 写回（编辑体验面向 txt/笔记/markdown/脚本）。
var textEditExts = map[string]bool{
	".md": true, ".markdown": true, ".txt": true, ".csv": true,
	".json": true, ".toml": true, ".yaml": true, ".yml": true, ".ini": true,
	".xml": true, ".html": true, ".htm": true, ".css": true,
	".js": true, ".mjs": true, ".cjs": true, ".ts": true, ".tsx": true, ".jsx": true,
	".go": true, ".py": true, ".sh": true, ".bat": true, ".ps1": true,
	".sql": true, ".log": true, ".java": true, ".c": true, ".h": true, ".cpp": true, ".rs": true,
}

// maxTextEditBytes 内联编辑内容上限（2MB，与预览截断语义一致，防拖死面板）。
const maxTextEditBytes = 2 * 1024 * 1024

// GaeaWriteFile 工作区内联编辑保存（C5）：把文本原子写回工作区相对路径文件。
// 安全：相对路径（拒绝绝对/..穿越）+ 必须落在可写根（WriteRoots：工作区 +
// allow_write）内 + 文本扩展名白名单 + 内容 ≤2MB + 仅允许编辑已存在文件；
// 原子写（同目录临时文件 + fsync + rename），失败保留原文件。用户显式保存
// 视为用户意图（非 agent 自动写，不走审批）；agent 写仍受工具权限面约束。
func (a *App) GaeaWriteFile(rel string, content string) error {
	rel = strings.TrimSpace(rel)
	clean := filepath.Clean(filepath.FromSlash(rel))
	if rel == "" || clean == "." {
		return fmt.Errorf("非法工作区相对路径: %s", rel)
	}
	// 审计 2026-10-02 AP5-09：判据改调唯一原语（与 GaeaReadFile 同源；写侧
	// 越界此前靠手写清单挡住，口径与读侧各自漂移）。
	abs, err := wspath.ResolveRelWithin(gaeaCwd(), rel)
	if err != nil {
		return fmt.Errorf("非法工作区相对路径: %s", rel)
	}
	if !withinWriteRoots(abs) {
		return fmt.Errorf("路径不在可写范围内（工作区/allow_write）: %s", rel)
	}
	ext := strings.ToLower(filepath.Ext(abs))
	if !textEditExts[ext] {
		return fmt.Errorf("仅支持文本文件内联编辑（当前扩展名 %q）", ext)
	}
	if len(content) > maxTextEditBytes {
		return fmt.Errorf("内容过大（上限 2MB，当前 %d 字节）", len(content))
	}
	info, err := os.Stat(abs)
	if err != nil || !info.Mode().IsRegular() {
		return fmt.Errorf("目标不是已存在的文本文件: %s", rel)
	}
	// 原子写（批 54 A7 收编 AtomicWriteSync 单源）：写入 → fsync → rename，
	// 失败清理临时文件、保留原文件。权限 0600 与 CreateTemp 历史口径一致；
	// 失败时 AtomicWriteSync 自清理临时件，原文件只被原子替换。
	if err := fileutil.AtomicWriteSync(abs, []byte(content), 0o600); err != nil {
		return fmt.Errorf("写入失败: %w", err)
	}
	return nil
}

// withinReadRoots 判断绝对路径是否落在任一可读数据根内（工作区 + 应用数据
// 根 + 图片保存目录）。2026-09-19 审计新增：读侧附件/预览绑定共用的根白名单。
// v4.363 真机走查补：绘梦历史图实际落 cfg.ImageSaveDir（默认 %USERPROFILE%
// Pictures\gaea），不在工作区/数据根两根内——当时「绘梦资产均落两根内」的
// 论断不成立，聊天消息内联图/画廊读图被误拒，此处补第三根。
// resolveAgainstWorkspace 相对路径按工作区根解析（与 GaeaListDir 同惯例；
// v4.405.1 根修：GaeaAttachmentDataURL 曾把工作区相对路径直接拒之门外——
// .gaea/work/<文档>/插图/x.png 相对形态合法存在）。绝对路径原样返回。
func resolveAgainstWorkspace(p string) string {
	p = filepath.Clean(filepath.FromSlash(p))
	if filepath.IsAbs(p) {
		return p
	}
	return filepath.Clean(filepath.Join(gaeaCwd(), p))
}

func (a *App) withinReadRoots(abs string) bool {
	roots := []string{gaeaCwd()}
	if dr := config.DataRoot(); dr != "" {
		roots = append(roots, dr)
	}
	if a != nil && a.core != nil && a.cfg != nil {
		if sd := strings.TrimSpace(a.cfg.ImageSaveDir); sd != "" {
			roots = append(roots, sd)
		}
	}
	// 与 image_handler 的兜底一致：未配置时生成图仍会落 %USERPROFILE%\Pictures\gaea。
	if up := os.Getenv("USERPROFILE"); up != "" {
		roots = append(roots, filepath.Join(up, "Pictures", "gaea"))
	}
	abs = resolveAgainstWorkspace(abs)
	for _, r := range roots {
		// 审计 2026-10-02 AP5-09：包含性判据改调唯一原语 wspath.Within
		// （原为 strings.HasPrefix(abs, root+sep) 手写前缀法——大小写敏感，
		// Windows 上 `c:\ws\x` 会被误拒；Rel 口径与文件系统语义一致）。
		if wspath.Within(r, abs) {
			return true
		}
	}
	return false
}

// withinWriteRoots 判断绝对路径是否落在任一可写根（工作区 + allow_write）内。
// 相对路径按工作区根解析（v4.405.1，与读侧同惯例）。
func withinWriteRoots(abs string) bool {
	roots := []string{gaeaCwd()}
	if ga.cfg != nil {
		roots = ga.cfg.WriteRoots()
	}
	abs = resolveAgainstWorkspace(abs)
	for _, r := range roots {
		// 审计 2026-10-02 AP5-09：同读侧，改调 wspath.Within（root 本身仍算内）。
		if wspath.Within(r, abs) {
			return true
		}
	}
	return false
}

// GaeaOpenWorkspacePath/GaeaRevealWorkspacePath 在文件管理器中打开/定位。
func (a *App) GaeaOpenWorkspacePath(rel string) error {
	path, _ := resolvePreviewPath(rel)
	return exec.Command("explorer", path).Start()
}

// GaeaOpenLogsDir 在文件管理器中打开长期日志目录（v4.163：<DataRoot>/logs/，
// 按日分文件 gaea-YYYYMMDD.log + gaea-legacy.log）。
func (a *App) GaeaOpenLogsDir() error {
	dir := filepath.Join(config.DataRoot(), "logs")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	return exec.Command("explorer", dir).Start()
}
func (a *App) GaeaRevealWorkspacePath(rel string) error {
	path, _ := resolvePreviewPath(rel)
	return exec.Command("explorer", "/select,", path).Start()
}

// GaeaPickDirectory 使用系统目录对话框选择导出目录（记忆归档导出用）。
func (a *App) GaeaPickDirectory() string {
	if a.ctx == nil {
		return ""
	}
	dir, err := runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{
		Title:            "选择导出目录",
		DefaultDirectory: gaeaCwd(),
	})
	if err != nil {
		return ""
	}
	return dir
}

// GaeaPickFiles 使用系统文件对话框选择文件。
// filters 可选（审计刀D）：逗号分隔的小写扩展名列表（如 "png,jpg"），经 Wails
// FileFilter 前置于系统对话框；空串 = 不过滤。调用方仍应保留 pickFile.ts 的
// 扩展名后置校验（宽容模式下系统对话框过滤可绕过，fail-closed 双保险）。
func (a *App) GaeaPickFiles(filters string) []FilePickResult {
	if a.ctx == nil {
		return []FilePickResult{}
	}
	opts := runtime.OpenDialogOptions{
		Title:            "选择文件",
		DefaultDirectory: gaeaCwd(),
	}
	if f := pickFileFilter(filters); f != nil {
		opts.Filters = []runtime.FileFilter{*f}
	}
	files, err := runtime.OpenMultipleFilesDialog(a.ctx, opts)
	if err != nil {
		return []FilePickResult{}
	}
	out := make([]FilePickResult, 0, len(files))
	for _, f := range files {
		info, err := os.Stat(f)
		if err != nil {
			continue
		}
		registerPickedFile(f)
		out = append(out, FilePickResult{Path: f, Name: filepath.Base(f), Size: info.Size()})
	}
	return out
}

// pickedFiles 登记「最近一次系统对话框选择的文件」（2026-09-19 审计 P1：
// 「GaeaReadFileB64 只能读对话框所选文件」的契约此前只存在于注释——绑定无法
// 区分对话框路径与注入调用传入的任意路径）。选择时登记，读取时校验。
var pickedFiles struct {
	mu    sync.Mutex
	paths map[string]bool
}

func registerPickedFile(path string) {
	pickedFiles.mu.Lock()
	defer pickedFiles.mu.Unlock()
	if pickedFiles.paths == nil {
		pickedFiles.paths = map[string]bool{}
	}
	pickedFiles.paths[pickedFileKey(path)] = true
}

func isPickedFile(path string) bool {
	pickedFiles.mu.Lock()
	defer pickedFiles.mu.Unlock()
	return pickedFiles.paths[pickedFileKey(path)]
}

func pickedFileKey(path string) string {
	path = filepath.Clean(path)
	if stdruntime.GOOS == "windows" {
		return strings.ToLower(path)
	}
	return path
}

// pickFileFilter 把逗号分隔扩展名（"png,jpg"）转成 Wails FileFilter
// （"*.png;*.jpg"）；空输入返回 nil=不过滤。扩展名去点小写去空白。
func pickFileFilter(filters string) *runtime.FileFilter {
	exts := []string{}
	for _, raw := range strings.Split(filters, ",") {
		e := strings.TrimSpace(strings.ToLower(strings.TrimPrefix(raw, ".")))
		if e == "" {
			continue
		}
		exts = append(exts, "*."+e)
	}
	if len(exts) == 0 {
		return nil
	}
	return &runtime.FileFilter{
		DisplayName: strings.Join(exts, "; "),
		Pattern:     strings.Join(exts, ";"),
	}
}

// GaeaLogFrontendError 记录前端错误/卡死诊断到 gaea.log（前端全局
// error handler、ErrorBoundary 与主线程冻结检测器调用）。
// 用户主动取消（context canceled——取消钮链路经桥接失败统一入口上报）
// 不是错误：UI 侧已语义化 info 提示，这里降级 INFO，避免良性取消污染
// Error 级观测通道（v4.412 真机走查观察池项）；其余照旧 ERROR。
func (a *App) GaeaLogFrontendError(message string) {
	if strings.Contains(message, "context canceled") {
		slog.Info("[frontend] " + message)
		return
	}
	slog.Error("[frontend] " + message)
}

// FilePickResult 是文件选择结果。
type FilePickResult struct {
	Path string `json:"path"`
	Name string `json:"name"`
	Size int64  `json:"size"`
}

// GaeaSavePastedImage 保存粘贴图片到工作区 .gaea/uploads。
func (a *App) GaeaSavePastedImage(dataURL string) (string, error) {
	store, err := gaeaAttachment.Open(filepath.Join(gaeaCwd(), ".gaea", "uploads"))
	if err != nil {
		return "", err
	}
	defer func() { _ = store.Close() }()
	return store.SaveImageDataURL(dataURL)
}

// GaeaSaveAttachmentFile 保存附件文件到工作区 .gaea/uploads。
func (a *App) GaeaSaveAttachmentFile(fileName, base64Data string) (string, error) {
	store, err := gaeaAttachment.Open(filepath.Join(gaeaCwd(), ".gaea", "uploads"))
	if err != nil {
		return "", err
	}
	defer func() { _ = store.Close() }()
	return store.SaveFileBase64(fileName, base64Data)
}

// ── 分块上传（超大附件）：单次过桥上限 25MiB 只够中小文件；拖拽/粘贴的
// 超大文件改走 Begin/Append/Finish 三段，前端按 3 字节对齐切片流式上送，
// Go 侧逐片落盘，任一时刻桥上只有单片。落盘命名与单次路径同规，发送侧
// 照旧只认 @路径。总量上限与失败语义见 attachment 包 chunked.go。──

// GaeaAttachmentChunkBegin 开一个分块上传会话，返回会话 token。
func (a *App) GaeaAttachmentChunkBegin(fileName string) (string, error) {
	return gaeaAttachment.BeginChunk(filepath.Join(gaeaCwd(), ".gaea", "uploads"), fileName)
}

// GaeaAttachmentChunkAppend 追加一片（独立可解码 base64；3 字节对齐切片）。
func (a *App) GaeaAttachmentChunkAppend(token, base64Chunk string) error {
	return gaeaAttachment.AppendChunk(token, base64Chunk)
}

// GaeaAttachmentChunkFinish 收尾并发布为正式附件，返回落盘绝对路径。
func (a *App) GaeaAttachmentChunkFinish(token string) (string, error) {
	return gaeaAttachment.FinishChunk(token)
}

// GaeaAttachmentChunkAbort 放弃会话并清理临时文件（幂等）。
func (a *App) GaeaAttachmentChunkAbort(token string) error {
	return gaeaAttachment.AbortChunk(token)
}

// GaeaReadFileB64 读取本地文件为 base64（v4.162 进度计划导入链路专用）。
// 背景：WebView2 壳内 <input type=file>.click() 不弹文件对话框，导入必须走
// GaeaPickFiles 系统对话框拿路径，再经本绑定取内容喂给 Go 解析器。
// 用户显式选择的文件视为用户意图；上限 64MB（进度计划文件远小于此，防误用）。
func (a *App) GaeaReadFileB64(path string) (string, error) {
	if strings.TrimSpace(path) == "" {
		return "", fmt.Errorf("路径为空")
	}
	info, err := os.Stat(path)
	if err != nil {
		return "", fmt.Errorf("文件不可读: %w", err)
	}
	if info.IsDir() {
		return "", fmt.Errorf("路径是目录: %s", path)
	}
	if info.Size() > 64<<20 {
		return "", fmt.Errorf("文件过大（上限 64MB）")
	}
	// 契约强制化（2026-09-19 审计）：仅允许读取本会话系统对话框选择过的文件。
	if !isPickedFile(path) {
		return "", fmt.Errorf("仅允许读取文件对话框选择的文件: %s", path)
	}
	f, err := os.Open(path)
	if err != nil {
		return "", fmt.Errorf("读取失败: %w", err)
	}
	defer func() { _ = f.Close() }()
	b, err := io.ReadAll(io.LimitReader(f, (64<<20)+1))
	if err != nil {
		return "", fmt.Errorf("读取失败: %w", err)
	}
	if len(b) > 64<<20 {
		return "", fmt.Errorf("文件过大（上限 64MB）")
	}
	return base64.StdEncoding.EncodeToString(b), nil
}

// GaeaSaveFileAs 弹出系统「另存为」对话框并把 base64 内容写入所选路径
// （v4.162 进度计划导出链路专用：WebView2 壳内 <a download> 下载不落盘）。
// 返回实际写入路径；用户取消返回空串。base64Data 为空时只选路径不写盘。
func (a *App) GaeaSaveFileAs(defaultName string, base64Data string) (string, error) {
	if a.ctx == nil {
		return "", fmt.Errorf("应用未就绪")
	}
	path, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		Title:           "保存文件",
		DefaultFilename: filepath.Base(defaultName),
	})
	if err != nil {
		return "", err
	}
	if path == "" {
		return "", nil // 用户取消
	}
	if base64Data == "" {
		return path, nil
	}
	b, err := base64.StdEncoding.DecodeString(base64Data)
	if err != nil {
		return "", fmt.Errorf("内容解码失败: %w", err)
	}
	if err := os.WriteFile(path, b, 0o644); err != nil {
		return "", fmt.Errorf("写入失败: %w", err)
	}
	return path, nil
}

// GaeaAttachmentDataURL 读取附件为 dataURL。
// 2026-09-19 审计 P1 收口：无约束任意路径读盘转 base64 → 限定可读根
// （工作区 + 数据根：剧照 portraits/绘梦资产/附件 uploads 均落在这两根内）
// + 32MB 上限（头像/资产/截图远小于此，防注入读大文件撑爆内存）。
func (a *App) GaeaAttachmentDataURL(path string) (string, error) {
	resolved := resolveAgainstWorkspace(path)
	if !a.withinReadRoots(resolved) {
		return "", fmt.Errorf("路径不在可读数据范围内（工作区/应用数据根）: %s", path)
	}
	b, err := os.ReadFile(resolved)
	if err != nil {
		return "", err
	}
	if len(b) > 32<<20 {
		return "", fmt.Errorf("文件过大（上限 32MB）: %s", path)
	}
	mime := "application/octet-stream"
	switch strings.ToLower(filepath.Ext(resolved)) {
	case ".png":
		mime = "image/png"
	case ".jpg", ".jpeg":
		mime = "image/jpeg"
	case ".gif":
		mime = "image/gif"
	case ".webp":
		mime = "image/webp"
	case ".pdf":
		mime = "application/pdf"
	case ".txt":
		mime = "text/plain"
	case ".md":
		mime = "text/markdown"
	}
	return "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(b), nil
}

// ── 工作区切换 / MCP / 更新 / 其他 ────────────────────────────────

// GaeaListWorkspaces 返回工作区列表（gaea 单工作区：当前工作空间）。
func (a *App) GaeaListWorkspaces() []WorkspaceView {
	slog.Info("GaeaListWorkspaces 被调用", "cwd", gaeaCwd())
	cwd := gaeaCwd()
	return []WorkspaceView{{Path: cwd, Name: filepath.Base(cwd), Current: true}}
}

// WorkspaceView 是工作区条目。
type WorkspaceView struct {
	Path    string `json:"path"`
	Name    string `json:"name"`
	Current bool   `json:"current"`
	// AdultLevel 书籍成人等级（仅图文工作空间填充，读 书籍信息.md 档位行；
	// 空=非图文或档位不可判。私密保护面据此分流，见 wenxue_privacy.go）。
	AdultLevel string `json:"adultLevel,omitempty"`
}

// GaeaPickWorkspace 弹出系统目录对话框选择/新建工作空间并切换。
// 用户取消或对话框失败返回空串（前端 no-op）。
func (a *App) GaeaPickWorkspace() string {
	slog.Info("GaeaPickWorkspace 被调用", "ctxNil", a.ctx == nil, "defaultDir", gaeaCwd())
	if a.ctx == nil {
		return ""
	}
	// 工作空间目录可能已被删除（配置残留）：此时传空默认目录，
	// 否则 Wails 的 OpenDirectoryDialog 会因 DefaultDirectory 不存在直接报错。
	defaultDir := gaeaCwd()
	if _, err := os.Stat(defaultDir); err != nil {
		slog.Warn("GaeaPickWorkspace 默认目录不存在，使用系统默认位置", "dir", defaultDir)
		defaultDir = ""
	}
	dir, err := runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{
		Title:            "选择工作空间（可在对话框内新建文件夹）",
		DefaultDirectory: defaultDir,
	})
	if err != nil {
		slog.Error("GaeaPickWorkspace 目录对话框失败", "error", err)
		return ""
	}
	slog.Info("GaeaPickWorkspace 对话框返回", "dir", dir, "cancel", dir == "")
	if dir == "" {
		return ""
	}
	return a.GaeaSwitchWorkspace(dir)
}

// GaeaSwitchWorkspace 切换并持久化工作空间；无效路径保持当前工作空间。
func (a *App) GaeaSwitchWorkspace(path string) string {
	if path == "" {
		return gaeaCwd()
	}
	abs, err := filepath.Abs(path)
	if err != nil {
		return gaeaCwd()
	}
	info, err := os.Stat(abs)
	if err != nil || !info.IsDir() {
		return gaeaCwd()
	}
	return a.switchWorkspace(abs)
}

// switchWorkspace 切换并持久化工作空间，随后重建办公引擎使会话目录生效。
func (a *App) switchWorkspace(abs string) string {
	ga.mu.Lock()
	defer ga.mu.Unlock()
	if err := a.persistWorkspaceLocked(abs); err != nil {
		slog.Error("保存工作空间失败", "error", err)
		return gaeaCwd()
	}
	// 记录最近工作区，供侧边栏「项目」分组聚合会话。
	gaeaConfig.TouchRecentWorkspace(abs)
	// 任务模板库安装到新工作区（幂等；失败只记日志，不阻塞切换）。
	if err := ensureTaskTemplateCommands(abs); err != nil {
		slog.Warn("新工作区任务模板安装失败", "error", err)
	}
	// 文件工作台监听与上传会话绑定旧根目录，切换成功后立即释放。
	a.closeWorkspaceWorkbench()
	// 重建办公引擎使会话目录跟随新工作空间。失败仅记日志（工作空间已持久化，
	// 下次启动生效），绝不让引擎重建问题阻塞工作空间切换。
	func() {
		defer func() {
			if r := recover(); r != nil {
				slog.Error("重建办公引擎 panic recovered（工作空间已切换）", "panic", r)
			}
		}()
		if err := a.gaeaRebuildLocked(); err != nil {
			slog.Error("重建办公引擎失败（工作空间已持久化）", "error", err)
		}
	}()
	return abs
}

// persistWorkspaceLocked 持久化工作空间路径到内存配置与用户配置文件。
// 调用方必须已持有 ga.mu。
func (a *App) persistWorkspaceLocked(abs string) error {
	if ga.cfg == nil {
		cfg, err := gaeaLoadConfig()
		if err != nil {
			return err
		}
		ga.cfg = cfg
	}
	ga.cfg.Workspace = abs
	// 与 gaeaLoadConfig 的加载期归一保持一致：沙箱写入根跟随工作空间。
	// 否则磁盘上会残留旧工作区的 workspace_root（运行期虽被覆盖，但配置
	// 文件自相矛盾，且重启前的重建会读到过期值）。
	ga.cfg.Sandbox.WorkspaceRoot = abs
	return gaeaConfig.Save(ga.cfg)
}

// GaeaAddMCPServer 添加 MCP 服务器（真实生效）。字段全量透传（历史上这里
// 丢过 Transport/Headers，导致远端服务器热加后被按 stdio 落盘——差距档案
// 刀2 顺修），超时字段 nil/0 走包默认。
func (a *App) GaeaAddMCPServer(input MCPServerInput) (int, error) {
	c := gaeaCtrl()
	if c == nil {
		return 0, errors.New("办公引擎未初始化")
	}
	entry := gaeaConfig.PluginEntry{
		Name:              input.Name,
		Type:              input.Transport,
		Command:           input.Command,
		Args:              input.Args,
		Env:               input.Env,
		URL:               input.URL,
		Headers:           input.Headers,
		StartupTimeoutSec: input.StartupTimeoutSec,
		ToolTimeoutSec:    input.ToolTimeoutSec,
	}
	return c.AddMCPServer(entry)
}

// MCPServerInput 是抽屉的添加服务器表单。
type MCPServerInput struct {
	Name              string            `json:"name"`
	Transport         string            `json:"transport"`
	Command           string            `json:"command"`
	Args              []string          `json:"args"`
	URL               string            `json:"url"`
	Env               map[string]string `json:"env"`
	Headers           map[string]string `json:"headers,omitempty"`
	StartupTimeoutSec *float64          `json:"startup_timeout_sec,omitempty"`
	ToolTimeoutSec    *float64          `json:"tool_timeout_sec,omitempty"`
}

// GaeaRemoveMCPServer 移除 MCP 服务器。
func (a *App) GaeaRemoveMCPServer(name string) error {
	if c := gaeaCtrl(); c != nil {
		_, err := c.RemoveMCPServer(name)
		return err
	}
	return nil
}

// GaeaRetryMCPServer 重连已配置的 MCP 服务器。
func (a *App) GaeaRetryMCPServer(name string) error {
	if c := gaeaCtrl(); c != nil {
		_, err := c.ConnectConfiguredMCPServer(name)
		return err
	}
	return nil
}

// GaeaSetMCPServerEnabled 启用/停用 MCP 服务器。
func (a *App) GaeaSetMCPServerEnabled(name string, enabled bool) error {
	c := gaeaCtrl()
	if c == nil {
		return nil
	}
	if enabled {
		_, err := c.ConnectConfiguredMCPServer(name)
		return err
	}
	c.DisconnectMCPServer(name)
	return nil
}

// GaeaCheckUpdate/GaeaApplyUpdate/GaeaOpenDownloadPage 更新由 gaea 自身管理。
func (a *App) GaeaCheckUpdate() (*UpdateInfo, error) { return nil, nil }
func (a *App) GaeaApplyUpdate() error {
	return errors.New("桌面版无自动更新机制，请从发布渠道获取新版本")
}
func (a *App) GaeaOpenDownloadPage() error {
	return errors.New("桌面版无自动更新机制，请从发布渠道获取新版本")
}

// UpdateInfo 是更新信息。
type UpdateInfo struct {
	Version string `json:"version"`
	Notes   string `json:"notes"`
}

// GaeaSaveWindowState 窗口状态由 gaea 主窗口管理。
func (a *App) GaeaSaveWindowState(state map[string]interface{}) error { return nil }

// GaeaFigureProbe 图件工具诊断探针（2026-11-29 工具级故障排障）：在真实壳
// 进程内跑「解释器解析 + diagram_gen 样例渲染」全链，返回逐候选探测结果与
// 渲染回执——真机走查/rpc 排障用（/api/rpc 反射直调，无需前端接线）。
// 只写系统临时目录，不触碰工作区。
func (a *App) GaeaFigureProbe(argsJson string) map[string]interface{} {
	out := map[string]interface{}{}
	py, pyErr := gaeaTool.ResolvePythonWithMatplotlibExported()
	out["python"] = py
	if pyErr != nil {
		out["resolve_error"] = pyErr.Error()
		out["candidates"] = gaeaTool.PythonDiagSnapshotExported()
		return out
	}
	out["candidates"] = gaeaTool.PythonDiagSnapshotExported()
	// v2：完全复刻 agent 调用形态——workDir=工作区、output=相对路径（含
	// diagram_gen 内部 resolveIn/MkdirAll 链）；落盘走工作区 .gaea/work/。
	tmp := filepath.Join(gaeaCwd(), ".gaea", "work", fmt.Sprintf("gaea_figure_probe_%d.png", time.Now().UnixNano()))
	tool := gaeaTool.NewDiagramGenForProbeWithWorkDir(gaeaCwd())
	args := []byte(argsJson)
	if len(strings.TrimSpace(argsJson)) == 0 {
		args, _ = json.Marshal(map[string]interface{}{
			"title": "探针", "kind": "flow",
			"nodes":  []map[string]string{{"id": "a", "label": "节点甲"}, {"id": "b", "label": "节点乙"}},
			"edges":  []map[string]string{{"from": "a", "to": "b"}},
			"output": ".gaea/work/gaea_figure_probe_agent.png",
		})
	}
	res, err := tool.Execute(context.Background(), args)
	out["execute_error"] = ""
	if err != nil {
		out["execute_error"] = err.Error()
	} else {
		out["execute_result"] = res
		if st, statErr := os.Stat(tmp); statErr == nil {
			out["output_bytes"] = st.Size()
		}
		_ = os.Remove(tmp)
	}
	return out
}

// GenuiEchartRenderResult echart_render 事件桥回传口（2026-12-03）：前端监听
// genui:echart:render 事件离屏渲染后，把 {id, dataUrl} 或 {id, error} 回填给
// 等待中的工具（echartbridge.Resolve；弃单竞态返回 ok=false 不算错）。
func (a *App) GenuiEchartRenderResult(argsJson string) map[string]interface{} {
	out := map[string]interface{}{"ok": false}
	var req struct {
		ID      string `json:"id"`
		DataURL string `json:"dataUrl"`
		Error   string `json:"error"`
	}
	if err := json.Unmarshal([]byte(argsJson), &req); err != nil {
		out["error"] = err.Error()
		return out
	}
	if req.ID == "" {
		out["error"] = "id 不能为空"
		return out
	}
	out["ok"] = echartbridge.Resolve(req.ID, req.DataURL, req.Error)
	return out
}
