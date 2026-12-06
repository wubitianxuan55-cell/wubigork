package builtin

import (
	"reflect"
	"testing"

	"github.com/gaea/gaea/internal/gaea/tool"
)

// TestWorkspaceBindsEveryWorkDirTool —— 装配守卫（2026-12-06 审计 GA3-01 / GA3-03）：
// 桌面端（boot.addBuiltins）先装 RegisterBuiltin 的零值实例，再用 Workspace.Tools()
// 的同类型实例替换。清单是手维护的，漏一行那个工具在生产里 workDir 恒为空——
// 相对路径按进程 cwd 解析、过边界时被判 outside roots（proposal_update /
// proposal_export 漏绑；此前 md_validate / cad_ask 同病同根）。
// 规矩改成机械的：凡是自带 workDir 字段的内建工具，Workspace.Tools() 必须给一份
// 绑上了工作区的同类型实例。新增带 workDir 的工具而忘了进清单，这里直接红。
func TestWorkspaceBindsEveryWorkDirTool(t *testing.T) {
	dir := t.TempDir()
	bound := map[reflect.Type]string{}
	for _, tl := range (Workspace{Dir: dir}).Tools() {
		if wd, ok := workDirFieldOf(tl); ok {
			bound[baseTypeOf(tl)] = wd
		}
	}
	for _, b := range tool.Builtins() {
		if _, ok := workDirFieldOf(b); !ok {
			continue
		}
		wd, inList := bound[baseTypeOf(b)]
		if !inList {
			t.Errorf("%s 自带 workDir 字段，但 Workspace.Tools() 清单里没有它的实例——生产实例 workDir 恒为空，相对路径按进程 cwd 解析", b.Name())
			continue
		}
		if wd != dir {
			t.Errorf("%s 在 Workspace.Tools() 里的 workDir=%q，未绑工作区 %q", b.Name(), wd, dir)
		}
	}
}

// workDirFieldOf 取工具实例（值或指针）上的字符串字段 workDir。
func workDirFieldOf(x any) (string, bool) {
	v := reflect.ValueOf(x)
	if v.Kind() == reflect.Pointer {
		if v.IsNil() {
			return "", false
		}
		v = v.Elem()
	}
	if v.Kind() != reflect.Struct {
		return "", false
	}
	f := v.FieldByName("workDir")
	if !f.IsValid() || f.Kind() != reflect.String {
		return "", false
	}
	return f.String(), true
}

func baseTypeOf(x any) reflect.Type {
	t := reflect.TypeOf(x)
	if t.Kind() == reflect.Pointer {
		t = t.Elem()
	}
	return t
}
