package types

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// ── 向后兼容：旧 foreshadows.json 原样可解析 ──────────────────
//
// 旧的 v1 JSON 必须可继续读取、写回不丢字段；回收的写入口径是 revealed，resolved
// 只作读取别名（归一化函数已随小说板块退役删除，这里只钉 wire 值原样读出）。

const legacyForeshadowsJSON = `{
  "items": [
    {
      "id": "planted_001_a3f9c2b4",
      "category": "plot",
      "description": "主角初见时注意到对方一缕异常绿发",
      "planted_in": "001.md",
      "revealed_in": "015.md",
      "status": "revealed",
      "is_long_term": true
    },
    {
      "id": "hinted_002_bb11cc22",
      "category": "character",
      "description": "旧账本里少了一页",
      "planted_in": "002.md",
      "status": "hinted",
      "is_long_term": false
    }
  ]
}`

func TestForeshadowFile_LegacyJSONParses(t *testing.T) {
	var ff ForeshadowFile
	if err := json.Unmarshal([]byte(legacyForeshadowsJSON), &ff); err != nil {
		t.Fatalf("旧 v1 foreshadows.json 解析失败（零迁移被破坏）: %v", err)
	}
	if len(ff.Items) != 2 {
		t.Fatalf("条目数 = %d, want 2", len(ff.Items))
	}
	// 旧文件无 schema_version → 0，读取层应视为 v1。
	if ff.SchemaVersion != 0 {
		t.Errorf("旧文件 schema_version = %d, want 0（缺省视为 v1）", ff.SchemaVersion)
	}
	got := ff.Items[0]
	if got.ID != "planted_001_a3f9c2b4" || got.Category != "plot" || got.PlantedIn != "001.md" {
		t.Errorf("既有字段解析错位: %+v", got)
	}
	if got.Status != ForeshadowRevealed {
		t.Errorf("status = %q, want %q（兼容别名必须原样读出）", got.Status, ForeshadowRevealed)
	}
	if !got.IsLongTerm {
		t.Error("is_long_term 丢失")
	}
}

func TestForeshadowFile_LegacyJSONRoundTripsAllFields(t *testing.T) {
	var ff ForeshadowFile
	if err := json.Unmarshal([]byte(legacyForeshadowsJSON), &ff); err != nil {
		t.Fatal(err)
	}
	out, err := json.Marshal(&ff)
	if err != nil {
		t.Fatal(err)
	}
	var back ForeshadowFile
	if err := json.Unmarshal(out, &back); err != nil {
		t.Fatal(err)
	}
	if len(back.Items) != len(ff.Items) {
		t.Fatalf("往返条目数 = %d, want %d", len(back.Items), len(ff.Items))
	}
	for i := range ff.Items {
		if back.Items[i].ID != ff.Items[i].ID ||
			back.Items[i].Description != ff.Items[i].Description ||
			back.Items[i].Status != ff.Items[i].Status ||
			back.Items[i].IsLongTerm != ff.Items[i].IsLongTerm ||
			back.Items[i].PlantedIn != ff.Items[i].PlantedIn ||
			back.Items[i].RevealedIn != ff.Items[i].RevealedIn {
			t.Errorf("条目 %d 往返丢字段:\n got %+v\nwant %+v", i, back.Items[i], ff.Items[i])
		}
	}
	// 新增可选字段在旧数据上不得被写成非零值（omitempty 生效）。
	if strings.Contains(string(out), "target_resolve_in") {
		t.Errorf("旧数据写回不应凭空产出 target_resolve_in: %s", out)
	}
}

