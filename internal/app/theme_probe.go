package app

// theme_probe.go — 外观主题的真壳只读快照（2026-12-09）。
//
// 纪律同 debug_probes.go：显示类结论必须对真实环境实测。生产壳不开 CDP 调试口
// （Wails v2.13 的新 WebView2 加载器创建环境时清空 WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS，
// 端口带不进去），装机版暗色「深字压深底」这类问题在 mock / 无头里又不复现，只能读
// 真 WebView2 的计算样式：
//
//	GET  /theme-probe          发 Wails 事件 theme:probe，收页面回执，原样回 JSON
//	POST /theme-probe/report   页面回执（no-cors 简单请求，不读响应）
//
// 页面半边在 frontend/src/gaea/bloomTheme/themeProbe.ts。只读：页面只调 getComputedStyle /
// 属性 / 存储读并回报，不接收任何表达式、不写任何状态——诊断口不因此多出可执行面。
// 监听在 127.0.0.1:18123 诊断口（仅本机回环）。

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"sync"
	"time"
)

const (
	themeProbeEvent   = "theme:probe"
	themeProbeWaitMax = 20 * time.Second
	themeProbeBodyMax = 2 << 20
)

type themeProbeRun struct {
	snapshot json.RawMessage
	done     chan struct{}
	once     sync.Once
}

var themeProbes = struct {
	mu   sync.Mutex
	runs map[string]*themeProbeRun
}{runs: map[string]*themeProbeRun{}}

func themeProbesOpen(id string, run *themeProbeRun) {
	themeProbes.mu.Lock()
	defer themeProbes.mu.Unlock()
	themeProbes.runs[id] = run
}

func themeProbesClose(id string) {
	themeProbes.mu.Lock()
	defer themeProbes.mu.Unlock()
	delete(themeProbes.runs, id)
}

func themeProbesGet(id string) *themeProbeRun {
	themeProbes.mu.Lock()
	defer themeProbes.mu.Unlock()
	return themeProbes.runs[id]
}

// addThemeProbe 把只读快照挂到诊断口。themeProbeReportAt 是页面回执的落点，
// 探针说明与页面半边的常量注释都以它为准。
func addThemeProbe(mux *http.ServeMux, a *App) {
	mux.HandleFunc("/theme-probe", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		out := map[string]interface{}{"ok": false, "at": time.Now().Format(time.RFC3339)}
		defer func() {
			if r := recover(); r != nil {
				out["panic"] = r
			}
			_ = json.NewEncoder(w).Encode(out)
		}()
		id := make([]byte, 6)
		if _, err := rand.Read(id); err != nil {
			out["error"] = err.Error()
			return
		}
		run := &themeProbeRun{done: make(chan struct{})}
		key := hex.EncodeToString(id)
		themeProbesOpen(key, run)
		defer themeProbesClose(key)
		a.emit(themeProbeEvent, map[string]interface{}{"id": key})
		select {
		case <-run.done:
		case <-time.After(themeProbeWaitMax):
			out["error"] = "页面回执超时：前端监听者未挂载（App.tsx mountThemeProbe）或探针卡死"
			return
		}
		out["ok"] = true
		out["snapshot"] = run.snapshot
	})

	mux.HandleFunc("/theme-probe/report", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.WriteHeader(http.StatusMethodNotAllowed)
			return
		}
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, themeProbeBodyMax))
		if err != nil {
			w.WriteHeader(http.StatusRequestEntityTooLarge)
			return
		}
		var report struct {
			ID       string          `json:"id"`
			Snapshot json.RawMessage `json:"snapshot"`
		}
		// 页面半边回报的快照恒为 JSON 对象；null / 空 / 非对象都是坏回执，拒收。
		if err := json.Unmarshal(body, &report); err != nil || report.ID == "" || len(report.Snapshot) == 0 || report.Snapshot[0] != '{' {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if run := themeProbesGet(report.ID); run != nil {
			run.snapshot = report.Snapshot
			run.once.Do(func() { close(run.done) })
		}
		w.WriteHeader(http.StatusNoContent)
	})
}
