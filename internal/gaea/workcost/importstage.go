package workcost

// importstage.go — 模型读表导入的暂存、勾稽与提交（2026-11-25 用户拍板：造价资料
// 格式不固定，不只是标准五表；导入由模型读资料、整理后整批提交。五表机械解析只留
// 作标准模版的快速通道，见 projectapply.go）。
//
// 一次导入 = 一个暂存会话（ImportSession）：
//
//	Open   登记来源与项目口径（专业/地区/计价期过规矩）与资料里的控制数；
//	Add    模型分批提交整理好的工料机 / 定额 / 清单行——每行可带来源位置（哪张表第
//	       几行）。程序当场按库的规矩校验：不合规的行退回并说明原因，合规的进暂存区；
//	Check  勾稽（只读）：引用完整 / 回读核对（程序回到文件里读那一行，提交的每个数
//	       必须在那行里出现——数字由模型搬运，这一步防抄错）/ 控制数 / 单价对照；
//	Commit 演练只出报告；正式写入（按编码/身份幂等，中断可重提）。
//
// 暂存只在内存里，库里一行不动；正式提交才写库。规矩（rules.go）在 Add 与 Commit
// 两道都把关——暂存区里的行也可能因为后来字典变了而不再合规。

import (
	"encoding/csv"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"

	"github.com/xuri/excelize/v2"
)

// ImportMaxPerBatch import_add 单批每个数组最多多少行（模型一次整理得动的量）。
const ImportMaxPerBatch = 200

// ── 入参 ─────────────────────────────────────────────────────────────

// ImportSrc 一行数据在资料里的位置——回读核对的锚点。
type ImportSrc struct {
	Sheet string `json:"sheet"` // 工作表名（xlsx 必给；csv 留空）
	Row   int    `json:"row"`   // 行号（从 1 起，与 Excel 一致）
}

func (l *ImportSrc) label() string {
	if l == nil {
		return ""
	}
	if l.Sheet == "" {
		return fmt.Sprintf("第 %d 行", l.Row)
	}
	return fmt.Sprintf("%s 第 %d 行", l.Sheet, l.Row)
}

// ImportResource 模型整理好的一条工料机。
type ImportResource struct {
	Code         string     `json:"code"` // 可空（提交时自动分配）；被定额含量行引用的必须给
	Kind         string     `json:"kind"`
	Title        string     `json:"title"`
	Spec         string     `json:"spec"`
	Unit         string     `json:"unit"`
	Price        *float64   `json:"price"`         // 单价：同时作基准价与现行价
	BasePrice    *float64   `json:"base_price"`    // 单独给时优先于 price
	CurrentPrice *float64   `json:"current_price"` // 单独给时优先于 price
	CategoryPath string     `json:"category_path"` // 字典值；空=待整理
	Region       string     `json:"region"`        // 不给=项目所在地区
	Period       string     `json:"period"`        // 现行价的期；不给=项目计价期
	PriceType    string     `json:"price_type"`
	Source       string     `json:"source"`
	Note         string     `json:"note"`
	Src          *ImportSrc `json:"src"`
	Derived      []string   `json:"derived"` // 由模型换算（不是照抄）的字段名，回读时不核
}

// ImportQuotaItem 模型整理好的一条定额含量行。
type ImportQuotaItem struct {
	ResourceCode string     `json:"resource_code"`
	Quantity     float64    `json:"quantity"`
	LossRate     float64    `json:"loss_rate"`
	Note         string     `json:"note"`
	Src          *ImportSrc `json:"src"` // 明细行的来源位置；不给=这一行不回读
}

// ImportQuota 模型整理好的一条消耗定额。
type ImportQuota struct {
	Code         string            `json:"code"`
	Title        string            `json:"title"`
	Unit         string            `json:"unit"`
	Specialty    string            `json:"specialty"` // 不给=项目专业
	Chapter      string            `json:"chapter"`
	CategoryPath string            `json:"category_path"`
	Source       string            `json:"source"`
	Region       string            `json:"region"` // 不给=项目所在地区（定额地区与上游项目挂钩）
	Note         string            `json:"note"`
	Items        []ImportQuotaItem `json:"items"`
	Src          *ImportSrc        `json:"src"`
	Derived      []string          `json:"derived"`
}

// ImportBill 模型整理好的一条清单行。
type ImportBill struct {
	Code            string   `json:"code"` // 项目/标书原码；空=自动 P 序号
	MeasureCode     string   `json:"measure_code"`
	MeasureBorrowed bool     `json:"measure_borrowed"`
	Title           string   `json:"title"`
	Unit            string   `json:"unit"`
	Division        string   `json:"division"`
	Specialty       string   `json:"specialty"` // 不给=跟随项目专业
	Quantity        float64  `json:"quantity"`
	QuantityExpr    string   `json:"quantity_expr"`
	QuotaCode       string   `json:"quota_code"`
	QuotaCodes      []string `json:"quota_codes"`
	// QuotaFactors 定额换算系数（定额编码 → 每一个清单单位包含几个定额单位；三级
	// 树表里是定额行「工程量」列）。没列的定额按 1 计。系数必须进金额链：清单
	// 综合单价 = Σ(定额单价 × 系数)——漏传它，系数 ≠1 的定额块金额链就偏低。
	QuotaFactors  map[string]float64 `json:"quota_factors,omitempty"`
	Feature       string             `json:"feature"`
	PriceOverride float64            `json:"price_override"`
	ListPrice     float64            `json:"list_price"` // 原表综合单价（单价对照用）
	Src           *ImportSrc         `json:"src"`
	Derived       []string           `json:"derived"`
}

// links 该行挂接的定额（主定额在前，其余保序；空码与重复码剔除）。Quantity =
// 该定额参与合价的工程量：换算系数 ≠1 时是 清单工程量 × 系数，否则 0（跟随清单
// 工程量）。
func (in ImportBill) links() []BillQuotaLinkInput {
	var out []BillQuotaLinkInput
	seen := map[string]bool{}
	add := func(c string) {
		c = strings.TrimSpace(c)
		if c == "" || seen[c] {
			return
		}
		seen[c] = true
		var q float64
		if f := in.factorOf(c); in.Quantity > 0 && f != 1 {
			q = in.Quantity * f
		}
		out = append(out, BillQuotaLinkInput{QuotaCode: c, Quantity: q})
	}
	add(in.QuotaCode)
	for _, c := range in.QuotaCodes {
		add(c)
	}
	return out
}

// factorOf 挂接定额的换算系数（没列、0 = 1）。负数在 billOf 退回，这里按 1 计。
func (in ImportBill) factorOf(code string) float64 {
	if f, ok := in.QuotaFactors[strings.TrimSpace(code)]; ok && f > 0 {
		return f
	}
	return 1
}

// ImportProject 导入的项目口径与封面。
type ImportProject struct {
	Name                     string   `json:"name"`
	FileName                 string   `json:"file_name"`
	Source                   string   `json:"source"`
	Location                 string   `json:"location"`
	Region                   string   `json:"region"`
	Specialty                string   `json:"specialty"`
	PricePeriod              string   `json:"price_period"`
	Duration                 string   `json:"duration"`
	Pricing                  string   `json:"pricing"`
	ManagementRate           *float64 `json:"management_rate"`
	RegulatoryRate           *float64 `json:"regulatory_rate"`
	ProfitRate               *float64 `json:"profit_rate"`
	TaxRate                  *float64 `json:"tax_rate"`
	ProfitIncludesRegulatory *bool    `json:"profit_includes_regulatory"`
	ControlPrice             *float64 `json:"control_price"`
}

func (p ImportProject) anyRate() bool {
	return p.ManagementRate != nil || p.RegulatoryRate != nil || p.ProfitRate != nil || p.TaxRate != nil
}

func (p ImportProject) rates() *RateSet {
	if !p.anyRate() {
		return nil // 一个费率都没给：同名项目不动已存费率，新项目落显式全零
	}
	rs := &RateSet{}
	if p.ManagementRate != nil {
		rs.ManagementRate = *p.ManagementRate
	}
	if p.RegulatoryRate != nil {
		rs.RegulatoryRate = *p.RegulatoryRate
	}
	if p.ProfitRate != nil {
		rs.ProfitRate = *p.ProfitRate
	}
	if p.TaxRate != nil {
		rs.TaxRate = *p.TaxRate
	}
	return rs
}

