//go:build calib

// calib_test.go — 检索实弹校准（可选测试，平时不编译）。
//
//	go test -tags calib -run TestCalibDump ./internal/gaea/mnemo/   # 打印真实条目，用来写问句
//	go test -tags calib -run TestCalib ./internal/gaea/mnemo/       # 跑问句集，出命中率 / 阈值分布 / 延迟
//
// 安全边界：旧库只被**复制**一次（主件 + WAL + SHM）到测试临时目录，之后的一切
// （导入、索引、向量）都发生在临时目录里；真实记忆根、真实旧库一个字节都不写。
// 本地引擎只做推理。环境变量：MNEMO_LEGACY_DB（旧库路径）、MNEMO_ENGINE
// （引擎地址，缺省 127.0.0.1:8080）、MNEMO_CALIB_OUT（明细 JSONL 落点，可空）。

package mnemo

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/retrieval"
)

// timedEmbedder / timedReranker 给真实客户端计耗时。
type timedEmbedder struct {
	*retrieval.Embedder
	total time.Duration
	n     int
}

func (t *timedEmbedder) Embed(ctx context.Context, texts []string) ([][]float32, error) {
	start := time.Now()
	out, err := t.Embedder.Embed(ctx, texts)
	t.total += time.Since(start)
	t.n++
	return out, err
}

type timedReranker struct {
	*retrieval.Reranker
	total time.Duration
	n     int
}

func (t *timedReranker) Rerank(ctx context.Context, query string, docs []string, topN int) ([]retrieval.ScoredDoc, error) {
	start := time.Now()
	out, err := t.Reranker.Rerank(ctx, query, docs, topN)
	t.total += time.Since(start)
	t.n++
	return out, err
}

type calibEnv struct {
	store    *Store
	sessions map[string]*Session // 工作区目录键 → 会话
	emb      *timedEmbedder
	rr       *timedReranker
}

// calibSetup 把旧库复制到临时目录，导入临时记忆根，按工作区开会话。
func calibSetup(t *testing.T) *calibEnv {
	t.Helper()
	src := strings.TrimSpace(os.Getenv("MNEMO_LEGACY_DB"))
	if src == "" {
		src = filepath.Join(config.MemoryUserDir(), "Hephaestus.db")
	}
	work := t.TempDir()
	copyDir := filepath.Join(work, "legacy-copy")
	if err := os.MkdirAll(copyDir, 0o755); err != nil {
		t.Fatal(err)
	}
	// 只读源、只写临时副本。
	for _, suffix := range []string{"", "-wal", "-shm"} {
		in, err := os.Open(src + suffix)
		if err != nil {
			if os.IsNotExist(err) {
				continue
			}
			t.Fatalf("读旧库 %s：%v（校准只读旧库，不改动它）", src+suffix, err)
		}
		out, err := os.Create(filepath.Join(copyDir, "Hephaestus.db"+suffix))
		if err != nil {
			in.Close()
			t.Fatal(err)
		}
		_, err = io.Copy(out, in)
		in.Close()
		out.Close()
		if err != nil {
			t.Fatal(err)
		}
	}
	legacy := filepath.Join(copyDir, "Hephaestus.db")
	root := filepath.Join(work, "memory-root")
	engine := strings.TrimSpace(os.Getenv("MNEMO_ENGINE"))
	if engine == "" {
		engine = "http://127.0.0.1:8080"
	}
	emb := &timedEmbedder{Embedder: retrieval.NewEmbedder(engine, "bge-m3")}
	rr := &timedReranker{Reranker: retrieval.New(engine, "bge-reranker-v2-m3")}
	store, err := Open(Options{Root: root, Embedder: emb, EmbedModel: "bge-m3", Reranker: rr})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = store.Close() })
	ctx := context.Background()

	known := config.LoadRecentWorkspaces()
	// 先干跑：把对不回工作区的桶按末段同名落到临时工作区，让它们也可被检索。
	dry, err := store.ImportLegacy(ctx, ImportOptions{LegacyDB: legacy, AsOf: calibAsOf, KnownWorkspaces: known, DryRun: true})
	if err != nil {
		t.Fatal(err)
	}
	alias := map[string]string{}
	for _, b := range dry.Unclaimed {
		name := b.Bucket
		if p, ok := UnslugWorkspace(b.Bucket); ok {
			name = workspaceName(p)
		}
		alias[b.Bucket] = filepath.Join(work, "unclaimed", name)
	}
	rep, err := store.ImportLegacy(ctx, ImportOptions{LegacyDB: legacy, AsOf: calibAsOf, KnownWorkspaces: known, WorkspaceAlias: alias})
	if err != nil {
		t.Fatal(err)
	}
	if rep.Imported == 0 {
		t.Fatalf("没有导入任何条目：%+v", rep)
	}
	wss, err := store.Workspaces(BoardOffice)
	if err != nil {
		t.Fatal(err)
	}
	// 先把全部向量算好：后面每道问句的计时才不含批量补向量的时间。
	if _, err := store.Sync(ctx, Filter{Board: BoardOffice}); err != nil {
		t.Fatal(err)
	}
	env := &calibEnv{store: store, sessions: map[string]*Session{}, emb: emb, rr: rr}
	for _, w := range wss {
		if w.Key == "" || w.Key == DirUnclaimed {
			continue
		}
		path := w.Path
		if path == "" {
			path = w.Key
		}
		// 三档各开一个会话：带模式的条目只在对应模式可见。
		for _, mode := range []string{"", "cost", "proposal"} {
			se, err := store.Session(ctx, SessionOptions{Scope: Scope{Board: BoardOffice, Workspace: path, Mode: mode}})
			if err != nil {
				t.Fatal(err)
			}
			if n := len(se.Visible()); n > 0 {
				env.sessions[w.Key+"|"+mode] = se
			}
		}
	}
	return env
}

