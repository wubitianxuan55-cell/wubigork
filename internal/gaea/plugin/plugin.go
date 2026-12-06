// Package plugin is Tianxuan's MCP client. It connects to external MCP servers and
// adapts their tools to the tool.Tool interface, so the agent treats plugin
// tools and built-ins uniformly. The wire protocol is JSON-RPC 2.0 in every
// case; only the transport differs (stdio subprocess, Streamable HTTP, or the
// legacy HTTP+SSE). A transport interface hides that difference so the MCP-level
// logic — handshake, tools/list, tools/call — is written once.
package plugin

import (
	"context"
	"encoding/json"
	"fmt"
	"hash/fnv"
	"io"
	"log/slog"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/gaea/gaea/internal/gaea/tool"
)

// protocolVersion is the MCP revision Tianxuan advertises during initialize.
const protocolVersion = "2024-11-05"

// Spec declares an external MCP server. Type selects the transport: "stdio"
// (default) runs Command/Args/Env as a subprocess; "http" / "streamable-http"
// and "sse" connect to URL with optional static Headers.
type Spec struct {
	Name    string
	Type    string
	Command string
	Args    []string
	Env     map[string]string
	URL     string
	Headers map[string]string
	// StartupTimeout 覆盖本服务器的启动+目录拉取预算（per-server
	// startup_timeout_sec，codex 蒸馏差距档案刀2）；0 = 用包默认
	// MCPStartTimeout。ToolTimeout 是单次 tools/call 的预算；0 = 不设
	// 工具级超时（沿用上层回合 ctx，历史行为）。
	StartupTimeout time.Duration
	ToolTimeout    time.Duration
	// Dir, when set, is the working directory of a stdio subprocess. Empty means
	// inherit gaea's cwd (the default for user-configured plugins). It exists
	// for cwd-aware servers like CodeGraph, which detect the project from the
	// directory they are launched in — they must be pinned to the project root.
	Dir string
	// Stderr optionally mirrors plugin subprocess stderr output. Stderr is always
	// captured in a bounded buffer for failure diagnostics; nil keeps it out of
	// the terminal so child logs cannot corrupt interactive UIs.
	Stderr io.Writer
}

// transport carries JSON-RPC messages to and from one MCP server. call sends a
// request and returns its result (correlating by id internally); notify sends a
// fire-and-forget notification; close releases resources. Server-initiated
// messages (notifications, requests like roots/list) are ignored — Tianxuan is a
// tools/prompts/resources consumer, not a sampling/roots provider (see SPEC §9).
type transport interface {
	call(ctx context.Context, method string, params any) (json.RawMessage, error)
	notify(ctx context.Context, method string, params any) error
	close()
}

// Host owns the running plugin connections and closes them together. It also
// aggregates the prompts and resources discovered across servers, which the
// chat UI surfaces (prompts as slash commands, resources as @-references).
type Host struct {
	// mu guards the slices below: StartAll builds the Host single-threaded, but
	// after that a /mcp hot-add or -remove (one goroutine) can run concurrently
	// with reads from a running turn's @ref resolution or the status UI.
	mu        sync.RWMutex
	clients   []*Client
	prompts   []Prompt
	resources []Resource
	failures  []Failure
}

// Prompts returns every MCP prompt discovered across connected servers.
func (h *Host) Prompts() []Prompt {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return append([]Prompt(nil), h.prompts...)
}

// Resources returns every MCP resource discovered across connected servers.
func (h *Host) Resources() []Resource {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return append([]Resource(nil), h.resources...)
}

// ServerNames returns the connected servers' names, in connection order.
func (h *Host) ServerNames() []string {
	h.mu.RLock()
	defer h.mu.RUnlock()
	names := make([]string, len(h.clients))
	for i, c := range h.clients {
		names[i] = c.name
	}
	return names
}

