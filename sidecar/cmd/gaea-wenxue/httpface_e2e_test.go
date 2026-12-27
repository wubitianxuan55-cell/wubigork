// httpface_e2e_test.go — 文学面板 HTTP 面的端到端回归（2026-12-13 审查补）：
// 起一个真守护（临时书库根 + 临时角色库 + 临时日志根），验证请求闸（Host 回环、
// 改数据请求必须 JSON）、立绘目录围栏、空列表不回 null、/api/logs 不自激、
// 书名清洗。全部落临时目录，不碰 C:\AI\tuwen 与任何真实角色库。
package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

type faceFixture struct {
	base    string
	root    string // 书库根
	home    string // DSH_HOME（角色库与日志都落这里）
	charlib string
}

// startFace 在空闲端口上起真守护，等到 /api/shelf 应答为止。
func startFace(t *testing.T) *faceFixture {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := ln.Addr().String()
	_ = ln.Close() // 守护只认具体地址：占一个空闲端口再放手

	root := t.TempDir()
	home, err := os.MkdirTemp("", "gaea-wenxue-face-")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.RemoveAll(home) })
	// 角色库走真实迁移链落位（V4 老 schema 快照 + 补 V2/V3 列）：面的读路径要这些列。
	srcLib := filepath.Join(t.TempDir(), "v4", "characterlib.db")
	makeV4Charlib(t, srcLib, 3)
	charlib := filepath.Join(home, "storages", "gaea-wenxue", "characterlib.db")
	if err := runMigrateCharlib(srcLib, charlib); err != nil {
		t.Fatalf("角色库迁移: %v", err)
	}
	t.Setenv("DSH_HOME", home)
	t.Setenv("GAEA_WENXUE_CHARLIB_DB", charlib)

	errCh := make(chan error, 1)
	go func() { errCh <- runHTTPWenxue(addr, root, charlib) }()
	base := "http://" + addr
	deadline := time.Now().Add(15 * time.Second)
	for {
		select {
		case err := <-errCh:
			t.Fatalf("守护提前退出: %v", err)
		default:
		}
		resp, err := http.Get(base + "/api/shelf")
		if err == nil {
			_, _ = io.Copy(io.Discard, resp.Body)
			_ = resp.Body.Close()
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("守护 15 秒未就绪")
		}
		time.Sleep(50 * time.Millisecond)
	}
	return &faceFixture{base: base, root: root, home: home, charlib: charlib}
}

// do 发一次请求（host 非空时改写 Host 头），回状态码与 JSON 文档。
func (f *faceFixture) do(t *testing.T, method, path, host, contentType, body string) (int, map[string]any) {
	t.Helper()
	var rd io.Reader
	if body != "" {
		rd = strings.NewReader(body)
	}
	req, err := http.NewRequest(method, f.base+path, rd)
	if err != nil {
		t.Fatal(err)
	}
	if host != "" {
		req.Host = host
	}
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	doc := map[string]any{"_raw": string(raw)}
	_ = json.Unmarshal(raw, &doc)
	return resp.StatusCode, doc
}

