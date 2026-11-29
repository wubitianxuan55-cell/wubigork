package mnemo

// index.go — 派生索引 <记忆根>\_index\index.db。
//
// 它不是真源：条目正文与归属全在文件里。这里只放「从文件算出来、删了能重算」
// 的东西：
//
//	entries  文件指纹（sha256）、向量化文本的 hash、二元组 token 串、向量 BLOB
//	fts      FTS5 全文表（行对齐 entries.rowid），稀疏臂用它 + 内置 bm25
//	usage    使用计数（次数、最近使用）——引用一次记一次，不写回文件
//
// 删掉整个 _index 目录，条目照常读；Sync / Rebuild 会把它重建出来。唯一会
// 丢的是使用计数，所以 Rebuild 只清 entries 与 fts、保留 usage。
//
// 向量是 float32 小端 BLOB；每行记算出它的向量模型名，换了模型旧行自然判成
// 过期重算（不同模型的向量不可比）。

import (
	"crypto/sha256"
	"database/sql"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	_ "modernc.org/sqlite" // 纯 Go SQLite 驱动（与 Hephaestus.db 同驱动，带 FTS5）

	"github.com/gaea/gaea/internal/gaea/retrieval"
)

const indexSchema = `
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS entries(
  board     TEXT NOT NULL,
  ws        TEXT NOT NULL,
  name      TEXT NOT NULL,
  fp        TEXT NOT NULL,
  text_hash TEXT NOT NULL,
  toks      TEXT NOT NULL,
  model     TEXT NOT NULL DEFAULT '',
  vec       BLOB,
  PRIMARY KEY(board, ws, name)
);
CREATE VIRTUAL TABLE IF NOT EXISTS fts USING fts5(
  toks, board UNINDEXED, ws UNINDEXED, name UNINDEXED, tokenize='unicode61'
);
CREATE TABLE IF NOT EXISTS usage(
  board      TEXT NOT NULL,
  ws         TEXT NOT NULL,
  name       TEXT NOT NULL,
  use_count  INTEGER NOT NULL DEFAULT 0,
  last_used  TEXT NOT NULL DEFAULT '',
  PRIMARY KEY(board, ws, name)
);
`

// index 是打开的索引库。写操作由 mu 串行化。
type index struct {
	db *sql.DB
	mu sync.Mutex
}

// ix 惰性打开索引库。打不开或库损坏时把坏文件挪到一旁重建——它是派生物，
// 不值得为它报错。
func (s *Store) ix() (*index, error) {
	s.idxMu.Lock()
	defer s.idxMu.Unlock()
	if s.idx != nil {
		return s.idx, nil
	}
	if err := os.MkdirAll(filepath.Join(s.root, DirIndex), 0o755); err != nil {
		return nil, err
	}
	path := filepath.Join(s.root, DirIndex, FileIndexDB)
	db, err := openIndex(path)
	if err != nil {
		if db != nil {
			_ = db.Close()
		}
		_ = os.Rename(path, path+".corrupt-"+time.Now().UTC().Format("20060102T150405"))
		db, err = openIndex(path)
		if err != nil {
			return nil, err
		}
		slog.Warn("mnemo: 索引库损坏，已挪开重建", "path", path)
	}
	s.idx = &index{db: db}
	return s.idx, nil
}

func openIndex(path string) (*sql.DB, error) {
	dsn := filepath.ToSlash(path) + "?_journal_mode=WAL&_synchronous=NORMAL&_busy_timeout=5000"
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if _, err := db.Exec(indexSchema); err != nil {
		return db, fmt.Errorf("打开索引库: %w", err)
	}
	if _, err := db.Exec(`INSERT OR IGNORE INTO meta(key, value) VALUES('schema_version', '1')`); err != nil {
		return db, fmt.Errorf("写入索引版本: %w", err)
	}
	return db, nil
}

// close 关闭索引库。
func (ix *index) close() error { return ix.db.Close() }

// LocName 是归属目录 + 名称。
type LocName struct {
	Board, Dir, Name string
}

// keyOf 是归属目录 + 名称的索引键。
func keyOf(l Loc, name string) LocName { return LocName{Board: l.Board, Dir: l.Dir, Name: name} }

