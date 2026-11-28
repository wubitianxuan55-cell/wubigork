// Package memhub 是记忆中枢的只读服务（2026-11-28 记忆中枢重构·包1）。
//
// 「记忆」在 gaea 里被写了四遍：办公 facts、主脑画像、图文脑、聊天（轻语）人格
// 记忆各一套库，各自的界面再去各读各的——中枢过去就是在这些实现外面拼凑聚合，
// 于是有了图文库读错项目桶、隐藏作品漏出、查重跨空间这类同根 bug。
//
// 本包把「列 / 汇总」收敛成一条读路径：四个库各做一个适配器接在后面，归属
// （工作区 / 模式 / 空间）与隐私（隐藏作品、人格 privacy_level）在这里强制执行，
// 任何界面都绕不过去。
//
// 边界：
//   - 只读。写操作仍走各库既有绑定，本包不提供任何写入；
//   - 不新建、不迁移存储——库原位不动（MEMORY_ARCHITECTURE.md「复用不重建」）；
//   - 不碰注入面：boot / control / memory 的注入路径不引用本包，方向只有
//     app → memhub → 各库的只读适配器。
package memhub

import (
	"database/sql"
	"errors"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/gaea/memory"
	whisperdb "github.com/gaea/gaea/internal/whisper/db/repos"

	"github.com/gaea/gaea/internal/whisper"
)

// 来源键（closed set；前端按它分派操作表）。
const (
	SourceOffice  = "office"      // 办公事实（Hephaestus.db facts，含造价 / 方案模式）
	SourceDocs    = "office-docs" // 办公板块脑文档（AGENTS.md 等层级文档记忆，仅当前工作区）
	SourceProfile = "profile"     // 主脑画像（全局）
	SourceWenxue  = "wenxue"      // 图文脑事实（独立库，跨书）
	SourceWhisper = "whisper"     // 聊天（轻语）人格记忆（hermes.db）
)

// 条目状态（closed set）。
const (
	StatusActive   = "active"
	StatusPinned   = "pinned"
	StatusDecaying = "decaying"
	StatusInvalid  = "invalid"
	StatusArchived = "archived"
)

// 空间归属。画像注入每个空间（既有口径），按共享处理——两个范围都出现。
const (
	SpaceWork   = "work"
	SpacePlay   = "play"
	SpaceShared = "shared"
)

// 分页：单次列表最多返回的条数；collect 的扫描上限同值。
const (
	DefaultLimit = 200
	MaxLimit     = 1000
)

var sourceOrder = []string{SourceOffice, SourceDocs, SourceProfile, SourceWenxue, SourceWhisper}

var sourceMeta = map[string]struct{ Board, Label, Space string }{
	SourceOffice:  {"office", "办公记忆", SpaceWork},
	SourceDocs:    {"office", "板块脑文档", SpaceWork},
	SourceProfile: {"main", "用户画像", SpaceShared},
	SourceWenxue:  {"wenxue", "图文记忆", SpaceWork},
	SourceWhisper: {"chat", "聊天记忆", SpacePlay},
}

// ErrUnknownWorkspace 是 Filter.Workspace 不在已知工作区清单内时的拒绝。
var ErrUnknownWorkspace = errors.New("工作区不在已知清单内")

// SourceView 是一个来源在当前环境下的可用性与规模。
type SourceView struct {
	Key       string `json:"key"`
	Board     string `json:"board"`
	Label     string `json:"label"`
	Space     string `json:"space"` // work / play / shared
	Available bool   `json:"available"`
	Writable  bool   `json:"writable"` // 来源能力声明；某次挂载是否放开写由挂载点决定
	Count     int    `json:"count"`
	StoreDir  string `json:"storeDir,omitempty"`
	Note      string `json:"note,omitempty"` // 不可用原因或约束说明
}

// Workspace 是一个已知的工作区（办公工作区或图文的书工作区）。
type Workspace struct {
	Path    string `json:"path"`
	Name    string `json:"name"`
	Current bool   `json:"current,omitempty"`
	// Hidden 是隐藏作品（文学私密保护）：恒滤，不依赖锁定态。
	Hidden bool `json:"hidden,omitempty"`
}

