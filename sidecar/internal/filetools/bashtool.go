// bashtool.go — Git Bash 命令工具（2026-12-27 夜间自进化批，造价/方案屏蔽上游
// pwsh 后的命令行口；同日审计批把 V4 bash 工具的四个真缺陷修进来）。
//
// V4 源：internal/gaea/tool/builtin/{bash.go, bash_delete.go,
// hide_window_windows.go}。本批缝合：
//  1. 进程树收尾（所有返回路径覆盖）——旧版 CommandContext 只杀 bash
//     本体，Wait 返回后才 taskkill 按已死 PID 找不到子树，孙进程全活，回执
//     还写「已杀进程树」；正常返回也不收 `cmd &` 的后台子进程。
//     主路 Job Object（Start 后 assign，bash 及全部子孙自动继承 job 成员；
//     Execute 返回前 cleanup=TerminateJobObject 杀当下在 job 里的全部进程，
//     再关句柄；KILL_ON_JOB_CLOSE 一并设上，句柄意外泄漏时兜底）。V4 原件
//     struct 布局错（漏 PriorityClass/SchedulingClass、多出不存在的
//     ChildProcessCount，80/160≠64/144），SetInformationJobObject 恒报
//     ERROR_BAD_LENGTH——**V4 的 Job Object 从未生效过**；已按 winnt.h 修正
//     并加编译期尺寸断言 + 运行期回归（jobobject_windows.go 文件头记了当天
//     连错两次、把「长度不对」误读成「本机被安全软件拦」的经过）。assign
//     失败的兜底=taskkill /T 收活树 + killOrphanTree 按 PPID 孤儿扫尾
//     （toolhelp 快照）。
//     V5 增补 cmd.WaitDelay（V4 没有）：后台子进程握着 stdout 管道会让 Wait
//     卡到它退出，WaitDelay 在 bash 退出后封顶这段等待（exec.ErrWaitDelay
//     命令本身按成功计，退出码取真实值）。
//  2. 输出缓冲写时封顶（boundedOutput：头 16KB + 尾环 112KB）——旧版
//     bytes.Buffer 只在退出后截断，`yes`/失控构建能把旁车（24MB 软堆帽）
//     内存吃穿。截断点回退 UTF-8 rune 边界（V4 truncateStream 同款）；头尾
//     各自走 decodeConsole，非 UTF-8 仍 GB18030 兜底。
//  3. 递归删除硬闸（bashguard.go，V4 bash_delete.go 逐字移植）——起跑前
//     guardRecursiveDelete(cmd, cmd.Dir, false)，reject 即不执行。
//  4. heredoc 截断升格硬失败（D1）——rc=0 但 stderr 含「here-document …
//     delimited by end-of-file」说明命令体被截，半截文件曾被当成成功产物；
//     stdout/stderr 合流，按合流文本判定。
//  5. cwd 经 helpers.resolvePath（POSIX 根锚定路径闸 + MSYS 盘符翻译）；
//     退出码如实取 ProcessState.ExitCode()（旧版失败一律 exit=1）。
//
// V5 无 sandbox 机制相关部分不移植。中文路径可靠性 = Git Bash 本体 + 显式 cwd。
package filetools

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"golang.org/x/text/encoding/simplifiedchinese"
	"io"
	"os"
	"os/exec"
	"regexp"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

type BashTool struct{ workDir string }

func NewBashTool(workDir string) *BashTool {
	return &BashTool{workDir: workDir}
}

func (BashTool) Name() string { return "bash" }

