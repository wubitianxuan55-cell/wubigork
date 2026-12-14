package comhelper

// compile_live_test.go — helper 编译链实弹（2026-12-14 V5 移植批）：
// FindCsc 找得到 .NET Framework csc、OfficeHelper.cs（内嵌 10039 行）编译通过、
// 产物按源码 sha256 缓存命中。真编译一次约 1 秒；只编译不拉起（Call 是进程
// 启动+COM 激活，归真机档不进单测）。缓存根 %LOCALAPPDATA%\gaea\office-helper
// 与 V4 共享同哈希（同源同产物，无害）。
import (
	"testing"
	"time"
)

func TestEnsureHelperExeLive(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过实弹编译")
	}
	csc, _ := FindCsc()
	if csc == "" {
		t.Skip("本机无 .NET Framework csc（非 Windows 或精简系统）")
	}
	start := time.Now()
	exe, err := EnsureHelperExe()
	if err != nil {
		t.Fatalf("helper 编译失败: %v", err)
	}
	if exe == "" {
		t.Fatal("EnsureHelperExe 返回空路径")
	}
	t.Logf("helper 就绪：%s（耗时 %s）", exe, time.Since(start).Round(time.Millisecond))
}
