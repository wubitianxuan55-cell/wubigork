package docmd

// soffice_batch_test.go — 2026-12-27 四场工具自测 B2：批量转 PDF 的回归钉。
// 全程打桩（pdfFindSoffice / pdfRunSoffice / pdfSingleConvert），不真拉 LibreOffice。

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type batchStub struct {
	calls    int   // soffice 进程调用次数
	singles  int   // 单文件兜底调用次数
	batchErr error // 批量调用返回的进程级错误（仍按出件判定）
	bad      map[string]bool
	singleOK map[string]bool // 单文件兜底时能成的（模拟「批量被带崩、单跑能过」）
	lastArgs []string
}

func (s *batchStub) install(t *testing.T) {
	t.Helper()
	oldFind, oldRun, oldSingle := pdfFindSoffice, pdfRunSoffice, pdfSingleConvert
	pdfFindSoffice = func() string { return "soffice-stub" }
	pdfRunSoffice = func(_ string, args []string, _ int) error {
		s.calls++
		s.lastArgs = args
		if s.batchErr != nil {
			return s.batchErr // 进程级失败：一份都不出
		}
		out := args[indexOf(args, "--outdir")+1]
		for _, a := range args[indexOf(args, "--outdir")+2:] {
			if s.bad[filepath.Base(a)] {
				continue
			}
			_ = os.WriteFile(filepath.Join(out, pdfBatchStem(a)+".pdf"), []byte("pdf"), 0o644)
		}
		return s.batchErr
	}
	pdfSingleConvert = func(src, dst string) error {
		s.singles++
		if s.bad[filepath.Base(src)] && !s.singleOK[filepath.Base(src)] {
			return fmt.Errorf("单文件也转不了：%s", filepath.Base(src))
		}
		return os.WriteFile(dst, []byte("pdf"), 0o644)
	}
	t.Cleanup(func() { pdfFindSoffice, pdfRunSoffice, pdfSingleConvert = oldFind, oldRun, oldSingle })
}

func indexOf(xs []string, x string) int {
	for i, v := range xs {
		if v == x {
			return i
		}
	}
	return -1
}

func batchItems(t *testing.T, n int) ([]PdfBatchItem, string) {
	t.Helper()
	root := t.TempDir()
	items := make([]PdfBatchItem, 0, n)
	for i := 0; i < n; i++ {
		src := filepath.Join(root, "src", fmt.Sprintf("批%02d.docx", i))
		_ = os.MkdirAll(filepath.Dir(src), 0o755)
		_ = os.WriteFile(src, []byte("x"), 0o644)
		items = append(items, PdfBatchItem{Src: src, Dst: filepath.Join(root, "pdf", fmt.Sprintf("批%02d.pdf", i))})
	}
	return items, root
}

// TestConvertToPdfBatchOneProcess 20 份文件=1 次 soffice 调用（此前逐文件 20 次），
// 全部出件，结果按入参顺序。
func TestConvertToPdfBatchOneProcess(t *testing.T) {
	stub := &batchStub{bad: map[string]bool{}, singleOK: map[string]bool{}}
	stub.install(t)
	items, _ := batchItems(t, 20)
	ok, fails := ConvertToPdfBatch(items)
	if len(fails) != 0 || len(ok) != 20 {
		t.Fatalf("ok=%d fails=%v", len(ok), fails)
	}
	if stub.calls != 1 || stub.singles != 0 {
		t.Fatalf("应一次 soffice 进程转完: calls=%d singles=%d", stub.calls, stub.singles)
	}
	// 命令行形态：独立 profile + headless + convert-to pdf + outdir + 全部源文件。
	args := stub.lastArgs
	if !strings.HasPrefix(args[0], "-env:UserInstallation=") || indexOf(args, "--headless") < 0 ||
		indexOf(args, "--convert-to") < 0 || args[indexOf(args, "--convert-to")+1] != "pdf" {
		t.Fatalf("soffice 参数形态不对: %v", args)
	}
	if got := len(args) - (indexOf(args, "--outdir") + 2); got != 20 {
		t.Fatalf("一次调用应带 20 个源文件，实际 %d", got)
	}
	for i, it := range items {
		if ok[i].Src != it.Src {
			t.Fatalf("结果顺序应按入参: #%d %s", i, ok[i].Src)
		}
		if _, err := os.Stat(it.Dst); err != nil {
			t.Fatalf("产物不存在: %s", it.Dst)
		}
	}
}

