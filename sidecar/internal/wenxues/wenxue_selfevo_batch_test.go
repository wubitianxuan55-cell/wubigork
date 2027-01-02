package wenxues

// 反馈批 2027-01-02 文学簇回归（方案 docs/gaea-selfevo-batch-2027-01-02-plan.md §2，
// 工作流 W1~W6；反馈池 9 条 fbmyc* / fbmyd*）：
//
//   - W1（fbmyd6ihkf-0 / fbmyd89szx-0）：character_write/read/list 与 chapter_list
//     的 hanzi 口径统一 + character_write min/max 硬门禁与 dry_run；
//   - W2（fbmyd89t0e-0）：character_write content_path + chapter/character 两处
//     content_path 源的 .gaea/sessions/ 会话件围栏补口；
//   - W3（fbmyd6xamp-0）：新工具 wenxue_character_patch（revision 守卫/唯一命中/
//     原子写/replace_all/门禁复检）；
//   - W4（fbmycwtqx5-0）：wenxue_count paragraphStats + chapter_write dry_run
//     分段字段与 Top；
//   - W5（fbmyctenyu-0 / fbmyd7wvsh-0）：quality_check 引号体例组 + 角色卡骨架
//     别名与书级声明；
//   - W6（fbmydb3900-0）：chapter_patch expectedRevision 报错回显完整 64 位。
//
// 全部用例在 t.TempDir() 造的书目录里跑，不依赖本机真实书稿。

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// batchBookDir 临时书库根 + 已存在的书目录（写锚检查要求书目录先在）。
func batchBookDir(t *testing.T) (root, bookDir string) {
	t.Helper()
	root = t.TempDir()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot("") })
	bookDir = filepath.Join(root, "测试书")
	if err := os.MkdirAll(bookDir, 0o755); err != nil {
		t.Fatal(err)
	}
	return root, bookDir
}

// sha256Hex 测试独立实现的 revision 口径（不借 wenxueRevision，交叉验证）。
func sha256Hex(b []byte) string {
	sum := sha256.Sum256(b)
	return fmt.Sprintf("%x", sum[:])
}

// 量具自检（规矩：先拿已知答案的样本验量具能出数，再拿它验被测代码）：
// wenxueSplitParas / wenxueParagraphHanzi / wenxueParagraphStats 的切段与计数。
func TestWenxueParagraphStatsKnownAnswer(t *testing.T) {
	// 段1：8 汉字 8 非空白；段2：2 汉字 +1 标点=3 非空白；段3：10 汉字。
	body := "甲乙丙丁戊己庚辛\n\n壬癸。\n\n丙丁戊己庚辛壬癸子丑"
	ph := wenxueParagraphHanzi(body)
	if len(ph) != 3 {
		t.Fatalf("切段数应 3，得 %d", len(ph))
	}
	if ph[0]["hanzi"].(int) != 8 || ph[1]["hanzi"].(int) != 2 || ph[2]["hanzi"].(int) != 10 {
		t.Fatalf("逐段 hanzi 应 8/2/10，得 %v/%v/%v", ph[0]["hanzi"], ph[1]["hanzi"], ph[2]["hanzi"])
	}
	stats := wenxueParagraphStats(body, 10)
	if got := stats["count"].(int); got != 3 {
		t.Fatalf("count 应 3，得 %d", got)
	}
	top := stats["top"].([]map[string]any)
	if len(top) != 3 {
		t.Fatalf("top 应 3 段全量，得 %d", len(top))
	}
	// 按 hanzi 降序：段3(10) → 段1(8) → 段2(2)；share 总和为 1（段3=0.5）。
	if top[0]["seg"].(int) != 3 || top[0]["hanzi"].(int) != 10 {
		t.Fatalf("top[0] 应段3/10 汉字，得 %v", top[0])
	}
	if top[1]["seg"].(int) != 1 || top[2]["seg"].(int) != 2 || top[2]["hanzi"].(int) != 2 {
		t.Fatalf("top 降序不符: %v %v", top[1], top[2])
	}
	if top[0]["share"].(float64) != 0.5 {
		t.Fatalf("段3 share 应 0.5，得 %v", top[0]["share"])
	}
	if top[2]["nonSpaceChars"].(int) != 3 {
		t.Fatalf("段2 nonSpaceChars 应 3（含句号），得 %v", top[2]["nonSpaceChars"])
	}
	// topN=1 只留最长段；topN=0 明确不附 Top 但 count 照给。
	if got := wenxueParagraphStats(body, 1)["top"].([]map[string]any); len(got) != 1 || got[0]["seg"].(int) != 3 {
		t.Fatalf("topN=1 应只剩段3，得 %v", got)
	}
	s0 := wenxueParagraphStats(body, 0)
	if len(s0["top"].([]map[string]any)) != 0 || s0["count"].(int) != 3 {
		t.Fatalf("topN=0 应空 Top 且 count=3，得 %v", s0)
	}
}

