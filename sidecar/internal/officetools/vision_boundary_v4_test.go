// vision_boundary_v4_test.go — V4 vision_boundary_test.go 的移植（V4 测试函数
// 名原样保留）。V5 的 withVisionLayoutBoundary 实现落在 officetools/visiontool.go
// （V4 在 builtin 壳内随迁），测试落同一包；internal/vision 是另一条移植线，本件不涉。
package officetools

import (
	"strings"
	"testing"
)

func TestVisionLayoutRequestsCarryDeterministicBoundary(t *testing.T) {
	for _, prompt := range []string{
		"检查有没有文字重叠", "是否出界", "标签溢出了吗", "check text overlap", "layout quality",
	} {
		got := withVisionLayoutBoundary("visual answer", prompt)
		if !strings.Contains(got, "[排版边界]") || !strings.Contains(got, "layout") {
			t.Fatalf("prompt %q did not carry layout boundary: %q", prompt, got)
		}
	}
	if got := withVisionLayoutBoundary("visual answer", "提取图中所有文字"); got != "visual answer" {
		t.Fatalf("semantic/OCR prompt should stay untouched: %q", got)
	}
}
