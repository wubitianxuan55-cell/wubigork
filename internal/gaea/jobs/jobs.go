// Package jobs is the session-scoped background-job registry behind the agent's
// background tools (bash run_in_background, task run_in_background) and the
// bash_output / kill_shell / wait tools. A Manager owns a context whose lifetime
// is the session, NOT a single turn — so a job started in one turn keeps running
// across turns and is cancelled only when the controller closes (or kill_shell is
// called). Tools reach the Manager through the call context (WithManager /
// FromContext), the same injection pattern the `ask` tool uses for the asker.
//
// The Manager emits a user-visible Notice when a job starts and finishes, and
// accumulates a one-line completion summary that the controller drains into the
// next turn (DrainCompletedNote) so the model itself learns of completions.
package jobs

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/nilutil"
)

// Status is a job's lifecycle state.
type Status string

const (
	Running Status = "running"
	Done    Status = "done"
	Failed  Status = "failed"
	Killed  Status = "killed"
)

// View is a read-only snapshot of a job for the status bar.
type View struct {
	ID        string `json:"id"`
	Kind      string `json:"kind"`
	Label     string `json:"label"`
	Status    string `json:"status"`
	StartedAt int64  `json:"startedAt"` // unix milliseconds
}

// Result is one job's terminal (or current) state returned by Wait.
type Result struct {
	ID     string
	Kind   string
	Label  string
	Status Status
	Output string // the terminal result text, or the streamed buffer when no result was set
}

// Job is one background job. The mutex guards the streaming buffer and the
// terminal fields; the run goroutine writes them, readers (Output/Wait/snapshots)
// take the same lock.
type Job struct {
	ID       string
	Kind     string // "bash" | "task"
	Label    string
	Pid      int    // OS process PID (set by bash.go for kill_shell fallback on Windows)
	ParentID string // 派生该 job 的父任务 ID（主回合派生为空；终止级联用）

	mu         sync.Mutex
	buf        bytes.Buffer
	readOffset int
	status     Status
	result     string
	resultRead bool // result already surfaced by Output (task jobs stream nothing to buf)
	startedAt  int64
	cancel     context.CancelFunc
	done       chan struct{}
	ctx        context.Context // job 运行 ctx（测试与诊断读；值继承见 StartInheriting）
}

// Manager is the session's background-job table. It is safe for concurrent use.
type Manager struct {
	sink   event.Sink
	root   context.Context
	cancel context.CancelFunc

	mu        sync.Mutex
	seq       int
	jobs      map[string]*Job
	order     []string
	completed []string // finished-job summaries awaiting drain into the next turn

	// children 是「父 job ID → 其派生子 job ID」链（终止级联）：Kill 父任务
	// 时 BFS 级联取消全部存活后代。仅 StartIn 检出父 ctx 时登记。
	children map[string][]string

	// onCompletion（Z6 蒸馏刀）：任务终态回调——controller 以此实现后台
	// 完成主动唤醒（无回合在跑时拉起合成回合消费完成注记）。回调在
	// recordCompletion 的锁外触发，须自行并发安全。
	onCompletion func()
}

// SetOnCompletion 注册任务终态回调（构造后一次性接线；nil=清除）。
func (m *Manager) SetOnCompletion(fn func()) {
	m.mu.Lock()
	m.onCompletion = fn
	m.mu.Unlock()
}

// terminalJobLimit caps how many finished jobs the manager retains. Evicted jobs
// become unknown to Output/Wait/Kill — recent completions stay readable, ancient
// ones stop pinning their output buffers in long-lived sessions.
const terminalJobLimit = 32

// NewManager returns a Manager whose jobs run under a fresh session-scoped
// context (cancelled by Close). sink receives job-lifecycle notices; pass the
// session's synchronized sink (event.Sync) since jobs emit from goroutines.
func NewManager(sink event.Sink) *Manager {
	if nilutil.IsNil(sink) {
		sink = event.Discard
	}
	root, cancel := context.WithCancel(context.Background())
	return &Manager{sink: sink, root: root, cancel: cancel, jobs: map[string]*Job{}}
}

