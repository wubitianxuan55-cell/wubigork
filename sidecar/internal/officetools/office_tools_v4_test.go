// office_tools_v4_test.go — V4 app/office_tools_test.go 的移植批（V4 测试函数
// 名原样保留；只移本包可移的 5 个，其余见台账分片）。与 V4 断言不同处是 V5
// 有意差异，逐处注明：
//   - 相对落点须带工作区锚（workspace 参数 / longdocs.ErrNoWorkspace——V4 靠
//     宿主 gaeaCwd；V5 旁车是常驻进程，2026-12-24 改口径）；
//   - WritePathResolver / PersistWrite / ReadTargeter / VerifyChannelA 验收
//     账本是 V4 宿主访问/验收面，V5 无此层（对应用例登 na，不在本文件）；
//   - 相对 output_path 的越界逃逸（../escape.md）在 V5 无专门报错——绝对路径
//     显式意图直通、带锚相对路径只做拼接，宿主写边界层不迁（该用例撤，注释注明）。
package officetools

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"gaea-sidecar/internal/evidence"
	"github.com/xuri/excelize/v2"
)

// otCtx office_tools 用例共用 context。
func otCtx() context.Context { return context.Background() }

// TestOfficeGenerateDeclaredPathByteExact P1a 裁决验收线：office_generate 声明
// 路径与实际落点逐字节一致 + 证据卡落账（新文件无基线=诚实缺省）。
// （V5 缝：相对 output_path 经 workspace 参数锚定；证据卡 Target V5 是回执
// 显示路径〔相对启动根推不出时=斜杆绝对路径〕，断言按「以声明路径收尾」钉。）
func TestOfficeGenerateDeclaredPathByteExact(t *testing.T) {
	ws := t.TempDir()
	rec := evidence.NewRecorder(ws, "session")
	md := "# 季度总结\n\n正文第一段。"
	args, _ := json.Marshal(map[string]string{
		"markdown": md, "format": "md", "output_path": "报告/季度总结.md",
		"title": "季度总结", "workspace": ws,
	})
	out, err := NewOfficeGenerateTool(rec).Execute(otCtx(), args)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	// 验收线：声明路径与实际落点逐字节一致
	declared := filepath.Join(ws, "报告", "季度总结.md")
	raw, rerr := os.ReadFile(declared)
	if rerr != nil {
		t.Fatalf("声明路径落点不存在: %v（out=%s）", rerr, out)
	}
	if string(raw) != md {
		t.Fatalf("落点内容逐字节不一致: %q", string(raw))
	}
	if !strings.Contains(out, "报告/季度总结.md") {
		t.Fatalf("回执未报告声明路径: %s", out)
	}
	// 证据卡（office_generate，新文件无基线快照）
	recs, lerr := rec.LoadRecords()
	if lerr != nil {
		t.Fatal(lerr)
	}
	var found *evidence.Record
	for i := range recs {
		if recs[i].Tool == "office_generate" {
			found = &recs[i]
		}
	}
	if found == nil {
		t.Fatalf("office_generate 证据卡未落账: %+v", recs)
	}
	if !strings.HasSuffix(filepath.ToSlash(found.Target), "报告/季度总结.md") {
		t.Fatalf("证据卡 Target=%q, want 以声明路径收尾", found.Target)
	}
	if found.BaselineFile != "" {
		t.Fatalf("新文件无基线快照，BaselineFile 应空（诚实缺省）: %q", found.BaselineFile)
	}
}

// TestOfficeGenerateRejectsUndeclaredUnsafeMismatched 无声明 / 扩展名不一致拒绝。
// （V4 的「越界逃逸 ../escape.md → 非法 output_path」用例在 V5 撤：宿主写边界层
// 不迁，绝对路径显式意图直通、带锚相对路径只做拼接——见文件头注记。）
func TestOfficeGenerateRejectsUndeclaredUnsafeMismatched(t *testing.T) {
	ws := t.TempDir()
	tl := NewOfficeGenerateTool(nil)
	cases := []struct {
		name string
		args string
		want string
	}{
		{"缺 output_path", `{"markdown":"x","format":"md"}`, "缺少 output_path"},
		{"扩展名不一致", `{"markdown":"x","format":"md","output_path":"报告/总结.docx","workspace":` + jsonMarshal(ws) + `}`, "不一致"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := tl.Execute(otCtx(), json.RawMessage(tc.args))
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("err=%v, want 含 %q", err, tc.want)
			}
		})
	}
}

