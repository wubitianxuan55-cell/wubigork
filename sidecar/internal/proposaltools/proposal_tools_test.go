package proposaltools

// proposal_tools_test.go — V4 builtin/proposal_tools_test.go 原样移植（2026-12-27
// 测试移植批；测试名与 V4 逐个对齐，对账 scripts/v4-test-inventory.mjs proposaltools）。
// V5 重接线处的断言改动（依据 helpers.go 包头「重接线清单」）：
//   - 库：V4 经 config.MemoryUserDir()+APPDATA 重定向落临时目录、工具内每调用现取
//     → V5 store 注入，测试直接 OpenWithAssets 临时目录（隔离性同 V4，无全局单例）；
//   - 信封：V4 tool.WrapText/ParseEnvelope → V5 裸 string，toolMessage 直通；
//   - 写入闸：V4 无 → V5 confirm 写入闸（正式落库一律 confirm:true；未带 confirm
//     一律按演练执行）；
//   - 假模型：V4 起 HTTP 假模型服务替身 Herdsman（embedderOverride/rerankerOverride）
//     → V5 SemanticSource 包级缝直接注入进程内假依赖（同款关键词分组假向量），
//     零网络、零端口。

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"

	"gaea-sidecar/internal/db"
	"gaea-sidecar/internal/officetools"
	"gaea-sidecar/internal/proposal"
	"gaea-sidecar/internal/retrieval"
)

// proposalTestEnv 把方案库落到临时目录（V4 同名帮手的 V5 形态：store 注入，
// 无 config.MemoryUserDir 可重定向，隔离靠 t.TempDir 本身）。
func proposalTestEnv(t *testing.T) *proposal.Store {
	t.Helper()
	userDir := t.TempDir()
	gdb := db.GetDatabase(userDir)
	if gdb == nil {
		t.Fatal("GetDatabase nil")
	}
	t.Cleanup(func() { _ = db.CloseDatabase(userDir) })
	st, err := proposal.OpenWithAssets(gdb, userDir)
	if err != nil {
		t.Fatal(err)
	}
	return st
}

// ── 假模型（V4 fakeModelServer/fakeGroups/useFakeModels/useDeadModels 的 V5 形态）──

// fakeGroups 假 embedding 的语义分组：文本里出现组内关键词即点亮该组维度。
// 查询与段落只要讲到同一件事就会靠近，测试因此确定且零网络。
var fakeGroups = [][]string{
	{"降水", "管井", "回灌"},
	{"沉降", "房子", "建筑物", "沉"},
	{"扬尘", "噪声", "边坡", "支护"},
	{"监测", "预警", "测点"},
}

func fakeEmbedText(s string) []float32 {
	v := make([]float32, 64)
	for gi, kws := range fakeGroups {
		for _, k := range kws {
			if strings.Contains(s, k) {
				v[gi]++
			}
		}
	}
	return v
}

// fakeModelDeps 记录假依赖被调用的次数（V4 fakeModelServer 的计数器）。
type fakeModelDeps struct {
	embedCalls  atomic.Int32
	rerankCalls atomic.Int32
}

type fakeEmbed struct{ f *fakeModelDeps }

func (e *fakeEmbed) Embed(_ context.Context, texts []string) ([][]float32, error) {
	e.f.embedCalls.Add(1)
	out := make([][]float32, len(texts))
	for i, s := range texts {
		out[i] = fakeEmbedText(s)
	}
	return out, nil
}

type fakeRerank struct{ f *fakeModelDeps }

func (r *fakeRerank) Available(context.Context) bool { return true }

func (r *fakeRerank) Rerank(_ context.Context, query string, docs []string, topN int) ([]retrieval.ScoredDoc, error) {
	r.f.rerankCalls.Add(1)
	type item struct {
		idx   int
		score float64
	}
	var items []item
	for i, d := range docs {
		var s float64
		for _, c := range query {
			if strings.ContainsRune(d, c) {
				s++
			}
		}
		items = append(items, item{i, s})
	}
	for i := 1; i < len(items); i++ { // 稳定插入排序：分数降序
		for j := i; j > 0 && items[j].score > items[j-1].score; j-- {
			items[j], items[j-1] = items[j-1], items[j]
		}
	}
	if topN > 0 && topN < len(items) {
		items = items[:topN]
	}
	out := make([]retrieval.ScoredDoc, 0, len(items))
	for _, it := range items {
		out = append(out, retrieval.ScoredDoc{Index: it.idx, Score: it.score})
	}
	return out, nil
}

