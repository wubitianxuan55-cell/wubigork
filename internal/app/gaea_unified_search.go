package app

import (
	"context"
	"strings"

	"github.com/gaea/gaea/internal/gaea/mnemo"
	"github.com/gaea/gaea/internal/gaea/spaces"
	"github.com/gaea/gaea/internal/gaea/wssearch"
)

// UnifiedSearchView 是统一检索入口（T5-6）的返回视图：一次搜索同时出
// 「关键词全文 + 语义跨库」两组结果，前端一个搜索框两段展示。
// 四组：keyword（工作区全文）+ semantic（跨库语义）+ memory（记忆命中）+
// files（文件语义命中）——hub 搜索由「4 绑定前端拼装」收敛为「1 绑定后端聚合」。
type UnifiedSearchView struct {
	// Keyword 是工作区关键词全文命中（轻量 RAG，与 WorkspaceSearchHit 一致）。
	Keyword []WorkspaceSearchHit `json:"keyword"`
	// Semantic 是跨库语义命中（file）；embedding 不可用时为空数组而 Keyword
	// 照常（与现有降级行为一致）。
	Semantic []SemanticHitView `json:"semantic"`
	// Memory 是记忆命中（2026-11-29 记忆体系重建：取代原 Brain 三脑命中）。走
	// mnemo 的混合检索；记忆库不可用或没有命中时为空数组，不报错。
	Memory []MemHitView `json:"memory"`
	// Files 是工作区文件语义命中（path/score/snippet）；embedding 不可用时为空数组。
	Files []FileSemanticHit `json:"files"`
}

// workspaceSearchHits 工作区关键词全文检索：统一检索入口的关键词组。
func (a *App) workspaceSearchHits(query string, topN int) []WorkspaceSearchHit {
	hits := wssearch.Search(gaeaCwd(), query, topN)
	if len(hits) == 0 {
		return []WorkspaceSearchHit{}
	}
	out := make([]WorkspaceSearchHit, 0, len(hits))
	for _, h := range hits {
		out = append(out, WorkspaceSearchHit{
			Path:      h.Path,
			Name:      h.Name,
			Size:      h.Size,
			ModTime:   h.ModTime,
			Score:     h.Score,
			Snippet:   h.Snippet,
			Truncated: h.Truncated,
			Skipped:   h.Skipped,
		})
	}
	return out
}

// semanticSearchHits 跨库统一语义检索的共用私有实现（统一入口复用，T5-6）：
// 实现收敛到 gaea_semantic_search.go 的按需/缓存版 semanticSearchHitsOnDemand
// （T7-3：避免每查询先 Ensure 全量扫描）。
func (a *App) semanticSearchHits(query string, topN int) ([]SemanticHitView, error) {
	return a.semanticSearchHitsOnDemand(query, topN)
}

// memorySearchHits 统一检索的记忆组：工位（scope 非 play）查办公板块、乐园查
// 聊天板块——跨板块没有查询入口。记忆库不可用或检索失败时返回空数组而不报错
// （hub 搜索降级为 keyword/semantic/files 三组照常）。
func (a *App) memorySearchHits(query, scope string, topN int) []MemHitView {
	out := []MemHitView{}
	st := a.memoryStore()
	if st == nil {
		return out
	}
	board := mnemo.BoardOffice
	if scope == spaces.SpacePlay {
		board = mnemo.BoardChat
	}
	hits, err := st.Search(context.Background(), mnemo.Filter{Board: board}, query, topN)
	if err != nil {
		return out
	}
	info := memWorkspaces(st, board)
	for i := range hits {
		h := &hits[i]
		if memHidden(&h.Entry, info) {
			continue
		}
		out = append(out, MemHitView{
			Entry: memEntryView(&h.Entry, info), Score: h.Score, Dense: h.Dense, DenseRank: h.DenseRank,
			SparseRank: h.SparseRank, Coverage: h.Coverage, RerankScore: h.RerankScore, Reranked: h.Reranked,
		})
	}
	return out
}

// searchScope 归一统一检索 scope（S1.2 B）：仅 "work"/"play" 是空间过滤态，
// 其余（含 "" 与非法值）一律回退 "" = 全部/旧行为——后端不把 "" 归一成
// work，space.mode=off 平铺形态的旧数据在缺省调用下保持全量可见；scope=""
// =全部仅显式选择时由前端传入（C 步）。
func searchScope(scope string) string {
	if spaces.Valid(scope) {
		return scope
	}
	return ""
}

