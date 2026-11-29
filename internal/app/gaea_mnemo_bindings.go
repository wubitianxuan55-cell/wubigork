package app

// gaea_mnemo_bindings.go — 记忆的浏览与管理绑定（2026-11-29 记忆体系从零重建）。
//
// 一套绑定，四处挂载：中枢（跨板块、跨工作区）与办公 / 文学 / 绘梦面板（本板块、
// 本工作区）都吃同一组 GaeaMemory* ——范围由入参决定，界面只是筛选不同。线格式
// 与共享浏览组件 components/memory 的 MemEntry / MemFilter / MemPage 对齐。
//
// 写入口只有这一处（界面手写直接存）和引擎里的 remember 工具（恒弹确认卡）。
// 每次写入之后刷新该板块引擎的可见集并排一条尾部提示（memoryChanged）。
//
// 隐私：文学板块的隐藏作品在列表、检索、连线里恒滤（与私密保护同一份清单）。

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	gaeaConfig "github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/mnemo"
	"github.com/gaea/gaea/internal/gaea/pins"
)

// ── 线格式 ──────────────────────────────────────────────────────────────

// MemSourceView 一个板块作为记忆来源的可用性与规模。
type MemSourceView struct {
	Key       string `json:"key"`
	Board     string `json:"board"`
	Label     string `json:"label"`
	Space     string `json:"space"`
	Available bool   `json:"available"`
	Writable  bool   `json:"writable"`
	Count     int    `json:"count"`
	StoreDir  string `json:"storeDir,omitempty"`
	Note      string `json:"note,omitempty"`
}

// MemEntryView 一条记忆（共享浏览组件的条目模型）。
type MemEntryView struct {
	Source  string   `json:"source"` // 板块键
	ID      string   `json:"id"`     // 引用键 = 文件名
	Title   string   `json:"title"`
	Summary string   `json:"summary"`
	Body    string   `json:"body,omitempty"`
	Type    string   `json:"type,omitempty"`
	Tags    []string `json:"tags,omitempty"`

	Board            string `json:"board"`
	Dir              string `json:"dir,omitempty"` // 归属目录键；空 = 板块级
	Level            string `json:"level"`         // board / workspace / unclaimed
	Workspace        string `json:"workspace,omitempty"`
	WorkspaceName    string `json:"workspaceName,omitempty"`
	WorkspaceCurrent bool   `json:"workspaceCurrent,omitempty"`
	WorkspaceBucket  string `json:"workspaceBucket,omitempty"`
	WorkspaceUnknown bool   `json:"workspaceUnknown,omitempty"`
	Mode             string `json:"mode,omitempty"`
	ModeLabel        string `json:"modeLabel,omitempty"`

	Status string `json:"status"`
	Pinned bool   `json:"pinned,omitempty"`
	Origin string `json:"origin,omitempty"`

	Session       string `json:"sourceSession,omitempty"`
	UseCount      int    `json:"useCount,omitempty"`
	LastUsed      string `json:"lastUsedAt,omitempty"`
	Created       string `json:"createdAt,omitempty"`
	Updated       string `json:"updatedAt,omitempty"`
	ArchivedAt    string `json:"archivedAt,omitempty"`
	InvalidAt     string `json:"invalidAt,omitempty"`
	InvalidReason string `json:"invalidReason,omitempty"`
	SupersededBy  string `json:"supersededBy,omitempty"`
}

// MemFilterView 取数范围：Sources = 板块键（空 = 全部）；Workspace = 工作区路径
// （空 = 全部归属）；Dirs 直接给目录键（"" = 板块级）；其余同 mnemo.Filter。
type MemFilterView struct {
	Sources   []string `json:"sources,omitempty"`
	Workspace string   `json:"workspace,omitempty"`
	Dirs      []string `json:"dirs,omitempty"`
	Mode      string   `json:"mode,omitempty"`
	Status    string   `json:"status,omitempty"`
	Type      string   `json:"type,omitempty"`
	Query     string   `json:"query,omitempty"`
	IDs       []string `json:"ids,omitempty"`
	Limit     int      `json:"limit,omitempty"`
	Offset    int      `json:"offset,omitempty"`
}

// MemPageView 一页记忆。
type MemPageView struct {
	Entries   []MemEntryView `json:"entries"`
	Total     int            `json:"total"`
	Limit     int            `json:"limit"`
	Offset    int            `json:"offset"`
	Truncated bool           `json:"truncated"`
	Notes     []string       `json:"notes"`
}

// MemWorkspaceView 一个归属目录（板块级 / 待认领 / 某个工作区）及其规模。
type MemWorkspaceView struct {
	Board   string `json:"board"`
	Key     string `json:"key"`
	Path    string `json:"path,omitempty"`
	Name    string `json:"name"`
	Level   string `json:"level"`
	Live    int    `json:"live"`
	Total   int    `json:"total"`
	Current bool   `json:"current,omitempty"`
	Hidden  bool   `json:"hidden,omitempty"`
}

// MemEntryDetailView 一条记忆的全文、旧版本与近邻。
type MemEntryDetailView struct {
	Entry     MemEntryView   `json:"entry"`
	Versions  []MemEntryView `json:"versions"`
	Neighbors []MemEntryView `json:"neighbors"`
}

// MemHitView 一次检索的命中（带各臂归因）。
type MemHitView struct {
	Entry       MemEntryView `json:"entry"`
	Score       float64      `json:"score"`
	Dense       float64      `json:"dense"`
	DenseRank   int          `json:"denseRank"`
	SparseRank  int          `json:"sparseRank"`
	Coverage    float64      `json:"coverage"`
	RerankScore float64      `json:"rerankScore"`
	Reranked    bool         `json:"reranked"`
}

// MemRecallView 一次检索的结果与降级说明。
type MemRecallView struct {
	Hits     []MemHitView `json:"hits"`
	Semantic bool         `json:"semantic"` // 本次有没有用上向量臂
	Rerank   bool         `json:"rerank"`   // 本次有没有用上本地精排
	Ms       int64        `json:"ms"`
	Note     string       `json:"note,omitempty"`
}

// MemBoardStatView 一个板块的规模。
type MemBoardStatView struct {
	Board      string `json:"board"`
	Label      string `json:"label"`
	Live       int    `json:"live"`
	Pinned     int    `json:"pinned"`
	Invalid    int    `json:"invalid"`
	Archived   int    `json:"archived"`
	BoardLevel int    `json:"boardLevel"`
	Unclaimed  int    `json:"unclaimed"`
	Workspaces int    `json:"workspaces"`
}

