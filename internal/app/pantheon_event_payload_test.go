package app

import (
	"encoding/json"
	"testing"

	"github.com/gaea/gaea/internal/pantheon"
)

// SSE 事件面契约（W3 FE8-02）：载荷 = pantheon.Event 的 json tag 单源，不许
// 再手抄键集合。曾手抄 17 键漏掉 CallRef 与 didKeys——前端按 attemptId 做的
// 尝试级直播封口在生产里拿到恒 undefined，封口退化成「席位:轮次」键。
// round 仍必须到场（非零时）：前端按「席位:轮次」去重直播残影与定稿
// （2026-10-31 实弹「上面一条下面一条」根因）。
func TestPantheonEventPayloadContract(t *testing.T) {
	event := pantheon.Event{
		Seq: -7, SessionID: "pan_x", Phase: "discussion", Round: 2,
		AgentID: "gaea", Kind: pantheon.EventAgentDelta, Text: "增量", At: 123,
		CallRef: pantheon.CallRef{
			CallID:         "call_1",
			AttemptID:      "att_1",
			RetryOfAttempt: "att_0",
			Attempt:        2,
			PromptSha256:   "abc123",
			PromptRunes:    42,
		},
		DIDKeys: []string{"k1"},
	}
	raw, err := json.Marshal(pantheonEventPayload(event))
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	var got map[string]any
	if err := json.Unmarshal(raw, &got); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	// 非零必达键：基础面 + CallRef 四件 + 输入锚 + didKeys + round。
	for _, key := range []string{
		"seq", "sessionId", "phase", "round", "agentId", "kind", "at",
		"callId", "attemptId", "retryOfAttempt", "attempt",
		"promptSha256", "promptRunes", "didKeys",
	} {
		if _, ok := got[key]; !ok {
			t.Errorf("SSE 事件面缺 %q（契约=结构体 json tag，漏键=前端对应逻辑退化为死值）", key)
		}
	}
	if got["round"].(float64) != 2 {
		t.Fatalf("round 应为 2: %+v", got["round"])
	}
	if got["attemptId"].(string) != "att_1" {
		t.Fatalf("attemptId 应为 att_1: %+v", got["attemptId"])
	}

	// 零值面：round/agentId 等 omitempty 键缺省是允许的（前端 `|| 0` / 存在性
	// 判断消费），但基础键仍必须在。
	raw0, err := json.Marshal(pantheonEventPayload(pantheon.Event{Seq: 1, SessionID: "pan_y", Phase: "opening", Kind: pantheon.EventPhase, At: 9}))
	if err != nil {
		t.Fatalf("marshal zero: %v", err)
	}
	var got0 map[string]any
	if err := json.Unmarshal(raw0, &got0); err != nil {
		t.Fatalf("unmarshal zero: %v", err)
	}
	for _, key := range []string{"seq", "sessionId", "phase", "kind", "at"} {
		if _, ok := got0[key]; !ok {
			t.Errorf("零值事件缺基础键 %q", key)
		}
	}
	if _, ok := got0["round"]; ok {
		t.Errorf("round=0 应随 omitempty 缺省（前端 `|| 0` 兜底），不应出键")
	}
}