// W1：character_write/read/list 与 chapter_list 的 hanzi 口径 + character_write
// 字数硬门禁（min/max/min>max）与 dry_run。
func TestWenxueCharacterHanziReceipts(t *testing.T) {
	_, bookDir := batchBookDir(t)
	write := toolByName(t, "wenxue_character_write")
	cardText := "守门人，黑衣。" // hanzi=5，nonSpace=7；落盘加标题行后 hanzi=7、nonSpace=10

	out, err := write.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "张三", "content": cardText}))
	if err != nil {
		t.Fatalf("character_write: %v", err)
	}
	var rcpt struct {
		Path          string `json:"path"`
		Words         int    `json:"words"`
		NonSpaceChars int    `json:"nonSpaceChars"`
		Hanzi         int    `json:"hanzi"`
		HanziBody     int    `json:"hanziBody"`
	}
	if err := json.Unmarshal([]byte(out), &rcpt); err != nil {
		t.Fatal(err)
	}
	if rcpt.Hanzi != 7 || rcpt.HanziBody != 5 {
		t.Fatalf("回执 hanzi 应 7 / hanziBody 应 5，得 %d/%d", rcpt.Hanzi, rcpt.HanziBody)
	}
	if rcpt.Words != 10 || rcpt.NonSpaceChars != 10 || rcpt.Words != rcpt.NonSpaceChars {
		t.Fatalf("words 应保留且与 nonSpaceChars 同值 10，得 %d/%d", rcpt.Words, rcpt.NonSpaceChars)
	}
	if strings.Contains(out, `"hanziGate"`) {
		t.Fatalf("未设门禁不应出现 hanziGate: %s", out)
	}

	// read：hanzi/hanziBody/revision（revision 与磁盘 sha256 独立对账）
	rout, err := toolByName(t, "wenxue_character_read").Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "张三"}))
	if err != nil {
		t.Fatalf("character_read: %v", err)
	}
	var rrcpt struct {
		Hanzi     int    `json:"hanzi"`
		HanziBody int    `json:"hanziBody"`
		Revision  string `json:"revision"`
	}
	if err := json.Unmarshal([]byte(rout), &rrcpt); err != nil {
		t.Fatal(err)
	}
	disk := readBack(t, filepath.Join(bookDir, filepath.FromSlash(rcpt.Path)))
	if rrcpt.Hanzi != 7 || rrcpt.HanziBody != 5 {
		t.Fatalf("read hanzi 应 7/5，得 %d/%d", rrcpt.Hanzi, rrcpt.HanziBody)
	}
	if want := sha256Hex([]byte(disk)); rrcpt.Revision != want {
		t.Fatalf("read revision 应等于磁盘 sha256 %s，得 %s", want, rrcpt.Revision)
	}

	// character_list：每项带 hanzi、words 保留
	lout, err := toolByName(t, "wenxue_character_list").Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书"}))
	if err != nil || !strings.Contains(lout, `"hanzi":7`) || !strings.Contains(lout, `"words":10`) {
		t.Fatalf("character_list 应带 hanzi/words: err=%v out=%s", err, lout)
	}

	// chapter_list：wenxueChapterMeta.Hanzi（words 保留）
	putFile(t, filepath.Join(bookDir, "章节", "01-起.md"), "# 起\n\n夜里有雨，三更未歇。") // hanzi=9，nonSpace=12
	clout, err := toolByName(t, "wenxue_chapter_list").Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书"}))
	if err != nil {
		t.Fatalf("chapter_list: %v", err)
	}
	var cl struct {
		Chapters []struct {
			Words int `json:"words"`
			Hanzi int `json:"hanzi"`
		} `json:"chapters"`
	}
	if err := json.Unmarshal([]byte(clout), &cl); err != nil {
		t.Fatal(err)
	}
	if len(cl.Chapters) != 1 || cl.Chapters[0].Hanzi != 9 || cl.Chapters[0].Words != 12 {
		t.Fatalf("chapter_list hanzi/words 应 9/12，得 %+v", cl.Chapters)
	}

	// 负向：min 未达硬拒（不落盘）；max 超上限硬拒
	if _, err = write.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "张三", "content": cardText, "overwrite": true, "min_hanzi": 100})); err == nil || !strings.Contains(err.Error(), "字数门禁未过") {
		t.Fatalf("min 未达应拒写: %v", err)
	}
	if _, err = write.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "李四", "content": cardText, "max_hanzi": 3})); err == nil || !strings.Contains(err.Error(), "上限") {
		t.Fatalf("max 超上限应拒写: %v", err)
	}
	// 负向：min>max 配置矛盾（正式与 dry_run 都拒）
	for _, dry := range []bool{false, true} {
		_, err = write.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "王五", "content": cardText, "min_hanzi": 10, "max_hanzi": 5, "dry_run": dry}))
		if err == nil || !strings.Contains(err.Error(), "矛盾") {
			t.Fatalf("min>max 应拒（dry_run=%v）: %v", dry, err)
		}
	}
	// 干跑不过线 → 普通回执 gateFail、不落盘
	dout, err := write.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "赵六", "content": cardText, "dry_run": true, "min_hanzi": 100}))
	if err != nil || !strings.Contains(dout, `"gateFail":true`) || !strings.Contains(dout, `"dryRun":true`) {
		t.Fatalf("dry_run 未达线应回执 gateFail 不报错: err=%v out=%s", err, dout)
	}
	if _, serr := os.Stat(filepath.Join(bookDir, "角色", "赵六.md")); !os.IsNotExist(serr) {
		t.Fatal("dry_run 不应落盘")
	}
	// 干跑达标 → hanziGate 带达标、无 gateFail
	dout2, err := write.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "孙七", "content": strings.Repeat("甲乙丙丁", 5), "dry_run": true, "min_hanzi": 10}))
	if err != nil || !strings.Contains(dout2, "达标") || strings.Contains(dout2, "gateFail") {
		t.Fatalf("dry_run 达标口径不符: err=%v out=%s", err, dout2)
	}
	// 干跑不建角色目录（同 chapter_write dry_run 口径）
	bookB := filepath.Join(bookDir, "..", "书B")
	if err := os.MkdirAll(bookB, 0o755); err != nil {
		t.Fatal(err)
	}
	if _, err = write.Execute(t.Context(), gateJSON(t, map[string]any{"book": "书B", "name": "试卡", "content": cardText, "dry_run": true})); err != nil {
		t.Fatalf("书B dry_run: %v", err)
	}
	if _, serr := os.Stat(filepath.Join(bookB, "角色")); !os.IsNotExist(serr) {
		t.Fatal("dry_run 不应在书中建出 角色/ 目录")
	}
}

