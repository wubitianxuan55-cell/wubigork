package app

import (
	"context"
	"errors"
	"fmt"
	"strings"

	gaeaProvider "github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/provider/bridge"
	"github.com/gaea/gaea/internal/modelengine"
	"github.com/gaea/gaea/internal/pantheon"
)

// pantheon_grok.go：众神殿 Gaea 模型席位后端（2026-10-29 用户拍板加入模型
// 席；2026-12-07 用户令席位外显更名 gaea——该席的本体是 Gaea 本机
// AgentRunner，后端模型随 xai 引擎配置，不再冒名 Grok；文件名与内部标识符
// 沿用 grok=xAI 模型域，不做全量重命名）。它不是裸 xAI 补全：以 Gaea 已配
// 置的 xAI 模型驱动办公 AgentRunner，复用工作区只读文件、搜索、知识与日程
// 工具；鉴权仍走模型中心，pantheon 包只接收文本增量与工具轨迹。

// pantheonGrokSeat 是独立小类型而非 pantheonState 方法：App 按指针嵌入子结构，
// 挂在 pantheonState 上的导出方法会被提升进 App 方法集（绑定面守卫立红），
// 这两个后端方法不是 Wails 绑定。
type pantheonGrokSeat struct {
	app *App
}

var _ pantheon.GrokToolStreamingBackend = (*pantheonGrokSeat)(nil)

// GrokHistoryBackend 刻意不实现（2026-11-07 实弹证伪 pan_1794058438005：
// Seed 历史后模型跑 12 步全工具循环零陈词×3）。grok 走宿主全量窗口内联
// （historyFullWindow）——往轮全文在提示词里，行为与单发提示词同构、可预期。
// seam 留给未来实测健康的引擎 opt-in。

// ProbeGrok 返回 Gaea 席位可用性（只读内存：引擎表 + 离线开关，无网络 IO）。
// 可用条件：xai 引擎存在、启用、非离线模式、有 Key，且能解析出一个 grok
// 对话模型。Model 字段放解析出的模型名（2026-12-07 起 Version 只承载
// harness 版本，模型名单列），前端席位卡直接可见。
func (s *pantheonGrokSeat) ProbeGrok(_ context.Context) pantheon.AgentStatus {
	status := pantheon.AgentStatus{
		ID: "gaea", Name: "Gaea", Kind: "Gaea 智能体（本机）",
		Capabilities: []string{
			"multi-round-discussion",
			"collaborative-synthesis",
			"gaea-model",
			"gaea-office-tools",
			"read-only-tools",
			"tool-trajectory",
			"streaming",
			"shared-image-summary",
			"image-path-tools",
		},
	}
	a := s.app
	if a == nil || a.core == nil || a.engineMgr == nil {
		status.Reason = "引擎管理器未就绪"
		return status
	}
	if a.cfg != nil && a.cfg.GetOfflineMode() {
		status.Reason = "离线模式下云端模型席位不可用"
		return status
	}
	eng, ok := a.engineMgr.GetEngine("xai")
	if !ok {
		status.Reason = "未配置 xAI 引擎"
		return status
	}
	if !eng.Enabled {
		status.Reason = "xAI 引擎已停用"
		return status
	}
	if strings.TrimSpace(a.engineMgr.EngineAPIKey("xai")) == "" {
		status.Reason = "xAI 引擎未配置 API Key"
		return status
	}
	model, ok := grokChatModel(eng)
	if !ok {
		status.Reason = "xAI 引擎下未找到 grok 对话模型"
		return status
	}
	status.Available = true
	status.Model = model
	return status
}

// CallGrok 完成一次只读议事调用。它保留给旧适配器路径，实际同样经过
// Gaea 办公 AgentRunner，不再直接裸调模型。
func (s *pantheonGrokSeat) CallGrok(ctx context.Context, prompt string) (string, error) {
	text, _, err := s.StreamGrokWithTools(ctx, prompt, gaeaCwd(), nil, nil, nil)
	return text, err
}

