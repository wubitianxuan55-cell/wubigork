// Package chat — 聊天板块统一会话存储（话题 + 消息，SQLite）。
package chat

import (
	"database/sql"
	"fmt"
	"log/slog"

	gaedb "github.com/gaea/gaea/internal/gaea/db"
)

// GetDatabase 获取或创建指定 dataDir 的 chat.db 连接（单例）。池机制单源在
// internal/gaea/db 的 OpenSingleton（2026-12 审计 SC1-11：chat / characterlib
// 两份逐字副本收敛）；这里只留库名、建表与失败语义（失败返回 nil，调用方按
// 禁用处理）。
func GetDatabase(dataDir string) *sql.DB {
	if dataDir == "" {
		return nil
	}
	db, err := gaedb.OpenSingleton(dataDir, "chat.db", func(d *sql.DB) error {
		_, err := d.Exec(SchemaV1)
		return err
	})
	if err != nil {
		slog.Error("[chat-db] 打开数据库失败", "error", err)
		return nil
	}
	return db
}

// CloseDatabase 关闭连接并清理 WAL。
func CloseDatabase(dataDir string) error {
	if err := gaedb.CloseSingleton(dataDir, "chat.db"); err != nil {
		return fmt.Errorf("关闭 chat.db 失败: %w", err)
	}
	return nil
}

// SchemaV1 话题 + 消息表（foreign_keys=ON 级联删除）。
const SchemaV1 = `
CREATE TABLE IF NOT EXISTS chat_topics (
	id         TEXT PRIMARY KEY,
	title      TEXT NOT NULL,
	mode       TEXT NOT NULL DEFAULT 'plain',
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chat_messages (
	id         INTEGER PRIMARY KEY AUTOINCREMENT,
	topic_id   TEXT NOT NULL REFERENCES chat_topics(id) ON DELETE CASCADE,
	role       TEXT NOT NULL,
	content    TEXT NOT NULL,
	extra      TEXT NOT NULL DEFAULT '',
	seq        INTEGER NOT NULL,
	created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_topic ON chat_messages(topic_id, seq);
`
