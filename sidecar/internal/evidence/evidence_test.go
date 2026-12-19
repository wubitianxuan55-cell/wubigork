package evidence

// evidence_test.go — journalFile 懒初始化并发回归（2026-12-19 审计）：session
// 记录器被并发工具调用共用，此前无锁懒初始化会各起一个 journal 文件名且对
// file 字段无同步读写（数据竞态）。加锁后并发首写必须仍只落一个文件。

import (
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
