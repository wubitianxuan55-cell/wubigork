package longdocs

// 短册密挤正文的目录量页回归（2027-01-02 反馈批，预设「报告（规范字号版）」真渲染活体
// 审出）：一页正文挤着全书一半以上标题时，旧判据「单页命中过半且 ≥2 条」把这页判成
// 目录页，页上所有条目永远「—」（活体：摘要+第1章+1.1+1.1.1+1.1.1.1 五条同页全「—」，
// 其余条目还因首条偏移算错显示页码）。现判据=过半命中带点线引导符才算目录页。

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

func TestMeasureTocEntriesDenseBodyPageNotTocPage(t *testing.T) {
	origConv, origPages := longdocConvertToPdf, longdocPDFPageTexts
	defer func() { longdocConvertToPdf, longdocPDFPageTexts = origConv, origPages }()
	longdocConvertToPdf = func(src, dst string) error {
		return os.WriteFile(dst, []byte("%PDF-fake"), 0o644)
	}
	// 第 1 页封面、第 2 页占位目录（ASCII 点线，pdftotext 真实形态）、第 3 页正文首页
	// 挤着 5/9 条标题（无点线）、第 4 页两条、第 5 页两条。
	longdocPDFPageTexts = func(path string) ([]string, error) {
		return []string{
			"封面",
			"目 录\n摘要....—\n第1章 项目概况....—\n1.1 地块基本情况....—\n1.1.1 位置与范围....—\n1.1.1.1 地理位置....—\n第2章 施工情况....—\n2.1 施工进度....—\n附录A 附件清单....—\nA.1 附件清单....—",
			"摘要\n本项目为测试。\n第1章 项目概况\n1.1 地块基本情况\n正文。\n1.1.1 位置与范围\n1.1.1.1 地理位置\n正文。",
			"第2章 施工情况\n2.1 施工进度\n正文。",
			"附录A 附件清单\nA.1 附件清单\n正文。",
		}, nil
	}
	texts := []string{"摘要", "第1章 项目概况", "1.1 地块基本情况", "1.1.1 位置与范围", "1.1.1.1 地理位置",
		"第2章 施工情况", "2.1 施工进度", "附录A 附件清单", "A.1 附件清单"}
	in := ExportDeliverableInput{}
	for _, tx := range texts {
		in.TocEntries = append(in.TocEntries, ExportTocEntry{Text: tx, Level: 1, Page: "—"})
	}
	fake := filepath.Join(t.TempDir(), "pass1.docx")
	if err := os.WriteFile(fake, []byte("docx"), 0o644); err != nil {
		t.Fatal(err)
	}
	got, err := measureTocEntries(in, func(ExportDeliverableInput) (ExportDeliverableResult, error) {
		return ExportDeliverableResult{Path: "pass1.docx"}, nil
	}, func(string) (string, error) { return fake, nil })
	if err != nil {
		t.Fatalf("measureTocEntries: %v", err)
	}
	want := []string{"3", "3", "3", "3", "3", "4", "4", "5", "5"}
	for i := range got {
		if got[i].Page != want[i] {
			t.Fatalf("条目 %d「%s」页码=%s want %s（正文密挤页被误标成目录页）", i, got[i].Text, got[i].Page, want[i])
		}
	}
	// 三节版式的显示页码换算：正文首页=显示 1。
	disp := tocDisplayPages(got)
	if disp[0].Page != "1" || disp[5].Page != "2" || disp[7].Page != "3" {
		t.Fatalf("显示页码换算错：%s %s %s", disp[0].Page, disp[5].Page, disp[7].Page)
	}
}

// 多页目录的续页（命中不到全书一半）也要认成目录页——旧判据在两页目录上漏标续页。
func TestMeasureTocEntriesTocContinuationPage(t *testing.T) {
	origConv, origPages := longdocConvertToPdf, longdocPDFPageTexts
	defer func() { longdocConvertToPdf, longdocPDFPageTexts = origConv, origPages }()
	longdocConvertToPdf = func(src, dst string) error { return nil }
	var entries []ExportTocEntry
	pages := []string{"封面", "目 录"}
	for i := 1; i <= 8; i++ {
		entries = append(entries, ExportTocEntry{Text: "第" + strconv.Itoa(i) + "章 标题" + strconv.Itoa(i), Level: 1, Page: "—"})
	}
	for i := 1; i <= 5; i++ {
		pages[1] += "\n第" + strconv.Itoa(i) + "章 标题" + strconv.Itoa(i) + "........" + strconv.Itoa(i)
	}
	pages = append(pages, "第6章 标题6.........6\n第7章 标题7.........7\n第8章 标题8.........8") // 目录续页：3/8 命中，带点线
	for i := 1; i <= 8; i++ {
		pages = append(pages, "第"+strconv.Itoa(i)+"章 标题"+strconv.Itoa(i)+"\n正文内容。")
	}
	longdocPDFPageTexts = func(string) ([]string, error) { return pages, nil }
	in := ExportDeliverableInput{TocEntries: entries}
	got, err := measureTocEntries(in, func(ExportDeliverableInput) (ExportDeliverableResult, error) {
		return ExportDeliverableResult{Path: "pass1.docx"}, nil
	}, func(string) (string, error) { return "x.docx", nil })
	if err != nil {
		t.Fatalf("measureTocEntries: %v", err)
	}
	// 正文第 i 章在第 3+i 页（封面 1、目录 2 页）。
	for i := range got {
		if got[i].Page != strconv.Itoa(3+i+1) {
			t.Fatalf("条目 %d 页码=%s want %s（目录续页未识别）", i, got[i].Page, strconv.Itoa(3+i+1))
		}
	}
	if strings.Contains(got[0].Page, "—") {
		t.Fatal("不应有「—」")
	}
}
