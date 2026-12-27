package costtools

// v5_cadask_test.go — cad_ask 对非图纸文件的报错口径一致（2026-12-27 造价场自测
// fbmy5gvyim-0：docx 报「仅支持 .dwg/.dxf/.pdf」，真传 PDF 又说「PDF 暂不支持」）。

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCadAskNonDrawingWordingConsistent(t *testing.T) {
	v := NewCadAskTool(t.TempDir())
	ctx := context.Background()
	_, err := v.Execute(ctx, json.RawMessage(`{"path":"x.docx","question":"x"}`))
	if err == nil || !strings.Contains(err.Error(), "仅支持 .dwg / .dxf") {
		t.Fatalf("docx 应报「仅支持 .dwg / .dxf」：%v", err)
	}
	if strings.Contains(err.Error(), ".pdf 图纸文件") {
		t.Fatalf("报错不该再把 PDF 列成支持的格式（本工具 PDF 暂不支持）：%v", err)
	}
	pdf := filepath.Join(t.TempDir(), "a.pdf")
	if err := os.WriteFile(pdf, []byte("%PDF-1.4\n%%EOF\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	_, err = v.Execute(ctx, json.RawMessage(`{"path":`+string(mustJSONString(pdf))+`,"question":"x"}`))
	if err == nil || !strings.Contains(err.Error(), "PDF 暂不支持") {
		t.Fatalf("PDF 应报「PDF 暂不支持」：%v", err)
	}
}

func mustJSONString(s string) []byte {
	b, _ := json.Marshal(s)
	return b
}