// MemOverviewView 中枢汇总（确定性计数，零 LLM）。记忆按板块计数；另带中枢里
// 两个非记忆库的规模（项目资料 = 工作区固定常用文件数；数据库 = 本设备聊天
// 会话数与上传附件数，当前 + 最近工作区），它们与记忆同住中枢首页。
type MemOverviewView struct {
	Root            string             `json:"root"`
	Enabled         bool               `json:"enabled"`
	Boards          []MemBoardStatView `json:"boards"`
	Health          mnemo.Health       `json:"health"`
	Unclaimed       int                `json:"unclaimed"`
	PinnedMaterials int                `json:"pinnedMaterials"`
	SessionCount    int                `json:"sessionCount"`
	UploadCount     int                `json:"uploadCount"`
	LatestUpdated   string             `json:"latestUpdated,omitempty"`
	Notes           []string           `json:"notes"`
}

// MemBoardSessionView 一个板块引擎此刻的记忆会话状态。聊天没有唯一的引擎实例，
// 每个带着记忆的角色会话各一行（Label 是角色名，WorkspacePath 是角色键）。
type MemBoardSessionView struct {
	Board         string            `json:"board"`
	Ready         bool              `json:"ready"`
	WorkspaceKey  string            `json:"workspaceKey,omitempty"`
	WorkspacePath string            `json:"workspacePath,omitempty"`
	Label         string            `json:"label,omitempty"`
	Mode          string            `json:"mode,omitempty"`
	ModeLabel     string            `json:"modeLabel,omitempty"`
	Visible       int               `json:"visible"`
	PrefixBytes   int               `json:"prefixBytes"`
	LastRecall    mnemo.RecallTrace `json:"lastRecall"`
}

// MemStatusView 记忆系统状态：检索后端健康 + 各板块会话。
type MemStatusView struct {
	Root    string                `json:"root"`
	Enabled bool                  `json:"enabled"`
	Health  mnemo.Health          `json:"health"`
	Boards  []MemBoardSessionView `json:"boards"`
}

// MemDocView 一份规则文档。
type MemDocView struct {
	Path     string `json:"path"`
	Scope    string `json:"scope"`
	Body     string `json:"body"`
	Bytes    int    `json:"bytes"`
	Writable bool   `json:"writable"`
}

// MemDocScopeView 一个可写的规则文档范围。
type MemDocScopeView struct {
	Scope string `json:"scope"`
	Path  string `json:"path"`
}

// MemDocsView 某板块当前会话的规则文档面。
type MemDocsView struct {
	Board   string            `json:"board"`
	Docs    []MemDocView      `json:"docs"`
	Scopes  []MemDocScopeView `json:"scopes"`
	Cwd     string            `json:"cwd,omitempty"`
	UserDir string            `json:"userDir,omitempty"`
}

// MemGraphNodeView 神经网络视图的节点（一条在用记忆）。
type MemGraphNodeView struct {
	ID       string `json:"id"` // board|dir|name
	Board    string `json:"board"`
	Dir      string `json:"dir,omitempty"`
	Title    string `json:"title"`
	Group    string `json:"group"` // 归属分组：板块级 / 工作区名 / 待认领
	Type     string `json:"type,omitempty"`
	UseCount int    `json:"useCount,omitempty"`
	Pinned   bool   `json:"pinned,omitempty"`
	Current  bool   `json:"current,omitempty"`
}

// MemGraphLinkView 神经网络视图的连线（两条记忆的向量相似度）。
type MemGraphLinkView struct {
	Source string  `json:"source"`
	Target string  `json:"target"`
	Sim    float64 `json:"sim"`
}

// MemGraphView 一个取数范围内的记忆网络。
type MemGraphView struct {
	Nodes    []MemGraphNodeView `json:"nodes"`
	Links    []MemGraphLinkView `json:"links"`
	Semantic bool               `json:"semantic"`
	Note     string             `json:"note,omitempty"`
}

// ── 取数范围与归属 ─────────────────────────────────────────────────────

const (
	memDefaultLimit   = 200
	memMaxLimit       = 1000
	memLevelBoard     = "board"
	memLevelWorkspace = "workspace"
	memLevelUnclaimed = "unclaimed"
)

var memBoardNotes = map[string]string{
	mnemo.BoardHuimeng: "绘梦暂无对话引擎，先留席位",
}

// memBoards 把前端给的来源清单归一成板块键；空 = 全部，按固定顺序。
func memBoards(sources []string) []string {
	if len(sources) == 0 {
		return mnemo.Boards()
	}
	var out []string
	seen := map[string]bool{}
	for _, raw := range sources {
		b, err := mnemo.NormalizeBoard(raw)
		if err != nil || seen[b] {
			continue
		}
		seen[b] = true
		out = append(out, b)
	}
	return out
}

// memScope 是一次取数落成的范围：每个板块一组目录键（nil = 该板块全部归属）。
type memScope struct {
	dirs map[string][]string
}

// memNoDir 是「给了工作区但对不回任何已知归属」时的取数范围：一个永远不会
// 存在的目录键。mnemo.Filter 的空目录清单等于「全部归属」，所以这里必须给一个
// 落空的键，才能做到什么都不取（也不按任意路径去读）。
const memNoDir = "no-matching-workspace-000"

// memResolve 把 MemFilterView 落成范围。Workspace 给的是工作区路径（或目录
// 键）：对回该板块已有的目录键；对不回就什么都不取。
func memResolve(st *mnemo.Store, f MemFilterView, boards []string) memScope {
	sc := memScope{dirs: map[string][]string{}}
	for _, b := range boards {
		switch {
		case len(f.Dirs) > 0:
			sc.dirs[b] = append([]string(nil), f.Dirs...)
		case strings.TrimSpace(f.Workspace) != "":
			ws := strings.TrimSpace(f.Workspace)
			sc.dirs[b] = []string{memNoDir}
			if wss, err := st.Workspaces(b); err == nil {
				for _, w := range wss {
					if strings.EqualFold(w.Key, ws) || (w.Path != "" && memSamePath(w.Path, ws)) {
						sc.dirs[b] = []string{w.Key}
						break
					}
				}
			}
		}
	}
	return sc
}

