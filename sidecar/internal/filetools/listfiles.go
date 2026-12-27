// listfiles.go — 目录与文件列举（2026-12-27 夜间自进化批 fbmy4em0f7-0/4empfn-0/
// 4drjky-0）：上游 glob 工具在 Windows 中文路径+「中文目录段/图案」形态下返回空
//（实存 21 文件报 No files found），且不支持列目录——本工具用 filepath.WalkDir
// 直走标准库（中文路径多年实测可靠），目录与文件都列，造价/方案屏蔽上游 tool-fs
// 后的目录核对与图件存在性检查改走这里。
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

type ListFilesTool struct{ workDir string }

func NewListFilesTool(workDir string) *ListFilesTool {
	return &ListFilesTool{workDir: workDir}
}

func (ListFilesTool) Name() string { return "list_files" }

func (ListFilesTool) Description() string {
	return "List files and directories under a path (deterministic, read-only). Directories are listed too (marked with /), so existence checks for asset folders go here instead of glob. pattern is a relative glob against path (e.g. 图件/*.png, *assets*) — when it contains a slash it matches the path relative to `path`, otherwise it matches the entry name. Output is capped at 500 entries (narrow the pattern or the path). Prefer absolute paths."
}

func (ListFilesTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "path":{"type":"string","description":"目录路径（建议绝对路径）：列出其下的文件与子目录"},
  "pattern":{"type":"string","description":"可选 glob：含 / 时相对 path 匹配（如图件/*.png）；不含 / 时匹配条目名（如 *assets*）。不给=全部"},
  "include_dirs":{"type":"boolean","description":"列出子目录（默认 true）"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——path 写相对路径时用它作锚"}
},
"required":["path"]
}`)
}

func (ListFilesTool) ReadOnly() bool { return true }

func (t ListFilesTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Path       string `json:"path"`
		Pattern    string `json:"pattern,omitempty"`
		IncludeDirs *bool `json:"include_dirs,omitempty"`
		Workspace  string `json:"workspace,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("list_files 参数解析失败: %w", err)
	}
	if strings.TrimSpace(p.Path) == "" {
		return "", fmt.Errorf("path is required")
	}
	root := resolveIn(t.workDir, p.Path)
	if p.Workspace != "" && !filepath.IsAbs(root) {
		root = resolveIn(p.Workspace, p.Path)
	}
	info, err := os.Stat(root)
	if err != nil {
		return "", fmt.Errorf("stat %s: %w", root, err)
	}
	if !info.IsDir() {
		return fmt.Sprintf("文件 %s——path 应给目录", root), nil
	}
	includeDirs := p.IncludeDirs == nil || *p.IncludeDirs
	pattern := p.Pattern
	hasSlash := strings.Contains(strings.TrimRight(pattern, "/"), "/")
	type entry struct {
		rel  string
		dir  bool
		size int64
	}
	var out []entry
	walkErr := filepath.WalkDir(root, func(pp string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil // 不可读子树跳过，不炸整列
		}
		if pp == root {
			return nil
		}
		rel, rerr := filepath.Rel(root, pp)
		if rerr != nil {
			return nil
		}
		rel = filepath.ToSlash(rel)
		isDir := d.IsDir()
		if isDir && !includeDirs {
			return filepath.SkipDir
		}
		if pattern != "" {
			matched := false
			if hasSlash {
				matched, _ = filepath.Match(filepath.FromSlash(pattern), rel)
			} else {
				matched, _ = filepath.Match(pattern, filepath.Base(pp))
			}
			if !matched {
				if isDir {
					return filepath.SkipDir
				}
				return nil
			}
		}
		size := int64(0)
		if !isDir {
			if fi, err := d.Info(); err == nil {
				size = fi.Size()
			}
		}
		out = append(out, entry{rel: rel, dir: isDir, size: size})
		return nil
	})
	if walkErr != nil {
		return "", walkErr
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].dir != out[j].dir {
			return out[i].dir
		}
		return out[i].rel < out[j].rel
	})
	const capEntries = 500
	var b strings.Builder
	fmt.Fprintf(&b, "list_files %s（pattern=%q）：%d 项\n", root, p.Pattern, len(out))
	shown := len(out)
	if shown > capEntries {
		shown = capEntries
		b.WriteString(fmt.Sprintf("（仅列前 %d 项——收窄 pattern 或 path）\n", capEntries))
	}
	for _, e := range out[:shown] {
		if e.dir {
			fmt.Fprintf(&b, "目录  %s/\n", e.rel)
			continue
		}
		fmt.Fprintf(&b, "文件  %s  %d bytes\n", e.rel, e.size)
	}
	return b.String(), nil
}
