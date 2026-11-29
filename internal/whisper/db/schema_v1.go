// Package db — Schema V1: 初始建表
// 100% 对齐 ackem src/main/db/schemaV1.ts
package db

// SchemaV1 初始建表 — 核心表
//
// 2026-11-29 记忆体系重建：人格记忆退役，V1 原建的 memory_facts / episodes /
// procedural_habits 三张表不再建。存量库里的旧表原样保留、不再读写（清理另行
// 确认）；长期记忆统一在 mnemo（%APPDATA%\gaea\memory\chat）。
const SchemaV1 = `
CREATE TABLE IF NOT EXISTS schema_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS companion_state (
  session_id TEXT PRIMARY KEY,
  version    TEXT NOT NULL,
  state_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_history (
  session_id TEXT PRIMARY KEY,
  rows_json  TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kv_store (
  namespace  TEXT NOT NULL,
  key        TEXT NOT NULL,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (namespace, key)
);
`
