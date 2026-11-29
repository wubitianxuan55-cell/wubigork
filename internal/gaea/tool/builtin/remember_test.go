package builtin

// remember 工具测试（2026-11-29 记忆体系从零重建：绑定本引擎的记忆会话；
// 归属规则、按名更新、撞名拒绝、确认卡摘要与尾部提示）。

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/mnemo"
	"github.com/gaea/gaea/internal/gaea/tool"
)

// noteQueue 是测试用的尾部提示队列。
type noteQueue struct{ notes []string }

func (q *noteQueue) QueueMemory(note string) { q.notes = append(q.notes, note) }

func remExec(t *testing.T, ctx context.Context, r *Remember, m map[string]any) (string, error) {
	t.Helper()
	return r.ExecuteWithContext(ctx, tool.ToolContext{SessionID: "sess-1"}, p3Args(t, m))
}

func mustRemExec(t *testing.T, ctx context.Context, r *Remember, m map[string]any) string {
	t.Helper()
	out, err := remExec(t, ctx, r, m)
	if err != nil {
		t.Fatalf("remember %v: %v", m, err)
	}
	return out
}

func locIsBoard(e mnemo.Entry, ok bool) bool { return ok && e.Loc.Dir == "" }

func TestRememberSaveDefaultLevels(t *testing.T) {
	ctx := context.Background()
	ws := t.TempDir()
	se := memSessionFor(t, ws)
	r := NewRemember(se)
	p1 := se.Prefix()

	// project 默认落本工作区；来源会话记进条目；工作区元数据写真实路径。
	out := mustRemExec(t, ctx, r, map[string]any{
		"name": "取费规矩", "description": "按定额站规则计取费用", "body": "按定额站规则计取费用，不下浮。", "type": "project",
	})
	if !strings.Contains(out, `"取费规矩"`) || !strings.Contains(out, "本工作区") || !strings.Contains(out, "各会话自动加载") {
		t.Errorf("回执应说明存了什么、落在哪、何时加载：%s", out)
	}
	e, ok := se.Get("取费规矩")
	if !ok || e.Loc.Dir != mnemo.WorkspaceKey(ws) || e.Origin != mnemo.OriginAgent || e.Session != "sess-1" || e.Type != mnemo.TypeProject {
		t.Errorf("默认 project 应落工作区级、来路 agent、带来源会话：%+v ok=%v", e, ok)
	}
	if e.Summary != "按定额站规则计取费用" || e.Title != "" || e.DisplayTitle() != "取费规矩" {
		t.Errorf("description 应成为一行钩子，没给标题时显示名回退为名称：%+v", e)
	}
	// 工作区目录第一次落条目：_workspace.json 记的是会话手里的真实路径。
	metaPath := filepath.Join(se.Root(), mnemo.BoardOffice, e.Loc.Dir, mnemo.FileWorkspaceMeta)
	metaRaw, err := os.ReadFile(metaPath)
	if err != nil {
		t.Fatalf("工作区元数据应已落盘：%v", err)
	}
	var meta mnemo.WorkspaceMeta
	if json.Unmarshal(metaRaw, &meta) != nil || meta.Path != filepath.Clean(ws) {
		t.Errorf("_workspace.json 应记真实路径：%s", metaRaw)
	}
	if se.Prefix() != p1 {
		t.Error("会话中途写入不应改前缀")
	}

	// user 默认落板块级；feedback 默认通用。
	mustRemExec(t, ctx, r, map[string]any{
		"name": "prefers-concise", "description": "答复要精炼", "body": "用户反感小作文。", "type": "user",
	})
	if e, ok := se.Get("prefers-concise"); !locIsBoard(e, ok) {
		t.Errorf("user 默认应落板块级：%+v ok=%v", e, ok)
	}
	if e, _ := se.Get("取费规矩"); e.Loc.Dir == "" {
		t.Error("前一条不应被挪动")
	}
	// 没给 name：从标题派生。
	mustRemExec(t, ctx, r, map[string]any{
		"title": "交付前先自检", "description": "交付前要自检一遍", "body": "交付前先自检一遍，再发给用户。", "type": "feedback",
	})
	if e, ok := se.Get("交付前先自检"); !ok || e.Mode != "" {
		t.Errorf("没给 name 应从标题派生，feedback 默认通用：%+v ok=%v", e, ok)
	}
}

