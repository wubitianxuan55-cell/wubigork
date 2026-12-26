package longdocs

// 2026-12-24 太化南厂基坑支护实测反馈批的回归：
//   ① 相对路径锚（1.1）：相对 output_path 没有会话工作区锚即拒，不再静默落启动根；
//   ② 模板目录跟随会话工作区（1.1）+ 内置技术方案两档（2.1）+ 报错列查找目录；
//   ③ provenance 逐段匹配（6.2）：段间不拼接、命中带位置与上下文、白名单、否定
//      语境按分句；④ 内部口吻词表（6.1）。

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func newWsFixture(t *testing.T) (ws, boot string) {
	t.Helper()
	base := t.TempDir()
	ws = filepath.Join(base, "ws")
	boot = filepath.Join(base, "host-root")
	for _, d := range []string{filepath.Join(ws, ".gaea", "work", "longdoc"), boot} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	return ws, boot
}

func withBootRoot(t *testing.T, boot string) {
	t.Helper()
	prev := workRoot()
	SetWorkRoot(boot)
	t.Cleanup(func() { SetWorkRoot(prev) })
}

func jsonQuote(s string) string {
	b, _ := json.Marshal(s)
	return string(b)
}

func TestExportRelativeOutputNeedsWorkspace(t *testing.T) {
	ws, boot := newWsFixture(t)
	withBootRoot(t, boot)

	// 相对 output_path + 没有工作区锚 → 拒（此前静默落到启动根）。
	_, _, err := gaeaExportDeliverable(ExportDeliverableInput{Format: "md", Markdown: "# a\n\n正文", OutputPath: "方案/交付/x.md"})
	if !errors.Is(err, ErrNoWorkspace) || !strings.Contains(err.Error(), "workspace=") {
		t.Fatalf("相对 output_path 无锚应报 ErrNoWorkspace 并指路: %v", err)
	}
	if _, err := os.Stat(filepath.Join(boot, "方案")); !os.IsNotExist(err) {
		t.Fatalf("被拒的调用不许在启动根下建目录: %v", err)
	}

	// 带 Workspace → 落到会话工作区，回执带绝对路径与工作区。
	res, _, err := gaeaExportDeliverable(ExportDeliverableInput{Format: "md", Markdown: "# a\n\n正文", OutputPath: "方案/交付/x.md", Workspace: ws})
	if err != nil {
		t.Fatalf("带 workspace 的相对路径应成功: %v", err)
	}
	want := filepath.Join(ws, "方案", "交付", "x.md")
	if res.AbsPath != filepath.ToSlash(want) {
		t.Fatalf("落点 = %q，要 %q", res.AbsPath, filepath.ToSlash(want))
	}
	if res.Workspace != ws {
		t.Fatalf("回执工作区 = %q，要 %q", res.Workspace, ws)
	}
	if _, err := os.Stat(want); err != nil {
		t.Fatalf("文件没落到会话工作区: %v", err)
	}

	// 绝对 output_path 落在工作区内 → 自行推出工作区（登记模板/图片基点跟着走）。
	res, _, err = gaeaExportDeliverable(ExportDeliverableInput{Format: "md", Markdown: "# a\n\n正文", OutputPath: filepath.Join(ws, "方案", "交付", "y.md")})
	if err != nil || res.Workspace != ws {
		t.Fatalf("绝对路径应推出工作区: res=%+v err=%v", res, err)
	}
}

