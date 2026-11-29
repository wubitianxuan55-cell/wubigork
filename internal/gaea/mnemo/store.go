package mnemo

// store.go — 读写入口。
//
// 文件是真源：每次读都从文件来，索引只补使用痕迹与向量。写路径单点收口在
// Save / mutate / Move / Purge 四个函数，都做同一套收尾：重写该目录的
// MEMORY.md 镜像 + 更新这一条的索引行。写操作由 Store.mu 串行化。

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/gaea/gaea/internal/gaea/fileutil"
	"github.com/gaea/gaea/internal/gaea/retrieval"
)

// ErrEmpty 是条目既没有正文也没有摘要。
var ErrEmpty = errors.New("记忆内容为空（正文与摘要至少给一个）")

// maxHistoryVersions 是每条记忆保留的旧版本数上限。
const maxHistoryVersions = 20

// Options 配置一个记忆库。
type Options struct {
	Root        string                      // 记忆根目录（必填）
	Embedder    retrieval.EmbeddingProvider // nil = 没有稠密臂
	EmbedModel  string                      // 向量模型名（换模型后旧向量自动判过期重算）
	Reranker    retrieval.RerankProvider    // nil = 没有精排
	RerankModel string                      // 精排模型名（只用于面板显示；不参与向量新旧判定）
	Params      SearchParams                // 零值字段取 DefaultParams
	Now         func() time.Time            // 供测试注入时钟（须并发安全）；nil = time.Now
}

// Store 是一个记忆根的读写句柄。打开不落盘；第一次写才建目录。
type Store struct {
	root  string
	opts  Options
	now   func() time.Time
	mu    sync.Mutex // 写互斥
	idxMu sync.Mutex
	idx   *index
}

// Open 打开记忆库。root 为空返回 ErrNoRoot。
func Open(opts Options) (*Store, error) {
	root := strings.TrimSpace(opts.Root)
	if root == "" {
		return nil, ErrNoRoot
	}
	if opts.Embedder == nil {
		opts.EmbedModel = ""
	}
	opts.Params = opts.Params.withDefaults()
	now := opts.Now
	if now == nil {
		now = time.Now
	}
	return &Store{root: absOf(root), opts: opts, now: now}, nil
}

// Root 返回记忆根目录。
func (s *Store) Root() string { return s.root }

// Close 关闭索引库。
func (s *Store) Close() error {
	s.idxMu.Lock()
	defer s.idxMu.Unlock()
	if s.idx == nil {
		return nil
	}
	err := s.idx.close()
	s.idx = nil
	return err
}

// ── 读 ────────────────────────────────────────────────────────────────

// filterLocs 把取数范围落成归属目录清单：板块级恒在最前（目录不存在 = 空），
// 其后是该板块现有的全部归属目录。
func (s *Store) filterLocs(f Filter) ([]Loc, error) {
	boards := Boards()
	if strings.TrimSpace(f.Board) != "" {
		b, err := NormalizeBoard(f.Board)
		if err != nil {
			return nil, err
		}
		boards = []string{b}
	}
	var out []Loc
	for _, b := range boards {
		if len(f.Dirs) > 0 {
			for _, d := range f.Dirs {
				l, err := Loc{Board: b, Dir: d}.validate()
				if err != nil {
					return nil, err
				}
				out = append(out, l)
			}
			continue
		}
		out = append(out, Loc{Board: b})
		dirs, err := s.existingDirs(b)
		if err != nil {
			return nil, err
		}
		for _, d := range dirs {
			out = append(out, Loc{Board: b, Dir: d})
		}
	}
	return out, nil
}

// existingDirs 列出板块目录下现有的归属目录键（待认领与工作区），按名排序。
func (s *Store) existingDirs(board string) ([]string, error) {
	entries, err := os.ReadDir(s.boardDir(board))
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var out []string
	for _, de := range entries {
		name := de.Name()
		if !de.IsDir() || name == DirBoard || strings.HasPrefix(name, ".") {
			continue
		}
		if name != DirUnclaimed && !safeDirKey(name) {
			continue
		}
		out = append(out, name)
	}
	sort.Strings(out)
	return out, nil
}