func TestForeshadow_V2FieldsRoundTrip(t *testing.T) {
	yes := true
	f := Foreshadow{
		ID: "planted_015_9c1d", Category: ForeshadowMystery,
		Title: "绿头发的视觉符号", Description: "血脉伏笔",
		HintText: "鬓角有一缕绿", ResolutionText: "血脉揭晓",
		SourceType: ForeshadowSourceAnalysis, SourceMemoryID: "planted_015_9c1d",
		PlantedIn: "015.md", TargetResolveIn: "030.md", RevealedIn: "",
		Status:     ForeshadowPlanted,
		Importance: 0.8, Strength: 8, Subtlety: 7,
		IsLongTerm:         true,
		RelatedCharacters:  []string{"林雪"},
		RelatedForeshadows: []string{"planted_001_a3f9c2b4"},
		Tags:               []string{"身世", "血脉"},
		Notes:              "创作用", ResolutionNotes: "血脉揭晓时回收",
		AutoRemind: &yes, RemindBeforeChapters: 5, IncludeInContext: &yes,
		CreatedAt: "2026-01-19T10:05:40Z", UpdatedAt: "2026-01-19T10:05:40Z",
		PlantedAt: "2026-01-19T10:05:40Z",
	}
	raw, err := json.Marshal(f)
	if err != nil {
		t.Fatal(err)
	}
	var back Foreshadow
	if err := json.Unmarshal(raw, &back); err != nil {
		t.Fatal(err)
	}
	if back.TargetResolveIn != "030.md" || back.Importance != 0.8 || back.Strength != 8 || back.Subtlety != 7 {
		t.Errorf("v2 字段往返失真: %+v", back)
	}
	if back.AutoRemind == nil || !*back.AutoRemind {
		t.Error("auto_remind 指针语义丢失")
	}
	if len(back.RelatedForeshadows) != 1 || back.RelatedForeshadows[0] != "planted_001_a3f9c2b4" {
		t.Errorf("伏笔链丢失: %+v", back.RelatedForeshadows)
	}
}

func TestForeshadowStatus_WireValues(t *testing.T) {
	// 常量字面量必须保持与 v1 一致：存量 foreshadows.json 里存的就是这些字符串。
	cases := map[ForeshadowStatus]string{
		ForeshadowPending:   "pending",
		ForeshadowPlanted:   "planted",
		ForeshadowHinted:    "hinted",
		ForeshadowRevealed:  "revealed",
		ForeshadowResolved:  "resolved", // 读取别名
		ForeshadowPartial:   "partially_resolved",
		ForeshadowAbandoned: "abandoned",
	}
	for got, want := range cases {
		if string(got) != want {
			t.Errorf("伏笔状态常量 = %q, want %q", got, want)
		}
	}
}

// ── 角色：向后兼容 ────────────────────────────────────────────

const legacyCharactersJSON = `{
  "characters": [
    {
      "id": "c1",
      "name": "林雪",
      "role_type": "protagonist",
      "gender": "女",
      "status": "Alive",
      "notes": "剑修",
      "portrait_url": "data:image/png;base64,AAAA"
    }
  ],
  "organizations": [
    {"id": "o1", "name": "青云宗", "type": "门派", "power_level": "一流", "members": ["c1"]}
  ],
  "relationships": [
    {"from_id": "c1", "to_id": "c2", "relation_type": "friend", "intimacy": 30}
  ]
}`

func TestCharacterFile_LegacyJSONParses(t *testing.T) {
	var cf CharacterFile
	if err := json.Unmarshal([]byte(legacyCharactersJSON), &cf); err != nil {
		t.Fatalf("旧 characters.json 解析失败: %v", err)
	}
	c := cf.Characters[0]
	if c.Name != "林雪" || c.Status != "Alive" || c.PortraitURL == "" {
		t.Fatalf("既有字段解析错位: %+v", c)
	}
	// 新增字段零值（缺省）。
	if c.StatusChangedChapter != 0 || c.CurrentState != "" || c.StateUpdatedChapter != 0 ||
		c.MainCareerID != "" || c.MainCareerStage != 0 || len(c.SubCareers) != 0 {
		t.Errorf("旧数据新增字段应为零值: %+v", c)
	}
	org := cf.Organizations[0]
	if org.PowerLevel != "一流" || len(org.Members) != 1 {
		t.Errorf("组织既有字段丢失: %+v", org)
	}
	if org.MemberList != nil || org.PowerValue != 0 {
		t.Errorf("组织新增字段应为零值: %+v", org)
	}
	rel := cf.Relationships[0]
	if rel.Intimacy != 30 || rel.RelationType != "friend" {
		t.Errorf("关系既有字段丢失: %+v", rel)
	}
	if rel.Status != "" || len(rel.History) != 0 {
		t.Errorf("关系新增字段应为零值: %+v", rel)
	}
}

