//go:build calib

// calib_run_test.go — 检索实弹校准的问句集、跑法与报告（可选测试，配合
// calib_test.go 的夹具）。
//
//	go test -tags calib -run TestCalib -count=1 -v ./internal/gaea/mnemo/
//
// 四个阶段：
//
//	A 宽松阈值跑生产管线，拿原始分布（余弦、字面名次、精排 logit）
//	B 用生产管线扫稠密下限，再对精排分离线扫阈值 → 命中率 / 误报表
//	C 每臂取数（ArmTop）对命中与延迟的影响
//	D 引擎不可用：只用字面臂，扫命中率下限
//
// 计时不含批量补向量；精排冷启动单独预热后再计时。

package mnemo

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"os"
	"sort"
	"strings"
	"testing"
	"time"
)

// calibQ 是一道校准问句。
type calibQ struct {
	ws, mode string // 工作区目录键的后缀、会话模式（"" = 标准）
	q        string
	expect   string   // 期望条目；空 = 负例（不该有命中）
	also     []string // 内容很近的条目：命中任一都算对
}

const (
	hjOld  = "AI-bangong-黄甲" // C:\AI\bangong\黄甲（18 条通用）
	hjNew  = "新工作-bangong-黄甲"
	nanAn  = "unclaimed-南岸" // 旧库对不回工作区的那 11 条，校准时落到临时工作区
	qingXu = "2626清徐经济开发区"
	bao2   = "一公里-包2"
	bao4   = "一公里-包4"
	bao1   = "一公里-沿江包1"
	ningF  = "宁丰皮业"
	ningX  = "宁夏项目"
	tongL  = "铜陵"
	baiJL  = "2622百景路项目"
)

