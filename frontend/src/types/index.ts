/** gaea 共享前端类型 */

// ── 大纲 ────────────────────────────────────────────────
export interface OutlineNode {
  id: string
  parent_id?: string
  title: string
  summary: string
  status: string
  order_index: number
  key_points?: string[]
  characters?: string[]
  scene_ideas?: string[]
  emotion?: string
  chapter_file?: string
  branch?: string       // 分支字母: "a"/"b"/"c"
  children?: OutlineNode[]
}

// ── 角色 ────────────────────────────────────────────────
export interface CharacterData {
  id: string
  name: string
  role_type: string
  gender: string
  age: string
  personality: string
  background: string
  appearance: string
  figure: string
  motivation: string
  arc: string
  status: string
  /** 与主角的关系（v4.454 项目级字段：2-8 字短语，AI 可随机生成） */
  protagonist_relation?: string
  /** 注入模式（阶段八 8.1 项目级字段：""=检测注入 / always / muted / never） */
  inject_mode?: string
  /** 别名（外号/敬称），检测命中与名字同权 */
  aliases?: string[]
  /** 排除词：命中串只是排除词子串时不触发 */
  exclude_hits?: string[]
  /** 状态演进（阶段八 8.2 项目级字段：锚点=章节的状态版本列表） */
  progressions?: CharacterProgressionData[]
  portrait_url?: string
  // ── v2 状态机（t5；GetCharacters 已返回，前端此前未消费）──
  current_state?: string
  main_career_id?: string
  main_career_stage?: number
  sub_careers?: CareerRefData[]
}

export interface CareerRefData {
  career_id: string
  career_name?: string
  stage: number
  updated_chapter?: number
}

/** 单条状态演进（阶段八 8.2）：自 chapter 章起生效；field 空=增补，白名单字段=替换 */
export interface CharacterProgressionData {
  chapter: number
  field?: string
  text: string
  note?: string
}

export interface OrganizationData {
  id: string
  name: string
  type: string
  description: string
  power_level: string
  location?: string
  motto?: string
  members?: string[]
  member_list?: { character_id: string; position?: string; rank?: number; status?: string; loyalty?: number }[]
}

export interface RelationshipData {
  from_id: string
  to_id: string
  relation_type: string
  description: string
  intimacy: number
}

// ── 世界观 ──────────────────────────────────────────────
export interface WorldviewSectionData {
  id: string
  title: string
  content: string
  order: number
}

export interface ConsistencyIssueData {
  severity: string // error | warning | info
  section: string
  description: string
  suggestion: string
}

export interface ConsistencyReportData {
  issues: ConsistencyIssueData[]
  overall_note: string
}

// ── 书架 ────────────────────────────────────────────────
/** BrainstormIdea — AI 脑暴生成的小说创意 */
export interface BrainstormIdea {
  id: number
  title: string
  pitch: string
  conflict: string
  audience: string
  tags: string[]
}
