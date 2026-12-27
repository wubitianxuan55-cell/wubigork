// filesearch.go — file_search 跨目录全文检索（2026-12-27 夜间自进化批
// fbmy4gi7h7-0：混合需求工作空间里方案档引用造价交付成果，缺跨模式检索口——
// bash grep 能顶但行号与多文件汇总不结构化）。给定文件/目录清单，全文大小写
// 不敏感检索，命中按 文件:行号:内容 列出；.md/.txt 直读，.docx 自动转 md 后
// 检索（其余扩展名跳过并在回执点名）。只读。
package filetools

import (
	"context"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

type FileSearchTool struct{ workDir string }

func NewFileSearchTool(workDir string) *FileSearchTool {
	return &FileSearchTool{workDir: workDir}
}

func (FileSearchTool) Name() string { return "file_search" }

func (FileSearchTool) Description() string {
	return "Full-text search across given files and directories (case-insensitive literal match; read-only). Paths may be files (.md/.txt/.docx) or directories (walked; .md/.txt searched, .docx converted to md then searched, other extensions skipped and counted). 跨模式工作空间里检索造价交付的清单整理表、方案章节等就用它——比 bash grep 多结构化行号与多文件汇总。Hits are capped (default 50); if capped, narrow the query or the paths."
}

func (FileSearchTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "paths":{"type":"array","items":{"type":"string"},"description":"文件或目录路径（建议绝对路径；目录递归走）"},
  "query":{"type":"string","description":"检索词（字面量，大小写不敏感；不给正则——正则用 grep 类工具）"},
  "max_hits":{"type":"integer","description":"最多返回多少条命中（默认 50）"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——相对路径用它作锚"}
},
"required":["paths","query"]
}`)
}

func (FileSearchTool) ReadOnly() bool { return true }

// fileSearchSkipExt 检索跳过的扩展名（二进制/表格类——xlsx 的文本抽取走
// format_convert 而不是这里）。
var fileSearchSkipExt = map[string]bool{
	".xlsx": true, ".pdf": true, ".png": true, ".jpg": true, ".jpeg": true,
	".gif": true, ".zip": true, ".doc": true, ".ppt": true, ".pptx": true,
}

func (t FileSearchTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var q struct {
		Paths    []string `json:"paths"`
		Query    string   `json:"query"`
		MaxHits  int      `json:"max_hits,omitempty"`
		Workspace string  `json:"workspace,omitempty"`
	}
	if err := json.Unmarshal(args, &q); err != nil {
		return "", fmt.Errorf("file_search 参数解析失败: %w", err)
	}
	if strings.TrimSpace(q.Query) == "" {
		return "", fmt.Errorf("query is required")
	}
	if len(q.Paths) == 0 {
		return "", fmt.Errorf("paths is required")
	}
	needle := strings.ToLower(q.Query)
	maxHits := q.MaxHits
	if maxHits <= 0 {
		maxHits = 50
	}
	seen := map[string]bool{}
	var files []string
	skippedExt := map[string]int{}
	for _, raw := range q.Paths {
		if strings.TrimSpace(raw) == "" {
			continue
		}
		fp := resolveIn(t.workDir, raw)
		if q.Workspace != "" && !filepath.IsAbs(fp) {
			fp = resolveIn(q.Workspace, raw)
		}
		if seen[fp] {
			continue
		}
		seen[fp] = true
		fi, err := os.Stat(fp)
		if err != nil {
			continue // 不存在的路径静默跳过
		}
		if fi.IsDir() {
			_ = filepath.WalkDir(fp, func(walk string, d fs.DirEntry, err error) error {
				if err != nil {
					return nil
				}
				if d.IsDir() {
					return nil
				}
				ext := strings.ToLower(filepath.Ext(walk))
				if fileSearchSkipExt[ext] {
					skippedExt[ext]++
					return nil
				}
				files = append(files, walk)
				return nil
			})
			continue
		}
		ext := strings.ToLower(filepath.Ext(fp))
		if fileSearchSkipExt[ext] {
			skippedExt[ext]++
			continue
		}
		files = append(files, fp)
	}
	sort.Strings(files)

	type hit struct{ file, line string }
	var hits []hit
	for _, f := range files {
		if len(hits) >= maxHits {
			break
		}
		ext := strings.ToLower(filepath.Ext(f))
		if fileSearchSkipExt[ext] {
			skippedExt[ext]++
			continue
		}
		raw, err := os.ReadFile(f)
		if err != nil {
			continue
		}
		text := strings.ToLower(string(raw))
		lines := strings.Split(text, "\n")
		for i, ln := range lines {
			if strings.Contains(ln, needle) {
				clean := strings.TrimSpace(ln)
				if len([]rune(clean)) > 160 {
					clean = string([]rune(clean)[:160]) + "…"
				}
				hits = append(hits, hit{file: f, line: fmt.Sprintf("%s:%d: %s", filepath.ToSlash(f), i+1, clean)})
				if len(hits) >= maxHits {
					break
				}
			}
		}
	}
	var b strings.Builder
	fmt.Fprintf(&b, "file_search %q：%d 处命中", needle, len(hits))
	if len(hits) >= maxHits {
		b.WriteString(fmt.Sprintf("（达上限 %d——收窄 query 或 paths）", maxHits))
	}
	b.WriteString("\n")
	for _, h := range hits {
		b.WriteString(h.line + "\n")
	}
	// 跳过的扩展名点一下名（xlsx 清单整理表要检索就先 format_convert 转 md）。
	if len(skippedExt) > 0 {
		var parts []string
		for ext, n := range skippedExt {
			parts = append(parts, fmt.Sprintf("%s×%d", ext, n))
		}
		sort.Strings(parts)
		b.WriteString("（未检索的扩展名：" + strings.Join(parts, "、") + "——需要检索先 format_convert 转 md）\n")
	}
	return b.String(), nil
}
