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
	"time"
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
// pptx 两个内嵌目录），目录下每个文件可读、非空、是 Python 脚本。V4 的「镜像 ↔
// 仓库 .gaea/skills 漂移对账」半边不适用（V5 的 bundled 是自持源，没有对照树）
// ——负向对照：目录映射里少一个键（或内嵌目录少一个文件）本测试即红。
// 2027-01-02 断言随「目录映射」改：原断言钉 bundledSkillScripts 单文件映射的
// 键值对，该映射已删（seams.go bundledSkillDirs）；遍历对象改为内嵌目录清单。
func TestBundledSkillScriptsInSync(t *testing.T) {
	for rel := range bundledSkillDirs {
		parts := strings.Split(rel, "/")
		if !isBundledSkillScript(parts[0], parts[1], "create_docx.py") && !isBundledSkillScript(parts[0], parts[1], "create_pptx.py") {
			t.Errorf("内嵌目录 %s 下应至少有 create_docx.py / create_pptx.py 之一", rel)
		}
	}
	for dirRel, embedDir := range bundledSkillDirs {
		names, err := bundledDirFileNames(embedDir)
		if err != nil {
			t.Fatalf("走内嵌目录 %s（%s）: %v", embedDir, dirRel, err)
		}
		if len(names) == 0 {
			t.Fatalf("内嵌目录 %s 为空", embedDir)
		}
		for _, n := range names {
			parts := strings.Split(dirRel, "/")
			if !isBundledSkillScript(parts[0], parts[1], n) {
				t.Errorf("内嵌文件 %s/%s 不在 isBundledSkillScript 的判定里", dirRel, n)
			}
			b, err := bundledFS.ReadFile(embedDir + "/" + n)
			if err != nil {
				t.Errorf("读镜像 %s/%s: %v", embedDir, n, err)
				continue
			}
			if len(b) == 0 || !bytes.HasPrefix(lfOnly(b), []byte("#!/usr/bin/env python3")) {
				t.Errorf("镜像 %s/%s 不像 Python 脚本（%d 字节）", embedDir, n, len(b))
			}
		}
	}
}

