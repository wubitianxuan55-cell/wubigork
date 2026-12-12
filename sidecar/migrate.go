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
package main

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"gaea-sidecar/internal/db"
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

// openSourceRO 只读打开源库。
func openSourceRO(sourcePath string) (*sql.DB, error) {
	if _, err := os.Stat(sourcePath); err != nil {
		return nil, fmt.Errorf("源库不存在: %s", sourcePath)
	}
	src, err := sql.Open("sqlite", sourcePath+"?mode=ro&_busy_timeout=5000")
	if err != nil {
		return nil, err
	}
	src.SetMaxOpenConns(2)
	return src, nil
}

// sourceGFTables 枚举源库 sqlite_master 里全部 gf_% 表。
func sourceGFTables(src *sql.DB) ([]string, error) {
	rows, err := src.Query(`SELECT name FROM sqlite_master WHERE type='table' AND name LIKE '` + gfTablePrefix + `%' ORDER BY name`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, err
		}
		out = append(out, name)
	}
	return out, rows.Err()
}

// copyTable 逐列整表拷贝（列序一致=同迁移链产物）。单表一个事务。
func copyTable(src, tgt *sql.DB, table string) (int64, error) {
	rows, err := src.Query("SELECT * FROM " + table)
	if err != nil {
		return 0, fmt.Errorf("%s: 读取失败: %w", table, err)
	}
	cols, err := rows.Columns()
	if err != nil {
		rows.Close()
		return 0, fmt.Errorf("%s: 取列失败: %w", table, err)
	}
	ph := strings.TrimRight(strings.Repeat("?,", len(cols)), ",")
	tx, err := tgt.Begin()
	if err != nil {
		rows.Close()
		return 0, err
	}
	stmt, err := tx.Prepare("INSERT OR REPLACE INTO " + table + " (" + strings.Join(cols, ",") + ") VALUES (" + ph + ")")
	if err != nil {
		rows.Close()
		_ = tx.Rollback()
		return 0, fmt.Errorf("%s: INSERT 预备失败: %w", table, err)
	}
	var n int64
	vals := make([]any, len(cols))
	ptrs := make([]any, len(cols))
	for i := range ptrs {
		ptrs[i] = &vals[i]
	}
	for rows.Next() {
		if err := rows.Scan(ptrs...); err != nil {
			stmt.Close()
			_ = tx.Rollback()
			rows.Close()
			return 0, fmt.Errorf("%s: 行读取失败: %w", table, err)
		}
		if _, err := stmt.Exec(vals...); err != nil {
			stmt.Close()
			_ = tx.Rollback()
			rows.Close()
			return 0, fmt.Errorf("%s: 行写入失败: %w", table, err)
		}
		n++
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		stmt.Close()
		_ = tx.Rollback()
		return 0, fmt.Errorf("%s: 遍历失败: %w", table, err)
	}
	if err := stmt.Close(); err != nil {
		_ = tx.Rollback()
		return 0, err
	}
	if err := tx.Commit(); err != nil {
		return 0, fmt.Errorf("%s: 提交失败: %w", table, err)
	}
	return n, nil
}

// syncSequences 把源库 sqlite_sequence 里这些表的水位带过来（AUTOINCREMENT 续号，
// 防止迁移后新插入撞已占用的 id）。
func syncSequences(src, tgt *sql.DB, tables []string) error {
	for _, t := range tables {
		var seq int64
		err := src.QueryRow("SELECT seq FROM sqlite_sequence WHERE name=?", t).Scan(&seq)
		if err == sql.ErrNoRows {
			continue
		}
		if err != nil {
			return fmt.Errorf("读 %s 序列水位失败: %w", t, err)
		}
		// sqlite_sequence 无可命中的唯一约束，用 UPDATE→INSERT 提升：已有且更大则不动。
		res, err := tgt.Exec("UPDATE sqlite_sequence SET seq=? WHERE name=? AND seq<?", seq, t, seq)
		if err != nil {
			return fmt.Errorf("升 %s 序列水位失败: %w", t, err)
		}
		if n, _ := res.RowsAffected(); n == 0 {
			var exists int
			if err := tgt.QueryRow("SELECT COUNT(*) FROM sqlite_sequence WHERE name=?", t).Scan(&exists); err != nil {
				return fmt.Errorf("查 %s 序列失败: %w", t, err)
			}
			if exists == 0 {
				if _, err := tgt.Exec("INSERT INTO sqlite_sequence(name, seq) VALUES(?, ?)", t, seq); err != nil {
					return fmt.Errorf("写 %s 序列水位失败: %w", t, err)
				}
			}
		}
	}
	return nil
}

// verifyCounts 逐表对数；任一表源/目标不一致即返回错误（fail-closed）。
func verifyCounts(src, tgt *sql.DB, tables []string) error {
	for _, t := range tables {
		var sn, tn int64
		if err := src.QueryRow("SELECT COUNT(*) FROM " + t).Scan(&sn); err != nil {
			return fmt.Errorf("%s: 源计数失败: %w", t, err)
		}
		if err := tgt.QueryRow("SELECT COUNT(*) FROM " + t).Scan(&tn); err != nil {
			return fmt.Errorf("%s: 目标计数失败: %w", t, err)
		}
		if sn != tn {
			return fmt.Errorf("%s: 行数不一致 源=%d 目标=%d", t, sn, tn)
		}
		fmt.Printf("%-22s %d 行\n", t, tn)
	}
	return nil
}

// runMigrate 迁移主流程：provision → 拷表 → 序列 → 对数 → 外键自检。
func runMigrate(sourcePath, dbPath string) error {
	tgt, err := provisionTarget(dbPath)
	if err != nil {
		return err
	}
	src, err := openSourceRO(sourcePath)
	if err != nil {
		return err
	}
	defer src.Close()

	tables, err := sourceGFTables(src)
	if err != nil {
		return err
	}
	if len(tables) == 0 {
		return fmt.Errorf("源库没有任何 %s* 表（不是造价库？）", gfTablePrefix)
	}
	fmt.Printf("源库 gf_* 表 %d 张：%s\n", len(tables), strings.Join(tables, " "))

	total := int64(0)
	for _, t := range tables {
		n, err := copyTable(src, tgt, t)
		if err != nil {
			return err
		}
		total += n
	}
	if err := syncSequences(src, tgt, tables); err != nil {
		return err
	}
	if err := verifyCounts(src, tgt, tables); err != nil {
		return err
	}
	if rows, err := tgt.Query("PRAGMA foreign_key_check"); err != nil {
		return fmt.Errorf("foreign_key_check 执行失败: %w", err)
	} else if rows.Next() {
		rows.Close()
		return fmt.Errorf("foreign_key_check 发现违例行")
	} else {
		rows.Close()
	}
	fmt.Printf("迁移完成：gf_* 表 %d 张、共 %d 行 → %s\n", len(tables), total, dbPath)
	return nil
}
