package xlog

import (
	"encoding/json"
	"fmt"
	"strings"
	"time"
	"unicode"
)

// MinElapsed 回执带耗时的门槛：不足这个时长的快调用不带（2026-12-27 四板块自测批 B6
// ——三场自测都只能靠时间戳夹逼测速；几毫秒的读操作逐条标耗时是噪声）。
const MinElapsed = 100 * time.Millisecond

// WithElapsed 给工具回执带上服务端耗时。回执是 JSON 对象的，在对象里加 "elapsed_ms"
// （文本插入，原有键序与格式不动）；其余（Markdown / 纯文本回执）在末尾加一行。
// 只做字符串层面的事：不解析重建，不改变回执里任何原有字节。
func WithElapsed(out string, d time.Duration) string {
	ms := d.Milliseconds()
	if ms < MinElapsed.Milliseconds() || out == "" {
		return out
	}
	s := strings.TrimSpace(out)
	if strings.HasPrefix(s, "{") && strings.HasSuffix(s, "}") && json.Valid([]byte(s)) {
		if s == "{}" {
			return fmt.Sprintf(`{"elapsed_ms":%d}`, ms)
		}
		body := s[:len(s)-1]
		if strings.Contains(body, "\n") {
			return body + ",\n  \"elapsed_ms\": " + fmt.Sprint(ms) + "\n}"
		}
		return body + ",\"elapsed_ms\":" + fmt.Sprint(ms) + "}"
	}
	return strings.TrimRightFunc(out, unicode.IsSpace) + fmt.Sprintf("\n\n（耗时 %s）", humanDuration(d))
}

// humanDuration 毫秒级时长的人读写法：1.2 秒 / 34.5 秒 / 2 分 05 秒 / 123 毫秒。
func humanDuration(d time.Duration) string {
	ms := d.Milliseconds()
	switch {
	case ms < 1000:
		return fmt.Sprintf("%d 毫秒", ms)
	case ms < 60000:
		return fmt.Sprintf("%.1f 秒", float64(ms)/1000)
	default:
		return fmt.Sprintf("%d 分 %02d 秒", ms/60000, ms/1000%60)
	}
}
