package mnemo

import (
	"context"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync/atomic"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/gaea/gaea/internal/gaea/retrieval"
)

// orderReranker 是按位置给分的假精排：scores[i] 是第 i 个候选的分，用来验证
// 「精排说了算」——融合名次与它不一致时以它为准。
type orderReranker struct {
	scores []float64
	calls  atomic.Int64
	off    bool // true = 模拟引擎没起
}

func (o *orderReranker) Available(context.Context) bool { return !o.off }

func (o *orderReranker) Rerank(_ context.Context, _ string, docs []string, topN int) ([]retrieval.ScoredDoc, error) {
	o.calls.Add(1)
	out := make([]retrieval.ScoredDoc, len(docs))
	for i := range docs {
		score := 0.01
		if i < len(o.scores) {
			score = o.scores[i]
		}
		out[i] = retrieval.ScoredDoc{Index: i, Score: score, Content: docs[i]}
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].Score > out[j].Score })
	if topN > 0 && topN < len(out) {
		out = out[:topN]
	}
	return out, nil
}

func hitNames(hits []Hit) []string {
	out := make([]string, len(hits))
	for i := range hits {
		out[i] = hits[i].Name
	}
	return out
}

func TestSyncBackfillsVectors(t *testing.T) {
	ctx := context.Background()
	emb := &fakeEmbedder{avail: false} // 存的时候引擎没起
	s := newTestStore(t, emb, nil)
	l := Loc{Board: BoardOffice, Dir: "ws"}
	mustSave(t, s, l, sampleEntry("a", "标题甲", "摘要甲", "正文甲"))
	mustSave(t, s, l, sampleEntry("b", "标题乙", "摘要乙", "正文乙"))

	ix, _ := s.ix()
	if vs, _ := ix.vectors(l); len(vs) != 0 {
		t.Fatalf("引擎没起时不应有向量，got %d", len(vs))
	}
	// token 行照常落了：稀疏臂不依赖引擎。
	hits, err := s.Search(ctx, Filter{Board: BoardOffice}, "正文甲", 5)
	if err != nil || len(hits) == 0 || hits[0].Name != "a" || hits[0].DenseRank != 0 || hits[0].Reranked {
		t.Fatalf("引擎没起也应能字面检索：%v %v", hits, err)
	}

	emb.avail = true
	before := emb.calls.Load()
	stats, err := s.Sync(ctx, Filter{Board: BoardOffice})
	if err != nil {
		t.Fatal(err)
	}
	if stats.Embedded != 2 || !stats.Engine || stats.Scanned != 2 {
		t.Errorf("Sync 应补上 2 条向量：%+v", stats)
	}
	if emb.calls.Load()-before != 1 {
		t.Errorf("补向量应批量一次完成，got %d 次调用", emb.calls.Load()-before)
	}
	vs, _ := ix.vectors(l)
	if len(vs) != 2 || len(vs["a"]) != 64 {
		t.Errorf("补上的向量不对：%d", len(vs))
	}
	// 再 Sync：一切已对齐，不再重写。
	if stats, _ = s.Sync(ctx, Filter{Board: BoardOffice}); stats.Updated != 0 || stats.Embedded != 0 {
		t.Errorf("已对齐时 Sync 应零改动：%+v", stats)
	}
	// 文件被手改（磁盘上是真源）：Sync 发现指纹变了，重写并重算向量。
	path := s.path(l, "a")
	raw, _ := os.ReadFile(path)
	if err := os.WriteFile(path, append(raw, []byte("手改补记\n")...), 0o644); err != nil {
		t.Fatal(err)
	}
	if stats, _ = s.Sync(ctx, Filter{Board: BoardOffice}); stats.Updated != 1 || stats.Embedded != 1 {
		t.Errorf("手改后应重写并重算 1 条：%+v", stats)
	}
	// 文件被手删：孤儿行清掉。
	os.Remove(path)
	if stats, _ = s.Sync(ctx, Filter{Board: BoardOffice}); stats.Removed != 1 {
		t.Errorf("手删后应清孤儿行：%+v", stats)
	}
}

