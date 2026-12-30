// mdvalidate_audit_test.go — 2026-12-27 全板块审计修复批回归（officetools 组）。
// 每条用例对应审计编号，先红后绿钉死：
//   3  顺移映射只在同章真跳号时产出（合法编号不被建议重排）
//   4  index_audit / order 可独立点名；未知 checks 名当场报错；OK 只列真跑过的检查
//   5  引用范围护栏补紧凑无空格「至」与全角「～」
//   6  点号题注体系（图3.1）不再被读成「图3」刷撞号，改整行跳过并注记
//   7  baseline 差集对 order / head:dup / head:seq 生效（key 不含行号）
//   8  tone 疑似误伤标注不再刷在完整词真命中上
//   9  Description / Schema 与实际口径一致（默认 checks、source、bad_words/required）
//   10 fig_inventory 图引双向取最近题注（图先题注后不丢）
//   11 images 检查认带 title / <角括号> / URL 编码的图引；引用式不误报
package officetools

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func auditWrite(t *testing.T, root, name, body string) string {
	t.Helper()
	p := filepath.Join(root, name)
	if err := os.WriteFile(p, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	return p
}

func auditRun(t *testing.T, tool *MdValidateTool, args string) string {
	t.Helper()
	out, err := tool.Execute(context.Background(), json.RawMessage(args))
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	return out
}

// 审计 3：合法编号（无跳号、含字母尾变体）不出顺移映射；真跳号才出，且话术是
// 「建议项，编号体系合法时不改」。映射以组内第一个实际号为基准顺次 +1。
func TestAuditRenumberMapOnlyOnRealGaps(t *testing.T) {
	root := t.TempDir()
	tool := NewMdValidateTool(root)
	// 合法三连（单文件跑章的后半，从 5-3 起连续）：不建议重排。
	doc := auditWrite(t, root, "a.md", "## 施工组织\n\n表5-3 甲表\n\n表5-4 乙表\n\n表5-5 丙表\n")
	out := auditRun(t, tool, `{"path":`+jsonMarshal(doc)+`,"checks":["numbering"]}`)
	if strings.Contains(out, "顺移") {
		t.Fatalf("完整无跳号的编号不该出顺移映射:\n%s", out)
	}
	// 字母尾变体（表5-12A）合法：不出顺移映射。
	doc = auditWrite(t, root, "b.md", "## 施工组织\n\n表5-12 主表\n\n表5-12A 分表\n\n表5-13 续表\n")
	out = auditRun(t, tool, `{"path":`+jsonMarshal(doc)+`,"checks":["numbering"]}`)
	if strings.Contains(out, "顺移") {
		t.Fatalf("字母尾变体不该触发顺移映射:\n%s", out)
	}
	// 真跳号（表5-1/5-2/5-5）：给映射 表5-5→表5-3，话术为建议项。
	doc = auditWrite(t, root, "c.md", "## 施工组织\n\n表5-1 甲\n\n表5-2 乙\n\n表5-5 丙\n")
	out = auditRun(t, tool, `{"path":`+jsonMarshal(doc)+`,"checks":["numbering"]}`)
	if !strings.Contains(out, "建议顺移映射") || !strings.Contains(out, "表5-5→表5-3") {
		t.Fatalf("真跳号应给出顺移映射（表5-5→表5-3）:\n%s", out)
	}
	if !strings.Contains(out, "编号体系合法时不改") {
		t.Fatalf("顺移话术应说明「编号体系合法时不改」:\n%s", out)
	}
}

// 审计 4：index_audit 单独点名要真跑（漏行/多余都抓得到）；order 可独立点名；
// 未知 checks 名当场报错并列合法名；OK 回执只列真正跑过的检查。
func TestAuditIndexAuditStandaloneGate(t *testing.T) {
	root := t.TempDir()
	tool := NewMdValidateTool(root)
	// 漏行 + 多余行：只点 index_audit 也要抓到。
	bad := auditWrite(t, root, "ch7.md", "## 施工组织\n\n表7-1 人员配置表\n\n正文。\n\n## 图表索引\n\n| 编号 | 名称 |\n| --- | --- |\n| 表7-2 | 别的表 |\n")
	out := auditRun(t, tool, `{"path":`+jsonMarshal(bad)+`,"checks":["index_audit"]}`)
	if !strings.Contains(out, "未进章末图表索引") || !strings.Contains(out, "无对应正文题注") {
		t.Fatalf("只点 index_audit 应抓到漏行与多余行:\n%s", out)
	}
	// 齐平：OK，且只列真跑过的检查。
	good := auditWrite(t, root, "ch8.md", "## 施工组织\n\n表7-1 人员配置表\n\n## 图表索引\n\n| 编号 | 名称 |\n| --- | --- |\n| 表7-1 | 人员配置表 |\n")
	out = auditRun(t, tool, `{"path":`+jsonMarshal(good)+`,"checks":["index_audit"]}`)
	if !strings.HasPrefix(out, "OK:") {
		t.Fatalf("索引齐平应 OK:\n%s", out)
	}
	if !strings.Contains(out, "章末图表索引") {
		t.Fatalf("OK 回执应列出真跑过的检查（index_audit）:\n%s", out)
	}
	if strings.Contains(out, "编号唯一且连续") || strings.Contains(out, "所选 checks 的子集") {
		t.Fatalf("OK 回执不得宣称没跑的检查（本次只点了 index_audit）:\n%s", out)
	}
	// order 独立点名：题注逆序照抓。
	doc := auditWrite(t, root, "ch9.md", "## 施工组织\n\n表5-8 人员配置表\n\n表5-4 设备表\n")
	out = auditRun(t, tool, `{"path":`+jsonMarshal(doc)+`,"checks":["order"]}`)
	if !strings.Contains(out, "题注逆序") {
		t.Fatalf("order 应独立点名触发:\n%s", out)
	}
	// 未知 checks 名当场报错，列出合法名。
	_, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(doc)+`,"checks":["caption_order"]}`))
	if err == nil || !strings.Contains(err.Error(), "caption_order") || !strings.Contains(err.Error(), "index_audit") {
		t.Fatalf("未知 checks 名应报错并列出合法名: %v", err)
	}
}

