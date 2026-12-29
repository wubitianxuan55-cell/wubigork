package costlib

// office_cost_measure.go — 计量库在造价数据库里（gf_measure_items，2026-11-30 用户定调「计量库
// 放入造价数据库，可查看，也方便检索」「建立计量表，模型使用检索工具进行配合后判断是否使用
// 或新增，所有措施项不能按照清单以项计量，我们是在做成本测算」）。
//
//   - 开库同步：随技能走的国标表 + 补充项目草案（skill.MeasureAll）进库成内置行，表变了才重同步。
//   - cost_library action=measure（只读）：一次给出国标命中、库内补充项目、库内已有同类清单项，
//     由模型判断沿用哪一条还是新增。国标附录 R 的措施项目按「项」，回执直接标出成本测算
//     不按项、给拆法。
//   - cost_library action=measure_add（写，走确认卡）：新增库内补充项目，五样自带。

import (
	"fmt"
	"sort"
	"strings"

	"gaea-sidecar/internal/workcost"
)

const clMeasureUsage = "用法：清单行的名称、计量单位、项目特征按这里写；定额的计量单位跟标准项目的分法走（浇筑 m³、钢筋 t、模板 m²、面层与地坪 m²、土方 m³）；被单位吸收的维度（厚度、高度）写进项目特征，不进名称。措施项目（附录 R）国标按「项」是招投标口径，**成本测算不按项**：拆成可计量的量（m² / m³ / t / m / 台次 / 口 / 点次 / 天），每一项照走「清单 → 定额 → 工料机」；降效类（夜间、冬雨季、特殊地区）按受影响的人工工日、机械台班乘降效系数计。标准里没有的看 M 开头的库内补充项目。"

const clMeasureDecide = "沿用还是新增由你判断：库内已有同类清单项就沿用（名称、单位、特征写法照它，拆解模板用 cost_library action=bill_template name=清单名称 取）；标准、补充项目、库内都没有，就新增——cost_library action=measure_add measure={name, unit, features, rule, work, parent}，按 GB/T 50854-2024 的 4.1.4 五样自带（名称、项目特征、计量单位、工程量计算规则、工作内容），parent 填所拆自的国标措施项目编码。新增的进造价库的计量库，后面的项目 measure 检索得到；清单行写库时把命中的计量项目码填进 measure_code，名称/单位必须与它一致（确属借用才标 measure_borrowed=true）。项目原码 code 只放招标/标书原码；B 开头是生成的标准清单项码，不能回填 code。"

// costLibraryMeasure measure_add 的项目（嵌套对象；字段契约随 measure 回执发放）。
type costLibraryMeasure struct {
	Name     string `json:"name"`
	Unit     string `json:"unit"`
	Features string `json:"features"`
	Rule     string `json:"rule"`
	Work     string `json:"work"`
	Parent   string `json:"parent"`
}

// costMeasureSeeds 随技能走的计量表 → 库里的内置行。
func costMeasureSeeds() []workcost.MeasureItem {
	items, err := MeasureAll()
	if err != nil {
		return nil
	}
	out := make([]workcost.MeasureItem, 0, len(items))
	for _, it := range items {
		out = append(out, workcost.MeasureItem{Code: it.Code, Name: it.Name, Unit: it.Unit, Features: it.Features,
			Rule: it.Rule, Work: it.Work, Appendix: it.Appendix, Source: it.Source, Parent: it.Parent, Builtin: true})
	}
	return out
}

// syncMeasureLibrary 把随技能走的表同步进造价库（指纹没变只是一次读）。
func syncMeasureLibrary(s *workcost.Store) {
	if !s.Available() {
		return
	}
	_ = s.SyncMeasureItems(MeasureRevision(), costMeasureSeeds())
}

// clCommon 两个名称的最长公共子串（按字）；相同长时取先遇到的。只用来给候选排序。
func clCommon(a, b string) string {
	ra, rb := []rune(a), []rune(b)
	if len(ra) == 0 || len(rb) == 0 {
		return ""
	}
	best, bestAt := 0, 0
	prev := make([]int, len(rb)+1)
	cur := make([]int, len(rb)+1)
	for i := 1; i <= len(ra); i++ {
		for j := 1; j <= len(rb); j++ {
			if ra[i-1] == rb[j-1] {
				cur[j] = prev[j-1] + 1
				if cur[j] > best {
					best, bestAt = cur[j], i
				}
			} else {
				cur[j] = 0
			}
		}
		prev, cur = cur, prev
	}
	if best == 0 {
		return ""
	}
	return string(ra[bestAt-best : bestAt])
}

// clNameScore 名称 name 与查询 q 的相近度（0~100）；太不相近返回 ok=false。
func clNameScore(name, nq string) (int, bool) {
	nn := workcost.BillNormTitle(name)
	if nn == "" {
		return 0, false
	}
	common := clCommon(nn, nq)
	if strings.Contains(nq, nn) {
		common = nn
	}
	lc := len([]rune(common))
	if lc < 2 {
		return 0, false
	}
	score := lc * 100 / max(len([]rune(nn)), len([]rune(nq)))
	if score < 34 && !strings.Contains(nq, nn) {
		return 0, false
	}
	return score, true
}

