package filetools

// editfile_audit_test.go — edit_file 2026-12-27 审计回归钉（本批修复的行为）：
//   - 二进制拒绝：解码后前 8192 字节含 NUL → 报错含 binary file，文件字节不变；
//   - insert 多锚点：报错含「insert 锚点在文件里出现 N 处，须唯一」，不再指引
//     replace_all（insert 不支持它）；
//   - insert/append 的新内容按文件行尾换算：CRLF 文件里不得混进裸 LF；
//   - 三种模式的回执文案与字节数（replace 的 +X/-Y、insert 的 bytes inserted、
//     append 的 appended N bytes——append 曾把字节数当次数、insert 曾把锚点当
//     被替换文本，两个数全错）。

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// TestEditFileBinaryRefused 二进制拒绝：NUL 在前 8192 字节内 → 拒绝且字节不变。
func TestEditFileBinaryRefused(t *testing.T) {
	ws := t.TempDir()
	path := filepath.Join(ws, "blob.bin")
	// 二进制头部（含 NUL）+ 若无拦截就会被改中的 ASCII needle。
	var raw []byte
	raw = append(raw, 0x4D, 0x5A, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00) // MZ 头
	raw = append(raw, make([]byte, 16)...)                            // 更多 NUL
	raw = append(raw, []byte("needle-HERE\nmore bytes\n")...)
	if err := os.WriteFile(path, raw, 0o644); err != nil {
		t.Fatal(err)
	}
	e := NewEditFileTool(ws)
	_, err := e.Execute(bg(), mustArgs(t, map[string]any{
		"path": path, "old_string": "needle-HERE", "new_string": "REWRITTEN",
	}))
	if err == nil || !strings.Contains(err.Error(), "binary file") {
		t.Fatalf("二进制文件应被拒（binary file）: %v", err)
	}
	after, rerr := os.ReadFile(path)
	if rerr != nil {
		t.Fatal(rerr)
	}
	if string(after) != string(raw) {
		t.Fatalf("拒绝后文件字节应不变:\n got % x\nwant % x", after, raw)
	}
	// 边界对照：NUL 在 8192 字节窗口之外的文本文件不拦（ needle 在窗口外，
	// 正常改）。
	tail := filepath.Join(ws, "tail.txt")
	var big []byte
	big = append(big, []byte(strings.Repeat("x", 9000))...)
	big = append(big, 0x00) // 第 9001 字节：窗口外
	big = append(big, []byte("needle\n")...)
	if err := os.WriteFile(tail, big, 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := e.Execute(bg(), mustArgs(t, map[string]any{
		"path": tail, "old_string": "needle", "new_string": "REWRITTEN",
	})); err != nil {
		t.Fatalf("NUL 在 8192 窗口外不应按二进制拒: %v", err)
	}
}

// TestEditFileInsertMultiAnchorError insert 锚点出现多处：报错点名处数并说明
// 须唯一；不再指引 replace_all（insert 不支持它）。文件不得被改。
func TestEditFileInsertMultiAnchorError(t *testing.T) {
	ws := t.TempDir()
	path := writeTemp(t, ws, "multi.md", "## 一节\n\n正文甲。\n\n## 一节\n\n正文乙。\n\n## 一节\n\n正文丙。\n")
	e := NewEditFileTool(ws)
	_, err := e.Execute(bg(), mustArgs(t, map[string]any{
		"path": path, "mode": "insert_before",
		"old_string": "## 一节", "new_string": "## 零节\n",
	}))
	if err == nil {
		t.Fatal("insert 锚点多处应报错")
	}
	msg := err.Error()
	if !strings.Contains(msg, "insert 锚点在文件里出现 3 处，须唯一") {
		t.Fatalf("报错应点名「出现 3 处，须唯一」: %v", err)
	}
	if strings.Contains(msg, "replace_all:true") {
		t.Fatalf("insert 报错不应再指引 replace_all:true: %v", err)
	}
	// 拒绝后文件零变化。
	if got := mustRead(t, path); got != "## 一节\n\n正文甲。\n\n## 一节\n\n正文乙。\n\n## 一节\n\n正文丙。\n" {
		t.Fatalf("拒绝后文件应零变化: %q", got)
	}
	// insert_after 同款。
	_, err = e.Execute(bg(), mustArgs(t, map[string]any{
		"path": path, "mode": "insert_after",
		"old_string": "## 一节", "new_string": "x",
	}))
	if err == nil || !strings.Contains(err.Error(), "须唯一") {
		t.Fatalf("insert_after 多锚点同款报错: %v", err)
	}
	// 唯一锚点照常插入（正向对照）。
	if _, err := e.Execute(bg(), mustArgs(t, map[string]any{
		"path": path, "mode": "insert_before",
		"old_string": "正文乙。", "new_string": "插入段\n",
	})); err != nil {
		t.Fatalf("唯一锚点 insert 应成功: %v", err)
	}
	if got := mustRead(t, path); !strings.Contains(got, "插入段\n正文乙。") {
		t.Fatalf("insert_before 应插在锚点前: %q", got)
	}
}

// TestEditFileInsertCRLFConsistent insert/append 的新内容按文件行尾换算：
// CRLF 文件里 insert_after 一个以 \n 开头的 new_string，结果不得出现裸 LF；
// append_end 同理（审计实测：CRLF 文件混进裸 LF）。
func TestEditFileInsertCRLFConsistent(t *testing.T) {
	ws := t.TempDir()
	e := NewEditFileTool(ws)
	bareLF := func(s string) int { return strings.Count(s, "\n") - strings.Count(s, "\r\n") }

	// insert_after：锚点后整段插入（new_string 以裸 \n 开头——典型用法）。
	crlfDoc := writeTemp(t, ws, "crlf-ins.md", "## 标题\r\n\r\n第一段\r\n第二段\r\n")
	if _, err := e.Execute(bg(), mustArgs(t, map[string]any{
		"path": crlfDoc, "mode": "insert_after",
		"old_string": "## 标题", "new_string": "\n## 副标题\n副文。\n",
	})); err != nil {
		t.Fatalf("insert_after: %v", err)
	}
	got := mustRead(t, crlfDoc)
	if n := bareLF(got); n != 0 {
		t.Fatalf("CRLF 文件 insert 后不得有裸 LF（%d 处）: %q", n, got)
	}
	if !strings.Contains(got, "## 标题\r\n## 副标题\r\n副文。\r\n") {
		t.Fatalf("插入块应紧跟锚点之后且沿用 CRLF: %q", got)
	}

	// insert_before 同款核对。
	crlfDoc2 := writeTemp(t, ws, "crlf-ins2.md", "甲\r\n乙\r\n")
	if _, err := e.Execute(bg(), mustArgs(t, map[string]any{
		"path": crlfDoc2, "mode": "insert_before",
		"old_string": "乙", "new_string": "前插\n两行\n",
	})); err != nil {
		t.Fatalf("insert_before: %v", err)
	}
	got2 := mustRead(t, crlfDoc2)
	if n := bareLF(got2); n != 0 {
		t.Fatalf("CRLF 文件 insert_before 后不得有裸 LF（%d 处）: %q", n, got2)
	}
	if got2 != "甲\r\n前插\r\n两行\r\n乙\r\n" {
		t.Fatalf("insert_before 块应沿用 CRLF: %q", got2)
	}

	// append_end：文件不以换行收尾 → 自动补换行按文件行尾（文件里探测到 CRLF
	// 即按 CRLF）；追加块换算 CRLF。
	crlfDoc3 := writeTemp(t, ws, "crlf-app.md", "首段\r\n末段无换行")
	if _, err := e.Execute(bg(), mustArgs(t, map[string]any{
		"path": crlfDoc3, "mode": "append_end", "new_string": "追A\n追B\n",
	})); err != nil {
		t.Fatalf("append_end: %v", err)
	}
	got3 := mustRead(t, crlfDoc3)
	if n := bareLF(got3); n != 0 {
		t.Fatalf("CRLF 文件 append_end 后不得有裸 LF（%d 处）: %q", n, got3)
	}
	if got3 != "首段\r\n末段无换行\r\n追A\r\n追B\r\n" {
		t.Fatalf("append_end 应补 CRLF 并换算块行尾: %q", got3)
	}

	// 正向对照：LF 文件里 insert 用 LF，不引入 CR。
	lfDoc := writeTemp(t, ws, "lf-ins.md", "甲\n乙\n")
	if _, err := e.Execute(bg(), mustArgs(t, map[string]any{
		"path": lfDoc, "mode": "insert_after", "old_string": "甲", "new_string": "\n插入\n",
	})); err != nil {
		t.Fatalf("LF insert_after: %v", err)
	}
	if got := mustRead(t, lfDoc); got != "甲\n插入\n\n乙\n" || strings.Contains(got, "\r") {
		t.Fatalf("LF 文件 insert 应插在锚点后且保持 LF: %q", got)
	}
}

// TestEditFileReceiptTexts 三种模式的回执文案与字节数（2026-12-27 审计：
// append 曾把字节数当次数、insert 曾把锚点当被替换文本）。
func TestEditFileReceiptTexts(t *testing.T) {
	ws := t.TempDir()
	e := NewEditFileTool(ws)

	// replace：edited <path>: N occurrence(s) replaced (+X/-Y bytes)。
	path := writeTemp(t, ws, "r.txt", "alpha beta gamma\n")
	out, err := e.Execute(bg(), mustArgs(t, map[string]any{
		"path": path, "old_string": "alpha", "new_string": "β",
	}))
	if err != nil {
		t.Fatal(err)
	}
	// β 是 2 字节 UTF-8；alpha 5 字节。
	want := "edited " + path + ": 1 occurrence(s) replaced (+2/-5 bytes)"
	if !strings.Contains(out, want) {
		t.Fatalf("replace 回执应含字节数对比:\n got %s\nwant %s", out, want)
	}
	// replace_all 两处：N=2、字节翻倍。
	path2 := writeTemp(t, ws, "r2.txt", "alpha X alpha\n")
	out, err = e.Execute(bg(), mustArgs(t, map[string]any{
		"path": path2, "old_string": "alpha", "new_string": "AB", "replace_all": true,
	}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "2 occurrence(s) replaced (+4/-10 bytes)") {
		t.Fatalf("replace_all 回执应汇总处数与字节: %s", out)
	}

	// insert_before：edited <path>: insert_before anchor, N bytes inserted。
	path3 := writeTemp(t, ws, "i.txt", "甲\n乙\n")
	out, err = e.Execute(bg(), mustArgs(t, map[string]any{
		"path": path3, "mode": "insert_before",
		"old_string": "乙", "new_string": "插\n",
	}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "edited "+path3+": insert_before anchor, 4 bytes inserted") {
		t.Fatalf("insert_before 回执应给插入字节数（中文 2 字×2）: %s", out)
	}
	// insert_after。
	out, err = e.Execute(bg(), mustArgs(t, map[string]any{
		"path": path3, "mode": "insert_after",
		"old_string": "乙", "new_string": "\n附",
	}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "edited "+path3+": insert_after anchor, 4 bytes inserted") {
		t.Fatalf("insert_after 回执应给插入字节数: %s", out)
	}

	// append_end：appended N bytes to end of <path>，N 含自动补的换行。
	path4 := writeTemp(t, ws, "a.txt", "head") // 无尾换行 → 自动补 \n（1 字节）
	out, err = e.Execute(bg(), mustArgs(t, map[string]any{
		"path": path4, "mode": "append_end", "new_string": "tail",
	}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "appended 5 bytes to end of "+path4) {
		t.Fatalf("append_end 回执应给含自动换行的字节数（1+4）: %s", out)
	}
	if got := mustRead(t, path4); got != "head\ntail" {
		t.Fatalf("append_end 落盘内容: %q", got)
	}
	// 文件已有尾换行：不再补，N 就是块字节数。
	path5 := writeTemp(t, ws, "a2.txt", "head\n")
	out, err = e.Execute(bg(), mustArgs(t, map[string]any{
		"path": path5, "mode": "append_end", "new_string": "tail\n",
	}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "appended 5 bytes to end of "+path5) {
		t.Fatalf("append_end 已有尾换行时 N=块字节数: %s", out)
	}
	if got := mustRead(t, path5); got != "head\ntail\n" {
		t.Fatalf("已有尾换行不得重复补: %q", got)
	}
}