// ImportControls 资料里的控制数——模型从资料上读到的「总量」，程序拿来对暂存数据。
// 都是可选的；给了才比。
type ImportControls struct {
	Resources *int     `json:"resources"`          // 工料机价格表的行数
	Quotas    *int     `json:"quotas"`             // 定额子目（综合单价分析）条数
	Bills     *int     `json:"bills"`              // 清单行数
	BillTotal *float64 `json:"bill_total"`         // 清单合计 = Σ(工程量 × 原表综合单价)
	PriceSum  *float64 `json:"resource_price_sum"` // 工料机单价合计
}

// ── 会话 ─────────────────────────────────────────────────────────────

// ImportSession 一次导入的暂存会话。只在内存里；Open 后由工具层按 import_id 保管。
type ImportSession struct {
	ID         string
	SourcePath string // 资料的绝对路径；只为回读核对用，不解析它的结构
	Project    ImportProject
	Controls   ImportControls
	// 默认口径（已过规矩并归一）：行里没给时用它。
	Specialty string
	Region    string
	Period    string

	resources []ImportResource
	quotas    []ImportQuota
	bills     []ImportBill
	resIdx    map[string]int
	quotaIdx  map[string]int
	billIdx   map[string]int
	source    *importSource
}

var importSeq atomic.Int64

// OpenImport 开一次导入：登记来源与项目口径、控制数。口径过规矩（专业、地区在字典里，
// 计价期 YYYY-MM），不过规矩当场拒。项目可以不给（只导工料机/定额）——清单行提交时
// 再要求。
func (s *Store) OpenImport(sourcePath string, project ImportProject, controls ImportControls) (*ImportSession, error) {
	if err := s.requireDB(); err != nil {
		return nil, err
	}
	period, region, err := s.ValidateProjectScope(project.Specialty, project.Region, project.PricePeriod)
	if err != nil {
		return nil, fmt.Errorf("导入口径不合规矩：%w", err)
	}
	project.Name = strings.TrimSpace(project.Name)
	project.Region = region // 归一后的省级全称（地区只到省）：会话与暂存落库全用省名
	project.Specialty = strings.TrimSpace(project.Specialty)
	return &ImportSession{
		ID: fmt.Sprintf("imp-%d", importSeq.Add(1)), SourcePath: strings.TrimSpace(sourcePath),
		Project: project, Controls: controls,
		Specialty: project.Specialty, Region: project.Region, Period: period,
		resIdx: map[string]int{}, quotaIdx: map[string]int{}, billIdx: map[string]int{},
	}, nil
}

// Close 释放会话占着的资源文件句柄。
func (imp *ImportSession) Close() {
	if imp != nil && imp.source != nil {
		imp.source.Close()
		imp.source = nil
	}
}

// Staged 暂存区三类行的条数。
func (imp *ImportSession) Staged() (resources, quotas, bills int) {
	return len(imp.resources), len(imp.quotas), len(imp.bills)
}

// defaultSource 行里没给来源时的缺省值（溯源到资料文件）。
func (imp *ImportSession) defaultSource() string {
	if imp.SourcePath == "" {
		return "导入"
	}
	return "导入：" + filepath.Base(imp.SourcePath)
}

func (imp *ImportSession) hasQuotaCode(s *Store, code string) bool {
	if _, ok := imp.quotaIdx[code]; ok {
		return true
	}
	_, err := s.GetQuota(code)
	return err == nil
}

func (imp *ImportSession) hasResourceCode(s *Store, code string) bool {
	if _, ok := imp.resIdx[code]; ok {
		return true
	}
	_, err := s.GetResourceByCode(code)
	return err == nil
}

func isDerived(derived []string, field string) bool {
	for _, d := range derived {
		if strings.TrimSpace(d) == field {
			return true
		}
	}
	return false
}

// ── 入暂存 ───────────────────────────────────────────────────────────

// ImportReject 一条被退回的行及原因。
type ImportReject struct {
	Index   int      `json:"index"` // 本批里的序号（从 1 起）
	Code    string   `json:"code"`
	Title   string   `json:"title"`
	Reasons []string `json:"reasons"`
}

// ImportAddResult 一批提交的结果。
type ImportAddResult struct {
	Kind     string         `json:"kind"` // resource / quota / bill
	Accepted int            `json:"accepted"`
	Replaced int            `json:"replaced"` // 覆盖了暂存区里同码的行
	Rejected []ImportReject `json:"rejected"`
	// 暂存区合计（三类）。
	StagedResources int `json:"stagedResources"`
	StagedQuotas    int `json:"stagedQuotas"`
	StagedBills     int `json:"stagedBills"`
}

func (imp *ImportSession) addResult(kind string) ImportAddResult {
	return ImportAddResult{Kind: kind, Rejected: []ImportReject{}}
}

func (imp *ImportSession) finish(r ImportAddResult) ImportAddResult {
	r.StagedResources, r.StagedQuotas, r.StagedBills = len(imp.resources), len(imp.quotas), len(imp.bills)
	return r
}

// mergeStagedQuota 暂存区同码定额行的部分修正（2026-11-27 复盘 P6：修一个字段也
// 要手抄整行重发，转录既是体量瓶颈也是错误源）：重发行只带改动的字段，空字段与
// 未给含量行沿用暂存区上一版。落库层「没给字段不动」是 quotaOf 的另一层兜底。
func (imp *ImportSession) mergeStagedQuota(prev, in ImportQuota) ImportQuota {
	pick := func(a, b string) string {
		if v := strings.TrimSpace(b); v != "" {
			return v
		}
		return a
	}
	out := prev
	out.Code = strings.TrimSpace(in.Code)
	out.Title = pick(prev.Title, in.Title)
	out.Unit = pick(prev.Unit, in.Unit)
	out.Specialty = pick(prev.Specialty, in.Specialty)
	out.Chapter = pick(prev.Chapter, in.Chapter)
	out.CategoryPath = pick(prev.CategoryPath, in.CategoryPath)
	out.Source = pick(prev.Source, in.Source)
	out.Region = pick(prev.Region, in.Region)
	out.Note = pick(prev.Note, in.Note)
	if in.Items != nil {
		out.Items = in.Items
	}
	if in.Src != nil {
		out.Src = in.Src
	}
	if len(in.Derived) > 0 {
		out.Derived = in.Derived
	}
	return out
}

// mergeStagedResource 同码工料机行的部分修正（同 mergeStagedQuota）：价格指针
// 不给=沿用上一版。
func (imp *ImportSession) mergeStagedResource(prev, in ImportResource) ImportResource {
	pick := func(a, b string) string {
		if v := strings.TrimSpace(b); v != "" {
			return v
		}
		return a
	}
	out := prev
	out.Code = strings.TrimSpace(in.Code)
	out.Kind = pick(prev.Kind, in.Kind)
	out.Title = pick(prev.Title, in.Title)
	out.Spec = pick(prev.Spec, in.Spec)
	out.Unit = pick(prev.Unit, in.Unit)
	if in.Price != nil {
		out.Price = in.Price
	}
	if in.BasePrice != nil {
		out.BasePrice = in.BasePrice
	}
	if in.CurrentPrice != nil {
		out.CurrentPrice = in.CurrentPrice
	}
	out.CategoryPath = pick(prev.CategoryPath, in.CategoryPath)
	out.Region = pick(prev.Region, in.Region)
	out.Period = pick(prev.Period, in.Period)
	out.PriceType = pick(prev.PriceType, in.PriceType)
	out.Source = pick(prev.Source, in.Source)
	out.Note = pick(prev.Note, in.Note)
	if in.Src != nil {
		out.Src = in.Src
	}
	if len(in.Derived) > 0 {
		out.Derived = in.Derived
	}
	return out
}

// StagedRows 暂存区回读（2026-11-27 复盘 P6③：AI 校验自己提交了什么）。
func (imp *ImportSession) StagedRows() ([]ImportResource, []ImportQuota, []ImportBill) {
	rs := make([]ImportResource, len(imp.resources))
	copy(rs, imp.resources)
	qs := make([]ImportQuota, len(imp.quotas))
	copy(qs, imp.quotas)
	bs := make([]ImportBill, len(imp.bills))
	copy(bs, imp.bills)
	return rs, qs, bs
}

