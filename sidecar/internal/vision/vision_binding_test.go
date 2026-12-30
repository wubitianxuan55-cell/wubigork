package vision

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// 移植自 V4 internal/gaea/vision/vision_binding_test.go（2026-12-27 测试移植批）。
// V4 的运行时注入双层（SetVisionRuntime 静态层 + SetVisionRuntimeResolver 动态钩子）
// 在 V5 随缝撤，改读模型中心能力绑定（mcconfig：$DSH_HOME/storages/gaea-modelcenter/
// config.json + engines.json）。本文件的 RecognizeImage 级用例改经 mcconfig 种子
// （t.Setenv DSH_HOME → 临时目录）驱动同一条链，断言改到 V5 口径并注明依据；
// 测试名原样保留（对账按函数名）。依据：vision.go 包头「V5 缝」段。

// seedVisionBinding 在临时 DSH_HOME 里种模型中心绑定：capabilities.vision → 引擎行。
func seedVisionBinding(t *testing.T, engine, model, baseURL string, enabled bool) {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "storages", "gaea-modelcenter")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	t.Setenv("DSH_HOME", filepath.Dir(filepath.Dir(dir)))
	config := `{"capabilities":{"vision":{"engine":"` + engine + `","model":"` + model + `"}}}`
	engines := `{"engines":{"` + engine + `":{"baseUrl":"` + baseURL + `","enabled":` + boolOn(enabled) + `,"models":[{"id":"m1"}]}}}`
	if err := os.WriteFile(filepath.Join(dir, "config.json"), []byte(config), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "engines.json"), []byte(engines), 0o644); err != nil {
		t.Fatal(err)
	}
}

func boolOn(b bool) string {
	if b {
		return "true"
	}
	return "false"
}

// TestRecognizeImage_ConfigRouting RecognizeImage 由模型中心「识图」绑定路由
// （V4 断言 SetVisionRuntime 注入 → V5 断言 mcconfig 绑定生效——依据：vision.go
// 包头「V5 缝：后端配置不再走 gaea.toml 注入/动态钩子，改读模型中心能力绑定」）；
// 端到端打到测试服务器。
func TestRecognizeImage_ConfigRouting(t *testing.T) {
	path := writeTestPNG(t, t.TempDir())

	var gotPath string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath = r.URL.Path
		var body struct {
			Model string `json:"model"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		if body.Model != "vision-test-model" {
			t.Errorf("model = %q, want vision-test-model（模型中心绑定生效）", body.Model)
		}
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"描述成功"}}]}`))
	}))
	defer srv.Close()

	seedVisionBinding(t, "vis-eng", "vision-test-model", srv.URL, true)
	text, err := RecognizeImage(context.Background(), path, "这是什么")
	if err != nil {
		t.Fatalf("RecognizeImage: %v", err)
	}
	if text != "描述成功" {
		t.Errorf("text = %q, want 描述成功", text)
	}
	if gotPath != "/chat/completions" {
		t.Errorf("path = %q, want /chat/completions", gotPath)
	}
}

// TestRecognizeImage_UnknownKindFailsClosed fail-closed：拒绝运行（返回错误），
// 不静默降级。V4 断言注入未知 kind → V5 kind 由 BoundRuntime 固定 openai
// （未知 kind 的 fail-closed 移到注册表层，由 TestVisionRegistry_UnknownKindError
// 钉死），V5 的 RecognizeImage 级 fail-closed = 未绑定/引擎不可用即如实报错
// （依据：vision.go 包头「未绑定如实报错」与 BoundRuntime 注释）。
func TestRecognizeImage_UnknownKindFailsClosed(t *testing.T) {
	path := writeTestPNG(t, t.TempDir())
	_, err := RecognizeImage(context.Background(), path, "p")
	if err == nil {
		t.Fatal("未绑定识图引擎应报错（fail-closed，不静默降级）")
	}
	if !strings.Contains(err.Error(), "模型中心未绑定识图引擎") {
		t.Errorf("错误应点名模型中心未绑定: %v", err)
	}
}

