package mnemo

// legacy.go — 旧记忆库导入器（一次性迁移，只读旧库）。
//
// 旧体系把办公记忆存在 Hephaestus.db 的 facts 表里，按「谁写的」（工作区路径
// slug 桶）分桶。用户拍板只把在用的那批搬进新体系（2026-11-28）：
//
//	在用 = 未归档、未失效、且没衰减（旧生命周期口径：最近一次活动距今 ≤60 天；
//	        固化条恒在用）
//
// 桶 → 工作区的解析顺序：用户确认过的搬迁表 → 已知工作区清单精确对桶 →
// 由桶键逆推路径且目录还在 → 都对不上就落「待认领」，报告里给同名末段的
// 候选供用户确认。旧 kind=procedural（常驻规则）导入为固化——固化条目取代
// 程序类；其余 kind 不保留。
//
// 纪律：旧库以只读方式打开，不建目录、不跑迁移；真导入前整库备份；DryRun
// 一个字节都不写。旧库文件原样留着，清理由用户另行确认。

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/gaea/fileutil"
)

// legacyStaleAfterDays 是旧体系「衰减」判定的闲置阈值（天）。
const legacyStaleAfterDays = 60

// ImportOptions 配置一次导入。
type ImportOptions struct {
	LegacyDB        string            // 旧库路径（Hephaestus.db）
	Board           string            // 目标板块；空 = office
	AsOf            time.Time         // 「在用」判定基准时刻；零值 = 现在
	KnownWorkspaces []string          // 已知工作区路径（当前 + 最近）
	WorkspaceAlias  map[string]string // 目录键 → 现工作区路径（用户确认过的搬迁）
	DryRun          bool              // 只出报告，不落盘
}

// ImportItem 是一条旧事实的去向。
type ImportItem struct {
	Bucket  string `json:"bucket"` // 旧库 facts.project
	Name    string `json:"name"`
	Title   string `json:"title"`
	To      Loc    `json:"to"`
	Pinned  bool   `json:"pinned,omitempty"`
	Mode    string `json:"mode,omitempty"`
	Skipped string `json:"skipped,omitempty"` // 非空 = 没导入的原因
}

// UnclaimedBucket 是一个对不回工作区的桶。
type UnclaimedBucket struct {
	Bucket  string   `json:"bucket"`
	Names   []string `json:"names"`
	Suggest []string `json:"suggest,omitempty"` // 同名末段的已知工作区，供用户确认
}

// ImportReport 是一次导入的报告。
type ImportReport struct {
	DryRun      bool              `json:"dryRun"`
	AsOf        time.Time         `json:"asOf"`
	Items       []ImportItem      `json:"items"`
	Unclaimed   []UnclaimedBucket `json:"unclaimed"`
	LegacyTotal int               `json:"legacyTotal"` // 旧库 facts 全量
	Archived    int               `json:"archived"`    // 已归档，不导
	Decaying    int               `json:"decaying"`    // 衰减，不导
	Invalid     int               `json:"invalid"`     // 失效，不导
	Imported    int               `json:"imported"`
	Skipped     int               `json:"skipped"` // 目标已有同名
	Backup      string            `json:"backup,omitempty"`
}

// legacyFact 是旧库 facts 表的一行。
type legacyFact struct {
	project, name, title, description, typ, kind string
	tags                                         []string
	body                                         string
	created, updated, lastUsed, invalidAt        time.Time
	sourceSession                                string
	pinned                                       bool
	mode                                         string
}

// legacyInUse 报告一条旧事实在 asOf 时刻是否算在用（旧生命周期口径）。
func legacyInUse(f legacyFact, asOf time.Time) bool {
	if f.pinned {
		return true
	}
	last := f.updated
	if !f.lastUsed.IsZero() {
		last = f.lastUsed
	}
	if last.IsZero() || asOf.Before(last) {
		return true // 没有活动时间戳：按「无衰减证据」处理
	}
	return asOf.Sub(last) <= time.Duration(legacyStaleAfterDays)*24*time.Hour
}

