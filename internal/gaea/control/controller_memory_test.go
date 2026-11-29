package control

// 控制器记忆接缝测试（2026-11-29 记忆体系重建）：逐轮召回、尾部提示排队、
// 规则文档写入口、引用触达、remember 的恒确认与自带确认卡摘要。记忆的读写与
// 检索本身在 mnemo 包测，这里只钉控制器怎么用它。

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gaea/gaea/internal/gaea/agent"
	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/mnemo"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/tool"
	"github.com/gaea/gaea/internal/gaea/tool/builtin"
)

// newMemoryController 在临时记忆根开一个办公板块会话并装配控制器；ws 是会话的
// 工作区路径。
func newMemoryController(t *testing.T, opts Options, ws string) (*Controller, *mnemo.Session) {
	t.Helper()
	st, err := mnemo.Open(mnemo.Options{Root: t.TempDir()})
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })
	se, err := st.Session(context.Background(), mnemo.SessionOptions{Scope: mnemo.Scope{Board: mnemo.BoardOffice, Workspace: ws}})
	if err != nil {
		t.Fatalf("Session: %v", err)
	}
	opts.Memory = se
	if opts.Sink == nil {
		opts.Sink = event.Discard
	}
	return New(opts), se
}

func TestComposeRecallAndMemoryUpdate(t *testing.T) {
	c, se := newMemoryController(t, Options{}, t.TempDir())
	p1 := se.Prefix()
	if _, err := se.Save(context.Background(), mnemo.LevelWorkspace, mnemo.Entry{
		Name: "export-format", Title: "交付格式", Summary: "交付文件一律导出 PDF",
		Body: "交付文件一律导出 PDF，不要 Word。", Type: mnemo.TypeProject,
	}); err != nil {
		t.Fatal(err)
	}

	// 排队的记忆改动随下一轮发出；召回块按本轮输入注入；下一轮不再重复提示。
	c.QueueMemory(`Saved memory "export-format": 交付文件一律导出 PDF`)
	out := c.Compose("交付文件导出什么格式")
	for _, want := range []string{"<memory-update>", `Saved memory "export-format"`, "## 记忆上下文", "[MEM:export-format]", "交付文件一律导出 PDF，不要 Word。"} {
		if !strings.Contains(out, want) {
			t.Errorf("Compose 结果应含 %q：\n%s", want, out)
		}
	}
	if strings.Index(out, "<memory-update>") < strings.Index(out, "## 记忆上下文") {
		t.Error("召回块应在最前（先于 memory-update 与用户原文）")
	}
	out2 := c.Compose("交付文件导出什么格式")
	if strings.Contains(out2, "<memory-update>") || !strings.Contains(out2, "[MEM:export-format]") {
		t.Errorf("提示只发一轮，召回每轮照常：\n%s", out2)
	}
	// 空提示不排队。
	c.QueueMemory("   ")
	if got := c.Compose("还有别的吗"); strings.Contains(got, "<memory-update>") {
		t.Error("空白提示不应排队")
	}
	// 召回与触达都不翻动前缀。
	if se.Prefix() != p1 {
		t.Error("召回不应改前缀")
	}
}

func TestComposeWithoutMemoryIsNoop(t *testing.T) {
	c := New(Options{Sink: event.Discard})
	if got := c.Compose("你好"); got != "你好" {
		t.Errorf("记忆关闭时 Compose 不应改动输入：%q", got)
	}
	if _, err := c.QuickAdd("一条笔记"); err != errMemoryDisabled {
		t.Errorf("记忆关闭时快记应报未启用：%v", err)
	}
	if _, err := c.SaveDoc("x.md", "y"); err != errMemoryDisabled {
		t.Errorf("记忆关闭时保存文档应报未启用：%v", err)
	}
	c.QueueMemory("note") // 不 panic 即可
	if c.Memory() != nil {
		t.Error("没有装配记忆时 Memory() 应为 nil")
	}
	c.RefreshMemory() // nil 会话上是空操作
}

func TestQuickAddAndSaveDoc(t *testing.T) {
	ws := t.TempDir()
	c, _ := newMemoryController(t, Options{}, ws)

	path, err := c.QuickAdd("交付前先跑一遍自检")
	if err != nil {
		t.Fatalf("QuickAdd: %v", err)
	}
	if path != filepath.Join(ws, "AGENTS.md") {
		t.Errorf("没有现成文档时应新建工作区 AGENTS.md：%s", path)
	}
	body, _ := os.ReadFile(path)
	if !strings.Contains(string(body), "## Notes") || !strings.Contains(string(body), "- 交付前先跑一遍自检") {
		t.Errorf("笔记应作为列表项落在 Notes 节：%s", body)
	}
	if _, err := c.QuickAdd("第二条"); err != nil {
		t.Fatal(err)
	}
	if out := c.Compose("继续"); !strings.Contains(out, "was just appended with this note: 第二条") {
		t.Errorf("快记应排尾部提示让本轮生效：\n%s", out)
	}

	// 面板编辑器保存：覆盖正文 + 排尾部提示；非规则文档路径被拒。
	if _, err := c.SaveDoc(path, "# 项目记忆\n\n- 交付前自检\n"); err != nil {
		t.Fatalf("SaveDoc: %v", err)
	}
	body, _ = os.ReadFile(path)
	if strings.TrimSpace(string(body)) != "# 项目记忆\n\n- 交付前自检" {
		t.Errorf("SaveDoc 应覆盖正文：%s", body)
	}
	if out := c.Compose("继续"); !strings.Contains(out, "was just edited") || !strings.Contains(out, "- 交付前自检") {
		t.Errorf("保存文档应把新正文排进尾部提示：\n%s", out)
	}
	if _, err := c.SaveDoc(filepath.Join(ws, "README.md"), "x"); err == nil {
		t.Error("非规则文档路径应被拒绝")
	}
}

