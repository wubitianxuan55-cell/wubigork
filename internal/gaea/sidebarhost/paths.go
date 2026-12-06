package sidebarhost

import (
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strings"

	"github.com/gaea/gaea/internal/gaea/wspath"
)

// resolveTarget 是全部文件路由共用的路径解析原语：相对目标拼到会话 cwd 下，
// 绝对目标原样保留，`~` 展开到用户主目录，结果词法归一为绝对路径。
// gaea 比上游多一道 fail-closed 工作区围栏：词法目标与解析掉符号链接后的真实
// 目标都必须落在会话根内。写入尚不存在的路径时，从最近存在的父级做同样的
// realpath 校验，防止借父目录 symlink 逃出工作区。
func resolveTarget(cwd, target string) (string, error) {
	root, err := requireAbsolute(cwd)
	if err != nil {
		return "", err
	}
	expanded := target
	if target == "~" || strings.HasPrefix(target, "~/") || strings.HasPrefix(target, `~\`) {
		home, err := os.UserHomeDir()
		if err != nil {
			return "", fsError("cannot resolve the home directory: %v", err)
		}
		expanded = filepath.Join(home, target[1:])
	}
	joined := expanded
	switch {
	case filepath.IsAbs(expanded):
	case runtime.GOOS == "windows" && hasLeadingSeparator(expanded):
		// 盘根相对（`/foo`）：Node 的 win32 语义是随进程盘符，而不是拼到 cwd 后面。
		abs, err := filepath.Abs(expanded)
		if err != nil {
			return "", fsError("cannot resolve %q: %v", target, err)
		}
		joined = abs
	default:
		joined = filepath.Join(cwd, expanded)
	}
	absolute, err := requireAbsolute(joined)
	if err != nil {
		return "", err
	}
	if !wspath.Within(root, absolute) {
		return "", newError("forbidden", "target is outside the session workspace", http.StatusForbidden)
	}
	rootReal, err := wspath.RealPath(root)
	if err != nil {
		return "", fsError("cannot resolve workspace root: %v", err)
	}
	targetReal, err := wspath.RealPath(absolute)
	if err != nil {
		return "", fsError("cannot resolve target: %v", err)
	}
	if !wspath.Within(rootReal, targetReal) {
		return "", newError("forbidden", "target resolves outside the session workspace", http.StatusForbidden)
	}
	return absolute, nil
}

func hasLeadingSeparator(path string) bool {
	return path != "" && (path[0] == '/' || path[0] == '\\')
}

// requireAbsolute 把路径归一为绝对路径，否则 fs-error。Windows 上额外拒绝卷名
// 之外还带冒号的路径：`a.txt:stream` 是 NTFS 备用数据流，不是插件想表达的文件。
func requireAbsolute(path string) (string, error) {
	if !filepath.IsAbs(path) {
		return "", fsError("%q is not an absolute path", path)
	}
	cleaned := filepath.Clean(path)
	if runtime.GOOS == "windows" {
		if strings.Contains(cleaned[len(filepath.VolumeName(cleaned)):], ":") {
			return "", fsError("%q is not an absolute path", path)
		}
	}
	return cleaned, nil
}

// rootLabel 是树根行的标签：最后一段路径（文件系统根回整条路径）。
func rootLabel(path string) string {
	volume := filepath.VolumeName(path)
	if len(path) <= len(volume)+1 {
		return path
	}
	return filepath.Base(path)
}

// parentOf 是上一级目录；到文件系统根回 nil（文件树的「向上」到顶）。
func parentOf(path string) *string {
	parent := filepath.Dir(path)
	if parent == path {
		return nil
	}
	return &parent
}

// samePathIdentity 是比较两条绝对检出根用的平台身份：Windows 大小写自由，
// 扩展长度前缀（\\?\）不算名字（2026-12 审计 GA9-03：与 ops.go 的
// sameSpelling 合并为单源）。
func samePathIdentity(a, b string) bool {
	strip := func(value string) string { return strings.TrimPrefix(value, `\\?\`) }
	a, b = strip(filepath.Clean(a)), strip(filepath.Clean(b))
	if runtime.GOOS == "windows" {
		return strings.EqualFold(a, b)
	}
	return a == b
}

// hostOf 取一个 URL 串的主机名（含端口）；解析不了回空串。
func hostOf(raw string) string {
	parsed, err := url.Parse(raw)
	if err != nil {
		return ""
	}
	return parsed.Host
}
