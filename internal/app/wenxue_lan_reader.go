package app

// wenxue_lan_reader.go — 文学阅读 LAN 手机阅读（2026-12-11 用户令）：阅读标签页
// 扫码后同网（同一局域网）读当前书定稿。
//
// 形态：只读 + 路径令牌 + 随开随关。Start 钉住当前书根（本机切书不串流，
// 停/开才换书）；定稿更新后手机刷新即见（每次请求现读盘）。令牌即鉴权
//（16 hex 随机，错令牌恒 404 不回正确性提示）。私密书不设限（2026-12-11
// 用户拍板：LAN 分享面不做隐藏过滤——本机书单恒滤语义不动，只是分享面
// 不拒绝；令牌 URL 本身就是门禁）。
//
// 复用层：wenxueListFinalChapters / wenxueReadBody（root 参数化）；二维码
// skip2/go-qrcode（微信扫码同款，whisper_handler 先例）；HTTP 配方 stdlib
// mux + httpbridge.HostGuard（0.0.0.0 通配绑定按既有语义豁免 Host 校验）。

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"html"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	qrcode "github.com/skip2/go-qrcode"
)

// wenxueLanReaderPort LAN 阅读固定端口（避开 18123 诊断口/8080 herdsman/
// 8060 breeze/8126 whirl/8930 星云/3091 dsh/9333 CDP）。
const wenxueLanReaderPort = "18130"

// wenxueLanReaderState 分享态（进程级；文学私密态同款包级先例，不挂 App 顶层）。
type wenxueLanReaderState struct {
	mu       sync.Mutex
	srv      *http.Server
	ln       net.Listener
	token    string
	bookRoot string
	bookName string
}

var wenxueLanReader sharedWenxueLanReader

type sharedWenxueLanReader struct {
	mu sync.Mutex
	s  *wenxueLanReaderState
}

// ── 绑定面（gen_bindings 扫 App 方法，Wenxue* 前缀入 WenxueB 门面）────────

// WenxueLanReaderStart 开启 LAN 手机阅读：钉当前书，绑 0.0.0.0:18130。
func (a *App) WenxueLanReaderStart() (map[string]any, error) {
	return wenxueLanReaderStart("0.0.0.0:" + wenxueLanReaderPort)
}

// WenxueLanReaderStop 关闭 LAN 手机阅读。
func (a *App) WenxueLanReaderStop() error {
	return wenxueLanReaderStop()
}

// WenxueLanReaderStatus 分享状态：running/book/port/urls/qr（qr 为主地址的
// 二维码 dataURL，未运行时 qr 空）。
func (a *App) WenxueLanReaderStatus() (map[string]any, error) {
	return wenxueLanReaderStatus(), nil
}

// ── 核心 ─────────────────────────────────────────────────────────────────

func wenxueLanReaderStart(addr string) (map[string]any, error) {
	wenxueLanReader.mu.Lock()
	defer wenxueLanReader.mu.Unlock()
	if wenxueLanReader.s != nil {
		return nil, fmt.Errorf("LAN 阅读已在分享《%s》——先停止再换书", wenxueLanReader.s.bookName)
	}
	bookRoot := wenxueWorkspace()
	chapters := wenxueListFinalChapters(bookRoot)
	if len(chapters) == 0 {
		return nil, fmt.Errorf("当前书定稿目录为空——先落定稿（wenxue_final_write）再分享")
	}
	token, err := wenxueLanRandomToken()
	if err != nil {
		return nil, err
	}
	s := &wenxueLanReaderState{
		token:    token,
		bookRoot: bookRoot,
		bookName: filepath.Base(bookRoot),
	}
	mux := http.NewServeMux()
	base := "/r/" + token
	mux.HandleFunc(base+"/", s.serve)
	mux.HandleFunc(base+"/c/", s.serve)
	srv := &http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		return nil, fmt.Errorf("LAN 阅读监听失败（端口 %s 被占？防火墙放行弹窗选「允许」）: %w", addr, err)
	}
	s.srv, s.ln = srv, ln
	wenxueLanReader.s = s
	go func() {
		// Serve 返回错误即收摊（端口被抢/监听器关闭）；状态清零防僵尸 running。
		if e := srv.Serve(ln); e != nil && e != http.ErrServerClosed {
			wenxueLanReaderStop()
		}
	}()
	return wenxueLanReaderStatusLocked(s), nil
}

func wenxueLanReaderStop() error {
	wenxueLanReader.mu.Lock()
	defer wenxueLanReader.mu.Unlock()
	if wenxueLanReader.s == nil {
		return nil
	}
	s := wenxueLanReader.s
	wenxueLanReader.s = nil
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_ = s.srv.Shutdown(ctx)
	return nil
}

func wenxueLanReaderStatus() map[string]any {
	wenxueLanReader.mu.Lock()
	defer wenxueLanReader.mu.Unlock()
	if wenxueLanReader.s == nil {
		return map[string]any{"running": false}
	}
	return wenxueLanReaderStatusLocked(wenxueLanReader.s)
}

