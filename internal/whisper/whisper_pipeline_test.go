// Package whisper — whisper_pipeline_test.go
// 管线测试：paced_stream 与首屏显示单元（记忆摄入与关联冷启动的用例已随人格记忆退役）

package whisper

import (
	"strings"
	"testing"
)

// ─── paced_stream ────────────────────────────────────────────

func TestStripSplitMarkers(t *testing.T) {
	if got := StripSplitMarkers("你好[SPLIT]再见"); got != "你好再见" {
		t.Errorf("应去掉 [SPLIT], got %q", got)
	}
	if got := StripSplitMarkers("  [SPLIT]  "); got != "" {
		t.Errorf("纯分隔符应得到空串, got %q", got)
	}
}

func TestFirstDisplayUnitLen_Empty(t *testing.T) {
	if got := FirstDisplayUnitLen(""); got != -1 {
		t.Errorf("空输入应返回 -1, got %d", got)
	}
}

func TestFirstDisplayUnitLen_SplitPrefix(t *testing.T) {
	if got := FirstDisplayUnitLen("[SPLIT]abc"); got != len(SplitMarker) {
		t.Errorf("前缀分隔符应返回标记长度 %d, got %d", len(SplitMarker), got)
	}
}

func TestFirstDisplayUnitLen_SplitInside(t *testing.T) {
	got := FirstDisplayUnitLen("你好[SPLIT]再见")
	if got != 6 {
		t.Errorf("分隔符前中文应返回字节偏移 6, got %d", got)
	}
}

func TestFirstDisplayUnitLen_SentenceBreak(t *testing.T) {
	got := FirstDisplayUnitLen("你好。再见")
	if got != 9 {
		t.Errorf("完整句子含句号应返回字节偏移 9, got %d", got)
	}
}

func TestFirstDisplayUnitLen_NoBreak(t *testing.T) {
	if got := FirstDisplayUnitLen("abcdef"); got != -1 {
		t.Errorf("无断点应返回 -1, got %d", got)
	}
}

func TestPacedStreamEmitter_FlushesWholeText(t *testing.T) {
	var chunks []string
	var bubbleTexts []string
	p := NewPacedStreamEmitter(PacedStreamCallbacks{
		OnChunk:     func(c string) { chunks = append(chunks, c) },
		OnBubbleEnd: func(_ int, text string) { bubbleTexts = append(bubbleTexts, text) },
	}, 1)

	p.OnDelta("你好")
	p.MarkDone()

	if got := strings.Join(chunks, ""); got != "你好" {
		t.Errorf("OnChunk 累计应等于原文, got %q", got)
	}
	if len(bubbleTexts) != 1 || bubbleTexts[0] != "你好" {
		t.Errorf("应有一个完整气泡, got %v", bubbleTexts)
	}
}

func TestPacedStreamEmitter_SplitSeparatesBubbles(t *testing.T) {
	var chunks []string
	var bubbleTexts []string
	p := NewPacedStreamEmitter(PacedStreamCallbacks{
		OnChunk:     func(c string) { chunks = append(chunks, c) },
		OnBubbleEnd: func(_ int, text string) { bubbleTexts = append(bubbleTexts, text) },
	}, 1)

	p.OnDelta("你好[SPLIT]再见")
	p.MarkDone()

	if got := strings.Join(chunks, ""); got != "你好再见" {
		t.Errorf("OnChunk 累计应为去分隔符文本, got %q", got)
	}
	if len(bubbleTexts) != 2 || bubbleTexts[0] != "你好" || bubbleTexts[1] != "再见" {
		t.Errorf("[SPLIT] 应分隔两个气泡, got %v", bubbleTexts)
	}
}