// ReadResource reads a resource uri from the named server. It is how the chat
// UI resolves an @server:uri reference — the uri need not be one listed by
// resources/list (servers may expose templated uris), so we read it directly.
func (h *Host) ReadResource(ctx context.Context, server, uri string) (string, error) {
	h.mu.RLock()
	var target *Client
	for _, c := range h.clients {
		if c.name == server {
			target = c
			break
		}
	}
	h.mu.RUnlock()
	if target == nil {
		return "", fmt.Errorf("no MCP server named %q", server)
	}
	return target.readResource(ctx, uri) // network call: outside the lock
}

// StartAll connects every plugin in parallel, performs the MCP handshake, and
// returns the union of their tools (namespaced "mcp__<server>__<tool>"). On any
// failure it tears down everything started so far. The caller must Close the Host.
//
// For stdio plugins, subprocess lifetime is bound to ctx (via
// exec.CommandContext): cancelling ctx kills the children and unblocks reads.
func StartAll(ctx context.Context, specs []Spec) (*Host, []tool.Tool, error) {
	if len(specs) == 0 {
		return &Host{}, nil, nil
	}

	type result struct {
		idx    int
		client *Client
		tools  []tool.Tool
		err    error
	}

	// Start all plugins in parallel — each is an independent subprocess or
	// HTTP connection with no cross-dependencies.
	ch := make(chan result, len(specs))
	for i, s := range specs {
		go func(idx int, spec Spec) {
			defer func() {
				if r := recover(); r != nil {
					slog.Error("plugin: start goroutine panic recovered", "plugin", spec.Name, "panic", r)
					ch <- result{idx: idx, err: fmt.Errorf("plugin %q panic: %v", spec.Name, r)}
				}
			}()
			c, err := start(ctx, spec)
			if err != nil {
				ch <- result{idx: idx, err: fmt.Errorf("start plugin %q: %w", spec.Name, err)}
				return
			}

			// B8（第四批 P9）：目录拉取带缓存与 deadline——慢/挂服务器只让
			// 自己失败（默认 15s；per-server startup_timeout_sec 可覆盖），
			// 命中目录缓存免一次 tools/list 往返。
			startTimeout := MCPStartTimeout
			if spec.StartupTimeout > 0 {
				startTimeout = spec.StartupTimeout
			}
			dctx, cancel := context.WithTimeout(ctx, startTimeout)
			ts, lerr := c.listToolsCached(dctx, SpecFingerprint(spec))
			cancel()
			if lerr != nil {
				c.close()
				ch <- result{idx: idx, err: fmt.Errorf("list tools from %q: %w", spec.Name, lerr)}
				return
			}
			c.toolCount = len(ts)

			// Prompts and resources are auxiliary: only fetched when the server
			// advertised the capability, and a listing error is tolerated (skipped)
			// rather than failing the whole session over a non-essential surface.
			if c.hasPrompts {
				if ps, perr := c.listPrompts(ctx); perr == nil {
					c.prompts = ps
				}
			}
			if c.hasResources {
				if rs, rerr := c.listResources(ctx); rerr == nil {
					c.resources = rs
				}
			}

			ch <- result{idx: idx, client: c, tools: ts}
		}(i, s)
	}

	// Collect results in index order so the Host.clients slice matches the
	// original specs order (stable for /mcp status display).
	results := make([]result, len(specs))
	for range specs {
		r := <-ch
		results[r.idx] = r
	}

	// Collect every started client into the Host first, so that if any plugin
	// failed, h.Close() tears down all of them — including ones whose index sits
	// after the failure (parallel start means they're already running).
	h := &Host{}
	var tools []tool.Tool
	var firstErr error
	for _, r := range results {
		if r.err != nil {
			if firstErr == nil {
				firstErr = r.err
			}
			continue
		}
		h.clients = append(h.clients, r.client)
		tools = append(tools, r.tools...)
		h.prompts = append(h.prompts, r.client.prompts...)
		h.resources = append(h.resources, r.client.resources...)
	}
	if firstErr != nil {
		h.Close()
		return nil, nil, firstErr
	}
	return h, tools, nil
}

