package workcost

// classifyrules.go — classify 按规则选条目（2026-12-01）。
//
// 成批归类（归章、归分部、归专业）此前只有一种表达：模型把每一条的编码和目标值手写成
// 工具参数（或写成文件）。025B 实测：43 条定额归分部，模型先沉默六分半写参数，再被
// 「内联最多 40 条」拒了两次，前后 25 分钟——而活本身是「LJ 开头的都归临建」三句话。
// 这里把「选哪些条目」交给规则：编码前缀 / 编码清单 / 只选目标字段为空的行。判断仍是
// 模型的（哪条规则归哪），内核只负责按规则把编码选出来，再走同一条 Preview / Apply。

import (
	"fmt"
	"strings"
)

// ClassifySelect 按规则选条目的条件。CodePrefix / Codes / TitleContains / EmptyField 至少给一个。
type ClassifySelect struct {
	CodePrefix string   // 编码前缀（去空白后非空才生效）
	Codes      []string // 编码清单（精确）
	// TitleContains 名称包含其中任一词（不分大小写；与编码条件同给时取交集）。
	TitleContains []string
	// EmptyField 只选这一列为空的行（目标字段名：chapter / specialty / division / kind /
	// category_path / region）；空串 = 不限。
	EmptyField string
}

// classifySelectMax 一条规则最多选出多少行（与载荷文件单组上限同量级）。
const classifySelectMax = 2000

// classifyEmptyColumns 各表允许当「只补空值」条件的列（白名单，不拼用户输入）。
var classifyEmptyColumns = map[string]map[string]bool{
	"quotas":    {"chapter": true, "specialty": true},
	"bills":     {"division": true, "specialty": true},
	"resources": {"kind": true, "category_path": true, "region": true},
}

// validate 规则本身合法：至少一种选法、空值列在白名单里。
func (sel ClassifySelect) validate(table, label string) error {
	prefix := strings.TrimSpace(sel.CodePrefix)
	codes := cleanCodes(sel.Codes)
	words := cleanCodes(sel.TitleContains)
	empty := strings.TrimSpace(sel.EmptyField)
	if prefix == "" && len(codes) == 0 && len(words) == 0 && empty == "" {
		return fmt.Errorf("%s 的规则没说选哪些条目：给 code_prefix（编码前缀）、codes（编码清单）、title_contains（名称包含）或 only_empty=true（只选目标字段为空的行）至少一样", label)
	}
	if empty != "" && !classifyEmptyColumns[table][empty] {
		return fmt.Errorf("%s 的规则 only_empty 只能配合这些目标字段：chapter / specialty / division / kind / category_path / region", label)
	}
	return nil
}

// titleMatch 名称是否包含任一关键词（不分大小写）。
func (sel ClassifySelect) titleMatch(title string) bool {
	words := cleanCodes(sel.TitleContains)
	if len(words) == 0 {
		return true
	}
	lower := strings.ToLower(title)
	for _, w := range words {
		if strings.Contains(lower, strings.ToLower(w)) {
			return true
		}
	}
	return false
}

// where 拼选条目的 SQL 片段与参数（列名全来自白名单，值全走参数）。编码前缀与编码清单
// 同给时取并集（「LJ 开头的，再加上 CS07 这一条」），再与「目标字段为空」取交集。
func (sel ClassifySelect) where(codeCol, table string) (string, []any) {
	conds, args := []string{"1=1"}, []any{}
	var pick []string
	if prefix := strings.TrimSpace(sel.CodePrefix); prefix != "" {
		pick = append(pick, codeCol+" LIKE ? ESCAPE '\\'")
		args = append(args, escapeLike(prefix)+"%")
	}
	if codes := cleanCodes(sel.Codes); len(codes) > 0 {
		ph := strings.TrimSuffix(strings.Repeat("?,", len(codes)), ",")
		pick = append(pick, codeCol+" IN ("+ph+")")
		for _, c := range codes {
			args = append(args, c)
		}
	}
	if len(pick) > 0 {
		conds = append(conds, "("+strings.Join(pick, " OR ")+")")
	}
	if empty := strings.TrimSpace(sel.EmptyField); empty != "" && classifyEmptyColumns[table][empty] {
		conds = append(conds, "COALESCE("+empty+",'')=''")
	}
	return strings.Join(conds, " AND "), args
}