// resourceOf 把一行工料机整理成库里的形态并过规矩校验（地区、期数默认取项目口径）。
func (imp *ImportSession) resourceOf(s *Store, in ImportResource) (*Resource, error) {
	r := Resource{
		Code:         strings.TrimSpace(in.Code),
		Kind:         strings.TrimSpace(in.Kind),
		Title:        strings.TrimSpace(in.Title),
		Spec:         strings.TrimSpace(in.Spec),
		Unit:         strings.TrimSpace(in.Unit),
		Region:       firstNonEmpty(strings.TrimSpace(in.Region), imp.Region),
		CategoryPath: strings.TrimSpace(in.CategoryPath),
		PriceType:    strings.TrimSpace(in.PriceType),
		Source:       firstNonEmpty(strings.TrimSpace(in.Source), imp.defaultSource()),
		Note:         strings.TrimSpace(in.Note),
	}
	switch {
	case in.CurrentPrice != nil:
		r.CurrentPrice = *in.CurrentPrice
	case in.Price != nil:
		r.CurrentPrice = *in.Price
	}
	switch {
	case in.BasePrice != nil:
		r.BasePrice = *in.BasePrice
	case in.Price != nil:
		r.BasePrice = *in.Price
	}
	if r.BasePrice == 0 && r.CurrentPrice > 0 {
		r.BasePrice = r.CurrentPrice
	}
	if r.BasePrice < 0 || r.CurrentPrice < 0 {
		return nil, fmt.Errorf("价格不能为负（基准价 %v / 现行价 %v）", r.BasePrice, r.CurrentPrice)
	}
	if r.EffectivePrice() > 0 {
		r.PriceDate = firstNonEmpty(strings.TrimSpace(in.Period), imp.Period)
	}
	if err := s.ValidateResource(&r); err != nil {
		return nil, err
	}
	return &r, nil
}

// inheritResourceFrom 把既有行里「这次导入没给」的字段继承到 r（调用方已确认同
// 身份）。暂存行只带模型抄来的字段，SaveResource 对既有行是无条件 UPDATE——不
// 继承的话，重提一次（只补分类或备注、源表价格格为空）就把现行价、期数连同
// 供应商 / 有效期 / 损耗率 / 标签全清成零值（2026-12-06 审计 GA5-01）。
// 价格口径同 ApplyProjectBundle：读成 0 不顶掉已有价；给了价则期数取项目计价期。
func inheritResourceFrom(r, prev *Resource, period string) {
	if r.CategoryPath == "" {
		r.CategoryPath = prev.CategoryPath
	}
	if r.Note == "" {
		r.Note = prev.Note
	}
	if r.PriceType == "" {
		r.PriceType = prev.PriceType
	}
	if r.Supplier == "" {
		r.Supplier = prev.Supplier
	}
	if r.ValidUntil == "" {
		r.ValidUntil = prev.ValidUntil
	}
	if r.LossRate == 0 {
		r.LossRate = prev.LossRate
	}
	if len(r.Tags) == 0 {
		r.Tags = append([]string(nil), prev.Tags...)
	}
	if r.Status == "" {
		r.Status = prev.Status
	}
	if r.EffectivePrice() <= 0 {
		r.BasePrice, r.CurrentPrice, r.PriceDate = prev.BasePrice, prev.CurrentPrice, prev.PriceDate
	} else if r.PriceDate == "" {
		r.PriceDate = period
	}
}

// AddResources 工料机分批入暂存。每行按库的规矩校验（类别四选一、地区/分类在字典里、
// 期数 YYYY-MM、编码像编码、码不被别的身份占用）；合规的进暂存区，同码后者覆盖。
func (imp *ImportSession) AddResources(s *Store, rows []ImportResource) (ImportAddResult, error) {
	res := imp.addResult("resource")
	for i, in := range rows {
		in.Code, in.Title = strings.TrimSpace(in.Code), strings.TrimSpace(in.Title)
		// 部分修正先行（同 AddQuotas）：与暂存区上一版合并后再校验。
		if in.Code != "" {
			if idx, ok := imp.resIdx[in.Code]; ok {
				in = imp.mergeStagedResource(imp.resources[idx], in)
			}
		}
		var reasons []string
		r, err := imp.resourceOf(s, in)
		switch {
		case err != nil:
			reasons = append(reasons, err.Error())
		default:
			if in.Code != "" {
				if ok, why := CodeWellFormed(in.Code); !ok {
					reasons = append(reasons, why)
				}
				if exist, err := s.GetResourceByCode(in.Code); err == nil && exist != nil && !sameResourceIdentity(*exist, *r) {
					if sameResourceCore(*exist, *r) && strings.TrimSpace(exist.Region) != strings.TrimSpace(r.Region) {
						// 同一种工料机、另一个地区的那一行占着这个码（工料机按地区
						// 分行）：说清换码即可，别让它读成「不是同一条工料机」。
						reasons = append(reasons, fmt.Sprintf("编码 %s 已是「%s」在「%s」的行——工料机按地区分行，换个编码再提交（落库后按新码引用）",
							in.Code, exist.Title, clRegionOrNone(exist.Region)))
					} else {
						reasons = append(reasons, fmt.Sprintf("编码 %s 已被「%s」占用，不是同一条工料机", in.Code, exist.Title))
					}
				}
			}
			// 同身份已有行、入参却带了另一个码：库里的码是引用锚点，不换。
			if prev, err := s.findResourceByIdentity(*r); err == nil && prev != nil && in.Code != "" && prev.Code != in.Code {
				reasons = append(reasons, fmt.Sprintf("同身份的工料机已在库（编码 %s）——把资源编码改成 %s 再提交", prev.Code, prev.Code))
			}
		}
		if len(reasons) > 0 {
			res.Rejected = append(res.Rejected, ImportReject{Index: i + 1, Code: in.Code, Title: in.Title, Reasons: reasons})
			continue
		}
		if in.Code != "" {
			if idx, ok := imp.resIdx[in.Code]; ok {
				imp.resources[idx] = in // 已经 mergeStagedResource 合并过
				res.Replaced++
				continue
			}
			imp.resIdx[in.Code] = len(imp.resources)
		}
		imp.resources = append(imp.resources, in)
		res.Accepted++
	}
	return imp.finish(res), nil
}

// quotaOf 把一条定额整理成库里的形态，逐项校验，收齐全部问题（不只报第一个）。
func (imp *ImportSession) quotaOf(s *Store, in ImportQuota) (*Quota, []string) {
	q := Quota{
		Code:         strings.TrimSpace(in.Code),
		Title:        strings.TrimSpace(in.Title),
		Unit:         strings.TrimSpace(in.Unit),
		Specialty:    strings.TrimSpace(in.Specialty),
		Chapter:      strings.TrimSpace(in.Chapter),
		CategoryPath: strings.TrimSpace(in.CategoryPath),
		Source:       strings.TrimSpace(in.Source),
		Region:       strings.TrimSpace(in.Region),
		Note:         strings.TrimSpace(in.Note),
	}
	// 同码更新=没给的字段保持原值（2026-11-27 复盘 P1：此前整行覆盖，不带 chapter
	// 的更新把 277 条有章节归档的定额清了空，且读取通道不回显没法照抄恢复）。
	// 未给含量行=保持原含量行（saveQuota 是先删后插，nil 会静默清空全部消耗）。
	// 专业/地区的兜底序：行上显式给的 > 既有行的（行对自己权威；地区首标纪律同
	// projectapply）> 项目默认——显式给且与既有行不同仍由 AddQuotas 的专业闸拦。
	if q.Code != "" {
		if existing, err := s.GetQuota(q.Code); err == nil {
			q.Title = firstNonEmpty(q.Title, existing.Title)
			q.Unit = firstNonEmpty(q.Unit, existing.Unit)
			q.Specialty = firstNonEmpty(q.Specialty, existing.Specialty, imp.Specialty)
			q.Chapter = firstNonEmpty(q.Chapter, existing.Chapter)
			q.CategoryPath = firstNonEmpty(q.CategoryPath, existing.CategoryPath)
			q.Source = firstNonEmpty(q.Source, existing.Source, imp.defaultSource())
			q.Region = firstNonEmpty(q.Region, existing.Region, imp.Region)
			q.Note = firstNonEmpty(q.Note, existing.Note)
			q.PriceDate = existing.PriceDate
			q.BaseLabor, q.BaseMaterial, q.BaseMachine = existing.BaseLabor, existing.BaseMaterial, existing.BaseMachine
			q.OrigCode, q.DerivedFrom, q.Status = existing.OrigCode, existing.DerivedFrom, existing.Status
			if in.Items == nil {
				q.Items = existing.Items
			}
		} else {
			q.Specialty = firstNonEmpty(q.Specialty, imp.Specialty)
			q.Region = firstNonEmpty(q.Region, imp.Region)
			q.Source = firstNonEmpty(q.Source, imp.defaultSource())
		}
	}
	var reasons []string
	if err := s.ValidateQuota(&q); err != nil {
		reasons = append(reasons, err.Error())
	}
	for k, it := range in.Items {
		rc := strings.TrimSpace(it.ResourceCode)
		switch {
		case rc == "":
			reasons = append(reasons, fmt.Sprintf("第 %d 行含量行缺 resource_code", k+1))
		case it.Quantity < 0:
			reasons = append(reasons, fmt.Sprintf("第 %d 行含量为负数", k+1))
		case it.LossRate < 0 || it.LossRate >= 1:
			reasons = append(reasons, fmt.Sprintf("第 %d 行损耗率 %v 不在 [0,1) 区间（0.03=3%%）", k+1, it.LossRate))
		case !imp.hasResourceCode(s, rc):
			reasons = append(reasons, fmt.Sprintf("第 %d 行含量行引用的工料机 %s 不在库也不在暂存区——先把工料机提交进暂存区", k+1, rc))
		}
		q.Items = append(q.Items, QuotaItem{ResourceCode: rc, Quantity: it.Quantity, LossRate: it.LossRate, Note: strings.TrimSpace(it.Note)})
	}
	return &q, reasons
}

