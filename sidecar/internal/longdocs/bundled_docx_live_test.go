package longdocs

// bundled_docx_live_test.go — 内嵌 create_docx.py 的实弹回归（2026-12-24 丰宁反馈）：
//
// 2026-12-23 方案反馈批给 add_table 加列宽分配时写下
// 「(sec.page_width - sec.left_margin - sec.right_margin).twips」——python-docx 的
// Length 不定义 __sub__，相减即回 int，含表 Markdown 导 docx 必崩（三旁车的
// docx / pdf 导出整链不可用）。当晚 verify-all 全绿却没拦住：此前没有任何测试用真
// python-docx 跑过内嵌脚本，「验证」只是在 exe 里 grep 标记串。
//
// 本测试走 gaeaExportDeliverable 同一条链（内嵌物化 → 能力探测 → 参数拼装 →
// python → 回执解析），输入带题注、表、图，再解开落盘的 docx 断言表格结构。
// python / python-docx 缺席时：GAEA_LIVE_PYTHON_REQUIRED 非空（verify-all 设）即
// 失败——开发机上这两样是导出链的硬前提，不许静默跳过；平时单跑 go test 则 Skip。
import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

// requireLivePythonDocx python + python-docx 在位才跑；缺席时按 GAEA_LIVE_PYTHON_REQUIRED
// 决定是红还是 Skip（见文件头）。
func requireLivePythonDocx(t *testing.T) {
	t.Helper()
	out, err := exec.Command("python", "-c", "import docx").CombinedOutput()
	if err == nil {
		return
	}
	msg := fmt.Sprintf("内嵌 create_docx.py 实弹回归需要 python + python-docx（python -c \"import docx\" 失败）: %v\n%s", err, bytes.TrimSpace(out))
	if os.Getenv("GAEA_LIVE_PYTHON_REQUIRED") != "" {
		t.Fatalf("%s\nGAEA_LIVE_PYTHON_REQUIRED 已设：开发机上 python-docx 是 docx 导出链的硬前提（pip install python-docx）", msg)
	}
	t.Skip(msg)
}

// xmlNode document.xml 的极简树：只记本地名与属性（正文元素全在 w: 命名空间下，
// 不辨命名空间），够断言结构用。
type xmlNode struct {
	name     xml.Name
	attrs    map[string]string
	text     string
	parent   *xmlNode
	children []*xmlNode
}

func (n *xmlNode) attr(local string) string { return n.attrs[local] }

// allText 自身与全部后代的文字（w:t 在 run 下面一层，单元格/段落的文字要下钻取）。
func (n *xmlNode) allText() string {
	var sb strings.Builder
	var walk func(*xmlNode)
	walk = func(x *xmlNode) {
		sb.WriteString(x.text)
		for _, c := range x.children {
			walk(c)
		}
	}
	walk(n)
	return sb.String()
}

func (n *xmlNode) child(local string) *xmlNode {
	for _, c := range n.children {
		if c.name.Local == local {
			return c
		}
	}
	return nil
}

func (n *xmlNode) childrenNamed(local string) []*xmlNode {
	var out []*xmlNode
	for _, c := range n.children {
		if c.name.Local == local {
			out = append(out, c)
		}
	}
	return out
}

// has 是否有指定本地名的后代元素。
func (n *xmlNode) has(local string) bool {
	for _, c := range n.children {
		if c.name.Local == local || c.has(local) {
			return true
		}
	}
	return false
}

func parseDocXML(t *testing.T, raw []byte) *xmlNode {
	t.Helper()
	root := &xmlNode{}
	cur := root
	dec := xml.NewDecoder(bytes.NewReader(raw))
	for {
		tok, err := dec.Token()
		if err == io.EOF {
			return root
		}
		if err != nil {
			t.Fatalf("document.xml 解析: %v", err)
		}
		switch e := tok.(type) {
		case xml.StartElement:
			n := &xmlNode{name: e.Name, attrs: map[string]string{}, parent: cur}
			for _, a := range e.Attr {
				n.attrs[a.Name.Local] = a.Value
			}
			cur.children = append(cur.children, n)
			cur = n
		case xml.EndElement:
			cur = cur.parent
		case xml.CharData:
			cur.text += string(e)
		}
	}
}

