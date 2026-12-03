package app

import (
	"encoding/json"
	"strings"
	"testing"
)

// 2026-11-26 造价反馈（旺平 #1）：模型把 write_range 发成 "wrİte_range"（İ=带点
// 大写 I），helper 按序数比对报 Unknown Excel operation，四次全废、连只写一格
// 的小负载也中招。这是模型输出侧的怪癖——Go 侧下发前归一，并在回执里报出改写。
func TestNormalizeOpName(t *testing.T) {
	cases := []struct{ in, want string }{
		{"wrİte_range", "write_range"}, // 实测形态
		{"  Write_Range ", "write_range"},
		{"write_range", "write_range"}, // 已规范的原样
		{"set_fórmula", "set_formula"}, // 拉丁附加符
		{"", ""},
		{"写范围", "写范围"}, // 非 ASCII 不动
	}
	for _, tc := range cases {
		if got := normalizeOpName(tc.in); got != tc.want {
			t.Errorf("normalizeOpName(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

func TestNormalizeOpNames(t *testing.T) {
	ops := []json.RawMessage{
		json.RawMessage(`{"op": "wrİte_range", "range": "封面!A16", "values": [["x"]]}`),
		json.RawMessage(`{"op":"write_range","range":"B2","values":[[1],[2]]}`),
	}
	out, notes := normalizeOpNames(ops)
	if len(notes) != 1 || !strings.Contains(notes[0], "→write_range") {
		t.Fatalf("应只报出被改写的一条，实得 %v", notes)
	}
	// 下发文本必须是合法 JSON 数组，且操作名已归一、其余字段原样。
	var sent []map[string]any
	if err := json.Unmarshal([]byte(out), &sent); err != nil {
		t.Fatalf("下发文本不是合法 JSON: %v\n%s", err, out)
	}
	if len(sent) != 2 || sent[0]["op"] != "write_range" || sent[0]["range"] != "封面!A16" {
		t.Fatalf("首条应归一并保留其余字段，实得 %v", sent[0])
	}
	if sent[1]["op"] != "write_range" || sent[1]["values"] == nil {
		t.Fatalf("未改写的 op 应原样透传，实得 %v", sent[1])
	}
	// 没有改写时逐字节等于原 ops 拼接（不惊动正常调用）。
	same, none := normalizeOpNames(ops[1:])
	if len(none) != 0 || same != `[{"op":"write_range","range":"B2","values":[[1],[2]]}]` {
		t.Fatalf("无改写时应原样透传，实得 %s / %v", same, none)
	}
}

// 2026-12-03 实弹四坑之③：模型把「图1 龙港区…」整句当 caption 传，Word
// InsertCaption 再加一层「图 1」，成品成了「图 1 图1 …」。工具侧剥离自带编号并报出。
func TestNormalizeOpsStripsCaptionLabel(t *testing.T) {
	cases := []struct {
		op, caption, want string
		changed           bool
	}{
		{"insert_image", "图1 龙港区农用地土壤重金属超标点位分布（测试样例）", "龙港区农用地土壤重金属超标点位分布（测试样例）", true}, // 实测形态
		{"insert_image", "图 1-1 各标段季度产值完成情况", "各标段季度产值完成情况", true},
		{"insert_image", "图\u30002\u3000工艺流程", "工艺流程", true}, // 全角空格
		{"insert_image", "图二、工艺流程", "工艺流程", true},
		{"insert_image", "图1．工艺流程", "工艺流程", true}, // 全白句点
		{"insert_table", "表 2-3 主要设备清单", "主要设备清单", true},
		{"insert_image", "图论分析法示意", "图论分析法示意", false},       // 「图」后非编号
		{"insert_image", "图1:500 地形图", "图1:500 地形图", false}, // 比例写法，标签后无空白
		{"insert_image", "图1.5 倍示意", "图1.5 倍示意", false},     // 小数不是编号标签
		{"insert_table", "图1 误把图号给了表", "图1 误把图号给了表", false}, // 编号词与操作不符
		{"insert_image", "各工序计划工程量", "各工序计划工程量", false},     // 本就规范
		{"picture", "图1 实验装置", "图1 实验装置", false},            // 幻灯片字面标签，不剥
	}
	for _, tc := range cases {
		op := json.RawMessage(`{"op":"` + tc.op + `","caption":` + mustJSON(tc.caption) + `,"path":"a.png"}`)
		out, nameNotes, captionNotes := normalizeOps([]json.RawMessage{op})
		var sent []map[string]any
		if err := json.Unmarshal([]byte(out), &sent); err != nil || len(sent) != 1 {
			t.Fatalf("%s: 下发文本不是合法单元素数组: %v %s", tc.op, err, out)
		}
		if got := sent[0]["caption"]; got != tc.want {
			t.Errorf("%s caption=%q: got %q, want %q", tc.op, tc.caption, got, tc.want)
		}
		if sent[0]["path"] != "a.png" {
			t.Errorf("%s: 其余字段应原样保留: %v", tc.op, sent[0])
		}
		if len(nameNotes) != 0 {
			t.Errorf("%s: 不该报操作名改写: %v", tc.op, nameNotes)
		}
		if (len(captionNotes) == 1) != tc.changed || len(captionNotes) > 1 {
			t.Errorf("%s caption=%q: changed=%v notes=%v", tc.op, tc.caption, tc.changed, captionNotes)
		}
	}
	// 没带 caption / caption 非字符串：原样透传
	plain := json.RawMessage(`{"op":"insert_image","caption":123}`)
	out, _, notes := normalizeOps([]json.RawMessage{plain})
	if out != "["+string(plain)+"]" || len(notes) != 0 {
		t.Errorf("caption 非字符串应原样透传: %s %v", out, notes)
	}
}
