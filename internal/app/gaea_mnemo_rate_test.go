package app

import (
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/mnemo"
)

// 回答 👍 / 👎（2026-11-29 记忆中枢包 1b）：点踩只给引擎排一条尾部提示，不写任何库。

func TestMemoryRateNote(t *testing.T) {
	plain := memoryRateNote(nil)
	if !strings.Contains(plain, "needs improvement") || strings.Contains(plain, "saved memories") {
		t.Fatalf("没引用记忆的提示不该提记忆: %s", plain)
	}
	names := mnemo.ExtractCitationNames("结论见 [MEM:取费规矩] 与 [mem:取费规矩]，另见 [MEM:黄甲-工期]。")
	if len(names) != 2 || names[0] != "取费规矩" || names[1] != "黄甲-工期" {
		t.Fatalf("引用键应按序去重并归一: %v", names)
	}
	withMem := memoryRateNote(names)
	for _, want := range []string{`"取费规矩"`, `"黄甲-工期"`, "remember tool", "confirmation card still applies", "ai_feedback is your own call"} {
		if !strings.Contains(withMem, want) {
			t.Fatalf("提示应含 %q: %s", want, withMem)
		}
	}
}

func TestGaeaMemoryRate_Validation(t *testing.T) {
	a := &App{}
	if err := a.GaeaMemoryRate("office", "up", "x"); err != nil {
		t.Fatalf("👍 不产生提示也不报错: %v", err)
	}
	if err := a.GaeaMemoryRate("dsh", "down", "x"); err == nil {
		t.Fatal("未知板块应报错")
	}
	if err := a.GaeaMemoryRate("office", "meh", "x"); err == nil || !strings.Contains(err.Error(), "rating") {
		t.Fatalf("未知评价应报错: %v", err)
	}
	// 没有引擎可提醒（测试里没装配控制器）：如实报没送达。
	if err := a.GaeaMemoryRate("huimeng", "down", "x"); err == nil || !strings.Contains(err.Error(), "没有送达") {
		t.Fatalf("无可提醒引擎应如实报错: %v", err)
	}
}
