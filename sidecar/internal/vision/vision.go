// Package vision 提供本地图片识别（识图）能力的旁车移植（2026-12-14 能力
// 消费接线批，源 V4 internal/gaea/vision/vision.go，识别链逐字）。
//
// V5 缝：后端配置不再走 gaea.toml 注入/动态钩子，改读模型中心能力绑定
// （config.json capabilities.vision → engines.json 引擎行，mcconfig 共享
// 读取器）——绑了哪个引擎/模型就调哪个，改绑即生效；未绑定如实报错
// （不再回落硬编码默认端点/模型——V4 的 Default* 常量随缝撤）。APIKey 维持
// 空=不带 Authorization（本地引擎免鉴权；云端引擎的 Key 在宿主内存，旁车
// 不可读——绑云端引擎会拿到 401，如实回给模型）。
package vision

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"gaea-sidecar/internal/mcconfig"
)

// ── VisionProvider seam（3.0 Step 3d #4：端点硬编码/环境变量 → 注册表 + config）──
// 范式见 internal/gaea/provider/provider.go 与 internal/ai/image_backend.go 的
// Register/New/Kinds。消费者（RecognizeImage）只依赖 Provider 接口与 config
// 驱动的 kind；切换视觉后端只改配置、代码零改动。

// Provider 本地图片识别能力接口（OpenAI 兼容 /v1/chat/completions 视觉端点）。
type Provider interface {
	// Recognize 识别图片文件内容，返回文本描述。
	Recognize(ctx context.Context, imagePath, prompt string) (string, error)
}

// VisionProviderKindOpenAI OpenAI 兼容视觉后端 kind（覆盖 Herdsman/Ollama
// 等 /v1/chat/completions 视觉模型服务）。
const VisionProviderKindOpenAI = "openai"

// VisionProviderConfig 是视觉后端实例配置（注册表 New 入参）。
type VisionProviderConfig struct {
	BaseURL string // API 地址（如 "http://127.0.0.1:8080/v1"）
	Model   string // 视觉模型名
	APIKey  string // 可选 Bearer 鉴权（云端引擎）；空=不带 Authorization 头
}

// VisionProviderFactory 按实例配置构建视觉后端（kind → 实例）。
type VisionProviderFactory func(cfg VisionProviderConfig) (Provider, error)

// visionProviderRegistry kind → 工厂注册表。各实现 init() 自注册；互斥注册，
// 重复即 panic（编译期接线错误）。
var visionProviderRegistry = map[string]VisionProviderFactory{}

func init() {
	RegisterVisionProvider(VisionProviderKindOpenAI, func(cfg VisionProviderConfig) (Provider, error) {
		return &openAIProvider{baseURL: cfg.BaseURL, model: cfg.Model, apiKey: cfg.APIKey}, nil
	})
}

// RegisterVisionProvider 注册视觉后端 kind（如 "openai"）。供各实现 init()
// 自注册；kind 为空或重复注册直接 panic。
func RegisterVisionProvider(kind string, factory VisionProviderFactory) {
	if kind == "" {
		panic("vision: provider kind must not be empty")
	}
	if _, dup := visionProviderRegistry[kind]; dup {
		panic("vision: duplicate provider kind " + kind)
	}
	visionProviderRegistry[kind] = factory
}

// NewVisionProvider 按 kind 经注册表构建视觉后端；未知 kind 返回错误
// （fail-closed，附已注册 kind 列表）。
func NewVisionProvider(kind string, cfg VisionProviderConfig) (Provider, error) {
	factory, ok := visionProviderRegistry[kind]
	if !ok {
		return nil, fmt.Errorf("vision: unknown provider kind %q (registered: %v)", kind, VisionProviderKinds())
	}
	p, err := factory(cfg)
	if err != nil {
		return nil, err
	}
	if p == nil {
		return nil, fmt.Errorf("vision: provider factory %q returned nil", kind)
	}
	return p, nil
}

