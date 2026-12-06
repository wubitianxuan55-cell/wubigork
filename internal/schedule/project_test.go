package schedule

// project_test.go / ops_test.go — 落盘、校验与增量操作用例（v4.113.0 刀4）。

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func sampleProject() Project {
	return Project{
		Name:      "测试工程",
		StartDate: "2026-09-01",
		Calendar:  nil,
		Tasks:     []Task{tsk("A", 3, nil), tsk("B", 2, nil)},
		Links:     []Link{lnk("A", "B", FS, 0)},
	}
}

func TestProjectRoundTripAndValidate(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "p.gsched.json")
	if err := Save(path, sampleProject()); err != nil {
		t.Fatalf("save: %v", err)
	}
	p, err := Load(path)
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if p.Name != "测试工程" || len(p.Tasks) != 2 || p.Calendar == nil || len(p.Calendar.Workweek) != 5 {
		t.Fatalf("roundtrip 不一致：%+v", p)
	}
}

func TestSaveRejectsCycleAndBadLinks(t *testing.T) {
	dir := t.TempDir()
	p := sampleProject()
	p.Links = append(p.Links, lnk("B", "A", FS, 0))
	if err := Save(filepath.Join(dir, "cycle.gsched.json"), p); err == nil || !strings.Contains(err.Error(), "循环依赖") {
		t.Fatalf("环应拒绝：%v", err)
	}
	p2 := sampleProject()
	p2.Links = append(p2.Links, lnk("A", "X", FS, 0))
	if err := Save(filepath.Join(dir, "dangle.gsched.json"), p2); err == nil || !strings.Contains(err.Error(), "不存在") {
		t.Fatalf("悬空应拒绝：%v", err)
	}
}

func TestValidateFieldChecks(t *testing.T) {
	p := sampleProject()
	p.Tasks[0].Progress = 120
	if err := Validate(&p); err == nil || !strings.Contains(err.Error(), "进度") {
		t.Fatalf("进度越界应拒绝：%v", err)
	}
	p.Tasks[0].Progress = 0
	p.Tasks[0].Level = 2
	if err := Validate(&p); err == nil || !strings.Contains(err.Error(), "层级") {
		t.Fatalf("层级非法应拒绝：%v", err)
	}
	p.Tasks[0].Level = 1
	p.Tasks[1].ID = "A"
	if err := Validate(&p); err == nil || !strings.Contains(err.Error(), "重复") {
		t.Fatalf("重复 id 应拒绝：%v", err)
	}
	p.Tasks[1].ID = "B"
	// AskFinish 要求完成（斑马复刻 S5）：负值拒绝；nil（未设置）与 0（开工日）放行。
	neg := -1
	p.Tasks[0].AskFinish = &neg
	if err := Validate(&p); err == nil || !strings.Contains(err.Error(), "要求完成") {
		t.Fatalf("要求完成负值应拒绝：%v", err)
	}
	zero := 0
	p.Tasks[0].AskFinish = &zero
	if err := Validate(&p); err != nil {
		t.Fatalf("要求完成 0=开工日应放行：%v", err)
	}
	// *int 契约：0 经 Marshal/Unmarshal 往返不丢（int+omitempty 会静默清掉合法 0）。
	raw, err := json.Marshal(&p)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	var back Project
	if err := json.Unmarshal(raw, &back); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if back.Tasks[0].AskFinish == nil || *back.Tasks[0].AskFinish != 0 {
		t.Fatalf("askFinish=0 往返丢失（omitempty 契约破坏）：%v", back.Tasks[0].AskFinish)
	}
}