// 审计 5：引用范围护栏补两种写法——紧凑无空格「表5-1至表5-3」与全角「～」，
// 与带空格写法同判（整段中性化、不拆号）；非范围的两处普通引用不受影响。
func TestAuditRangeRefCompactAndTilde(t *testing.T) {
	if got := mdvExtractRefs("检测频次见表5-1至表5-3，抽检见表5-1～表5-3。"); len(got) != 0 {
		t.Fatalf("紧凑「至」与全角「～」的范围列举应整体中性化，得到 %v", got)
	}
	if got := mdvExtractRefs("检测频次见表5-1 至 表5-3。"); len(got) != 0 {
		t.Fatalf("带空格的范围列举应保持中性化，得到 %v", got)
	}
	if got := mdvExtractRefs("详见表5-1 与表5-2。"); len(got) != 2 {
		t.Fatalf("非范围的两处普通引用不得被误伤，得到 %v", got)
	}
	root := t.TempDir()
	tool := NewMdValidateTool(root)
	doc := auditWrite(t, root, "ch.md", "## 说明\n\n检测频次见表5-1至表5-3，抽检见表5-1～表5-3。\n")
	out := auditRun(t, tool, `{"path":`+jsonMarshal(doc)+`,"checks":["orphans"]}`)
	if strings.Contains(out, "表5-3") || strings.Contains(out, "cross_ref") {
		t.Fatalf("范围列举仍被拆号报引用:\n%s", out)
	}
}

