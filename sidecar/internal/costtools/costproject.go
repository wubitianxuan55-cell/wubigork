// Package costtools — 造价工具的旁车移植层。
//
// cost_project 从 V4 C:\AI\wubigrok\internal\app\office_cost_tools.go（2026-12-12
// 版）移植：逻辑逐字节保留，仅重接线宿主缝——
//   - t.a.hubWorkcostStore() → t.store（旁车启动时以只读连接打开并传入）
//   - t.a.costSearcher()     → t.searcher（向量依赖传 nil，自然退化关键词检索）
//   - clDim / clProjectScope 从 office_cost_library_tools.go / office_cost_tools.go
//     一并带入（V4 里是 app 包私有帮手）。
//
// 同步规矩见 sidecar/README.md（2026-12-16 用户拍板：内核逐字节一致约束解除，
// V5 直接迭代；本文件 V5 修订见下）。
//
// V5 修订（2026-12-16，025A 实测优化批）：
//   - 检索口径文案与实际一致：字面匹配 + 别名展开（砼↔混凝土），删「〈语义〉
//     同义召回」宣称（工具描述 / schema / 无匹配文案 / clViaNote 图例）；
//   - quotas / resources 无匹配时给词面相近候选（检索词切字片多路查询取并集、
//     按命中片数排序 Top 5——本文件自实现，不动 workcost/search.go）。
package costtools

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"sort"
	"strings"

	"gaea-sidecar/internal/strutil"
	"gaea-sidecar/internal/workcost"
)

// 回执里特征 / 规格的截断上限（rune，含省略号）。这些字段参与检索（关键词 LIKE +
// 向量文档），但回执行此前不回显——模型搜到了行却看不到「这条是不是本项目的工况」
// 的原文（2026-12-30 用户点名）。上限防回执膨胀：真库特征均值 76 字节、最长 573
// 字节（一条能顶十行的控制柜五装六调全描述），规格最长 166 字节；完整原文在 xlsx
// 交付表与面板详情弹窗里。80 与 cost_library bill_template「项目特征样例」的截断
// 口径一致。
const (
	clBillFeatureCap    = 80 // bills 跨项目检索：特征就是要看的主体，给得宽些
	clItemFeatureCap    = 60 // items 项目全量列表：几百行逐行带，收得更紧
	clResourceSpecCap   = 60 // resources：规格整体偏短（均值 63 字节）
)

// workcostNotFound 判定 store 错误是否为「编码不存在」（findings 语义）：
// store 的两类 not-found 都以「不存在」收尾（store.go GetQuota/GetResourceByCode）；
// 其余错误（库不可用/SQL 失败）是**工具失败**，不得降级成行级悬空——
// fail-closed 直接把错误抛回，避免把引擎故障误报成数据问题（终案 Grok-r3 边界）。
func workcostNotFound(err error) bool {
	return err != nil && strings.Contains(err.Error(), "不存在")
}

// ── cost_project：只读统一读口 ───────────────────────────────────────────

// Tool cost_project 只读工具（V4 costProjectTool 的旁车形态）。
type Tool struct {
	store    *workcost.Store
	searcher *workcost.Searcher
}

// NewTool 构造 cost_project（store 必须已就绪；searcher 允许为 nil——
// 此时 keyword 检索回退到 store 的列表口径，与 V4 无索引时的退化一致）。
func NewTool(store *workcost.Store, searcher *workcost.Searcher) *Tool {
	return &Tool{store: store, searcher: searcher}
}

// Name 工具名（MCP 全名由服务端前缀生成：mcp__gaea-cost__cost_project）。
func (t *Tool) Name() string { return "cost_project" }

// Description 检索口径与实现一致（2026-12-26 向量 / 精排接线后改写：此前向量依赖传 nil，
// 文案如实写「无同义语义召回」；现在语义召回在、引擎未就绪时回执注明）。其余与 V4 一致
// （含对未开通工具的指引）。
func (t *Tool) Description() string {
	return "读取工料机造价库（workcost）：测算项目（封面+四费率+控制价）、项目清单行、消耗定额（含含量行）、工料机资源。带 keyword 检索时编码精确优先，字面匹配+别名展开（砼↔混凝土）+语义召回（同义说法也找得到，标〈语义〉；向量引擎未就绪时回执会注明本回只有字面）——名称对不上先换叫法再搜；bills 跨项目找清单项。测算前先用它了解定额与资源存量；写入口用 cost_project_apply，机检用 cost_audit。"
}

