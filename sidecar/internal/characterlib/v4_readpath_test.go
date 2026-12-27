// v4_readpath_test.go — V4 角色库测试的读路径移植（2026-12-27 测试移植批）。
//
// V4 的角色库测试分两半：读路径（Get/FindByName/List 的检索、过滤、分页与
// JSON 列读回）与写路径（Upsert/导入/立绘落盘/助手镜像——V5 只读瘦客户端不
// 做，写入仍由 V4 维护、快照同步，见 store.go 包注释与 sidecar/README.md
// characterlib 行；未移植的逐条 na 处置见 sidecar/v4-test-ledger.d/characterlib.json）。
//
// 本文件只移读路径三件，测试函数名与 V4 一致（对账按名）：
//   - TestUpsertGetList_SearchFilterPagination（V4 internal/characterlib/store_test.go）
//   - TestReferenceGalleryImages_RoundTrip    （V4 internal/characterlib/refs_test.go）
//   - TestReferenceScoresRoundTrip            （V4 internal/characterlib/store_scores_test.go）
//
// 机械改动：V4 经 Upsert 播种 → V5 直插 SQL 播种（只读红线：测试里也不经
// Store 写库；建库走 V5 既有 makeCharlib 的全列 schema）。
package characterlib

import (
	"database/sql"
	"encoding/json"
	"path/filepath"
	"testing"
)

// v4CharRow 一行角色的播种形态（V4 测试用到的列子集）。
type v4CharRow struct {
	ID          string
	Name        string
	Kind        string
	Gender      string
	Tags        string // JSON 串或 ''
	Refs        string // reference_images JSON 串或 ''
	Gallery     string // gallery_images JSON 串或 ''
	Scores      string // reference_scores JSON 串或 ''
	RoleType    string
	VoiceGuide  string
	ChatEnabled int
	UpdatedAt   string
}

