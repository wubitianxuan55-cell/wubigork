// md_validate_v4_test.go — V4 md_validate_test.go + md_validate_refs_test.go
// 的移植批（V4 测试函数名原样保留，对账按函数名；2026-12-27 审计指出的回归
// 缺口：V5 此前只有 9 个）。与 V4 断言不同处是 V5 有意差异，逐处注明：
//   - V4 的 tool.Failure 结构化信封 → V5 裸 error，断言改回执文本 / 错误文本；
//   - ReadTarget/ReadPaths/SpaceTag 是 V4 宿主装配声明面，V5 旁车无此层
//     （md_validate.go 头注）——ReadTargetsWithPathsOnly 不迁（见台账分片），
//     SpaceTag 只保留 V5 存活的一半（ReadOnly 声明）；
//   - V5 在 V4 之后新增的 checks（tone/words/images/headings/index_audit）与
//     顺移映射提示会影响分级计数，相关断言按 V5 现行为标注。
package officetools

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"testing"
)

// mdvRun 单文件跑 md_validate（V4 同名帮手同形：内容落临时目录，相对路径按
// workRoot 解析）。
func mdvRun(t *testing.T, content, checks string) (string, error) {
	t.Helper()
	dir := t.TempDir()
	p := filepath.Join(dir, "doc.md")
	if err := os.WriteFile(p, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
	args := `{"path":"doc.md"` + checks + `}`
	return NewMdValidateTool(dir).Execute(context.Background(), json.RawMessage(args))
}

// mdvRunMulti 多文件全册并集跑（V4 同名帮手同形）。
func mdvRunMulti(t *testing.T, files map[string]string, checks string) (string, error) {
	t.Helper()
	dir := t.TempDir()
	names := make([]string, 0, len(files))
	for name, content := range files {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
		names = append(names, name)
	}
	sort.Strings(names)
	pathsJSON, _ := json.Marshal(names)
	args := `{"paths":` + string(pathsJSON) + checks + `}`
	return NewMdValidateTool(dir).Execute(context.Background(), json.RawMessage(args))
}

// 实测反馈①原案：撞号 + 跳号（缺 表1-5）同文检出。
func TestMDValidate_DuplicateAndGap(t *testing.T) {
	out, err := mdvRun(t, `# 第一章

引言见表1-4。

表1-4 参数一览
| a | b |
|---|---|
| 1 | 2 |

表1-4 重复题注（撞号）

表1-8 汇总表

图1-11 流程图
`, "")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "表1-4 撞号") {
		t.Fatalf("撞号未检出: %s", out)
	}
	if !strings.Contains(out, "跳号") || !strings.Contains(out, "缺 表1-5") {
		t.Fatalf("跳号未检出: %s", out)
	}
}

// 单文件模式：跨章引用归 cross_ref 待核不冒充硬伤；未引用题注照报。
func TestMDValidate_OrphanRefAndUnreferenced(t *testing.T) {
	out, err := mdvRun(t, `正文引用表2-1 与表2-3。

表2-1 甲表
内容

表2-2 乙表
内容
`, `,"checks":["orphans"]`)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "cross_ref") || !strings.Contains(out, "表2-3") || !strings.Contains(out, "待全册核验") {
		t.Fatalf("跨章引用应归类 cross_ref 待核: %s", out)
	}
	if strings.Contains(out, "孤立引用") {
		t.Fatalf("单文件模式不得再把跨章引用报成孤立引用: %s", out)
	}
	if !strings.Contains(out, "未引用") || !strings.Contains(out, "表2-2") {
		t.Fatalf("未引用题注未检出: %s", out)
	}
}

// 多文件全册：跨章引用他章闭合即通过（汇总条数）；跨文件可检出。
func TestMDValidate_MultiFileCrossRefClosed(t *testing.T) {
	out, err := mdvRunMulti(t, map[string]string{
		"ch1.md": "本章安排见 表2-1。\n\n表1-1 本章表\n\n引用 表1-1。\n",
		"ch2.md": "表2-1 里程碑计划\n\n节点日期见 表1-1。\n",
	}, `,"checks":["orphans","numbering"]`)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "OK:") {
		t.Fatalf("跨章引用闭合应 OK: %s", out)
	}
	if !strings.Contains(out, "跨章引用 2 处已在全册并集闭合") {
		t.Fatalf("应汇总跨章闭合数: %s", out)
	}
}