// jobWriter appends a job's streamed output under its lock so a concurrent
// Output read never races the producing goroutine.
type jobWriter struct{ j *Job }

func (w jobWriter) Write(p []byte) (int, error) {
	w.j.mu.Lock()
	defer w.j.mu.Unlock()
	return w.j.buf.Write(p)
}

// Start launches run on a goroutine under the manager's session context and
// returns the job immediately. run streams output to the writer and returns the
// terminal result text (a task's final answer; a bash job streams everything to
// the buffer and returns ""). The job is marked killed when its context was
// cancelled, failed on any other error, else done.
func (m *Manager) Start(kind, label string, run func(ctx context.Context, out io.Writer) (string, error)) *Job {
	return m.StartIn(context.Background(), kind, label, run)
}

// StartIn 与 Start 相同，但把「调用方 ctx 里嵌的 job ID」（若有）登记为新
// job 的父任务（终止级联，2b 调研回填：中止父任务必须连带终止其派生的
// 子任务/后台命令）。后台 task/bash 工具在自己的 Execute ctx（= 父 job 的
// run ctx，已嵌父 job ID）里派生新 job 时自动成链；主回合派生的 job 无父，
// 行为与 Start 完全一致。
func (m *Manager) StartIn(caller context.Context, kind, label string, run func(ctx context.Context, out io.Writer) (string, error)) *Job {
	return m.start(caller, kind, label, run, false)
}

// StartInheriting 同 StartIn，但 job ctx 继承 caller 的 **value 链**（取消仍
// 以 m.root 为根，caller 被取消不连带 job）。审计 P1 GA1-08：StartIn 的 job
// ctx 从 root（Background 派生）新建，caller 的空间/trace/evidence/memory
// 队列等 value 全部丢失，调用方只能逐字段手工补注且永远补不全。
func (m *Manager) StartInheriting(caller context.Context, kind, label string, run func(ctx context.Context, out io.Writer) (string, error)) *Job {
	return m.start(caller, kind, label, run, true)
}

// detachedValues 是「只继承 value、不继承取消」的 context：Value 委托 parent，
// Done/Err/Deadline 走内嵌的 base（通常是 root 派生的 job ctx）。
type detachedValues struct {
	context.Context
	parent context.Context
}

func (d detachedValues) Value(key any) any { return d.parent.Value(key) }

func (m *Manager) start(caller context.Context, kind, label string, run func(ctx context.Context, out io.Writer) (string, error), inheritValues bool) *Job {
	parentID, _ := JobIDFromContext(caller)
	m.mu.Lock()
	m.seq++
	id := fmt.Sprintf("%s-%d", kind, m.seq)
	ctx, cancel := context.WithCancel(m.root)
	if inheritValues && caller != nil {
		// 值链取自 caller、取消链留在 root：jobIDKey 随后的 WithValue 盖在
		// 最上层，不会被 caller 链里的父 job ID 遮蔽。
		ctx = detachedValues{Context: ctx, parent: caller}
	}
	ctx = context.WithValue(ctx, jobIDKey{}, id)
	j := &Job{ID: id, ParentID: parentID, Kind: kind, Label: label, status: Running, startedAt: nowMs(), cancel: cancel, done: make(chan struct{}), ctx: ctx}
	m.jobs[id] = j
	m.order = append(m.order, id)
	if parentID != "" {
		if m.children == nil {
			m.children = map[string][]string{}
		}
		m.children[parentID] = append(m.children[parentID], id)
	}
	m.mu.Unlock()

	m.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelInfo, Text: startedText(kind, id, label)})

	go func() {
		defer func() {
			if r := recover(); r != nil {
				slog.Error("jobs: run panic recovered", "job", id, "panic", r)
				j.mu.Lock()
				j.result = fmt.Sprintf("job panic: %v", r)
				j.status = Failed
				st := j.status
				j.mu.Unlock()
				m.recordCompletion(id, kind, label, st, fmt.Errorf("job panic: %v", r))
				close(j.done)
			}
		}()
		result, err := run(ctx, jobWriter{j})
		j.mu.Lock()
		j.result = result
		switch {
		case ctx.Err() != nil:
			j.status = Killed
		case err != nil:
			j.status = Failed
			if result == "" {
				j.result = err.Error()
			}
		default:
			j.status = Done
		}
		st := j.status
		j.mu.Unlock()
		// Record completion (queue the drain note + emit the closing Notice) BEFORE
		// signalling done, so a Wait that unblocks on j.done sees the note already
		// queued — otherwise DrainCompletedNote can race ahead of the bookkeeping.
		m.recordCompletion(id, kind, label, st, err)
		close(j.done)
	}()
	return j
}

