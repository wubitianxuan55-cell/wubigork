package filetools

// writefile_test.go — write_file 回归。
//
// V4 来源：internal/gaea/tool/builtin/writefile_baseline_test.go（POSIX 根锚定
// 拒绝 + requested→wrote 回执；V4 的 baseline 快照回执断言是宿主半边 evidence
// 能力，V5 旁车未接，无可承接）与 writefile_health_test.go（退化内容硬拦 /
// 结构性重复不误伤 / 体检行）。
//
// 2026-12-27 审计回归钉：POSIX 根锚定闸收到文件工具族全入口
//（read_file / edit_file / write_file / move_file 源与目标 / list_files /
// file_search）；write_file schema 与 description 不再有 overwrite 参数与
//「same-turn stale guard」说法（从未实现过的参数，已从文档面摘除）。

import (
	"encoding/json"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"testing"
)

// TestWriteFileRejectsPOSIXRootAndDisclosesRewrite V4 同名用例（V5 首版曾叫
// TestWriteFileRejectsPOSIXRoot，按 V4 函数名保留规矩改回并并回 V4 的两半）：
// ① /tmp/... 一类 POSIX 根锚定路径 fail loud（fb-稚龙-1211 P0#1；此前被
// resolveIn 静默 join 进工作区）；② 相对路径落点=工作区内绝对路径时回执必须
// requested→wrote 显式对比。V4 的第三半（MSYS /c/ 盘符形态不拒）端到端会真写
// C:\Windows\Temp，V5 改由 TestPosixRootGateAllFileTools 白盒钉（resolvePath）。
func TestWriteFileRejectsPOSIXRootAndDisclosesRewrite(t *testing.T) {
	ws := t.TempDir()
	w := NewWriteFileTool(ws)
	if runtime.GOOS == "windows" {
		for _, p := range []string{"/tmp/ch16.md", "/home/u/x.md", "/var/data/x.md"} {
			_, err := w.Execute(bg(), mustArgs(t, map[string]any{"path": p, "content": "x"}))
			if err == nil || !strings.Contains(err.Error(), "POSIX 根锚定路径") {
				t.Fatalf("%s 应报 POSIX 根锚定拒绝，got %v", p, err)
			}
		}
	}
	// 相对路径：落点=工作区内绝对路径，回执必须带 requested 对比。
	out, err := w.Execute(bg(), mustArgs(t, map[string]any{"path": "draft.md", "content": "x"}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "requested draft.md → wrote") {
		t.Fatalf("改写必须显式对比，got %s", out)
	}
}

// TestPosixRootGateAllFileTools 2026-12-27 审计：闸口收到文件工具族全入口——
// read_file / edit_file / write_file / move_file（source 与 destination 各自）/
// list_files / file_search 同一款拒绝文案；UNC（//server/share）与 MSYS 盘符
// 形态不拒。
func TestPosixRootGateAllFileTools(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip("POSIX 根锚定闸只在 Windows 宿主生效")
	}
	ws := t.TempDir()
	posix := "/tmp/闸口回归/x.md"

	assertPosix := func(tool string, err error) {
		t.Helper()
		if err == nil || !strings.Contains(err.Error(), "POSIX 根锚定路径") {
			t.Fatalf("%s 传 %s 应报 POSIX 根锚定拒绝，got %v", tool, posix, err)
		}
	}
	// read_file
	_, err := NewReadFileTool(ws).Execute(bg(), mustArgs(t, map[string]any{"path": posix}))
	assertPosix("read_file", err)
	// edit_file
	_, err = NewEditFileTool(ws).Execute(bg(), mustArgs(t, map[string]any{
		"path": posix, "old_string": "a", "new_string": "b"}))
	assertPosix("edit_file", err)
	// write_file
	_, err = NewWriteFileTool(ws).Execute(bg(), mustArgs(t, map[string]any{"path": posix, "content": "x"}))
	assertPosix("write_file", err)
	// move_file：source 与 destination 各自拦（错误前缀带 move: source:/destination:）。
	plain := writeTemp(t, ws, "plain.txt", "正文")
	_, err = NewMoveFileTool(ws).Execute(bg(), mustArgs(t, map[string]any{
		"source": posix, "destination": plain}))
	if err == nil || !strings.Contains(err.Error(), "POSIX 根锚定路径") || !strings.Contains(err.Error(), "source") {
		t.Fatalf("move_file source 应报 POSIX 根锚定拒绝: %v", err)
	}
	_, err = NewMoveFileTool(ws).Execute(bg(), mustArgs(t, map[string]any{
		"source": plain, "destination": posix}))
	if err == nil || !strings.Contains(err.Error(), "POSIX 根锚定路径") || !strings.Contains(err.Error(), "destination") {
		t.Fatalf("move_file destination 应报 POSIX 根锚定拒绝: %v", err)
	}
	// list_files
	_, err = NewListFilesTool(ws).Execute(bg(), mustArgs(t, map[string]any{"path": "/tmp/闸口回归"}))
	assertPosix("list_files", err)
	// file_search
	_, err = NewFileSearchTool(ws).Execute(bg(), mustArgs(t, map[string]any{
		"paths": []string{posix}, "query": "x"}))
	assertPosix("file_search", err)

	// 不拒的两形态（白盒直测 resolvePath：端到端走工具会真碰 UNC/别的盘）。
	if got, err := resolvePath("", "//server/share/x.md"); err != nil {
		t.Fatalf("UNC 正斜杠形态不应被拒: %v", err)
	} else if got != `//server/share/x.md` {
		t.Fatalf("UNC 形态应原样保留: %q", got)
	}
	if got, err := resolvePath("", "/d/foo/bar.md"); err != nil {
		t.Fatalf("MSYS 盘符形态不应被拒: %v", err)
	} else if got != `D:\foo\bar.md` {
		t.Fatalf("MSYS /d/foo 应翻译成 D:\\foo\\bar.md，got %q", got)
	}
}

