package pantheon

import (
	"strings"
	"testing"
	"time"
)

// 2026-12-07 用户令两刀的回归面：席位卡显示实际大模型（SeatUsage.ModelID
// 流内采集 → Participant.Model 回填 → 探针期 Model 直达）+ grok→gaea 席位
// 更名的历史会话兼容（请求归一/参与者迁移，存档真相不改写）。

func TestParseSeatRunStatsCapturesZcodeModelID(t *testing.T) {
	// 2026-12-07 真探针形态（zcode.cjs 0.18.3 stream-json）：model_request_*
	// 行内嵌同名 type 子对象（只认顶层键），session.updated 是状态迁移事件。
	raw := strings.Join([]string{
		`{"eventId":"a","seq":7,"type":"model_request_started","payload":{"baseURL":"https://api.z.ai/api/anthropic","providerId":"zai-api","modelId":"GLM-5.4","modelRequestSessionType":"main","type":"session.updated","nested":{"type":"session.updated"}}}`,
		`{"seq":6,"type":"session.updated","payload":{"messageCount":7,"providerId":"zai-api","modelId":"GLM-5.4","toolCount":44,"iteration":0}}`,
		`{"type":"turn.completed","usage":{"inputTokens":10}}`,
	}, "\n")
	if got := parseSeatRunStats(raw).ModelID; got != "GLM-5.4" {
		t.Fatalf("zcode ModelID = %q, want GLM-5.4", got)
	}
	// 后见覆盖前见：同一调用中途换档以终局为准。
	switched := strings.Join([]string{
		`{"type":"session.updated","payload":{"providerId":"zai-api","modelId":"GLM-5.4"}}`,
		`{"type":"model_request_completed","payload":{"providerId":"zai-api","modelId":"GLM-5.3"}}`,
	}, "\n")
	if got := parseSeatRunStats(switched).ModelID; got != "GLM-5.3" {
		t.Fatalf("model switch must keep last seen, got %q", got)
	}
}

func TestParseSeatRunStatsCapturesCodexModelID(t *testing.T) {
	// codex（rollout 形态防御解析；2026-12-07 实测 exec --json stdout 不吐
	// 这些事件时 ModelID 留空，席位卡不显示——两态都合法）。
	raw := strings.Join([]string{
		`{"type":"session_meta","payload":{"model":"deepseek-flash","model_provider":"deepseek"}}`,
		`{"type":"turn_context","payload":{"model":"deepseek-flash","effort":"max","summary":"none"}}`,
		`{"type":"thread.started","thread_id":"01a1b609"}`,
	}, "\n")
	usage := parseSeatRunStats(raw)
	if usage.ModelID != "deepseek-flash" || usage.EngineSessionID != "01a1b609" {
		t.Fatalf("codex stats = %+v", usage)
	}
	if got := parseSeatRunStats(`{"type":"thread.started","thread_id":"x"}`).ModelID; got != "" {
		t.Fatalf("no model events must leave ModelID empty, got %q", got)
	}
}

func TestNormalizeLegacySeatIDsMapsGrokToGaea(t *testing.T) {
	req := StartRequest{
		AgentIDs:        []string{"grok", "codex", " GROK "},
		ChairmanAgentID: "Grok",
	}
	normalizeLegacySeatIDs(&req)
	if got := strings.Join(req.AgentIDs, ","); got != "gaea,codex,gaea" {
		t.Fatalf("agentIds = %q", got)
	}
	if req.ChairmanAgentID != "gaea" {
		t.Fatalf("chairman = %q", req.ChairmanAgentID)
	}
	// 非席位 ID 原样保留。
	other := StartRequest{AgentIDs: []string{"alpha", "beta"}}
	normalizeLegacySeatIDs(&other)
	if got := strings.Join(other.AgentIDs, ","); got != "alpha,beta" {
		t.Fatalf("unrelated ids mutated: %q", got)
	}
}

// 旧会话直调 Start（续议/重开整场路径）：请求里的旧 ID 归一后照常开席。
func TestStartAcceptsLegacyGrokAgentIDs(t *testing.T) {
	runner := defaultFakeRunner()
	runner.outputs["gaea"] = func(spec commandSpec) (string, error) {
		return fakeOutputFor("gaea", spec.Stdin), nil
	}
	backend := &fakeGrokBackend{}
	m := newTestManager(t, runner, fakeAdapter("alpha"), newGrokAdapter(backend))
	defer m.Close()
	session, err := m.Start(StartRequest{
		Topic: "旧名直调", AgentIDs: []string{"grok", "alpha"}, ChairmanAgentID: "grok",
		Protocol: ProtocolCouncil, Rounds: 1,
	})
	if err != nil {
		// 不归一的话这里就是「未知 Agent "grok"」硬失败。
		t.Fatal(err)
	}
	if session.Participants[0].AgentID != "gaea" {
		t.Fatalf("participants = %+v", session.Participants)
	}
	// 探针期 Model 直达席位卡（fakeGrokBackend 盖 grok-test）。
	if session.Participants[0].Model != "grok-test" {
		t.Fatalf("probe model not carried onto participant: %+v", session.Participants[0])
	}
	waitForStatus(t, m, session.ID, StatusCompleted)
}

