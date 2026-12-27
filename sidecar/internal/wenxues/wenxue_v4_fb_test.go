package wenxues

// wenxue_v4_fb_test.go — V4 反馈批与单元面测试的移植件合集（2026-12-27 测试
// 移植批；测试函数名与 V4 原样保留）。来源（C:\AI\wubigrok\internal\app\）：
//
//   wenxue_fb1210_test.go（11 例）、wenxue_fbzhilong_test.go（7 例）、
//   wenxue_fengxiu_test.go（10 例）、wenxue_feedback_batch_test.go（5 例）、
//   wenxue_numeral_test.go（3 例）、wenxue_tools_warnings_test.go（移植 5 例；
//   workbench 正文两例属 V4 宿主内嵌技能件，处置见台账分片）。
//
// 机械改写同 wenxue_v4_tools_test.go 包头：GAEA_TUWEN_ROOT → SetWorkRoot，
// 测试台预建 章节/ 构成旧式单书工作区过 V5 写锚检查。

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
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

// ── wenxue_fb1210_test.go ────────────────────────────────────────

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
	// V4 断言「不代表本工具执行了回写」→ V5「本工具从不回写（didWriteback 恒
	// false）」；依据：wenxue_funnel.go receiptView 注释（第四批 W-05 呈现面改写，
	// 2026-12-15《日本之家》）。
	if !strings.Contains(out2, "本工具从不回写") {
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

// TestWenxueTimelineAppendSortedInsert（fb2 T1/fb-3）：乱序文件 + 新行 → 按
// 章号归位；结构行原位；历史无前缀行保留文本参与排序。
func TestWenxueTimelineAppendSortedInsert(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "时间线/时间线.md",
		"# 时间线\n\n- 第89章 · 丙事\n第88章 · 乙事\n- 第87章 · 甲事\n\n")

	mustRun(t, wenxueTimelineAppendTool(), `{"chapter":86,"text":"六事"}`)

	raw, err := os.ReadFile(filepath.Join(root, "时间线", "时间线.md"))
	if err != nil {
		t.Fatal(err)
	}
	got := string(raw)
	want := "# 时间线\n\n- 第86章 · 六事\n- 第87章 · 甲事\n第88章 · 乙事\n- 第89章 · 丙事\n"
	if got != want {
		t.Fatalf("乱序文件应按章号归位且保留历史行文本：\ngot  %q\nwant %q", got, want)
	}
}

