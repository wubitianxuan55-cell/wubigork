// listfiles.go — 目录与文件列举（2026-12-27 夜间自进化批 fbmy4em0f7-0/4empfn-0/
// 4drjky-0）：上游 glob 工具在 Windows 中文路径+「中文目录段/图案」形态下返回空
// （实存 21 文件报 No files found），且不支持列目录——本工具用 filepath.WalkDir
// 直走标准库（中文路径多年实测可靠），目录与文件都列，造价/方案屏蔽上游 tool-fs
// 后的目录核对与图件存在性检查改走这里。
//
// 2026-12-27 审计重写匹配内核（三个实测缺陷）：
//   - include_dirs=false + 不含斜杠的 pattern 把**文件**也滤没了（返回空）；
//     现include_dirs 只管目录列不列，文件照常。
//   - 两级目录 pattern（图纸/明细/*.md）静默 0 项——旧实现拿「最后一段前的
//     整个目录部分」对当前一层目录做单层 Match，第一层对不上就整枝剪掉；现
//     目录按「是不是命中路径的祖先」判下降，任意层级都走得通。
//   - **/x 形态把全树目录都列出来（噪音）；现 ** 只是通路，目录不当命中列。
//     匹配统一走 glob→正则（Windows 文件名不分大小写，匹配也不分），junction /
//     符号链接标成「链接」而不是「文件 0 bytes」，遍历照旧不跟随。
package filetools

import (
	"context"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
)

type ListFilesTool struct{ workDir string }

func NewListFilesTool(workDir string) *ListFilesTool {
	return &ListFilesTool{workDir: workDir}
}

func (ListFilesTool) Name() string { return "list_files" }

func (ListFilesTool) Description() string {
	return "List files and directories under a path (deterministic, read-only; recurses into subdirectories). Directories are listed too (marked with /), so existence checks for asset folders go here instead of glob. pattern is a glob relative to path with / as separator — `图件/*.png` matches one level down, `图纸/明细/*.md` matches a multi-level path, `**/*.png` matches at any depth, `方案/**` takes the whole subtree, `*assets*` (no slash) matches entry names at any depth; matching ignores case. include_dirs only controls whether directories are listed (default true) — files are always listed. Output is capped at 500 entries (narrow the pattern or the path). Prefer absolute paths."
}

