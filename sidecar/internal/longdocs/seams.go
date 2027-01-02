package longdocs

// seams.go — 长文三件的宿主缝（V5 旁车新增，非 V4 原文件）。

import (
	"bytes"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"fmt"
	"io/fs"
	"log/slog"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"sort"
	"time"

	"gaea-sidecar/internal/docmd"
	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/proc"
)

// workRoot 包级工作区根（main 启动注入；路径口径 P1-①：绝对直通、相对锚此）。
var workRootValue string

func workRoot() string { return workRootValue }

// SetWorkRoot 注入工作区根（main 在解析完 GAEA_PROPOSAL_WORKDIR 后调用）。
func SetWorkRoot(root string) { workRootValue = root }

// WorkRoot 启动注入的工作区根（旁车启动根）。给知道「自己的工作区就是它」的调用方
// 当 ExportDeliverableInput.Workspace 传——文学成册（书库根）是这种；方案旁车的
// 启动根是宿主根、不是会话工作区，longdoc_build 不许拿它当锚（2026-12-24）。
func WorkRoot() string { return workRootValue }

// NewLongdocManifestTool / NewLongdocBuildTool / NewLongdocVerifyTool 构造器（MCP 注册口）。
func NewLongdocManifestTool(workRoot string) longdocManifestTool {
	return longdocManifestTool{workRoot: workRoot}
}
func NewLongdocBuildTool(workRoot string) longdocBuildTool {
	return longdocBuildTool{workRoot: workRoot}
}
func NewLongdocVerifyTool() longdocVerifyTool { return longdocVerifyTool{} }

// ── 内置 Office 构建脚本的物化（V4 bundled_skills.go：docx + pptx 两个脚本）──
//
// 2026-12-27 之前这里是「最小面：只带 docx 脚本」，pptx 脚本没跟过来——
// office_generate format=pptx 在任何工作区都报「未找到 create_pptx.py」（四场工具
// 自测里方案 / 造价两场各自撞上，fbmy5et2d0-0 / fbmy5fbdaj-0）。V4 原件
// internal/app/bundled/pptx/create_pptx.py 逐字节拷入，与 docx 同一套查找序。

//go:embed bundled
var bundledFS embed.FS

// bundledSkillDirs 内嵌技能目录映射：技能相对目录（skill/sub）→ 内嵌目录。
// 2027-01-02 起从「单文件映射」改「目录映射」：docx 技能成套多件（create_docx.py
// + docx_style_engine.py 同目录成套、import 相对同目录），物化按**整目录**换址
// ——目录里任一文件变了整目录换新缓存地址，同字节整目录跳过不重写。
var bundledSkillDirs = map[string]string{
	"docx/scripts": "bundled/docx",
	"pptx/scripts": "bundled/pptx",
}

// bundledSkillCacheRoot 物化根目录：%LOCALAPPDATA%\gaea\builtin-skills（缺失回退临时目录）。
func bundledSkillCacheRoot() string {
	if base := os.Getenv("LOCALAPPDATA"); base != "" {
		return filepath.Join(base, "gaea", "builtin-skills")
	}
	return filepath.Join(os.TempDir(), "gaea", "builtin-skills")
}

func fileExists(p string) bool {
	info, err := os.Stat(p)
	return err == nil && info.Mode().IsRegular()
}

func bundledFileSize(p string) int64 {
	info, err := os.Stat(p)
	if err != nil {
		return -1
	}
	return info.Size()
}

// skillDirHash 内嵌目录的换址哈希：按文件名排序的（文件名+字节）流取 sha256，
// 前 6 字节 hex。独立成函数供回归自检（改一字节/改名字必须换址——量具先自检）。
func skillDirHash(names []string, bodies [][]byte) string {
	h := sha256.New()
	for i, n := range names {
		h.Write([]byte(n))
		h.Write(bodies[i])
	}
	return hex.EncodeToString(h.Sum(nil)[:6])
}

