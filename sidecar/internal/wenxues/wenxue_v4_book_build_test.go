package wenxues

// wenxue_v4_book_build_test.go — V4 internal/app/wenxue_book_build_test.go 与
// wenxue_export_samestem_test.go 的移植件（2026-12-27 测试移植批；测试函数名
// 与 V4 原样保留）。
//
// 机械改写：GAEA_TUWEN_ROOT → SetWorkRoot；wenxueBookBuildTool 不再收 App；
// E2E 的技能脚本由 V4「仓根 .gaea/skills 拷进临时工作区」改为 V5 的
// longdocs 内置脚本物化缝（wenxueCreateDocxScript()，找不到即 skip）。
// V4 断言→V5 口径一处：book_build 组装须带 confirm=true（V5 交付链 confirm 闸，
// 依据 sidecar/README.md「book_build 走 longdocs 交付链（confirm 闸）」）。

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"gaea-sidecar/internal/docmd"
	"gaea-sidecar/internal/longdocs"
)

func wbbSetup(t *testing.T, chapters map[string]string) string {
	t.Helper()
	root := t.TempDir()
	SetWorkRoot(root)
	// book_build 的交付链锚走 longdocs 自己的 WorkRoot（separate 注入缝；生产由
	// main 同值注入）——2026-12-24 起相对 output_path 必须有该锚，不注入即拒。
	longdocs.SetWorkRoot(root)
	t.Cleanup(func() {
		SetWorkRoot("")
		longdocs.SetWorkRoot("")
	})
	final := filepath.Join(root, "定稿")
	if err := os.MkdirAll(final, 0o755); err != nil {
		t.Fatal(err)
	}
	for name, content := range chapters {
		if err := os.WriteFile(filepath.Join(final, name), []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	return root
}

func wbbRun(t *testing.T, args map[string]any) (string, error) {
	t.Helper()
	b, err := json.Marshal(args)
	if err != nil {
		t.Fatal(err)
	}
	return wenxueBookBuildTool().Execute(context.Background(), b)
}

func TestWenxueBookBuildGateRejectsHards(t *testing.T) {
	wbbSetup(t, map[string]string{
		"001-开端.md": "# 第一章 开端\n\n正文。",
		"001-撞号.md": "# 又一章\n\n正文。",
		"003-占位.md": "# 第三章\n\n【待补充】内容。",
		"楔子.md":     "# 楔子\n\n序。",
	})
	for _, want := range []string{"重号", "占位残留", "未编号", "拒绝组装"} {
		_, err := wbbRun(t, map[string]any{"format": "md", "output_path": "整本.md", "confirm": true})
		if err == nil || !strings.Contains(err.Error(), want) {
			t.Fatalf("硬伤 %q 应拒组装，got %v", want, err)
		}
	}
}

func TestWenxueBookBuildAssembleAndQuota(t *testing.T) {
	root := wbbSetup(t, map[string]string{
		"001-风起.md": "# 第一章 风起\n\n" + strings.Repeat("长风破浪会有时。", 20),
		"002-云涌.md": "# 第二章 云涌\n\n" + strings.Repeat("直挂云帆济沧海。", 20),
	})
	out, err := wbbRun(t, map[string]any{
		"format": "md", "output_path": "整本.md", "confirm": true,
		"title": "沧浪集", "target_words_total": 1000000, "tolerance_pct": 30})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"2 章", "配额 warn", "偏差", "每章字数 JSON", `"no":1`, `"no":2`} {
		if !strings.Contains(out, want) {
			t.Errorf("回执缺 %q：%s", want, out)
		}
	}
	b, rerr := os.ReadFile(filepath.Join(root, "整本.md"))
	if rerr != nil {
		t.Fatalf("整本未落盘: %v", rerr)
	}
	joined := string(b)
	if strings.Index(joined, "第一章 风起") > strings.Index(joined, "第二章 云涌") {
		t.Fatal("章节应按章号序拼接")
	}
}

func TestWenxueBookBuildStaticTocE2E(t *testing.T) {
	if docmd.FindSoffice() == "" {
		t.Skip("LibreOffice 缺席，docx 静态目录 E2E 不可测")
	}
	root := t.TempDir()
	SetWorkRoot(root)
	longdocs.SetWorkRoot(root)
	t.Cleanup(func() {
		SetWorkRoot("")
		longdocs.SetWorkRoot("")
	})
	// 技能脚本（V5）：longdocs 内置物化缝按 workRoot 候选位找 create_docx.py，
	// 找不到（内置物化失败且无用户级副本）即 skip——V4 由仓根拷贝进临时工作区。
	if wenxueCreateDocxScript() == "" {
		t.Skip("create_docx.py 不可得（内置物化失败），docx 静态目录 E2E 不可测")
	}
	final := filepath.Join(root, "定稿")
	os.MkdirAll(final, 0o755)
	os.WriteFile(filepath.Join(final, "001-风起.md"), []byte("# 第一章 风起\n\n"+strings.Repeat("长风破浪会有时。", 60)), 0o644)
	os.WriteFile(filepath.Join(final, "002-云涌.md"), []byte("# 第二章 云涌\n\n"+strings.Repeat("直挂云帆济沧海。", 60)), 0o644)

	out, err := wbbRun(t, map[string]any{
		"format": "docx", "output_path": "整本.docx", "toc": true, "cover": true,
		"author": "测试作者", "confirm": true})
	if err != nil {
		t.Fatalf("docx 成册失败: %v", err)
	}
	if strings.Contains(out, "TOC 域回落") {
		t.Skipf("pdftotext 不可用，回落域目录（回执如实标注）：%s", out)
	}
	if !strings.Contains(out, "目录=TOC 域+实测缓存（2 章渲染实测回填") {
		t.Fatalf("回执应标注域化目录：%s", out)
	}
	if !strings.Contains(out, "sha256=") {
		t.Fatalf("回执应含 sha256：%s", out)
	}
}

// ── wenxue_export_samestem_test.go ───────────────────────────────

// TestWenxueExportDocxSameStemNeverTouchesSourceMD — 2026-11-21 沿江反馈批对账
// 发现的图文侧漂移回归钉：导出链中间 md 只许是自己创建的随机临时件（.gaea-tmp-md-*），
// 同 stem 源文件不得被吞，中间临时件不得残留。
// 机械改写：V4 直调 wenxueExportDocx(in, title, out)；V5 同链=wenxueExportDeliverable
// （seams.go → longdocs.ExportDeliverable），输出落点走 OutputPath+Workspace 声明；
// python 成败皆可：契约与成败无关。
func TestWenxueExportDocxSameStemNeverTouchesSourceMD(t *testing.T) {
	dir := t.TempDir()
	SetWorkRoot(dir)
	t.Cleanup(func() { SetWorkRoot("") })
	src := filepath.Join(dir, "第九章 终章.md")
	if err := os.WriteFile(src, []byte("章节源内容"), 0o644); err != nil {
		t.Fatal(err)
	}
	out := filepath.Join(dir, "第九章 终章.docx")
	_, _, _ = wenxueExportDeliverable(ExportDeliverableInput{
		Markdown: "整册内容", Format: "docx", Template: "通用",
		OutputPath: out, Workspace: dir,
	}) // python 成败皆可：契约与成败无关
	b, err := os.ReadFile(src)
	if err != nil {
		t.Fatalf("同 stem 源 md 被删除（A1/A2 图文侧复发）: %v", err)
	}
	if string(b) != "章节源内容" {
		t.Fatalf("同 stem 源 md 被覆写: %q", string(b))
	}
	entries, _ := os.ReadDir(dir)
	for _, e := range entries {
		if strings.HasPrefix(e.Name(), ".gaea-tmp-") {
			t.Fatalf("中间临时件泄漏: %s", e.Name())
		}
	}
}
