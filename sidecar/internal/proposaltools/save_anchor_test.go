package proposaltools

// save_anchor_test.go — 2026-12-26 审计：proposal_save 的 source_file / outline_file 此前
// 仍走 resolveIn（相对路径静默落旁车启动根），同批修复只点了导出与图件两处——这里
// 钉住接线：写（detect_headings 落 outline 草稿）推不出会话工作区即拒；读（source_file
// / outline_file）有锚按锚、没有锚退回启动根。

import (
	"database/sql"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"gaea-sidecar/internal/proposal"
	"gaea-sidecar/internal/wspath"

	_ "modernc.org/sqlite"
)

func newSaveFixture(t *testing.T) (*SaveTool, string, string) {
	t.Helper()
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	st, err := proposal.Open(db)
	if err != nil {
		t.Fatal(err)
	}
	base := t.TempDir()
	ws := filepath.Join(base, "ws")
	boot := filepath.Join(base, "host-root")
	for _, d := range []string{ws, boot} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	// 推得出工作区的特征（wspath 口径）：.gaea/work
	if err := os.MkdirAll(filepath.Join(ws, ".gaea", "work"), 0o755); err != nil {
		t.Fatal(err)
	}
	return NewSaveTool(st, boot), ws, boot
}

const anchorSourceText = "第1章 总则\n正文一。\n第2章 细则\n正文二。\n"

func TestProposalSaveDetectHeadingsOutlineAnchor(t *testing.T) {
	tool, ws, boot := newSaveFixture(t)
	ctx := t.Context()
	// 不带工作区特征的源文件目录：绝对 source_file 推不出工作区
	bare := t.TempDir()
	bareSrc := filepath.Join(bare, "源.md")
	if err := os.WriteFile(bareSrc, []byte(anchorSourceText), 0o644); err != nil {
		t.Fatal(err)
	}
	srcJSON := string(mustJSONBytes(t, bareSrc))

	// 相对 outline_file + 无锚 → 拒并指路（修前 resolveIn 静默落启动根）
	_, err := tool.Execute(ctx, []byte(`{"action":"detect_headings","source_file":`+srcJSON+`,"outline_file":"草稿/outline.json"}`))
	if !errors.Is(err, wspath.ErrNoWorkspace) || !strings.Contains(err.Error(), "workspace=") {
		t.Fatalf("相对 outline_file 无锚应拒并指路: %v", err)
	}
	if _, serr := os.Stat(filepath.Join(boot, "草稿")); !os.IsNotExist(serr) {
		t.Fatalf("被拒调用不许在启动根下建目录: %v", serr)
	}

	// 显式 workspace → 草稿落在工作区
	out, err := tool.Execute(ctx, []byte(`{"action":"detect_headings","source_file":`+srcJSON+`,"outline_file":"草稿/outline.json","workspace":`+string(mustJSONBytes(t, ws))+`}`))
	if err != nil {
		t.Fatalf("带 workspace 应放行: %v", err)
	}
	if !strings.Contains(out, "认出") {
		t.Fatalf("回执应带认标题结果: %s", out)
	}
	raw, rerr := os.ReadFile(filepath.Join(ws, "草稿", "outline.json"))
	if rerr != nil {
		t.Fatalf("草稿应落在 workspace 下: %v", rerr)
	}
	if !strings.Contains(string(raw), "总则") || !strings.Contains(string(raw), "细则") {
		t.Fatalf("草稿内容不对: %s", raw)
	}

	// source_file 是工作区内的绝对路径 → 由它推出工作区，相对 outline_file 随之落位
	inWsSrc := filepath.Join(ws, "源.md")
	if err := os.WriteFile(inWsSrc, []byte(anchorSourceText), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := tool.Execute(ctx, []byte(`{"action":"detect_headings","source_file":`+string(mustJSONBytes(t, inWsSrc))+`,"outline_file":"草稿/outline2.json"}`)); err != nil {
		t.Fatalf("绝对 source_file 应推出工作区: %v", err)
	}
	if _, serr := os.Stat(filepath.Join(ws, "草稿", "outline2.json")); serr != nil {
		t.Fatalf("草稿应落在 source_file 推出的工作区下: %v", serr)
	}
}

func TestProposalSaveReadPathsFollowAnchor(t *testing.T) {
	tool, ws, boot := newSaveFixture(t)
	ctx := t.Context()
	// 相对 source_file + 显式 workspace → 按锚读
	if err := os.WriteFile(filepath.Join(ws, "源.md"), []byte(anchorSourceText), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err := tool.Execute(ctx, []byte(`{"action":"detect_headings","source_file":"源.md","workspace":`+string(mustJSONBytes(t, ws))+`}`))
	if err != nil || !strings.Contains(out, "认出") {
		t.Fatalf("相对 source_file 带 workspace 应按锚读到: %v %s", err, out)
	}
	// 相对 source_file、没有锚：退回启动根找，找不到时错误里带着启动根下的解析路径
	_, err = tool.Execute(ctx, []byte(`{"action":"detect_headings","source_file":"源.md"}`))
	if err == nil || !strings.Contains(err.Error(), filepath.Join(boot, "源.md")) {
		t.Fatalf("无锚相对 source_file 应按启动根解析并在错误里带解析路径: %v", err)
	}
	// 启动根下有同名文件时读得到（读允许回落）
	if err := os.WriteFile(filepath.Join(boot, "源.md"), []byte(anchorSourceText), 0o644); err != nil {
		t.Fatal(err)
	}
	if out, err = tool.Execute(ctx, []byte(`{"action":"detect_headings","source_file":"源.md"}`)); err != nil || !strings.Contains(out, "认出") {
		t.Fatalf("启动根下的相对 source_file 应读得到: %v %s", err, out)
	}
}

func mustJSONBytes(t *testing.T, v any) []byte {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return b
}
