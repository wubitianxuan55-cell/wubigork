package diagtools

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

// requireDiagramPython 探针：内嵌渲染脚本 import matplotlib，宿主没有
// python+matplotlib 时（GH windows runner 实锤 exit status 1）跳过——与
// cad pdftoppm / markitdown 不可用即 skip 同款配方。工具本体在真实宿主
// （已装 matplotlib 的用户机）上照常工作。
func requireDiagramPython(t *testing.T) {
	t.Helper()
	for _, py := range []string{"python", "python3"} {
		cmd := exec.Command(py, "-c", "import matplotlib")
		if err := cmd.Run(); err == nil {
			return
		}
	}
	t.Skip("宿主缺 python+matplotlib（diagram_gen 渲染依赖），跳过")
}

func TestDiagramGenFramework(t *testing.T) {
	requireDiagramPython(t)
	out := filepath.Join(t.TempDir(), "framework.png")
	args := map[string]interface{}{
		"title": "gaea 三层架构框架图",
		"kind":  "framework",
		"nodes": []map[string]interface{}{
			{"id": "app", "label": "应用层：项目管理 / 办公助手 / 知识库", "level": 0, "group": "应用层"},
			{"id": "svc", "label": "服务层：模型调度 / 文档引擎 / 记忆中枢", "level": 1, "group": "服务层"},
			{"id": "data", "label": "数据层：本地模型 / SQLite / 文件存储", "level": 2, "group": "数据层"},
		},
		"output": out,
	}
	raw, _ := json.Marshal(args)
	res, err := (diagramGen{}).Execute(context.Background(), raw)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	var r struct {
		OK   bool   `json:"ok"`
		Path string `json:"output"`
	}
	if err := json.Unmarshal([]byte(res), &r); err != nil {
		t.Fatalf("parse result: %v", err)
	}
	if !r.OK {
		t.Fatalf("result not ok: %s", res)
	}
	info, err := os.Stat(r.Path)
	if err != nil {
		t.Fatalf("output missing: %v", err)
	}
	if info.Size() < 5000 {
		t.Fatalf("output suspiciously small: %d bytes", info.Size())
	}
}

func TestDiagramGenFlow(t *testing.T) {
	requireDiagramPython(t)
	out := filepath.Join(t.TempDir(), "flow.png")
	args := map[string]interface{}{
		"title": "项目周报流程",
		"kind":  "flow",
		"nodes": []map[string]interface{}{
			{"id": "a", "label": "收集本周数据"},
			{"id": "b", "label": "汇总完成事项"},
			{"id": "c", "label": "输出周报文档"},
		},
		"edges": []map[string]interface{}{
			{"from": "a", "to": "b", "label": "整理"},
			{"from": "b", "to": "c", "label": "生成"},
		},
		"output": out,
	}
	raw, _ := json.Marshal(args)
	res, err := (diagramGen{}).Execute(context.Background(), raw)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	var r struct {
		OK     bool               `json:"ok"`
		Layout figureLayoutReport `json:"layout"`
	}
	if err := json.Unmarshal([]byte(res), &r); err != nil {
		t.Fatalf("parse result: %v", err)
	}
	if !r.OK {
		t.Fatalf("result not ok: %s", res)
	}
	if r.Layout.Status == "" || r.Layout.CheckedTexts == 0 {
		t.Fatalf("result must carry deterministic layout report: %s", res)
	}
	if r.Layout.Status != "ok" || r.Layout.IssueCount != 0 {
		t.Fatalf("ordinary flow diagram should pass layout check: %s", res)
	}
	if _, err := os.Stat(out); err != nil {
		t.Fatalf("output missing: %v", err)
	}
}

func TestDiagramGenValidation(t *testing.T) {
	if _, err := (diagramGen{}).Execute(context.Background(), json.RawMessage(`{"nodes":[]}`)); err == nil {
		t.Fatal("expected empty-nodes error")
	}
	if _, err := (diagramGen{}).Execute(context.Background(), json.RawMessage(`{"nodes":[{"id":"a","label":"x"}],"kind":"bad"}`)); err == nil {
		t.Fatal("expected bad-kind error")
	}
}

