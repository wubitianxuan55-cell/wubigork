package app

// Programming board: managed DeepSeek Harness Web inside gaea.
//
// The Web runtime is intentionally isolated from the official desktop app:
//   root: C:\AI\dsh
//   home: C:\AI\dsh\home
//   port: 3091
//
// gaea starts the npm CLI directly (not start-web.cmd), injects only the four
// isolated path variables, captures the one-time process-token URL printed by
// DSH, and exposes that URL to the embedded ProgrammingPage iframe.

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/gaea/gaea/internal/gaea/fileutil"
	"github.com/gaea/gaea/internal/gaea/proc"
)

const (
	defaultProgrammingWebRoot = `C:\AI\dsh`
	programmingWebPort        = 3091
	programmingWebBaseURL     = "http://dsh.wails.localhost:3091"
	programmingWebTrustedHost = "dsh.wails.localhost:3091"
	// 升级 DSH 运行时或 dsh-wubi 时必须同批抬这两个常量：preflight 把运行时与
	// 插件版本都当作启动闸，避免「文件还在但补丁目标已变」的半升级状态。
	programmingWebExpected       = "0.2.3-alpha.4"
	programmingWebPluginExpected = "2.2.0"
	programmingWebNodeVersion    = "24.24.0"
	programmingWebNodeEngine     = "^24.22.3 || >=26.13.1"
	programmingWebNodeRuntimeDir = "node-v24.24.0-win-x64"
	programmingWebReadyTimeout   = 30 * time.Second
	programmingWebMaxLogTailLine = 200
)

type programmingWebPluginSpec struct {
	Name    string
	Label   string
	Version string
	Exempt  bool
}

var programmingWebPluginStack = []programmingWebPluginSpec{
	{Name: "dshmarket", Label: "插件市场", Version: "1.88.0"},
	{Name: "@changfenhuang/dsh-genui", Label: "GenUI", Version: "0.18.0"},
	{Name: "dsh-context", Label: "上下文洞察", Version: "0.93.0"},
	{Name: "dsh-unlag", Label: "UnLag", Version: "1.17.18"},
	{Name: "@michengai/dsh-skills-manager", Label: "技能管理", Version: "1.5.9"},
	{Name: "dsh-better-sidebar", Label: "增强侧栏", Version: "0.34.0-alpha.4"},
	{Name: "dsh-bloom-theme", Label: "Bloom 主题", Version: "0.33.0"},
	{Name: "dsh-nebula-memory", Label: "记忆星云", Version: "2.11.5"},
	{Name: "dsh-ops", Label: "Ops 工作流", Version: "0.5.7", Exempt: true},
}

var (
	programmingWebMu           sync.Mutex
	programmingWebCmd          *exec.Cmd
	programmingWebJob          uintptr
	programmingWebPID          int
	programmingWebStartedAt    time.Time
	programmingWebToken        string
	programmingWebStarting     bool
	programmingWebDetached     bool
	programmingWebTokenPattern = regexp.MustCompile(`https?://[^\s]+\?token=([A-Za-z0-9._~-]+)`)
)

var (
	programmingWebPortOpenFn       = programmingWebPortOpen
	programmingWebPIDAliveFn       = programmingWebPIDAlive
	programmingWebReleaseTrackedFn = proc.ReleaseTracked
	// 遗孤回收判定缝（2026-11-23 根修）：netstat/PowerShell 探针与树杀
	// 动作均可在单测里替换。
	programmingWebPortOwnerFn = programmingWebPortOwner
	programmingWebIsOurPIDFn  = programmingWebIsOurWebPID
	programmingWebKillTreeFn  = func(pid int) error { return killProcessTree(pid) }
	programmingWebNodeProbeFn = programmingWebNodeProbe
)

type programmingWebSession struct {
	PID       int       `json:"pid"`
	Token     string    `json:"token"`
	Root      string    `json:"root"`
	StartedAt time.Time `json:"started_at"`
}

func programmingWebRoot() string {
	if v := strings.TrimSpace(os.Getenv("GAEA_DSH_ROOT")); v != "" {
		return filepath.Clean(v)
	}
	return defaultProgrammingWebRoot
}

func programmingWebHome(root string) string {
	if v := strings.TrimSpace(os.Getenv("GAEA_DSH_HOME")); v != "" {
		return filepath.Clean(v)
	}
	return filepath.Join(root, "home")
}

