package sidebarhost

import (
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
)

func setupWorkspace(t *testing.T) (*Host, string) {
	t.Helper()
	root := t.TempDir()
	writeFile(t, filepath.Join(root, "a.txt"), "0123456789")
	writeFile(t, filepath.Join(root, "crlf.txt"), "a\r\nb\r\n")
	writeFile(t, filepath.Join(root, "sub", "c.txt"), "c")
	h := newTestHost(t, stubGit)
	h.SetSessionRoot("s", root)
	return h, root
}

func value(t *testing.T, r reply) map[string]any {
	t.Helper()
	if r.status != http.StatusOK {
		t.Fatalf("status %d: %s", r.status, r.raw)
	}
	value, _ := r.body["value"].(map[string]any)
	if value == nil {
		t.Fatalf("want a value object, got %s", r.raw)
	}
	return value
}

func TestReadTextBinaryTooLargeAndPaging(t *testing.T) {
	h, root := setupWorkspace(t)

	got := value(t, call(t, h, "fs.read", map[string]any{"sessionId": "s", "path": "a.txt"}))
	info, _ := os.Stat(filepath.Join(root, "a.txt"))
	if got["kind"] != "text" || got["content"] != "0123456789" || got["size"] != float64(10) || got["mtimeMs"] != float64(mtimeMsOf(info)) {
		t.Errorf("fs.read = %v", got)
	}
	if r := call(t, h, "fs.read", map[string]any{"sessionId": "s", "path": "sub"}); r.status != http.StatusBadRequest || code(t, r) != "fs-directory" {
		t.Errorf("读目录应回 fs-directory，得 %d %s", r.status, r.raw)
	}
	if r := call(t, h, "fs.read", map[string]any{"sessionId": "s", "path": "missing.txt"}); code(t, r) != "fs-error" || !strings.Contains(string(r.raw), "File not found") {
		t.Errorf("读缺失文件 = %d %s", r.status, r.raw)
	}

	// 超过可编辑上限：只读分页预览，带嗅探头。
	big := make([]byte, maxEditableBytes+1)
	for i := range big {
		big[i] = 'a'
	}
	if err := os.WriteFile(filepath.Join(root, "big.bin"), big, 0o644); err != nil {
		t.Fatal(err)
	}
	if got := value(t, call(t, h, "fs.read", map[string]any{"sessionId": "s", "path": "big.bin"})); got["kind"] != "too-large" || got["reason"] != "size" || got["head"] == "" {
		t.Errorf("too-large = %v", got)
	}
	// 没超字节上限，但一行超长：reason line。
	writeFile(t, filepath.Join(root, "minified.js"), strings.Repeat("x", maxEditableLineChars))
	if got := value(t, call(t, h, "fs.read", map[string]any{"sessionId": "s", "path": "minified.js"})); got["kind"] != "too-large" || got["reason"] != "line" {
		t.Errorf("overlong line = %v", got)
	}
	// 二进制：含 NUL 的不是文本。
	if err := os.WriteFile(filepath.Join(root, "blob.bin"), []byte{1, 0, 2, 0}, 0o644); err != nil {
		t.Fatal(err)
	}
	if got := value(t, call(t, h, "fs.read", map[string]any{"sessionId": "s", "path": "blob.bin"})); got["kind"] != "binary" {
		t.Errorf("binary = %v", got)
	}

	// 分页：每页裁到整行，最后一页报 eof。
	var sb strings.Builder
	for i := 0; i < 24000; i++ {
		sb.WriteString("line of text number ")
		sb.WriteString(strings.Repeat("0", 6-len(itoaTest(i))))
		sb.WriteString(itoaTest(i))
		sb.WriteString("\n")
	}
	writeFile(t, filepath.Join(root, "log.txt"), sb.String())
	first := value(t, call(t, h, "fs.readPage", map[string]any{"sessionId": "s", "path": "log.txt"}))
	text := first["text"].(string)
	if !strings.HasSuffix(text, "\n") || first["eof"].(bool) || first["nextOffset"].(float64) <= 0 || first["nextOffset"].(float64) > pageBytes || int64(len(text)) != int64(first["nextOffset"].(float64)) {
		t.Errorf("first page = eof %v next %v len %d", first["eof"], first["nextOffset"], len(text))
	}
	var full strings.Builder
	full.WriteString(text)
	offset, pages := first["nextOffset"], 1
	for {
		page := value(t, call(t, h, "fs.readPage", map[string]any{"sessionId": "s", "path": "log.txt", "offset": offset}))
		if page["offset"] != offset {
			t.Fatalf("页偏移不对：%v != %v", page["offset"], offset)
		}
		full.WriteString(page["text"].(string))
		pages++
		if page["eof"].(bool) {
			break
		}
		offset = page["nextOffset"]
		if pages > 20 {
			t.Fatal("分页不收敛")
		}
	}
	if full.String() != sb.String() || pages < 4 {
		t.Errorf("各页拼起来应等于全文（%d vs %d，%d 页）", full.Len(), sb.Len(), pages)
	}
}

