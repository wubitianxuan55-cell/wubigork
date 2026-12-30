package costtools

// v5_receipt_fields_test.go — 检索回执带特征 / 规格（2026-12-30 用户点名「搜索清单带项目
// 特征吗、搜索工料机带规格吗」）。两样字段本来就参与检索（关键词 LIKE + 向量文档），但
// 回执行此前不回显——同标题不同规格（真库「ALC隔墙板安装」7 种规格）、不同工况的清单行
// 在回执里长得一样，模型只能靠编码猜。这里钉：三个读口的行都带截断文本、空字段不带段、
// 超长截到上限（清单 80 / 行项 60 / 规格 60 rune，含省略号）、无匹配时的词面相近候选也带。

import (
	"strings"
	"testing"

	"gaea-sidecar/internal/workcost"
)

func v5rResource(t *testing.T, s interface {
	SaveResource(workcost.Resource) (*workcost.Resource, error)
}, r workcost.Resource) {
	t.Helper()
	if _, err := s.SaveResource(r); err != nil {
		t.Fatalf("建工料机 %s 失败: %v", r.Code, err)
	}
}

// resources 检索：同标题不同规格的两行各带规格段，靠它消歧；无规格的行不带段。
func TestV5ResourceReceiptCarriesSpec(t *testing.T) {
	s, gdb := v4sStoreDB(t)
	cp := v4sCostProject(t, s, gdb)
	v5rResource(t, s, workcost.Resource{Code: "ALC-1", Kind: workcost.KindMaterial, Title: "ALC隔墙板安装", Spec: "100厚", Unit: "m²", CurrentPrice: 40})
	v5rResource(t, s, workcost.Resource{Code: "ALC-2", Kind: workcost.KindMaterial, Title: "ALC隔墙板安装", Spec: "200厚", Unit: "m²", CurrentPrice: 60})
	v5rResource(t, s, workcost.Resource{Code: "NO-SPEC", Kind: workcost.KindMaterial, Title: "无规格行", Unit: "项", CurrentPrice: 1})

	out := toolRun(t, cp, map[string]any{"action": "resources", "keyword": "ALC隔墙板"})
	if !strings.Contains(out, "规格=100厚") || !strings.Contains(out, "规格=200厚") {
		t.Fatalf("同标题不同规格的行应各带规格（消歧靠它）：%s", out)
	}
	if strings.Count(out, "规格=") != 2 {
		t.Fatalf("规格段只该出现在带规格的行上：%s", out)
	}

	out = toolRun(t, cp, map[string]any{"action": "resources", "keyword": "无规格行"})
	if strings.Contains(out, "规格=") {
		t.Fatalf("无规格的行不该带空的规格段：%s", out)
	}
}

// resources 检索：超长规格截到 60 rune（59 字 + 省略号）。
func TestV5ResourceReceiptTruncatesSpec(t *testing.T) {
	s, gdb := v4sStoreDB(t)
	cp := v4sCostProject(t, s, gdb)
	v5rResource(t, s, workcost.Resource{Code: "LONG-SPEC", Kind: workcost.KindMaterial, Title: "超长规格行",
		Spec: strings.Repeat("规", 100), Unit: "m²", CurrentPrice: 1})

	out := toolRun(t, cp, map[string]any{"action": "resources", "keyword": "超长规格行"})
	if want := "规格=" + strings.Repeat("规", 59) + "…"; !strings.Contains(out, want) {
		t.Fatalf("规格应截到 60 rune（59 字 + 省略号）：%s", out)
	}
	if strings.Contains(out, strings.Repeat("规", 60)) {
		t.Fatalf("规格不该带出 60 字以上：%s", out)
	}
}