// StartAvailable connects every plugin it can and records failures on the host
// instead of aborting the whole session. The returned tools are the union of the
// successfully connected servers.
//
// 刀G v4.251（普查二遍#4）：改前串行连接且无 deadline——一个挂死的 MCP
// server 无限期卡住会话装配，N 个 server 耗时累加。改为并行连接 + 单 server
// 30s 上限。超时取消只在失败路径生效：成功连接的 transport 绑定该 ctx，
// 定时器必须 Stop，否则健康 server 会被误杀（AfterFunc 形态的原因）。
func StartAvailable(ctx context.Context, specs []Spec) (*Host, []tool.Tool) {
	h := &Host{}
	var mu sync.Mutex
	var tools []tool.Tool
	var wg sync.WaitGroup
	for _, s := range specs {
		s := s
		wg.Add(1)
		go func() {
			defer wg.Done()
			// 连接 goroutine 防线（对齐上方 StartAvailable 并行 start 的
			// recover 先例）：外部 MCP server 是独立进程+外部协议数据，
			// 传输层解析 panic 转该 server 连接失败，不带崩会话装配。
			defer func() {
				if r := recover(); r != nil {
					slog.Error("plugin: connect goroutine panic recovered", "plugin", s.Name, "panic", r)
					h.RecordFailure(s, fmt.Errorf("plugin %q panic: %v", s.Name, r))
				}
			}()
			sctx, cancel := context.WithCancel(ctx)
			timer := time.AfterFunc(mcpConnectTimeout, cancel)
			ts, err := h.addConnected(sctx, s)
			fired := !timer.Stop()
			if err != nil || fired {
				if fired {
					// 超时统一按 timeout 上报（底层可能是取消竞态的
					// context canceled）；连接若已成功，transport 绑定
					// 在已取消的 sctx 上，撤下。
					if err == nil {
						h.Remove(s.Name)
					}
					err = fmt.Errorf("connect timeout after %s", mcpConnectTimeout)
				}
				h.RecordFailure(s, err)
				return
			}
			mu.Lock()
			tools = append(tools, ts...)
			mu.Unlock()
		}()
	}
	wg.Wait()
	return h, tools
}

// mcpConnectTimeout 是单个 MCP server 的连接上限（spawn+initialize+tools/list）。
// var 仅为测试可缩短超时；生产读 30s。
var mcpConnectTimeout = 30 * time.Second

// Close terminates all plugin connections.
func (h *Host) Close() {
	h.mu.RLock()
	clients := append([]*Client(nil), h.clients...) // snapshot; close outside the lock
	h.mu.RUnlock()
	for _, c := range clients {
		c.close()
	}
}

// Client is one MCP server connection: a name plus the transport carrying its
// JSON-RPC. The MCP-level methods (initialize, listTools, …) are transport-
// agnostic — they go through t.
type Client struct {
	name string
	t    transport
	// toolTimeout 是本服务器单次 tools/call 的预算（per-server
	// tool_timeout_sec）；0 = 不设工具级超时（沿用上层回合 ctx）。
	toolTimeout time.Duration

	// Capabilities advertised by the server at initialize. prompts/list and
	// resources/list are only called when advertised, so we never provoke a
	// "method not found" on a tools-only server.
	hasPrompts   bool
	hasResources bool

	toolCount int    // tools discovered, for /mcp status
	transport string // declared transport type, for /mcp status ("stdio"/"http")

	// Prompts and resources discovered during StartAll, stored here so the
	// parallel startup can collect them per-client before merging into Host.
	prompts   []Prompt
	resources []Resource
	tools     []ToolInfo
	// lastRawTools 是最近一次 tools/list 的原始目录形状（B8 目录缓存，
	// 第四批 P9）：仅启动路径读写，无并发面。
	lastRawTools []mcpTool
}

// ToolInfo is the human-facing metadata returned by MCP tools/list for one tool.
type ToolInfo struct {
	Name        string
	Description string
}

// ServerStatus summarises one connected server for the /mcp command.
type ServerStatus struct {
	Name      string
	Transport string
	Tools     int
	Prompts   int
	Resources int
	ToolList  []ToolInfo
}

// Failure records one MCP server that was configured but could not connect.
type Failure struct {
	Name      string
	Transport string
	Error     string
}

