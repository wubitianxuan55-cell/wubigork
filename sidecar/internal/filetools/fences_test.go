package filetools

// fences_test.go — 读/写面围栏回归（凭据围栏 B1 + 会话件围栏）。
//
// V4 来源：internal/gaea/tool/builtin/revision_cas_test.go 的
// TestCredentialFenceRules / TestCredentialFenceReadFile 与
// sessiondir_fence_test.go 的 TestSessionDirFenceRule / TestReadFileSessionFence /
// TestWriteFenceInConfine / TestGrepSessionFenceSkips。V4 拒绝走
// tool.Failure{CodeDenied} 结构化断言，V5 旁车改裸 error——同语义改断言裸
// error 文案前缀（CREDENTIAL_DENIED / SESSION_DENIED）；写侧对称面 V4 经
// confine 统一拦，V5 confine 不迁，三件写工具各自入口拦（move_file 源/目标
// 两头，2026-12-27 审计补齐）；TestGrepSessionFenceSkips 的 V4 主体是 grep
// 工具，V5 无 grep（file_search + bash grep 取代），改钉 file_search 的同一
// 道会话件闸。凭据段序列规则（.config/gcloud、AppData/Roaming/gcloud）为
// 2026-12-27 修复（V4 同病：复合键按单段匹配永远够不着）。

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// TestCredentialFenceRules 凭据围栏规则表（V4 25 条路径 + 反斜杠形态）：
// 目录段+名字双轨命中；普通文件名不误伤。
func TestCredentialFenceRules(t *testing.T) {
	cases := []struct {
		path string
		want bool
	}{
		{".env", true}, {".env.local", true}, {"config/.env.production", true},
		{".netrc", true}, {".git-credentials", true},
		{".ssh/known_hosts", true}, {"home/user/.ssh/id_rsa", true},
		{".aws/credentials", true}, {".kube/config", true}, {".gnupg/pubring.kbx", true},
		{".docker/config.json", true},
		{"keys/id_rsa", true}, {"backup/server.pem", true}, {"cert.pfx", true},
		{"client.p12", true}, {"host.key", true}, {"tunnel.ppk", true}, {"app.keystore", true},
		{"more/.env.staging", true},
		{"deep/nest/.azure/profile.json", true},
		// 段序列规则（2026-12-27 修复：复合键 ".config/gcloud" 此前按单段匹配
		// 永远够不着，~/.config/gcloud/ 下的真实凭据不在围栏内——V4 同病）。
		{"users/me/.config/gcloud/legacy_credentials/x.json", true},
		{".config/gcloud/access_tokens.db", true},
		// Windows 的 gcloud SDK 凭据目录：%APPDATA%\gcloud\。
		{"users/me/AppData/Roaming/gcloud/legacy_credentials/x.json", true},
		{`C:\users\me\AppData\Roaming\gcloud\access_tokens.db`, true},
		// 不该拦的
		{"main.go", false}, {"notes.txt", false}, {"docs/office.docx", false},
		{"env.txt", false}, {"branch/main.go", false}, {"报表.xlsx", false},
		{"keys/说明.md", false},
		{"pen.keynote.md", false}, // .key 是后缀规则；keynote 不命中
		// 段序列规则的负向对照：同名前缀 / 同形不同目录不误伤。
		{"users/me/.config/gcloudx/creds.json", false},
		{"users/me/.config/other/creds.json", false},
		{"users/me/AppData/Roaming/gcloudsdk/creds.json", false},
	}
	for _, c := range cases {
		if _, got := credentialFenceRule(c.path); got != c.want {
			t.Errorf("credentialFenceRule(%q) = %v, want %v", c.path, got, c.want)
		}
	}
	// Windows 反斜杠形态。
	if _, got := credentialFenceRule(`home\.ssh\id_rsa`); !got {
		t.Error("反斜杠路径应命中围栏")
	}
	// 段序列命中规则文案照现有风格（目录段 <复合路径>/）。
	if rule, got := credentialFenceRule("users/me/.config/gcloud/legacy_credentials/x.json"); !got || rule != "目录段 .config/gcloud/" {
		t.Errorf("gcloud 段序列命中规则文案 = %q, want 目录段 .config/gcloud/", rule)
	}
	if rule, got := credentialFenceRule("users/me/AppData/Roaming/gcloud/tokens.db"); !got || rule != "目录段 AppData/Roaming/gcloud/" {
		t.Errorf("Windows gcloud 段序列命中规则文案 = %q, want 目录段 AppData/Roaming/gcloud/", rule)
	}
}

