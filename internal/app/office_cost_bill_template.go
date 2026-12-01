package app

// office_cost_bill_template.go — cost_library action=bill_template：标准清单项的拆解模板
// （只读）。
//
// 2026-11-30 用户定调：没有招标清单时「参考库里同类项目的清单」，「把一个清单（项目
// 特征约束）拆解成通用定额是关键，能复用才是一个造价数据库的灵魂」。标准清单项码把
// 各项目里同一个清单项（项目编码 / 单位写法 / 分部叫法都不同）归到一处
// （workcost/billstd.go），这里按它聚合出：这类清单通常由哪几道定额组成、换算系数
// 大概多少、项目特征怎么写。新项目没有招标清单时先取模板，再按本项目的特征调规格档
// 与系数。

import (
	"fmt"
	"regexp"
	"sort"
	"strings"

	"github.com/gaea/gaea/internal/gaea/workcost"
)

// clStdCodeRe 标准清单项码的形状：B + 专业2 + 分部2 + 流水3（共 8 位）。
var clStdCodeRe = regexp.MustCompile(`^B[A-Z0-9]{7}$`)

const clBillTemplateUsage = "用法：清单行沿用标准名称与单位，并把上面的 measure_code 写进清单行；项目特征按本项目改写（是什么 + 包含哪些活）。B 标准项码由库生成，不能回填项目原码。定额行填上面的库内定额编码，换算系数按本项目特征调整，库里没有的工序才新建（先查后建）。"

// billTemplate 拆解模板：name=清单名称（归一后相同的都列出）或标准清单项码；specialty
// 可选，限定专业。
func (t costLibraryTool) billTemplate(s *workcost.Store, p costLibraryArgs) (string, error) {
	name := strings.TrimSpace(p.Name)
	if name == "" {
		return "", fmt.Errorf("bill_template 需要 name=清单名称（或标准清单项码，B 开头 8 位）；可选 specialty 限定专业")
	}
	idx, err := s.BillStdIndex()
	if err != nil {
		return "", err
	}
	sp := strings.TrimSpace(p.Specialty)
	var picks []*workcost.BillStdRef
	if clStdCodeRe.MatchString(name) {
		if r := idx[name]; r != nil && (sp == "" || r.Specialty == sp) {
			picks = append(picks, r)
		}
	} else {
		key := workcost.BillNormTitle(name)
		for _, r := range idx {
			if workcost.BillNormTitle(r.Title) != key || (sp != "" && r.Specialty != sp) {
				continue
			}
			picks = append(picks, r)
		}
	}
	if len(picks) == 0 {
		return fmt.Sprintf("库内没有叫「%s」的清单项（标准清单项%s）。换几个叫法再试；确认没有就按业主计量口径自拟清单行，导入后它会沉淀成新的标准清单项。", name,
			map[bool]string{true: "，专业 " + sp, false: ""}[sp != ""]), nil
	}
	sort.Slice(picks, func(i, j int) bool {
		if a, b := picks[i].Projects, picks[j].Projects; a != b {
			return a > b
		}
		return picks[i].StdCode < picks[j].StdCode
	})
	var out strings.Builder
	fmt.Fprintf(&out, "## 拆解模板（只读）：「%s」\n\n", picks[0].Title)
	if len(picks) > 1 {
		fmt.Fprintf(&out, "同名清单项有 %d 种单位，逐个列出（最多 3 个）：", len(picks))
		for i, r := range picks {
			if i >= 3 {
				break
			}
			fmt.Fprintf(&out, " %s %s", r.StdCode, r.Unit)
		}
		out.WriteString("\n\n")
	}
	for i, r := range picks {
		if i >= 3 {
			break
		}
		tpl, err := s.BillTemplate(r.StdCode)
		if err != nil {
			return "", err
		}
		if tpl == nil {
			continue
		}
		fmt.Fprintf(&out, "### %s「%s」%s\n", r.StdCode, tpl.Std.Title, tpl.Std.Unit)
		fmt.Fprintf(&out, "**标准清单项**: %s｜计量标准 %s｜专业 %s｜分部 %s｜%d 个项目、%d 条清单行\n",
			r.StdCode, clDim(tpl.Std.MeasureCode, "历史未链"), clDim(r.Specialty, "未标注"), clDim(tpl.Std.Division, "未分部"), tpl.Std.Projects, tpl.Std.Rows)
		if tpl.NoQuota > 0 {
			fmt.Fprintf(&out, "- ⚠ 其中 %d 条清单行没有走定额（存量，待补挂）\n", tpl.NoQuota)
		}
		out.WriteString("**拆解序列**（各项目挂了哪些定额；换算系数 = 每一个清单单位含几个定额单位，取各项目中位数）:\n")
		if len(tpl.Quotas) == 0 {
			out.WriteString("- （还没有挂定额的行）\n")
		}
		for _, q := range tpl.Quotas {
			fmt.Fprintf(&out, "- %s「%s」%s ×%s（%d 个项目在用）\n", q.Code, q.Title, q.Unit, clFactor(q.Factor), q.Projects)
		}
		if len(tpl.Features) > 0 {
			out.WriteString("**项目特征样例**（写本项目特征时对照：是什么 + 包含哪些活）:\n")
			for j, f := range tpl.Features {
				if j >= clCap(len(tpl.Features)) {
					fmt.Fprintf(&out, "- …共 %d 条\n", len(tpl.Features))
					break
				}
				fmt.Fprintf(&out, "- %s｜%s %s｜工程量 %s｜%s\n", f.Project, f.Title, f.Unit, clNum(f.Quantity), clExcerpt(f.Feature, 80))
			}
		}
		out.WriteString("\n")
	}
	out.WriteString(clBillTemplateUsage + "\n")
	return out.String(), nil
}

// clFactor 换算系数的显示：最多四位小数，去掉尾零。
func clFactor(f float64) string {
	return strings.TrimRight(strings.TrimRight(fmt.Sprintf("%.4f", f), "0"), ".")
}

// clNum 工程量的显示：最多两位小数。
func clNum(f float64) string {
	return strings.TrimRight(strings.TrimRight(fmt.Sprintf("%.2f", f), "0"), ".")
}
