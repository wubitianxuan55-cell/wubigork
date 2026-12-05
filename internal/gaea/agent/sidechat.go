package agent

import (
	"context"
	"fmt"
	"os"
	"strings"
	"sync"

	"github.com/gaea/gaea/internal/gaea/agent/session"
	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/spaces"
)

// SidechatDelta 是侧聊线程一轮里的一路流增量：正文（Reasoning=false）或思考
// 推理增量（Reasoning=true）。官方侧聊转录把两路画成不同的流式行，所以分开交
// 给宿主，而不是只给合并后的文本。
type SidechatDelta struct {
	Reasoning bool
	Text      string
}

// SidechatRunner 是宿主侧侧聊线程执行面。线程复用持久子代理 transcript，
// 因此工具、权限、并发闸、事件落盘和冷恢复都与普通子代理同源。
type SidechatRunner interface {
	StartSidechat(ctx context.Context, title string, seed []provider.Message) (string, error)
	PromptSidechat(ctx context.Context, ref, title, prompt, engine, model string, seed []provider.Message, emit func(SidechatDelta)) error
	CancelSidechat(ref string) error
	DisposeSidechat(ref string) error
}

type sidechatHandle struct {
	run      *SubagentRun
	mu       sync.Mutex
	disposed bool
	active   sync.WaitGroup
}

// StartSidechat 建立一个空侧聊线程并立即返回 sa_ ref。空线程先落 queued
// 侧车，因此官方会话列表能马上看到它；首条 prompt 到达后才真正调用模型。
func (t *TaskTool) StartSidechat(ctx context.Context, title string, seed []provider.Message) (string, error) {
	run, err := t.prepareRun(ctx, "", false)
	if err != nil {
		return "", err
	}
	if run == nil || run.Ref == "" {
		return "", fmt.Errorf("sidechat requires a persisted subagent transcript store")
	}
	run.Title = strings.TrimSpace(title)
	run.Depth = 1
	if len(seed) > 0 {
		run.Session.Seed(seed)
	}
	if err := t.transcripts.MarkQueued(run); err != nil {
		return "", fmt.Errorf("create sidechat thread: %w", err)
	}
	t.sidechatMu.Lock()
	if t.sidechats == nil {
		t.sidechats = map[string]*sidechatHandle{}
	}
	t.sidechats[run.Ref] = &sidechatHandle{run: run}
	t.sidechatMu.Unlock()
	return run.Ref, nil
}

func (t *TaskTool) sidechatHandle(ctx context.Context, ref string) (*sidechatHandle, error) {
	ref = strings.TrimSpace(ref)
	if !ValidRunRef(ref) {
		return nil, fmt.Errorf("invalid sidechat reference")
	}
	t.sidechatMu.Lock()
	handle := t.sidechats[ref]
	t.sidechatMu.Unlock()
	if handle != nil {
		return handle, nil
	}
	// 冷线程：进程重启或 dispose 后从磁盘恢复同一 transcript，再续写。
	// queued/running 侧车可能是上次进程遗留的，普通 continue_from 会拒绝；
	// 侧聊专用重开路径同时兼容“空线程从未起跑”。
	run, err := t.openSidechatRun(ctx, ref)
	if err != nil {
		return nil, err
	}
	if run == nil {
		return nil, fmt.Errorf("sidechat transcript store is unavailable")
	}
	handle = &sidechatHandle{run: run}
	t.sidechatMu.Lock()
	if t.sidechats == nil {
		t.sidechats = map[string]*sidechatHandle{}
	}
	if existing := t.sidechats[ref]; existing != nil {
		run.Release()
		handle = existing
	} else {
		t.sidechats[ref] = handle
	}
	t.sidechatMu.Unlock()
	return handle, nil
}

func (t *TaskTool) openSidechatRun(ctx context.Context, ref string) (*SubagentRun, error) {
	if t.transcripts == nil {
		return nil, fmt.Errorf("sidechat transcript store is unavailable")
	}
	meta, err := t.transcripts.loadMeta(ref)
	if err != nil {
		return nil, fmt.Errorf("sidechat thread not found: %w", err)
	}
	space := spaces.Normalize(SpaceFromContext(ctx))
	if meta.Space != "" && spaces.Valid(meta.Space) && meta.Space != space {
		return nil, fmt.Errorf("sidechat space mismatch: thread %q != request %q", meta.Space, space)
	}
	sess := session.New(t.sysPrompt)
	if loaded, loadErr := session.Load(t.transcripts.transcriptPathUnlocked(ref)); loadErr == nil {
		sess = loaded
	} else if !os.IsNotExist(loadErr) {
		return nil, fmt.Errorf("load sidechat transcript: %w", loadErr)
	}
	sess.SetSpace(space)
	return &SubagentRun{
		Ref: ref, Session: sess, Title: meta.Title, Space: space,
		Model: meta.Model,
		store: t.transcripts,
	}, nil
}

