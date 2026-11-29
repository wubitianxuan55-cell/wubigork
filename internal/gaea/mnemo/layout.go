package mnemo

// layout.go — 目录布局与路径计算：记忆根、板块目录、归属目录、工作区键。
//
// 工作区键沿用旧库 facts.project 的路径 slug 算法（分隔符与盘符冒号折成连字符，
// 如 D:\新工作\黄甲 → D--新工作-黄甲），导入旧库时一一对应。以 `_` 开头的名字
// 全是系统件（_board / _unclaimed / _history / _workspace.json），条目名不允许
// 以 `_` 起头，所以永远不会撞。

import (
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// 目录与系统文件名（closed set）。DirUnclaimed 是「待认领」占位：导入旧库时
// 对不回任何工作区的条目先落这里。它不是任何会话的工作区，所以永不注入；面板
// 里可批量归位。
const (
	DirBoard          = "_board"     // 板块级条目
	DirUnclaimed      = "_unclaimed" // 待认领
	DirFeedback       = "_feedback"  // AI 反馈（包 1b）
	DirIndex          = "_index"     // 派生索引
	DirHistory        = "_history"   // 条目旧版本
	FileWorkspaceMeta = "_workspace.json"
	FileIndexMD       = "MEMORY.md" // 自动生成的索引镜像
	FileIndexDB       = "index.db"
)

// RootUnder 返回记忆根：<userDir>\memory。
func RootUnder(userDir string) string {
	return filepath.Join(userDir, "memory")
}

// WorkspaceKey 把工作区绝对路径折成目录键（与旧库 facts.project 同一算法）。
func WorkspaceKey(dir string) string {
	if strings.TrimSpace(dir) == "" {
		return ""
	}
	return slugify(absOf(dir))
}

// slugify 把绝对路径折成单个文件系统安全段。
func slugify(absPath string) string {
	r := strings.NewReplacer(string(os.PathSeparator), "-", "/", "-", "\\", "-", ":", "-")
	return r.Replace(absPath)
}

// NamedWorkspaceKey 把一个不是路径的归属标识折成目录键（聊天板块以角色 id 为
// 工作区：gaea、plain、角色库里的角色 id）。与 WorkspaceKey 的区别是不取绝对
// 路径——标识本身不含盘符与目录，折算结果与进程工作目录无关。空标识返回空串。
func NamedWorkspaceKey(id string) string {
	return slugify(strings.TrimSpace(id))
}

// unslugDrive 匹配 Windows 盘符形态的目录键：C--AI-wubigrok。
var unslugDrive = regexp.MustCompile(`^([A-Za-z])--(.+)$`)

// UnslugWorkspace 由目录键逆推工作区路径。原路径里带连字符时逆推会切错，
// 所以只是尽力而为：调用方要么拿它去 os.Stat 验证，要么用已知工作区清单对。
func UnslugWorkspace(key string) (string, bool) {
	sep := string(os.PathSeparator)
	if m := unslugDrive.FindStringSubmatch(key); m != nil {
		return m[1] + ":" + sep + strings.ReplaceAll(m[2], "-", sep), true
	}
	if strings.HasPrefix(key, "-") {
		return sep + strings.ReplaceAll(strings.TrimPrefix(key, "-"), "-", sep), true
	}
	return "", false
}

// absOf 返回绝对路径；失败时退回清洗后的原串。
func absOf(p string) string {
	if abs, err := filepath.Abs(p); err == nil {
		return abs
	}
	return filepath.Clean(p)
}

// WorkspaceMeta 是工作区目录里的 _workspace.json：原始路径与展示名。
type WorkspaceMeta struct {
	Path string `json:"path"`
	Name string `json:"name"`
}

// validate 清洗归属目录：板块必填且在清单内；目录键空 = 板块级、待认领占位、
// 或合法的工作区键（防路径穿越）。
func (l Loc) validate() (Loc, error) {
	board, err := NormalizeBoard(l.Board)
	if err != nil {
		return Loc{}, err
	}
	dir := strings.TrimSpace(l.Dir)
	if dir != "" && dir != DirUnclaimed && (dir == DirBoard || !safeDirKey(dir)) {
		return Loc{}, ErrInvalidLoc
	}
	return Loc{Board: board, Dir: dir}, nil
}

// safeDirKey 报告目录键能否安全地当目录名：不含路径分隔符、不是 `.`/`..`、
// 不以 `_` 或 `.` 起头、长度受控。
func safeDirKey(dir string) bool {
	if dir == "" || len(dir) > 200 || dir == "." || dir == ".." {
		return false
	}
	if dir[0] == '_' || dir[0] == '.' {
		return false
	}
	return !strings.ContainsAny(dir, `/\:`) && dir == filepath.Base(filepath.FromSlash(dir))
}

// dir 返回归属目录的绝对路径。
func (s *Store) dir(l Loc) string {
	base := filepath.Join(s.root, l.Board)
	if l.Dir == "" {
		return filepath.Join(base, DirBoard)
	}
	return filepath.Join(base, l.Dir)
}

// path 返回条目文件的绝对路径。
func (s *Store) path(l Loc, name string) string {
	return filepath.Join(s.dir(l), name+".md")
}

// historyDir 返回条目旧版本目录。
func (s *Store) historyDir(l Loc, name string) string {
	return filepath.Join(s.dir(l), DirHistory, name)
}

// boardDir 返回板块目录。
func (s *Store) boardDir(board string) string {
	return filepath.Join(s.root, board)
}

// workspaceName 取路径的末段目录名作展示名。
func workspaceName(path string) string {
	base := filepath.Base(filepath.FromSlash(path))
	if base == "" || base == "." || base == string(filepath.Separator) {
		return path
	}
	return base
}

// readWorkspaceMeta 读工作区目录的 _workspace.json；没有或损坏返回零值。
func readWorkspaceMeta(dir string) (WorkspaceMeta, bool) {
	b, err := os.ReadFile(filepath.Join(dir, FileWorkspaceMeta))
	if err != nil {
		return WorkspaceMeta{}, false
	}
	var m WorkspaceMeta
	if json.Unmarshal(b, &m) != nil || strings.TrimSpace(m.Path) == "" {
		return WorkspaceMeta{}, false
	}
	return m, true
}