// TestMaterializeBundledDirSkills 2027-01-02 目录物化回归（seams.go 改造的
// 验收面，派单步骤 1）：
//   - 物化目录里任一脚本 → 同目录全部内嵌文件成套落盘、字节逐一等于镜像；
//   - 同字节二次物化不重写（返回同一路径、mtime 不变）；
//   - skillDirHash 对单字节差异/文件名差异换址（量具先自检：先验量具有牙）；
//   - 非 docx/pptx 目录不物化（ErrNotExist）；
//   - FindDocxRetypesetScript 随 L3 落地返回物化路径（docx_retypeset.py 已入
//     内嵌目录；落地前此断言钉的是「返回空串」——被本批翻转）。
func TestMaterializeBundledDirSkills(t *testing.T) {
	withScriptLookupEnv(t)

	// 成套物化：docx 目录（现两件）与 pptx 目录（现一件）各自落齐。
	for dirRel, embedDir := range bundledSkillDirs {
		names, err := bundledDirFileNames(embedDir)
		if err != nil {
			t.Fatal(err)
		}
		anchor := filepath.ToSlash(filepath.Join(dirRel, names[0]))
		got, err := materializeBundledScript(anchor)
		if err != nil {
			t.Fatalf("物化 %s: %v", anchor, err)
		}
		if !strings.HasPrefix(filepath.ToSlash(got), filepath.ToSlash(bundledSkillCacheRoot())+"/") {
			t.Fatalf("物化落点应在缓存根下: %q", got)
		}
		cacheDir := filepath.Dir(got)
		for _, n := range names {
			body, rerr := bundledFS.ReadFile(embedDir + "/" + n)
			if rerr != nil {
				t.Fatal(rerr)
			}
			onDisk, rerr := os.ReadFile(filepath.Join(cacheDir, n))
			if rerr != nil {
				t.Fatalf("同目录文件 %s 未成套物化: %v", n, rerr)
			}
			if !bytes.Equal(lfOnly(onDisk), lfOnly(body)) {
				t.Fatalf("物化内容与镜像不一致：%s", n)
			}
		}
		// 同字节二次物化：同一路径、不重写（mtime 不变作证据）。
		fi1, err := os.Stat(got)
		if err != nil {
			t.Fatal(err)
		}
		time.Sleep(20 * time.Millisecond)
		again, err := materializeBundledScript(anchor)
		if err != nil || again != got {
			t.Fatalf("同字节二次物化应返回同一路径: %q vs %q（err=%v）", again, got, err)
		}
		if fi2, err := os.Stat(got); err != nil || !fi2.ModTime().Equal(fi1.ModTime()) {
			t.Fatalf("同字节二次物化不应重写文件（mtime %v → %v，err=%v）", fi1.ModTime(), fi2.ModTime(), err)
		}
	}

	// 改一字节换址（量具先自检：已知答案=两份输入只差一字节，哈希必须不同）。
	base := skillDirHash([]string{"a.py", "b.py"}, [][]byte{[]byte("x=1\n"), []byte("y=2\n")})
	flip := skillDirHash([]string{"a.py", "b.py"}, [][]byte{[]byte("x=2\n"), []byte("y=2\n")})
	rename := skillDirHash([]string{"a.py", "c.py"}, [][]byte{[]byte("x=1\n"), []byte("y=2\n")})
	same := skillDirHash([]string{"a.py", "b.py"}, [][]byte{[]byte("x=1\n"), []byte("y=2\n")})
	if base != same {
		t.Fatalf("同输入哈希应相同（量具自检失败）: %s vs %s", base, same)
	}
	if base == flip {
		t.Fatal("内容差一字节必须换址（哈希相同）")
	}
	if base == rename {
		t.Fatal("文件名不同必须换址（哈希相同）")
	}

	// 非 docx/pptx 目录不受影响：不物化、查找不回落外厂目录。
	if _, err := materializeBundledScript("xlsx/scripts/recalc.py"); !os.IsNotExist(err) {
		t.Fatalf("xlsx 目录不应物化: err=%v", err)
	}
	if got := findSkillScript("xlsx", "scripts", "recalc.py"); got != "" {
		t.Fatalf("未内嵌的脚本不得物化或回落: %q", got)
	}

	// docx_retypeset.py 已随 L3 落地（2027-01-02）：查找返回物化路径，且字节
	// 等于内嵌镜像（不是用户级/工作区播种的旧件）。
	got := FindDocxRetypesetScript()
	if got == "" {
		t.Fatal("docx_retypeset.py 已内嵌，FindDocxRetypesetScript 不应返回空串")
	}
	if !strings.HasPrefix(filepath.ToSlash(got), filepath.ToSlash(bundledSkillCacheRoot())+"/") {
		t.Fatalf("retypeset 脚本落点应在缓存根下: %q", got)
	}
	if body, err := bundledFS.ReadFile("bundled/docx/docx_retypeset.py"); err != nil {
		t.Fatal(err)
	} else if onDisk, rerr := os.ReadFile(got); rerr != nil || !bytes.Equal(lfOnly(onDisk), lfOnly(body)) {
		t.Fatalf("FindDocxRetypesetScript 返回的脚本与内嵌镜像不一致（err=%v）", rerr)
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
	note, _, _, _, err := exportDocxNotes(ExportDeliverableInput{Markdown: md, Template: "通用"}, "测试", out) // V5 返回值多一组图片落纸读数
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
	_, _, _, _, err = exportDocxNotes(ExportDeliverableInput{Markdown: "# t\n\n![](测试输出/不存在.png)\n", Template: "通用"}, "t", bad)
	if err == nil || !strings.Contains(err.Error(), "图片加载失败") {
		t.Errorf("缺图应拒绝导出并点名原因，got %v", err)
	}
	if _, statErr := os.Stat(bad); statErr == nil {
		t.Error("缺图时不得产出残缺 docx")
	}
}
