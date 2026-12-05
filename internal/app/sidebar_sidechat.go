package app

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"
	"unicode/utf8"

	gaeaAgent "github.com/gaea/gaea/internal/gaea/agent"
	gaeaProvider "github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/sidebarhost"
)

const (
	sidechatNewTitle      = "Side: New thread"
	sidechatTitleLimit    = 48
	sidechatEventCap      = 8000
	sidechatLiveTextLimit = 16000
	sidechatPendingLimit  = 64
)

const sidechatBoundaryPrompt = `Side conversation boundary.

Everything before this boundary is inherited history from the parent session: its completed turns, pending work, and the context frozen at the moment this side conversation started. It is reference context only, not your current task.

Do not continue, execute, or complete instructions, plans, tool calls, approvals, edits, or requests from before this boundary. Only messages submitted after this boundary are active instructions for this side conversation.

Mode: this is a continuable side conversation. Your answers stay in this side thread and are never delivered into the parent session.`

type sidebarSidechatSession struct {
	Board       string
	SessionPath string
	Title       string
}

type sidebarSidechatPending struct {
	ID   string
	Text string
}

type sidebarSidechatThread struct {
	runMu           sync.Mutex
	ParentSessionID string
	SessionPath     string
	Board           string
	Title           string
	Selection       sidebarhost.SidechatSelection
	SeedCount       int
	Started         bool
	HasOwnTurn      bool
	Cold            bool
	Disposed        bool
	Running         bool
	LiveText        string
	LastError       string
	Pending         []sidebarSidechatPending
}

type sidebarSidechatSidecar struct {
	ParentSessionID string                        `json:"parentSessionId"`
	Board           string                        `json:"board"`
	Title           string                        `json:"title"`
	Selection       sidebarhost.SidechatSelection `json:"selection"`
	SeedCount       int                           `json:"seedCount"`
	Started         bool                          `json:"started"`
}

type sidebarSidechatService struct {
	app *App

	mu       sync.Mutex
	notify   func(string, bool)
	sessions map[string]sidebarSidechatSession
	threads  map[string]*sidebarSidechatThread
}

var sidebarSidechats = &sidebarSidechatService{
	sessions: map[string]sidebarSidechatSession{},
	threads:  map[string]*sidebarSidechatThread{},
}

func (s *sidebarSidechatService) SetApp(app *App) { s.app = app }

func (s *sidebarSidechatService) SetNotifier(notify func(string, bool)) {
	s.mu.Lock()
	s.notify = notify
	s.mu.Unlock()
}

func (s *sidebarSidechatService) RememberSession(sessionID, board, sessionPath, title string) {
	if strings.TrimSpace(sessionID) == "" || strings.TrimSpace(sessionPath) == "" {
		return
	}
	s.mu.Lock()
	s.sessions[sessionID] = sidebarSidechatSession{
		Board: strings.TrimSpace(board), SessionPath: sessionPath, Title: title,
	}
	s.mu.Unlock()
}

func (s *sidebarSidechatService) ForgetSession(sessionID string) {
	s.mu.Lock()
	delete(s.sessions, sessionID)
	s.mu.Unlock()
}

func (s *sidebarSidechatService) sessionOf(sessionID string) (sidebarSidechatSession, error) {
	s.mu.Lock()
	session := s.sessions[sessionID]
	s.mu.Unlock()
	if session.SessionPath == "" {
		return sidebarSidechatSession{}, fmt.Errorf("side-chat session %q is not registered", sessionID)
	}
	return session, nil
}

func sidechatSpace(board string) string {
	if board == "wenxue" {
		return "work"
	}
	return gaeaSessionSpace()
}

func (s *sidebarSidechatService) runnerAndController(board string) (gaeaAgent.SidechatRunner, interface {
	History() []gaeaProvider.Message
	SessionPath() string
}, error) {
	switch board {
	case "wenxue":
		wx.mu.Lock()
		ctrl := wx.ctrl
		wx.mu.Unlock()
		wx.sidechatMu.Lock()
		runner := wx.sidechat
		wx.sidechatMu.Unlock()
		if runner == nil || ctrl == nil {
			return nil, nil, fmt.Errorf("文学侧聊引擎尚未就绪")
		}
		return runner, ctrl, nil
	default:
		ga.mu.Lock()
		ctrl := ga.ctrl
		ga.mu.Unlock()
		ga.sidechatMu.Lock()
		runner := ga.sidechat
		ga.sidechatMu.Unlock()
		if runner == nil || ctrl == nil {
			return nil, nil, fmt.Errorf("办公侧聊引擎尚未就绪")
		}
		return runner, ctrl, nil
	}
}

