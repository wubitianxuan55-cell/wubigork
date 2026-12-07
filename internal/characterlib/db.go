package characterlib

import (
	"database/sql"
	"fmt"
	"log/slog"

	gaedb "github.com/gaea/gaea/internal/gaea/db"
)

// GetDatabase 获取或创建指定 dataDir 的 characterlib.db 连接（单例）。池机制
// 单源在 internal/gaea/db 的 OpenSingleton（2026-12 审计 SC1-11）；这里只留
// 库名、建表与 V2/V3 迁移，失败语义不变（返回 nil，调用方按禁用处理）。
func GetDatabase(dataDir string) *sql.DB {
	if dataDir == "" {
		return nil
	}
	db, err := gaedb.OpenSingleton(dataDir, "characterlib.db", func(d *sql.DB) error {
		if _, err := d.Exec(SchemaV1); err != nil {
			return err
		}
		if err := migrateSchemaV2(d); err != nil {
			return fmt.Errorf("SchemaV2: %w", err)
		}
		return migrateSchemaV3(d)
	})
	if err != nil {
		slog.Error("[characterlib-db] 打开数据库失败", "error", err)
		return nil
	}
	return db
}

// migrateSchemaV2 幂等迁移（v4.3g 角色参考图/画廊图）：
// characters 表补 reference_images / gallery_images 两列（JSON []string），
// 检查列是否已存在，不存在才 ALTER TABLE ADD COLUMN；旧行回填默认 '[]'。
// 重复执行安全：已存在列直接跳过。
func migrateSchemaV2(db *sql.DB) error {
	has, err := hasColumn(db, "characters", "reference_images")
	if err != nil {
		return err
	}
	if !has {
		if _, err := db.Exec(`ALTER TABLE characters ADD COLUMN reference_images TEXT NOT NULL DEFAULT '[]'`); err != nil {
			return fmt.Errorf("新增 reference_images 列失败: %w", err)
		}
	}
	has, err = hasColumn(db, "characters", "gallery_images")
	if err != nil {
		return err
	}
	if !has {
		if _, err := db.Exec(`ALTER TABLE characters ADD COLUMN gallery_images TEXT NOT NULL DEFAULT '[]'`); err != nil {
			return fmt.Errorf("新增 gallery_images 列失败: %w", err)
		}
	}
	// v4.411 一致性评分写回：与 reference_images 索引对齐的 JSON []int（0=未评分）。
	has, err = hasColumn(db, "characters", "reference_scores")
	if err != nil {
		return err
	}
	if !has {
		if _, err := db.Exec(`ALTER TABLE characters ADD COLUMN reference_scores TEXT NOT NULL DEFAULT '[]'`); err != nil {
			return fmt.Errorf("新增 reference_scores 列失败: %w", err)
		}
	}
	return nil
}

// migrateSchemaV3 幂等迁移（角色音色预设）：characters 表补 tts_voice_id /
// tts_desc / tts_line 三列（TEXT，空串=未设置）。voiceId=breeze 克隆音色 id，
// desc=音色描述（design 模式）；两列独立回退，均空时合成走全局缺省链。
// tts_line=专属语音台词（档案试听段念的台词，空时前端按对话样本/问候回退）。
func migrateSchemaV3(db *sql.DB) error {
	for _, col := range []string{"tts_voice_id", "tts_desc", "tts_line"} {
		has, err := hasColumn(db, "characters", col)
		if err != nil {
			return err
		}
		if !has {
			if _, err := db.Exec(`ALTER TABLE characters ADD COLUMN ` + col + ` TEXT NOT NULL DEFAULT ''`); err != nil {
				return fmt.Errorf("新增 %s 列失败: %w", col, err)
			}
		}
	}
	return nil
}

// hasColumn 检查表是否存在指定列（PRAGMA table_info）。
func hasColumn(db *sql.DB, table, column string) (bool, error) {
	rows, err := db.Query("PRAGMA table_info(" + table + ")")
	if err != nil {
		return false, err
	}
	defer func() { _ = rows.Close() }()
	for rows.Next() {
		var cid int
		var name, ctype string
		var notnull, pk int
		var dflt sql.NullString
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dflt, &pk); err != nil {
			return false, err
		}
		if name == column {
			return true, nil
		}
	}
	return false, rows.Err()
}

// CloseDatabase 关闭连接并清理 WAL。
func CloseDatabase(dataDir string) error {
	if err := gaedb.CloseSingleton(dataDir, "characterlib.db"); err != nil {
		return fmt.Errorf("关闭 characterlib.db 失败: %w", err)
	}
	return nil
}

// SchemaV1 统一角色表 + 项目关联表。
const SchemaV1 = `
CREATE TABLE IF NOT EXISTS characters (
	id               TEXT PRIMARY KEY,
	name             TEXT NOT NULL,
	kind             TEXT NOT NULL DEFAULT 'custom',
	gender           TEXT NOT NULL DEFAULT '',
	age              TEXT NOT NULL DEFAULT '',
	tags             TEXT NOT NULL DEFAULT '[]',
	portrait_url     TEXT NOT NULL DEFAULT '',
	role_type        TEXT NOT NULL DEFAULT '',
	personality      TEXT NOT NULL DEFAULT '',
	background       TEXT NOT NULL DEFAULT '',
	appearance       TEXT NOT NULL DEFAULT '',
	figure           TEXT NOT NULL DEFAULT '',
	motivation       TEXT NOT NULL DEFAULT '',
	arc              TEXT NOT NULL DEFAULT '',
	status           TEXT NOT NULL DEFAULT '',
	notes            TEXT NOT NULL DEFAULT '',
	dialogue_samples TEXT NOT NULL DEFAULT '[]',
	chat_enabled     INTEGER NOT NULL DEFAULT 0,
	dims             TEXT NOT NULL DEFAULT '{"T":50,"I":50,"S":50,"O":50,"R":50}',
	voice_guide      TEXT NOT NULL DEFAULT '',
	behavior_rules   TEXT NOT NULL DEFAULT '',
	emotion_logic    TEXT NOT NULL DEFAULT '',
	hidden_persona   TEXT NOT NULL DEFAULT '',
	assistant_id     TEXT NOT NULL DEFAULT '',
	hidden           INTEGER NOT NULL DEFAULT 0,
	created_at       TEXT NOT NULL,
	updated_at       TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS project_characters (
	project_id      TEXT NOT NULL,
	character_id    TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
	role_in_project TEXT NOT NULL DEFAULT '',
	arc_state       TEXT NOT NULL DEFAULT '',
	status          TEXT NOT NULL DEFAULT '',
	joined_at       TEXT NOT NULL,
	PRIMARY KEY (project_id, character_id)
);
CREATE INDEX IF NOT EXISTS idx_chars_name ON characters(name);
CREATE INDEX IF NOT EXISTS idx_chars_kind ON characters(kind);
CREATE INDEX IF NOT EXISTS idx_chars_chat ON characters(chat_enabled);
`
