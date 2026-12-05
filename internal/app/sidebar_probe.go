package app

// sidebar_probe.go — dsh-better-sidebar 宿主路由（/sidebar/*）的真壳自检（2026-12-05）。
//
// 纪律同 debug_probes.go：传输链假设必须对真实环境实测。生产壳不开 CDP 调试口，
// 下面这些只能在真 WebView2 里验——「Wails 资产服务收不收 POST 体」「浏览器发的
// Sec-Fetch-Site 到不到得了宿主」「整段缓冲的大响应逐字节无损吗」「回环 WebSocket
// 页面连不连得上」「HTML 预览令牌对沙箱文档放不放行」：
//
//	GET  /sidebar-host-probe          发 Wails 事件 sidebar:host-probe，收页面回执，汇总回 JSON
//	POST /sidebar-host-probe/report   页面分阶段回执（no-cors 简单请求，不读响应）
//
// 页面半边在 frontend/src/gaea/betterSidebar/hostProbe.ts。沙箱 iframe 发出的请求在
// 页面里读不到状态码（opaque 响应），所以「被闸拒了没有」以宿主的信任闸快照为准：
// 每收到一个阶段回执就同步取一次 Diagnostics，对照最近一条放行/拒绝的信号原值，
// 取完才应答回执——页面等回执落地再跑下一阶段，快照不会被后续请求冲掉。
// 只写系统临时目录，用完即删。监听在 127.0.0.1:18123 诊断口（仅本机回环）。

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/gaea/gaea/internal/gaea/sidebarhost"
)

const (
	sidebarProbeEvent    = "sidebar:host-probe"
	sidebarProbeSession  = "__sidebar_probe__"
	sidebarProbeTotalMax = 90 * time.Second
	sidebarProbeBodyMax  = 1 << 20
)

// sidebarProbeCheck 是一条断言：页面报上来的，或宿主按信任闸快照推出的。
type sidebarProbeCheck struct {
	Name   string `json:"name"`
	OK     bool   `json:"ok"`
	Detail string `json:"detail,omitempty"`
}

type sidebarProbeReport struct {
	ID     string              `json:"id"`
	Stage  string              `json:"stage"`
	Checks []sidebarProbeCheck `json:"checks"`
}

// sidebarProbeRun 是一次自检的服务端状态；回执处理器与主处理器共用。
type sidebarProbeRun struct {
	host   *sidebarhost.Host
	before sidebarhost.Diagnostics
	done   chan struct{}
	once   sync.Once

	mu     sync.Mutex
	checks []sidebarProbeCheck
	fatal  string
}

var sidebarProbes = struct {
	mu   sync.Mutex
	runs map[string]*sidebarProbeRun
}{runs: map[string]*sidebarProbeRun{}}

func sidebarProbesOpen(id string, run *sidebarProbeRun) {
	sidebarProbes.mu.Lock()
	defer sidebarProbes.mu.Unlock()
	sidebarProbes.runs[id] = run
}

func sidebarProbesClose(id string) {
	sidebarProbes.mu.Lock()
	defer sidebarProbes.mu.Unlock()
	delete(sidebarProbes.runs, id)
}

func sidebarProbesGet(id string) *sidebarProbeRun {
	sidebarProbes.mu.Lock()
	defer sidebarProbes.mu.Unlock()
	return sidebarProbes.runs[id]
}

// addStage 同步处理一个阶段回执：取快照、翻断言；stage=done 即收口。
func (run *sidebarProbeRun) addStage(body []byte) {
	var report sidebarProbeReport
	if err := json.Unmarshal(body, &report); err != nil {
		run.fail("回执不是合法 JSON：" + err.Error())
		return
	}
	after := run.host.Diagnostics()
	run.mu.Lock()
	run.checks = append(run.checks, report.Checks...)
	run.checks = append(run.checks, sidebarProbeSignalChecks(report.Stage, run.before, after)...)
	run.before = after
	run.mu.Unlock()
	if report.Stage == "done" {
		run.once.Do(func() { close(run.done) })
	}
}

func (run *sidebarProbeRun) fail(message string) {
	run.mu.Lock()
	if run.fatal == "" {
		run.fatal = message
	}
	run.mu.Unlock()
	run.once.Do(func() { close(run.done) })
}

