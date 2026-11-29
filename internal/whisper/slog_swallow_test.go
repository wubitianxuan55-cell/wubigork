package whisper

import (
	"context"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
)

// ── slog 捕获测试基建（T6-1.3 吞错清理日志断言用）──────────────────

type captureHandler struct {
	mu      sync.Mutex
	records []slog.Record
}

func (h *captureHandler) Enabled(context.Context, slog.Level) bool { return true }

func (h *captureHandler) Handle(_ context.Context, r slog.Record) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.records = append(h.records, r.Clone())
	return nil
}

func (h *captureHandler) WithAttrs([]slog.Attr) slog.Handler { return h }
func (h *captureHandler) WithGroup(string) slog.Handler      { return h }

func (h *captureHandler) snapshot() []slog.Record {
	h.mu.Lock()
	defer h.mu.Unlock()
	return append([]slog.Record(nil), h.records...)
}

func captureLogs(t *testing.T, fn func()) []slog.Record {
	t.Helper()
	h := &captureHandler{}
	orig := slog.Default()
	slog.SetDefault(slog.New(h))
	t.Cleanup(func() { slog.SetDefault(orig) })
	defer slog.SetDefault(orig)
	fn()
	return h.snapshot()
}

func logMsgs(records []slog.Record) []string {
	out := make([]string, 0, len(records))
	for _, r := range records {
		out = append(out, r.Message)
	}
	return out
}

func logContainsMsg(records []slog.Record, substr string) bool {
	for _, r := range records {
		if strings.Contains(r.Message, substr) {
			return true
		}
	}
	return false
}

// ── task_plan_store persist 吞错 → 日志（T6-1.3）──────────────────

// TestTaskPlanStore_PersistFailureLogs 数据根不可写时 Save/Clear 落盘失败
// 必须记录日志（不再静默丢弃）。
func TestTaskPlanStore_PersistFailureLogs(t *testing.T) {
	root := t.TempDir()

	// 场景 1：dataRoot 被普通文件占位 → Save 原子写（MkdirAll）失败
	blocker := filepath.Join(root, "blocker")
	if err := os.WriteFile(blocker, []byte("x"), 0o644); err != nil {
		t.Fatalf("写占位文件: %v", err)
	}
	store := NewTaskPlanStoreWithDataRoot(blocker)
	plan, progress := sampleTaskPlan()
	records := captureLogs(t, func() {
		store.Save("sess-1", plan, progress)
	})
	if !logContainsMsg(records, "轻语任务计划落盘失败") {
		t.Fatalf("未记录 Save 落盘失败日志, got %v", logMsgs(records))
	}

	// 场景 2：落盘目标 task_plan.json 被非空目录占位 → Clear 的 os.Remove 失败
	// （Windows 上父路径为文件的 Remove 会映射成 IsNotExist，因此改用非空目录制造非 IsNotExist 错误）
	dir := filepath.Join(root, "dir")
	if err := os.MkdirAll(filepath.Join(dir, taskPlanFileName, "sub"), 0o755); err != nil {
		t.Fatalf("建非空目录占位: %v", err)
	}
	store2 := NewTaskPlanStoreWithDataRoot(dir)
	records2 := captureLogs(t, func() {
		store2.Clear("sess-2")
	})
	if !logContainsMsg(records2, "轻语任务计划清除落盘失败") {
		t.Fatalf("未记录 Clear 落盘失败日志, got %v", logMsgs(records2))
	}
}
