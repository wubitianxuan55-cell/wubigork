package sidebarhost

import (
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"unicode/utf16"

	"golang.org/x/text/encoding/simplifiedchinese"
	"golang.org/x/text/transform"
)

func stubGit(string, GitKind, []string) (string, error) {
	return "", errors.New("git is not available in this test")
}

func newTestHost(t *testing.T, git GitRunner) *Host {
	t.Helper()
	h, err := New(Options{
		Git:            git,
		SettingsPath:   filepath.Join(t.TempDir(), "settings.json"),
		AllowedOrigins: []string{"http://wails.localhost"},
		Logger:         slog.New(slog.NewTextHandler(io.Discard, nil)),
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	return h
}

type reply struct {
	status int
	header http.Header
	raw    []byte
	body   map[string]any
}

// do 发一条带同源信号的请求；headers 里给 "" 表示删掉该头。
func do(t *testing.T, h *Host, method, target, body string, headers map[string]string) reply {
	t.Helper()
	var reader io.Reader
	if body != "" {
		reader = strings.NewReader(body)
	}
	req := httptest.NewRequest(method, target, reader)
	req.Host = "wails.localhost"
	req.Header.Set("Sec-Fetch-Site", "same-origin")
	for key, value := range headers {
		if value == "" {
			req.Header.Del(key)
			continue
		}
		req.Header.Set(key, value)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	out := reply{status: rec.Code, header: rec.Header(), raw: rec.Body.Bytes()}
	_ = json.Unmarshal(rec.Body.Bytes(), &out.body)
	return out
}

func call(t *testing.T, h *Host, method string, body any) reply {
	t.Helper()
	raw, _ := json.Marshal(body)
	return do(t, h, http.MethodPost, "/sidebar/api/"+method, string(raw), nil)
}

func code(t *testing.T, r reply) string {
	t.Helper()
	errObj, _ := r.body["error"].(map[string]any)
	if errObj == nil {
		t.Fatalf("want an error envelope, got %s", r.raw)
	}
	return errObj["code"].(string)
}

func TestContractMatchesVendorMeta(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "frontend", "src", "gaea", "betterSidebar", "vendor.meta.json"))
	if err != nil {
		t.Fatalf("read vendor.meta.json: %v", err)
	}
	var meta struct {
		Contract struct {
			Methods []string `json:"methods"`
		} `json:"contract"`
	}
	if err := json.Unmarshal(raw, &meta); err != nil {
		t.Fatalf("parse vendor.meta.json: %v", err)
	}
	got := newTestHost(t, stubGit).Contract()
	for _, name := range meta.Contract.Methods {
		status, ok := got[name]
		if !ok {
			t.Errorf("上游方法 %q 在本宿主的方法表里没有", name)
			continue
		}
		if status.Status != "implemented" && status.Note == "" {
			t.Errorf("方法 %q 登记为 %s 但没写原因", name, status.Status)
		}
	}
	for name := range got {
		if !slices.Contains(meta.Contract.Methods, name) {
			t.Errorf("本宿主多出上游清单里没有的方法 %q", name)
		}
	}
	counts := map[string]int{}
	for _, status := range got {
		counts[status.Status]++
	}
	if counts["implemented"] != 51 || counts["degraded"] != 2 || counts["deferred"] != 0 {
		t.Fatalf("契约状态计数 = %v，want implemented=51 degraded=2 deferred=0", counts)
	}
}

func TestFenceMatrix(t *testing.T) {
	h := newTestHost(t, stubGit)
	body := `{"sessionId":"s"}`
	cases := []struct {
		name    string
		method  string
		target  string
		headers map[string]string
		want    int
	}{
		{"同源 POST", http.MethodPost, "/sidebar/api/session.cwd", nil, http.StatusOK},
		{"跨站", http.MethodPost, "/sidebar/api/session.cwd", map[string]string{"Sec-Fetch-Site": "cross-site"}, http.StatusForbidden},
		{"同站不同源", http.MethodPost, "/sidebar/api/session.cwd", map[string]string{"Sec-Fetch-Site": "same-site"}, http.StatusForbidden},
		{"用户导航只放行读", http.MethodPost, "/sidebar/api/session.cwd", map[string]string{"Sec-Fetch-Site": "none"}, http.StatusForbidden},
		{"用户导航的 GET 放行", http.MethodGet, "/sidebar/nothing", map[string]string{"Sec-Fetch-Site": "none"}, http.StatusNotFound},
		{"无元数据 + 外来 Origin", http.MethodPost, "/sidebar/api/session.cwd", map[string]string{"Sec-Fetch-Site": "", "Origin": "https://evil.example"}, http.StatusForbidden},
		{"无元数据 + 本宿主 Origin", http.MethodPost, "/sidebar/api/session.cwd", map[string]string{"Sec-Fetch-Site": "", "Origin": "http://wails.localhost"}, http.StatusOK},
		{"无元数据 + 外来 Referer", http.MethodPost, "/sidebar/api/session.cwd", map[string]string{"Sec-Fetch-Site": "", "Referer": "https://evil.example/"}, http.StatusForbidden},
		{"无元数据 + 本宿主 Referer", http.MethodPost, "/sidebar/api/session.cwd", map[string]string{"Sec-Fetch-Site": "", "Referer": "http://wails.localhost/index.html"}, http.StatusOK},
		{"三个信号都没有则拒绝", http.MethodPost, "/sidebar/api/session.cwd", map[string]string{"Sec-Fetch-Site": ""}, http.StatusForbidden},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := do(t, h, tc.method, tc.target, body, tc.headers).status; got != tc.want {
				t.Fatalf("status = %d, want %d", got, tc.want)
			}
		})
	}
}