func readZipEntry(t *testing.T, path, name string) []byte {
	t.Helper()
	zr, err := zip.OpenReader(path)
	if err != nil {
		t.Fatalf("打开 docx: %v", err)
	}
	defer func() { _ = zr.Close() }()
	for _, f := range zr.File {
		if f.Name != name {
			continue
		}
		rc, err := f.Open()
		if err != nil {
			t.Fatalf("读 %s: %v", name, err)
		}
		b, err := io.ReadAll(rc)
		_ = rc.Close()
		if err != nil {
			t.Fatalf("读 %s: %v", name, err)
		}
		return b
	}
	t.Fatalf("docx 里没有 %s", name)
	return nil
}

func attrInt(t *testing.T, n *xmlNode, local string) int {
	t.Helper()
	v, err := strconv.Atoi(n.attr(local))
	if err != nil {
		t.Fatalf("<%s %s=%q> 不是整数", n.name.Local, local, n.attr(local))
	}
	return v
}

func writeLivePNG(t *testing.T, path string) {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 40, 20))
	for x := 0; x < 40; x++ {
		for y := 0; y < 20; y++ {
			img.Set(x, y, color.RGBA{R: 0x2E, G: 0x74, B: 0xB5, A: 0xFF})
		}
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	fh, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	if err := png.Encode(fh, img); err != nil {
		_ = fh.Close()
		t.Fatal(err)
	}
	_ = fh.Close()
}

