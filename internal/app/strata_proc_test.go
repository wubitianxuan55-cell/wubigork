package app

// strata_proc_test.go — Strata 引擎生命周期测试。只测零副作用面：探活解析、
// 外部项目路径与启动命令契约（httptest / 纯函数注入，不碰真实 8091、不拉模型）。

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/config"
)

func TestStrataProbeAt_ParsesServedModels(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/models" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"data":[{"id":"qwen3.6-35b-a3b-uncensored-q4_k_p","status":{"value":"loaded"}}]}`))
	}))
	defer srv.Close()

	served, ok := strataProbeAt(srv.URL + "/v1")
	if !ok {
		t.Fatal("expected probe ok on 200")
	}
	if len(served) != 1 || served[0] != "qwen3.6-35b-a3b-uncensored-q4_k_p" {
		t.Fatalf("unexpected served models: %v", served)
	}
}

func TestStrataProbeAt_NotOK(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.NotFound(w, r)
	}))
	defer srv.Close()
	if _, ok := strataProbeAt(srv.URL + "/v1"); ok {
		t.Fatal("expected probe not-ok on 404")
	}
}

func TestStrataEngineStatus_Shape(t *testing.T) {
	a := &App{}
	st := a.StrataEngineStatus()
	if _, ok := st["running"]; !ok {
		t.Fatalf("status missing running key: %v", st)
	}
	if st["port"] != strataPort {
		t.Fatalf("unexpected port: %v", st["port"])
	}
	if st["project"] != config.DefaultStrataPath {
		t.Fatalf("unexpected project: %v", st["project"])
	}
	// 2026-12-04 Qwen3.8 退役：目录空、无默认档
	if st["default_profile"] != "" {
		t.Fatalf("unexpected default profile: %v", st["default_profile"])
	}
	if st["auto_start"] != false || st["keep_resident"] != true || st["cold_start_seconds"] != strataColdStartSeconds {
		t.Fatalf("cold-start lifecycle payload = %#v", st)
	}
	profiles, ok := st["profiles"].([]map[string]string)
	if !ok || len(profiles) != len(strataProfiles) {
		t.Fatalf("profiles payload = %#v", st["profiles"])
	}
}

// TestStrataEngineStartRejectsRetiredProfile 锁退役闸：档位目录空后，任何
// profile（含退役的 qwen38fn_flash）在探活/端口检查之前即确定性拒绝。
func TestStrataEngineStartRejectsRetiredProfile(t *testing.T) {
	a := &App{}
	got := a.StrataEngineStart("qwen38fn_flash")
	if started, _ := got["started"].(bool); started {
		t.Fatalf("退役档位不应启动: %#v", got)
	}
	if got["reason"] != "unknown-or-retired-profile" {
		t.Fatalf("reason = %#v, want unknown-or-retired-profile", got["reason"])
	}
	if _, ok := got["profiles"].([]map[string]string); !ok {
		t.Fatalf("profiles payload missing: %#v", got)
	}
}

func TestStrataQwenKeepResident(t *testing.T) {
	original := strataPreflightProbe
	t.Cleanup(func() { strataPreflightProbe = original })

	strataPreflightProbe = func() ([]string, bool) {
		return []string{"qwen3.8-flash-next-uncensored"}, true
	}
	if !strataQwenKeepResident() {
		t.Fatal("运行中的 Qwen3.8 应保持常驻")
	}
	strataPreflightProbe = func() ([]string, bool) { return nil, false }
	if strataQwenKeepResident() {
		t.Fatal("未运行的 Qwen3.8 不应被标记常驻")
	}
}

// TestStrataEngineStartRequiresExplicitProfile 锁死「引擎启动不捆绑默认模型」：
// 空档位直接返回 model-required，不允许隐式拉起 qwen38fn_flash。
func TestStrataEngineStartRequiresExplicitProfile(t *testing.T) {
	a := &App{}
	got := a.StrataEngineStart("")
	if started, _ := got["started"].(bool); started {
		t.Fatalf("空 profile 不应启动模型: %#v", got)
	}
	if got["reason"] != "model-required" {
		t.Fatalf("reason = %#v, want model-required", got["reason"])
	}
}