// TestWenxueQualityGroupsCheckedAndFinalDrift（fb2 T2/fb-5）：回执恒列全部
// 已检组；第⑦组对真漂移章出项、干净书不出项（回归钉——此前零守卫）。
func TestWenxueQualityGroupsCheckedAndFinalDrift(t *testing.T) {
	// ① 漂移书：章节 055 新、定稿 055 旧。
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/055-第五十五章 桔园.md", "章节版正文，修订后的新内容。")
	writeBookFile(t, root, "定稿/055-第五十五章 桔园.md", "定稿版正文，停留在旧快照。")
	out := mustRun(t, wenxueQualityCheckTool(), `{}`)
	var rec struct {
		GroupsChecked []string `json:"groupsChecked"`
		Groups        []struct {
			Name  string              `json:"name"`
			Items []wenxueQualityItem `json:"items"`
		} `json:"groups"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	checked := map[string]bool{}
	for _, n := range rec.GroupsChecked {
		checked[n] = true
	}
	if !checked["定稿漂移"] || !checked["时间口径"] {
		t.Fatalf("groupsChecked 应恒列全部已检组（含空组）: %v", rec.GroupsChecked)
	}
	var drift *struct {
		Name  string              `json:"name"`
		Items []wenxueQualityItem `json:"items"`
	}
	for i := range rec.Groups {
		if rec.Groups[i].Name == "定稿漂移" {
			drift = &rec.Groups[i]
			break
		}
	}
	if drift == nil {
		t.Fatalf("真漂移应报定稿漂移组: %s", out)
	}
	found := false
	for _, it := range drift.Items {
		// 方向不断言（测试夹具两文件毫秒间隔，定稿侧可能更新）——漂移检出本身是钉的点。
		if strings.Contains(it.Message, "第55章") && strings.Contains(it.Message, "内容漂移") {
			found = true
		}
	}
	if !found {
		t.Fatalf("第55章漂移项缺失: %+v", drift.Items)
	}

	// ② 干净书：组名仍在 groupsChecked，groups 无定稿漂移。
	root2 := wenxueToolsTestRoot(t)
	writeBookFile(t, root2, "章节/001-第一章 桔园.md", "同一份正文。")
	writeBookFile(t, root2, "定稿/001-第一章 桔园.md", "同一份正文。")
	out2 := mustRun(t, wenxueQualityCheckTool(), `{}`)
	var rec2 struct {
		GroupsChecked []string `json:"groupsChecked"`
		Groups        []struct {
			Name string `json:"name"`
		} `json:"groups"`
	}
	if err := json.Unmarshal([]byte(out2), &rec2); err != nil {
		t.Fatal(err)
	}
	ok2 := false
	for _, n := range rec2.GroupsChecked {
		if n == "定稿漂移" {
			ok2 = true
		}
	}
	if !ok2 {
		t.Fatalf("干净书 groupsChecked 也应含定稿漂移: %v", rec2.GroupsChecked)
	}
	for _, g := range rec2.Groups {
		if g.Name == "定稿漂移" {
			t.Fatal("干净书不应出定稿漂移组")
		}
	}
}

// TestWenxueQualityTimelinePrefixMix（fb2 T5/fb-4）：带前缀与裸「第N章」混用
// 出 warn。
func TestWenxueQualityTimelinePrefixMix(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "时间线/时间线.md",
		"# 时间线\n\n- 第2章 · 新格式行\n第1章 · 旧格式行\n")
	out := mustRun(t, wenxueQualityCheckTool(), `{}`)
	if !strings.Contains(out, "前缀格式混用") {
		t.Fatalf("前缀混用应出 warn: %s", out)
	}
}

// TestWenxueFinalSyncPreviewAndConfirm（fb2 T4/fb-2）：preview 只出清单不写盘；
// confirm 覆盖漂移/补缺、孤儿不动。
func TestWenxueFinalSyncPreviewAndConfirm(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-第一章 桔园.md", "第一章正文。")
	writeBookFile(t, root, "章节/002-第二章 发落.md", "第二章正文，修订后。")
	writeBookFile(t, root, "章节/003-第三章 备嫁.md", "第三章正文，尚未定稿。")
	writeBookFile(t, root, "定稿/001-第一章 桔园.md", "第一章正文。")
	writeBookFile(t, root, "定稿/002-第二章 发落.md", "第二章正文，旧快照。")
	writeBookFile(t, root, "定稿/099-第九十九章 孤儿.md", "来历不明定稿。")

	// ① 预览：清单齐、不写盘。
	prev := mustRun(t, wenxueFinalSyncTool(), `{}`)
	var rec struct {
		Counts struct {
			Added      int `json:"added"`
			Synced     int `json:"synced"`
			Same       int `json:"same"`
			ExtraFinal int `json:"extraFinal"`
		} `json:"counts"`
		Written any `json:"written"`
	}
	if err := json.Unmarshal([]byte(prev), &rec); err != nil {
		t.Fatal(err)
	}
	if rec.Counts.Added != 1 || rec.Counts.Synced != 1 || rec.Counts.Same != 1 || rec.Counts.ExtraFinal != 1 {
		t.Fatalf("预览四类计数不符: %+v", rec.Counts)
	}
	if rec.Written != nil {
		t.Fatalf("预览不应有 written 字段: %s", prev)
	}
	if b, err := os.ReadFile(filepath.Join(root, "定稿", "002-第二章 发落.md")); err != nil || string(b) != "第二章正文，旧快照。" {
		t.Fatalf("预览不得写盘: %v %q", err, b)
	}

	// ② 确认：覆盖漂移 + 补缺；孤儿不动。
	conf := mustRun(t, wenxueFinalSyncTool(), `{"confirm":true}`)
	var rec2 struct {
		Written    int `json:"written"`
		WriteFails int `json:"writeFails"`
	}
	if err := json.Unmarshal([]byte(conf), &rec2); err != nil {
		t.Fatal(err)
	}
	if rec2.Written != 2 || rec2.WriteFails != 0 {
		t.Fatalf("confirm 应写 2 章 0 败: %+v", rec2)
	}
	if b, err := os.ReadFile(filepath.Join(root, "定稿", "002-第二章 发落.md")); err != nil || string(b) != "第二章正文，修订后。" {
		t.Fatalf("漂移定稿应以章节版覆盖: %v %q", err, b)
	}
	if b, err := os.ReadFile(filepath.Join(root, "定稿", "003-第三章 备嫁.md")); err != nil || string(b) != "第三章正文，尚未定稿。" {
		t.Fatalf("缺章定稿应补齐: %v %q", err, b)
	}
	if b, err := os.ReadFile(filepath.Join(root, "定稿", "099-第九十九章 孤儿.md")); err != nil || string(b) != "来历不明定稿。" {
		t.Fatalf("孤儿定稿不得动: %v %q", err, b)
	}
}

// ── wenxue_fbzhilong_test.go ─────────────────────────────────────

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
	// V4 断言「门禁10」→ V5「下限10」；依据：wenxue_tools.go wenxueHanziGateText
	// 注释（第四批 W-03 批后归并，判定行改「≥ 下限N 达标」写实形态）。
	if !strings.Contains(rec.HanziGas, "达标") || !strings.Contains(rec.HanziGas, "下限10") {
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
		NonSpaceChars int `json:"nonSpaceChars"`
		Hanzi         int `json:"hanzi"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	// V4 断言 json 字段 words → V5 nonSpaceChars；依据：wenxue_tools.go
	// chapter_read 回执 W-04 注释（第四批：words 改名 nonSpaceChars）。
	if rec.Hanzi <= 0 || rec.NonSpaceChars < rec.Hanzi {
		t.Fatalf("read 回执必须带 words/hanzi 基线，got nonSpaceChars=%d hanzi=%d", rec.NonSpaceChars, rec.Hanzi)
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
	// 夹具确定性：卡与第1章的 mtime 显式压开（同毫秒写入时 stale/updated 判定
	// 会漂——同 wenxue_funnel_test.go setMtime 先例；V4 本例未压、实机偶发漂红）。
	past := time.Now().Add(-2 * time.Hour)
	setMtime(t, filepath.Join(root, "角色", "薛昶.md"), past)
	setMtime(t, filepath.Join(root, "章节", "001-开局.md"), past.Add(time.Minute))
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
		{"等等……", 0},     // 全角省略号不算
		{"未完...", 1},    // 连续同类串记 1
		{"# 标题. 不计", 0}, // md 标题行跳过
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

// ── wenxue_fengxiu_test.go ───────────────────────────────────────

// TestWenxueWordCountRuleDeclaresTitleInclusion（#7）：双口径含章标题行必须
// 在规则文案里声明——外部脚本不含标题行，实测差 7-10 字。
// （本用例必须先落 wenxueToolsTestRoot：漏了会把测试章写进真实书库根——
// 2026-12-11 实犯已清，勿再犯。）
func TestWenxueWordCountRuleDeclaresTitleInclusion(t *testing.T) {
	_ = wenxueToolsTestRoot(t)
	if !strings.Contains(wenxueWordCountRule, "含章标题行") {
		t.Fatalf("字数规则必须声明含标题行: %s", wenxueWordCountRule)
	}
	out := mustRun(t, wenxueChapterWriteTool(), `{"number":1,"title":"开局","content":"正文几字。"}`)
	if !strings.Contains(out, "含章标题行") || !strings.Contains(out, `"bytes":`) {
		t.Fatalf("write 回执必须带规则声明与 bytes，got %s", out)
	}
}

// TestWenxueChapterReadNextHead（#12 接口注入轻量版）：nextHead 附下一章开头。
func TestWenxueChapterReadNextHead(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-开局.md", "# 开局\n\n薛昶握紧了刀。\n")
	writeBookFile(t, root, "章节/002-落潮.md", "# 落潮\n\n翌日清晨，潮声先至。\n")
	out := mustRun(t, wenxueChapterReadTool(), `{"number":1,"nextHead":10}`)
	var rec struct {
		NextHead struct {
			Chapter int    `json:"chapter"`
			Title   string `json:"title"`
			Text    string `json:"text"`
		} `json:"nextHead"`
		PrevTail *struct{} `json:"prevTail"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	if rec.NextHead.Chapter != 2 || !strings.Contains(rec.NextHead.Text, "翌日清晨") {
		t.Fatalf("nextHead 应带下一章开头，got %+v", rec.NextHead)
	}
	if rec.PrevTail != nil {
		t.Fatal("首章不应有 prevTail")
	}
}

// TestWenxueQualityCheckTitleStyle（#17）：「标题体例」组——文件名标题 vs 正文
// H1 失配 + 零引号章告警；一致且含引号的章不报。
func TestWenxueQualityCheckTitleStyle(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-雪夜.md", "# 第1章：摊牌夜\n\n他说：“来。”\n") // 标题失配
	writeBookFile(t, root, "章节/002-独行.md", "# 独行\n\n他走了一夜，无人说话。\n") // 零引号
	writeBookFile(t, root, "章节/003-对答.md", "# 对答\n\n她说：“好。”\n")    // 干净章

	out := mustRun(t, wenxueQualityCheckTool(), `{}`)
	var rec struct {
		GroupsChecked []string `json:"groupsChecked"`
		Groups        []struct {
			Name  string `json:"name"`
			Items []struct {
				Path    string `json:"path"`
				Message string `json:"message"`
			} `json:"items"`
		} `json:"groups"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	found := false
	for _, g := range rec.GroupsChecked {
		if g == "标题体例" {
			found = true
		}
	}
	if !found {
		t.Fatalf("groupsChecked 必须含 标题体例，got %v", rec.GroupsChecked)
	}
	var titleItems []string
	for _, g := range rec.Groups {
		if g.Name != "标题体例" {
			continue
		}
		for _, it := range g.Items {
			titleItems = append(titleItems, it.Path+" "+it.Message)
		}
	}
	if len(titleItems) != 2 {
		t.Fatalf("应恰 2 条（001 失配+002 零引号），got %v", titleItems)
	}
	if !strings.Contains(titleItems[0], "001") || !strings.Contains(titleItems[0], "摊牌夜") {
		t.Fatalf("失配项应点名 001 与正文标题，got %v", titleItems[0])
	}
	if !strings.Contains(titleItems[1], "002") || !strings.Contains(titleItems[1], "无引号") {
		t.Fatalf("零引号项应点名 002，got %v", titleItems[1])
	}
}

// TestWenxueNormalizeTitleUnits：第N章段与书名号/冒号剥离后比文字。
func TestWenxueNormalizeTitleUnits(t *testing.T) {
	cases := []struct {
		a, b string
		same bool
	}{
		{"第32章：摊牌夜", "摊牌夜", true},
		{"第三十二章 摊牌夜", "摊牌夜", true},
		{"《摊牌夜》", "摊牌夜", true},
		{"雪夜", "摊牌夜", false},
	}
	for _, c := range cases {
		if got := wenxueNormalizeTitle(c.a) == wenxueNormalizeTitle(c.b); got != c.same {
			t.Fatalf("normalize(%q) vs normalize(%q) same=%v, want %v", c.a, c.b, got, c.same)
		}
	}
}

// ── wenxue_fengxiu_test.go 第三批（2026-12-11）─────────────────────

// TestWenxueChapterWriteTitleInjection（第三批 #1）：传 title 且正文首行无
// 标题行 → 自动补「# title」且回执声明；正文已带标题行不重复注入。
func TestWenxueChapterWriteTitleInjection(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	out := mustRun(t, wenxueChapterWriteTool(), `{"number":1,"title":"开局","content":"薛昶握紧了刀。"}`)
	if !strings.Contains(out, `"titleInjected":true`) {
		t.Fatalf("自动补标题必须回执声明，got %s", out)
	}
	body, _, err := wenxueReadBody(root, "章节/001-开局.md")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(strings.TrimSpace(body), "# 开局") {
		t.Fatalf("文件首行应为注入的标题行，got %q", firstLineOf(body))
	}
	// 正文已带标题行：不注入。
	out = mustRun(t, wenxueChapterWriteTool(), `{"number":2,"title":"落潮","content":"# 第二章 落潮\n\n正文。","overwrite":false}`)
	if strings.Contains(out, `"titleInjected"`) {
		t.Fatalf("自带标题行不应注入，got %s", out)
	}
}

// TestWenxueChapterWriteBodyCounts（第三批 #3）：wordsBody/hanziBody 不含标题行。
func TestWenxueChapterWriteBodyCounts(t *testing.T) {
	_ = wenxueToolsTestRoot(t)
	out := mustRun(t, wenxueChapterWriteTool(), `{"number":1,"title":"开局","content":"薛昶握紧了刀。"}`)
	var rec struct {
		NonSpaceChars int `json:"nonSpaceChars"`
		Hanzi         int `json:"hanzi"`
		NonSpaceBody  int `json:"nonSpaceCharsBody"`
		HanziBody     int `json:"hanziBody"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	// 注入的标题行「# 开局」= 2 汉字；正文口径应恰好少 2。
	// V4 断言 words/wordsBody → V5 nonSpaceChars/nonSpaceCharsBody；依据：
	// wenxue_tools.go 写回执 W-04 注释（第四批 words→nonSpaceChars）。
	if rec.Hanzi-rec.HanziBody != 2 || rec.NonSpaceChars <= rec.NonSpaceBody {
		t.Fatalf("正文口径应扣除标题行，got %+v", rec)
	}
}

// TestWenxueChapterWriteAbsPathInsideWorkspace（第三批 #7）：工作区内绝对路径
// 直接收编；工作区外报错点名「绝对路径」而非「相对路径非法」。
func TestWenxueChapterWriteAbsPathInsideWorkspace(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	abs := filepath.Join(root, "章节", "005-绝对.md")
	in, _ := json.Marshal(map[string]string{"path": abs, "content": "绝对路径正文。"})
	out := mustRun(t, wenxueChapterWriteTool(), string(in))
	if !strings.Contains(out, `"saved"`) {
		t.Fatalf("工作区内绝对路径应收编成功，got %s", out)
	}
	outside := filepath.Join(t.TempDir(), "外.md")
	in2, _ := json.Marshal(map[string]string{"path": outside, "content": "x"})
	_, err := wenxueChapterWriteTool().Execute(t.Context(), in2)
	if err == nil || !strings.Contains(err.Error(), "仅接受工作区相对路径") || !strings.Contains(err.Error(), "绝对路径") {
		t.Fatalf("工作区外绝对路径报错应点名绝对路径，got %v", err)
	}
}

// TestWenxueStyleDialogueQuoteFamily（第三批 #2）：直引号章对话占比不再恒 0。
func TestWenxueStyleDialogueQuoteFamily(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-直引号.md", "# 直引号章\n\n他说: \"来吧。\"\n她答: \"好。\"\n叙述段收尾。\n")
	out := mustRun(t, wenxueStyleReportTool(), `{"number":1}`)
	var rec struct {
		Chapters []struct {
			DialogueRatio float64 `json:"dialogueRatio"`
		} `json:"chapters"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	if len(rec.Chapters) != 1 || rec.Chapters[0].DialogueRatio <= 0 {
		t.Fatalf("直引号对话段应计入占比，got %+v", rec.Chapters)
	}
}

// TestWenxueFinalWriteTitleInjection：定稿面同款标题注入。
func TestWenxueFinalWriteTitleInjection(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	out := mustRun(t, wenxueFinalWriteTool(), `{"number":1,"title":"开局","content":"定稿正文。"}`)
	if !strings.Contains(out, `"titleInjected":true`) || !strings.Contains(out, `"hanziBody":`) {
		t.Fatalf("final_write 应同款注入+正文口径，got %s", out)
	}
	body, _, err := wenxueReadBody(root, "定稿/001-开局.md")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(strings.TrimSpace(body), "# 开局") {
		t.Fatalf("定稿文件首行应为注入标题，got %q", firstLineOf(body))
	}
}

func firstLineOf(s string) string {
	for _, ln := range strings.Split(s, "\n") {
		if strings.TrimSpace(ln) != "" {
			return strings.TrimSpace(ln)
		}
	}
	return ""
}

// TestWenxueLexiconSamples（#5/#6）：词频带上下文样例，判断的原料由人消化。
func TestWenxueLexiconSamples(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-开局.md", "把人往格子里套。\n")
	writeBookFile(t, root, "章节/002-落潮.md", "不进格，也不出格。\n")
	writeBookFile(t, root, "词表.txt", "格\n")

	out := mustRun(t, wenxueStyleReportTool(), `{"mode":"punct","lexicon":"词表.txt"}`)
	var rec struct {
		Lexicon struct {
			Totals []struct {
				Word    string   `json:"word"`
				Count   int      `json:"count"`
				Samples []string `json:"samples"`
			} `json:"totals"`
		} `json:"lexicon"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	if len(rec.Lexicon.Totals) != 1 {
		t.Fatalf("应恰 1 词，got %+v", rec.Lexicon.Totals)
	}
	e := rec.Lexicon.Totals[0]
	if e.Word != "格" || e.Count != 3 {
		t.Fatalf("格 应 3 次，got %+v", e)
	}
	if len(e.Samples) != 2 || !strings.Contains(e.Samples[0], "第1章") || !strings.Contains(e.Samples[1], "第2章") {
		t.Fatalf("样例应两处且带章号，got %v", e.Samples)
	}
}

// ── wenxue_feedback_batch_test.go ────────────────────────────────

func TestWenxueCountHanzi(t *testing.T) {
	// 「第二章工具报 3652，汉字只有 3026」的口径差：标点/空白不计。
	got := wenxueCountHanzi("雨夜。巷口的路灯忽明忽暗， he raised his knife——！")
	if got != 11 { // 雨夜巷口的路灯忽明忽暗 = 11 汉字
		t.Fatalf("wenxueCountHanzi = %d, want 11（标点/空白/拉丁不计）", got)
	}
	if wenxueCountWords("雨夜。 he") != 5 { // 旧口径对照：2 汉字+1 标点+2 拉丁字母
		t.Fatalf("wenxueCountWords 口径漂移: %d", wenxueCountWords("雨夜。 he"))
	}
}

func TestWenxueHanziGateRejectsShortChapter(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	// 不过线：拒写且不落盘。
	if _, err := wenxueChapterWriteTool().Execute(t.Context(), json.RawMessage(
		`{"number":1,"title":"开局","content":"雨夜。","min_hanzi":3000}`)); err == nil {
		t.Fatal("min_hanzi 门禁应拒写过短章")
	}
	if _, err := os.Stat(filepath.Join(root, "章节", "001-开局.md")); !os.IsNotExist(err) {
		t.Fatalf("门禁拒绝后不应落盘: %v", err)
	}
	// 达线：写盘且回执带 hanzi。title 自动补标题行（2026-12-11 第三批 #1）：
	// 「# 开局」计入全文口径 1800+2=1802；正文口径 hanziBody 恒 1800。
	content := strings.Repeat("雨夜的路灯忽明忽暗。", 200) // 200*9=1800 汉字
	out := mustRun(t, wenxueChapterWriteTool(),
		`{"number":1,"title":"开局","min_hanzi":1000,"content":"`+content+`"}`)
	var receipt map[string]any
	if err := json.Unmarshal([]byte(out), &receipt); err != nil {
		t.Fatal(err)
	}
	if hanzi, _ := receipt["hanzi"].(float64); int(hanzi) != 1802 {
		t.Fatalf("回执 hanzi = %v, want 1802（含注入标题行）", receipt["hanzi"])
	}
	if body, _ := receipt["hanziBody"].(float64); int(body) != 1800 {
		t.Fatalf("回执 hanziBody = %v, want 1800（不含标题行）", receipt["hanziBody"])
	}
}

func TestWenxueFinalWriteGateAndInlineCheck(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	// min_hanzi 硬门禁同样作用于定稿。
	if _, err := wenxueFinalWriteTool().Execute(t.Context(), json.RawMessage(
		`{"number":1,"title":"定","content":"太短。","min_hanzi":100}`)); err == nil {
		t.Fatal("final_write min_hanzi 门禁应拒写")
	}
	// 过线但体量单薄：入库成功 + quality.thinChapter 提示（非阻断）。
	out := mustRun(t, wenxueFinalWriteTool(),
		`{"number":2,"title":"入库","content":"`+strings.Repeat("雪落了下来。", 80)+`"}`)
	var receipt map[string]any
	if err := json.Unmarshal([]byte(out), &receipt); err != nil {
		t.Fatal(err)
	}
	if _, ok := receipt["hanzi"]; !ok {
		t.Fatal("final_write 回执缺 hanzi")
	}
	q, _ := receipt["quality"].(map[string]any)
	if q == nil || q["thinChapter"] == nil {
		t.Fatalf("单薄章应带 quality.thinChapter 提示: %v", receipt["quality"])
	}
	_ = root
}

func TestWenxueResolveCharacterCardLadder(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	if err := os.MkdirAll(filepath.Join(root, "角色"), 0o755); err != nil {
		t.Fatal(err)
	}
	write := func(name, body string) {
		t.Helper()
		if err := os.WriteFile(filepath.Join(root, "角色", name), []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write("舅妈.md", "# 舅妈（王秀芬）\n\n## 设定\n远房亲戚。\n")
	write("表姨.md", "## 设定\n无标题行卡。\n")
	write("舅妈的闺蜜.md", "# 舅妈的闺蜜\n\n## 设定\n另一张卡。\n")

	// ① 精确（标题全等）；② stem（文件名兜底）；③ 去括号；③b 唯一子串。
	for _, tc := range []struct{ want, expect string }{
		{"舅妈（王秀芬）", "角色/舅妈.md"},
		{"表姨", "角色/表姨.md"},    // stem 等值（无标题行）
		{"舅妈", "角色/舅妈.md"},    // 去括号等值命中 舅妈（王秀芬）
		{"闺蜜", "角色/舅妈的闺蜜.md"}, // 唯一子串（卡名=舅妈的闺蜜）
	} {
		got, err := wenxueResolveCharacterCard(root, tc.want)
		if err != nil {
			t.Fatalf("定位 %q: %v", tc.want, err)
		}
		if got != tc.expect {
			t.Fatalf("定位 %q = %s, want %s", tc.want, got, tc.expect)
		}
	}
	// 多张子串命中=歧义报名单。
	if _, err := wenxueResolveCharacterCard(root, "妈"); err == nil || !strings.Contains(err.Error(), "歧义") {
		t.Fatalf("多张命中应报歧义: %v", err)
	}
	// 全不命中=报实际卡名。
	_, err := wenxueResolveCharacterCard(root, "不存在的人")
	if err == nil || !strings.Contains(err.Error(), "舅妈（王秀芬）") {
		t.Fatalf("失败应列实际卡名: %v", err)
	}
	// 工具链贯通：character_read 按短名读到长标题卡。
	out := mustRun(t, wenxueCharacterReadTool(), `{"name":"舅妈"}`)
	if !strings.Contains(out, "王秀芬") {
		t.Fatalf("character_read 未命中去括号定位: %s", out)
	}
}

func TestWenxueChapterDeliverTool(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	mustRun(t, wenxueChapterWriteTool(),
		`{"number":3,"title":"夜访","content":"`+strings.Repeat("他敲了敲门。", 50)+`"}`)

	// 缺省落点：.gaea/exports/单章/003-夜访.md；回执给绝对路径+hanzi+阅读页声明。
	out := mustRun(t, wenxueChapterDeliverTool(), `{"number":3}`)
	var receipt map[string]any
	if err := json.Unmarshal([]byte(out), &receipt); err != nil {
		t.Fatal(err)
	}
	rel, _ := receipt["delivered"].(string)
	if !strings.Contains(filepath.ToSlash(rel), ".gaea/exports/单章/003-夜访.md") {
		t.Fatalf("交付落点不符: %v", receipt["delivered"])
	}
	if _, err := os.Stat(rel); err != nil {
		t.Fatalf("交付件未落盘: %v", err)
	}
	if h, _ := receipt["hanzi"].(float64); int(h) != 252 {
		// 252 = 250 正文 + 注入标题行「# 夜访」2 汉字（2026-12-11 第三批 #1）。
		t.Fatalf("交付回执 hanzi = %v, want 252（含标题行）", receipt["hanzi"])
	}
	if hint, _ := receipt["hint"].(string); !strings.Contains(hint, "不会收录") {
		t.Fatal("交付回执应声明阅读页不收录交付件")
	}

	// 重复交付同名=拒（宁拒不误改）。
	if _, err := wenxueChapterDeliverTool().Execute(t.Context(), json.RawMessage(`{"number":3}`)); err == nil {
		t.Fatal("交付件已存在应拒")
	}
	// 禁止写进定稿域。
	if _, err := wenxueChapterDeliverTool().Execute(t.Context(), json.RawMessage(
		`{"number":3,"output_path":"定稿/交付.md"}`)); err == nil {
		t.Fatal("交付件禁止写定稿目录")
	}
	// source=final 从定稿取源。
	if _, err := wenxueFinalWriteTool().Execute(t.Context(), json.RawMessage(
		`{"number":3,"title":"夜访","overwrite":true,"content":"`+strings.Repeat("定稿正文。", 60)+`"}`)); err != nil {
		t.Fatal(err)
	}
	out2 := mustRun(t, wenxueChapterDeliverTool(), `{"number":3,"source":"final","output_path":".gaea/exports/单章/003-夜访-定稿版.md"}`)
	var receipt2 map[string]any
	if err := json.Unmarshal([]byte(out2), &receipt2); err != nil {
		t.Fatal(err)
	}
	if src, _ := receipt2["source"].(string); src != "定稿/003-夜访.md" {
		t.Fatalf("source=final 应从定稿取源: %v", receipt2["source"])
	}
	_ = root
}

// ── wenxue_tools_warnings_test.go（移植的 5 例）────────────────────

func TestWenxueChapterFixtureFourClasses(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot("") })
	dir := filepath.Join(root, "章节")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	write := func(name, body string) {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write("001-开局.md", "正文一。")       // ① 正常编号
	write("第二章 乱入.md", "中文序号正文。") // ② 中文序号 → Number=0
	write("随笔.md", "无编号正文。")      // ③ 无编号 → Number=0
	// ④ 根目录回退另测（本例有约定目录，不回退）。

	chapters, fellBack := wenxueListChaptersWithFallback(root)
	if fellBack {
		t.Fatal("有约定章节目录不应报告回退")
	}
	if len(chapters) != 3 {
		t.Fatalf("应枚举 3 个章节文件，得 %d: %+v", len(chapters), chapters)
	}
	// 0 号组排序确定：无编号（含中文序号）排编号前，组内按文件名字节序。
	if chapters[0].Name != "第二章 乱入.md" || chapters[1].Name != "随笔.md" || chapters[2].Name != "001-开局.md" {
		t.Fatalf("0 号组应排最前且序确定: %v %v %v", chapters[0].Name, chapters[1].Name, chapters[2].Name)
	}
	if chapters[2].Number != 1 || chapters[2].Title != "开局" {
		t.Fatalf("正常编号文件应解析出 章号/标题: %+v", chapters[2])
	}
	// 告警恰好一条（未编号聚合；无回退告警），且不逐文件重复。
	w := wenxueChapterWarnings(chapters, fellBack)
	if len(w) != 1 || !strings.Contains(w[0], "2 个章节文件章号未解析") {
		t.Fatalf("章节告警应恰一条且含未编号计数: %v", w)
	}

	// 工具回执：warnings 仅非空时携带；假 dir 输入参数已删（schema 无 dir 字段）。
	tl := wenxueChapterListTool()
	if strings.Contains(tl.schema, `"dir"`) {
		t.Fatalf("chapter_list schema 不应再声明 dir 输入参数: %s", tl.schema)
	}
	out := mustRun(t, tl, `{}`)
	if !strings.Contains(out, `"warnings"`) {
		t.Fatalf("有告警时回执应携带 warnings: %s", out)
	}
}

func TestWenxueChapterRootFallbackWarning(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot("") })
	// 无任何约定章节目录：工作区根一层放一个正常编号文件。
	if err := os.WriteFile(filepath.Join(root, "003-根上.md"), []byte("根目录正文。"), 0o644); err != nil {
		t.Fatal(err)
	}
	chapters, fellBack := wenxueListChaptersWithFallback(root)
	if !fellBack {
		t.Fatal("无约定目录应报告根目录回退")
	}
	if len(chapters) != 1 || chapters[0].Number != 3 {
		t.Fatalf("根回退应枚举并解析编号: %+v", chapters)
	}
	w := wenxueChapterWarnings(chapters, fellBack)
	if len(w) != 1 || !strings.Contains(w[0], "回退扫描工作区根") {
		t.Fatalf("回退告警应恰一条: %v", w)
	}
}

func TestWenxueTimelineHeaderSkipAndWarnings(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot("") })
	dir := filepath.Join(root, "时间线")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	body := "# 时间线\n\n- 第3章 · 主角入门派\n第十二章 · 中文序号事件\n- 无锚事件行\n"
	if err := os.WriteFile(filepath.Join(dir, "时间线.md"), []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	entries := wenxueTimelineEntries(root)
	if len(entries) != 3 {
		t.Fatalf("标题行不进 events（期望 3 条，得 %d）: %+v", len(entries), entries)
	}
	// 排序=章号→文件→行：0 号组（缺锚）排最前，组内按文件行序——确定序。
	if entries[0].Chapter != 0 || entries[0].Line != 4 || entries[1].Chapter != 0 || entries[1].Line != 5 {
		t.Fatalf("0 号组应排最前且行序确定: %+v", entries)
	}
	if entries[2].Chapter != 3 || entries[2].Line != 3 {
		t.Fatalf("合法锚应解析出章 3（原第 3 行）: %+v", entries)
	}
	// 聚合告警一条，附两处 文件:行号（封顶 8 处）。
	w := wenxueTimelineWarnings(entries)
	if len(w) != 1 {
		t.Fatalf("缺锚告警应聚合一条: %v", w)
	}
	if !strings.Contains(w[0], "时间线/时间线.md:4") || !strings.Contains(w[0], "时间线/时间线.md:5") {
		t.Fatalf("告警应附 文件:行号: %s", w[0])
	}
	// 工具回执携带 warnings；stats 面同源（标题不再计成事件）。
	out := mustRun(t, wenxueTimelineReadTool(), `{}`)
	if !strings.Contains(out, `"warnings"`) || !strings.Contains(out, `"count":3`) {
		t.Fatalf("timeline_read 回执不符: %s", out)
	}
}

func TestWenxueTimelineAppendChapterHint(t *testing.T) {
	wenxueToolsTestRoot(t)
	// 缺章号：落盘成功但回执带提示（不强制必填，保留非章节事件弹性）。
	out := mustRun(t, wenxueTimelineAppendTool(), `{"text":"全书纲要注意事项。"}`)
	if !strings.Contains(out, "本章事件应传 chapter") || !strings.Contains(out, "第12章") {
		t.Fatalf("缺锚回执应带锚点提示: %s", out)
	}
	// 带章号：无提示，落盘格式为「第12章 · 事件」。
	out = mustRun(t, wenxueTimelineAppendTool(), `{"chapter":12,"text":"真相反转。"}`)
	if strings.Contains(out, "hint") {
		t.Fatalf("带锚回执不应有提示: %s", out)
	}
	b, err := os.ReadFile(filepath.Join(workRoot(), "时间线", "时间线.md"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(b), "第12章 · 真相反转。") {
		t.Fatalf("落盘格式不符: %s", string(b))
	}
}

func TestWenxueReadBodySessionFence(t *testing.T) {
	// 会话件围栏（机制层，2026-11-16 拍板「纪律引导不是强制，要分情况」）：
	// wenxueReadBody 对 .gaea/sessions/ 子树结构化拒绝，wenxue_* 读族
	// （chapter/final/character/timeline）经它统一吃到围栏。
	root := wenxueToolsTestRoot(t)
	sessions := filepath.Join(root, ".gaea", "sessions")
	if err := os.MkdirAll(sessions, 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(filepath.Join(sessions, "s.jsonl"), []byte("{}"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	_, _, err := wenxueReadBody(root, ".gaea/sessions/s.jsonl")
	if err == nil || !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("wenxueReadBody 应拒绝会话件，got %v", err)
	}
}

// ── wenxue_numeral_test.go ───────────────────────────────────────

func TestWenxueCnOrdinal(t *testing.T) {
	cases := map[int]string{
		1: "一", 9: "九", 10: "十", 11: "十一", 19: "十九",
		20: "二十", 51: "五十一", 99: "九十九",
		100: "一百", 105: "一百零五", 110: "一百一十",
		200: "二百", 999: "九百九十九",
		1000: "一千", 1001: "一千零一", 1010: "一千零一十",
		1200: "一千二百", 8051: "八千零五十一", 9999: "九千九百九十九",
	}
	for n, want := range cases {
		if got := wenxueCnOrdinal(n); got != want {
			t.Errorf("wenxueCnOrdinal(%d)=%q want %q", n, got, want)
		}
	}
	for _, n := range []int{0, -1, 10000} {
		if got := wenxueCnOrdinal(n); got != "" {
			t.Errorf("wenxueCnOrdinal(%d)=%q want 空串（超域回落阿拉伯命名）", n, got)
		}
	}
}

func TestWenxueParseCnNumber(t *testing.T) {
	cases := map[string]int{
		"三": 3, "十": 10, "十四": 14, "二十": 20, "三十四": 34,
		"九十九": 99, "一百": 100, "一百零五": 105, "一百一十": 110,
		"两百": 200, "一千二百": 1200, "两千": 2000, "八千零五十一": 8051,
	}
	for s, want := range cases {
		got, ok := wenxueParseCnNumber(s)
		if !ok || got != want {
			t.Errorf("wenxueParseCnNumber(%q)=(%d,%v) want (%d,true)", s, got, ok, want)
		}
	}
	for _, s := range []string{"", "甲", "三年五", "十十"} {
		if _, ok := wenxueParseCnNumber(s); ok {
			t.Errorf("wenxueParseCnNumber(%q) 应不成数", s)
		}
	}
}

func TestWenxueParseYearToken(t *testing.T) {
	if v, ok := wenxueParseYearToken("2024"); !ok || v != 2024 {
		t.Errorf("阿拉伯年份 2024 → (%d,%v) want (2024,true)", v, ok)
	}
	if v, ok := wenxueParseYearToken("三十四"); !ok || v != 34 {
		t.Errorf("中文年份 三十四 → (%d,%v) want (34,true)", v, ok)
	}
	if _, ok := wenxueParseYearToken("〇"); ok {
		t.Error("未收录数字应不成数")
	}
}
