package docmd

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// V5 移植注记（2026-12-27，V4 internal/docmd/docmd_test.go 原样移植）：
// V4 的 buildDocxWithTable 用 github.com/carmel/gooxml 构造样例 docx——gooxml
// 不是 V5 sidecar 的依赖（go.mod 无此包），改用 archive/zip 手工构造等价 docx
// （document.xml + styles.xml，样式名走 Word 内置「heading 1/2」口径，markitdown
// 的 mammoth 按样式名认标题）。两个测试的断言与 V4 逐字一致，未改弱。

// buildDocxWithTable creates a .docx containing a styled table (with w:tcPr /
// shading, exactly what python-docx emits) plus headings and a list.
func buildDocxWithTable(t *testing.T) string {
	t.Helper()
	var b strings.Builder
	b.WriteString(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>`)
	b.WriteString(`<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>项目周报</w:t></w:r></w:p>`)
	b.WriteString(`<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>数据汇总</w:t></w:r></w:p>`)
	b.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders><w:top w:val="single"/><w:left w:val="single"/><w:bottom w:val="single"/><w:right w:val="single"/></w:tblBorders></w:tblPr>`)
	cells := [][]string{{"指标", "本周", "上周"}, {"需求完成", "8", "5"}, {"缺陷修复", "3", "2"}}
	for _, row := range cells {
		b.WriteString(`<w:tr>`)
		for _, cell := range row {
			b.WriteString(`<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr><w:p><w:r><w:t>` + cell + `</w:t></w:r></w:p></w:tc>`)
		}
		b.WriteString(`</w:tr>`)
	}
	b.WriteString(`</w:tbl>`)
	b.WriteString(`<w:p><w:r><w:t>完成核心模块开发</w:t></w:r></w:p>`)
	b.WriteString(`</w:body></w:document>`)

	dir := t.TempDir()
	path := filepath.Join(dir, "table.docx")
	if err := writeRawDocxFull(path, b.String()); err != nil {
		t.Fatalf("save docx: %v", err)
	}
	return path
}

func TestConvertDocxTableRoundTrip(t *testing.T) {
	path := buildDocxWithTable(t)
	md, err := Convert(path, "")
	if err != nil {
		t.Fatalf("Convert: %v", err)
	}
	for _, want := range []string{
		"# 项目周报",
		"## 数据汇总",
		"| 指标 | 本周 | 上周 |",
		"| 需求完成 | 8 | 5 |",
		"| 缺陷修复 | 3 | 2 |",
		"完成核心模块开发",
	} {
		if !strings.Contains(md, want) {
			t.Errorf("markdown missing %q:\n%s", want, md)
		}
	}
	// 表格内容必须干净：不允许泄漏 XML 属性块
	for _, junk := range []string{"<w:tcPr>", "<w:shd", "<w:rPr>", "<w:t>", "<w:p>"} {
		if strings.Contains(md, junk) {
			t.Errorf("markdown leaked raw XML %q:\n%s", junk, md)
		}
	}
}

func TestConvertDocxAttrParagraphs(t *testing.T) {
	// 带属性的段落（w14:paraId 等）与内嵌 tabs 不得干扰文本提取
	xml := `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>
<w:p w14:paraId="12345678"><w:r><w:t>标题段落</w:t></w:r></w:p>
<w:p><w:pPr><w:tabs><w:tab w:val="right" w:pos="9000"/></w:tabs></w:pPr><w:r><w:t>带制表位的内容</w:t></w:r></w:p>
</w:body></w:document>`
	dir := t.TempDir()
	path := filepath.Join(dir, "attr.docx")
	if err := writeRawDocx(path, xml); err != nil {
		t.Fatalf("write raw docx: %v", err)
	}
	md, err := Convert(path, "")
	if err != nil {
		t.Fatalf("Convert: %v", err)
	}
	if !strings.Contains(md, "标题段落") {
		t.Errorf("missing attr paragraph text: %q", md)
	}
	if !strings.Contains(md, "带制表位的内容") {
		t.Errorf("missing tabs paragraph text: %q", md)
	}
	if strings.Contains(md, "<w:tabs>") || strings.Contains(md, "<w:tab") {
		t.Errorf("leaked tabs XML: %q", md)
	}
}

// writeRawDocx packs a minimal docx zip with the given document.xml.
func writeRawDocx(path, docXML string) error {
	entries := map[string]string{
		"[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
		"_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
		"word/document.xml": docXML,
	}
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()
	return zipWrite(f, entries)
}

// writeRawDocxFull 是 writeRawDocx 的带 styles.xml 版（V5 新增，给
// buildDocxWithTable 用：markitdown/mammoth 按样式名认标题，没有 styles.xml
// 时 Heading1/Heading2 会被当普通段落）。
func writeRawDocxFull(path, docXML string) error {
	entries := map[string]string{
		"[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`,
		"_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
		"word/_rels/document.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
		"word/styles.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style>
</w:styles>`,
		"word/document.xml": docXML,
	}
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()
	return zipWrite(f, entries)
}
