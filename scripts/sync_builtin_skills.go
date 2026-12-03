//go:build ignore

// sync_builtin_skills.go — 把技能目录里的 Office 构建脚本同步到随包内嵌的镜像。
//
// 用法（仓根）：go generate ./internal/app   或   go run scripts/sync_builtin_skills.go
//
// 背景（2026-12-03）：create_docx.py / create_pptx.py 随二进制内嵌
// （internal/app/bundled_skills.go），镜像在 internal/app/bundled/<技能>/。改脚本
// 改技能目录那份（.gaea/skills/<技能>/scripts/，技能面与 agent 的 bash 用法仍认它），
// 再跑本工具同步镜像；漂移由 TestBundledSkillScriptsInSync 抓红。
package main

import (
	"bytes"
	"fmt"
	"os"
	"path/filepath"
)

var pairs = []struct{ skill, name string }{
	{"docx", "create_docx.py"},
	{"pptx", "create_pptx.py"},
}

func main() {
	root, err := repoRoot()
	if err != nil {
		fail(err)
	}
	changed := 0
	for _, p := range pairs {
		src := filepath.Join(root, ".gaea", "skills", p.skill, "scripts", p.name)
		dst := filepath.Join(root, "internal", "app", "bundled", p.skill, p.name)
		b, err := os.ReadFile(src)
		if err != nil {
			fail(fmt.Errorf("读技能脚本: %w", err))
		}
		if old, err := os.ReadFile(dst); err == nil && bytes.Equal(old, b) {
			fmt.Printf("unchanged  %s/%s\n", p.skill, p.name)
			continue
		}
		if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
			fail(err)
		}
		if err := os.WriteFile(dst, b, 0o644); err != nil {
			fail(fmt.Errorf("写镜像: %w", err))
		}
		changed++
		fmt.Printf("synced     %s/%s (%d bytes)\n", p.skill, p.name, len(b))
	}
	if changed > 0 {
		fmt.Println("镜像已更新：重新构建 exe 即生效")
	}
}

func repoRoot() (string, error) {
	dir, err := os.Getwd()
	if err != nil {
		return "", err
	}
	for {
		if _, err := os.Stat(filepath.Join(dir, "wails.json")); err == nil {
			return dir, nil
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return "", fmt.Errorf("找不到仓根（wails.json）")
		}
		dir = parent
	}
}

func fail(err error) {
	fmt.Fprintln(os.Stderr, "sync_builtin_skills:", err)
	os.Exit(1)
}