// 多文件全册：并集仍无=真孤立（硬伤面）；跨文件撞号点名两侧。
func TestMDValidate_MultiFileTrueOrphanAndCrossDup(t *testing.T) {
	out, err := mdvRunMulti(t, map[string]string{
		"ch1.md": "引用 表9-9（全册无此表）。\n\n表1-1 甲\n",
		"ch2.md": "表1-1 乙（与 ch1 撞号）\n",
	}, `,"checks":["orphans","numbering"]`)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "孤立引用（全册并集）") || !strings.Contains(out, "表9-9") {
		t.Fatalf("全册真孤立应检出: %s", out)
	}
	if !strings.Contains(out, "表1-1 撞号") || !strings.Contains(out, "ch1.md L3") {
		t.Fatalf("跨文件撞号应点名两侧: %s", out)
	}
}

// 表格块列数不一致=硬伤。
func TestMDValidate_TableColumnMismatch(t *testing.T) {
	out, err := mdvRun(t, `表3-1 坏表
| a | b | c |
|---|---|---|
| 1 | 2 |
`, `,"checks":["table_columns"]`)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "列数不一致") {
		t.Fatalf("列数不一致未检出: %s", out)
	}
}

// 干净文档 OK 且带摘要行。
func TestMDValidate_CleanDocOK(t *testing.T) {
	out, err := mdvRun(t, `见 表1-1 与 图1-1。

表1-1 好数据
| a | b |
|---|---|
| 1 | 2 |

图1-1 好图
（图内容）
`, "")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(out, "OK:") {
		t.Fatalf("干净文档应 OK 开头: %s", out)
	}
	if !strings.Contains(out, "编号唯一且连续") {
		t.Fatalf("OK 行缺摘要: %s", out)
	}
}

// 字母尾变体（表1-8B）不误报跳号/顺移：主干连续即可，后缀是分支形态。
// （只跑 numbering——无正文引用时 orphans 的「未引用」是正常检出，不混侧。）
func TestMDValidate_SuffixVariantNoFalsePositive(t *testing.T) {
	out, err := mdvRun(t, "表1-8 主表\n表1-8B 分表\n表1-9 续表\n", `,"checks":["numbering"]`)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(out, "OK:") {
		t.Fatalf("后缀变体主干连续不应报跳号: %s", out)
	}
}

// 声明面（V4 测 SpaceTag()=="work" + ReadOnly；V5 旁车无空间装配面，SpaceTag
// 不迁——md_validate.go 头注；只读声明 V5 存活，钉住防漂移）。
func TestMDValidate_SpaceTag(t *testing.T) {
	var v MdValidateTool
	if !v.ReadOnly() {
		t.Fatal("md_validate 必须只读")
	}
}

// 2026-11-21 复盘 B6：「附图8/附表2/插图3/图幅5」是附录/外部编号体系，不得
// 被读成内部引用制造假阳性；中文长破折号「表1—3」与「表1-3」应归一互认。
// （V5 与 V4 的断言差异：V4 还断言回执不含 "issue" 字样——V5 回执是中文分级
// 行，从无该字样，不再重复钉。）
func TestMDValidate_CompoundPrefixAndEmDash(t *testing.T) {
	out, err := mdvRun(t, `# 第三章

平面布置见图3-1。

图3-1 平面布置图

外部编号体系不在对账范围：附图8、附表2、插图3、图幅5 均为附录编号，与本文档无关。
`, "")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(out, "孤立引用") || strings.Contains(out, "未引用") {
		t.Fatalf("复合前缀不得产生假阳性（B6）：%s", out)
	}

	out2, err := mdvRun(t, `# 第一章

参数见表1-3，另见 表1—3 的说明。

表1—3 参数表
| a | b |
|---|---|
| 1 | 2 |
`, "")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(out2, "孤立引用") || strings.Contains(out2, "未引用") {
		t.Fatalf("长破折号应归一互认（B6）：%s", out2)
	}
}

// ── 分级与基线（沿江包1 复盘 T2：告警分级+基线对比）─────────────────────

