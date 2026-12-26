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
