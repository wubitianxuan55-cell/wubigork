package main

// httpface_memcap_test.go — 方案库面板 HTTP 面的 SQLite 池口径冻结（2026-12-26
// 审计 p10 #8）：2026-12-25 内存批只调了 stdio 主链（页缓存 2MB/连接、池 2），
// `-http` 模式的常驻进程仍 8MB×4。DSN 与池上限写死在本文件，按源码冻结防回潮。

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestPanelHTTPSQLitePoolCaliber(t *testing.T) {
	_, thisFile, _, _ := runtime.Caller(0)
	raw, err := os.ReadFile(filepath.Join(filepath.Dir(thisFile), "httpface.go"))
	if err != nil {
		t.Fatalf("读 httpface.go 失败: %v", err)
	}
	s := string(raw)
	if strings.Contains(s, "_cache_size=-8000") {
		t.Fatalf("面板 HTTP 面仍是 8MB 页缓存——应与 stdio 侧同口径（2MB/连接，2026-12-25 内存批）")
	}
	if !strings.Contains(s, "_cache_size=-2000") {
		t.Fatalf("面板 HTTP 面应与 stdio 侧同口径：DSN 带 _cache_size=-2000")
	}
	if strings.Contains(s, "SetMaxOpenConns(4)") {
		t.Fatalf("面板 HTTP 面连接池仍是 4——应与 stdio 侧同口径（2）")
	}
}
