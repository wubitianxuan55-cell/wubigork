package pantheon

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// 席位卡显示实际大模型：CLI 席探针期静态探源（2026-12-07 用户令「四个都要
// 显示」）。fixture 按本机真实文件形态（键名/层级逐字一致），防上游改结构
// 时解析静默漂移。

func TestCodexConfiguredModelReadsTopLevelModel(t *testing.T) {
	home := t.TempDir()
	dir := filepath.Join(home, ".codex")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	// 2026-12-07 本机 config.toml 实形：顶层 model 在最前，后随 model_ 兄弟键
	// 与 section。
	toml := "model = \"deepseek-flash\"\n" +
		"model_provider = \"deepseek\"\n" +
		"model_reasoning_effort = \"max\"\n" +
		"web_search = \"live\"\n" +
		"\n" +
		"sandbox_mode = \"danger-full-access\"\n" +
		"\n" +
		"[model_providers.deepseek]\n" +
		"model = \"should-not-win\"\n"
	if err := os.WriteFile(filepath.Join(dir, "config.toml"), []byte(toml), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := codexConfiguredModel(home); got != "deepseek-flash" {
		t.Fatalf("codex model = %q, want deepseek-flash", got)
	}
	// 无配置文件 → 留空（席位卡不显示），不猜。
	if got := codexConfiguredModel(t.TempDir()); got != "" {
		t.Fatalf("missing config must yield empty, got %q", got)
	}
}

func TestZcodeDefaultModelFollowsResolutionChain(t *testing.T) {
	home := t.TempDir()
	v2 := filepath.Join(home, ".zcode", "v2")
	if err := os.MkdirAll(v2, 0o755); err != nil {
		t.Fatal(err)
	}
	// 个人配置：providerOrder 首位 zai-api（无个人模型表→落内置目录）；
	// 第二位自定义 UUID 条目带 personalModelIds（验证个人表优先）。
	personal := `{"schemaVersion":1,"config":{"providerOrder":["zai-api","uuid-custom"],
	  "providerConfigRules":{"providerRules":[
	    {"providerId":"zai-api","templateId":"zai-api","config":{"group":"standard-personal","access":{"type":"api-key"}}},
	    {"providerId":"uuid-custom","config":{"personalModelIds":["GLM-Air","GLM-B"]}}]}}}`
	if err := os.WriteFile(filepath.Join(v2, "provider_config.json"), []byte(personal), 0o644); err != nil {
		t.Fatal(err)
	}
	runtimeDir := filepath.Join(v2, "runtime", "provider", "windows-x86_64", "4.1.2", "endpoint-abc")
	if err := os.MkdirAll(runtimeDir, 0o755); err != nil {
		t.Fatal(err)
	}
	// 2026-12-07 真实 zcode-builtin.json 形态：templateRules[].templateId +
	// config.builtinModelIds。
	builtin := `{"schemaVersion":1,"revision":7,"config":{"providerConfigRules":{"templateRules":[
	  {"templateId":"zai-api","templateNameMap":{},"config":{"api":{"type":"anthropic-messages","baseUrl":"https://api.z.ai/api/anthropic"},"builtinModelIds":["GLM-5.4","GLM-5.3","GLM-5.3-Flash"]}},
	  {"templateId":"bigmodel-api","config":{"builtinModelIds":["OTHER-1"]}}]}}}`
	if err := os.WriteFile(filepath.Join(runtimeDir, "zcode-builtin.json"), []byte(builtin), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := zcodeDefaultModel(home); got != "GLM-5.4" {
		t.Fatalf("zcode default model = %q, want GLM-5.4", got)
	}

	// 个人模型表优先于内置目录：providerOrder 首位换成带 personalModelIds 的
	// 自定义条目。
	switched := `{"schemaVersion":1,"config":{"providerOrder":["uuid-custom"],
	  "providerConfigRules":{"providerRules":[
	    {"providerId":"uuid-custom","config":{"personalModelIds":["GLM-Air","GLM-B"]}}]}}}`
	if err := os.WriteFile(filepath.Join(v2, "provider_config.json"), []byte(switched), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := zcodeDefaultModel(home); got != "GLM-Air" {
		t.Fatalf("personal model table must win, got %q", got)
	}

	// 无个人表时两个 runtime 版本并存取最新一份（下发递进的常态）。
	newerDir := filepath.Join(v2, "runtime", "provider", "windows-x86_64", "4.2.0", "endpoint-xyz")
	if err := os.MkdirAll(newerDir, 0o755); err != nil {
		t.Fatal(err)
	}
	newer := `{"schemaVersion":1,"config":{"providerConfigRules":{"templateRules":[
	  {"templateId":"zai-api","config":{"builtinModelIds":["GLM-5.5","GLM-5.4"]}}]}}}`
	if err := os.WriteFile(filepath.Join(newerDir, "zcode-builtin.json"), []byte(newer), 0o644); err != nil {
		t.Fatal(err)
	}
	future := time.Now().Add(time.Hour)
	if err := os.Chtimes(filepath.Join(newerDir, "zcode-builtin.json"), future, future); err != nil {
		t.Fatal(err)
	}
	restored := `{"schemaVersion":1,"config":{"providerOrder":["zai-api"],
	  "providerConfigRules":{"providerRules":[
	    {"providerId":"zai-api","config":{"group":"standard-personal"}}]}}}`
	if err := os.WriteFile(filepath.Join(v2, "provider_config.json"), []byte(restored), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := zcodeDefaultModel(home); got != "GLM-5.5" {
		t.Fatalf("newest runtime builtin must win, got %q", got)
	}

	// 全链缺失 → 留空。
	if got := zcodeDefaultModel(t.TempDir()); got != "" {
		t.Fatalf("missing chain must yield empty, got %q", got)
	}
}

func TestDeriveZcodeBuiltinOverridePinsSeatModel(t *testing.T) {
	home := t.TempDir()
	v2 := filepath.Join(home, ".zcode", "v2")
	if err := os.MkdirAll(v2, 0o755); err != nil {
		t.Fatal(err)
	}
	personal := `{"schemaVersion":1,"config":{"providerOrder":["zai-api"],
	  "providerConfigRules":{"providerRules":[]}}}`
	if err := os.WriteFile(filepath.Join(v2, "provider_config.json"), []byte(personal), 0o644); err != nil {
		t.Fatal(err)
	}
	runtimeDir := filepath.Join(v2, "runtime", "provider", "windows-x86_64", "4.1.2", "endpoint-abc")
	if err := os.MkdirAll(runtimeDir, 0o755); err != nil {
		t.Fatal(err)
	}
	// 真实形态 + 一个未建模字段：map 往返不得丢（目录里有账号模板/能力正则
	// 等大量未建模键，类型化 Unmarshal 会静默清掉它们）。
	builtin := `{"schemaVersion":1,"revision":7,"config":{"accountTemplates":["keep-me"],
	  "providerConfigRules":{"templateRules":[
	    {"templateId":"bigmodel-api","config":{"builtinModelIds":["OTHER-1"]}},
	    {"templateId":"zai-api","config":{"api":{"type":"anthropic-messages","baseUrl":"https://api.z.ai/api/anthropic"},"builtinModelIds":["GLM-5.4","GLM-5.3-Flash","GLM-5.3"]}}]}}}`
	if err := os.WriteFile(filepath.Join(runtimeDir, "zcode-builtin.json"), []byte(builtin), 0o644); err != nil {
		t.Fatal(err)
	}
	derived, ok := deriveZcodeBuiltinOverride(home)
	if !ok {
		t.Fatal("override must derive when catalog carries the seat model")
	}
	var doc map[string]interface{}
	if err := json.Unmarshal(derived, &doc); err != nil {
		t.Fatal(err)
	}
	cfg := doc["config"].(map[string]interface{})
	if got := cfg["accountTemplates"].([]interface{})[0]; got != "keep-me" {
		t.Fatalf("unmodeled field lost in round-trip: %v", got)
	}
	rules := cfg["providerConfigRules"].(map[string]interface{})
	templateRules := rules["templateRules"].([]interface{})
	var ids []interface{}
	for _, item := range templateRules {
		rule := item.(map[string]interface{})
		if rule["templateId"] == "zai-api" {
			ids = rule["config"].(map[string]interface{})["builtinModelIds"].([]interface{})
		}
	}
	if len(ids) != 3 || ids[0] != zcodeSeatModelOverride || ids[1] != "GLM-5.4" {
		t.Fatalf("seat model must move to front, got %v", ids)
	}

	// 目录里没有席位模型 → 不硬塞（塞了也被 CLI 无视）。
	builtin2 := `{"config":{"providerConfigRules":{"templateRules":[
	  {"templateId":"zai-api","config":{"builtinModelIds":["GLM-5.4","GLM-5.3"]}}]}}}`
	if err := os.WriteFile(filepath.Join(runtimeDir, "zcode-builtin.json"), []byte(builtin2), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, ok := deriveZcodeBuiltinOverride(home); ok {
		t.Fatal("catalog without the seat model must refuse to derive")
	}

	// 个人配置缺失 → 派生失败。
	if _, ok := deriveZcodeBuiltinOverride(t.TempDir()); ok {
		t.Fatal("missing personal config must fail derivation")
	}
}

// dshSeatModel 锚上游部署缺省目录首项（llm-deepseek DEFAULT_MODELS[0]，
// 2026-12-07 会话档实证）。投影器不吐模型事件，gaea 侧无法自动解析——上游
// 改目录首项时此锁立红提示人工重锚。
func TestDshSeatModelAnchorsUpstreamDefault(t *testing.T) {
	if dshSeatModel != "deepseek-flash" {
		t.Fatalf("dsh seat model = %q, want deepseek-flash (upstream DEFAULT_MODELS[0])", dshSeatModel)
	}
}
