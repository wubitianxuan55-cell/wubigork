package app

import (
	"bytes"
	"encoding/json"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/gaea/gaea/internal/gaea/tool"
)

// gaea 工具词表 → 官方 dsh-better-sidebar 词表的翻译层。
//
// 官方产物有两处界面按它自己的工具名与参数键折叠：侧聊转录（sidechat-transcript.ts
// 只给 bash / edit / write / read / grep / glob / web_search / web_fetch 画结构
// 卡片）与「变更」页签的本轮透镜（changes/ops.ts 只认 read·view·see / write·create
// / edit·str_replace…）。gaea 的 read_file / write_file / edit_file 原样送过去会被
// 当成「不碰文件的工具」整体忽略，所以宿主在出口处把名字、参数键与结果信封译过去。
// 没有对应物的工具名原样保留——官方界面按通用行画。

// dshToolName 把 gaea 工具名译成官方词表里的对应物；没有对应物的原样返回。
// 文学板块的章节 / 定稿 / 候选 / 角色读写是对工作区文本文件的整篇读写，语义与
// read / write 一致，一并归入。
func dshToolName(name string) string {
	switch name {
	case "read_file", "wenxue_chapter_read", "wenxue_final_read", "wenxue_character_read":
		return "read"
	case "write_file", "wenxue_chapter_write", "wenxue_final_write",
		"wenxue_candidate_write", "wenxue_character_write":
		return "write"
	case "edit_file":
		return "edit"
	default:
		return name
	}
}

// dshFileOp 报告一个 gaea 工具在本轮透镜里算哪类文件操作（read / write / edit）。
// 办公文档的写入（docx_apply 等）是二进制修订，官方透镜的 write / edit 行要画
// 文本 diff，没有诚实的画法，不归入。
func dshFileOp(name string) (string, bool) {
	switch dshToolName(name) {
	case "read", "write", "edit":
		return dshToolName(name), true
	}
	return "", false
}

// dshToolArgs 把文件工具的 path 键改成官方的 file_path，其余参数原样保留。
// 参数不是 JSON 对象（模型吐出的坏参数）就原样返回，官方界面按裸文本兜底。
func dshToolArgs(dshName, args string) string {
	switch dshName {
	case "read", "write", "edit":
	default:
		return args
	}
	var parsed map[string]json.RawMessage
	if json.Unmarshal([]byte(args), &parsed) != nil || parsed == nil {
		return args
	}
	path, hasPath := parsed["path"]
	if !hasPath {
		return args
	}
	delete(parsed, "path")
	if _, exists := parsed["file_path"]; !exists {
		parsed["file_path"] = path
	}
	var out bytes.Buffer
	encoder := json.NewEncoder(&out)
	encoder.SetEscapeHTML(false)
	if encoder.Encode(parsed) != nil {
		return args
	}
	return strings.TrimRight(out.String(), "\n")
}

// dshToolResult 是一次工具调用在官方转录里的呈现。
type dshToolResult struct {
	Text    string
	IsError bool
	// Meta 是官方结构卡片的依据（edit 的落地 diff、read 的行窗口）；没有就为 nil，
	// 官方界面按通用文本行画。
	Meta map[string]any
}

// dshFailureDetailLimit 是失败行里工具自身输出（信封 data.detail）的保留上限。
const dshFailureDetailLimit = 8 << 10

// translateToolResult 把会话里存的一条工具结果译成官方 tool/result 的正文。
//
// gaea 会话里的工具结果一律是信封 JSON：成功是 {ok:true, data:{tool, result}}，
// 失败是 {ok:false, code, error, data:{detail[, exit_code]}}；更早的记录是带
// error: / blocked: 前缀的裸文本。官方转录要的是结果的纯文本与 isError 标志。
func translateToolResult(dshName, args, content string) dshToolResult {
	trimmed := strings.TrimSpace(content)
	if env, ok := tool.ParseEnvelope(trimmed); ok && (env.OK || env.Code != "") {
		data, _ := env.Data.(map[string]any)
		if env.OK {
			text := ""
			if result, isText := data["result"].(string); isText {
				text = result
			}
			if text == "" {
				text = env.Message
			}
			if text == "" && env.Data != nil {
				text = compactJSONForDisplay(env.Data)
			}
			return dshToolResult{Text: text, Meta: dshResultMeta(dshName, args, text)}
		}
		// bash 非零退出：进程跑完了，不是工具故障——按官方 bash 工具的口径把退出码
		// 接在输出尾（`[exit code: N]`），终端卡片据此画退出码角标而不是整行标红。
		// 超时 / 被取消没有退出码，照旧是失败行。
		if dshName == "bash" {
			if code, isNumber := data["exit_code"].(float64); isNumber && code >= 0 {
				detail := strings.TrimRight(stringOf(data["detail"]), "\n")
				if detail == "" {
					detail = env.Error
				}
				return dshToolResult{Text: detail + "\n[exit code: " + strconv.Itoa(int(code)) + "]"}
			}
		}
		text := env.Error
		if text == "" {
			text = env.Code
		}
		if detail := strings.TrimSpace(stringOf(data["detail"])); detail != "" && detail != text {
			text = strings.TrimSpace(text + "\n\n" + cutRunes(detail, dshFailureDetailLimit))
		}
		return dshToolResult{Text: text, IsError: true}
	}
	for _, prefix := range []string{"blocked:", "precheck blocked:", "error:", "suppressed:", "tool panic:"} {
		if strings.HasPrefix(trimmed, prefix) {
			return dshToolResult{Text: trimmed, IsError: true}
		}
	}
	return dshToolResult{Text: trimmed}
}

