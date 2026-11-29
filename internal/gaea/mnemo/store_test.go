package mnemo

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestOpenRequiresRoot(t *testing.T) {
	if _, err := Open(Options{}); !errors.Is(err, ErrNoRoot) {
		t.Fatalf("空根应报 ErrNoRoot，got %v", err)
	}
	s := newTestStore(t, nil, nil)
	if _, err := s.Session(context.Background(), SessionOptions{Scope: Scope{Board: "main"}}); !errors.Is(err, ErrUnknownBoard) {
		t.Errorf("未知板块应拒绝开会话，got %v", err)
	}
	if _, err := s.List(Filter{Board: "main"}); !errors.Is(err, ErrUnknownBoard) {
		t.Errorf("未知板块应拒绝列表，got %v", err)
	}
	if _, err := s.Get(Loc{Board: "office", Dir: "../x"}, "a"); !errors.Is(err, ErrInvalidLoc) {
		t.Errorf("带路径穿越的目录键应拒绝，got %v", err)
	}
	if _, err := s.Get(Loc{Board: "office", Dir: DirBoard}, "a"); !errors.Is(err, ErrInvalidLoc) {
		t.Errorf("_board 不是合法目录键，got %v", err)
	}
}

func TestSaveGetList(t *testing.T) {
	s := newTestStore(t, nil, nil)
	ctx := context.Background()
	board := Loc{Board: BoardOffice}
	ws := Loc{Board: BoardOffice, Dir: "ws-a"}

	a := mustSave(t, s, board, sampleEntry("cost-rule", "取费规矩", "按省合并后套定额", "综合单价按省合并后套定额。"))
	mustSave(t, s, ws, Entry{Name: "huangjia-schedule", Title: "黄甲工期", Body: "总工期 180 天", Type: TypeProject, Mode: "cost"})

	// 文件落对目录：板块级进 _board，工作区级进工作区目录。
	for _, p := range []string{
		filepath.Join(s.Root(), "office", DirBoard, "cost-rule.md"),
		filepath.Join(s.Root(), "office", "ws-a", "huangjia-schedule.md"),
	} {
		if _, err := os.Stat(p); err != nil {
			t.Errorf("条目文件应存在：%s", p)
		}
	}
	// 首次写入新工作区目录时顺手落了 _workspace.json。
	if meta, ok := readWorkspaceMeta(s.dir(ws)); !ok || meta.Path == "" || meta.Name != "ws-a" {
		t.Errorf("工作区元数据应已写入，got %+v %v", meta, ok)
	}

	got, err := s.Get(board, " Cost-Rule ")
	if err != nil {
		t.Fatalf("Get: %v", err)
	}
	if got.Name != "cost-rule" || got.Title != "取费规矩" || got.Summary != "按省合并后套定额" || got.Body != "综合单价按省合并后套定额。" {
		t.Errorf("读回字段不对：%+v", got)
	}
	if got.Loc != board || got.Status() != StatusActive || got.Origin != OriginManual || got.Type != TypeProject {
		t.Errorf("默认字段不对：%+v", got)
	}
	if got.Created.IsZero() || !got.Updated.Equal(got.Created) || !got.Created.Equal(a.Created) {
		t.Errorf("时间戳不对：%+v", got)
	}
	if _, err := s.Get(board, "nope"); !errors.Is(err, ErrNotFound) {
		t.Errorf("不存在的条目应报 ErrNotFound，got %v", err)
	}

	all, err := s.List(Filter{})
	if err != nil || len(all) != 2 {
		t.Fatalf("List 全部应 2 条，got %d %v", len(all), err)
	}
	if all[0].Name != "cost-rule" || all[0].Loc != board || all[1].Name != "huangjia-schedule" || all[1].Loc != ws {
		t.Errorf("排序应为板块级在前、再按归属与名称：%+v", all)
	}
	onlyWS, _ := s.List(Filter{Board: BoardOffice, Dirs: []string{"ws-a"}})
	if len(onlyWS) != 1 || onlyWS[0].Mode != "cost" {
		t.Errorf("按归属目录过滤不对：%+v", onlyWS)
	}
	if empty, _ := s.List(Filter{Board: BoardWenxue}); len(empty) != 0 {
		t.Errorf("别的板块不应看见，got %d", len(empty))
	}
	if _, err := s.Save(ctx, board, Entry{Name: "x", Title: "t"}); !errors.Is(err, ErrEmpty) {
		t.Errorf("没有正文也没有摘要应拒绝，got %v", err)
	}
}