// TestDiagramGenFlowValidation flow 模式参数校验：layout 取值。（环不再是参数
// 错误——回边画成虚线弧，见 TestDiagramGenFlowBackEdgesRender。）
func TestDiagramGenFlowValidation(t *testing.T) {
	// 非法 layout
	if _, err := (diagramGen{}).Execute(context.Background(), json.RawMessage(
		`{"kind":"flow","nodes":[{"id":"a","label":"甲"}],"layout":"diagonal"}`)); err == nil {
		t.Fatal("expected bad-layout error")
	} else if !strings.Contains(err.Error(), "layout") {
		t.Fatalf("错误信息应含 layout，实际: %v", err)
	}
}

// TestComputeFlowLayoutBackEdges 回边识别（2026-11-28 黄甲反馈：复检不合格→再次
// 扩挖这类闭环流程图此前报「循环依赖」直接拒画）。回边=指向搜索栈上节点的边，
// 摘出后分层照常。
func TestComputeFlowLayoutBackEdges(t *testing.T) {
	// 环 a→b→c→a：回边是 c→a（下标 2）
	levels, back, err := computeFlowLayout([]string{"a", "b", "c"}, [][2]string{{"a", "b"}, {"b", "c"}, {"c", "a"}})
	if err != nil {
		t.Fatalf("cycle: %v", err)
	}
	if levels["a"] != 0 || levels["b"] != 1 || levels["c"] != 2 || len(back) != 1 || !back[2] {
		t.Fatalf("环：回边应是 c→a，分层照常：levels=%v back=%v", levels, back)
	}
	// 自环
	if _, back, err := computeFlowLayout([]string{"a", "b"}, [][2]string{{"a", "a"}}); err != nil || len(back) != 1 || !back[0] {
		t.Fatalf("自环应是回边：back=%v err=%v", back, err)
	}
	// 互相引用 a↔b：后出发的那条是回边
	if levels, back, err := computeFlowLayout([]string{"a", "b"}, [][2]string{{"a", "b"}, {"b", "a"}}); err != nil ||
		levels["b"] != 1 || len(back) != 1 || !back[1] {
		t.Fatalf("a↔b：back=%v levels=%v err=%v", back, levels, err)
	}
	// 实测形态：扩挖→筛分→自检→复检，复检不合格回到扩挖、合格外运
	edges := [][2]string{{"n1", "n2"}, {"n2", "n3"}, {"n3", "n4"}, {"n4", "n1"}, {"n4", "n5"}}
	levels, back, err = computeFlowLayout([]string{"n1", "n2", "n3", "n4", "n5"}, edges)
	if err != nil {
		t.Fatalf("rework loop: %v", err)
	}
	want := map[string]int{"n1": 0, "n2": 1, "n3": 2, "n4": 3, "n5": 4}
	for k, v := range want {
		if levels[k] != v {
			t.Fatalf("节点 %s level=%d want %d（%v）", k, levels[k], v, levels)
		}
	}
	if len(back) != 1 || !back[3] {
		t.Fatalf("回边应是 复检→扩挖（下标 3）：back=%v", back)
	}
	// 无环：没有回边，分层与旧口径一致
	if levels, back, err := computeFlowLayout([]string{"a", "b", "c", "d"},
		[][2]string{{"a", "b"}, {"a", "c"}, {"b", "d"}, {"c", "d"}}); err != nil ||
		len(back) != 0 || levels["d"] != 2 || levels["b"] != 1 || levels["c"] != 1 {
		t.Fatalf("无环图不该有回边：levels=%v back=%v err=%v", levels, back, err)
	}
	// 引用未知节点的边不当回边
	if _, back, err := computeFlowLayout([]string{"a"}, [][2]string{{"a", "ghost"}, {"ghost", "a"}}); err != nil || len(back) != 0 {
		t.Fatalf("未知节点的边应忽略：back=%v err=%v", back, err)
	}
}

