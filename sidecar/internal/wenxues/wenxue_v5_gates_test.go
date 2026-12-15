package wenxues

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// V5 门禁增强回归（2026-12-15 日本之家报告：max_hanzi 上限、dry_run 落盘前看数、
// 覆盖自动归档、style_report ngram 模式、briefing workFiles）。

func TestWenxueHanziGateMinMax(t *testing.T) {
	if err := wenxueHanziGate("t", "一二三四五", 3, 0); err != nil {
		t.Fatalf("min pass: %v", err)
	}
	if err := wenxueHanziGate("t", "一二三", 5, 0); err == nil {
		t.Fatal("below min must fail")
	}
	if err := wenxueHanziGate("t", strings.Repeat("字", 10), 0, 5); err == nil {
		t.Fatal("above max must fail")
	}
	if err := wenxueHanziGate("t", strings.Repeat("字", 5), 3, 8); err != nil {
		t.Fatalf("within band must pass: %v", err)
	}
	if err := wenxueHanziGate("t", "任意", 0, 0); err != nil {
		t.Fatalf("no gates must pass: %v", err)
	}
}

func TestWenxueArchiveOverwritten(t *testing.T) {
	root := t.TempDir()
	rel := "章节/01-测试.md"
	abs := filepath.Join(root, filepath.FromSlash(rel))
	if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(abs, []byte("# 旧稿\n\n旧内容"), 0o644); err != nil {
		t.Fatal(err)
	}
	got := wenxueArchiveOverwritten(root, rel)
	if got == "" {
		t.Fatal("archive path empty")
	}
	if !strings.Contains(got, ".gaea/archives/chapters/") {
		t.Fatalf("archive not in archives dir: %s", got)
	}
	b, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(got)))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(b), "旧内容") {
		t.Fatalf("archive content mismatch: %s", string(b))
	}
}

