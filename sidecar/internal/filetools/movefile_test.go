// movefile_test.go — move_file 回归（2026-12-27 夜间自进化批，V4 movefile 蒸馏）：
// 基本移动/改名、目标存在拒（overwrite 闸）、跨卷回退复制（模拟：直接调
// copyFileContents 路径不可跨进程模拟，改验 rename 成功路径与占用预检）、
// 覆盖 Office 交付件留 .gaea/versions 快照、目录目标拒、非规则文件拒。
//
// 2026-12-27 审计回归追加（本批修复的行为）：会话件围栏源/目标两头拦；
// 快照豁免面（.gaea/work/、_draft/_probe 段、文件名带草稿/临时等——
// V4 PublishExempt 内核，V5 首版漏了）；快照布局/并列保留/非 Office 不留
// （V4 movefile_version_test.go 移植）；Windows 占用两形态另见
// movefile_occupy_windows_test.go。
package filetools

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// TestMoveFileBasic V4 同名用例移植（V4 源 movefile_test.go；V5 首版曾叫
// TestMoveFileBasics，按 V4 函数名保留规矩改回）：相对路径解析 + 回执逐字。
func TestMoveFileBasic(t *testing.T) {
	dir := t.TempDir()
	src := writeTemp(t, dir, "a.txt", "payload\n")
	dst := filepath.Join(dir, "b.txt")

	out := execTool(t, NewMoveFileTool(dir), map[string]any{
		"source": "a.txt", "destination": "b.txt",
	})
	if !strings.Contains(out, "moved "+src+" → "+dst) {
		t.Errorf("output = %q", out)
	}
	if content, err := os.ReadFile(dst); err != nil || string(content) != "payload\n" {
		t.Errorf("destination = %q err=%v", content, err)
	}
	if _, err := os.Stat(src); !os.IsNotExist(err) {
		t.Errorf("source must be gone, stat err=%v", err)
	}
}

// TestMoveFileDestinationExists V4 同名用例（V5 首版曾叫
// TestMoveFileOverwriteGateAndSnapshot，改回 V4 名）：目标存在拒（两件原样）；
// overwrite 放行替换；V5 附加断言：覆盖正式面 Office 件留 .gaea/versions 快照。
func TestMoveFileDestinationExists(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, ".gaea"), 0o755); err != nil {
		t.Fatal(err)
	}
	dst := filepath.Join(root, "交付", "方案.docx")
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(dst, []byte("旧版"), 0o644); err != nil {
		t.Fatal(err)
	}
	src := filepath.Join(root, "新版.docx")
	if err := os.WriteFile(src, []byte("新版内容"), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewMoveFileTool(root)
	// 不带 overwrite：目标已存在即拒。
	if _, err := tool.Execute(context.Background(), json.RawMessage(
		`{"source":`+jsonArgs(src)+`,"destination":`+jsonArgs(dst)+`}`)); err == nil || !strings.Contains(err.Error(), "already exists") {
		t.Fatalf("目标存在应拒: %v", err)
	}
	// overwrite：覆盖 + 留 .gaea/versions 快照（Office 件）。
	out, err := tool.Execute(context.Background(), json.RawMessage(
		`{"source":`+jsonArgs(src)+`,"destination":`+jsonArgs(dst)+`,"overwrite":true}`))
	if err != nil || !strings.Contains(out, "上一版已留快照") {
		t.Fatalf("overwrite 应覆盖并留快照: %v %s", err, out)
	}
	// 快照目录应存在且含旧内容。
	entries, _ := os.ReadDir(filepath.Join(root, ".gaea", "versions", "交付", "方案"))
	found := false
	for _, e := range entries {
		b, _ := os.ReadFile(filepath.Join(root, ".gaea", "versions", "交付", "方案", e.Name()))
		if string(b) == "旧版" {
			found = true
		}
	}
	if !found {
		t.Fatal("快照里应能找回旧版内容")
	}
}

// TestMoveFileSourceValidation V4 同名用例（V5 首版曾叫 TestMoveFileRejections，
// 改回 V4 名）：缺失源拒；目录源拒。
func TestMoveFileSourceValidation(t *testing.T) {
	root := t.TempDir()
	dir := filepath.Join(root, "子目录")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	tool := NewMoveFileTool(root)
	// 目录目标拒。
	if _, err := tool.Execute(context.Background(), json.RawMessage(
		`{"source":`+jsonArgs(dir)+`,"destination":`+jsonArgs(filepath.Join(root, "x"))+`}`)); err == nil || !strings.Contains(err.Error(), "not a regular file") {
		t.Fatalf("目录源应拒: %v", err)
	}
	// 源不存在拒。
	if _, err := tool.Execute(context.Background(), json.RawMessage(
		`{"source":`+jsonArgs(filepath.Join(root, "没有.md"))+`,"destination":`+jsonArgs(filepath.Join(root, "x"))+`}`)); err == nil || !strings.Contains(err.Error(), "source not found") {
		t.Fatalf("源不存在应拒: %v", err)
	}
}

