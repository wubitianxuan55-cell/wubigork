package context

import "github.com/gaea/gaea/internal/gaea/provider"

// ContextManager is the TCCA kernel — the unified entry point for all four
// context layers. Controller is its only consumer; it never depends on
// Controller. It knows nothing about planning or tool execution.
type ContextManager struct {
	identity *IdentityLayer
	runtime  *RuntimeLayer
	skill    *SkillLayer
	flow     *FlowLayer
}

// NewContextManager creates the context kernel.
func NewContextManager(
	identity *IdentityLayer,
	runtime *RuntimeLayer,
	skill *SkillLayer,
	flow *FlowLayer,
) *ContextManager {
	return &ContextManager{
		identity: identity,
		runtime:  runtime,
		skill:    skill,
		flow:     flow,
	}
}

// ProcessFirstTurn runs the first-turn classification pipeline.
func (cm *ContextManager) ProcessFirstTurn(input string) TurnContext {
	profile := cm.skill.Route(input)
	cm.runtime.SetPromptHint(profile.PromptHint)
	cm.runtime.Lock()

	return TurnContext{
		SystemPrompt: cm.AssemblePrompt(),
		Tools:        cm.identity.FilteredSchemas(profile.Tools),
		Temperature:  profile.Temperature,
		MaxSteps:     profile.MaxSteps,
		RetryLimit:   profile.RetryLimit,
		Profile:      profile,
	}
}

// AssemblePrompt builds the complete prompt for the Provider.
func (cm *ContextManager) AssemblePrompt() []provider.Message {
	msgs := make([]provider.Message, 0, 1+1+cm.flow.Len())

	l1 := cm.identity.SystemPrompt()
	if l1 != "" {
		msgs = append(msgs, provider.Message{Role: provider.RoleSystem, Content: l1})
	}

	l2 := cm.runtime.SystemPrompt()
	if l2 != "" {
		msgs = append(msgs, provider.Message{Role: provider.RoleSystem, Content: l2})
	}

	msgs = append(msgs, cm.flow.Messages()...)

	return msgs
}

// === Query methods ===

func (cm *ContextManager) Identity() *IdentityLayer { return cm.identity }
func (cm *ContextManager) Runtime() *RuntimeLayer   { return cm.runtime }
func (cm *ContextManager) Flow() *FlowLayer         { return cm.flow }

// TurnContext is the assembled context for one agent turn.
type TurnContext struct {
	SystemPrompt []provider.Message
	Tools        []provider.ToolSchema
	Temperature  float64
	MaxSteps     int
	RetryLimit   int
	Profile      SkillProfile
}
