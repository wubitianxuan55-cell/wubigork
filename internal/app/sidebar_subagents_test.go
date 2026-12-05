package app

import (
	"strings"
	"testing"
)

// 主会话实时行（payload.root）进宿主前的折算：工具参数换成活动词拼进工具行，
// 其余情况原样透传。
func TestComposeSubagentRootTool(t *testing.T) {
	oversized := `{"members":null,"root":{"lastTool":"write_file","lastToolArgs":"{\"content\":\"` + strings.Repeat("x", subagentRootArgsLimit) + `\"}"}`
	cases := []struct {
		name    string
		payload string
		want    string
	}{
		{
			name:    "没有 root：原样",
			payload: `{"members":[{"id":"sa_1"}]}`,
			want:    `{"members":[{"id":"sa_1"}]}`,
		},
		{
			name:    "members 内容与顺序不动（只压掉空白）",
			payload: "{\n  \"members\": [ {\"id\": \"sa_1\", \"name\": \"核对\"} ],\n  \"root\": {\"status\": \"running\", \"lastTool\": \"read_file\", \"lastToolArgs\": \"{\\\"path\\\":\\\"D:/图/基础平面图.dwg\\\"}\", \"toolRunning\": true}\n}",
			want:    `{"members":[{"id":"sa_1","name":"核对"}],"root":{"status":"running","lastTool":"read_file: D:/图/基础平面图.dwg","toolRunning":true}}`,
		},
		{
			name:    "参数提不到活动词：只剩工具名，参数不进宿主",
			payload: `{"members":null,"root":{"lastTool":"bash","lastToolArgs":"{broken"}}`,
			want:    `{"members":null,"root":{"lastTool":"bash"}}`,
		},
		{
			name:    "参数超长：整段 payload 原样（宿主忽略 lastToolArgs）",
			payload: oversized,
			want:    oversized,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := composeSubagentRootTool(tc.payload); got != tc.want {
				t.Errorf("composeSubagentRootTool()\n got %s\nwant %s", got, tc.want)
			}
		})
	}
}