// Servers returns a status summary per connected server, in connection order.
func (h *Host) Servers() []ServerStatus {
	h.mu.RLock()
	defer h.mu.RUnlock()
	out := make([]ServerStatus, 0, len(h.clients))
	for _, c := range h.clients {
		s := ServerStatus{
			Name:      c.name,
			Transport: c.transport,
			Tools:     c.toolCount,
			ToolList:  append([]ToolInfo(nil), c.tools...),
		}
		for _, p := range h.prompts {
			if p.Server == c.name {
				s.Prompts++
			}
		}
		for _, r := range h.resources {
			if r.Server == c.name {
				s.Resources++
			}
		}
		out = append(out, s)
	}
	return out
}

// Failures returns configured MCP servers that failed to connect.
func (h *Host) Failures() []Failure {
	h.mu.RLock()
	defer h.mu.RUnlock()
	out := make([]Failure, len(h.failures))
	copy(out, h.failures)
	return out
}

// RecordFailure stores a failed MCP connection attempt for status UIs.
func (h *Host) RecordFailure(s Spec, err error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	tt := strings.ToLower(strings.TrimSpace(s.Type))
	if tt == "" {
		tt = "stdio"
	}
	f := Failure{Name: s.Name, Transport: tt, Error: summarizeFailureError(err)}
	for i := range h.failures {
		if h.failures[i].Name == s.Name {
			h.failures[i] = f
			return
		}
	}
	h.failures = append(h.failures, f)
}

// clearFailure drops the failure record for name. The caller holds h.mu (Lock) —
// it runs inside addConnected / Remove, which already mutate under the lock.
func (h *Host) clearFailure(name string) {
	kept := h.failures[:0]
	for _, f := range h.failures {
		if f.Name != name {
			kept = append(kept, f)
		}
	}
	h.failures = kept
}

// NewHost returns an empty Host. Boot always constructs one — even with no
// plugins configured — so servers can be hot-added later via Add (the `/mcp add`
// command), which keeps the controller's host pointer stable for the session.
func NewHost() *Host { return &Host{} }

// has reports whether a server with this name is already connected.
func (h *Host) has(name string) bool {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for _, c := range h.clients {
		if c.name == name {
			return true
		}
	}
	return false
}

// Add connects one server live: it performs the MCP handshake, discovers the
// server's tools (and prompts/resources when advertised), appends it to the
// host, and returns its namespaced tools for the caller to register. ctx bounds a
// stdio child's lifetime, so pass the session-scoped context — not a per-turn one
// — or the subprocess dies when that turn ends. Errors if the name is taken.
func (h *Host) Add(ctx context.Context, s Spec) ([]tool.Tool, error) {
	if h.has(s.Name) {
		return nil, fmt.Errorf("server %q is already connected", s.Name)
	}
	return h.addConnected(ctx, s)
}

func (h *Host) addConnected(ctx context.Context, s Spec) ([]tool.Tool, error) {
	// B8（第四批 P9）：start+目录统一走 deadline 包装（热插拔同样不被慢
	// 服务器拖住）；目录命中缓存免一次往返。
	c, ts, err := startWithDeadline(ctx, s)
	if err != nil {
		return nil, err
	}
	c.toolCount = len(ts)
	// Do the remaining network calls before taking the lock, so a hot-add never
	// blocks status reads for the duration of a listPrompts/listResources round-trip.
	var prompts []Prompt
	if c.hasPrompts {
		if ps, perr := c.listPrompts(ctx); perr == nil {
			prompts = ps
		} else {
			slog.Warn("plugin: listPrompts failed", "server", s.Name, "err", perr)
		}
	}
	var resources []Resource
	if c.hasResources {
		if rs, rerr := c.listResources(ctx); rerr == nil {
			resources = rs
		} else {
			slog.Warn("plugin: listResources failed", "server", s.Name, "err", rerr)
		}
	}
	h.mu.Lock()
	h.clients = append(h.clients, c)
	h.prompts = append(h.prompts, prompts...)
	h.resources = append(h.resources, resources...)
	h.clearFailure(s.Name)
	h.mu.Unlock()
	return ts, nil
}

