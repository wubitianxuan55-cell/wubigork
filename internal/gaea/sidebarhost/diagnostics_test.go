package sidebarhost

import (
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"testing"
	"testing/fstest"
)

// 闸门快照要把每条到宿主的请求的信任信号原值记下来：装机自检靠它证明浏览器的
// Sec-Fetch-Site 到了宿主（沙箱 iframe 的响应在页面里读不到状态码）。
func TestDiagnosticsRecordsSignals(t *testing.T) {
	h := newTestHost(t, stubGit)
	// ① 没有 Fetch Metadata、带同源 Origin：走回退放行。
	do(t, h, http.MethodGet, "/sidebar/bundle/nope.js", "", map[string]string{"Sec-Fetch-Site": "", "Origin": "http://wails.localhost"})
	// ② 沙箱文档的 POST：cross-site，被拒。
	do(t, h, http.MethodPost, "/sidebar/api/session.cwd", `{"sessionId":"s"}`, map[string]string{"Sec-Fetch-Site": "cross-site", "Origin": "null"})
	// ③ 壳页面自己的 POST：放行。
	do(t, h, http.MethodPost, "/sidebar/api/session.cwd", `{"sessionId":"s"}`, nil)

	snapshot := h.Diagnostics()
	if snapshot.Allowed != 2 || snapshot.Refused != 1 {
		t.Fatalf("计数 = 放行 %d 拒绝 %d", snapshot.Allowed, snapshot.Refused)
	}
	if last := snapshot.LastAllowed; last == nil || last.SecFetchSite != "same-origin" || last.Method != http.MethodPost || last.Path != "/sidebar/api/session.cwd" {
		t.Errorf("LastAllowed = %+v", last)
	}
	if last := snapshot.LastRefused; last == nil || last.SecFetchSite != "cross-site" || last.Origin != "null" {
		t.Errorf("LastRefused = %+v", last)
	}
	// 返回的是副本：改它不污染宿主里的记录。
	snapshot.LastAllowed.Method = "PATCH"
	if again := h.Diagnostics(); again.LastAllowed.Method != http.MethodPost {
		t.Errorf("快照不是副本：%s", again.LastAllowed.Method)
	}
}

func TestBundleDigestsMatchesAssets(t *testing.T) {
	files := fstest.MapFS{}
	for name := range chunkNames {
		files["dist/vendor/dsh-better-sidebar/lib/client-"+name+".js"] = &fstest.MapFile{Data: []byte("chunk " + name)}
	}
	digests, err := BundleDigests(files)
	if err != nil {
		t.Fatalf("BundleDigests: %v", err)
	}
	if len(digests) != len(chunkNames) {
		t.Fatalf("懒块数 = %d，要 %d", len(digests), len(chunkNames))
	}
	sum := sha256.Sum256([]byte("chunk editor"))
	if got := digests["editor"]; got.Size != int64(len("chunk editor")) || got.SHA256 != hex.EncodeToString(sum[:]) {
		t.Errorf("editor 摘要 = %+v", got)
	}
	if _, err := BundleDigests(fstest.MapFS{}); err == nil {
		t.Error("资产根里没有懒块时应报错")
	}
}
