package app

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// 真壳主题快照的回执口：页面 POST 回来的快照按 id 落到对应的那次自检上；形状不对的
// 回执拒收，别让一次坏回执把等着的 GET 放行成「ok 但没内容」。
func TestThemeProbeReport(t *testing.T) {
	mux := http.NewServeMux()
	addThemeProbe(mux, nil) // 只走到回执口，不触发发事件的 GET

	post := func(body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/theme-probe/report", strings.NewReader(body))
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}
	waitDone := func(run *themeProbeRun) bool {
		select {
		case <-run.done:
			return true
		case <-time.After(2 * time.Second):
			return false
		}
	}

	run := &themeProbeRun{done: make(chan struct{})}
	themeProbesOpen("probe-a", run)
	defer themeProbesClose("probe-a")

	if rec := post(`{"id":"probe-a","snapshot":{"bridged":{"colorText":"#f1f3eb"}}}`); rec.Code != http.StatusNoContent {
		t.Fatalf("合法回执应 204，得 %d：%s", rec.Code, rec.Body.String())
	}
	if !waitDone(run) {
		t.Fatal("合法回执落地后应放行等待中的 GET")
	}
	var got map[string]interface{}
	if err := json.Unmarshal(run.snapshot, &got); err != nil {
		t.Fatalf("快照没原样保存：%v", err)
	}
	if bridged, ok := got["bridged"].(map[string]interface{}); !ok || bridged["colorText"] != "#f1f3eb" {
		t.Fatalf("快照内容走样：%s", run.snapshot)
	}

	// id 对不上的回执：收下但不惊动任何在等的自检
	other := &themeProbeRun{done: make(chan struct{})}
	themeProbesOpen("probe-b", other)
	defer themeProbesClose("probe-b")
	if rec := post(`{"id":"probe-missing","snapshot":{"x":1}}`); rec.Code != http.StatusNoContent {
		t.Fatalf("陌生 id 的回执应 204（忽略），得 %d", rec.Code)
	}
	if waitDone(other) {
		t.Fatal("陌生 id 的回执不该放行别的自检")
	}

	for name, body := range map[string]string{
		"不是 JSON":  `not-json`,
		"缺 id":     `{"snapshot":{"x":1}}`,
		"缺快照":      `{"id":"probe-b"}`,
		"快照是 null": `{"id":"probe-b","snapshot":null}`,
	} {
		if rec := post(body); rec.Code != http.StatusBadRequest {
			t.Errorf("%s的回执应 400，得 %d", name, rec.Code)
		}
	}
	if waitDone(other) {
		t.Fatal("被拒收的回执不该放行自检")
	}

	req := httptest.NewRequest(http.MethodGet, "/theme-probe/report", nil)
	getRec := httptest.NewRecorder()
	mux.ServeHTTP(getRec, req)
	if getRec.Code != http.StatusMethodNotAllowed {
		t.Errorf("回执口只收 POST，GET 得 %d", getRec.Code)
	}
}
