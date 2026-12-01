package app

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/workcost"
)

func TestCostProjectApplyBillMeasureContractBatchGate(t *testing.T) {
	a, cleanup := workcostTestApp(t)
	defer cleanup()
	s := a.hubWorkcostStore()
	syncMeasureLibrary(s)
	r, err := s.SaveResource(workcost.Resource{Kind: workcost.KindLabor, Title: "普工", Unit: "工日", BasePrice: 300})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.SaveQuota(workcost.Quota{Code: "D-DL", Title: "临时道路", Unit: "m²",
		Items: []workcost.QuotaItem{{ResourceCode: r.Code, Quantity: 0.1}}}, nil); err != nil {
		t.Fatal(err)
	}
	tool := costProjectApplyTool{a: a}
	run := func(args map[string]any) (string, error) {
		b, _ := json.Marshal(args)
		return tool.Execute(context.Background(), b)
	}
	out, err := run(map[string]any{"action": "create_project", "name": "编码契约"})
	if err != nil {
		t.Fatal(err)
	}
	pid := parseID(t, out)
	row := func(code string) map[string]any {
		return map[string]any{
			"code": code, "measure_code": "M003", "title": "临时道路", "unit": "m²",
			"quantity": 10.0, "quota_code": "D-DL",
		}
	}
	items := []any{row("A01"), row("B0123001")}
	_, err = run(map[string]any{"action": "save_items", "project_id": pid, "items": items})
	if err == nil || !strings.Contains(err.Error(), "标准清单项码") {
		t.Fatalf("B 码当项目原码应整批拒收，得到 %v", err)
	}
	if got, _ := s.BillItems(pid); len(got) != 0 {
		t.Fatalf("预检失败时整批不应落库，实得 %+v", got)
	}

	out, err = run(map[string]any{"action": "save_items", "project_id": pid, "items": []any{row("A01")}})
	if err != nil {
		t.Fatalf("合规行应写入: %v", err)
	}
	got, err := s.FindBillItem(pid, "A01")
	if err != nil || got == nil {
		t.Fatalf("合规行不在库: %v", err)
	}
	if got.MeasureCode != "M003" || got.StdCode == "" {
		t.Fatalf("应落计量身份与标准项码，得到 %+v", got)
	}
}
