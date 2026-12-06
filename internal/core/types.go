// Package core — 内核：桌面 agent 的文件读写、任务状态与操作类型。平迁自
// internal/office/types.go（逐行等价，语义零变化）。
package core

// AgentJobState 任务状态
type AgentJobState struct {
	SessionID string `json:"sessionId"`
	Phase     string `json:"phase"`
	Label     string `json:"label"`
	Active    bool   `json:"active"`
	Error     string `json:"error,omitempty"`
}

// DesktopAgentAction 桌面 agent 操作类型
type DesktopAgentAction string

const (
	ActionReadText   DesktopAgentAction = "read_text"
	ActionListFolder DesktopAgentAction = "list_folder"
	ActionSearchFile DesktopAgentAction = "search_file"
	ActionStatFile   DesktopAgentAction = "stat_file"
	ActionOpenFile   DesktopAgentAction = "open_file"
	ActionCopyFile   DesktopAgentAction = "copy_file"
	ActionMoveFile   DesktopAgentAction = "move_file"
	ActionDeleteFile DesktopAgentAction = "delete_file"
	ActionCreateDir  DesktopAgentAction = "create_dir"
	ActionWriteFile  DesktopAgentAction = "write_file"
	ActionWebSearch  DesktopAgentAction = "web_search"
	ActionWebFetch   DesktopAgentAction = "web_fetch"
)
