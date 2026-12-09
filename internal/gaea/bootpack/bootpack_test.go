package bootpack

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// 极简媒体样本：够过 http.DetectContentType 的嗅探即可。
var (
	fakeMP4  = append([]byte{0x00, 0x00, 0x00, 0x18, 'f', 't', 'y', 'p', 'm', 'p', '4', '2'}, bytes.Repeat([]byte{0x00}, 64)...)
	fakeWEBM = append([]byte{0x1A, 0x45, 0xDF, 0xA3}, bytes.Repeat([]byte{0x00}, 64)...)
	fakeWAV  = append([]byte("RIFF\x24\x00\x00\x00WAVEfmt \x10\x00\x00\x00"), bytes.Repeat([]byte{0x00}, 64)...)
	fakePNG  = append([]byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'}, bytes.Repeat([]byte{0x00}, 64)...)
	fakeJPG  = append([]byte{0xFF, 0xD8, 0xFF, 0xE0}, bytes.Repeat([]byte{0x00}, 64)...)
)

func writeTemp(t *testing.T, dir, name string, data []byte) string {
	t.Helper()
	p := filepath.Join(dir, name)
	if err := os.WriteFile(p, data, 0o644); err != nil {
		t.Fatal(err)
	}
	return p
}

// newTestStore 建一个带内存激活态的存储（logger 传 nil → slog.Default）。
func newTestStore(t *testing.T) (*Store, *string) {
	t.Helper()
	active := new(string)
	s := NewStore(
		filepath.Join(t.TempDir(), "boot-packs"),
		nil,
		func() string { return *active },
		func(id string) error { *active = id; return nil },
	)
	return s, active
}

func TestListBuiltinFirst(t *testing.T) {
	s, _ := newTestStore(t)
	metas := s.List()
	if len(metas) != 1 {
		t.Fatalf("空库应只有内置包，got %d", len(metas))
	}
	if metas[0].ID != BuiltinID || !metas[0].Builtin || !metas[0].Active {
		t.Fatalf("内置包元数据不对: %+v", metas[0])
	}
	for slot := range builtinFiles {
		if !metas[0].Slots[slot] {
			t.Fatalf("内置包槽位 %s 应在场", slot)
		}
	}
}

func TestImportHappyAndManifest(t *testing.T) {
	s, active := newTestStore(t)
	src := t.TempDir()
	meta, err := s.Import("我的动画",
		writeTemp(t, src, "a.mp4", fakeMP4),
		writeTemp(t, src, "b.wav", fakeWAV),
		writeTemp(t, src, "c.jpg", fakeJPG),
		"")
	if err != nil {
		t.Fatal(err)
	}
	if !meta.Slots["video"] || !meta.Slots["score"] || !meta.Slots["poster"] || meta.Slots["mark"] {
		t.Fatalf("槽位探测不对: %+v", meta.Slots)
	}
	if _, err := os.Stat(filepath.Join(s.root, meta.ID, "pack.json")); err != nil {
		t.Fatalf("pack.json 未落盘: %v", err)
	}

	// 未激活：manifest 走内置。
	m := s.Manifest()
	if m.Video != "/boot/video.mp4" || m.Score != "/boot/score.wav" || m.Poster != "/boot/poster.jpg" || m.Mark != "/boot/mark.png" {
		t.Fatalf("内置 manifest URL 不对: %+v", m)
	}
	if m.VoiceAt == nil || *m.VoiceAt != BuiltinVoiceAt {
		t.Fatalf("内置 voiceAt 应为 %.1f: %+v", BuiltinVoiceAt, m.VoiceAt)
	}

	// 激活：视频/海报换新包，音轨缺槽回落内置，voiceAt 变 nil。
	if err := s.SetActive(meta.ID); err != nil {
		t.Fatal(err)
	}
	if *active != meta.ID {
		t.Fatalf("激活回调未生效: %q", *active)
	}
	m = s.Manifest()
	if m.Video != "/boot/video.mp4" || m.Poster != "/boot/poster.jpg" {
		t.Fatalf("激活包 manifest URL 不对: %+v", m)
	}
	if m.Score != "/boot/score.wav" {
		t.Fatalf("音轨缺槽应回落内置: %+v", m)
	}
	if m.VoiceAt != nil {
		t.Fatalf("用户包 voiceAt 应为 nil: %+v", *m.VoiceAt)
	}
}

func TestImportValidationMatrix(t *testing.T) {
	s, _ := newTestStore(t)
	src := t.TempDir()
	video := writeTemp(t, src, "a.mp4", fakeMP4)

	if _, err := s.Import("", "", "", "", ""); err == nil {
		t.Fatal("缺视频应报错")
	}
	if _, err := s.Import("x", writeTemp(t, src, "a.txt", []byte("nope")), "", "", ""); err == nil {
		t.Fatal("视频扩展名白名单应拦下 .txt")
	}
	if _, err := s.Import("x", writeTemp(t, src, "fake.mp4", []byte("not a video at all")), "", "", ""); err == nil {
		t.Fatal("视频嗅探应拦下伪装文件")
	}
	if _, err := s.Import("x", video, writeTemp(t, src, "c.png", fakePNG), "", ""); err == nil {
		t.Fatal("音轨槽应拦下 .png")
	}
	// 体积上限：score 槽 50MB，写一个稀疏 51MB 文件。
	big := filepath.Join(src, "big.wav")
	f, err := os.Create(big)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.Seek(50<<20+1, 0); err != nil {
		t.Fatal(err)
	}
	if _, err := f.Write([]byte{0}); err != nil {
		t.Fatal(err)
	}
	f.Close()
	if _, err := s.Import("x", video, big, "", ""); err == nil {
		t.Fatal("音轨超限应报错")
	}
}

func TestSetActiveAndSelfHeal(t *testing.T) {
	s, active := newTestStore(t)
	src := t.TempDir()
	meta, err := s.Import("包A", writeTemp(t, src, "a.mp4", fakeMP4), "", "", "")
	if err != nil {
		t.Fatal(err)
	}
	if err := s.SetActive("pack-nope"); err == nil {
		t.Fatal("激活不存在的包应报错")
	}
	if err := s.SetActive(BuiltinID); err != nil || *active != "" {
		t.Fatalf("切回内置应清空配置: %v %q", err, *active)
	}
	if err := s.SetActive(meta.ID); err != nil || *active != meta.ID {
		t.Fatalf("激活失败: %v %q", err, *active)
	}
	// 激活包目录丢失 → 自愈清空。
	if err := os.RemoveAll(filepath.Join(s.root, meta.ID)); err != nil {
		t.Fatal(err)
	}
	if got := s.ActiveID(); got != "" {
		t.Fatalf("丢失包应自愈为 builtin，got %q", got)
	}
	if *active != "" {
		t.Fatalf("自愈应把配置清空，got %q", *active)
	}
}

func TestDeleteGuards(t *testing.T) {
	s, _ := newTestStore(t)
	src := t.TempDir()
	meta, _ := s.Import("包B", writeTemp(t, src, "a.mp4", fakeMP4), "", "", "")
	if err := s.Delete(BuiltinID); err == nil {
		t.Fatal("内置包应拒删")
	}
	if err := s.SetActive(meta.ID); err != nil {
		t.Fatal(err)
	}
	if err := s.Delete(meta.ID); err == nil {
		t.Fatal("激活包应拒删")
	}
	if err := s.SetActive(BuiltinID); err != nil {
		t.Fatal(err)
	}
	if err := s.Delete(meta.ID); err != nil {
		t.Fatalf("非激活用户包应可删: %v", err)
	}
	if _, err := os.Stat(filepath.Join(s.root, meta.ID)); !os.IsNotExist(err) {
		t.Fatal("包目录应已删除")
	}
}

func newTestHandler(t *testing.T) (*Handler, *Store, *string) {
	t.Helper()
	s, active := newTestStore(t)
	return NewHandler(s, nil), s, active
}

func trustedGet(target string) *http.Request {
	r := httptest.NewRequest(http.MethodGet, target, nil)
	r.Host = "wails.localhost"
	r.Header.Set("Referer", "http://wails.localhost/")
	return r
}

func trustedPost(target string) *http.Request {
	r := httptest.NewRequest(http.MethodPost, target, nil)
	r.Host = "wails.localhost"
	r.Header.Set("Referer", "http://wails.localhost/")
	return r
}

func TestServeBuiltinAndTrustGate(t *testing.T) {
	h, _, _ := newTestHandler(t)

	// 无任何来源信号 → 拒绝。
	r := httptest.NewRequest(http.MethodGet, "/boot/video.mp4", nil)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("无信号请求应 403，got %d", w.Code)
	}

	// 同源 Referer → 内置视频。
	w = httptest.NewRecorder()
	h.ServeHTTP(w, trustedGet("/boot/video.mp4"))
	if w.Code != http.StatusOK {
		t.Fatalf("内置视频应 200，got %d: %s", w.Code, w.Body.String())
	}
	if ct := w.Header().Get("Content-Type"); ct != "video/mp4" {
		t.Fatalf("Content-Type 应为 video/mp4，got %q", ct)
	}
	if w.Header().Get("Accept-Ranges") != "bytes" {
		t.Fatal("应声明 Accept-Ranges")
	}
	// 内置是真资产（星谷成片），只验 mp4 魔数（偏移 4 的 ftyp box）。
	if len(w.Body.Bytes()) < 8 || string(w.Body.Bytes()[4:8]) != "ftyp" {
		t.Fatal("内容与 mp4 不符")
	}

	// 非法方法。
	w = httptest.NewRecorder()
	h.ServeHTTP(w, trustedPost("/boot/manifest.json"))
	if w.Code != http.StatusMethodNotAllowed {
		t.Fatalf("POST 应 405，got %d", w.Code)
	}

	// 裸槽名与未知文件。
	w = httptest.NewRecorder()
	h.ServeHTTP(w, trustedGet("/boot/poster"))
	if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "image/jpeg" {
		t.Fatalf("裸槽名 poster 应命中内置 jpg，got %d %q", w.Code, w.Header().Get("Content-Type"))
	}
	w = httptest.NewRecorder()
	h.ServeHTTP(w, trustedGet("/boot/not-a-slot.mp4"))
	if w.Code != http.StatusNotFound {
		t.Fatalf("未知文件应 404，got %d", w.Code)
	}
}

