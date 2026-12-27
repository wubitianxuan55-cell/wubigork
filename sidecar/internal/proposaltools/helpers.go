// Package proposaltools 方案库六工具的移植层（M3.1）：V4
// internal/gaea/tool/builtin/proposal_tools.go + proposal_maintain_tools.go
// 的旁车形态，照 costtools/costlib 同款规矩移植——逐字拷贝 + 重接线 +
// confirm 写入闸 + V5 路径口径，非机械改写处在包内逐处注明。
//
// 重接线清单（对 V4 的全部偏离，均已声明）：
//   - proposalStore()（V4 经 db.GetDatabase(config.MemoryUserDir()) 每调用现取）
//     → 注入的 *proposal.Store（main 以 OpenWithAssets 打开）；
//   - proposalSemantic()（V4 注入本地 embedding/reranker）→ SemanticSource 包级缝，
//     缺省返回 nil = 纯关键词路（与造价检索 nil 向量同口径；M5 接语义时在此挂钩）；
//   - resolveIn（V4 工作区相对路径 + MSYS 方言翻译）→ V5 P1-① 口径：绝对路径
//     直通（正斜杠盘符归一），相对路径锚 workRoot；
//   - confine（V4 工作区写围栏）→ 撤（V5 写域口径=绝对直通，文件操作可恢复），
//     仅保留 .gaea/sessions/ 会话件围栏（机械保留）；
//   - tool.WrapText / tool.Failure → 裸 string / error（MCP TextContent 即包装）；
//   - PersistWrite 宿主审批 → confirm 写入闸（V5 唯一行为偏离，同造价）：
//     proposal_save 有原生演练 → 强制演练组（未 confirm 一律出演练回执）；
//     proposal_update / proposal_delete 无演练形态 → 拒到 confirm；
//     proposal_export 是文件发放（可恢复）→ 不闸（costlib 文件发放同口径）；
//   - 提示词里 format_convert / edit_file 的指引按 V5 现行工具面走（2026-12-27 起两件都在旁车：format_convert 办公族、edit_file 文件工具族）。
package proposaltools

import (
	"encoding/json"
	"fmt"
	"path/filepath"
	"strings"
	"time"

	"gaea-sidecar/internal/proposal"
)

// SemanticSource 混合检索的本地模型依赖缝。缺省 nil=纯关键词路；M5 接本地
// embedding/rerank 时由 main 注入。
var SemanticSource func() *proposal.Semantic

// proposalSemantic 工具面取当前语义依赖（nil 即全文路）。
func proposalSemantic() *proposal.Semantic {
	if SemanticSource == nil {
		return nil
	}
	return SemanticSource()
}

// resolveIn 路径解析（V5 P1-① 口径，costlib clResolveWithin 同语义）：绝对路径
// 直通（显式意图；正斜杠盘符归一为反斜杠），相对路径锚 workRoot。
func resolveIn(workRoot, p string) string {
	p = strings.TrimSpace(p)
	if p == "" {
		return p
	}
	if vol := filepath.VolumeName(p); len(vol) == 2 && vol[1] == ':' && strings.Contains(p, "/") {
		return filepath.Clean(filepath.FromSlash(p))
	}
	if filepath.IsAbs(p) {
		return filepath.Clean(p)
	}
	if workRoot == "" {
		return p
	}
	return filepath.Join(workRoot, p)
}

// sessionFence 会话件围栏：.gaea/sessions/ 是引擎内部事件流，不得作为来源/
// 草稿落点（V4 sessiondir_fence.go 机械保留，MCP 形态给裸 error）。
func sessionFence(op, p string) error {
	lower := strings.ToLower(filepath.ToSlash(p))
	segs := strings.Split(strings.TrimPrefix(lower, "/"), "/")
	for i := 0; i+1 < len(segs); i++ {
		if segs[i] == ".gaea" && segs[i+1] == "sessions" {
			return fmt.Errorf("SESSION_DENIED: .gaea/sessions/ 是引擎内部事件流，不能%s（%s）", op, p)
		}
	}
	return nil
}

// cell 表格单元格转义：竖线替换为斜杠，避免破坏 Markdown 表（V4 同款）。
func cell(s string) string {
	return strings.ReplaceAll(strings.TrimSpace(s), "|", "/")
}

func orDash(s string) string {
	if strings.TrimSpace(s) == "" {
		return "—"
	}
	return s
}

// fmtChars 字数的人读形式（过万折成「x.x 万字」）。口径同 V4：库内字数 =
// SUM(LENGTH(body))，md 字符数含空白与标记。
func fmtChars(n int) string {
	if n >= 10000 {
		return fmt.Sprintf("%.1f 万字", float64(n)/10000)
	}
	return fmt.Sprintf("%d 字", n)
}

func ingestingTag(status string) string {
	if status == proposal.StatusIngesting {
		return "〔录入中，尚未收尾〕"
	}
	return ""
}

// quoteLines 把可能是多行的文本排成 Markdown 引用块。
func quoteLines(s string) string {
	s = strings.TrimRight(s, "\n")
	return "> " + strings.ReplaceAll(s, "\n", "\n> ")
}

func optString(s string) *string {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil
	}
	return &s
}

// metaStr 方案库元数据字符串字段的宽容形态（V4 复盘 T7 机械保留）：string 原样
// 收；数字/布尔等 JSON 标量按字面收（2026 → "2026"）；null 与缺席同语义。
type metaStr string

func (s *metaStr) UnmarshalJSON(b []byte) error {
	t := strings.TrimSpace(string(b))
	if len(t) == 0 || t == "null" {
		return nil
	}
	if t[0] == '"' {
		var v string
		if err := json.Unmarshal(b, &v); err != nil {
			return err
		}
		*s = metaStr(v)
		return nil
	}
	*s = metaStr(t)
	return nil
}

// detectRowCap 认标题回执最多列多少行（再多的给 outline_file 写成文件）。
const detectRowCap = 600

const (
	// sourceMaxBytes 源文件上限。
	sourceMaxBytes = 64 << 20
	// longSectionHint 小节字数超过它就在回执里提示补下级标题。
	longSectionHint = 8000
	// indexBudget 录入后向量化本方案语义块的时间预算（语义路未接时不会走到）。
	indexBudget = 90 * time.Second
	// outlineCap 标题树一次最多列出的节点数。
	outlineCap = 300
)