// TestRecognizeImage_DefaultConfig V4 断言未注入 config 回落 DefaultBaseURL +
// DefaultModel → V5 刻意不回落（依据：vision.go 包头「未绑定如实报错——不再回落
// 硬编码默认端点/模型——V4 的 Default* 常量随缝撤」）：未绑定时 BoundRuntime
// ok=false；绑定后取值与绑定逐字一致，无任何默认值混入。
func TestRecognizeImage_DefaultConfig(t *testing.T) {
	// 未绑定：不回落默认，ok=false。
	t.Setenv("DSH_HOME", filepath.Join(t.TempDir(), "empty-home")) // 目录不存在 = 未配置
	if r, ok := BoundRuntime(); ok {
		t.Errorf("未绑定 BoundRuntime = %+v, ok=true；V5 应不回落默认（ok=false）", r)
	}

	// 绑定后：BaseURL/Model 与绑定逐字一致（kind 固定 openai），不混入默认值。
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"ok"}}]}`))
	}))
	defer srv.Close()
	seedVisionBinding(t, "vis-eng", "bound-model", srv.URL+"/", true)
	r, ok := BoundRuntime()
	if !ok {
		t.Fatal("已绑定应 ok=true")
	}
	if r.Kind != VisionProviderKindOpenAI || r.BaseURL != srv.URL+"/" || r.Model != "bound-model" {
		t.Errorf("BoundRuntime = %+v, want kind=openai base=%s model=bound-model（无默认混入）", r, srv.URL+"/")
	}
}

// TestRecognizeImage_BoundResolverAPIKey 绑定链路端到端：BaseURL/Model 落到真实
// 请求。V4 断言 resolver 返回的 APIKey → Bearer 头 → V5 模型中心绑定不带 Key
// （云端引擎的 Key 在宿主内存，旁车不可读；依据：vision.go 包头 APIKey 段），
// Bearer 头的请求形状改在 RecognizeImageAt 直注 APIKey 的路径上钉死。
func TestRecognizeImage_BoundResolverAPIKey(t *testing.T) {
	var gotAuth, gotModel string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth = r.Header.Get("Authorization")
		var body struct {
			Model string `json:"model"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		gotModel = body.Model
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"识图结果"}}]}`))
	}))
	defer srv.Close()

	path := writeTestPNG(t, t.TempDir())
	text, err := RecognizeImageAt(context.Background(), srv.URL, "sk-test-1", "bound-vision", path, "描述", 10_000_000_000)
	if err != nil {
		t.Fatalf("RecognizeImageAt: %v", err)
	}
	if text != "识图结果" {
		t.Errorf("text = %q", text)
	}
	if gotAuth != "Bearer sk-test-1" {
		t.Errorf("Authorization = %q, want Bearer sk-test-1", gotAuth)
	}
	if gotModel != "bound-vision" {
		t.Errorf("model = %q, want bound-vision", gotModel)
	}
}

// TestRecognizeImage_UnboundNoAuthHeader 本地绑定（无 Key）走通：不带
// Authorization 头（本地服务免鉴权口径不回归）。V4 经「未绑定钩子 + 静态注入
// 本地端点」驱动 → V5 经模型中心绑定本地引擎驱动（依据：vision.go 包头
// 「APIKey 维持 空=不带 Authorization（本地引擎免鉴权）」）。
func TestRecognizeImage_UnboundNoAuthHeader(t *testing.T) {
	var gotAuth string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth = r.Header.Get("Authorization")
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"ok"}}]}`))
	}))
	defer srv.Close()

	seedVisionBinding(t, "vis-eng", "local-m", srv.URL, true)
	path := writeTestPNG(t, t.TempDir())
	if _, err := RecognizeImage(context.Background(), path, "p"); err != nil {
		t.Fatalf("RecognizeImage: %v", err)
	}
	if gotAuth != "" {
		t.Errorf("Authorization = %q, want 空（本地免鉴权不带头）", gotAuth)
	}
}