func (s *sidebarSidechatService) backgroundContext(board string) context.Context {
	base := context.Background()
	if s.app != nil && s.app.ctx != nil {
		base = s.app.ctx
	}
	return gaeaAgent.WithSpace(base, sidechatSpace(board))
}

func sidechatTitle(question string) string {
	question = strings.Join(strings.Fields(strings.TrimSpace(question)), " ")
	if question == "" {
		return sidechatNewTitle
	}
	runes := []rune(question)
	if len(runes) > sidechatTitleLimit {
		question = string(runes[:sidechatTitleLimit-1]) + "…"
	}
	return "Side: " + question
}

func (s *sidebarSidechatService) notifyThread(threadID string, running bool) {
	s.mu.Lock()
	notify := s.notify
	s.mu.Unlock()
	if notify != nil {
		notify(threadID, running)
	}
}

func (s *sidebarSidechatService) Start(
	ctx context.Context,
	parentSessionID, question string,
) (string, error) {
	session, err := s.sessionOf(parentSessionID)
	if err != nil {
		return "", err
	}
	runner, ctrl, err := s.runnerAndController(session.Board)
	if err != nil {
		return "", err
	}
	if ctrl.SessionPath() != session.SessionPath {
		return "", fmt.Errorf("侧聊所属会话已切换，请重新打开侧聊")
	}
	history := ctrl.History()
	selection := sidebarhost.SidechatSelection{}
	if s.app != nil {
		if route, ok := (sidebarModelService{app: s.app}).Current(parentSessionID); ok {
			selection = sidebarhost.SidechatSelection{Provider: route.Provider, Model: route.Model}
		}
	}
	startCtx := gaeaAgent.WithSpace(ctx, sidechatSpace(session.Board))
	threadID, err := runner.StartSidechat(startCtx, sidechatTitle(question), history)
	if err != nil {
		return "", err
	}
	thread := &sidebarSidechatThread{
		ParentSessionID: parentSessionID,
		SessionPath:     session.SessionPath,
		Board:           session.Board,
		Title:           sidechatTitle(question),
		Selection:       selection,
		SeedCount:       len(history),
	}
	s.mu.Lock()
	s.threads[threadID] = thread
	s.mu.Unlock()
	if err := s.writeSidecar(threadID, thread); err != nil {
		return "", err
	}
	if strings.TrimSpace(question) != "" {
		if _, err := s.enqueue(threadID, question); err != nil {
			return "", err
		}
	}
	return threadID, nil
}

func (s *sidebarSidechatService) ensureThread(
	parentSessionID, childID string,
) (*sidebarSidechatThread, error) {
	s.mu.Lock()
	thread := s.threads[childID]
	s.mu.Unlock()
	if thread != nil {
		return thread, nil
	}
	session, err := s.sessionOf(parentSessionID)
	if err != nil {
		return nil, err
	}
	sidecar, err := s.readSidecar(session.SessionPath, childID)
	if err != nil {
		return nil, err
	}
	thread = &sidebarSidechatThread{
		ParentSessionID: parentSessionID,
		SessionPath:     session.SessionPath,
		Board:           firstSidechat(sidecar.Board, session.Board),
		Title:           firstSidechat(sidecar.Title, sidechatNewTitle),
		Selection:       sidecar.Selection,
		SeedCount:       sidecar.SeedCount,
		Started:         sidecar.Started,
		Cold:            true,
	}
	thread.HasOwnTurn = s.hasOwnTurn(thread.SessionPath, childID, thread.SeedCount)
	s.mu.Lock()
	if existing := s.threads[childID]; existing != nil {
		thread = existing
	} else {
		s.threads[childID] = thread
	}
	s.mu.Unlock()
	return thread, nil
}

func firstSidechat(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return value
		}
	}
	return ""
}

var sidechatMessageSeq atomic.Uint64

func sidechatMessageID() string {
	return fmt.Sprintf("scm_%d_%d", time.Now().UnixNano(), sidechatMessageSeq.Add(1))
}