func itoaTest(value int) string {
	if value == 0 {
		return "0"
	}
	var digits []byte
	for value > 0 {
		digits = append([]byte{byte('0' + value%10)}, digits...)
		value /= 10
	}
	return string(digits)
}

func TestWriteUploadAndMutations(t *testing.T) {
	h, root := setupWorkspace(t)

	// 保存：父目录按需建，回新基线。
	w := do(t, h, http.MethodPost, "/sidebar/write?sessionId=s&path="+escape("new/dir/w.txt"), "hello\n", nil)
	written, _ := w.body["value"].(map[string]any)
	if w.status != http.StatusOK || written["ok"] != true || written["mtimeMs"] == nil {
		t.Fatalf("write = %d %s", w.status, w.raw)
	}
	firstMtime := written["mtimeMs"]
	if raw, _ := os.ReadFile(filepath.Join(root, "new", "dir", "w.txt")); string(raw) != "hello\n" {
		t.Errorf("written = %q", raw)
	}
	// CRLF 文件保存后仍是 CRLF。
	read := value(t, call(t, h, "fs.read", map[string]any{"sessionId": "s", "path": "crlf.txt"}))
	w = do(t, h, http.MethodPost, "/sidebar/write?sessionId=s&path=crlf.txt&expectedMtimeMs="+itoaTest(int(read["mtimeMs"].(float64))), "x\ny\n", nil)
	if w.status != http.StatusOK || w.body["value"].(map[string]any)["mtimeMs"] == nil {
		t.Fatalf("write crlf = %d %s", w.status, w.raw)
	}
	if raw, _ := os.ReadFile(filepath.Join(root, "crlf.txt")); string(raw) != "x\r\ny\r\n" {
		t.Errorf("crlf round trip = %q", raw)
	}
	// 过期基线：拒绝，不覆盖。
	stale := do(t, h, http.MethodPost, "/sidebar/write?sessionId=s&path=crlf.txt&expectedMtimeMs=1", "nope", nil)
	if stale.status != http.StatusConflict || code(t, stale) != "fs-conflict" {
		t.Errorf("stale write = %d %s", stale.status, stale.raw)
	}
	if raw, _ := os.ReadFile(filepath.Join(root, "crlf.txt")); string(raw) != "x\r\ny\r\n" {
		t.Errorf("stale write 改了文件：%q", raw)
	}
	// 基线之后文件没了：同样拒绝（不替用户重建）。
	if err := os.Remove(filepath.Join(root, "new", "dir", "w.txt")); err != nil {
		t.Fatal(err)
	}
	gone := do(t, h, http.MethodPost, "/sidebar/write?sessionId=s&path="+escape("new/dir/w.txt")+"&expectedMtimeMs="+itoaTest(int(firstMtime.(float64))), "zombie", nil)
	if gone.status != http.StatusConflict {
		t.Errorf("write to a vanished file = %d %s", gone.status, gone.raw)
	}

	// 上传：原始字节流进 dir/relativePath。
	u := do(t, h, http.MethodPost, "/sidebar/upload?sessionId=s&dir=sub&relativePath=d/e.bin", "bytes", nil)
	if u.status != http.StatusOK {
		t.Fatalf("upload = %d %s", u.status, u.raw)
	}
	if up := u.body["value"].(map[string]any); up["size"] != float64(5) {
		t.Errorf("upload value = %v", up)
	}
	if raw, _ := os.ReadFile(filepath.Join(root, "sub", "d", "e.bin")); string(raw) != "bytes" {
		t.Errorf("uploaded = %q", raw)
	}
	if r := do(t, h, http.MethodPost, "/sidebar/upload?sessionId=s&dir=sub&relativePath="+escape("../x.bin"), "x", nil); r.status != http.StatusBadRequest {
		t.Errorf("越界 relativePath 应 400，得 %d", r.status)
	}

	// 改名 / 新建目录 / 新建文件 / 删除。
	renamed := value(t, call(t, h, "fs.rename", map[string]any{"sessionId": "s", "path": filepath.Join(root, "a.txt"), "name": "b.txt"}))
	if renamed["path"] != filepath.Join(root, "b.txt") {
		t.Errorf("rename = %v", renamed)
	}
	if r := call(t, h, "fs.rename", map[string]any{"sessionId": "s", "path": filepath.Join(root, "b.txt"), "name": "sub"}); r.status != http.StatusConflict {
		t.Errorf("改名到已存在的名字应 409，得 %d", r.status)
	}
	if r := call(t, h, "fs.rename", map[string]any{"sessionId": "s", "path": filepath.Join(root, "b.txt"), "name": "a/b"}); code(t, r) != "bad-request" {
		t.Errorf("多段名字应 bad-request，得 %s", r.raw)
	}
	if r := call(t, h, "fs.rename", map[string]any{"sessionId": "s", "path": root, "name": "x"}); code(t, r) != "fs-error" || !strings.Contains(string(r.raw), "workspace root") {
		t.Errorf("根目录不可改名：%s", r.raw)
	}
	call(t, h, "fs.mkdir", map[string]any{"sessionId": "s", "path": root, "name": "nd"})
	if r := call(t, h, "fs.mkdir", map[string]any{"sessionId": "s", "path": root, "name": "nd"}); r.status != http.StatusConflict {
		t.Errorf("重复 mkdir 应 409，得 %d", r.status)
	}
	if r := call(t, h, "fs.createFile", map[string]any{"sessionId": "s", "path": filepath.Join(root, "nd"), "name": "con.txt"}); code(t, r) != "bad-request" {
		t.Errorf("保留设备名应 bad-request，得 %s", r.raw)
	}
	call(t, h, "fs.createFile", map[string]any{"sessionId": "s", "path": filepath.Join(root, "nd"), "name": "ok.txt"})
	if info, err := os.Stat(filepath.Join(root, "nd", "ok.txt")); err != nil || info.Size() != 0 {
		t.Errorf("createFile 落盘不对：%v", err)
	}
	// 写入后列表缓存失效：新文件立刻出现在树里。
	found := false
	for _, entry := range entries(t, call(t, h, "fs.tree", map[string]any{"sessionId": "s", "path": filepath.Join(root, "nd")})) {
		if entry["name"] == "ok.txt" {
			found = true
		}
	}
	if !found {
		t.Errorf("新建文件没出现在 fs.tree 里（缓存没失效）")
	}
	call(t, h, "fs.remove", map[string]any{"sessionId": "s", "path": filepath.Join(root, "nd", "ok.txt")})
	if _, err := os.Stat(filepath.Join(root, "nd", "ok.txt")); !os.IsNotExist(err) {
		t.Errorf("remove 没删掉文件")
	}
	if r := call(t, h, "fs.remove", map[string]any{"sessionId": "s", "path": root}); code(t, r) != "fs-error" || !strings.Contains(string(r.raw), "workspace root") {
		t.Errorf("根目录不可删除：%s", r.raw)
	}
	if _, err := os.Stat(filepath.Join(root)); err != nil {
		t.Errorf("根目录被删了：%v", err)
	}
}