// sessionFor 按目录键后缀与模式找会话（后缀必须在各工作区里唯一）。
func (env *calibEnv) sessionFor(t *testing.T, marker, mode string) *Session {
	t.Helper()
	var found *Session
	for k, se := range env.sessions {
		key, _, _ := strings.Cut(k, "|")
		if strings.HasSuffix(key, marker) && se.Mode() == mode {
			if found != nil {
				t.Fatalf("工作区后缀 %q 不唯一", marker)
			}
			found = se
		}
	}
	if found == nil {
		t.Fatalf("找不到工作区 …%s（模式 %q）的会话", marker, mode)
	}
	return found
}

var calibAsOf = time.Date(2026, 11, 28, 12, 0, 0, 0, time.UTC)

// shortKey 取目录键的末段，报告里好认。
func shortKey(key string) string {
	if p, ok := UnslugWorkspace(key); ok {
		return workspaceName(p)
	}
	return key
}

func TestCalibDump(t *testing.T) {
	env := calibSetup(t)
	all, err := env.store.List(Filter{Board: BoardOffice})
	if err != nil {
		t.Fatal(err)
	}
	keys := make([]string, 0, len(env.sessions))
	for k := range env.sessions {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		es := env.sessions[k].Visible()
		t.Logf("== 工作区 %s [模式 %q]（%d 条）", k, env.sessions[k].Mode(), len(es))
		for _, e := range es {
			pin := ""
			if e.Pinned {
				pin = " [固化]"
			}
			body := strings.Join(strings.Fields(e.Body), " ")
			if r := []rune(body); len(r) > 110 {
				body = string(r[:110]) + "…"
			}
			t.Logf("  %s |%s%s | %s | %s\n      正文: %s", e.Name, modeTag(&e), pin, e.Title, e.Summary, body)
		}
	}
	_ = all
}

// TestCalibRerankLength 扫描文档长度对精排分的影响：确认「长文档得 0 分」的临界点。
//
//	go test -tags calib -run TestCalibRerankLength -count=1 -v ./internal/gaea/mnemo/
func TestCalibRerankLength(t *testing.T) {
	env := calibSetup(t)
	engine := strings.TrimSpace(os.Getenv("MNEMO_ENGINE"))
	if engine == "" {
		engine = "http://127.0.0.1:8080"
	}
	targets := []struct{ ws, name, q string }{
		{nanAn, "cqs26c02978-draft-status", "包3技术标第三版交了多少页"},
		{nanAn, "outline-markdown-first", "目录大纲阶段先出 docx 还是 markdown"},
		{nanAn, "workspace-tidy-longdoc", "长篇方案的工作区怎么整理归档"},
		{hjOld, "huangjia-project-schedule", "黄甲项目的工期是多久，什么时候开工"},
		{hjOld, "huangjia-project-units", "黄甲项目参建单位的全称和 logo 要求"},
	}
	for _, tg := range targets {
		se := env.sessionFor(t, tg.ws, "")
		e, ok := se.Get(tg.name)
		if !ok {
			t.Fatalf("找不到条目 %s", tg.name)
		}
		full := []rune(embedText(&e))
		t.Logf("== %s（全文 %d 字）× 问句「%s」", tg.name, len(full), tg.q)
		for _, n := range []int{100, 200, 300, 400, 500, 600, 700, 800, 1000, 1200, 1500, 2000} {
			if n > len(full) && n != 2000 {
				continue
			}
			text := string(full)
			if n < len(full) {
				text = string(full[:n])
			}
			score, tokens := rawRerank(t, engine, tg.q, text)
			t.Logf("   截到 %4d 字（实际 %4d）：精排分 %7.3f  prompt_tokens %d", n, len([]rune(text)), score, tokens)
		}
	}
}

// rawRerank 直接打引擎的 /v1/rerank，拿分数与 prompt_tokens。
func rawRerank(t *testing.T, engine, query, doc string) (float64, int) {
	t.Helper()
	body, _ := json.Marshal(map[string]any{"model": "bge-reranker-v2-m3", "query": query, "documents": []string{doc}, "top_n": 1})
	resp, err := http.Post(engine+"/v1/rerank", "application/json", bytes.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	var out struct {
		Results []struct {
			Index          int     `json:"index"`
			RelevanceScore float64 `json:"relevance_score"`
		} `json:"results"`
		Usage struct {
			PromptTokens int `json:"prompt_tokens"`
		} `json:"usage"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil || len(out.Results) != 1 {
		t.Fatalf("rerank 响应异常：%v %+v", err, out)
	}
	return out.Results[0].RelevanceScore, out.Usage.PromptTokens
}