// Doc 是一条板块脑文档记忆（仅当前工作区，由办公引擎提供）。
type Doc struct {
	Path  string
	Scope string
	Body  string
}

// Entry 是各来源归一后的记忆条目。
type Entry struct {
	Source  string   `json:"source"`
	ID      string   `json:"id"`
	Title   string   `json:"title"`
	Summary string   `json:"summary"`
	Body    string   `json:"body,omitempty"`
	Type    string   `json:"type,omitempty"`
	Kind    string   `json:"kind,omitempty"`
	Tags    []string `json:"tags,omitempty"`

	Board string `json:"board"`
	// 归属：工作区路径与名称；对不回已知工作区时只有桶键（WorkspaceBucket）。
	Workspace        string `json:"workspace,omitempty"`
	WorkspaceName    string `json:"workspaceName,omitempty"`
	WorkspaceCurrent bool   `json:"workspaceCurrent,omitempty"`
	WorkspaceBucket  string `json:"workspaceBucket,omitempty"`
	WorkspaceUnknown bool   `json:"workspaceUnknown,omitempty"`
	Mode             string `json:"mode,omitempty"`
	ModeLabel        string `json:"modeLabel,omitempty"`
	Space            string `json:"space,omitempty"`

	Status string `json:"status"`
	Pinned bool   `json:"pinned,omitempty"`

	// 聊天来源专属：人格与轻语事实的属性。
	Persona     string  `json:"persona,omitempty"`
	PersonaName string  `json:"personaName,omitempty"`
	Domain      string  `json:"domain,omitempty"`
	Subcategory string  `json:"subcategory,omitempty"`
	Weight      float64 `json:"weight,omitempty"`
	Confidence  float64 `json:"confidence,omitempty"`
	Tier        string  `json:"tier,omitempty"`

	CreatedAt     string `json:"createdAt,omitempty"`
	UpdatedAt     string `json:"updatedAt,omitempty"`
	LastUsedAt    string `json:"lastUsedAt,omitempty"`
	SourceSession string `json:"sourceSession,omitempty"`
	SourceMessage string `json:"sourceMessage,omitempty"`

	// ArchivedAt 是归档时间（只有归档条目带）。
	ArchivedAt string `json:"archivedAt,omitempty"`
}

// Filter 是列表与汇总的取数范围。零值 = 当前可用的全部来源、全部归属；
// Space 为空表示「全部」，只应由界面在用户显式选择时传入。
type Filter struct {
	Sources   []string `json:"sources,omitempty"`
	Workspace string   `json:"workspace,omitempty"`
	Mode      string   `json:"mode,omitempty"`
	Space     string   `json:"space,omitempty"`
	Status    string   `json:"status,omitempty"`
	Type      string   `json:"type,omitempty"`
	Kind      string   `json:"kind,omitempty"`
	Query     string   `json:"query,omitempty"`
	IDs       []string `json:"ids,omitempty"`
	Persona   string   `json:"persona,omitempty"`
	Limit     int      `json:"limit,omitempty"`
	Offset    int      `json:"offset,omitempty"`
}

// Page 是一次列表结果。
type Page struct {
	Entries   []Entry  `json:"entries"`
	Total     int      `json:"total"`
	Limit     int      `json:"limit"`
	Offset    int      `json:"offset"`
	Truncated bool     `json:"truncated"` // Total > Offset+len(Entries)
	Notes     []string `json:"notes,omitempty"`
}

// Deps 是服务依赖：目录与库句柄由 app 层按当前环境提供（工作区可切换，每次
// 调用重新构造服务，不缓存）。
type Deps struct {
	// Now 供测试注入时间；nil = time.Now。
	Now func() time.Time
	// StaleAfterDays 是衰减阈值；<=0 取 memory.DefaultStaleAfterDays。
	StaleAfterDays int

	Office OfficeDeps
	Wenxue WenxueDeps
	// Whisper 是聊天来源依赖。
	Whisper WhisperDeps
	// ProfileDB 返回主脑画像所在库；nil = 画像不可用。
	ProfileDB func() *sql.DB
	// Docs 返回当前工作区的板块脑文档；ok=false = 办公引擎未就绪。
	Docs func() (docs []Doc, ok bool)
}