func cleanCodes(codes []string) []string {
	out := make([]string, 0, len(codes))
	seen := map[string]bool{}
	for _, c := range codes {
		c = strings.TrimSpace(c)
		if c == "" || seen[c] {
			continue
		}
		seen[c] = true
		out = append(out, c)
	}
	return out
}

// escapeLike LIKE 通配符转义（前缀里的 _ / % 按字面匹配）。
func escapeLike(s string) string {
	r := strings.NewReplacer("\\", "\\\\", "%", "\\%", "_", "\\_")
	return r.Replace(s)
}

func classifyTooMany(label string, n int) error {
	return fmt.Errorf("%s 的规则选出了 %d 条，超过单次上限 %d——把规则拆细（多给几位前缀，或用 codes 点名）", label, n, classifySelectMax)
}

// ClassifyQuotaCodes 选出符合规则的定额编码（按编码排序）。
func (s *Store) ClassifyQuotaCodes(sel ClassifySelect) ([]string, error) {
	return s.classifySelectCodes("gf_quotas", "quotas", "quotas 规则", sel)
}

// ClassifyResourceCodes 选出符合规则的工料机编码。
func (s *Store) ClassifyResourceCodes(sel ClassifySelect) ([]string, error) {
	return s.classifySelectCodes("gf_resources", "resources", "resources 规则", sel)
}

// classifySelectCodes 编码条件在 SQL 里选，名称关键词在 Go 里筛（表名、列名全来自固定集合）。
// 没给关键词时 SQL 只取上限 + 1 行判超限；给了关键词得把编码条件命中的行都读出来筛。
func (s *Store) classifySelectCodes(table, key, label string, sel ClassifySelect) ([]string, error) {
	if err := s.requireDB(); err != nil {
		return nil, err
	}
	if err := sel.validate(key, label); err != nil {
		return nil, err
	}
	where, args := sel.where("code", key)
	q := `SELECT code, title FROM ` + table + ` WHERE ` + where + ` ORDER BY code`
	if len(cleanCodes(sel.TitleContains)) == 0 {
		q += ` LIMIT ?`
		args = append(args, classifySelectMax+1)
	}
	rows, err := s.db.Query(q, args...)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	out := []string{}
	for rows.Next() {
		var code, title string
		if e := rows.Scan(&code, &title); e != nil {
			continue
		}
		if !sel.titleMatch(title) {
			continue
		}
		out = append(out, code)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(out) > classifySelectMax {
		return nil, classifyTooMany(label, len(out))
	}
	return out, nil
}

// ClassifyBillIDs 选出符合规则的清单行 id（classify.bills 按 id 认行；同一编码可在多个项目里都有）。
func (s *Store) ClassifyBillIDs(sel ClassifySelect) ([]int64, error) {
	if err := s.requireDB(); err != nil {
		return nil, err
	}
	if err := sel.validate("bills", "bills 规则"); err != nil {
		return nil, err
	}
	where, args := sel.where("code", "bills")
	q := `SELECT id, title FROM gf_bill_items WHERE ` + where + ` ORDER BY id`
	if len(cleanCodes(sel.TitleContains)) == 0 {
		q += ` LIMIT ?`
		args = append(args, classifySelectMax+1)
	}
	rows, err := s.db.Query(q, args...)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	out := []int64{}
	for rows.Next() {
		var id int64
		var title string
		if e := rows.Scan(&id, &title); e != nil || !sel.titleMatch(title) {
			continue
		}
		out = append(out, id)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(out) > classifySelectMax {
		return nil, classifyTooMany("bills 规则", len(out))
	}
	return out, nil
}
