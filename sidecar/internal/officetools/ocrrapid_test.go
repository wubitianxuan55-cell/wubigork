// ocrrapid_test.go — RapidOCR 兜底腿（fbmya7t2br-0 第二通道）脚本级回归。
//
// rapidOCRScript 现在兼容两代返回形状（形状以装上的包源码为准）：
//   - rapidocr_onnxruntime 1.2.x（本机现装；该发行名 PyPI 到 1.2.3 封顶）：
//     RapidOCR()(img) 回 (res, elapse) 元组，res 是 [box, text, score] 列表
//     （rapid_ocr_api.py __call__ 末尾 fina_result = [[dt.tolist(), rec[0],
//     str(rec[1])] ...]）或 None（空读）；
//   - 对象代（rapidocr 2.x/3.x，rapidocr_onnxruntime 的后继发行名——PyPI 上
//     rapidocr 1.4.x 不存在，后继从 2.0.0 起）：回 RapidOCROutput 对象，txts
//     是 Optional[Tuple[str]]（2.0.7 rapidocr/utils/typings.py、3.10.1
//     rapidocr/utils/output.py），空读时 txts=None；检出框但识别没出文字时
//     回 det/cls 分支对象（无 txts 属性）→ 同空读。
//
// 用例两档：
//
//   - 替身档（默认全跑）：真 python 子进程跑真脚本文本（python -c 同生产调用
//     形态），PYTHONPATH 指到测试写的假 rapidocr_onnxruntime 模块（替身引擎
//     按形状回数据）——覆盖两代解析分支与负向对照（未知形状 fail-closed、
//     引擎抛错如实收因）。子进程钉 UTF-8（Windows Python 管道默认按代码页
//     编码；生产 runRapidOCR 未钉、开发机靠用户级 PYTHONUTF8=1 掩盖——那是
//     另一条已记档的顺带发现，本文件只在测试侧钉，不改生产行为）。
//
//   - 实弹档（GAEA_OFFICE_LIVE=1 才跑，默认关）：真 python + 真装包真识别，
//     PIL 造带字 PNG / 空白 PNG 各一遍（空白图回空串无 error）。跑法：
//
//     GAEA_OFFICE_LIVE=1 go test ./internal/officetools -run TestRunRapidOCR_LiveRealPackage -count=1
//
// rapidocr_onnxruntime 缺席时实弹档 Skip（兜底腿本来就是缺包如实从略）。
package officetools

import (
	"bytes"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

// rapidOCRFakeEngine 把一个假 rapidocr_onnxruntime 模块写进临时目录并设
// PYTHONPATH（替身引擎；返回 body 定义的返回值形状），随后钉 UTF-8 两键。
func rapidOCRFakeEngine(t *testing.T, body string) {
	t.Helper()
	if out, err := exec.Command("python", "-c", "print(1)").CombinedOutput(); err != nil {
		t.Skipf("本机没有可用的 python，替身用例跳过: %v %s", err, bytes.TrimSpace(out))
	}
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "rapidocr_onnxruntime.py"), []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PYTHONPATH", dir)
	t.Setenv("PYTHONUTF8", "1")
	t.Setenv("PYTHONIOENCODING", "utf-8")
}

// TestRunRapidOCR_TupleShapeLegacy 1.2.x 元组形状（[box, text, score] 列表 +
// elapse 元组）：逐行取 text。
func TestRunRapidOCR_TupleShapeLegacy(t *testing.T) {
	rapidOCRFakeEngine(t, `
class RapidOCR:
    def __call__(self, img):
        res = [
            [[[0, 0], [1, 0], [1, 1], [0, 1]], "混凝土", "0.98"],
            [[[2, 2], [3, 2], [3, 3], [2, 3]], "C30", "0.91"],
        ]
        return res, [0.1]
`)
	img := newOCRTestImage(t)
	got, err := runRapidOCR("python", img)
	if err != nil {
		t.Fatalf("runRapidOCR: %v", err)
	}
	if got != "混凝土\nC30" {
		t.Errorf("got %q, want %q", got, "混凝土\nC30")
	}
}

// TestRunRapidOCR_TupleShapeNoneEmpty 1.2.x 空读形状（(None, None)）：回空串
// 无 error（负向对照：空白图不出字、不报错）。
func TestRunRapidOCR_TupleShapeNoneEmpty(t *testing.T) {
	rapidOCRFakeEngine(t, `
class RapidOCR:
    def __call__(self, img):
        return None, None
`)
	img := newOCRTestImage(t)
	got, err := runRapidOCR("python", img)
	if err != nil {
		t.Fatalf("空读应无 error, got %v", err)
	}
	if got != "" {
		t.Errorf("空读应回空串, got %q", got)
	}
}

