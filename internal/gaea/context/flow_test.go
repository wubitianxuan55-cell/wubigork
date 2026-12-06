package context

import (
	"testing"

	"github.com/gaea/gaea/internal/gaea/provider"
)

func TestFlowLayerAddAndMessages(t *testing.T) {
	flow := NewFlowLayer()
	flow.Add(provider.Message{Role: provider.RoleUser, Content: "u1"})
	flow.Add(provider.Message{Role: provider.RoleAssistant, Content: "a1"})
	if flow.Len() != 2 {
		t.Fatalf("Len = %d, want 2", flow.Len())
	}
	msgs := flow.Messages()
	if len(msgs) != 2 || msgs[0].Content != "u1" || msgs[1].Content != "a1" {
		t.Errorf("Messages = %v, want [u1 a1]", msgs)
	}

	flow.ReplaceMessages([]provider.Message{{Role: provider.RoleUser, Content: "replacement"}})
	if flow.Len() != 1 {
		t.Fatalf("Len after ReplaceMessages = %d, want 1", flow.Len())
	}
	msgs = flow.Messages()
	if len(msgs) != 1 || msgs[0].Content != "replacement" {
		t.Errorf("Messages after replace = %v, want [replacement]", msgs)
	}
}

func TestFlowLayerMessagesEmpty(t *testing.T) {
	flow := NewFlowLayer()
	msgs := flow.Messages()
	if msgs == nil || len(msgs) != 0 {
		t.Errorf("empty flow Messages = %v, want empty non-nil slice", msgs)
	}
}
