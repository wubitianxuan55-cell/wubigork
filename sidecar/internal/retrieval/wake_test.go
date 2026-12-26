package retrieval

// wake_test.go — 旁车唤醒按需引擎的回归：假唤醒口（宿主那头）+ 假引擎口（收到 wake 后延迟开听，
// 像冷启动）。全部走临时端口——缺省 8740 是活宿主的口，测试不许碰。

import (
	"bufio"
	"context"
	"fmt"
	"net"
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"
)

// setWakePort 测试里改唤醒口。
func setWakePort(t *testing.T, port int) {
	t.Helper()
	wakePortOnce.Do(func() {})
	prev := wakePortNum
	wakePortNum = port
	t.Cleanup(func() { wakePortNum = prev })
}

func freePort(t *testing.T) int {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("挑空闲端口: %v", err)
	}
	port := ln.Addr().(*net.TCPAddr).Port
	_ = ln.Close()
	return port
}

// fakePair 假唤醒口 + 假引擎。引擎一开始不在（端口上没人听）；唤醒口收到 OK 回执的请求后
// 延迟 delay 才开听。
type fakePair struct {
	wakeLn     net.Listener
	enginePort int
	engine     *http.Server
	delay      time.Duration
	started    chan struct{}
	// loadFor 开听之后模型还要加载多久（这期间 /v1/models 回 503，像 llama-server 冷启动）
	loadFor   time.Duration
	readyAt   time.Time
	models503 int // /v1/models 回了几次 503

	mu       sync.Mutex
	asked    []string
	reply    string
	starting bool
	embeds   int // /v1/embeddings 被调了几次
	reranks  int
}

func newFakePair(t *testing.T, delay time.Duration) *fakePair {
	t.Helper()
	p := &fakePair{enginePort: freePort(t), delay: delay, started: make(chan struct{}), reply: "OK"}
	mux := http.NewServeMux()
	mux.HandleFunc("/v1/models", func(w http.ResponseWriter, _ *http.Request) {
		if time.Now().Before(p.readyAt) {
			p.mu.Lock()
			p.models503++
			p.mu.Unlock()
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		_, _ = w.Write([]byte(`{"data":[{"id":"m"}]}`))
	})
	mux.HandleFunc("/v1/embeddings", func(w http.ResponseWriter, _ *http.Request) {
		p.mu.Lock()
		p.embeds++
		p.mu.Unlock()
		_, _ = w.Write([]byte(`{"data":[{"index":0,"embedding":[0.1,0.2]},{"index":1,"embedding":[0.3,0.4]}]}`))
	})
	mux.HandleFunc("/v1/rerank", func(w http.ResponseWriter, _ *http.Request) {
		p.mu.Lock()
		p.reranks++
		p.mu.Unlock()
		_, _ = w.Write([]byte(`{"results":[{"index":2,"relevance_score":0.9},{"index":0,"relevance_score":0.5},{"index":1,"relevance_score":0.1}]}`))
	})
	p.engine = &http.Server{Handler: mux}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("开假唤醒口: %v", err)
	}
	p.wakeLn = ln
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			go p.serveWake(c)
		}
	}()
	t.Cleanup(func() {
		_ = ln.Close()
		_ = p.engine.Close()
	})
	return p
}

func (p *fakePair) wakePort(t *testing.T) int {
	t.Helper()
	return p.wakeLn.Addr().(*net.TCPAddr).Port
}

func (p *fakePair) baseURL() string { return fmt.Sprintf("http://127.0.0.1:%d/v1", p.enginePort) }

func (p *fakePair) serveWake(c net.Conn) {
	defer c.Close()
	line, err := bufio.NewReader(c).ReadString('\n')
	if err != nil {
		return
	}
	p.mu.Lock()
	p.asked = append(p.asked, strings.TrimSpace(line))
	reply := p.reply
	p.mu.Unlock()
	_, _ = fmt.Fprint(c, reply+"\n")
	if reply == "OK" {
		go p.startEngine()
	}
}

func (p *fakePair) startEngine() {
	p.mu.Lock()
	if p.starting {
		p.mu.Unlock()
		return
	}
	p.starting = true
	p.mu.Unlock()
	time.Sleep(p.delay)
	p.mu.Lock()
	p.readyAt = time.Now().Add(p.loadFor)
	p.mu.Unlock()
	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", p.enginePort))
	if err != nil {
		return
	}
	close(p.started)
	go func() { _ = p.engine.Serve(ln) }()
}

func (p *fakePair) askedList() []string {
	p.mu.Lock()
	defer p.mu.Unlock()
	return append([]string(nil), p.asked...)
}

func (p *fakePair) counts() (embeds, reranks int) {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.embeds, p.reranks
}

