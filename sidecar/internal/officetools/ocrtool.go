// ocrtool.go — ocr（提取图片/扫描件文字）的旁车移植。
//
// V4 源：internal/app/gaea_ocr.go 的 GaeaOCRText 四腿编排 + gaea_specialist_
// tools.go 的 ocrTool 壳。编排逐字移植（腿序/穿透/逐腿错误收集/腿序开关全部
// 原样）；缝两处：
//   - V4 的 engineMgr（模型中心引擎注册表）→ V5 读模型中心的
//     $DSH_HOME/storages/gaea-modelcenter/engines.json（herdsman baseUrl/enabled/
//     models，与 gaea-modelcenter lib/engines.js 同源同形）；文件缺席=herdsman
//     两腿如实不可用，本地腿照走。引擎绑定（V4 active_ocr_engine/model）V5 暂以
//     GAEA_OCR_ENGINE/GAEA_OCR_MODEL env 表达（模型中心「识图」能力消费接线是
//     活清单另一项，接上后此处换读共享 config 即可）；
//   - ocr.New 的 netclient 姻亲 → internal/ocr 已在拷入时换普通 http.Client。
package officetools

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"

	"strings"

	"gaea-sidecar/internal/docmd"
	"gaea-sidecar/internal/mcconfig"
	"gaea-sidecar/internal/ocr"
)

// OcrTool ocr 只读入口。
type OcrTool struct {
	workRoot string
}

// NewOcrTool 构造。
func NewOcrTool(workRoot string) *OcrTool {
	return &OcrTool{workRoot: workRoot}
}

// Name 工具名。
func (t *OcrTool) Name() string { return "ocr" }

// Description V4 原文 + V5 三句（路径口径；失败时给真实原因——2026-12-27；自动放大重试与本机 RapidOCR 兜底——fbmya7t2br-0）。
func (t *OcrTool) Description() string {
	return "提取图片/扫描件中的文字（OCR）：读取本地图片文件，调用本地 OCR 模型返回识别出的文本。" +
		"触发时机：用户发来图片/截图/扫描件附件且需要其中的文字、表格、票据内容时，主动使用本工具提取全文" +
		"（消息里自动注入的识图块只含画面理解与部分文字，全文提取以此工具为准）。" +
		"通常 2-5 秒/页，冷启动可能更久；不消耗主模型 token。image_path 支持工作区相对路径或绝对路径（建议绝对路径）。" +
		"引擎链逐腿尝试（本地 uocr2 → herdsman 兜底 → 本机 RapidOCR），全链失败且非发散/截断时自动 2× 放大重试一遍" +
		"（小字密集的流程图/地图 1:1 常识别空，放大版能读）；失败报错列出每条腿的真实原因。" +
		"识别失败时报错给真实原因，分三种：引擎没起来（未安装或服务无法拉起）；模型在这张图上发散（图纸、照片这类字少线多的图，模型读完能读的之后会原地重复——会带出发散前已识别的部分，不完整，别当全文；裁出文字区域再识别或改用识图引擎）；输出被截断或超时（内容确实长：裁成几块分别识别）。"
}

