package types

import (
	"testing"
)

// ── ToMarkdown ────────────────────────────────────────────

func TestWorldviewFile_ToMarkdown_Normal(t *testing.T) {
	wf := &WorldviewFile{
		Sections: []WorldviewSection{
			{Title: "时代背景", Content: "这是时代背景内容。"},
			{Title: "地理环境", Content: "这是地理环境内容。"},
		},
	}
	got := wf.ToMarkdown()
	want := "## 时代背景\n\n这是时代背景内容。\n\n## 地理环境\n\n这是地理环境内容。\n\n"
	if got != want {
		t.Fatalf("ToMarkdown mismatch:\n got: %q\nwant: %q", got, want)
	}
}

func TestWorldviewFile_ToMarkdown_SkipsEmptyContent(t *testing.T) {
	wf := &WorldviewFile{
		Sections: []WorldviewSection{
			{Title: "时代背景", Content: "有内容"},
			{Title: "空节", Content: ""},
			{Title: "文化", Content: "文化内容"},
		},
	}
	got := wf.ToMarkdown()
	// 空节应被跳过
	if got != "## 时代背景\n\n有内容\n\n## 文化\n\n文化内容\n\n" {
		t.Fatalf("空节未被跳过: %q", got)
	}
}

func TestWorldviewFile_ToMarkdown_AllEmpty(t *testing.T) {
	wf := &WorldviewFile{
		Sections: []WorldviewSection{
			{Title: "无内容节", Content: ""},
		},
	}
	if got := wf.ToMarkdown(); got != "" {
		t.Fatalf("全空应返回空串: %q", got)
	}
}

func TestWorldviewFile_ToMarkdown_NilSections(t *testing.T) {
	wf := &WorldviewFile{}
	if got := wf.ToMarkdown(); got != "" {
		t.Fatalf("nil Sections 应返回空串: %q", got)
	}
}

// ── 常量枚举 ──────────────────────────────────────────────

func TestOutlineNodeStatus_Constants(t *testing.T) {
	if OutlinePlanned != "planned" {
		t.Fatalf("OutlinePlanned: got %q", OutlinePlanned)
	}
	if OutlineWriting != "writing" {
		t.Fatalf("OutlineWriting: got %q", OutlineWriting)
	}
	if OutlineDone != "done" {
		t.Fatalf("OutlineDone: got %q", OutlineDone)
	}
	if OutlineAbandoned != "abandoned" {
		t.Fatalf("OutlineAbandoned: got %q", OutlineAbandoned)
	}
}

func TestForeshadowStatus_Constants(t *testing.T) {
	if ForeshadowPlanted != "planted" {
		t.Fatalf("ForeshadowPlanted: got %q", ForeshadowPlanted)
	}
	if ForeshadowHinted != "hinted" {
		t.Fatalf("ForeshadowHinted: got %q", ForeshadowHinted)
	}
	if ForeshadowRevealed != "revealed" {
		t.Fatalf("ForeshadowRevealed: got %q", ForeshadowRevealed)
	}
}