// Schema 入参 JSON Schema（与 V4 逐字一致）。
func (t *Tool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"required":["action"],
"properties":{
  "action":{"type":"string","enum":["projects","items","summary","quotas","quota","resources","bills"],"description":"projects=项目列表；items=某项目清单行（需 project_id）；summary=现算汇总（逐行综合单价/合价/人材机拆分+项目取费链——金额一律以它为准，不要自建 SQL 算价链；totals_only=true 只回汇总面，千行级项目对账用它）；quotas=定额检索（specialty/keyword 过滤）；quota=单个定额详情（含含量行，需 code）；resources=工料机资源检索（kind/keyword 过滤）；bills=跨项目清单行检索（keyword/specialty 过滤，project_id 可限定项目）"},
  "project_id":{"type":"integer","description":"项目 id（action=items/summary 必填；bills 可选）"},
  "code":{"type":"string","description":"定额编码（action=quota 必填）"},
  "specialty":{"type":"string","description":"定额专业过滤（可选）"},
  "kind":{"type":"string","description":"资源类型过滤（人工/材料/机械等，可选）"},
  "region":{"type":"string","description":"工料机地区过滤（resources 可选，字典值；工料机按地区分行）"},
  "keyword":{"type":"string","description":"检索词（可选）：编码精确命中优先；名称或规格含它即可召回；别名自动展开（砼↔混凝土）；同义说法经本机向量引擎召回（标〈语义〉；引擎未就绪时回执注明、此时只有字面，同义说法可能漏——稍后重试）。无匹配回执会列词面相近候选"},
  "exact":{"type":"boolean","description":"仅字面匹配（配合 keyword，quotas/resources）：名称/规格/编码里含这个词的才召回，不混语义近似；按编码稳定排序，可配合 offset 翻页，回执给字面匹配总数——全量盘点、批量改造前读全库用这个"},
  "limit":{"type":"integer","description":"返回条数上限（默认 50，上限 200；回执给总数与是否还有更多）"},
  "offset":{"type":"integer","description":"翻页起点（quotas/resources 的列表模式、以及 exact=true 的字面匹配生效）：跳过前 N 条再取；回执「还有更多」时按提示的 offset 续读，翻到 hasMore 消失即拿全量"},
  "totals_only":{"type":"boolean","description":"仅 action=summary：紧凑模式——只回项目汇总（直接费/人材机/取费链/含税合计与控制价占比）、分部小计、快照对账结论与现算警告，不带逐行明细（千行级项目单次回执从百 KB 降到几 KB）；逐行明细用 action=items 或不带本参数的 summary"}
}
}`)
}

// Execute 执行只读查询（与 V4 Execute 逐字一致，仅换 store/searcher 取值）。
func (t *Tool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Action    string `json:"action"`
		ProjectID int64  `json:"project_id"`
		Code      string `json:"code"`
		Specialty string `json:"specialty"`
		Kind      string `json:"kind"`
		Region    string `json:"region"`
		Keyword   string `json:"keyword"`
		Exact     bool   `json:"exact"`
		Limit     int    `json:"limit"`
		Offset    int    `json:"offset"`
		TotalsOnly bool `json:"totals_only"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("cost_project 参数解析失败: %w", err)
	}
	// limit 钳位到 [1, 200]（2026-11-26 造价反馈，百锦路 #4）：此前 limit>200 或
	// ≤0 一律回落 50——模型照文档给 300 反而只拿到 50 条，截断得毫无提示。
	if p.Limit <= 0 {
		p.Limit = 50
	}
	if p.Limit > 200 {
		p.Limit = 200
	}
	if p.Offset < 0 {
		p.Offset = 0
	}
	s := t.store
	if !s.Available() {
		return "", fmt.Errorf("工料机造价库不可用（Hephaestus.db 未就绪）")
	}
	switch p.Action {
	case "projects":
		projects, err := s.BillProjects()
		if err != nil {
			return "", err
		}
		if len(projects) == 0 {
			// 库空提示（2026-12-01 025B 实测：库清空后这里回「暂无项目」，模型仍按
			// 「上次项目在库」的惯性推进，直到用户插话才转向重编定额体系）。
			if n, e := s.CountQuotas(""); e == nil && n == 0 {
				return "造价库暂无测算项目（定额 0 条——**库是空的**）。若是清库后重编：开工前先与用户对齐重建口径——清单来源（投标清单还是自拟）、定额标准（按规范重新编制定额体系，还是只沿用 / 只归章）、价格口径（金额沿用历史定案，还是按新含量重新测算），再动手；新做测算在测算样表上编（cost-estimate 技能）。只是要建项目，用 cost_project_apply action=create_project。", nil
			}
			return "造价库暂无测算项目。用 cost_project_apply action=create_project 建项目开始测算。", nil
		}
		var b strings.Builder
		fmt.Fprintf(&b, "测算项目 %d 个：\n", len(projects))
		for _, pr := range projects {
			fmt.Fprintf(&b, "- #%d %s（清单 %d 行，封面地点=%s 计价=%s 控制价=%.2f%s）\n", pr.ID, pr.Name, pr.ItemCount, pr.Location, pr.Pricing, pr.ControlPrice,
				clProjectScope(pr.Specialty, pr.Region, pr.PricePeriod))
		}
		return b.String(), nil
	case "items":
		if p.ProjectID <= 0 {
			return "", fmt.Errorf("action=items 需要 project_id（先用 action=projects 列项目）")
		}
		items, err := s.BillItems(p.ProjectID)
		if err != nil {
			return "", err
		}
		if len(items) == 0 {
			// 与 summary / cost_audit 同口径：项目不存在先报不存在，别让「id 写错」
			// 看着像「项目是空的」（2026-12-27 造价场自测 fbmy5gvyhi-0）。
			if ok, err2 := t.projectExists(p.ProjectID); err2 == nil && !ok {
				return "", fmt.Errorf("项目 #%d 不存在（cost_project action=projects 可查）", p.ProjectID)
			}
			return "该项目暂无清单行。用 cost_project_apply action=save_items 编制清单。", nil
		}
		var b strings.Builder
		fmt.Fprintf(&b, "项目 #%d 清单 %d 行（合价由库按当前价现算，此处不显示）：\n", p.ProjectID, len(items))
		for _, it := range items {
			quotas := strings.Join(it.QuotaCodes, "+")
			if it.QuotaCode != "" && !strings.Contains(quotas, it.QuotaCode) {
				quotas = it.QuotaCode + (func() string {
					if quotas != "" {
						return "+" + quotas
					}
					return ""
				}())
			}
			// 行尾带数字 id（2026-11-26 造价反馈，旺平 #6）：classify.bills / delete_items
			// / borrow_quota 的 item_ids 都要它，契约写着「items 可查」而此处不打印。
			line := fmt.Sprintf("- [%s] %s（%s）量=%g id=%d", it.Code, it.Title, it.Unit, it.Quantity, it.ID)
			if it.StdCode != "" {
				line += " 标准项=" + it.StdCode
			}
			if it.MeasureCode != "" {
				line += " 计量=" + it.MeasureCode
				if it.MeasureBorrowed {
					line += "(借用)"
				}
			} else {
				line += " 计量=待补"
			}
			if sp := strings.TrimSpace(it.Specialty); sp != "" {
				line += " 专业=" + sp
			}
			// 特征随行回显（2026-12-30）：特征参与检索、套定额时也是判断工况的依据，
			// 只在列表里带截断文本；完整原文在 xlsx 与面板详情弹窗。
			if f := strings.TrimSpace(it.Feature); f != "" {
				line += " 特征=" + strutil.TruncateRunesEllipsis(f, clItemFeatureCap)
			}
			if quotas != "" {
				line += fmt.Sprintf(" 定额=%s", quotas)
			}
			if it.PriceOverride > 0 {
				line += fmt.Sprintf(" 手填价=%.2f", it.PriceOverride)
			}
			if it.ListPrice > 0 {
				line += fmt.Sprintf(" 导入快照=%.2f", it.ListPrice)
			}
			b.WriteString(line + "\n")
		}
		return b.String(), nil
	case "summary":
		if p.ProjectID <= 0 {
			return "", fmt.Errorf("action=summary 需要 project_id（先用 action=projects 列项目）")
		}
		return t.runSummary(p.ProjectID, p.TotalsOnly)
	case "quotas":
		// 多取一条判断「还有更多」；列表模式（无检索词）另给总数，offset 翻页续读
		// （2026-11-27 复盘 P2/P15：列表可分页自证穷尽，不必前缀扫描）。
		// exact=true（2026-11-27 AI 反馈 #8）：只认字面匹配——检索层把全部匹配排好
		// 交回，这里按 offset 切片，回执给匹配总数。
		exact := clExactOn(p.Exact, p.Keyword)
		vec := &vecArm{}
		hits, err := t.searcher.Quotas(workcost.WithVecNote(ctx, vec.note), workcost.SearchQuery{Text: p.Keyword, Specialty: p.Specialty, Exact: exact, Limit: p.Limit + 1, Offset: p.Offset})
		if err != nil {
			return "", err
		}
		var total int
		hits, total = clExactPage(hits, exact, p.Offset)
		hasMore := len(hits) > p.Limit
		if hasMore {
			hits = hits[:p.Limit]
		}
		quotas := make([]workcost.Quota, len(hits))
		for i, h := range hits {
			quotas[i] = h.Item
		}
		if len(quotas) == 0 {
			if exact && total > 0 {
				return fmt.Sprintf("字面匹配共 %d 条，offset=%d 已到末尾。", total, p.Offset), nil
			}
			if n, e := s.CountQuotas(""); e == nil && n == 0 {
				// 库空提示（2026-12-01 025B）：清库后定额体系要按规范重新编制，别沿用
				// 旧编码与旧含量硬套。
				return "定额库无匹配——**库是空的**（库内定额 0 条）。清库后重编：定额体系按规范重新编制（先读 cost-estimate 技能「清单 / 定额 / 工料机」一节与编定额自查清单），并与用户对齐口径（重新编制，还是从别处沿用；价格从哪来）；本专业没有的，可用 cost_library borrow_quota 以外专业同类定额为底生成。", nil
			}
			var nb strings.Builder
			fmt.Fprintf(&nb, "定额库无匹配（specialty=%q keyword=%q exact=%t offset=%d）。%s换叫法再搜（如「降水井成井」改搜「成井」）；确认库里没有才新建工序定额，可让用户提供定额编码。", p.Specialty, p.Keyword, exact, p.Offset, vec.text())
			if sims := t.similarQuotas(ctx, p.Keyword, p.Specialty); len(sims) > 0 {
				nb.WriteString("\n词面相近的候选（按共同字片计分，是否同一道工序自行判断）：\n")
				for _, q := range sims {
					fmt.Fprintf(&nb, "- [%s] %s（%s，%s）\n", q.Code, q.Title, q.Unit, clDim(q.Specialty, "未标注专业"))
				}
			}
			return nb.String(), nil
		}
		nextOffset := -1
		if hasMore && (p.Keyword == "" || exact) {
			nextOffset = p.Offset + len(quotas)
		}
		// 复用信号（2026-11-30「能复用才是造价数据库的灵魂」）：每条定额被几个项目
		// 用过。原来印的「引用 N 次」只数主定额列、数的是清单行数，看不出复用。
		use, _ := s.QuotaProjectUse()
		var b strings.Builder
		fmt.Fprintf(&b, "定额 %d 条%s%s:\n", len(quotas),
			clScale(t.listTotal(p.Keyword == "" && !exact, func() (int, error) { return s.CountQuotas(p.Specialty) }), total, exact, p.Offset, len(quotas), hasMore, nextOffset), clViaNote(hits))
		for i, q := range quotas {
			// 列表是轻量查询、不带含量行：此前照样打印「含量行 N」，N 恒为 0，
			// 模型误以为导入失败而重复补录（2026-11-26 造价反馈，旺平 #6）。
			fmt.Fprintf(&b, "- [%s] %s（%s，%s，%d 个项目在用）%s\n", q.Code, q.Title, q.Unit, clDim(q.Specialty, "未标注专业"), use[q.Code], clViaMark(hits[i].Via))
		}
		b.WriteString("含量行用 action=quota 看单条详情（列表不带含量行）。\n")
		if strings.TrimSpace(p.Specialty) == "" {
			b.WriteString("清单套定额同专业优先：带上 specialty 只看本专业的定额；本专业没有匹配的，再用 cost_library borrow_quota 借鉴生成。\n")
		}
		return b.String(), nil
	case "quota":
		if strings.TrimSpace(p.Code) == "" {
			return "", fmt.Errorf("action=quota 需要 code")
		}
		q, err := s.GetQuota(p.Code)
		if err != nil {
			return "", err
		}
		var b strings.Builder
		// 详情回显头字段全貌（2026-11-27 复盘 P1：详情不回显分部/分类/地区，「未给
		// 字段不动」的更新语义没法照抄原值，import_add 一不带就整行覆盖清空）。
		fmt.Fprintf(&b, "定额 [%s] %s（%s，专业=%s，分部=%s，分类=%s，地区=%s，期=%s）：\n", q.Code, q.Title, q.Unit,
			clDim(q.Specialty, "未标注"), clDim(q.Chapter, "未标注"), clDim(q.CategoryPath, "未归类"), clDim(q.Region, "未标注"), clDim(q.PriceDate, "无"))
		// note/source 补显（fbmy9b5jij-0）：只读详情此前不带这两个文本字段，
		// 「未给字段不动」的更新语义没法核验定额备注与来源。
		if strings.TrimSpace(q.Note) != "" {
			fmt.Fprintf(&b, "备注=%s\n", q.Note)
		}
		if strings.TrimSpace(q.Source) != "" {
			fmt.Fprintf(&b, "来源=%s\n", q.Source)
		}
		for _, it := range q.Items {
			fmt.Fprintf(&b, "- %s %s（%s）含量=%g 损耗=%g%%\n", it.ResourceCode, it.Title, it.Unit, it.Quantity, it.LossRate*100)
		}
		return b.String(), nil
	case "resources":
		exact := clExactOn(p.Exact, p.Keyword)
		vec := &vecArm{}
		hits, err := t.searcher.Resources(workcost.WithVecNote(ctx, vec.note), workcost.SearchQuery{Text: p.Keyword, Kind: p.Kind, Region: p.Region, Exact: exact, Limit: p.Limit + 1, Offset: p.Offset})
		if err != nil {
			return "", err
		}
		var total int
		hits, total = clExactPage(hits, exact, p.Offset)
		hasMore := len(hits) > p.Limit
		if hasMore {
			hits = hits[:p.Limit]
		}
		resources := make([]workcost.Resource, len(hits))
		for i, h := range hits {
			resources[i] = h.Item
		}
		if len(resources) == 0 {
			if exact && total > 0 {
				return fmt.Sprintf("字面匹配共 %d 条，offset=%d 已到末尾。", total, p.Offset), nil
			}
			var nb strings.Builder
			fmt.Fprintf(&nb, "工料机库无匹配（kind=%q region=%q keyword=%q exact=%t offset=%d）。%s换叫法再搜。", p.Kind, p.Region, p.Keyword, exact, p.Offset, vec.text())
			if sims := t.similarResources(ctx, p.Keyword, p.Kind, p.Region); len(sims) > 0 {
				nb.WriteString("\n词面相近的候选：\n")
				for _, r := range sims {
					line := fmt.Sprintf("- [%s] %s %s（%s，现行价=%.2f）", r.Code, r.Kind, r.Title, r.Unit, r.CurrentPrice)
					if sp := strings.TrimSpace(r.Spec); sp != "" {
						line += " 规格=" + strutil.TruncateRunesEllipsis(sp, clResourceSpecCap)
					}
					nb.WriteString(line + "\n")
				}
			}
			return nb.String(), nil
		}
		nextOffset := -1
		if hasMore && (p.Keyword == "" || exact) {
			nextOffset = p.Offset + len(resources)
		}
		var b strings.Builder
		fmt.Fprintf(&b, "资源 %d 条%s%s：\n", len(resources),
			clScale(t.listTotal(p.Keyword == "" && !exact, func() (int, error) { return s.CountResources(p.Kind, p.Region) }), total, exact, p.Offset, len(resources), hasMore, nextOffset), clViaNote(hits))
		for i, r := range resources {
			// id=数字主键（铜陵反馈 #18：dedupe 的 keep_id/merge_ids 只吃数字 id，
			// 只读口不给 id 时消歧链路当场卡死）。分类随详情口径回显（2026-11-27 复盘 P1）。
			// 规格随行回显（2026-12-30）：同标题不同规格在库里常见（真库「ALC隔墙板安装」
			// 7 种规格）——规格参与检索但回执不带时，同名行长得一样只能靠编码猜。
			line := fmt.Sprintf("- [%s] %s %s（%s，现行价=%.2f，地区=%s，期=%s，分类=%s，id=%d）", r.Code, r.Kind, r.Title, r.Unit, r.CurrentPrice,
				clDim(r.Region, "未标注"), clDim(r.PriceDate, "无"), clDim(r.CategoryPath, "未归类"), r.ID)
			if sp := strings.TrimSpace(r.Spec); sp != "" {
				line += " 规格=" + strutil.TruncateRunesEllipsis(sp, clResourceSpecCap)
			}
			b.WriteString(line + clViaMark(hits[i].Via) + "\n")
		}
		if p.Region == "" && p.Keyword == "" {
			b.WriteString("同一种工料机按地区分行（每地区一行）：只看某地区带 region；查同身份各地区的行用 keyword=名称、不带 region。\n")
		}
		return b.String(), nil
	case "bills":
		// 跨项目清单行检索：找某个清单项在哪些项目里出现过、按名称 / 项目特征找清单项。
		vec := &vecArm{}
		hits, err := t.searcher.BillItems(workcost.WithVecNote(ctx, vec.note), workcost.SearchQuery{
			Text: p.Keyword, Specialty: p.Specialty, ProjectID: p.ProjectID, Limit: p.Limit + 1,
		})
		if err != nil {
			return "", err
		}
		hasMore := len(hits) > p.Limit
		if hasMore {
			hits = hits[:p.Limit]
		}
		if len(hits) == 0 {
			return fmt.Sprintf("清单库无匹配（specialty=%q keyword=%q project_id=%d）%s。换几个叫法再搜；没有招标清单时用 cost_library action=bill_template name=清单名称 取库内同类清单的拆解模板；确认库里没有就按业主计量口径自拟。", p.Specialty, p.Keyword, p.ProjectID, vec.gap()), nil
		}
		// 标准清单项（2026-11-30）：各项目里项目编码 / 单位写法不同的同一个清单项归到一处，
		// 这里印它的码与「多少个项目有这个清单项」——复用信号，也是取拆解模板的钥匙。
		ids := make([]int64, 0, len(hits))
		for _, h := range hits {
			ids = append(ids, h.Item.ID)
		}
		stdOfItem, _ := s.BillStdByItems(ids)
		stdIdx, _ := s.BillStdIndex()
		var b strings.Builder
		fmt.Fprintf(&b, "清单行 %d 条（跨项目检索%s）%s：\n", len(hits),
			clListScale(-1, len(hits), hasMore, -1), clViaNote(hits))
		for _, h := range hits {
			it := h.Item
			line := fmt.Sprintf("- 项目 #%d [%s] %s（%s）", it.ProjectID, it.Code, it.Title, it.Unit)
			if it.MeasureCode != "" {
				line += " 计量=" + it.MeasureCode
			}
			if sp := strings.TrimSpace(it.Specialty); sp != "" {
				line += " 专业=" + sp
			}
			if len(it.QuotaCodes) > 0 {
				line += " 定额=" + strings.Join(it.QuotaCodes, "+")
			}
			// 特征随行回显（2026-12-30）：跨项目检索按特征也能命中（关键词 LIKE + 向量
			// 文档「项目特征：」段），命中后却看不到特征原文，没法判断是不是本项目工况。
			if f := strings.TrimSpace(it.Feature); f != "" {
				line += " 特征=" + strutil.TruncateRunesEllipsis(f, clBillFeatureCap)
			}
			if r := stdIdx[stdOfItem[it.ID]]; r != nil {
				line += fmt.Sprintf("｜标准清单项 %s（%d 个项目有此清单项；拆解模板 cost_library action=bill_template name=%s）", r.StdCode, r.Projects, r.StdCode)
			}
			b.WriteString(line + clViaMark(h.Via) + "\n")
		}
		return b.String(), nil
	default:
		return "", fmt.Errorf("未知 action %q（projects/items/quotas/quota/resources/bills）", p.Action)
	}
}