// htmlPath 是上游 encodeHtmlUrl 的路径部分：按分隔符切开逐段编码（Windows 盘符段保留）。
func htmlPath(abs string) string {
	segments := strings.FieldsFunc(filepath.ToSlash(abs), func(r rune) bool { return r == '/' })
	for i, segment := range segments {
		segments[i] = url.PathEscape(segment)
	}
	return strings.Join(segments, "/")
}

func escape(s string) string {
	return url.QueryEscape(filepath.ToSlash(s))
}

func TestAPIEnvelopeAndValidation(t *testing.T) {
	h, _ := setupWorkspace(t)
	if r := call(t, h, "nope.method", map[string]any{}); r.status != http.StatusNotFound || code(t, r) != "not-found" {
		t.Errorf("unknown method = %d %s", r.status, r.raw)
	}
	for _, name := range []string{"constructor", "toString", "hasOwnProperty"} {
		if r := call(t, h, name, map[string]any{}); r.status != http.StatusNotFound {
			t.Errorf("原型成员 %q 不该是方法：%d", name, r.status)
		}
	}
	if r := do(t, h, http.MethodGet, "/sidebar/api/fs.tree", "", nil); r.status != http.StatusMethodNotAllowed || code(t, r) != "method-error" {
		t.Errorf("GET on api = %d %s", r.status, r.raw)
	}
	if r := do(t, h, http.MethodPost, "/sidebar/api/fs.tree", "{not json", nil); r.status != http.StatusBadRequest || code(t, r) != "bad-request" {
		t.Errorf("bad json = %d %s", r.status, r.raw)
	}
	if r := call(t, h, "fs.tree", map[string]any{"path": "x"}); !strings.Contains(string(r.raw), `missing or invalid`) {
		t.Errorf("missing sessionId = %s", r.raw)
	}
	if r := call(t, h, "fs.tree", map[string]any{"sessionId": "s", "path": filepath.Join(t.TempDir(), "a.txt")}); r.status != http.StatusForbidden || code(t, r) != "forbidden" {
		t.Errorf("越根列文件应 forbidden，得 %s", r.raw)
	}
	ok := call(t, h, "session.cwd", map[string]any{"sessionId": "s"})
	v, _ := ok.body["value"].(map[string]any)
	if ok.body["ok"] != true || v["cwd"] == "" || v["root"] == "" || v["parent"] == nil {
		t.Errorf("envelope/session.cwd = %s", ok.raw)
	}
	if v := value(t, call(t, h, "workflows.list", map[string]any{"sessionId": "s"})); len(v["runs"].([]any)) != 0 {
		t.Errorf("workflows.list 应是空表")
	}
	for method, want := range map[string]int{
		"sidechat.start":   http.StatusServiceUnavailable,
		"teams.taskCreate": http.StatusServiceUnavailable,
	} {
		if r := call(t, h, method, map[string]any{"sessionId": "s"}); r.status != want {
			t.Errorf("%s = %d, want %d", method, r.status, want)
		}
	}
}

