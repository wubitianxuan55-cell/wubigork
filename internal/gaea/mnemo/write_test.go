package mnemo

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSessionSaveLevels(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t, nil, nil)
	// 路径里带连字符：由目录键逆推会切错，_workspace.json 必须写真实路径。
	wsPath := filepath.Join(t.TempDir(), "with-hyphen")
	se := openSession(t, s, Scope{Board: BoardOffice, Workspace: wsPath})
	p1 := se.Prefix()

	if _, err := se.Save(ctx, LevelWorkspace, sampleEntry("ws-note", "工作区级", "摘要", "正文")); err != nil {
		t.Fatalf("Save: %v", err)
	}
	l := Loc{Board: BoardOffice, Dir: WorkspaceKey(wsPath)}
	if _, err := os.Stat(filepath.Join(s.Root(), BoardOffice, l.Dir, "ws-note.md")); err != nil {
		t.Errorf("工作区级条目应落在工作区目录：%v", err)
	}
	meta, ok := readWorkspaceMeta(s.dir(l))
	if !ok || meta.Path != filepath.Clean(wsPath) || meta.Name != "with-hyphen" {
		t.Errorf("_workspace.json 应记真实路径：%+v ok=%v", meta, ok)
	}
	if _, err := se.Save(ctx, LevelBoard, sampleEntry("board-note", "板块级", "摘要", "正文")); err != nil {
		t.Fatalf("Save: %v", err)
	}
	if _, err := os.Stat(filepath.Join(s.Root(), BoardOffice, DirBoard, "board-note.md")); err != nil {
		t.Errorf("板块级条目应落在 _board：%v", err)
	}

	// 写入后：按名读得到、前缀不变、不合法层级被拒。
	if _, ok := se.Get("ws-note"); !ok {
		t.Error("写入后应可按名读取")
	}
	if se.Prefix() != p1 {
		t.Error("会话中途写入不应改前缀")
	}
	if _, err := se.Save(ctx, "elsewhere", sampleEntry("x", "x", "x", "x")); err == nil {
		t.Error("未知层级应被拒绝")
	}

	// 没有工作区的会话：层级给什么都落板块级。
	noWs := openSession(t, s, Scope{Board: BoardWenxue})
	if _, err := noWs.Save(ctx, LevelWorkspace, sampleEntry("no-ws", "无工作区", "摘要", "正文")); err != nil {
		t.Fatalf("Save: %v", err)
	}
	if noWs.Loc() != (Loc{Board: BoardWenxue}) {
		t.Errorf("无工作区会话的归属应是板块级：%v", noWs.Loc())
	}
	if es, err := s.List(Filter{Board: BoardWenxue, Status: StatusAll}); err != nil || len(es) != 1 || es[0].Loc.Dir != "" {
		t.Errorf("无工作区会话的条目应落 _board：%v %v", es, err)
	}

	// 下一场会话才并入前缀。
	p2 := openSession(t, s, Scope{Board: BoardOffice, Workspace: wsPath}).Prefix()
	if p2 == p1 || !strings.Contains(p2, "ws-note") || !strings.Contains(p2, "board-note") {
		t.Errorf("重新开会话后前缀应并入新条目：%s", p2)
	}
}

