package builtin

import (
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"image"
	"image/color"
	"image/png"
	"strings"
	"testing"
	"time"

	"github.com/gaea/gaea/internal/gaea/echartbridge"
)

// ── 事件桥快失败与哨兵（2026-12-03 实弹四坑之①：三单干等 60 秒零日志）──
// 本组必须是包内首个触桥的测试：快失败断言依赖「尚未收到过挂载哨兵」这一
// 进程态；若日后有测试先触桥，本测试会红——那正是在提醒别让快失败失效。

func TestEchartBridgeUnmountedFastFail(t *testing.T) {
	echartbridge.SetEmitter(func(echartbridge.Job) {})
	t.Cleanup(func() { echartbridge.SetEmitter(nil) })
	before := echartbridge.Snapshot()

	start := time.Now()
	_, err := echartbridge.Render(context.Background(), echartbridge.Job{Option: "{}"})
	if !errors.Is(err, echartbridge.ErrNotMounted) {
		t.Fatalf("未挂载应快失败 ErrNotMounted， got: %v", err)
	}
	if time.Since(start) > 3*time.Second {
		t.Errorf("未挂载应立即返回，实际等了 %v", time.Since(start))
	}
	if after := echartbridge.Snapshot(); after.JobsEmitted != before.JobsEmitted {
		t.Errorf("未挂载不得发单: before=%d after=%d", before.JobsEmitted, after.JobsEmitted)
	}

	echartbridge.SetEmitter(nil)
	if _, err := echartbridge.Render(context.Background(), echartbridge.Job{Option: "{}"}); err != echartbridge.ErrNotReady {
		t.Errorf("发射器未接线应 ErrNotReady，got: %v", err)
	}
	if echartbridge.Snapshot().EmitterSet {
		t.Error("SetEmitter(nil) 后诊断位 EmitterSet 应为 false")
	}
	echartbridge.SetEmitter(func(echartbridge.Job) {})
	if !echartbridge.Snapshot().EmitterSet {
		t.Error("接线后诊断位 EmitterSet 应为 true（旧实现从不置位，诊断口恒报 false）")
	}
}

func TestEchartBridgeMountPing(t *testing.T) {
	before := echartbridge.Snapshot()
	if echartbridge.Resolve(echartbridge.MountPingID, "", "") {
		t.Error("哨兵不是渲染单，Resolve 应返回 false")
	}
	after := echartbridge.Snapshot()
	if after.MountPings != before.MountPings+1 || !echartbridge.Mounted() {
		t.Errorf("哨兵应计入 MountPings: before=%+v after=%+v", before, after)
	}
	if after.JobsResolved != before.JobsResolved || after.JobsErrored != before.JobsErrored {
		t.Error("哨兵不得计入渲染回执")
	}
}

func TestEchartBridgeTimeoutCarriesSnapshot(t *testing.T) {
	echartbridge.SetEmitter(func(echartbridge.Job) {})
	t.Cleanup(func() { echartbridge.SetEmitter(nil) })
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	_, err := echartbridge.Render(ctx, echartbridge.Job{Option: "{}"})
	if err == nil || !strings.Contains(err.Error(), "渲染等待超时") || !strings.Contains(err.Error(), "监听者已挂载") {
		t.Errorf("超时错误应带桥快照，got: %v", err)
	}
}

// ── 纯函数面：入参钳制与事件桥任务组装/回填 ─────────────────────────────

