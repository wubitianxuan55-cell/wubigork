// docrender_v4_test.go — V4 docrender_test.go 的移植批（V4 测试函数名原样保留）。
// 与 V4 断言不同处是 V5 有意差异，逐处注明：
//   - 逗号页区间（"1-3,10,46"）在 V5 是合法形态（2026-12-23 丰宁 2632 反馈 E2
//     修订：多段一次渲染）——V4 的「不支持逗号列表」断言反转，多段解析由
//     TestParsePageSegments 钉；本文件钉倒置区间仍拒。
//   - ReadOnly/ReadTarget 是 V4 宿主装配声明面，V5 旁车无此层（docrender.go
//     头注）——只保留同一测试里 V5 存活的断言（描述必提 total_pages）。
package officetools

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// F2 doc_render 只读渲染工具：参数面断言（真实渲染走门控——本机须有
// soffice+pdftoppm，缺件不假绿；分派口径见 docrender_dispatch_test.go）。

func TestDocRender_ArgValidation(t *testing.T) {
	d := NewDocRenderTool(t.TempDir())
	cases := []struct {
		name string
		args string
		want string // 错误消息应包含的子串
	}{
		{"不支持格式", `{"path":"a.txt"}`, "不支持的格式"},
		{"文件不存在", `{"path":"nope.docx"}`, "读取文档失败"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := d.Execute(context.Background(), json.RawMessage(tc.args))
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("期望错误含 %q，实得 %v", tc.want, err)
			}
		})
	}
}

// writeMinimalPDF 造一个内容极小但结构合法的 PDF（V4 同名帮手同形；页渲染由
// 门控用例覆盖，这里只到参数校验层）。
func writeMinimalPDF(path string) error {
	body := "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"
	return os.WriteFile(path, []byte(body), 0o644)
}

// 页区间校验：倒置区间拒绝。（V4 还断言逗号列表被拒——V5 E2 修订后逗号分段是
// 合法形态并按段渲染，解析契约由 TestParsePageSegments 钉住，此处不再反钉。）
func TestDocRender_PageSpanReject(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "a.pdf")
	if err := writeMinimalPDF(src); err != nil {
		t.Fatalf("构造最小 PDF 失败: %v", err)
	}
	d := NewDocRenderTool(dir)
	_, err := d.Execute(context.Background(), json.RawMessage(`{"path":"a.pdf","pages":"5-2"}`))
	if err == nil || !strings.Contains(err.Error(), "区间无效") {
		t.Fatalf("倒置区间应拒绝，实得 %v", err)
	}
}

// 契约面（V4 测 ReadOnly+ReadTarget+描述；V5 无装配声明面，存活的断言是
// 实测反馈②的文案钉：描述必须告诉 agent 页数直接取 total_pages——此前用户
// 为验证页数现搭了 2 遍脚本。钉住防文案漂移）。
func TestDocRender_ReadOnlyAndReadTarget(t *testing.T) {
	d := NewDocRenderTool(`W:\ws`)
	if !strings.Contains(d.Description(), "total_pages") {
		t.Fatal("描述必须提及 total_pages（页数核对出口）")
	}
}
