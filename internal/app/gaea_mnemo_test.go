package app

// 记忆浏览与管理绑定测试（2026-11-29 记忆体系从零重建）：注入隔离记忆库，
// 钉住范围取数、隐藏作品恒滤、写入后的生命周期、归属搬迁、检索与连线。

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	gaeaConfig "github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/mnemo"
)

func newMnemoApp(t *testing.T) (*App, *mnemo.Store) {
	t.Helper()
	restore := workspaceTestIsolate(t)
	t.Cleanup(restore)
	st, err := mnemo.Open(mnemo.Options{Root: t.TempDir()})
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })
	SetMnemoStoreForTest(st)
	t.Cleanup(ResetMnemoStoreForTest)
	t.Cleanup(func() { memHiddenBooksOverride = nil })
	return &App{core: &core{}}, st
}

// memSetWorkspace 把办公引擎的当前工作区指到 ws（「当前工作区」的默认落点与
// workspaceCurrent 标记都读它），用完还原。
func memSetWorkspace(t *testing.T, ws string) {
	t.Helper()
	orig := ga.cfg
	ga.cfg = &gaeaConfig.Config{Workspace: ws}
	t.Cleanup(func() { ga.cfg = orig })
}

func mustMemSave(t *testing.T, st *mnemo.Store, l mnemo.Loc, e mnemo.Entry) {
	t.Helper()
	if _, err := st.Save(context.Background(), l, e); err != nil {
		t.Fatalf("Save %q: %v", e.Name, err)
	}
}

func memIDs(page MemPageView) []string {
	out := make([]string, 0, len(page.Entries))
	for _, e := range page.Entries {
		out = append(out, e.ID)
	}
	return out
}

