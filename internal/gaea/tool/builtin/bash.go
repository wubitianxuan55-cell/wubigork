package builtin

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gaea/gaea/internal/gaea/jobs"
	"github.com/gaea/gaea/internal/gaea/proc"
	"github.com/gaea/gaea/internal/gaea/sandbox"
	"github.com/gaea/gaea/internal/gaea/tool"
	"github.com/gaea/gaea/internal/office/xlsxedit"
)

const bashTimeout = 300 * time.Second

// bashArgvScriptCap 经 argv 传给 bash -c 的命令体上限（rune），超过改走脚本文件。
//
// 2026-11-27 AI 反馈 #5 根修（实测探针）：Windows 上原生子进程拉起 Git Bash，命令行
// 参数超过约 8.2K 字符就被静默截断——8053 字符完整通过，12043 字符起 bash 只收到
// 前 144 行，退出码仍是 0。那场会话 22KB / 368 行的 heredoc 在第 222 行断掉，半截
// 文件被当成成功产物。此前只有事后探测器（HEREDOC_TRUNCATED），命令体照样被截；
// 现在超过阈值的命令写进临时脚本、由 bash 执行文件——这条路没有上限（60KB 实测
// 完整）。阈值留一截余量（状态包装会再加几行前缀）。
const bashArgvScriptCap = 6000

// longCommandScript 把过长的命令体落成临时脚本，返回 (argv, 清理函数, 是否改道)。
// 只在 Windows + bash + 未强制沙箱时改道（WSL / 容器要在自己的世界里重放命令，
// 宿主的临时文件不一定可见）；落盘失败不改道，照旧走 argv（事后探测器兜着）。
func longCommandScript(argv []string, sh sandbox.Shell, sbEnforced bool, cmdText string) ([]string, func(), bool) {
	if runtime.GOOS != "windows" || sbEnforced || sh.Kind != sandbox.ShellBash ||
		utf8.RuneCountInString(cmdText) <= bashArgvScriptCap {
		return argv, func() {}, false
	}
	f, err := os.CreateTemp("", "gaea-bash-*.sh")
	if err != nil {
		slog.Warn("bash: 长命令落临时脚本失败，退回 argv（可能被命令行上限截断）", "error", err)
		return argv, func() {}, false
	}
	name := f.Name()
	_, werr := f.WriteString(cmdText)
	_ = f.Close()
	if werr != nil {
		_ = os.Remove(name)
		slog.Warn("bash: 长命令写临时脚本失败，退回 argv", "error", werr)
		return argv, func() {}, false
	}
	return []string{argv[0], name}, func() { _ = os.Remove(name) }, true
}

// heredocTruncRe（D1，2026-11-20 缺陷清单）：bash 对未闭合 heredoc 的告警
// 特征——命令文本在结束符之前结束=参数在生成侧或传输层被截断。此形态 rc=0
// （最危险：半截文件被当成功产物），必须升格为硬失败。
var heredocTruncRe = regexp.MustCompile(`here-document at line \d+ delimited by end-of-file`)

// heredocTruncated 报告 stderr 是否含 heredoc 截断告警。
func heredocTruncated(stderr string) bool { return heredocTruncRe.MatchString(stderr) }

// heredocTruncFailure D1 硬失败信封：回显实际收到的命令体量+出路
// （write_file/edit_file 直写/分片追加）。
func heredocTruncFailure(body, command string) (string, error) {
	lines := 0
	if command != "" {
		lines = strings.Count(command, "\n") + 1
	}
	return body, &tool.Failure{
		Code:        tool.CodeExecError,
		Subcode:     "HEREDOC_TRUNCATED",
		Err:         fmt.Errorf("heredoc 未闭合：命令在结束符前就结束了（工具实际收到 %d 字节 / %d 行），落盘文件可能是半截", len(command), lines),
		Retryable:   true,
		EffectState: tool.EffectUnknown,
		NextAction:  "退出码虽为 0，落盘内容已不完整：先核对文件行数或编译校验；改用 write_file 直接落盘全文、edit_file 做字面量补丁（JSON 参数不经 shell），或分片 cat >> 追加",
	}
}

func init() { tool.RegisterBuiltin(bash{}) }

// bash runs a shell command with a timeout to avoid hangs. sb, when it enforces,
// wraps the command in an OS sandbox; the zero value registered at init runs
// unconfined and is overridden per run by ConfineBash. shell is the resolved
// interpreter (real bash, or PowerShell on a Windows host without bash); the
// zero value resolves lazily. workDir, when non-empty, is the directory the
// command runs in (cmd.Dir); empty uses the process cwd.
type bash struct {
	sb      sandbox.Spec
	shell   sandbox.Shell
	workDir string
	// st 是会话状态锚（v4.378，shellstate.go）：cwd/env 跨调用存活。组装点
	// （Workspace.Tools / ConfineBash）每注册表挂一个；nil=无状态（零值兜底
	// 实例与测试）。
	st *shellState
}

func (bash) Name() string { return "bash" }

func (b bash) Description() string {
	if b.resolved().Kind == sandbox.ShellPowerShell {
		return "Execute a command with Windows PowerShell and return combined stdout/stderr. " +
			"Commands run as `powershell -Command`, so use PowerShell syntax: `$null` (not `/dev/null`), " +
			"`;` or separate calls (not `&&` unless using pwsh 7+), and `Get-ChildItem`/`Select-String`. " +
			"Example: `Get-ChildItem; python --version`. The initial working directory is the workspace root. " +
			"Direct Remove-Item/rm deletion is allowed for literal targets, including recursive child directories; do not detour through .trash. " +
			"For file body writes or literal text patches containing quotes/backslashes/newlines, use write_file/edit_file JSON tools; do not build multi-layer shell escaping. Use run_in_background=true for long jobs."
	}
	return "Execute a command with bash (POSIX/bash syntax), even on Windows when Git Bash is available. " +
		"Commands run as `bash -c`; do not send PowerShell cmdlets or `$env:NAME`. " +
		"The initial working directory is the workspace root (`pwd` on the first call shows it, e.g. /d/projects/foo) — locate files relative to it, not the drive root. " +
		"Example: `pwd; python -c \"print('ok')\"`. 5-minute timeout. Shell state persists across calls in this session: " +
		"the working directory and exported variables/functions carry over — cd once and later calls start there. " +
		"State is captured when a command finishes; a timed-out or interrupted command does not update it, " +
		"and a deleted working directory falls back to the workspace root. " +
		"Direct rm deletion is allowed for literal targets, including recursive child directories; do not detour through .trash. " +
		"For file body writes or literal text patches containing quotes/backslashes/newlines, use write_file/edit_file JSON tools (heredocs add fragile shell/Python escaping layers). Commands over ~6000 characters run from a temp script file automatically, so a long heredoc arrives intact. " +
		"For long-running commands, use run_in_background=true (background jobs start in the current directory but do not update state). " +
		"Set output_format=json to get structured result with separated stdout/stderr fields."
}

