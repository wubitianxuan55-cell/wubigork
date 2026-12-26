package workcost

// search_vec_test.go — 造价库混合检索的向量路端到端：真库（迁移链建出来的临时库）+ 真索引器 +
// 假向量模型。钉的是 2026-12-26 接线时依赖的几件事：没索引 / 没模型时向量路如实让路、建完索引
// 后同义说法召回得到、写入自动打脏标记并被索引器追上、按调用的向量路回调各看各的。

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"gaea-sidecar/internal/db"
	"gaea-sidecar/internal/vecindex"
)

// fakeEmbed 假向量模型：「挖掘机」「挖机」是同一个方向（模拟 bge 把行话与标准说法放到一处），
// 其余文本另一个方向。
type fakeEmbed struct{ calls int }

func (f *fakeEmbed) Embed(_ context.Context, texts []string) ([][]float32, error) {
	f.calls++
	out := make([][]float32, len(texts))
	for i, t := range texts {
		if strings.Contains(t, "挖掘机") || strings.Contains(t, "挖机") {
			out[i] = []float32{1, 0, 0, 0}
		} else {
			out[i] = []float32{0, 1, 0, 0}
		}
	}
	return out, nil
}

func newVecTestStore(t *testing.T) (*Store, *vecindex.Store) {
	t.Helper()
	userDir := t.TempDir()
	dbh := db.GetDatabase(userDir)
	if dbh == nil {
		t.Fatal("临时库建不出来（迁移链执行出错）")
	}
	t.Cleanup(func() { _ = db.CloseDatabase(userDir) })
	store := Open(dbh)
	vs := vecindex.Open(dbh)
	if !store.Available() || !vs.Available() {
		t.Fatal("临时库里向量索引表应当在（迁移链建库）")
	}
	return store, vs
}

func saveTestResource(t *testing.T, store *Store, code, title string) {
	t.Helper()
	if _, err := store.SaveResource(Resource{Code: code, Kind: KindMachine, Title: title, Unit: "台班"}); err != nil {
		t.Fatalf("存工料机 %s: %v", code, err)
	}
}

func TestVectorArmLifecycle(t *testing.T) {
	store, vs := newVecTestStore(t)
	saveTestResource(t, store, "JX-001", "履带式挖掘机")
	saveTestResource(t, store, "JX-002", "自卸汽车")
	saveTestResource(t, store, "JX-003", "旋挖钻机")
	emb := &fakeEmbed{}
	ix := vecindex.NewIndexer(vs, "m1", func() vecindex.Embedder { return emb }, store.IndexSources(), IndexKindResource)
	vecindex.SetDefault(ix)
	t.Cleanup(func() { vecindex.SetDefault(nil) })
	ctx := context.Background()

	search := func(s *Searcher) ([]ResourceHit, string) {
		var code = "未回调"
		hits, err := s.Resources(WithVecNote(ctx, func(_ string, c string, _ error) { code = c }), SearchQuery{Text: "挖机", Limit: 10})
		if err != nil {
			t.Fatalf("检索: %v", err)
		}
		return hits, code
	}
	armed := NewSearcher(store, vs, func() SearchEmbedder { return emb }, nil)
	bare := NewSearcher(store, vs, nil, nil)

	// 没建索引：向量路让路、码是 noindex，不去碰模型（索引在前、模型在后：没索引就省掉一次查询词向量化）
	hits, code := search(armed)
	if len(hits) != 0 || code != VecNoIndex || emb.calls != 0 {
		t.Fatalf("没索引时应当零命中 + noindex + 不调模型，实际 hits=%d code=%q calls=%d", len(hits), code, emb.calls)
	}

	// 建索引：三类源里只对账工料机一类，三条全部嵌入
	st, err := ix.ApplyNow(ctx, IndexKindResource)
	if err != nil || st.Total != 3 || st.Embedded != 3 || st.Count != 3 {
		t.Fatalf("首轮对账应当嵌入 3 条，实际 %+v err=%v", st, err)
	}
	// 没模型（依赖传 nil 的老口径）：码是 nomodel
	if _, code = search(bare); code != VecNoModel {
		t.Fatalf("有索引没模型时应当 nomodel，实际 %q", code)
	}
	// 同义说法「挖机」只经向量路召回挖掘机
	hits, code = search(armed)
	if code != VecOK || len(hits) != 1 || hits[0].Item.Code != "JX-001" || hits[0].Via != ViaSemantic {
		t.Fatalf("建完索引后「挖机」应当语义召回 JX-001，实际 code=%q hits=%+v", code, hits)
	}
	// 字面也中的查询：融合后仍是关键词命中方式（语义分并进融合分）
	if hits2, err := armed.Resources(ctx, SearchQuery{Text: "自卸汽车", Limit: 10}); err != nil || len(hits2) == 0 || hits2[0].Via != ViaKeyword {
		t.Fatalf("字面命中的查询应当按关键词方式返回，实际 err=%v %+v", err, hits2)
	}

	// 写入打脏标记（库句柄那层拦截）→ 索引器一轮追上 → 新条目也召回得到。索引器跑后台循环
	// （合并窗口拨短），等到检索能召回两条为止。
	ix.Debounce = 10 * time.Millisecond
	ix.ReconcileEvery = 0
	runCtx, stop := context.WithCancel(context.Background())
	defer stop()
	go ix.Run(runCtx)
	saveTestResource(t, store, "JX-004", "挖掘机司机")
	before := emb.calls
	deadline := time.Now().Add(5 * time.Second)
	for {
		hits, code = search(armed)
		if code == VecOK && len(hits) == 2 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("写入后索引器应当追上（脏标记没打上？）：code=%q hits=%+v calls %d→%d", code, hits, before, emb.calls)
		}
		time.Sleep(20 * time.Millisecond)
	}
	if emb.calls == before {
		t.Fatal("索引器应当重新向量了新条目")
	}
}

