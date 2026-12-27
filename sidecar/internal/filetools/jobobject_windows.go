//go:build windows

// jobobject_windows.go — Windows Job Object 进程树收尾 + 孤儿扫尾（2026-12-27 审计批）。
//
// V4 源：internal/gaea/tool/builtin/hide_window_windows.go 的 Job Object 段
// （hideBashWindow / createNoWindow 留在 hidewindow_windows.go，不重复携带）。
// 修复点：V5 瘦版用 exec.CommandContext 超时只杀 bash 本体，taskkill 按已死
// PID 找不到子树，孙进程全活；正常返回路径也不收 `cmd &` 起的后台子进程。
//
// **结构体布局（2026-12-27 两次钉错，记档防再犯）**：V4 原件的
// JOBOBJECT_BASIC_LIMIT_INFORMATION 漏了 PriorityClass / SchedulingClass、多出一个
// winnt.h 里不存在的 ChildProcessCount，x64 上 sizeof=80/160≠64/144，
// SetInformationJobObject 恒报 ERROR_BAD_LENGTH(24)——**V4 的 KILL_ON_JOB_CLOSE
// 从未生效过**。本件第一版「修正」又多塞了一个不存在的 UIRestrictionsClass
// （72/152），照样报 24；施工者拿同一个错结构体去做探针（Go/.NET/WMI 干净进程），
// 得出「本机整机拦 SetInformationJobObject、疑似安全软件 hook、Process32FirstW
// 同病」的结论——**全是量具错**：24 是「长度不对」，不是机器拦。当天复核探针
// （%TEMP%\gaea-audit\jobprobe）：len=144 成功，152/160/168 一律 24；
// Process32FirstW 用对尺寸（568）数出 489 个进程。真实布局（x64）：
// BASIC = 8+8+4(+4)+8+8+4(+4)+8+4+4 = 64；EXTENDED = 64 + IO_COUNTERS 48 + 4×8 = 144。
// 尺寸由编译期断言钉死；运行期由 TestJobObjectLimitInfoLayoutMatchesWindows 再钉
// 一次（对长度成功、错长度必报 24——量具有牙）。
//
// 收尾：cmd.Start() 后 AssignProcessToJobObject，bash 及全部子孙（含 msys fork 桩
// exec 出来的孙进程）自动继承 job 成员；cleanup 里显式 TerminateJobObject 杀掉
// 当下在 job 里的全部进程再关句柄（所有返回路径覆盖），KILL_ON_JOB_CLOSE 是
// 句柄意外泄漏时的兜底。assign 失败才走 killOrphanTree（toolhelp 快照建 pid→ppid
// 表后 BFS 收割）。
package filetools

import (
	"os/exec"
	"syscall"
	"unsafe"
)

// Windows Job Object 常量
const (
	jobObjectInfoClassExtendedLimitInformation = 9
	jobObjectLimitKillOnJobClose               = 0x2000
	processAllAccess                           = 0x1FFFFF // PROCESS_ALL_ACCESS
	processTerminate                           = 0x0001
)

// JOBOBJECT_BASIC_LIMIT_INFORMATION 对应 Windows 同名结构（x64 布局，sizeof=64；
// 偏移注在字段后）。
type jobObjectBasicLimitInformation struct {
	PerProcessUserTimeLimit int64   // 0
	PerJobUserTimeLimit     int64   // 8
	LimitFlags              uint32  // 16（后随 4 字节对齐填充）
	MinimumWorkingSetSize   uintptr // 24
	MaximumWorkingSetSize   uintptr // 32
	ActiveProcessLimit      uint32  // 40（后随 4 字节对齐填充）
	Affinity                uintptr // 48
	PriorityClass           uint32  // 56
	SchedulingClass         uint32  // 60
}

// JOBOBJECT_EXTENDED_LIMIT_INFORMATION 对应 Windows 同名结构（x64，sizeof=144；
// IoInfo=IO_COUNTERS 6×ULONG_PTR，本工具只设 LimitFlags，其余全零）。
type jobObjectExtendedLimitInformation struct {
	BasicLimitInformation jobObjectBasicLimitInformation // 0..63
	IoInfo                [6]uintptr                     // 64..111
	ProcessMemoryLimit    uintptr                        // 112
	JobMemoryLimit        uintptr                        // 120
	PeakProcessMemoryUsed uintptr                        // 128
	PeakJobMemoryUsed     uintptr                        // 136
}

// 布局编译期自检：四行要求尺寸恰好等于 Windows x64 原生结构（偏大/偏小都
// 编译失败——非法数组长度）。
var (
	_ [unsafe.Sizeof(jobObjectBasicLimitInformation{}) - 64]byte
	_ [64 - unsafe.Sizeof(jobObjectBasicLimitInformation{})]byte
	_ [unsafe.Sizeof(jobObjectExtendedLimitInformation{}) - 144]byte
	_ [144 - unsafe.Sizeof(jobObjectExtendedLimitInformation{})]byte
)

var (
	modKernel32                  = syscall.NewLazyDLL("kernel32.dll")
	procCreateJobObjectW         = modKernel32.NewProc("CreateJobObjectW")
	procSetInformationJobObject  = modKernel32.NewProc("SetInformationJobObject")
	procAssignProcessToJobObject = modKernel32.NewProc("AssignProcessToJobObject")
	procTerminateJobObject       = modKernel32.NewProc("TerminateJobObject")
	procCloseHandle              = modKernel32.NewProc("CloseHandle")
)

// createJobObject 创建或打开一个 Windows Job Object。
func createJobObject(name *uint16) (syscall.Handle, error) {
	r, _, err := procCreateJobObjectW.Call(0, uintptr(unsafe.Pointer(name)))
	if r == 0 {
		return 0, err
	}
	return syscall.Handle(r), nil
}

