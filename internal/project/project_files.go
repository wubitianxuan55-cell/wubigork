package project

// project_files.go — 项目固定资产文件的现役读写：worldview.json（含旧
// worldview.md 自动迁移）与 characters.json。生命周期见 project.go，JSON
// 辅助见 json_io.go。

import (
	"os"
	"path/filepath"
	"strings"

	"github.com/gaea/gaea/internal/types"
)

// ReadWorldviewFile 读 worldview.json（不存在时从 worldview.md 自动迁移）
func (m *Manager) ReadWorldviewFile() (*types.WorldviewFile, error) {
	wf, err := loadJSON[types.WorldviewFile](filepath.Join(m.Dir, "worldview.json"))
	if err == nil {
		// 已有足够 section → 直接返回
		if len(wf.Sections) >= 2 {
			return wf, nil
		}
		// 只有 1 个 section 且是旧的 "main" section → 需要迁移
		if len(wf.Sections) == 1 && wf.Sections[0].ID == "main" {
			// fall through to migration
		} else if len(wf.Sections) >= 1 {
			// 已有至少 1 个真实 section（不是旧的 main）→ 保留不迁移
			return wf, nil
		}
	}

	// 需要迁移：读取旧 worldview.md
	oldContent := ""
	if err == nil && len(wf.Sections) == 1 && wf.Sections[0].Content != "" {
		oldContent = wf.Sections[0].Content
	} else {
		data, ferr := os.ReadFile(filepath.Join(m.Dir, "worldview.md"))
		if ferr == nil {
			oldContent = strings.TrimSpace(string(data))
		}
	}
	// 如果完全没有旧内容，创建空结构
	if oldContent == "" || oldContent == "# 世界观" || strings.HasPrefix(oldContent, "# 世界观") {
		sections := DefaultSections()
		if err := writeJSON(filepath.Join(m.Dir, "worldview.json"), &types.WorldviewFile{Sections: sections}); err != nil {
			return nil, err
		}
		return &types.WorldviewFile{Sections: sections}, nil
	}

	sections := DefaultSections()
	sections = append([]types.WorldviewSection{{
		ID:      "legacy",
		Title:   "📋 旧版世界观（请整理到下方各维度）",
		Content: oldContent,
		Order:   0,
	}}, sections...)

	if err := writeJSON(filepath.Join(m.Dir, "worldview.json"), &types.WorldviewFile{Sections: sections}); err != nil {
		return nil, err
	}
	return &types.WorldviewFile{Sections: sections}, nil
}

// ReadCharacters 读 characters.json
func (m *Manager) ReadCharacters() (*types.CharacterFile, error) {
	return loadJSON[types.CharacterFile](filepath.Join(m.Dir, "characters.json"))
}

// WriteCharacters 写 characters.json
func (m *Manager) WriteCharacters(cf *types.CharacterFile) error {
	return writeJSON(filepath.Join(m.Dir, "characters.json"), cf)
}