// recordCompletion queues the finished-job summary for DrainCompletedNote and
// emits a closing Notice (warn for a failure, info otherwise).
func (m *Manager) recordCompletion(id, kind, label string, st Status, err error) {
	tag := id
	if label != "" {
		tag = fmt.Sprintf("%s (%s)", id, label)
	}
	m.mu.Lock()
	m.completed = append(m.completed, fmt.Sprintf("%s — %s", tag, st))
	m.pruneTerminalLocked()
	hook := m.onCompletion
	m.mu.Unlock()

	level, text := event.LevelInfo, fmt.Sprintf("background %s finished: %s", kind, id)
	switch st {
	case Failed:
		level, text = event.LevelWarn, fmt.Sprintf("background %s failed: %s — %v", kind, id, err)
	case Killed:
		text = fmt.Sprintf("background %s killed: %s", kind, id)
	}
	m.sink.Emit(event.Event{Kind: event.Notice, Level: level, Text: text})
	if hook != nil {
		hook() // Z6：完成注记已入队，唤醒判断交给 controller（锁外，防递归死锁）
	}
}

// pruneTerminalLocked evicts the oldest terminal jobs beyond terminalJobLimit so
// m.jobs/m.order stay bounded in long sessions. Running jobs are never evicted.
// Caller holds m.mu; the inner j.mu take follows the same m.mu → j.mu order as
// resolve/Running.
func (m *Manager) pruneTerminalLocked() {
	var terminal []string
	for _, id := range m.order {
		j := m.jobs[id]
		if j == nil {
			continue
		}
		j.mu.Lock()
		finished := j.status != Running
		j.mu.Unlock()
		if finished {
			terminal = append(terminal, id)
		}
	}
	if len(terminal) <= terminalJobLimit {
		return
	}
	evict := make(map[string]bool, len(terminal)-terminalJobLimit)
	for _, id := range terminal[:len(terminal)-terminalJobLimit] {
		evict[id] = true
	}
	kept := make([]string, 0, len(m.order)-len(evict))
	for _, id := range m.order {
		if !evict[id] {
			kept = append(kept, id)
		}
	}
	m.order = kept
	for id := range evict {
		delete(m.jobs, id)
		// 级联链随 job 一并回收（刀I v4.253，普查二遍#9）：改前 children
		// 只增不清，已淘汰 job 的映射随进程内后台派生数累积。
		delete(m.children, id)
	}
}

func (m *Manager) get(id string) *Job {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.jobs[id]
}

// Output returns the job's output produced since the last Output call plus its
// current status. ok is false when the id is unknown.
func (m *Manager) Output(id string) (text string, status Status, ok bool) {
	j := m.get(id)
	if j == nil {
		return "", "", false
	}
	j.mu.Lock()
	defer j.mu.Unlock()
	full := j.buf.String()
	text = full[j.readOffset:]
	j.readOffset = len(full)
	// A task job streams nothing to the buffer — its answer lands in result. Once
	// it is terminal with no buffered output, surface that result once so a task's
	// answer is visible here too (bash_output's description promises task support).
	if text == "" && j.status != Running && j.result != "" && !j.resultRead {
		text = j.result
		j.resultRead = true
	}
	return text, j.status, true
}

