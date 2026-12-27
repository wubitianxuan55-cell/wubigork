// soffice 单源（F2 蒸馏刀搬家）：LibreOffice 定位/转换/进程原语从
// internal/app/gaea_pdf.go 移入——只读渲染工具（doc_render）与 app 导出
// 共用同一份实现，app 侧保留同名薄委托。行为逐字节等价（搬家不改语义）。
package docmd

import (
	"bytes"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"gaea-sidecar/internal/proc"
)

// FindSoffice 定位 soffice：PATH 优先，再补常见安装位置（Windows 下 PATH
// 通常没有 soffice）。
func FindSoffice() string {
	if p, err := exec.LookPath("soffice"); err == nil {
		return p
	}
	var cands []string
	switch runtime.GOOS {
	case "windows":
		if local := os.Getenv("LOCALAPPDATA"); local != "" {
			cands = append(cands, filepath.Join(local, "Programs", "LibreOffice", "program", "soffice.exe"))
		}
		for _, pf := range []string{os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)")} {
			if pf != "" {
				cands = append(cands, filepath.Join(pf, "LibreOffice", "program", "soffice.exe"))
			}
		}
	case "darwin":
		cands = append(cands, "/Applications/LibreOffice.app/Contents/MacOS/soffice")
	default:
		cands = append(cands, "/usr/lib/libreoffice/program/soffice", "/opt/libreoffice/program/soffice")
	}
	for _, c := range cands {
		if info, err := os.Stat(c); err == nil && !info.IsDir() {
			return c
		}
	}
	return ""
}

// ConvertToPdfFile 用 soffice 把单个文档转成 outPath 指定的 PDF。
// soffice 以源文件名命名输出，所以先转进临时目录再搬到 outPath。
func ConvertToPdfFile(src, outPath string) error {
	soffice := FindSoffice()
	if soffice == "" {
		return fmt.Errorf("未找到 LibreOffice（soffice），请安装 LibreOffice 后重试")
	}
	tmpOut, err := os.MkdirTemp("", "gaea-pdf-out-*")
	if err != nil {
		return err
	}
	defer func() { _ = os.RemoveAll(tmpOut) }()
	profile, err := os.MkdirTemp("", "gaea-soffice-profile-*")
	if err != nil {
		return err
	}
	defer func() { _ = os.RemoveAll(profile) }()
	// 独立 profile：与 recalc/用户已开的 LibreOffice 互不抢锁
	profileURL := "file:///" + strings.ReplaceAll(filepath.ToSlash(profile), " ", "%20")

	args := []string{
		"-env:UserInstallation=" + profileURL,
		"--headless", "--norestore", "--nolockcheck", "--nologo",
		"--convert-to", "pdf", "--outdir", tmpOut, src,
	}
	if err := RunProcess(soffice, args, 180); err != nil {
		return fmt.Errorf("PDF 转换失败: %w", err)
	}
	produced := filepath.Join(tmpOut, strings.TrimSuffix(filepath.Base(src), filepath.Ext(src))+".pdf")
	if _, err := os.Stat(produced); err != nil {
		return fmt.Errorf("PDF 未生成（源文件可能无法被 LibreOffice 打开）")
	}
	return MoveOrCopyFile(produced, outPath)
}

// MoveOrCopyFile 搬运文件：同盘 rename，跨盘回退复制（临时目录可能在
// 系统盘而工作区在数据盘）。
func MoveOrCopyFile(src, dst string) error {
	if err := os.Rename(src, dst); err == nil {
		return nil
	}
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer func() { _ = in.Close() }()
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer func() { _ = out.Close() }()
	if _, err := io.Copy(out, in); err != nil {
		return err
	}
	return out.Sync()
}

// ── 批量转 PDF（2026-12-27 四场工具自测 B2）────────────────────────────────
//
// office_batch 此前逐文件调 ConvertToPdfFile：每份都冷启动一次 LibreOffice
// （独立 profile 初始化 + 进程启动），20 份 38 KB 的 docx 实测 132.6 秒、平均
// 6.6 秒/份——瓶颈不在转换本身而在启动开销。soffice --convert-to 一次能收多个
// 输入文件，这里把它包成批量口：一次进程转完整批，个别文件不出件再二分重跑
// 把坏文件钉到单个、带上它自己的错误原因。

// PdfBatchItem 批量转 PDF 里的一个文件：Src 源文档，Dst 目标 PDF 路径。
type PdfBatchItem struct {
	Src string
	Dst string
}

// PdfBatchFailure 批量转 PDF 里失败的一个文件。
type PdfBatchFailure struct {
	Src string
	Dst string
	Err error
}

// 测试注入口（零值 = 真跑）。
var (
	pdfFindSoffice   = FindSoffice
	pdfRunSoffice    = RunProcess
	pdfSingleConvert = ConvertToPdfFile
)