// measure 查计量库：name=名称或叫法。国标与补充项目按相近程度列前 12 条；另列库内已有的
// 同类清单项，供模型判断沿用还是新增。
func (t LibraryTool) measure(s *workcost.Store, p costLibraryArgs) (string, error) {
	q := strings.TrimSpace(p.Name)
	if q == "" {
		// 报错自带骨架：V5 旁车里没有 V4 那个消费 UsageHint 的 loop guard，失败时
		// 模型能看到的只有这句（2026-12-27 造价场自测 fbmy5fdq9y-0）。
		return "", fmt.Errorf("measure 需要 name=项目名称或叫法（如 地坪 / 围挡）。骨架：%s", clActionSkeletons()["measure"])
	}
	syncMeasureLibrary(s)
	items, err := s.MeasureItems("", "", 0)
	if err != nil {
		return "", err
	}
	nq := workcost.BillNormTitle(q)
	type hit struct {
		it    workcost.MeasureItem
		score int
	}
	var hits []hit
	kids := map[string][]workcost.MeasureItem{} // 措施项目编码 → 拆出来的可计量项
	for _, it := range items {
		if sc, ok := clNameScore(it.Name, nq); ok {
			hits = append(hits, hit{it: it, score: sc})
		}
		if it.Parent != "" {
			kids[it.Parent] = append(kids[it.Parent], it)
		}
	}
	sort.SliceStable(hits, func(i, j int) bool {
		if hits[i].score != hits[j].score {
			return hits[i].score > hits[j].score
		}
		return hits[i].it.Code < hits[j].it.Code
	})
	var out strings.Builder
	if len(hits) == 0 {
		fmt.Fprintf(&out, "计量库里没有和「%s」对得上的项目。换几个叫法再查；确认标准里没有，按 GB/T 50854-2024 的 4.1.4 作补充项目（名称、项目特征、计量单位、工程量计算规则、工作内容五样自带）。\n", q)
	} else {
		fmt.Fprintf(&out, "## 计量库：「%s」命中 %d 条", q, len(hits))
		if len(hits) > 12 {
			out.WriteString("（列最相近的 12 条，哪一条是本项目由你判断）")
		}
		out.WriteString("\n\n")
		for i, h := range hits {
			if i >= 12 {
				break
			}
			it := h.it
			tag := it.Source
			if it.Appendix != "" {
				tag += " 附录 " + it.Appendix
			}
			fmt.Fprintf(&out, "- **%s %s**｜%s｜单位 **%s**\n", it.Code, it.Name, tag, it.Unit)
			if it.Features != "" {
				fmt.Fprintf(&out, "  - 项目特征：%s\n", it.Features)
			}
			if it.Rule != "" {
				fmt.Fprintf(&out, "  - %s：%s\n", map[bool]string{true: "依据", false: "工程量计算规则"}[it.Appendix == ""], it.Rule)
			}
			if it.Work != "" {
				fmt.Fprintf(&out, "  - 工作内容：%s\n", it.Work)
			}
			if it.Unit == "项" && it.Appendix != "" {
				out.WriteString("  - **国标按「项」是招投标口径，成本测算不按项**——拆成可计量的量：")
				if ks := kids[it.Code]; len(ks) > 0 {
					parts := make([]string, len(ks))
					for k, c := range ks {
						parts[k] = fmt.Sprintf("%s %s %s", c.Code, c.Name, c.Unit)
					}
					out.WriteString(strings.Join(parts, "、"))
				} else {
					out.WriteString("库里暂无拆法，自行拆成 m² / m³ / t / m / 台班 / 工日 后用 measure_add 新增")
				}
				out.WriteString("\n")
			}
		}
	}
	out.WriteString("\n" + clMeasureUsage + "\n")

	if std, err := s.BillStdIndex(); err == nil && len(std) > 0 {
		type libHit struct {
			ref   *workcost.BillStdRef
			score int
		}
		var lib []libHit
		for _, r := range std {
			if r.Title != "" {
				if sc, ok := clNameScore(r.Title, nq); ok {
					lib = append(lib, libHit{ref: r, score: sc})
				}
			}
		}
		if len(lib) > 0 {
			sort.Slice(lib, func(i, j int) bool {
				if lib[i].score != lib[j].score {
					return lib[i].score > lib[j].score
				}
				if lib[i].ref.Projects != lib[j].ref.Projects {
					return lib[i].ref.Projects > lib[j].ref.Projects
				}
				return lib[i].ref.StdCode < lib[j].ref.StdCode
			})
			fmt.Fprintf(&out, "\n## 库内已有清单项：「%s」相近 %d 条", q, len(lib))
			if len(lib) > 8 {
				out.WriteString("（列最相近的 8 条）")
			}
			out.WriteString("\n\n")
			for i, h := range lib {
				if i >= 8 {
					break
				}
				r := h.ref
				fmt.Fprintf(&out, "- **%s %s**｜%s｜%d 个项目在用、%d 行\n", r.StdCode, r.Title, r.Unit, r.Projects, r.Rows)
			}
		}
	}
	out.WriteString("\n" + clMeasureDecide + "\n")
	return out.String(), nil
}