// Kill cancels a running job. Returns false when the id is unknown or the job has
// already finished.
func (m *Manager) Kill(id string) bool {
	j := m.get(id)
	if j == nil {
		return false
	}
	j.mu.Lock()
	running := j.status == Running
	j.mu.Unlock()
	if !running {
		return false
	}
	j.cancel()
	// 终止级联（2b 调研回填，claude-code/cline 同款语义）：父任务被杀时，
	// 其派生的全部存活后代（后台子任务/后台命令）连带取消。bash job 的
	// ctx watcher 会随即强杀进程树，无需额外处理。
	for _, child := range m.runningDescendants(id) {
		if cj := m.get(child); cj != nil {
			cj.cancel()
		}
	}
	return true
}

// runningDescendants BFS 收集 id 的全部存活后代 job ID（跨多层；已终态的
// 中间节点仍继续下钻——其存活的子代同样属于被遗弃链）。
func (m *Manager) runningDescendants(id string) []string {
	m.mu.Lock()
	defer m.mu.Unlock()
	var out []string
	queue := []string{id}
	seen := map[string]bool{id: true}
	for len(queue) > 0 {
		cur := queue[0]
		queue = queue[1:]
		for _, child := range m.children[cur] {
			if seen[child] {
				continue
			}
			seen[child] = true
			if j, ok := m.jobs[child]; ok {
				j.mu.Lock()
				running := j.status == Running
				j.mu.Unlock()
				if running {
					out = append(out, child)
				}
			}
			queue = append(queue, child)
		}
	}
	return out
}

// Wait blocks until the named jobs (or every currently-running job when ids is
// empty) reach a terminal state, or ctx is cancelled, or timeoutSec elapses
// (0 = no timeout). It returns each target's snapshot regardless of why it
// returned, so a timeout still reports partial progress.
func (m *Manager) Wait(ctx context.Context, ids []string, timeoutSec int) []Result {
	targets := m.resolve(ids)
	if len(targets) == 0 {
		return nil
	}
	var timeout <-chan time.Time
	if timeoutSec > 0 {
		t := time.NewTimer(time.Duration(timeoutSec) * time.Second)
		defer t.Stop()
		timeout = t.C
	}
	for _, j := range targets {
		select {
		case <-j.done:
		case <-ctx.Done():
			return m.results(targets)
		case <-timeout:
			return m.results(targets)
		}
	}
	return m.results(targets)
}

// WaitAny 阻塞到任一目标 job 到终态（或超时/取消）即返回全量快照——fb 批
// P2-9：并行多路时「任一完成即可先处理」，替代全量阻塞后的反复轮询。
// 结果仍含未完成 job 的当前进度（status=running），由调用方按状态分流。
// done 通知经缓冲扇出（容量=目标数）：先返回后剩余 goroutine 各自投递一次
// 即结束，不泄漏。
func (m *Manager) WaitAny(ctx context.Context, ids []string, timeoutSec int) []Result {
	targets := m.resolve(ids)
	if len(targets) == 0 {
		return nil
	}
	var timeout <-chan time.Time
	if timeoutSec > 0 {
		t := time.NewTimer(time.Duration(timeoutSec) * time.Second)
		defer t.Stop()
		timeout = t.C
	}
	first := make(chan struct{}, len(targets))
	for _, j := range targets {
		jj := j
		go func() { <-jj.done; first <- struct{}{} }()
	}
	select {
	case <-first:
	case <-ctx.Done():
	case <-timeout:
	}
	return m.results(targets)
}

