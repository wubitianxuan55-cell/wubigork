// Package feedback 是 AI 反馈库（2026-11-20 用户立项，2026-11-29 包 1b 加强）。
//
// 用途：模型在任务中遇到工具不顺手、行为不对、缺能力、流程摩擦时，经 ai_feedback
// 工具主动提交。这是给后期优化迭代 gaea 用的开发台账，不是记忆。
//
// 两条定死的话（2026-11-29 用户令）：
//
//   - 反馈不是记忆，任何反馈内容都不进模型上下文：不进会话前缀、不进召回、
//     memory_search 查不到、批次文件不自动注入。本包独立成库（<userDir>\feedback\），
//     不放在 memory\ 目录下；mnemo 包不引用本包——记忆库在路径上就够不着它。
//   - 反馈不问用户：提不提、提什么由模型自己决定，写入不需要确认卡。系统的
//     职责是提醒它（循环守卫触发时在对话尾部提醒，见 agent 包）。
//
// 存储：一条反馈一个 JSON 文件（<root>\<id>.json），原子写；读取时坏文件跳过
// （单个文件损坏不炸整库）。旧库 <userDir>\ai-feedback.jsonl 在第一次打开时
// 一次性导入，旧文件原样留着。
package feedback

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/gaea/gaea/internal/gaea/fileutil"
)

// 状态（closed set）。
const (
	StatusNew       = "new"       // 待分诊
	StatusTriaging  = "triaging"  // 处理中（已登记进某个批次）
	StatusFixed     = "fixed"     // 已修复：resolution 记提交号或说明
	StatusWontfix   = "wontfix"   // 不做
	StatusDuplicate = "duplicate" // 已并入另一条：mergedInto 指向它
)

// ValidStatus 报告 s 是否是已知状态。
func ValidStatus(s string) bool {
	switch s {
	case StatusNew, StatusTriaging, StatusFixed, StatusWontfix, StatusDuplicate:
		return true
	}
	return false
}

// 上下文的来路（Context.Source）。
const (
	ContextSourceProgram = "program" // 程序从会话上下文取
	ContextSourceModel   = "model"   // 旧数据里模型自报的板块（可能不准）
)

// 分类与严重度（closed set；与工具入参一致）。
var (
	categories = []string{"tool-friction", "bug", "missing-capability", "workflow", "other"}
	severities = []string{"low", "medium", "high"}
)

// ValidCategory / ValidSeverity 报告取值是否在枚举内。
func ValidCategory(s string) bool { return s == "" || contains(categories, s) }
func ValidSeverity(s string) bool { return s == "" || contains(severities, s) }

func contains(list []string, v string) bool {
	for _, x := range list {
		if x == v {
			return true
		}
	}
	return false
}

// Context 是一条反馈当时的运行环境。2026-11-29 起由程序从会话上下文取，不再让
// 模型填——实盘 6 条里 4 条把板块标错（办公会话自报 chat）。
type Context struct {
	// Source 是上下文的来路：program = 程序取；model = 旧数据里模型自报的
	// 板块（可能不准）；空 = 什么都没取到。
	Source     string `json:"source,omitempty"`
	Board      string `json:"board,omitempty"`
	Workspace  string `json:"workspace,omitempty"`
	SessionID  string `json:"sessionId,omitempty"`
	Model      string `json:"model,omitempty"`
	AppVersion string `json:"appVersion,omitempty"`
	// Tool / Error 是提交前最近一次失败的工具与报错首行（程序从会话历史里读）；
	// FailCount 是它在会话里连续出现的次数。没有失败过就都为空。
	Tool      string `json:"tool,omitempty"`
	Error     string `json:"error,omitempty"`
	FailCount int    `json:"failCount,omitempty"`
}

// Item 是一条 AI 反馈。
type Item struct {
	ID          string  `json:"id"`
	Title       string  `json:"title"`
	Detail      string  `json:"detail,omitempty"`
	Category    string  `json:"category,omitempty"`
	Severity    string  `json:"severity,omitempty"`
	Status      string  `json:"status"`
	Resolution  string  `json:"resolution,omitempty"`  // 提交号或说明（fixed / wontfix 时写）
	MergedInto  string  `json:"mergedInto,omitempty"`  // 已并入哪一条
	Batch       string  `json:"batch,omitempty"`       // 最近一次登记进的批次
	Origin      string  `json:"origin,omitempty"`      // model = 模型提交；legacy = 从旧库导入
	Occurrences int     `json:"occurrences,omitempty"` // 同一工具同一报错第几次出现（首次为 0）
	Context     Context `json:"context"`
	CreatedAt   string  `json:"createdAt"` // RFC3339
	UpdatedAt   string  `json:"updatedAt"`
}

// Now 是取当前时间的缝（测试可换）。
var Now = time.Now

// ErrNotFound 是条目不存在。
var ErrNotFound = errors.New("反馈条目不存在")

