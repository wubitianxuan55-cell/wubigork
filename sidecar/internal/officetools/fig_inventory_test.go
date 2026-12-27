// fig_inventory_test.go — 图件台账工具回归（2026-12-26 夜间自进化批）：题注收集、
// 相对路径解析（从章节目录出发）、存在性（真 PNG 像素读数/缺文件）、未挂题注引用、
// 多章合并。全部落临时目录，最小 PNG 手工拼（8 字节签名 + IHDR）。
package officetools

import (
	"context"
	"encoding/binary"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func tinyPNG(w, h int) []byte {
	png := make([]byte, 33)
	copy(png, []byte{0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A})
	binary.BigEndian.PutUint32(png[8:12], 13)
	copy(png[12:16], "IHDR")
	binary.BigEndian.PutUint32(png[16:20], uint32(w))
	binary.BigEndian.PutUint32(png[20:24], uint32(h))
	png[24] = 8 // 位深
	png[25] = 6 // RGBA
	return png
}

func TestFigInventory(t *testing.T) {
	root := t.TempDir()
	chDir := filepath.Join(root, "编制")
	if err := os.MkdirAll(filepath.Join(chDir, "图件"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(chDir, "图件", "fig10_1.png"), tinyPNG(620, 300), 0o644); err != nil {
		t.Fatal(err)
	}
	ch := filepath.Join(chDir, "ch10.md")
	// 2026-12-27 审计：图引改双向取最近题注——题注上方的图引（orphan.png）归到
	// 下方最近的 图10-1，不再判「未挂题注」（真孤儿=全文件无题注的引用，见 solo）。
	body := "![孤儿图](图件/orphan.png)\n\n## 应急响应\n\n图10-1 应急响应流程图\n\n![应急响应](图件/fig10_1.png)\n\n图10-2 没落盘的图\n\n![还没画](图件/fig10_2.png)"
	if err := os.WriteFile(ch, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewFigInventoryTool(root)
	out, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(ch)+`}`))
	if err != nil {
		t.Fatalf("fig_inventory: %v", err)
	}
	for _, want := range []string{
		"图10-1", "应急响应流程图",
		"图件/fig10_1.png", // 从章节目录出发的相对路径
		"620×300",          // PNG 像素读数
		"1/2（缺 1）",      // 图10-1 两处引用（题注上方 orphan.png 缺 + 下方 fig10_1 在）
		"0/1（缺 1）",      // fig10_2 缺
		"2 处引用指向不存在的文件",
	} {
		if !strings.Contains(out, want) {
			t.Fatalf("台账应含 %q:\n%s", want, out)
		}
	}
	if strings.Contains(out, "未挂题注") {
		t.Fatalf("双向最近题注后，ch10 的图引都该有归属:\n%s", out)
	}
	// 真孤儿：全文件没有任何题注的图引用仍判未挂题注。
	solo := filepath.Join(chDir, "refs.md")
	if err := os.WriteFile(solo, []byte("![孤儿](图件/none.png)\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	// 图齐场景 → 多章合并台账。
	ok := filepath.Join(chDir, "ch11.md")
	if err := os.WriteFile(ok, []byte("图10-3 全齐\n\n![全齐](图件/fig10_1.png)\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err = tool.Execute(context.Background(), json.RawMessage(`{"paths":[` + jsonMarshal(ch) + `,` + jsonMarshal(ok) + `,` + jsonMarshal(solo) + `]}`))
	if err != nil {
		t.Fatalf("多章: %v", err)
	}
	if !strings.Contains(out, "图10-3") {
		t.Fatalf("多章合并应含第二文件题注:\n%s", out)
	}
	if !strings.Contains(out, "未挂题注") || !strings.Contains(out, "none.png") {
		t.Fatalf("无题注文件里的图引用应判未挂题注:\n%s", out)
	}
}

// TestFigInventoryRefTargetParsing：图引带 title / 角括号 / URL 编码时目标解析与
// md_validate 同口径（2026-12-27 审计补漏：此前连 title 一起当路径 stat，必判「缺」）。
func TestFigInventoryRefTargetParsing(t *testing.T) {
	root := t.TempDir()
	figDir := filepath.Join(root, "图件")
	if err := os.MkdirAll(figDir, 0o755); err != nil {
		t.Fatal(err)
	}
	for _, n := range []string{"fig10_1.png", "fig 10_2.png"} {
		if err := os.WriteFile(filepath.Join(figDir, n), tinyPNG(100, 50), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	ch := filepath.Join(root, "ch.md")
	body := "图10-1 带 title\n\n![a](图件/fig10_1.png \"图10-1 流程图\")\n\n" +
		"图10-2 角括号加编码\n\n![b](<图件/fig%2010_2.png> '单引号 title')\n"
	if err := os.WriteFile(ch, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err := NewFigInventoryTool(root).Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(ch)+`}`))
	if err != nil {
		t.Fatalf("fig_inventory: %v", err)
	}
	for _, want := range []string{"图件/fig10_1.png", "图件/fig 10_2.png", "100×50", "1/1"} {
		if !strings.Contains(out, want) {
			t.Errorf("台账应含 %q:\n%s", want, out)
		}
	}
	for _, bad := range []string{"缺 1", `"`, "%20", "未挂题注"} {
		if strings.Contains(out, bad) {
			t.Errorf("台账不应含 %q（目标没剥干净）:\n%s", bad, out)
		}
	}
}
