//go:build windows && amd64 && cgo

// probe_multiturn_live_test.go — 真语料多轮实弹探针（2026-11-07 蒸馏批0 复验钉）。
// 真 silero VAD + 真 paraformer STT 直驱管线（LLM 腿假——不在靶上），同语料喂
// 两轮：跨轮前缀清零守卫（批0 根修）若复发，轮2 转写≈轮1 文本两倍（2026-11-06
// 实弹 2→6→…→54 滚雪球的进程内复现）；修复后两轮同文本。模型缺位自动 Skip。
//
// 2026-12-06 审计修对两处探针自身的过期：①轮间漏发客户端「播放排空」回执——回声门
// 自 2026-11-07（6ba81794）起以它为唯一真实关闭锚点，漏发则轮2 音频整段被半双工门
// 丢弃；②按「第几帧」数转写——每轮出几帧取决于 VAD 怎么切分（被后段顶替的那段
// 不发布），改为按轮切分前后各收全部帧。修前本探针自 11-07 起必红、无人看见。
package realtime

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestPipelineMultiTurnNoSnowball(t *testing.T) {
	pipe := newNativePipeline(t)
	// LLM 腿假（转写/VAD/前缀在靶）+ 打开自动生成（转写 terminal 随响应提交发布）
	pipe.legs = &fakeLegs{reply: "好"}
	pipe.cfg.CreateResponse = true
	sess := &Session{ID: "probe", out: make(chan map[string]any, 65536), done: make(chan struct{})}

	// 常驻抽干线缆（生产=前端 ws 读程恒抽干；不抽干则 Session.Send 背压级联
	// 会把 ttsCh/sttCh 顶满、VAD 停摆——那是测试伪象不是管线病）
	transcripts := make(chan string, 16)
	go func() {
		for {
			select {
			case ev := <-sess.out:
				if ev["type"] == "conversation.item.input_audio_transcription.completed" {
					if s, ok := ev["transcript"].(string); ok {
						transcripts <- s
					}
				}
			case <-sess.done:
				return
			}
		}
	}()

	raw, err := os.ReadFile(filepath.Join("..", "native", "testdata", "eot_complete_16k.wav"))
	if err != nil {
		t.Fatal(err)
	}
	pcm := raw[44:]
	const frameBytes = 320 * 2 // 320 样本 × 2B = 20ms/帧
	silence := make([]byte, frameBytes)
	// 1x 实时节奏喂入（生产=麦克风 20ms/帧恒速；微秒级灌入属非自然竞速区，
	// STT 门/重开宽限的时序语义按真实节奏设计）
	feedTurn := func() {
		for off := 0; off+frameBytes <= len(pcm); off += frameBytes {
			pipe.OnAudio(sess, pcm[off:off+frameBytes])
			time.Sleep(18 * time.Millisecond)
		}
		// 语料 + 约 1.1s 静音（> complete 宽限 800ms）→ soft-end → STT → 响应收口
		for i := 0; i < 60; i++ {
			pipe.OnAudio(sess, silence)
			time.Sleep(18 * time.Millisecond)
		}
	}

	// 轮1。基准数在喂音之前取：假 LLM 腿是瞬时的，转写帧到手时响应可能已经收口。
	doneBefore := finalizedAssistantCount(pipe)
	feedTurn()
	text1 := collectTurnTranscripts(t, transcripts, pipe, doneBefore+1)

	// 客户端「播放排空」回执：回声门的唯一真实关闭锚点（合成终态只上 10s 兜底
	// 计时，见 TestEchoGateDrainAnchored）。等响应合成收口（门已开）再发回执，并
	// 等 600ms 尾窗过去——前端是播完才回执，时序同构。
	pipe.OnPlaybackDrained(sess)
	time.Sleep(700 * time.Millisecond)

	// 轮2：同语料再来一轮
	doneBefore = finalizedAssistantCount(pipe)
	feedTurn()
	t.Logf("轮2 喂毕仪表: audioMs=%d triggered=%v audioCh=%d textCh=%d sttCh=%d promptCh=%d ttsCh=%d audioOut=%d sessOut=%d",
		pipe.vad.AudioMs(), pipe.vad.iter.triggered, len(pipe.audioCh), len(pipe.textCh),
		len(pipe.sttCh), len(pipe.promptCh), len(pipe.ttsCh), len(pipe.audioOut), len(sess.out))
	text2 := collectTurnTranscripts(t, transcripts, pipe, doneBefore+1)

	if strings.TrimSpace(text1) == "" {
		t.Fatal("轮1 转写为空（STT 链路未通）")
	}
	// 雪球签名断言：跨轮前缀清零守卫若复发，轮2 转写≈全会话语音重转=含
	// 轮1 文本拼接/长度翻倍（2026-11-06 实弹 2→6→…→54）。ASR 对同语料存在
	// 正常变体（实测「你好」→「啊你好」），不做等值断言。
	r1, r2 := float64(len([]rune(text1))), float64(len([]rune(text2)))
	if strings.Contains(text2, text1+text1) || r2 > r1*2+6 {
		t.Fatalf("滚雪球复发（轮2 转写含轮1 拼接或长度翻倍）:\ntext1=%q\ntext2=%q", text1, text2)
	}
	t.Logf("两轮转写无累积: text1=%q(%d字) text2=%q(%d字)", text1, int(r1), text2, int(r2))
}

// collectTurnTranscripts 收齐一轮的转写完成帧并拼成全文：先等第一帧（40s 内
// 不来=STT 链路没通），再等本轮响应合成收口（最后一段转写一到响应就建；want =
// 本轮喂音前的已收口数 + 1），最后再收 300ms 余量帧。
func collectTurnTranscripts(t *testing.T, transcripts <-chan string, pipe *Pipeline, wantFinalized int) string {
	t.Helper()
	var parts []string
	select {
	case s := <-transcripts:
		parts = append(parts, s)
	case <-time.After(40 * time.Second):
		t.Fatal("40s 内没有转写完成帧（STT 链路未通）")
	}
	waitResponseFinalized(t, pipe, wantFinalized)
	deadline := time.After(300 * time.Millisecond)
	for {
		select {
		case s := <-transcripts:
			parts = append(parts, s)
		case <-deadline:
			return strings.Join(parts, "")
		}
	}
}

// finalizedAssistantCount chat 里已由暂存转永久的 assistant 消息数（轮询写法同
// TestEchoGateDrainAnchored）。
func finalizedAssistantCount(pipe *Pipeline) int {
	pipe.muHist.Lock()
	defer pipe.muHist.Unlock()
	n := 0
	for _, m := range pipe.chat {
		if m.Role == "assistant" && !m.provisional {
			n++
		}
	}
	return n
}

// waitResponseFinalized 等「已收口响应数」涨到 want——按数不按「有没有」：上一轮的
// assistant 消息一直留在 chat 里，按有的话第二轮会立刻放行。
func waitResponseFinalized(t *testing.T, pipe *Pipeline, want int) {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		if finalizedAssistantCount(pipe) >= want {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Fatalf("前置：响应未在 10s 内合成收口（已收口 %d，want ≥%d）", finalizedAssistantCount(pipe), want)
}
