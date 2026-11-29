// Package mnemo 是 gaea 的记忆系统（2026-11-29 从零重建，取代旧 memory /
// memhub / bm25 / factbase 体系；方案见 进度计划/gaea-memory-rebuild-20261129.md）。
//
// 形态：一条记忆 = 一个 Markdown 文件，目录即归属，索引是派生物。
//
//	<记忆根>\
//	  office\ wenxue\ huimeng\ chat\   板块目录
//	    _board\                       板块级条目（该板块全部工作区生效）
//	    <工作区键>\                    工作区级条目
//	      _workspace.json             { path, name }
//	      MEMORY.md                   自动生成的索引镜像（人读；会话前缀由条目直接渲染）
//	    _unclaimed\                   待认领（导入时对不回工作区的条目）
//	    _history\<名>\                 条目的旧版本（更新时留底）
//	  _feedback\                       AI 反馈（包 1b）
//	  _index\index.db                  派生索引：文件指纹、分词、向量、使用计数
//
// 三条不变量：
//
//   - 归属即隔离：每次读写都带板块与归属目录，跨板块没有查询入口。
//   - 文件是真源：删掉整个 _index 目录，条目照常读，只是向量要重算（Sync / Rebuild）。
//   - 前缀只在会话开头拼一次（Session.Prefix），中途改动只进尾部（Session.Recall）。
//
// 检索不自己造轮子：稀疏臂用 SQLite 内置 FTS5 bm25（分词照 Nebula——汉字二元组 +
// 停用二元组过滤），稠密臂是本地 embedding 模型 + 进程内余弦，融合用 RRF（k=60），
// 精排用本地交叉编码器。本地引擎没起时只剩字面匹配，不卡对话。
//
// 写入门在调用方：agent 经 remember 工具写入一律走确认卡，界面手写直接存。本包
// 只负责落盘前脱敏、撞名检查、存前查近邻与更新留旧版本。
package mnemo

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"golang.org/x/text/unicode/norm"
)

// 板块（closed set）：记忆的一级命名空间，互不可见。
const (
	BoardOffice  = "office"  // 办公
	BoardWenxue  = "wenxue"  // 文学
	BoardHuimeng = "huimeng" // 绘梦
	BoardChat    = "chat"    // 聊天（包 2 接入）
)

var boardLabels = map[string]string{
	BoardOffice:  "办公",
	BoardWenxue:  "文学",
	BoardHuimeng: "绘梦",
	BoardChat:    "聊天",
}

// Boards 按固定顺序列出全部板块键。
func Boards() []string {
	return []string{BoardOffice, BoardWenxue, BoardHuimeng, BoardChat}
}

// ValidBoard 报告 board 是否在已知板块清单内。
func ValidBoard(board string) bool {
	_, ok := boardLabels[board]
	return ok
}

// BoardLabel 返回板块中文名；未登记的原样返回。
func BoardLabel(board string) string {
	if label, ok := boardLabels[board]; ok {
		return label
	}
	return board
}

// NormalizeBoard 清洗板块键：去空白、转小写；不在清单内返回 ErrUnknownBoard。
func NormalizeBoard(board string) (string, error) {
	b := strings.ToLower(strings.TrimSpace(board))
	if !ValidBoard(b) {
		return "", ErrUnknownBoard
	}
	return b, nil
}

// 条目分类（与 gaea 一贯的 auto-memory 分类一致）。
const (
	TypeUser      = "user"      // 用户是谁与偏好
	TypeFeedback  = "feedback"  // 工作方式反馈（正文写清 Why 与 How to apply）
	TypeProject   = "project"   // 项目目标与约束
	TypeReference = "reference" // 外部资源指针
)

// NormalizeType 把任意串归一到已知分类；不认识的归 project（模型手滑不拦保存）。
func NormalizeType(s string) string {
	switch t := strings.ToLower(strings.TrimSpace(s)); t {
	case TypeUser, TypeFeedback, TypeProject, TypeReference:
		return t
	}
	return TypeProject
}

