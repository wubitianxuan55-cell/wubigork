package app

// wenxue_fb1210_test.go — 《稚龙》后 50 章批量生产反馈批（fb-wenxue-1210）
// 工具面回归：W4 命名风格沿用 / W5 时间线前缀幂等 / W7 整十章质检提示 /
// W3 writeback 观测语义回执 / P1 wenxue_briefing 开场快照 / P2 质检第⑧组
// 时间口径。W1/W2（流截断可见化）在 internal/ai 与 internal/gaea/agent。

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func writeBookFile(t *testing.T, root, rel, body string) {
	t.Helper()
	p := filepath.Join(root, filepath.FromSlash(rel))
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
}

// TestWenxueChapterNameMirrorsCnOrdinalStyle（W4）：既有书文件名带中文序号段
// 时，新章沿用同款，不再生成 051-哑钟.md 与全书风格断裂。
func TestWenxueChapterNameMirrorsCnOrdinalStyle(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-第一章 起点.md", "正文。")
	writeBookFile(t, root, "章节/002-第二章 落潮.md", "正文。")

	out := mustRun(t, wenxueChapterWriteTool(), `{"number":3,"title":"哑钟","content":"第三章正文。"}`)
	var rec struct {
		Saved struct {
			Path string `json:"path"`
		} `json:"saved"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	if !strings.HasSuffix(rec.Saved.Path, "003-第三章 哑钟.md") {
		t.Fatalf("中文序号段书应沿用同款命名，got %q", rec.Saved.Path)
	}
	if _, err := os.Stat(filepath.Join(root, "章节", "003-第三章 哑钟.md")); err != nil {
		t.Fatalf("新名文件应落盘: %v", err)
	}
}

// TestWenxueChapterNameFallsBackWhenNoCnStyle（W4 对照臂）：无中文序号段的书
// 保持 %03d-标题 原行为。
func TestWenxueChapterNameFallsBackWhenNoCnStyle(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-起点.md", "正文。")

	out := mustRun(t, wenxueChapterWriteTool(), `{"number":3,"title":"哑钟","content":"第三章正文。"}`)
	var rec struct {
		Saved struct {
			Path string `json:"path"`
		} `json:"saved"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	if !strings.HasSuffix(rec.Saved.Path, "003-哑钟.md") {
		t.Fatalf("无中文序号段书应保持原命名，got %q", rec.Saved.Path)
	}
}

// TestWenxueTimelineAppendPrefixIdempotent（W5）：text 自带同章前缀不再叠加。
func TestWenxueTimelineAppendPrefixIdempotent(t *testing.T) {
	wenxueToolsTestRoot(t)

	out := mustRun(t, wenxueTimelineAppendTool(), `{"chapter":51,"text":"第51章 · 哑钟失声。"}`)
	var rec struct {
		Appended string `json:"appended"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	if rec.Appended != "- 第51章 · 哑钟失声。" {
		t.Fatalf("自带前缀不应叠加，got %q", rec.Appended)
	}

	out2 := mustRun(t, wenxueTimelineAppendTool(), `{"chapter":52,"text":"哑钟复声。"}`)
	var rec2 struct {
		Appended string `json:"appended"`
	}
	if err := json.Unmarshal([]byte(out2), &rec2); err != nil {
		t.Fatal(err)
	}
	if rec2.Appended != "- 第52章 · 哑钟复声。" {
		t.Fatalf("无前缀应照常补齐，got %q", rec2.Appended)
	}
}

// TestWenxueChapterWriteTenthChapterHintsQualityCheck（W7）：整十章带质检提示、
// 非整十章不带。
func TestWenxueChapterWriteTenthChapterHintsQualityCheck(t *testing.T) {
	wenxueToolsTestRoot(t)
	out10 := mustRun(t, wenxueChapterWriteTool(), `{"number":10,"title":"十","content":"正文。"}`)
	var rec10 struct {
		Hint string `json:"hint"`
	}
	if err := json.Unmarshal([]byte(out10), &rec10); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(rec10.Hint, "wenxue_quality_check") {
		t.Fatalf("整十章应带质检提示，got hint=%q", rec10.Hint)
	}

	out11 := mustRun(t, wenxueChapterWriteTool(), `{"number":11,"title":"十一","content":"正文。"}`)
	var rec11 struct {
		Hint string `json:"hint"`
	}
	if err := json.Unmarshal([]byte(out11), &rec11); err != nil {
		t.Fatal(err)
	}
	if rec11.Hint != "" {
		t.Fatalf("非整十章不应带提示，got hint=%q", rec11.Hint)
	}
}

// TestWenxueWritebackReceiptViewCarriesMeaning（W3）：writeback 回执带观测语义
// 说明；首章（无前章）整块省略不变。
func TestWenxueWritebackReceiptViewCarriesMeaning(t *testing.T) {
	wenxueToolsTestRoot(t)
	mustRun(t, wenxueCharacterWriteTool(), `{"name":"林晚","content":"设定：法医。"}`)

	out1 := mustRun(t, wenxueChapterWriteTool(), `{"number":1,"title":"开局","content":"雨夜。"}`)
	if strings.Contains(out1, `"writeback"`) {
		t.Fatalf("首章应省略 writeback 块: %s", out1)
	}

	out2 := mustRun(t, wenxueChapterWriteTool(), `{"number":2,"title":"追查","content":"清晨。"}`)
	if !strings.Contains(out2, `"meaning"`) {
		t.Fatalf("writeback 回执应带观测语义说明: %s", out2)
	}
	if !strings.Contains(out2, "不代表本工具执行了回写") {
		t.Fatalf("语义说明应点明只读观测: %s", out2)
	}
}

// TestWenxueBriefingSnapshot（P1）：一次调用返回章节统计/时间线尾/角色卡当前
// 状态摘要/设定清单。
func TestWenxueBriefingSnapshot(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-第一章 起点.md", "初平三年春，薛府开宴，宾客盈门，一时鼎盛。")
	writeBookFile(t, root, "章节/002-第二章 落潮.md", "薛家败落已十四年，旧仆星散。")
	writeBookFile(t, root, "时间线/时间线.md", "# 时间线\n\n- 第1章 · 初平三年春，开宴。\n- 第2章 · 败落。\n- 第2章 · 备嫁。\n")
	writeBookFile(t, root, "角色/李氏.md", "# 李氏\n\n## 设定\n侧妃。\n\n## 当前状态\n身怀六甲，避居别院。\n")
	writeBookFile(t, root, "设定/世界观.md", "# 世界观\n架空王朝。\n")

	out := mustRun(t, wenxueBriefingTool(), `{}`)
	var rec struct {
		Chapters struct {
			Count       int    `json:"count"`
			Words       int    `json:"words"`
			NumberStyle string `json:"numberStyle"`
			Latest      []struct {
				Number int    `json:"number"`
				Title  string `json:"title"`
			} `json:"latest"`
		} `json:"chapters"`
		TimelineTail []struct {
			Chapter int    `json:"chapter"`
			Text    string `json:"text"`
		} `json:"timelineTail"`
		Characters []struct {
			Name   string `json:"name"`
			Path   string `json:"path"`
			Status string `json:"status"`
		} `json:"characters"`
		Settings []struct {
			Path string `json:"path"`
		} `json:"settings"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	if rec.Chapters.Count != 2 || rec.Chapters.NumberStyle != "中文序号" {
		t.Fatalf("章节统计不符: %+v", rec.Chapters)
	}
	if len(rec.Chapters.Latest) != 2 || rec.Chapters.Latest[0].Number != 2 {
		t.Fatalf("latest 应最新在前: %+v", rec.Chapters.Latest)
	}
	if len(rec.TimelineTail) != 3 {
		t.Fatalf("时间线尾应 3 条: %+v", rec.TimelineTail)
	}
	if len(rec.Characters) != 1 || rec.Characters[0].Path == "" ||
		!strings.Contains(rec.Characters[0].Status, "身怀六甲") {
		t.Fatalf("角色卡应带真实路径与当前状态摘要: %+v", rec.Characters)
	}
	if len(rec.Settings) != 1 || rec.Settings[0].Path == "" {
		t.Fatalf("设定清单应列出世界观: %+v", rec.Settings)
	}
}

// TestWenxueQualityTimeLedgerGroup（P2 第⑧组）：①同章正文↔时间线年份集合无
// 交集告警（「十四年应为四年」实弹形态）②相邻章年份倒退告警。
func TestWenxueQualityTimeLedgerGroup(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-第一章 起点.md", "初平三年春，薛府开宴。三年前旧事不提。")
	writeBookFile(t, root, "章节/002-第二章 落潮.md", "薛家败落已十四年，旧仆星散。")
	writeBookFile(t, root, "章节/003-第三章 备嫁.md", "元嘉二年正月，宫中赐下妆奁。")
	writeBookFile(t, root, "时间线/时间线.md", "# 时间线\n\n- 第1章 · 初平三年春，开宴。\n- 第2章 · 四年，败落。\n- 第3章 · 元嘉二年，备嫁。\n")

	out := mustRun(t, wenxueQualityCheckTool(), `{}`)
	var rec struct {
		Groups []struct {
			Name     string              `json:"name"`
			Severity string              `json:"severity"`
			Items    []wenxueQualityItem `json:"items"`
		} `json:"groups"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	var grp *struct {
		Name     string              `json:"name"`
		Severity string              `json:"severity"`
		Items    []wenxueQualityItem `json:"items"`
	}
	for i := range rec.Groups {
		if rec.Groups[i].Name == "时间口径" {
			grp = &rec.Groups[i]
			break
		}
	}
	if grp == nil {
		t.Fatalf("应出现时间口径组: %s", out)
	}
	if grp.Severity != "warn" {
		t.Fatalf("时间口径应为 warn 级，got %q", grp.Severity)
	}
	var disjoint, rewind bool
	for _, it := range grp.Items {
		if strings.Contains(it.Message, "第2章") && strings.Contains(it.Message, "无交集") {
			disjoint = true
		}
		if strings.Contains(it.Message, "第3章") && strings.Contains(it.Message, "时间倒退") {
			rewind = true
		}
	}
	if !disjoint {
		t.Fatalf("第2章正文(14年)↔时间线(4年)应报无交集: %+v", grp.Items)
	}
	if !rewind {
		t.Fatalf("第3章最小年份 1 小于第2章 14 应报倒退: %+v", grp.Items)
	}
}