// OfficeDeps 是办公记忆库依赖。
type OfficeDeps struct {
	UserDir          string             // 空 = 办公记忆不可用
	DB               func() *sql.DB     // nil = 不可用
	CurrentWorkspace string             // 当前工作区路径
	Workspaces       func() []Workspace // 已知工作区（当前 + 最近）；也是跨工作区读取的白名单
}

// WenxueDeps 是图文脑依赖。
type WenxueDeps struct {
	Dir        string // 空 = 无图文脑
	DB         func() *sql.DB
	Workspaces func() []Workspace // 全部书工作区（含隐藏，带 Hidden 标记）
}

// WhisperDeps 是聊天（轻语）记忆依赖。
type WhisperDeps struct {
	Root string // 轻语数据根；空 = 不可用
	// AdultMode 为假时过滤 privacy_level 为 intimate / explicit 的事实。中枢透镜
	// 恒按关闭处理（见 app 层装配）。
	AdultMode bool
	// PersonaName 把人格 id 换成展示名；nil 时只给 id。
	PersonaName func(id string) string
	// Facts 供测试注入；nil = 从 Root 读库。
	Facts func() []whisper.MemoryFact
}

// Service 是只读记忆服务。
type Service struct {
	deps Deps
}

// New 按当前环境依赖构造服务。
func New(deps Deps) *Service { return &Service{deps: deps} }

func (s *Service) now() time.Time {
	if s.deps.Now != nil {
		return s.deps.Now()
	}
	return time.Now()
}

func (s *Service) staleAfterDays() int {
	if s.deps.StaleAfterDays > 0 {
		return s.deps.StaleAfterDays
	}
	return memory.DefaultStaleAfterDays
}

func (s *Service) officeReady() bool {
	return s.deps.Office.UserDir != "" && s.deps.Office.DB != nil && s.deps.Office.DB() != nil
}

func (s *Service) wenxueReady() bool {
	return s.deps.Wenxue.Dir != "" && s.deps.Wenxue.DB != nil && s.deps.Wenxue.DB() != nil
}

func (s *Service) whisperReady() bool {
	return s.deps.Whisper.Root != "" || s.deps.Whisper.Facts != nil
}

// 依赖里的函数都可能没配（零依赖 / 引擎未就绪）：取值一律走带 nil 守卫的入口。
func (s *Service) profileDB() *sql.DB {
	if s.deps.ProfileDB == nil {
		return nil
	}
	return s.deps.ProfileDB()
}

func (s *Service) docs() ([]Doc, bool) {
	if s.deps.Docs == nil {
		return nil, false
	}
	return s.deps.Docs()
}

func (s *Service) officeWorkspaces() []Workspace {
	if s.deps.Office.Workspaces == nil {
		return nil
	}
	return s.deps.Office.Workspaces()
}

func (s *Service) wenxueWorkspaces() []Workspace {
	if s.deps.Wenxue.Workspaces == nil {
		return nil
	}
	return s.deps.Wenxue.Workspaces()
}

// countVisible 是某来源在默认范围下实际可见的条数（归档不计、隐私已滤）。
func (s *Service) countVisible(key string) int {
	all, _ := s.collect(Filter{Sources: []string{key}})
	return len(all)
}

// knownWorkspace 报告 path 是否在办公或图文的已知工作区清单内。
func (s *Service) knownWorkspace(path string) bool {
	if path == "" {
		return true
	}
	for _, ws := range s.officeWorkspaces() {
		if ws.Path == path {
			return true
		}
	}
	for _, ws := range s.wenxueWorkspaces() {
		if ws.Path == path {
			return true
		}
	}
	return false
}

