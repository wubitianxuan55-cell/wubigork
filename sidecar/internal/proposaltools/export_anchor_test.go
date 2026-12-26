package proposaltools

// export_anchor_test.go — 2026-12-26 审计 B5 回归：proposal_export 的相对 output
// 落点新口径——推不出会话工作区即拒（不再静默落启动根），workspace 锚下走到
// 库查询。store 用 :memory: 空库（旁车不建表，表由 -provision 建）——够区分
// 「锚面拒绝」与「库面错误」两类；ResolveNewFile 本体的逐分支覆盖在 wspath
// 包（resolve_new_file_test.go），这里钉的是接线。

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

func newExportFixture(t *testing.T) (*ExportTool, string, string) {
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
	return NewExportTool(st, boot), ws, boot
}

func TestProposalExportOutputAnchor(t *testing.T) {
	tool, ws, boot := newExportFixture(t)

	// 相对 output + 无锚 → 拒并指路（修前 resolveIn 静默 Join 启动根）。
	_, err := tool.Execute(t.Context(),
		[]byte(`{"proposal":"不存在","output":"方案/交付/导出.md"}`))
	if !errors.Is(err, wspath.ErrNoWorkspace) || !strings.Contains(err.Error(), "workspace=") {
		t.Fatalf("相对 output 无锚应拒并指路: %v", err)
	}
	if _, serr := os.Stat(filepath.Join(boot, "方案")); !os.IsNotExist(serr) {
		t.Fatalf("被拒调用不许在启动根下建目录: %v", serr)
	}

	// 相对 output + workspace → 解析通过，走到库查询（空库报库面错误，不再是
	// 锚面错误）。
	_, err = tool.Execute(t.Context(),
		[]byte(`{"proposal":"不存在","output":"方案/交付/导出.md","workspace":`+jsonQuoteExport(ws)+`}`))
	if err == nil || errors.Is(err, wspath.ErrNoWorkspace) {
		t.Fatalf("带 workspace 的相对 output 应通过解析走到库查询: %v", err)
	}

	// workspace 非绝对路径 → 拒。
	_, err = tool.Execute(t.Context(),
		[]byte(`{"proposal":"x","output":"a.md","workspace":"rel/ws"}`))
	if !errors.Is(err, wspath.ErrNoWorkspace) || !strings.Contains(err.Error(), "绝对路径") {
		t.Fatalf("相对 workspace 应拒: %v", err)
	}

	// 绝对 output → 直通走到库查询。
	_, err = tool.Execute(t.Context(),
		[]byte(`{"proposal":"不存在","output":`+jsonQuoteExport(filepath.Join(ws, "导出.md"))+`}`))
	if err == nil || errors.Is(err, wspath.ErrNoWorkspace) {
		t.Fatalf("绝对 output 应直通走到库查询: %v", err)
	}
}

func jsonQuoteExport(s string) string {
	b, _ := json.Marshal(s)
	return string(b)
}