func TestSaveUpdateKeepsVersion(t *testing.T) {
	s := newTestStore(t, nil, nil)
	ctx := context.Background()
	l := Loc{Board: BoardOffice}

	e1 := mustSave(t, s, l, sampleEntry("r", "标题", "摘要", "第一版正文"))
	again, err := s.Save(ctx, l, sampleEntry("r", "标题", "摘要", "第一版正文"))
	if err != nil || !again.Updated.Equal(e1.Updated) {
		t.Fatalf("内容没变再存不应刷新时间：%v %+v", err, again)
	}
	if vs, _ := s.Versions(l, "r"); len(vs) != 0 {
		t.Fatalf("内容没变不应留旧版，got %d", len(vs))
	}

	e2 := mustSave(t, s, l, sampleEntry("r", "标题", "摘要", "第二版正文"))
	if !e2.Created.Equal(e1.Created) || !e2.Updated.After(e1.Updated) {
		t.Errorf("更新应保留创建时间、刷新更新时间：%+v", e2)
	}
	vs, _ := s.Versions(l, "r")
	if len(vs) != 1 || vs[0].Body != "第一版正文" || !vs[0].Updated.Equal(e1.Updated) {
		t.Errorf("改正文应留旧版（原文与原时间），got %+v", vs)
	}

	// 只切固化是状态变更：不留旧版。
	if err := s.SetPinned(l, "r", true); err != nil {
		t.Fatal(err)
	}
	if vs, _ = s.Versions(l, "r"); len(vs) != 1 {
		t.Errorf("状态变更不应留旧版，got %d", len(vs))
	}
	mustSave(t, s, l, sampleEntry("r", "标题", "摘要", "第一版正文"))
	if vs, _ = s.Versions(l, "r"); len(vs) != 2 || vs[0].Body != "第二版正文" {
		t.Errorf("再改一次应再留一版、新的在前，got %+v", vs)
	}
}

func TestSaveNameTaken(t *testing.T) {
	s := newTestStore(t, nil, nil)
	ctx := context.Background()
	board := Loc{Board: BoardOffice}
	ws, ws2 := Loc{Board: BoardOffice, Dir: "ws-a"}, Loc{Board: BoardOffice, Dir: "ws-b"}

	mustSave(t, s, ws, sampleEntry("rule", "t", "s", "工作区已有"))
	_, err := s.Save(ctx, board, sampleEntry("rule", "t", "s", "想存成板块级"))
	var taken *NameTakenError
	if !errors.As(err, &taken) || taken.At != ws {
		t.Fatalf("工作区已有同名时板块级应撞名并点名位置，got %v", err)
	}
	mustSave(t, s, board, sampleEntry("top", "t", "s", "板块级已有"))
	if _, err := s.Save(ctx, ws, sampleEntry("top", "t", "s", "想存进工作区")); !errors.As(err, &taken) || taken.At != board {
		t.Fatalf("板块级已有同名时工作区应撞名，got %v", err)
	}
	// 不同工作区同名合法：它们永不同时可见。
	mustSave(t, s, ws2, sampleEntry("rule", "t", "s", "另一个工作区"))
	// 同一目录同名 = 按名更新，不是撞。
	mustSave(t, s, ws, sampleEntry("rule", "t", "s", "更新后的正文"))
	// 别的板块同名合法。
	mustSave(t, s, Loc{Board: BoardWenxue}, sampleEntry("rule", "t", "s", "文学的"))
}

