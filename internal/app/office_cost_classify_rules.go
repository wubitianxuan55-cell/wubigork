package app

// office_cost_classify_rules.go — classify 的「按规则选条目」与内联按字节计（2026-12-01）。
//
// 成批归类（归章、归分部、归专业）此前只有一种表达：模型把每一条的编码和目标值手写成
// 工具参数（多了再写成文件）。025B 实测：43 条定额归分部，模型先沉默六分半写参数，再被
// 「内联最多 40 条」拒了两次，第三轮又沉默五分半，前后 25 分钟——而活本身是「LJ 开头的
// 都归临建」三句话。这里只改通道：
//   - rules：选哪些条目交给规则（编码前缀 / 编码清单 / 只选目标字段为空的行），判断仍是
//     模型的（哪条规则归哪）；展开成逐条方案后走同一条 Preview / Apply，冲突判定不变。
//   - 内联上限按字节算（此前按条数卡 40）：几十条短条目直接过，不再因为差三条重写一遍。

import (
	"fmt"
	"strings"

	"github.com/gaea/gaea/internal/gaea/workcost"
)

// clClassifyRule 一条归类规则：选哪些条目（code_prefix / codes / only_empty 至少一样）+
// 改成什么（目标字段，至少给一个）。
type clClassifyRule struct {
	CodePrefix    string   `json:"code_prefix"`
	Codes         []string `json:"codes"`
	TitleContains []string `json:"title_contains"`
	OnlyEmpty     bool     `json:"only_empty"`
	Chapter       string   `json:"chapter"`
	Specialty     string   `json:"specialty"`
	Division      string   `json:"division"`
	Kind          string   `json:"kind"`
	CategoryPath  string   `json:"category_path"`
	Region        string   `json:"region"`
	Period        string   `json:"period"`
}

// costLibraryClassifyRules classify 的顶层参数 rules：三组规则。
type costLibraryClassifyRules struct {
	Quotas    []clClassifyRule `json:"quotas"`
	Bills     []clClassifyRule `json:"bills"`
	Resources []clClassifyRule `json:"resources"`
}

// clClassifyInlineMaxBytes classify 内联（手写进工具参数）的总量上限，按序列化后的字符数算。
// 此前按条数卡 40：025B 的 43 条定额（1700 字符）被拒两次，每次重写都是几分钟的沉默
// （GLM 写工具参数不边写边传）。几千字符以内模型几十秒写完；再大的成批用 rules 按规则选，
// 或写成 JSON 文件走 classify_file。
const clClassifyInlineMaxBytes = 6000

// clClassifyRulesMaxNote 回执里最多列几条规则的结果。
const clClassifyRulesMaxNote = 12

// ruleSelect 把规则的选择器部分转成库查询条件；emptyField 是目标字段里要补空的那个。
func ruleSelect(r clClassifyRule, emptyField string) workcost.ClassifySelect {
	return workcost.ClassifySelect{CodePrefix: r.CodePrefix, Codes: r.Codes, TitleContains: r.TitleContains, EmptyField: emptyField}
}

// ruleTargets 规则给了哪些目标字段（键值对，按键名排序无要求，保持声明序）。
func ruleTargets(r clClassifyRule) []string {
	var out []string
	for _, kv := range []struct{ k, v string }{
		{"chapter", r.Chapter}, {"specialty", r.Specialty}, {"division", r.Division}, {"kind", r.Kind},
		{"category_path", r.CategoryPath}, {"region", r.Region}, {"period", r.Period},
	} {
		if strings.TrimSpace(kv.v) != "" {
			out = append(out, kv.k+"="+strings.TrimSpace(kv.v))
		}
	}
	return out
}

// ruleSelectorText 回执里规则的选择器写法：「LJ*」「CS01、CS02」「全部 chapter 为空的」。
func ruleSelectorText(r clClassifyRule) string {
	var parts []string
	if p := strings.TrimSpace(r.CodePrefix); p != "" {
		parts = append(parts, p+"*")
	}
	if codes := r.Codes; len(codes) > 0 {
		parts = append(parts, strings.Join(codes, "、"))
	}
	if words := r.TitleContains; len(words) > 0 {
		parts = append(parts, "名称含 "+strings.Join(words, "/"))
	}
	if len(parts) == 0 {
		return "全部符合条件的"
	}
	return strings.Join(parts, " + ")
}

