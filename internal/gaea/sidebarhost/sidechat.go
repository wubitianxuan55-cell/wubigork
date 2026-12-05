package sidebarhost

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

// SidechatSelection 是一条侧聊线程下一轮使用的 provider/model 路线。
type SidechatSelection struct {
	Provider        string `json:"provider"`
	Model           string `json:"model"`
	ReasoningEffort string `json:"reasoningEffort,omitempty"`
}

type SidechatPendingInput struct {
	ID        string `json:"id"`
	Target    string `json:"target"`
	Text      string `json:"text"`
	Removable bool   `json:"removable,omitempty"`
}

type SidechatThreadInfo struct {
	Live            bool   `json:"live"`
	Status          string `json:"status,omitempty"`
	Provider        string `json:"provider,omitempty"`
	Model           string `json:"model,omitempty"`
	ReasoningEffort string `json:"reasoningEffort,omitempty"`
	Preset          string `json:"preset,omitempty"`
}

type SidechatEvent struct {
	Type      string         `json:"type"`
	Seq       int64          `json:"seq"`
	Time      int64          `json:"time"`
	Data      map[string]any `json:"data"`
	SurfaceOp string         `json:"surfaceOp,omitempty"`
}

type SidechatForkPoint struct {
	CutSeq    int64         `json:"cutSeq"`
	User      *SidechatPart `json:"user,omitempty"`
	Assistant *SidechatPart `json:"assistant,omitempty"`
}

type SidechatPart struct {
	Seq       int64  `json:"seq"`
	Text      string `json:"text"`
	MessageID string `json:"messageId,omitempty"`
}

type SidechatEvents struct {
	Events    []SidechatEvent        `json:"events"`
	Live      []SidechatEvent        `json:"live"`
	Pending   []SidechatPendingInput `json:"pending"`
	Truncated bool                   `json:"truncated,omitempty"`
	Fork      *SidechatForkPoint     `json:"fork,omitempty"`
}

type SidechatModelInfo struct {
	ID          string `json:"id"`
	Name        string `json:"name,omitempty"`
	Description string `json:"description,omitempty"`
}

type SidechatModelGroup struct {
	ID     string              `json:"id"`
	Name   string              `json:"name,omitempty"`
	Models []SidechatModelInfo `json:"models"`
}

type SidechatModelCatalog struct {
	Available bool                 `json:"available"`
	Default   *SidechatSelection   `json:"default,omitempty"`
	Groups    []SidechatModelGroup `json:"groups"`
	Failures  []map[string]any     `json:"failures"`
}

// SidechatService is the app-side side-chat transport. Implementing the
// transcript store here keeps HTTP wire validation in the host while the
// actual agent/thread lifecycle stays in package app.
type SidechatService interface {
	SetNotifier(func(threadID string, running bool))
	Start(ctx context.Context, parentSessionID, question string) (string, error)
	Prompt(ctx context.Context, parentSessionID, childID, text string) (string, error)
	Cancel(ctx context.Context, parentSessionID, childID string) error
	Dispose(ctx context.Context, parentSessionID, childID string) error
	Info(ctx context.Context, parentSessionID, childID string) (SidechatThreadInfo, error)
	Events(ctx context.Context, parentSessionID, childID string, afterSeq int64) (SidechatEvents, error)
	Dequeue(ctx context.Context, parentSessionID, childID, messageID string) (int, error)
	Models(ctx context.Context, parentSessionID string) SidechatModelCatalog
	Model(ctx context.Context, parentSessionID, childID, provider, model, reasoningEffort string) (SidechatSelection, error)
}

func (h *Host) sidechatParent(childID string) (string, bool) {
	if parent, ok := h.sidechatRoots.Load(childID); ok {
		return parent.(string), true
	}
	h.subagentsMu.Lock()
	defer h.subagentsMu.Unlock()
	for parent, members := range h.subagentsBySession {
		for _, member := range members {
			if member.ID == childID {
				h.sidechatRoots.Store(childID, parent)
				return parent, true
			}
		}
	}
	return "", false
}

func (h *Host) requireSidechat() (SidechatService, error) {
	if h.opts.Sidechat == nil {
		return nil, newError("sidechat-error", "the side-chat service is unavailable", http.StatusServiceUnavailable)
	}
	return h.opts.Sidechat, nil
}

func (h *Host) sidechatStart(ctx context.Context, p payload) (any, error) {
	service, err := h.requireSidechat()
	if err != nil {
		return nil, err
	}
	sessionID, err := requireString(p, "sessionId")
	if err != nil {
		return nil, err
	}
	childID, err := service.Start(ctx, sessionID, strings.TrimSpace(p.text("question")))
	if err != nil {
		return nil, newError("sidechat-error", err.Error(), http.StatusInternalServerError)
	}
	h.sidechatRoots.Store(childID, sessionID)
	h.sidechatChanged(childID, false)
	return map[string]any{"childId": childID}, nil
}