// Remove disconnects the named server and drops its prompts/resources, returning
// the namespaced tool-name prefix ("mcp__<server>__") the caller unregisters from
// the tool registry, and whether the server was connected.
func (h *Host) Remove(name string) (toolPrefix string, found bool) {
	h.mu.Lock()
	idx := -1
	for i, c := range h.clients {
		if c.name == name {
			idx = i
			break
		}
	}
	if idx < 0 {
		h.mu.Unlock()
		return "", false
	}
	removed := h.clients[idx]
	h.clients = append(h.clients[:idx], h.clients[idx+1:]...)

	keptP := h.prompts[:0]
	for _, p := range h.prompts {
		if p.Server != name {
			keptP = append(keptP, p)
		}
	}
	h.prompts = keptP

	keptR := h.resources[:0]
	for _, r := range h.resources {
		if r.Server != name {
			keptR = append(keptR, r)
		}
	}
	h.resources = keptR
	h.clearFailure(name)
	h.mu.Unlock()

	removed.close() // kills the subprocess: outside the lock

	return "mcp__" + normalizeName(name) + "__", true
}

func start(ctx context.Context, s Spec) (*Client, error) {
	t, err := newTransport(ctx, s)
	if err != nil {
		return nil, err
	}
	tt := strings.ToLower(strings.TrimSpace(s.Type))
	if tt == "" {
		tt = "stdio"
	}
	c := &Client{name: s.Name, t: t, transport: tt, toolTimeout: s.ToolTimeout}
	if err := c.initialize(ctx); err != nil {
		c.close()
		return nil, err
	}
	return c, nil
}

// newTransport builds the transport for a spec's declared type. Empty / unknown
// defaults to stdio.
func newTransport(ctx context.Context, s Spec) (transport, error) {
	switch strings.ToLower(strings.TrimSpace(s.Type)) {
	case "", "stdio":
		return newStdioTransport(ctx, s)
	case "http", "streamable-http", "streamable_http":
		return newHTTPTransport(s)
	case "sse":
		// The legacy 2024-11-05 HTTP+SSE transport needs a persistent GET stream
		// with a background dispatcher — deprecated upstream ("avoid for new
		// work"). Use type="http" (Streamable HTTP), which most remote servers
		// now speak. Tracked for later (SPEC §9).
		return nil, fmt.Errorf("plugin %q: legacy sse transport not yet supported — use type=\"http\" (Streamable HTTP)", s.Name)
	default:
		return nil, fmt.Errorf("unknown transport type %q (want stdio|http|sse)", s.Type)
	}
}

func (c *Client) call(ctx context.Context, method string, params any) (json.RawMessage, error) {
	return c.t.call(ctx, method, params)
}

func (c *Client) notify(ctx context.Context, method string, params any) error {
	return c.t.notify(ctx, method, params)
}

func (c *Client) close() { c.t.close() }

func (c *Client) initialize(ctx context.Context) error {
	res, err := c.call(ctx, "initialize", map[string]any{
		"protocolVersion": protocolVersion,
		"capabilities":    map[string]any{},
		"clientInfo":      map[string]any{"name": "gaea", "version": "dev"},
	})
	if err != nil {
		return err
	}
	// Record which optional capabilities the server advertises. Presence of the
	// key (even with an empty object) signals support.
	var ir struct {
		Capabilities map[string]json.RawMessage `json:"capabilities"`
	}
	if err := json.Unmarshal(res, &ir); err != nil {
		slog.Warn("plugin: parse initialize capabilities", "server", c.name, "err", err)
	}
	_, c.hasPrompts = ir.Capabilities["prompts"]
	_, c.hasResources = ir.Capabilities["resources"]

	return c.notify(ctx, "notifications/initialized", map[string]any{})
}