// AddQuotas 定额分批入暂存。库里的同码定额若已显式给了不同专业则退回（定额专业
// 固定；不给专业=沿用既有行的，见 quotaOf）；同码=提交时更新，重发行只带改动的
// 字段即可（mergeStagedQuota 部分修正）。含量行引用的工料机必须已在库或在暂存区。
func (imp *ImportSession) AddQuotas(s *Store, rows []ImportQuota) (ImportAddResult, error) {
	res := imp.addResult("quota")
	for i, in := range rows {
		in.Code, in.Title = strings.TrimSpace(in.Code), strings.TrimSpace(in.Title)
		// 部分修正先行（2026-11-27 复盘 P6）：与暂存区上一版合并后再校验——只带
		// 改动字段的行（如仅补 chapter）不该被「需要名称」这类校验拦下。
		if in.Code != "" {
			if idx, ok := imp.quotaIdx[in.Code]; ok {
				in = imp.mergeStagedQuota(imp.quotas[idx], in)
			}
		}
		var reasons []string
		if ok, why := CodeWellFormed(in.Code); !ok {
			reasons = append(reasons, why)
		}
		q, problems := imp.quotaOf(s, in)
		reasons = append(reasons, problems...)
		if len(problems) == 0 && in.Code != "" {
			if exist, err := s.GetQuota(in.Code); err == nil && strings.TrimSpace(exist.Specialty) != "" &&
				strings.TrimSpace(exist.Specialty) != strings.TrimSpace(q.Specialty) {
				// 只有显式给了不同专业才走到这（不给=沿用既有行的）——文案说清出路
				// 是「改行上字段或借鉴生成」，不是「另起编码」（2026-11-27 复盘 P7：
				// 旧文案括号里专业为空还误导模型去建重复定额）。
				reasons = append(reasons, fmt.Sprintf("定额 %s 已是「%s」专业，专业固定不改——更新它请去掉行上的 specialty（或写成 %s）；要「%s」专业的定额用 borrow_quota（from_code=%s）借鉴生成",
					in.Code, exist.Specialty, exist.Specialty, q.Specialty, in.Code))
			}
		}
		if len(reasons) == 0 {
			// 同工序同规格只能有一条（2026-11-30）：库里已有同身份、只是编码不同的
			// 定额时退回并点名——清单改挂库内那条，不另建。同码更新的行不算（它就是那条）。
			if code, ok, e := s.ResolveQuotaIdentity(q.Specialty, q.Title, q.Unit, q.Code); e == nil && ok {
				libTitle, libUnit := "", ""
				if lib, e2 := s.GetQuota(code); e2 == nil {
					libTitle, libUnit = lib.Title, lib.Unit
				}
				reasons = append(reasons, fmt.Sprintf("库内已有同工序同规格的定额 %s「%s」（%s）——同工序同规格只能有一条：清单行改挂 %s，这一行不要提交（库里那条要改含量就用编码 %s 更新它）",
					code, libTitle, libUnit, code, code))
			}
			// 本批 / 暂存区里自己撞身份：两个编码同名称同单位。
			for _, other := range imp.quotas {
				if other.Code == in.Code || other.Title == "" || other.Unit == "" {
					continue
				}
				if firstNonEmpty(other.Specialty, imp.Specialty) != q.Specialty {
					continue
				}
				if IntakeQuotaIdentity(other.Title, other.Unit) == IntakeQuotaIdentity(q.Title, q.Unit) {
					reasons = append(reasons, fmt.Sprintf("与暂存区的定额 %s「%s」（%s）是同一道工序同一种规格——同工序同规格只能有一条，保留一个编码", other.Code, other.Title, other.Unit))
					break
				}
			}
		}
		if len(reasons) > 0 {
			res.Rejected = append(res.Rejected, ImportReject{Index: i + 1, Code: in.Code, Title: in.Title, Reasons: reasons})
			continue
		}
		if idx, ok := imp.quotaIdx[in.Code]; ok {
			imp.quotas[idx] = in // 已经 mergeStagedQuota 合并过
			res.Replaced++
		} else {
			imp.quotaIdx[in.Code] = len(imp.quotas)
			imp.quotas = append(imp.quotas, in)
			res.Accepted++
		}
	}
	return imp.finish(res), nil
}

// billOf 把一条清单行整理成库里的形态并校验，收齐全部问题。
func (imp *ImportSession) billOf(s *Store, in ImportBill) (*BillItem, []BillQuotaLinkInput, []string) {
	b := BillItem{
		Code:            strings.TrimSpace(in.Code),
		MeasureCode:     strings.ToUpper(strings.TrimSpace(in.MeasureCode)),
		MeasureBorrowed: in.MeasureBorrowed,
		Title:           strings.TrimSpace(in.Title),
		Unit:            strings.TrimSpace(in.Unit),
		Division:        strings.TrimSpace(in.Division),
		Specialty:       strings.TrimSpace(in.Specialty),
		Quantity:        in.Quantity,
		QuantityExpr:    strings.TrimSpace(in.QuantityExpr),
		Feature:         strings.TrimSpace(in.Feature),
		PriceOverride:   in.PriceOverride,
		ListPrice:       in.ListPrice,
	}
	var reasons []string
	if b.Title == "" || b.Unit == "" {
		reasons = append(reasons, "缺 title/unit")
	}
	if in.Quantity <= 0 {
		reasons = append(reasons, fmt.Sprintf("工程量 %g 必须>0", in.Quantity))
	}
	if in.PriceOverride < 0 || in.ListPrice < 0 {
		reasons = append(reasons, "手填单价与原表综合单价不能为负")
	}
	if b.Code != "" {
		if ok, why := CodeWellFormed(b.Code); !ok {
			reasons = append(reasons, why)
		}
	}
	if err := s.checkDict(DictSpecialty, b.Specialty, "清单项专业"); err != nil {
		reasons = append(reasons, err.Error())
	}
	for code, f := range in.QuotaFactors {
		if f < 0 {
			reasons = append(reasons, fmt.Sprintf("挂接定额 %s 的换算系数 %g 不能为负", code, f))
		}
	}
	links := in.links()
	if len(links) == 0 {
		// 清单只能挂定额（2026-11-30 用户红线「口子不能开」）：没有不挂定额的清单行
		// ——单资源的活也先建一条单资源定额再挂；没有「纯手填行」这条路。
		reasons = append(reasons, "没有挂定额——清单只能挂定额：给 quota_code / quota_codes（单资源的活先建一条单资源定额再挂；没有纯手填行）")
	}
	for _, l := range links {
		if !imp.hasQuotaCode(s, l.QuotaCode) {
			reasons = append(reasons, fmt.Sprintf("挂接的定额 %s 不在库也不在暂存区——先把定额提交进暂存区", l.QuotaCode))
		}
	}
	if len(links) > 0 {
		b.QuotaCode = links[0].QuotaCode
	}
	return &b, links, reasons
}

// AddBills 清单行分批入暂存。挂接的定额必须已在库或在暂存区；同码后者覆盖。
func (imp *ImportSession) AddBills(s *Store, rows []ImportBill) (ImportAddResult, error) {
	res := imp.addResult("bill")
	for i, in := range rows {
		in.Code = strings.TrimSpace(in.Code)
		b, _, reasons := imp.billOf(s, in)
		if len(reasons) > 0 {
			res.Rejected = append(res.Rejected, ImportReject{Index: i + 1, Code: in.Code, Title: b.Title, Reasons: reasons})
			continue
		}
		if in.Code != "" {
			if idx, ok := imp.billIdx[in.Code]; ok {
				imp.bills[idx] = in
				res.Replaced++
				continue
			}
			imp.billIdx[in.Code] = len(imp.bills)
		}
		imp.bills = append(imp.bills, in)
		res.Accepted++
	}
	return imp.finish(res), nil
}

