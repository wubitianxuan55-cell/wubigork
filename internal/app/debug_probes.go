package app

// debug_probes.go — 「图表进 docx」链的装机实测探针（2026-12-03，四坑批）。
//
// 纪律来源：传输链假设必须对真实环境实测，纯函数单测不算集成验证（当日 CDP
// 假设未实测翻车的教训）。GET /doc-chart-probe 在装机后的真实壳里把整条链走一遍：
//
//	echart_render 工具本体（与办公引擎同一装配工厂，对象形态 option=实弹挨挡的写法）
//	  → 事件桥 → 前端离屏渲染 → 回传 → 落盘 PNG（带 pHYs 物理分辨率）
//	  → office_generate 同一导出函数，markdown 用输出目录相对的图片引用 → docx
//
// 回报每一环的实测值：PNG 字节/分辨率/dpi、实际命中的 create_docx.py 来源、
// 认不认 --base-dir、docx 内嵌图数与落纸宽度。只写系统临时目录，用完即删。
// 监听在 127.0.0.1:18123 诊断口（仅本机回环）。

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"image/png"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/gaea/echartbridge"
	"github.com/gaea/gaea/internal/gaea/tool/builtin"
)

func addDocChartProbes(mux *http.ServeMux) {
	mux.HandleFunc("/doc-chart-probe", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		out := map[string]interface{}{"ok": false, "at": time.Now().Format(time.RFC3339)}
		defer func() {
			if r := recover(); r != nil {
				out["panic"] = r
			}
			_ = json.NewEncoder(w).Encode(out)
		}()
		dir, err := os.MkdirTemp("", "gaea-doc-chart-probe-")
		if err != nil {
			out["error"] = err.Error()
			return
		}
		defer func() { _ = os.RemoveAll(dir) }()

		// ── 环 1：echart_render 工具本体（缺省画布=文档契约 605px@x3）──
		start := time.Now()
		receipt, err := runEchartToolProbe(dir)
		out["echartMs"] = time.Since(start).Milliseconds()
		if err != nil {
			out["stage"] = "echart_render"
			out["error"] = err.Error()
			return
		}
		png, err := os.ReadFile(filepath.Join(dir, "probe.png"))
		if err != nil {
			out["stage"] = "echart_render 落盘"
			out["error"] = err.Error()
			return
		}
		pw, ph, pdpi := probePNGInfo(png)
		ink := probePNGInk(png)
		out["pngBytes"] = len(png)
		out["pngWidth"], out["pngHeight"], out["pngDpi"] = pw, ph, pdpi
		out["pngInkRatio"] = ink
		out["bridge"] = echartbridge.Snapshot()
		out["receipt"] = receipt
		if pdpi <= 0 {
			out["stage"] = "echart_render 分辨率"
			out["error"] = "PNG 未带物理分辨率（pHYs）"
			return
		}
		if ink < 0.005 {
			out["stage"] = "echart_render 白图"
			out["error"] = "PNG 几乎无墨：窗口不可见时渲染动画帧被挂起，导出早于绘制"
			return
		}

		// ── 环 2：office_generate 同一导出函数，输出目录相对的图片引用 ──
		start = time.Now()
		script := officeCreateDocxScript()
		out["docxScript"] = script
		out["docxScriptSource"] = docxScriptSource(script)
		out["docxBaseDirSupported"] = docxScriptSupports(script, "--base-dir")
		out["workspace"] = gaeaCwd()
		docx := filepath.Join(dir, "probe.docx")
		note, _, err := exportDocxNotes(ExportDeliverableInput{
			Markdown: "# 图表探针\n\n正文。\n\n![](probe.png)\n\n图 1-1 探针图\n",
			Template: "通用",
		}, "探针", docx)
		out["docxMs"] = time.Since(start).Milliseconds()
		if err != nil {
			out["stage"] = "office_generate 导出"
			out["error"] = err.Error()
			return
		}
		out["degradeNote"] = note
		images, widthCm, err := probeDocxImages(docx)
		if err != nil {
			out["stage"] = "docx 回读"
			out["error"] = err.Error()
			return
		}
		out["docxImages"] = images
		if widthCm > 0 {
			out["docxImageWidthCm"] = widthCm
		}
		if images < 1 {
			out["stage"] = "docx 内嵌图"
			out["error"] = "docx 未内嵌图片（相对路径未解析）"
			return
		}
		out["ok"] = true
	})
}