func TestTemplateLookupFollowsWorkspace(t *testing.T) {
	ws, boot := newWsFixture(t)
	withBootRoot(t, boot)
	if docxTemplateAllowed("proj", "") {
		t.Fatal("模板不存在时不应放行")
	}
	if err := os.MkdirAll(filepath.Join(ws, ".gaea", "templates", "docx"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(ws, ".gaea", "templates", "docx", "proj.json"), []byte(`{"base":"通用"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	// 会话工作区里的模板：带 ws 即命中（此前只查启动根——一线只能把模板复制到
	// 宿主根才生效）。
	if !docxTemplateAllowed("proj", ws) {
		t.Fatal("会话工作区的登记模板应命中")
	}
	if got := resolveDocxTemplateWs(ws, "proj"); got != filepath.Join(ws, ".gaea", "templates", "docx", "proj.json") {
		t.Fatalf("模板解析落点不对: %q", got)
	}
	// 没带 ws、启动根里也没有 → 拒，且报错列出查找过的目录。
	_, _, err := gaeaExportDeliverable(ExportDeliverableInput{Format: "md", Markdown: "# a\n\n正文", OutputPath: filepath.Join(boot, "x.md"), Template: "proj"})
	if err == nil || !strings.Contains(err.Error(), "不支持的模板") {
		t.Fatalf("应报不支持的模板: %v", err)
	}
	for _, want := range []string{"技术方案（正式）", filepath.ToSlash(filepath.Join(boot, ".gaea", "templates", "docx")), "proj.json"} {
		if !strings.Contains(err.Error(), want) {
			t.Fatalf("报错应含 %q: %v", want, err)
		}
	}
	// 内置两档恒可用。
	for _, name := range []string{"技术方案（正式）", "技术方案（精简）"} {
		if !docxTemplateAllowed(name, "") || builtinDocxTemplateName(name) != name {
			t.Fatalf("内置模板 %s 应可用且名字原样透传", name)
		}
	}
}

func TestLongdocAnchorResolve(t *testing.T) {
	ws, boot := newWsFixture(t)
	withBootRoot(t, boot)
	anc := longdocCallAnchor([]byte(`{"workspace":"rel"}`))
	if _, err := anc.resolve("a/b.json", "manifest"); err == nil || !strings.Contains(err.Error(), "绝对路径") {
		t.Fatalf("相对 workspace 应报错: %v", err)
	}
	anc = longdocCallAnchor([]byte(`{"manifest":"m.json"}`))
	_, err := anc.resolve("m.json", "manifest")
	if !errors.Is(err, ErrNoWorkspace) || !strings.Contains(err.Error(), "manifest=") {
		t.Fatalf("推不出工作区的相对路径应拒: %v", err)
	}
	abs := filepath.Join(ws, ".gaea", "work", "longdoc", "manifest.json")
	anc = longdocCallAnchor([]byte(`{"manifest":`+jsonQuote(abs)+`}`), "manifest")
	if anc.ws != ws {
		t.Fatalf("绝对 manifest 应推出工作区: %q", anc.ws)
	}
	// learn：锚为空时从已解析的绝对路径学。
	anc2 := longdocAnchor{}
	anc2.learn(abs)
	if anc2.ws != ws {
		t.Fatalf("learn 应从绝对路径推出工作区: %q", anc2.ws)
	}
	// 显式 workspace 优先于路径推定。
	anc3 := longdocCallAnchor([]byte(`{"workspace":` + jsonQuote(boot) + `,"manifest":` + jsonQuote(abs) + `}`))
	if anc3.ws != boot {
		t.Fatalf("显式 workspace 应优先: %q", anc3.ws)
	}
}

const ldvCrossParaDocxXML = `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>` +
	`<w:p><w:r><w:t>回填完成</w:t></w:r></w:p>` +
	`<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>本章图表索引</w:t></w:r></w:p>` +
	`<w:tbl><w:tr><w:tc><w:p><w:r><w:t>序号</w:t></w:r></w:p></w:tc></w:tr>` +
	`<w:tr><w:tc><w:p><w:r><w:t>排桩方案</w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>SEQ 表1</w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:tc></w:tr></w:tbl>` +
	`<w:p><w:r><w:t>第一行</w:t></w:r><w:r><w:br/><w:t>第二行</w:t></w:r></w:p>` +
	`</w:body></w:document>`

func TestLdvDocxParagraphs(t *testing.T) {
	blocks := ldvDocxParagraphs(ldvCrossParaDocxXML, "正文（含表格）")
	var texts, locs []string
	for _, b := range blocks {
		texts = append(texts, b.Text)
		locs = append(locs, b.Loc)
	}
	// 段落各成一块；表格单元格里的段落带表号行号；手工换行再切；域指令不算正文。
	want := []string{"回填完成", "本章图表索引", "序号", "排桩方案", "第一行", "第二行"}
	if strings.Join(texts, "|") != strings.Join(want, "|") {
		t.Fatalf("切块不对:\n got %v\nwant %v", texts, want)
	}
	if locs[3] != "第4段（表1·行2）" || locs[0] != "第1段" {
		t.Fatalf("位置标注不对: %v", locs)
	}
}

func TestProvenanceNoCrossParagraphHit(t *testing.T) {
	blocks := ldvDocxParagraphs(ldvCrossParaDocxXML, "正文（含表格）")
	r := &ldvReceipt{}
	// 旧实现把整份去标签文本拼成一串：「回填完成」+「本章图表索引」含子串「成本」。
	if n := ldvProvenanceScan(r, blocks, []string{"成本"}, nil); n != 0 || len(r.issues) != 0 {
		t.Fatalf("跨段拼接不得命中: n=%d issues=%v", n, r.issues)
	}
	// 同一段里真有「成本」：命中，带位置与上下文。
	r = &ldvReceipt{}
	if n := ldvProvenanceScan(r, []ldvBlock{{Where: "正文（含表格）", Loc: "第7段", Text: "回填成本章图表索引"}}, []string{"成本"}, nil); n != 1 {
		t.Fatalf("段内真命中应计 1: %d", n)
	}
	if len(r.issues) != 1 || !strings.Contains(r.issues[0], "第7段") || !strings.Contains(r.issues[0], "【成本】") {
		t.Fatalf("命中回执应带位置与标出的命中词: %v", r.issues)
	}
}

func TestProvenanceAllowAndNegation(t *testing.T) {
	text := "本工程不设排桩，排桩用量见带排桩方案比选图。"
	blocks := []ldvBlock{{Where: "正文（含表格）", Loc: "第3段", Text: text}}
	// 无白名单：「不设排桩」按否定语境排除；「排桩用量」「带排桩方案比选图」是真命中。
	r := &ldvReceipt{}
	if n := ldvProvenanceScan(r, blocks, []string{"排桩"}, nil); n != 2 {
		t.Fatalf("应 2 处真命中: %d %v", n, r.lines)
	}
	joined := strings.Join(r.lines, "\n")
	if !strings.Contains(joined, "否定语境排除") || !strings.Contains(joined, "【排桩】用量") {
		t.Fatalf("排除项与命中项都应带上下文列出: %s", joined)
	}
	// 白名单：命中所在分句含「带排桩方案比选图」→ 不计；否定排除不受影响，「排桩用量」仍是真的。
	r = &ldvReceipt{}
	if n := ldvProvenanceScan(r, blocks, []string{"排桩"}, []string{"带排桩方案比选图"}); n != 1 || len(r.issues) != 1 {
		t.Fatalf("白名单只排除它那一处: n=%d %v", n, r.issues)
	}
	if j := strings.Join(r.lines, "\n"); !strings.Contains(j, "白名单语境排除") {
		t.Fatalf("白名单排除应可见: %s", j)
	}
	// 否定词只管它自己那半句：上一分句的「不得」不许替下一分句的命中开脱。
	r = &ldvReceipt{}
	if n := ldvProvenanceScan(r, []ldvBlock{{Text: "雨季不得开挖，成本按实计"}}, []string{"成本"}, nil); n != 1 {
		t.Fatalf("跨分句的否定词不该排除命中: %d", n)
	}
	// 纯 ASCII 词要有词边界：bad_keys=["AI"] 不命中「SAID」。
	r = &ldvReceipt{}
	if n := ldvProvenanceScan(r, []ldvBlock{{Text: "SAID 与 AI 辅助"}}, []string{"AI"}, nil); n != 1 {
		t.Fatalf("ASCII 词边界: %d", n)
	}
}

func TestTonePatterns(t *testing.T) {
	hits := map[string]string{}
	for _, m := range ToneMatches("本方案按用户2026-12-24确认口径编制；施工方案版本1222；原归纳底稿仅作过程资料；本次修改为复合支护不设排桩。") {
		hits[m[1].(string)] = m[0].(string)
	}
	// 「过程资料」已摘（2026-12-26 夜间自进化批 fbmy49k0c5-0：施工/验收行业的
	// 正式术语「施工过程资料」不该报）——同句仍经「底稿」命中（该句真问题是
	// 「归纳底稿」），6.1 的拦截面不变。
	for _, w := range []string{"按用户", "版本1222", "底稿", "本次修改"} {
		if hits[w] == "" {
			t.Fatalf("实测反馈 6.1 的例句应命中「%s」: %v", w, hits)
		}
	}
	if _, hit := hits["过程资料"]; hit {
		t.Fatalf("「过程资料」已摘出词表（行业正式术语），不该再命中: %v", hits)
	}
	for _, clean := range []string{"我方承诺按图施工", "经监理确认后进入下道工序", "最终用户可自行确认", "本方案版本为第二版", "满足用户要求与设计文件规定", "用户反馈的问题已闭环"} {
		if got := ToneMatches(clean); len(got) != 0 {
			t.Fatalf("正式文本不应误报 %q: %v", clean, got)
		}
	}
}