// TestRecognizeImage_CloudFallback（fbmy8k8yj9-0 回归，2026-12-30 白天裁决）：
// 本地未绑定 + 订阅令牌在 → 走云端兜底腿，回执标注来源；无令牌 → 保留原错误；
// 令牌在而云端也失败 → 两个原因一起带出。
func TestRecognizeImage_CloudFallback(t *testing.T) {
	path := writeTestPNG(t, t.TempDir())
	orig := cloudRecognizeAt
	t.Cleanup(func() { cloudRecognizeAt = orig })

	t.Run("token+cloud-ok", func(t *testing.T) {
		t.Setenv("XAI_OAUTH_TOKEN", "test-token")
		cloudRecognizeAt = func(_ context.Context, baseURL, apiKey, model, _ string, _ string, _ time.Duration) (string, error) {
			if baseURL != "https://api.x.ai/v1" {
				t.Errorf("baseURL = %q", baseURL)
			}
			if apiKey != "test-token" {
				t.Errorf("apiKey = %q", apiKey)
			}
			if model != "grok-4.7" {
				t.Errorf("model = %q", model)
			}
			return "云端识别结果", nil
		}
		text, err := RecognizeImage(context.Background(), path, "这是什么")
		if err != nil {
			t.Fatalf("RecognizeImage: %v", err)
		}
		if !strings.Contains(text, "云端识别结果") || !strings.Contains(text, "xAI 云端兜底") {
			t.Errorf("应带来源标注: %s", text)
		}
	})
	t.Run("no-token-keeps-local-error", func(t *testing.T) {
		t.Setenv("XAI_OAUTH_TOKEN", "")
		os.Unsetenv("XAI_OAUTH_TOKEN")
		_, err := RecognizeImage(context.Background(), path, "这是什么")
		if err == nil || !strings.Contains(err.Error(), "未绑定识图引擎") {
			t.Errorf("无令牌应保留原错误: %v", err)
		}
	})
	t.Run("token+cloud-error-both", func(t *testing.T) {
		t.Setenv("XAI_OAUTH_TOKEN", "test-token")
		cloudRecognizeAt = func(context.Context, string, string, string, string, string, time.Duration) (string, error) {
			return "", fmt.Errorf("云端 401")
		}
		_, err := RecognizeImage(context.Background(), path, "这是什么")
		if err == nil || !strings.Contains(err.Error(), "未绑定识图引擎") || !strings.Contains(err.Error(), "云端兜底也不可用") || !strings.Contains(err.Error(), "云端 401") {
			t.Errorf("应两个原因一起带出: %v", err)
		}
	})
}

// TestXaiOAuthToken（fbmya7t1su / fbmyab7wbf 回归）：xai-oauth.json 的令牌字段
// 名是 credential.access（不是 access_token）——首版 tag 写错令牌恒空、兜底静默
// 跳过；缺文件/缺字段回空串=兜底不可用（调用方保留原错误）。
func TestXaiOAuthToken(t *testing.T) {
	home := t.TempDir()
	t.Setenv("DSH_HOME", home)
	t.Setenv("GAEA_MODEL_CENTER_DIR", "")
	t.Setenv("XAI_OAUTH_TOKEN", "")
	if got := xaiOAuthToken(); got != "" {
		t.Errorf("无令牌文件应回空: %q", got)
	}
	if err := os.WriteFile(filepath.Join(home, "xai-oauth.json"),
		[]byte(`{"credential":{"access":"tok-123","refresh_token":"r"}}`), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := xaiOAuthToken(); got != "tok-123" {
		t.Errorf("got %q, want tok-123（access 字段）", got)
	}
	t.Setenv("XAI_OAUTH_TOKEN", "env-first")
	if got := xaiOAuthToken(); got != "env-first" {
		t.Errorf("env 直供优先: %q", got)
	}
}