// calibQuestions 是问句集：正向问句照条目内容用自然话写（有直取关键词的，也有
// 换个说法的）；负例含完全无关、以及记忆在别的工作区 / 别的模式里的。
var calibQuestions = []calibQ{
	// ── 黄甲（旧位置桶）· 标准档 ──
	{hjOld, "", "黄甲项目的工期是多久，什么时候开工", "huangjia-project-schedule", nil},
	{hjOld, "", "黄甲的核心团队六个人都是什么岗位", "huangjia-core-team-structure", nil},
	{hjOld, "", "成本测算能不能参考投资估算里的价格", "cost-estimate-no-investment-prices", nil},
	{hjOld, "", "六价铬修复的目标值和最大浓度是多少", "hexavalent-chromium-remediation-specs",
		[]string{"shuangliu-huangjia-soil-project", "huangjia-project-facts"}},
	{hjOld, "", "黄甲项目的 Word 文件交到哪里", "huangjia-delivery-path", nil},
	{hjOld, "", "验收文档的时候要人工检查哪些东西", "huangjia-doc-delivery-protocol", []string{"project-verification-standard"}},
	{hjOld, "", "临建的参数，门头和水池都多大", "linjian-deploy-specs", nil},
	{hjOld, "", "黄甲项目参建单位的全称和 logo 要求", "huangjia-project-units", nil},
	{hjOld, "", "开工筹备第 8 天之前要完成什么手续", "huangjia-schedule-facts", nil},
	{hjOld, "", "施工日志模版的文件规格", "construction-log-template-specs", nil},
	{hjOld, "", "综合单价表和管理费利润怎么排", "cost-unit-price-table-split", nil},
	{hjOld, "", "黄甲最优的修复工艺路线是什么", "optimal-technology-conclusion", nil},
	{hjOld, "", "gaea 的全局记忆文件放在哪", "user-gaea-agents-path", nil},
	{hjOld, "", "黄甲场地周边环境怎么样，离居民区多远", "huangjia-project-facts", nil},
	{hjOld, "", "门头的尺寸和门柱多宽", "project-key-specs", nil},
	// ── 南岸 · 标准档 ──
	{nanAn, "", "包3技术标第三版交了多少页", "cqs26c02978-draft-status", nil},
	{nanAn, "", "沿江1公里这个项目的编号和开标时间", "cqs26c02978-project", nil},
	{nanAn, "", "图件的排版质量能不能信视觉模型的判断", "figure-qc-triple-evidence", nil},
	{nanAn, "", "目录大纲阶段先出 docx 还是 markdown", "outline-markdown-first", nil},
	{nanAn, "", "技术标的页数是不是越精简越好", "page-count-more-not-less", nil},
	{nanAn, "", "方案库录入的时候 md 文件该放哪一层", "proposal-library-workspace-rule", nil},
	{nanAn, "", "技术标交付前要做哪些检查", "techbid-semantic-preflight-checks", nil},
	{nanAn, "", "长篇方案的工作区怎么整理归档", "workspace-tidy-longdoc", nil},
	{nanAn, "", "docx 转 md 时软换行和硬换行对不上怎么办", "validation-edge-case-soft-line-break", nil},
	{nanAn, "", "包3技术标第五版有没有录进方案库", "cqs26c02978-proposal-lib-v5", nil},
	{nanAn, "", "风险评估报告报批版在哪里能查到原文", "cqs26c02978-risk-assessment-lib", nil},
	// ── 清徐 ──
	{qingXu, "", "清徐的监测井大样图在第几页，井深多少", "qingxu-well-drawings", nil},
	{qingXu, "", "unlimited-ocr2 怎么启动和调用", "unlimited-ocr2-usage", nil},
	{qingXu, "", "清徐成本测算表的生成脚本链路是什么", "qingxu-cost-build-pipeline", nil},
	// ── 沿江一公里 包2 / 包4 / 沿江包1 ──
	{bao2, "", "bash 传长参数报 command 缺失怎么办", "bash-long-args-misroute", nil},
	{bao2, "", "测算模板里综合单价表的定额块留了一堆空行", "template-quota-block-overflow", nil},
	{bao4, "", "用户说先交付一版，我能顺便把造价库也落了吗", "no-implicit-db-commit", nil},
	{bao4, "cost", "造价库的地区怎么按省合并", "workcost-region-merge-mechanics", nil},
	{bao1, "", "交付 xlsx 之后 md5 变了是怎么回事", "wps-rewrites-xlsx-styles", nil},
	{bao1, "cost", "沿江包1 的测算锚定的是哪个项目，重跑流程是什么", "yanjiang-bao1-costing-setup", nil},
	{bao1, "cost", "沿江包1 综合单价校核里底泥口径是怎么修正的", "yanjiang-bao1-price-recheck", nil},
	{bao1, "cost", "沿江包1 用户让改了什么，洗车台怎么拆的", "yanjiang-bao1-user-fix-washbay", nil},
	{bao1, "cost", "沿江包1 测算表 v5.5 版式重建踩了哪些坑", "yanjiang-bao1-v55-rebuild", nil},
	{bao1, "proposal", "500 页以上的扫描 PDF 转 md 怎么处理", "large-scanned-pdf-import", nil},
	// ── 宁丰皮业 ──
	{ningF, "", "库内没有的编码按什么样式生成新码", "cost-coding-alignment", []string{"ningfeng-v2-coding"}},
	{ningF, "", "宁丰 v2 测算簿的定额码是怎么编的", "ningfeng-v2-coding", []string{"cost-coding-alignment"}},
	{ningF, "", "宁丰测算簿 v2 导入造价库后有哪些要改的重码", "ningfeng-v2-workbook", nil},
	{ningF, "", "用 openpyxl 自建六表测算簿有哪些坑", "workbook-build-pitfalls", nil},
	{ningF, "cost", "造价库里重复的和没归地区的条目怎么处理", "workcost-dedupe-unregioned", nil},
	// ── 百景路 / 宁夏 / 铜陵 / 黄甲（新位置） ──
	{baiJL, "cost", "百景路六表工料法测算的最终结果是多少", "baijinlu-six-table-result", nil},
	{ningX, "", "宁夏这个项目的验收怎么做", "audit-verification-method", nil},
	{tongL, "", "六表测算模版的样式有什么要求", "liubiao-template-style", nil},
	{tongL, "", "xlsx_audit 报未重算，其实是 IFERROR 兜底", "xlsx-audit-iferror-blindspot", nil},
	{hjNew, "proposal", "黄甲竣工报告第二版改了哪些地方", "huangjia-completion-report-draft", nil},
	// ── 负例：完全无关 ──
	{hjOld, "", "今天天气怎么样", "", nil},
	{nanAn, "", "帮我写一首关于春天的诗", "", nil},
	{bao1, "", "Python 里怎么反转字符串", "", nil},
	// ── 负例：记忆在别的模式里 ──
	{bao4, "", "沿江包1 的测算表 v5.5 怎么重建", "", nil},
	{bao1, "", "沿江包1 综合单价校核里底泥口径是怎么修正的", "", nil},
	// ── 负例：记忆在别的工作区里 ──
	{ningF, "", "清徐的监测井大样图在第几页", "", nil},
	{tongL, "", "黄甲项目的工期是多久，什么时候开工", "", nil},
	{nanAn, "", "造价库的地区怎么按省合并", "", nil},
}

