package control

import (
	"fmt"
	"time"

	"github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/plugin"
	"github.com/gaea/gaea/internal/gaea/tool"
	"github.com/gaea/gaea/internal/gaea/tool/builtin"
)

// --- MCP server management -------------------------------------------------

// AddMCPServer connects the plugin described in e, registers its tools into the
// live registry so they appear on the next turn, and persists the entry to the
// config file. Returns the number of tools registered.
//
// The raw entry — ${VARS} intact — is what is written to disk; the live
// connection uses the expanded form. A failure after a successful connect
// (config reload / upsert / save) is reported but non-fatal: the server still
// works this session.
func (c *Controller) AddMCPServer(e config.PluginEntry) (int, error) {
	n, err := c.connectMCPServer(e)
	if err != nil {
		return 0, err
	}
	cfg, lerr := config.Load()
	if lerr != nil {
		return n, fmt.Errorf("connected, but reloading config to save failed: %w", lerr)
	}
	if err := cfg.UpsertPlugin(e); err != nil {
		return n, fmt.Errorf("connected, but config rejected the entry: %w", err)
	}
	if err := cfg.Save(); err != nil {
		return n, fmt.Errorf("connected, but saving config failed: %w", err)
	}
	return n, nil
}

func (c *Controller) connectMCPServer(e config.PluginEntry) (int, error) {
	exp := e.ExpandedPlugin()
	s := plugin.Spec{
		Name:    exp.Name,
		Type:    exp.Type,
		Command: exp.Command,
		Args:    exp.Args,
		Env:     exp.Env,
		URL:     exp.URL,
		Headers: exp.Headers,
	}
	if v := exp.StartupTimeout(); v > 0 {
		s.StartupTimeout = time.Duration(v * float64(time.Second))
	}
	if v := exp.ToolTimeout(); v > 0 {
		s.ToolTimeout = time.Duration(v * float64(time.Second))
	}
	return c.connectMCPSpec(s)
}

func (c *Controller) connectMCPSpec(s plugin.Spec) (int, error) {
	if c.host == nil {
		c.host = plugin.NewHost()
	}
	tools, err := c.host.Add(c.pluginCtx, s)
	if err != nil {
		return 0, err
	}
	if c.reg != nil {
		// S1.3-B：MCP 热插拔绕过构建期过滤，必须在 spec 层按当前会话空间过滤
		// （MCP 工具缺省 shared → 除非显式打标签，过滤为 no-op）。c.space 为
		// 空间配置生效值（"" = space.mode=off → 全注册现状），与装配空间同源。
		for _, t := range spaceAllowedTools(tools, c.space) {
			c.reg.Add(t)
		}
	}
	return len(tools), nil
}

// spaceAllowedTools 过滤出允许在 space 会话注册的工具（S1.3-B MCP spec 层）。
// 规则与装配期一致（builtin.AllowsSpace）：shared 通用、work/play 只入对应
// 空间、space 为空（mode=off）全保留。
func spaceAllowedTools(tools []tool.Tool, space string) []tool.Tool {
	out := make([]tool.Tool, 0, len(tools))
	for _, t := range tools {
		if builtin.AllowsSpace(t, space) {
			out = append(out, t)
		}
	}
	return out
}

// ConnectConfiguredMCPServer looks up `name` in the config and connects it.
func (c *Controller) ConnectConfiguredMCPServer(name string) (int, error) {
	cfg, err := config.Load()
	if err != nil {
		return 0, err
	}
	for _, p := range cfg.Plugins {
		if p.Name == name {
			return c.connectMCPServer(p)
		}
	}
	return 0, fmt.Errorf("no configured MCP server named %q", name)
}

// RemoveMCPServer disconnects a live MCP server — its tools vanish from the next
// turn — and removes it from the config file. It reports whether a live server was
// disconnected; an error only when the name is neither connected nor in config (or
// the config save fails). A server declared in .mcp.json disconnects for this
// session but returns on the next start, since that file isn't ours to edit.
func (c *Controller) RemoveMCPServer(name string) (disconnected bool, err error) {
	if c.host != nil {
		if prefix, ok := c.host.Remove(name); ok {
			disconnected = true
			if c.reg != nil {
				c.reg.RemovePrefix(prefix)
			}
		}
	}
	cfg, lerr := config.Load()
	if lerr != nil {
		return disconnected, lerr
	}
	inConfig := cfg.RemovePlugin(name)
	if inConfig {
		if serr := cfg.Save(); serr != nil {
			return disconnected, serr
		}
	}
	if !disconnected && !inConfig {
		return false, fmt.Errorf("no MCP server named %q", name)
	}
	return disconnected, nil
}

// DisconnectMCPServer disconnects a live server for this session without touching
// config — the connector toggle's "off". Its tools vanish next turn; it reconnects
// on the next session start, or now via ConnectConfiguredMCPServer (the "on").
// Reports whether a live server was actually disconnected.
func (c *Controller) DisconnectMCPServer(name string) bool {
	if c.host == nil {
		return false
	}
	prefix, ok := c.host.Remove(name)
	if ok && c.reg != nil {
		c.reg.RemovePrefix(prefix)
	}
	return ok
}