// idxRow 是一条条目在索引里的行。
type idxRow struct {
	fp       string // 文件内容 sha256
	textHash string // 向量化文本的 sha256
	toks     string // 二元组 token 串（FTS 原文）
	model    string // 向量模型名
	vec      []float32
}

// hashBytes 返回内容的 sha256 十六进制。
func hashBytes(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

// maxEmbedRunes 是单条向量化文本的 rune 上限（防超长正文拖慢本地 embedding）。
const maxEmbedRunes = 2000

// embedText 是向量化与精排用的文本（标题 + 摘要 + 正文 + 标签），折成单行并截到上限。
func embedText(e *Entry) string {
	t := strings.Join(strings.Fields(e.text()), " ")
	if r := []rune(t); len(r) > maxEmbedRunes {
		t = string(r[:maxEmbedRunes])
	}
	return t
}

// placeholders 生成 n 个 `?,?` 形态的占位符串。
func placeholders(n int) string {
	return strings.TrimSuffix(strings.Repeat("?,", n), ",")
}

// upsert 写入（或覆盖）一行，并同步 FTS 行。
func (ix *index) upsert(l Loc, name string, r idxRow) error {
	ix.mu.Lock()
	defer ix.mu.Unlock()
	_, err := ix.db.Exec(`INSERT INTO entries(board, ws, name, fp, text_hash, toks, model, vec) VALUES(?,?,?,?,?,?,?,?)
ON CONFLICT(board, ws, name) DO UPDATE SET fp=excluded.fp, text_hash=excluded.text_hash,
  toks=excluded.toks, model=excluded.model, vec=excluded.vec`,
		l.Board, l.Dir, name, r.fp, r.textHash, r.toks, r.model, encodeVec(r.vec))
	if err != nil {
		return err
	}
	return ix.syncFTS(l, name, r.toks)
}

// rowidOf 返回一行的 rowid；没有返回 false。
func (ix *index) rowidOf(l Loc, name string) (int64, bool, error) {
	var rowid int64
	err := ix.db.QueryRow(`SELECT rowid FROM entries WHERE board=? AND ws=? AND name=?`, l.Board, l.Dir, name).Scan(&rowid)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, err
	}
	return rowid, true, nil
}

// syncFTS 让 FTS 行与 entries 行对齐（同一 rowid，先删后插）。调用方持 mu。
func (ix *index) syncFTS(l Loc, name, toks string) error {
	rowid, ok, err := ix.rowidOf(l, name)
	if err != nil || !ok {
		return err
	}
	if _, err := ix.db.Exec(`DELETE FROM fts WHERE rowid=?`, rowid); err != nil {
		return err
	}
	_, err = ix.db.Exec(`INSERT INTO fts(rowid, toks, board, ws, name) VALUES(?,?,?,?,?)`,
		rowid, toks, l.Board, l.Dir, name)
	return err
}

// deleteRow 删掉一行的 entries 与 FTS（使用计数留着）。调用方持 mu。
func (ix *index) deleteRow(l Loc, name string) error {
	rowid, ok, err := ix.rowidOf(l, name)
	if err != nil || !ok {
		return err
	}
	if _, err := ix.db.Exec(`DELETE FROM fts WHERE rowid=?`, rowid); err != nil {
		return err
	}
	_, err = ix.db.Exec(`DELETE FROM entries WHERE rowid=?`, rowid)
	return err
}

// removeRow 只删索引行与 FTS 行（使用计数留着）。
func (ix *index) removeRow(l Loc, name string) error {
	ix.mu.Lock()
	defer ix.mu.Unlock()
	return ix.deleteRow(l, name)
}

// renameRow 把一行的名称改掉：向量、指纹与使用计数都留给新名称。没有这一行
// 时什么都不做——下次 Sync 会补。
func (ix *index) renameRow(l Loc, oldName, newName string) error {
	ix.mu.Lock()
	defer ix.mu.Unlock()
	rowid, ok, err := ix.rowidOf(l, oldName)
	if err != nil || !ok {
		return err
	}
	if _, err := ix.db.Exec(`UPDATE entries SET name=? WHERE rowid=?`, newName, rowid); err != nil {
		return err
	}
	if _, err := ix.db.Exec(`UPDATE fts SET name=? WHERE rowid=?`, newName, rowid); err != nil {
		return err
	}
	_, err = ix.db.Exec(`UPDATE usage SET name=? WHERE board=? AND ws=? AND name=?`, newName, l.Board, l.Dir, oldName)
	return err
}