// VisionProviderKinds 返回已注册视觉后端 kind 列表（排序，供诊断/校验）。
func VisionProviderKinds() []string {
	out := make([]string, 0, len(visionProviderRegistry))
	for k := range visionProviderRegistry {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}

// openAIProvider OpenAI 兼容视觉端点实现（POST /v1/chat/completions，image_url
// base64 data URL）。
type openAIProvider struct {
	baseURL string
	model   string
	apiKey  string // 空=本地服务免鉴权，不带 Authorization 头
}

func (p *openAIProvider) Recognize(ctx context.Context, imagePath, prompt string) (string, error) {
	if strings.TrimSpace(prompt) == "" {
		prompt = "请详细描述这张图片的内容，包括所有可见文字、布局和关键细节。"
	}
	return RecognizeImageAt(ctx, p.baseURL, p.apiKey, p.model, imagePath, prompt, 90*time.Second)
}

// ── 运行时解析（V5 缝：模型中心识图绑定）────────────────────────

// VisionRuntime 是视觉后端的运行时配置（识别链入参形状与 V4 同名结构一致）。
type VisionRuntime struct {
	Kind    string // 注册表 kind（缺省 VisionProviderKindOpenAI）
	BaseURL string // API 地址
	Model   string // 视觉模型
	APIKey  string // 可选 Bearer 鉴权；空=不带 Authorization 头
}

// BoundRuntime 读模型中心「识图」绑定（capabilities.vision → 引擎行）。
// 未绑定/引擎缺席/disabled/baseURL 空都返回 false——消费方如实报
// 「模型中心未绑定识图引擎」，不静默回落。
func BoundRuntime() (VisionRuntime, bool) {
	baseURL, model, _, ok := mcconfig.EngineForCapability("vision")
	if !ok {
		return VisionRuntime{}, false
	}
	return VisionRuntime{Kind: VisionProviderKindOpenAI, BaseURL: baseURL, Model: model}, true
}

// RecognizeImage 识别本地图片文件内容，返回文本描述。
// 后端由模型中心「识图」绑定驱动（改绑即生效）；未绑定如实报错。
func RecognizeImage(ctx context.Context, imagePath, prompt string) (string, error) {
	text, err := recognizeLocal(ctx, imagePath, prompt)
	if err == nil {
		return text, nil
	}
	// 云端兜底（fbmy8k8yj9-0，2026-12-30 白天裁决=本地识图不可用用云端）：令牌
	// 缺失（ok=false）时保留原错误；令牌在而云端也失败时两个原因一起带出。
	if cloudText, ok, cloudErr := cloudVisionFallback(ctx, imagePath, prompt); ok {
		if cloudErr == nil {
			return cloudText, nil
		}
		return "", fmt.Errorf("%v；云端兜底也不可用：%v", err, cloudErr)
	}
	return "", err
}

// recognizeLocal 本地链（模型中心「识图」绑定 → OpenAI 兼容端点）。
func recognizeLocal(ctx context.Context, imagePath, prompt string) (string, error) {
	r, ok := BoundRuntime()
	if !ok {
		return "", fmt.Errorf("模型中心未绑定识图引擎：在 模型中心→能力包→识图 绑定本地视觉模型（如 herdsman 的多模态档）后再用")
	}
	p, err := NewVisionProvider(r.Kind, VisionProviderConfig{BaseURL: r.BaseURL, Model: r.Model, APIKey: r.APIKey})
	if err != nil {
		// 未知 kind fail-closed：拒绝运行而非静默降级。
		return "", err
	}
	return p.Recognize(ctx, imagePath, prompt)
}

// RecognizeImageAt 向指定 OpenAI 兼容端点发起视觉识别请求（可测试注入）。
// apiKey 空（本地服务）省略 Authorization 头。
func RecognizeImageAt(ctx context.Context, baseURL, apiKey, model, imagePath, prompt string, timeout time.Duration) (string, error) {
	dataURL, err := imageDataURL(imagePath)
	if err != nil {
		return "", fmt.Errorf("识图：读取图片失败: %w", err)
	}
	payload := map[string]interface{}{
		"model": model,
		"messages": []map[string]interface{}{
			{
				"role": "user",
				"content": []map[string]interface{}{
					{"type": "text", "text": prompt},
					{"type": "image_url", "image_url": map[string]string{"url": dataURL}},
				},
			},
		},
		"max_tokens":  1024,
		"temperature": 0.2,
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return "", fmt.Errorf("识图：构造请求失败: %w", err)
	}

	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimSuffix(baseURL, "/")+"/chat/completions", bytes.NewReader(body))
	if err != nil {
		return "", fmt.Errorf("识图：创建请求失败: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	if apiKey != "" {
		req.Header.Set("Authorization", "Bearer "+apiKey)
	}

	httpClient := &http.Client{}
	resp, err := httpClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("识图：本地视觉服务不可用: %w", err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return "", fmt.Errorf("识图：读取响应失败: %w", err)
	}
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("识图：视觉服务返回 HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(raw)))
	}
	var parsed struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return "", fmt.Errorf("识图：解析响应失败: %w", err)
	}
	if len(parsed.Choices) == 0 || strings.TrimSpace(parsed.Choices[0].Message.Content) == "" {
		return "", fmt.Errorf("识图：模型未返回内容")
	}
	return strings.TrimSpace(parsed.Choices[0].Message.Content), nil
}

