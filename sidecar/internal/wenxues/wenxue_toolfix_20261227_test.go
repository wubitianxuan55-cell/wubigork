package wenxues

// wenxue_toolfix_20261227_test.go — 2026-12-27 文学场工具自测反馈批回归
// （八处小缺陷修复的正例+负例；断言按修复后现行行为）：
//
//	1 孤儿卡按主名/别名匹配（fbmy5f63s5）
//	2 显式 book 非书目录如实报错（fbmy5frv2k / fbmy5frv3z④）
//	3 timelineTail=0 明确不附、负数拒绝（fbmy5frv39）
//	4 style_report k 越界即拒（fbmy5frv3z①）
//	5 min_hanzi>max_hanzi 配置矛盾即拒（fbmy5frv3z②）
//	6 tail_chars 等负数拒绝（findings L13）
//	7 style_report baseline→baselineDelta 改名（findings L4）
//	8 character_import 报错去驱动原文（findings L7）

import (
	"database/sql"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"gaea-sidecar/internal/characterlib"
)

// wenxueFixTestBook 一本最小可检的书：3 章正文 + 角色目录（孤儿卡组 ≥3 章才检）。
func wenxueFixTestBook(t *testing.T) string {
	t.Helper()
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-开篇.md", "雨夜。崔氏立在廊下，望着庭中的积水出神。")
	writeBookFile(t, root, "章节/002-入宫.md", "昱登基那日，崔氏随驾入宫。老闻在城门外目送，久久不去。")
	writeBookFile(t, root, "章节/003-夜宴.md", "夜宴开到三更。崔氏抚琴，昱独酌，闻氏垂手立在一侧。")
	return root
}

// ① 孤儿卡：主名/别名命中即非孤儿；全键零命中仍报（附匹配键）。
func TestWenxueOrphanCardMatchesMainNameAndAlias(t *testing.T) {
	root := wenxueFixTestBook(t)
	// 崔氏（皇后）：正文只有主名「崔氏」——fbmy5f63s5 实弹形态，不再误报。
	writeBookFile(t, root, "角色/崔氏（皇后）.md", "# 崔氏（皇后）\n\n## 设定\n中宫皇后。\n\n## 当前状态\n随驾入宫。\n")
	// 闻氏（老闻家）：正文只有别名「老闻」——别名行扫出即非孤儿。
	writeBookFile(t, root, "角色/闻氏（管家）.md", "# 闻氏（管家）\n\n别名：老闻、闻管家\n\n## 设定\n老管家。\n\n## 当前状态\n城门目送。\n")
	// 昱（皇帝）：单字主名直接命中。
	writeBookFile(t, root, "角色/昱（皇帝）.md", "# 昱（皇帝）\n\n## 设定\n新君。\n\n## 当前状态\n独酌。\n")
	// 孤儿：主名与别名全书零引用——仍须报，且文案附匹配键。
	writeBookFile(t, root, "角色/路人甲（茶博士）.md", "# 路人甲（茶博士）\n\n## 设定\n茶馆博士。\n\n## 当前状态\n未出场。\n")

	out := mustRun(t, wenxueQualityCheckTool(), `{}`)
	if strings.Contains(out, "孤儿卡：《崔氏（皇后）》") {
		t.Fatalf("主名「崔氏」在正文有引用，不应报孤儿卡: %s", out)
	}
	if strings.Contains(out, "孤儿卡：《闻氏（管家）》") || strings.Contains(out, "孤儿卡：《昱（皇帝）》") {
		t.Fatalf("主名/别名命中的卡不应报孤儿卡: %s", out)
	}
	if !strings.Contains(out, "孤儿卡：《路人甲（茶博士）》") || !strings.Contains(out, "匹配键：路人甲（茶博士）、路人甲") {
		t.Fatalf("零引用卡仍应报孤儿卡并附匹配键: %s", out)
	}
}

// ① 负例：匹配键是「任一命中即非孤儿」——别名命中也不能被主名零计数吞掉。
func TestWenxueCharacterMatchKeysUnit(t *testing.T) {
	keys := wenxueCharacterMatchKeys("崔氏（皇后）", "角色/崔氏（皇后）.md", "# 崔氏（皇后）\n\n别名：皇后娘娘\n\n## 设定\nx\n")
	want := map[string]bool{"崔氏（皇后）": false, "崔氏": false, "皇后娘娘": false}
	for _, k := range keys {
		if _, ok := want[k]; ok {
			want[k] = true
		}
	}
	for k, seen := range want {
		if !seen {
			t.Fatalf("匹配键缺 %s: %v", k, keys)
		}
	}
	// 无括号备注、无别名：键=显示名一个（不重复）。
	keys2 := wenxueCharacterMatchKeys("甲乙", "角色/甲乙.md", "# 甲乙\n\n## 设定\nx\n")
	if len(keys2) != 1 || keys2[0] != "甲乙" {
		t.Fatalf("无备注卡键应为显示名单个: %v", keys2)
	}
}

