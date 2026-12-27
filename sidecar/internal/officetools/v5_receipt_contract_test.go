package officetools

// v5_receipt_contract_test.go — 回执契约批（2026-12-27 四场工具自测 A4）的小修回归：
// xlsx_recalc 对非工作簿秒拒（造价场 fbmy5gvygq-0：docx 空转 60 秒后还报「文件被占用」）、
// office_selection 无活动文档的话术（方案场 fbmy5f38nm-0）。

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestXlsxRecalcRejectsNonWorkbookFast(t *testing.T) {
	// 万一预检被绕过，也别真去拉 LibreOffice（这里只验预检本身）。
	t.Setenv("GAEA_RECALC_DISABLE", "1")
	docx := writeMinimalDocx(t)
	// 改名成 .xlsx 也拦：认的是包内容（xl/workbook.xml），不是扩展名。
	data, err := os.ReadFile(docx)
	if err != nil {
		t.Fatal(err)
	}
	fake := filepath.Join(t.TempDir(), "伪装.xlsx")
	if err := os.WriteFile(fake, data, 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewXlsxRecalcTool(t.TempDir(), nil)
	call := func(p string) error {
		_, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(p)+`}`))
		return err
	}
	for name, p := range map[string]string{"docx": docx, "docx 改名 .xlsx": fake} {
		start := time.Now()
		err := call(p)
		if err == nil || !strings.Contains(err.Error(), "只重算 Excel 工作簿") || !strings.Contains(err.Error(), "没做重算") {
			t.Fatalf("%s：应报「只重算 Excel 工作簿、没做重算」，得到：%v", name, err)
		}
		if strings.Contains(err.Error(), "占用") || strings.Contains(err.Error(), "超时") {
			t.Fatalf("%s：话术不该把人引去排查占用：%v", name, err)
		}
		if d := time.Since(start); d > 3*time.Second {
			t.Fatalf("%s：应在毫秒级拒绝，实际 %v", name, d)
		}
	}
	// 扩展名对、zip 结构坏了：仍是原来的话术（文件可能没写完整）。
	bad := filepath.Join(t.TempDir(), "坏簿.xlsx")
	if err := os.WriteFile(bad, []byte("not a zip"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := call(bad); err == nil || !strings.Contains(err.Error(), "zip 结构坏了") {
		t.Fatalf("坏 zip 应报「zip 结构坏了」，得到：%v", err)
	}
}

func TestOfficeSelectionNoActiveDocWording(t *testing.T) {
	_, _, err := (&officeComState{}).target("word", "", nil)
	if err == nil || !strings.Contains(err.Error(), "当前没有可操作的 word 文档") ||
		!strings.Contains(err.Error(), "office_open") || !strings.Contains(err.Error(), "doc=") {
		t.Fatalf("无活动文档应说清「没有可操作的文档 + 两条出路」，得到：%v", err)
	}
	if strings.Contains(err.Error(), "需要 app") {
		t.Fatalf("调用方已经给了 app，话术不该再提「需要 app」：%v", err)
	}
}
