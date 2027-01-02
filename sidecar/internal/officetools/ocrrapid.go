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

// rapidOCRScript 识别脚本（argv[1]=图片路径），兼容两代返回形状（形状以装上
// 的包源码为准，实测记录见 ocrrapid_test.go 头注）：
//   - 1.2.x（rapidocr_onnxruntime，现装）：回 (res, elapse) 元组，res 是
//     [box, text, score] 列表（rapid_ocr_api.py __call__ 末尾 fina_result =
//     [[dt.tolist(), rec[0], str(rec[1])] ...]）或 None（空读）；
//   - 对象代（rapidocr 2.x/3.x，rapidocr_onnxruntime 的后继发行名；PyPI 上
//     1.4.x 不存在）：回 RapidOCROutput 对象，txts 是 Optional[Tuple[str]]
//     （2.0.7 rapidocr/utils/typings.py、3.10.1 rapidocr/utils/output.py），
//     空读时 txts=None；检出框但识别没出文字时回 det/cls 分支对象（无 txts
//     属性）→ 同空读。
//
// 识别文本逐行打到 stdout（脚本内钉 UTF-8 + \n 行尾——Windows python 管道
// 默认按代码页编码且行尾翻译成 \r\n）；未知形状 fail-closed 报错（腿链如实
// 收因），失败先打一行紧凑原因再抛（错误回执只收 200 字符头部）。
const rapidOCRScript = `import os
import sys

# 调用方按字节收 stdout——Windows python 管道默认按代码页编码（没设用户级
# PYTHONUTF8 的机器上是 gbk）且行尾翻译成 \r\n，钉 UTF-8 + \n：中文与生僻字
# 不乱码不炸，多行文本行尾干净。
sys.stdout.reconfigure(encoding="utf-8", newline="\n")

_NO_ATTR = object()


def _texts_from(res):
    # 两代返回形状归一成文本列表（形状以装上的包源码为准，不凭记忆）：
    #   1.2.x：RapidOCR()(img) 回 (res, elapse) 元组；res 是 [box, text, score]
    #          列表（rapid_ocr_api.py __call__ 末尾 fina_result =
    #          [[dt.tolist(), rec[0], str(rec[1])] ...]）或 None（空读）。
    #   对象代（rapidocr 2.x/3.x，rapidocr_onnxruntime 的后继发行名）：回
    #          RapidOCROutput 对象，txts 是 Optional[Tuple[str]]（2.0.7
    #          rapidocr/utils/typings.py、3.10.1 rapidocr/utils/output.py），
    #          空读时 txts=None；检出框但识别没出文字时回 det/cls 分支对象
    #          （无 txts 属性）→ 同空读。
    if res is None:
        return []
    txts = getattr(res, "txts", _NO_ATTR)
    if txts is not _NO_ATTR:
        return [] if txts is None else [str(t) for t in txts]
    if isinstance(res, (list, tuple)):
        texts = []
        for item in res:
            if isinstance(item, (list, tuple)) and len(item) >= 2:
                texts.append(str(item[1]))  # [box, text, score] 取 text
        return texts
    if hasattr(res, "boxes") or hasattr(res, "cls_res"):
        return []  # RapidAI 输出族其余对象：没出文字，按空读计
    raise SystemExit("unsupported RapidOCR result shape: %s" % type(res).__name__)


# 对象代引擎（rapidocr 2.x/3.x）往 stderr 打运行日志（3.10.1 构造期 9 行 INFO
# ——且 RapidOCR() 构造会重建 logger 把级别打回 INFO，logging 层面压不住），
# 而调用方按 CombinedOutput 收 stdout+stderr，不压会把日志混进识别文本。
# 构造与识别全程把 fd2 指到 devnull；异常路径先恢复再抛，traceback 仍可见。
# 1.2.3 无任何 stderr 输出，此重定向对它是无害空操作。
_exc = None
_devnull = os.open(os.devnull, os.O_WRONLY)
_saved = os.dup(2)
os.dup2(_devnull, 2)
try:
    from rapidocr_onnxruntime import RapidOCR

    engine = RapidOCR()
    out = engine(sys.argv[1])
    res = out[0] if isinstance(out, tuple) else out  # 1.2.x 元组取 res；对象代原样
    texts = _texts_from(res)
except BaseException as e:
    _exc = e
finally:
    os.dup2(_saved, 2)
    os.close(_saved)
    os.close(_devnull)

if _exc is not None:
    # 紧凑错误行放 stderr 最前——调用方的错误回执只收 200 字符头部，路径很长
    # 的 traceback 会把真正的失败原因挤掉。
    sys.stderr.write("RapidOCR 脚本异常: %s: %s\n" % (type(_exc).__name__, _exc))
    raise _exc

if texts:
    print("\n".join(texts))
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