// TestComputeFlowLevels 拓扑分层纯函数：链式/分支汇合/最长路径/边界/环检测。
func TestComputeFlowLevels(t *testing.T) {
	assertLevels := func(t *testing.T, got map[string]int, want map[string]int) {
		t.Helper()
		if len(got) != len(want) {
			t.Fatalf("levels 数量不符: got %v want %v", got, want)
		}
		for k, v := range want {
			if got[k] != v {
				t.Fatalf("节点 %q level = %d, want %d (got %v)", k, got[k], v, got)
			}
		}
	}

	// 链式：a→b→c
	levels, _, err := computeFlowLayout([]string{"a", "b", "c"}, [][2]string{{"a", "b"}, {"b", "c"}})
	if err != nil {
		t.Fatalf("chain: %v", err)
	}
	assertLevels(t, levels, map[string]int{"a": 0, "b": 1, "c": 2})

	// 分支/汇合：a→b, a→c, b→d, c→d
	levels, _, err = computeFlowLayout([]string{"a", "b", "c", "d"},
		[][2]string{{"a", "b"}, {"a", "c"}, {"b", "d"}, {"c", "d"}})
	if err != nil {
		t.Fatalf("diamond: %v", err)
	}
	assertLevels(t, levels, map[string]int{"a": 0, "b": 1, "c": 1, "d": 2})

	// 多前驱取 max：a→b→c→e, a→d→e → e=3
	levels, _, err = computeFlowLayout([]string{"a", "b", "c", "d", "e"},
		[][2]string{{"a", "b"}, {"b", "c"}, {"c", "e"}, {"a", "d"}, {"d", "e"}})
	if err != nil {
		t.Fatalf("longest-path: %v", err)
	}
	assertLevels(t, levels, map[string]int{"a": 0, "b": 1, "c": 2, "d": 1, "e": 3})

	// 空 edges：全部 level 0
	levels, _, err = computeFlowLayout([]string{"a", "b", "c"}, nil)
	if err != nil {
		t.Fatalf("empty edges: %v", err)
	}
	assertLevels(t, levels, map[string]int{"a": 0, "b": 0, "c": 0})

	// 单节点
	levels, _, err = computeFlowLayout([]string{"solo"}, nil)
	if err != nil {
		t.Fatalf("single node: %v", err)
	}
	assertLevels(t, levels, map[string]int{"solo": 0})

	// 引用未知节点的边忽略
	levels, _, err = computeFlowLayout([]string{"a"}, [][2]string{{"x", "y"}, {"a", "ghost"}})
	if err != nil {
		t.Fatalf("unknown-node edges: %v", err)
	}
	assertLevels(t, levels, map[string]int{"a": 0})

	// 环与自环不再报错：回边摘出后分层照常（详见 TestComputeFlowLayoutBackEdges）
	levels, _, err = computeFlowLayout([]string{"a", "b", "c"},
		[][2]string{{"a", "b"}, {"b", "c"}, {"c", "a"}})
	if err != nil {
		t.Fatalf("cycle: %v", err)
	}
	assertLevels(t, levels, map[string]int{"a": 0, "b": 1, "c": 2})

	if levels, _, err = computeFlowLayout([]string{"a", "b"}, [][2]string{{"a", "a"}}); err != nil {
		t.Fatalf("self-loop: %v", err)
	}
	assertLevels(t, levels, map[string]int{"a": 0, "b": 0})

	// 多连通分量（各自独立成层）
	levels, _, err = computeFlowLayout([]string{"a", "b", "x", "y"},
		[][2]string{{"a", "b"}, {"x", "y"}})
	if err != nil {
		t.Fatalf("multi-component: %v", err)
	}
	assertLevels(t, levels, map[string]int{"a": 0, "b": 1, "x": 0, "y": 1})
}

// diagramRenderSkip 环境（Python/matplotlib）不可用时跳过渲染冒烟。
func diagramRenderSkip(t *testing.T, err error) {
	t.Helper()
	if err == nil {
		return
	}
	msg := err.Error()
	if strings.Contains(msg, "Python") || strings.Contains(msg, "matplotlib") {
		t.Skipf("python/matplotlib 不可用，跳过渲染冒烟: %v", err)
	}
}

