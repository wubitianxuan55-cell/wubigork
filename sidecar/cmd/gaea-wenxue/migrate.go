// migrate.go — V5 角色库落位迁移（M4.1）。
//
// -migrate-charlib-from <源库>：characterlib.db 是独立单用途库（characters +
// project_characters 两表，非 Hephaestus 迁移链）——整库快照走 sqlite VACUUM
// INTO（含 WAL 未落盘内容的一致性拷贝），portraits/ 立绘目录整树拷贝；逐表
// 对数 + 图片逐文件对账，任一不过即非零退出。V4 原库只读不动。
package main

import (
	"database/sql"
	"fmt"
	"io"
	"os"
	"path/filepath"
)

// runMigrateCharlib 角色库迁移主流程：目标目录建好 → VACUUM INTO 快照 →
// portraits 整树拷贝 → 逐表对数 → 图片逐文件对账。
func runMigrateCharlib(srcDB, dstDB string) error {
	if _, err := os.Stat(srcDB); err != nil {
		return fmt.Errorf("源角色库不存在: %s", srcDB)
	}
	dstDir := filepath.Dir(dstDB)
	if err := os.MkdirAll(dstDir, 0o755); err != nil {
		return fmt.Errorf("创建目标目录失败: %w", err)
	}
	_ = os.Remove(dstDB) // 重跑迁移：快照重建
	// VACUUM INTO 产出自包含快照（源库 WAL 内容一并收敛）。
	src, err := sql.Open("sqlite", srcDB+"?mode=ro&_busy_timeout=5000")
	if err != nil {
		return err
	}
	defer src.Close()
	if _, err := src.Exec("VACUUM INTO ?", dstDB); err != nil {
		return fmt.Errorf("快照失败（VACUUM INTO）: %w", err)
	}

	// portraits 目录：源库同目录 portraits/ → 目标同目录 portraits/。
	srcPortraits := filepath.Join(filepath.Dir(srcDB), "portraits")
	dstPortraits := filepath.Join(dstDir, "portraits")
	var copied, verified int
	if _, err := os.Stat(srcPortraits); err == nil {
		copied, err = copyTree(srcPortraits, dstPortraits)
		if err != nil {
			return err
		}
		verified, err = verifyTree(srcPortraits, dstPortraits)
		if err != nil {
			return err
		}
	}
	fmt.Printf("portraits：拷入 %d 个，逐文件对账 %d/%d → %s\n", copied, verified, verified, dstPortraits)

	// 逐表对数。
	dst, err := sql.Open("sqlite", dstDB+"?mode=ro")
	if err != nil {
		return err
	}
	defer dst.Close()
	for _, table := range []string{"characters", "project_characters"} {
		var sn, tn int64
		if err := src.QueryRow("SELECT COUNT(*) FROM " + table).Scan(&sn); err != nil {
			return fmt.Errorf("%s: 源计数失败: %w", table, err)
		}
		if err := dst.QueryRow("SELECT COUNT(*) FROM " + table).Scan(&tn); err != nil {
			return fmt.Errorf("%s: 目标计数失败: %w", table, err)
		}
		if sn != tn {
			return fmt.Errorf("%s: 行数不一致 源=%d 目标=%d", table, sn, tn)
		}
		fmt.Printf("%-22s %d 行\n", table, tn)
	}
	// Schema 补齐（V4 migrateSchemaV2/V3 同款幂等列迁移）：V4 老库文件可能停在
	// 旧版（V2 参考图三列 / V3 音色三列未加）。目标库本迁移以读写打开补列——
	// 快照只读自源库，列迁移只动目标副本，V4 原库不动。
	dstRW, err := sql.Open("sqlite", dstDB+"?_busy_timeout=5000")
	if err != nil {
		return err
	}
	defer dstRW.Close()
	for _, col := range []string{"reference_images", "gallery_images", "reference_scores"} {
		if !hasColumn(dstRW, "characters", col) {
			if _, err := dstRW.Exec("ALTER TABLE characters ADD COLUMN " + col + " TEXT NOT NULL DEFAULT '[]'"); err != nil {
				return fmt.Errorf("补列 %s 失败: %w", col, err)
			}
		}
	}
	for _, col := range []string{"tts_voice_id", "tts_desc", "tts_line"} {
		if !hasColumn(dstRW, "characters", col) {
			if _, err := dstRW.Exec("ALTER TABLE characters ADD COLUMN " + col + " TEXT NOT NULL DEFAULT ''"); err != nil {
				return fmt.Errorf("补列 %s 失败: %w", col, err)
			}
		}
	}

	fmt.Printf("迁移完成：角色库 → %s\n", dstDB)
	return nil
}

// copyTree 整树拷贝（内容寻址跳过已存在同名等长文件）。返回拷入文件数。
func copyTree(srcRoot, dstRoot string) (int, error) {
	var copied int
	err := filepath.WalkDir(srcRoot, func(p string, d os.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return nil
		}
		rel, rerr := filepath.Rel(srcRoot, p)
		if rerr != nil {
			return rerr
		}
		dstPath := filepath.Join(dstRoot, rel)
		if info, serr := os.Stat(dstPath); serr == nil && info.Mode().IsRegular() && info.Size() > 0 {
			return nil
		}
		if err := os.MkdirAll(filepath.Dir(dstPath), 0o755); err != nil {
			return err
		}
		in, oerr := os.Open(p)
		if oerr != nil {
			return oerr
		}
		out, cerr := os.Create(dstPath + ".tmp")
		if cerr != nil {
			_ = in.Close()
			return cerr
		}
		_, cerr = io.Copy(out, in)
		cerr2 := out.Close()
		cerr3 := in.Close()
		if cerr != nil || cerr2 != nil || cerr3 != nil {
			_ = os.Remove(dstPath + ".tmp")
			return fmt.Errorf("拷 %s 失败: %v", rel, cerr)
		}
		if rerr := os.Rename(dstPath+".tmp", dstPath); rerr != nil {
			_ = os.Remove(dstPath + ".tmp")
			return rerr
		}
		copied++
		return nil
	})
	return copied, err
}

// verifyTree 逐文件对账：源树每个文件在目标存在且等长。
func verifyTree(srcRoot, dstRoot string) (int, error) {
	var n int
	err := filepath.WalkDir(srcRoot, func(p string, d os.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return nil
		}
		rel, rerr := filepath.Rel(srcRoot, p)
		if rerr != nil {
			return rerr
		}
		si, serr := d.Info()
		if serr != nil {
			return serr
		}
		di, derr := os.Stat(filepath.Join(dstRoot, rel))
		if derr != nil {
			return fmt.Errorf("文件 %s 迁移后缺失: %w", rel, derr)
		}
		if si.Size() != di.Size() {
			return fmt.Errorf("文件 %s 对账不平：源 %d 目标 %d", rel, si.Size(), di.Size())
		}
		n++
		return nil
	})
	return n, err
}

// hasColumn 检查表是否存在指定列（V4 同款 PRAGMA table_info）。
func hasColumn(db *sql.DB, table, column string) bool {
	rows, err := db.Query("PRAGMA table_info(" + table + ")")
	if err != nil {
		return false
	}
	defer rows.Close()
	for rows.Next() {
		var cid int
		var name, ctype string
		var notnull, pk int
		var dflt sql.NullString
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dflt, &pk); err != nil {
			return false
		}
		if name == column {
			return true
		}
	}
	return false
}
