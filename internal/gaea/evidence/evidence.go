package evidence

import (
	"context"
	"encoding/json"
	"fmt"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
)

// TodoItem mirrors the todo_write item shape the host needs for step matching.
type TodoItem struct {
	Content    string `json:"content"`
	Status     string `json:"status"`
	ActiveForm string `json:"activeForm,omitempty"`
	Level      int    `json:"level,omitempty"`
}

// TodoStepMatch is the result of matching complete_step.step against the latest
// successful todo_write list in this turn.
type TodoStepMatch struct {
	Found      bool
	Index      int
	Content    string
	Status     string
	ActiveForm string
}

// Receipt is the host-runtime record of one tool call. It stays in memory for
// the current agent turn and is not serialized into prompts or session state.
type Receipt struct {
	ToolName string          `json:"tool_name"`
	Args     json.RawMessage `json:"args,omitempty"`
	Success  bool            `json:"success"`
	Command  string          `json:"command,omitempty"`
	Step     string          `json:"step,omitempty"`
	TodoStep *TodoStepMatch  `json:"todo_step,omitempty"`
	Paths    []string        `json:"paths,omitempty"`
	Read     bool            `json:"read,omitempty"`
	Write    bool            `json:"write,omitempty"`
	Todos    []TodoItem      `json:"todos,omitempty"`
}

// Ledger stores the receipts available to complete_step for the current turn.
type Ledger struct {
	mu           sync.Mutex
	receipts     []Receipt
	lastTodoSeq  int  // 最近一条成功 todo_write 的下标+1（0 = 本回合还没有）
	strictVerify bool // V10.8: only enforce complete_step evidence in Plan Mode
}

func NewLedger() *Ledger { return &Ledger{} }

