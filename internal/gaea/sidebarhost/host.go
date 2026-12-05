package sidebarhost

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/fsnotify/fsnotify"
	"github.com/gorilla/websocket"
)

// Options 是宿主的依赖：资产根（懒块从这里取）、git 出口、偏好落盘位、事件源
// 与 WebSocket 握手放行的页面 origin。
type Options struct {
	// Assets 是壳的静态资源根（frontend/dist 的 embed）。
	Assets fs.FS
	// Git 是 git 子命令出口（必填）。
	Git GitRunner
	// SettingsPath 是插件偏好的落盘文件；空 = settings 路由按未挂载应答。
	SettingsPath string
	// Events 是会话文件工具事件源；nil = changes.ops 恒回空窗。
	Events EventSource
	// Models 是 Git 提交说明的模型目录与生成出口；nil = 面板只能跟随但无法生成。
	Models ModelService
	// Sidechat 是持久侧聊线程服务；nil = sidechat.* 按能力缺席降级。
	Sidechat SidechatService
	// RequireRegisteredRoot：桌面壳必须为每个会话显式登记工作根，未登记会话
	// 不得回落到默认目录或客户端提示。CLI / 旧测试缺省 false。
	RequireRegisteredRoot bool
	// External 执行文件定位与 URL 外部打开；nil = open.external 如实拒绝。
	External ExternalOpener
	// AllowedOrigins 是 WebSocket 握手放行的页面 origin（如 http://wails.localhost）。
	AllowedOrigins []string
	// Logger 为空时用 slog.Default()。
	Logger *slog.Logger
}

// EventSource 是 changes.ops 的数据面：按游标给会话的文件工具事件（译成上游
// 词表；seq 是宿主自己的单调游标，客户端只回传不解读），并在游标之后出现新事件
// 时唤醒等待者（ctx 取消即返回 false）。会话读不到不算错误——回空窗。
type EventSource interface {
	SessionEvents(sessionID string, afterSeq int64, limit int) (events []any, lastSeq int64, err error)
	Wait(ctx context.Context, sessionID string, afterSeq int64) bool
}

type Host struct {
	opts           Options
	methods        map[string]methodFunc
	roots          *SessionRoots
	settings       *SettingsStore
	events         EventSource
	cache          *dirCache
	repos          *repoCache
	tokenKey       []byte
	worktreeListZ  int
	allowedOrigins map[string]bool
	agentOpens     *agentOpenRegistry
	archives       *archiveManager
	sidechatHub    *sidechatHub
	sidechatRoots  sync.Map
	log            *slog.Logger

	subagentsMu        sync.Mutex
	subagentsBySession map[string][]subagentMember
	// subagentsRootBySession 是各会话主会话自己的实时行（随子代理快照一起登记）。
	subagentsRootBySession map[string]subagentMember

	pagesMu    sync.Mutex
	pages      map[string]string
	pageOrder  []string
	chunkEtags sync.Map

	diagMu sync.Mutex
	diag   Diagnostics

	wsMu   sync.Mutex
	wsLn   net.Listener
	wsBase string
}

// RequestSignal 是一条请求到宿主时的信任信号原值（诊断用）。
type RequestSignal struct {
	Method       string `json:"method"`
	Path         string `json:"path"`
	SecFetchSite string `json:"secFetchSite,omitempty"`
	Origin       string `json:"origin,omitempty"`
	Referer      string `json:"referer,omitempty"`
}

// Diagnostics 是信任闸的可观测快照：放行/拒绝各计多少次，最近一条放行与最近一条
// 拒绝的请求各带了什么信号。装机自检（/sidebar-host-probe）靠它证明「浏览器发来的
// Sec-Fetch-Site 真的到了宿主」——被拒的响应在页面里读不到状态码，只能在这里看。
type Diagnostics struct {
	Allowed     int64          `json:"allowed"`
	Refused     int64          `json:"refused"`
	LastAllowed *RequestSignal `json:"lastAllowed,omitempty"`
	LastRefused *RequestSignal `json:"lastRefused,omitempty"`
}

const diagPathLimit = 200

func (h *Host) recordSignal(allowed bool, r *http.Request) {
	path := r.URL.Path
	if len(path) > diagPathLimit {
		path = path[:diagPathLimit] + "…"
	}
	signal := &RequestSignal{
		Method:       r.Method,
		Path:         path,
		SecFetchSite: r.Header.Get("Sec-Fetch-Site"),
		Origin:       r.Header.Get("Origin"),
		Referer:      r.Header.Get("Referer"),
	}
	h.diagMu.Lock()
	defer h.diagMu.Unlock()
	if allowed {
		h.diag.Allowed++
		h.diag.LastAllowed = signal
		return
	}
	h.diag.Refused++
	h.diag.LastRefused = signal
}

// Diagnostics 返回信任闸快照的副本。
func (h *Host) Diagnostics() Diagnostics {
	h.diagMu.Lock()
	defer h.diagMu.Unlock()
	snapshot := h.diag
	if h.diag.LastAllowed != nil {
		allowed := *h.diag.LastAllowed
		snapshot.LastAllowed = &allowed
	}
	if h.diag.LastRefused != nil {
		refused := *h.diag.LastRefused
		snapshot.LastRefused = &refused
	}
	return snapshot
}

// New 建宿主。HTTP 面挂 Wails 资产服务的 Handler；WebSocket 面另起回环监听
// （资产服务不支持升级），地址由 WSBaseUrl 给前端。
func New(opts Options) (*Host, error) {
	if opts.Git == nil {
		return nil, errors.New("sidebarhost: Options.Git is required")
	}
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		return nil, err
	}
	logger := opts.Logger
	if logger == nil {
		logger = slog.Default()
	}
	origins := map[string]bool{}
	for _, origin := range opts.AllowedOrigins {
		origins[strings.ToLower(origin)] = true
	}
	h := &Host{
		opts:                   opts,
		roots:                  newSessionRoots(),
		settings:               openSettings(opts.SettingsPath),
		events:                 opts.Events,
		cache:                  newDirCache(),
		repos:                  newRepoCache(),
		tokenKey:               key,
		allowedOrigins:         origins,
		agentOpens:             newAgentOpenRegistry(),
		archives:               newArchiveManager(),
		sidechatHub:            newSidechatHub(),
		subagentsBySession:     map[string][]subagentMember{},
		subagentsRootBySession: map[string]subagentMember{},
		log:                    logger,
	}
	h.methods = h.buildMethods()
	if opts.Sidechat != nil {
		opts.Sidechat.SetNotifier(h.notifySidechat)
	}
	return h, nil
}