// W2：character_write content_path 围栏（含 .gaea/work 草稿；工作区外拒；
// .gaea/sessions/ 会话件一律拒——chapter_write 与 character_write 两条路径都验）。
func TestWenxueContentPathFence(t *testing.T) {
	_, bookDir := batchBookDir(t)
	write := toolByName(t, "wenxue_character_write")

	// 正向：.gaea/work 草稿直读落卡
	draftRel := ".gaea/work/卡稿.md"
	draftBody := "# 钱一\n\n守夜人，提灯。"
	putFile(t, filepath.Join(bookDir, filepath.FromSlash(draftRel)), draftBody)
	if _, err := write.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "钱一", "content_path": draftRel})); err != nil {
		t.Fatalf("content_path 写卡: %v", err)
	}
	if disk := readBack(t, filepath.Join(bookDir, "角色", "钱一.md")); disk != draftBody {
		t.Fatalf("content_path 落盘应逐字=草稿，得 %q", disk)
	}
	// 负向：content 与 content_path 二选一
	if _, err := write.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "钱一", "content": "x", "content_path": draftRel, "overwrite": true})); err == nil || !strings.Contains(err.Error(), "二选一") {
		t.Fatalf("content+content_path 应拒: %v", err)
	}
	// 负向：工作区外绝对路径拒
	outside := filepath.Join(bookDir, "..", "外稿.md")
	putFile(t, outside, "# 外\n\n稿")
	t.Cleanup(func() { _ = os.Remove(outside) })
	if _, err := write.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "外", "content_path": outside})); err == nil || !strings.Contains(err.Error(), "工作区外") {
		t.Fatalf("工作区外 content_path 应拒: %v", err)
	}
	// 负向：.gaea/sessions/ 会话件源一律拒（character_write）
	putFile(t, filepath.Join(bookDir, ".gaea", "sessions", "evil.md"), "# 邪\n\n秘密")
	if _, err := write.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "邪", "content_path": ".gaea/sessions/evil.md"})); err == nil || !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("character_write content_path 会话件应拒: %v", err)
	}
	// 负向：chapter_write content_path 同款补口（一致性缺口）
	if _, err := wenxueChapterWriteTool().Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "number": 9, "title": "邪", "content_path": ".gaea/sessions/evil.md"})); err == nil || !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("chapter_write content_path 会话件应拒: %v", err)
	}
	// 负向：wenxue_count path 同款补口（编排会话审查）
	if _, err := toolByName(t, "wenxue_count").Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "path": ".gaea/sessions/evil.md"})); err == nil || !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("wenxue_count path 会话件应拒: %v", err)
	}
	// 正向对照：围栏不误伤——常规草稿 path 照常可统计
	outCnt, err := toolByName(t, "wenxue_count").Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "path": draftRel}))
	if err != nil || !strings.Contains(outCnt, `"hanzi":`) || !strings.Contains(outCnt, draftRel) {
		t.Fatalf("围栏不得误伤常规 path 统计: err=%v out=%s", err, outCnt)
	}
}

