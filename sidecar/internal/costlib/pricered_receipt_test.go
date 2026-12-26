package costlib

// pricered_receipt_test.go — 演练回执落盘的回归（2026-12-26 审计 p10 #17/#5）：
//   - A14 落盘文件名秒级时间戳，同秒连发第二次直接盖掉第一份全量 JSON；
//   - A5 回执文案/注释里的落盘开关名必须与真参数 export_receipt 一致——此前
//     写 export=true，模型照传会被当未知键静默忽略（export 是 import_status
//     的另一个不同义参数）。

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"gaea-sidecar/internal/workcost"
)

func TestClDumpDryRunReceiptNoSameSecondOverwrite(t *testing.T) {
	dir := t.TempDir()
	// 预置「本秒」的旧回执当哨兵：修复前本次落盘会原路盖掉它。
	sentinel := filepath.Join(dir, ".gaea", "work", "receipts", "import-dryrun-"+time.Now().Format("20060102-150405")+".json")
	if err := os.MkdirAll(filepath.Dir(sentinel), 0o755); err != nil {
		t.Fatalf("建目录失败: %v", err)
	}
	if err := os.WriteFile(sentinel, []byte("sentinel"), 0o644); err != nil {
		t.Fatalf("写哨兵失败: %v", err)
	}
	b := &workcost.ProjectBundle{Project: "测试"}
	p := clDumpDryRunReceipt(dir, "x.xlsx", b, nil, nil, nil, nil)
	if p == "" {
		t.Fatalf("应落盘成功")
	}
	if p == sentinel {
		t.Fatalf("同秒第二次演练应另落新文件，不应复用同一文件名（得到 %q）", p)
	}
	raw, err := os.ReadFile(sentinel)
	if err != nil || string(raw) != "sentinel" {
		t.Fatalf("旧回执被覆盖（时间戳撞名）: %v", err)
	}
}

// TestDryRunExportParamNameCaliber 按源码冻结口径：library.go 与 pricered.go
// 里的「全量落盘」开关名只能是 export_receipt（json tag，library.go ExportReceipt）。
func TestDryRunExportParamNameCaliber(t *testing.T) {
	_, thisFile, _, _ := runtime.Caller(0)
	for _, name := range []string{"library.go", "pricered.go"} {
		raw, err := os.ReadFile(filepath.Join(filepath.Dir(thisFile), name))
		if err != nil {
			t.Fatalf("读源文件 %s 失败（本测试按源码冻结口径）: %v", name, err)
		}
		if strings.Contains(string(raw), "export=true") {
			t.Fatalf("%s 仍把落盘开关写成 export=true——真参数是 export_receipt，模型照传会被当未知键忽略", name)
		}
	}
}
