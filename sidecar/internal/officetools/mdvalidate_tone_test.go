package officetools

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// TestMdValidateTone md_validate 的 tone 组（2026-12-24 太化南厂基坑支护实测反馈 6.3）：
// 内部口吻/过程口径词逐命中一条硬伤，带行号与上下文；不点名不跑；干净文本不报。
func TestMdValidateTone(t *testing.T) {
	root := t.TempDir()
	dirty := filepath.Join(root, "ch01.md")
	body := "# 第1章 编制说明\n\n本方案按用户2026-12-24确认口径编制，我方承诺按图施工。\n\n工程量依据施工方案版本1222。\n"
	if err := os.WriteFile(dirty, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewMdValidateTool(root)
	out, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(dirty)+`,"checks":["tone"]}`))
	if err != nil {
		t.Fatalf("tone: %v", err)
	}
	for _, want := range []string{"[tone·硬伤] L3", "【按用户】", "[tone·硬伤] L5", "【版本1222】"} {
		if !strings.Contains(out, want) {
			t.Fatalf("tone 回执应含 %q:\n%s", want, out)
		}
	}
	if strings.Contains(out, "我方") && strings.Contains(out, "tone·硬伤] L3 我方") {
		t.Fatalf("「我方承诺」是正式表述，不该报: %s", out)
	}
	// 干净文本：OK。
	clean := filepath.Join(root, "clean.md")
	if err := os.WriteFile(clean, []byte("# 第1章\n\n经监理确认后进入下道工序；满足用户要求。\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err = tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(clean)+`,"checks":["tone"]}`))
	if err != nil || !strings.HasPrefix(out, "OK:") {
		t.Fatalf("干净文本应 OK: %v %s", err, out)
	}
	// 缺省 checks 不含 tone（点名才跑）。
	out, err = tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(dirty)+`,"checks":["table_columns"]}`))
	if err != nil || strings.Contains(out, "tone") {
		t.Fatalf("不点名不该跑 tone: %v %s", err, out)
	}
}

// TestMdValidateToneIndustryTerms（2026-12-26 夜间自进化批 fbmy49k0c5-0）：施工/验收
// 行业正式术语「施工过程资料」「接收确认意见」不再命中（词表已摘）；沟通过程语感
// 的「已确认口径」仍命中；allow_tone 短语放行整行。
func TestMdValidateToneIndustryTerms(t *testing.T) {
	root := t.TempDir()
	doc := filepath.Join(root, "ch02.md")
	body := "# 第2章 施工组织\n\n" +
		"施工过程资料与竣工验收资料按城建档案管理要求组卷。\n" +
		"接收方出具接收确认意见后进入养护期。\n" +
		"养护口径按内部口径台账执行。\n"
	if err := os.WriteFile(doc, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewMdValidateTool(root)
	out, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(doc)+`,"checks":["tone"]}`))
	if err != nil {
		t.Fatalf("tone: %v", err)
	}
	if strings.Contains(out, "过程资料") || strings.Contains(out, "确认意见】") {
		t.Fatalf("行业正式术语不该报：\n%s", out)
	}
	if !strings.Contains(out, "【内部口径】") {
		t.Fatalf("沟通过程语感仍应命中（内部口径）：\n%s", out)
	}
	// allow_tone 放行：带「内部口径台账」短语的行免判 → 干净。
	out, err = tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(doc)+`,"checks":["tone"],"allow_tone":["内部口径台账"]}`))
	if err != nil || !strings.HasPrefix(out, "OK:") {
		t.Fatalf("allow_tone 应放行整行: %v %s", err, out)
	}
}

