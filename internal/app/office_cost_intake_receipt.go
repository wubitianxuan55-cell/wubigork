package app

// office_cost_intake_receipt.go — 入库体检的回执段，一处渲染、四处使用：import_project
// 的演练与正式回执、import_check、save_quota、health。
//
// 2026-11-30 用户定调：清单 / 定额 / 工料机「核心是分解细度如何定边界」，「能复用才是
// 造价数据库的灵魂」。体检把三层错位（同工序副本、名称带项目参数、整件包价、包价
// 工料机、清单未走定额）显形给模型，模型按技能里的规矩处置（改填库内码 / 改名 /
// 拆块）——只提示不拦。

import (
	"fmt"
	"strings"

	"github.com/gaea/gaea/internal/gaea/workcost"
)

// clIntakeKinds 回执里的出现顺序、标题与处置建议。
var clIntakeKinds = []struct {
	kind, label, advice string
}{
	{workcost.IntakeNoQuota, "清单未走定额", "清单只能挂定额：补定额块（单资源的活建一条单资源定额），不要直挂工料机"},
	{workcost.IntakeSame, "同工序已在库", "库里已有同专业同名称同单位的定额：改填它的编码，不另建"},
	{workcost.IntakeNear, "疑似同工序", "名称相近：是同一道工序就改填库内码，或把名称改成库内的叫法"},
	{workcost.IntakeParam, "名称带项目参数", "尺寸、天数、运距、配比、「重庆版」属于清单特征或换算系数，不进定额名"},
	{workcost.IntakeWhole, "整件定额", "单位是 项/座/套/台/个 且只有一两行含量：拆成工序定额，项目数量进定额行的换算系数；确实是能单独询价的成品 / 服务（家具一批、设备成套、运输服务）就在定额行备注写「单资源定额」，不再点名"},
	{workcost.IntakeBundle, "包价工料机", "含量行不是能单独询价的资源：拆成台班 / 材料 / 人工，或作为一道单资源定额单独计价——买来的服务（运输、监测、处置）层级写外委，并在定额行备注声明「单资源定额」"},
	{workcost.IntakeEmpty, "空定额", "没有含量行：补含量，或不要建这条定额"},
	{workcost.IntakeTiny, "含量读不出", "明细含量 <0.001 多半是单位没取扩大基数（消耗量定额按 100/1000 计量）：换扩大单位、重算含量与清单行换算系数"},
}

// clIntakeHead 体检段开头的计数（演练 / 正式导入用）。
const (
	clIntakeIntroDryRun  = "三层各沿自己的轴拆（清单沿实体、定额沿工序、工料机沿资源），逐条处理再正式导入"
	clIntakeIntroFormal  = "已按工作簿原样导入；下列条目已在库里，处理办法同演练回执（改完重导同编码走更新）"
	clIntakeIntroStaged  = "提交前逐条处理，改完用 import_add 覆盖对应行"
	clIntakeIntroSave    = "保存前看一眼；只提示不拦"
	clIntakeIntroLibrary = "全库盘点；处置走 classify / save_quota / merge_quota，写库前先 dry_run 并经用户确认"
)