func TestCrossBoardInvisible(t *testing.T) {
	s := newTestStore(t, nil, nil)
	wsPath := t.TempDir()
	key := WorkspaceKey(wsPath)
	mustSave(t, s, Loc{Board: BoardOffice, Dir: key}, sampleEntry("office-rule", "办公规矩", "s", "交付件放根目录"))
	mustSave(t, s, Loc{Board: BoardOffice}, sampleEntry("office-board", "办公板块级", "s", "先查造价库"))
	mustSave(t, s, Loc{Board: BoardWenxue, Dir: key}, sampleEntry("wenxue-rule", "文学规矩", "s", "剧情事实写角色卡"))
	mustSave(t, s, Loc{Board: BoardOffice, Dir: "other-ws"}, sampleEntry("other-ws-rule", "别的工作区", "s", "互不可见"))

	visibleNames := func(sc Scope) []string {
		var out []string
		for _, e := range openSession(t, s, sc).Visible() {
			out = append(out, e.Name)
		}
		return out
	}
	// 同一个工作区路径，办公与文学各存一条：各自只看见自己的板块（含板块级）。
	if got := visibleNames(Scope{Board: BoardOffice, Workspace: wsPath}); strings.Join(got, ",") != "office-board,office-rule" {
		t.Errorf("办公会话可见集不对：%v", got)
	}
	if got := visibleNames(Scope{Board: BoardWenxue, Workspace: wsPath}); strings.Join(got, ",") != "wenxue-rule" {
		t.Errorf("文学会话可见集不对：%v", got)
	}
	// 同板块的另一个工作区看不见。
	if got := visibleNames(Scope{Board: BoardOffice, Workspace: t.TempDir()}); strings.Join(got, ",") != "office-board" {
		t.Errorf("别的办公工作区只应看见板块级：%v", got)
	}
	// 无工作区的会话只看板块级。
	if got := visibleNames(Scope{Board: BoardOffice}); strings.Join(got, ",") != "office-board" {
		t.Errorf("无工作区会话只应看见板块级：%v", got)
	}
	// 检索同样不跨板块。
	se := openSession(t, s, Scope{Board: BoardWenxue, Workspace: wsPath})
	hits, err := se.Search(context.Background(), "交付件放根目录", 5)
	if err != nil || len(hits) != 0 {
		t.Errorf("文学会话检索不应命中办公记忆：%v %v", hits, err)
	}
}

func TestChineseNameDerived(t *testing.T) {
	s := newTestStore(t, nil, nil)
	l := Loc{Board: BoardOffice}
	e := mustSave(t, s, l, Entry{Title: "六表测算模版要套专业版式", Summary: "不要裸默认样式", Body: "正文", Type: TypeFeedback})
	want := "六表测算模版要套专业版式"
	if e.Name != want {
		t.Fatalf("中文名应由标题派生，got %q", e.Name)
	}
	if _, err := os.Stat(filepath.Join(s.dir(l), want+".md")); err != nil {
		t.Errorf("文件名应为中文名：%v", err)
	}
	if got, err := s.Get(l, want); err != nil || got.Title != e.Title {
		t.Errorf("按中文名读回失败：%v %+v", err, got)
	}
	// 名称里全是标点：退到摘要。
	e = mustSave(t, s, l, Entry{Title: "？？！", Summary: "编码对齐规则", Body: "正文"})
	if e.Name != "编码对齐规则" {
		t.Errorf("应退到摘要派生，got %q", e.Name)
	}
	names := ExtractCitationNames("采纳了 [MEM:六表测算模版要套专业版式] 这条")
	if len(names) != 1 || names[0] != want {
		t.Errorf("中文引用键应能提取，got %v", names)
	}
}

func TestSaveSanitizesSecrets(t *testing.T) {
	s := newTestStore(t, nil, nil)
	l := Loc{Board: BoardOffice}
	e := mustSave(t, s, l, sampleEntry("with-secret", "t", "api_key = abcd1234efgh", "token: ZZZZ9999YYYY8888"))
	if strings.Contains(e.Summary+e.Body, "abcd1234efgh") || strings.Contains(e.Body, "ZZZZ9999YYYY8888") {
		t.Errorf("落盘前应脱敏：%+v", e)
	}
	raw, _ := os.ReadFile(filepath.Join(s.dir(l), "with-secret.md"))
	if strings.Contains(string(raw), "abcd1234efgh") || !strings.Contains(string(raw), "api_key = "+redactedPlaceholder) {
		t.Errorf("文件里不应有密钥：%s", raw)
	}
}

