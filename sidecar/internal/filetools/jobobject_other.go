//go:build !windows

// jobobject_other.go — 非 Windows 平台的 Job Object no-op（2026-12-27 审计批）。
//
// V5 旁车只在 Windows 生产（Git Bash + Job Object 都属 Windows 面）；本件只为
// GOOS=linux 交叉构建可编译。进程树收尾在该平台降级：assignJobObjectCleanup
// 恒返回 ok=false，调用方退回 killProcessTree（其 POSIX 分支同为 no-op，
// 见 bashtool.go）——如实降级，不冒充已收树。
package filetools

import (
	"os/exec"
)

// assignJobObjectCleanup 非 Windows 为空操作：无 Job Object 可用，返回
// ok=false 让调用方走 taskkill/killProcessTree 兜底（POSIX 侧该兜底也是
// no-op，超时回执会如实说「进程树未收」）。
func assignJobObjectCleanup(cmd *exec.Cmd) (cleanup func(), ok bool) {
	return nil, false
}

// killOrphanTree 非 Windows 为空操作（PPID 孤儿快照扫尾是 Windows toolhelp
// 面；POSIX 侧进程组收尾未立项，收树降级为仅杀 bash 本体）。
func killOrphanTree(root int) {}
