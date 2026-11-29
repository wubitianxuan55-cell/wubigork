// Package tool defines the Tool abstraction and a Registry. Built-in tools live
// in tool/builtin and self-register via init(); plugin-provided tools are added
// to a runtime Registry alongside the enabled built-ins. The agent sees only a
// *Registry, never the global built-in set directly.
package tool

import (
	"context"
	"encoding/json"
	"sort"
	"strings"
	"sync"

	"github.com/gaea/gaea/internal/gaea/provider"
)

// Tool is a capability the model can invoke.
type Tool interface {
	Name() string
	Description() string
	// Schema returns the JSON Schema for the tool's parameters.
	Schema() json.RawMessage
	// Execute parses the model-generated raw JSON args and returns result text
	// to feed back to the model.
	Execute(ctx context.Context, args json.RawMessage) (string, error)
	// ReadOnly reports whether the tool has no observable side effects on the
	// host. The agent parallelises a batch of tool calls only when every call
	// in the batch is ReadOnly; mixed batches stay sequential so write/read
	// ordering is preserved. bash and plugin tools must return false because
	// their effects can't be inferred statically from args.
	ReadOnly() bool
}

// ToolContext carries session-scoped information that a tool may need beyond
// its arguments: the conversation history, the calling agent, and identifiers
// for the session, message, and tool call. Borrowed from opencode.
type ToolContext struct {
	SessionID  string
	MessageID  string
	AgentName  string
	ToolCallID string
	// Messages is the full conversation history up to (but not including)
	// the current tool call. Read-only — tools must not mutate it.
	Messages []provider.Message
}

// ContextualTool is an optional interface a Tool may implement to receive
// richer session context alongside the standard context.Context. Tools that
// don't implement this continue to work with Execute(ctx, args) alone.
// Borrowed from opencode's ToolContext pattern.
type ContextualTool interface {
	Tool
	ExecuteWithContext(ctx context.Context, tc ToolContext, args json.RawMessage) (string, error)
}

// CompactDescriptor is an optional capability a Tool may implement. When a
// tool implements it, CompactDescription/CompactSchema UNCONDITIONALLY replace
// Description/Schema in every provider-facing schema export (Schemas and
// FilteredSchemas) — the switch is the interface assertion itself; there is no
// runtime toggle. cfg.Tools.Compact is unrelated to this interface: it only
// decides which tools boot hides from the schema list (boot's compact-toolset
// Hide pass), not which description/schema variant is served.
//
// Because the compact variant is what the model always sees, the full
// Description()/Schema() of a CompactDescriptor tool are dead as served output
// — they live on as the source of truth the compact variants are derived from
// by hand. Keep them in sync: compact_drift_test.go pins that every
// production CompactSchema's field set stays a subset of the full Schema's.
type CompactDescriptor interface {
	CompactDescription() string
	CompactSchema() json.RawMessage
}

// SchemaDescriptionsKeeper is an optional capability a Tool may implement to opt
// its provider-facing schema out of description stripping. Registry.Add
// canonicalizes every schema, and that canonicalization deletes every
// `description` at every nesting level — fine when the descriptions merely mirror
// the tool-level Description(), which is the case for single-action tools.
//
// A multi-action tool (one `action` selecting among several nested argument
// sets) keeps its argument semantics ONLY in field descriptions; stripped, the
// model sees bare key names and guesses the shape. Observed 2026-11-25 (铜陵
// six-sheet feedback #13): the model nested `dict`/`classify` inside `quota`,
// and never learned that import_project also takes specialty/region — nine
// wasted rounds in one session. Such a tool returns true here and gets
// provider.CanonicalizeSchemaVerbose instead. The cost is prompt size, so this
// is opt-in per tool, never the default.
type SchemaDescriptionsKeeper interface {
	KeepSchemaDescriptions() bool
}

