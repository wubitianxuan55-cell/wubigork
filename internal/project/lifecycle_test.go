package project

// 项目管理器现存契约（2026-12-06 审计 SC1-02）：小说板块 2026-11-15 退役后，本包
// 还在役的只有建项目 / 打开 / 关闭 / 写元信息、读写 characters.json、读
// worldview.json（含旧 worldview.md 迁移）这一小面——消费方是应用层的
// CreateProject、书架与角色库「加入项目」链。本文件先于死面清删写成，清删后
// 零编辑复跑。
import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/types"
)

func newBook(t *testing.T) (string, *Manager) {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "book")
	pm, err := Create(dir, "标题", "玄幻", "冷峻", "一句话简介")
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	return dir, pm
}

func TestCreateWritesFixedAssetFiles(t *testing.T) {
	dir, pm := newBook(t)
	if pm.Dir != dir || pm.Meta == nil {
		t.Fatalf("Manager = %+v", pm)
	}
	if pm.Meta.Title != "标题" || pm.Meta.Genre != "玄幻" || pm.Meta.Style != "冷峻" ||
		pm.Meta.Description != "一句话简介" || pm.Meta.SchemaVersion != 1 || pm.Meta.Version != 1 {
		t.Fatalf("元信息 = %+v", pm.Meta)
	}
	for _, name := range []string{
		"project.json", "worldview.json", "characters.json", "outline.json",
		"foreshadows.json", ".gaea/v4",
	} {
		if _, err := os.Stat(filepath.Join(dir, filepath.FromSlash(name))); err != nil {
			t.Errorf("Create 应生成 %s: %v", name, err)
		}
	}
	if st, err := os.Stat(filepath.Join(dir, "chapters")); err != nil || !st.IsDir() {
		t.Errorf("Create 应建 chapters/ 目录: %v", err)
	}
	if raw, err := os.ReadFile(filepath.Join(dir, ".gaea", "v4")); err != nil || string(raw) != "4" {
		t.Errorf("v4 标记文件内容 = %q, %v", raw, err)
	}
	// 空角色库：characters 是空表（tag 无 omitempty）；organizations / relationships
	// 带 omitempty，空表不落盘、读回是 nil——调用方按 len==0 判空。
	cf, err := pm.ReadCharacters()
	if err != nil {
		t.Fatalf("ReadCharacters: %v", err)
	}
	if cf.Characters == nil || len(cf.Characters)+len(cf.Organizations)+len(cf.Relationships) != 0 {
		t.Fatalf("新建项目的 characters.json 应是三张空表: %+v", cf)
	}
	// 世界观：默认六维
	wf, err := pm.ReadWorldviewFile()
	if err != nil {
		t.Fatalf("ReadWorldviewFile: %v", err)
	}
	if !reflect.DeepEqual(wf.Sections, DefaultSections()) {
		t.Fatalf("新建项目的 worldview.json 应是默认六维: %+v", wf.Sections)
	}
}

func TestOpenBumpsVersionAndPersistsMeta(t *testing.T) {
	dir, pm := newBook(t)

	pm2, err := Open(dir)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	if pm2.Meta.Version != pm.Meta.Version+1 {
		t.Fatalf("Open 应把 Version 加一: %d → %d", pm.Meta.Version, pm2.Meta.Version)
	}
	if pm2.Meta.LastOpenedAt.Before(pm.Meta.LastOpenedAt) {
		t.Fatalf("Open 应刷新 LastOpenedAt: %v → %v", pm.Meta.LastOpenedAt, pm2.Meta.LastOpenedAt)
	}

	// WriteMeta 落盘且不动 Version
	pm2.Meta.Title = "改过的标题"
	if err := pm2.WriteMeta(); err != nil {
		t.Fatalf("WriteMeta: %v", err)
	}
	pm3, err := Open(dir)
	if err != nil {
		t.Fatalf("re-Open: %v", err)
	}
	if pm3.Meta.Title != "改过的标题" || pm3.Meta.Version != pm2.Meta.Version+1 {
		t.Fatalf("WriteMeta 后重开: title=%q version=%d", pm3.Meta.Title, pm3.Meta.Version)
	}

	// Close 落盘元信息
	pm3.Meta.Genre = "悬疑"
	if err := pm3.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}
	pm4, err := Open(dir)
	if err != nil {
		t.Fatalf("re-Open: %v", err)
	}
	if pm4.Meta.Genre != "悬疑" {
		t.Fatalf("Close 应把元信息落盘, genre=%q", pm4.Meta.Genre)
	}
}

