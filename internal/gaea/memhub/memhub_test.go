package memhub

import (
	"database/sql"
	"errors"
	"testing"
	"time"

	"github.com/gaea/gaea/internal/gaea/db"
	"github.com/gaea/gaea/internal/gaea/memory"
	"github.com/gaea/gaea/internal/whisper"
)

// 夹具：两个办公工作区 + 一个对不回的桶、两本书（一本隐藏）+ 一个不在清单的桶、
// 画像、一条板块脑文档、三条聊天事实（正常 / intimate / 已退役）。
const (
	wsCangzhou = "/ws/cangzhou"
	wsTongling = "/ws/tongling"
	wsGhost    = "/ws/ghost"
	bookAlpha  = "/books/alpha"
	bookHidden = "/books/hidden"
	bookGone   = "/books/gone"
)

type fixture struct {
	officeDir, wenxueDir string
	gdb, wdb             *sql.DB
}

func newFixture(t *testing.T) *fixture {
	t.Helper()
	f := &fixture{officeDir: t.TempDir(), wenxueDir: t.TempDir()}
	f.gdb = db.GetDatabase(f.officeDir)
	f.wdb = db.GetDatabase(f.wenxueDir)
	if f.gdb == nil || f.wdb == nil {
		t.Fatal("GetDatabase nil")
	}
	t.Cleanup(func() { _ = db.CloseDatabase(f.officeDir); _ = db.CloseDatabase(f.wenxueDir) })
	return f
}

func (f *fixture) office(ws string) memory.Store {
	return memory.SQLiteStoreFor(f.gdb, f.officeDir, ws)
}

func (f *fixture) book(ws string) memory.Store {
	return memory.SQLiteStoreFor(f.wdb, f.wenxueDir, ws)
}

func mustSave(t *testing.T, st memory.Store, m memory.Memory) {
	t.Helper()
	if _, err := st.Save(m); err != nil {
		t.Fatalf("save %s: %v", m.Name, err)
	}
}

func seed(t *testing.T, f *fixture) {
	t.Helper()
	cz, tl, ghost := f.office(wsCangzhou), f.office(wsTongling), f.office(wsGhost)
	mustSave(t, cz, memory.Memory{Name: "qufei-koujing", Title: "取费口径", Description: "二类工程取费", Type: memory.TypeProject, Kind: memory.KindSemantic, Mode: "cost", Body: "按 2020 定额"})
	mustSave(t, cz, memory.Memory{Name: "play-note", Title: "乐园笔记", Type: memory.TypeProject, Kind: memory.KindSemantic, Space: "play", Body: "p"})
	mustSave(t, cz, memory.Memory{Name: "reply-concise", Title: "答复要精炼", Type: memory.TypeUser, Kind: memory.KindSemantic, Body: "别写小作文"})
	mustSave(t, cz, memory.Memory{Name: "tz-office", Title: "时区", Description: "在 UTC+8", Type: memory.TypeUser, Kind: memory.KindSemantic, Body: "tz"})
	mustSave(t, cz, memory.Memory{Name: "dup-one", Title: "同名异写", Type: memory.TypeProject, Kind: memory.KindSemantic, Body: "a"})
	mustSave(t, cz, memory.Memory{Name: "dupone", Title: "同名异写", Type: memory.TypeProject, Kind: memory.KindSemantic, Body: "b"})
	mustSave(t, cz, memory.Memory{Name: "old-one", Title: "旧条", Type: memory.TypeProject, Kind: memory.KindSemantic, Body: "o"})
	if _, err := cz.Archive("old-one"); err != nil {
		t.Fatalf("archive: %v", err)
	}
	mustSave(t, tl, memory.Memory{Name: "dinge-koujing", Title: "定额口径", Type: memory.TypeProject, Kind: memory.KindSemantic, Body: "按 2020 定额"})
	mustSave(t, ghost, memory.Memory{Name: "ghost-fact", Title: "无主工作区的事实", Type: memory.TypeProject, Kind: memory.KindSemantic, Body: "g"})

	ps := memory.NewProfileStore(f.gdb)
	for _, m := range []memory.Memory{
		{Name: "user-prefers-concise", Title: "答复要精炼", Type: memory.TypeUser, Kind: memory.KindSemantic, Body: "画像里的同题条目"},
		{Name: "tz-office", Title: "时区", Description: "在 UTC+9", Type: memory.TypeUser, Kind: memory.KindSemantic, Body: "画像说法不同"},
	} {
		if err := ps.Save(m); err != nil {
			t.Fatalf("profile save %s: %v", m.Name, err)
		}
	}

	mustSave(t, f.book(bookAlpha), memory.Memory{Name: "hero-name", Title: "主角设定", Type: memory.TypeProject, Kind: memory.KindSemantic, Body: "h"})
	mustSave(t, f.book(bookHidden), memory.Memory{Name: "secret-plot", Title: "秘密情节", Type: memory.TypeProject, Kind: memory.KindSemantic, Body: "s"})
	mustSave(t, f.book(bookGone), memory.Memory{Name: "orphan", Title: "无主的书", Type: memory.TypeProject, Kind: memory.KindSemantic, Body: "o"})
}

