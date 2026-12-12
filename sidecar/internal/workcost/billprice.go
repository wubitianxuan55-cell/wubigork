package workcost

import "strings"

// BillItemPrice 一条清单项的现算结果（人材机口径，不含管利税）。
type BillItemPrice struct {
	// Unit 清单综合单价（舍到分；手填价行=手填价；工程量 ≤ 0 时为 0）。
	Unit float64
	// Total 合价 = Unit × 工程量（工程量 ≤ 0 时 = 未舍的定额合价）。
	Total    float64
	Labor    float64
	Material float64
	Machine  float64
	Other    float64
	// Priced false = 无现算（缺定额挂接 / 悬空 / 单价读成 0 且没有手填价）。
	Priced bool
	// Warnings 组成定额在核算期报出的真问题（负含量 / 负单价 / 资源缺失）。
	Warnings []string
}

// ComposeBillItem 按清单挂接算一条清单项的现算单价与合价——导出清单与 summary 的
// 唯一口径（2026-12-06 审计 AP3-03：此前两处各算一遍，导出那份不乘挂接量、不
// 舍到分，系数行与 summary 对不上，summary 却写着「两边金额应一致」）。
//
//   - 手填价 > 0：整价归材料，单价 = 手填价。
//   - 否则 Σ(定额综合单价 × 该定额的工程量)：挂接量 > 0 用挂接量（系数行），
//     否则跟随清单工程量；主定额与挂接定额并集去重；悬空定额跳过（cost_audit 点名）。
//   - 清单综合单价 = 合价 ÷ 清单量 舍到分，合价 = 单价 × 工程量；三费随合价等比
//     缩放，保住 人+材+机+其他=合价。
func ComposeBillItem(it BillItem, links []BillQuotaLink, composes map[string]*Compose) BillItemPrice {
	var p BillItemPrice
	qty := it.Quantity
	if it.PriceOverride > 0 {
		p.Total = it.PriceOverride * qty
		p.Material = p.Total
	} else {
		linkQty := make(map[string]float64, len(links))
		for _, l := range links {
			linkQty[strings.TrimSpace(l.QuotaCode)] = l.Quantity
		}
		used := map[string]bool{}
		for _, c := range append([]string{it.QuotaCode}, it.QuotaCodes...) {
			if c = strings.TrimSpace(c); c == "" || used[c] {
				continue
			}
			used[c] = true
			cp := composes[c]
			if cp == nil {
				continue
			}
			lq := qty
			if l := linkQty[c]; l > 0 {
				lq = l
			}
			p.Total += cp.Subtotal * lq
			p.Labor += cp.LaborFee * lq
			p.Material += cp.MaterialFee * lq
			p.Machine += cp.MachineFee * lq
			p.Other += cp.OtherFee * lq
			p.Warnings = append(p.Warnings, cp.Warnings...)
		}
	}
	if p.Total <= 0 && it.PriceOverride <= 0 {
		p = BillItemPrice{Warnings: p.Warnings}
		return p
	}
	p.Priced = true
	if qty > 0 {
		raw := p.Total
		p.Unit = Round2(raw / qty)
		p.Total = p.Unit * qty
		if raw > 0 {
			k := p.Total / raw
			p.Labor, p.Material, p.Machine, p.Other = p.Labor*k, p.Material*k, p.Machine*k, p.Other*k
		}
		if it.PriceOverride > 0 {
			p.Material = p.Total
		}
	}
	return p
}
