package contextview

import (
	"testing"

	"github.com/gaea/gaea/internal/gaea/agent/session"
)

func TestHeadersForFoldsEachRequestHeader(t *testing.T) {
	entries := []session.LogEntry{
		entry(3, "request_header", headerPayload("system v1", "read_file", "bash")),
		entry(4, "tool_result", map[string]any{"name": "read_file", "output": "ok"}),
		entry(7, "request_header", headerPayload("system v2", "bash")),
	}
	got := HeadersFor(entries)
	if len(got.Headers) != 2 {
		t.Fatalf("want 2 header records, got %d", len(got.Headers))
	}
	first := got.Headers[0]
	if first.Seq != 3 || first.Time == 0 {
		t.Fatalf("seq/time not carried: %+v", first)
	}
	if first.SystemTokens <= 0 {
		t.Fatalf("system tokens must be estimated, got %d", first.SystemTokens)
	}
	if len(first.Tools) != 2 || first.Tools[0].Name != "read_file" {
		t.Fatalf("tool list mismatch: %+v", first.Tools)
	}
	if first.Tools[0].Tokens <= 0 {
		t.Fatalf("tool tokens must be estimated: %+v", first.Tools[0])
	}
	if len(got.Headers[1].Tools) != 1 {
		t.Fatalf("second header tools mismatch: %+v", got.Headers[1].Tools)
	}
}

func TestHeadersForEmptyIsNonNil(t *testing.T) {
	got := HeadersFor(nil)
	if got.Headers == nil {
		t.Fatal("headers must be non-nil so the frontend never sees null")
	}
	if len(got.Headers) != 0 {
		t.Fatalf("want empty, got %d", len(got.Headers))
	}
}
