package mnemo

// search.go — 检索管线（逐轮召回、memory_search 工具、面板搜索共用一条）。
//
//	候选 = 范围内未失效未归档的条目
//	稀疏臂  二元组 token 进 FTS5，按内置 bm25 取前 ArmTop
//	稠密臂  本地 embedding 算查询向量，对候选向量逐个算余弦，过下限的取前 ArmTop
//	融合    RRF（k=60，无权重；Hindsight 同款）
//	精排    候选数够且本地精排可用时，取前 RerankTop 过交叉编码器（文本前拼日期）
//	兜底    没有精排时，只靠字面臂命中的条目要过命中率下限
//
// 本地引擎没起：稠密臂与精排自动跳过，只剩字面匹配，不卡对话。

import (
	"context"
	"log/slog"
	"math"
	"sort"
	"strings"
	"time"
	"unicode/utf8"
)

// SearchParams 是检索管线的全部可调参数。默认值来自 2026-11-29 的实弹校准
// （真实 52 条在用记忆 + 57 道中文问句 × 本地 bge-m3 + bge-reranker-v2-m3；
// 记录见 docs/gaea-mnemo-retrieval-calibration-2026-11.md）。换了向量或精排
// 模型，MinDense / MinRerank 的刻度可能不同，要重新校准。
type SearchParams struct {
	ArmTop         int           // 每臂融合前取前几（Hindsight 融合前按臂截顶）
	RRFK           int           // RRF 常数
	MinDense       float64       // 稠密臂余弦下限：期望条目最低 0.61，负例最高 0.46
	SparseCoverage float64       // 无精排时字面命中率下限：0.2 全中，0.3 漏一道但条数少三成
	RerankMinCand  int           // 候选数达到才送精排（真实工作区多数只有一两条，设 5 等于关掉精排）
	RerankTop      int           // 送精排的候选数
	MinRerank      float64       // 精排分下限：bge-reranker-v2-m3 的原始 logit，0 = 五五开；期望条目最低 1.6，负例最高 -5.45
	MaxHits        int           // 最多返回几条
	EmbedTimeout   time.Duration // 查询向量化的时限
	RerankTimeout  time.Duration // 精排的时限
	RecallBudget   int           // 逐轮召回块预算（rune）
	RecallEntryCap int           // 召回行单条正文上限（rune）
}

// DefaultParams 返回检索管线的默认参数（刻度按 bge-reranker-v2-m3 的原始 logit）。
func DefaultParams() SearchParams {
	return SearchParams{
		ArmTop:         10,
		RRFK:           60,
		MinDense:       0.50,
		SparseCoverage: 0.3,
		RerankMinCand:  1,
		RerankTop:      10,
		MinRerank:      0,
		MaxHits:        5,
		EmbedTimeout:   1500 * time.Millisecond,
		RerankTimeout:  2500 * time.Millisecond,
		RecallBudget:   1000,
		RecallEntryCap: 400,
	}
}

// withDefaults 用默认值补零值字段，并把越界值夹回合理区间。MinRerank 的默认值
// 本身是 0，所以它只认「恰好为 0」当未设置（想要 0 就别填）。
func (p SearchParams) withDefaults() SearchParams {
	d := DefaultParams()
	if p.ArmTop <= 0 {
		p.ArmTop = d.ArmTop
	}
	if p.ArmTop > 200 {
		p.ArmTop = 200
	}
	if p.RRFK <= 0 {
		p.RRFK = d.RRFK
	}
	if p.MinDense <= 0 {
		p.MinDense = d.MinDense
	}
	if p.SparseCoverage <= 0 {
		p.SparseCoverage = d.SparseCoverage
	}
	if p.RerankMinCand <= 0 {
		p.RerankMinCand = d.RerankMinCand
	}
	if p.RerankTop <= 0 {
		p.RerankTop = d.RerankTop
	}
	if p.MinRerank == 0 {
		p.MinRerank = d.MinRerank
	}
	if p.MaxHits <= 0 {
		p.MaxHits = d.MaxHits
	}
	if p.EmbedTimeout <= 0 {
		p.EmbedTimeout = d.EmbedTimeout
	}
	if p.RerankTimeout <= 0 {
		p.RerankTimeout = d.RerankTimeout
	}
	if p.RecallBudget <= 0 {
		p.RecallBudget = d.RecallBudget
	}
	if p.RecallEntryCap <= 0 {
		p.RecallEntryCap = d.RecallEntryCap
	}
	return p
}