func programmingWebAgentsHome(root string) string {
	if v := strings.TrimSpace(os.Getenv("GAEA_DSH_AGENTS_HOME")); v != "" {
		return filepath.Clean(v)
	}
	return filepath.Join(root, "home", "agents")
}

func programmingWebBase(root string) string {
	return filepath.Join(root, "node_modules", "@deepseek-ai")
}

func programmingWebEntry(root string) string {
	return filepath.Join(programmingWebBase(root), "dsh", "lib", "bin.js")
}

func programmingWebNodePath(root string) string {
	if v := strings.TrimSpace(os.Getenv("GAEA_DSH_NODE")); v != "" {
		return filepath.Clean(v)
	}
	return filepath.Join(root, "runtime", programmingWebNodeRuntimeDir, "node.exe")
}

func programmingWebNodeCandidates(root string) []string {
	candidates := []string{programmingWebNodePath(root)}
	if path, err := exec.LookPath("node"); err == nil {
		candidates = append(candidates, path)
	}
	seen := make(map[string]bool, len(candidates))
	out := make([]string, 0, len(candidates))
	for _, candidate := range candidates {
		candidate = strings.TrimSpace(candidate)
		if candidate == "" {
			continue
		}
		candidate = filepath.Clean(candidate)
		key := strings.ToLower(candidate)
		if seen[key] {
			continue
		}
		seen[key] = true
		out = append(out, candidate)
	}
	return out
}

func programmingWebReadNodeVersion(path string) string {
	cmd := exec.Command(path, "--version")
	proc.HideWindow(cmd)
	out, err := cmd.Output()
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(out))
}

// programmingWebNodeVersionSupported mirrors DSH 0.2.3-alpha.4's engine range:
// Node 24.22.3+ on the 24 line, or Node 26.13.1+. Node 25 is intentionally not
// accepted by the upstream package.
func programmingWebNodeVersionSupported(version string) bool {
	version = strings.TrimPrefix(strings.TrimSpace(version), "v")
	parts := strings.Split(version, ".")
	if len(parts) < 3 {
		return false
	}
	major, errMajor := strconv.Atoi(parts[0])
	minor, errMinor := strconv.Atoi(parts[1])
	patchText := parts[2]
	if cut := strings.IndexAny(patchText, "-+"); cut >= 0 {
		patchText = patchText[:cut]
	}
	patch, errPatch := strconv.Atoi(patchText)
	if errMajor != nil || errMinor != nil || errPatch != nil {
		return false
	}
	switch {
	case major == 24:
		return minor > 22 || (minor == 22 && patch >= 3)
	case major >= 26:
		return major > 26 || minor > 13 || (minor == 13 && patch >= 1)
	default:
		return false
	}
}

func programmingWebNodeProbe(root string) (string, string, bool) {
	var fallbackPath, fallbackVersion string
	for _, candidate := range programmingWebNodeCandidates(root) {
		if !fileExists(candidate) {
			continue
		}
		version := programmingWebReadNodeVersion(candidate)
		if version == "" {
			continue
		}
		if fallbackPath == "" {
			fallbackPath, fallbackVersion = candidate, version
		}
		if programmingWebNodeVersionSupported(version) {
			return candidate, version, true
		}
	}
	return fallbackPath, fallbackVersion, false
}

func programmingWebLogPath(root string) string {
	if v := strings.TrimSpace(os.Getenv("GAEA_DSH_WEB_LOG")); v != "" {
		return filepath.Clean(v)
	}
	return filepath.Join(programmingWebHome(root), "dsh-web.log")
}

func programmingWebSessionPath(root string) string {
	return filepath.Join(programmingWebHome(root), ".gaea-web-session.json")
}

func programmingWebPortOpen() bool {
	conn, err := net.DialTimeout("tcp", fmt.Sprintf("127.0.0.1:%d", programmingWebPort), 350*time.Millisecond)
	if err != nil {
		return false
	}
	_ = conn.Close()
	return true
}

// waitPortReleased 阻塞等端口释放（上限 timeout；100ms 步进）。
func waitPortReleased(timeout time.Duration) {
	deadline := time.Now().Add(timeout)
	for programmingWebPortOpenFn() && time.Now().Before(deadline) {
		time.Sleep(100 * time.Millisecond)
	}
}

