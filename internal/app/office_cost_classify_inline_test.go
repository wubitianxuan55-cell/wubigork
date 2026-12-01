package app

// classify 内联上限（2026-12-01）：成批归类内联进工具参数会让模型一次生成几万 token 的参数，
// GLM 攒工具参数不流式，流空闲 10 分钟超时、重试四次都一样。内联超过上限直接拒，并指向
// classify_file（顶层参数）；空四组的报错也要把 classify_file 的位置说清。

import (
	"fmt"
	"strings"
	"testing"
)

func TestCostLibraryClassifyInlineCapPointsToFile(t *testing.T) {
	a, cleanup := workcostTestApp(t)
	defer cleanup()
	tl := costLibraryTool{a: a}
	quotas := make([]map[string]any, 0, 41)
	for i := 0; i < 41; i++ {
		quotas = append(quotas, map[string]any{"code": fmt.Sprintf("D%03d", i), "chapter": "临建"})
	}
	out, err := clRun(t, tl, map[string]any{"action": "classify", "dry_run": true, "classify": map[string]any{"quotas": quotas}})
	if err == nil || !strings.Contains(err.Error(), "classify.quotas 内联每组最多 40 条") ||
		!strings.Contains(err.Error(), "classify_file=.gaea/work/classify.json") {
		t.Fatalf("内联超限的报错应指向 classify_file，得到 err=%v：\n%s", err, out)
	}
	_, err = clRun(t, tl, map[string]any{"action": "classify", "dry_run": true,
		"classify": map[string]any{"bills_file": "", "quotas_file": ""}})
	if err == nil || !strings.Contains(err.Error(), "不要写成 classify.bills_file") {
		t.Fatalf("空四组的报错应说明 classify_file 的位置，得到 err=%v", err)
	}
	// 常驻面把 classify_file 说成顶层参数；骨架给的是文件形态。
	if !strings.Contains(string(costLibraryResidentSchema()), "成批改给 classify_file（顶层参数）") {
		t.Error("常驻 schema 的 classify 占位说明应点名 classify_file 是顶层参数")
	}
	if sk := clActionSkeletons()["classify"]; !strings.Contains(sk, `"classify_file":".gaea/work/classify.json"`) {
		t.Errorf("classify 骨架应是文件形态：%s", sk)
	}
}
