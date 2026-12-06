package pantheon

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// TestPersistLockedReportsSaveFailure —— 会话落盘失败不再被吞（2026-12-06 审计
// PN1-01）：此前包内 17 处 `_ = m.store.save(session)`。终态那一次失败后界面照常
// 报「讨论小结已形成」，磁盘上的 session.json 却停在 running，下次启动被
// RecoverInterrupted 改写成 interrupted——用户亲眼看到的小结从记录页消失。
func TestPersistLockedReportsSaveFailure(t *testing.T) {
	m := newTestManager(t, defaultFakeRunner())
	s := &Session{ID: "persist-fail"}
	if err := m.store.save(s); err != nil {
		t.Fatalf("前置：首次落盘应成功: %v", err)
	}
	dir, err := m.store.sessionDir(s.ID)
	if err != nil {
		t.Fatal(err)
	}
	// 把会话目录的位置占成文件：MkdirAll 必失败，等价于「盘写不进去」。
	if err := os.RemoveAll(dir); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(dir, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	m.mu.Lock()
	err = m.persistLocked(s)
	m.mu.Unlock()
	if err == nil {
		t.Fatal("落盘失败应返回错误")
	}
	if n := len(s.Warnings); n == 0 || !strings.Contains(s.Warnings[n-1], "落盘失败") {
		t.Fatalf("会话 Warnings 应记下落盘失败: %v", s.Warnings)
	}
	found := false
	for _, ev := range s.Events {
		if ev.Kind == EventError && strings.Contains(ev.Text, "落盘失败") {
			found = true
		}
	}
	if !found {
		t.Fatalf("事件流应有一条落盘失败的 error 事件: %+v", s.Events)
	}
}

// TestNoSwallowedSessionSave —— 源级守卫：非测试代码里不得再出现
// `_ = m.store.save(`（落盘失败一律经 persistLocked 留痕）。
func TestNoSwallowedSessionSave(t *testing.T) {
	files, err := filepath.Glob("*.go")
	if err != nil {
		t.Fatal(err)
	}
	for _, f := range files {
		if strings.HasSuffix(f, "_test.go") {
			continue
		}
		raw, err := os.ReadFile(f)
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(string(raw), "_ = m.store.save(") {
			t.Errorf("%s 仍在吞会话落盘错误——改调 m.persistLocked(session)", f)
		}
	}
}