func TestMnemoEntriesSourcesAndPrivacy(t *testing.T) {
	a, st := newMnemoApp(t)
	ws := t.TempDir()
	officeWS := mnemo.Loc{Board: mnemo.BoardOffice, Dir: mnemo.WorkspaceKey(ws)}
	hiddenBook, openBook := t.TempDir(), t.TempDir()
	hiddenName := filepath.Base(hiddenBook)

	mustMemSave(t, st, mnemo.Loc{Board: mnemo.BoardOffice}, mnemo.Entry{Name: "board-rule", Title: "板块规矩", Summary: "本板块都守", Body: "板块级正文。", Type: mnemo.TypeProject})
	mustMemSave(t, st, officeWS, mnemo.Entry{Name: "ws-fact", Title: "工作区事实", Summary: "只在本工作区", Body: "工作区级正文。", Type: mnemo.TypeProject})
	mustMemSave(t, st, officeWS, mnemo.Entry{Name: "cost-only", Title: "造价专属", Summary: "只在造价档", Body: "造价档正文。", Type: mnemo.TypeProject, Mode: "cost"})
	// 待认领目录不收直接写入（只经搬迁归位）：按导入器的形态直接落文件。
	memWriteUnclaimed(t, st, "orphan", "待认领", "对不回工作区", "待认领正文。")
	mustMemSave(t, st, mnemo.Loc{Board: mnemo.BoardWenxue, Dir: mnemo.WorkspaceKey(openBook)}, mnemo.Entry{Name: "open-book", Title: "公开作品设定", Summary: "公开作品的设定", Body: "公开作品正文。", Type: mnemo.TypeProject})
	mustMemSave(t, st, mnemo.Loc{Board: mnemo.BoardWenxue, Dir: mnemo.WorkspaceKey(hiddenBook)}, mnemo.Entry{Name: "hidden-book", Title: "隐藏作品设定", Summary: "隐藏作品的设定", Body: "隐藏作品正文。", Type: mnemo.TypeProject})
	memHiddenBooksOverride = []string{hiddenName}

	// 来源：四个板块都在册；办公在用 4 条（板块级 1 + 工作区 2 + 待认领 1），
	// 文学只见公开作品的 1 条。
	srcs := a.GaeaMemorySources()
	if len(srcs) != len(mnemo.Boards()) {
		t.Fatalf("来源数 = %d, want %d", len(srcs), len(mnemo.Boards()))
	}
	counts := map[string]int{}
	for _, s := range srcs {
		counts[s.Key] = s.Count
		if !s.Available || !s.Writable {
			t.Errorf("%s 应可用可写：%+v", s.Key, s)
		}
	}
	if counts[mnemo.BoardOffice] != 4 || counts[mnemo.BoardWenxue] != 1 || counts[mnemo.BoardHuimeng] != 0 {
		t.Errorf("各板块在用数不对：%v", counts)
	}

	// 全量列表：五条可见（隐藏作品那条不出现），线格式带板块 / 归属 / 状态。
	page, err := a.GaeaMemoryEntries(MemFilterView{})
	if err != nil {
		t.Fatalf("GaeaMemoryEntries: %v", err)
	}
	got := strings.Join(memIDs(page), ",")
	for _, want := range []string{"board-rule", "ws-fact", "cost-only", "orphan", "open-book"} {
		if !strings.Contains(got, want) {
			t.Errorf("列表应含 %s：%v", want, memIDs(page))
		}
	}
	if strings.Contains(got, "hidden-book") || page.Total != 5 {
		t.Errorf("隐藏作品的记忆不应出现，总数应为 5：%v total=%d", memIDs(page), page.Total)
	}
	for _, e := range page.Entries {
		switch e.ID {
		case "board-rule":
			if e.Level != memLevelBoard || e.Source != mnemo.BoardOffice || e.Dir != "" {
				t.Errorf("板块级条目形态不对：%+v", e)
			}
		case "ws-fact":
			if e.Level != memLevelWorkspace || e.WorkspaceBucket != officeWS.Dir || e.WorkspaceName != filepath.Base(ws) {
				t.Errorf("工作区级条目形态不对：%+v", e)
			}
		case "orphan":
			if e.Level != memLevelUnclaimed || !e.WorkspaceUnknown {
				t.Errorf("待认领条目形态不对：%+v", e)
			}
		case "cost-only":
			if e.Mode != "cost" || e.ModeLabel != "造价" || e.Status != mnemo.StatusActive {
				t.Errorf("模式条目形态不对：%+v", e)
			}
		}
	}

	// 范围收窄：只看办公、只看当前工作区、只看造价、只看待认领、按名取。
	onlyWS, _ := a.GaeaMemoryEntries(MemFilterView{Sources: []string{"office"}, Workspace: ws})
	if ids := memIDs(onlyWS); len(ids) != 2 || strings.Contains(strings.Join(ids, ","), "board-rule") {
		t.Errorf("按工作区取数应只有该工作区的两条：%v", ids)
	}
	onlyCost, _ := a.GaeaMemoryEntries(MemFilterView{Mode: "cost"})
	if ids := memIDs(onlyCost); len(ids) != 1 || ids[0] != "cost-only" {
		t.Errorf("按模式取数：%v", ids)
	}
	onlyOrphan, _ := a.GaeaMemoryEntries(MemFilterView{Dirs: []string{mnemo.DirUnclaimed}})
	if ids := memIDs(onlyOrphan); len(ids) != 1 || ids[0] != "orphan" {
		t.Errorf("待认领目录取数：%v", ids)
	}
	byID, _ := a.GaeaMemoryEntries(MemFilterView{IDs: []string{"WS-FACT", "board-rule"}})
	if len(byID.Entries) != 2 {
		t.Errorf("按名取数应两条：%v", memIDs(byID))
	}
	q, _ := a.GaeaMemoryEntries(MemFilterView{Query: "隐藏作品"})
	if len(q.Entries) != 0 {
		t.Errorf("字面搜索也不许漏出隐藏作品：%v", memIDs(q))
	}
	// 未知工作区路径 = 空页，不报错也不按任意路径取数。
	none, err := a.GaeaMemoryEntries(MemFilterView{Workspace: `Z:\no-such\workspace`})
	if err != nil || none.Total != 0 || none.Entries == nil {
		t.Errorf("未知工作区应是空页：%+v %v", none, err)
	}
	// 分页。
	p1, _ := a.GaeaMemoryEntries(MemFilterView{Limit: 2})
	p2, _ := a.GaeaMemoryEntries(MemFilterView{Limit: 2, Offset: 2})
	if len(p1.Entries) != 2 || !p1.Truncated || len(p2.Entries) != 2 || p2.Entries[0].ID == p1.Entries[0].ID {
		t.Errorf("分页不对：%v / %v", memIDs(p1), memIDs(p2))
	}

	// 隐藏作品的记忆：详情按不存在处理，改、删、搬一律拒绝。
	hiddenLoc := mnemo.Loc{Board: mnemo.BoardWenxue, Dir: mnemo.WorkspaceKey(hiddenBook)}
	if _, err := a.GaeaMemoryEntry(mnemo.BoardWenxue, hiddenLoc.Dir, "hidden-book"); err != mnemo.ErrNotFound {
		t.Errorf("隐藏作品的记忆详情应按不存在处理：%v", err)
	}
	if err := a.GaeaMemoryArchive(mnemo.BoardWenxue, hiddenLoc.Dir, "hidden-book"); err != mnemo.ErrNotFound {
		t.Errorf("不许归档隐藏作品的记忆：%v", err)
	}
	if err := a.GaeaMemoryPurge(mnemo.BoardWenxue, hiddenLoc.Dir, "hidden-book"); err != mnemo.ErrNotFound {
		t.Errorf("不许删除隐藏作品的记忆：%v", err)
	}
	if err := a.GaeaMemoryMove(mnemo.BoardWenxue, hiddenLoc.Dir, "", []string{"hidden-book"}, ""); err != mnemo.ErrNotFound {
		t.Errorf("不许搬走隐藏作品的记忆：%v", err)
	}
	// 文学板块的归属清单标出隐藏，其余照常。
	wss, err := a.GaeaMemoryWorkspaces(mnemo.BoardWenxue)
	if err != nil {
		t.Fatal(err)
	}
	hiddenRows, openRows := 0, 0
	for _, w := range wss {
		if w.Hidden {
			hiddenRows++
		}
		if w.Name == filepath.Base(openBook) {
			openRows++
		}
	}
	if hiddenRows != 1 || openRows != 1 {
		t.Errorf("文学归属清单应标出 1 个隐藏作品与 1 个公开作品：%+v", wss)
	}
}

