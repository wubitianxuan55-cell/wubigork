// semantic.go — 造价库混合检索的模型依赖接线（2026-12-26）。
//
// 检索管线（internal/workcost/search.go：编码精确 → 关键词 → 向量 → 融合 → 候选多时精排）、
// 后台索引器（internal/vecindex）与写入打脏标记 V4 起就在；造价旁车此前把四个依赖全传 nil，
// 一直只有关键词路。现接上：
//
//   - 绑定惰性读模型中心的 config.json / engines.json（mcconfig）：每次检索、每轮索引取一次，
//     面板里换绑定即时生效，不用重启旁车；没绑定 = 那一路照旧让路（关键词路兜住）。
//   - 向量 / 精排引擎默认不常驻（模型中心按需托管，空闲自停）：客户端发请求前自己叫醒
//     （internal/retrieval/wake.go，经宿主在回环上开的唤醒口）。
//   - 索引器跟绑定走：模型标签取「引擎地址|模型」，变了就整库重嵌（vecindex.Indexer.SetModel）。
//   - 多进程（每会话一个 stdio 旁车 + 面板 HTTP 面）各跑一份索引器：对账幂等，最坏是首次建
//     索引时重复劳动，各写各的同一批向量；库不大（三类合计两千条上下），不值得上跨进程锁。
package main

import (
	"context"
	"database/sql"
	"sync"

	"gaea-sidecar/internal/mcconfig"
	"gaea-sidecar/internal/retrieval"
	"gaea-sidecar/internal/vecindex"
	"gaea-sidecar/internal/workcost"
)

type semantic struct {
	mu           sync.Mutex
	embedKey     string // 「引擎地址|模型」：变了才换客户端
	embedClient  *retrieval.Embedder
	rerankKey    string
	rerankClient *retrieval.Reranker
	ix           *vecindex.Indexer
}

// newSemantic 接上向量索引与惰性模型依赖；索引器登记成进程默认（库的写入点经它打脏标记）。
func newSemantic(dbh *sql.DB, store *workcost.Store) *semantic {
	s := &semantic{}
	// 两个接口方法集相同（Embed），但函数类型不互通：包一层转过去
	s.ix = vecindex.NewIndexer(vecindex.Open(dbh), "", func() vecindex.Embedder { return s.embedder() }, store.IndexSources(), workcost.IndexKinds...)
	vecindex.SetDefault(s.ix)
	return s
}

// run 后台索引到进程结束。
func (s *semantic) run() { go s.ix.Run(context.Background()) }

// embedder 向量客户端；没绑定 embed 能力返回 nil（向量路让路）。顺带把索引器的模型标签对到
// 现行绑定上——SetModel 在 s.mu 之外调：索引器取模型时握着自己的锁调到这里，反过来在锁里
// 去动索引器会死锁。
func (s *semantic) embedder() workcost.SearchEmbedder {
	baseURL, model, _, ok := mcconfig.EngineForCapability("embed")
	if !ok {
		return nil
	}
	key := baseURL + "|" + model
	s.mu.Lock()
	if key != s.embedKey {
		s.embedKey = key
		s.embedClient = retrieval.NewEmbedder(baseURL, model)
	}
	client := s.embedClient
	s.mu.Unlock()
	s.ix.SetModel(key)
	return client
}

// reranker 精排客户端；没绑定 rerank 能力返回 nil（按融合分排）。
func (s *semantic) reranker() workcost.SearchReranker {
	baseURL, model, _, ok := mcconfig.EngineForCapability("rerank")
	if !ok {
		return nil
	}
	key := baseURL + "|" + model
	s.mu.Lock()
	defer s.mu.Unlock()
	if key != s.rerankKey {
		s.rerankKey = key
		s.rerankClient = retrieval.New(baseURL, model)
	}
	if s.rerankClient == nil {
		return nil
	}
	return rerankAdapter{s.rerankClient}
}

// rerankAdapter retrieval.Reranker（回带分数的文档）→ workcost 的两个精排口：Rerank 只要下标序，
// RerankScored 带分——管线靠它给「只有向量路命中」的候选设相关度门槛（workcost.searchRerankFloor）。
type rerankAdapter struct{ r *retrieval.Reranker }

func (a rerankAdapter) Rerank(ctx context.Context, query string, docs []string, topN int) ([]int, error) {
	scored, err := a.r.Rerank(ctx, query, docs, topN)
	if err != nil {
		return nil, err
	}
	out := make([]int, 0, len(scored))
	for _, d := range scored {
		out = append(out, d.Index)
	}
	return out, nil
}

func (a rerankAdapter) RerankScored(ctx context.Context, query string, docs []string, topN int) ([]workcost.ScoredDoc, error) {
	scored, err := a.r.Rerank(ctx, query, docs, topN)
	if err != nil {
		return nil, err
	}
	out := make([]workcost.ScoredDoc, 0, len(scored))
	for _, d := range scored {
		out = append(out, workcost.ScoredDoc{Index: d.Index, Score: d.Score})
	}
	return out, nil
}
