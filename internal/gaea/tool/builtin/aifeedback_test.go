package builtin

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/feedback"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/tool"
)

// AI 反馈工具（2026-11-20 立项；2026-11-29 包 1b 加强）：不用问用户、上下文程序带、
// 永不进上下文。

func feedbackStore(t *testing.T) *feedback.Store {
	t.Helper()
	st, err := feedback.Open(filepath.Join(t.TempDir(), "feedback"))
	if err != nil {
		t.Fatal(err)
	}
	return st
}

func newFeedbackTool(t *testing.T) (*AIFeedback, *feedback.Store) {
	st := feedbackStore(t)
	return NewAIFeedback(st, feedback.Context{Board: "wenxue", Workspace: `D:\书\星轨`, Model: "glm-5.4"}), st
}

// failedMsg 造一条失败信封形态的工具消息（trailing 模拟循环守卫追加的纯文本）。
func failedMsg(name, errMsg, trailing string) provider.Message {
	body, _ := json.Marshal(map[string]any{
		"ok": false, "code": "validation_error", "error": errMsg, "data": map[string]any{"tool": name},
	})
	return provider.Message{Role: provider.RoleTool, Name: name, Content: string(body) + trailing}
}

func TestAIFeedback_ContextComesFromProgram(t *testing.T) {
	fb, st := newFeedbackTool(t)
	feedback.SetAppVersion("4.544.0")
	defer feedback.SetAppVersion("")
	msgs := []provider.Message{
		{Role: provider.RoleUser, Content: "生成竣工报告"},
		{Role: provider.RoleTool, Name: "read_file", Content: `{"ok":true,"data":{"tool":"read_file"}}`},
		failedMsg("longdoc_build", "pass-1 导出失败：D:\\新工作\\黄甲\\a.docx 第 12 段", "\n\n[loop guard] has now failed 3 times…"),
		{Role: provider.RoleUser, Content: "[System note: 参数被截断]"},
	}
	_, err := fb.ExecuteWithContext(context.Background(), tool.ToolContext{SessionID: "sess-9", Messages: msgs}, json.RawMessage(
		`{"title":"目录两遍法报错","detail":"longdoc_build 导出失败，期望 TOC 保留","tool":"longdoc_build","category":"tool-friction","severity":"high"}`))
	if err != nil {
		t.Fatal(err)
	}
	got := st.List()
	if len(got) != 1 {
		t.Fatalf("应入库一条: %+v", got)
	}
	c := got[0].Context
	if c.Source != feedback.ContextSourceProgram || c.Board != "wenxue" || c.Workspace != `D:\书\星轨` ||
		c.Model != "glm-5.4" || c.AppVersion != "4.544.0" || c.SessionID != "sess-9" {
		t.Fatalf("上下文应由程序带上: %+v", c)
	}
	if c.Tool != "longdoc_build" || !strings.HasPrefix(c.Error, "pass-1 导出失败") || c.FailCount != 1 {
		t.Fatalf("点名的工具对得上最近失败时应附上报错首行: %+v", c)
	}
	if got[0].Status != feedback.StatusNew || got[0].Origin != "model" {
		t.Fatalf("新反馈应为待分诊、来路 model: %+v", got[0])
	}
	// 库在独立的 feedback\ 目录下，一条一个文件。
	if _, err := os.Stat(filepath.Join(st.Root(), got[0].ID+".json")); err != nil {
		t.Fatalf("一条反馈一个文件: %v", err)
	}
}

func TestAIFeedback_UnrelatedFailureIsNotAttached(t *testing.T) {
	fb, st := newFeedbackTool(t)
	msgs := []provider.Message{
		failedMsg("bash", "command timed out", ""),
	}
	// 没点名工具、正文也没提 bash：那是别的调用留下的失败，不能带。
	if _, err := fb.ExecuteWithContext(context.Background(), tool.ToolContext{Messages: msgs}, json.RawMessage(
		`{"title":"缺对照矩阵工具","detail":"方案与报告对应关系靠手工拼","category":"missing-capability"}`)); err != nil {
		t.Fatal(err)
	}
	got := st.List()
	if len(got) != 1 || got[0].Context.Tool != "" || got[0].Context.Error != "" {
		t.Fatalf("无关的失败不应附上: %+v", got)
	}
	// 正文提到了那件工具：带上。
	if _, err := fb.ExecuteWithContext(context.Background(), tool.ToolContext{Messages: msgs}, json.RawMessage(
		`{"title":"bash 超时太短","detail":"bash 跑 pytest 30 秒就超时","category":"tool-friction"}`)); err != nil {
		t.Fatal(err)
	}
	got = st.List()
	var withTool int
	for _, it := range got {
		if it.Context.Tool == "bash" && it.Context.Error == "command timed out" {
			withTool++
		}
	}
	if withTool != 1 {
		t.Fatalf("提到工具名时应附上最近失败: %+v", got)
	}
}

