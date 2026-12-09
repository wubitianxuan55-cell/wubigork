package sidebarhost

import (
	"net/http"
	"strings"
)

// trusted 是本宿主的浏览器信任闸，对应上游每条 /sidebar 路由开头的 fence。
//
// gaea 页面内可以嵌远程页面（BrowserPane 的沙箱 iframe），所以「能发到
// http://wails.localhost/sidebar」不等于「是壳自己的页面发的」。实测两条：
//
//   - 浏览器侧（C:\AI\re\dsh-better-sidebar\evidence\fetch-metadata-probe-2026-12-05.jsonl，
//     无头 Edge）：沙箱 iframe（opaque origin）发出的请求一律 Sec-Fetch-Site: cross-site，
//     任何 Referer 策略下都不带 Referer，fetch 的 Origin 是 "null"；
//   - 壳侧（真壳自检 GET 127.0.0.1:18123/sidebar-host-probe，2026-12-05）：Wails 资产
//     服务全量透传请求头，但 WebView2 的 WebResourceRequested 请求本身不带
//     Sec-Fetch-*——到宿主时 sec-fetch-site 恒空。**生产壳恒走下面的回退分支。**
//
// 判定：
//   - Sec-Fetch-Site: same-origin → 可信（壳自己的页面与它的同源文档）；
//   - none（地址栏直开一类的用户导航）→ 只放行 GET/HEAD；
//   - cross-site / same-site → 不可信（same-site 不放行：*.localhost 下的本地
//     开发页与壳不同源）；
//   - 没有 Fetch Metadata → 退回 Origin/Referer 主机名等于本请求 Host；信号一个
//     都没有 → 拒绝（沙箱文档正是 Origin: null 且无 Referer；不带 Referer 的同源
//     请求跟着被拒，失败关闭）。
//
// Fetch Metadata 分支在今天的生产壳里用不上，留着是因为语义与回退分支一致，且
// 宿主一旦挪到会透传的传输（回环 HTTP）它才是主判据——真壳自检两条路都验。
// Trusted 是同源信任闸的导出面：同宿主的兄弟路由（如 bootpack 的 /boot/*）复用
// 同一条判定，避免各路由自拼闸门漂移。
func Trusted(r *http.Request) bool {
	switch r.Header.Get("Sec-Fetch-Site") {
	case "same-origin":
		return true
	case "none":
		return r.Method == http.MethodGet || r.Method == http.MethodHead
	case "":
		return sameHostSignal(r, "Origin") || sameHostSignal(r, "Referer")
	}
	return false
}

func sameHostSignal(r *http.Request, header string) bool {
	value := r.Header.Get(header)
	return value != "" && strings.EqualFold(hostOf(value), r.Host)
}
