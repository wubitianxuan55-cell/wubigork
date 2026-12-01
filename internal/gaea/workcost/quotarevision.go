package workcost

// quotarevision.go — 定额修订留痕（2026-12-01 025B 反馈 A7「定额版本无生命周期」）。
//
// 定额的更新走「先删含量行再整组重插」（store.go saveQuota）：重导一份测算簿会静默
// 改掉库内定额的含量，所有引用它的项目下次读取即按新含量重算；旧的含量与备注里的
// 算式无处可查（025B 修帷幕时只能翻 work 区脚本 diff）。这里在**更新前**把旧状态存成
// 一条快照（gf_quota_revisions，SchemaV46）：头字段 + 含量行 + 差异摘要 + 是谁改的。
// 内容没变的保存不存（重导同一份簿不留噪音）。只留痕、不拦截——看历次修订走
// cost_library action=quota_history。

import (
	"encoding/json"
	"fmt"
	"math"
	"strings"
)

// QuotaRevisionItem 修订快照里的一条含量行。
type QuotaRevisionItem struct {
	ResourceCode string  `json:"resourceCode"`
	Kind         string  `json:"kind"`
	Title        string  `json:"title"`
	Unit         string  `json:"unit"`
	Quantity     float64 `json:"quantity"`
}

// QuotaRevision 一条定额修订快照：某次更新**之前**的旧状态。
type QuotaRevision struct {
	ID         int64               `json:"id"`
	QuotaCode  string              `json:"quotaCode"`
	Rev        int                 `json:"rev"` // 被替换掉的是第几版（1=最初录入的那版）
	Title      string              `json:"title"`
	Specialty  string              `json:"specialty"`
	Chapter    string              `json:"chapter"`
	Unit       string              `json:"unit"`
	Note       string              `json:"note"`
	Items      []QuotaRevisionItem `json:"items"`
	ChangedAt  string              `json:"changedAt"`  // 旧版最后落库的时间
	ReplacedAt string              `json:"replacedAt"` // 被替换的时间
	ReplacedBy string              `json:"replacedBy"` // 来源：save_quota / 项目导入：<文件名> / 界面编辑…
	Diff       string              `json:"diff"`       // 差异摘要（这次改了什么）
}

// quotaRevisionListMax 差异摘要里每类最多点几个资源码。
const quotaRevisionListMax = 4

// quotaItemsKey 含量行的比对键：资源编码（去空白）。
func quotaItemsKey(code string) string {
	return strings.TrimSpace(code)
}

// quotaSameItems 两份含量行是否相同（按资源编码逐行比数量；无编码的行不落库，不比）。
func quotaSameItems(a, b []QuotaItem) bool {
	qa := map[string]float64{}
	na := 0
	for _, it := range a {
		if k := quotaItemsKey(it.ResourceCode); k != "" {
			qa[k] = it.Quantity
			na++
		}
	}
	nb := 0
	for _, it := range b {
		k := quotaItemsKey(it.ResourceCode)
		if k == "" {
			continue
		}
		nb++
		q, ok := qa[k]
		if !ok || math.Abs(q-it.Quantity) > 1e-6 {
			return false
		}
	}
	return na == nb
}

// quotaSameState 头字段与含量行都没变（重复保存同一份内容不留快照）。
func quotaSameState(old *Quota, next Quota) bool {
	return strings.TrimSpace(old.Title) == strings.TrimSpace(next.Title) &&
		strings.TrimSpace(old.Unit) == strings.TrimSpace(next.Unit) &&
		strings.TrimSpace(old.Specialty) == strings.TrimSpace(next.Specialty) &&
		strings.TrimSpace(old.Chapter) == strings.TrimSpace(next.Chapter) &&
		strings.TrimSpace(old.Note) == strings.TrimSpace(next.Note) &&
		quotaSameItems(old.Items, next.Items)
}

// QuotaChangeSummary 这次保存会改掉既有定额的什么（空串=内容没变、不会留快照）。
// save_quota 的演练回执用它先给模型看差异。
func QuotaChangeSummary(old, next *Quota) string {
	if old == nil || next == nil || quotaSameState(old, *next) {
		return ""
	}
	return quotaRevisionDiff(old, *next)
}

// quotaRevisionDiff 差异摘要：头字段改了哪些、含量行增删改各几处（点几个码）。
func quotaRevisionDiff(old *Quota, next Quota) string {
	var head []string
	pair := func(label, a, b string) {
		if strings.TrimSpace(a) != strings.TrimSpace(b) {
			head = append(head, fmt.Sprintf("%s「%s」→「%s」", label, strings.TrimSpace(a), strings.TrimSpace(b)))
		}
	}
	pair("名称", old.Title, next.Title)
	pair("单位", old.Unit, next.Unit)
	pair("专业", old.Specialty, next.Specialty)
	pair("章节", old.Chapter, next.Chapter)
	if strings.TrimSpace(old.Note) != strings.TrimSpace(next.Note) {
		head = append(head, "备注改写")
	}
	oq := map[string]QuotaItem{}
	for _, it := range old.Items {
		if k := quotaItemsKey(it.ResourceCode); k != "" {
			oq[k] = it
		}
	}
	var added, removed, changed []string
	seen := map[string]bool{}
	for _, it := range next.Items {
		k := quotaItemsKey(it.ResourceCode)
		if k == "" {
			continue
		}
		seen[k] = true
		o, ok := oq[k]
		switch {
		case !ok:
			added = append(added, k)
		case math.Abs(o.Quantity-it.Quantity) > 1e-6:
			changed = append(changed, fmt.Sprintf("%s %g→%g", k, o.Quantity, it.Quantity))
		}
	}
	for k := range oq {
		if !seen[k] {
			removed = append(removed, k)
		}
	}
	var items []string
	if len(added) > 0 {
		items = append(items, fmt.Sprintf("含量 +%d 行（%s）", len(added), joinCodes(added)))
	}
	if len(removed) > 0 {
		items = append(items, fmt.Sprintf("含量 −%d 行（%s）", len(removed), joinCodes(removed)))
	}
	if len(changed) > 0 {
		items = append(items, fmt.Sprintf("%d 行含量改（%s）", len(changed), joinCodes(changed)))
	}
	return strings.Join(append(head, items...), "；")
}

