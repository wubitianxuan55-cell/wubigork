package retrieval

// 实弹回归（可选）：方案库语义检索走的就是这两个客户端——OpenAI 兼容的 /v1/models、/v1/embeddings、
// /v1/rerank。2026-12-26 起向量 / 精排不再借 Herdsman，改由模型中心自持的 llama-server 按需托管
// （8741 / 8742）：这里拿真引擎核一遍「旁车客户端认得出我们自己的引擎」。
//
// 缺省跳过（不依赖本机开着什么）。要跑：先把两件引擎拉起来（模型中心面板「向量与精排」卡点启动，
// 或宿主服务 gaeaLocalEngines.wake），再给两个地址：
//
//	GAEA_LIVE_EMBED_URL=http://127.0.0.1:8741/v1 GAEA_LIVE_RERANK_URL=http://127.0.0.1:8742/v1 \
//	  go test ./internal/retrieval -run TestLive -count=1 -v

import (
	"context"
	"os"
	"testing"
	"time"
)

func liveURL(t *testing.T, name string) string {
	t.Helper()
	v := os.Getenv(name)
	if v == "" {
		t.Skip("实弹回归未启用：没给 " + name)
	}
	return v
}

func TestLiveEngines(t *testing.T) {
	embedURL := liveURL(t, "GAEA_LIVE_EMBED_URL")
	rerankURL := liveURL(t, "GAEA_LIVE_RERANK_URL")
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	e := NewEmbedder(embedURL, "bge-m3")
	if !e.Available(ctx) {
		t.Fatalf("向量引擎清单里没有 bge-m3（%s/models）", embedURL)
	}
	docs := []string{
		"[Date: 2026-12-25] 2631修订测算1217口径 业务费按百分之三取 复核说明放在交付目录",
		"日本之家润色大修进度 1-30章已定稿 下会话从31章续写",
		"仓库依赖由 npm 管理 不要跑 pnpm",
	}
	vecs, err := e.Embed(ctx, docs)
	if err != nil {
		t.Fatalf("Embed: %v", err)
	}
	if len(vecs) != len(docs) || len(vecs[0]) != 1024 {
		t.Fatalf("向量条数 / 维度不对：%d 条，维度 %d", len(vecs), len(vecs[0]))
	}
	q, err := e.Embed(ctx, []string{"业务费按百分之几取"})
	if err != nil || len(q) != 1 {
		t.Fatalf("查询向量化失败：%v", err)
	}
	best := 0
	for i := range vecs {
		if Cosine(q[0], vecs[i]) > Cosine(q[0], vecs[best]) {
			best = i
		}
	}
	if best != 0 {
		t.Fatalf("余弦最高的是第 %d 条，应为第 0 条（相关条目）", best)
	}

	r := New(rerankURL, "bge-reranker-v2-m3")
	if !r.Available(ctx) {
		t.Fatalf("精排引擎清单里没有 bge-reranker-v2-m3（%s/models）", rerankURL)
	}
	got, err := r.Rerank(ctx, "业务费按百分之几取", docs, len(docs))
	if err != nil {
		t.Fatalf("Rerank: %v", err)
	}
	if len(got) != len(docs) || got[0].Index != 0 || got[0].Score <= 0 {
		t.Fatalf("精排首位应是相关条目且分为正：%+v", got)
	}
	for i := 1; i < len(got); i++ {
		if got[i-1].Score < got[i].Score {
			t.Fatalf("精排结果没有按分降序：%+v", got)
		}
	}
	// 相关条目与无关条目要分得开（精排分 0 线是保留门槛）
	if got[0].Score <= got[len(got)-1].Score+2 {
		t.Fatalf("相关与无关条目的精排分拉不开：%+v", got)
	}
}
