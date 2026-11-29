package mnemo

// docs.go — 规则文档（AGENTS.md 层级）的发现与编辑，原样搬自旧 memory 包。
//
// 规则文档是工作区里的文件、不是库里的行：用户级目录 + 项目祖先链（到 git 根）
// + 项目根 + 项目本地覆盖，支持 `@path` 引入。它们进会话前缀的「规则」段，
// 与条目共用同一把板块钥匙，但目录不搬（办公 %APPDATA%\gaea、文学原
// wenxue-brain 目录）。
//
// 加载顺序 = 优先级升序：用户级最先，祖先链自外向内，项目根，项目本地最后。
// 越靠后越具体，模型自上而下读到的最后一条是最局部的指引。

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/gaea/gaea/internal/gaea/fileutil"
)

// DocScope 标记一份规则文档是在哪一层发现的。
type DocScope string

const (
	DocScopeUser     DocScope = "user"     // <userDir>/TIANXUAN.md 等
	DocScopeAncestor DocScope = "ancestor" // 项目根之上的祖先目录
	DocScopeProject  DocScope = "project"  // 项目根
	DocScopeLocal    DocScope = "local"    // 项目本地覆盖（*.local.md，不进版本库）
)

// docNames 是各层认的记忆文件名，按加载顺序：TIANXUAN.md 是自家的，
// AGENTS.md / CLAUDE.md 是跨工具约定。同一目录几个都在就都加载（各带来源
// 路径），仓库已有 AGENTS.md / CLAUDE.md 不必改名。新建一律建 AGENTS.md。
var docNames = []string{"TIANXUAN.md", "AGENTS.md", "CLAUDE.md"}

// gaeaDocNames 是项目记忆的 .gaea 子目录约定：同层在平铺名之后加载
// （更具体的位置 = 更高信息密度）。
var gaeaDocNames = []string{".gaea/AGENTS.md"}

// localNames 是个人的、不进版本库的覆盖，优先级最高。
var localNames = []string{"TIANXUAN.local.md", "AGENTS.local.md", "CLAUDE.local.md"}

// 新建文档时用的文件名：AGENTS.md 是通行约定，新项目的记忆天然可移植到
// 别的 agent 工具。
const (
	defaultDocName   = "AGENTS.md"
	defaultLocalName = "AGENTS.local.md"
)

// maxImportDepth 是 `@path` 引入的递归上限。
const maxImportDepth = 5

// quickAddHeading 是 `#` 快捷添加的笔记归并到的节标题。
const quickAddHeading = "## Notes"

// Doc 是一份加载好的规则文档（带来源与展开 @引入 后的正文）。
type Doc struct {
	Path  string `json:"path"`
	Scope string `json:"scope"`
	Body  string `json:"body"`
}

// Docs 是一次规则文档发现的结果。
type Docs struct {
	CWD     string `json:"cwd"`
	UserDir string `json:"userDir"`
	List    []Doc  `json:"list"`
}

// LoadDocs 沿层级发现规则文档。cwd 为空时只看用户级目录。发现是尽力而为：
// 文件缺失或读不动就跳过。
func LoadDocs(cwd, userDir string) *Docs {
	cwd = strings.TrimSpace(cwd)
	d := &Docs{CWD: cwd, UserDir: userDir}
	var out []Doc
	if userDir != "" {
		out = append(out, loadDocsFrom(userDir, docNames, DocScopeUser)...)
	}
	if cwd != "" {
		for _, dir := range ancestorsToRoot(cwd) {
			scope := DocScopeAncestor
			if sameDir(dir, cwd) {
				scope = DocScopeProject
			}
			out = append(out, loadDocsFrom(dir, docNames, scope)...)
			out = append(out, loadDocsFrom(dir, gaeaDocNames, scope)...)
		}
		out = append(out, loadDocsFrom(cwd, localNames, DocScopeLocal)...)
	}
	d.List = out
	return d
}

// loadDocsFrom 加载 dir 下每个存在的 name（按序），并相对 dir 展开 @引入。
// 每个文件受 docMaxBytes 预算约束：超长截断并留标记。
func loadDocsFrom(dir string, names []string, scope DocScope) []Doc {
	var out []Doc
	for _, name := range names {
		path := filepath.Join(dir, name)
		b, err := os.ReadFile(path)
		if err != nil {
			continue
		}
		body := strings.TrimSpace(string(b))
		if body == "" {
			continue
		}
		body = truncateDoc(body, path)
		body = resolveImports(body, dir, map[string]bool{absOf(path): true}, 0)
		out = append(out, Doc{Path: path, Scope: string(scope), Body: body})
	}
	return out
}

