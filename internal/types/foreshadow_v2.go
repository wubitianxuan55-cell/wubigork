package types

// ── 伏笔（foreshadows.json 的落盘形状）────────────────────────
//
// 状态是并集 6 态 + 1 个读取别名（resolved = revealed，外部数据的写法）；wire
// 值保持 gaea 原生口径，回收统一记 "revealed"。零破坏约束：既有字段名 / 类型
// 不动，新增字段一律 omitempty；旧 foreshadows.json（只有 id / category /
// description / planted_in / revealed_in / status / is_long_term 七键）必须
// 原样解析成功——见 compat_test.go。
//
// 小说板块退役后本文件已无读写方：建项目仍落一份空的 foreshadows.json，类型
// 保留只为落盘形状完整。状态归一化 / 校验 / 紧急度投影 / 歧义上报等行为函数
// 于 2026-12-06 审计 SC1-03 清掉。

// ForeshadowStatus 伏笔状态。
//
// 并集 6 态（写入口径）：
//
//	pending            已规划未埋入
//	planted            已埋入
//	hinted             已暗示（gaea 原生，语义介于 pending/planted 之间）
//	revealed           已回收（gaea 原生 wire 值，写入统一用它）
//	partially_resolved 部分回收
//	abandoned          已废弃
//
// 另有 1 个**兼容别名**（仅出现在读取的外部数据里）：
//
//	resolved           MuMu/外部数据对「已回收」的写法，与 revealed 同义
type ForeshadowStatus string

const (
	// ForeshadowPending 已规划未埋入（MuMu 创建时的初始态）。
	ForeshadowPending ForeshadowStatus = "pending"
	// ForeshadowPlanted 已埋入。
	ForeshadowPlanted ForeshadowStatus = "planted"
	// ForeshadowHinted 已暗示（gaea 原生态，并集保留）。
	ForeshadowHinted ForeshadowStatus = "hinted"
	// ForeshadowRevealed 已回收（★ 写入口径：gaea v1 起的 wire 值）。
	//
	// 注意：该常量字面量必须保持 "revealed"——存量 foreshadows.json 里存的就是
	// 这个字符串，改名即静默读空。
	ForeshadowRevealed ForeshadowStatus = "revealed"
	// ForeshadowResolved 兼容别名：外部数据（MuMu）用 "resolved" 表达同一状态，
	// 读取时与 ForeshadowRevealed 同义。
	ForeshadowResolved ForeshadowStatus = "resolved"
	// ForeshadowPartial 部分回收。
	ForeshadowPartial ForeshadowStatus = "partially_resolved"
	// ForeshadowAbandoned 已废弃。
	ForeshadowAbandoned ForeshadowStatus = "abandoned"
)

// ForeshadowCategory 伏笔分类（7 值）。用无类型字符串常量表达值域：
// Foreshadow.Category 的字段类型保持 `string`（v1 原样）不改成命名类型，常量
// 既可赋给 string 字段也可比较。存量数据兼有 gaea 4 值（character / plot /
// world / relationship）与 v2 7 值。
const (
	ForeshadowIdentity     = "identity"     // 身世
	ForeshadowMystery      = "mystery"      // 悬念
	ForeshadowItem         = "item"         // 物品
	ForeshadowRelationship = "relationship" // 关系
	ForeshadowEvent        = "event"        // 事件
	ForeshadowAbility      = "ability"      // 能力
	ForeshadowProphecy     = "prophecy"     // 预言
)

// ForeshadowSourceType 伏笔来源，驱动清理语义。
type ForeshadowSourceType string

const (
	// ForeshadowSourceAnalysis 分析提取（可再生副产物，重分析时可批量删）。
	ForeshadowSourceAnalysis ForeshadowSourceType = "analysis"
	// ForeshadowSourceManual 手动登记（作者资产，只重置不删）。
	ForeshadowSourceManual ForeshadowSourceType = "manual"
)

