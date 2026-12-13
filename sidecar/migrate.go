// migrate.go — V5 造价库落位与数据迁移（sidecar 工具模式，2026-12-12 用户拍板：
// 造价数据库在 V5 重新复刻打造，数据从 V4 迁移过来）。
//
//   - provision：在目标路径按 V4 同款迁移链（SchemaV1..V47）建出全新 Hephaestus.db；
//   - migrate-from <源库>：provision 后把源库 sqlite_master 里全部 gf_% 表逐列拷入
//     （造价域边界=表名前缀），并同步这些表的 sqlite_sequence 水位（AUTOINCREMENT
//     续号），最后逐表对数 + foreign_key_check，任一不过即非零退出。
//
// 口径：源库一律 mode=ro 只读；V4 旧面 cost_*、其余域（mem_/proposal_/semantic_ 等）
// 不迁；迁移完成后 V5 库与 V4 库各自独立演化（分叉点=迁移时刻）。
// 逐表拷贝/序列水位/对数/外键自检的低层实现在 internal/dbcopy（M3.1 起与方案域共用）。
package main

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"gaea-sidecar/internal/db"
	"gaea-sidecar/internal/dbcopy"
)

// gfTablePrefix 造价域表名边界：迁移只搬这个前缀下的表。
const gfTablePrefix = "gf_"

// resolveDBPath 定位 V5 造价库：显式指定（-db）优先，其次 GAEA_COST_DB，再次
// $DSH_HOME/storages/gaea-cost/Hephaestus.db。不再回退 V4 AppData——V5 库必须显式落位。
func resolveDBPath(explicit string) (string, error) {
	p := strings.TrimSpace(explicit)
	if p == "" {
		p = strings.TrimSpace(os.Getenv("GAEA_COST_DB"))
	}
	if p == "" {
		home := strings.TrimSpace(os.Getenv("DSH_HOME"))
		if home == "" {
			return "", fmt.Errorf("未指定造价库路径：用 -db 或 GAEA_COST_DB，或设置 DSH_HOME")
		}
		p = filepath.Join(home, "storages", "gaea-cost", "Hephaestus.db")
	}
	return p, nil
}

// provisionTarget 建目录并按迁移链建出目标库（已存在则原样打开、迁移到当前版本）。
func provisionTarget(dbPath string) (*sql.DB, error) {
	userDir := filepath.Dir(dbPath)
	if err := os.MkdirAll(userDir, 0o755); err != nil {
		return nil, fmt.Errorf("创建目录失败: %w", err)
	}
	norm := func(p string) string { return strings.ToLower(filepath.ToSlash(filepath.Clean(p))) }
	if got := norm(db.DatabasePath(userDir)); got != norm(dbPath) {
		return nil, fmt.Errorf("目标路径必须是 %s（GetDatabase 以 userDir/Hephaestus.db 落位）", db.DatabasePath(userDir))
	}
	tgt := db.GetDatabase(userDir)
	if tgt == nil {
		return nil, fmt.Errorf("目标库打开失败（迁移链执行出错，见 stderr 日志）")
	}
	return tgt, nil
}

// runMigrate 迁移主流程：provision → 拷表 → 序列 → 对数 → 外键自检。
func runMigrate(sourcePath, dbPath string) error {
	if dbcopy.SameFile(sourcePath, dbPath) {
		return fmt.Errorf("源库与目标库是同一个文件（%s）——迁移是把别的库拷进本库，不能自拷贝", dbPath)
	}
	tgt, err := provisionTarget(dbPath)
	if err != nil {
		return err
	}
	defer tgt.Close()
	if _, err := os.Stat(sourcePath); err != nil {
		return fmt.Errorf("源库不存在: %s", sourcePath)
	}
	src, err := dbcopy.OpenSourceRO(sourcePath)
	if err != nil {
		return err
	}
	defer src.Close()

	tables, err := dbcopy.SourceTables(src, gfTablePrefix)
	if err != nil {
		return err
	}
	if len(tables) == 0 {
		return fmt.Errorf("源库没有任何 %s* 表（不是造价库？）", gfTablePrefix)
	}
	fmt.Printf("源库 gf_* 表 %d 张：%s\n", len(tables), strings.Join(tables, " "))

	total := int64(0)
	for _, t := range tables {
		n, err := dbcopy.CopyTable(src, tgt, t)
		if err != nil {
			return err
		}
		total += n
	}
	if err := dbcopy.SyncSequences(src, tgt, tables); err != nil {
		return err
	}
	if err := dbcopy.VerifyCounts(src, tgt, tables); err != nil {
		return err
	}
	if err := dbcopy.ForeignKeyCheck(tgt); err != nil {
		return err
	}
	fmt.Printf("迁移完成：gf_* 表 %d 张、共 %d 行 → %s\n", len(tables), total, dbPath)
	return nil
}