// SetSessionRoot 登记一个会话的工作目录（前端会话面建会话时调用）。
func (h *Host) SetSessionRoot(sessionID, cwd string) { h.roots.Set(sessionID, cwd) }

// RemoveSession 注销会话根与纯内存快照。侧聊/子代理 transcript 落盘不动，
// 只是该会话不再有权通过 /sidebar/* 访问工作区。
func (h *Host) RemoveSession(sessionID string) {
	h.roots.Delete(sessionID)
	h.subagentsMu.Lock()
	delete(h.subagentsBySession, sessionID)
	delete(h.subagentsRootBySession, sessionID)
	h.subagentsMu.Unlock()
	h.sidechatRoots.Range(func(key, value any) bool {
		if key == sessionID || value == sessionID {
			h.sidechatRoots.Delete(key)
		}
		return true
	})
}

// SetDefaultRoot 设未登记会话的默认根（当前办公工作区）。
func (h *Host) SetDefaultRoot(cwd string) { h.roots.SetDefault(cwd) }

// SetDefaultRootFunc 设默认根的解析函数（每次请求现取，跟随办公工作区切换）。
func (h *Host) SetDefaultRootFunc(fn func() string) { h.roots.SetDefaultFunc(fn) }

// Handler 是挂到 assetserver.Options.Handler 的 HTTP 面。
func (h *Host) Handler() http.Handler { return h }

// PushAgentOpen 把一条模型发起的 sidebar_open 请求推给该会话已连接的侧栏视图；
// 没有连接时入队，等视图接上时补发。
func (h *Host) PushAgentOpen(sessionID string, request json.RawMessage) {
	h.agentOpens.push(sessionID, request)
}

// previewToken 给一个会话签一枚 HTML 预览通行令牌：进程级随机密钥的 HMAC 截断。
func (h *Host) previewToken(sessionID string) string {
	mac := hmac.New(sha256.New, h.tokenKey)
	mac.Write([]byte(sessionID))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil)[:12])
}

func (h *Host) previewTokenValid(sessionID, token string) bool {
	expected := h.previewToken(sessionID)
	return token != "" && hmac.Equal([]byte(expected), []byte(token))
}

// previewTokenTrusted 报告请求是否带着合法令牌的 HTML 预览请求。
//
// 插件的 HTML 预览是路由 src 的沙箱 iframe，文档内的相对资源请求来自 opaque
// origin（Sec-Fetch-Site: cross-site、无 Referer、Origin: null——见 fence.go 的
// 实测），过不了信任闸。做法：首次同源加载 /sidebar/html/<sid>/<path> 时 302 到
// 带令牌的同路由地址 /sidebar/html/<sid>.<令牌>/<path>，文档里的相对 URL 自动
// 继承令牌。远程页面拿不到令牌——它发的第一个请求就被闸门拒了；这条路由又只
// 服务会话根目录之下的文件。
func (h *Host) previewTokenTrusted(r *http.Request) bool {
	if r.Method != http.MethodGet || !strings.HasPrefix(r.URL.Path, "/sidebar/html/") {
		return false
	}
	rest := strings.TrimPrefix(r.URL.EscapedPath(), "/sidebar/html/")
	first, _, _ := strings.Cut(rest, "/")
	if dot := strings.LastIndexByte(first, '.'); dot > 0 {
		return h.previewTokenValid(first[:dot], first[dot+1:])
	}
	return false
}

// ServeHTTP 是 /sidebar/* 的路由入口：信任闸 → 方法 → 各路由。
func (h *Host) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	sidebarRoute := strings.HasPrefix(r.URL.Path, "/sidebar/")
	previewMediaRoute := r.URL.Path == "/video" || strings.HasPrefix(r.URL.Path, "/audio-preview/")
	if !sidebarRoute && !previewMediaRoute {
		http.NotFound(w, r)
		return
	}
	if !trusted(r) && !h.previewTokenTrusted(r) {
		h.recordSignal(false, r)
		h.log.Debug("sidebarhost: refused untrusted request",
			"method", r.Method, "path", r.URL.Path, "host", r.Host,
			"sec-fetch-site", r.Header.Get("Sec-Fetch-Site"), "origin", r.Header.Get("Origin"),
			"referer", r.Header.Get("Referer"))
		writeJSON(w, http.StatusForbidden, errEnvelope{Error: wireError{Code: "forbidden", Message: "forbidden"}})
		return
	}
	h.recordSignal(true, r)
	if previewMediaRoute {
		switch r.URL.Path {
		case "/video":
			h.servePluginMedia(w, r, videoPreviewExts)
		case "/audio-preview/meta":
			h.serveAudioPreviewMeta(w, r)
		case "/audio-preview/media":
			h.servePluginMedia(w, r, audioPreviewExts)
		default:
			http.NotFound(w, r)
		}
		return
	}
	route := strings.TrimPrefix(r.URL.Path, "/sidebar/")
	switch {
	case strings.HasPrefix(route, "api/"):
		h.serveAPI(w, r)
	case route == "write":
		h.serveWrite(w, r)
	case route == "upload":
		h.serveUpload(w, r)
	case strings.HasPrefix(route, "bundle/"):
		h.serveBundle(w, r)
	case route == "file":
		h.serveFile(w, r)
	case strings.HasPrefix(route, "html/"):
		h.serveHTML(w, r)
	case route == "archive":
		h.serveArchive(w, r)
	default:
		http.NotFound(w, r)
	}
}