// TestConvertToPdfBatchSameStemSeparateRounds 同基名文件分两轮——soffice 按源文件名
// 出件，同一轮里会互相覆盖。
func TestConvertToPdfBatchSameStemSeparateRounds(t *testing.T) {
	stub := &batchStub{bad: map[string]bool{}, singleOK: map[string]bool{}}
	stub.install(t)
	root := t.TempDir()
	var items []PdfBatchItem
	for _, d := range []string{"甲", "乙"} {
		src := filepath.Join(root, d, "报告.docx")
		_ = os.MkdirAll(filepath.Dir(src), 0o755)
		_ = os.WriteFile(src, []byte(d), 0o644)
		items = append(items, PdfBatchItem{Src: src, Dst: filepath.Join(root, "pdf", d+".pdf")})
	}
	ok, fails := ConvertToPdfBatch(items)
	if len(fails) != 0 || len(ok) != 2 {
		t.Fatalf("ok=%d fails=%v", len(ok), fails)
	}
	// 两份同基名 → 两轮，每轮只剩 1 份 → 走单文件口；绝不塞进同一次调用。
	if stub.calls != 0 || stub.singles != 2 {
		t.Fatalf("同基名应分两轮: calls=%d singles=%d", stub.calls, stub.singles)
	}
	for _, it := range items {
		if _, err := os.Stat(it.Dst); err != nil {
			t.Fatalf("产物不存在: %s", it.Dst)
		}
	}
	// 混合：5 份里两份同基名 → 3 轮（4 / 1 / 1）：1 次批量 + 2 次单文件。
	stub.calls, stub.singles = 0, 0
	items5, _ := batchItems(t, 4)
	dup := filepath.Join(root, "丙", "批00.docx")
	_ = os.MkdirAll(filepath.Dir(dup), 0o755)
	_ = os.WriteFile(dup, []byte("x"), 0o644)
	items5 = append(items5, PdfBatchItem{Src: dup, Dst: filepath.Join(root, "pdf5", "dup.pdf")})
	if ok, fails := ConvertToPdfBatch(items5); len(ok) != 5 || len(fails) != 0 {
		t.Fatalf("混合分轮: ok=%d fails=%v", len(ok), fails)
	}
	if stub.calls != 1 || stub.singles != 1 {
		t.Fatalf("混合应 1 次批量 + 1 次单文件: calls=%d singles=%d", stub.calls, stub.singles)
	}
}

// TestConvertToPdfBatchOneBadIsolated 5 份里 1 份坏：一次批量 + 一次单文件归因，
// 坏的带自己的错误，其余不受影响。
func TestConvertToPdfBatchOneBadIsolated(t *testing.T) {
	stub := &batchStub{bad: map[string]bool{"批03.docx": true}, singleOK: map[string]bool{}}
	stub.install(t)
	items, _ := batchItems(t, 5)
	ok, fails := ConvertToPdfBatch(items)
	if len(ok) != 4 || len(fails) != 1 {
		t.Fatalf("ok=%d fails=%v", len(ok), fails)
	}
	if !strings.Contains(fails[0].Src, "批03") || !strings.Contains(fails[0].Err.Error(), "批03") {
		t.Fatalf("失败应点名坏文件与原因: %+v", fails[0])
	}
	if stub.calls != 1 || stub.singles != 1 {
		t.Fatalf("calls=%d singles=%d（应 1+1）", stub.calls, stub.singles)
	}
}

