package project

// project.go — 项目管理器（一部小说一个文件夹）的现役面：新建 / 打开 /
// 关闭 / 写元信息。
//
// 小说板块 2026-11-15 退役后，本包还在役的消费方只有应用层的 CreateProject /
// OpenProject / CloseProject / UpdateProjectMeta 与角色库读写链。原「上下文
// 构建」（LoadContext）与逐章派生存储（章节 / 大纲 / 伏笔 / 计划 / 终稿 /
// 故事脊柱 / 文风）随板块下线，2026-12-06 审计 SC1-02 清掉；只被它们引用的
// scene / snapshot / style 三个包一并删除。现役契约见 lifecycle_test.go。

import (
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"time"

	"github.com/gaea/gaea/internal/types"
)

// Manager 项目管理器 — 一部小说一个文件夹
type Manager struct {
	Dir  string // 项目根目录
	Meta *types.ProjectMeta
}

// Create 新建小说项目目录
// 生成: project.json, worldview.json, characters.json, outline.json,
// foreshadows.json, chapters/, .gaea/v4
func Create(dir, title, genre, style, description string) (*Manager, error) {
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, fmt.Errorf("创建项目目录失败: %w", err)
	}

	now := time.Now()
	meta := &types.ProjectMeta{
		SchemaVersion: 1,
		Title:         title,
		Genre:         genre,
		Style:         style,
		Description:   description,
		CreatedAt:     now,
		LastOpenedAt:  now,
		Version:       1,
	}

	// project.json
	if err := writeJSON(filepath.Join(dir, "project.json"), meta); err != nil {
		return nil, err
	}

	// worldview.json（结构化，空）
	wf := types.WorldviewFile{Sections: DefaultSections()}
	if err := writeJSON(filepath.Join(dir, "worldview.json"), wf); err != nil {
		return nil, err
	}

	// characters.json（空）
	cf := types.CharacterFile{
		Characters:    []types.Character{},
		Organizations: []types.Organization{},
		Relationships: []types.Relationship{},
	}
	if err := writeJSON(filepath.Join(dir, "characters.json"), cf); err != nil {
		return nil, err
	}

	// outline.json（空）
	of := types.OutlineFile{
		Nodes: []types.OutlineNode{},
	}
	if err := writeJSON(filepath.Join(dir, "outline.json"), of); err != nil {
		return nil, err
	}

	// foreshadows.json（空）
	ff := types.ForeshadowFile{
		Items: []types.Foreshadow{},
	}
	if err := writeJSON(filepath.Join(dir, "foreshadows.json"), ff); err != nil {
		return nil, err
	}

	// chapters/ 目录（v4: 每章一个子目录含 scenes/）
	if err := os.MkdirAll(filepath.Join(dir, "chapters"), 0755); err != nil {
		return nil, err
	}
	// v4 标记文件
	versionMarker := filepath.Join(dir, ".gaea", "v4")
	if err := os.MkdirAll(filepath.Join(dir, ".gaea"), 0755); err != nil {
		return nil, err
	}
	if err := os.WriteFile(versionMarker, []byte("4"), 0644); err != nil {
		return nil, err
	}

	return &Manager{Dir: dir, Meta: meta}, nil
}

// Open 打开已有小说项目目录
func Open(dir string) (*Manager, error) {
	meta, err := loadJSON[types.ProjectMeta](filepath.Join(dir, "project.json"))
	if err != nil {
		return nil, fmt.Errorf("无效的项目目录（缺少 project.json）: %w", err)
	}

	meta.LastOpenedAt = time.Now()
	meta.Version++
	if err := writeJSON(filepath.Join(dir, "project.json"), meta); err != nil {
		slog.Warn("更新 project.json 最后打开时间失败", "error", err)
	}

	return &Manager{Dir: dir, Meta: meta}, nil
}

// Close 关闭项目（保存元信息）
func (m *Manager) Close() error {
	if m.Meta == nil {
		return nil
	}
	m.Meta.LastOpenedAt = time.Now()
	return writeJSON(filepath.Join(m.Dir, "project.json"), m.Meta)
}

// WriteMeta 将当前元信息写回 project.json（UpdateProjectMeta 的落盘出口）。
// Version 不动——递增语义归 Open 的「打开次数」口径。
func (m *Manager) WriteMeta() error {
	if m.Meta == nil {
		return nil
	}
	return writeJSON(filepath.Join(m.Dir, "project.json"), m.Meta)
}