func (run *sidebarProbeRun) result() (checks []sidebarProbeCheck, fatal string) {
	run.mu.Lock()
	defer run.mu.Unlock()
	return run.checks, run.fatal
}

// sandboxSignal 判一条信号是不是沙箱文档发的。Wails 资产服务不透传 Fetch Metadata
// （真壳实测，到宿主 sec-fetch-site 恒空），生产壳上沙箱请求的长相是 Origin: null
// 且无 Referer；宿主若挪到会透传的传输，则是 cross-site。两种长相都认。
func sandboxSignal(signal *sidebarhost.RequestSignal) bool {
	if signal == nil {
		return false
	}
	if signal.SecFetchSite != "" {
		return signal.SecFetchSite == "cross-site"
	}
	return signal.Origin == "null" && signal.Referer == ""
}

// sidebarProbeSignalChecks 把一个阶段结束时宿主看到的信任信号翻成断言。阶段顺序
// 与页面清单（hostProbe.ts）对齐：fence 段最后两条 = 同源无 Referer 的 GET、沙箱
// POST；html 段最后三条 = 沙箱取带令牌的页面、带令牌的相对资源、不带令牌的地址。
// 断言写的是两种传输下都必须成立的性质，不假设 Fetch Metadata 到不到得了宿主。
func sidebarProbeSignalChecks(stage string, before, after sidebarhost.Diagnostics) []sidebarProbeCheck {
	switch stage {
	case "fence":
		allowed, refused := after.LastAllowed, after.LastRefused
		// 段内两条待判请求：无 Referer 的同源 GET、沙箱 POST。前者被拒说明宿主没看到
		// Sec-Fetch-Site（失败关闭，正常）；被放行则必须是宿主确实看到了 same-origin。
		bareRefused := after.Refused >= before.Refused+2
		bareVouched := allowed != nil && allowed.Origin == "" && allowed.Referer == "" && allowed.SecFetchSite == "same-origin"
		return []sidebarProbeCheck{
			{
				Name:   "fence: 沙箱 iframe 的 POST 被闸拒",
				OK:     sandboxSignal(refused) && refused.Method == http.MethodPost && after.Refused >= before.Refused+1,
				Detail: fmt.Sprintf("refused %d→%d；最近一条拒绝 %s", before.Refused, after.Refused, signalDetail(refused)),
			},
			{
				Name:   "fence: 最后一条放行的不是沙箱请求（壳页面自己的请求照常放行）",
				OK:     allowed != nil && !sandboxSignal(allowed),
				Detail: signalDetail(allowed),
			},
			{
				Name:   "fence: 不带 Origin/Referer 的请求只有宿主看到 Sec-Fetch-Site 才放行",
				OK:     bareRefused || bareVouched,
				Detail: fmt.Sprintf("refused %d→%d；最近一条放行 %s", before.Refused, after.Refused, signalDetail(allowed)),
			},
		}
	case "html":
		const tokenMark = sidebarProbeSession + "."
		allowed, refused := after.LastAllowed, after.LastRefused
		return []sidebarProbeCheck{
			{
				Name:   "html: 沙箱 iframe 取带令牌的地址被放行",
				OK:     sandboxSignal(allowed) && strings.Contains(allowed.Path, tokenMark),
				Detail: signalDetail(allowed),
			},
			{
				Name:   "html: 沙箱 iframe 取不带令牌的地址被闸拒",
				OK:     sandboxSignal(refused) && strings.HasPrefix(refused.Path, "/sidebar/html/") && !strings.Contains(refused.Path, tokenMark),
				Detail: signalDetail(refused),
			},
		}
	}
	return nil
}

func signalDetail(signal *sidebarhost.RequestSignal) string {
	if signal == nil {
		return "（尚无记录）"
	}
	return fmt.Sprintf("%s %s sec-fetch-site=%q origin=%q referer=%q",
		signal.Method, signal.Path, signal.SecFetchSite, signal.Origin, signal.Referer)
}

