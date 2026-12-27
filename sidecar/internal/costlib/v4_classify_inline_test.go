package costlib

// v4_classify_inline_test.go — 移植 V4 office_cost_classify_inline_test.go：classify
// 内联上限按字节（2026-12-01 晚改）：上午的紧急修复按条数卡 40，下午 025B 的 43 条
// 定额归分部就被它连拒两次，每次重写都是几分钟的沉默（GLM 写工具参数不边写边传）。
// 现在内联按序列化后的字符数卡 6000：几十条短条目直接过；超了才拒，报错先指 rules、
// 再指 classify_file。空四组的报错同样要把路说清。测试函数名与 V4 逐字一致。

import (
	"fmt"
	"strings"
	"testing"
)

func TestCostLibraryClassifyInlineCapIsByBytes(t *testing.T) {
	s := v4Store(t)
	tl := v4Lib(t, s)
	// 025B 同款：43 条短条目（1700 字符左右）——此前被「内联每组最多 40 条」拒掉。
	quotas := make([]map[string]any, 0, 43)
	for i := 0; i < 43; i++ {
		quotas = append(quotas, map[string]any{"code": fmt.Sprintf("LJ%02d", i+1), "chapter": "临建"})
	}
	out, err := clRun(t, tl, map[string]any{"action": "classify", "dry_run": true, "classify": map[string]any{"quotas": quotas}})
	if err != nil {
		t.Fatalf("43 条短条目不该再被条数上限拒掉，得到 err=%v：\n%s", err, out)
	}
	if !strings.Contains(out, "未执行 43 条") {
		t.Fatalf("库里没有这些定额，演练应把它们列为冲突（定额不存在）：%s", out)
	}
	// 超过 6000 字符才拒；报错先指 rules，再指文件。
	big := make([]map[string]any, 0, 200)
	for i := 0; i < 200; i++ {
		big = append(big, map[string]any{"code": fmt.Sprintf("D%03d", i), "chapter": strings.Repeat("很长的分部名字", 4)})
	}
	_, err = clRun(t, tl, map[string]any{"action": "classify", "dry_run": true, "classify": map[string]any{"quotas": big}})
	if err == nil || !strings.Contains(err.Error(), "超过上限 6000") || !strings.Contains(err.Error(), "rules") ||
		!strings.Contains(err.Error(), "classify_file=.gaea/work/classify.json") {
		t.Fatalf("内联超限的报错应先指 rules 再指 classify_file，得到 err=%v", err)
	}
	_, err = clRun(t, tl, map[string]any{"action": "classify", "dry_run": true,
		"classify": map[string]any{"bills_file": "", "quotas_file": ""}})
	if err == nil || !strings.Contains(err.Error(), "不要写成 classify.bills_file") || !strings.Contains(err.Error(), "classify_file=.gaea/work/classify.json") {
		t.Fatalf("空四组的报错应说明 classify_file 的位置，得到 err=%v", err)
	}
	// 常驻面：classify 与 rules 都是顶层参数，成批首选 rules；骨架给规则形态。
	resident := string(costLibraryResidentSchema())
	for _, want := range []string{`"rules":{"type":"object"`, "成批首选", "内联按字节限 6000", "classify / classify_file 只给一个"} {
		if !strings.Contains(resident, want) {
			t.Errorf("常驻 schema 的 classify / rules 说明应含 %q", want)
		}
	}
	if sk := clActionSkeletons()["classify"]; !strings.Contains(sk, `"rules":{"quotas":[{"code_prefix"`) {
		t.Errorf("classify 骨架应是规则形态：%s", sk)
	}
}