// useFakeModels 把工具面的语义缝指到进程内假依赖（测试后还原为 nil=纯关键词路）。
func useFakeModels(t *testing.T) *fakeModelDeps {
	t.Helper()
	f := &fakeModelDeps{}
	t.Cleanup(func() { SemanticSource = nil })
	SemanticSource = func() *proposal.Semantic {
		return &proposal.Semantic{Embed: &fakeEmbed{f}, Model: "fake-embed", Rerank: &fakeRerank{f}}
	}
	return f
}

// useDeadModels 本地模型不可用（每次调用即报错），验证降级。
func useDeadModels(t *testing.T) {
	t.Helper()
	t.Cleanup(func() { SemanticSource = nil })
	SemanticSource = func() *proposal.Semantic {
		return &proposal.Semantic{Embed: deadEmbed{}, Model: "fake-embed"}
	}
}

type deadEmbed struct{}

func (deadEmbed) Embed(context.Context, []string) ([][]float32, error) {
	return nil, errors.New("device lost on vk::Queue::submit")
}

// toolMessage 解出工具回执正文：V5 是裸 string（V4 包一层信封再解）。
func toolMessage(t *testing.T, out string) string {
	t.Helper()
	return out
}

// toJSON 工具参数（V4 同名帮手）。
func toJSON(t *testing.T, v any) json.RawMessage {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

var proposalMD = `包3技术标 第三版

目录
第1章 项目实施方案 …… 3
1.1 总体部署 …… 4

# 第1章 项目实施方案
本章说明总体部署。

## 1.1 总体部署
分 A、B、C 三个施工区，先北后南。

## 1.2 施工降水
基坑降水采用管井降水，降水期间监测周边建筑物沉降。
如发现沉降超限，立即回灌并停止降水。

# 第4章 安全保障方案
安全管理体系与应急预案。

## 4.3 危险源辨识
基坑边坡失稳、扬尘、噪声为主要危险源。
边坡失稳的防控措施：分层开挖、及时支护。

### 4.3.1 危险源清单

| 序号 | 危险源 | 控制措施 |
|---|---|---|
| 1 | 边坡失稳 | 分层开挖 |
| 2 | 扬尘 | 洒水覆盖 |

## 4.4 监测
监测点布置与预警值。
`

func TestProposalSaveToolManagesRelativeImages(t *testing.T) {
	st := proposalTestEnv(t)
	dir := t.TempDir()
	raw, err := base64.StdEncoding.DecodeString("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Wl9sAAAAASUVORK5CYII=")
	if err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(dir, "images"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "images", "flow.png"), raw, 0o644); err != nil {
		t.Fatal(err)
	}
	// V4 断言（不带 confirm 直接落库）→ V5 confirm 写入闸：正式录入带 confirm:true。
	// 依据 proposaltools/helpers.go 重接线清单「confirm 写入闸：proposal_save 强制演练组」。
	save := NewSaveTool(st, dir)
	out, err := save.Execute(context.Background(), toJSON(t, map[string]any{
		"title":   "工具图片方案",
		"confirm": true,
		"sections": []map[string]any{{
			"level": 1, "title": "第一章", "body": "![流程图](images/flow.png)",
		}},
	}))
	if err != nil {
		t.Fatal(err)
	}
	if msg := toolMessage(t, out); !strings.Contains(msg, "图片资产**: 已托管 1 张") {
		t.Fatalf("回执缺少资产说明:\n%s", msg)
	}
	p, err := st.Resolve("工具图片方案")
	if err != nil || p == nil {
		t.Fatalf("Resolve: %v %+v", err, p)
	}
	secs, err := st.Outline(p.ID)
	if err != nil || len(secs) != 1 {
		t.Fatalf("Outline: %v %+v", err, secs)
	}
	read, err := st.Read(secs[0].ID, proposal.ReadOpt{Limit: proposal.ReadAll})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(read.Text, "gaea-asset://") {
		t.Fatalf("工具保存后正文未改写资产引用: %s", read.Text)
	}
}

