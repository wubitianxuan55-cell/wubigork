package mnemo

import (
	"strings"
	"testing"
)

// session_chat_test.go — 具名工作区（聊天以角色为工作区）与前缀重算
// （2026-11-29 记忆体系重建·包 2）。

func visibleNamesOf(se *Session) string {
	var names []string
	for _, e := range se.Visible() {
		names = append(names, e.Name)
	}
	return strings.Join(names, ",")
}

// TestNamedWorkspaceKeyIsIndependentOfWorkingDir 归属不是文件路径的板块直接给目录键：
// 两个角色各占一个目录、互相看不见；_workspace.json 原样记角色键与展示名，
// 不被折成进程工作目录下的绝对路径。
func TestNamedWorkspaceKeyIsIndependentOfWorkingDir(t *testing.T) {
	s := newTestStore(t, nil, nil)
	roleA := openSession(t, s, Scope{Board: BoardChat, WorkspaceKey: NamedWorkspaceKey("tsundere"), WorkspaceName: "傲娇"})
	roleB := openSession(t, s, Scope{Board: BoardChat, WorkspaceKey: NamedWorkspaceKey("plain"), WorkspaceName: "普通对话"})
	if roleA.WorkspaceKey() != "tsundere" || roleB.WorkspaceKey() != "plain" {
		t.Fatalf("目录键应原样用角色键： %q / %q", roleA.WorkspaceKey(), roleB.WorkspaceKey())
	}

	if _, err := roleA.Save(t.Context(), LevelWorkspace, Entry{
		Name: "傲娇的咖啡", Title: "咖啡口味", Summary: "在傲娇这里说过喜欢拿铁", Body: "在傲娇这里说过喜欢拿铁。",
	}); err != nil {
		t.Fatalf("save in role A: %v", err)
	}
	if got := visibleNamesOf(roleA); got != "傲娇的咖啡" {
		t.Fatalf("角色 A 可见集 = %q", got)
	}
	if got := visibleNamesOf(roleB); got != "" {
		t.Fatalf("角色 B 不应看见角色 A 的工作区条目，got %q", got)
	}

	var meta WorkspaceMeta
	if !readWorkspaceMetaAt(s, Loc{Board: BoardChat, Dir: "tsundere"}, &meta) {
		t.Fatal("角色 A 的工作区目录应带 _workspace.json")
	}
	if meta.Path != "tsundere" || meta.Name != "傲娇" {
		t.Fatalf("_workspace.json 应原样记角色键与展示名： %+v", meta)
	}
	wss := mustWorkspaces(t, s, BoardChat)
	var saw bool
	for _, w := range wss {
		if w.Key == "tsundere" && w.Path == "tsundere" && w.Name == "傲娇" && w.Live == 1 {
			saw = true
		}
	}
	if !saw {
		t.Fatalf("归属目录清单应列出角色 A： %+v", wss)
	}
}

// TestInvalidNamedWorkspaceKeyFallsBackToBoardOnly 不合法的目录键（系统件名、带路径
// 分隔符）按无工作区处理，不会在记忆根下建出奇怪的目录。
func TestInvalidNamedWorkspaceKeyFallsBackToBoardOnly(t *testing.T) {
	s := newTestStore(t, nil, nil)
	for _, key := range []string{DirUnclaimed, "../escape", "a/b"} {
		se := openSession(t, s, Scope{Board: BoardChat, WorkspaceKey: key})
		if se.WorkspaceKey() != "" {
			t.Fatalf("目录键 %q 不合法，应按无工作区处理，got %q", key, se.WorkspaceKey())
		}
	}
}

// TestSessionRebuildPrefix 前缀在会话开头冻结；RebuildPrefix 之后，后来固化的条目
// 进前缀、取消固化的退出前缀，去重集同步更新（进前缀的不再重复召回）。
func TestSessionRebuildPrefix(t *testing.T) {
	s := newTestStore(t, nil, nil)
	l := Loc{Board: BoardChat}
	mustSave(t, s, l, Entry{Name: "咖啡加糖", Title: "喝咖啡要加糖", Summary: "用户早上喝咖啡要加糖",
		Body: "用户早上喝咖啡要加糖，不加奶。", Type: TypeUser})
	se := openSession(t, s, Scope{Board: BoardChat})

	before := se.Prefix()
	if strings.Contains(before, "不加奶") {
		t.Fatalf("未固化的条目正文不应进前缀：\n%s", before)
	}
	if _, err := se.Save(t.Context(), LevelBoard, Entry{Name: "咖啡加糖", Title: "喝咖啡要加糖",
		Summary: "用户早上喝咖啡要加糖", Body: "用户早上喝咖啡要加糖，不加奶。", Type: TypeUser, Pinned: true}); err != nil {
		t.Fatalf("pin: %v", err)
	}
	// 冻结：保存本身不改前缀
	if got := se.Prefix(); got != before {
		t.Fatalf("保存不应改动冻结的前缀：\n%s", got)
	}

	se.RebuildPrefix()
	after := se.Prefix()
	if !strings.Contains(after, "不加奶") || !strings.Contains(after, "[MEM:咖啡加糖]") {
		t.Fatalf("重算后固化正文应进前缀：\n%s", after)
	}
	// 正文已完整进前缀：召回不再重复注入这条
	if block, names := se.RecallNames(t.Context(), "我早上喝咖啡要加糖吗"); block != "" || len(names) != 0 {
		t.Fatalf("已完整进前缀的条目不应再召回： block=%q names=%v", block, names)
	}

	if err := s.SetPinned(l, "咖啡加糖", false); err != nil {
		t.Fatalf("unpin: %v", err)
	}
	if err := se.Refresh(); err != nil {
		t.Fatalf("refresh: %v", err)
	}
	se.RebuildPrefix()
	if got := se.Prefix(); got != before {
		t.Fatalf("取消固化并重算后应回到原前缀：\n%s", got)
	}
	if _, names := se.RecallNames(t.Context(), "我早上喝咖啡要加糖吗"); len(names) != 1 || names[0] != "咖啡加糖" {
		t.Fatalf("取消固化后应重新走召回： names=%v", names)
	}
}

func readWorkspaceMetaAt(s *Store, l Loc, m *WorkspaceMeta) bool {
	got, ok := readWorkspaceMeta(s.dir(l))
	if ok {
		*m = got
	}
	return ok
}