func TestOpsUpsertPatchRemoveLinksMeta(t *testing.T) {
	p := sampleProject()
	sums, err := ApplyOps(&p, []Op{
		{Type: "upsert_task", Task: &Task{ID: "C", Name: "装修", Level: 1, Duration: 5}},
		{Type: "upsert_task", Task: &Task{ID: "M", Name: "竣工里程碑", Level: 1, IsMilestone: true}, AfterID: "C"},
		{Type: "patch_task", ID: "A", Patch: &patchTask{Duration: ptrInt(6)}},
		{Type: "set_links", ToID: "C", Links: []opLink{{From: "B"}}},
		{Type: "set_meta", StartDate: "2026-09-15"},
	})
	if err != nil {
		t.Fatalf("apply: %v", err)
	}
	if len(sums) != 5 {
		t.Fatalf("sums = %v", sums)
	}
	if idx := indexOfTask(p.Tasks, "M"); idx != 3 || p.Tasks[idx].Duration != 0 || !p.Tasks[idx].IsMilestone {
		t.Fatalf("AfterID 应插在 C 之后（下标 3）：%+v", p.Tasks)
	}
	if p.Tasks[0].Duration != 6 {
		t.Fatalf("patch 失败：%+v", p.Tasks[0])
	}
	if len(p.Links) != 2 || p.Links[1].Type != FS {
		t.Fatalf("set_links 失败：%+v", p.Links)
	}
	if p.StartDate != "2026-09-15" {
		t.Fatalf("set_meta 失败：%s", p.StartDate)
	}
	// 应用后整体应过校验+CPM
	if err := Validate(&p); err != nil {
		t.Fatalf("validate: %v", err)
	}
	if c := ComputeCpm(p.Tasks, p.Links); !c.OK || c.Duration != 13 {
		t.Fatalf("cpm: %+v", c)
	}
}

func TestOpsFailures(t *testing.T) {
	p := sampleProject()
	if _, err := ApplyOps(&p, []Op{{Type: "upsert_task", Task: &Task{ID: " ", Name: "x", Level: 1}}}); err == nil {
		t.Fatal("空 id 应拒绝")
	}
	if _, err := ApplyOps(&p, []Op{{Type: "patch_task", ID: "ZZ", Patch: &patchTask{}}}); err == nil {
		t.Fatal("不存在任务应拒绝")
	}
	if _, err := ApplyOps(&p, []Op{{Type: "set_links", ToID: "A", Links: []opLink{{From: "A"}}}}); err == nil {
		t.Fatal("自环前置应拒绝")
	}
	if _, err := ApplyOps(&p, []Op{{Type: "weird"}}); err == nil {
		t.Fatal("未知类型应拒绝")
	}
	// remove_task 连子孙与搭接一起清
	g := Project{Tasks: []Task{
		{ID: "g", Name: "分组", Level: 0},
		{ID: "c1", Name: "子1", Level: 1},
		{ID: "c2", Name: "子2", Level: 1},
	}, Links: []Link{lnk("c1", "c2", FS, 0), lnk("g", "c1", FS, 0)}}
	if _, err := ApplyOps(&g, []Op{{Type: "remove_task", ID: "g"}}); err != nil {
		t.Fatalf("remove: %v", err)
	}
	if len(g.Tasks) != 0 || len(g.Links) != 0 {
		t.Fatalf("子孙应级联清除：%+v %+v", g.Tasks, g.Links)
	}
}

func TestOpsAutoChain(t *testing.T) {
	// 结构：g(分组) a b(无前置) | g2 c(有前置) d(无前置) m(手动) M(里程碑,无前置)
	p := Project{Tasks: []Task{
		{ID: "g", Name: "分组1", Level: 0},
		tsk("a", 2, nil),
		tsk("b", 3, nil),
		{ID: "g2", Name: "分组2", Level: 0},
		tsk("c", 1, nil),
		tsk("d", 4, nil),
		tsk("m", 2, func(x *Task) { x.Mode = ModeManual }),
		tsk("M", 0, func(x *Task) { x.IsMilestone = true }),
	}, Links: []Link{lnk("a", "c", FS, 0)}}
	sums, err := ApplyOps(&p, []Op{{Type: "auto_chain"}})
	if err != nil {
		t.Fatalf("auto_chain: %v", err)
	}
	// 期望补：b←a（组内顺序）；d←c（同组上一叶）；c 有前置不动；
	// m 手动跳过（不补、不改链源）；M 里程碑无前置←d（最后一个可排程叶，
	// 不挂在手动任务上——manual 忽略入边，链它无意义）。
	if len(p.Links) != 4 {
		t.Fatalf("links = %+v", p.Links)
	}
	expect := map[string]string{"b": "a", "d": "c", "M": "d"}
	for _, l := range p.Links {
		if want, ok := expect[l.To]; ok && l.From != want {
			t.Fatalf("%s 前置 = %s, want %s", l.To, l.From, want)
		}
	}
	if !strings.Contains(sums[0], "3 条") {
		t.Fatalf("summary = %q", sums[0])
	}
	// 已全部有前置 → 拒绝（无事可做）
	p2 := Project{Tasks: []Task{tsk("a", 1, nil), tsk("b", 1, nil)}, Links: []Link{lnk("a", "b", FS, 0)}}
	if _, err := ApplyOps(&p2, []Op{{Type: "auto_chain"}}); err == nil {
		t.Fatal("无可补应拒绝")
	}
	// 应用后 CPM 仍 OK
	if c := ComputeCpm(p.Tasks, p.Links); !c.OK {
		t.Fatalf("cpm: %+v", c)
	}
}