func TestParseEchartRenderInput(t *testing.T) {
	asString := func(option string) json.RawMessage {
		raw, _ := json.Marshal(map[string]any{"option": option})
		return raw
	}

	p, err := parseEchartRenderInput(asString(`{"series":[{"type":"bar","data":[1,2]}]}`))
	if err != nil {
		t.Fatalf("合法 option 应通过: %v", err)
	}
	// 文档契约缺省：605px≈16cm 版心、×3≈288dpi
	if p.Output != "echart.png" || p.Width != echartDocWidthPx || p.Height != echartDocHeightPx || p.PixelRatio != echartDocPixelRatio || p.Background != "#ffffff" {
		t.Errorf("缺省值不符: %+v", p)
	}
	if echartDocWidthPx != 605 || echartDocPixelRatio != 3 {
		t.Errorf("文档契约常量被改动（605px=16cm 版心 / ×3≈288dpi）: %d %d", echartDocWidthPx, echartDocPixelRatio)
	}

	// 对象形态（模型第一直觉；旧实现报 cannot unmarshal object into string）
	raw, _ := json.Marshal(map[string]any{"option": map[string]any{"series": []any{map[string]any{"type": "bar", "data": []int{1, 2}}}, "title": map[string]any{"text": "甲"}}})
	pObj, err := parseEchartRenderInput(raw)
	if err != nil {
		t.Fatalf("对象形态 option 应通过: %v", err)
	}
	if !json.Valid([]byte(pObj.Option)) || !strings.HasPrefix(pObj.Option, "{") || !strings.Contains(pObj.Option, `"title"`) {
		t.Errorf("对象形态应原样采用为 option JSON: %q", pObj.Option)
	}

	if _, err := parseEchartRenderInput(asString(`  `)); err == nil {
		t.Error("空 option 应拒绝")
	}
	if _, err := parseEchartRenderInput(json.RawMessage(`{"option":null}`)); err == nil {
		t.Error("null option 应拒绝")
	}
	if _, err := parseEchartRenderInput(asString(`{"series":[`)); err == nil {
		t.Error("非法 JSON 应拒绝")
	}
	if _, err := parseEchartRenderInput(asString(`[1,2]`)); err == nil {
		t.Error("非对象根应拒绝")
	}
	if _, err := parseEchartRenderInput(json.RawMessage(`{"option":123}`)); err == nil {
		t.Error("标量 option 应拒绝")
	}

	huge := `{"a":"` + strings.Repeat("x", 200<<10) + `"}`
	if _, err := parseEchartRenderInput(asString(huge)); err == nil {
		t.Error("超字节上限 option 应拒绝")
	}

	over, _ := json.Marshal(map[string]any{"option": `{"series":[]}`, "width": 1, "height": 99999, "pixel_ratio": 9, "background": "not a color; drop table"})
	if _, err := parseEchartRenderInput(over); err == nil {
		t.Error("越界尺寸/非法颜色应拒绝")
	}
}

// WritePaths 只认 output：option 形态错误不得在路径策略层被挡（旧实现把
// 「option 传对象」报成 blocked by path access policy）。
func TestEchartRenderWritePathsLenient(t *testing.T) {
	c := echartRender{}
	paths, err := c.WritePaths(json.RawMessage(`{"option":{"series":[]},"output":"测试输出/a.png"}`))
	if err != nil || len(paths) != 1 || !strings.HasSuffix(paths[0], "测试输出/a.png") {
		t.Errorf("对象形态 option 的写路径应正常解析: %v %v", paths, err)
	}
	paths, err = c.WritePaths(json.RawMessage(`{"option":123,"output":"b.png"}`))
	if err != nil || len(paths) != 1 || !strings.HasSuffix(paths[0], "b.png") {
		t.Errorf("option 非法时写路径仍按 output 解析（参数错误留给 Execute）: %v %v", paths, err)
	}
	paths, err = c.WritePaths(json.RawMessage(`{not json`))
	if err != nil || len(paths) != 1 || !strings.HasSuffix(paths[0], "echart.png") {
		t.Errorf("整体非法 JSON 应回退缺省落点: %v %v", paths, err)
	}
	// 与 Execute 的落点恒一致：严格解析成功时的 output 等于宽松解析结果
	strict, err := parseEchartRenderInput(json.RawMessage(`{"option":{"series":[]},"output":"c.png"}`))
	if err != nil || strict.Output != "c.png" {
		t.Fatalf("严格解析: %+v %v", strict, err)
	}
	paths, _ = c.WritePaths(json.RawMessage(`{"option":{"series":[]},"output":"c.png"}`))
	if paths[0] != resolveIn("", strict.Output) {
		t.Errorf("写路径(%q) 与 Execute 落点(%q) 不一致", paths[0], resolveIn("", strict.Output))
	}
}

func TestEchartJobAssembly(t *testing.T) {
	p := echartRenderInput{Option: `{"series":[]}`, Width: 800, Height: 600, PixelRatio: 2, Background: "#ffffff"}
	job := echartJob(p)
	if job.Option != `{"series":[]}` || job.Width != 800 || job.Height != 600 || job.PixelRatio != 2 || job.Background != "#ffffff" {
		t.Errorf("任务组装不符: %+v", job)
	}
	if job.AssetPath != echartsAssetPath {
		t.Errorf("资产路径不符: %s", job.AssetPath)
	}
}

// ── 回填：resolve 命中等待者；弃单（超时）后 resolve 返回 false ───────────
func TestEchartBridgeResolve(t *testing.T) {
	echartbridge.Resolve(echartbridge.MountPingID, "", "") // 视为前端已挂载
	emitted := make(chan echartbridge.Job, 1)
	echartbridge.SetEmitter(func(job echartbridge.Job) { emitted <- job })
	t.Cleanup(func() { echartbridge.SetEmitter(nil) })

	done := make(chan struct{})
	var gotURL string
	var gotErr error
	go func() {
		defer close(done)
		gotURL, gotErr = echartbridge.Render(context.Background(), echartbridge.Job{Option: "{}"})
	}()

	job := <-emitted
	if !echartbridge.Resolve(job.ID, "data:image/png;base64,QUJD", "") {
		t.Fatal("resolve 应命中等待者")
	}
	<-done
	if gotErr != nil || gotURL != "data:image/png;base64,QUJD" {
		t.Errorf("回传不符: %q %v", gotURL, gotErr)
	}

	// 弃单竞态：无人等待时 resolve 返回 false 且不 panic
	if echartbridge.Resolve("no-such-job", "", "") {
		t.Error("未知 job 应返回 false")
	}
}