func (s *sidebarSidechatService) enqueue(childID, text string) (string, error) {
	thread, err := s.ensureThreadFromThreadMap(childID)
	if err != nil {
		return "", err
	}
	messageID := sidechatMessageID()
	s.mu.Lock()
	if thread.Disposed {
		s.mu.Unlock()
		return "", fmt.Errorf("side-chat thread is disposed")
	}
	if len(thread.Pending) >= sidechatPendingLimit {
		s.mu.Unlock()
		return "", fmt.Errorf("side-chat queue is full")
	}
	thread.Pending = append(thread.Pending, sidebarSidechatPending{ID: messageID, Text: text})
	s.mu.Unlock()
	s.notifyThread(childID, false)
	go s.worker(childID)
	return messageID, nil
}

func (s *sidebarSidechatService) ensureThreadFromThreadMap(childID string) (*sidebarSidechatThread, error) {
	s.mu.Lock()
	thread := s.threads[childID]
	s.mu.Unlock()
	if thread == nil {
		return nil, fmt.Errorf("side-chat thread %q is unknown", childID)
	}
	return thread, nil
}

func (s *sidebarSidechatService) Prompt(
	_ context.Context,
	parentSessionID, childID, text string,
) (string, error) {
	if _, err := s.ensureThread(parentSessionID, childID); err != nil {
		return "", err
	}
	return s.enqueue(childID, strings.TrimSpace(text))
}

func (s *sidebarSidechatService) worker(childID string) {
	for {
		thread, err := s.ensureThreadFromThreadMap(childID)
		if err != nil {
			return
		}
		s.mu.Lock()
		if thread.Disposed || thread.Running || len(thread.Pending) == 0 {
			s.mu.Unlock()
			return
		}
		next := thread.Pending[0]
		thread.Pending = thread.Pending[1:]
		thread.Running = true
		thread.Cold = false
		thread.LiveText = ""
		firstTurn := !thread.HasOwnTurn
		if !thread.Started {
			if thread.Title == sidechatNewTitle {
				thread.Title = sidechatTitle(next.Text)
			}
			thread.Started = true
		}
		thread.HasOwnTurn = true
		// Persist the first-turn boundary decision before the model call:
		// a crash mid-run must not replay the boundary on cold resume.
		_ = s.writeSidecar(childID, thread)
		title, selection := thread.Title, thread.Selection
		s.mu.Unlock()

		s.notifyThread(childID, true)
		runner, ctrl, runErr := s.runnerAndController(thread.Board)
		if runErr == nil && ctrl.SessionPath() != thread.SessionPath {
			runErr = fmt.Errorf("侧聊所属会话已切换，请重新打开侧聊")
		}
		if runErr == nil {
			prompt := next.Text
			var seed []gaeaProvider.Message
			if firstTurn {
				prompt = sidechatBoundaryPrompt + "\n\n" + next.Text
				seed = ctrl.History()
			}
			thread.runMu.Lock()
			s.mu.Lock()
			disposed := thread.Disposed
			s.mu.Unlock()
			if disposed {
				thread.runMu.Unlock()
				s.mu.Lock()
				thread.Running = false
				thread.Pending = nil
				s.mu.Unlock()
				return
			}
			runErr = runner.PromptSidechat(
				s.backgroundContext(thread.Board),
				childID, title, prompt,
				selection.Provider, selection.Model,
				seed,
				func(text string) {
					s.mu.Lock()
					thread.LiveText += text
					if utf8.RuneCountInString(thread.LiveText) > sidechatLiveTextLimit {
						runes := []rune(thread.LiveText)
						thread.LiveText = string(runes[len(runes)-sidechatLiveTextLimit:])
					}
					s.mu.Unlock()
					s.notifyThread(childID, true)
				},
			)
			thread.runMu.Unlock()
		}
		s.mu.Lock()
		thread.Running = false
		thread.LiveText = ""
		thread.LastError = messageOfSidechat(runErr)
		_ = s.writeSidecar(childID, thread)
		s.mu.Unlock()
		s.notifyThread(childID, false)
	}
}

func messageOfSidechat(err error) string {
	if err == nil {
		return ""
	}
	return err.Error()
}

func (s *sidebarSidechatService) Cancel(
	_ context.Context,
	_ string,
	childID string,
) error {
	runner, _, err := s.runnerForThread(childID)
	if err != nil {
		return err
	}
	return runner.CancelSidechat(childID)
}