// TestSessionDirFenceRule 会话件围栏规则表：.gaea/sessions 段序列命中
// （大小写/斜杠双形态/嵌套深度无关）；非会话形态不误伤（V4 同名测试）。
func TestSessionDirFenceRule(t *testing.T) {
	cases := []struct {
		path string
		want bool
	}{
		{`C:\ws\.gaea\sessions\a.jsonl`, true},
		{`/ws/.gaea/sessions/sub/b.gaea-log.jsonl`, true},
		{`/WS/.GAEA/Sessions/c.jsonl`, true},  // 大小写不敏感
		{`.gaea/sessions/d.jsonl`, true},      // 相对形态
		{`/ws/.gaea/other/x.jsonl`, false},    // .gaea 其他子树不拦
		{`/ws/sessions/a.jsonl`, false},       // 无 .gaea 前缀不拦
		{`/ws/.gaea-sessions/a.jsonl`, false}, // 段相等才命中
		{`/ws/notes.md`, false},
	}
	for _, c := range cases {
		if got := SessionDirFenceRule(c.path); got != c.want {
			t.Errorf("SessionDirFenceRule(%q) = %v, want %v", c.path, got, c.want)
		}
	}
}

// TestCredentialFenceReadFile 集成：read_file 读凭据形态路径被拒
// （CREDENTIAL_DENIED），普通文件不受影响（V4 同名测试）。
func TestCredentialFenceReadFile(t *testing.T) {
	ws := t.TempDir()
	r := NewReadFileTool(ws)
	for _, name := range []string{".env", "config/.aws/credentials", "keys/id_rsa"} {
		full := filepath.Join(ws, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(full, []byte("SECRET"), 0o644); err != nil {
			t.Fatal(err)
		}
		_, err := r.Execute(bg(), mustArgs(t, map[string]any{"path": name}))
		if err == nil || !strings.Contains(err.Error(), "CREDENTIAL_DENIED") {
			t.Fatalf("read_file %s 应 CREDENTIAL_DENIED: %v", name, err)
		}
	}
	// 普通文件不受影响。
	if err := os.WriteFile(filepath.Join(ws, "普通.md"), []byte("正文"), 0o644); err != nil {
		t.Fatal(err)
	}
	if out, err := r.Execute(bg(), mustArgs(t, map[string]any{"path": "普通.md"})); err != nil || !strings.Contains(out, "正文") {
		t.Fatalf("普通文件应正常读: %q %v", clip(out, 80), err)
	}
}

// TestReadFileSessionFence 集成：read_file 读 .gaea/sessions 件被拒
// （SESSION_DENIED + bash head/tail 分页指引——V4 指引里的 session_search 是
// 宿主半边专属，V5 旁车收缩为 head/tail），相邻 .gaea 件不受影响
// （V4 TestReadFileSessionFence）。
func TestReadFileSessionFence(t *testing.T) {
	dir := t.TempDir()
	sessions := filepath.Join(dir, ".gaea", "sessions")
	if err := os.MkdirAll(sessions, 0o755); err != nil {
		t.Fatal(err)
	}
	big := filepath.Join(sessions, "s1.gaea.jsonl")
	if err := os.WriteFile(big, []byte("{\"kind\":\"message\",\"text\":\"会话原文行\"}\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	plain := filepath.Join(dir, ".gaea", "notes.md")
	if err := os.WriteFile(plain, []byte("普通工作区件"), 0o644); err != nil {
		t.Fatal(err)
	}

	tf := NewReadFileTool(dir)
	_, err := tf.Execute(bg(), mustArgs(t, map[string]any{"path": big}))
	if err == nil {
		t.Fatal("读 .gaea/sessions 件应被围栏拒绝")
	}
	if !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("拒绝文案缺 SESSION_DENIED 前缀: %v", err)
	}
	if !strings.Contains(err.Error(), "head/tail") {
		t.Fatalf("拒绝文案应给 bash head/tail 分页出口: %v", err)
	}
	if _, err := tf.Execute(bg(), mustArgs(t, map[string]any{"path": plain})); err != nil {
		t.Fatalf(".gaea 非 sessions 子树不应被拦: %v", err)
	}
}

// TestWriteFenceInConfine 写侧对称面（V4 同名测试；2026-12-27 审计补 move_file
// 源/目标两头）：V4 的主体是 confine(nil, 会话件) 直接拒 + write_file 集成；
// V5 无 confine（有意差异），对应物=三件写工具各自入口的会话件围栏——
// write_file / edit_file / move_file 对 .gaea/sessions/ 写入一律 SESSION_DENIED；
// edit 拒绝后文件字节不变。V4 的 confine 直调半边由 write_file 集成半边承接。
func TestWriteFenceInConfine(t *testing.T) {
	dir := t.TempDir()
	sessionsDir := filepath.Join(dir, ".gaea", "sessions")
	if err := os.MkdirAll(sessionsDir, 0o755); err != nil {
		t.Fatal(err)
	}
	sessionFile := filepath.Join(sessionsDir, "s1.gaea.jsonl")
	sessionBody := "{\"kind\":\"message\"}\n"
	if err := os.WriteFile(sessionFile, []byte(sessionBody), 0o644); err != nil {
		t.Fatal(err)
	}
	plain := filepath.Join(dir, "普通.md")
	if err := os.WriteFile(plain, []byte("正文"), 0o644); err != nil {
		t.Fatal(err)
	}

	// write_file 直写会话件。
	if _, err := NewWriteFileTool(dir).Execute(bg(), mustArgs(t, map[string]any{
		"path": sessionFile, "content": "污染",
	})); err == nil || !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("write_file 写会话件应被拒: %v", err)
	}
	// edit_file 改会话件：拒绝且文件字节不变。
	if _, err := NewEditFileTool(dir).Execute(bg(), mustArgs(t, map[string]any{
		"path": sessionFile, "old_string": "message", "new_string": "篡改",
	})); err == nil || !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("edit_file 改会话件应被拒: %v", err)
	}
	if raw, rerr := os.ReadFile(sessionFile); rerr != nil || string(raw) != sessionBody {
		t.Fatalf("拒绝后会话件应字节不变: %q %v", string(raw), rerr)
	}
	// move_file：源在 sessions 内（搬走也不行）。
	if _, err := NewMoveFileTool(dir).Execute(bg(), mustArgs(t, map[string]any{
		"source": sessionFile, "destination": plain,
	})); err == nil || !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("move_file 源在会话件应被拒: %v", err)
	}
	// move_file：目标在 sessions 内（垃圾覆盖会话历史也不行）。
	if _, err := NewMoveFileTool(dir).Execute(bg(), mustArgs(t, map[string]any{
		"source": plain, "destination": filepath.Join(sessionsDir, "污染.jsonl"),
	})); err == nil || !strings.Contains(err.Error(), "SESSION_DENIED") {
		t.Fatalf("move_file 目标在会话件应被拒: %v", err)
	}
	// 反向对照：普通文件同一族操作不受围栏影响。
	if _, err := NewWriteFileTool(dir).Execute(bg(), mustArgs(t, map[string]any{
		"path": plain, "content": "新正文",
	})); err != nil {
		t.Fatalf("普通文件 write_file 不应被拦: %v", err)
	}
}

// TestGrepSessionFenceSkips 会话件围栏跳过（V4 同名测试）：V4 主体是 grep 显式
// root 指进 sessions 时逐件跳过并记账；V5 无 grep 工具（file_search + bash grep
// 取代），file_search 有同一道闸——检索路径显式指进 .gaea/sessions 时逐件跳过、
// 记账进回执、内容绝不入结果。
func TestGrepSessionFenceSkips(t *testing.T) {
	dir := t.TempDir()
	sessions := filepath.Join(dir, ".gaea", "sessions")
	if err := os.MkdirAll(sessions, 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(filepath.Join(sessions, "s1.gaea.jsonl"), []byte("早啊，包含 关键词 的行\n"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	out, err := NewFileSearchTool(dir).Execute(bg(), mustArgs(t, map[string]any{
		"paths": []string{sessions}, "query": "关键词"}))
	if err != nil {
		t.Fatalf("file_search: %v", err)
	}
	if !strings.Contains(out, "会话件 1") {
		t.Fatalf("回执应记会话围栏跳过：%s", out)
	}
	if strings.Contains(out, "早啊") {
		t.Fatal("被围栏跳过的件不得产生命中")
	}
}
