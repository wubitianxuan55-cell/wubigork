package retrieval

// wake.go — 按需本地引擎的唤醒（2026-12-26 接线）。
//
// 模型中心托管的向量 / 精排引擎默认不常驻：用到才拉起、空闲自停（宿主侧
// plugins/gaea-modelcenter/lib/embed-proc.js）。旁车进程没有宿主 RPC 的凭据，叫不醒引擎——
// 引擎自停之后，长会话里的造价库 / 方案库检索会一直退回关键词路。所以宿主在本机回环上另开
// 一个唤醒口（LocalWakePort，与 embed-proc.js 的 WAKE_PORT 同号，host-smoke 钉两头一致）：
// 本地进程往它写一行「wake embed」「wake rerank」，宿主就把对应引擎拉起来。无鉴权——回环 +
// 能做的仅限「把本机引擎叫醒」，与本机任何进程自己起一个进程同一信任级。
//
// 客户端在真要发请求之前调 ensureLocal：引擎口已经在听就什么都不做（常态，一次 250ms 以内的
// TCP 探测）；没在听才经唤醒口请宿主拉起，再等引擎口开听（冷启动实测两件并行约 4 秒）。等到
// 或超时都照常发请求——叫不醒时请求自然失败，调用方按原有「引擎不可用」路径退化。非回环地址
// （远端引擎）不走这条。

import (
	"bufio"
	"context"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

// LocalWakePort 宿主旁车唤醒口的端口（与 embed-proc.js 的 WAKE_PORT 同号）。
// 环境变量 GAEA_LOCAL_ENGINE_WAKE_PORT 可覆写（0 = 关：旁车不叫醒引擎，引擎睡着时照旧退化）。
const LocalWakePort = 8740

// localWakeWait 等引擎醒来的上限：与记忆插件的唤醒等待（8 秒）同口径——冷启动约 4 秒，留一倍余量。
const localWakeWait = 8 * time.Second

var (
	wakePortOnce sync.Once
	wakePortNum  int
)

// wakePort 唤醒口端口；<= 0 = 不开。
func wakePort() int {
	wakePortOnce.Do(func() {
		wakePortNum = LocalWakePort
		if raw := strings.TrimSpace(os.Getenv("GAEA_LOCAL_ENGINE_WAKE_PORT")); raw != "" {
			wakePortNum, _ = strconv.Atoi(raw)
		}
	})
	return wakePortNum
}

// loopbackAddr 从引擎 baseURL 取出回环上的「主机:端口」；不是回环地址返回 ok=false。
func loopbackAddr(baseURL string) (addr string, ok bool) {
	u, err := url.Parse(strings.TrimSpace(baseURL))
	if err != nil || u.Host == "" {
		return "", false
	}
	host := u.Hostname()
	ip := net.ParseIP(host)
	if host != "localhost" && (ip == nil || !ip.IsLoopback()) {
		return "", false
	}
	port := u.Port()
	if port == "" {
		port = "80"
	}
	return net.JoinHostPort(host, port), true
}

// listening addr 上有没有人在听（一次短超时的 TCP 连接）。
func listening(ctx context.Context, addr string, d time.Duration) bool {
	c, err := (&net.Dialer{Timeout: d}).DialContext(ctx, "tcp", addr)
	if err != nil {
		return false
	}
	_ = c.Close()
	return true
}

// sendWake 往宿主的唤醒口写一行并读回执。OK = 受理（已在跑，或正在后台拉起）→ ok=true, wait=true，
// 按预算等引擎口开听；LATER = 宿主熔断中（引擎刚起不来）、FAIL = 起不来（缺件等）→ ok=true,
// wait=false，不必等；没回话 / 回了别的 → ok=false。
func sendWake(kind string) (ok, wait bool) {
	port := wakePort()
	if port <= 0 {
		return false, false
	}
	c, err := net.DialTimeout("tcp", net.JoinHostPort("127.0.0.1", strconv.Itoa(port)), 400*time.Millisecond)
	if err != nil {
		return false, false
	}
	defer c.Close()
	_ = c.SetDeadline(time.Now().Add(3 * time.Second))
	if _, err := fmt.Fprintf(c, "wake %s\n", kind); err != nil {
		return false, false
	}
	line, err := bufio.NewReader(c).ReadString('\n')
	if err != nil {
		return false, false
	}
	switch strings.TrimSpace(line) {
	case "OK":
		return true, true
	case "LATER", "FAIL":
		return true, false
	}
	return false, false
}

// probeClient 就绪探测用的短超时客户端。
var probeClient = &http.Client{Timeout: 2 * time.Second}

// modelReady 引擎的模型清单应答 200。llama-server 是端口先开、模型后就绪，就绪前一律 503
// （"Loading model"）——只看端口在听就发请求，冷启动的第一发必然吃 503。
func modelReady(ctx context.Context, baseURL string) bool {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, baseURL+"/models", nil)
	if err != nil {
		return false
	}
	resp, err := probeClient.Do(req)
	if err != nil {
		return false
	}
	_ = resp.Body.Close()
	return resp.StatusCode == http.StatusOK
}

// ensureLocal 让回环上的按需引擎醒着、模型就绪再发请求（kind = "embed" | "rerank"）。引擎口没在
// 听才叫醒；在听但模型还在加载（别人刚叫醒的）只等不叫。任何一步不顺都直接返回，绝不比
// localWakeWait 更久。
func ensureLocal(ctx context.Context, baseURL, kind string) {
	if wakePort() <= 0 {
		return
	}
	addr, ok := loopbackAddr(baseURL)
	if !ok {
		return
	}
	if listening(ctx, addr, 250*time.Millisecond) {
		if !modelReady(ctx, baseURL) {
			waitReady(ctx, addr, baseURL, time.Now().Add(localWakeWait))
		}
		return
	}
	if ok, wait := sendWake(kind); !ok || !wait {
		return
	}
	waitReady(ctx, addr, baseURL, time.Now().Add(localWakeWait))
}

// waitReady 等到引擎口开听且模型清单应答 200；到 deadline 或 ctx 结束就放手（请求照发，由它自然成败）。
func waitReady(ctx context.Context, addr, baseURL string, deadline time.Time) {
	for {
		if listening(ctx, addr, 250*time.Millisecond) && modelReady(ctx, baseURL) {
			return
		}
		if time.Now().After(deadline) || ctx.Err() != nil {
			return
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(200 * time.Millisecond):
		}
	}
}