// UsageHinter is an optional capability a Tool may implement to hand the model
// the correct argument skeleton for the call it just got wrong. The agent
// appends it when a tool keeps failing the same way (loop guard), so the guard
// points at the exit instead of only saying "change approach" — observed
// 2026-11-25 (铜陵 six-sheet feedback #14): the guard stopped the model from
// hammering but not from re-hammering twice with the same malformed args.
// args is the raw argument body of the failing call; return "" for no hint.
type UsageHinter interface {
	UsageHint(args json.RawMessage) string
}

// ApprovalSubjecter is an optional capability for tools whose calls always go
// through a user confirmation card (the hard-ask gate): the tool renders the
// card's summary itself. The package-level subject is a pure function of the
// arguments; a tool that holds session state can say more — which entry an
// update lands on, what it is a near-duplicate of. Called on the gate path
// before the user is prompted, so implementations must be quick and must not
// fail the call: returning "" falls back to the generic subject.
type ApprovalSubjecter interface {
	ApprovalSubject(ctx context.Context, args json.RawMessage) string
}

// PersistWriteTool is an optional capability a Tool may implement to declare
// that it performs persistent writes to shared stores (cost library / memory /
// knowledge base / skill files). Sub-agents are never given such tools — they
// run on a headless approval channel where inheriting them would bypass the
// parent's per-item confirmation — and interactive gates may treat them as
// always-ask. The set is derived from this marker (see IsPersistWrite and
// Registry.PersistWriteNames), so registering a new persistent-write tool is a
// one-line declaration; no call-site whitelists need updating.
type PersistWriteTool interface {
	PersistWrite() bool
}

// SessionStateResetter is an optional capability a Tool may implement when it
// holds mutable state that spans calls within one session (the bash shell
// anchor: cwd + exported env). The controller clears such state on session
// switches (NewSession / Resume) so it never leaks across conversations.
// Value-receiver implementations keep registry-stored copies sharing the same
// underlying state.
type SessionStateResetter interface {
	ResetSessionState()
}

// IsPersistWrite reports whether t is marked as a persistent-write tool.
func IsPersistWrite(t Tool) bool {
	pw, ok := t.(PersistWriteTool)
	return ok && pw.PersistWrite()
}

// ModelBackedTool is an optional capability a Tool may implement to declare
// that executing it invokes a local model (vision / summarize_file …). Such a
// tool call is effectively a one-round "sub-agent in disguise": the main thread
// opens a model-tool run record (mt_) that the desktop UI renders in the same
// session rows/tabs as a spawned sub-agent. The set is derived from this
// marker (see IsModelBacked), so registering a new model-backed tool is a
// one-line declaration; no call-site whitelists need updating.
type ModelBackedTool interface {
	ModelBacked() bool
}

// IsModelBacked reports whether t is marked as invoking a local model.
func IsModelBacked(t Tool) bool {
	mb, ok := t.(ModelBackedTool)
	return ok && mb.ModelBacked()
}

// SpaceTaggedTool is an optional capability a Tool may implement to declare the
// space it belongs to (S1.3-B 双空间装配): "work"（办公/编辑/检索域）或
// "play"（生图/轻语/小说/角色域）。未实现该接口的工具按名字查 builtin 分类表
// （internal/gaea/tool/builtin/spacetags.go），缺省 shared（两空间通用）。
// 装配期（addBuiltins / ExtraTools / MCP spec 层）据此做物理过滤，运行时
// 不改 executeOne 行为（ActiveSchemas 对齐依赖注册表一致性）。
type SpaceTaggedTool interface {
	SpaceTag() string
}

// SpaceTagOf returns the tool's self-declared space tag, or "" when the tool
// does not implement SpaceTaggedTool (callers fall back to the name table).
func SpaceTagOf(t Tool) string {
	if st, ok := t.(SpaceTaggedTool); ok {
		return st.SpaceTag()
	}
	return ""
}

// --- process-global built-in set (populated by builtin subpackage init) ---

var builtins = map[string]Tool{}