func TestServeActivePackOverrideAndFallback(t *testing.T) {
	h, s, _ := newTestHandler(t)
	src := t.TempDir()
	meta, err := s.Import("换装包",
		writeTemp(t, src, "a.webm", fakeWEBM),
		"",
		"",
		writeTemp(t, src, "d.png", fakePNG),
	)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.SetActive(meta.ID); err != nil {
		t.Fatal(err)
	}

	// 活跃包视频是 webm：canonical URL 变为 /boot/video.webm。
	if m := s.Manifest(); m.Video != "/boot/video.webm" {
		t.Fatalf("manifest 视频应为 webm: %+v", m)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, trustedGet("/boot/video.webm"))
	if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "video/webm" {
		t.Fatalf("活跃包 webm 应 200 video/webm，got %d %q", w.Code, w.Header().Get("Content-Type"))
	}

	// 裸槽名命中活跃包；音轨缺槽回落内置 wav。
	w = httptest.NewRecorder()
	h.ServeHTTP(w, trustedGet("/boot/video"))
	if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "video/webm" {
		t.Fatalf("裸槽名应命中活跃包，got %d %q", w.Code, w.Header().Get("Content-Type"))
	}
	w = httptest.NewRecorder()
	h.ServeHTTP(w, trustedGet("/boot/score.wav"))
	// Go 嗅探把 RIFF/WAVE 报成 audio/wave。
	if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "audio/wave" {
		t.Fatalf("音轨应回落内置 wav: %d %q", w.Code, w.Header().Get("Content-Type"))
	}

	// per-pack 路由：活跃包也能按 id 直取（设置页缩略图）；缺槽 404。
	// 本包导入的是 mark 槽 png（第 5 参），poster 槽为空。
	w = httptest.NewRecorder()
	h.ServeHTTP(w, trustedGet("/boot/pack/"+meta.ID+"/mark.png"))
	if w.Code != http.StatusOK {
		t.Fatalf("per-pack 标应 200，got %d", w.Code)
	}
	w = httptest.NewRecorder()
	h.ServeHTTP(w, trustedGet("/boot/pack/"+meta.ID+"/poster.jpg"))
	if w.Code != http.StatusNotFound {
		t.Fatalf("per-pack 缺槽应 404，got %d", w.Code)
	}
	w = httptest.NewRecorder()
	h.ServeHTTP(w, trustedGet("/boot/pack/"+meta.ID+"/score.wav"))
	if w.Code != http.StatusNotFound {
		t.Fatalf("per-pack 缺槽应 404，got %d", w.Code)
	}

	// 内置包也可以按 per-pack 直取。
	w = httptest.NewRecorder()
	h.ServeHTTP(w, trustedGet("/boot/pack/builtin/mark.png"))
	if w.Code != http.StatusOK {
		t.Fatalf("builtin per-pack 应 200，got %d", w.Code)
	}
}