const (
	// pdfBatchBaseTimeout 单次 soffice 调用的基础超时（与单文件转换同口径）。
	pdfBatchBaseTimeout = 180
	// pdfBatchPerFileExtra 每多一个文件加的秒数（转换本身的时间）。
	pdfBatchPerFileExtra = 20
	// pdfBatchMaxTimeout 单次调用超时上限（旁车 MCP 行 toolCallTimeoutMs 600s 预算内）。
	pdfBatchMaxTimeout = 540
)

// pdfBatchTimeout 一次批量调用的超时：基础 180 秒 + 每文件 20 秒，封顶 540。
func pdfBatchTimeout(n int) int {
	t := pdfBatchBaseTimeout + pdfBatchPerFileExtra*max(n-1, 0)
	if t > pdfBatchMaxTimeout {
		return pdfBatchMaxTimeout
	}
	return t
}

// ConvertToPdfBatch 用尽可能少的 soffice 进程把多个文档转成 PDF：同基名的
// 文件分到不同轮（soffice 按源文件名出件，同一轮里会互相覆盖），其余一轮一个
// 进程；一轮跑完没出件的文件二分重跑，直到钉到单个并带上它自己的错误。
// 返回成功的清单与失败清单（两者合起来=入参，顺序按入参）。
func ConvertToPdfBatch(items []PdfBatchItem) (ok []PdfBatchItem, fails []PdfBatchFailure) {
	soffice := pdfFindSoffice()
	if soffice == "" {
		err := fmt.Errorf("未找到 LibreOffice（soffice），请安装 LibreOffice 后重试")
		for _, it := range items {
			fails = append(fails, PdfBatchFailure{Src: it.Src, Dst: it.Dst, Err: err})
		}
		return nil, fails
	}
	// 每个文件一格账，跑完按入参顺序归位。
	slots := make([]pdfBatchSlot, len(items))
	var run func([]pdfBatchJob)
	run = func(round []pdfBatchJob) {
		if len(round) == 0 {
			return // 二分切出空半边：不空跑一次 soffice
		}
		if len(round) == 1 {
			it := round[0].item
			// 单文件口不自建目录（与 ConvertToPdfFile 契约一致）：这里先兜住。
			slots[round[0].pos] = pdfBatchSlot{item: it, ok: true}
			err := os.MkdirAll(filepath.Dir(it.Dst), 0o755)
			if err == nil {
				err = pdfSingleConvert(it.Src, it.Dst)
			}
			if err != nil {
				slots[round[0].pos] = pdfBatchSlot{item: it, err: err}
			}
			return
		}
		missing := pdfBatchRound(soffice, round, slots)
		if len(missing) == 0 {
			return
		}
		if len(missing) == 1 {
			run(missing)
			return
		}
		half := (len(missing) + 1) / 2
		run(missing[:half])
		run(missing[half:])
	}
	for _, round := range pdfBatchRounds(items) {
		run(round)
	}
	for i, s := range slots {
		if s.ok {
			ok = append(ok, s.item)
		} else {
			if s.err == nil {
				s.err = fmt.Errorf("未处理（批量转换没走到这个文件）")
			}
			fails = append(fails, PdfBatchFailure{Src: items[i].Src, Dst: items[i].Dst, Err: s.err})
		}
	}
	return ok, fails
}

// pdfBatchJob 带入参位次的文件（跑完按位次归位）。
type pdfBatchJob struct {
	item PdfBatchItem
	pos  int
}

// pdfBatchSlot 一个文件的结局：ok=true 成功；否则 err 是它自己的失败原因。
type pdfBatchSlot struct {
	item PdfBatchItem
	ok   bool
	err  error
}

// pdfBatchStem 源文件去掉扩展名（soffice 出件名=它 + .pdf）。
func pdfBatchStem(src string) string {
	return strings.TrimSuffix(filepath.Base(src), filepath.Ext(src))
}

// pdfBatchRounds 按出件名分轮：同一轮里出件名（大小写不敏感——Windows 文件系统
// 语义）互不相同，避免 soffice 在同一 outdir 里互相覆盖。
func pdfBatchRounds(items []PdfBatchItem) [][]pdfBatchJob {
	var rounds [][]pdfBatchJob
	var seen []map[string]bool
	for i, it := range items {
		key := strings.ToLower(pdfBatchStem(it.Src))
		placed := false
		for r, used := range seen {
			if !used[key] {
				used[key] = true
				rounds[r] = append(rounds[r], pdfBatchJob{item: it, pos: i})
				placed = true
				break
			}
		}
		if !placed {
			rounds = append(rounds, []pdfBatchJob{{item: it, pos: i}})
			seen = append(seen, map[string]bool{key: true})
		}
	}
	return rounds
}

