package app

// gaea_semantic_search_test.go — T7-3：语义检索按需/缓存，避免每查询先 Ensure
// 全量扫描。用计数 embedding 服务验证：检索路径只嵌 query，不重嵌任何文档。
//
// 2026-11-29 记忆体系重建后办公记忆不入这份向量索引（记忆有自己的索引与检索
// 管线，见 mnemo），这里只剩工作区资料（file）一路：文件向量由后台索引维护，
// 查询路径不做任何 Ensure。

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/gaea/gaea/internal/gaea/db"
	"github.com/gaea/gaea/internal/gaea/retrieval"
	"github.com/gaea/gaea/internal/gaea/semantic"
)

// countingEmbedEnv 搭建带「计数 embedding 服务」的检索环境：记录每次被嵌入的
// 文本，供断言「查询路径不重嵌文档」。
func countingEmbedEnv(t *testing.T) (a *App, recorded *[]string, mu *sync.Mutex) {
	t.Helper()
	home := t.TempDir()
	t.Setenv("USERPROFILE", home)
	t.Setenv("HOME", home)

	var record []string
	var mu2 sync.Mutex
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet {
			_, _ = w.Write([]byte("{\"data\":[{\"id\":\"bge-m3\"}]}"))
			return
		}
		var req struct {
			Input []string `json:"input"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		mu2.Lock()
		record = append(record, req.Input...)
		mu2.Unlock()
		data := make([]map[string]any, 0, len(req.Input))
		for _, s := range req.Input {
			vec := make([]float32, 4)
			if strings.Contains(s, "锤") {
				vec[0] = 1
			}
			if strings.Contains(s, "水泥") {
				vec[1] = 1
			}
			if strings.Contains(s, "桩") {
				vec[2] = 1
			}
			if strings.Contains(s, "规范") {
				vec[3] = 1
			}
			data = append(data, map[string]any{"index": len(data), "embedding": vec})
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"data": data})
	}))
	t.Cleanup(srv.Close)

	gdb := db.GetDatabase(home)
	if gdb == nil {
		t.Fatal("GetDatabase nil")
	}
	t.Cleanup(func() {
		db.CloseDatabase(home)
		SetAppSemanticStoreForTest(nil)
		SetAppEmbedderForTest(nil)
	})
	st := semantic.Open(gdb)
	SetAppSemanticStoreForTest(st)
	e := retrieval.NewEmbedder(srv.URL, "bge-m3")
	SetAppEmbedderForTest(e)

	// 工作区文件向量：预热 file kind（后台索引维护的形态）。
	if _, err := st.Ensure(context.Background(), e, "file", []semantic.Doc{
		{ID: "docs/桩基施工方案.md", Text: "振动锤 选型 HP300 用于 800 管桩"},
		{ID: "docs/水泥价格表.md", Text: "P.O 42.5 水泥 吨 480"},
	}); err != nil {
		t.Fatal(err)
	}
	mu2.Lock()
	record = nil
	mu2.Unlock()

	a = &App{core: &core{}}
	return a, &record, &mu2
}

// TestSemanticSearchOnDemandQueryPathEmbedsQueryOnly 检索路径不重嵌文档：首查与
// 二次查询都只嵌入 query 文本各一次。
func TestSemanticSearchOnDemandQueryPathEmbedsQueryOnly(t *testing.T) {
	a, recorded, mu := countingEmbedEnv(t)

	hits, err := a.semanticSearchHitsOnDemand("振动锤", 20)
	if err != nil {
		t.Fatalf("semanticSearchHitsOnDemand: %v", err)
	}
	if len(hits) == 0 {
		t.Fatal("应命中工作区资料")
	}
	for _, h := range hits {
		if h.Kind != "file" {
			t.Fatalf("语义检索只应出文件一路，得到 kind=%q", h.Kind)
		}
	}
	check := func(stage string) {
		t.Helper()
		mu.Lock()
		defer mu.Unlock()
		if len(*recorded) != 1 || (*recorded)[0] != "振动锤" {
			t.Fatalf("%s应只嵌 query（1 次），实际 %d 次: %v", stage, len(*recorded), *recorded)
		}
		*recorded = nil
	}
	check("首查")
	if _, err := a.semanticSearchHitsOnDemand("振动锤", 20); err != nil {
		t.Fatalf("二次 semanticSearchHitsOnDemand: %v", err)
	}
	check("二次查询")
}

// TestSemanticSearchOnDemandEmbeddingUnavailable embedding 不可用：不报错（全文路
// 照常，没有命中就是空）。
func TestSemanticSearchOnDemandEmbeddingUnavailable(t *testing.T) {
	a, _, _ := countingEmbedEnv(t)
	SetAppEmbedderForTest(nil)

	if _, err := a.semanticSearchHitsOnDemand("振动锤", 20); err != nil {
		t.Fatalf("embedding 不可用不应报错: %v", err)
	}
}

// TestSemanticSearchOnDemandEmptyQuery 空查询直接返回空。
func TestSemanticSearchOnDemandEmptyQuery(t *testing.T) {
	a, _, _ := countingEmbedEnv(t)
	hits, err := a.semanticSearchHitsOnDemand("   ", 20)
	if err != nil {
		t.Fatalf("空查询不应报错: %v", err)
	}
	if len(hits) != 0 {
		t.Fatalf("空查询应返回空: %+v", hits)
	}
}
