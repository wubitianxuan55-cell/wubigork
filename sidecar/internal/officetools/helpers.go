// Package officetools — 办公 xlsx 工具三件（xlsx_apply / xlsx_recalc / xlsx_audit）
// 的旁车移植层，服务造价样表的两道门工作流。
//
// V4 源：internal/app/{office_tools.go gaea_xlsx_edit.go xlsx_recalc_tool.go
// xlsx_audit_tool.go}（2026-12-12 版）。逐字移植，仅重接线宿主缝：
//   - gaeaCwd()/wspath.ResolveRelWithin → xlsxResolvePath（绝对路径直通——P1-①
//     同款口径；相对路径锚 workRoot 兜底）；
//   - appendOfficeEvidence/appendXlsxEvidence → 注入的 evidence.Recorder；
//   - t.a.GaeaXlsx* 绑定方法的实体（xlsxedit 包调用）内联为本包函数；
//   - xlsxpreview.Render（V4 前端预览）不迁——MCP 口不消费预览 JSON。
//
// 闸语义（与 V4 对齐）：三个工具不设 confirm 拒写——文件操作可恢复
// （apply/reclac 落基线快照+证据卡，删除类不在本族）；DB 类写入的 confirm 闸
// 在 costtools/costlib。证据卡分工见 internal/xlog（运维）与 internal/evidence（审计）。
package officetools

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

// resolvePath 文件参数解析（P1-① 口径）：绝对路径=显式意图直通；相对路径锚
// workRoot 兜底（会话工作区随项目任意，静态根防不住也不该防）。
func resolvePath(root, want string) (string, error) {
	if strings.TrimSpace(root) == "" {
		return "", fmt.Errorf("工作区根目录为空")
	}
	absRoot, err := filepath.Abs(root)
	if err != nil {
		return "", fmt.Errorf("根目录解析失败 %q: %w", root, err)
	}
	slashed := filepath.FromSlash(strings.TrimSpace(want))
	if !filepath.IsAbs(slashed) {
		slashed = filepath.Join(absRoot, slashed)
	}
	return filepath.Clean(slashed), nil
}

// translateShellPath bash 方言路径翻译（V4 officeTranslateShellPath 同款）：
// /d/foo → D:\foo；/tmp/... → 系统 TEMP；D:/x → D:\x。非 Windows 原样。
func isWindows() bool { return runtime.GOOS == "windows" }

func translateShellPath(raw string) string {
	p := strings.TrimSpace(raw)
	if p == "" || !isWindows() {
		return p
	}
	if p == "/tmp" || strings.HasPrefix(p, "/tmp/") {
		return filepath.Join(os.TempDir(), filepath.FromSlash(strings.TrimPrefix(p, "/tmp")))
	}
	if len(p) >= 3 && p[0] == '/' && p[2] == '/' {
		if c := p[1]; c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' {
			return strings.ToUpper(string(c)) + ":" + strings.ReplaceAll(p[2:], "/", "\\")
		}
	}
	if vol := filepath.VolumeName(p); len(vol) == 2 && vol[1] == ':' && strings.Contains(p, "/") {
		return filepath.Clean(filepath.FromSlash(p))
	}
	return p
}
