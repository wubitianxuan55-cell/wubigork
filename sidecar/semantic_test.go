package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"gaea-sidecar/internal/db"
	"gaea-sidecar/internal/retrieval"
	"gaea-sidecar/internal/vecindex"
	"gaea-sidecar/internal/workcost"
)

// semantic_test.go — 造价旁车混合检索接线的回归：绑定惰性读（没绑 / 绑了 / 换了 / 停用了）、索引器
// 跟绑定换标签、精排适配、以及「绑定 → 假引擎 → 后台索引 → 语义召回」整条链。

func writeModelCenter(t *testing.T, home string, caps map[string][2]string, engines map[string]map[string]any) {
	t.Helper()
	dir := filepath.Join(home, "storages", "gaea-modelcenter")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	cfg := map[string]any{"version": 1, "capabilities": map[string]any{}}
	for name, pair := range caps {
		cfg["capabilities"].(map[string]any)[name] = map[string]string{"engine": pair[0], "model": pair[1]}
	}
	writeJSONFile(t, filepath.Join(dir, "config.json"), cfg)
	writeJSONFile(t, filepath.Join(dir, "engines.json"), map[string]any{"version": 1, "engines": engines})
}

func writeJSONFile(t *testing.T, path string, v any) {
	t.Helper()
	raw, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, raw, 0o644); err != nil {
		t.Fatal(err)
	}
}

func newCostTestDB(t *testing.T) (*sql.DB, *workcost.Store) {
	t.Helper()
	userDir := filepath.Join(t.TempDir(), "cost")
	dbh := db.GetDatabase(userDir)
	if dbh == nil {
		t.Fatal("临时库建不出来")
	}
	t.Cleanup(func() { _ = db.CloseDatabase(userDir) })
	store := workcost.Open(dbh)
	if !store.Available() {
		t.Fatal("workcost.Open 后库不可用")
	}
	return dbh, store
}

func TestSemanticLazyBinding(t *testing.T) {
	home := t.TempDir()
	t.Setenv("DSH_HOME", home)
	// 别去碰活宿主的唤醒口
	dbh, store := newCostTestDB(t)
	sem := newSemantic(dbh, store)
	t.Cleanup(func() { vecindex.SetDefault(nil) })

	// 没有模型中心配置：两路都不可用，索引器留在缺省标签
	if sem.embedder() != nil || sem.reranker() != nil {
		t.Fatal("没绑定时 embedder / reranker 应当为 nil")
	}
	if sem.ix.Model() != "bge-m3" {
		t.Fatalf("没绑定时索引器标签应当是缺省 bge-m3，实际 %q", sem.ix.Model())
	}

	// 绑到本地按需引擎
	writeModelCenter(t, home,
		map[string][2]string{"embed": {"embed-local", "bge-m3"}, "rerank": {"rerank-local", "bge-reranker-v2-m3"}},
		map[string]map[string]any{
			"embed-local":    {"enabled": true, "baseUrl": "http://127.0.0.1:18741/v1"},
			"rerank-local":   {"enabled": true, "baseUrl": "http://127.0.0.1:18742/v1"},
			"embed-remote-x": {"enabled": true, "baseUrl": "http://10.0.0.9:9/v1"},
		})
	e1 := sem.embedder()
	if e1 == nil {
		t.Fatal("绑定后 embedder 应当可用")
	}
	if want := "http://127.0.0.1:18741/v1|bge-m3"; sem.ix.Model() != want {
		t.Fatalf("索引器标签应当跟到现行绑定 %q，实际 %q", want, sem.ix.Model())
	}
	if e2 := sem.embedder(); e2 != e1 {
		t.Fatal("绑定没变时不该换客户端")
	}
	if sem.reranker() == nil {
		t.Fatal("绑定后 reranker 应当可用")
	}

	// 换绑定（面板里另选引擎）：换客户端、索引器跟着换标签（下一轮整库重嵌）
	writeModelCenter(t, home,
		map[string][2]string{"embed": {"embed-remote-x", "x"}, "rerank": {"rerank-local", "bge-reranker-v2-m3"}},
		map[string]map[string]any{
			"embed-remote-x": {"enabled": true, "baseUrl": "http://10.0.0.9:9/v1"},
			"rerank-local":   {"enabled": true, "baseUrl": "http://127.0.0.1:18742/v1"},
		})
	e3 := sem.embedder()
	if e3 == nil || e3 == e1 {
		t.Fatal("换绑定后应当换客户端")
	}
	if want := "http://10.0.0.9:9/v1|x"; sem.ix.Model() != want {
		t.Fatalf("索引器标签应当跟到新绑定 %q，实际 %q", want, sem.ix.Model())
	}

	// 引擎被停用 / 绑定撤掉：如实不可用，不拿旧客户端凑数
	writeModelCenter(t, home,
		map[string][2]string{"embed": {"embed-remote-x", "x"}},
		map[string]map[string]any{"embed-remote-x": {"enabled": false, "baseUrl": "http://10.0.0.9:9/v1"}})
	if sem.embedder() != nil {
		t.Fatal("引擎停用后 embedder 应当为 nil")
	}
	if sem.reranker() != nil {
		t.Fatal("精排没绑定后 reranker 应当为 nil")
	}
}

