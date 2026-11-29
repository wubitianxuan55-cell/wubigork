package builtin

// aifeedback_context.go — 从会话历史里读「最近一次失败的工具 + 报错首行」。
//
// 失败的工具结果是一条 role=tool 的消息，正文是失败信封（tool.WrapFailure /
// MarshalEnvelope 的 JSON，ok=false），后面可能还接着循环守卫追加的纯文本。这里
// 只认信封：权限 / 计划模式的拦截是纯文本「blocked: …」，那是策略不是工具缺陷，
// 不算失败。

import (
	"encoding/json"
	"strings"

	"github.com/gaea/gaea/internal/gaea/provider"
)

// ToolFailure 是会话历史里最近一次工具失败。
type ToolFailure struct {
	Tool  string // 工具名
	Error string // 报错首行
	Count int    // 本轮里同一工具同一报错出现过的次数
}

// lastFailureScan 是往前最多看的工具消息条数（长会话里不必翻到底）。
const lastFailureScan = 60

// LastFailure 从会话历史（到本次调用为止）里读本轮最近一次工具失败。越过大段
// 真人消息之前的失败不算「最近」；系统插话（「[System note」/「[system」起头的
// user 角色消息，循环守卫的提示就是这种）不算边界。没有失败返回零值。
func LastFailure(msgs []provider.Message) ToolFailure {
	var out ToolFailure
	scanned := 0
	for i := len(msgs) - 1; i >= 0 && scanned < lastFailureScan; i-- {
		m := msgs[i]
		switch m.Role {
		case provider.RoleUser:
			if !systemNote(m.Content) {
				return out
			}
		case provider.RoleTool:
			scanned++
			toolName, errMsg, failed := failureOf(m)
			if !failed {
				continue
			}
			if out.Tool == "" {
				out.Tool, out.Error, out.Count = toolName, errMsg, 1
				continue
			}
			if toolName == out.Tool && errMsg == out.Error {
				out.Count++
			}
		}
	}
	return out
}

// failureOf 判断一条工具消息是不是失败信封；是则给出工具名与报错首行。
func failureOf(m provider.Message) (toolName, errMsg string, failed bool) {
	start := strings.IndexByte(m.Content, '{')
	if start < 0 {
		return "", "", false
	}
	var env struct {
		OK      *bool          `json:"ok"`
		Success *bool          `json:"success"`
		Code    string         `json:"code"`
		Error   string         `json:"error"`
		Message string         `json:"message"`
		Data    map[string]any `json:"data"`
	}
	if json.Unmarshal([]byte(m.Content[start:]), &env) != nil {
		// 信封后面还接着守卫文本时整串解析会失败：退一步只解第一个 JSON 值。
		dec := json.NewDecoder(strings.NewReader(m.Content[start:]))
		if dec.Decode(&env) != nil {
			return "", "", false
		}
	}
	if env.OK == nil || *env.OK {
		return "", "", false
	}
	toolName = m.Name
	if v, ok := env.Data["tool"].(string); ok && v != "" {
		toolName = v
	}
	errMsg = firstLine(env.Error)
	if errMsg == "" {
		errMsg = firstLine(env.Message)
	}
	if errMsg == "" {
		errMsg = env.Code
	}
	if toolName == "" || errMsg == "" {
		return "", "", false
	}
	return strings.ToLower(toolName), errMsg, true
}

// systemNote 报告一条 user 角色消息是不是系统插话。
func systemNote(content string) bool {
	c := strings.TrimSpace(content)
	return strings.HasPrefix(c, "[System note") || strings.HasPrefix(c, "[system")
}

func firstLine(s string) string {
	s = strings.TrimSpace(s)
	if i := strings.IndexByte(s, '\n'); i >= 0 {
		s = s[:i]
	}
	return s
}