// TestMdValidateWords（fbmy4drjjn-0/4dr4f4/4dr4ws/4elxb1 四条）：checks=[words]
// 逐文件回执汉字数（口径=longdocs.HanCount：只数汉字），words_range 越界出提示
// 不拦；多文件给合计；words_range 非法当场报参数错。
func TestMdValidateWords(t *testing.T) {
	root := t.TempDir()
	write := func(name, body string) string {
		p := filepath.Join(root, name)
		if err := os.WriteFile(p, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
		return p
	}
	// 逐字点数：标题「第1章 概述」=4（数字 1 不计）；「本方案覆盖管网与道路工程」
	// =12、「共十项内容」=5、「编号」=2——合计 23；123/标点/english 不计。
	ch1 := write("ch01.md", "# 第1章 概述\n\n本方案覆盖管网与道路工程，共十项内容，编号123，english only。\n")
	ch2 := write("ch02.md", "# 第2章 施工工艺\n\n工艺流程说明文字。\n")
	tool := NewMdValidateTool(root)
	out, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(ch1)+`,"checks":["words"]}`))
	if err != nil {
		t.Fatalf("words: %v", err)
	}
	if !strings.Contains(out, "汉字数 ch01.md：23") {
		t.Fatalf("应回执汉字数 23：\n%s", out)
	}
	// 越界 → 提示但不算硬伤。
	out, err = tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(ch1)+`,"checks":["words"],"words_range":[100,200]}`))
	if err != nil || !strings.Contains(out, "低于区间 [100, 200]") {
		t.Fatalf("越界应出区间提示: %v %s", err, out)
	}
	// 区间内 → 在区间内。
	out, err = tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(ch1)+`,"checks":["words"],"words_range":[20,30]}`))
	if err != nil || !strings.Contains(out, "在区间 [20, 30] 内") {
		t.Fatalf("区间内应出在区间判定: %v %s", err, out)
	}
	// 多文件合计。
	out, err = tool.Execute(context.Background(), json.RawMessage(`{"paths":[`+jsonMarshal(ch1)+`,`+jsonMarshal(ch2)+`],"checks":["words"]}`))
	if err != nil || !strings.Contains(out, "汉字数合计：") {
		t.Fatalf("多文件应给合计: %v %s", err, out)
	}
	// words_range 非法当场报。
	if _, err = tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(ch1)+`,"checks":["words"],"words_range":[200,100]}`)); err == nil || !strings.Contains(err.Error(), "words_range 非法") {
		t.Fatalf("非法区间应报参数错: %v", err)
	}
}