// W3：wenxue_character_patch——revision 守卫（完整回显）/ old 唯一命中 /
// replace_all / dry_run / 门禁复检 / 原子落盘。
func TestWenxueCharacterPatch(t *testing.T) {
	_, bookDir := batchBookDir(t)
	cardRel := filepath.Join(bookDir, "角色", "甲.md")
	cardBody := "# 甲\n\n## 设定\n\n守城门。\n\n## 口头禅\n\n嗯哼。嗯哼。"
	putFile(t, cardRel, cardBody)
	patch := toolByName(t, "wenxue_character_patch")
	curRev := func() string { return sha256Hex([]byte(readBack(t, cardRel))) }

	edits := func(old, new string, replaceAll bool) []any {
		e := map[string]any{"old": old, "new": new}
		if replaceAll {
			e["replace_all"] = true
		}
		return []any{e}
	}

	// 负向：expectedRevision 必填
	if _, err := patch.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "甲", "edits": edits("守城门", "守关隘", false)})); err == nil || !strings.Contains(err.Error(), "expectedRevision 必填") {
		t.Fatalf("缺 expectedRevision 应拒: %v", err)
	}
	// 负向：revision 不符——磁盘值与传入值都完整回显（64 位，无省略号）
	wrong := strings.Repeat("ab", 32)
	_, err := patch.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "甲", "expectedRevision": wrong, "edits": edits("守城门", "守关隘", false)}))
	if err == nil || !strings.Contains(err.Error(), curRev()) || !strings.Contains(err.Error(), wrong) || strings.Contains(err.Error(), "…") {
		t.Fatalf("revision 不符应完整回显双方 64 位: %v", err)
	}
	// 负向：edits 条数越界
	if _, err = patch.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "甲", "expectedRevision": curRev(), "edits": []any{}})); err == nil || !strings.Contains(err.Error(), "1~20") {
		t.Fatalf("edits 空应拒: %v", err)
	}
	// 负向：old 零命中拒（卡面原样）
	if _, err = patch.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "甲", "expectedRevision": curRev(), "edits": edits("不存在的片段xyz", "x", false)})); err == nil || !strings.Contains(err.Error(), "未命中") {
		t.Fatalf("old 零命中应拒: %v", err)
	}
	// 负向：old 多命中拒（「嗯哼。」×2，未传 replace_all）
	if _, err = patch.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "甲", "expectedRevision": curRev(), "edits": edits("嗯哼。", "呸。", false)})); err == nil || !strings.Contains(err.Error(), "命中 2 处") {
		t.Fatalf("old 多命中应拒: %v", err)
	}
	// 负向：min>max 配置矛盾拒
	if _, err = patch.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "甲", "expectedRevision": curRev(), "min_hanzi": 10, "max_hanzi": 5, "edits": edits("守城门", "守关隘", false)})); err == nil || !strings.Contains(err.Error(), "矛盾") {
		t.Fatalf("min>max 应拒: %v", err)
	}
	// dry_run：不落盘，回执 diff 与改后口径
	dout, err := patch.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "甲", "expectedRevision": curRev(), "dry_run": true, "edits": edits("守城门", "守关隘", false)}))
	if err != nil || !strings.Contains(dout, `"dryRun":true`) || !strings.Contains(dout, `"applied":1`) || !strings.Contains(dout, "守关隘") {
		t.Fatalf("patch dry_run: err=%v out=%s", err, dout)
	}
	if disk := readBack(t, cardRel); disk != cardBody {
		t.Fatalf("dry_run 不得落盘")
	}
	// dry_run 门禁未过 → 回执 gateFail 不报错
	dout2, err := patch.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "甲", "expectedRevision": curRev(), "dry_run": true, "min_hanzi": 10000, "edits": edits("守城门", "守关隘", false)}))
	if err != nil || !strings.Contains(dout2, `"gateFail":true`) {
		t.Fatalf("dry_run 门禁未过应回执 gateFail: err=%v out=%s", err, dout2)
	}
	// 正式单命中补丁：落盘 + 回执口径与磁盘对账
	out, err := patch.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "甲", "expectedRevision": curRev(), "edits": edits("守城门", "守关隘", false)}))
	if err != nil {
		t.Fatalf("patch apply: %v", err)
	}
	disk := readBack(t, cardRel)
	if !strings.Contains(disk, "守关隘") {
		t.Fatalf("补丁未落盘: %q", disk)
	}
	var rcpt struct {
		Path          string `json:"path"`
		Name          string `json:"name"`
		Applied       int    `json:"applied"`
		Hanzi         int    `json:"hanzi"`
		NonSpaceChars int    `json:"nonSpaceChars"`
		Revision      string `json:"revision"`
	}
	if err := json.Unmarshal([]byte(out), &rcpt); err != nil {
		t.Fatal(err)
	}
	if rcpt.Applied != 1 || rcpt.Name != "甲" || rcpt.Hanzi != wenxueCountHanzi(disk) || rcpt.NonSpaceChars != wenxueCountWords(disk) {
		t.Fatalf("回执口径与磁盘不符: %+v", rcpt)
	}
	if rcpt.Revision != sha256Hex([]byte(disk)) {
		t.Fatalf("回执 revision 应=新盘面 sha256")
	}
	// 正式 replace_all：两处都替换，applied=1
	out2, err := patch.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "甲", "expectedRevision": curRev(), "edits": edits("嗯哼。", "呸。", true)}))
	if err != nil || !strings.Contains(out2, `"hits":2`) {
		t.Fatalf("replace_all patch: err=%v out=%s", err, out2)
	}
	if disk = readBack(t, cardRel); strings.Count(disk, "呸。") != 2 || strings.Contains(disk, "嗯哼") {
		t.Fatalf("replace_all 应替换两处: %q", disk)
	}
	// 正式门禁未过 → 硬拒（盘面不动；old 须单命中，多命中闸在前）
	before := readBack(t, cardRel)
	if _, err = patch.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "name": "甲", "expectedRevision": curRev(), "min_hanzi": 10000, "edits": edits("守关隘", "戍关隘", false)})); err == nil || !strings.Contains(err.Error(), "字数门禁未过") {
		t.Fatalf("正式门禁未过应硬拒: %v", err)
	}
	if readBack(t, cardRel) != before {
		t.Fatal("被拒补丁不得落盘")
	}
}