// Hit 是一次检索的命中。
type Hit struct {
	Entry
	Score       float64 // 送了精排 = 精排分；否则 = RRF 融合分
	Dense       float64 // 稠密臂余弦（未入臂为 0）
	DenseRank   int     // 在稠密臂的名次（0 = 未入臂）
	SparseRank  int     // 在稀疏臂的名次（0 = 未入臂）
	Coverage    float64 // 字面命中率：查询 token 有多大比例出现在条目里
	RerankScore float64
	Reranked    bool // 本次结果是否经过精排
}

// rankScope 是一次检索的取数面：一个板块、若干归属目录、候选条目与它们的向量。
type rankScope struct {
	board string
	dirs  []string
	cands []Entry // 范围内未失效未归档的条目
	vecs  map[LocName][]float32
}

// liveCands 从取数范围读出候选条目（按 Filter 过滤后只留在用的）。
func (s *Store) liveCands(f Filter) ([]Entry, error) {
	all, err := s.List(f)
	if err != nil {
		return nil, err
	}
	out := make([]Entry, 0, len(all))
	for i := range all {
		if all[i].Live() {
			out = append(out, all[i])
		}
	}
	return out, nil
}

// vectorsFor 读出若干归属目录里候选条目的向量。索引打不开就返回空（只走字面臂）。
func (s *Store) vectorsFor(cands []Entry) map[LocName][]float32 {
	out := map[LocName][]float32{}
	ix, err := s.ix()
	if err != nil {
		return out
	}
	done := map[Loc]bool{}
	for i := range cands {
		l := cands[i].Loc
		if done[l] {
			continue
		}
		done[l] = true
		vs, err := ix.vectors(l)
		if err != nil {
			continue
		}
		for name, v := range vs {
			out[keyOf(l, name)] = v
		}
	}
	return out
}

// Search 在取数范围内做混合检索，最多返回 n 条（n ≤ 0 取默认上限）。
func (s *Store) Search(ctx context.Context, f Filter, query string, n int) ([]Hit, error) {
	locs, err := s.filterLocs(f)
	if err != nil {
		return nil, err
	}
	cands, err := s.liveCands(f)
	if err != nil {
		return nil, err
	}
	if len(cands) == 0 {
		return nil, nil
	}
	vecs := s.vectorsFor(cands)
	var all []Hit
	for _, board := range Boards() {
		var sc rankScope
		sc.board = board
		for _, l := range locs {
			if l.Board == board {
				sc.dirs = append(sc.dirs, l.Dir)
			}
		}
		for i := range cands {
			if cands[i].Loc.Board == board {
				sc.cands = append(sc.cands, cands[i])
			}
		}
		if len(sc.cands) == 0 {
			continue
		}
		sc.vecs = vecs
		hits, err := s.rank(ctx, sc, query)
		if err != nil {
			return nil, err
		}
		all = append(all, hits...)
	}
	if len(all) > 1 {
		sort.SliceStable(all, func(i, j int) bool { return all[i].Score > all[j].Score })
	}
	if n <= 0 || n > s.opts.Params.MaxHits {
		n = s.opts.Params.MaxHits
	}
	if len(all) > n {
		all = all[:n]
	}
	return all, nil
}

