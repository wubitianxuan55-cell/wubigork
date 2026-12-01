package workcost

// billstd.go — 标准清单项（2026-11-30）。
//
// 用户定调：没有招标清单时「参考库里同类项目的清单」，而「把一个清单（项目特征约束）
// 拆解成通用定额是关键，能复用才是一个造价数据库的灵魂」。库里各项目的清单行各编
// 各的码（TL40 / Q01 / 025B 的国标码），同一个清单项对不上号，拆解关系也就聚不起来。
//
// 标准清单项码（std_code）给清单行一个与项目编码无关的身份。V47 起主身份是
// measure_code（计量库九位 / M 码）；历史无链或明确借用的行才退回「专业 + 归一名称 +
// 归一单位」。保存清单行时自动归并（已有就沿用、没有就新发），存量在开库后补授。
// 码族 B + 专业2 + 分部2 + 流水3（分部段与清单自有码共用一套段号，见 gcode.go）。
//
// 拆解模板（BillTemplate）：同一个标准清单项在各项目里挂了哪些定额、各用多少
// 换算系数、项目特征怎么写的——按标准码聚合清单挂接记录得出，只读。新项目没有招标
// 清单时，先取库内同类清单的模板，再按本项目的特征调规格档与系数。

import (
	"database/sql"
	"fmt"
	"sort"
	"strings"
)

// BillStdIdentity 标准清单项身份键：归一名称 + 归一单位（专业在外面比）。
func BillStdIdentity(title, unit string) string {
	return intakeNorm(title) + "\x1f" + normBillUnit(unit)
}

// BillNormTitle 名称归一（标准清单项按名称找时用）。
func BillNormTitle(s string) string { return intakeNorm(s) }

