package vecindex

// indexer_test.go — 索引器换模型（SetModel，2026-12-26 造价旁车接线时加）：标签变了整类目重嵌、
// 没变不动；取模型在锁外（取值函数里调 SetModel 不许死锁）。

import (
	"context"
	"errors"
	"testing"
	"time"

	"gaea-sidecar/internal/db"
)

type countEmbed struct{ calls, docs int }

func (c *countEmbed) Embed(_ context.Context, texts []string) ([][]float32, error) {
	c.calls++
	c.docs += len(texts)
	out := make([][]float32, len(texts))
	for i := range texts {
		out[i] = []float32{1, 0, 0, 0}
	}
	return out, nil
}

func newTestStore(t *testing.T) *Store {
	t.Helper()
	userDir := t.TempDir()
	dbh := db.GetDatabase(userDir)
	if dbh == nil {
		t.Fatal("临时库建不出来")
	}
	t.Cleanup(func() { _ = db.CloseDatabase(userDir) })
	st := Open(dbh)
	if !st.Available() {
		t.Fatal("临时库里向量索引表应当在")
	}
	return st
}

func twoDocs(yield func([]Doc) error) error {
	return yield([]Doc{{ID: "a", Text: "甲"}, {ID: "b", Text: "乙"}})
}

func TestSetModelRequeuesAll(t *testing.T) {
	st := newTestStore(t)
	emb := &countEmbed{}
	ix := NewIndexer(st, "m1", func() Embedder { return emb }, map[string]Source{"k1": twoDocs}, "k1")
	ctx := context.Background()
	ix.Mark() // Run 起步做的就是这一下；这里不跑循环，手动打待办
	if ix.SetModel("m1") {
		t.Fatal("同一个标签不该算换")
	}
	if ix.SetModel("") {
		t.Fatal("空标签不该被采纳")
	}
	if !ix.runPending(ctx) {
		t.Fatal("首轮对账应当成功")
	}
	if emb.docs != 2 {
		t.Fatalf("首轮应当嵌入两条，实际 %d", emb.docs)
	}
	if !ix.SetModel("m2") {
		t.Fatal("换成 m2 应当算换")
	}
	if ix.Model() != "m2" {
		t.Fatalf("Model 应当是 m2，实际 %q", ix.Model())
	}
	if !ix.runPending(ctx) {
		t.Fatal("换模型后的一轮对账应当成功")
	}
	if emb.docs != 4 {
		t.Fatalf("换模型后两条都该重嵌（共 4），实际 %d", emb.docs)
	}
	meta, err := st.Meta("k1")
	if err != nil || meta.Model != "m2" || meta.Count != 2 {
		t.Fatalf("索引元信息应当是 m2 / 2 条，实际 %+v err=%v", meta, err)
	}
	if ix.runPending(ctx); emb.docs != 4 {
		t.Fatalf("没变化的一轮不该再嵌入，实际 %d", emb.docs)
	}
}

func TestIndexerEmbedProviderMayTouchIndexer(t *testing.T) {
	// 取值函数里反过来动索引器（造价旁车的惰性绑定就是这样：取绑定时顺手 SetModel）：
	// 索引器取模型必须在锁外，否则自己把自己锁死。
	st := newTestStore(t)
	emb := &countEmbed{}
	ix := NewIndexer(st, "", nil, map[string]Source{"k1": twoDocs}, "k1")
	ix.embed = func() Embedder {
		ix.SetModel("http://127.0.0.1:1/v1|bge-m3") // 握着 ix.mu 调到这里的话，这里会卡死
		return emb
	}
	ix.Mark("k1")
	done := make(chan bool, 1)
	go func() { done <- ix.runPending(context.Background()) }()
	select {
	case ok := <-done:
		if !ok || ix.Model() != "http://127.0.0.1:1/v1|bge-m3" || emb.docs != 2 {
			t.Fatalf("取值函数里换标签后应当按新标签嵌完：ok=%v model=%q docs=%d", ok, ix.Model(), emb.docs)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("索引器取模型时被自己的锁卡死（死锁）")
	}
}

func TestSetModelDuringCoolingKeepsPending(t *testing.T) {
	// 退避期内换标签：待办记下、不立刻唤醒，到点由重试定时器处理。
	st := newTestStore(t)
	emb := &countEmbed{}
	ix := NewIndexer(st, "m1", func() Embedder { return emb }, map[string]Source{"k1": twoDocs}, "k1")
	ix.requeue("k1") // 进入退避
	ix.SetModel("m2")
	ix.mu.Lock()
	pending, cooling := ix.pending["k1"], time.Now().Before(ix.coolUntil)
	ix.mu.Unlock()
	if !pending || !cooling {
		t.Fatalf("退避期内换标签应当记待办且仍在退避：pending=%v cooling=%v", pending, cooling)
	}
	select {
	case <-ix.wake:
		t.Fatal("退避期内不该被唤醒")
	default:
	}
}

func TestRunPendingKeepsTodoWhenModelUnavailable(t *testing.T) {
	// 模型不可用：待办保留（不丢），报 false 让循环按 RetryAfter 再来。
	st := newTestStore(t)
	ix := NewIndexer(st, "m1", func() Embedder { return nil }, map[string]Source{"k1": twoDocs}, "k1")
	ix.Mark("k1")
	if ix.runPending(context.Background()) {
		t.Fatal("模型不可用时报 false")
	}
	ix.mu.Lock()
	pending := ix.pending["k1"]
	ix.mu.Unlock()
	if !pending {
		t.Fatal("模型不可用时待办应当保留")
	}
	if _, ok := ix.LastError("k1"); !ok {
		t.Fatal("模型不可用应当留一条错误（索引状态面读它）")
	}
	var unavailable bool
	if err, ok := ix.LastError("k1"); ok {
		unavailable = errors.Is(err, errEmbedUnavailable)
	}
	if !unavailable {
		t.Fatal("留的错误应当是「embedding 模型不可用」")
	}
}
