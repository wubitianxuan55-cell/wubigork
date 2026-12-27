package xlsxedit

// recalc_workbook_check_test.go — CheckWorkbook / Recalc 对非工作簿秒拒（2026-12-27
// 造价场自测 fbmy5gvygq-0）。不起 LibreOffice：脚本缝换成「一碰就败」的桩。

import (
	"archive/zip"
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func writeZipFor(t *testing.T, name string, entries map[string]string) string {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for n, body := range entries {
		w, err := zw.Create(n)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := w.Write([]byte(body)); err != nil {
			t.Fatal(err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	p := filepath.Join(t.TempDir(), name)
	if err := os.WriteFile(p, buf.Bytes(), 0o644); err != nil {
		t.Fatal(err)
	}
	return p
}

type kc struct {
	what, path string
	notWB      bool // ErrRecalcNotWorkbookFile（是 zip 但不是工作簿）
	bad        bool // 只是 ErrRecalcNotWorkbook（zip 结构坏了）
}

func TestCheckWorkbook(t *testing.T) {
	wb := `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"/>`
	cases := []kc{
		{"xlsx 工作簿", writeZipFor(t, "ok.xlsx", map[string]string{"xl/workbook.xml": wb}), false, false},
		{"xlsm 带宏", writeZipFor(t, "a.xlsm", map[string]string{"xl/workbook.xml": wb, "xl/vbaProject.bin": "x"}), false, false},
		{"docx", writeZipFor(t, "a.docx", map[string]string{"word/document.xml": "<w:document/>"}), true, false},
		{"pptx", writeZipFor(t, "a.pptx", map[string]string{"ppt/presentation.xml": "<p/>"}), true, false},
		{"空 zip（改名叫 .xlsx）", writeZipFor(t, "empty.xlsx", nil), true, false},
	}
	raw := filepath.Join(t.TempDir(), "a.xls")
	if err := os.WriteFile(raw, []byte{0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1}, 0o644); err != nil {
		t.Fatal(err)
	}
	cases = append(cases, kc{"旧二进制 .xls", raw, false, true})
	for _, c := range cases {
		err := CheckWorkbook(c.path)
		switch {
		case !c.notWB && !c.bad:
			if err != nil {
				t.Errorf("%s：应通过，得到 %v", c.what, err)
			}
		case c.notWB:
			if !errors.Is(err, ErrRecalcNotWorkbookFile) || !errors.Is(err, ErrRecalcNotWorkbook) {
				t.Errorf("%s：应报 ErrRecalcNotWorkbookFile（且包在 ErrRecalcNotWorkbook 里），得到 %v", c.what, err)
			}
		default:
			if !errors.Is(err, ErrRecalcNotWorkbook) || errors.Is(err, ErrRecalcNotWorkbookFile) {
				t.Errorf("%s：应只报 ErrRecalcNotWorkbook（坏 zip），得到 %v", c.what, err)
			}
		}
	}
}

// TestRecalcNeverReachesScriptForNonWorkbook Recalc 本体对非工作簿在脚本缝之前就退：
// 桩里 t.Fatal，走到即败。
func TestRecalcNeverReachesScriptForNonWorkbook(t *testing.T) {
	prev := runRecalcScript
	runRecalcScript = func(path, profile string) (RecalcReport, error) {
		t.Fatalf("非工作簿不该走到重算脚本：%s", path)
		return RecalcReport{}, nil
	}
	t.Cleanup(func() { runRecalcScript = prev })
	docx := writeZipFor(t, "a.docx", map[string]string{"word/document.xml": "<w:document/>"})
	if os.Getenv(recalcDisableKey) != "" {
		t.Skipf("%s 已置位，Recalc 在预检前就退了", recalcDisableKey)
	}
	_, err := Recalc(docx)
	if !errors.Is(err, ErrRecalcNotWorkbookFile) {
		t.Fatalf("Recalc 应秒拒非工作簿，得到 %v", err)
	}
}
