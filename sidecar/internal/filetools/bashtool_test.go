// bashtool_test.go — bash 工具加固面测试（2026-12-27 审计批）。
//
// 覆盖：真实 Git Bash 执行与退出码、长命令落临时脚本 / 短命令保 argv、超时
// 收树（含量具「有牙」自证）、正常返回收后台子进程、有界输出、GB18030 解码、
// 递归删除闸（执行面 + 纯函数分类表）、heredoc 截断硬失败与匹配器、空命令
// 实收参数面、Description 契约、cwd 经 resolvePath。
//
// V4 测试对账（用户令「V4 的工具测试一起移过来，函数名原样保留」）：本文件
// 内 V4 原名条目 = TestBashDeletesChildDirectoryDirectly /
// TestGuardRecursiveDelete{PowerShell,PowerShellV11,CmdShell,FindXargs,
// FindExecAndOptions,...} / TestBash_{LongCommandRunsFromScript,
// ShortCommandKeepsArgv,EmptyCommandReportsReceivedKeys,
// EmptyBodyGivesTheProvenWayOut,MissingCommandDataObject} /
// TestHeredoc{TruncationBecomesHardFailure,WarningMatcher} /
// TestBashDescriptionNamesResolvedInterpreter。主体在 V5 不存在的（V4 sandbox
// publish / fail-closed / xlsx 回执注记 / heredoc JSON 模式）见台账分片
// v4-test-ledger.d/filetools.json 的 na 条目。与 V4 不同的断言逐处注明依据。
//
// 纪律：全部用例在 t.TempDir() 里造文件，不碰仓库与用户数据；杀进程只限
// 测试自己起的探针（sleep <marker>）。
package filetools

import (
	"bytes"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
	"unicode/utf16"
	"unicode/utf8"
)

// sleepMarker 测试专用探针参数：sleep 61.7——命令行里出现这个值即可认定是
// 本批测试起的进程（正常机器不会有 sleep 61.7）。
const sleepMarker = "61.7"

// runBash 在 workDir（=cmd.Dir=guard dir）下跑一条 bash 工具调用。
func runBash(t *testing.T, workDir string, args map[string]any) (string, error) {
	t.Helper()
	return NewBashTool(workDir).Execute(bg(), mustArgs(t, args))
}

// psEncode PowerShell -EncodedCommand 的 base64 UTF-16LE 编码——绕开 shell
// 引号转义坑（脚本里的引号原样进入，不经任何一层 shell 解析）。
func psEncode(script string) string {
	u := utf16.Encode([]rune(script))
	b := make([]byte, len(u)*2)
	for i, v := range u {
		binary.LittleEndian.PutUint16(b[i*2:], v)
	}
	return base64.StdEncoding.EncodeToString(b)
}

// bashSleepPids 列出命令行含 sleepMarker 的 sleep.exe 进程（PID → 命令行）。
// 走 CIM（Get-CimInstance）：wmic 在新 Windows 已移除，tasklist 又看不到命令行。
func bashSleepPids(t *testing.T) map[int]string {
	t.Helper()
	script := `Get-CimInstance Win32_Process -Filter "Name='sleep.exe'" | ForEach-Object { "$($_.ProcessId)|$($_.CommandLine)" }`
	out, err := exec.Command("powershell", "-NoProfile", "-NonInteractive", "-EncodedCommand", psEncode(script)).Output()
	if err != nil {
		t.Fatalf("sleep 进程探测失败: %v（输出 %q）", err, string(out))
	}
	pids := map[int]string{}
	for _, line := range strings.Split(string(out), "\n") {
		line = strings.TrimSpace(line)
		i := strings.Index(line, "|")
		if i <= 0 {
			continue
		}
		pid, perr := strconv.Atoi(line[:i])
		if perr != nil {
			continue
		}
		if strings.Contains(line[i+1:], sleepMarker) {
			pids[pid] = line[i+1:]
		}
	}
	return pids
}

// sleepPidDiff 取 after 相对 before 的新增项（机器上可能有别人的 sleep.exe，
// 只看自己 marker 的差集还不够——探针之间也要互不污染，一律用差集）。
func sleepPidDiff(before, after map[int]string) map[int]string {
	out := map[int]string{}
	for pid, cl := range after {
		if _, ok := before[pid]; !ok {
			out[pid] = cl
		}
	}
	return out
}

// bashPollUntil 轮询 cond 直到成立或超时；失败时带上最后一次的描述。
func bashPollUntil(t *testing.T, what string, window time.Duration, cond func() (bool, string)) {
	t.Helper()
	var last string
	end := time.Now().Add(window)
	for time.Now().Before(end) {
		ok, why := cond()
		if ok {
			return
		}
		last = why
		time.Sleep(400 * time.Millisecond)
	}
	t.Fatalf("%s：等待超时（%s）", what, last)
}

// ── 1. 基本执行与退出码 ──────────────────────────────────────────────────

func TestBashBasicExecAndHonestExitCode(t *testing.T) {
	dir := t.TempDir()
	out, err := runBash(t, dir, map[string]any{"cmd": "echo hello"})
	if err != nil {
		t.Fatalf("echo: %v", err)
	}
	if !strings.HasPrefix(out, "exit=0") || !strings.Contains(out, "hello") {
		t.Fatalf("基本执行回执不对: %q", out)
	}
	out, err = runBash(t, dir, map[string]any{"cmd": "exit 3"})
	if err != nil {
		t.Fatalf("exit 3 应作为带回执的正常返回（不置错）: %v", err)
	}
	if !strings.HasPrefix(out, "exit=3") {
		t.Fatalf("失败回执必须是真实退出码 3，got %q", out)
	}
	if strings.Contains(out, "exit=1") {
		t.Fatalf("不得一律 exit=1: %q", out)
	}
}

// ── 2. 长命令落临时脚本 / 短命令保 argv（V4 bash_longcmd_test.go 原名移植）──