// TestDocxApplyAcceptMerge 2026-11-25 办公工具梳理二批 B4：docx_accept 并入
// docx_apply——schema 只必填 path、暴露 accept 布尔（拒绝路径仍留 UI，不暴露
// reject）；两种写法的参数配对在运行期校验，错配给字段名；合法写法越过配对
// 校验走到文件层（目标缺失 fail-loud，而不是配对报错）。
func TestDocxApplyAcceptMerge(t *testing.T) {
	root := t.TempDir()
	var schema struct {
		Required   []string                   `json:"required"`
		Properties map[string]json.RawMessage `json:"properties"`
	}
	raw := NewDocxApplyTool(root, nil).Schema()
	if err := json.Unmarshal(raw, &schema); err != nil {
		t.Fatalf("docx_apply schema 非法 JSON: %v", err)
	}
	if len(schema.Required) != 1 || schema.Required[0] != "path" {
		t.Fatalf("docx_apply required 应只有 path（accept 写法不带替换对），实际 %v", schema.Required)
	}
	for _, k := range []string{"path", "selected_text", "replacement", "accept"} {
		if _, ok := schema.Properties[k]; !ok {
			t.Fatalf("docx_apply schema 缺属性 %q: %s", k, raw)
		}
	}
	if _, ok := schema.Properties["reject"]; ok {
		t.Fatalf("docx_apply schema 不得暴露 reject（拒绝修订留 UI，裁决口径）: %s", raw)
	}

	tl := NewDocxApplyTool(root, nil)
	cases := []struct {
		name string
		args string
		want string
	}{
		{"accept 与替换对混给", `{"path":"a.docx","accept":true,"selected_text":"x","replacement":"y"}`, "accept:true"},
		{"只给 selected_text", `{"path":"a.docx","selected_text":"x"}`, "replacement"},
		{"只给 replacement", `{"path":"a.docx","replacement":"y"}`, "selected_text"},
		{"accept 与 replacement 混给", `{"path":"a.docx","accept":true,"replacement":"y"}`, "accept:true"},
	}
	for _, tc := range cases {
		_, err := tl.Execute(otCtx(), json.RawMessage(tc.args))
		if err == nil || !strings.Contains(err.Error(), tc.want) {
			t.Fatalf("%s: err=%v, want 含 %q", tc.name, err, tc.want)
		}
	}
	// 两条合法写法都应越过参数校验、走到文件层（目标缺失 fail-loud，而不是配对报错）。
	for _, args := range []string{
		`{"path":"不存在.docx","accept":true}`,
		`{"path":"不存在.docx","selected_text":"a","replacement":""}`,
	} {
		_, err := tl.Execute(otCtx(), json.RawMessage(args))
		if err == nil || strings.Contains(err.Error(), "docx_apply:") {
			t.Fatalf("%s: 应到达文件层并 fail-loud，实际 err=%v", args, err)
		}
	}
}

func TestOfficeApplyExecuteTargetsMissingFileFailsLoud(t *testing.T) {
	root := t.TempDir()
	_, err := NewDocxApplyTool(root, nil).Execute(otCtx(),
		json.RawMessage(`{"path":"不存在.docx","selected_text":"a","replacement":"b"}`))
	if err == nil {
		t.Fatal("目标缺失应 fail-loud")
	}
	_, err = NewXlsxApplyTool(root, nil).Execute(otCtx(),
		json.RawMessage(`{"path":"不存在.xlsx","ops_json":"[]"}`))
	if err == nil {
		t.Fatal("xlsx 目标缺失应 fail-loud")
	}
}

// TestXlsxApplyCleanToNumberFullChain 新 clean 字段经 xlsx_apply 全链（基线快照
// →ApplyOps→证据卡；GAEA_RECALC_DISABLE 关掉重算，旁车测试不依赖本机 LibreOffice
// ——2026-12-27 B1 起默认路径本就不重算，这里只是保险）。summary 断言子串与 V4
// 同款（V4 直呼 GaeaXlsxApplyEdit 拿 Summary，V5 工具口把 Summary 拼进回执，断言
// 同串）。
func TestXlsxApplyCleanToNumberFullChain(t *testing.T) {
	t.Setenv("GAEA_RECALC_DISABLE", "1")
	root := t.TempDir()
	rec := evidence.NewRecorder(root, "session")
	rel := filepath.Join("表", "清洗.xlsx")
	abs := filepath.Join(root, rel)
	if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
		t.Fatal(err)
	}
	f := excelize.NewFile()
	if err := f.SetCellValue("Sheet1", "A1", "金额"); err != nil {
		t.Fatal(err)
	}
	if err := f.SetCellValue("Sheet1", "A2", "¥1,299"); err != nil {
		t.Fatal(err)
	}
	if err := f.SetCellValue("Sheet1", "A3", "89元"); err != nil {
		t.Fatal(err)
	}
	if err := f.SetCellValue("Sheet1", "A4", "abc"); err != nil {
		t.Fatal(err)
	}
	if err := f.SaveAs(abs); err != nil {
		t.Fatal(err)
	}
	if err := f.Close(); err != nil {
		t.Fatal(err)
	}
	opsJSON := `[{"type":"clean","sheet":"Sheet1","range":"A2:A4","to":"number"}]`
	out, err := NewXlsxApplyTool(root, rec).Execute(otCtx(),
		json.RawMessage(`{"path":`+jsonMarshal(abs)+`,"ops_json":`+jsonMarshal(opsJSON)+`}`))
	if err != nil {
		t.Fatalf("应用失败：%v", err)
	}
	if !strings.Contains(out, "2 格，转 number") || !strings.Contains(out, "1 格解析失败") {
		t.Fatalf("summary 缺转换回执: %s", out)
	}
	// 落盘值：文本数字 → 数值
	f2, err := excelize.OpenFile(abs)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = f2.Close() }()
	for axis, want := range map[string]string{"A2": "1299", "A3": "89", "A4": "abc"} {
		if got, _ := f2.GetCellValue("Sheet1", axis); got != want {
			t.Errorf("%s = %q, want %q", axis, got, want)
		}
	}
	// 证据卡已落账
	recs, lerr := rec.LoadRecords()
	if lerr != nil {
		t.Fatal(lerr)
	}
	found := false
	for i := range recs {
		if recs[i].Tool == "xlsx_apply" {
			found = true
		}
	}
	if !found {
		t.Fatal("xlsx_apply 证据卡未落账")
	}
}