func TestProposalImageEndToEndDocxConvertAndSave(t *testing.T) {
	st := proposalTestEnv(t)
	dir := t.TempDir()
	const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Wl9sAAAAASUVORK5CYII="
	raw, err := base64.StdEncoding.DecodeString(png)
	if err != nil {
		t.Fatal(err)
	}
	imagePath := filepath.Join(dir, "figure.png")
	if err := os.WriteFile(imagePath, raw, 0o644); err != nil {
		t.Fatal(err)
	}
	docxPath := filepath.Join(dir, "source.docx")
	script := `
from docx import Document
from docx.shared import Inches
d = Document()
d.add_heading("第一章 工艺", level=1)
d.add_paragraph("工艺流程如下：")
d.add_picture(r"` + imagePath + `", width=Inches(0.25))
d.save(r"` + docxPath + `")
`
	if out, err := exec.Command("python", "-c", script).CombinedOutput(); err != nil {
		t.Skipf("python-docx 不可用，跳过: %v %s", err, out)
	}
	// V4 未探 markitdown（V4 的转换链在缺它时另有兜底）；保图路依赖它，按移植
	// 规矩「外部二进制不在时 t.Skip」显式探一次（口径同 docmd.markitdownAvailable）。
	if out, err := exec.Command("python", "-m", "markitdown", "--help").CombinedOutput(); err != nil {
		t.Skipf("markitdown 不可用，跳过: %v %s", err, out)
	}
	mdPath := filepath.Join(dir, "exports", "source.md")
	convertArgs := toJSON(t, map[string]any{
		"path": docxPath, "output": mdPath, "preserve_images": true,
	})
	// V4 (formatConvert{workDir: dir}) → V5 officetools.NewFormatConvertTool(workRoot)。
	if _, err := officetools.NewFormatConvertTool(dir).Execute(context.Background(), convertArgs); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(mdPath)
	if err != nil {
		t.Fatal(err)
	}
	headingLine := 0
	for i, line := range strings.Split(string(data), "\n") {
		if strings.Contains(line, "第一章 工艺") {
			headingLine = i + 1
			break
		}
	}
	if headingLine == 0 {
		t.Fatalf("转换结果缺少标题:\n%s", data)
	}
	// confirm:true：V5 写入闸（V4 直接落库）。
	out, err := NewSaveTool(st, dir).Execute(context.Background(), toJSON(t, map[string]any{
		"title":       "DOCX 图文端到端",
		"confirm":     true,
		"source_file": filepath.ToSlash(filepath.Join("exports", "source.md")),
		"outline": []map[string]any{{
			"level": 1, "title": "第一章 工艺", "line": headingLine,
		}},
		"finalize": true,
	}))
	if err != nil {
		t.Fatal(err)
	}
	if msg := toolMessage(t, out); !strings.Contains(msg, "已托管 1 张") {
		t.Fatalf("录入回执缺少图片资产:\n%s", msg)
	}
	p, err := st.Resolve("DOCX 图文端到端")
	if err != nil || p == nil {
		t.Fatalf("Resolve: %v %+v", err, p)
	}
	secs, err := st.Outline(p.ID)
	if err != nil || len(secs) != 1 {
		t.Fatalf("Outline: %v %+v", err, secs)
	}
	read, err := st.Read(secs[0].ID, proposal.ReadOpt{Limit: proposal.ReadAll})
	if err != nil {
		t.Fatal(err)
	}
	start := strings.Index(read.Text, "gaea-asset://")
	if start < 0 {
		t.Fatalf("正文未改写资产引用: %s", read.Text)
	}
	ref := read.Text[start : start+len("gaea-asset://")+64]
	if _, err := st.AssetDataURL(ref); err != nil {
		t.Fatalf("托管图片不可读: %v", err)
	}
}