// TestDiagramGenFlowBranchLayouts 冒烟：分支/汇合 flow 的 vertical + horizontal 各渲染一张。
func TestDiagramGenFlowBranchLayouts(t *testing.T) {
	if _, err := resolvePythonWithMatplotlib(); err != nil {
		t.Skip("python+matplotlib 不可用，跳过渲染冒烟")
	}
	for _, layout := range []string{"vertical", "horizontal"} {
		t.Run(layout, func(t *testing.T) {
			out := filepath.Join(t.TempDir(), "flow_"+layout+".png")
			args := map[string]interface{}{
				"title":  "分支汇合流程（" + layout + "）",
				"kind":   "flow",
				"layout": layout,
				"nodes": []map[string]interface{}{
					{"id": "start", "label": "开始：领取任务"},
					{"id": "clean", "label": "并行任务A：数据清洗、格式转换与质量校验"},
					{"id": "model", "label": "并行任务B：模型推理"},
					{"id": "end", "label": "汇总结果并归档"},
				},
				"edges": []map[string]interface{}{
					{"from": "start", "to": "clean", "label": "分流"},
					{"from": "start", "to": "model", "label": "分流"},
					{"from": "clean", "to": "end"},
					{"from": "model", "to": "end", "label": "汇合"},
				},
				"output": out,
			}
			raw, _ := json.Marshal(args)
			res, err := (diagramGen{}).Execute(context.Background(), raw)
			diagramRenderSkip(t, err)
			if err != nil {
				t.Fatalf("Execute(%s): %v", layout, err)
			}
			var r struct {
				OK        bool   `json:"ok"`
				Path      string `json:"output"`
				SizeBytes int64  `json:"size_bytes"`
			}
			if err := json.Unmarshal([]byte(res), &r); err != nil {
				t.Fatalf("parse result: %v", err)
			}
			if !r.OK {
				t.Fatalf("result not ok: %s", res)
			}
			info, err := os.Stat(r.Path)
			if err != nil {
				t.Fatalf("output missing: %v", err)
			}
			if info.Size() < 5000 || info.Size() != r.SizeBytes {
				t.Fatalf("output size abnormal: file=%d reported=%d", info.Size(), r.SizeBytes)
			}
		})
	}
}

// TestDiagramGenFlowBackEdgesRender 冒烟：闭环流程（复检不合格→回到扩挖）在
// vertical / horizontal 两种布局下各渲染一张，回边走侧向虚线弧，不再报循环依赖
// （2026-11-28 黄甲反馈）。GAEA_DIAGRAM_DUMP 指向目录时把图另存一份供目检。
func TestDiagramGenFlowBackEdgesRender(t *testing.T) {
	if _, err := resolvePythonWithMatplotlib(); err != nil {
		t.Skip("python+matplotlib 不可用，跳过渲染冒烟")
	}
	for _, layout := range []string{"vertical", "horizontal"} {
		t.Run(layout, func(t *testing.T) {
			out := filepath.Join(t.TempDir(), "flow_back_"+layout+".png")
			args := map[string]interface{}{
				"title":  "复检闭环流程（" + layout + "）",
				"kind":   "flow",
				"layout": layout,
				"nodes": []map[string]interface{}{
					{"id": "n1", "label": "污染土壤扩挖"},
					{"id": "n2", "label": "筛分冲洗"},
					{"id": "n3", "label": "自检采样送检"},
					{"id": "n4", "label": "复检"},
					{"id": "n5", "label": "验收合格外运"},
				},
				"edges": []map[string]interface{}{
					{"from": "n1", "to": "n2"},
					{"from": "n2", "to": "n3"},
					{"from": "n3", "to": "n4"},
					{"from": "n4", "to": "n1", "label": "不合格"},
					{"from": "n4", "to": "n5", "label": "合格"},
				},
				"output": out,
			}
			raw, _ := json.Marshal(args)
			res, err := (diagramGen{}).Execute(context.Background(), raw)
			diagramRenderSkip(t, err)
			if err != nil {
				t.Fatalf("Execute(%s): %v", layout, err)
			}
			var r struct {
				OK        bool   `json:"ok"`
				Path      string `json:"output"`
				SizeBytes int64  `json:"size_bytes"`
			}
			if err := json.Unmarshal([]byte(res), &r); err != nil {
				t.Fatalf("parse result: %v", err)
			}
			if !r.OK {
				t.Fatalf("result not ok: %s", res)
			}
			png, err := os.ReadFile(r.Path)
			if err != nil || int64(len(png)) != r.SizeBytes || len(png) < 5000 {
				t.Fatalf("output abnormal: err=%v len=%d reported=%d", err, len(png), r.SizeBytes)
			}
			if d := os.Getenv("GAEA_DIAGRAM_DUMP"); d != "" {
				_ = os.MkdirAll(d, 0o755)
				_ = os.WriteFile(filepath.Join(d, "flow_back_"+layout+".png"), png, 0o644)
			}
		})
	}
}

