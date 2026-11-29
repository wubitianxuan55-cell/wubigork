package mnemo

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestRenameKeepsHistoryUsageAndIndex(t *testing.T) {
	ctx := context.Background()
	emb := &fakeEmbedder{avail: true}
	s := newTestStore(t, emb, nil)
	l := Loc{Board: BoardOffice}
	// 先存一版、再改一版：留一个旧版本。
	mustSave(t, s, l, sampleEntry("old-name", "旧名", "摘要", "第一版正文"))
	mustSave(t, s, l, sampleEntry("old-name", "旧名", "摘要", "第二版正文"))
	se := openSession(t, s, Scope{Board: BoardOffice})
	se.Touch([]string{"old-name"})
	se.Touch([]string{"old-name"})

	e, err := s.Rename(ctx, l, "old-name", "新名字")
	if err != nil {
		t.Fatalf("Rename: %v", err)
	}
	if e.Name != "新名字" || e.Title != "旧名" {
		t.Errorf("改名应只动引用键：%+v", e)
	}
	if _, err := os.Stat(filepath.Join(s.Root(), BoardOffice, DirBoard, "新名字.md")); err != nil {
		t.Errorf("新文件应存在：%v", err)
	}
	if _, err := os.Stat(filepath.Join(s.Root(), BoardOffice, DirBoard, "old-name.md")); !os.IsNotExist(err) {
		t.Errorf("旧文件应删除：%v", err)
	}
	// 旧版本目录、使用计数、索引行（含向量）都跟过去。
	if vers, err := s.Versions(l, "新名字"); err != nil || len(vers) != 1 || vers[0].Body != "第一版正文" {
		t.Errorf("旧版本应跟到新名称下：%v %v", vers, err)
	}
	got, err := s.Get(l, "新名字")
	if err != nil || got.UseCount != 2 {
		t.Errorf("使用计数应保留：%+v %v", got, err)
	}
	if _, err := s.Get(l, "old-name"); err != ErrNotFound {
		t.Errorf("旧名称应读不到：%v", err)
	}
	_ = se.Refresh()
	if block := se.Recall(ctx, "第二版正文"); !strings.Contains(block, "[MEM:新名字]") {
		t.Errorf("改名后应仍可召回：%q", block)
	}
	// 撞名拒绝、原名不动；空操作幂等。
	if _, err := s.Save(ctx, l, sampleEntry("taken", "已占用", "s", "b")); err != nil {
		t.Fatal(err)
	}
	var taken *NameTakenError
	if _, err := s.Rename(ctx, l, "新名字", "taken"); err == nil {
		t.Fatal("撞名应被拒绝")
	} else if !errors.As(err, &taken) {
		t.Fatalf("应是 NameTakenError：%v", err)
	}
	if _, err := s.Get(l, "新名字"); err != nil {
		t.Errorf("被拒的改名不应动原条目：%v", err)
	}
	if _, err := s.Rename(ctx, l, "新名字", "新名字"); err != nil {
		t.Errorf("同名改名应是空操作：%v", err)
	}
	if _, err := s.Rename(ctx, l, "新名字", "!!!"); err != ErrInvalidName {
		t.Errorf("非法新名称应被拒绝：%v", err)
	}
	if _, err := s.Rename(ctx, l, "no-such", "x"); err != ErrNotFound {
		t.Errorf("不存在的名称应报 ErrNotFound：%v", err)
	}
}

func TestSimilarPairsAndRecallTrace(t *testing.T) {
	ctx := context.Background()
	emb := &fakeEmbedder{avail: true}
	s := newTestStore(t, emb, nil)
	l := Loc{Board: BoardOffice}
	mustSave(t, s, l, sampleEntry("fee-rule", "取费规矩", "按定额站规则计取费用", "按定额站规则计取费用，不下浮"))
	mustSave(t, s, l, sampleEntry("fee-rule-2", "取费规定", "按定额站规则计取的费用", "按定额站规则计取的费用，不下浮"))
	mustSave(t, s, l, sampleEntry("export-format", "导出格式", "交付用 pdf", "交付文件一律导出 pdf"))
	pairs, err := s.SimilarPairs(Filter{Board: BoardOffice}, 0.5, 3)
	if err != nil {
		t.Fatalf("SimilarPairs: %v", err)
	}
	if len(pairs) != 1 || pairs[0].Sim < 0.5 {
		t.Fatalf("应只连出取费两条（假向量按 token 袋，同题材相似）：%+v", pairs)
	}
	a, b := pairs[0].A.Name, pairs[0].B.Name
	if !((a == "fee-rule" && b == "fee-rule-2") || (a == "fee-rule-2" && b == "fee-rule")) {
		t.Errorf("连线端点不对：%+v", pairs[0])
	}
	if ps, _ := s.SimilarPairs(Filter{Board: BoardHuimeng}, 0.5, 3); len(ps) != 0 {
		t.Errorf("别的板块不应有连线：%+v", ps)
	}

	se := openSession(t, s, Scope{Board: BoardOffice})
	if tr := se.LastRecall(); !tr.At.IsZero() {
		t.Error("还没召回过时轨迹应为零值")
	}
	se.Recall(ctx, "取费怎么做")
	tr := se.LastRecall()
	if len(tr.Names) == 0 {
		t.Fatalf("召回后应有轨迹：%+v", tr)
	}
	if tr.Query != "取费怎么做" || tr.Candidates < len(tr.Names) || tr.At.IsZero() {
		t.Errorf("轨迹应记查询、候选数与时间：%+v", tr)
	}

	h := s.Health(ctx)
	if !h.EmbedConfigured || !h.EmbedAvailable || h.EmbedModel != "fake" || h.RerankConfigured || h.Indexed != 3 || h.Vectorized != 3 {
		t.Errorf("健康快照不对：%+v", h)
	}
}
