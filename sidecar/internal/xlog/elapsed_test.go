package xlog

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

// TestWithElapsed（2026-12-27 自测批 B6）：回执带服务端耗时——JSON 对象里加字段、
// 文本回执末尾加行、快调用不带；回执原有字节不动。
func TestWithElapsed(t *testing.T) {
	slow := 1500 * time.Millisecond
	if got := WithElapsed(`{"ok":true,"n":3}`, slow); got != `{"ok":true,"n":3,"elapsed_ms":1500}` {
		t.Fatalf("紧凑 JSON：得到 %s", got)
	}
	pretty := "{\n  \"ok\": true,\n  \"n\": 3\n}"
	got := WithElapsed(pretty, slow)
	if !json.Valid([]byte(got)) || !strings.Contains(got, "\"elapsed_ms\": 1500") || !strings.HasPrefix(got, "{\n  \"ok\": true,") {
		t.Fatalf("多行 JSON：应仍是合法 JSON 且原格式不动，得到 %q", got)
	}
	var back map[string]any
	if err := json.Unmarshal([]byte(got), &back); err != nil || back["elapsed_ms"] != float64(1500) || back["n"] != float64(3) {
		t.Fatalf("多行 JSON 解析：%v %v", err, back)
	}
	if got := WithElapsed("{}", slow); got != `{"elapsed_ms":1500}` {
		t.Fatalf("空对象：得到 %s", got)
	}
	if got := WithElapsed("  {\"ok\":true}\n", slow); got != `{"ok":true,"elapsed_ms":1500}` {
		t.Fatalf("带首尾空白的 JSON：得到 %s", got)
	}
	// 文本回执：末尾加一行，原有内容不动（右侧空白收掉）。
	if got := WithElapsed("已生成 3 张图。\n", slow); got != "已生成 3 张图。\n\n（耗时 1.5 秒）" {
		t.Fatalf("文本回执：得到 %q", got)
	}
	if got := WithElapsed("重活跑完", 125600*time.Millisecond); !strings.HasSuffix(got, "（耗时 2 分 05 秒）") {
		t.Fatalf("分钟级：得到 %q", got)
	}
	// JSON 数组 / 以 { 起头但不是合法 JSON 的，都按文本处理（不破坏原输出）。
	arr := `[{"a":1},{"a":2}]`
	if got := WithElapsed(arr, slow); !strings.HasPrefix(got, arr) || !strings.HasSuffix(got, "（耗时 1.5 秒）") {
		t.Fatalf("JSON 数组按文本：得到 %q", got)
	}
	broken := `{"ok": true,`
	if got := WithElapsed(broken, slow); !strings.HasPrefix(got, broken) {
		t.Fatalf("坏 JSON 按文本：得到 %q", got)
	}
	// 快调用与空回执不带。
	for _, out := range []string{`{"ok":true}`, "好了", "{}"} {
		if got := WithElapsed(out, 42*time.Millisecond); got != out {
			t.Fatalf("快调用不该带耗时：%q → %q", out, got)
		}
	}
	if got := WithElapsed("", slow); got != "" {
		t.Fatalf("空回执不该带耗时：%q", got)
	}
}
