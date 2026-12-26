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
		"1/1",              // 图10-1 唯一引用存在
		"0/1（缺 1）",      // fig10_2 缺
		"未挂题注", "orphan.png",
	} {
		if !strings.Contains(out, want) {
			t.Fatalf("台账应含 %q:\n%s", want, out)
		}
	}
	if !strings.Contains(out, "1 处引用指向不存在的文件") && !strings.Contains(out, "缺 1") {
		t.Fatalf("缺图提示: %s", out)
	}
	// 图齐场景 → 核验通过行。
	ok := filepath.Join(chDir, "ch11.md")
	if err := os.WriteFile(ok, []byte("图10-3 全齐\n\n![全齐](图件/fig10_1.png)\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err = tool.Execute(context.Background(), json.RawMessage(`{"paths":[` + jsonMarshal(ch) + `,` + jsonMarshal(ok) + `]}`))
	if err != nil {
		t.Fatalf("多章: %v", err)
	}
	if !strings.Contains(out, "图10-3") {
		t.Fatalf("多章合并应含第二文件题注:\n%s", out)
	}
}
