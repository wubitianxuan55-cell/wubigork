// audit.go — cost_audit 只读确定性机检的旁车移植。
//
// V4 源：C:\AI\wubigrok\internal\app\office_cost_tools.go「cost_audit」段 +
// office_cost_bill_template.go 的 clStdCodeRe + office_cost_quota_history.go 的
// clAppendUnique（2026-12-12 版），逻辑逐字保留，仅重接线 t.a.hubWorkcostStore() →
// t.store。
package costtools

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"gaea-sidecar/internal/workcost"
)

// ── cost_audit：只读确定性机检 ───────────────────────────────────────────

// AuditTool cost_audit（V4 costAuditTool 的旁车形态）。
type AuditTool struct {
	store *workcost.Store
}

// NewAuditTool 构造。
func NewAuditTool(store *workcost.Store) *AuditTool {
	return &AuditTool{store: store}
}

// Name 工具名（MCP 全名 mcp__gaea-cost__cost_audit）。
func (t *AuditTool) Name() string { return "cost_audit" }

// Description 与 V4 保持逐字一致。
func (t *AuditTool) Description() string {
	return "对测算项目跑确定性机检（只读，不改数据）：行级硬检=身份/单位缺失、无计价路径（无定额且无手填价）、定额悬空、资源悬空、计量标准悬空（HardCount>0 必须修复后再交付；资源悬空回执附可改的回存骨架）；信息项不阻塞=费率>1、规格档错配、引用的资源属于别的地区（region_mismatch）、跨项目查漏（只在同专业间比）、清单与定额专业对不上（specialty_gap：清单挂着外专业定额，应先借鉴生成本专业的；code_gap：国标清单编码的专业段与清单专业不一致）、历史清单未关联计量标准、明确借用口径、库级健康扫描。费率≤0 是显式不计取，不报错。"
}

