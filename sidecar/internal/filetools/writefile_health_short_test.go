package filetools

// writefile_health_short_test.go — write_file 退化检测把短行纳入（2026-12-27 造价场
// 自测 fbmy5gvyhw-0：30 行一模一样的短行「重复行」照写不拦，体检还报「重复行 0%」）。
// 与 edit_file 的并发写说明（方案场自测 P2-10）。

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestInspectContent_ShortLineRunIsDegenerate(t *testing.T) {
	// 反馈原样：30 行「重复行」。
	h := inspectContent(strings.Repeat("重复行\n", 30))
	if !h.degenerate() {
		t.Fatalf("30 行一模一样的短行应判退化：%+v", h)
	}
	if h.ShortMaxRun != 30 || h.ShortMaxRunAt != 1 || h.ShortMaxRunLine != "重复行" {
		t.Fatalf("应点名短行那一段：%+v", h)
	}
	err := h.blockError()
	if !strings.Contains(err.Error(), "第 1 行起「重复行」连续重复 30 次（短行阈值 12") || !strings.Contains(err.Error(), "allow_repeats:true") {
		t.Fatalf("报错应点名短行重复并给绕法：%v", err)
	}
	// 单字短行同理（一列「是」刷屏）。
	if !inspectContent(strings.Repeat("是\n", 13)).degenerate() {
		t.Fatal("13 行「是」应判退化")
	}
}

func TestInspectContent_ShortLineRunNeedsLengthAndShare(t *testing.T) {
	// 连得不够长：end ×6（结构性天然重复）不拦。
	if inspectContent(strings.Repeat("end\n", 6)).degenerate() {
		t.Fatal("短行 6 连不该拦")
	}
	// 连得够长但是表格行：签到表里 12 行「| 是 |」——结构记号开头，合法内容。
	var b strings.Builder
	b.WriteString("# 签到表\n\n| 姓名 | 到场 |\n| --- | --- |\n")
	for i := 1; i <= 12; i++ {
		b.WriteString("| 是 |\n")
	}
	b.WriteString("\n以上人员均到场。\n")
	h := inspectContent(b.String())
	if h.degenerate() {
		t.Fatalf("签到表里的表格行重复不该拦：%+v", h)
	}
	// 裸短词连得够长、但只占全文一小部分：不拦，体检行如实报出来（不再「重复行 0%」看着像没事）。
	var m strings.Builder
	m.WriteString("# 待补资料\n\n")
	for i := 1; i <= 20; i++ {
		m.WriteString("第 " + string(rune('A'+i)) + " 项资料的说明文字各不相同，详见附件册。\n")
	}
	for i := 1; i <= 12; i++ {
		m.WriteString("待补\n")
	}
	h = inspectContent(m.String())
	if h.degenerate() {
		t.Fatalf("只占全文一小部分的短行连写不该拦：%+v", h)
	}
	if !strings.Contains(h.receiptLine(), "短行连续重复 12") || !strings.Contains(h.receiptLine(), "回读核对") {
		t.Fatalf("不够硬拦线的短行重复应进体检行：%q", h.receiptLine())
	}
	// 清单项同理（"- 待补" 是结构记号开头）。
	list := strings.Repeat("- 待补\n", 30)
	if inspectContent(list).degenerate() {
		t.Fatal("清单项重复不该按短行连写拦")
	}
	// 长行打断短行的连续：两段 7 连不算 14 连。
	mixed := strings.Repeat("是\n", 7) + "这是一行足够长的正文内容，用来打断短行的连续\n" + strings.Repeat("是\n", 7)
	if h := inspectContent(mixed); h.degenerate() || h.ShortMaxRun != 7 {
		t.Fatalf("长行应打断短行连续：%+v", h)
	}
	// 空行同样打断。
	if h := inspectContent(strings.Repeat("是\n", 7) + "\n" + strings.Repeat("是\n", 7)); h.degenerate() || h.ShortMaxRun != 7 {
		t.Fatalf("空行应打断短行连续：%+v", h)
	}
	// 长行 4 连照旧按原阈值拦，报错不带「短行阈值」字样。
	long := strings.Repeat("12 tables\n", 5)
	err := inspectContent(long).blockError()
	if !strings.Contains(err.Error(), "连续重复 5 次（阈值 4）") || strings.Contains(err.Error(), "短行阈值") {
		t.Fatalf("长行触发的报错应保持原话术：%v", err)
	}
}

func TestWriteFileBlocksShortLineDegenerateBeforeWriting(t *testing.T) {
	ws := t.TempDir()
	path := filepath.Join(ws, "outline.md")
	if err := os.WriteFile(path, []byte("干净版本"), 0o644); err != nil {
		t.Fatal(err)
	}
	w := NewWriteFileTool(ws)
	content := strings.Repeat("重复行\n", 30)
	_, err := w.Execute(bg(), mustArgs(t, map[string]any{"path": path, "content": content}))
	if err == nil || !strings.Contains(err.Error(), "WRITE_DEGENERATE_CONTENT") || !strings.Contains(err.Error(), "短行阈值") {
		t.Fatalf("短行退化内容应在落盘前拦下：%v", err)
	}
	if raw, _ := os.ReadFile(path); string(raw) != "干净版本" {
		t.Fatalf("被拦时不得写盘: %q", raw)
	}
	if _, err := w.Execute(bg(), mustArgs(t, map[string]any{"path": path, "content": content, "allow_repeats": true})); err != nil {
		t.Fatalf("声明 allow_repeats 后应写入: %v", err)
	}
}

func TestEditFileDescribesConcurrentWriteRule(t *testing.T) {
	var e EditFileTool
	for _, want := range []string{"expected_revision", "并行"} {
		if !strings.Contains(e.Description(), want) && !strings.Contains(string(e.Schema()), want) {
			t.Errorf("edit_file 说明应点明并发写规矩（缺 %q）", want)
		}
	}
	if !strings.Contains(e.Description(), "several agents") || !strings.Contains(e.Description(), "silently") {
		t.Errorf("描述应说清并行写同一文件必带 expected_revision、不带会静默互相覆盖：%s", e.Description())
	}
}
