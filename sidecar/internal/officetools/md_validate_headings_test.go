package officetools

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// 2026-12-27 四板块自测批（造价 fbmy5fhss7-0 / fbmy5fdqaw-0、文学 L5）：标题机检
// 认「# 文档标题 + ## 1 结论 + ### 3.1」起始层级偏移与「1.」尾句点、中文序号体系；
// 题注行内的引用不再丢。每条正向用例都配负向对照（同一规则下的真缺陷仍要报）。

func mdvHeadIssues(body string) []mdvIssue {
	return mdvCheckHeadings("x.md", strings.Split(strings.TrimSuffix(body, "\n"), "\n"))
}

func mdvPick(issues []mdvIssue, sev string) []string {
	var out []string
	for _, is := range issues {
		if is.severity == sev {
			out = append(out, is.summary)
		}
	}
	return out
}

func mdvAll(issues []mdvIssue) string {
	var out []string
	for _, is := range issues {
		out = append(out, is.summary)
	}
	return strings.Join(out, "\n")
}

// TestMdValidateHeadingsStartOffsetH1Title：「H1 无编号文档标题 + H2 起一级编号」
// 不再整篇硬伤；同结构下的跳号 / 缺父 / 降级仍要报。
func TestMdValidateHeadingsStartOffsetH1Title(t *testing.T) {
	clean := map[string]string{
		"章节号带尾句点":         "# 工具自测报告\n\n## 1. 结论\n\n正文。\n\n## 2. 方法\n\n## 3. 分类明细\n\n### 3.1 会话与编排\n\n### 3.2 文件工具\n\n### 3.3 遗留\n",
		"章节号不带句点":         "# 工具自测报告\n\n## 1 结论\n\n## 2 方法\n\n## 3 分类明细\n\n### 3.1 会话与编排\n\n### 3.2 文件工具\n",
		"章上提到 H1（原通过形态）":  "# 1 结论\n\n# 2 方法\n\n# 3 分类明细\n\n## 3.1 会话与编排\n",
		"无 H1、章节直接从 H2 起": "## 1 结论\n\n## 2 方法\n\n### 2.1 甲\n",
		"「1.概述」句点后不带空格":   "# 标题\n\n## 1.概述\n\n## 2.方法\n\n### 2.1 甲\n",
	}
	for name, body := range clean {
		if issues := mdvHeadIssues(body); len(issues) != 0 {
			t.Fatalf("%s：干净结构不该报，得到：\n%s", name, mdvAll(issues))
		}
	}

	bad := map[string]struct {
		body string
		want []string
	}{
		"偏移结构下章跳号": {"# 标题\n\n## 1. 结论\n\n## 3. 分类明细\n", []string{"编号跳号", "本标题 3（期望 2）"}},
		"小节没有章":    {"# 标题\n\n## 1. 结论\n\n### 2.1 甲\n", []string{"父级标题缺失：2.1 出现前没有 2 标题", "应是 2 级标记"}},
		"小节降了一级":   {"# 标题\n\n## 1. 结论\n\n## 3. 分类明细\n\n#### 3.1 甲\n", []string{"标题层级与编号段数不符", "子标题跳级"}},
		"章直接挂在章下":  {"# 标题\n\n## 1. 结论\n\n## 2. 方法\n\n### 3. 分类明细\n", []string{"同类编号嵌套"}},
		"小节与章同级":   {"# 标题\n\n## 1. 结论\n\n## 1.1 甲\n", []string{"子标题与父标题同级或更浅"}},
		"二级章被降成三级（fbmy4drus6-0 原场景）": {"## 8.1 甲\n\n## 8.2 乙\n\n### 8.3 误降级\n", []string{"标题层级与编号段数不符", "本文档最浅的编号标题是「## 8.1」"}},
		"偏移结构下小节跳号":                  {"# 标题\n\n## 3. 分类明细\n\n### 3.1 甲\n\n### 3.4 丙\n", []string{"编号跳号", "本标题 3.4（期望 3.2）"}},
	}
	for name, tc := range bad {
		issues := mdvHeadIssues(tc.body)
		hard := strings.Join(mdvPick(issues, mdvHard), "\n")
		for _, want := range tc.want {
			if !strings.Contains(hard, want) {
				t.Fatalf("%s：硬伤应含 %q，得到：\n%s", name, want, mdvAll(issues))
			}
		}
	}

	// 不该被当编号标题的
	for name, body := range map[string]string{
		"年份起头（隔年）": "## 2024 年工作总结\n\n## 2026 年计划\n",
		"数字+字母":    "## 3D 打印\n\n## 3D 扫描\n",
		"代码块里":     "# 1 概述\n\n```md\n## 1 概述\n\n## 1 概述\n```\n\n## 1.1 范围\n",
	} {
		if issues := mdvHeadIssues(body); len(issues) != 0 {
			t.Fatalf("%s：不该当编号标题，得到：\n%s", name, mdvAll(issues))
		}
	}
}