// Foreshadow 伏笔追踪条目 v2。
//
// 字段增删遵循两条硬约束（handoff §2-3 / §4-4）：
//   - 既有字段名与类型不改动（id/category/description/planted_in/revealed_in/status/is_long_term）；
//   - 新增字段一律可选（omitempty），旧 JSON 缺省即零值。
type Foreshadow struct {
	// ── 标识（沿用 gaea 原生）──
	ID       string `json:"id"`       // stable_id = sha256(category+chapterFile+description)[:8]
	Category string `json:"category"` // ★ 字段类型保持 string（v1 兼容）；v2 值域扩为 7 值

	// ── 文本（MuMu: title / content / hint_text / resolution_text）──
	Title          string `json:"title,omitempty"`           // ≤200 字
	Description    string `json:"description"`               // ★ 既有字段名不改，= MuMu 的 content
	HintText       string `json:"hint_text,omitempty"`       // 埋入时的暗示文本（原文摘录）
	ResolutionText string `json:"resolution_text,omitempty"` // 回收时的揭示文本（原文摘录）

	// ── 来源 ──
	SourceType     ForeshadowSourceType `json:"source_type,omitempty"`         // analysis / manual
	SourceMemoryID string               `json:"source_memory_id,omitempty"`    // = 稳定 ID（幂等去重键）
	SourceAnalysis string               `json:"source_analysis_ref,omitempty"` // 分析记录引用（可选）

	// ── 章节关联（用章节文件名，非 ID —— 与 gaea 一致）──
	PlantedIn       string `json:"planted_in"`                  // ★ 既有，埋入章文件名
	TargetResolveIn string `json:"target_resolve_in,omitempty"` // 计划回收章文件名（★ 本域最大增量）
	RevealedIn      string `json:"revealed_in,omitempty"`       // ★ 既有，实际回收章文件名

	// ── 状态 ──
	Status ForeshadowStatus `json:"status"`

	// ── 评分（新增）──
	Importance float64 `json:"importance,omitempty"` // 0.0-1.0，缺省语义为 0.5
	Strength   int     `json:"strength,omitempty"`   // 1-10，缺省语义为 5
	Subtlety   int     `json:"subtlety,omitempty"`   // 1-10，缺省语义为 5

	// ── 长线 ──
	IsLongTerm bool `json:"is_long_term"` // ★ 既有；口径 = 跨越 10 章（与 stale 阈值同源，不另立第二套）

	// ── 关联（新增）──
	RelatedCharacters  []string `json:"related_characters,omitempty"`
	RelatedForeshadows []string `json:"related_foreshadow_ids,omitempty"` // 伏笔链
	Tags               []string `json:"tags,omitempty"`

	// ── 备注（新增）──
	Notes           string `json:"notes,omitempty"`            // 创作备注（仅作者可见）
	ResolutionNotes string `json:"resolution_notes,omitempty"` // 回收方式说明

	// ── 注入控制（新增；bool 用指针以区分「未设置」与「显式 false」）──
	AutoRemind           *bool `json:"auto_remind,omitempty"`            // 缺省语义 true
	RemindBeforeChapters int   `json:"remind_before_chapters,omitempty"` // 缺省语义 5，1..20
	IncludeInContext     *bool `json:"include_in_context,omitempty"`     // 缺省语义 true

	// ── 时间戳（新增，ISO8601 字符串，与 gaea 其它文件一致用 string 不用 time.Time）──
	CreatedAt  string `json:"created_at,omitempty"`
	UpdatedAt  string `json:"updated_at,omitempty"`
	PlantedAt  string `json:"planted_at,omitempty"`
	ResolvedAt string `json:"resolved_at,omitempty"`
}

// ForeshadowFile foreshadows.json 完整结构。
//
// v1 兼容：Items 字段名不变。SchemaVersion 新增且 omitempty：旧文件缺省为 0，
// 读取层应把 0 视为 v1、2 视为 v2，不得因缺该字段而拒绝加载。
type ForeshadowFile struct {
	SchemaVersion int          `json:"schema_version,omitempty"` // v2 = 2；缺省（0）视为 v1
	Items         []Foreshadow `json:"items"`
}