// counts 统计索引里的条目数与带向量的条目数（全库）。
func (ix *index) counts() (indexed, vectorized int) {
	_ = ix.db.QueryRow(`SELECT COUNT(*), COALESCE(SUM(CASE WHEN length(vec) > 0 THEN 1 ELSE 0 END), 0) FROM entries`).
		Scan(&indexed, &vectorized)
	return indexed, vectorized
}

// remove 彻底删掉一行：entries、FTS 与使用计数。
func (ix *index) remove(l Loc, name string) error {
	ix.mu.Lock()
	defer ix.mu.Unlock()
	if err := ix.deleteRow(l, name); err != nil {
		return err
	}
	_, err := ix.db.Exec(`DELETE FROM usage WHERE board=? AND ws=? AND name=?`, l.Board, l.Dir, name)
	return err
}

// moveRow 把一行换到另一个归属目录（向量随行带走，不必重算）。没有索引行
// 时什么都不做——下次 Sync 会补。
func (ix *index) moveRow(from, to Loc, name string) error {
	ix.mu.Lock()
	defer ix.mu.Unlock()
	rowid, ok, err := ix.rowidOf(from, name)
	if err != nil || !ok {
		return err
	}
	var r idxRow
	var vec []byte
	err = ix.db.QueryRow(`SELECT fp, text_hash, toks, model, vec FROM entries WHERE rowid=?`, rowid).
		Scan(&r.fp, &r.textHash, &r.toks, &r.model, &vec)
	if err != nil {
		return err
	}
	r.vec = decodeVec(vec)
	if err := ix.deleteRow(from, name); err != nil {
		return err
	}
	if _, err := ix.db.Exec(`INSERT INTO entries(board, ws, name, fp, text_hash, toks, model, vec) VALUES(?,?,?,?,?,?,?,?)`,
		to.Board, to.Dir, name, r.fp, r.textHash, r.toks, r.model, vec); err != nil {
		return err
	}
	if _, err := ix.db.Exec(`UPDATE usage SET ws=? WHERE board=? AND ws=? AND name=?`,
		to.Dir, from.Board, from.Dir, name); err != nil {
		return err
	}
	return ix.syncFTS(to, name, r.toks)
}

// vectors 读出一个归属目录里全部条目的向量，键是名称。
func (ix *index) vectors(l Loc) (map[string][]float32, error) {
	rows, err := ix.db.Query(`SELECT name, vec FROM entries WHERE board=? AND ws=?`, l.Board, l.Dir)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	out := map[string][]float32{}
	for rows.Next() {
		var name string
		var vec []byte
		if err := rows.Scan(&name, &vec); err != nil {
			return nil, err
		}
		if v := decodeVec(vec); len(v) > 0 {
			out[name] = v
		}
	}
	return out, rows.Err()
}

// get 读出一行；没有返回 false。
func (ix *index) get(l Loc, name string) (idxRow, bool, error) {
	var r idxRow
	var vec []byte
	err := ix.db.QueryRow(`SELECT fp, text_hash, toks, model, vec FROM entries WHERE board=? AND ws=? AND name=?`,
		l.Board, l.Dir, name).Scan(&r.fp, &r.textHash, &r.toks, &r.model, &vec)
	if errors.Is(err, sql.ErrNoRows) {
		return idxRow{}, false, nil
	}
	if err != nil {
		return idxRow{}, false, err
	}
	r.vec = decodeVec(vec)
	return r, true, nil
}

// sparseHit 是稀疏臂的一个命中。
type sparseHit struct {
	ws   string
	name string
}

// sparse 跑稀疏臂：一个板块内、指定归属目录里的条目，按内置 bm25 升序（越靠前
// 越相关）取前 limit 条。token 只含汉字、字母、数字，直接拼 OR 表达式。
func (ix *index) sparse(board string, dirs []string, tokens []string, limit int) ([]sparseHit, error) {
	if len(tokens) == 0 || len(dirs) == 0 || limit <= 0 {
		return nil, nil
	}
	q := `SELECT fts.ws, fts.name FROM fts WHERE fts.toks MATCH ? AND fts.board = ? AND fts.ws IN (` +
		placeholders(len(dirs)) + `) ORDER BY rank LIMIT ?`
	args := make([]any, 0, len(dirs)+3)
	args = append(args, strings.Join(tokens, " OR "), board)
	for _, d := range dirs {
		args = append(args, d)
	}
	args = append(args, limit)
	rows, err := ix.db.Query(q, args...)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	var out []sparseHit
	for rows.Next() {
		var h sparseHit
		if err := rows.Scan(&h.ws, &h.name); err != nil {
			return nil, err
		}
		out = append(out, h)
	}
	return out, rows.Err()
}

