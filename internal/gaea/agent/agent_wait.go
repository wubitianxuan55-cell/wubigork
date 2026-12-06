package agent

// agent_wait.go — 模型沉默时把「等了多久」报出来（2026-12-01）。
//
// GLM 写工具参数不边写边传：一段长参数 / 长推理就是几分钟零输出，界面上只有一句
// 「思考中」，用户分不清是在写还是死了。025B 实测：43 条定额归分部，三段 5～8 分钟的
// 沉默全被手动取消，事后模型其实还在写。这里在每次模型调用期间每 15 秒发一条 Phase，
// 写明已等多久、其中多久没有新输出——只增加可见性，不改变超时与重试。

import (
	"context"
	"fmt"
	"sync/atomic"
	"time"

	"github.com/gaea/gaea/internal/gaea/event"
)

// waitPhaseEvery 沉默多久报一次（纳秒）。用 atomic 只为测试能缩短：看门狗 goroutine
// 可以比启动它的用例活得久，下一个用例改写同一个包级变量就是数据竞争。
var waitPhaseEvery atomic.Int64

func init() { waitPhaseEvery.Store(int64(15 * time.Second)) }

// waitPhasePrefix Phase 文案的前缀：前端按它认「思考中」一类状态（折叠与头部显示）。
const waitPhasePrefix = "思考中"

// emitWaitPhases 起一个看门狗，直到返回的 stop 被调用或 ctx 结束。调用方在每次收到
// 数据时更新 a.lastChunkNano。
func (a *AgentRunner) emitWaitPhases(ctx context.Context) (stop func()) {
	started := time.Now()
	every := time.Duration(waitPhaseEvery.Load())
	a.lastChunkNano.Store(0)
	done := make(chan struct{})
	go func() {
		t := time.NewTicker(every)
		defer t.Stop()
		for {
			select {
			case <-done:
				return
			case <-ctx.Done():
				return
			case <-t.C:
				total := time.Since(started).Truncate(time.Second)
				last := a.lastChunkNano.Load()
				var text string
				switch {
				case last == 0:
					text = fmt.Sprintf("%s · 已等 %s，模型还没开始回（可能在排队等并发槽位，或服务端首包慢）", waitPhasePrefix, fmtWaitDur(total))
				default:
					gap := time.Since(time.Unix(0, last)).Truncate(time.Second)
					if gap < every {
						continue // 还在出字，不报
					}
					text = fmt.Sprintf("%s · 已 %s，其中 %s 没有新输出（模型在写长内容：长推理或长工具参数不边写边传；长时间无数据会自动重试）",
						waitPhasePrefix, fmtWaitDur(total), fmtWaitDur(gap))
				}
				a.sink.Emit(event.Event{Kind: event.Phase, Text: text})
			}
		}
	}()
	return func() { close(done) }
}

// fmtWaitDur 「2 分 05 秒」「40 秒」。
func fmtWaitDur(d time.Duration) string {
	d = d.Truncate(time.Second)
	if d < time.Minute {
		return fmt.Sprintf("%d 秒", int(d/time.Second))
	}
	return fmt.Sprintf("%d 分 %02d 秒", int(d/time.Minute), int(d%time.Minute/time.Second))
}
