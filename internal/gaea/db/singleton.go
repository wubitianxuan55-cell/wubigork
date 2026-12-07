package db

// singleton.go — SQLite 单例连接池的单一真相源（2026-12 审计 SC1-11）。
// chat / characterlib 的两份逐字副本收敛到这里；gaea/db 自身（Hephaestus，
// 放宽连接池 + user_version 迁移框架）与 whisper/db 暂不并入——同一骨架但
// 连接参数与迁移机制不同，硬并会搅在一起。
// 口径：WAL + synchronous=NORMAL + foreign_keys + busy_timeout=5000，
// MaxOpenConns=1（单写者；逐连接 _busy_timeout 兜底）。

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"sync"

	_ "modernc.org/sqlite"
)

var (
	singletons   = make(map[string]*sql.DB)
	singletonsMu sync.Mutex
)

// OpenSingleton 获取或创建 dataDir/fileName 的 SQLite 连接（单例：重复调用
// 返回同一连接）。dataDir 不存在则创建；migrate 在首次打开时执行（建表 /
// 迁移），失败关闭连接并返回错误，不入池。
func OpenSingleton(dataDir, fileName string, migrate func(*sql.DB) error) (*sql.DB, error) {
	if dataDir == "" || fileName == "" {
		return nil, fmt.Errorf("OpenSingleton: dataDir/fileName 为空")
	}
	key := filepath.Join(dataDir, fileName)
	singletonsMu.Lock()
	defer singletonsMu.Unlock()
	if db, ok := singletons[key]; ok {
		return db, nil
	}
	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		return nil, fmt.Errorf("创建 %s 失败: %w", dataDir, err)
	}
	db, err := sql.Open("sqlite", key+
		"?_journal_mode=WAL&_synchronous=NORMAL&_foreign_keys=ON&_busy_timeout=5000")
	if err != nil {
		return nil, fmt.Errorf("打开 %s 失败: %w", fileName, err)
	}
	db.SetMaxOpenConns(1)
	if migrate != nil {
		if err := migrate(db); err != nil {
			_ = db.Close()
			return nil, fmt.Errorf("初始化 %s 失败: %w", fileName, err)
		}
	}
	singletons[key] = db
	return db, nil
}

// CloseSingleton 关闭连接（WAL checkpoint 后）并清理 -wal/-shm 侧车文件。
// checkpoint 失败静默（两份被收敛副本的原行为）；未打开的库返回 nil。
func CloseSingleton(dataDir, fileName string) error {
	key := filepath.Join(dataDir, fileName)
	singletonsMu.Lock()
	defer singletonsMu.Unlock()
	db, ok := singletons[key]
	if !ok {
		return nil
	}
	_, _ = db.Exec("PRAGMA wal_checkpoint(TRUNCATE)")
	if err := db.Close(); err != nil {
		return fmt.Errorf("关闭 %s 失败: %w", fileName, err)
	}
	delete(singletons, key)
	_ = os.Remove(key + "-wal")
	_ = os.Remove(key + "-shm")
	return nil
}