// W6：chapter_patch expectedRevision 不符报错回显完整 64 位（磁盘与传入双方）。
func TestWenxueChapterPatchRevisionEchoFull(t *testing.T) {
	_, bookDir := batchBookDir(t)
	chBody := "# 一\n\n雨夜更声。"
	putFile(t, filepath.Join(bookDir, "章节", "01-一.md"), chBody)
	real := sha256Hex([]byte(chBody))
	passed := strings.Repeat("f", 64)
	_, err := wenxueChapterPatchTool().Execute(t.Context(), gateJSON(t, map[string]any{
		"book": "测试书", "number": 1, "expectedRevision": passed,
		"edits": []any{map[string]any{"old": "雨", "new": "雪"}},
	}))
	if err == nil {
		t.Fatal("revision 不符应拒")
	}
	if !strings.Contains(err.Error(), real) {
		t.Fatalf("报错应回显磁盘完整 64 位 %s: %v", real, err)
	}
	if !strings.Contains(err.Error(), passed) {
		t.Fatalf("报错应回显传入完整 64 位 %s: %v", passed, err)
	}
	if strings.Contains(err.Error(), "…") {
		t.Fatalf("revision 报错不得截断: %v", err)
	}
}

// W4：wenxue_count paragraphStats（含 top_paragraphs 边界）与 chapter_write
// dry_run 的分段字段。
func TestWenxueCountParagraphStats(t *testing.T) {
	_, _ = batchBookDir(t)
	count := toolByName(t, "wenxue_count")
	body := "# 计数\n\n第一段落甲乙丙丁。\n\n第二段落戊己庚辛壬。\n\n第三段落癸子丑寅。"

	out, err := count.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "content": body}))
	if err != nil || !strings.Contains(out, `"paragraphStats"`) || !strings.Contains(out, `"count":3`) {
		t.Fatalf("count 应带 paragraphStats（缺省 Top）: err=%v out=%s", err, out)
	}
	// top_paragraphs=1 / 0
	out1, err := count.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "content": body, "top_paragraphs": 1}))
	if err != nil || !strings.Contains(out1, `"top":[{`) {
		t.Fatalf("top_paragraphs=1: err=%v out=%s", err, out1)
	}
	out0, err := count.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "content": body, "top_paragraphs": 0}))
	if err != nil || !strings.Contains(out0, `"top":[]`) {
		t.Fatalf("top_paragraphs=0 应空 Top: err=%v out=%s", err, out0)
	}
	// 负向：越界拒绝
	for _, bad := range []int{60, -1} {
		if _, err = count.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "content": body, "top_paragraphs": bad})); err == nil || !strings.Contains(err.Error(), "0~50") {
			t.Fatalf("top_paragraphs=%d 应拒: %v", bad, err)
		}
	}
	// chapter_write dry_run：分段字段与正式回执同款 + 分段 Top
	dout, err := wenxueChapterWriteTool().Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "number": 1, "title": "一", "content": body, "dry_run": true}))
	if err != nil || !strings.Contains(dout, `"paragraphHanzi"`) || !strings.Contains(dout, `"paragraphStats"`) {
		t.Fatalf("dry_run 应带 paragraphHanzi+paragraphStats: err=%v out=%s", err, dout)
	}
	dout2, err := wenxueChapterWriteTool().Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "number": 2, "title": "二", "content": body, "dry_run": true, "top_paragraphs": 1}))
	if err != nil || !strings.Contains(dout2, `"paragraphStats"`) {
		t.Fatalf("dry_run top_paragraphs=1: err=%v out=%s", err, dout2)
	}
	if _, err = wenxueChapterWriteTool().Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书", "number": 3, "title": "三", "content": body, "dry_run": true, "top_paragraphs": 99})); err == nil || !strings.Contains(err.Error(), "0~50") {
		t.Fatalf("chapter_write top_paragraphs=99 应拒: %v", err)
	}
}

