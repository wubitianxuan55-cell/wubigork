// migrate_test.go — 角色库迁移的临时目录回归（2026-12-13 审查补）：
//
//   - 源/目标是同一个文件时拒绝，且库文件与数据原样（此前先 os.Remove(目标)，
//     同文件时删掉的就是 V4 原库本身）；
//   - 正常迁移：对数、补列、立绘整树拷贝；重跑时旧目标留底；
//   - 源库损坏/不存在：已迁好的目标原样不动，无临时库残留。
//
// 全部落 t.TempDir()，不碰任何真实库。
package main

import (
	"database/sql"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"gaea-sidecar/internal/dbcopy"
)

// makeV4Charlib 建一个 V4 老 schema 角色库（没有 V2/V3 补列），写 rows 个角色，
// 前 rows/2 个挂进 project_characters。WAL 模式（V4 实况）。
func makeV4Charlib(t *testing.T, path string, rows int) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	db, err := sql.Open("sqlite", path+"?_busy_timeout=5000")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec(`PRAGMA journal_mode=WAL`); err != nil {
		t.Fatal(err)
	}
	_, err = db.Exec(`CREATE TABLE IF NOT EXISTS characters (
		id TEXT PRIMARY KEY, name TEXT, kind TEXT, gender TEXT, age TEXT, tags TEXT, portrait_url TEXT,
		role_type TEXT, personality TEXT, background TEXT, appearance TEXT, figure TEXT, motivation TEXT,
		arc TEXT, status TEXT, notes TEXT, dialogue_samples TEXT, chat_enabled INTEGER, dims TEXT,
		voice_guide TEXT, behavior_rules TEXT, emotion_logic TEXT, hidden_persona TEXT,
		assistant_id TEXT, hidden INTEGER, created_at TEXT, updated_at TEXT)`)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`CREATE TABLE IF NOT EXISTS project_characters (
		project_id TEXT, character_id TEXT, PRIMARY KEY (project_id, character_id))`); err != nil {
		t.Fatal(err)
	}
	addRows(t, db, rows)
}

// addRows 往 characters 追加 rows 行（id 取当前最大序号之后）。
func addRows(t *testing.T, db *sql.DB, rows int) {
	t.Helper()
	for i := 0; i < rows; i++ {
		res, err := db.Exec(`INSERT INTO characters (id, name, kind, tags, chat_enabled, hidden)
			VALUES (lower(hex(randomblob(8))), 'role', 'custom', '[]', 1, 0)`)
		if err != nil {
			t.Fatal(err)
		}
		id, err := res.LastInsertId()
		if err != nil {
			t.Fatal(err)
		}
		if id%2 == 0 {
			if _, err := db.Exec(`INSERT INTO project_characters (project_id, character_id)
				VALUES ('book-a', (SELECT id FROM characters WHERE rowid = ?))`, id); err != nil {
				t.Fatal(err)
			}
		}
	}
}

func countRows(t *testing.T, path, table string) int64 {
	t.Helper()
	db, err := sql.Open("sqlite", dbcopy.ReadOnlyDSN(path))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	var n int64
	if err := db.QueryRow("SELECT COUNT(*) FROM " + table).Scan(&n); err != nil {
		t.Fatalf("%s 计数: %v", path, err)
	}
	return n
}

func hasColumnAt(t *testing.T, path, table, column string) bool {
	t.Helper()
	db, err := sql.Open("sqlite", path+"?_busy_timeout=5000")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	return hasColumn(db, table, column)
}

func glob(t *testing.T, pattern string) []string {
	t.Helper()
	matches, err := filepath.Glob(pattern)
	if err != nil {
		t.Fatal(err)
	}
	return matches
}

func TestMigrateRejectsSameFile(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "characterlib.db")
	makeV4Charlib(t, src, 3)

	if err := runMigrateCharlib(src, src); err == nil || !strings.Contains(err.Error(), "同一个文件") {
		t.Fatalf("同文件应被拒绝，得 err=%v", err)
	}
	if n := countRows(t, src, "characters"); n != 3 {
		t.Fatalf("同文件被拒后库数据应原样，characters=%d", n)
	}
	if _, err := os.Stat(src); err != nil {
		t.Fatalf("同文件被拒后库文件应原样: %v", err)
	}

	// 换个写法还是同一个文件（相对路径 / 大小写变体）：同样拦得住
	cwd, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	rel, err := filepath.Rel(cwd, src)
	if err != nil {
		t.Fatal(err)
	}
	if err := runMigrateCharlib(rel, strings.ToUpper(src)); err == nil || !strings.Contains(err.Error(), "同一个文件") {
		t.Fatalf("相对路径/大小写变体的同文件应被拒绝，得 err=%v", err)
	}
	if n := countRows(t, src, "characters"); n != 3 {
		t.Fatalf("库数据应原样，characters=%d", n)
	}
	// 被拒的迁移不该动目标目录里的任何东西（没有半成品临时库）
	if left := glob(t, filepath.Join(dir, "*.migrating-*")); len(left) != 0 {
		t.Fatalf("不应留临时库: %v", left)
	}
}