func whisperFacts() []whisper.MemoryFact {
	now := time.Now()
	return []whisper.MemoryFact{
		{ID: "f1", Subject: "喜欢深夜聊天", Summary: "用户常在深夜聊天", Status: "active", PrivacyLevel: "normal", SourceSessionID: "whisper_aria", UpdatedAt: now},
		{ID: "f2", Subject: "私密事", Summary: "intimate", Status: "active", PrivacyLevel: "intimate", SourceSessionID: "whisper_aria", UpdatedAt: now},
		{ID: "f3", Subject: "旧事", Summary: "retired", Status: "retired", PrivacyLevel: "normal", SourceSessionID: "whisper_aria", UpdatedAt: now},
	}
}

func testDeps(f *fixture) Deps {
	return Deps{
		Now: time.Now,
		Office: OfficeDeps{
			UserDir: f.officeDir, DB: func() *sql.DB { return f.gdb }, CurrentWorkspace: wsCangzhou,
			Workspaces: func() []Workspace {
				return []Workspace{
					{Path: wsCangzhou, Name: "cangzhou", Current: true},
					{Path: wsTongling, Name: "tongling"},
				}
			},
		},
		Wenxue: WenxueDeps{
			Dir: f.wenxueDir, DB: func() *sql.DB { return f.wdb },
			Workspaces: func() []Workspace {
				return []Workspace{
					{Path: bookAlpha, Name: "alpha", Current: true},
					{Path: bookHidden, Name: "hidden", Hidden: true},
				}
			},
		},
		Whisper: WhisperDeps{
			AdultMode: false,
			PersonaName: func(id string) string {
				if id == "aria" {
					return "艾莉亚"
				}
				return id
			},
			Facts: whisperFacts,
		},
		ProfileDB: func() *sql.DB { return f.gdb },
		Docs: func() ([]Doc, bool) {
			return []Doc{{Path: ".gaea/AGENTS.md", Scope: "project", Body: "# 规矩"}}, true
		},
	}
}

func ids(entries []Entry) []string {
	out := make([]string, 0, len(entries))
	for _, e := range entries {
		out = append(out, e.ID)
	}
	return out
}

func has(entries []Entry, id string) bool {
	for _, e := range entries {
		if e.ID == id {
			return true
		}
	}
	return false
}

func TestSourcesReportCounts(t *testing.T) {
	f := newFixture(t)
	seed(t, f)
	got := New(testDeps(f)).Sources()
	want := map[string]struct {
		count int
		avail bool
	}{
		SourceOffice:  {8, true}, // 两个工作区 7 条 + 对不回的桶 1 条（归档不计）
		SourceDocs:    {1, true},
		SourceProfile: {2, true},
		SourceWenxue:  {1, true}, // 隐藏作品与不在清单的桶不计
		SourceWhisper: {1, true}, // intimate 与已退役不计
	}
	if len(got) != len(want) {
		t.Fatalf("Sources = %d entries, want %d", len(got), len(want))
	}
	for _, sv := range got {
		w, ok := want[sv.Key]
		if !ok {
			t.Errorf("unexpected source %q", sv.Key)
			continue
		}
		if sv.Count != w.count || sv.Available != w.avail {
			t.Errorf("%s = count %d avail %v, want %d %v", sv.Key, sv.Count, sv.Available, w.count, w.avail)
		}
	}
}