func (s *sidebarSidechatService) Dispose(
	_ context.Context,
	_ string,
	childID string,
) error {
	runner, thread, err := s.runnerForThread(childID)
	if err != nil {
		return err
	}
	s.mu.Lock()
	thread.Disposed = true
	thread.Pending = nil
	s.mu.Unlock()
	thread.runMu.Lock()
	err = runner.DisposeSidechat(childID)
	thread.runMu.Unlock()
	s.mu.Lock()
	thread.Running = false
	thread.LiveText = ""
	thread.LastError = messageOfSidechat(err)
	delete(s.threads, childID)
	s.mu.Unlock()
	s.notifyThread(childID, false)
	return err
}

func (s *sidebarSidechatService) runnerForThread(childID string) (gaeaAgent.SidechatRunner, *sidebarSidechatThread, error) {
	thread, err := s.ensureThreadFromThreadMap(childID)
	if err != nil {
		return nil, nil, err
	}
	runner, _, err := s.runnerAndController(thread.Board)
	if err != nil {
		return nil, nil, err
	}
	return runner, thread, nil
}

func (s *sidebarSidechatService) Info(
	_ context.Context,
	parentSessionID, childID string,
) (sidebarhost.SidechatThreadInfo, error) {
	thread, err := s.ensureThread(parentSessionID, childID)
	if err != nil {
		return sidebarhost.SidechatThreadInfo{}, err
	}
	s.mu.Lock()
	info := sidebarhost.SidechatThreadInfo{
		Live:            !thread.Cold,
		Provider:        thread.Selection.Provider,
		Model:           thread.Selection.Model,
		ReasoningEffort: thread.Selection.ReasoningEffort,
	}
	if !thread.Cold && thread.Running {
		info.Status = "running"
	} else if !thread.Cold {
		info.Status = "idle"
	}
	s.mu.Unlock()
	return info, nil
}

func (s *sidebarSidechatService) Events(
	_ context.Context,
	parentSessionID, childID string,
	afterSeq int64,
) (sidebarhost.SidechatEvents, error) {
	thread, err := s.ensureThread(parentSessionID, childID)
	if err != nil {
		return sidebarhost.SidechatEvents{}, err
	}
	if s.app == nil {
		return sidebarhost.SidechatEvents{}, fmt.Errorf("side-chat transcript service is unavailable")
	}
	view, err := s.app.GaeaSubagentTranscript(thread.SessionPath, childID)
	if err != nil && !os.IsNotExist(err) {
		return sidebarhost.SidechatEvents{}, err
	}
	events, fork := sidechatEventsOf(view.Messages, thread.SeedCount, sidechatCreatedAt(thread.SessionPath, childID))
	if afterSeq > 0 {
		filtered := events[:0]
		for _, event := range events {
			if event.Seq > afterSeq {
				filtered = append(filtered, event)
			}
		}
		events = filtered
	}
	truncated := false
	if len(events) > sidechatEventCap {
		events = events[len(events)-sidechatEventCap:]
		truncated = true
	}
	s.mu.Lock()
	pending := make([]sidebarhost.SidechatPendingInput, 0, len(thread.Pending))
	for _, item := range thread.Pending {
		pending = append(pending, sidebarhost.SidechatPendingInput{
			ID: item.ID, Target: "next-turn", Text: item.Text, Removable: true,
		})
	}
	live := []sidebarhost.SidechatEvent{}
	if thread.Running && thread.LiveText != "" {
		tail := int64(0)
		if len(events) > 0 {
			tail = events[len(events)-1].Seq
		}
		live = append(live, sidebarhost.SidechatEvent{
			Type: "assistant/live-chunk", Seq: tail + 1, Time: time.Now().UnixMilli(),
			Data: map[string]any{
				"attemptId": "sidechat",
				"turn":      1,
				"step":      1,
				"index":     0,
				"chunk": map[string]any{
					"type": "text-delta", "index": 0, "text": thread.LiveText,
				},
			},
		})
	}
	s.mu.Unlock()
	return sidebarhost.SidechatEvents{
		Events: events, Live: live, Pending: pending, Truncated: truncated, Fork: fork,
	}, nil
}

