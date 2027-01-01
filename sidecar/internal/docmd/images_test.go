package docmd

import (
	"encoding/base64"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestExternalizeDataImages(t *testing.T) {
	const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Wl9sAAAAASUVORK5CYII="
	root := t.TempDir()
	mdDir := filepath.Join(root, "exports")
	assetDir := filepath.Join(mdDir, "方案-assets")
	md := "前文\n\n![工艺流程图](data:image/png;base64," + png + ")\n\n后文"

	// V4 三返回值 → V5 五返回值（[]ImageRef 页码溯源原料，fbmy4gi7eu-0；
	// []SkippedImage 不支持格式跳过汇总，fbmya7tohk-0），断言保持 V4 原样不变。
	out, count, _, _, err := ExternalizeDataImages(md, mdDir, assetDir)
	if err != nil {
		t.Fatal(err)
	}
	if count != 1 {
		t.Fatalf("count=%d, want 1", count)
	}
	if strings.Contains(out, "data:image/") {
		t.Fatalf("data URI 未外置: %s", out)
	}
	if !strings.Contains(out, "![工艺流程图](方案-assets/") {
		t.Fatalf("相对引用未改写: %s", out)
	}
	entries, err := os.ReadDir(assetDir)
	if err != nil || len(entries) != 1 {
		t.Fatalf("sidecar 文件: %v %+v", err, entries)
	}
}

func TestExternalizeDataImagesMalformedFailsClosed(t *testing.T) {
	root := t.TempDir()
	_, _, _, _, err := ExternalizeDataImages(
		"![坏图](data:image/png;base64,not-base64!)",
		root,
		filepath.Join(root, "assets"),
	)
	if err == nil {
		t.Fatal("损坏 data URI 应报错")
	}
}

// fbmya7tohk-0：WDP/EMF 等不受支持格式不再整次失败——跳过该图继续导出，
// 位置留注释标记，按格式聚合计数。
func TestExternalizeDataImagesSkipsUnsupportedFormat(t *testing.T) {
	const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Wl9sAAAAASUVORK5CYII="
	// WDP（JPEG XR）魔数头：00 00 00 0C 'jX R ' 0D 0A 87 0A + 补尾
	wdpRaw := []byte{0x00, 0x00, 0x00, 0x0C, 0x6A, 0x58, 0x52, 0x20, 0x0D, 0x0A, 0x87, 0x0A, 0x01, 0x02, 0x03, 0x04}
	// EMF：offset 40 处签名 " EMF"（0x464D4520 小端）
	emfRaw := make([]byte, 44)
	emfRaw[40], emfRaw[41], emfRaw[42], emfRaw[43] = 0x20, 0x45, 0x4D, 0x46
	root := t.TempDir()
	mdDir := filepath.Join(root, "exports")
	assetDir := filepath.Join(mdDir, "方案-assets")
	md := "![](data:image/png;base64," + png + ")\n\n" +
		"![](data:image/vnd.ms-photo;base64," + base64.StdEncoding.EncodeToString(wdpRaw) + ")\n\n" +
		"![](data:image/x-emf;base64," + base64.StdEncoding.EncodeToString(emfRaw) + ")\n\n后文"

	out, count, refs, skipped, err := ExternalizeDataImages(md, mdDir, assetDir)
	if err != nil {
		t.Fatal(err)
	}
	if count != 1 {
		t.Fatalf("count=%d, want 1（只有 PNG 导出）", count)
	}
	if len(refs) != 1 {
		t.Fatalf("refs=%d, want 1", len(refs))
	}
	if strings.Contains(out, "data:image/") {
		t.Fatalf("不支持图的 data URI 应被整段替换: %s", out)
	}
	if !strings.Contains(out, "WDP(JPEG XR)") || !strings.Contains(out, "EMF") {
		t.Fatalf("跳过标记缺格式说明: %s", out)
	}
	if len(skipped) != 2 {
		t.Fatalf("skipped=%+v, want 2 组", skipped)
	}
	if skipped[0].Kind != "EMF" || skipped[0].Count != 1 || skipped[1].Kind != "WDP(JPEG XR)" || skipped[1].Count != 1 {
		t.Fatalf("skipped 内容/顺序: %+v", skipped)
	}
}