// resolved returns the bound shell, resolving lazily for the zero-value instance
// (e.g. a registry that never went through ConfineBash).
func (b bash) resolved() sandbox.Shell {
	if b.shell.Path != "" {
		return b.shell
	}
	return sandbox.ResolveShell()
}

func (b bash) Schema() json.RawMessage {
	commandDesc := "Command passed to bash -c: the whole command as one string (data belongs in a file, not in these arguments). Use POSIX/bash syntax and provide bash or Python commands, not PowerShell syntax. Direct rm deletion is allowed for literal targets; do not detour through .trash. For large file writes or literal text patches, call write_file/edit_file instead of heredoc; commands over ~6000 characters run from a temp script file automatically."
	if b.resolved().Kind == sandbox.ShellPowerShell {
		commandDesc = "Command passed to Windows PowerShell -Command. Use PowerShell syntax, not bash syntax. Direct Remove-Item/rm deletion is allowed for literal targets; do not detour through .trash. For large file writes or literal text patches, call write_file/edit_file instead of shell escaping."
	}
	return json.RawMessage(fmt.Sprintf(`{"type":"object","properties":{"command":{"type":"string","description":%s},"run_in_background":{"type":"boolean","description":"Run detached: returns a job id immediately and keeps running across turns."},"output_format":{"type":"string","enum":["plain","json"],"description":"plain (default) returns raw merged output. json returns structured {ok, exit_code, duration_ms, stdout, stderr, command} with separated stdout/stderr fields."}},"required":["command"]}`, strconv.Quote(commandDesc)))
}

// ReadOnly is false: bash's effect cannot be inferred from args (rm, curl,
// git commit, etc. are all reachable). Conservative even when a particular
// command happens to be read-only — the agent batch decision can't tell.
func (bash) ReadOnly() bool { return false }

// newPublishGuard P1b 发布边界实例（2026-11-09 众神殿 pan_1794234593182 裁决
// action-4）：每次调用独立（前台/后台 job 各自快照互不串账）。workDir 为空
// （零值实例/非工作区装配）不守卫。
func (b bash) newPublishGuard() *tool.PublishGuard {
	if b.workDir == "" {
		return nil
	}
	return tool.NewPublishGuard([]string{b.workDir}, filepath.Join(b.workDir, ".gaea", "publish-quarantine"), nil)
}

// publishCheck 执行后扫描 durable 越界写：命中即 Quarantine 移出正式工作区并
// 返回 fail-loud 文案（备忘 :23：回显期望路径集+D6 隔离目的地）。快照缺席
// （Begin 失败）不冒充拦截，如实放行。
//
// 传输契约（2026-11-21 反馈 P0-1 根修）：拦截文案是多行的（文件清单/隔离位置/
// 取回方式/合规出口），而 agent 收口层信封的 error 字段只取 err 首行、detail
// 字段取工具 result 字符串——调用方必须把文案同时作为 result 返回，否则模型
// 只看到「已隔离：」断头句+空 detail（实测 37 批次全盲）。
func (b bash) publishCheck(g *tool.PublishGuard) error {
	if g == nil {
		return nil
	}
	vs, err := g.Scan()
	if err != nil || len(vs) == 0 {
		return nil
	}
	if commandReadOnly(g.Command()) {
		// 归因（2026-11-30 太化南厂实弹）：命令本身不可能写 durable 件，窗口内的
		// 变化是外部改写——用户此刻在 Office 里保存、别的程序落盘。不是越界发布：
		// 不隔离，原件留在原位，回执里说明（externalChangeNote）。以前一律当越界写
		// 搬走，用户手改的交付件被一条只读的 openpyxl 核对命令挪出了 exports。
		g.NoteExternal(vs)
		return nil
	}
	if _, qerr := g.Quarantine(vs); qerr != nil {
		return fmt.Errorf("%s\n隔离失败（越界件可能仍在正式工作区）：%v",
			tool.ExpectedPathsNote(vs, nil, g.LastQuarantineDest()), qerr)
	}
	return fmt.Errorf("%s%s", tool.ExpectedPathsNote(vs, nil, g.LastQuarantineDest()),
		b.restageRewritten(g.LastQuarantineDest(), vs))
}

// restageRewritten 脚本改写「已有正式件」被拦时，把隔离件自动放一份到
// .gaea/work/<文件名>（2026-11-27 AI 反馈 #4；2026-11-30 起平铺，不再镜像相对路径）。合规链原本是「取回 → 改 →
// 再 move_file 回正式名」，取回这一步机械且每次都要走。过程目录是豁免面，放一份
// 在那里不违反边界；回到正式名仍只有 move_file 一个出口（durable 落盘的合法
// 出口不变）。返回追加到拦截文案后的说明；没有改写件或放不下时返回空串。
func (b bash) restageRewritten(stamp string, vs []tool.PublishViolation) string {
	if b.workDir == "" || stamp == "" {
		return ""
	}
	var lines []string
	for _, v := range vs {
		if v.Kind != "modified" {
			continue
		}
		src := tool.QuarantinePathOf(stamp, v)
		if !filepath.IsAbs(src) {
			src = filepath.Join(v.Root, filepath.FromSlash(src))
		}
		// 平铺成 .gaea/work/<文件名>（2026-11-30 太化南厂反馈⑦：镜像相对路径会放出
		// .gaea/work/.gaea/exports/ 这种双层 .gaea，与取回回执写的落点也对不上）；
		// 不同目录的同名交付件先后被拦时带批次戳区分，不覆盖先放的那份。
		base := filepath.Base(filepath.FromSlash(v.RelPath))
		rel := filepath.Join(".gaea", "work", base)
		if _, serr := os.Stat(filepath.Join(b.workDir, rel)); serr == nil {
			ext := filepath.Ext(base)
			rel = filepath.Join(".gaea", "work", strings.TrimSuffix(base, ext)+"-"+stamp[:min(15, len(stamp))]+ext)
		}
		dst := filepath.Join(b.workDir, rel)
		fi, err := os.Stat(src)
		if err != nil {
			continue
		}
		if os.MkdirAll(filepath.Dir(dst), 0o755) != nil || copyFileContents(src, dst, fi.Mode().Perm()) != nil {
			continue
		}
		line := fmt.Sprintf("- %s → %s", v.RelPath, filepath.ToSlash(rel))
		if old := latestVersionSnapshot(b.workDir, v.RelPath); old != "" {
			line += fmt.Sprintf("（改写前的上一版快照：%s）", old)
		}
		lines = append(lines, line)
	}
	if len(lines) == 0 {
		return ""
	}
	return "\n其中改写「已有正式件」的下列文件，隔离件已自动放一份到过程目录（.gaea/work/ 不受本边界限制），不必再手动取回：\n" +
		strings.Join(lines, "\n") + "\n" +
		"核对无误后一步回到正式名：move_file source=<上面的 .gaea/work/ 路径> destination=<原路径> overwrite=true。"
}