// RegisterBuiltin registers a compile-time built-in tool. Intended for init().
// It panics on a duplicate name, which is a compile-time wiring mistake.
func RegisterBuiltin(t Tool) {
	name := t.Name()
	if _, dup := builtins[name]; dup {
		panic("tool: duplicate built-in " + name)
	}
	builtins[name] = t
}

// Builtins returns all registered built-in tools, sorted by name.
func Builtins() []Tool {
	names := make([]string, 0, len(builtins))
	for n := range builtins {
		names = append(names, n)
	}
	sort.Strings(names)
	out := make([]Tool, 0, len(names))
	for _, n := range names {
		out = append(out, builtins[n])
	}
	return out
}

// LookupBuiltin returns a registered built-in by name.
func LookupBuiltin(name string) (Tool, bool) {
	t, ok := builtins[name]
	return t, ok
}

// --- per-run registry instance ---

// Registry is a per-run set of tools: enabled built-ins plus plugin tools.
// V6.0 P8: supports hiding tools from the model schema while keeping them callable.
//
// Concurrency: mu guards every field below. Readers (Get/Len/Names/
// PersistWriteNames/Schemas/FilteredSchemas) take RLock; writers (Add/Hide/
// HideUnlessOnly/RemovePrefix) take Lock. This is
// required because MCP hot-plug mutates the registry from the Wails binding
// goroutine (Controller.AddMCPServer → Add, RemoveMCPServer/DisconnectMCPServer
// → RemovePrefix) while the agent turn loop reads it concurrently
// (agent_stream.go → Schemas).
//
// Lock order: Registry.mu is a leaf lock. No method may call tool-implemented
// code (Name/Schema/Description/CompactDescription/CompactSchema/PersistWrite)
// or another Registry method while holding mu. Values that require tool code —
// the canonicalized schema in Add, descriptions in FilteredSchemas, persist-write
// markers in PersistWriteNames — are computed from a snapshot after the lock is
// released, so a tool implementation can never re-enter (and deadlock against)
// the registry.
type Registry struct {
	mu     sync.RWMutex
	tools  map[string]Tool
	order  []string
	hidden map[string]bool            // V6.0 P8: hidden from schema but still callable
	canon  map[string]json.RawMessage // V10.0: schema canonicalized once on Add, reused by Schemas()
	// schemaBudget 是工具 schema 描述文本的共享字节预算（codex 蒸馏 T5）：
	// <=0（默认）= 关闭，下发与现状逐字节一致；>0 = FilteredSchemas 收口处
	// 按预算裁描述（名字优先，见 budget.go）。构造后由 boot 按配置注入，
	// 只读访问走 SchemaBudget()。
	schemaBudget int
}

// NewRegistry returns an empty registry.
func NewRegistry() *Registry {
	return &Registry{tools: map[string]Tool{}, hidden: map[string]bool{}, canon: map[string]json.RawMessage{}}
}

// canonicalizeForModel picks the schema canonicalization the model will see:
// tools opting in via SchemaDescriptionsKeeper keep their field descriptions
// (see that interface's doc for why); everything else is stripped as before.
// raw defaults to the tool's own Schema().
func canonicalizeForModel(t Tool, raw ...json.RawMessage) json.RawMessage {
	schema := t.Schema()
	if len(raw) > 0 && len(raw[0]) > 0 {
		schema = raw[0]
	}
	if keeper, ok := t.(SchemaDescriptionsKeeper); ok && keeper.KeepSchemaDescriptions() {
		return provider.CanonicalizeSchemaVerbose(schema)
	}
	return provider.CanonicalizeSchema(schema)
}