func chapterWriteArgs(t *testing.T, extra map[string]any) json.RawMessage {
	m := map[string]any{
		"book":    "测试书",
		"number":  1,
		"title":   "测试",
		"content": "# 测试\n\n" + strings.Repeat("这是一段足够长的测试正文。", 30),
	}
	for k, v := range extra {
		m[k] = v
	}
	b, err := json.Marshal(m)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func TestWenxueChapterWriteDryRunAndArchive(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	defer SetWorkRoot("")
	// 书骨架先在（生产：面板新建书链先落骨架；锚检查拒不存在书目录防错名建幻影）
	if err := os.MkdirAll(filepath.Join(root, "测试书"), 0o755); err != nil {
		t.Fatal(err)
	}
	tool := wenxueChapterWriteTool()

	// dry_run：不落盘（锚检查先行：多书书库必须带 book——与生产语义一致）
	out, err := tool.Execute(t.Context(), chapterWriteArgs(t, map[string]any{"dry_run": true, "min_hanzi": 10}))
	if err != nil {
		t.Fatalf("dry_run: %v", err)
	}
	if !strings.Contains(out, `"dryRun":true`) || !strings.Contains(out, `"existed":false`) {
		t.Fatalf("dry_run receipt unexpected: %s", out)
	}
	if _, err := os.Stat(filepath.Join(root, "测试书", "章节")); !os.IsNotExist(err) {
		t.Fatalf("dry_run must not create chapters dir")
	}

	// 正式写 → 覆盖（旧稿归档到书工作区 .gaea/archives/chapters/）
	if _, err := tool.Execute(t.Context(), chapterWriteArgs(t, nil)); err != nil {
		t.Fatalf("write: %v", err)
	}
	out2, err := tool.Execute(t.Context(), chapterWriteArgs(t, map[string]any{"overwrite": true, "content": "# 测试\n\n" + strings.Repeat("这是改写后的第二版正文。", 30)}))
	if err != nil {
		t.Fatalf("overwrite: %v", err)
	}
	if !strings.Contains(out2, "archivedPrevious") {
		t.Fatalf("overwrite receipt missing archivedPrevious: %s", out2)
	}
	arc, rerr := os.ReadFile(filepath.Join(root, "测试书", ".gaea", "archives", "chapters"))
	if rerr == nil {
		t.Fatalf("archive path is a dir?")
	}
	entries, _ := os.ReadDir(filepath.Join(root, "测试书", ".gaea", "archives", "chapters"))
	if len(entries) != 1 {
		t.Fatalf("archive entries=%d", len(entries))
	}

	// max_hanzi 超上限拒写
	out3, err := tool.Execute(t.Context(), chapterWriteArgs(t, map[string]any{"number": 2, "overwrite": true, "max_hanzi": 5}))
	if err == nil {
		t.Fatalf("over-max write must fail: %s", out3)
	}
	if !strings.Contains(err.Error(), "上限") {
		t.Fatalf("max gate message unexpected: %v", err)
	}

	// dry_run×已存在章：不吃存在性拦截，带 needOverwrite（多代理报告 A）
	out4, err := tool.Execute(t.Context(), chapterWriteArgs(t, map[string]any{"dry_run": true, "number": 1, "title": "测试"}))
	if err != nil {
		t.Fatalf("dry_run on existing must not be blocked: %v", err)
	}
	if !strings.Contains(out4, `"existed":true`) || !strings.Contains(out4, "needOverwrite") {
		t.Fatalf("dry_run existed receipt unexpected: %s", out4)
	}

	// target_hanzi 软带：回执带差值不拒写（多代理报告 B）
	out5, err := tool.Execute(t.Context(), chapterWriteArgs(t, map[string]any{"dry_run": true, "number": 3, "title": "软带", "target_hanzi": 99999}))
	if err != nil {
		t.Fatalf("target soft band: %v", err)
	}
	if !strings.Contains(out5, "hanziTarget") || !strings.Contains(out5, "差") {
		t.Fatalf("target band receipt unexpected: %s", out5)
	}

	// writeback_off：回执无 writeback 段（多代理报告 C）
	out6, err := tool.Execute(t.Context(), chapterWriteArgs(t, map[string]any{"overwrite": true, "writeback_off": true}))
	if err != nil {
		t.Fatalf("writeback_off write: %v", err)
	}
	if strings.Contains(out6, "writeback") {
		t.Fatalf("writeback_off receipt still has writeback: %s", out6)
	}
	_ = arc
}

func TestWenxueNgramReport(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	defer SetWorkRoot("")
	dir := filepath.Join(root, "章节")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	// 同一 4-gram 出现 5 次 + 同句首「妈妈说」×3
	var b strings.Builder
	b.WriteString("# 测试\n\n")
	for i := 0; i < 5; i++ {
		b.WriteString("他推开那扇破门走进屋里。")
	}
	for i := 0; i < 3; i++ {
		b.WriteString("妈妈说她不想再提这件事了。")
	}
	if err := os.WriteFile(filepath.Join(dir, "01-测试.md"), []byte(b.String()), 0o644); err != nil {
		t.Fatal(err)
	}
	chapters := wenxueListChapters(root)
	if len(chapters) != 1 {
		t.Fatalf("chapters=%d", len(chapters))
	}
	out, err := wenxueNgramReport(root, chapters, func(c wenxueChapterMeta) bool { return true }, 10, 3, 1)
	if err != nil {
		t.Fatalf("ngram: %v", err)
	}
	if !strings.Contains(out, `"fourGrams"`) || !strings.Contains(out, `"sentenceHeads"`) || !strings.Contains(out, `"sentenceTails"`) {
		t.Fatalf("ngram receipt missing fields: %s", out)
	}
	if !strings.Contains(out, "妈妈说") || !strings.Contains(out, "他推开那扇破门") {
		t.Fatalf("ngram receipt missing expected heads/grams: %s", out)
	}
}

func TestWenxueBriefingWorkFiles(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	defer SetWorkRoot("")
	workDir := filepath.Join(root, ".gaea", "work", "大修")
	if err := os.MkdirAll(workDir, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(workDir, "口径.md"), []byte("# 口径"), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := wenxueBriefingTool()
	out, err := tool.Execute(t.Context(), nil)
	if err != nil {
		t.Fatalf("briefing: %v", err)
	}
	if !strings.Contains(out, "workFiles") || !strings.Contains(out, "口径.md") {
		t.Fatalf("briefing missing workFiles: %s", out)
	}
}

// 第四批回归（2026-12-15《日本之家》大修第 6–9 章续批软件反馈）：
// W-02 content_path/wenxue_count、R-01 prevTail=0、W-06 path/number 一致性、
// W-04 口径改名、W-05 观测键改名+didWriteback、W-07 book/root/absPath 回显、
// T-01 task_kind=rewrite、R-03 干跑接口预览、Q-02 复写豁免、截读统计按全文。
func TestWenxueFourthBatchReceipts(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	defer SetWorkRoot("")
	bookDir := filepath.Join(root, "测试书")
	if err := os.MkdirAll(bookDir, 0o755); err != nil {
		t.Fatal(err)
	}
	writeTool := wenxueChapterWriteTool()
	readTool := wenxueChapterReadTool()
	countTool := wenxueCountTool()
	body := strings.Repeat("这是足够长的测试正文字符串。", 40) // ~240 汉字

	// W-02a content_path：草稿文件直写（.gaea/work 相对书根），免整篇内联
	draftDir := filepath.Join(bookDir, ".gaea", "work", "大修")
	if err := os.MkdirAll(draftDir, 0o755); err != nil {
		t.Fatal(err)
	}
	draftRel := ".gaea/work/大修/_ch1_v5.md"
	draftBody := "# 第一章\n\n" + body
	if err := os.WriteFile(filepath.Join(bookDir, filepath.FromSlash(draftRel)), []byte(draftBody), 0o644); err != nil {
		t.Fatal(err)
	}
	args, _ := json.Marshal(map[string]any{"book": "测试书", "number": 1, "title": "第一章", "content_path": draftRel, "task_kind": "rewrite"})
	out, err := writeTool.Execute(t.Context(), args)
	if err != nil {
		t.Fatalf("content_path write: %v", err)
	}
	if !strings.Contains(out, `"book":"测试书"`) || !strings.Contains(out, `"root":`) {
		t.Fatalf("receipt missing book/root anchor: %s", out)
	}
	if !strings.Contains(out, `"absPath":`) || !strings.Contains(out, `"taskKind":"rewrite"`) {
		t.Fatalf("receipt missing absPath/taskKind: %s", out)
	}
	if !strings.Contains(out, "nonSpaceChars") || !strings.Contains(out, "prevHanzi") || strings.Contains(out, `"prevWords":`) {
		t.Fatalf("receipt renames incomplete (want nonSpaceChars/prevHanzi, no prevWords): %s", out)
	}
	ondisk, rerr := func() ([]byte, error) {
		// 落盘文件名从回执 saved.path 取（命名风格不硬编码）
		var rcpt struct {
			Saved struct {
				Path string `json:"path"`
			} `json:"saved"`
		}
		if err := json.Unmarshal([]byte(out), &rcpt); err != nil {
			return nil, err
		}
		return os.ReadFile(filepath.Join(bookDir, filepath.FromSlash(rcpt.Saved.Path)))
	}()
	if rerr != nil || string(ondisk) != draftBody {
		t.Fatalf("content_path write content mismatch (err=%v)", rerr)
	}

	// content 与 content_path 同时传 → 拒
	args2, _ := json.Marshal(map[string]any{"book": "测试书", "number": 2, "title": "二", "content": body, "content_path": draftRel, "overwrite": true})
	if _, err := writeTool.Execute(t.Context(), args2); err == nil || !strings.Contains(err.Error(), "二选一") {
		t.Fatalf("content+content_path must be rejected: %v", err)
	}

	// W-06：number 与 path 章号不一致 → 拒（干跑同样拒）
	args3, _ := json.Marshal(map[string]any{"book": "测试书", "number": 14, "path": "章节/01-第一章.md", "content": body, "overwrite": true, "dry_run": true})
	if _, err := writeTool.Execute(t.Context(), args3); err == nil || !strings.Contains(err.Error(), "不一致") {
		t.Fatalf("number≠path must be rejected: %v", err)
	}

	// T-01：task_kind=rewrite 时 writeback 降级为 note、账本记 taskKind
	if err := os.MkdirAll(filepath.Join(bookDir, ".gaea", "stats"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(bookDir, ".gaea", "stats", "enable"), nil, 0o644); err != nil {
		t.Fatal(err)
	}
	args4, _ := json.Marshal(map[string]any{"book": "测试书", "number": 2, "title": "第二章", "content": "# 第二章\n\n" + body, "task_kind": "rewrite"})
	out2, err := writeTool.Execute(t.Context(), args4)
	if err != nil {
		t.Fatalf("ch2 rewrite write: %v", err)
	}
	if !strings.Contains(out2, `"didWriteback":false`) || !strings.Contains(out2, "timelineObserved") || strings.Contains(out2, `"timeline":"`) {
		t.Fatalf("writeback view keys not renamed (W-05): %s", out2)
	}
	if !strings.Contains(out2, "已降级") {
		t.Fatalf("task_kind=rewrite must downgrade writeback hint: %s", out2)
	}
	flines, ferr := os.ReadFile(filepath.Join(bookDir, ".gaea", "stats", "wenxue-funnel.jsonl"))
	if ferr != nil || !strings.Contains(string(flines), `"taskKind":"rewrite"`) {
		t.Fatalf("funnel missing taskKind: err=%v body=%s", ferr, flines)
	}

	// R-03：干跑带相邻章接口预览——ch3 干跑看 prevTail（前有 ch1/ch2）；
	// ch3 正式落盘后对 ch2 干跑看 nextHead（后有 ch3）。
	args5, _ := json.Marshal(map[string]any{"book": "测试书", "number": 3, "title": "第三章", "content": "# 第三章\n\n" + body, "dry_run": true})
	out3, err := writeTool.Execute(t.Context(), args5)
	if err != nil {
		t.Fatalf("dry_run ch3: %v", err)
	}
	if !strings.Contains(out3, "prevTail") {
		t.Fatalf("dry_run missing prevTail preview (R-03): %s", out3)
	}
	args5b, _ := json.Marshal(map[string]any{"book": "测试书", "number": 3, "title": "第三章", "content": "# 第三章\n\n" + body})
	if _, err := writeTool.Execute(t.Context(), args5b); err != nil {
		t.Fatalf("write ch3: %v", err)
	}
	args5c, _ := json.Marshal(map[string]any{"book": "测试书", "number": 2, "title": "第二章", "content": "# 第二章\n\n" + body, "dry_run": true, "overwrite": true})
	out3b, err := writeTool.Execute(t.Context(), args5c)
	if err != nil {
		t.Fatalf("dry_run ch2: %v", err)
	}
	if !strings.Contains(out3b, "nextHead") || !strings.Contains(out3b, "prevTail") {
		t.Fatalf("dry_run ch2 missing neighbor previews (R-03): %s", out3b)
	}

	// R-01：prevTail=0 明确不附；不传 → 缺省 200 附上一章尾
	args6, _ := json.Marshal(map[string]any{"book": "测试书", "number": 2, "prevTail": 0})
	out4, err := readTool.Execute(t.Context(), args6)
	if err != nil {
		t.Fatalf("read ch2 prevTail=0: %v", err)
	}
	if strings.Contains(out4, `"prevTail":{`) {
		t.Fatalf("prevTail=0 must not attach prev chapter (R-01): %s", out4)
	}
	args7, _ := json.Marshal(map[string]any{"book": "测试书", "number": 2})
	out5, err := readTool.Execute(t.Context(), args7)
	if err != nil {
		t.Fatalf("read ch2 default: %v", err)
	}
	if !strings.Contains(out5, `"prevTail":{`) {
		t.Fatalf("default prevTail missing: %s", out5)
	}

	// 截读统计按全文（第三批 E 口径修正）：max_chars=10 截展示面，hanzi 仍全文
	args8, _ := json.Marshal(map[string]any{"book": "测试书", "number": 2, "max_chars": 10})
	out6, err := readTool.Execute(t.Context(), args8)
	if err != nil {
		t.Fatalf("read ch2 truncated: %v", err)
	}
	if !strings.Contains(out6, `"truncated":true`) || !strings.Contains(out6, `"hanzi":523`) {
		// 截读（max_chars=10）只截展示面，hanzi 统计必须仍是全文数（≈523）
		t.Fatalf("truncated read must count full text: %s", out6)
	}

	// W-02b wenxue_count：content 模式带门禁线；path 模式读草稿
	args9, _ := json.Marshal(map[string]any{"book": "测试书", "content": body, "min_hanzi": 100, "target_hanzi": 99999})
	out7, err := countTool.Execute(t.Context(), args9)
	if err != nil {
		t.Fatalf("count content: %v", err)
	}
	if !strings.Contains(out7, "hanziGate") || !strings.Contains(out7, "hanziTarget") || !strings.Contains(out7, "达标") {
		t.Fatalf("count content receipt unexpected: %s", out7)
	}
	args10, _ := json.Marshal(map[string]any{"book": "测试书", "path": draftRel})
	out8, err := countTool.Execute(t.Context(), args10)
	if err != nil {
		t.Fatalf("count path: %v", err)
	}
	if !strings.Contains(out8, "hanzi") || !strings.Contains(out8, draftRel) {
		t.Fatalf("count path receipt unexpected: %s", out8)
	}

	// W-06 正式写同样拒绝（非干跑）
	args11, _ := json.Marshal(map[string]any{"book": "测试书", "number": 9, "path": "章节/02-第二章.md", "content": body, "overwrite": true})
	if _, err := writeTool.Execute(t.Context(), args11); err == nil || !strings.Contains(err.Error(), "不一致") {
		t.Fatalf("formal write number≠path must be rejected: %v", err)
	}
}

// Q-02：书籍信息.md「复写豁免：」行 → 命中规定词组的 4-gram 不进清单且回执
// copyExempt 透明可见。
func TestWenxueCopyExempt(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	defer SetWorkRoot("")
	dir := filepath.Join(root, "章节")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	var b strings.Builder
	b.WriteString("# 测试\n\n")
	tails := []string{"走进屋里。", "坐了下来。", "看向他。", "叹了口气。", "关上了门。", "退了出去。"}
	for _, tail := range tails {
		b.WriteString("他推开那扇破门" + tail)
	}
	if err := os.WriteFile(filepath.Join(dir, "01-测试.md"), []byte(b.String()), 0o644); err != nil {
		t.Fatal(err)
	}
	chapters := wenxueListChapters(root)
	base, err := wenxueNgramReport(root, chapters, func(c wenxueChapterMeta) bool { return true }, 10, 3, 1)
	if err != nil {
		t.Fatalf("ngram without exempt: %v", err)
	}
	// 基线：规定词组的滑窗 gram（×6）在列——断言精确到 "text" 字段，避开样例句正文
	if !strings.Contains(base, `"text":"那扇破门"`) {
		t.Fatalf("baseline must flag the repeated gram: %s", base)
	}
	if err := os.WriteFile(filepath.Join(root, "书籍信息.md"), []byte("# 书籍信息\n\n- 复写豁免：他推开那扇、规定称谓甲\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	after, err := wenxueNgramReport(root, chapters, func(c wenxueChapterMeta) bool { return true }, 10, 3, 1)
	if err != nil {
		t.Fatalf("ngram with exempt: %v", err)
	}
	if strings.Contains(after, `"text":"那扇破门"`) || strings.Contains(after, `"text":"开那扇破"`) || strings.Contains(after, `"text":"他推开那扇"`) {
		t.Fatalf("exempted gram windows must be filtered: %s", after)
	}
	if !strings.Contains(after, "copyExempt") || !strings.Contains(after, "他推开那扇") {
		t.Fatalf("exempt receipt must list exemptions: %s", after)
	}
}

// 第五批回归（欠账清账 2026-12-15）：D-patch 增量接口 / B3 chapter_brief /
// E3 briefing 注入校验 / C1 禁表+锚清单+sentence 模式 / D1 孤儿卡 / D2 角色卡
// 滞后 / R-02 head_chars+summary_only。
func TestWenxueFifthBatchDebt(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	defer SetWorkRoot("")
	bookDir := filepath.Join(root, "测试书")
	for _, d := range []string{"章节", "角色", "时间线"} {
		if err := os.MkdirAll(filepath.Join(bookDir, d), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	ch1 := "# 开篇\n\n雨停了。风起了。他走了。灯灭了。他推开那扇破门走进屋里。突然下起了雨。"
	ch2 := "# 发展\n\n第2章：甲进城的场景铺开。甲在城门口停了一停，又往前走。"
	ch3 := "# 转折\n\n夜半的钟声敲了三下，屋里的人都听见了。"
	mustWrite := func(rel, body string) {
		if err := os.WriteFile(filepath.Join(bookDir, filepath.FromSlash(rel)), []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	mustWrite("章节/01-开篇.md", ch1)
	mustWrite("章节/02-发展.md", ch2)
	mustWrite("章节/03-转折.md", ch3)
	mustWrite("角色/甲.md", "# 甲\n\n## 设定\n\n城门守吏。\n\n## 当前状态\n\n第1章：出场，守城门。\n")
	mustWrite("角色/乙.md", "# 乙\n\n## 当前状态\n\n尚无已写正文。\n")
	mustWrite("时间线/大事记.md", "# 时间线\n\n- 第2章：甲进城。\n- 第3章：转折。\n")
	mustWrite("大纲.md", "# 大纲\n\n- 第1章 开篇\n- 第2章 发展：甲进城\n- 第3章 转折\n")
	mustWrite("禁表.md", "# 禁表\n\n夜半 A级\n破锣嗓子\n")
	mustWrite("锚清单.md", "# 锚清单\n\n第1章：雨停了\n第3章：子夜钟声\n")
	mustWrite("书籍信息.md", "# 书籍信息\n\n- 成人等级：全年龄\n")
	mustWrite("AGENTS.md", "本书必读书籍信息.md（成人等级/契约口径）。\n")

	patchTool := wenxueChapterPatchTool()
	readTool := wenxueChapterReadTool()
	briefTool := wenxueChapterBriefTool()
	briefingTool := wenxueBriefingTool()

	// D-patch：revision 守卫 / dry_run 不落盘 / 真补丁 / 未命中 / 多命中
	curRev := wenxueRevision(ch1)
	wrongArgs, _ := json.Marshal(map[string]any{"book": "测试书", "number": 1, "expectedRevision": "deadbeef", "edits": []any{map[string]any{"old": "突然", "new": "旋即"}}})
	if _, err := patchTool.Execute(t.Context(), wrongArgs); err == nil || !strings.Contains(err.Error(), "不符") {
		t.Fatalf("wrong revision must be rejected: %v", err)
	}
	dryArgs, _ := json.Marshal(map[string]any{"book": "测试书", "number": 1, "expectedRevision": curRev, "dry_run": true,
		"edits": []any{map[string]any{"old": "突然下起了雨", "new": "旋即下起了雨"}}})
	outDry, err := patchTool.Execute(t.Context(), dryArgs)
	if err != nil || !strings.Contains(outDry, `"dryRun":true`) || !strings.Contains(outDry, "diff") {
		t.Fatalf("patch dry_run: err=%v out=%s", err, outDry)
	}
	if b, _ := os.ReadFile(filepath.Join(bookDir, "章节", "01-开篇.md")); string(b) != ch1 {
		t.Fatalf("dry_run must not write")
	}
	patchArgs, _ := json.Marshal(map[string]any{"book": "测试书", "number": 1, "expectedRevision": curRev,
		"edits": []any{map[string]any{"old": "突然下起了雨", "new": "旋即下起了雨"}}})
	outPatch, err := patchTool.Execute(t.Context(), patchArgs)
	if err != nil || !strings.Contains(outPatch, `"patched":true`) || !strings.Contains(outPatch, "旋即下起了雨") || !strings.Contains(outPatch, "absPath") {
		t.Fatalf("patch apply: err=%v out=%s", err, outPatch)
	}
	if onDisk, _ := os.ReadFile(filepath.Join(bookDir, "章节", "01-开篇.md")); !strings.Contains(string(onDisk), "旋即下起了雨") {
		t.Fatalf("patch not on disk")
	}
	missArgs, _ := json.Marshal(map[string]any{"book": "测试书", "number": 1, "expectedRevision": wenxueRevision(ch1[:0]+readBack(t, filepath.Join(bookDir, "章节", "01-开篇.md"))),
		"edits": []any{map[string]any{"old": "不存在的片段xyz", "new": "x"}}})
	if _, err := patchTool.Execute(t.Context(), missArgs); err == nil || !strings.Contains(err.Error(), "未命中") {
		t.Fatalf("missing old must be rejected: %v", err)
	}
	// 多命中：ch1 现在含两处「了」（旋即下了？——用确定重复串）——补一处重复
	dupArgs, _ := json.Marshal(map[string]any{"book": "测试书", "number": 1, "expectedRevision": readRevision(t, filepath.Join(bookDir, "章节", "01-开篇.md")),
		"edits": []any{map[string]any{"old": "破门", "new": "柴门", "replace_all": true}}})
	outDup, err := patchTool.Execute(t.Context(), dupArgs)
	if err != nil || !strings.Contains(outDup, `"hits":1`) {
		t.Fatalf("replace_all patch: err=%v out=%s", err, outDup)
	}

	// R-02 残项：head_chars 截头；summary_only 核对模式（无整章 content）
	headArgs, _ := json.Marshal(map[string]any{"book": "测试书", "number": 2, "head_chars": 8})
	outHead, err := readTool.Execute(t.Context(), headArgs)
	if err != nil || !strings.Contains(outHead, `"truncated":true`) {
		t.Fatalf("head_chars: err=%v out=%s", err, outHead)
	}
	sumArgs, _ := json.Marshal(map[string]any{"book": "测试书", "number": 2, "summary_only": true})
	outSum, err := readTool.Execute(t.Context(), sumArgs)
	if err != nil || strings.Contains(outSum, `"content":`) || !strings.Contains(outSum, `"revision":`) || !strings.Contains(outSum, `"head":`) {
		t.Fatalf("summary_only: err=%v out=%s", err, outSum)
	}
	var sumRcpt struct {
		Revision string `json:"revision"`
	}
	_ = json.Unmarshal([]byte(outSum), &sumRcpt)

	// B3：chapter_brief 一次拼装（接口/时间线行/大纲行/出场卡/workFiles）
	briefArgs, _ := json.Marshal(map[string]any{"book": "测试书", "number": 2})
	outBrief, err := briefTool.Execute(t.Context(), briefArgs)
	if err != nil || !strings.Contains(outBrief, "prevTail") || !strings.Contains(outBrief, "nextHead") ||
		!strings.Contains(outBrief, "timelineRows") || !strings.Contains(outBrief, "outlineLine") ||
		!strings.Contains(outBrief, `"name":"甲"`) || !strings.Contains(outBrief, "workFiles") {
		t.Fatalf("chapter_brief: err=%v out=%s", err, outBrief)
	}

	// E3：briefing 注入校验（infoPresent/keyLines/agentsReferencesInfo）
	outBriefing, err := briefingTool.Execute(t.Context(), []byte(`{"book":"测试书"}`))
	if err != nil || !strings.Contains(outBriefing, `"infoPresent":true`) || !strings.Contains(outBriefing, "成人等级") || !strings.Contains(outBriefing, `"agentsReferencesInfo":true`) {
		t.Fatalf("briefing bookInfo: err=%v out=%s", err, outBriefing)
	}

	// C1/D1/D2：quality_check 四新组
	qc, err := wenxueQualityCheckTool().Execute(t.Context(), []byte(`{"book":"测试书"}`))
	if err != nil {
		t.Fatalf("quality_check: %v", err)
	}
	for _, g := range []string{"禁表", "事实锚", "孤儿卡", "角色卡滞后"} {
		if !strings.Contains(qc, g) {
			t.Fatalf("quality_check missing group %s: %s", g, qc)
		}
	}
	if !strings.Contains(qc, "禁表命中「夜半」") || !strings.Contains(qc, "事实锚未命中（第3章）") ||
		strings.Contains(qc, "事实锚未命中（第1章）") ||
		!strings.Contains(qc, "孤儿卡：《乙》") || !strings.Contains(qc, "角色卡《甲》当前状态登记至第1章") {
		t.Fatalf("quality_check new groups content unexpected: %s", qc)
	}

	// C1①：style_report sentence 模式（短句游程/句首词频）
	sr, err := wenxueStyleReportTool().Execute(t.Context(), []byte(`{"book":"测试书","mode":"sentence","number":1}`))
	if err != nil || !strings.Contains(sr, `"mode":"sentence"`) || !strings.Contains(sr, "shortRunMax") || !strings.Contains(sr, "sentenceHeads") {
		t.Fatalf("style sentence: err=%v out=%s", err, sr)
	}
}

func readRevision(t *testing.T, path string) string {
	t.Helper()
	b, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return wenxueRevision(string(b))
}

// 第六批回归（第 10–13 章续批）：W-08 干跑超/欠门禁回普通回执（gateFail）不走
// -32603 异常 + wenxue_count 未达标判定真修（原恒写「达标」）+ R-05 timeline_read
// untilChapter/limit。
func TestWenxueSixthBatchGates(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	defer SetWorkRoot("")
	bookDir := filepath.Join(root, "测试书")
	if err := os.MkdirAll(filepath.Join(bookDir, "时间线"), 0o755); err != nil {
		t.Fatal(err)
	}
	writeTool := wenxueChapterWriteTool()

	// W-08：dry_run 超 max_hanzi → 普通回执 gateFail（不走异常，正式写照旧硬拒）
	args, _ := json.Marshal(map[string]any{"book": "测试书", "number": 1, "title": "一", "content": "# 一\n\n" + strings.Repeat("字", 30), "dry_run": true, "max_hanzi": 10})
	out, err := writeTool.Execute(t.Context(), args)
	if err != nil {
		t.Fatalf("dry_run over-max must not error (W-08): %v", err)
	}
	if !strings.Contains(out, `"gateFail":true`) || !strings.Contains(out, "未达标（超") {
		t.Fatalf("gateFail receipt unexpected: %s", out)
	}
	args2, _ := json.Marshal(map[string]any{"book": "测试书", "number": 2, "title": "二", "content": "# 二\n\n短", "dry_run": true, "min_hanzi": 100})
	out2, err := writeTool.Execute(t.Context(), args2)
	if err != nil || !strings.Contains(out2, `"gateFail":true`) || !strings.Contains(out2, "未达标（差") {
		t.Fatalf("dry_run under-min must soft-report: err=%v out=%s", err, out2)
	}
	args3, _ := json.Marshal(map[string]any{"book": "测试书", "number": 3, "title": "三", "content": "# 三\n\n" + strings.Repeat("字", 30), "overwrite": true, "max_hanzi": 10})
	if _, err := writeTool.Execute(t.Context(), args3); err == nil || !strings.Contains(err.Error(), "上限") {
		t.Fatalf("formal over-max must still reject: %v", err)
	}
	// wenxue_count 未达标判定（原恒写「达标」是真 bug）
	countOut, err := wenxueCountTool().Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "content": "短文本", "min_hanzi": 100}))
	if err != nil || !strings.Contains(countOut, `"gateFail":true`) || !strings.Contains(countOut, "未达标") {
		t.Fatalf("count must report fail (W-08): err=%v out=%s", err, countOut)
	}
	// count 达标侧文案不变
	countOut2, err := wenxueCountTool().Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "content": strings.Repeat("字", 120), "min_hanzi": 100}))
	if err != nil || !strings.Contains(countOut2, "达标") || strings.Contains(countOut2, "gateFail") {
		t.Fatalf("count pass wording broken: err=%v out=%s", err, countOut2)
	}

	// R-05：timeline_read untilChapter / sinceChapter+untilChapter 区间 / limit 截尾
	tl := "# 时间线\n\n"
	for j := 1; j <= 5; j++ {
		tl += fmt.Sprintf("- 第%d章：事件%d。\n", j, j)
	}
	if err := os.WriteFile(filepath.Join(bookDir, "时间线", "大事记.md"), []byte(tl), 0o644); err != nil {
		t.Fatal(err)
	}
	tlTool := wenxueTimelineReadTool()
	o1, err := tlTool.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "untilChapter": 2}))
	if err != nil || !strings.Contains(o1, `"count":2`) {
		t.Fatalf("untilChapter: err=%v out=%s", err, o1)
	}
	o2, err := tlTool.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "sinceChapter": 3, "untilChapter": 4}))
	if err != nil || !strings.Contains(o2, `"count":2`) || !strings.Contains(o2, "事件3") || !strings.Contains(o2, "事件4") || strings.Contains(o2, "事件5") {
		t.Fatalf("since+until window: err=%v out=%s", err, o2)
	}
	o3, err := tlTool.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "sinceChapter": 1, "limit": 2}))
	if err != nil || !strings.Contains(o3, `"count":2`) || !strings.Contains(o3, "事件5") || strings.Contains(o3, "事件3") {
		t.Fatalf("limit tail: err=%v out=%s", err, o3)
	}
	if !strings.Contains(o3, `"total":5`) {
		t.Fatalf("total missing: %s", o3)
	}
}

func gateJSON(t *testing.T, m map[string]any) json.RawMessage {
	t.Helper()
	b, err := json.Marshal(m)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func readBack(t *testing.T, path string) string {
	t.Helper()
	b, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}