// quoteCh 造一行对话：n 句对话，每句一对引号标记（corner=true 角引号「」，
// false 弯引号“”）=2 处标记。
func quoteCh(corner bool, n int) string {
	open, close := "“", "”"
	if corner {
		open, close = "「", "」"
	}
	var b strings.Builder
	for i := 0; i < n; i++ {
		b.WriteString("他说：" + open + "话" + fmt.Sprint(i) + "。" + close)
	}
	return b.String()
}

// qcItem / qcGroup quality_check 回执的分组与条目（断言用）。
type qcItem struct {
	Path    string `json:"path"`
	Message string `json:"message"`
}

type qcGroup struct {
	Name  string   `json:"name"`
	Count int      `json:"count"`
	Items []qcItem `json:"items"`
}

// parseGroups 解析 quality_check 回执的分组。
func parseGroups(t *testing.T, out string) (groupsChecked []string, groups []qcGroup) {
	t.Helper()
	var rcpt struct {
		GroupsChecked []string  `json:"groupsChecked"`
		Groups        []qcGroup `json:"groups"`
	}
	if err := json.Unmarshal([]byte(out), &rcpt); err != nil {
		t.Fatal(err)
	}
	return rcpt.GroupsChecked, rcpt.Groups
}

// groupCount 组条目数（groups 仅非空携带，缺失=0）。
func groupCount(groups []qcGroup, name string) int {
	for _, g := range groups {
		if g.Name == name {
			return g.Count
		}
	}
	return 0
}

// W5①：quality_check 引号体例组——无声明按章多数派、声明行基准、对白不加引号
// 豁免、两式各 ≥5 的混用信号、少数派 <5 不报。
func TestWenxueQuoteStyleCheck(t *testing.T) {
	_, bookDir := batchBookDir(t)
	putFile(t, filepath.Join(bookDir, "章节", "01-甲.md"), "# 甲\n\n"+quoteCh(true, 6)+quoteCh(false, 1)) // 角 12 / 弯 2
	putFile(t, filepath.Join(bookDir, "章节", "02-乙.md"), "# 乙\n\n"+quoteCh(true, 5))                   // 角 10
	putFile(t, filepath.Join(bookDir, "章节", "03-丙.md"), "# 丙\n\n"+quoteCh(false, 6))                  // 弯 12
	qc := toolByName(t, "wenxue_quality_check")

	// 无声明：多数派=角引号（2 章 vs 1 章）；第 3 章弯 12 ≥5 → 命中；第 1 章弯 2 <5 → 不命中
	out, err := qc.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书"}))
	if err != nil {
		t.Fatalf("quality_check: %v", err)
	}
	checked, groups := parseGroups(t, out)
	if !containsStr(checked, "引号体例") {
		t.Fatalf("groupsChecked 应含 引号体例: %v", checked)
	}
	if groupCount(groups, "引号体例") != 1 || !strings.Contains(out, "引号体例与基准不一致：弯引号 12 处") || !strings.Contains(out, "全书多数章") {
		t.Fatalf("无声明多数派口径不符: %s", out)
	}
	if strings.Contains(out, "角引号 12 处") {
		t.Fatalf("第 1 章弯 2 处不应被点名（<5）: %s", out)
	}

	// 声明「对白引号：弯引号」→ 基准=弯引号：第 1/2 章角引号成为少数派命中，第 3 章豁免
	putFile(t, filepath.Join(bookDir, "书籍信息.md"), "# 书籍信息\n\n- 对白引号：弯引号\n")
	out2, err := qc.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书"}))
	if err != nil {
		t.Fatalf("quality_check(声明): %v", err)
	}
	_, groups2 := parseGroups(t, out2)
	if groupCount(groups2, "引号体例") != 2 || !strings.Contains(out2, "与基准不一致：角引号 12 处") || !strings.Contains(out2, "书籍信息.md 声明") {
		t.Fatalf("声明基准口径不符: %s", out2)
	}
	if strings.Contains(out2, "弯引号 12 处") {
		t.Fatalf("基准为弯引号时第 3 章不应被点名: %s", out2)
	}

	// 豁免：「对白不加引号」→ 整组跳过（组已检零项）
	putFile(t, filepath.Join(bookDir, "书籍信息.md"), "# 书籍信息\n\n- 对白不加引号\n")
	out3, err := qc.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书"}))
	if err != nil {
		t.Fatalf("quality_check(豁免): %v", err)
	}
	checked3, groups3 := parseGroups(t, out3)
	if !containsStr(checked3, "引号体例") || groupCount(groups3, "引号体例") != 0 {
		t.Fatalf("豁免书应整组零项: checked=%v groups=%+v", checked3, groups3)
	}

	// 混用：单章两式各 ≥5 → 混用信号（多数派打平也不影响该条）
	bookB := filepath.Join(bookDir, "..", "书B")
	if err := os.MkdirAll(bookB, 0o755); err != nil {
		t.Fatal(err)
	}
	putFile(t, filepath.Join(bookB, "章节", "01-混.md"), "# 混\n\n"+quoteCh(true, 5)+quoteCh(false, 5))
	out4, err := qc.Execute(t.Context(), gateJSON(t, map[string]any{"book": "书B"}))
	if err != nil {
		t.Fatalf("quality_check(书B): %v", err)
	}
	if !strings.Contains(out4, "引号体例混用：角引号 10 处、弯引号 10 处") {
		t.Fatalf("两式各 ≥5 应报混用: %s", out4)
	}

	// 负向：孤章多数派自身=基准、少数派 <5 → 组已检零项
	bookC := filepath.Join(bookDir, "..", "书C")
	if err := os.MkdirAll(bookC, 0o755); err != nil {
		t.Fatal(err)
	}
	putFile(t, filepath.Join(bookC, "章节", "01-单.md"), "# 单\n\n"+quoteCh(true, 5)+quoteCh(false, 1))
	out5, err := qc.Execute(t.Context(), gateJSON(t, map[string]any{"book": "书C"}))
	if err != nil {
		t.Fatalf("quality_check(书C): %v", err)
	}
	_, groups5 := parseGroups(t, out5)
	if groupCount(groups5, "引号体例") != 0 {
		t.Fatalf("少数派 <5 不应报: %s", out5)
	}
}

