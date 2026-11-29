package app

import (
	"context"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/ai"
	gaeaConfig "github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/mnemo"
	"github.com/gaea/gaea/internal/gaea/tool/builtin"
	"github.com/gaea/gaea/internal/whisper"
)

// whisper_memory_test.go — 聊天板块接新记忆系统（2026-11-29 记忆体系重建·包 2）。
//
// 覆盖四件事：两个接缝（前缀进 system、召回进本轮上下文）；角色 = 工作区、板块
// 互不可见；remember 在聊天里只提出便签、不落盘；普通对话的消息穿衣。

// resetChatMemoriesForTest 清掉进程级的聊天记忆登记（普通对话那份会在别的测试里
// 被懒建并常驻），测试结束不恢复。
func resetChatMemoriesForTest() {
	whisperSessionsMu.Lock()
	chatMemories = map[string]*chatMemory{}
	whisperSessionsMu.Unlock()
}

// isolatedChatMemStore 开一份隔离的记忆库并设成进程当前的记忆库（测试结束恢复）。
func isolatedChatMemStore(t *testing.T) *mnemo.Store {
	t.Helper()
	st := openTestMemStore(t)
	t.Cleanup(ResetMnemoStoreForTest)
	SetMnemoStoreForTest(st)
	return st
}

// forceMemoryEnabledForTest 把记忆总开关钉成开着：memoryEnabled() 读的是全局运行
// 时的配置，没有就落盘读沙箱里的配置——别的测试存过一份零值配置就把记忆关了。
func forceMemoryEnabledForTest(t *testing.T) {
	t.Helper()
	ga.mu.Lock()
	old := ga.cfg
	cfg := old
	ga.mu.Unlock()
	if cfg == nil {
		if c, err := gaeaLoadConfig(); err == nil {
			cfg = c
		}
	}
	if cfg == nil {
		cfg = &gaeaConfig.Config{}
	}
	cp := *cfg
	cp.Memory.Enabled = true
	ga.mu.Lock()
	ga.cfg = &cp
	ga.mu.Unlock()
	t.Cleanup(func() {
		ga.mu.Lock()
		ga.cfg = old
		ga.mu.Unlock()
	})
}

