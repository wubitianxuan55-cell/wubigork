package costlib

// v4_measure_test.go — 移植 V4 office_cost_measure_test.go：计量库（2026-11-30）：
// cost_library action=measure 读造价库里的计量库（开库同步国标 + 补充项目），按名称列
// 候选并列出库内已有清单项；action=measure_add 新增库内补充项目。哪一条是本项目、
// 沿用还是新增，由使用模型判断。测试函数名与 V4 逐字一致；confirm 口径差异见
// v4_helpers_test.go clRun 注释。

import (
	"strings"
	"testing"
)

func TestCostLibraryMeasure(t *testing.T) {
	s := v4Store(t)
	tl := v4Lib(t, s)
	out := clMust(t, tl, map[string]any{"action": "measure", "name": "地坪"}, "## 计量库：「地坪」")
	for _, want := range []string{
		"**010502030 地坪**｜GB/T 50854-2024 附录 E.2｜单位 **m²**",
		"项目特征：", "工程量计算规则：", "工作内容：", "写进项目特征，不进名称",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("查表回执应含 %q：\n%s", want, out)
		}
	}
	// 标准附录里没有的项目由库内补充项目接住，来源标明。
	out = clMust(t, tl, map[string]any{"action": "measure", "name": "围挡"}, "**M001 施工围挡**｜库内补充项目（草案）｜单位 **m²**")
	if !strings.Contains(out, "依据：") {
		t.Errorf("补充项目应写明依据：\n%s", out)
	}
	// 措施项目国标按「项」：成本测算不按项，回执标出并列拆法（补充项目 parent 指向它）。
	out = clMust(t, tl, map[string]any{"action": "measure", "name": "临时设施"}, "**011601006 临时设施**")
	for _, want := range []string{"成本测算不按项", "M001 施工围挡 m²", "M002 临时活动板房 m²"} {
		if !strings.Contains(out, want) {
			t.Errorf("措施项目应标出不按项与拆法，缺 %q：\n%s", want, out)
		}
	}
	// 库内已有同类清单项：一次查表就能判断沿用还是新增。
	seedStdBills(t, s)
	out = clMust(t, tl, map[string]any{"action": "measure", "name": "围挡"}, "## 库内已有清单项：「围挡」")
	for _, want := range []string{"施工围挡**｜", "2 个项目在用", "沿用还是新增由你判断"} {
		if !strings.Contains(out, want) {
			t.Errorf("查表回执应含 %q：\n%s", want, out)
		}
	}
	clMustFail(t, tl, map[string]any{"action": "measure"}, "measure 需要 name")
	out, err := clRun(t, tl, map[string]any{"action": "measure", "name": "量子纠缠"})
	if err != nil || !strings.Contains(out, "对得上的项目") {
		t.Fatalf("查不到应提示按 4.1.4 补充，得到 err=%v：\n%s", err, out)
	}

	// 新增库内补充项目：按「项」的拒收；演练不写库；正式写库发 M 号，之后 measure 检索得到。
	light := map[string]any{"name": "临时室外照明", "unit": "m"}
	clMustFail(t, tl, map[string]any{"action": "measure_add", "measure": map[string]any{"name": "临时室外照明", "unit": "项"}}, "成本测算不按项计量")
	clMust(t, tl, map[string]any{"action": "measure_add", "dry_run": true, "measure": light}, "演练：将新增库内补充项目「临时室外照明」m")
	if got, _ := s.MeasureItems("临时室外照明", "", 0); len(got) != 0 {
		t.Fatalf("演练不应写库: %+v", got)
	}
	clMust(t, tl, map[string]any{"action": "measure_add", "measure": light}, "已新增计量项目 **M035 临时室外照明**")
	clMust(t, tl, map[string]any{"action": "measure", "name": "临时室外照明"}, "**M035 临时室外照明**")
	// 同名已在库里：点名提示该沿用。
	out = clMust(t, tl, map[string]any{"action": "measure_add", "dry_run": true, "measure": map[string]any{"name": "施工围挡", "unit": "m²"}}, "先确认不是该沿用那一条")
	if !strings.Contains(out, "M001 施工围挡") {
		t.Errorf("同名已在库应点名: \n%s", out)
	}
}
