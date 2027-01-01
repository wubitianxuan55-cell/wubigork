// ocr_upscale.go — OCR 空文本的放大重试（fbmya7t2br-0）。
//
// 现场实证：1782×1262 的清晰流程图/地图 PNG，uocr2 引擎在跑但 1:1 识别返回空
// 文本；小字密集图（区域水文地质图类）放大后文字可辨。原图整链失败且非
// 发散/截断时，自动 2× CatmullRom 放大重试一次——发散/截断不重试（放大只会
// 加重：更多 token、更长输出），服务没起来不重试（放大救不了没引擎）。
package docmd

import (
	"errors"
	"fmt"
	"image"
	"image/png"
	"os"
	"strings"
	"unicode/utf8"

	xdraw "golang.org/x/image/draw"
)

// ocrUpscaleImage 2× 放大图片落临时 PNG（CatmullRom，与 map 瓦片同款重采样）。
// 解码失败 / 原图过大（放大后无意义或爆显存）返回空串——调用方跳过重试。
func ocrUpscaleImage(path string) string {
	f, err := os.Open(path)
	if err != nil {
		return ""
	}
	defer func() { _ = f.Close() }()
	img, _, err := image.Decode(f)
	if err != nil {
		return ""
	}
	b := img.Bounds()
	if b.Dx() <= 0 || b.Dy() <= 0 || b.Dx() > 3500 || b.Dy() > 3500 {
		return ""
	}
	dst := image.NewRGBA(image.Rect(0, 0, b.Dx()*2, b.Dy()*2))
	xdraw.CatmullRom.Scale(dst, dst.Bounds(), img, b, xdraw.Over, nil)
	tmp, err := os.CreateTemp("", "gaea-ocr-up-*.png")
	if err != nil {
		return ""
	}
	name := tmp.Name()
	if err := png.Encode(tmp, dst); err != nil {
		_ = tmp.Close()
		_ = os.Remove(name)
		return ""
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(name)
		return ""
	}
	return name
}

// ocrRetryWorthUpscale 引擎在跑而失败、且失败形态不是发散/截断（放大只会加重）
// 时才值得放大重试。legErrs 为空 = 引擎没起来，也不重试。
func ocrRetryWorthUpscale(legErrs []string) bool {
	if len(legErrs) == 0 {
		return false
	}
	joined := strings.Join(legErrs, "；")
	return !strings.Contains(joined, errOCRDegenerate.Error()) &&
		!strings.Contains(joined, errOCRTruncated.Error())
}

// ocrImageTextOnce ocrImageTextUncached 的单遍引擎链（原图与放大版共用）。
// legErrs 供放大重试的判定用（err 非 nil 时才有意义）。
func ocrImageTextOnce(path string, kinds []string) (text string, legErrs []string, err error) {
	for _, kind := range kinds {
		p, perr := NewOCRProvider(kind)
		if perr != nil {
			continue // kind 已校验，防御性跳过
		}
		// 进度事件：引擎拉起（uocr2 冷启动可达分钟级，进度价值最大的阶段）。
		emitOCRProgress(OCRProgressEvent{Path: path, Engine: kind, Stage: OCRStageEngineStart, Total: 1})
		t, e := p.ExtractImage(path)
		if e == nil && strings.TrimSpace(t) != "" {
			emitOCRDone(path, kind, utf8.RuneCountInString(t))
			return t, nil, nil
		}
		switch {
		case errors.Is(e, errOCRServiceDown):
			// 引擎没起来：不记原因，下面按「不可用」报。
		case e != nil:
			legErrs = append(legErrs, fmt.Sprintf("%s：%v", kind, e))
		default:
			legErrs = append(legErrs, fmt.Sprintf("%s：引擎返回空文本", kind))
		}
	}
	var unavailable error
	if len(legErrs) > 0 {
		unavailable = fmt.Errorf("本地 OCR（%s）在跑，但没认出这张图——%s%s",
			strings.Join(kinds, "/"), strings.Join(legErrs, "；"), ocrImageFailHint(legErrs))
	} else {
		unavailable = ocrUnavailableError(kinds)
	}
	emitOCRProgress(OCRProgressEvent{Path: path, Stage: OCRStageFailed, Total: 1, Err: unavailable.Error()})
	return "", legErrs, unavailable
}
