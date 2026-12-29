// gaea_ocr_v4_test.go — V4 app/gaea_ocr_chain_test.go + gaea_ocr_test.go +
// gaea_ocr_progress_test.go + gaea_ocr_live_test.go 的移植批（V4 测试函数名
// 原样保留，对账按函数名）。腿链编排 V5 逐字移植（ocrtool.go 头注），与 V4
// 断言不同处是 V5 有意差异，逐处注明：
//   - 引擎注册表 V4 modelengine.Manager（内存）→ V5 读模型中心
//     storages/gaea-modelcenter/engines.json（mcconfig 共享读取器；测试经
//     DSH_HOME 指到临时家，引擎行同形）；
//   - 腿 1 绑定 V4 activeOCREngine/activeOCRModel（App core 字段）→ V5 模型
//     中心 config.json capabilities.ocr 绑定优先、GAEA_OCR_ENGINE/GAEA_OCR_MODEL
//     env 兜底——V4 的「绑定」用例改经 config.json 表达；
//   - GAEA_OCR_ENGINE 在 V5 兼任绑定兜底腿的引擎 id（V4 只管本地腿）——
//     DoesNotHijack 用例的可观测结果不变（同一端点同一文本），注释注明；
//   - TestOCRProgressPayloadShape 不迁（V4 前端进度大卡的事件载荷整形，旁车
//     无前端通道；见台账分片）。
//
// 全部 httptest 假服务 + DSH_HOME 临时家，无真机依赖（live 门沿用 V4 skip 守卫）。
package officetools

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
)

// ocrCtx 全部 OCR 用例共用的 context（工具无 ctx 消费）。
var ocrCtx = context.Background

// ocrRun V5 口的 GaeaOCRText：绝对路径直调 ocr 工具（V4 a.GaeaOCRText 同位）。
func ocrRun(t *testing.T, img string) (string, error) {
	t.Helper()
	args, err := json.Marshal(map[string]string{"image_path": img})
	if err != nil {
		t.Fatal(err)
	}
	return NewOcrTool("").Execute(ocrCtx(), args)
}

// newOCRTestImage 写一张假图片文件（GaeaOCRText 只做 os.Stat，不解码；V4 同名
// 帮手同形）。
func newOCRTestImage(t *testing.T) string {
	t.Helper()
	img := filepath.Join(t.TempDir(), "sample.png")
	if err := os.WriteFile(img, []byte("fake"), 0o644); err != nil {
		t.Fatal(err)
	}
	return img
}

// clearHerdsmanOCREnv 清空腿链全部相关 env，保证腿序与模型选择走用例显式配置
// 而非开发机环境（hermetic；V4 同名帮手扩到 V5 新增的 GAEA_OCR_MODEL）。DSH_HOME
// 指到临时家（模型中心配置缺席=herdsman 两腿如实不可用），GAEA_MODEL_CENTER_DIR
// 一并清空防开发机残留。
func clearHerdsmanOCREnv(t *testing.T) {
	t.Helper()
	t.Setenv("HERDSMAN_OCR_MODEL", "")
	t.Setenv("HERDSMAN_PARSE_MODEL", "")
	t.Setenv("HERDSMAN_PARSE_MODE", "")
	t.Setenv("GAEA_OCR_ENGINE", "")
	t.Setenv("GAEA_OCR_MODEL", "")
	t.Setenv("GAEA_OCR_LEG_ORDER", "")
	t.Setenv("GAEA_UOCR2_LLAMA_URL", "")
	t.Setenv("GAEA_UOCR2_LLAMA_DIR", "")
	t.Setenv("GAEA_MODEL_CENTER_DIR", "")
	t.Setenv("DSH_HOME", t.TempDir()) // 空家：storages/gaea-modelcenter 缺席=未配置
}

// killLocalOCRLeg 让本地腿 fail-closed（远端名不是本地 kind，docmd 在引擎解析
// 即刻报错，不探活不拉起）——默认 local-first 序下本地腿先行，herdsman 腿测试
// 必须杀本地腿，防真拉本机 uocr2 服务（8139 在跑时会真打；V4 同名帮手同形）。
func killLocalOCRLeg(t *testing.T) {
	t.Helper()
	t.Setenv("GAEA_OCR_ENGINE", "paddle") // 远端名不是本地 kind → fail-closed
}