// memSamePath 工作区路径相等判定：Windows 大小写不敏感，其余平台敏感。
func memSamePath(a, b string) bool {
	x, y := filepath.Clean(a), filepath.Clean(b)
	if filepath.Separator == '\\' {
		return strings.EqualFold(x, y)
	}
	return x == y
}

// memWorkspaceInfo 一个板块的归属目录元数据：目录键 → 路径 / 名称，以及当前工作区键。
type memWorkspaceInfo struct {
	byDir map[string]mnemo.Workspace
	cur   string // 当前工作区的目录键；"" = 无
}

func memWorkspaces(st *mnemo.Store, board string) memWorkspaceInfo {
	info := memWorkspaceInfo{byDir: map[string]mnemo.Workspace{}}
	if wss, err := st.Workspaces(board); err == nil {
		for _, w := range wss {
			info.byDir[w.Key] = w
		}
	}
	if ws := boardWorkspace(board); ws != "" {
		key := mnemo.WorkspaceKey(ws)
		info.cur = key
		// Windows 路径不分大小写：目录键的大小写可能与路径算出的不同，对回已有目录。
		for k := range info.byDir {
			if strings.EqualFold(k, key) {
				info.cur = k
				break
			}
		}
	}
	return info
}

// memHiddenBooksOverride 是测试注入的隐藏作品名清单（nil = 读私密保护的真实清单）。
var memHiddenBooksOverride []string

// memBookHidden 报告一本作品（工作区目录名）是否在隐藏清单里。清单与文学私密
// 保护同一份（wenxuePrivacyHiddenBooks）：面板里隐藏了的，记忆里也不许露。
func memBookHidden(name string) bool {
	names := memHiddenBooksOverride
	if names == nil {
		names = wenxuePrivacyHiddenBooks()
	}
	for _, n := range names {
		if strings.TrimSpace(n) != "" && strings.EqualFold(strings.TrimSpace(n), name) {
			return true
		}
	}
	return false
}

// memHidden 报告一条记忆是否属于隐藏作品（只对文学板块的工作区级条目生效；
// 板块级条目对全部作品生效，待认领不属于任何作品）。
func memHidden(e *mnemo.Entry, info memWorkspaceInfo) bool {
	if e.Loc.Board != mnemo.BoardWenxue || e.Loc.Dir == "" || e.Loc.Dir == mnemo.DirUnclaimed {
		return false
	}
	return memBookHidden(info.byDir[e.Loc.Dir].Name)
}

// memEntryView 把一条记忆落成线格式。
func memEntryView(e *mnemo.Entry, info memWorkspaceInfo) MemEntryView {
	v := MemEntryView{
		Source: e.Loc.Board, ID: e.Name, Board: e.Loc.Board, Dir: e.Loc.Dir,
		Title: e.DisplayTitle(), Summary: e.Summary, Body: e.Body, Type: e.Type, Tags: e.Tags,
		Mode: e.Mode, ModeLabel: mnemo.ModeLabel(e.Mode), Status: e.Status(), Pinned: e.Pinned, Origin: e.Origin,
		Session: e.Session, UseCount: e.UseCount,
		LastUsed: fmtTimeOrEmpty(e.LastUsed), Created: fmtTimeOrEmpty(e.Created), Updated: fmtTimeOrEmpty(e.Updated),
		ArchivedAt: fmtTimeOrEmpty(e.ArchivedAt), InvalidAt: fmtTimeOrEmpty(e.InvalidAt),
		InvalidReason: e.InvalidReason, SupersededBy: e.SupersededBy,
	}
	if e.Mode == "" {
		v.ModeLabel = ""
	}
	switch e.Loc.Dir {
	case "":
		v.Level = memLevelBoard
	case mnemo.DirUnclaimed:
		v.Level = memLevelUnclaimed
		v.WorkspaceBucket, v.WorkspaceUnknown = e.Loc.Dir, true
	default:
		v.Level = memLevelWorkspace
		v.WorkspaceBucket = e.Loc.Dir
		w := info.byDir[e.Loc.Dir]
		v.Workspace, v.WorkspaceName = w.Path, w.Name
		if w.Path == "" {
			v.WorkspaceUnknown = true
		}
		v.WorkspaceCurrent = info.cur != "" && strings.EqualFold(info.cur, e.Loc.Dir)
	}
	return v
}

// memList 按范围取记忆（已做隐藏过滤、按更新时间倒序），同时返回被隐藏的条数。
func (a *App) memList(st *mnemo.Store, f MemFilterView, boards []string) ([]MemEntryView, int, error) {
	sc := memResolve(st, f, boards)
	views := []MemEntryView{}
	hidden := 0
	for _, b := range boards {
		entries, err := st.List(mnemo.Filter{Board: b, Dirs: sc.dirs[b], Status: f.Status, Type: f.Type, Mode: f.Mode, Query: f.Query})
		if err != nil {
			return nil, 0, err
		}
		info := memWorkspaces(st, b)
		for i := range entries {
			e := &entries[i]
			if len(f.IDs) > 0 && !memContains(f.IDs, e.Name) {
				continue
			}
			if memHidden(e, info) {
				hidden++
				continue
			}
			views = append(views, memEntryView(e, info))
		}
	}
	sort.SliceStable(views, func(i, j int) bool { return views[i].Updated > views[j].Updated })
	return views, hidden, nil
}

func memContains(list []string, v string) bool {
	for _, x := range list {
		if strings.EqualFold(strings.TrimSpace(x), v) {
			return true
		}
	}
	return false
}

func memPage(views []MemEntryView, hidden int, f MemFilterView) MemPageView {
	limit := f.Limit
	if limit <= 0 {
		limit = memDefaultLimit
	}
	if limit > memMaxLimit {
		limit = memMaxLimit
	}
	offset := f.Offset
	if offset < 0 || offset > len(views) {
		offset = len(views)
	}
	end := offset + limit
	if end > len(views) {
		end = len(views)
	}
	// 空页也要是空数组而不是 null（前端裸读 .length）。
	entries := make([]MemEntryView, 0, end-offset)
	entries = append(entries, views[offset:end]...)
	page := MemPageView{
		Entries: entries, Total: len(views),
		Limit: limit, Offset: offset, Truncated: end < len(views), Notes: []string{},
	}
	if hidden > 0 {
		page.Notes = append(page.Notes, fmt.Sprintf("已隐藏 %d 条属于隐藏作品的记忆", hidden))
	}
	return page
}

// ── 读 ──────────────────────────────────────────────────────────────────