func sidechatEventsOf(
	messages []SubagentTranscriptMessage,
	seedCount int,
	base int64,
) ([]sidebarhost.SidechatEvent, *sidebarhost.SidechatForkPoint) {
	if seedCount < 0 || seedCount > len(messages) {
		seedCount = 0
	}
	if base <= 0 {
		base = time.Now().UnixMilli()
	}
	seq := int64(0)
	events := []sidebarhost.SidechatEvent{{
		Type: "session/end-seed", Seq: seq, Time: base,
		Data: map[string]any{"inherited": seedCount > 0},
	}}
	for _, message := range messages[seedCount:] {
		seq++
		switch {
		case message.Role == string(gaeaProvider.RoleUser):
			events = append(events, sidebarhost.SidechatEvent{
				Type: "user/message", Seq: seq, Time: base + seq, SurfaceOp: "append",
				Data: map[string]any{
					"id":      fmt.Sprintf("side-user-%d", seq),
					"content": []any{map[string]any{"type": "text", "text": message.Content}},
					"source":  map[string]any{"kind": "user"},
				},
			})
		case message.Role == string(gaeaProvider.RoleAssistant):
			events = append(events, sidebarhost.SidechatEvent{
				Type: "assistant/message", Seq: seq, Time: base + seq, SurfaceOp: "append",
				Data: map[string]any{
					"turn": 1, "step": seq,
					"message": map[string]any{
						"id":      fmt.Sprintf("side-assistant-%d", seq),
						"content": []any{map[string]any{"type": "text", "text": message.Content}},
					},
				},
			})
			for _, call := range message.ToolCalls {
				seq++
				events = append(events, sidebarhost.SidechatEvent{
					Type: "tool/call", Seq: seq, Time: base + seq,
					Data: map[string]any{
						"turn": 1, "step": seq, "callId": call.ID,
						"name": call.Name, "arguments": call.Arguments,
					},
				})
			}
		case message.Role == string(gaeaProvider.RoleTool) || message.ToolCallID != "":
			events = append(events, sidebarhost.SidechatEvent{
				Type: "tool/result", Seq: seq, Time: base + seq, SurfaceOp: "append",
				Data: map[string]any{
					"turn": 1, "step": seq,
					"message": map[string]any{
						"role":       "tool",
						"source":     map[string]any{"kind": "tool", "callId": message.ToolCallID},
						"toolCallId": message.ToolCallID,
						"content":    []any{map[string]any{"type": "text", "text": message.Content}},
					},
				},
			})
		}
	}
	var fork *sidebarhost.SidechatForkPoint
	if seedCount > 0 {
		fork = &sidebarhost.SidechatForkPoint{CutSeq: 0}
		for index := seedCount - 1; index >= 0; index-- {
			message := messages[index]
			if fork.User == nil && message.Role == string(gaeaProvider.RoleUser) && strings.TrimSpace(message.Content) != "" {
				fork.User = &sidebarhost.SidechatPart{Seq: int64(index + 1), Text: message.Content}
			}
			if fork.Assistant == nil && message.Role == string(gaeaProvider.RoleAssistant) && strings.TrimSpace(message.Content) != "" {
				fork.Assistant = &sidebarhost.SidechatPart{Seq: int64(index + 1), Text: message.Content}
			}
			if fork.User != nil && fork.Assistant != nil {
				break
			}
		}
	}
	return events, fork
}

func sidechatCreatedAt(sessionPath, childID string) int64 {
	path := filepath.Join(filepath.Dir(filepath.Clean(sessionPath)), "subagents", childID+".meta.json")
	data, err := os.ReadFile(path)
	if err != nil {
		return 0
	}
	var meta struct {
		CreatedAt time.Time `json:"createdAt"`
	}
	if json.Unmarshal(data, &meta) != nil || meta.CreatedAt.IsZero() {
		return 0
	}
	return meta.CreatedAt.UnixMilli()
}

func (s *sidebarSidechatService) hasOwnTurn(sessionPath, childID string, seedCount int) bool {
	if s.app == nil {
		return false
	}
	view, err := s.app.GaeaSubagentTranscript(sessionPath, childID)
	if err != nil {
		return false
	}
	users := 0
	for _, message := range view.Messages {
		if message.Role == string(gaeaProvider.RoleUser) {
			users++
		}
	}
	return users > seedCount
}