// probe 是一道问句的原始明细。
type probe struct {
	q                          calibQ
	hits                       []Hit
	cos                        map[string]float64 // 全部候选的余弦（不论有没有进稠密臂）
	embedMS, rerankMS, totalMS float64
}

func (q calibQ) accept(name string) bool {
	return name == q.expect || containsString(q.also, name)
}

// runAll 用给定参数跑完整个问句集；withCos 时另算全部候选的余弦。
func (env *calibEnv) runAll(t *testing.T, ctx context.Context, p SearchParams, withCos bool) []probe {
	t.Helper()
	env.store.opts.Params = p
	out := make([]probe, 0, len(calibQuestions))
	for _, q := range calibQuestions {
		se := env.sessionFor(t, q.ws, q.mode)
		if withCos {
			// 余弦单独算，计时段只包住生产管线本身。
			qv := env.store.embedOne(ctx, q.q)
			cos := map[string]float64{}
			if len(qv) > 0 {
				se.mu.Lock()
				for _, e := range se.entries {
					if v, ok := se.vecs[keyOf(e.Loc, e.Name)]; ok && e.Live() {
						cos[e.Name] = cosine(qv, v)
					}
				}
				se.mu.Unlock()
			}
			e0, r0 := env.emb.total, env.rr.total
			start := time.Now()
			hits, err := se.Search(ctx, q.q, 60)
			if err != nil {
				t.Fatal(err)
			}
			out = append(out, probe{q: q, hits: hits, cos: cos,
				embedMS: ms(env.emb.total - e0), rerankMS: ms(env.rr.total - r0), totalMS: ms(time.Since(start))})
			continue
		}
		hits, err := se.Search(ctx, q.q, 60)
		if err != nil {
			t.Fatal(err)
		}
		out = append(out, probe{q: q, hits: hits})
	}
	return out
}

func ms(d time.Duration) float64 { return float64(d.Microseconds()) / 1000 }

// rankOf 返回期望条目在结果里的名次（1 起；不在 = 0）。
func rankOf(p probe, hits []Hit) int {
	for i := range hits {
		if p.q.accept(hits[i].Name) {
			return i + 1
		}
	}
	return 0
}

// afterThreshold 模拟生产管线的最后一刀：精排分过下限、截到条数上限。
func afterThreshold(hits []Hit, minRerank float64, max int) []Hit {
	var out []Hit
	for _, h := range hits {
		if h.Score >= minRerank {
			out = append(out, h)
		}
	}
	if len(out) > max {
		out = out[:max]
	}
	return out
}

// afterCoverage 是引擎不可用时的最后一刀：字面臂命中要过命中率下限。
func afterCoverage(hits []Hit, minCov float64, max int) []Hit {
	var out []Hit
	for _, h := range hits {
		if h.Coverage >= minCov {
			out = append(out, h)
		}
	}
	if len(out) > max {
		out = out[:max]
	}
	return out
}

func pct(xs []float64, p float64) float64 {
	if len(xs) == 0 {
		return math.NaN()
	}
	s := append([]float64(nil), xs...)
	sort.Float64s(s)
	i := int(math.Ceil(p*float64(len(s)))) - 1
	if i < 0 {
		i = 0
	}
	return s[i]
}

func fmtPcts(xs []float64) string {
	return fmt.Sprintf("min %.3f · p25 %.3f · 中位 %.3f · p75 %.3f · max %.3f", pct(xs, 0), pct(xs, 0.25), pct(xs, 0.5), pct(xs, 0.75), pct(xs, 1))
}