func TestProposalSaveOutlineBatchesSearchRead(t *testing.T) {
	st := proposalTestEnv(t)
	useFakeModels(t) // V4 同名帮手：语义缝注入假模型
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "bao3.md"), []byte(proposalMD), 0o644); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	save := NewSaveTool(st, dir)
	search := NewSearchTool(st)
	read := NewReadTool(st)

	// 第一批：相对路径按工作区解析；不收尾。confirm:true（V5 写入闸，V4 无）。
	out, err := save.Execute(ctx, toJSON(t, map[string]any{
		"title": "包3技术标 第三版", "project_type": "技术标", "year": "2026",
		"confirm":     true,
		"source_file": "bao3.md",
		"outline": []map[string]any{
			{"level": 1, "title": "第1章 项目实施方案"},
			{"level": 2, "title": "1.1 总体部署"},
			{"level": 2, "title": "1.2 施工降水"},
		},
	}))
	if err != nil {
		t.Fatalf("第一批: %v", err)
	}
	msg := toolMessage(t, out)
	for _, want := range []string{"录入中", "新增 3 个标题节点", "已录到第 13 行", "首个标题前 6 行", "已向量化", "mode=append"} {
		if !strings.Contains(msg, want) {
			t.Fatalf("第一批回执缺 %q:\n%s", want, msg)
		}
	}
	// 第二批：续录 + 收尾（title 不变，元信息不丢）
	out, err = save.Execute(ctx, toJSON(t, map[string]any{
		"title": "包3技术标 第三版", "mode": "append", "confirm": true,
		"source_file": filepath.Join(dir, "bao3.md"), "finalize": true,
		"outline": []map[string]any{
			{"level": 1, "title": "第4章 安全保障方案"},
			{"level": 2, "title": "4.3 危险源辨识"},
			{"level": 3, "title": "危险源清单"},
			{"level": 2, "title": "监测"},
		},
	}))
	if err != nil {
		t.Fatalf("第二批: %v", err)
	}
	msg = toolMessage(t, out)
	for _, want := range []string{"已录入方案库：", "累计 7 个节点", "1 级 2 / 2 级 4 / 3 级 1"} {
		if !strings.Contains(msg, want) {
			t.Fatalf("第二批回执缺 %q:\n%s", want, msg)
		}
	}
	if strings.Contains(msg, "过长小节") {
		t.Fatalf("短小节不应报过长:\n%s", msg)
	}

	// 检索：关键词（两字词兜底）
	out, err = search.Execute(ctx, toJSON(t, map[string]any{"query": "扬尘"}))
	if err != nil {
		t.Fatalf("search 扬尘: %v", err)
	}
	msg = toolMessage(t, out)
	for _, want := range []string{"方案库命中 2 条", "4.3 危险源辨识", "【扬尘】", "proposal_read section_id=", "已本地精排"} {
		if !strings.Contains(msg, want) {
			t.Fatalf("检索回执缺 %q:\n%s", want, msg)
		}
	}
	// 检索：换了说法（语义路补上）
	out, _ = search.Execute(ctx, toJSON(t, map[string]any{"query": "降水的时候旁边房子沉了怎么办"}))
	msg = toolMessage(t, out)
	if !strings.Contains(msg, "1.2 施工降水") || !strings.Contains(msg, "语义相似度") {
		t.Fatalf("语义路应召回 1.2 施工降水:\n%s", msg)
	}
	// 检索：标题树、方案清单、过滤、空结果
	out, _ = search.Execute(ctx, toJSON(t, map[string]any{"proposal": "包3技术标 第三版"}))
	msg = toolMessage(t, out)
	if !strings.Contains(msg, "标题树（共 7 节）") || !strings.Contains(msg, "] 第1章 项目实施方案（9 字）") || !strings.Contains(msg, "] 4.3.1 危险源清单") {
		t.Fatalf("标题树:\n%s", msg)
	}
	out, _ = search.Execute(ctx, toJSON(t, map[string]any{"proposal": "包3技术标 第三版", "level": 3}))
	if msg = toolMessage(t, out); !strings.Contains(msg, "共 1 节") {
		t.Fatalf("层级过滤的标题树:\n%s", msg)
	}
	out, _ = search.Execute(ctx, toJSON(t, map[string]any{}))
	if msg = toolMessage(t, out); !strings.Contains(msg, "方案库概览（1 份）") || !strings.Contains(msg, "7/7") {
		t.Fatalf("方案清单:\n%s", msg)
	}
	// 标题路：只看标题树（骨架参照），标题本身命中者优先
	out, _ = search.Execute(ctx, toJSON(t, map[string]any{"query": "危险源", "scope": "title"}))
	msg = toolMessage(t, out)
	if !strings.Contains(msg, "方案库命中 2 条（title）") || !strings.Contains(msg, "4.3.1 危险源清单") ||
		strings.Index(msg, "1. 4.3 危险源辨识") > strings.Index(msg, "4.3.1 危险源清单") {
		t.Fatalf("标题路:\n%s", msg)
	}
	out, _ = search.Execute(ctx, toJSON(t, map[string]any{"query": "完全查不到的词"}))
	if msg = toolMessage(t, out); !strings.Contains(msg, "未命中") {
		t.Fatalf("空结果:\n%s", msg)
	}
	if _, err := search.Execute(ctx, toJSON(t, map[string]any{"query": "x", "scope": "bogus"})); err == nil {
		t.Fatal("非法 scope 应报错")
	}

	// 读取：整节 / 命中段落 / 子树 / 分页
	p, _ := st.Resolve("包3技术标 第三版")
	secs, _ := st.Outline(p.ID)
	byTitle := map[string]int64{}
	for _, s := range secs {
		byTitle[s.Title] = s.ID
	}
	out, err = read.Execute(ctx, toJSON(t, map[string]any{"section_id": byTitle["4.3 危险源辨识"]}))
	if err != nil {
		t.Fatalf("read: %v", err)
	}
	msg = toolMessage(t, out)
	for _, want := range []string{"## 4.3 危险源辨识", "**路径**: 第4章 安全保障方案 › 4.3 危险源辨识", "基坑边坡失稳、扬尘、噪声为主要危险源。", "[", "] 4.3.1 危险源清单（", "共 40 字，本次返回第 1~40 字。"} {
		if !strings.Contains(msg, want) {
			t.Fatalf("阅读回执缺 %q:\n%s", want, msg)
		}
	}
	out, _ = read.Execute(ctx, toJSON(t, map[string]any{"section_id": byTitle["4.3 危险源辨识"], "query": "扬尘"}))
	if msg = toolMessage(t, out); !strings.Contains(msg, "取到 1 处") || !strings.Contains(msg, "【扬尘】") {
		t.Fatalf("按词取段落:\n%s", msg)
	}
	out, _ = read.Execute(ctx, toJSON(t, map[string]any{"section_id": byTitle["4.3 危险源辨识"], "scope": "subtree", "query": "洒水"}))
	if msg = toolMessage(t, out); !strings.Contains(msg, "连子节 1 个") || !strings.Contains(msg, "（出自子节 4.3.1 危险源清单）") {
		t.Fatalf("子树取段落:\n%s", msg)
	}
	out, _ = read.Execute(ctx, toJSON(t, map[string]any{"section_id": byTitle["第1章 项目实施方案"], "limit": 5}))
	if msg = toolMessage(t, out); !strings.Contains(msg, "未完，继续读：offset=5") {
		t.Fatalf("分页:\n%s", msg)
	}
	if _, err := read.Execute(ctx, toJSON(t, map[string]any{"section_id": 99999})); err == nil || !strings.Contains(err.Error(), "不存在") {
		t.Fatalf("不存在的小节: %v", err)
	}
	if _, err := read.Execute(ctx, toJSON(t, map[string]any{})); err == nil {
		t.Fatal("缺 section_id 应报错")
	}
}