func (ListFilesTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "path":{"type":"string","description":"目录路径（建议绝对路径）：列出其下的文件与子目录（递归）"},
  "pattern":{"type":"string","description":"可选 glob（/ 分隔，不分大小写）：含 / 时相对 path 匹配——图件/*.png 单层、图纸/明细/*.md 多层、**/*.png 任意深度、方案/** 整棵子树；不含 / 时匹配条目名（如 *assets*，任意深度）。不给=全部"},
  "include_dirs":{"type":"boolean","description":"是否列出目录（默认 true；只影响目录，文件照常列出）"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——path 写相对路径时用它作锚"}
},
"required":["path"]
}`)
}

func (ListFilesTool) ReadOnly() bool { return true }

func (t ListFilesTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Path        string `json:"path"`
		Pattern     string `json:"pattern,omitempty"`
		IncludeDirs *bool  `json:"include_dirs,omitempty"`
		Workspace   string `json:"workspace,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("list_files 参数解析失败: %w", err)
	}
	if strings.TrimSpace(p.Path) == "" {
		return "", fmt.Errorf("path is required")
	}
	root, err := resolvePath(t.workDir, p.Path)
	if err != nil {
		return "", err
	}
	if p.Workspace != "" && !filepath.IsAbs(root) {
		if root, err = resolvePath(p.Workspace, p.Path); err != nil {
			return "", err
		}
	}
	info, err := os.Stat(root)
	if err != nil {
		return "", fmt.Errorf("stat %s: %w", root, err)
	}
	if !info.IsDir() {
		return fmt.Sprintf("文件 %s——path 应给目录", root), nil
	}
	includeDirs := p.IncludeDirs == nil || *p.IncludeDirs
	m, err := newListMatcher(p.Pattern)
	if err != nil {
		return "", err
	}

	type entry struct {
		rel  string
		kind string // dir / file / link
		size int64
		link string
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
		name := rel[strings.LastIndex(rel, "/")+1:]
		if d.IsDir() {
			// 下降与列出分开决策：是命中路径的祖先就下降；列不列看 include_dirs
			// 与它是不是 pattern 的目录目标。
			if !m.descendDir(rel) {
				return filepath.SkipDir
			}
			if includeDirs && m.listDir(rel, name) {
				out = append(out, entry{rel: rel, kind: "dir"})
			}
			return nil
		}
		// 符号链接是 ModeSymlink；Windows 的 junction / 挂载点在 Go 1.26 的 WalkDir 里
		// 是 ModeIrregular（IsDir=false、symlink=false——2026-12-27 实测），两头都认。
		if d.Type()&(fs.ModeSymlink|fs.ModeIrregular) != 0 {
			if m.listFile(rel, name) || (includeDirs && m.listDir(rel, name)) {
				target, _ := os.Readlink(pp)
				if fi, terr := os.Stat(pp); terr == nil && fi.IsDir() {
					target += "/"
				}
				out = append(out, entry{rel: rel, kind: "link", link: target})
			}
			return nil // junction / 符号链接不跟随
		}
		if !m.listFile(rel, name) {
			return nil
		}
		size := int64(0)
		if fi, ierr := d.Info(); ierr == nil {
			size = fi.Size()
		}
		out = append(out, entry{rel: rel, kind: "file", size: size})
		return nil
	})
	if walkErr != nil {
		return "", walkErr
	}
	sort.Slice(out, func(i, j int) bool {
		if (out[i].kind == "dir") != (out[j].kind == "dir") {
			return out[i].kind == "dir"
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
		switch e.kind {
		case "dir":
			fmt.Fprintf(&b, "目录  %s/\n", e.rel)
		case "link":
			fmt.Fprintf(&b, "链接  %s -> %s\n", e.rel, e.link)
		default:
			fmt.Fprintf(&b, "文件  %s  %d bytes\n", e.rel, e.size)
		}
	}
	return b.String(), nil
}

// listMatcher 把 pattern 编译成「文件 / 目录目标 / 祖先」三类正则。
type listMatcher struct {
	nameRe    *regexp.Regexp   // 不含 / 的 pattern：对条目名匹配（文件与目录同一套）
	fileRe    *regexp.Regexp   // 含 / 的 pattern：对相对 path 的整条路径匹配
	dirTarget *regexp.Regexp   // 含 / 的 pattern：目录作为命中目标时列出
	ancestors []*regexp.Regexp // 含 / 的 pattern：是命中路径祖先的目录才下降
}

// globSeg 单段 glob 转正则片段：* 不跨目录、? 单字符，其余字面；连续的 * 合并。
func globSeg(seg string) string {
	var b strings.Builder
	for i := 0; i < len(seg); i++ {
		switch seg[i] {
		case '*':
			for i+1 < len(seg) && seg[i+1] == '*' {
				i++
			}
			b.WriteString(`[^/]*`)
		case '?':
			b.WriteString(`[^/]`)
		default:
			b.WriteString(regexp.QuoteMeta(seg[i : i+1]))
		}
	}
	return b.String()
}

// globSegDir 中间段的 **：吃一段或多段目录（零段的情形由更短的祖先前缀覆盖）。
func globSegDir(seg string) string {
	if seg == "**" {
		return `(?:[^/]+/)*[^/]+`
	}
	return globSeg(seg)
}

func mustGlobRe(expr string) *regexp.Regexp {
	// 表达式由本包拼装，语法错误只可能来自开发笔误——编译失败直接 panic 让测试暴露。
	return regexp.MustCompile(`(?i)^` + expr + `$`)
}

// newListMatcher 编译 pattern。空 pattern = 列全部（目录按 include_dirs，由调用方
// 决定；这里 descendDir 恒真、listDir/listFile 恒真）。末尾带 / 的 pattern 按
// 「该目录下的全部内容」理解，补成 dir/**。
//
// 2026-12-27 自测钉出的三处实现错（重写当天的回归全抓在 listfiles_test.go）：
//   - 开头的 **/ 自带尾斜杠，后面再补一个分隔符就成了「双斜杠」——**/*.png 恒零命中；
//   - 不含斜杠的 pattern 要对**条目名**匹配，拿整条相对路径去对等于只留根一层；
//   - 尾部 **（方案/**）的子树目录也要下降——祖先清单只有目录部分那一段。
func newListMatcher(pattern string) (*listMatcher, error) {
	pattern = strings.TrimSpace(filepath.ToSlash(pattern))
	if pattern == "" {
		return &listMatcher{}, nil
	}
	if strings.HasSuffix(pattern, "/") {
		pattern += "**"
	}
	segs := strings.Split(pattern, "/")
	for _, s := range segs {
		if s == "" {
			return nil, fmt.Errorf("pattern 非法（%q）：目录段不能为空；多级用 a/b/*.md，任意深度用 **/*.md", pattern)
		}
	}
	m := &listMatcher{}
	if len(segs) == 1 {
		m.nameRe = mustGlobRe(globSeg(segs[0]))
		return m, nil
	}
	n := len(segs)
	// 文件：整条相对路径。分隔符按「上一段自带尾斜杠」显式记账——别拿 HasSuffix 去看
	// 拼好的串（开头的 **/ 译出来是 `(?:[^/]+/)*`，末尾是 `)*` 不是 `/`，会再补一个
	// 分隔符成双斜杠）。
	expr, sep := "", ""
	for i, s := range segs {
		switch {
		case s == "**" && i == n-1:
			expr += sep + `.*` // 尾部 ** 吃全部
		case s == "**":
			expr += sep + `(?:[^/]+/)*` // 开头或中间的 ** 吃零或多层（a/**/b 也匹配 a/b），自带尾斜杠
			sep = ""
			continue
		default:
			expr += sep + globSegDir(s)
		}
		sep = "/"
	}
	m.fileRe = mustGlobRe(expr)
	// 祖先：目录部分的每个前缀各是一个「可下降」形态；开头的 ** 意味着任何目录都
	// 可能是祖先。
	dirPart := ""
	for k := 1; k <= n-1; k++ {
		s := segs[k-1]
		if k == 1 && s == "**" {
			m.ancestors = append(m.ancestors, mustGlobRe(`.+`))
			continue
		}
		if dirPart != "" {
			dirPart += "/"
		}
		dirPart += globSegDir(s)
		m.ancestors = append(m.ancestors, mustGlobRe(dirPart))
	}
	// 目录目标：尾部 **（方案/**）把整棵子树的目录当命中（子树目录当然也要下降）；
	// 否则只有目录部分不含通配 ** 时，最深一层目录（图纸/明细）才列——** 只是通路，
	// 不当命中。
	dirHasStarStar := false
	for _, s := range segs[:n-1] {
		if s == "**" {
			dirHasStarStar = true
		}
	}
	switch {
	case segs[n-1] == "**":
		if dirPart != "" {
			m.ancestors = append(m.ancestors, mustGlobRe(dirPart+`(?:/.*)?`))
			m.dirTarget = mustGlobRe(dirPart + `/` + `(?:[^/]+/)*[^/]+`)
		} else {
			m.dirTarget = mustGlobRe(`.+`) // **/** ：全部目录都是命中
		}
	case !dirHasStarStar:
		m.dirTarget = m.ancestors[len(m.ancestors)-1]
	}
	return m, nil
}

// descendDir 目录 rel 是不是命中路径的祖先（是才继续往下走）。
func (m *listMatcher) descendDir(rel string) bool {
	if m.nameRe != nil || m.fileRe == nil {
		return true
	}
	for _, re := range m.ancestors {
		if re.MatchString(rel) {
			return true
		}
	}
	return false
}

// listDir 目录要不要列：按目录的条目名（不含斜杠的 pattern）或整条相对路径。
func (m *listMatcher) listDir(rel, name string) bool {
	switch {
	case m.nameRe != nil:
		return m.nameRe.MatchString(name)
	case m.fileRe == nil:
		return true
	case m.dirTarget != nil:
		return m.dirTarget.MatchString(rel)
	}
	return false
}

// listFile 文件要不要列：按条目名（不含斜杠的 pattern）或整条相对路径。
func (m *listMatcher) listFile(rel, name string) bool {
	switch {
	case m.nameRe != nil:
		return m.nameRe.MatchString(name)
	case m.fileRe == nil:
		return true
	}
	return m.fileRe.MatchString(rel)
}
