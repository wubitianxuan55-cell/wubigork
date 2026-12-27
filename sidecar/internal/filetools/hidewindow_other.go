//go:build !windows

package filetools

import (
	"os/exec"
)

// hideBashWindow 在非 Windows 平台为空操作。
//
// V4 源：internal/gaea/tool/builtin/hide_window_other.go（只迁 hideBashWindow）。
func hideBashWindow(cmd *exec.Cmd) {}