// listTotal 列表模式（无检索词）给总数；关键词检索不数总数（返回 -1=未知）。
// 数总数失败不拦列表，按未知处理。
func (t *Tool) listTotal(listMode bool, count func() (int, error)) int {
	if !listMode {
		return -1
	}
	n, err := count()
	if err != nil {
		return -1
	}
	return n
}

// clListScale 列表回执头部的规模说明（2026-11-26 造价反馈，百锦路 #4：只给
// 「N 条（限 M）」不给总数，模型不知道是搜全了还是被截断，只能一轮轮换词猜）。
// total<0=总数未知；hasMore=本次没列全；nextOffset>=0 时给翻页续读参数（2026-11-27
// 复盘 P2：无翻页只能前缀穷举，子代理 40+ 轮扫描仍漏 1 条）。
func clListScale(total, shown int, hasMore bool, nextOffset int) string {
	more := "提高 limit（上限 200）或加过滤条件缩小范围"
	if nextOffset >= 0 {
		more = fmt.Sprintf("offset=%d 续读下页，或加过滤条件缩小范围", nextOffset)
	}
	switch {
	case hasMore && total >= 0:
		return fmt.Sprintf("（共 %d 条，本次列 %d 条；还有更多——%s）", total, shown, more)
	case hasMore:
		return fmt.Sprintf("（本次列 %d 条；还有更多——%s）", shown, more)
	case total >= 0:
		return fmt.Sprintf("（共 %d 条）", total)
	}
	return ""
}