// TestMdValidateHeadingsChineseOrdinals：「一、」「第X章」「（一）」「（1）」体系。
// 公文 / 网文的常规结构零输出；跳号 / 重号 / 没上级是提示，同类嵌套与层级忽深忽浅是硬伤。
func TestMdValidateHeadingsChineseOrdinals(t *testing.T) {
	clean := map[string]string{
		"公文四层":             "# 某某管理办法\n\n## 一、总则\n\n### （一）范围\n\n#### 1. 甲\n\n##### （1）乙\n\n##### （2）丙\n\n#### 2. 丁\n\n### （二）目的\n\n## 二、任务\n\n### （一）实施\n\n### （二）验收\n",
		"网文分卷重起章号":         "# 书\n\n## 第一卷 风起\n\n### 第一章 初醒\n\n### 第二章 夜行\n\n## 第二卷 云涌\n\n### 第一章 重逢\n",
		"章号跨卷连续":           "# 书\n\n## 第一章 初醒\n\n## 第二章 夜行\n\n## 第一百零八篇 终章\n",
		"章节号带点分子节":         "## 第一章 概述\n\n### 1.1 范围\n\n## 第二章 细则\n\n### 2.1 甲\n",
		"中文章号配阿拉伯小节（说明书体）": "# 说明书\n\n# 第一部分 用法\n\n## 四、六表总览\n\n## 五、综合单价表\n\n### 5.1 列布局\n\n### 5.2 行型判别\n\n## 六、清单表\n\n### 6.1 甲\n",
		"不编号章下各自起号":        "# 书\n\n## 说明\n\n### 一、甲\n\n## 正文\n\n## 说明\n\n### 一、乙\n",
		"两位数中文章号":          "## 第十二章 围城\n\n## 第十三章 破晓\n",
		"不像章节号的标题":         "## 第一回合一击必杀\n\n## 第二部门\n\n## 二十四节气\n\n## 第一百货\n",
		"一 后带空格":           "## 一 概述\n\n## 二 范围\n",
	}
	for name, body := range clean {
		if issues := mdvHeadIssues(body); len(issues) != 0 {
			t.Fatalf("%s：常规结构不该报，得到：\n%s", name, mdvAll(issues))
		}
	}

	hint := map[string]struct {
		body string
		want string
	}{
		"括号序号跳号":   {"# 文\n\n## 一、总则\n\n### （一）甲\n\n### （三）丙\n", "编号跳号：同一上级下上一个序号是「（一）」，本标题「（三）」（期望「（二）」"},
		"顿号序号跳号":   {"## 一、总则\n\n## 三、附则\n", "（期望「二、」"},
		"网文章节跳号":   {"# 书\n\n## 第一章 初醒\n\n## 第三章 夜行\n", "（期望「第二章」"},
		"阿拉伯章号跳号":  {"# 书\n\n## 第1章 初醒\n\n## 第3章 夜行\n", "（期望「第2章」"},
		"括号序号重号":   {"## 一、总则\n\n### （一）甲\n\n### （一）乙\n", "编号重号"},
		"括号序号没有上级": {"## （一）范围\n", "上级标题缺失"},
	}
	for name, tc := range hint {
		issues := mdvHeadIssues(tc.body)
		hints := strings.Join(mdvPick(issues, mdvHint), "\n")
		if !strings.Contains(hints, tc.want) {
			t.Fatalf("%s：提示应含 %q，得到：\n%s", name, tc.want, mdvAll(issues))
		}
		if len(mdvPick(issues, mdvHard)) != 0 {
			t.Fatalf("%s：中文序号的跳号 / 重号不该是硬伤，得到：\n%s", name, mdvAll(issues))
		}
	}

	hard := map[string]struct {
		body string
		want string
	}{
		"顿号章被降了一级（同类嵌套）": {"## 一、总则\n\n## 二、细则\n\n### 三、附则\n", "同类编号嵌套"},
		"括号序号嵌在括号序号下":    {"## 一、总则\n\n### （一）甲\n\n#### （一）乙\n", "同类编号嵌套"},
		"章号直接挂在章下":       {"# 书\n\n## 第1章 甲\n\n## 第2章 乙\n\n### 第3章 丙\n", "同类编号嵌套"},
	}
	for name, tc := range hard {
		issues := mdvHeadIssues(tc.body)
		if hards := strings.Join(mdvPick(issues, mdvHard), "\n"); !strings.Contains(hards, tc.want) {
			t.Fatalf("%s：硬伤应含 %q，得到：\n%s", name, tc.want, mdvAll(issues))
		}
	}
}