var audioPreviewExts = map[string]bool{
	".mp3": true, ".wav": true, ".flac": true, ".ogg": true, ".oga": true,
	".m4a": true, ".aac": true, ".opus": true, ".wma": true,
}

var videoPreviewExts = map[string]bool{
	".mp4": true, ".webm": true, ".mov": true, ".qt": true, ".m4v": true,
	".mkv": true, ".avi": true, ".wmv": true, ".flv": true, ".ogv": true,
	".ogg": true, ".mpeg": true, ".mpg": true, ".3gp": true, ".3g2": true, ".m2ts": true,
}

// buildMethods 组 JSON API 方法表；Contract() 的清单从这里对账。
func (h *Host) buildMethods() map[string]methodFunc {
	m := map[string]methodFunc{
		"session.phase":       h.sessionPhase,
		"session.cwd":         h.sessionCwdMethod,
		"fs.tree":             h.fsTree,
		"fs.trees":            h.fsTrees,
		"fs.search":           h.fsSearch,
		"fs.read":             h.fsRead,
		"fs.readPage":         h.fsReadPage,
		"fs.rename":           h.fsRename,
		"fs.mkdir":            h.fsMkdir,
		"fs.createFile":       h.fsCreateFile,
		"fs.remove":           h.fsRemove,
		"settings.get":        h.settingsGet,
		"settings.update":     h.settingsUpdate,
		"changes.ops":         h.changesOps,
		"git.graph":           h.gitGraph,
		"git.history":         h.gitHistory,
		"workflows.list":      h.workflowsList,
		"git.models":          h.gitModels,
		"git.commit-model":    h.gitCommitModel,
		"git.suggest-message": h.gitSuggestMessage,
		"archive.build":       h.archiveBuild,
		"archive.status":      h.archiveStatus,
		"open.external":       h.openExternal,
		"subagents.live":      h.subagentsLive,
		"sidechat.start":      h.sidechatStart,
		"sidechat.prompt":     h.sidechatPrompt,
		"sidechat.cancel":     h.sidechatCancel,
		"sidechat.dispose":    h.sidechatDispose,
		"sidechat.info":       h.sidechatInfo,
		"sidechat.events":     h.sidechatEvents,
		"sidechat.dequeue":    h.sidechatDequeue,
		"sidechat.models":     h.sidechatModels,
		"sidechat.model":      h.sidechatModel,
	}
	for name, fn := range h.gitMethods() {
		m[name] = fn
	}
	for name, fn := range notMounted {
		m[name] = fn
	}
	return m
}

// notMounted 是「宿主能力缺席」的方法：按上游同款降级形状/错误码应答。每一项
// 在 Contract() 里登记为降级或缓期，由 contract_test.go 对着上游清单对账。
var notMounted = map[string]methodFunc{
	"teams.taskCreate": notMountedFunc("team-error", "the agent-teams layer is not mounted in this deployment", http.StatusServiceUnavailable),
	"teams.taskUpdate": notMountedFunc("team-error", "the agent-teams layer is not mounted in this deployment", http.StatusServiceUnavailable),
}

func notMountedFunc(code, message string, status int) methodFunc {
	return func(context.Context, payload) (any, error) { return nil, newError(code, message, status) }
}

func deferredFunc(message string) methodFunc {
	return func(context.Context, payload) (any, error) {
		return nil, newError("unavailable", message, http.StatusNotImplemented)
	}
}

// workflowsList：宿主从不跑 workflow 的部署回空表——缺席是常态，永远不是错误。
func (h *Host) workflowsList(context.Context, payload) (any, error) {
	return map[string]any{"runs": []any{}}, nil
}

// MethodStatus 是 Contract() 的一项。
type MethodStatus struct {
	Status string
	Note   string
}

// degradedMethods / deferredMethods 是方法表里还没落真实现的项（其余一律
// implemented）。contract_test.go 断言 Contract() 的键与 vendor.meta.json 的
// methods 全等：上游新增一个方法而这里没接，测试当场红。
var (
	degradedMethods = map[string]string{
		"teams.taskCreate": "gaea 无 Agent Teams 共享任务板图层",
		"teams.taskUpdate": "gaea 无 Agent Teams 共享任务板图层",
	}
	deferredMethods = map[string]string{}
)

// Contract 是本宿主对上游方法清单的应答，键与方法表完全一致。
func (h *Host) Contract() map[string]MethodStatus {
	status := make(map[string]MethodStatus, len(h.methods))
	for name := range h.methods {
		switch {
		case degradedMethods[name] != "":
			status[name] = MethodStatus{Status: "degraded", Note: degradedMethods[name]}
		case deferredMethods[name] != "":
			status[name] = MethodStatus{Status: "deferred", Note: deferredMethods[name]}
		default:
			status[name] = MethodStatus{Status: "implemented"}
		}
	}
	return status
}

// ---- JSON API ----

func (h *Host) serveAPI(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, errEnvelope{Error: wireError{Code: "method-error", Message: "method not allowed"}})
		return
	}
	method := strings.TrimPrefix(r.URL.Path, "/sidebar/api/")
	if method == "" || strings.Contains(method, "/") {
		writeError(w, newError("not-found", "unknown sidebar API method", http.StatusNotFound))
		return
	}
	p, err := readJSONBody(r, jsonBodyLimit)
	if err != nil {
		writeError(w, err)
		return
	}
	// 只认自己的方法：map 查找等价 Object.hasOwn，`constructor`/`toString` 这类
	// 原型成员永远不是方法。
	fn, ok := h.methods[method]
	if !ok {
		writeError(w, newError("not-found", fmt.Sprintf("unknown sidebar API method %q", method), http.StatusNotFound))
		return
	}
	result, err := fn(r.Context(), p)
	if err != nil {
		// changes.ops 的长轮询被客户端断开时不写响应（连接已经没了）。
		if r.Context().Err() != nil && method == "changes.ops" {
			return
		}
		writeError(w, err)
		return
	}
	writeOk(w, result)
}

// ---- 编辑器保存：文档本身就是请求体（无 JSON 转义膨胀） ----