// readScopeDir 读出一个归属目录里的全部条目，按名称排序。认不出的文件（不是
// .md、以 `_` 或 `.` 起头、名称不合法）与读不动的文件都跳过。
func readScopeDir(dir string, l Loc) ([]Entry, error) {
	des, err := os.ReadDir(dir)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var names []string
	for _, de := range des {
		if de.IsDir() {
			continue
		}
		name := de.Name()
		if !strings.HasSuffix(name, ".md") {
			continue
		}
		stem := strings.ToLower(strings.TrimSuffix(name, ".md"))
		if ValidName(stem) {
			names = append(names, stem)
		}
	}
	sort.Strings(names)
	out := make([]Entry, 0, len(names))
	for _, name := range names {
		e, _, ok, err := readEntryFile(filepath.Join(dir, name+".md"), name)
		if err != nil {
			slog.Warn("mnemo: 条目文件读不动，已跳过", "path", filepath.Join(dir, name+".md"), "error", err)
			continue
		}
		if ok {
			e.Loc = l
			out = append(out, e)
		}
	}
	return out, nil
}

// readEntryFile 读一个条目文件，带回原始字节（留旧版本用）。
func readEntryFile(path, name string) (Entry, []byte, bool, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return Entry{}, nil, false, nil
	}
	if err != nil {
		return Entry{}, nil, false, err
	}
	e := parseEntry(data, name)
	e.fp = hashBytes(data)
	return e, data, true, nil
}

// read 读一条记忆；没有返回 ok=false。
func (s *Store) read(l Loc, name string) (Entry, []byte, bool, error) {
	e, data, ok, err := readEntryFile(s.path(l, name), name)
	e.Loc = l
	return e, data, ok, err
}

// Get 按归属与名称读一条记忆（任何状态都读得到）。
func (s *Store) Get(l Loc, name string) (Entry, error) {
	l, err := l.validate()
	if err != nil {
		return Entry{}, err
	}
	e, _, ok, err := s.read(l, normalizeRef(name))
	if err != nil {
		return Entry{}, err
	}
	if !ok {
		return Entry{}, ErrNotFound
	}
	out := []Entry{e}
	s.joinUsage(out)
	return out[0], nil
}

// normalizeRef 清洗一个引用键（引用对大小写不敏感）。
func normalizeRef(name string) string {
	return strings.ToLower(strings.TrimSpace(name))
}

// List 按取数范围列记忆，按板块、归属、名称排序。
func (s *Store) List(f Filter) ([]Entry, error) {
	locs, err := s.filterLocs(f)
	if err != nil {
		return nil, err
	}
	var out []Entry
	for _, l := range locs {
		es, err := readScopeDir(s.dir(l), l)
		if err != nil {
			return nil, err
		}
		for i := range es {
			if f.match(&es[i]) {
				out = append(out, es[i])
			}
		}
	}
	s.joinUsage(out)
	return out, nil
}

// joinUsage 给条目补上使用痕迹（索引打不开就留零值，不影响读）。
func (s *Store) joinUsage(entries []Entry) {
	if len(entries) == 0 {
		return
	}
	ix, err := s.ix()
	if err != nil {
		return
	}
	usage, err := ix.usage()
	if err != nil {
		return
	}
	for i := range entries {
		if u, ok := usage[keyOf(entries[i].Loc, entries[i].Name)]; ok {
			entries[i].UseCount = u.UseCount
			entries[i].LastUsed = u.LastUsed
		}
	}
}

// Workspace 是一个归属目录（板块级、待认领或某个工作区）及其规模。
type Workspace struct {
	Board string `json:"board"`
	Key   string `json:"key"` // "" = 板块级；DirUnclaimed = 待认领；其余 = 工作区键
	Path  string `json:"path,omitempty"`
	Name  string `json:"name"`
	Live  int    `json:"live"`  // 未归档未失效
	Total int    `json:"total"` // 含失效与归档
}