func containsStr(list []string, want string) bool {
	for _, s := range list {
		if s == want {
			return true
		}
	}
	return false
}

// W5②：角色卡骨架——别名命中不报缺节、无别名卡旧行为不变、书级「角色卡骨架：」
// 声明覆盖节清单。
func TestWenxueCardSkeletonAliases(t *testing.T) {
	_, bookDir := batchBookDir(t)
	// 书形态门槛（wenxueBookDirCheck：无 书籍信息.md 时要有 章节/ 目录）
	putFile(t, filepath.Join(bookDir, "章节", "01-起.md"), "# 起\n\n正文。")
	// 别名卡（皮囊/性格与算计/当前进度）+ 正名卡（六节全）
	putFile(t, filepath.Join(bookDir, "角色", "老妇.md"), "# 老妇\n\n## 设定\n\n城门婆子。\n\n## 皮囊\n\n干瘦。\n\n## 性格与算计\n\n精明。\n\n## 口头禅\n\n嗯。\n\n## 关系\n\n无。\n\n## 当前进度\n\n第1章。")
	putFile(t, filepath.Join(bookDir, "角色", "正名.md"), "# 正名\n\n## 设定\n\na\n\n## 外貌\n\nb\n\n## 性格\n\nc\n\n## 口头禅\n\nd\n\n## 关系\n\ne\n\n## 当前状态\n\nf")
	qc := toolByName(t, "wenxue_quality_check")
	out, err := qc.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书"}))
	if err != nil {
		t.Fatalf("quality_check: %v", err)
	}
	if strings.Contains(out, "缺节") {
		t.Fatalf("别名/正名齐备卡不应报缺节: %s", out)
	}

	// 旧行为不变：缺节卡照报（负向对照）
	putFile(t, filepath.Join(bookDir, "角色", "半卡.md"), "# 半卡\n\n## 设定\n\n只有设定。")
	out2, err := qc.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书"}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out2, "缺节：外貌、性格、口头禅、关系、当前状态") {
		t.Fatalf("无别名缺节卡应按内置六节照报: %s", out2)
	}

	// 书级声明覆盖：骨架=设定、身世 → 只有身世缺失；消息注明声明来源
	putFile(t, filepath.Join(bookDir, "书籍信息.md"), "# 书籍信息\n\n- 角色卡骨架：设定、身世\n")
	putFile(t, filepath.Join(bookDir, "角色", "新卡.md"), "# 新卡\n\n## 设定\n\na\n\n## 身世\n\nb")
	out3, err := qc.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书"}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out3, "缺节：身世（骨架=书籍信息.md「角色卡骨架」声明）") {
		t.Fatalf("书级声明应覆盖节清单并注明来源: %s", out3)
	}
	// 新卡带声明全节：角色卡组不应点名它（半卡/老妇/正名按声明缺身世属预期）
	_, groups3 := parseGroups(t, out3)
	for _, g := range groups3 {
		if g.Name != "角色卡" {
			continue
		}
		for _, it := range g.Items {
			if strings.Contains(it.Path, "新卡") {
				t.Fatalf("声明全节的卡不应报缺节: %+v", it)
			}
		}
	}
}