// TestRunRapidOCR_ObjectShapeTxts 对象代形状（rapidocr 2.x/3.x
// RapidOCROutput：txts 是 Optional[Tuple[str]]）：取 txts。
func TestRunRapidOCR_ObjectShapeTxts(t *testing.T) {
	rapidOCRFakeEngine(t, `
class _Out:
    txts = ("混凝土", "C30")
    boxes = None
    scores = (0.98, 0.91)

class RapidOCR:
    def __call__(self, img):
        return _Out()
`)
	img := newOCRTestImage(t)
	got, err := runRapidOCR("python", img)
	if err != nil {
		t.Fatalf("runRapidOCR: %v", err)
	}
	if got != "混凝土\nC30" {
		t.Errorf("got %q, want %q", got, "混凝土\nC30")
	}
}

// TestRunRapidOCR_ObjectShapeTxtsNone 对象代空读形状（txts=None，RapidOCROutput
// 的空读语义）：回空串无 error。
func TestRunRapidOCR_ObjectShapeTxtsNone(t *testing.T) {
	rapidOCRFakeEngine(t, `
class _Out:
    txts = None
    boxes = None
    scores = None

class RapidOCR:
    def __call__(self, img):
        return _Out()
`)
	img := newOCRTestImage(t)
	got, err := runRapidOCR("python", img)
	if err != nil {
		t.Fatalf("txts=None 空读应无 error, got %v", err)
	}
	if got != "" {
		t.Errorf("txts=None 空读应回空串, got %q", got)
	}
}

// TestRunRapidOCR_ObjectShapeDetOnly 对象代 det/cls 分支对象（检出框但识别没
// 出文字，3.10.1 main.py build_final_output 的 `return det_res`——无 txts 属性
// 的输出族）：按空读计，回空串无 error。
func TestRunRapidOCR_ObjectShapeDetOnly(t *testing.T) {
	rapidOCRFakeEngine(t, `
class _DetOut:
    boxes = "nonempty"
    scores = [1.0]

class RapidOCR:
    def __call__(self, img):
        return _DetOut()
`)
	img := newOCRTestImage(t)
	got, err := runRapidOCR("python", img)
	if err != nil {
		t.Fatalf("det/cls 分支对象应按空读计, got %v", err)
	}
	if got != "" {
		t.Errorf("det/cls 分支对象应回空串, got %q", got)
	}
}

// TestRunRapidOCR_UnknownShapeFailsClosed 未知返回形状 fail-closed（负向对照：
// 错误形状必须被拒，不得静默当空读）。
func TestRunRapidOCR_UnknownShapeFailsClosed(t *testing.T) {
	rapidOCRFakeEngine(t, `
class RapidOCR:
    def __call__(self, img):
        return "unexpected-string"
`)
	img := newOCRTestImage(t)
	_, err := runRapidOCR("python", img)
	if err == nil {
		t.Fatal("未知返回形状应 fail-closed 报错")
	}
	if !strings.Contains(err.Error(), "unsupported RapidOCR result shape") {
		t.Errorf("错误应点名未知形状, got %v", err)
	}
}

// TestRunRapidOCR_EngineErrorWrapped 引擎抛错如实收因（负向对照：runRapidOCR
// 把子进程失败包进「RapidOCR 执行失败」并带输出头部）。
func TestRunRapidOCR_EngineErrorWrapped(t *testing.T) {
	rapidOCRFakeEngine(t, `
class RapidOCR:
    def __call__(self, img):
        raise RuntimeError("boom")
`)
	img := newOCRTestImage(t)
	_, err := runRapidOCR("python", img)
	if err == nil {
		t.Fatal("引擎抛错应回 error")
	}
	for _, want := range []string{"RapidOCR 执行失败", "boom"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("错误 %q 缺少 %q", err.Error(), want)
		}
	}
}