// 来路（closed set）。
const (
	OriginManual   = "manual"   // 用户在界面手写
	OriginAgent    = "agent"    // 模型经 remember 工具写入（已确认）
	OriginImported = "imported" // 从旧体系一次性导入
)

// NormalizeOrigin 归一来路；空与不认识的归 manual。
func NormalizeOrigin(s string) string {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case OriginAgent:
		return OriginAgent
	case OriginImported:
		return OriginImported
	}
	return OriginManual
}

// 条目状态（由头里的字段推导，不单独存）。
const (
	StatusActive   = "active"   // 在用
	StatusPinned   = "pinned"   // 固化：正文进会话前缀
	StatusInvalid  = "invalid"  // 失效：已被新事实推翻，原文保留可恢复
	StatusArchived = "archived" // 归档（回收站）

	StatusAll = "all" // 只用在 Filter.Status：连归档一起列
)

// 运行模式：空 = 通用；标准档与未启用都是通用。
const (
	ModeStandard = "standard"
)

var modeLabels = map[string]string{"cost": "造价", "proposal": "方案"}

// NormalizeMode 把引擎的运行模式换算成条目的模式键：标准档与未启用都是通用。
func NormalizeMode(mode string) string {
	m := strings.ToLower(strings.TrimSpace(mode))
	if m == ModeStandard {
		return ""
	}
	return m
}

// ModeLabel 返回运行模式的中文名；空串 = 通用。未登记的原样返回。
func ModeLabel(mode string) string {
	mode = strings.TrimSpace(mode)
	if mode == "" {
		return "通用"
	}
	if label, ok := modeLabels[mode]; ok {
		return label
	}
	return mode
}

// 错误（closed set；调用方按 errors.Is 分派）。
var (
	ErrNoRoot       = errors.New("记忆根目录未配置")
	ErrUnknownBoard = errors.New("未知板块")
	ErrNotFound     = errors.New("记忆不存在")
	ErrInvalidName  = errors.New("记忆名称不合法")
	ErrInvalidLoc   = errors.New("记忆位置不合法")
	ErrSameLoc      = errors.New("源与目标归属目录相同")
)

// NameTakenError 是撞名拒绝：同一可见范围内已有同名条目。
type NameTakenError struct {
	Name string
	At   Loc // 已有那条的归属
}

func (e *NameTakenError) Error() string {
	return "同名记忆已存在（" + e.At.String() + "）：" + e.Name
}

// maxNameRunes 是名称的 rune 上限（也是引用键与文件名的长度上限）。
const maxNameRunes = 64

// nameRe 是合法名称：汉字 / 小写字母 / 数字，连字符只能在中间。
var nameRe = regexp.MustCompile(`^[\p{Han}a-z0-9][\p{Han}a-z0-9-]{0,63}$`)

// nameBadRe 匹配名称里不允许的字符（折名时整段换成连字符）。
var nameBadRe = regexp.MustCompile(`[^\p{Han}a-z0-9-]+`)

// reservedNames 是不能当条目名的名称（与系统文件撞名）。
var reservedNames = map[string]bool{"memory": true}

// ValidName 报告 s 是否是合法的引用键与文件名。
func ValidName(s string) bool {
	return s != "" && nameRe.MatchString(s) && !strings.HasSuffix(s, "-") && !reservedNames[s]
}

// NormalizeName 把任意串折成合法名称（小写、非法字符段折成连字符、截到上限）；
// 折不出的返回 ""。
func NormalizeName(s string) string {
	s = strings.ToLower(norm.NFKC.String(strings.TrimSpace(s)))
	s = strings.Trim(nameBadRe.ReplaceAllString(s, "-"), "-")
	if utf8.RuneCountInString(s) > maxNameRunes {
		s = strings.Trim(string([]rune(s)[:maxNameRunes]), "-")
	}
	if s == "" || reservedNames[s] {
		return ""
	}
	return s
}

