package app

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/ai"
	"github.com/gaea/gaea/internal/config"
)

// TestImageGenToolMeta 校验生图工具的元信息与 Schema。
func TestImageGenToolMeta(t *testing.T) {
	tool := imageGenTool{}
	if tool.Name() != "image_gen" || strings.TrimSpace(tool.Description()) == "" {
		t.Fatalf("工具元信息异常: %s", tool.Name())
	}
	if !json.Valid(tool.Schema()) || !json.Valid(tool.CompactSchema()) {
		t.Fatal("Schema 非法")
	}
	if tool.ReadOnly() {
		t.Error("image_gen 不应为只读工具")
	}
}

// TestSaveGenImage 校验 data URL 落盘（png/jpg/纯 base64）。
func TestSaveGenImage(t *testing.T) {
	t.Chdir(t.TempDir())
	cases := []struct {
		dataURL string
		ext     string
	}{
		{"data:image/png;base64,aGVsbG8=", ".png"},
		{"data:image/jpeg;base64,aGVsbG8=", ".jpg"},
		{"aGVsbG8=", ".png"}, // 无 data: 前缀的裸 base64
	}
	for _, c := range cases {
		rel, err := saveGenImage(".", c.dataURL)
		if err != nil {
			t.Fatalf("saveGenImage(%s): %v", c.dataURL[:20], err)
		}
		if !strings.HasSuffix(rel, c.ext) {
			t.Errorf("扩展名 = %s, want %s", rel, c.ext)
		}
		if _, err := os.Stat(filepath.FromSlash(rel)); err != nil {
			t.Errorf("文件不存在: %v", err)
		}
	}
}

// TestSaveGenImage_BadData 非法 base64 应报错。
func TestSaveGenImage_BadData(t *testing.T) {
	t.Chdir(t.TempDir())
	if _, err := saveGenImage(".", "data:image/png;base64,!!!"); err == nil {
		t.Fatal("期望解码失败，实际成功")
	}
}

// capturingImageBackend 捕获 GenerateImage 请求，供 image_gen 工具测试断言。
type capturingImageBackend struct {
	req *ai.ImageGenerationRequest
}

func (b *capturingImageBackend) GenerateImage(ctx context.Context, req *ai.ImageGenerationRequest) (*ai.ImageGenerationResponse, error) {
	b.req = req
	return &ai.ImageGenerationResponse{Data: []ai.ImageData{{B64JSON: "data:image/png;base64,aGVsbG8="}}}, nil
}

// TestImageGenTool_SizeByBackendKind 固化 3.0 Step 3d #5：size 参数只传给
// ComfyUI 后端（kind=ai.ImageBackendKindComfyUI），其余后端一律剥离（xAI 会 400）。
// 判定引用注册表 kind 常量，后端选择由 cfg.ImageBackend 配置驱动。
func TestImageGenTool_SizeByBackendKind(t *testing.T) {
	cases := []struct {
		backend    string
		expectSize bool
	}{
		{ai.ImageBackendKindComfyUI, true},
		{ai.ImageBackendKindOpenAI, false},
		{"xai", false},
		{"herdsman", false},
	}
	for _, tt := range cases {
		t.Run(tt.backend, func(t *testing.T) {
			t.Chdir(t.TempDir())
			fake := &capturingImageBackend{}
			c := &ai.Client{}
			c.SetImageBackend(fake, tt.backend)
			a := &App{core: &core{
				cfg:    &config.Config{ImageBackend: tt.backend, ImageModel: "test-model"},
				client: c,
			}}
			tool := imageGenTool{a: a}
			_, err := tool.Execute(context.Background(), json.RawMessage(`{"prompt":"cat","size":"1024x1024"}`))
			if err != nil {
				t.Fatalf("Execute: %v", err)
			}
			hasSize := fake.req != nil && fake.req.Size != ""
			if hasSize != tt.expectSize {
				t.Errorf("backend=%q size 传递 = %v, want %v（req=%+v）", tt.backend, hasSize, tt.expectSize, fake.req)
			}
			if fake.req != nil && fake.req.Prompt != "cat" {
				t.Errorf("prompt = %q, want cat", fake.req.Prompt)
			}
		})
	}
}

