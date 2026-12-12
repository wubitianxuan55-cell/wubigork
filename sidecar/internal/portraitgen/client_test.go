package portraitgen

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPromptMatchesV4PortraitShape(t *testing.T) {
	prompt := Prompt(Profile{
		Name:        "沈雁",
		Gender:      "女",
		Age:         "27",
		Appearance:  "短发，眉眼清冷",
		Figure:      "高挑",
		Personality: "克制敏锐",
		Tags:        []string{"记者", "风衣"},
	})
	for _, want := range []string{
		"写实摄影风格",
		"角色立绘，沈雁",
		"年龄27",
		"外貌：短发，眉眼清冷",
		"身材：高挑",
		"气质：克制敏锐",
		"特征标签：记者、风衣",
		"半身像，居中构图，干净简洁背景，高细节，唯美光影",
	} {
		if !strings.Contains(prompt, want) {
			t.Fatalf("prompt missing %q:\n%s", want, prompt)
		}
	}
}

func TestGenerateReturnsDataURL(t *testing.T) {
	png := []byte{
		0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
		0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
		0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
		0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
		0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41,
		0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0xf0,
		0x1f, 0x00, 0x05, 0x00, 0x01, 0xff, 0x89, 0x99,
		0x3d, 0x1d, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45,
		0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/images/generations" {
			t.Fatalf("path = %s", r.URL.Path)
		}
		var req imageRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Fatalf("decode request: %v", err)
		}
		if req.Model != "zimage-turbo" || req.N != 1 || req.ResponseFormat != "b64_json" {
			t.Fatalf("unexpected request: %+v", req)
		}
		if req.Negative == "" || !strings.Contains(req.Prompt, "角色立绘") {
			t.Fatalf("missing V4 portrait defaults: %+v", req)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"data":[{"b64_json":"` + base64.StdEncoding.EncodeToString(png) + `"}]}`))
	}))
	defer server.Close()

	result, err := Generate(context.Background(), Config{
		Backend: BackendHerdsman,
		BaseURL: server.URL + "/v1",
		Model:   "zimage-turbo",
	}, Profile{Name: "沈雁"})
	if err != nil {
		t.Fatalf("Generate: %v", err)
	}
	if !strings.HasPrefix(result.URL, "data:image/png;base64,") {
		t.Fatalf("result is not an image data URL: %.80s", result.URL)
	}
}
