package costtools

// v4_cadask_test.go — 移植 V4 internal/gaea/tool/builtin/cad_ask_test.go 的
// TestCadAskGuards（cad_ask 守卫面单测；V5 该工具迁在 costtools/cadask.go——
// 轻形态，officetools 台账分片登记的「待 costtools 线认领」即此件）。
// 测试函数名与 V4 逐字一致。V4 的 tool.Failure → V5 裸 error（Execute 直接回 error）。
// 渲染+视觉问答的 happy path 由 cad 包单测（解析/渲图）与工具面板端到端覆盖，
// 本处不重复起真模型——口径同 V4。
//
// 与 V4 的差异（均为 V5 轻形态的有意口径，非移植丢失）：
//   - ReadOnly：V4 断言 ReadOnly()==true（图纸零写入红线）→ V5 注册面 ReadOnlyHint=false
//     （sidecar/main.go reg(cadTool…, false, …) 的「如实标注」注释：cad_ask 落渲染
//     PNG，不是只读）——解析半边仍只读，改钉描述口径；
//   - ModelBacked：V4 调本地视觉模型、有 mt_ 运行记录面 → V5 轻形态无该门面，
//     视觉问答改 ask=true + 模型中心「识图」绑定（cadask.go 包头注释）——钉描述口径；
//   - 空 question：V4 必填、缺了报错 → V5 Schema 标「可选」（无 question 走全量清单，
//     定向清单是增量）——该断言撤下；
//   - ReadTarget / compactDesc / compactSchema / spaceTags：V4 builtin 门面（读目标
//     解析与三张模型面表）在 V5 旁车分别是 cadResolveWithin（相对路径锚 workRoot）
//     与 MCP Schema()——按 V5 口径等价断言。

import (
	"context"
	"encoding/json"
	"path/filepath"
	"strings"
	"testing"
)

func TestCadAskGuards(t *testing.T) {
	v := NewCadAskTool(t.TempDir())
	if v.Name() != "cad_ask" {
		t.Fatalf("name = %q", v.Name())
	}
	// V4 断言 ReadOnly()==true → V5 轻形态落渲染 PNG、注册 ReadOnlyHint=false
	// （main.go「ReadOnlyHint 如实标注」）；解析半边仍只读——钉描述口径。
	if !strings.Contains(v.Description(), "只读不改图") {
		t.Fatal("V5 口径：解析只读不改图（渲染 PNG 落盘属产物，注册面非只读）")
	}
	// V4 断言 ModelBacked()==true → V5 无 ModelBacked 门面，视觉问答改 ask=true +
	// 模型中心绑定（cadask.go 包头「轻形态」注释）——钉描述口径。
	if !strings.Contains(v.Description(), "ask=true") || !strings.Contains(v.Description(), "视觉问答") {
		t.Fatal("V5 口径：ask=true 追加视觉问答（模型中心「识图」绑定），数量口径恒以确定性解析为准")
	}
	// V4 ReadTarget：相对路径落 workDir → V5 同语义在 cadResolveWithin（空 path 的
	// 拒收闸在 Execute 的「需要 path」，上面已断言）。
	rt, err := cadResolveWithin(v.workRoot, "drawings/a.dwg")
	if err != nil || rt != filepath.Join(v.workRoot, "drawings", "a.dwg") {
		t.Fatalf("相对路径解析 = %q, %v", rt, err)
	}
	ctx := context.Background()
	// 空 path
	if _, err := v.Execute(ctx, json.RawMessage(`{"question":"x"}`)); err == nil || !strings.Contains(err.Error(), "path") {
		t.Fatalf("空 path 应报错: %v", err)
	}
	// 空 question：V4 断言必填报错 → V5 Schema 标「可选」（cadask.go Schema：
	// question「可选：关注的对象或关键词」），无 question 走全量清单——断言撤下。
	// 非图纸扩展名
	if _, err := v.Execute(ctx, json.RawMessage(`{"path":"a.txt","question":"x"}`)); err == nil || !strings.Contains(err.Error(), "dwg") {
		t.Fatalf("非图纸扩展名应报错: %v", err)
	}
	// 文件不存在
	if _, err := v.Execute(ctx, json.RawMessage(`{"path":"nope.dwg","question":"x"}`)); err == nil {
		t.Fatal("不存在的图纸应报错")
	}
	// V4 compactDesc / compactSchema / spaceTags 三张模型面表 → V5 旁车的模型面是
	// MCP Schema（CompactDescriptor 层不迁）：schema 合法 JSON 且 path/question/ask
	// 三键在册（漏键=模型发不进参数）。
	var probe struct {
		Properties map[string]json.RawMessage `json:"properties"`
	}
	if err := json.Unmarshal(v.Schema(), &probe); err != nil {
		t.Fatalf("cad_ask schema 不是合法 JSON: %v", err)
	}
	for _, k := range []string{"path", "question", "ask"} {
		if _, ok := probe.Properties[k]; !ok {
			t.Fatalf("cad_ask schema 缺 %s", k)
		}
	}
}
