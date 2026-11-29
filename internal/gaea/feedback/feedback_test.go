package feedback

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

func openTest(t *testing.T) *Store {
	t.Helper()
	s, err := Open(filepath.Join(t.TempDir(), "feedback"))
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func sample(tool, errMsg, title string) Draft {
	return Draft{Title: title, Detail: "做竣工报告时 " + tool + " 报错，期望直接成功", Category: "tool-friction",
		Severity: "medium", Context: Context{Tool: tool, Error: errMsg, Board: "office"}}
}

func TestAddWritesOneFileAndLists(t *testing.T) {
	s := openTest(t)
	r, err := s.Add(sample("read_file", "offset 越界", "read_file 采样危险"))
	if err != nil || r.Merged {
		t.Fatalf("首次提交应新建: %+v %v", r, err)
	}
	if _, err := os.Stat(filepath.Join(s.Root(), r.Item.ID+".json")); err != nil {
		t.Fatalf("一条反馈应落一个文件: %v", err)
	}
	got := s.List()
	if len(got) != 1 || got[0].Status != StatusNew || got[0].Title != "read_file 采样危险" {
		t.Fatalf("列表不符: %+v", got)
	}
}

func TestListNeverNil(t *testing.T) {
	if got := openTest(t).List(); got == nil || len(got) != 0 {
		t.Fatalf("空库应返回非 nil 空切片: %#v", got)
	}
}

func TestAddValidation(t *testing.T) {
	s := openTest(t)
	cases := []struct {
		name string
		d    Draft
		want string
	}{
		{"空 title", Draft{Title: " ", Detail: "x"}, "title"},
		{"空 detail", Draft{Title: "x"}, "detail"},
		{"坏分类", Draft{Title: "x", Detail: "y", Category: "noise"}, "category"},
		{"坏严重度", Draft{Title: "x", Detail: "y", Severity: "critical"}, "severity"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := s.Add(tc.d)
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("应拒绝（含 %q）: %v", tc.want, err)
			}
		})
	}
	if got := s.List(); len(got) != 0 {
		t.Fatalf("被拒的调用不得入库: %+v", got)
	}
}

func TestSameSignatureMergesIntoExisting(t *testing.T) {
	s := openTest(t)
	first, _ := s.Add(sample("longdoc_build", "pass-1 导出失败：D:\\新工作\\黄甲\\a.docx 第 12 段", "目录两遍法报错"))
	// 换路径、换行号、大小写不同——仍是同一个错。
	second, err := s.Add(sample("longdoc_build", "pass-1 导出失败: D:/新工作/南岸/b.docx 第 34 段", "换个说法"))
	if err != nil {
		t.Fatal(err)
	}
	if !second.Merged || second.Item.ID != first.Item.ID || second.Item.Occurrences != 1 {
		t.Fatalf("同签名应并入首条并累计: %+v", second)
	}
	// 不同报错 → 另建一条。
	third, _ := s.Add(sample("longdoc_build", "TOC 回落", "另一个错"))
	if third.Merged {
		t.Fatal("不同报错不应并入")
	}
	if got := s.List(); len(got) != 2 || got[0].ID != first.Item.ID {
		t.Fatalf("应两条、出现多的在前: %+v", got)
	}
	// 没有工具 / 报错证据的不聚合。
	a, _ := s.Add(Draft{Title: "缺对照矩阵工具", Detail: "方案与报告对应关系靠手工拼", Category: "missing-capability"})
	b, _ := s.Add(Draft{Title: "缺对照矩阵工具", Detail: "方案与报告对应关系靠手工拼", Category: "missing-capability"})
	if b.Merged || b.Item.ID == a.Item.ID {
		t.Fatal("没有确定性证据不得自动合并")
	}
	// 已结的条目不再吸收新出现。
	if _, err := s.Update(first.Item.ID, Patch{Status: StatusFixed, Resolution: "abc123"}); err != nil {
		t.Fatal(err)
	}
	again, _ := s.Add(sample("longdoc_build", "pass-1 导出失败：别的路径 第 1 段", "又出现"))
	if again.Merged {
		t.Fatal("已修复的条目不应再吸收新出现")
	}
}

func TestSignatureNormalizes(t *testing.T) {
	if Signature("", "x") != "" || Signature("tool", "") != "" {
		t.Fatal("缺工具或缺报错应返回空签名")
	}
	a := Signature("Read_File", "第 3 行\n第二行不管")
	b := Signature("read_file", "第 12 行")
	if a == "" || a != b {
		t.Fatalf("归一后应相等: %q vs %q", a, b)
	}
}