// clExactOn exact 只在带了检索词时才有意义。
func clExactOn(exact bool, keyword string) bool {
	return exact && strings.TrimSpace(keyword) != ""
}

// clExactPage 仅字面匹配：检索层把全部匹配按编码排好交回，这里按 offset 切片，
// 并把匹配总数带出来（非字面匹配原样返回，总数 -1）。
func clExactPage[T any](hits []workcost.Hit[T], exact bool, offset int) ([]workcost.Hit[T], int) {
	if !exact {
		return hits, -1
	}
	total := len(hits)
	if offset >= len(hits) {
		return nil, total
	}
	return hits[offset:], total
}

// clScale 回执头部的规模说明：列表模式给全库总数（clListScale），字面匹配给匹配
// 总数与本次落在第几条到第几条——全量盘点据此自证穷尽。
func clScale(listTotal, exactTotal int, exact bool, offset, shown int, hasMore bool, nextOffset int) string {
	if !exact {
		return clListScale(listTotal, shown, hasMore, nextOffset)
	}
	s := fmt.Sprintf("（字面匹配共 %d 条，本次第 %d~%d 条", exactTotal, offset+1, offset+shown)
	if hasMore && nextOffset >= 0 {
		s += fmt.Sprintf("；还有更多——offset=%d 续读下页", nextOffset)
	}
	if exactTotal >= workcost.ExactKeywordCap {
		s += fmt.Sprintf("；已达单次上限 %d 条，换更具体的词或加过滤条件", workcost.ExactKeywordCap)
	}
	return s + "）"
}

