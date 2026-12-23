package officetools

// docrender_parse_test.go — doc_render pages 多段解析（V5 修订 2026-12-23
// 丰宁 2632 反馈 E2）的单测。

import (
	"reflect"
	"testing"
)

func TestParsePageSegments(t *testing.T) {
	cases := []struct {
		in   string
		want [][2]int
	}{
		{"", nil},
		{"3", [][2]int{{3, 3}}},
		{"2-5", [][2]int{{2, 5}}},
		{"1-3,10,46", [][2]int{{1, 3}, {10, 10}, {46, 46}}},
		{" 1-3 , 10 ", [][2]int{{1, 3}, {10, 10}}},
	}
	for _, c := range cases {
		got, err := parsePageSegments(c.in)
		if err != nil {
			t.Fatalf("parse %q 失败: %v", c.in, err)
		}
		if !reflect.DeepEqual(got, c.want) {
			t.Fatalf("parse %q = %v，want %v", c.in, got, c.want)
		}
	}
	for _, bad := range []string{"1-3,abc", "5-2", "0", "1,2,-3", "1..3"} {
		if _, err := parsePageSegments(bad); err == nil {
			t.Fatalf("parse %q 应报错", bad)
		}
	}
}
