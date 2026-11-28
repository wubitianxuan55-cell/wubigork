package app

// memory_hub_wenxue_test.go — 记忆中枢 / 图文面板读图文脑的单测（2026-11-16 立，
// 2026-11-28 记忆中枢重构改写）。
//
// 改写原因：旧用例用 cwd="" 播种再用同一个 Store 读，两头都落在「gaea 进程目录」
// 桶上，自洽通过；而引擎按书目录分桶写（Cwd=书工作空间），线上真实库只有
// 「天下第一」一个桶，中枢图文库与图文面板却读空。现在一律往真实的书工作区桶
// 播种，并钉死「进程目录桶里的东西不显示」。
//
// 图文脑 db 目录走 os.TempDir 自管清理（同 wenxue_character_import_test 先例——
// t.TempDir 对 db 文件的严格 RemoveAll 在句柄延迟释放下必误报）。

import (
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/gaea/gaea/internal/assistant"
	"github.com/gaea/gaea/internal/characterlib"
	"github.com/gaea/gaea/internal/chat"
	"github.com/gaea/gaea/internal/config"
	"github.com/gaea/gaea/internal/gaea/db"
	gaeamemory "github.com/gaea/gaea/internal/gaea/memory"
	"github.com/gaea/gaea/internal/modelengine"
	wdb "github.com/gaea/gaea/internal/whisper/db"
)

// newWenxueHubTestApp 构造只读测试壳；图文根指到临时目录，返回两个书目录
// （alpha、beta）所在的根。
func newWenxueHubTestApp(t *testing.T) (*App, string) {
	t.Helper()
	// 图文脑目录走 override 缝指向自管临时根（os.UserConfigDir 在 Windows
	// 读 %AppData%，不受 USERPROFILE 重定向影响——不 override 会误写真实脑，
	// 2026-11-16 实测教训）。db 目录自管清理（t.TempDir 对 db 文件严格
	// RemoveAll 在句柄延迟释放下必误报，同 wenxue_character_import_test 先例）。
	root := filepath.Join(os.TempDir(), "gaea-wenxue-hub-test-"+t.Name())
	_ = os.RemoveAll(root)
	brainDir := filepath.Join(root, "wenxue-brain")
	prev := wenxueBrainDirOverride
	wenxueBrainDirOverride = brainDir
	// 图文根也指到临时目录：书目录 = 根下的子目录。
	tuwenRoot := filepath.Join(root, "tuwen")
	t.Setenv("GAEA_TUWEN_ROOT", tuwenRoot)
	for _, book := range []string{"alpha", "beta"} {
		if err := os.MkdirAll(filepath.Join(tuwenRoot, book), 0o755); err != nil {
			t.Fatalf("mkdir book: %v", err)
		}
	}
	t.Cleanup(func() {
		wenxueBrainDirOverride = prev
		_ = db.CloseDatabase(brainDir)
		_ = wdb.CloseDatabase(brainDir)
		for i := 0; i < 10; i++ {
			if os.RemoveAll(root) == nil {
				break
			}
			time.Sleep(200 * time.Millisecond)
		}
	})
	c := &core{
		cfg:       &config.Config{},
		engineMgr: modelengine.NewManager("", ""),
		chatStore: chat.NewStore(filepath.Join(root, "chat")),
		charLib:   characterlib.NewStore(filepath.Join(root, "characterlib")),
	}
	t.Cleanup(func() { _ = c.chatStore.Close() })
	t.Cleanup(func() { _ = c.charLib.Close() })
	t.Cleanup(func() { _ = wdb.CloseDatabase(root) })
	a := &App{core: c}
	a.mediaState = &mediaState{core: c, app: a}
	a.projectState = &projectState{core: c, app: a, mu: sync.RWMutex{}}
	a.whisperState = &whisperState{core: c, app: a, whisperDataRoot: filepath.Join(root, "whisper_data")}
	a.assistantMgr = assistant.NewEmpty(root)
	return a, tuwenRoot
}

// seedWenxueFact 往「cwd 对应的书桶」里写一条事实（cwd="" 即旧的错误桶）。
func seedWenxueFact(t *testing.T, cwd, name, title string) {
	t.Helper()
	dir := wenxueBrainDir()
	store := gaeamemory.SQLiteStoreFor(db.GetDatabase(dir), dir, cwd)
	if _, err := store.Save(gaeamemory.Memory{
		Name: name, Title: title, Type: gaeamemory.TypeProject,
		Body: title + "的正文。", Space: "work",
	}); err != nil {
		t.Fatalf("seed %s (cwd=%q): %v", name, cwd, err)
	}
}