// Workspaces 列出一个板块的全部归属目录。
func (s *Store) Workspaces(board string) ([]Workspace, error) {
	board, err := NormalizeBoard(board)
	if err != nil {
		return nil, err
	}
	dirs, err := s.existingDirs(board)
	if err != nil {
		return nil, err
	}
	locs := append([]Loc{{Board: board}}, func() []Loc {
		out := make([]Loc, 0, len(dirs))
		for _, d := range dirs {
			out = append(out, Loc{Board: board, Dir: d})
		}
		return out
	}()...)
	out := make([]Workspace, 0, len(locs))
	for _, l := range locs {
		w := Workspace{Board: board, Key: l.Dir, Name: "全部工作区"}
		if l.Dir == DirUnclaimed {
			w.Name = "待认领"
		} else if l.Dir != "" {
			if m, ok := readWorkspaceMeta(s.dir(l)); ok {
				w.Path, w.Name = m.Path, m.Name
			} else if p, ok := UnslugWorkspace(l.Dir); ok {
				w.Path, w.Name = p, workspaceName(p)
			} else {
				w.Name = l.Dir
			}
		}
		es, err := readScopeDir(s.dir(l), l)
		if err != nil {
			return nil, err
		}
		w.Total = len(es)
		for i := range es {
			if es[i].Live() {
				w.Live++
			}
		}
		out = append(out, w)
	}
	return out, nil
}

// ── 写 ────────────────────────────────────────────────────────────────

