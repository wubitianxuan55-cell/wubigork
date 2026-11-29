// Package whisper — special_date_detector.go
// 100% 对齐 ackem engine/temporalAwareness/specialDateDetector.ts
// 增强版特殊日期检测：角色生日 + 相识周年（主动搭话的生日祝福用）
// 基础版 DetectSpecialDates 见 temporal_date.go
//
// 2026-11-29 记忆体系重建：生日事实与时间锚点两个数据源随人格记忆退役，只剩
// companion_state 里的两个日期（初次见面日、角色生日）。

package whisper

import (
	"fmt"
	"math"
	"sort"
	"time"
)

// SpecialDateV2 增强版特殊日期
type SpecialDateV2 struct {
	Type               string           `json:"type"`
	Title              string           `json:"title"`
	Subject            string           `json:"subject,omitempty"`
	DaysSince          int              `json:"daysSince,omitempty"`
	YearsSince         int              `json:"yearsSince,omitempty"`
	TimeDepth          *TimeDepthResult `json:"timeDepth,omitempty"`
	EmotionalIntensity float64          `json:"emotionalIntensity,omitempty"`
}

// DetectSpecialDatesV2 增强版特殊日期检测（角色生日 + 相识周年）
func DetectSpecialDatesV2(today time.Time, firstMetDate, ackemBirthday string) []SpecialDateV2 {

	todayMMDD := fmt.Sprintf("%02d-%02d", int(today.Month()), today.Day())
	var results []SpecialDateV2

	// 源0: 角色生日
	if ackemBirthday != "" && len(ackemBirthday) >= 10 && ackemBirthday[5:10] == todayMMDD {
		td := ComputeTimeDepth(ackemBirthday, today)
		ys := 0
		if td != nil {
			ys = td.YearsSince
		}
		title := fmt.Sprintf("Hermes%d岁生日", ys)
		if ys == 1 {
			title = "Hermes1岁生日"
		}
		results = append(results, SpecialDateV2{
			Type: "ackem_birthday", Title: title, YearsSince: ys,
			EmotionalIntensity: math.Min(1.0, 0.7+float64(ys)*0.05),
		})
	}

	// 源1: 相识周年
	if IsAnniversaryWindowActive(firstMetDate, today) {
		if td := ComputeTimeDepth(firstMetDate, today); td != nil {
			ay := td.YearsSince
			if r := int(float64(td.DaysSince)/365.2425 + 0.5); r > ay {
				ay = r
			}
			if ay >= 1 {
				title := fmt.Sprintf("相识%d周年", ay)
				if ay == 1 {
					title = "相识1周年"
				}
				results = append(results, SpecialDateV2{
					Type: "first_met_anniversary", Title: title, DaysSince: td.DaysSince,
					YearsSince: ay, TimeDepth: td,
					EmotionalIntensity: math.Min(0.95, 0.6+float64(ay)*0.1),
				})
			}
		}
	}

	// 排序
	order := map[string]int{"ackem_birthday": 0, "first_met_anniversary": 0}
	sort.Slice(results, func(i, j int) bool {
		if oi, oj := order[results[i].Type], order[results[j].Type]; oi != oj {
			return oi < oj
		}
		return results[i].EmotionalIntensity > results[j].EmotionalIntensity
	})
	return results
}
