// apply.go — cost_project_apply 写入口的旁车移植。
//
// V4 源：C:\AI\wubigrok\internal\app\office_cost_tools.go「cost_project_apply」段
// （2026-12-12 版），逻辑逐字保留，仅重接线 t.a.hubWorkcostStore() → t.store。
//
// V5 增量（偏离 V4 的一处，已在 README/进度记录声明）：**confirm 写入闸**——
// V4 靠宿主 PersistWrite 审批 + hardAsk 确认卡守「每次正式写入都需要用户确认」；
// DSH 当前权限预设对 MCP 工具自动放行（M0 实测），宿主闸不兜底，故在工具层
// 落 dry_run 纪律：默认（confirm 缺省 false）跑完整写前校验但不落库、回预演
// 回执，confirm:true 才正式写。三个 action 一致对待。
package costtools

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/workcost"
)

// ── cost_project_apply：写入口 ───────────────────────────────────────────

// ApplyTool cost_project_apply（V4 costProjectApplyTool 的旁车形态）。
type ApplyTool struct {
	store *workcost.Store
	rec   *evidence.Recorder
}

// NewApplyTool 构造（store 必须以读写连接打开；workRoot=证据卡落位根）。
func NewApplyTool(store *workcost.Store, workRoot string) *ApplyTool {
	return &ApplyTool{store: store, rec: evidence.NewRecorder(workRoot, "session")}
}

// Name 工具名（MCP 全名 mcp__gaea-cost__cost_project_apply）。
func (t *ApplyTool) Name() string { return "cost_project_apply" }

// Description 与 V4 保持逐字一致（末尾追加 V5 confirm 语义一句）。
func (t *ApplyTool) Description() string {
	return "写入工料机造价库（workcost）：create_project 建测算项目（封面+四费率，费率 0=该段显式不计取；可带专业/地区/计价期，都是字典里的规范值），update_rates 更新项目费率（只改传入的字段），save_items 批量写清单行（套定额用 quota_code/quota_codes，手填价用 price_override；同批编码必须唯一——重复编码整批拒绝，不落一行）。quota_code 与 quota_codes 合起来就是该行的全部定额挂接（整体替换）：只改名称等字段时，把原挂接原样带回。清单套定额同专业优先：先用 cost_project action=quotas 带 specialty 检索本专业定额；本专业没有就用 cost_library borrow_quota 以外专业定额为底生成本专业的再挂——回执会点名挂了外专业定额的行。本工具只增不删；删除、导入工作簿、改定额与工料机走 cost_library。默认是预演（dry_run：完整写前校验但不写入）；核对预演回执并与用户确认后，带 confirm:true 才正式写入。"
}

