package retrieval

// embed_test.go — 移植自 V4 internal/gaea/retrieval/embed_test.go（2026-12-27 测试移植批）。
// V5 缝：Embedder.Available / Embed 发请求前会经唤醒口叫醒回环上的按需引擎（wake.go）。
// 本文件的假引擎是 httptest 常驻服务、不是按需引擎，测试里用 V5 的关断开关
//（setWakePort(t, 0)，即 GAEA_LOCAL_ENGINE_WAKE_PORT=0 语义）关掉唤醒路——其余断言与
// V4 逐字一致。依据：wake.go 头注「环境变量 GAEA_LOCAL_ENGINE_WAKE_PORT 可覆写（0 = 关）」。

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// fakeEmbedServer 按文档是否含「振动锤/水泥」返回 1-hot 向量，模拟 bge-m3。
func fakeEmbedServer(t *testing.T) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v1/models":
			_, _ = w.Write([]byte(`{"data":[{"id":"bge-m3"}]}`))
		case "/v1/embeddings":
			var req struct {
				Input []string `json:"input"`
			}
			_ = json.NewDecoder(r.Body).Decode(&req)
			data := make([]map[string]any, 0, len(req.Input))
			for i, s := range req.Input {
				vec := []float32{0, 0, 0}
				if strings.Contains(s, "振动锤") || strings.Contains(s, "液压") {
					vec[0] = 1
				}
				if strings.Contains(s, "水泥") {
					vec[1] = 1
				}
				if strings.Contains(s, "挖掘机") {
					vec[2] = 1
				}
				data = append(data, map[string]any{"index": i, "embedding": vec})
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"model": "bge-m3", "data": data})
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
}

func TestEmbedderEmbedAndCosine(t *testing.T) {
	setWakePort(t, 0) // V5 缝：关掉按需引擎唤醒路（假引擎是常驻 httptest 服务，不需要叫醒）
	srv := fakeEmbedServer(t)
	defer srv.Close()
	e := NewEmbedder(srv.URL, "bge-m3")
	ctx := context.Background()
	if !e.Available(ctx) {
		t.Fatal("embedder should be available")
	}
	vecs, err := e.Embed(ctx, []string{"液压振动锤 台班", "水泥 吨"})
	if err != nil {
		t.Fatalf("Embed failed: %v", err)
	}
	if len(vecs) != 2 || len(vecs[0]) != 3 {
		t.Fatalf("vecs = %+v", vecs)
	}
	if c := Cosine(vecs[0], vecs[0]); c < 0.99 {
		t.Errorf("self cosine = %v, want ~1", c)
	}
	if c := Cosine(vecs[0], vecs[1]); c != 0 {
		t.Errorf("orthogonal cosine = %v, want 0", c)
	}
}