// resolve maps requested ids to jobs; an empty list selects all running jobs.
func (m *Manager) resolve(ids []string) []*Job {
	m.mu.Lock()
	defer m.mu.Unlock()
	var out []*Job
	if len(ids) == 0 {
		for _, id := range m.order {
			j := m.jobs[id]
			j.mu.Lock()
			running := j.status == Running
			j.mu.Unlock()
			if running {
				out = append(out, j)
			}
		}
		return out
	}
	for _, id := range ids {
		if j := m.jobs[id]; j != nil {
			out = append(out, j)
		}
	}
	return out
}

func (m *Manager) results(targets []*Job) []Result {
	out := make([]Result, 0, len(targets))
	for _, j := range targets {
		j.mu.Lock()
		text := j.result
		if text == "" {
			text = j.buf.String()
		}
		out = append(out, Result{ID: j.ID, Kind: j.Kind, Label: j.Label, Status: j.status, Output: text})
		j.mu.Unlock()
	}
	return out
}

// Running returns a snapshot of the still-running jobs (for the status bar).
func (m *Manager) Running() []View {
	m.mu.Lock()
	defer m.mu.Unlock()
	var out []View
	for _, id := range m.order {
		j := m.jobs[id]
		j.mu.Lock()
		if j.status == Running {
			out = append(out, View{ID: j.ID, Kind: j.Kind, Label: j.Label, Status: string(j.status), StartedAt: j.startedAt})
		}
		j.mu.Unlock()
	}
	return out
}

// DrainCompletedNote returns (and clears) a one-line summary of jobs that
// finished since the last drain, for the controller to fold into the next turn
// so the model learns of completions. "" when nothing finished.
func (m *Manager) DrainCompletedNote() string {
	m.mu.Lock()
	c := m.completed
	m.completed = nil
	m.mu.Unlock()
	if len(c) == 0 {
		return ""
	}
	return "Background jobs finished since your last message: " + strings.Join(c, "; ") +
		". Read their output with bash_output or wait if you still need it."
}

// Close cancels the session context, terminating every running job. Safe to call
// once at controller shutdown.
func (m *Manager) Close() { m.cancel() }

func nowMs() int64 { return time.Now().UnixMilli() }

func startedText(kind, id, label string) string {
	if label != "" {
		return fmt.Sprintf("background %s started: %s (%s)", kind, id, label)
	}
	return fmt.Sprintf("background %s started: %s", kind, id)
}

// --- call-context injection (mirrors agent.CallContext) ---

type ctxKey struct{}

// WithManager stamps ctx with the job manager so tools can reach it via
// FromContext. The agent sets this on every tool call's context.
func WithManager(ctx context.Context, m *Manager) context.Context {
	return context.WithValue(ctx, ctxKey{}, m)
}

// FromContext returns the job manager set by the agent, if any. ok is false for a
// plain context (headless tests, calls outside the run loop).
func FromContext(ctx context.Context) (*Manager, bool) {
	m, ok := ctx.Value(ctxKey{}).(*Manager)
	return m, ok && m != nil
}

// --- job ID in context (for run functions to discover their own ID) ---

type jobIDKey struct{}

// JobIDFromContext returns the job ID embedded in the run context by Start.
func JobIDFromContext(ctx context.Context) (string, bool) {
	id, ok := ctx.Value(jobIDKey{}).(string)
	return id, ok
}

// SetPid records the OS process PID for a background job so kill_shell can
// fall back to process-tree termination (e.g. taskkill /T on Windows).
func (m *Manager) SetPid(id string, pid int) {
	j := m.get(id)
	if j == nil {
		return
	}
	j.mu.Lock()
	j.Pid = pid
	j.mu.Unlock()
}

// Pid returns the OS process PID for the named job, or 0 if unknown.
func (m *Manager) Pid(id string) int {
	j := m.get(id)
	if j == nil {
		return 0
	}
	j.mu.Lock()
	defer j.mu.Unlock()
	return j.Pid
}
