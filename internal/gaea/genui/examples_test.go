package genui

import (
	"strings"
	"testing"
)

// 最小可用示例是校验器内部单源（examples.go）：genui_validate 报缺字段时附
// 同一条示例。vendored 切换（2026-12-03）后手册正文来自上游 SKILL.md（有自己的
// 示例面），不再要求与这里逐字一致；本测试只守两件事：
//  1. 示例本身是合法规格节点、type 自洽、未登记类型返回空；
//  2. 手册（上游裁切版）含 gaea 宿主契约的锚点：围栏标签、genui_validate、面板语义。
func TestHandbookExamplesInSync(t *testing.T) {
	for typ, ex := range minimalExample {
		if !strings.Contains(ex, `"type":"`+typ+`"`) {
			t.Errorf("%s 的示例 type 不符：%s", typ, ex)
		}
		// 示例本身必须是合法规格里的一个节点
		if r := ValidateSpec(`{"items":[` + ex + `]}`); !r.OK {
			t.Errorf("%s 的最小示例未通过校验：%v", typ, r.Errors)
		}
	}
	if MinimalExample("no-such-type") != "" {
		t.Error("未登记的类型应返回空示例")
	}
	// 必填表里出现的每个类型都得有示例（新增组件漏登记在这里暴露）
	for typ := range requiredFields {
		if _, ok := minimalExample[typ]; !ok {
			t.Errorf("必填表里的 %s 没有登记最小示例", typ)
		}
	}
	// 手册锚点：sync-dsh-genui.mjs --skill 的裁切契约（改脚本/换上游版本时必红）
	for _, anchor := range []string{"genui_validate", "```genui", "panel:true"} {
		if !strings.Contains(Handbook, anchor) {
			t.Errorf("手册缺 gaea 宿主锚点 %q——重跑 scripts/sync-dsh-genui.mjs --skill", anchor)
		}
	}
}
