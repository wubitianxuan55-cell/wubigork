// Package dbcopy 逐表拷贝的共享迁移帮助（V5 旁车新增，自根 migrate.go 机械上移）：
// 造价与方案两个域的 -migrate-* 流程共用同一份「逐列拷贝 / 序列水位 / 对数」实现。
// 口径不变：源库只读（调用方负责打开）、单表事务、INSERT OR REPLACE、任一表
// 对数不平即 fail-closed。
package dbcopy

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// OpenSourceRO 只读打开源库。
func OpenSourceRO(sourcePath string) (*sql.DB, error) {
	src, err := sql.Open("sqlite", ReadOnlyDSN(sourcePath))
	if err != nil {
		return nil, err
	}
	src.SetMaxOpenConns(2)
	return src, nil
}

// SameFile 源与目标是否同一个库文件。迁移自拷贝等于自杀：REPLACE 先删后插，
// 父表一拷，级联外键把子表清空；之后子表再拷已是 0 行，对数 0=0 假全绿。
// 按文件身份比对（不比字符串）：大小写、8.3 短名、硬链接都算同一个。
// 任一路径不存在回 false（交给后续报「不存在」）。
func SameFile(a, b string) bool {
	ai, err := os.Stat(a)
	if err != nil {
		return false
	}
	bi, err := os.Stat(b)
	if err != nil {
		return false
	}
	return os.SameFile(ai, bi)
}

// ReadOnlyDSN 源库的只读 DSN。驱动的 URI 参数（mode=ro 等）只认 file: 开头的
// DSN——裸路径后面的 ?mode=ro 会被整段丢弃、按读写打开（实测可建表）；下划线
// 参数（_busy_timeout 等）不受影响。路径按 URI 规则转斜杠并转义保留字符。
func ReadOnlyDSN(path string) string {
	p := filepath.ToSlash(path)
	p = strings.ReplaceAll(p, "%", "%25")
	p = strings.ReplaceAll(p, "?", "%3f")
	p = strings.ReplaceAll(p, "#", "%23")
	return "file:" + p + "?mode=ro&_busy_timeout=5000"
}

// SourceTables 枚举源库 sqlite_master 里前缀匹配的全部表。
func SourceTables(src *sql.DB, prefix string) ([]string, error) {
	rows, err := src.Query(`SELECT name FROM sqlite_master WHERE type='table' AND name LIKE '` + prefix + `%' ORDER BY name`)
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

// CopyTable 逐列整表拷贝（列序一致=同迁移链产物）。单表一个事务。
func CopyTable(src, tgt *sql.DB, table string) (int64, error) {
	return CopyTableColumns(src, tgt, table, nil, nil)
}

// CopyTableColumns 指定列拷贝（selectCols 为 SELECT 列表，insertCols 为 INSERT
// 列清单；nil 时两者都取「SELECT *」的列序）。FTS5 虚拟表必须带 rowid 拷
// （检索 JOIN f.rowid = 小节 id，丢 rowid 全索引错位），故暴露列清单口。
func CopyTableColumns(src, tgt *sql.DB, table string, selectCols, insertCols []string) (int64, error) {
	selectSQL := "SELECT * FROM " + table
	if len(selectCols) > 0 {
		selectSQL = "SELECT " + strings.Join(selectCols, ",") + " FROM " + table
	}
	rows, err := src.Query(selectSQL)
	if err != nil {
		return 0, fmt.Errorf("%s: 读取失败: %w", table, err)
	}
	cols, err := rows.Columns()
	if err != nil {
		rows.Close()
		return 0, fmt.Errorf("%s: 取列失败: %w", table, err)
	}
	if len(insertCols) > 0 {
		if len(selectCols) > 0 && len(selectCols) != len(insertCols) {
			rows.Close()
			return 0, fmt.Errorf("%s: 列清单长度不一致 select=%d insert=%d", table, len(selectCols), len(insertCols))
		}
		cols = insertCols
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

// SyncSequences 把源库 sqlite_sequence 里这些表的水位带过来（AUTOINCREMENT 续号，
// 防止迁移后新插入撞已占用的 id）。
func SyncSequences(src, tgt *sql.DB, tables []string) error {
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

// VerifyCounts 逐表对数；任一表源/目标不一致即返回错误（fail-closed）。
func VerifyCounts(src, tgt *sql.DB, tables []string) error {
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

// ForeignKeyCheck 目标库外键自检；发现违例行即返回错误。
func ForeignKeyCheck(tgt *sql.DB) error {
	rows, err := tgt.Query("PRAGMA foreign_key_check")
	if err != nil {
		return fmt.Errorf("foreign_key_check 执行失败: %w", err)
	}
	if rows.Next() {
		rows.Close()
		return fmt.Errorf("foreign_key_check 发现违例行")
	}
	return rows.Close()
}
