package memory

import (
	"testing"

	"github.com/gaea/gaea/internal/gaea/db"
)

// 中枢图文库读空的那个 bug（memory_hub.go 用 cwd="" 造 Store 再 List）在这里钉死：
// 按 cwd 收窄的 List 看不到别的项目桶，ListAllProjects 必须跨桶看全。
func TestListAllProjectsSpansBuckets(t *testing.T) {
	dir := t.TempDir()
	gdb := db.GetDatabase(dir)
	if gdb == nil {
		t.Fatal("GetDatabase nil")
	}
	defer db.CloseDatabase(dir)

	a := SQLiteStoreFor(gdb, dir, "/proj/book-a")
	b := SQLiteStoreFor(gdb, dir, "/proj/book-b")
	if _, err := a.Save(Memory{Name: "alpha", Title: "Alpha", Type: TypeProject, Kind: KindSemantic, Body: "a"}); err != nil {
		t.Fatalf("save a: %v", err)
	}
	if _, err := b.Save(Memory{Name: "beta", Title: "Beta", Type: TypeUser, Kind: KindSemantic, Body: "b"}); err != nil {
		t.Fatalf("save b: %v", err)
	}
	if _, err := b.Save(Memory{Name: "gone", Title: "Gone", Type: TypeProject, Kind: KindSemantic, Body: "c"}); err != nil {
		t.Fatalf("save b2: %v", err)
	}
	if _, err := b.Archive("gone"); err != nil {
		t.Fatalf("archive: %v", err)
	}

	// 旧行为：按进程目录桶收窄的 Store 看不到任何一条。
	if got := SQLiteStoreFor(gdb, dir, "").List(); len(got) != 0 {
		t.Fatalf("cwd=\"\" store should see nothing (process-cwd bucket), got %d", len(got))
	}

	all := SQLiteStoreFor(gdb, dir, "").ListAllProjects()
	if len(all) != 2 {
		t.Fatalf("ListAllProjects = %d entries, want 2 (archived excluded): %+v", len(all), all)
	}
	wantA, wantB := ProjectSlug("/proj/book-a"), ProjectSlug("/proj/book-b")
	if all[0].Project != wantA || all[0].Memory.Name != "alpha" {
		t.Errorf("first = %s/%s, want %s/alpha", all[0].Project, all[0].Memory.Name, wantA)
	}
	if all[1].Project != wantB || all[1].Memory.Name != "beta" {
		t.Errorf("second = %s/%s, want %s/beta", all[1].Project, all[1].Memory.Name, wantB)
	}
	if all[0].Memory.Type != TypeProject || all[1].Memory.Type != TypeUser {
		t.Errorf("type not round-tripped: %q %q", all[0].Memory.Type, all[1].Memory.Type)
	}

	counts := SQLiteStoreFor(gdb, dir, "").ProjectFactCounts()
	if counts[wantA] != 1 || counts[wantB] != 1 {
		t.Errorf("ProjectFactCounts = %v, want {%s:1 %s:1}", counts, wantA, wantB)
	}
}

// ProjectSlug 必须与 SQLiteStoreFor 的桶键同算法，否则上层把桶对不回工作区。
func TestProjectSlugMatchesStoreBucket(t *testing.T) {
	dir := t.TempDir()
	gdb := db.GetDatabase(dir)
	if gdb == nil {
		t.Fatal("GetDatabase nil")
	}
	defer db.CloseDatabase(dir)

	s := SQLiteStoreFor(gdb, dir, "/proj/slug-check")
	if _, err := s.Save(Memory{Name: "x", Title: "X", Type: TypeProject, Kind: KindSemantic, Body: "x"}); err != nil {
		t.Fatalf("save: %v", err)
	}
	all := SQLiteStoreFor(gdb, dir, "").ListAllProjects()
	if len(all) != 1 {
		t.Fatalf("ListAllProjects = %d, want 1", len(all))
	}
	if got, want := all[0].Project, ProjectSlug("/proj/slug-check"); got != want {
		t.Errorf("bucket = %q, ProjectSlug = %q", got, want)
	}
}

// 文件后端 / Store 零值没有跨项目能力：返回空而不是 panic。
func TestListAllProjectsNonSQLiteIsEmpty(t *testing.T) {
	if got := (Store{Dir: t.TempDir()}).ListAllProjects(); got != nil {
		t.Errorf("file backend ListAllProjects = %v, want nil", got)
	}
	if got := (Store{}).ProjectFactCounts(); len(got) != 0 {
		t.Errorf("zero Store ProjectFactCounts = %v, want empty", got)
	}
}
