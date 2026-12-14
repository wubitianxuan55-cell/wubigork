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
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

// fileEditAfter 文件类证据卡的 after：绝对路径 + 改后文件内容哈希。回滚时按
// path 找文件、按 fileHash 判断「记录之后有没有被再改过」，再把基线快照整份盖回。
// （此前 after 塞的是纯文本摘要——不是合法 JSON，整张卡序列化失败被吞，从未落过账。）
type fileEditAfter struct {
	Path     string   `json:"path"`
	FileHash string   `json:"fileHash"`
	Applied  int      `json:"applied,omitempty"`
	Summary  []string `json:"summary,omitempty"`
}

// fileBaseline 写文件类工具的整文件基线快照（原始字节，落
// workRoot/.gaea/work/rollback/），回滚时整份盖回。快照写不出来即报错——这类
// 工具不设 confirm 闸的前提正是「动文件前有基线、可回滚」。
func fileBaseline(workRoot, path string) (string, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return "", fmt.Errorf("读基线快照失败（未动文件）: %w", err)
	}
	dir := filepath.Join(workRoot, ".gaea", "work", "rollback")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", fmt.Errorf("创建回滚目录失败（未动文件）: %w", err)
	}
	bp := filepath.Join(dir, fmt.Sprintf("xlsx-%d.before", time.Now().UnixNano()))
	if err := os.WriteFile(bp, raw, 0o644); err != nil {
		return "", fmt.Errorf("写基线快照失败（未动文件）: %w", err)
	}
	return bp, nil
}

// mustJSON 简单结构体的 JSON（字段全是基础类型，不会失败）。
func mustJSON(v any) json.RawMessage {
	b, _ := json.Marshal(v)
	return b
}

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

// resolveIn V4 builtin 同款路径解析（format_convert/doc_render/md_validate 迁入
// 的调用点原样保留）：绝对路径直通，相对路径 Join+Clean 锚 workRoot，不返回
// 错误（越界守卫按 V5 口径由 persona 路径纪律兜底）。
func resolveIn(root, want string) string {
	p, err := resolvePath(root, want)
	if err != nil {
		return want
	}
	return p
}