// SetStrictVerification enables/disables strict evidence verification.
// Should be set to true only in Plan Mode where complete_step receipts are required.
func (l *Ledger) SetStrictVerification(v bool) {
	if l == nil {
		return
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	l.strictVerify = v
}

// StrictVerification reports whether strict evidence checking is enabled.
func (l *Ledger) StrictVerification() bool {
	if l == nil {
		return false
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.strictVerify
}

// Reset clears receipts between user turns.
func (l *Ledger) Reset() {
	if l == nil {
		return
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	l.receipts = nil
	l.lastTodoSeq = 0
}

// Record appends a receipt. Failed receipts are retained for auditability but
// are never accepted by the HasSuccessful* matchers.
func (l *Ledger) Record(r Receipt) {
	if l == nil {
		return
	}
	r.Command = strings.TrimSpace(r.Command)
	r.Step = strings.TrimSpace(r.Step)
	r.Paths = normalizePaths(r.Paths)
	r.Todos = normalizeTodos(r.Todos)
	if r.Args != nil {
		cp := make(json.RawMessage, len(r.Args))
		copy(cp, r.Args)
		r.Args = cp
	}

	l.mu.Lock()
	defer l.mu.Unlock()
	// 持锁路径上只做一次 O(len(todos)) 的匹配：最近一条成功 todo_write 的位置由
	// lastTodoSeq 维护，不再反向扫全部 receipts（原实现每来一条 complete_step
	// 就回扫一遍 receipts，回合越长越贵）。
	if r.Success && r.ToolName == "complete_step" && r.Step != "" && r.TodoStep == nil {
		if n := l.lastTodoSeq; n > 0 && n <= len(l.receipts) {
			if match := matchTodoStep(r.Step, l.receipts[n-1].Todos); match.Found {
				r.TodoStep = &match
			}
		}
	}
	l.receipts = append(l.receipts, r)
	if r.Success && r.ToolName == "todo_write" {
		l.lastTodoSeq = len(l.receipts)
	}
}

func (l *Ledger) HasSuccessfulCommand(command string) bool {
	command = strings.TrimSpace(command)
	if l == nil || command == "" {
		return false
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	for _, r := range l.receipts {
		if r.Success && r.ToolName == "bash" && r.Command == command {
			return true
		}
	}
	return false
}

// SuccessfulCommands returns up to limit distinct successful bash commands
// recorded this turn, for use in diagnostic hints.
func (l *Ledger) SuccessfulCommands(limit int) []string {
	if l == nil {
		return nil
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	seen := map[string]bool{}
	var cmds []string
	for _, r := range l.receipts {
		if !r.Success || r.Command == "" || r.ToolName != "bash" || seen[r.Command] {
			continue
		}
		seen[r.Command] = true
		cmds = append(cmds, r.Command)
		if len(cmds) >= limit {
			break
		}
	}
	return cmds
}

func (l *Ledger) HasSuccessfulWrite(paths []string) bool {
	return l.hasSuccessfulPaths(paths, func(r Receipt) bool { return r.Write })
}

func (l *Ledger) HasSuccessfulReadOrWrite(paths []string) bool {
	return l.hasSuccessfulPaths(paths, func(r Receipt) bool { return r.Read || r.Write })
}

func (l *Ledger) MatchLatestTodoStep(step string) (TodoStepMatch, bool) {
	step = strings.TrimSpace(step)
	if l == nil || step == "" {
		return TodoStepMatch{}, false
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	for i := len(l.receipts) - 1; i >= 0; i-- {
		r := l.receipts[i]
		if !r.Success || r.ToolName != "todo_write" {
			continue
		}
		return matchTodoStep(step, r.Todos), true
	}
	return TodoStepMatch{}, false
}

// UnverifiedCompletedTodos reports current completed todos that transitioned
// from the latest prior successful todo_write receipt without a matching
// successful complete_step receipt earlier in the same turn. If this turn has no
// prior todo_write baseline, hasBaseline is false and callers should preserve
// the existing loose validation behavior.
func (l *Ledger) UnverifiedCompletedTodos(current []TodoItem) (missing []TodoStepMatch, hasBaseline bool) {
	current = normalizeTodos(current)
	if l == nil {
		return nil, false
	}

	l.mu.Lock()
	receipts := append([]Receipt(nil), l.receipts...)
	l.mu.Unlock()

	var previous []TodoItem
	for i := len(receipts) - 1; i >= 0; i-- {
		r := receipts[i]
		if !r.Success || r.ToolName != "todo_write" {
			continue
		}
		previous = r.Todos
		hasBaseline = true
		break
	}
	if !hasBaseline {
		return nil, false
	}

	// 命中集合一次建好再做集合差：对 receipts 只遍历一遍、每条 receipt 只匹配
	// 一次当前 todo 列表（原实现对每个 completed todo 重跑一遍全 receipts 扫描，
	// 复杂度随回合长度平方增长）。
	covered := completeStepCoveredIndices(receipts, current)

	for i, t := range current {
		if todoStatus(t.Status) != "completed" {
			continue
		}
		index := i + 1
		if previousTodoCompleted(index, t, previous) {
			continue
		}
		if covered[index] {
			continue
		}
		missing = append(missing, TodoStepMatch{
			Found:      true,
			Index:      index,
			Content:    t.Content,
			Status:     todoStatus(t.Status),
			ActiveForm: t.ActiveForm,
		})
	}
	return missing, true
}

// UnverifiedCompletedTransitions reports todos that transitioned to completed
// between two successful todo_write receipts within this turn without a
// matching successful complete_step receipt anywhere in the turn. The first
// write of the turn is the baseline — its completed items may be carried over
// from earlier turns this per-turn ledger cannot see — so only later
// transitions are judged. This is the normal-mode counterpart of the strict
// write-time gate (todo tool's verifyTodoCompletionTransitions) and is what
// the final-answer readiness check consumes.
func (l *Ledger) UnverifiedCompletedTransitions() []TodoStepMatch {
	if l == nil {
		return nil
	}
	l.mu.Lock()
	receipts := append([]Receipt(nil), l.receipts...)
	l.mu.Unlock()

	var missing []TodoStepMatch
	seen := map[string]bool{}
	previous := []TodoItem(nil)
	haveBaseline := false
	for _, r := range receipts {
		if !r.Success || r.ToolName != "todo_write" {
			continue
		}
		if haveBaseline {
			covered := completeStepCoveredIndices(receipts, r.Todos)
			for i, t := range r.Todos {
				if todoStatus(t.Status) != "completed" {
					continue
				}
				index := i + 1
				if previousTodoCompleted(index, t, previous) {
					continue
				}
				if covered[index] {
					continue
				}
				key := todoIdentityKey(t)
				if seen[key] {
					continue
				}
				seen[key] = true
				missing = append(missing, TodoStepMatch{
					Found:      true,
					Index:      index,
					Content:    t.Content,
					Status:     todoStatus(t.Status),
					ActiveForm: t.ActiveForm,
				})
			}
		}
		previous = r.Todos
		haveBaseline = true
	}
	return missing
}

func todoIdentityKey(t TodoItem) string {
	if t.Content != "" {
		return strings.ToLower(t.Content)
	}
	return strings.ToLower(t.ActiveForm)
}

func (l *Ledger) hasSuccessfulPaths(paths []string, accept func(Receipt) bool) bool {
	wanted := pathSet(normalizePaths(paths))
	if l == nil || len(wanted) == 0 {
		return false
	}
	found := map[string]bool{}

	l.mu.Lock()
	defer l.mu.Unlock()
	for _, r := range l.receipts {
		if !r.Success || !accept(r) {
			continue
		}
		for _, p := range r.Paths {
			if _, ok := wanted[p]; ok {
				found[p] = true
			}
		}
	}
	return len(found) == len(wanted)
}

type contextKey struct{}

func WithLedger(ctx context.Context, ledger *Ledger) context.Context {
	if ledger == nil {
		return ctx
	}
	return context.WithValue(ctx, contextKey{}, ledger)
}

func FromContext(ctx context.Context) (*Ledger, bool) {
	ledger, ok := ctx.Value(contextKey{}).(*Ledger)
	return ledger, ok && ledger != nil
}

func ReceiptFromToolCall(toolName string, args json.RawMessage, success bool, readOnly bool) Receipt {
	r := Receipt{
		ToolName: toolName,
		Args:     args,
		Success:  success,
	}

	var fields map[string]json.RawMessage
	if err := json.Unmarshal(args, &fields); err == nil {
		if toolName == "bash" {
			r.Command = stringField(fields, "command")
		}
		if toolName == "complete_step" {
			r.Step = stringField(fields, "step")
			// Also extract step_index (1-based integer) if step is empty.
			if r.Step == "" {
				if raw, ok := fields["step_index"]; ok {
					var idx float64
					if json.Unmarshal(raw, &idx) == nil && idx > 0 {
						r.Step = fmt.Sprintf("%d", int(idx))
					}
				}
			}
		}
		if toolName == "todo_write" {
			r.Todos = todoItemsField(fields, "todos")
		}
		r.Paths = extractPaths(fields)
	}

	if isWriterTool(toolName) {
		r.Write = true
	} else if isReaderTool(toolName) || (readOnly && len(r.Paths) > 0) {
		r.Read = true
	}
	return r
}

func isWriterTool(name string) bool {
	switch name {
	case "write_file", "edit_file", "move_file",
		// P1a 四类写升 agent 工具（2026-11-09 众神殿裁决 action-3）：Journal
		// 落账单点在 App 层 appendOfficeEvidence，agent 回执账（Receipt.Write
		// + extractPaths 的 path 参数）同步认账——三本账名单不再互不认账。
		// docx_accept 2026-11-25 起是 docx_apply 的 accept:true 写法（Journal
		// 记录名仍是 docx_accept，调用名只剩 docx_apply）。
		"docx_apply", "pptx_apply", "xlsx_apply",
		// dsh-office COM 实时协同档落盘口（2026-11-13 波1）：Journal 单点同在
		// appendOfficeEvidence（office_save 工具层直落）；office_edit 不落盘
		// 不认账，office_open 的模板复制/新建随 save 收口。
		"office_save":
		return true
	default:
		return false
	}
}

func isReaderTool(name string) bool {
	switch name {
	case "read_file", "ls", "grep":
		return true
	default:
		return false
	}
}

// isProducerTool 报告工具是否为「生成/导出类」产物工具：产物路径出现在
// output/output_path 参数中（format_convert 导出 Markdown、chart_gen/diagram_gen
// 落盘 png/svg、site_plan 底图叠绘落盘 png、office_generate 按 output_path
// 声明落点）。v4.23 前的前端启发式
// （WRITE_TOOL_NAMES + 正文扩展名白名单）不覆盖生成类，是产物漏登的主因之一，
// v4.24 权威产物登记表显式纳入；office_generate 为 P1a 声明入口（2026-11-09
// 众神殿裁决 action-3）。
func isProducerTool(name string) bool {
	switch name {
	case "format_convert", "chart_gen", "diagram_gen", "site_plan", "office_generate":
		return true
	default:
		return false
	}
}

// IsDeliverableTool 报告工具是否会向工作区落盘产物（v4.24 C1 权威产物
// 登记表的登记口径）：写类（isWriterTool：write_file/edit_file/move_file 三写
// + P1a 的 docx_apply/pptx_apply/xlsx_apply（2026-11-09 众神殿裁决 action-3；
// docx_accept 自 2026-11-25 起只是 docx_apply 的 accept:true 写法）+ office_save。
// 名单核对过工具注册表全集：v4.519 摘除从未注册的幽灵名
// notebook_edit/delete_range/delete_symbol，2026-11-25 再摘 multi_edit/
// edit_lines/replace——前端 lib/changes.ts 的 WRITE_TOOL_NAMES 为读旧日志仍留
// 着这几个名字，两侧名单因此并不一致）
// + 生成/导出类 5 种（isProducerTool：format_convert/chart_gen/diagram_gen/
// site_plan/office_generate）。
// bash/screen_capture 不登记：产物路径不出现在结构化参数里（bash 由命令
// 决定、screen_capture 落 .gaea/uploads/ 由系统生成路径），无法从参数权威
// 提取，不做启发式猜测；bash 的 durable 写由 P1b PublishGuard 发布边界拦截。
func IsDeliverableTool(name string) bool {
	return isWriterTool(name) || isProducerTool(name)
}

// ExtractDeliverablePaths 从工具调用参数中提取产物路径（交付口径，纯函数）。
// 与 extractPaths（证据链「改动面」口径）的差异：不收 source——move_file 的
// 交付物是 destination，源路径不是交付物（与前端 lib/changes.ts
// extractDeliverablePaths 对齐）。键按工具类别分派：
//   - 写类（isWriterTool）：path / file_path / notebook_path / destination
//     单值 + paths / file_paths 数组 + edits[].path / edits[].file_path
//     （multi_edit/edit_file 编辑片段）；
//   - 生成/导出类（isProducerTool）：output / output_path 落盘参数——path 在
//     生成类工具里是输入源文件（如 format_convert 的 docx），不是交付物，
//     不登记（office_generate 的声明落点键为 output_path）。
//
// 去重保持出现顺序，空白路径跳过。
func ExtractDeliverablePaths(name string, args json.RawMessage) []string {
	if len(args) == 0 {
		return nil
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(args, &fields); err != nil {
		return nil
	}
	var out []string
	seen := map[string]bool{}
	push := func(s string) {
		s = strings.TrimSpace(s)
		if s == "" || seen[s] {
			return
		}
		seen[s] = true
		out = append(out, s)
	}
	if isProducerTool(name) {
		push(stringField(fields, "output"))
		// office_generate 的声明写路径键（P1a；验收=声明路径=实际落点）。
		push(stringField(fields, "output_path"))
		// diagram_gen/site_plan 的 .drawio 导出键（2026-11-29 drawio 蒸馏刀③；
		// 缺省同名派生路径不经参数，由回执 drawio 字段可见，登记盲区已知）。
		push(stringField(fields, "drawio_output"))
		return out
	}
	for _, key := range []string{"path", "file_path", "notebook_path", "destination",
		// dsh-office COM 档（波3.5 实弹）：office_save 的目标文档键是 doc
		// （显式传 doc 保存当前文档的形态）；doc 缺省（纯 {} 沿用最近文档）
		// 仍无可提取参数——该形态回执文本带 Saved 路径，登记盲区已知。
		"doc"} {
		push(stringField(fields, key))
	}
	for _, key := range []string{"paths", "file_paths"} {
		for _, p := range stringSliceField(fields, key) {
			push(p)
		}
	}
	if raw, ok := fields["edits"]; ok {
		var edits []map[string]json.RawMessage
		if err := json.Unmarshal(raw, &edits); err == nil {
			for _, e := range edits {
				for _, key := range []string{"path", "file_path"} {
					push(stringField(e, key))
				}
			}
		}
	}
	return out
}

func extractPaths(fields map[string]json.RawMessage) []string {
	var paths []string
	for _, key := range []string{"path", "file_path", "notebook_path"} {
		if s := stringField(fields, key); s != "" {
			paths = append(paths, s)
		}
	}
	for _, key := range []string{"paths", "file_paths"} {
		paths = append(paths, stringSliceField(fields, key)...)
	}
	return paths
}

func stringField(fields map[string]json.RawMessage, key string) string {
	raw, ok := fields[key]
	if !ok {
		return ""
	}
	var s string
	if err := json.Unmarshal(raw, &s); err != nil {
		return ""
	}
	return strings.TrimSpace(s)
}

func stringSliceField(fields map[string]json.RawMessage, key string) []string {
	raw, ok := fields[key]
	if !ok {
		return nil
	}
	var values []string
	if err := json.Unmarshal(raw, &values); err != nil {
		return nil
	}
	return values
}

func todoItemsField(fields map[string]json.RawMessage, key string) []TodoItem {
	raw, ok := fields[key]
	if !ok {
		return nil
	}
	var todos []TodoItem
	if err := json.Unmarshal(raw, &todos); err != nil {
		return nil
	}
	return normalizeTodos(todos)
}

func normalizeTodos(todos []TodoItem) []TodoItem {
	out := make([]TodoItem, 0, len(todos))
	for _, t := range todos {
		t.Content = strings.TrimSpace(t.Content)
		t.Status = strings.TrimSpace(t.Status)
		t.ActiveForm = strings.TrimSpace(t.ActiveForm)
		out = append(out, t)
	}
	return out
}

func todoStatus(status string) string {
	status = strings.TrimSpace(status)
	if status == "" {
		return "pending"
	}
	return status
}

func previousTodoCompleted(index int, current TodoItem, previous []TodoItem) bool {
	if index >= 1 && index <= len(previous) {
		p := previous[index-1]
		if todoStatus(p.Status) == "completed" && sameTodoIdentity(current, p) {
			return true
		}
	}
	for _, p := range previous {
		if todoStatus(p.Status) == "completed" && sameTodoIdentity(current, p) {
			return true
		}
	}
	return false
}

func sameTodoIdentity(a, b TodoItem) bool {
	return sameStepText(a.Content, b.Content) || sameStepText(a.ActiveForm, b.ActiveForm)
}

// completeStepCoveredIndices 单遍扫描 receipts，返回「被某条成功 complete_step
// 覆盖」的 todo 序号集合（1-based）。口径与旧的逐 todo 判据
// hasSuccessfulCompleteStepForTodo 逐条等价（等价性由
// TestUnverifiedCompletedTodosLegacyEquivalence 以穷举矩阵钉住）：
//   - 只认 Success && ToolName=="complete_step" && Step 非空；
//   - receipt 已缓存 TodoStep（Record 填充）时按 sameTodoMatch 在当前列表里
//     重新定位——缓存的序号是「当时」todo 列表的序号，可能已经位移；
//   - 未缓存时回退 matchTodoStep(r.Step, current)，取它命中的那一个序号。
func completeStepCoveredIndices(receipts []Receipt, current []TodoItem) map[int]bool {
	covered := make(map[int]bool)
	if len(current) == 0 {
		return covered
	}
	for _, r := range receipts {
		if !r.Success || r.ToolName != "complete_step" || strings.TrimSpace(r.Step) == "" {
			continue
		}
		if r.TodoStep != nil && r.TodoStep.Found {
			for i := range current {
				if sameTodoMatch(current[i], *r.TodoStep) {
					covered[i+1] = true
				}
			}
			continue
		}
		if match := matchTodoStep(r.Step, current); match.Found {
			covered[match.Index] = true
		}
	}
	return covered
}

func sameTodoMatch(todo TodoItem, match TodoStepMatch) bool {
	return sameStepText(todo.Content, match.Content) || sameStepText(todo.ActiveForm, match.ActiveForm)
}

func matchTodoStep(step string, todos []TodoItem) TodoStepMatch {
	if n, ok := parseStepIndex(step); ok && n >= 1 && n <= len(todos) {
		t := todos[n-1]
		return TodoStepMatch{Found: true, Index: n, Content: t.Content, Status: t.Status, ActiveForm: t.ActiveForm}
	}
	for i, t := range todos {
		if sameStepText(step, t.Content) || sameStepText(step, t.ActiveForm) {
			return TodoStepMatch{Found: true, Index: i + 1, Content: t.Content, Status: t.Status, ActiveForm: t.ActiveForm}
		}
	}
	return TodoStepMatch{}
}

func parseStepIndex(step string) (int, bool) {
	step = strings.TrimSpace(strings.TrimSuffix(step, "."))
	n, err := strconv.Atoi(step)
	return n, err == nil
}

func sameStepText(a, b string) bool {
	a = strings.TrimSpace(a)
	b = strings.TrimSpace(b)
	return a != "" && b != "" && strings.EqualFold(a, b)
}

func pathSet(paths []string) map[string]bool {
	out := map[string]bool{}
	for _, p := range paths {
		if p != "" {
			out[p] = true
		}
	}
	return out
}

func normalizePaths(paths []string) []string {
	out := make([]string, 0, len(paths))
	for _, p := range paths {
		p = normalizePath(p)
		if p != "" {
			out = append(out, p)
		}
	}
	return out
}

func normalizePath(p string) string {
	p = strings.TrimSpace(p)
	if p == "" {
		return ""
	}
	p = strings.ReplaceAll(p, `\`, `/`)
	p = filepath.Clean(filepath.FromSlash(p))
	if runtime.GOOS == "windows" {
		p = strings.ToLower(p)
	}
	return p
}

// IncompleteTodos returns the items of a todo list that are not completed.
func IncompleteTodos(todos []TodoItem) []TodoStepMatch {
	incomplete := make([]TodoStepMatch, 0)
	for j, t := range todos {
		status := todoStatus(t.Status)
		if status == "completed" {
			continue
		}
		incomplete = append(incomplete, TodoStepMatch{
			Found:      true,
			Index:      j + 1,
			Content:    t.Content,
			Status:     status,
			ActiveForm: t.ActiveForm,
		})
	}
	return incomplete
}

// MatchStep resolves a complete_step.step (number, title, or drift-tolerant
// variant) against a todo list, returning the matched item.
func MatchStep(step string, todos []TodoItem) (TodoStepMatch, bool) {
	m := matchTodoStep(step, todos)
	return m, m.Found
}