func TestStrataProjectPath_DefaultAndConfigured(t *testing.T) {
	if got := (&App{}).strataProjectPath(); got != config.DefaultStrataPath {
		t.Fatalf("nil config project = %q, want %q", got, config.DefaultStrataPath)
	}
	a := &App{core: &core{cfg: &config.Config{StrataPath: `D:\engines\strata`}}}
	if got := a.strataProjectPath(); got != `D:\engines\strata` {
		t.Fatalf("configured project = %q", got)
	}
}

func TestStrataServeInvocation_ExternalProjectContract(t *testing.T) {
	project := t.TempDir()
	server := filepath.Join(project, strataServeEntryCurrent)
	python := filepath.Join(project, strataPythonEntryCurrent)
	if err := os.MkdirAll(filepath.Dir(server), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Dir(python), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(server, []byte("server"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(python, []byte("python"), 0o644); err != nil {
		t.Fatal(err)
	}
	for _, profile := range []string{"qwen38fn_flash"} {
		bin, argv, cfgPath, err := strataServeInvocation(project, profile, 8091)
		if err != nil {
			t.Fatalf("invocation(%s): %v", profile, err)
		}
		wantPython := python
		if bin != wantPython {
			t.Fatalf("launcher = %q, want %q", bin, wantPython)
		}
		wantServer := server
		if argv[0] != wantServer {
			t.Fatalf("server arg = %q, want %q", argv[0], wantServer)
		}
		joined := strings.Join(argv, " ")
		for _, want := range []string{
			"--engine strata",
			"--config " + cfgPath,
			"--port 8091",
		} {
			if !strings.Contains(joined, want) {
				t.Fatalf("invocation missing %q: %s", want, joined)
			}
		}
		if !strings.HasPrefix(cfgPath, project) {
			t.Fatalf("config outside project: %s", cfgPath)
		}
	}
}

func TestStrataServeInvocation_LegacyLayoutFallback(t *testing.T) {
	project := t.TempDir()
	server := filepath.Join(project, strataServeEntryLegacy)
	python := filepath.Join(project, strataPythonEntryLegacy)
	if err := os.MkdirAll(filepath.Dir(server), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Dir(python), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(server, []byte("server"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(python, []byte("python"), 0o644); err != nil {
		t.Fatal(err)
	}
	bin, argv, _, err := strataServeInvocation(project, "qwen38fn_flash", 8091)
	if err != nil {
		t.Fatal(err)
	}
	if bin != python || argv[0] != server {
		t.Fatalf("legacy fallback = (%q, %q), want (%q, %q)", bin, argv[0], python, server)
	}
}

func TestStrataServeInvocation_RejectsUnknownProfile(t *testing.T) {
	if _, _, _, err := strataServeInvocation(`C:\AI\strata\repo`, "turbo", 8091); err == nil {
		t.Fatal("unknown profile must be rejected")
	}
}

func TestStrataProfileFromModels(t *testing.T) {
	cases := []struct {
		profile string
		model   string
		want    string
	}{
		{"qwen38fn_flash", "qwen3.8-flash-next-uncensored", "qwen38fn_flash"},
	}
	for _, tc := range cases {
		if got := strataProfileFromModels([]string{tc.model}); got != tc.want {
			t.Fatalf("%s: profile = %q, want %q", tc.profile, got, tc.want)
		}
	}
	// 未注册档位名不再映射：普通 UD 档与未知模型不认。
	for _, model := range []string{"qwen3.6-35b-a3b-ud-q4_k_m", "unknown-model"} {
		if got := strataProfileFromModels([]string{model}); got != "" {
			t.Fatalf("retired/unknown model %s: profile = %q, want empty", model, got)
		}
	}
}

func TestReadLogTail(t *testing.T) {
	path := filepath.Join(t.TempDir(), "engine.log")
	if err := os.WriteFile(path, []byte("first line\nlast line: missing model\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := readLogTail(path, 64); got != "first line\nlast line: missing model" {
		t.Fatalf("tail = %q", got)
	}
}