func TestMigrateNormalAndRerun(t *testing.T) {
	root := t.TempDir()
	srcDir := filepath.Join(root, "v4")
	dst := filepath.Join(root, "v5", "nested", "characterlib.db")
	src := filepath.Join(srcDir, "characterlib.db")
	makeV4Charlib(t, src, 5)
	// 源库同目录的 portraits/：两层各一张
	for _, rel := range []string{"portraits/a.png", "portraits/sub/b.png"} {
		p := filepath.Join(srcDir, rel)
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(strings.Repeat("x", 64+len(rel))), 0o644); err != nil {
			t.Fatal(err)
		}
	}

	if err := runMigrateCharlib(src, dst); err != nil {
		t.Fatalf("首次迁移: %v", err)
	}
	if n := countRows(t, dst, "characters"); n != 5 {
		t.Fatalf("目标 characters=%d，应 5", n)
	}
	if n := countRows(t, dst, "project_characters"); n != 2 {
		t.Fatalf("目标 project_characters=%d，应 2", n)
	}
	for _, col := range []string{"reference_images", "gallery_images", "reference_scores", "tts_voice_id", "tts_desc", "tts_line"} {
		if !hasColumnAt(t, dst, "characters", col) {
			t.Fatalf("目标库应补列 %s", col)
		}
	}
	for _, rel := range []string{"a.png", "sub/b.png"} {
		info, err := os.Stat(filepath.Join(filepath.Dir(dst), "portraits", rel))
		if err != nil || info.Size() == 0 {
			t.Fatalf("立绘 %s 应已拷入: %v", rel, err)
		}
	}
	// 源库原样（只读）
	if n := countRows(t, src, "characters"); n != 5 {
		t.Fatalf("源库不应被改动，characters=%d", n)
	}
	if baks := glob(t, dst+".bak-*"); len(baks) != 0 {
		t.Fatalf("目标本不存在时不应有留底: %v", baks)
	}

	// 重跑：源库新增 2 行后重迁，旧目标留底、新目标 7 行
	sdb, err := sql.Open("sqlite", src+"?_busy_timeout=5000")
	if err != nil {
		t.Fatal(err)
	}
	addRows(t, sdb, 2)
	_ = sdb.Close()
	if err := runMigrateCharlib(src, dst); err != nil {
		t.Fatalf("重跑迁移: %v", err)
	}
	if n := countRows(t, dst, "characters"); n != 7 {
		t.Fatalf("重跑后目标 characters=%d，应 7", n)
	}
	baks := glob(t, dst+".bak-*")
	if len(baks) != 1 {
		t.Fatalf("重跑应留 1 份旧目标，得 %d 份: %v", len(baks), baks)
	}
	if n := countRows(t, baks[0], "characters"); n != 5 {
		t.Fatalf("留底应是上一次迁好的 5 行，得 %d", n)
	}
	// 旧库的 WAL/SHM 不残留、无半成品临时库
	leftovers := append(append(glob(t, dst+"-wal"), glob(t, dst+"-shm")...), glob(t, dst+".migrating-*")...)
	for _, leftover := range leftovers {
		t.Fatalf("不应残留: %s", leftover)
	}
}

func TestMigrateBadSourceKeepsTarget(t *testing.T) {
	root := t.TempDir()
	dst := filepath.Join(root, "v5", "characterlib.db")
	makeV4Charlib(t, dst, 2) // 已经迁好的目标

	// 源库不存在
	if err := runMigrateCharlib(filepath.Join(root, "nope.db"), dst); err == nil {
		t.Fatal("源库不存在应报错")
	}
	if n := countRows(t, dst, "characters"); n != 2 {
		t.Fatalf("源库不存在时目标应原样，characters=%d", n)
	}

	// 源库损坏（不是 sqlite 文件）：快照失败，目标原样、无留底、无临时库
	bad := filepath.Join(root, "corrupt.db")
	if err := os.WriteFile(bad, []byte("this is not a sqlite database file at all, just bytes"+strings.Repeat(".", 512)), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := runMigrateCharlib(bad, dst); err == nil {
		t.Fatal("源库损坏应报错")
	}
	if n := countRows(t, dst, "characters"); n != 2 {
		t.Fatalf("源库损坏时目标应原样（此前一上来就删目标），characters=%d", n)
	}
	if baks := glob(t, dst+".bak-*"); len(baks) != 0 {
		t.Fatalf("失败的迁移不应产生留底/换入: %v", baks)
	}
	if left := glob(t, dst+".migrating-*"); len(left) != 0 {
		t.Fatalf("不应留半成品临时库: %v", left)
	}
}