// ── 勾稽 ─────────────────────────────────────────────────────────────

// ImportControlCheck 一项控制数的比对。
type ImportControlCheck struct {
	Label    string `json:"label"`
	Declared string `json:"declared"`
	Staged   string `json:"staged"`
	OK       bool   `json:"ok"`
}

// ImportReadbackIssue 一处回读不符。
type ImportReadbackIssue struct {
	Row   string `json:"row"`   // 「工料机 C20」/「定额 WP01 含量行 2」/「清单 WP03」
	Where string `json:"where"` // 来源位置
	Field string `json:"field"`
	Gave  string `json:"gave"`
	Found string `json:"found"` // 该行里实际有的数（帮助定位抄错）
}

// ImportPriceCheck 一条单价对照（原表综合单价 vs 现算）。
type ImportPriceCheck struct {
	Code         string  `json:"code"`
	Title        string  `json:"title"`
	ListPrice    float64 `json:"listPrice"`
	Computed     float64 `json:"computed"`
	DeviationPct float64 `json:"deviationPct"`
}

// ImportReport 勾稽报告。
type ImportReport struct {
	StagedResources int `json:"stagedResources"`
	StagedQuotas    int `json:"stagedQuotas"`
	StagedBills     int `json:"stagedBills"`

	Controls []ImportControlCheck `json:"controls"`
	// Dangling 引用悬空（应为空：入暂存时已拦；这里复查，防暂存区后来被改）。
	Dangling []string `json:"dangling"`

	// 回读核对。
	// NoSource 这次导入没有可回读的资料（没登记路径 / 格式不支持）——所有行都只能是未核对。
	NoSource       bool                  `json:"noSource"`
	ReadbackRows   int                   `json:"readbackRows"`   // 带来源位置、参与回读的行数
	ReadbackFields int                   `json:"readbackFields"` // 核对的字段数
	UnverifiedRows int                   `json:"unverifiedRows"` // 没核对上的行数（没带来源位置，或没有可回读的资料）
	DerivedFields  int                   `json:"derivedFields"`  // 模型换算、不核的字段数
	ReadbackIssues []ImportReadbackIssue `json:"readbackIssues"`

	// 单价对照（清单有原表综合单价且挂了定额的）。
	PriceChecked int                `json:"priceChecked"`
	PriceIssues  []ImportPriceCheck `json:"priceIssues"`

	// Problems 需要处理的总数 = 控制数不符 + 悬空 + 回读不符 + 单价偏差。
	Problems int `json:"problems"`

	// Intake 入库体检（只读显形，2026-11-30；不计入 Problems）：暂存定额的三层分解
	// 细度与同工序候选，外加没挂定额的清单行。
	Intake *IntakeReport `json:"intake,omitempty"`
}

// 偏差超过这个比例（且绝对差超过半元）才算单价对不上——原表与本库资源价本来
// 就可能有零头差异。
const (
	importPriceDeviationPct = 1.0
	importPriceDeviationAbs = 0.5
)

// Check 勾稽（只读，不写库）。
func (imp *ImportSession) Check(s *Store) (*ImportReport, error) {
	if err := s.requireDB(); err != nil {
		return nil, err
	}
	rep := &ImportReport{
		Controls: []ImportControlCheck{}, Dangling: []string{}, ReadbackIssues: []ImportReadbackIssue{}, PriceIssues: []ImportPriceCheck{},
	}
	rep.StagedResources, rep.StagedQuotas, rep.StagedBills = imp.Staged()

	// ① 控制数：资料里的总量对暂存数据。
	intControl := func(label string, declared *int, staged int) {
		if declared == nil {
			return
		}
		c := ImportControlCheck{Label: label, Declared: strconv.Itoa(*declared), Staged: strconv.Itoa(staged)}
		c.OK = *declared == staged
		rep.Controls = append(rep.Controls, c)
	}
	intControl("工料机行数", imp.Controls.Resources, rep.StagedResources)
	intControl("定额条数", imp.Controls.Quotas, rep.StagedQuotas)
	intControl("清单行数", imp.Controls.Bills, rep.StagedBills)
	priceSum, billTotal := 0.0, 0.0
	for _, r := range imp.resources {
		if rr, err := imp.resourceOf(s, r); err == nil {
			priceSum += rr.CurrentPrice
		}
	}
	for _, b := range imp.bills {
		if b.ListPrice > 0 {
			billTotal += b.Quantity * b.ListPrice
		}
	}
	floatControl := func(label string, declared *float64, staged float64) {
		if declared == nil {
			return
		}
		c := ImportControlCheck{Label: label,
			Declared: strconv.FormatFloat(*declared, 'f', 2, 64), Staged: strconv.FormatFloat(staged, 'f', 2, 64)}
		// 合计类控制数：相对误差 0.5% 以内算对上（资料里可能有四舍五入与个别项不计）。
		c.OK = math.Abs(*declared-staged) <= math.Abs(*declared)*0.005+0.5
		rep.Controls = append(rep.Controls, c)
	}
	floatControl("工料机单价合计", imp.Controls.PriceSum, priceSum)
	floatControl("清单合计（Σ 工程量 × 原表综合单价）", imp.Controls.BillTotal, billTotal)

	// ② 引用完整（复查）。
	for _, q := range imp.quotas {
		for k, it := range q.Items {
			if rc := strings.TrimSpace(it.ResourceCode); rc != "" && !imp.hasResourceCode(s, rc) {
				rep.Dangling = append(rep.Dangling, fmt.Sprintf("定额 %s 第 %d 行含量行引用的工料机 %s 不存在", q.Code, k+1, rc))
			}
		}
	}
	for _, b := range imp.bills {
		for _, l := range b.links() {
			if !imp.hasQuotaCode(s, l.QuotaCode) {
				rep.Dangling = append(rep.Dangling, fmt.Sprintf("清单 %s 挂接的定额 %s 不存在", b.Code, l.QuotaCode))
			}
		}
	}

	// ③ 回读核对。
	unverified := 0
	// 没有可回读的资料（没登记路径 / 格式不支持）：所有行只能是未核对，不算问题——
	// 把「核不了」报成「不符」会掩盖真正的抄错。
	rep.NoSource = !imp.sourceReadable()
	verify := func(src *ImportSrc, row string, texts map[string]string, nums map[string]float64, derived []string) {
		if src == nil || rep.NoSource {
			unverified++
			return
		}
		fields, issues := imp.verifyRow(src, row, texts, nums, derived)
		rep.ReadbackRows++
		rep.ReadbackFields += fields
		rep.DerivedFields += importDerivedCount(derived)
		rep.ReadbackIssues = append(rep.ReadbackIssues, issues...)
	}
	for _, r := range imp.resources {
		texts := map[string]string{"编码": r.Code, "名称": r.Title, "规格": r.Spec, "单位": r.Unit}
		nums := map[string]float64{}
		if r.Price != nil {
			nums["单价"] = *r.Price
		}
		if r.BasePrice != nil && r.BasePrice != r.Price {
			nums["基准价"] = *r.BasePrice
		}
		if r.CurrentPrice != nil && r.CurrentPrice != r.Price {
			nums["现行价"] = *r.CurrentPrice
		}
		verify(r.Src, "工料机 "+r.Code, texts, nums, r.Derived)
	}
	for _, q := range imp.quotas {
		verify(q.Src, "定额 "+q.Code, map[string]string{"编码": q.Code, "名称": q.Title, "单位": q.Unit}, nil, q.Derived)
		for k, it := range q.Items {
			nums := map[string]float64{"含量": it.Quantity}
			if it.LossRate > 0 {
				nums["损耗率"] = it.LossRate
			}
			verify(it.Src, fmt.Sprintf("定额 %s 第 %d 行含量行", q.Code, k+1), map[string]string{"资源编码": it.ResourceCode}, nums, nil)
		}
	}
	for _, b := range imp.bills {
		texts := map[string]string{}
		if b.Code != "" {
			texts["编码"] = b.Code
		}
		texts["名称"], texts["单位"] = strings.TrimSpace(b.Title), strings.TrimSpace(b.Unit)
		if strings.TrimSpace(b.Division) != "" {
			texts["分部"] = b.Division
		}
		if strings.TrimSpace(b.Feature) != "" {
			texts["项目特征"] = b.Feature
		}
		nums := map[string]float64{"工程量": b.Quantity}
		if b.ListPrice > 0 {
			nums["原表综合单价"] = b.ListPrice
		}
		if b.PriceOverride > 0 {
			nums["手填单价"] = b.PriceOverride
		}
		verify(b.Src, "清单 "+b.Code, texts, nums, b.Derived)
	}

	// ③b 换算系数写在定额行上（三级树表定额行「工程量」列），不在清单行里：按
	// 挂接定额自己的来源行回读，防抄错。
	for _, b := range imp.bills {
		for _, l := range b.links() {
			f := b.factorOf(l.QuotaCode)
			if f == 1 {
				continue
			}
			idx, ok := imp.quotaIdx[l.QuotaCode]
			if !ok {
				continue // 库里的既有定额没有来源行，核不了
			}
			verify(imp.quotas[idx].Src, fmt.Sprintf("清单 %s 挂接定额 %s 的换算系数", b.Code, l.QuotaCode),
				nil, map[string]float64{"换算系数": f}, nil)
		}
	}
	rep.UnverifiedRows = unverified

	// ④ 单价对照：清单有原表综合单价、又挂了定额（暂存或库）的，现算对原表。
	// 现算 = Σ(定额单价 × 换算系数)——系数不乘进去，系数 ≠1 的清单必报偏差。
	for _, b := range imp.bills {
		links := b.links()
		if b.ListPrice <= 0 || len(links) == 0 {
			continue
		}
		computed, ok := 0.0, true
		for _, l := range links {
			p, resolved := imp.quotaPrice(s, l.QuotaCode)
			if !resolved {
				ok = false
				break
			}
			computed += p * b.factorOf(l.QuotaCode)
		}
		if !ok {
			continue
		}
		rep.PriceChecked++
		dev := (computed - b.ListPrice) / b.ListPrice * 100
		if math.Abs(dev) > importPriceDeviationPct && math.Abs(computed-b.ListPrice) > importPriceDeviationAbs {
			rep.PriceIssues = append(rep.PriceIssues, ImportPriceCheck{Code: b.Code, Title: strings.TrimSpace(b.Title),
				ListPrice: b.ListPrice, Computed: computed, DeviationPct: dev})
		}
	}

	// ⑤ 入库体检（只读显形，不计入 Problems）：三层分解细度的错位与同工序候选。
	intake, e := s.AuditImportStaged(imp.quotas, imp.bills, imp.Specialty)
	if e != nil {
		return nil, e
	}
	rep.Intake = intake

	for _, c := range rep.Controls {
		if !c.OK {
			rep.Problems++
		}
	}
	rep.Problems += len(rep.Dangling) + len(rep.ReadbackIssues) + len(rep.PriceIssues)
	return rep, nil
}

