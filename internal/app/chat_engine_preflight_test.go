package app

import (
	"errors"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/config"
	"github.com/gaea/gaea/internal/gaea/genui"
	"github.com/gaea/gaea/internal/modelengine"
)

func newChatEnginePreflightTestApp(t *testing.T, boundModel string) *App {
	t.Helper()
	home := t.TempDir()
	t.Setenv("USERPROFILE", home)
	t.Setenv("HOME", home)

	c := &core{
		cfg:       &config.Config{Model: "grok-4.7"},
		engineMgr: modelengine.NewManager("", ""),
	}
	if err := c.engineMgr.SaveEngine(modelengine.EngineConfig{
		ID:           "llama",
		Enabled:      true,
		DefaultModel: "qwen35",
		Models:       []modelengine.ModelInfo{{ID: "qwen35", Kind: "llm"}},
	}); err != nil {
		t.Fatalf("SaveEngine(llama): %v", err)
	}
	if err := c.engineMgr.SaveEngine(modelengine.EngineConfig{
		ID:           "xai",
		Enabled:      true,
		DefaultModel: "grok-4.7",
		Models:       []modelengine.ModelInfo{{ID: "grok-4.7", Kind: "llm"}},
	}); err != nil {
		t.Fatalf("SaveEngine(xai): %v", err)
	}
	c.cfg.SetFeatureModel("chat", "llama", boundModel)
	c.cfg.SetFeatureModelEnabled("chat", true)
	return &App{core: c}
}

func TestResolveChatModelRouteStartsBoundEngineAndNormalizesLlamaModel(t *testing.T) {
	stale := `C:\AI\gaea-voice-v2\models\Qwen3.6-35B-A3B-Uncensored-HauhauCS-Aggressive-Q4_K_P-MTP-r2.gguf`
	a := newChatEnginePreflightTestApp(t, stale)
	original := ensureChatBindingEngineFn
	t.Cleanup(func() { ensureChatBindingEngineFn = original })

	var ensuredEngine, ensuredModel string
	ensureChatBindingEngineFn = func(_ *App, engineID, model string) error {
		ensuredEngine, ensuredModel = engineID, model
		return nil
	}

	engine, model, source, err := a.resolveChatModelRoute()
	if err != nil {
		t.Fatalf("resolveChatModelRoute: %v", err)
	}
	if engine != "llama" || model != "qwen35" || source != "feature" {
		t.Fatalf("route = (%q,%q,%q), want (llama,qwen35,feature)", engine, model, source)
	}
	if ensuredEngine != "llama" || ensuredModel != "qwen35" {
		t.Fatalf("ensure call = (%q,%q), want (llama,qwen35)", ensuredEngine, ensuredModel)
	}
	if _, got := a.cfg.GetFeatureModel("chat"); got != "qwen35" {
		t.Fatalf("normalized binding = %q, want qwen35", got)
	}
}

