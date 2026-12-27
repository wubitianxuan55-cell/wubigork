//go:build windows

package filetools

import (
	"os/exec"
	"syscall"
)

const createNoWindow = 0x08000000 // CREATE_NO_WINDOW

// hideBashWindow 防止子进程在 Windows 上弹出 cmd 黑框（markitdown 转换等）。
// HideWindow 隐藏窗口，CREATE_NO_WINDOW 阻止进程创建任何控制台。
//
// V4 源：internal/gaea/tool/builtin/hide_window_windows.go（只迁 hideBashWindow；
// Job Object 进程树收尾归 bash 工具，在 jobobject_windows.go——结构体布局已按
// winnt.h 修正，V4 原件的那份是错的）。
func hideBashWindow(cmd *exec.Cmd) {
	if cmd.SysProcAttr == nil {
		cmd.SysProcAttr = &syscall.SysProcAttr{}
	}
	cmd.SysProcAttr.HideWindow = true
	cmd.SysProcAttr.CreationFlags |= createNoWindow
}