// Schema 入参 JSON Schema（V4 内容一致）。
func (t *OcrTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "image_path":{"type":"string","description":"图片文件路径（相对工作区或绝对路径），支持 png/jpg 等"},
  "language":{"type":"string","description":"可选：语言提示，如 chs/eng，默认自动"}
},
"required":["image_path"]
}`)
}

// Execute：腿链编排与 V4 GaeaOCRText 逐字一致。
func (t *OcrTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var p struct {
		ImagePath string `json:"image_path"`
		Language  string `json:"language"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("ocr: 参数无效: %w", err)
	}
	if strings.TrimSpace(p.ImagePath) == "" {
		return "", fmt.Errorf("ocr: image_path 不能为空")
	}
	base := newPathBase(t.workRoot, args, "image_path")
	imagePath := base.read(p.ImagePath)
	if _, err := os.Stat(imagePath); err != nil {
		return "", fmt.Errorf("图片不存在：%s%s", p.ImagePath, base.noAnchorNote(p.ImagePath))
	}
	localFirst, err := ocrLegLocalFirst()
	if err != nil {
		return "", err
	}

	herdsmanLegs := []ocrLeg{
		{"herdsman /v1/ocr", func() (string, error) { return t.herdsmanOCR(imagePath) }},
		{"herdsman parse", func() (string, error) { return t.herdsmanParseImage(imagePath) }},
	}
	localLeg := ocrLeg{"本地 OCR", func() (string, error) {
		// 引擎定点（V4 active_ocr_local 口径）：GAEA_OCR_ENGINE 非空时显式指定
		// 本地引擎（合法值仅 uocr2，仅该引擎 fail-closed，docmd 内判定）。
		if kind := strings.TrimSpace(os.Getenv("GAEA_OCR_ENGINE")); kind != "" {
			return docmd.OCRImageTextWithEngine(imagePath, kind)
		}
		return docmd.OCRImageText(imagePath)
	}}

	// 逐腿错误收集（V4 审计 P1 IN3-08）：全部不可用时回 Join 后的全量原因。
	chain := make([]ocrLeg, 0, 4)
	// 腿 1 指定引擎：模型中心 ocr 能力绑定优先（config.json capabilities.ocr，
	// 2026-12-14 能力消费接线），env（GAEA_OCR_ENGINE/GAEA_OCR_MODEL）兜底。
	if baseURL, model, models, ok := mcconfig.EngineForCapability("ocr"); ok {
		baseURL, model, models := baseURL, model, models
		chain = append(chain, ocrLeg{"指定引擎(模型中心 ocr 绑定 " + model + ")", func() (string, error) {
			return t.herdsmanOCRWithBase(baseURL, model, models, imagePath)
		}})
	} else if engine, model := os.Getenv("GAEA_OCR_ENGINE"), os.Getenv("GAEA_OCR_MODEL"); engine != "" || model != "" {
		engine, model := engine, model
		chain = append(chain, ocrLeg{"指定引擎(" + engine + "/" + model + ")", func() (string, error) {
			return t.herdsmanOCRWith(engine, model, imagePath)
		}})
	}
	if localFirst {
		chain = append(chain, localLeg)
		chain = append(chain, herdsmanLegs...)
	} else {
		chain = append(chain, herdsmanLegs...)
		chain = append(chain, localLeg)
	}
	// RapidOCR 兜底腿（fbmya7t2br-0 第二通道）：链尾——本机 python 有
	// rapidocr_onnxruntime 才参战（缺包如实报「未装」从略），清晰流程图/地图
	// 这类 uocr2 读空的图它常能读出。
	chain = append(chain, ocrLeg{"RapidOCR(本机 python 兜底)", func() (string, error) {
		return ocrRapidOCR(imagePath)
	}})

	// 逐腿收因（fbmy8k8yvj-0 噪音半句）：绑定/本地腿细列（含「读出空文本」
	// ——此前只记 err、空文本腿的原因不可见）；起落无常的 herdsman 兜底腿
	// 只报条数，不把整段连接噪音挤进回执。
	var errs []error
	fallbackMisses := 0
	for _, leg := range chain {
		text, err := leg.run()
		if err == nil && strings.TrimSpace(text) != "" {
			return strings.TrimSpace(text), nil
		}
		if strings.HasPrefix(leg.name, "herdsman ") {
			fallbackMisses++
			continue
		}
		if err != nil {
			errs = append(errs, fmt.Errorf("%s: %w", leg.name, err))
		} else {
			errs = append(errs, fmt.Errorf("%s: 读出空文本（图里可能没有文字层，或裁图里没有可识别文字）", leg.name))
		}
	}
	if len(errs) == 0 { // 所有腿都「成功但空文本」——防御性兜底
		return "", fmt.Errorf("所有 OCR 引擎均未识别出文字")
	}
	// 失败语义族（V4 batch2-plan B2）：OCR 失败后禁止编造文字内容。
	return "", fmt.Errorf("%v%s——OCR 失败：如实告知用户文字提取不可用及上述原因；不要凭图片内容猜测或编造文字；引擎不可用时提示用户检查 OCR 模型配置，配置好后可重试",
		errors.Join(errs...), joinOcrFallbackNote(fallbackMisses))
}

// joinOcrFallbackNote herdsman 兜底腿未参战/同败时的从略注记（0 条回空串）。
func joinOcrFallbackNote(n int) string {
	if n == 0 {
		return ""
	}
	return fmt.Sprintf("（另有 herdsman 兜底腿 %d 条未参战或同败，从略）", n)
}

// ocrLeg 是腿链的最小单元：名（错误前缀）+ 执行。
type ocrLeg struct {
	name string
	run  func() (string, error)
}

// ocrLegLocalFirst 解析 GAEA_OCR_LEG_ORDER（V4 同款语义，2026-10-29 实测拍板
// local-first 默认；herdsman-first 换速度；其他值 fail-closed）。
func ocrLegLocalFirst() (bool, error) {
	raw := strings.TrimSpace(os.Getenv("GAEA_OCR_LEG_ORDER"))
	switch {
	case raw == "", strings.EqualFold(raw, "local-first"), strings.EqualFold(raw, "local"):
		return true, nil
	case strings.EqualFold(raw, "herdsman-first"), strings.EqualFold(raw, "herdsman"):
		return false, nil
	}
	return false, fmt.Errorf("未知 GAEA_OCR_LEG_ORDER %q（可用：local-first / herdsman-first）", raw)
}

// mcHerdsmanEngine 读模型中心 engines.json 的 herdsman 行（mcconfig 共享读取器；
// 引擎嵌在 engines 键下——2026-12-14 修正此前读顶层永空的错法）。
func mcHerdsmanEngine() (string, bool, []string) {
	baseURL, enabled, models, ok := mcconfig.Engine("herdsman")
	if !ok {
		return "", false, nil
	}
	return baseURL, enabled, models
}