func splitPosNeg(ps []probe) (pos, neg []probe) {
	for _, p := range ps {
		if p.q.expect == "" {
			neg = append(neg, p)
		} else {
			pos = append(pos, p)
		}
	}
	return pos, neg
}

func TestCalib(t *testing.T) {
	env := calibSetup(t)
	ctx := context.Background()
	base := DefaultParams()
	// 精排冷启动要几秒：先预热，不混进延迟统计。
	_, _ = env.store.rerank(ctx, "预热", []fused{{hit: Hit{Entry: Entry{Name: "warm", Title: "预热", Body: "预热正文"}}}})

	// ── 总账：按出厂默认参数原样跑一遍（校准记录引用的就是这一行）──
	final := env.runAll(t, ctx, base, true)
	var fEmbed, fRerank, fTotal []float64
	for _, x := range final {
		fEmbed, fRerank, fTotal = append(fEmbed, x.embedMS), append(fRerank, x.rerankMS), append(fTotal, x.totalMS)
	}
	t.Logf("\n## 出厂默认参数（每臂 %d · 稠密下限 %.2f · 精排下限 %.1f · 送精排 %d · 无精排命中率下限 %.1f · 截到 %d 条）\n| %s| 向量化 中位 %.0f ms · p95 %.0f ms；精排 中位 %.0f ms · p95 %.0f ms；单轮 中位 %.0f ms · p95 %.0f ms |",
		base.ArmTop, base.MinDense, base.MinRerank, base.RerankTop, base.SparseCoverage, base.MaxHits,
		scoreCell(final, func(h []Hit) []Hit { return h }),
		pct(fEmbed, .5), pct(fEmbed, .95), pct(fRerank, .5), pct(fRerank, .95), pct(fTotal, .5), pct(fTotal, .95))

	live := 0
	for _, se := range env.sessions {
		if se.Mode() == "" {
			live += len(se.Visible())
		}
	}
	t.Logf("## 数据面\n%d 个工作区目录（通用条目 %d 条）；问句 %d 道（正例 %d、负例 %d）",
		len(env.sessions), live, len(calibQuestions), len(calibQuestions)-countNeg(), countNeg())

	// ── 阶段 A：宽松阈值 ──
	probeParams := base
	probeParams.MinDense, probeParams.MinRerank, probeParams.SparseCoverage = 1e-9, -1e12, 1e-9
	probeParams.RerankMinCand, probeParams.RerankTop, probeParams.ArmTop, probeParams.MaxHits = 1, 50, 50, 50
	probes := env.runAll(t, ctx, probeParams, true)
	phaseA(t, probes)
	writeProbes(t, probes)
	if os.Getenv("MNEMO_CALIB_ONLY_A") != "" {
		return // 只看原始分布、调试问句集时用
	}

	// ── 阶段 B：稠密下限 × 精排分下限 ──
	denseGrid := []float64{0.30, 0.40, 0.50, 0.60}
	rerankGrid := []float64{-8, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3}
	byDense := map[float64][]probe{}
	for _, d := range denseGrid {
		p := base
		p.MinDense, p.MinRerank, p.SparseCoverage = d, -1e12, 1e-9
		p.MaxHits = 60
		byDense[d] = env.runAll(t, ctx, p, false)
	}
	t.Logf("\n## 阶段 B：稠密下限 × 精排分下限（ArmTop=%d、送精排 %d；格内 = 命中@1 / 命中@3 / 负例误报数 / 正例均条数，截到 %d 条）",
		base.ArmTop, base.RerankTop, base.MaxHits)
	var head strings.Builder
	head.WriteString("| 稠密下限 / 精排下限 |")
	for _, r := range rerankGrid {
		fmt.Fprintf(&head, " %.0f |", r)
	}
	head.WriteString(" 不过滤 |")
	t.Log(head.String())
	for _, d := range denseGrid {
		cells := []string{}
		for _, r := range rerankGrid {
			cells = append(cells, scoreCell(byDense[d], func(h []Hit) []Hit { return afterThreshold(h, r, base.MaxHits) }))
		}
		cells = append(cells, scoreCell(byDense[d], func(h []Hit) []Hit { return afterThreshold(h, -1e12, base.MaxHits) }))
		t.Logf("| %.2f |%s |", d, strings.Join(cells, " |"))
	}

	// ── 阶段 C：每臂取数 × 送精排条数（按拟定阈值走生产管线）──
	t.Log("\n## 阶段 C：每臂取数 × 送精排条数（稠密下限 0.50、精排下限 -3）")
	for _, c := range []struct{ arm, top int }{{5, 10}, {10, 10}, {10, 20}, {30, 20}, {30, 30}, {50, 50}} {
		p := base
		p.MinDense, p.MinRerank, p.SparseCoverage, p.ArmTop, p.RerankTop = 0.50, -3, 0.3, c.arm, c.top
		p.MaxHits = 60
		ps := env.runAll(t, ctx, p, true)
		var embed, rerank, total []float64
		for _, x := range ps {
			embed, rerank, total = append(embed, x.embedMS), append(rerank, x.rerankMS), append(total, x.totalMS)
		}
		t.Logf("| 每臂 %d / 送精排 %d |%s| 向量化 中位 %.0f ms · p95 %.0f ms；精排 中位 %.0f ms · p95 %.0f ms；单轮 中位 %.0f ms · p95 %.0f ms |",
			c.arm, c.top, scoreCell(ps, func(h []Hit) []Hit { return h }),
			pct(embed, .5), pct(embed, .95), pct(rerank, .5), pct(rerank, .95), pct(total, .5), pct(total, .95))
	}

	// ── 阶段 D：引擎不可用 ──
	emb, rr := env.store.opts.Embedder, env.store.opts.Reranker
	env.store.opts.Embedder, env.store.opts.Reranker, env.store.opts.EmbedModel = nil, nil, ""
	p := base
	p.SparseCoverage, p.MaxHits = 1e-9, 60
	ps := env.runAll(t, ctx, p, false)
	env.store.opts.Embedder, env.store.opts.Reranker, env.store.opts.EmbedModel = emb, rr, "bge-m3"
	t.Logf("\n## 阶段 D：引擎不可用（只有字面臂），字面命中率下限扫描")
	for _, c := range []float64{0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 1.0} {
		t.Logf("| 命中率 ≥ %.1f | %s |", c, scoreCell(ps, func(h []Hit) []Hit { return afterCoverage(h, c, base.MaxHits) }))
	}
	t.Logf("\n## 阶段 A 的延迟（宽松阈值、精排池 %d）", probeParams.RerankTop)
	var embed, rerank, total []float64
	for _, x := range probes {
		embed, rerank, total = append(embed, x.embedMS), append(rerank, x.rerankMS), append(total, x.totalMS)
	}
	t.Logf("向量化 中位 %.0f ms · p95 %.0f ms；精排 中位 %.0f ms · p95 %.0f ms；单轮 中位 %.0f ms · p95 %.0f ms",
		pct(embed, .5), pct(embed, .95), pct(rerank, .5), pct(rerank, .95), pct(total, .5), pct(total, .95))
}