// PromptSidechat 向一个线程追加一轮输入；调用方负责串行化同一线程的 prompt。
// emit 只转发正文与思考的流增量，权威 transcript 仍由 SubagentStore 快照落盘。
func (t *TaskTool) PromptSidechat(
	ctx context.Context,
	ref, title, prompt, engine, model string,
	seed []provider.Message,
	emit func(SidechatDelta),
) error {
	prompt = strings.TrimSpace(prompt)
	if prompt == "" {
		return fmt.Errorf("prompt is required")
	}
	handle, err := t.sidechatHandle(ctx, ref)
	if err != nil {
		return err
	}
	handle.mu.Lock()
	if handle.disposed {
		handle.mu.Unlock()
		return fmt.Errorf("sidechat thread was disposed")
	}
	handle.active.Add(1)
	handle.mu.Unlock()
	defer handle.active.Done()

	run := handle.run
	if len(seed) > 0 && !run.Session.HasContent() {
		run.Session.Seed(seed)
	}
	run.Title = strings.TrimSpace(title)
	run.Model = strings.TrimSpace(model)

	var routed provider.LLMProvider
	engine, model = strings.TrimSpace(engine), strings.TrimSpace(model)
	if engine != "" || model != "" {
		if engine == "" || model == "" {
			return fmt.Errorf("sidechat route requires both engine and model")
		}
		if t.routeFactory == nil {
			return fmt.Errorf("sidechat model routing is not configured")
		}
		providerRoute, err := t.routeFactory(engine, model)
		if err != nil {
			return fmt.Errorf("sidechat route unavailable: %w", err)
		}
		routed = &routedProv{LLMProvider: providerRoute, model: model}
	}

	runCtx := withSubagentSessionID(ctx, ref)
	runCtx = withSubagentDepth(runCtx, 1)
	subReg := mustSubRegAt(t, nil, 1)
	maxSteps := t.maxSteps / 2
	if maxSteps < 5 {
		maxSteps = 5
	}
	sink := event.FuncSink(func(e event.Event) {
		if emit == nil || e.Text == "" {
			return
		}
		switch e.Kind {
		case event.Text:
			emit(SidechatDelta{Text: e.Text})
		case event.Reasoning:
			emit(SidechatDelta{Reasoning: true, Text: e.Text})
		}
	})
	result, err := t.runForeground(runCtx, run, false, func(runCtx context.Context) (string, error) {
		answer, _, runErr := t.runSubSession(runCtx, routed, prompt, subReg, sink, run, maxSteps, nil, nil)
		return answer, runErr
	})
	_, finishErr := t.finalizeRun(result, err, run)
	return finishErr
}

// CancelSidechat 中止当前回合；已排队的下一轮由上层侧聊服务保留。
func (t *TaskTool) CancelSidechat(ref string) error {
	if err := InterruptSubagent(ref); err != nil && !strings.Contains(err.Error(), "不在运行") {
		return err
	}
	return nil
}

// DisposeSidechat 等当前回合退出、收口未完成状态并释放内存句柄。磁盘
// transcript 与标题仍在，下一次 Prompt 会自动冷恢复。
func (t *TaskTool) DisposeSidechat(ref string) error {
	ref = strings.TrimSpace(ref)
	t.sidechatMu.Lock()
	handle := t.sidechats[ref]
	t.sidechatMu.Unlock()
	if handle == nil {
		return nil
	}
	handle.mu.Lock()
	handle.disposed = true
	handle.mu.Unlock()
	_ = t.CancelSidechat(ref)
	handle.active.Wait()
	if t.transcripts != nil {
		if status, err := t.transcripts.PeekStatus(ref); err == nil &&
			(status == SubagentQueued || status == SubagentRunning) {
			_ = t.transcripts.SaveAborted(handle.run)
		}
	}
	handle.run.Release()
	t.sidechatMu.Lock()
	if t.sidechats[ref] == handle {
		delete(t.sidechats, ref)
	}
	t.sidechatMu.Unlock()
	return nil
}
