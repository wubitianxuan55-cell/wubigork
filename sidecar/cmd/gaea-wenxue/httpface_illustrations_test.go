// httpface_illustrations_test.go — 文学面板插图路由的端到端回归（2026-12-13
// 插图页签上线）：图册清单（含挂接目标清单）/ 章节关联 / 图片字节（可见域与
// 目录围栏）/ 挂接到章节（只动 front-matter 插图键）/ 存图（章号前缀、同名不
// 覆盖、名字清洗）。起真守护，全部落临时书库根。
package main

import (
	"bytes"
	"encoding/base64"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// getRaw 取一次原始应答（图片字节面不走 JSON）。
func (f *faceFixture) getRaw(t *testing.T, path string) (int, http.Header, []byte) {
	t.Helper()
	resp, err := http.Get(f.base + path)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	return resp.StatusCode, resp.Header, raw
}

func putBytes(t *testing.T, path string, raw []byte) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, raw, 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestFaceIllustrations(t *testing.T) {
	f := startFace(t)
	bookPath := filepath.Join(f.root, "插图书")
	const draft = "# 起\n\n正文一字不动。\n"                         // 无 front-matter，LF
	const final = "---\r\n标题: 承\r\n人物: 李四\r\n---\r\n正文。\r\n" // 有别的键，CRLF
	draftAbs := filepath.Join(bookPath, "章节", "001-起.md")
	finalAbs := filepath.Join(bookPath, "定稿", "002-承.md")
	putBytes(t, draftAbs, []byte(draft))
	putBytes(t, finalAbs, []byte(final))
	png := append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, 600)...)
	cover := append([]byte(nil), png...)
	cover[len(cover)-1] = 7 // 与别的图字节不同，字节面好对账
	putBytes(t, filepath.Join(bookPath, ".gaea", "uploads", "第02章-夜.png"), png)
	putBytes(t, filepath.Join(bookPath, "插图", "封面.png"), cover)
	putBytes(t, filepath.Join(bookPath, ".gaea", "cache", "x.png"), png)
	putBytes(t, filepath.Join(bookPath, "素材", ".hidden.png"), png)
	putBytes(t, filepath.Join(bookPath, "素材", "说明.txt"), []byte("不是图片"))
	book := url.QueryEscape("插图书")
	post := func(path, body, contentType string) (int, map[string]any) {
		if contentType == "" {
			contentType = "application/json"
		}
		return f.do(t, "POST", path, "", contentType, body)
	}

	// 图册清单：只有可见域内的图片；章号解析；挂接目标带 stage
	code, doc := f.do(t, "GET", "/api/gallery?book="+book, "", "", "")
	if code != 200 {
		t.Fatalf("/api/gallery=%d: %v", code, doc)
	}
	images, _ := doc["images"].([]any)
	if len(images) != 2 {
		t.Fatalf("图册应 2 张（.gaea/cache 与隐藏文件不收）: %v", doc["images"])
	}
	byRel := map[string]map[string]any{}
	for _, it := range images {
		m, _ := it.(map[string]any)
		byRel[m["rel"].(string)] = m
	}
	if byRel[".gaea/uploads/第02章-夜.png"]["source"] != "uploads" || byRel[".gaea/uploads/第02章-夜.png"]["chapter"] != float64(2) {
		t.Fatalf("生成的图应归 uploads、章号 2: %v", byRel[".gaea/uploads/第02章-夜.png"])
	}
	if byRel["插图/封面.png"]["source"] != "workspace" || byRel["插图/封面.png"]["chapter"] != float64(0) {
		t.Fatalf("封面应归 workspace、无章号: %v", byRel["插图/封面.png"])
	}
	chapters, _ := doc["chapters"].([]any)
	if len(chapters) != 2 {
		t.Fatalf("挂接目标应 2 个（章节 + 定稿）: %v", doc["chapters"])
	}
	first, _ := chapters[0].(map[string]any)
	if first["path"] != "章节/001-起.md" || first["stage"] != "章节" || first["number"] != float64(1) {
		t.Fatalf("目标清单首条应是章节/001-起.md: %v", first)
	}
	if code, _ := f.do(t, "GET", "/api/gallery", "", "", ""); code != 400 {
		t.Fatalf("缺 book 应 400，得 %d", code)
	}
	if code, _ := f.do(t, "GET", "/api/gallery?book="+url.QueryEscape(".."), "", "", ""); code != 400 {
		t.Fatalf("book 越出书库根应 400，得 %d", code)
	}

	// 章节关联：无声明，第 2 章自动配到「第02章-夜」
	code, doc = f.do(t, "GET", "/api/chapter-images?book="+book+"&chapter="+url.QueryEscape("定稿/002-承.md"), "", "", "")
	if imgs, _ := doc["images"].([]any); code != 200 || doc["auto"] != float64(1) || len(imgs) != 1 {
		t.Fatalf("章节关联应 1 张自动配对: %d %v", code, doc)
	}
	if code, _ := f.do(t, "GET", "/api/chapter-images?book="+book+"&chapter="+url.QueryEscape("../outside.md"), "", "", ""); code != 400 {
		t.Fatalf("章节路径越出书目录应 400，得 %d", code)
	}

	// 图片字节：可见域内给字节；越界/不可见/非图片/不存在一律 404/400
	code, header, raw := f.getRaw(t, "/api/image?book="+book+"&rel="+url.QueryEscape("插图/封面.png"))
	if code != 200 || !strings.HasPrefix(header.Get("Content-Type"), "image/png") || !bytes.Equal(raw, cover) {
		t.Fatalf("封面字节面应回原字节: %d %s %d", code, header.Get("Content-Type"), len(raw))
	}
	if code, _, _ := f.getRaw(t, "/api/image?rel="+url.QueryEscape("插图/封面.png")); code != 400 {
		t.Fatalf("缺 book 应 400，得 %d", code)
	}
	if code, _, raw := f.getRaw(t, "/api/image?book="+book+"&rel="+url.QueryEscape("../别的/x.png")); code != 400 {
		t.Fatalf("rel 越出书目录应 400，得 %d %s", code, raw)
	}
	for _, rel := range []string{".gaea/cache/x.png", "素材/.hidden.png", "素材/说明.txt", "插图/没有这张.png", "插图"} {
		if code, _, raw := f.getRaw(t, "/api/image?book="+book+"&rel="+url.QueryEscape(rel)); code != 404 {
			t.Fatalf("rel=%q 应 404，得 %d %s", rel, code, raw)
		}
	}

	// 挂接：只动插图键，其余键与正文（含 CRLF）逐字不动
	if code, _ := post("/api/illustration/bind", `{"book":"插图书","chapter":"定稿/002-承.md","rels":["插图/封面.png"]}`, "text/plain"); code != 415 {
		t.Fatalf("text/plain 的挂接应 415，得 %d", code)
	}
	code, doc = post("/api/illustration/bind", `{"book":"插图书","chapter":"定稿/002-承.md","rels":["插图/封面.png","插图/封面.png"]}`, "")
	if imgs, _ := doc["images"].([]any); code != 200 || doc["declare"] != float64(1) || len(imgs) != 2 {
		t.Fatalf("挂接后应 1 声明 + 1 自动配对: %d %v", code, doc)
	}
	if got, err := os.ReadFile(finalAbs); err != nil || string(got) != "---\r\n标题: 承\r\n人物: 李四\r\n插图:\r\n  - 插图/封面.png\r\n---\r\n正文。\r\n" {
		t.Fatalf("挂接只应在原位插入插图键: %v %q", err, got)
	}
	// 无 front-matter 的章节：文件头补一块，正文原样
	code, doc = post("/api/illustration/bind", `{"book":"插图书","chapter":"章节/001-起.md","rels":["插图/封面.png"]}`, "")
	if code != 200 {
		t.Fatalf("挂接到无 front-matter 的章节: %d %v", code, doc)
	}
	if got, err := os.ReadFile(draftAbs); err != nil || string(got) != "---\n插图:\n  - 插图/封面.png\n---\n\n"+draft {
		t.Fatalf("应补 front-matter 且正文不动: %v %q", err, got)
	}
	// 撤掉声明：文件回到原样，自动配对还在
	code, doc = post("/api/illustration/bind", `{"book":"插图书","chapter":"定稿/002-承.md","rels":[]}`, "")
	if imgs, _ := doc["images"].([]any); code != 200 || doc["declare"] != float64(0) || len(imgs) != 1 {
		t.Fatalf("撤掉声明后只剩自动配对: %d %v", code, doc)
	}
	if got, err := os.ReadFile(finalAbs); err != nil || string(got) != final {
		t.Fatalf("撤掉声明后文件应回到原样: %v %q", err, got)
	}
	for _, bad := range []string{
		`{"book":"插图书","chapter":"../outside.md","rels":[]}`,
		`{"book":"插图书","chapter":"素材/说明.txt","rels":[]}`,
		`{"book":"插图书","chapter":"定稿/没有.md","rels":[]}`,
		`{"book":"插图书","chapter":"定稿/002-承.md","rels":["../../x.png"]}`,
		`{"book":"插图书","chapter":"定稿/002-承.md","rels":[".gaea/cache/x.png"]}`,
		`{"book":"插图书","chapter":"定稿/002-承.md","rels":["插图/没有这张.png"]}`,
		`{"book":"插图书","chapter":"定稿/002-承.md","rels":["插图/\"引号.png"]}`,
	} {
		if code, doc := post("/api/illustration/bind", bad, ""); code != 400 {
			t.Fatalf("非法挂接 %s 应 400，得 %d %v", bad, code, doc)
		}
	}
	if got, err := os.ReadFile(finalAbs); err != nil || string(got) != final {
		t.Fatalf("被拒的挂接不应动文件: %v %q", err, got)
	}

	// 存图：章号前缀、同名不覆盖、名字清洗、落盘即进图册
	dataURL := "data:image/png;base64," + base64.StdEncoding.EncodeToString(png)
	save := func(body, contentType string) (int, map[string]any) {
		return post("/api/illustration/save", body, contentType)
	}
	if code, _ := save(`{"book":"插图书","dataUrl":"`+dataURL+`"}`, "text/plain"); code != 415 {
		t.Fatalf("text/plain 的存图应 415，得 %d", code)
	}
	code, doc = save(`{"book":"插图书","number":3,"name":"远山","dataUrl":"`+dataURL+`"}`, "")
	if code != 200 || doc["rel"] != "插图/第03章-远山.png" {
		t.Fatalf("存图应补章号前缀: %d %v", code, doc)
	}
	if got, err := os.ReadFile(filepath.Join(bookPath, "插图", "第03章-远山.png")); err != nil || !bytes.Equal(got, png) {
		t.Fatalf("存图字节应原样落盘: %v", err)
	}
	code, doc = save(`{"book":"插图书","number":3,"name":"远山","dataUrl":"`+dataURL+`"}`, "")
	if code != 200 || doc["rel"] != "插图/第03章-远山-2.png" {
		t.Fatalf("同名不应覆盖: %d %v", code, doc)
	}
	code, doc = save(`{"book":"插图书","number":5,"name":"第5章-自带章号","dataUrl":"`+dataURL+`"}`, "")
	if code != 200 || doc["rel"] != "插图/第5章-自带章号.png" {
		t.Fatalf("自带章号的名字不应再套前缀: %d %v", code, doc)
	}
	code, doc = save(`{"book":"插图书","number":3,"name":" ../../evil<>: ","dataUrl":"`+dataURL+`"}`, "")
	if code != 200 || doc["rel"] != "插图/第03章-evil.png" {
		t.Fatalf("名字应清洗成 evil 并留在插图目录内: %d %v", code, doc)
	}
	code, doc = save(`{"book":"插图书","number":3,"name":"CON","dataUrl":"`+dataURL+`"}`, "")
	if code != 200 || !strings.HasPrefix(doc["rel"].(string), "插图/第03章-插图-") {
		t.Fatalf("Windows 保留名应回默认名: %d %v", code, doc)
	}
	code, doc = save(`{"book":"插图书","dataUrl":"`+dataURL+`"}`, "")
	if code != 200 || !strings.HasPrefix(doc["rel"].(string), "插图/插图-") {
		t.Fatalf("不给名字应落默认名: %d %v", code, doc)
	}
	for _, body := range []string{
		`{"book":"没有这本书","dataUrl":"` + dataURL + `"}`,
		`{"book":"插图书","dataUrl":"data:text/plain;base64,aGVsbG8="}`,
		`{"book":"插图书","dataUrl":"data:image/png;base64,aGVsbG8="}`,
	} {
		if code, doc := post("/api/illustration/save", body, ""); code == 200 {
			t.Fatalf("非法存图不应成功: %s → %v", body[:40], doc)
		}
	}
	_, doc = f.do(t, "GET", "/api/gallery?book="+book, "", "", "")
	images, _ = doc["images"].([]any)
	if len(images) != 8 {
		t.Fatalf("存了 6 张后图册应 8 张: %d %v", len(images), doc["images"])
	}
	// 取图不落日志
	f.getRaw(t, "/api/image?book="+book+"&rel="+url.QueryEscape("插图/封面.png"))
	_, doc = f.do(t, "GET", "/api/logs", "", "", "")
	if strings.Contains(fmt.Sprint(doc["entries"]), "/api/image") {
		t.Fatalf("/api/image 不应落账: %v", doc["entries"])
	}
}
