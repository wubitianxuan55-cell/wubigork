package app

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"image"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/ai"
	"github.com/gaea/gaea/internal/gaea/tool"
)

// imageGenTool 生图工具：让 gaea 智能体像 Codex 一样自行生成图片。
// 复用模型中心的图片后端（xAI / Herdsman / ComfyUI），
// 结果保存到工作区 .gaea/uploads/ 并返回文件路径。
type imageGenTool struct {
	a *App
	// mediaRoot 媒体根注入缝（2026-11-15 众神殿首刀媒体分档，pan_1794754879290）：
	// nil=gaeaCwd() 办公现状逐字节；图文引擎（wenxueBaseTools）注入 wenxueWorkspace
	// ——图文会话生成图落小说目录 .gaea/uploads/，不再写错书。
	mediaRoot func() string
}

// root 落盘根解析（nil 缝=办公 gaeaCwd 现状）。
func (t imageGenTool) root() string {
	if t.mediaRoot != nil {
		return t.mediaRoot()
	}
	return gaeaCwd()
}

func (t imageGenTool) Name() string { return "image_gen" }

func (t imageGenTool) Description() string {
	return "生成图片：根据文字描述生成一张或多张图片，保存为 PNG/JPG 到工作区 .gaea/uploads/ 并返回文件路径。支持指定尺寸、数量、随机种子和 LoRA；ref_images 提供参考图时走图生图（效果图垫底图/风格参照，仅 ComfyUI/herdsman 后端支持，xAI/GLM 仅文生图会诚实报错）。带文字的流程图/框架图/布置图不要用本工具（中文会乱码），改走 diagram_gen/site_plan。云端生成通常几十秒到数分钟。"
}

