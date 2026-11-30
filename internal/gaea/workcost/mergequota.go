package workcost

// mergequota.go — 定额合并（2026-11-30 用户定调「同工序同规格只能有一条；能复用才是
// 造价数据库的灵魂」）：存量副本的处置动作。
//
// keep 保留，merges 并进去：清单挂接改指 keep（同一清单行已经挂了 keep 的，并掉的那条
// 重复挂接删除——挂接表按 清单行+定额 唯一），清单主定额列同步，最后删掉被并的定额
// 及其含量行。整批一个事务，任一步失败整体回滚。跨专业不并（定额专业固定）。
//
// 这是写库动作：工具层先 dry_run 给影响面，正式执行走确认卡。保留哪一条、并掉哪些，
// 由作者按 health / 入库体检点名的「同工序已在库」「疑似同工序」逐组决定。

import (
	"fmt"
	"strings"
)

// MergeQuotaPreview 合并的影响面（只读）。
type MergeQuotaPreview struct {
	Relinked int // 清单挂接改指保留项的行数
	Dropped  int // 同一清单行已挂保留项、删除的重复挂接数
	Primary  int // 清单主定额列同步的行数
	Projects int // 涉及的项目数
}

// MergeQuotaResult 一次合并的结果。
type MergeQuotaResult struct {
	Kept     string   `json:"kept"`
	Merged   []string `json:"merged"`
	Relinked int      `json:"relinked"`
	Dropped  int      `json:"dropped"`
	Primary  int      `json:"primary"`
}

// QuotaFingerprint 含量指纹（给回执比两条定额的含量是否相同）：逐行 资源码|数量 六位
// 舍入拼接，行序无关。
func QuotaFingerprint(items []QuotaItem) string { return quotaFingerprint(items) }

// mergeQuotaCheck 合并前的规矩：保留项与被并项都在库、互不相同、同一专业（或任一方未标注）。
func (s *Store) mergeQuotaCheck(keep string, merges []string) (*Quota, error) {
	k, err := s.GetQuota(keep)
	if err != nil {
		return nil, fmt.Errorf("保留的定额 %s 不在库", keep)
	}
	if len(merges) == 0 {
		return nil, fmt.Errorf("没有要并入的定额")
	}
	seen := map[string]bool{}
	for _, c := range merges {
		if c == keep {
			return nil, fmt.Errorf("保留项 %s 不能同时是被并项", keep)
		}
		if seen[c] {
			continue
		}
		seen[c] = true
		m, err := s.GetQuota(c)
		if err != nil {
			return nil, fmt.Errorf("要并入的定额 %s 不在库", c)
		}
		if ks, ms := strings.TrimSpace(k.Specialty), strings.TrimSpace(m.Specialty); ks != "" && ms != "" && ks != ms {
			return nil, fmt.Errorf("定额 %s 是「%s」专业，保留项 %s 是「%s」专业——定额专业固定，跨专业不并", c, ms, keep, ks)
		}
	}
	return k, nil
}

// MergeQuotaPreview 合并的影响面（只读）。
func (s *Store) MergeQuotaPreview(keep string, merges []string) (*MergeQuotaPreview, error) {
	if err := s.requireDB(); err != nil {
		return nil, err
	}
	if _, err := s.mergeQuotaCheck(keep, merges); err != nil {
		return nil, err
	}
	return s.mergeQuotaCount(s.db, keep, merges)
}

func toArgs(codes []string) []any {
	out := make([]any, len(codes))
	for i, c := range codes {
		out[i] = c
	}
	return out
}

// mergeQuotaCount 数影响面（演练与正式共用）。
func (s *Store) mergeQuotaCount(ex executor, keep string, merges []string) (*MergeQuotaPreview, error) {
	ph := inPlaceholders(len(merges))
	args := append(toArgs(merges), keep)
	pv := &MergeQuotaPreview{}
	if err := ex.QueryRow(`SELECT COUNT(*) FROM gf_bill_quota_links WHERE quota_code IN (`+ph+`)
AND bill_item_id NOT IN (SELECT bill_item_id FROM gf_bill_quota_links WHERE quota_code=?)`, args...).Scan(&pv.Relinked); err != nil {
		return nil, err
	}
	if err := ex.QueryRow(`SELECT COUNT(*) FROM gf_bill_quota_links WHERE quota_code IN (`+ph+`)
AND bill_item_id IN (SELECT bill_item_id FROM gf_bill_quota_links WHERE quota_code=?)`, args...).Scan(&pv.Dropped); err != nil {
		return nil, err
	}
	if err := ex.QueryRow(`SELECT COUNT(*) FROM gf_bill_items WHERE quota_code IN (`+ph+`)`, toArgs(merges)...).Scan(&pv.Primary); err != nil {
		return nil, err
	}
	if err := ex.QueryRow(`SELECT COUNT(DISTINCT b.project_id) FROM gf_bill_items b
WHERE b.quota_code IN (`+ph+`) OR b.id IN (SELECT bill_item_id FROM gf_bill_quota_links WHERE quota_code IN (`+ph+`))`,
		append(toArgs(merges), toArgs(merges)...)...).Scan(&pv.Projects); err != nil {
		return nil, err
	}
	return pv, nil
}

// MergeQuotas 合并定额：keep 保留，merges 并进去（见文件头）。整批一个事务。
func (s *Store) MergeQuotas(keep string, merges []string) (*MergeQuotaResult, error) {
	if err := s.requireDB(); err != nil {
		return nil, err
	}
	if _, err := s.mergeQuotaCheck(keep, merges); err != nil {
		return nil, err
	}
	uniq := []string{}
	seen := map[string]bool{}
	for _, c := range merges {
		if !seen[c] {
			seen[c] = true
			uniq = append(uniq, c)
		}
	}
	tx, err := s.db.Begin()
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()
	pv, err := s.mergeQuotaCount(tx, keep, uniq)
	if err != nil {
		return nil, err
	}
	ph := inPlaceholders(len(uniq))
	now := nowText()
	// ① 同一清单行已经挂了保留项：并掉的那条重复挂接删除（挂接表按 清单行+定额 唯一）。
	if _, err := tx.Exec(`DELETE FROM gf_bill_quota_links WHERE quota_code IN (`+ph+`)
AND bill_item_id IN (SELECT bill_item_id FROM gf_bill_quota_links WHERE quota_code=?)`, append(toArgs(uniq), keep)...); err != nil {
		return nil, err
	}
	// ② 其余挂接改指保留项（挂接量原样保留）。
	if _, err := tx.Exec(`UPDATE gf_bill_quota_links SET quota_code=?, updated_at=? WHERE quota_code IN (`+ph+`)`,
		append([]any{keep, now}, toArgs(uniq)...)...); err != nil {
		return nil, err
	}
	// ③ 清单主定额列同步。
	if _, err := tx.Exec(`UPDATE gf_bill_items SET quota_code=? WHERE quota_code IN (`+ph+`)`,
		append([]any{keep}, toArgs(uniq)...)...); err != nil {
		return nil, err
	}
	// ④ 删掉被并的定额及其含量行。
	if _, err := tx.Exec(`DELETE FROM gf_quota_items WHERE quota_code IN (`+ph+`)`, toArgs(uniq)...); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(`DELETE FROM gf_quotas WHERE code IN (`+ph+`)`, toArgs(uniq)...); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &MergeQuotaResult{Kept: keep, Merged: uniq, Relinked: pv.Relinked, Dropped: pv.Dropped, Primary: pv.Primary}, nil
}
