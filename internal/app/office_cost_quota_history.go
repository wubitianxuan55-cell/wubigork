package app

// office_cost_quota_history.go — cost_library action=quota_history（只读）与 classify 的
// 条目身份校验（2026-12-01 太化南厂 025B 清库重编反馈批）。
//
//   - quota_history：一条定额的历次修订。定额更新走「先删含量行再整组重插」，重导一份
//     测算簿会静默改掉库内含量、连带所有引用它的项目；现在更新前留快照
//     （workcost.QuotaRevision，gf_quota_revisions），这里把每版改了什么、谁改的、旧含量
//     行是什么列出来。只留痕、不拦截。
//   - classify 条目身份：没有编码的条目在库里只有「不存在」一种结局——直接按契约错退回，
//     不给「演练成功 + N 条不存在」的假象（025B 实测模型把它当成功、照原样连发五次）。

import (
	"fmt"
	"sort"
	"strings"

	"github.com/gaea/gaea/internal/gaea/workcost"
)

// clQuotaHistoryMax 历次修订最多列几版。
const clQuotaHistoryMax = 12

// quotaHistory 一条定额的修订快照，新的在前。
func (t costLibraryTool) quotaHistory(s *workcost.Store, p costLibraryArgs) (string, error) {
	code := strings.TrimSpace(p.Code)
	if code == "" {
		return "", fmt.Errorf("quota_history 需要定额编码 code（顶层参数）：{\"action\":\"quota_history\",\"code\":\"TR-SL01\"}——定额编码从 cost_project action=quotas 的回执或保存回执里拿")
	}
	if _, err := s.GetQuota(code); err != nil {
		if workcostNotFound(err) {
			return "", fmt.Errorf("定额 %s 不存在——编码从 cost_project action=quotas 查（回执里每条的编码）", code)
		}
		return "", err
	}
	revs, err := s.QuotaRevisions(code)
	if err != nil {
		return "", err
	}
	var b strings.Builder
	fmt.Fprintf(&b, "ℹ 定额 %s 修订历史（只读）:\n", code)
	if len(revs) == 0 {
		b.WriteString("没有修订快照——这条定额自录入以来没被改写过（内容没变的重复保存不留快照）。\n")
		return b.String(), nil
	}
	fmt.Fprintf(&b, "共 %d 版被替换，新的在前。每版是**被替换之前**的旧状态：\n", len(revs))
	for i, r := range revs {
		if i >= clQuotaHistoryMax {
			fmt.Fprintf(&b, "- …共 %d 版\n", len(revs))
			break
		}
		fmt.Fprintf(&b, "- 第 %d 版「%s」（%s）落库 %s，被 %s 替换（%s）：%s\n",
			r.Rev, r.Title, clDim(r.Unit, "单位未记"), clDim(r.ChangedAt, "时间未记"), r.ReplacedBy, r.ReplacedAt, clDim(r.Diff, "—"))
		if r.Note != "" {
			fmt.Fprintf(&b, "  旧备注：%s\n", r.Note)
		}
		if len(r.Items) > 0 {
			parts := make([]string, 0, len(r.Items))
			for _, it := range r.Items {
				title := strings.TrimSpace(it.Title)
				if title == "" {
					title = it.ResourceCode
				}
				u := strings.TrimSpace(it.Unit)
				if u != "" {
					u = " " + u
				}
				parts = append(parts, fmt.Sprintf("%s %g%s", title, it.Quantity, u))
			}
			fmt.Fprintf(&b, "  旧含量：%s\n", strings.Join(parts, "；"))
		}
	}
	b.WriteString("\n要回到某一版：cost_library save_quota 的 quota.items 按那版的含量行重填（resource_code 是括号里的工料机编码，名称对不上时用 cost_project action=resources 核对），备注一并写回；保存前先 dry_run 看差异。\n")
	return b.String(), nil
}

// clAppendUnique 追加去重（保序）。
func clAppendUnique(xs []string, s string) []string {
	for _, x := range xs {
		if x == s {
			return xs
		}
	}
	return append(xs, s)
}

// clFactorOverviewMax 换算系数速览列几块。
const clFactorOverviewMax = 5