// TestDiagramGenNoEdgesRegression 回归锁（2026-11-08 闭锁测试同源发现）：省略
// edges 时 Go 发显式 null，脚本 `.get('edges', [])` 缺省值不生效——无边树图
// （framework 纯层级）此前会炸。修=`params.get('edges') or []`。
func TestDiagramGenNoEdgesRegression(t *testing.T) {
	requireDiagramPython(t)
	out := filepath.Join(t.TempDir(), "tree.png")
	raw, _ := json.Marshal(map[string]interface{}{
		"kind": "framework", "title": "层级树",
		"nodes": []map[string]interface{}{
			{"id": "a", "label": "根", "level": 0},
			{"id": "b", "label": "叶", "level": 1},
		},
		"output": out, // edges 缺省 nil → JSON 显式 null
	})
	if _, err := (diagramGen{}).Execute(context.Background(), raw); err != nil {
		if strings.Contains(err.Error(), "matplotlib not installed") {
			t.Skip("matplotlib 不可用，跳过渲染回归（nil edges 修复已由脚本行保证）")
		}
		t.Fatalf("无边 diagram_gen 应成功（nil edges=null 回归）: %v", err)
	}
}

// TestDiagramGenFlowSerpentineRender 量字定框根修回归（2026-11-29 方案档图件
// 质量批，黄甲实弹样张同源）：横排单链六步+回边——旧渲染器「框宽按节点数算、
// 折行硬切 14 字」会出现文字出框、孤字断行（「倍）」「）」孤行）与单行撑爆
// 画布；新渲染器量字定框+S 形折排必须排版体检全绿。
func TestDiagramGenFlowSerpentineRender(t *testing.T) {
	requireDiagramPython(t)
	out := filepath.Join(t.TempDir(), "serpentine.png")
	labels := []string{
		"自检发现不合格（CMA确认）",
		"技术总工复核，通报监理见证",
		"24h内编制二次清挖指令（外延≥0.5m，加密0.5m）",
		"扩挖实施：土方随批次外运",
		"加密布点复检（≥原布点1.5倍）",
		"复检合格，单元闭环（监理签认）",
	}
	nodes := make([]map[string]interface{}, 0, len(labels))
	for i, l := range labels {
		nodes = append(nodes, map[string]interface{}{"id": fmt.Sprintf("n%d", i+1), "label": l})
	}
	raw, _ := json.Marshal(map[string]interface{}{
		"title": "不合格区域扩挖与复检闭环流程",
		"kind":  "flow", "layout": "horizontal",
		"nodes": nodes,
		"edges": []map[string]interface{}{
			{"from": "n1", "to": "n2"}, {"from": "n2", "to": "n3"},
			{"from": "n3", "to": "n4"}, {"from": "n4", "to": "n5"},
			{"from": "n5", "to": "n6"},
			{"from": "n5", "to": "n3", "label": "复检不合格"},
		},
		"output": out,
	})
	res, err := (diagramGen{}).Execute(context.Background(), raw)
	diagramRenderSkip(t, err)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	var r struct {
		OK     bool   `json:"ok"`
		Path   string `json:"output"`
		Layout struct {
			Status     string   `json:"status"`
			IssueCount int      `json:"issue_count"`
			Issues     []string `json:"issues_text"`
		} `json:"layout"`
	}
	if err := json.Unmarshal([]byte(res), &r); err != nil {
		t.Fatalf("parse result: %v", err)
	}
	if !r.OK {
		t.Fatalf("result not ok: %s", res)
	}
	if r.Layout.Status != "ok" || r.Layout.IssueCount != 0 {
		t.Fatalf("量字定框后排版体检应全绿: status=%s issues=%d raw=%s",
			r.Layout.Status, r.Layout.IssueCount, res)
	}
	if d := os.Getenv("GAEA_DIAGRAM_DUMP"); d != "" {
		png, err := os.ReadFile(r.Path)
		if err == nil {
			_ = os.WriteFile(filepath.Join(d, "flow_serpentine.png"), png, 0o644)
		}
	}
}

