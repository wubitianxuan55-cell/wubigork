package costlib

// office_cost_compare_tools.go — cost_library action=compare_bills：测算簿清单与基准
// 清单表逐行对账（2026-11-30 太化南厂反馈③）。
//
// 只读、不碰库。标书原件（扫描件、分段、合计行）由模型先整理成一张归一化基准表
// （表头含 编码 / 名称 / 单位 / 工程量，可带 综合单价 / 合价 / 项目特征），这里拿
// 测算簿（ParseProjectWorkbook，认三级树表）与它对编码、单位、工程量、顺序，带价时
// 顺带算合价差。差异点名到行（基准表行号 / 测算簿清单表行号），模型回表改。

import (
	"fmt"
	"os"
	"strconv"
	"strings"

	"gaea-sidecar/internal/workcost"
)

// billDiffShow 回执里逐行差异最多列这么多条。
const billDiffShow = 60

func (t LibraryTool) compareBills(p costLibraryArgs) (string, error) {
	rel, base := strings.TrimSpace(p.Path), strings.TrimSpace(p.Baseline)
	if rel == "" || base == "" {
		return "", fmt.Errorf("compare_bills 需要两个路径：path=测算簿（.xlsx，综合单价表须是三级树表），baseline=基准清单表（.xlsx / .csv）")
	}
	abs, display := t.resolvePreviewPath(rel)
	if abs == "" {
		return "", fmt.Errorf("读不到测算簿 %s（不存在，或在工作区之外）", rel)
	}
	babs, bdisplay := t.resolvePreviewPath(base)
	if babs == "" {
		return "", fmt.Errorf("读不到基准表 %s（不存在，或在工作区之外）", base)
	}
	for _, f := range []struct{ path, label string }{{abs, "测算簿"}, {babs, "基准表"}} {
		if info, err := os.Stat(f.path); err != nil || info.IsDir() {
			return "", fmt.Errorf("读不到%s：%s", f.label, f.path)
		}
	}
	b, err := workcost.ParseProjectWorkbook(abs)
	if err != nil {
		return "", err
	}
	// P3-②-2（自检报告）：旧版单层表解析出 0 条清单时不再静默对账——给明确指向。
	if len(b.Items) == 0 {
		return "", fmt.Errorf("测算簿 %s 未解析到清单行——多半是旧版单层表或版式不含三级树「综合单价表」（层级/编码/名称/工程量列表头）。确认工作簿版式，或换 exports 版测算簿再对", abs)
	}
	rows, source, err := workcost.ParseBillBaseline(babs)
	wbBase := false
	if err != nil {
		// 2026-12-16（025A 实测：「按对平版/按 025B 来」此前全靠手写脚本）：baseline
		// 也收三级树测算簿——扁平基准表解析失败时按测算簿解析，清单行取自它的
		// Items（价取「原表综合单价」快照）。
		if bb, perr := workcost.ParseProjectWorkbook(babs); perr == nil && len(bb.Items) > 0 {
			rows = billBaselineFromBundle(bb.Items)
			source, wbBase = "", true
		} else {
			return "", err
		}
	}
	res := workcost.CompareBills(b.Items, rows)
	res.BaselineSheet = source
	receipt := formatBillCompareReceipt(display, bdisplay, res)
	if wbBase {
		receipt = "（baseline 给的是三级树测算簿：清单行取自其综合单价三级表，价取「原表综合单价」快照；其工程量取自清单表——缺省为 0 时工程量差异请人工核对）\n" + receipt
	}
	return receipt, nil
}

// billBaselineFromBundle 把另一份测算簿的清单行折成基准行（Row 用序号——对账
// 只按 编码/名称+单位 对，基准行号只进回执显示）。
func billBaselineFromBundle(items []workcost.ProjectItem) []workcost.BillBaselineRow {
	rows := make([]workcost.BillBaselineRow, 0, len(items))
	for i, it := range items {
		rows = append(rows, workcost.BillBaselineRow{
			Row: i + 1, Code: it.Code, Title: it.Title, Unit: it.Unit,
			Feature: it.Feature, Quantity: it.Quantity, UnitPrice: it.ListPrice,
		})
	}
	return rows
}