// TestBash_LongCommandRunsFromScript 2026-11-27 AI 反馈 #5 根修回归：Windows 上
// 经 argv 传 bash -c 的命令行超过约 8.2K 字符会被静默截断（退出码仍为 0）。
// 超过阈值的命令必须改走临时脚本、完整送达——一条远超上限的 heredoc 写出的
// 文件要一行不少。（V4 断言经 (bash{shell,workDir}).Execute；V5 字段名 cmd、
// 工具为 NewBashTool，断言同语义。）
func TestBash_LongCommandRunsFromScript(t *testing.T) {
	dir := t.TempDir()
	var sb strings.Builder
	sb.WriteString("cat <<'EOF' > out.txt\n")
	const n = 400
	for i := 0; i < n; i++ {
		fmt.Fprintf(&sb, "line-%04d %s\n", i, strings.Repeat("数据块", 8))
	}
	sb.WriteString("EOF\nwc -l < out.txt\n")
	cmd := sb.String()
	if utf8.RuneCountInString(cmd) <= bashArgvCap {
		t.Fatalf("测试命令应超过脚本阈值：%d", utf8.RuneCountInString(cmd))
	}
	// V5 增补：执行前后 os.TempDir() 下 gaea-bash-*.sh 数量不变（脚本用后即删）。
	count := func() int {
		m, _ := filepath.Glob(filepath.Join(os.TempDir(), "gaea-bash-*.sh"))
		return len(m)
	}
	before := count()
	out, err := runBash(t, dir, map[string]any{"cmd": cmd})
	if err != nil {
		t.Fatalf("长命令应完整执行: %v（输出 %q）", err, out)
	}
	if strings.Contains(out, "here-document") {
		t.Fatalf("长 heredoc 不应再被截断: %q", out)
	}
	data, rerr := os.ReadFile(filepath.Join(dir, "out.txt"))
	if rerr != nil {
		t.Fatalf("heredoc 应写出文件: %v", rerr)
	}
	if got := strings.Count(string(data), "\n"); got != n || !strings.Contains(string(data), "line-0399") {
		t.Fatalf("heredoc 应一行不少：得到 %d 行（应为 %d），尾部 %q", got, n, string(data[len(data)-40:]))
	}
	if after := count(); after != before {
		t.Fatalf("执行后临时脚本必须已删（gaea-bash-*.sh %d → %d）", before, after)
	}
}

// TestBash_ShortCommandKeepsArgv 阈值以内的短命令照旧走 argv -c，不改道；
// 超长命令改走脚本文件，脚本内容与命令体一致，清理后文件不在。
// 与 V4 的差异：V5 的 longCommandScript 不带 shell 路径与沙箱参数（argv 只有
// bash 的参数段），故没有「沙箱强制时不改道」子用例（V5 无沙箱，有意差异）。
func TestBash_ShortCommandKeepsArgv(t *testing.T) {
	argv, cleanup, switched, err := longCommandScript("echo hi")
	if err != nil || switched || len(argv) != 2 || argv[0] != "-c" || argv[1] != "echo hi" {
		t.Fatalf("短命令不应改道：%v switched=%v err=%v", argv, switched, err)
	}
	cleanup()
	// 改道：argv 只剩脚本路径，脚本内容与命令体一致，清理后文件不在。
	long := strings.Repeat("x", bashArgvCap+10)
	argv, cleanup, switched, err = longCommandScript(long)
	if err != nil || !switched || len(argv) != 1 || argv[0] == "" {
		t.Fatalf("长命令应改走脚本文件：%v switched=%v err=%v", argv, switched, err)
	}
	data, rerr := os.ReadFile(argv[0])
	cleanup()
	if rerr != nil || string(data) != long {
		t.Fatalf("临时脚本内容应与命令体一致: %v", rerr)
	}
	if _, err := os.Stat(argv[0]); !os.IsNotExist(err) {
		t.Fatalf("清理后临时脚本应已删除: %v", err)
	}
}

// ── 3. 量具有牙 + 超时收树 ────────────────────────────────────────────────

// TestBashSleepDetectorHasTeeth 先证明检测方法能查到活着的进程：起一个
// detached sleep（不进 Job Object），探测器必须能看到它——否则后面的
// 「进程已收」结论全是空话。
func TestBashSleepDetectorHasTeeth(t *testing.T) {
	bashExe, err := findBash()
	if err != nil {
		t.Skip("本机无 Git Bash")
	}
	before := bashSleepPids(t)
	// detached：bash 立即退出、sleep 留活；Stdout 置 nil（不握管道，Wait 不被拖）。
	probe := exec.Command(bashExe, "-c", "sleep "+sleepMarker+" & echo started")
	probe.Stdout = nil
	probe.Stderr = nil
	if err := probe.Start(); err != nil {
		t.Fatalf("起探针: %v", err)
	}
	if err := probe.Wait(); err != nil {
		t.Fatalf("探针 bash 应正常退出: %v", err)
	}
	var found map[int]string
	bashPollUntil(t, "探测器必须看到 detached sleep（量具有牙）", 8*time.Second, func() (bool, string) {
		found = sleepPidDiff(before, bashSleepPids(t))
		return len(found) > 0, fmt.Sprintf("差异集=%v", found)
	})
	// 清理：杀掉探针并等它消失，不污染后续用例（探针进程只限这里起的）。
	for pid := range found {
		_ = exec.Command("taskkill", "/F", "/PID", strconv.Itoa(pid)).Run()
	}
	bashPollUntil(t, "探针 sleep 已清理", 8*time.Second, func() (bool, string) {
		left := sleepPidDiff(before, bashSleepPids(t))
		return len(left) == 0, fmt.Sprintf("仍存活=%v", left)
	})
}

