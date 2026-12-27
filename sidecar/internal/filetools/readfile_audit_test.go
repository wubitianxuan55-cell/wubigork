package filetools

// readfile_audit_test.go — 2026-12-27 审计批的行为钉：
//   - 翻页 off-by-one 修复（11 行文件 limit=10 不再丢第 11 行、带续读提示）；
//   - 编码采样截断的第二种形态（256KB 边界落在汉字**首字节之后**，旧回归的
//     "ab" 前缀只钉住了「切在续字节后」那一档）；
//   - 单次输出上限 96KB 的三种形态（前向截断带准确续读 offset / 负 offset 尾窗
//     保留最新的行 / 原始模式同受上限）与单行超长截断；
//   - 目录报错点名 list_files（不再是 V4 的 ls）、超长行提示含 preserve_images；
//   - POSIX 根锚定路径拒绝；schema 的 limit 无 minimum 且写明默认/上限。

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"testing"
)

// writeNLines 写 n 行短行文件（l1..ln）。
func writeNLines(t *testing.T, dir, name string, n int) string {
	t.Helper()
	var b strings.Builder
	for i := 1; i <= n; i++ {
		fmt.Fprintf(&b, "l%d\n", i)
	}
	return writeTemp(t, dir, name, b.String())
}

// TestReadFilePaginationOffByOne（2026-12-27 审计）：旧实现读满一页后 break 再
// 额外 Scan 一次判续读——文件恰好只多 1 行时那一行已被读走却没收、再探直接 EOF，
// 第 offset+limit+1 行既不显示也没有续读提示（11 行文件 limit=10 丢第 11 行）。
func TestReadFilePaginationOffByOne(t *testing.T) {
	dir := t.TempDir()

	// 11 行 + limit=10：显示 1–10 行且必须带续读提示（旧实现两样都缺）。
	writeNLines(t, dir, "eleven.txt", 11)
	out, err := NewReadFileTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"eleven.txt","limit":10}`))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "1→l1") || !strings.Contains(out, "10→l10") {
		t.Fatalf("应显示第 1–10 行:\n%s", out)
	}
	if strings.Contains(out, "11→") {
		t.Fatalf("limit=10 不应显示第 11 行:\n%s", out)
	}
	if !strings.Contains(out, "[more lines available; pass offset=10 to continue]") {
		t.Fatalf("11 行文件 limit=10 必须带续读提示（旧 off-by-one 连提示都没有）:\n%s", out)
	}
	// 照提示续读能接上第 11 行（此前正是这一行被静默丢弃）。
	out, err = NewReadFileTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"eleven.txt","offset":10,"limit":10}`))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "11→l11") {
		t.Fatalf("按提示 offset=10 续读应显示第 11 行:\n%s", out)
	}

	// 12 行 + limit=10：同样带续读提示。
	writeNLines(t, dir, "twelve.txt", 12)
	out, err = NewReadFileTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"twelve.txt","limit":10}`))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "pass offset=10 to continue") {
		t.Fatalf("12 行文件 limit=10 应带续读提示:\n%s", out)
	}

	// 恰好 10 行 + limit=10：全部显示且不带续读提示。
	writeNLines(t, dir, "ten.txt", 10)
	out, err = NewReadFileTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"ten.txt","limit":10}`))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "10→l10") {
		t.Fatalf("恰好 10 行应全部显示:\n%s", out)
	}
	if strings.Contains(out, "more lines available") {
		t.Fatalf("恰好 10 行不该有续读提示:\n%s", out)
	}
}

// TestReadFileEncodingSampleCutAtLeadByte（2026-12-27 审计）：256KB 采样边界落在
// 汉字**首字节之后**（样本以悬空首字节结尾）的形态。"abc" 前缀占 3 字节 →
// 262143 % 3 == 0 → 第 262143 字节（样本最后一字节）恰是某汉字的 UTF-8 首字节。
// 旧回归（readfile_encoding_test.go 的 "ab" 前缀）只钉住了「边界切在续字节后」
// 一档；两种截断位置都必须按 UTF-8 读，不许整档误落 GB18030 出「瀵硅薄」式
// 静默乱码。
func TestReadFileEncodingSampleCutAtLeadByte(t *testing.T) {
	unit := "对象、范围与边界" // 8 个 rune、24 字节，全部 3 字节
	var b strings.Builder
	b.WriteString("abc") // 3 字节：其后字节流保持 3 字节 rune 对齐
	for b.Len() < readFileDetectSample {
		b.WriteString(unit) // 采样点前不出现换行，保持对齐
	}
	b.WriteString("\n") // 采样点之后才有换行；后续行都很短
	for b.Len() < readFileDetectSample+2000 {
		b.WriteString(unit)
		b.WriteString("\n")
	}
	b.WriteString("结束锚点行\n")

	dir := t.TempDir()
	writeTemp(t, dir, "lead-cut.md", b.String())

	// 首行（约 262KB，输出层会行内截断）：前缀必须原样是 UTF-8。
	out, err := NewReadFileTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"lead-cut.md","limit":5,"line_numbers":false}`))
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if !strings.HasPrefix(out, "abc对象") {
		t.Errorf("悬空首字节形态被误判编码出乱码，got head %q", clip(out, 40))
	}
	if strings.Contains(out, "瀵硅薄") {
		t.Errorf("检出 GBK 乱码特征串「瀵硅薄」——采样截断修复未覆盖首字节形态")
	}
	// 跳过首行再读：正文按 UTF-8 原样解码（整档走的是原始字节流，不是 GBK 流）。
	out, err = NewReadFileTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"lead-cut.md","offset":1,"limit":3,"line_numbers":false}`))
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if !strings.Contains(out, "对象、范围与边界") || strings.Contains(out, "瀵硅薄") {
		t.Errorf("正文未按 UTF-8 原样解码: %q", clip(out, 60))
	}
}