// deriveName 依次尝试把标题、摘要折成名称（正文太长，不当名称）；都折不出的
// 用三者的内容哈希兜底。
func deriveName(title, summary, body string) string {
	if n := NormalizeName(title); n != "" {
		return n
	}
	if n := NormalizeName(summary); n != "" {
		return n
	}
	sum := sha256.Sum256([]byte(title + "\x00" + summary + "\x00" + body))
	return "m-" + hex.EncodeToString(sum[:3])
}

// Entry 是一条记忆。头里的字段都在这里；归属（Loc）与使用痕迹来自目录与索引。
type Entry struct {
	Name    string   `json:"name"`
	Title   string   `json:"title"`
	Summary string   `json:"summary"` // 一行钩子：未来会话读它决定要不要打开这条
	Body    string   `json:"body"`
	Type    string   `json:"type"`
	Mode    string   `json:"mode,omitempty"` // 空 = 通用
	Pinned  bool     `json:"pinned,omitempty"`
	Tags    []string `json:"tags,omitempty"`
	Origin  string   `json:"origin,omitempty"`
	Session string   `json:"session,omitempty"` // 来源会话 id

	Created       time.Time `json:"created"`
	Updated       time.Time `json:"updated"`
	InvalidAt     time.Time `json:"invalidAt,omitempty"` // 失效时间
	SupersededBy  string    `json:"supersededBy,omitempty"`
	InvalidReason string    `json:"invalidReason,omitempty"`
	ArchivedAt    time.Time `json:"archivedAt,omitempty"` // 归档时间

	Loc Loc `json:"loc"` // 目录归属（不在头里）

	// extra 是头里认不出的行（用户手加的键），写回时原样保留。
	extra []string `json:"-"`
	// fp 是文件内容的 sha256（从文件读出时填；索引比对用）。
	fp string

	// 使用痕迹（来自派生索引；不写回文件）。
	UseCount int       `json:"useCount,omitempty"`
	LastUsed time.Time `json:"lastUsed,omitempty"`
}

// Status 由字段推导条目状态。
func (e *Entry) Status() string {
	switch {
	case !e.ArchivedAt.IsZero():
		return StatusArchived
	case e.SupersededBy != "" || e.InvalidReason != "" || !e.InvalidAt.IsZero():
		return StatusInvalid
	case e.Pinned:
		return StatusPinned
	}
	return StatusActive
}

// Live 报告条目是否在用：未归档且未失效。
func (e *Entry) Live() bool {
	st := e.Status()
	return st == StatusActive || st == StatusPinned
}

// ModeVisible 报告条目在给定会话模式下是否可见：通用恒可见，其余只在本模式可见。
// sessionMode 空 = 只看通用。
func (e *Entry) ModeVisible(sessionMode string) bool {
	return e.Mode == "" || (sessionMode != "" && e.Mode == sessionMode)
}

// DisplayTitle 标题回退为名称（一种事实只有一种写法：给了标题用标题，没给用名）。
func (e *Entry) DisplayTitle() string {
	if t := oneLine(e.Title); t != "" {
		return t
	}
	return e.Name
}

// text 是向量化与字面检索用的全文：标题 + 摘要 + 正文 + 标签。
func (e *Entry) text() string {
	var b strings.Builder
	b.WriteString(e.Title)
	b.WriteByte('\n')
	b.WriteString(e.Summary)
	b.WriteByte('\n')
	b.WriteString(e.Body)
	if len(e.Tags) > 0 {
		b.WriteByte('\n')
		b.WriteString(strings.Join(e.Tags, " "))
	}
	return b.String()
}

func oneLine(s string) string { return strings.Join(strings.Fields(s), " ") }

