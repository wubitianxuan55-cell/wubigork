package tool

// workspace_root.go — 会话工作区根目录的注入点（2026-12-01）。
//
// builtin / agent 里按「工作区」落盘的东西（代理 todo 持久化 .gaea/agent-todos.md）此前用
// os.Getwd() 向上找 .gaea/：进程 cwd 继承自启动者，从开发仓目录里拉起壳（装机脚本
// -Launch、冒烟脚本都从仓根跑）之后，办公代理每次 todo_write 都把开发仓的 .gaea/todos.md
// ——项目长期记忆——整个覆盖。v4.27.4 把 progress.md 改名 todos.md 只躲了文件名，没躲开
// 目录，2026-12-01 再犯（025B 入库会话的 5 行待办顶掉了整份任务进度）。宿主启动时把「当前
// 工作区」（app 的 gaeaCwd：配置的工作区 → 走查沙箱 → 进程 cwd）注进来；没注入时维持旧行为。

import (
	"strings"
	"sync/atomic"
)

// WorkspaceRootResolver 返回当前会话的工作区根目录（空=未知，调用方回退旧行为）。
type WorkspaceRootResolver func() string

var workspaceRootResolver atomic.Pointer[WorkspaceRootResolver]

// SetWorkspaceResolver 注入工作区解析器（宿主启动时调一次；nil = 清除，回到按进程 cwd 找）。
func SetWorkspaceResolver(r WorkspaceRootResolver) {
	if r == nil {
		workspaceRootResolver.Store(nil)
		return
	}
	workspaceRootResolver.Store(&r)
}

// WorkspaceRoot 当前会话的工作区根目录；未注入或解析为空时返回 ""。
func WorkspaceRoot() string {
	if p := workspaceRootResolver.Load(); p != nil {
		return strings.TrimSpace((*p)())
	}
	return ""
}
