// store_test.go — 角色库只读面的临时目录回归（2026-12-13 审查补）：
//
//   - 真只读：库文件不存在时不凭空建空库；打开后对库的写操作被拒；
//   - NULL 容忍：补列出来的老行（新列为 NULL）不会让 Get/List 整行报错。
package characterlib

import (
	"database/sql"
	"os"
	"path/filepath"
	"testing"

	_ "modernc.org/sqlite"
)

// makeCharlib 建全列 schema 的角色库；rows 里 true 的那行除 id 外全留 NULL。
func makeCharlib(t *testing.T, path string, nullRows []bool) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	db, err := sql.Open("sqlite", path+"?_busy_timeout=5000")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	_, err = db.Exec(`CREATE TABLE characters (
		id TEXT PRIMARY KEY, name TEXT, kind TEXT, gender TEXT, age TEXT, tags TEXT, portrait_url TEXT,
		reference_images TEXT, gallery_images TEXT, reference_scores TEXT,
		role_type TEXT, personality TEXT, background TEXT, appearance TEXT, figure TEXT, motivation TEXT,
		arc TEXT, status TEXT, notes TEXT, dialogue_samples TEXT,
		chat_enabled INTEGER, dims TEXT, voice_guide TEXT, behavior_rules TEXT, emotion_logic TEXT, hidden_persona TEXT,
		tts_voice_id TEXT, tts_desc TEXT, tts_line TEXT,
		assistant_id TEXT, hidden INTEGER, created_at TEXT, updated_at TEXT)`)
	if err != nil {
		t.Fatal(err)
	}
	for i, isNull := range nullRows {
		if isNull {
			// ALTER TABLE 补列后的老行：只有 id/name，其余列全是 NULL
			if _, err := db.Exec(`INSERT INTO characters (id, name) VALUES (?, ?)`, "null-row", "空字段角色"); err != nil {
				t.Fatal(err)
			}
			continue
		}
		if _, err := db.Exec(`INSERT INTO characters (id, name, kind, gender, tags, portrait_url, chat_enabled, hidden, updated_at)
			VALUES (?, ?, 'custom', '女', '["主角"]', 'portraits/a.png', 1, 0, '2026-12-13')`, "full-row", "齐全角色"); err != nil {
			t.Fatal(err)
		}
		_ = i
	}
}

func TestStoreIsReadOnly(t *testing.T) {
	dir := t.TempDir()
	missing := filepath.Join(dir, "not-yet.db")
	st := NewStore(missing)
	t.Cleanup(func() { _ = st.Close() })
	if !st.Available() {
		t.Fatal("未落位的库也应给出可查询的 Store（查询时报错）")
	}
	if _, _, err := st.List("", "", false, 10, 0); err == nil {
		t.Fatal("库文件不存在应报错")
	}
	// 此前是按读写打开的：库不在时会凭空建出一个空库文件
	if _, err := os.Stat(missing); !os.IsNotExist(err) {
		t.Fatalf("只读打开不应建库文件: %v", err)
	}

	path := filepath.Join(dir, "characterlib.db")
	makeCharlib(t, path, []bool{false})
	store := NewStore(path)
	t.Cleanup(func() { _ = store.Close() })
	items, total, err := store.List("", "", false, 10, 0)
	if err != nil || total != 1 || len(items) != 1 {
		t.Fatalf("List: total=%d items=%d err=%v", total, len(items), err)
	}
	if _, err := store.db.Exec(`DELETE FROM characters`); err == nil {
		t.Fatal("只读打开的库不应可写")
	}
}

func TestStoreToleratesNullColumns(t *testing.T) {
	path := filepath.Join(t.TempDir(), "characterlib.db")
	makeCharlib(t, path, []bool{false, true})
	store := NewStore(path)
	t.Cleanup(func() { _ = store.Close() })

	items, total, err := store.List("", "", false, 10, 0)
	if err != nil {
		t.Fatalf("清单里有一行 NULL 列不应整页报错: %v", err)
	}
	if total != 2 || len(items) != 2 {
		t.Fatalf("应两行，得 total=%d items=%d", total, len(items))
	}
	c, err := store.Get("null-row")
	if err != nil || c == nil {
		t.Fatalf("Get NULL 列的行: err=%v", err)
	}
	if c.Name != "空字段角色" || c.Gender != "" || c.Tags != nil || c.ChatEnabled || c.Hidden {
		t.Fatalf("NULL 列应读成零值: %+v", c)
	}
	full, err := store.Get("full-row")
	if err != nil || full == nil || full.Gender != "女" || len(full.Tags) != 1 || full.PortraitURL != "portraits/a.png" {
		t.Fatalf("正常行应原样读出: err=%v %+v", err, full)
	}
	if byName, err := store.FindByName("空字段角色"); err != nil || byName == nil {
		t.Fatalf("FindByName NULL 列的行: err=%v", err)
	}
}