// quotaPrice 一条定额的综合单价（人材机）：暂存区的按暂存含量行 × 资源价现算，库里的
// 走 ComposeQuota。定额不存在时 ok=false。
func (imp *ImportSession) quotaPrice(s *Store, code string) (float64, bool) {
	if idx, ok := imp.quotaIdx[code]; ok {
		total := 0.0
		for _, it := range imp.quotas[idx].Items {
			if p, ok := imp.resourcePrice(s, strings.TrimSpace(it.ResourceCode)); ok {
				total += it.Quantity * (1 + it.LossRate) * p
			}
		}
		return total, true
	}
	if c, _, err := s.ComposeQuota(code, nil); err == nil && c != nil {
		return c.CompositePrice, true
	}
	return 0, false
}

// resourcePrice 一条工料机的取用价：暂存区优先，其次库；都没有 ok=false（按 0 计）。
func (imp *ImportSession) resourcePrice(s *Store, code string) (float64, bool) {
	if idx, ok := imp.resIdx[code]; ok {
		if r, err := imp.resourceOf(s, imp.resources[idx]); err == nil {
			return r.EffectivePrice(), true
		}
		return 0, false
	}
	if r, err := s.GetResourceByCode(code); err == nil && r != nil {
		return r.EffectivePrice(), true
	}
	return 0, false
}

// ── 回读核对 ─────────────────────────────────────────────────────────

// importCell 资料里的一个单元格：数值型记数值，其余记原文。
type importCell struct {
	Num   float64
	IsNum bool
	Text  string
}

// importSource 懒加载的资料读取器（只读指定行，不解析结构）。
type importSource struct {
	kind   string // xlsx / csv
	file   *excelize.File
	sheets map[string][][]string
	rows   [][]string
}

func openImportSource(path string) (*importSource, error) {
	ext := strings.ToLower(filepath.Ext(path))
	switch ext {
	case ".xlsx", ".xlsm":
		f, err := excelize.OpenFile(path, excelize.Options{UnzipXMLSizeLimit: 1 << 30})
		if err != nil {
			return nil, fmt.Errorf("打开资料失败: %w", err)
		}
		return &importSource{kind: "xlsx", file: f, sheets: map[string][][]string{}}, nil
	case ".csv":
		fp, err := os.Open(path)
		if err != nil {
			return nil, fmt.Errorf("打开资料失败: %w", err)
		}
		defer func() { _ = fp.Close() }()
		r := csv.NewReader(fp)
		r.LazyQuotes = true
		r.FieldsPerRecord = -1
		var rows [][]string
		for {
			rec, err := r.Read()
			if err == io.EOF {
				break
			}
			if err != nil {
				return nil, fmt.Errorf("读资料失败: %w", err)
			}
			rows = append(rows, rec)
		}
		if len(rows) > 0 && len(rows[0]) > 0 {
			rows[0][0] = strings.TrimPrefix(rows[0][0], "\uFEFF") // 去掉 UTF-8 BOM
		}
		return &importSource{kind: "csv", rows: rows}, nil
	default:
		return nil, fmt.Errorf("资料 %s 不是 xlsx / csv，无法回读核对（行里可以不带 src，按「未核对」计）", ext)
	}
}

func (is *importSource) Close() {
	if is != nil && is.file != nil {
		_ = is.file.Close()
	}
}

// read 读一行（行号从 1 起）。找不到那张表或那一行时 ok=false。
func (is *importSource) read(loc ImportSrc) ([]importCell, string, bool, error) {
	var raw []string
	switch is.kind {
	case "xlsx":
		if loc.Sheet == "" {
			return nil, "", false, fmt.Errorf("xlsx 的来源位置要给工作表名 src.sheet")
		}
		if index, _ := is.file.GetSheetIndex(loc.Sheet); index < 0 {
			// 没有这张表：与行号越界同样按「找不到来源行」处理（表名写错是常见错）。
			return nil, "", false, nil
		}
		rows, ok := is.sheets[loc.Sheet]
		if !ok {
			got, err := is.file.GetRows(loc.Sheet, excelize.Options{RawCellValue: true})
			if err != nil {
				return nil, "", false, fmt.Errorf("读工作表「%s」失败: %v", loc.Sheet, err)
			}
			is.sheets[loc.Sheet] = got
			rows = got
		}
		if loc.Row < 1 || loc.Row > len(rows) {
			return nil, "", false, nil
		}
		raw = rows[loc.Row-1]
	case "csv":
		if loc.Row < 1 || loc.Row > len(is.rows) {
			return nil, "", false, nil
		}
		raw = is.rows[loc.Row-1]
	}
	cells := make([]importCell, 0, len(raw))
	var text strings.Builder
	for _, v := range raw {
		c := importCell{Text: strings.TrimSpace(v)}
		if n, err := strconv.ParseFloat(strings.TrimSpace(v), 64); err == nil {
			c.Num, c.IsNum = n, true
		}
		cells = append(cells, c)
		if c.Text != "" {
			text.WriteString(c.Text)
			text.WriteString(" ")
		}
	}
	return cells, text.String(), true, nil
}

// verifyRow 回读核对一行：提交的文本字段必须出现在该行里，数值字段必须是该行某个
// 单元格的值（百分数按 0.03 ↔ 3 互认）。derived 里的字段跳过。返回核了的字段数与
// 不符清单。
func (imp *ImportSession) verifyRow(src *ImportSrc, row string, texts map[string]string, nums map[string]float64, derived []string) (int, []ImportReadbackIssue) {
	cells, text, ok, err := imp.readSource(*src)
	if err != nil || !ok {
		why := "找不到来源行（表名或行号不对）"
		if err != nil {
			why = err.Error()
		}
		return 0, []ImportReadbackIssue{{Row: row, Where: src.label(), Field: "来源位置", Gave: "", Found: why}}
	}
	var issues []ImportReadbackIssue
	count := 0
	for field, gave := range texts {
		if strings.TrimSpace(gave) == "" {
			continue
		}
		if isDerived(derived, field) {
			continue
		}
		count++
		if !importTextIn(gave, text, cells) {
			issues = append(issues, ImportReadbackIssue{Row: row, Where: src.label(), Field: field, Gave: gave, Found: "该行里没有这段文字"})
		}
	}
	for field, gave := range nums {
		if isDerived(derived, field) {
			continue
		}
		count++
		if !importNumIn(gave, cells) {
			issues = append(issues, ImportReadbackIssue{Row: row, Where: src.label(), Field: field, Gave: strconv.FormatFloat(gave, 'f', -1, 64), Found: "该行里的数：" + importNums(cells)})
		}
	}
	return count, issues
}

