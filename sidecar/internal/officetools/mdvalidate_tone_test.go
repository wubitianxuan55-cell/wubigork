package officetools

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// TestMdValidateTone md_validate 的 tone 组（2026-12-24 太化南厂基坑支护实测反馈 6.3）：
// 内部口吻/过程口径词逐命中一条硬伤，带行号与上下文；不点名不跑；干净文本不报。
func TestMdValidateTone(t *testing.T) {
	root := t.TempDir()
	dirty := filepath.Join(root, "ch01.md")
	body := "# 第1章 编制说明\n\n本方案按用户2026-12-24确认口径编制，我方承诺按图施工。\n\n工程量依据施工方案版本1222。\n"
	if err := os.WriteFile(dirty, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewMdValidateTool(root)
	out, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(dirty)+`,"checks":["tone"]}`))
	if err != nil {
		t.Fatalf("tone: %v", err)
	}
	for _, want := range []string{"[tone·硬伤] L3", "【按用户】", "[tone·硬伤] L5", "【版本1222】"} {
		if !strings.Contains(out, want) {
			t.Fatalf("tone 回执应含 %q:\n%s", want, out)
		}
	}
	if strings.Contains(out, "我方") && strings.Contains(out, "tone·硬伤] L3 我方") {
		t.Fatalf("「我方承诺」是正式表述，不该报: %s", out)
	}
	// 干净文本：OK。
	clean := filepath.Join(root, "clean.md")
	if err := os.WriteFile(clean, []byte("# 第1章\n\n经监理确认后进入下道工序；满足用户要求。\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err = tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(clean)+`,"checks":["tone"]}`))
	if err != nil || !strings.HasPrefix(out, "OK:") {
		t.Fatalf("干净文本应 OK: %v %s", err, out)
	}
	// 缺省 checks 不含 tone（点名才跑）。
	out, err = tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(dirty)+`,"checks":["table_columns"]}`))
	if err != nil || strings.Contains(out, "tone") {
		t.Fatalf("不点名不该跑 tone: %v %s", err, out)
	}
}
