// ocrrapid.go — ocr 链的 RapidOCR 兜底腿（fbmya7t2br-0 第二通道）。
//
// 现场：清晰流程图/地图 uocr2 返回空文本，本机 python 的 rapidocr_onnxruntime
// 可稳定读出全部文字。本腿挂在链尾（uocr2/指定引擎/herdsman 都空了才走），
// python 缺包时如实报「未装」从略——不改链序契约，只是多一条腿。
package officetools

import (
	"fmt"
	"os/exec"
	"strings"
	"sync"
)

// rapidOCRPython 缓存的解释器路径（探测过 import 即可，进程内只探一次）。
var (
	rapidOCRMu     sync.Mutex
	rapidOCRCached string
	rapidOCRProbed bool

	// ocrRapidOCRLookup python 探测 seam（测试打桩）；ocrRapidOCRRun 执行 seam。
	ocrRapidOCRLookup = func() (string, error) { return resolveRapidOCRPY() }
	ocrRapidOCRRun    = func(py, imagePath string) (string, error) { return runRapidOCR(py, imagePath) }
)

// rapidOCRScript 识别脚本（argv[1]=图片路径）： RapidOCR 的结果是
// [box, text, score] 列表，逐行打印文本。
const rapidOCRScript = `import sys
from rapidocr_onnxruntime import RapidOCR
res, _elapse = RapidOCR()(sys.argv[1])
if res:
    print("\n".join(str(t) for _b, t, _s in res))
`

// resolveRapidOCRPY 找一个带 rapidocr_onnxruntime 的 python（先查缓存）。
func resolveRapidOCRPY() (string, error) {
	rapidOCRMu.Lock()
	defer rapidOCRMu.Unlock()
	if rapidOCRProbed {
		if rapidOCRCached == "" {
			return "", fmt.Errorf("本机 python 没有 rapidocr_onnxruntime（pip install rapidocr_onnxruntime 后可用此兜底通道）")
		}
		return rapidOCRCached, nil
	}
	rapidOCRProbed = true
	for _, py := range []string{"python", "python3"} {
		out, err := exec.Command(py, "-c", "import rapidocr_onnxruntime").CombinedOutput()
		if err == nil {
			rapidOCRCached = py
			return py, nil
		}
		_ = out
	}
	return "", fmt.Errorf("本机 python 没有 rapidocr_onnxruntime（pip install rapidocr_onnxruntime 后可用此兜底通道）")
}

// runRapidOCR 真跑（解释器 + 内联脚本 + 图片路径）。
func runRapidOCR(py, imagePath string) (string, error) {
	out, err := exec.Command(py, "-c", rapidOCRScript, imagePath).CombinedOutput()
	if err != nil {
		head := string(out)
		if len(head) > 200 {
			head = head[:200]
		}
		return "", fmt.Errorf("RapidOCR 执行失败: %w（%s）", err, strings.TrimSpace(head))
	}
	return strings.TrimSpace(string(out)), nil
}

// ocrRapidOCR 兜底腿入口。
func ocrRapidOCR(imagePath string) (string, error) {
	py, err := ocrRapidOCRLookup()
	if err != nil {
		return "", err
	}
	return ocrRapidOCRRun(py, imagePath)
}