// importTextIn 提交的文字是否出现在该行：忽略空白与大小写；纯数字（编码）容忍首零丢失。
func importTextIn(gave, text string, cells []importCell) bool {
	g := importNormText(gave)
	if g == "" {
		return true
	}
	if strings.Contains(importNormText(text), g) {
		return true
	}
	if importAllDigits(g) {
		stripped := strings.TrimLeft(g, "0")
		for _, c := range cells {
			cv := c.Text
			if c.IsNum {
				cv = strconv.FormatFloat(c.Num, 'f', -1, 64)
			}
			for _, tok := range strings.FieldsFunc(cv, func(r rune) bool { return !importIsDigit(r) }) {
				if tok != "" && strings.TrimLeft(tok, "0") == stripped {
					return true
				}
			}
		}
	}
	return false
}

// importNumIn 提交的数是否是该行某个单元格的值。
func importNumIn(gave float64, cells []importCell) bool {
	for _, c := range cells {
		if !c.IsNum {
			if p, ok := importParsePercent(c.Text); ok && importCloseNum(gave, p) {
				return true
			}
			continue
		}
		if importCloseNum(gave, c.Num) || importCloseNum(gave, c.Num*100) || (c.Num != 0 && importCloseNum(gave, c.Num/100)) {
			return true
		}
	}
	return false
}

// importDerivedCount derived 里实际用上的字段个数（去空）。
func importDerivedCount(derived []string) int {
	n := 0
	for _, d := range derived {
		if strings.TrimSpace(d) != "" {
			n++
		}
	}
	return n
}

// importNormText 文本比对的归一：去空白、忽略大小写、上标数字与全角标点归成 ASCII。
func importNormText(s string) string {
	r := strings.NewReplacer("²", "2", "³", "3", "（", "(", "）", ")", "：", ":", "，", ",", "．", ".", "　", " ")
	return strings.ToLower(strings.Join(strings.Fields(r.Replace(s)), ""))
}

func importIsDigit(r rune) bool { return r >= '0' && r <= '9' }

func importAllDigits(s string) bool {
	if s == "" {
		return false
	}
	for _, r := range s {
		if !importIsDigit(r) {
			return false
		}
	}
	return true
}

// importParsePercent 「3%」→ 0.03。
func importParsePercent(s string) (float64, bool) {
	s = strings.TrimSpace(s)
	if !strings.HasSuffix(s, "%") {
		return 0, false
	}
	n, err := strconv.ParseFloat(strings.TrimSpace(strings.TrimSuffix(s, "%")), 64)
	if err != nil {
		return 0, false
	}
	return n / 100, true
}

// importCloseNum 数值相等（半分钱以内；大数按百万分之一相对误差）。
func importCloseNum(a, b float64) bool {
	return math.Abs(a-b) <= math.Max(0.005, math.Abs(b)*1e-6)
}

// importNums 该行里的数（回执里帮模型定位抄错用，最多列 6 个）。
func importNums(cells []importCell) string {
	var out []string
	for _, c := range cells {
		if c.IsNum {
			out = append(out, strconv.FormatFloat(c.Num, 'f', -1, 64))
		}
		if len(out) >= 6 {
			break
		}
	}
	if len(out) == 0 {
		return "（该行没有数）"
	}
	return strings.Join(out, "、")
}

// sourceReadable 这次导入能不能回读（登记了路径且格式支持）。读取器懒加载；打不开
// 或格式不支持时记成「没有可回读的资料」，之后不再重试。
func (imp *ImportSession) sourceReadable() bool {
	if imp.SourcePath == "" {
		return false
	}
	if imp.source == nil {
		is, err := openImportSource(imp.SourcePath)
		if err != nil {
			imp.source = &importSource{kind: "none"}
		} else {
			imp.source = is
		}
	}
	return imp.source.kind != "none"
}

// readSource 读来源行（调用前先过 sourceReadable）。
func (imp *ImportSession) readSource(loc ImportSrc) ([]importCell, string, bool, error) {
	return imp.source.read(loc)
}

// ── 提交 ─────────────────────────────────────────────────────────────

// ImportWriteResult 提交导入的写入结果。
type ImportWriteResult struct {
	ProjectID    int64    `json:"projectId"`
	ProjectName  string   `json:"projectName"`
	ResourcesNew int      `json:"resourcesNew"`
	ResourcesUpd int      `json:"resourcesUpd"`
	QuotasNew    int      `json:"quotasNew"`
	QuotasUpd    int      `json:"quotasUpd"`
	Bills        int      `json:"bills"`
	PriceFacts   int      `json:"priceFacts"`
	Errors       []string `json:"errors"` // 写入中途失败的行（其余已写；修掉后重新提交即可）
	// RegionMerged 身份四要素同的既有行被并入的明细（铜陵反馈 #18；并入面见
	// regionMergeDecision）。
	RegionMerged []string `json:"regionMerged,omitempty"`
	// RegionRows 同身份在别的地区已有规范行、按地区分行新建的明细（百锦路反馈 #3）。
	RegionRows []string `json:"regionRows,omitempty"`
	// Renames 暂存码 → 库内码的映射（并入沿用原码 / 分行撞码消歧），含量行已跟着
	// 改指，不会悬空。
	Renames []string `json:"renames,omitempty"`
}

// LandingPreview 逐条预演暂存工料机落库时的去向（只读，不写库）：并入哪一行、
// 与哪一行分行、编码是否要消歧。commit 的 dry_run 用它把「将并入 / 将分行 /
// 将消歧」提前摆出来（2026-11-26 造价反馈，百锦路 #5：此前这些要等正式提交后
// 才在回执里出现，数据已落库，想改只能再走一轮）。不合规的行由 import_check
// 点名，这里跳过。
func (imp *ImportSession) LandingPreview(s *Store) ([]string, error) {
	idx, err := s.ResourceIndex()
	if err != nil {
		return nil, err
	}
	var out []string
	for _, in := range imp.resources {
		r, err := imp.resourceOf(s, in)
		if err != nil || r == nil {
			continue
		}
		prev, err := s.findResourceByIdentity(*r)
		if err != nil {
			return nil, err
		}
		if prev != nil {
			continue // 同身份同地区：更新原行
		}
		p2, err := s.ResolveResourcePrev(*r)
		if err != nil {
			return nil, err
		}
		if p2 != nil {
			existingInDict := false
			if strings.TrimSpace(p2.Region) != "" {
				if existingInDict, err = s.DictHas(DictRegion, p2.Region); err != nil {
					return nil, err
				}
			}
			if merge, region := regionMergeDecision(r.Region, p2.Region, existingInDict); merge {
				out = append(out, fmt.Sprintf("%s %s：将并入既有行 %s（地区 %s→%s，不新建）",
					in.Code, in.Title, p2.Code, clRegionOrNone(p2.Region), clRegionOrNone(region)))
				continue
			}
			out = append(out, fmt.Sprintf("%s %s：同身份已有 %s 的行 %s，将按地区分行新建（原行不动）",
				in.Code, in.Title, clRegionOrNone(p2.Region), p2.Code))
		}
		if cur, taken := idx[r.Code]; taken {
			free, err := s.FreeResourceCode(r.Code)
			if err != nil {
				return nil, err
			}
			out = append(out, fmt.Sprintf("%s %s：编码已被「%s」占用，将落成 %s", in.Code, in.Title, cur.Title, free))
		}
	}
	return out, nil
}