// GaeaMemorySources 返回各板块作为记忆来源的可用性与规模。只读。
func (a *App) GaeaMemorySources() []MemSourceView {
	st := a.memoryStore()
	out := []MemSourceView{}
	for _, b := range mnemo.Boards() {
		v := MemSourceView{Key: b, Board: b, Label: mnemo.BoardLabel(b), Space: "shared", StoreDir: memoryRootDir(st, b), Note: memBoardNotes[b]}
		if st == nil {
			v.Note = "记忆库不可用（用户目录解析不了）"
		} else {
			v.Available, v.Writable = true, true
			if es, err := st.List(mnemo.Filter{Board: b}); err == nil {
				info := memWorkspaces(st, b)
				for i := range es {
					if !memHidden(&es[i], info) {
						v.Count++
					}
				}
			}
		}
		out = append(out, v)
	}
	return out
}

// GaeaMemoryEntries 按范围列记忆（分页）。只读。
func (a *App) GaeaMemoryEntries(f MemFilterView) (MemPageView, error) {
	st := a.memoryStore()
	if st == nil {
		return MemPageView{Entries: []MemEntryView{}, Limit: memDefaultLimit, Notes: []string{"记忆库不可用（用户目录解析不了）"}}, nil
	}
	boards := memBoards(f.Sources)
	views, hidden, err := a.memList(st, f, boards)
	if err != nil {
		return MemPageView{}, err
	}
	return memPage(views, hidden, f), nil
}

// GaeaMemoryWorkspaces 列一个板块的归属目录（板块级 / 待认领 / 各工作区）及规模。
func (a *App) GaeaMemoryWorkspaces(board string) ([]MemWorkspaceView, error) {
	b, err := mnemo.NormalizeBoard(board)
	if err != nil {
		return nil, err
	}
	st := a.memoryStore()
	if st == nil {
		return []MemWorkspaceView{}, nil
	}
	wss, err := st.Workspaces(b)
	if err != nil {
		return nil, err
	}
	cur := boardWorkspace(b)
	out := make([]MemWorkspaceView, 0, len(wss))
	for _, w := range wss {
		v := MemWorkspaceView{Board: b, Key: w.Key, Path: w.Path, Name: w.Name, Live: w.Live, Total: w.Total}
		switch w.Key {
		case "":
			v.Level, v.Name = memLevelBoard, "板块级（全部工作区）"
		case mnemo.DirUnclaimed:
			v.Level = memLevelUnclaimed
		default:
			v.Level = memLevelWorkspace
			v.Hidden = b == mnemo.BoardWenxue && memBookHidden(w.Name)
			v.Current = cur != "" && memSamePath(w.Path, cur)
		}
		out = append(out, v)
	}
	// 当前工作区还没有目录时补一行占位（面板要能往当前工作区新建条目）。
	if cur != "" {
		found := false
		for _, v := range out {
			if v.Current {
				found = true
				break
			}
		}
		if !found {
			out = append(out, MemWorkspaceView{Board: b, Key: mnemo.WorkspaceKey(cur), Path: cur, Name: filepath.Base(filepath.Clean(cur)), Level: memLevelWorkspace, Current: true})
		}
	}
	if b == mnemo.BoardChat {
		// 聊天以角色为工作区：每个角色都给一行（目录还没建的给占位），面板要能
		// 往本角色新建条目；不认识的现存目录照旧列出。
		out = append(out, chatPersonaWorkspaceRows(a.chatPersonas(), out)...)
	}
	return out, nil
}

// chatPersonaWorkspaceRows 给还没有目录行的角色补占位行（Key = 角色键折成的目录键，
// 与引擎开会话时用的同一算法）。
func chatPersonaWorkspaceRows(personas []chatPersona, have []MemWorkspaceView) []MemWorkspaceView {
	var out []MemWorkspaceView
	for _, p := range personas {
		key := mnemo.NamedWorkspaceKey(p.ID)
		if key == "" {
			continue
		}
		seen := false
		for _, v := range have {
			if v.Level == memLevelWorkspace && strings.EqualFold(v.Key, key) {
				seen = true
				break
			}
		}
		if !seen {
			out = append(out, MemWorkspaceView{Board: mnemo.BoardChat, Key: key, Path: p.ID, Name: p.Label, Level: memLevelWorkspace})
		}
	}
	return out
}

// GaeaMemoryEntry 读一条记忆的全文、旧版本与近邻。
func (a *App) GaeaMemoryEntry(source, dir, name string) (MemEntryDetailView, error) {
	st := a.memoryStore()
	if st == nil {
		return MemEntryDetailView{}, fmt.Errorf("记忆库不可用")
	}
	b, err := mnemo.NormalizeBoard(source)
	if err != nil {
		return MemEntryDetailView{}, err
	}
	l := mnemo.Loc{Board: b, Dir: dir}
	e, err := st.Get(l, name)
	if err != nil {
		return MemEntryDetailView{}, err
	}
	info := memWorkspaces(st, b)
	if memHidden(&e, info) {
		return MemEntryDetailView{}, mnemo.ErrNotFound // 隐藏作品的记忆按不存在处理
	}
	out := MemEntryDetailView{Entry: memEntryView(&e, info), Versions: []MemEntryView{}, Neighbors: []MemEntryView{}}
	if vers, err := st.Versions(l, e.Name); err == nil {
		for i := range vers {
			v := memEntryView(&vers[i], info)
			v.Status = "history"
			out.Versions = append(out.Versions, v)
		}
	}
	if e.Live() {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		if sim, err := st.Neighbors(ctx, l, e, 6); err == nil {
			for i := range sim {
				if sim[i].Loc == e.Loc && sim[i].Name == e.Name {
					continue
				}
				out.Neighbors = append(out.Neighbors, memEntryView(&sim[i].Entry, info))
			}
		}
	}
	return out, nil
}