func TestAnalyzeNarrative(t *testing.T) {
	p := Project{
		Name:      "分析",
		StartDate: "2026-09-01",
		Tasks: []Task{
			tsk("A", 10, nil), tsk("B", 2, nil), tsk("M", 0, func(x *Task) { x.IsMilestone = true }),
		},
		Links: []Link{lnk("A", "M", FS, 0), lnk("B", "M", FS, 0)},
	}
	cpm, a := p.Analyze()
	if !cpm.OK || cpm.Duration != 10 {
		t.Fatalf("cpm: %+v", cpm)
	}
	if len(a.Critical) != 2 || a.Critical[0] != "A" || a.Critical[1] != "M" {
		t.Fatalf("critical = %v（里程碑参与关键标记，与前端口径一致）", a.Critical)
	}
	// B 总时差 8 > 2 不进近关键；A 关键不进
	if len(a.NearCritical) != 0 {
		t.Fatalf("near = %+v", a.NearCritical)
	}
	if len(a.Milestones) != 1 || a.Milestones[0].Workday != 10 {
		t.Fatalf("milestones = %+v", a.Milestones)
	}
	if a.LeafCount != 3 {
		t.Fatalf("leaf = %d", a.LeafCount)
	}
}

func TestQualityChecksInTools(t *testing.T) {
	// qualityChecks 在 builtin 包，这里验证 Analyze 的 LeafCount 分组不计
	p := Project{Tasks: []Task{
		{ID: "g", Name: "分组", Level: 0},
		tsk("A", 2, nil),
	}}
	_, a := p.Analyze()
	if a.LeafCount != 1 {
		t.Fatalf("leaf = %d", a.LeafCount)
	}
}

func ptrInt(v int) *int { return &v }

func TestSaveAtomicNoTempLeft(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "p.gsched.json")
	if err := Save(path, sampleProject()); err != nil {
		t.Fatal(err)
	}
	if err := Save(path, sampleProject()); err != nil {
		t.Fatal(err)
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	for _, e := range entries {
		if strings.HasSuffix(e.Name(), ".tmp") {
			t.Fatalf("残留临时文件：%s", e.Name())
		}
	}
}

// ── 资源成本刀1（v4.122）：Validate fail-closed 扩展 ──────────────────────

func validResourceProject() *Project {
	return &Project{
		Name: "P", StartDate: "2026-01-05",
		Tasks:       []Task{{ID: "A", Name: "A", Duration: 3, Level: 1}},
		Resources:   []Resource{{ID: "r1", Name: "人力", Type: ResWork, StandardRate: 100}},
		Assignments: []Assignment{{TaskID: "A", ResourceID: "r1"}},
	}
}

func TestValidateResourceOk(t *testing.T) {
	if err := Validate(validResourceProject()); err != nil {
		t.Fatalf("合法资源计划不应报错：%v", err)
	}
}

func TestValidateRejectsBadResourceTypeAndDupID(t *testing.T) {
	p := validResourceProject()
	p.Resources[0].Type = ResourceType("weird")
	if err := Validate(p); err == nil {
		t.Fatal("非法资源类型应拒绝")
	}
	p2 := validResourceProject()
	p2.Resources = append(p2.Resources, Resource{ID: "r1", Name: "重复", Type: ResWork})
	if err := Validate(p2); err == nil {
		t.Fatal("资源 id 重复应拒绝")
	}
	p3 := validResourceProject()
	p3.Resources[0].StandardRate = -5
	if err := Validate(p3); err == nil {
		t.Fatal("负费率应拒绝")
	}
	p4 := validResourceProject()
	inf := math.Inf(1)
	p4.Resources[0].MaxUnits = &inf
	if err := Validate(p4); err == nil {
		t.Fatal("Inf 上限应拒绝")
	}
}