func TestUpdateAndMerge(t *testing.T) {
	s := openTest(t)
	a, _ := s.Add(sample("bash", "超时 30s", "A"))
	b, _ := s.Add(Draft{Title: "B", Detail: "y", Category: "bug"})
	if _, err := s.Update("nope!!", Patch{Status: StatusFixed}); err == nil {
		t.Fatal("非法 ID 应报错")
	}
	if _, err := s.Update(a.Item.ID, Patch{Status: "done"}); err == nil {
		t.Fatal("未知状态应报错")
	}
	if _, err := s.Update(b.Item.ID, Patch{Status: StatusDuplicate}); err == nil {
		t.Fatal("duplicate 只能经 Merge 进入")
	}
	up, err := s.Update(a.Item.ID, Patch{Status: StatusFixed, Resolution: "879ebc8d"})
	if err != nil || up.Status != StatusFixed || up.Resolution != "879ebc8d" || up.Title != "A" {
		t.Fatalf("状态与去向应写上、其余不动: %+v %v", up, err)
	}
	// 并入：b → a（a 已修复，仅演示记账）。
	m, err := s.Merge(a.Item.ID, []string{b.Item.ID, b.Item.ID})
	if err != nil || m.Occurrences != 1 {
		t.Fatalf("出现次数应累加（重复 ID 只算一次）: %+v %v", m, err)
	}
	if got := s.List(); len(got) != 1 || got[0].ID != a.Item.ID {
		t.Fatalf("已并入的默认不列: %+v", got)
	}
	merged, err := s.Get(b.Item.ID)
	if err != nil || merged.Status != StatusDuplicate || merged.MergedInto != a.Item.ID {
		t.Fatalf("被并入者应指向目标: %+v %v", merged, err)
	}
	if _, err := s.Merge(b.Item.ID, []string{a.Item.ID}); err != nil {
		t.Fatalf("重复并入应幂等: %v", err)
	}
	if _, err := s.Merge("nope", []string{a.Item.ID}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("目标不存在应报 ErrNotFound: %v", err)
	}
	if err := s.Delete(a.Item.ID); err != nil {
		t.Fatal(err)
	}
	if err := s.Delete(a.Item.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("重复删除应报 ErrNotFound: %v", err)
	}
}

func TestSuggestions(t *testing.T) {
	s := openTest(t)
	x, _ := s.Add(Draft{Title: "长文生成输出污染级联", Detail: "write_file 落盘脏内容且回执仍报成功，重写长文档时混入重复行", Category: "bug"})
	y, _ := s.Add(Draft{Title: "长文生成输出污染级联（复现）", Detail: "write_file 落盘脏内容且回执仍报成功，重写长文档时混入镜像行", Category: "bug"})
	z, _ := s.Add(Draft{Title: "造价库导入缺地区列", Detail: "xlsx 第三列是定额地区，导入后丢了", Category: "bug"})
	pairs := s.Suggestions(0, 0)
	if len(pairs) != 1 || (pairs[0].A != x.Item.ID || pairs[0].B != y.Item.ID) || pairs[0].Score < 0.5 {
		t.Fatalf("应只挑出 x/y 这一对（z=%s 不应进）: %+v", z.Item.ID, pairs)
	}
	// 结掉的条目不再参与。
	if _, err := s.Update(y.Item.ID, Patch{Status: StatusWontfix}); err != nil {
		t.Fatal(err)
	}
	if got := s.Suggestions(0, 0); got == nil || len(got) != 0 {
		t.Fatalf("已结的不应再进建议，且恒非 nil: %#v", got)
	}
}