// Schema 入参 JSON Schema（与 V4 逐字一致）。
func (t *AuditTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"required":["project_id"],
"properties":{
  "project_id":{"type":"integer","description":"项目 id（cost_project action=projects 可查）"},
  "health":{"type":"boolean","description":"附带库级健康扫描（默认 false）"}
}
}`)
}

// Execute 与 V4 逐字一致，仅 store 取值换注入。
func (t *AuditTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var p struct {
		ProjectID int64 `json:"project_id"`
		Health    bool  `json:"health"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("cost_audit 参数解析失败: %w", err)
	}
	if p.ProjectID <= 0 {
		return "", fmt.Errorf("需要 project_id")
	}
	s := t.store
	if !s.Available() {
		return "", fmt.Errorf("工料机造价库不可用（Hephaestus.db 未就绪）")
	}
	// 项目封面（费率 info 面）。
	var proj *workcost.BillProject
	projects, err := s.BillProjects()
	if err != nil {
		return "", err
	}
	for i := range projects {
		if projects[i].ID == p.ProjectID {
			proj = &projects[i]
			break
		}
	}
	if proj == nil {
		return "", fmt.Errorf("项目 #%d 不存在（cost_project action=projects 可查）", p.ProjectID)
	}
	items, err := s.BillItems(p.ProjectID)
	if err != nil {
		return "", err
	}

	type auditFinding struct {
		code, detail string
		hard         bool
	}
	findings := []auditFinding{}
	add := func(code, detail string, hard bool) {
		findings = append(findings, auditFinding{code: code, detail: detail, hard: hard})
	}
	// 硬检〇：项目清单 0 行（2026-12-09 反馈 fb1796284335378005200-1）——导入整批
	// 被拒后项目落成空壳，此前 HardCount=0 看着像健康项目。
	if len(items) == 0 {
		add("empty_project", "项目清单 0 行——空壳项目（多半是导入被拒后只剩壳；新建尚未编制清单的项目可暂忽略本项，交付/入库前必须把清单落进来）", true)
	}

	// 硬检一/二：行级字段（终案 Grok-r3 workcost 断言表）。
	quotaCache := map[string]*workcost.Quota{}
	quotaOrder := []string{}              // 定额码出场序（跨地区检查按它遍历，回执稳定）
	reportedDangling := map[string]bool{} // 同一悬空定额码只报一次（QuotaCode 与 QuotaCodes 双挂同码不去重会双报）
	measureItems, err := s.MeasureItems("", "", 0)
	if err != nil {
		return "", fmt.Errorf("计量库读取失败: %w", err)
	}
	measureCodes := map[string]bool{}
	for _, m := range measureItems {
		measureCodes[m.Code] = true
	}
	missingMeasure, borrowedMeasure, legacyB := 0, 0, 0
	for _, it := range items {
		row := fmt.Sprintf("#%d[%s]", it.ID, it.Code)
		if strings.TrimSpace(it.Title) == "" || strings.TrimSpace(it.Unit) == "" {
			add("missing_identity", fmt.Sprintf("%s %s 缺名称或单位", row, it.Title), true)
			continue // 身份缺失行的后续判定无意义
		}
		if it.MeasureCode == "" {
			missingMeasure++
		} else if !measureCodes[it.MeasureCode] {
			add("dangling_measure", fmt.Sprintf("%s %s 关联的计量标准 %s 不在计量库", row, it.Title, it.MeasureCode), true)
		}
		if it.MeasureBorrowed {
			borrowedMeasure++
		}
		if clStdCodeRe.MatchString(strings.ToUpper(strings.TrimSpace(it.Code))) {
			legacyB++
		}
		// 套定额行 PriceOverride==0 是正常现算，不判；负手填价必错。
		if it.Quantity <= 0 {
			add("unpriced_line", fmt.Sprintf("%s %s 工程量=%g 必须>0", row, it.Title, it.Quantity), true)
		} else if it.PriceOverride < 0 {
			add("unpriced_line", fmt.Sprintf("%s %s 手填价=%g 为负", row, it.Title, it.PriceOverride), true)
		} else if it.PriceOverride <= 0 && it.QuotaCode == "" && len(it.QuotaCodes) == 0 {
			add("unpriced_line", fmt.Sprintf("%s %s 既无定额挂接也无手填价", row, it.Title), true)
		}
		// 硬检三：定额悬空（QuotaCodes∪QuotaCode 任一不在定额表）。同码只查
		// 一次（nil 也缓存=不存在已判）；库故障=工具失败抛回，不降级成悬空。
		codes := append([]string{it.QuotaCode}, it.QuotaCodes...)
		for _, c := range codes {
			c = strings.TrimSpace(c)
			if c == "" {
				continue
			}
			if _, cached := quotaCache[c]; !cached {
				got, err := s.GetQuota(c)
				if err != nil && !workcostNotFound(err) {
					return "", fmt.Errorf("定额 %s 校验失败: %w", c, err)
				}
				quotaCache[c] = got
				quotaOrder = append(quotaOrder, c)
			}
			if quotaCache[c] == nil && !reportedDangling[c] {
				reportedDangling[c] = true
				add("dangling_quota", fmt.Sprintf("%s %s 引用定额 %s 不存在", row, it.Title, c), true)
			}
		}
	}
	if missingMeasure > 0 || borrowedMeasure > 0 || legacyB > 0 {
		add("measure_contract", fmt.Sprintf("清单编码契约：%d 行尚未关联计量标准（历史行可保留但新行会被拒收）；%d 行明确借用其他计量项目口径；%d 行项目原码仍是历史 B 标准项码（新写入会被拒）", missingMeasure, borrowedMeasure, legacyB), false)
	}
	// 硬检四：资源悬空——仅本项目已挂定额（且定额存在）的含量行，ResourceCode
	// 非空但资源表查不到。资源缺失时快照价兜底可追溯（QuotaItem.ResourcePrice），
	// 但引用面断裂仍是硬伤。回执附可应用的修法骨架（2026-11-26 造价反馈，百锦路
	// #8：此前只点名，模型得先拼出整组含量行再 save_quota，每条分两次手工修）。
	checkedRes := map[string]bool{}
	missingRes := map[string]bool{}
	danglingByQuota := map[string][]string{} // 定额码 → 悬空的资源码
	var danglingQuotas []string
	for _, it := range items {
		codes := append([]string{it.QuotaCode}, it.QuotaCodes...)
		for _, c := range codes {
			c = strings.TrimSpace(c)
			if c == "" || quotaCache[c] == nil {
				continue
			}
			for _, qi := range quotaCache[c].Items {
				rc := strings.TrimSpace(qi.ResourceCode)
				if rc == "" {
					continue
				}
				if !checkedRes[rc] {
					checkedRes[rc] = true
					if _, err := s.GetResourceByCode(rc); err != nil && workcostNotFound(err) {
						missingRes[rc] = true
					} else if err != nil {
						return "", fmt.Errorf("资源 %s 校验失败: %w", rc, err)
					}
				}
				if !missingRes[rc] {
					continue
				}
				if _, dup := danglingByQuota[c]; !dup || !clHas(danglingByQuota[c], rc) {
					if !dup {
						danglingQuotas = append(danglingQuotas, c)
					}
					danglingByQuota[c] = append(danglingByQuota[c], rc)
				}
			}
		}
	}
	for _, c := range danglingQuotas {
		add("dangling_resource", fmt.Sprintf("定额 %s 含量行引用资源 %s 不存在%s", c, strings.Join(danglingByQuota[c], "、"), clDanglingFix(quotaCache[c], danglingByQuota[c])), true)
	}
	// 跨地区一致性（2026-11-26 造价反馈，百锦路 #8）：定额引用的资源属于别的地区
	// ——价是那个地区的，与本项目口径不符。算价链按编码取价、不看地区，此前只能
	// 靠模型自己的成本经验发现（实测 ALLU 借了铜陵行 2673.30，而本地区口径是 800）。
	// 按项目定额的出场序逐条看，同一资源只报一次。
	type foreignRef struct {
		res    *workcost.Resource
		quotas []string
	}
	foreignOrder := []string{}
	foreign := map[string]*foreignRef{}
	if strings.TrimSpace(proj.Region) != "" {
		for _, c := range quotaOrder {
			q := quotaCache[c]
			if q == nil {
				continue
			}
			for _, qi := range q.Items {
				rc := strings.TrimSpace(qi.ResourceCode)
				if rc == "" || missingRes[rc] {
					continue // 悬空的由硬检点名
				}
				fr, seen := foreign[rc]
				if !seen {
					r, err := s.GetResourceByCode(rc)
					if err != nil {
						if workcostNotFound(err) {
							continue
						}
						return "", fmt.Errorf("资源 %s 校验失败: %w", rc, err)
					}
					if r == nil || strings.TrimSpace(r.Region) == "" || strings.TrimSpace(r.Region) == strings.TrimSpace(proj.Region) {
						continue
					}
					fr = &foreignRef{res: r}
					foreign[rc] = fr
					foreignOrder = append(foreignOrder, rc)
				}
				if !clHas(fr.quotas, c) {
					fr.quotas = append(fr.quotas, c)
				}
			}
		}
	}

	// 规格档错配检（2026-11-21 造价门实测 4.2/六：C60 混凝土被当 C20 用进表，
	// 虚高 1.07 万——title 里的强度档与清单特征档比对是确定性可判的。INFO 级：
	// 暂代（库内无同档，如 C10-C20 代 C20）是合法操作，报警给用户确认而非阻断）。
	for _, it := range items {
		itemGrades := costSpecGrades(it.Title + " " + it.Feature)
		if len(itemGrades) == 0 {
			continue
		}
		quotaGrades := map[string]bool{}
		// gradeSrc 档 → 带这一档的定额 / 资源：回执给路径（要换就换这几行），别让人再
		// 去翻含量行找是哪一条带的档（2026-12-01 025B 反馈 #5）。
		gradeSrc := map[string][]string{}
		for _, c := range append([]string{it.QuotaCode}, it.QuotaCodes...) {
			if c = strings.TrimSpace(c); c == "" || quotaCache[c] == nil {
				continue
			}
			for g := range costSpecGrades(quotaCache[c].Title) {
				quotaGrades[g] = true
				gradeSrc[g] = clAppendUnique(gradeSrc[g], "定额「"+quotaCache[c].Title+"」")
			}
			for _, qi := range quotaCache[c].Items {
				for g := range costSpecGrades(qi.Title + " " + qi.Spec) {
					quotaGrades[g] = true
					gradeSrc[g] = clAppendUnique(gradeSrc[g], strings.TrimSpace(qi.Title+" "+strings.TrimSpace(qi.Spec)))
				}
			}
		}
		if len(quotaGrades) == 0 {
			continue
		}
		match := false
		for g := range itemGrades {
			if quotaGrades[g] {
				match = true
				break
			}
		}
		if !match {
			ig := make([]string, 0, len(itemGrades))
			for g := range itemGrades {
				ig = append(ig, g)
			}
			sort.Strings(ig)
			qg := make([]string, 0, len(quotaGrades))
			for g := range quotaGrades {
				qg = append(qg, g)
			}
			sort.Strings(qg)
			var src []string
			for _, g := range qg {
				for _, s := range gradeSrc[g] {
					src = clAppendUnique(src, s)
				}
			}
			if len(src) > 3 {
				src = append(src[:3:3], "…")
			}
			add("spec_grade_mismatch", fmt.Sprintf("#%d[%s] %s 清单特征档 %v 与定额/资源档 %v 不一致——先分清是哪种：① 真错配：换同档的定额或资源（cost_project action=quotas 搜同档；save_quota 改含量行）；② 投标特征原文与实做不同：在交付说明注明即可，属正常；③ 库内无同档只能暂代：交付说明注明。%v 来自：%s",
				it.ID, it.Code, it.Title, ig, qg, qg, strings.Join(src, "、")), false)
		}
	}

	// 信息项（永不进 HardCount）。
	hardCount := 0
	for _, f := range findings {
		if f.hard {
			hardCount++
		}
	}
	var b strings.Builder
	// 数据指纹（2026-11-21 造价门实测 5.1：同轮改数据后复检，审计结果可能逐字节
	// 相同而被上层「结果同一性去重」折叠成 cached 提示——指纹让新旧结果可分辨；
	// 改费率/改行数必变指纹）。
	// 2026-12-09 补维（反馈 fb1796220944976511800-12）：此前只含行数+四费率，改完
	// 定额挂接复检结果逐字节不变 → 折叠成 cached，提示词又规定「指纹没变不得当
	// 复检通过」，复检通道被自己焊死。挂接条数+码串哈希、定额含量摘要（码|资源|含量
	// 的 FNV-1a 截断）进指纹——挂接/含量一变指纹必变。
	mountN, mountHash := 0, uint64(1469598103934665603)
	for _, it := range items {
		for _, c := range append([]string{it.QuotaCode}, it.QuotaCodes...) {
			if c = strings.TrimSpace(c); c == "" {
				continue
			}
			mountN++
			for _, ch := range []byte(fmt.Sprintf("%d:%s;", it.ID, c)) {
				mountHash = (mountHash ^ uint64(ch)) * 1099511628211
			}
		}
	}
	contentHash := uint64(1469598103934665603)
	for _, c := range quotaOrder {
		q := quotaCache[c]
		if q == nil {
			continue
		}
		for _, qi := range q.Items {
			for _, ch := range []byte(fmt.Sprintf("%s|%s|%.6f;", c, strings.TrimSpace(qi.ResourceCode), qi.Quantity)) {
				contentHash = (contentHash ^ uint64(ch)) * 1099511628211
			}
		}
	}
	fmt.Fprintf(&b, "数据指纹：清单 %d 行｜挂接 %d 条(%04x)｜定额含量摘要(%04x)｜费率 管=%g 规=%g 利=%g 税=%g\n", len(items),
		mountN, uint16(mountHash), uint16(contentHash),
		proj.ManagementRate, proj.RegulatoryRate, proj.ProfitRate, proj.TaxRate)
	fmt.Fprintf(&b, "项目 #%d %s 机检回执：\n硬检 HardCount=%d（必须修复后再交付）\n", proj.ID, proj.Name, hardCount)
	for _, f := range findings {
		tag := "INFO"
		if f.hard {
			tag = "HARD"
		}
		fmt.Fprintf(&b, "- [%s] %s: %s\n", tag, f.code, f.detail)
	}
	infoCount := 0
	// 费率：≤0=显式不计取（无结论不写「异常」）；>1 只 info。
	for _, r := range []struct {
		name string
		v    float64
	}{{"企业管理费", proj.ManagementRate}, {"规费", proj.RegulatoryRate}, {"利润", proj.ProfitRate}, {"增值税", proj.TaxRate}} {
		if r.v > 1 {
			fmt.Fprintf(&b, "- [INFO] rate_over_one: %s 费率 %g>1——库按「倍数」乘算（5 就是 5 倍）；本意若是 5%% 应填 0.05，确认后去 cost_project_apply 改费率\n", r.name, r.v)
			infoCount++
		}
	}
	// 跨地区：被本项目定额引用的、属于别的地区的资源。
	for i, rc := range foreignOrder {
		if i >= 20 {
			fmt.Fprintf(&b, "- [INFO] region_mismatch: …另有 %d 个资源属于别的地区\n", len(foreignOrder)-20)
			infoCount++
			break
		}
		fr := foreign[rc]
		fmt.Fprintf(&b, "- [INFO] region_mismatch: 资源 %s「%s」属「%s」，与项目地区「%s」不同，被本项目定额 %s 引用——价是那个地区的；本地区有同身份的行就换码（cost_project action=resources keyword=名称），没有就 cost_library save_resource 建本地区的行\n",
			rc, fr.res.Title, fr.res.Region, strings.TrimSpace(proj.Region), strings.Join(fr.quotas, "、"))
		infoCount++
	}
	// 跨项目查漏（BillAuditScan 只做 info，永不进 HardCount）。
	if scan, err := s.BillAuditScan(p.ProjectID); err == nil && scan != nil {
		for _, f := range scan.BillGaps {
			fmt.Fprintf(&b, "- [INFO] bill_gap: %s（%s）\n", f.Detail, f.Target)
			infoCount++
		}
		for _, f := range scan.QuotaGaps {
			fmt.Fprintf(&b, "- [INFO] quota_gap: %s（%s）\n", f.Detail, f.Target)
			infoCount++
		}
		// 清单与定额专业对不上（清单套定额同专业优先）：同样一件事各专业各有定额。
		for _, f := range scan.SpecialtyGaps {
			fmt.Fprintf(&b, "- [INFO] %s: %s（%s）\n", f.Kind, f.Detail, f.Target)
			infoCount++
		}
	} else if err != nil {
		fmt.Fprintf(&b, "- [INFO] bill_gap: 跨项目查漏不可用（%v）\n", err)
		infoCount++
	}
	if p.Health {
		if hr, err := s.HealthScan(); err == nil {
			fmt.Fprintf(&b, "- [INFO] health: 库级健康发现 %d 条（零价/悬空引用/重复/编码错位，明细在模型中心工料机页）\n", hr.TotalFindings)
			infoCount++
		} else {
			fmt.Fprintf(&b, "- [INFO] health: 库级健康扫描不可用（%v）\n", err)
			infoCount++
		}
	}
	fmt.Fprintf(&b, "信息项 %d 条（不阻塞）。", infoCount)
	if hardCount == 0 {
		b.WriteString("硬检全绿，可进入交付。")
	} else {
		b.WriteString("存在硬检问题：修复后重新机检，不要带硬伤交付。")
	}
	return b.String(), nil
}