// programmingWebPortOwner 探测 3091 监听者的 PID（netstat -ano 解析；
// 0=未知/未找到）。只在端口冲突的冷路径调用。
func programmingWebPortOwner() int {
	cmd := exec.Command("netstat", "-ano", "-p", "tcp")
	proc.HideWindow(cmd)
	out, err := cmd.Output()
	if err != nil {
		return 0
	}
	return parseNetstatListenPID(string(out), programmingWebPort)
}

// parseNetstatListenPID 从 netstat -ano 输出解析本机 IPv4 监听 port 的 PID
// （纯函数，单测锚点；0=未找到）。
func parseNetstatListenPID(out string, port int) int {
	needle := fmt.Sprintf("127.0.0.1:%d", port)
	for _, line := range strings.Split(out, "\n") {
		fields := strings.Fields(strings.TrimSpace(line))
		// 形态：TCP  local  foreign  state  pid（LISTENING 行）。
		if len(fields) >= 5 && strings.HasPrefix(fields[1], needle) && strings.EqualFold(fields[3], "LISTENING") {
			if pid, err := strconv.Atoi(fields[4]); err == nil {
				return pid
			}
		}
	}
	return 0
}

// programmingWebIsOurWebPID 判定 PID 是否本仓 dsh web 进程（遗孤回收判据）：
// 命令行同时含 本根路径 + dsh web 入口 + 本端口参数。经 .bin 垫片启动的命令行
// 是 `…\.bin\..\@deepseek-ai\dsh\lib\bin.js` 形态，故入口匹配用后缀段而非完整
// 绝对路径；双反斜杠塌缩后比对。冷路径（仅端口被占时），PowerShell 探一次。
func programmingWebIsOurWebPID(pid int) bool {
	if pid <= 0 {
		return false
	}
	script := fmt.Sprintf(`(Get-CimInstance Win32_Process -Filter 'ProcessId=%d').CommandLine`, pid)
	cmd := exec.Command("powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script)
	proc.HideWindow(cmd)
	out, err := cmd.Output()
	if err != nil || strings.TrimSpace(string(out)) == "" {
		return false
	}
	low := strings.ReplaceAll(strings.ToLower(string(out)), `\\`, `\`)
	return strings.Contains(low, strings.ToLower(programmingWebRoot())+`\`) &&
		strings.Contains(low, `@deepseek-ai\dsh\lib\bin.js`) &&
		strings.Contains(low, fmt.Sprintf("--port %d", programmingWebPort))
}

func programmingWebPIDAlive(pid int) bool {
	if pid <= 0 {
		return false
	}
	if runtime.GOOS != "windows" {
		p, err := os.FindProcess(pid)
		return err == nil && p != nil
	}
	out, err := programmingWebPIDProbe(pid).Output()
	if err != nil {
		return false
	}
	return strings.Contains(string(out), strconv.Itoa(pid))
}

// programmingWebPIDProbe builds the liveness probe for the owned DSH Web
// process. It runs on every status poll (ProgrammingPage refreshes each 3.5s),
// so it must carry CREATE_NO_WINDOW — a bare console-subsystem spawn from a
// GUI process allocates a visible console and flashes a cmd window per poll.
func programmingWebPIDProbe(pid int) *exec.Cmd {
	probe := exec.Command("tasklist", "/FI", fmt.Sprintf("PID eq %d", pid), "/NH")
	proc.HideWindow(probe)
	return probe
}

func programmingWebOwnedLocked() bool {
	return programmingWebPID > 0 && programmingWebPIDAliveFn(programmingWebPID)
}

func programmingWebURL(token string) string {
	if strings.TrimSpace(token) == "" {
		return programmingWebBaseURL + "/"
	}
	return programmingWebBaseURL + "/?token=" + token
}

func loadProgrammingWebSession(path string) (programmingWebSession, bool, error) {
	raw, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return programmingWebSession{}, false, nil
	}
	if err != nil {
		return programmingWebSession{}, false, err
	}
	var session programmingWebSession
	if err := json.Unmarshal(raw, &session); err != nil {
		return programmingWebSession{}, false, err
	}
	return session, true, nil
}

func saveProgrammingWebSession(path string, session programmingWebSession) error {
	raw, err := json.Marshal(session)
	if err != nil {
		return err
	}
	return fileutil.AtomicWrite(path, raw, 0o600)
}

func clearProgrammingWebSession(path string) {
	if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
		slog.Warn("清理 DSH Web 持久会话失败", "path", path, "error", err)
	}
}

// adoptProgrammingWebSession reconnects a detached DSH Web process left by a
// previous gaea instance. The token is stored with the PID so the embedded page
// and the stop button remain usable after reopening gaea.
func adoptProgrammingWebSession() {
	root := programmingWebRoot()
	session, ok, err := loadProgrammingWebSession(programmingWebSessionPath(root))
	if err != nil {
		slog.Warn("读取 DSH Web 持久会话失败", "error", err)
		return
	}
	if !ok {
		return
	}
	if filepath.Clean(session.Root) != filepath.Clean(root) ||
		session.PID <= 0 || strings.TrimSpace(session.Token) == "" {
		return
	}
	if !programmingWebPortOpenFn() || !programmingWebPIDAliveFn(session.PID) {
		clearProgrammingWebSession(programmingWebSessionPath(root))
		return
	}

	programmingWebMu.Lock()
	defer programmingWebMu.Unlock()
	if programmingWebCmd != nil || programmingWebPID != 0 || programmingWebStarting {
		return
	}
	programmingWebPID = session.PID
	programmingWebStartedAt = session.StartedAt
	programmingWebToken = session.Token
	programmingWebDetached = true
}

func programmingWebPackageVersion(path string) string {
	raw, err := os.ReadFile(path)
	if err != nil {
		return ""
	}
	var pkg struct {
		Version string `json:"version"`
	}
	if json.Unmarshal(raw, &pkg) != nil {
		return ""
	}
	return strings.TrimSpace(pkg.Version)
}

func programmingWebDshVersion(root string) string {
	return programmingWebPackageVersion(filepath.Join(programmingWebBase(root), "dsh", "package.json"))
}

func programmingWebPluginVersion(root string) string {
	return programmingWebPackageVersion(filepath.Join(
		programmingWebHome(root), "profiles", "web", "node_modules", "dsh-wubi", "package.json",
	))
}

func programmingWebPluginStackStatus(home string) ([]map[string]interface{}, bool) {
	profileModules := filepath.Join(home, "profiles", "web", "node_modules")
	plugins := make([]map[string]interface{}, 0, len(programmingWebPluginStack))
	ready := true
	for _, spec := range programmingWebPluginStack {
		version := programmingWebPackageVersion(filepath.Join(
			profileModules, filepath.FromSlash(spec.Name), "package.json",
		))
		ok := version == spec.Version
		if !ok {
			ready = false
		}
		plugins = append(plugins, map[string]interface{}{
			"name":     spec.Name,
			"label":    spec.Label,
			"version":  version,
			"expected": spec.Version,
			"ok":       ok,
			"exempt":   spec.Exempt,
		})
	}
	return plugins, ready
}

// programmingWebREAReady 判定隔离 REA 就绪。2026-11-08 起 REA MCP（229 个
// mcp__rea__* 工具 ≈60K+ tokens）只挂红队预设（.agent-presets/redteam/
// agent.cordis.yml 的 rea-mcp 行），不再进 home 级 cordis.patch.yml——标准/
// PTC/极简会话工具定义因此从 ≈84k 降到 ≈20k。就绪判定=预设文件挂载 rea-mcp +
// 引擎脚本与技能文件在位（2026-11-10 漂移刀前查 cordis.patch.yml 的
// 「serverName: rea」标记行，该标记已随本改动删除）。
func programmingWebREAReady(root, home, agentsHome string) bool {
	preset := filepath.Join(home, ".agent-presets", "redteam", "agent.cordis.yml")
	config, err := os.ReadFile(preset)
	if err != nil || !strings.Contains(string(config), "id: rea-mcp") {
		return false
	}
	server := filepath.Join(root, "rea", "node_modules", "rea-agents", "scripts", "rea.mjs")
	skill := filepath.Join(agentsHome, "skills", "reverse-engineer-anything", "SKILL.md")
	return fileExists(server) && fileExists(skill)
}

func programmingWebWithin(child, root string) bool {
	rel, err := filepath.Rel(root, child)
	if err != nil {
		return false
	}
	return rel == "." || (rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator)))
}

// GetProgrammingWebStatus reports liveness and returns the tokenized iframe URL
// only for the process owned by this gaea instance.
func (a *App) GetProgrammingWebStatus() map[string]interface{} {
	adoptProgrammingWebSession()
	programmingWebMu.Lock()
	pid := programmingWebPID
	token := programmingWebToken
	started := programmingWebStartedAt
	starting := programmingWebStarting
	owned := programmingWebOwnedLocked()
	detached := programmingWebDetached
	programmingWebMu.Unlock()

	running := programmingWebPortOpenFn()
	if !running {
		owned = false
	}
	uptime := int64(0)
	if owned && !started.IsZero() {
		uptime = int64(time.Since(started).Seconds())
		if uptime < 0 {
			uptime = 0
		}
	}
	url := programmingWebBaseURL + "/"
	if owned {
		url = programmingWebURL(token)
	}
	root := programmingWebRoot()
	return map[string]interface{}{
		"running":        running,
		"owned":          owned,
		"starting":       starting,
		"pid":            pid,
		"url":            url,
		"root":           root,
		"home":           programmingWebHome(root),
		"version":        programmingWebDshVersion(root),
		"plugin_version": programmingWebPluginVersion(root),
		"log":            programmingWebLogPath(root),
		"uptime_s":       uptime,
		"detached":       detached,
	}
}

// GetProgrammingWebPreflight validates the isolated install before starting.
func (a *App) GetProgrammingWebPreflight() map[string]interface{} {
	root := programmingWebRoot()
	home := programmingWebHome(root)
	agentsHome := programmingWebAgentsHome(root)
	base := programmingWebBase(root)
	nodePath, nodeVersion, nodeVersionOK := programmingWebNodeProbeFn(root)
	nodeFound := nodePath != "" && fileExists(nodePath)
	version := programmingWebDshVersion(root)
	pluginVersion := programmingWebPluginVersion(root)
	installReady := fileExists(programmingWebEntry(root))
	profileReady := fileExists(filepath.Join(home, "profiles", "web", "package.json"))
	pluginFound := fileExists(filepath.Join(home, "profiles", "web", "node_modules", "dsh-wubi", "package.json"))
	pluginVersionOK := pluginVersion == programmingWebPluginExpected
	pluginReady := pluginFound && pluginVersionOK
	pluginStack, pluginStackOK := programmingWebPluginStackStatus(home)
	reaReady := programmingWebREAReady(root, home, agentsHome)
	isolated := programmingWebWithin(home, root) &&
		programmingWebWithin(agentsHome, root) &&
		programmingWebWithin(base, root)
	portFree := !programmingWebPortOpenFn()
	versionOK := version == programmingWebExpected
	allReady := nodeFound && nodeVersionOK && installReady && profileReady && pluginReady &&
		pluginStackOK && reaReady && isolated && versionOK && portFree
	return map[string]interface{}{
		"node_found":        nodeFound,
		"node_path":         nodePath,
		"node_version":      nodeVersion,
		"node_version_ok":   nodeVersionOK,
		"node_engine":       programmingWebNodeEngine,
		"node_recommended":  programmingWebNodeVersion,
		"install_ready":     installReady,
		"profile_ready":     profileReady,
		"plugin_ready":      pluginReady,
		"plugin_version":    pluginVersion,
		"plugin_expected":   programmingWebPluginExpected,
		"plugin_version_ok": pluginVersionOK,
		"plugin_stack_ok":   pluginStackOK,
		"plugins":           pluginStack,
		"rea_ready":         reaReady,
		"isolated":          isolated,
		"version_ok":        versionOK,
		"port_free":         portFree,
		"all_ready":         allReady,
		"root":              root,
		"home":              home,
		"agents_home":       agentsHome,
		"base":              base,
		"version":           version,
		"expected":          programmingWebExpected,
	}
}

func programmingWebEnv(root string) []string {
	overrides := map[string]string{
		"DSH_HOME":               programmingWebHome(root),
		"DSH_AGENTS_HOME":        programmingWebAgentsHome(root),
		"DSH_BASE":               programmingWebBase(root),
		"DSH_WUBI_ISOLATED_ROOT": root,
	}
	out := make([]string, 0, len(os.Environ())+len(overrides))
	for _, entry := range os.Environ() {
		key, _, ok := strings.Cut(entry, "=")
		if ok {
			if _, replaced := overrides[key]; replaced {
				continue
			}
		}
		out = append(out, entry)
	}
	for key, value := range overrides {
		out = append(out, key+"="+value)
	}
	return out
}

func extractProgrammingWebToken(line string) string {
	match := programmingWebTokenPattern.FindStringSubmatch(line)
	if len(match) < 2 {
		return ""
	}
	return match[1]
}

func readProgrammingWebTokenFromLog(path string, offset int64) string {
	raw, err := os.ReadFile(path)
	if err != nil {
		return ""
	}
	if offset < 0 || offset > int64(len(raw)) {
		offset = 0
	}
	raw = raw[offset:]
	match := programmingWebTokenPattern.FindSubmatch(raw)
	if len(match) < 2 {
		return ""
	}
	return string(match[1])
}

func redactProgrammingWebLogToken(path, token string) {
	if token == "" {
		return
	}
	raw, err := os.ReadFile(path)
	if err != nil || !bytes.Contains(raw, []byte(token)) {
		return
	}
	replacement := []byte("<redacted>")
	if len(token) < len(replacement) {
		replacement = bytes.Repeat([]byte("*"), len(token))
	} else {
		replacement = append(replacement, bytes.Repeat([]byte("*"), len(token)-len(replacement))...)
	}
	redacted := bytes.ReplaceAll(raw, []byte(token), replacement)
	if len(redacted) != len(raw) {
		return
	}
	f, err := os.OpenFile(path, os.O_WRONLY, 0)
	if err != nil {
		return
	}
	defer func() { _ = f.Close() }()
	_, _ = f.WriteAt(redacted, 0)
}

func captureProgrammingWebToken(path string, offset int64) string {
	token := readProgrammingWebTokenFromLog(path, offset)
	if token == "" {
		return ""
	}
	redactProgrammingWebLogToken(path, token)
	return token
}

// StartProgrammingWeb starts the isolated DSH Web. It is idempotent while the
// owned process or an in-progress start is active.
func (a *App) StartProgrammingWeb() error {
	adoptProgrammingWebSession()
	programmingWebMu.Lock()
	if programmingWebStarting || programmingWebOwnedLocked() {
		programmingWebMu.Unlock()
		return nil
	}
	if programmingWebPortOpenFn() {
		// 2026-11-23 根修「窗口被占用」：内嵌模式的 node 不写会话文件，壳被
		// 强杀（taskkill/崩溃）时经 cmd 中间层的它会活成遗孤占住端口，
		// adopt 不了、启动报错。占用者若是本仓 dsh web 遗孤（命令行=本根
		// 入口+本端口）→ 自动回收再启动；异进程仍诚实拒绝（附 PID）。
		if pid := programmingWebPortOwnerFn(); pid > 0 && programmingWebIsOurPIDFn(pid) {
			slog.Info("回收自家 DSH Web 遗孤进程", "pid", pid)
			if err := programmingWebKillTreeFn(pid); err != nil {
				slog.Warn("遗孤回收失败", "pid", pid, "error", err)
			}
			waitPortReleased(2 * time.Second)
		}
		if programmingWebPortOpenFn() {
			holder := programmingWebPortOwnerFn()
			programmingWebMu.Unlock()
			if holder > 0 {
				return fmt.Errorf("端口 %d 已被进程 %d 占用；为避免与桌面版或外部 Web 冲突，请先停止该进程", programmingWebPort, holder)
			}
			return fmt.Errorf("端口 %d 已被非 gaea 实例占用；为避免与桌面版或外部 Web 冲突，请先停止该进程", programmingWebPort)
		}
	}
	programmingWebStarting = true
	programmingWebMu.Unlock()

	defer func() {
		programmingWebMu.Lock()
		programmingWebStarting = false
		programmingWebMu.Unlock()
	}()

	pre := a.GetProgrammingWebPreflight()
	if ready, _ := pre["all_ready"].(bool); !ready {
		return fmt.Errorf(
			"DeepSeek Harness 隔离环境未就绪：node=%v install=%v profile=%v plugin=%v plugin_stack=%v rea=%v isolated=%v version=%v port_free=%v",
			pre["node_version_ok"],
			pre["install_ready"], pre["profile_ready"], pre["plugin_ready"], pre["plugin_stack_ok"],
			pre["rea_ready"], pre["isolated"], pre["version_ok"], pre["port_free"],
		)
	}
	root := programmingWebRoot()
	nodePath, nodeVersion, nodeVersionOK := programmingWebNodeProbeFn(root)
	if !nodeVersionOK {
		return fmt.Errorf("Node.js 不满足 DSH %s 要求：需要 %s，当前 %s", programmingWebExpected, programmingWebNodeEngine, nodeVersion)
	}
	logPath := programmingWebLogPath(root)
	if err := os.MkdirAll(filepath.Dir(logPath), 0o755); err != nil {
		return fmt.Errorf("创建 DSH Web 日志目录失败: %w", err)
	}
	logFile, err := os.OpenFile(logPath, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		return fmt.Errorf("打开 DSH Web 日志失败: %w", err)
	}
	logInfo, err := logFile.Stat()
	if err != nil {
		_ = logFile.Close()
		return fmt.Errorf("读取 DSH Web 日志位置失败: %w", err)
	}
	logOffset := logInfo.Size()

	cmd := exec.Command(
		nodePath,
		programmingWebEntry(root),
		"web",
		"--no-open",
		"--host", "127.0.0.1",
		"--port", strconv.Itoa(programmingWebPort),
		"--public-url", programmingWebBaseURL+"/",
		"--trusted-host", programmingWebTrustedHost,
	)
	cmd.Dir = root
	cmd.Env = programmingWebEnv(root)
	proc.HideWindow(cmd)
	// Direct file handles (not os/exec pipes) are inherited by node. They keep
	// working after gaea exits, so a detached external-browser session cannot die
	// from a broken stdout/stderr pipe.
	cmd.Stdout = logFile
	cmd.Stderr = logFile

	job, err := proc.StartTracked(cmd)
	if err != nil {
		_ = logFile.Close()
		return fmt.Errorf("启动 DSH Web 失败: %w", err)
	}
	_ = logFile.Close()
	pid := cmd.Process.Pid

	programmingWebMu.Lock()
	programmingWebCmd = cmd
	programmingWebJob = job
	programmingWebPID = pid
	programmingWebStartedAt = time.Now()
	programmingWebToken = ""
	programmingWebDetached = false
	programmingWebMu.Unlock()

	waitCh := make(chan error, 1)
	go func() {
		waitErr := cmd.Wait()
		_ = captureProgrammingWebToken(logPath, logOffset)

		programmingWebMu.Lock()
		trackedJob := programmingWebJob
		detached := programmingWebDetached
		if programmingWebCmd == cmd {
			programmingWebCmd = nil
			programmingWebJob = 0
			programmingWebPID = 0
			programmingWebStartedAt = time.Time{}
			programmingWebToken = ""
			programmingWebDetached = false
		}
		programmingWebMu.Unlock()
		if detached {
			proc.KillTree(cmd)
		} else {
			proc.KillTracked(cmd, trackedJob)
		}
		clearProgrammingWebSession(programmingWebSessionPath(root))
		waitCh <- waitErr
	}()

	timer := time.NewTimer(programmingWebReadyTimeout)
	defer timer.Stop()
	readyTick := time.NewTicker(200 * time.Millisecond)
	defer readyTick.Stop()
	sawToken := false
	for {
		select {
		case <-readyTick.C:
			if token := captureProgrammingWebToken(logPath, logOffset); token != "" {
				programmingWebMu.Lock()
				if programmingWebCmd == cmd {
					programmingWebToken = token
				}
				programmingWebMu.Unlock()
				sawToken = true
			}
			if sawToken && programmingWebPortOpenFn() {
				return nil
			}
		case waitErr := <-waitCh:
			if waitErr == nil {
				waitErr = errors.New("进程提前退出")
			}
			return fmt.Errorf("DSH Web 启动失败（pid=%d）：%w；日志：%s", pid, waitErr, logPath)
		case <-timer.C:
			_ = captureProgrammingWebToken(logPath, logOffset)
			programmingWebMu.Lock()
			if programmingWebCmd == cmd {
				programmingWebJob = 0
			}
			programmingWebMu.Unlock()
			proc.KillTracked(cmd, job)
			return fmt.Errorf("DSH Web 已在 %s 内启动但未取得可用令牌（pid=%d）；日志：%s", programmingWebReadyTimeout, pid, logPath)
		}
	}
}

// OpenProgrammingWebExternal promotes the owned DSH Web to a persistent
// external-browser session and returns its tokenized URL. The session survives
// gaea, is recorded for re-adoption, and remains stoppable from the page.
func (a *App) OpenProgrammingWebExternal() (string, error) {
	if err := a.StartProgrammingWeb(); err != nil {
		return "", err
	}
	root := programmingWebRoot()

	programmingWebMu.Lock()
	cmd := programmingWebCmd
	job := programmingWebJob
	pid := programmingWebPID
	token := programmingWebToken
	started := programmingWebStartedAt
	programmingWebMu.Unlock()
	if pid <= 0 || strings.TrimSpace(token) == "" {
		return "", errors.New("DSH Web 尚未取得可用访问令牌")
	}

	sessionPath := programmingWebSessionPath(root)
	if err := saveProgrammingWebSession(sessionPath, programmingWebSession{
		PID:       pid,
		Token:     token,
		Root:      root,
		StartedAt: started,
	}); err != nil {
		return "", fmt.Errorf("保存 DSH Web 持久会话失败: %w", err)
	}

	if job != 0 {
		if err := programmingWebReleaseTrackedFn(cmd, job); err != nil {
			clearProgrammingWebSession(sessionPath)
			return "", fmt.Errorf("释放 DSH Web 关闭回收锁失败: %w", err)
		}
	}

	programmingWebMu.Lock()
	if programmingWebPID == pid {
		if job != 0 && programmingWebJob == job {
			programmingWebJob = 0
		}
		programmingWebDetached = true
	}
	programmingWebMu.Unlock()
	return programmingWebURL(token), nil
}

// StopProgrammingWeb stops only the gaea-owned process tree, including a
// detached session re-adopted after a gaea restart.
func (a *App) StopProgrammingWeb() error {
	programmingWebMu.Lock()
	cmd := programmingWebCmd
	job := programmingWebJob
	pid := programmingWebPID
	programmingWebMu.Unlock()

	if pid <= 0 {
		if programmingWebPortOpenFn() {
			return fmt.Errorf("端口 %d 有非 gaea 实例在运行，为避免误杀请从对应启动器关闭", programmingWebPort)
		}
		return nil
	}
	if cmd == nil {
		proc.KillTreePID(pid)
		programmingWebMu.Lock()
		if programmingWebCmd == nil && programmingWebPID == pid {
			programmingWebPID = 0
			programmingWebStartedAt = time.Time{}
			programmingWebToken = ""
			programmingWebDetached = false
		}
		programmingWebMu.Unlock()
	} else {
		programmingWebMu.Lock()
		if programmingWebCmd == cmd {
			programmingWebJob = 0
		}
		programmingWebMu.Unlock()
		proc.KillTracked(cmd, job)
	}
	clearProgrammingWebSession(programmingWebSessionPath(programmingWebRoot()))
	return nil
}

func programmingWebTailLines(s string, n int) []string {
	lines := strings.Split(strings.ReplaceAll(s, "\r\n", "\n"), "\n")
	for len(lines) > 0 && lines[len(lines)-1] == "" {
		lines = lines[:len(lines)-1]
	}
	if len(lines) > n {
		lines = lines[len(lines)-n:]
	}
	return lines
}

func truncateProgrammingWebLogLine(line string, max int) string {
	if max <= 0 || utf8.RuneCountInString(line) <= max {
		return line
	}
	runes := []rune(line)
	return string(runes[:max]) + "…"
}

// ProgrammingWebLogTail returns the tail of the isolated Web log. Tokens are
// already redacted while the process output is captured.
func (a *App) ProgrammingWebLogTail(n int) map[string]interface{} {
	if n <= 0 {
		n = 50
	}
	if n > programmingWebMaxLogTailLine {
		n = programmingWebMaxLogTailLine
	}
	path := programmingWebLogPath(programmingWebRoot())
	raw, err := os.ReadFile(path)
	if err != nil {
		return map[string]interface{}{
			"exists": false,
			"path":   path,
			"lines":  []string{},
			"error":  "日志文件尚未生成（第一次启动后出现）",
		}
	}
	lines := programmingWebTailLines(string(raw), n)
	for i, line := range lines {
		lines[i] = truncateProgrammingWebLogLine(line, 1200)
	}
	return map[string]interface{}{
		"exists": true,
		"path":   path,
		"lines":  lines,
		"error":  "",
	}
}