// appVersion 是 gaea 版本号（app 包启动时经 SetAppVersion 注入）。
var appVersion string

// SetAppVersion 注入 gaea 版本号，记进每条反馈的上下文。
func SetAppVersion(v string) { appVersion = strings.TrimSpace(v) }

// AppVersion 返回已注入的版本号。
func AppVersion() string { return appVersion }

// Store 是反馈库：一个目录，一条反馈一个文件。
type Store struct {
	root string
	mu   sync.Mutex
}

// Open 打开（必要时创建）反馈根目录。
func Open(root string) (*Store, error) {
	if strings.TrimSpace(root) == "" {
		return nil, errors.New("feedback: 反馈根目录为空")
	}
	if err := os.MkdirAll(root, 0o755); err != nil {
		return nil, err
	}
	return &Store{root: root}, nil
}

// Root 返回反馈根目录。
func (s *Store) Root() string { return s.root }

func (s *Store) path(id string) string { return filepath.Join(s.root, id+".json") }

var idSeq struct {
	sync.Mutex
	n uint64
}

// NewID 生成条目 ID（fb<纳秒>-<序号>，进程内唯一、按时间大致有序）。
func NewID() string {
	idSeq.Lock()
	idSeq.n++
	n := idSeq.n
	idSeq.Unlock()
	return fmt.Sprintf("fb%d-%d", Now().UnixNano(), n)
}

// Draft 是一次提交。Context 由工具层从会话取好带进来。
type Draft struct {
	Title    string
	Detail   string
	Category string
	Severity string
	Context  Context
}

// AddResult 是一次提交的落点。
type AddResult struct {
	Item   Item
	Merged bool // 并进了已有条目（同工具同报错），没有新建
}

// maxDetail 是正文的字节上限（防误把整段文档塞进来）。
const maxDetail = 8 << 10