func joinCodes(xs []string) string {
	if len(xs) > quotaRevisionListMax {
		return strings.Join(xs[:quotaRevisionListMax], "、") + "…"
	}
	return strings.Join(xs, "、")
}

// loadQuotaState 按编码读一条定额的头字段与含量行（在调用方给的句柄上）。
func (s *Store) loadQuotaState(ex executor, code string) (*Quota, []QuotaItem, error) {
	var q Quota
	err := ex.QueryRow(`
SELECT title, COALESCE(specialty,''), COALESCE(chapter,''), COALESCE(unit,''), COALESCE(note,''), COALESCE(updated_at,'')
FROM gf_quotas WHERE code=?`, code).Scan(&q.Title, &q.Specialty, &q.Chapter, &q.Unit, &q.Note, &q.UpdatedAt)
	if err != nil {
		return nil, nil, err
	}
	rows, err := ex.Query(`SELECT resource_code, kind, title, COALESCE(unit,''), quantity FROM gf_quota_items WHERE quota_code=? ORDER BY sort, id`, code)
	if err != nil {
		return nil, nil, err
	}
	defer func() { _ = rows.Close() }()
	var items []QuotaItem
	for rows.Next() {
		var it QuotaItem
		if e := rows.Scan(&it.ResourceCode, &it.Kind, &it.Title, &it.Unit, &it.Quantity); e != nil {
			continue
		}
		items = append(items, it)
	}
	return &q, items, rows.Err()
}

// saveQuotaRevision 既有定额被更新前留一条旧状态快照。内容没变返回 (nil, nil)。
// by 是这次改动的来源（save_quota / 项目导入：<文件名> / 界面编辑…）。
func (s *Store) saveQuotaRevision(ex executor, next Quota, by string) (*QuotaRevision, error) {
	old, items, err := s.loadQuotaState(ex, next.Code)
	if err != nil {
		return nil, err
	}
	old.Items = items
	if quotaSameState(old, next) {
		return nil, nil
	}
	var rev int
	if err := ex.QueryRow(`SELECT COUNT(*) FROM gf_quota_revisions WHERE quota_code=?`, next.Code).Scan(&rev); err != nil {
		return nil, err
	}
	rev++ // 被替换掉的是第几版：之前存了几版，这版就是第几 + 1
	snap := make([]QuotaRevisionItem, 0, len(items))
	for _, it := range items {
		if k := quotaItemsKey(it.ResourceCode); k != "" {
			snap = append(snap, QuotaRevisionItem{ResourceCode: k, Kind: it.Kind, Title: it.Title, Unit: it.Unit, Quantity: it.Quantity})
		}
	}
	blob, err := json.Marshal(snap)
	if err != nil {
		return nil, err
	}
	by = strings.TrimSpace(by)
	if by == "" {
		by = "程序更新"
	}
	r := &QuotaRevision{QuotaCode: next.Code, Rev: rev, Title: old.Title, Specialty: old.Specialty, Chapter: old.Chapter,
		Unit: old.Unit, Note: old.Note, Items: snap, ChangedAt: old.UpdatedAt, ReplacedAt: nowText(), ReplacedBy: by,
		Diff: quotaRevisionDiff(old, next)}
	res, err := ex.Exec(`INSERT INTO gf_quota_revisions(quota_code, rev, title, specialty, chapter, unit, note, items,
  changed_at, replaced_at, replaced_by, diff) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
		r.QuotaCode, r.Rev, r.Title, r.Specialty, r.Chapter, r.Unit, r.Note, string(blob),
		r.ChangedAt, r.ReplacedAt, r.ReplacedBy, r.Diff)
	if err != nil {
		return nil, err
	}
	r.ID, _ = res.LastInsertId()
	return r, nil
}

// QuotaRevisions 一条定额的修订快照，新的在前。
func (s *Store) QuotaRevisions(code string) ([]QuotaRevision, error) {
	if err := s.requireDB(); err != nil {
		return nil, err
	}
	code = strings.TrimSpace(code)
	rows, err := s.db.Query(`SELECT id, quota_code, rev, title, specialty, chapter, unit, note, items,
  changed_at, replaced_at, replaced_by, diff FROM gf_quota_revisions WHERE quota_code=? ORDER BY id DESC`, code)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	out := []QuotaRevision{}
	for rows.Next() {
		var r QuotaRevision
		var blob string
		if e := rows.Scan(&r.ID, &r.QuotaCode, &r.Rev, &r.Title, &r.Specialty, &r.Chapter, &r.Unit, &r.Note, &blob,
			&r.ChangedAt, &r.ReplacedAt, &r.ReplacedBy, &r.Diff); e != nil {
			continue
		}
		r.Items = []QuotaRevisionItem{}
		_ = json.Unmarshal([]byte(blob), &r.Items)
		out = append(out, r)
	}
	return out, rows.Err()
}