// Loc 是归属目录：板块 + 目录键。
type Loc struct {
	Board string `json:"board"`
	Dir   string `json:"dir"` // 空 = 板块级；DirUnclaimed = 待认领；其余 = 工作区键
}

// String 返回「板块/目录键」展示形。
func (l Loc) String() string {
	if l.Dir == "" {
		return l.Board + "/" + DirBoard
	}
	return l.Board + "/" + l.Dir
}

// Scope 是会话可见范围：本板块的板块级目录 ∪ 本工作区目录，再按模式过滤。
// 跨板块没有查询入口——这是「互不污染」的落点。
type Scope struct {
	Board     string `json:"board"`
	Workspace string `json:"workspace,omitempty"` // 工作区绝对路径；空 = 无工作区（只看板块级）
	Mode      string `json:"mode,omitempty"`      // 空 = 通用
	// WorkspaceKey 是现成的归属目录键，给「归属不是文件路径」的板块用（聊天以
	// 角色为工作区，见 NamedWorkspaceKey）。给了就用它，不再由 Workspace 折算。
	WorkspaceKey string `json:"workspaceKey,omitempty"`
	// WorkspaceName 是 _workspace.json 里的展示名；空 = 取 Workspace 的末段。
	WorkspaceName string `json:"workspaceName,omitempty"`
}

// Filter 是列表与检索的取数范围。零值 = 全部板块、全部归属、未归档条目。
type Filter struct {
	Board  string   `json:"board,omitempty"`  // 空 = 全部板块（只有管理面用）
	Dirs   []string `json:"dirs,omitempty"`   // 归属目录键；空 = 不限。"" = 板块级，DirUnclaimed = 待认领
	Status string   `json:"status,omitempty"` // 空 = 未归档全部；active / pinned / invalid / archived / all
	Type   string   `json:"type,omitempty"`
	Mode   string   `json:"mode,omitempty"`  // 精确模式键；空 = 不限
	Query  string   `json:"query,omitempty"` // 子串（面板搜索框，字面）
	Tags   []string `json:"tags,omitempty"`
}

// match 报告条目是否落在取数范围内。
func (f Filter) match(e *Entry) bool {
	if f.Board != "" && e.Loc.Board != f.Board {
		return false
	}
	if len(f.Dirs) > 0 && !containsString(f.Dirs, e.Loc.Dir) {
		return false
	}
	switch f.Status {
	case "", StatusActive, StatusPinned, StatusInvalid:
		if e.Status() == StatusArchived {
			return false
		}
		if f.Status != "" && e.Status() != f.Status {
			return false
		}
	case StatusArchived:
		if e.Status() != StatusArchived {
			return false
		}
	case StatusAll:
	default:
		return false
	}
	if f.Type != "" && e.Type != f.Type {
		return false
	}
	if f.Mode != "" && e.Mode != f.Mode {
		return false
	}
	if len(f.Tags) > 0 {
		for _, t := range f.Tags {
			if !containsString(e.Tags, t) {
				return false
			}
		}
	}
	if q := strings.ToLower(strings.TrimSpace(f.Query)); q != "" {
		hay := strings.ToLower(e.Name + " " + e.Title + " " + e.Summary + " " + e.Body)
		if !strings.Contains(hay, q) {
			return false
		}
	}
	return true
}

func containsString(list []string, v string) bool {
	for _, x := range list {
		if x == v {
			return true
		}
	}
	return false
}

// 时间一律 UTC RFC3339（秒精度）；零值为空串。
func fmtTime(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.UTC().Format(time.RFC3339)
}

// parseTime 解析头里的时间；解析不了返回零值（调用方按「未知」处理）。
func parseTime(s string) time.Time {
	s = strings.TrimSpace(s)
	if s == "" {
		return time.Time{}
	}
	for _, layout := range []string{time.RFC3339, "2006-01-02 15:04:05", "2006-01-02"} {
		if t, err := time.Parse(layout, s); err == nil {
			return t
		}
	}
	return time.Time{}
}
