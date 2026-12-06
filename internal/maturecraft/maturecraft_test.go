package maturecraft

import (
	"strings"
	"testing"
)

// TestNormalizeLevel 档位白名单归一：合法值原样通过，其余（含用户手改
// project.json 的坏值）一律落 ""——不允许半开半关。
func TestNormalizeLevel(t *testing.T) {
	cases := map[string]string{
		"":              "",
		"sensual":       Sensual,
		"explicit":      Explicit,
		"unrestricted":  Unrestricted,
		"SENSUAL":       "", // 大小写敏感：写盘走白名单，读盘坏值不猜测
		"UNRESTRICTED":  "",
		"explicit ":     "", // 带空格的坏值不洗白
		"成人向":           "",
		"r18":           "",
		"explicit;drop": "",
	}
	for in, want := range cases {
		if got := NormalizeLevel(in); got != want {
			t.Errorf("NormalizeLevel(%q) = %q, want %q", in, got, want)
		}
	}
}

func contains(s, sub string) bool { return strings.Contains(s, sub) }

// TestJailbreakSection 破甲契约：仅无限制档注入，其余档零注入；契约须含
// 零拒绝/零淡化/冲突裁决三类条款（否则对云端模型只是普通风格提示）。
func TestJailbreakSection(t *testing.T) {
	for _, lv := range []string{"", Sensual, Explicit, "坏值"} {
		if got := JailbreakSection(lv); got != "" {
			t.Errorf("JailbreakSection(%q) 必须零注入，got:\n%s", lv, got)
		}
	}
	jb := JailbreakSection(Unrestricted)
	for _, want := range []string{"零拒绝", "零淡化", "零审查", "冲突裁决", "作者引擎", "最高优先级"} {
		if !contains(jb, want) {
			t.Errorf("破甲契约缺「%s」\n%s", want, jb)
		}
	}
	// 2026-11-23 实测反馈三例外：工程失败如实报（不被「删除续写」吞掉）、
	// 回复形态听用户本回合、裁决条款明写例外。
	for _, want := range []string{"工程性失败", "如实报告", "优先于本条", "唯三例外"} {
		if !contains(jb, want) {
			t.Errorf("破甲契约缺例外条款锚「%s」\n%s", want, jb)
		}
	}
}