func TestRememberSaveExplicitLevelAndMode(t *testing.T) {
	ctx := context.Background()
	ws := t.TempDir()
	st, err := mnemo.Open(mnemo.Options{Root: t.TempDir()})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = st.Close() })
	se, err := st.Session(ctx, mnemo.SessionOptions{Scope: mnemo.Scope{Board: mnemo.BoardOffice, Workspace: ws, Mode: "cost"}})
	if err != nil {
		t.Fatal(err)
	}
	r := NewRemember(se)

	// 当前是造价档：project 新条目默认归本模式；显式 scope=general 归通用。
	out := mustRemExec(t, ctx, r, map[string]any{"name": "cost-only", "description": "造价专属", "body": "只在造价档用。", "type": "project"})
	if !strings.Contains(out, "造价") {
		t.Errorf("造价档里存 project 应归本模式并在回执里说明：%s", out)
	}
	if e, _ := se.Get("cost-only"); e.Mode != "cost" {
		t.Errorf("应归当前运行模式：%+v", e)
	}
	mustRemExec(t, ctx, r, map[string]any{"name": "general-rule", "description": "通用规矩", "body": "各模式都用。", "type": "project", "scope": "general"})
	if e, _ := se.Get("general-rule"); e.Mode != "" {
		t.Errorf("显式 general 应归通用：%+v", e)
	}
	// 显式 level=board：project 也可落板块级。
	mustRemExec(t, ctx, r, map[string]any{"name": "board-wide", "description": "板块级规矩", "body": "本板块都用。", "type": "project", "level": "board"})
	if e, ok := se.Get("board-wide"); !locIsBoard(e, ok) {
		t.Errorf("显式 board 应落板块级：%+v ok=%v", e, ok)
	}
	if _, err := remExec(t, ctx, r, map[string]any{"name": "bad", "description": "x", "body": "y", "level": "elsewhere"}); err == nil {
		t.Error("未知 level 应被拒绝")
	}
	if _, err := remExec(t, ctx, r, map[string]any{"name": "bad", "description": "x", "body": "y", "scope": "always"}); err == nil {
		t.Error("未知 scope 应被拒绝")
	}
}

func TestRememberUpdateByNameKeepsLocAndState(t *testing.T) {
	ctx := context.Background()
	se := memSessionFor(t, t.TempDir())
	r := NewRemember(se)
	mustRemExec(t, ctx, r, map[string]any{
		"name": "export-format", "description": "交付用 pdf", "body": "交付文件一律导出 pdf。", "type": "project",
		"pinned": true, "tags": []any{"交付"},
	})
	out := mustRemExec(t, ctx, r, map[string]any{
		"name": "export-format", "description": "交付用 docx", "body": "交付文件一律导出 docx，不再用 pdf。", "type": "project",
		"level": "board", // 就地更新：落点跟旧条目，本次 level 不生效
	})
	if !strings.Contains(out, "本工作区") {
		t.Errorf("按名更新应留在原归属：%s", out)
	}
	e, ok := se.Get("export-format")
	if !ok || e.Loc.Dir == "" || e.Body != "交付文件一律导出 docx，不再用 pdf。" || !e.Pinned || len(e.Tags) != 1 {
		t.Errorf("更新应保留归属、固化与标签：%+v ok=%v", e, ok)
	}
	// 旧版本留底。
	vers, err := se.Store().Versions(e.Loc, "export-format")
	if err != nil || len(vers) != 1 || vers[0].Body != "交付文件一律导出 pdf。" {
		t.Errorf("内容变了才留旧版本：%v %v", vers, err)
	}
	// 显式取消固化照办。
	mustRemExec(t, ctx, r, map[string]any{"name": "export-format", "description": "交付用 docx", "body": "交付文件一律导出 docx。", "pinned": false})
	if e, _ := se.Get("export-format"); e.Pinned {
		t.Error("显式 pinned=false 应取消固化")
	}
}