// Add inserts (or replaces) a tool, preserving first-seen order.
// V10.0: canonicalizes the schema once here — Schemas() reuses the cached result.
//
// The order append and the tools/canon stores happen in one locked critical
// section, so they cannot be observed (or left) inconsistent.
//
// Schema canonicalization runs BEFORE the write lock is taken: Schema() is
// tool-implemented code and Registry.mu is a leaf lock (see Registry doc).
// Implementations must keep Schema() side-effect free (as for every
// registration).
func (r *Registry) Add(t Tool) {
	name := t.Name()
	canon := canonicalizeForModel(t)

	r.mu.Lock()
	defer r.mu.Unlock()
	if _, ok := r.tools[name]; !ok {
		r.order = append(r.order, name)
	}
	r.tools[name] = t
	r.canon[name] = canon
}

// Hide removes a tool from the model-visible schema list without unregistering it.
// Hidden tools remain callable via Get(). V6.0 P8: reduces model cognitive load.
func (r *Registry) Hide(name string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.hidden[name] = true
}

// HiddenNames 返回当前隐藏名单的快照（升序；2026-11-21 办公运行模式面板缝）：
// 能力面板「工具」tab 据此把模式藏面灰显诚实标出（schema 不可见、协议层按名
// 可调）。空注册表/无隐藏=空切片。
func (r *Registry) HiddenNames() []string {
	r.mu.RLock()
	out := make([]string, 0, len(r.hidden))
	for name := range r.hidden {
		if _, ok := r.tools[name]; ok {
			out = append(out, name) // 只报真实注册过的（防御性：ghost 藏名不显）
		}
	}
	r.mu.RUnlock()
	sort.Strings(out)
	return out
}

// HideUnlessOnly hides each given name only when the registry also contains at
// least one of the alternatives — so the model always has at least one way to
// perform the operation. V6.0 P8.
func (r *Registry) HideUnlessOnly(names []string, alternatives []string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	hasAlt := false
	for _, a := range alternatives {
		if _, ok := r.tools[a]; ok {
			hasAlt = true
			break
		}
	}
	if !hasAlt {
		return // don't hide if no alternative available
	}
	for _, n := range names {
		r.hidden[n] = true
	}
}

// MCPNamePrefix is the namespace every MCP tool name carries: the
// model-visible name is "mcp__<server>__<tool>".
const MCPNamePrefix = "mcp__"

// RemovePrefix unregisters every tool whose name starts with prefix — used to
// drop an MCP server's "mcp__<server>__" namespace when it's disconnected — and
// returns the count removed.
func (r *Registry) RemovePrefix(prefix string) int {
	r.mu.Lock()
	defer r.mu.Unlock()
	kept := r.order[:0]
	removed := 0
	for _, name := range r.order {
		if strings.HasPrefix(name, prefix) {
			delete(r.tools, name)
			delete(r.canon, name)
			removed++
			continue
		}
		kept = append(kept, name)
	}
	r.order = kept
	return removed
}

// Get looks up a tool by name.
func (r *Registry) Get(name string) (Tool, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	t, ok := r.tools[name]
	return t, ok
}

// Len returns the number of registered tools.
func (r *Registry) Len() int {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return len(r.order)
}

// Names returns the registered tool names in insertion order.
func (r *Registry) Names() []string {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]string, len(r.order))
	copy(out, r.order)
	return out
}

// PersistWriteNames returns the names of all registered tools marked as
// persistent-write tools (PersistWriteTool), in registration order. Sub-agent
// registry filtering and approval gates derive their forbidden/always-ask sets
// from this so a newly marked tool takes effect automatically.
//
// The (name, tool) pairs are snapshotted under RLock; the PersistWrite marker
// calls happen after the lock is released — tool code must never run under
// Registry.mu (leaf lock, see Registry doc).
func (r *Registry) PersistWriteNames() []string {
	r.mu.RLock()
	type pair struct {
		name string
		t    Tool
	}
	pairs := make([]pair, 0, len(r.order))
	for _, name := range r.order {
		if t, ok := r.tools[name]; ok {
			pairs = append(pairs, pair{name: name, t: t})
		}
	}
	r.mu.RUnlock()

	out := make([]string, 0, 2)
	for _, p := range pairs {
		if IsPersistWrite(p.t) {
			out = append(out, p.name)
		}
	}
	return out
}