func TestIndexDeletedRebuild(t *testing.T) {
	ctx := context.Background()
	emb := &fakeEmbedder{avail: true}
	s := newTestStore(t, emb, nil)
	l := Loc{Board: BoardOffice}
	mustSave(t, s, l, sampleEntry("fee", "取费规矩", "综合单价按省合并后套定额", "定额套用前先按省合并。"))
	mustSave(t, s, l, sampleEntry("schedule", "黄甲工期", "总工期 180 天", "开工到竣工 180 日历天。"))
	openSession(t, s, Scope{Board: BoardOffice}).Touch([]string{"fee", "fee"})

	// Rebuild：索引行清空重建，使用计数保留。
	stats, err := s.Rebuild(ctx)
	if err != nil || stats.Scanned != 2 || stats.Embedded != 2 {
		t.Fatalf("Rebuild 应重建 2 条：%+v %v", stats, err)
	}
	all, _ := s.List(Filter{})
	if all[0].Name != "fee" || all[0].UseCount != 2 || all[0].LastUsed.IsZero() {
		t.Errorf("Rebuild 后使用计数应保留：%+v", all[0])
	}

	// 物理删掉整个 _index 目录再打开：文件是真源，条目照常读；向量由 Sync 重建，
	// 只有使用计数丢了（它只活在索引里）。
	root := s.Root()
	_ = s.Close()
	if err := os.RemoveAll(filepath.Join(root, DirIndex)); err != nil {
		t.Fatal(err)
	}
	s2, err := Open(Options{Root: root, Embedder: emb, EmbedModel: "fake", Now: testClock()})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = s2.Close() })
	all, err = s2.List(Filter{})
	if err != nil || len(all) != 2 || all[0].Body == "" {
		t.Fatalf("删索引后条目应照常读：%v %v", all, err)
	}
	if all[0].UseCount != 0 {
		t.Error("物理删索引会丢使用计数（预期行为）")
	}
	stats, err = s2.Sync(ctx, Filter{})
	if err != nil || stats.Embedded != 2 {
		t.Errorf("Sync 应重建向量：%+v %v", stats, err)
	}
	hits, err := s2.Search(ctx, Filter{Board: BoardOffice}, "综合单价取费", 5)
	if err != nil || len(hits) == 0 || hits[0].Name != "fee" {
		t.Errorf("重建后检索应恢复：%v %v", hits, err)
	}
}

func TestModelChangeReEmbeds(t *testing.T) {
	ctx := context.Background()
	emb := &fakeEmbedder{avail: true}
	s := newTestStore(t, emb, nil)
	l := Loc{Board: BoardOffice}
	mustSave(t, s, l, sampleEntry("a", "标题甲", "摘要甲", "正文甲"))
	ix, _ := s.ix()
	row, _, _ := ix.get(l, "a")
	if row.model != "fake" || len(row.vec) == 0 {
		t.Fatalf("存的时候应带上模型名与向量：%+v", row)
	}
	s.opts.EmbedModel = "fake-v2" // 换了向量模型
	stats, err := s.Sync(ctx, Filter{})
	if err != nil || stats.Embedded != 1 {
		t.Fatalf("换模型后应重算向量：%+v %v", stats, err)
	}
	row, _, _ = ix.get(l, "a")
	if row.model != "fake-v2" {
		t.Errorf("行上应记新模型名：%+v", row)
	}
}

