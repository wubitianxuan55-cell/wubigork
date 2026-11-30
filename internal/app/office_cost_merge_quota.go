package app

// office_cost_merge_quota.go — cost_library action=merge_quota：合并同工序定额。
//
// 2026-11-30 用户定调「同工序同规格只能有一条；能复用才是造价数据库的灵魂」。导入现在
// 按身份键自动归并（workcost.ResolveQuota），但此前 6 天里 9 个项目灌进来的副本还在库里
// ——health 的「入库体检」按组点名，作者逐组决定保留哪一条，用这个动作并掉其余。
// 先 dry_run 看影响面；正式执行走确认卡（被并的定额连同含量行删除，不可撤销）。

import (
	"fmt"
	"strings"

	"github.com/gaea/gaea/internal/gaea/workcost"
)

// mergeQuota from_code=保留的定额编码，codes=并进去的定额编码。
func (t costLibraryTool) mergeQuota(s *workcost.Store, p costLibraryArgs) (string, error) {
	keep := strings.TrimSpace(p.FromCode)
	var codes []string
	seen := map[string]bool{}
	for _, c := range p.Codes {
		c = strings.TrimSpace(c)
		if c == "" || c == keep || seen[c] {
			continue
		}
		seen[c] = true
		codes = append(codes, c)
	}
	if keep == "" || len(codes) == 0 {
		return "", fmt.Errorf("merge_quota 需要 from_code=保留的定额编码、codes=并进去的定额编码（同工序同规格的副本；先 dry_run=true 看影响面）")
	}
	prev, err := s.MergeQuotaPreview(keep, codes)
	if err != nil {
		return "", err
	}
	k, err := s.GetQuota(keep)
	if err != nil {
		return "", err
	}
	var out strings.Builder
	out.WriteString(clHead(p.DryRun, "merge_quota"))
	fmt.Fprintf(&out, "**保留** %s「%s」（%s，含量行 %d 行）｜**并入** %d 条\n", keep, k.Title, k.Unit, len(k.Items), len(codes))
	for i, c := range codes {
		if i >= clCap(len(codes)) {
			fmt.Fprintf(&out, "- …共 %d 条\n", len(codes))
			break
		}
		if q, err := s.GetQuota(c); err == nil {
			same := "含量相同"
			if workcost.QuotaFingerprint(q.Items) != workcost.QuotaFingerprint(k.Items) {
				same = "含量不同（以保留项为准）"
			}
			fmt.Fprintf(&out, "- %s「%s」（%s，含量行 %d 行，%s）\n", c, q.Title, q.Unit, len(q.Items), same)
		}
	}
	fmt.Fprintf(&out, "**影响面**: 清单挂接改指 %d 条｜同一清单行已挂保留项、删重复挂接 %d 条｜清单主定额列同步 %d 行｜涉及 %d 个项目\n",
		prev.Relinked, prev.Dropped, prev.Primary, prev.Projects)
	if p.DryRun {
		out.WriteString("演练通过。确认后去掉 dry_run 正式执行（会弹确认卡）：被并的定额连同含量行删除，不可撤销——先确认库有备份。拿不准保留哪一条（含量差异大）就先不并，把差异报给用户定。\n")
		return out.String(), nil
	}
	res, err := s.MergeQuotas(keep, codes)
	if err != nil {
		return "", err
	}
	fmt.Fprintf(&out, "**已合并**: 改指挂接 %d 条｜删重复挂接 %d 条｜同步主定额 %d 行｜删除定额 %d 条\n",
		res.Relinked, res.Dropped, res.Primary, len(res.Merged))
	out.WriteString("并入后用 cost_audit 复核涉及的项目。\n")
	return out.String(), nil
}