// Save 写入一条记忆：新条目建文件；同名条目整体覆盖，内容变了才把旧版本留底
// 到 _history。落盘前脱敏；同一可见范围内撞名拒绝（*NameTakenError）。
// 传进来的条目不带失效与归档标记时，保存即复活（修订 = 作者重申这条事实）。
// 确认门在调用方：agent 经 remember 写入必须先过确认卡。
func (s *Store) Save(ctx context.Context, l Loc, e Entry) (Entry, error) {
	l, err := l.validate()
	if err != nil {
		return Entry{}, err
	}
	if l.Dir == DirUnclaimed {
		return Entry{}, ErrInvalidLoc // 待认领只经 Move 归位
	}
	e.Name = NormalizeName(e.Name)
	if e.Name == "" {
		e.Name = deriveName(e.Title, e.Summary, e.Body)
	}
	e.Title = oneLine(e.Title)
	e.Summary = oneLine(e.Summary)
	e.Body = strings.Trim(strings.ReplaceAll(e.Body, "\r\n", "\n"), "\n")
	if strings.TrimSpace(e.Body) == "" && e.Summary == "" {
		return Entry{}, ErrEmpty
	}
	e.Type = NormalizeType(e.Type)
	e.Mode = NormalizeMode(e.Mode)
	e.Origin = NormalizeOrigin(e.Origin)
	e.Tags = cleanTags(e.Tags)
	e.Session = oneLine(e.Session)
	e.SupersededBy = NormalizeName(e.SupersededBy)
	e.InvalidReason = oneLine(e.InvalidReason)
	e.extra = nil
	if n := sanitizeEntry(&e); n > 0 {
		slog.Info("mnemo: 落盘前脱敏", "name", e.Name, "loc", l.String(), "redacted", n)
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	taken, err := s.nameTaken(l, e.Name, map[Loc]bool{l: true})
	if err != nil {
		return Entry{}, err
	}
	if taken != nil {
		return Entry{}, &NameTakenError{Name: e.Name, At: *taken}
	}
	old, raw, hasOld, err := s.read(l, e.Name)
	if err != nil {
		return Entry{}, err
	}
	now := s.now()
	if hasOld {
		e.Created = old.Created
	} else if e.Created.IsZero() || e.Created.After(now) {
		e.Created = now
	}
	e.Loc = l
	if hasOld {
		probe := e
		probe.Updated = old.Updated
		if bytes.Equal(renderEntryFile(&probe), renderEntryFile(&old)) {
			return old, nil // 没有任何变化：不写、不刷时间、不留旧版
		}
		if contentChanged(&old, &e) {
			if _, err := s.keepVersion(l, e.Name, raw); err != nil {
				slog.Warn("mnemo: 留旧版本失败", "loc", l.String(), "name", e.Name, "error", err)
			}
		}
	}
	e.Updated = now
	data := renderEntryFile(&e)
	_, statErr := os.Stat(s.dir(l))
	freshDir := errors.Is(statErr, os.ErrNotExist)
	if err := fileutil.AtomicWrite(s.path(l, e.Name), data, 0o644); err != nil {
		return Entry{}, err
	}
	e.fp = hashBytes(data)
	if freshDir {
		// 第一次往这个归属目录写：顺手落 _workspace.json（路径由目录键逆推）。
		if err := s.ensureWorkspace(l, workspaceMeta{}); err != nil {
			slog.Warn("mnemo: 写工作区元数据失败", "loc", l.String(), "error", err)
		}
	}
	s.afterWrite(ctx, l, &e)
	return e, nil
}

// contentChanged 报告内容字段（标题 / 摘要 / 正文 / 标签 / 分类 / 模式）是否变了。
// 固化与失效归档是状态，不算内容变更，不留旧版本。
func contentChanged(old, cur *Entry) bool {
	return old.Title != cur.Title || old.Summary != cur.Summary || old.Body != cur.Body ||
		old.Type != cur.Type || old.Mode != cur.Mode || !equalStrings(old.Tags, cur.Tags)
}

func equalStrings(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

// keepVersion 把旧版本原文留底到 <归属目录>\_history\<名>\<时间>.md，并裁到
// 上限。同一秒已有版本时顺延编号。
func (s *Store) keepVersion(l Loc, name string, raw []byte) (string, error) {
	dir := s.historyDir(l, name)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	stamp := s.now().UTC().Format("20060102T150405")
	path := filepath.Join(dir, stamp+".md")
	for i := 2; ; i++ {
		if _, err := os.Stat(path); errors.Is(err, os.ErrNotExist) {
			break
		}
		path = filepath.Join(dir, fmt.Sprintf("%s-%d.md", stamp, i))
	}
	if err := fileutil.AtomicWrite(path, raw, 0o644); err != nil {
		return "", err
	}
	old, err := filepath.Glob(filepath.Join(dir, "*.md"))
	if err != nil || len(old) <= maxHistoryVersions {
		return path, nil
	}
	sort.Strings(old)
	for _, p := range old[:len(old)-maxHistoryVersions] {
		_ = os.Remove(p)
	}
	return path, nil
}

// Versions 列出一条记忆的旧版本，新的在前。
func (s *Store) Versions(l Loc, name string) ([]Entry, error) {
	l, err := l.validate()
	if err != nil {
		return nil, err
	}
	files, err := filepath.Glob(filepath.Join(s.historyDir(l, normalizeRef(name)), "*.md"))
	if err != nil {
		return nil, err
	}
	sort.Sort(sort.Reverse(sort.StringSlice(files)))
	out := make([]Entry, 0, len(files))
	for _, p := range files {
		e, _, ok, err := readEntryFile(p, normalizeRef(name))
		if err != nil || !ok {
			continue
		}
		e.Loc = l
		out = append(out, e)
	}
	return out, nil
}

// afterWrite 是写路径的统一收尾：重写该目录的 MEMORY.md 镜像 + 更新这一条的
// 索引行。失败只记日志——文件已经落盘，索引与镜像都是派生物。
func (s *Store) afterWrite(ctx context.Context, l Loc, e *Entry) {
	if err := s.writeIndexMD(l); err != nil {
		slog.Warn("mnemo: 写索引镜像失败", "loc", l.String(), "error", err)
	}
	if err := s.reindex(ctx, l, e); err != nil {
		slog.Warn("mnemo: 更新索引行失败", "loc", l.String(), "name", e.Name, "error", err)
	}
}

// nameTaken 报告把一条叫 name 的记忆放进 l 会不会产生歧义：l 自己的目录、以及
// l 的可见范围内的其他目录里，已有同名的另一条。skip 里的位置不算——那是正要
// 被覆盖或正在搬走的那一条。
//
// 可见范围：板块级条目在该板块全部工作区都可见，所以板块级要看每个工作区；
// 工作区级条目与板块级条目同时可见，所以要看板块级。不同工作区永不同时可见，
// 不算撞；待认领永不注入，也不算。
func (s *Store) nameTaken(l Loc, name string, skip map[Loc]bool) (*Loc, error) {
	var candidates []Loc
	if l.Dir == "" {
		dirs, err := s.existingDirs(l.Board)
		if err != nil {
			return nil, err
		}
		candidates = append(candidates, l)
		for _, d := range dirs {
			if d != DirUnclaimed {
				candidates = append(candidates, Loc{Board: l.Board, Dir: d})
			}
		}
	} else {
		candidates = []Loc{l, {Board: l.Board}}
	}
	for _, at := range candidates {
		if skip[at] {
			continue
		}
		_, _, ok, err := readEntryFile(filepath.Join(s.dir(at), name+".md"), name)
		if err != nil {
			return nil, err
		}
		if ok {
			return &at, nil
		}
	}
	return nil, nil
}

// mutate 是状态变更的读改写单点（归档 / 失效 / 固化）。fn 改动条目；没改动
// 就不写。
func (s *Store) mutate(l Loc, name string, fn func(e *Entry) error) error {
	l, err := l.validate()
	if err != nil {
		return err
	}
	name = normalizeRef(name)
	if !ValidName(name) {
		return ErrInvalidName
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	e, _, ok, err := s.read(l, name)
	if err != nil {
		return err
	}
	if !ok {
		return ErrNotFound
	}
	before := renderEntryFile(&e)
	if err := fn(&e); err != nil {
		return err
	}
	data := renderEntryFile(&e)
	if bytes.Equal(before, data) {
		return nil
	}
	if err := fileutil.AtomicWrite(s.path(l, name), data, 0o644); err != nil {
		return err
	}
	e.fp = hashBytes(data)
	s.afterWrite(context.Background(), l, &e)
	return nil
}

// Archive 把一条记忆放进回收站（归档，可恢复）。
func (s *Store) Archive(l Loc, name string) error {
	return s.mutate(l, name, func(e *Entry) error {
		if e.ArchivedAt.IsZero() {
			e.ArchivedAt = s.now()
		}
		return nil
	})
}

// Unarchive 把回收站里的记忆恢复为在用。
func (s *Store) Unarchive(l Loc, name string) error {
	return s.mutate(l, name, func(e *Entry) error {
		e.ArchivedAt = time.Time{}
		return nil
	})
}

// Invalidate 把一条记忆标为失效：原文保留，注入面从此排除。supersededBy 是
// 取代它的那条的名称（可空），reason 是给人看的说明（可空），至少给一个。
func (s *Store) Invalidate(l Loc, name, reason, supersededBy string) error {
	reason = oneLine(reason)
	supersededBy = NormalizeName(supersededBy)
	if reason == "" && supersededBy == "" {
		return fmt.Errorf("失效需要理由或取代者，至少给一个")
	}
	if supersededBy != "" && supersededBy == normalizeRef(name) {
		return fmt.Errorf("一条记忆不能被自己取代")
	}
	return s.mutate(l, name, func(e *Entry) error {
		e.InvalidAt = s.now()
		e.InvalidReason = reason
		e.SupersededBy = supersededBy
		return nil
	})
}

// Restore 撤销失效标记，条目重新参与注入。
func (s *Store) Restore(l Loc, name string) error {
	return s.mutate(l, name, func(e *Entry) error {
		e.InvalidAt = time.Time{}
		e.InvalidReason = ""
		e.SupersededBy = ""
		return nil
	})
}

// SetPinned 切换固化：固化条目的正文进会话前缀。
func (s *Store) SetPinned(l Loc, name string, pinned bool) error {
	return s.mutate(l, name, func(e *Entry) error {
		e.Pinned = pinned
		return nil
	})
}

// Purge 彻底删除一条记忆（文件、旧版本、索引行与使用计数）。不可恢复；
// 调用方必须先向用户确认。
func (s *Store) Purge(l Loc, name string) error {
	l, err := l.validate()
	if err != nil {
		return err
	}
	name = normalizeRef(name)
	s.mu.Lock()
	defer s.mu.Unlock()
	path := s.path(l, name)
	if _, err := os.Stat(path); err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return ErrNotFound
		}
		return err
	}
	if err := os.Remove(path); err != nil {
		return err
	}
	_ = os.RemoveAll(s.historyDir(l, name))
	if ix, err := s.ix(); err == nil {
		if err := ix.remove(l, name); err != nil {
			slog.Warn("mnemo: 删索引行失败", "loc", l.String(), "name", name, "error", err)
		}
	}
	if err := s.writeIndexMD(l); err != nil {
		slog.Warn("mnemo: 写索引镜像失败", "loc", l.String(), "error", err)
	}
	return nil
}

// Move 把若干条记忆在同一板块内换归属目录（待认领 → 工作区、工作区 ↔ 板块级）。
// 同名冲突整批拒绝、不动任何文件。to 是工作区级而目录还没有 _workspace.json 时
// 按 toPath 补建（toPath 为空则由目录键逆推）。
func (s *Store) Move(from, to Loc, names []string, toPath string) error {
	from, err := from.validate()
	if err != nil {
		return err
	}
	to, err = to.validate()
	if err != nil {
		return err
	}
	if from.Board != to.Board {
		return fmt.Errorf("只能在同一板块内移动（%s → %s）", from.Board, to.Board)
	}
	if from == to {
		return ErrSameLoc
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	type item struct {
		name string
		e    Entry
	}
	items := make([]item, 0, len(names))
	seen := map[string]bool{}
	for _, raw := range names {
		name := normalizeRef(raw)
		if !ValidName(name) || seen[name] {
			continue
		}
		seen[name] = true
		e, _, ok, err := s.read(from, name)
		if err != nil {
			return err
		}
		if !ok {
			return fmt.Errorf("%w：%s", ErrNotFound, name)
		}
		taken, err := s.nameTaken(to, name, map[Loc]bool{from: true})
		if err != nil {
			return err
		}
		if taken != nil {
			return &NameTakenError{Name: name, At: *taken}
		}
		items = append(items, item{name: name, e: e})
	}
	if len(items) == 0 {
		return nil
	}
	if err := s.ensureWorkspace(to, workspaceMeta{path: toPath}); err != nil {
		return err
	}
	ix, ixErr := s.ix()
	for _, it := range items {
		dst := s.path(to, it.name)
		if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
			return err
		}
		if err := os.Rename(s.path(from, it.name), dst); err != nil {
			return err
		}
		s.moveHistory(from, to, it.name)
		if ixErr == nil {
			if err := ix.moveRow(from, to, it.name); err != nil {
				slog.Warn("mnemo: 搬索引行失败", "name", it.name, "error", err)
			}
		}
	}
	for _, l := range []Loc{from, to} {
		if err := s.writeIndexMD(l); err != nil {
			slog.Warn("mnemo: 写索引镜像失败", "loc", l.String(), "error", err)
		}
	}
	return nil
}

// workspaceMeta 是写进工作区 _workspace.json 的内容（见 Session.workspaceMeta）。
type workspaceMeta struct {
	path     string
	name     string
	verbatim bool // 路径型工作区要取绝对路径；具名工作区原样记
}

// ensureWorkspace 保证工作区目录存在且带 _workspace.json。
func (s *Store) ensureWorkspace(l Loc, m workspaceMeta) error {
	if l.Dir == "" || l.Dir == DirUnclaimed {
		return nil
	}
	dir := s.dir(l)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	if _, ok := readWorkspaceMeta(dir); ok {
		return nil
	}
	p := strings.TrimSpace(m.path)
	if p == "" {
		if u, ok := UnslugWorkspace(l.Dir); ok {
			p = u
		} else {
			p = l.Dir
		}
	}
	if !m.verbatim {
		p = absOf(p)
	}
	name := strings.TrimSpace(m.name)
	if name == "" {
		name = workspaceName(p)
	}
	meta, err := json.Marshal(WorkspaceMeta{Path: p, Name: name})
	if err != nil {
		return err
	}
	return fileutil.AtomicWrite(filepath.Join(dir, FileWorkspaceMeta), append(meta, '\n'), 0o644)
}

// moveHistory 把一条记忆的旧版本目录并到新归属目录（同名版本文件顺延编号）。
func (s *Store) moveHistory(from, to Loc, name string) {
	src := s.historyDir(from, name)
	files, err := filepath.Glob(filepath.Join(src, "*.md"))
	if err != nil || len(files) == 0 {
		return
	}
	dst := s.historyDir(to, name)
	if err := os.MkdirAll(dst, 0o755); err != nil {
		return
	}
	for _, f := range files {
		target := filepath.Join(dst, filepath.Base(f))
		if _, err := os.Stat(target); err == nil {
			target = filepath.Join(dst, strings.TrimSuffix(filepath.Base(f), ".md")+"-"+s.now().UTC().Format("150405")+".md")
		}
		_ = os.Rename(f, target)
	}
	_ = os.Remove(src)
}

// writeIndexMD 重写一个归属目录的 MEMORY.md 镜像（在用条目一行一条，按名排序）。
// 内容没变就不动文件。
func (s *Store) writeIndexMD(l Loc) error {
	es, err := readScopeDir(s.dir(l), l)
	if err != nil {
		return err
	}
	path := filepath.Join(s.dir(l), FileIndexMD)
	var lines []string
	for i := range es {
		if es[i].Live() {
			lines = append(lines, "- ["+es[i].DisplayTitle()+"]("+es[i].Name+".md) — "+es[i].Summary+modeTag(&es[i]))
		}
	}
	if len(lines) == 0 {
		if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
		return nil
	}
	content := []byte("# 记忆索引（自动生成，请勿手改——改条目文件本身）\n\n" + strings.Join(lines, "\n") + "\n")
	if old, err := os.ReadFile(path); err == nil && bytes.Equal(old, content) {
		return nil
	}
	return fileutil.AtomicWrite(path, content, 0o644)
}

// ── 索引 ──────────────────────────────────────────────────────────────

// rowFor 由条目算出它的索引行（指纹、向量化文本 hash、token 串）。
func (s *Store) rowFor(e *Entry, text string) idxRow {
	return idxRow{
		fp:       e.fp,
		textHash: hashBytes([]byte(text)),
		toks:     strings.Join(Tokenize(e.Name+" "+text), " "),
		model:    s.opts.EmbedModel,
	}
}

// vectorFresh 报告索引行的向量是否仍然可用（文本没变、模型没换）。
func (s *Store) vectorFresh(r idxRow, textHash string) bool {
	return len(r.vec) > 0 && r.textHash == textHash && r.model == s.opts.EmbedModel
}

// embedOne 向量化一段文本。没有向量引擎、引擎没起或超时都返回 nil（字面臂照常）。
func (s *Store) embedOne(ctx context.Context, text string) []float32 {
	if s.opts.Embedder == nil {
		return nil
	}
	ctx, cancel := context.WithTimeout(ctx, s.opts.Params.EmbedTimeout)
	defer cancel()
	if !s.opts.Embedder.Available(ctx) {
		return nil
	}
	vecs, err := s.opts.Embedder.Embed(ctx, []string{text})
	if err != nil || len(vecs) != 1 {
		return nil
	}
	return vecs[0]
}

// reindex 更新一条记忆的索引行：文本与模型都没变就沿用旧向量，否则重算。
func (s *Store) reindex(ctx context.Context, l Loc, e *Entry) error {
	ix, err := s.ix()
	if err != nil {
		return err
	}
	text := embedText(e)
	row := s.rowFor(e, text)
	if prev, ok, err := ix.get(l, e.Name); err == nil && ok && s.vectorFresh(prev, row.textHash) {
		row.vec = prev.vec
	} else {
		row.vec = s.embedOne(ctx, text)
	}
	return ix.upsert(l, e.Name, row)
}

// SyncStats 是一次 Sync 的账（经 GaeaMemoryRebuild 上前端，带 json 标签）。
type SyncStats struct {
	Scanned  int  `json:"scanned"`  // 扫过的条目
	Updated  int  `json:"updated"`  // 重写的索引行
	Embedded int  `json:"embedded"` // 本次补上的向量
	Removed  int  `json:"removed"`  // 清掉的孤儿行（文件已不在）
	Engine   bool `json:"engine"`   // 向量引擎本次是否可用
}

// Sync 把取数范围内的文件与索引对齐：指纹变了的行重写，缺向量的批量补
// （引擎没起就留空，稀疏臂照常），文件已不在的行清掉。
func (s *Store) Sync(ctx context.Context, f Filter) (SyncStats, error) {
	stats := SyncStats{Engine: s.opts.Embedder != nil}
	ix, err := s.ix()
	if err != nil {
		return stats, err
	}
	locs, err := s.filterLocs(f)
	if err != nil {
		return stats, err
	}
	byBoard := map[string][]Loc{}
	order := []string{}
	for _, l := range locs {
		if _, ok := byBoard[l.Board]; !ok {
			order = append(order, l.Board)
		}
		byBoard[l.Board] = append(byBoard[l.Board], l)
	}
	type pending struct {
		l    Loc
		name string
		row  idxRow
		text string
	}
	var queue []pending
	for _, board := range order {
		ls := byBoard[board]
		dirs := make([]string, 0, len(ls))
		for _, l := range ls {
			dirs = append(dirs, l.Dir)
		}
		prev, err := ix.rows(board, dirs)
		if err != nil {
			return stats, err
		}
		seen := make(map[LocName]bool, len(prev))
		for _, l := range ls {
			es, err := readScopeDir(s.dir(l), l)
			if err != nil {
				return stats, err
			}
			for i := range es {
				e := &es[i]
				stats.Scanned++
				seen[keyOf(l, e.Name)] = true
				text := embedText(e)
				row := s.rowFor(e, text)
				p, ok := prev[keyOf(l, e.Name)]
				stale := !ok || p.fp != e.fp
				switch {
				case s.vectorFresh(p, row.textHash):
					row.vec = p.vec
				case stale || s.opts.Embedder != nil:
					// 行过期，或有向量引擎可以补算：重写这一行。
					stale = true
				default:
					// 没有向量引擎的实例，行内容也没变：什么都不动——别的实例
					// 算出来的向量留着，不能因为这里没配引擎就被清空。
					continue
				}
				if len(row.vec) > 0 {
					if stale {
						if err := ix.upsert(l, e.Name, row); err != nil {
							return stats, err
						}
						stats.Updated++
					}
					continue
				}
				if stale {
					// 先落 token 行：向量化失败也不丢稀疏臂。
					if err := ix.upsert(l, e.Name, row); err != nil {
						return stats, err
					}
					stats.Updated++
				}
				queue = append(queue, pending{l: l, name: e.Name, row: row, text: text})
			}
		}
		for k := range prev {
			if !seen[k] {
				if err := ix.removeRow(Loc{Board: k.Board, Dir: k.Dir}, k.Name); err != nil {
					return stats, err
				}
				stats.Removed++
			}
		}
	}
	if s.opts.Embedder == nil || len(queue) == 0 {
		return stats, nil
	}
	if ctx.Err() != nil {
		stats.Engine = false
		return stats, nil
	}
	for start := 0; start < len(queue); start += embedBatch {
		batch := queue[start:min(start+embedBatch, len(queue))]
		texts := make([]string, len(batch))
		for i := range batch {
			texts[i] = batch[i].text
		}
		bctx, cancel := context.WithTimeout(ctx, s.opts.Params.EmbedTimeout)
		vecs, err := s.opts.Embedder.Embed(bctx, texts)
		cancel()
		if err != nil || len(vecs) != len(texts) {
			slog.Info("mnemo: 向量引擎本次不可用，只走字面臂", "error", err)
			stats.Engine = false
			return stats, nil
		}
		for i := range batch {
			if len(vecs[i]) == 0 {
				continue
			}
			batch[i].row.vec = vecs[i]
			if err := ix.upsert(batch[i].l, batch[i].name, batch[i].row); err != nil {
				return stats, err
			}
			stats.Embedded++
		}
	}
	return stats, nil
}

// embedBatch 是 Sync 批量向量化的一次送入条数。
const embedBatch = 16

// Rebuild 清空索引行后全量重建（使用计数保留）。
func (s *Store) Rebuild(ctx context.Context) (SyncStats, error) {
	ix, err := s.ix()
	if err != nil {
		return SyncStats{}, err
	}
	if err := ix.clearAll(); err != nil {
		return SyncStats{}, err
	}
	return s.Sync(ctx, Filter{})
}