// Add 提交一条反馈。上下文里的工具与报错能对上某条未结反馈的签名时并入那一条
// （出现次数加一），不另建文件。title 与 detail 必填。
func (s *Store) Add(d Draft) (AddResult, error) {
	title := strings.TrimSpace(d.Title)
	detail := strings.TrimSpace(d.Detail)
	if title == "" {
		return AddResult{}, errors.New("title is required：一句话概括问题（具体到工具/场景）")
	}
	if detail == "" {
		return AddResult{}, errors.New("detail is required：描述当时在做什么、工具返回了什么、期望是什么")
	}
	if len(detail) > maxDetail {
		return AddResult{}, fmt.Errorf("detail 超 8KiB 上限（%d bytes），请提炼后重提", len(detail))
	}
	if !ValidCategory(d.Category) {
		return AddResult{}, fmt.Errorf("category %q 不在枚举内", d.Category)
	}
	if !ValidSeverity(d.Severity) {
		return AddResult{}, fmt.Errorf("severity %q 不在枚举内", d.Severity)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if it, ok := s.bySignature(Signature(d.Context.Tool, d.Context.Error)); ok {
		it.Occurrences++
		it.UpdatedAt = stamp()
		return AddResult{Item: it, Merged: true}, s.write(it)
	}
	now := stamp()
	it := Item{
		ID:        NewID(),
		Title:     title,
		Detail:    detail,
		Category:  d.Category,
		Severity:  d.Severity,
		Status:    StatusNew,
		Origin:    "model",
		Context:   d.Context,
		CreatedAt: now,
		UpdatedAt: now,
	}
	if err := s.write(it); err != nil {
		return AddResult{}, err
	}
	return AddResult{Item: it}, nil
}

// bySignature 在未结反馈里找同签名的那一条（调用方持锁）。
func (s *Store) bySignature(sig string) (Item, bool) {
	if sig == "" {
		return Item{}, false
	}
	items := s.list(false)
	for i := range items {
		if openStatus(items[i].Status) && Signature(items[i].Context.Tool, items[i].Context.Error) == sig {
			return items[i], true
		}
	}
	return Item{}, false
}

// Patch 是一次修改：空串 = 不改。
type Patch struct {
	Status     string `json:"status,omitempty"`
	Resolution string `json:"resolution,omitempty"`
	Category   string `json:"category,omitempty"`
	Severity   string `json:"severity,omitempty"`
	Title      string `json:"title,omitempty"`
	Detail     string `json:"detail,omitempty"`
}

// Update 按 ID 修改一条反馈。状态改成 fixed / wontfix 时可以把 resolution 一起
// 写上（提交号或说明）；detail 仍受 8KiB 上限约束。
func (s *Store) Update(id string, p Patch) (Item, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	it, err := s.read(id)
	if err != nil {
		return Item{}, err
	}
	if p.Status != "" {
		if !ValidStatus(p.Status) {
			return Item{}, fmt.Errorf("status %q 不在枚举内", p.Status)
		}
		if p.Status == StatusDuplicate && it.MergedInto == "" {
			return Item{}, errors.New("status duplicate 只能经 Merge 进入（要指明并入哪一条）")
		}
		it.Status = p.Status
	}
	if p.Resolution != "" {
		it.Resolution = strings.TrimSpace(p.Resolution)
	}
	if p.Category != "" {
		if !ValidCategory(p.Category) {
			return Item{}, fmt.Errorf("category %q 不在枚举内", p.Category)
		}
		it.Category = p.Category
	}
	if p.Severity != "" {
		if !ValidSeverity(p.Severity) {
			return Item{}, fmt.Errorf("severity %q 不在枚举内", p.Severity)
		}
		it.Severity = p.Severity
	}
	if t := strings.TrimSpace(p.Title); t != "" {
		if len(t) > 300 {
			return Item{}, errors.New("title 超长（上限 300 字节）")
		}
		it.Title = t
	}
	if d := strings.TrimSpace(p.Detail); d != "" {
		if len(d) > maxDetail {
			return Item{}, fmt.Errorf("detail 超 8KiB 上限（%d bytes）", len(d))
		}
		it.Detail = d
	}
	it.UpdatedAt = stamp()
	return it, s.write(it)
}

// Merge 把 ids 并入 target：它们的 status 改成 duplicate、mergedInto 指向 target，
// 出现次数累加到 target 上。target 自身与不存在的 ID 报错。
func (s *Store) Merge(target string, ids []string) (Item, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	t, err := s.read(target)
	if err != nil {
		return Item{}, err
	}
	for _, id := range ids {
		id = strings.TrimSpace(id)
		if id == "" || id == target {
			continue
		}
		it, err := s.read(id)
		if err != nil {
			return Item{}, err
		}
		if it.MergedInto == target {
			continue // 已经并过
		}
		t.Occurrences += it.Occurrences + 1
		it.MergedInto, it.Status = target, StatusDuplicate
		it.UpdatedAt = stamp()
		if err := s.write(it); err != nil {
			return Item{}, err
		}
	}
	t.UpdatedAt = stamp()
	return t, s.write(t)
}

// Delete 按 ID 删除一条（文件一并删除）。
func (s *Store) Delete(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, err := s.read(id); err != nil {
		return err
	}
	if err := os.Remove(s.path(id)); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}

// Get 按 ID 读一条。
func (s *Store) Get(id string) (Item, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.read(id)
}

// List 列出全部反馈（不含已并入的）：出现次数多的在前，其次新的在前。结果恒非 nil。
func (s *Store) List() []Item {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.list(false)
}

// list 读全库（调用方持锁）。includeMerged = 连已并入的也列。
func (s *Store) list(includeMerged bool) []Item {
	names, err := os.ReadDir(s.root)
	if err != nil {
		return []Item{}
	}
	out := make([]Item, 0, len(names))
	for _, n := range names {
		name := n.Name()
		if n.IsDir() || !strings.HasSuffix(name, ".json") || strings.HasPrefix(name, "_") {
			continue
		}
		raw, err := os.ReadFile(filepath.Join(s.root, name))
		if err != nil {
			continue
		}
		var it Item
		// 坏文件、缺 ID 的文件跳过；状态不认识的按 new（防旧枚举漂移把条目藏掉）。
		if json.Unmarshal(raw, &it) != nil || strings.TrimSpace(it.ID) == "" {
			continue
		}
		if !ValidStatus(it.Status) {
			it.Status = StatusNew
		}
		if !includeMerged && it.MergedInto != "" {
			continue
		}
		out = append(out, it)
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Occurrences != out[j].Occurrences {
			return out[i].Occurrences > out[j].Occurrences
		}
		return out[i].CreatedAt > out[j].CreatedAt
	})
	return out
}

// read 按 ID 读一条（调用方持锁）。ID 只许是本库生成的形态（防路径穿越）。
func (s *Store) read(id string) (Item, error) {
	if !validID(id) {
		return Item{}, fmt.Errorf("反馈 ID %q 不合法", id)
	}
	raw, err := os.ReadFile(s.path(id))
	if err != nil {
		if os.IsNotExist(err) {
			return Item{}, ErrNotFound
		}
		return Item{}, err
	}
	var it Item
	if err := json.Unmarshal(raw, &it); err != nil || strings.TrimSpace(it.ID) == "" {
		return Item{}, fmt.Errorf("反馈条目 %s 损坏", id)
	}
	if !ValidStatus(it.Status) {
		it.Status = StatusNew
	}
	return it, nil
}

// write 原子写一条（调用方持锁）。
func (s *Store) write(it Item) error {
	raw, err := json.MarshalIndent(it, "", "  ")
	if err != nil {
		return err
	}
	return fileutil.AtomicWrite(s.path(it.ID), append(raw, '\n'), 0o644)
}

func stamp() string { return Now().UTC().Format(time.RFC3339) }

func validID(id string) bool {
	if id == "" || len(id) > 120 || strings.HasPrefix(id, "_") {
		return false
	}
	for _, r := range id {
		if !(r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '-') {
			return false
		}
	}
	return true
}
