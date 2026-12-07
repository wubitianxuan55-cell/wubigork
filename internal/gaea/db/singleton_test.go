package db

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"testing"
)

// TestOpenCloseSingletonLifecycle 单例池生命周期（2026-12 审计 SC1-11 收敛时钉）：
// 重复打开同一连接、close 清 -wal/-shm、重开数据仍在、migrate 失败不入池可重试。
func TestOpenCloseSingletonLifecycle(t *testing.T) {
	dir := t.TempDir()
	migrate := func(d *sql.DB) error {
		_, err := d.Exec(`CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY, v TEXT)`)
		return err
	}
	a, err := OpenSingleton(dir, "unit.db", migrate)
	if err != nil {
		t.Fatalf("OpenSingleton: %v", err)
	}
	b, err := OpenSingleton(dir, "unit.db", migrate)
	if err != nil {
		t.Fatalf("第二次 OpenSingleton: %v", err)
	}
	if a != b {
		t.Fatal("重复调用应返回同一连接")
	}
	if _, err := a.Exec(`INSERT INTO t (v) VALUES ('x')`); err != nil {
		t.Fatalf("INSERT: %v", err)
	}

	if err := CloseSingleton(dir, "unit.db"); err != nil {
		t.Fatalf("CloseSingleton: %v", err)
	}
	if _, err := os.Stat(filepath.Join(dir, "unit.db-wal")); !os.IsNotExist(err) {
		t.Fatalf("close 应清理 -wal 侧车（err=%v）", err)
	}
	if err := CloseSingleton(dir, "unit.db"); err != nil {
		t.Fatalf("重复 Close 应返回 nil: %v", err)
	}

	c, err := OpenSingleton(dir, "unit.db", migrate)
	if err != nil {
		t.Fatalf("重开: %v", err)
	}
	var v string
	if err := c.QueryRow(`SELECT v FROM t WHERE v = 'x'`).Scan(&v); err != nil {
		t.Fatalf("重开后数据应仍在: %v", err)
	}
	if err := CloseSingleton(dir, "unit.db"); err != nil {
		t.Fatalf("收尾 close: %v", err)
	}

	if _, err := OpenSingleton("", "x.db", nil); err == nil {
		t.Fatal("空 dataDir 应报错")
	}

	bad := func(d *sql.DB) error { return fmt.Errorf("boom") }
	if _, err := OpenSingleton(dir, "bad.db", bad); err == nil {
		t.Fatal("migrate 失败应报错")
	}
	// 失败的库不入池：再次调用重新执行 migrate（这次成功）。
	if _, err := OpenSingleton(dir, "bad.db", migrate); err != nil {
		t.Fatalf("migrate 失败的库不应占池，重试应成功: %v", err)
	}
	if err := CloseSingleton(dir, "bad.db"); err != nil {
		t.Fatalf("收尾 close: %v", err)
	}
}