// GaeaMemoryRecall 在范围内做混合检索（与逐轮召回同一条管线），带各臂归因与
// 降级说明。面板搜索与「召回轨迹」用。
func (a *App) GaeaMemoryRecall(f MemFilterView, query string, limit int) (MemRecallView, error) {
	st := a.memoryStore()
	if st == nil {
		return MemRecallView{}, fmt.Errorf("记忆库不可用")
	}
	if strings.TrimSpace(query) == "" {
		return MemRecallView{Hits: []MemHitView{}}, nil
	}
	boards := memBoards(f.Sources)
	sc := memResolve(st, f, boards)
	start := time.Now()
	// 跨板块没有合并打分：逐板块各检索一次（每次至多 limit 条），再按分值并排。
	var hits []mnemo.Hit
	for _, b := range boards {
		hs, err := st.Search(context.Background(), mnemo.Filter{Board: b, Dirs: sc.dirs[b], Status: f.Status, Type: f.Type, Mode: f.Mode}, query, limit)
		if err != nil {
			return MemRecallView{}, err
		}
		hits = append(hits, hs...)
	}
	sort.SliceStable(hits, func(i, j int) bool { return hits[i].Score > hits[j].Score })
	out := MemRecallView{Hits: []MemHitView{}, Ms: time.Since(start).Milliseconds()}
	for i := range hits {
		h := &hits[i]
		info := memWorkspaces(st, h.Loc.Board)
		if memHidden(&h.Entry, info) {
			continue
		}
		out.Hits = append(out.Hits, MemHitView{
			Entry: memEntryView(&h.Entry, info), Score: h.Score, Dense: h.Dense, DenseRank: h.DenseRank,
			SparseRank: h.SparseRank, Coverage: h.Coverage, RerankScore: h.RerankScore, Reranked: h.Reranked,
		})
	}
	if n := limit; n > 0 && len(out.Hits) > n {
		out.Hits = out.Hits[:n]
	}
	hl := st.Health(context.Background())
	out.Semantic, out.Rerank = hl.EmbedAvailable, hl.RerankAvailable
	if !out.Semantic {
		out.Note = "语义检索不可用（本地向量引擎未起）：本次只按字面匹配"
	} else if !out.Rerank {
		out.Note = "本地精排不可用：本次按融合名次排序"
	}
	return out, nil
}

// GaeaMemoryOverview 中枢汇总（确定性计数）。
func (a *App) GaeaMemoryOverview() MemOverviewView {
	v := MemOverviewView{Boards: []MemBoardStatView{}, Notes: []string{}, Enabled: memoryEnabled()}
	// 两个非记忆库的规模与记忆库是否可用无关，恒给。
	v.PinnedMaterials, v.SessionCount, v.UploadCount = memHubLibraryCounts()
	st := a.memoryStore()
	if st == nil {
		v.Notes = append(v.Notes, "记忆库不可用（用户目录解析不了）")
		for _, b := range mnemo.Boards() {
			v.Boards = append(v.Boards, MemBoardStatView{Board: b, Label: mnemo.BoardLabel(b)})
		}
		return v
	}
	v.Root = st.Root()
	var latest time.Time
	for _, b := range mnemo.Boards() {
		es, err := st.List(mnemo.Filter{Board: b, Status: mnemo.StatusAll})
		if err != nil {
			continue
		}
		info := memWorkspaces(st, b)
		stat := MemBoardStatView{Board: b, Label: mnemo.BoardLabel(b)}
		seen := map[string]bool{}
		for i := range es {
			if memHidden(&es[i], info) {
				continue
			}
			switch es[i].Status() {
			case mnemo.StatusArchived:
				stat.Archived++
			case mnemo.StatusInvalid:
				stat.Invalid++
			default:
				stat.Live++
				if es[i].Pinned {
					stat.Pinned++
				}
			}
			switch es[i].Loc.Dir {
			case "":
				stat.BoardLevel++
			case mnemo.DirUnclaimed:
				stat.Unclaimed++
			default:
				if !seen[es[i].Loc.Dir] {
					seen[es[i].Loc.Dir] = true
					stat.Workspaces++
				}
			}
			if es[i].Updated.After(latest) {
				latest = es[i].Updated
			}
		}
		v.Unclaimed += stat.Unclaimed
		v.Boards = append(v.Boards, stat)
	}
	if v.Unclaimed > 0 {
		v.Notes = append(v.Notes, fmt.Sprintf("有 %d 条记忆待认领（导入时对不回工作区），在「归属」里搬到现在的工作区", v.Unclaimed))
	}
	if !latest.IsZero() {
		v.LatestUpdated = latest.Format("2006-01-02 15:04")
	}
	v.Health = st.Health(context.Background())
	return v
}

// memHubLibraryCounts 是中枢里两个非记忆库的规模：项目资料（当前工作区固定
// 常用文件数）与数据库（跨工作区走查会话 / 附件目录，只 stat 不读内容）。
func memHubLibraryCounts() (pinned, sessions, uploads int) {
	if paths, err := pins.Load(gaeaCwd()); err == nil {
		pinned = len(paths)
	}
	for _, root := range databaseRoots() {
		active, archived, _, _ := walkSessionFiles(gaeaConfig.WorkspaceSessionDir(root, ""))
		sessions += active + archived
		ups, _, _ := statUploadsDir(filepath.Join(root, ".gaea", "uploads"))
		uploads += ups
	}
	return pinned, sessions, uploads
}

// GaeaMemoryStatus 记忆系统状态：检索后端健康与各板块引擎的记忆会话。
func (a *App) GaeaMemoryStatus() MemStatusView {
	v := MemStatusView{Boards: []MemBoardSessionView{}}
	st := a.memoryStore()
	if st != nil {
		v.Root = st.Root()
		v.Health = st.Health(context.Background())
	}
	v.Enabled = memoryEnabled()
	for _, b := range mnemo.Boards() {
		if b == mnemo.BoardChat {
			// 聊天按角色会话各一行；一个都还没建时给一行未就绪的占位。
			if rows := chatMemorySessionsView(); len(rows) > 0 {
				v.Boards = append(v.Boards, rows...)
			} else {
				v.Boards = append(v.Boards, MemBoardSessionView{Board: b})
			}
			continue
		}
		s := MemBoardSessionView{Board: b}
		if c := boardCtrl(b); c != nil {
			if se := c.Memory(); se != nil {
				s.Ready = true
				s.WorkspaceKey = se.WorkspaceKey()
				if s.WorkspaceKey != "" {
					s.WorkspacePath = mnemoUnslug(s.WorkspaceKey)
				}
				s.Mode = se.Mode()
				s.ModeLabel = mnemo.ModeLabel(s.Mode)
				s.Visible = len(se.Visible())
				s.PrefixBytes = len(se.Prefix())
				s.LastRecall = se.LastRecall()
			}
		}
		v.Boards = append(v.Boards, s)
	}
	return v
}