// touch 记一次使用：次数加一、刷新最近使用时间。
func (ix *index) touch(l Loc, names []string, now time.Time) error {
	if len(names) == 0 {
		return nil
	}
	ix.mu.Lock()
	defer ix.mu.Unlock()
	tx, err := ix.db.Begin()
	if err != nil {
		return err
	}
	for _, name := range names {
		if _, err := tx.Exec(`INSERT INTO usage(board, ws, name, use_count, last_used) VALUES(?,?,?,1,?)
ON CONFLICT(board, ws, name) DO UPDATE SET use_count = use_count + 1, last_used = excluded.last_used`,
			l.Board, l.Dir, name, fmtTime(now)); err != nil {
			_ = tx.Rollback()
			return err
		}
	}
	return tx.Commit()
}

// Usage 是一个条目的使用痕迹。
type Usage struct {
	UseCount int
	LastUsed time.Time
}

// usage 读出全部使用痕迹，键是归属 + 名称。
func (ix *index) usage() (map[LocName]Usage, error) {
	rows, err := ix.db.Query(`SELECT board, ws, name, use_count, last_used FROM usage WHERE use_count > 0`)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	out := map[LocName]Usage{}
	for rows.Next() {
		var l LocName
		var u Usage
		var last string
		if err := rows.Scan(&l.Board, &l.Dir, &l.Name, &u.UseCount, &last); err != nil {
			return nil, err
		}
		u.LastUsed = parseTime(last)
		out[l] = u
	}
	return out, rows.Err()
}

// rows 读出一个板块这些归属目录里现有的索引行，供 Sync 比对。
func (ix *index) rows(board string, dirs []string) (map[LocName]idxRow, error) {
	out := map[LocName]idxRow{}
	if len(dirs) == 0 {
		return out, nil
	}
	q := `SELECT board, ws, name, fp, text_hash, toks, model, vec FROM entries WHERE board=? AND ws IN (` +
		placeholders(len(dirs)) + `)`
	args := make([]any, 0, len(dirs)+1)
	args = append(args, board)
	for _, d := range dirs {
		args = append(args, d)
	}
	rs, err := ix.db.Query(q, args...)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rs.Close() }()
	for rs.Next() {
		var l LocName
		var r idxRow
		var vec []byte
		if err := rs.Scan(&l.Board, &l.Dir, &l.Name, &r.fp, &r.textHash, &r.toks, &r.model, &vec); err != nil {
			return nil, err
		}
		r.vec = decodeVec(vec)
		out[l] = r
	}
	return out, rs.Err()
}

// clearAll 清空全部索引行（保留使用计数）。
func (ix *index) clearAll() error {
	ix.mu.Lock()
	defer ix.mu.Unlock()
	if _, err := ix.db.Exec(`DELETE FROM fts`); err != nil {
		return err
	}
	_, err := ix.db.Exec(`DELETE FROM entries`)
	return err
}

// encodeVec / decodeVec 是 float32 小端 BLOB 的编解码。
func encodeVec(v []float32) []byte {
	if len(v) == 0 {
		return nil
	}
	buf := make([]byte, 4*len(v))
	for i, x := range v {
		binary.LittleEndian.PutUint32(buf[4*i:], math.Float32bits(x))
	}
	return buf
}

func decodeVec(b []byte) []float32 {
	if len(b) == 0 || len(b)%4 != 0 {
		return nil
	}
	out := make([]float32, len(b)/4)
	for i := range out {
		out[i] = math.Float32frombits(binary.LittleEndian.Uint32(b[4*i:]))
	}
	return out
}

// cosine 复用 retrieval.Cosine（维度不一致返回 0）。
func cosine(a, b []float32) float64 { return retrieval.Cosine(a, b) }