func TestWithVecNoteIsCallScoped(t *testing.T) {
	// 并发两路各挂各的回调：一路有索引存储（没建索引 → noindex）、一路没有（→ nostore）。
	// 来回几十轮，任何一次串了码都是缺陷。
	store, vs := newVecTestStore(t)
	emb := &fakeEmbed{}
	withStore := NewSearcher(store, vs, func() SearchEmbedder { return emb }, nil)
	noStore := NewSearcher(store, nil, nil, nil)
	var wg sync.WaitGroup
	for round := 0; round < 30; round++ {
		codes := make([]string, 2)
		run := func(i int, s *Searcher) {
			defer wg.Done()
			_, err := s.Resources(WithVecNote(context.Background(), func(_ string, c string, _ error) { codes[i] = c }), SearchQuery{Text: "挖机"})
			if err != nil {
				t.Errorf("检索 %d: %v", i, err)
			}
		}
		wg.Add(2)
		go run(0, withStore)
		go run(1, noStore)
		wg.Wait()
		if codes[0] != VecNoIndex || codes[1] != VecNoStore {
			t.Fatalf("第 %d 轮两路回调串了：应当 noindex / nostore，实际 %q / %q", round, codes[0], codes[1])
		}
	}
	// 检索器级 VecNote（老口子）照旧工作；有 ctx 回调时只走 ctx 回调
	var got []string
	old := NewSearcher(store, vs, nil, nil)
	old.VecNote = func(_ string, c string, _ error) { got = append(got, "old:"+c) }
	if _, err := old.Resources(WithVecNote(context.Background(), func(_ string, c string, _ error) { got = append(got, "ctx:"+c) }), SearchQuery{Text: "挖机"}); err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0] != "ctx:"+VecNoIndex {
		t.Fatalf("有 ctx 回调时不该再走检索器级回调，实际 %v", got)
	}
	if _, err := old.Resources(context.Background(), SearchQuery{Text: "挖机"}); err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[1] != "old:"+VecNoIndex {
		t.Fatalf("没有 ctx 回调时走检索器级回调，实际 %v", got)
	}
}

func TestVecNoteText(t *testing.T) {
	if VecNoteText(VecOK) != "" {
		t.Fatal("VecOK 不该有说明")
	}
	for _, code := range []string{VecNoStore, VecNoIndex, VecNoModel, VecFailEmbed, VecFailSearch} {
		if VecNoteText(code) == "" {
			t.Errorf("结果码 %q 应当有一句说明", code)
		}
	}
}

// fakeScoredRerank 假的带分数精排：正文含「相关」的给正分，其余负分；故意倒序返回（管线要自己排）。
type fakeScoredRerank struct{ calls int }

func (f *fakeScoredRerank) Rerank(_ context.Context, _ string, docs []string, _ int) ([]int, error) {
	scored, err := f.RerankScored(context.Background(), "", docs, len(docs))
	if err != nil {
		return nil, err
	}
	out := make([]int, 0, len(scored))
	for _, s := range scored {
		out = append(out, s.Index)
	}
	return out, nil
}

func (f *fakeScoredRerank) RerankScored(_ context.Context, _ string, docs []string, _ int) ([]ScoredDoc, error) {
	f.calls++
	out := make([]ScoredDoc, 0, len(docs))
	for i := len(docs) - 1; i >= 0; i-- {
		s := -1.5
		if strings.Contains(docs[i], "相关") {
			s = 2.5
		}
		out = append(out, ScoredDoc{Index: i, Score: s})
	}
	return out, nil
}

// plainRerank 只实现不带分数的口子（V4 口径）：原样回下标序。
type plainRerank struct{}