// billStdColExists 库升到 V44 了吗（旧夹具 / 迁移前的读面不碰标准码）。
func (s *Store) billStdColExists() bool {
	var n int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM pragma_table_info('gf_bill_items') WHERE name='std_code'`).Scan(&n); err != nil {
		return false
	}
	return n > 0
}

// findBillStd 按身份找已有的标准清单项码：同专业（或任一方未标注）同身份的行里
// 用得最多的那个码；没有返回空串。
func (s *Store) findBillStd(ex executor, specialty, title, unit string) (string, error) {
	if strings.TrimSpace(title) == "" {
		return "", nil
	}
	rows, err := ex.Query(`
SELECT COALESCE(NULLIF(i.specialty,''), NULLIF(p.specialty,''), ''), i.title, COALESCE(i.unit,''), i.std_code, COUNT(*)
FROM gf_bill_items i JOIN gf_projects p ON p.id=i.project_id
WHERE i.std_code <> ''
GROUP BY 1, i.title, i.unit, i.std_code`)
	if err != nil {
		return "", err
	}
	defer func() { _ = rows.Close() }()
	sp := strings.TrimSpace(specialty)
	identity := BillStdIdentity(title, unit)
	counts := map[string]int{}
	for rows.Next() {
		var esp, t, u, code string
		var n int
		if err := rows.Scan(&esp, &t, &u, &code, &n); err != nil {
			continue
		}
		if esp != "" && sp != "" && esp != sp {
			continue
		}
		if BillStdIdentity(t, u) == identity {
			counts[code] += n
		}
	}
	if len(counts) == 0 {
		return "", rows.Err()
	}
	codes := make([]string, 0, len(counts))
	for c := range counts {
		codes = append(codes, c)
	}
	sort.Slice(codes, func(i, j int) bool {
		if a, b := counts[codes[i]], counts[codes[j]]; a != b {
			return a > b
		}
		return codes[i] < codes[j]
	})
	return codes[0], rows.Err()
}

// newBillStdCode 给新标准清单项发码：B + 专业2 + 分部2 + 流水3。水位与三族自有码同表
// （前缀 B… 不与 Q/D/R 撞键），删行不回退。
func (s *Store) newBillStdCode(ex executor, specName, division string) (string, error) {
	spec, err := s.specCode(ex, specName)
	if err != nil {
		return "", err
	}
	slot, err := s.slotOrd(ex, "Q", spec, division)
	if err != nil {
		return "", err
	}
	prefix := "B" + spec + slot
	var last int64
	err = ex.QueryRow(`SELECT last FROM gf_gcode_seq WHERE prefix=?`, prefix).Scan(&last)
	switch {
	case err == nil:
	case err == sql.ErrNoRows:
		// 首次发放：从既有数据收水位（补授中断重跑时数据里可能已有该前缀的码）。
		if e := ex.QueryRow(`SELECT COALESCE(MAX(CAST(substr(std_code,?) AS INTEGER)),0)
FROM gf_bill_items WHERE substr(std_code,1,?)=? AND length(std_code)>?`,
			len(prefix)+1, len(prefix), prefix, len(prefix)).Scan(&last); e != nil {
			return "", e
		}
	default:
		return "", err
	}
	next := last + 1
	if _, err := ex.Exec(`INSERT INTO gf_gcode_seq(prefix, last) VALUES(?,?)
ON CONFLICT(prefix) DO UPDATE SET last=MAX(last, excluded.last)`, prefix, next); err != nil {
		return "", err
	}
	return fmt.Sprintf("%s%03d", prefix, next), nil
}

// assignBillStd 保存清单行时定标准码：已有同身份的就沿用，没有就新发。
func (s *Store) assignBillStd(ex executor, specialty, title, unit, division string) (string, error) {
	return s.assignBillStdForMeasure(ex, specialty, title, unit, division, "", false)
}

// findBillStdByMeasure 同一非借用计量项目已有标准码时直接沿用。跨项目、跨项目
// 原码的名称同义项靠这里归并，而不是再按模型写出的文字另发一个 B 码。
func (s *Store) findBillStdByMeasure(ex executor, measureCode string) (string, error) {
	measureCode = strings.TrimSpace(measureCode)
	if measureCode == "" || !s.billMeasureColExists() {
		return "", nil
	}
	rows, err := ex.Query(`
SELECT std_code, COUNT(*)
FROM gf_bill_items
WHERE measure_code=? AND measure_borrowed=0 AND std_code<>''
GROUP BY std_code
ORDER BY COUNT(*) DESC, std_code
LIMIT 1`, measureCode)
	if err != nil {
		return "", err
	}
	defer func() { _ = rows.Close() }()
	if !rows.Next() {
		return "", rows.Err()
	}
	var code string
	var n int
	if err := rows.Scan(&code, &n); err != nil {
		return "", err
	}
	return code, rows.Err()
}

// assignBillStdForMeasure 有可用的计量项目时先按它归并；借用口径或历史无链继续
// 走原来的「专业 + 名称 + 单位」文字身份。
func (s *Store) assignBillStdForMeasure(ex executor, specialty, title, unit, division, measureCode string, borrowed bool) (string, error) {
	if measureCode != "" && !borrowed {
		if code, err := s.findBillStdByMeasure(ex, measureCode); err != nil || code != "" {
			return code, err
		}
		// 计量项目优先时不能把另一计量项目下同名的历史 B 码拿来复用。
		// 只有该 B 码尚未绑定其它计量项目（纯历史文字身份）才可承接。
		if code, err := s.findBillStd(ex, specialty, title, unit); err != nil {
			return "", err
		} else if code != "" {
			other, err := s.billStdHasOtherMeasure(ex, code, measureCode)
			if err != nil {
				return "", err
			}
			if other {
				return s.newBillStdCode(ex, specialty, division)
			}
			return code, nil
		}
		return s.newBillStdCode(ex, specialty, division)
	}
	code, err := s.findBillStd(ex, specialty, title, unit)
	if err != nil || code != "" {
		return code, err
	}
	return s.newBillStdCode(ex, specialty, division)
}

func (s *Store) billStdHasOtherMeasure(ex executor, stdCode, measureCode string) (bool, error) {
	if stdCode == "" || !s.billMeasureColExists() {
		return false, nil
	}
	var n int
	if err := ex.QueryRow(`SELECT COUNT(*) FROM gf_bill_items
WHERE std_code=? AND measure_code<>'' AND measure_code<>?`, stdCode, measureCode).Scan(&n); err != nil {
		return false, err
	}
	return n > 0, nil
}

// EnsureBillStd 存量补授（幂等，Open 时调用）：std_code 为空的清单行按身份归并到
// 已有的标准清单项，没有就发新码。库还没升到 V44 时静默跳过。
func (s *Store) EnsureBillStd() error {
	if err := s.requireDB(); err != nil {
		return err
	}
	if !s.billStdColExists() {
		return nil
	}
	query := `
SELECT i.id, COALESCE(NULLIF(i.specialty,''), NULLIF(p.specialty,''), ''), i.title, COALESCE(i.unit,''), COALESCE(i.division,'')`
	if s.billMeasureColExists() {
		query += `, COALESCE(i.measure_code,''), COALESCE(i.measure_borrowed,0)`
	}
	query += `
FROM gf_bill_items i JOIN gf_projects p ON p.id=i.project_id
WHERE i.std_code = '' ORDER BY i.id`
	rows, err := s.db.Query(query)
	if err != nil {
		return err
	}
	type pending struct {
		id                          int64
		specialty, title, unit, div string
		measure                     string
		borrowed                    int
	}
	var list []pending
	for rows.Next() {
		var r pending
		var scanErr error
		if s.billMeasureColExists() {
			scanErr = rows.Scan(&r.id, &r.specialty, &r.title, &r.unit, &r.div, &r.measure, &r.borrowed)
		} else {
			scanErr = rows.Scan(&r.id, &r.specialty, &r.title, &r.unit, &r.div)
		}
		if scanErr == nil {
			list = append(list, r)
		}
	}
	_ = rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	if len(list) == 0 {
		return nil
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	if err := s.seedSpecialtyCodes(tx); err != nil {
		return err
	}
	for _, r := range list {
		code, err := s.assignBillStdForMeasure(tx, r.specialty, r.title, r.unit, r.div, r.measure, r.borrowed != 0)
		if err != nil {
			return err
		}
		if _, err := tx.Exec(`UPDATE gf_bill_items SET std_code=? WHERE id=?`, code, r.id); err != nil {
			return err
		}
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	return nil
}

// BillStdRef 一个标准清单项的概要。
type BillStdRef struct {
	StdCode     string `json:"stdCode"`
	MeasureCode string `json:"measureCode"`
	Title       string `json:"title"`
	Unit        string `json:"unit"`
	Division    string `json:"division"`
	Specialty   string `json:"specialty"`
	Projects    int    `json:"projects"` // 多少个项目有这个清单项
	Rows        int    `json:"rows"`
}

// BillStdIndex 全库标准清单项概要，按标准码归并（检索回执与模板入口用）。
func (s *Store) BillStdIndex() (map[string]*BillStdRef, error) {
	out := map[string]*BillStdRef{}
	if !s.billStdColExists() {
		return out, nil
	}
	measureExpr := "''"
	if s.billMeasureColExists() {
		measureExpr = "COALESCE(i.measure_code,'')"
	}
	rows, err := s.db.Query(`
SELECT i.std_code, ` + measureExpr + `, i.title, COALESCE(i.unit,''), COALESCE(i.division,''), i.project_id,
  COALESCE(NULLIF(i.specialty,''), NULLIF(p.specialty,''), '')
FROM gf_bill_items i JOIN gf_projects p ON p.id=i.project_id
WHERE i.std_code <> '' ORDER BY i.std_code, i.id`)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	titles := map[string]map[string]int{}
	specs := map[string]map[string]int{}
	measures := map[string]map[string]int{}
	for rows.Next() {
		var code, measure, title, unit, div, esp string
		var pid int64
		if err := rows.Scan(&code, &measure, &title, &unit, &div, &pid, &esp); err != nil {
			continue
		}
		r := out[code]
		if r == nil {
			r = &BillStdRef{StdCode: code, Title: title, Unit: unit, Division: div}
			out[code] = r
			titles[code] = map[string]int{}
			specs[code] = map[string]int{}
			measures[code] = map[string]int{}
		}
		r.Rows++
		if titles[code][fmt.Sprintf("%d", pid)] == 0 {
			r.Projects++
		}
		titles[code][fmt.Sprintf("%d", pid)]++
		if esp != "" {
			// 专业取各行里最常见的（同标准清单项的行专业应一致，空=待整理的不计）。
			specs[code][esp]++
			if specs[code][esp] > specs[code][r.Specialty] {
				r.Specialty = esp
			}
		}
		if measure != "" {
			measures[code][measure]++
			if measures[code][measure] > measures[code][r.MeasureCode] {
				r.MeasureCode = measure
			}
		}
	}
	return out, rows.Err()
}

// BillStdByItems 这些清单行各自的标准清单项码（清单行 id → 标准码；没有的行不在表里）。
func (s *Store) BillStdByItems(ids []int64) (map[int64]string, error) {
	out := map[int64]string{}
	if len(ids) == 0 || !s.billStdColExists() {
		return out, nil
	}
	ph := strings.TrimSuffix(strings.Repeat("?,", len(ids)), ",")
	args := make([]any, len(ids))
	for i, id := range ids {
		args[i] = id
	}
	rows, err := s.db.Query(`SELECT id, std_code FROM gf_bill_items WHERE id IN (`+ph+`) AND std_code<>''`, args...)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	for rows.Next() {
		var id int64
		var code string
		if err := rows.Scan(&id, &code); err == nil {
			out[id] = code
		}
	}
	return out, rows.Err()
}

// BillTemplateQuota 拆解模板里的一道定额。
type BillTemplateQuota struct {
	Code     string  `json:"code"`
	Title    string  `json:"title"`
	Unit     string  `json:"unit"`
	Projects int     `json:"projects"` // 多少个项目的清单项挂了它
	Rows     int     `json:"rows"`     // 多少条清单行挂了它
	Factor   float64 `json:"factor"`   // 每一个清单单位含几个定额单位（各挂接的中位数）
}

// BillTemplateFeature 一个项目写这个清单项时写的项目特征。
type BillTemplateFeature struct {
	Project  string  `json:"project"`
	Title    string  `json:"title"`
	Unit     string  `json:"unit"`
	Quantity float64 `json:"quantity"`
	Feature  string  `json:"feature"`
}

// BillTemplate 一个标准清单项的拆解模板。
type BillTemplate struct {
	Std      *BillStdRef           `json:"std"`
	Quotas   []BillTemplateQuota   `json:"quotas"`
	Features []BillTemplateFeature `json:"features"`
	NoQuota  int                   `json:"noQuota"` // 没走定额的行数
}

// BillTemplate 按标准清单项码聚合清单挂接记录（只读）：各项目挂了哪些定额、换算
// 系数取中位数（挂接量 ÷ 清单工程量；挂接量 0 = 跟随清单工程量，按 1 计）、项目特征
// 原文。没有这个标准码返回 nil。
func (s *Store) BillTemplate(stdCode string) (*BillTemplate, error) {
	stdCode = strings.TrimSpace(stdCode)
	if stdCode == "" || !s.billStdColExists() {
		return nil, nil
	}
	tpl := &BillTemplate{Quotas: []BillTemplateQuota{}, Features: []BillTemplateFeature{}}
	measureExpr := "''"
	if s.billMeasureColExists() {
		measureExpr = "COALESCE(i.measure_code,'')"
	}
	irows, err := s.db.Query(`
SELECT i.id, i.title, COALESCE(i.unit,''), COALESCE(i.division,''), `+measureExpr+`, i.quantity, COALESCE(i.feature,''), COALESCE(i.quota_code,''),
  COALESCE(p.name,''), p.id
FROM gf_bill_items i JOIN gf_projects p ON p.id=i.project_id
WHERE i.std_code=? ORDER BY i.id`, stdCode)
	if err != nil {
		return nil, err
	}
	type brow struct {
		id, pid                                int64
		title, unit, div, measure, feature, qc string
		project                                string
		quantity                               float64
	}
	var bills []brow
	for irows.Next() {
		var b brow
		if err := irows.Scan(&b.id, &b.title, &b.unit, &b.div, &b.measure, &b.quantity, &b.feature, &b.qc, &b.project, &b.pid); err == nil {
			bills = append(bills, b)
		}
	}
	_ = irows.Close()
	if err := irows.Err(); err != nil {
		return nil, err
	}
	if len(bills) == 0 {
		return nil, nil
	}
	// 概要：名称 / 单位 / 分部取各项目里最常见的写法。
	tally := func(pick func(b brow) string) string {
		counts := map[string]int{}
		for _, b := range bills {
			if v := pick(b); v != "" {
				counts[v]++
			}
		}
		best := ""
		for v, n := range counts {
			if n > counts[best] || (n == counts[best] && best == "") || (n == counts[best] && v < best) {
				best = v
			}
		}
		return best
	}
	projs := map[int64]bool{}
	for _, b := range bills {
		projs[b.pid] = true
	}
	tpl.Std = &BillStdRef{StdCode: stdCode, MeasureCode: tally(func(b brow) string { return b.measure }), Title: tally(func(b brow) string { return b.title }),
		Unit: tally(func(b brow) string { return b.unit }), Division: tally(func(b brow) string { return b.div }),
		Projects: len(projs), Rows: len(bills)}

	// 挂接：引用表为准，老数据退回清单主定额列。
	type agg struct {
		projects map[string]bool
		rows     int
		factors  []float64
	}
	aggs := map[string]*agg{}
	order := []string{}
	byID := map[int64]brow{}
	for _, b := range bills {
		byID[b.id] = b
	}
	add := func(code string, b brow, linkQty float64, hasLink bool) {
		code = strings.TrimSpace(code)
		if code == "" {
			return
		}
		a := aggs[code]
		if a == nil {
			a = &agg{projects: map[string]bool{}}
			aggs[code] = a
			order = append(order, code)
		}
		a.projects[fmt.Sprintf("%d", b.pid)] = true
		a.rows++
		f := 1.0
		if hasLink && linkQty > 0 && b.quantity > 0 {
			f = linkQty / b.quantity
		}
		a.factors = append(a.factors, f)
	}
	linked := map[int64]bool{}
	lrows, err := s.db.Query(`
SELECT l.bill_item_id, l.quota_code, l.quantity
FROM gf_bill_quota_links l JOIN gf_bill_items i ON i.id = l.bill_item_id
WHERE i.std_code = ? ORDER BY l.bill_item_id, l.id`, stdCode)
	if err != nil {
		return nil, err
	}
	for lrows.Next() {
		var id int64
		var code string
		var qty float64
		if err := lrows.Scan(&id, &code, &qty); err != nil {
			continue
		}
		b, ok := byID[id]
		if !ok {
			continue
		}
		linked[id] = true
		add(code, b, qty, true)
	}
	_ = lrows.Close()
	if err := lrows.Err(); err != nil {
		return nil, err
	}
	for _, b := range bills {
		if linked[b.id] {
			continue
		}
		if strings.TrimSpace(b.qc) == "" {
			tpl.NoQuota++
			continue
		}
		add(b.qc, b, 0, false)
	}
	for _, code := range order {
		a := aggs[code]
		t := BillTemplateQuota{Code: code, Projects: len(a.projects), Rows: a.rows, Factor: medianFloat(a.factors)}
		if q, err := s.GetQuota(code); err == nil {
			t.Title, t.Unit = q.Title, q.Unit
		}
		tpl.Quotas = append(tpl.Quotas, t)
	}
	sort.SliceStable(tpl.Quotas, func(i, j int) bool {
		if a, b := tpl.Quotas[i].Projects, tpl.Quotas[j].Projects; a != b {
			return a > b
		}
		return tpl.Quotas[i].Code < tpl.Quotas[j].Code
	})
	for _, b := range bills {
		if strings.TrimSpace(b.feature) == "" {
			continue
		}
		tpl.Features = append(tpl.Features, BillTemplateFeature{Project: b.project, Title: b.title, Unit: b.unit,
			Quantity: b.quantity, Feature: strings.TrimSpace(b.feature)})
	}
	return tpl, nil
}