// TestMoveFileCreatesParentDirs V4 同名用例移植：目标多级父目录自动创建。
func TestMoveFileCreatesParentDirs(t *testing.T) {
	dir := t.TempDir()
	writeTemp(t, dir, "a.txt", "payload\n")
	dst := filepath.Join(dir, "nested", "deep", "b.txt")

	execTool(t, NewMoveFileTool(dir), map[string]any{
		"source": "a.txt", "destination": dst,
	})
	if content, err := os.ReadFile(dst); err != nil || string(content) != "payload\n" {
		t.Errorf("destination = %q err=%v", content, err)
	}
}

// TestMoveFileDestinationIsDirRejected V4 同名用例移植：目标是目录即拒
// （overwrite:true 也不放行）。
func TestMoveFileDestinationIsDirRejected(t *testing.T) {
	dir := t.TempDir()
	writeTemp(t, dir, "a.txt", "x\n")
	dstDir := filepath.Join(dir, "subdir")
	if err := os.MkdirAll(dstDir, 0o755); err != nil {
		t.Fatal(err)
	}
	_, err := NewMoveFileTool(dir).Execute(context.Background(), mustArgs(t, map[string]any{
		"source": "a.txt", "destination": "subdir", "overwrite": true,
	}))
	if err == nil || !strings.Contains(err.Error(), "is a directory") {
		t.Fatalf("err = %v, want directory refusal (even with overwrite)", err)
	}
}

// TestCopyFileContentsFallback V4 同名白盒用例移植：跨卷回退（复制+删源）的
// 内核保内容、保权限位。
func TestCopyFileContentsFallback(t *testing.T) {
	// White-box: the cross-volume fallback (copy+remove) preserves content
	// and permission bits.
	dir := t.TempDir()
	src := writeTemp(t, dir, "src.txt", "copy me\n")
	before, err := os.Stat(src)
	if err != nil {
		t.Fatal(err)
	}
	dst := filepath.Join(dir, "dst.txt")

	if err := copyFileContents(src, dst, before.Mode().Perm()); err != nil {
		t.Fatalf("copyFileContents: %v", err)
	}
	if content, err := os.ReadFile(dst); err != nil || string(content) != "copy me\n" {
		t.Errorf("dst = %q err=%v", content, err)
	}
	after, err := os.Stat(dst)
	if err != nil {
		t.Fatal(err)
	}
	if after.Mode().Perm() != before.Mode().Perm() {
		t.Errorf("perm: before %v, after %v", before.Mode().Perm(), after.Mode().Perm())
	}
}