// setModelCenterForTest 把模型中心配置写到 DSH_HOME 临时家（engines.json /
// config.json，与 gaea-modelcenter lib 落盘同形）。
func setModelCenterForTest(t *testing.T, enginesJSON, configJSON string) {
	t.Helper()
	dir := filepath.Join(os.Getenv("DSH_HOME"), "storages", "gaea-modelcenter")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	if enginesJSON != "" {
		if err := os.WriteFile(filepath.Join(dir, "engines.json"), []byte(enginesJSON), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	if configJSON != "" {
		if err := os.WriteFile(filepath.Join(dir, "config.json"), []byte(configJSON), 0o644); err != nil {
			t.Fatal(err)
		}
	}
}

// herdsmanEnginesJSON 造 herdsman 引擎行（V4 mgr.SaveEngine 同位的落盘形态）。
func herdsmanEnginesJSON(baseURL string, models ...string) string {
	ids := make([]string, 0, len(models))
	for _, m := range models {
		ids = append(ids, `{"id":`+strconv.Quote(m)+`}`)
	}
	return `{"engines":{"herdsman":{"baseUrl":` + strconv.Quote(baseURL) + `,"enabled":true,"models":[` + strings.Join(ids, ",") + `]}}}`
}

// newFakeUocr2 起一个假 Unlimited-OCR-2 llama 服务（GAEA_UOCR2_LLAMA_URL 注入
// docmd；本地唯一引擎）：/health 应答 ok，/v1/chat/completions 返回 <PAGE>+BLOCK
// 标记包裹的固定文本并计数（清洗后即预期文本）。resolveBase 探 /health 即成功并
// 缓存，不触真实拉起（V4 同名帮手同形）。
func newFakeUocr2(t *testing.T, text string) (*httptest.Server, *int32) {
	t.Helper()
	var hits int32
	content := "<PAGE><BLOCK>t[1, 2, 3, 4]<FORK>" + text
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/health":
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"status":"ok"}`))
		case "/v1/chat/completions":
			atomic.AddInt32(&hits, 1)
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"choices":[{"finish_reason":"stop","message":{"content":` + strconv.Quote(content) + `}}]}`))
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	return srv, &hits
}

// TestGaeaOCRText_ActiveOCRBindingLeg1ParseRouting 腿 1（V5=模型中心 capabilities.ocr
// 绑定）优先且按模型名分流：绑定 minerU 模型 → /v1/documents/parse，不得先打
// /v1/ocr。（V4 绑定走 App core 字段，V5 同语义经 config.json 表达。）
func TestGaeaOCRText_ActiveOCRBindingLeg1ParseRouting(t *testing.T) {
	clearHerdsmanOCREnv(t)
	killLocalOCRLeg(t) // 腿 1 命中即返回；防御：万一穿透也不真拉本地服务
	var ocrHits, parseHits int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v1/ocr":
			ocrHits++
			http.NotFound(w, r)
		case "/v1/documents/parse":
			parseHits++
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"model":"minerU","text":"绑定 MinerU 解析文本","markdown":"绑定 MinerU 解析文本"}`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	setModelCenterForTest(t,
		herdsmanEnginesJSON(srv.URL+"/v1", "paddleocr-ppocrv5-server", "minerU"),
		`{"capabilities":{"ocr":{"engine":"herdsman","model":"minerU"}}}`)

	got, err := ocrRun(t, newOCRTestImage(t))
	if err != nil {
		t.Fatalf("GaeaOCRText: %v", err)
	}
	if got != "绑定 MinerU 解析文本" {
		t.Errorf("got %q, want 绑定 MinerU 解析文本", got)
	}
	if parseHits != 1 || ocrHits != 0 {
		t.Errorf("腿 1 应按模型名走 parse 且不先打 /v1/ocr（parse=%d ocr=%d）", parseHits, ocrHits)
	}
}

// TestGaeaOCRText_GAEA_OCR_ENGINEDoesNotHijackHerdsmanLegs docmd 的
// GAEA_OCR_ENGINE 不得劫持腿序到本地之外：显式 GAEA_OCR_ENGINE=tesseract
// （2026-11-26 已退役）时本地腿即刻 fail-closed，落到 herdsman /v1/ocr 并返回
// 其文本。（V5 有意差异：GAEA_OCR_ENGINE 兼任绑定兜底腿的引擎 id——本例经
// env 兜底腿读 herdsman 行打到同一端点，可观测结果与 V4 一致。）
func TestGaeaOCRText_GAEA_OCR_ENGINEDoesNotHijackHerdsmanLegs(t *testing.T) {
	clearHerdsmanOCREnv(t)
	t.Setenv("GAEA_OCR_ENGINE", "tesseract")

	var ocrHits int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/ocr" {
			http.NotFound(w, r)
			return
		}
		ocrHits++
		var req map[string]any
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Errorf("decode request: %v", err)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"text":"Paddle 文本"}`))
	}))
	defer srv.Close()

	setModelCenterForTest(t, herdsmanEnginesJSON(srv.URL+"/v1", "paddleocr-ppocrv5-server"), "")

	got, err := ocrRun(t, newOCRTestImage(t))
	if err != nil {
		t.Fatalf("GaeaOCRText: %v", err)
	}
	if got != "Paddle 文本" {
		t.Errorf("got %q, want Paddle 文本（GAEA_OCR_ENGINE 不应劫持远端腿）", got)
	}
	if ocrHits != 1 {
		t.Errorf("/v1/ocr 命中 %d 次, want 1", ocrHits)
	}
}

