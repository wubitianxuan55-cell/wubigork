package builtin

import (
	"github.com/gaea/gaea/internal/gaea/sandbox"
	"github.com/gaea/gaea/internal/gaea/tool"
	"github.com/gaea/gaea/internal/netclient"
)

// Workspace builds a built-in tool set bound to a working directory, so several
// agents can run concurrently with independent path roots — a desktop front-end
// opening one tab per project, say. The process working directory is global and
// cannot be made per-agent (os.Chdir is process-wide), so each tool instead
// resolves relative paths against this directory and bash runs in it.
//
// Dir is that directory (empty yields process-cwd tools, byte-identical to the
// compile-time built-ins). WriteRoots confines the file-writers (as
// ConfineWriters); when empty and Dir is set, Dir itself becomes the sole write
// root, so writes stay inside the project by default. Bash is the OS-sandbox
// spec for the bash tool (as ConfineBash).
type Workspace struct {
	Dir        string
	WriteRoots []string
	Bash       sandbox.Spec
	ProxySpec  netclient.ProxySpec
}

// Tools returns the built-in tools bound to the workspace, ready to Add to a
// per-run tool.Registry. An empty enabled list yields every built-in; otherwise
// only the named ones are returned (unknown names are ignored). This is the
// per-workspace analogue of the cli's process-cwd assembly — a desktop driver
// calls it once per agent instead of relying on the global working directory.
func (w Workspace) Tools(enabled ...string) []tool.Tool {
	writeRoots := w.WriteRoots
	if len(writeRoots) == 0 && w.Dir != "" {
		writeRoots = []string{w.Dir}
	}
	roots := realRoots(writeRoots)
	// bash 会话状态锚（v4.378）：每次装配一枚，同一注册表内的 bash 调用共享
	// cwd/env（含 task 子代理——与父共用一个「终端」的语义）；会话切换由
	// controller 经 ResetSessionState 整体重置。
	st := newShellState()

	all := []tool.Tool{
		readFile{workDir: w.Dir},
		writeFile{workDir: w.Dir, roots: roots},
		editFile{workDir: w.Dir, roots: roots},
		moveFile{workDir: w.Dir, roots: roots},
		grepTool{workDir: w.Dir},
		bash{workDir: w.Dir, sb: w.Bash, st: st},
		listDir{workDir: w.Dir},
		formatConvert{workDir: w.Dir},
		chartGen{workDir: w.Dir},
		echartRender{workDir: w.Dir},
		diagramGen{workDir: w.Dir},
		sitePlan{workDir: w.Dir},
		visionTool{workDir: w.Dir},
		docRender{workDir: w.Dir},
		quarantineList{workDir: w.Dir},
		screenCapture{workDir: w.Dir},
		// 只读件同样要绑工作区：漏绑的实例 workDir 为空，相对路径按进程 cwd
		// 解析，过读边界时被判「outside readable roots」（2026-11-26 造价反馈
		// 三批：md_validate 校验 .gaea/exports/ 下的交付文档，太原、旺平两场
		// 各白耗一次，换绝对路径才过；cad_ask 同病同根）。
		mdValidate{workDir: w.Dir},
		cadAsk{workDir: w.Dir},
		webFetch{proxySpec: w.ProxySpec},
		sidebarOpen{root: w.Dir},
		scheduleGet{workDir: w.Dir},
		scheduleApply{workDir: w.Dir, roots: roots},
		scheduleAnalyze{workDir: w.Dir},
		// proposal 三件的相对路径都按工作区解析：save 的 source_file、update 的
		// 正文图片托管根（AssetBaseDir）、export 的 output 落点。2026-12-06 审计
		// （GA3-01）：此前清单只有 save，update / export 在生产里 workDir 恒为空——
		// 测试手工构造 {workDir: dir} 所以全绿。TestWorkspaceBindsEveryWorkDirTool
		// 现在机械守着这张清单。
		proposalSaveTool{workDir: w.Dir},
		proposalUpdateTool{workDir: w.Dir},
		proposalExportTool{workDir: w.Dir},
	}
	if len(enabled) == 0 {
		return all
	}
	want := make(map[string]bool, len(enabled))
	for _, n := range enabled {
		want[n] = true
	}
	out := make([]tool.Tool, 0, len(enabled))
	for _, t := range all {
		if want[t.Name()] {
			out = append(out, t)
		}
	}
	return out
}
