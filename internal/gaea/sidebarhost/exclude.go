package sidebarhost

import (
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"unicode/utf8"
)

// 排除模式是文件树与文件名搜索共用的一套 glob（上游 exclude-patterns.ts，
// VS Code files.exclude 的血统）：
//
//	name         任意深度上匹配这个名字（Thumbs.db）；
//	dir/name     锚在会话 cwd 上的路径（build/out）；
//	**/name      任意深度的后缀（去掉 **/ 头后按后缀匹配）；
//	* / ?        单段内通配；** 跨段。
//
// POSIX 大小写敏感、Windows 不敏感；坏形状（空、超长、超数）静默丢弃——一条坏
// 模式永远不能把树搞坏。

const (
	excludePatternLimit     = 64
	excludePatternMaxLength = 256
)

const (
	patternName = iota
	patternPath
	patternSuffix
)

type compiledPattern struct {
	kind int
	re   *regexp.Regexp
}

// excludeMatcher 是编译好的一条排除探针；nil 表示没有有效模式（不过滤）。
type excludeMatcher struct {
	cacheKey string
	root     string
	patterns []compiledPattern
}

type normalizedPattern struct {
	kind int
	body string
}

// compileExcludePatterns 把请求里的 exclude 字段编译成一条探针；没有有效模式回 nil。
func compileExcludePatterns(raw any, root string) *excludeMatcher {
	items, ok := raw.([]any)
	if !ok {
		return nil
	}
	insensitive := runtime.GOOS == "windows"
	compiled := make([]compiledPattern, 0, len(items))
	for _, item := range items {
		if len(compiled) >= excludePatternLimit {
			break
		}
		normalized, ok := normalizePattern(item)
		if !ok {
			continue
		}
		re, err := regexp.Compile(anchoredGlob(normalized.body, insensitive))
		if err != nil {
			continue
		}
		compiled = append(compiled, compiledPattern{kind: normalized.kind, re: re})
	}
	if len(compiled) == 0 {
		return nil
	}
	var key strings.Builder
	key.WriteString(root)
	for _, pattern := range compiled {
		key.WriteByte(0)
		key.WriteString(pattern.re.String())
	}
	return &excludeMatcher{cacheKey: key.String(), root: root, patterns: compiled}
}

func normalizePattern(raw any) (normalizedPattern, bool) {
	text, ok := raw.(string)
	if !ok {
		return normalizedPattern{}, false
	}
	pattern := strings.ReplaceAll(strings.TrimSpace(text), `\`, "/")
	if utf8.RuneCountInString(pattern) > excludePatternMaxLength {
		return normalizedPattern{}, false
	}
	for strings.HasPrefix(pattern, "./") {
		pattern = pattern[2:]
	}
	for strings.HasPrefix(pattern, "/") {
		pattern = pattern[1:]
	}
	for strings.HasSuffix(pattern, "/") {
		pattern = pattern[:len(pattern)-1]
	}
	kind := patternName
	if strings.HasPrefix(pattern, "**/") {
		kind = patternSuffix
		pattern = pattern[3:]
	}
	// 光秃秃的 **（或剥到空的）会吞掉整棵树：拒绝它，而不是把所有东西藏起来。
	if pattern == "" || pattern == "**" {
		return normalizedPattern{}, false
	}
	if kind == patternName && strings.Contains(pattern, "/") {
		kind = patternPath
	}
	return normalizedPattern{kind: kind, body: pattern}, true
}

// anchoredGlob 把一段 glob 体编译成首尾锚定的正则。
func anchoredGlob(body string, insensitive bool) string {
	var out strings.Builder
	out.WriteString("^")
	runes := []rune(body)
	for i := 0; i < len(runes); i++ {
		switch runes[i] {
		case '*':
			if i+1 < len(runes) && runes[i+1] == '*' {
				out.WriteString(".*")
				i++
			} else {
				out.WriteString("[^/]*")
			}
		case '?':
			out.WriteString("[^/]")
		default:
			out.WriteString(regexp.QuoteMeta(string(runes[i])))
		}
	}
	out.WriteString("$")
	if insensitive {
		return "(?i)" + out.String()
	}
	return out.String()
}

// key 是缓存的身份：目录 + 上限 + 这个模式集（见 tree.go 的缓存键）。
func (m *excludeMatcher) key() string {
	if m == nil {
		return ""
	}
	return m.cacheKey
}

// test 报告一条目录项是否被排除。
func (m *excludeMatcher) test(entryPath, name string) bool {
	if m == nil {
		return false
	}
	rel := ""
	relComputed := false
	for _, pattern := range m.patterns {
		if pattern.kind == patternName {
			if pattern.re.MatchString(name) {
				return true
			}
			continue
		}
		if !relComputed {
			rel = relativeToRoot(m.root, entryPath)
			relComputed = true
		}
		if pattern.kind == patternPath {
			if rel != "" && pattern.re.MatchString(rel) {
				return true
			}
			continue
		}
		// 后缀类：名字本身，或相对路径的任意尾部段串。
		if pattern.re.MatchString(name) {
			return true
		}
		if rel != "" {
			segments := strings.Split(rel, "/")
			for start := 0; start < len(segments)-1; start++ {
				if pattern.re.MatchString(strings.Join(segments[start:], "/")) {
					return true
				}
			}
		}
	}
	return false
}

// relativeToRoot 是 entryPath 相对 root 的 '/' 路径；不在 root 之下回 ""。
func relativeToRoot(root, entryPath string) string {
	rel, err := filepath.Rel(root, entryPath)
	if err != nil || strings.HasPrefix(rel, "..") {
		return ""
	}
	return filepath.ToSlash(rel)
}
