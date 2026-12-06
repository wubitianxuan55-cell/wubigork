package project

// json_io.go — 本包的 JSON 读写辅助：writeJSON / loadJSON（泛型，原子落盘）
// 与世界观默认六维。（原 project_migrate.go；v3→v4 迁移随小说板块退役删除。）

import (
	"encoding/json"
	"fmt"
	"os"

	"github.com/gaea/gaea/internal/gaea/fileutil"
	"github.com/gaea/gaea/internal/types"
)

// writeJSON 序列化后经 fileutil.AtomicWrite 原子落盘（同目录临时文件 +
// RenameWithRetry 覆盖，失败保留旧文件）。perm 传 0o600 与旧私有实现的
// os.CreateTemp 默认权限位一致，收敛后行为不变。
func writeJSON(path string, v interface{}) error {
	data, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return fmt.Errorf("序列化失败 (%s): %w", path, err)
	}
	if err := fileutil.AtomicWrite(path, data, 0o600); err != nil {
		return fmt.Errorf("写入文件失败 (%s): %w", path, err)
	}
	return nil
}

func loadJSON[T any](path string) (*T, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var val T
	if err := json.Unmarshal(data, &val); err != nil {
		return nil, fmt.Errorf("解析 %s 失败: %w", path, err)
	}
	return &val, nil
}

func DefaultSections() []types.WorldviewSection {
	return []types.WorldviewSection{
		{ID: "era", Title: "时代背景", Content: "", Order: 1},
		{ID: "geography", Title: "地理风貌", Content: "", Order: 2},
		{ID: "factions", Title: "势力格局", Content: "", Order: 3},
		{ID: "rules", Title: "规则体系", Content: "", Order: 4},
		{ID: "culture", Title: "文化习俗", Content: "", Order: 5},
		{ID: "history", Title: "历史事件", Content: "", Order: 6},
	}
}