type mcpTool struct {
	Name        string          `json:"name"`
	Description string          `json:"description"`
	InputSchema json.RawMessage `json:"inputSchema"`
	// Annotations carries MCP's optional tool hints. We read readOnlyHint: a
	// plugin that declares a tool read-only opts it into Tianxuan's parallel-dispatch
	// path and the permission layer's "readers default to allow". Absent
	// annotations stay false — opaque by default, never trusted implicitly.
	Annotations *struct {
		ReadOnlyHint bool `json:"readOnlyHint"`
	} `json:"annotations"`
}

func (c *Client) listTools(ctx context.Context) ([]tool.Tool, error) {
	res, err := c.call(ctx, "tools/list", map[string]any{})
	if err != nil {
		return nil, err
	}
	var out struct {
		Tools []mcpTool `json:"tools"`
	}
	if err := json.Unmarshal(res, &out); err != nil {
		return nil, fmt.Errorf("plugin %q: decode tools/list: %w", c.name, err)
	}

	// B8 目录缓存（第四批 P9）：留一份原始目录形状供 catalog 缓存（工具
	// 对象绑定本连接不可跨重建复用，缓存的是形状）。
	c.lastRawTools = out.Tools
	return c.adoptTools(out.Tools), nil
}

// adoptTools 用一份原始目录形状建工具包装并登记 ToolInfo 清单。listTools（首次
// 拉取）与 toolsFromCatalog（缓存命中）两条路径共用——此前各写一份构造，缓存
// 命中那份漏了 toolTimeout：配了 tool_timeout_sec 的服务器，30 分钟内任意一次
// controller 重建之后调用就不再有预算，挂死的服务器会卡住整个回合
// （2026-12-06 审计 GA4-02）。
func (c *Client) adoptTools(raw []mcpTool) []tool.Tool {
	tools := make([]tool.Tool, 0, len(raw))
	infos := make([]ToolInfo, 0, len(raw))
	for _, t := range raw {
		infos = append(infos, ToolInfo{Name: t.Name, Description: t.Description})
		tools = append(tools, &remoteTool{
			client:      c,
			name:        toolName(c.name, t.Name),
			rawName:     t.Name,
			desc:        t.Description,
			schema:      canonicalizeSchema(t.InputSchema),
			readOnly:    t.Annotations != nil && t.Annotations.ReadOnlyHint,
			toolTimeout: c.toolTimeout,
		})
	}
	sort.SliceStable(infos, func(i, j int) bool { return infos[i].Name < infos[j].Name })
	c.tools = infos
	return sortToolsByName(tools)
}

// toolName builds the model-visible namespaced name "mcp__<server>__<tool>",
// matching Claude Code. Spaces in either part are normalised to underscores so
// the name is a clean identifier the model can call.
func toolName(server, raw string) string {
	return "mcp__" + normalizeName(server) + "__" + normalizeName(raw)
}

var invalidNameChars = regexp.MustCompile(`[^a-zA-Z0-9_-]+`)

func normalizeName(s string) string {
	raw := s
	s = strings.Trim(invalidNameChars.ReplaceAllString(s, "_"), "_")
	if s == "" {
		s = "unnamed"
	}
	if s != raw {
		s += "_" + shortNameHash(raw)
	}
	return s
}

func shortNameHash(s string) string {
	h := fnv.New32a()
	_, _ = h.Write([]byte(s))
	return fmt.Sprintf("%08x", h.Sum32())[:6]
}

func summarizeFailureError(err error) string {
	msg := strings.Join(strings.Fields(err.Error()), " ")
	const max = 500
	if len(msg) > max {
		msg = msg[:max] + "..."
	}
	return msg
}

// --- JSON-RPC message types (shared by every transport) ---

