package comhelper

// office_wps_placeholder_live_test.go — fbmy5fbdcl-0 真机复现/验收（WPS 新建
// 文档上 insert_paragraphs 后段 1 出现「在此处键入公式。」占位）：GAEA_OFFICE_LIVE=1
// 才跑（会开 WPS/Word 窗口、逐条真 COM；不设即跳过，不进单测/verify-all）。
// 流程：只读 status 枚举在开文档（不动它们）→ 新建 docx → 先读一次（open 后
// 基线）→ insert_paragraphs Heading 1 + 含公式正文 → 复制留证 → 读回段 1 →
// 关闭不保存。修前断言失败（段 1 = 占位文+标题挤同段），修后通过。
import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestLiveWpsNewDocPlaceholder(t *testing.T) {
	if os.Getenv("GAEA_OFFICE_LIVE") == "" {
		t.Skip("真机 COM 档：设 GAEA_OFFICE_LIVE=1 才跑（会开 WPS/Word 窗口）")
	}
	Logger = func(message string) { t.Log("HELPER: " + message) }
	c := NewClient()
	ctx := context.Background()
	// 0) 只读枚举：在开文档（用户可能开着东西；本测试不碰它们）。
	if st, err := c.Call(ctx, "status", nil, 30*time.Second); err == nil {
		t.Logf("status: %s", string(st))
	}
	path := filepath.Join(os.TempDir(), "fbmy5fbdcl-repro.docx")
	_ = os.Remove(path)
	if _, err := c.Call(ctx, "open", map[string]any{"app": "word", "path": path}, 90*time.Second); err != nil {
		t.Fatalf("open: %v", err)
	}
	if os.Getenv("GAEA_OFFICE_LIVE_KEEP") == "" {
		defer func() { _, _ = c.Call(ctx, "close", map[string]any{"app": "word", "path": path, "save": false}, 30*time.Second) }()
	}
	if rd0, err := c.Call(ctx, "read", map[string]any{"app": "word", "path": path}, 60*time.Second); err == nil {
		t.Logf("after-open: %.400s", string(rd0))
	}
	if _, err := c.Call(ctx, "edit", map[string]any{"app": "word", "path": path, "ops": []map[string]any{
		{"op": "insert_paragraphs", "items": []map[string]any{
			{"style": "Heading 1", "text": "工具自测：标题段"},
			{"text": "正文段落，含公式 $a^2+b^2=c^2$ 与加粗片段。"},
		}},
	}}, 90*time.Second); err != nil {
		t.Fatalf("edit: %v", err)
	}
	// 复制留证（解剖 XML 用；测试自身不走 TempDir 自清路径）。
	keep := filepath.Join(os.TempDir(), "fbmy5fbdcl-fail.docx")
	if src, err := os.ReadFile(path); err == nil {
		_ = os.WriteFile(keep, src, 0o644)
	}
	rd, err := c.Call(ctx, "read", map[string]any{"app": "word", "path": path}, 60*time.Second)
	if err != nil {
		t.Fatalf("read: %v", err)
	}
	text := string(rd)
	t.Logf("read: %.600s", text)
	if strings.Contains(text, "在此处键入") {
		t.Fatalf("占位文字仍在正文里（fbmy5fbdcl-0 未修）：%s", text)
	}
	if !strings.Contains(text, "工具自测：标题段") || !strings.Contains(text, "正文段落") {
		t.Fatalf("正文没写进去：%s", text)
	}
}