// seedV4Charlib 建全列空库后按行直插（读写句柄播种、关掉后才交给只读 Store）。
func seedV4Charlib(t *testing.T, path string, rows []v4CharRow) {
	t.Helper()
	makeCharlib(t, path, nil) // 只建 schema 不插行（V5 既有助手）
	db, err := sql.Open("sqlite", path+"?_busy_timeout=5000")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	for _, r := range rows {
		kind := r.Kind
		if kind == "" {
			kind = KindCustom
		}
		upd := r.UpdatedAt
		if upd == "" {
			upd = "2026-12-27"
		}
		if _, err := db.Exec(`INSERT INTO characters
			(id, name, kind, gender, tags, reference_images, gallery_images, reference_scores,
			 role_type, voice_guide, chat_enabled, hidden, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
			r.ID, r.Name, kind, r.Gender, r.Tags, r.Refs, r.Gallery, r.Scores,
			r.RoleType, r.VoiceGuide, r.ChatEnabled, upd); err != nil {
			t.Fatalf("播种 %s: %v", r.ID, err)
		}
	}
}

func openV4Store(t *testing.T, path string) *Store {
	t.Helper()
	s := NewStore(path)
	if !s.Available() {
		t.Fatal("Store 初始化失败")
	}
	t.Cleanup(func() { _ = s.Close() })
	return s
}

func TestUpsertGetList_SearchFilterPagination(t *testing.T) {
	path := filepath.Join(t.TempDir(), "characterlib.db")
	seedV4Charlib(t, path, []v4CharRow{
		{ID: "a", Name: "林晚", Gender: "female", Tags: `["女主","剑修"]`, VoiceGuide: "清冷", ChatEnabled: 1, UpdatedAt: "2026-01-01"},
		{ID: "b", Name: "顾长风", Gender: "male", Tags: `["男主"]`, VoiceGuide: "沉稳", ChatEnabled: 1, UpdatedAt: "2026-01-02"},
		{ID: "c", Name: "苏小小", Gender: "female", RoleType: "supporting", UpdatedAt: "2026-01-03"},
	})
	s := openV4Store(t, path)
	// 搜索名称
	items, total, err := s.List("林", "", false, 50, 0)
	if err != nil || total != 1 || len(items) != 1 || items[0].ID != "a" {
		t.Fatalf("搜索「林」= %d/%d %v", len(items), total, err)
	}
	// 搜索标签
	_, total, _ = s.List("剑修", "", false, 50, 0)
	if total != 1 {
		t.Fatalf("标签搜索 = %d", total)
	}
	// 类型过滤
	_, total, _ = s.List("", KindCustom, false, 50, 0)
	if total != 3 {
		t.Fatalf("custom 过滤 = %d", total)
	}
	// 仅聊天角色
	_, total, _ = s.List("", "", true, 50, 0)
	if total != 2 {
		t.Fatalf("chatOnly = %d", total)
	}
	// 分页
	_, total, _ = s.List("", "", false, 2, 0)
	if total != 3 {
		t.Fatalf("total 应为 3: %d", total)
	}
	page1, _, _ := s.List("", "", false, 2, 0)
	page2, _, _ := s.List("", "", false, 2, 2)
	if len(page1) != 2 || len(page2) != 1 {
		t.Fatalf("分页异常: p1=%d p2=%d", len(page1), len(page2))
	}
	// Get 读回（V4 测试名含 Get；V4 原体经 items 隐式覆盖，V5 补显式读回断言）
	if c, gerr := s.Get("a"); gerr != nil || c == nil || c.Name != "林晚" || len(c.Tags) != 2 {
		t.Fatalf("Get(a) = %+v, %v", c, gerr)
	}
}

// TestReferenceGalleryImages_RoundTrip 参考图/画廊图列读回一致（V4 refs_test.go
// 同名测试的读半边）。V4 断言「data URL/远程 URL 落盘为本地文件路径」→ V5 只读
// 透传：库里的 JSON 照读不重写（本地化/下载是 V4 写路径，库只读不回写——依据
// store.go 包注释「偏离清单」与 sidecar/README.md characterlib 行）；JSON 往返与
// List 带出两断言保持 V4 原样。DrawRandom 腿未带（V5 无该函数）。
func TestReferenceGalleryImages_RoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "characterlib.db")
	const dataURL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
	seedV4Charlib(t, path, []v4CharRow{
		{ID: "rt1", Name: "往返测试",
			Refs:    `["` + dataURL + `","https://img.example/ref.png","portraits/existing.png"]`,
			Gallery: `["` + dataURL + `"]`},
	})
	s := openV4Store(t, path)

	got, err := s.Get("rt1")
	if err != nil || got == nil {
		t.Fatalf("Get: %v %v", got, err)
	}
	// V5 口径：三种形态照读透传（不本地化）。
	if len(got.ReferenceImages) != 3 || got.ReferenceImages[0] != dataURL ||
		got.ReferenceImages[1] != "https://img.example/ref.png" || got.ReferenceImages[2] != "portraits/existing.png" {
		t.Fatalf("referenceImages 应原样读出: %#v", got.ReferenceImages)
	}
	if len(got.GalleryImages) != 1 || got.GalleryImages[0] != dataURL {
		t.Fatalf("galleryImages 应原样读出: %#v", got.GalleryImages)
	}

	// JSON 往返（V4 原断言）。
	b, err := json.Marshal(got)
	if err != nil {
		t.Fatalf("Marshal: %v", err)
	}
	var back Character
	if err := json.Unmarshal(b, &back); err != nil {
		t.Fatalf("Unmarshal: %v", err)
	}
	if len(back.ReferenceImages) != 3 || back.ReferenceImages[0] != got.ReferenceImages[0] ||
		back.ReferenceImages[1] != got.ReferenceImages[1] || back.ReferenceImages[2] != got.ReferenceImages[2] {
		t.Fatalf("JSON 往返后 referenceImages 不一致: %#v vs %#v", back.ReferenceImages, got.ReferenceImages)
	}
	if len(back.GalleryImages) != 1 || back.GalleryImages[0] != got.GalleryImages[0] {
		t.Fatalf("JSON 往返后 galleryImages 不一致: %#v vs %#v", back.GalleryImages, got.GalleryImages)
	}

	// List 带出两字段（V4 原断言；DrawRandom 腿为 V4 专属）。
	items, _, err := s.List("", "", false, 50, 0)
	if err != nil || len(items) != 1 {
		t.Fatalf("List: %d %v", len(items), err)
	}
	if len(items[0].ReferenceImages) != 3 || len(items[0].GalleryImages) != 1 {
		t.Fatalf("List 应带出参考图/画廊图: %#v", items[0])
	}
}

// TestReferenceScoresRoundTrip 一致性评分列往返（V4 store_scores_test.go 同名
// 测试的读半边）：库里 [91,0,47] 读回不重排不失真（V4 经 Upsert 写入 → V5 直插
// 播种；「超限剔除同索引对齐/短表补 0」两件是 Upsert 写路径行为，不在 V5 只读
// 面，na 记台账）。
func TestReferenceScoresRoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "characterlib.db")
	seedV4Charlib(t, path, []v4CharRow{
		{ID: "c-scored", Name: "评分角色",
			Refs:   `["ref-a","ref-b","ref-c"]`,
			Scores: `[91, 0, 47]`}, // ref-b 未评分
	})
	s := openV4Store(t, path)
	got, err := s.Get("c-scored")
	if err != nil || got == nil {
		t.Fatalf("Get: %v, %v", got, err)
	}
	if len(got.ReferenceScores) != 3 || got.ReferenceScores[0] != 91 || got.ReferenceScores[1] != 0 || got.ReferenceScores[2] != 47 {
		t.Fatalf("分数往返失真: %v", got.ReferenceScores)
	}
	// List 同样带出（评分随参考图走）。
	items, _, lerr := s.List("", "", false, 50, 0)
	if lerr != nil || len(items) != 1 || len(items[0].ReferenceScores) != 3 || items[0].ReferenceScores[2] != 47 {
		t.Fatalf("List 应带出评分: %#v %v", items, lerr)
	}
}