// TestConvertToPdfBatchProcessErrorBisects 批量调用整体失败（进程级错误、一份都
// 没出）→ 二分重跑；单文件能成的都成，调用次数有界。
func TestConvertToPdfBatchProcessErrorBisects(t *testing.T) {
	stub := &batchStub{bad: map[string]bool{}, singleOK: map[string]bool{}, batchErr: errors.New("soffice crashed")}
	stub.install(t)
	items, _ := batchItems(t, 4)
	ok, fails := ConvertToPdfBatch(items)
	if len(fails) != 0 || len(ok) != 4 {
		t.Fatalf("ok=%d fails=%v", len(ok), fails)
	}
	// 4 → 2+2 → 1×4：批量 3 次 + 单文件 4 次。
	if stub.calls != 3 || stub.singles != 4 {
		t.Fatalf("calls=%d singles=%d（应 3+4）", stub.calls, stub.singles)
	}
}

// TestConvertToPdfBatchAllBad 全坏：每份都有自己的错误，调用次数不炸。
func TestConvertToPdfBatchAllBad(t *testing.T) {
	stub := &batchStub{bad: map[string]bool{"批00.docx": true, "批01.docx": true, "批02.docx": true}, singleOK: map[string]bool{}}
	stub.install(t)
	items, _ := batchItems(t, 3)
	ok, fails := ConvertToPdfBatch(items)
	if len(ok) != 0 || len(fails) != 3 {
		t.Fatalf("ok=%d fails=%v", len(ok), fails)
	}
	for _, f := range fails {
		if !strings.Contains(f.Err.Error(), "单文件也转不了") {
			t.Fatalf("全坏时每份应带自己的错误: %+v", f)
		}
	}
	if stub.calls+stub.singles > 2*len(items)+2 {
		t.Fatalf("调用次数应有界: calls=%d singles=%d", stub.calls, stub.singles)
	}
}

func TestConvertToPdfBatchNoSoffice(t *testing.T) {
	oldFind, oldRun, oldSingle := pdfFindSoffice, pdfRunSoffice, pdfSingleConvert
	pdfFindSoffice = func() string { return "" }
	t.Cleanup(func() { pdfFindSoffice, pdfRunSoffice, pdfSingleConvert = oldFind, oldRun, oldSingle })
	items, _ := batchItems(t, 2)
	ok, fails := ConvertToPdfBatch(items)
	if len(ok) != 0 || len(fails) != 2 {
		t.Fatalf("ok=%d fails=%v", len(ok), fails)
	}
	for _, f := range fails {
		if !strings.Contains(f.Err.Error(), "未找到 LibreOffice") {
			t.Fatalf("缺 LibreOffice 应如实报: %+v", f)
		}
	}
}

func TestPdfBatchTimeout(t *testing.T) {
	cases := map[int]int{1: 180, 2: 200, 5: 260, 20: 540, 50: 540}
	for n, want := range cases {
		if got := pdfBatchTimeout(n); got != want {
			t.Errorf("timeout(%d)=%d want %d", n, got, want)
		}
	}
}

func TestPdfBatchRoundsOrder(t *testing.T) {
	root := t.TempDir()
	mk := func(d, name string) PdfBatchItem {
		return PdfBatchItem{Src: filepath.Join(root, d, name), Dst: filepath.Join(root, "o", d+".pdf")}
	}
	items := []PdfBatchItem{mk("a", "x.docx"), mk("b", "报告.docx"), mk("c", "x.pptx"), mk("d", "报告.xlsx")}
	rounds := pdfBatchRounds(items)
	if len(rounds) != 2 || len(rounds[0]) != 2 || len(rounds[1]) != 2 {
		t.Fatalf("分轮不对: %v", rounds)
	}
	// 位次保留：第 0、1 个在第一轮，第 2、3 个在第二轮。
	if rounds[0][0].pos != 0 || rounds[0][1].pos != 1 || rounds[1][0].pos != 2 || rounds[1][1].pos != 3 {
		t.Fatalf("位次应按入参: %v", rounds)
	}
}
