package app

// bundled_skills_test.go — 随包内嵌的 Office 构建脚本（2026-12-03 echart→docx
// 四坑之②）回归钉：
//
//   - 镜像漂移：bundled/ 与 .gaea/skills/<技能>/scripts/ 那份同内容；
//   - 查找序：工作区播种副本 → 内置随包 → ~/.gaea/skills；外厂目录（~/.codex）
//     永不回落——旧序在没播种的工作区会命中四个月前的 Codex 时代副本；
//   - 端到端：空工作区（没播种任何技能）经 office_generate 链把工作区相对的
//     图片引用嵌进 docx。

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

	gaeaConfig "github.com/gaea/gaea/internal/gaea/config"
)

func lfOnly(b []byte) []byte { return bytes.ReplaceAll(b, []byte("\r\n"), []byte("\n")) }

func TestBundledSkillScriptsInSync(t *testing.T) {
	for rel, mirror := range bundledSkillScripts {
		parts := strings.Split(rel, "/")
		src, err := os.ReadFile(filepath.Join(append([]string{"..", "..", ".gaea", "skills"}, parts...)...))
		if err != nil {
			t.Fatalf("读技能脚本 %s: %v", rel, err)
		}
		got, err := bundledFS.ReadFile(mirror)
		if err != nil {
			t.Fatalf("读镜像 %s: %v", mirror, err)
		}
		if !bytes.Equal(lfOnly(src), lfOnly(got)) {
			t.Errorf("internal/app/bundled/%s 与 .gaea/skills/%s 漂移：改脚本后跑 `go generate ./internal/app` 同步镜像（go:embed 不能引用上级目录，镜像只能靠同步）", rel, rel)
		}
	}
	for _, rel := range []string{"docx/scripts/create_docx.py", "pptx/scripts/create_pptx.py"} {
		if !isBundledSkillScript(strings.Split(rel, "/")[0], "scripts", filepath.Base(rel)) {
			t.Errorf("内嵌清单缺 %s", rel)
		}
	}
}

func withScriptLookupEnv(t *testing.T) (ws, home string) {
	t.Helper()
	home = t.TempDir()
	t.Setenv("USERPROFILE", home)
	t.Setenv("HOME", home)
	t.Setenv("LOCALAPPDATA", t.TempDir())
	ws = t.TempDir()
	oldCfg := ga.cfg
	ga.cfg = &gaeaConfig.Config{Workspace: ws}
	t.Cleanup(func() { ga.cfg = oldCfg }) // 全局态必须归还（隔离并行用例）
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
	if p := findSkillScript("pptx", "scripts", "create_pptx.py"); p == "" || !strings.HasPrefix(p, bundledSkillCacheRoot()) {
		t.Errorf("pptx 构建脚本同样随包: %q", p)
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
	note, _, err := exportDocxNotes(ExportDeliverableInput{Markdown: md, Template: "通用"}, "测试", out)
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
	_, _, err = exportDocxNotes(ExportDeliverableInput{Markdown: "# t\n\n![](测试输出/不存在.png)\n", Template: "通用"}, "t", bad)
	if err == nil || !strings.Contains(err.Error(), "图片加载失败") {
		t.Errorf("缺图应拒绝导出并点名原因，got %v", err)
	}
	if _, statErr := os.Stat(bad); statErr == nil {
		t.Error("缺图时不得产出残缺 docx")
	}
}