// GaeaMemoryGraph 返回范围内的记忆网络：节点是在用记忆，连线是向量相似度
// （神经网络视图）。没有向量引擎时只有节点。
func (a *App) GaeaMemoryGraph(f MemFilterView, minSim float64, maxPer int) (MemGraphView, error) {
	st := a.memoryStore()
	if st == nil {
		return MemGraphView{}, fmt.Errorf("记忆库不可用")
	}
	boards := memBoards(f.Sources)
	sc := memResolve(st, f, boards)
	v := MemGraphView{Nodes: []MemGraphNodeView{}, Links: []MemGraphLinkView{}}
	keep := map[mnemo.LocName]bool{}
	for _, b := range boards {
		es, err := st.List(mnemo.Filter{Board: b, Dirs: sc.dirs[b], Mode: f.Mode, Type: f.Type, Query: f.Query})
		if err != nil {
			return MemGraphView{}, err
		}
		info := memWorkspaces(st, b)
		for i := range es {
			e := &es[i]
			if !e.Live() || memHidden(e, info) {
				continue
			}
			keep[mnemo.LocName{Board: b, Dir: e.Loc.Dir, Name: e.Name}] = true
			group := "板块级"
			switch e.Loc.Dir {
			case mnemo.DirUnclaimed:
				group = "待认领"
			case "":
			default:
				group = info.byDir[e.Loc.Dir].Name
			}
			v.Nodes = append(v.Nodes, MemGraphNodeView{
				ID: memNodeID(b, e.Loc.Dir, e.Name), Board: b, Dir: e.Loc.Dir, Title: e.DisplayTitle(),
				Group: group, Type: e.Type, UseCount: e.UseCount, Pinned: e.Pinned,
				Current: e.Loc.Dir != "" && e.Loc.Dir != mnemo.DirUnclaimed && strings.EqualFold(info.cur, e.Loc.Dir),
			})
		}
	}
	if minSim <= 0 {
		minSim = 0.5
	}
	for _, b := range boards {
		// 连线只在同一板块内找（跨板块互不可见，没有连的理由）。
		pairs, err := st.SimilarPairs(mnemo.Filter{Board: b, Dirs: sc.dirs[b], Mode: f.Mode, Type: f.Type, Query: f.Query}, minSim, maxPer)
		if err != nil {
			return MemGraphView{}, err
		}
		for _, p := range pairs {
			if keep[p.A] && keep[p.B] {
				v.Links = append(v.Links, MemGraphLinkView{Source: memNodeID(p.A.Board, p.A.Dir, p.A.Name), Target: memNodeID(p.B.Board, p.B.Dir, p.B.Name), Sim: p.Sim})
			}
		}
	}
	v.Semantic = len(v.Links) > 0
	if !v.Semantic && len(v.Nodes) > 1 {
		v.Note = "暂无相似连线：本地向量引擎未起，或条目之间相似度都低于阈值"
	}
	return v, nil
}

func memNodeID(board, dir, name string) string { return board + "|" + dir + "|" + name }

// GaeaMemoryNeighbors 存前查近邻：面板新建 / 编辑时先看可见范围里有没有几乎
// 同样的条目。draft 的 Source / Dir 决定落点与范围。
func (a *App) GaeaMemoryNeighbors(draft MemEntryView) ([]MemEntryView, error) {
	st := a.memoryStore()
	if st == nil {
		return nil, fmt.Errorf("记忆库不可用")
	}
	b, err := mnemo.NormalizeBoard(draft.Source)
	if err != nil {
		return nil, err
	}
	level := memLevelWorkspace
	if draft.Level == memLevelBoard {
		level = memLevelBoard
	}
	se := boardCtrl(b)
	var cands []mnemo.Similar
	if se != nil && se.Memory() != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		cands, err = se.Memory().Neighbors(ctx, level, mnemo.Entry{
			Name: draft.ID, Title: draft.Title, Summary: draft.Summary, Body: draft.Body, Mode: draft.Mode,
		}, 6)
	} else {
		l := mnemo.Loc{Board: b, Dir: draft.Dir}
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		cands, err = st.Neighbors(ctx, l, mnemo.Entry{
			Name: draft.ID, Title: draft.Title, Summary: draft.Summary, Body: draft.Body, Mode: draft.Mode,
		}, 6)
	}
	if err != nil {
		return nil, err
	}
	info := memWorkspaces(st, b)
	out := []MemEntryView{}
	for i := range cands {
		out = append(out, memEntryView(&cands[i].Entry, info))
	}
	return out, nil
}

// GaeaMemoryDocs 返回某板块当前会话加载的规则文档与可写范围。引擎未就绪时报错。
func (a *App) GaeaMemoryDocs(board string) (MemDocsView, error) {
	b, err := mnemo.NormalizeBoard(board)
	if err != nil {
		return MemDocsView{}, err
	}
	if b == mnemo.BoardChat || b == mnemo.BoardHuimeng {
		return MemDocsView{}, fmt.Errorf("%s板块没有规则文档", mnemo.BoardLabel(b))
	}
	c := boardCtrl(b)
	if c == nil || c.Memory() == nil {
		return MemDocsView{}, fmt.Errorf("%s引擎未就绪（或记忆总开关关闭）", mnemo.BoardLabel(b))
	}
	docs := c.Memory().Docs()
	v := MemDocsView{Board: b, Docs: []MemDocView{}, Scopes: []MemDocScopeView{}, Cwd: docs.CWD, UserDir: docs.UserDir}
	for _, d := range docs.List {
		v.Docs = append(v.Docs, MemDocView{Path: d.Path, Scope: d.Scope, Body: d.Body, Bytes: len(d.Body), Writable: true})
	}
	for _, sc := range docs.Scopes() {
		if p := docs.Path(sc); p != "" {
			v.Scopes = append(v.Scopes, MemDocScopeView{Scope: string(sc), Path: p})
		}
	}
	return v, nil
}

// ── 写 ──────────────────────────────────────────────────────────────────

// memStoreFor 取记忆库；不可用返回统一错误。
func (a *App) memStoreFor() (*mnemo.Store, error) {
	st := a.memoryStore()
	if st == nil {
		return nil, fmt.Errorf("记忆库不可用（用户目录解析不了）")
	}
	return st, nil
}

// memLoc 归一 (板块, 目录键)。
func memLoc(source, dir string) (mnemo.Loc, error) {
	b, err := mnemo.NormalizeBoard(source)
	if err != nil {
		return mnemo.Loc{}, err
	}
	return mnemo.Loc{Board: b, Dir: strings.TrimSpace(dir)}, nil
}