// rank 跑一遍检索管线。
func (s *Store) rank(ctx context.Context, sc rankScope, query string) ([]Hit, error) {
	p := s.opts.Params
	qtokens := distinctTokens(Tokenize(query))
	idxOf := make(map[LocName]int, len(sc.cands))
	for i := range sc.cands {
		idxOf[keyOf(sc.cands[i].Loc, sc.cands[i].Name)] = i
	}

	// ── 稀疏臂：FTS5 bm25。多取一些——失效、归档与模式外的行在本层滤掉。
	var sparseOrder []LocName
	if ix, err := s.ix(); err == nil && len(qtokens) > 0 && len(sc.dirs) > 0 {
		hits, err := ix.sparse(sc.board, sc.dirs, qtokens, p.ArmTop*4)
		if err != nil {
			slog.Warn("mnemo: 稀疏臂查询失败，只走稠密臂", "error", err)
		}
		seen := make(map[LocName]bool, len(hits))
		for _, h := range hits {
			k := LocName{Board: sc.board, Dir: h.ws, Name: h.name}
			if _, ok := idxOf[k]; !ok || seen[k] {
				continue
			}
			seen[k] = true
			sparseOrder = append(sparseOrder, k)
			if len(sparseOrder) >= p.ArmTop {
				break
			}
		}
	}

	// ── 稠密臂：进程内余弦，不上向量库。
	type denseHit struct {
		key LocName
		c   float64
	}
	var denseOrder []denseHit
	if len(sc.cands) > 0 {
		if qv := s.embedOne(ctx, truncateRunes(query, embedQueryCap)); len(qv) > 0 {
			for i := range sc.cands {
				k := keyOf(sc.cands[i].Loc, sc.cands[i].Name)
				v, ok := sc.vecs[k]
				if !ok {
					continue // 引擎没起时存的条目：等 Sync 补上向量
				}
				if c := cosine(qv, v); c >= p.MinDense {
					denseOrder = append(denseOrder, denseHit{key: k, c: c})
				}
			}
			sort.SliceStable(denseOrder, func(i, j int) bool {
				if denseOrder[i].c != denseOrder[j].c {
					return denseOrder[i].c > denseOrder[j].c
				}
				return denseOrder[i].key.Name < denseOrder[j].key.Name
			})
			if len(denseOrder) > p.ArmTop {
				denseOrder = denseOrder[:p.ArmTop]
			}
		}
	}
	if len(sparseOrder) == 0 && len(denseOrder) == 0 {
		return nil, nil
	}

	// ── 融合：RRF，k=60，无权重。
	m := map[LocName]*fused{}
	get := func(k LocName) *fused {
		f := m[k]
		if f == nil {
			i := idxOf[k]
			f = &fused{hit: Hit{Entry: sc.cands[i]}}
			m[k] = f
		}
		return f
	}
	for i, d := range denseOrder {
		f := get(d.key)
		f.hit.Score += 1 / float64(p.RRFK+i+1)
		f.hit.Dense, f.hit.DenseRank = d.c, i+1
	}
	for i, k := range sparseOrder {
		f := get(k)
		f.hit.Score += 1 / float64(p.RRFK+i+1)
		f.hit.SparseRank = i + 1
		f.hit.Coverage = coverageOf(qtokens, &sc.cands[idxOf[k]])
	}
	merged := make([]*fused, 0, len(m))
	for _, f := range m {
		merged = append(merged, f)
	}
	sort.SliceStable(merged, func(i, j int) bool {
		if merged[i].hit.Score != merged[j].hit.Score {
			return merged[i].hit.Score > merged[j].hit.Score
		}
		return merged[i].hit.Name < merged[j].hit.Name
	})

	// ── 精排：本地精排可用时，取前 RerankTop 过交叉编码器。
	if s.opts.Reranker != nil && len(merged) >= p.RerankMinCand {
		limit := p.RerankTop
		if len(merged) < limit {
			limit = len(merged)
		}
		cands := make([]fused, limit)
		for i := range cands {
			cands[i] = *merged[i]
		}
		if ranked, ok := s.rerank(ctx, truncateRunes(query, rerankQueryCap), cands); ok && saneRerankScale(ranked) {
			out := make([]Hit, 0, len(ranked))
			for _, h := range ranked {
				if h.Score < p.MinRerank {
					continue
				}
				h.Reranked = true
				out = append(out, h)
				if len(out) >= p.MaxHits {
					break
				}
			}
			return out, nil
		}
	}

	// ── 兜底：没有精排时，只靠字面臂命中的条目要过命中率下限；稠密臂命中
	// 已经过余弦下限，直接放行。
	out := make([]Hit, 0, len(merged))
	for _, f := range merged {
		h := f.hit
		if h.DenseRank == 0 && h.Coverage < p.SparseCoverage {
			continue
		}
		out = append(out, h)
	}
	if len(out) > p.MaxHits {
		out = out[:p.MaxHits]
	}
	return out, nil
}