func (BashTool) Description() string {
	return "Run a command in Git Bash on Windows (this workspace's shell; use bash syntax, not PowerShell). " +
		"Pass the whole command as one `cmd` string and prefer absolute paths. " +
		"Pass `cwd` set to the session working directory (an absolute Windows path like D:/proj/ws or C:/dir); " +
		"without it the command runs in the sidecar's startup root (the host repository root — NOT the session workspace). " +
		"Commands over 6000 chars are written to a temp .sh script and executed automatically. " +
		"Merged stdout+stderr is capped at 128KB while running (keeps a 16KB head plus the last 112KB with an elision marker); " +
		"non-UTF-8 output is decoded as GB18030. " +
		"Timeout defaults to 300s (max 600s); on timeout or on return the whole process tree is reaped " +
		"(Windows Job Object), so background children do not survive the call. " +
		"NO sandbox and NO write-scope confinement: commands run with this process's full permissions. " +
		"Recursive deletes (rm -rf / rm -r / find -delete style) are hard-blocked by a static classifier " +
		"(not an OS sandbox): targeting a drive/volume root, the user home itself, the cwd or its ancestors, " +
		"or anything INSIDE the cwd is refused without execution — clean temp dirs outside the cwd, or delete files individually; " +
		"non-recursive rm of literal files is allowed; targets with variables/globs are fail-closed refused. " +
		"An unterminated heredoc (rc=0 with bash's 'here-document ... delimited by end-of-file' warning) is escalated to a hard failure, " +
		"never reported as success."
}

func (BashTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "cmd":{"type":"string","description":"命令行（Git Bash 语法：ls/cat/grep/find 等；绝对路径建议）"},
  "command":{"type":"string","description":"cmd 的别名（同等接受；优先用 cmd）"},
  "cwd":{"type":"string","description":"建议带 cwd=<会话工作目录的绝对路径>；不给时命令在旁车启动根（宿主仓库根，不是会话工作区）执行。POSIX 根锚定路径（/tmp、/foo）会被拒——传盘符绝对路径（D:/... 或 C:/...）或 MSYS 形态（/d/foo）"},
  "timeout_ms":{"type":"integer","description":"可选：超时毫秒（默认 300000，上限 600000）；超时后整棵进程树收尾"}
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
	bashTimeout    = 300 * time.Second
	bashTimeoutMax = 600 * time.Second
	// bashArgvCap 超过则命令落临时脚本执行（Windows 命令行上限约 8.2K 字符，
	// 超长命令会被静默截断且退出码仍为 0——V4 bashArgvScriptCap 同款，2026-11-27 实测）。
	bashArgvCap = 6000
	// bashOutCap 输出总量封顶；超限保头 bashOutHeadKeep + 尾环 bashOutTailKeep。
	bashOutCap      = 128 << 10
	bashOutHeadKeep = 16 << 10
	bashOutTailKeep = 112 << 10
	// bashWaitDelay bash 退出后 I/O 管道仍被后台子进程握着（`cmd &`）时的等待
	// 封顶——到点强制断管道返回，随后 Job 收树（V4 无此项；没有它 Wait 会被
	// 60 秒的 sleep 拖住）。
	bashWaitDelay = 3 * time.Second
)

// 编译期自检：头+尾=总量封顶。
var _ [bashOutCap - bashOutHeadKeep - bashOutTailKeep]struct{}

// heredocTruncRe（D1，V4 同款）：bash 对未闭合 heredoc 的告警特征——命令文本
// 在结束符之前结束=参数在生成侧或传输层被截断。此形态 rc=0（最危险：半截
// 文件被当成功产物），必须升格为硬失败。stdout/stderr 合流，按合流文本判定。
var heredocTruncRe = regexp.MustCompile(`here-document at line \d+ delimited by end-of-file`)

// heredocTruncated 报告合并输出是否含 heredoc 截断告警。
func heredocTruncated(out string) bool { return heredocTruncRe.MatchString(out) }

// heredocTruncFailure D1 硬失败信封（V4 同款文案；V5 无结构化 Failure，出路
// 文案并入错误串），回显实际收到的命令体量。
func heredocTruncFailure(command string) error {
	lines := 0
	if command != "" {
		lines = strings.Count(command, "\n") + 1
	}
	return fmt.Errorf("heredoc 未闭合：命令在结束符前就结束了（工具实际收到 %d 字节 / %d 行），落盘文件可能是半截。"+
		"退出码虽为 0，落盘内容已不完整：先核对文件行数或编译校验；改用 write_file 直接落盘全文、edit_file 做字面量补丁（JSON 参数不经 shell），或分片 cat >> 追加",
		len(command), lines)
}

