package workcost

// measure_code_overflow_test.go —— M 码段 999 之后溢出回归（2026-12-29 用户报）。
//
// 旧 nextMeasureCode 只认 length(code)=4 的码：M999 之后每次都再发 M1000，
// 而 SaveMeasureItem 是 ON CONFLICT DO UPDATE 的 upsert——新增的计量项目
// 悄悄互相顶掉（同一槽反复覆写，不是报错，是数据丢失）。修复后码位自然扩宽：
// M1000、M1001… 先宽度后码序取最大（字符串 MAX 在混合宽度下 M999 > M1000）。

import (
	"fmt"
	"testing"
)

func seedMeasureCodes(t *testing.T, s *Store, n int) {
	t.Helper()
	for i := 1; i <= n; i++ {
		code := fmt.Sprintf("M%03d", i)
		if _, err := s.db.Exec(
			`INSERT INTO gf_measure_items(code,name,unit,builtin,updated_at) VALUES(?,'补充'||?,'m³',0,'2026-12-29')`,
			code, code,
		); err != nil {
			t.Fatalf("预置 %s 失败: %v", code, err)
		}
	}
}

func TestMeasureCodeExtendsBeyond999(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	seedMeasureCodes(t, s, 999)

	first, err := s.SaveMeasureItem(MeasureItem{Name: "护栏拆除甲", Unit: "m"})
	if err != nil {
		t.Fatalf("999 之后第一发新增失败: %v", err)
	}
	if first.Code != "M1000" {
		t.Fatalf("M 段发满后第一发应扩成四位 M1000，实得 %s", first.Code)
	}
	second, err := s.SaveMeasureItem(MeasureItem{Name: "护栏拆除乙", Unit: "m"})
	if err != nil {
		t.Fatalf("999 之后第二发新增失败（旧实现会撞已占用的 M1000）: %v", err)
	}
	if second.Code != "M1001" {
		t.Fatalf("第二发应拿到 M1001，实得 %s（旧实现重复发 M1000）", second.Code)
	}
	// upsert 顶掉证据：M1000 里还必须是「甲」——旧实现第二发会把第一发覆写成「乙」。
	got, err := s.MeasureItemByCode(first.Code)
	if err != nil {
		t.Fatalf("回读 %s 失败: %v", first.Code, err)
	}
	if got.Name != "护栏拆除甲" {
		t.Fatalf("M1000 的项目被后续新增顶掉（名=%q）——码位溢出造成的静默数据丢失仍在", got.Name)
	}
}

func TestNextMeasureCodeOnEmptyAndMidSegment(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	// 空表：COALESCE 兜底，从 M001 起发（ORDER BY 子查询空集不能变 ErrNoRows）。
	c, err := s.nextMeasureCode(s.db)
	if err != nil {
		t.Fatalf("空表授码失败: %v", err)
	}
	if c != "M001" {
		t.Fatalf("空表应发 M001，实得 %s", c)
	}
	// 段中有洞也按最大后继发（不做填洞回收）：M001、M003 在册 → 下一发 M004。
	seedMeasureCodes(t, s, 0)
	for _, code := range []string{"M001", "M003"} {
		if _, err := s.db.Exec(
			`INSERT INTO gf_measure_items(code,name,unit,builtin,updated_at) VALUES(?,'x','m³',0,'2026-12-29')`, code,
		); err != nil {
			t.Fatal(err)
		}
	}
	if c, err = s.nextMeasureCode(s.db); err != nil || c != "M004" {
		t.Fatalf("M001/M003 在册应发 M004，实得 %s（err=%v）", c, err)
	}
}

// TestSaveMeasureItemsBatchTx（fbmy9b5jgl-0 回归）：整批单事务——码位顺序发放
// 且跨 999 继续扩四位；任一条失败整批回滚（库里不留半批）；批量后清单关联只
// 重建一次（计不了次数，改为验证落库全部可见）。
func TestSaveMeasureItemsBatchTx(t *testing.T) {
	s, cleanup := newWorkcostStore(t)
	defer cleanup()
	// 造到 M999：直接 INSERT 两条占位（SaveMeasureItem 带 code 是改写语义，
	// 要求已有行），再批量新增两条应得 M1000/M1001。
	seedMeasureCodes(t, s, 999)
	saved, err := s.SaveMeasureItems([]MeasureItem{
		{Name: "PE管安装", Unit: "m"},
		{Name: "球墨铸铁管安装", Unit: "m"},
	})
	if err != nil {
		t.Fatalf("batch: %v", err)
	}
	if len(saved) != 2 || saved[0].Code != "M1000" || saved[1].Code != "M1001" {
		t.Fatalf("codes = %v", saved)
	}
	for _, it := range saved {
		if _, err := s.MeasureItemByCode(it.Code); err != nil {
			t.Errorf("%s 不可检索: %v", it.Code, err)
		}
	}
	// 回滚面：第三条缺单位 → 整批失败、库里一个新码都没有。
	_, err = s.SaveMeasureItems([]MeasureItem{{Name: "甲项", Unit: "m"}, {Name: "乙项"}})
	if err == nil {
		t.Fatal("缺单位应整批拒")
	}
	if _, err := s.MeasureItemByCode("M1002"); err == nil {
		t.Error("回滚后不应有 M1002")
	}
}

