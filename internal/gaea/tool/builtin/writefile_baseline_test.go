package builtin

import (
	"context"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/evidence"
)

// 实测反馈⑦：覆盖旧文件时 write_file 一直都在拍写前快照（writefile.go
// StageBaseline），但回执只报 wrote N bytes——用户以为「文件没有快照」。
// 回执必须显式报 baseline 路径与保留份数；新文件（无旧件）回执保持原样。
func TestWriteFileReceiptReportsBaseline(t *testing.T) {
	ws, w, _ := casWorkspace(t)
	led := evidence.NewChangeLedger()
	led.SetBaselineDir(filepath.Join(ws, ".gaea", "work", "rollback"))
	ctx := evidence.WithChanges(context.Background(), led)

	// 新文件：无 baseline 行
	out, err := w.Execute(ctx, casArgs(t, map[string]any{"path": "new.md", "content": "v0"}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(out, "baseline") {
		t.Fatalf("新文件不应有 baseline 行: %s", out)
	}

	// 覆盖：回执两行——wrote + baseline 路径与保留份数
	out, err = w.Execute(ctx, casArgs(t, map[string]any{"path": "new.md", "content": "v1"}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "baseline: ") || !strings.Contains(out, ".before") {
		t.Fatalf("覆盖回执缺 baseline 路径: %s", out)
	}
	// 报出的快照真实存在（诚实回执）
	line := out[strings.Index(out, "baseline: ")+len("baseline: "):]
	if i := strings.IndexByte(line, '\n'); i >= 0 {
		line = line[:i]
	}
	if i := strings.IndexAny(line, "（("); i >= 0 {
		line = strings.TrimSpace(line[:i])
	}
	if _, err := os.Stat(line); err != nil {
		t.Fatalf("回执报的快照路径不存在 %q: %v", line, err)
	}
}

// fb-稚龙-1211 文风大修 P0#1：Windows 宿主上 /tmp/... 这类 POSIX 根锚定路径
// 直接拒绝（此前被 resolveIn 静默 join 进工作区，回执无对比语义——并发互删
// 事故根源）；相对路径被解析为绝对落点时回执必须 requested→wrote 显式对比。
func TestWriteFileRejectsPOSIXRootAndDisclosesRewrite(t *testing.T) {
	ws, w, _ := casWorkspace(t)
	ctx := context.Background()
	if runtime.GOOS == "windows" {
		for _, p := range []string{"/tmp/ch16.md", "/home/u/x.md"} {
			_, err := w.Execute(ctx, casArgs(t, map[string]any{"path": p, "content": "x"}))
			if err == nil || !strings.Contains(err.Error(), "POSIX 根锚定路径") {
				t.Fatalf("%s 应报 POSIX 根锚定拒绝，got %v", p, err)
			}
		}
		// MSYS 盘符挂载形态不拒（/c/... → C:\...，既有归一语义）。
		if _, err := w.Execute(ctx, casArgs(t, map[string]any{"path": "/c/Windows/Temp/x.md", "content": "x"})); err != nil && strings.Contains(err.Error(), "POSIX 根锚定") {
			t.Fatalf("/c/ 形态不应按 POSIX 根拒绝: %v", err)
		}
	}
	// 相对路径：落点=工作区内绝对路径，回执必须带 requested 对比。
	out, err := w.Execute(ctx, casArgs(t, map[string]any{"path": "draft.md", "content": "x"}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "requested draft.md → wrote") {
		t.Fatalf("改写必须显式对比，got %s", out)
	}
	_ = ws
}