// runEchartToolProbe 用办公引擎同一装配工厂取 echart_render 本体，以对象形态
// option（实弹连续挨挡的写法）真跑一次，产物落 <dir>/probe.png。
func runEchartToolProbe(dir string) (string, error) {
	var echart interface {
		Name() string
		Execute(ctx context.Context, args json.RawMessage) (string, error)
	}
	probes := builtin.Workspace{Dir: dir}.Tools("echart_render")
	for _, t := range probes {
		if t.Name() == "echart_render" {
			echart = t
		}
	}
	if echart == nil {
		return "", os.ErrNotExist
	}
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	args := `{"option":{"title":{"text":"装机探针"},"xAxis":{"type":"category","data":["甲","乙","丙"]},"yAxis":{"type":"value"},"series":[{"type":"bar","data":[3,7,4]}]},"output":"probe.png"}`
	receipt, err := echart.Execute(ctx, json.RawMessage(args))
	if err != nil {
		return "", err
	}
	if _, err := os.Stat(filepath.Join(dir, "probe.png")); err != nil {
		return "", err
	}
	return receipt, nil
}

// probePNGInfo 读 PNG 的像素尺寸与 pHYs 物理分辨率（无 pHYs 时 dpi=0）。
func probePNGInfo(png []byte) (w, h, dpi int) {
	if len(png) < 24 || !bytes.HasPrefix(png, []byte("\x89PNG")) {
		return 0, 0, 0
	}
	w, h = int(binary.BigEndian.Uint32(png[16:20])), int(binary.BigEndian.Uint32(png[20:24]))
	if i := bytes.Index(png, []byte("pHYs")); i >= 4 && i+16 <= len(png) {
		dpi = int(float64(binary.BigEndian.Uint32(png[i+4:i+8]))*0.0254 + 0.5)
	}
	return w, h, dpi
}

// probePNGInk 非白像素占比（0..1）：白底图上的「墨」。接近 0 = 导出早于绘制
// （窗口不可见时 zrender 动画帧被挂起）的白图，尺寸/dpi 看着都正常，只有数墨才抓得住。
func probePNGInk(data []byte) float64 {
	img, err := png.Decode(bytes.NewReader(data))
	if err != nil {
		return -1
	}
	b := img.Bounds()
	total, inked := 0, 0
	for y := b.Min.Y; y < b.Max.Y; y += 2 { // 隔行采样足够
		for x := b.Min.X; x < b.Max.X; x += 2 {
			r, g, bl, _ := img.At(x, y).RGBA()
			total++
			if r>>8 < 235 || g>>8 < 235 || bl>>8 < 235 {
				inked++
			}
		}
	}
	if total == 0 {
		return 0
	}
	return float64(inked) / float64(total)
}

var probeExtentRe = regexp.MustCompile(`<wp:extent cx="(\d+)"`)

// probeDocxImages 数 docx 内嵌图（word/media）并取首图落纸宽度（cm）。
func probeDocxImages(path string) (int, float64, error) {
	zr, err := zip.OpenReader(path)
	if err != nil {
		return 0, 0, err
	}
	defer func() { _ = zr.Close() }()
	images, widthCm := 0, 0.0
	for _, f := range zr.File {
		if strings.HasPrefix(f.Name, "word/media/") {
			images++
		}
		if f.Name == "word/document.xml" && widthCm == 0 {
			rc, err := f.Open()
			if err != nil {
				return images, 0, err
			}
			body, _ := io.ReadAll(rc)
			_ = rc.Close()
			if m := probeExtentRe.FindSubmatch(body); m != nil {
				var cx uint64
				for _, ch := range m[1] {
					cx = cx*10 + uint64(ch-'0')
				}
				widthCm = float64(cx) / 360000
			}
		}
	}
	return images, widthCm, nil
}

// docxScriptSource 判定实际命中的 create_docx.py 来源（诊断用）：workspace=
// 工作区播种副本、bundled=随包内嵌、home=~/.gaea/skills、foreign=外厂目录
// （不应再出现）、unknown=其它。
func docxScriptSource(script string) string {
	if script == "" {
		return ""
	}
	if strings.HasPrefix(script, bundledSkillCacheRoot()) {
		return "bundled"
	}
	if home, err := os.UserHomeDir(); err == nil && home != "" {
		if strings.HasPrefix(script, filepath.Join(home, ".codex")) {
			return "foreign"
		}
		if strings.HasPrefix(script, filepath.Join(home, ".gaea")) {
			return "home"
		}
	}
	if ws := gaeaCwd(); ws != "" && strings.HasPrefix(script, ws) {
		return "workspace"
	}
	return "unknown"
}