// ② 显式 book 非书目录：不存在报错；存在但不像书报错；真书照常；不传 book 不收窄。
func TestWenxueQualityCheckAndBriefingRejectNonBook(t *testing.T) {
	root := t.TempDir()
	SetWorkRoot(root)
	defer SetWorkRoot("")
	// 一本真书 + 一个非书目录（含根级 md，模拟书库根 AGENTS.md 被「第 0 章」吞的形态）。
	writeBookFile(t, root, "真书/章节/001-开篇.md", "雨夜。崔氏立在廊下。")
	writeBookFile(t, root, "真书/章节/002-夜宴.md", "夜宴开到三更。")
	writeBookFile(t, root, "真书/章节/003-入宫.md", "崔氏随驾入宫。")
	writeBookFile(t, root, "真书/书籍信息.md", "# 书籍信息\n\n- 成人等级：全年龄\n")
	writeBookFile(t, root, "杂物/AGENTS.md", "# 工作区规范\n\n这不是一本书。\n")

	qc := wenxueQualityCheckTool()
	brief := wenxueBriefingTool()

	// 不存在的书名 → 报错（此前回 ok:true 全 0 组）。
	if _, err := qc.Execute(t.Context(), json.RawMessage(`{"book":"不存在的书"}`)); err == nil || !strings.Contains(err.Error(), "目录不存在") {
		t.Fatalf("quality_check 不存在的书应报错: %v", err)
	}
	if _, err := brief.Execute(t.Context(), json.RawMessage(`{"book":"不存在的书"}`)); err == nil || !strings.Contains(err.Error(), "目录不存在") {
		t.Fatalf("briefing 不存在的书应报错: %v", err)
	}
	// 存在但不像书（书库根形态的杂物目录）→ 报错，不再把根级 md 认成章节。
	if _, err := qc.Execute(t.Context(), json.RawMessage(`{"book":"杂物"}`)); err == nil || !strings.Contains(err.Error(), "不像一本书") {
		t.Fatalf("quality_check 非书目录应报错: %v", err)
	}
	if _, err := brief.Execute(t.Context(), json.RawMessage(`{"book":"杂物"}`)); err == nil || !strings.Contains(err.Error(), "不像一本书") {
		t.Fatalf("briefing 非书目录应报错: %v", err)
	}
	// 书库根本身（多书库的典型误传）→ 报错。
	if _, err := brief.Execute(t.Context(), json.RawMessage(`{"book":"`+strings.ReplaceAll(root, `\`, `\\`)+`"}`)); err == nil || !strings.Contains(err.Error(), "不像一本书") {
		t.Fatalf("briefing book=书库根应报错: %v", err)
	}
	// 正例：真书 → 两工具照常（不报错）。
	if _, err := qc.Execute(t.Context(), json.RawMessage(`{"book":"真书"}`)); err != nil {
		t.Fatalf("quality_check 真书应通过: %v", err)
	}
	outB, err := brief.Execute(t.Context(), json.RawMessage(`{"book":"真书"}`))
	if err != nil {
		t.Fatalf("briefing 真书应通过: %v", err)
	}
	if strings.Contains(outB, `"numberStyle"`) && strings.Contains(outB, `AGENTS.md`) {
		t.Fatalf("真书开场快照不应把书外 md 计进章节: %s", outB)
	}
	// 负例（不触发）：不传 book 的裸根用例维持旧行为（workFiles 观测面依赖）。
	if _, err := brief.Execute(t.Context(), nil); err != nil {
		t.Fatalf("不传 book 不应被书锚校验拦截: %v", err)
	}
}

// ③ briefing timelineTail：0=明确不附；缺省 20；负数拒绝。
func TestWenxueBriefingTimelineTailZero(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	var tl strings.Builder
	tl.WriteString("# 时间线\n\n")
	for i := 1; i <= 25; i++ {
		tl.WriteString("- 第1章 · 事件" + strings.Repeat("甲", i%5+1) + "。\n")
	}
	writeBookFile(t, root, "时间线/时间线.md", tl.String())
	writeBookFile(t, root, "章节/001-开篇.md", "雨夜。林晚握紧了刀。")
	writeBookFile(t, root, "章节/002-追查.md", "清晨，他在废料站找到了证物。")
	writeBookFile(t, root, "章节/003-收网.md", "黄昏收网，案子结了。")

	parseTL := func(out string) int {
		var rec struct {
			TimelineTail []json.RawMessage `json:"timelineTail"`
		}
		if err := json.Unmarshal([]byte(out), &rec); err != nil {
			t.Fatalf("回执解析: %v\n%s", err, out)
		}
		return len(rec.TimelineTail)
	}
	// 0 = 明确不附（此前回落缺省 20，约 2 万字白进上下文）。
	if n := parseTL(mustRun(t, wenxueBriefingTool(), `{"timelineTail":0}`)); n != 0 {
		t.Fatalf("timelineTail=0 应不附时间线，得 %d 条", n)
	}
	// 缺省 = 20。
	if n := parseTL(mustRun(t, wenxueBriefingTool(), `{}`)); n != 20 {
		t.Fatalf("timelineTail 缺省应 20 条，得 %d 条", n)
	}
	// 显式 3 = 3。
	if n := parseTL(mustRun(t, wenxueBriefingTool(), `{"timelineTail":3}`)); n != 3 {
		t.Fatalf("timelineTail=3 应 3 条，得 %d 条", n)
	}
	// 负数拒绝。
	if _, err := wenxueBriefingTool().Execute(t.Context(), json.RawMessage(`{"timelineTail":-5}`)); err == nil || !strings.Contains(err.Error(), "timelineTail") {
		t.Fatalf("timelineTail 负数应拒绝: %v", err)
	}
}

// ③ chapter_brief / chapter_read：prevTail/nextHead 负数拒绝，0 语义不变。
func TestWenxueBriefAndReadNegativeTail(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-开篇.md", "雨夜。林晚握紧了刀，刀柄红绳是妹妹编的。")
	writeBookFile(t, root, "章节/002-追查.md", "清晨，他在废料站找到了第一件证物。")
	writeBookFile(t, root, "章节/003-收网.md", "黄昏收网，案子结了。")

	// chapter_brief：负数拒绝；0=不附维持（正例）。
	if _, err := wenxueChapterBriefTool().Execute(t.Context(), json.RawMessage(`{"number":2,"prevTail":-1}`)); err == nil || !strings.Contains(err.Error(), "prevTail") {
		t.Fatalf("chapter_brief prevTail 负数应拒绝: %v", err)
	}
	if _, err := wenxueChapterBriefTool().Execute(t.Context(), json.RawMessage(`{"number":2,"nextHead":-1}`)); err == nil || !strings.Contains(err.Error(), "nextHead") {
		t.Fatalf("chapter_brief nextHead 负数应拒绝: %v", err)
	}
	out0 := mustRun(t, wenxueChapterBriefTool(), `{"number":2,"prevTail":0,"nextHead":0}`)
	if strings.Contains(out0, `"prevTail":{`) || strings.Contains(out0, `"nextHead":{`) {
		t.Fatalf("chapter_brief prevTail/nextHead=0 应不附: %s", out0)
	}
	outD := mustRun(t, wenxueChapterBriefTool(), `{"number":2}`)
	if !strings.Contains(outD, `"prevTail":{`) || !strings.Contains(outD, `"nextHead":{`) {
		t.Fatalf("chapter_brief 缺省应附前后章接口: %s", outD)
	}

	// chapter_read：负数拒绝；0=明确不附维持。
	if _, err := wenxueChapterReadTool().Execute(t.Context(), json.RawMessage(`{"number":2,"prevTail":-1}`)); err == nil || !strings.Contains(err.Error(), "prevTail") {
		t.Fatalf("chapter_read prevTail 负数应拒绝: %v", err)
	}
	if _, err := wenxueChapterReadTool().Execute(t.Context(), json.RawMessage(`{"number":2,"nextHead":-1}`)); err == nil || !strings.Contains(err.Error(), "nextHead") {
		t.Fatalf("chapter_read nextHead 负数应拒绝: %v", err)
	}
	outP0 := mustRun(t, wenxueChapterReadTool(), `{"number":2,"prevTail":0}`)
	if strings.Contains(outP0, `"prevTail":{`) {
		t.Fatalf("chapter_read prevTail=0 应明确不附（R-01 维持）: %s", outP0)
	}
}

// ④ style_report k 越界即拒；0=缺省；合法范围照常。
func TestWenxueStyleReportKBounds(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-开篇.md", "雨停了。风起了。他走了。灯灭了。他推开那扇破门走进屋里。突然下起了雨。")

	sr := wenxueStyleReportTool()
	for _, k := range []int{5, 1, -2, 9} {
		args, _ := json.Marshal(map[string]any{"mode": "ngram", "number": 1, "k": k})
		if _, err := sr.Execute(t.Context(), args); err == nil || !strings.Contains(err.Error(), "2~4") {
			t.Fatalf("ngram k=%d 越界应拒绝: %v", k, err)
		}
		args, _ = json.Marshal(map[string]any{"mode": "sentence", "number": 1, "k": k})
		if _, err := sr.Execute(t.Context(), args); err == nil || !strings.Contains(err.Error(), "2~4") {
			t.Fatalf("sentence k=%d 越界应拒绝: %v", k, err)
		}
	}
	// 合法范围与缺省照常（正例）。
	for _, k := range []int{0, 2, 4} {
		args, _ := json.Marshal(map[string]any{"mode": "ngram", "number": 1, "k": k})
		if _, err := sr.Execute(t.Context(), args); err != nil {
			t.Fatalf("ngram k=%d 应通过: %v", k, err)
		}
	}
	// 负例（不触发）：macro 模式不消费 k，传越界值不拦（k 仅 ngram/sentence 语义）。
	argsM, _ := json.Marshal(map[string]any{"mode": "macro", "k": 7})
	if _, err := sr.Execute(t.Context(), argsM); err != nil {
		t.Fatalf("macro 模式不应校验 k: %v", err)
	}
}

// ⑤ min_hanzi>max_hanzi 配置矛盾即拒（写/补丁/预检三面 + dry_run 同拒）。
func TestWenxueHanziBoundsConflictRejected(t *testing.T) {
	_ = wenxueToolsTestRoot(t) // 只用其 SetWorkRoot 临时根（本测不触盘面路径断言）
	content := strings.Repeat("这是一段足够长的测试正文。", 30)

	cw := wenxueChapterWriteTool()
	args, _ := json.Marshal(map[string]any{"number": 1, "title": "开局", "content": content, "min_hanzi": 5000, "max_hanzi": 3000})
	if _, err := cw.Execute(t.Context(), args); err == nil || !strings.Contains(err.Error(), "min 不得大于 max") {
		t.Fatalf("chapter_write min>max 应拒绝: %v", err)
	}
	// dry_run 同拒（配置错误不等正文判定）。
	argsDry, _ := json.Marshal(map[string]any{"number": 1, "title": "开局", "content": content, "min_hanzi": 5000, "max_hanzi": 3000, "dry_run": true})
	if _, err := cw.Execute(t.Context(), argsDry); err == nil || !strings.Contains(err.Error(), "min 不得大于 max") {
		t.Fatalf("chapter_write dry_run min>max 应拒绝: %v", err)
	}
	// 负例：min≤max 照常通过（这里落一章供 patch/count 用）。
	argsOK, _ := json.Marshal(map[string]any{"number": 1, "title": "开局", "content": content, "min_hanzi": 100, "max_hanzi": 5000})
	if _, err := cw.Execute(t.Context(), argsOK); err != nil {
		t.Fatalf("min≤max 不应拒绝: %v", err)
	}

	// chapter_patch 与 wenxue_count 同面拒。
	revArgs, _ := json.Marshal(map[string]any{"number": 1, "summary_only": true})
	outRev := mustRun(t, wenxueChapterReadTool(), string(revArgs))
	var rev struct {
		Revision string `json:"revision"`
	}
	if err := json.Unmarshal([]byte(outRev), &rev); err != nil {
		t.Fatalf("revision 解析: %v", err)
	}
	patchArgs, _ := json.Marshal(map[string]any{"number": 1, "expectedRevision": rev.Revision,
		"edits": []any{map[string]any{"old": "足够长", "new": "足够短"}}, "min_hanzi": 9000, "max_hanzi": 100})
	if _, err := wenxueChapterPatchTool().Execute(t.Context(), patchArgs); err == nil || !strings.Contains(err.Error(), "min 不得大于 max") {
		t.Fatalf("chapter_patch min>max 应拒绝: %v", err)
	}
	countArgs, _ := json.Marshal(map[string]any{"content": content, "min_hanzi": 9000, "max_hanzi": 100})
	if _, err := wenxueCountTool().Execute(t.Context(), countArgs); err == nil || !strings.Contains(err.Error(), "min 不得大于 max") {
		t.Fatalf("wenxue_count min>max 应拒绝: %v", err)
	}
	// 负例：wenxue_count min≤max 照常。
	countOK, _ := json.Marshal(map[string]any{"content": content, "min_hanzi": 100, "max_hanzi": 9000})
	if _, err := wenxueCountTool().Execute(t.Context(), countOK); err != nil {
		t.Fatalf("wenxue_count min≤max 不应拒绝: %v", err)
	}
}

// ⑥ chapter_read 轻读三件负数拒绝；0=不截（回全文）。
func TestWenxueChapterReadNegativeLightRead(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	body := strings.Repeat("雨夜巷口路灯忽明忽暗。", 20)
	writeBookFile(t, root, "章节/001-开篇.md", "# 开篇\n\n"+body)

	cr := wenxueChapterReadTool()
	for _, p := range []string{"tail_chars", "head_chars", "max_chars"} {
		args, _ := json.Marshal(map[string]any{"number": 1, p: -1})
		if _, err := cr.Execute(t.Context(), args); err == nil || !strings.Contains(err.Error(), "负数无效") {
			t.Fatalf("%s=-1 应拒绝: %v", p, err)
		}
	}
	// 0 = 不截（回全文，无 truncated 标记）——语义写进描述，行为不变。
	out0 := mustRun(t, cr, `{"number":1,"tail_chars":0,"head_chars":0,"max_chars":0}`)
	if strings.Contains(out0, `"truncated":true`) {
		t.Fatalf("三件全 0 应回全文不带 truncated: %s", out0)
	}
	if !strings.Contains(out0, "雨夜巷口") {
		t.Fatalf("全 0 应回全文: %s", out0)
	}
	// 正例：tail_chars=10 截尾带 truncated。
	outT := mustRun(t, cr, `{"number":1,"tail_chars":10}`)
	if !strings.Contains(outT, `"truncated":true`) {
		t.Fatalf("tail_chars=10 应截尾带 truncated: %s", outT)
	}
}

// ⑦ baseline 字段改名 baselineDelta（内容是与基线的差值）。
func TestWenxueStyleReportBaselineDeltaKey(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "章节/001-开篇.md", "雨停了。风起了。他走了。灯灭了。他推门进屋。")
	writeBookFile(t, root, "章节/002-追查.md", "清晨。废料站。证物。雨衣。旧账。")

	sr := wenxueStyleReportTool()
	if _, err := sr.Execute(t.Context(), json.RawMessage(`{"save_baseline":true}`)); err != nil {
		t.Fatalf("存基线: %v", err)
	}
	out := mustRun(t, sr, `{}`)
	if !strings.Contains(out, `"baselineDelta"`) {
		t.Fatalf("对比回执应带 baselineDelta: %s", out)
	}
	if strings.Contains(out, `"baseline":`) {
		t.Fatalf("旧键 baseline 应已退役: %s", out)
	}
	// 差值语义：同内容重跑，句均长差值应≈0（不是基线本体）。
	var rec struct {
		Summary struct {
			AvgSentenceLen float64 `json:"avgSentenceLen"`
		} `json:"summary"`
		BaselineDelta struct {
			AvgSentenceLen float64 `json:"avgSentenceLen"`
		} `json:"baselineDelta"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatalf("回执解析: %v\n%s", err, out)
	}
	if diff := rec.Summary.AvgSentenceLen - rec.BaselineDelta.AvgSentenceLen; diff < -1e9 || diff > 1e9 {
		t.Fatalf("baselineDelta 应为差值（接近 0），得 summary=%v delta=%v", rec.Summary.AvgSentenceLen, rec.BaselineDelta.AvgSentenceLen)
	}
}

// charlibReducedSchema 列子集的 characters 表（缺 tts_* 四列）——模拟宿主库
// 版本落后于旁车读列序：List 的 SELECT 必败，驱动原文是
// 「SQL logic error: no such column: COALESCE(tts_voice_id,”) (1)」——findings L7
// 的实弹形态（查询片段直接进模型上下文）。
const charlibReducedSchema = `CREATE TABLE characters (
	id TEXT PRIMARY KEY, name TEXT, kind TEXT, gender TEXT, age TEXT, tags TEXT,
	portrait_url TEXT, reference_images TEXT, gallery_images TEXT, reference_scores TEXT,
	role_type TEXT, personality TEXT, background TEXT, appearance TEXT, figure TEXT,
	motivation TEXT, arc TEXT, status TEXT, notes TEXT, dialogue_samples TEXT,
	chat_enabled INTEGER DEFAULT 0, dims TEXT DEFAULT '', voice_guide TEXT, behavior_rules TEXT,
	emotion_logic TEXT, hidden_persona TEXT, hidden INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT
)`

// ⑧ character_import 库侧故障报人话，不吐驱动原文（SQL/查询片段不出现在文案）。
func TestWenxueCharacterImportHumanError(t *testing.T) {
	_ = wenxueToolsTestRoot(t) // 只用其 SetWorkRoot 临时根（导入目标是角色库，非书盘）
	// 库结构不匹配（缺列）——驱动查询必败，此前报错文案透传驱动原文（含 SQL 片段）。
	libDir := filepath.Join(os.TempDir(), "gaea-wenxue-charlib-fix1227-"+t.Name())
	_ = os.RemoveAll(libDir)
	if err := os.MkdirAll(libDir, 0o755); err != nil {
		t.Fatal(err)
	}
	dbPath := filepath.Join(libDir, "characterlib.db")
	seed, err := sql.Open("sqlite", dbPath)
	if err != nil {
		t.Fatalf("缺列库打开失败: %v", err)
	}
	if _, err := seed.Exec(charlibReducedSchema); err != nil {
		t.Fatalf("缺列库建表失败: %v", err)
	}
	prevLib, prevSeed := CharLib, seedDB
	CharLib = characterlib.NewStore(dbPath)
	seedDB = seed
	t.Cleanup(func() {
		_ = seed.Close()
		_ = CharLib.Close()
		CharLib, seedDB = prevLib, prevSeed
		for i := 0; i < 10; i++ {
			if os.RemoveAll(libDir) == nil {
				break
			}
		}
	})

	imp := wenxueCharacterImportTool()
	_, errByName := imp.Execute(t.Context(), json.RawMessage(`{"name":"崔氏"}`))
	if errByName == nil {
		t.Fatal("缺列库按名导入应报错")
	}
	msg := errByName.Error()
	for _, banned := range []string{"SELECT", "COALESCE", "SQL logic error", "no such column"} {
		if strings.Contains(msg, banned) {
			t.Fatalf("报错不应含驱动原文/SQL 片段（%q）: %s", banned, msg)
		}
	}
	if !strings.Contains(msg, "崔氏") || !strings.Contains(msg, "失败") || !strings.Contains(msg, "重试") {
		t.Fatalf("报错应说清哪张卡、什么原因、怎么改: %s", msg)
	}
	_, errByID := imp.Execute(t.Context(), json.RawMessage(`{"id":"char-001"}`))
	if errByID == nil {
		t.Fatal("缺列库按 id 导入应报错")
	}
	msgID := errByID.Error()
	if strings.Contains(msgID, "SQL logic error") || strings.Contains(msgID, "SELECT") || strings.Contains(msgID, "COALESCE") {
		t.Fatalf("按 id 报错不应含驱动原文: %s", msgID)
	}

	// 负例（不触发）：库正常时的既有文案不变——无命中仍报「角色库无」，
	// 不被人话化改口。
	libDir2 := filepath.Join(os.TempDir(), "gaea-wenxue-charlib-fix1227b-"+t.Name())
	_ = os.RemoveAll(libDir2)
	if err := os.MkdirAll(libDir2, 0o755); err != nil {
		t.Fatal(err)
	}
	dbPath2 := filepath.Join(libDir2, "characterlib.db")
	seed2, err := sql.Open("sqlite", dbPath2)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := seed2.Exec(charlibSeedSchema); err != nil {
		t.Fatalf("播种建表失败: %v", err)
	}
	prevLib2 := CharLib
	CharLib = characterlib.NewStore(dbPath2)
	t.Cleanup(func() {
		_ = seed2.Close()
		_ = CharLib.Close()
		CharLib = prevLib2
		for i := 0; i < 10; i++ {
			if os.RemoveAll(libDir2) == nil {
				break
			}
		}
	})
	_, errMiss := imp.Execute(t.Context(), json.RawMessage(`{"name":"不存在的人"}`))
	if errMiss == nil || !strings.Contains(errMiss.Error(), "角色库无") {
		t.Fatalf("正常库无命中文案应维持: %v", errMiss)
	}
}
