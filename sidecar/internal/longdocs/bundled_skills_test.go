package longdocs

// bundled_skills_test.go — V4 internal/app/bundled_skills_test.go 移植
// （2026-12-27 测试移植批）：随包内嵌的 Office 构建脚本（2026-12-03 echart→docx
// 四坑之②）回归钉：
//
//   - 查找序：工作区播种副本 → 内置随包 → ~/.gaea/skills；外厂目录（~/.codex）
//     永不回落——旧序在没播种的工作区会命中四个月前的 Codex 时代副本；
//   - 端到端：空工作区（没播种任何技能）经导出链把工作区相对的图片引用嵌进 docx。
//
// V4 的 TestBundledSkillScriptsInSync 的「镜像 ↔ 仓库 .gaea/skills 漂移对账」半边
// 不适用（V5 旁车的 bundled 脚本是自持源，仓库侧没有 .gaea/skills 对照树）；
// 「内嵌清单齐全 + 镜像可读」半边以同名测试保留（2026-12-27：pptx 脚本补内嵌后
// 移植回来——此前「最小面只带 docx」让 office_generate format=pptx 整条不可用）。
// 机械改动：V4 ga.cfg → V5 withScriptLookupEnv（workRoot=ws + USERPROFILE/HOME/
// LOCALAPPDATA 隔离）。