func writeFile(t *testing.T, path, content string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
}

func entries(t *testing.T, r reply) []map[string]any {
	t.Helper()
	list, _ := r.body["value"].(map[string]any)
	raw, _ := list["entries"].([]any)
	out := make([]map[string]any, 0, len(raw))
	for _, item := range raw {
		if entry, ok := item.(map[string]any); ok {
			out = append(out, entry)
		}
	}
	return out
}

func TestFsTreeOrderHiddenCompactAndExclude(t *testing.T) {
	root := t.TempDir()
	writeFile(t, filepath.Join(root, "B.txt"), "b")
	writeFile(t, filepath.Join(root, "a.md"), "a")
	writeFile(t, filepath.Join(root, ".hidden"), "h")
	writeFile(t, filepath.Join(root, "skip.log"), "l")
	writeFile(t, filepath.Join(root, "chain", "inner", "leaf.txt"), "x")
	h := newTestHost(t, stubGit)
	h.SetSessionRoot("s", root)

	r := call(t, h, "fs.tree", map[string]any{"sessionId": "s", "exclude": []string{"*.log"}})
	if r.status != http.StatusOK {
		t.Fatalf("fs.tree status %d: %s", r.status, r.raw)
	}
	got := entries(t, r)
	var names []string
	for _, entry := range got {
		names = append(names, entry["name"].(string))
		if _, hasCompact := entry["compact"]; hasCompact != (entry["name"] == "chain") {
			t.Errorf("%s: compact 出现与否不对", entry["name"])
		}
		if entry["hidden"].(bool) != strings.HasPrefix(entry["name"].(string), ".") {
			t.Errorf("%s: hidden 不对", entry["name"])
		}
	}
	// 目录在前、大小写不敏感；排除在截断之前生效。
	if want := []string{"chain", ".hidden", "a.md", "B.txt"}; !slices.Equal(names, want) {
		t.Fatalf("order = %v, want %v", names, want)
	}
	if got[0]["path"].(string) != filepath.Join(root, "chain") || got[0]["isDir"].(bool) != true {
		t.Errorf("chain row = %v", got[0])
	}

	// 批量：一个坏层只报在该层上。
	batch := call(t, h, "fs.trees", map[string]any{"sessionId": "s", "paths": []string{root, filepath.Join(root, "missing")}})
	levels, _ := batch.body["value"].(map[string]any)["levels"].([]any)
	if len(levels) != 2 {
		t.Fatalf("levels = %v", levels)
	}
	if _, hasErr := levels[0].(map[string]any)["error"]; hasErr {
		t.Errorf("好的层不应带 error")
	}
	if msg, _ := levels[1].(map[string]any)["error"].(string); msg == "" {
		t.Errorf("坏层应带 error")
	}
	if r := call(t, h, "fs.trees", map[string]any{"sessionId": "s", "paths": []string{""}}); r.status != http.StatusBadRequest {
		t.Errorf("空 paths 应 400，得 %d", r.status)
	}
}

func TestExcludePatterns(t *testing.T) {
	root := filepath.Join(string(filepath.Separator), "ws")
	m := compileExcludePatterns([]any{"Thumbs.db", "build/out", "**/tmp", "*.log", "**", "", 42}, root)
	cases := []struct {
		entryPath, name string
		want            bool
	}{
		{filepath.Join(root, "a", "Thumbs.db"), "Thumbs.db", true},
		{filepath.Join(root, "build", "out"), "out", true},
		{filepath.Join(root, "src", "build", "out"), "out", false},
		{filepath.Join(root, "x", "tmp", "y"), "y", false},
		{filepath.Join(root, "x", "tmp"), "tmp", true},
		{filepath.Join(root, "notes.log"), "notes.log", true},
		{filepath.Join(root, "keep.txt"), "keep.txt", false},
	}
	for _, tc := range cases {
		if got := m.test(tc.entryPath, tc.name); got != tc.want {
			t.Errorf("test(%q) = %v, want %v", tc.entryPath, got, tc.want)
		}
	}
	if compileExcludePatterns([]any{"**", ""}, root) != nil {
		t.Errorf("只剩无效模式时应回 nil（不过滤）")
	}
}