func TestLifecycle(t *testing.T) {
	s := newTestStore(t, nil, nil)
	l := Loc{Board: BoardOffice}
	mustSave(t, s, l, sampleEntry("r", "t", "s", "正文"))

	// 归档 → 回收站 → 恢复。
	if err := s.Archive(l, "r"); err != nil {
		t.Fatal(err)
	}
	got, _ := s.Get(l, "r")
	if got.Status() != StatusArchived || got.ArchivedAt.IsZero() || got.Live() {
		t.Errorf("归档后状态不对：%+v", got)
	}
	if list, _ := s.List(Filter{}); len(list) != 0 {
		t.Errorf("默认列表不应含归档条目，got %d", len(list))
	}
	if list, _ := s.List(Filter{Status: StatusArchived}); len(list) != 1 {
		t.Errorf("回收站应列出归档条目，got %d", len(list))
	}
	if err := s.Unarchive(l, "r"); err != nil {
		t.Fatal(err)
	}
	if got, _ = s.Get(l, "r"); got.Status() != StatusActive || !got.ArchivedAt.IsZero() {
		t.Errorf("恢复后应回在用：%+v", got)
	}

	// 失效 → 恢复。
	if err := s.Invalidate(l, "r", "", ""); err == nil {
		t.Error("失效至少要理由或取代者")
	}
	if err := s.Invalidate(l, "r", "", "r"); err == nil {
		t.Error("不能被自己取代")
	}
	if err := s.Invalidate(l, "r", "被新规矩取代", "r2"); err != nil {
		t.Fatal(err)
	}
	got, _ = s.Get(l, "r")
	if got.Status() != StatusInvalid || got.Live() || got.SupersededBy != "r2" || got.InvalidReason != "被新规矩取代" || got.InvalidAt.IsZero() {
		t.Errorf("失效后字段不对：%+v", got)
	}
	if got.Body != "正文" {
		t.Error("失效不删除：原文应保留")
	}
	if err := s.Restore(l, "r"); err != nil {
		t.Fatal(err)
	}
	if got, _ = s.Get(l, "r"); got.Status() != StatusActive || got.SupersededBy != "" || got.InvalidReason != "" || !got.InvalidAt.IsZero() {
		t.Errorf("撤销失效后字段应清空：%+v", got)
	}

	// 固化开关。
	if err := s.SetPinned(l, "r", true); err != nil {
		t.Fatal(err)
	}
	if got, _ = s.Get(l, "r"); got.Status() != StatusPinned {
		t.Errorf("固化后状态不对：%+v", got)
	}
	if err := s.SetPinned(l, "r", false); err != nil {
		t.Fatal(err)
	}

	// 对不存在的条目操作报 ErrNotFound。
	for _, fn := range []func() error{
		func() error { return s.Archive(l, "nope") },
		func() error { return s.Invalidate(l, "nope", "x", "") },
		func() error { return s.SetPinned(l, "nope", true) },
	} {
		if err := fn(); !errors.Is(err, ErrNotFound) {
			t.Errorf("应报 ErrNotFound，got %v", err)
		}
	}

	// 保存即复活：带失效标记的条目被重新保存后回到在用。
	_ = s.Invalidate(l, "r", "过时了", "")
	mustSave(t, s, l, sampleEntry("r", "t", "s", "修订后的正文"))
	if got, _ = s.Get(l, "r"); got.Status() != StatusActive {
		t.Errorf("重新保存应复活：%+v", got)
	}

	// 彻底删除：文件与旧版本都没了。
	_ = s.Archive(l, "r")
	if err := s.Purge(l, "r"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Get(l, "r"); !errors.Is(err, ErrNotFound) {
		t.Errorf("彻底删除后应不存在，got %v", err)
	}
	if err := s.Purge(l, "r"); !errors.Is(err, ErrNotFound) {
		t.Errorf("再删应报 ErrNotFound，got %v", err)
	}
}

func TestMoveAndClaim(t *testing.T) {
	s := newTestStore(t, nil, nil)
	ctx := context.Background()
	un := Loc{Board: BoardOffice, Dir: DirUnclaimed}
	board := Loc{Board: BoardOffice}

	if _, err := s.Save(ctx, un, sampleEntry("x", "t", "s", "正文")); !errors.Is(err, ErrInvalidLoc) {
		t.Fatalf("待认领不能直接存，got %v", err)
	}
	// 手放几条进待认领目录（模拟导入器落的）。
	for _, n := range []string{"a", "b", "c", "d"} {
		if err := os.MkdirAll(s.dir(un), 0o755); err != nil {
			t.Fatal(err)
		}
		e := sampleEntry(n, "标题"+n, "摘要"+n, "正文"+n)
		e.Origin = OriginImported
		if err := writeFile(s.path(un, n), renderEntryFile(&e)); err != nil {
			t.Fatal(err)
		}
	}
	mustSave(t, s, board, sampleEntry("c", "板块级已有", "s", "正文"))
	if _, err := s.Sync(ctx, Filter{Board: BoardOffice}); err != nil {
		t.Fatal(err)
	}

	wsPath := t.TempDir()
	ws := Loc{Board: BoardOffice, Dir: WorkspaceKey(wsPath)}
	// 撞名整批拒绝：c 在板块级已有，同批的 d 也不动。
	var taken *NameTakenError
	err := s.Move(un, board, []string{"c", "d"}, "")
	if !errors.As(err, &taken) || taken.Name != "c" {
		t.Fatalf("撞名应整批拒绝并点名，got %v", err)
	}
	if _, err := s.Get(un, "d"); err != nil {
		t.Error("整批拒绝时不应动任何文件")
	}
	// 待认领 → 工作区（认领）。
	if err := s.Move(un, ws, []string{"a", "b"}, wsPath); err != nil {
		t.Fatal(err)
	}
	for _, n := range []string{"a", "b"} {
		if _, err := s.Get(un, n); !errors.Is(err, ErrNotFound) {
			t.Errorf("%s 应已搬走", n)
		}
		if got, err := s.Get(ws, n); err != nil || got.Origin != OriginImported {
			t.Errorf("%s 应在新位置且内容不变：%v %+v", n, err, got)
		}
	}
	if meta, ok := readWorkspaceMeta(s.dir(ws)); !ok || meta.Path != absOf(wsPath) {
		t.Errorf("认领应写工作区元数据，got %+v %v", meta, ok)
	}
	// 搬过去后检索在新位置能找到（索引行随行带走）。
	hits, err := s.Search(ctx, Filter{Board: BoardOffice, Dirs: []string{ws.Dir}}, "正文a", 5)
	// 无精排时字面臂过命中率下限的都放行（b 也含「正文」），但两个 token 全中的 a 排第一。
	if err != nil || len(hits) == 0 || hits[0].Name != "a" {
		t.Errorf("搬移后索引应跟着走：%v %v", hits, err)
	}
	// 工作区 → 板块级（提升）。
	if err := s.Move(ws, board, []string{"b"}, ""); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Get(board, "b"); err != nil {
		t.Error("提升到板块级失败")
	}
	// 跨板块与同位置都拒绝。
	if err := s.Move(board, Loc{Board: BoardWenxue}, []string{"b"}, ""); err == nil {
		t.Error("跨板块移动应拒绝")
	}
	if err := s.Move(board, board, []string{"b"}, ""); !errors.Is(err, ErrSameLoc) {
		t.Errorf("同位置移动应报 ErrSameLoc，got %v", err)
	}
	if err := s.Move(board, ws, []string{"nope"}, ""); !errors.Is(err, ErrNotFound) {
		t.Errorf("搬不存在的条目应报 ErrNotFound，got %v", err)
	}

	ws2 := mustWorkspaces(t, s, BoardOffice)
	if len(ws2) != 3 || ws2[0].Key != "" || ws2[1].Key != ws.Dir || ws2[2].Key != DirUnclaimed {
		t.Errorf("归属目录清单不对：%+v", ws2)
	}
	if ws2[1].Path != absOf(wsPath) || ws2[1].Name != filepath.Base(wsPath) {
		t.Errorf("工作区路径与名称不对：%+v", ws2[1])
	}
	if ws2[2].Live != 2 { // c、d 还在待认领
		t.Errorf("待认领计数不对：%+v", ws2[2])
	}
}

func TestWorkspaceKeyCaseInsensitive(t *testing.T) {
	s := newTestStore(t, nil, nil)
	wsPath := t.TempDir()
	mustSave(t, s, Loc{Board: BoardOffice, Dir: WorkspaceKey(wsPath)}, sampleEntry("rule", "t", "s", "正文"))

	se := openSession(t, s, Scope{Board: BoardOffice, Workspace: strings.ToUpper(wsPath)})
	if len(se.Visible()) != 1 {
		t.Fatalf("同一工作区大小写不同应归到同一目录，got %+v", se.Visible())
	}
	if se.WorkspaceKey() != WorkspaceKey(wsPath) {
		t.Errorf("应沿用已有目录键，got %q", se.WorkspaceKey())
	}
	dirs, _ := s.existingDirs(BoardOffice)
	if len(dirs) != 1 {
		t.Errorf("不应另起一个桶：%v", dirs)
	}
}

func TestIndexMDRegenerated(t *testing.T) {
	s := newTestStore(t, nil, nil)
	l := Loc{Board: BoardOffice}
	mustSave(t, s, l, sampleEntry("zz", "后一条", "摘要乙", "正文"))
	mustSave(t, s, l, sampleEntry("aa", "前一条", "摘要甲", "正文"))
	e := mustSave(t, s, l, Entry{Name: "mm", Title: "造价条目", Summary: "摘要丙", Body: "正文", Mode: "cost"})
	_ = e

	md, err := os.ReadFile(filepath.Join(s.dir(l), FileIndexMD))
	if err != nil {
		t.Fatal(err)
	}
	want := "# 记忆索引（自动生成，请勿手改——改条目文件本身）\n\n- [前一条](aa.md) — 摘要甲\n- [造价条目](mm.md) — 摘要丙〔造价〕\n- [后一条](zz.md) — 摘要乙\n"
	if string(md) != want {
		t.Errorf("索引镜像不对：\n%s", md)
	}
	// 归档后不再列；全部归档后镜像文件移除。
	_ = s.Archive(l, "aa")
	if md, _ = os.ReadFile(filepath.Join(s.dir(l), FileIndexMD)); strings.Contains(string(md), "aa.md") {
		t.Errorf("归档条目不应再列：%s", md)
	}
	_ = s.Archive(l, "zz")
	_ = s.Invalidate(l, "mm", "过时", "")
	if _, err := os.Stat(filepath.Join(s.dir(l), FileIndexMD)); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("没有在用条目时镜像应移除：%v", err)
	}
}

func TestHandWrittenFiles(t *testing.T) {
	s := newTestStore(t, nil, nil)
	l := Loc{Board: BoardOffice, Dir: "ws"}
	dir := s.dir(l)
	for name, body := range map[string]string{
		"hello.md":  "手写的规矩\n第二行",
		"造价规矩.md":   "---\ntitle: 带头的\n---\n正文",
		"MEMORY.md": "# 索引",
		"_draft.md": "系统件",
		"notes.txt": "不是条目",
	} {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			t.Fatal(err)
		}
		if err := writeFile(filepath.Join(dir, name), []byte(body)); err != nil {
			t.Fatal(err)
		}
	}
	got, err := s.List(Filter{Board: BoardOffice})
	if err != nil || len(got) != 2 {
		t.Fatalf("应只认出两条手写条目，got %d %v", len(got), err)
	}
	if got[0].Name != "hello" || got[0].Body != "手写的规矩\n第二行" || got[0].Title != "" {
		t.Errorf("无头文件应整体作正文：%+v", got[0])
	}
	if got[1].Name != "造价规矩" || got[1].Title != "带头的" || got[1].Body != "正文" {
		t.Errorf("中文文件名条目解析不对：%+v", got[1])
	}
}
