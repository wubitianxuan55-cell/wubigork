package docmd

import (
	"bytes"
	"context"
	"os/exec"
	"runtime"
	"strings"
	"sync"
	"time"

	"gaea-sidecar/internal/proc"
)

// markItDownTimeout caps a single markitdown conversion. Office files are
// small enough that a slow conversion means the toolchain is wedged; fail
// fast and let callers fall back to the built-in parser.
const markItDownTimeout = 60 * time.Second

// markitdownAvailable lazily probes `python -m markitdown` once per process and
// caches the result, so conversions don't pay exec overhead every call.
var (
	markitdownOnce  sync.Once
	markitdownReady bool
)

func markitdownAvailable() bool {
	markitdownOnce.Do(func() {
		if runtime.GOOS == "windows" {
			if _, err := exec.LookPath("python"); err != nil {
				return
			}
		} else {
			if _, err := exec.LookPath("python3"); err != nil {
				return
			}
		}
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		if err := markItDownCmd(ctx, "--help").Run(); err == nil {
			markitdownReady = true
		}
	})
	return markitdownReady
}

// convertViaMarkItDown converts docx/xlsx/pptx to Markdown with Microsoft's
// MarkItDown library. Returns an error when the toolchain is missing or the
// conversion fails; callers fall back to the built-in parser.
func convertViaMarkItDown(path string) (string, error) {
	return convertViaMarkItDownArgs(path)
}

// convertViaMarkItDownKeepImages keeps embedded image data URIs in the
// intermediate Markdown. Callers must externalize them before persisting or
// returning the Markdown, otherwise base64 would bloat SQLite and indexes.
func convertViaMarkItDownKeepImages(path string) (string, error) {
	return convertViaMarkItDownArgs(path, "--keep-data-uris")
}

func convertViaMarkItDownArgs(path string, extra ...string) (string, error) {
	return convertViaMarkItDownTimed(path, markItDownTimeout, extra...)
}

// convertViaMarkItDownTimed 是 convertViaMarkItDownArgs 的可调超时形态。经 WPS 转出的
// PDF docx 带上百张图（233 页报告 3MB 实测 32 秒），默认 60 秒对更大的文档不够。
func convertViaMarkItDownTimed(path string, timeout time.Duration, extra ...string) (string, error) {
	if !markitdownAvailable() {
		return "", errMarkItDownUnavailable
	}
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	var out, errBuf bytes.Buffer
	cmd := markItDownCmd(ctx, path, extra...)
	cmd.Stdout = &out
	cmd.Stderr = &errBuf
	if err := cmd.Run(); err != nil {
		return "", err
	}
	md := strings.TrimSpace(out.String())
	if md == "" {
		return "", errMarkItDownEmpty
	}
	return md, nil
}

func markItDownCmd(ctx context.Context, arg string, extra ...string) *exec.Cmd {
	python := "python3"
	if runtime.GOOS == "windows" {
		python = "python"
	}
	args := append([]string{"-m", "markitdown"}, extra...)
	args = append(args, arg)
	cmd := exec.CommandContext(ctx, python, args...)
	// 管道输出钉 UTF-8（2026-12-26 审计，与图件链 / longdocs 链同款）：Windows Python 不吃
	// LANG/LC_ALL，没设用户级 PYTHONUTF8 的机器上 stdout 按代码页编码——中文正文到 Go
	// 这头是乱码、含 GBK 外字符时直接 UnicodeEncodeError。
	cmd.Env = proc.CommandEnv("PYTHONUTF8=1", "PYTHONIOENCODING=utf-8")
	proc.HideWindow(cmd) // Windows: 防止弹出 cmd 黑框
	return cmd
}

type markItDownError string

func (e markItDownError) Error() string { return string(e) }

const (
	errMarkItDownUnavailable = markItDownError("markitdown 不可用（python -m markitdown 未安装或不可用）")
	errMarkItDownEmpty       = markItDownError("markitdown 转换结果为空")
)
