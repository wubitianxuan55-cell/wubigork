package app

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/gaea/gaea/internal/gaea/agent/session"
	gaeaConfig "github.com/gaea/gaea/internal/gaea/config"
)

// TestGaeaContextInsightsCountsEveryRequest 洞察的请求数 / Token / 逐日柱从每个
// 会话的全部请求累加（2026-12-06 审计 GA8-01：折叠时误传 retention=1，每会话只
// 留最后一次请求——请求数恒等于会话数、逐日图只在各会话最后活跃日有柱）。
func TestGaeaContextInsightsCountsEveryRequest(t *testing.T) {
	restore := workspaceTestIsolate(t)
	defer restore()
	oldCfg := ga.cfg
	defer func() { ga.cfg = oldCfg }()
	ws := t.TempDir()
	ga.cfg = &gaeaConfig.Config{Workspace: ws}
	a := &App{core: &core{}}

	day := func(d int) int64 { return time.Date(2026, 11, d, 10, 0, 0, 0, time.Local).Unix() }
	dir := filepath.Join(ws, ".gaea", "sessions")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	// 会话 a：10 日、12 日各一笔；会话 b：11 日、12 日各一笔。
	for id, days := range map[string][]int{"ins-a": {10, 12}, "ins-b": {11, 12}} {
		p := filepath.Join(dir, id+".jsonl")
		if err := os.WriteFile(p, []byte("{\"role\":\"user\",\"content\":\"问\"}\n"), 0o644); err != nil {
			t.Fatal(err)
		}
		var buf bytes.Buffer
		for i, d := range days {
			line, err := json.Marshal(session.LogEntry{Seq: int64(i + 1), Ts: day(d), Kind: "usage", Payload: mustRaw(t, map[string]any{
				"promptTokens": 100, "completionTokens": 10,
				"cacheHitTokens": 5, "cacheMissTokens": 95,
				"input": 1000.0, "output": 1000.0, "turn": i + 1,
			})})
			if err != nil {
				t.Fatal(err)
			}
			buf.Write(line)
			buf.WriteByte('\n')
		}
		if err := os.WriteFile(session.LogPathFor(p), buf.Bytes(), 0o644); err != nil {
			t.Fatal(err)
		}
	}

	out, err := a.GaeaContextInsights("all", false)
	if err != nil {
		t.Fatalf("GaeaContextInsights: %v", err)
	}
	if out.Kpi.Sessions != 2 || out.Kpi.Requests != 4 {
		t.Fatalf("sessions=%d requests=%d, want 2/4（每会话两笔请求全计）", out.Kpi.Sessions, out.Kpi.Requests)
	}
	if out.Kpi.Tokens != 4*(100+10) {
		t.Fatalf("tokens=%d, want 440", out.Kpi.Tokens)
	}
	if len(out.Days) != 3 {
		t.Fatalf("days=%d, want 3（10、11、12 三天各有柱）", len(out.Days))
	}
}