func TestListSpansWorkspaces(t *testing.T) {
	f := newFixture(t)
	seed(t, f)
	svc := New(testDeps(f))

	// 中枢过去的病根：按单个项目桶读，别的工作区一条都看不到。现在跨桶取全。
	page, err := svc.List(Filter{})
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	if page.Total != 13 || len(page.Entries) != 13 {
		t.Fatalf("Total = %d, entries = %d, want 13: %v", page.Total, len(page.Entries), ids(page.Entries))
	}
	for _, id := range []string{"qufei-koujing", "dinge-koujing", "ghost-fact", "hero-name", "user-prefers-concise", "f1", ".gaea/AGENTS.md"} {
		if !has(page.Entries, id) {
			t.Errorf("missing %s in %v", id, ids(page.Entries))
		}
	}
	if has(page.Entries, "old-one") {
		t.Error("archived fact listed by default")
	}

	// 归属字段：工作区名、模式、空间、对不回工作区的桶键。
	for _, e := range page.Entries {
		switch e.ID {
		case "qufei-koujing":
			if e.Workspace != wsCangzhou || e.WorkspaceName != "cangzhou" || !e.WorkspaceCurrent || e.Mode != "cost" || e.ModeLabel != "造价" || e.Space != SpaceWork {
				t.Errorf("qufei-koujing ownership = %+v", e)
			}
		case "dinge-koujing":
			if e.Workspace != wsTongling || e.WorkspaceName != "tongling" || e.WorkspaceCurrent {
				t.Errorf("dinge-koujing ownership = %+v", e)
			}
		case "ghost-fact":
			if !e.WorkspaceUnknown || e.WorkspaceBucket == "" || e.Workspace != "" {
				t.Errorf("ghost-fact should be flagged unknown with bucket only: %+v", e)
			}
		case "hero-name":
			if e.Workspace != bookAlpha || e.WorkspaceName != "alpha" {
				t.Errorf("hero-name ownership = %+v", e)
			}
		}
	}

	// 按工作区收窄：办公只剩那个工作区的条目；画像、聊天记忆没有工作区，不跟着消失。
	page, err = svc.List(Filter{Workspace: wsTongling})
	if err != nil || page.Total != 4 {
		t.Fatalf("workspace filter total = %d, %v; want 4", page.Total, err)
	}
	for _, e := range page.Entries {
		if (e.Workspace != "" || e.WorkspaceBucket != "") && e.Workspace != wsTongling {
			t.Errorf("entry with another workspace leaked: %+v", e)
		}
	}
	// 白名单外的工作区拒绝，不去读任意目录的桶。
	if _, err := svc.List(Filter{Workspace: "C:/elsewhere"}); !errors.Is(err, ErrUnknownWorkspace) {
		t.Errorf("unknown workspace err = %v, want ErrUnknownWorkspace", err)
	}
}

// 空间隔离：工位范围永不返回乐园条目，反之亦然；画像两处都在（既有口径）。
func TestSpaceIsolation(t *testing.T) {
	f := newFixture(t)
	seed(t, f)
	svc := New(testDeps(f))

	work, err := svc.List(Filter{Space: SpaceWork})
	if err != nil {
		t.Fatalf("List work: %v", err)
	}
	if work.Total != 11 || has(work.Entries, "play-note") || has(work.Entries, "f1") {
		t.Fatalf("work scope = %d entries %v, want 11 without play facts", work.Total, ids(work.Entries))
	}
	for _, e := range work.Entries {
		if e.Space == SpacePlay {
			t.Errorf("play entry leaked into work scope: %+v", e)
		}
	}

	play, err := svc.List(Filter{Space: SpacePlay})
	if err != nil {
		t.Fatalf("List play: %v", err)
	}
	// 乐园笔记 + 聊天事实 f1 + 两条画像。
	if play.Total != 4 || !has(play.Entries, "play-note") || !has(play.Entries, "f1") || has(play.Entries, "hero-name") || has(play.Entries, ".gaea/AGENTS.md") || has(play.Entries, "qufei-koujing") {
		t.Fatalf("play scope = %v, want play-note + f1 + 2 profile only", ids(play.Entries))
	}
}

// 隐藏作品恒滤；对不回已知书的桶宁缺毋漏——搜标题也搜不到。
func TestWenxueHiddenAndUnknownBooksStayHidden(t *testing.T) {
	f := newFixture(t)
	seed(t, f)
	svc := New(testDeps(f))
	for _, q := range []string{"", "秘密", "无主的书"} {
		page, err := svc.List(Filter{Sources: []string{SourceWenxue}, Query: q})
		if err != nil {
			t.Fatalf("List q=%q: %v", q, err)
		}
		for _, e := range page.Entries {
			if e.ID == "secret-plot" || e.ID == "orphan" {
				t.Errorf("q=%q leaked %s", q, e.ID)
			}
		}
		if q != "" && page.Total != 0 {
			t.Errorf("q=%q total = %d, want 0", q, page.Total)
		}
	}
	// 显式点名隐藏作品的工作区也不给。
	page, _ := svc.List(Filter{Sources: []string{SourceWenxue}, Workspace: bookHidden})
	if page.Total != 0 {
		t.Errorf("hidden book listed %v", ids(page.Entries))
	}
}

