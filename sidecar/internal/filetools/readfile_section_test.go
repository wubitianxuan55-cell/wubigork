package filetools

// readfile_section_test.go — read_file 的 Markdown section 定位回归（V4 源：
// internal/gaea/tool/builtin/readfile_section_test.go 四条逐条移植，构造器换
// NewReadFileTool）。实测反馈③：长文档混合采样对「精确核对数字」的任务危险，
// section 参数按标题结构整节返回、行号精确。

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const sectionSampleMD = `# 投标文件

## 1 报价
总价 100 万元。

### 1.1 分项
A 60 万。

### 1.2 汇总
B 40 万。

## 2 风险评估
风险值 0.37。

# 附录
附表略。
`

func sectionFile(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	p := filepath.Join(dir, "report.md")
	if err := os.WriteFile(p, []byte(sectionSampleMD), 0o644); err != nil {
		t.Fatal(err)
	}
	return p
}

// 编号选节：命中 ### 1.1，窗止于下一个同级 ### 1.2，不吞兄弟节；绝对行号精确
// （样本行布：6=### 1.1 分项、7=A 60 万。）。
func TestReadFileSection_NumberSelector(t *testing.T) {
	p := sectionFile(t)
	out, err := NewReadFileTool(filepath.Dir(p)).Execute(context.Background(),
		json.RawMessage(`{"path":"report.md","section":"1.1"}`))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "1.1 分项") || !strings.Contains(out, "A 60 万") {
		t.Fatalf("节内容缺失: %s", out)
	}
	if strings.Contains(out, "B 40 万") || strings.Contains(out, "风险评估") {
		t.Fatalf("越过节边界: %s", out)
	}
	// 绝对行号精确：标题行第 6 行、正文第 7 行。
	if !strings.Contains(out, "6→### 1.1 分项") || !strings.Contains(out, "7→A 60 万") {
		t.Fatalf("绝对行号应从 6 起且逐行精确: %s", out)
	}
}

// ## 节含全部 ### 子节内容，止于同级 ## 2，不吞兄弟节。
func TestReadFileSection_LevelSemantics(t *testing.T) {
	p := sectionFile(t)
	out, err := NewReadFileTool(filepath.Dir(p)).Execute(context.Background(),
		json.RawMessage(`{"path":"report.md","section":"1 报价"}`))
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"总价 100 万元", "A 60 万", "B 40 万"} {
		if !strings.Contains(out, want) {
			t.Fatalf("## 节应含全部子节内容，缺 %q: %s", want, out)
		}
	}
	if strings.Contains(out, "风险值") {
		t.Fatalf("## 节不应吞同级下一节: %s", out)
	}
}

// 未命中：报错并回显全文标题大纲（一次调用拿到文档结构，选节不再盲猜）。
func TestReadFileSection_NoMatchListsOutline(t *testing.T) {
	p := sectionFile(t)
	_, err := NewReadFileTool(filepath.Dir(p)).Execute(context.Background(),
		json.RawMessage(`{"path":"report.md","section":"不存在的节"}`))
	if err == nil {
		t.Fatal("未命中应报错")
	}
	for _, want := range []string{"未命中", "风险评估", "附录"} {
		if !strings.Contains(err.Error(), want) {
			t.Fatalf("大纲缺 %q: %v", want, err)
		}
	}
}

// 节内翻页 + 相对 offset 续读提示 + 负 offset 拒绝 + 无标题文件指引。
func TestReadFileSection_PaginationAndGuards(t *testing.T) {
	p := sectionFile(t)
	tool := NewReadFileTool(filepath.Dir(p))
	// 节内翻页：offset=1 跳过标题行。
	out, err := tool.Execute(context.Background(), json.RawMessage(
		`{"path":"report.md","section":"1.1","offset":1}`))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(out, "1.1 分项") {
		t.Fatalf("offset=1 应跳过标题行: %s", out)
	}
	// limit 触发节内续读提示（相对节内 offset）。
	out, err = tool.Execute(context.Background(), json.RawMessage(
		`{"path":"report.md","section":"1 报价","limit":2}`))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "relative to section start") {
		t.Fatalf("续读提示应说明节内相对语义: %s", out)
	}
	// 负 offset 组合拒绝。
	if _, err := tool.Execute(context.Background(), json.RawMessage(
		`{"path":"report.md","section":"1.1","offset":-3}`)); err == nil ||
		!strings.Contains(err.Error(), "负 offset") {
		t.Fatalf("负 offset 组合应拒绝: %v", err)
	}
	// 非结构化文档（无标题）错误给大纲指引。
	writeTemp(t, filepath.Dir(p), "plain.txt", "no headings here")
	_, err = tool.Execute(context.Background(), json.RawMessage(
		`{"path":"plain.txt","section":"x"}`))
	if err == nil || !strings.Contains(err.Error(), "offset/limit") {
		t.Fatalf("无标题文件应指引 offset/limit: %v", err)
	}
}