func (s *Service) available(key string) bool {
	switch key {
	case SourceOffice, SourceDocs, SourceProfile:
		if key == SourceOffice {
			return s.officeReady()
		}
		if key == SourceDocs {
			_, ok := s.docs()
			return ok
		}
		return s.profileDB() != nil
	case SourceWenxue:
		return s.wenxueReady()
	case SourceWhisper:
		return s.whisperReady()
	}
	return false
}

// activeSources 返回 want 与「当前可用来源」的交集，按 sourceOrder 排序；
// want 为空 = 全部可用来源。
func (s *Service) activeSources(want []string) []string {
	asked := map[string]bool{}
	for _, k := range want {
		asked[k] = true
	}
	out := make([]string, 0, len(sourceOrder))
	for _, key := range sourceOrder {
		if len(asked) > 0 && !asked[key] {
			continue
		}
		if s.available(key) {
			out = append(out, key)
		}
	}
	return out
}

// Sources 返回全部来源的可用性与规模。
func (s *Service) Sources() []SourceView {
	out := make([]SourceView, 0, len(sourceOrder))
	for _, key := range sourceOrder {
		meta := sourceMeta[key]
		sv := SourceView{Key: key, Board: meta.Board, Label: meta.Label, Space: meta.Space, Writable: true}
		switch key {
		case SourceOffice:
			sv.StoreDir = s.deps.Office.UserDir
			if !s.officeReady() {
				sv.Note = "办公记忆库不可用（用户目录未配置）"
				break
			}
			for _, n := range memory.SQLiteStoreFor(s.deps.Office.DB(), s.deps.Office.UserDir, "").ProjectFactCounts() {
				sv.Count += n
			}
			sv.Note = "只有当前工作区可写"
		case SourceDocs:
			docs, ok := s.docs()
			sv.Count = len(docs)
			if !ok {
				sv.Note = "办公引擎未就绪"
			} else if len(docs) == 0 {
				sv.Note = "当前工作区没有板块脑文档"
			} else {
				sv.Note = "只有当前工作区可写"
			}
		case SourceProfile:
			if s.profileDB() == nil {
				sv.Note = "画像库不可用（用户目录未配置）"
				break
			}
			sv.Count = len(memory.NewProfileStore(s.profileDB()).All())
		case SourceWenxue:
			sv.StoreDir = s.deps.Wenxue.Dir
			if !s.wenxueReady() {
				sv.Note = "没有图文脑"
				break
			}
			sv.Count = s.countVisible(SourceWenxue)
		case SourceWhisper:
			if !s.whisperReady() {
				sv.Note = "没有聊天记忆数据"
				break
			}
			sv.Count = s.countVisible(SourceWhisper)
		}
		sv.Available = s.available(key)
		out = append(out, sv)
	}
	return out
}

// List 按范围列记忆：各来源适配器取数 → 服务层统一做归属 / 状态 / 关键词过滤 →
// 归并排序 → 分页。
func (s *Service) List(f Filter) (Page, error) {
	if !s.knownWorkspace(f.Workspace) {
		return Page{}, ErrUnknownWorkspace
	}
	limit, offset := f.Limit, f.Offset
	if limit <= 0 {
		limit = DefaultLimit
	}
	if limit > MaxLimit {
		limit = MaxLimit
	}
	if offset < 0 {
		offset = 0
	}
	all, notes := s.collect(f)
	page := Page{Entries: []Entry{}, Total: len(all), Limit: limit, Offset: offset, Notes: notes}
	end := offset + limit
	if end > len(all) {
		end = len(all)
	}
	if offset < end {
		page.Entries = all[offset:end]
	}
	page.Truncated = end < len(all)
	return page, nil
}

// Get 按 id 取一条；source 为空时在各来源里找同 id（id 只在来源内唯一）。
func (s *Service) Get(source, id string) (Entry, bool, error) {
	f := Filter{IDs: []string{id}, Limit: 1}
	if source != "" {
		f.Sources = []string{source}
	}
	all, notes := s.collect(f)
	if len(all) == 0 {
		return Entry{}, false, nil
	}
	_ = notes
	return all[0], true, nil
}