func TestAIFeedback_SameProblemAccumulates(t *testing.T) {
	fb, st := newFeedbackTool(t)
	msgs := []provider.Message{failedMsg("bash", "command timed out after 30s", "")}
	args := json.RawMessage(`{"title":"bash 超时太短","detail":"bash 跑 pytest 30 秒就超时","tool":"bash","category":"tool-friction"}`)
	if _, err := fb.ExecuteWithContext(context.Background(), tool.ToolContext{Messages: msgs}, args); err != nil {
		t.Fatal(err)
	}
	out, err := fb.ExecuteWithContext(context.Background(), tool.ToolContext{Messages: msgs}, args)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "同一处问题") || !strings.Contains(out, "第 2 次出现") {
		t.Fatalf("同一处问题再次提交应并入并说明: %s", out)
	}
	if got := st.List(); len(got) != 1 || got[0].Occurrences != 1 {
		t.Fatalf("不应另建条目: %+v", got)
	}
}

func TestAIFeedback_ValidationAndRedaction(t *testing.T) {
	fb, st := newFeedbackTool(t)
	exec := func(args string) error {
		_, err := fb.ExecuteWithContext(context.Background(), tool.ToolContext{}, json.RawMessage(args))
		return err
	}
	cases := []struct{ name, args, want string }{
		{"空 title", `{"title":"","detail":"x"}`, "title"},
		{"空 detail", `{"title":"x","detail":""}`, "detail"},
		{"坏分类", `{"title":"x","detail":"y","category":"noise"}`, "category"},
		{"坏严重度", `{"title":"x","detail":"y","severity":"critical"}`, "severity"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if err := exec(tc.args); err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("应拒绝（含 %q）: %v", tc.want, err)
			}
		})
	}
	if got := st.List(); len(got) != 0 {
		t.Fatalf("被拒的调用不得入库: %+v", got)
	}
	if err := exec(`{"title":"带密钥的报错","detail":"curl -H Authorization: ghp_abcdefghijklmnopqrstuvwxyz0123456789 报 401"}`); err != nil {
		t.Fatal(err)
	}
	got := st.List()
	if len(got) != 1 || strings.Contains(got[0].Detail, "ghp_abcdefghijklmnopqrstuvwxyz0123456789") || !strings.Contains(got[0].Detail, "REDACTED") {
		t.Fatalf("密钥形态应脱敏后才落盘: %+v", got)
	}
}

func TestAIFeedback_GlobalPieceOpensDefaultStore(t *testing.T) {
	userDir := t.TempDir()
	legacy := `{"id":"fb1795831225147660000-1","board":"office","title":"旧条目","detail":"d","createdAt":"2026-11-28T10:00:25+08:00"}` + "\n"
	if err := os.WriteFile(filepath.Join(userDir, feedback.LegacyFile), []byte(legacy), 0o644); err != nil {
		t.Fatal(err)
	}
	old := openDefaultStore
	openDefaultStore = func() *feedback.Store {
		st, err := feedback.OpenAt(userDir)
		if err != nil {
			t.Fatal(err)
		}
		return st
	}
	defer func() { openDefaultStore = old }()
	global := &AIFeedback{}
	out, err := global.ExecuteWithContext(context.Background(), tool.ToolContext{SessionID: "s1"}, json.RawMessage(
		`{"title":"全局件","detail":"没有注入库"}`))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "反馈已记录") {
		t.Fatalf("回执应确认入库: %s", out)
	}
	st, err := feedback.Open(feedback.RootUnder(userDir))
	if err != nil {
		t.Fatal(err)
	}
	got := st.List()
	// 旧库一次性导入 + 新提交 = 2 条；全局件没有归属，上下文只带会话 id。
	if len(got) != 2 {
		t.Fatalf("应含导入的旧条目与新提交: %+v", got)
	}
	var fresh *feedback.Item
	for i := range got {
		if got[i].Title == "全局件" {
			fresh = &got[i]
		}
	}
	if fresh == nil || fresh.Context.SessionID != "s1" || fresh.Context.Board != "" || fresh.Context.Source != feedback.ContextSourceProgram {
		t.Fatalf("全局件上下文不符: %+v", fresh)
	}
	// 没有用户目录：如实报不可用。
	openDefaultStore = func() *feedback.Store { return nil }
	if _, err := global.Execute(context.Background(), json.RawMessage(`{"title":"x","detail":"y"}`)); err == nil || !strings.Contains(err.Error(), "不可用") {
		t.Fatalf("开不了库应报不可用: %v", err)
	}
}

