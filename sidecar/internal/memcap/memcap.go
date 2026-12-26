// Package memcap 旁车进程内存帽（2026-12-25）：旁车是多进程常驻形态
// （每会话 MCP stdio 一份 + 面板 HTTP 面一份），实测每进程工作集 20–26MB，
// 大头是 Go GC 默认目标（堆顶翻倍增长）与 SQLite 页缓存。Apply 压低 GC
// 目标并给进程内存设软顶——MCP 工具调用是亚秒到秒级，GC 多跑几轮换来的
// 内存下降在这台形态下划算。
//
// 注意软顶限的是**进程总内存**（堆+栈+运行时，debug.SetMemoryLimit 语义），
// 不是堆顶：xlsx 解析/结构体检（xlsxedit.ApplyOps、StructureAudit、xlsx_audit
// 的三次全量打开）都在本进程内进行，大簿回合活跃内存逼近软顶会触发 GC
// 连续加压（Go 的 GC CPU limiter 封顶 50%，不 OOM，但该回合显著变慢）；
// 真正走 soffice 子进程的重算与文档转换不受此限（2026-12-26 审计 A7 注释
// 如实化，行为不变）。
//
// 环境变量 GOMEMLIMIT / GOGC 已设时让位（宿主或运维显式接管），
// 只在未设时进程内自设——保证无论谁拉起（宿主 / 面板 / 手工）口径一致。
package memcap

import (
	"os"
	"runtime/debug"
)

// heapSoftCap 进程内存软顶（debug.SetMemoryLimit）：实测各域稳态活跃内存远
// 低于此值；设软顶后 GC 只在逼近顶时加压，平时行为接近 GOGC=50。大簿回合
// 可触顶连转 GC（见包注释）——上限是否要为大簿放宽/改走子进程待实测拍板。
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