// writeWideFile 写 n 行 60 字节宽的行（r%04d + 54 个 x）。
func writeWideFile(t *testing.T, dir, name string, n int) string {
	t.Helper()
	var b strings.Builder
	for i := 1; i <= n; i++ {
		fmt.Fprintf(&b, "r%04d %s\n", i, strings.Repeat("x", 54)) // 60 字节 + \n
	}
	return writeTemp(t, dir, name, b.String())
}

// TestReadFileOutputCapForwardCut：3000 行 × 60+ 字节默认读 → 输出压在 96KB
// 上限内、截到行边界、续读 offset 指向下一行（显示行号与续读 offset 自洽）。
func TestReadFileOutputCapForwardCut(t *testing.T) {
	dir := t.TempDir()
	writeWideFile(t, dir, "wide.md", 3000)
	out, err := NewReadFileTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"wide.md"}`))
	if err != nil {
		t.Fatal(err)
	}
	if len(out) > 100*1024 {
		t.Fatalf("输出应压在约 100KB 内，got %d bytes", len(out))
	}
	if !strings.Contains(out, "输出达 96KB 上限，显示到第") {
		t.Fatalf("应有 96KB 上限截断提示:\n%s", clip(out, 400))
	}
	// 显示行号与续读 offset 一致且能接上下一行。
	m := regexp.MustCompile(`显示到第 (\d+) 行；pass offset=(\d+) to continue`).FindStringSubmatch(out)
	if m == nil {
		t.Fatalf("截断提示格式不符:\n%s", clip(out, 400))
	}
	if m[1] != m[2] {
		t.Fatalf("显示行号(%s)与续读 offset(%s) 应一致:\n%s", m[1], m[2], clip(out, 400))
	}
	next, _ := strconv.Atoi(m[2])
	out2, err := NewReadFileTool(dir).Execute(context.Background(),
		mustArgs(t, map[string]any{"path": "wide.md", "offset": next}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out2, fmt.Sprintf("%d→r%04d", next+1, next+1)) {
		t.Fatalf("从 offset=%d 续读应从第 %d 行接上:\n%s", next, next+1, clip(out2, 300))
	}
}

// TestReadFileOutputCapTailKeepsNewest：负 offset 尾窗超限时保留**尾部**（最新的
// 行），头部行被舍去并说明。
func TestReadFileOutputCapTailKeepsNewest(t *testing.T) {
	dir := t.TempDir()
	writeWideFile(t, dir, "wide.md", 3000)
	out, err := NewReadFileTool(dir).Execute(context.Background(),
		mustArgs(t, map[string]any{"path": "wide.md", "offset": -3000, "limit": 3000}))
	if err != nil {
		t.Fatal(err)
	}
	if len(out) > 100*1024 {
		t.Fatalf("尾窗输出应压在约 100KB 内，got %d bytes", len(out))
	}
	for _, want := range []string{"输出达 96KB 上限，只显示第", "保留了最新的行", "更早的行用 offset="} {
		if !strings.Contains(out, want) {
			t.Fatalf("尾窗截断提示缺 %q:\n%s", want, clip(out, 400))
		}
	}
	// 最新行在、最老的行不在（防「保留头」回归）。
	if !strings.Contains(out, "3000→r3000") {
		t.Fatalf("尾窗应保留最新的第 3000 行:\n%s", clip(out, 400))
	}
	if strings.Contains(out, "→r0001") {
		t.Fatalf("尾窗超限不应保留文件头的行:\n%s", clip(out, 400))
	}
}

// TestReadFileOutputCapRawMode：line_numbers=false 原始模式同样受 96KB 上限约束，
// 且输出不带行号前缀。
func TestReadFileOutputCapRawMode(t *testing.T) {
	dir := t.TempDir()
	writeWideFile(t, dir, "wide.md", 3000)
	out, err := NewReadFileTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"wide.md","line_numbers":false}`))
	if err != nil {
		t.Fatal(err)
	}
	if len(out) > 100*1024 {
		t.Fatalf("原始模式输出应压在约 100KB 内，got %d bytes", len(out))
	}
	if !strings.Contains(out, "输出达 96KB 上限") {
		t.Fatalf("原始模式也应有上限截断提示:\n%s", clip(out, 400))
	}
	if strings.Contains(out, "→") {
		t.Fatalf("原始模式不应带行号前缀:\n%s", clip(out, 200))
	}
}

