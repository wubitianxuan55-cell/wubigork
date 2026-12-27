package xlsxedit

// ops_limit_test.go — 2026-12-27 四场工具自测 B1：op 条数上限 20→200 与
// 「改值 / 只改版式」判定的回归钉（非 V4 用例，V5 新增）。

import (
	"fmt"
	"strings"
	"testing"
)

// TestFormatOnlyOpsSubsetOfHandlers formatOnlyOps 的键必须都是真 op 类型
// （否则写错键名会让一个改值 op 被当成版式 op、回执漏报「待重算」）。
func TestFormatOnlyOpsSubsetOfHandlers(t *testing.T) {
	for k := range formatOnlyOps {
		if _, ok := opHandlers[k]; !ok {
			t.Errorf("formatOnlyOps 的 %q 不在 opHandlers 里", k)
		}
	}
}

func TestOpsChangeValues(t *testing.T) {
	cases := []struct {
		name string
		ops  []Op
		want bool
	}{
		{"空集", nil, false},
		{"只改版式", []Op{{Type: "set_style"}, {Type: "set_row_outline"}, {Type: "set_col_width"}, {Type: "copy_row_style"}}, false},
		{"写值", []Op{{Type: "set_style"}, {Type: "set_value", Target: "B2", Value: 1}}, true},
		{"公式", []Op{{Type: "set_formula"}}, true},
		{"合并会清空非左上角格", []Op{{Type: "merge_cells"}}, true},
		{"未知类型按改值算（fail-closed）", []Op{{Type: "no_such_op"}}, true},
	}
	for _, tc := range cases {
		if got := OpsChangeValues(tc.ops); got != tc.want {
			t.Errorf("%s: OpsChangeValues=%v want %v", tc.name, got, tc.want)
		}
	}
}

// TestApplyOpsMaxOps 200 条放行、201 条拒绝；PlanOps 同口径（两处此前各写一份
// 字面量，现在共用 MaxOps）。200 条全走完只开一次工作簿。
func TestApplyOpsMaxOps(t *testing.T) {
	path := buildBase(t)
	mk := func(n int) []Op {
		ops := make([]Op, 0, n)
		for i := 0; i < n; i++ {
			ops = append(ops, Op{Type: "set_value", Sheet: "数据", Target: fmt.Sprintf("D%d", i+1), Value: i})
		}
		return ops
	}
	summary, err := ApplyOps(path, mk(MaxOps))
	if err != nil {
		t.Fatalf("%d 条应放行: %v", MaxOps, err)
	}
	if len(summary) != MaxOps {
		t.Fatalf("summary 条数=%d want %d", len(summary), MaxOps)
	}
	if _, err := ApplyOps(path, mk(MaxOps+1)); err == nil || !strings.Contains(err.Error(), "最多 200 条") {
		t.Fatalf("%d 条应拒绝并点名上限: %v", MaxOps+1, err)
	}
	if _, _, _, _, err := PlanOps(path, mk(MaxOps+1)); err == nil || !strings.Contains(err.Error(), "最多 200 条") {
		t.Fatalf("PlanOps 同口径拒绝: %v", err)
	}
}
