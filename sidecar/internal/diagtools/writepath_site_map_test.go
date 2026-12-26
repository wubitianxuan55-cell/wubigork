package diagtools

import (
	"context"
	"encoding/json"
	"errors"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"gaea-sidecar/internal/wspath"
)

// 2026-12-26 审计：site_plan / map_figure 两个写点此前仍走 resolveIn（相对 output 静默落
// 旁车启动根）——同批修复只点了 chart_gen / diagram_gen / proposal_export 三处，这两个是
// 同类漏项，这里钉住新文件落点口径：相对路径推不出会话工作区即拒，有锚按锚。

func TestSitePlanWritePathsAnchors(t *testing.T) {
	boot := t.TempDir()
	// 推得出工作区的目录：带 .gaea/work 特征（wspath 的工作区判定口径）
	ws := t.TempDir()
	if err := os.MkdirAll(filepath.Join(ws, ".gaea", "work"), 0o755); err != nil {
		t.Fatalf("造工作区特征失败: %v", err)
	}
	tool := sitePlan{workDir: boot}

	_, err := tool.WritePaths(json.RawMessage(`{"output":"方案/交付/布置图.png"}`))
	if !errors.Is(err, wspath.ErrNoWorkspace) {
		t.Fatalf("相对 output 无锚应拒（不再静默落启动根）: %v", err)
	}
	_, err = tool.WritePaths(json.RawMessage(`{}`))
	if !errors.Is(err, wspath.ErrNoWorkspace) {
		t.Fatalf("缺省相对名 site_plan.png 无锚同样应拒: %v", err)
	}

	paths, err := tool.WritePaths(json.RawMessage(`{"output":"方案/交付/布置图.png","drawio":true,"workspace":` + string(mustJSON(t, ws)) + `}`))
	if err != nil {
		t.Fatalf("显式 workspace 应放行: %v", err)
	}
	wantPng := filepath.Join(ws, "方案", "交付", "布置图.png")
	if len(paths) != 2 || paths[0] != wantPng || paths[1] != filepath.Join(ws, "方案", "交付", "布置图.drawio") {
		t.Fatalf("落点应在 workspace 下、drawio 缺省同目录同名: %v", paths)
	}

	// 绝对 output 直通；相对 drawio_output 由它（keys 里的 output）推出工作区
	absOut := filepath.Join(ws, "图", "布置图.png")
	paths, err = tool.WritePaths(json.RawMessage(`{"output":` + string(mustJSON(t, absOut)) + `,"drawio":true,"drawio_output":"图/布置图.drawio"}`))
	if err != nil {
		t.Fatalf("绝对 output + 相对 drawio_output 应由 output 推出工作区: %v", err)
	}
	if paths[0] != absOut || paths[1] != filepath.Join(ws, "图", "布置图.drawio") {
		t.Fatalf("落点不对: %v", paths)
	}
}

func TestSitePlanExecuteRejectsRelativeWithoutAnchor(t *testing.T) {
	boot := t.TempDir()
	// 一张真的小图当底图（Execute 先核底图在不在，再解析落点）
	base := filepath.Join(boot, "base.png")
	f, _ := os.Create(base)
	_ = png.Encode(f, image.NewRGBA(image.Rect(0, 0, 4, 4)))
	_ = f.Close()

	tool := sitePlan{workDir: boot}
	ctx := context.Background()
	args := `{"base_image":` + string(mustJSON(t, base)) + `,"items":[{"label":"A","kind":"point","coords":[[0.5,0.5]]}],"output":"布置图.png"}`
	_, err := tool.Execute(ctx, json.RawMessage(args))
	if !errors.Is(err, wspath.ErrNoWorkspace) {
		t.Fatalf("相对 output 无锚应在动 python 之前就拒: %v", err)
	}
	// 底图相对、没有锚：退回启动根找，找不到时错误里点明是按启动根找的
	_, err = tool.Execute(ctx, json.RawMessage(`{"base_image":"no-such-base.png","items":[{"label":"A","kind":"point","coords":[[0.5,0.5]]}],"output":`+string(mustJSON(t, filepath.Join(boot, "o.png")))+`}`))
	if err == nil || !strings.Contains(err.Error(), "底图不存在") || !strings.Contains(err.Error(), "旁车启动根") {
		t.Fatalf("底图不存在时应点明按启动根找过: %v", err)
	}
	// 底图相对 + 显式 workspace：按锚找得到
	ws := t.TempDir()
	wsBase := filepath.Join(ws, "base.png")
	raw, _ := os.ReadFile(base)
	_ = os.WriteFile(wsBase, raw, 0o644)
	_, err = tool.Execute(ctx, json.RawMessage(`{"base_image":"base.png","items":[{"label":"A","kind":"point","coords":[[0.5,0.5]]}],"output":"布置图.png","workspace":`+string(mustJSON(t, ws))+`}`))
	if err != nil && errors.Is(err, wspath.ErrNoWorkspace) {
		t.Fatalf("带 workspace 时底图与落点都应按锚解析，不该再报无锚: %v", err)
	}
	// （解释器缺失属环境问题：这里只断言路径解析这一层没把调用挡在「无锚」上）
}