// dshResultMeta 给得出结构卡片的结果补官方 meta：edit 带落地 diff，read 带行窗口。
// write 的卡片取自调用参数（官方 write 的落地 diff 要旧全文，gaea 结果里没有）。
func dshResultMeta(dshName, args, text string) map[string]any {
	switch dshName {
	case "edit":
		var parsed struct {
			FilePath  string `json:"file_path"`
			OldString string `json:"old_string"`
			NewString string `json:"new_string"`
		}
		if json.Unmarshal([]byte(args), &parsed) != nil || parsed.FilePath == "" {
			return nil
		}
		var oldText any
		if parsed.OldString != "" {
			oldText = parsed.OldString
		}
		return map[string]any{"diffs": []map[string]any{{
			"path": parsed.FilePath, "oldText": oldText, "newText": parsed.NewString,
		}}}
	case "read":
		return dshReadMeta(args, text)
	}
	return nil
}

// dshReadMeta 把 read_file 的带行号输出（`   42→正文`）还原成官方 read 卡片的行
// 窗口 meta。只在输出开头起连续是「行号→正文」时成立；原始文本模式、空文件提示、
// 从头就不是行号的（压缩 / 截断）结果不出卡片，通用行照样能读。官方要求行号
// 1 起、严格递增且不超过 totalLines——这里 totalLines 取窗口的最后一行。
func dshReadMeta(args, text string) map[string]any {
	var parsed struct {
		FilePath string `json:"file_path"`
	}
	if json.Unmarshal([]byte(args), &parsed) != nil || parsed.FilePath == "" {
		return nil
	}
	lines := []map[string]any{}
	previous := int64(0)
	for _, raw := range strings.Split(strings.TrimRight(text, "\n"), "\n") {
		number, body, ok := splitNumberedLine(raw)
		if !ok || number <= previous {
			break
		}
		lines = append(lines, map[string]any{"number": number, "text": body})
		previous = number
	}
	if len(lines) == 0 {
		return nil
	}
	return map[string]any{
		"path": parsed.FilePath, "offset": lines[0]["number"], "lines": lines, "totalLines": previous,
	}
}

// splitNumberedLine 拆一行 read_file 输出：前导空白 + 十进制行号 + `→` + 正文。
func splitNumberedLine(raw string) (int64, string, bool) {
	arrow := strings.Index(raw, "→")
	if arrow <= 0 {
		return 0, "", false
	}
	digits := strings.TrimSpace(raw[:arrow])
	number, err := strconv.ParseInt(digits, 10, 64)
	if err != nil || number < 1 || number > 1<<53 {
		return 0, "", false
	}
	return number, raw[arrow+len("→"):], true
}

func stringOf(value any) string {
	text, _ := value.(string)
	return text
}

// compactJSONForDisplay 把结构化结果压成一行 JSON（没有正文可取时的兜底）。
func compactJSONForDisplay(value any) string {
	var out bytes.Buffer
	encoder := json.NewEncoder(&out)
	encoder.SetEscapeHTML(false)
	if encoder.Encode(value) != nil {
		return ""
	}
	return strings.TrimRight(out.String(), "\n")
}

// cutRunes 按字符（不是字节）截断并补省略号。
func cutRunes(text string, limit int) string {
	if len(text) <= limit {
		return text
	}
	cut := text[:limit]
	for !utf8.ValidString(cut) {
		cut = cut[:len(cut)-1]
	}
	return cut + "…"
}
