package app

// managed_engine_catalog.go — 天璇 / Strata 的模型目录层（参照 Herdsman）。
//
// 外部引擎进程一次只服务一个模型，但模型中心需要完整目录：
// 每个档位都是一条模型记录，运行中的档位标 running，其余标 stopped。
// 这样「语言模型」页和「功能绑定」都能像 Herdsman 一样逐模型选择/启动，
// 而不是被 /v1/models 当前只返回一条所限制。

import (
	"path/filepath"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/modelengine"
)

func engineProfileByID(profiles []engineProfileOption, id string) (engineProfileOption, bool) {
	for _, p := range profiles {
		if p.ID == id {
			return p, true
		}
	}
	return engineProfileOption{}, false
}
func engineProfileJSON(profiles []engineProfileOption) []map[string]string {
	out := make([]map[string]string, 0, len(profiles))
	for _, p := range profiles {
		out = append(out, map[string]string{"id": p.ID, "label": p.Label})
	}
	return out
}

// engineProfileOption 外部本地引擎的档位目录条目（原 tianxuan_proc.go，
// 2026-11-05 天璇退役后迁此——strata/llama 目录层仍消费）。
type engineProfileOption struct {
	ID              string `json:"id"`
	Label           string `json:"label"`
	Config          string `json:"-"` // Strata 档位 JSON（llama/whirl 为空）
	ModelID         string `json:"-"` // 该档位实际服务的模型 id（目录/请求路由用）
	ModelDir        string `json:"-"` // llama/whirl 档位模型目录（相对统一模型根）
	ModelFile       string `json:"-"` // llama/whirl 档位 GGUF 文件名
	ModelsRoot      string `json:"-"` // llama 档位可选独立模型根（缺省=统一模型根）
	ChatTemplate    string `json:"-"` // llama 档位可选 chat template 文件
	SamplingArgs    string `json:"-"` // llama 档位服务端默认采样旗面（原样附加；空=用 llama-server 全局默认）
	Reasoning       string `json:"-"` // llama 档位 --reasoning 模式（off/auto/on；空=off，保持 qwen35 现役语义）
	ReasoningFormat string `json:"-"` // llama 档位 --reasoning-format（deepseek=思考入 message.reasoning_content；空=server auto）
	DraftModel      string `json:"-"` // llama 档位可选推测解码 draft/MTP GGUF
	SpecType        string `json:"-"` // llama 档位推测解码类型（如 draft-mtp）
	SpecDraftNMax   int    `json:"-"` // llama 档位单步最大 draft 数
	CtxSize         int    `json:"-"` // llama 档位上下文窗口
	MMProj          string `json:"-"` // whirl 档位可选 vision 编码器 GGUF（文件缺失时降级跳过）
}

// managedProfileMmprojPath 档位 vision 编码器（mmproj）文件路径：档位独立
// ModelsRoot 优先、统一模型根次之、历史 base 根回退（llama qwen35 双布局
// 兼容）；全部缺失=空串（纯文本档位，识图不得跟随）。whirl/llama 共用单副本文件。
func managedProfileMmprojPath(p engineProfileOption) string {
	if p.ModelsRoot != "" {
		if hit := managedProfileMmprojPathIn(p.ModelsRoot, "", p); hit != "" {
			return hit
		}
	}
	return managedProfileMmprojPathIn(voiceV2ModelsRoot, filepath.Join(voiceV2BaseRootDefault, "models"), p)
}

func managedProfileMmprojPathIn(root, legacyRoot string, p engineProfileOption) string {
	if p.MMProj == "" || p.ModelDir == "" {
		return ""
	}
	for _, base := range []string{root, legacyRoot} {
		if base == "" {
			continue
		}
		candidate := filepath.Join(base, p.ModelDir, p.MMProj)
		if voiceV2FileExists(candidate) {
			return candidate
		}
	}
	return ""
}

func managedCatalogModels(profiles []engineProfileOption, served []string, activeProfile string) []modelengine.ModelInfo {
	activeID := ""
	if len(served) > 0 {
		activeID = served[0]
	}
	out := make([]modelengine.ModelInfo, 0, len(profiles))
	for _, p := range profiles {
		id := p.ModelID
		status := "stopped"
		if p.ID == activeProfile {
			status = "running"
			if activeID != "" {
				id = activeID
			}
		}
		// 能力标注（2026-11-18 识图修复）：带 vision 编码器且文件在位的档位
		// 标 caps=vision——识图跟随链（visionChatFollowRoute）据此免把图喂给
		// 纯文本 llama-server；文件缺失（被删/换布局）即降级，自我愈合。
		var caps []string
		if managedProfileMmprojPath(p) != "" {
			caps = []string{"vision"}
		}
		out = append(out, modelengine.ModelInfo{
			ID:     id,
			Name:   p.Label,
			Kind:   "llm",
			Status: status,
			Caps:   caps,
		})
	}
	return out
}

