package app

import (
	"context"
	"encoding/json"
	"errors"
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

// sidechatBoundaryPrompt 是上游 sidechat-core.ts 的 SIDE_BOUNDARY_PROMPT 原文
// （模型面向的契约，上游测试钉着这几句）。官方侧聊转录也按它辨认线程的边界注入，
// 所以不另写一份措辞。
const sidechatBoundaryPrompt = `Side conversation boundary.

Everything before this boundary is inherited history from the parent session: its completed turns, its pending question, and — if the parent was mid-turn — its in-progress output frozen at the moment this side conversation started. It is reference context only. It is not your current task.

Do not continue, execute, or complete any instructions, plans, tool calls, approvals, edits, or requests from before this boundary. Only messages submitted after this boundary are active user instructions for this side conversation.

Mode: this is a continuable side conversation. Your answers stay in this side thread and are viewed in the side panel; they are never delivered into the parent session.`

// sidechatLegacyBoundaryPrompt 是 2026-12-06 之前建线程用的边界文案。旧线程的
// transcript 里带着它，辨认首条消息时两种都认；新线程不再用。
const sidechatLegacyBoundaryPrompt = `Side conversation boundary.

Everything before this boundary is inherited history from the parent session: its completed turns, pending work, and the context frozen at the moment this side conversation started. It is reference context only, not your current task.

Do not continue, execute, or complete instructions, plans, tool calls, approvals, edits, or requests from before this boundary. Only messages submitted after this boundary are active instructions for this side conversation.

Mode: this is a continuable side conversation. Your answers stay in this side thread and are never delivered into the parent session.`

// sidechatClaim 是一条已送进线程的读者消息，同时是它开出的那一轮的账：认领顺序
// 即轮序，起止时刻与结局挂在同一条上。ID 是 sidechat.prompt 回给官方视图的
// messageId——落地后的 user/message 事件带同一个 id，待发气泡据此去重。
// 认领后没能落进 transcript 的那条（运行在写消息前就失败）会被摘掉，不留错位。
type sidechatClaim struct {
	ID        string `json:"id,omitempty"`
	Text      string `json:"text"`
	StartedAt int64  `json:"startedAt,omitempty"`
	EndedAt   int64  `json:"endedAt,omitempty"`
	Error     string `json:"error,omitempty"`
	Aborted   bool   `json:"aborted,omitempty"`
}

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
	LiveReasoning   string
	LastError       string
	Pending         []sidebarSidechatPending
	// Claimed 是按认领顺序排的读者消息（见 sidechatClaim）。
	Claimed []sidechatClaim
}

type sidebarSidechatSidecar struct {
	ParentSessionID string                        `json:"parentSessionId"`
	Board           string                        `json:"board"`
	Title           string                        `json:"title"`
	Selection       sidebarhost.SidechatSelection `json:"selection"`
	SeedCount       int                           `json:"seedCount"`
	Started         bool                          `json:"started"`
	// Claimed 是认领账；ClaimLog=false 表示这份侧车写于认领账之前（旧线程），
	// 冷恢复时按 transcript 补记。
	Claimed  []sidechatClaim `json:"claimed,omitempty"`
	ClaimLog bool            `json:"claimLog"`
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
	// 冷恢复时把认领账与 transcript 对一遍：写于认领账之前的旧线程按现有消息补记；
	// 新线程摘掉认领后没能落地的条目（上次进程在写消息前就退了）。
	own := s.ownMessages(thread.SessionPath, childID, thread.SeedCount)
	thread.Claimed = reconcileSidechatClaims(sidecar.Claimed, own, sidecar.ClaimLog)
	thread.HasOwnTurn = sidechatHasUserMessage(own)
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
		thread.LiveReasoning = ""
		firstTurn := !thread.HasOwnTurn
		if !thread.Started {
			if thread.Title == sidechatNewTitle {
				thread.Title = sidechatTitle(next.Text)
			}
			thread.Started = true
		}
		thread.HasOwnTurn = true
		// 认领先入账再跑：官方视图的待发气泡靠这条账与落地消息对上。运行没能把
		// 消息写进 transcript（路由不可用等）时，收尾处把这条摘掉，后面的账不错位。
		thread.Claimed = append(thread.Claimed, sidechatClaim{
			ID: next.ID, Text: next.Text, StartedAt: time.Now().UnixMilli(),
		})
		// Persist the first-turn boundary decision before the model call:
		// a crash mid-run must not replay the boundary on cold resume.
		_ = s.writeSidecar(childID, thread)
		title, selection := thread.Title, thread.Selection
		sessionPath := thread.SessionPath
		s.mu.Unlock()

		usersBefore := s.countThreadUsers(sessionPath, childID)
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
				func(delta gaeaAgent.SidechatDelta) {
					s.mu.Lock()
					// 正文与思考各攒一路：官方转录把两路画成不同的流式行。
					live := &thread.LiveText
					if delta.Reasoning {
						live = &thread.LiveReasoning
					}
					*live += delta.Text
					if utf8.RuneCountInString(*live) > sidechatLiveTextLimit {
						runes := []rune(*live)
						*live = string(runes[len(runes)-sidechatLiveTextLimit:])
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
		thread.LiveReasoning = ""
		thread.LastError = messageOfSidechat(runErr)
		settleSidechatClaim(thread, next.ID, runErr,
			s.countThreadUsers(sessionPath, childID) > usersBefore)
		_ = s.writeSidecar(childID, thread)
		s.mu.Unlock()
		s.notifyThread(childID, false)
	}
}

// settleSidechatClaim 给一次认领记结局：消息落进了 transcript 就记起止与成败
// （官方转录据此出轮时长与错误行）；没落进就摘掉这条。
func settleSidechatClaim(thread *sidebarSidechatThread, id string, runErr error, landed bool) {
	for i := len(thread.Claimed) - 1; i >= 0; i-- {
		if thread.Claimed[i].ID != id {
			continue
		}
		if !landed {
			thread.Claimed = append(thread.Claimed[:i], thread.Claimed[i+1:]...)
			return
		}
		thread.Claimed[i].EndedAt = time.Now().UnixMilli()
		thread.Claimed[i].Error = messageOfSidechat(runErr)
		thread.Claimed[i].Aborted = sidechatAborted(runErr)
		return
	}
}

// sidechatAborted 判一次运行的失败是不是被读者中止（官方转录画「已停止」而不是
// 错误行）：取消走 ctx 取消，少数路径只留一句带「中止 / 中断」的文案。
func sidechatAborted(err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, context.Canceled) {
		return true
	}
	message := strings.ToLower(err.Error())
	for _, marker := range []string{"interrupt", "cancel", "中止", "中断"} {
		if strings.Contains(message, marker) {
			return true
		}
	}
	return false
}

