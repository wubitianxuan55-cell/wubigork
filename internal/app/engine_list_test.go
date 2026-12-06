package app

import "testing"

// TestGaeaVersion 办公板块版本与产品 V1.0.0 一致。
func TestGaeaVersion(t *testing.T) {
	a := &App{}
	if v := a.GaeaVersion(); v != "1.0.0" {
		t.Fatalf("GaeaVersion() = %q, want 1.0.0", v)
	}
}