// addSidebarHostProbe 把自检挂到诊断口。
func addSidebarHostProbe(mux *http.ServeMux, a *App) {
	mux.HandleFunc("/sidebar-host-probe", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		out := map[string]interface{}{"ok": false, "at": time.Now().Format(time.RFC3339)}
		defer func() {
			if r := recover(); r != nil {
				out["panic"] = r
			}
			_ = json.NewEncoder(w).Encode(out)
		}()
		host, err := a.sidebarHost()
		if err != nil {
			out["error"] = "宿主未就绪：" + err.Error()
			return
		}
		chunks, err := sidebarhost.BundleDigests(a.distFS)
		if err != nil {
			out["error"] = err.Error()
			return
		}
		dir, err := os.MkdirTemp("", "gaea-sidebar-probe-")
		if err != nil {
			out["error"] = err.Error()
			return
		}
		defer func() { _ = os.RemoveAll(dir) }()
		if err := writeSidebarProbeFiles(dir); err != nil {
			out["error"] = err.Error()
			return
		}
		host.SetSessionRoot(sidebarProbeSession, dir)

		id := make([]byte, 6)
		if _, err := rand.Read(id); err != nil {
			out["error"] = err.Error()
			return
		}
		run := &sidebarProbeRun{
			host:   host,
			before: host.Diagnostics(),
			done:   make(chan struct{}),
		}
		key := hex.EncodeToString(id)
		sidebarProbesOpen(key, run)
		defer sidebarProbesClose(key)

		wsBaseUrl := host.WSBaseUrl()
		a.emit(sidebarProbeEvent, map[string]interface{}{
			"id":        key,
			"sessionId": sidebarProbeSession,
			"dir":       dir,
			"wsBaseUrl": wsBaseUrl,
			"chunks":    chunks,
		})
		select {
		case <-run.done:
		case <-time.After(sidebarProbeTotalMax):
			out["error"] = "页面回执超时：前端监听者未挂载（App.tsx mountSidebarHostProbe）或探针卡死"
		}
		checks, fatal := run.result()
		passed := 0
		for _, check := range checks {
			if check.OK {
				passed++
			}
		}
		out["ok"] = fatal == "" && len(checks) > 0 && passed == len(checks)
		out["passed"], out["total"] = passed, len(checks)
		out["checks"] = checks
		out["wsBaseUrl"] = wsBaseUrl
		// 信任闸实际靠哪套信号：Wails 资产服务不透传 Fetch Metadata（WebView2 的
		// WebResourceRequested 请求不带 Sec-Fetch-*），生产壳恒走 Origin/Referer 回退。
		final := host.Diagnostics()
		if final.LastAllowed != nil && final.LastAllowed.SecFetchSite != "" {
			out["fetchMetadata"] = "透传（信任闸按 Sec-Fetch-Site 判）"
		} else {
			out["fetchMetadata"] = "未透传（信任闸走 Origin/Referer 回退）"
		}
		if fatal != "" {
			out["error"] = fatal
		}
	})

	mux.HandleFunc("/sidebar-host-probe/report", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.WriteHeader(http.StatusMethodNotAllowed)
			return
		}
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, sidebarProbeBodyMax))
		if err != nil {
			w.WriteHeader(http.StatusRequestEntityTooLarge)
			return
		}
		var head struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(body, &head); err != nil || head.ID == "" {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if run := sidebarProbesGet(head.ID); run != nil {
			run.addStage(body)
		}
		w.WriteHeader(http.StatusNoContent)
	})
}

// writeSidebarProbeFiles 铺探针要用的样本文件（ASCII 定长样本给 Range 用、
// 带空格的中文名、排除模式要滤掉的日志、HTML 预览页与它的相对脚本）。
func writeSidebarProbeFiles(dir string) error {
	files := map[string][]byte{
		"a.txt":     []byte("0123456789abcdef"),
		"b.log":     []byte("log line\n"),
		"中文 名.txt":  []byte("中文内容\r\n"),
		"page.html": []byte("<!doctype html><html><head><script src=\"./app.js\"></script></head><body><p id=\"t\">hello</p></body></html>\n"),
		"app.js":    []byte("document.getElementById('t').textContent='from app.js';\n"),
	}
	for name, body := range files {
		if err := os.WriteFile(filepath.Join(dir, name), body, 0o644); err != nil {
			return fmt.Errorf("写探针样本 %s：%w", name, err)
		}
	}
	return nil
}
