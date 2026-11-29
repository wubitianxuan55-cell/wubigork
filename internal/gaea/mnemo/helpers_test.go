package mnemo

import (
	"context"
	"hash/fnv"
	"math"
	"os"
	"path/filepath"
	"sort"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gaea/gaea/internal/gaea/retrieval"
)

// ── 测试替身 ──────────────────────────────────────────────────────────

// fakeEmbedder 是确定性的假向量引擎：按 token 袋哈希造向量，共享 token 越多
// 越相似——不依赖本地引擎也能测稠密臂与精排的接线。
type fakeEmbedder struct {
	avail bool
	calls atomic.Int64 // 并发安全：会话的召回与写入可能同时在跑
	dim   int
}

func (f *fakeEmbedder) Available(context.Context) bool { return f.avail }

func (f *fakeEmbedder) Embed(_ context.Context, texts []string) ([][]float32, error) {
	f.calls.Add(1)
	dim := f.dim
	if dim == 0 {
		dim = 64
	}
	out := make([][]float32, len(texts))
	for i, t := range texts {
		out[i] = bagVector(t, dim)
	}
	return out, nil
}

// bagVector 把文本的 token 袋折成归一化向量。
func bagVector(text string, dim int) []float32 {
	v := make([]float32, dim)
	for _, tok := range Tokenize(text) {
		h := fnv.New32a()
		h.Write([]byte(tok))
		v[int(h.Sum32()%uint32(dim))]++
	}
	norm := 0.0
	for _, x := range v {
		norm += float64(x) * float64(x)
	}
	if norm == 0 {
		v[0] = 1
		return v
	}
	n := float32(math.Sqrt(norm))
	for i := range v {
		v[i] /= n
	}
	return v
}

// fakeReranker 是假精排：按「查询 token 被条目覆盖的比例」给分。
type fakeReranker struct {
	avail bool
	calls atomic.Int64
}

func (f *fakeReranker) Available(context.Context) bool { return f.avail }

func (f *fakeReranker) Rerank(_ context.Context, query string, docs []string, topN int) ([]retrieval.ScoredDoc, error) {
	f.calls.Add(1)
	q := distinctTokens(Tokenize(query))
	out := make([]retrieval.ScoredDoc, len(docs))
	for i, d := range docs {
		have := distinctTokens(Tokenize(d))
		n := 0
		for _, t := range q {
			if containsString(have, t) {
				n++
			}
		}
		out[i] = retrieval.ScoredDoc{Index: i, Score: float64(n) / float64(len(q)), Content: d}
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].Score > out[j].Score })
	if topN > 0 && topN < len(out) {
		out = out[:topN]
	}
	return out, nil
}

// ── 助手 ──────────────────────────────────────────────────────────────

// testClock 是每次调用走一秒的时钟（同一测试里先后写入的条目时间戳不同）。
// 并发安全：包内的写入与触达可能在不同的协程里同时取时间。
func testClock() func() time.Time {
	base := time.Date(2026, 11, 29, 0, 0, 0, 0, time.UTC)
	var n atomic.Int64
	return func() time.Time {
		return base.Add(time.Duration(n.Add(1)) * time.Second)
	}
}

// newTestStore 在临时目录开一个记忆库；emb / rr 可为 nil（= 没有稠密臂 / 精排）。
func newTestStore(t *testing.T, emb *fakeEmbedder, rr retrieval.RerankProvider) *Store {
	t.Helper()
	opts := Options{Root: t.TempDir(), Now: testClock()}
	if emb != nil {
		opts.Embedder, opts.EmbedModel = emb, "fake"
	}
	if rr != nil {
		opts.Reranker = rr
	}
	s, err := Open(opts)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { _ = s.Close() })
	return s
}

// mustSave 存一条记忆，失败即测试失败。
func mustSave(t *testing.T, s *Store, l Loc, e Entry) Entry {
	t.Helper()
	saved, err := s.Save(context.Background(), l, e)
	if err != nil {
		t.Fatalf("Save %q: %v", e.Name, err)
	}
	return saved
}

// sampleEntry 造一条带标题摘要正文的条目。
func sampleEntry(name, title, summary, body string) Entry {
	return Entry{Name: name, Title: title, Summary: summary, Body: body, Type: TypeProject}
}

// openSession 是 Session 的测试快捷方式。
func openSession(t *testing.T, s *Store, sc Scope) *Session {
	t.Helper()
	se, err := s.Session(context.Background(), SessionOptions{Scope: sc})
	if err != nil {
		t.Fatalf("Session: %v", err)
	}
	return se
}

// writeFile 直接往磁盘写一个文件（造手写条目、规则文档用）。
func writeFile(path string, data []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o644)
}

// mustWorkspaces 列板块的归属目录清单。
func mustWorkspaces(t *testing.T, s *Store, board string) []Workspace {
	t.Helper()
	out, err := s.Workspaces(board)
	if err != nil {
		t.Fatalf("Workspaces: %v", err)
	}
	return out
}
