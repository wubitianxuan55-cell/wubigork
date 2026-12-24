package officetools

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// newAnchorFixture 建一个带工作区特征（.gaea/work）的临时工作区，返回工作区根与
// 启动根（宿主根替身，另建一个无特征的目录）。
func newAnchorFixture(t *testing.T) (ws, boot string) {
	t.Helper()
	base := t.TempDir()
	ws = filepath.Join(base, "ws")
	boot = filepath.Join(base, "host-root")
	for _, d := range []string{filepath.Join(ws, ".gaea", "work", "longdoc"), filepath.Join(ws, "方案", "交付"), boot} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	return ws, boot
}

// TestPathBaseAnchor 相对路径的锚规则（2026-12-24 太化南厂基坑支护实测反馈 1.1）：
// 显式 workspace > 同调用绝对路径推出的工作区；读退回启动根；新文件落点推不出即拒。
func TestPathBaseAnchor(t *testing.T) {
	ws, boot := newAnchorFixture(t)
	manifest := filepath.Join(ws, ".gaea", "work", "longdoc", "manifest.json")
	if err := os.WriteFile(manifest, []byte("{}"), 0o644); err != nil {
		t.Fatal(err)
	}

	// 同调用绝对路径 → 推出工作区：相对落点按会话工作区解析。
	args := json.RawMessage(`{"manifest":` + jsonMarshal(manifest) + `,"output_path":"方案/交付/x.docx"}`)
	pb := newPathBase(boot, args, "manifest")
	if got, err := pb.writeNew("方案/交付/x.docx", "output_path"); err != nil || got != filepath.Join(ws, "方案", "交付", "x.docx") {
		t.Fatalf("同调用绝对路径应推出工作区: got=%q err=%v", got, err)
	}
	if got := pb.read("chapters/ch01.md"); got != filepath.Join(ws, "chapters", "ch01.md") {
		t.Fatalf("read 应按推出的工作区解析: %q", got)
	}
	if note := pb.anchorNote("方案/交付/x.docx"); !strings.Contains(note, ws) {
		t.Fatalf("anchorNote 应点明锚: %q", note)
	}
	if note := pb.anchorNote(manifest); note != "" {
		t.Fatalf("绝对路径不该带锚说明: %q", note)
	}

	// 显式 workspace 压过路径推定。
	args = json.RawMessage(`{"workspace":` + jsonMarshal(boot) + `,"path":` + jsonMarshal(manifest) + `}`)
	pb = newPathBase(boot, args, "path")
	if got, _ := pb.writeNew("out/a.pdf", "output"); got != filepath.Join(boot, "out", "a.pdf") {
		t.Fatalf("显式 workspace 应优先: %q", got)
	}
	// 相对的 workspace = 非法，不当锚。
	pb = newPathBase(boot, json.RawMessage(`{"workspace":"rel","out_dir":"x"}`))
	if _, err := pb.writeNew("x", "out_dir"); err == nil || !strings.Contains(err.Error(), "绝对路径") {
		t.Fatalf("相对 workspace 应报错: %v", err)
	}

	// 推不出工作区：读退回启动根；新文件落点拒绝并指路。
	pb = newPathBase(boot, json.RawMessage(`{"files":["a.docx"],"out_dir":"pdf-out"}`), "files")
	if got := pb.read("a.docx"); got != filepath.Join(boot, "a.docx") {
		t.Fatalf("read 推不出时应退回启动根: %q", got)
	}
	_, err := pb.writeNew("pdf-out", "out_dir")
	if !errors.Is(err, ErrNoWorkspace) || !strings.Contains(err.Error(), "workspace=") {
		t.Fatalf("新文件落点推不出工作区应拒并指路: %v", err)
	}
	if note := pb.noAnchorNote("a.docx"); !strings.Contains(note, boot) {
		t.Fatalf("noAnchorNote 应点明启动根: %q", note)
	}
	// 绝对路径直通，不受锚影响。
	if got, _ := pb.writeNew(filepath.Join(ws, "方案", "交付", "y.docx"), "output_path"); got != filepath.Join(ws, "方案", "交付", "y.docx") {
		t.Fatalf("绝对路径应直通: %q", got)
	}
}

// TestCallAnchorObjectArray longdoc_manifest 的 chapters[].sources 这类对象数组里的
// 绝对路径也能推出工作区。
func TestCallAnchorObjectArray(t *testing.T) {
	ws, boot := newAnchorFixture(t)
	src := filepath.Join(ws, "资料", "a.md")
	args := json.RawMessage(`{"action":"set","manifest":".gaea/work/longdoc/m.json","chapters":[{"no":1,"path":"chapters/ch01.md","sources":[` + jsonMarshal(src) + `]}]}`)
	pb := newPathBase(boot, args, "chapters")
	if pb.ws != ws {
		t.Fatalf("对象数组里的绝对路径应推出工作区: got %q want %q", pb.ws, ws)
	}
}

// TestDocRenderRendersDir 渲染产物跟随文档所在的工作区；散件退回启动根。
func TestDocRenderRendersDir(t *testing.T) {
	ws, boot := newAnchorFixture(t)
	if err := os.MkdirAll(filepath.Join(ws, "方案", "交付"), 0o755); err != nil {
		t.Fatal(err)
	}
	doc := filepath.Join(ws, "方案", "交付", "x.docx")
	if got, want := docRenderRendersDir(doc, boot), filepath.Join(ws, ".gaea", "renders"); got != want {
		t.Fatalf("工作区内文档: got %q want %q", got, want)
	}
	if got, want := docRenderRendersDir(filepath.Join(boot, "loose.pdf"), boot), filepath.Join(boot, ".gaea", "renders"); got != want {
		t.Fatalf("散件应退回启动根: got %q want %q", got, want)
	}
}
