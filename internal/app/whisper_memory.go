package app

// whisper_memory.go — 聊天板块的长期记忆接线（2026-11-29 记忆体系重建·包 2）。
//
// 聊天与办公 / 文学 / 绘梦共用 mnemo：板块 chat，角色 = 工作区（普通对话 plain
// 与每个角色各一份；板块级条目全部角色可见，跨板块没有查询入口）。每个聊天引擎
// 实例（一个角色一个）持一个记忆会话，经 Orchestrator 的两个接缝使用：
//
//	MemoryPrefix  固化条目正文 + 索引，实例建成后注入一次，进 system 稳定段；
//	RecallMemory  每轮按本轮输入召回，进【本轮上下文】。
//
// 普通对话（不经引擎实例的那条路）自己持一份 plain 的会话：前缀拼在系统提示词
// 后，召回块接在本轮用户消息后。
//
// 写入只有两条路：面板手写；模型经 remember 提出 → 预填便签（Remember.Draft，
// 不落盘），用户存下才写入。聊天没有硬确认闸，所以 remember 在聊天里永远不
// 直接执行。引擎实例是进程级缓存的：会话中途改的记忆只进尾部召回，固化条目
// 的变化下次启动才并入前缀。
//
// 微信与语音通道不暴露记忆工具——它们没有确认面。

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"sync/atomic"
	"time"

	"github.com/gaea/gaea/internal/ai"
	"github.com/gaea/gaea/internal/gaea/mnemo"
	"github.com/gaea/gaea/internal/gaea/tool/builtin"
	"github.com/gaea/gaea/internal/whisper"
)

const (
	chatMemPersonaPlain = "plain"
	chatMemLabelPlain   = "普通对话"
	// chatMemOpenTimeout 是开会话的时限：开会话时会补算缺失的向量，本地引擎
	// 冷启动要几秒，不能让首条消息无限等；超时后只走字面臂。
	chatMemOpenTimeout = 8 * time.Second
	// chatMemRecallTimeout 是单轮召回的时限。
	chatMemRecallTimeout = 3 * time.Second
)

// chatMemory 是一个聊天会话手里的长期记忆：mnemo 会话与两个工具。
type chatMemory struct {
	se       *mnemo.Session
	key      string                // 会话键（来源会话 id 记进条目）
	persona  string                // 角色键（面板按它认「本角色」的工作区）
	label    string                // 展示名（_workspace.json 里记的就是它）
	orch     *whisper.Orchestrator // 绑定的引擎实例；普通对话那份为 nil
	search   *builtin.MemorySearch
	remember *builtin.Remember
}

// chatMemories 按会话键登记每个聊天会话的记忆：引擎实例用 orch.SessionID
// （whisper_<角色>），普通对话用 plain。与 whisperSessions 同一把锁。
var chatMemories = map[string]*chatMemory{}

var chatMemSeq atomic.Uint64

// openChatMemory 为一个角色打开记忆会话并造出两个工具。记忆库没装配、总开关
// 关闭或会话打不开时返回 nil——调用方按「没装配记忆」继续，不报错给用户。
func (a *whisperState) openChatMemory(key, persona, label string) *chatMemory {
	if a == nil || a.app == nil || !memoryEnabled() {
		return nil
	}
	st := a.app.memoryStore()
	if st == nil {
		return nil
	}
	persona = strings.TrimSpace(persona)
	if persona == "" {
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), chatMemOpenTimeout)
	defer cancel()
	se, err := st.Session(ctx, mnemo.SessionOptions{
		Scope: mnemo.Scope{
			Board:         mnemo.BoardChat,
			WorkspaceKey:  mnemo.NamedWorkspaceKey(persona),
			WorkspaceName: strings.TrimSpace(label),
		},
	})
	if err != nil {
		slog.Warn("[whisper] 聊天记忆会话装配失败，本会话不带记忆", "persona", persona, "error", err)
		return nil
	}
	return &chatMemory{
		se:       se,
		key:      key,
		persona:  persona,
		label:    strings.TrimSpace(label),
		search:   builtin.NewMemorySearch(se),
		remember: builtin.NewRemember(se),
	}
}

