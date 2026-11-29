package app

import (
	"sync"
	"testing"

	"github.com/gaea/gaea/internal/whisper"
	"github.com/gaea/gaea/internal/whisper/db"
	"github.com/gaea/gaea/internal/whisper/db/repos"
)

// ─── T7-1.1 ③ 跨会话持久化并发安全 + 末轮落库 ──────────────────
//
// 2026-11-29 记忆体系重建：这些测试原先拿「事实表行数」当观测面，人格记忆退役后
// 改看 companion_state 行——并发不互相覆盖、同会话串行、末轮落库这三条性质不变。

func openTestWhisperDB(t *testing.T) string {
	t.Helper()
	dataRoot := t.TempDir()
	if _, err := db.GetDatabase(dataRoot); err != nil {
		t.Fatalf("GetDatabase: %v", err)
	}
	t.Cleanup(func() { db.CloseDatabase(dataRoot) })
	return dataRoot
}

func loadTestWhisperState(t *testing.T, dataRoot, sessionID string) *whisper.FullState {
	t.Helper()
	state, err := repos.LoadCompanionStateFromDB(dataRoot, sessionID)
	if err != nil {
		t.Fatalf("LoadCompanionStateFromDB(%s): %v", sessionID, err)
	}
	return state
}

// TestPersistConcurrent_NoOverwrite 两会话并发持久化：全局单写锁（persistMu）
// 串行化落库，两个会话的状态都必须在库里（互不覆盖）。
func TestPersistConcurrent_NoOverwrite(t *testing.T) {
	dataRoot := openTestWhisperDB(t)

	orch1 := whisper.NewOrchestrator("sess-a", whisper.PersonalityPresets[0])
	orch1.DataRoot = dataRoot
	orch1.State.Counters.TotalTurns = 3

	orch2 := whisper.NewOrchestrator("sess-b", whisper.PersonalityPresets[0])
	orch2.DataRoot = dataRoot
	orch2.State.Counters.TotalTurns = 5

	a := &whisperState{core: &core{}}
	const rounds = 8
	var wg sync.WaitGroup
	for i := 0; i < rounds; i++ {
		wg.Add(2)
		go func() { defer wg.Done(); _ = a.persistStateSync(orch1) }()
		go func() { defer wg.Done(); _ = a.persistStateSync(orch2) }()
	}
	wg.Wait()

	if st := loadTestWhisperState(t, dataRoot, "sess-a"); st == nil || st.Counters.TotalTurns != 3 {
		t.Fatalf("sess-a 状态丢失或被覆盖: %+v", st)
	}
	if st := loadTestWhisperState(t, dataRoot, "sess-b"); st == nil || st.Counters.TotalTurns != 5 {
		t.Fatalf("sess-b 状态丢失或被覆盖: %+v", st)
	}
}

// TestPersistConcurrent_SameSessionSerialized 同一会话并发持久化：
// persistStateSync 先取状态快照（回合锁内）再持全局锁落库，无死锁且最终一致。
func TestPersistConcurrent_SameSessionSerialized(t *testing.T) {
	dataRoot := openTestWhisperDB(t)

	orch := whisper.NewOrchestrator("sess-s", whisper.PersonalityPresets[0])
	orch.DataRoot = dataRoot
	orch.State.Counters.TotalTurns = 7

	a := &whisperState{core: &core{}}
	const rounds = 8
	var wg sync.WaitGroup
	for i := 0; i < rounds; i++ {
		wg.Add(1)
		go func() { defer wg.Done(); _ = a.persistStateSync(orch) }()
	}
	wg.Wait()

	if st := loadTestWhisperState(t, dataRoot, "sess-s"); st == nil || st.Counters.TotalTurns != 7 {
		t.Fatalf("sess-s 落库状态 = %+v, want TotalTurns 7", st)
	}
}

// TestDrainAndPersistAll_FinalRoundLands 末轮落库：Shutdown 时把全部会话的状态
// 持久化，尚未异步落库的末轮状态不丢。
func TestDrainAndPersistAll_FinalRoundLands(t *testing.T) {
	dataRoot := openTestWhisperDB(t)

	orch := whisper.NewOrchestrator("whisper_final", whisper.PersonalityPresets[0])
	orch.DataRoot = dataRoot
	orch.State.Counters.TotalTurns = 1

	whisperSessionsMu.Lock()
	whisperSessions["whisper_final"] = orch
	whisperSessionsMu.Unlock()
	t.Cleanup(func() {
		whisperSessionsMu.Lock()
		delete(whisperSessions, "whisper_final")
		whisperSessionsMu.Unlock()
	})

	a := &whisperState{core: &core{}}

	// Shutdown 末轮：没有任何异步落库在途，直接 drain + persist
	a.drainAndPersistAll()

	if st := loadTestWhisperState(t, dataRoot, "whisper_final"); st == nil || st.Counters.TotalTurns != 1 {
		t.Fatalf("末轮落库后状态 = %+v, want TotalTurns 1", st)
	}
}

// TestPersistStateSync_ConcurrentWithTurn 持久化与回合并发：persistStateSync 在
// 回合锁内取快照（不与主流程竞争 orch.State），落库用快照，最终状态一致（①）。
func TestPersistStateSync_ConcurrentWithTurn(t *testing.T) {
	dataRoot := openTestWhisperDB(t)

	orch := whisper.NewOrchestrator("sess-race", whisper.PersonalityPresets[0])
	orch.DataRoot = dataRoot
	a := &whisperState{core: &core{}}

	const turns = 20
	var wg sync.WaitGroup
	for i := 0; i < turns; i++ {
		wg.Add(1)
		go func() { defer wg.Done(); _ = a.persistStateSync(orch) }()
		orch.LockTurn()
		_ = orch.PreLLMTurn("你好呀，今天天气不错")
		orch.UnlockTurn()
	}
	wg.Wait()
	// 最终 settle：确保落库的是最后状态
	if err := a.persistStateSync(orch); err != nil {
		t.Fatalf("final persist: %v", err)
	}
	state := loadTestWhisperState(t, dataRoot, "sess-race")
	if state == nil {
		t.Fatal("落库状态为空")
	}
	if state.Counters.TotalTurns != turns {
		t.Errorf("落库 TotalTurns = %d, want %d", state.Counters.TotalTurns, turns)
	}
}