func TestValidateRejectsAssignmentIssues(t *testing.T) {
	mk := func(a Assignment) *Project {
		p := validResourceProject()
		p.Assignments = append(p.Assignments, a)
		return p
	}
	if err := Validate(mk(Assignment{TaskID: "A", ResourceID: "ghost"})); err == nil {
		t.Fatal("悬空资源引用应拒绝")
	}
	if err := Validate(mk(Assignment{TaskID: "ghostTask", ResourceID: "r1"})); err == nil {
		t.Fatal("悬空任务引用应拒绝")
	}
	if err := Validate(mk(Assignment{TaskID: "A", ResourceID: "r1"})); err == nil {
		t.Fatal("(taskId,resourceId) 重复应拒绝")
	}
	u := -1.0
	if err := Validate(mk(Assignment{TaskID: "A", ResourceID: "r1", Units: &u})); err == nil {
		t.Fatal("负 units 应拒绝")
	}
	group := validResourceProject()
	group.Tasks = append(group.Tasks, Task{ID: "G", Name: "G", Level: 0})
	group.Assignments = []Assignment{{TaskID: "G", ResourceID: "r1"}}
	if err := Validate(group); err == nil {
		t.Fatal("分组行挂分配应拒绝")
	}
}

func TestValidateRejectsNegativeFixedCost(t *testing.T) {
	p := validResourceProject()
	p.Tasks[0].FixedCost = -0.01
	if err := Validate(p); err == nil {
		t.Fatal("负固定成本应拒绝")
	}
	nan := math.NaN()
	p2 := validResourceProject()
	p2.Tasks[0].FixedCost = nan
	if err := Validate(p2); err == nil {
		t.Fatal("NaN 固定成本应拒绝")
	}
}

func TestSaveRoundTripsResources(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "p.gsched.json")
	p := costProject()
	// 引擎跳过分组行分配的容错在 Validate 是硬拒绝（fail-closed 落盘闸），
	// 往返用例须用合法计划：去掉 G1 分组行分配。
	legal := []Assignment{}
	for _, a := range p.Assignments {
		if a.TaskID != "G1" {
			legal = append(legal, a)
		}
	}
	p.Assignments = legal
	if err := Save(path, *p); err != nil {
		t.Fatal(err)
	}
	loaded, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	if len(loaded.Resources) != 3 || len(loaded.Assignments) != 4 {
		t.Fatalf("往返丢失资源/分配：r=%d a=%d", len(loaded.Resources), len(loaded.Assignments))
	}
	if loaded.Tasks[1].FixedCost != 50 {
		t.Errorf("FixedCost 往返 = %v, want 50", loaded.Tasks[1].FixedCost)
	}
	r := ComputeCosts(loaded, ComputeCpm(loaded.Tasks, loaded.Links))
	if r.Total != 3100 {
		t.Errorf("往返后总成本 = %v, want 3100", r.Total)
	}
}

// ── AOA 手动布局（v4.123 刀1）：Validate 结构 pass-through ─────────────────

func TestValidateAoaLayoutOk(t *testing.T) {
	p := validResourceProject()
	p.AoaLayout = &AoaLayout{Pins: map[string]AoaPt{"S": {X: 55, Y: 37}, "end:A": {X: 110, Y: 74}}}
	if err := Validate(p); err != nil {
		t.Fatalf("合法 pins 不应报错：%v", err)
	}
}

func TestValidateAoaLayoutRejects(t *testing.T) {
	neg := validResourceProject()
	neg.AoaLayout = &AoaLayout{Pins: map[string]AoaPt{"S": {X: -1, Y: 0}}}
	if err := Validate(neg); err == nil {
		t.Fatal("负坐标应拒绝")
	}
	oob := validResourceProject()
	oob.AoaLayout = &AoaLayout{Pins: map[string]AoaPt{"S": {X: 100001, Y: 0}}}
	if err := Validate(oob); err == nil {
		t.Fatal("越界坐标应拒绝")
	}
	emptyKey := validResourceProject()
	emptyKey.AoaLayout = &AoaLayout{Pins: map[string]AoaPt{"": {X: 1, Y: 1}}}
	if err := Validate(emptyKey); err == nil {
		t.Fatal("空锚点键应拒绝")
	}
	many := validResourceProject()
	pins := make(map[string]AoaPt, 5001)
	for i := 0; i < 5001; i++ {
		pins[fmt.Sprintf("k%d", i)] = AoaPt{X: i, Y: i}
	}
	many.AoaLayout = &AoaLayout{Pins: pins}
	if err := Validate(many); err == nil {
		t.Fatal("键数超上限应拒绝")
	}
}

