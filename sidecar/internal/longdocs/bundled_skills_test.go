package longdocs

// bundled_skills_test.go — V4 internal/app/bundled_skills_test.go 移植
// （2026-12-27 测试移植批）：随包内嵌的 Office 构建脚本（2026-12-03 echart→docx
// 四坑之②）回归钉：
//
//   - 查找序：工作区播种副本 → 内置随包 → ~/.gaea/skills；外厂目录（~/.codex）
//     永不回落——旧序在没播种的工作区会命中四个月前的 Codex 时代副本；
//   - 端到端：空工作区（没播种任何技能）经导出链把工作区相对的图片引用嵌进 docx。
//
// V4 的 TestBundledSkillScriptsInSync（bundled 镜像 ↔ 仓库 .gaea/skills 漂移对账）
// 未移植：V5 旁车的 bundled 脚本是自持源（带 V5 修订，如缺 python-docx 不自动
// pip 安装——见 bundled/docx/create_docx.py），仓库侧没有 .gaea/skills 对照树，
// pptx 脚本也不内嵌（seams.go「最小面：只带 docx 脚本」）；台账 na 条目记档。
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
	// V4 断言 pptx 构建脚本同样随包 → V5 只内嵌 docx 脚本（seams.go「最小面：
	// 只带 docx 脚本」），pptx 查找回落用户级 ~/.gaea/skills——本例隔离环境里
	// 两者皆无 → 空串（仍不得命中外厂目录）。
	if p := findSkillScript("pptx", "scripts", "create_pptx.py"); p != "" {
		t.Errorf("V5 pptx 脚本不内嵌（最小面），隔离环境应回空: %q", p)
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