func (h *Host) sidechatPrompt(ctx context.Context, p payload) (any, error) {
	service, err := h.requireSidechat()
	if err != nil {
		return nil, err
	}
	childID, err := requireString(p, "childId")
	if err != nil {
		return nil, err
	}
	if images, ok := p["images"].([]any); ok && len(images) > 0 {
		return nil, newError("bad-request", "side-chat image input is not supported by this host", http.StatusBadRequest)
	}
	text, err := requireString(p, "text")
	if err != nil {
		return nil, err
	}
	parent, ok := h.sidechatParent(childID)
	if !ok {
		return nil, newError("sidechat-error", "side-chat parent session is unknown", http.StatusConflict)
	}
	messageID, err := service.Prompt(ctx, parent, childID, text)
	if err != nil {
		return nil, newError("sidechat-error", err.Error(), http.StatusInternalServerError)
	}
	return map[string]any{"accepted": true, "messageId": messageID}, nil
}

func (h *Host) sidechatCancel(ctx context.Context, p payload) (any, error) {
	service, err := h.requireSidechat()
	if err != nil {
		return nil, err
	}
	childID, err := requireString(p, "childId")
	if err != nil {
		return nil, err
	}
	parent, ok := h.sidechatParent(childID)
	if !ok {
		return nil, newError("sidechat-error", "side-chat parent session is unknown", http.StatusConflict)
	}
	if err := service.Cancel(ctx, parent, childID); err != nil {
		return nil, newError("sidechat-error", err.Error(), http.StatusInternalServerError)
	}
	return map[string]any{"accepted": true}, nil
}

func (h *Host) sidechatDispose(ctx context.Context, p payload) (any, error) {
	service, err := h.requireSidechat()
	if err != nil {
		return nil, err
	}
	childID, err := requireString(p, "childId")
	if err != nil {
		return nil, err
	}
	parent, ok := h.sidechatParent(childID)
	if !ok {
		return nil, newError("sidechat-error", "side-chat parent session is unknown", http.StatusConflict)
	}
	if err := service.Dispose(ctx, parent, childID); err != nil {
		return nil, newError("sidechat-error", err.Error(), http.StatusInternalServerError)
	}
	return map[string]any{"accepted": true}, nil
}

func (h *Host) sidechatInfo(ctx context.Context, p payload) (any, error) {
	service, err := h.requireSidechat()
	if err != nil {
		return nil, err
	}
	childID, err := requireString(p, "childId")
	if err != nil {
		return nil, err
	}
	parent, ok := h.sidechatParent(childID)
	if !ok {
		return nil, newError("sidechat-error", "side-chat parent session is unknown", http.StatusConflict)
	}
	info, err := service.Info(ctx, parent, childID)
	if err != nil {
		return nil, newError("sidechat-error", err.Error(), http.StatusBadGateway)
	}
	if info.Preset == "" {
		info.Preset = "sidechat"
	}
	return info, nil
}

func (h *Host) sidechatEvents(ctx context.Context, p payload) (any, error) {
	service, err := h.requireSidechat()
	if err != nil {
		return nil, err
	}
	childID, err := requireString(p, "childId")
	if err != nil {
		return nil, err
	}
	parent, ok := h.sidechatParent(childID)
	if !ok {
		return nil, newError("sidechat-error", "side-chat parent session is unknown", http.StatusConflict)
	}
	after := int64(0)
	if raw, ok := p.number("afterSeq"); ok && raw >= 0 {
		after = int64(raw)
	}
	events, err := service.Events(ctx, parent, childID, after)
	if err != nil {
		return nil, newError("sidechat-error", err.Error(), http.StatusBadGateway)
	}
	if events.Events == nil {
		events.Events = []SidechatEvent{}
	}
	if events.Live == nil {
		events.Live = []SidechatEvent{}
	}
	if events.Pending == nil {
		events.Pending = []SidechatPendingInput{}
	}
	return events, nil
}

func (h *Host) sidechatDequeue(ctx context.Context, p payload) (any, error) {
	service, err := h.requireSidechat()
	if err != nil {
		return nil, err
	}
	childID, err := requireString(p, "childId")
	if err != nil {
		return nil, err
	}
	parent, ok := h.sidechatParent(childID)
	if !ok {
		return nil, newError("sidechat-error", "side-chat parent session is unknown", http.StatusConflict)
	}
	removed, err := service.Dequeue(ctx, parent, childID, strings.TrimSpace(p.text("messageId")))
	if err != nil {
		return nil, newError("sidechat-error", err.Error(), http.StatusInternalServerError)
	}
	return map[string]any{"accepted": true, "removed": removed}, nil
}

func (h *Host) sidechatModels(ctx context.Context, p payload) (any, error) {
	service, err := h.requireSidechat()
	if err != nil {
		return nil, err
	}
	catalog := service.Models(ctx, p.text("sessionId"))
	if catalog.Groups == nil {
		catalog.Groups = []SidechatModelGroup{}
	}
	if catalog.Failures == nil {
		catalog.Failures = []map[string]any{}
	}
	return catalog, nil
}