type rpcRequest struct {
	JSONRPC string `json:"jsonrpc"`
	ID      int    `json:"id,omitempty"` // omitted for notifications (id 0 unused)
	Method  string `json:"method"`
	Params  any    `json:"params,omitempty"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      int             `json:"id"`
	Result  json.RawMessage `json:"result"`
	Error   *rpcError       `json:"error"`
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func (e *rpcError) Error() string { return fmt.Sprintf("rpc error %d: %s", e.Code, e.Message) }

// --- remote tool adapter ---

type remoteTool struct {
	client      *Client
	name        string // namespaced "mcp__<server>__<tool>"
	rawName     string // original name for tools/call
	desc        string
	schema      json.RawMessage
	readOnly    bool // from the tool's MCP readOnlyHint annotation
	toolTimeout time.Duration
}

func (t *remoteTool) Name() string        { return t.name }
func (t *remoteTool) Description() string { return t.desc }

// ReadOnly reflects the tool's MCP readOnlyHint annotation. It defaults to
// false (opaque — we can't inspect a remote tool's side effects), so plugins
// opt into parallel-batch dispatch and the permission layer's reader-default
// by explicitly declaring readOnlyHint: true in tools/list.
func (t *remoteTool) ReadOnly() bool { return t.readOnly }

func (t *remoteTool) Schema() json.RawMessage {
	if len(t.schema) == 0 {
		return json.RawMessage(`{"type":"object"}`)
	}
	return canonicalizeSchema(t.schema)
}

// CompactDescriptor — V10.46+: MCP tools participate in compact schema mode.
// The description is compressed by compactPluginDesc (first sentence, strip
// redundant prefixes, truncate at 80 chars). The JSON schema is canonicalized
func (t *remoteTool) CompactDescription() string { return compactPluginDesc(t.desc) }
func (t *remoteTool) CompactSchema() json.RawMessage {
	return t.Schema() // canonicalizeSchema already compresses
}

func compactPluginDesc(desc string) string {
	d := strings.TrimSpace(desc)
	if d == "" {
		return ""
	}

	// Take first sentence (split by ". " or "。")
	for _, sep := range []string{". ", "。"} {
		if i := strings.Index(d, sep); i > 0 {
			d = d[:i]
			break
		}
	}

	// Strip redundant English prefixes
	prefixes := []string{
		"This tool ", "this tool ",
		"Tool to ", "tool to ",
		"A tool for ", "a tool for ",
		"A tool that ", "a tool that ",
		"Used to ", "used to ",
		"Allows you to ", "allows you to ",
		"Use this to ",
	}
	for _, p := range prefixes {
		if len(d) > len(p) && strings.EqualFold(d[:len(p)], p) {
			d = d[len(p):]
			break
		}
	}

	d = strings.TrimSpace(d)
	if d == "" {
		return strings.TrimSpace(desc)
	}

	// Truncate at 80 chars
	runes := []rune(d)
	if len(runes) > 80 {
		return string(runes[:77]) + "..."
	}
	return d
}

func (t *remoteTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var argMap map[string]any
	if len(args) > 0 {
		if err := json.Unmarshal(args, &argMap); err != nil {
			return "", fmt.Errorf("invalid args: %w", err)
		}
	}
	// per-server tool_timeout_sec（codex 蒸馏差距档案刀2）：>0 时给单次
	// tools/call 设预算；0 = 不包装（沿用上层回合 ctx，历史行为逐字节等价）。
	if t.toolTimeout > 0 {
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(ctx, t.toolTimeout)
		defer cancel()
	}
	res, err := t.client.call(ctx, "tools/call", map[string]any{
		"name":      t.rawName,
		"arguments": argMap,
	})
	if err != nil {
		return "", err
	}
	return parseToolResult(res)
}

// parseToolResult flattens an MCP tools/call result into plain text.
func parseToolResult(res json.RawMessage) (string, error) {
	var out struct {
		Content []struct {
			Type string `json:"type"`
			Text string `json:"text"`
		} `json:"content"`
		IsError bool `json:"isError"`
	}
	if err := json.Unmarshal(res, &out); err != nil {
		return "", fmt.Errorf("decode tool result: %w", err)
	}
	var sb strings.Builder
	for _, c := range out.Content {
		if c.Type == "text" {
			sb.WriteString(c.Text)
		}
	}
	text := sb.String()
	if out.IsError {
		return text, fmt.Errorf("plugin tool reported error: %s", text)
	}
	return text, nil
}

func envSlice(m map[string]string) []string {
	out := make([]string, 0, len(m))
	for k, v := range m {
		out = append(out, k+"="+v)
	}
	return out
}
