package filetools

// filetools_test.go — 综合链路测试（V5 新增，非 V4 原件）：
//   1. GB18030 编码文件 → read_file 读 → edit_file 改 → 重读验证编码保持
//     （readFileEncoded/Encode 成对、atomicWriteEncoded 不静默重编码为 UTF-8）；
//   2. CRLF 文件对裸 LF 锚点的行尾无关匹配（替换块沿用 CRLF、未触及区域
//     原字节不动）。

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// TestComprehensiveGB18030ReadEditKeepsEncoding GB18030 全链路：读（解码）
// → 改（精确替换）→ 写（回编码）。写后原始字节必须仍是 GB18030、解码文本
// 同时含原中文与替换后的 ASCII 词——「GB18030/UTF-16 文件绝不被静默重编码」
// 的端到端保证（V4 Description 的能力承诺）。
func TestComprehensiveGB18030ReadEditKeepsEncoding(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "清单.txt")
	// 「对象、范围与边界」（V4 readfile_encoding_test.go 同款字节）+ ASCII 行。
	gbHead := []byte{0xB6, 0xD4, 0xCF, 0xF3, 0xA1, 0xA2, 0xB7, 0xB6, 0xCE, 0xA7, 0xD3, 0xEB, 0xB1, 0xDF, 0xBD, 0xE7}
	raw := append([]byte{}, gbHead...)
	raw = append(raw, []byte("\nalpha line\nsecond\n")...)
	if err := os.WriteFile(path, raw, 0o644); err != nil {
		t.Fatal(err)
	}

	// 1) read_file：GB18030 解码为可读文本。
	out, err := NewReadFileTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"清单.txt","line_numbers":false}`))
	if err != nil {
		t.Fatalf("read_file: %v", err)
	}
	if !strings.Contains(out, "对象、范围与边界") || !strings.Contains(out, "alpha line") {
		t.Fatalf("read_file 应解码 GB18030 中文，got %q", clip(out, 120))
	}

	// 2) edit_file：改 ASCII 词（GB18030 与 UTF-8 中字节相同的形态）。
	if _, err := NewEditFileTool(dir).Execute(context.Background(), mustArgs(t, map[string]any{
		"path": path, "old_string": "alpha", "new_string": "beta",
	})); err != nil {
		t.Fatalf("edit_file: %v", err)
	}

	// 3) 重读原始字节：编码必须保持 GB18030（≠ UTF-8），解码文本含替换结果。
	after, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	kind, _ := Detect(after)
	if kind != GB18030 {
		t.Fatalf("edit_file 后编码应保持 GB18030，got %v（UTF-8=%d GB18030=%d）", kind, int(UTF8), int(GB18030))
	}
	decoded := string(Decode(after, kind))
	if !strings.Contains(decoded, "beta line") || !strings.Contains(decoded, "对象、范围与边界") {
		t.Fatalf("改后解码文本应含替换词与原中文，got %q", decoded)
	}
	// 反证：UTF-8 形态的中文与 GB18030 字节必然不同——文件确实没被重编码。
	if string(after) == "对象、范围与边界\nbeta line\nsecond\n" {
		t.Fatalf("文件被静默重编码为 UTF-8：%q", after)
	}
}

// TestComprehensiveCRLFFileLFAnchor V5 简报指定场景：CRLF 文件、锚点写裸 LF。
// 行尾无关匹配命中；替换块沿用 CRLF；未触及区域原字节不动（不混行尾）。
func TestComprehensiveCRLFFileLFAnchor(t *testing.T) {
	dir := t.TempDir()
	path := writeTemp(t, dir, "crlf-doc.md",
		"# 标题\r\n\r\n第一段保持不动\r\nalpha\r\nbeta\r\n\r\n尾段保持不动\r\n")
	out, err := NewEditFileTool(dir).Execute(context.Background(), mustArgs(t, map[string]any{
		"path": path, "old_string": "alpha\nbeta", "new_string": "ALPHA\nBETA",
	}))
	if err != nil {
		t.Fatalf("裸 LF 锚点对 CRLF 文件应命中: %v", err)
	}
	if !strings.Contains(out, "CRLF 行尾") {
		t.Fatalf("回执应说明行尾换算: %s", out)
	}
	got := mustRead(t, path)
	want := "# 标题\r\n\r\n第一段保持不动\r\nALPHA\r\nBETA\r\n\r\n尾段保持不动\r\n"
	if got != want {
		t.Fatalf("替换块应沿用 CRLF 且未触及区域原字节不动:\n got %q\nwant %q", got, want)
	}
	// 反向：LF 文件对 CRLF 锚点同样命中，替换块沿用 LF。
	lfPath := writeTemp(t, dir, "lf-doc.md", "x\nold\nline\nz\n")
	if _, err := NewEditFileTool(dir).Execute(context.Background(), mustArgs(t, map[string]any{
		"path": lfPath, "old_string": "old\r\nline", "new_string": "new",
	})); err != nil {
		t.Fatalf("CRLF 锚点对 LF 文件应命中: %v", err)
	}
	if got := mustRead(t, lfPath); got != "x\nnew\nz\n" {
		t.Fatalf("LF 文件替换块应沿用 LF: %q", got)
	}
}