// TestGaeaOCRText_ParseLegAfterOCRModelMissing 腿内顺序：引擎只有 MinerU 模型
// 时，/v1/ocr 挑不到 OCR 模型 → 该腿报「模型列表中没有 OCR 模型」不发起调用 →
// 文档解析兜底（PaddleOCR 先于 MinerU）。默认 local-first 序下本地腿先行，杀本地
// 腿后才轮到 herdsman 两腿。
func TestGaeaOCRText_ParseLegAfterOCRModelMissing(t *testing.T) {
	clearHerdsmanOCREnv(t)
	killLocalOCRLeg(t) // 必须杀：否则本地腿先行，本机 8139 真服务会被打
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/documents/parse" {
			t.Errorf("path = %q, want /v1/documents/parse（/v1/ocr 无 OCR 模型不应被调用）", r.URL.Path)
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"model":"minerU","text":"MinerU 兜底文本","markdown":"MinerU 兜底文本"}`))
	}))
	defer srv.Close()

	setModelCenterForTest(t, herdsmanEnginesJSON(srv.URL+"/v1", "minerU"), "")

	got, err := ocrRun(t, newOCRTestImage(t))
	if err != nil {
		t.Fatalf("GaeaOCRText: %v", err)
	}
	if got != "MinerU 兜底文本" {
		t.Errorf("got %q, want MinerU 兜底文本", got)
	}
}

// TestGaeaOCRText_LocalLegHonorsGAEA_OCR_ENGINE 本地腿透传 GAEA_OCR_ENGINE 到
// docmd seam：默认 local-first 序下本地腿先行，显式未知 kind fail-closed
// （docmd 报「未知 OCR 引擎」，逐腿收集加「本地 OCR」前缀，不静默降级），
// 穿透后 herdsman 腿错误一并聚合（V5 无引擎注册表时 herdsman 腿报「引擎未启用」）。
func TestGaeaOCRText_LocalLegHonorsGAEA_OCR_ENGINE(t *testing.T) {
	clearHerdsmanOCREnv(t)
	t.Setenv("GAEA_OCR_ENGINE", "paddle") // 远端名不是本地 kind → fail-closed

	_, err := ocrRun(t, newOCRTestImage(t))
	if err == nil {
		t.Fatal("全链不可用应报错")
	}
	for _, want := range []string{"本地 OCR", "未知", "OCR 引擎", "paddle"} {
		// V5 措辞差异：docmd 报「未知本地 OCR 引擎 %q」（V4 是「未知 OCR 引擎」
		// ——docmd 侧加了限定词，断言按词拆开钉同样的 fail-closed 契约）。
		if !strings.Contains(err.Error(), want) {
			t.Errorf("错误 %q 缺少 %q（本地腿应透传 GAEA_OCR_ENGINE 且逐腿收集错误）", err.Error(), want)
		}
	}
}

// TestGaeaOCRText_LocalLegRetiredEngineFailsClosed 已退役引擎（GAEA_OCR_ENGINE=ovis，
// 旧机器残留配置）：本地腿如实报「已退役」并指路 uocr2，不静默换挡、不探活不拉起。
func TestGaeaOCRText_LocalLegRetiredEngineFailsClosed(t *testing.T) {
	clearHerdsmanOCREnv(t)
	t.Setenv("GAEA_OCR_ENGINE", "ovis")
	t.Setenv("GAEA_UOCR2_LLAMA_DIR", filepath.Join(t.TempDir(), "no-such-llama"))
	t.Setenv("GAEA_UOCR2_LLAMA_URL", "http://127.0.0.1:1")

	_, err := ocrRun(t, newOCRTestImage(t))
	if err == nil {
		t.Fatal("已退役引擎应报错")
	}
	for _, want := range []string{"本地 OCR", "退役", "uocr2"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("错误 %q 缺少 %q", err.Error(), want)
		}
	}
}

// TestGaeaOCRText_LocalLegFirstByDefault 默认腿序（2026-10-29 同图三引擎实测
// 拍板，质量优先）：本地腿（uocr2 假服务经 GAEA_UOCR2_LLAMA_URL 注入，GAEA_OCR_ENGINE
// 保持默认）先于 herdsman 两腿——本地腿命中即返回，herdsman 两端点不得被调。
func TestGaeaOCRText_LocalLegFirstByDefault(t *testing.T) {
	clearHerdsmanOCREnv(t)
	uocr2, uocr2Hits := newFakeUocr2(t, "uocr2 本地文本")
	t.Setenv("GAEA_UOCR2_LLAMA_URL", uocr2.URL) // 本地引擎注入假服务
	t.Setenv("GAEA_UOCR2_LLAMA_DIR", filepath.Join(t.TempDir(), "no-such-llama"))

	var ocrHits, parseHits int
	herd := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v1/ocr":
			ocrHits++
		case "/v1/documents/parse":
			parseHits++
		}
		http.NotFound(w, r)
	}))
	defer herd.Close()

	setModelCenterForTest(t, herdsmanEnginesJSON(herd.URL+"/v1", "paddleocr-ppocrv5-server", "minerU"), "")

	got, err := ocrRun(t, newOCRTestImage(t))
	if err != nil {
		t.Fatalf("GaeaOCRText: %v", err)
	}
	if got != "uocr2 本地文本" {
		t.Errorf("got %q, want uocr2 本地文本", got)
	}
	if atomic.LoadInt32(uocr2Hits) != 1 {
		t.Errorf("uocr2 假服务命中 %d 次, want 1", atomic.LoadInt32(uocr2Hits))
	}
	if ocrHits != 0 || parseHits != 0 {
		t.Errorf("本地腿先行命中后 herdsman 不得被调（ocr=%d parse=%d）", ocrHits, parseHits)
	}
}

// TestGaeaOCRText_HerdsmanFirstOptIn GAEA_OCR_LEG_ORDER=herdsman-first 保旧序：
// 即使本地 uocr2 可用（假服务活着），herdsman /v1/ocr 先行命中，本地腿不得被调
// ——开关真实移动腿序，而非仅改文档。
func TestGaeaOCRText_HerdsmanFirstOptIn(t *testing.T) {
	clearHerdsmanOCREnv(t)
	t.Setenv("GAEA_OCR_LEG_ORDER", "herdsman-first")
	uocr2, uocr2Hits := newFakeUocr2(t, "uocr2 本地文本")
	t.Setenv("GAEA_UOCR2_LLAMA_URL", uocr2.URL)
	t.Setenv("GAEA_UOCR2_LLAMA_DIR", filepath.Join(t.TempDir(), "no-such-llama"))

	var ocrHits int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/ocr" {
			http.NotFound(w, r)
			return
		}
		ocrHits++
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"text":"Paddle 文本"}`))
	}))
	defer srv.Close()

	setModelCenterForTest(t, herdsmanEnginesJSON(srv.URL+"/v1", "paddleocr-ppocrv5-server"), "")

	got, err := ocrRun(t, newOCRTestImage(t))
	if err != nil {
		t.Fatalf("GaeaOCRText: %v", err)
	}
	if got != "Paddle 文本" {
		t.Errorf("got %q, want Paddle 文本", got)
	}
	if ocrHits != 1 {
		t.Errorf("/v1/ocr 命中 %d 次, want 1", ocrHits)
	}
	if atomic.LoadInt32(uocr2Hits) != 0 {
		t.Errorf("herdsman-first 序下本地腿不得被调（uocr2 命中 %d 次）", atomic.LoadInt32(uocr2Hits))
	}
}

