// Package memcap 旁车进程内存帽（2026-12-25）：旁车是多进程常驻形态
// （每会话 MCP stdio 一份 + 面板 HTTP 面一份），实测每进程工作集 20–26MB，
// 大头是 Go GC 默认目标（堆顶翻倍增长）与 SQLite 页缓存。Apply 压低 GC
// 目标并给堆设软顶——MCP 工具调用是亚秒到秒级，GC 多跑几轮换来的内存
// 下降在这台形态下划算；CPU 密集工具（xlsx 重算等）走 soffice 子进程，
// 不受影响。
//
// 环境变量 GOMEMLIMIT / GOGC 已设时让位（宿主或运维显式接管），
// 只在未设时进程内自设——保证无论谁拉起（宿主 / 面板 / 手工）口径一致。
package memcap

import (
	"os"
	"runtime/debug"
)

// heapSoftCap 堆软顶：实测各域稳态活跃堆远低于此值；设软顶后 GC 只在
// 逼近顶时加压，平时行为接近 GOGC=50。
const heapSoftCap = 24 << 20 // 24MB

// gcPercent 压低的 GC 目标：默认 100（堆增长一倍才回收）→ 50。
const gcPercent = 50

// Apply 进程内设内存帽。幂等，main 最早处调用一次。
func Apply() {
	if os.Getenv("GOMEMLIMIT") == "" {
		debug.SetMemoryLimit(heapSoftCap)
	}
	if os.Getenv("GOGC") == "" {
		debug.SetGCPercent(gcPercent)
	}
}