// clViaNote / clViaMark 检索结果的命中方式标注：〈编码〉= 编码精确命中，〈语义〉= 只有向量路
// 命中的同义说法（2026-12-26 向量 / 精排接线后两种都会出现）。
func clViaNote[T any](hits []workcost.Hit[T]) string {
	code, sem := false, false
	for _, h := range hits {
		switch h.Via {
		case workcost.ViaCode:
			code = true
		case workcost.ViaSemantic:
			sem = true
		}
	}
	switch {
	case code && sem:
		return "（标〈编码〉= 编码精确命中；〈语义〉= 同义说法召回）"
	case code:
		return "（标〈编码〉= 编码精确命中）"
	case sem:
		return "（标〈语义〉= 同义说法召回）"
	}
	return ""
}

// vecArm 这一回检索里向量路的结果（workcost.WithVecNote 的回调收下）。零值 = 没经向量路
// （仅字面匹配、或编码精确命中短路了）。
type vecArm struct {
	seen bool
	code string
}

func (v *vecArm) note(_ string, code string, _ error) { v.seen, v.code = true, code }

// text 无匹配回执里的检索口径说明：向量路用上了 = 「语义也找过」，这时无匹配才是真的没有；
// 没用上 = 说原因，模型据此知道同义说法可能漏在这一回之外，该稍后重试而不是断定库里没有。
func (v *vecArm) text() string {
	switch {
	case !v.seen:
		return "本回是字面匹配。"
	case v.code == workcost.VecOK:
		return "检索=字面匹配+别名展开（砼↔混凝土）+语义召回，同义说法也找过——"
	default:
		return fmt.Sprintf("本回只有字面匹配+别名展开（砼↔混凝土），语义召回没生效（%s）——同义说法可能漏，稍后重试或到模型中心启动向量引擎；", workcost.VecNoteText(v.code))
	}
}

