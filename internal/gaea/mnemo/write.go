package mnemo

// write.go — 会话写入面：remember 工具与面板共用的三个动作（存、删、查近邻）
// 都从「本会话看得见的范围」出发，归属由层级决定，不接收任意目录键——跨板块、
// 跨工作区在这里没有入口。
//
// 写完只刷新会话的可见集（召回、按名读立刻看得到），前缀不动：会话中途的
// 改动只进尾部，下一场会话才并入前缀。

import (
	"context"
	"fmt"
	"log/slog"
	"strings"
)

// 归属层级（closed set）。
const (
	LevelBoard     = "board"     // 板块级：该板块全部工作区生效
	LevelWorkspace = "workspace" // 工作区级：只在本工作区生效
)

// NormalizeLevel 清洗层级：去空白、转小写；空串原样返回（= 调用方按默认规则定），
// 不认识的返回 ErrInvalidLoc。
func NormalizeLevel(s string) (string, error) {
	switch l := strings.ToLower(strings.TrimSpace(s)); l {
	case "", LevelBoard, LevelWorkspace:
		return l, nil
	}
	return "", fmt.Errorf("%w：未知层级 %q", ErrInvalidLoc, s)
}

// Loc 返回会话自己的归属位置：有工作区 = 工作区级，没有 = 板块级。
func (se *Session) Loc() Loc {
	return Loc{Board: se.board, Dir: se.ws}
}

// Store 返回会话背后的记忆库（管理面用：列全部归属目录、回收站、导入）。
func (se *Session) Store() *Store { return se.store }

// Root 返回记忆根目录。
func (se *Session) Root() string { return se.store.root }

// locFor 把层级落成归属目录。没有工作区的会话（或层级为空）一律落板块级：
// 板块级在该板块所有工作区都可见，是「不确定归属」时最不容易丢的位置。
func (se *Session) locFor(level string) Loc {
	if level == LevelWorkspace && se.ws != "" {
		return Loc{Board: se.board, Dir: se.ws}
	}
	return Loc{Board: se.board}
}

// workspaceMeta 返回写进工作区 _workspace.json 的元数据：路径型工作区取绝对
// 路径、展示名用末段；具名工作区原样记标识。
func (se *Session) workspaceMeta() workspaceMeta {
	if se.named {
		return workspaceMeta{path: se.wsPath, name: se.wsName, verbatim: true}
	}
	return workspaceMeta{path: se.wsPath, name: se.wsName}
}

// Save 在会话里存一条记忆并刷新可见集。level 是归属层级（LevelBoard /
// LevelWorkspace；空 = 板块级）。工作区目录第一次落条目时用会话手里的真实
// 路径补 _workspace.json（比由目录键逆推可靠）。
//
// 确认门在调用方：agent 经 remember 工具写入必须先过确认卡。
func (se *Session) Save(ctx context.Context, level string, e Entry) (Entry, error) {
	level, err := NormalizeLevel(level)
	if err != nil {
		return Entry{}, err
	}
	l := se.locFor(level)
	if l.Dir != "" {
		if err := se.store.ensureWorkspace(l, se.workspaceMeta()); err != nil {
			return Entry{}, err
		}
	}
	saved, err := se.store.Save(ctx, l, e)
	if err != nil {
		return Entry{}, err
	}
	if err := se.Refresh(); err != nil {
		// 文件已落盘；可见集刷不动只是这一场会话暂时读不到它。
		slog.Warn("mnemo: 写入后刷新可见集失败", "name", saved.Name, "error", err)
	}
	return saved, nil
}

// Archive 把会话看得见的一条记忆放进回收站（按名；工作区级与板块级同名时
// 取工作区级那条，与 Get 同口径）。回收站里的条目不再出现在会话可见集，直到
// 恢复。可恢复；彻底删除只能走面板的 Purge。
func (se *Session) Archive(name string) (Entry, error) {
	e, ok := se.Get(name)
	if !ok {
		return Entry{}, ErrNotFound
	}
	if err := se.store.Archive(e.Loc, e.Name); err != nil {
		return Entry{}, err
	}
	if err := se.Refresh(); err != nil {
		slog.Warn("mnemo: 归档后刷新可见集失败", "name", e.Name, "error", err)
	}
	return e, nil
}

// Invalidate 把会话看得见的一条记忆标为失效（原文保留，注入面从此排除）。
// reason 是给人看的说明，supersededBy 是取代它的那条的名称，至少给一个。
// 回答被点踩且引用了这条记忆时走这里。
func (se *Session) Invalidate(name, reason, supersededBy string) (Entry, error) {
	e, ok := se.Get(name)
	if !ok {
		return Entry{}, ErrNotFound
	}
	if err := se.store.Invalidate(e.Loc, e.Name, reason, supersededBy); err != nil {
		return Entry{}, err
	}
	if err := se.Refresh(); err != nil {
		slog.Warn("mnemo: 失效后刷新可见集失败", "name", e.Name, "error", err)
	}
	return e, nil
}

// Neighbors 在会话可见范围内找与 draft 相近的在用条目（存前查近邻，给确认卡
// 与面板用）。level 决定 draft 的归属目录，与 Save 同口径。
func (se *Session) Neighbors(ctx context.Context, level string, draft Entry, n int) ([]Similar, error) {
	level, err := NormalizeLevel(level)
	if err != nil {
		return nil, err
	}
	return se.store.Neighbors(ctx, se.locFor(level), draft, n)
}

// RenderFull 把一条记忆渲染成给模型读的全文（memory_search 按名读的返回体）。
func RenderFull(e *Entry) string {
	var b strings.Builder
	b.WriteString(e.DisplayTitle() + " [MEM:" + e.Name + "]\n")
	var meta []string
	if e.Type != "" {
		meta = append(meta, "类型 "+e.Type)
	}
	if e.Mode != "" {
		meta = append(meta, ModeLabel(e.Mode)+"模式")
	}
	if e.Pinned {
		meta = append(meta, "固化")
	}
	if len(meta) > 0 {
		b.WriteString("（" + strings.Join(meta, " · ") + "）\n")
	}
	b.WriteString("\n")
	if s := strings.TrimSpace(e.Summary); s != "" {
		b.WriteString(s + "\n\n")
	}
	b.WriteString(strings.TrimSpace(e.Body))
	return b.String()
}

// ── 尾部提示排队 ──────────────────────────────────────────────────────

// Queue 是「会话中途的记忆改动」通知口：remember 工具写入后经它排一条提示，
// 随下一轮的用户消息发给模型（"<memory-update>" 块），不动缓存稳定的前缀。
type Queue interface {
	QueueMemory(note string)
}

type queueKey struct{}

// WithQueue 把 q 盖章到工具调用 ctx（remember 工具经 QueueFromContext 取用）。
// q 为 nil 时原样返回。
func WithQueue(ctx context.Context, q Queue) context.Context {
	if q == nil {
		return ctx
	}
	return context.WithValue(ctx, queueKey{}, q)
}

// QueueFromContext 取本次调用的通知口；没有返回 false（headless、子代理）。
func QueueFromContext(ctx context.Context) (Queue, bool) {
	q, ok := ctx.Value(queueKey{}).(Queue)
	return q, ok
}
