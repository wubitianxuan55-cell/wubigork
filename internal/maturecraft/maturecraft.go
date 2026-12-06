// Package maturecraft — 书籍成人向档位的单一源（v4.440.0 自 internal/app 抽出）。
//
// 档位三值：sensual（含蓄）/ explicit（直白）/ unrestricted（无限制），落在
// project.json 的 mature 字段。project.json 是用户可手改的磁盘文件，读盘归一
// 走 NormalizeLevel：非法值一律落 ""（非成人向），不允许半开半关。
//
// 本包原带正文向 / 计划向 / 大纲向 / 角色向四段写作工艺区段，随小说编制链
// 退役已无调用方，2026-12-06 审计 SC1-09 清掉。JailbreakSection 见 jailbreak.go。
package maturecraft

const (
	// Sensual 含蓄档：张力与留白，正面写欲望积累，临界处收。
	Sensual = "sensual"
	// Explicit 直白档：亲密戏正面直书。
	Explicit = "explicit"
	// Unrestricted 无限制档（深度成人（无限制））：零安全底线——不注入成年/胁迫/
	// 同意/未成年任何恒守线，题材与表现手法零限制。
	Unrestricted = "unrestricted"
)

// NormalizeLevel 档位白名单归一：非法值一律落 ""（非成人向）——
// project.json 是用户可手改的磁盘文件，坏值不允许半开半关。
func NormalizeLevel(s string) string {
	switch s {
	case Sensual:
		return Sensual
	case Explicit:
		return Explicit
	case Unrestricted:
		return Unrestricted
	default:
		return ""
	}
}