func TestSaveRoundTripsAoaLayout(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "p.gsched.json")
	p := validResourceProject()
	p.AoaLayout = &AoaLayout{Pins: map[string]AoaPt{"S": {X: 55, Y: 37}}}
	if err := Save(path, *p); err != nil {
		t.Fatal(err)
	}
	loaded, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	if loaded.AoaLayout == nil || loaded.AoaLayout.Pins["S"] != (AoaPt{X: 55, Y: 37}) {
		t.Fatalf("pins 往返丢失：%+v", loaded.AoaLayout)
	}
	// 无 aoaLayout 的旧文件：Load 不回写 null
	old := `{"name":"旧","startDate":"2026-01-05","tasks":[{"id":"A","name":"A","duration":3,"level":1,"progress":0}],"links":[]}`
	oldPath := filepath.Join(dir, "old.gsched.json")
	if err := os.WriteFile(oldPath, []byte(old), 0o644); err != nil {
		t.Fatal(err)
	}
	loadedOld, err := Load(oldPath)
	if err != nil {
		t.Fatal(err)
	}
	if loadedOld.AoaLayout != nil {
		t.Errorf("旧文件不应产生 aoaLayout：%+v", loadedOld.AoaLayout)
	}
}

// ── 双工期口径（v4.150 刀1）：工期单位校验与往返（镜像 TS normalizeProject 用例的落盘闸侧）──

func TestValidateDurationUnit(t *testing.T) {
	ok := Project{
		StartDate: "2026-09-07",
		Tasks:     []Task{{ID: "A", Name: "A", Duration: 28, Level: 1, DurationUnit: UnitCd}},
	}
	if err := Validate(&ok); err != nil {
		t.Fatalf("合法 cd 应通过：%v", err)
	}
	wdExplicit := Project{StartDate: "2026-09-07", Tasks: []Task{{ID: "A", Name: "A", Duration: 3, Level: 1, DurationUnit: UnitWd}}}
	if err := Validate(&wdExplicit); err != nil {
		t.Fatalf("显式 wd 应通过：%v", err)
	}
	bad := []Project{
		{Tasks: []Task{{ID: "A", Name: "A", Duration: 3, Level: 1, DurationUnit: "week"}}},       // 非法枚举
		{Tasks: []Task{{ID: "G", Name: "G", Level: 0, DurationUnit: UnitCd}}},                    // 分组行禁止
		{Tasks: []Task{{ID: "M", Name: "M", Level: 1, IsMilestone: true, DurationUnit: UnitCd}}}, // 里程碑禁止
		{Tasks: []Task{{ID: "A", Name: "A", Duration: 3651, Level: 1, DurationUnit: UnitCd}}},    // 超上限
	}
	for i, p := range bad {
		if err := Validate(&p); err == nil {
			t.Fatalf("case %d 应拒绝", i)
		}
	}
	// v4.155 欠账放开：cd 涉 SS/FF/SF 搭接合法（cd 四闸仅枚举/分组行/里程碑/上限）
	allLinks := Project{
		StartDate: "2026-09-07",
		Tasks:     []Task{{ID: "A", Name: "A", Duration: 5, Level: 1, DurationUnit: UnitCd}, {ID: "B", Name: "B", Duration: 3, Level: 1}},
		Links:     []Link{{From: "A", To: "B", Type: SS}, {From: "A", To: "B", Type: FF}, {From: "B", To: "A", Type: SF}},
	}
	if err := Validate(&allLinks); err != nil {
		t.Fatalf("cd 全搭接应通过：%v", err)
	}
	// cd+FS 合法，JSON 往返保字段（omitempty 只在零值丢弃，"cd" 非零）
	okFS := Project{
		StartDate: "2026-09-07",
		Tasks:     []Task{{ID: "A", Name: "A", Duration: 5, Level: 1, DurationUnit: UnitCd}, {ID: "B", Name: "B", Duration: 3, Level: 1}},
		Links:     []Link{{From: "A", To: "B", Type: FS}},
	}
	raw, err := json.Marshal(okFS)
	if err != nil {
		t.Fatal(err)
	}
	var back Project
	if err := json.Unmarshal(raw, &back); err != nil {
		t.Fatal(err)
	}
	if back.Tasks[0].DurationUnit != UnitCd {
		t.Fatalf("往返应保 durationUnit：%s", back.Tasks[0].DurationUnit)
	}
	if err := Validate(&back); err != nil {
		t.Fatalf("往返后应仍合法：%v", err)
	}
}