// bashKnownArg bash 的合法参数名（缺 cmd 的报错据此区分「字段名写错」与
// 「发来的是数据对象」——V4 bashKnownArg 同构，字段面换成 V5 的四个；
// command 是 cmd 的接受别名，fbmy8pbgel-0 族）。
var bashKnownArg = map[string]bool{"cmd": true, "command": true, "cwd": true, "timeout_ms": true}

// isJSONScalar 报告一段 JSON 原文是不是标量（数字 / 字符串 / 布尔 / null）。
// V4 同款移植。
func isJSONScalar(raw json.RawMessage) bool {
	t := bytes.TrimSpace(raw)
	if len(t) == 0 {
		return false
	}
	switch t[0] {
	case '"', '-', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9':
		return true
	}
	return bytes.HasPrefix(t, []byte("true")) || bytes.HasPrefix(t, []byte("false")) || bytes.HasPrefix(t, []byte("null"))
}

// emptyCommandError 空 cmd 的实收参数面报错（V4 bash.go 同款移植，字段面换成
// V5 的 cmd）。三场实测反馈的沉淀：
//   - 实测反馈⑥：连续 3 次 "command is required" 空转——第一次就该暴露
//     「0 键」vs「键名错」两种形态；
//   - 2026-11-21 反馈 P1-8：原样回显参数体（%q 转义口径），区分「参数没拼上」
//     与「拼上了但字段名错」/传输面丢参；
//   - 2026-11-26 造价反馈（旺平 #1）+ 2026-11-27 AI 反馈 #2：参数体就是 {} 与
//     数据字典当参数发（37 键）各有专门话术——空体点名「命令没发出来」并给
//     实测走得通的绕行；数据对象点名「不是命令」并指路 write_file+bash；键
//     排序输出，防「参数被打散」的错觉。
func emptyCommandError(args json.RawMessage) error {
	var keys map[string]json.RawMessage
	names := []string{}
	dataObject := false
	if json.Unmarshal(args, &keys) == nil && keys != nil {
		unknownScalars := 0
		for k, v := range keys {
			names = append(names, k)
			if !bashKnownArg[k] && isJSONScalar(v) {
				unknownScalars++
			}
		}
		sort.Strings(names)
		dataObject = len(keys) >= 3 && unknownScalars == len(keys)
	}
	raw := []rune(string(args))
	if len(raw) > 120 {
		raw = append(raw[:120], []rune("…")...)
	}
	guide := "cmd 缺失或值为空，把命令字符串放进 cmd 字段重试。"
	if _, ok := keys["command"]; ok {
		guide = "cmd 与 command 别名都缺失或为空，把命令字符串放进 cmd 字段重试。"
	}
	switch {
	case dataObject:
		guide = "收到的参数是一个数据对象（键不是 bash 的参数，值都是标量），不是命令——bash 只收 cmd（一条命令字符串）。" +
			"要把这份数据交给脚本：先用 write_file 把它写成 JSON 文件，再用 bash 执行脚本路径；不要把数据放进参数重发。"
	case len(keys) == 0:
		guide = "收到的参数体就是空的——不是 cmd 拼错，是命令没发出来。" +
			"原样重发多半还是空：第二次仍空就换路，用 write_file 把脚本落盘，再用短命令执行（如 python 脚本路径）。"
	}
	shown := strings.Join(names, ",")
	if len(shown) > 300 {
		shown = strings.Join(names[:12], ",") + fmt.Sprintf(" …（共 %d 个，已排序）", len(names))
	}
	return fmt.Errorf("cmd is required：本次收到 %d 个参数键（%s）——%s原始参数回显（%d 字节）：%q",
		len(keys), shown, guide, len(args), string(raw))
}

