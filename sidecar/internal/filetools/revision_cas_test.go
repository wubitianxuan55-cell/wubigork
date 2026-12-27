package filetools

// revision_cas_test.go — A3 revision CAS 回归。
//
// V4 来源：internal/gaea/tool/builtin/revision_cas_test.go（create-only 哨兵 /
// 陈旧 sha 拒绝 / 尾标全形态归一 / edit 家族闭环 / read_file 尾标闭环）。
// V4 的 TestFailureAsValueB2 是 tool.Failure 结构化断言（Code/Retryable/
// EffectState），V5 旁车改裸 error，同文案前缀（REVISION_CONFLICT /
// CREDENTIAL_DENIED）分别由本文件与 fences_test.go 承接，结构化字段无可承接。
//
// 2026-12-27 审计新钉两条（本批修复的回归）：CAS 现在比对「原始字节」的
// sha256（与 read_file 尾标同源）——GB18030 文件、带 UTF-8 BOM 的文件用
// read_file 尾标传 edit_file 必须成功（旧实现比解码后内容、必冲突）。

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// casExtractRevision 从 read_file 输出里取出尾标 revision（模型照抄的来源）。
func casExtractRevision(t *testing.T, out string) string {
	t.Helper()
	marker := "[revision sha256:"
	i := strings.Index(out, marker)
	if i < 0 {
		t.Fatalf("read_file 输出缺 revision 尾标: %q", clip(out, 200))
	}
	rest := out[i+len(marker):]
	j := strings.IndexByte(rest, ']')
	if j < 0 {
		t.Fatalf("revision 尾标未闭合: %q", clip(out, 200))
	}
	return rest[:j]
}

// TestRevisionCASWriteFile V4 同名用例（V5 首版拆成 AbsentSentinel /
// StaleAndForms 两条，按 V4 函数名保留规矩并回一条）：create-only 哨兵
// （新文件成功、已存在冲突且原内容不被覆盖）、陈旧 sha 拒绝（拒绝后零变化）、
// 正确 sha 成功、不传=旧行为、非法长度报错。尾标全形态照抄归一见下一条。
func TestRevisionCASWriteFile(t *testing.T) {
	ws := t.TempDir()
	w := NewWriteFileTool(ws)
	path := filepath.Join(ws, "a.txt")
	// create-only 哨兵：新文件成功。
	if _, err := w.Execute(bg(), mustArgs(t, map[string]any{
		"path": "a.txt", "content": "v1", "expected_revision": "absent",
	})); err != nil {
		t.Fatalf("absent+新文件应成功: %v", err)
	}
	// create-only 冲突：文件已存在；拒绝即值，原内容不得被覆盖。
	_, err := w.Execute(bg(), mustArgs(t, map[string]any{
		"path": "a.txt", "content": "v2", "expected_revision": "absent",
	}))
	if err == nil || !strings.Contains(err.Error(), "REVISION_CONFLICT") {
		t.Fatalf("absent+已存在应 REVISION_CONFLICT: %v", err)
	}
	if raw, _ := os.ReadFile(path); string(raw) != "v1" {
		t.Fatalf("冲突后文件应保持 v1: %q", string(raw))
	}

	// 陈旧 sha 拒绝 + 自愈指引；拒绝后文件零变化。
	stale := strings.Repeat("0", 64)
	_, err = w.Execute(bg(), mustArgs(t, map[string]any{
		"path": "a.txt", "content": "v2", "expected_revision": stale,
	}))
	if err == nil || !strings.Contains(err.Error(), "REVISION_CONFLICT") || !strings.Contains(err.Error(), "重读") {
		t.Fatalf("陈旧 sha 应 REVISION_CONFLICT+自愈指引: %v", err)
	}
	if raw, _ := os.ReadFile(path); string(raw) != "v1" {
		t.Fatalf("拒绝后文件应零变化: %q", string(raw))
	}

	// 正确 sha 成功。
	rev, err := RevisionSHA256(path)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := w.Execute(bg(), mustArgs(t, map[string]any{
		"path": "a.txt", "content": "v2", "expected_revision": rev,
	})); err != nil {
		t.Fatalf("正确 sha 应成功: %v", err)
	}

	// 不传=旧行为（可覆盖）。
	if _, err := w.Execute(bg(), mustArgs(t, map[string]any{
		"path": "a.txt", "content": "v3",
	})); err != nil {
		t.Fatalf("不传 expected_revision 应旧行为: %v", err)
	}

	// 非法长度。
	_, err = w.Execute(bg(), mustArgs(t, map[string]any{
		"path": "a.txt", "content": "v4", "expected_revision": "abc",
	}))
	if err == nil || !strings.Contains(err.Error(), "expected_revision 非法") {
		t.Fatalf("非法长度应报错: %v", err)
	}
}