func TestGaeaWenxueMemoryBrowse(t *testing.T) {
	a, tuwenRoot := newWenxueHubTestApp(t)
	// 引擎写进「书目录」桶；再往旧的错误桶（进程目录）放一条，必须不显示。
	seedWenxueFact(t, filepath.Join(tuwenRoot, "alpha"), "linwan-fears-thunder", "林晚怕打雷")
	seedWenxueFact(t, "", "process-cwd-fact", "进程目录桶里的孤儿")

	view := a.GaeaWenxueMemoryBrowse()
	if !view.Available {
		t.Fatal("有图文脑时 Available 应为 true")
	}
	if view.Count != 1 || len(view.Facts) != 1 {
		t.Fatalf("count = %d facts = %+v, want 1（只看书桶，进程目录桶不显示）", view.Count, view.Facts)
	}
	f := view.Facts[0]
	if f.Name != "linwan-fears-thunder" || f.Body != "林晚怕打雷的正文。" || f.Type != "project" || f.Space != "work" {
		t.Fatalf("fact 回读不符: %+v", f)
	}
	if _, err := time.Parse(time.RFC3339, f.UpdatedAt); err != nil {
		t.Fatalf("updatedAt 应为 RFC3339: %q (%v)", f.UpdatedAt, err)
	}
}

func TestGaeaWenxueMemoryBrowse_EmptyBrainAvailable(t *testing.T) {
	a, _ := newWenxueHubTestApp(t)
	view := a.GaeaWenxueMemoryBrowse()
	if !view.Available {
		t.Fatal("图文脑目录可得时（脑未落任何事实）Available 仍应为 true")
	}
	if view.Count != 0 || len(view.Facts) != 0 {
		t.Fatalf("count = %d, want 0", view.Count)
	}
}

func TestGaeaMemoryHubOverview_WenxueCount(t *testing.T) {
	a, tuwenRoot := newWenxueHubTestApp(t)
	if ov := a.GaeaMemoryHubOverview(); ov.WenxueCount != 0 {
		t.Fatalf("空脑 WenxueCount = %d, want 0", ov.WenxueCount)
	}
	book := filepath.Join(tuwenRoot, "alpha")
	seedWenxueFact(t, book, "fact-one", "事实一")
	seedWenxueFact(t, book, "fact-two", "事实二")
	if ov := a.GaeaMemoryHubOverview(); ov.WenxueCount != 2 {
		t.Fatalf("WenxueCount = %d, want 2", ov.WenxueCount)
	}
}

// TestWenxueMemory_FactsFromWenxueBrain 面板只看当前这本书的桶：别的书的桶、
// 进程目录桶都不掺进来。没选书时当前书 = 图文根本身。
func TestWenxueMemory_FactsFromWenxueBrain(t *testing.T) {
	a, tuwenRoot := newWenxueHubTestApp(t)
	seedWenxueFact(t, wenxueWorkspace(), "current-book-fact", "当前书事实")
	seedWenxueFact(t, filepath.Join(tuwenRoot, "beta"), "other-book-fact", "别的书的事实")
	seedWenxueFact(t, "", "process-cwd-fact", "进程目录桶里的孤儿")

	view := a.WenxueMemory()
	if !view.Available {
		t.Fatal("有图文脑时 Available 应为 true")
	}
	if len(view.Facts) != 1 || view.Facts[0].Name != "current-book-fact" {
		t.Fatalf("facts = %+v, want 仅当前书 1 条", view.Facts)
	}
}

// 图文面板的生命周期按钮必须作用在当前书的桶上（此前作用在进程目录桶，对
// 真实记忆无效）。
func TestWenxueMemoryLifecycleActsOnCurrentBook(t *testing.T) {
	a, _ := newWenxueHubTestApp(t)
	seedWenxueFact(t, wenxueWorkspace(), "pin-me", "待固化")

	if err := a.WenxueMemoryPin("pin-me", true); err != nil {
		t.Fatalf("pin: %v", err)
	}
	view := a.WenxueMemory()
	if len(view.Facts) != 1 || !view.Facts[0].Pinned {
		t.Fatalf("固化后面板应看到 pinned=true: %+v", view.Facts)
	}
	if err := a.WenxueMemoryInvalidate("pin-me", "被新事实推翻"); err != nil {
		t.Fatalf("invalidate: %v", err)
	}
	view = a.WenxueMemory()
	if len(view.Facts) != 1 || !view.Facts[0].Invalid {
		t.Fatalf("失效后面板应看到 invalid=true: %+v", view.Facts)
	}
	if err := a.WenxueMemoryArchive("pin-me"); err != nil {
		t.Fatalf("archive: %v", err)
	}
	if archived := a.WenxueMemoryArchivedList(); len(archived) != 1 || archived[0].Name != "pin-me" {
		t.Fatalf("归档清单 = %+v, want pin-me", archived)
	}
	if err := a.WenxueMemoryUnarchive("pin-me"); err != nil {
		t.Fatalf("unarchive: %v", err)
	}
	if archived := a.WenxueMemoryArchivedList(); len(archived) != 0 {
		t.Fatalf("恢复后归档清单应为空: %+v", archived)
	}
}