func TestFileHTMLAndBundleRoutes(t *testing.T) {
	h, root := setupWorkspace(t)
	writeFile(t, filepath.Join(root, "page.html"), "<p>hi</p>")
	writeFile(t, filepath.Join(root, "voice.wav"), "RIFFvoice")
	writeFile(t, filepath.Join(root, "clip.mp4"), "video-range")

	media := do(t, h, http.MethodGet, "/sidebar/file?sessionId=s&path="+escape(filepath.Join(root, "a.txt")), "", nil)
	if media.status != http.StatusOK || string(media.raw) != "0123456789" || media.header.Get("Accept-Ranges") != "bytes" || media.header.Get("X-Content-Type-Options") != "nosniff" {
		t.Fatalf("media = %d %q %v", media.status, media.raw, media.header)
	}
	partial := do(t, h, http.MethodGet, "/sidebar/file?sessionId=s&path="+escape(filepath.Join(root, "a.txt")), "", map[string]string{"Range": "bytes=2-4"})
	if partial.status != http.StatusPartialContent || string(partial.raw) != "234" || partial.header.Get("Content-Range") != "bytes 2-4/10" {
		t.Errorf("range = %d %q %v", partial.status, partial.raw, partial.header)
	}
	if r := do(t, h, http.MethodGet, "/sidebar/file?sessionId=s&path="+escape(filepath.Join(root, "a.txt")), "", map[string]string{"Range": "bytes=99-"}); r.status != http.StatusRequestedRangeNotSatisfiable || r.header.Get("Content-Range") != "bytes */10" {
		t.Errorf("unsatisfiable range = %d %v", r.status, r.header)
	}
	download := do(t, h, http.MethodGet, "/sidebar/file?sessionId=s&path="+escape(filepath.Join(root, "a.txt"))+"&download=1", "", nil)
	if !strings.HasPrefix(download.header.Get("Content-Disposition"), "attachment;") {
		t.Errorf("download disposition = %q", download.header.Get("Content-Disposition"))
	}
	if r := do(t, h, http.MethodPost, "/sidebar/file?sessionId=s&path=x", "", nil); r.status != http.StatusMethodNotAllowed {
		t.Errorf("POST on file = %d", r.status)
	}

	audioMeta := do(t, h, http.MethodGet, "/audio-preview/meta?sessionId=s&path="+escape("voice.wav"), "", nil)
	audioValue := value(t, audioMeta)
	if audioMeta.status != http.StatusOK || audioValue["name"] != "voice.wav" || audioValue["mime"] != "audio/wav" {
		t.Errorf("audio meta = %d %s", audioMeta.status, audioMeta.raw)
	}
	audioRange := do(t, h, http.MethodGet, "/audio-preview/media?sessionId=s&path="+escape("voice.wav"), "", map[string]string{"Range": "bytes=0-3"})
	if audioRange.status != http.StatusPartialContent || string(audioRange.raw) != "RIFF" || audioRange.header.Get("Content-Type") != "audio/wav" {
		t.Errorf("audio range = %d %q %v", audioRange.status, audioRange.raw, audioRange.header)
	}
	videoRange := do(t, h, http.MethodGet, "/video?sessionId=s&path="+escape("clip.mp4"), "", map[string]string{"Range": "bytes=6-10"})
	if videoRange.status != http.StatusPartialContent || string(videoRange.raw) != "range" || videoRange.header.Get("Content-Type") != "video/mp4" {
		t.Errorf("video range = %d %q %v", videoRange.status, videoRange.raw, videoRange.header)
	}
	if r := do(t, h, http.MethodGet, "/audio-preview/media?sessionId=s&path="+escape("a.txt"), "", nil); r.status != http.StatusForbidden {
		t.Errorf("audio route extension guard = %d %s", r.status, r.raw)
	}
	if r := do(t, h, http.MethodGet, "/video?sessionId=s&path="+escape("a.txt"), "", nil); r.status != http.StatusForbidden {
		t.Errorf("video route extension guard = %d %s", r.status, r.raw)
	}

	// HTML 预览：首次同源加载 302 到带令牌的地址。
	first := do(t, h, http.MethodGet, "/sidebar/html/s/"+htmlPath(filepath.Join(root, "page.html")), "", nil)
	if first.status != http.StatusFound {
		t.Fatalf("html first = %d %s", first.status, first.raw)
	}
	location := first.header.Get("Location")
	if !strings.HasPrefix(location, "/sidebar/html/s.") || !strings.HasSuffix(location, "/page.html") {
		t.Fatalf("location = %q", location)
	}
	// 带令牌的跨站请求（沙箱预览文档的相对资源）放行，且带 sandbox CSP。
	page := do(t, h, http.MethodGet, location, "", map[string]string{"Sec-Fetch-Site": "cross-site"})
	if page.status != http.StatusOK || string(page.raw) != "<p>hi</p>" || !strings.Contains(page.header.Get("Content-Security-Policy"), "sandbox") {
		t.Fatalf("tokenized page = %d %q %v", page.status, page.raw, page.header)
	}
	asset := do(t, h, http.MethodGet, strings.Replace(location, "page.html", "sub/c.txt", 1), "", map[string]string{"Sec-Fetch-Site": "cross-site"})
	if asset.status != http.StatusOK || string(asset.raw) != "c" {
		t.Errorf("relative asset = %d %q", asset.status, asset.raw)
	}
	// 不带令牌的跨站请求：拒。伪造令牌：拒。借令牌越出会话根：拒。
	if r := do(t, h, http.MethodGet, "/sidebar/html/s/page.html", "", map[string]string{"Sec-Fetch-Site": "cross-site"}); r.status != http.StatusForbidden {
		t.Errorf("untokenized cross-site = %d", r.status)
	}
	if r := do(t, h, http.MethodGet, "/sidebar/html/s.AAAAAAAAAAAAAAAA/page.html", "", map[string]string{"Sec-Fetch-Site": "cross-site"}); r.status != http.StatusForbidden {
		t.Errorf("forged token = %d", r.status)
	}
	tokenized := strings.SplitN(strings.TrimPrefix(location, "/sidebar/html/"), "/", 2)[0]
	outside := do(t, h, http.MethodGet, "/sidebar/html/"+tokenized+"/"+htmlPath(filepath.Join(filepath.Dir(root), "secret.txt")), "", map[string]string{"Sec-Fetch-Site": "cross-site"})
	if outside.status != http.StatusForbidden || code(t, outside) != "forbidden" {
		t.Errorf("escape via token = %d %s", outside.status, outside.raw)
	}
	if r := do(t, h, http.MethodGet, "/sidebar/html/s", "", nil); r.status != http.StatusBadRequest {
		t.Errorf("missing path = %d %s", r.status, r.raw)
	}
}