// formatBillCompareReceipt 清单基准对照回执（纯函数，便于单测）。
func formatBillCompareReceipt(estDisplay, baseDisplay string, res workcost.BillCompareResult) string {
	var b strings.Builder
	b.WriteString("🔍 清单基准对照（只读，不写库）\n")
	fmt.Fprintf(&b, "**测算簿**：%s（清单 %d 条）｜**基准表**：%s（清单 %d 条", estDisplay, res.EstimateCount, baseDisplay, res.BaselineCount)
	if res.BaselineSheet != "" && res.BaselineSheet != "csv" {
		fmt.Fprintf(&b, "，取自工作表「%s」", res.BaselineSheet)
	}
	b.WriteString("）\n")

	kinds := map[string]int{}
	for _, d := range res.Diffs {
		kinds[d.Kind]++
	}
	if len(res.Diffs) == 0 {
		b.WriteString("**结论**：编码 / 单位 / 工程量 / 顺序 全部一致 ✅\n")
	} else {
		fmt.Fprintf(&b, "**结论**：发现 %d 处差异 ❌（缺项 %d、多出 %d、单位 %d、工程量 %d、顺序 %d）\n",
			len(res.Diffs), kinds["missing"], kinds["extra"], kinds["unit"], kinds["quantity"], kinds["order"])
	}

	if res.HasPrice {
		switch {
		case res.PriceCompared == 0:
			b.WriteString("**对照价**：基准表带价，但测算簿清单表的综合单价没有缓存值——先 xlsx_recalc 再对。\n")
		default:
			fmt.Fprintf(&b, "**对照价**：可比 %d 条；测算 − 基准 合价差合计 %s 元", res.PriceCompared, billMoney(res.PriceDeltaTotal))
			if len(res.TopPriceDiffs) > 0 {
				parts := make([]string, 0, len(res.TopPriceDiffs))
				for _, d := range res.TopPriceDiffs {
					parts = append(parts, fmt.Sprintf("%s %+.2f", firstCostText(d.Title, d.Code), d.PriceDelta))
				}
				fmt.Fprintf(&b, "；差最大的：%s", strings.Join(parts, "、"))
			}
			b.WriteString("\n")
		}
	}

	if len(res.Diffs) > 0 {
		b.WriteString("**逐行差异**：\n")
		for i, d := range res.Diffs {
			if i == billDiffShow {
				fmt.Fprintf(&b, "- …等共 %d 条\n", len(res.Diffs))
				break
			}
			name := firstCostText(d.Title, d.Code)
			switch d.Kind {
			case "missing":
				fmt.Fprintf(&b, "- 缺项｜基准第 %d 行｜%s %s｜基准：%s\n", d.BaseRow, d.Code, name, d.Base)
			case "extra":
				fmt.Fprintf(&b, "- 多出｜测算簿%s｜%s %s｜测算：%s\n", billRowWord(d.EstimateRow), d.Code, name, d.Estimate)
			case "unit":
				fmt.Fprintf(&b, "- 单位｜%s｜基准 %s ≠ 测算 %s（基准第 %d 行）\n", name, d.Base, d.Estimate, d.BaseRow)
			case "quantity":
				fmt.Fprintf(&b, "- 工程量｜%s｜基准 %s ≠ 测算 %s（基准第 %d 行）\n", name, d.Base, d.Estimate, d.BaseRow)
			case "order":
				fmt.Fprintf(&b, "- 顺序｜%s｜%s，%s\n", name, d.Base, d.Estimate)
			}
		}
		b.WriteString("**下一步**：差异逐条回表核对——清单跟投标 / 招标文件走（编码、名称、单位、工程量、顺序一致，特征描述原文带入）；确属有意不同（分段、合并、补充项）的在交付说明里逐条说明。改完 xlsx_recalc 后再对一次。\n")
	}
	return b.String()
}

func billRowWord(row int) string {
	if row > 0 {
		return fmt.Sprintf("清单表第 %d 行", row)
	}
	return "综合单价表"
}

func firstCostText(a, b string) string {
	if strings.TrimSpace(a) != "" {
		return a
	}
	return b
}

func billMoney(v float64) string {
	return strconv.FormatFloat(v, 'f', 2, 64)
}
