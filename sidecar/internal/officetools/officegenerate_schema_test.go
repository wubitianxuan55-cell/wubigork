package officetools

// officegenerate_schema_test.go — office_generate 模板描述的顿号残留回归
//（2026-12-26 审计 p10 #10）：schema description 里「bid_date 可传），、技术方案
// （正式）」多出一个「、」，编辑残留；该文案直接进 MCP 工具 schema。

import (
	"strings"
	"testing"
)

func TestOfficeGenerateTemplateDescNoDanglingComma(t *testing.T) {
	desc := NewOfficeGenerateTool(nil).Description()
	sd := string(NewOfficeGenerateTool(nil).Schema())
	if strings.Contains(desc, "，、") || strings.Contains(sd, "，、") {
		t.Fatalf("模板描述仍有顿号残留（「可传），、技术方案」）:\ndesc=%s\nschema=%s", desc, sd)
	}
	if !strings.Contains(desc, "可传）、技术方案（正式）") && !strings.Contains(sd, "可传）、技术方案（正式）") {
		t.Fatalf("标书五要素列举与「技术方案（正式）」的衔接不应丢")
	}
}
