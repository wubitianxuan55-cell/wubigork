package app

// bundled_skills.go — 随二进制内嵌的 Office 构建脚本（docx / pptx）。
//
// 来历（2026-12-03 echart→docx 四坑之②）：Markdown→docx/pptx 链一直靠
// findSkillScript 到磁盘上「找」create_docx.py / create_pptx.py。旧查找序是
// 工作区 .gaea/skills → ~/.codex/skills → ~/.gaea/skills。本机 17 个工作区一个
// 都没播种，~/.codex/skills 里躺着一份 2026-08-09 的 Codex 时代副本——于是
// **所有工作区的 office_generate 实际在跑四个月前的脚本**：11-21 之后的图片
// 硬失败闸、标题编号联动、题注 SEQ/REF、标书封面、两遍法目录在实机上从未生效。
// 同病先例：11-26 宁丰反馈 #1 的 recalc.py，治法同为脚本随二进制内嵌。
//
// 这些脚本与 Go 侧同版本演进（Go 按脚本能力发 --heading-numbering / --toc-spec /
// --base-dir 等参数），本质是应用的一部分而不是用户技能——所以内嵌随包。查找序：
// 工作区播种副本（定制点，先到先得）→ 内置随包 → ~/.gaea/skills（用户级
// canonical）。外厂目录（~/.codex/skills）不再回落——2026-11-25 技能去噪批已
// 拍板 home 级只认 .gaea，这张手写查找表当时漏改。
//
// bundled/ 是 .gaea/skills/<技能>/scripts/ 的逐字节镜像：改脚本改技能目录那份，
// 再 `go generate ./internal/app`（scripts/sync_builtin_skills.go）同步镜像；
// TestBundledSkillScriptsInSync 守漂移。

import (
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"fmt"
	"log/slog"
	"os"
	"path"
	"path/filepath"
)

//go:embed bundled
var bundledFS embed.FS

// bundledSkillScripts 技能脚本相对路径（<技能>/<子目录>/<文件>）→ 镜像内文件。
var bundledSkillScripts = map[string]string{
	"docx/scripts/create_docx.py": "bundled/docx/create_docx.py",
	"pptx/scripts/create_pptx.py": "bundled/pptx/create_pptx.py",
}

//go:generate go run scripts/sync_builtin_skills.go

// bundledSkillCacheRoot 内置脚本的物化根目录：%LOCALAPPDATA%\gaea\builtin-skills
// （LOCALAPPDATA 缺失回退系统临时目录，与 comhelper.CacheRoot 同降级）。
func bundledSkillCacheRoot() string {
	if base := os.Getenv("LOCALAPPDATA"); base != "" {
		return filepath.Join(base, "gaea", "builtin-skills")
	}
	return filepath.Join(os.TempDir(), "gaea", "builtin-skills")
}

// isBundledSkillScript 报告该技能脚本是否随包内嵌。
func isBundledSkillScript(skill, sub, name string) bool {
	_, ok := bundledSkillScripts[path.Join(skill, sub, name)]
	return ok
}

// materializeBundledScript 把内嵌脚本落到缓存目录并返回绝对路径。目录名带内容
// sha256 前 12 位：改脚本即换目录，旧缓存不覆盖；写临时件再改名，无半写态。
func materializeBundledScript(rel string) (string, error) {
	src, ok := bundledSkillScripts[rel]
	if !ok {
		return "", fmt.Errorf("未内嵌的技能脚本: %s", rel)
	}
	b, err := bundledFS.ReadFile(src)
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(b)
	dir := filepath.Join(bundledSkillCacheRoot(), hex.EncodeToString(sum[:6]), filepath.FromSlash(path.Dir(rel)))
	dst := filepath.Join(dir, path.Base(rel))
	if fileExists(dst) && bundledFileSize(dst) == int64(len(b)) {
		return dst, nil
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	tmp, err := os.CreateTemp(dir, ".gaea-tmp-skill-*")
	if err != nil {
		return "", err
	}
	tmpName := tmp.Name()
	if _, err := tmp.Write(b); err != nil {
		_ = tmp.Close()
		_ = os.Remove(tmpName)
		return "", err
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmpName)
		return "", err
	}
	if err := os.Rename(tmpName, dst); err != nil {
		_ = os.Remove(tmpName)
		// 并发物化撞车（目标已被另一调用写好）不算失败。
		if fileExists(dst) && bundledFileSize(dst) == int64(len(b)) {
			return dst, nil
		}
		return "", err
	}
	return dst, nil
}

func bundledFileSize(p string) int64 {
	info, err := os.Stat(p)
	if err != nil {
		return -1
	}
	return info.Size()
}

// findSkillScript 定位技能脚本。查找序见文件头；返回空串=四处都没有。
func findSkillScript(skill, sub, name string) string {
	candidates := []string{
		filepath.Join(gaeaCwd(), ".gaea", "skills", skill, sub, name),
		filepath.Join(gaeaCwd(), "skills", skill, sub, name),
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
