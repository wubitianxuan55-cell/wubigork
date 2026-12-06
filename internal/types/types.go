package types

import "time"

// 本文件是项目固定资产（project.json / worldview.json / characters.json /
// outline.json）的落盘形状。小说板块 2026-11-15 退役后，这些文件只剩角色库
// 「加入项目」链与建项目在读改写：字段一律不删——结构体少一个字段，读改写
// 就会把用户存量文件里的对应键洗掉。章节摘要 / 场景 / 快照 / Lorebook /
// ProjectContext 与 PromptView 等已无消费方的类型和方法，于 2026-12-06 审计
// SC1-03 清掉。

// ── 项目元信息 ──────────────────────────────────────────────

// ProjectMeta 项目元信息，对应 project.json
type ProjectMeta struct {
	SchemaVersion int       `json:"schema_version"`
	Title         string    `json:"title"`
	Genre         string    `json:"genre"`
	Style         string    `json:"style"`
	Author        string    `json:"author,omitempty"` // 作者名，导出（EPUB 等）使用；未配置时导出端回退品牌名
	Description   string    `json:"description,omitempty"`
	Mature        string    `json:"mature,omitempty"` // 成人向档位：sensual（含蓄）/ explicit（直白）；空=非成人向（生成链按此注入亲密戏工艺区段）
	CreatedAt     time.Time `json:"created_at"`
	LastOpenedAt  time.Time `json:"last_opened_at"`
	WordCount     int       `json:"word_count"`
	Version       int       `json:"version"`
}

// ── 世界观 ──────────────────────────────────────────────────

// WorldviewSection 世界观的一个维度
type WorldviewSection struct {
	ID      string `json:"id"`      // 唯一标识，如 era / geography / factions
	Title   string `json:"title"`   // 显示名称，如 "时代背景"
	Content string `json:"content"` // 该维度的 markdown 内容
	Order   int    `json:"order"`   // 排序序号
}

// WorldviewFile worldview.json 完整文件结构
type WorldviewFile struct {
	Sections []WorldviewSection `json:"sections"`
}

// ToMarkdown 将结构化世界观编译为 markdown
func (wf *WorldviewFile) ToMarkdown() string {
	var s string
	for _, sec := range wf.Sections {
		if sec.Content == "" {
			continue
		}
		s += "## " + sec.Title + "\n\n" + sec.Content + "\n\n"
	}
	return s
}

// ── 角色与组织 ──────────────────────────────────────────────

// Character 角色定义，对应 characters.json 中一条
type Character struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	RoleType    string `json:"role_type"` // protagonist / antagonist / supporting / minor
	Gender      string `json:"gender,omitempty"`
	Age         string `json:"age,omitempty"`
	Personality string `json:"personality,omitempty"`
	Background  string `json:"background,omitempty"`
	Appearance  string `json:"appearance,omitempty"`
	Figure      string `json:"figure,omitempty"` // 身材体型
	Motivation  string `json:"motivation,omitempty"`
	Arc         string `json:"arc,omitempty"` // 角色弧光轨迹
	Status      string `json:"status"`        // Alive / Dead / Missing / Transformed
	Notes       string `json:"notes,omitempty"`
	// 与主角的关系（v4.454）：2-8 字关系短语（如 师妹/宿敌/结拜兄弟），项目级
	// 字段——通用角色库不固化关系，只落本书 characters.json。AI 可随机生成
	// （范围：全部/剩余全部/个人），并注入章节生成的角色名册。
	ProtagonistRelation string `json:"protagonist_relation,omitempty"`
	// ── 注入配置（阶段八 8.1，docs/archive/gaea-longterm-plan-2026-10.md）──
	// 项目级字段（角色库不承载，同步/AI 补全链路按 v4.454 同款回带）。
	// InjectMode 四态："" 默认=检测注入（本章计划/大纲/剧情要求文本命中名字或
	// 别名才升全量档案行）；"always"=恒注入；"muted"=检测不注入（命中也不升档，
	// 仅名册备查）；"never"=不渲染。未知值按 "" 处理。
	InjectMode string `json:"inject_mode,omitempty"`
	// Aliases 别名（外号/敬称），检测命中与名字同权；ExcludeHits 排除词
	// （命中串只作为排除词子串出现时不触发，如「老王」排除「王爷」误命中）。
	Aliases     []string `json:"aliases,omitempty"`
	ExcludeHits []string `json:"exclude_hits,omitempty"`
	// Progressions 状态演进（阶段八 8.2，NovelCrafter Progressions 同型）：锚点=
	// 章号的状态版本列表。注入按当前章取「锚点 ≤ 当前章」的最新状态——同一
	// 字段多次声明取章号最大者（同章取列表靠后者）；Field 为空或不在白名单
	// （personality/background/motivation/status）时按增补处理。项目级字段。
	Progressions []CharacterProgression `json:"progressions,omitempty"`
	PortraitURL  string                 `json:"portrait_url,omitempty"` // 角色剧照 URL 或 data URL

	// ── v2 状态机（全部可选 + omitempty，旧 characters.json 零迁移）──
	// 口径：docs/distill/05-character-career.md §7.1 与 09-impl-handoff.md §3-1/§3-2。
	// StatusChangedChapter 是存活状态的水位（本章号低于它时拒绝回退改写）；
	// StateUpdatedChapter 是心理/处境状态的水位。两者与职业的 UpdatedChapter
	// 一起构成「三态水位」，防止重跑低章节造成重复推进。
	StatusChangedChapter int    `json:"status_changed_chapter,omitempty"` // 存活状态最后一次变更章号
	CurrentState         string `json:"current_state,omitempty"`          // 心理/处境
	StateUpdatedChapter  int    `json:"state_updated_chapter,omitempty"`  // 心理状态最后一次变更章号
	// MainCareerID / MainCareerStage = 方案 C 的职业引用（不建 Career 模型，
	// 职业树承载于 worldview.json 的 id:"careers" section）。
	MainCareerID    string               `json:"main_career_id,omitempty"`
	MainCareerStage int                  `json:"main_career_stage,omitempty"`
	SubCareers      []CharacterCareerRef `json:"sub_careers,omitempty"`
}