func TestOpenRejectsDirWithoutProjectJSON(t *testing.T) {
	if _, err := Open(t.TempDir()); err == nil || !strings.Contains(err.Error(), "无效的项目目录") {
		t.Fatalf("缺 project.json 的目录应拒绝打开, got %v", err)
	}
}

func TestCharactersRoundTrip(t *testing.T) {
	_, pm := newBook(t)
	want := &types.CharacterFile{
		Characters:    []types.Character{{ID: "c1", Name: "甲"}, {ID: "c2", Name: "乙"}},
		Organizations: []types.Organization{{ID: "o1", Name: "组织"}},
		Relationships: []types.Relationship{{FromID: "c1", ToID: "c2", RelationType: "mentor", Intimacy: 60}},
	}
	if err := pm.WriteCharacters(want); err != nil {
		t.Fatalf("WriteCharacters: %v", err)
	}
	// 写完重读（另开一个 Manager，确保读的是盘上内容而不是内存）
	again, err := Open(pm.Dir)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	got, err := again.ReadCharacters()
	if err != nil {
		t.Fatalf("ReadCharacters: %v", err)
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("characters.json 往返不一致:\n got %+v\nwant %+v", got, want)
	}
}

func TestReadWorldviewFile(t *testing.T) {
	t.Run("已是结构化 worldview.json 则原样返回", func(t *testing.T) {
		dir := t.TempDir()
		pm := &Manager{Dir: dir}
		want := &types.WorldviewFile{Sections: []types.WorldviewSection{{ID: "era", Title: "时代", Content: "正文", Order: 1}}}
		if err := writeJSON(filepath.Join(dir, "worldview.json"), want); err != nil {
			t.Fatalf("writeJSON: %v", err)
		}
		got, err := pm.ReadWorldviewFile()
		if err != nil || !reflect.DeepEqual(got, want) {
			t.Fatalf("应原样返回: %+v, %v", got, err)
		}
	})

	t.Run("只有旧 worldview.md 且有正文则迁成 legacy 段加默认六段", func(t *testing.T) {
		dir := t.TempDir()
		if err := os.WriteFile(filepath.Join(dir, "worldview.md"), []byte("灵气复苏后的第三十年。"), 0o644); err != nil {
			t.Fatal(err)
		}
		pm := &Manager{Dir: dir}
		wf, err := pm.ReadWorldviewFile()
		if err != nil {
			t.Fatalf("ReadWorldviewFile: %v", err)
		}
		if len(wf.Sections) != len(DefaultSections())+1 || wf.Sections[0].ID != "legacy" ||
			wf.Sections[0].Content != "灵气复苏后的第三十年。" {
			t.Fatalf("迁移结果不符: %+v", wf.Sections)
		}
		if !reflect.DeepEqual(wf.Sections[1:], DefaultSections()) {
			t.Fatalf("legacy 段之后应是默认六段: %+v", wf.Sections[1:])
		}
		// 迁移结果落盘：再读不再依赖 worldview.md
		if err := os.Remove(filepath.Join(dir, "worldview.md")); err != nil {
			t.Fatal(err)
		}
		again, err := pm.ReadWorldviewFile()
		if err != nil || !reflect.DeepEqual(again, wf) {
			t.Fatalf("迁移后应已写 worldview.json: %+v, %v", again, err)
		}
	})

	t.Run("什么都没有则补默认六维", func(t *testing.T) {
		dir := t.TempDir()
		pm := &Manager{Dir: dir}
		wf, err := pm.ReadWorldviewFile()
		if err != nil || !reflect.DeepEqual(wf.Sections, DefaultSections()) {
			t.Fatalf("空目录应得到默认六维: %+v, %v", wf, err)
		}
		if _, err := os.Stat(filepath.Join(dir, "worldview.json")); err != nil {
			t.Fatalf("默认六维应落盘: %v", err)
		}
	})
}