// clIntakeSection 渲染体检段。rep 为 nil 时返回空串。
func clIntakeSection(rep *workcost.IntakeReport, intro string) string {
	if rep == nil {
		return ""
	}
	var b strings.Builder
	if len(rep.Findings) == 0 && len(rep.Merges) == 0 {
		if rep.Declared > 0 {
			fmt.Fprintf(&b, "✅ **入库体检**: 没有发现——三层各归其位（定额块 %d：复用 %d、新建 %d；另有 %d 条已在定额行备注声明「单资源定额」）。\n",
				rep.Total, rep.Reuse, rep.New, rep.Declared)
		} else {
			fmt.Fprintf(&b, "✅ **入库体检**: 没有发现——三层各归其位（定额块 %d：复用 %d、新建 %d）。\n", rep.Total, rep.Reuse, rep.New)
		}
		return b.String()
	}
	if intro == clIntakeIntroLibrary {
		fmt.Fprintf(&b, "⚠ **入库体检**（全库 %d 条定额，共 %d 项发现）——%s:\n", rep.Total, len(rep.Findings), intro)
	} else {
		fmt.Fprintf(&b, "⚠ **入库体检**（只提示不拦；定额块 %d：复用 %d、同名归并 %d、新建 %d）——%s:\n",
			rep.Total, rep.Reuse-rep.Merged, rep.Merged, rep.New, intro)
	}
	if rep.NoChapter > 0 {
		fmt.Fprintf(&b, "- **未分章节 %d 条**——定额按工序或工程类别归分部（classify 的 chapter）；不限定个数，先用库里本专业已有的叫法、没有再新增（土壤修复常用的见 soil-remediation-costing 技能）。\n", rep.NoChapter)
	}
	if rep.Declared > 0 {
		fmt.Fprintf(&b, "- **已声明单资源定额 %d 条**——备注写了「单资源定额」（能单独询价的成品 / 服务），不当整件定额点名。\n", rep.Declared)
	}
	if len(rep.Merges) > 0 {
		fmt.Fprintf(&b, "- **同名归并 %d 条**——库内已有同工序同规格的定额，自动挂到那一条、不另建（含量以库内为准；有差异的逐行列出，是否分档由人定）:\n", len(rep.Merges))
		for i, m := range rep.Merges {
			if i >= clCap(len(rep.Merges)) {
				fmt.Fprintf(&b, "  - …共 %d 条\n", len(rep.Merges))
				break
			}
			fmt.Fprintf(&b, "  - %s「%s」%s → 库内 %s（%d 个项目在用）", m.From, m.Title, m.Unit, m.To, m.Projects)
			if m.Diff != "" {
				fmt.Fprintf(&b, "；%s", m.Diff)
			}
			b.WriteString("\n")
			for _, d := range m.DiffRows {
				fmt.Fprintf(&b, "    - %s\n", d)
			}
		}
	}
	for _, k := range clIntakeKinds {
		fs := make([]workcost.IntakeFinding, 0, 8)
		for _, f := range rep.Findings {
			if f.Kind == k.kind {
				fs = append(fs, f)
			}
		}
		if len(fs) == 0 {
			continue
		}
		fmt.Fprintf(&b, "- **%s %d 条**——%s:\n", k.label, len(fs), k.advice)
		for i, f := range fs {
			if i >= clCap(len(fs)) {
				fmt.Fprintf(&b, "  - …共 %d 条\n", len(fs))
				break
			}
			line := fmt.Sprintf("  - %s「%s」%s", f.Code, f.Title, f.Unit)
			if f.Detail != "" {
				line += "：" + f.Detail
			}
			b.WriteString(line + "\n")
			for _, c := range f.Candidates {
				rel, via := "≈", ""
				if c.Exact {
					rel = "≡"
				}
				if c.Reason != "" {
					via = "，" + c.Reason
				}
				fmt.Fprintf(&b, "    - %s 库内 %s「%s」%s（%d 个项目在用%s）\n", rel, c.Code, c.Title, c.Unit, c.Projects, via)
				// 候选的含量行（2026-12-01 025B 反馈 A2 / A4）：是同一道工序就对照它，
				// 别凭感觉另建一条。
				if len(c.Items) > 0 {
					parts := make([]string, 0, len(c.Items))
					for _, it := range c.Items {
						u := strings.TrimSpace(it.Unit)
						if u != "" {
							u = " " + u
						}
						parts = append(parts, fmt.Sprintf("%s %g%s", strings.TrimSpace(it.Title), it.Quantity, u))
					}
					fmt.Fprintf(&b, "      含量：%s\n", strings.Join(parts, "；"))
				}
			}
		}
	}
	return b.String()
}

// clIntakeQuota 把一条定额转成体检入参（save_quota 用）。
func clIntakeQuota(q workcost.Quota) workcost.IntakeQuota {
	in := workcost.IntakeQuota{Code: q.Code, Title: q.Title, Unit: q.Unit, Specialty: q.Specialty, Note: q.Note}
	for _, it := range q.Items {
		in.Items = append(in.Items, workcost.IntakeItem{ResourceCode: it.ResourceCode, Title: it.Title,
			Unit: it.Unit, Kind: it.Kind, Quantity: it.Quantity})
	}
	return in
}