func TestMnemoEntryLifecycleAndMove(t *testing.T) {
	a, st := newMnemoApp(t)
	ws := t.TempDir()
	memSetWorkspace(t, ws)
	key := mnemo.WorkspaceKey(ws)

	// 新建：没给目录 → 落当前工作区，来路 manual。
	saved, err := a.GaeaMemorySave(MemEntryView{Source: mnemo.BoardOffice, ID: "new-fact", Title: "新条目", Summary: "一行钩子", Body: "正文内容。", Type: mnemo.TypeFeedback, Tags: []string{"交付"}})
	if err != nil {
		t.Fatalf("GaeaMemorySave: %v", err)
	}
	if saved.Origin != mnemo.OriginManual || saved.Level != memLevelWorkspace || saved.Dir != key || saved.Status != mnemo.StatusActive || !saved.WorkspaceCurrent {
		t.Errorf("新建形态不对：%+v", saved)
	}
	// 更新：不给目录也认得这条（已存在于当前工作区）→ 原地更新，来路与创建时间
	// 保留，旧版本留底。
	saved2, err := a.GaeaMemorySave(MemEntryView{Source: mnemo.BoardOffice, ID: "new-fact", Title: "新条目", Summary: "一行钩子", Body: "改过的正文。", Type: mnemo.TypeFeedback})
	if err != nil {
		t.Fatalf("GaeaMemorySave 更新: %v", err)
	}
	if saved2.Origin != mnemo.OriginManual || saved2.Created != saved.Created || saved2.Body != "改过的正文。" || saved2.Dir != key {
		t.Errorf("更新形态不对：%+v", saved2)
	}
	// 指明板块级：落 _board，与工作区级那条互不覆盖（不同名）。
	if b, err := a.GaeaMemorySave(MemEntryView{Source: mnemo.BoardOffice, ID: "board-fact", Level: memLevelBoard, Summary: "板块级钩子", Body: "板块级正文。", Type: mnemo.TypeUser}); err != nil || b.Level != memLevelBoard {
		t.Errorf("指明板块级应落 _board：%+v %v", b, err)
	}
	detail, err := a.GaeaMemoryEntry(mnemo.BoardOffice, key, "new-fact")
	if err != nil || len(detail.Versions) != 1 || detail.Versions[0].Body != "正文内容。" {
		t.Errorf("更新应留一个旧版本：%v %v", detail, err)
	}
	// 非法输入。
	if _, err := a.GaeaMemorySave(MemEntryView{Source: "nope", ID: "x"}); err == nil {
		t.Error("未知板块应报错")
	}
	if _, err := a.GaeaMemorySave(MemEntryView{Source: mnemo.BoardOffice, Body: "没有名称与摘要"}); err == nil {
		t.Error("空名称 / 空内容应报错")
	}
	if _, err := a.GaeaMemorySave(MemEntryView{Source: mnemo.BoardOffice, Dir: mnemo.DirUnclaimed, ID: "y", Summary: "s"}); err == nil {
		t.Error("待认领目录不許直接写入")
	}

	// 固化 → 改名（旧版本跟着走）→ 归档 → 恢复 → 失效 → 恢复 → 删除。
	if err := a.GaeaMemorySetPinned(mnemo.BoardOffice, key, "new-fact", true); err != nil {
		t.Fatal(err)
	}
	renamed, err := a.GaeaMemoryRename(mnemo.BoardOffice, key, "new-fact", "改名后")
	if err != nil {
		t.Fatalf("GaeaMemoryRename: %v", err)
	}
	if renamed.ID != "改名后" || !renamed.Pinned {
		t.Errorf("改名形态不对：%+v", renamed)
	}
	if d, _ := a.GaeaMemoryEntry(mnemo.BoardOffice, key, "改名后"); len(d.Versions) != 1 {
		t.Errorf("旧版本应跟到新名称下：%+v", d)
	}
	if err := a.GaeaMemoryArchive(mnemo.BoardOffice, key, "改名后"); err != nil {
		t.Fatal(err)
	}
	if page, _ := a.GaeaMemoryEntries(MemFilterView{Dirs: []string{key}}); strings.Contains(strings.Join(memIDs(page), ","), "改名后") {
		t.Errorf("归档后不应出现在默认列表：%v", memIDs(page))
	}
	if page, _ := a.GaeaMemoryEntries(MemFilterView{Status: mnemo.StatusArchived}); len(page.Entries) != 1 || page.Entries[0].Status != mnemo.StatusArchived || page.Entries[0].ArchivedAt == "" {
		t.Errorf("回收站列表应有一条：%+v", page.Entries)
	}
	if err := a.GaeaMemoryUnarchive(mnemo.BoardOffice, key, "改名后"); err != nil {
		t.Fatal(err)
	}
	if err := a.GaeaMemoryInvalidate(mnemo.BoardOffice, key, "改名后", "已被新事实推翻", ""); err != nil {
		t.Fatal(err)
	}
	if page, _ := a.GaeaMemoryEntries(MemFilterView{Status: mnemo.StatusInvalid}); len(page.Entries) != 1 || page.Entries[0].InvalidReason != "已被新事实推翻" {
		t.Errorf("失效列表应带理由：%+v", page.Entries)
	}
	if err := a.GaeaMemoryRestore(mnemo.BoardOffice, key, "改名后"); err != nil {
		t.Fatal(err)
	}
	if err := a.GaeaMemoryPurge(mnemo.BoardOffice, key, "改名后"); err != nil {
		t.Fatal(err)
	}
	if page, _ := a.GaeaMemoryEntries(MemFilterView{Status: mnemo.StatusAll}); strings.Join(memIDs(page), ",") != "board-fact" {
		t.Errorf("彻底删除后只剩板块级那条：%v", memIDs(page))
	}
	if _, err := a.GaeaMemoryEntry(mnemo.BoardOffice, key, "改名后"); err != mnemo.ErrNotFound {
		t.Errorf("删除后详情应报不存在：%v", err)
	}

	// 归属搬迁：待认领 → 当前工作区；撞名整批拒绝。
	memWriteUnclaimed(t, st, "to-claim", "待认领条目", "s", "b")
	if err := a.GaeaMemoryMove(mnemo.BoardOffice, mnemo.DirUnclaimed, key, []string{"to-claim"}, ws); err != nil {
		t.Fatalf("GaeaMemoryMove: %v", err)
	}
	if e, ok := mustGet(t, st, mnemo.Loc{Board: mnemo.BoardOffice, Dir: key}, "to-claim"); !ok || e.Loc.Dir != key {
		t.Errorf("搬过来的条目应落在工作区目录：%+v ok=%v", e, ok)
	}
	if meta, err := os.ReadFile(filepath.Join(st.Root(), mnemo.BoardOffice, key, mnemo.FileWorkspaceMeta)); err != nil || !strings.Contains(string(meta), filepath.Base(ws)) {
		t.Errorf("搬迁应给工作区目录补 _workspace.json：%s %v", meta, err)
	}
	if page, _ := a.GaeaMemoryEntries(MemFilterView{Dirs: []string{mnemo.DirUnclaimed}}); page.Total != 0 {
		t.Errorf("待认领应清空：%v", memIDs(page))
	}
	if ov := a.GaeaMemoryOverview(); ov.Unclaimed != 0 || ov.Boards[0].Unclaimed != 0 || ov.Root != st.Root() {
		t.Errorf("总览应反映待认领清零：%+v", ov)
	}
	// 跨板块搬迁拒绝。
	if err := a.GaeaMemoryMove(mnemo.BoardOffice, key, key, []string{"to-claim"}, ""); err == nil {
		t.Error("源与目标相同应报错")
	}
}

