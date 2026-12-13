// anchor_test.go — 文学工具书锚与执行纪律的临时目录回归（2026-12-13 审查补）：
//
//   - 多书书库下不指定 book 的写入被拒（此前落进书库根自己的 章节/，成为散章）；
//   - book 指向不存在的目录被拒且不凭空建目录（此前书名打错会建出一棵新书骨架）；
//   - 相对书名带 .. 被拒；绝对路径照旧直通；旧式单书工作区（根本身是书）照旧可写；
//   - CachePaths 按本次调用参数解书锚，不读上一次执行留下的包级状态；
//   - 并发执行不串书（bookOverride 包级状态的竞态）；
//   - timeline_append 读失败即中止、不动原文件；工具 panic 兜成错误回执。
package wenxues

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
)

func toolByName(t *testing.T, name string) *wenxueTool {
	t.Helper()
	for _, tl := range WenxueExtraTools() {
		if tl.Name() == name {
			return tl.(*wenxueTool)
		}
	}
	t.Fatalf("未找到工具 %s", name)
	return nil
}

func putFile(t *testing.T, path, body string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestWriteAnchorCheck(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot("") })

	putFile(t, filepath.Join(root, "书A", "章节", "1 起.md"), "# 起\n\n正文一字。")
	putFile(t, filepath.Join(root, "书B", "章节", "1 甲.md"), "# 甲\n\n正文甲字。")
	putFile(t, filepath.Join(root, "书B", "章节", "2 乙.md"), "# 乙\n\n正文乙字。")
	appendLine := func(args string) (string, error) {
		return toolByName(t, "wenxue_timeline_append").Execute(t.Context(), json.RawMessage(args))
	}

	// 没给 book：多书书库拒；书库根下不长出任何目录
	out, err := appendLine(`{"text":"事件一","chapter":1}`)
	if err == nil || !strings.Contains(err.Error(), "必须指定 book") {
		t.Fatalf("多书书库下不带 book 的写入应被拒，得 out=%q err=%v", out, err)
	}
	for _, leaked := range []string{"时间线", "章节", "角色", "定稿"} {
		if _, serr := os.Stat(filepath.Join(root, leaked)); serr == nil {
			t.Fatalf("被拒的写入不应在书库根下建出 %s", leaked)
		}
	}
	if !strings.Contains(err.Error(), "书A") || !strings.Contains(err.Error(), "书B") {
		t.Fatalf("回执应列出现有的书: %v", err)
	}

	// 指定书：落在该书目录
	if out, err = appendLine(`{"text":"事件一","chapter":1,"book":"书A"}`); err != nil {
		t.Fatalf("指定 book 的写入: %v", err)
	}
	body, rerr := os.ReadFile(filepath.Join(root, "书A", "时间线", "时间线.md"))
	if rerr != nil || !strings.Contains(string(body), "第1章 · 事件一") {
		t.Fatalf("时间线应写进 书A: %v %q", rerr, body)
	}
	if _, serr := os.Stat(filepath.Join(root, "书B", "时间线")); serr == nil {
		t.Fatal("书B 不应被写入")
	}

	// book 打错（目录不存在）：拒，且不凭空建目录
	if _, err = appendLine(`{"text":"事件二","chapter":2,"book":"书X"}`); err == nil || !strings.Contains(err.Error(), "目录不存在") {
		t.Fatalf("不存在的 book 应被拒: %v", err)
	}
	if _, serr := os.Stat(filepath.Join(root, "书X")); serr == nil {
		t.Fatal("写错书名不应凭空建出目录")
	}

	// 相对书名带 ..：拒
	outside := filepath.Join(root, "..", "outside-book")
	putFile(t, filepath.Join(outside, "章节", "1 x.md"), "# x\n\n正文。")
	t.Cleanup(func() { _ = os.RemoveAll(outside) })
	if _, err = appendLine(`{"text":"越界","chapter":1,"book":"../outside-book"}`); err == nil || !strings.Contains(err.Error(), "不得越出书库根") {
		t.Fatalf("相对书名带 .. 应被拒: %v", err)
	}
	// 同一个目录给绝对路径：显式意图，照旧放行
	if _, err = appendLine(`{"text":"越界","chapter":1,"book":` + mustJSON(outside) + `}`); err != nil {
		t.Fatalf("绝对路径的书应放行: %v", err)
	}

	// 旧式单书工作区（根本身就是一本书）：不带 book 照旧可写
	single := t.TempDir()
	SetWorkRoot(single)
	putFile(t, filepath.Join(single, "章节", "1 起.md"), "# 起\n\n正文。")
	if _, err = appendLine(`{"text":"单书事件","chapter":1}`); err != nil {
		t.Fatalf("单书工作区不带 book 的写入应放行: %v", err)
	}
	if _, serr := os.Stat(filepath.Join(single, "时间线", "时间线.md")); serr != nil {
		t.Fatalf("单书工作区应写进根目录: %v", serr)
	}
}

