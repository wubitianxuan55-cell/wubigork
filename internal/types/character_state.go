package types

// character_state.go — characters.json 里角色 / 组织 / 关系三张表的 v2 扩展
// 字段所用的三个载荷类型：职业引用（Character.SubCareers）、组织成员关系
// （Organization.MemberList）、关系变更时间线（Relationship.History）。
//
// 这三个类型只是落盘字段的形状。推进它们的逻辑（章节分析差分、水位守卫、
// 亲密度钳制、职业树解析与标签渲染）随小说板块退役已无消费方，2026-12-06
// 审计 SC1-03 清掉；类型本身保留，否则存量 characters.json 里的 sub_careers /
// member_list / history 三键会在读改写时被洗掉。

// CharacterCareerRef 角色对职业的单条引用（主/副职业共用）。
//
// UpdatedChapter 是本契约的**关键增量**：职业阶段的水位守卫。
// 归还/推进阶段的实现必须以 `chapterNum >= UpdatedChapter` 为前提，
// 否则视为重放旧章节，直接跳过（MuMu 无此守卫 → 重跑低章节重复升阶）。
type CharacterCareerRef struct {
	CareerID string `json:"career_id"`
	Stage    int    `json:"stage"`
	// UpdatedChapter 该阶段最后一次推进的章号（水位）。0 = 未记录（视为最低水位）。
	UpdatedChapter int `json:"updated_chapter,omitempty"`
	// CareerName 冗余快照，便于前端在 worldview.json 缺失时仍可显示。
	CareerName string `json:"career_name,omitempty"`
}

// OrgMember 组织成员关系（取代只增不减的 member_count）。
type OrgMember struct {
	CharacterID string `json:"character_id"`
	Position    string `json:"position"`
	Rank        int    `json:"rank"`
	Status      string `json:"status"`              // active / retired / expelled / deceased
	Loyalty     int    `json:"loyalty"`             // 0..100，缺省语义 50
	JoinedAt    string `json:"joined_at,omitempty"` // "第N章"
	LeftAt      string `json:"left_at,omitempty"`
	// UpdatedChapter 成员状态水位（同职业守卫口径）。
	UpdatedChapter int    `json:"updated_chapter,omitempty"`
	Notes          string `json:"notes,omitempty"`
}

// RelChange 关系变更时间线的一条。
type RelChange struct {
	Chapter     int    `json:"chapter"`
	Description string `json:"description"`
}
