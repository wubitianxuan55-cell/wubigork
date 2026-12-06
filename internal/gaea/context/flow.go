// Package context implements the TCCA (Tianxuan Context Cache Architecture)
// four-layer context kernel. It is the unified entry point that Controller
// consumes — it never touches cache/ types directly.
//
// V3.0 Phase 5: ContextManager wraps IdentityLayer (L1), RuntimeLayer (L2),
// SkillLayer (L3), and FlowLayer (L4) into a single orchestration surface.
//
// 2026-12-06 审计 GA10-03：压缩明细环（DetailRingBuffer / PushDetail /
// RecentDetail）、Fork 出子上下文、缓存指标账本、文件型消息库，以及只被写入
// 从不被读取的 CompactPolicy，自落地起只有测试在调，已删。真正的压缩策略是
// agent.CompactionConfig（boot 按配置构造），不经这里。
package context

import "github.com/gaea/gaea/internal/gaea/provider"

// FlowLayer is the L4 domain — the append-only conversation history.
// It decouples flow management from AgentRunner.
type FlowLayer struct {
	store MessageStore // V4.0: abstracted message storage
}

// NewFlowLayer creates a FlowLayer backed by the in-memory store.
func NewFlowLayer() *FlowLayer {
	return &FlowLayer{store: NewMemoryStore()}
}

// Add appends a message to the conversation history.
func (l *FlowLayer) Add(msg provider.Message) {
	_ = l.store.Append(msg)
}

// Messages returns the current conversation history.
func (l *FlowLayer) Messages() []provider.Message {
	msgs, _ := l.store.Range(0, l.store.Len())
	if msgs == nil {
		return []provider.Message{}
	}
	return msgs
}

// ReplaceMessages replaces the entire message list.
func (l *FlowLayer) ReplaceMessages(msgs []provider.Message) {
	_ = l.store.Truncate(0)
	for _, m := range msgs {
		_ = l.store.Append(m)
	}
}

// Len returns the number of messages.
func (l *FlowLayer) Len() int {
	return l.store.Len()
}
