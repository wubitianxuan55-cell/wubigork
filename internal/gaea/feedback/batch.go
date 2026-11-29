package feedback

// batch.go — 反馈批次：把勾选的反馈生成一份交接文档，并登记批次号。
//
// 批次文件只生成、不自动注入任何会话（2026-11-28 用户拍板）。修复会话结束把
// 状态与提交号回写进反馈条目（面板上改，Update）。

import (
	"errors"
	"fmt"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// Batch 是一次批次交接的产物。
type Batch struct {
	ID        string `json:"id"`
	CreatedAt string `json:"createdAt"`
	Count     int    `json:"count"`
	Markdown  string `json:"markdown"`
}

// BatchPrefix 是批次号前缀：fb-batch-<日期>-<当日序号>。
const BatchPrefix = "fb-batch-"

var categoryLabels = map[string]string{
	"tool-friction":      "工具不好用",
	"bug":                "行为不对",
	"missing-capability": "缺能力",
	"workflow":           "流程摩擦",
	"other":              "其他",
}
var severityLabels = map[string]string{"high": "高", "medium": "中", "low": "低"}
var statusLabels = map[string]string{
	StatusNew:       "待分诊",
	StatusTriaging:  "处理中",
	StatusFixed:     "已修复",
	StatusWontfix:   "不做",
	StatusDuplicate: "已并入",
}

// Labels 是面板与批次文档共用的中文标签（未登记的原样返回）。
func CategoryLabel(s string) string { return label(categoryLabels, s) }
func SeverityLabel(s string) string { return label(severityLabels, s) }
func StatusLabel(s string) string   { return label(statusLabels, s) }

func label(m map[string]string, s string) string {
	if v, ok := m[s]; ok {
		return v
	}
	return s
}

// Batch 把勾选的反馈登记成一个批次：待分诊的改成处理中、记下批次号，返回交接
// 文档（Markdown，由调用方落盘）。已并入别的条目的反馈不能进批次。空列表报错。
func (s *Store) Batch(ids []string) (Batch, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var items []Item
	seen := map[string]bool{}
	for _, id := range ids {
		id = strings.TrimSpace(id)
		if id == "" || seen[id] {
			continue
		}
		it, err := s.read(id)
		if err != nil {
			return Batch{}, err
		}
		if it.MergedInto != "" {
			return Batch{}, fmt.Errorf("反馈 %s 已并入 %s，不能进批次", id, it.MergedInto)
		}
		seen[id] = true
		items = append(items, it)
	}
	if len(items) == 0 {
		return Batch{}, errors.New("没有可进批次的反馈（先勾选）")
	}
	now := Now().UTC()
	b := Batch{ID: s.nextBatchID(now), CreatedAt: now.Format(time.RFC3339), Count: len(items)}
	for i := range items {
		items[i].Batch = b.ID
		if items[i].Status == StatusNew {
			items[i].Status = StatusTriaging
		}
		items[i].UpdatedAt = b.CreatedAt
		if err := s.write(items[i]); err != nil {
			return Batch{}, err
		}
	}
	b.Markdown = renderBatch(b, items)
	return b, nil
}

// nextBatchID 取当日批次号的下一个序号（调用方持锁）。
func (s *Store) nextBatchID(now time.Time) string {
	day := now.Format("20060102")
	max := 0
	for _, it := range s.list(true) {
		if strings.HasPrefix(it.Batch, BatchPrefix+day+"-") {
			if n, err := strconv.Atoi(strings.TrimPrefix(it.Batch, BatchPrefix+day+"-")); err == nil && n > max {
				max = n
			}
		}
	}
	return fmt.Sprintf("%s%s-%02d", BatchPrefix, day, max+1)
}

// renderBatch 渲染交接文档。
func renderBatch(b Batch, items []Item) string {
	var out strings.Builder
	fmt.Fprintf(&out, "# AI 反馈批次 %s（%s）\n\n", b.ID, Now().Format("2006-01-02"))
	fmt.Fprintf(&out, "> 记忆中枢「反馈」层生成，共 %d 条，供开发会话阅读。**本文件不自动注入任何会话。**\n", b.Count)
	out.WriteString("> 修完回到中枢「反馈」层把状态改成「已修复 / 不做」并填提交号；本文档不回写。\n\n")
	out.WriteString("## 汇总\n\n")
	out.WriteString("| # | ID | 分类 | 严重度 | 出现 | 板块 | 标题 |\n|---|---|---|---|---|---|---|\n")
	for i, it := range items {
		fmt.Fprintf(&out, "| %d | %s | %s | %s | %d | %s | %s |\n", i+1, it.ID,
			CategoryLabel(it.Category), SeverityLabel(it.Severity), it.Occurrences+1, it.Context.Board, tableCell(it.Title))
	}
	out.WriteString("\n---\n\n")
	for i, it := range items {
		fmt.Fprintf(&out, "## %d. %s\n\n", i+1, it.Title)
		fmt.Fprintf(&out, "- ID：`%s` ｜ 分类：%s ｜ 严重度：%s ｜ 出现：%d 次\n", it.ID,
			CategoryLabel(it.Category), SeverityLabel(it.Severity), it.Occurrences+1)
		c := it.Context
		fmt.Fprintf(&out, "- 板块：%s", boardOrDash(c.Board))
		if c.Workspace != "" {
			fmt.Fprintf(&out, " ｜ 工作区：%s", c.Workspace)
		}
		if c.Model != "" {
			fmt.Fprintf(&out, " ｜ 模型：%s", c.Model)
		}
		if c.AppVersion != "" {
			fmt.Fprintf(&out, " ｜ 版本：%s", c.AppVersion)
		}
		if c.Source == ContextSourceModel {
			out.WriteString(" ｜（板块为模型自报，可能不准）")
		}
		out.WriteString("\n")
		if c.SessionID != "" {
			hint := ""
			if c.Workspace != "" {
				hint = fmt.Sprintf("，会话日志在 %s 下按会话 id 检索", filepath.Join(c.Workspace, ".gaea", "sessions"))
			}
			fmt.Fprintf(&out, "- 会话：%s%s\n", c.SessionID, hint)
		}
		if c.Tool != "" {
			fmt.Fprintf(&out, "- 相关工具：`%s` ｜ 报错首行：%s\n", c.Tool, c.Error)
		}
		out.WriteString("\n### 反馈原文\n\n")
		out.WriteString(strings.TrimSpace(it.Detail))
		out.WriteString("\n\n### 处理\n\n")
		out.WriteString("- [ ] 复现：\n- [ ] 根因：\n- [ ] 修复提交：\n\n")
	}
	return out.String()
}

func boardOrDash(board string) string {
	if board == "" {
		return "—"
	}
	return board
}

// tableCell 把单元格里的竖线与换行收掉，免得撑破表格。
func tableCell(s string) string {
	s = strings.Join(strings.Fields(s), " ")
	return strings.ReplaceAll(s, "|", "\\|")
}
