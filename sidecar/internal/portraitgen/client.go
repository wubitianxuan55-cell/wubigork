// Package portraitgen provides the V5 character portrait generation seam.
//
// It intentionally mirrors V4's portrait prompt and OpenAI-compatible image
// request shape while keeping credentials process-local. The default binding is
// the local Herdsman runtime used by Gaea V5; cloud or other compatible image
// services can be selected through GAEA_PORTRAIT_* environment variables.
package portraitgen

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const (
	BackendHerdsman = "herdsman"
	BackendXAI      = "xai"

	stylePrefix = "写实摄影风格，自然光线，超高分辨率，逼真质感，细节丰富，8K，专业拍摄，"
)

// Profile is the small deterministic subset of a character card that matters
// for portrait generation. Long backgrounds and plot notes stay out of the
// image prompt.
type Profile struct {
	Name        string   `json:"name"`
	Gender      string   `json:"gender,omitempty"`
	Age         string   `json:"age,omitempty"`
	Appearance  string   `json:"appearance,omitempty"`
	Figure      string   `json:"figure,omitempty"`
	Personality string   `json:"personality,omitempty"`
	Tags        []string `json:"tags,omitempty"`
}

// Config describes one OpenAI-compatible image backend. APIKey is never sent
// to the browser or written to diagnostics.
type Config struct {
	Backend string
	BaseURL string
	Model   string
	APIKey  string
}

// ConfigFromEnv resolves the portrait binding:
//   - GAEA_PORTRAIT_BACKEND (default herdsman)
//   - GAEA_PORTRAIT_BASE_URL (default local Herdsman /v1)
//   - GAEA_PORTRAIT_MODEL (default zimage-turbo)
//   - GAEA_PORTRAIT_API_KEY (optional)
//
// M5 起：环境变量全缺时先读模型中心能力绑定（image 能力 → engine+model，
// 地址取 engines.json 同名引擎条目），文件缺失/解析失败回落本机 Herdsman
// 默认——行为与 V4 剧照链一致。Key 仍走环境变量（凭据体系在宿主侧，旁车
// 进程读不到；herdsman 本地免鉴权，云端生图引擎设 GAEA_MC_KEY_<引擎> 或
// GAEA_PORTRAIT_API_KEY）。
func ConfigFromEnv() Config {
	envBackend := strings.ToLower(strings.TrimSpace(os.Getenv("GAEA_PORTRAIT_BACKEND")))
	envBaseURL := strings.TrimSpace(os.Getenv("GAEA_PORTRAIT_BASE_URL"))
	envModel := strings.TrimSpace(os.Getenv("GAEA_PORTRAIT_MODEL"))
	if envBackend != "" || envBaseURL != "" || envModel != "" {
		return configFromParts(envBackend, envBaseURL, envModel, os.Getenv("GAEA_PORTRAIT_API_KEY"))
	}
	if cfg, ok := ConfigFromStore(storeDirFromHome()); ok {
		return cfg
	}
	return configFromParts("", "", "", "")
}

// ConfigFromStore 读模型中心绑定（config.json 的 image 能力 + engines.json 的
// 引擎地址）。ok=false 表示无绑定或文件不可读，调用方回落默认。
func ConfigFromStore(dir string) (Config, bool) {
	if dir == "" {
		return Config{}, false
	}
	raw, err := os.ReadFile(filepath.Join(dir, "config.json"))
	if err != nil {
		return Config{}, false
	}
	var doc struct {
		Capabilities struct {
			Image struct {
				Engine string `json:"engine"`
				Model  string `json:"model"`
			} `json:"image"`
		} `json:"capabilities"`
	}
	if json.Unmarshal(raw, &doc) != nil || doc.Capabilities.Image.Engine == "" {
		return Config{}, false
	}
	engineID := strings.ToLower(strings.TrimSpace(doc.Capabilities.Image.Engine))
	baseURL, backend := engineBaseURL(dir, engineID)
	if baseURL == "" {
		return Config{}, false
	}
	return Config{
		Backend: backend,
		BaseURL: baseURL,
		Model:   strings.TrimSpace(doc.Capabilities.Image.Model),
		APIKey:  strings.TrimSpace(os.Getenv("GAEA_MC_KEY_" + strings.ToUpper(strings.ReplaceAll(engineID, "-", "_")))),
	}, true
}

// engineBaseURL 从 engines.json 取引擎地址与后端别名；本地 herdsman 常在但
// 地址可能被面板改过——以 engines.json 为准。
func engineBaseURL(dir, engineID string) (string, string) {
	raw, err := os.ReadFile(filepath.Join(dir, "engines.json"))
	if err != nil {
		if engineID == BackendHerdsman {
			return "http://127.0.0.1:8080/v1", BackendHerdsman
		}
		return "", ""
	}
	var doc struct {
		Engines map[string]struct {
			BaseURL string `json:"baseUrl"`
		} `json:"engines"`
	}
	if json.Unmarshal(raw, &doc) != nil {
		return "", ""
	}
	if e, ok := doc.Engines[engineID]; ok && strings.TrimSpace(e.BaseURL) != "" {
		backend := engineID
		if backend != BackendXAI {
			backend = BackendHerdsman // OpenAI 兼容 images 协议同路
		}
		return strings.TrimSpace(e.BaseURL), backend
	}
	return "", ""
}

