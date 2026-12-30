package evidence

// evidence_test.go — journalFile 懒初始化并发回归（2026-12-19 审计）：session
// 记录器被并发工具调用共用，此前无锁懒初始化会各起一个 journal 文件名且对
// file 字段无同步读写（数据竞态）。加锁后并发首写必须仍只落一个文件。

import (
	"encoding/json"
	"os"
	"strconv"
	"strings"
	"sync"
	"testing"
)

func TestRecorderConcurrentWritesSingleJournal(t *testing.T) {
	r := NewRecorder(t.TempDir(), "session")
	var wg sync.WaitGroup
	const n = 16
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			if _, err := r.Write(Record{Tool: "t", Action: "build", Target: "x", Note: "并发写"}); err != nil {
				t.Errorf("write %d: %v", i, err)
			}
		}(i)
	}
	wg.Wait()

	files := r.JournalFiles()
	if len(files) != 1 {
		t.Fatalf("journal 文件数=%d（并发首写各起一个文件=懒初始化没锁住）: %v", len(files), files)
	}
	recs, err := r.LoadRecords()
	if err != nil {
		t.Fatal(err)
	}
	if len(recs) != n {
		t.Fatalf("记录数=%d want %d", len(recs), n)
	}
	if recs[0].Actor != "session" {
		t.Fatalf("actor=%q want session", recs[0].Actor)
	}
}

// TestRecorderRecordIDsUniqueBackToBack — ev-ID 唯一性（2026-12-30）：本机 time.Now
// 的步进实测约 0.5ms（连取 20 万次出现 5 次重复值），背靠背落的两张卡此前会拿到同一
// 个 ev-ID；lastID / 回滚查找按「同 id 取文件序第一条」解析，拿错卡后回滚偶发
// 「不可回滚」或「回滚了同 id 的另一张卡、本体没动」（TestAuditRegression 偶发
// FAIL I 两种形态的实证根因，撞卡发生在两个 recorder 实例之间——apply 的卡与
// cost_library 的卡同 tick 同值）。计数是进程级的：逐张连写、并发 16 连写、以及
// 跨 recorder 实例的后续写都必须全数不同，且连写段逐张递增。
func TestRecorderRecordIDsUniqueBackToBack(t *testing.T) {
	parse := func(id string) int64 {
		t.Helper()
		n, err := strconv.ParseInt(strings.TrimPrefix(id, "ev-"), 10, 64)
		if err != nil {
			t.Fatalf("ID 不是 ev-<纳秒> 形态：%q", id)
		}
		return n
	}

	r := NewRecorder(t.TempDir(), "session")
	prev := int64(0)
	for i := 0; i < 8; i++ {
		id, err := r.Write(Record{Tool: "t", Action: "build", Target: "x", Note: "连写"})
		if err != nil {
			t.Fatal(err)
		}
		if n := parse(id); n <= prev {
			t.Fatalf("第 %d 张卡的 ID 不比前一张大：prev=%d got=%d（同 tick 复用=ID 冲突回归）", i, prev, n)
		} else {
			prev = n
		}
	}

	// 并发段：16 张卡互不同 ID（evClock 进程级互斥，谁先抢到谁推进）。
	r2 := NewRecorder(t.TempDir(), "session")
	var wg sync.WaitGroup
	ids := make([]string, 16)
	for i := 0; i < 16; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			id, err := r2.Write(Record{Tool: "t", Action: "build", Target: "x", Note: "并发连写"})
			if err != nil {
				t.Errorf("write %d: %v", i, err)
				return
			}
			ids[i] = id
		}(i)
	}
	wg.Wait()
	seen := map[int64]bool{}
	for _, id := range ids {
		if id == "" {
			t.Fatal("并发写有一张没拿到 ID")
		}
		n := parse(id)
		if seen[n] {
			t.Fatalf("并发写出现重复 ID：%s", id)
		}
		seen[n] = true
	}

	// 跨实例段：回到 r 再落一张，ID 必须是全新的（撞卡形态 2 的回归——apply 的卡
	// 与 cost_library 的卡同 tick 同值，就是两个实例之间）。
	id, err := r.Write(Record{Tool: "t", Action: "build", Target: "x", Note: "跨实例"})
	if err != nil {
		t.Fatal(err)
	}
	if seen[parse(id)] {
		t.Fatalf("跨 recorder 实例的 ID 与已有卡撞车：%s", id)
	}
}

// TestBaselineFilesUniqueBackToBack — 基线文件名唯一（2026-12-30）：Baseline 的
// 文件名同样拿纳秒当身份，同 tick 的两次快照此前会同名互相覆盖——被覆盖那张卡
// 的 BaselineFile 指向的是别人的快照，回滚会回放错状态。同一 target 连续两次
// Baseline 必须落成两个文件、内容各自正确。
func TestBaselineFilesUniqueBackToBack(t *testing.T) {
	r := NewRecorder(t.TempDir(), "session")
	p1, err := r.Baseline("quota:D-X", map[string]any{"v": 1})
	if err != nil {
		t.Fatal(err)
	}
	p2, err := r.Baseline("quota:D-X", map[string]any{"v": 2})
	if err != nil {
		t.Fatal(err)
	}
	if p1 == p2 {
		t.Fatalf("同 tick 的两次基线落成同一文件：%s", p1)
	}
	for i, p := range []string{p1, p2} {
		raw, err := os.ReadFile(p)
		if err != nil {
			t.Fatalf("基线 %s 读不回: %v", p, err)
		}
		var doc map[string]any
		if err := json.Unmarshal(raw, &doc); err != nil || int(doc["v"].(float64)) != i+1 {
			t.Fatalf("基线 %s 内容不对（被另一张覆盖？）: %s err=%v", p, raw, err)
		}
	}
}