// CharacterProgression 单条状态演进（阶段八 8.2）：自 Chapter 章起生效。
// Field 为空=纯增补（追加到档案行尾）；Field ∈ 白名单=替换该字段渲染值。
type CharacterProgression struct {
	Chapter int    `json:"chapter"`         // 锚点章号（≥1），自本章起生效
	Field   string `json:"field,omitempty"` // 替换目标字段；空=增补
	Text    string `json:"text"`            // 增补/替换文本
	Note    string `json:"note,omitempty"`  // 变更说明（可选，仅作者备注不进 prompt）
}

// Organization 组织/势力
type Organization struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Type        string   `json:"type,omitempty"` // 门派/国家/商会...
	Description string   `json:"description,omitempty"`
	PowerLevel  string   `json:"power_level,omitempty"` // 实力等级（既有，保留只读兼容）
	Location    string   `json:"location,omitempty"`
	Motto       string   `json:"motto,omitempty"`
	Members     []string `json:"members,omitempty"` // 成员角色 ID（既有，保留只读兼容）

	// ── v2 扩展（全部可选 + omitempty）──
	PowerValue       int         `json:"power_value,omitempty"`       // 0..100，分析驱动
	MemberList       []OrgMember `json:"member_list,omitempty"`       // 完整成员关系
	Destroyed        bool        `json:"destroyed,omitempty"`         // 是否已覆灭
	DestroyedChapter int         `json:"destroyed_chapter,omitempty"` // 覆灭章号
}

// Relationship 角色/组织之间的关系
type Relationship struct {
	FromID       string `json:"from_id"`
	ToID         string `json:"to_id"`
	RelationType string `json:"relation_type"` // friend / enemy / family / mentor / rival / lover / member / leader
	Description  string `json:"description,omitempty"`
	Intimacy     int    `json:"intimacy"` // -100(死敌) ~ 100(灵魂gaea)

	// ── v2 扩展（全部可选 + omitempty）──
	Status    string      `json:"status,omitempty"`     // active / broken / past / complicated
	StartedAt string      `json:"started_at,omitempty"` // "第N章" 或 ISO8601
	EndedAt   string      `json:"ended_at,omitempty"`
	History   []RelChange `json:"history,omitempty"` // 关系变更时间线
}

// CharacterFile characters.json 完整文件结构
type CharacterFile struct {
	Characters    []Character    `json:"characters"`
	Organizations []Organization `json:"organizations,omitempty"`
	Relationships []Relationship `json:"relationships,omitempty"`
}

// ── 大纲 ────────────────────────────────────────────────────

// OutlineNodeStatus 大纲节点的写作状态
type OutlineNodeStatus string

const (
	OutlinePlanned   OutlineNodeStatus = "planned"
	OutlineWriting   OutlineNodeStatus = "writing"
	OutlineDone      OutlineNodeStatus = "done"
	OutlineAbandoned OutlineNodeStatus = "abandoned"
)

// OutlineNode 大纲树节点，对应 outline.json 中的一条
type OutlineNode struct {
	ID          string            `json:"id"`
	ParentID    string            `json:"parent_id,omitempty"`
	Title       string            `json:"title"`
	Summary     string            `json:"summary"` // 本章计划：谁、在哪、发生什么
	SceneIdeas  []string          `json:"scene_ideas,omitempty"`
	Characters  []string          `json:"characters,omitempty"` // 出场角色 ID
	KeyPoints   []string          `json:"key_points,omitempty"`
	Emotion     string            `json:"emotion,omitempty"` // 本章情感基调
	Status      OutlineNodeStatus `json:"status"`
	ChapterFile string            `json:"chapter_file,omitempty"` // 对应 chapters/NNN.md 或 NNN{a,b,c}.md
	SceneRefs   []string          `json:"scene_refs,omitempty"`   // v4: 关联的场景 ID 列表
	OrderIndex  int               `json:"order_index"`
	Branch      string            `json:"branch,omitempty"` // 分支字母: ""=主线, "a"/"b"/"c"=分支
	Children    []OutlineNode     `json:"children,omitempty"`
}

// OutlineFile outline.json 完整文件结构
type OutlineFile struct {
	StoryThread string        `json:"story_thread,omitempty"` // 故事主线：核心冲突、叙事方向
	Nodes       []OutlineNode `json:"nodes"`
}
