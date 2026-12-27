package docmd

// ocr_loop_test.go — OCR 模型发散（原地重复同一块）的提前终止与真实原因透出
// （2026-12-27 造价场自测 fbmy5gvyfi-0：6.5 MB 图纸让模型生成到 max_tokens 上限、
// 94 秒后被报成「本地 OCR 不可用（未安装或服务无法拉起）」）。全部 httptest 假服务。

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

const loopHeader = "<BLOCK>header[0, 996, 83, 996]<FORK>"

// sseFramePace 假服务两帧之间的间隔：给客户端留出「看到第 5 个重复就断开」的
// 时间窗——不间隔的话服务端一瞬间就把 60 帧全写进缓冲，量不出掐断。
const sseFramePace = 20 * time.Millisecond

// sseChunk 一帧 llama-server 风格的流式分片。
func sseChunk(delta, finish string) string {
	fr := ""
	if finish != "" {
		fr = fmt.Sprintf(`,"finish_reason":%q`, finish)
	}
	return fmt.Sprintf("data: {\"choices\":[{\"delta\":{\"content\":%q}%s}]}\n\n", delta, fr)
}

func TestOCRLoopTail(t *testing.T) {
	distinct := "<PAGE><BLOCK>table[1, 2, 3, 4]<FORK>水温\n<BLOCK>header[5, 6, 7, 8]<FORK>pH 值\n"
	if n, _ := ocrLoopTail(distinct); n != 1 {
		t.Errorf("块头各不相同时应只算 1 个连续相同，得到 %d", n)
	}
	// 活体探针里的形态：同一个块头连着吐（数到判据 ocrLoopRepeat 就停，不多数）。
	looped := distinct
	for i := 0; i < 7; i++ {
		looped += loopHeader + "项目负责人：____\n"
	}
	if n, h := ocrLoopTail(looped); n != ocrLoopRepeat || h != loopHeader {
		t.Errorf("7 个连续相同块头应数到判据 %d 个即停，得到 n=%d h=%q", ocrLoopRepeat, n, h)
	}
	// 4 个还不够（判据 5 个）。
	four := distinct
	for i := 0; i < 4; i++ {
		four += loopHeader + "项目负责人：____\n"
	}
	if n, _ := ocrLoopTail(four); n != 4 {
		t.Errorf("4 个连续相同应得 4，得到 %d", n)
	}
	// 尾部半个块头（正在生成）不参与比较。
	half := four + "<BLOCK>header[0, 99"
	if n, _ := ocrLoopTail(half); n != 4 {
		t.Errorf("半个块头不该打断计数，得到 %d", n)
	}
	if n, _ := ocrLoopTail(""); n != 0 {
		t.Errorf("空串应 0，得到 %d", n)
	}
}

// fakeLlamaStreamServer 流式假 llama-server：先发 prefix 里几段，再把 loop 块原样
// 重复 repeat 次，然后 [DONE]。handler 在客户端断开时停止发送，记下实际发出
// 的帧数（验证「提前掐断」真的掐了）。
func fakeLlamaStreamServer(t *testing.T, prefix []string, loop string, repeat int) (*httptest.Server, *int32) {
	t.Helper()
	var sent int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/health":
			_, _ = w.Write([]byte(`{"status":"ok"}`))
		case "/v1/chat/completions":
			var req map[string]any
			_ = json.NewDecoder(r.Body).Decode(&req)
			if s, _ := req["stream"].(bool); !s {
				t.Errorf("chat 请求应带 stream=true")
			}
			w.Header().Set("Content-Type", "text/event-stream")
			fl, _ := w.(http.Flusher)
			write := func(chunk string) bool {
				time.Sleep(sseFramePace)
				if _, err := w.Write([]byte(chunk)); err != nil {
					return false
				}
				atomic.AddInt32(&sent, 1)
				if fl != nil {
					fl.Flush()
				}
				return r.Context().Err() == nil
			}
			for _, p := range prefix {
				if !write(sseChunk(p, "")) {
					return
				}
			}
			for i := 0; i < repeat; i++ {
				if !write(sseChunk(loop, "")) {
					return
				}
			}
			write(sseChunk("", "stop"))
			_, _ = w.Write([]byte("data: [DONE]\n\n"))
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	return srv, &sent
}

