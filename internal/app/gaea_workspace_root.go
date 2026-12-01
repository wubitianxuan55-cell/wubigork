package app

import "github.com/gaea/gaea/internal/gaea/tool"

// gaea_workspace_root.go — 把「当前会话工作区」注入工具层（2026-12-01）。
//
// 代理 todo 持久化（builtin/todo.go）与 compaction 时的进度回读（agent/compact_util.go）
// 此前按进程 cwd 向上找 .gaea/。壳从开发仓目录被拉起（装机脚本 -Launch、冒烟脚本都在
// 仓根跑）之后，办公代理的 todo_write 把开发仓的 .gaea/todos.md——项目长期记忆——整个
// 覆盖（2026-12-01 025B 入库会话的 5 行待办顶掉了整份任务进度）。这里把 gaeaCwd
// （配置的工作区 → 走查沙箱 → 进程 cwd）交给工具层当唯一真源，与文件读写、载荷文件、
// 会话日志的落点同一口径。
func init() {
	tool.SetWorkspaceResolver(gaeaCwd)
}
