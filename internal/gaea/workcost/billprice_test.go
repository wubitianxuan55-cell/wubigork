package workcost

import (
	"math"
	"testing"
)

// ComposeBillItem 是导出清单与 summary 的唯一算价口径（2026-12-06 审计 AP3-03）。
func TestComposeBillItem(t *testing.T) {
	composes := map[string]*Compose{
		"D1": {Subtotal: 100.004, CompositePrice: 100.004, LaborFee: 60, MaterialFee: 40, MachineFee: 0.004},
		"D2": {Subtotal: 7, CompositePrice: 7, LaborFee: 2, MaterialFee: 5, Warnings: []string{"D2 含量为 0 的行"}},
	}
	// 跟随清单量：合价 1000.04，单价舍到分 100.00，合价 = 单价 × 工程量。
	p := ComposeBillItem(BillItem{Quantity: 10, QuotaCodes: []string{"D1"}}, nil, composes)
	if !p.Priced || p.Unit != 100 || p.Total != 1000 || math.Abs(p.Labor+p.Material+p.Machine-1000) > 1e-9 {
		t.Fatalf("跟随清单量: %+v", p)
	}
	// 系数行：挂接量 4.9——合价 490.02，单价 49.00。导出此前不乘挂接量，会写成 100.004。
	pf := ComposeBillItem(BillItem{Quantity: 10, QuotaCodes: []string{"D1"}},
		[]BillQuotaLink{{QuotaCode: "D1", Quantity: 4.9}}, composes)
	if pf.Unit != 49 || pf.Total != 490 {
		t.Fatalf("系数行应按挂接量算: %+v", pf)
	}
	// 挂接量 0 = 跟随清单量。
	p0 := ComposeBillItem(BillItem{Quantity: 10, QuotaCodes: []string{"D1"}},
		[]BillQuotaLink{{QuotaCode: "D1", Quantity: 0}}, composes)
	if p0.Unit != p.Unit {
		t.Fatalf("挂接量 0 应跟随清单量: %+v", p0)
	}
	// 主定额与挂接定额并集去重：D1 只算一次。
	pd := ComposeBillItem(BillItem{Quantity: 10, QuotaCode: "D1", QuotaCodes: []string{"D1", " D2 "}}, nil, composes)
	if pd.Unit != 107 || len(pd.Warnings) != 1 {
		t.Fatalf("并集去重与告警透传: %+v", pd)
	}
	// 悬空定额跳过；全部悬空 = 无现算。
	pm := ComposeBillItem(BillItem{Quantity: 10, QuotaCodes: []string{"NOPE"}}, nil, composes)
	if pm.Priced {
		t.Fatalf("悬空定额不应有现算: %+v", pm)
	}
	// 手填价：整价归材料，单价 = 手填价。
	po := ComposeBillItem(BillItem{Quantity: 50, QuotaCodes: []string{"D1"}, PriceOverride: 30}, nil, composes)
	if po.Unit != 30 || po.Total != 1500 || po.Material != 1500 || po.Labor != 0 {
		t.Fatalf("手填价行: %+v", po)
	}
}