func (h *Host) serveWrite(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, errEnvelope{Error: wireError{Code: "method-error", Message: "method not allowed"}})
		return
	}
	query := r.URL.Query()
	sessionID, target := query.Get("sessionId"), query.Get("path")
	if !query.Has("sessionId") || !query.Has("path") || target == "" {
		writeError(w, badRequest("sessionId and path are required"))
		return
	}
	cwd, err := h.sessionCwd(sessionID, query.Get("cwd"))
	if err != nil {
		writeError(w, err)
		return
	}
	// 乐观并发：客户端带上草稿所基于的 mtime；没有 = 不设闸（新文件没有基线）。
	var expected *float64
	if query.Has("expectedMtimeMs") {
		if value, err := strconv.ParseFloat(query.Get("expectedMtimeMs"), 64); err == nil {
			expected = &value
		}
	}
	content, err := readTextBody(r.Body, writeBodyGuardBytes)
	if err != nil {
		writeError(w, err)
		return
	}
	mtimeMs, err := h.writeWorkspaceText(cwd, target, content, expected)
	if err != nil {
		writeError(w, err)
		return
	}
	out := map[string]any{"ok": true}
	if mtimeMs != nil {
		out["mtimeMs"] = *mtimeMs
	}
	writeOk(w, out)
}

// readTextBody 读原文请求体（有界）；非法 UTF-8 拒绝而不是变成替换号存进文件。
func readTextBody(body io.Reader, limit int64) (string, error) {
	raw, err := io.ReadAll(io.LimitReader(body, limit+1))
	if err != nil {
		return "", badRequest("cannot read the request body: %v", err)
	}
	if int64(len(raw)) > limit {
		return "", newError("too-large", fmt.Sprintf("request body exceeds the %d byte limit", limit), http.StatusRequestEntityTooLarge)
	}
	if !utf8.Valid(raw) {
		return "", badRequest("request body is not valid UTF-8")
	}
	return string(raw), nil
}

// ---- 原始上传：一次请求写一个文件，文件夹上传按 relativePath 保留目录树 ----

func (h *Host) serveUpload(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, errEnvelope{Error: wireError{Code: "method-error", Message: "method not allowed"}})
		return
	}
	query := r.URL.Query()
	sessionID, dir, relativePath := query.Get("sessionId"), query.Get("dir"), query.Get("relativePath")
	if !query.Has("sessionId") || !query.Has("dir") || !query.Has("relativePath") || strings.TrimSpace(relativePath) == "" {
		writeError(w, badRequest("sessionId, dir, and relativePath are required"))
		return
	}
	cwd, err := h.sessionCwd(sessionID, query.Get("cwd"))
	if err != nil {
		writeError(w, err)
		return
	}
	path, size, err := h.writeWorkspaceUpload(cwd, dir, relativePath, r.Body)
	if err != nil {
		writeError(w, err)
		return
	}
	writeOk(w, map[string]any{"path": path, "size": size})
}

// ---- 懒块路由：client-{editor,mermaid,locale,terminal}.js ----

var chunkNames = map[string]bool{"editor": true, "mermaid": true, "locale": true, "terminal": true}

var chunkPathRe = regexp.MustCompile(`^/sidebar/bundle/([a-z0-9-]+)\.js$`)

// bundleAssetPaths 是一个懒块在资产根里的候选位置（embed 根是否带 dist/ 前缀）。
func bundleAssetPaths(name string) []string {
	base := "vendor/dsh-better-sidebar/lib/client-" + name + ".js"
	return []string{base, "dist/" + base}
}

// BundleDigest 是一个懒块的体积与 SHA-256。
type BundleDigest struct {
	Size   int64  `json:"size"`
	SHA256 string `json:"sha256"`
}

// BundleDigests 给四个懒块算体积与 SHA-256：装机自检让页面把经资产服务取回的
// 字节再算一遍，对得上才算「整段缓冲的大响应逐字节无损」。
func BundleDigests(assets fs.FS) (map[string]BundleDigest, error) {
	out := make(map[string]BundleDigest, len(chunkNames))
	for name := range chunkNames {
		file, err := openAsset(assets, bundleAssetPaths(name)...)
		if err != nil {
			return nil, fmt.Errorf("sidebarhost: read chunk %s: %w", name, err)
		}
		info, statErr := file.Stat()
		if statErr != nil {
			_ = file.Close()
			return nil, fmt.Errorf("sidebarhost: stat chunk %s: %w", name, statErr)
		}
		raw := readAll(file, info.Size())
		_ = file.Close()
		sum := sha256.Sum256(raw)
		out[name] = BundleDigest{Size: int64(len(raw)), SHA256: hex.EncodeToString(sum[:])}
	}
	return out, nil
}

// serveBundle 从资产根取官方产物的懒块（frontend/public/vendor/dsh-better-sidebar/lib）。
// 缓存契约带 no-cache + ETag，但永不回 304：Wails 剥掉 If-None-Match，且 WebView2
// 遇 304 会卡死（Wails 自己把 304 改写成 500）。HEAD 只回头部（客户端重激活时
// 逐块 HEAD 比对 ETag）。
func (h *Host) serveBundle(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	match := chunkPathRe.FindStringSubmatch(r.URL.Path)
	if match == nil || !chunkNames[match[1]] {
		http.NotFound(w, r)
		return
	}
	name := match[1]
	file, err := openAsset(h.opts.Assets, bundleAssetPaths(name)...)
	if err != nil {
		// 名字合法但读不出来：大声 404。
		http.NotFound(w, r)
		return
	}
	defer func() { _ = file.Close() }()
	info, statErr := file.Stat()
	if statErr != nil {
		http.NotFound(w, r)
		return
	}
	etagValue, ok := h.chunkEtags.Load(name)
	if !ok {
		etagValue = `"` + shortHash(readAll(file, info.Size())) + `"`
		h.chunkEtags.Store(name, etagValue)
	}
	etag := etagValue.(string)
	w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("ETag", etag)
	w.Header().Set("Content-Length", strconv.FormatInt(info.Size(), 10))
	if r.Method == http.MethodHead {
		w.WriteHeader(http.StatusOK)
		return
	}
	if seeker, ok := file.(io.ReadSeeker); ok {
		_, _ = seeker.Seek(0, io.SeekStart)
	}
	_, _ = io.CopyN(w, file, info.Size())
}