func TestCharacterFile_NewFieldsRoundTripAndOmitOld(t *testing.T) {
	cf := CharacterFile{
		Characters: []Character{{
			ID: "c1", Name: "林雪", RoleType: "protagonist", Status: "Alive",
			StatusChangedChapter: 12, CurrentState: "心怀戒备", StateUpdatedChapter: 12,
			MainCareerID: "career_sword", MainCareerStage: 3,
			SubCareers: []CharacterCareerRef{{CareerID: "career_alchemy", Stage: 1, UpdatedChapter: 9}},
		}},
		Organizations: []Organization{{
			ID: "o1", Name: "青云宗", PowerLevel: "一流",
			PowerValue: 72, MemberList: []OrgMember{{CharacterID: "c1", Position: "外门弟子", Status: "active", Loyalty: 60}},
		}},
		Relationships: []Relationship{{
			FromID: "c1", ToID: "c2", RelationType: "friend", Intimacy: 40,
			Status: "active", History: []RelChange{{Chapter: 12, Description: "并肩作战"}},
		}},
	}
	raw, err := json.Marshal(cf)
	if err != nil {
		t.Fatal(err)
	}
	var back CharacterFile
	if err := json.Unmarshal(raw, &back); err != nil {
		t.Fatal(err)
	}
	if back.Characters[0].StatusChangedChapter != 12 || back.Characters[0].MainCareerStage != 3 {
		t.Errorf("角色水位字段往返失真: %+v", back.Characters[0])
	}
	if len(back.Characters[0].SubCareers) != 1 || back.Characters[0].SubCareers[0].UpdatedChapter != 9 {
		t.Errorf("副职业引用往返失真: %+v", back.Characters[0].SubCareers)
	}
	if back.Organizations[0].PowerValue != 72 || len(back.Organizations[0].MemberList) != 1 {
		t.Errorf("组织 v2 字段往返失真: %+v", back.Organizations[0])
	}
	if back.Relationships[0].Status != "active" || len(back.Relationships[0].History) != 1 {
		t.Errorf("关系 v2 字段往返失真: %+v", back.Relationships[0])
	}
}

// ── worldview.json 零迁移（方案 C 只是新增 section）──────────

func TestWorldviewFile_LegacyJSONParsesAndCareersSectionIsOptional(t *testing.T) {
	legacy := `{"sections":[{"id":"era","title":"时代背景","content":"近未来","order":1}]}`
	var wf WorldviewFile
	if err := json.Unmarshal([]byte(legacy), &wf); err != nil {
		t.Fatalf("旧 worldview.json 解析失败: %v", err)
	}
	for _, s := range wf.Sections {
		if s.ID == "careers" {
			t.Error("旧数据不应凭空出现 careers section")
		}
	}
	// 职业树只是 worldview.json 里可选的一个 section（id 固定为 careers）。
	wf.Sections = append(wf.Sections, WorldviewSection{
		ID: "careers", Title: "职业体系", Content: "3 主 2 副", Order: 9,
	})
	raw, err := json.Marshal(&wf)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(raw), `"id":"careers"`) {
		t.Errorf("careers section 未落盘: %s", raw)
	}
}

// ── 落盘兼容：真实文件级往返（含未知字段不丢）───────────────

func TestForeshadowFile_UnknownFieldsAreIgnoredNotFatal(t *testing.T) {
	raw := `{"schema_version":2,"items":[{"id":"a","description":"d","planted_in":"001.md","status":"resolved","unknown_future_field":123}]}`
	var ff ForeshadowFile
	if err := json.Unmarshal([]byte(raw), &ff); err != nil {
		t.Fatalf("含未知字段的 JSON 必须可解析（前向兼容）: %v", err)
	}
	if ff.SchemaVersion != 2 || len(ff.Items) != 1 || ff.Items[0].Status != ForeshadowResolved {
		t.Errorf("解析结果异常: %+v", ff)
	}
}

func TestForeshadowFile_WriteReadViaDisk(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "foreshadows.json")
	original := []byte(legacyForeshadowsJSON)
	if err := os.WriteFile(path, original, 0o644); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var ff ForeshadowFile
	if err := json.Unmarshal(data, &ff); err != nil {
		t.Fatalf("磁盘旧文件读取失败: %v", err)
	}
	out, err := json.MarshalIndent(&ff, "", "  ")
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, out, 0o644); err != nil {
		t.Fatal(err)
	}
	again, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var ff2 ForeshadowFile
	if err := json.Unmarshal(again, &ff2); err != nil {
		t.Fatalf("写回后再读失败: %v", err)
	}
	if len(ff2.Items) != 2 || ff2.Items[0].ID != ff.Items[0].ID {
		t.Errorf("磁盘往返丢条目: %+v", ff2)
	}
}
