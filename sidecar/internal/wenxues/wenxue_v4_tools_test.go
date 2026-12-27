package wenxues

// wenxue_v4_tools_test.go — V4 internal/app/wenxue_tools_test.go 的移植件
// （2026-12-27 测试移植批；测试函数名与 V4 原样保留，对账按名）。
//
// 对 V4 的机械改写（只动测试台，不动断言口径）：
//   - V4 测试台靠 GAEA_TUWEN_ROOT 环境变量锚临时工作空间 → V5 旁车没有该缝，
//     改 SetWorkRoot(t.TempDir())（V5 的包级工作区根注入缝，anchor_test.go 同款）；
//   - V4 写族没有书锚检查，V5 有（多书书库不传 book 即拒）——测试台预建 章节/
//     让临时根构成「旧式单书工作区」（wenxueRootLooksLikeBook=true），V4 断言
//     与落盘路径照旧成立；
//   - wenxueCharacterListTool 在 V5 不收 App 参数（charLib 是包级 CharLib 缝）。
//
// 两个 V4 用例不随移植（宿主壳接线，V5 无对应物）：TestWenxueCreateNovelScaffoldsFinalDir
// （建书 App 方法）、TestWenxueBaseToolsImageGenWorkTagged（image_gen 装配面）——
// 处置登记见 sidecar/v4-test-ledger.d/wenxues.json。

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func wenxueToolsTestRoot(t *testing.T) string {
	t.Helper()
	root := t.TempDir()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot("") })
	// 旧式单书工作区：根下直接有 章节/（V5 写锚检查据此放行不带 book 的写入）
	if err := os.MkdirAll(filepath.Join(root, "章节"), 0o755); err != nil {
		t.Fatal(err)
	}
	return root
}

func mustRun(t *testing.T, tool *wenxueTool, args string) string {
	t.Helper()
	out, err := tool.Execute(t.Context(), json.RawMessage(args))
	if err != nil {
		t.Fatalf("%s 执行失败: %v", tool.name, err)
	}
	return out
}

func TestWenxueChapterWriteListReadFlow(t *testing.T) {
	root := wenxueToolsTestRoot(t)

	// 新建第一章
	mustRun(t, wenxueChapterWriteTool(), `{"number":1,"title":"开局","content":"雨夜。巷口的路灯忽明忽暗。他握紧了刀。"}`)
	// 同号写入沿用原文件名（保命名），overwrite=false 已存在即拒
	if _, err := wenxueChapterWriteTool().Execute(t.Context(), json.RawMessage(`{"number":1,"content":"覆盖尝试"}`)); err == nil {
		t.Fatal("overwrite=false 对已存在章节应拒绝")
	}
	mustRun(t, wenxueChapterWriteTool(), `{"number":1,"content":"雨夜。巷口的路灯忽明忽暗。他握紧了刀，刀柄上的红绳是他妹妹编的。","overwrite":true}`)
	// 第二章（衔接提示带第一章）
	out := mustRun(t, wenxueChapterWriteTool(), `{"number":2,"title":"追查","content":"第二天清晨，他在废料站找到了第一件证物。"}`)
	if !wenxueContains(out, "001-开局.md") {
		t.Fatalf("第二章回执应带衔接提示（含第一章文件名）: %s", out)
	}

	// 清单：解析+排序+字数
	list := mustRun(t, wenxueChapterListTool(), `{}`)
	if !wenxueContains(list, `"count":2`) || !wenxueContains(list, `001-开局.md`) || !wenxueContains(list, `002-追查.md`) {
		t.Fatalf("章节清单不符: %s", list)
	}

	// 读取：number 定位 + prevTail
	read := mustRun(t, wenxueChapterReadTool(), `{"number":2}`)
	if !wenxueContains(read, "证物") || !wenxueContains(read, "prevTail") {
		t.Fatalf("章节读取缺正文或衔接段: %s", read)
	}

	_ = root
}