func TestRememberRejectsArgGates(t *testing.T) {
	ctx := context.Background()
	se := memSessionFor(t, t.TempDir())
	r := NewRemember(se)
	if _, err := remExec(t, ctx, r, map[string]any{"body": "只有正文", "type": "project"}); err == nil ||
		!strings.Contains(err.Error(), "description is required") || !strings.Contains(err.Error(), "body") {
		t.Fatalf("缺 description 应报错并回显收到的键：%v", err)
	}
	if !strings.Contains(r.UsageHint(json.RawMessage(`{"body":"x"}`)), "只差 description") {
		t.Error("缺参时应给正确骨架")
	}
	if _, err := remExec(t, ctx, r, map[string]any{"name": "!!!", "description": "x", "body": "y"}); err == nil {
		t.Error("折不出合法引用键的 name 应被拒绝")
	}
	if _, err := remExec(t, ctx, r, map[string]any{"action": "promote"}); err == nil {
		t.Error("已退役的 action 应被拒绝")
	}
	if _, err := remExec(t, ctx, r, map[string]any{"action": "forget"}); err == nil {
		t.Error("forget 缺 name 应被拒绝")
	}
	if _, err := remExec(t, ctx, r, map[string]any{"action": "forget", "name": "no-such"}); err == nil {
		t.Error("删不存在的记忆应报错")
	}
}

func TestRememberForgetArchivesAndQueuesNote(t *testing.T) {
	ctx := mnemo.WithQueue(context.Background(), &noteQueue{})
	se := memSessionFor(t, t.TempDir())
	r := NewRemember(se)
	q, _ := mnemo.QueueFromContext(ctx)
	mustRemExec(t, ctx, r, map[string]any{"name": "old-fact", "description": "旧事实", "body": "旧事实的正文。", "type": "project"})
	if got := q.(*noteQueue).notes; len(got) != 1 || !strings.Contains(got[0], `Saved memory "old-fact"`) {
		t.Errorf("写入后应排一条尾部提示：%v", got)
	}
	out := mustRemExec(t, ctx, r, map[string]any{"action": "forget", "name": "old-fact"})
	if !strings.Contains(out, "回收站") {
		t.Errorf("删除回执应说明进了回收站：%s", out)
	}
	if _, ok := se.Get("old-fact"); ok {
		t.Error("删除后不应再出现在会话可见集")
	}
	if got := q.(*noteQueue).notes; len(got) != 2 || !strings.Contains(got[1], "Deleted memory") {
		t.Errorf("删除后应排一条尾部提示：%v", got)
	}
}

func TestRememberSanitizesBeforeWrite(t *testing.T) {
	ctx := context.Background()
	se := memSessionFor(t, t.TempDir())
	mustRemExec(t, ctx, NewRemember(se), map[string]any{
		"name": "with-secret", "description": "带密钥的条目", "type": "project",
		"body": "部署密钥是 ghp_abcdefghijklmnopqrstuvwxyz0123456789，接口密钥 sk-proj-abcdefghijklmnopqrstuvwxyz0123，都不要外传。",
	})
	if e, _ := se.Get("with-secret"); strings.Contains(e.Body, "ghp_abcdef") || strings.Contains(e.Body, "sk-proj-") || e.Body == "" {
		t.Errorf("落盘前应脱敏：%q", e.Body)
	}
}

