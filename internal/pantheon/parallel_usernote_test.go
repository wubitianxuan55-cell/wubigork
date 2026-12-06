package pantheon

import (
	"os"
	"strings"
	"sync"
	"testing"
	"time"
)

// TestRunGoroutineLaunchesAfterClone —— 源级守卫：起 run 协程之前必须已经克隆好
// 要返回的会话。run 协程一起来就改活对象，之后再 cloneSession 就是数据竞争
// （Start / Resume / 放行决策门三处 2026-12-06 审计 PN1-02 取证时 -race 同病；
// 本包此前不在 -race 清单里，每场议事启动都中却从没被报出来）。
func TestRunGoroutineLaunchesAfterClone(t *testing.T) {
	for _, f := range []string{"manager.go", "gates.go"} {
		raw, err := os.ReadFile(f)
		if err != nil {
			t.Fatal(err)
		}
		lines := strings.Split(string(raw), "\n")
		for i, line := range lines {
			if !strings.Contains(line, "go func() {") {
				continue
			}
			body := strings.Join(lines[i:min(i+16, len(lines))], "\n")
			if !strings.Contains(body, "m.run(") {
				continue
			}
			before := strings.Join(lines[max(0, i-14):i], "\n")
			if !strings.Contains(before, "cloneSession(session)") {
				t.Errorf("%s:%d 起 run 协程前没有克隆会话——先 cloneSession（持锁）再 go func", f, i+1)
			}
		}
	}
}

// TestParallelRoundDrainsUserNoteOnce 并行轮进行中插入的用户评论，由父协程在
// 轮间对账一次后进入基线历史：下一并行轮每席提示词里恰好出现一次，各席不在
// 自己的 goroutine 里写共享 history（2026-12-06 审计 PN1-02：此前每席各追加
// 一份，无锁并发写同一个切片——本用例在 -race 下即红）。
func TestParallelRoundDrainsUserNoteOnce(t *testing.T) {
	runner := defaultFakeRunner()
	seatsInRound1 := make(chan struct{}, 2)
	release := make(chan struct{})
	var mu sync.Mutex
	round2Prompts := map[string]string{}
	for _, seat := range []string{"alpha", "beta"} {
		seat := seat
		runner.outputs[seat] = func(spec commandSpec) (string, error) {
			if strings.Contains(spec.Stdin, "开场陈述") {
				// 第 1 轮（并行）两席都停在模型调用里，给插话留出落地窗口。
				seatsInRound1 <- struct{}{}
				<-release
			}
			if strings.Contains(spec.Stdin, "补充论证") {
				mu.Lock()
				round2Prompts[seat] = spec.Stdin
				mu.Unlock()
			}
			return fakeOutputFor(idFromPrompt(spec.Stdin, seat), spec.Stdin), nil
		}
	}
	m := newTestManager(t, runner, fakeAdapter("alpha"), fakeAdapter("beta"))
	defer m.Close()
	session, err := m.Start(StartRequest{
		Topic: "并行轮插话", AgentIDs: []string{"alpha", "beta"}, ChairmanAgentID: "alpha",
		Protocol: ProtocolBlindRebuttal, Rounds: 2,
	})
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 2; i++ {
		select {
		case <-seatsInRound1:
		case <-time.After(3 * time.Second):
			t.Fatal("并行第 1 轮的席位没有全部启动")
		}
	}
	const note = "插话：后续只比较运维成本。"
	if _, err := m.AddUserNote(session.ID, note); err != nil {
		t.Fatal(err)
	}
	close(release)
	waitForStatus(t, m, session.ID, StatusCompleted)

	mu.Lock()
	defer mu.Unlock()
	// 历史区每条插话带「（用户插话 · 第 N 轮）」尾注；分歧台账区另有一行
	// 「用户提出」是同一条插话的议题登记，不算重复分发。
	for _, seat := range []string{"alpha", "beta"} {
		prompt, ok := round2Prompts[seat]
		if !ok {
			t.Fatalf("%s 的第 2 轮提示词没有留下", seat)
		}
		if got := strings.Count(prompt, "（用户插话 · "); got != 1 {
			t.Errorf("%s 的第 2 轮提示词里用户插话的历史条目出现 %d 次，want 1", seat, got)
		}
		if !strings.Contains(prompt, note) {
			t.Errorf("%s 的第 2 轮提示词里没有用户插话全文", seat)
		}
	}
}