// fused 是融合阶段的一条候选。
type fused struct {
	hit Hit
}

// rerank 把候选送本地交叉编码器。引擎不可用、超时或出错都返回 ok=false
// （调用方沿用 RRF 名次）。
func (s *Store) rerank(ctx context.Context, query string, cands []fused) ([]Hit, bool) {
	docs := make([]string, len(cands))
	for i := range cands {
		docs[i] = rerankText(&cands[i].hit.Entry)
	}
	actx, cancel := context.WithTimeout(ctx, s.opts.Params.EmbedTimeout)
	available := s.opts.Reranker.Available(actx)
	cancel()
	if !available {
		return nil, false
	}
	rctx, cancel := context.WithTimeout(ctx, s.opts.Params.RerankTimeout)
	defer cancel()
	scored, err := s.opts.Reranker.Rerank(rctx, query, docs, len(docs))
	if err != nil {
		slog.Info("mnemo: 精排本次不可用，沿用融合名次", "error", err)
		return nil, false
	}
	out := make([]Hit, 0, len(scored))
	for _, d := range scored {
		if d.Index < 0 || d.Index >= len(cands) {
			continue
		}
		h := cands[d.Index].hit
		h.Score, h.RerankScore = d.Score, d.Score
		out = append(out, h)
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Score != out[j].Score {
			return out[i].Score > out[j].Score
		}
		return out[i].Name < out[j].Name
	})
	return out, true
}

// 本地模型的上下文有限，超长输入要么报错、要么给出假分（2026-11-29 实弹校准：
// bge-reranker-v2-m3 在 Herdsman 上约 1024 token，批量请求里溢出的那篇返回
// 恰为 0 的「相关度」而不是报错——长条目全部拿 0 分，任何下限都失效）。所以送
// 模型的查询与文档都截头：标题 + 摘要在前，正文只带开头。
const (
	rerankDocCap   = 600 // rune：实测 600 个汉字约 430 token，留足余量
	rerankQueryCap = 300 // rune
	embedQueryCap  = 500 // rune：稠密臂的查询
)

// saneRerankScale 报告精排分的刻度是不是校准时的那种（bge-reranker-v2-m3 的原始
// logit，量级在个位数）。有的模型经引擎转出来是极小的概率（2026-11-29 实测
// qwen3-reranker-4b 给 1e-13 量级），MinRerank 形同虚设、所有候选都会放行——
// 这种情况当没精排，走融合名次。
func saneRerankScale(hits []Hit) bool {
	for i := range hits {
		if math.Abs(hits[i].Score) >= 1e-6 {
			return true
		}
	}
	return len(hits) == 0
}

// rerankText 是送精排的文本：日期在前（模型才知道哪条是昨天的、哪条是去年的），
// 然后所属工作区、标题、摘要、正文开头，整体截到 rerankDocCap。
func rerankText(e *Entry) string {
	var head []string
	if !e.Updated.IsZero() {
		head = append(head, "[Date: "+e.Updated.UTC().Format("2006-01-02")+"]")
	}
	if ws := workspaceContext(e.Loc); ws != "" {
		head = append(head, "[项目: "+ws+"]")
	}
	var parts []string
	for _, p := range []string{strings.Join(head, " "), oneLine(e.Title), oneLine(e.Summary), strings.Join(strings.Fields(e.Body), " ")} {
		if p != "" {
			parts = append(parts, p)
		}
	}
	return truncateRunes(strings.Join(parts, " "), rerankDocCap)
}

