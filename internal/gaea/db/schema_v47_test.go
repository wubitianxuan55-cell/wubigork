package db

import (
	"database/sql"
	"testing"
)

// SchemaV47 清单编码契约：measure_code / measure_borrowed 落列，存量保持空/
// 未借用，由 workcost.EnsureBillMeasureLinks 在计量库同步后保守补链。
func TestSchemaV47UpgradeFromV46(t *testing.T) {
	dir := buildAtVersion(t, 46)
	{
		raw, err := sql.Open("sqlite", DatabasePath(dir))
		if err != nil {
			t.Fatal(err)
		}
		if _, err := raw.Exec(`INSERT INTO gf_projects(name,created_at,updated_at) VALUES('旧项目','t','t')`); err != nil {
			t.Fatalf("摆项目失败: %v", err)
		}
		if _, err := raw.Exec(`INSERT INTO gf_bill_items(project_id,code,title,unit,quantity)
VALUES(1,'GB01','施工围挡','m²',1)`); err != nil {
			t.Fatalf("摆清单失败: %v", err)
		}
		_ = raw.Close()
	}

	g := GetDatabase(dir)
	if g == nil {
		t.Fatal("升级后库打不开（迁移失败，见日志）")
	}
	defer CloseDatabase(dir)

	for _, c := range []string{"measure_code", "measure_borrowed"} {
		var n int
		if err := g.QueryRow(`SELECT COUNT(*) FROM pragma_table_info('gf_bill_items') WHERE name=?`, c).Scan(&n); err != nil || n != 1 {
			t.Errorf("gf_bill_items.%s 应已加上（n=%d err=%v）", c, n, err)
		}
	}
	var code string
	var borrowed int
	if err := g.QueryRow(`SELECT measure_code,measure_borrowed FROM gf_bill_items WHERE code='GB01'`).Scan(&code, &borrowed); err != nil {
		t.Fatal(err)
	}
	if code != "" || borrowed != 0 {
		t.Fatalf("存量行应留待补链，得到 measure_code=%q borrowed=%d", code, borrowed)
	}
	// 索引列可正常写入。
	if _, err := g.Exec(`UPDATE gf_bill_items SET measure_code='M001',measure_borrowed=1 WHERE code='GB01'`); err != nil {
		t.Fatalf("写新列失败: %v", err)
	}
}