// 审计 6：点号编号体系（图3.1/图3.2）整行跳过题注对账，不再读成「图3」撞号；
// 回执注明跳过的条数；普通连字号题注同文档照常对账。
func TestAuditDottedCaptionSystem(t *testing.T) {
	root := t.TempDir()
	tool := NewMdValidateTool(root)
	doc := auditWrite(t, root, "ch3.md", "## 总平面\n\n图3.1 总平面布置图\n\n图3.2 给水系统图\n\n布置见图3.1。\n")
	out := auditRun(t, tool, `{"path":`+jsonMarshal(doc)+`}`)
	if strings.Contains(out, "撞号") || strings.Contains(out, "硬伤]") {
		t.Fatalf("点号题注不该被读成「图3」刷撞号:\n%s", out)
	}
	if !strings.HasPrefix(out, "OK:") {
		t.Fatalf("点号题注跳过后应无硬伤:\n%s", out)
	}
	if !strings.Contains(out, "点号编号题注") || !strings.Contains(out, "2 条未参与对账") {
		t.Fatalf("回执应注明点号题注条数:\n%s", out)
	}
	// 混排：点号题注跳过并计数，普通题注（图4-1）照常参与对账。
	doc = auditWrite(t, root, "ch4.md", "## 图纸\n\n图3.1 总平面布置图\n\n图4-1 给水系统图\n\n见图4-1。\n")
	out = auditRun(t, tool, `{"path":`+jsonMarshal(doc)+`}`)
	if strings.Contains(out, "硬伤]") {
		t.Fatalf("混排文档不该有硬伤:\n%s", out)
	}
	if !strings.Contains(out, "点号编号题注（图3.1 形态）1 条未参与对账") {
		t.Fatalf("混排文档应只计点号题注 1 条:\n%s", out)
	}
}

// 审计 7：baseline 差集对 order / head:dup / head:seq 生效——同一缺陷整体下移
// 两行后不算新增；反向对照：真新增的缺陷仍要报出来。
func TestAuditBaselineKeysIgnoreLineDrift(t *testing.T) {
	root := t.TempDir()
	defects := "## 1.1 范围\n\n表5-8 人员配置表\n\n## 1.3 依据\n\n表5-4 设备表\n\n## 1.1 重复标题\n"
	base := auditWrite(t, root, "base.md", "# 1 总则\n\n"+defects)
	cur := auditWrite(t, root, "cur.md", "# 1 总则\n\n填充行甲，仅用于把缺陷整体下移两行。\n填充行乙。\n\n"+defects)
	tool := NewMdValidateTool(root)
	args := `{"path":` + jsonMarshal(cur) + `,"baseline":` + jsonMarshal(base) + `,"checks":["numbering","orphans","headings"]}`
	out := auditRun(t, tool, args)
	if !strings.Contains(out, "较基线无新增缺陷") {
		t.Fatalf("同一缺陷整体下移两行后不该算新增（order/head:dup/head:seq 的主键不得混入行号）:\n%s", out)
	}
	// 反向对照：cur 再加一对真新增的撞号 → 必须报出来。
	cur2 := auditWrite(t, root, "cur2.md", "# 1 总则\n\n填充行甲，仅用于把缺陷整体下移两行。\n填充行乙。\n\n"+defects+"表5-9 新表\n\n表5-9 又一次\n")
	args = `{"path":` + jsonMarshal(cur2) + `,"baseline":` + jsonMarshal(base) + `,"checks":["numbering","orphans","headings"]}`
	out = auditRun(t, tool, args)
	if !strings.Contains(out, "较基线新增 2 条") || !strings.Contains(out, "表5-9 撞号") {
		t.Fatalf("真新增缺陷应报出来（撞号硬伤+未引用提示）:\n%s", out)
	}
}