// TestBashTimeoutReapsProcessTree 超时必须收整棵树：孙进程（bash -c 里的
// sleep）与前台 sleep 一起被 Job Object 收掉——不是只杀 bash 本体。
func TestBashTimeoutReapsProcessTree(t *testing.T) {
	dir := t.TempDir()
	before := bashSleepPids(t)
	out, err := runBash(t, dir, map[string]any{
		"cmd":        `bash -c "sleep ` + sleepMarker + `" & sleep ` + sleepMarker,
		"timeout_ms": 1500,
	})
	if err == nil {
		t.Fatalf("超时必须报错，got out=%q", clip(out, 200))
	}
	if !strings.Contains(err.Error(), "超时") || !strings.Contains(err.Error(), "进程树") {
		t.Fatalf("超时回执要如实说时长与进程树收尾，got %q", err.Error())
	}
	bashPollUntil(t, "超时后整棵进程树（含孙进程 sleep）应已被收", 10*time.Second, func() (bool, string) {
		left := sleepPidDiff(before, bashSleepPids(t))
		return len(left) == 0, fmt.Sprintf("仍存活=%v", left)
	})
}

// ── 4. 正常返回后后台子进程被收 ──────────────────────────────────────────

func TestBashReapsBackgroundChildOnNormalReturn(t *testing.T) {
	dir := t.TempDir()
	before := bashSleepPids(t)
	out, err := runBash(t, dir, map[string]any{"cmd": "sleep " + sleepMarker + " & echo done"})
	if err != nil {
		t.Fatalf("后台子进程用例: %v", err)
	}
	if !strings.Contains(out, "exit=0") || !strings.Contains(out, "done") {
		t.Fatalf("正常返回回执不对: %q", out)
	}
	bashPollUntil(t, "正常返回后后台 sleep 应已被收（不再残留）", 10*time.Second, func() (bool, string) {
		left := sleepPidDiff(before, bashSleepPids(t))
		return len(left) == 0, fmt.Sprintf("仍存活=%v", left)
	})
}

// ── 5. 有界输出 ──────────────────────────────────────────────────────────

func TestBashBoundedOutput(t *testing.T) {
	dir := t.TempDir()
	out, err := runBash(t, dir, map[string]any{"cmd": "yes 0123456789 | head -c 2000000"})
	if err != nil {
		t.Fatalf("大输出用例: %v", err)
	}
	if len(out) > 132*1024 {
		t.Fatalf("回执应封顶（≤132KB），got %d bytes", len(out))
	}
	if !strings.Contains(out, "中间省略") || !strings.Contains(out, "共 2000000 字节") {
		t.Fatalf("截断标记要带省略量与总量: %q …", clip(out, 200))
	}
	if !strings.HasPrefix(out, "exit=0\n0123456789\n") {
		t.Fatalf("头部内容应保留: %q", clip(out, 60))
	}
	// head -c 2000000 恰好切在行中（2000000 mod 11 = 2）：尾部以 "01" 收尾。
	if !strings.HasSuffix(out, "01") {
		t.Fatalf("尾部内容应保留（head -c 精确截断点）: %q", clip(out[len(out)-60:], 60))
	}
	if strings.Count(out, "0123456789") < 1400 {
		t.Fatalf("头（16KB≈1490 行）与尾（112KB≈10240 行）都应保留整行内容")
	}
}

// ── 6. GB18030 解码 ──────────────────────────────────────────────────────

func TestBashGB18030OutputDecoded(t *testing.T) {
	dir := t.TempDir()
	// \xc4\xe3\xba\xc3 = 「你好」的 GBK/GB18030 字节（V4 同款用例）。
	out, err := runBash(t, dir, map[string]any{"cmd": `printf '\xc4\xe3\xba\xc3\n'`})
	if err != nil {
		t.Fatalf("printf: %v", err)
	}
	if !strings.Contains(out, "你好") {
		t.Fatalf("非 UTF-8 输出应按 GB18030 解码为「你好」，got %q", out)
	}
}

// ── 7. 递归删除闸：执行面（V4 bash_delete_exec_test.go 原名移植 + V5 增补形态）──

