package portraitgen

import (
	"os"
	"path/filepath"
	"testing"
)

// TestConfigFromStore 锁定模型中心绑定文件格式：config.json 的 image 能力
// （engine+model）+ engines.json 的引擎地址 → ConfigFromStore 组装。
func TestConfigFromStore(t *testing.T) {
	dir := t.TempDir()
	write := func(name, body string) {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(body), 0o644); err != nil {
			t.Fatalf("write %s: %v", name, err)
		}
	}
	write("config.json", `{"version":1,"capabilities":{"image":{"engine":"herdsman","model":"zimage-turbo"},"vision":{}}}`)
	write("engines.json", `{"version":1,"order":["herdsman"],"engines":{"herdsman":{"baseUrl":"http://127.0.0.1:9099/v1","enabled":true}}}`)

	cfg, ok := ConfigFromStore(dir)
	if !ok {
		t.Fatal("ConfigFromStore returned ok=false for a valid store")
	}
	if cfg.Backend != BackendHerdsman || cfg.BaseURL != "http://127.0.0.1:9099/v1" || cfg.Model != "zimage-turbo" {
		t.Fatalf("unexpected config: %+v", cfg)
	}
}

// TestConfigFromStoreFallback 目录里没绑定（engine 空）→ ok=false，调用方回落
// 本机 Herdsman 默认。
func TestConfigFromStoreFallback(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "config.json"), []byte(`{"version":1,"capabilities":{"image":{}}}`), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	if _, ok := ConfigFromStore(dir); ok {
		t.Fatal("expected ok=false when no image binding exists")
	}
	if _, ok := ConfigFromStore(filepath.Join(dir, "missing")); ok {
		t.Fatal("expected ok=false for missing dir")
	}
}

// TestConfigFromEnvDefaults 环境变量全缺且无绑定文件 → 默认本机 Herdsman
// + zimage-turbo（V4 剧照链口径不变）。
func TestConfigFromEnvDefaults(t *testing.T) {
	t.Setenv("GAEA_MODEL_HOME", filepath.Join(t.TempDir(), "nope"))
	cfg := ConfigFromEnv()
	if cfg.Backend != BackendHerdsman || cfg.BaseURL != "http://127.0.0.1:8080/v1" || cfg.Model != "zimage-turbo" {
		t.Fatalf("unexpected default config: %+v", cfg)
	}
}

// TestConfigFromEnvOverrides 显式环境变量优先于绑定文件（逃生口口径）。
func TestConfigFromEnvOverrides(t *testing.T) {
	t.Setenv("GAEA_PORTRAIT_BACKEND", "xai")
	cfg := ConfigFromEnv()
	if cfg.Backend != BackendXAI || cfg.BaseURL != "https://api.x.ai/v1" || cfg.Model != "grok-imagine-image-quality" {
		t.Fatalf("unexpected override config: %+v", cfg)
	}
}