// TestRevisionCASAcceptsTrailerForms V4 同名用例（V5 首版曾叫
// TestRevisionCASWriteFileTrailerFillForms，改回 V4 名；2026-11-28 黄甲反馈：
// 尾标打印的就是「[revision sha256:<hex>]」，照抄带前缀的串被判非法）：尾标
// 形态表每个 hex 都真实填进对应槽位。归一后仍须是 64 位 hex：前缀对、内容
// 不对照样非法。
func TestRevisionCASAcceptsTrailerForms(t *testing.T) {
	ws := t.TempDir()
	w := NewWriteFileTool(ws)
	path := filepath.Join(ws, "a.txt")
	if _, err := w.Execute(bg(), mustArgs(t, map[string]any{
		"path": "a.txt", "content": "v1",
	})); err != nil {
		t.Fatal(err)
	}
	for i, form := range []string{"sha256:%s", "[revision sha256:%s]", " revision sha256:%s ", "[%s]"} {
		rev, err := RevisionSHA256(path)
		if err != nil {
			t.Fatal(err)
		}
		filled := strings.Replace(form, "%s", rev, 1)
		if _, err := w.Execute(bg(), mustArgs(t, map[string]any{
			"path": "a.txt", "content": "v" + string(rune('a'+i)), "expected_revision": filled,
		})); err != nil {
			t.Fatalf("尾标写法 %q 应被接受: %v", form, err)
		}
	}
	// 前缀对、内容不对 → 非法长度报错（不是 REVISION_CONFLICT）。
	_, err := w.Execute(bg(), mustArgs(t, map[string]any{
		"path": "a.txt", "content": "x", "expected_revision": "sha256:abc",
	}))
	if err == nil || !strings.Contains(err.Error(), "expected_revision 非法") {
		t.Fatalf("sha256: 前缀 + 非法内容应报错: %v", err)
	}
}

// TestRevisionCASEditFamily edit 家族 CAS 闭环：陈旧 sha 拒绝且文件零变化、
// 正确 sha 成功（V4 TestRevisionCASEditFamily）。
func TestRevisionCASEditFamily(t *testing.T) {
	ws := t.TempDir()
	w := NewWriteFileTool(ws)
	e := NewEditFileTool(ws)
	if _, err := w.Execute(bg(), mustArgs(t, map[string]any{
		"path": "b.txt", "content": "alpha\nbeta\ngamma",
	})); err != nil {
		t.Fatal(err)
	}
	rev, _ := RevisionSHA256(filepath.Join(ws, "b.txt"))
	stale := strings.Repeat("f", 64)
	if _, err := e.Execute(bg(), mustArgs(t, map[string]any{
		"path": "b.txt", "old_string": "alpha", "new_string": "ALPHA", "expected_revision": stale,
	})); err == nil || !strings.Contains(err.Error(), "REVISION_CONFLICT") {
		t.Fatalf("edit_file 陈旧 sha 应拒绝: %v", err)
	}
	if raw, _ := os.ReadFile(filepath.Join(ws, "b.txt")); string(raw) != "alpha\nbeta\ngamma" {
		t.Fatalf("拒绝后文件应零变化: %q", string(raw))
	}
	if _, err := e.Execute(bg(), mustArgs(t, map[string]any{
		"path": "b.txt", "old_string": "alpha", "new_string": "ALPHA", "expected_revision": rev,
	})); err != nil {
		t.Fatalf("edit_file 正确 sha 应成功: %v", err)
	}
}

// TestReadFileRevisionMarker read_file 尾标与内容哈希同源，尾标值照抄给 CAS 成功
// （V4 TestReadFileRevisionMarker）。
func TestReadFileRevisionMarker(t *testing.T) {
	ws := t.TempDir()
	r := NewReadFileTool(ws)
	w := NewWriteFileTool(ws)
	content := "hello\nworld\n"
	path := writeTemp(t, ws, "c.txt", content)
	out, err := r.Execute(bg(), mustArgs(t, map[string]any{"path": path}))
	if err != nil {
		t.Fatal(err)
	}
	rev := RevisionOfBytes([]byte(content))
	if !strings.Contains(out, "[revision sha256:"+rev+"]") {
		t.Fatalf("尾标 revision 缺失或不符: %q", clip(out, 200))
	}
	if _, err := w.Execute(bg(), mustArgs(t, map[string]any{
		"path": path, "content": "changed", "expected_revision": casExtractRevision(t, out),
	})); err != nil {
		t.Fatalf("尾标值应能通过 CAS: %v", err)
	}
}