// gap 有结果时只在向量路没生效的情况下补一句括注（用上了不打扰）。
func (v *vecArm) gap() string {
	if !v.seen || v.code == workcost.VecOK {
		return ""
	}
	return fmt.Sprintf("（本回语义召回没生效：%s）", workcost.VecNoteText(v.code))
}

func clViaMark(via string) string {
	switch via {
	case workcost.ViaCode:
		return "〈编码〉"
	case workcost.ViaSemantic:
		return "〈语义〉"
	}
	return ""
}

// clDim 维度值的显示：空值显示占位说明。
func clDim(v, empty string) string {
	if s := strings.TrimSpace(v); s != "" {
		return s
	}
	return empty
}

// clProjectScope 项目口径的回显片段：专业/地区/计价期（一个都没给=空串）。
func clProjectScope(specialty, region, period string) string {
	specialty = strings.TrimSpace(specialty)
	region = strings.TrimSpace(region)
	period = strings.TrimSpace(period)
	if specialty == "" && region == "" && period == "" {
		return ""
	}
	return fmt.Sprintf("｜专业 %s｜地区 %s｜计价期 %s", clDim(specialty, "未标注"), clDim(region, "未标注"), clDim(period, "未标注"))
}

// projectExists 项目 id 在不在库——各读面对「空项目」下结论前先问它，报「项目
// 不存在」的口径只有一份。
func (t *Tool) projectExists(id int64) (bool, error) {
	projects, err := t.store.BillProjects()
	if err != nil {
		return false, err
	}
	for i := range projects {
		if projects[i].ID == id {
			return true, nil
		}
	}
	return false, nil
}