// memWriteUnclaimed 按导入器的形态往办公板块的待认领目录落一个条目文件。
func memWriteUnclaimed(t *testing.T, st *mnemo.Store, name, title, summary, body string) {
	t.Helper()
	dir := filepath.Join(st.Root(), mnemo.BoardOffice, mnemo.DirUnclaimed)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	file := "---\nname: " + name + "\ntitle: " + title + "\nsummary: " + summary + "\ntype: project\n" +
		"origin: imported\ncreated: 2026-11-29T00:00:00Z\nupdated: 2026-11-29T00:00:00Z\n---\n" + body + "\n"
	if err := os.WriteFile(filepath.Join(dir, name+".md"), []byte(file), 0o644); err != nil {
		t.Fatal(err)
	}
}

func mustGet(t *testing.T, st *mnemo.Store, l mnemo.Loc, name string) (mnemo.Entry, bool) {
	t.Helper()
	e, err := st.Get(l, name)
	return e, err == nil
}

func TestMnemoRecallGraphAndStatus(t *testing.T) {
	a, st := newMnemoApp(t)
	// 接一个确定性的假向量服务：含「取费」的文本一个方向，含「交付」的另一个方向。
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
			if strings.Contains(s, "取费") {
				vec[0] = 1
			}
			if strings.Contains(s, "交付") {
				vec[1] = 1
			}
			data = append(data, map[string]any{"index": i, "embedding": vec})
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"data": data})
	}))
	t.Cleanup(srv.Close)
	_ = st.Close()
	SetMnemoStoreForTest(nil)
	vec, err := mnemo.NewLocal(mnemo.LocalOptions{Root: t.TempDir(), EmbedBaseURL: srv.URL, EmbedModel: "bge-m3"})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = vec.Close() })
	SetMnemoStoreForTest(vec)
	board := mnemo.Loc{Board: mnemo.BoardOffice}
	for _, e := range []mnemo.Entry{
		{Name: "fee-rule", Title: "取费规矩", Summary: "按定额站规则计取费用", Body: "按定额站规则计取费用，不下浮。", Type: mnemo.TypeProject},
		{Name: "fee-rule-2", Title: "取费规定", Summary: "按定额站规则计取的费用", Body: "按定额站规则计取的费用，不下浮。", Type: mnemo.TypeProject},
		{Name: "export-format", Title: "交付格式", Summary: "交付文件一律导出 PDF", Body: "交付文件一律导出 PDF。", Type: mnemo.TypeProject},
		{Name: "old-rule", Title: "旧规矩", Summary: "旧的取费规矩", Body: "旧的取费做法。", Type: mnemo.TypeProject},
	} {
		mustMemSave(t, vec, board, e)
	}
	if err := vec.Invalidate(board, "old-rule", "已作废", ""); err != nil {
		t.Fatal(err)
	}

	recall, err := a.GaeaMemoryRecall(MemFilterView{Sources: []string{"office"}}, "取费怎么做", 5)
	if err != nil {
		t.Fatalf("GaeaMemoryRecall: %v", err)
	}
	names := map[string]bool{}
	for _, h := range recall.Hits {
		names[h.Entry.ID] = true
	}
	if !names["fee-rule"] || !names["fee-rule-2"] || names["old-rule"] || names["export-format"] {
		t.Errorf("检索应命中两条在用的取费记忆（失效的不出现、无关的不出现）：%+v", recall.Hits)
	}
	if !recall.Semantic || recall.Rerank {
		t.Errorf("有向量引擎、没配精排：semantic=true reranked=false：%+v", recall)
	}
	if recall.Note == "" {
		t.Error("没配精排应如实说明")
	}
	// 空查询：空结果不报错；别的板块查不到办公的记忆。
	if r, err := a.GaeaMemoryRecall(MemFilterView{}, "  ", 5); err != nil || len(r.Hits) != 0 {
		t.Errorf("空查询：%+v %v", r, err)
	}
	if r, err := a.GaeaMemoryRecall(MemFilterView{Sources: []string{"wenxue"}}, "取费怎么做", 5); err != nil || len(r.Hits) != 0 {
		t.Errorf("文学板块不应查到办公记忆：%+v %v", r, err)
	}

	// 连线：两条取费记忆相连；失效条目不成节点。
	g, err := a.GaeaMemoryGraph(MemFilterView{Sources: []string{"office"}}, 0.5, 3)
	if err != nil {
		t.Fatalf("GaeaMemoryGraph: %v", err)
	}
	if len(g.Nodes) != 3 || len(g.Links) != 1 || !g.Semantic {
		t.Errorf("应有 3 个节点、1 条连线：%+v / %+v", g.Nodes, g.Links)
	}
	ends := g.Links[0].Source + "|" + g.Links[0].Target
	if !strings.Contains(ends, "fee-rule|") && !strings.Contains(ends, "|fee-rule") {
		t.Errorf("连线端点不对：%+v", g.Links[0])
	}

	// 状态与总览：后端健康如实、四个板块会话位齐全（引擎未就绪 Ready=false）。
	// 聊天的记忆会话是进程级登记的，别的测试里普通对话会懒建一份——先清掉。
	resetChatMemoriesForTest()
	status := a.GaeaMemoryStatus()
	if status.Root != vec.Root() || !status.Health.EmbedAvailable || status.Health.RerankConfigured || len(status.Boards) != len(mnemo.Boards()) {
		t.Errorf("状态不对：%+v", status)
	}
	for _, b := range status.Boards {
		if b.Ready {
			t.Errorf("引擎未就绪时 %s.Ready 应为 false", b.Board)
		}
	}
	ov := a.GaeaMemoryOverview()
	if ov.Boards[0].Live != 3 || ov.Boards[0].Invalid != 1 || ov.Boards[0].BoardLevel != 4 || ov.Health.Indexed != 4 || ov.Health.Vectorized != 4 {
		t.Errorf("总览计数不对：%+v %+v", ov.Boards[0], ov.Health)
	}
	// 规则文档：引擎未就绪时报错而不是空成功。
	if _, err := a.GaeaMemoryDocs(mnemo.BoardOffice); err == nil || !strings.Contains(err.Error(), "未就绪") {
		t.Errorf("引擎未就绪时文档面应报错：%v", err)
	}
	if _, err := a.GaeaMemoryWorkspaces("nope"); err == nil {
		t.Error("未知板块应报错")
	}
}