// expandClassifyRules 把规则展开成逐条方案（条目从库里按规则选出），并给出每条规则的
// 命中数给回执。校验失败返回的 plan 不可用。
func (t costLibraryTool) expandClassifyRules(s *workcost.Store, r costLibraryClassifyRules) (workcost.ClassifyPlan, []string, error) {
	var plan workcost.ClassifyPlan
	var notes []string
	if len(r.Quotas)+len(r.Bills)+len(r.Resources) == 0 {
		return plan, nil, fmt.Errorf("rules 至少给一组：quotas / bills / resources 各是规则数组")
	}
	for i, rule := range r.Quotas {
		label := fmt.Sprintf("rules.quotas 第 %d 条", i+1)
		targets := ruleTargets(rule)
		if strings.TrimSpace(rule.Chapter) == "" && strings.TrimSpace(rule.Specialty) == "" {
			return plan, nil, fmt.Errorf("%s没给目标字段：定额规则要给 chapter（分部）或 specialty（专业）", label)
		}
		// only_empty：只补目标字段为空的行（两个目标都给了时按 chapter 判）。
		empty := ""
		if rule.OnlyEmpty {
			empty = "chapter"
			if strings.TrimSpace(rule.Chapter) == "" {
				empty = "specialty"
			}
		}
		codes, err := s.ClassifyQuotaCodes(ruleSelect(rule, empty))
		if err != nil {
			return plan, nil, fmt.Errorf("%s：%w", label, err)
		}
		for _, c := range codes {
			plan.Quotas = append(plan.Quotas, workcost.ClassifyQuota{Code: c, Chapter: strings.TrimSpace(rule.Chapter), Specialty: strings.TrimSpace(rule.Specialty)})
		}
		notes = append(notes, fmt.Sprintf("定额 %s → %s：选出 %d 条", ruleSelectorText(rule), strings.Join(targets, "、"), len(codes)))
	}
	for i, rule := range r.Bills {
		label := fmt.Sprintf("rules.bills 第 %d 条", i+1)
		if strings.TrimSpace(rule.Division) == "" && strings.TrimSpace(rule.Specialty) == "" {
			return plan, nil, fmt.Errorf("%s没给目标字段：清单规则要给 division（分部）或 specialty（专业）", label)
		}
		empty := ""
		if rule.OnlyEmpty {
			empty = "division"
			if strings.TrimSpace(rule.Division) == "" {
				empty = "specialty"
			}
		}
		ids, err := s.ClassifyBillIDs(ruleSelect(rule, empty))
		if err != nil {
			return plan, nil, fmt.Errorf("%s：%w", label, err)
		}
		for _, id := range ids {
			plan.Bills = append(plan.Bills, workcost.ClassifyBill{ID: id, Division: strings.TrimSpace(rule.Division), Specialty: strings.TrimSpace(rule.Specialty)})
		}
		notes = append(notes, fmt.Sprintf("清单 %s → %s：选出 %d 行", ruleSelectorText(rule), strings.Join(ruleTargets(rule), "、"), len(ids)))
	}
	for i, rule := range r.Resources {
		label := fmt.Sprintf("rules.resources 第 %d 条", i+1)
		targets := ruleTargets(rule)
		if len(targets) == 0 {
			return plan, nil, fmt.Errorf("%s没给目标字段：工料机规则要给 kind / category_path / region / period 之一", label)
		}
		empty := ""
		if rule.OnlyEmpty {
			switch {
			case strings.TrimSpace(rule.Kind) != "":
				empty = "kind"
			case strings.TrimSpace(rule.CategoryPath) != "":
				empty = "category_path"
			case strings.TrimSpace(rule.Region) != "":
				empty = "region"
			default:
				return plan, nil, fmt.Errorf("%s：only_empty 只能配合 kind / category_path / region（period 不支持只补空值）", label)
			}
		}
		codes, err := s.ClassifyResourceCodes(ruleSelect(rule, empty))
		if err != nil {
			return plan, nil, fmt.Errorf("%s：%w", label, err)
		}
		for _, c := range codes {
			plan.Resources = append(plan.Resources, workcost.ClassifyResource{Code: c, Kind: strings.TrimSpace(rule.Kind),
				CategoryPath: strings.TrimSpace(rule.CategoryPath), Region: strings.TrimSpace(rule.Region), Period: strings.TrimSpace(rule.Period)})
		}
		notes = append(notes, fmt.Sprintf("工料机 %s → %s：选出 %d 条", ruleSelectorText(rule), strings.Join(targets, "、"), len(codes)))
	}
	return plan, notes, nil
}

// clClassifyRuleNotes 回执段：每条规则选出多少条。
func clClassifyRuleNotes(notes []string) string {
	var b strings.Builder
	fmt.Fprintf(&b, "**按规则选出**（条目由规则从库里选，目标值照规则；先核对命中数）:\n")
	for i, n := range notes {
		if i >= clClassifyRulesMaxNote {
			fmt.Fprintf(&b, "- …共 %d 条规则\n", len(notes))
			break
		}
		fmt.Fprintf(&b, "- %s\n", n)
		if strings.HasSuffix(n, "：选出 0 条") {
			b.WriteString("  ⚠ 一条都没选中：检查编码前缀 / 编码清单，或 only_empty 的目标字段\n")
		}
	}
	return b.String()
}