// Commit 把暂存区写进库。写前把每一行再过一遍规矩与引用完整——有任何一行不合规
// 就整批不写（回执点名，模型改好重新 import_add 覆盖后再提交）。写入全是按编码/
// 身份的幂等更新：先工料机、后定额、最后清单；万一中途出错，修掉后重新提交即可，
// 已写的行按更新处理不会重复。
func (imp *ImportSession) Commit(s *Store) (*ImportWriteResult, error) {
	if err := s.requireDB(); err != nil {
		return nil, err
	}
	res := &ImportWriteResult{Errors: []string{}}
	_, _, bills := imp.Staged()
	if strings.TrimSpace(imp.Project.Name) == "" && bills > 0 {
		return nil, fmt.Errorf("暂存区里有 %d 条清单行，但这次导入没有项目（import_open 的 project.name）——清单行必须归属项目", bills)
	}

	// 写前闸：逐行复校，收齐全部问题。
	var problems []string
	probeProjectID := int64(0)
	if name := strings.TrimSpace(imp.Project.Name); name != "" {
		_ = s.db.QueryRow(`SELECT id FROM gf_projects WHERE name=?`, name).Scan(&probeProjectID)
	}
	for _, r := range imp.resources {
		if _, err := imp.resourceOf(s, r); err != nil {
			problems = append(problems, fmt.Sprintf("工料机 %s「%s」：%v", r.Code, r.Title, err))
		}
	}
	for _, q := range imp.quotas {
		if _, reasons := imp.quotaOf(s, q); len(reasons) > 0 {
			problems = append(problems, fmt.Sprintf("定额 %s「%s」：%s", q.Code, q.Title, strings.Join(reasons, "；")))
		}
	}
	for _, b := range imp.bills {
		item, _, reasons := imp.billOf(s, b)
		if len(reasons) == 0 {
			item.ProjectID = probeProjectID
			if err := s.PrepareBillMeasure(item); err != nil {
				reasons = append(reasons, err.Error())
			}
		}
		if len(reasons) > 0 {
			problems = append(problems, fmt.Sprintf("清单 %s「%s」：%s", b.Code, b.Title, strings.Join(reasons, "；")))
		}
	}
	if len(problems) > 0 {
		return nil, fmt.Errorf("暂存区有 %d 行已不合规，未写入任何数据（改好重新 import_add 覆盖，再 import_check）：%s",
			len(problems), strings.Join(problems, "；"))
	}

	// ① 项目封面与口径（只登记，不加总）。
	if name := strings.TrimSpace(imp.Project.Name); name != "" {
		flag := imp.Project.ProfitIncludesRegulatory != nil && *imp.Project.ProfitIncludesRegulatory
		var control float64
		if imp.Project.ControlPrice != nil {
			control = *imp.Project.ControlPrice
		}
		id, err := s.UpsertBillProject(name, strings.TrimSpace(imp.Project.FileName),
			firstNonEmpty(strings.TrimSpace(imp.Project.Source), imp.defaultSource()),
			strings.TrimSpace(imp.Project.Location), strings.TrimSpace(imp.Project.Duration),
			strings.TrimSpace(imp.Project.Pricing), imp.Project.rates(), flag, control)
		if err != nil {
			return nil, fmt.Errorf("项目「%s」落库失败: %w", name, err)
		}
		if err := s.UpdateBillProjectProfile(id, imp.Project.Specialty, imp.Project.Region, imp.Period); err != nil {
			return nil, fmt.Errorf("项目「%s」的专业/地区/计价期落库失败: %w", name, err)
		}
		res.ProjectID, res.ProjectName = id, name
	}

	// ② 工料机：按身份 UPSERT（同身份已有行=更新，编码沿用库里的）。全等身份
	// （含地区）没命中时走第二跳：四要素同、恰好一行的既有行按
	// regionMergeDecision 裁决并入或分行（口径同 ApplyProjectBundle）。
	// 暂存码与库内码不一致时记别名，③ 的含量行跟着改指——此前并入后暂存定额
	// 仍引用提交码，落库即悬空（2026-11-26 对码发现）。
	idx, err := s.ResourceIndex()
	if err != nil {
		return nil, err
	}
	alias := map[string]string{}
	for _, in := range imp.resources {
		r, _ := imp.resourceOf(s, in)
		prev, err := s.findResourceByIdentity(*r)
		if err != nil {
			res.Errors = append(res.Errors, fmt.Sprintf("工料机 %s「%s」身份回查失败: %v", in.Code, in.Title, err))
			continue
		}
		var splitFrom *Resource
		renamed := false
		if prev == nil {
			p2, e2 := s.ResolveResourcePrev(*r)
			if e2 != nil {
				res.Errors = append(res.Errors, fmt.Sprintf("工料机 %s「%s」身份回查失败: %v", in.Code, in.Title, e2))
				continue
			}
			if p2 != nil {
				existingInDict := false
				if strings.TrimSpace(p2.Region) != "" {
					ok, e3 := s.DictHas(DictRegion, p2.Region)
					if e3 != nil {
						res.Errors = append(res.Errors, fmt.Sprintf("工料机 %s「%s」地区字典查询失败: %v", in.Code, in.Title, e3))
						continue
					}
					existingInDict = ok
				}
				if merge, region := regionMergeDecision(r.Region, p2.Region, existingInDict); merge {
					prev = p2
					// 继承原行 id/code/地区（SaveResource 身份回查含地区，不继承它
					// 还会插新行；code 是消耗行引用锚点，不换）。
					r.ID = p2.ID
					r.Code = p2.Code
					r.Region = region
					res.RegionMerged = append(res.RegionMerged, fmt.Sprintf("%s %s（地区 %s→%s）",
						p2.Code, in.Title, clRegionOrNone(p2.Region), clRegionOrNone(region)))
				} else {
					splitFrom = p2
				}
			}
			// 新行但编码已被别的工料机占用（分行时多半就是另一个地区那行占着）：
			// 消歧成「码-N」，不靠 UNIQUE 约束把整行报废（与 ApplyProjectBundle 同款）。
			if _, taken := idx[r.Code]; taken {
				free, e := s.FreeResourceCode(r.Code)
				if e != nil {
					res.Errors = append(res.Errors, fmt.Sprintf("工料机 %s「%s」编码消歧失败: %v", in.Code, in.Title, e))
					continue
				}
				r.Code = free
				renamed = true
			}
		}
		if prev != nil {
			// 同身份既有行（含地区并入）：这次没给的字段保持原值，价格读成 0 不
			// 顶掉已有价——口径同 ApplyProjectBundle。此前这里是无条件 UPDATE，
			// 重提一次现行价与期数即被清零（2026-12-06 审计 GA5-01）。
			inheritResourceFrom(r, prev, imp.Period)
		}
		saved, err := s.SaveResource(*r)
		if err != nil {
			res.Errors = append(res.Errors, fmt.Sprintf("工料机 %s「%s」写入失败: %v", in.Code, in.Title, err))
			continue
		}
		if renamed {
			res.Renames = append(res.Renames, fmt.Sprintf("%s → %s (id=%d)", in.Code, saved.Code, saved.ID))
		}
		if splitFrom != nil {
			res.RegionRows = append(res.RegionRows, fmt.Sprintf("%s %s（id=%d）：同身份已有 %s 的行 %s，按地区分行新建",
				saved.Code, saved.Title, saved.ID, clRegionOrNone(splitFrom.Region), splitFrom.Code))
		}
		if saved.Code != strings.TrimSpace(in.Code) {
			alias[strings.TrimSpace(in.Code)] = saved.Code
		}
		idx[saved.Code] = *saved
		if prev != nil {
			res.ResourcesUpd++
		} else {
			res.ResourcesNew++
		}
		if price := saved.EffectivePrice(); price > 0 && saved.PriceDate != "" {
			if err := s.RecordPriceFact(saved.ID, price, saved.PriceDate, saved.Region, saved.PriceType,
				saved.Source, "导入时按提交价记"); err == nil {
				res.PriceFacts++
			}
		}
	}

	// ③ 定额（含量行引用的工料机此时都已在库；暂存码经别名落到库内码上）。
	for _, in := range imp.quotas {
		q, _ := imp.quotaOf(s, in)
		for i := range q.Items {
			if c, ok := alias[q.Items[i].ResourceCode]; ok {
				q.Items[i].ResourceCode = c
			}
		}
		_, existErr := s.GetQuota(q.Code)
		if _, _, err := s.saveQuota(s.db, *q, idx, "模型读表导入"); err != nil {
			res.Errors = append(res.Errors, fmt.Sprintf("定额 %s「%s」写入失败: %v", in.Code, in.Title, err))
			continue
		}
		if existErr == nil {
			res.QuotasUpd++
		} else {
			res.QuotasNew++
		}
	}

	// ④ 清单行与定额挂接。
	for _, in := range imp.bills {
		b, links, _ := imp.billOf(s, in)
		b.ProjectID = res.ProjectID
		saved, err := s.SaveBillItem(*b)
		if err != nil {
			res.Errors = append(res.Errors, fmt.Sprintf("清单 %s「%s」写入失败: %v", in.Code, in.Title, err))
			continue
		}
		if len(links) > 0 {
			if _, err := s.SaveBillItemLinks(saved.ID, links); err != nil {
				res.Errors = append(res.Errors, fmt.Sprintf("清单 %s 的定额挂接写入失败: %v", in.Code, err))
				continue
			}
		}
		res.Bills++
	}
	imp.Close()
	return res, nil
}
