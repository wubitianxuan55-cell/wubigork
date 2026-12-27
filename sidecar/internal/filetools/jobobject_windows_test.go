//go:build windows

// jobobject_windows_test.go — Job Object 结构体布局的运行期钉子（2026-12-27）。
// 当天结构体被钉错两次（V4 原件 80/160、本件第一版 72/152），SetInformationJobObject
// 恒报 ERROR_BAD_LENGTH(24)，还被读成「本机被安全软件整机拦」。ERROR_BAD_LENGTH
// 的字面意思就是长度不对：对长度成功 + 错长度必报 24，两头都钉才算量具有牙。
package filetools

import (
	"os"
	"syscall"
	"testing"
	"unsafe"
)

func TestJobObjectLimitInfoLayoutMatchesWindows(t *testing.T) {
	job, err := createJobObject(nil)
	if err != nil {
		t.Fatalf("CreateJobObjectW: %v", err)
	}
	defer closeHandle(job)

	info := jobObjectExtendedLimitInformation{
		BasicLimitInformation: jobObjectBasicLimitInformation{LimitFlags: jobObjectLimitKillOnJobClose},
	}
	if err := setInformationJobObject(job, jobObjectInfoClassExtendedLimitInformation,
		unsafe.Pointer(&info), uint32(unsafe.Sizeof(info))); err != nil {
		t.Fatalf("按原生尺寸（%d 字节）设 KILL_ON_JOB_CLOSE 报错 %v——结构体布局与 Windows x64 不符（见 jobobject_windows.go 文件头）",
			unsafe.Sizeof(info), err)
	}
	// 负向对照：同一份结构体多报 8 字节必报 ERROR_BAD_LENGTH(24)——证明上面的成功
	// 不是「怎么传都过」，也证明 24 是长度信号而非机器拦截。
	err = setInformationJobObject(job, jobObjectInfoClassExtendedLimitInformation,
		unsafe.Pointer(&info), uint32(unsafe.Sizeof(info))+8)
	if errno, ok := err.(syscall.Errno); !ok || errno != 24 {
		t.Fatalf("错长度应报 ERROR_BAD_LENGTH(24)，got %v", err)
	}
}

func TestProcessParentMapSeesSelf(t *testing.T) {
	parent := processParentMap()
	if parent == nil {
		t.Fatal("toolhelp 快照失败（processParentMap 返回 nil）")
	}
	self, parentOfSelf := uint32(os.Getpid()), uint32(os.Getppid())
	if got, ok := parent[self]; !ok || got != parentOfSelf {
		t.Fatalf("pid→ppid 表应含本测试进程 %d→%d，got %d,%v（表大小 %d）", self, parentOfSelf, got, ok, len(parent))
	}
	if len(parent) < 2 {
		t.Fatalf("全系统进程表不该只有 %d 条", len(parent))
	}
}