// attachChatMemory 在引擎实例发布前给它接上长期记忆。返回值由调用方随实例一起
// 登记（chatMemories[orch.SessionID]）。已发布的实例也会经这里重新接（库重开、
// 开关切换之后），所以两个接缝在回合锁内写——PreLLMTurn 读它们时持同一把锁。
func (a *whisperState) attachChatMemory(orch *whisper.Orchestrator) *chatMemory {
	if orch == nil {
		return nil
	}
	cm := a.openChatMemory(orch.SessionID, orch.Preset.ID, orch.Preset.Label)
	if cm == nil {
		return nil
	}
	cm.orch = orch
	orch.LockTurn()
	orch.MemoryPrefix = cm.se.Prefix()
	orch.RecallMemory = cm.recall
	orch.UnlockTurn()
	return cm
}

// chatMemoryOf 取某个引擎实例的记忆（没装配为 nil）。缓存的那份若已不可用
// （见 chatMemStale），就地重新接上。
func (a *whisperState) chatMemoryOf(orch *whisper.Orchestrator) *chatMemory {
	if a == nil || orch == nil {
		return nil
	}
	whisperSessionsMu.RLock()
	cm := chatMemories[orch.SessionID]
	whisperSessionsMu.RUnlock()
	if !a.chatMemStale(cm) {
		return cm
	}
	cm = a.attachChatMemory(orch)
	whisperSessionsMu.Lock()
	if cm != nil {
		chatMemories[orch.SessionID] = cm
	} else {
		delete(chatMemories, orch.SessionID)
	}
	whisperSessionsMu.Unlock()
	return cm
}

// chatMemStale 报告一份缓存的会话是否已不可用：总开关关了，或者它绑在别的记忆库
// 实例上（库被重开过——用户目录换了；日常运行不会发生，但缓存的会话必须在取用
// 时核对，否则会话会对着一个已关闭的库读写）。
func (a *whisperState) chatMemStale(cm *chatMemory) bool {
	if cm == nil {
		return false
	}
	if a == nil || a.app == nil || !memoryEnabled() {
		return true
	}
	return cm.se.Store() != a.app.memoryStore()
}

// plainChatMemory 取普通对话的记忆（懒建、进程级缓存；没装配返回 nil）。记忆总
// 开关关着时不返回缓存的那份——关了就不再注入；缓存绑在旧库上时作废重开。
func (a *whisperState) plainChatMemory() *chatMemory {
	if a == nil || a.app == nil || !memoryEnabled() {
		return nil
	}
	whisperSessionsMu.RLock()
	cm := chatMemories[chatMemPersonaPlain]
	whisperSessionsMu.RUnlock()
	if cm != nil && !a.chatMemStale(cm) {
		return cm
	}
	cm = a.openChatMemory(chatMemPersonaPlain, chatMemPersonaPlain, chatMemLabelPlain)
	if cm == nil {
		return nil
	}
	whisperSessionsMu.Lock()
	if first := chatMemories[chatMemPersonaPlain]; first != nil && first.se.Store() == cm.se.Store() {
		cm = first // 并发首建：先登记的胜出
	} else {
		chatMemories[chatMemPersonaPlain] = cm
	}
	whisperSessionsMu.Unlock()
	return cm
}

// dropChatMemory 摘掉某个会话键的记忆（会话被清掉时一并摘）。
func dropChatMemory(key string) {
	whisperSessionsMu.Lock()
	delete(chatMemories, key)
	whisperSessionsMu.Unlock()
}