func storeDirFromHome() string {
	if p := strings.TrimSpace(os.Getenv("GAEA_MODEL_HOME")); p != "" {
		return p
	}
	home := strings.TrimSpace(os.Getenv("DSH_HOME"))
	if home == "" {
		return ""
	}
	return filepath.Join(home, "storages", "gaea-modelcenter")
}

func configFromParts(backend, baseURL, model, apiKey string) Config {
	backend = strings.ToLower(strings.TrimSpace(backend))
	if backend == "" {
		backend = BackendHerdsman
	}
	switch backend {
	case BackendXAI:
		if baseURL == "" {
			baseURL = "https://api.x.ai/v1"
		}
		if model == "" {
			model = "grok-imagine-image-quality"
		}
	default:
		if baseURL == "" {
			baseURL = "http://127.0.0.1:8080/v1"
		}
		if model == "" {
			model = "zimage-turbo"
		}
	}
	return Config{
		Backend: backend,
		BaseURL: strings.TrimRight(baseURL, "/"),
		Model:   model,
		APIKey:  strings.TrimSpace(apiKey),
	}
}

// Prompt builds the V4-compatible portrait prompt from structured fields only.
func Prompt(p Profile) string {
	parts := []string{stylePrefix + "角色立绘，" + strings.TrimSpace(p.Name)}
	if value := strings.TrimSpace(p.Gender); value != "" {
		parts = append(parts, value)
	}
	if value := strings.TrimSpace(p.Age); value != "" {
		parts = append(parts, "年龄"+value)
	}
	if value := strings.TrimSpace(p.Appearance); value != "" {
		parts = append(parts, "外貌："+value)
	}
	if value := strings.TrimSpace(p.Figure); value != "" {
		parts = append(parts, "身材："+value)
	}
	if value := strings.TrimSpace(p.Personality); value != "" {
		parts = append(parts, "气质："+value)
	}
	tags := cleanTags(p.Tags)
	if len(tags) > 0 {
		parts = append(parts, "特征标签："+strings.Join(tags, "、"))
	}
	parts = append(parts, "半身像，居中构图，干净简洁背景，高细节，唯美光影")
	return strings.Join(parts, "。")
}

// NegativePrompt matches V4's character portrait defaults.
func NegativePrompt() string {
	return "文字, 水印, 签名, 低质量, 模糊, 肢体变形, 多余手指, 多眼多嘴"
}

// Result is a browser-ready image plus the binding that produced it.
type Result struct {
	URL     string `json:"url"`
	Backend string `json:"backend"`
	Model   string `json:"model"`
}

// Check verifies that a local/remote compatible service is reachable and, when
// it exposes /models, that the configured model is present.
func Check(ctx context.Context, cfg Config) error {
	if cfg.BaseURL == "" {
		return fmt.Errorf("未配置生图后端地址")
	}
	meta, err := endpointURL(cfg.BaseURL, "/models")
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, meta, nil)
	if err != nil {
		return fmt.Errorf("构造生图后端探测请求失败: %w", err)
	}
	if cfg.APIKey != "" {
		req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	}
	client := &http.Client{Timeout: 3 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("生图后端不可用（%s）: %w", cfg.Backend, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("生图后端不可用（HTTP %d）", resp.StatusCode)
	}
	var payload struct {
		Data []struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 2<<20)).Decode(&payload); err != nil {
		return fmt.Errorf("生图后端模型清单解析失败: %w", err)
	}
	if len(payload.Data) == 0 {
		return fmt.Errorf("生图后端没有可用模型")
	}
	for _, item := range payload.Data {
		if item.ID == cfg.Model {
			return nil
		}
	}
	return fmt.Errorf("生图模型 %s 未安装或未运行", cfg.Model)
}

