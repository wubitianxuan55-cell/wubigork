package skill

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// Skill 单个写作指导 Skill
type Skill struct {
	Name        string   `json:"name"`
	Description string   `json:"description"`
	AppliesTo   []string `json:"applies_to"`
	Version     string   `json:"version"`
	Body        string   `json:"body"`
	Path        string   `json:"path"`
}

// Loader 扫描技能目录（每个直接子目录一份 SKILL.md）并列表。现役消费方只有
// ListSkills 绑定（上下文视图「技能」行、SkillModal）；按适用范围过滤与
// 注入 prompt 两个方法随小说编制链退役已无调用方，2026-12-06 审计 SC1-09 清掉。
type Loader struct {
	skills map[string]*Skill // name → Skill
}

// NewLoader 创建加载器，扫描指定目录
func NewLoader(globalDir string) *Loader {
	l := &Loader{skills: make(map[string]*Skill)}
	l.scan(globalDir)
	return l
}

// scan 扫描直接子目录，解析 SKILL.md 文件
func (l *Loader) scan(dir string) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		skillFile := filepath.Join(dir, entry.Name(), "SKILL.md")
		skill, err := parseSkillFile(skillFile)
		if err != nil {
			continue
		}
		skill.Path = skillFile
		l.skills[skill.Name] = skill
	}
}

// List 列出所有 Skill 的名称和描述
func (l *Loader) List() []Skill {
	var result []Skill
	for _, s := range l.skills {
		result = append(result, Skill{
			Name:        s.Name,
			Description: s.Description,
			AppliesTo:   s.AppliesTo,
			Version:     s.Version,
		})
	}
	return result
}

// ── 内部解析 ────────────────────────────────────────────────

func parseSkillFile(path string) (*Skill, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}

	content := string(data)
	content = strings.ReplaceAll(content, "\r\n", "\n") // Windows 换行兼容

	// 解析 YAML frontmatter (--- ... ---)
	if !strings.HasPrefix(content, "---\n") {
		return nil, fmt.Errorf("SKILL.md 缺少 YAML frontmatter")
	}

	// 找到第二个 ---
	rest := content[4:] // 跳过第一个 "---\n"
	endIdx := strings.Index(rest, "\n---")
	if endIdx == -1 {
		return nil, fmt.Errorf("SKILL.md YAML frontmatter 未闭合")
	}

	frontmatter := rest[:endIdx]
	body := rest[endIdx+4:] // 跳过 "\n---"

	skill := &Skill{Body: strings.TrimSpace(body)}

	// 简单逐行解析 YAML（支持单行 [a, b] 与多行 - item 列表）
	lines := strings.Split(frontmatter, "\n")
	for i := 0; i < len(lines); i++ {
		line := strings.TrimSpace(lines[i])
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		parts := strings.SplitN(line, ":", 2)
		if len(parts) != 2 {
			continue
		}
		key := strings.TrimSpace(parts[0])
		val := strings.TrimSpace(parts[1])

		switch key {
		case "name":
			skill.Name = strings.Trim(val, "\"'")
		case "description":
			skill.Description = strings.Trim(val, "\"'")
		case "version":
			skill.Version = strings.Trim(val, "\"'")
		case "applies_to":
			// 单行列表: [chapter, outline] 或 "chapter, outline"
			v := strings.Trim(val, "[]\"'")
			for _, item := range strings.Split(v, ",") {
				item = strings.TrimSpace(item)
				if item != "" {
					skill.AppliesTo = append(skill.AppliesTo, item)
				}
			}
			// 多行列表: applies_to: 换行后逐行 "- item"
			if strings.TrimSpace(val) == "" {
				for i+1 < len(lines) {
					next := strings.TrimSpace(lines[i+1])
					if !strings.HasPrefix(next, "- ") {
						break
					}
					item := strings.Trim(strings.TrimSpace(strings.TrimPrefix(next, "- ")), "\"'")
					if item != "" {
						skill.AppliesTo = append(skill.AppliesTo, item)
					}
					i++
				}
			}
		}
	}

	if skill.Name == "" {
		return nil, fmt.Errorf("SKILL.md 缺少 name 字段")
	}

	return skill, nil
}