// TestMdValidateCaptionLineKeepsInlineRefs（造价 fbmy5fdqaw-0）：行首恰为「表 9-9」的
// 正文行不再吞掉行内引用、不再生成幽灵题注；题注自己仍不算引用、带顿号逗号的真题注名
// 仍认题注（负向对照）。
func TestMdValidateCaptionLineKeepsInlineRefs(t *testing.T) {
	root := t.TempDir()
	tool := NewMdValidateTool(root)
	run := func(name, body string) string {
		t.Helper()
		p := filepath.Join(root, name)
		if err := os.WriteFile(p, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
		out, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(p)+`,"checks":["numbering","orphans"]}`))
		if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		return out
	}

	// 反馈原样：表1-1 在上一行的行内被引用了，不该再判「未引用」；表9-9 是单文件模式
	// 下的跨章待核提示（按设计）。
	bad := run("bad.md", "# 坏样张\n\n正文引用了不存在的 表9-9，见下文。\n\n表 9-9 的数据如 表1-1 所示。\n\n表1-1 好题注\n")
	if strings.Contains(bad, "未引用") {
		t.Fatalf("行内引用不该再判未引用：\n%s", bad)
	}
	if !strings.Contains(bad, "本地无题注 表9-9") {
		t.Fatalf("表9-9 的跨章待核提示应保留：\n%s", bad)
	}

	// 负向对照：真没引用的题注仍要报（题注自己不能算「自引」）。
	lone := run("lone.md", "# 样张\n\n正文一句。\n\n表1-1 好题注\n")
	if !strings.Contains(lone, "未引用：题注 表1-1") {
		t.Fatalf("没引用的题注仍应报未引用：\n%s", lone)
	}

	// 题注名里引了别的表：被引的算引用过了，题注自己没被引仍要报。
	named := run("named.md", "# 样张\n\n表 5-1 各方案对比\n\n表 5-2 与表 5-1 的差值\n")
	if strings.Contains(named, "未引用：题注 表5-1") || !strings.Contains(named, "未引用：题注 表5-2") {
		t.Fatalf("题注名里的引用应计入、题注自己不计：\n%s", named)
	}

	// 以引用开头的正文句不再当题注（此前多出一个幽灵题注 3-5，章内连续性报跳号硬伤）。
	prose := run("prose.md", "# 样张\n\n设备见表 3-1、表 3-2。\n\n表 3-1 甲\n\n表 3-2 乙\n\n表 3-5 的数据如下：\n")
	if strings.Contains(prose, "跳号") {
		t.Fatalf("正文句不该生成幽灵题注：\n%s", prose)
	}

	// 带顿号 / 逗号 / 括号的真题注名不被当成正文。
	keep := run("keep.md", "# 样张\n\n设备清单见表 4-1。\n\n表 4-1 设备名称、规格、数量表（含备用）\n")
	if !strings.HasPrefix(keep, "OK:") {
		t.Fatalf("真题注名不该被当正文：\n%s", keep)
	}
}