func TestDecodeTextBytes(t *testing.T) {
	gbk, _, _ := transform.Bytes(simplifiedchinese.GBK.NewEncoder(), []byte("中文abc"))
	gb4, _, _ := transform.Bytes(simplifiedchinese.GB18030.NewEncoder(), []byte("中文😀"))
	cjk := []byte("中文")
	cases := []struct {
		name      string
		in        []byte
		truncated bool
		wantEnc   string
		wantText  string
		wantOK    bool
	}{
		{"utf8", []byte("héllo 中"), false, encUTF8, "héllo 中", true},
		{"utf8 bom", append([]byte{0xef, 0xbb, 0xbf}, []byte("x")...), false, encUTF8BOM, "x", true},
		{"utf16le bom", append([]byte{0xff, 0xfe}, leUnits("hi 中")...), false, encUTF16LEBOM, "hi 中", true},
		{"utf16be bom", append([]byte{0xfe, 0xff}, beUnits("hi")...), false, encUTF16BEBOM, "hi", true},
		{"utf32le bom", append([]byte{0xff, 0xfe, 0, 0}, 0x41, 0, 0, 0), false, encUTF32LEBOM, "A", true},
		{"bomless utf16le", leUnits("hello world, this is text"), false, encUTF16LE, "hello world, this is text", true},
		{"gbk", gbk, false, encGBK, "中文abc", true},
		{"gb18030 四字节", gb4, false, encGB18030, "中文😀", true},
		{"binary", []byte{0, 1, 2, 3}, false, "", "", false},
		{"截断的 utf8 尾巴", cjk[:2], true, encUTF8, "�", true},
		{"空的", nil, false, encUTF8, "", true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, ok := decodeTextBytes(tc.in, tc.truncated)
			if ok != tc.wantOK || got.encoding != tc.wantEnc || got.content != tc.wantText {
				t.Fatalf("got (%q, %q, %v), want (%q, %q, %v)", got.content, got.encoding, ok, tc.wantText, tc.wantEnc, tc.wantOK)
			}
		})
	}
	// 编码回写往返。
	for _, enc := range []string{encUTF8, encUTF8BOM, encUTF16LE, encUTF16BE, encGBK, encGB18030} {
		raw, err := encodeText(sampleFor(enc), enc)
		if err != nil {
			t.Fatalf("encodeText(%s): %v", enc, err)
		}
		if back, ok := decodeTextBytes(raw, false); !ok || back.content != sampleFor(enc) || back.encoding != enc {
			t.Errorf("round trip %s = (%q, %q, %v)", enc, back.content, back.encoding, ok)
		}
	}
	if _, err := encodeText("😀", encGBK); err == nil {
		t.Errorf("GBK 表示不了的字符应报错")
	}
	if _, err := encodeText("中文", encUTF16LEBOM); err != nil {
		t.Errorf("encodeText utf16le-bom: %v", err)
	}
}

// sampleFor 给每种编码一段可表示的样本（GB18030 要带四字节序列才认得出来）。
func sampleFor(encoding string) string {
	if encoding == encGB18030 {
		return "中文\U0001F600 ok"
	}
	return "中文 ok"
}

func leUnits(text string) []byte {
	units := utf16.Encode([]rune(text))
	out := make([]byte, 2*len(units))
	for i, unit := range units {
		out[2*i] = byte(unit)
		out[2*i+1] = byte(unit >> 8)
	}
	return out
}

func beUnits(text string) []byte {
	out := leUnits(text)
	for i := 0; i+1 < len(out); i += 2 {
		out[i], out[i+1] = out[i+1], out[i]
	}
	return out
}

func TestEolAndOverlongLine(t *testing.T) {
	if detectEol("a\r\nb\r\nc\n") != "crlf" || detectEol("a\nb\nc\r\n") != "lf" {
		t.Errorf("detectEol 多数票不对")
	}
	if restoreEol("a\r\nb\nc", "crlf") != "a\r\nb\r\nc" || restoreEol("a\r\nb", "lf") != "a\r\nb" {
		t.Errorf("restoreEol 不对")
	}
	if !hasOverlongLine(strings.Repeat("a", maxEditableLineChars)) || hasOverlongLine(strings.Repeat("a", maxEditableLineChars-1)+"\n") {
		t.Errorf("hasOverlongLine 边界不对")
	}
	// CJK 一个字一个码元：两万个汉字是两万码元（字节数是六万），照样判超长。
	if !hasOverlongLine(strings.Repeat("中", maxEditableLineChars)) || hasOverlongLine(strings.Repeat("中", maxEditableLineChars-1)+"\n") {
		t.Errorf("CJK 长行应按码元计")
	}
	// 长行起在探测窗口之内、但落在窗口里的部分不够长：不判。
	late := strings.Repeat(strings.Repeat("x", 1000)+"\n", 65) + strings.Repeat("y", maxEditableLineChars)
	if hasOverlongLine(late) {
		t.Errorf("探测窗口之外的长行不判")
	}
}