// TestDiagramGenDrawioExport drawio 蒸馏刀③（2026-11-29）：drawio=true 时
// 同时落 .drawio（mxGraphModel XML，drawio 桌面版可人工精修）。验收=XML 可
// 解析、结构四件（mxfile/diagram/mxGraphModel/root）齐全、cell 数 ≥ 节点+边+根两枚。
func TestDiagramGenDrawioExport(t *testing.T) {
	requireDiagramPython(t)
	dir := t.TempDir()
	out := filepath.Join(dir, "org.png")
	raw, _ := json.Marshal(map[string]interface{}{
		"title": "组织架构", "kind": "framework", "drawio": true,
		"nodes": []map[string]interface{}{
			{"id": "a", "label": "经理", "level": 0},
			{"id": "b", "label": "一组", "level": 1},
			{"id": "c", "label": "二组", "level": 1},
		},
		"edges": []map[string]interface{}{
			{"from": "a", "to": "b"}, {"from": "a", "to": "c"},
		},
		"output": out,
	})
	res, err := (diagramGen{}).Execute(context.Background(), raw)
	diagramRenderSkip(t, err)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	var r struct {
		OK          bool   `json:"ok"`
		Drawio      string `json:"drawio"`
		DrawioBytes int64  `json:"drawio_bytes"`
	}
	if err := json.Unmarshal([]byte(res), &r); err != nil {
		t.Fatalf("parse result: %v", err)
	}
	if !r.OK || r.Drawio == "" || r.DrawioBytes < 200 {
		t.Fatalf("drawio 导出缺失: %s", res)
	}
	data, err := os.ReadFile(r.Drawio)
	if err != nil {
		t.Fatalf("read drawio: %v", err)
	}
	var root struct {
		Diagram []struct {
			Model struct {
				Root struct {
					Cells []struct {
						ID     string `xml:"id,attr"`
						Vertex string `xml:"vertex,attr"`
						Edge   string `xml:"edge,attr"`
					} `xml:"mxCell"`
				} `xml:"root"`
			} `xml:"mxGraphModel"`
		} `xml:"diagram"`
	}
	if err := xml.Unmarshal(data, &root); err != nil {
		t.Fatalf(".drawio XML 不可解析: %v\n%s", err, data)
	}
	if len(root.Diagram) != 1 || len(root.Diagram[0].Model.Root.Cells) < 7 {
		t.Fatalf("cell 数异常: diagram=%d cells=%d", len(root.Diagram), len(root.Diagram[0].Model.Root.Cells))
	}
}