func TestMnemoStoreUnavailableIsHonest(t *testing.T) {
	// 用户目录解析不了：读面如实说明、不 panic；写面报错。
	restore := workspaceTestIsolate(t)
	t.Cleanup(restore)
	t.Setenv("APPDATA", "")
	t.Setenv("XDG_CONFIG_HOME", "")
	a := &App{core: &core{}}
	if st := a.memoryStore(); st != nil {
		t.Fatalf("用户目录解析不了时不应建库：%s", st.Root())
	}
	srcs := a.GaeaMemorySources()
	if len(srcs) == 0 || srcs[0].Available || srcs[0].Note == "" {
		t.Errorf("来源应如实标不可用：%+v", srcs)
	}
	page, err := a.GaeaMemoryEntries(MemFilterView{})
	if err != nil || page.Entries == nil || len(page.Notes) == 0 {
		t.Errorf("不可用时应返回空页带说明：%+v %v", page, err)
	}
	if _, err := a.GaeaMemorySave(MemEntryView{Source: mnemo.BoardOffice, ID: "x", Summary: "s"}); err == nil {
		t.Error("不可用时写入应报错")
	}
	if view, err := a.GaeaUnifiedSearch("随便", 10); err != nil || view.Memory == nil || len(view.Memory) != 0 {
		t.Errorf("记忆库不可用时统一检索的记忆组应为空数组：%+v %v", view, err)
	}
}