// openAsset 在资产根里找一个文件：embed 根可能是 dist/ 本身，也可能带着 dist/ 前缀。
func openAsset(assets fs.FS, candidates ...string) (fs.File, error) {
	if assets == nil {
		return nil, fs.ErrNotExist
	}
	var lastErr error = fs.ErrNotExist
	for _, candidate := range candidates {
		if file, err := assets.Open(candidate); err == nil {
			return file, nil
		} else {
			lastErr = err
		}
	}
	return nil, lastErr
}

func readAll(file io.Reader, size int64) []byte {
	raw := make([]byte, size)
	_, _ = io.ReadFull(file, raw)
	return raw
}

// maxInlineBytes 是经资产服务整段缓冲的响应上限（Windows 响应写入器先收进
// 内存再一次交给 WebView2）：超过它的整文件下载拒绝，而不是把进程内存吃光。
const maxInlineBytes = 256 << 20

var mediaTypes = map[string]string{
	".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
	".webp": "image/webp", ".svg": "image/svg+xml", ".bmp": "image/bmp", ".ico": "image/x-icon",
	".avif": "image/avif", ".pdf": "application/pdf", ".html": "text/html", ".htm": "text/html",
	".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
	".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf",
	".wasm": "application/wasm", ".mp4": "video/mp4", ".m4v": "video/mp4", ".webm": "video/webm",
	".ogv": "video/ogg", ".mov": "video/quicktime", ".mp3": "audio/mpeg", ".m4a": "audio/mp4",
	".aac": "audio/aac", ".wav": "audio/wav", ".flac": "audio/flac", ".ogg": "audio/ogg",
	".oga": "audio/ogg", ".opus": "audio/ogg",
}

// mediaTypeForPath 按扩展名给 /sidebar/file 与 /sidebar/html 的内容类型。
func mediaTypeForPath(path string) string {
	ext := strings.ToLower(filepath.Ext(path))
	if contentType, ok := mediaTypes[ext]; ok {
		return contentType
	}
	return "application/octet-stream"
}

var rangeRe = regexp.MustCompile(`^bytes=(\d*)-(\d*)$`)

// byteRangeOf 解一个 Range 头：kind 0 = 不处理（回 200），1 = 窗口（206），
// 2 = 满足不了（416）。只认单段形式；多段不是字节流了，按整文件回 200。
func byteRangeOf(header string, size int64) (start, end int64, kind int) {
	match := rangeRe.FindStringSubmatch(strings.TrimSpace(header))
	if match == nil {
		return 0, 0, 0
	}
	rawStart, rawEnd := match[1], match[2]
	// `bytes=-` 根本没点名任何区间；其它找不到数字的拼法也拒绝去猜。
	if rawStart == "" && rawEnd == "" {
		return 0, 0, 0
	}
	if size == 0 {
		return 0, 0, 2
	}
	parse := func(digits string) int64 {
		value, err := strconv.ParseInt(digits, 10, 64)
		if err != nil || value > 9007199254740991 {
			return -1
		}
		return value
	}
	suffix := rawStart == ""
	if suffix {
		start = max(0, size-parse(rawEnd))
	} else {
		start = parse(rawStart)
	}
	if suffix || rawEnd == "" {
		end = size - 1
	} else {
		end = min(parse(rawEnd), size-1)
	}
	if start < 0 || end < 0 {
		return 0, 0, 0
	}
	if start >= size {
		return 0, 0, 2
	}
	if start > end {
		return 0, 0, 0
	}
	return start, end, 1
}