func openTestMemStore(t *testing.T) *mnemo.Store {
	t.Helper()
	st, err := mnemo.Open(mnemo.Options{Root: t.TempDir()})
	if err != nil {
		t.Fatalf("mnemo.Open: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })
	return st
}

// newTestChatMemory 等价于 getOrCreateOrch 里的 attachChatMemory，但不碰真实用户
// 目录与记忆总开关：在给定记忆库上给一个引擎实例造一份聊天记忆并登记。
func newTestChatMemory(t *testing.T, st *mnemo.Store, orch *whisper.Orchestrator) *chatMemory {
	t.Helper()
	se, err := st.Session(context.Background(), mnemo.SessionOptions{
		Scope: mnemo.Scope{
			Board:         mnemo.BoardChat,
			WorkspaceKey:  mnemo.NamedWorkspaceKey(orch.Preset.ID),
			WorkspaceName: orch.Preset.Label,
		},
	})
	if err != nil {
		t.Fatalf("chat memory session: %v", err)
	}
	cm := &chatMemory{
		se: se, key: orch.SessionID, persona: orch.Preset.ID, label: orch.Preset.Label,
		search: builtin.NewMemorySearch(se), remember: builtin.NewRemember(se),
	}
	// 与 attachChatMemory 同一步骤：接好两个接缝
	cm.orch = orch
	orch.MemoryPrefix = se.Prefix()
	orch.RecallMemory = cm.recall
	whisperSessionsMu.Lock()
	old, hadOld := chatMemories[orch.SessionID]
	chatMemories[orch.SessionID] = cm
	whisperSessionsMu.Unlock()
	t.Cleanup(func() {
		whisperSessionsMu.Lock()
		if hadOld {
			chatMemories[orch.SessionID] = old
		} else {
			delete(chatMemories, orch.SessionID)
		}
		whisperSessionsMu.Unlock()
	})
	return cm
}

func mustSaveChatMem(t *testing.T, cm *chatMemory, level string, e mnemo.Entry) mnemo.Entry {
	t.Helper()
	saved, err := cm.se.Save(context.Background(), level, e)
	if err != nil {
		t.Fatalf("save %q: %v", e.Name, err)
	}
	return saved
}

func visibleNames(t *testing.T, se *mnemo.Session) string {
	t.Helper()
	var names []string
	for _, e := range se.Visible() {
		names = append(names, e.Name)
	}
	return strings.Join(names, ",")
}

// TestChatMemory_SeamsInjectPrefixAndRecall 固化条目的正文进 system 稳定段；与本轮
// 输入相关的条目经召回进【本轮上下文】，名字记进回合追踪的注入清单；已完整进
// 前缀的固化条目不再重复召回。前缀在接上时冻结，面板改动后经 chatMemRefresh 重算
// 并推给引擎实例（进程级长存的实例不用等重启）。
func TestChatMemory_SeamsInjectPrefixAndRecall(t *testing.T) {
	st := openTestMemStore(t)
	preset := whisper.PersonalityPresets[0]
	orch := whisper.NewOrchestrator("whisper_"+preset.ID, preset)
	cm := newTestChatMemory(t, st, orch)

	mustSaveChatMem(t, cm, mnemo.LevelWorkspace, mnemo.Entry{
		Name: "语音要简短", Title: "语音回答要简短", Summary: "用户希望语音回答保持简短",
		Body: "用户希望语音回答保持简短，别超过三句。", Type: mnemo.TypeUser, Pinned: true,
	})
	mustSaveChatMem(t, cm, mnemo.LevelWorkspace, mnemo.Entry{
		Name: "咖啡加糖", Title: "喝咖啡要加糖", Summary: "用户早上喝咖啡要加糖",
		Body: "用户早上喝咖啡要加糖，不加奶。", Type: mnemo.TypeUser,
	})
	if orch.MemoryPrefix != "" {
		t.Fatalf("接上之后前缀应保持冻结，面板改动前不得变：%q", orch.MemoryPrefix)
	}
	chatMemRefresh()
	if !strings.Contains(orch.MemoryPrefix, "别超过三句") {
		t.Fatalf("面板改动后前缀应重算并推给引擎实例：%q", orch.MemoryPrefix)
	}
	orch.HistoryInMessages = true

	pre := orch.PreLLMTurn("我早上喝咖啡要加糖吗")

	if !strings.Contains(pre.SystemPrompt, "别超过三句") {
		t.Fatalf("固化条目正文应进 system 稳定段：\n%s", pre.SystemPrompt)
	}
	if !strings.Contains(pre.DynamicContext, "[MEM:咖啡加糖]") || !strings.Contains(pre.DynamicContext, "不加奶") {
		t.Fatalf("相关条目应经召回进本轮上下文：\n%s", pre.DynamicContext)
	}
	if strings.Contains(pre.DynamicContext, "[MEM:语音要简短]") {
		t.Fatalf("正文已完整进前缀的固化条目不应再召回一遍：\n%s", pre.DynamicContext)
	}
	if got := strings.Join(pre.Trace.L3.InjectedFactIDs, ","); got != "咖啡加糖" || pre.Trace.L3.FactsUsed != 1 {
		t.Fatalf("注入清单 = %q（%d 条），want 咖啡加糖", got, pre.Trace.L3.FactsUsed)
	}
}

// TestChatMemory_RoleIsWorkspaceAndBoardsIsolated 角色 = 工作区：角色自己的条目
// 只有它自己看得见，板块级条目全部角色可见，办公板块看不见聊天板块的任何条目。
func TestChatMemory_RoleIsWorkspaceAndBoardsIsolated(t *testing.T) {
	st := openTestMemStore(t)
	pA, pB := whisper.PersonalityPresets[0], whisper.PersonalityPresets[1]
	orchA := whisper.NewOrchestrator("whisper_"+pA.ID, pA)
	orchB := whisper.NewOrchestrator("whisper_"+pB.ID, pB)
	cmA := newTestChatMemory(t, st, orchA)
	cmB := newTestChatMemory(t, st, orchB)

	mustSaveChatMem(t, cmA, mnemo.LevelWorkspace, mnemo.Entry{
		Name: "A的咖啡", Title: "A 的咖啡口味", Summary: "用户在 A 这里说过喜欢拿铁",
		Body: "用户在 A 这里说过喜欢拿铁。", Type: mnemo.TypeUser,
	})
	mustSaveChatMem(t, cmA, mnemo.LevelBoard, mnemo.Entry{
		Name: "聊天通用称呼", Title: "聊天的通用称呼", Summary: "聊天里用户希望被叫「老王」",
		Body: "聊天里用户希望被叫「老王」。", Type: mnemo.TypeUser,
	})

	if got := visibleNames(t, cmA.se); got != "a的咖啡,聊天通用称呼" {
		t.Fatalf("角色 A 可见集 = %q（引用键不分大小写、落盘转小写），want a的咖啡,聊天通用称呼", got)
	}
	// 各会话自己刷新才看得到别的会话写的条目（面板改动走 chatMemRefresh）。
	chatMemRefresh()
	if got := visibleNames(t, cmB.se); got != "聊天通用称呼" {
		t.Fatalf("角色 B 可见集 = %q，want 只有板块级那条", got)
	}
	office, err := st.Session(context.Background(), mnemo.SessionOptions{Scope: mnemo.Scope{Board: mnemo.BoardOffice}})
	if err != nil {
		t.Fatalf("office session: %v", err)
	}
	if got := visibleNames(t, office); got != "" {
		t.Fatalf("办公板块不应看见聊天板块的条目，got %q", got)
	}

	// 归属目录清单：角色目录带着角色 id 与展示名；状态行按角色各一行。
	wss, err := st.Workspaces(mnemo.BoardChat)
	if err != nil {
		t.Fatalf("Workspaces: %v", err)
	}
	var sawA bool
	for _, w := range wss {
		if w.Path == pA.ID && w.Name == pA.Label && w.Key == mnemo.NamedWorkspaceKey(pA.ID) {
			sawA = true
		}
	}
	if !sawA {
		t.Fatalf("角色 A 的归属目录应带角色 id 与展示名： %+v", wss)
	}
	var rowA *MemBoardSessionView
	rows := chatMemorySessionsView()
	for i := range rows {
		if rows[i].WorkspacePath == pA.ID {
			rowA = &rows[i]
		}
	}
	if rowA == nil || rowA.Label != pA.Label || !rowA.Ready || rowA.WorkspaceKey != mnemo.NamedWorkspaceKey(pA.ID) {
		t.Fatalf("状态行应按角色给出： %+v", rowA)
	}
}

func memCall(name, args string) ai.ChatToolCall {
	return ai.ChatToolCall{ID: "call_mem", Function: ai.ChatToolFunction{Name: name, Arguments: args}}
}

// TestChatMemory_RememberProposesNoteWithoutWriting remember 在聊天里不落盘：参数
// 变成一张预填便签挂到本轮结果上，记忆库里零写入；每轮至多一条；删除与缺参
// 都如实回给模型；memory_search 直接查。
func TestChatMemory_RememberProposesNoteWithoutWriting(t *testing.T) {
	st := openTestMemStore(t)
	preset := whisper.PersonalityPresets[0]
	orch := whisper.NewOrchestrator("whisper_"+preset.ID, preset)
	cm := newTestChatMemory(t, st, orch)
	a := &App{}
	ctx := context.Background()
	res := toolLoopResult{MemoryRequests: []chatMemoryRequest{}}

	args := `{"name":"coffee-sugar","title":"咖啡加糖","description":"用户早上喝咖啡要加糖","body":"用户早上喝咖啡要加糖，不加奶。","type":"user"}`
	out := a.executeChatMemoryCall(ctx, cm, memCall("remember", args), &res.MemoryRequests)
	if !strings.Contains(out, "便签") {
		t.Fatalf("remember 应回「已交给用户确认」：%q", out)
	}
	if len(res.MemoryRequests) != 1 {
		t.Fatalf("应提出 1 条便签，got %d", len(res.MemoryRequests))
	}
	req := res.MemoryRequests[0]
	if req.Entry.Source != mnemo.BoardChat || req.Entry.Origin != mnemo.OriginAgent ||
		req.Entry.Workspace != preset.ID || req.Entry.WorkspaceName != preset.Label ||
		!strings.Contains(req.Entry.Body, "不加奶") || req.ID == "" || req.Subject == "" {
		t.Fatalf("便签内容不符： %+v", req)
	}
	// user 类默认落板块级（与办公 / 文学的 remember 同一规则）
	if req.Entry.Level != memLevelBoard || req.Entry.Dir != "" {
		t.Fatalf("user 类新条目默认落板块级： level=%q dir=%q", req.Entry.Level, req.Entry.Dir)
	}
	if es, err := st.List(mnemo.Filter{Board: mnemo.BoardChat}); err != nil || len(es) != 0 {
		t.Fatalf("remember 不得落盘： entries=%d err=%v", len(es), err)
	}

	out = a.executeChatMemoryCall(ctx, cm, memCall("remember", args), &res.MemoryRequests)
	if !strings.Contains(out, "已经提出过") || len(res.MemoryRequests) != 1 {
		t.Fatalf("每轮至多一条便签： out=%q n=%d", out, len(res.MemoryRequests))
	}
	out = a.executeChatMemoryCall(ctx, cm, memCall("remember", `{"action":"forget","name":"coffee-sugar"}`), &res.MemoryRequests)
	if !strings.Contains(out, "记忆面板") {
		t.Fatalf("删除应指回面板：%q", out)
	}
	out = a.executeChatMemoryCall(ctx, cm, memCall("remember", `{"body":"只有正文"}`), &res.MemoryRequests)
	if !strings.Contains(out, "没有提出") || !strings.Contains(out, "description") {
		t.Fatalf("缺参应把原因回给模型：%q", out)
	}

	mustSaveChatMem(t, cm, mnemo.LevelWorkspace, mnemo.Entry{
		Name: "coffee-sugar", Title: "咖啡加糖", Summary: "用户早上喝咖啡要加糖",
		Body: "用户早上喝咖啡要加糖，不加奶。", Type: mnemo.TypeUser,
	})
	res2 := toolLoopResult{MemoryRequests: []chatMemoryRequest{}}
	out = a.executeChatMemoryCall(ctx, cm, memCall("memory_search", `{"query":"咖啡"}`), &res2.MemoryRequests)
	if !strings.Contains(out, "coffee-sugar") || len(res2.MemoryRequests) != 0 {
		t.Fatalf("memory_search 应返回命中： %q", out)
	}
}

// TestVoiceV2LongTermContextReadsChatMemory 语音里无人格预推进的会话读的是同一份
// 聊天记忆（固化前缀 + 本轮召回）；普通对话不注入。
func TestVoiceV2LongTermContextReadsChatMemory(t *testing.T) {
	// 语音路径经 chatMemoryOf 取会话，它会核对会话绑的库是不是当前这个、总开关
	// 开没开：测试库开出来就设成进程当前的记忆库，开关也钉成开着，缓存的那份
	// 才不会被当成过期重开。
	st := isolatedChatMemStore(t)
	forceMemoryEnabledForTest(t)
	preset := whisper.PersonalityPresets[0]
	const sessionID = "whisper_voice_gateway_test"
	orch := whisper.NewOrchestrator(sessionID, preset)
	whisperSessionsMu.Lock()
	old, hadOld := whisperSessions[sessionID]
	whisperSessions[sessionID] = orch
	whisperSessionsMu.Unlock()
	t.Cleanup(func() {
		whisperSessionsMu.Lock()
		if hadOld {
			whisperSessions[sessionID] = old
		} else {
			delete(whisperSessions, sessionID)
		}
		whisperSessionsMu.Unlock()
	})
	cm := newTestChatMemory(t, st, orch)
	mustSaveChatMem(t, cm, mnemo.LevelWorkspace, mnemo.Entry{
		Name: "语音要简短", Title: "语音回答要简短", Summary: "用户希望语音回答保持简短",
		Body: "用户希望语音回答保持简短。", Type: mnemo.TypeUser, Pinned: true,
	})
	chatMemRefresh()

	// whisperState.app 是跨域调用的反向引用（生产里 App 构造时接好）；chatMemoryOf
	// 靠它取当前记忆库，测试里要接上。
	ws := &whisperState{core: &core{}}
	app := &App{whisperState: ws}
	ws.app = app
	a := &mediaState{core: &core{}, app: app}
	a.setVoicePersonality("voice_gateway_test")
	memory := a.voiceV2LongTermContext("今天想听点轻松的")
	if !strings.Contains(memory, "长期记忆") || !strings.Contains(memory, "保持简短") {
		t.Fatalf("未注入该角色的长期记忆: %q", memory)
	}
	a.setVoicePersonality("plain")
	if got := a.voiceV2LongTermContext("你好"); got != "" {
		t.Fatalf("plain 模式不应注入: %q", got)
	}
}

// TestDressPlainChatMessages 普通对话的消息穿衣：前缀拼在首条 system 后、召回块接在
// 末条 user 后；入参切片不被改写；没装配记忆时原样返回。
func TestDressPlainChatMessages(t *testing.T) {
	msgs := []ai.ChatMessage{
		{Role: "system", Content: "系统提示词"},
		{Role: "user", Content: "第一问"},
		{Role: "assistant", Content: "第一答"},
		{Role: "user", Content: "我早上喝咖啡要加糖吗"},
	}
	if got := dressPlainChatMessages(msgs, nil); len(got) != 4 || got[0].Content != "系统提示词" || got[3].Content != "我早上喝咖啡要加糖吗" {
		t.Fatalf("没装配记忆应原样返回：%+v", got)
	}

	st := openTestMemStore(t)
	preset := whisper.PersonalityPresets[0]
	orch := whisper.NewOrchestrator("whisper_"+preset.ID, preset)
	cm := newTestChatMemory(t, st, orch)
	mustSaveChatMem(t, cm, mnemo.LevelWorkspace, mnemo.Entry{
		Name: "语音要简短", Title: "语音回答要简短", Summary: "用户希望回答保持简短",
		Body: "用户希望回答保持简短，别超过三句。", Type: mnemo.TypeUser, Pinned: true,
	})
	mustSaveChatMem(t, cm, mnemo.LevelWorkspace, mnemo.Entry{
		Name: "咖啡加糖", Title: "喝咖啡要加糖", Summary: "用户早上喝咖啡要加糖",
		Body: "用户早上喝咖啡要加糖，不加奶。", Type: mnemo.TypeUser,
	})
	chatMemRefresh()

	got := dressPlainChatMessages(msgs, cm)
	if !strings.HasPrefix(got[0].Content, "系统提示词\n\n") || !strings.Contains(got[0].Content, "别超过三句") {
		t.Fatalf("固化前缀应拼在首条 system 后：%q", got[0].Content)
	}
	if !strings.HasPrefix(got[3].Content, "我早上喝咖啡要加糖吗\n\n") || !strings.Contains(got[3].Content, "[MEM:咖啡加糖]") {
		t.Fatalf("召回块应接在末条 user 后：%q", got[3].Content)
	}
	if got[1].Content != "第一问" || got[2].Content != "第一答" {
		t.Fatalf("历史消息不得改写：%+v", got)
	}
	if msgs[0].Content != "系统提示词" || msgs[3].Content != "我早上喝咖啡要加糖吗" {
		t.Fatalf("入参切片不得被改写：%+v", msgs)
	}
}