// chatMemResync 记忆总开关切换之后让聊天跟上（办公 / 文学靠重建引擎，聊天的引擎
// 实例是进程级长存的，只能就地改）：先摘掉全部接缝、清空登记；开关开着再给现有
// 引擎实例重新接上。普通对话那份清掉缓存，下次用时重开。
func (a *whisperState) chatMemResync() {
	whisperSessionsMu.Lock()
	orchs := make([]*whisper.Orchestrator, 0, len(whisperSessions))
	for _, orch := range whisperSessions {
		orchs = append(orchs, orch)
	}
	for _, cm := range chatMemories {
		if cm.orch != nil {
			cm.orch.LockTurn()
			cm.orch.MemoryPrefix, cm.orch.RecallMemory = "", nil
			cm.orch.UnlockTurn()
		}
	}
	chatMemories = map[string]*chatMemory{}
	whisperSessionsMu.Unlock()
	if !memoryEnabled() {
		return
	}
	for _, orch := range orchs {
		if cm := a.attachChatMemory(orch); cm != nil {
			whisperSessionsMu.Lock()
			chatMemories[orch.SessionID] = cm
			whisperSessionsMu.Unlock()
		}
	}
}

// chatMemRefresh 面板改了聊天记忆之后调用：重读全部聊天会话的可见集，下一轮
// 召回与按名读立刻看得到。前缀也重算——聊天引擎实例是进程级长存的，不重算的
// 话后来固化的条目要等重启才进前缀；代价只是下一轮引擎前缀缓存失效一次
// （mnemo.Session.RebuildPrefix）。普通对话那份每次用时现读，不用推。
func chatMemRefresh() {
	whisperSessionsMu.RLock()
	all := make([]*chatMemory, 0, len(chatMemories))
	for _, cm := range chatMemories {
		all = append(all, cm)
	}
	whisperSessionsMu.RUnlock()
	for _, cm := range all {
		if err := cm.se.Refresh(); err != nil {
			slog.Warn("[whisper] 聊天记忆可见集刷新失败", "persona", cm.persona, "error", err)
			continue
		}
		cm.se.RebuildPrefix()
		if cm.orch != nil {
			// 与 PreLLMTurn 读 MemoryPrefix 同一把回合锁。
			cm.orch.LockTurn()
			cm.orch.MemoryPrefix = cm.se.Prefix()
			cm.orch.UnlockTurn()
		}
	}
}

// chatPersonas 列出聊天板块的全部角色：普通对话 + 角色库里可聊天的角色。
func (a *whisperState) chatPersonas() []chatPersona {
	out := []chatPersona{{ID: chatMemPersonaPlain, Label: chatMemLabelPlain}}
	if a == nil || a.charLib == nil {
		return out
	}
	items, err := a.charLib.ListChatEnabled()
	if err != nil {
		slog.Warn("[whisper] 角色库读取失败，聊天记忆的归属清单只列普通对话", "error", err)
		return out
	}
	for i := range items {
		it := items[i]
		if p := it.ToPreset(); p != nil && strings.TrimSpace(p.ID) != "" {
			out = append(out, chatPersona{ID: strings.TrimSpace(p.ID), Label: strings.TrimSpace(p.Label)})
		}
	}
	return out
}

type chatPersona struct {
	ID    string
	Label string
}

// recall 是接进 Orchestrator.RecallMemory 的召回：限时，返回召回块与本轮注入的
// 记忆名。出错或超时按「本轮没有相关记忆」处理，不卡对话。
func (cm *chatMemory) recall(query string) (string, []string) {
	ctx, cancel := context.WithTimeout(context.Background(), chatMemRecallTimeout)
	defer cancel()
	return cm.se.RecallNames(ctx, query)
}

// recallBlock 是普通对话的尾部召回块（空串 = 本轮没有相关记忆）。
func (cm *chatMemory) recallBlock(query string) string {
	block, _ := cm.recall(query)
	return block
}

// prefix 是普通对话拼在系统提示词后的记忆前缀（空串 = 没有）。
func (cm *chatMemory) prefix() string { return cm.se.Prefix() }

// chatMemoryRequest 模型经 remember 提出的一条记忆：预填便签 + 相近的已有记忆。
// 随回合结果（memoryRequests）交给界面；界面存下才落库，这里不写任何东西。
type chatMemoryRequest struct {
	ID      string         `json:"id"`
	Subject string         `json:"subject"`
	Entry   MemEntryView   `json:"entry"`
	Near    []MemEntryView `json:"near"`
	// Update 非空 = 这次是按名更新那条已有记忆（名字在里面）。
	Update string `json:"update,omitempty"`
}