// TestReadFileOverlongLineTruncatedInPlace：单行超限（但 < 1MB）时行内截断并给
// 字节窗口指引，续读提示仍指向下一行。
func TestReadFileOverlongLineTruncatedInPlace(t *testing.T) {
	dir := t.TempDir()
	writeTemp(t, dir, "oneline.md", strings.Repeat("x", 120000)+"\n尾巴行\n")
	out, err := NewReadFileTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"oneline.md"}`))
	if err != nil {
		t.Fatal(err)
	}
	if len(out) > 100*1024 {
		t.Fatalf("输出应压在约 100KB 内，got %d bytes", len(out))
	}
	for _, want := range []string{"该行超长，已截断", "byte_offset/max_bytes", "pass offset=1 to continue"} {
		if !strings.Contains(out, want) {
			t.Fatalf("超长行回执缺 %q:\n%s", want, clip(out, 400))
		}
	}
}

// TestReadFileDirectoryErrorNamesListFiles：目录报错点名 list_files 工具（V4 是
// 「use the ls tool」）。
func TestReadFileDirectoryErrorNamesListFiles(t *testing.T) {
	dir := t.TempDir()
	_, err := NewReadFileTool(dir).Execute(context.Background(),
		mustArgs(t, map[string]any{"path": dir}))
	if err == nil {
		t.Fatal("读目录应报错")
	}
	if !strings.Contains(err.Error(), "list_files") || !strings.Contains(err.Error(), "is a directory") {
		t.Fatalf("目录报错应点名 list_files: %v", err)
	}
	if strings.Contains(err.Error(), "the ls tool") {
		t.Fatalf("目录报错不应再指向 V4 的 ls 工具: %v", err)
	}
}

// TestReadFileLongLineHintMentionsPreserveImages：超长行（>1MB）两条报错路径都
// 提到 preserve_images=true（重新转码保留图片的出口）。
func TestReadFileLongLineHintMentionsPreserveImages(t *testing.T) {
	dir, _ := writeLongLineFile(t) // readfile_longline_test.go 的同一素材
	// 路径一：窗口之后那一行超长 → 窗口照常返回 + 尾部点名。
	out, err := NewReadFileTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"long.md","offset":10,"limit":20}`))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "preserve_images=true") {
		t.Errorf("超长行尾注应含 preserve_images=true:\n%s", clip(out, 400))
	}
	// 路径二：窗口一行都读不到 → 报错指路。
	_, err = NewReadFileTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"long.md","offset":30,"limit":10}`))
	if err == nil {
		t.Fatal("窗口一行都读不到应报错")
	}
	if !strings.Contains(err.Error(), "preserve_images=true") {
		t.Fatalf("超长行报错应含 preserve_images=true: %v", err)
	}
}

// TestReadFilePosixRootRejected：/tmp/x 这类 POSIX 根锚定路径在 Windows 宿主上
// 结构化拒绝（此前会被静默 join 进旁车启动根，出过并发互删事故）。
func TestReadFilePosixRootRejected(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip("POSIX 根锚定路径闸只在 Windows 宿主生效")
	}
	_, err := NewReadFileTool("").Execute(context.Background(),
		json.RawMessage(`{"path":"/tmp/x/g.txt"}`))
	if err == nil || !strings.Contains(err.Error(), "POSIX 根锚定路径") {
		t.Fatalf("/tmp/x 应被拒且文案点名 POSIX 根锚定路径: %v", err)
	}
}

// TestReadFileSchemaLimitContract：limit 不再有 minimum:1，描述写明默认 2000 /
// 上限 10000 与 96KB 输出上限。
func TestReadFileSchemaLimitContract(t *testing.T) {
	var s struct {
		Properties map[string]map[string]any `json:"properties"`
	}
	if err := json.Unmarshal([]byte(NewReadFileTool("").Schema()), &s); err != nil {
		t.Fatalf("schema 解析失败: %v", err)
	}
	limit, ok := s.Properties["limit"]
	if !ok {
		t.Fatal("schema 缺 limit 属性")
	}
	if _, has := limit["minimum"]; has {
		t.Errorf("limit 不应再有 minimum 限制（≤0 回落默认值）")
	}
	desc, _ := limit["description"].(string)
	for _, want := range []string{"default 2000", "max 10000", "96KB"} {
		if !strings.Contains(desc, want) {
			t.Errorf("limit 描述缺 %q: %s", want, desc)
		}
	}
}