// TestBashDeletesChildDirectoryDirectly 工作区内递归删除一律拒（fb-稚龙-1211
// 文风大修 P0#2 拍板 A，2026-12-11）：执行面与静态 guard 同口径；工作区外
// 递归删除维持直接执行，且不得生成 .trash 副本或把目标「移动」过去。
// V4 主体（①②⑥⑦ + 无 .trash）+ V5 增补形态（卷根 /c/、~、非递归单文件、
// 变量目标 fail-closed、find -delete）。
func TestBashDeletesChildDirectoryDirectly(t *testing.T) {
	dir := t.TempDir()
	buildDir := filepath.Join(dir, "build")
	if err := os.MkdirAll(buildDir, 0o755); err != nil {
		t.Fatal(err)
	}
	keep := writeTemp(t, dir, "keepme.txt", "keep")
	art := writeTemp(t, buildDir, "artifact.txt", "x")
	home, err := os.UserHomeDir()
	if err != nil {
		t.Skip("no home dir")
	}
	bt := NewBashTool(dir)

	// ① 工作目录本身：rm -rf . 拒，文件原样。
	if out, err := bt.Execute(bg(), mustArgs(t, map[string]any{"cmd": "rm -rf ."})); err == nil {
		t.Fatalf("rm -rf . 应拒，got out=%q", out)
	}
	// ② cwd 内子目录：拒（带 parallel agents 出路文案），目标原样。
	if out, err := bt.Execute(bg(), mustArgs(t, map[string]any{"cmd": "rm -rf build"})); err == nil || !strings.Contains(err.Error(), "parallel agents") {
		t.Fatalf("cwd 内递归 rm 应拒（带出路），err=%v out=%q", err, out)
	}
	if _, err := os.Stat(art); err != nil {
		t.Fatalf("拒绝后目标必须原样保留: %v", err)
	}
	// V4 原件断言：不得生成 .trash 副本或把目标「移动」过去（V5 无 .trash
	// 机制，同口径钉住防回潮）。
	if _, err := os.Stat(filepath.Join(dir, ".trash")); !os.IsNotExist(err) {
		t.Fatalf("rm 不得创建 .trash 回退: %v", err)
	}
	// ③ 卷根（MSYS 形态）拒。
	if out, err := bt.Execute(bg(), mustArgs(t, map[string]any{"cmd": "rm -rf /c/"})); err == nil {
		t.Fatalf("卷根递归删除应拒，got out=%q", out)
	}
	// ④ ~（home 本身）拒，home 仍在。
	if out, err := bt.Execute(bg(), mustArgs(t, map[string]any{"cmd": "rm -rf ~"})); err == nil || !strings.Contains(err.Error(), "home") {
		t.Fatalf("rm -rf ~ 应拒（home 系），err=%v out=%q", err, out)
	}
	if _, err := os.Stat(home); err != nil {
		t.Fatalf("home 必须原样保留: %v", err)
	}
	// ⑤ 非递归 rm 单文件：照常执行。
	if _, err := bt.Execute(bg(), mustArgs(t, map[string]any{"cmd": "rm keepme.txt"})); err != nil {
		t.Fatalf("非递归 rm 应放行: %v", err)
	}
	if _, err := os.Stat(keep); !os.IsNotExist(err) {
		t.Fatalf("非递归 rm 应真删: %v", err)
	}
	// ⑥ cwd 之外（另一个 TempDir 树）的递归删除：放行（V4 刻意偏差），目标真删。
	ext := t.TempDir()
	extVictim := filepath.Join(ext, "victim")
	if err := os.MkdirAll(extVictim, 0o755); err != nil {
		t.Fatal(err)
	}
	writeTemp(t, extVictim, "junk.txt", "j")
	if _, err := bt.Execute(bg(), mustArgs(t, map[string]any{"cmd": "rm -rf " + filepath.ToSlash(extVictim)})); err != nil {
		t.Fatalf("工作区外的递归删除应放行（temp 清理）: %v", err)
	}
	if _, err := os.Stat(extVictim); !os.IsNotExist(err) {
		t.Fatalf("放行的递归删除应真删: %v", err)
	}
	// ⑦ find -delete 嵌套形态：起点在 cwd 内 → 拒（V4 语义：起点=删除树根）。
	findCmd := "find " + filepath.ToSlash(buildDir) + " -name '*.txt' -delete"
	if out, err := bt.Execute(bg(), mustArgs(t, map[string]any{"cmd": findCmd})); err == nil || !strings.Contains(err.Error(), "parallel agents") {
		t.Fatalf("find -delete 起点在 cwd 内应拒，err=%v out=%q", err, out)
	}
	if _, err := os.Stat(art); err != nil {
		t.Fatalf("find 拒绝后目标必须原样保留: %v", err)
	}
	// ⑧ 变量目标：fail-closed。
	if out, err := bt.Execute(bg(), mustArgs(t, map[string]any{"cmd": "rm -rf $HOME/x"})); err == nil || !strings.Contains(err.Error(), "literal") {
		t.Fatalf("变量目标应 fail-closed（要求字面路径重试），err=%v out=%q", err, out)
	}
}

// ── 7b. 递归删除闸：纯函数分类表（V4 bash_delete_test.go 搬移）──────────

func guardCheck(command, workDir string, ps bool) deleteVerdict {
	return guardRecursiveDelete(command, workDir, ps)
}

func TestGuardRecursiveDeleteRejectsCatastrophic(t *testing.T) {
	home, err := os.UserHomeDir()
	if err != nil {
		t.Skip("no home dir")
	}
	wd := filepath.Join(home, "proj", "ws")
	cases := []struct {
		name    string
		command string
		workDir string
	}{
		{"根", "rm -rf /", wd},
		{"home 本身", "rm -rf " + home, wd},
		{"home 波浪号", "rm -rf ~", wd},
		{"home 祖先", "rm -rf " + filepath.Dir(home), wd},
		{"工作目录本身", "rm -rf " + wd, wd},
		{"工作目录祖先", "rm -rf " + filepath.Dir(filepath.Dir(wd)), wd},
		{"相对路径上级", "rm -rf ../..", wd},
		{"相对路径点", "rm -rf .", wd},
		{"链式尾部灾难", "go build ./... && rm -rf /", wd},
		{"rm 单独 -r", "rm -r /", wd},
		{"长旗标", "rm --recursive /", wd},
		{"find -delete 起点=工作目录", "find " + wd + " -name '*.tmp' -delete", wd},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			v := guardCheck(tc.command, tc.workDir, false)
			if !v.reject {
				t.Fatalf("应拒绝: %s", tc.command)
			}
			if v.reason == "" {
				t.Fatal("拒绝必须带诚实说明")
			}
		})
	}
	// 卷根（Windows 形态）
	for _, cmd := range []string{"rm -rf C:\\", "rm -rf C:", "rm -rf C:/"} {
		if v := guardCheck(cmd, wd, false); !v.reject {
			t.Fatalf("应拒绝卷根: %s", cmd)
		}
	}
}

func TestGuardRecursiveDeleteAllowsLegit(t *testing.T) {
	home, _ := os.UserHomeDir()
	wd := filepath.Join(home, "proj", "ws")
	allow := []string{
		"rm -rf /tmp/gaea-walkthrough",        // temp 清理（工作区外普通递归删除=刻意偏差，放行）
		"rm file.txt",                         // 非递归
		"rm -f file.txt",                      // -f 不含 r
		"ls -r",                               // 递归旗标但不是 rm
		"grep -r foo .",                       // 同上
		"git clean -fdx",                      // git 面不在本 guard 范围
		"find " + wd + " -name '*.go' -print", // find 无 -delete
		"go test ./... && go vet ./...",       // 无删除
		"rm " + filepath.Join(wd, "a") + " " + filepath.Join(wd, "b"), // 多目标非递归
	}
	for _, cmd := range allow {
		if v := guardCheck(cmd, wd, false); v.reject {
			t.Fatalf("应放行 %q，被拒: %s", cmd, v.reason)
		}
	}
}