// longCommandScript 把超过 bashArgvCap（rune）的命令体落成临时脚本，返回
// (argv, 清理函数, 是否改道, 错误)——Windows 上经 argv 传 bash -c 的命令行超过
// 约 8.2K 字符会被静默截断且退出码仍为 0（V4 bashArgvScriptCap 同款，2026-11-27
// AI 反馈 #5 实测：8053 字符完整通过、12043 字符起 bash 只收到前 144 行）。
// 与 V4 的差异：无 sandbox/WSL 改道条件（V5 无沙箱，恒在宿主 Git Bash 重放）；
// 写脚本失败不改道、报错拒绝（比 V4 的「退回 argv 事后探测兜着」更严——V5 有
// heredoc 硬失败闸，截断形态不会再冒充成功，但宁可在这里 fail loud）；写入时
// 把 \r\n 归一成 \n（V4 原样落盘），避免 CRLF 在 bash 脚本里的语义漂移。
func longCommandScript(cmdText string) (argv []string, cleanup func(), switched bool, err error) {
	if utf8.RuneCountInString(cmdText) <= bashArgvCap {
		return []string{"-c", cmdText}, func() {}, false, nil
	}
	f, cerr := os.CreateTemp("", "gaea-bash-*.sh")
	if cerr != nil {
		return nil, nil, false, cerr
	}
	name := f.Name()
	if _, werr := f.WriteString(strings.ReplaceAll(cmdText, "\r\n", "\n")); werr != nil {
		_ = f.Close()
		_ = os.Remove(name)
		return nil, nil, false, werr
	}
	if cerr := f.Close(); cerr != nil {
		_ = os.Remove(name)
		return nil, nil, false, cerr
	}
	return []string{name}, func() { _ = os.Remove(name) }, true, nil
}

// killProcessTree 在命令执行完毕后清理 shell 可能残留的子进程树（Job Object
// 不可用时的兜底）。两层：① bash 还活着 → taskkill /T 按活树收割；② bash 已
// 死（超时路径 CommandContext 先杀了本体，死 PID 找不到子树——旧版缺陷形态）
// → killOrphanTree 按 PPID 孤儿快照扫尾。非 Windows 为 no-op。
func killProcessTree(cmd *exec.Cmd) {
	if cmd == nil || cmd.Process == nil {
		return
	}
	if runtime.GOOS != "windows" {
		return
	}
	killCmd := exec.Command("taskkill", "/T", "/F", "/PID", strconv.Itoa(cmd.Process.Pid))
	hideBashWindow(killCmd) // 防止 taskkill 弹黑框（非 Windows 为空操作）
	killCmd.Stdout = io.Discard
	killCmd.Stderr = io.Discard
	_ = killCmd.Run() // 忽略错误（进程可能已正常退出）
	killOrphanTree(cmd.Process.Pid)
}

