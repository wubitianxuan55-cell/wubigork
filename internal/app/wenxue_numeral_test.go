package app

// wenxue_numeral_test.go — 中文序数互转回归（fb-wenxue-1210 #3/#11 共用面）：
// 命名风格沿用用 wenxueCnOrdinal（章号→「第五十一章」），时间口径组用
// wenxueParseCnNumber/wenxueParseYearToken（「三十四年」→34）。

import "testing"

func TestWenxueCnOrdinal(t *testing.T) {
	cases := map[int]string{
		1: "一", 9: "九", 10: "十", 11: "十一", 19: "十九",
		20: "二十", 51: "五十一", 99: "九十九",
		100: "一百", 105: "一百零五", 110: "一百一十",
		200: "二百", 999: "九百九十九",
		1000: "一千", 1001: "一千零一", 1010: "一千零一十",
		1200: "一千二百", 8051: "八千零五十一", 9999: "九千九百九十九",
	}
	for n, want := range cases {
		if got := wenxueCnOrdinal(n); got != want {
			t.Errorf("wenxueCnOrdinal(%d)=%q want %q", n, got, want)
		}
	}
	for _, n := range []int{0, -1, 10000} {
		if got := wenxueCnOrdinal(n); got != "" {
			t.Errorf("wenxueCnOrdinal(%d)=%q want 空串（超域回落阿拉伯命名）", n, got)
		}
	}
}

func TestWenxueParseCnNumber(t *testing.T) {
	cases := map[string]int{
		"三": 3, "十": 10, "十四": 14, "二十": 20, "三十四": 34,
		"九十九": 99, "一百": 100, "一百零五": 105, "一百一十": 110,
		"两百": 200, "一千二百": 1200, "两千": 2000, "八千零五十一": 8051,
	}
	for s, want := range cases {
		got, ok := wenxueParseCnNumber(s)
		if !ok || got != want {
			t.Errorf("wenxueParseCnNumber(%q)=(%d,%v) want (%d,true)", s, got, ok, want)
		}
	}
	for _, s := range []string{"", "甲", "三年五", "十十"} {
		if _, ok := wenxueParseCnNumber(s); ok {
			t.Errorf("wenxueParseCnNumber(%q) 应不成数", s)
		}
	}
}

func TestWenxueParseYearToken(t *testing.T) {
	if v, ok := wenxueParseYearToken("2024"); !ok || v != 2024 {
		t.Errorf("阿拉伯年份 2024 → (%d,%v) want (2024,true)", v, ok)
	}
	if v, ok := wenxueParseYearToken("三十四"); !ok || v != 34 {
		t.Errorf("中文年份 三十四 → (%d,%v) want (34,true)", v, ok)
	}
	if _, ok := wenxueParseYearToken("〇"); ok {
		t.Error("未收录数字应不成数")
	}
}