// 旧会话恢复讨论：request 与 participants 必须一起迁，旧贡献存档值不动。
func TestResumeMigratesLegacyGrokSession(t *testing.T) {
	runner := defaultFakeRunner()
	runner.outputs["gaea"] = func(spec commandSpec) (string, error) {
		return fakeOutputFor("gaea", spec.Stdin), nil
	}
	m := newTestManager(t, runner, fakeAdapter("alpha"), fakeAdapter("gaea"))
	defer m.Close()
	now := time.Now().UnixMilli()
	legacy := &Session{
		ID: "pan_legacygrok", Title: "旧名会话", Status: StatusFailed, Phase: PhaseDiscussion,
		CurrentRound: 1, CreatedAt: now, UpdatedAt: now,
		Request: StartRequest{
			Topic: "旧名恢复", AgentIDs: []string{"grok", "alpha"}, ChairmanAgentID: "grok",
			Protocol: ProtocolCouncil, Rounds: 2,
		},
		Participants: []Participant{
			{AgentID: "grok", Name: "Grok", Role: "participant", Status: "finished"},
			{AgentID: "alpha", Name: "ALPHA", Role: "participant", Status: "failed"},
		},
		Contributions: []Contribution{{
			ID: "c1", Phase: PhaseOpening, Round: 1, AgentID: "grok", AgentName: "Grok",
			Content: "旧名时代的开场观点。", CreatedAt: now,
		}},
		Events: []Event{},
	}
	if err := m.store.save(legacy); err != nil {
		t.Fatal(err)
	}
	resumed, err := m.Resume("pan_legacygrok")
	if err != nil {
		t.Fatal(err)
	}
	if resumed.Request.ChairmanAgentID != "gaea" || resumed.Request.AgentIDs[0] != "gaea" {
		t.Fatalf("resume request not migrated: %+v", resumed.Request)
	}
	migrated := false
	for _, p := range resumed.Participants {
		if p.AgentID == "grok" {
			t.Fatalf("legacy participant id must migrate in place: %+v", resumed.Participants)
		}
		if p.AgentID == "gaea" && p.Name == "Gaea" {
			migrated = true
		}
	}
	if !migrated {
		t.Fatalf("gaea participant missing after migration: %+v", resumed.Participants)
	}
	done := waitForStatus(t, m, "pan_legacygrok", StatusCompleted)
	produced := false
	for _, c := range done.Contributions {
		if c.ID == "c1" {
			// 存档真相不改写：旧贡献保留 grok/Grok。
			if c.AgentID != "grok" || c.AgentName != "Grok" {
				t.Fatalf("legacy contribution must stay archived: %+v", c)
			}
			continue
		}
		if c.AgentID == "gaea" && c.Phase != PhaseSynthesis {
			produced = true
		}
	}
	if !produced {
		t.Fatal("migrated gaea seat produced no new contribution")
	}
}

func TestSetSeatModelOverwritesWithLatest(t *testing.T) {
	runner := defaultFakeRunner()
	m := newTestManager(t, runner, fakeAdapter("alpha"))
	defer m.Close()
	session := &Session{
		ID: "pan_model", Participants: []Participant{
			{AgentID: "alpha", Name: "ALPHA", Role: "participant", Status: "running"},
		},
	}
	m.setSeatModel(session, "alpha", "GLM-5.4")
	if session.Participants[0].Model != "GLM-5.4" {
		t.Fatalf("model not recorded: %+v", session.Participants[0])
	}
	m.setSeatModel(session, "alpha", "GLM-5.3")
	if session.Participants[0].Model != "GLM-5.3" {
		t.Fatalf("latest model must win: %+v", session.Participants[0])
	}
	m.setSeatModel(session, "alpha", "")
	if session.Participants[0].Model != "GLM-5.3" {
		t.Fatalf("empty report must not erase known model: %+v", session.Participants[0])
	}
	m.setSeatModel(session, "alpha", "   ")
	if session.Participants[0].Model != "GLM-5.3" {
		t.Fatalf("blank report must not erase known model: %+v", session.Participants[0])
	}
}