// bundledDirFileNames 内嵌目录下的全部常规文件名（升序——哈希才稳定）。
func bundledDirFileNames(embedDir string) ([]string, error) {
	var out []string
	err := fs.WalkDir(bundledFS, embedDir, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if !d.IsDir() {
			out = append(out, path.Base(p))
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	sort.Strings(out)
	return out, nil
}

// materializeBundledScript 物化内嵌脚本到缓存（目录物化：rel 所在目录的全部
// 常规文件进同一缓存目录 <cache>/<sha6>/<rel 目录>/，sha6=skillDirHash；目录里
// 任一文件变了整目录换址，同字节跳过不重写）。返回 rel 指定文件的落点路径。
func materializeBundledScript(rel string) (string, error) {
	dirRel := path.Dir(rel)
	embedDir, ok := bundledSkillDirs[dirRel]
	if !ok {
		return "", os.ErrNotExist
	}
	names, err := bundledDirFileNames(embedDir)
	if err != nil {
		return "", err
	}
	if len(names) == 0 {
		return "", os.ErrNotExist
	}
	bodies := make([][]byte, len(names))
	for i, n := range names {
		b, rerr := bundledFS.ReadFile(path.Join(embedDir, n))
		if rerr != nil {
			return "", rerr
		}
		bodies[i] = b
	}
	dir := filepath.Join(bundledSkillCacheRoot(), skillDirHash(names, bodies), filepath.FromSlash(dirRel))
	dst := filepath.Join(dir, path.Base(rel))
	// 同字节跳过：全部目标文件在册且大小逐一对上即视为已物化，不重写。
	allPresent := true
	for i, n := range names {
		p := filepath.Join(dir, n)
		if !fileExists(p) || bundledFileSize(p) != int64(len(bodies[i])) {
			allPresent = false
			break
		}
	}
	if allPresent {
		return dst, nil
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	for i, n := range names {
		target := filepath.Join(dir, n)
		if fileExists(target) && bundledFileSize(target) == int64(len(bodies[i])) {
			continue // 同字节跳过
		}
		tmp, terr := os.CreateTemp(dir, ".gaea-tmp-skill-*")
		if terr != nil {
			return "", terr
		}
		tmpName := tmp.Name()
		if _, werr := tmp.Write(bodies[i]); werr != nil {
			_ = tmp.Close()
			_ = os.Remove(tmpName)
			return "", werr
		}
		if cerr := tmp.Close(); cerr != nil {
			_ = os.Remove(tmpName)
			return "", cerr
		}
		if rerr := os.Rename(tmpName, target); rerr != nil {
			_ = os.Remove(tmpName)
			if fileExists(target) && bundledFileSize(target) == int64(len(bodies[i])) {
				continue
			}
			return "", rerr
		}
	}
	return dst, nil
}

// ── 导出链的进程与脚本帮手（V4 gaea_pdf.go / bundled_skills.go 最小面）──

// markdownToPdf 经 docx 中转的 PDF 导出（V4 gaea_pdf.go 同款）。
func markdownToPdf(in ExportDeliverableInput, title, outPath string) error {
	tmpDir, err := os.MkdirTemp("", "gaea-pdf-*")
	if err != nil {
		return err
	}
	defer func() { _ = os.RemoveAll(tmpDir) }()
	docxPath := filepath.Join(tmpDir, safeDeliverableName(title)+".docx")
	if err := exportDocx(in, title, docxPath); err != nil {
		return err
	}
	return convertToPdfFile(docxPath, outPath)
}

func convertToPdfFile(src, outPath string) error { return docmd.ConvertToPdfFile(src, outPath) }

func findSoffice() string { return docmd.FindSoffice() }

func runProcess(exe string, args []string, timeoutSec int) error {
	_, err := runProcessOut(exe, args, timeoutSec)
	return err
}

func runProcessOut(exe string, args []string, timeoutSec int) (string, error) {
	return docmd.RunProcessOut(exe, args, timeoutSec)
}

// findSkillScript 找技能脚本：工作区播种副本优先 → 内嵌物化 → 用户级技能目录。
func findSkillScript(skill, sub, name string) string {
	candidates := []string{
		filepath.Join(workRoot(), ".gaea", "skills", skill, sub, name),
		filepath.Join(workRoot(), "skills", skill, sub, name),
	}
	for _, c := range candidates {
		if fileExists(c) {
			return c
		}
	}
	rel := path.Join(skill, sub, name)
	if isBundledSkillScript(skill, sub, name) {
		p, err := materializeBundledScript(rel)
		if err != nil {
			slog.Warn("内置技能脚本物化失败，回落用户级技能目录", "script", rel, "error", err)
		} else {
			return p
		}
	}
	if home, err := os.UserHomeDir(); err == nil {
		c := filepath.Join(home, ".gaea", "skills", skill, sub, name)
		if fileExists(c) {
			return c
		}
	}
	return ""
}

func isBundledSkillScript(skill, sub, name string) bool {
	dir, ok := bundledSkillDirs[path.Join(skill, sub)]
	if !ok {
		return false
	}
	// 目录在册还不够：文件本身必须在内嵌目录里（docx_retypeset.py 在 L3 落地前
	// 不算内嵌——findSkillScript 不为它物化，不刷「物化失败」警告，直接走用户级
	// 目录返回空串）。
	f, err := bundledFS.Open(path.Join(dir, name))
	if err != nil {
		return false
	}
	_ = f.Close()
	return true
}

// Evidence 长文证据卡写入器（main 注入，nil=如实跳过落卡）。
var Evidence *evidence.Recorder

// appendOfficeEvidence 证据卡（V4 gaea_docx_edit.go 单点记账的 V5 形态：
// 旁车侧统一 Recorder.Write；before/after 摘要与 baseline 并入 Note）。
func appendOfficeEvidence(tool, target, beforeSummary, afterSummary, baseline, opsJSON string) {
	if Evidence == nil {
		return
	}
	note := beforeSummary
	if afterSummary != "" {
		note += "｜" + afterSummary
	}
	if baseline != "" {
		note += "｜baseline=" + baseline
	}
	if opsJSON != "" {
		note += "｜" + opsJSON
	}
	_, _ = Evidence.Write(evidence.Record{Tool: tool, Action: "build", Target: target, Note: note})
}

// containsString（V4 gaea_image_director.go 同款）。
func containsString(list []string, s string) bool {
	for _, x := range list {
		if x == s {
			return true
		}
	}
	return false
}

// pythonExecEnv python 子进程的环境（2026-12-26 审计 B3）：CommandEnv 只注入
// LANG/LC_ALL，而 Windows Python 不吃这两者——没设用户级 PYTHONUTF8 的机器上
// 管道输出按 GBK 编码（本机实测去掉两变量后 stdout.encoding=gbk），脚本收尾
// 回执里的中文路径/失败清单/图中文本清单到 Go 这头全是乱码；回执含 GBK 外字
// 符时 print 直接 UnicodeEncodeError，文件已 save 却报失败。两键显式钉 UTF-8，
// 走 CommandEnv 合并点（父环境同名键让位；GAEA_EXEC_ENV_RAW=1 阀门语义不变）。
func pythonExecEnv() []string {
	return proc.CommandEnv("PYTHONUTF8=1", "PYTHONIOENCODING=utf-8")
}

// runPythonOut 直跑 python（V4 gaea_pptx.go 同款；超时杀进程）。
func runPythonOut(args []string, timeoutSec int) (string, error) {
	cmd := exec.Command("python", args...)
	cmd.Env = pythonExecEnv()
	proc.HideWindow(cmd) // Windows: 防止弹出 cmd 黑框
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	done := make(chan error, 1)
	if err := cmd.Start(); err != nil {
		return "", err
	}
	go func() { done <- cmd.Wait() }()
	select {
	case err := <-done:
		if err != nil {
			if _, ok := err.(*exec.ExitError); ok {
				return "", fmt.Errorf("%v（%s）", err, truncateStr(stderr.String(), 1500))
			}
			return "", err
		}
		return stdout.String(), nil
	case <-time.After(time.Duration(timeoutSec) * time.Second):
		_ = cmd.Process.Kill()
		<-done
		return "", fmt.Errorf("超时（%d 秒）", timeoutSec)
	}
}

func truncateStr(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n]) + "…"
	}
	return s
}