func TestBundleRoute(t *testing.T) {
	h, err := New(Options{
		Git:    stubGit,
		Assets: fstest.MapFS{"dist/vendor/dsh-better-sidebar/lib/client-editor.js": &fstest.MapFile{Data: []byte("console.log(1)")}},
		Logger: slog.New(slog.NewTextHandler(io.Discard, nil)),
	})
	if err != nil {
		t.Fatal(err)
	}
	got := do(t, h, http.MethodGet, "/sidebar/bundle/editor.js", "", nil)
	if got.status != http.StatusOK || string(got.raw) != "console.log(1)" || got.header.Get("Content-Type") != "text/javascript; charset=utf-8" || got.header.Get("ETag") == "" {
		t.Fatalf("bundle = %d %q %v", got.status, got.raw, got.header)
	}
	head := do(t, h, http.MethodHead, "/sidebar/bundle/editor.js", "", nil)
	if head.status != http.StatusOK || len(head.raw) != 0 || head.header.Get("Content-Length") != "14" || head.header.Get("ETag") != got.header.Get("ETag") {
		t.Errorf("HEAD = %d %q %v", head.status, head.raw, head.header)
	}
	if r := do(t, h, http.MethodGet, "/sidebar/bundle/other.js", "", nil); r.status != http.StatusNotFound {
		t.Errorf("unknown chunk = %d", r.status)
	}
	if r := do(t, h, http.MethodGet, "/sidebar/bundle/editor.js%2F..%2Fx", "", nil); r.status != http.StatusNotFound {
		t.Errorf("path traversal = %d", r.status)
	}
}