// ownMessages 读线程 transcript 里种子之后的消息；读不了回 nil。
func (s *sidebarSidechatService) ownMessages(sessionPath, childID string, seedCount int) []SubagentTranscriptMessage {
	if s.app == nil {
		return nil
	}
	view, err := s.app.GaeaSubagentTranscript(sessionPath, childID)
	if err != nil {
		return nil
	}
	if seedCount > 0 && seedCount <= len(view.Messages) {
		return view.Messages[seedCount:]
	}
	if seedCount < 0 {
		return view.Messages
	}
	return view.Messages
}

// countThreadUsers 数线程 transcript 里 user 角色的消息条数（含种子）。
func (s *sidebarSidechatService) countThreadUsers(sessionPath, childID string) int {
	count := 0
	for _, message := range s.ownMessages(sessionPath, childID, 0) {
		if message.Role == string(gaeaProvider.RoleUser) {
			count++
		}
	}
	return count
}

// reconcileSidechatClaims 把认领账与线程现有消息对一遍。
//
// tracked=false 是认领账上线前建的旧线程：那时没有记过认领，按现有消息逐条补记
// （没有 messageId，这些消息早已落地，不需要去重；其中的运行时提醒分不出来，
// 与旧口径一致照当读者消息）。
//
// tracked=true 时只保留对得上消息的条目：认领后运行在写消息前就失败的那条对不上，
// 摘掉后轮序与 transcript 对齐。
func reconcileSidechatClaims(
	claims []sidechatClaim, own []SubagentTranscriptMessage, tracked bool,
) []sidechatClaim {
	messages := make([]SubagentTranscriptMessage, 0, len(own))
	for _, message := range own {
		if message.Role == string(gaeaProvider.RoleUser) && message.ToolCallID == "" {
			messages = append(messages, message)
		}
	}
	if !tracked {
		backfilled := make([]sidechatClaim, 0, len(messages))
		for _, message := range messages {
			_, text := splitSidechatBoundary(message.Content)
			backfilled = append(backfilled, sidechatClaim{Text: text})
		}
		return backfilled
	}
	kept := make([]sidechatClaim, 0, len(claims))
	cursor := 0
	for _, message := range messages {
		for j := cursor; j < len(claims) && j < cursor+sidechatClaimLookahead; j++ {
			if !sidechatClaimMatches(message.Content, claims[j].Text) {
				continue
			}
			kept = append(kept, claims[j])
			cursor = j + 1
			break
		}
	}
	return kept
}

func sidechatHasUserMessage(own []SubagentTranscriptMessage) bool {
	for _, message := range own {
		if message.Role == string(gaeaProvider.RoleUser) {
			return true
		}
	}
	return false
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
	s.mu.Lock()
	claimed := append([]sidechatClaim(nil), thread.Claimed...)
	running, liveText, liveReasoning := thread.Running, thread.LiveText, thread.LiveReasoning
	pending := make([]sidebarhost.SidechatPendingInput, 0, len(thread.Pending))
	for _, item := range thread.Pending {
		pending = append(pending, sidebarhost.SidechatPendingInput{
			ID: item.ID, Target: "next-turn", Text: item.Text, Removable: true,
		})
	}
	s.mu.Unlock()
	events, fork, progress := sidechatEventsOf(sidechatEventsInput{
		Messages: view.Messages, SeedCount: thread.SeedCount,
		Base:    sidechatCreatedAt(thread.SessionPath, childID),
		Claimed: claimed, Running: running, Now: time.Now().UnixMilli(),
	})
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
	live := []sidebarhost.SidechatEvent{}
	if running && (liveText != "" || liveReasoning != "") {
		tail := int64(0)
		if len(events) > 0 {
			tail = events[len(events)-1].Seq
		}
		live = sidechatLiveEvents(tail, time.Now().UnixMilli(), progress, liveText, liveReasoning)
	}
	return sidebarhost.SidechatEvents{
		Events: events, Live: live, Pending: pending, Truncated: truncated, Fork: fork,
	}, nil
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
		Claimed:         thread.Claimed,
		ClaimLog:        true,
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