// 审计 8：tone 的「疑似跨词边界误伤」标注不再刷在完整词真命中上——
// 「内部口径」「底稿」作为完整词出现时照报硬伤，但不带误伤标注。
func TestAuditToneNoFalsePositiveNoteOnTrueHits(t *testing.T) {
	root := t.TempDir()
	tool := NewMdValidateTool(root)
	doc := auditWrite(t, root, "ch.md", "# 第2章 施工组织\n\n养护口径按内部口径台账执行，原始底稿已归档备查。\n")
	out := auditRun(t, tool, `{"path":`+jsonMarshal(doc)+`,"checks":["tone"]}`)
	if !strings.Contains(out, "【内部口径】") || !strings.Contains(out, "【底稿】") {
		t.Fatalf("完整词真命中应照报:\n%s", out)
	}
	if strings.Contains(out, "误伤") {
		t.Fatalf("完整词真命中不得带「误伤」标注（中文无词界，该标注已无区分度）:\n%s", out)
	}
}

// 审计 9：Description 与实际口径一致（默认 checks 不是全跑、参数名是 source 不是
// source_pdf）；Schema 补声明 bad_words / required 两个参数。
func TestAuditMdValidateDescriptionAndSchema(t *testing.T) {
	tool := NewMdValidateTool("")
	desc := tool.Description()
	if strings.Contains(desc, "默认全跑") {
		t.Fatalf("Description 不得再说「checks 可选默认全跑」（实际默认只跑 numbering/orphans/table_columns）:\n%s", desc)
	}
	if !strings.Contains(desc, "默认跑 numbering/orphans/table_columns") {
		t.Fatalf("Description 应写明默认跑哪三样:\n%s", desc)
	}
	if strings.Contains(desc, "source_pdf") || !strings.Contains(desc, "传 source 跑内容保真对账") {
		t.Fatalf("Description 的对账参数名应是 source（入参里没有 source_pdf）:\n%s", desc)
	}
	var sch struct {
		Properties map[string]json.RawMessage `json:"properties"`
	}
	if err := json.Unmarshal(tool.Schema(), &sch); err != nil {
		t.Fatalf("Schema 不是合法 JSON: %v", err)
	}
	if sch.Properties["bad_words"] == nil || sch.Properties["required"] == nil {
		t.Fatalf("Schema 应声明 bad_words / required 两个参数（Execute 在收）")
	}
}

