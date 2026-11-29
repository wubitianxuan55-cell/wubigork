package contextview

import (
	"encoding/json"
	"strings"

	"github.com/gaea/gaea/internal/gaea/agent/session"
)

// HeaderTool 是请求头里单个工具的轻量记录（只留名称与估算 token，schema 走
// NodeDetail 懒加载），对齐 dsh-context contextHeaders 投影的 HeaderTool。
type HeaderTool struct {
	Name   string `json:"name"`
	Tokens int64  `json:"tokens"`
	Plugin string `json:"plugin,omitempty"`
}

// HeaderRecord 是一次 request_header 的轻量档案：seq/time + system 与逐工具
// 估算 token。供上下文浏览器的「系统提示词 / 工具定义」两组按请求展开。
type HeaderRecord struct {
	Seq          int64        `json:"seq"`
	Time         int64        `json:"time"`
	SystemTokens int64        `json:"systemTokens,omitempty"`
	Tools        []HeaderTool `json:"tools"`
}

// ContextHeaders 是全部请求头的档案序列（按日志顺序，旧→新）。
type ContextHeaders struct {
	Headers []HeaderRecord `json:"headers"`
}

// EmptyContextHeaders 返回非 nil 空集合（前端按数组消费，旧后端曾把空切片
// 序列化成 null 导致浏览器组整块消失）。
func EmptyContextHeaders() ContextHeaders {
	return ContextHeaders{Headers: []HeaderRecord{}}
}

// HeadersFor 单次遍历日志，把每个 request_header 折叠成一条 HeaderRecord。
// 只做估算计数，不返回 schema 正文：正文仍走 NodeDetailFor 的 header 详情，
// 避免同一份大 schema 在列表接口里整包下发。
func HeadersFor(entries []session.LogEntry) ContextHeaders {
	out := EmptyContextHeaders()
	for _, e := range entries {
		if e.Kind != session.KindRequestHeader {
			continue
		}
		var p requestHeaderPayload
		if err := json.Unmarshal(e.Payload, &p); err != nil {
			continue
		}
		rec := HeaderRecord{
			Seq:          e.Seq,
			Time:         e.Ts,
			SystemTokens: estimateTokens(p.System),
			Tools:        []HeaderTool{},
		}
		for _, tool := range p.Tools {
			if strings.TrimSpace(tool.Name) == "" {
				continue
			}
			rec.Tools = append(rec.Tools, HeaderTool{
				Name:   tool.Name,
				Tokens: estimateTokens(tool.Name + tool.Schema),
				Plugin: tool.Source,
			})
		}
		out.Headers = append(out.Headers, rec)
	}
	return out
}