func TestCachePathsUsesOwnArgs(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot("") })
	tool := toolByName(t, "wenxue_timeline_append")

	// 先执行一次 book=书A 的调用，让包级状态里留着书A
	if _, err := tool.Execute(t.Context(), json.RawMessage(`{"text":"事件","chapter":1,"book":"书A"}`)); err == nil {
		t.Fatal("书A 目录不存在，本次执行应被拒（不影响下面的断言）")
	}
	got := tool.CachePaths(json.RawMessage(`{"text":"事件","chapter":1,"book":"书B"}`))
	if len(got) != 1 || filepath.Clean(got[0]) != filepath.Join(root, "书B") {
		t.Fatalf("CachePaths 应按本次参数解书锚，得 %v", got)
	}
	got = tool.CachePaths(json.RawMessage(`{"text":"事件","chapter":1}`))
	if len(got) != 1 || filepath.Clean(got[0]) != filepath.Clean(root) {
		t.Fatalf("不带 book 时 CachePaths 应是书库根，得 %v", got)
	}
	// 执行结束后包级书锚已清空（不串到下一次）
	if bookOverride != "" {
		t.Fatalf("执行后 bookOverride 应清空，得 %q", bookOverride)
	}
}

func TestConcurrentExecuteDoesNotCrossBooks(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot("") })
	for _, b := range []string{"书A", "书B"} {
		putFile(t, filepath.Join(root, b, "章节", "1 一.md"), "# 一\n\n正文。")
	}
	putFile(t, filepath.Join(root, "书B", "章节", "2 二.md"), "# 二\n\n正文。")

	tool := toolByName(t, "wenxue_chapter_list")
	const rounds = 40
	var wg sync.WaitGroup
	var mu sync.Mutex
	crossed := 0
	for i := 0; i < rounds; i++ {
		for book, want := range map[string]int{"书A": 1, "书B": 2} {
			wg.Add(1)
			go func(book string, want int) {
				defer wg.Done()
				out, err := tool.Execute(t.Context(), json.RawMessage(`{"book":`+mustJSON(book)+`}`))
				if err != nil {
					mu.Lock()
					crossed++
					mu.Unlock()
					return
				}
				var doc struct {
					Count int `json:"count"`
				}
				_ = json.Unmarshal([]byte(out), &doc)
				if doc.Count != want {
					mu.Lock()
					crossed++
					mu.Unlock()
				}
			}(book, want)
		}
	}
	wg.Wait()
	if crossed != 0 {
		t.Fatalf("并发执行串书/出错 %d 次", crossed)
	}
}

func TestTimelineAppendAbortsWhenUnreadable(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot("") })
	putFile(t, filepath.Join(root, "章节", "1 一.md"), "# 一\n\n正文。") // 根本身是一本书（旧式单书工作区）
	tool := toolByName(t, "wenxue_timeline_append")

	// 正常追加两次：按章序落盘
	for _, args := range []string{`{"text":"后发生","chapter":5}`, `{"text":"先发生","chapter":2}`} {
		if _, err := tool.Execute(t.Context(), json.RawMessage(args)); err != nil {
			t.Fatalf("追加: %v", err)
		}
	}
	body, err := os.ReadFile(filepath.Join(root, "时间线", "时间线.md"))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Index(string(body), "第2章") > strings.Index(string(body), "第5章") {
		t.Fatalf("时间线应按章序: %q", body)
	}
	if entries, _ := os.ReadDir(filepath.Join(root, "时间线")); len(entries) != 1 {
		t.Fatalf("原子写不应留临时文件: %d 项", len(entries))
	}

	// 现有内容读不出来（这里用同名目录模拟）：中止并说明原文件未动
	locked := filepath.Join(root, "时间线", "锁住.md")
	if err := os.MkdirAll(locked, 0o755); err != nil {
		t.Fatal(err)
	}
	_, err = tool.Execute(t.Context(), json.RawMessage(`{"text":"不该落盘","chapter":9,"file":"时间线/锁住.md"}`))
	if err == nil || !strings.Contains(err.Error(), "读取失败") || !strings.Contains(err.Error(), "原文件未动") {
		t.Fatalf("读失败应中止，得 err=%v", err)
	}
	if info, serr := os.Stat(locked); serr != nil || !info.IsDir() {
		t.Fatalf("原目标不应被动: %v", serr)
	}
}

func TestExecuteRecoversPanic(t *testing.T) {
	boom := &wenxueTool{name: "wenxue_boom", readOnly: true, run: func(json.RawMessage) (string, error) {
		var m map[string]int
		m["x"] = 1 // 往 nil map 写：panic
		return "", nil
	}}
	out, err := boom.Execute(t.Context(), json.RawMessage(`{}`))
	if err == nil || !strings.Contains(err.Error(), "工具内部异常") || out != "" {
		t.Fatalf("panic 应兜成错误回执，得 out=%q err=%v", out, err)
	}
	if bookOverride != "" {
		t.Fatal("panic 之后包级书锚也应清空")
	}
}

func mustJSON(s string) string {
	b, _ := json.Marshal(s)
	return string(b)
}