// servePluginMedia 给 DSH 推荐的音视频预览插件提供 Range 流。两个插件分别
// 请求 /audio-preview/media 与 /video；这里复用 /sidebar/file 的会话根解析、
// 信任闸和 Range 语义，但按插件类型收紧扩展名，避免变成通用读盘口。
func (h *Host) servePluginMedia(w http.ResponseWriter, r *http.Request, allowed map[string]bool) {
	if r.Method != http.MethodGet {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	raw := r.URL.Query().Get("path")
	if raw == "" || !allowed[strings.ToLower(filepath.Ext(raw))] {
		writeError(w, newError("forbidden", "this preview route only serves its declared media extensions", http.StatusForbidden))
		return
	}
	h.serveFile(w, r)
}

// serveAudioPreviewMeta 对齐 audio 插件 host 半的元数据响应。扩展名先收紧，
// 再走与其它会话文件路由相同的登记根解析。
func (h *Host) serveAudioPreviewMeta(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	query := r.URL.Query()
	sessionID, raw := query.Get("sessionId"), query.Get("path")
	if !query.Has("sessionId") || !query.Has("path") || raw == "" {
		writeError(w, badRequest("sessionId and path are required"))
		return
	}
	if !audioPreviewExts[strings.ToLower(filepath.Ext(raw))] {
		writeError(w, newError("forbidden", "this preview route only serves audio files", http.StatusForbidden))
		return
	}
	target, err := h.resolveSessionTarget(sessionID, query.Get("cwd"), raw)
	if err != nil {
		writeError(w, err)
		return
	}
	info, err := os.Stat(target)
	if err != nil {
		writeError(w, fileReadError(target, err))
		return
	}
	if !info.Mode().IsRegular() {
		writeError(w, fsError("not a file"))
		return
	}
	writeOk(w, map[string]any{
		"path": target,
		"name": filepath.Base(target),
		"size": info.Size(),
		"mime": mediaTypeForPath(target),
	})
}

// serveFile 是编辑器图片的媒体路由：原始字节（二进制安全），?download=1 把
// 响应头切成附件让浏览器保存；对任何文件都认字节窗口——这是浏览器对本插件
// 谈 HTTP range 的唯一去处（下载续传也走它）。
func (h *Host) serveFile(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	query := r.URL.Query()
	sessionID, raw := query.Get("sessionId"), query.Get("path")
	if !query.Has("sessionId") || !query.Has("path") {
		writeError(w, badRequest("sessionId and path are required"))
		return
	}
	target, err := h.resolveSessionTarget(sessionID, query.Get("cwd"), raw)
	if err != nil {
		writeError(w, err)
		return
	}
	info, err := os.Stat(target)
	if err != nil {
		writeError(w, fileReadError(target, err))
		return
	}
	if !info.Mode().IsRegular() {
		writeError(w, fsError("not a file"))
		return
	}
	contentType := mediaTypeForPath(target)
	// 只有可脚本化的文档类型才加 opaque-origin CSP；惰性的图片/二进制保持原有
	// 响应面。nosniff + no-referrer 到处都安全。
	document := contentType == "text/html" || contentType == "application/xhtml+xml" || contentType == "image/svg+xml"
	headers := map[string]string{
		"Content-Type":           contentType,
		"Cache-Control":          "no-cache",
		"Accept-Ranges":          "bytes",
		"X-Content-Type-Options": "nosniff",
		"Referrer-Policy":        "no-referrer",
	}
	if document {
		headers["Content-Security-Policy"] = "sandbox allow-scripts allow-popups allow-downloads allow-modals; object-src 'none'"
		if contentType == "image/svg+xml" {
			headers["Content-Security-Policy"] = "sandbox; object-src 'none'"
		}
	}
	if query.Get("download") == "1" {
		headers["Content-Disposition"] = `attachment; filename*=UTF-8''` + url.PathEscape(filepath.Base(target))
	}
	start, end, kind := byteRangeOf(r.Header.Get("Range"), info.Size())
	if kind == 2 {
		for key, value := range headers {
			w.Header().Set(key, value)
		}
		w.Header().Set("Content-Range", fmt.Sprintf("bytes */%d", info.Size()))
		w.WriteHeader(http.StatusRequestedRangeNotSatisfiable)
		return
	}
	length := info.Size()
	if kind == 1 {
		length = end - start + 1
		headers["Content-Range"] = fmt.Sprintf("bytes %d-%d/%d", start, end, info.Size())
	}
	if length > maxInlineBytes {
		writeError(w, newError("fs-error", fmt.Sprintf("%q is too large to serve through the shell (%d bytes; the limit is %d)",
			filepath.Base(target), length, int64(maxInlineBytes)), http.StatusRequestEntityTooLarge))
		return
	}
	file, err := os.Open(target)
	if err != nil {
		writeError(w, fileReadError(target, err))
		return
	}
	defer func() { _ = file.Close() }()
	for key, value := range headers {
		w.Header().Set(key, value)
	}
	w.Header().Set("Content-Length", strconv.FormatInt(length, 10))
	if kind == 1 {
		w.WriteHeader(http.StatusPartialContent)
	} else {
		w.WriteHeader(http.StatusOK)
	}
	if start > 0 {
		if _, err := file.Seek(start, io.SeekStart); err != nil {
			return
		}
	}
	_, _ = io.CopyN(w, file, length)
}

func (h *Host) resolveSessionTarget(sessionID, hint, raw string) (string, error) {
	cwd, err := h.sessionCwd(sessionID, hint)
	if err != nil {
		return "", err
	}
	return resolveTarget(cwd, raw)
}

// ---- HTML 预览路由 ----

var (
	htmlDriveRe = regexp.MustCompile(`^[A-Za-z]:$`)
	htmlPrefix  = "/sidebar/html/"
)

// serveHTML 给内置 HTML 预览器提供会话 cwd 之下的文件。URL 是路径编码的，
// 预览页的相对资源（./style.css、img/x.png）解析回本路由时带着作用域——查询
// 串编码做不到这一点（浏览器解析相对引用时会丢掉查询串）。
//
// 与上游的差别：只服务会话根目录之下的文件，且带令牌通行（见
// previewTokenTrusted）。每个响应都带 CSP sandbox：预览器 iframe 内 sandbox
// 属性是边界，这个头是纵深防御——即使这个 URL 被顶层加载（预览页弹出的
// 窗口）也留在 opaque origin 里，拿不到 GUI 的同源权限。
func (h *Host) serveHTML(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	rawSegments := strings.Split(strings.TrimPrefix(r.URL.EscapedPath(), htmlPrefix), "/")
	decoded := make([]string, 0, len(rawSegments))
	for _, segment := range rawSegments {
		unescaped, err := url.PathUnescape(segment)
		if err != nil {
			writeError(w, badRequest("malformed URL encoding"))
			return
		}
		decoded = append(decoded, unescaped)
	}
	first := decoded[0]
	sessionID := first
	if dot := strings.LastIndexByte(first, '.'); dot > 0 && h.previewTokenValid(first[:dot], first[dot+1:]) {
		sessionID = first[:dot]
	}
	cwd, err := h.sessionCwd(sessionID, "")
	if err != nil {
		writeError(w, err)
		return
	}
	tail := decoded[1:]
	// 编码器在 sid 后面发的空段是 UNC 标记。
	unc := len(tail) > 0 && tail[0] == ""
	if unc {
		tail = tail[1:]
	}
	if len(tail) == 0 || hasEmpty(tail) {
		writeError(w, badRequest("sessionId and file path are required"))
		return
	}
	var path string
	switch {
	case unc:
		// 重建平台中立的 `//server/share/...`：requireAbsolute 把它解析成平台
		// 自己的 UNC 拼写。
		path = "//" + strings.Join(tail, "/")
	case strings.HasPrefix(tail[0], "~"):
		// 家目录相对（~/notes/x.html）：原样保留——加前导斜杠会让解析器永远
		// 展不开 `~`。
	case htmlDriveRe.MatchString(tail[0]):
		// Windows 盘符段（D:）不加前导斜杠：/D:/work/... 会被解析成 D:\D:\...。
		path = strings.Join(tail, "/")
	default:
		path = "/" + strings.Join(tail, "/")
	}
	absolute, err := resolveTarget(cwd, path)
	if err != nil {
		writeError(w, err)
		return
	}
	if !withinDir(cwd, absolute) {
		writeError(w, newError("forbidden", "path is outside the session workspace", http.StatusForbidden))
		return
	}
	if sessionID != first {
		// 带令牌的请求：文件本身。
		h.serveHTMLFile(w, r, absolute)
		return
	}
	// 不带令牌的可信请求：302 到带令牌的同路由地址，文档里的相对 URL 继承它。
	location := htmlPrefix + first + "." + h.previewToken(sessionID)
	if len(rawSegments) > 1 {
		location += "/" + strings.Join(rawSegments[1:], "/")
	}
	w.Header().Set("Location", location)
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusFound)
}

