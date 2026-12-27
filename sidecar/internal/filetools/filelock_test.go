package filetools

// filelock_test.go — D4 写锁 sidecar 回归。
//
// V4 来源：internal/gaea/tool/builtin/filelock_test.go。V4 断言用
// tool.AsFailure 结构化字段（Subcode/Retryable/Code），V5 旁车改裸 error——
// 同语义改断言裸 error 文案（LOCK_CONTENTION / REVISION_CONFLICT 前缀）。

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// errSentinel 带 marker 的哨兵错误（fn 错误原样透传断言用）。
type errSentinel struct{ msg string }

func (e *errSentinel) Error() string { return e.msg }

func TestFileLockMutualExclusionAndContention(t *testing.T) {
	ws := t.TempDir()
	target := filepath.Join(ws, "a.txt")
	if err := os.WriteFile(target, []byte("v1"), 0o644); err != nil {
		t.Fatal(err)
	}
	// 手动持有锁 → WithFileLock 退避后报 LOCK_CONTENTION。
	sidecar := lockSidecarPath(target)
	if err := os.WriteFile(sidecar, []byte("holder-token-xxxxxxxxxxxx"), 0o644); err != nil {
		t.Fatal(err)
	}
	// 锁龄新鲜 + token 畸形（不满回收条件——stale 回收要求高龄）→ 争用失败。
	err := WithFileLock(target, func() error { return nil })
	if err == nil || !strings.Contains(err.Error(), "LOCK_CONTENTION") {
		t.Fatalf("锁被占应争用失败（LOCK_CONTENTION）: %v", err)
	}
	// 释放后可正常拿锁。
	if err := os.Remove(sidecar); err != nil {
		t.Fatal(err)
	}
	ran := false
	if err := WithFileLock(target, func() error { ran = true; return nil }); err != nil {
		t.Fatalf("空闲锁应可得: %v", err)
	}
	if !ran {
		t.Fatal("fn 应被执行")
	}
	// WithFileLock 结束后锁哨兵已清。
	if _, serr := os.Stat(sidecar); !os.IsNotExist(serr) {
		t.Fatal("锁哨兵应在释放后清除")
	}
}

func TestFileLockFnErrorStillReleases(t *testing.T) {
	ws := t.TempDir()
	target := filepath.Join(ws, "b.txt")
	sentinel := &errSentinel{msg: "boom"}
	err := WithFileLock(target, func() error { return sentinel })
	if !errors.Is(err, sentinel) {
		t.Fatalf("fn 错误应原样透传: %v", err)
	}
	if _, serr := os.Stat(lockSidecarPath(target)); !os.IsNotExist(serr) {
		t.Fatal("fn 失败锁也必须释放（defer）")
	}
}

// TestFileLockBindVerify bind.verify 四象限：未变过 / 被替换（inode 漂移）/
// absent→出现 / 存在→删除（V4 同名测试，结构化 CodeConflict 改裸文案）。
func TestFileLockBindVerify(t *testing.T) {
	ws := t.TempDir()
	target := filepath.Join(ws, "c.txt")
	if err := os.WriteFile(target, []byte("v1"), 0o644); err != nil {
		t.Fatal(err)
	}
	bind, err := bindFileLockTarget(target)
	if err != nil || !bind.existed {
		t.Fatalf("bind 应记录存在目标: %v", err)
	}
	// ① 未变 → verify 过。
	if err := bind.verify(target); err != nil {
		t.Fatalf("未变应通过: %v", err)
	}
	// ② 替换（删+重建=inode 漂移）→ conflict。
	if err := os.Remove(target); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(target, []byte("v2-external"), 0o644); err != nil {
		t.Fatal(err)
	}
	err = bind.verify(target)
	if err == nil || !strings.Contains(err.Error(), "REVISION_CONFLICT") || !strings.Contains(err.Error(), "被外部替换") {
		t.Fatalf("inode 漂移应 conflict（被外部替换）: %v", err)
	}
	// ③ absent 快照：仍 absent → 过；被外部创建 → conflict。
	absent := filepath.Join(ws, "new.txt")
	ab, err := bindFileLockTarget(absent)
	if err != nil || ab.existed {
		t.Fatal("absent bind 应为空快照")
	}
	if err := ab.verify(absent); err != nil {
		t.Fatalf("仍 absent 应通过: %v", err)
	}
	if err := os.WriteFile(absent, []byte("appeared"), 0o644); err != nil {
		t.Fatal(err)
	}
	err = ab.verify(absent)
	if err == nil || !strings.Contains(err.Error(), "REVISION_CONFLICT") || !strings.Contains(err.Error(), "被外部创建") {
		t.Fatalf("absent→出现应 conflict（被外部创建）: %v", err)
	}
	// ④ 存在快照被删 → conflict（带重建/换路径指引）。
	if err := os.Remove(target); err != nil {
		t.Fatal(err)
	}
	err = bind.verify(target)
	if err == nil || !strings.Contains(err.Error(), "REVISION_CONFLICT") || !strings.Contains(err.Error(), "被删除") {
		t.Fatalf("存在→删除应 conflict（被删除）: %v", err)
	}
}

// TestFileLockStaleReclaim stale 回收双例：高龄+畸形 token=死持有者，回收后
// 可得锁；高龄但 token 合法（活持有者恰好年龄大）不得按年龄回收，照常争用失败
// （V4 同名测试）。
func TestFileLockStaleReclaim(t *testing.T) {
	ws := t.TempDir()
	target := filepath.Join(ws, "d.txt")
	if err := os.WriteFile(target, []byte("v1"), 0o644); err != nil {
		t.Fatal(err)
	}
	sidecar := lockSidecarPath(target)
	old := time.Now().Add(-time.Minute)

	// ① 高龄 + token 畸形 → 回收后可得锁。
	if err := os.WriteFile(sidecar, []byte("garbage"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.Chtimes(sidecar, old, old); err != nil {
		t.Fatal(err)
	}
	if err := WithFileLock(target, func() error { return nil }); err != nil {
		t.Fatalf("高龄畸形锁应被回收: %v", err)
	}
	// ② 高龄但 token 合法 → 不回收，争用失败。
	if err := os.WriteFile(sidecar, []byte(strings.Repeat("a", 24)), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.Chtimes(sidecar, old, old); err != nil {
		t.Fatal(err)
	}
	err := WithFileLock(target, func() error { return nil })
	if err == nil || !strings.Contains(err.Error(), "LOCK_CONTENTION") {
		t.Fatalf("合法 token 的高龄锁不得按年龄回收（持有者可能还活着）: %v", err)
	}
}

// TestFileLockReleaseTokenGuard release 防误删他人锁：token 不相符的锁留在盘上。
func TestFileLockReleaseTokenGuard(t *testing.T) {
	ws := t.TempDir()
	target := filepath.Join(ws, "e.txt")
	// 手工放一把别人的锁，release 不得删它。
	sidecar := lockSidecarPath(target)
	if err := os.WriteFile(sidecar, []byte("someone-else-token"), 0o644); err != nil {
		t.Fatal(err)
	}
	releaseFileLock(target)
	if _, serr := os.Stat(sidecar); serr != nil {
		t.Fatal("别人的锁不得被 release 误删")
	}
	// 正向对照：token 相符（我们自己的锁）release 会清。
	if err := os.WriteFile(sidecar, []byte(fileLockToken), 0o644); err != nil {
		t.Fatal(err)
	}
	releaseFileLock(target)
	if _, serr := os.Stat(sidecar); !os.IsNotExist(serr) {
		t.Fatal("自己的锁应被 release 清除")
	}
}
