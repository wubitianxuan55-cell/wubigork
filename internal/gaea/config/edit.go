package config

import (
	"fmt"
	"strings"

	"github.com/gaea/gaea/internal/gaea/fileutil"
	"github.com/gaea/gaea/internal/gaea/permission"
	"github.com/gaea/gaea/internal/gaea/spaces"
)

// edit.go is the programmatic mutation surface a settings UI drives: change the
// default model, add/remove a provider, edit permission rules,
// add/remove an MCP server — each validated, then persisted with SaveTo. It is
// separate from the `gaea setup` wizard (cli) so a GUI can apply one setting at a
// time without replaying the whole interactive flow. Every mutator works on the
// in-memory *Config; nothing writes to disk until SaveTo/Save is called, so a UI
// can stage several changes and commit once. Mutations round-trip through
// RenderTOML → Load (the wizard relies on the same guarantee).

// permission rule list names accepted by the rule mutators.
const (
	listAllow = "allow"
	listAsk   = "ask"
	listDeny  = "deny"
)

// SetDefaultModel points default_model at an existing provider. It errors if no
// provider by that name is configured, so a UI can't strand the config on a
// model that doesn't exist.
func (c *Config) SetDefaultModel(name string) error {
	if _, ok := c.Provider(name); !ok {
		return fmt.Errorf("set default: no provider %q (configured: %s)", name, c.providerNames())
	}
	c.DefaultModel = name
	return nil
}

// SetSubagentModel sets (or, with "", clears) agent.subagent_model — the default
// model for sub-agents (task tool and runAs=subagent skills). An empty string
// means the sub-agent inherits the parent's execution provider. A non-empty name
// must be a configured provider.
func (c *Config) SetSubagentModel(name string) error {
	if name == "" {
		c.Agent.SubagentModel = ""
		return nil
	}
	if _, ok := c.ResolveModel(name); !ok {
		return fmt.Errorf("set subagent: no provider %q (configured: %s)", name, c.providerNames())
	}
	c.Agent.SubagentModel = name
	return nil
}

// SetSubagentModelForSkill sets (or, with "", clears) agent.subagent_models[skill]
// — a per-skill override for sub-agent model selection. An empty ref clears the
// override so the skill falls back to the global subagent_model. A non-empty ref
// must be a configured provider.
func (c *Config) SetSubagentModelForSkill(skill, ref string) error {
	if c.Agent.SubagentModels == nil {
		c.Agent.SubagentModels = make(map[string]string)
	}
	if ref == "" {
		delete(c.Agent.SubagentModels, skill)
		return nil
	}
	if _, ok := c.ResolveModel(ref); !ok {
		return fmt.Errorf("set subagent model for %s: no provider %q (configured: %s)", skill, ref, c.providerNames())
	}
	c.Agent.SubagentModels[skill] = ref
	return nil
}

// UpsertProvider adds e, or replaces an existing provider with the same name
// (preserving its position). Required fields (name, kind, base_url, model) are
// validated; whether the kind is actually registered and the key resolves is
// checked later by provider.New / Validate, which give actionable errors.
func (c *Config) UpsertProvider(e ProviderEntry) error {
	if err := validateProvider(e); err != nil {
		return err
	}
	for i := range c.Providers {
		if c.Providers[i].Name == e.Name {
			c.Providers[i] = e
			return nil
		}
	}
	c.Providers = append(c.Providers, e)
	return nil
}

// RemoveProvider deletes the named provider. It refuses to remove the current
// default_model (reassign it first, so the config never points at a missing
// model). Errors when the name isn't configured.
func (c *Config) RemoveProvider(name string) error {
	idx := -1
	for i := range c.Providers {
		if c.Providers[i].Name == name {
			idx = i
			break
		}
	}
	if idx < 0 {
		return fmt.Errorf("remove provider: no provider %q", name)
	}
	if c.DefaultModel == name {
		return fmt.Errorf("remove provider: %q is the default model — set a different default_model first", name)
	}
	c.Providers = append(c.Providers[:idx], c.Providers[idx+1:]...)
	return nil
}