// 外观/分类（斑马复刻批5）：hex/字号 fail-closed + 分类上限 + *TaskStyle 往返保真。
func TestValidateStyleAndCategory(t *testing.T) {
	p := sampleProject()
	p.Tasks[0].Style = &TaskStyle{Color: "red"}
	if err := Validate(&p); err == nil || !strings.Contains(err.Error(), "文字颜色") {
		t.Fatalf("颜色非 hex 应拒绝：%v", err)
	}
	p.Tasks[0].Style = &TaskStyle{Color: "#237804", Fill: "#d4380d", Font: "宋体", Size: 14}
	if err := Validate(&p); err != nil {
		t.Fatalf("合法外观应放行：%v", err)
	}
	p.Tasks[0].Style = &TaskStyle{Size: 300}
	if err := Validate(&p); err == nil || !strings.Contains(err.Error(), "字号") {
		t.Fatalf("字号越界应拒绝：%v", err)
	}
	p.Tasks[0].Style = &TaskStyle{Color: "#237804", Size: 14}
	p.Tasks[0].Category = strings.Repeat("类", 61)
	if err := Validate(&p); err == nil || !strings.Contains(err.Error(), "工作分类") {
		t.Fatalf("分类超长应拒绝：%v", err)
	}
	p.Tasks[0].Category = "主体"
	raw, err := json.Marshal(&p)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	var back Project
	if err := json.Unmarshal(raw, &back); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if back.Tasks[0].Style == nil || back.Tasks[0].Style.Color != "#237804" || back.Tasks[0].Style.Size != 14 {
		t.Fatalf("style 往返丢失: %+v", back.Tasks[0].Style)
	}
	if back.Tasks[0].Category != "主体" {
		t.Fatalf("category 往返丢失: %q", back.Tasks[0].Category)
	}
}

// TestResourceMaxUnitsExplicitZeroSurvivesRoundTrip 显式 maxUnits=0 经 JSON 往返
// 仍是落键的 0（2026-12 审计 SC1-07：裸 float64+omitempty 把 0 抹成缺失，前端
// `?? 1` 放大回 1）；缺键仍是 nil、显式 2 仍是 2。
func TestResourceMaxUnitsExplicitZeroSurvivesRoundTrip(t *testing.T) {
	zero, two := 0.0, 2.0
	p := Project{Resources: []Resource{
		{ID: "r0", Name: "停用资源", Type: ResWork, MaxUnits: &zero},
		{ID: "r1", Name: "缺省资源", Type: ResWork},
		{ID: "r2", Name: "双倍资源", Type: ResWork, MaxUnits: &two},
	}}
	data, err := json.Marshal(p)
	if err != nil {
		t.Fatalf("Marshal: %v", err)
	}
	var back Project
	if err := json.Unmarshal(data, &back); err != nil {
		t.Fatalf("Unmarshal: %v", err)
	}
	if back.Resources[0].MaxUnits == nil || *back.Resources[0].MaxUnits != 0 {
		t.Fatalf("显式 0 应落键往返: %v", back.Resources[0].MaxUnits)
	}
	if !strings.Contains(string(data), `"maxUnits":0`) {
		t.Fatalf("落盘 JSON 应含 maxUnits:0: %s", data)
	}
	if back.Resources[1].MaxUnits != nil {
		t.Fatalf("缺键应保持 nil: %v", back.Resources[1].MaxUnits)
	}
	if back.Resources[2].MaxUnits == nil || *back.Resources[2].MaxUnits != 2 {
		t.Fatalf("显式 2 应往返: %v", back.Resources[2].MaxUnits)
	}
}