// truncateDoc 把超出 docMaxBytes 的正文在 UTF-8 字符边界处截断并附标记。
func truncateDoc(body, path string) string {
	if len(body) <= docMaxBytes {
		return body
	}
	cut := docMaxBytes
	for cut > 0 && body[cut]&0xC0 == 0x80 { // 回退到 UTF-8 起始字节
		cut--
	}
	return body[:cut] + "\n\n<!-- truncated: 文档超出 32KB 注入预算，已截断（" + filepath.Base(path) + "） -->"
}

// ancestorsToRoot 返回从项目根到 cwd 的目录链，最外层在前。项目根 = 最近的含
// .git 的祖先（含 cwd）；找不到就只有 cwd，发现绝不越过没有版本库的工作目录。
func ancestorsToRoot(cwd string) []string {
	abs := absOf(cwd)
	root := gitRoot(abs)
	if root == "" {
		return []string{abs}
	}
	var chain []string
	for dir := abs; ; dir = filepath.Dir(dir) {
		chain = append(chain, dir)
		if sameDir(dir, root) {
			break
		}
		if parent := filepath.Dir(dir); parent == dir {
			break // 到了文件系统根还没碰到 git 根
		}
	}
	for i, j := 0, len(chain)-1; i < j; i, j = i+1, j-1 {
		chain[i], chain[j] = chain[j], chain[i]
	}
	return chain
}

// gitRoot 返回 dir 最近的含 .git 的祖先（含自身），没有返回空串。
func gitRoot(dir string) string {
	for {
		if _, err := os.Stat(filepath.Join(dir, ".git")); err == nil {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return ""
		}
		dir = parent
	}
}

// resolveImports 把恰为 `@<路径>` 的行就地替换成被引文件的内容。路径相对
// baseDir，`~` 展开为主目录，绝对路径原样。递归至多 maxImportDepth 层，用
// seen（绝对路径）防环。读不到的引入原样保留，让用户看得到是哪一行失败。
func resolveImports(body, baseDir string, seen map[string]bool, depth int) string {
	if depth >= maxImportDepth {
		return body
	}
	lines := strings.Split(body, "\n")
	for i, line := range lines {
		target, ok := importTarget(line)
		if !ok {
			continue
		}
		path := resolveDocPath(target, baseDir)
		abs := absOf(path)
		if seen[abs] {
			lines[i] = line + "  <!-- skipped: import cycle -->"
			continue
		}
		b, err := os.ReadFile(path)
		if err != nil {
			continue // 读不到：@行原样保留
		}
		seen[abs] = true
		lines[i] = resolveImports(strings.TrimSpace(string(b)), filepath.Dir(path), seen, depth+1)
	}
	return strings.Join(lines, "\n")
}

// importTarget 报告一行是不是引入指令（整行只有 `@<路径>`）并返回路径。
// 光一个 `@`，或明显是行文的 `@某词`（没有路径分隔符也没有点）不算。
func importTarget(line string) (string, bool) {
	t := strings.TrimSpace(line)
	if !strings.HasPrefix(t, "@") || len(t) == 1 {
		return "", false
	}
	if strings.ContainsAny(t, " \t") {
		return "", false // 不止一个词：不是引入指令
	}
	p := t[1:]
	if !strings.ContainsAny(p, "/\\") && !strings.Contains(p, ".") {
		return "", false
	}
	return p, true
}

// resolveDocPath 把引入标记换成文件路径。
func resolveDocPath(p, baseDir string) string {
	if strings.HasPrefix(p, "~") {
		if home, err := os.UserHomeDir(); err == nil {
			return filepath.Join(home, strings.TrimPrefix(p[1:], "/"))
		}
	}
	if filepath.IsAbs(p) {
		return p
	}
	return filepath.Join(baseDir, p)
}

// sameDir 报告两个路径是不是同一个目录。
func sameDir(a, b string) bool { return absOf(a) == absOf(b) }

// Path 返回某个范围该写入的文档文件。优先沿用已存在的文件（TIANXUAN.md /
// AGENTS.md / CLAUDE.md 依次），都没有就建通行默认名。DocScopeUser →
// <userDir>，DocScopeLocal → <cwd> 下的 *.local.md，其余 → <cwd>。
// 用户级而用户目录没配置时返回空串。
func (d *Docs) Path(scope DocScope) string {
	if d == nil {
		return ""
	}
	dir, names, def := d.CWD, docNames, defaultDocName
	switch scope {
	case DocScopeUser:
		if d.UserDir == "" {
			return ""
		}
		dir = d.UserDir
	case DocScopeLocal:
		names, def = localNames, defaultLocalName
	case DocScopeProject, DocScopeAncestor:
	default:
		return ""
	}
	for _, n := range names {
		p := filepath.Join(dir, n)
		if _, err := os.Stat(p); err == nil {
			return p // 追加到正在用的那份
		}
	}
	return filepath.Join(dir, def)
}