// validateProvider checks the fields a provider can't function without.
func validateProvider(e ProviderEntry) error {
	switch {
	case strings.TrimSpace(e.Name) == "":
		return fmt.Errorf("provider: name is required")
	case strings.TrimSpace(e.Kind) == "":
		return fmt.Errorf("provider %q: kind is required", e.Name)
	case strings.TrimSpace(e.BaseURL) == "":
		return fmt.Errorf("provider %q: base_url is required", e.Name)
	case strings.TrimSpace(e.Model) == "":
		return fmt.Errorf("provider %q: model is required", e.Name)
	}
	return nil
}

// SetPermissionMode sets the writer-fallback mode. Accepts "ask", "allow", or
// "deny" (case-insensitive); anything else errors rather than silently
// defaulting, so a UI surfaces a typo instead of installing a surprising mode.
func (c *Config) SetPermissionMode(mode string) error {
	switch strings.ToLower(strings.TrimSpace(mode)) {
	case "ask", "allow", "deny":
		c.Permissions.Mode = strings.ToLower(strings.TrimSpace(mode))
		return nil
	default:
		return fmt.Errorf("permission mode %q: must be ask|allow|deny", mode)
	}
}

// AddPermissionRule appends a rule ("ToolName" or "ToolName(glob)") to the
// allow / ask / deny list. The rule is validated with the same parser the gate
// uses, and a duplicate is a no-op so a UI can call it idempotently.
func (c *Config) AddPermissionRule(list, rule string) error {
	target, err := c.ruleList(list)
	if err != nil {
		return err
	}
	rule = strings.TrimSpace(rule)
	if _, ok := permission.ParseRule(rule); !ok {
		return fmt.Errorf("invalid permission rule %q (want \"ToolName\" or \"ToolName(glob)\")", rule)
	}
	for _, existing := range *target {
		if existing == rule {
			return nil // already present
		}
	}
	*target = append(*target, rule)
	return nil
}

// AddPermissionRuleForSpace 把规则（"ToolName" / "ToolName(glob)"）追加到空间
// 生效的 allow / ask / deny 列表（S1.5-A persist_allow 按空间分段回写）。
// 回写目标跟随读取来源（PermissionsForSpace 的对称写端）：该空间已配置
// [space_profiles.<space>.permissions] 段时写段内，否则写顶层 [permissions]
// （现状路径；space 为空 = mode=off 或段不存在时恒顶层，不隐式创建段）。
// 规则校验与幂等去重和 AddPermissionRule 一致。
func (c *Config) AddPermissionRuleForSpace(space, list, rule string) error {
	space = strings.ToLower(strings.TrimSpace(space))
	if space == "" || !spaces.Valid(space) {
		return c.AddPermissionRule(list, rule)
	}
	prof, ok := c.SpaceProfiles[space]
	if !ok || prof.Permissions == nil {
		return c.AddPermissionRule(list, rule)
	}
	rule = strings.TrimSpace(rule)
	if _, ok := permission.ParseRule(rule); !ok {
		return fmt.Errorf("invalid permission rule %q (want \"ToolName\" or \"ToolName(glob)\")", rule)
	}
	var target *[]string
	switch strings.ToLower(strings.TrimSpace(list)) {
	case listAllow:
		target = &prof.Permissions.Allow
	case listAsk:
		target = &prof.Permissions.Ask
	case listDeny:
		target = &prof.Permissions.Deny
	default:
		return fmt.Errorf("unknown permission list %q (want allow|ask|deny)", list)
	}
	for _, existing := range *target {
		if existing == rule {
			return nil // already present
		}
	}
	*target = append(*target, rule)
	c.SpaceProfiles[space] = prof // map 值为结构体，写回才生效
	return nil
}

// RemovePermissionRule drops the first exact match of rule from the named list,
// reporting whether anything was removed.
func (c *Config) RemovePermissionRule(list, rule string) (bool, error) {
	target, err := c.ruleList(list)
	if err != nil {
		return false, err
	}
	rule = strings.TrimSpace(rule)
	for i, existing := range *target {
		if existing == rule {
			*target = append((*target)[:i], (*target)[i+1:]...)
			return true, nil
		}
	}
	return false, nil
}

