// bashtool.go — Git Bash 命令工具（2026-12-27 夜间自进化批，造价/方案屏蔽上游
// pwsh 后的命令行口）。蒸馏自 V4 bash 工具的实测教训（V4 1162 行的加固面：
// 长命令 argv 转脚本、超时杀进程树、输出封顶、编码兜底），V5 无 sandbox 机制
// 相关部分不移植。中文路径可靠性 = Git Bash 本体 + 显式 cwd。
package filetools

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"
	"golang.org/x/text/encoding/simplifiedchinese"
)

type BashTool struct{ workDir string }

func NewBashTool(workDir string) *BashTool {
	return &BashTool{workDir: workDir}
}

func (BashTool) Name() string { return "bash" }

func (BashTool) Description() string {
	return "Run a command through Git Bash (deterministic; the Windows shell for this workspace — pwsh has been removed). Long commands (over 6000 chars) are automatically written to a temp .sh script and executed; output over 128KB is truncated keeping the tail; non-UTF-8 output is decoded as GB18030. Use it for file listing/inspection that list_files cannot express, text processing, and directory checks. Timeout defaults to 300s (max 600s); on timeout the whole process tree is killed. Always pass absolute paths."
}

func (BashTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "cmd":{"type":"string","description":"命令行（Git Bash 语法：ls/cat/grep/find 等；绝对路径建议）"},
  "cwd":{"type":"string","description":"可选：工作目录绝对路径（命令在此目录执行）；不给则用旁车工作根"},
  "timeout_ms":{"type":"integer","description":"可选：超时毫秒（默认 300000，上限 600000）；超时杀整个进程树"}
},
"required":["cmd"]
}`)
}

func (BashTool) ReadOnly() bool { return false }

// bashCandidates Git Bash 发现顺序：显式环境变量 → 常见安装位 → PATH。
// System32\bash.exe（WSL）明确排除——命令语义是 Git Bash/MSYS，跑进 WSL 会
// 全部失配。
func bashCandidates() []string {
	out := []string{}
	if p := os.Getenv("GAEA_BASH"); p != "" {
		out = append(out, p)
	}
	out = append(out,
		`C:\Program Files\Git\bin\bash.exe`,
		`C:\Program Files (x86)\Git\bin\bash.exe`,
		`C:\Program Files\Git\usr\bin\bash.exe`,
	)
	if p, err := exec.LookPath("bash"); err == nil && !strings.Contains(strings.ToLower(p), `system32`) {
		out = append(out, p)
	}
	return out
}

func findBash() (string, error) {
	for _, c := range bashCandidates() {
		if fi, err := os.Stat(c); err == nil && !fi.IsDir() {
			return c, nil
		}
	}
	return "", fmt.Errorf("找不到 Git Bash——确认本机装了 Git for Windows，或设 GAEA_BASH 指向 bash.exe")
}

const (
	bashTimeout      = 300 * time.Second
	bashTimeoutMax   = 600 * time.Second
	bashArgvCap      = 6000 // 超过则命令落临时脚本执行（argv 长度限制，V4 同款）
	bashOutCap       = 128 << 10
)

// BashTool.Execute runs cmd via Git Bash with timeout and bounded output.
func (t BashTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Cmd       string `json:"cmd"`
		Cwd       string `json:"cwd,omitempty"`
		TimeoutMs int    `json:"timeout_ms,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("bash 参数解析失败: %w", err)
	}
	if strings.TrimSpace(p.Cmd) == "" {
		return "", fmt.Errorf("cmd is required")
	}
	bashExe, err := findBash()
	if err != nil {
		return "", err
	}
	dir := t.workDir
	if strings.TrimSpace(p.Cwd) != "" {
		dir = p.Cwd
	}
	if fi, err := os.Stat(dir); err != nil || !fi.IsDir() {
		return "", fmt.Errorf("cwd 不存在或不是目录: %s", dir)
	}
	timeout := bashTimeout
	if p.TimeoutMs > 0 {
		timeout = time.Duration(p.TimeoutMs) * time.Millisecond
		if timeout > bashTimeoutMax {
			timeout = bashTimeoutMax
		}
	}
	argv := []string{"-c", p.Cmd}
	cleanup := func() {}
	if utf8.RuneCountInString(p.Cmd) > bashArgvCap {
		script := filepath.Join(os.TempDir(), fmt.Sprintf("gaea-bash-%d.sh", time.Now().UnixNano()))
		if werr := os.WriteFile(script, []byte(strings.ReplaceAll(p.Cmd, "\r\n", "\n")), 0o600); werr != nil {
			return "", fmt.Errorf("长命令落脚本失败: %w", werr)
		}
		argv = []string{script}
		cleanup = func() { _ = os.Remove(script) }
	}
	runCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	defer cleanup()
	cmd := exec.CommandContext(runCtx, bashExe, argv...)
	cmd.Dir = dir
	hideBashWindow(cmd)
	var out bytes.Buffer
	cmd.Stdout = &out
	cmd.Stderr = &out
	runErr := cmd.Start()
	if runErr == nil {
		runErr = cmd.Wait()
	}
	if runCtx.Err() == context.DeadlineExceeded {
		// 超时杀进程树（bash 的子命令可能还在跑）
		_ = exec.Command("taskkill", "/F", "/T", "/PID", fmt.Sprintf("%d", cmd.Process.Pid)).Run()
		return "", fmt.Errorf("bash 超时（%s）已杀进程树——拆小命令或加 timeout_ms", timeout)
	}
	text := decodeConsole(out.Bytes())
	exit := 0
	if runErr != nil {
		exit = 1
	}
	head := fmt.Sprintf("exit=%d", exit)
	if runErr != nil {
		head += fmt.Sprintf("（%v）", runErr)
	}
	if len(text) > bashOutCap {
		text = "…（输出超限已截断，保留尾部 " + fmt.Sprintf("%d", bashOutCap/1024) + "KB）\n" + text[len(text)-bashOutCap:]
	}
	return head + "\n" + text, nil
}

// decodeConsole 命令输出解码：合法 UTF-8 原样（Git Bash 工具链默认 UTF-8），
// 否则按 GB18030 兜底（Windows 原生 exe 的输出）。
func decodeConsole(b []byte) string {
	if utf8.Valid(b) {
		return string(b)
	}
	if d, err := simplifiedchinese.GB18030.NewDecoder().Bytes(b); err == nil {
		return string(d)
	}
	return string(b)
}