func TestRememberApprovalSubject(t *testing.T) {
	ctx := context.Background()
	ws := t.TempDir()
	se := memSessionFor(t, ws)
	r := NewRemember(se)
	subject := func(m map[string]any) string {
		return r.ApprovalSubject(ctx, p3Args(t, m))
	}
	if s := subject(map[string]any{"action": "forget", "name": "old"}); !strings.Contains(s, "删除记忆") || !strings.Contains(s, "old") {
		t.Errorf("删除卡：%q", s)
	}
	s := subject(map[string]any{"name": "pricing-rule", "title": "取费规矩", "description": "按定额站规则计取", "body": "正文。", "type": "project"})
	for _, want := range []string{"写入记忆：取费规矩", "按定额站规则计取", "类型 project", "本工作区"} {
		if !strings.Contains(s, want) {
			t.Errorf("写入卡应含 %q：%q", want, s)
		}
	}
	if strings.Contains(s, "⚠") {
		t.Errorf("没有近邻时不应有相似提示：%q", s)
	}
	if s := subject(map[string]any{"name": "x", "description": "钩子", "body": "正文。", "type": "user", "pinned": true}); !strings.Contains(s, "板块级") || !strings.Contains(s, "固化") {
		t.Errorf("user + 固化的卡：%q", s)
	}

	// 先真存进去那条，再用同标题 + 换名存：同标题是确定性近邻信号（不依赖
	// 向量引擎），卡片点名已有记忆。
	mustRemExec(t, ctx, r, map[string]any{"name": "pricing-rule", "title": "取费规矩", "description": "按定额站规则计取", "body": "正文。", "type": "project"})
	s = subject(map[string]any{"name": "fee-rule-2", "title": "取费规矩", "description": "换个名字再存一次", "body": "另一段正文。", "type": "project"})
	if !strings.Contains(s, "⚠ 与已有记忆「取费规矩」") || !strings.Contains(s, "pricing-rule") {
		t.Errorf("与已有记忆同标题应在卡上提示：%q", s)
	}
	// 按名更新：卡上写「更新」，且不把自己当近邻。
	s = subject(map[string]any{"name": "pricing-rule", "title": "取费规矩", "description": "修订后的钩子", "body": "修订后的正文。", "type": "project"})
	if !strings.HasPrefix(s, "更新记忆：") || strings.Contains(s, "⚠") {
		t.Errorf("按名更新的卡：%q", s)
	}
	// 板块级已有同名、这次在工作区会话里沿用该名：就地更新那条，仍是板块级
	// （不是往工作区另存一条——可见范围内引用键不能有歧义）。
	mustRemExec(t, ctx, r, map[string]any{"name": "shared-name", "description": "板块级那条", "body": "板块级正文。", "type": "user"})
	s = subject(map[string]any{"name": "shared-name", "description": "改成这样", "body": "改后的正文。", "type": "project"})
	if !strings.HasPrefix(s, "更新记忆：") || !strings.Contains(s, "板块级") {
		t.Errorf("沿用板块级已有的名 = 就地更新：%q", s)
	}
	out := mustRemExec(t, ctx, r, map[string]any{"name": "shared-name", "description": "改成这样", "body": "改后的正文。", "type": "project"})
	if !strings.Contains(out, "板块级") {
		t.Errorf("回执应说明落在板块级：%s", out)
	}
	if e, ok := se.Get("shared-name"); !locIsBoard(e, ok) || e.Body != "改后的正文。" {
		t.Errorf("应是板块级那条被更新：%+v ok=%v", e, ok)
	}
	if s := subject(map[string]any{"description": "x", "body": "y"}); s == "" {
		t.Error("没有任何可读标签时应返回空串（闸门回落到通用摘要）")
	}
	if s := subject(map[string]any{"name": "x", "description": "x", "body": "y", "level": "nope"}); s != "" {
		t.Errorf("参数不合法时应返回空串（闸门回落到通用摘要）：%q", s)
	}
}

func TestRememberMarkers(t *testing.T) {
	r := NewRemember(nil)
	if r.ReadOnly() || !r.PersistWrite() || !r.KeepSchemaDescriptions() {
		t.Error("remember 是持久化写入工具，且必须保留字段描述")
	}
	if _, ok := interface{}(r).(interface {
		ApprovalSubject(context.Context, json.RawMessage) string
	}); !ok {
		t.Error("remember 应自带确认卡摘要")
	}
	var full struct {
		Properties map[string]json.RawMessage `json:"properties"`
	}
	if err := json.Unmarshal(r.Schema(), &full); err != nil {
		t.Fatal(err)
	}
	for _, gone := range []string{"kind", "session", "subject_key"} {
		if _, ok := full.Properties[gone]; ok {
			t.Errorf("schema 不应再有 %q", gone)
		}
	}
	for _, kept := range []string{"action", "level", "scope", "name", "title", "description", "type", "tags", "pinned", "body"} {
		if _, ok := full.Properties[kept]; !ok {
			t.Errorf("schema 应有 %q", kept)
		}
	}
}