// clHas 报告 s 是否含 v。
func clHas(s []string, v string) bool {
	for _, x := range s {
		if x == v {
			return true
		}
	}
	return false
}

// clDanglingFix 资源悬空的可应用修法（2026-11-26 造价反馈，百锦路 #8）：此前只
// 点名，模型得先把整组含量行拼出来再 save_quota，漏一行就把别的含量行冲掉。
// 给出「整组含量行原样 + 悬空行标出」的骨架，改一个 resource_code 即可回存。
func clDanglingFix(q *workcost.Quota, dangling []string) string {
	if q == nil {
		return ""
	}
	bad := map[string]bool{}
	for _, d := range dangling {
		bad[d] = true
	}
	items := make([]string, 0, len(q.Items))
	for i, it := range q.Items {
		if i >= 12 {
			items = append(items, fmt.Sprintf("…（另有 %d 行，回存时原样带上）", len(q.Items)-12))
			break
		}
		rc := strings.TrimSpace(it.ResourceCode)
		if bad[rc] {
			rc += "←改成在库编码"
		}
		items = append(items, fmt.Sprintf(`{"resource_code":"%s","quantity":%g}`, rc, it.Quantity))
	}
	return fmt.Sprintf("\n    修法二选一：① 资源确实要新建——cost_library action=save_resource 建 %s；② 编码写错——把下面骨架里标「←」的 resource_code 改成在库编码后整组回存（save_quota 的 items 是整组替换，其余行务必原样带上）：\n    {\"action\":\"save_quota\",\"quota\":{\"code\":\"%s\",\"items\":[%s]}}",
		strings.Join(dangling, "、"), q.Code, strings.Join(items, ","))
}