func TestLoopbackAddr(t *testing.T) {
	cases := []struct {
		in, addr string
		ok       bool
	}{
		{"http://127.0.0.1:8741/v1", "127.0.0.1:8741", true},
		{"http://localhost:8080/v1", "localhost:8080", true},
		{"http://[::1]:9000/v1", "[::1]:9000", true},
		{"http://127.0.0.1/v1", "127.0.0.1:80", true},
		{"http://10.0.0.5:8080/v1", "", false},
		{"http://example.com/v1", "", false},
		{"", "", false},
		{"not a url", "", false},
	}
	for _, c := range cases {
		addr, ok := loopbackAddr(c.in)
		if addr != c.addr || ok != c.ok {
			t.Errorf("loopbackAddr(%q) = %q,%v；要 %q,%v", c.in, addr, ok, c.addr, c.ok)
		}
	}
}

func TestEnsureLocalWakesAndWaits(t *testing.T) {
	p := newFakePair(t, 500*time.Millisecond)
	setWakePort(t, p.wakePort(t))
	began := time.Now()
	ensureLocal(context.Background(), p.baseURL(), "embed")
	took := time.Since(began)
	if took < 500*time.Millisecond || took > localWakeWait {
		t.Fatalf("应当等到引擎开听（≥500ms、<%v），实际 %v", localWakeWait, took)
	}
	if asked := p.askedList(); len(asked) != 1 || asked[0] != "wake embed" {
		t.Fatalf("唤醒口应当只收到一行 wake embed，实际 %q", asked)
	}
	if !listening(context.Background(), fmt.Sprintf("127.0.0.1:%d", p.enginePort), 250*time.Millisecond) {
		t.Fatal("返回时引擎口应当在听")
	}
}

func TestEnsureLocalWaitsForModelReady(t *testing.T) {
	// 端口先开、模型后就绪（开听后 500ms 内 /v1/models 回 503）：要等到就绪再放行，
	// 不然冷启动的第一发请求必然吃 503。
	p := newFakePair(t, 100*time.Millisecond)
	p.loadFor = 500 * time.Millisecond
	setWakePort(t, p.wakePort(t))
	began := time.Now()
	ensureLocal(context.Background(), p.baseURL(), "embed")
	took := time.Since(began)
	if took < 600*time.Millisecond || !modelReady(context.Background(), p.baseURL()) {
		t.Fatalf("应当等到模型就绪（≥600ms）再返回，实际 %v ready=%v", took, modelReady(context.Background(), p.baseURL()))
	}
	// 别人刚叫醒、还在加载：不再叫，只等
	p2 := newFakePair(t, 0)
	p2.loadFor = 400 * time.Millisecond
	p2.startEngine()
	setWakePort(t, p2.wakePort(t))
	began = time.Now()
	ensureLocal(context.Background(), p2.baseURL(), "embed")
	if took := time.Since(began); took < 300*time.Millisecond {
		t.Fatalf("在听但没就绪时应当等就绪，实际 %v", took)
	}
	if asked := p2.askedList(); len(asked) != 0 {
		t.Fatalf("端口已在听不该再去叫，实际 %q", asked)
	}
}

func TestEnsureLocalNoWakeWhenListening(t *testing.T) {
	p := newFakePair(t, 0)
	p.startEngine()
	<-p.started
	setWakePort(t, p.wakePort(t))
	began := time.Now()
	ensureLocal(context.Background(), p.baseURL(), "rerank")
	if took := time.Since(began); took > 200*time.Millisecond {
		t.Fatalf("引擎已在听应当立刻返回，实际 %v", took)
	}
	if asked := p.askedList(); len(asked) != 0 {
		t.Fatalf("引擎已在听不该叫醒，实际 %q", asked)
	}
}

func TestEnsureLocalSkipsNonLoopback(t *testing.T) {
	p := newFakePair(t, 0)
	setWakePort(t, p.wakePort(t))
	began := time.Now()
	ensureLocal(context.Background(), "http://192.168.1.9:9/v1", "embed")
	if took := time.Since(began); took > 150*time.Millisecond {
		t.Fatalf("远端地址不该等待，实际 %v", took)
	}
	if asked := p.askedList(); len(asked) != 0 {
		t.Fatalf("远端地址不该叫醒，实际 %q", asked)
	}
}