func TestWhisperPrivacyAndRetired(t *testing.T) {
	f := newFixture(t)
	seed(t, f)
	d := testDeps(f)
	svc := New(d)

	page, _ := svc.List(Filter{Sources: []string{SourceWhisper}})
	if page.Total != 1 || page.Entries[0].ID != "f1" {
		t.Fatalf("default whisper = %v, want f1 only", ids(page.Entries))
	}
	if e := page.Entries[0]; e.Persona != "aria" || e.PersonaName != "艾莉亚" || e.Space != SpacePlay || e.Board != "chat" {
		t.Errorf("f1 = %+v", e)
	}

	// 已退役的事实按归档处理：默认不给，显式要归档才给。
	if page, _ = svc.List(Filter{Sources: []string{SourceWhisper}, Status: StatusArchived}); page.Total != 1 || page.Entries[0].ID != "f3" {
		t.Errorf("archived whisper = %v, want f3", ids(page.Entries))
	}

	// adult 模式才放开 intimate（与引擎 PrivacyFilter 同判据）。
	d.Whisper.AdultMode = true
	if page, _ = New(d).List(Filter{Sources: []string{SourceWhisper}}); page.Total != 2 || !has(page.Entries, "f2") {
		t.Errorf("adult whisper = %v, want f1 + f2", ids(page.Entries))
	}
}

func TestStatusModeAndPaging(t *testing.T) {
	f := newFixture(t)
	seed(t, f)
	d := testDeps(f)
	cz, tl := f.office(wsCangzhou), f.office(wsTongling)
	if err := cz.Pin("qufei-koujing"); err != nil {
		t.Fatalf("pin: %v", err)
	}
	if err := tl.Invalidate("dinge-koujing", "被新事实推翻"); err != nil {
		t.Fatalf("invalidate: %v", err)
	}
	svc := New(d)

	page, _ := svc.List(Filter{Status: StatusPinned})
	if page.Total != 1 || page.Entries[0].ID != "qufei-koujing" || !page.Entries[0].Pinned {
		t.Errorf("pinned = %v", ids(page.Entries))
	}
	page, _ = svc.List(Filter{Status: StatusInvalid})
	if page.Total != 1 || page.Entries[0].ID != "dinge-koujing" {
		t.Errorf("invalid = %v", ids(page.Entries))
	}
	page, _ = svc.List(Filter{Sources: []string{SourceOffice}, Status: StatusArchived})
	if page.Total != 1 || page.Entries[0].ID != "old-one" || page.Entries[0].Space != SpaceWork {
		t.Errorf("archived = %+v", page.Entries)
	}
	page, _ = svc.List(Filter{Sources: []string{SourceOffice}, Mode: "cost"})
	if page.Total != 1 || page.Entries[0].ID != "qufei-koujing" {
		t.Errorf("mode cost = %v", ids(page.Entries))
	}
	page, _ = svc.List(Filter{Sources: []string{SourceOffice, SourceProfile}, Query: "答复"})
	if page.Total != 2 || !has(page.Entries, "reply-concise") || !has(page.Entries, "user-prefers-concise") {
		t.Errorf("query = %v, want both 答复要精炼 entries", ids(page.Entries))
	}

	// 衰减：把时钟拨到 400 天后，未固化且没动过的都进衰减态；固化条免疫。
	d.Now = func() time.Time { return time.Now().Add(400 * 24 * time.Hour) }
	page, _ = New(d).List(Filter{Sources: []string{SourceOffice}, Status: StatusDecaying})
	if !has(page.Entries, "tz-office") || has(page.Entries, "qufei-koujing") || has(page.Entries, "dinge-koujing") {
		t.Errorf("decaying = %v", ids(page.Entries))
	}

	// 分页。
	d.Now = time.Now
	page, _ = New(d).List(Filter{Limit: 5})
	if len(page.Entries) != 5 || !page.Truncated || page.Total != 13 || page.Limit != 5 {
		t.Errorf("page1 = %d entries truncated=%v total=%d", len(page.Entries), page.Truncated, page.Total)
	}
	page, _ = New(d).List(Filter{Limit: 5, Offset: 10})
	if len(page.Entries) != 3 || page.Truncated || page.Offset != 10 {
		t.Errorf("page3 = %d entries truncated=%v", len(page.Entries), page.Truncated)
	}
}