func TestWenxueChapterWriteReportsCountRuleAndWorkspaceInvalidation(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	out := mustRun(t, wenxueChapterWriteTool(), `{"number":1,"title":"口径","content":"雨夜。\n风停了。"}`)
	var receipt struct {
		NonSpaceChars int    `json:"nonSpaceChars"`
		ContentChars  int    `json:"contentChars"`
		NonSpaceBody  int    `json:"nonSpaceCharsBody"`
		WordCountRule string `json:"wordCountRule"`
	}
	if err := json.Unmarshal([]byte(out), &receipt); err != nil {
		t.Fatalf("章节回执不是 JSON: %v\n%s", err, out)
	}
	// title 自动补标题行（2026-12-11 第三批 #1）：全文口径含「# 口径」行
	// （nonSpaceChars 10=3+7、chars 14=6+8）；正文口径恒 7。
	// V4 断言 json 字段 words/wordsBody → V5 nonSpaceChars/nonSpaceCharsBody，
	// 规则文案里的 contentChars → nonSpaceChars；依据：wenxue_tools.go 写回执
	// W-04 注释（第四批：顶层 words→nonSpaceChars，字面不再像汉字数）。
	if receipt.NonSpaceChars != 10 || receipt.ContentChars != 14 {
		t.Fatalf("字数口径不符: nonSpaceChars=%d contentChars=%d, want 10/14（含注入标题行）", receipt.NonSpaceChars, receipt.ContentChars)
	}
	if receipt.NonSpaceBody != 7 {
		t.Fatalf("正文口径 nonSpaceCharsBody = %d, want 7（不含标题行）", receipt.NonSpaceBody)
	}
	if !wenxueContains(receipt.WordCountRule, "非空白") || !wenxueContains(receipt.WordCountRule, "nonSpaceChars") {
		t.Fatalf("回执必须说明计数规则: %q", receipt.WordCountRule)
	}

	paths := wenxueChapterWriteTool().CachePaths(nil)
	if len(paths) != 1 || filepath.Clean(paths[0]) != filepath.Clean(root) {
		t.Fatalf("图文写工具应失效整本工作区缓存: %v (root=%s)", paths, root)
	}
}

func TestWenxueCharacterWriteAutoTitle(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	out := mustRun(t, wenxueCharacterWriteTool(), `{"name":"林晚","content":"设定：法医，32 岁。"}`)
	if !wenxueContains(out, "林晚.md") {
		t.Fatalf("角色卡落点不符: %s", out)
	}
	// 已存在拒
	if _, err := wenxueCharacterWriteTool().Execute(t.Context(), json.RawMessage(`{"name":"林晚","content":"改动"}`)); err == nil {
		t.Fatal("overwrite=false 对已存在角色卡应拒绝")
	}
	// 清单可见 + 名称取自首行标题
	list := mustRun(t, wenxueCharacterListTool(), `{}`)
	if !wenxueContains(list, `"name":"林晚"`) {
		t.Fatalf("角色清单缺林晚: %s", list)
	}
	_ = root
}

func TestWenxueTimelineAppendReadParse(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	mustRun(t, wenxueTimelineAppendTool(), `{"chapter":1,"text":"巷口初遇尸体。"}`)
	mustRun(t, wenxueTimelineAppendTool(), `{"chapter":2,"text":"废料站找到证物。"}`)
	mustRun(t, wenxueTimelineAppendTool(), `{"chapter":12,"text":"真相反转。"}`)

	// 全量读（章节序）
	all := mustRun(t, wenxueTimelineReadTool(), `{}`)
	if !wenxueContains(all, "真相反转") || !wenxueContains(all, `"count":3`) {
		t.Fatalf("时间线全量读不符: %s", all)
	}
	// since 过滤：第 12 章起只剩 1 条
	since := mustRun(t, wenxueTimelineReadTool(), `{"sinceChapter":12}`)
	if !wenxueContains(since, "真相反转") || wenxueContains(since, "巷口初遇") {
		t.Fatalf("sinceChapter 过滤不符: %s", since)
	}
	_ = root
}

func TestWenxueStatsSnapshot(t *testing.T) {
	wenxueToolsTestRoot(t)
	mustRun(t, wenxueChapterWriteTool(), `{"number":1,"title":"开局","content":"雨夜。"}`)
	mustRun(t, wenxueCharacterWriteTool(), `{"name":"林晚","content":"设定。"}`)
	mustRun(t, wenxueTimelineAppendTool(), `{"chapter":1,"text":"开局事件。"}`)
	stats := mustRun(t, wenxueStatsTool(), `{}`)
	for _, want := range []string{`"chapterCount":1`, `"characterCards":1`, `"timelineEvents":1`, `"settingFiles":0`} {
		if !wenxueContains(stats, want) {
			t.Fatalf("统计快照缺 %s: %s", want, stats)
		}
	}
}