func (s *pantheonGrokSeat) StreamGrok(ctx context.Context, prompt string, emit func(string)) (string, *pantheon.SeatUsage, error) {
	return s.StreamGrokWithTools(ctx, prompt, gaeaCwd(), nil, emit, nil)
}

// StreamGrokWithTools runs Grok through a fresh Gaea office AgentRunner with a
// workspace-bound, explicitly read-only tool registry. This keeps Pantheon
// isolated from the interactive office session while giving Grok the same
// document, search and domain tools available in the office board.
func (s *pantheonGrokSeat) StreamGrokWithTools(
	ctx context.Context,
	prompt string,
	workspace string,
	readPaths []string,
	emit func(string),
	onTool func(pantheon.ToolTrace),
) (string, *pantheon.SeatUsage, error) {
	return s.streamGrokAgent(ctx, prompt, workspace, readPaths, emit, onTool)
}

func (s *pantheonGrokSeat) streamGrokAgent(
	ctx context.Context,
	prompt string,
	workspace string,
	readPaths []string,
	emit func(string),
	onTool func(pantheon.ToolTrace),
) (string, *pantheon.SeatUsage, error) {
	a := s.app
	if a == nil || a.core == nil || a.engineMgr == nil {
		return "", nil, errors.New("引擎管理器未就绪")
	}
	if a.cfg != nil && a.cfg.GetOfflineMode() {
		return "", nil, errors.New("离线模式下云端模型席位不可用")
	}
	eng, ok := a.engineMgr.GetEngine("xai")
	if !ok || !eng.Enabled {
		return "", nil, errors.New("xAI 引擎不可用")
	}
	model, ok := grokChatModel(eng)
	if !ok {
		return "", nil, errors.New("xAI 引擎下未找到 grok 对话模型")
	}
	bridge.SetClient(a.clientRef())
	prov, err := gaeaProvider.NewLLM(gaeaProvider.LLMKindWubigrok, gaeaProvider.Config{
		Name:   "pantheon-grok",
		Model:  model,
		Engine: "xai",
		Extra:  map[string]any{"feature": "pantheon"},
	})
	if err != nil {
		return "", nil, err
	}
	workspace = strings.TrimSpace(workspace)
	if workspace == "" {
		workspace = gaeaCwd()
	}
	reg := s.officeToolRegistry(workspace)
	if reg.Len() == 0 {
		return "", nil, fmt.Errorf("Gaea 席位办公工具注册表为空")
	}
	text, usage, err := runPantheonGrokAgent(ctx, prov, reg, workspace, prompt, readPaths, emit, onTool)
	if usage != nil && usage.ModelID == "" {
		// 模型席不经 CLI 流解析管道，模型名由宿主在调用点盖章（与 CLI 席
		// 流内 modelId 同字段，前端席位卡同一路显示）。
		usage.ModelID = model
	}
	return text, usage, err
}

// grokChatModel 解析 xai 引擎上的对话模型：默认模型优先（用户在模型中心选
// 的对话主力），默认为空或是画图/语音/视频档时取模型表首个 Kind=llm 条目。
// 实弹（2026-10-29 本机 engines.json）：grok-imagine-video 被目录判成 llm，
// 故额外按名字排除 imagine/tts 档。xai 引擎的对话模型即 grok 家族，不硬编
// 码具体型号名。
func grokChatModel(eng *modelengine.EngineConfig) (string, bool) {
	if m := strings.TrimSpace(eng.DefaultModel); m != "" && isGrokChatModel(m) {
		return m, true
	}
	for _, m := range eng.Models {
		if strings.TrimSpace(m.ID) != "" && m.Kind == "llm" && isGrokChatModel(m.ID) {
			return m.ID, true
		}
	}
	return "", false
}

// isGrokChatModel 名字级防御：排除画图/语音/视频生成档（这些不该主持议事）。
func isGrokChatModel(modelID string) bool {
	if modelengine.ClassifyModelByName(modelID) != "llm" {
		return false
	}
	lower := strings.ToLower(modelID)
	return !strings.Contains(lower, "imagine") && !strings.Contains(lower, "tts")
}