// ruleList returns a pointer to the named rule slice so mutators can append to
// it in place. An unknown list name errors.
func (c *Config) ruleList(list string) (*[]string, error) {
	switch strings.ToLower(strings.TrimSpace(list)) {
	case listAllow:
		return &c.Permissions.Allow, nil
	case listAsk:
		return &c.Permissions.Ask, nil
	case listDeny:
		return &c.Permissions.Deny, nil
	default:
		return nil, fmt.Errorf("unknown permission list %q (want allow|ask|deny)", list)
	}
}

// UpsertPlugin adds e, or replaces an MCP server with the same name (preserving
// position). The transport-specific required fields are validated: stdio needs
// a command, http/sse need a url.
func (c *Config) UpsertPlugin(e PluginEntry) error {
	if err := validatePlugin(e); err != nil {
		return err
	}
	for i := range c.Plugins {
		if c.Plugins[i].Name == e.Name {
			c.Plugins[i] = e
			return nil
		}
	}
	c.Plugins = append(c.Plugins, e)
	return nil
}

// RemovePlugin deletes the named MCP server, reporting whether it was present.
func (c *Config) RemovePlugin(name string) bool {
	for i := range c.Plugins {
		if c.Plugins[i].Name == name {
			c.Plugins = append(c.Plugins[:i], c.Plugins[i+1:]...)
			return true
		}
	}
	return false
}

// validatePlugin checks a plugin entry by transport. An empty Type means stdio.
func validatePlugin(e PluginEntry) error {
	if strings.TrimSpace(e.Name) == "" {
		return fmt.Errorf("plugin: name is required")
	}
	switch strings.ToLower(strings.TrimSpace(e.Type)) {
	case "", "stdio":
		if strings.TrimSpace(e.Command) == "" {
			return fmt.Errorf("plugin %q: command is required for a stdio server", e.Name)
		}
	case "http", "sse", "streamable-http":
		if strings.TrimSpace(e.URL) == "" {
			return fmt.Errorf("plugin %q: url is required for a %s server", e.Name, e.Type)
		}
	default:
		return fmt.Errorf("plugin %q: unknown type %q (want stdio|http|sse)", e.Name, e.Type)
	}
	return nil
}

// SaveTo writes the configuration to path as annotated TOML, atomically: it
// writes a sibling temp file, fsyncs it, then renames — so a crash mid-write
// can't leave a half-written gaea.toml that fails to parse on next load, and
// a power loss can't expose the "renamed but not yet on disk" window
// (2026-10-06 incident follow-up). Parent directories are created as needed.
//
// P0-1 刀：渲染走 RenderTOMLPreserving——先读回现有文件，把渲染器不负责的顶层
// 段/标量/注释逐字保留（RenderTOML 是有损归一化渲染，直接整文件重写会静默丢段，
// 例如一次「始终允许」审批的 persist_allow 回写就会抹掉 [memory]/[dream]/…）。
func (c *Config) SaveTo(path string) error {
	if strings.TrimSpace(path) == "" {
		return fmt.Errorf("save: empty config path")
	}
	existing := readFileOrEmpty(path)
	return fileutil.AtomicWriteSync(path, []byte(RenderTOMLPreserving(c, existing)), 0o644)
}

// Save 把配置写回它的持久化文件，两种口径按谁在加载分：
//
//   - 缺省（CLI）：写回来源文件（SourcePath），都不存在时新建 ./gaea.toml
//     ——项目级配置的常规落点；
//   - 宿主接管了加载（SetLoader，桌面端 GaeaInit）：恒写用户配置文件。
//     宿主只读 UserConfigPath，cwd 的 gaea.toml 与加载无关——按 CLI 口径
//     回写，首装机第一次「始终允许」/「永久此主机」/添加 MCP 会在安装目录
//     落一个再也不读的 gaea.toml：当前进程生效、重启即丢，之后的回写也
//     再也到不了用户配置（2026-12-06 审计 GA7-01）。用户配置目录取不到时
//     报错，不悄悄退回 ./gaea.toml。
func (c *Config) Save() error {
	if loaderOverride != nil {
		path := userConfigPath()
		if path == "" {
			return fmt.Errorf("config: user config dir unavailable")
		}
		return c.SaveTo(path)
	}
	path := SourcePath()
	if path == "" {
		path = "gaea.toml"
	}
	return c.SaveTo(path)
}