func TestSearchSparseOnlyWhenEngineDown(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t, nil, nil) // 没有向量引擎、没有精排
	l := Loc{Board: BoardOffice}
	mustSave(t, s, l, sampleEntry("fee", "取费规矩", "综合单价按省合并后套定额", "定额套用前先按省合并。"))
	mustSave(t, s, l, sampleEntry("schedule", "黄甲工期", "总工期 180 天", "开工到竣工 180 日历天。"))
	mustSave(t, s, l, sampleEntry("delivery", "交付件放根目录", "成品留根、编制件归档", "交付件留根目录。"))
	mustSave(t, s, l, Entry{Name: "gone", Title: "已失效", Summary: "综合单价", Body: "正文"})
	mustSave(t, s, l, Entry{Name: "bin", Title: "已归档", Summary: "综合单价", Body: "正文"})
	_ = s.Invalidate(l, "gone", "过时", "")
	_ = s.Archive(l, "bin")

	hits, err := s.Search(ctx, Filter{Board: BoardOffice}, "综合单价怎么取费", 5)
	if err != nil || len(hits) != 1 || hits[0].Name != "fee" {
		t.Fatalf("字面臂应只命中取费那条：%v %v", hitNames(hits), err)
	}
	if h := hits[0]; h.DenseRank != 0 || h.SparseRank != 1 || h.Reranked || h.Coverage < 0.5 {
		t.Errorf("无引擎时应是纯字面臂命中：%+v", h)
	}
	// 两个词各命中一条：字面命中率各一半，过下限，都放行（名次由 bm25 定）。
	hits, _ = s.Search(ctx, Filter{Board: BoardOffice}, "单价 工期", 5)
	if got := strings.Join(hitNames(hits), ","); got != "fee,schedule" && got != "schedule,fee" {
		t.Errorf("want fee,schedule（不分先后），got %q", got)
	}
	// 完全无关的查询不返回。
	if hits, _ = s.Search(ctx, Filter{Board: BoardOffice}, "今天天气", 5); len(hits) != 0 {
		t.Errorf("无关查询不应返回：%v", hitNames(hits))
	}
	// 失效与归档的条目永不参与检索。
	if hits, _ = s.Search(ctx, Filter{Board: BoardOffice}, "综合单价", 5); len(hits) != 1 {
		t.Errorf("失效与归档条目不应命中：%v", hitNames(hits))
	}
}

func TestSearchDenseAndRerank(t *testing.T) {
	ctx := context.Background()
	emb := &fakeEmbedder{avail: true}
	s := newTestStore(t, emb, &fakeReranker{avail: true})
	s.opts.Params.MinRerank = 0.5 // 假精排的刻度是命中率（0~1），默认下限按真实模型的 logit 定
	l := Loc{Board: BoardOffice}
	mustSave(t, s, l, sampleEntry("yanjiang-bao1-costing", "沿江包1造价校核", "底泥口径与含量修正", "综合单价按底泥口径修正含量。"))
	// 另外五条只各沾一个词（「校核」）：凑够精排的候选门槛，但精排后都过不了下限。
	for _, n := range []string{"b", "c", "d", "e", "f"} {
		mustSave(t, s, l, sampleEntry(n, "无关条目"+n, "摘要"+n, "校核说明 "+n))
	}
	embCalls, rrCalls := emb.calls.Load(), s.opts.Reranker.(*fakeReranker).calls.Load()
	hits, err := s.Search(ctx, Filter{Board: BoardOffice}, "沿江包1 综合单价怎么校核", 5)
	if err != nil || len(hits) != 1 || hits[0].Name != "yanjiang-bao1-costing" {
		t.Fatalf("应只命中沿江包1那条：%v %v", hitNames(hits), err)
	}
	h := hits[0]
	if h.DenseRank != 1 || h.SparseRank != 1 || !h.Reranked || h.RerankScore <= 0 || h.Dense < 0.45 {
		t.Errorf("两臂都应命中并经精排：%+v", h)
	}
	if emb.calls.Load() == embCalls || s.opts.Reranker.(*fakeReranker).calls.Load() == rrCalls {
		t.Error("查询向量化与精排都应被调用")
	}
}