// workspaceContext 是条目所属工作区的名字，送精排时当上下文用。条目正文常常
// 不写项目名（在宁夏项目的工作区里只存了「验收怎么做」），而用户问话会带——
// 把归属告诉精排模型，它才分得清（Hindsight 同款：正文前拼一段 context）。
// 板块级与待认领的条目没有工作区上下文。
func workspaceContext(l Loc) string {
	if l.Dir == "" || l.Dir == DirUnclaimed {
		return ""
	}
	if p, ok := UnslugWorkspace(l.Dir); ok {
		return workspaceName(p)
	}
	return l.Dir
}

// truncateRunes 在 rune 边界截断到 n 个字。
func truncateRunes(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}

// coverageOf 报告查询 token 有多大比例出现在条目里。
func coverageOf(qtokens []string, e *Entry) float64 {
	if len(qtokens) == 0 {
		return 0
	}
	have := distinctTokens(Tokenize(e.Name + " " + e.text()))
	n := 0
	for _, q := range qtokens {
		if containsString(have, q) {
			n++
		}
	}
	return float64(n) / float64(len(qtokens))
}

// ── 渲染 ──────────────────────────────────────────────────────────────

// recallHeader 是逐轮召回块的头。
const recallHeader = "## 记忆上下文（按与本轮的相关度自动注入；采纳某条时在句末标注其 [MEM:引用键]，记忆可能过时，以工作区文件为准）"

// recallTruncMark 是召回行正文被截断时的尾标。
const recallTruncMark = "……（正文较长，完整内容用 memory_search 按名读取）"

// modeTag 是模式标签：通用条目不带，模式专属的带〔造价〕。
func modeTag(e *Entry) string {
	if e.Mode == "" {
		return ""
	}
	return "〔" + ModeLabel(e.Mode) + "〕"
}

// indexLine 渲染索引行（会话前缀与 MEMORY.md 镜像同一格式）。
func indexLine(e *Entry) string {
	line := "- [" + e.DisplayTitle() + "](" + e.Name + ".md) — " + e.Summary
	if strings.TrimSpace(e.Summary) == "" {
		line = "- [" + e.DisplayTitle() + "](" + e.Name + ".md)"
	}
	return line + modeTag(e)
}

// recallLine 渲染召回行：标题 + 正文（单行化、截到上限），行尾带引用键。
func recallLine(e *Entry, capRunes int) string {
	body := strings.Join(strings.Fields(e.Body), " ")
	if utf8.RuneCountInString(body) > capRunes {
		body = string([]rune(body)[:capRunes]) + recallTruncMark
	}
	if body == "" {
		body = e.Summary
	}
	return "- " + e.DisplayTitle() + modeTag(e) + "：" + body + " [MEM:" + e.Name + "]\n"
}

// packRecall 按名次贪心装预算（rune）：装得下的进块，装不下的跳过继续看下一条；
// 全都装不下也保底给第一条——返回空块与「没有相关记忆」无法区分。
func packRecall(hits []Hit, budget, capRunes int) string {
	block, _ := packRecallTraced(hits, budget, capRunes)
	return block
}

// packRecallTraced 是 packRecall 的带账版本：同时返回实际装进块的条目（召回
// 轨迹用）。
func packRecallTraced(hits []Hit, budget, capRunes int) (string, []Hit) {
	if len(hits) == 0 || budget <= 0 {
		return "", nil
	}
	header := recallHeader + "\n"
	if utf8.RuneCountInString(header) >= budget {
		return header, nil
	}
	written := utf8.RuneCountInString(header)
	var b strings.Builder
	b.WriteString(header)
	packed := []Hit{}
	for i := range hits {
		line := recallLine(&hits[i].Entry, capRunes)
		n := utf8.RuneCountInString(line)
		if written+n > budget {
			continue // 这条装不下：跳过它，后面更短的还可能装得下
		}
		b.WriteString(line)
		written += n
		packed = append(packed, hits[i])
	}
	if len(packed) == 0 {
		b.WriteString(recallLine(&hits[0].Entry, capRunes))
		packed = append(packed, hits[0])
	}
	return b.String(), packed
}