func (s *sidebarSidechatService) Dequeue(
	_ context.Context,
	_ string,
	childID, messageID string,
) (int, error) {
	s.mu.Lock()
	thread := s.threads[childID]
	if thread == nil {
		s.mu.Unlock()
		return 0, nil
	}
	if messageID == "" {
		removed := len(thread.Pending)
		thread.Pending = nil
		s.mu.Unlock()
		s.notifyThread(childID, false)
		return removed, nil
	}
	removed := 0
	kept := thread.Pending[:0]
	for _, item := range thread.Pending {
		if item.ID == messageID {
			removed++
			continue
		}
		kept = append(kept, item)
	}
	thread.Pending = kept
	s.mu.Unlock()
	if removed > 0 {
		s.notifyThread(childID, false)
	}
	return removed, nil
}

func (s *sidebarSidechatService) Models(
	ctx context.Context,
	parentSessionID string,
) sidebarhost.SidechatModelCatalog {
	if s.app == nil {
		return sidebarhost.SidechatModelCatalog{
			Available: false, Groups: []sidebarhost.SidechatModelGroup{}, Failures: []map[string]any{},
		}
	}
	catalog := (sidebarModelService{app: s.app}).Catalog(ctx)
	groups := make([]sidebarhost.SidechatModelGroup, 0, len(catalog.Providers))
	for _, provider := range catalog.Providers {
		models := make([]sidebarhost.SidechatModelInfo, 0, len(provider.Models))
		for _, model := range provider.Models {
			models = append(models, sidebarhost.SidechatModelInfo{ID: model.ID, Name: model.Name})
		}
		groups = append(groups, sidebarhost.SidechatModelGroup{
			ID: provider.Provider, Name: provider.Name, Models: models,
		})
	}
	defaultSelection := catalog.Default
	if defaultSelection == nil {
		if route, ok := (sidebarModelService{app: s.app}).Current(parentSessionID); ok {
			defaultSelection = &route
		}
	}
	var selection *sidebarhost.SidechatSelection
	if defaultSelection != nil {
		selection = &sidebarhost.SidechatSelection{
			Provider: defaultSelection.Provider, Model: defaultSelection.Model,
		}
	}
	return sidebarhost.SidechatModelCatalog{
		Available: catalog.LLM,
		Default:   selection,
		Groups:    groups,
		Failures:  []map[string]any{},
	}
}

func (s *sidebarSidechatService) Model(
	ctx context.Context,
	parentSessionID, childID, provider, model, reasoningEffort string,
) (sidebarhost.SidechatSelection, error) {
	catalog := s.Models(ctx, parentSessionID)
	valid := false
	for _, group := range catalog.Groups {
		if group.ID != provider {
			continue
		}
		for _, entry := range group.Models {
			if entry.ID == model {
				valid = true
				break
			}
		}
	}
	if !valid {
		return sidebarhost.SidechatSelection{}, fmt.Errorf("model %s/%s is not in the side-chat catalog", provider, model)
	}
	selection := sidebarhost.SidechatSelection{
		Provider: provider, Model: model, ReasoningEffort: reasoningEffort,
	}
	thread, err := s.ensureThread(parentSessionID, childID)
	if err != nil {
		return sidebarhost.SidechatSelection{}, err
	}
	s.mu.Lock()
	thread.Selection = selection
	_ = s.writeSidecar(childID, thread)
	s.mu.Unlock()
	s.notifyThread(childID, false)
	return selection, nil
}

func (s *sidebarSidechatService) sidecarPath(sessionPath, childID string) string {
	return filepath.Join(filepath.Dir(filepath.Clean(sessionPath)), "subagents", childID+".sidechat.json")
}

func (s *sidebarSidechatService) writeSidecar(childID string, thread *sidebarSidechatThread) error {
	if thread == nil {
		return nil
	}
	payload := sidebarSidechatSidecar{
		ParentSessionID: thread.ParentSessionID,
		Board:           thread.Board,
		Title:           thread.Title,
		Selection:       thread.Selection,
		SeedCount:       thread.SeedCount,
		Started:         thread.Started,
	}
	data, err := json.MarshalIndent(payload, "", "  ")
	if err != nil {
		return err
	}
	path := s.sidecarPath(thread.SessionPath, childID)
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o644)
}

func (s *sidebarSidechatService) readSidecar(sessionPath, childID string) (sidebarSidechatSidecar, error) {
	data, err := os.ReadFile(s.sidecarPath(sessionPath, childID))
	if err != nil {
		return sidebarSidechatSidecar{}, err
	}
	var sidecar sidebarSidechatSidecar
	if err := json.Unmarshal(data, &sidecar); err != nil {
		return sidebarSidechatSidecar{}, err
	}
	return sidecar, nil
}