func TestRerankerDecidesOrder(t *testing.T) {
	ctx := context.Background()
	rr := &orderReranker{scores: []float64{0.3, 0.9, 0.5, 0.2, 0.1}}
	s := newTestStore(t, nil, rr) // 无稠密臂：候选全来自字面臂
	s.opts.Params.MinRerank = 0.15
	l := Loc{Board: BoardOffice}
	for i, n := range []string{"p", "q", "r", "s", "t"} {
		body := []string{"单价 单价 单价", "单价 工期", "工期", "工期", "工期"}[i]
		mustSave(t, s, l, sampleEntry(n, "标题"+n, "摘要"+n, body))
	}
	hits, err := s.Search(ctx, Filter{Board: BoardOffice}, "单价 工期", 5)
	if err != nil || rr.calls.Load() != 1 {
		t.Fatalf("候选够 5 条应送精排：%v calls=%d", err, rr.calls.Load())
	}
	// 精排分：q 0.9 > r 0.5 > p 0.3 > s 0.2（下限）；t 0.1 低于下限被滤掉。
	if got := strings.Join(hitNames(hits), ","); got != "q,r,p,s" {
		t.Errorf("最终名次应以精排为准，got %q", got)
	}
	for i := range hits {
		if !hits[i].Reranked {
			t.Error("结果应标记为经精排")
		}
	}
}

func TestRerankUnavailableFallsBackToFusion(t *testing.T) {
	ctx := context.Background()
	rr := &orderReranker{scores: []float64{1, 1, 1, 1, 1}, off: true}
	s := newTestStore(t, nil, rr)
	l := Loc{Board: BoardOffice}
	for _, n := range []string{"p", "q", "r", "s", "t"} {
		mustSave(t, s, l, sampleEntry(n, "标题"+n, "摘要"+n, "单价 "+n))
	}
	hits, err := s.Search(ctx, Filter{Board: BoardOffice}, "单价 工期", 5)
	if err != nil || rr.calls.Load() != 0 {
		t.Fatalf("精排不可用不应调用：%v calls=%d", err, rr.calls.Load())
	}
	// 「工期」没有任何条目含：字面命中率都是一半，过下限；名次按融合（此处即 bm25）。
	if len(hits) != 5 {
		t.Errorf("应按融合名次放行 5 条，got %v", hitNames(hits))
	}
	for i := range hits {
		if hits[i].Reranked {
			t.Error("未经精排不应标记 Reranked")
		}
	}
}

func TestNeighbors(t *testing.T) {
	ctx := context.Background()
	emb := &fakeEmbedder{avail: true}
	s := newTestStore(t, emb, nil)
	ws := Loc{Board: BoardOffice, Dir: "ws"}
	board := Loc{Board: BoardOffice}
	mustSave(t, s, ws, sampleEntry("fee-rule", "取费规矩", "综合单价按省合并后套定额", "定额套用前先把综合单价按省合并。"))
	mustSave(t, s, ws, Entry{Name: "cost-only", Title: "造价专属", Summary: "只在造价档用", Body: "这条只在造价模式生效。", Type: TypeProject, Mode: "cost"})
	mustSave(t, s, board, sampleEntry("top-rule", "板块级规矩", "全部工作区生效", "正文。"))
	mustSave(t, s, Loc{Board: BoardWenxue}, sampleEntry("fee-rule", "文学的同名", "s", "正文。"))

	// 同名：在同一个归属目录 = 按名更新那一条。
	nb, err := s.Neighbors(ctx, ws, Entry{Name: "fee-rule", Title: "改名了", Body: "正文"}, 5)
	if err != nil || len(nb) != 1 || !nb[0].SameName || nb[0].Entry.Loc != ws {
		t.Fatalf("同名应指向要更新的那一条：%+v %v", nb, err)
	}
	// 同标题（不同名）是确定性信号，不需要向量引擎。
	nb, _ = s.Neighbors(ctx, ws, Entry{Name: "other", Title: "取费规矩", Body: "完全不同的正文内容"}, 5)
	if len(nb) != 1 || nb[0].Name != "fee-rule" || !nb[0].Exact || nb[0].SameName {
		t.Errorf("同标题应算近邻：%+v", nb)
	}
	// 向量近邻：文本几乎一样。
	nb, _ = s.Neighbors(ctx, ws, Entry{Name: "new-name", Title: "另一个标题", Summary: "综合单价按省合并后套定额",
		Body: "定额套用前先把综合单价按省合并。补充说明。"}, 5)
	if len(nb) == 0 || nb[0].Name != "fee-rule" || nb[0].Score < nearDuplicate || nb[0].Exact {
		t.Errorf("几乎相同的文本应判近邻：%+v", nb)
	}
	// 模式不同不比：造价档与方案档各有一条是合法的。
	nb, _ = s.Neighbors(ctx, ws, Entry{Name: "x1", Title: "造价专属", Summary: "只在造价档用", Body: "这条只在造价模式生效。", Mode: "proposal"}, 5)
	for _, n := range nb {
		if n.Name == "cost-only" {
			t.Errorf("模式不同不应算近邻：%+v", nb)
		}
	}
	// 无关草稿没有近邻；别的板块不可见。
	nb, _ = s.Neighbors(ctx, ws, Entry{Name: "x2", Title: "今天天气", Summary: "晴", Body: "适合出门散步。"}, 5)
	if len(nb) != 0 {
		t.Errorf("无关草稿不应有近邻：%+v", nb)
	}
	// 板块级草稿：全板块的工作区都算可见范围。
	nb, _ = s.Neighbors(ctx, board, Entry{Name: "fee-rule", Title: "t", Body: "正文"}, 5)
	if len(nb) != 1 || nb[0].Entry.Loc != ws {
		t.Errorf("板块级草稿应看到工作区里的同名：%+v", nb)
	}
}