func TestLastFailure(t *testing.T) {
	fail := func(errMsg string) provider.Message { return failedMsg("write_file", errMsg, "") }
	cases := []struct {
		name string
		msgs []provider.Message
		want ToolFailure
	}{
		{"没有失败", []provider.Message{{Role: provider.RoleUser, Content: "hi"}, {Role: provider.RoleTool, Name: "read_file", Content: `{"ok":true}`}}, ToolFailure{}},
		{"策略拦截不算失败", []provider.Message{{Role: provider.RoleTool, Name: "bash", Content: "blocked: permission policy"}}, ToolFailure{}},
		{"越线取最近一次", []provider.Message{
			{Role: provider.RoleUser, Content: "开始"},
			fail("第一个错"),
			{Role: provider.RoleTool, Name: "read_file", Content: `{"ok":true}`},
			failedMsg("edit_file", "anchor not found", "\n\n[loop guard] x"),
		}, ToolFailure{Tool: "edit_file", Error: "anchor not found", Count: 1}},
		{"本轮内同错累计、系统插话不隔断", []provider.Message{
			{Role: provider.RoleUser, Content: "开始"},
			fail("同一个错"),
			{Role: provider.RoleTool, Name: "read_file", Content: `{"ok":true}`},
			fail("同一个错"),
			{Role: provider.RoleUser, Content: "[system] advisory"},
			fail("同一个错"),
		}, ToolFailure{Tool: "write_file", Error: "同一个错", Count: 3}},
		{"真人消息之前的不算", []provider.Message{
			fail("上一轮的错"),
			{Role: provider.RoleUser, Content: "换个任务"},
			{Role: provider.RoleTool, Name: "read_file", Content: `{"ok":true}`},
		}, ToolFailure{}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := LastFailure(tc.msgs); got != tc.want {
				t.Fatalf("got %+v want %+v", got, tc.want)
			}
		})
	}
}

// 契约面：shared 装配 + 只读权限（写 gaea 自管数据区非用户文件）+ 不问用户。
func TestAIFeedback_SpaceAndContract(t *testing.T) {
	var v *AIFeedback
	if v.SpaceTag() != "shared" {
		t.Fatalf("SpaceTag=%q, want shared", v.SpaceTag())
	}
	if !v.ReadOnly() {
		t.Fatal("写 gaea 自管数据区按只读放行（journal 同语义）")
	}
	if !strings.Contains(v.Description(), "不用问用户") || !strings.Contains(v.Description(), "不进任何会话上下文") {
		t.Fatal("描述必须写明不问用户、不进上下文")
	}
	var full, compact struct {
		Properties map[string]json.RawMessage `json:"properties"`
	}
	if err := json.Unmarshal(v.Schema(), &full); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(v.CompactSchema(), &compact); err != nil {
		t.Fatal(err)
	}
	if _, ok := full.Properties["board"]; ok {
		t.Fatal("板块不再让模型填")
	}
	if _, ok := full.Properties["tool"]; !ok {
		t.Fatal("应可点名工具")
	}
	if _, ok := compact.Properties["tool"]; !ok || compact.Properties["tool"] == nil {
		t.Fatal("紧凑 schema 也要能点名工具")
	}
	if _, ok := tool.LookupBuiltin("ai_feedback"); !ok {
		t.Fatal("全局件仍应注册（CLI / TUI 宿主）")
	}
}