func TestSessionArchive(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t, nil, nil)
	se := openSession(t, s, Scope{Board: BoardOffice})
	p1 := se.Prefix()
	if _, err := se.Save(ctx, LevelBoard, sampleEntry("old-fact", "旧事实", "摘要旧", "旧事实的正文")); err != nil {
		t.Fatal(err)
	}
	e, err := se.Archive("Old-Fact") // 引用对大小写不敏感
	if err != nil {
		t.Fatalf("Archive: %v", err)
	}
	if e.Name != "old-fact" {
		t.Errorf("应返回实际归档的条目：%+v", e)
	}
	// 回收站里的条目不在会话可见集：按名读不到、再归档一次报不存在。
	if _, ok := se.Get("old-fact"); ok {
		t.Error("归档后不应再出现在会话可见集")
	}
	if _, err := se.Archive("old-fact"); err != ErrNotFound {
		t.Errorf("已归档的条目再归档应返回 ErrNotFound：%v", err)
	}
	got, err := s.Get(e.Loc, e.Name)
	if err != nil || got.Status() != StatusArchived {
		t.Errorf("库侧应读得到归档条目：%v %v", got, err)
	}
	if block := se.Recall(ctx, "旧事实的正文"); block != "" {
		t.Errorf("归档的条目不应再召回：%q", block)
	}
	if se.Prefix() != p1 {
		t.Error("会话中途归档不应改前缀")
	}
	if _, err := se.Archive("no-such"); err != ErrNotFound {
		t.Errorf("不存在的名称应返回 ErrNotFound：%v", err)
	}
	if err := s.Unarchive(e.Loc, e.Name); err != nil {
		t.Fatal(err)
	}
	_ = se.Refresh()
	if got, ok := se.Get("old-fact"); !ok || !got.Live() {
		t.Error("恢复后应重新在用")
	}
}

func TestSessionNeighbors(t *testing.T) {
	ctx := context.Background()
	emb := &fakeEmbedder{avail: true}
	s := newTestStore(t, emb, nil)
	wsPath := t.TempDir()
	se := openSession(t, s, Scope{Board: BoardOffice, Workspace: wsPath})
	for _, e := range []Entry{
		sampleEntry("pricing-rule", "取费规矩", "按定额站规则计取", "按定额站规则计取费用，不下浮"),
		sampleEntry("export-format", "导出格式", "交付用 pdf", "交付文件一律导出 pdf"),
	} {
		if _, err := se.Save(ctx, LevelWorkspace, e); err != nil {
			t.Fatal(err)
		}
	}
	draft := sampleEntry("fee-rule", "取费规定", "按定额站规则计取", "按定额站规则计取费用，不下浮")
	got, err := se.Neighbors(ctx, LevelWorkspace, draft, 5)
	if err != nil {
		t.Fatalf("Neighbors: %v", err)
	}
	if len(got) != 1 || got[0].Name != "pricing-rule" {
		t.Errorf("应只找出近邻 pricing-rule：%+v", got)
	}
	if _, err := se.Neighbors(ctx, "nope", draft, 5); err == nil {
		t.Error("未知层级应被拒绝")
	}
}

func TestQueueContext(t *testing.T) {
	ctx := context.Background()
	if WithQueue(ctx, nil) != ctx {
		t.Error("nil 队列不应包一层")
	}
	if _, ok := QueueFromContext(ctx); ok {
		t.Error("空 ctx 上不应有队列")
	}
	q := &notes{}
	if _, ok := QueueFromContext(WithQueue(ctx, q)); !ok {
		t.Error("应取到盖章的队列")
	}
}

// notes 是测试用的尾部提示队列。
type notes struct{ got []string }

func (n *notes) QueueMemory(note string) { n.got = append(n.got, note) }

func TestRenderFull(t *testing.T) {
	e := Entry{Name: "demo", Title: "示例", Summary: "一行钩子", Body: "正文第一行\n\n正文第二行", Type: TypeFeedback, Mode: "cost", Pinned: true}
	out := RenderFull(&e)
	for _, want := range []string{"示例 [MEM:demo]", "类型 feedback", "造价模式", "固化", "一行钩子", "正文第一行\n\n正文第二行"} {
		if !strings.Contains(out, want) {
			t.Errorf("全文应含 %q：%s", want, out)
		}
	}
	plain := Entry{Name: "bare", Body: "只有正文"}
	if out := RenderFull(&plain); strings.Contains(out, "类型") || !strings.HasSuffix(out, "只有正文") {
		t.Errorf("零值条目不应渲染多余元信息：%q", out)
	}
}