// 工作区内递归删除一律拦（fb-稚龙-1211 拍板 A）：相对/绝对/find -delete 形态都拒。
func TestGuardRecursiveDeleteInsideWorkspace(t *testing.T) {
	home, _ := os.UserHomeDir()
	wd := filepath.Join(home, "proj", "ws")
	block := []string{
		"rm -rf tmp",                                    // 相对路径（文风大修事故形态）
		"rm -rf ./build",                                // 工作区内子目录
		"rm -rf " + filepath.Join(wd, "dist"),           // 工作区内绝对路径
		"rm -rf tmp1 tmp2",                              // 多目标
		"find " + filepath.Join(wd, "tmp") + " -delete", // find -delete 起点在工作区内
	}
	for _, cmd := range block {
		v := guardCheck(cmd, wd, false)
		if !v.reject {
			t.Fatalf("工作区内递归删除应拦: %s", cmd)
		}
		if !strings.Contains(v.reason, "parallel agents") {
			t.Fatalf("拒绝理由必须带出路与事故背景: %s", v.reason)
		}
	}
}

func TestGuardRecursiveDeleteNonliteralFailClosed(t *testing.T) {
	wd := "/home/u/ws"
	for _, cmd := range []string{
		"rm -rf $TMPDIR/x",
		"rm -rf build/*",
		"rm -rf ${OUT}",
		"rm -rf ~/$DIR",
	} {
		v := guardCheck(cmd, wd, false)
		if !v.reject {
			t.Fatalf("字面性不足应 fail-closed: %s", cmd)
		}
		if !strings.Contains(v.reason, "literal") {
			t.Fatalf("拒绝说明应指出字面性: %s", cmd)
		}
	}
}

func TestGuardRecursiveDeleteFindXargs(t *testing.T) {
	wd := "/home/u/ws"
	// find 起点=工作目录喂给 xargs rm -rf → 拒
	if v := guardCheck("find "+wd+" -name '*.tmp' -print0 | xargs -0 rm -rf", wd, false); !v.reject {
		t.Fatal("find|xargs rm -rf 应拒")
	}
	// find 工作区内子目录喂给 xargs rm -f → 放行（非递归）
	if v := guardCheck("find "+wd+"/logs -name '*.log' -print0 | xargs -0 rm -f", wd, false); v.reject {
		t.Fatalf("find 子目录普通删除应放行: %s", v.reason)
	}
}

func TestGuardRecursiveDeleteFindExecAndOptions(t *testing.T) {
	wd := "/home/u/ws"
	for _, cmd := range []string{
		"find /home/u/ws -exec rm -rf {} ;",        // find -exec 嵌套递归
		"find /home/u/ws -execdir rm -rf {} +",     // -execdir：树根按命中项漂移
		"find /home/u/ws -L -name '*.tmp' -delete", // -follow/-L ⇒ unknownOption fail-closed
		"rm -rf --unknown-flag /home/u",            // 未知长旗标 fail-closed
		"rm -Z -rf /home/u",                        // 未知短旗标 fail-closed
	} {
		if v := guardCheck(cmd, wd, false); !v.reject {
			t.Fatalf("应拒: %s", cmd)
		}
	}
	// 工作区内递归删除（拍板 A）：-- 后目标/组合短旗标/长旗标缩写形态照常分类，
	// 分类完仍拦。
	for _, cmd := range []string{
		"rm -rf -- /home/u/ws/build", // -- 后目标照常分类
		"rm -rfv ./build",            // 组合短旗标含已知字符
		"rm --rec ./build",           // 长旗标前缀缩写（上游 HasPrefix 口径）
	} {
		if v := guardCheck(cmd, wd, false); !v.reject || !strings.Contains(v.reason, "parallel agents") {
			t.Fatalf("工作区内递归删除应拦: %s（%+v）", cmd, v)
		}
	}
	if v := guardCheck("find /home/u/ws/logs -exec rm {} ;", wd, false); v.reject {
		t.Fatalf("-exec 非递归 rm 应放行: %s", v.reason)
	}
}

func TestGuardRecursiveDeleteWrappers(t *testing.T) {
	wd := "/home/u/ws"
	for _, cmd := range []string{
		"sudo rm -rf /",             // 包装解包
		"sudo rm -rf /home/u",       // sudo + home
		"env rm -rf /",              // env 直包
		"env FOO=1 rm -rf /",        // env 带赋值
		"nohup rm -rf /home/u",      // nohup
		"sudo -k rm -rf /",          // 白名单外 sudo 旗标 → 解包失败 → 递归参数扫描
		"sudo -u root rm -rf /home", // -u 取值跳过后仍是灾难目标
		"xargs rm -rf",              // 裸 xargs：删除树根未知
		"echo x | xargs rm -rf",     // 管道 xargs（起点不可静态定）
		"sudo rm -rf ./build",       // 包装但目标在工作区内
		"env TMPDIR=/x rm -rf ./build",
	} {
		if v := guardCheck(cmd, wd, false); !v.reject {
			t.Fatalf("应拒: %s", cmd)
		}
	}
	// 无关基座不放删除语义（上游 default 分支）
	if v := guardCheck("echo rm -rf file", wd, false); v.reject {
		t.Fatalf("应放行: %s", v.reason)
	}
}

func TestGuardRecursiveDeleteQuotesSurvive(t *testing.T) {
	home, err := os.UserHomeDir()
	if err != nil {
		t.Skip("no home dir")
	}
	wd := "/home/u/ws"
	// 引号内路径照常分类（用平台真实绝对路径——Windows 下 POSIX 形不是 IsAbs）
	if v := guardCheck(`rm -rf "`+home+`"`, wd, false); !v.reject {
		t.Fatal("引号包裹的灾难目标应拒")
	}
	// 引号内的分号不切段（整体仍是一个 rm——目标含分号形态按字面分类）
	if v := guardCheck(`rm -rf "/tmp/a;b"`, wd, false); v.reject {
		t.Fatalf("合法带分号路径应放行: %s", v.reason)
	}
}