// ExportDeliverable 统一交付导出（跨域入口：wenxue_book_build 与 longdoc_build
// 同链消费；V4 的 GaeaExportDeliverable 绑定面包装对应此口）。
func ExportDeliverable(in ExportDeliverableInput) (ExportDeliverableResult, string, error) {
	return gaeaExportDeliverable(in)
}

// DocxScriptSupports / FindCreateDocxScript / MeasureTocEntries 跨域导出口
// （wenxue_book_build 与 longdoc_build 同链消费）。
func DocxScriptSupports(script, flag string) bool { return docxScriptSupports(script, flag) }

func FindCreateDocxScript() string { return findSkillScript("docx", "scripts", "create_docx.py") }

// FindDocxRetypesetScript docx_retypeset 工具的脚本查找口（与 FindCreateDocxScript
// 同款包装：工作区播种副本 → 内嵌物化 → 用户级技能目录）。脚本 L3 落地前内嵌
// 目录里没有它，返回空串——调用方据此报「未找到」，不视为错误。
func FindDocxRetypesetScript() string { return findSkillScript("docx", "scripts", "docx_retypeset.py") }

func MeasureTocEntries(in ExportDeliverableInput,
	export func(ExportDeliverableInput) (ExportDeliverableResult, error),
	resolve func(string) (string, error)) ([]ExportTocEntry, error) {
	return measureTocEntries(in, export, resolve)
}