// runSummary 现算汇总口（2026-11-21 造价门实测 4.1：金额是造价的核心产出，
// 此前 items 只给量不给价，模型被迫自建 SQL 四表 join 算价——两条算价链任何
// 口径偏差（损耗率/资源价覆盖/快照回退）都会出两份金额。本口复用库内
// ComposeQuotas 现算链（唯一权威），取费公式与测算样表费用汇总的取费链同源：
// 管理费=直接费×率；利润=(直接费+管理费)×率；规费=直接费×率；税前=四项显式
// 相加；税=税前×率。手填价行人材机归属约定=**整价归材料**（无组价依据时唯一
// 能保持 人+材+机=合价 恒等式的口径，此前靠模型自定——2026-11-21 拍板入文档）。
func (t *Tool) runSummary(projectID int64, totalsOnly bool) (string, error) {
	s := t.store
	if !s.Available() {
		return "", fmt.Errorf("工料机造价库不可用（Hephaestus.db 未就绪）")
	}
	var proj *workcost.BillProject
	projects, err := s.BillProjects()
	if err != nil {
		return "", err
	}
	for i := range projects {
		if projects[i].ID == projectID {
			proj = &projects[i]
			break
		}
	}
	if proj == nil {
		return "", fmt.Errorf("项目 #%d 不存在（cost_project action=projects 可查）", projectID)
	}
	items, err := s.BillItems(projectID)
	if err != nil {
		return "", err
	}
	if len(items) == 0 {
		return "该项目暂无清单行——无汇总可算。用 cost_project_apply action=save_items 编制清单。", nil
	}
	// 定额码收集 → ComposeQuotas 一次批量现算（唯一权威链）。
	codeSet := map[string]bool{}
	var codes []string
	for _, it := range items {
		for _, c := range append([]string{it.QuotaCode}, it.QuotaCodes...) {
			if c = strings.TrimSpace(c); c != "" && !codeSet[c] {
				codeSet[c] = true
				codes = append(codes, c)
			}
		}
	}
	composes, err := s.ComposeQuotas(codes)
	if err != nil {
		return "", fmt.Errorf("现算链失败: %w", err)
	}

	var b strings.Builder
	fmt.Fprintf(&b, "项目 #%d %s 现算汇总（%d 行，口径=库内现算链，人材机综合单价不含管利税）：\n", proj.ID, proj.Name, len(items))
	// 逐行明细走独立缓冲：totals_only=true（fbmy9b5jhj-0）时不并入回执——千行级
	// 项目的逐行拆分曾把单次回执顶到百 KB 触发落盘 spill；紧凑模式只留汇总面。
	rows := &strings.Builder{}
	var direct, sumLabor, sumMaterial, sumMachine, sumOther float64
	unpriced := 0
	warnSeen := map[string]bool{}
	// 分部小计的累加器（按首次出现顺序列出）。
	byDivision := map[string]bool{}
	divAmount, divRows := map[string]float64{}, map[string]int{}
	var divOrder []string
	// 与导入快照不一致的行数与按工程量合计的差额；只差 ±0.01 的另计（舍入位次差）。
	snapDiff, snapDelta, snapTiny := 0, 0.0, 0
	for _, it := range items {
		qty := it.Quantity
		row := fmt.Sprintf("- [%s] %s（%s）量=%g", it.Code, it.Title, it.Unit, qty)
		var links []workcost.BillQuotaLink
		if it.PriceOverride > 0 {
			row += fmt.Sprintf(" 手填价=%.2f", it.PriceOverride)
		} else {
			// 定额挂接（含 1:N 组合）：link.Quantity>0 用定额自身工程量，0=跟随清单量。
			var lerr error
			if links, lerr = s.BillQuotaLinks(it.ID); lerr != nil {
				// 读不到挂接量就按清单量算（下方 ComposeBillItem 的跟随语义），但必须
				// 写明——此前这个错被吞掉，系数行会被静默算错（2026-12-06 审计 AP3-04）。
				row += fmt.Sprintf("（挂接量读取失败，按清单工程量算：%v）", lerr)
			}
		}
		// 算价口径唯一源（2026-12-06 审计 AP3-03）：与 cost_library 导出清单同走
		// workcost.ComposeBillItem——手填价整价归材料、Σ(定额单价×挂接量)、清单
		// 综合单价舍到分（与六表工作簿 =ROUND(综合单价!H<组清单行>,2) 同口径，
		// 2026-11-26 造价反馈百锦路 #6 / 太原 #9）、合价=单价×工程量、三费随合价等比缩放。
		pr := workcost.ComposeBillItem(it, links, composes)
		total, labor, material, machine, other, unit := pr.Total, pr.Labor, pr.Material, pr.Machine, pr.Other, pr.Unit
		for _, w := range pr.Warnings {
			warnSeen[w] = true
		}
		if !pr.Priced {
			unpriced++
			fmt.Fprintf(rows, "%s → 无现算（缺定额挂接/悬空，cost_audit 会点名）\n", row)
			continue
		}
		direct += total
		sumLabor += labor
		sumMaterial += material
		sumMachine += machine
		sumOther += other
		div := strings.TrimSpace(it.Division)
		if div == "" {
			div = "（未分部）"
		}
		if _, seen := byDivision[div]; !seen {
			byDivision[div] = true
			divOrder = append(divOrder, div)
		}
		divAmount[div] += total
		divRows[div]++
		fmt.Fprintf(rows, "%s 综合单价=%.2f 合价=%.2f（人=%.2f 材=%.2f 机=%.2f", row, unit, total, labor, material, machine)
		if other > 0 {
			fmt.Fprintf(rows, " 其他=%.2f", other)
		}
		if d := strings.TrimSpace(it.Division); d != "" {
			fmt.Fprintf(rows, " 分部=%s", d)
		}
		// 与导入快照（原表综合单价）对账（2026-11-26 造价反馈三批：三场都在
		// 「工作簿 ↔ 库现算」的尾差上手工逐行对了几轮）。差到分就逐行点名。
		if it.ListPrice > 0 {
			if diff := unit - it.ListPrice; math.Abs(diff) >= 0.005 {
				snapDiff++
				snapDelta += diff * qty
				if math.Abs(diff) <= 0.011 {
					snapTiny++
				}
				fmt.Fprintf(rows, " 导入快照=%.2f（差 %+.2f）", it.ListPrice, diff)
			}
		}
		rows.WriteString("）\n")
	}
	if !totalsOnly {
		b.WriteString(rows.String())
	} else {
		fmt.Fprintf(&b, "（totals_only 紧凑模式：逐行明细未列——无现算 %d 行未计入合计，明细用 action=items 或不带 totals_only 的 summary）\n", unpriced)
	}
	if unpriced > 0 && !totalsOnly {
		fmt.Fprintf(&b, "（另有 %d 行无现算，未计入合计）\n", unpriced)
	}
	if snapDiff > 0 {
		// 舍入位次差单列（2026-12-01 025B 反馈 #6）：工作簿与库内先舍后乘的次序不同，
		// 综合单价会差 ±0.01——两边链路都对，此前文案「不一致=口径分叉」引得人白排查。
		if snapDiff == snapTiny {
			fmt.Fprintf(&b, "与导入快照（原表综合单价）差 %d 行，每行只差 ±0.01——舍入位次差，正常、不用排查；按工程量合计差 %+.2f 就是 差 × 工程量。\n", snapDiff, snapDelta)
		} else {
			fmt.Fprintf(&b, "与导入快照（原表综合单价）不一致 %d 行（其中 %d 行只差 ±0.01，属舍入位次差、不用查；其余 %d 行要查），按工程量合计差 %+.2f——导入后调过资源价或含量，属正常重算；本该一致却对不上，先查工作簿两层 ROUND（定额行 M、清单 H），再逐行看定额含量。\n",
				snapDiff, snapTiny, snapDiff-snapTiny, snapDelta)
		}
	}
	// 分部小计（2026-11-26 造价反馈，百锦路 #6）：与旧测算对账时按分部看差额，
	// 不必逐行誊录手算。
	if len(divOrder) > 0 {
		fmt.Fprintf(&b, "── 分部小计（人材机直接费）──\n")
		for _, d := range divOrder {
			fmt.Fprintf(&b, "- %s：%.2f（%d 行）\n", d, divAmount[d], divRows[d])
		}
	}
	// 取费链走库内唯一实现 ComposeProjectFees（逐段舍到分、认「利润基数含规费」
	// 开关），与六表导出同源。此前这里手写了一遍公式：不逐段舍到分、也不认
	// 开关——开关打开时 summary 与导出两份利润对不上。
	fees := workcost.ComposeProjectFees(direct, workcost.RateSet{
		ManagementRate: proj.ManagementRate, RegulatoryRate: proj.RegulatoryRate,
		ProfitRate: proj.ProfitRate, TaxRate: proj.TaxRate,
	}, workcost.FeePolicy{ProfitBaseIncludesRegulatory: proj.ProfitIncludesRegulatory}, 0, 0, proj.ControlPrice)
	fmt.Fprintf(&b, "── 项目汇总（费率 管=%g 规=%g 利=%g 税=%g）──\n", proj.ManagementRate, proj.RegulatoryRate, proj.ProfitRate, proj.TaxRate)
	fmt.Fprintf(&b, "人材机直接费=%.2f（人=%.2f 材=%.2f 机=%.2f）\n", fees.DirectFee, sumLabor, sumMaterial, sumMachine)
	fmt.Fprintf(&b, "管理费=%.2f｜利润=%.2f｜规费=%.2f｜税前=%.2f｜增值税=%.2f\n", fees.ManagementFee, fees.ProfitFee, fees.RegulatoryFee, fees.PreTaxTotal, fees.TaxFee)
	fmt.Fprintf(&b, "含税合计=%.2f", fees.Total)
	if proj.ControlPrice > 0 {
		fmt.Fprintf(&b, "（占控制价 %.1f%%）", fees.ControlUtilPct)
	}
	b.WriteString("\n舍入口径：每条定额单价舍到分；清单综合单价=Σ(系数×定额单价) 再舍到分；合价=综合单价×工程量；取费链逐段舍到分——与六表工作簿的 =ROUND(…,2) 同口径，两边应一致（综合单价差 ±0.01 是舍入位次差，正常）。\n")
	b.WriteString("口径：综合单价=人材机口径（不含管利税）；手填价行人材机归属=整价归材料；导出 xlsx 以本链同源公式生成，两边金额应一致——综合单价只差 ±0.01 属舍入位次差；差得更多才是口径分叉，以库内现算为准排查。\n")
	if len(warnSeen) > 0 {
		keys := make([]string, 0, len(warnSeen))
		for w := range warnSeen {
			keys = append(keys, w)
		}
		sort.Strings(keys)
		fmt.Fprintf(&b, "现算警告 %d 条：%s\n", len(keys), strings.Join(keys, "；"))
	}
	return b.String(), nil
}