// TestRevisionCASGB18030RawBytesTrailer 2026-12-27 审计新钉：GB18030 文件的
// read_file 尾标是「原始字节」哈希，edit_file 拿尾标传 expected_revision 必须
// 成功（旧实现比解码后内容哈希、必 REVISION_CONFLICT，重读再传照样被拒）。
func TestRevisionCASGB18030RawBytesTrailer(t *testing.T) {
	ws := t.TempDir()
	r := NewReadFileTool(ws)
	e := NewEditFileTool(ws)
	// 「对象、范围与边界」的 GB18030 字节（V4 readfile_encoding_test.go 同款）。
	gbHead := []byte{0xB6, 0xD4, 0xCF, 0xF3, 0xA1, 0xA2, 0xB7, 0xB6, 0xCE, 0xA7, 0xD3, 0xEB, 0xB1, 0xDF, 0xBD, 0xE7}
	raw := append([]byte{}, gbHead...)
	raw = append(raw, []byte("\nalpha line\n")...)
	path := filepath.Join(ws, "gb.txt")
	if err := os.WriteFile(path, raw, 0o644); err != nil {
		t.Fatal(err)
	}

	out, err := r.Execute(bg(), mustArgs(t, map[string]any{"path": path}))
	if err != nil {
		t.Fatalf("read_file: %v", err)
	}
	rev := casExtractRevision(t, out)
	// 尾标哈希必须与原始字节同源——这是「尾标能过 CAS」的前提。
	if want := RevisionOfBytes(raw); rev != want {
		t.Fatalf("尾标应是原始字节的 sha256: 尾标 %s want %s", rev, want)
	}
	// 反证用例有牙：解码后内容的哈希与原始字节哈希必然不同（旧实现就是错在这里）。
	decoded := string(Decode(raw, GB18030))
	if RevisionOfBytes([]byte(decoded)) == rev {
		t.Fatal("GB18030 解码后哈希与原始字节哈希相同，用例失去回归价值")
	}
	// 旧行为复现钉：传解码后哈希 → REVISION_CONFLICT。
	_, err = e.Execute(bg(), mustArgs(t, map[string]any{
		"path": path, "old_string": "alpha", "new_string": "beta",
		"expected_revision": RevisionOfBytes([]byte(decoded)),
	}))
	if err == nil || !strings.Contains(err.Error(), "REVISION_CONFLICT") {
		t.Fatalf("解码后哈希应被判陈旧: %v", err)
	}
	// 照抄尾标（含前缀的整串形态）→ 成功。
	out2, err := r.Execute(bg(), mustArgs(t, map[string]any{"path": path}))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := e.Execute(bg(), mustArgs(t, map[string]any{
		"path": path, "old_string": "alpha", "new_string": "beta",
		"expected_revision": "[revision sha256:" + casExtractRevision(t, out2) + "]",
	})); err != nil {
		t.Fatalf("GB18030 文件拿 read_file 尾标做 CAS 应成功: %v", err)
	}
	// 编辑后编码保持 GB18030。
	after, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if kind, _ := Detect(after); kind != GB18030 {
		t.Fatalf("编辑后编码应保持 GB18030，got %v", kind)
	}
}

// TestRevisionCASUTF8BOMRawBytesTrailer 2026-12-27 审计新钉：带 UTF-8 BOM 的
// 文件同理——尾标是含 BOM 的原始字节哈希，edit_file CAS 用尾标必须成功；
// 编辑后 BOM 保留。
func TestRevisionCASUTF8BOMRawBytesTrailer(t *testing.T) {
	ws := t.TempDir()
	r := NewReadFileTool(ws)
	e := NewEditFileTool(ws)
	bom := []byte{0xEF, 0xBB, 0xBF}
	raw := append([]byte{}, bom...)
	raw = append(raw, []byte("alpha\nbeta\n")...)
	path := filepath.Join(ws, "bom.md")
	if err := os.WriteFile(path, raw, 0o644); err != nil {
		t.Fatal(err)
	}

	out, err := r.Execute(bg(), mustArgs(t, map[string]any{"path": path}))
	if err != nil {
		t.Fatalf("read_file: %v", err)
	}
	rev := casExtractRevision(t, out)
	if want := RevisionOfBytes(raw); rev != want {
		t.Fatalf("尾标应是原始字节（含 BOM）的 sha256: 尾标 %s want %s", rev, want)
	}
	// 解码后内容（BOM 被剥掉）的哈希 ≠ 原始哈希：旧行为必冲突。
	decoded := string(Decode(raw, UTF8BOM))
	if strings.HasPrefix(decoded, "\ufeff") {
		t.Fatal("UTF8BOM 解码应剥掉 BOM，反证不成立")
	}
	_, err = e.Execute(bg(), mustArgs(t, map[string]any{
		"path": path, "old_string": "alpha", "new_string": "ALPHA",
		"expected_revision": RevisionOfBytes([]byte(decoded)),
	}))
	if err == nil || !strings.Contains(err.Error(), "REVISION_CONFLICT") {
		t.Fatalf("解码后哈希应被判陈旧: %v", err)
	}
	// 尾标照抄 → 成功；BOM 保留。
	if _, err := e.Execute(bg(), mustArgs(t, map[string]any{
		"path": path, "old_string": "alpha", "new_string": "ALPHA",
		"expected_revision": "[revision sha256:" + rev + "]",
	})); err != nil {
		t.Fatalf("BOM 文件拿 read_file 尾标做 CAS 应成功: %v", err)
	}
	after, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if !hasUTF8BOM(after) {
		t.Fatalf("编辑后 BOM 应保留: % x", after)
	}
	if !strings.Contains(string(Decode(after, UTF8BOM)), "ALPHA") {
		t.Fatalf("编辑应生效: %q", string(after))
	}
}

func hasUTF8BOM(b []byte) bool {
	return len(b) >= 3 && b[0] == 0xEF && b[1] == 0xBB && b[2] == 0xBF
}