// TestOcrRapidOCRSeams 兜底腿入口接线：lookup 给的解释器原样传给 run；缺包
// 报错如实上抛且不触 run（负向对照：缺包从略不改链序契约）。
func TestOcrRapidOCRSeams(t *testing.T) {
	savedLookup, savedRun := ocrRapidOCRLookup, ocrRapidOCRRun
	t.Cleanup(func() { ocrRapidOCRLookup, ocrRapidOCRRun = savedLookup, savedRun })

	// 在位：解释器与图片路径逐字透传
	ocrRapidOCRLookup = func() (string, error) { return "py-found", nil }
	runPy, runImg := "", ""
	ocrRapidOCRRun = func(py, img string) (string, error) {
		runPy, runImg = py, img
		return "识别文本", nil
	}
	got, err := ocrRapidOCR("img.png")
	if err != nil || got != "识别文本" {
		t.Fatalf("got %q, %v; want 识别文本, nil", got, err)
	}
	if runPy != "py-found" || runImg != "img.png" {
		t.Errorf("run 参数 = (%q, %q), want (py-found, img.png)", runPy, runImg)
	}

	// 缺包：lookup 的错误如实上抛，run 不触
	var runCalled bool
	ocrRapidOCRLookup = func() (string, error) {
		return "", errors.New("本机 python 没有 rapidocr_onnxruntime")
	}
	ocrRapidOCRRun = func(py, img string) (string, error) {
		runCalled = true
		return "", nil
	}
	_, err = ocrRapidOCR("img.png")
	if err == nil || !strings.Contains(err.Error(), "rapidocr_onnxruntime") {
		t.Fatalf("缺包错误应如实上抛, got %v", err)
	}
	if runCalled {
		t.Errorf("缺包时不得触 run")
	}
}

// newRapidOCRLiveImage 用 PIL 真画一张 PNG（活体样本；blank=true 时纯白底）。
// 字体 msyh.ttc 缺席时退 arial.ttf（样本文本只用 ASCII，两字体都可读）；两者
// 都没有（如非 Windows）就跳过。
func newRapidOCRLiveImage(t *testing.T, dir, name, text string, blank bool) string {
	t.Helper()
	img := filepath.Join(dir, name)
	cmd := exec.Command("python", "-c", `
import sys
from PIL import Image, ImageDraw, ImageFont
out, text, blank = sys.argv[1], sys.argv[2], sys.argv[3] == "1"
img = Image.new("RGB", (480, 140), "white")
if not blank:
    try:
        font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 40)
    except Exception:
        font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 40)
    ImageDraw.Draw(img).text((24, 48), text, font=font, fill="black")
img.save(out)
`, img, text, strconv.FormatBool(blank))
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Skipf("PIL 造样本图失败（字体或 PIL 版本问题）: %v %s", err, bytes.TrimSpace(out))
	}
	return img
}

// TestRunRapidOCR_LiveRealPackage 实弹：真 python + 真装包真识别（默认关）。
// 带字图读出锚点词；空白图回空串无 error。rapidocr_onnxruntime / PIL 缺席时
// Skip（不做硬前提）。
func TestRunRapidOCR_LiveRealPackage(t *testing.T) {
	if os.Getenv("GAEA_OFFICE_LIVE") == "" {
		t.Skip("实弹档：设 GAEA_OFFICE_LIVE=1 才跑（真 python + 真装包真识别，CPU 数秒）")
	}
	if out, err := exec.Command("python", "-c", "import rapidocr_onnxruntime").CombinedOutput(); err != nil {
		t.Skipf("真 python 没有 rapidocr_onnxruntime: %v %s", err, bytes.TrimSpace(out))
	}
	if out, err := exec.Command("python", "-c", "import PIL").CombinedOutput(); err != nil {
		t.Skipf("真 python 没有 PIL（造样本图需要）: %v %s", err, bytes.TrimSpace(out))
	}

	dir := t.TempDir()
	sample := newRapidOCRLiveImage(t, dir, "sample.png", "GAEA OCR 2027", false)
	blank := newRapidOCRLiveImage(t, dir, "blank.png", "", true)

	got, err := runRapidOCR("python", sample)
	if err != nil {
		t.Fatalf("带字图识别失败: %v", err)
	}
	for _, want := range []string{"GAEA", "2027"} {
		if !strings.Contains(got, want) {
			t.Errorf("识别结果 %q 缺少锚点词 %q", got, want)
		}
	}
	t.Logf("实弹识别 %d 字符: %s", len(got), got)

	blankGot, err := runRapidOCR("python", blank)
	if err != nil {
		t.Fatalf("空白图应回空串无 error, got %v", err)
	}
	if strings.TrimSpace(blankGot) != "" {
		t.Errorf("空白图应无识别文本, got %q", blankGot)
	}
}