func TestBundledCreateDocxLive(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)

	root := t.TempDir()
	prevRoot := workRoot()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot(prevRoot) })
	// 物化缓存的根取 LOCALAPPDATA：指进临时目录，不碰机器上的
	// %LOCALAPPDATA%\gaea\builtin-skills（在跑的旁车正用着它）。
	t.Setenv("LOCALAPPDATA", filepath.Join(root, "localappdata"))
	// 图走工作区相对路径：--base-dir 解析（office_generate 的 output_path 同口径）。
	writeLivePNG(t, filepath.Join(root, "figs", "flow.png"))

	const liveMD = `# 回归报告

## 1 概述

正文一段，引用 表1-1 与 图1-1。
![图1-2 紧贴正文行的图](figs/flow.png)
> ![图1-3 引用块里的图](figs/flow.png)

表1-1 主要设备表

| 序号 | 设备名称 | 单价（元） | 规格与备注 |
|---|---|---|---|
| 1 | 水泥 | 839.85 | 42.5 级散装水泥，进场须复检安定性与凝结时间，按批留样 |
| 2 | 钢筋 | 4,102.50 | HRB400E |

![图1-1 工艺流程示意](figs/flow.png)

图1-1 工艺流程示意

## 2 结论

结束。
`
	// 参数面对齐 longdoc_build / office_generate 的真实调用：封面 + 目录两遍法的
	// 静态目录（--toc-spec）+ 页眉页脚 + 编号联动 + 报告模板。
	in := ExportDeliverableInput{
		Format:           "docx",
		Template:         "报告",
		Title:            "回归报告",
		Cover:            true,
		TOC:              true,
		Header:           "回归测试页眉",
		Footer:           "第 {page} 页",
		HeadingNumbering: "on",
		Markdown:         liveMD,
		OutputPath:       "out/live.docx",
		// 相对 output_path 的锚（2026-12-24）：显式 Workspace；不带给相对路径
		// 会被拒（见 TestExportRelativeOutputNeedsWorkspace）。
		Workspace: root,
		TocEntries: []ExportTocEntry{
			{Text: "回归报告", Level: 1, Page: "—"},
			{Text: "1 概述", Level: 2, Page: "—"},
			{Text: "2 结论", Level: 2, Page: "—"},
		},
	}
	start := time.Now()
	res, degrade, err := gaeaExportDeliverable(in)
	if err != nil {
		t.Fatalf("含表 Markdown 导 docx 失败: %v", err)
	}
	// 三张图都要嵌进去：紧贴正文行的图行与引用块里的图行此前会被段落累积 / 图行
	// 正则吞掉（2026-12-24 丰宁实测 4 处图引只嵌进 3 张，回执照报成功）。
	if res.Images != 3 || !res.ImagesKnown {
		t.Fatalf("内嵌图片回执 = %d（known=%v），要 3 张且已知——图行被吞或工作区相对路径没按 --base-dir 解析", res.Images, res.ImagesKnown)
	}
	if degrade != "" {
		t.Fatalf("内嵌脚本应认全部扩展参数，却报降级: %s", degrade)
	}

	// 跑的必须是内嵌这一份（工作区播种副本优先的查找序没被临时根意外命中）。
	// 2027-01-02 目录物化后缓存地址按**整目录哈希**换址（skillDirHash：按文件名
	// 排序的文件名+字节），单文件 sha256 不再构成路径——断言改为：物化落点在
	// 缓存根下且字节等于镜像（成套性由 TestMaterializeBundledDirSkills 钉）。
	emb, err := bundledFS.ReadFile("bundled/docx/create_docx.py")
	if err != nil {
		t.Fatal(err)
	}
	cached, merr := materializeBundledScript("docx/scripts/create_docx.py")
	if merr != nil {
		t.Fatalf("物化内嵌脚本失败: %v", merr)
	}
	if !strings.HasPrefix(filepath.ToSlash(cached), filepath.ToSlash(bundledSkillCacheRoot())+"/") {
		t.Fatalf("物化落点应在缓存根下: %q", cached)
	}
	if got, rerr := os.ReadFile(cached); rerr != nil || !bytes.Equal(lfOnly(got), lfOnly(emb)) {
		t.Fatalf("物化副本与内嵌脚本不一致: %v", rerr)
	}

	doc := parseDocXML(t, readZipEntry(t, filepath.Join(root, "out", "live.docx"), "word/document.xml"))
	if len(doc.children) != 1 {
		t.Fatalf("document.xml 根元素数 = %d，要 1", len(doc.children))
	}
	// parseDocXML 的根是合成节点，document 元素在它下面一层。
	body := doc.children[0].child("body")
	if body == nil {
		t.Fatal("document.xml 没有 body")
	}
	pgSz, pgMar := body.child("sectPr").child("pgSz"), body.child("sectPr").child("pgMar")
	textWidth := attrInt(t, pgSz, "w") - attrInt(t, pgMar, "left") - attrInt(t, pgMar, "right")

	kids := body.children
	tblAt := -1
	for i, k := range kids {
		if k.name.Local == "tbl" {
			if tblAt >= 0 {
				t.Fatal("正文表数超过 1")
			}
			tblAt = i
		}
	}
	if tblAt < 0 {
		t.Fatal("正文没有表")
	}
	tbl := kids[tblAt]

	// 列宽：tblGrid 四列、和严格等于版心宽；短标签列 / 数值列不低于「内容放得下」
	// 的下限（纯按权重分配会把它们压到放不下「序号」「4,102.50」），长文本列最宽。
	// 字宽 em=12pt×20=240 twips（报告模板缺省字号）；下限=需求×em×1.08+内边距 216，
	// int 截断差 1 twips 留容差。
	grid := tbl.child("tblGrid")
	if grid == nil {
		t.Fatal("表没有 tblGrid")
	}
	cols := grid.childrenNamed("gridCol")
	if len(cols) != 4 {
		t.Fatalf("tblGrid 列数 = %d，要 4", len(cols))
	}
	widths := make([]int, len(cols))
	sumW := 0
	for i, c := range cols {
		widths[i] = attrInt(t, c, "w")
		sumW += widths[i]
	}
	if sumW != textWidth {
		t.Fatalf("列宽和 = %d，版心宽 = %d（twips）", sumW, textWidth)
	}
	floor := func(units float64) int { return int(units*240*1.08) + 216 - 1 }
	if w := widths[0]; w < floor(2) { // 「序号」两个字
		t.Fatalf("序号列宽 %d 低于下限 %d：短标签被压折行", w, floor(2))
	}
	if w := widths[1]; w < floor(4) { // 「设备名称」四个字
		t.Fatalf("设备名称列宽 %d 低于下限 %d", w, floor(4))
	}
	if w := widths[2]; w < floor(5) { // 「单价（元）」五个字
		t.Fatalf("单价列宽 %d 低于下限 %d：数值被拆行", w, floor(5))
	}
	if !(widths[3] > widths[2] && widths[2] >= widths[1] && widths[1] >= widths[0]) {
		t.Fatalf("列宽次序不对（长文本列应最宽）: %v", widths)
	}

	// 表头跨页重复 + 全部行不拆分。
	rows := tbl.childrenNamed("tr")
	if len(rows) != 3 {
		t.Fatalf("表行数 = %d，要 3（表头 + 2 数据行）", len(rows))
	}
	for i, r := range rows {
		if len(r.childrenNamed("tc")) != 4 {
			t.Fatalf("第 %d 行单元格数不是 4", i+1)
		}
		if r.child("trPr") == nil || r.child("trPr").child("cantSplit") == nil {
			t.Fatalf("第 %d 行缺 w:cantSplit（行会被拆到两页）", i+1)
		}
	}
	if r0 := rows[0]; r0.child("trPr") == nil || r0.child("trPr").child("tblHeader") == nil {
		t.Fatal("表头行缺 w:tblHeader（跨页不重复表头）")
	}
	if h := rows[0].childrenNamed("tc"); !strings.Contains(h[1].allText(), "设备名称") {
		t.Fatalf("表头内容不对: %q", h[1].allText())
	}

	// 表题注紧跟表前且 keepNext；图段落紧跟题注前且 keepNext（题注/表注不孤行）。
	caption := kids[tblAt-1]
	if caption.name.Local != "p" || !strings.Contains(caption.allText(), "表1-1") {
		t.Fatalf("表前一段不是表题注: %q", caption.allText())
	}
	if caption.child("pPr") == nil || caption.child("pPr").child("keepNext") == nil {
		t.Fatal("表题注缺 w:keepNext（题注可能与表体分页）")
	}
	picAt, pics, drawings := -1, 0, 0
	for i, k := range kids {
		if k.name.Local == "p" && k.has("drawing") {
			picAt, pics = i, pics+1
			drawings += len(childrenNamedDeep(k, "drawing"))
		}
	}
	// 2027-01-02 图组线（fbmyab70br-0）：图1-2 与图1-3 两行连续图引（中间无空行/
	// 无题注行/无其他块）成同排图组——一个段落两张 drawing；图1-1 独行仍是独立
	// 图段。图段落数 3→2，drawing 总数恒 3（「图行被吞」的原始断言面不变）。
	if pics != 2 {
		t.Fatalf("正文图段落 = %d，要 2（连续图引行成同排图组）", pics)
	}
	if drawings != 3 {
		t.Fatalf("内嵌 drawing 总数 = %d，要 3（图行被吞或工作区相对路径没按 --base-dir 解析）", drawings)
	}
	// 被吞的图引会以 Markdown 原文漏进正文段：一段都不许有。
	for i, k := range kids {
		if k.name.Local == "p" && strings.Contains(k.allText(), "![") {
			t.Fatalf("第 %d 个正文段漏出 Markdown 图引原文: %q", i, k.allText())
		}
	}
	if picAt < 0 {
		t.Fatal("正文没有图")
	}
	if kids[picAt].child("pPr") == nil || kids[picAt].child("pPr").child("keepNext") == nil {
		t.Fatal("图段落缺 w:keepNext（图可能与题注分页）")
	}
	if nxt := kids[picAt+1]; !strings.Contains(nxt.allText(), "图1-1") {
		t.Fatalf("图后一段不是图题注: %q", nxt.allText())
	}
	t.Logf("内嵌 create_docx.py 实弹通过（列宽 %v / 版心 %d twips，耗时 %s）", widths, textWidth, time.Since(start).Round(time.Millisecond))
}