func TestStoreWithoutEmbedderKeepsVectors(t *testing.T) {
	ctx := context.Background()
	root := t.TempDir()
	emb := &fakeEmbedder{avail: true}
	s, err := Open(Options{Root: root, Embedder: emb, EmbedModel: "fake", Now: testClock()})
	if err != nil {
		t.Fatal(err)
	}
	l := Loc{Board: BoardOffice}
	mustSave(t, s, l, sampleEntry("a", "标题甲", "摘要甲", "正文甲"))
	_ = s.Close()

	// 没配向量引擎的实例（比如引擎没起时开的应用）跑 Sync：不能把已有的向量清空。
	bare, err := Open(Options{Root: root, Now: testClock()})
	if err != nil {
		t.Fatal(err)
	}
	if stats, err := bare.Sync(ctx, Filter{}); err != nil || stats.Updated != 0 {
		t.Fatalf("无引擎实例不应改写索引行：%+v %v", stats, err)
	}
	ix, _ := bare.ix()
	if row, ok, _ := ix.get(l, "a"); !ok || len(row.vec) == 0 || row.model != "fake" {
		t.Errorf("别的实例算出来的向量应原样保留：%+v", row)
	}
	// 字面检索照常可用。
	if hits, err := bare.Search(ctx, Filter{Board: BoardOffice}, "正文甲", 5); err != nil || len(hits) != 1 {
		t.Errorf("无引擎实例应能字面检索：%v %v", hits, err)
	}
	_ = bare.Close()

	// 再带着引擎打开：向量仍然新鲜，不必重算。
	again, err := Open(Options{Root: root, Embedder: emb, EmbedModel: "fake", Now: testClock()})
	if err != nil {
		t.Fatal(err)
	}
	defer again.Close()
	before := emb.calls.Load()
	if stats, err := again.Sync(ctx, Filter{}); err != nil || stats.Embedded != 0 || emb.calls.Load() != before {
		t.Errorf("向量未被清空时不应重算：%+v", stats)
	}
}

