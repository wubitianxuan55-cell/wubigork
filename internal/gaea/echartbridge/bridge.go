// Package echartbridge — echart_render 工具的壳内渲染桥。
//
// 生产构建不开 WebView CDP 调试口（9333 只在 dev/debug 构建存在，2026-12-03
// 实弹证伪「恒开」假设），所以渲染走进程内事件桥：工具 → emit Wails 事件
// （genui:echart:render）→ 前端监听者用已随包的 echarts bundle 离屏渲染 →
// App.GenuiEchartRenderResult 绑定回传 dataURL → 本包 resolve 给等待中的工具。
//
// 桥的通病是「断了不报错」（2026-12-03 实弹：回传绑定没挂到 Wails 门面，
// 前端拿到的绑定是 undefined，三单各干等 60 秒、全程零日志）。所以本包的
// 纪律是**快失败 + 断点可见**：前端监听者未确认挂载就不发单（ErrNotMounted），
// 超时错误带桥快照，Snapshot 如实反映每一环。
package echartbridge

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"
)

// Job 是一次渲染请求（前端收到的就是这份 JSON）。
type Job struct {
	ID         string `json:"id"`
	Option     string `json:"option"`
	Width      int    `json:"width"`
	Height     int    `json:"height"`
	PixelRatio int    `json:"pixelRatio"`
	Background string `json:"background"`
	AssetPath  string `json:"assetPath"`
}

type renderResult struct {
	dataURL string
	err     error
}

var (
	mu      sync.Mutex
	jobs    = map[string]chan renderResult{}
	emitter func(Job)
	jobSeq  int
	state   State
)

// State 是桥的可观测快照（诊断口 /genui-echart-debug 用，定位断点用）。
type State struct {
	EmitterSet   bool   `json:"emitterSet"`
	JobsEmitted  int64  `json:"jobsEmitted"`
	JobsResolved int64  `json:"jobsResolved"`
	JobsErrored  int64  `json:"jobsErrored"`
	JobsTimedOut int64  `json:"jobsTimedOut"`
	MountPings   int64  `json:"mountPings"`
	LastEventAt  string `json:"lastEventAt,omitempty"`
	LastCallback string `json:"lastCallbackAt,omitempty"`
}

// MountPingID 前端监听者挂载后的哨兵 job id（只计数、不对应任何渲染单）。
const MountPingID = "__mount_ping__"

// Snapshot 返回当前可观测状态。
func Snapshot() State {
	mu.Lock()
	defer mu.Unlock()
	return state
}

// Resolve 由 App 绑定（GenuiEchartRenderResult）回填结果；job 不存在返回 false
// （超时已弃单等竞态）。
func Resolve(id, dataURL, errMsg string) bool {
	mu.Lock()
	defer mu.Unlock()
	state.LastCallback = time.Now().Format(time.RFC3339)
	if id == MountPingID {
		state.MountPings++
		return false
	}
	ch, ok := jobs[id]
	if !ok {
		return false
	}
	state.JobsResolved++
	if errMsg != "" {
		state.JobsErrored++
		ch <- renderResult{err: fmt.Errorf("页面渲染失败: %s", errMsg)}
	} else {
		ch <- renderResult{dataURL: dataURL}
	}
	return true
}

// SetEmitter 注册事件发射器（App 启动时接线，用 core.emit 走 Wails+httpbridge
// 双通道）。重复接线以最后一次为准；传 nil 即断桥。
func SetEmitter(fn func(Job)) {
	mu.Lock()
	defer mu.Unlock()
	emitter = fn
	state.EmitterSet = fn != nil
}

var (
	// ErrNotReady 桥未接线（App 未启动完成/测试环境）。
	ErrNotReady = errors.New("echartbridge: 事件发射器未接线（壳未启动完成）")
	// ErrNotMounted 前端监听者未确认挂载：无壳（headless/定时任务）或壳前端
	// 未起来/回传绑定缺失。不发单直接失败，不空等超时。
	ErrNotMounted = errors.New("echartbridge: 壳前端渲染监听者未挂载（无桌面壳，或前端未起来/回传绑定缺失）——本机无法离屏渲染，请回退 chart_gen")
)

// Mounted 报告前端监听者是否已确认挂载（收到过哨兵）。
func Mounted() bool {
	mu.Lock()
	defer mu.Unlock()
	return state.MountPings > 0
}

// Render 同步等待前端渲染结果；桥未接线/监听者未挂载即快失败，ctx 超时/取消
// 即失败并带桥快照。
func Render(ctx context.Context, job Job) (string, error) {
	mu.Lock()
	if emitter == nil {
		mu.Unlock()
		return "", ErrNotReady
	}
	if state.MountPings == 0 {
		mu.Unlock()
		return "", ErrNotMounted
	}
	jobSeq++
	if job.ID == "" {
		job.ID = fmt.Sprintf("echart-%d", jobSeq)
	}
	ch := make(chan renderResult, 1)
	jobs[job.ID] = ch
	fn := emitter
	state.JobsEmitted++
	state.LastEventAt = time.Now().Format(time.RFC3339)
	mu.Unlock()
	// emitter 必须在锁外调：ErrorPath 测试的 emitter 会同步走 Resolve 抢同一
	// 把锁，锁内 emit = 自死锁（2026-12-03 stale 测试实抓，10 分钟超时 panic）。
	fn(job)

	defer func() {
		mu.Lock()
		delete(jobs, job.ID)
		mu.Unlock()
	}()

	select {
	case <-ctx.Done():
		mu.Lock()
		state.JobsTimedOut++
		snap := state
		mu.Unlock()
		// 归因（2026-12-09 反馈 fb1796304263888033600-1：笼统 deadline exceeded
		// 分不清「壳未就绪/首渲慢」与「前端卡死」）：本进程尚无任何回执 → 首渲
		// 或壳未就绪，重试大概率可过；已有回执仍超时 → 前端侧异常。
		attrib := "前端侧异常见 gaea.log"
		if snap.JobsResolved+snap.JobsErrored == 0 {
			attrib = "本进程尚无成功回执——多半是壳未就绪或 echarts 首次加载慢（首渲含 ~1MB 资源装载），稍候重试通常可过"
		}
		return "", fmt.Errorf("渲染等待超时/取消: %w（监听者已挂载 %d 次、本进程回执 %d 次、发单 %d 次；%s）",
			ctx.Err(), snap.MountPings, snap.JobsResolved+snap.JobsErrored, snap.JobsEmitted, attrib)
	case res := <-ch:
		if res.err != nil {
			return "", res.err
		}
		return res.dataURL, nil
	}
}
