package diagtools

// helpers.go — 图件三件的宿主缝（V5 旁车新增）：路径口径与整数钳制。
// resolveIn 与 proposaltools 同口径（P1-①）：绝对路径直通（正斜杠盘符归一），
// 相对路径锚 workRoot。

import (
	"path/filepath"
	"strings"

	"gaea-sidecar/internal/proc"
)

// pythonExecEnv 图件链 python 子进程的环境（2026-12-26 审计 B3，与 longdocs
// 同款）：Windows Python 不吃 LANG/LC_ALL，没设用户级 PYTHONUTF8 的机器上管道
// 输出按 GBK 编码，回执的图中文本清单/中文路径到 Go 这头全是乱码；含 GBK 外字
// 符时 print 直接 UnicodeEncodeError。两键显式钉 UTF-8，走 CommandEnv 合并点
// （GAEA_EXEC_ENV_RAW=1 阀门语义不变）。
func pythonExecEnv() []string {
	return proc.CommandEnv("PYTHONUTF8=1", "PYTHONIOENCODING=utf-8")
}

func resolveIn(workRoot, p string) string {
	p = strings.TrimSpace(p)
	if p == "" {
		return p
	}
	if vol := filepath.VolumeName(p); len(vol) == 2 && vol[1] == ':' && strings.Contains(p, "/") {
		return filepath.Clean(filepath.FromSlash(p))
	}
	if filepath.IsAbs(p) {
		return filepath.Clean(p)
	}
	if workRoot == "" {
		return p
	}
	return filepath.Join(workRoot, p)
}

func clampInt(v, lo, hi int) int {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

// truncateRunes 截断到 n 个 rune 并加省略号（V4 writefile_health.go 同款）。
func truncateRunes(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n]) + "…"
	}
	return s
}

// NewChartGen / NewDiagramGen / NewSitePlan 构造器（MCP 注册口）。
func NewChartGen(workRoot string) chartGen     { return chartGen{workDir: workRoot} }
func NewDiagramGen(workRoot string) diagramGen { return diagramGen{workDir: workRoot} }
func NewSitePlan(workRoot string) sitePlan     { return sitePlan{workDir: workRoot} }