// GaeaMemorySave 新建或更新一条记忆（界面手写直接存）。落点：给了目录照办；
// 没给目录时，这条已存在（当前工作区 → 板块级）就原地更新，新条目默认落当前
// 工作区（指明 level=board 或板块没有工作区则落板块级）。同名同目录 = 更新，
// 旧版本留底；落盘前脱敏。
func (a *App) GaeaMemorySave(v MemEntryView) (MemEntryView, error) {
	st, err := a.memStoreFor()
	if err != nil {
		return MemEntryView{}, err
	}
	board, err := mnemo.NormalizeBoard(v.Source)
	if err != nil {
		return MemEntryView{}, err
	}
	name := mnemo.NormalizeName(v.ID)
	if name == "" {
		return MemEntryView{}, fmt.Errorf("记忆名称不合法（汉字 / 小写字母 / 数字 / 连字符）")
	}
	info := memWorkspaces(st, board)
	dir := strings.TrimSpace(v.Dir)
	if dir == "" {
		switch {
		case info.cur != "" && memExists(st, mnemo.Loc{Board: board, Dir: info.cur}, name):
			dir = info.cur
		case memExists(st, mnemo.Loc{Board: board}, name):
			dir = ""
		case v.Level == memLevelBoard || info.cur == "":
			dir = ""
		default:
			dir = info.cur
		}
	}
	l := mnemo.Loc{Board: board, Dir: dir}
	if err := memEnsureWorkspaceDir(st, l, boardWorkspace(board)); err != nil {
		return MemEntryView{}, err
	}
	e := mnemo.Entry{
		Name: name, Title: v.Title, Summary: v.Summary, Body: v.Body, Type: v.Type,
		Mode: v.Mode, Pinned: v.Pinned, Tags: v.Tags,
	}
	verb := "Saved memory"
	if old, err := st.Get(l, name); err == nil {
		if err := memGuardHidden(st, l, name); err != nil {
			return MemEntryView{}, err
		}
		e.Created, e.Origin, e.Session = old.Created, old.Origin, old.Session
		verb = "Updated memory"
	} else if !errors.Is(err, mnemo.ErrNotFound) {
		return MemEntryView{}, err
	} else {
		// 新条目的来路照界面给的记：面板手写是 manual；模型经 remember 提出、用户
		// 在聊天里存下便签的那条是 agent（提出的是模型，确认并存下的是用户）。
		e.Origin = mnemo.OriginManual
		if mnemo.NormalizeOrigin(v.Origin) == mnemo.OriginAgent {
			e.Origin = mnemo.OriginAgent
		}
		e.Session = strings.TrimSpace(v.Session)
	}
	saved, err := st.Save(context.Background(), l, e)
	if err != nil {
		var taken *mnemo.NameTakenError
		if errors.As(err, &taken) {
			return MemEntryView{}, fmt.Errorf("可见范围内已有同名记忆（%s）——换一个名称", taken.At)
		}
		return MemEntryView{}, err
	}
	saved, _ = st.Get(l, saved.Name)
	a.memoryChanged(l.Board, fmt.Sprintf("%s %q: %s", verb, saved.Name, strings.Join(strings.Fields(saved.Summary), " ")))
	return memEntryView(&saved, memWorkspaces(st, l.Board)), nil
}

// memExists 报告某个归属目录里有没有这条记忆。
func memExists(st *mnemo.Store, l mnemo.Loc, name string) bool {
	_, err := st.Get(l, name)
	return err == nil
}

// memEnsureWorkspaceDir 工作区目录还没有时先建好并落 _workspace.json（记真实
// 路径——由目录键逆推在路径带连字符时会切错）。板块级与待认领不动。
func memEnsureWorkspaceDir(st *mnemo.Store, l mnemo.Loc, wsPath string) error {
	if l.Dir == "" || l.Dir == mnemo.DirUnclaimed {
		return nil
	}
	dir := filepath.Join(st.Root(), l.Board, l.Dir)
	if _, err := os.Stat(dir); err == nil {
		return nil
	} else if !os.IsNotExist(err) {
		return err
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	if _, err := os.Stat(filepath.Join(dir, mnemo.FileWorkspaceMeta)); err == nil {
		return nil
	}
	path := strings.TrimSpace(wsPath)
	if path == "" {
		if u, ok := mnemo.UnslugWorkspace(l.Dir); ok {
			path = u
		} else {
			path = l.Dir
		}
	}
	meta, err := json.Marshal(mnemo.WorkspaceMeta{Path: filepath.Clean(path), Name: filepath.Base(filepath.Clean(path))})
	if err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(dir, mnemo.FileWorkspaceMeta), append(meta, '\n'), 0o644)
}

// GaeaMemoryRename 改一条记忆的引用键（= 文件名）；旧版本与使用计数跟过去。
func (a *App) GaeaMemoryRename(source, dir, name, newName string) (MemEntryView, error) {
	st, err := a.memStoreFor()
	if err != nil {
		return MemEntryView{}, err
	}
	l, err := memLoc(source, dir)
	if err != nil {
		return MemEntryView{}, err
	}
	if err := memGuardHidden(st, l, name); err != nil {
		return MemEntryView{}, err
	}
	e, err := st.Rename(context.Background(), l, name, newName)
	if err != nil {
		var taken *mnemo.NameTakenError
		if errors.As(err, &taken) {
			return MemEntryView{}, fmt.Errorf("可见范围内已有同名记忆（%s）——换一个名称", taken.At)
		}
		return MemEntryView{}, err
	}
	a.memoryChanged(l.Board, fmt.Sprintf("Memory %q was renamed to %q", name, e.Name))
	return memEntryView(&e, memWorkspaces(st, l.Board)), nil
}

// memGuardHidden 是写入口的隐私闸：文学隐藏作品里的记忆不许经面板改、删、搬，
// 按不存在处理（读路径在列表 / 检索 / 详情里已经滤掉）。
func memGuardHidden(st *mnemo.Store, l mnemo.Loc, names ...string) error {
	if l.Board != mnemo.BoardWenxue || len(names) == 0 {
		return nil
	}
	info := memWorkspaces(st, l.Board)
	for _, n := range names {
		e, err := st.Get(l, n)
		if err != nil {
			return err // 不存在等错误交给后续动作如实上报
		}
		if memHidden(&e, info) {
			return mnemo.ErrNotFound
		}
	}
	return nil
}