// measureAdd 新增库内补充项目。measure 单对象或 measures 数组批量（2026-12-16
// 025A 实测：补 7 个计量码要 7 次调用 7 次确认；数组形态一次 confirm 全量落）。
// 先列出库里名称相近的——有就该沿用；按「项」的拒收（成本测算不按项计量）。
func (t LibraryTool) measureAdd(s *workcost.Store, p costLibraryArgs) (string, error) {
	items := p.Measures
	if len(items) == 0 && p.Measure != nil {
		items = []*costLibraryMeasure{p.Measure}
	}
	if len(items) == 0 {
		return "", fmt.Errorf("measure_add 需要 measure{name=项目名称, unit=计量单位, features=项目特征, rule=工程量计算规则, work=工作内容, parent=所拆自的国标措施项目编码}，或 measures=[{…}] 数组批量（一次确认）")
	}
	for i, m := range items {
		if m == nil || strings.TrimSpace(m.Name) == "" || strings.TrimSpace(m.Unit) == "" {
			return "", fmt.Errorf("measures[%d] 缺 name / unit（必填）", i)
		}
		if strings.TrimSpace(m.Unit) == "项" {
			return "", fmt.Errorf("measures[%d]「%s」：成本测算不按项计量——措施项目拆成可计量的量（m² / m³ / t / m / 台班 / 口 / 点次 / 天）再新增", i, strings.TrimSpace(m.Name))
		}
	}
	syncMeasureLibrary(s)
	var out strings.Builder
	out.WriteString(clHead(p.DryRun, "measure_add"))
	// 查重一次载入（fbmy9b5jgl-0）：此前每条一次全表扫描（330 条 × 全库 =
	// 批量慢的主因之一），现在整库读一次、内存里逐条对名。
	all, _ := s.MeasureItems("", "", 0)
	similar := func(name string) []workcost.MeasureItem {
		needle := strings.TrimSpace(name)
		var same []workcost.MeasureItem
		for _, it := range all {
			if strings.Contains(it.Name, needle) {
				same = append(same, it)
				if len(same) >= 4 {
					break
				}
			}
		}
		return same
	}
	n := 0
	var batch []workcost.MeasureItem
	for i, m := range items {
		if same := similar(m.Name); len(same) > 0 {
			fmt.Fprintf(&out, "⚠ measures[%d]：库里已有名称含「%s」的计量项目——先确认不是该沿用那一条：\n", i, strings.TrimSpace(m.Name))
			for _, it := range same {
				fmt.Fprintf(&out, "  - **%s %s**｜%s｜%s\n", it.Code, it.Name, it.Unit, it.Source)
			}
		}
		if p.DryRun {
			fmt.Fprintf(&out, "演练：将新增库内补充项目「%s」%s（项目特征：%s；工程量计算规则：%s；工作内容：%s）\n",
				strings.TrimSpace(m.Name), strings.TrimSpace(m.Unit), m.Features, m.Rule, m.Work)
			continue
		}
		batch = append(batch, workcost.MeasureItem{Name: m.Name, Unit: m.Unit, Features: m.Features,
			Rule: m.Rule, Work: m.Work, Parent: strings.TrimSpace(m.Parent)})
	}
	if !p.DryRun && len(batch) > 0 {
		// 整批单事务（fbmy9b5jgl-0）：任一条失败整批回滚（不留半批状态——
		// 此前超时中断后一半已落库却无回执），码位顺序发放，回执按入参序
		// 逐条给码，中断后照回执即可对账续跑。
		saved, err := s.SaveMeasureItems(batch)
		if err != nil {
			return "", fmt.Errorf("整批未落库（单事务回滚，可原样重发）: %w", err)
		}
		for _, it := range saved {
			n++
			fmt.Fprintf(&out, "已新增计量项目 **%s %s**｜%s｜%s（造价库计量库可查，后面的项目 measure 检索得到）\n",
				it.Code, it.Name, it.Unit, it.Source)
		}
	}
	if len(items) > 1 {
		if p.DryRun {
			fmt.Fprintf(&out, "批量共 %d 条待新增；正式执行去掉 dry_run、带 \"confirm\":true 重发，一次落库。\n", len(items))
		} else {
			fmt.Fprintf(&out, "批量完成：%d/%d 条已新增。\n", n, len(items))
		}
	}
	return out.String(), nil
}