func TestRerankTextInput(t *testing.T) {
	at := time.Date(2026, 11, 20, 0, 0, 0, 0, time.UTC)
	// 长条目：只送「日期 + 工作区 + 标题 + 摘要 + 正文开头」，截到上限（本地精排
	// 约 1024 token，超长的得 0 分）。
	e := Entry{Name: "long", Title: "长条目标题", Summary: "一句话摘要", Body: strings.Repeat("正文要点。", 300),
		Updated: at, Loc: Loc{Board: BoardOffice, Dir: WorkspaceKey(filepath.Join(t.TempDir(), "宁夏项目"))}}
	text := rerankText(&e)
	if n := utf8.RuneCountInString(text); n > rerankDocCap {
		t.Errorf("送精排的文本应截到 %d 字，got %d", rerankDocCap, n)
	}
	if !strings.HasPrefix(text, "[Date: 2026-11-20] [项目: 宁夏项目] 长条目标题 一句话摘要 正文要点。") {
		t.Errorf("前缀应是日期 + 工作区 + 标题 + 摘要 + 正文开头：%q", text[:60])
	}
	// 板块级条目没有工作区上下文；没有时间就不带日期。
	board := Entry{Name: "b", Title: "标题", Body: "正文", Loc: Loc{Board: BoardOffice}}
	if got := rerankText(&board); got != "标题 正文" {
		t.Errorf("板块级条目不带项目上下文：%q", got)
	}
	// 查询同样截头。
	if got := truncateRunes(strings.Repeat("问", 1000), rerankQueryCap); utf8.RuneCountInString(got) != rerankQueryCap {
		t.Error("查询应截到上限")
	}
	if got := truncateRunes("短查询", rerankQueryCap); got != "短查询" {
		t.Errorf("短查询不应改动：%q", got)
	}
}

func TestParamsDefaults(t *testing.T) {
	d := DefaultParams()
	// 默认下限本身就是 0：只有「恰好为 0」算未设置，负数与正数都照用户给的用。
	if (SearchParams{MinRerank: -3}).withDefaults().MinRerank != -3 {
		t.Error("负的精排下限应保留")
	}
	if (SearchParams{MinRerank: 0}).withDefaults().MinRerank != d.MinRerank {
		t.Error("未设置的精排下限应取默认")
	}
	// 其余字段：零值取默认、越界夹回。
	p := SearchParams{}.withDefaults()
	if p != d {
		t.Errorf("零值参数应等于默认：%+v", p)
	}
	if (SearchParams{ArmTop: 999}).withDefaults().ArmTop != 200 {
		t.Error("每臂取数应夹到上限")
	}
}

// tinyReranker 模拟刻度不对的精排模型：分数全是极小的概率（qwen3-reranker-4b 经
// 本地引擎转出来的形态）。
type tinyReranker struct{ calls atomic.Int64 }

func (t *tinyReranker) Available(context.Context) bool { return true }

func (t *tinyReranker) Rerank(_ context.Context, _ string, docs []string, _ int) ([]retrieval.ScoredDoc, error) {
	t.calls.Add(1)
	out := make([]retrieval.ScoredDoc, len(docs))
	for i := range docs {
		out[i] = retrieval.ScoredDoc{Index: i, Score: 1e-13 / float64(i+1), Content: docs[i]}
	}
	return out, nil
}

func TestRerankScaleMismatchFallsBackToFusion(t *testing.T) {
	ctx := context.Background()
	rr := &tinyReranker{}
	s := newTestStore(t, nil, rr)
	l := Loc{Board: BoardOffice}
	for _, n := range []string{"p", "q", "r", "s", "t"} {
		mustSave(t, s, l, sampleEntry(n, "标题"+n, "摘要"+n, "单价 "+n))
	}
	hits, err := s.Search(ctx, Filter{Board: BoardOffice}, "单价 工期", 5)
	if err != nil || rr.calls.Load() == 0 {
		t.Fatalf("应调用过精排：%v calls=%d", err, rr.calls.Load())
	}
	// 刻度不对：全部候选都会过 0 的下限——必须当没精排，走融合名次 + 字面命中率兜底
	//（「工期」没有条目含，命中率各半，过 0.3 的下限）。
	if len(hits) == 0 {
		t.Fatal("兜底路径应照常给出结果")
	}
	for i := range hits {
		if hits[i].Reranked {
			t.Error("刻度不对时不应标记为经精排")
		}
	}
}
