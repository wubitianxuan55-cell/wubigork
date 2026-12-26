package costtools

// costproject_vec_test.go — cost_project 回执里向量路口径的说明（2026-12-26 向量 / 精排接线）。

import (
	"strings"
	"testing"

	"gaea-sidecar/internal/workcost"
)

func TestVecArmText(t *testing.T) {
	cases := []struct {
		name string
		arm  vecArm
		has  []string // 都要出现
		not  []string // 都不许出现
	}{
		{"没经向量路（仅字面 / 编码命中短路）", vecArm{}, []string{"本回是字面匹配"}, []string{"语义召回"}},
		{"向量路用上了", vecArm{seen: true, code: workcost.VecOK}, []string{"语义召回", "同义说法也找过"}, []string{"没生效"}},
		{"没建索引", vecArm{seen: true, code: workcost.VecNoIndex}, []string{"语义召回没生效", "还没建向量索引", "稍后重试"}, nil},
		{"没绑模型", vecArm{seen: true, code: workcost.VecNoModel}, []string{"语义召回没生效", "未绑定"}, nil},
		{"引擎没醒", vecArm{seen: true, code: workcost.VecFailEmbed}, []string{"语义召回没生效", "未就绪", "可能漏"}, nil},
	}
	for _, c := range cases {
		got := c.arm.text()
		for _, s := range c.has {
			if !strings.Contains(got, s) {
				t.Errorf("%s：说明里应当有「%s」，实际 %q", c.name, s, got)
			}
		}
		for _, s := range c.not {
			if strings.Contains(got, s) {
				t.Errorf("%s：说明里不该有「%s」，实际 %q", c.name, s, got)
			}
		}
	}
}

func TestVecArmGap(t *testing.T) {
	if got := (&vecArm{}).gap(); got != "" {
		t.Errorf("没经向量路不该括注，实际 %q", got)
	}
	if got := (&vecArm{seen: true, code: workcost.VecOK}).gap(); got != "" {
		t.Errorf("向量路用上了不该括注，实际 %q", got)
	}
	if got := (&vecArm{seen: true, code: workcost.VecFailEmbed}).gap(); !strings.HasPrefix(got, "（本回语义召回没生效：") || !strings.HasSuffix(got, "）") {
		t.Errorf("向量路没生效应当括注原因，实际 %q", got)
	}
}

func TestClViaNote(t *testing.T) {
	mk := func(vias ...string) []workcost.Hit[workcost.Resource] {
		out := make([]workcost.Hit[workcost.Resource], 0, len(vias))
		for _, v := range vias {
			out = append(out, workcost.Hit[workcost.Resource]{Via: v})
		}
		return out
	}
	if got := clViaNote(mk(workcost.ViaKeyword, workcost.ViaList)); got != "" {
		t.Errorf("只有关键词 / 列表命中不该有图例，实际 %q", got)
	}
	if got := clViaNote(mk(workcost.ViaCode)); !strings.Contains(got, "〈编码〉") || strings.Contains(got, "〈语义〉") {
		t.Errorf("只有编码命中：图例只写编码，实际 %q", got)
	}
	if got := clViaNote(mk(workcost.ViaKeyword, workcost.ViaSemantic)); !strings.Contains(got, "〈语义〉") || strings.Contains(got, "〈编码〉") {
		t.Errorf("只有语义命中：图例只写语义，实际 %q", got)
	}
	if got := clViaNote(mk(workcost.ViaCode, workcost.ViaSemantic)); !strings.Contains(got, "〈编码〉") || !strings.Contains(got, "〈语义〉") {
		t.Errorf("两种都有：图例两句都写，实际 %q", got)
	}
}

func TestToolDescriptionTellsSemanticTruth(t *testing.T) {
	tool := NewTool(nil, nil)
	for _, text := range []string{tool.Description(), string(tool.Schema())} {
		if strings.Contains(text, "无同义语义召回") || strings.Contains(text, "没有语义召回") {
			t.Errorf("向量路接通后文案不该再说没有语义召回：%q", text)
		}
		if !strings.Contains(text, "语义") {
			t.Errorf("文案应当交代语义召回：%q", text)
		}
	}
}