// TestUocr2LlamaStreamAbortsOnLoop 流式应答里尾部原地重复 → 第 5 个相同块头就掐断：
// 报「发散」、没等服务把 60 帧发完。
func TestUocr2LlamaStreamAbortsOnLoop(t *testing.T) {
	srv, sent := fakeLlamaStreamServer(t,
		[]string{"<PAGE><BLOCK>table[1, 2, 3, 4]<FORK>水温\n", "<BLOCK>header[5, 6, 7, 8]<FORK>pH 值\n"},
		loopHeader+"项目负责人：____\n", 60)
	started := time.Now()
	_, err := uocr2LlamaChat(srv.URL, []string{mustTempPNG(t)})
	if err == nil {
		t.Fatal("发散应报错，不把残缺文本当完整结果")
	}
	for _, want := range []string{"发散", "最近 5 个块头", "提前终止", "发散前识别出", "水温"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("报错应含 %q：%v", want, err)
		}
	}
	if !errors.Is(err, errOCRDegenerate) {
		t.Errorf("应可 errors.Is 判成发散：%v", err)
	}
	if strings.Contains(err.Error(), "未安装") || strings.Contains(err.Error(), "无法拉起") {
		t.Errorf("引擎在跑，不该说没装：%v", err)
	}
	// 掐断：2 帧前缀 + 5 个重复 = 第 7 帧后停；服务端被断开后不再往下发
	// （不掐的话 63 帧要发 1.3 秒）。
	if n := atomic.LoadInt32(sent); n > 16 {
		t.Errorf("应在第 5 个重复块头就断开，服务端实际发出了 %d 帧", n)
	}
	if time.Since(started) > time.Second {
		t.Errorf("应提前返回，实际 %v", time.Since(started))
	}
}

// TestUocr2LlamaStreamNormal 流式正常应答：不同块头不误伤，内容原样拼回；单页
// 清洗与多页拆页照旧。
func TestUocr2LlamaStreamNormal(t *testing.T) {
	srv, _ := fakeLlamaStreamServer(t,
		[]string{"<PAGE><BLOCK>table[1, 2, 3, 4]<FORK>水温\n", "<BLOCK>header[5, 6, 7, 8]<FORK>pH 值\n"},
		"<BLOCK>footer[9, 10, 11, 12]<FORK>合计\n", 1)
	got, err := uocr2LlamaPageOCR(srv.URL, mustTempPNG(t))
	if err != nil {
		t.Fatalf("uocr2LlamaPageOCR: %v", err)
	}
	if got != "水温\npH 值\n合计" {
		t.Errorf("text = %q", got)
	}
	// 同一张表里 6 行内容相同、块头坐标各不相同——不是发散。
	var rows []string
	for i := 0; i < 6; i++ {
		rows = append(rows, fmt.Sprintf("<BLOCK>row[%d, %d, %d, %d]<FORK>同文\n", i, i, i, i))
	}
	srv2, _ := fakeLlamaStreamServer(t, nil, strings.Join(rows, ""), 1)
	if got, err := uocr2LlamaPageOCR(srv2.URL, mustTempPNG(t)); err != nil || !strings.Contains(got, "同文") {
		t.Fatalf("块头不同的重复内容不该判发散：got=%q err=%v", got, err)
	}
}

// TestOCRImageTextSurfacesRealCause 引擎在跑而识别失败：错误说真实原因（发散），
// 不再说「未安装或服务无法拉起」；引擎没起来才说不可用。
func TestOCRImageTextSurfacesRealCause(t *testing.T) {
	srv, _ := fakeLlamaStreamServer(t, nil, loopHeader+"项目负责人：____\n", 60)
	t.Setenv("GAEA_UOCR2_LLAMA_URL", srv.URL)
	t.Setenv("GAEA_OCR_ENGINE", "")
	_, err := OCRImageText(mustTempPNG(t))
	if err == nil {
		t.Fatal("发散应报错")
	}
	for _, want := range []string{"在跑，但没认出这张图", "发散", "裁出有文字的区域"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("错误应含 %q：%v", want, err)
		}
	}
	if strings.Contains(err.Error(), "未安装") || strings.Contains(err.Error(), "无法拉起") {
		t.Errorf("引擎在跑，不该报不可用：%v", err)
	}
}

// TestOCRImageText_EngineDownSaysUnavailable 反向对照：引擎没起来（工件缺失 + 端口
// 无人监听）才说「未安装或服务无法拉起」，绝不说「在跑」。
func TestOCRImageText_EngineDownSaysUnavailable(t *testing.T) {
	t.Setenv("GAEA_UOCR2_LLAMA_DIR", filepath.Join(t.TempDir(), "no-such-llama"))
	t.Setenv("GAEA_UOCR2_LLAMA_URL", "http://127.0.0.1:1")
	t.Setenv("GAEA_OCR_ENGINE", "")
	_, err := OCRImageText("whatever.png")
	if err == nil || !strings.Contains(err.Error(), "未安装或服务无法拉起") {
		t.Fatalf("引擎没起来应报不可用：%v", err)
	}
	if strings.Contains(err.Error(), "在跑") || strings.Contains(err.Error(), "没认出") {
		t.Fatalf("引擎没起来不该说「在跑但没认出」：%v", err)
	}
}
