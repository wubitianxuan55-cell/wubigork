package mnemo

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// legacyRow 是造旧库 facts 表用的一行。
type legacyRow struct {
	project, name, title, description, typ, kind, tags, body string
	archived                                                 int
	created, updated, lastUsed                               string
	pinned                                                   int
	invalid, mode                                            string
}

// writeLegacyDB 造一个旧库（Hephaestus.db 的 facts 表，列集与导入器读的一致）。
func writeLegacyDB(t *testing.T, path string, rows []legacyRow) {
	t.Helper()
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	_, err = db.Exec(`CREATE TABLE facts(id INTEGER PRIMARY KEY, project TEXT, name TEXT, title TEXT, description TEXT,
  type TEXT, kind TEXT, tags TEXT, body TEXT, archived INTEGER DEFAULT 0, created_at TEXT DEFAULT '', updated_at TEXT DEFAULT '',
  last_used_at TEXT DEFAULT '', source_session TEXT DEFAULT '', pinned INTEGER DEFAULT 0, invalid_at TEXT DEFAULT '', mode_id TEXT DEFAULT '')`)
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range rows {
		if r.created == "" {
			r.created = "2026-09-01T00:00:00Z"
		}
		if r.updated == "" {
			r.updated = "2026-11-10T00:00:00Z"
		}
		if r.typ == "" {
			r.typ = "project"
		}
		if r.kind == "" {
			r.kind = "semantic"
		}
		if r.tags == "" {
			r.tags = "[]"
		}
		if _, err := db.Exec(`INSERT INTO facts(project, name, title, description, type, kind, tags, body, archived,
  created_at, updated_at, last_used_at, source_session, pinned, invalid_at, mode_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
			r.project, r.name, r.title, r.description, r.typ, r.kind, r.tags, r.body, r.archived,
			r.created, r.updated, r.lastUsed, "", r.pinned, r.invalid, r.mode); err != nil {
			t.Fatal(err)
		}
	}
}

func fileHash(t *testing.T, path string) string {
	t.Helper()
	b, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

// listFiles 列出目录下全部文件（相对路径），用来断言「一个字节都没写」。
func listFiles(t *testing.T, root string) []string {
	t.Helper()
	var out []string
	err := filepath.Walk(root, func(p string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		if !info.IsDir() {
			rel, _ := filepath.Rel(root, p)
			out = append(out, filepath.ToSlash(rel))
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	return out
}

func TestLegacyInUse(t *testing.T) {
	asOf := time.Date(2026, 11, 28, 0, 0, 0, 0, time.UTC)
	day := 24 * time.Hour
	cases := []struct {
		name string
		f    legacyFact
		want bool
	}{
		{"十天前用过", legacyFact{updated: asOf.Add(-10 * day)}, true},
		{"刚过六十天", legacyFact{updated: asOf.Add(-61 * day)}, false},
		{"写过很早但最近用过（以触达为准）", legacyFact{updated: asOf.Add(-200 * day), lastUsed: asOf.Add(-5 * day)}, true},
		{"固化条恒在用", legacyFact{updated: asOf.Add(-300 * day), pinned: true}, true},
		{"没有时间戳按无衰减证据", legacyFact{}, true},
		{"活动时间在未来", legacyFact{updated: asOf.Add(day)}, true},
	}
	for _, c := range cases {
		if got := legacyInUse(c.f, asOf); got != c.want {
			t.Errorf("%s：legacyInUse = %v，want %v", c.name, got, c.want)
		}
	}
}

// legacyFixture 造一套覆盖各去向的旧库，返回库路径与各工作区路径。
type legacyFixture struct {
	db, wsOnDisk, knownWS, southWS, goneBase, aliasTo string
	goneBucket, aliasBucket                           string
}

func buildLegacyFixture(t *testing.T) legacyFixture {
	t.Helper()
	dir := t.TempDir()
	fx := legacyFixture{
		db:       filepath.Join(dir, "Hephaestus.db"),
		wsOnDisk: filepath.Join(dir, "盘上还在的工作区"), // 目录在：由桶键逆推 + Stat 对上
		knownWS:  filepath.Join(dir, "清单里的工作区"),  // 只在已知清单里
		southWS:  filepath.Join(dir, "候选", "南岸"), // 与搬走的桶末段同名：待认领的候选
		goneBase: filepath.Join(dir, "已搬走", "南岸"),
		aliasTo:  filepath.Join(dir, "现位置", "南岸"),
	}
	fx.goneBucket = WorkspaceKey(filepath.Join(dir, "旧位置", "南岸"))
	fx.aliasBucket = WorkspaceKey(filepath.Join(dir, "老地方"))
	_ = os.MkdirAll(fx.wsOnDisk, 0o755)
	_ = os.MkdirAll(fx.southWS, 0o755)
	asOf := time.Date(2026, 11, 28, 12, 0, 0, 0, time.UTC)
	old := asOf.Add(-90 * 24 * time.Hour).Format(time.RFC3339)
	writeLegacyDB(t, fx.db, []legacyRow{
		{project: WorkspaceKey(fx.wsOnDisk), name: "on-disk", title: "盘上还在", description: "摘要甲", body: "正文甲",
			created: "2026-09-01T00:00:00Z", updated: "2026-11-20T00:00:00Z"},
		{project: WorkspaceKey(fx.knownWS), name: "in-known-list", title: "清单里的", body: "正文乙", kind: "procedural", mode: "cost",
			tags: `["造价","编码"]`},
		{project: fx.goneBucket, name: "gone-1", title: "搬走了一", body: "正文丙"},
		{project: fx.goneBucket, name: "gone-2", title: "", description: "只有摘要", body: "正文丁"},
		{project: fx.aliasBucket, name: "aliased", title: "老地方", body: "正文戊"},
		{project: WorkspaceKey(fx.knownWS), name: "decayed", title: "衰减的", body: "不该导入", updated: old},
		{project: WorkspaceKey(fx.knownWS), name: "invalid-one", title: "失效的", body: "不该导入", invalid: "2026-11-01T00:00:00Z"},
		{project: WorkspaceKey(fx.knownWS), name: "archived-one", title: "归档的", body: "不该导入", archived: 1},
	})
	return fx
}

func (fx legacyFixture) options(t *testing.T) ImportOptions {
	t.Helper()
	return ImportOptions{
		LegacyDB:        fx.db,
		AsOf:            time.Date(2026, 11, 28, 12, 0, 0, 0, time.UTC),
		KnownWorkspaces: []string{fx.knownWS, fx.southWS},
	}
}

func TestImportLegacyDryRunWritesNothing(t *testing.T) {
	s := newTestStore(t, nil, nil)
	fx := buildLegacyFixture(t)
	before := fileHash(t, fx.db)

	dry := fx.options(t)
	dry.DryRun = true
	rep, err := s.ImportLegacy(context.Background(), dry)
	if err != nil {
		t.Fatal(err)
	}
	// 在用 5 条：盘上还在 1、清单 1、搬走 2、老地方 1；衰减 / 失效 / 归档各 1 不导。
	if len(rep.Items) != 5 || rep.Decaying != 1 || rep.Invalid != 1 || rep.Archived != 1 || rep.LegacyTotal != 8 {
		t.Fatalf("报告的取舍不对：%+v", rep)
	}
	if !rep.DryRun || rep.Imported != 0 || rep.Backup != "" {
		t.Errorf("DryRun 不应导入也不应备份：%+v", rep)
	}
	byName := map[string]ImportItem{}
	for _, it := range rep.Items {
		byName[it.Name] = it
	}
	if it := byName["on-disk"]; it.To != (Loc{Board: BoardOffice, Dir: WorkspaceKey(fx.wsOnDisk)}) {
		t.Errorf("目录还在的桶应逆推对上：%+v", it)
	}
	if it := byName["in-known-list"]; it.To.Dir != WorkspaceKey(fx.knownWS) || !it.Pinned || it.Mode != "cost" {
		t.Errorf("清单里的桶应精确对上；procedural 应导入为固化；模式保留：%+v", it)
	}
	if it := byName["aliased"]; it.To.Dir != DirUnclaimed {
		t.Errorf("没给搬迁表时老地方的桶应落待认领：%+v", it)
	}
	// 待认领按桶汇总，并给出末段同名的候选工作区。
	if len(rep.Unclaimed) != 2 {
		t.Fatalf("应有 2 个待认领桶：%+v", rep.Unclaimed)
	}
	for _, b := range rep.Unclaimed {
		if b.Bucket == fx.goneBucket {
			if strings.Join(b.Names, ",") != "gone-1,gone-2" || len(b.Suggest) != 1 || filepath.Base(b.Suggest[0]) != "南岸" {
				t.Errorf("搬走的桶应汇总两条并给出候选：%+v", b)
			}
		}
	}
	// 一个字节都没写：记忆根仍空，旧库没动，也没留 WAL/SHM。
	if files := listFiles(t, s.Root()); len(files) != 0 {
		t.Errorf("DryRun 不应在记忆根下写任何文件：%v", files)
	}
	if after := fileHash(t, fx.db); after != before {
		t.Error("DryRun 不应改动旧库")
	}
	// 旧库所在目录只有库本身：没留备份、没留 WAL/SHM。
	if files := listFiles(t, filepath.Dir(fx.db)); strings.Join(files, ",") != "Hephaestus.db" {
		t.Errorf("DryRun 不应在旧库旁留下任何文件：%v", files)
	}
}

func TestImportLegacyReal(t *testing.T) {
	ctx := context.Background()
	emb := &fakeEmbedder{avail: true}
	s := newTestStore(t, emb, nil)
	fx := buildLegacyFixture(t)
	before := fileHash(t, fx.db)

	rep, err := s.ImportLegacy(ctx, fx.options(t))
	if err != nil {
		t.Fatal(err)
	}
	if rep.Imported != 5 || rep.Skipped != 0 {
		t.Fatalf("应导入 5 条：%+v", rep)
	}
	// 真导入前整库备份；旧库本身一个字节没动（只读打开）。
	if rep.Backup == "" || fileHash(t, rep.Backup) != before {
		t.Errorf("应有一份与旧库一致的整库备份：%q", rep.Backup)
	}
	if after := fileHash(t, fx.db); after != before {
		t.Error("导入不应改动旧库")
	}

	// 原始时间与来路保留；procedural 导入为固化；空标题回退为名称；标签带过来。
	ws := Loc{Board: BoardOffice, Dir: WorkspaceKey(fx.wsOnDisk)}
	e, err := s.Get(ws, "on-disk")
	if err != nil {
		t.Fatal(err)
	}
	if e.Origin != OriginImported || e.Created.Format(time.RFC3339) != "2026-09-01T00:00:00Z" || e.Updated.Format(time.RFC3339) != "2026-11-20T00:00:00Z" {
		t.Errorf("应保留原始时间与来路：%+v", e)
	}
	if meta, ok := readWorkspaceMeta(s.dir(ws)); !ok || meta.Path != absOf(fx.wsOnDisk) {
		t.Errorf("应写工作区元数据：%+v %v", meta, ok)
	}
	known := Loc{Board: BoardOffice, Dir: WorkspaceKey(fx.knownWS)}
	if e, _ = s.Get(known, "in-known-list"); !e.Pinned || e.Mode != "cost" || len(e.Tags) != 2 {
		t.Errorf("procedural 应为固化、模式与标签保留：%+v", e)
	}
	un := Loc{Board: BoardOffice, Dir: DirUnclaimed}
	if e, err = s.Get(un, "gone-2"); err != nil || e.Title != "gone-2" || e.Summary != "只有摘要" {
		t.Errorf("空标题应回退为名称、落待认领：%v %+v", err, e)
	}
	// 索引镜像与向量都补齐了，检索可用。
	if _, err := os.Stat(filepath.Join(s.dir(ws), FileIndexMD)); err != nil {
		t.Errorf("导入后应生成索引镜像：%v", err)
	}
	if hits, err := s.Search(ctx, Filter{Board: BoardOffice}, "正文甲", 5); err != nil || len(hits) == 0 || hits[0].Name != "on-disk" || hits[0].DenseRank == 0 {
		t.Errorf("导入后应能检索（稠密臂已补向量）：%v %v", hitNames(hits), err)
	}
	// 备份不重复：再跑一次沿用同一份。
	snapshot := map[string]string{}
	for _, p := range listFiles(t, s.Root()) {
		snapshot[p] = fileHash(t, filepath.Join(s.Root(), filepath.FromSlash(p)))
	}

	// 重跑幂等：已有同名一律跳过，不覆盖用户导入后可能改过的条目。
	rep2, err := s.ImportLegacy(ctx, fx.options(t))
	if err != nil || rep2.Imported != 0 || rep2.Skipped != 5 {
		t.Fatalf("重跑应全部跳过：%+v %v", rep2, err)
	}
	for _, it := range rep2.Items {
		if it.Skipped == "" {
			t.Errorf("重跑的每一条都应注明跳过原因：%+v", it)
		}
	}
	for p, want := range snapshot {
		if p == "_index/index.db" {
			continue // 索引是派生物，WAL 可能动
		}
		if got := fileHash(t, filepath.Join(s.Root(), filepath.FromSlash(p))); got != want {
			t.Errorf("重跑不应改动已导入的文件：%s", p)
		}
	}

	// 用户确认搬迁后带着别名表再跑：待认领里的直接认领过去，不另写一份。
	opts := fx.options(t)
	opts.WorkspaceAlias = map[string]string{fx.goneBucket: fx.goneBase, fx.aliasBucket: fx.aliasTo}
	rep3, err := s.ImportLegacy(ctx, opts)
	if err != nil || rep3.Imported != 3 || rep3.Skipped != 2 {
		t.Fatalf("应认领 3 条、跳过 2 条：%+v %v", rep3, err)
	}
	for _, l := range []Loc{{Board: BoardOffice, Dir: WorkspaceKey(fx.goneBase)}, {Board: BoardOffice, Dir: WorkspaceKey(fx.aliasTo)}} {
		if files, _ := os.ReadDir(s.dir(l)); len(files) == 0 {
			t.Errorf("认领后条目应在 %s", l)
		}
	}
	if left, _ := s.List(Filter{Board: BoardOffice, Dirs: []string{DirUnclaimed}}); len(left) != 0 {
		t.Errorf("认领后待认领应清空：%d", len(left))
	}
	all, _ := s.List(Filter{Board: BoardOffice})
	if len(all) != 5 {
		t.Errorf("认领不应产生副本，总数应仍是 5：%d", len(all))
	}
}
