package workcost

// measure.go — 计量库（2026-11-30 用户定调「计量库放入造价数据库，可查看，也方便检索」）。
//
// gf_measure_items 一张表装两样：国家标准的项目（GB/T 50854-2024 附录 A～R，内置、随程序带，
// 每次开库按随技能走的表同步）和库内补充项目（标准里没有的：内置草案 + 模型 / 用户在库里
// 新增）。内核只存取，不认哪条是国标——判据、单位口径都在数据里。

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"
)

// MeasureSourceSupplement 库里新增的补充项目的来源标记（内置草案的来源由技能表带来）。
const MeasureSourceSupplement = "库内补充项目"

// MeasureItem 计量库的一行：一个标准项目（国标附录或库内补充项目）。
type MeasureItem struct {
	Code      string `json:"code"`
	Name      string `json:"name"`
	Unit      string `json:"unit"`
	Features  string `json:"features"`
	Rule      string `json:"rule"`
	Work      string `json:"work"`
	Appendix  string `json:"appendix"` // 标准项目：附录.节（E.2）；补充项目为空
	Source    string `json:"source"`
	Parent    string `json:"parent"` // 补充项目：所拆自的国标措施项目编码；其余为空
	Builtin   bool   `json:"builtin"`
	UpdatedAt string `json:"updatedAt"`
}

const measureCols = `code,name,unit,features,rule,work,appendix,source,parent,builtin,updated_at`

func scanMeasure(row interface{ Scan(...any) error }, it *MeasureItem) error {
	return row.Scan(&it.Code, &it.Name, &it.Unit, &it.Features, &it.Rule, &it.Work, &it.Appendix, &it.Source, &it.Parent, &it.Builtin, &it.UpdatedAt)
}

