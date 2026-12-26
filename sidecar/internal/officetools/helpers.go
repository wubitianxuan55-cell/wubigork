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
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"gaea-sidecar/internal/wspath"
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

// ── 本次调用的工作区锚（2026-12-24 太化南厂基坑支护实测反馈 1.1）──────────────
//
// 旁车是宿主开机拉起的常驻单例，MCP 链不送会话 cwd：构造时注入的 workRoot 在
// 生产上是启动根（宿主根 C:\AI\Gaea），不是会话工作区。技能让模型写
// 「方案/交付/x.docx」这类工作区相对路径，文件就落到了宿主根下（当晚调用日志：
// 22:44:43 longdoc_build 回执成功，3 秒后 doc_render 按会话工作区的绝对路径去读
// → 文件不存在；自定义模板放在会话工作区 .gaea/templates/ 下 → 「不支持的模板」）。
//
// 规矩：相对路径的锚只来自本次调用的参数——显式 workspace > keys 里第一个能
// 推出工作区的绝对路径（wspath.InferWorkspace：向上找含 .gaea 且带工作区特征
// 的祖先）。读与原地改：推不出时退回启动根（根不对=「不存在」报错，不会写错
// 地方）。新文件落点：推不出即拒——不静默落别处。进程级不留「上次的工作区」：
// 常驻单例同时服务多个会话，粘住上一次会把 B 会话的文件写进 A 会话的工作区。

// ErrNoWorkspace 相对路径无法定位：本次调用推不出会话工作区。
var ErrNoWorkspace = errors.New("相对路径无法定位会话工作区")

type pathBase struct {
	boot  string // 启动根（构造注入；生产=宿主根）
	ws    string // 本次调用推出的工作区锚；空=推不出
	badWs string // 调用方给了 workspace 但不是绝对路径（新文件落点据此报错）
}

// newPathBase 从调用参数推工作区锚（规则见 wspath.CallAnchor）。keys 依序取
// 第一个能推出工作区的绝对路径。
func newPathBase(boot string, args json.RawMessage, keys ...string) pathBase {
	ws, bad := wspath.CallAnchor(args, keys...)
	return pathBase{boot: strings.TrimSpace(boot), ws: ws, badWs: bad}
}

// read 读 / 原地改的路径解析：绝对直通；相对=工作区锚 > 启动根 > 原样。
func (b pathBase) read(raw string) string {
	q := strings.TrimSpace(raw)
	if q == "" {
		return ""
	}
	fromSlash := filepath.FromSlash(q)
	if filepath.IsAbs(fromSlash) {
		return filepath.Clean(fromSlash)
	}
	if b.ws != "" {
		return filepath.Join(b.ws, fromSlash)
	}
	if b.boot != "" {
		return filepath.Join(b.boot, fromSlash)
	}
	return q
}

// writeNew 新文件落点的路径解析：绝对直通；相对必须有工作区锚，推不出即拒。
func (b pathBase) writeNew(raw, what string) (string, error) {
	q := strings.TrimSpace(raw)
	if q == "" {
		return "", fmt.Errorf("缺少 %s", what)
	}
	fromSlash := filepath.FromSlash(q)
	if filepath.IsAbs(fromSlash) {
		return filepath.Clean(fromSlash), nil
	}
	if b.ws != "" {
		return filepath.Join(b.ws, fromSlash), nil
	}
	if b.badWs != "" {
		return "", fmt.Errorf("%w：workspace 必须是会话工作目录的绝对路径，收到 %q", ErrNoWorkspace, b.badWs)
	}
	boot := b.boot
	if boot == "" {
		boot = "（旁车进程目录）"
	}
	return "", fmt.Errorf("%w：%s=%q 是相对路径，本次调用里没有能推出会话工作区的绝对路径参数（启动根 %s 不是会话工作区）。改传绝对路径（如 D:/项目/方案/交付/x.docx），或带 workspace=<会话工作目录的绝对路径>", ErrNoWorkspace, what, raw, boot)
}

// anchorNote 回执里的解析说明：相对路径被按会话工作区解析时点明锚的是哪个根。
func (b pathBase) anchorNote(raw string) string {
	q := strings.TrimSpace(raw)
	if q == "" || filepath.IsAbs(filepath.FromSlash(q)) || b.ws == "" {
		return ""
	}
	return fmt.Sprintf("（相对路径按会话工作区解析：%s）", b.ws)
}

// noAnchorNote 路径不存在时的补充说明：相对路径且没推出工作区 → 点明它被按
// 启动根解析、旁车不知道会话工作区，请改绝对路径或带 workspace。
func (b pathBase) noAnchorNote(raw string) string {
	q := strings.TrimSpace(raw)
	if q == "" || filepath.IsAbs(filepath.FromSlash(q)) || b.ws != "" {
		return ""
	}
	boot := b.boot
	if boot == "" {
		boot = "（旁车进程目录）"
	}
	return fmt.Sprintf("（入参是相对路径，本次调用推不出会话工作区，已按启动根 %s 解析；旁车不知道本会话的工作目录——请传文档的绝对路径，或带 workspace=<会话工作目录的绝对路径>）", boot)
}

// bootResolveNote 旧 resolvePath 口径工具（xlsx_audit / xlsx_apply / xlsx_recalc /
// docx_apply / pptx_apply——schema 没有 workspace 参数）的「文件不存在」指路
// （2026-12-26 审计 A12，对齐 ocr/vision 一族的 noAnchorNote）：点明相对路径被
// 按启动根解析、教改传绝对路径。与 noAnchorNote 的差异：这些工具不认 workspace
// 参数（传了也被当未知键静默忽略），指路里不能带 workspace。解析口径不变
// （相对路径仍按启动根——记档决定），只补指路。
func bootResolveNote(boot, raw string) string {
	q := strings.TrimSpace(raw)
	if q == "" || filepath.IsAbs(filepath.FromSlash(q)) {
		return ""
	}
	if boot = strings.TrimSpace(boot); boot == "" {
		boot = "（旁车进程目录）"
	}
	return fmt.Sprintf("（入参是相对路径，已按启动根 %s 解析而非会话工作目录——文件在会话工作区时请传文件的绝对路径）", boot)
}