func (plainRerank) Rerank(_ context.Context, _ string, docs []string, _ int) ([]int, error) {
	out := make([]int, len(docs))
	for i := range docs {
		out[i] = i
	}
	return out, nil
}

// seedTen 存十条「挖掘机」类工料机，其中一条的规格写「相关」。
func seedTen(t *testing.T, store *Store) {
	t.Helper()
	for i := 0; i < 10; i++ {
		spec := ""
		if i == 7 {
			spec = "相关"
		}
		if _, err := store.SaveResource(Resource{Code: fmt.Sprintf("JX-%03d", i), Kind: KindMachine, Title: fmt.Sprintf("履带式挖掘机%d号", i), Spec: spec, Unit: "台班"}); err != nil {
			t.Fatalf("存工料机 %d: %v", i, err)
		}
	}
}

func indexResources(t *testing.T, store *Store, vs *vecindex.Store, emb *fakeEmbed) {
	t.Helper()
	ix := vecindex.NewIndexer(vs, "m1", func() vecindex.Embedder { return emb }, store.IndexSources(), IndexKindResource)
	if st, err := ix.ApplyNow(context.Background(), IndexKindResource); err != nil || st.Embedded == 0 {
		t.Fatalf("建索引失败：%+v %v", st, err)
	}
}

func TestRerankFloorGatesSemanticOnly(t *testing.T) {
	store, vs := newVecTestStore(t)
	seedTen(t, store)
	emb := &fakeEmbed{}
	indexResources(t, store, vs, emb)
	rr := &fakeScoredRerank{}
	s := NewSearcher(store, vs, func() SearchEmbedder { return emb }, func() SearchReranker { return rr })
	ctx := context.Background()

	// 「挖机」字面不中：十条全靠向量路召回 → 精排分只有一条过线 → 只回它
	hits, err := s.Resources(ctx, SearchQuery{Text: "挖机", Limit: 50})
	if err != nil || rr.calls == 0 {
		t.Fatalf("检索 / 精排没走到：err=%v calls=%d", err, rr.calls)
	}
	if len(hits) != 1 || !strings.Contains(hits[0].Item.Spec, "相关") || hits[0].Via != ViaSemantic {
		t.Fatalf("只有向量路命中的候选应当只剩过线的那一条，实际 %d 条：%+v", len(hits), hits)
	}

	// 字面命中（「挖掘机」）：十条都是关键词命中，精排分全是负的也照常全回（字面中了就是中了）
	hits, err = s.Resources(ctx, SearchQuery{Text: "挖掘机", Limit: 50})
	if err != nil || len(hits) != 10 {
		t.Fatalf("关键词命中的候选不受门槛限制，应当十条全回，实际 %d 条 err=%v", len(hits), err)
	}
	for _, h := range hits {
		if h.Via != ViaKeyword {
			t.Fatalf("字面命中的应当标关键词：%+v", h)
		}
	}
}

func TestRerankFloorDropsTailWhenHeadIrrelevant(t *testing.T) {
	// 融合序最靠前的都没有一个过线：尾部（向量分更低）里只有向量路命中的也整体让路。
	store, vs := newVecTestStore(t)
	for i := 0; i < 40; i++ {
		if _, err := store.SaveResource(Resource{Code: fmt.Sprintf("JX-%03d", i), Kind: KindMachine, Title: fmt.Sprintf("履带式挖掘机%d号", i), Unit: "台班"}); err != nil {
			t.Fatal(err)
		}
	}
	emb := &fakeEmbed{}
	indexResources(t, store, vs, emb)
	rr := &fakeScoredRerank{}
	s := NewSearcher(store, vs, func() SearchEmbedder { return emb }, func() SearchReranker { return rr })
	var code string
	hits, err := s.Resources(WithVecNote(context.Background(), func(_ string, c string, _ error) { code = c }), SearchQuery{Text: "挖机", Limit: 50})
	if err != nil || code != VecOK || len(hits) != 0 {
		t.Fatalf("没有任何相关条目时应当零命中（向量路本身是好的），实际 code=%q hits=%d err=%v", code, len(hits), err)
	}
}

func TestPlainRerankerKeepsV4Behavior(t *testing.T) {
	// 只实现不带分数的精排口（V4 口径）：不设门槛，照旧全回。
	store, vs := newVecTestStore(t)
	seedTen(t, store)
	emb := &fakeEmbed{}
	indexResources(t, store, vs, emb)
	s := NewSearcher(store, vs, func() SearchEmbedder { return emb }, func() SearchReranker { return plainRerank{} })
	hits, err := s.Resources(context.Background(), SearchQuery{Text: "挖机", Limit: 50})
	if err != nil || len(hits) != 10 {
		t.Fatalf("不带分数的精排不该设门槛，应当十条全回，实际 %d 条 err=%v", len(hits), err)
	}
}
