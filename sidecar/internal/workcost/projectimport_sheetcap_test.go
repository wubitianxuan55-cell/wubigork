package workcost

// projectimport_sheetcap_test.go —— 数据表行数上限回归（2026-12-29 用户报）。
//
// 旧 maxSheetRows=5000 把综合单价 / 工料机 / 清单 / 工程量四张数据表的扫描夹在
// 5000 行，超出部分静默截断、回执无任何提示（真实项目综合单价远超 5000 行）。
// 合成一本越线的工作簿，断言最后一组定额与消耗行都在——修复前它们必然缺失。

import (
	"fmt"
	"testing"
)

// capUnitPriceRows n 组清单（每组 清单/定额/明细 3 行）= 3n 数据行；加表头带
// 3 行共 3n+3 行。n=1800 时 5403 行，越过旧 5000 行夹取 400+ 行。金额口径：
// 清单 n 综合单价 100、定额 D-n 单价 50、明细 C-n 含量 1、金额 50。
func capUnitPriceRows(n int) [][]any {
	rows := [][]any{{}, {}, treeUnitPriceHeader}
	for i := 1; i <= n; i++ {
		rows = append(rows,
			[]any{fmt.Sprintf("%d", i), "清单", fmt.Sprintf("Q%d", i), fmt.Sprintf("第%d项", i), "m³", 1, 100, 100, 1, 100},
			[]any{fmt.Sprintf("%d.1", i), "定额", fmt.Sprintf("D-%d", i), fmt.Sprintf("定额%d", i), "m³", 1, 50, 50},
			[]any{"", "材料", fmt.Sprintf("C-%d", i), "", "", 1, "", 50},
		)
	}
	return rows
}

func TestParseUnitPriceSheetBeyondOldRowCap(t *testing.T) {
	const groups = 1800 // 5403 行；修复前被夹在 5000 行 → 只识别到 ~1666 组
	f := sheetWithRows(t, "综合单价", capUnitPriceRows(groups))
	b := &ProjectBundle{Resources: []ProjectResource{{Code: "C-1", Kind: "材料", Title: "垫层混凝土", Unit: "m³"}}}
	if err := parseUnitPriceSheet(f, "综合单价", b); err != nil {
		t.Fatalf("解析失败: %v", err)
	}
	if len(b.Items) != groups {
		t.Fatalf("清单数 = %d, want %d——数据面仍被截断（旧 5000 行上限只容得下约 1666 组）", len(b.Items), groups)
	}
	lastItem, lastQuota := fmt.Sprintf("Q%d", groups), fmt.Sprintf("D-%d", groups)
	blk := blockOf(b, lastItem, lastQuota)
	if blk == nil {
		t.Fatalf("最后一组定额块 %s/%s 缺失——综合单价表仍在静默截断", lastItem, lastQuota)
	}
	if blk.Title != fmt.Sprintf("定额%d", groups) || blk.Factor != 1 {
		t.Errorf("最后一组定额块 = %+v", *blk)
	}
	l := findLine(b.Lines, lastItem, fmt.Sprintf("C-%d", groups))
	if l == nil || l.QuotaCode != lastQuota || l.Amount != 50 {
		t.Fatalf("最后一组消耗行缺失或内容不符 = %+v", l)
	}
	if len(b.Skipped) != 0 {
		t.Errorf("规整的合成簿不该有跳过行，实得 %+v", b.Skipped)
	}
}

// 工料机价格表同上限同病：5102 行资源表，第 5100 条也要读到。
func TestParseResourceSheetBeyondOldRowCap(t *testing.T) {
	const want = 5100
	rows := [][]any{
		{},
		{"编码", "类别", "名称", "规格", "单位", "不含税单价"},
	}
	for i := 1; i <= want; i++ {
		rows = append(rows, []any{fmt.Sprintf("R-%d", i), "材料", fmt.Sprintf("资源%d", i), "", "m³", 10})
	}
	f := sheetWithRows(t, "工料机价格", rows)
	b := &ProjectBundle{}
	parseResourceSheet(f, "工料机价格", b)
	if len(b.Resources) != want {
		t.Fatalf("资源数 = %d, want %d——工料机价格表仍被截断（缺 %d 条）", len(b.Resources), want, want-len(b.Resources))
	}
	last := b.Resources[len(b.Resources)-1]
	if last.Code != fmt.Sprintf("R-%d", want) || last.Kind != "材料" || last.Price != 10 {
		t.Fatalf("最后一条资源 = %+v", last)
	}
}