// TestGaeaOCRText_LegOrderFailClosed 未知 GAEA_OCR_LEG_ORDER fail-closed：
// 立即报错且不打任何腿（herdsman 假服务零命中）。
func TestGaeaOCRText_LegOrderFailClosed(t *testing.T) {
	clearHerdsmanOCREnv(t)
	t.Setenv("GAEA_OCR_LEG_ORDER", "bogus-order")

	var ocrHits int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/v1/ocr" {
			ocrHits++
		}
		http.NotFound(w, r)
	}))
	defer srv.Close()

	setModelCenterForTest(t, herdsmanEnginesJSON(srv.URL+"/v1", "paddleocr-ppocrv5-server"), "")

	_, err := ocrRun(t, newOCRTestImage(t))
	if err == nil {
		t.Fatal("未知腿序值应 fail-closed 报错")
	}
	for _, want := range []string{"GAEA_OCR_LEG_ORDER", "bogus-order"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("错误 %q 缺少 %q", err.Error(), want)
		}
	}
	if ocrHits != 0 {
		t.Errorf("fail-closed 前不得打任何腿（/v1/ocr 命中 %d 次）", ocrHits)
	}
}

// ── V4 gaea_ocr_test.go：herdsman /v1/ocr 兜底腿 ─────────────────────────