// 审计 10：fig_inventory 图引双向取最近题注——图在上、题注在下不再整行失配；
// 同距离取上方；更近的一方胜出。
func TestAuditFigInventoryBidirectionalCaption(t *testing.T) {
	root := t.TempDir()
	chDir := filepath.Join(root, "编制")
	if err := os.MkdirAll(filepath.Join(chDir, "图件"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(chDir, "图件", "fig10_1.png"), tinyPNG(620, 300), 0o644); err != nil {
		t.Fatal(err)
	}
	ch := auditWrite(t, root, filepath.Join("编制", "ch12.md"),
		"![流程](图件/fig10_1.png)\n\n"+ // L1 图先、题注后
			"图10-1 应急响应流程图\n\n"+ // L3
			"图10-2 前置题注\n\n"+ // L5
			"![图](图件/fig10_1.png)\n\n"+ // L7 与上下题注等距 → 取上方 图10-2
			"图10-3 后置题注\n\n"+ // L9
			"图10-4 远题注\n\n中\n\n间\n\n隔\n\n"+ // L11
			"![图](图件/fig10_1.png)\n\n"+ // L13 离下方更近 → 图10-5
			"图10-5 近题注\n") // L15
	tool := NewFigInventoryTool(root)
	out, err := tool.Execute(context.Background(), json.RawMessage(`{"path":` + jsonMarshal(ch) + `}`))
	if err != nil {
		t.Fatalf("fig_inventory: %v", err)
	}
	rowOf := func(no string) string {
		for _, ln := range strings.Split(out, "\n") {
			if strings.HasPrefix(ln, "| "+no+" |") {
				return ln
			}
		}
		t.Fatalf("台账缺 %s 行:\n%s", no, out)
		return ""
	}
	for _, no := range []string{"图10-1", "图10-2", "图10-5"} {
		row := rowOf(no)
		if !strings.Contains(row, "图件/fig10_1.png") || !strings.Contains(row, "1/1") {
			t.Fatalf("%s 应挂上引用（1/1）：%s\n%s", no, row, out)
		}
	}
	for _, no := range []string{"图10-3", "图10-4"} {
		if row := rowOf(no); !strings.Contains(row, "| — |") {
			t.Fatalf("%s 不该挂引用（最近者胜）：%s\n%s", no, row, out)
		}
	}
	if strings.Contains(out, "未挂题注") {
		t.Fatalf("全部图引都应双向归到最近题注，不该再判未挂题注:\n%s", out)
	}
}

// 审计 11：images 检查认三种此前误报的图引形态——带 title、<角括号路径>、
// URL 编码路径；引用式图引（![a][r1]）不误报；真缺图照报且只报它。
func TestAuditImagesRefTitleAndEncoding(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "图件"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "图件", "fig10_1.png"), []byte("png"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "图件", "fig 2.png"), []byte("png"), 0o644); err != nil {
		t.Fatal(err)
	}
	doc := auditWrite(t, root, "ch.md",
		"# 第1章\n\n"+
			"![流程](图件/fig10_1.png \"图1 流程图\")\n\n"+ // 带 title，文件存在
			"![缺失](图件/fig10_3.png \"图3 别的\")\n\n"+ // 带 title，文件缺失 → 唯一该报的
			"![空格](<图件/fig 2.png>)\n\n"+ // 角括号路径，存在
			"![编码](%E5%9B%BE%E4%BB%B6/fig10_1.png)\n\n"+ // URL 编码路径，存在
			"![引用式][r1]\n\n[r1]: 图件/fig10_1.png\n") // 引用式 → 不检查也不误报
	tool := NewMdValidateTool(root)
	out := auditRun(t, tool, `{"path":`+jsonMarshal(doc)+`,"checks":["images"]}`)
	if n := strings.Count(out, "[images·硬伤]"); n != 1 {
		t.Fatalf("应只剩 1 条缺图硬伤（fig10_3），得到 %d 条:\n%s", n, out)
	}
	if !strings.Contains(out, "fig10_3.png") {
		t.Fatalf("真缺图应点名 fig10_3.png:\n%s", out)
	}
	for _, ghost := range []string{"fig10_1.png", "fig 2.png", "图1 流程图", "%E5%9B%BE"} {
		if strings.Contains(out, ghost) {
			t.Fatalf("存在且可解析的图引不该报（%q 泄漏进回执）:\n%s", ghost, out)
		}
	}
}

// TestMDVNeutralizeStdRefParen（fbmya7toi8-0 回归）：标准号带括号形态
// 「（GB 36600-2018）表1」「（HJ 25.5-2018）表3」——标准号括在括号里、表号跟在
// 括号后，此前不在中和面里，被误判孤立引用硬伤。括号外普通「表3-2」不受影响。
func TestMDVNeutralizeStdRefParen(t *testing.T) {
	mustNotContain := func(line, token string) {
		t.Helper()
		got := mdvNeutralizeCompounds(line)
		if strings.Contains(got, token) {
			t.Errorf("标准表号应被中和（%q）: %q", token, got)
		}
	}
	mustNotContain("《土壤环境质量 建设用地土壤污染风险管控标准（试行）》（GB 36600-2018）表1第二类用地筛选值", "表1")
	mustNotContain("按《地下水污染健康风险评估工作指南》（HJ 25.5-2018）表3执行", "表3")
	// 正文自身题注（章号-序号形态）不受中和影响，仍参与对账。
	got := mdvNeutralizeCompounds("对照表3-2与图1-1")
	if !strings.Contains(got, "表3-2") || !strings.Contains(got, "图1-1") {
		t.Errorf("正文题注不应被中和: %q", got)
	}
}