// Scopes 返回面板可写的文档范围，由宽到窄。
func (d *Docs) Scopes() []DocScope { return []DocScope{DocScopeUser, DocScopeProject, DocScopeLocal} }

// allowedDocPaths 是 Write / Append 可以碰的文件全集：各可写范围的规范文件，
// 加上本次会话已发现的每一份（用户正在编辑的祖先文档、AGENTS.md 仍可编辑）。
// 以绝对路径为键——把前端驱动的写限制在真实的规则文档上，而不是任意路径。
func (d *Docs) allowedDocPaths() map[string]bool {
	allow := map[string]bool{}
	for _, sc := range d.Scopes() {
		if p := d.Path(sc); p != "" {
			allow[absOf(p)] = true
		}
	}
	for _, doc := range d.List {
		allow[absOf(doc.Path)] = true
	}
	return allow
}

// Write 用 body 覆盖一份规则文档（先校验路径在允许清单内）。落盘立即生效于
// 磁盘，但不改本会话已冻结的前缀——下一场会话才并入。
func (d *Docs) Write(path, body string) (string, error) {
	if d == nil {
		return "", fmt.Errorf("规则文档不可用")
	}
	if strings.TrimSpace(path) == "" {
		return "", fmt.Errorf("没有给路径")
	}
	if !d.allowedDocPaths()[absOf(path)] {
		return "", fmt.Errorf("拒绝写入 %q：不是可识别的规则文档", path)
	}
	if err := fileutil.AtomicWrite(path, []byte(strings.TrimRight(body, "\n")+"\n"), 0o644); err != nil {
		return "", err
	}
	return path, nil
}

// Append 把一行笔记作为列表项追加到 path 的「## Notes」节下（没有该节就建）。
// 笔记被归一成单行，不会破坏文档结构。这是 `#` 快捷添加的写侧。
func (d *Docs) Append(path, note string) (string, error) {
	if d == nil {
		return "", fmt.Errorf("规则文档不可用")
	}
	if strings.TrimSpace(path) == "" {
		return "", fmt.Errorf("没有给路径")
	}
	if !d.allowedDocPaths()[absOf(path)] {
		return "", fmt.Errorf("拒绝写入 %q：不是可识别的规则文档", path)
	}
	note = oneLine(note)
	if note == "" {
		return path, nil
	}
	existing, _ := os.ReadFile(path) // 不存在 → 新文件
	body := string(existing)
	bullet := "- " + note
	var out string
	switch {
	case strings.TrimSpace(body) == "":
		out = "# Project memory\n\n" + quickAddHeading + "\n\n" + bullet + "\n"
	case strings.Contains(body, quickAddHeading):
		out = insertUnderHeading(body, quickAddHeading, bullet)
	default:
		out = strings.TrimRight(body, "\n") + "\n\n" + quickAddHeading + "\n\n" + bullet + "\n"
	}
	if err := fileutil.AtomicWrite(path, []byte(out), 0o644); err != nil {
		return "", err
	}
	return path, nil
}

// insertUnderHeading 把 bullet 追加到 heading 节的末尾（下一个标题之前，或
// 文件末尾），保持追加的时间顺序。
func insertUnderHeading(body, heading, bullet string) string {
	lines := strings.Split(body, "\n")
	start := -1
	for i, l := range lines {
		if strings.TrimSpace(l) == heading {
			start = i
			break
		}
	}
	if start < 0 {
		return strings.TrimRight(body, "\n") + "\n\n" + bullet + "\n"
	}
	end := len(lines)
	for i := start + 1; i < len(lines); i++ {
		if strings.HasPrefix(strings.TrimSpace(lines[i]), "#") {
			end = i
			break
		}
	}
	// 去掉节内尾部空行再放列表项。
	insert := end
	for insert > start+1 && strings.TrimSpace(lines[insert-1]) == "" {
		insert--
	}
	out := append([]string{}, lines[:insert]...)
	out = append(out, bullet)
	out = append(out, lines[insert:]...)
	return strings.Join(out, "\n")
}