// TestImageRefDataURL 参考图换装（2026-11-30 刀③）：本地文件（绝对/相对）
// → data URL、data URL 透传、缺文件如实报错。
func TestImageRefDataURL(t *testing.T) {
	t.Chdir(t.TempDir())
	root, err := os.Getwd()
	if err != nil {
		t.Fatalf("Getwd: %v", err)
	}
	img := filepath.Join(root, "底图.png")
	if err := os.WriteFile(img, []byte("fake-png-bytes"), 0o644); err != nil {
		t.Fatalf("write fixture: %v", err)
	}
	// 绝对路径
	u, err := imageRefDataURL(root, img)
	if err != nil || !strings.HasPrefix(u, "data:image/png;base64,") {
		t.Fatalf("绝对路径: u=%q err=%v", u, err)
	}
	// 相对路径（工作区根解析）
	u, err = imageRefDataURL(root, "底图.png")
	if err != nil || !strings.HasPrefix(u, "data:image/png;base64,") {
		t.Fatalf("相对路径: u=%q err=%v", u, err)
	}
	// data URL 透传
	if u, err = imageRefDataURL(root, "data:image/jpeg;base64,aGVsbG8="); err != nil || u != "data:image/jpeg;base64,aGVsbG8=" {
		t.Fatalf("data URL 透传: u=%q err=%v", u, err)
	}
	// 缺文件报错
	if _, err = imageRefDataURL(root, "不存在.png"); err == nil {
		t.Fatal("缺文件应报错")
	}
	// 空路径报错
	if _, err = imageRefDataURL(root, "  "); err == nil {
		t.Fatal("空路径应报错")
	}
}

// TestImageGenTool_RefImagesWiring 参考图接线（2026-11-30 刀③）：ComfyUI/
// herdsman 后端给 ref_images → Mode=img2img、InitImage=首张、RefImages 全量、
// denoise 透传（未给留 0=后端缺省）。
func TestImageGenTool_RefImagesWiring(t *testing.T) {
	t.Chdir(t.TempDir())
	if err := os.WriteFile("底图.png", []byte("fake-png"), 0o644); err != nil {
		t.Fatalf("fixture: %v", err)
	}
	fake := &capturingImageBackend{}
	c := &ai.Client{}
	c.SetImageBackend(fake, ai.ImageBackendTypeHerdsman)
	a := &App{core: &core{
		cfg:    &config.Config{ImageBackend: ai.ImageBackendTypeHerdsman, ImageModel: "z-image-turbo"},
		client: c,
	}}
	tool := imageGenTool{a: a}
	_, err := tool.Execute(context.Background(), json.RawMessage(
		`{"prompt":"场区乌瞰效果图","ref_images":["底图.png"],"denoise":0.45,"n":1}`))
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if fake.req == nil {
		t.Fatal("请求未捕获")
	}
	if fake.req.Mode != "img2img" {
		t.Errorf("Mode = %q, want img2img", fake.req.Mode)
	}
	if !strings.HasPrefix(fake.req.InitImage, "data:image/png;base64,") {
		t.Errorf("InitImage 未换装 data URL: %q", fake.req.InitImage)
	}
	if len(fake.req.RefImages) != 1 {
		t.Errorf("RefImages = %d 张, want 1", len(fake.req.RefImages))
	}
	if fake.req.Denoise != 0.45 {
		t.Errorf("Denoise = %v, want 0.45", fake.req.Denoise)
	}
}

// TestImageGenTool_RefImagesBackendGate 后端能力闸（2026-11-30 刀③）：xAI
// （含空缺省）与 GLM 给参考图必须 upfront 诚实报错（不静默丢参考图），错误
// 里给出替代工具指引；ComfyUI/herdsman 放行。
func TestImageGenTool_RefImagesBackendGate(t *testing.T) {
	cases := []struct {
		backend   string
		wantBlock bool
	}{
		{"", true},
		{"xai", true},
		{"glm", true},
		{"comfyui", false},
		{"herdsman", false},
	}
	for _, tt := range cases {
		t.Run(tt.backend, func(t *testing.T) {
			t.Chdir(t.TempDir())
			if err := os.WriteFile("底图.png", []byte("fake-png"), 0o644); err != nil {
				t.Fatalf("fixture: %v", err)
			}
			fake := &capturingImageBackend{}
			c := &ai.Client{}
			c.SetImageBackend(fake, tt.backend)
			a := &App{core: &core{
				cfg:    &config.Config{ImageBackend: tt.backend, ImageModel: "test-model"},
				client: c,
			}}
			tool := imageGenTool{a: a}
			_, err := tool.Execute(context.Background(), json.RawMessage(
				`{"prompt":"x","ref_images":["底图.png"]}`))
			if tt.wantBlock {
				if err == nil {
					t.Fatalf("backend=%q 应拒绝参考图", tt.backend)
				}
				if !strings.Contains(err.Error(), "site_plan") {
					t.Errorf("错误应含替代工具指引: %v", err)
				}
				if fake.req != nil {
					t.Error("被拒后不应发出请求")
				}
				return
			}
			if err != nil {
				t.Fatalf("backend=%q 应放行: %v", tt.backend, err)
			}
		})
	}
}
