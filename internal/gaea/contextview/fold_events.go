package contextview

// fold_events.go — 事件补全（对接上游 dsh-context ContextEventRecord 的
// agent / ask 两类事件、切换事件的两侧标签、逐命令程序名计数）。只从日志
// 已有的行推导；推不出的字段留空，不编造。

import (
	"encoding/json"
	"strings"

	"github.com/gaea/gaea/internal/gaea/agent/session"
)

// providerModelLabel 是模型切换事件两侧的显示标签：有模型 id 用模型 id，
// 否则用供应商实例名（两者都空返回空串）。
func providerModelLabel(provider, model string) string {
	if model != "" {
		return model
	}
	return provider
}

// applyAgentSpawn 把 task 委派派发记成 agent 事件（对齐上游「派生代理」
// 事件）：Name = 任务摘要（description，缺省取 prompt 开头）；按调用指定了
// 模型时 Detail 记模型 id。子代理引用此刻尚未分配，不写 Agent。
func (f *folding) applyAgentSpawn(e session.LogEntry, args string) {
	var a struct {
		Description string `json:"description"`
		Prompt      string `json:"prompt"`
		Model       string `json:"model"`
	}
	_ = json.Unmarshal([]byte(args), &a)
	name := strings.TrimSpace(a.Description)
	if name == "" {
		name = strings.TrimSpace(a.Prompt)
	}
	if name == "" {
		name = "task"
	}
	ev := ContextEvent{Kind: "agent", Seq: e.Seq, Name: briefOf(name, 80), Turn: f.turn, Step: f.step, Ts: e.Ts}
	if a.Model != "" {
		ev.Detail = a.Model
	}
	f.events = append(f.events, ev)
}

// applyAsk 把 ask_user 询问记成 ask 事件（对齐上游：题面 + 选项）。只记
// 请求侧（ask_request）；审批（approval_*）是闸门留痕不是模型发问，上游
// 事件面板没有对应类型，不记。
func (f *folding) applyAsk(e session.LogEntry) {
	var p struct {
		Questions []struct {
			Header  string `json:"header"`
			Prompt  string `json:"prompt"`
			Options []struct {
				Label string `json:"label"`
			} `json:"options"`
		} `json:"questions"`
	}
	if err := json.Unmarshal(e.Payload, &p); err != nil {
		return
	}
	ev := ContextEvent{Kind: "ask", Seq: e.Seq, Turn: f.turn, Step: f.step, Ts: e.Ts, Count: len(p.Questions)}
	if len(p.Questions) > 0 {
		q := p.Questions[0]
		name := strings.TrimSpace(q.Header)
		if name == "" {
			name = strings.TrimSpace(q.Prompt)
		}
		ev.Name = briefOf(name, 80)
		for _, o := range q.Options {
			if label := strings.TrimSpace(o.Label); label != "" {
				ev.Items = append(ev.Items, label)
			}
		}
	}
	f.events = append(f.events, ev)
}