func TestProposalSaveLongSectionHinted(t *testing.T) {
	st := proposalTestEnv(t)
	useFakeModels(t)
	body := strings.Repeat("工艺说明。", 2000) // 1 万字
	// confirm:true（V5 写入闸，V4 无）。
	out, err := NewSaveTool(st, "").Execute(context.Background(), toJSON(t, map[string]any{
		"title":   "长节方案",
		"confirm": true,
		"sections": []map[string]any{
			{"level": 1, "title": "第一章 施工工艺", "body": body},
			{"level": 1, "title": "第二章 保证措施", "body": "简述。"},
		},
	}))
	if err != nil {
		t.Fatal(err)
	}
	msg := toolMessage(t, out)
	if !strings.Contains(msg, "过长小节") || !strings.Contains(msg, "第一章 施工工艺（1.0 万字）") {
		t.Fatalf("过长小节应提示:\n%s", msg)
	}
}

func TestProposalSaveGuards(t *testing.T) {
	st := proposalTestEnv(t)
	useFakeModels(t)
	ctx := context.Background()
	save := NewSaveTool(st, "")
	// confirm:true（V5 写入闸，V4 直接落库）。
	if _, err := save.Execute(ctx, toJSON(t, map[string]any{
		"title": "技术标 甲", "confirm": true,
		"sections": []map[string]any{{"level": 1, "title": "第一章", "body": "正文。"}},
	})); err != nil {
		t.Fatal(err)
	}
	// 同名未确认：拒，并说清三条出路（V5 未带 confirm 一律按演练执行，演练里
	// 同名守卫照样拦——错误文案与 V4 同源 ExistsError）
	_, err := save.Execute(ctx, toJSON(t, map[string]any{
		"title": "技术标 甲", "sections": []map[string]any{{"level": 1, "title": "别的", "body": "x"}},
	}))
	if err == nil || !strings.Contains(err.Error(), "已有同名方案") || !strings.Contains(err.Error(), "overwrite=true") {
		t.Fatalf("同名未确认应拒: %v", err)
	}
	// 跳级 / 空 / 非法 mode / 两形态同给
	if _, err := save.Execute(ctx, toJSON(t, map[string]any{"title": "跳级", "sections": []map[string]any{
		{"level": 1, "title": "第一章", "body": "x"}, {"level": 3, "title": "直接三级", "body": "y"}}})); err == nil || !strings.Contains(err.Error(), "跳级") {
		t.Fatalf("跳级应 fail-closed: %v", err)
	}
	if _, err := save.Execute(ctx, toJSON(t, map[string]any{"title": "空", "sections": []map[string]any{}})); err == nil {
		t.Fatal("空录入应报错")
	}
	if _, err := save.Execute(ctx, toJSON(t, map[string]any{"title": "x", "mode": "merge", "sections": []map[string]any{
		{"level": 1, "title": "a", "body": "b"}}})); err == nil || !strings.Contains(err.Error(), "mode 只能是") {
		t.Fatalf("非法 mode: %v", err)
	}
	// 源文件：缺、类型不对、找不到标题
	dir := t.TempDir()
	word := filepath.Join(dir, "方案.docx")
	if err := os.WriteFile(word, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	_, err = save.Execute(ctx, toJSON(t, map[string]any{"title": "x", "outline": []map[string]any{{"level": 1, "title": "a"}}}))
	if err == nil || !strings.Contains(err.Error(), "source_file") {
		t.Fatalf("缺源文件: %v", err)
	}
	_, err = save.Execute(ctx, toJSON(t, map[string]any{"title": "x", "source_file": word, "outline": []map[string]any{{"level": 1, "title": "a"}}}))
	if err == nil || !strings.Contains(err.Error(), "format_convert") {
		t.Fatalf("Word 应指引先转 Markdown: %v", err)
	}
	md := filepath.Join(dir, "a.md")
	if err := os.WriteFile(md, []byte("一、总则\n正文。"), 0o644); err != nil {
		t.Fatal(err)
	}
	_, err = save.Execute(ctx, toJSON(t, map[string]any{"title": "x", "source_file": md, "outline": []map[string]any{{"level": 1, "title": "没有的标题"}}}))
	if err == nil || !strings.Contains(err.Error(), "找不到") {
		t.Fatalf("找不到标题应报错: %v", err)
	}
	// 引擎会话件不能当来源
	_, err = save.Execute(ctx, toJSON(t, map[string]any{"title": "x", "source_file": filepath.Join(dir, ".gaea", "sessions", "x.md"),
		"outline": []map[string]any{{"level": 1, "title": "a"}}}))
	if err == nil || !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("会话件围栏: %v", err)
	}
}