// xlsxCacheNotes 事后体检（2026-11-27 AI 反馈 #7）：命令写出的 xlsx 里公式格没有
// 缓存值的，回执里提一句——openpyxl / excelize 这类库保存时不写公式结果，命令
// 本身 rc=0，不提就一路带到交付，用户用 Excel/WPS 打开是满表空值。只读体检，
// 不改文件、不置错。settled=false（进程还在后台跑）时不报「打不开」：半写的
// 文件不算坏。被发布边界隔离的件按隔离后的落点体检。
func xlsxCacheNotes(pub *tool.PublishGuard, settled bool) string {
	if pub == nil {
		return ""
	}
	var lines []string
	for _, v := range pub.Touched() {
		if !strings.EqualFold(filepath.Ext(v.Path), ".xlsx") {
			continue
		}
		path := v.Path
		if _, serr := os.Stat(path); serr != nil {
			path = filepath.Join(pub.LastQuarantineDest(), filepath.FromSlash(v.RelPath))
			if _, serr = os.Stat(path); serr != nil {
				continue // 原位与隔离位都不在：无从体检
			}
		}
		h, err := xlsxedit.Inspect(path)
		switch {
		case err != nil:
			if settled {
				lines = append(lines, fmt.Sprintf("⚠ 命令写出的 %s 打不开：%v", v.RelPath, err))
			}
		case h.NoCachedValue > 0:
			lines = append(lines, fmt.Sprintf("⚠ 命令写出的 %s：%s（库保存不写公式结果，用 Excel/WPS 打开是空值）——交付前先 xlsx_recalc 重算",
				v.RelPath, h.CacheLine()))
		}
	}
	return strings.Join(lines, "\n")
}

// relocationNote 随迁件说明（2026-11-28 黄甲反馈）：工作区内 mv 目录/改名时，目录
// 里的既有 Office 件跟着搬了家——不是发布，发布边界认出来后不隔离；回执里说一声，
// 模型知道边界看见了这些件、不必再逐件 move_file。
func relocationNote(pub *tool.PublishGuard) string {
	if pub == nil {
		return ""
	}
	rels := pub.Relocations()
	if len(rels) == 0 {
		return ""
	}
	const show = 5
	var b strings.Builder
	fmt.Fprintf(&b, "发布边界：%d 件既有 Office 件随工作区内移动换了位置（未拦截，不是新建交付）：", len(rels))
	for i, r := range rels {
		if i == show {
			fmt.Fprintf(&b, " 等共 %d 件", len(rels))
			break
		}
		if i > 0 {
			b.WriteString("；")
		}
		b.WriteString(r.From + " → " + r.To)
	}
	b.WriteString("。脚本现写的 Office 交付件仍须走结构化入口或 move_file。")
	return b.String()
}

// publishNotes 发布边界的事后备注：xlsx 缓存值体检 + 随迁件说明 + 外部改写说明。
func publishNotes(pub *tool.PublishGuard, settled bool) string {
	var parts []string
	for _, p := range []string{xlsxCacheNotes(pub, settled), relocationNote(pub), externalChangeNote(pub)} {
		if p != "" {
			parts = append(parts, p)
		}
	}
	return strings.Join(parts, "\n")
}

// externalChangeNote 外部改写说明：只读命令执行期间正式件新增 / 改写，不是命令
// 写的（多半是用户此刻在 Office 里保存）——未隔离、文件留在原位。说一声，模型
// 别再把它当成要取回的隔离件，也别当成自己写出来的交付。
func externalChangeNote(pub *tool.PublishGuard) string {
	if pub == nil {
		return ""
	}
	vs := pub.External()
	if len(vs) == 0 {
		return ""
	}
	const show = 5
	var b strings.Builder
	b.WriteString("发布边界：这条命令不含写操作，执行期间下列正式件发生了变化（多半是用户此刻在 Office 里保存的），未隔离、文件留在原位：")
	for i, v := range vs {
		if i == show {
			fmt.Fprintf(&b, " 等共 %d 件", len(vs))
			break
		}
		kind := "已改写"
		if v.Kind == "created" {
			kind = "新增"
		}
		fmt.Fprintf(&b, "\n - %s（%s）", v.RelPath, kind)
	}
	return b.String()
}

// noteAfter 把体检备注接在一段回执后面；空备注原样返回。
func noteAfter(base, note string) string {
	if note == "" {
		return base
	}
	return base + "\n" + note
}

// errWithNote 隔离报错带上体检备注：错误文案同时作为 result 传输（见
// publishCheck 的传输契约），备注不另起错误。
func errWithNote(err error, note string) error {
	if err == nil || note == "" {
		return err
	}
	return fmt.Errorf("%s\n%s", err.Error(), note)
}

func (b bash) CompactDescription() string {
	if b.resolved().Kind == sandbox.ShellPowerShell {
		return "执行命令(Windows PowerShell -Command;用 PowerShell 语法,如 Get-ChildItem; python --version;长任务 run_in_background)"
	}
	return "执行命令(bash -c,不是 PowerShell;整条命令放 command 一个字符串,数据/长脚本先 write_file 落盘;长任务 run_in_background)"
}
func (bash) CompactSchema() json.RawMessage { return compactSchema["bash"] }