// pdfBatchRound 跑一轮：一个 soffice 进程转 round 里全部文件；出了件的搬到各自
// Dst 记成功，返回没出件的子集（调用方二分重跑）。
func pdfBatchRound(soffice string, round []pdfBatchJob, slots []pdfBatchSlot) []pdfBatchJob {
	failAll := func(err error) []pdfBatchJob {
		for _, j := range round {
			slots[j.pos] = pdfBatchSlot{item: j.item, err: err}
		}
		return nil
	}
	tmpOut, err := os.MkdirTemp("", "gaea-pdf-batch-*")
	if err != nil {
		return failAll(err)
	}
	defer func() { _ = os.RemoveAll(tmpOut) }()
	profile, err := os.MkdirTemp("", "gaea-soffice-profile-*")
	if err != nil {
		return failAll(err)
	}
	defer func() { _ = os.RemoveAll(profile) }()
	profileURL := "file:///" + strings.ReplaceAll(filepath.ToSlash(profile), " ", "%20")
	args := []string{
		"-env:UserInstallation=" + profileURL,
		"--headless", "--norestore", "--nolockcheck", "--nologo",
		"--convert-to", "pdf", "--outdir", tmpOut,
	}
	for _, j := range round {
		args = append(args, j.item.Src)
	}
	// 进程级错误不直接判死：以「出没出件」为准——soffice 遇到单个坏文件时照常
	// 转完其余的才退，退码也不可靠；没出件的交给调用方二分重跑归因。
	_ = pdfRunSoffice(soffice, args, pdfBatchTimeout(len(round)))
	var missing []pdfBatchJob
	for _, j := range round {
		produced := filepath.Join(tmpOut, pdfBatchStem(j.item.Src)+".pdf")
		if _, serr := os.Stat(produced); serr != nil {
			missing = append(missing, j)
			continue
		}
		// 目标目录不存在就建（单文件口由调用方建；批量口自己兜，免得整批因
		// 一个目录没建而全判失败）。
		if derr := os.MkdirAll(filepath.Dir(j.item.Dst), 0o755); derr != nil {
			slots[j.pos] = pdfBatchSlot{item: j.item, err: derr}
			continue
		}
		if merr := MoveOrCopyFile(produced, j.item.Dst); merr != nil {
			slots[j.pos] = pdfBatchSlot{item: j.item, err: merr}
			continue
		}
		slots[j.pos] = pdfBatchSlot{item: j.item, ok: true}
	}
	return missing
}

// RunProcess 带超时地运行外部命令（stderr 合并进错误信息）。
func RunProcess(exe string, args []string, timeoutSec int) error {
	_, err := RunProcessOut(exe, args, timeoutSec)
	return err
}

// RunProcessOut RunProcess 且捕获 stdout（脚本回执 JSON 等）；超时/失败行为一致。
func RunProcessOut(exe string, args []string, timeoutSec int) (string, error) {
	cmd := exec.Command(exe, args...)
	proc.HideWindow(cmd) // Windows: 防止弹出 cmd 黑框
	var stderr, stdout bytes.Buffer
	cmd.Stderr = &stderr
	cmd.Stdout = &stdout
	// Job Object 树杀（2026-12-26 审计 A15）：Windows 上 soffice.exe 只是启动器、
	// 真正干活的是子进程 soffice.bin——超时只 Kill 启动器，孙进程成孤儿还锁着
	// 临时 profile 目录（defer os.RemoveAll 静默失败，逐次泄漏）；孙进程握着
	// 继承管道还会让 cmd.Wait 阻塞过整个超时窗。与 runPdftoppm 同款
	// StartTracked/KillTracked。
	job, err := proc.StartTracked(cmd)
	if err != nil {
		return "", err
	}
	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()
	select {
	case err := <-done:
		proc.KillTracked(cmd, job) // close the tracked job handle after Wait
		if err != nil {
			if _, ok := err.(*exec.ExitError); ok {
				// stderr 压成单行（2026-11-21 复盘 A2：多行 traceback 会被下游
				// 按首行截断，错误只剩「Traceback (most recent call last):」冒号后
				// 无下文——单行化让真正的失败原因留在首行内）。
				return "", fmt.Errorf("%v（%s）", err, truncateFor(oneline(stderr.String()), 1500))
			}
			return "", err
		}
		return stdout.String(), nil
	case <-time.After(time.Duration(timeoutSec) * time.Second):
		proc.KillTracked(cmd, job)
		<-done
		return "", fmt.Errorf("超时（%d 秒）", timeoutSec)
	}
}

// oneline 把多行输出压成单行（任意空白串折叠为单个空格）。
func oneline(s string) string {
	return strings.Join(strings.Fields(s), " ")
}

func truncateFor(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n]
}