// memMutate 是状态变更类绑定的公共骨架：取库、归一位置、执行、通知引擎。
func (a *App) memMutate(source, dir, name, note string, fn func(st *mnemo.Store, l mnemo.Loc) error) error {
	st, err := a.memStoreFor()
	if err != nil {
		return err
	}
	l, err := memLoc(source, dir)
	if err != nil {
		return err
	}
	if err := memGuardHidden(st, l, name); err != nil {
		return err
	}
	if err := fn(st, l); err != nil {
		return err
	}
	if note != "" {
		a.memoryChanged(l.Board, note)
	}
	return nil
}

// GaeaMemoryArchive 把一条记忆放进回收站（可恢复）。
func (a *App) GaeaMemoryArchive(source, dir, name string) error {
	return a.memMutate(source, dir, name, fmt.Sprintf("Memory %q was moved to the recycle bin — disregard it from now on", name),
		func(st *mnemo.Store, l mnemo.Loc) error { return st.Archive(l, name) })
}

// GaeaMemoryUnarchive 从回收站恢复一条记忆。
func (a *App) GaeaMemoryUnarchive(source, dir, name string) error {
	return a.memMutate(source, dir, name, fmt.Sprintf("Memory %q was restored from the recycle bin; it loads again from the next session", name),
		func(st *mnemo.Store, l mnemo.Loc) error { return st.Unarchive(l, name) })
}

// GaeaMemoryInvalidate 把一条记忆标为失效（原文保留、不再注入）；reason 与
// supersededBy 至少给一个。
func (a *App) GaeaMemoryInvalidate(source, dir, name, reason, supersededBy string) error {
	return a.memMutate(source, dir, name, fmt.Sprintf("Memory %q was marked outdated (%s) — do not follow it anymore", name, reason),
		func(st *mnemo.Store, l mnemo.Loc) error { return st.Invalidate(l, name, reason, supersededBy) })
}

// GaeaMemoryRestore 撤销失效标记。
func (a *App) GaeaMemoryRestore(source, dir, name string) error {
	return a.memMutate(source, dir, name, fmt.Sprintf("Memory %q is valid again", name),
		func(st *mnemo.Store, l mnemo.Loc) error { return st.Restore(l, name) })
}

// GaeaMemorySetPinned 切换固化：固化条目的正文进每场会话的前缀。
func (a *App) GaeaMemorySetPinned(source, dir, name string, pinned bool) error {
	verb := "unpinned; it is no longer part of the session prefix"
	if pinned {
		verb = "pinned; its body joins the session prefix from the next session"
	}
	return a.memMutate(source, dir, name, fmt.Sprintf("Memory %q was %s", name, verb),
		func(st *mnemo.Store, l mnemo.Loc) error { return st.SetPinned(l, name, pinned) })
}

// GaeaMemoryPurge 彻底删除一条记忆（文件、旧版本、索引行与使用计数），不可恢复。
// 界面必须先向用户确认。
func (a *App) GaeaMemoryPurge(source, dir, name string) error {
	return a.memMutate(source, dir, name, fmt.Sprintf("Memory %q was permanently deleted", name),
		func(st *mnemo.Store, l mnemo.Loc) error { return st.Purge(l, name) })
}

// GaeaMemoryMove 把若干条记忆在同一板块内换归属目录（待认领 → 工作区、工作区 ↔
// 板块级）。同名冲突整批拒绝、不动任何文件。
func (a *App) GaeaMemoryMove(source, fromDir, toDir string, names []string, toPath string) error {
	st, err := a.memStoreFor()
	if err != nil {
		return err
	}
	from, err := memLoc(source, fromDir)
	if err != nil {
		return err
	}
	to, err := memLoc(source, toDir)
	if err != nil {
		return err
	}
	if err := memGuardHidden(st, from, names...); err != nil {
		return err
	}
	if err := st.Move(from, to, names, toPath); err != nil {
		var taken *mnemo.NameTakenError
		if errors.As(err, &taken) {
			return fmt.Errorf("目标里已有同名记忆（%s）：%s——整批未移动", taken.At, taken.Name)
		}
		return err
	}
	a.memoryChanged(from.Board, fmt.Sprintf("%d memor%s were moved to %s", len(names), memPlural(len(names)), memDirLabel(to)))
	return nil
}

func memPlural(n int) string {
	if n == 1 {
		return "y"
	}
	return "ies"
}

func memDirLabel(l mnemo.Loc) string {
	switch l.Dir {
	case "":
		return "板块级"
	case mnemo.DirUnclaimed:
		return "待认领"
	}
	return "工作区 " + l.Dir
}

// GaeaMemoryRebuild 清空派生索引后全量重建（向量按当前模型重算；使用计数保留）。
func (a *App) GaeaMemoryRebuild() (mnemo.SyncStats, error) {
	st, err := a.memStoreFor()
	if err != nil {
		return mnemo.SyncStats{}, err
	}
	return st.Rebuild(context.Background())
}

// GaeaMemoryDocAppend 把一行笔记追加到某板块的规则文档（输入框「#」快捷记的
// 面板版）。
func (a *App) GaeaMemoryDocAppend(board, path, note string) (string, error) {
	b, err := mnemo.NormalizeBoard(board)
	if err != nil {
		return "", err
	}
	c := boardCtrl(b)
	if c == nil || c.Memory() == nil {
		return "", fmt.Errorf("%s引擎未就绪（或记忆总开关关闭）", mnemo.BoardLabel(b))
	}
	written, err := c.Memory().Docs().Append(path, note)
	if err != nil {
		return "", err
	}
	c.QueueMemory(fmt.Sprintf("Memory file %s was just appended with this note: %s", written, strings.Join(strings.Fields(note), " ")))
	return written, nil
}

// GaeaMemoryDocWrite 用 body 覆盖一份规则文档（面板文档编辑器的保存侧）。
func (a *App) GaeaMemoryDocWrite(board, path, body string) (string, error) {
	b, err := mnemo.NormalizeBoard(board)
	if err != nil {
		return "", err
	}
	c := boardCtrl(b)
	if c == nil || c.Memory() == nil {
		return "", fmt.Errorf("%s引擎未就绪（或记忆总开关关闭）", mnemo.BoardLabel(b))
	}
	return c.SaveDoc(path, body)
}