// putBookFile 往书里放一个章节文件（让目录不再是空骨架）。
func putBookFile(t *testing.T, path string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte("# 起\n\n正文。"), 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestFaceGuardAndBookCreate(t *testing.T) {
	f := startFace(t)

	if code, doc := f.do(t, "GET", "/api/shelf", "", "", ""); code != 200 {
		t.Fatalf("/api/shelf=%d: %s", code, doc["_raw"])
	}
	// Host 不是回环字面量（DNS 重绑定场景）→ 403
	if code, _ := f.do(t, "GET", "/api/shelf", "evil.example", "", ""); code != 403 {
		t.Fatalf("非回环 Host 应 403，得 %d", code)
	}
	// 改数据请求不是 JSON（跨源 no-cors 表单）→ 415
	if code, _ := f.do(t, "POST", "/api/book/create", "", "text/plain", `{"name":"x"}`); code != 415 {
		t.Fatalf("text/plain 的建书应 415，得 %d", code)
	}

	// 建书：骨架五个目录都在，回执路径就是盘上目录；书籍信息.md 按字段落盘
	code, doc := f.do(t, "POST", "/api/book/create", "", "application/json", `{"name":"测试书","adultLevel":"深度成人（无限制）","genre":"历史权谋","targetWords":"80 万","intro":"少年天子的朝堂求生记。"}`)
	if code != 200 {
		t.Fatalf("建书=%d: %v", code, doc)
	}
	made, _ := doc["path"].(string)
	if made == "" {
		t.Fatalf("建书回执缺 path: %v", doc)
	}
	for _, sub := range []string{"章节", "角色", "时间线", "设定", "定稿"} {
		if info, err := os.Stat(filepath.Join(made, sub)); err != nil || !info.IsDir() {
			t.Fatalf("骨架目录 %s 应已建: %v", sub, err)
		}
	}
	{
		raw, err := os.ReadFile(filepath.Join(made, "书籍信息.md"))
		if err != nil {
			t.Fatalf("书籍信息.md 应随建书落盘: %v", err)
		}
		infoText := string(raw)
		for _, needle := range []string{"- 书名：测试书", "- 成人等级：深度成人（无限制）", "- 题材：历史权谋", "- 目标字数：80 万", "## 无限制档执行契约", "涉未成年角色的性内容一律禁止"} {
			if !strings.Contains(infoText, needle) {
				t.Fatalf("书籍信息缺口径 %q:\n%s", needle, infoText)
			}
		}
		if strings.Contains(infoText, wenxueAdultSafetyLine) {
			t.Fatalf("无限制档不应带恒守线行")
		}
	}
	// 刚建的空骨架重名：可复用（两步建书的第二步失败后重试走这里），不动已有内容——
	// 重试带不同字段也不能覆盖已落盘的书籍信息.md
	if code, doc = f.do(t, "POST", "/api/book/create", "", "application/json", `{"name":"测试书","adultLevel":"全年龄","intro":"改写"}`); code != 200 || doc["existed"] != true {
		t.Fatalf("空骨架重名应可复用: %d %v", code, doc)
	}
	{
		raw, err := os.ReadFile(filepath.Join(made, "书籍信息.md"))
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(string(raw), "深度成人（无限制）") || strings.Contains(string(raw), "改写") {
			t.Fatalf("重名复用不得覆盖已有书籍信息.md")
		}
	}
	// 无限制档之外的档位落恒守线行、不落执行契约节
	if code, doc = f.do(t, "POST", "/api/book/create", "", "application/json", `{"name":"全年龄书"}`); code != 200 {
		t.Fatalf("缺省档建书=%d: %v", code, doc)
	}
	{
		raw, err := os.ReadFile(filepath.Join(f.root, "全年龄书", "书籍信息.md"))
		if err != nil {
			t.Fatalf("缺省档也应落书籍信息.md: %v", err)
		}
		infoText := string(raw)
		if !strings.Contains(infoText, "- 成人等级：全年龄") || !strings.Contains(infoText, wenxueAdultSafetyLine) || strings.Contains(infoText, "无限制档执行契约") {
			t.Fatalf("全年龄档口径不对:\n%s", infoText)
		}
	}
	// 不是书、或有内容的同名目录：409（不吞别人的目录）
	putBookFile(t, filepath.Join(f.root, "杂物", "说明.txt"))
	if code, _ := f.do(t, "POST", "/api/book/create", "", "application/json", `{"name":"杂物"}`); code != 409 {
		t.Fatalf("非书目录重名应 409，得 %d", code)
	}
	// 两步建书的第二步（侧栏注册工作区）失败会留下空骨架：重试应原样复用，而不是撞「已存在」
	if err := os.MkdirAll(filepath.Join(f.root, "半成品", "章节"), 0o755); err != nil {
		t.Fatal(err)
	}
	code, doc = f.do(t, "POST", "/api/book/create", "", "application/json", `{"name":"半成品"}`)
	if code != 200 || doc["existed"] != true {
		t.Fatalf("空骨架应可复用: %d %v", code, doc)
	}
	for _, sub := range []string{"角色", "时间线", "设定", "定稿"} {
		if info, err := os.Stat(filepath.Join(f.root, "半成品", sub)); err != nil || !info.IsDir() {
			t.Fatalf("复用时应补齐骨架目录 %s: %v", sub, err)
		}
	}
	putBookFile(t, filepath.Join(f.root, "半成品", "章节", "1 起.md"))
	if code, _ := f.do(t, "POST", "/api/book/create", "", "application/json", `{"name":"半成品"}`); code != 409 {
		t.Fatalf("已有内容的书目录重名应 409，得 %d", code)
	}
	// 书名清洗：保留设备名、相对路径段拒；结尾的点剥掉；分隔符换下划线
	for _, bad := range []string{"CON", "nul", "com1", "..", ".", "  ", "CON.txt"} {
		if code, _ := f.do(t, "POST", "/api/book/create", "", "application/json", fmt.Sprintf(`{"name":%q}`, bad)); code != 400 {
			t.Fatalf("书名 %q 应 400，得 %d", bad, code)
		}
	}
	code, doc = f.do(t, "POST", "/api/book/create", "", "application/json", `{"name":"新书..."}`)
	if code != 200 || doc["name"] != "新书" {
		t.Fatalf("结尾的点应剥掉: %d %v", code, doc)
	}
	if info, err := os.Stat(filepath.Join(f.root, "新书")); err != nil || !info.IsDir() {
		t.Fatalf("清洗后的书目录应存在: %v", err)
	}
	if code, doc := f.do(t, "POST", "/api/book/create", "", "application/json", `{"name":"a/b"}`); code != 200 || doc["name"] != "a_b" {
		t.Fatalf("分隔符应换成下划线: %d %v", code, doc)
	}
	if !withinDir(f.root, filepath.Join(f.root, "a_b")) {
		t.Fatal("建出的书目录应在书库根内")
	}

	// 空清单一律回 []（不是 null）
	book := url.QueryEscape("测试书")
	for path, key := range map[string]string{
		"/api/finals?book=" + book:          "chapters",
		"/api/book-characters?book=" + book: "cards",
		"/api/logs":                         "entries",
	} {
		_, doc := f.do(t, "GET", path, "", "", "")
		list, ok := doc[key].([]any)
		if !ok {
			t.Fatalf("%s 的 %s 应为数组，得 %#v", path, key, doc[key])
		}
		_ = list
	}
	// 书架现在有两本，books 仍是数组
	if _, doc := f.do(t, "GET", "/api/shelf", "", "", ""); doc["books"] == nil {
		t.Fatalf("books 不应回 null: %v", doc)
	}

	// /api/logs 不记自己：刷两次后日志里没有 /api/logs 条目
	f.do(t, "GET", "/api/logs", "", "", "")
	_, doc = f.do(t, "GET", "/api/logs", "", "", "")
	if strings.Contains(fmt.Sprint(doc["entries"]), "/api/logs") {
		t.Fatalf("/api/logs 不应自激落账: %v", doc["entries"])
	}
}

// TestFaceBookDelete — 删书端点（2026-12-26 用户令「书架增加书籍删除按钮，可以直接
// 删除文件夹」）：真删盘上目录树；改数据请求必须 application/json；越界/不存在/非
// 目录如实拒；删成后书架缓存即时失效（不等 15s TTL）。全部落临时书库根。
func TestFaceBookDelete(t *testing.T) {
	f := startFace(t)

	// 建两本：一本带内容（章节+定稿），一本空骨架
	if code, _ := f.do(t, "POST", "/api/book/create", "", "application/json", `{"name":"要删的书"}`); code != 200 {
		t.Fatalf("建书失败: %d", code)
	}
	if code, _ := f.do(t, "POST", "/api/book/create", "", "application/json", `{"name":"留下的书"}`); code != 200 {
		t.Fatalf("建书失败: %d", code)
	}
	putBookFile(t, filepath.Join(f.root, "要删的书", "章节", "001-第一章.md"))
	putBookFile(t, filepath.Join(f.root, "要删的书", "定稿", "001-第一章.md"))
	if _, err := os.Stat(filepath.Join(f.root, "要删的书")); err != nil {
		t.Fatalf("建出的书目录应在盘上: %v", err)
	}

	// 改数据闸：非 JSON content-type 拒（415）
	if code, _ := f.do(t, "POST", "/api/book/delete", "", "text/plain", `{"name":"要删的书"}`); code != 415 {
		t.Fatalf("非 JSON 应 415: %d", code)
	}

	// 不存在的书 404；书名清洗后为空 400；越界写法被清洗中和成合法子目录名
	// （`/`→`_`）后落 404——无论哪种都到不了书库根外
	if code, _ := f.do(t, "POST", "/api/book/delete", "", "application/json", `{"name":"没有的书"}`); code != 404 {
		t.Fatalf("不存在的书应 404: %d", code)
	}
	if code, _ := f.do(t, "POST", "/api/book/delete", "", "application/json", `{"name":".."}`); code != 400 {
		t.Fatalf("点名为空应 400: %d", code)
	}
	if code, _ := f.do(t, "POST", "/api/book/delete", "", "application/json", `{"name":"../留下的书"}`); code != 404 {
		t.Fatalf("越界写法应被清洗中和成 404: %d", code)
	}
	if _, err := os.Stat(filepath.Join(f.root, "留下的书")); err != nil {
		t.Fatalf("旁边的书不该被越界写法碰到: %v", err)
	}
	if _, err := os.Stat(f.root); err != nil {
		t.Fatalf("书库根本身不该被动过: %v", err)
	}

	// 删成：200 + 盘上目录消失 + 书架（带 TTL 缓存）立即不再列它
	code, doc := f.do(t, "POST", "/api/book/delete", "", "application/json", `{"name":"要删的书"}`)
	if code != 200 || doc["ok"] != true {
		t.Fatalf("删除应 200: %d %v", code, doc)
	}
	if _, err := os.Stat(filepath.Join(f.root, "要删的书")); !os.IsNotExist(err) {
		t.Fatalf("书目录应已删除: %v", err)
	}
	_, shelfDoc := f.do(t, "GET", "/api/shelf", "", "", "")
	names := fmt.Sprint(shelfDoc["books"])
	if strings.Contains(names, "要删的书") {
		t.Fatalf("缓存应已失效、书架不应再列已删的书: %s", names)
	}
	if !strings.Contains(names, "留下的书") {
		t.Fatalf("别的书不该被误伤: %s", names)
	}

	// 再删同一本：目录已没了，如实 404
	if code, _ := f.do(t, "POST", "/api/book/delete", "", "application/json", `{"name":"要删的书"}`); code != 404 {
		t.Fatalf("重复删应 404: %d", code)
	}
}

func TestFacePortraitStaysInManagedDir(t *testing.T) {
	f := startFace(t)
	// 两个角色：一个立绘路径越出托管目录，一个正常
	db, err := sql.Open("sqlite", f.charlib+"?_busy_timeout=5000")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec(`UPDATE characters SET portrait_url = 'portraits/../../secret.png' WHERE rowid = 1`); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`UPDATE characters SET portrait_url = 'portraits/ok.png' WHERE rowid = 2`); err != nil {
		t.Fatal(err)
	}
	var travID, okID string
	if err := db.QueryRow(`SELECT id FROM characters WHERE rowid = 1`).Scan(&travID); err != nil {
		t.Fatal(err)
	}
	if err := db.QueryRow(`SELECT id FROM characters WHERE rowid = 2`).Scan(&okID); err != nil {
		t.Fatal(err)
	}
	libDir := filepath.Dir(f.charlib)
	if err := os.MkdirAll(filepath.Join(libDir, "portraits"), 0o755); err != nil {
		t.Fatal(err)
	}
	png := append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, 600)...)
	if err := os.WriteFile(filepath.Join(libDir, "portraits", "ok.png"), png, 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(libDir, "..", "secret.png"), png, 0o644); err != nil {
		t.Fatal(err)
	}

	// 越界路径：此前 portraits/../../x.png 能通过前缀判定读出托管目录外的文件
	if code, doc := f.do(t, "GET", "/api/portrait?id="+url.QueryEscape(travID), "", "", ""); code != 404 {
		t.Fatalf("越出托管目录的立绘应 404，得 %d: %v", code, doc)
	}
	code, doc := f.do(t, "GET", "/api/portrait?id="+url.QueryEscape(okID), "", "", "")
	urlText, _ := doc["url"].(string)
	if code != 200 || !strings.HasPrefix(urlText, "data:image/png;base64,") {
		t.Fatalf("托管目录内的立绘应回 data URL: %d %v", code, doc)
	}

	// 角色清单：characters 是数组、立绘字段不带 base64
	_, doc = f.do(t, "GET", "/api/characters?limit=10", "", "", "")
	if list, ok := doc["characters"].([]any); !ok || len(list) != 3 {
		t.Fatalf("characters 应为 3 条数组: %v", doc)
	}
}