// readLegacyFacts 以只读方式读出旧库全部未归档事实，连同归档数与全量数。
func readLegacyFacts(dbPath string) ([]legacyFact, int, int, error) {
	abs, err := filepath.Abs(dbPath)
	if err != nil {
		return nil, 0, 0, err
	}
	if _, err := os.Stat(abs); err != nil {
		return nil, 0, 0, fmt.Errorf("旧库不可读: %w", err)
	}
	db, err := sql.Open("sqlite", "file:"+filepath.ToSlash(abs)+"?mode=ro")
	if err != nil {
		return nil, 0, 0, err
	}
	defer func() { _ = db.Close() }()
	db.SetMaxOpenConns(1)
	rows, err := db.Query(`SELECT project, name, title, description, type, kind, tags, body,
  COALESCE(created_at,''), COALESCE(updated_at,''), COALESCE(last_used_at,''),
  COALESCE(source_session,''), COALESCE(pinned,0), COALESCE(invalid_at,''), COALESCE(mode_id,'')
FROM facts WHERE archived=0 ORDER BY project, name`)
	if err != nil {
		return nil, 0, 0, fmt.Errorf("读旧库 facts 失败: %w", err)
	}
	defer func() { _ = rows.Close() }()
	var out []legacyFact
	for rows.Next() {
		var f legacyFact
		var created, updated, lastUsed, invalidAt, tags string
		var pinned int
		if err := rows.Scan(&f.project, &f.name, &f.title, &f.description, &f.typ, &f.kind, &tags, &f.body,
			&created, &updated, &lastUsed, &f.sourceSession, &pinned, &invalidAt, &f.mode); err != nil {
			return nil, 0, 0, err
		}
		f.created, f.updated, f.lastUsed, f.invalidAt = parseTime(created), parseTime(updated), parseTime(lastUsed), parseTime(invalidAt)
		f.pinned = pinned != 0
		f.tags = parseLegacyTags(tags)
		f.mode = NormalizeMode(f.mode)
		out = append(out, f)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, 0, err
	}
	var archived, total int
	_ = db.QueryRow(`SELECT COUNT(*) FROM facts WHERE archived=1`).Scan(&archived)
	_ = db.QueryRow(`SELECT COUNT(*) FROM facts`).Scan(&total)
	return out, archived, total, nil
}

// parseLegacyTags 解析旧库的 tags 列（JSON 数组或逗号分隔）。
func parseLegacyTags(raw string) []string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil
	}
	if strings.HasPrefix(raw, "[") {
		var list []string
		if json.Unmarshal([]byte(raw), &list) == nil {
			return list
		}
	}
	return strings.Split(raw, ",")
}

// resolveLegacyBucket 把旧库的桶键对回工作区，返回新体系的目录键与工作区路径
// （落待认领时路径为空）。
func (s *Store) resolveLegacyBucket(board, bucket string, known, alias map[string]string) (string, string) {
	if p, ok := alias[bucket]; ok && strings.TrimSpace(p) != "" {
		p = absOf(p)
		return s.workspaceKey(board, p), p
	}
	if p, ok := known[bucket]; ok {
		p = absOf(p)
		return s.workspaceKey(board, p), p
	}
	if p, ok := UnslugWorkspace(bucket); ok {
		if st, err := os.Stat(p); err == nil && st.IsDir() {
			return s.workspaceKey(board, p), absOf(p)
		}
	}
	return DirUnclaimed, ""
}

// ImportLegacy 把旧库在用的记忆导入本板块。先跑 DryRun 看报告，用户确认后再
// 真导。
func (s *Store) ImportLegacy(ctx context.Context, opts ImportOptions) (ImportReport, error) {
	board := strings.TrimSpace(opts.Board)
	if board == "" {
		board = BoardOffice
	}
	board, err := NormalizeBoard(board)
	if err != nil {
		return ImportReport{}, err
	}
	asOf := opts.AsOf
	if asOf.IsZero() {
		asOf = s.now()
	}
	facts, archived, total, err := readLegacyFacts(opts.LegacyDB)
	if err != nil {
		return ImportReport{}, err
	}
	known := make(map[string]string, len(opts.KnownWorkspaces))
	for _, p := range opts.KnownWorkspaces {
		if strings.TrimSpace(p) != "" {
			known[WorkspaceKey(p)] = p
		}
	}
	rep := ImportReport{DryRun: opts.DryRun, AsOf: asOf, LegacyTotal: total, Archived: archived}
	var kept []legacyFact
	resolved := map[string]string{} // 旧桶 → 现工作区路径（认领时写元数据用）
	locPath := map[Loc]string{}     // 目标归属目录 → 工作区路径
	for _, f := range facts {
		switch {
		case !f.invalidAt.IsZero():
			rep.Invalid++
			continue
		case !legacyInUse(f, asOf):
			rep.Decaying++
			continue
		}
		key, path := s.resolveLegacyBucket(board, f.project, known, opts.WorkspaceAlias)
		resolved[f.project] = path
		locPath[Loc{Board: board, Dir: key}] = path
		item := ImportItem{
			Bucket: f.project, Name: f.name, Title: f.title,
			To:     Loc{Board: board, Dir: key},
			Pinned: f.pinned || strings.EqualFold(f.kind, "procedural"),
			Mode:   f.mode,
		}
		rep.Items = append(rep.Items, item)
		kept = append(kept, f)
	}
	rep.Unclaimed = unclaimedBuckets(rep.Items, known)
	if opts.DryRun {
		return rep, nil
	}

	backup, err := backupLegacy(opts.LegacyDB)
	if err != nil {
		return rep, err
	}
	rep.Backup = backup
	unclaimed := Loc{Board: board, Dir: DirUnclaimed}
	touched := map[Loc]bool{}
	for i := range rep.Items {
		item := &rep.Items[i]
		l := item.To
		// 上一轮落进了待认领、这一轮用户给了搬迁表：直接认领过去，不另写一份。
		if l.Dir != DirUnclaimed {
			if prev, err := s.Get(unclaimed, item.Name); err == nil && prev.Origin == OriginImported {
				if err := s.Move(unclaimed, l, []string{item.Name}, resolved[item.Bucket]); err == nil {
					rep.Imported++
					continue
				}
			}
		}
		reason, err := s.writeLegacy(ctx, l, kept[i], asOf)
		if err != nil {
			return rep, err
		}
		if reason != "" {
			item.Skipped = reason
			rep.Skipped++
			continue
		}
		touched[l] = true
		rep.Imported++
	}
	for l := range touched {
		if err := s.ensureWorkspace(l, workspaceMeta{path: locPath[l]}); err != nil {
			slog.Warn("mnemo: 补工作区元数据失败", "loc", l.String(), "error", err)
		}
		if err := s.writeIndexMD(l); err != nil {
			slog.Warn("mnemo: 写索引镜像失败", "loc", l.String(), "error", err)
		}
	}
	if _, err := s.Sync(ctx, Filter{Board: board}); err != nil {
		slog.Warn("mnemo: 导入后对齐索引失败", "error", err)
	}
	return rep, nil
}