import (
	"archive/zip"
	"bytes"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func lfOnly(b []byte) []byte { return bytes.ReplaceAll(b, []byte("\r\n"), []byte("\n")) }

// withScriptLookupEnv 隔离脚本查找的全部环境位（V4 同名助手 + V5 workRoot）。
func withScriptLookupEnv(t *testing.T) (ws, home string) {
	t.Helper()
	home = t.TempDir()
	t.Setenv("USERPROFILE", home)
	t.Setenv("HOME", home)
	t.Setenv("LOCALAPPDATA", t.TempDir())
	ws = t.TempDir()
	withBootRoot(t, ws) // V5：包级 workRoot=ws（V4 的 cfg.Workspace 对应物）
	return ws, home
}

func plantForeignMirror(t *testing.T, home, skill, name, body string) string {
	t.Helper()
	p := filepath.Join(home, ".codex", "skills", skill, "scripts", name)
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	return p
}

// TestBundledSkillScriptsInSync V4 同名测试的 V5 半边：内嵌清单必须齐（docx +
// pptx），每个镜像可读、非空、是 Python 脚本。V4 的「镜像 ↔ 仓库 .gaea/skills
// 漂移对账」半边不适用（V5 的 bundled 是自持源，没有对照树）——负向对照：
// 清单里少一个键本测试即红。
func TestBundledSkillScriptsInSync(t *testing.T) {
	for _, rel := range []string{"docx/scripts/create_docx.py", "pptx/scripts/create_pptx.py"} {
		if !isBundledSkillScript(strings.Split(rel, "/")[0], "scripts", filepath.Base(rel)) {
			t.Errorf("内嵌清单缺 %s", rel)
		}
	}
	for rel, mirror := range bundledSkillScripts {
		b, err := bundledFS.ReadFile(mirror)
		if err != nil {
			t.Errorf("读镜像 %s（%s）: %v", mirror, rel, err)
			continue
		}
		if len(b) == 0 || !bytes.HasPrefix(lfOnly(b), []byte("#!/usr/bin/env python3")) {
			t.Errorf("镜像 %s（%s）不像 Python 脚本（%d 字节）", mirror, rel, len(b))
		}
	}
}

// TestExportDeliverablePptxBundledSmoke 端到端冒烟：空工作区（没播种任何技能、
// 用户级目录也没有脚本）经内嵌 create_pptx.py 出一份 pptx。本机缺 python-pptx
// 时跳过（脚本依赖它；不自动 pip 安装）。
func TestExportDeliverablePptxBundledSmoke(t *testing.T) {
	if err := runPython([]string{"-c", "import pptx"}, 60); err != nil {
		t.Skipf("本机缺 python-pptx，跳过端到端冒烟: %v", err)
	}
	ws, _ := withScriptLookupEnv(t)
	in := ExportDeliverableInput{
		Format:     "pptx",
		OutputPath: filepath.Join(ws, "交付", "smoke.pptx"),
		Markdown:   "# 第一页\n\n- 要点甲\n- 要点乙\n\n# 第二页\n\n正文一段。\n",
		Title:      "冒烟",
	}
	res, degrade, err := ExportDeliverable(in)
	if err != nil {
		t.Fatalf("pptx 导出应走内嵌脚本成功: %v（降级备注：%s）", err, degrade)
	}
	_ = res
	zr, err := zip.OpenReader(filepath.Join(ws, "交付", "smoke.pptx"))
	if err != nil {
		t.Fatal(err)
	}
	defer zr.Close()
	names := map[string]bool{}
	for _, f := range zr.File {
		names[f.Name] = true
	}
	if !names["ppt/slides/slide1.xml"] || !names["ppt/slides/slide2.xml"] {
		t.Errorf("pptx 应含两页幻灯片，实际条目 %d 个", len(names))
	}
}

func TestFindSkillScriptBundledBeatsForeignMirror(t *testing.T) {
	ws, home := withScriptLookupEnv(t)
	// 外厂目录躺着旧副本：没播种的工作区不得再命中它
	plantForeignMirror(t, home, "docx", "create_docx.py", "# 2026-08-09 codex mirror\n")
	plantForeignMirror(t, home, "pptx", "create_pptx.py", "# 2026-08-09 codex mirror\n")

	got := findSkillScript("docx", "scripts", "create_docx.py")
	if got == "" || !strings.HasPrefix(got, bundledSkillCacheRoot()+string(os.PathSeparator)) {
		t.Fatalf("空工作区应物化内置脚本到缓存目录，got %q", got)
	}
	want, _ := bundledFS.ReadFile("bundled/docx/create_docx.py")
	if body, err := os.ReadFile(got); err != nil || !bytes.Equal(lfOnly(body), lfOnly(want)) {
		t.Errorf("物化内容应等于镜像: err=%v", err)
	}
	if strings.Contains(got, ".codex") {
		t.Fatalf("不得回落外厂目录: %q", got)
	}
	// 幂等：二次查找返回同一路径，不重复写
	if again := findSkillScript("docx", "scripts", "create_docx.py"); again != got {
		t.Errorf("二次查找应幂等: %q vs %q", again, got)
	}
	// pptx 构建脚本同样随包（V4 断言；2026-12-27 补回内嵌）：物化到缓存目录、
	// 内容等于镜像，仍不得命中外厂目录。
	p := findSkillScript("pptx", "scripts", "create_pptx.py")
	if p == "" || !strings.HasPrefix(p, bundledSkillCacheRoot()+string(os.PathSeparator)) {
		t.Fatalf("pptx 脚本应物化内置副本到缓存目录，got %q", p)
	}
	wantPptx, _ := bundledFS.ReadFile("bundled/pptx/create_pptx.py")
	if body, err := os.ReadFile(p); err != nil || !bytes.Equal(lfOnly(body), lfOnly(wantPptx)) {
		t.Errorf("pptx 物化内容应等于镜像: err=%v", err)
	}
	if strings.Contains(p, ".codex") {
		t.Fatalf("pptx 不得回落外厂目录: %q", p)
	}

	// 工作区自己播种了副本：工作区优先（定制点先到先得），即使它是旧版
	seeded := filepath.Join(ws, ".gaea", "skills", "docx", "scripts", "create_docx.py")
	if err := os.MkdirAll(filepath.Dir(seeded), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(seeded, []byte("# workspace seeded\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := findSkillScript("docx", "scripts", "create_docx.py"); got != seeded {
		t.Errorf("工作区播种副本应优先于内置: %q", got)
	}
}

func TestFindSkillScriptForeignDirNeverFallsBack(t *testing.T) {
	_, home := withScriptLookupEnv(t)
	// 未内嵌的脚本：外厂目录不回落（2026-11-25 技能去噪批口径：home 级只认 .gaea）
	plantForeignMirror(t, home, "xlsx", "recalc.py", "# stale\n")
	if got := findSkillScript("xlsx", "scripts", "recalc.py"); got != "" {
		t.Fatalf("外厂目录副本不得回落: %q", got)
	}
	// 用户级 canonical .gaea 仍是最后一环
	canonical := filepath.Join(home, ".gaea", "skills", "xlsx", "scripts", "recalc.py")
	if err := os.MkdirAll(filepath.Dir(canonical), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(canonical, []byte("# user\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := findSkillScript("xlsx", "scripts", "recalc.py"); got != canonical {
		t.Errorf("~/.gaea/skills 应为最后一环: %q", got)
	}
}

func writeTestPNG(t *testing.T, path string, w, h int) {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	img.Set(0, 0, color.White)
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, img); err != nil {
		t.Fatal(err)
	}
}

func docxEmbeddedImages(t *testing.T, path string) int {
	t.Helper()
	zr, err := zip.OpenReader(path)
	if err != nil {
		t.Fatal(err)
	}
	defer zr.Close()
	n := 0
	for _, f := range zr.File {
		if strings.HasPrefix(f.Name, "word/media/") {
			n++
		}
	}
	return n
}

// 端到端：空工作区 + 工作区相对图片引用 → 内置脚本被物化并调用、图嵌进 docx。
// python 链缺席（CI 无 python-docx）如实跳过。
func TestExportDocxBundledScriptEmbedsRelativeImages(t *testing.T) {
	ws, home := withScriptLookupEnv(t)
	plantForeignMirror(t, home, "docx", "create_docx.py", "# 2026-08-09 codex mirror\n")
	imgDir := filepath.Join(ws, "测试输出")
	if err := os.MkdirAll(imgDir, 0o755); err != nil {
		t.Fatal(err)
	}
	writeTestPNG(t, filepath.Join(imgDir, "图一.png"), 605, 340)
	out := filepath.Join(imgDir, "成册.docx")
	md := "# 一、测试\n\n正文。\n\n![](测试输出/图一.png)\n\n图 1-1 测试图\n"
	note, _, _, err := exportDocxNotes(ExportDeliverableInput{Markdown: md, Template: "通用"}, "测试", out) // V5 返回值多一组图片落纸读数
	if err != nil {
		if msg := err.Error(); strings.Contains(msg, "executable file not found") || strings.Contains(msg, "python-docx") || strings.Contains(msg, "No module named") {
			t.Skipf("python 链不可用：%v", err)
		}
		t.Fatal(err)
	}
	if note != "" {
		t.Errorf("内置现行脚本不该有降级备注：%s", note)
	}
	if n := docxEmbeddedImages(t, out); n != 1 {
		t.Errorf("工作区相对图片应被内嵌 1 张，got %d", n)
	}
	// 不存在的图：整单拒绝导出（A3 硬失败闸），不留「图片加载失败」字面量
	bad := filepath.Join(imgDir, "缺图.docx")
	_, _, _, err = exportDocxNotes(ExportDeliverableInput{Markdown: "# t\n\n![](测试输出/不存在.png)\n", Template: "通用"}, "t", bad)
	if err == nil || !strings.Contains(err.Error(), "图片加载失败") {
		t.Errorf("缺图应拒绝导出并点名原因，got %v", err)
	}
	if _, statErr := os.Stat(bad); statErr == nil {
		t.Error("缺图时不得产出残缺 docx")
	}
}