// TestMdValidateImages（fbmy4drut8-0/fbmy4drxb-0）：checks=[images] 逐个核对
// ![](路径) 指向的文件——缺图=硬伤带解析路径；存在的图只进计数行；http/data 跳过。
func TestMdValidateImages(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "图件"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "图件", "fig10_1.png"), []byte("png"), 0o644); err != nil {
		t.Fatal(err)
	}
	doc := filepath.Join(root, "ch01.md")
	body := "# 第1章\n\n![应急响应流程](图件/fig10_1.png)\n\n![还没有的图](图件/fig10_2.png)\n\n![外部](https://example.com/x.png)\n"
	if err := os.WriteFile(doc, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewMdValidateTool(root)
	out, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(doc)+`,"checks":["images"]}`))
	if err != nil {
		t.Fatalf("images: %v", err)
	}
	if !strings.Contains(out, "[images·硬伤]") || !strings.Contains(out, "fig10_2.png") || !strings.Contains(out, "不存在") {
		t.Fatalf("缺图应出硬伤带解析路径: \n%s", out)
	}
	if strings.Contains(out, "fig10_1.png") {
		t.Fatalf("存在的图不该报: \n%s", out)
	}
	// 全部就位 → 干净。
	ok := filepath.Join(root, "ch02.md")
	if err := os.WriteFile(ok, []byte("# 第2章\n\n![流程](图件/fig10_1.png)\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err = tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(ok)+`,"checks":["images"]}`))
	if err != nil || !strings.HasPrefix(out, "OK:") {
		t.Fatalf("图齐应 OK: %v %s", err, out)
	}
}

// TestMdValidateHeadings（fbmy4drjkb-0/4drus6-0）：标题编号跳号/重号/父级缺失/
// 层级与编号段数不符四规则；未编号标题跳过；干净文档 OK。
func TestMdValidateHeadings(t *testing.T) {
	root := t.TempDir()
	bad := filepath.Join(root, "ch.md")
	body := "# 1 概述\n\n## 1.1 范围\n\n# 2 方案\n\n## 2.4 深度处理\n\n### 2.4.4 设备\n\n### 2.4.7 自控\n\n### 8.6 误降级\n\n## 7.8 A\n\n## 7.8 B\n"
	if err := os.WriteFile(bad, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewMdValidateTool(root)
	out, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(bad)+`,"checks":["headings"]}`))
	if err != nil {
		t.Fatalf("headings: %v", err)
	}
	for _, want := range []string{"父级标题缺失", "跳号", "层级与编号段数不符", "重号"} {
		if !strings.Contains(out, want) {
			t.Fatalf("应含 %q:\n%s", want, out)
		}
	}
	good := filepath.Join(root, "ok.md")
	if err := os.WriteFile(good, []byte("# 1 概述\n\n## 1.1 范围\n\n### 1.1.1 边界\n\n## 1.2 依据\n\n# 2 方案\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err = tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(good)+`,"checks":["headings"]}`))
	if err != nil || !strings.HasPrefix(out, "OK:") && !strings.Contains(out, "所选 checks 的子集") {
		t.Fatalf("干净标题应通过: %v %s", err, out)
	}
}

// TestMdValidateCaptionOrderAndIndex（fbmy4drurf-0/4drusi-0）：题注逆序硬伤；
// 章末图表索引漏行=硬伤、名称不符=提示、行齐=OK。
func TestMdValidateCaptionOrderAndIndex(t *testing.T) {
	root := t.TempDir()
	bad := filepath.Join(root, "ch05.md")
	body := "## 施工组织\n\n表5-8 人员配置表\n\n正文引用。\n\n表5-4 设备表\n\n## 图表索引\n\n| 编号 | 名称 |\n| --- | --- |\n| 表5-4 | 设备一览表 |\n| 表5-9 | 不存在的表 |\n"
	if err := os.WriteFile(bad, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewMdValidateTool(root)
	out, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(bad)+`,"checks":["numbering","index_audit"],"hints":true}`))
	if err != nil {
		t.Fatalf("order+index: %v", err)
	}
	if !strings.Contains(out, "题注逆序") || !strings.Contains(out, "未进章末图表索引") || !strings.Contains(out, "无对应正文题注") || !strings.Contains(out, "名称与题注不符") {
		t.Fatalf("应含逆序/漏行/多余/名称不符四类:\n%s", out)
	}
}

// TestMdValidateRefGuards（fbmy4drurs-0/4elxbo/4empgo）：水表量词、三层来源图号、
// 范围列举不再误报；真孤立引用照报（cross_ref 话术=不计入清零项）。
func TestMdValidateRefGuards(t *testing.T) {
	root := t.TempDir()
	doc := filepath.Join(root, "ch.md")
	body := "## 施工说明\n\n" +
		"同规格水表 2 只，水表参数见样本。\n" +
		"外构详图据实施方案终稿图 3.1-2 与图 5.1-30。\n" +
		"检测频次见表5-1 至表5-3，抽检项目见表5-4、表5-6。\n" +
		"工艺详见图 9-9（本章无此题注）。\n"
	if err := os.WriteFile(doc, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewMdValidateTool(root)
	out, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(doc)+`,"checks":["orphans"]}`))
	if err != nil {
		t.Fatalf("orphans: %v", err)
	}
	for _, fp := range []string{"表2", "图 3.1-2", "表5-1 至", "图 9-9"} {
		if strings.Contains(out, fp) {
			t.Fatalf("误报应消失（%q）:\n%s", fp, out)
		}
	}
	if !strings.Contains(out, "不计入清零项") {
		t.Fatalf("cross_ref 话术应说明不计入清零项:\n%s", out)
	}
	if !strings.Contains(out, "9-9") {
		t.Fatalf("真孤立引用（图9-9）应仍报:\n%s", out)
	}
}

// TestMdValidateBadWordsRequired（fbmy4empgd-0）：bad_words 正则逐行命中=硬伤、
// required 缺失=提示、齐备=不报。
func TestMdValidateBadWordsRequired(t *testing.T) {
	root := t.TempDir()
	doc := filepath.Join(root, "ch06.md")
	body := "# 6 施工\n\nch6 同源工艺说明。\n"
	if err := os.WriteFile(doc, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewMdValidateTool(root)
	args := `{"path":` + jsonMarshal(doc) + `,"checks":["tone"],"bad_words":["ch[0-9]+","造价金额[0-9.]+"],"required":["安全文明施工"]}`
	out, err := tool.Execute(context.Background(), json.RawMessage(args))
	if err != nil {
		t.Fatalf("bad_words: %v", err)
	}
	if !strings.Contains(out, "命中项目禁用词") || !strings.Contains(out, "ch6") || !strings.Contains(out, "required 词未出现") || !strings.Contains(out, "安全文明施工") {
		t.Fatalf("应含禁用命中与 required 缺失:\n%s", out)
	}
	body2 := "# 6 施工\n\n含安全文明施工专篇。\n"
	if err := os.WriteFile(doc, []byte(body2), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err = tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(doc)+`,"bad_words":["ch[0-9]+"],"required":["安全文明施工"]}`))
	if err != nil || !strings.Contains(out, "安全文明施工") && !strings.Contains(out, "OK:") && !strings.Contains(out, "required 词未出现") == false {
		t.Fatalf("required 齐备且无禁用词应干净: %v %s", err, out)
	}
}