func TestSettingsRevisionGuard(t *testing.T) {
	h, _ := setupWorkspace(t)
	first := value(t, call(t, h, "settings.get", map[string]any{}))
	revision, _ := first["revision"].(float64)
	if first["value"] == nil || first["externalDisable"] != false {
		t.Fatalf("settings.get = %v", first)
	}
	updated := value(t, call(t, h, "settings.update", map[string]any{"patch": map[string]any{"explorerExclude": []string{"x"}}, "expectedRevision": revision}))
	doc, _ := updated["value"].(map[string]any)
	if updated["revision"].(float64) != revision+1 || len(doc["explorerExclude"].([]any)) != 1 {
		t.Fatalf("settings.update = %v", updated)
	}
	if r := call(t, h, "settings.update", map[string]any{"patch": map[string]any{"a": 1}, "expectedRevision": revision}); r.status != http.StatusConflict || code(t, r) != "settings-conflict" {
		t.Errorf("stale revision = %d %s", r.status, r.raw)
	}
	if r := call(t, h, "settings.update", map[string]any{"patch": []any{}}); code(t, r) != "bad-request" {
		t.Errorf("non-object patch = %s", r.raw)
	}
	if r := call(t, h, "changes.ops", map[string]any{"sessionId": "s", "afterSeq": -5}); code(t, r) != "bad-request" {
		t.Errorf("bad afterSeq = %s", r.raw)
	}
	empty := value(t, call(t, h, "changes.ops", map[string]any{"sessionId": "s", "afterSeq": 7}))
	if len(empty["events"].([]any)) != 0 || empty["lastSeq"] != float64(7) {
		t.Errorf("changes.ops = %v", empty)
	}
}
