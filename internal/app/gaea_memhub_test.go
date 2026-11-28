package app

// gaea_memhub_test.go — 记忆中枢只读服务的三个绑定（2026-11-28 记忆中枢重构·包1）：
// 经测试缝注入依赖，钉死来源清单、按空间 / 工作区取数、白名单拒绝与汇总。

import (
	"database/sql"
	"testing"

	"github.com/gaea/gaea/internal/gaea/db"
	"github.com/gaea/gaea/internal/gaea/memhub"
	"github.com/gaea/gaea/internal/gaea/memory"
)

func TestGaeaMemoryBindingsRouteThroughService(t *testing.T) {
	dir := t.TempDir()
	gdb := db.GetDatabase(dir)
	if gdb == nil {
		t.Fatal("GetDatabase nil")
	}
	t.Cleanup(func() { _ = db.CloseDatabase(dir) })

	office := memory.SQLiteStoreFor(gdb, dir, "/ws/a")
	for _, m := range []memory.Memory{
		{Name: "qufei", Title: "取费口径", Type: memory.TypeProject, Kind: memory.KindSemantic, Mode: "cost", Body: "按 2020 定额"},
		{Name: "play-note", Title: "乐园笔记", Type: memory.TypeProject, Kind: memory.KindSemantic, Space: "play", Body: "p"},
	} {
		if _, err := office.Save(m); err != nil {
			t.Fatalf("save %s: %v", m.Name, err)
		}
	}
	ps := memory.NewProfileStore(gdb)
	if err := ps.Save(memory.Memory{Name: "user-tz", Title: "时区", Type: memory.TypeUser, Kind: memory.KindSemantic, Body: "UTC+8"}); err != nil {
		t.Fatalf("profile save: %v", err)
	}

	SetMemHubDepsForTest(&memhub.Deps{
		Office: memhub.OfficeDeps{
			UserDir: dir, DB: func() *sql.DB { return gdb }, CurrentWorkspace: "/ws/a",
			Workspaces: func() []memhub.Workspace {
				return []memhub.Workspace{{Path: "/ws/a", Name: "a", Current: true}}
			},
		},
		ProfileDB: func() *sql.DB { return gdb },
	})
	t.Cleanup(func() { SetMemHubDepsForTest(nil) })
	a := &App{}

	sources := a.GaeaMemorySources()
	got := map[string]memhub.SourceView{}
	for _, sv := range sources {
		got[sv.Key] = sv
	}
	if len(sources) != 5 {
		t.Fatalf("Sources = %d entries, want 5", len(sources))
	}
	if sv := got[memhub.SourceOffice]; !sv.Available || sv.Count != 2 {
		t.Errorf("office = %+v, want available count 2", sv)
	}
	if sv := got[memhub.SourceProfile]; !sv.Available || sv.Count != 1 {
		t.Errorf("profile = %+v, want available count 1", sv)
	}
	for _, key := range []string{memhub.SourceWenxue, memhub.SourceWhisper, memhub.SourceDocs} {
		if got[key].Available {
			t.Errorf("%s should be unavailable without deps, got %+v", key, got[key])
		}
	}

	// 工位范围：办公的 work 条 + 画像；乐园条不出现。
	page, err := a.GaeaMemoryEntries(memhub.Filter{Space: memhub.SpaceWork})
	if err != nil {
		t.Fatalf("Entries: %v", err)
	}
	if page.Total != 2 || page.Entries[0].Source != memhub.SourceOffice || page.Entries[0].ModeLabel != "造价" {
		t.Fatalf("work scope = %+v", page)
	}
	// 白名单外的工作区拒绝，不按任意路径读桶。
	if _, err := a.GaeaMemoryEntries(memhub.Filter{Workspace: "C:/elsewhere"}); err == nil {
		t.Error("unknown workspace should be rejected")
	}

	summary, err := a.GaeaMemorySummary(memhub.Filter{})
	if err != nil {
		t.Fatalf("Summary: %v", err)
	}
	if summary.Total != 3 || summary.BySource[memhub.SourceOffice] != 2 || summary.ByMode["造价"] != 1 {
		t.Errorf("Summary = %+v", summary)
	}
	if len(summary.Workspaces) != 1 || summary.Workspaces[0].Name != "a" || summary.Workspaces[0].Count != 2 {
		t.Errorf("Workspaces = %+v", summary.Workspaces)
	}
}