func (h *Host) sidechatModel(ctx context.Context, p payload) (any, error) {
	service, err := h.requireSidechat()
	if err != nil {
		return nil, err
	}
	childID, err := requireString(p, "childId")
	if err != nil {
		return nil, err
	}
	provider, err := requireString(p, "provider")
	if err != nil {
		return nil, err
	}
	model, err := requireString(p, "model")
	if err != nil {
		return nil, err
	}
	parent, ok := h.sidechatParent(childID)
	if !ok {
		return nil, newError("sidechat-error", "side-chat parent session is unknown", http.StatusConflict)
	}
	selection, err := service.Model(ctx, parent, childID, provider, model, strings.TrimSpace(p.text("reasoningEffort")))
	if err != nil {
		return nil, newError("sidechat-error", err.Error(), http.StatusBadRequest)
	}
	return map[string]any{"accepted": true, "selection": selection}, nil
}

const sidechatNoticeDelay = 60 * time.Millisecond

type sidechatSocket struct {
	conn     *websocket.Conn
	writeMu  sync.Mutex
	mu       sync.Mutex
	watched  map[string]bool
	timers   map[string]*time.Timer
	closed   bool
	onClosed func(*sidechatSocket)
}

func newSidechatSocket(conn *websocket.Conn, onClosed func(*sidechatSocket)) *sidechatSocket {
	return &sidechatSocket{
		conn: conn, watched: map[string]bool{}, timers: map[string]*time.Timer{},
		onClosed: onClosed,
	}
}

func (s *sidechatSocket) watch(frame []byte) {
	var value struct {
		Op        string   `json:"op"`
		ThreadIDs []string `json:"threadIds"`
	}
	if json.Unmarshal(frame, &value) != nil || value.Op != "watch" {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.watched = map[string]bool{}
	for _, id := range value.ThreadIDs {
		if strings.TrimSpace(id) != "" && len(s.watched) < 64 {
			s.watched[id] = true
		}
	}
	for id, timer := range s.timers {
		if !s.watched[id] {
			timer.Stop()
			delete(s.timers, id)
		}
	}
}

func (s *sidechatSocket) notify(threadID string) {
	s.mu.Lock()
	if s.closed || !s.watched[threadID] || s.timers[threadID] != nil {
		s.mu.Unlock()
		return
	}
	s.timers[threadID] = time.AfterFunc(sidechatNoticeDelay, func() {
		s.mu.Lock()
		delete(s.timers, threadID)
		active := !s.closed && s.watched[threadID]
		s.mu.Unlock()
		if active {
			s.send(threadID)
		}
	})
	s.mu.Unlock()
}

func (s *sidechatSocket) send(threadID string) {
	s.writeMu.Lock()
	defer s.writeMu.Unlock()
	_ = s.conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
	_ = s.conn.WriteJSON(map[string]any{"threadId": threadID})
}

func (s *sidechatSocket) close() {
	s.mu.Lock()
	if s.closed {
		s.mu.Unlock()
		return
	}
	s.closed = true
	timers := s.timers
	s.timers = map[string]*time.Timer{}
	s.mu.Unlock()
	for _, timer := range timers {
		timer.Stop()
	}
	s.onClosed(s)
}

type sidechatHub struct {
	mu      sync.Mutex
	sockets map[*sidechatSocket]bool
}

func newSidechatHub() *sidechatHub {
	return &sidechatHub{sockets: map[*sidechatSocket]bool{}}
}

func (h *sidechatHub) attach(conn *websocket.Conn) *sidechatSocket {
	var socket *sidechatSocket
	socket = newSidechatSocket(conn, func(closed *sidechatSocket) {
		h.mu.Lock()
		delete(h.sockets, closed)
		h.mu.Unlock()
	})
	h.mu.Lock()
	h.sockets[socket] = true
	h.mu.Unlock()
	return socket
}

func (h *sidechatHub) notify(threadID string) {
	h.mu.Lock()
	sockets := make([]*sidechatSocket, 0, len(h.sockets))
	for socket := range h.sockets {
		sockets = append(sockets, socket)
	}
	h.mu.Unlock()
	for _, socket := range sockets {
		socket.notify(threadID)
	}
}

func (h *Host) notifySidechat(threadID string, _ bool) {
	if h.sidechatHub != nil {
		h.sidechatHub.notify(threadID)
	}
}

func (h *Host) sidechatChanged(threadID string, running bool) {
	h.notifySidechat(threadID, running)
}

func (h *Host) handleSidechatWS(w http.ResponseWriter, r *http.Request) {
	conn, err := h.upgrade(w, r)
	if err != nil {
		return
	}
	defer func() { _ = conn.Close() }()
	socket := h.sidechatHub.attach(conn)
	defer socket.close()
	for {
		_, data, err := conn.ReadMessage()
		if err != nil {
			return
		}
		socket.watch(data)
	}
}