// collect 返回过滤后的全集（上限 MaxLimit 条）与降级备注。
func (s *Service) collect(f Filter) ([]Entry, []string) {
	all := make([]Entry, 0, DefaultLimit)
	var notes []string
	for _, key := range s.activeSources(f.Sources) {
		var entries []Entry
		var err error
		switch key {
		case SourceOffice:
			entries, err = s.officeEntries(f)
		case SourceDocs:
			entries = s.docEntries()
		case SourceProfile:
			entries = s.profileEntries()
		case SourceWenxue:
			entries, err = s.wenxueEntries(f)
		case SourceWhisper:
			entries, err = s.whisperEntries(f)
		}
		if err != nil {
			notes = append(notes, sourceMeta[key].Label+"读取失败："+err.Error())
			continue
		}
		for _, e := range entries {
			if visible(e, f) {
				all = append(all, e)
				if len(all) >= MaxLimit {
					break
				}
			}
		}
	}
	sortEntries(all)
	return all, notes
}

// visible 是服务层的统一过滤：归属未知的空间条目在显式空间范围下一律不给
// （fail-closed，宁缺毋漏）；归档条目只在显式要归档时出现。
func visible(e Entry, f Filter) bool {
	if f.Space != "" {
		if e.Space == "" {
			return false
		}
		if e.Space != f.Space && e.Space != SpaceShared {
			return false
		}
	}
	// 工作区收窄只作用于带归属的条目：画像、聊天记忆没有工作区，不跟着消失。
	if f.Workspace != "" && (e.Workspace != "" || e.WorkspaceBucket != "") && e.Workspace != f.Workspace {
		return false
	}
	if f.Status != "" {
		if e.Status != f.Status {
			return false
		}
	} else if e.Status == StatusArchived {
		return false
	}
	if f.Mode != "" && e.Mode != f.Mode {
		return false
	}
	if f.Type != "" && e.Type != f.Type {
		return false
	}
	if f.Kind != "" && e.Kind != f.Kind {
		return false
	}
	if f.Persona != "" && e.Persona != f.Persona {
		return false
	}
	if len(f.IDs) > 0 && !containsFold(f.IDs, e.ID) {
		return false
	}
	if q := strings.ToLower(strings.TrimSpace(f.Query)); q != "" {
		hay := strings.ToLower(e.Title + " " + e.Summary + " " + e.Body + " " + e.ID + " " + strings.Join(e.Tags, " "))
		if !strings.Contains(hay, q) {
			return false
		}
	}
	return true
}

func containsFold(list []string, v string) bool {
	for _, x := range list {
		if x == v {
			return true
		}
	}
	return false
}

func sortEntries(entries []Entry) {
	rank := make(map[string]int, len(sourceOrder))
	for i, k := range sourceOrder {
		rank[k] = i
	}
	key := func(e Entry) int {
		if r, ok := rank[e.Source]; ok {
			return r
		}
		return len(sourceOrder)
	}
	sort.SliceStable(entries, func(i, j int) bool {
		a, b := entries[i], entries[j]
		if key(a) != key(b) {
			return key(a) < key(b)
		}
		// 时间是 UTC RFC3339 串，字典序即时间序；无时间的排后面。
		if (a.UpdatedAt == "") != (b.UpdatedAt == "") {
			return b.UpdatedAt == ""
		}
		if a.UpdatedAt != b.UpdatedAt {
			return a.UpdatedAt > b.UpdatedAt
		}
		if a.Title != b.Title {
			return a.Title < b.Title
		}
		return a.ID < b.ID
	})
}

// ── 适配器 ──────────────────────────────────────────────────────────

// resolver 把 facts.project 桶键对回已知工作区。
type resolver struct {
	bySlug map[string]Workspace
}

func newResolver(ws []Workspace) *resolver {
	r := &resolver{bySlug: make(map[string]Workspace, len(ws))}
	for _, w := range ws {
		if w.Path == "" {
			continue
		}
		r.bySlug[memory.ProjectSlug(w.Path)] = w
	}
	return r
}