func TestSummaryIsDeterministicAggregation(t *testing.T) {
	f := newFixture(t)
	seed(t, f)
	v, err := New(testDeps(f)).Summary(Filter{})
	if err != nil {
		t.Fatalf("Summary: %v", err)
	}
	if v.Total != 13 {
		t.Errorf("Total = %d, want 13", v.Total)
	}
	for src, n := range map[string]int{SourceOffice: 8, SourceDocs: 1, SourceProfile: 2, SourceWenxue: 1, SourceWhisper: 1} {
		if v.BySource[src] != n {
			t.Errorf("BySource[%s] = %d, want %d", src, v.BySource[src], n)
		}
	}
	if v.ByMode["造价"] != 1 || v.ByMode["通用"] != 8 { // 8 条通用 = 办公 7 + 图文 1
		t.Errorf("ByMode = %v", v.ByMode)
	}
	if v.BySpace[SpaceWork] != 9 || v.BySpace[SpacePlay] != 2 || v.BySpace[SpaceShared] != 2 {
		t.Errorf("BySpace = %v", v.BySpace)
	}

	// 同题跨来源：办公与画像各有一条「答复要精炼」。
	var found bool
	for _, o := range v.Overlaps {
		if o.Title == "答复要精炼" && len(o.Entries) == 2 {
			found = true
		}
	}
	if !found {
		t.Errorf("overlap 答复要精炼 not in %v", v.Overlaps)
	}

	// 同库确定性重复只算当前工作区：dup-one / dupone。
	if len(v.Merges) != 1 || (v.Merges[0].Keep != "dup-one" && v.Merges[0].Keep != "dupone") {
		t.Errorf("Merges = %+v", v.Merges)
	}
	if len(v.Conflicts) != 1 || v.Conflicts[0].Name != "tz-office" {
		t.Errorf("Conflicts = %v", v.Conflicts)
	}

	// 工作区计数：当前工作区 6 条办公 + 图文那本书 1 条；对不回的桶也如实列出。
ByName:
	for _, w := range v.Workspaces {
		switch w.Name {
		case "cangzhou":
			if w.Count != 6 || !w.Current {
				t.Errorf("cangzhou = %+v, want 6 current", w)
			}
			continue ByName
		case "alpha":
			if w.Count != 1 {
				t.Errorf("alpha = %+v, want 1", w)
			}
			continue ByName
		}
		if w.Unknown && w.Count != 1 {
			t.Errorf("unknown bucket = %+v, want 1", w)
		}
	}

	// 时间线：办公 7 + 图文 1 有创建时间；画像 / 聊天 / 文档没有。
	if len(v.Timeline) != timelineWeeks {
		t.Fatalf("Timeline weeks = %d", len(v.Timeline))
	}
	sum := 0
	for _, p := range v.Timeline {
		sum += p.Count
	}
	if sum != 9 {
		t.Errorf("Timeline sum = %d, want 9: %+v", sum, v.Timeline)
	}
}

func TestGetByID(t *testing.T) {
	f := newFixture(t)
	seed(t, f)
	svc := New(testDeps(f))
	if e, ok, _ := svc.Get("", "hero-name"); !ok || e.Source != SourceWenxue {
		t.Errorf("Get hero-name = %+v %v", e, ok)
	}
	if _, ok, _ := svc.Get("office", "hero-name"); ok {
		t.Error("hero-name must not resolve in office source")
	}
	if _, ok, _ := svc.Get("office", "missing"); ok {
		t.Error("missing id resolved")
	}
}

// 什么都没配置：来源全部不可用，列表是空页而不是报错。
func TestEmptyDepsAreHonest(t *testing.T) {
	svc := New(Deps{})
	for _, sv := range svc.Sources() {
		if sv.Available || sv.Count != 0 || sv.Note == "" {
			t.Errorf("%s = %+v, want unavailable with a note", sv.Key, sv)
		}
	}
	page, err := svc.List(Filter{})
	if err != nil || page.Total != 0 || len(page.Entries) != 0 {
		t.Errorf("List = %+v, %v; want empty page", page, err)
	}
}