func TestGuardRecursiveDeletePowerShell(t *testing.T) {
	wd := `C:\Users\u\ws`
	reject := []string{
		"Remove-Item -Recurse -Force C:\\Users\\u", // home（或 wd 祖先，依机器真实 home 而定）
		"Remove-Item -Path C:\\ -Recurse",          // 卷根
		"rm -Recurse C:\\Users",                    // PS 的 rm 别名 + home 祖先
		"ri -r C:\\Users\\u\\ws",                   // ri 别名 + 工作目录
	}
	for _, cmd := range reject {
		if v := guardCheck(cmd, wd, true); !v.reject {
			t.Fatalf("PS 应拒绝: %s", cmd)
		}
	}
	// 工作区内递归删除（拍板 A）：PS 形态同样拦。
	for _, cmd := range []string{
		"Remove-Item -Recurse -Force .\\build",        // 工作区内相对
		"Remove-Item -Recurse C:\\Users\\u\\ws\\dist", // 工作区内绝对
	} {
		if v := guardCheck(cmd, wd, true); !v.reject || !strings.Contains(v.reason, "parallel agents") {
			t.Fatalf("PS 工作区内递归删除应拦: %s（%+v）", cmd, v)
		}
	}
	allow := []string{
		"Get-ChildItem -Recurse", // 非删除
	}
	for _, cmd := range allow {
		if v := guardCheck(cmd, wd, true); v.reject {
			t.Fatalf("PS 应放行 %q: %s", cmd, v.reason)
		}
	}
}

func TestGuardRecursiveDeletePowerShellV11(t *testing.T) {
	wd := `C:\Users\u\ws`
	reject := []string{
		"Remove-Item -Path:C:\\ -Recurse",              // 冒号内联 Path + 卷根（v1 漏）
		"Remove-Item -Path C:\\ -Recurse",              // 分离式 Path
		"rd -Recurse C:\\Users\\u",                     // rd 别名（v1 漏）
		"rmdir -Recurse C:\\Users",                     // rmdir 别名
		"Remove-Item -Weird -Recurse C:\\Users\\u\\ws", // 未知旗标 fail-closed
	}
	for _, cmd := range reject {
		if v := guardCheck(cmd, wd, true); !v.reject {
			t.Fatalf("PS 应拒: %s", cmd)
		}
	}
	allow := []string{
		"Remove-Item -Recurse:$false -Path C:\\Users", // 显式关递归（v1 会误伤）
	}
	for _, cmd := range allow {
		if v := guardCheck(cmd, wd, true); v.reject {
			t.Fatalf("PS 应放行 %q: %s", cmd, v.reason)
		}
	}
	// 工作区内递归删除（拍板 A）：内联取值+合法目标形态同样拦（.\\build 在 ws 内）。
	if v := guardCheck("Remove-Item -Confirm:SilentlyContinue -Recurse .\\build", wd, true); !v.reject || !strings.Contains(v.reason, "parallel agents") {
		t.Fatalf("PS 工作区内递归删除应拦，got %+v", v)
	}
}

func TestGuardRecursiveDeleteCmdShell(t *testing.T) {
	wd := "C:\\Users\\u\\ws"
	reject := []string{
		"cmd /c rd /s /q C:\\Users\\u", // cmd.exe rd /s
		`cmd /c "rd /s /q C:\"`,        // 引号负载卷根
	}
	for _, cmd := range reject {
		if v := guardCheck(cmd, wd, false); !v.reject {
			t.Fatalf("cmd 应拒: %s", cmd)
		}
	}
	if v := guardCheck("cmd /c go build ./...", wd, false); v.reject {
		t.Fatalf("cmd 非删除应放行: %s", v.reason)
	}
}

// ── 8. heredoc 截断硬失败（V4 bash_heredoc_test.go 原名移植）──────────────

// TestHeredocTruncationBecomesHardFailure 未闭合 heredoc 必须硬失败（rc=0 也
// 不许冒充成功）。与 V4 的差异：V4 断言 *tool.Failure{Subcode:"HEREDOC_TRUNCATED",
// EffectState:EffectUnknown, NextAction 含 write_file/edit_file}；V5 无结构化
// Failure 信封（有意差异，裸 error 承载同文案），故改断言裸 error 文案与出路。
func TestHeredocTruncationBecomesHardFailure(t *testing.T) {
	dir := t.TempDir()
	out, err := runBash(t, dir, map[string]any{"cmd": "cat <<'EOF'\nhello"})
	if err == nil {
		t.Fatalf("未闭合 heredoc 必须硬失败（rc=0 也不许冒充成功），got out=%q", out)
	}
	if !strings.Contains(err.Error(), "heredoc 未闭合") || !strings.Contains(err.Error(), "write_file") {
		t.Fatalf("硬失败文案要带回显与出路（V4 的 NextAction 语义），got %q", err.Error())
	}
	if !strings.Contains(out, "hello") {
		t.Fatalf("失败应保留已收到的输出体供诊断: %q", out)
	}
}

// TestHeredocWarningMatcher 匹配器单元口径（V4 原名移植，正反两例同 V4）。
func TestHeredocWarningMatcher(t *testing.T) {
	for _, stderr := range []string{
		"/usr/bin/bash: line 9: warning: here-document at line 2 delimited by end-of-file (wanted `EOF')",
		"bash: warning: here-document at line 4 delimited by end-of-file",
	} {
		if !heredocTruncated(stderr) {
			t.Fatalf("matcher missed %q", stderr)
		}
	}
	if heredocTruncated("warning: something else") {
		t.Fatal("unrelated warning must not be classified as heredoc truncation")
	}
}