// bashKnownArg bash 的合法参数名（缺 command 的报错据此区分「字段名写错」与
// 「发来的是数据对象」）。
var bashKnownArg = map[string]bool{"command": true, "run_in_background": true, "output_format": true}

// isJSONScalar 报告一段 JSON 原文是不是标量（数字 / 字符串 / 布尔 / null）。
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

// ResetSessionState 清空会话状态锚（cwd/env/探针目录）。controller 在会话
// 切换（NewSession/Resume）时经 tool.SessionStateResetter 调用，防跨会话
// cwd/env 泄漏。nil 锚（零值实例）为 no-op。
func (b bash) ResetSessionState() { b.st.reset() }

func (b bash) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Command         string `json:"command"`
		RunInBackground bool   `json:"run_in_background"`
		OutputFormat    string `json:"output_format"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", &tool.Failure{Code: tool.CodeValidationError,
			Err: fmt.Errorf("bash 参数解析失败: %w", err), EffectState: tool.EffectNone}
	}
	if p.Command == "" {
		// 实测反馈⑥：连续 3 次 "command is required" 空转（前两次参数体为空，
		// 第 3 次才被 loop guard 拦）。把实收参数面如实报出——第一次就区分
		// 「参数没拼上」与「拼上了但字段名错」两种形态，省往返。
		//
		// 2026-11-27 AI 反馈 #2（包2 会话日志实锤）：模型把一份数据字典
		// {"BC01":15506.11,…}（37 个键）整个当成了 bash 的参数发出来，连发 4 次。
		// 旧报错把 37 个键按 Go map 的随机遍历序罗列，模型反而以为参数被打散、
		// 每次都不一样。现在键排序输出；键全是未知键且值都是标量 = 数据对象，
		// 直接说出真相并指路（数据写文件、bash 执行脚本）。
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
		// 2026-11-21 反馈 P1-8 补刀：键数仍定位不了「参数在到达前就丢了」的
		// 传输面丢参——原样回显收到的原始参数体（截断），一眼区分空串/{}/
		// 有 JSON 但缺 command 三种形态。
		raw := []rune(string(args))
		if len(raw) > 120 {
			raw = append(raw[:120], []rune("…")...)
		}
		// 2026-11-26 造价反馈（旺平 #1）：参数体就是 {} 时，「把 command 放进
		// command 字段重试」是句废话——模型照做五次五空（实测 70 秒内连发），
		// 改走「write_file 落盘脚本 + 短命令」才通。空体单列话术，直接给出这条路。
		guide := "command 缺失或值为空，把命令字符串放进 command 字段重试。"
		switch {
		case dataObject:
			guide = "收到的参数是一个数据对象（键不是 bash 的参数，值都是标量），不是命令——bash 只收 command（一条命令字符串）。" +
				"要把这份数据交给脚本：先用 write_file 把它写成 JSON 文件，再用 bash 执行脚本路径；不要把数据放进参数重发。"
		case len(keys) == 0:
			guide = "收到的参数体就是空的——不是 command 拼错，是命令没发出来。" +
				"原样重发多半还是空：第二次仍空就换路，用 write_file 把脚本落盘，再用短命令执行（如 python 脚本路径）。"
		}
		shown := strings.Join(names, ",")
		if len(shown) > 300 {
			shown = strings.Join(names[:12], ",") + fmt.Sprintf(" …（共 %d 个，已排序）", len(names))
		}
		return "", &tool.Failure{Code: tool.CodeValidationError,
			Err:         fmt.Errorf("command is required：本次收到 %d 个参数键（%s）——%s原始参数回显（%d 字节）：%q", len(keys), shown, guide, len(args), string(raw)),
			EffectState: tool.EffectNone}
	}

	sh := b.resolved()
	if !sh.SupportsChaining() && (hasUnquotedSeq(p.Command, "&&") || hasUnquotedSeq(p.Command, "||")) {
		return "", &tool.Failure{Code: tool.CodeValidationError,
			Err: fmt.Errorf("this shell is Windows PowerShell, which does not parse '&&' or '||'. " +
				"Sequence with ';' (both run regardless of the first's result), use 'if ($?) { ... }' for " +
				"conditional chaining, or issue the commands as separate calls"),
			EffectState: tool.EffectNone}
	}

	// v4.524 刀 A6（Reasonix 2.x 递归删除 guard 蒸馏）：灾难面递归删除——文件
	// 系统/卷根、home 及其祖先、工作目录及其祖先——硬拒绝，字面性不足（变量/
	// glob）fail-closed 要求字面路径重试。对原始命令分类（状态包装前），解析
	// 基准与实际 cmd.Dir 同源。
	guardDir := b.workDir
	if b.st != nil && sh.Kind == sandbox.ShellBash {
		guardDir = b.st.workDir(b.workDir)
	}
	if v := guardRecursiveDelete(p.Command, guardDir, sh.Kind == sandbox.ShellPowerShell); v.reject {
		return "", &tool.Failure{Code: tool.CodeValidationError,
			Err: fmt.Errorf("%s", v.reason), EffectState: tool.EffectNone}
	}

	// v4.378 会话状态锚定：仅 bash 壳启用（PowerShell 语法不通）。前台调用包
	// 状态采集前缀；后台任务不回写状态但起始目录仍锚定。WSL enforce 见下——
	// 壳内 cwd/env 是另一个世界，host 侧锚定整体退回旧行为。
	useState := b.st != nil && sh.Kind == sandbox.ShellBash
	cmdText := p.Command
	var extraEnv []string
	var probe string
	fgDir := b.workDir
	if useState && !p.RunInBackground {
		fgDir = b.st.workDir(b.workDir)
		cmdText, extraEnv, probe = b.st.begin(p.Command)
	}

	// Wrap in the OS sandbox when configured; otherwise argv is just the shell.
	argv, sbEnforced := sandbox.Command(b.sb, sh, cmdText)
	// fail-closed（2026-11-08 众神殿结论第四步）：请求了 enforce 但平台给不了
	// 隔离（Windows 无 WSL2/容器）时，默认裸跑+启动警告；开 FailClosed 的部署
	// 在这里拒绝——无隔离执行比拒绝执行更危险。
	// D3（dsh-ops 蒸馏 2026-11-10）：EXECUTOR_UNAVAILABLE 对位——执行器缺席
	// 是零效应失败（命令从未跑），不可通过重试解决（重试有没有用的子码语义）。
	if b.sb.FailClosed && b.sb.Mode == "enforce" && !sbEnforced {
		return "", &tool.Failure{
			Code:        tool.CodeExecError,
			Subcode:     "SANDBOX_UNAVAILABLE",
			Err:         fmt.Errorf("sandbox isolation unavailable on this platform (WSL2/container missing); fail-closed policy refuses to run this command unconfined — install WSL2 or a container runtime, or set [sandbox] fail_closed=false"),
			EffectState: tool.EffectNone,
			NextAction:  "重试无效：装 WSL2/容器运行时或调整 fail_closed 策略",
		}
	}
	if sbEnforced && useState {
		useState = false
		extraEnv, probe, fgDir = nil, "", b.workDir
	}
	if probe != "" {
		defer func() { _ = os.Remove(probe) }() // adopt/abandon 之后兜底清探针文件
	}
	// 长命令改走临时脚本（Windows 命令行上限约 8.2K 字符，见 bashArgvScriptCap）。
	argv, scriptCleanup, _ := longCommandScript(argv, sh, sbEnforced, cmdText)

	if p.RunInBackground {
		jm, ok := jobs.FromContext(ctx)
		if !ok {
			scriptCleanup()
			return "", &tool.Failure{Code: tool.CodeValidationError,
				Err:         fmt.Errorf("background execution is not available in this context"),
				EffectState: tool.EffectNone}
		}
		workDir := b.workDir
		if useState {
			workDir = b.st.workDir(b.workDir)
		}
		// The job runs under the manager's session context (no 120s timeout), so it
		// survives this turn; its combined output streams to the job buffer.
		// StartIn：在嵌套场景（后台 task 的子会话里再开后台命令）自动挂到父 job，
		// 父任务被杀时级联取消（2b 终止级联）。
		job := jm.StartIn(ctx, "bash", commandPreview(p.Command), func(jobCtx context.Context, out io.Writer) (string, error) {
			defer scriptCleanup() // job 结束才清临时脚本（bash 是边读边执行的）
			// P1b 后台发布边界：job 启动即快照，完成（cmd.Wait 返回）再 Scan——
			// spike 实证：前台 Scan 对未落盘的后台写恒 clean，job 完成回调才是
			// 后台拦截点。
			pub := b.newPublishGuard().WithSource("background", p.Command)
			if pub != nil {
				_ = pub.Begin()
			}
			cmd := exec.CommandContext(jobCtx, argv[0], argv[1:]...)
			hideBashWindow(cmd) // Windows: 防止弹出 cmd 黑框
			cmd.Dir = workDir
			// 前台同款确定性环境（合并唯一入口，见 proc.CommandEnv 注释）。
			cmd.Env = proc.CommandEnv(extraEnv...)
			cmd.Stdout = out
			cmd.Stderr = out
			if err := cmd.Start(); err != nil {
				return "", err
			}
			// Record PID so kill_shell can fall back to taskkill /T on Windows.
			if id, ok := jobs.JobIDFromContext(jobCtx); ok {
				jm.SetPid(id, cmd.Process.Pid)
			}

			// V8.2: 后台任务也加上前台同款保护——jobCtx 取消时立刻强杀进程树，
			// 防止 cmd.Wait() 永久阻塞（软件启动后卡死或不正常退出）。
			go func() {
				defer func() {
					if r := recover(); r != nil {
						slog.Error("bash: bg kill watcher panic recovered", "panic", r)
					}
				}()
				<-jobCtx.Done()
				killProcessTree(cmd)
			}()

			// Try Windows Job Object for reliable process-tree cleanup.
			// When the job handle closes (defer), Windows kills all child/grandchild
			// processes recursively — even on kill_shell cancel or session close.
			jobCleanup, jobOK := assignJobObjectCleanup(cmd)
			if jobOK {
				defer jobCleanup()
			}
			err := cmd.Wait()
			if !jobOK {
				// Job Object failed (e.g. sandbox restriction); fall back to taskkill.
				killProcessTree(cmd)
			}
			// P1b：job 完成=后台 Scan 拦截点。命中即隔离 + fail-loud（job 终态
			// 置失败，bash_output 可读说明）。
			if pub != nil {
				perr := b.publishCheck(pub)
				// 备注进 job 缓冲：bash_output / wait 读的是它，不占 result 位。
				if note := publishNotes(pub, true); note != "" {
					_, _ = fmt.Fprintln(out, note)
					perr = errWithNote(perr, note)
				}
				if perr != nil {
					_, _ = fmt.Fprintln(out, perr.Error())
					return perr.Error(), perr
				}
			}
			return "", err
		})
		return fmt.Sprintf("Started background job %q. It keeps running across turns; read new output with bash_output(job_id=%q), wait for it with wait, or stop it with kill_shell(job_id=%q).", job.ID, job.ID, job.ID), nil
	}

	start := time.Now()
	ctx, cancel := context.WithTimeout(ctx, bashTimeout)
	defer cancel()
	defer scriptCleanup()

	// P1b 发布边界：启动前快照（前台窗口 Begin→执行→Scan，spike 实证）。
	pub := b.newPublishGuard()
	if pub != nil {
		pub = pub.WithSource("foreground", p.Command)
		_ = pub.Begin()
	}

	cmd := exec.Command(argv[0], argv[1:]...)
	hideBashWindow(cmd) // Windows: 防止弹出 cmd 黑框
	cmd.Dir = fgDir     // "" lets exec use the process working directory
	// 确定性环境注入（codex 蒸馏 T2）：颜色/分页/本地化固定，输出才可比对。
	// 状态锚定的探针/env 转储变量经 extra 叠加（后到者优先）；GAEA_EXEC_ENV_RAW=1
	// 阀门开时回退历史行为。合并唯一入口在 proc.CommandEnv，前后台不许各写一份。
	cmd.Env = proc.CommandEnv(extraEnv...)

	// V10.5: json 模式下分离 stdout/stderr；plain 模式保持合并
	// （v4.374 刀6：运行中即封顶的有界缓冲，防 `yes` 等失控命令打爆内存）
	var stdoutBuf, stderrBuf boundedOutput
	if p.OutputFormat == "json" {
		cmd.Stdout = &stdoutBuf
		cmd.Stderr = &stderrBuf
	} else {
		cmd.Stdout = &stdoutBuf
		cmd.Stderr = &stdoutBuf // merged in plain mode
	}

	err := cmd.Start()
	started := err == nil // D3：Start 失败=进程从未跑，零效应（分类用）
	if err == nil {
		// earlyReturnCh 信号量：当检测到长期运行进程且决定提前返回时关闭，
		// 阻止 ctx 取消时 killProcessTree 误杀用户想保持运行的服务器进程。
		earlyReturnCh := make(chan struct{})

		go func() {
			defer func() {
				if r := recover(); r != nil {
					slog.Error("bash: fg kill watcher panic recovered", "panic", r)
				}
			}()
			select {
			case <-ctx.Done():
				select {
				case <-earlyReturnCh:
					// 早期返回——进程继续在后台运行，不杀
				default:
					killProcessTree(cmd)
				}
			}
		}()

		// Try Windows Job Object for reliable process-tree cleanup.
		// When the job handle closes (defer), Windows kills all child/grandchild
		// processes recursively — even on timeout or abrupt cancel.
		jobCleanup, jobOK := assignJobObjectCleanup(cmd)
		if jobOK {
			defer jobCleanup()
		}

		// ── 双路径等待：先等 8 秒，再判断是否长期运行进程 ──
		const earlyWait = 8 * time.Second
		waitCh := make(chan error, 1)
		go func() {
			defer func() {
				if r := recover(); r != nil {
					slog.Error("bash: wait relay panic recovered", "panic", r)
					waitCh <- fmt.Errorf("bash wait panic: %v", r)
				}
			}()
			waitCh <- cmd.Wait()
		}()

		select {
		case waitErr := <-waitCh:
			// 进程自然退出（含命令里的显式 exit——EXIT trap 已采集终态）：
			// 采纳 cwd/env 锚定。
			err = waitErr
			if probe != "" {
				b.st.adopt(probe)
			}
		case <-time.After(earlyWait):
			// 8 秒后进程仍在运行 → 判断是否为长期运行进程
			output := stdoutBuf.String()
			if isLongRunningCommand(p.Command) || hasServerStartupOutput(output) {
				close(earlyReturnCh)

				// 收集已有输出，截断后返回
				if p.OutputFormat == "json" {
					stdoutStr := strings.TrimSpace(stdoutBuf.String())
					stderrStr := strings.TrimSpace(stderrBuf.String())
					const jsonStreamMaxBytes = 24 * 1024
					stdoutStr, _ = truncateStream(stdoutStr, jsonStreamMaxBytes)
					stderrStr, _ = truncateStream(stderrStr, jsonStreamMaxBytes)

					var buf2 bytes.Buffer
					enc := json.NewEncoder(&buf2)
					enc.SetEscapeHTML(false)
					result := map[string]any{
						"ok":          true,
						"running":     true,
						"exit_code":   0,
						"duration_ms": time.Since(start).Milliseconds(),
						"stdout":      stdoutStr,
						"stderr":      stderrStr,
						"command":     p.Command,
					}
					// P1b：早期返回的进程继续后台运行（其后写盘为记档残余窗），
					// 已落盘的 durable 越界写在此拦（备注上屏，进程存活不置错）。
					if pub != nil {
						if perr := b.publishCheck(pub); perr != nil {
							result["publish_blocked"] = perr.Error()
						}
						if note := publishNotes(pub, false); note != "" {
							result["xlsx_notes"] = note
						}
					}
					_ = enc.Encode(result)
					return strings.TrimSpace(buf2.String()), nil
				}

				// Plain mode
				out := stdoutBuf.String()
				const plainMaxBytes = 48 * 1024
				out, _ = truncateStream(out, plainMaxBytes)
				if pub != nil {
					if perr := b.publishCheck(pub); perr != nil {
						out += "\n" + perr.Error()
					}
					out = noteAfter(out, publishNotes(pub, false))
				}
				return out + "\n[进程仍在后台运行]", nil
			}

			// 不是长期运行进程——继续等待，直到进程退出或超时
			select {
			case waitErr := <-waitCh:
				err = waitErr
				if probe != "" {
					b.st.adopt(probe)
				}
			case <-ctx.Done():
				err = ctx.Err()
			}
		case <-ctx.Done():
			err = ctx.Err()
		}

		// 进程已退出或 ctx 已取消——清理进程树
		if !jobOK {
			killProcessTree(cmd)
		}
	}

	// JSON output mode: return structured result with separated stdout/stderr.
	// Apply truncation to prevent large outputs from blowing up context window
	// (V10.12: previously JSON mode had NO truncation, risking massive blobs).
	if p.OutputFormat == "json" {
		ok := err == nil && ctx.Err() == nil
		exitCode := 0
		if err != nil {
			if exitErr, ok := err.(*exec.ExitError); ok {
				exitCode = exitErr.ExitCode()
			} else {
				exitCode = -1
			}
		}
		stdoutStr := strings.TrimSpace(stdoutBuf.String())
		stderrStr := strings.TrimSpace(stderrBuf.String())

		// Truncate each stream independently to ~24KB each (half of plain-mode 48KB).
		// Keeping both streams available is more useful than one large merged output.
		const jsonStreamMaxBytes = 24 * 1024
		stdoutStr, stdoutTrunc := truncateStream(stdoutStr, jsonStreamMaxBytes)
		stderrStr, stderrTrunc := truncateStream(stderrStr, jsonStreamMaxBytes)

		var buf2 bytes.Buffer
		enc := json.NewEncoder(&buf2)
		enc.SetEscapeHTML(false)
		result := map[string]any{
			"ok":          ok,
			"exit_code":   exitCode,
			"duration_ms": time.Since(start).Milliseconds(),
			"stdout":      stdoutStr,
			"stderr":      stderrStr,
			"command":     p.Command,
		}
		if stdoutTrunc {
			result["stdout_truncated"] = true
		}
		if stderrTrunc {
			result["stderr_truncated"] = true
		}
		// P1b 前台发布边界：执行结束扫描（命中即隔离 + fail-loud，裁决 :23）。
		if pub != nil {
			perr := b.publishCheck(pub)
			note := publishNotes(pub, true)
			if note != "" {
				result["xlsx_notes"] = note
			}
			if perr != nil {
				return noteAfter(perr.Error(), note), errWithNote(perr, note)
			}
		}
		_ = enc.Encode(result)
		jsonBody := strings.TrimSpace(buf2.String())
		// D1：rc=0 但 heredoc 未闭合=参数截断，硬失败（不再静默半截成功）。
		if ok && heredocTruncated(stderrStr) {
			return heredocTruncFailure(jsonBody, p.Command)
		}
		// D3 失败即值（dsh-ops 蒸馏 2026-11-10）：json 模式失败改走错误通道——
		// 旧口径 (json, nil) 会被外层再包 ok:true 成功信封（「成功包着失败」，
		// B2 塌缩注释曾误称此处会被塌缩：内层无 code 字段实际不成立）。结构化
		// 流保真进 data.detail，退出码进 data.exit_code。
		if !ok {
			sub := "EXIT_NONZERO"
			code := tool.CodeExecError
			effect := tool.EffectUnknown // 命令跑过：效果不可知
			retry := true
			switch {
			case !started:
				sub, effect, retry = "START_FAILED", tool.EffectNone, false
			case ctx.Err() == context.DeadlineExceeded:
				code, sub = tool.CodeTimeout, "TIMEOUT"
			case ctx.Err() == context.Canceled:
				sub, retry = "CANCELLED", false
			}
			return jsonBody, &tool.Failure{
				Code: code, Subcode: sub,
				Err:         fmt.Errorf("command failed (exit_code=%d)", exitCode),
				Retryable:   retry,
				EffectState: effect,
				ExitCode:    exitCode,
				HasExitCode: exitCode >= 0,
			}
		}
		return jsonBody, nil
	}

	// Plain mode: merged output — apply same truncation as JSON mode for safety.
	out := stdoutBuf.String()
	const plainMaxBytes = 48 * 1024
	out, _ = truncateStream(out, plainMaxBytes)

	// P1b 前台发布边界（plain 终段：命中即隔离 + fail-loud）。
	if pub != nil {
		perr := b.publishCheck(pub)
		note := publishNotes(pub, true)
		if perr != nil {
			// 越界：result 仍是隔离全文（传输契约，见 publishCheck），备注接在其后。
			return noteAfter(perr.Error(), note), errWithNote(perr, note)
		}
		out = noteAfter(out, note)
	}

	// B2 失败即值（dsh-ops 蒸馏 2026-11-10）：前台失败按副作用诚实语义分类——
	// 超时/取消=进程被杀，副作用状态恒 unknown（可能已部分落盘）；非零退出=
	// 命令跑完但失败，效果同样不可知。退出码随 Failure 结构化进信封 data。
	if ctx.Err() == context.DeadlineExceeded {
		return out, &tool.Failure{
			Code:        tool.CodeTimeout,
			Subcode:     "TIMEOUT",
			Err:         fmt.Errorf("command timed out (> %s)", bashTimeout),
			Retryable:   true,
			EffectState: tool.EffectUnknown,
			// 2026-11-20 实测（静默杀+副作用未知）：补行动指引——先核实已
			// 落盘的中间产物再决定重试方式，长任务改分片（每片远小于上限）
			// 或后台运行，防死循环脚本带 checkpoint 续跑。
			NextAction: "命令被 5 分钟硬超时杀掉，副作用状态未知：先核实已产出的中间文件（部分写入/半成品要清理或续用），不要盲目原样重跑；长任务改成小分片逐段跑（每段留断点），脚本加防死循环保护",
		}
	}
	if err != nil {
		// D3：Start 失败=进程从未启动（解释器缺失/路径错），零效应不可重试。
		if !started {
			return out, &tool.Failure{
				Code:        tool.CodeExecError,
				Subcode:     "START_FAILED",
				Err:         fmt.Errorf("command failed to start: %w", err),
				EffectState: tool.EffectNone,
				NextAction:  "命令未启动：核对命令与解释器路径",
			}
		}
		// 取消：回合正在终止，重试无意义；进程可能已被杀到一半。
		if ctx.Err() == context.Canceled {
			return out, &tool.Failure{
				Code:        tool.CodeExecError,
				Subcode:     "CANCELLED",
				Err:         fmt.Errorf("command exited: %w", err),
				EffectState: tool.EffectUnknown,
				NextAction:  "命令因回合取消而中断，副作用状态未知",
			}
		}
		// Non-zero exit: feed output and error back so the model can self-correct.
		exitCode := -1
		hasExit := false
		if exitErr, ok := err.(*exec.ExitError); ok {
			exitCode = exitErr.ExitCode()
			hasExit = true
		}
		return out, &tool.Failure{
			Code:        tool.CodeExecError,
			Subcode:     "EXIT_NONZERO",
			Err:         fmt.Errorf("command exited: %w", err),
			Retryable:   true,
			EffectState: tool.EffectUnknown,
			ExitCode:    exitCode,
			HasExitCode: hasExit,
		}
	}
	// D1：plain 模式 stdout/stderr 合并，告警在 out 中；JSON 模式已在分离
	// stderr 上检查。
	if err == nil && ctx.Err() == nil && heredocTruncated(out) {
		return heredocTruncFailure(out, p.Command)
	}
	return out, nil
}

// hasUnquotedSeq reports whether seq appears in s outside any single- or
// double-quoted span, so a literal "a && b" string argument doesn't trip the
// PowerShell chaining guard.
func hasUnquotedSeq(s, seq string) bool {
	var quote byte
	for i := 0; i < len(s); i++ {
		c := s[i]
		if quote != 0 {
			if c == quote {
				quote = 0
			}
			continue
		}
		if c == '\'' || c == '"' {
			quote = c
			continue
		}
		if strings.HasPrefix(s[i:], seq) {
			return true
		}
	}
	return false
}

// commandPreview is a short single-line label for a background bash job, surfaced
// in the status bar and completion notices.
func commandPreview(cmd string) string {
	cmd = strings.TrimSpace(strings.ReplaceAll(cmd, "\n", " "))
	const max = 48
	r := []rune(cmd)
	if len(r) > max {
		return string(r[:max]) + "…"
	}
	return cmd
}

// isLongRunningCommand 检测命令是否为服务器/长期运行进程。
// 匹配已知的 Dev 服务器、GUI 启动、文件监听等不自动退出的模式。
func isLongRunningCommand(command string) bool {
	cmd := strings.TrimSpace(command)
	lower := strings.ToLower(cmd)

	// 常见长期运行命令前缀
	longRunningPatterns := []string{
		"wails dev",
		"wails serve",
		"npm start",
		"npm run dev",
		"npm run serve",
		"npx vite",
		"npx next",
		"npx tsx watch",
		"pnpm dev",
		"pnpm start",
		"yarn dev",
		"yarn start",
		"go run",
		"start-process",
		"python -m http.server",
		"python -m flask",
		"python -m uvicorn",
		"python -m fastapi",
	}

	for _, pattern := range longRunningPatterns {
		if strings.HasPrefix(lower, pattern) {
			return true
		}
	}

	// Windows start 命令（启动新窗口运行程序）
	if strings.HasPrefix(lower, "start ") {
		return true
	}

	return false
}

// hasServerStartupOutput 检查输出中是否包含服务器启动特征。
// 用于判断一个不确定的命令是否已成功启动了服务。
func hasServerStartupOutput(output string) bool {
	lower := strings.ToLower(output)

	indicators := []string{
		"listening on",
		"serving at",
		"localhost:",
		"127.0.0.1:",
		"0.0.0.0:",
		"vite v", // Vite 开发服务器
		"compiled successfully",
		"press ctrl+c",
		"press ctrl-c",
		"server started",
		"server running",
		"running on",
		"started on port",
	}

	for _, ind := range indicators {
		if strings.Contains(lower, ind) {
			return true
		}
	}

	// http:// 且带端口号（如 http://localhost:5173）
	if strings.Contains(lower, "http://") {
		// 粗略检查后面有端口号
		idx := strings.Index(lower, "http://")
		rest := lower[idx+7:]
		colonIdx := strings.Index(rest, ":")
		if colonIdx > 0 && colonIdx < 20 {
			// 确认冒号后跟数字（端口）
			afterColon := rest[colonIdx+1:]
			if len(afterColon) > 0 && afterColon[0] >= '0' && afterColon[0] <= '9' {
				return true
			}
		}
	}

	return false
}

// killProcessTree 在命令执行完毕后清理 shell 可能残留的子进程树。
// Windows 上 shell 内部的 & 后台进程不会随 shell 退出而终止，
// taskkill /T 递归终止整个进程树避免孤儿进程和 wait 死锁。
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
}

// truncateStream applies head+tail truncation to a command output stream.
// Keeps the first N bytes and last N bytes, eliding the middle. Returns the
// truncated string and a boolean indicating whether truncation occurred.
// Uses simple byte-length truncation (not line-aware) for predictable sizing.
func truncateStream(s string, maxBytes int) (string, bool) {
	if len(s) <= maxBytes {
		return s, false
	}
	// ceil division: (maxBytes+1)/2 so an odd maxBytes doesn't lose a byte
	half := (maxBytes + 1) / 2
	// Adjust half to a valid UTF-8 boundary so we don't split multi-byte runes.
	for half > 0 && half < len(s) && !utf8.RuneStart(s[half]) {
		half--
	}
	head := s[:half]
	tailStart := len(s) - half
	if tailStart <= half {
		tailStart = half // prevent head/tail overlap when just barely over maxBytes
	}
	// Adjust tailStart to a valid UTF-8 boundary.
	for tailStart < len(s) && !utf8.RuneStart(s[tailStart]) {
		tailStart++
	}
	tail := s[tailStart:]
	result := head + fmt.Sprintf("\n... (%d bytes elided) ...\n", len(s)-maxBytes) + tail
	// If truncation hint makes the result longer than the original (input just
	// barely over maxBytes), return the original — truncation would be harmful.
	if len(result) >= len(s) {
		return s, false
	}
	return result, true
}

// ── 刀6: 运行中即封顶的前台输出缓冲（v4.374，Reasonix shellrun/bounded.go
// 蒸馏）──────────────────────────────────────────────────────────────────

const (
	// outputHeadKeep 是截断后保留的头部字节预算。
	outputHeadKeep = 1 << 20 // 1 MiB
	// outputTailKeep 是截断后滚动保留的尾部字节预算。
	outputTailKeep = 64 << 10 // 64 KiB
)

// boundedOutput 是 Write 即封顶的输出缓冲：内存峰值恒有界（约 1.07 MiB/
// 流），与「进程退出后再截断」有本质区别——`yes`、失控构建这类不退出的
// 命令不再能把 app 内存吃穿。超预算后保留头部 + 滚动尾部，丢弃中段并
// 记数；String() 输出「头 + 截断标记（含丢弃字节数）+ 尾」。
type boundedOutput struct {
	head      []byte
	tail      []byte // outputTailKeep 固定环形
	tailStart int
	tailLen   int
	total     int
	doneHead  bool // head 写满后转尾环
}

func (b *boundedOutput) Write(p []byte) (int, error) {
	n := len(p)
	b.total += n
	if !b.doneHead {
		room := outputHeadKeep - len(b.head)
		if n <= room {
			b.head = append(b.head, p...)
			return n, nil
		}
		b.head = append(b.head, p[:room]...)
		p = p[room:]
		b.doneHead = true
	}
	if b.tail == nil {
		b.tail = make([]byte, outputTailKeep)
	}
	for len(p) > 0 {
		c := copy(b.tail[b.tailStart:], p)
		b.tailStart = (b.tailStart + c) % outputTailKeep
		if b.tailLen < outputTailKeep {
			b.tailLen += c
			if b.tailLen > outputTailKeep {
				b.tailLen = outputTailKeep
			}
		}
		p = p[c:]
	}
	return n, nil
}

func (b *boundedOutput) String() string {
	if !b.doneHead {
		return string(b.head)
	}
	var out []byte
	out = append(out, b.head...)
	tail := make([]byte, 0, b.tailLen)
	if b.tailLen == outputTailKeep {
		tail = append(tail, b.tail[b.tailStart:]...)
		tail = append(tail, b.tail[:b.tailStart]...)
	} else {
		tail = append(tail, b.tail[:b.tailLen]...)
	}
	dropped := b.total - len(b.head) - b.tailLen
	out = append(out, fmt.Sprintf("\n[... output truncated while running — %d bytes dropped (head/tail kept) ...]\n", dropped)...)
	out = append(out, tail...)
	return string(out)
}
