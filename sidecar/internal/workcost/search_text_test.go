package workcost

// search_text_test.go — 精排文档与嵌入索引同口径（2026-12-30）：定额的精排文档此前
// 传空、组成资源名缺席（嵌入索引有、精排模型看不到），管线级钉住文档正文带「组成：」。

import (
	"context"
	"fmt"
	"strings"
	"testing"

	"gaea-sidecar/internal/vecindex"
)

// docCaptureRerank 捕获精排收到的文档正文，全数原分返回（不改变排序）。
type docCaptureRerank struct{ docs []string }

func (c *docCaptureRerank) Rerank(_ context.Context, _ string, docs []string, _ int) ([]int, error) {
	out := make([]int, len(docs))
	for i := range docs {
		out[i] = i
	}
	return out, nil
}

func (c *docCaptureRerank) RerankScored(_ context.Context, _ string, docs []string, _ int) ([]ScoredDoc, error) {
	c.docs = docs
	out := make([]ScoredDoc, len(docs))
	for i := range docs {
		out[i] = ScoredDoc{Index: i, Score: 1}
	}
	return out, nil
}

// 定额精排文档应与嵌入索引同一份正文（QuotaIndexDoc 含「组成：」资源名）——
// 精排模型看到的字段不该比向量模型少。
func TestQuotaRerankDocsCarryComposition(t *testing.T) {
	store, vs := newVecTestStore(t)
	saveTestResource(t, store, "R-CAP", "挖掘机 挖斗1m³")
	for i := 0; i < 10; i++ { // 候选须过 searchRerankMin=8 才走精排
		if _, err := store.SaveQuota(Quota{Code: fmt.Sprintf("DE-%03d", i), Title: fmt.Sprintf("机械挖土%d号", i), Unit: "m³",
			Items: []QuotaItem{{ResourceCode: "R-CAP", Quantity: 0.3}}}, nil); err != nil {
			t.Fatal(err)
		}
	}
	emb := &fakeEmbed{}
	ix := vecindex.NewIndexer(vs, "m1", func() vecindex.Embedder { return emb }, store.IndexSources(), IndexKindQuota)
	if st, err := ix.ApplyNow(context.Background(), IndexKindQuota); err != nil || st.Embedded == 0 {
		t.Fatalf("建定额索引失败：%+v %v", st, err)
	}
	cap := &docCaptureRerank{}
	s := NewSearcher(store, vs, func() SearchEmbedder { return emb }, func() SearchReranker { return cap })

	// 「挖机」字面不中定额标题：十条全靠向量路召回，候选 10 条 → 精排在场。
	hits, err := s.Quotas(context.Background(), SearchQuery{Text: "挖机", Limit: 50})
	if err != nil || len(hits) == 0 || len(cap.docs) == 0 {
		t.Fatalf("定额检索 / 精排没走到：err=%v hits=%d docs=%d", err, len(hits), len(cap.docs))
	}
	for _, d := range cap.docs {
		if !strings.Contains(d, "组成：") || !strings.Contains(d, "挖掘机 挖斗1m³") {
			t.Fatalf("精排文档应带组成资源名（与嵌入索引同口径）：%s", d)
		}
	}
}