// ── 9. 空命令实收参数面（V4 bash_emptyargs_test.go 原名移植）──────────────
//
// 三条移植自 V4，行为本体在 bashtool.go emptyCommandError（V4 bash.go 同款）。
// 与 V4 的差异逐处注明：V4 结构化 tool.Failure{Code:CodeValidationError} → V5
// 裸 error；V4 合法字段是 command，V5 是 cmd——「键名错」形态样本沿革：
// 首版用 {"command":…}（V4 的字段名恰是 V5 的错键），2026-12-30 起 command
// 成了 cmd 的接受别名（fbmy8pbgel-0 族），改用真未知键 {"cmdline":…}。

// TestBash_EmptyCommandReportsReceivedKeys 实测反馈⑥：空参数错误必须报实收
// 参数面——第一次就暴露「0 键」vs「键名错」两种形态，并原样回显参数体。
func TestBash_EmptyCommandReportsReceivedKeys(t *testing.T) {
	b := NewBashTool(t.TempDir())
	cases := []struct {
		name string
		args string
		want string
	}{
		{"空对象", `{}`, "0 个参数键"},
		{"键名错", `{"cmdline":"echo hi"}`, "1 个参数键（cmdline）"},
		{"cmd 空串", `{"cmd":"","cwd":""}`, "2 个参数键"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := b.Execute(bg(), json.RawMessage(tc.args))
			if err == nil {
				t.Fatal("空 cmd 必须报错")
			}
			// V4 此处断言 f.Code == tool.CodeValidationError；V5 裸 error 无信封。
			if !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("错误应含 %q（实收参数面），实得: %v", tc.want, err)
			}
			// 语义主干：V4 是 "command is required"，V5 字段名 cmd。
			if !strings.Contains(err.Error(), "cmd is required") {
				t.Fatalf("保留语义主干，实得: %v", err)
			}
			// 2026-11-21 反馈 P1-8 补刀：原始参数体必须回显——键数定位不了
			// 「参数在到达工具前就丢了」的传输面丢参（回显走 %q 转义口径）。
			wantEcho := fmt.Sprintf("原始参数回显（%d 字节）：%q", len(tc.args), tc.args)
			if !strings.Contains(err.Error(), wantEcho) {
				t.Fatalf("错误应回显原始参数体 %q，实得: %v", wantEcho, err)
			}
		})
	}
}

// TestBash_EmptyBodyGivesTheProvenWayOut 2026-11-26 造价反馈（旺平 #1）：参数体
// 是 {} 时模型「照提示把 cmd 放进字段重试」五次五空。空体必须换话术——点名
// 「命令没发出来」并给出实测走得通的绕行（write_file 落盘 + 短命令）；键名错
// 的形态不带这句（那不是空体）。
func TestBash_EmptyBodyGivesTheProvenWayOut(t *testing.T) {
	b := NewBashTool(t.TempDir())
	_, err := b.Execute(bg(), json.RawMessage(`{}`))
	if err == nil {
		t.Fatal("空参数体必须报错")
	}
	for _, want := range []string{"本次收到 0 个参数键", "命令没发出来", "write_file"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("空体话术应含 %q，实得: %v", want, err)
		}
	}
	_, err = b.Execute(bg(), json.RawMessage(`{"cmdline":"echo hi"}`))
	if err == nil {
		t.Fatal("缺 cmd 必须报错")
	}
	if strings.Contains(err.Error(), "命令没发出来") {
		t.Errorf("键名错的形态不应套空体话术，实得: %v", err)
	}
	// command 不再当错键样本——它是 cmd 的接受别名（fbmy8pbgel-0 族，
	// 2026-12-30），别名接受与回执点名见 bashtool_alias_test.go。
}

// TestBash_MissingCommandDataObject 2026-11-27 AI 反馈 #2（包2 会话日志实锤）：
// 模型把一份数据字典整个当成 bash 的参数发出来（37 个键、没有 command），连发
// 4 次。报错要点名「这是数据对象、不是命令」并指路；键排序输出——旧报错按 map
// 随机序罗列，模型以为参数每次都被打散。
func TestBash_MissingCommandDataObject(t *testing.T) {
	b := NewBashTool(t.TempDir())
	_, err := b.Execute(bg(), json.RawMessage(`{"BC02":5929.68,"BC01":15506.11,"BC37":48.5,"BC03":29836.17}`))
	if err == nil {
		t.Fatal("缺 cmd 必须报错")
	}
	for _, want := range []string{"4 个参数键", "（BC01,BC02,BC03,BC37）", "数据对象", "不是命令", "write_file 把它写成 JSON 文件", "bash 执行脚本路径"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("数据对象话术应含 %q，实得: %v", want, err)
		}
	}
	// 键多时限长：列前 12 个并说明已排序。
	var big strings.Builder
	big.WriteString("{")
	for i := 0; i < 40; i++ {
		if i > 0 {
			big.WriteString(",")
		}
		fmt.Fprintf(&big, `"item-code-%02d":%d`, 39-i, i)
	}
	big.WriteString("}")
	_, err = b.Execute(bg(), json.RawMessage(big.String()))
	if err == nil || !strings.Contains(err.Error(), "40 个参数键（item-code-00,item-code-01,item-code-02,item-code-03,item-code-04,item-code-05,item-code-06,item-code-07,item-code-08,item-code-09,item-code-10,item-code-11 …（共 40 个，已排序））") {
		t.Fatalf("键多时应按序列前 12 个并说明总数，实得: %v", err)
	}
	// 键名写错（单个未知键）不是数据对象，仍走通用话术。
	// （样本沿革：V4 原例 {"cmd":"echo hi"} 在 V5 合法，改 {"command":…}；
	// 2026-12-30 起 command 也是接受别名，再改 {"cmdline":…}——真未知键。）
	_, err = b.Execute(bg(), json.RawMessage(`{"cmdline":"echo hi"}`))
	if err == nil || strings.Contains(err.Error(), "数据对象") {
		t.Fatalf("单个错键不应套数据对象话术，实得: %v", err)
	}
}

// ── 9b. Description 契约（V4 bash_description_test.go 原名移植）──────────