// TestMoveFileConfinedBothEndpoints V4 同名用例（会话件围栏承接 confine 的
// 「两头」语义；V5 首版曾叫 TestMoveFileSessionFenceSourceAndDest）：V4 主体是
// write-scope confine 对源与目标两头校验（外加 TEMP 源放行——V5 无 confine，
// 该半边无对应物）；V5 对应的真实闸=会话件围栏 .gaea/sessions/ 源与目标两头拦
// （2026-12-27 审计补齐）：会话历史可以被搬走或被垃圾覆盖，两头都拒。
func TestMoveFileConfinedBothEndpoints(t *testing.T) {
	root := t.TempDir()
	sessionsDir := filepath.Join(root, ".gaea", "sessions")
	if err := os.MkdirAll(sessionsDir, 0o755); err != nil {
		t.Fatal(err)
	}
	sessionFile := filepath.Join(sessionsDir, "s1.gaea.jsonl")
	if err := os.WriteFile(sessionFile, []byte("{\"kind\":\"message\"}\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	plain := filepath.Join(root, "普通.md")
	if err := os.WriteFile(plain, []byte("正文"), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewMoveFileTool(root)

	// 源在 .gaea/sessions/ 内：搬出去也不行。
	_, err := tool.Execute(context.Background(), json.RawMessage(
		`{"source":`+jsonArgs(sessionFile)+`,"destination":`+jsonArgs(plain)+`}`))
	if err == nil || !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("源在会话件应被拒: %v", err)
	}
	// 拒绝后源文件仍在。
	if _, serr := os.Stat(sessionFile); serr != nil {
		t.Fatalf("拒绝后源会话件应仍在: %v", serr)
	}
	// 目标在 .gaea/sessions/ 内：垃圾覆盖会话历史也不行。
	_, err = tool.Execute(context.Background(), json.RawMessage(
		`{"source":`+jsonArgs(plain)+`,"destination":`+jsonArgs(filepath.Join(sessionsDir, "污染.jsonl"))+`}`))
	if err == nil || !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("目标在会话件应被拒: %v", err)
	}
	// 反向对照：普通文件对普通文件照常移动。
	out, err := tool.Execute(context.Background(), json.RawMessage(
		`{"source":`+jsonArgs(plain)+`,"destination":`+jsonArgs(filepath.Join(root, "改名的.md"))+`}`))
	if err != nil || !strings.Contains(out, "moved") {
		t.Fatalf("普通文件 move 不应被拦: %v %s", err, out)
	}
}

// TestMoveFileOverwriteKeepsDurableVersion 快照布局（V4 movefile_version_test.go
// 移植）：覆盖正式交付面 Office 件时旧文件按原相对路径留到 .gaea/versions/
// （文件名=旧文件修改时间），回执给快照路径；两次覆盖两份快照并列；非 Office
// 件不留。
func TestMoveFileOverwriteKeepsDurableVersion(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "交付"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(root, ".gaea", "work"), 0o755); err != nil {
		t.Fatal(err)
	}
	m := NewMoveFileTool(root)
	oldTime := time.Date(2026, 11, 26, 21, 45, 0, 0, time.Local)

	// 第一版落正式名（旧修改时间钉成快照文件名），再用第二版覆盖。
	formal := filepath.Join(root, "交付", "测算.xlsx")
	if err := os.WriteFile(formal, []byte("v1"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.Chtimes(formal, oldTime, oldTime); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, ".gaea", "work", "incoming.xlsx"), []byte("v2"), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err := m.Execute(context.Background(), mustArgs(t, map[string]any{
		"source": ".gaea/work/incoming.xlsx", "destination": "交付/测算.xlsx", "overwrite": true,
	}))
	if err != nil {
		t.Fatalf("覆盖失败: %v（out=%s）", err, out)
	}
	snap := filepath.Join(root, ".gaea", "versions", "交付", "测算", "20261126-214500.xlsx")
	if raw, rerr := os.ReadFile(snap); rerr != nil || string(raw) != "v1" {
		t.Fatalf("覆盖前的旧文件应按修改时间留快照 %s: %q（%v）", snap, string(raw), rerr)
	}
	if raw, _ := os.ReadFile(formal); string(raw) != "v2" {
		t.Fatalf("正式名应是新文件: %q", string(raw))
	}
	if !strings.Contains(out, "上一版已留快照："+snap) {
		t.Errorf("回执应给快照绝对路径: %s", out)
	}

	// 再覆盖一次：两份快照并列保留。
	v3 := filepath.Join(root, ".gaea", "work", "incoming3.xlsx")
	if err := os.WriteFile(v3, []byte("v3"), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := m.Execute(context.Background(), mustArgs(t, map[string]any{
		"source": ".gaea/work/incoming3.xlsx", "destination": "交付/测算.xlsx", "overwrite": true,
	})); err != nil {
		t.Fatal(err)
	}
	entries, rerr := os.ReadDir(filepath.Dir(snap))
	if rerr != nil || len(entries) != 2 {
		t.Fatalf("两次覆盖应有两份快照: %d 份（%v）", len(entries), rerr)
	}
	first := entries[0].Name()
	if first != "20261126-214500.xlsx" {
		t.Errorf("第一份快照名应是旧文件修改时间: %q", first)
	}

	// 非 Office 件覆盖不留快照。
	if err := os.WriteFile(filepath.Join(root, "交付", "说明.md"), []byte("a"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, ".gaea", "work", "notes.md"), []byte("b"), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err = m.Execute(context.Background(), mustArgs(t, map[string]any{
		"source": ".gaea/work/notes.md", "destination": "交付/说明.md", "overwrite": true,
	}))
	if err != nil || strings.Contains(out, "快照") {
		t.Errorf("非 Office 件覆盖不留快照: err=%v out=%s", err, out)
	}
}

// TestMoveFileSnapshotExemptions 快照豁免面（V4 PublishExempt 内核，2026-12-27
// 审计：V5 首版漏了——覆盖 .gaea/work/draft.xlsx 会在 .gaea/versions/.gaea/
// work/ 下镜像出快照）：.gaea/work/ 段、_draft 段、文件名带「草稿」不留；
// latest.xlsx / contest.docx 这类 ASCII 词内含 test 的正式名**不**豁免
// （词边界要求左侧非字母）。
func TestMoveFileSnapshotExemptions(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "交付", "_draft"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(root, ".gaea", "work"), 0o755); err != nil {
		t.Fatal(err)
	}
	m := NewMoveFileTool(root)
	seed := func(rel, body string) string {
		t.Helper()
		full := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(full, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
		return full
	}

	// 三条豁免：先做，做完 .gaea/versions 整棵不应存在。
	pairs := []struct{ src, dst string }{
		{".gaea/work/draft2.xlsx", ".gaea/work/draft.xlsx"}, // .gaea/work/ 段
		{".gaea/work/new-plan.docx", "交付/_draft/方案.docx"},   // _draft 段
		{".gaea/work/c.docx", "交付/测算草稿.xlsx"},               // 文件名带「草稿」
	}
	seed(".gaea/work/draft.xlsx", "旧A")
	seed(".gaea/work/draft2.xlsx", "新A")
	seed("交付/_draft/方案.docx", "旧B")
	seed(".gaea/work/new-plan.docx", "新B")
	seed("交付/测算草稿.xlsx", "旧C")
	seed(".gaea/work/c.docx", "新C")
	for i, p := range pairs {
		out, err := m.Execute(context.Background(), mustArgs(t, map[string]any{
			"source": p.src, "destination": p.dst, "overwrite": true,
		}))
		if err != nil {
			t.Fatalf("豁免件 #%d 覆盖仍应完成: %v（out=%s）", i, err, out)
		}
		if strings.Contains(out, "快照") {
			t.Errorf("豁免件 #%d（%s）不应留快照: %s", i, p.dst, out)
		}
	}
	if _, err := os.Stat(filepath.Join(root, ".gaea", "versions")); !os.IsNotExist(err) {
		t.Fatalf("豁免面覆盖不应建出 .gaea/versions: %v", err)
	}

	// latest.xlsx：含 test 子串但左侧是字母（latest）——正式名不豁免，要留快照。
	seed("交付/latest.xlsx", "旧L")
	seed(".gaea/work/newest.xlsx", "新L")
	out, err := m.Execute(context.Background(), mustArgs(t, map[string]any{
		"source": ".gaea/work/newest.xlsx", "destination": "交付/latest.xlsx", "overwrite": true,
	}))
	if err != nil || !strings.Contains(out, "上一版已留快照") {
		t.Fatalf("latest.xlsx 不豁免、覆盖应留快照: %v %s", err, out)
	}
	matches, merr := filepath.Glob(filepath.Join(root, ".gaea", "versions", "交付", "latest", "*.xlsx"))
	if merr != nil || len(matches) != 1 {
		t.Fatalf("latest.xlsx 应恰留一份快照: %v %v", matches, merr)
	}
}

// TestMoveSnapshotExemptUnit moveSnapshotExempt / moveNameHasToken 判定内核的
// 规则表（含 V4 2026-11-26 对码钉的词边界用例）。
func TestMoveSnapshotExemptUnit(t *testing.T) {
	cases := []struct {
		rel  string
		want bool
	}{
		{".gaea/work/draft.xlsx", true}, // .gaea/work/ 段
		{`.gaea\work\probe.docx`, true}, // 反斜杠归一后命中 .gaea/work/ 段
		{"交付/_draft/方案.docx", true},     // _draft 段
		{"交付/_probe/方案.docx", true},     // _probe 段
		{"交付/测算草稿.xlsx", true},          // 中文特征词子串
		{"交付/临时汇总.docx", true},          // 中文特征词子串
		{"交付/test-plan.xlsx", true},     // ASCII 特征词左侧是分隔符
		{"交付/my draft.docx", true},      // 空格左侧
		{"交付/latest.xlsx", false},       // latest 内含 test，左侧是字母 → 不豁免
		{"交付/contest.docx", false},      // contest 内含 test，左侧是字母 → 不豁免
		{"交付/方案.docx", false},           // 正式名
		{"交付/测算.xlsx", false},
	}
	for _, c := range cases {
		if got := moveSnapshotExempt(c.rel); got != c.want {
			t.Errorf("moveSnapshotExempt(%q) = %v, want %v", c.rel, got, c.want)
		}
	}
}