func TestResolveChatModelRouteNormalizesLlamaPath(t *testing.T) {
	// gemma 档 2026-12-04 退役后，stale 路径 fixture 改用 qwen4 分片（同测
	// 「GGUF 绝对路径归一到稳定档位 id 并持久化」行为）。
	stale := `C:\AI\models\` + qwen4ModelDir + `\` + qwen4ModelFile
	a := newChatEnginePreflightTestApp(t, stale)
	original := ensureChatBindingEngineFn
	t.Cleanup(func() { ensureChatBindingEngineFn = original })

	var ensuredModel string
	ensureChatBindingEngineFn = func(_ *App, _, model string) error {
		ensuredModel = model
		return nil
	}

	engine, model, source, err := a.resolveChatModelRoute()
	if err != nil {
		t.Fatalf("resolveChatModelRoute: %v", err)
	}
	if engine != "llama" || model != "qwen4_35b_a3b" || source != "feature" {
		t.Fatalf("route = (%q,%q,%q), want (llama,qwen4_35b_a3b,feature)", engine, model, source)
	}
	if ensuredModel != "qwen4_35b_a3b" {
		t.Fatalf("ensure model = %q, want qwen4_35b_a3b", ensuredModel)
	}
	if _, got := a.cfg.GetFeatureModel("chat"); got != "qwen4_35b_a3b" {
		t.Fatalf("normalized binding = %q, want qwen4_35b_a3b", got)
	}
}

func TestResolveChatModelRouteFailsInsteadOfGlobalFallbackWhenBoundEngineCannotStart(t *testing.T) {
	a := newChatEnginePreflightTestApp(t, "qwen35")
	original := ensureChatBindingEngineFn
	t.Cleanup(func() { ensureChatBindingEngineFn = original })
	ensureChatBindingEngineFn = func(_ *App, _, _ string) error {
		return errors.New("35B 300s 未就绪")
	}

	_, _, _, err := a.resolveChatModelRoute()
	if err == nil {
		t.Fatal("绑定引擎启动失败时应返回错误")
	}
	if !strings.Contains(err.Error(), "聊天绑定的模型 llama/qwen35 未能启动") {
		t.Fatalf("error = %q, want bound-engine context", err)
	}
	if strings.Contains(err.Error(), "xai") {
		t.Fatalf("不得静默回退全局 xAI: %q", err)
	}
}

func TestEnsureChatBindingEngine_StrataColdStartRequiresExplicitStart(t *testing.T) {
	a := &App{core: &core{cfg: &config.Config{}}}
	original := strataPreflightProbe
	t.Cleanup(func() { strataPreflightProbe = original })
	strataPreflightProbe = func() ([]string, bool) { return nil, false }
	// 2026-12-04 Qwen3.8 模型退役后档位目录清空（strataProfiles=[]），「不在
	// 档位目录」守卫会先于冷启动守卫触发。夹具自播种 qwen38fn_flash 档位
	// （strataServeConfigs 保留的注册表契约名），本测钉的是冷启动守卫本身。
	originalProfiles := strataProfiles
	t.Cleanup(func() { strataProfiles = originalProfiles })
	strataProfiles = []engineProfileOption{
		{ID: "qwen38fn_flash", Label: "Qwen3.8 Flash Next", ModelID: "qwen38fn_flash"},
	}

	err := a.ensureChatBindingEngine("strata", "qwen38fn_flash")
	if err == nil || !strings.Contains(err.Error(), "已禁用请求内热启动") {
		t.Fatalf("err = %v, want explicit cold-start guidance", err)
	}
}

func TestChatPlainSystemPromptDeclaresGaeaIdentity(t *testing.T) {
	if !strings.Contains(chatPlainSystemPrompt, "Gaea 桌面 AI 助手") {
		t.Fatalf("chatPlainSystemPrompt 缺少 Gaea 身份: %q", chatPlainSystemPrompt)
	}
	if !strings.Contains(chatPlainSystemPrompt, "不要把自己说成 xAI") {
		t.Fatalf("chatPlainSystemPrompt 缺少厂商身份约束: %q", chatPlainSystemPrompt)
	}
}

// TestChatPlainSystemPromptPantheonPins 钉死 2026-11-19 众神殿
// pan_1795007052552 原则迁移新增的四段：事实三分、不猜工具名、搜索隐私、
// 范围划界（正式交付物归办公板块）。改提示词不得静默丢段。
func TestChatPlainSystemPromptPantheonPins(t *testing.T) {
	pins := []string{
		"严格区分检索结果、已有知识与推断",
		"不猜未显示的工具名",
		"搜索词不携带用户隐私",
		"属于办公板块",
	}
	for _, pin := range pins {
		if !strings.Contains(chatPlainSystemPrompt, pin) {
			t.Fatalf("chatPlainSystemPrompt 缺少众神殿迁移段 %q: %q", pin, chatPlainSystemPrompt)
		}
	}
	if !strings.Contains(chatPlainSystemPrompt, genui.ChatRule) {
		t.Fatalf("chatPlainSystemPrompt 缺少 genui.ChatRule（交付规则须装配层单源追加）")
	}
}