// TestDiagramGenA4Aspect A4 版式刀（2026-11-29 用户令）：14 级长链竖排的
// 画布高/宽必然超 A4 纵排可用比例（~1.75），渲染器必须自动列分（竖向蛇形）
// 压回比例内——插入 A4 正文 140mm 版心不再二次缩水。
func TestDiagramGenA4Aspect(t *testing.T) {
	requireDiagramPython(t)
	out := filepath.Join(t.TempDir(), "long_chain.png")
	nodes := make([]map[string]interface{}, 0, 14)
	edges := make([]map[string]interface{}, 0, 13)
	for i := 0; i < 14; i++ {
		nodes = append(nodes, map[string]interface{}{
			"id":    fmt.Sprintf("s%d", i+1),
			"label": fmt.Sprintf("施工阶段 %d：交底与验收", i+1),
		})
		if i > 0 {
			edges = append(edges, map[string]interface{}{"from": fmt.Sprintf("s%d", i), "to": fmt.Sprintf("s%d", i+1)})
		}
	}
	raw, _ := json.Marshal(map[string]interface{}{
		"title": "十四阶段施工流程", "kind": "flow", "layout": "vertical",
		"nodes": nodes, "edges": edges, "output": out,
	})
	res, err := (diagramGen{}).Execute(context.Background(), raw)
	diagramRenderSkip(t, err)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	var r struct {
		OK     bool    `json:"ok"`
		Aspect float64 `json:"aspect"`
		Layout struct {
			Status string `json:"status"`
		} `json:"layout"`
	}
	if err := json.Unmarshal([]byte(res), &r); err != nil {
		t.Fatalf("parse: %v", err)
	}
	if !r.OK {
		t.Fatalf("not ok: %s", res)
	}
	if r.Aspect > 1.9 {
		t.Fatalf("A4 列分未生效：aspect=%.2f 应 ≤1.9（%s）", r.Aspect, res)
	}
	if r.Layout.Status != "ok" {
		t.Fatalf("列分后排版体检应全绿: %s", res)
	}
}

// TestDiagramGenEdgeLabelNoOverlap 边标签量位定标回归（2026-11-30 方案档图件
// 质量续刀，黄甲「筛下↔筛上」样张同源）：同源双分支边标签此前锚中点裸放
// 100% overlap（layout 回执可见）；登记制+flush_edge_labels 统一放量后，
// 分支边标签沿各自分支段错开，排版体检 text_overlap 必须清零。回边（闭环）
// 标签同队列。
func TestDiagramGenEdgeLabelNoOverlap(t *testing.T) {
	requireDiagramPython(t)
	out := filepath.Join(t.TempDir(), "labels.png")
	raw, _ := json.Marshal(map[string]interface{}{
		"title": "填筑料筛分与复检闭环",
		"kind":  "flow", "layout": "vertical",
		"nodes": []map[string]interface{}{
			{"id": "check", "label": "筛分密实度检测"},
			{"id": "low", "label": "筛下料扩挖处理"},
			{"id": "high", "label": "筛上料直接上坝"},
			{"id": "re", "label": "加密布点复检"},
			{"id": "ok", "label": "单元工程验收闭环"},
		},
		"edges": []map[string]interface{}{
			{"from": "check", "to": "low", "label": "筛下"},
			{"from": "check", "to": "high", "label": "筛上"},
			{"from": "low", "to": "re", "label": "扩挖后"},
			{"from": "high", "to": "ok", "label": "抽检合格"},
			{"from": "re", "to": "ok", "label": "复检合格"},
			{"from": "re", "to": "check", "label": "仍不合格"},
		},
		"output": out,
	})
	res, err := (diagramGen{}).Execute(context.Background(), raw)
	diagramRenderSkip(t, err)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	var r struct {
		OK     bool `json:"ok"`
		Layout struct {
			Status     string `json:"status"`
			IssueCount int    `json:"issue_count"`
			Issues     []struct {
				Type   string `json:"type"`
				Target string `json:"target"`
			} `json:"issues"`
		} `json:"layout"`
	}
	if err := json.Unmarshal([]byte(res), &r); err != nil {
		t.Fatalf("parse result: %v", err)
	}
	if !r.OK {
		t.Fatalf("result not ok: %s", res)
	}
	for _, is := range r.Layout.Issues {
		if is.Type == "text_overlap" {
			t.Fatalf("边标签仍重叠: %s raw=%s", is.Target, res)
		}
	}
}