func hasEmpty(segments []string) bool {
	for _, segment := range segments {
		if segment == "" {
			return true
		}
	}
	return false
}

func (h *Host) serveHTMLFile(w http.ResponseWriter, r *http.Request, absolute string) {
	info, err := os.Stat(absolute)
	if err != nil {
		writeError(w, fileReadError(absolute, err))
		return
	}
	if !info.Mode().IsRegular() {
		writeError(w, fsError("not a file"))
		return
	}
	if info.Size() > maxInlineBytes {
		writeError(w, newError("fs-error", "file is too large to serve through the shell", http.StatusRequestEntityTooLarge))
		return
	}
	contentType := mediaTypeForPath(absolute)
	if contentType == "text/html" {
		contentType = "text/html; charset=utf-8"
	}
	file, err := os.Open(absolute)
	if err != nil {
		writeError(w, fileReadError(absolute, err))
		return
	}
	defer func() { _ = file.Close() }()
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Referrer-Policy", "no-referrer")
	// sandbox 指令（没有 allow-same-origin → opaque origin）是预览器的安全边界，
	// 顶层加载也一样；object-src 'none' 挡插件嵌入。
	w.Header().Set("Content-Security-Policy", "sandbox allow-scripts allow-popups allow-downloads allow-modals; object-src 'none'")
	w.Header().Set("Content-Length", strconv.FormatInt(info.Size(), 10))
	w.WriteHeader(http.StatusOK)
	_, _ = io.CopyN(w, file, info.Size())
}

// ---- 回环 WebSocket 面 ----

// Listen 起回环监听（127.0.0.1 临时端口）：资产服务不支持 WebSocket 升级，
// 文件树监听与 agent-opens 推送走这里。WSBaseUrl 给出前端要注入的
// __DSH_TRANSPORT__.streamBaseUrl。
func (h *Host) Listen() error {
	h.wsMu.Lock()
	defer h.wsMu.Unlock()
	if h.wsLn != nil {
		return nil
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return err
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/sidebar/ws/fs-watch", h.handleFsWatchWS)
	mux.HandleFunc("/sidebar/ws/agent-opens", h.handleAgentOpensWS)
	mux.HandleFunc("/sidebar/ws/sidechat", h.handleSidechatWS)
	srv := &http.Server{Handler: mux, ReadHeaderTimeout: 10 * time.Second}
	h.wsLn = ln
	h.wsBase = "ws://" + ln.Addr().String()
	go func() {
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			h.log.Warn("sidebarhost: 回环 WebSocket 监听退出", "error", err)
		}
	}()
	return nil
}

// WSBaseUrl 是回环 WebSocket 的基地址；没 Listen 时为空。
func (h *Host) WSBaseUrl() string {
	h.wsMu.Lock()
	defer h.wsMu.Unlock()
	return h.wsBase
}

// Close 关回环监听。
func (h *Host) Close() error {
	h.archives.close()
	h.wsMu.Lock()
	defer h.wsMu.Unlock()
	if h.wsLn == nil {
		return nil
	}
	err := h.wsLn.Close()
	h.wsLn, h.wsBase = nil, ""
	return err
}

// upgrade 做握手前的两道检查：Host 必须是本监听地址（挡 DNS rebinding——
// 恶意网页把域名解析到 127.0.0.1 变同源），Origin 必须在放行表里。
func (h *Host) upgrade(w http.ResponseWriter, r *http.Request) (*websocket.Conn, error) {
	host := ""
	h.wsMu.Lock()
	if h.wsLn != nil {
		host = h.wsLn.Addr().String()
	}
	h.wsMu.Unlock()
	if host == "" || !strings.EqualFold(r.Host, host) {
		http.Error(w, "unrecognized Host header", http.StatusMisdirectedRequest)
		return nil, errors.New("bad host")
	}
	origin := strings.ToLower(r.Header.Get("Origin"))
	if origin == "" || !h.allowedOrigins[origin] {
		http.Error(w, "forbidden", http.StatusForbidden)
		return nil, errors.New("bad origin")
	}
	upgrader := websocket.Upgrader{
		CheckOrigin: func(*http.Request) bool { return true },
	}
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return nil, err
	}
	return conn, nil
}

func wsPush(conn *websocket.Conn, value any) {
	_ = conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
	_ = conn.WriteJSON(value)
}

func wsClose(conn *websocket.Conn, code int, reason string) {
	_ = conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
	_ = conn.WriteMessage(websocket.CloseMessage, websocket.FormatCloseMessage(code, reason))
}

// handleFsWatchWS 是文件树的目录监听套接字：一条连接按读者展开的目录集合监听，
// 变化折叠去抖后逐目录推送通知，树就地重列。帧：{op:'watch'|'unwatch', path}
// （path 相对会话 cwd，解析规则与 fs.tree 相同）；失败答 {dir, ok:false}，
// 让客户端停止再试而不是重试。
func (h *Host) handleFsWatchWS(w http.ResponseWriter, r *http.Request) {
	conn, err := h.upgrade(w, r)
	if err != nil {
		return
	}
	defer func() { _ = conn.Close() }()
	sessionID := r.URL.Query().Get("sessionId")
	if sessionID == "" {
		wsClose(conn, 1008, "sessionId is required")
		return
	}
	if err := h.runFsWatch(conn, sessionID); err != nil {
		wsClose(conn, 1011, err.Error())
	}
}