// ── 无匹配时的相近候选（V5 修订 2026-12-16，025A 实测）──────────────────────
// 此前无匹配只回固定文案，模型只能盲试换词（降水井→成井 靠运气）。这里把检索
// 词切成字片（CJK 双字滑窗 + ASCII 整词），逐片查询取并集，按命中片数排序给
// Top 5——词面相近，不是语义匹配。

const clSimilarLimit = 5

// clQueryTokens 检索词分片：连续 CJK 取相邻双字滑窗（降水井 → 降水/水井），
// ASCII 字母数字整词；结果去重保序。
func clQueryTokens(keyword string) []string {
	kw := strings.ToLower(strings.TrimSpace(keyword))
	if kw == "" {
		return nil
	}
	rs := []rune(kw)
	var toks []string
	seen := map[string]bool{}
	add := func(s string) {
		if s != "" && !seen[s] {
			seen[s] = true
			toks = append(toks, s)
		}
	}
	var ascii []rune
	flush := func() {
		if len(ascii) > 0 {
			add(string(ascii))
			ascii = ascii[:0]
		}
	}
	for i, r := range rs {
		switch {
		case r >= 'a' && r <= 'z' || r >= '0' && r <= '9':
			ascii = append(ascii, r)
		case r >= 0x2E80: // CJK 及以上区段
			flush()
			if i+1 < len(rs) && rs[i+1] >= 0x2E80 {
				add(string([]rune{r, rs[i+1]}))
			} else if i == 0 || rs[i-1] < 0x2E80 {
				add(string(r))
			}
		default:
			flush()
		}
	}
	flush()
	return toks
}

// similarQuotas quotas 无匹配时的词面相近候选（Top 5）。
func (t *Tool) similarQuotas(ctx context.Context, keyword, specialty string) []workcost.Quota {
	toks := clQueryTokens(keyword)
	if len(toks) == 0 || t.searcher == nil {
		return nil
	}
	score := map[string]int{}
	seen := map[string]bool{}
	var order []workcost.Quota
	for _, tok := range toks {
		hits, err := t.searcher.Quotas(ctx, workcost.SearchQuery{Text: tok, Specialty: specialty, Limit: 12})
		if err != nil {
			continue
		}
		for _, h := range hits {
			if seen[h.Item.Code] {
				score[h.Item.Code]++
				continue
			}
			seen[h.Item.Code] = true
			score[h.Item.Code] = 1
			order = append(order, h.Item)
		}
	}
	sort.SliceStable(order, func(i, j int) bool { return score[order[i].Code] > score[order[j].Code] })
	if len(order) > clSimilarLimit {
		order = order[:clSimilarLimit]
	}
	return order
}

// similarResources resources 无匹配时的词面相近候选（Top 5）。
func (t *Tool) similarResources(ctx context.Context, keyword, kind, region string) []workcost.Resource {
	toks := clQueryTokens(keyword)
	if len(toks) == 0 || t.searcher == nil {
		return nil
	}
	score := map[string]int{}
	seen := map[string]bool{}
	var order []workcost.Resource
	for _, tok := range toks {
		hits, err := t.searcher.Resources(ctx, workcost.SearchQuery{Text: tok, Kind: kind, Region: region, Limit: 12})
		if err != nil {
			continue
		}
		for _, h := range hits {
			if seen[h.Item.Code] {
				score[h.Item.Code]++
				continue
			}
			seen[h.Item.Code] = true
			score[h.Item.Code] = 1
			order = append(order, h.Item)
		}
	}
	sort.SliceStable(order, func(i, j int) bool { return score[order[i].Code] > score[order[j].Code] })
	if len(order) > clSimilarLimit {
		order = order[:clSimilarLimit]
	}
	return order
}

// 编译期哨兵：保留 V4 workcostNotFound 语义供 M2.2 写路径移植复用。
var _ = workcostNotFound
