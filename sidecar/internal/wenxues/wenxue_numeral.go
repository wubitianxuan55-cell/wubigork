// V4 wenxue_chapter_images.go / wenxue_numeral.go 逐字拷贝（包名改写）。
package wenxues

// wenxue_numeral.go — 章节命名与时间口径对账共用的中文序数互转
// （fb-wenxue-1210 反馈批 #3/#11）。
//
// weixin_reminder.go 的 cnNumToInt 只盖 1–99 且为提醒域私有语义，不共用；
// 本件按「第N章」文件名段与年号口径的完整域写 1–9999：W4 命名风格沿用用
// wenxueCnOrdinal（章号→「第五十一章」），P2 时间口径组用 wenxueParseCnNumber
// （正文/时间线行里的「三十四年」→ 34）。

import (
	"strconv"
	"strings"
)

var wenxueCnDigits = map[rune]int{
	'零': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4,
	'五': 5, '六': 6, '七': 7, '八': 8, '九': 9,
}

// wenxueCnOrdinal 阿拉伯数字→中文序数（1–9999）：51→五十一、10→十、
// 105→一百零五、110→一百一十。0/负/超域返回空串，调用方回落阿拉伯命名。
func wenxueCnOrdinal(n int) string {
	if n <= 0 || n > 9999 {
		return ""
	}
	digits := []string{"零", "一", "二", "三", "四", "五", "六", "七", "八", "九"}
	unitOf := func(div int) string {
		switch div {
		case 1000:
			return "千"
		case 100:
			return "百"
		case 10:
			return "十"
		default:
			return ""
		}
	}
	var b strings.Builder
	rest := n
	started := false
	zeroPending := false
	for div := 1000; div > 0; div /= 10 {
		d := rest / div
		rest %= div
		if d == 0 {
			if started {
				zeroPending = true
			}
			continue
		}
		if zeroPending {
			b.WriteString("零")
			zeroPending = false
		}
		// 10–19 惯例省「一」：十、十一…十九（不写一十）。
		if !(d == 1 && div == 10 && !started) {
			b.WriteString(digits[d])
		}
		b.WriteString(unitOf(div))
		started = true
	}
	return b.String()
}

// wenxueParseCnNumber 中文数字串→整数（十/百/千组合与「零」占位，含「两」，
// 1–9999）：三十四→34、一百零五→105、两千→2000。空串/含非法字符/无法成数
// 返回 (0,false)。纯阿拉伯数字串由调用方先用 strconv 处理，也可经本函数的
// wenxueParseYearToken 统一入口。
func wenxueParseCnNumber(s string) (int, bool) {
	if s == "" {
		return 0, false
	}
	section := 0
	digit := -1
	for _, r := range s {
		switch r {
		case '零':
			// 占位，不计值（一百零五）。
		case '十':
			if digit < 0 {
				if section > 0 {
					return 0, false // 「十十」类非法串
				}
				digit = 1 // 「十五」省「一」
			}
			section += digit * 10
			digit = -1
		case '百':
			if digit < 0 {
				return 0, false
			}
			section += digit * 100
			digit = -1
		case '千':
			if digit < 0 {
				return 0, false
			}
			section += digit * 1000
			digit = -1
		default:
			d, ok := wenxueCnDigits[r]
			if !ok || digit >= 0 {
				return 0, false
			}
			digit = d
		}
	}
	if digit >= 0 {
		section += digit
	}
	if section <= 0 {
		return 0, false
	}
	return section, true
}

// wenxueParseYearToken 年份 token 归一：阿拉伯数字串走 strconv，中文数字串走
// wenxueParseCnNumber。两路都不成数返回 (0,false)。
func wenxueParseYearToken(tok string) (int, bool) {
	if tok == "" {
		return 0, false
	}
	if v, err := strconv.Atoi(tok); err == nil {
		if v > 0 {
			return v, true
		}
		return 0, false
	}
	return wenxueParseCnNumber(tok)
}
