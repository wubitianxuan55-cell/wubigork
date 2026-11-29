package app

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/gaea/gaea/internal/gaea/mnemo"
)

// chat_memory_stream_test.go — 聊天流式直通路径上的记忆工具续写（2026-11-29 记忆
// 体系重建·包 2）。
//
// 联网关着时聊天走流式直通：正文边收边发，不能因为带了记忆工具就退回「整轮
// 缓冲、最后一起蹦出」的工具循环。记忆工具的调用在流末才处理：执行后把结果接上
// 再流一轮，正文续在同一个回复上。下面的用例走与桌面聊天界面同一条路
// （ChatStreamPlain，search=false）。

// seedPlainChatMemory 把记忆库换成一份隔离的（没有向量 / 精排后端，检索只走字面
// 臂，结果确定），再往普通对话的记忆会话写一条记忆，供 memory_search 命中。
//
// 不能用进程级那个库：它由本进程里第一个碰到记忆的测试建起来，向量 / 精排地址
// 是那个测试的假服务器——假的后端会给出乱七八糟的分数，把字面命中的条目筛掉。
func seedPlainChatMemory(t *testing.T, a *App) *chatMemory {
	t.Helper()
	isolatedChatMemStore(t)
	forceMemoryEnabledForTest(t)
	cm := a.plainChatMemory()
	if cm == nil {
		t.Fatal("记忆总开关已强制打开、记忆库已注入，普通对话的记忆会话不应为空")
	}
	if _, err := cm.se.Save(context.Background(), mnemo.LevelWorkspace, mnemo.Entry{
		Name: "coffee-sugar", Title: "咖啡加糖", Summary: "用户早上喝咖啡要加糖",
		Body: "用户早上喝咖啡要加糖，不加奶。", Type: mnemo.TypeUser,
	}); err != nil {
		t.Fatalf("seed: %v", err)
	}
	t.Cleanup(func() {
		_, _ = cm.se.Archive("coffee-sugar")
	})
	return cm
}

// chatOnlyHandler 只把对话请求（请求体带 messages）交给 chat；记忆检索的向量请求也
// 打到同一个假服务器（引擎地址就是它），一律 504——向量臂不可用，检索退到字面臂。
func chatOnlyHandler(chat http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		if !strings.Contains(string(body), "\"messages\"") {
			http.Error(w, "not a chat request", http.StatusGatewayTimeout)
			return
		}
		r.Body = io.NopCloser(strings.NewReader(string(body)))
		chat(w, r)
	}
}

func streamEventTypes(events []map[string]interface{}) (deltas, statuses int, done map[string]interface{}) {
	for _, ev := range events {
		switch ev["type"] {
		case "delta":
			deltas++
		case "status":
			statuses++
		case "done":
			done = ev
		}
	}
	return
}

func mustListChatEntries(t *testing.T, cm *chatMemory) []mnemo.Entry {
	t.Helper()
	es, err := cm.se.Store().List(mnemo.Filter{Board: mnemo.BoardChat})
	if err != nil {
		t.Fatalf("list chat entries: %v", err)
	}
	return es
}

