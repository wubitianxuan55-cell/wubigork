// Package diagtools 图件三件（diagram_gen / chart_gen / site_plan）的移植层：
// V4 builtin/{diagram_gen,chart_gen,site_plan,figure_layout,pyresolve}.go 逐字拷贝，
// 机械改写=包名/导入路径/tool.WrapText→裸串/hideBashWindow→proc.HideWindow/
// resolveIn→V5 P1-① 口径（绝对直通，相对锚 workRoot）/compact* 与 init 注册拆除。
package diagtools

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"gaea-sidecar/internal/proc"
)

// pyresolve — diagram_gen / site_plan / chart_gen 共用的 Python 解释器解析。
//
// 2026-11-29 工具级故障（方案档图件质量线）：diagram_gen 真机全挂
// 「exit status 1 空输出 ×3」而 go test 全绿——go test 的 PATH 与壳进程 PATH
// 不同源，裸 LookPath("python") 在壳内可能命中无 matplotlib 的解释器（商店
// 管理器桩/MSYS2 python/LibreOffice python 都在机器上）。修复=解析时逐候选
// 探测 `import matplotlib`，选第一个可用的；全挂时把各候选的探测结果如实
// 带回，杜绝「exit 1 无诊断」。探测结果进程级缓存（matplotlib 导入探测
// 有冷启动成本，同一壳进程复用）。

type pythonCandidate struct {
	name string // 候选来源描述（回执诊断用）
	path string // 解析到的解释器绝对/相对路径（探测前）
}

// diagramPythonCache 缓存解析结果（成功或失败都缓存——失败时每次调用同样
// 快速失败并带出同样的诊断，不重复探测）。
var (
	diagramPythonOnce sync.Once
	diagramPythonPath string
	diagramPythonErr  error
	diagramPythonDiag []string
)

// pythonCandidates 组装候选解释器清单（确定性顺序）。
func pythonCandidates() []pythonCandidate {
	var out []pythonCandidate
	if p, err := exec.LookPath("python"); err == nil {
		out = append(out, pythonCandidate{name: "PATH:python", path: p})
	}
	// 用户级标准安装位（%LOCALAPPDATA%\Programs\Python\Python*\python.exe）：
	// 壳进程 PATH 可能没带它，但装机机几乎必有。
	if local := os.Getenv("LOCALAPPDATA"); local != "" {
		matches, _ := filepath.Glob(filepath.Join(local, "Programs", "Python", "Python*", "python.exe"))
		for _, m := range matches {
			out = append(out, pythonCandidate{name: "LOCALAPPDATA:" + filepath.Base(filepath.Dir(m)), path: m})
		}
	}
	if p, err := exec.LookPath("python3"); err == nil {
		out = append(out, pythonCandidate{name: "PATH:python3", path: p})
	}
	return out
}

// probeMatplotlib 探测候选解释器能否 import matplotlib（10s 超时，隐藏窗口）。
func probeMatplotlib(py string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, py, "-c", "import matplotlib")
	cmd.Env = proc.CommandEnv()
	proc.HideWindow(cmd)
	if err := cmd.Run(); err != nil {
		// 超时被 CommandContext 杀掉时 err 是 deadline exceeded，如实区分
		if ctx.Err() == context.DeadlineExceeded {
			return "timeout", fmt.Errorf("探测超时（10s）")
		}
		return fmt.Sprintf("exit=%v", err), err
	}
	return "ok", nil
}

// resolvePythonWithMatplotlib 返回一个 matplotlib 可用的解释器；全候选失败
// 时返回带逐候选诊断的错误。结果进程级缓存。
func resolvePythonWithMatplotlib() (string, error) {
	diagramPythonOnce.Do(func() {
		diag := []string{}
		candidates := pythonCandidates()
		if len(candidates) == 0 {
			diagramPythonErr = fmt.Errorf("未找到任何 python 候选（PATH 无 python/python3，LOCALAPPDATA 无标准安装）")
			diagramPythonDiag = diag
			return
		}
		var lastErr error
		for _, c := range candidates {
			conclusion, err := probeMatplotlib(c.path)
			diag = append(diag, c.name+" -> "+c.path+" : "+conclusion)
			if err == nil {
				diagramPythonPath = c.path
				diagramPythonDiag = diag
				return
			}
			lastErr = err
		}
		diagramPythonErr = fmt.Errorf("全部 %d 个 python 候选都无 matplotlib（须 pip install matplotlib）：最后错误=%v",
			len(candidates), lastErr)
		diagramPythonDiag = diag
	})
	if diagramPythonErr != nil {
		return "", fmt.Errorf("%w；候选探测: %s", diagramPythonErr, strings.Join(diagramPythonDiag, " | "))
	}
	return diagramPythonPath, nil
}

// pythonDiagSnapshot 返回最近一次解析的逐候选诊断（失败回执/探针用）。
func pythonDiagSnapshot() []string {
	return append([]string(nil), diagramPythonDiag...)
}

// ResolvePythonWithMatplotlibExported 诊断探针（App 绑定）用的导出包装。
func ResolvePythonWithMatplotlibExported() (string, error) {
	return resolvePythonWithMatplotlib()
}

// PythonDiagSnapshotExported 诊断探针（App 绑定）用的导出包装。
func PythonDiagSnapshotExported() []string {
	return pythonDiagSnapshot()
}