// TestDiagramGenAvoidRoute 避障正交布线回归（2026-11-30 刀②，drawio 蒸馏
// libavoid 思想）：framework 越级边（顶层直指底层）直线被整条中间带挡住——
// 必须判交并改走「stub 侧移+带间走廊」正交肘形（avoid_routes ≥1），排版
// 体检全绿；普通跨带边不受影响。
func TestDiagramGenAvoidRoute(t *testing.T) {
	requireDiagramPython(t)
	t.Run("framework_skip_level_blocked", func(t *testing.T) {
		out := filepath.Join(t.TempDir(), "avoid.png")
		raw, _ := json.Marshal(map[string]interface{}{
			"title": "越级指挥绕障",
			"kind":  "framework",
			"nodes": []map[string]interface{}{
				{"id": "a1", "label": "项目总负责人", "level": 0, "group": "决策层"},
				{"id": "b1", "label": "施工技术组（方案与交底）", "level": 1, "group": "执行层"},
				{"id": "b2", "label": "质量安全组（巡查与闭合）", "level": 1, "group": "执行层"},
				{"id": "b3", "label": "物资设备组（供应与维保）", "level": 1, "group": "执行层"},
				{"id": "c1", "label": "综合协调办公室", "level": 2, "group": "支撑层"},
			},
			"edges": []map[string]interface{}{
				{"from": "a1", "to": "b1"}, {"from": "a1", "to": "b2"}, {"from": "a1", "to": "b3"},
				{"from": "b1", "to": "c1"}, {"from": "b2", "to": "c1"}, {"from": "b3", "to": "c1"},
				{"from": "a1", "to": "c1", "label": "越级直报"},
			},
			"output": out,
		})
		res, err := (diagramGen{}).Execute(context.Background(), raw)
		diagramRenderSkip(t, err)
		if err != nil {
			t.Fatalf("Execute: %v", err)
		}
		var r struct {
			OK          bool `json:"ok"`
			AvoidRoutes int  `json:"avoid_routes"`
			Layout      struct {
				Status string `json:"status"`
			} `json:"layout"`
		}
		if err := json.Unmarshal([]byte(res), &r); err != nil {
			t.Fatalf("parse result: %v", err)
		}
		if !r.OK || r.Layout.Status != "ok" {
			t.Fatalf("result=%s", res)
		}
		if r.AvoidRoutes < 1 {
			t.Fatalf("越级边穿整带应触发肘形绕行（avoid_routes=%d）: %s", r.AvoidRoutes, res)
		}
	})
	t.Run("framework_multiband_edges", func(t *testing.T) {
		out := filepath.Join(t.TempDir(), "avoid_fw.png")
		raw, _ := json.Marshal(map[string]interface{}{
			"title": "跨带避障框架图",
			"kind":  "framework",
			"nodes": []map[string]interface{}{
				{"id": "a1", "label": "施工准备与图纸会审", "level": 0, "group": "管理层"},
				{"id": "a2", "label": "资源配置与班组交底", "level": 0, "group": "管理层"},
				{"id": "b1", "label": "主体结构分层流水作业", "level": 1, "group": "执行层"},
				{"id": "b2", "label": "机电预留预埋同步跟进", "level": 1, "group": "执行层"},
				{"id": "b3", "label": "质量安全双线巡查闭合", "level": 1, "group": "执行层"},
				{"id": "c1", "label": "分部工程验收与资料归档移交", "level": 2, "group": "验收层"},
			},
			"edges": []map[string]interface{}{
				{"from": "a1", "to": "b2", "label": "插入"},
				{"from": "a2", "to": "b3", "label": "移交"},
				{"from": "b3", "to": "c1", "label": "消缺"},
			},
			"output": out,
		})
		res, err := (diagramGen{}).Execute(context.Background(), raw)
		diagramRenderSkip(t, err)
		if err != nil {
			t.Fatalf("Execute: %v", err)
		}
		var r struct {
			OK     bool `json:"ok"`
			Layout struct {
				Status string `json:"status"`
			} `json:"layout"`
		}
		if err := json.Unmarshal([]byte(res), &r); err != nil {
			t.Fatalf("parse result: %v", err)
		}
		if !r.OK || r.Layout.Status != "ok" {
			t.Fatalf("framework 跨带边渲染应全绿: %s", res)
		}
	})
}