// groupItems 取某组的条目（groups 仅非空携带，缺失=nil）。
func groupItems(groups []qcGroup, name string) []qcItem {
	for _, g := range groups {
		if g.Name == name {
			return g.Items
		}
	}
	return nil
}

// 补口 2（编排会话审查）：状态节的提取与滞后组认别名（状态 / 当前进度）与
// 书级骨架声明——骨架组放行「状态」节卡、摘要与滞后却全等认「当前状态」的
// 失配要消灭；声明骨架不含状态节的书整组跳过并注明。
func TestWenxueCardStatusAliases(t *testing.T) {
	_, bookDir := batchBookDir(t)
	putFile(t, filepath.Join(bookDir, "章节", "01-一.md"), "# 一\n\n正文一。")
	putFile(t, filepath.Join(bookDir, "章节", "02-二.md"), "# 二\n\n正文二。")
	putFile(t, filepath.Join(bookDir, "章节", "03-三.md"), "# 三\n\n正文三。")
	// 甲：别名「状态」，登记至最新章 → 不报
	putFile(t, filepath.Join(bookDir, "角色", "甲.md"), "# 甲\n\n## 设定\n\n守城门。\n\n## 状态\n\n第3章：守城。")
	// 乙：别名「当前进度」，登记滞后 → 报滞后（旧全等口径下漏检）
	putFile(t, filepath.Join(bookDir, "角色", "乙.md"), "# 乙\n\n## 设定\n\n随军。\n\n## 当前进度\n\n第1章：出场。")
	// 丙：正名「当前状态」，登记滞后 → 旧行为不变照报
	putFile(t, filepath.Join(bookDir, "角色", "丙.md"), "# 丙\n\n## 当前状态\n\n第1章：埋伏。")
	qc := toolByName(t, "wenxue_quality_check")

	// 量具自检：提取 helper 对别名/正名/非状态节的已知答案
	if got := wenxueCardStatusSection("", "# 卡\n\n## 状态\n\n第1章：出场。", 0); got != "第1章：出场。" {
		t.Fatalf("别名状态节应可提取，得 %q", got)
	}
	if got := wenxueCardStatusSection("", "# 卡\n\n## 当前进度\n\n第2章：行军。", 0); got != "第2章：行军。" {
		t.Fatalf("别名当前进度节应可提取，得 %q", got)
	}
	if got := wenxueCardStatusSection("", "# 卡\n\n## 皮囊\n\n干瘦。", 0); got != "" {
		t.Fatalf("非状态节不应提取，得 %q", got)
	}

	out, err := qc.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书"}))
	if err != nil {
		t.Fatalf("quality_check: %v", err)
	}
	_, groups := parseGroups(t, out)
	lag := groupItems(groups, "角色卡滞后")
	if len(lag) != 2 {
		t.Fatalf("滞后组应恰报 乙/丙 两卡，得 %+v", lag)
	}
	saw := map[string]bool{}
	for _, it := range lag {
		saw[it.Path] = true
		if strings.Contains(it.Path, "甲") {
			t.Fatalf("登记至最新章的别名卡不应报滞后: %+v", it)
		}
		if !strings.Contains(it.Message, "登记至第1章，全书已至第3章") {
			t.Fatalf("滞后消息口径不符: %+v", it)
		}
	}
	if !saw[filepath.ToSlash("角色/乙.md")] || !saw[filepath.ToSlash("角色/丙.md")] {
		t.Fatalf("滞后组应点名 乙（别名提取生效）与 丙（正名旧行为）: %+v", lag)
	}

	// 声明骨架不含状态节 → 滞后组整书跳过、如实注明
	putFile(t, filepath.Join(bookDir, "书籍信息.md"), "# 书籍信息\n\n- 角色卡骨架：设定、身世\n")
	out2, err := qc.Execute(t.Context(), gateJSON(t, map[string]any{"book": "测试书"}))
	if err != nil {
		t.Fatalf("quality_check(声明): %v", err)
	}
	_, groups2 := parseGroups(t, out2)
	lag2 := groupItems(groups2, "角色卡滞后")
	if len(lag2) != 1 || lag2[0].Path != "书籍信息.md" || lag2[0].Message != "骨架无状态节（书籍信息.md 声明），未检" {
		t.Fatalf("无状态节声明应整组跳过并注明: %+v", lag2)
	}
	if strings.Contains(out2, "滞后 ≥2 章") || strings.Contains(out2, "未登记任何章号") {
		t.Fatalf("跳过的书不应再出滞后条目: %s", out2)
	}
	// 提取 helper 同口径：声明无状态节 → 恒空
	declaredRoot := t.TempDir()
	putFile(t, filepath.Join(declaredRoot, "书籍信息.md"), "# 书籍信息\n\n- 角色卡骨架：设定、身世\n")
	if got := wenxueCardStatusSection(declaredRoot, "# 卡\n\n## 状态\n\n第1章。", 0); got != "" {
		t.Fatalf("声明无状态节的书提取应恒空，得 %q", got)
	}
}