func wenxueLanReaderStatusLocked(s *wenxueLanReaderState) map[string]any {
	port := ""
	if s.ln != nil {
		if _, p, err := net.SplitHostPort(s.ln.Addr().String()); err == nil {
			port = p
		}
	}
	ips := lanIPv4Addrs()
	urls := make([]string, 0, len(ips))
	for _, ip := range ips {
		urls = append(urls, fmt.Sprintf("http://%s/r/%s/", ip, s.token))
	}
	out := map[string]any{
		"running": true,
		"book":    s.bookName,
		"port":    port,
		"urls":    urls,
		"token":   s.token,
		// 防火墙门（2026-12-11 实弹）：无放行规则时手机必超时（本机回环自测
		// 一切正常）——面板据此显式示警，不再让用户盲猜。
		"firewallOpen": wenxueLanFirewallOpen(),
	}
	if len(urls) > 0 {
		if png, err := qrcode.Encode(urls[0], qrcode.Medium, 256); err == nil {
			out["qr"] = "data:image/png;base64," + base64.StdEncoding.EncodeToString(png)
		}
	}
	return out
}

// serve 令牌前缀下的只读路由：/ = 清单页，/c/<n> = 章节页；其余 404 恒定响应。
func (s *wenxueLanReaderState) serve(w http.ResponseWriter, req *http.Request) {
	if req.Method != http.MethodGet && req.Method != http.MethodHead {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	base := "/r/" + s.token
	rest := strings.TrimPrefix(req.URL.Path, base)
	switch {
	case rest == "/" || rest == "":
		s.serveIndex(w, req)
	case strings.HasPrefix(rest, "/c/"):
		n, err := strconv.Atoi(strings.TrimPrefix(rest, "/c/"))
		if err != nil {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		s.serveChapter(w, n)
	default:
		w.WriteHeader(http.StatusNotFound)
	}
}

func (s *wenxueLanReaderState) serveIndex(w http.ResponseWriter, req *http.Request) {
	chapters := wenxueListFinalChapters(s.bookRoot)
	var b strings.Builder
	b.WriteString(wenxueLanPageHead(html.EscapeString(s.bookName) + " · 目录"))
	fmt.Fprintf(&b, "<h1>%s</h1>\n", html.EscapeString(s.bookName))
	fmt.Fprintf(&b, "<p class=hint>由 gaea 分享 · 随开随关 · 定稿更新后刷新即见</p>\n<ol>\n")
	for _, c := range chapters {
		fmt.Fprintf(&b, "<li><a href=\"c/%d\">%s</a> <span class=m>%d 字</span></li>\n",
			c.Number, html.EscapeString(wenxueLanChapterLabel(c)), c.Words)
	}
	b.WriteString("</ol>\n</body></html>\n")
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write([]byte(b.String()))
}

func (s *wenxueLanReaderState) serveChapter(w http.ResponseWriter, n int) {
	chapters := wenxueListFinalChapters(s.bookRoot)
	idx := -1
	for i, c := range chapters {
		if c.Number == n {
			idx = i
			break
		}
	}
	if idx < 0 {
		w.WriteHeader(http.StatusNotFound)
		return
	}
	c := chapters[idx]
	body, _, err := wenxueReadBody(s.bookRoot, c.Path)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		return
	}
	var b strings.Builder
	label := html.EscapeString(wenxueLanChapterLabel(c))
	b.WriteString(wenxueLanPageHead(label))
	fmt.Fprintf(&b, "<h1>%s</h1>\n", label)
	b.WriteString("<div class=body>\n")
	for _, para := range strings.Split(body, "\n") {
		t := strings.TrimSpace(para)
		if t == "" {
			continue
		}
		if strings.HasPrefix(t, "# ") {
			continue // 标题行已作 h1
		}
		b.WriteString("<p>" + html.EscapeString(t) + "</p>\n")
	}
	b.WriteString("</div>\n<p class=nav>")
	if idx > 0 {
		fmt.Fprintf(&b, "<a href=\"../c/%d\">‹ 上一章</a> ", chapters[idx-1].Number)
	}
	fmt.Fprintf(&b, "<a href=\"../\">目录</a>")
	if idx+1 < len(chapters) {
		fmt.Fprintf(&b, " <a href=\"../c/%d\">下一章 ›</a>", chapters[idx+1].Number)
	}
	b.WriteString("</p>\n</body></html>\n")
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write([]byte(b.String()))
}

// wenxueLanChapterLabel 章号+标题展示（title 已含「第N章」段的不再重复）。
func wenxueLanChapterLabel(c wenxueChapterMeta) string {
	t := strings.TrimSpace(c.Title)
	if t == "" {
		return strconv.Itoa(c.Number)
	}
	return fmt.Sprintf("第%d章 %s", c.Number, strings.TrimPrefix(strings.TrimPrefix(t, "第"), " "))
}

// wenxueLanPageHead 手机排版页头：viewport + 系统深色跟随 + 阅读排版。
func wenxueLanPageHead(title string) string {
	return "<!doctype html>\n<html lang=zh><head><meta charset=utf-8>" +
		"<meta name=viewport content=\"width=device-width,initial-scale=1\">" +
		"<title>" + title + "</title><style>" +
		"body{max-width:42em;margin:0 auto;padding:1.2em;line-height:1.9;font-size:18px;" +
		"font-family:system-ui,'Microsoft YaHei',sans-serif;background:#fafafa;color:#222}" +
		"h1{font-size:1.35em;line-height:1.4} .body p{text-indent:2em;margin:.55em 0}" +
		".m{color:#888;font-size:.8em} .hint{color:#888;font-size:.85em}" +
		"a{color:#268;text-decoration:none} a:active{color:#05a}" +
		"@media(prefers-color-scheme:dark){body{background:#141414;color:#cfcfcf}a{color:#7ab0e8}" +
		".m,.hint{color:#777}}" +
		"</style></head><body>\n"
}

// wenxueLanRandomToken 16 hex 随机令牌（64bit 熵——家庭内网门禁足够）。
func wenxueLanRandomToken() (string, error) {
	buf := make([]byte, 8)
	if _, err := rand.Read(buf); err != nil {
		return "", fmt.Errorf("生成令牌失败: %w", err)
	}
	return strconv.FormatUint(uint64(buf[0])<<56|uint64(buf[1])<<48|uint64(buf[2])<<40|uint64(buf[3])<<32|
		uint64(buf[4])<<24|uint64(buf[5])<<16|uint64(buf[6])<<8|uint64(buf[7]), 16), nil
}

// lanIPv4Addrs 本机非回环 IPv4，按「最可能是手机所在真实局域网」排序：
// 192.168 > 10. > 172. 私有段；虚拟/链路本地网卡剔除。《稚龙》实弹教训
// （2026-12-11 手机阅读测试失败）：开发机 9 个 IPv4，字符串排序让
// 172.19.0.1（WSL/虚拟交换机）排第一进了二维码——手机永远到不了；
// 真局域网 192.168.2.x 被挤在后面。
func lanIPv4Addrs() []string {
	type cand struct {
		ip    string
		score int
	}
	var out []cand
	ifaces, err := net.Interfaces()
	if err != nil {
		return nil
	}
	for _, ifc := range ifaces {
		if lanIfaceVirtual(ifc.Name) {
			continue
		}
		addrs, err := ifc.Addrs()
		if err != nil {
			continue
		}
		for _, a := range addrs {
			ipnet, ok := a.(*net.IPNet)
			if !ok {
				continue
			}
			ip := ipnet.IP
			if ip.IsLoopback() || ip.IsLinkLocalUnicast() || ip.To4() == nil {
				continue
			}
			out = append(out, cand{ip: ip.String(), score: lanIPScore(ip.String())})
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].score < out[j].score })
	res := make([]string, 0, len(out))
	for _, c := range out {
		res = append(res, c.ip)
	}
	return res
}

