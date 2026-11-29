package mnemo

import (
	"context"
	"sync"
	"testing"
)

// TestSessionConcurrentAccess 让召回、触达、按名读、刷新与另一侧的写入并发跑：
// 前缀冻结不变、快照读写不带数据竞争（go test -race 下才有意义）。
func TestSessionConcurrentAccess(t *testing.T) {
	ctx := context.Background()
	emb := &fakeEmbedder{avail: true}
	s := newTestStore(t, emb, &fakeReranker{avail: true})
	l := Loc{Board: BoardOffice}
	for _, n := range []string{"fee-rule", "schedule-plan", "delivery-rule"} {
		mustSave(t, s, l, sampleEntry(n, "标题"+n, "摘要"+n, "正文"+n))
	}
	se := openSession(t, s, Scope{Board: BoardOffice})
	prefix := se.Prefix()

	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			for j := 0; j < 20; j++ {
				switch (i + j) % 5 {
				case 0:
					se.Recall(ctx, "正文fee-rule")
				case 1:
					se.Touch([]string{"fee-rule", "nope"})
				case 2:
					se.Get("schedule-plan")
				case 3:
					_ = se.Refresh()
				default:
					mustSave(t, s, l, sampleEntry("concurrent", "并发写", "摘要", "正文"))
				}
			}
		}(i)
	}
	wg.Wait()
	if se.Prefix() != prefix {
		t.Error("并发读写后前缀应逐字节不变")
	}
	if names := se.Touch([]string{"fee-rule"}); len(names) != 1 {
		t.Errorf("并发后触达应照常工作：%v", names)
	}
}