// unclaimedBuckets 汇总落到待认领的条目，并按末段同名给出候选工作区。
func unclaimedBuckets(items []ImportItem, known map[string]string) []UnclaimedBucket {
	byBucket := map[string]*UnclaimedBucket{}
	var order []string
	for _, it := range items {
		if it.To.Dir != DirUnclaimed {
			continue
		}
		b := byBucket[it.Bucket]
		if b == nil {
			b = &UnclaimedBucket{Bucket: it.Bucket}
			byBucket[it.Bucket] = b
			order = append(order, it.Bucket)
		}
		b.Names = append(b.Names, it.Name)
	}
	sort.Strings(order)
	out := make([]UnclaimedBucket, 0, len(order))
	for _, bucket := range order {
		b := byBucket[bucket]
		if p, ok := UnslugWorkspace(bucket); ok {
			base := strings.ToLower(workspaceName(p))
			var seen []string
			for _, kp := range known {
				if strings.EqualFold(strings.ToLower(workspaceName(kp)), base) && !containsString(seen, kp) {
					seen = append(seen, kp)
				}
			}
			sort.Strings(seen)
			b.Suggest = seen
		}
		out = append(out, *b)
	}
	return out
}

// writeLegacy 把一条旧事实写成新体系的条目文件（保留原始时间，来路 = imported）。
// 目标已有同名条目时跳过并返回原因——重跑不会覆盖用户导入后改过的条目。
func (s *Store) writeLegacy(ctx context.Context, l Loc, f legacyFact, asOf time.Time) (string, error) {
	name := NormalizeName(f.name)
	if name == "" {
		name = deriveName(f.title, f.description, f.body)
	}
	e := Entry{
		Name:    name,
		Title:   oneLine(f.title),
		Summary: oneLine(f.description),
		Body:    strings.Trim(strings.ReplaceAll(f.body, "\r\n", "\n"), "\n"),
		Type:    NormalizeType(f.typ),
		Mode:    f.mode,
		Pinned:  f.pinned || strings.EqualFold(f.kind, "procedural"),
		Tags:    cleanTags(f.tags),
		Origin:  OriginImported,
		Session: oneLine(f.sourceSession),
		Created: f.created,
		Updated: f.updated,
	}
	if e.Title == "" {
		e.Title = name
	}
	if e.Created.IsZero() {
		e.Created = asOf
	}
	if e.Updated.IsZero() {
		e.Updated = e.Created
	}
	if strings.TrimSpace(e.Body) == "" && e.Summary == "" {
		return "空条目（没有正文也没有摘要）", nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	taken, err := s.nameTaken(l, name, nil)
	if err != nil {
		return "", err
	}
	if taken != nil {
		return "目标已有同名：" + taken.String(), nil
	}
	sanitizeEntry(&e)
	e.Loc = l
	data := renderEntryFile(&e)
	target := s.path(l, name)
	if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
		return "", err
	}
	if err := fileutil.AtomicWrite(target, data, 0o644); err != nil {
		return "", err
	}
	return "", nil
}

// backupLegacy 在真导入前把旧库整库拷一份（已有 pre-mnemo 备份就不重复拷）。
func backupLegacy(dbPath string) (string, error) {
	abs, err := filepath.Abs(dbPath)
	if err != nil {
		return "", err
	}
	if matches, _ := filepath.Glob(abs + ".bak-*-pre-mnemo"); len(matches) > 0 {
		return matches[0], nil
	}
	dst := abs + ".bak-" + time.Now().Format("20060102-150405") + "-pre-mnemo"
	for _, suffix := range []string{"", "-wal", "-shm"} {
		if err := copyFile(abs+suffix, dst+suffix); err != nil {
			return "", err
		}
	}
	return dst, nil
}

// copyFile 拷一个文件；源不存在就跳过。
func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	defer func() { _ = in.Close() }()
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		_ = out.Close()
		return err
	}
	return out.Close()
}
