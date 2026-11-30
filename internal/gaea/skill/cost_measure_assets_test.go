package skill

import (
	"fmt"
	"strings"
	"testing"
)

// 计量标准表（2026-11-30）：GB/T 50854-2024 附录 A～R 的全部清单项目 + 库内补充项目草案。
// 这张表是清单 / 定额计量单位的归一判据，条数、单位写法、单位吸收的维度都在这里钉住。

func TestMeasureItemsStandardTable(t *testing.T) {
	items, err := MeasureItems()
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 472 {
		t.Fatalf("GB/T 50854-2024 应有 472 个清单项目，得到 %d", len(items))
	}
	seen, units := map[string]bool{}, map[string]bool{}
	for _, it := range items {
		if len(it.Code) != 9 || it.Name == "" || it.Unit == "" || it.Appendix == "" || it.Source != MeasureSourceGB {
			t.Fatalf("行不完整: %+v", it)
		}
		if seen[it.Code] {
			t.Fatalf("编码重复 %s", it.Code)
		}
		seen[it.Code] = true
		units[it.Unit] = true
	}
	// 转写时丢过 上标（m³ → m）：单位必须是标准写法。
	for _, bad := range []string{"m2", "m3", "平米", "平方米", "立方米", "吨", ""} {
		if units[bad] {
			t.Errorf("单位写法不统一，出现 %q", bad)
		}
	}
	byCode := map[string]MeasureItem{}
	for _, it := range items {
		byCode[it.Code] = it
	}
	for _, c := range []struct {
		code, name, unit, feature string
	}{
		{"010502030", "地坪", "m²", "面层厚度"},      // 单位吸收一个维度：厚度进项目特征
		{"011105001", "水泥砂浆踢脚线", "m", "踢脚线高度"}, // 高度进项目特征
		{"010102007", "回填方", "m³", ""},
		{"010506020", "钢筋网片", "t", ""}, // 面积 × 理论质量
		{"010506014", "现浇混凝土地坪钢筋", "t", ""},
		{"011601006", "临时设施", "项", ""}, // 围挡归在这里，按项
	} {
		it := byCode[c.code]
		if it.Name != c.name || it.Unit != c.unit {
			t.Errorf("%s 应是「%s」%s，得到「%s」%s", c.code, c.name, c.unit, it.Name, it.Unit)
		}
		if c.feature != "" && !strings.Contains(it.Features, c.feature) {
			t.Errorf("%s 的项目特征应含 %q：%q", c.code, c.feature, it.Features)
		}
	}
}

func TestMeasureSupplement(t *testing.T) {
	sup, err := MeasureSupplement()
	if err != nil {
		t.Fatal(err)
	}
	if len(sup) != 34 {
		t.Fatalf("库内补充项目草案应有 34 条，得到 %d", len(sup))
	}
	parent := map[string]bool{}
	for i, it := range sup {
		want := fmt.Sprintf("M%03d", i+1)
		if it.Code != want || it.Name == "" || it.Unit == "" || it.Source != MeasureSourceSupplement || it.Appendix != "" {
			t.Fatalf("补充项目第 %d 行不对（应为 %s）: %+v", i+1, want, it)
		}
		// 成本测算不按项计量（用户 2026-11-30）：补充项目里不许出现单位「项」。
		if it.Unit == "项" {
			t.Errorf("%s「%s」不能按项计量", it.Code, it.Name)
		}
		if it.Parent != "" {
			parent[it.Parent] = true
		}
	}
	// 国标按「项」的措施项目（附录 R），补充表要给得出可计量的拆法。
	for _, c := range []string{"011601001", "011601003", "011601004", "011601005", "011601006", "011601007", "011601008", "011601009", "011601013", "011601014"} {
		if !parent[c] {
			t.Errorf("措施项目 %s 在补充表里没有可计量的拆法", c)
		}
	}
	// 围挡按 m² 计量（用户 2026-11-30：「2m 难道不是高？围挡应该按平方米计量」），高度写进特征。
	if sup[0].Name != "施工围挡" || sup[0].Unit != "m²" || !strings.Contains(sup[0].Features, "高度") {
		t.Errorf("B001 应是「施工围挡」m²、特征含高度: %+v", sup[0])
	}
	std, _ := MeasureItems()
	all, err := MeasureAll()
	if err != nil || len(all) != len(std)+len(sup) {
		t.Fatalf("MeasureAll 应是标准 + 补充: %d %d %v", len(all), len(std)+len(sup), err)
	}
}
