// Package whisper — temporal_date.go
// 100% 对齐 ackem engine/temporalAwareness/specialDateDetector.ts
// 特殊日期检测：生日、纪念日、节日

package whisper

import (
	"fmt"
	"strings"
	"time"
)

// ─── SpecialDate 特殊日期 ─────────────────────────────────────

// SpecialDate 特殊日期信息
type SpecialDate struct {
	Label     string // 日期标签（如 "你的生日"、"我们认识的第100天"）
	Priority  string // high/medium/low
	DateLabel string // 可读日期（如 "3月15日"）
}

// TemporalSignal 时间信号
type TemporalSignal struct {
	TemporalHint *struct {
		DateLabel string
		Priority  string
	}
	SpecialDates []SpecialDate
}

// ─── 检测 ──────────────────────────────────────────────────────

// DetectSpecialDates 检测特殊日期（v5.42增强：周年窗口+时间深度）
func DetectSpecialDates(
	now time.Time,
	firstMetDate *time.Time,
	ackemBirthday *time.Time,
) *TemporalSignal {
	signal := &TemporalSignal{}

	// 纪念日：每满100天
	if firstMetDate != nil {
		days := int(now.Sub(*firstMetDate).Hours() / 24)
		if days > 0 && days%100 == 0 {
			signal.SpecialDates = append(signal.SpecialDates, SpecialDate{
				Label:     "认识的第" + itoa(days) + "天",
				Priority:  "high",
				DateLabel: now.Format("1月2日"),
			})
			signal.TemporalHint = &struct {
				DateLabel string
				Priority  string
			}{DateLabel: "认识的第" + itoa(days) + "天", Priority: "high"}
		}
		// 每月纪念日
		if now.Day() == firstMetDate.Day() && days >= 30 {
			months := days / 30
			signal.SpecialDates = append(signal.SpecialDates, SpecialDate{
				Label:     "认识的第" + itoa(months) + "个月",
				Priority:  "medium",
				DateLabel: now.Format("1月2日"),
			})
		}

		// v5.42: 周年窗口检测（±15天）
		firstMetStr := firstMetDate.Format("2006-01-02")
		if IsAnniversaryWindowActive(firstMetStr, now) {
			td := ComputeTimeDepth(firstMetStr, now)
			if td != nil && td.IsExactYear && td.YearsSince >= 1 {
				label := "相识" + itoa(td.YearsSince) + "周年"
				signal.SpecialDates = append(signal.SpecialDates, SpecialDate{
					Label:     label,
					Priority:  "high",
					DateLabel: now.Format("1月2日"),
				})
				if signal.TemporalHint == nil {
					signal.TemporalHint = &struct {
						DateLabel string
						Priority  string
					}{DateLabel: label, Priority: "high"}
				}
			}
		}
	}

	// AI 生日
	if ackemBirthday != nil && now.Month() == ackemBirthday.Month() && now.Day() == ackemBirthday.Day() {
		signal.SpecialDates = append(signal.SpecialDates, SpecialDate{
			Label:     "我的生日",
			Priority:  "high",
			DateLabel: now.Format("1月2日"),
		})
		signal.TemporalHint = &struct {
			DateLabel string
			Priority  string
		}{DateLabel: "我的生日", Priority: "high"}
	}

	return signal
}

// DetectFastSpecialDateType 快速检测特殊日期类型
// v5.42增强：返回更丰富的类型（对齐ackem: ackem_birthday/first_met_anniversary/birthday/holiday）
func DetectFastSpecialDateType(now time.Time, firstMetDate *time.Time) string {
	if firstMetDate == nil {
		return ""
	}
	days := int(now.Sub(*firstMetDate).Hours() / 24)
	if days > 0 && days%100 == 0 {
		return "centennial"
	}

	// v5.42: 周年窗口
	firstMetStr := firstMetDate.Format("2006-01-02")
	if IsAnniversaryWindowActive(firstMetStr, now) {
		return "first_met_anniversary"
	}

	if now.Day() == firstMetDate.Day() {
		return "monthly"
	}
	return ""
}

// ─── 季节检测 ──────────────────────────────────────────────────

// DetectSeason 检测当前季节
func DetectSeason(now time.Time) string {
	m := int(now.Month())
	switch {
	case m == 12 || m <= 2:
		return "winter"
	case m <= 5:
		return "spring"
	case m <= 8:
		return "summer"
	default:
		return "autumn"
	}
}

// IsSpecialSeason 是否为特殊季节
func IsSpecialSeason(season string) bool {
	return season == "winter" || season == "spring"
}

// BuildTemporalSeedTierBBlock 把高优先级的特殊日期（初次见面整百日 / 整月）
// 写成本轮的时间提示。日期只来自 companion_state（初次见面日与角色生日）；
// 人格记忆的时间锚点与图谱联想已随记忆退役（2026-11-29）。
func BuildTemporalSeedTierBBlock(signal *TemporalSignal) string {
	if signal == nil {
		return ""
	}
	var parts []string
	for _, sd := range signal.SpecialDates {
		if sd.Priority == "high" {
			parts = append(parts, fmt.Sprintf("今天%s。你可以自然地提起这个特别的日子。", sd.Label))
		}
	}
	if len(parts) == 0 {
		return ""
	}
	return "【时间感知 · 今天特别】\n" + strings.Join(parts, "\n")
}