// 本地模型不可用：录入照常落库，检索降级为全文路，都不报错；模型恢复后
// 检索时自动补齐向量。
func TestProposalDegradesWhenLocalModelsDown(t *testing.T) {
	st := proposalTestEnv(t)
	useDeadModels(t)
	ctx := context.Background()
	save, search := NewSaveTool(st, ""), NewSearchTool(st)
	// confirm:true（V5 写入闸，V4 直接落库）。
	out, err := save.Execute(ctx, toJSON(t, map[string]any{
		"title":   "降级方案",
		"confirm": true,
		"sections": []map[string]any{
			{"level": 1, "title": "第一章", "body": "基坑降水采用管井降水，降水期间监测周边建筑物沉降。"},
			{"level": 1, "title": "第二章", "body": "边坡失稳的防控措施。"},
		},
	}))
	if err != nil {
		t.Fatalf("模型不可用时录入不应失败: %v", err)
	}
	if msg := toolMessage(t, out); !strings.Contains(msg, "向量化中断") {
		t.Fatalf("回执应如实说明向量化未完成:\n%s", msg)
	}
	out, err = search.Execute(ctx, toJSON(t, map[string]any{"query": "边坡失稳"}))
	if err != nil {
		t.Fatalf("模型不可用时检索不应失败: %v", err)
	}
	msg := toolMessage(t, out)
	if !strings.Contains(msg, "方案库命中 1 条") || !strings.Contains(msg, "全文路") {
		t.Fatalf("应降级为全文路并如实说明:\n%s", msg)
	}
	// 模型恢复：检索时补齐向量，语义路随之可用
	f := useFakeModels(t)
	out, err = search.Execute(ctx, toJSON(t, map[string]any{"query": "降水的时候旁边房子沉了怎么办"}))
	if err != nil {
		t.Fatal(err)
	}
	msg = toolMessage(t, out)
	if !strings.Contains(msg, "第一章") || f.embedCalls.Load() == 0 {
		t.Fatalf("模型恢复后应自动补齐并走语义路:\n%s", msg)
	}
}