// clFactorOverview 换算系数速览：按块合价（定额行金额 × 系数 × 清单工程量）从大到小列前
// 几块，每块给出「系数 → 定额工程量」。没有缓存金额（未重算）或没有工程量的块列不出。
func clFactorOverview(b *workcost.ProjectBundle) []string {
	qtyByItem := make(map[string]float64, len(b.Items))
	for _, it := range b.Items {
		qtyByItem[it.Code] = it.Quantity
	}
	type row struct {
		line   string
		amount float64
	}
	var rows []row
	for _, blk := range b.QuotaBlocks {
		qty := qtyByItem[blk.ItemCode]
		f := blk.Factor
		if f <= 0 {
			f = 1 // 空 / 0 = 跟随清单工程量（按 1 计）
		}
		amount := blk.Amount * f * qty
		if amount <= 0 {
			continue
		}
		rows = append(rows, row{amount: amount, line: fmt.Sprintf("[%s] × %s「%s」（%s）：系数 %g → 定额工程量 %g",
			blk.ItemCode, blk.Code, blk.Title, clDim(blk.Unit, "单位随清单"), f, qty*f)})
	}
	sort.SliceStable(rows, func(i, j int) bool { return rows[i].amount > rows[j].amount })
	out := make([]string, 0, len(rows))
	for i, r := range rows {
		if i >= clFactorOverviewMax {
			break
		}
		out = append(out, r.line)
	}
	return out
}

// clClassifyEntryIdentity classify 的条目都要带身份：项目 / 清单给 id，定额 / 工料机给 code。
// 没带的点名是第几条，整次调用退回。
func clClassifyEntryIdentity(plan workcost.ClassifyPlan) error {
	type group struct {
		name, key string
		total     int
		missing   []int
	}
	groups := []group{
		{name: "projects", key: "id"},
		{name: "bills", key: "id"},
		{name: "quotas", key: "code"},
		{name: "resources", key: "code"},
	}
	for i, r := range plan.Projects {
		groups[0].total++
		if r.ID == 0 {
			groups[0].missing = append(groups[0].missing, i+1)
		}
	}
	for i, r := range plan.Bills {
		groups[1].total++
		if r.ID == 0 {
			groups[1].missing = append(groups[1].missing, i+1)
		}
	}
	for i, r := range plan.Quotas {
		groups[2].total++
		if strings.TrimSpace(r.Code) == "" {
			groups[2].missing = append(groups[2].missing, i+1)
		}
	}
	for i, r := range plan.Resources {
		groups[3].total++
		if strings.TrimSpace(r.Code) == "" {
			groups[3].missing = append(groups[3].missing, i+1)
		}
	}
	for _, g := range groups {
		if len(g.missing) == 0 {
			continue
		}
		all := ""
		if len(g.missing) == g.total {
			all = "（这一组每一条都没有）"
		}
		example := map[string]string{
			"quotas":    `{"code":"定额编码","chapter":"归到的章节"}`,
			"resources": `{"code":"工料机编码","category_path":"分类路径"}`,
			"bills":     `{"id":123,"division":"归到的分部"}`,
			"projects":  `{"id":7,"specialty":"专业"}`,
		}[g.name]
		return fmt.Errorf("classify.%s 的第 %s 条没有 %s%s——每个条目必须是 %s 这样「一条条目一个身份 + 要改成什么」，不要按目标值分组（只有章节 / 专业名的分组是方案，不是条目）。成批归类走文件：先用脚本把条目写成 JSON（如 .gaea/work/classify.json，顶层键 quotas / bills / resources / projects 各给条目数组），再给顶层参数 classify_file=.gaea/work/classify.json",
			g.name, clOrdinalList(g.missing), g.key, all, example)
	}
	return nil
}

// clOrdinalList 「第 2、5、7 条」里的序号部分；连续的写成「1～10」；超过 10 个只列前 10 个。
func clOrdinalList(xs []int) string {
	if len(xs) == 0 {
		return ""
	}
	if len(xs) > 10 {
		xs = append([]int(nil), xs[:10]...)
	}
	contiguous := true
	for i := 1; i < len(xs); i++ {
		if xs[i] != xs[i-1]+1 {
			contiguous = false
			break
		}
	}
	if contiguous && len(xs) >= 3 {
		return fmt.Sprintf("%d～%d", xs[0], xs[len(xs)-1])
	}
	parts := make([]string, 0, len(xs))
	for _, x := range xs {
		parts = append(parts, fmt.Sprintf("%d", x))
	}
	return strings.Join(parts, "、")
}