// BashTool.Execute runs cmd via Git Bash: Job Object tree reaping, bounded
// output, recursive-delete guard, heredoc-truncation hard failure, honest exit
// codes, cwd via resolvePath.
func (t BashTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Cmd       string `json:"cmd"`
		Command   string `json:"command"`
		Cwd       string `json:"cwd,omitempty"`
		TimeoutMs int    `json:"timeout_ms,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("bash 参数解析失败: %w", err)
	}
	// command 别名（fbmy8pbgel-0 / fbmy8qaogt-0 / fbmy8k8yuz-0 / fbmy8n7luf-0，
	// 2026-12-29 三册实测：上游 tool-bash 的参数名是 command，模型两套名字
	// 混用，schema 名是 cmd——一册 60+ 发 25+ 次被「cmd is required」打断）。
	// 收下别名并在回执点名，让模型收敛到 cmd。
	aliasUsed := false
	if strings.TrimSpace(p.Cmd) == "" && strings.TrimSpace(p.Command) != "" {
		p.Cmd = p.Command
		aliasUsed = true
	}
	if strings.TrimSpace(p.Cmd) == "" {
		return "", emptyCommandError(args)
	}
	bashExe, err := findBash()
	if err != nil {
		return "", err
	}
	dir := t.workDir
	if strings.TrimSpace(p.Cwd) != "" {
		d, rerr := resolvePath(t.workDir, p.Cwd)
		if rerr != nil {
			return "", fmt.Errorf("cwd 解析失败: %w", rerr)
		}
		dir = d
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
	argv, cleanup, _, serr := longCommandScript(p.Cmd)
	if serr != nil {
		return "", fmt.Errorf("长命令落脚本失败: %w", serr)
	}
	// 递归删除硬闸（静态字符串分类，非 OS 沙箱；V4 同款）：reject 即不执行。
	// dir=本次实际 cmd.Dir（cwd 未给时=旁车启动根）。
	if v := guardRecursiveDelete(p.Cmd, dir, false); v.reject {
		cleanup()
		return "", fmt.Errorf("%s", v.reason)
	}
	runCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	defer cleanup()
	cmd := exec.CommandContext(runCtx, bashExe, argv...)
	cmd.Dir = dir
	hideBashWindow(cmd)
	cmd.WaitDelay = bashWaitDelay
	var out boundedOutput
	cmd.Stdout = &out
	cmd.Stderr = &out // 合流（同一 writer，exec 只建一条管道）
	if err := cmd.Start(); err != nil {
		return "", fmt.Errorf("bash 启动失败: %w", err)
	}
	// Job Object：Start 成功后 assign，Execute 返回前关句柄 → 整树收割（正常/
	// 超时/出错所有返回路径都覆盖；V4 同款）。失败（句柄受限等）退回 taskkill。
	jobCleanup, jobOK := assignJobObjectCleanup(cmd)
	if jobOK {
		defer jobCleanup()
	}
	runErr := cmd.Wait()
	timedOut := runErr != nil && runCtx.Err() == context.DeadlineExceeded
	if !jobOK {
		killProcessTree(cmd) // Job 没上：taskkill 活树 + PPID 孤儿扫尾兜底
	}
	if timedOut {
		treeNote := "进程树已随本次返回整体收尾（Windows Job Object，后台/孙进程一并终止）"
		if !jobOK {
			treeNote = "进程树收尾走 taskkill + 孤儿扫尾兜底（本机 Job Object 层不可用）"
		}
		return "", fmt.Errorf("bash 超时（%s）已中止——%s。拆小命令、瘦身管线，或加大 timeout_ms（上限 %s）",
			timeout, treeNote, bashTimeoutMax)
	}
	text := out.render(decodeConsole)
	exit := 0
	head := "exit=0"
	if runErr != nil {
		var ee *exec.ExitError
		switch {
		case errors.As(runErr, &ee):
			exit = ee.ExitCode()
			head = fmt.Sprintf("exit=%d", exit)
		case errors.Is(runErr, exec.ErrWaitDelay) && cmd.ProcessState != nil:
			// bash 本体已正常退出，输出管道被后台子进程握到 WaitDelay 才断开
			// ——命令本身成功，退出码取真实值；进程树已随返回收尾。
			head = fmt.Sprintf("exit=%d（bash 已退出；输出管道被后台子进程拖到 WaitDelay 才收尾，进程树已终止）",
				cmd.ProcessState.ExitCode())
		default:
			head = fmt.Sprintf("bash 异常终止（%v）", runErr)
		}
	}
	// D1：rc=0 但 heredoc 未闭合=命令体被截断，硬失败（不冒充成功）。
	if runErr == nil && heredocTruncated(text) {
		return text, heredocTruncFailure(p.Cmd)
	}
	if aliasUsed {
		return head + "\n（本次命令体按 command 别名接收——参数名请统一用 cmd）\n" + text, nil
	}
	return head + "\n" + text, nil
}

// decodeConsole 命令输出解码：合法 UTF-8 原样（Git Bash 工具链默认 UTF-8）。
// 非 UTF-8 时按判别信号分派——数「合法三字节 CJK 序列」（E3–E9 开头+两个续
// 字节，UTF-8 中文每字一个；GBK 字节对极难碰巧组成这种序列）：有两个以上且
// 比无效字节多，判 UTF-8 主体混入杂字节，按 UTF-8 解、杂字节替换为 U+FFFD
// （fbmy8pbgnm-0：grep 扫过混编码目录时 UTF-8 中文曾被整块 GB18030 解成
// 「瀹ゅ宸ョ▼」）；否则判 GBK/GB18030 输出，走 GB18030 兜底（Windows 原生
// exe 的输出——按无效字节占比判会被「ASCII 占多数的 GBK 日志」击穿）。
// GB18030 解码失败按原样返回。
func decodeConsole(b []byte) string {
	if utf8.Valid(b) {
		return string(b)
	}
	cjk := 0
	for i := 0; i+2 < len(b); i++ {
		if b[i] >= 0xE3 && b[i] <= 0xE9 && b[i+1]&0xC0 == 0x80 && b[i+2]&0xC0 == 0x80 {
			cjk++
		}
	}
	if d, err := simplifiedchinese.GB18030.NewDecoder().Bytes(b); err == nil {
		if bad := invalidUTF8Bytes(b); cjk >= 2 && cjk*3 >= bad {
			return strings.ToValidUTF8(string(b), "\uFFFD")
		}
		return string(d)
	}
	return string(b)
}

// invalidUTF8Bytes 数按 UTF-8 严格解码时报错的字节个数（RuneError,size=1 的
// 逐字节累计）。
func invalidUTF8Bytes(b []byte) int {
	bad := 0
	for i := 0; i < len(b); {
		r, size := utf8.DecodeRune(b[i:])
		if r == utf8.RuneError && size == 1 {
			bad++
		}
		i += size
	}
	return bad
}

// ── 写时封顶的输出缓冲（V4 bash.go boundedOutput 蒸馏，刀6/v4.374）─────────
//
// 内存峰值恒有界（约 bashOutCap + 零头），与「进程退出后再截断」有本质区别
// ——`yes`、失控构建这类不退出的命令不再能把旁车内存吃穿。超预算后保留头部
// + 滚动尾部，丢弃中段并记数。

// boundedOutput 是 Write 即封顶的输出缓冲：头部一段写满后转固定尾环。
type boundedOutput struct {
	head      []byte
	tail      []byte // bashOutTailKeep 固定环形
	tailStart int
	tailLen   int
	total     int
	doneHead  bool // head 写满后转尾环
}

func (b *boundedOutput) Write(p []byte) (int, error) {
	n := len(p)
	b.total += n
	if !b.doneHead {
		room := bashOutHeadKeep - len(b.head)
		if n <= room {
			b.head = append(b.head, p...)
			return n, nil
		}
		b.head = append(b.head, p[:room]...)
		p = p[room:]
		b.doneHead = true
	}
	if b.tail == nil {
		b.tail = make([]byte, bashOutTailKeep)
	}
	for len(p) > 0 {
		c := copy(b.tail[b.tailStart:], p)
		b.tailStart = (b.tailStart + c) % bashOutTailKeep
		if b.tailLen < bashOutTailKeep {
			b.tailLen += c
			if b.tailLen > bashOutTailKeep {
				b.tailLen = bashOutTailKeep
			}
		}
		p = p[c:]
	}
	return n, nil
}

// render 组装最终文本：头、尾各自回退到 UTF-8 rune 边界（V4 truncateStream
// 同款，并补上「截断点落在起始字节、其余字节被丢弃」的形态——末尾序列不完整
// 时逐字节回退，最多 4 字节），中段替换为截断标记；头尾各自走 decode（GB18030
// 兜底）——标记本身是 UTF-8，不与 GB18030 字节混流解码。
func (b *boundedOutput) render(decode func([]byte) string) string {
	if !b.doneHead {
		return decode(b.head)
	}
	head := b.head
	for k := 0; k < utf8.UTFMax && len(head) > 0; k++ {
		if r, size := utf8.DecodeLastRune(head); r != utf8.RuneError || size > 1 {
			break
		}
		head = head[:len(head)-1]
	}
	tail := make([]byte, 0, b.tailLen)
	if b.tailLen == bashOutTailKeep {
		tail = append(tail, b.tail[b.tailStart:]...)
		tail = append(tail, b.tail[:b.tailStart]...)
	} else {
		tail = append(tail, b.tail[:b.tailLen]...)
	}
	for len(tail) > 0 && !utf8.RuneStart(tail[0]) {
		tail = tail[1:]
	}
	dropped := b.total - len(head) - len(tail)
	marker := fmt.Sprintf("\n…（中间省略 %d 字节，共 %d 字节）…\n", dropped, b.total)
	return decode(head) + marker + decode(tail)
}
