package db

// SchemaV11 原为「FTS 表独立化重建」（memory_facts_fts / episodes_fts）。2026-11-29
// 记忆体系重建：人格记忆退役，本迁移留空、只升版本号；存量库里若还留着这两张
// 虚拟表也不再被查询。
const SchemaV11 = ``