// 复盘 T7（2026-11-27）：年度参数传数字不得再报「参数无效」——metaStr 按字面收。
func TestProposalMetaYearAcceptsNumber(t *testing.T) {
	var p struct {
		Year metaStr `json:"year"`
	}
	if err := json.Unmarshal([]byte(`{"year": 2026}`), &p); err != nil {
		t.Fatalf("数字年度应可解析: %v", err)
	}
	if string(p.Year) != "2026" {
		t.Fatalf("数字年度应收成字面 2026，得到 %q", string(p.Year))
	}
	if err := json.Unmarshal([]byte(`{"year": "2027"}`), &p); err != nil {
		t.Fatalf("字符串年度应可解析: %v", err)
	}
	if string(p.Year) != "2027" {
		t.Fatalf("字符串年度应原样，得到 %q", string(p.Year))
	}
	if err := json.Unmarshal([]byte(`{"year": null}`), &p); err != nil {
		t.Fatalf("null 应可解析: %v", err)
	}
	if string(p.Year) != "2027" {
		t.Fatalf("null 应保持原值不动，得到 %q", string(p.Year))
	}
}

// 复盘 T7 端到端：proposal_save 的 year 传数字（dry_run 演练不写库）不再报参数无效。
// V5 写入闸下未带 confirm 本来就一律演练，与显式 dry_run=true 同口径。
func TestProposalSaveNumericYearDryRun(t *testing.T) {
	st := proposalTestEnv(t)
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "year.md"), []byte("# 第1章 演练\n\n正文。\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	save := NewSaveTool(st, dir)
	out, err := save.Execute(context.Background(), toJSON(t, map[string]any{
		"title": "数字年度演练", "year": 2026, "source_file": "year.md", "dry_run": true,
		"outline": []map[string]any{{"level": 1, "title": "第1章 演练"}},
	}))
	if err != nil {
		t.Fatalf("数字年度应可演练: %v", err)
	}
	msg := toolMessage(t, out)
	if !strings.Contains(msg, "演练") {
		t.Fatalf("演练回执异常:\n%s", msg)
	}
}