// TestWriteFileMSYSTranslatesToDrive /d/... MSYS 盘符挂载形态端到端：write_file
// 落点应是本盘真实路径（从 t.TempDir() 换算，不碰盘上既有数据）。
func TestWriteFileMSYSTranslatesToDrive(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip("MSYS 形态翻译只在 Windows 宿主生效")
	}
	ws := t.TempDir()
	// C:\Users\...\Temp\x → /c/Users/.../Temp/x
	vol := filepath.VolumeName(ws) // "C:"
	if len(vol) != 2 || vol[1] != ':' {
		t.Fatalf("TempDir 应带盘符: %q", ws)
	}
	msys := "/" + strings.ToLower(string(vol[0])) + strings.ReplaceAll(strings.TrimPrefix(ws, vol), "\\", "/") + "/msys.md"
	out, err := NewWriteFileTool(ws).Execute(bg(), mustArgs(t, map[string]any{
		"path": msys, "content": "msys 落点"}))
	if err != nil {
		t.Fatalf("MSYS 形态应翻译后落盘: %v", err)
	}
	want := filepath.Join(ws, "msys.md")
	if raw, rerr := os.ReadFile(want); rerr != nil || string(raw) != "msys 落点" {
		t.Fatalf("文件应落在 %s（MSYS 翻译）: %q %v", want, string(raw), rerr)
	}
	// 落点被改写：回执显式 requested → wrote。
	if !strings.Contains(out, "requested "+msys+" → wrote") {
		t.Fatalf("回执应带 requested→wrote 对比: %s", out)
	}
}