// syncManagedEngineCatalog 把完整档位目录写入引擎模型列表；只改 Models，
// 不改 DefaultModel（启动引擎不等于替用户绑定模型）。目录清空（如 2026-12-04
// Qwen3.8 退役）时把模型列表刷成空，防模型中心继续显示退役档位的残留。
func (c *core) syncManagedEngineCatalog(engineID string, profiles []engineProfileOption, served []string, activeProfile string) {
	if c == nil || c.engineMgr == nil {
		return
	}
	if len(profiles) == 0 {
		enabled := true
		if eng, ok := c.engineMgr.GetEngine(engineID); ok {
			enabled = eng.Enabled
		}
		_ = c.engineMgr.SaveEngine(modelengine.EngineConfig{
			ID:      engineID,
			Enabled: enabled,
			Models:  []modelengine.ModelInfo{},
		})
		return
	}
	enabled := true
	if eng, ok := c.engineMgr.GetEngine(engineID); ok {
		enabled = eng.Enabled
	}
	_ = c.engineMgr.SaveEngine(modelengine.EngineConfig{
		ID:      engineID,
		Enabled: enabled,
		Models:  managedCatalogModels(profiles, served, activeProfile),
	})
}

// managedEngineSpec 返回引擎的档位目录与当前 /v1/models 探活结果。
func managedEngineSpec(engineID string) ([]engineProfileOption, []string, bool) {
	switch engineID {
	case "strata":
		served, ok := strataProbe()
		return strataProfiles, served, ok
	case "llama":
		served, ok := llamaProbe()
		return llamaProfiles, served, ok
	case "whirl":
		served, ok := whirlProbe()
		return whirlProfiles, served, ok
	}
	return nil, nil, false
}

func managedEngineProfileFromModels(engineID string, served []string) string {
	switch engineID {
	case "strata":
		return strataProfileFromModels(served)
	case "llama":
		return llamaProfileFromModels(served)
	case "whirl":
		return whirlProfileFromModels(served)
	}
	return ""
}

// managedProfileForModel 按模型 id（实际 served id 或档位 id）找档位。
func managedProfileForModel(profiles []engineProfileOption, model string) (engineProfileOption, bool) {
	model = strings.TrimSpace(model)
	if model == "" {
		return engineProfileOption{}, false
	}
	for _, p := range profiles {
		if p.ID == model || strings.EqualFold(p.ModelID, model) {
			return p, true
		}
	}
	return engineProfileOption{}, false
}

func managedEngineStatus(engineID string, connected bool, modelCount int, latencyMs int64, errMsg string) modelengine.EngineStatus {
	return modelengine.EngineStatus{
		ID:          engineID,
		Connected:   connected,
		ModelCount:  modelCount,
		Error:       errMsg,
		LastChecked: time.Now().Format("2006-01-02 15:04:05"),
		LatencyMs:   latencyMs,
	}
}

func (c *core) markManagedEngineStopped(engineID string, profiles []engineProfileOption) {
	c.syncManagedEngineCatalog(engineID, profiles, nil, "")
	if c.engineMgr != nil {
		c.engineMgr.SetStatus(engineID, managedEngineStatus(engineID, false, 0, 0, "引擎未运行"))
	}
}

// App 级包装：单元测试里的 &App{} 可能没有 core，promoted method 直接调用
// 会在空指针上解引用；探活/状态方法必须能在这种零值 App 上安全运行。
func (a *App) syncManagedCatalog(engineID string, profiles []engineProfileOption, served []string, activeProfile string) {
	if a == nil || a.core == nil {
		return
	}
	a.core.syncManagedEngineCatalog(engineID, profiles, served, activeProfile)
}

func (a *App) markManagedCatalogStopped(engineID string, profiles []engineProfileOption) {
	if a == nil || a.core == nil {
		return
	}
	a.core.markManagedEngineStopped(engineID, profiles)
}