func TestBatchRegistersAndRenders(t *testing.T) {
	s := openTest(t)
	a, _ := s.Add(sample("longdoc_build", "pass-1 导出失败", "目录两遍法报错"))
	b, _ := s.Add(Draft{Title: "缺对照矩阵工具", Detail: "方案 | 报告\n对应关系靠手工拼", Category: "missing-capability", Severity: "high",
		Context: Context{SessionID: "sess-1", Workspace: `D:\新工作\黄甲`, Model: "glm-5.4", AppVersion: "4.544.0", Source: ContextSourceProgram}})
	if _, err := s.Batch(nil); err == nil {
		t.Fatal("空列表应报错")
	}
	bat, err := s.Batch([]string{a.Item.ID, b.Item.ID, a.Item.ID})
	if err != nil {
		t.Fatal(err)
	}
	if bat.Count != 2 || !strings.HasPrefix(bat.ID, BatchPrefix+Now().Format("20060102")+"-01") {
		t.Fatalf("批次号与计数不符: %+v", bat)
	}
	for _, want := range []string{bat.ID, a.Item.ID, b.Item.ID, "不自动注入", "sess-1", `D:\新工作\黄甲`, "glm-5.4", "4.544.0", "`longdoc_build`", "pass-1 导出失败", "缺能力", "修复提交"} {
		if !strings.Contains(bat.Markdown, want) {
			t.Fatalf("批次文档应含 %q:\n%s", want, bat.Markdown)
		}
	}
	if strings.Contains(bat.Markdown, "方案 | 报告 |") {
		t.Fatal("单元格里的竖线应被转义")
	}
	got := s.List()
	if got[0].Batch != bat.ID || got[1].Batch != bat.ID {
		t.Fatalf("条目应记下批次号: %+v", got)
	}
	// 第二批当日序号递增。
	c, _ := s.Add(Draft{Title: "C", Detail: "z"})
	bat2, err := s.Batch([]string{c.Item.ID})
	if err != nil || !strings.HasSuffix(bat2.ID, "-02") {
		t.Fatalf("当日第二批应为 -02: %+v %v", bat2, err)
	}
	// 已并入的不能进批次。
	if _, err := s.Merge(a.Item.ID, []string{b.Item.ID}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Batch([]string{b.Item.ID}); err == nil {
		t.Fatal("已并入的条目不能进批次")
	}
}

func TestLegacyImportIsOnceAndKeepsIDs(t *testing.T) {
	s := openTest(t)
	userDir := t.TempDir()
	legacy := filepath.Join(userDir, LegacyFile)
	lines := `{"id":"fb1795831225147660000-1","board":"office","category":"tool-friction","severity":"medium","title":"目录两遍法报错","detail":"pass-1 导出失败","createdAt":"2026-11-28T10:00:25+08:00"}` + "\n" +
		`{"id":"fb1795833433102826700-2","board":"chat","category":"bug","severity":"high","title":"输出污染级联","detail":"脏内容","createdAt":"2026-11-28T10:37:13+08:00"}` + "\r\n" +
		"{broken json\n" +
		`{"id":"../evil","title":"x"}` + "\n"
	if err := os.WriteFile(legacy, []byte(lines), 0o644); err != nil {
		t.Fatal(err)
	}
	n, err := s.ImportLegacy(legacy)
	if err != nil || n != 2 {
		t.Fatalf("应导入 2 条（坏行、CRLF 与非法 ID 都处理对）: %d %v", n, err)
	}
	got := s.List()
	if len(got) != 2 || got[0].ID != "fb1795833433102826700-2" || got[0].Origin != "legacy" || got[0].Context.Source != ContextSourceModel {
		t.Fatalf("导入结果不符（新的在前、来路 legacy、上下文自报）: %+v", got)
	}
	if got[0].CreatedAt != "2026-11-28T02:37:13Z" {
		t.Fatalf("时间应归一 UTC: %s", got[0].CreatedAt)
	}
	if _, err := os.Stat(legacy); err != nil {
		t.Fatal("旧库应原样留着")
	}
	// 用户删掉一条后再开库：不复活。
	if err := s.Delete(got[1].ID); err != nil {
		t.Fatal(err)
	}
	if n, _ := s.ImportLegacy(legacy); n != 0 {
		t.Fatalf("有标记后不应再导: %d", n)
	}
	if got := s.List(); len(got) != 1 {
		t.Fatalf("删掉的旧条目不应复活: %+v", got)
	}
	// 旧库不存在：零动作、不落标记。
	s2 := openTest(t)
	if n, err := s2.ImportLegacy(filepath.Join(t.TempDir(), "nope.jsonl")); n != 0 || err != nil {
		t.Fatalf("旧库不存在应零动作: %d %v", n, err)
	}
	if _, err := os.Stat(filepath.Join(s2.Root(), legacyMarker)); !os.IsNotExist(err) {
		t.Fatal("旧库不存在不应落标记")
	}
}

func TestCorruptFileIsSkippedNotFatal(t *testing.T) {
	s := openTest(t)
	r, _ := s.Add(sample("bash", "超时", "好条目"))
	if err := os.WriteFile(filepath.Join(s.Root(), "fb-bad-1.json"), []byte("{not json"), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := s.List(); len(got) != 1 || got[0].ID != r.Item.ID {
		t.Fatalf("坏文件应跳过: %+v", got)
	}
}

func TestConcurrentAdds(t *testing.T) {
	s := openTest(t)
	var wg sync.WaitGroup
	for i := 0; i < 24; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			_, err := s.Add(Draft{Title: "t", Detail: "d", Category: "other", Context: Context{Tool: "bash", Error: "e" + strings.Repeat("x", i+1)}})
			if err != nil {
				t.Error(err)
			}
		}(i)
	}
	wg.Wait()
	if got := s.List(); len(got) != 24 {
		t.Fatalf("并发提交不得丢: %d", len(got))
	}
}

func TestNowSeamAndIDUnique(t *testing.T) {
	old := Now
	defer func() { Now = old }()
	base := time.Date(2026, 11, 29, 12, 0, 0, 0, time.UTC)
	Now = func() time.Time { return base }
	ids := map[string]bool{}
	for i := 0; i < 50; i++ {
		id := NewID()
		if ids[id] {
			t.Fatalf("ID 重复: %s", id)
		}
		ids[id] = true
		if !validID(id) {
			t.Fatalf("ID 形态应合法: %s", id)
		}
	}
	if !validID("fb1-2") || validID("../x") || validID("_x") || validID("") {
		t.Fatal("validID 判定不符")
	}
}