// clAppendUnique 去重追加。
func clAppendUnique(xs []string, s string) []string {
	for _, x := range xs {
		if x == s {
			return xs
		}
	}
	return append(xs, s)
}

// costSpecGrades 抽取文本里的规格强度档（2026-11-21 造价门实测 4.2：C60 充当
// C20 用进表的确定性防线）。覆盖混凝土 C10-C80 与砂浆 M5-M30 两族（其余档位
// 体系（沥青 AC/钢筋 HPB）形态歧义大，不冒充全量识别）；边界锚定防 PC200/
// M046 编号误报。
var costSpecGradeRe = regexp.MustCompile(`(?:^|[^A-Za-z0-9])([CM])(\d{1,3})`)

func costSpecGrades(text string) map[string]bool {
	out := map[string]bool{}
	for _, m := range costSpecGradeRe.FindAllStringSubmatch(text, -1) {
		n, err := strconv.Atoi(m[2])
		if err != nil {
			continue
		}
		switch m[1] {
		case "C":
			if n >= 10 && n <= 80 { // 混凝土强度等级（三位数捕获后域内校验，等价前瞻）
				out["C"+strconv.Itoa(n)] = true
			}
		case "M":
			if n >= 5 && n <= 30 { // 砂浆强度等级
				out["M"+strconv.Itoa(n)] = true
			}
		}
	}
	return out
}

// clStdCodeRe 历史标准清单项 B 码（office_cost_bill_template.go 同款）。
var clStdCodeRe = regexp.MustCompile(`^B[A-Z0-9]{7}$`)