// TestChatStreamPlain_MemoryToolCallContinuesWithoutLosingStreaming 第一轮流末带回
// memory_search → 执行 → 第二轮续写；全程走流式直通（没有工具循环的 status 帧），
// 最后一帧带空的 memory_requests。
func TestChatStreamPlain_MemoryToolContinuesWithoutLosingStreaming(t *testing.T) {
	var round atomic.Int64
	var sawToolResult atomic.Bool
	var toolBody atomic.Value // 带回工具结果的那次请求体（断言失败时打印出来定位）
	handler := chatOnlyHandler(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		round.Add(1)
		// 按请求内容分流而不是按次数：没带工具结果的请求 = 首轮，回一次工具调用；
		// 带回了工具结果的 = 续写轮，交付正文。重试 / 预检都打不乱它。
		if i := strings.Index(string(body), `"role":"tool"`); i >= 0 {
			tail := string(body)[i:]
			if len(tail) > 700 {
				tail = tail[:700]
			}
			toolBody.Store(tail)
			sawToolResult.Store(strings.Contains(string(body), "咖啡加糖"))
			sseReply(w, "你早上喝咖啡要加糖，不加奶。")
			return
		}
		sseToolCallReply(w, "call_mem", "memory_search", `"{\"query\":\"咖啡\"}"`)
	}))
	a := newChatServiceTestAppWithHandler(t, handler)
	seedPlainChatMemory(t, a)

	topic, err := a.ChatTopicCreate("记忆续写", "plain")
	if err != nil {
		t.Fatalf("ChatTopicCreate: %v", err)
	}
	fixed := "chat_mem_stream_" + strings.ReplaceAll(t.Name(), "/", "_")
	origRunID := newChatStreamRunID
	newChatStreamRunID = func() string { return fixed }
	t.Cleanup(func() { newChatStreamRunID = origRunID })

	events := captureStreamEvents(t, a, "chat-stream:"+fixed, func() {
		if _, err := a.ChatStreamPlain(topic.ID, "我早上喝咖啡要注意什么", false, false, false); err != nil {
			t.Errorf("ChatStreamPlain: %v", err)
		}
	})
	if round.Load() < 2 {
		t.Fatalf("应至少流两轮（工具调用 + 续写），got %d 轮", round.Load())
	}
	if !sawToolResult.Load() {
		got, _ := toolBody.Load().(string)
		t.Fatalf("续写轮的请求应带上 memory_search 的结果；带回工具结果的请求体尾部：%s", got)
	}
	deltas, statuses, done := streamEventTypes(events)
	if deltas == 0 || statuses != 0 {
		t.Fatalf("应走流式直通：delta 帧 %d（要 >0）、status 帧 %d（要 0，工具循环才有）", deltas, statuses)
	}
	if done == nil || done["reply"] != "你早上喝咖啡要加糖，不加奶。" {
		t.Fatalf("终帧不对：%+v", done)
	}
	if raw := done["memory_requests"]; raw == nil || len(raw.([]interface{})) != 0 {
		t.Fatalf("没有提出记忆时 memory_requests 应为空数组：%v (%T)", done["memory_requests"], done["memory_requests"])
	}
	msgs, err := a.ChatMessagesList(topic.ID)
	if err != nil || len(msgs) != 2 || msgs[1].Content != "你早上喝咖啡要加糖，不加奶。" {
		t.Fatalf("落库不符：n=%d err=%v", len(msgs), err)
	}
}

// TestChatStreamPlain_RememberRequestRidesTheDoneFrame 模型经 remember 提出记忆：流末
// 处理成一张预填便签随终帧下发并落进消息 extra，记忆库零写入；回复正文照常续写。
func TestChatStreamPlain_RememberRequestRidesTheDoneFrame(t *testing.T) {
	var round atomic.Int64
	handler := chatOnlyHandler(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		round.Add(1)
		if strings.Contains(string(body), `"role":"tool"`) {
			sseReply(w, "好，我记下了——等你确认。")
			return
		}
		sseToolCallReply(w, "call_rem", "remember",
			`"{\"name\":\"coffee-no-milk\",\"title\":\"咖啡不加奶\",\"description\":\"用户喝咖啡不加奶\",\"body\":\"用户喝咖啡不加奶。\",\"type\":\"user\"}"`)
	}))
	a := newChatServiceTestAppWithHandler(t, handler)
	cm := seedPlainChatMemory(t, a)

	topic, err := a.ChatTopicCreate("记忆便签", "plain")
	if err != nil {
		t.Fatalf("ChatTopicCreate: %v", err)
	}
	fixed := "chat_mem_note_" + strings.ReplaceAll(t.Name(), "/", "_")
	origRunID := newChatStreamRunID
	newChatStreamRunID = func() string { return fixed }
	t.Cleanup(func() { newChatStreamRunID = origRunID })

	events := captureStreamEvents(t, a, "chat-stream:"+fixed, func() {
		if _, err := a.ChatStreamPlain(topic.ID, "我喝咖啡从不加奶，记一下", false, false, false); err != nil {
			t.Errorf("ChatStreamPlain: %v", err)
		}
	})
	_, _, done := streamEventTypes(events)
	if done == nil {
		t.Fatal("没有终帧")
	}
	// 事件经 JSON 往返，终帧里是通用的 map / 列表；按线格式还原后再断言。
	var reqs []chatMemoryRequest
	if raw, ok := done["memory_requests"]; ok {
		b, _ := json.Marshal(raw)
		if err := json.Unmarshal(b, &reqs); err != nil {
			t.Fatalf("memory_requests 线格式不对：%v (%v)", err, raw)
		}
	}
	if len(reqs) != 1 || reqs[0].Entry.Body != "用户喝咖啡不加奶。" || reqs[0].Entry.Origin != mnemo.OriginAgent {
		t.Fatalf("终帧应带一张预填便签：%+v", reqs)
	}
	for _, e := range mustListChatEntries(t, cm) {
		if e.Name == "coffee-no-milk" {
			t.Fatalf("remember 不得落盘，却找到了 %+v", e)
		}
	}
	msgs, err := a.ChatMessagesList(topic.ID)
	if err != nil || len(msgs) != 2 {
		t.Fatalf("落库不符：n=%d err=%v", len(msgs), err)
	}
	if !strings.Contains(msgs[1].Extra, "coffee-no-milk") {
		t.Fatalf("便签应随消息 extra 落库（重开话题还在）：%s", msgs[1].Extra)
	}
}