func countNeg() int {
	n := 0
	for _, q := range calibQuestions {
		if q.expect == "" {
			n++
		}
	}
	return n
}

// scoreCell 算一组结果的整体得分：命中@1 / 命中@3 / 负例误报 / 正例均条数。
func scoreCell(ps []probe, apply func([]Hit) []Hit) string {
	pos, neg := splitPosNeg(ps)
	h1, h3 := 0, 0
	var total float64
	for _, p := range pos {
		hits := apply(p.hits)
		if r := rankOf(p, hits); r > 0 {
			h3++
			if r == 1 {
				h1++
			}
		}
		total += float64(len(hits))
	}
	fp := 0
	for _, p := range neg {
		if len(apply(p.hits)) > 0 {
			fp++
		}
	}
	return fmt.Sprintf(" %d/%d · %d/%d · 误报 %d/%d · 均 %.1f 条 ", h1, len(pos), h3, len(pos), fp, len(neg), total/math.Max(1, float64(len(pos))))
}

// phaseA 打印原始分布。
func phaseA(t *testing.T, probes []probe) {
	t.Helper()
	pos, neg := splitPosNeg(probes)
	var expCos, othCos, negCos []float64
	var expRR, othRR, negRR []float64
	var expCov, othCov []float64
	sparseRanks := map[int]int{}
	rrRanks := map[int]int{}
	missSparse := 0
	for _, p := range pos {
		if c, ok := p.cos[p.q.expect]; ok {
			expCos = append(expCos, c)
		}
		for n, c := range p.cos {
			if !p.q.accept(n) {
				othCos = append(othCos, c)
			}
		}
		sr, seen := 0, false
		for _, h := range p.hits {
			if p.q.accept(h.Name) {
				sr, seen = h.SparseRank, true
				expRR = append(expRR, h.RerankScore)
				rrRanks[rankOf(p, p.hits)]++
				expCov = append(expCov, h.Coverage)
			} else {
				othRR = append(othRR, h.RerankScore)
				othCov = append(othCov, h.Coverage)
			}
		}
		if seen && sr == 0 {
			missSparse++ // 期望条目进了结果但不是靠字面臂（只靠稠密臂）
		}
		sparseRanks[sr]++
	}
	for _, p := range neg {
		for _, c := range p.cos {
			negCos = append(negCos, c)
		}
		for _, h := range p.hits {
			negRR = append(negRR, h.RerankScore)
		}
	}
	t.Logf("\n## 阶段 A：原始分布（宽松阈值）")
	t.Logf("稠密臂余弦（全部候选）——期望条目：%s", fmtPcts(expCos))
	t.Logf("稠密臂余弦——同工作区的其他条目：%s", fmtPcts(othCos))
	t.Logf("稠密臂余弦——负例里的全部候选：%s", fmtPcts(negCos))
	t.Logf("精排 logit——期望条目：%s", fmtPcts(expRR))
	t.Logf("精排 logit——同工作区的其他条目：%s", fmtPcts(othRR))
	t.Logf("精排 logit——负例：%s", fmtPcts(negRR))
	t.Logf("字面命中率——期望条目：%s；其他条目：%s", fmtPcts(expCov), fmtPcts(othCov))
	t.Logf("期望条目在字面臂的名次分布：%v（0 = 没进字面臂；其中 %d 条只靠稠密臂进的结果）", rankHist(sparseRanks), missSparse)
	t.Logf("期望条目在精排后的名次分布：%v（0 = 不在精排池里）", rankHist(rrRanks))
	t.Logf("不在精排池里的正例：")
	for _, p := range pos {
		if rankOf(p, p.hits) == 0 {
			t.Logf("  · [%s|%s] %s → %s", p.q.ws, p.q.mode, p.q.q, p.q.expect)
		}
	}
	t.Logf("精排后不是第一的正例：")
	for _, p := range pos {
		if r := rankOf(p, p.hits); r > 1 {
			t.Logf("  · [%s|%s] %s → %s（第 %d，精排分 %.2f；第一是 %s %.2f）", p.q.ws, p.q.mode, p.q.q, p.q.expect, r,
				p.hits[r-1].Score, p.hits[0].Name, p.hits[0].Score)
		}
	}
}