// lanIfaceVirtual 虚拟/非局域网网卡名黑名单（小写包含判定）。
func lanIfaceVirtual(name string) bool {
	n := strings.ToLower(name)
	for _, kw := range []string{
		"vethernet", "wsl", "hyper-v", "default switch", "vmware", "virtualbox",
		"loopback", "bluetooth", "tailscale", "heysocks", "virtual",
	} {
		if strings.Contains(n, kw) {
			return true
		}
	}
	return false
}

// lanIPScore 真实局域网段优先级：192.168（家用路由最常见的手机同网段）>
// 10. > 172. 私有段 > 其余。
func lanIPScore(ip string) int {
	switch {
	case strings.HasPrefix(ip, "192.168."):
		return 0
	case strings.HasPrefix(ip, "10."):
		return 1
	case strings.HasPrefix(ip, "172."):
		return 2
	}
	return 3
}

// wenxueLanFirewallOpen gaea.exe 是否已有入站放行规则（查询不需管理员；
// 放行需要）。无规则=Windows 默认入站全拦——本机回环自测一切正常、手机
// 超时，正是这个形态（《稚龙》实弹 2026-12-11）。
func wenxueLanFirewallOpen() bool {
	exe, err := os.Executable()
	if err != nil {
		return true // 查不到就不吓人
	}
	out, err := exec.Command("netsh", "advfirewall", "firewall", "show", "rule", "name=all", "dir=in").Output()
	if err != nil {
		return true
	}
	needle := strings.ToLower(filepath.Base(exe))
	port := strings.ToLower("18130")
	for _, ln := range strings.Split(string(out), "\n") {
		ln = strings.ToLower(ln)
		if strings.Contains(ln, needle) || strings.Contains(ln, port) {
			return true
		}
	}
	return false
}