// SetSchemaBudget 注入 schema 描述字节预算（T5）：<=0 = 关闭（默认）。
// 仅应在 boot 装配期调用一次；会话中途改预算会打破前缀缓存稳定性。
func (r *Registry) SetSchemaBudget(n int) {
	if n < 0 {
		n = 0
	}
	r.mu.Lock()
	r.schemaBudget = n
	r.mu.Unlock()
}

// SchemaBudget 返回当前预算值（<=0 = 关闭）。IdentityLayer 的具名下发路径
// 用同一值收口，避免两处漂移。
func (r *Registry) SchemaBudget() int {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.schemaBudget
}

// Schemas exports tool definitions in stable name order for the provider.
// When a tool implements CompactDescriptor, the compact versions are used
// instead of the full Description + Schema — unconditionally (no runtime
// switch; cfg.Tools.Compact only drives which tools are hidden at boot).
// V6.0 P8: hidden tools are excluded from the schema list.
// V10.0: standard schemas use pre-canonicalized cache from Add().
func (r *Registry) Schemas() []provider.ToolSchema {
	return r.FilteredSchemas(nil)
}

// FilteredSchemas is like Schemas but only includes tools whose names appear
// in the names slice. When names is nil or empty, all non-hidden tools are
// included (equivalent to Schemas()). Tools not found in the registry are
// silently skipped.
//
// Registry state (order, tools, hidden set, canonical schemas) is snapshotted
// under a single RLock — no nested locking — and Description/CompactDescription/
// CompactSchema are called after the lock is released, so tool code can never
// re-enter the registry while it is locked (leaf-lock rule, see Registry doc).
// A name that has no Tool behind it is skipped rather than dereferenced: the
// schema export can never panic on a nil Tool.
func (r *Registry) FilteredSchemas(names []string) []provider.ToolSchema {
	r.mu.RLock()
	var filter map[string]bool
	if len(names) > 0 {
		filter = make(map[string]bool, len(names))
		for _, n := range names {
			filter[n] = true
		}
	}
	type snapshot struct {
		name  string
		t     Tool
		canon json.RawMessage
	}
	snaps := make([]snapshot, 0, len(r.order))
	for _, name := range r.order {
		if r.hidden[name] {
			continue
		}
		if filter != nil && !filter[name] {
			continue
		}
		t, ok := r.tools[name]
		if !ok {
			continue // defensive ghost-name guard: skip instead of nil-dereference
		}
		snaps = append(snaps, snapshot{name: name, t: t, canon: r.canon[name]})
	}
	r.mu.RUnlock()

	sort.Slice(snaps, func(i, j int) bool { return snaps[i].name < snaps[j].name })

	out := make([]provider.ToolSchema, 0, len(snaps))
	for _, s := range snaps {
		desc := s.t.Description()
		if cd, ok := s.t.(CompactDescriptor); ok {
			// Unconditional: implementing CompactDescriptor is itself the
			// switch — the compact variant is always what the model sees.
			desc = cd.CompactDescription()
			schema := cd.CompactSchema()
			// Compact schemas are context-dependent — canonicalize inline.
			out = append(out, provider.ToolSchema{
				Name:        s.t.Name(),
				Description: desc,
				Parameters:  canonicalizeForModel(s.t, schema),
				Source:      SourceOf(s.name),
			})
		} else {
			// Standard schema — use pre-canonicalized cache from Add().
			out = append(out, provider.ToolSchema{
				Name:        s.t.Name(),
				Description: desc,
				Parameters:  s.canon,
				Source:      SourceOf(s.name),
			})
		}
	}
	// T5 schema 字节预算收口：<=0（默认关）时 ApplySchemaBudget 不参与，
	// 返回值与现状逐字节一致。
	if b := r.SchemaBudget(); b > 0 {
		return ApplySchemaBudget(out, b)
	}
	return out
}