// 分级口径：撞号/跳号/列数=硬伤，未引用题注=提示；hints=false 折叠提示只报总数。
// （V5 有意差异：V4 口径是「硬伤 3 / 提示 2」——V5 的顺移映射提示（真跳号场景
// 合法产出）比 V4 多一条提示，按 V5 现行为断言。）
func TestMDValidate_SeverityAndHintsOff(t *testing.T) {
	content := "# 第一章\n" +
		"\n" +
		"表1-4 参数一览\n| a | b |\n|---|---|\n| 1 | 2 |\n\n" +
		"表1-4 重复题注（撞号）\n\n" +
		"表1-9 汇总表\n\n" +
		"| x | y |\n|---|---|\n| 1 | 2 | 3 |\n"
	out, err := mdvRun(t, content, "")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "硬伤 3 / 提示 3") {
		t.Fatalf("应报 硬伤3（撞号+跳号+列数）/提示3（两条未引用+顺移建议）：\n%s", out)
	}
	if strings.Count(out, "·硬伤]") != 3 || strings.Count(out, "·提示]") != 3 {
		t.Fatalf("逐条行应带分级标记：\n%s", out)
	}
	dir := t.TempDir()
	p := filepath.Join(dir, "doc.md")
	if err := os.WriteFile(p, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
	out2, err := NewMdValidateTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"doc.md","hints":false}`))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Count(out2, "·提示]") != 0 || !strings.Contains(out2, "提示 3 条已折叠") {
		t.Fatalf("hints=false 应折叠提示只报总数：\n%s", out2)
	}
}

// 基线差集：只报相对基线新增，直接回答「原有的还是本次引入的」。
func TestMDValidate_BaselineDiff(t *testing.T) {
	dir := t.TempDir()
	base := "# 第一章\n\n表1-4 参数一览\n\n表1-4 重复题注\n"
	cur := base + "\n新章节引入新缺陷：见表9-9。\n"
	if err := os.WriteFile(filepath.Join(dir, "base.md"), []byte(base), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "cur.md"), []byte(cur), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewMdValidateTool(dir)
	out, err := tool.Execute(context.Background(),
		json.RawMessage(`{"path":"cur.md","baseline":"base.md"}`))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "较基线新增") {
		t.Fatalf("应报较基线新增口径：\n%s", out)
	}
	if !strings.Contains(out, "表9-9") {
		t.Fatalf("新增的孤立引用应点名：\n%s", out)
	}
	if strings.Contains(out, "撞号") {
		t.Fatalf("基线已有的撞号不应出现在新增清单：\n%s", out)
	}
	// 完全没复发：报「较基线无新增」。
	out2, err := tool.Execute(context.Background(),
		json.RawMessage(`{"path":"base.md","baseline":"base.md"}`))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out2, "较基线无新增缺陷") {
		t.Fatalf("同文档对同基线应报无新增：\n%s", out2)
	}
}

// 内容保真对账（沿江包1 复盘刀4）：12 字滑窗对原件，改字段落列硬伤并附缺失
// 片段；干净段落与短格不误报。（直调 mdvCheckContent，与 V4 同形。）
func TestMDValidate_ContentCheck(t *testing.T) {
	src := "本项目采用水泥窑协同处置技术对污染土壤开展治理修复，并按照相关技术导则及生态环境行政主管部门要求完成验收与备案工作，施工期间同步开展地下水监测。"
	gramSet := mdvGramSet(src)
	lines := []string{
		"# 第一章",
		"本项目采用水泥窑协同处置技术对污染土壤开展治理修复，并按照相关技术导则及生态环境行政主管部门要求完成验收与备案工作，施工期间同步开展地下水监测。",
		"本项目采用水泥窑协同处置技术对污染土壤开展治理修复，并按照相关技术导则及生态环境主管行政部门要求完成验收与备案工作，施工期间同步开展地下水监测。",
		"| 序号 | 名称 |",
		"|---|---|",
		"| 1 | 挖掘机 |",
	}
	issues := mdvCheckContent("doc.md", lines, gramSet)
	var hit bool
	for _, is := range issues {
		if is.kind == "content" && is.severity == mdvHard && is.line == 3 {
			hit = true
		}
		if strings.Contains(is.summary, "挖掘机") {
			t.Fatalf("短格不该报：%s", is.summary)
		}
	}
	if !hit {
		t.Fatalf("改字段落（L3）应列硬伤：%+v", issues)
	}
	if got := len(issues); got != 1 {
		t.Fatalf("应恰 1 条（干净段落不报），得到 %d：%+v", got, issues)
	}
}

// ── 目录展开与报错分型（fb-稚龙-1211 fb…3）────────────────────────────

// path 传目录：自动展开其中受支持文件（不递归子目录），按多文件并集对账。
func TestMDValidate_DirectoryExpansion(t *testing.T) {
	dir := t.TempDir()
	sub := filepath.Join(dir, "章节")
	if err := os.MkdirAll(filepath.Join(sub, "候选"), 0o755); err != nil {
		t.Fatal(err)
	}
	files := map[string]string{
		"01-开篇.md":    "图1-1 流程\n\n图1-1 重复题注\n",
		"02-接续.md":    "正文无题注\n",
		"候选/01-开篇.md": "图1-9 候选稿题注（不应被卷入）\n",
		"notes.csv":   "a,b\n",
	}
	for name, content := range files {
		if err := os.WriteFile(filepath.Join(sub, filepath.FromSlash(name)), []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	out, err := NewMdValidateTool(dir).Execute(context.Background(), json.RawMessage(`{"path":"章节/"}`))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "2 文件并集") {
		t.Fatalf("目录未按 2 文件并集展开: %s", out)
	}
	if !strings.Contains(out, "图1-1 撞号") {
		t.Fatalf("展开文件未参与对账: %s", out)
	}
	if strings.Contains(out, "图1-9") {
		t.Fatalf("候选/ 子目录不应被递归卷入: %s", out)
	}
}

// 报错分型：路径不存在 / 类型不支持（回显扩展名与入参）/ 空目录。
func TestMDValidate_ErrorTyping(t *testing.T) {
	dir := t.TempDir()
	_, err := NewMdValidateTool(dir).Execute(context.Background(), json.RawMessage(`{"path":"缺失.md"}`))
	if err == nil || !strings.Contains(err.Error(), "路径不存在") || !strings.Contains(err.Error(), "缺失.md") {
		t.Fatalf("缺失路径应报「路径不存在」且回显入参: %v", err)
	}
	if err := os.WriteFile(filepath.Join(dir, "data.csv"), []byte("a,b\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	_, err = NewMdValidateTool(dir).Execute(context.Background(), json.RawMessage(`{"path":"data.csv"}`))
	if err == nil || !strings.Contains(err.Error(), `".csv"`) || !strings.Contains(err.Error(), "data.csv") {
		t.Fatalf("类型不支持应回显扩展名与入参: %v", err)
	}
	if err := os.MkdirAll(filepath.Join(dir, "空"), 0o755); err != nil {
		t.Fatal(err)
	}
	_, err = NewMdValidateTool(dir).Execute(context.Background(), json.RawMessage(`{"path":"空"}`))
	if err == nil || !strings.Contains(err.Error(), "没有 md/markdown/txt/docx") {
		t.Fatalf("空目录应报无支持文件: %v", err)
	}
}

// ── 引用扫描假阳性（V4 md_validate_refs_test.go，2026-11-28 黄甲反馈）──────

// 标准条文里的表图号、正文复合词都不是本文档引用；真引用照旧检出。
func TestMDValidate_StandardRefAndCompoundWordsNotRefs(t *testing.T) {
	out, err := mdvRunMulti(t, map[string]string{
		"ch00.md": "# 摘要\n\n修复目标执行 GB 36600-2018 表 1 第一类用地筛选值；废水执行 GB 36600-2018 表 2。\n监测频次按 HJ 25.1 表 2 与 DB51/2362 表 4.2 布点。\n",
		"ch01.md": "# 概况\n\n本项目共代表 12 家单位进场施工，现场布置按施工总平面布置图 2 张执行。\n工艺见流程示意图 3 与剖面图 2，图表另行归档。\n",
	}, `,"checks":["orphans"]`)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(out, "孤立引用") {
		t.Fatalf("标准条文表图号与正文复合词不得判孤立引用：%s", out)
	}

	// 真引用（含「附录A 表 3」——前缀不含数字，不在标准号排除之列）照旧检出。
	out, err = mdvRunMulti(t, map[string]string{
		"ch00.md": "修复目标见表1-1。\n",
		"ch01.md": "# 概况\n\n详见 图2-1 与附录A 表 3。\n",
	}, `,"checks":["orphans"]`)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "孤立引用") {
		t.Fatalf("真孤立引用应照旧检出：%s", out)
	}
}

// 工具层：只传 path 的单文件模式照常工作（V4 refs 测试的形态回归）。
func TestMDValidate_PathAloneStillWorks(t *testing.T) {
	out, err := mdvRun(t, "见 表1-1。\n\n表1-1 甲表\n", `,"checks":["orphans"]`)
	if err != nil || !strings.HasPrefix(out, "OK:") {
		t.Fatalf("只传 path 应照常工作：out=%s err=%v", out, err)
	}
}