func TestWenxueFinalDomainIsolation(t *testing.T) {
	wenxueToolsTestRoot(t)
	// 定稿写入（final_write 建目录+落盘）
	mustRun(t, wenxueFinalWriteTool(), `{"number":1,"title":"开局","content":"发布稿：雨夜。"}`)
	// 章节工具拒写定稿目录（防草稿入库）
	if _, err := wenxueChapterWriteTool().Execute(t.Context(), json.RawMessage(`{"path":"定稿/001-开局.md","content":"草稿误入"}`)); err == nil {
		t.Fatal("章节工具写定稿目录应被拒绝（域隔离）")
	}
	// 定稿工具拒写定稿目录之外
	if _, err := wenxueFinalWriteTool().Execute(t.Context(), json.RawMessage(`{"path":"章节/001-开局.md","content":"越域"}`)); err == nil {
		t.Fatal("定稿工具写章节目录应被拒绝（域隔离）")
	}
	// 清单/读取只在定稿域
	list := mustRun(t, wenxueFinalListTool(), `{}`)
	if !wenxueContains(list, `"count":1`) {
		t.Fatalf("定稿清单应含 1 章: %s", list)
	}
	read := mustRun(t, wenxueFinalReadTool(), `{"number":1}`)
	if !wenxueContains(read, "发布稿：雨夜。") {
		t.Fatalf("定稿读取不符: %s", read)
	}
}

func TestWenxueToolsRejectPathEscape(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	// V4 断言原样（穿越路径必须拒）。2026-12-27 审计：本测试随 V4 测试移植回来时
	// 钉出 V5 缺口——chapter_write 对相对 `..` 穿越不拒（seams.go wxResolve 注释声称的
	// 「调用方 Within 判定」在四个写入点与读入口都没写）。现收在 wxResolve：相对路径
	// 越出 root 即拒；绝对路径照旧直通（V5 声明偏离：显式意图）。
	_, werr := wenxueChapterWriteTool().Execute(t.Context(), json.RawMessage(`{"path":"../逃逸.md","content":"x"}`))
	if werr == nil {
		t.Fatal("穿越路径写入应被拒绝")
	}
	if !wenxueContains(werr.Error(), "穿越") {
		t.Fatalf("拒绝文案应点明 .. 穿越，got: %v", werr)
	}
	if _, serr := os.Stat(filepath.Join(filepath.Dir(root), "逃逸.md")); serr == nil {
		t.Fatal("穿越写入不得在书目录之外落盘")
	}
	if _, rerr := wenxueChapterReadTool().Execute(t.Context(), json.RawMessage(`{"path":"../../外部.md"}`)); rerr == nil {
		t.Fatal("穿越路径读取应被拒绝")
	}
	// 其余三个自由路径写入点同闸（此前同样没判）：一律拒、书外不落盘。
	if _, err := wenxueCharacterWriteTool().Execute(t.Context(), json.RawMessage(`{"name":"x","path":"../角色卡.md","content":"x","overwrite":true}`)); err == nil {
		t.Fatal("character_write 穿越路径应被拒绝")
	}
	if _, err := os.Stat(filepath.Join(filepath.Dir(root), "角色卡.md")); err == nil {
		t.Fatal("character_write 不得在书目录之外落盘")
	}
	if _, err := wenxueTimelineAppendTool().Execute(t.Context(), json.RawMessage(`{"text":"x","file":"../时间线.md"}`)); err == nil {
		t.Fatal("timeline_append 穿越路径应被拒绝")
	}
	if _, err := os.Stat(filepath.Join(filepath.Dir(root), "时间线.md")); err == nil {
		t.Fatal("timeline_append 不得在书目录之外落盘")
	}
	mustRun(t, wenxueChapterWriteTool(), `{"number":1,"title":"开局","content":"雨夜。"}`)
	if _, err := wenxueChapterPatchTool().Execute(t.Context(), json.RawMessage(`{"path":"../逃逸.md","old":"x","new":"y","expectedRevision":"deadbeef"}`)); err == nil {
		t.Fatal("chapter_patch 穿越路径应被拒绝")
	}
	// 正向对照：书内绝对路径照常可写、按书内相对路径可读——闸只拦 `..` 穿越。
	inRoot := filepath.ToSlash(filepath.Join(root, "正文", "正常.md"))
	mustRun(t, wenxueChapterWriteTool(), `{"path":"`+inRoot+`","content":"绝对路径在书内"}`)
	if b, _, err := wenxueReadBody(root, "正文/正常.md"); err != nil || b != "绝对路径在书内" {
		t.Fatalf("书内绝对路径应照常写入并可读: %q err=%v", b, err)
	}
}