func TestServeRangeRequest(t *testing.T) {
	h, _, _ := newTestHandler(t)
	r := trustedGet("/boot/score.wav")
	r.Header.Set("Range", "bytes=0-3")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != http.StatusPartialContent {
		t.Fatalf("Range 应 206，got %d", w.Code)
	}
	if cr := w.Header().Get("Content-Range"); !strings.HasPrefix(cr, "bytes 0-3/") {
		t.Fatalf("Content-Range 不对: %q", cr)
	}
	if !bytes.Equal(w.Body.Bytes(), fakeWAV[:4]) {
		t.Fatalf("Range 窗口内容不对: %v", w.Body.Bytes()[:4])
	}
}

func TestManifestRoute(t *testing.T) {
	h, _, _ := newTestHandler(t)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, trustedGet("/boot/manifest.json"))
	if w.Code != http.StatusOK {
		t.Fatalf("manifest 应 200，got %d", w.Code)
	}
	var m Manifest
	if err := json.Unmarshal(w.Body.Bytes(), &m); err != nil {
		t.Fatal(err)
	}
	if m.Video != "/boot/video.mp4" || m.VoiceAt == nil || *m.VoiceAt != BuiltinVoiceAt {
		t.Fatalf("内置 manifest 不对: %+v", m)
	}
}