// Schema 入参 JSON Schema（V4 原文 + confirm 字段）。
func (t *ApplyTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"required":["action"],
"properties":{
  "action":{"type":"string","enum":["create_project","update_rates","save_items"],"description":"create_project=建项目；update_rates=更新项目费率（未传的费率保持原值）；save_items=批量写清单行（幂等：同批+库内同编码走更新）"},
  "confirm":{"type":"boolean","description":"正式写入开关。缺省 false=预演（dry_run）：跑完整写前校验、不写入，回预演回执；与用户确认后带 confirm:true 再次调用才落库"},
  "name":{"type":"string","description":"项目名（create_project 必填，同名=更新封面）"},
  "file_name":{"type":"string","description":"源工作簿名（可选）"},
  "source":{"type":"string","description":"数据来源说明（可选）"},
  "location":{"type":"string","description":"封面地址（可选，自由文本）"},
  "region":{"type":"string","description":"项目所在地区（字典值，可选；与封面地址分开）——工料机按地区分行，取价归价都看它"},
  "price_period":{"type":"string","description":"计价期，YYYY-MM（可选）"},
  "specialty":{"type":"string","description":"项目默认专业（字典值，可选）——清单与它套的定额都按这个专业走"},
  "duration":{"type":"string","description":"工期（可选）"},
  "pricing":{"type":"string","description":"计价方式（可选）"},
  "management_rate":{"type":"number","description":"企业管理费率（create_project 未传=0 不计取）"},
  "regulatory_rate":{"type":"number","description":"规费费率"},
  "profit_rate":{"type":"number","description":"利润费率"},
  "tax_rate":{"type":"number","description":"增值税费率"},
  "profit_includes_regulatory":{"type":"boolean","description":"利润取费基数是否含规费"},
  "control_price":{"type":"number","description":"控制价（可选）"},
  "project_id":{"type":"integer","description":"项目 id（update_rates/save_items 必填）"},
  "items":{"type":"array","description":"清单行数组（save_items 必填，单批 ≤100 行）","items":{"type":"object","properties":{
    "code":{"type":"string","description":"项目/标书原码（空=自动 P 序号；同批内不得重复）。B 开头是本库标准清单项码，不能填这里"},
    "measure_code":{"type":"string","description":"计量标准码：GB/T 50854 九位码或计量库 M 码（新行必填；12 位国标项目码可由前九位自动关联；已有行不给=保持原值）"},
    "measure_borrowed":{"type":"boolean","description":"明确借用另一个计量项目的口径；仅名称/单位与 measure_code 不一致时使用；不给=保持原值"},
    "title":{"type":"string","description":"清单项名称（新行必填；已有行不给=保持原值——只改挂接的更新不必重发）"},
    "unit":{"type":"string","description":"单位（新行必填；已有行不给=保持原值）"},
    "division":{"type":"string","description":"分部（不给=已有行保持原值，不会被清成「未分部」）"},
    "specialty":{"type":"string","description":"清单专业（字典值，可选；不给=已有行保持原值，新行跟随项目默认专业）"},
    "quantity":{"type":"number","description":"工程量（必须>0；已有行不给=保持原值）"},
    "quantity_expr":{"type":"string","description":"工程量计算式（留痕，不给=保持原值）"},
    "quota_code":{"type":"string","description":"主定额编码（与 quota_codes 合起来=该行全部挂接，整体替换；每行必须挂定额）"},
    "quota_codes":{"type":"array","items":{"type":"string"},"description":"其余定额编码（1:N 挂接；与 quota_code 同一批落库）"},
    "quota_factors":{"type":"object","description":"定额换算系数 {定额编码: 系数}（每一个清单单位含几个定额单位；须与 quota_code/quota_codes 同批给）。挂接量=清单工程量×系数；没列的定额沿用该行原有挂接的比例"},
    "feature":{"type":"string","description":"工序特征（不给=已有行保持原值）"},
    "price_override":{"type":"number","description":"手填单价（套定额行留 0=按定额现算；不给=已有行保持原值）"},
    "list_price":{"type":"number","description":"原表综合单价快照（可选；不传=已有行保持原值，新行为 0）"}
  }}}
}
}`)
}

// costProjectApplyArgs cost_project_apply 的入参。费率与挂接字段用指针：区分
// 「没传」与「传了 0 / 空串」——update_rates 没传的费率保持原值（2026-11-25 修：
// 此前按 0 覆盖，改一个费率会把其余三个清零）；save_items 没传挂接字段=不动
// 该行的定额挂接。Confirm 为 V5 新增（confirm 写入闸）。
type costProjectApplyArgs struct {
	Action                   string                 `json:"action"`
	Confirm                  *bool                  `json:"confirm"`
	DryRun                   bool                   `json:"dry_run"` // 显式预演：带了就一律预演，confirm:true 也不能越过（此前被当未知键忽略，confirm+dry_run 同传会真写库——与方案域已修的 P2 同类）
	Name                     string                 `json:"name"`
	FileName                 string                 `json:"file_name"`
	Source                   string                 `json:"source"`
	Location                 string                 `json:"location"`
	Region                   string                 `json:"region"`
	PricePeriod              string                 `json:"price_period"`
	Specialty                string                 `json:"specialty"`
	Duration                 string                 `json:"duration"`
	Pricing                  string                 `json:"pricing"`
	ManagementRate           *float64               `json:"management_rate"`
	RegulatoryRate           *float64               `json:"regulatory_rate"`
	ProfitRate               *float64               `json:"profit_rate"`
	TaxRate                  *float64               `json:"tax_rate"`
	ProfitIncludesRegulatory *bool                  `json:"profit_includes_regulatory"`
	ControlPrice             *float64               `json:"control_price"`
	ProjectID                int64                  `json:"project_id"`
	Items                    []costProjectApplyItem `json:"items"`
}

func (p costProjectApplyArgs) confirmed() bool { return p.Confirm != nil && *p.Confirm && !p.DryRun }

type costProjectApplyItem struct {
	Code string `json:"code"`
	// 除 code / quota_* 外全部指针化（2026-12-09 反馈 fb1796220944969191700-9）：
	// 更新行未传的字段保持原值——此前 division / feature / quantity_expr 等是非指针，
	// 只改定额挂接的更新会把未带的字段写成零值（6 条清单分部被清成「未分部」），
	// 且不重发 title/unit 会整批被拒。
	MeasureCode     *string  `json:"measure_code"`
	MeasureBorrowed *bool    `json:"measure_borrowed"`
	Title           *string  `json:"title"`
	Unit            *string  `json:"unit"`
	Division        *string  `json:"division"`
	Specialty       *string  `json:"specialty"` // 不给=已有行保持原值，新行跟随项目默认专业
	Quantity        *float64 `json:"quantity"`
	QuantityExpr    *string  `json:"quantity_expr"`
	QuotaCode       *string  `json:"quota_code"`
	QuotaCodes      []string `json:"quota_codes"`
	// QuotaFactors 定额换算系数（定额编码 → 每一个清单单位包含几个定额单位），须与
	// quota_code / quota_codes 同批提交：挂接量 = 清单工程量 × 系数。没列的定额沿用
	// 该行原有挂接的比例，没有原挂接 = 跟随清单工程量。
	QuotaFactors  map[string]float64 `json:"quota_factors"`
	Feature       *string            `json:"feature"`
	PriceOverride *float64           `json:"price_override"`
	ListPrice     *float64           `json:"list_price"`
}

// strPtrOr 指针字段取值：未传=cur（既有行现值）；传了=去空白。
func strPtrOr(p *string, cur string) string {
	if p != nil {
		return strings.TrimSpace(*p)
	}
	return cur
}

// strPtrOrRaw 同 strPtrOr 但不Trim——留痕原文（计算式/特征）不该被改写。
func strPtrOrRaw(p *string, cur string) string {
	if p != nil {
		return *p
	}
	return cur
}

func boolPtrOr(p *bool, cur bool) bool {
	if p != nil {
		return *p
	}
	return cur
}

func floatPtrOr(p *float64, cur float64) float64 {
	if p != nil {
		return *p
	}
	return cur
}

// saveItemExisting save_items 行的既有行查询（code 空=新行）。
func saveItemExisting(s *workcost.Store, projectID int64, code string) (*workcost.BillItem, error) {
	if strings.TrimSpace(code) == "" {
		return nil, nil
	}
	return s.FindBillItem(projectID, strings.TrimSpace(code))
}

// anyRate 是否至少传了一个费率（partial 传参合法：没传的按 0=不计取）。
func (p costProjectApplyArgs) anyRate() bool {
	return p.ManagementRate != nil || p.RegulatoryRate != nil || p.ProfitRate != nil || p.TaxRate != nil
}

// rateValues 四费率取值，未传的按 0（显式不计取）。
func (p costProjectApplyArgs) rateValues() workcost.RateSet {
	return workcost.RateSet{
		ManagementRate: p.floatOr(p.ManagementRate, 0), RegulatoryRate: p.floatOr(p.RegulatoryRate, 0),
		ProfitRate: p.floatOr(p.ProfitRate, 0), TaxRate: p.floatOr(p.TaxRate, 0),
	}
}

func (p costProjectApplyArgs) boolOr(v *bool, def bool) bool {
	if v != nil {
		return *v
	}
	return def
}

func (p costProjectApplyArgs) floatOr(v *float64, def float64) float64 {
	if v != nil {
		return *v
	}
	return def
}

// linksGiven 该行是否提交了定额挂接字段（提交了=整体替换该行的挂接集合）。
func (it costProjectApplyItem) linksGiven() bool {
	return it.QuotaCode != nil || it.QuotaCodes != nil || it.QuotaFactors != nil
}

// qtyOf 该行生效的清单工程量：未传=既有行现值（2026-12-09 反馈 fb1796220944969191700-9
// 的保持原值语义）；新行未传=0，由写前校验拦下。
func (it costProjectApplyItem) qtyOf(existing *workcost.BillItem) float64 {
	if it.Quantity != nil {
		return *it.Quantity
	}
	if existing != nil {
		return existing.Quantity
	}
	return 0
}

// titleOf / unitOf / measureOf 生效名称 / 单位 / 计量码：未传=既有行现值。
func (it costProjectApplyItem) titleOf(existing *workcost.BillItem) string {
	return strPtrOr(it.Title, existingStr(existing, func(b *workcost.BillItem) string { return b.Title }))
}
func (it costProjectApplyItem) unitOf(existing *workcost.BillItem) string {
	return strPtrOr(it.Unit, existingStr(existing, func(b *workcost.BillItem) string { return b.Unit }))
}
func (it costProjectApplyItem) measureOf(existing *workcost.BillItem) string {
	return strPtrOr(it.MeasureCode, existingStr(existing, func(b *workcost.BillItem) string { return b.MeasureCode }))
}
func (it costProjectApplyItem) borrowedOf(existing *workcost.BillItem) bool {
	if it.MeasureBorrowed != nil {
		return *it.MeasureBorrowed
	}
	return existing != nil && existing.MeasureBorrowed
}

func existingStr(existing *workcost.BillItem, get func(*workcost.BillItem) string) string {
	if existing != nil {
		return get(existing)
	}
	return ""
}

// linkInputs 挂接集合（主定额在前，其余保序；空码与重复码剔除）。
//
// 挂接量 = 清单工程量 × 换算系数：系数取 quota_factors；没列的定额沿用该行原有挂接
// 的比例（原挂接量 ÷ 原清单工程量）——重发一行只改名称、或导入时带进来的系数 ≠1，
// 都不会被整体替换清成「跟随」。没有原挂接、或系数恰为 1 = 0（跟随清单工程量）。
// existing / old = 该行落库前的样子（新行传 nil）。
func (it costProjectApplyItem) linkInputs(existing *workcost.BillItem, old []workcost.BillQuotaLink) []workcost.BillQuotaLinkInput {
	oldQty := map[string]float64{}
	for _, l := range old {
		oldQty[strings.TrimSpace(l.QuotaCode)] = l.Quantity
	}
	var out []workcost.BillQuotaLinkInput
	seen := map[string]bool{}
	add := func(c string) {
		c = strings.TrimSpace(c)
		if c == "" || seen[c] {
			return
		}
		seen[c] = true
		f, listed := it.QuotaFactors[c]
		if !listed && existing != nil && existing.Quantity > 0 && oldQty[c] > 0 {
			f = oldQty[c] / existing.Quantity
		}
		var q float64
		if qty := it.qtyOf(existing); qty > 0 && f > 0 && f != 1 {
			q = qty * f
		}
		out = append(out, workcost.BillQuotaLinkInput{QuotaCode: c, Quantity: q})
	}
	if it.QuotaCode == nil && it.QuotaCodes == nil {
		// 只给了系数、没给挂接集合：把系数套在该行原有挂接上（新行没有原挂接，
		// 写前校验已拦下）。老数据可能只有单值主定额、没有挂接行——以它为准，
		// 别把这一行清成无定额。
		for _, l := range old {
			add(l.QuotaCode)
		}
		if len(out) == 0 && existing != nil {
			add(existing.QuotaCode)
		}
		return out
	}
	if it.QuotaCode != nil {
		add(*it.QuotaCode)
	}
	for _, c := range it.QuotaCodes {
		add(c)
	}
	return out
}

// badFactor 该行的换算系数有没有不合法的（负数）；有则返回报错文案。
func (it costProjectApplyItem) badFactor(row int) string {
	for code, f := range it.QuotaFactors {
		if f < 0 {
			return fmt.Sprintf("第 %d 行定额 %s 的换算系数 %g 不能为负。整批未写入", row, code, f)
		}
	}
	return ""
}

// findBillProject 按 id 找项目封面（含费率）；不存在返回 nil。
func findBillProject(s *workcost.Store, id int64) *workcost.BillProject {
	projects, err := s.BillProjects()
	if err != nil {
		return nil
	}
	for i := range projects {
		if projects[i].ID == id {
			return &projects[i]
		}
	}
	return nil
}

// Execute 与 V4 逐字一致，仅两处差异：store 取值换注入；三 action 在写前插
// confirm 闸（未确认时回预演回执）。
func (t *ApplyTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var p costProjectApplyArgs
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("cost_project_apply 参数解析失败: %w", err)
	}
	s := t.store
	if !s.Available() {
		return "", fmt.Errorf("工料机造价库不可用（Hephaestus.db 未就绪）")
	}
	switch p.Action {
	case "create_project":
		if strings.TrimSpace(p.Name) == "" {
			return "", fmt.Errorf("create_project 需要 name")
		}
		rates := &workcost.RateSet{}
		if p.anyRate() {
			full := p.rateValues()
			rates = &full
		} else if projects, err := s.BillProjects(); err == nil {
			// 一个费率都没传：新建项目落显式全零（0=不计取，不猜默认值）；同名项目
			// 走封面更新时不动它已存的费率。
			for i := range projects {
				if projects[i].Name == strings.TrimSpace(p.Name) {
					rates = nil
					break
				}
			}
		}
		// 项目的专业/地区/计价期是规范值（库定规矩）：专业在字典里，地区只到省
		//（门口归一成省级全称），期数 YYYY-MM；不给=保持原值（待整理）。先过规矩
		// 再建封面——口径被拒不留半截封面。
		specialty, region := strings.TrimSpace(p.Specialty), strings.TrimSpace(p.Region)
		period, province, err := s.ValidateProjectScope(specialty, region, strings.TrimSpace(p.PricePeriod))
		if err != nil {
			return "", fmt.Errorf("项目口径不合规矩，未建档：%w", err)
		}
		if !p.confirmed() {
			rateNote := "沿用同名项目已存费率"
			if rates != nil {
				rateNote = fmt.Sprintf("费率 管=%g 规=%g 利=%g 税=%g（0=显式不计取）", rates.ManagementRate, rates.RegulatoryRate, rates.ProfitRate, rates.TaxRate)
			}
			return fmt.Sprintf("预演（未写入）：将建档「%s」%s%s。核对口径后带 confirm:true 正式建档。",
				strings.TrimSpace(p.Name), rateNote, clProjectScope(specialty, province, period)), nil
		}
		var beforeProj *workcost.BillProject
		if projects, err := s.BillProjects(); err == nil {
			for i := range projects {
				if projects[i].Name == strings.TrimSpace(p.Name) {
					beforeProj = &projects[i]
					break
				}
			}
		}
		id, err := s.UpsertBillProject(p.Name, p.FileName, p.Source, p.Location, p.Duration, p.Pricing, rates, p.boolOr(p.ProfitIncludesRegulatory, false), p.floatOr(p.ControlPrice, 0))
		if err != nil {
			return "", err
		}
		if err := s.UpdateBillProjectProfile(id, specialty, province, period); err != nil {
			return "", fmt.Errorf("项目封面已建（#%d），但专业/地区/计价期未写入：%w", id, err)
		}
		if after := findBillProject(s, id); after != nil {
			_, _ = t.rec.RecordWrite("cost_project_apply", "create_project", fmt.Sprintf("project:#%d", id), beforeProj, after, "同名=封面更新；新建无 before")
		}
		return fmt.Sprintf("项目已建档：#%d %s（费率按提交值落库，0=该段显式不计取）%s。下一步 action=save_items 编制清单。",
			id, p.Name, clProjectScope(specialty, province, period)), nil
	case "update_rates":
		if p.ProjectID <= 0 {
			return "", fmt.Errorf("update_rates 需要 project_id")
		}
		if !p.anyRate() && p.ProfitIncludesRegulatory == nil && p.ControlPrice == nil {
			return "", fmt.Errorf("update_rates 需要至少一个费率字段（management_rate/regulatory_rate/profit_rate/tax_rate/profit_includes_regulatory/control_price）")
		}
		proj := findBillProject(s, p.ProjectID)
		if proj == nil {
			return "", fmt.Errorf("项目 #%d 不存在（cost_project action=projects 可查）", p.ProjectID)
		}
		// 只改传入的字段，其余保持原值。
		rates := workcost.RateSet{
			ManagementRate: proj.ManagementRate, RegulatoryRate: proj.RegulatoryRate,
			ProfitRate: proj.ProfitRate, TaxRate: proj.TaxRate,
		}
		if p.ManagementRate != nil {
			rates.ManagementRate = *p.ManagementRate
		}
		if p.RegulatoryRate != nil {
			rates.RegulatoryRate = *p.RegulatoryRate
		}
		if p.ProfitRate != nil {
			rates.ProfitRate = *p.ProfitRate
		}
		if p.TaxRate != nil {
			rates.TaxRate = *p.TaxRate
		}
		if !p.confirmed() {
			return fmt.Sprintf("预演（未写入）：项目 #%d 费率将更新为 管=%g 规=%g 利=%g 税=%g（利润基数含规费=%v，控制价=%g；未传字段保持原值）。带 confirm:true 正式执行。",
				p.ProjectID, rates.ManagementRate, rates.RegulatoryRate, rates.ProfitRate, rates.TaxRate,
				p.boolOr(p.ProfitIncludesRegulatory, proj.ProfitIncludesRegulatory), p.floatOr(p.ControlPrice, proj.ControlPrice)), nil
		}
		if err := s.UpdateBillProjectRates(p.ProjectID, rates,
			p.boolOr(p.ProfitIncludesRegulatory, proj.ProfitIncludesRegulatory),
			p.floatOr(p.ControlPrice, proj.ControlPrice)); err != nil {
			return "", err
		}
		// 卡记项目封面（与面板写入同形状）：回滚守卫与回放都按费率字段比对/取值。
		if after := findBillProject(s, p.ProjectID); after != nil {
			_, _ = t.rec.RecordWrite("cost_project_apply", "update_rates", fmt.Sprintf("project:#%d", p.ProjectID), proj, after, "")
		}
		return fmt.Sprintf("项目 #%d 费率已更新：管=%g 规=%g 利=%g 税=%g（0=显式不计取；未传的字段保持原值）。",
			p.ProjectID, rates.ManagementRate, rates.RegulatoryRate, rates.ProfitRate, rates.TaxRate), nil
	case "save_items":
		if p.ProjectID <= 0 {
			return "", fmt.Errorf("save_items 需要 project_id（先用 action=create_project 建项目）")
		}
		if len(p.Items) == 0 {
			return "", fmt.Errorf("save_items 需要 items 数组")
		}
		if len(p.Items) > 100 {
			return "", fmt.Errorf("单批最多 100 行（当前 %d），请分批提交", len(p.Items))
		}
		// 写前硬闸（终案 Grok-r3）：先**全量校验后写入**——任何一行不合规即
		// 整批拒绝、一行不落（不留半批脏数据）。
		//   ① 同批编码唯一：库 UNIQUE(project_id,code) 对同码走 UPDATE——同批
		//      两行同码会被后行静默吞掉，落库后扫描永远扫不出来，必须在调用
		//      SaveBillItem 之前拦截。
		//   ② 行字段：title/unit 必填、quantity>0。
		//   ③ 定额存在性：悬空定额写前拦下；资源悬空留给 cost_audit（含量行走
		//      读口，写前不扫资源）。
		seen := map[string]int{}
		quotaSpec := map[string]string{} // 定额码 → 专业（回执点名外专业挂接用）
		proj := findBillProject(s, p.ProjectID)
		if proj == nil {
			return "", fmt.Errorf("项目 #%d 不存在（cost_project action=projects 可查）", p.ProjectID)
		}
		newRows, updateRows := 0, 0
		for i, it := range p.Items {
			code := strings.TrimSpace(it.Code)
			if code != "" {
				if prev, ok := seen[code]; ok {
					return "", fmt.Errorf("同批编码重复：%s（第 %d 行与第 %d 行）。整批未写入——去重或改码后重新提交", code, prev+1, i+1)
				}
				seen[code] = i
			}
			// 更新行未传字段按既有行现值参与校验（2026-12-09 反馈
			// fb1796220944969191700-9：只改定额挂接的更新不必重填 title/unit）。
			existing, gerr := saveItemExisting(s, p.ProjectID, code)
			if gerr != nil {
				return "", fmt.Errorf("第 %d 行查重失败: %w（整批未写入）", i+1, gerr)
			}
			if existing == nil {
				newRows++
			} else {
				updateRows++
			}
			title, unit := it.titleOf(existing), it.unitOf(existing)
			if title == "" || unit == "" {
				return "", fmt.Errorf("第 %d 行缺 title/unit（新行必填；已有行可不重填，未传保持原值）。整批未写入", i+1)
			}
			if it.qtyOf(existing) <= 0 {
				return "", fmt.Errorf("第 %d 行工程量必须>0（未传时沿用既有行工程量）。整批未写入", i+1)
			}
			// 与 SaveBillItem 的写前硬闸同口径先核一遍。此前这两项只在写入时才查：
			// 预演通过、确认后第 N 行才失败，前面的行已经落库（半批写入）。
			if ok, why := workcost.CodeWellFormed(code); code != "" && !ok {
				return "", fmt.Errorf("第 %d 行项目原码不合规矩：%s（整批未写入）", i+1, why)
			}
			spec := ""
			if existing != nil {
				spec = existing.Specialty
			}
			spec = strings.TrimSpace(strPtrOr(it.Specialty, spec))
			if spec != "" {
				if ok, derr := s.DictHas(workcost.DictSpecialty, spec); derr != nil {
					return "", fmt.Errorf("第 %d 行专业校验失败: %w（整批未写入）", i+1, derr)
				} else if !ok {
					return "", fmt.Errorf("第 %d 行专业「%s」不在专业字典里（整批未写入）——新增字典项走 cost_library action=dict_add（需用户确认），或改用字典里已有的专业", i+1, spec)
				}
			}
			probe := workcost.BillItem{
				ProjectID: p.ProjectID, Code: code,
				MeasureCode: it.measureOf(existing), MeasureBorrowed: it.borrowedOf(existing),
				Title: title, Unit: unit,
			}
			if err := s.PrepareBillMeasure(&probe); err != nil {
				return "", fmt.Errorf("第 %d 行编码契约不合规：%w（整批未写入）", i+1, err)
			}
			if msg := it.badFactor(i + 1); msg != "" {
				return "", fmt.Errorf("%s", msg)
			}
			if it.QuotaFactors != nil && it.QuotaCode == nil && it.QuotaCodes == nil && existing == nil {
				// 只给系数 = 套在该行原有挂接上：新行没有原挂接可套。
				return "", fmt.Errorf("第 %d 行只给了 quota_factors、没给 quota_code / quota_codes，而它不是已有行——换算系数须与挂接集合同批提交。整批未写入", i+1)
			}
			for _, in := range it.linkInputs(nil, nil) {
				c := in.QuotaCode
				q, err := s.GetQuota(c)
				if workcostNotFound(err) {
					return "", fmt.Errorf("第 %d 行定额 %s 不存在（整批未写入）：核对编码或让用户提供，不要编造定额号", i+1, c)
				} else if err != nil {
					return "", fmt.Errorf("第 %d 行定额 %s 校验失败: %w（整批未写入）", i+1, c, err)
				}
				quotaSpec[c] = strings.TrimSpace(q.Specialty)
			}
		}
		// 清单只能挂定额（2026-11-30 用户红线「口子不能开」）：写后不挂定额的行整批拦下。
		//   - 显式给了挂接集合（quota_code / quota_codes）：集合本身不能为空；
		//   - 没给集合（只改名 / 只给系数）：该行必须已经挂着定额——没有纯手填行。
		// 基础校验（重码 / 缺字段 / 定额不存在）先跑完再跑这一遍，报错顺序才符合直觉。
		for i, it := range p.Items {
			ok := false
			if it.QuotaCode != nil || it.QuotaCodes != nil {
				ok = len(it.linkInputs(nil, nil)) > 0
			} else if got, gerr := s.FindBillItem(p.ProjectID, strings.TrimSpace(it.Code)); gerr == nil && got != nil {
				if old, lerr := s.BillQuotaLinks(got.ID); lerr == nil && len(old) > 0 {
					ok = true
				} else {
					ok = strings.TrimSpace(got.QuotaCode) != ""
				}
			}
			if !ok {
				return "", fmt.Errorf("第 %d 行（%s）写后不挂定额——清单只能挂定额：给 quota_code / quota_codes（单资源的活先用 cost_library save_quota 建一条单资源定额再挂）；没有纯手填行。整批未写入", i+1, strings.TrimSpace(it.Code))
			}
		}
		if !p.confirmed() {
			return fmt.Sprintf("预演（未写入）：写前校验全部通过，将写入 %d/%d 行（新增 %d、更新 %d；写前闸：项目原码唯一/计量标准/工程量>0/定额存在/行行挂定额）。核对后带 confirm:true 正式写入。", len(p.Items), len(p.Items), newRows, updateRows), nil
		}
		saved, droppedLinks, crossSpecialty := 0, 0, 0
		factorRows := 0 // 挂接量带换算系数的行数（回执点名，免得模型以为都是跟随清单工程量）
		// 证据卡：整批一张卡，before=各行写前状态（新行 item=nil），after=写入行。
		type evRow struct {
			Code  string                   `json:"code"`
			Item  *workcost.BillItem       `json:"item,omitempty"`
			Links []workcost.BillQuotaLink `json:"links,omitempty"`
		}
		evBefore := []evRow{}
		evAfter := []workcost.BillItem{}
		// 写入途中失败时，已落库的行照实落卡——否则这半批写入没有证据，也没法回滚。
		partialNote := func() string {
			if len(evAfter) == 0 {
				return ""
			}
			id, cerr := t.rec.RecordWrite("cost_project_apply", "save_items", fmt.Sprintf("project:#%d", p.ProjectID),
				map[string]any{"project_id": p.ProjectID, "rows": evBefore[:len(evAfter)]},
				map[string]any{"project_id": p.ProjectID, "rows": evAfter},
				fmt.Sprintf("写入途中失败：仅前 %d 行落库", len(evAfter)))
			if cerr != nil || id == "" {
				return ""
			}
			return fmt.Sprintf("\n已落库的 %d 行已记证据卡 %s：需要整体撤回时，在造价会话里执行 cost_library action=rollback record_id=%s confirm=true。", len(evAfter), id, id)
		}
		for i, it := range p.Items {
			code := strings.TrimSpace(it.Code)
			var existing *workcost.BillItem
			var oldLinks []workcost.BillQuotaLink // 该行原有挂接：没给系数的定额沿用它的比例
			if code != "" {
				got, err := s.FindBillItem(p.ProjectID, code)
				if err != nil {
					return "", fmt.Errorf("第 %d 行查重失败: %w（整批未写入）", i+1, err)
				}
				existing = got
				if existing != nil {
					if old, lerr := s.BillQuotaLinks(existing.ID); lerr == nil {
						oldLinks = old
					}
				}
			}
			if existing != nil {
				evBefore = append(evBefore, evRow{Code: code, Item: existing, Links: oldLinks})
			} else {
				evBefore = append(evBefore, evRow{Code: code})
			}
			// 未传字段保持原值（2026-12-09 反馈 fb1796220944969191700-9）：已有行从
			// 现值起步，新行全零——再按本次提交逐字段覆盖。原表单价快照 / 主定额 /
			// 已归类专业此前就按这个语义（2026-11-25 修），现在推广到全部字段。
			item := workcost.BillItem{ProjectID: p.ProjectID, Code: code}
			if existing != nil {
				item.MeasureCode, item.MeasureBorrowed = existing.MeasureCode, existing.MeasureBorrowed
				item.Title, item.Unit = existing.Title, existing.Unit
				item.Division, item.Quantity, item.QuantityExpr = existing.Division, existing.Quantity, existing.QuantityExpr
				item.Feature, item.PriceOverride = existing.Feature, existing.PriceOverride
				item.ListPrice, item.QuotaCode, item.Specialty = existing.ListPrice, existing.QuotaCode, existing.Specialty
			}
			item.MeasureCode = strPtrOr(it.MeasureCode, item.MeasureCode)
			item.MeasureBorrowed = boolPtrOr(it.MeasureBorrowed, item.MeasureBorrowed)
			item.Title = strPtrOr(it.Title, item.Title)
			item.Unit = strPtrOr(it.Unit, item.Unit)
			item.Division = strPtrOr(it.Division, item.Division)
			item.Quantity = floatPtrOr(it.Quantity, item.Quantity)
			item.QuantityExpr = strPtrOrRaw(it.QuantityExpr, item.QuantityExpr)
			item.Feature = strPtrOrRaw(it.Feature, item.Feature)
			item.PriceOverride = floatPtrOr(it.PriceOverride, item.PriceOverride)
			item.ListPrice = floatPtrOr(it.ListPrice, item.ListPrice)
			item.Specialty = strPtrOr(it.Specialty, item.Specialty)
			links := it.linkInputs(existing, oldLinks)
			if it.linksGiven() {
				// 提交了挂接字段=整体替换；主定额列先写集合首项，落库后同步引用表。
				item.QuotaCode = ""
				if len(links) > 0 {
					item.QuotaCode = links[0].QuotaCode
				}
			}
			item.QuotaCodes = []string{} // 构造即非 nil（JSON null 崩前端）
			savedItem, err := s.SaveBillItem(item)
			if err != nil {
				return "", fmt.Errorf("第 %d 行写入失败（前面行已落库，修复该行后重新提交同批即可按编码幂等更新）: %w%s", saved+1, err, partialNote())
			}
			if evBefore[len(evBefore)-1].Item == nil {
				// 自动编号行（提交时 code 为空）：记实际编码，回滚才找得到这一行。
				evBefore[len(evBefore)-1].Code = savedItem.Code
			}
			evAfter = append(evAfter, savedItem)
			if it.linksGiven() {
				// 原有挂接里不在新集合中的=被解除。回执点名：模型只带回主定额时，
				// 1:N 的其余挂接会在这里静默丢掉。
				if existing != nil {
					keep := map[string]bool{}
					for _, in := range links {
						keep[in.QuotaCode] = true
					}
					for _, l := range oldLinks {
						if !keep[l.QuotaCode] {
							droppedLinks++
						}
					}
				}
				if _, err := s.SaveBillItemLinks(savedItem.ID, links); err != nil {
					return "", fmt.Errorf("第 %d 行定额挂接写入失败（清单行已落库，修正后重发该行即可）: %w%s", i+1, err, partialNote())
				}
				for _, in := range links {
					if in.Quantity > 0 {
						factorRows++
						break
					}
				}
				// 同专业优先（规矩，不拦只点名）：清单专业与挂接定额专业对不上，
				// 说明没先借鉴生成本专业定额。
				rowSpec := strings.TrimSpace(item.Specialty)
				if rowSpec == "" {
					rowSpec = strings.TrimSpace(proj.Specialty)
				}
				for _, in := range links {
					if qs := quotaSpec[in.QuotaCode]; qs != "" && rowSpec != "" && qs != rowSpec {
						crossSpecialty++
						break
					}
				}
			}
			saved++
		}
		if len(evAfter) > 0 {
			_, _ = t.rec.RecordWrite("cost_project_apply", "save_items", fmt.Sprintf("project:#%d", p.ProjectID),
				map[string]any{"project_id": p.ProjectID, "rows": evBefore},
				map[string]any{"project_id": p.ProjectID, "rows": evAfter}, "")
		}
		receipt := fmt.Sprintf("项目 #%d 清单已写入 %d/%d 行（写前校验：项目原码唯一/计量标准/工程量>0/定额存在）。用 cost_audit 跑机检后再交付。", p.ProjectID, saved, len(p.Items))
		if droppedLinks > 0 {
			receipt += fmt.Sprintf("\n注意：本次按整体替换解除了 %d 条原有定额挂接（不在提交的 quota_code/quota_codes 里）。若非本意，把原挂接补回后重发对应行。", droppedLinks)
		}
		if crossSpecialty > 0 {
			receipt += fmt.Sprintf("\n注意：%d 行挂接了别的专业的定额（清单专业与定额专业不一致）——清单套定额同专业优先：用 cost_library borrow_quota 以外专业定额为底生成本专业定额，再把这些行改挂过去。cost_audit 会点名。", crossSpecialty)
		}
		if factorRows > 0 {
			receipt += fmt.Sprintf("\n其中 %d 行的定额挂接量 = 清单工程量 × 换算系数（quota_factors；没给系数的定额沿用该行原有挂接的比例）。要让某条定额改回跟随清单工程量，给它传系数 1。", factorRows)
		}
		return receipt, nil
	default:
		return "", fmt.Errorf("未知 action %q（create_project/update_rates/save_items）", p.Action)
	}
}