// filterSemanticHitsByScope 语义命中后过滤（S1.2 B）。**严禁按空间过滤索引
// 源**：semantic_vectors 是共享索引且无空间列，Ensure/Stale 以「向量条数
// == 源文档数」判定就绪——按空间砍源会让另一空间的向量被 Stale(keep) 物理删
// 除（设计 §风险「semantic Stale 陷阱」，最高危），因此只在最终 hits 上按
// kind 映射过滤：
//   - knowledge / file：不过滤——两库当前只在 work 语义落库、无 play 侧数据
//     可漏（红线「工位搜不到乐园记忆」由记忆组按板块取数保证）；
//   - 未知 kind：保守丢弃（fail-closed 宁缺毋漏；scope="" 不走本过滤）。
//
// 2026-11-29 记忆体系重建后办公记忆不再入这份索引（记忆走 mnemo）。
func (a *App) filterSemanticHitsByScope(hits []SemanticHitView, scope string) []SemanticHitView {
	if scope == "" || len(hits) == 0 {
		return hits
	}
	out := make([]SemanticHitView, 0, len(hits))
	for _, h := range hits {
		switch h.Kind {
		case "knowledge", "file":
			out = append(out, h) // 不过滤：共享源，无 play 侧数据
		}
	}
	return out
}

// GaeaUnifiedSearch 统一检索入口（T5-6）：一个搜索框同时出「关键词全文 +
// 语义跨库」两组结果。四组：keyword（工作区全文）+ semantic（跨库语义）+
// memory（记忆命中）+ files（文件语义命中）。
// 内部串行调用现有各域检索的共用私有实现；空 query 返回空视图；
// embedding 不可用时 semantic/files 为空数组而 keyword/memory 照常。
//
// S1.2 B 读端隔离器：scope 为可变参（保持既有两参调用兼容——Wails 反射
// Call 对变参安全）。四组过滤语义：
//   - keyword / files：共享工作区面不过滤（与旧行为一致；.gaea/play/exports
//     已并入 wssearch 噪音规则，play 交付物不进检索面）；
//   - memory：按板块取数（工位 = 办公，乐园 = 聊天）；
//   - semantic：只对最终 hits 后过滤（严禁动索引源，见
//     filterSemanticHitsByScope 注释）。
func (a *App) GaeaUnifiedSearch(query string, topN int, scope ...string) (UnifiedSearchView, error) {
	sc := ""
	if len(scope) > 0 {
		sc = searchScope(scope[0]) // 只取首个 scope；未传 = "" = 全部/旧行为
	}
	view := UnifiedSearchView{
		Keyword:  []WorkspaceSearchHit{},
		Semantic: []SemanticHitView{},
		Memory:   []MemHitView{},
		Files:    []FileSemanticHit{},
	}
	if strings.TrimSpace(query) == "" {
		return view, nil
	}
	// keyword / files 两组的 Path 都是办公工作区的相对路径（wssearch 与 fileindex.Scan
	// 的契约，TestWorkspaceSearchHits / TestScanAndExtract 钉住），所以这里不按路径
	// 再过滤别的根。原「tuwen 命中摘除」过滤对相对路径恒返回 false，是空转，
	// 2026-12-06 审计 AP5-17 删除。图文根（C:\AI\tuwen）与办公工作区不重叠，靠的
	// 是两边各自选目录——办公工作区若把图文根整个包进来，书稿会以相对路径进索引。
	view.Keyword = a.workspaceSearchHits(query, topN)
	if topN <= 0 {
		topN = 10
	}
	view.Memory = a.memorySearchHits(query, sc, topN)
	files, err := a.fileSemanticHits(query, topN)
	if err != nil {
		return view, err
	}
	if files != nil {
		view.Files = files
	}
	// 审计 P1 AP5-05：semantic 组与 file 组同用调用方 topN（此前固定 6/20）。
	sem, err := a.semanticSearchHits(query, topN)
	if err != nil {
		return view, err
	}
	view.Semantic = a.filterSemanticHitsByScope(sem, sc)
	if view.Semantic == nil {
		view.Semantic = []SemanticHitView{}
	}
	return view, nil
}