func (r *resolver) resolve(bucket string) (Workspace, bool) {
	if r == nil {
		return Workspace{}, false
	}
	w, ok := r.bySlug[bucket]
	return w, ok
}

func (s *Service) officeResolver() *resolver {
	return newResolver(s.officeWorkspaces())
}

// officeEntries 办公事实适配器。指定工作区时按该桶取（白名单已在 List 校验），
// 否则跨项目取全库。归档只在显式要归档时取；没指定工作区时归档取全库。
func (s *Service) officeEntries(f Filter) ([]Entry, error) {
	if !s.officeReady() {
		return nil, nil
	}
	st := memory.SQLiteStoreFor(s.deps.Office.DB(), s.deps.Office.UserDir, f.Workspace)
	archived := f.Status == StatusArchived
	var rows []memory.ProjectMemory
	switch {
	case archived:
		rows = st.ListArchivedAll()
	case f.Workspace != "":
		for _, m := range st.List() {
			rows = append(rows, memory.ProjectMemory{Project: memory.ProjectSlug(f.Workspace), Memory: m})
		}
	default:
		rows = st.ListAllProjects()
	}
	bucket := ""
	if f.Workspace != "" {
		bucket = memory.ProjectSlug(f.Workspace)
	}
	r := s.officeResolver()
	out := make([]Entry, 0, len(rows))
	for _, row := range rows {
		if bucket != "" && row.Project != bucket {
			continue
		}
		out = append(out, s.entryFromMemory(SourceOffice, row, r, archived))
	}
	return out, nil
}

// wenxueEntries 图文脑适配器：跨书取全库。对不回已知书的桶与隐藏作品一律不给
// （隐藏作品的目录可能已不在清单里，给不回 = 不能证明它不隐藏）。
func (s *Service) wenxueEntries(f Filter) ([]Entry, error) {
	if !s.wenxueReady() {
		return nil, nil
	}
	st := memory.SQLiteStoreFor(s.deps.Wenxue.DB(), s.deps.Wenxue.Dir, "")
	r := newResolver(s.wenxueWorkspaces())
	archived := f.Status == StatusArchived
	rows := st.ListAllProjects()
	if archived {
		rows = st.ListArchivedAll()
	}
	out := []Entry{}
	for _, row := range rows {
		ws, known := r.resolve(row.Project)
		if !known || ws.Hidden {
			continue
		}
		if f.Workspace != "" && ws.Path != f.Workspace {
			continue
		}
		out = append(out, s.entryFromMemory(SourceWenxue, row, r, archived))
	}
	return out, nil
}

// whisperEntries 聊天记忆适配器：只给在用事实，非 adult 模式下滤掉 intimate /
// explicit（与引擎 FactStore.PrivacyFilter 同一判据）。
func (s *Service) whisperEntries(f Filter) ([]Entry, error) {
	d := s.deps.Whisper
	if !s.whisperReady() {
		return nil, nil
	}
	facts := d.Facts
	if facts == nil {
		facts = func() []whisper.MemoryFact { return whisperdb.LoadFactsFromDB(d.Root) }
	}
	out := []Entry{}
	for _, fact := range facts() {
		if !d.AdultMode && (fact.PrivacyLevel == "intimate" || fact.PrivacyLevel == "explicit") {
			continue
		}
		status := StatusActive
		if strings.TrimSpace(fact.Status) != "active" {
			status = StatusArchived
		}
		persona := strings.TrimPrefix(fact.SourceSessionID, "whisper_")
		e := Entry{
			Source: SourceWhisper, ID: fact.ID, Title: fact.Subject, Summary: fact.Summary,
			Type: fact.Domain, Domain: fact.Domain, Subcategory: fact.Subcategory,
			Weight: fact.Weight, Confidence: fact.Confidence, Tier: fact.Tier,
			Tags:  nonNil(fact.Triggers),
			Board: "chat", Space: SpacePlay, Status: status,
			Persona:   persona,
			CreatedAt: fmtTime(fact.CreatedAt), UpdatedAt: fmtTime(fact.UpdatedAt),
			SourceSession: fact.SourceSessionID,
		}
		if d.PersonaName != nil {
			e.PersonaName = d.PersonaName(persona)
		}
		out = append(out, e)
	}
	return out, nil
}

