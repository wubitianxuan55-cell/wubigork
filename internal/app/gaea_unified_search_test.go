package app

// 统一检索测试。2026-11-29 记忆体系重建后四组为 keyword / semantic / memory /
// files：记忆组走 mnemo 的混合检索（按板块取数），语义组只剩工作区资料（file）。

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/db"
	"github.com/gaea/gaea/internal/gaea/mnemo"
	"github.com/gaea/gaea/internal/gaea/retrieval"
	"github.com/gaea/gaea/internal/gaea/semantic"
)

// newUnifiedSearchEnv 搭建统一检索测试环境：临时用户目录 + mock embedding 服务
// + 临时 Hephaestus.db + 隔离记忆库（接同一个 mock 向量服务），不触碰真实库。
// 返回记忆库供用例播种。
func newUnifiedSearchEnv(t *testing.T) *mnemo.Store {
	t.Helper()
	home := t.TempDir()
	t.Setenv("USERPROFILE", home)
	t.Setenv("HOME", home)

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet {
			_, _ = w.Write([]byte(`{"data":[{"id":"bge-m3"}]}`))
			return
		}
		var req struct {
			Input []string `json:"input"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		data := make([]map[string]any, 0, len(req.Input))
		for i, s := range req.Input {
			vec := []float32{0, 0}
			if strings.Contains(s, "锤") || strings.Contains(s, "桩") {
				vec[0] = 1
			}
			if strings.Contains(s, "水泥") {
				vec[1] = 1
			}
			data = append(data, map[string]any{"index": i, "embedding": vec})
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
		ResetMnemoStoreForTest()
	})
	SetAppSemanticStoreForTest(semantic.Open(gdb))
	SetAppEmbedderForTest(retrieval.NewEmbedder(srv.URL, "bge-m3"))

	mem, err := mnemo.NewLocal(mnemo.LocalOptions{Root: t.TempDir(), EmbedBaseURL: srv.URL, EmbedModel: "bge-m3"})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = mem.Close() })
	SetMnemoStoreForTest(mem)
	return mem
}

func memNames(hits []MemHitView) map[string]bool {
	out := map[string]bool{}
	for _, h := range hits {
		out[h.Entry.Source+"/"+h.Entry.ID] = true
	}
	return out
}

// TestGaeaUnifiedSearch_Combined 组合结果正确性：一次调用同时返回关键词全文
// 命中（工作区文件）与记忆命中（两条办公记忆）；语义组不再出办公记忆。
func TestGaeaUnifiedSearch_Combined(t *testing.T) {
	t.Chdir(t.TempDir())
	if err := os.MkdirAll("docs", 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile("docs/方案.md", []byte("振动锤选型要点：需匹配地质条件。"), 0o644); err != nil {
		t.Fatal(err)
	}
	mem := newUnifiedSearchEnv(t)
	board := mnemo.Loc{Board: mnemo.BoardOffice}
	for _, e := range []mnemo.Entry{
		{Name: "office-pile-rent", Title: "振动锤租赁台班", Summary: "租赁价格按台班计", Body: "租赁价格按台班计。", Type: mnemo.TypeProject},
		{Name: "office-pile", Title: "打桩机械台账", Summary: "振动锤与静压桩机配置", Body: "记录现场机械调度。", Type: mnemo.TypeProject},
	} {
		if _, err := mem.Save(context.Background(), board, e); err != nil {
			t.Fatal(err)
		}
	}

	// 显式填充嵌入的 *core：embedding 未配置时 localSearchEmbedder 会走到
	// resolveHerdsmanSearchModel（读 a.engineMgr），零值 App 的 core 为 nil 会崩溃。
	a := &App{core: &core{}}
	view, err := a.GaeaUnifiedSearch("振动锤", 10)
	if err != nil {
		t.Fatalf("GaeaUnifiedSearch: %v", err)
	}

	// 关键词段：命中工作区文件 docs/方案.md
	kwHit := false
	for _, h := range view.Keyword {
		if h.Path == "docs/方案.md" {
			kwHit = true
			if !strings.Contains(h.Snippet, "振动锤") {
				t.Errorf("关键词片段应含查询词: %q", h.Snippet)
			}
		}
	}
	if !kwHit {
		t.Fatalf("关键词未命中 docs/方案.md: %+v", view.Keyword)
	}
	// 记忆段：两条办公记忆都命中，带来源板块与引用键。
	got := memNames(view.Memory)
	if !got["office/office-pile-rent"] || !got["office/office-pile"] {
		t.Fatalf("记忆组未命中两条办公记忆: %+v", view.Memory)
	}
	// 语义段只剩文件一路：不出办公记忆。
	for _, h := range view.Semantic {
		if h.Kind == "office" {
			t.Fatalf("语义组不应再出办公记忆（记忆走 mnemo）: %+v", view.Semantic)
		}
	}
	if view.Memory == nil || view.Semantic == nil || view.Files == nil {
		t.Fatal("四组都应为数组（非 nil），保证 JSON 序列化为 []")
	}
}

// TestGaeaUnifiedSearch_EmptyQuery 空 query 返回空视图（四组均为空数组），不报错。
func TestGaeaUnifiedSearch_EmptyQuery(t *testing.T) {
	a := &App{core: &core{}}
	view, err := a.GaeaUnifiedSearch("", 10)
	if err != nil {
		t.Fatalf("空 query 不应报错: %v", err)
	}
	if len(view.Keyword) != 0 || len(view.Semantic) != 0 || len(view.Memory) != 0 || len(view.Files) != 0 {
		t.Fatalf("空 query 应返回空视图: %+v", view)
	}
	if view.Keyword == nil || view.Semantic == nil || view.Memory == nil || view.Files == nil {
		t.Fatalf("空 query 也应返回空数组（非 nil，JSON 序列化为 []）: %+v", view)
	}
	view2, err := a.GaeaUnifiedSearch("   ", 10)
	if err != nil {
		t.Fatalf("空白 query 不应报错: %v", err)
	}
	if len(view2.Keyword) != 0 || len(view2.Semantic) != 0 || len(view2.Memory) != 0 || len(view2.Files) != 0 {
		t.Fatalf("空白 query 应返回空视图: %+v", view2)
	}
}

// TestGaeaUnifiedSearch_EmbeddingUnavailable embedding 不可用降级：
// semantic 为空数组而 keyword / memory 照常返回（记忆走字面臂）。
func TestGaeaUnifiedSearch_EmbeddingUnavailable(t *testing.T) {
	t.Chdir(t.TempDir())
	if err := os.MkdirAll("docs", 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile("docs/成本测算.md", []byte("本项目成本测算总金额为 100 万元。"), 0o644); err != nil {
		t.Fatal(err)
	}
	mem := newUnifiedSearchEnv(t)
	if _, err := mem.Save(context.Background(), mnemo.Loc{Board: mnemo.BoardOffice}, mnemo.Entry{
		Name: "cost-note", Title: "成本测算口径", Summary: "成本测算按清单口径", Body: "成本测算按清单口径，不下浮。", Type: mnemo.TypeProject,
	}); err != nil {
		t.Fatal(err)
	}
	// 模拟 embedding 未配置/引擎未启动
	SetAppEmbedderForTest(nil)
	plain, err := mnemo.Open(mnemo.Options{Root: mem.Root()})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = plain.Close() })
	SetMnemoStoreForTest(plain)

	a := &App{core: &core{}}
	view, err := a.GaeaUnifiedSearch("成本测算", 10)
	if err != nil {
		t.Fatalf("embedding 不可用不应报错: %v", err)
	}
	if view.Semantic == nil || len(view.Semantic) != 0 {
		t.Fatalf("embedding 不可用时 semantic 应为空数组: %+v", view.Semantic)
	}
	kwHit := false
	for _, h := range view.Keyword {
		if h.Path == "docs/成本测算.md" {
			kwHit = true
		}
	}
	if !kwHit {
		t.Fatalf("embedding 不可用时关键词仍应命中: %+v", view.Keyword)
	}
	if !memNames(view.Memory)["office/cost-note"] {
		t.Fatalf("embedding 不可用时记忆仍应按字面命中: %+v", view.Memory)
	}
}

func scopeSemNames(hits []SemanticHitView) map[string]bool {
	out := map[string]bool{}
	for _, h := range hits {
		out[h.Kind+"/"+h.Name] = true
	}
	return out
}

// S1.2 B 读端隔离器：GaeaUnifiedSearch scope 过滤——工位（work）搜办公板块、
// 乐园（play）搜聊天板块，跨板块没有查询入口；file 恒为共享语义源不过滤；
// scope 缺省 "" 按工位处理。
func TestGaeaUnifiedSearchScopeIsolation(t *testing.T) {
	t.Chdir(t.TempDir())
	if err := os.MkdirAll("docs", 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile("docs/方案.md", []byte("振动锤选型要点：需匹配地质条件。"), 0o644); err != nil {
		t.Fatal(err)
	}
	mem := newUnifiedSearchEnv(t)
	a := &App{core: &core{}}
	// 文件向量（恒 work 的共享语义源）。文件向量由索引任务维护，检索只查已
	// 持久化的向量，所以这里直接预热 file kind
	if _, err := a.hubSemanticStore().Ensure(context.Background(), a.localSearchEmbedder(), "file", []semantic.Doc{
		{ID: "docs/pile-rent.md", Text: "振动锤租赁台班 按台班计租"},
	}); err != nil {
		t.Fatal(err)
	}
	// 办公板块一条、聊天板块一条（各在自己目录，互不可见）
	for _, e := range []struct {
		l mnemo.Loc
		v mnemo.Entry
	}{
		{mnemo.Loc{Board: mnemo.BoardOffice}, mnemo.Entry{Name: "office-pile", Title: "打桩机械台账", Summary: "振动锤与静压桩机配置", Body: "记录现场机械调度。", Type: mnemo.TypeProject}},
		{mnemo.Loc{Board: mnemo.BoardChat}, mnemo.Entry{Name: "chat-pile", Title: "乐园设备", Summary: "振动锤游戏机配置", Body: "游戏厅设备记录。", Type: mnemo.TypeProject}},
	} {
		if _, err := mem.Save(context.Background(), e.l, e.v); err != nil {
			t.Fatal(err)
		}
	}

	// ── scope=work：只见办公板块 ────────────────────────────────
	work, err := a.GaeaUnifiedSearch("振动锤", 10, "work")
	if err != nil {
		t.Fatalf("work scope: %v", err)
	}
	semWork := scopeSemNames(work.Semantic)
	if !semWork["file/docs/pile-rent.md"] {
		t.Fatalf("work scope 语义应含 file: %v", semWork)
	}
	memWork := memNames(work.Memory)
	if !memWork["office/office-pile"] {
		t.Fatalf("work scope 记忆组应见办公记忆: %v", memWork)
	}
	if memWork["chat/chat-pile"] {
		t.Fatalf("work scope 不得出现聊天板块记忆（隔离红线）: %v", memWork)
	}
	kwWork := false
	for _, h := range work.Keyword {
		if h.Path == "docs/方案.md" {
			kwWork = true
		}
	}
	if !kwWork {
		t.Fatalf("keyword 共享面 work 应命中: %+v", work.Keyword)
	}

	// ── scope=play：只见聊天板块；file 不过滤（共享源）──────────
	play, err := a.GaeaUnifiedSearch("振动锤", 10, "play")
	if err != nil {
		t.Fatalf("play scope: %v", err)
	}
	if semPlay := scopeSemNames(play.Semantic); !semPlay["file/docs/pile-rent.md"] {
		t.Fatalf("play scope file 不过滤（共享源）: %v", semPlay)
	}
	memPlay := memNames(play.Memory)
	if !memPlay["chat/chat-pile"] {
		t.Fatalf("play scope 记忆组应见聊天板块记忆: %v", memPlay)
	}
	if memPlay["office/office-pile"] {
		t.Fatalf("play scope 不得出现办公板块记忆: %v", memPlay)
	}

	// ── scope 缺省 "" 与非法值：都按工位处理 ─────────────────────
	for _, sc := range []string{"", "bogus"} {
		view, err := a.GaeaUnifiedSearch("振动锤", 10, sc)
		if err != nil {
			t.Fatalf("scope %q 不应报错: %v", sc, err)
		}
		if got := memNames(view.Memory); !got["office/office-pile"] || got["chat/chat-pile"] {
			t.Fatalf("scope %q 应等价工位（只见办公板块）: %v", sc, got)
		}
	}
}
