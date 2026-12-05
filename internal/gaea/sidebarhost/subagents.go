package sidebarhost

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"unicode/utf8"
)

type subagentMember struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Status   string `json:"status"`
	Task     string `json:"task,omitempty"`
	Model    string `json:"model,omitempty"`
	Mode     string `json:"mode,omitempty"`
	ParentID string `json:"parentId,omitempty"`
	FirstTs  int64  `json:"firstTs,omitempty"`
	LastTs   int64  `json:"lastTs,omitempty"`
	LastText string `json:"lastText,omitempty"`
	LastTool string `json:"lastTool,omitempty"`
}

type subagentSetPayload struct {
	Members []subagentMember `json:"members"`
}

const (
	subagentMemberLimit = 500
	subagentTextLimit   = 400
	subagentToolLimit   = 160
)

func truncateRunes(value string, limit int) string {
	value = strings.TrimSpace(value)
	if utf8.RuneCountInString(value) <= limit {
		return value
	}
	runes := []rune(value)
	return strings.TrimSpace(string(runes[:limit-1])) + "…"
}

// SetSessionSubagents 接前端按会话推来的子代理快照。它是纯数据面的最新快照，
// 不做持久化；会话不存在或输入损坏时如实拒绝。
func (h *Host) SetSessionSubagents(sessionID, raw string) error {
	if strings.TrimSpace(sessionID) == "" {
		return fmt.Errorf("session id is required")
	}
	if strings.TrimSpace(raw) == "" {
		raw = `{"members":[]}`
	}
	var payload subagentSetPayload
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		return fmt.Errorf("invalid subagent payload: %w", err)
	}
	if len(payload.Members) > subagentMemberLimit {
		return fmt.Errorf("too many subagents (%d; limit %d)", len(payload.Members), subagentMemberLimit)
	}
	seen := map[string]bool{}
	members := make([]subagentMember, 0, len(payload.Members))
	for _, member := range payload.Members {
		member.ID = strings.TrimSpace(member.ID)
		if member.ID == "" || seen[member.ID] {
			continue
		}
		seen[member.ID] = true
		member.Name = truncateRunes(member.Name, subagentTextLimit)
		if member.Name == "" {
			member.Name = member.ID
		}
		member.Task = truncateRunes(member.Task, subagentTextLimit)
		member.Model = truncateRunes(member.Model, subagentToolLimit)
		member.LastText = truncateRunes(member.LastText, subagentTextLimit)
		member.LastTool = truncateRunes(member.LastTool, subagentToolLimit)
		member.ParentID = strings.TrimSpace(member.ParentID)
		members = append(members, member)
	}
	h.subagentsMu.Lock()
	h.subagentsBySession[sessionID] = members
	h.subagentsMu.Unlock()
	return nil
}

func (h *Host) subagentsLive(_ context.Context, p payload) (any, error) {
	root, err := requireString(p, "rootSessionId")
	if err != nil {
		return nil, err
	}
	if err := h.requireRegisteredSession(root); err != nil {
		return nil, err
	}
	h.subagentsMu.Lock()
	members := append([]subagentMember(nil), h.subagentsBySession[root]...)
	h.subagentsMu.Unlock()
	live := map[string]any{root: map[string]any{}}
	for _, member := range members {
		running := member.Status == "running"
		view := map[string]any{"running": running}
		text := member.LastText
		if text == "" {
			text = member.LastTool
		}
		if text != "" {
			view["text"] = text
		}
		if member.LastTs > 0 {
			view["lastEventTime"] = member.LastTs * 1000
		}
		if running {
			summary := map[string]any{
				"counts":        []any{},
				"running":       "tools",
				"runningDetail": truncateRunes(member.LastTool, subagentToolLimit),
			}
			if member.LastTool == "" {
				summary["preparing"] = true
			}
			view["summary"] = summary
		}
		live[member.ID] = view
	}
	return map[string]any{"live": live}, nil
}

// PushAgentOpenForSession 把 sidebar_open 的工具动作转成官方 agent-opens 帧。
// locate 是 gaea 的扩展值：文件定位到它的父目录文件窗口，目录直接作为根。
func (h *Host) PushAgentOpenForSession(sessionID, kind, target, title string) error {
	sessionID = strings.TrimSpace(sessionID)
	kind = strings.ToLower(strings.TrimSpace(kind))
	target = strings.TrimSpace(target)
	if sessionID == "" || target == "" {
		return fmt.Errorf("session id and target are required")
	}
	wireKind := kind
	switch kind {
	case "url":
		parsed, err := url.Parse(target)
		if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
			return fmt.Errorf("url must be an absolute http(s) URL")
		}
		if strings.TrimSpace(title) == "" {
			title = parsed.Hostname()
		}
	case "file", "folder", "locate":
		cwd, err := h.sessionCwd(sessionID, "")
		if err != nil {
			return err
		}
		absolute, err := resolveTarget(cwd, target)
		if err != nil {
			return err
		}
		if !withinDir(cwd, absolute) {
			return fmt.Errorf("target is outside the session workspace")
		}
		info, err := osStat(absolute)
		if err != nil {
			return err
		}
		switch kind {
		case "file":
			if !info.Mode().IsRegular() {
				return fmt.Errorf("target is not a file")
			}
			wireKind = "file"
		case "folder":
			if !info.IsDir() {
				return fmt.Errorf("target is not a folder")
			}
			wireKind = "folder"
		case "locate":
			if info.Mode().IsRegular() {
				absolute = filepath.Dir(absolute)
			} else if !info.IsDir() {
				return fmt.Errorf("target is not a file or folder")
			}
			if !withinDir(cwd, absolute) {
				return fmt.Errorf("target parent is outside the session workspace")
			}
			wireKind = "folder"
		}
		target = absolute
		if strings.TrimSpace(title) == "" {
			title = filepath.Base(absolute)
		}
	default:
		return fmt.Errorf("kind must be file, folder, locate, or url")
	}
	if strings.TrimSpace(title) == "" {
		title = filepath.Base(target)
	}
	request, err := json.Marshal(map[string]any{
		"id":        archiveID(),
		"sessionId": sessionID,
		"kind":      wireKind,
		"target":    target,
		"title":     title,
	})
	if err != nil {
		return err
	}
	h.PushAgentOpen(sessionID, request)
	return nil
}

// osStat 是测试替身缝；生产直接 os.Stat。
var osStat = os.Stat
