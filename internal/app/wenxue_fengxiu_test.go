package app

// wenxue_fengxiu_test.go — 《稚龙》文风大修反馈批（fb-稚龙-1211 第二批）工具面
// 回归：字数规则含标题行声明 / write 回执 bytes / chapter_read nextHead 接口 /
// 质检「标题体例」组（标题一致+零引号章）/ punct lexicon 上下文样例。

import (
	"encoding/json"
	"fmt"
	"path/filepath"
	"strings"
	"testing"
)

// TestWenxueWordCountRuleDeclaresTitleInclusion（#7）：双口径含章标题行必须
// 在规则文案里声明——外部脚本不含标题行，实测差 7-10 字。
// （本用例必须先落 wenxueToolsTestRoot：漏了会把测试章写进真实图文根
// C:\AI\tuwen——2026-12-11 实犯已清，勿再犯。）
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
	writeBookFile(t, root, "章节/002-独行.md", "# 独行\n\n他走了一夜，无人说话。\n")  // 零引号
	writeBookFile(t, root, "章节/003-对答.md", "# 对答\n\n她说：“好。”\n")      // 干净章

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

// ── 批次 28-35+终检反馈批（第三批，2026-12-11）──────────────────────────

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
		Words     int `json:"words"`
		Hanzi     int `json:"hanzi"`
		WordsBody int `json:"wordsBody"`
		HanziBody int `json:"hanziBody"`
	}
	if err := json.Unmarshal([]byte(out), &rec); err != nil {
		t.Fatal(err)
	}
	// 注入的标题行「# 开局」= 2 汉字；正文口径应恰好少 2。
	if rec.Hanzi-rec.HanziBody != 2 || rec.Words <= rec.WordsBody {
		t.Fatalf("正文口径应扣除标题行，got %+v", rec)
	}
}

// TestWenxueChapterWriteAbsPathInsideWorkspace（第三批 #7）：工作区内绝对路径
// 直接收编；工作区外报错点名「绝对路径」而非「相对路径非法」。
func TestWenxueChapterWriteAbsPathInsideWorkspace(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	abs := filepath.Join(root, "章节", "005-绝对.md")
	out := mustRun(t, wenxueChapterWriteTool(), fmt.Sprintf(`{"path":%q,"content":"绝对路径正文。"}`, abs))
	if !strings.Contains(out, `"saved"`) {
		t.Fatalf("工作区内绝对路径应收编成功，got %s", out)
	}
	outside := filepath.Join(t.TempDir(), "外.md")
	_, err := wenxueChapterWriteTool().Execute(t.Context(), json.RawMessage(fmt.Sprintf(`{"path":%q,"content":"x"}`, outside)))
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