func (h *Host) runFsWatch(conn *websocket.Conn, sessionID string) error {
	fw, err := fsnotify.NewWatcher()
	if err != nil {
		return err
	}
	defer func() { _ = fw.Close() }()

	var mu sync.Mutex
	watchers := map[string]*time.Timer{}
	stop := make(chan struct{})
	defer close(stop)
	defer func() {
		mu.Lock()
		for _, timer := range watchers {
			if timer != nil {
				timer.Stop()
			}
		}
		mu.Unlock()
	}()
	notify := func(dir string) {
		mu.Lock()
		defer mu.Unlock()
		// 一串事件折叠成一次推送：编辑器一次保存发好几个事件，树反正重列整个目录。
		if _, ok := watchers[dir]; !ok || watchers[dir] != nil {
			return
		}
		watchers[dir] = time.AfterFunc(watchDebounce, func() {
			mu.Lock()
			if _, still := watchers[dir]; !still {
				mu.Unlock()
				return
			}
			watchers[dir] = nil
			// 不失效缓存的话，重列会在 TTL 内拿到变化前的层。
			h.cache.invalidateDir(dir)
			mu.Unlock()
			wsPush(conn, map[string]any{"dir": dir})
		})
	}
	drop := func(dir string) {
		mu.Lock()
		defer mu.Unlock()
		if timer, ok := watchers[dir]; ok {
			if timer != nil {
				timer.Stop()
			}
			delete(watchers, dir)
			_ = fw.Remove(dir)
		}
	}
	go func() {
		for {
			select {
			case <-stop:
				return
			case event, ok := <-fw.Events:
				if !ok {
					return
				}
				dir := filepath.Dir(event.Name)
				mu.Lock()
				_, watchedDir := watchers[filepath.Clean(event.Name)]
				mu.Unlock()
				if watchedDir && event.Has(fsnotify.Remove|fsnotify.Rename) {
					// 被监听的目录自己没了：报告一次并丢掉，客户端不再追问。
					drop(filepath.Clean(event.Name))
					wsPush(conn, map[string]any{"dir": filepath.Clean(event.Name), "ok": false})
					continue
				}
				notify(dir)
			case err, ok := <-fw.Errors:
				if !ok {
					return
				}
				h.log.Debug("sidebarhost: 目录监听错误", "error", err)
			}
		}
	}()
	for {
		_, data, err := conn.ReadMessage()
		if err != nil {
			return nil
		}
		var frame struct {
			Op   string `json:"op"`
			Path string `json:"path"`
		}
		if json.Unmarshal(data, &frame) != nil || frame.Path == "" {
			continue
		}
		cwd, err := h.sessionCwd(sessionID, "")
		if err == nil {
			var dir string
			if dir, err = resolveTarget(cwd, frame.Path); err == nil {
				switch frame.Op {
				case "unwatch":
					drop(dir)
				case "watch":
					ok := false
					mu.Lock()
					if _, exists := watchers[dir]; exists {
						ok = true
					} else if len(watchers) >= maxWatches {
						ok = false
					} else if fw.Add(dir) == nil {
						watchers[dir] = nil
						ok = true
					}
					mu.Unlock()
					wsPush(conn, map[string]any{"dir": dir, "ok": ok})
				}
			}
		}
		if err != nil {
			// 没有监听树照样能用；被拒的路径报一次，客户端就不再追问。
			wsPush(conn, map[string]any{"dir": frame.Path, "ok": false, "reason": err.Error()})
		}
	}
}

const (
	watchDebounce = 150 * time.Millisecond
	maxWatches    = 64
)

// agentOpenRegistry 是模型发起的 sidebar_open 请求的登记处：按会话入队，视图
// 接上时补发（发出即消费）；视图在连时直接推送。
type agentOpenRegistry struct {
	mu     sync.Mutex
	queues map[string][]json.RawMessage
	live   map[string]chan json.RawMessage
}

func newAgentOpenRegistry() *agentOpenRegistry {
	return &agentOpenRegistry{queues: map[string][]json.RawMessage{}, live: map[string]chan json.RawMessage{}}
}

func (r *agentOpenRegistry) push(sessionID string, request json.RawMessage) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if ch, ok := r.live[sessionID]; ok {
		select {
		case ch <- request:
			return
		default:
		}
	}
	r.queues[sessionID] = append(r.queues[sessionID], request)
}

// attach 登记一个在线视图并取走该会话的积压请求。
func (r *agentOpenRegistry) attach(sessionID string) (ch chan json.RawMessage, backlog []json.RawMessage, detach func()) {
	ch = make(chan json.RawMessage, 16)
	r.mu.Lock()
	r.live[sessionID] = ch
	backlog = r.queues[sessionID]
	delete(r.queues, sessionID)
	r.mu.Unlock()
	detach = func() {
		r.mu.Lock()
		if r.live[sessionID] == ch {
			delete(r.live, sessionID)
		}
		r.mu.Unlock()
	}
	return ch, backlog, detach
}

// handleAgentOpensWS 把一个会话排队的 sidebar_open 请求推给在线视图。
func (h *Host) handleAgentOpensWS(w http.ResponseWriter, r *http.Request) {
	conn, err := h.upgrade(w, r)
	if err != nil {
		return
	}
	defer func() { _ = conn.Close() }()
	sessionID := r.URL.Query().Get("sessionId")
	if sessionID == "" {
		wsClose(conn, 1008, "sessionId is required")
		return
	}
	ch, backlog, detach := h.agentOpens.attach(sessionID)
	defer detach()
	for _, request := range backlog {
		_ = conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
		_ = conn.WriteMessage(websocket.TextMessage, request)
	}
	readDone := make(chan struct{})
	go func() {
		defer close(readDone)
		for {
			if _, _, err := conn.ReadMessage(); err != nil {
				return
			}
		}
	}()
	for {
		select {
		case request := <-ch:
			_ = conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			_ = conn.WriteMessage(websocket.TextMessage, request)
		case <-readDone:
			return
		}
	}
}