// TestBashDescriptionNamesResolvedInterpreter 描述必须点名解释器并拒 PowerShell
// 语法。与 V4 的差异：V5 旁车壳恒为 Git Bash——无 CompactDescription、无
// PowerShell 壳变体（有意差异，bashtool.go 头注），故 V4 的两分支断言收成
// 单分支；解释器名 V4 断言 "bash -c" 字样，V5 以「Git Bash」承载。
func TestBashDescriptionNamesResolvedInterpreter(t *testing.T) {
	text := BashTool{}.Description()
	if !strings.Contains(text, "Git Bash") || !strings.Contains(text, "not PowerShell") {
		t.Fatalf("description should identify Git Bash and reject PowerShell syntax: %s", text)
	}
	var schema struct {
		Properties struct {
			Cmd struct {
				Description string `json:"description"`
			} `json:"cmd"`
		} `json:"properties"`
	}
	if err := json.Unmarshal(BashTool{}.Schema(), &schema); err != nil {
		t.Fatalf("schema 应是合法 JSON: %v", err)
	}
	if !strings.Contains(schema.Properties.Cmd.Description, "Git Bash") {
		t.Fatalf("schema 的 cmd 描述应点名 Git Bash: %s", schema.Properties.Cmd.Description)
	}
}

// ── 10. cwd 解析 ──────────────────────────────────────────────────────────

func TestBashCwdPosixRootRejectedMsysResolved(t *testing.T) {
	dir := t.TempDir()
	// POSIX 根锚定路径：拒 + 指引（此前会被静默解析到旁车启动根下）。
	_, err := runBash(t, dir, map[string]any{"cmd": "pwd", "cwd": "/tmp"})
	if err == nil {
		t.Fatal("/tmp 这类 POSIX 根锚定 cwd 必须被拒")
	}
	if !strings.Contains(err.Error(), "POSIX") || !strings.Contains(err.Error(), "盘符") {
		t.Fatalf("拒绝文案要带指引（盘符写法），got %q", err.Error())
	}
	// MSYS 盘符形态：翻译成盘符后可解析，命令真在该目录执行——用 canary
	// 文件落地位置证明（bash 的 pwd 会把 Git 安装映射下的 %TEMP% 显示为
	// /tmp/...，字符串比对不可靠，落点才是硬证据）。
	msys := "/" + strings.ToLower(dir[:1]) + filepath.ToSlash(dir[2:])
	out, err := runBash(t, dir, map[string]any{"cmd": "touch canary.txt && pwd", "cwd": msys})
	if err != nil {
		t.Fatalf("MSYS 形态 cwd 应可解析: %v", err)
	}
	if _, err := os.Stat(filepath.Join(dir, "canary.txt")); err != nil {
		t.Fatalf("命令应在 %s（MSYS %s）执行——canary 未落到该目录: %v（out=%q）", dir, msys, err, out)
	}
}

// ── 有界缓冲单元口径（V4 bash_bounded_test.go 搬移，常量与标记 V5 化）────

func TestBoundedOutputSmallPassthrough(t *testing.T) {
	var b boundedOutput
	if _, err := b.Write([]byte("hello world")); err != nil {
		t.Fatal(err)
	}
	if got := b.render(decodeConsole); got != "hello world" {
		t.Fatalf("small output must pass through verbatim, got %q", got)
	}
}

func TestBoundedOutputCapsWhileRunning(t *testing.T) {
	var b boundedOutput
	big := bytes.Repeat([]byte("x"), bashOutHeadKeep+bashOutTailKeep*2+123)
	if _, err := b.Write(big); err != nil {
		t.Fatal(err)
	}
	got := b.render(decodeConsole)
	if len(got) >= len(big) {
		t.Fatalf("buffer must stay bounded: got %d bytes for %d input", len(got), len(big))
	}
	if !strings.Contains(got, "中间省略") {
		t.Fatal("missing truncation marker")
	}
	if !strings.HasPrefix(got, "x") || !strings.HasSuffix(got, "x") {
		t.Fatal("head and tail must be preserved")
	}
}

func TestBoundedOutputRollingTail(t *testing.T) {
	var b boundedOutput
	if _, err := b.Write(bytes.Repeat([]byte("a"), bashOutHeadKeep+10)); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Write(bytes.Repeat([]byte("z"), bashOutTailKeep)); err != nil {
		t.Fatal(err)
	}
	got := b.render(decodeConsole)
	if !strings.HasSuffix(got, strings.Repeat("z", bashOutTailKeep)) {
		t.Fatal("rolling tail must keep the most recent bytes")
	}
}

// 截断点必须回退到 UTF-8 rune 边界：跨头/尾边界的多字节字符不得劈成半截。
func TestBoundedOutputRuneBoundary(t *testing.T) {
	var b boundedOutput
	data := strings.Repeat("a", bashOutHeadKeep-1) + "中" + strings.Repeat("b", bashOutTailKeep+10)
	if _, err := b.Write([]byte(data)); err != nil {
		t.Fatal(err)
	}
	got := b.render(decodeConsole)
	i := strings.Index(got, "…（中间省略")
	if i < 0 {
		t.Fatalf("应有截断标记: %q", clip(got, 120))
	}
	// 截断标记带前导换行，got[:i] = 头部文本 + "\n"——头部必须以完整 rune 收尾。
	if !strings.HasSuffix(got[:i], "aaaa\n") {
		t.Fatalf("头部应回退到 rune 边界（不得以半个「中」收尾）: %q", clip(got[i-40:], 40))
	}
	j := strings.LastIndex(got, "…\n")
	if j < 0 {
		t.Fatalf("截断标记应以 …\\n 收尾")
	}
	if tail := got[j+len("…\n"):]; !strings.HasPrefix(tail, "bbbb") {
		t.Fatalf("尾部应从 rune 边界起（不得以「中」的后半个字起）: %q", clip(tail, 20))
	}
	if strings.ContainsRune(got, '\ufffd') {
		t.Fatal("不得出现半字符替换符")
	}
}
