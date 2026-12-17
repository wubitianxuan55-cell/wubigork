package xlsxedit

// apply_outline_test.go — set_row_outline（V5 修订 2026-12-16）的 op 单测：
// 大纲级别写入与收起/展开可见性。

import (
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
)

func TestApplySetRowOutlineFoldsAndUnfolds(t *testing.T) {
	f := excelize.NewFile()
	sheet := "Sheet1"
	// 折叠 2~4 行为级别 1 并收起
	_, err := applySetRowOutline(f, Op{Type: "set_row_outline", Sheet: sheet, Row: 2, Count: 3, Level: 1, Hidden: true})
	if err != nil {
		t.Fatalf("折叠失败: %v", err)
	}
	for r := 2; r <= 4; r++ {
		lv, err := f.GetRowOutlineLevel(sheet, r)
		if err != nil || lv != 1 {
			t.Fatalf("第 %d 行大纲级别应为 1，得到 %v（err=%v）", r, lv, err)
		}
		vis, err := f.GetRowVisible(sheet, r)
		if err != nil || vis {
			t.Fatalf("第 %d 行应收起，得到 visible=%v（err=%v）", r, vis, err)
		}
	}
	// 同区间展开（hidden=false）
	if _, err := applySetRowOutline(f, Op{Type: "set_row_outline", Sheet: sheet, Row: 2, Count: 3, Level: 1}); err != nil {
		t.Fatalf("展开失败: %v", err)
	}
	if vis, err := f.GetRowVisible(sheet, 3); err != nil || !vis {
		t.Fatalf("展开后第 3 行应可见，得到 %v（err=%v）", vis, err)
	}
	// 取消分组：excelize 无清除 API——level=0 必须报错而不是假装成功
	if _, err := applySetRowOutline(f, Op{Type: "set_row_outline", Sheet: sheet, Row: 2, Count: 3, Level: 0}); err == nil {
		t.Fatalf("level=0 应报错（excelize 无清除大纲 API）")
	}
}

func TestApplySetRowOutlineRejectsBadArgs(t *testing.T) {
	f := excelize.NewFile()
	if _, err := applySetRowOutline(f, Op{Type: "set_row_outline", Sheet: "Sheet1", Level: 1}); err == nil || !strings.Contains(err.Error(), "row") {
		t.Fatalf("缺 row 应报错，得到 %v", err)
	}
	if _, err := applySetRowOutline(f, Op{Type: "set_row_outline", Sheet: "Sheet1", Row: 2, Level: 9}); err == nil {
		t.Fatalf("level 越界应报错，得到 nil")
	}
}