func TestGaeaOCRText_UsesHerdsmanPaddleOCR(t *testing.T) {
	clearHerdsmanOCREnv(t)
	killLocalOCRLeg(t) // 默认 local-first 序：杀本地腿后 herdsman /v1/ocr 兜底命中
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/ocr" {
			t.Errorf("path = %q, want /v1/ocr", r.URL.Path)
		}
		var req map[string]any
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Errorf("decode request: %v", err)
		}
		if req["model"] != "paddleocr-ppocrv5-server" {
			t.Errorf("model = %v", req["model"])
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"text":"Herdsman OCR 文本"}`))
	}))
	defer srv.Close()

	img := newOCRTestImage(t)
	setModelCenterForTest(t, herdsmanEnginesJSON(srv.URL+"/v1", "paddleocr-ppocrv5-server"), "")

	got, err := ocrRun(t, img)
	if err != nil {
		t.Fatalf("GaeaOCRText: %v", err)
	}
	if got != "Herdsman OCR 文本" {
		t.Errorf("got %q", got)
	}
}

// ── V4 gaea_ocr_live_test.go：实弹验收（沿用 V4 skip 守卫，不算缺口）──────

// TestGaeaOCRText_LiveLocalFirst 腿序实弹验收（默认跳过）：GAEA_OCR_LEG_ORDER
// 未设置时本地链先行，真打常驻 uocr2 服务（8139）识别真实图片。跑法：
//
//	GAEA_OCR_LIVE_IMAGE=<图片路径> go test ./internal/officetools -run TestGaeaOCRText_LiveLocalFirst -count=1
//
// 不设 GAEA_OCR_LIVE_IMAGE 即跳过；断言锚点词来自福建价格表（2026-10-29 三引擎
// 对比基准素材），预期 uocr2 返回 23 行价格表全表（CPU 约 60~90s）。
func TestGaeaOCRText_LiveLocalFirst(t *testing.T) {
	img := os.Getenv("GAEA_OCR_LIVE_IMAGE")
	if img == "" {
		t.Skip("设 GAEA_OCR_LIVE_IMAGE=<图片路径> 跑实弹（真 uocr2 服务，CPU 约分钟级）")
	}
	if os.Getenv("GAEA_OCR_LEG_ORDER") != "" {
		t.Skip("实弹验收只针对默认腿序（GAEA_OCR_LEG_ORDER 未设置）")
	}
	clearHerdsmanOCREnv(t) // herdsman 腿仅作兜底（模型中心配置缺席=如实不可用）

	got, err := ocrRun(t, img)
	if err != nil {
		t.Fatalf("GaeaOCRText 实弹: %v", err)
	}
	for _, want := range []string{"水温", "流量", "总氰化物", "点、次"} {
		if !strings.Contains(got, want) {
			t.Errorf("识别结果缺少锚点词 %q（腿序/清洗异常）", want)
		}
	}
	if strings.Contains(got, "<BLOCK>") || strings.Contains(got, "<FORK>") {
		t.Errorf("识别结果泄漏结构标记（清洗器未生效）")
	}
	t.Logf("实弹识别 %d 字符", len(got))
}

// TestJoinOcrFallbackNote（fbmy8k8yvj-0 噪音半句回归）：0 条回空串；非 0 点
// 名条数与「从略」。
func TestJoinOcrFallbackNote(t *testing.T) {
	if got := joinOcrFallbackNote(0); got != "" {
		t.Errorf("0 条应回空串, got %q", got)
	}
	got := joinOcrFallbackNote(2)
	for _, want := range []string{"herdsman 兜底腿 2 条", "从略"} {
		if !strings.Contains(got, want) {
			t.Errorf("应含 %q, got %q", want, got)
		}
	}
}
