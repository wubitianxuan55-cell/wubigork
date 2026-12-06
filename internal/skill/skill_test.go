package skill

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestParseValidSkillMD(t *testing.T) {
	// 创建一个临时 SKILL.md
	dir := t.TempDir()
	skillDir := filepath.Join(dir, "test-skill")
	os.MkdirAll(skillDir, 0755)

	content := `---
name: test-style
description: 测试写作风格
version: "1.0"
applies_to: [chapter, outline]
---
# 测试风格
多用短句，节奏明快。
`
	os.WriteFile(filepath.Join(skillDir, "SKILL.md"), []byte(content), 0644)

	// 解析
	skill, err := parseSkillFile(filepath.Join(skillDir, "SKILL.md"))
	if err != nil {
		t.Fatalf("parseSkillFile: %v", err)
	}
	if skill.Name != "test-style" {
		t.Errorf("Name = %q, want %q", skill.Name, "test-style")
	}
	if skill.Description != "测试写作风格" {
		t.Errorf("Description = %q", skill.Description)
	}
	if skill.Version != "1.0" {
		t.Errorf("Version = %q", skill.Version)
	}
	if len(skill.AppliesTo) != 2 || skill.AppliesTo[0] != "chapter" {
		t.Errorf("AppliesTo = %v", skill.AppliesTo)
	}
	if !strings.Contains(skill.Body, "多用短句") {
		t.Error("Body should contain skill instruction")
	}
}

func TestNoFrontmatter(t *testing.T) {
	dir := t.TempDir()
	skillDir := filepath.Join(dir, "bad-skill")
	os.MkdirAll(skillDir, 0755)
	os.WriteFile(filepath.Join(skillDir, "SKILL.md"), []byte("没有 frontmatter，直接正文"), 0644)

	loader := NewLoader(dir)
	if len(loader.List()) != 0 {
		t.Error("skill without frontmatter should not be loaded")
	}
}

func TestListAllSkills(t *testing.T) {
	dir := t.TempDir()
	makeSkill(t, dir, "style-a", "风格A", "1.0", "chapter")
	makeSkill(t, dir, "style-b", "风格B", "2.0", "outline")

	loader := NewLoader(dir)
	skills := loader.List()
	if len(skills) != 2 {
		t.Errorf("List() returned %d skills, want 2", len(skills))
	}
}

// ── 辅助 ────────────────────────────────────────────────────

func makeSkill(t *testing.T, dir, name, desc, version string, appliesTo ...string) {
	t.Helper()
	skillDir := filepath.Join(dir, name)
	os.MkdirAll(skillDir, 0755)

	applies := "["
	for i, a := range appliesTo {
		if i > 0 {
			applies += ", "
		}
		applies += a
	}
	applies += "]"

	content := "---\nname: " + name + "\ndescription: " + desc + "\nversion: \"" + version + "\"\napplies_to: " + applies + "\n---\n\n## " + desc + "\n\n这是 " + name + " 的写作指导内容。\n"
	os.WriteFile(filepath.Join(skillDir, "SKILL.md"), []byte(content), 0644)
}