// imageDataURL 把本地图片转成 base64 data URL（供 OpenAI 兼容 image_url 使用）。
func imageDataURL(path string) (string, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	mime := mimeByExt(path)
	return "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(data), nil
}

func mimeByExt(path string) string {
	switch strings.ToLower(filepath.Ext(path)) {
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".gif":
		return "image/gif"
	case ".webp":
		return "image/webp"
	case ".bmp":
		return "image/bmp"
	default:
		return "image/png"
	}
}

// ── 云端识图兜底（fbmy8k8yj9-0，2026-12-30 白天裁决）──────────────────────
//
// 本地视觉模型不可用（未绑定 / 引擎起不来 / 资源守卫拦下）时，走 xAI 云端识图：
// 订阅 token 与绘梦同源（XAI_OAUTH_TOKEN env → $DSH_HOME/xai-oauth.json 的
// credential.access，dsh-xai-oauth 巡检续期直写永远最新），模型 grok-4.7（带视
// 觉）。回执会注明来源；云端也不可用时原错误原样带出。

// cloudRecognizeAt 测试注入缝（真身=RecognizeImageAt）。
var cloudRecognizeAt = RecognizeImageAt

// xaiOAuthToken 云端兜底的令牌：env 直供优先，否则读数据家顶层的 xai-oauth.json
// （credential.access）。拿不到回空串=兜底不可用。
func xaiOAuthToken() string {
	if t := strings.TrimSpace(os.Getenv("XAI_OAUTH_TOKEN")); t != "" {
		return t
	}
	home := mcconfig.HomeDir()
	if home == "" {
		return ""
	}
	raw, err := os.ReadFile(filepath.Join(home, "xai-oauth.json"))
	if err != nil {
		return ""
	}
	var doc struct {
		Credential struct {
			// 字段名是 access（不是 access_token）——首版 tag 写错导致令牌恒空、
			// 兜底静默跳过（fbmya7t1su / fbmyab7wbf 两场现场复现钉的）。
			AccessToken string `json:"access"`
		} `json:"credential"`
	}
	if err := json.Unmarshal(raw, &doc); err != nil {
		return ""
	}
	return strings.TrimSpace(doc.Credential.AccessToken)
}

// cloudVisionFallback 本地链失败后的云端兜底。返回 (文本, 是否走了云端, 错误)：
// ok=false 表示兜底不可用（无令牌），调用方保留原错误。
func cloudVisionFallback(ctx context.Context, imagePath, prompt string) (string, bool, error) {
	token := xaiOAuthToken()
	if token == "" {
		return "", false, nil
	}
	text, err := cloudRecognizeAt(ctx, "https://api.x.ai/v1", token, "grok-4.7", imagePath, prompt, 120*time.Second)
	if err != nil {
		return "", true, err
	}
	return text + "\n\n[识图来源：xAI 云端兜底——本地视觉模型不可用（未绑定或起不来）]", true, nil
}
