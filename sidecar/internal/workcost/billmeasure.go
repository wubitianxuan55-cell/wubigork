package workcost

// billmeasure.go — 清单行与计量库的规范身份（2026-12-01）。
//
// 项目原码 code 只负责本项目内的稳定引用；跨项目复用不靠它，也不靠模型随手
// 改写的名称。清单行用 measure_code 指向 gf_measure_items（GB/T 50854 九位码
// 或库内补充 M 码），标准清单项码 std_code 再按 measure_code 归并。

import (
	"database/sql"
	"fmt"
	"regexp"
	"sort"
	"strings"
)

var (
	billMeasureCodeRe = regexp.MustCompile(`^(?:[0-9]{9}|M[0-9]{3,})$`)
	billStdCodeRe     = regexp.MustCompile(`^B[A-Z0-9]{7}$`)
)

type billMeasureTarget struct {
	Code  string
	Title string
	Unit  string
}

// IsBillStdCode 报告编码是否为本库标准清单项码（B + 专业2 + 分部2 + 流水3）。
func IsBillStdCode(code string) bool {
	return billStdCodeRe.MatchString(strings.ToUpper(strings.TrimSpace(code)))
}

func (s *Store) billMeasureColExists() bool {
	var n int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM pragma_table_info('gf_bill_items') WHERE name='measure_code'`).Scan(&n); err != nil {
		return false
	}
	return n > 0
}

// billMeasureCodeFromSource 从项目原码提取可能的计量项目码：九位标准码原样，
// 十二位清单码取前九位，库内补充 M 码原样。
func billMeasureCodeFromSource(code string) string {
	code = strings.ToUpper(strings.TrimSpace(code))
	if billMeasureCodeRe.MatchString(code) {
		return code
	}
	if len(code) == 12 && allASCIIDigits(code) {
		return code[:9]
	}
	return ""
}

func allASCIIDigits(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}

func (s *Store) measureTarget(code string) (billMeasureTarget, error) {
	var t billMeasureTarget
	code = strings.ToUpper(strings.TrimSpace(code))
	if code == "" {
		return t, sql.ErrNoRows
	}
	err := s.db.QueryRow(`SELECT code,name,unit FROM gf_measure_items WHERE code=?`, code).
		Scan(&t.Code, &t.Title, &t.Unit)
	return t, err
}

func sameMeasureIdentity(title, unit string, t billMeasureTarget) bool {
	return BillStdIdentity(title, unit) == BillStdIdentity(t.Title, t.Unit)
}

// measureMismatchParts 身份不一致时名称与单位分别比对、分别点名（2026-12-27 造价场
// 自测 fbmy5fbdbs-0：此前不分青红皂白报「单位 样 与计量标准…单位 样 不一致」——
// 单位明明相同、不同的只是名称，会误导人去改单位）。比对口径与 sameMeasureIdentity
// 同一份归一函数。
func measureMismatchParts(title, unit string, t billMeasureTarget) string {
	var parts []string
	if intakeNorm(title) != intakeNorm(t.Title) {
		parts = append(parts, fmt.Sprintf("名称不同（清单「%s」≠ 标准「%s」）", title, t.Title))
	}
	if normBillUnit(unit) != normBillUnit(t.Unit) {
		parts = append(parts, fmt.Sprintf("单位不同（清单 %s ≠ 标准 %s）", unit, t.Unit))
	}
	if len(parts) == 0 {
		return "身份不一致"
	}
	return strings.Join(parts, "；")
}

// uniqueMeasureByIdentity 保守补链：只有名称与单位唯一命中一个计量项目时才返回。
// 名称近似、多个候选、空名称都不猜。
func (s *Store) uniqueMeasureByIdentity(title, unit string) (billMeasureTarget, error) {
	var out billMeasureTarget
	rows, err := s.db.Query(`SELECT code,name,unit FROM gf_measure_items`)
	if err != nil {
		return out, err
	}
	defer func() { _ = rows.Close() }()
	identity := BillStdIdentity(title, unit)
	n := 0
	for rows.Next() {
		var t billMeasureTarget
		if err := rows.Scan(&t.Code, &t.Title, &t.Unit); err != nil {
			return out, err
		}
		if BillStdIdentity(t.Title, t.Unit) == identity {
			out = t
			n++
		}
	}
	if err := rows.Err(); err != nil {
		return out, err
	}
	if n == 1 {
		return out, nil
	}
	return billMeasureTarget{}, sql.ErrNoRows
}

func (s *Store) measureCount() (int, error) {
	var n int
	err := s.db.QueryRow(`SELECT COUNT(*) FROM gf_measure_items`).Scan(&n)
	return n, err
}

// resolveBillMeasureForSave 在写清单行前确定 measure_code。
//   - B 标准项码不能作为新项目原码；
//   - 显式 measure_code 必须存在，名称/单位对不上时必须明确标 measure_borrowed；
//   - 项目原码是国标 9 位 / 补充 M 码时自动关联，12 位项目码按前九位关联；
//   - 原码不含标准信息时按名称+单位唯一匹配；
//   - 计量库为空（旧夹具 / 迁移前）时放行；已有历史空链行在身份未改时也放行。
func (s *Store) resolveBillMeasureForSave(item *BillItem, existing *BillItem, existingFound bool) error {
	if s == nil || item == nil || !s.billMeasureColExists() {
		return nil
	}
	item.MeasureCode = strings.ToUpper(strings.TrimSpace(item.MeasureCode))
	if IsBillStdCode(item.Code) && !existingFound {
		return fmt.Errorf("项目原码 %s 是本库标准清单项码（B 码），不能当项目/标书原码；请填项目原码，并用 measure_code 指定国标九位码或计量库 M 码", item.Code)
	}

	if existingFound && existing.MeasureCode != "" && item.MeasureCode == "" {
		item.MeasureCode = existing.MeasureCode
		item.MeasureBorrowed = existing.MeasureBorrowed
	}

	var target billMeasureTarget
	var sourceTarget bool
	if item.MeasureCode == "" {
		code := billMeasureCodeFromSource(item.Code)
		// V47 前手填行也自动发过 M001…，与计量库补充 M 码同形。已有历史行没有
		// measure_code 时不能把旧自动项目码再解释成计量项目；名称唯一命中仍可补链。
		if existingFound && existing.MeasureCode == "" && strings.HasPrefix(code, "M") {
			code = ""
		}
		if code != "" {
			if t, err := s.measureTarget(code); err == nil {
				target, sourceTarget = t, true
			} else if err != sql.ErrNoRows {
				return err
			}
		}
	}
	if item.MeasureCode == "" && target.Code == "" {
		if t, err := s.uniqueMeasureByIdentity(item.Title, item.Unit); err == nil {
			target = t
		} else if err != sql.ErrNoRows {
			return err
		}
	}
	if item.MeasureCode != "" {
		t, err := s.measureTarget(item.MeasureCode)
		if err == sql.ErrNoRows {
			return fmt.Errorf("计量标准码 %s 不在计量库；先在造价模式 cost_library action=measure 查，确无标准项再 measure_add", item.MeasureCode)
		}
		if err != nil {
			return err
		}
		target = t
	}

	if target.Code == "" {
		n, err := s.measureCount()
		if err != nil {
			return err
		}
		if n == 0 {
			return nil
		}
		if existingFound && !existing.MeasureBorrowed && BillStdIdentity(existing.Title, existing.Unit) == BillStdIdentity(item.Title, item.Unit) {
			return nil // 历史行原样重导：保留待补链状态，不因旧簿缺 measure_code 再次丢数据。
		}
		return fmt.Errorf("清单项 %s「%s」没有关联计量标准：给 measure_code（国标九位码或计量库 M 码），项目原码只在有招标/标书原码时填写", item.Code, item.Title)
	}

	if !sameMeasureIdentity(item.Title, item.Unit, target) {
		if !item.MeasureBorrowed {
			return fmt.Errorf("清单项「%s」与计量标准 %s「%s」对不上——%s；改用正确项目，或确属借用口径时显式设 measure_borrowed=true 标记借用",
				item.Title, target.Code, target.Title, measureMismatchParts(item.Title, item.Unit, target))
		}
	} else {
		// 唯一/国标身份一致时不允许残留旧借用标记。
		item.MeasureBorrowed = false
	}
	if sourceTarget && !sameMeasureIdentity(item.Title, item.Unit, target) && !item.MeasureBorrowed {
		return fmt.Errorf("项目原码 %s 隐含计量项目 %s「%s」%s，但清单名称/单位是「%s」%s；改项目原码或显式标记借用", item.Code, target.Code, target.Title, target.Unit, item.Title, item.Unit)
	}
	item.MeasureCode = target.Code
	return nil
}

// PrepareBillMeasure 在批量写库前预检并补出 measure_code。批量入口先对全部行调用，
// 任一行不合规即可整批拒绝；真正保存时再走同一规则。
func (s *Store) PrepareBillMeasure(item *BillItem) error {
	if s == nil || item == nil || !s.Available() || !s.billMeasureColExists() {
		return nil
	}
	item.Code = strings.TrimSpace(item.Code)
	item.MeasureCode = strings.ToUpper(strings.TrimSpace(item.MeasureCode))
	var existing *BillItem
	if item.ProjectID > 0 && item.Code != "" {
		got, err := scanBillItem(s.db.QueryRow(
			billItemCols+` WHERE i.project_id=? AND i.code=?`, item.ProjectID, item.Code))
		if err == nil {
			existing = got
		} else if err != sql.ErrNoRows {
			return err
		}
	}
	return s.resolveBillMeasureForSave(item, existing, existing != nil)
}

// EnsureBillMeasureLinks 存量补链：只补 12 位码前九位可核对、九位/M 码原样可核对，
// 或名称+单位在计量库唯一命中的行；其它留空交给界面显形和人工确认。
func (s *Store) EnsureBillMeasureLinks() error {
	if s == nil || !s.Available() || !s.billMeasureColExists() {
		return nil
	}
	var linkedRev string
	if err := s.db.QueryRow(`SELECT val FROM gf_measure_meta WHERE key='bill_links_v1'`).Scan(&linkedRev); err == nil && linkedRev == "1" {
		return nil
	}
	nm, err := s.measureCount()
	if err != nil || nm == 0 {
		return err
	}
	rows, err := s.db.Query(`
SELECT id, code, title, COALESCE(unit,'')
FROM gf_bill_items WHERE measure_code='' ORDER BY id`)
	if err != nil {
		return err
	}
	type pending struct {
		id          int64
		code, title string
		unit        string
		measureCode string
	}
	var list []pending
	for rows.Next() {
		var p pending
		if err := rows.Scan(&p.id, &p.code, &p.title, &p.unit); err != nil {
			return err
		}
		if code := billMeasureCodeFromSource(p.code); code != "" {
			if t, e := s.measureTarget(code); e == nil && sameMeasureIdentity(p.title, p.unit, t) {
				p.measureCode = t.Code
			}
		}
		if p.measureCode == "" {
			if t, e := s.uniqueMeasureByIdentity(p.title, p.unit); e == nil {
				p.measureCode = t.Code
			} else if e != sql.ErrNoRows {
				_ = rows.Close()
				return e
			}
		}
		if p.measureCode != "" {
			list = append(list, p)
		}
	}
	if err := rows.Err(); err != nil {
		return err
	}
	_ = rows.Close()

	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	for _, p := range list {
		if _, err := tx.Exec(`UPDATE gf_bill_items SET measure_code=? WHERE id=? AND measure_code=''`, p.measureCode, p.id); err != nil {
			return err
		}
	}
	if err := s.reconcileBillStdByMeasure(tx); err != nil {
		return err
	}
	if _, err := tx.Exec(`INSERT INTO gf_measure_meta(key,val) VALUES('bill_links_v1','1')
ON CONFLICT(key) DO UPDATE SET val=excluded.val`); err != nil {
		return err
	}
	return tx.Commit()
}

// reconcileBillStdByMeasure 把同一非借用计量项目的清单行归到同一个 std_code。
// 已有标准码取使用最多的一个；没有则发新码。Borrowed 行保留自己的文字身份。
func (s *Store) reconcileBillStdByMeasure(ex executor) error {
	rows, err := ex.Query(`
SELECT id, measure_code, COALESCE(std_code,'')
FROM gf_bill_items
WHERE measure_code<>'' AND measure_borrowed=0
ORDER BY measure_code, id`)
	if err != nil {
		return err
	}
	type row struct {
		id      int64
		measure string
		std     string
	}
	var all []row
	for rows.Next() {
		var r row
		if err := rows.Scan(&r.id, &r.measure, &r.std); err != nil {
			_ = rows.Close()
			return err
		}
		all = append(all, r)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	_ = rows.Close()

	groups := map[string][]row{}
	for _, r := range all {
		groups[r.measure] = append(groups[r.measure], r)
	}
	keys := make([]string, 0, len(groups))
	for k := range groups {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, measure := range keys {
		counts := map[string]int{}
		for _, r := range groups[measure] {
			if r.std != "" {
				counts[r.std]++
			}
		}
		code := ""
		for c, n := range counts {
			if code == "" || n > counts[code] || (n == counts[code] && c < code) {
				code = c
			}
		}
		if code == "" {
			var specialty, title, unit, division string
			if err := ex.QueryRow(`
SELECT COALESCE(NULLIF(i.specialty,''), NULLIF(p.specialty,''), ''), i.title, COALESCE(i.unit,''), COALESCE(i.division,'')
FROM gf_bill_items i JOIN gf_projects p ON p.id=i.project_id WHERE i.id=?`,
				groups[measure][0].id).Scan(&specialty, &title, &unit, &division); err != nil {
				return err
			}
			c, err := s.assignBillStdForMeasure(ex, specialty, title, unit, division, measure, false)
			if err != nil {
				return err
			}
			code = c
		}
		for _, r := range groups[measure] {
			if r.std == code {
				continue
			}
			if _, err := ex.Exec(`UPDATE gf_bill_items SET std_code=? WHERE id=?`, code, r.id); err != nil {
				return err
			}
		}
	}
	return nil
}