func TestTouchMemoryCitations(t *testing.T) {
	c, se := newMemoryController(t, Options{}, t.TempDir())
	exec := agent.New(nil, nil, agent.NewSession(""), agent.Options{}, event.Discard)
	c.executor = exec
	for _, e := range []mnemo.Entry{
		{Name: "export-format", Title: "交付格式", Summary: "交付用 PDF", Body: "交付用 PDF。", Type: mnemo.TypeProject},
		{Name: "review-flow", Title: "评审流程", Summary: "先评审再发", Body: "先评审再发。", Type: mnemo.TypeProject},
	} {
		if _, err := se.Save(context.Background(), mnemo.LevelWorkspace, e); err != nil {
			t.Fatal(err)
		}
	}
	exec.Session().Seed([]provider.Message{
		{Role: provider.RoleUser, Content: "交付用什么格式"},
		{Role: provider.RoleAssistant, Content: "用 PDF [MEM:export-format]。另见 [MEM:Review-Flow] 与幻觉键 [MEM:no-such]。"},
	})
	c.touchMemoryCitations()
	for _, name := range []string{"export-format", "review-flow"} {
		if got, ok := se.Get(name); !ok || got.UseCount != 1 {
			t.Errorf("%s 应记一次使用（引用对大小写不敏感）：use=%d ok=%v", name, got.UseCount, ok)
		}
	}
	if _, ok := se.Get("no-such"); ok {
		t.Error("不存在的键不应凭空出现")
	}
	// 记忆关闭时静默。
	New(Options{Sink: event.Discard}).touchMemoryCitations()
}

func TestRememberApprovalUsesToolSubject(t *testing.T) {
	c, se := newMemoryController(t, Options{}, t.TempDir())
	c.reg = tool.NewRegistry()
	c.reg.Add(builtin.NewRemember(se))
	cards := make(chan event.Approval, 4)
	c.sink = event.FuncSink(func(e event.Event) {
		if e.Kind == event.ApprovalRequest {
			cards <- e.Approval
		}
	})
	args := json.RawMessage(`{"name":"prefers-outline","title":"用户偏好","description":"喜欢先给大纲再展开","type":"user","body":"**Why:** 太长看不过来"}`)
	done := make(chan bool, 1)
	go func() {
		allow, _, _, err := gateApprover{c}.Approve(context.Background(), "remember", "", args)
		done <- allow && err == nil
	}()
	var card event.Approval
	select {
	case card = <-cards:
	case <-time.After(2 * time.Second):
		t.Fatal("remember 应弹确认卡")
	}
	// 卡片摘要来自注册表里的工具实例（读得到本引擎的会话），不是只看参数的纯函数。
	if card.Tool != "remember" || card.Source != event.ApprovalSourceHardAsk {
		t.Errorf("卡片应是 remember 的 hard_ask： %+v", card)
	}
	if !strings.HasPrefix(card.Subject, "写入记忆：用户偏好") || !strings.Contains(card.Subject, "喜欢先给大纲再展开") ||
		!strings.Contains(card.Subject, "类型 user") || !strings.Contains(card.Subject, "板块级") {
		t.Errorf("确认卡摘要应带标题 / 钩子 / 类型 / 归属：%q", card.Subject)
	}
	c.Approve(card.ID, DecisionAllowOnce)
	select {
	case ok := <-done:
		if !ok {
			t.Fatal("批准后应放行")
		}
	case <-time.After(2 * time.Second):
		t.Fatal("批准后闸门应返回")
	}
}

func TestRememberSubjectFallbackWithoutToolInstance(t *testing.T) {
	c := New(Options{Sink: event.Discard})
	if s := c.approvalSubjectFor(context.Background(), "remember", json.RawMessage(`{"description":"x"}`)); s == "" {
		t.Error("没有注册工具实例时应回落到通用摘要")
	}
	// 工具实例给了空串（参数不合法）也回落，不让卡片空着。
	c, se := newMemoryController(t, Options{}, t.TempDir())
	c.reg = tool.NewRegistry()
	c.reg.Add(builtin.NewRemember(se))
	if s := c.approvalSubjectFor(context.Background(), "remember", json.RawMessage(`{"description":"x","body":"y","level":"nope"}`)); s == "" {
		t.Error("工具实例给空摘要时应回落到通用摘要")
	}
	// 升级申请被拒：remember 是恒确认工具，拿不到「一条规则管所有」。
	c.hardAskTools = map[string]bool{}
	if granted, decision, _ := c.RequestPermission(context.Background(), "remember", "", "想记点东西"); granted || decision != "refused_hardask" {
		t.Errorf("remember 不接受升级申请：(%v,%q)", granted, decision)
	}
}