func (t imageGenTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "prompt":{"type":"string","description":"图片内容描述（英文效果通常更好）"},
  "negative":{"type":"string","description":"可选：负面提示词，描述不希望出现的内容"},
  "ref_images":{"type":"array","items":{"type":"string"},"description":"可选：参考图（图生图），最多 4 张；工作区相对/绝对路径或 data URL。仅 ComfyUI/herdsman 后端支持；提供即走图生图，效果=垫底图/风格参照"},
  "denoise":{"type":"number","description":"可选：图生图重绘幅度 0-1（默认 0.65，低值更贴近参考图；仅 ComfyUI 消费）"},
  "size":{"type":"string","description":"可选：尺寸，如 1024x1024 / 1024x1792（仅 ComfyUI 后端支持）"},
  "model":{"type":"string","description":"可选：图片模型名，默认使用模型中心配置"},
  "n":{"type":"integer","description":"可选：生成数量（默认1）","minimum":1,"maximum":4},
  "seed":{"type":"integer","description":"可选：随机种子，相同种子+提示词可复现结果"},
  "lora":{"type":"string","description":"可选：LoRA 文件名（逗号分隔多个）"}
},
"required":["prompt"]
}`)
}

func (t imageGenTool) ReadOnly() bool { return false }

func (t imageGenTool) CompactDescription() string {
	return "生成图片并保存到工作区.gaea/uploads/,返回文件路径"
}

func (t imageGenTool) CompactSchema() json.RawMessage {
	return json.RawMessage(`{"type":"object","properties":{"prompt":{"type":"string"},"negative":{"type":"string"},"ref_images":{"type":"array","items":{"type":"string"}},"denoise":{"type":"number"},"size":{"type":"string"},"model":{"type":"string"},"n":{"type":"integer"},"seed":{"type":"integer"}},"required":["prompt"]}`)
}

func (t imageGenTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Prompt    string   `json:"prompt"`
		Negative  string   `json:"negative"`
		RefImages []string `json:"ref_images"`
		Denoise   float64  `json:"denoise"`
		Size      string   `json:"size"`
		Model     string   `json:"model"`
		N         int      `json:"n"`
		Seed      int      `json:"seed"`
		Lora      string   `json:"lora"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("invalid args: %w", err)
	}
	if strings.TrimSpace(p.Prompt) == "" {
		return "", fmt.Errorf("prompt 不能为空")
	}
	if p.N <= 0 {
		p.N = 1
	}
	if p.N > 4 {
		p.N = 4
	}
	if p.Seed == 0 {
		p.Seed = int(time.Now().UnixNano() % 1000000)
	}
	// 参考图接线（2026-11-30 方案档图件质量批刀③，三刀方案悬置的 A 刀）：
	// 底层管线 img2img/qedit 早已全支持（画室/角色库在用），agent 工具面此前
	// 只暴露纯文生图。后端能力差异 upfront 诚实报错（不静默丢参考图）：
	// xAI（含空缺省）与 GLM 仅文生图；ComfyUI/herdsman 支持图生图。
	wantRef := len(p.RefImages) > 0
	switch {
	case wantRef && (t.a.cfg.ImageBackend == "" || t.a.cfg.ImageBackend == ai.ImageBackendTypeXAI):
		return "", fmt.Errorf("当前图片后端 xAI 只支持纯文生图，不支持参考图/图生图。" +
			"带底图/文字的图件请改走 site_plan（布置图叠绘）或 diagram_gen（流程框架图）；" +
			"确需图生图请在模型中心把图片后端切到 ComfyUI/herdsman")
	case wantRef && t.a.cfg.ImageBackend == ai.ImageBackendTypeGLM:
		return "", fmt.Errorf("当前图片后端 GLM 仅支持文生图。" +
			"带底图/文字的图件请改走 site_plan（布置图叠绘）或 diagram_gen（流程框架图）；" +
			"确需图生图请在模型中心把图片后端切到 ComfyUI/herdsman")
	}
	if len(p.RefImages) > 4 {
		return "", fmt.Errorf("ref_images 最多 4 张，当前 %d 张", len(p.RefImages))
	}
	refURLs := make([]string, 0, len(p.RefImages))
	for _, rp := range p.RefImages {
		u, err := imageRefDataURL(t.root(), rp)
		if err != nil {
			return "", fmt.Errorf("参考图 %q 不可用: %w", rp, err)
		}
		refURLs = append(refURLs, u)
	}
	model := t.a.cfg.ImageModel
	if p.Model != "" {
		model = p.Model
	}
	req := &ai.ImageGenerationRequest{
		Model: model,
		// S1.5-B play 内容护栏：image_safe_mode 提交前注入提示词安全段
		// （后端无 NSFW 透传字段，按后端能力缺省关；未配置 = 提示词原样）。
		Prompt:   applyImageSafeMode(p.Prompt, playGuardrails().ImageSafeMode),
		Negative: p.Negative,
		N:        p.N,
		Size:     p.Size,
		Seed:     p.Seed,
		Lora:     p.Lora,
	}
	if len(refURLs) > 0 {
		// 图生图口径与画室一致：InitImage=首张参考图，全量进 RefImages
		// （qedit/edit 路线按槽消费）；denoise 未给时留 0，ComfyUI 端缺省 0.65。
		req.Mode = "img2img"
		req.InitImage = refURLs[0]
		req.RefImages = refURLs
		if p.Denoise > 0 && p.Denoise <= 1 {
			req.Denoise = p.Denoise
		}
	}
	// 非 ComfyUI 后端不接受 size 参数（xAI 返回 400）。
	// 3.0 Step 3d #5：后端判定引用注册表 kind 常量（ai.ImageBackendKindComfyUI），
	// 不再出现裸字符串硬编码；cfg.ImageBackend 仍由配置驱动。
	if t.a.cfg.ImageBackend != ai.ImageBackendKindComfyUI {
		req.Size = ""
	}
	// 生图卡（2026-11-20 用户拍板：办公/文学板块生图+前端状态卡）：wire-only
	// 事件驱动（与 OCR 大卡同通道 a.emit，不进账本不消费 seq），前端按 id
	// upsert 一张卡：running（数十秒到分钟级）→ done（文件清单）/failed。
	genID := fmt.Sprintf("imggen-%d", time.Now().UnixNano())
	emitGen := func(stage string, files []string, errMsg string) {
		promptClip := p.Prompt
		if r := []rune(promptClip); len(r) > 120 {
			promptClip = string(r[:120]) + "…"
		}
		t.a.emit("gaea-event", map[string]interface{}{
			"kind": "imagegen_progress",
			"imagegen": map[string]interface{}{
				"id": genID, "prompt": promptClip, "model": model, "n": p.N,
				"stage": stage, "files": files, "err": errMsg,
			},
		})
	}
	emitGen("running", nil, "")
	resp, err := t.a.clientRef().GenerateImage(ctx, req)
	if err != nil {
		emitGen("failed", nil, err.Error())
		return "", fmt.Errorf("生图失败: %w", err)
	}
	if len(resp.Data) == 0 {
		emitGen("failed", nil, "API 返回空结果")
		return "", fmt.Errorf("生图失败：API 返回空结果")
	}

	var out []string
	var files []string
	sizeMismatch := false
	for i, d := range resp.Data {
		dataURL := d.URL
		if dataURL == "" {
			dataURL = d.B64JSON
		}
		if dataURL == "" {
			out = append(out, fmt.Sprintf("[%d] 无图片数据", i+1))
			continue
		}
		rel, err := saveGenImage(t.root(), dataURL)
		if err != nil {
			out = append(out, fmt.Sprintf("[%d] 保存失败: %v", i+1, err))
			continue
		}
		files = append(files, rel)
		extra := ""
		if d.RevisedPrompt != "" {
			extra = "（模型润色提示词）"
		}
		// fb 批 P2-6：逐张补实际像素尺寸——xAI 等后端会把请求档位归并
		//（实测请求 1344x768 实得 1248x832），此前回执不说明差异。解码
		// 失败（冷门格式）如实省略，不伪造。
		if w, h, ok := imageDims(t.root(), rel); ok {
			extra += fmt.Sprintf(" 实际 %dx%d", w, h)
			if p.Size != "" && fmt.Sprintf("%dx%d", w, h) != p.Size {
				sizeMismatch = true
			}
		}
		out = append(out, fmt.Sprintf("[%d] [%s](%s)%s", i+1, filepath.Base(rel), rel, extra))
	}
	// fb 批 P2-6：头部交代后端/模型，尺寸与请求不符时显式归因档位归并。
	head := fmt.Sprintf("生图完成（后端=%s · 模型=%s · %d 张）", backendLabel(t.a.cfg.ImageBackend), model, len(files))
	if p.Size != "" {
		if sizeMismatch {
			head += fmt.Sprintf("，请求尺寸 %s 与实际不符（后端档位归并，以上方逐张实际尺寸为准）", p.Size)
		} else {
			head += fmt.Sprintf("，请求尺寸 %s", p.Size)
		}
	}
	emitGen("done", files, "")
	return head + "，文件：\n" + strings.Join(out, "\n"), nil
}