// SyncMeasureItems 把内置项目同步进库：同码覆盖（内置行以随技能走的表为准），库里新增的不动；
// 上次是内置、这次表里没有了的删掉。rev 与库里记的一致就不写（开库每次都会调，通常只是一次读）。
func (s *Store) SyncMeasureItems(rev string, seeds []MeasureItem) error {
	if s == nil || !s.Available() || rev == "" || len(seeds) == 0 {
		return nil
	}
	var cur string
	if err := s.db.QueryRow(`SELECT val FROM gf_measure_meta WHERE key='rev'`).Scan(&cur); err == nil && cur == rev {
		return s.EnsureBillMeasureLinks()
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	// 先把内置标记清掉：同步完仍是 0 且从没被用户动过的，就是表里已经没有的旧内置行。
	if _, err := tx.Exec(`UPDATE gf_measure_items SET builtin=0 WHERE builtin=1`); err != nil {
		return err
	}
	for _, it := range seeds {
		if _, err := tx.Exec(`INSERT INTO gf_measure_items(`+measureCols+`) VALUES(?,?,?,?,?,?,?,?,?,1,'')
			ON CONFLICT(code) DO UPDATE SET name=excluded.name,unit=excluded.unit,features=excluded.features,
			rule=excluded.rule,work=excluded.work,appendix=excluded.appendix,source=excluded.source,
			parent=excluded.parent,builtin=1`,
			it.Code, it.Name, it.Unit, it.Features, it.Rule, it.Work, it.Appendix, it.Source, it.Parent); err != nil {
			return fmt.Errorf("同步计量项目 %s: %w", it.Code, err)
		}
	}
	if _, err := tx.Exec(`DELETE FROM gf_measure_items WHERE builtin=0 AND updated_at=''`); err != nil {
		return err
	}
	if _, err := tx.Exec(`INSERT INTO gf_measure_meta(key,val) VALUES('rev',?) ON CONFLICT(key) DO UPDATE SET val=excluded.val`, rev); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM gf_measure_meta WHERE key='bill_links_v1'`); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	// 计量库内容变了才做一次保守补链，不在每次开句柄时全表扫描。
	return s.EnsureBillMeasureLinks()
}

// MeasureItems 检索：keyword 对编码 / 名称 / 项目特征做子串匹配（空 = 全部）；parent 非空只列
// 所拆自该措施项目的（连同它自己）；limit ≤ 0 不限。国标在前、补充项目在后，各按编码排。
func (s *Store) MeasureItems(keyword, parent string, limit int) ([]MeasureItem, error) {
	if s == nil || !s.Available() {
		return nil, nil
	}
	rows, err := s.db.Query(`SELECT `+measureCols+` FROM gf_measure_items
		WHERE (?='' OR parent=? OR code=?) ORDER BY builtin DESC, code`, parent, parent, parent)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	kw := intakeNorm(keyword)
	var out []MeasureItem
	for rows.Next() {
		var it MeasureItem
		if err := scanMeasure(rows, &it); err != nil {
			return nil, err
		}
		if kw != "" && !strings.Contains(intakeNorm(it.Code+" "+it.Name+" "+it.Features), kw) {
			continue
		}
		out = append(out, it)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if limit > 0 && len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}

// MeasureItemByCode 按编码取一条；没有返回 sql.ErrNoRows。
func (s *Store) MeasureItemByCode(code string) (MeasureItem, error) {
	var it MeasureItem
	if s == nil || !s.Available() {
		return it, sql.ErrNoRows
	}
	err := scanMeasure(s.db.QueryRow(`SELECT `+measureCols+` FROM gf_measure_items WHERE code=?`, code), &it)
	return it, err
}

// SaveMeasureItem 新增或修改库内补充项目：编码留空时发 M + 三位流水（接在最大号后面）；
// 内置项目（国标、内置草案）不能改。
func (s *Store) SaveMeasureItem(it MeasureItem) (MeasureItem, error) {
	it.Name, it.Unit, it.Features, it.Rule, it.Work = strings.TrimSpace(it.Name), strings.TrimSpace(it.Unit),
		strings.TrimSpace(it.Features), strings.TrimSpace(it.Rule), strings.TrimSpace(it.Work)
	if it.Name == "" || it.Unit == "" {
		return it, errors.New("计量项目要有名称和计量单位")
	}
	if it.Code != "" {
		old, err := s.MeasureItemByCode(it.Code)
		if err != nil {
			return it, fmt.Errorf("计量项目 %s 不存在: %w", it.Code, err)
		}
		if old.Builtin {
			return it, fmt.Errorf("%s 是内置的计量项目（%s），不能改", it.Code, old.Source)
		}
	} else {
		code, err := s.nextMeasureCode(s.db)
		if err != nil {
			return it, err
		}
		it.Code = code
	}
	if it.Source == "" {
		it.Source = MeasureSourceSupplement
	}
	it.Builtin = false
	it.UpdatedAt = time.Now().Format("2006-01-02 15:04:05")
	_, err := s.db.Exec(`INSERT INTO gf_measure_items(`+measureCols+`) VALUES(?,?,?,?,?,?,?,?,?,0,?)
		ON CONFLICT(code) DO UPDATE SET name=excluded.name,unit=excluded.unit,features=excluded.features,
		rule=excluded.rule,work=excluded.work,appendix=excluded.appendix,source=excluded.source,
		parent=excluded.parent,builtin=0,updated_at=excluded.updated_at`,
		it.Code, it.Name, it.Unit, it.Features, it.Rule, it.Work, it.Appendix, it.Source, it.Parent, it.UpdatedAt)
	if err != nil {
		return it, err
	}
	_, _ = s.db.Exec(`DELETE FROM gf_measure_meta WHERE key='bill_links_v1'`)
	if err := s.EnsureBillMeasureLinks(); err != nil {
		return it, err
	}
	return it, nil
}

// DeleteMeasureItem 删掉库里新增的补充项目；内置的不能删。
func (s *Store) DeleteMeasureItem(code string) error {
	it, err := s.MeasureItemByCode(code)
	if err != nil {
		return err
	}
	if it.Builtin {
		return fmt.Errorf("%s 是内置的计量项目（%s），不能删", code, it.Source)
	}
	if s.billMeasureColExists() {
		var refs int
		if err := s.db.QueryRow(`SELECT COUNT(*) FROM gf_bill_items WHERE measure_code=?`, code).Scan(&refs); err != nil {
			return err
		}
		if refs > 0 {
			return fmt.Errorf("计量项目 %s 仍被 %d 条清单行引用，不能删除；先改这些清单的 measure_code", code, refs)
		}
	}
	_, err = s.db.Exec(`DELETE FROM gf_measure_items WHERE code=?`, code)
	return err
}

// nextMeasureCode 发 M + 流水：三位起步（M001…M999），999 之后自然扩成四位
// （M1000…）——码位不够就扩宽，不回绕。旧实现只认 length(code)=4 的码，M999
// 之后每次都再发 M1000：SaveMeasureItem 是 ON CONFLICT DO UPDATE 的 upsert，
// 同一槽被反复覆盖，新增的计量项目悄悄互相顶掉（2026-12-29 用户报）。
// 取最大改按「先宽度后码序」排序——字符串 MAX 在混合宽度下 M999 > M1000，不能用。
func (s *Store) nextMeasureCode(ex executor) (string, error) {
	var max string
	if err := ex.QueryRow(
		`SELECT COALESCE((SELECT code FROM gf_measure_items WHERE code GLOB 'M[0-9]*' ORDER BY length(code) DESC, code DESC LIMIT 1), '')`,
	).Scan(&max); err != nil {
		return "", err
	}
	n := 0
	if max != "" {
		if _, err := fmt.Sscanf(max, "M%d", &n); err != nil {
			return "", err
		}
	}
	return fmt.Sprintf("M%03d", n+1), nil
}

// SaveMeasureItems 批量落补充项目（fbmy9b5jgl-0）：单事务整批提交。此前工具层
// 逐条走 SaveMeasureItem——每条「取码 + INSERT + 删关联标记 + 重建清单关联」
// 各自为政，330 条实测约 0.9–1s/条，MCP 客户端超时后一半已落库却无回执，续跑
// 无从对账。现在码位一次取起点、事务内顺序发放（M%03d 宽度自然扩到四位），
// 清单关联整批只重建一次；任一条失败整批回滚，不产生半批状态。码只做新增
// 分配（带 code 的改写仍走单条 SaveMeasureItem）。返回按入参序带回分配的码。
func (s *Store) SaveMeasureItems(items []MeasureItem) ([]MeasureItem, error) {
	if s == nil || !s.Available() {
		return nil, errors.New("造价库不可用")
	}
	if len(items) == 0 {
		return nil, nil
	}
	clean := make([]MeasureItem, 0, len(items))
	for _, it := range items {
		it.Name, it.Unit, it.Features, it.Rule, it.Work = strings.TrimSpace(it.Name), strings.TrimSpace(it.Unit),
			strings.TrimSpace(it.Features), strings.TrimSpace(it.Rule), strings.TrimSpace(it.Work)
		if it.Name == "" || it.Unit == "" {
			return nil, errors.New("计量项目要有名称和计量单位")
		}
		if it.Code != "" {
			return nil, fmt.Errorf("批量新增只分配新码，不接受自带 code（%s）——改写已有项走单条 SaveMeasureItem", it.Code)
		}
		clean = append(clean, it)
	}
	tx, err := s.db.Begin()
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()
	maxCode, err := s.nextMeasureCode(tx)
	if err != nil {
		return nil, err
	}
	// nextMeasureCode 返回的已是「下一个可用码号」（内部 max+1），直接作起点
	// 顺序发放——不要再 +1（首版 off-by-one 被回归当场抓住）。
	base := 0
	if _, err := fmt.Sscanf(maxCode, "M%d", &base); err != nil {
		return nil, err
	}
	for i := range clean {
		clean[i].Code = fmt.Sprintf("M%0*d", codeWidth(base+i), base+i)
		clean[i].Source = MeasureSourceSupplement
		clean[i].Builtin = false
		clean[i].UpdatedAt = time.Now().Format("2006-01-02 15:04:05")
		if _, err := tx.Exec(`INSERT INTO gf_measure_items(`+measureCols+`) VALUES(?,?,?,?,?,?,?,?,?,0,?)`,
			clean[i].Code, clean[i].Name, clean[i].Unit, clean[i].Features, clean[i].Rule, clean[i].Work,
			clean[i].Appendix, clean[i].Source, clean[i].Parent, clean[i].UpdatedAt); err != nil {
			return nil, fmt.Errorf("计量项目 %s（%s）落库失败: %w", clean[i].Code, clean[i].Name, err)
		}
	}
	if _, err := tx.Exec(`DELETE FROM gf_measure_meta WHERE key='bill_links_v1'`); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	if err := s.EnsureBillMeasureLinks(); err != nil {
		return clean, err
	}
	return clean, nil
}

// codeWidth 码位最小宽度：≤999 三位（M001 起），跨过 999 起自然扩四位（fbmy8s0o38-0
// 同款口径——宽度跟随数量，不截断）。
func codeWidth(n int) int {
	if n >= 1000 {
		return 4
	}
	return 3
}