func TestEnsureLocalRefusedDoesNotWait(t *testing.T) {
	for _, reply := range []string{"LATER", "FAIL"} {
		p := newFakePair(t, 0)
		p.reply = reply
		setWakePort(t, p.wakePort(t))
		began := time.Now()
		ensureLocal(context.Background(), p.baseURL(), "embed")
		if took := time.Since(began); took > 600*time.Millisecond {
			t.Fatalf("回执 %s = 宿主回绝，不该干等，实际 %v", reply, took)
		}
		select {
		case <-p.started:
			t.Fatalf("回执 %s 时不该有引擎起来", reply)
		case <-time.After(100 * time.Millisecond):
		}
	}
	// 唤醒口根本不在（宿主没开 / 老版本）：同样不等
	p := newFakePair(t, 0)
	setWakePort(t, freePort(t)) // 没人听的口
	began := time.Now()
	ensureLocal(context.Background(), p.baseURL(), "embed")
	if took := time.Since(began); took > 2*time.Second {
		t.Fatalf("唤醒口不在不该等到上限，实际 %v", took)
	}
}

func TestEnsureLocalPortDisabled(t *testing.T) {
	p := newFakePair(t, 0)
	setWakePort(t, 0)
	began := time.Now()
	ensureLocal(context.Background(), p.baseURL(), "embed")
	if took := time.Since(began); took > 150*time.Millisecond {
		t.Fatalf("唤醒口关掉时应当立刻返回，实际 %v", took)
	}
	if asked := p.askedList(); len(asked) != 0 {
		t.Fatalf("唤醒口关掉时不该去叫，实际 %q", asked)
	}
}

func TestEmbedderWakesEngine(t *testing.T) {
	p := newFakePair(t, 300*time.Millisecond)
	setWakePort(t, p.wakePort(t))
	e := NewEmbedder(p.baseURL(), "m")
	ctx := context.Background()
	if !e.Available(ctx) {
		t.Fatal("引擎睡着时 Available 应当先叫醒再探测，结果要为 true")
	}
	vecs, err := e.Embed(ctx, []string{"a", "b"})
	if err != nil || len(vecs) != 2 || len(vecs[1]) != 2 {
		t.Fatalf("Embed 应当拿到两条向量，实际 err=%v len=%d", err, len(vecs))
	}
	if embeds, _ := p.counts(); embeds != 1 {
		t.Fatalf("引擎应当收到一次向量化请求，实际 %d", embeds)
	}
	if asked := p.askedList(); len(asked) == 0 || asked[0] != "wake embed" {
		t.Fatalf("应当经唤醒口叫醒向量引擎，实际 %q", asked)
	}
}

func TestRerankerWakesEngine(t *testing.T) {
	p := newFakePair(t, 300*time.Millisecond)
	setWakePort(t, p.wakePort(t))
	r := New(p.baseURL(), "m")
	ctx := context.Background()
	if !r.Available(ctx) {
		t.Fatal("引擎睡着时 Available 应当先叫醒再探测，结果要为 true")
	}
	scored, err := r.Rerank(ctx, "q", []string{"x", "y", "z"}, 3)
	if err != nil || len(scored) != 3 || scored[0].Index != 2 || scored[1].Index != 0 {
		t.Fatalf("Rerank 应当按引擎给的降序回三条，实际 err=%v %+v", err, scored)
	}
	if asked := p.askedList(); len(asked) == 0 || asked[0] != "wake rerank" {
		t.Fatalf("应当经唤醒口叫醒精排引擎，实际 %q", asked)
	}
}

func TestRerankDirectWakesWithoutAvailable(t *testing.T) {
	// 调用方不一定先问 Available：Rerank / Embed 自己也要叫
	p := newFakePair(t, 200*time.Millisecond)
	setWakePort(t, p.wakePort(t))
	r := New(p.baseURL(), "m")
	if _, err := r.Rerank(context.Background(), "q", []string{"x"}, 1); err != nil {
		t.Fatalf("没先问 Available 的 Rerank 也应当叫醒并成功: %v", err)
	}
	if asked := p.askedList(); len(asked) == 0 || asked[0] != "wake rerank" {
		t.Fatalf("应当经唤醒口叫醒精排引擎，实际 %q", asked)
	}
}

func TestAvailableNegativeCacheIsShort(t *testing.T) {
	// 叫不醒（唤醒口关着）：负结果只缓存 unavailableTTL——同一个客户端短期内不反复探测，
	// 新客户端（下一次检索）立刻能看到引擎起来了。
	p := newFakePair(t, 0)
	setWakePort(t, 0)
	e := NewEmbedder(p.baseURL(), "m")
	ctx := context.Background()
	if e.Available(ctx) {
		t.Fatal("引擎不在时 Available 应当为 false")
	}
	p.startEngine()
	<-p.started
	if e.Available(ctx) {
		t.Fatal("负结果应当在缓存期内（不反复探测）")
	}
	if !(NewEmbedder(p.baseURL(), "m")).Available(ctx) {
		t.Fatal("新客户端应当立刻看到引擎已在")
	}
}