// backendLabel 生图后端显示名（空=xAI 缺省，其余原样）。
func backendLabel(backend string) string {
	if strings.TrimSpace(backend) == "" {
		return "xAI(缺省)"
	}
	return backend
}

// imageDims 读图片实际像素尺寸；打不开/不认识的格式返回 false（回执省略）。
func imageDims(baseDir, rel string) (int, int, bool) {
	f, err := os.Open(filepath.Join(baseDir, filepath.FromSlash(rel)))
	if err != nil {
		return 0, 0, false
	}
	defer func() { _ = f.Close() }()
	cfg, _, err := image.DecodeConfig(f)
	if err != nil || cfg.Width <= 0 || cfg.Height <= 0 {
		return 0, 0, false
	}
	return cfg.Width, cfg.Height, true
}

// imageRefDataURL 参考图统一换装成 data URL（后端管线只吃 data URL）：
// data URL 原样透传；本地文件按工作区根解析（绝对路径原样、相对路径 join
// 根，join 后不存在时回退按进程 cwd 的原始相对路径再试一次），按扩展名定
// MIME。找不到/读不动时如实报错，不静默降级成纯文生图。
func imageRefDataURL(baseDir, ref string) (string, error) {
	ref = strings.TrimSpace(ref)
	if ref == "" {
		return "", fmt.Errorf("参考图路径为空")
	}
	if strings.HasPrefix(ref, "data:") {
		return ref, nil
	}
	path := ref
	if !filepath.IsAbs(path) {
		path = filepath.Join(baseDir, ref)
		if _, err := os.Stat(path); err != nil {
			if _, err2 := os.Stat(ref); err2 == nil {
				path = ref // 兜底：进程 cwd 下的相对路径（工作区根=cwd 的常态）
			} else {
				return "", fmt.Errorf("文件不存在（工作区根 %s 下）: %s", baseDir, ref)
			}
		}
	}
	b, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	mime := "image/png"
	switch strings.ToLower(filepath.Ext(path)) {
	case ".jpg", ".jpeg":
		mime = "image/jpeg"
	case ".webp":
		mime = "image/webp"
	case ".gif":
		mime = "image/gif"
	}
	return "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(b), nil
}

// saveGenImage 把图片 data URL 保存到工作区 .gaea/uploads/，
// 返回相对工作区的路径（如 .gaea/uploads/gen-xxx.png）。
func saveGenImage(baseDir, dataURL string) (string, error) {
	mime := "image/png"
	payload := dataURL
	if strings.HasPrefix(dataURL, "data:") {
		comma := strings.Index(dataURL, ",")
		if comma < 0 {
			return "", fmt.Errorf("无效的 data URL")
		}
		header := dataURL[:comma]
		mime = strings.TrimSuffix(strings.TrimPrefix(header, "data:"), ";base64")
		payload = dataURL[comma+1:]
	}
	ext := ".png"
	switch {
	case strings.Contains(mime, "jpeg"), strings.Contains(mime, "jpg"):
		ext = ".jpg"
	case strings.Contains(mime, "webp"):
		ext = ".webp"
	case strings.Contains(mime, "gif"):
		ext = ".gif"
	}
	b, err := base64.StdEncoding.DecodeString(payload)
	if err != nil {
		return "", fmt.Errorf("图片 base64 解码失败: %w", err)
	}
	dir := filepath.Join(baseDir, ".gaea", "uploads")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	name := fmt.Sprintf("gen-%d%s", time.Now().UnixNano(), ext)
	rel := filepath.ToSlash(filepath.Join(".gaea", "uploads", name))
	if err := os.WriteFile(filepath.Join(dir, name), b, 0o644); err != nil {
		return "", err
	}
	return rel, nil
}

var _ tool.Tool = imageGenTool{}