func TestWenxueCandidateWriteAndPromote(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	mustRun(t, wenxueChapterWriteTool(), `{"number":1,"title":"断点","content":"雨停在凌晨。"}`)

	candidateOut := mustRun(t, wenxueCandidateWriteTool(), `{"number":1,"label":"A","content":"候选甲：他停在门前。"}`)
	var candidate struct {
		Path     string `json:"candidate"`
		Revision string `json:"revision"`
	}
	if err := json.Unmarshal([]byte(candidateOut), &candidate); err != nil {
		t.Fatal(err)
	}
	mustRun(t, wenxueCandidateWriteTool(), `{"number":1,"label":"B","content":"候选乙：他转身离开。"}`)
	if !wenxueContains(candidate.Path, "章节/候选/001-断点/A.md") {
		t.Fatalf("候选落点不符: %s", candidate.Path)
	}
	promoteOut := mustRun(t, wenxueCandidatePromoteTool(), `{"candidatePath":"`+candidate.Path+`","expectedRevision":"`+candidate.Revision+`"}`)
	if !wenxueContains(promoteOut, "archivedPrevious") {
		t.Fatalf("提升回执缺旧稿归档: %s", promoteOut)
	}
	chapterBody, _, err := wenxueReadBody(root, "章节/001-断点.md")
	if err != nil || chapterBody != "候选甲：他停在门前。" {
		t.Fatalf("提升后正文不符: %q err=%v", chapterBody, err)
	}
	archives, err := filepath.Glob(filepath.Join(root, "章节", "候选", "001-断点", "原稿-*.md"))
	if err != nil || len(archives) != 1 {
		t.Fatalf("旧正文应归档一份，got=%v err=%v", archives, err)
	}
	archived, err := os.ReadFile(archives[0])
	if err != nil || !wenxueContains(string(archived), "雨停在凌晨。") {
		t.Fatalf("归档旧稿内容不符: %q err=%v", archived, err)
	}
}

func wenxueContains(s, sub string) bool {
	return len(s) >= len(sub) && (func() bool {
		for i := 0; i+len(sub) <= len(s); i++ {
			if s[i:i+len(sub)] == sub {
				return true
			}
		}
		return false
	})()
}

// TestWenxueWriteFence 写侧会话件围栏（2026-11-17 审查批2 刀2）：写族自由
// path 参数不得落 .gaea/sessions/（读侧 wenxueReadBody 围栏的对称面）。
func TestWenxueWriteFence(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	if err := os.MkdirAll(filepath.Join(root, ".gaea", "sessions"), 0o755); err != nil {
		t.Fatal(err)
	}

	if _, err := wenxueChapterWriteTool().Execute(t.Context(), json.RawMessage(
		`{"path":".gaea/sessions/evil.md","content":"污染"}`)); err == nil || !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("chapter_write 写会话件应被围栏拒绝，got %v", err)
	}
	if _, err := wenxueTimelineAppendTool().Execute(t.Context(), json.RawMessage(
		`{"text":"测试事件","file":".gaea/sessions/evil.jsonl"}`)); err == nil || !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("timeline_append 追加会话件应被围栏拒绝，got %v", err)
	}
	if _, err := wenxueCharacterWriteTool().Execute(t.Context(), json.RawMessage(
		`{"name":"测试","content":"测试卡","path":".gaea/sessions/evil.md"}`)); err == nil || !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("character_write 写会话件应被围栏拒绝，got %v", err)
	}
	// 正常路径不误伤：写常规目录成功。
	mustRun(t, wenxueTimelineAppendTool(), `{"text":"开局遇袭"}`)
}

