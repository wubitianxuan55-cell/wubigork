// Package panelface 面板回环 HTTP 面的共用防护：造价 / 方案 / 文学三个面板守护
// （*-sidecar.exe -http）同用一份监听自检与请求闸。
//
// 口径不变：回环面无 token（本机单用户；面板流量经宿主代理路由时已带应用会话
// 凭证）。本包补的是浏览器侧两道防线，防任意网页借用户浏览器打到本面：
//   - Host 头必须是回环字面量且端口一致——DNS 重绑定（恶意域名解析到
//     127.0.0.1）的请求 Host 是攻击者域名，403；
//   - 改数据的请求（POST/PUT/PATCH/DELETE）必须带 application/json——网页跨源
//     发 JSON 体必先过 CORS 预检，本面不回预检即被浏览器拦；text/plain 的
//     no-cors 表单式请求在这里 415。
package panelface

import (
	"encoding/json"
	"fmt"
	"mime"
	"net"
	"net/http"
	"strings"
)

// MaxBody JSON 请求体上限（面板载荷都是小表单；挡住无上限读入）。导出给各面：
// 自己读请求体的路由按同一个数回「超过上限」，别各定各的。
const MaxBody = 16 << 20

// PortOf 取监听地址的端口段（"127.0.0.1:30966" → "30966"）；无端口回空。
func PortOf(addr string) string {
	if _, port, err := net.SplitHostPort(strings.TrimSpace(addr)); err == nil {
		return port
	}
	return ""
}

// RequireLoopback 监听地址必须是回环（127.0.0.0/8、::1、localhost）。空主机
// （":30966"）与 0.0.0.0/:: 会把面板面暴露到局域网，拒启。
func RequireLoopback(addr string) error {
	host, _, err := net.SplitHostPort(strings.TrimSpace(addr))
	if err != nil {
		return fmt.Errorf("面板面监听地址无效 %q（应为 127.0.0.1:<端口>）", addr)
	}
	host = strings.TrimSpace(strings.Trim(host, "[]"))
	if strings.EqualFold(host, "localhost") {
		return nil
	}
	ip := net.ParseIP(host)
	if ip == nil || !ip.IsLoopback() {
		return fmt.Errorf("面板面只允许回环监听，拒绝 %q（应为 127.0.0.1:<端口>）", addr)
	}
	return nil
}

// loopbackHost Host 头是否指向本守护：回环字面量 + 端口一致（Host 不带端口也认，
// HTTP/1.0 客户端常见）。
func loopbackHost(hostHeader, port string) bool {
	host := strings.TrimSpace(hostHeader)
	if host == "" {
		return false
	}
	h, p, err := net.SplitHostPort(host)
	if err != nil {
		// 无端口段：IPv6 字面量带方括号时剥掉。
		h = strings.Trim(strings.TrimSpace(host), "[]")
		p = ""
	}
	if p != "" && port != "" && p != port {
		return false
	}
	if strings.EqualFold(h, "localhost") {
		return true
	}
	ip := net.ParseIP(strings.Trim(h, "[]"))
	return ip != nil && ip.IsLoopback()
}

func isJSON(contentType string) bool {
	mt, _, err := mime.ParseMediaType(contentType)
	if err != nil {
		return false
	}
	mt = strings.ToLower(mt)
	return mt == "application/json" || strings.HasSuffix(mt, "+json")
}

// Guard 请求闸：回环 Host 校验 + 改数据请求的 JSON Content-Type 与体量上限。
func Guard(addr string, next http.Handler) http.Handler {
	port := PortOf(addr)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !loopbackHost(r.Host, port) {
			http.Error(w, "forbidden: loopback host only", http.StatusForbidden)
			return
		}
		switch r.Method {
		case http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete:
			if !isJSON(r.Header.Get("Content-Type")) {
				w.Header().Set("Content-Type", "application/json; charset=utf-8")
				w.WriteHeader(http.StatusUnsupportedMediaType)
				_ = json.NewEncoder(w).Encode(map[string]any{"ok": false, "error": "需要 Content-Type: application/json"})
				return
			}
			r.Body = http.MaxBytesReader(w, r.Body, MaxBody)
		}
		next.ServeHTTP(w, r)
	})
}