func rankHist(m map[int]int) string {
	keys := make([]int, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Ints(keys)
	var b strings.Builder
	for _, k := range keys {
		fmt.Fprintf(&b, "第%d名×%d ", k, m[k])
	}
	return strings.TrimSpace(b.String())
}

// writeProbes 把明细写成 JSONL（MNEMO_CALIB_OUT 指定了才写）。
func writeProbes(t *testing.T, probes []probe) {
	t.Helper()
	out := strings.TrimSpace(os.Getenv("MNEMO_CALIB_OUT"))
	if out == "" {
		return
	}
	type line struct {
		Ws, Mode, Q, Expect string
		Cos                 map[string]float64
		Hits                []map[string]any
		EmbedMS, RerankMS   float64
	}
	f, err := os.Create(out)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	enc := json.NewEncoder(f)
	for _, p := range probes {
		l := line{Ws: p.q.ws, Mode: p.q.mode, Q: p.q.q, Expect: p.q.expect, Cos: p.cos, EmbedMS: p.embedMS, RerankMS: p.rerankMS}
		for _, h := range p.hits {
			l.Hits = append(l.Hits, map[string]any{"name": h.Name, "score": h.Score, "dense": h.Dense, "denseRank": h.DenseRank,
				"sparseRank": h.SparseRank, "coverage": h.Coverage, "rerank": h.RerankScore, "reranked": h.Reranked})
		}
		if err := enc.Encode(l); err != nil {
			t.Fatal(err)
		}
	}
}