// herdsmanOCRWith 使用指定引擎和模型识别图片（模型名含 mineru/parse 走 parse）。
func (t *OcrTool) herdsmanOCRWith(engineID, modelID, imagePath string) (string, error) {
	if engineID == "" {
		engineID = "herdsman"
	}
	baseURL, enabled, models := mcHerdsmanEngine()
	if baseURL == "" || !enabled {
		return "", fmt.Errorf("OCR 引擎未启用: %s", engineID)
	}
	return t.herdsmanOCRWithBase(baseURL, strings.TrimSpace(modelID), models, imagePath)
}

// herdsmanOCRWithBase 指定端点+模型的识别（模型中心绑定腿与 env 腿共用；
// 模型空串时按能力标签从引擎模型列表挑）。
func (t *OcrTool) herdsmanOCRWithBase(baseURL, model string, models []string, imagePath string) (string, error) {
	if model == "" {
		var found bool
		model, found = pickHerdsmanModel(models, "ocr")
		if !found {
			return "", fmt.Errorf("引擎没有 OCR 模型")
		}
	}
	lower := strings.ToLower(model)
	if strings.Contains(lower, "mineru") || strings.Contains(lower, "parse") {
		return t.parseImageWith(baseURL, model, imagePath)
	}
	client := ocr.New(baseURL, model)
	result, err := client.RecognizeImageFile(imagePath)
	if err != nil {
		return "", err
	}
	return result.Text, nil
}

// herdsmanOCR 调用 Herdsman /v1/ocr（PaddleOCR）；未配置/未启用如实报错。
func (t *OcrTool) herdsmanOCR(imagePath string) (string, error) {
	baseURL, enabled, models := mcHerdsmanEngine()
	if baseURL == "" || !enabled {
		return "", fmt.Errorf("Herdsman 引擎未启用")
	}
	model := os.Getenv("HERDSMAN_OCR_MODEL")
	if strings.TrimSpace(model) == "" {
		var found bool
		model, found = pickHerdsmanModel(models, "ocr")
		if !found {
			// 默认兜底只用于「没配 models 列表」（列表判不了时用默认）；列表
			// 配了但没有 OCR 模型 = 配置意图明确（如只挂了 MinerU），按 V4 口径
			// 如实报错不发起调用（V4 gaea_ocr.go 同款；审计 U54/IN3-09 钉子——
			// 此前无条件回退默认模型，/v1/ocr 会被默认模型名空打）。
			if len(models) == 0 {
				model = ocr.DefaultOCRModel
			} else {
				return "", fmt.Errorf("Herdsman 模型列表中没有 OCR 模型")
			}
		}
	}
	client := ocr.New(baseURL, model)
	result, err := client.RecognizeImageFile(imagePath)
	if err != nil {
		return "", err
	}
	return result.Text, nil
}

// herdsmanParseImage 调用 Herdsman /v1/documents/parse 处理图片（MinerU）。
func (t *OcrTool) herdsmanParseImage(imagePath string) (string, error) {
	baseURL, enabled, models := mcHerdsmanEngine()
	if baseURL == "" || !enabled {
		return "", fmt.Errorf("Herdsman 引擎未启用")
	}
	model := os.Getenv("HERDSMAN_PARSE_MODEL")
	if strings.TrimSpace(model) == "" {
		var found bool
		model, found = pickHerdsmanModel(models, "parse")
		if !found {
			// 同 herdsmanOCR：默认兜底只用于没配列表；配了列表但没有解析模型
			// = 意图明确，如实报错（V4 同款）。
			if len(models) == 0 {
				model = ocr.DefaultParseModel
			} else {
				return "", fmt.Errorf("Herdsman 模型列表中没有文档解析模型")
			}
		}
	}
	return t.parseImageWith(baseURL, model, imagePath)
}

func (t *OcrTool) parseImageWith(baseURL, model, imagePath string) (string, error) {
	mode := strings.TrimSpace(os.Getenv("HERDSMAN_PARSE_MODE"))
	if mode == "" {
		mode = "pipeline"
	}
	client := ocr.New(baseURL, model)
	result, err := client.ParseDocument(ocr.ParseOptions{
		Model:  model,
		Path:   imagePath,
		Mode:   mode,
		Format: "json",
	})
	if err != nil {
		return "", err
	}
	text := strings.TrimSpace(result.Text)
	if text == "" {
		text = strings.TrimSpace(result.Markdown)
	}
	return text, nil
}

// pickHerdsmanModel 从引擎模型列表中挑出最匹配能力标签的模型（V4 同款）。
func pickHerdsmanModel(models []string, capability string) (string, bool) {
	for _, id := range models {
		l := strings.ToLower(id)
		switch capability {
		case "ocr":
			if strings.Contains(l, "paddleocr") || strings.Contains(l, "ocr") {
				return id, true
			}
		case "parse":
			if strings.Contains(l, "mineru") {
				return id, true
			}
		}
	}
	return "", false
}