func TestRerankAdapterMapsIndexes(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"results":[{"index":2,"relevance_score":0.9},{"index":0,"relevance_score":0.4}]}`))
	}))
	defer srv.Close()
	adapter := rerankAdapter{retrieval.New(srv.URL+"/v1", "m")}
	got, err := adapter.Rerank(context.Background(), "q", []string{"a", "b", "c"}, 2)
	if err != nil || len(got) != 2 || got[0] != 2 || got[1] != 0 {
		t.Fatalf("适配应当把带分数的结果换成下标序 [2 0]，实际 %v err=%v", got, err)
	}
	scored, err := adapter.RerankScored(context.Background(), "q", []string{"a", "b", "c"}, 3)
	if err != nil || len(scored) != 2 || scored[0] != (workcost.ScoredDoc{Index: 2, Score: 0.9}) || scored[1] != (workcost.ScoredDoc{Index: 0, Score: 0.4}) {
		t.Fatalf("带分数的口子应当把下标与分数原样带过来，实际 %+v err=%v", scored, err)
	}
	var _ workcost.ScoredReranker = adapter // 管线按这个口子设相关度门槛
}

func TestSemanticChainEndToEnd(t *testing.T) {
	// 假向量引擎：同义说法同一方向
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case strings.HasSuffix(r.URL.Path, "/models"):
			_, _ = w.Write([]byte(`{"data":[{"id":"bge-m3"}]}`))
		case strings.HasSuffix(r.URL.Path, "/embeddings"):
			var req struct {
				Input []string `json:"input"`
			}
			_ = json.NewDecoder(r.Body).Decode(&req)
			type item struct {
				Index     int       `json:"index"`
				Embedding []float32 `json:"embedding"`
			}
			data := make([]item, 0, len(req.Input))
			for i, text := range req.Input {
				v := []float32{0, 1, 0, 0}
				if strings.Contains(text, "挖掘机") || strings.Contains(text, "挖机") {
					v = []float32{1, 0, 0, 0}
				}
				data = append(data, item{i, v})
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"data": data})
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	home := t.TempDir()
	t.Setenv("DSH_HOME", home)
	writeModelCenter(t, home, map[string][2]string{"embed": {"embed-local", "bge-m3"}},
		map[string]map[string]any{"embed-local": {"enabled": true, "baseUrl": srv.URL + "/v1"}})

	dbh, store := newCostTestDB(t)
	if _, err := store.SaveResource(workcost.Resource{Code: "JX-001", Kind: workcost.KindMachine, Title: "履带式挖掘机", Unit: "台班"}); err != nil {
		t.Fatalf("存工料机: %v", err)
	}
	if _, err := store.SaveResource(workcost.Resource{Code: "JX-002", Kind: workcost.KindMachine, Title: "自卸汽车", Unit: "台班"}); err != nil {
		t.Fatalf("存工料机: %v", err)
	}
	sem := newSemantic(dbh, store)
	sem.run()
	t.Cleanup(func() { vecindex.SetDefault(nil) })
	searcher := workcost.NewSearcher(store, vecindex.Open(dbh), sem.embedder, sem.reranker)

	// 后台索引器起步先对一轮：等到「挖机」能语义召回挖掘机为止
	deadline := time.Now().Add(8 * time.Second)
	for {
		var code string
		hits, err := searcher.Resources(workcost.WithVecNote(context.Background(), func(_ string, c string, _ error) { code = c }), workcost.SearchQuery{Text: "挖机", Limit: 10})
		if err != nil {
			t.Fatalf("检索: %v", err)
		}
		if code == workcost.VecOK && len(hits) == 1 && hits[0].Item.Code == "JX-001" && hits[0].Via == workcost.ViaSemantic {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("后台索引没追上：code=%q hits=%+v", code, hits)
		}
		time.Sleep(30 * time.Millisecond)
	}
	// 另外两类的源也走得通（索引器对三类都有一份文档源）。索引器的「最近一轮」统计
	// 在每类整轮对账之后才记，而向量是边对账边可查的——挖机刚能召回时工料机那条
	// 统计可能还没落账；整仓并发跑时这个缝隙会被放大（2026-12-27 全量 go test 偶发
	// 「工料机索引应当两条」，单跑恒绿）。统计也轮询等到位，不再一刀切断言。
	deadline = time.Now().Add(8 * time.Second)
	for {
		rs, rok := sem.ix.Last(workcost.IndexKindResource)
		qs, qok := sem.ix.Last(workcost.IndexKindQuota)
		if rok && rs.Count == 2 && qok && qs.Count == 0 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("索引统计没落账：resource=%+v ok=%v quota=%+v ok=%v", rs, rok, qs, qok)
		}
		time.Sleep(30 * time.Millisecond)
	}
	if _, err := searcher.Quotas(context.Background(), workcost.SearchQuery{Text: "挖机", Limit: 5}); err != nil {
		t.Fatalf("定额检索不该报错: %v", err)
	}
	if _, err := searcher.BillItems(context.Background(), workcost.SearchQuery{Text: "挖机", Limit: 5}); err != nil {
		t.Fatalf("清单检索不该报错: %v", err)
	}
}