// profileEntries 主脑画像适配器：全局、无归属、恒活跃。
func (s *Service) profileEntries() []Entry {
	if s.profileDB() == nil {
		return nil
	}
	all := memory.NewProfileStore(s.profileDB()).All()
	out := make([]Entry, 0, len(all))
	for _, m := range all {
		out = append(out, Entry{
			Source: SourceProfile, ID: m.Name, Title: displayTitle(m.Title, m.Name),
			Summary: m.Description, Body: m.Body, Type: string(m.Type), Kind: string(m.Kind),
			Tags: nonNil(m.Tags), Board: "main", Space: SpaceShared, Status: StatusActive,
		})
	}
	return out
}

// docEntries 板块脑文档适配器（仅当前工作区）。
func (s *Service) docEntries() []Entry {
	docs, ok := s.docs()
	if !ok {
		return nil
	}
	out := make([]Entry, 0, len(docs))
	for _, d := range docs {
		title := filepath.Base(filepath.FromSlash(d.Path))
		if title == "." || title == string(filepath.Separator) {
			title = d.Path
		}
		out = append(out, Entry{
			Source: SourceDocs, ID: d.Path, Title: title, Summary: d.Scope, Body: d.Body,
			Kind: "doc", Board: "office", Space: SpaceWork, Status: StatusActive,
			Workspace: s.deps.Office.CurrentWorkspace,
		})
	}
	return out
}

// entryFromMemory 把办公 / 图文事实（带项目桶）归一成条目，状态按生命周期判定。
func (s *Service) entryFromMemory(src string, row memory.ProjectMemory, r *resolver, archived bool) Entry {
	m := row.Memory
	ws, known := r.resolve(row.Project)
	e := Entry{
		Source: src, ID: m.Name, Title: displayTitle(m.Title, m.Name),
		Summary: m.Description, Body: m.Body,
		Type: string(m.Type), Kind: string(m.Kind), Tags: nonNil(m.Tags),
		Mode: strings.TrimSpace(m.Mode), ModeLabel: memory.ModeLabel(m.Mode),
		Pinned: m.Pinned, SourceSession: m.SourceSession, SourceMessage: m.SourceMessage,
		CreatedAt: fmtTime(m.CreatedAt), UpdatedAt: fmtTime(m.UpdatedAt), LastUsedAt: fmtTime(m.LastUsedAt),
	}
	if known {
		e.Workspace = ws.Path
		e.WorkspaceName = ws.Name
		e.WorkspaceCurrent = ws.Current
		e.Board = sourceMeta[src].Board
	} else {
		e.WorkspaceBucket = row.Project
		e.WorkspaceUnknown = true
		e.Board = sourceMeta[src].Board
	}
	space := strings.TrimSpace(m.Space)
	if space == "" {
		space = SpaceWork
	}
	e.Space = space
	switch {
	case archived:
		e.Status = StatusArchived
		e.ArchivedAt = e.UpdatedAt
	case !m.InvalidAt.IsZero():
		e.Status = StatusInvalid
	default:
		switch memory.LifecycleOf(m, s.now(), s.staleAfterDays()) {
		case memory.LifecyclePinned:
			e.Status = StatusPinned
		case memory.LifecycleDecaying:
			e.Status = StatusDecaying
		default:
			e.Status = StatusActive
		}
	}
	return e
}

// displayTitle 标题回退为 name（与 memory 包 displayTitle 同口径）。
func displayTitle(title, name string) string {
	if t := strings.TrimSpace(title); t != "" {
		return t
	}
	return strings.ReplaceAll(name, "-", " ")
}

// fmtTime 输出 UTC RFC3339；零值为空串。
func fmtTime(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.UTC().Format(time.RFC3339)
}

func nonNil(s []string) []string {
	if s == nil {
		return []string{}
	}
	return s
}