// TestWenxueChapterWriteGuards 章节写入双闸（2026-11-17 审查批3）：
// 候选域对称闸（防 overwrite 绕过 candidate overwrite 闸）+000-未命名闸。
func TestWenxueChapterWriteGuards(t *testing.T) {
	_ = wenxueToolsTestRoot(t)
	if _, err := wenxueChapterWriteTool().Execute(t.Context(), json.RawMessage(
		`{"path":"章节/候选/001-雾港夜航/A.md","content":"候选"}`)); err == nil || !strings.Contains(err.Error(), "候选稿域") {
		t.Fatalf("chapter_write 写候选域应被拒，got %v", err)
	}
	if _, err := wenxueChapterWriteTool().Execute(t.Context(), json.RawMessage(
		`{"content":"正文"}`)); err == nil || !strings.Contains(err.Error(), "无法命名") {
		t.Fatalf("path 缺省且无号无题应显式报错（不再落 000-未命名.md），got %v", err)
	}
}

// TestWenxueQualityCheck 质检族（2026-11-17 审查批8 开工）：五组确定性体检
// 全链——跳号/重号/未编号、角色卡缺节与自由格式、时间线未锚、设定空文档/
// 无标题、孤儿候选；空工作区=groups 空（体检通过）。
func TestWenxueQualityCheck(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	write := func(rel, body string) {
		t.Helper()
		abs := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(abs, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	// 章节：001 → 003（跳号）、005 两个（重号）、序章（未编号）。
	write("章节/001-开篇.md", "# 第一章 开篇\n\n雨夜。")
	write("章节/003-追查.md", "# 第三章 追查\n\n清晨。")
	write("章节/005-初见.md", "# 第五章 初见\n\n黄昏。")
	write("章节/005-重逢.md", "# 第五章 重逢\n\n入夜。")
	write("章节/序章.md", "# 序章\n\n之前。")
	// 角色卡：缺节卡 + 自由格式卡。
	write("角色/沈青梧.md", "# 沈青梧\n\n## 设定\n\n守夜人。\n\n## 外貌\n\n短发。\n")
	write("角色/自由卡.md", "# 自由卡\n\n随手记的一段人物小传，没有节结构。\n")
	// 时间线：一锚一未锚。
	write("时间线/时间线.md", "# 时间线\n\n- 第1章 · 沈青梧抵达雾港。\n- 遇袭（未锚）。\n")
	// 设定：空文档 + 无标题。
	write("设定/空文档.md", "")
	write("设定/无标题.md", "随手写的设定片段，没有一级标题。")
	// 孤儿候选：stem 不在章节清单。
	write("章节/候选/不存在章/A.md", "候选内容")

	out := mustRun(t, wenxueQualityCheckTool(), `{}`)
	var resp struct {
		Ok     bool `json:"ok"`
		Groups []struct {
			Name     string `json:"name"`
			Severity string `json:"severity"`
			Count    int    `json:"count"`
			Items    []struct {
				Path    string `json:"path"`
				Message string `json:"message"`
			} `json:"items"`
		} `json:"groups"`
	}
	if err := json.Unmarshal([]byte(out), &resp); err != nil {
		t.Fatalf("回执解析: %v\n%s", err, out)
	}
	if !resp.Ok {
		t.Fatal("ok 应为 true")
	}
	groupMsg := func(gName string) []string {
		for _, g := range resp.Groups {
			if g.Name == gName {
				var msgs []string
				for _, it := range g.Items {
					msgs = append(msgs, it.Message)
				}
				return msgs
			}
		}
		return nil
	}
	if g := groupMsg("章节编号"); len(g) < 3 {
		t.Fatalf("章节编号应报跳号/重号/未编号 ≥3 条，got %v（回执 %s）", g, out)
	}
	if g := groupMsg("角色卡"); len(g) != 2 {
		t.Fatalf("角色卡应报缺节+自由格式 2 条，got %v", g)
	}
	if g := groupMsg("时间线"); len(g) != 1 {
		t.Fatalf("时间线应报未锚 1 条，got %v", g)
	}
	if g := groupMsg("设定"); len(g) != 2 {
		t.Fatalf("设定应报空文档+无标题 2 条，got %v", g)
	}
	if g := groupMsg("孤儿候选"); len(g) != 1 {
		t.Fatalf("孤儿候选应报 1 条，got %v", g)
	}

	// 空工作区：全绿=groups 空。
	emptyRoot := t.TempDir()
	SetWorkRoot(emptyRoot)
	out2 := mustRun(t, wenxueQualityCheckTool(), `{}`)
	if strings.Contains(out2, `"name"`) {
		t.Fatalf("空工作区体检应全绿（groups 空），got %s", out2)
	}
}

// TestWenxueStyleReport 文风族（2026-11-17 审查批9 开工）：确定性指标全链——
// 双章对照（对话占比差异）+基线保存与差值回附+单章口径 topStarts。
func TestWenxueStyleReport(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	write := func(rel, body string) {
		t.Helper()
		abs := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(abs, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	// 001：长句、无对话、带叹号；002：对话密集、短句。
	write("章节/001-长句.md", "# 第一章 长句\n\n他沿着长街一路向北走过了三座桥两道巷还在雨里站了很久很久才终于想起了那年冬天她说过的话。\n\n夜色像一张巨大的网把这个城市所有没有说完的话都收进了看不见的口袋里沉甸甸地压在每一个赶路人的肩上。\n")
	write("章节/002-对话.md", "# 第二章 对话\n\n「你到底去不去？」\n\n「去。」\n\n「什么时候动身？」\n\n「明早就走！」\n\n「那你到底想清楚了没有？路上小心。」\n")

	// 全书口径：两行 + 各指标在位。
	out := mustRun(t, wenxueStyleReportTool(), `{}`)
	var resp struct {
		Ok       bool `json:"ok"`
		Chapters []struct {
			Path           string  `json:"path"`
			Number         int     `json:"number"`
			DialogueRatio  float64 `json:"dialogueRatio"`
			AvgSentenceLen float64 `json:"avgSentenceLen"`
		} `json:"chapters"`
		Summary struct {
			Chapters       int     `json:"chapters"`
			AvgSentenceLen float64 `json:"avgSentenceLen"`
			DialogueRatio  float64 `json:"dialogueRatio"`
		} `json:"summary"`
		BaselineSaved string `json:"baselineSaved"`
		// V5 差异依据：2026-12-27 反馈批 findings L4——baseline 字段内容实为与基线
		// 的差值，改名 baselineDelta 如实；断言随 V5 现行行为（V4 原件读 baseline）。
		BaselineDelta map[string]interface{} `json:"baselineDelta"`
		TopStarts     []struct {
			Start string `json:"start"`
			Count int    `json:"count"`
		} `json:"topStarts"`
	}
	if err := json.Unmarshal([]byte(out), &resp); err != nil {
		t.Fatalf("回执解析: %v\n%s", err, out)
	}
	if !resp.Ok || len(resp.Chapters) != 2 || resp.Summary.Chapters != 2 {
		t.Fatalf("全书口径应两章，got %s", out)
	}
	byNum := map[int]float64{}
	for _, c := range resp.Chapters {
		byNum[c.Number] = c.DialogueRatio
	}
	if !(byNum[2] > byNum[1]) {
		t.Fatalf("对话密集章占比应更高：ch1=%v ch2=%v", byNum[1], byNum[2])
	}

	// 存基线：文件落书 .gaea/style-baseline.json。
	outSave := mustRun(t, wenxueStyleReportTool(), `{"save_baseline":true}`)
	if err := json.Unmarshal([]byte(outSave), &resp); err != nil {
		t.Fatalf("存基线回执解析: %v", err)
	}
	if resp.BaselineSaved == "" {
		t.Fatalf("baselineSaved 应非空: %s", outSave)
	}
	if _, err := os.Stat(filepath.Join(root, ".gaea", "style-baseline.json")); err != nil {
		t.Fatalf("基线文件未落盘: %v", err)
	}

	// 再跑（不存）：自动附基线差值（同内容→差值≈0 字段在即可）。
	outCmp := mustRun(t, wenxueStyleReportTool(), `{}`)
	if err := json.Unmarshal([]byte(outCmp), &resp); err != nil {
		t.Fatalf("对比回执解析: %v", err)
	}
	if resp.BaselineDelta == nil {
		t.Fatalf("应自动附 baselineDelta 差值: %s", outCmp)
	}

	// 单章口径：chapters 一行 + topStarts 在位。
	outOne := mustRun(t, wenxueStyleReportTool(), `{"number":2}`)
	var resp2 struct {
		Chapters  []json.RawMessage `json:"chapters"`
		TopStarts []json.RawMessage `json:"topStarts"`
	}
	if err := json.Unmarshal([]byte(outOne), &resp2); err != nil {
		t.Fatalf("单章回执解析: %v", err)
	}
	if len(resp2.Chapters) != 1 || len(resp2.TopStarts) == 0 {
		t.Fatalf("单章口径应一行+topStarts，got %s", outOne)
	}
}