// resources 无匹配时的词面相近候选同样带规格（那条路是消歧的另一半）。
func TestV5ResourceSimilarCandidatesCarrySpec(t *testing.T) {
	s, gdb := v4sStoreDB(t)
	cp := v4sCostProject(t, s, gdb)
	v5rResource(t, s, workcost.Resource{Code: "HNY-1", Kind: workcost.KindMaterial, Title: "花岗岩铺贴", Spec: "30厚", Unit: "m²", CurrentPrice: 300})

	// 整词字面不中（title LIKE 不含完整查询串），双字片「花岗」「铺贴」命中 → 走相近候选。
	out := toolRun(t, cp, map[string]any{"action": "resources", "keyword": "花岗岩板材铺贴"})
	if !strings.Contains(out, "词面相近的候选") {
		t.Fatalf("应走词面相近候选分支：%s", out)
	}
	if !strings.Contains(out, "规格=30厚") {
		t.Fatalf("相近候选行应带规格：%s", out)
	}
}

// bills 跨项目检索：命中行带截断后的项目特征；空特征不带段。
func TestV5BillReceiptCarriesFeature(t *testing.T) {
	s, gdb := v4sStoreDB(t)
	cp := v4sCostProject(t, s, gdb)
	pid := fbProject(t, s, "特征测试项目", workcost.RateSet{}, false)
	fbItem := func(code, title, feature string) {
		t.Helper()
		if _, err := s.SaveBillItem(workcost.BillItem{ProjectID: pid, Code: code, Title: title, Unit: "m³", Quantity: 10, Feature: feature}); err != nil {
			t.Fatalf("建清单行 %s 失败: %v", code, err)
		}
	}
	fbItem("TZ01", "混凝土垫层", "1.C15预拌混凝土 2.浇筑振捣 3.养护")
	fbItem("TZ02", "设备基础", strings.Repeat("长", 200))
	fbItem("TZ03", "无特征行", "")

	out := toolRun(t, cp, map[string]any{"action": "bills", "keyword": "垫层"})
	if !strings.Contains(out, "特征=1.C15预拌混凝土 2.浇筑振捣 3.养护") {
		t.Fatalf("命中行应带项目特征原文（未超长不截）：%s", out)
	}

	out = toolRun(t, cp, map[string]any{"action": "bills", "keyword": "设备基础"})
	if want := "特征=" + strings.Repeat("长", 79) + "…"; !strings.Contains(out, want) {
		t.Fatalf("超长特征应截到 80 rune（79 字 + 省略号）：%s", out)
	}
	if strings.Contains(out, strings.Repeat("长", 80)) {
		t.Fatalf("特征不该带出 80 字以上：%s", out)
	}

	out = toolRun(t, cp, map[string]any{"action": "bills", "keyword": "无特征行"})
	if strings.Contains(out, "特征=") {
		t.Fatalf("无特征的行不该带空的特征段：%s", out)
	}
}

// items 项目全量列表：特征随行回显（截 60 rune），空特征不带段——套定额 / 写特征时
// 这是最主要的读取口，此前整个列表看不见任何特征。
func TestV5ItemsReceiptCarriesFeature(t *testing.T) {
	s, gdb := v4sStoreDB(t)
	cp := v4sCostProject(t, s, gdb)
	pid := fbProject(t, s, "行项特征项目", workcost.RateSet{}, false)
	save := func(code, title, feature string) {
		t.Helper()
		if _, err := s.SaveBillItem(workcost.BillItem{ProjectID: pid, Code: code, Title: title, Unit: "m³", Quantity: 10, Feature: feature}); err != nil {
			t.Fatalf("建清单行 %s 失败: %v", code, err)
		}
	}
	save("XX01", "混凝土垫层", "1.C15预拌混凝土 2.浇筑振捣 3.养护")
	save("XX02", "设备基础", strings.Repeat("长", 200))
	save("XX03", "无特征行", "")

	out := toolRun(t, cp, map[string]any{"action": "items", "project_id": pid})
	if !strings.Contains(out, "特征=1.C15预拌混凝土 2.浇筑振捣 3.养护") {
		t.Fatalf("行项应带未超长的特征原文：%s", out)
	}
	if want := "特征=" + strings.Repeat("长", 59) + "…"; !strings.Contains(out, want) {
		t.Fatalf("items 的特征应截到 60 rune（59 字 + 省略号）：%s", out)
	}
	if strings.Count(out, "特征=") != 2 {
		t.Fatalf("特征段只该出现在带特征的 2 行上：%s", out)
	}
}
