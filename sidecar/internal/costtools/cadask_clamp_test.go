package costtools

// cadask_clamp_test.go — cad_ask width 越界钳制的回执明示（2026-12-27 工具自测
// 反馈：schema 写「上限 6000」，此前实现既不拒也不钳——cad 内部另有 8000 的
// 兜底钳制，工具层回执的 px 宽还写传入原值，口径与描述脱节）。fixture 用最小
// 合成 DXF（闭合 LWPOLYLINE 图框；go-cad 纯 Go 渲染，不依赖外部进程/真图纸）。

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// writeMinimalDXF 造最小 ASCII DXF：R2000 头 + 一个闭合 LWPOLYLINE 图框
// （4200×2970）。go-cad DetectSheets 的图框契约即闭合 LWPOLYLINE。
func writeMinimalDXF(t *testing.T, path string) {
	dxf := "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n0\nENDSEC\n" +
		"0\nSECTION\n2\nENTITIES\n0\nLWPOLYLINE\n8\nFrame\n90\n4\n70\n1\n" +
		"10\n0.0\n20\n0.0\n10\n4200.0\n20\n0.0\n10\n4200.0\n20\n2970.0\n10\n0.0\n20\n2970.0\n" +
		"0\nENDSEC\n0\nEOF\n"
	if err := os.WriteFile(path, []byte(dxf), 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestCadAskWidthClampNote(t *testing.T) {
	dir := t.TempDir()
	writeMinimalDXF(t, filepath.Join(dir, "sheet.dxf"))
	out, err := NewCadAskTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"sheet.dxf","width":7000,"sheet":1}`))
	if err != nil {
		t.Fatalf("最小 DXF 走不通（fixture 失效）: %v\n输出：%s", err, out)
	}
	if !strings.Contains(out, "⚠ 参数已钳制：width 7000→6000") {
		t.Fatalf("越界 width 回执应含钳制提示:\n%s", out)
	}
	if !strings.Contains(out, "6000px 宽") {
		t.Fatalf("回执的 px 宽应写生效值 6000（此前写传入原值）:\n%s", out)
	}
}

func TestCadAskNoClampNoteOnNormalWidth(t *testing.T) {
	dir := t.TempDir()
	writeMinimalDXF(t, filepath.Join(dir, "sheet.dxf"))
	for _, args := range []string{
		`{"path":"sheet.dxf","sheet":1}`,
		`{"path":"sheet.dxf","width":0,"sheet":1}`,
		`{"path":"sheet.dxf","width":3000,"sheet":1}`,
		`{"path":"sheet.dxf","width":6000,"sheet":1}`,
	} {
		out, err := NewCadAskTool(dir).Execute(context.Background(), json.RawMessage(args))
		if err != nil {
			t.Fatalf("%s: %v", args, err)
		}
		if strings.Contains(out, "参数已钳制") {
			t.Fatalf("%s 不应提示钳制:\n%s", args, out)
		}
	}
}