// 错误回传：前端报错时 Render 返回语义化错误，且计入 JobsErrored。
func TestEchartBridgeErrorPath(t *testing.T) {
	echartbridge.Resolve(echartbridge.MountPingID, "", "")
	echartbridge.SetEmitter(func(job echartbridge.Job) {
		echartbridge.Resolve(job.ID, "", "echarts 装载失败")
	})
	t.Cleanup(func() { echartbridge.SetEmitter(nil) })

	before := echartbridge.Snapshot()
	_, err := echartbridge.Render(context.Background(), echartbridge.Job{Option: "{}"})
	if err == nil || !strings.Contains(err.Error(), "echarts 装载失败") {
		t.Errorf("错误回传不符: %v", err)
	}
	if after := echartbridge.Snapshot(); after.JobsErrored != before.JobsErrored+1 {
		t.Errorf("错误回传应计入 JobsErrored: before=%d after=%d", before.JobsErrored, after.JobsErrored)
	}
}

// ── PNG 物理分辨率 ─────────────────────────────────────────────────────

func makePNG(t *testing.T) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 4, 4))
	img.Set(0, 0, color.White)
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

// physChunk 解析首个 pHYs 块：返回 (ppm, unit, ok)。
func physChunk(b []byte) (uint32, byte, bool) {
	for off := 8; off+8 <= len(b); {
		size := int(binary.BigEndian.Uint32(b[off : off+4]))
		if size < 0 || off+12+size > len(b) {
			return 0, 0, false
		}
		if string(b[off+4:off+8]) == "pHYs" && size == 9 {
			return binary.BigEndian.Uint32(b[off+8 : off+12]), b[off+16], true
		}
		off += 12 + size
	}
	return 0, 0, false
}

func TestPngSetPhysDPI(t *testing.T) {
	src := makePNG(t)
	if _, _, ok := physChunk(src); ok {
		t.Fatal("stdlib 编码的 PNG 不应带 pHYs（测试前提）")
	}

	out, err := pngSetPhysDPI(src, 288)
	if err != nil {
		t.Fatalf("写入 pHYs: %v", err)
	}
	// stdlib 解码器逐块校验 CRC：能解出即块结构与校验和正确
	if _, err := png.Decode(bytes.NewReader(out)); err != nil {
		t.Fatalf("写 pHYs 后 PNG 应可解码: %v", err)
	}
	ppm, unit, ok := physChunk(out)
	if !ok || unit != 1 || ppm != 11339 {
		t.Errorf("pHYs 不符: ok=%v ppm=%d unit=%d（期望 11339 px/m = 288dpi）", ok, ppm, unit)
	}
	// 紧跟 IHDR（签名 8 + IHDR 块 25 = 33 处是下一块的长度字段）
	if binary.BigEndian.Uint32(out[33:37]) != 9 || string(out[37:41]) != "pHYs" {
		t.Error("pHYs 应紧跟 IHDR 之后")
	}

	// 再次写入=替换，不叠加
	twice, err := pngSetPhysDPI(out, 96)
	if err != nil {
		t.Fatalf("替换 pHYs: %v", err)
	}
	if ppm, _, ok := physChunk(twice); !ok || ppm != 3780 {
		t.Errorf("替换后 pHYs 应为 96dpi(3780 px/m): ok=%v ppm=%d", ok, ppm)
	}
	if bytes.Count(twice, []byte("pHYs")) != 1 {
		t.Error("重复写入不得叠加 pHYs 块")
	}
	// 像素数据原样保留
	a, _ := png.Decode(bytes.NewReader(src))
	b, _ := png.Decode(bytes.NewReader(twice))
	if a.Bounds() != b.Bounds() {
		t.Error("像素尺寸不得改变")
	}

	if _, err := pngSetPhysDPI([]byte("not a png"), 96); err == nil {
		t.Error("非 PNG 应报错")
	}
	if _, err := pngSetPhysDPI(nil, 96); err == nil {
		t.Error("空输入应报错")
	}
	if _, err := pngSetPhysDPI(src, 0); err == nil {
		t.Error("dpi<=0 应报错")
	}
	if _, err := pngSetPhysDPI(src[:len(src)-9], 96); err == nil {
		t.Error("截断的块应报错")
	}
}
