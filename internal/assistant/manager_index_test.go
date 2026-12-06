package assistant

import (
	"fmt"
	"testing"
)

// TestDeleteThenUpdateHitsRightAssistant —— 索引表存的是切片元素指针（2026-12-06
// 审计 SC1-01）：Delete 用 append 原地左移后，被删项之后的指针全部指到下一条；
// Add 触发扩容后旧指针留在旧底层数组。此前删一个助手再编辑另一个，Get 拿到的是
// 别人的记录，Update 把新值写进别人那一行并落盘。
func TestDeleteThenUpdateHitsRightAssistant(t *testing.T) {
	dir := t.TempDir()
	seed := NewEmpty(dir)
	for _, id := range []string{"A", "B", "C"} {
		if err := seed.Add(Assistant{ID: id, Name: "名字" + id, WxUserID: "wx-" + id, WxToken: "tok-" + id, Enabled: true}); err != nil {
			t.Fatalf("Add %s: %v", id, err)
		}
	}
	// 从盘上加载：三张表的指针全部有效，考的只是 Delete 的原地左移。
	m, err := Load(dir)
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if err := m.Delete("A"); err != nil {
		t.Fatalf("Delete A: %v", err)
	}
	if got := m.Get("B"); got == nil || got.ID != "B" {
		t.Fatalf("删 A 后 Get(B) 应仍是 B，得到 %+v", got)
	}
	if got := m.FindByWxUser("wx-C"); got == nil || got.ID != "C" {
		t.Fatalf("删 A 后按微信用户查 C 应仍是 C，得到 %+v", got)
	}
	b := *m.Get("B")
	b.Name = "改名B"
	if err := m.Update("B", b); err != nil {
		t.Fatalf("Update B: %v", err)
	}
	for _, got := range m.List() {
		if got.ID == "B" && got.Name != "改名B" {
			t.Fatalf("B 的改名没落到 B 上：%+v", got)
		}
		if got.ID == "C" && (got.Name != "名字C" || got.WxToken != "tok-C") {
			t.Fatalf("C 被改坏：%+v", got)
		}
	}

	// Add 触发扩容：之后改动必须落在当前切片上并落盘。
	for i := 0; i < 40; i++ {
		if err := m.Add(Assistant{ID: fmt.Sprintf("x%02d", i), Name: "填充"}); err != nil {
			t.Fatalf("Add x%d: %v", i, err)
		}
	}
	c := *m.Get("C")
	c.Name = "改名C"
	if err := m.Update("C", c); err != nil {
		t.Fatalf("Update C: %v", err)
	}
	reloaded, err := Load(dir)
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if got := reloaded.Get("C"); got == nil || got.Name != "改名C" || got.WxToken != "tok-C" {
		t.Fatalf("扩容后对 C 的改名没有落盘：%+v", got)
	}
}
