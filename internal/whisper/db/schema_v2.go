// Package db — Schema V2: 增量迁移 V1 → V2
// 新增对话追踪 + OpenForU
// 100% 对齐 ackem src/main/db/schemaV2.ts
package db

// SchemaV2 原含知识图谱（knowledge_triples）与两张全文搜索虚拟表；2026-11-29
// 记忆体系重建时随人格记忆退役，不再建表。
const SchemaV2 = `
CREATE TABLE IF NOT EXISTS turn_traces (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  date       TEXT NOT NULL,
  trace_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS diary (
  date      TEXT PRIMARY KEY,
  content   TEXT NOT NULL,
  meta_json TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS openforu_workspaces (
  id         TEXT PRIMARY KEY,
  data_json  TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS openforu_sessions (
  id         TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  data_json  TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS openforu_runs (
  id         TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  data_json  TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shared_events (
  id         TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  data_json  TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`
