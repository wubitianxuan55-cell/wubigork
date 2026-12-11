package app

// wenxue_fbzhilong_test.go — 《稚龙》全书审校反馈批（fb-稚龙-1211）工具面回归：
// fb…2 字数双口径收尾（read 基线 + 门禁达标显式）/ fb…4 punct 细扫 + 词表 /
// fb…5 briefing workspace 绝对路径 / fb…6 task_kind=revision 回执降噪。
// fb…3（md_validate 目录展开）在 internal/gaea/tool/builtin。

import (
	"encoding/json"
	"strings"
	"testing"
)

// TestWenxueChapterWriteHanziGateDeclared（fb…2）：min_hanzi 达标侧回执必须
// 显式声明「hanzi=X/门禁Y 达标」——此前达标无声，子代理只能从不报错反推。
func TestWenxueChapterWriteHanziGateDeclared(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	_ = root
	out := mustRun(t, wenxueChapterWriteTool(), `{"number":1,"title":"开局","content":"雨夜。巷口的路灯忽明忽暗。他握紧了刀，指节发白。","min_hanzi":10}`)
	var rec struct {
		Hanzi    int    `json:"hanzi"`
		HanziGas string `json:"hanziGate"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(rec.HanziGas, "达标") || !strings.Contains(rec.HanziGas, "门禁10") {
		t.Fatalf("达标侧必须显式声明门禁判定，got hanzi=%d gate=%q", rec.Hanzi, rec.HanziGas)
	}
}

// TestWenxueChapterReadHanziBaseline（fb…2）：read 回执带 words/hanzi 双口径
// 基线，设 min_hanzi 门禁不再拿 words 猜。
func TestWenxueChapterReadHanziBaseline(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-开局.md", "# 开局\n\n雨夜。巷口的路灯忽明忽暗。\n")
	out := mustRun(t, wenxueChapterReadTool(), `{"number":1}`)
	var rec struct {
		Words int `json:"words"`
		Hanzi int `json:"hanzi"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	if rec.Hanzi <= 0 || rec.Words < rec.Hanzi {
		t.Fatalf("read 回执必须带 words/hanzi 基线，got words=%d hanzi=%d", rec.Words, rec.Hanzi)
	}
}

// TestWenxueBriefingWorkspaceAbsolute（fb…5）：briefing 回执带当前书工作空间
// 绝对路径——wenxue_* 相对路径坐标系与 bash 绝对路径坐标系的桥此前缺失，
// 多书板块下自建脚本扫错过同板块另一本书。
func TestWenxueBriefingWorkspaceAbsolute(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	out := mustRun(t, wenxueBriefingTool(), `{}`)
	var rec struct {
		Workspace string `json:"workspace"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	if rec.Workspace != root {
		t.Fatalf("briefing workspace=%q, want absolute root %q", rec.Workspace, root)
	}
}

// TestWenxueChapterWriteRevisionDowngrade（fb…6）：task_kind=revision 时写回
// stale 提示降级为 note；plot 缺省保持提醒。
func TestWenxueChapterWriteRevisionDowngrade(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	// 角色卡先落盘（mtime 早于章节），正文命中其名 → 下一章写回 stale。
	writeBookFile(t, root, "角色/薛昶.md", "# 薛昶\n\n主角。\n")
	mustRun(t, wenxueChapterWriteTool(), `{"number":1,"title":"开局","content":"薛昶握紧了刀。"}`)
	// plot（缺省）：前一章角色的角色卡未见更新 → hint 在。
	out := mustRun(t, wenxueChapterWriteTool(), `{"number":2,"title":"落潮","content":"第二章正文。"}`)
	var plot struct {
		Writeback struct {
			Hint string `json:"hint"`
			Note string `json:"note"`
		} `json:"writeback"`
	}
	if err := json.Unmarshal([]byte(out), &plot); err != nil {
		t.Fatal(err)
	}
	if plot.Writeback.Hint == "" || !strings.Contains(plot.Writeback.Hint, "角色卡") {
		t.Fatalf("plot 缺省必须保持 stale 提醒，got %+v", plot.Writeback)
	}
	if plot.Writeback.Note != "" {
		t.Fatalf("plot 不应带降级 note，got %q", plot.Writeback.Note)
	}
	// revision：hint 降级为 note。
	out = mustRun(t, wenxueChapterWriteTool(), `{"number":2,"title":"落潮","content":"第二章正文改。","overwrite":true,"task_kind":"revision"}`)
	var rev struct {
		Writeback struct {
			Hint string `json:"hint"`
			Note string `json:"note"`
		} `json:"writeback"`
	}
	if err := json.Unmarshal([]byte(out), &rev); err != nil {
		t.Fatal(err)
	}
	if rev.Writeback.Hint != "" {
		t.Fatalf("revision 必须静默 stale 提示，got hint=%q", rev.Writeback.Hint)
	}
	if rev.Writeback.Note == "" || !strings.Contains(rev.Writeback.Note, "revision") {
		t.Fatalf("revision 必须带降级说明，got note=%q", rev.Writeback.Note)
	}
}

// TestWenxueStyleReportPunctScan（fb…4）：punct 模式逐章标点计数 + 词表词频。
func TestWenxueStyleReportPunctScan(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-开局.md", "他说：“来。”灰烬未冷。\n")
	writeBookFile(t, root, "章节/002-落潮.md", "他说: \"来!\" 花了 1,500 元,涨幅 3.5 倍.灰、灰、烽火。\n")
	writeBookFile(t, root, "词表.txt", "# 两级词表\n灰\t强\n烽火\t中\n不见\t中\n")

	out := mustRun(t, wenxueStyleReportTool(), `{"mode":"punct","lexicon":"词表.txt"}`)
	var rec struct {
		Chapters []struct {
			Path        string `json:"path"`
			ASCIIQuote2 int    `json:"asciiDoubleQuote"`
			CurlyOpen   int    `json:"curlyQuoteOpen"`
			CurlyClose  int    `json:"curlyQuoteClose"`
			HalfPunct   int    `json:"halfwidthPunct"`
		} `json:"chapters"`
		Summary struct {
			ASCIIQuote2 int `json:"asciiDoubleQuote"`
			HalfPunct   int `json:"halfwidthPunct"`
		} `json:"summary"`
		Lexicon struct {
			Words  int `json:"words"`
			Totals []struct {
				Word  string `json:"word"`
				Level string `json:"level"`
				Count int    `json:"count"`
			} `json:"totals"`
		} `json:"lexicon"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	if len(rec.Chapters) != 2 {
		t.Fatalf("应逐章两行，got %d", len(rec.Chapters))
	}
	// 第 1 章：弯引号 1/1，无 ASCII 直引号、无半角残留。
	if rec.Chapters[0].CurlyOpen != 1 || rec.Chapters[0].CurlyClose != 1 || rec.Chapters[0].ASCIIQuote2 != 0 || rec.Chapters[0].HalfPunct != 0 {
		t.Fatalf("ch1 counts wrong: %+v", rec.Chapters[0])
	}
	// 第 2 章：ASCII 直引号 2；半角残留 4（: ! 元后 , 句尾 .；千分位 1,500 与
	// 小数 3.5 不算）。
	if rec.Chapters[1].ASCIIQuote2 != 2 || rec.Chapters[1].HalfPunct != 4 {
		t.Fatalf("ch2 counts wrong: %+v", rec.Chapters[1])
	}
	if rec.Summary.ASCIIQuote2 != 2 || rec.Summary.HalfPunct != 4 {
		t.Fatalf("summary wrong: %+v", rec.Summary)
	}
	// 词表：灰=3（强）、烽火=1（中）、不见=0（不出现）。
	byWord := map[string]struct {
		Level string
		Count int
	}{}
	for _, e := range rec.Lexicon.Totals {
		byWord[e.Word] = struct {
			Level string
			Count int
		}{e.Level, e.Count}
	}
	if rec.Lexicon.Words != 3 {
		t.Fatalf("词表应解析 3 词，got %d", rec.Lexicon.Words)
	}
	if w := byWord["灰"]; w.Count != 3 || w.Level != "强" {
		t.Fatalf("灰 应 3 次/强，got %+v", w)
	}
	if w := byWord["烽火"]; w.Count != 1 || w.Level != "中" {
		t.Fatalf("烽火 应 1 次/中，got %+v", w)
	}
	if _, ok := byWord["不见"]; ok {
		t.Fatal("零命中词不应进 totals")
	}
}

// TestWenxueHalfPunctScanUnits：半角残留判定的单元口径——数字间千分位/小数
// 不算、连续同类串记 1、md 标题行不计。
func TestWenxueHalfPunctScanUnits(t *testing.T) {
	cases := []struct {
		body string
		want int
	}{
		{"他说: \"来!\"", 2},
		{"花了 1,500 元", 0},
		{"涨幅 3.5 倍", 0},
		{"等等……", 0},         // 全角省略号不算
		{"未完...", 1},        // 连续同类串记 1
		{"# 标题. 不计", 0},     // md 标题行跳过
		{"(括号)与[方括号不计]", 2}, // 圆括号在集合，方括号不在
	}
	for _, c := range cases {
		got, _ := wenxueHalfPunctScan(c.body)
		if got != c.want {
			t.Fatalf("wenxueHalfPunctScan(%q)=%d, want %d", c.body, got, c.want)
		}
	}
	if _, samples := wenxueHalfPunctScan("他说: 来!\n第二行: 也算"); !strings.Contains(samples, "L1") || !strings.Contains(samples, "L2") {
		t.Fatalf("样例应带行号定位，got %q", samples)
	}
}

// TestWenxueStyleReportModeGuard：mode 拼错如实报错，不静默回落 macro。
func TestWenxueStyleReportModeGuard(t *testing.T) {
	_ = wenxueToolsTestRoot(t)
	if _, err := wenxueStyleReportTool().Execute(t.Context(), json.RawMessage(`{"mode":"punc"}`)); err == nil || !strings.Contains(err.Error(), "macro/punct") {
		t.Fatalf("非法 mode 应报错，got %v", err)
	}
}