// TestWriteFileReceiptDisclosesRewrite requested→wrote 对比的细节面（相对路径
// 半边在 V4 同名用例 TestWriteFileRejectsPOSIXRootAndDisclosesRewrite 里）：
// 正斜杠盘符绝对路径不触发对比行（两种斜杠形态指同一文件）；落点未变时不加。
func TestWriteFileReceiptDisclosesRewrite(t *testing.T) {
	ws := t.TempDir()
	w := NewWriteFileTool(ws)
	// 正斜杠盘符绝对路径：requested/wrote 的对比按斜杠归一后比较——两种斜杠
	// 形态指同一文件，不触发对比行；但 wrote 路径必须是归一后的反斜杠落点。
	slashAbs := filepath.ToSlash(filepath.Join(ws, "slash.md"))
	out, err := w.Execute(bg(), mustArgs(t, map[string]any{"path": slashAbs, "content": "x"}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(out, "requested") {
		t.Fatalf("仅斜杠形态不同不应触发 requested 行（对比按斜杠归一后比较）: %s", out)
	}
	if !strings.Contains(out, "wrote 1 bytes to "+filepath.Join(ws, "slash.md")) {
		t.Fatalf("wrote 路径应是归一后的反斜杠落点: %s", out)
	}
	// 反向对照：已是干净反斜杠绝对路径——不加对比行。
	clean := filepath.Join(ws, "clean.md")
	out, err = w.Execute(bg(), mustArgs(t, map[string]any{"path": clean, "content": "x"}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(out, "requested") {
		t.Fatalf("落点未变不应有 requested 行: %s", out)
	}
	if !strings.Contains(out, "wrote 1 bytes to "+clean) {
		t.Fatalf("回执应含 wrote 行: %s", out)
	}
}

// TestWriteFileBlocksDegenerateContentBeforeWriting 退化内容硬拦（V4 同名用例；
// V5 首版曾叫 TestWriteFileBlocksDegenerateContent，改回 V4 名）：相邻相同行达
// 阈值在落盘前拦下；被拦不写盘；allow_repeats:true 声明后放行。
func TestWriteFileBlocksDegenerateContentBeforeWriting(t *testing.T) {
	ws := t.TempDir()
	path := filepath.Join(ws, "outline.md")
	if err := os.WriteFile(path, []byte("干净版本"), 0o644); err != nil {
		t.Fatal(err)
	}
	w := NewWriteFileTool(ws)

	var b strings.Builder
	b.WriteString("# 目录大纲\n\n")
	for i := 0; i < 5; i++ {
		b.WriteString("12 tables\n")
	}
	_, err := w.Execute(bg(), mustArgs(t, map[string]any{"path": path, "content": b.String()}))
	if err == nil || !strings.Contains(err.Error(), "WRITE_DEGENERATE_CONTENT") || !strings.Contains(err.Error(), "allow_repeats:true") {
		t.Fatalf("退化内容应被拦并给出绕法: %v", err)
	}
	if raw, _ := os.ReadFile(path); string(raw) != "干净版本" {
		t.Fatalf("被拦时不得写盘: %q", raw)
	}
	// 确属有意重复：显式声明后照常写入。
	if _, err := w.Execute(bg(), mustArgs(t, map[string]any{
		"path": path, "content": b.String(), "allow_repeats": true,
	})); err != nil {
		t.Fatalf("声明 allow_repeats 后应写入: %v", err)
	}
}

// TestInspectContent_PollutedOutlineIsDegenerate V4 同名用例（实测污染件的
// 两种形态）：相邻相同行 5 连 → 判退化并点名最长的那一段（V5 首版曾并进
// TestInspectContentStructuralRepeatsFine，按 V4 函数名保留规矩拆回）。
func TestInspectContent_PollutedOutlineIsDegenerate(t *testing.T) {
	// 取自实测污染件的两种形态："12 tables"×5 与 "discard"×4（中间隔着别的行）。
	var b strings.Builder
	b.WriteString("# 目录大纲\n\n## 一、配额总表\n\n正文一段。\n\n")
	for i := 0; i < 5; i++ {
		b.WriteString("12 tables\n")
	}
	b.WriteString("\n别的行\n\n")
	for i := 0; i < 4; i++ {
		b.WriteString("discard\n")
	}
	h := inspectContent(b.String())
	if !h.degenerate() {
		t.Fatalf("应判退化：%+v", h)
	}
	if h.MaxRun != 5 || h.MaxRunAt != 7 || h.MaxRunLine != "12 tables" {
		t.Fatalf("应点名最长的那一段：%+v", h)
	}
}

// TestInspectContent_StructuralRepeatsAreFine V4 同名用例：结构性/装饰性重复
// （分隔线、表格分隔行、短行、空行打断）不误伤。
func TestInspectContent_StructuralRepeatsAreFine(t *testing.T) {
	cases := map[string]string{
		"分隔线":    strings.Repeat("==========\n", 6),
		"表格分隔行":  strings.Repeat("| --- | --- | --- |\n", 5),
		"空表格行":   strings.Repeat("|    |    |    |\n", 5),
		"破折号占位行": strings.Repeat("| — | — | — |\n", 5),
		"短行":     strings.Repeat("end\n", 6),
		"空行打断":   strings.Repeat("## 相同的标题行\n\n", 5),
	}
	for name, body := range cases {
		if h := inspectContent(body); h.degenerate() {
			t.Errorf("%s：结构性/装饰性重复不该判退化：%+v", name, h)
		}
	}
}

// TestInspectContent_HighDupRatioWithoutRunIsFine V4 同名用例：重复行占比高但
// 无相邻重复（清单、表格行天然重复）是合法内容——不拦，占比只进体检行。
func TestInspectContent_HighDupRatioWithoutRunIsFine(t *testing.T) {
	var b strings.Builder
	for i := 0; i < 20; i++ {
		b.WriteString("| 过程记录表格实际填写件 | 见附件册 | 待补 |\n")
		b.WriteString("| 监测报告原件及 OCR 识别件 | 见检测报告册 | 待补 |\n")
	}
	h := inspectContent(b.String())
	if h.degenerate() {
		t.Fatalf("无相邻重复不该判退化：%+v", h)
	}
	if h.DupRatio < 0.99 {
		t.Fatalf("两种行各重复 20 次，占比应接近 100%%：%+v", h)
	}
	if !strings.Contains(h.receiptLine(), "重复行 100%") || strings.Contains(h.receiptLine(), "回读核对") {
		t.Fatalf("高占比只进体检行、不带重复警示：%q", h.receiptLine())
	}
}

// TestInspectContent_LegitChecklistNotBlocked V4 同名用例移植：清单类合法长内容
// 不拦，且有体检行、不带重复警示。
func TestInspectContent_LegitChecklistNotBlocked(t *testing.T) {
	var b strings.Builder
	b.WriteString("# 待补资料统计\n\n| 序号 | 资料 | 状态 |\n| --- | --- | --- |\n")
	for i := 1; i <= 20; i++ {
		b.WriteString("| " + strconv.Itoa(i) + " | 过程记录表格实际填写件（第 " + strconv.Itoa(i) + " 册） | 待补 |\n")
	}
	b.WriteString("\n- 以上各项资料到位后逐项销号，销号情况见本章末表。\n")
	for i := 1; i <= 10; i++ {
		b.WriteString("- 第 " + strconv.Itoa(i) + " 项：待补，责任单位见上表。\n")
	}
	h := inspectContent(b.String())
	if h.degenerate() {
		t.Fatalf("清单类合法内容不该判退化：%+v", h)
	}
	if h.Lines < 30 || !strings.Contains(h.receiptLine(), "内容体检：") || strings.Contains(h.receiptLine(), "回读核对") {
		t.Fatalf("长内容应有体检行且不带重复警示：%q", h.receiptLine())
	}
}

// TestWriteFileReceiptHealthLine 体检行：小文件不印；长内容（CRLF 同样统计）
// 印；低于阈值的相邻重复不拦但点名提醒回读（V4
// TestWriteFileReceiptHealthLine）。
func TestWriteFileReceiptHealthLine(t *testing.T) {
	ws := t.TempDir()
	w := NewWriteFileTool(ws)

	small := filepath.Join(ws, "small.txt")
	out, err := w.Execute(bg(), mustArgs(t, map[string]any{"path": small, "content": "a\nb\n"}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(out, "内容体检") {
		t.Fatalf("小文件不该印体检行: %q", out)
	}

	var b strings.Builder
	for i := 0; i < 40; i++ {
		b.WriteString("第 " + strconv.Itoa(i) + " 行：各不相同的正文内容。\r\n")
	}
	big := filepath.Join(ws, "big.md")
	out, err = w.Execute(bg(), mustArgs(t, map[string]any{"path": big, "content": b.String()}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "内容体检：40 行") || !strings.Contains(out, "最长连续重复 1") {
		t.Fatalf("长内容应印体检行（CRLF 同样统计）: %q", out)
	}

	// 低于阈值的相邻重复：不拦，体检行点名提醒回读。
	repeat := filepath.Join(ws, "repeat.md")
	out, err = w.Execute(bg(), mustArgs(t, map[string]any{
		"path": repeat, "content": "短文\n\n同一行出现三次\n同一行出现三次\n同一行出现三次\n",
	}))
	if err != nil {
		t.Fatalf("未达阈值不该拦: %v", err)
	}
	if !strings.Contains(out, "最长连续重复 3") || !strings.Contains(out, "回读核对") {
		t.Fatalf("未达阈值的相邻重复应在体检行提醒: %q", out)
	}
}

// TestWriteFileSchemaNoOverwriteParam 2026-12-27 审计：schema 与 description
// 不再有 overwrite 参数与「same-turn stale guard」说法（从未实现过）。
func TestWriteFileSchemaNoOverwriteParam(t *testing.T) {
	w := WriteFileTool{}
	var schema struct {
		Properties map[string]json.RawMessage `json:"properties"`
		Required   []string                   `json:"required"`
	}
	if err := json.Unmarshal(w.Schema(), &schema); err != nil {
		t.Fatalf("schema 应是合法 JSON: %v", err)
	}
	if _, ok := schema.Properties["overwrite"]; ok {
		t.Fatal("schema 不应再有 overwrite 参数（从未实现，已摘除）")
	}
	for _, key := range []string{"path", "content", "expected_revision", "allow_repeats"} {
		if _, ok := schema.Properties[key]; !ok {
			t.Fatalf("schema 缺参数 %s", key)
		}
	}
	desc := w.Description()
	if strings.Contains(desc, "same-turn") || strings.Contains(desc, "stale guard") {
		t.Fatalf("description 不应再有 same-turn stale guard 说法: %s", desc)
	}
	if strings.Contains(desc, "overwrite") {
		// 覆写语义仍要说明（overwriting existing content），但不得把 overwrite
		// 当参数名提及（后跟冒号/括号的参数式写法）。
		if strings.Contains(desc, "overwrite:") || strings.Contains(desc, "\"overwrite\"") {
			t.Fatalf("description 不应把 overwrite 当参数提及: %s", desc)
		}
	}
}

// TestWriteFileOverwriteKeepsGB18030 覆写旧文件时编码保真：GB18030 旧文件被
// write_file 覆盖后仍是 GB18030 字节，解码即新内容（V4 writefile.go 编码保真
// 承诺；V5 无对应测试，此处补钉）。
func TestWriteFileOverwriteKeepsGB18030(t *testing.T) {
	ws := t.TempDir()
	path := filepath.Join(ws, "gb.txt")
	old := Encode("对象、范围与边界\n旧内容\n", GB18030)
	if err := os.WriteFile(path, old, 0o644); err != nil {
		t.Fatal(err)
	}
	w := NewWriteFileTool(ws)
	if _, err := w.Execute(bg(), mustArgs(t, map[string]any{
		"path": path, "content": "对象、范围与边界\n新内容落定\n",
	})); err != nil {
		t.Fatalf("覆写: %v", err)
	}
	after, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	kind, _ := Detect(after)
	if kind != GB18030 {
		t.Fatalf("覆写后编码应保持 GB18030，got %v（旧字节 % x，新字节 % x）", kind, old, after)
	}
	if got := string(Decode(after, kind)); got != "对象、范围与边界\n新内容落定\n" {
		t.Fatalf("解码应得新内容: %q", got)
	}
	// 反证：GB18030 字节 ≠ 同文 UTF-8 字节（不是被静默重编码）。
	if string(after) == "对象、范围与边界\n新内容落定\n" {
		t.Fatal("文件被静默重编码为 UTF-8")
	}
}
