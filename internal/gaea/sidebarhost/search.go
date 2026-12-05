package sidebarhost

import (
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strings"
)

// 文件名搜索（上游 fs-search.ts 的纯 JS 走查分支）。三种查询共用一个结果契约：
//
//   - 纯名字：大小写不敏感的子串匹配项的名字，路径相对搜索根；不读 .gitignore，
//     但已知噪音目录（.git、node_modules、包管理器缓存、构建输出、worktree 林）
//     直接跳过，符号链接目录不下钻（防环）；
//   - 带路径分隔符的查询永远命中不了名字，改按相对路径片段匹配；
//   - 直接点名一条路径（绝对路径、`~` 相对、`./x` / `../x`）是「打开这个文件」
//     的手势：解析后 stat，把解析结果作为唯一命中。
//
// 两个预算：maxMatches（客户端渲染扁平表）与 maxVisited（失控的树不能拖住宿主）。
// 上游先试 fd/rg 原生引擎、失败再落到同一走查；这里恒走走查（结果同契约）。

const (
	searchMaxMatches = 200
	searchMaxVisited = 100_000
)

// searchSkipDirs 是永远不会是有用结果、却会烧光访问预算的目录名（大小写不敏感）。
var searchSkipDirs = map[string]bool{
	".git": true, "node_modules": true, ".pnpm-store": true, ".yarn": true,
	".turbo": true, ".turbopack": true, ".next": true, ".nuxt": true, ".output": true,
	".cache": true, ".parcel-cache": true, "coverage": true, "dist": true,
	"build": true, "out": true, ".worktrees": true, ".worktree": true, "target": true,
	"venv": true, ".venv": true, "__pycache__": true, ".umi": true,
	".umi-production": true, ".dumi": true,
}

var (
	winSeparatorRe     = regexp.MustCompile(`[/\\]`)
	posixSeparatorRe   = regexp.MustCompile(`/`)
	winDotAnchoredRe   = regexp.MustCompile(`^\.+[/\\]`)
	posixDotAnchoredRe = regexp.MustCompile(`^\.+/`)
)

type searchResult struct {
	Matches   []string `json:"matches"`
	Dirs      []string `json:"dirs"`
	Truncated bool     `json:"truncated"`
}

func hasSeparator(query string) bool {
	if runtime.GOOS == "windows" {
		return winSeparatorRe.MatchString(query)
	}
	return posixSeparatorRe.MatchString(query)
}

// isDirectPathQuery 报告查询是否点名了一条路径而不是在过滤。
func isDirectPathQuery(query string) bool {
	if filepath.IsAbs(query) || query == "~" || strings.HasPrefix(query, "~/") {
		return true
	}
	if runtime.GOOS == "windows" {
		return strings.HasPrefix(query, `~\`) || winDotAnchoredRe.MatchString(query)
	}
	return posixDotAnchoredRe.MatchString(query)
}

// searchFiles 是 fs.search 的分派：直接路径 stat、片段走查、名字走查。
func searchFiles(root, query string, exclude *excludeMatcher) searchResult {
	empty := searchResult{Matches: []string{}, Dirs: []string{}}
	trimmed := strings.TrimSpace(query)
	if trimmed == "" {
		return empty
	}
	if isDirectPathQuery(trimmed) {
		target, err := resolveTarget(root, trimmed)
		if err != nil {
			return empty
		}
		info, err := os.Stat(target)
		if err != nil {
			return empty
		}
		if info.IsDir() {
			return searchResult{Matches: []string{target}, Dirs: []string{target}}
		}
		return searchResult{Matches: []string{target}, Dirs: []string{}}
	}
	return searchFilesPlain(root, query, exclude)
}

// isDirectoryEntry 判命中项是否目录：真实目录直接算，链接 stat 跟随，解不开的
// 链接留在普通项上。
func isDirectoryEntry(absolute string, dirent fs.DirEntry) bool {
	if dirent.IsDir() {
		return true
	}
	if dirent.Type()&fs.ModeSymlink == 0 {
		return false
	}
	info, err := os.Stat(absolute)
	return err == nil && info.IsDir()
}

// searchFilesPlain 是纯走查分支（见文件头）。
func searchFilesPlain(root, query string, exclude *excludeMatcher) searchResult {
	needle := strings.ToLower(strings.TrimSpace(query))
	if needle == "" {
		return searchResult{Matches: []string{}, Dirs: []string{}}
	}
	sep := string(filepath.Separator)
	pathNeedle := ""
	if hasSeparator(needle) {
		pathNeedle = strings.ReplaceAll(needle, "/", sep)
	}

	var matches, dirs []string
	visited := 0
	truncated := false
	var walk func(dir, relDir string)
	walk = func(dir, relDir string) {
		if truncated {
			return
		}
		dirents, err := os.ReadDir(dir)
		if err != nil {
			// 读不了的层跳过：权限错误永远不让整次搜索失败。
			return
		}
		for _, dirent := range dirents {
			visited++
			if visited > searchMaxVisited {
				truncated = true
				return
			}
			// worktree 式的 .git 文件也是 VCS 噪音，名字判断同时覆盖两种形态。
			if searchSkipDirs[strings.ToLower(dirent.Name())] {
				continue
			}
			relativePath := dirent.Name()
			if relDir != "" {
				relativePath = relDir + sep + dirent.Name()
			}
			absolute := filepath.Join(dir, dirent.Name())
			// 排除表与树列表同一语义：不命中、不下钻。
			if exclude.test(absolute, dirent.Name()) {
				continue
			}
			var hit bool
			if pathNeedle == "" {
				hit = strings.Contains(strings.ToLower(dirent.Name()), needle)
			} else {
				hit = strings.Contains(strings.ToLower(relativePath), pathNeedle)
			}
			if hit {
				matches = append(matches, relativePath)
				if isDirectoryEntry(absolute, dirent) {
					dirs = append(dirs, relativePath)
				}
				if len(matches) >= searchMaxMatches {
					truncated = true
					return
				}
			}
			// 只下钻真实目录：链接目录可能指回上层（成环）。
			if dirent.IsDir() && dirent.Type()&fs.ModeSymlink == 0 {
				walk(absolute, relativePath)
				if truncated {
					return
				}
			}
		}
	}
	walk(root, "")
	if matches == nil {
		matches = []string{}
	}
	if dirs == nil {
		dirs = []string{}
	}
	// 全平台 '/' 分隔：客户端自己拼到 cwd 上。
	normalize := func(paths []string) []string {
		out := make([]string, len(paths))
		for i, path := range paths {
			out[i] = filepath.ToSlash(path)
		}
		sort.Strings(out)
		return out
	}
	return searchResult{Matches: normalize(matches), Dirs: normalize(dirs), Truncated: truncated}
}
