package builtin

// memory_search 工具测试（2026-11-29 记忆体系从零重建：工具绑定本引擎的
// 记忆会话，实例化；跨板块、跨工作区在会话视图里就没有入口，这里钉住工具
// 侧的参数闸、按名读取与结果形态）。

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/mnemo"
)

// memSessionFor 在临时记忆根开一个办公板块的会话。ws 是工作区路径（可空）。
func memSessionFor(t *testing.T, ws string) *mnemo.Session {
	t.Helper()
	st, err := mnemo.Open(mnemo.Options{Root: t.TempDir()})
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })
	se, err := st.Session(context.Background(), mnemo.SessionOptions{
		Scope: mnemo.Scope{Board: mnemo.BoardOffice, Workspace: ws},
	})
	if err != nil {
		t.Fatalf("Session: %v", err)
	}
	return se
}

func TestMemorySearchByNameReadsFullAndTouches(t *testing.T) {
	ctx := context.Background()
	se := memSessionFor(t, t.TempDir())
	if _, err := se.Save(ctx, mnemo.LevelWorkspace, mnemo.Entry{
		Name: "client-xlsx-preference", Title: "客户偏好", Summary: "报表交付偏好 XLSX 格式",
		Body: "报表一律交付 XLSX，不要 PDF。", Type: mnemo.TypeProject,
	}); err != nil {
		t.Fatal(err)
	}
	ms := NewMemorySearch(se)
	out, err := ms.Execute(ctx, p3Args(t, map[string]any{"name": "Client-XLSX-Preference"}))
	if err != nil {
		t.Fatalf("按名读: %v", err)
	}
	for _, want := range []string{memorySearchDisclaimer, "客户偏好 [MEM:client-xlsx-preference]", "类型 project", "报表一律交付 XLSX"} {
		if !strings.Contains(out, want) {
			t.Errorf("全文应含 %q：%s", want, out)
		}
	}
	if e, ok := se.Get("client-xlsx-preference"); !ok || e.UseCount != 1 {
		t.Errorf("读取即使用，应记一次触达：use=%d ok=%v", e.UseCount, ok)
	}
}

func TestMemorySearchQueryListsHits(t *testing.T) {
	ctx := context.Background()
	se := memSessionFor(t, t.TempDir())
	if _, err := se.Save(ctx, mnemo.LevelWorkspace, mnemo.Entry{
		Name: "client-xlsx-preference", Title: "客户偏好", Summary: "客户偏好报表用 XLSX 格式",
		Body: "报表一律交付 XLSX。", Type: mnemo.TypeProject,
	}); err != nil {
		t.Fatal(err)
	}
	ms := NewMemorySearch(se)
	out, err := ms.Execute(ctx, p3Args(t, map[string]any{"query": "客户偏好"}))
	if err != nil || !strings.Contains(out, "找到 1 条相关记忆") || !strings.Contains(out, "客户偏好 [client-xlsx-preference]：客户偏好报表用 XLSX 格式") {
		t.Fatalf("检索应列出命中（名称+摘要形态）: %q %v", out, err)
	}
	if out, err := ms.Execute(ctx, p3Args(t, map[string]any{"query": "量子纠缠"})); err != nil || out != "没有相关的记忆。" {
		t.Fatalf("无关查询应如实报零: %q %v", out, err)
	}
}

func TestMemorySearchArgGate(t *testing.T) {
	ctx := context.Background()
	ms := NewMemorySearch(memSessionFor(t, ""))
	if _, err := ms.Execute(ctx, json.RawMessage(`{}`)); err == nil || !strings.Contains(err.Error(), "至少给一个") {
		t.Fatalf("query 与 name 都缺应正确失败: %v", err)
	}
	if _, err := ms.Execute(ctx, p3Args(t, map[string]any{"name": "no-such"})); err == nil || !strings.Contains(err.Error(), "不存在") {
		t.Fatalf("读不存在的名称应报错: %v", err)
	}
	if _, err := ms.Execute(ctx, json.RawMessage(`{bad`)); err == nil {
		t.Fatal("坏 JSON 应报错")
	}
	if _, err := NewMemorySearch(nil).Execute(ctx, p3Args(t, map[string]any{"query": "x"})); err == nil || !strings.Contains(err.Error(), "不可用") {
		t.Fatalf("没有记忆会话时应如实报不可用: %v", err)
	}
}

func TestMemorySearchFlagsInvalidEntry(t *testing.T) {
	ctx := context.Background()
	se := memSessionFor(t, t.TempDir())
	if _, err := se.Save(ctx, mnemo.LevelWorkspace, mnemo.Entry{
		Name: "old-rule", Title: "旧规矩", Summary: "旧的交付规矩", Body: "旧的交付规矩正文。", Type: mnemo.TypeProject,
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := se.Invalidate("old-rule", "已被新规矩取代", "new-rule"); err != nil {
		t.Fatal(err)
	}
	out, err := NewMemorySearch(se).Execute(ctx, p3Args(t, map[string]any{"name": "old-rule"}))
	if err != nil || !strings.Contains(out, "这条记忆已失效：已被新规矩取代") || !strings.Contains(out, "[new-rule]") {
		t.Fatalf("失效条目按名读应带失效提示: %q %v", out, err)
	}
	if out, _ := NewMemorySearch(se).Execute(ctx, p3Args(t, map[string]any{"query": "旧的交付规矩"})); strings.Contains(out, "old-rule") {
		t.Fatalf("失效条目不应再被检索到: %q", out)
	}
}

func TestMemorySearchSeesOnlyItsSession(t *testing.T) {
	ctx := context.Background()
	wsA, wsB := t.TempDir(), t.TempDir()
	a := memSessionFor(t, wsA)
	if _, err := a.Save(ctx, mnemo.LevelWorkspace, mnemo.Entry{
		Name: "project-a-secret", Title: "甲项目", Summary: "甲项目的专属约束", Body: "甲项目的专属约束正文。", Type: mnemo.TypeProject,
	}); err != nil {
		t.Fatal(err)
	}
	b := memSessionFor(t, wsB) // 另一个记忆根：模拟另一台引擎 / 另一个板块
	out, err := NewMemorySearch(b).Execute(ctx, p3Args(t, map[string]any{"query": "甲项目的专属约束"}))
	if err != nil || out != "没有相关的记忆。" {
		t.Fatalf("别的会话不应查到这条记忆: %q %v", out, err)
	}
	if _, err := NewMemorySearch(b).Execute(ctx, p3Args(t, map[string]any{"name": "project-a-secret"})); err == nil {
		t.Fatal("别的会话不应读得到这条记忆")
	}
}

func TestMemorySearchCompactSchemaHasNoKind(t *testing.T) {
	ms := NewMemorySearch(nil)
	if strings.Contains(string(ms.CompactSchema()), `"kind"`) {
		t.Errorf("compact schema 不应再有 kind（记忆三分类已退役）：%s", ms.CompactSchema())
	}
	for _, m := range []map[string]any{{"action": "save"}, {"session": true}, {"subject_key": "x"}, {"kind": "episodic"}} {
		var full map[string]any
		if err := json.Unmarshal(ms.Schema(), &full); err != nil {
			t.Fatal(err)
		}
		props := full["properties"].(map[string]any)
		for k := range m {
			if _, ok := props[k]; ok {
				t.Errorf("schema 不应再有参数 %q", k)
			}
		}
	}
}