// setInformationJobObject 设置 Job Object 的信息。长度必须等于原生结构尺寸——
// 传错报 ERROR_BAD_LENGTH(24)，别把它读成「机器拦」（见文件头）。
func setInformationJobObject(job syscall.Handle, infoClass uint32, info unsafe.Pointer, infoLen uint32) error {
	r, _, err := procSetInformationJobObject.Call(uintptr(job), uintptr(infoClass), uintptr(info), uintptr(infoLen))
	if r == 0 {
		return err
	}
	return nil
}

// assignProcessToJobObject 将进程分配给 Job Object。
func assignProcessToJobObject(job syscall.Handle, process syscall.Handle) error {
	r, _, err := procAssignProcessToJobObject.Call(uintptr(job), uintptr(process))
	if r == 0 {
		return err
	}
	return nil
}

// closeHandle 关闭一个内核对象句柄。
func closeHandle(handle syscall.Handle) error {
	r, _, err := procCloseHandle.Call(uintptr(handle))
	if r == 0 {
		return err
	}
	return nil
}

// assignToJobObject 在 cmd.Start() 后立即将进程加入 Job Object，并设置
// JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE（句柄一关即整树收割；设不上不阻塞——
// cleanup 里的 TerminateJobObject 是正路的收尾）。之后 bash 及其全部子孙
// （含 msys fork 桩 exec 出来的孙进程）自动继承 job 成员。返回 job handle
// 供调用者收尾。
func assignToJobObject(cmd *exec.Cmd) (syscall.Handle, error) {
	if cmd == nil || cmd.Process == nil {
		return 0, syscall.EINVAL
	}

	job, err := createJobObject(nil) // 无名 Job Object
	if err != nil {
		return 0, err
	}

	info := jobObjectExtendedLimitInformation{
		BasicLimitInformation: jobObjectBasicLimitInformation{
			LimitFlags: jobObjectLimitKillOnJobClose,
		},
	}
	_ = setInformationJobObject(job, jobObjectInfoClassExtendedLimitInformation, unsafe.Pointer(&info), uint32(unsafe.Sizeof(info)))

	procHandle, err := getProcessHandle(cmd.Process.Pid)
	if err != nil {
		_ = closeHandle(job)
		return 0, err
	}
	defer func() { _ = closeHandle(procHandle) }()

	if err := assignProcessToJobObject(job, procHandle); err != nil {
		_ = closeHandle(job)
		return 0, err
	}

	return job, nil
}

// getProcessHandle returns a handle to the process identified by pid
// with PROCESS_ALL_ACCESS so it can be assigned to a Job Object.
// The caller must call syscall.CloseHandle on the returned handle.
func getProcessHandle(pid int) (syscall.Handle, error) {
	return syscall.OpenProcess(processAllAccess, false, uint32(pid))
}

// assignJobObjectCleanup 在 cmd.Start() 后把进程加入 Job Object；成功时返回
// 收尾函数（TerminateJobObject 杀掉当下在 job 里的全部进程——所有返回路径
// 覆盖——再关句柄）。失败返回 ok=false，调用方退回 killProcessTree。平台无关
// 签名——syscall.Handle 不外泄到调用方，非 Windows 变体见 jobobject_other.go。
func assignJobObjectCleanup(cmd *exec.Cmd) (cleanup func(), ok bool) {
	job, err := assignToJobObject(cmd)
	if err != nil {
		return nil, false
	}
	return func() {
		_, _, _ = procTerminateJobObject.Call(uintptr(job), 1)
		_ = closeHandle(job)
	}, true
}

// ── 孤儿扫尾（job 没上时的兜底）──────────────────────────────────────────

// processParentMap 全系统 pid→ppid 表（toolhelp 快照；失败返回 nil，扫尾如实
// 降级为 no-op）。
func processParentMap() map[uint32]uint32 {
	snap, err := syscall.CreateToolhelp32Snapshot(syscall.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return nil
	}
	defer syscall.CloseHandle(snap)
	parent := make(map[uint32]uint32, 512)
	var pe syscall.ProcessEntry32
	pe.Size = uint32(unsafe.Sizeof(pe))
	for err = syscall.Process32First(snap, &pe); err == nil; err = syscall.Process32Next(snap, &pe) {
		parent[pe.ProcessID] = pe.ParentProcessID
	}
	return parent
}

// killOrphanTree 收割 root（bash）的整棵残留进程树：pid→ppid 表上 BFS 找出
// 全部子孙逐个 TerminateProcess，root 自身也一并试杀。注意 msys 的 fork 桩
// exec 后很快退出、真孙进程的 PPID 指向死桩，此路径对这类形态只是尽力
// （主收尾在 TerminateJobObject；本兜底只在 job 没上时走）。
func killOrphanTree(root int) {
	parent := processParentMap()
	if parent == nil {
		return
	}
	var queue []uint32
	seen := make(map[uint32]bool, 16)
	if root > 0 {
		queue = append(queue, uint32(root))
	}
	for len(queue) > 0 {
		p := queue[0]
		queue = queue[1:]
		if seen[p] {
			continue
		}
		seen[p] = true
		terminateProcessId(int(p))
		for c, pp := range parent {
			if pp == p && !seen[c] {
				queue = append(queue, c)
			}
		}
	}
}

// terminateProcessId 杀单个进程（忽略错误：目标可能已退出 / 句柄受限）。
func terminateProcessId(pid int) {
	h, err := syscall.OpenProcess(processTerminate, false, uint32(pid))
	if err != nil {
		return
	}
	_ = syscall.TerminateProcess(h, 1)
	_ = syscall.CloseHandle(h)
}
