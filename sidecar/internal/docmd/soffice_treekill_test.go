package docmd

// soffice_treekill_test.go — RunProcessOut 超时的树杀（2026-12-26 审计 p11 #4）：
// 此前超时只 cmd.Process.Kill() 杀直接子进程——Windows 上 soffice.exe 只是启动
// 器、真正干活的 soffice.bin 是孙进程，Kill 后成孤儿还锁着临时 profile 目录
//（defer os.RemoveAll 静默失败，逐次泄漏 gaea-soffice-profile-*）。用
// cmd →（start /b）→ ping 两级树验证：超时返回后孙进程持有的锁文件必须已
// 释放（句柄随进程树一起没了）。

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func TestRunProcessOutTimeoutKillsTree(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip("Job Object 树杀是 Windows 语义")
	}
	dir := t.TempDir()
	lock := filepath.Join(dir, "lock.txt")
	bat := filepath.Join(dir, "hangtree.bat")
	// 孙进程 ping 的 stderr 重定向进锁文件——句柄由孙进程持有到它死为止；
	// 只杀直接子进程（cmd.exe）时它继续活着，锁文件删不掉。
	script := fmt.Sprintf("@echo off\r\n"+
		"start \"\" /b \"%%SystemRoot%%\\System32\\ping.exe\" -n 60 127.0.0.1 > nul 2> \"%s\"\r\n"+
		"\"%%SystemRoot%%\\System32\\ping.exe\" -n 60 127.0.0.1 > nul\r\n", lock)
	if err := os.WriteFile(bat, []byte(script), 0o644); err != nil {
		t.Fatalf("写脚本失败: %v", err)
	}
	start := time.Now()
	_, err := RunProcessOut(bat, nil, 2)
	if err == nil || !strings.Contains(err.Error(), "超时") {
		t.Fatalf("应报超时，得到 %v", err)
	}
	if time.Since(start) > 12*time.Second {
		t.Fatalf("超时返回过慢（%v）", time.Since(start))
	}
	deadline := time.Now().Add(12 * time.Second)
	for {
		rerr := os.Remove(lock)
		if rerr == nil || os.IsNotExist(rerr) {
			return // 句柄已随进程树释放（或孙进程没起来）
		}
		if time.Now().After(deadline) {
			t.Fatalf("超时后孙进程仍存活（锁文件 %s 删不掉：%v）——树杀未生效，soffice.bin 孤儿同型", lock, rerr)
		}
		time.Sleep(200 * time.Millisecond)
	}
}