// Generate creates one portrait and always returns a data URL so the browser
// preview does not depend on a short-lived backend cache URL.
func Generate(ctx context.Context, cfg Config, profile Profile) (Result, error) {
	if strings.TrimSpace(profile.Name) == "" {
		return Result{}, fmt.Errorf("角色名称不能为空")
	}
	if cfg.BaseURL == "" {
		return Result{}, fmt.Errorf("未配置生图后端地址")
	}
	endpoint, err := endpointURL(cfg.BaseURL, "/images/generations")
	if err != nil {
		return Result{}, err
	}
	body := imageRequest{
		Model:          cfg.Model,
		Prompt:         Prompt(profile),
		Negative:       NegativePrompt(),
		N:              1,
		ResponseFormat: "b64_json",
	}
	rawBody, err := json.Marshal(body)
	if err != nil {
		return Result{}, fmt.Errorf("构造生图请求失败: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(rawBody))
	if err != nil {
		return Result{}, fmt.Errorf("构造生图请求失败: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	if cfg.APIKey != "" {
		req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	}
	client := &http.Client{Timeout: 10 * time.Minute}
	resp, err := client.Do(req)
	if err != nil {
		return Result{}, fmt.Errorf("剧照生成请求失败: %w", err)
	}
	defer resp.Body.Close()
	rawResp, err := io.ReadAll(io.LimitReader(resp.Body, 64<<20))
	if err != nil {
		return Result{}, fmt.Errorf("读取剧照响应失败: %w", err)
	}
	if resp.StatusCode != http.StatusOK {
		return Result{}, fmt.Errorf("剧照生成失败（HTTP %d）: %s", resp.StatusCode, compactError(rawResp))
	}
	var payload imageResponse
	if err := json.Unmarshal(rawResp, &payload); err != nil {
		return Result{}, fmt.Errorf("剧照响应解析失败: %w", err)
	}
	if len(payload.Data) == 0 {
		return Result{}, fmt.Errorf("剧照生成返回为空")
	}
	item := payload.Data[0]
	dataURL := strings.TrimSpace(item.B64JSON)
	if strings.HasPrefix(dataURL, "data:image/") {
		return Result{URL: dataURL, Backend: cfg.Backend, Model: cfg.Model}, nil
	}
	if dataURL != "" {
		decoded, err := base64.StdEncoding.DecodeString(dataURL)
		if err != nil {
			return Result{}, fmt.Errorf("剧照 base64 解码失败: %w", err)
		}
		return Result{URL: bytesToDataURL(decoded), Backend: cfg.Backend, Model: cfg.Model}, nil
	}
	rawURL := strings.TrimSpace(item.URL)
	if rawURL == "" {
		return Result{}, fmt.Errorf("剧照生成返回为空")
	}
	dataURL, err = fetchToDataURL(ctx, client, cfg, rawURL)
	if err != nil {
		return Result{}, err
	}
	return Result{URL: dataURL, Backend: cfg.Backend, Model: cfg.Model}, nil
}

type imageRequest struct {
	Model          string `json:"model"`
	Prompt         string `json:"prompt"`
	Negative       string `json:"negative,omitempty"`
	N              int    `json:"n,omitempty"`
	Size           string `json:"size,omitempty"`
	ResponseFormat string `json:"response_format,omitempty"`
}

type imageResponse struct {
	Data []struct {
		URL     string `json:"url"`
		B64JSON string `json:"b64_json"`
	} `json:"data"`
}

func endpointURL(base, suffix string) (string, error) {
	parsed, err := url.Parse(strings.TrimRight(base, "/") + suffix)
	if err != nil || parsed.Scheme == "" || parsed.Host == "" {
		return "", fmt.Errorf("生图后端地址无效: %s", base)
	}
	return parsed.String(), nil
}

func fetchToDataURL(ctx context.Context, client *http.Client, cfg Config, rawURL string) (string, error) {
	if strings.HasPrefix(rawURL, "data:image/") {
		return rawURL, nil
	}
	if strings.HasPrefix(rawURL, "/") {
		base, err := url.Parse(cfg.BaseURL)
		if err != nil {
			return "", fmt.Errorf("生图后端地址无效: %w", err)
		}
		rel, err := url.Parse(rawURL)
		if err != nil {
			return "", fmt.Errorf("剧照地址无效: %w", err)
		}
		rawURL = base.ResolveReference(rel).String()
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return "", fmt.Errorf("构造剧照下载请求失败: %w", err)
	}
	if cfg.APIKey != "" {
		req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	}
	resp, err := client.Do(req)
	if err != nil {
		return "", fmt.Errorf("下载剧照失败: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("下载剧照失败（HTTP %d）", resp.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 32<<20))
	if err != nil {
		return "", fmt.Errorf("读取剧照文件失败: %w", err)
	}
	return bytesToDataURL(raw), nil
}

func bytesToDataURL(raw []byte) string {
	mime := http.DetectContentType(raw)
	if !strings.HasPrefix(mime, "image/") {
		mime = "image/png"
	}
	return "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(raw)
}

func compactError(raw []byte) string {
	text := strings.Join(strings.Fields(string(raw)), " ")
	if len(text) > 500 {
		text = text[:500] + "..."
	}
	if text == "" {
		return "后端未返回错误详情"
	}
	return text
}

func cleanTags(tags []string) []string {
	out := make([]string, 0, len(tags))
	seen := map[string]bool{}
	for _, tag := range tags {
		tag = strings.TrimSpace(tag)
		if tag == "" || seen[tag] {
			continue
		}
		seen[tag] = true
		out = append(out, tag)
		if len(out) == 8 {
			break
		}
	}
	return out
}