// toolDefs 返回聊天工具环里两个记忆工具的定义（与办公 / 文学同一个工具本体，
// 描述与 schema 单源）。
func (cm *chatMemory) toolDefs() []ai.ChatToolSchema {
	def := func(t interface {
		Name() string
		Description() string
		Schema() json.RawMessage
	}) ai.ChatToolSchema {
		return ai.ChatToolSchema{
			Type: "function",
			Function: ai.ChatToolFunctionSpec{
				Name:        t.Name(),
				Description: t.Description(),
				Parameters:  t.Schema(),
			},
		}
	}
	return []ai.ChatToolSchema{def(cm.search), def(cm.remember)}
}

// draft 把 remember 的参数变成待确认的便签（不落盘）。参数不合法时返回的 error
// 原样回给模型（让它改参数重提）；action=forget 回 builtin.ErrForgetNotSupported。
func (cm *chatMemory) draft(ctx context.Context, args json.RawMessage) (chatMemoryRequest, error) {
	d, err := cm.remember.Draft(ctx, cm.key, args)
	if err != nil {
		return chatMemoryRequest{}, err
	}
	return cm.requestView(d), nil
}

// requestView 把一份草稿落成线格式：归属目录按层级定（板块级 = 空目录键；其余落
// 本角色的工作区），相近的已有记忆一并带上。
func (cm *chatMemory) requestView(d builtin.RememberDraft) chatMemoryRequest {
	dir, level := "", memLevelBoard
	if d.Level == mnemo.LevelWorkspace && cm.se.WorkspaceKey() != "" {
		dir, level = cm.se.WorkspaceKey(), memLevelWorkspace
	}
	e := d.Entry
	title := strings.TrimSpace(e.Title)
	if title == "" {
		title = e.Summary
		if r := []rune(title); len(r) > 40 {
			title = string(r[:40]) + "…"
		}
	}
	v := MemEntryView{
		Source: mnemo.BoardChat, ID: e.Name, Board: mnemo.BoardChat, Dir: dir, Level: level,
		Title: title, Summary: e.Summary, Body: e.Body, Type: e.Type, Tags: e.Tags,
		Workspace: cm.persona, WorkspaceName: cm.label, WorkspaceCurrent: true,
		Mode: e.Mode, ModeLabel: mnemo.ModeLabel(e.Mode), Status: mnemo.StatusActive,
		Pinned: e.Pinned, Origin: mnemo.OriginAgent,
	}
	if e.Mode == "" {
		v.ModeLabel = ""
	}
	req := chatMemoryRequest{
		ID:    fmt.Sprintf("mem-%d-%d", time.Now().UnixNano(), chatMemSeq.Add(1)),
		Entry: v,
		Near:  []MemEntryView{},
	}
	subject := "想记下：" + e.Summary
	if e.Type != "" {
		subject += "（" + e.Type + " · " + level + "）"
	}
	if d.Prev != nil {
		req.Update = d.Prev.Name
		subject = "想更新记忆「" + d.Prev.Name + "」：" + e.Summary
	}
	req.Subject = subject
	info := memWorkspaces(cm.se.Store(), mnemo.BoardChat)
	for i := range d.Near {
		req.Near = append(req.Near, memEntryView(&d.Near[i], info))
	}
	return req
}

// chatMemorySessionsView 列出此刻带着记忆的聊天会话（GaeaMemoryStatus 用）。每个
// 角色一行——聊天没有唯一的「当前工作区」，面板按 workspacePath 认本角色那行。
func chatMemorySessionsView() []MemBoardSessionView {
	whisperSessionsMu.RLock()
	defer whisperSessionsMu.RUnlock()
	out := make([]MemBoardSessionView, 0, len(chatMemories))
	for _, cm := range chatMemories {
		out = append(out, MemBoardSessionView{
			Board:         mnemo.BoardChat,
			Ready:         true,
			WorkspaceKey:  cm.se.WorkspaceKey(),
			WorkspacePath: cm.persona,
			Label:         cm.label,
			Visible:       len(cm.se.Visible()),
			PrefixBytes:   len(cm.se.Prefix()),
			LastRecall:    cm.se.LastRecall(),
		})
	}
	return out
}
