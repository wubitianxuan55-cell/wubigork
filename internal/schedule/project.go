// schedule/project.go — 计划文件（.gsched.json）装载/保存/校验（v4.113.0 刀4）。
//
// 计划文件是板块与 agent 的共享资产：前端板块（GaeaScheduleLoad/Save）与
// agent 工具（schedule_get/apply/analyze）读写同一文件。保存一律先校验
// （fail-closed：环依赖/悬空引用/非法字段拒绝落盘），再临时文件+改名原子写。
package schedule

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"regexp"

	"github.com/gaea/gaea/internal/gaea/fileutil"
	"path/filepath"
	"strings"
)

// DefaultRelPath 默认计划文件（工作区相对路径）。多工程管理留后续刀次，
// v1 板块与 agent 缺省都指向它，保证「对话改的 = 板块打开的」。
const DefaultRelPath = "进度计划/当前计划.gsched.json"

// Load 装载计划文件并校验。文件不存在返回 os.ErrNotExist 包装错误（调用方
// 据此走「空计划/迁移」分支）。
func Load(path string) (Project, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return Project{}, err
	}
	var p Project
	if err := json.Unmarshal(raw, &p); err != nil {
		return Project{}, fmt.Errorf("计划文件解析失败（%s）：%w", filepath.Base(path), err)
	}
	norm := NormalizeCalendar(p.Calendar)
	p.Calendar = &norm
	if err := Validate(&p); err != nil {
		return Project{}, fmt.Errorf("计划文件校验失败：%w", err)
	}
	return p, nil
}

// Save 校验后原子写（临时文件+改名；Windows 上 os.Rename 覆盖已存在目标安全）。
func Save(path string, p Project) error {
	if err := Validate(&p); err != nil {
		return err
	}
	if c := ComputeCpmCal(p.Tasks, p.Links, p.Calendar, p.StartDate); !c.OK {
		return fmt.Errorf("%s", c.Error)
	}
	raw, err := json.MarshalIndent(p, "", "  ")
	if err != nil {
		return err
	}
	raw = append(raw, '\n')
	if dir := filepath.Dir(path); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return fmt.Errorf("创建目录失败：%w", err)
		}
	}
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, raw, 0o644); err != nil {
		return fmt.Errorf("写入临时文件失败：%w", err)
	}
	if err := fileutil.RenameWithRetry(tmp, path); err != nil {
		_ = os.Remove(tmp)
		return fmt.Errorf("替换计划文件失败：%w", err)
	}
	return nil
}

// Validate 结构校验（fail-closed）：id 唯一非空、层级 0/1、搭接引用存在且
// 类型合法、工期非负、进度 0-100、日期口径合法。空任务表合法（空计划）。
// 资源成本刀1（v4.122）：资源 id 唯一/类型合法/数值非负、分配引用存在且
// (taskId,resourceId) 唯一、分组行禁止挂分配、固定成本非负。
// taskStyleHexRe 颜色形态：#RRGGBB（斑马取色器产物形态）。
var taskStyleHexRe = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

func Validate(p *Project) error {
	seen := make(map[string]bool, len(p.Tasks))
	leaf := make(map[string]bool, len(p.Tasks))
	for _, t := range p.Tasks {
		if strings.TrimSpace(t.ID) == "" {
			return fmt.Errorf("存在空 id 任务")
		}
		if seen[t.ID] {
			return fmt.Errorf("任务 id 重复：%s", t.ID)
		}
		seen[t.ID] = true
		if t.Level != 0 {
			leaf[t.ID] = true
		}
		if t.Level != 0 && t.Level != 1 {
			return fmt.Errorf("任务 %s 层级非法（仅 0=分组/1=子任务）：%d", t.ID, t.Level)
		}
		if err := validateDuration(t, true); err != nil {
			return err
		}
		if t.Progress < 0 || t.Progress > 100 {
			return fmt.Errorf("任务 %s 进度超出 0-100：%d", t.ID, t.Progress)
		}
		if t.Mode != "" && t.Mode != ModeAuto && t.Mode != ModeManual {
			return fmt.Errorf("任务 %s 模式非法：%s", t.ID, t.Mode)
		}
		// 工期单位（v4.150 双工期刀1）：规则判定收敛到 validateDurationUnit
		//（IN3-01：文件保存路径与 ops 对话路径共用唯一实现）。
		if err := validateDurationUnit(t, true); err != nil {
			return err
		}
		if t.FixedCost < 0 || math.IsNaN(t.FixedCost) || math.IsInf(t.FixedCost, 0) {
			return fmt.Errorf("任务 %s 固定成本非法（须为非负有限数）：%v", t.ID, t.FixedCost)
		}
		// AskFinish 要求完成（斑马复刻 S5）：负值非法（工作日序号，预警比对无意义）；
		// nil=未设置放行，0=开工日完成是合法值（*int 契约，见 types.go 注）。
		if t.AskFinish != nil && *t.AskFinish < 0 {
			return fmt.Errorf("任务 %s 要求完成时间非法（须为非负工作日序号）：%d", t.ID, *t.AskFinish)
		}
		// Category 工作分类（斑马复刻批5）：trim 上限 60。
		if len([]rune(t.Category)) > 60 {
			return fmt.Errorf("任务 %s 工作分类过长（≤60 字符）", t.ID)
		}
		// Style 外观（斑马复刻批5）：颜色 6 位 hex、字号 8-72、字体 ≤40——fail-closed。
		if t.Style != nil {
			st := t.Style
			for _, kv := range []struct {
				name string
				v    string
			}{{"文字颜色", st.Color}, {"横道填充", st.Fill}} {
				if kv.v != "" && !taskStyleHexRe.MatchString(kv.v) {
					return fmt.Errorf("任务 %s %s非法（须为 #RRGGBB）：%s", t.ID, kv.name, kv.v)
				}
			}
			if len([]rune(st.Font)) > 40 {
				return fmt.Errorf("任务 %s 字体名过长（≤40 字符）", t.ID)
			}
			if st.Size != 0 && (st.Size < 8 || st.Size > 72) {
				return fmt.Errorf("任务 %s 字号非法（8-72 px）：%d", t.ID, st.Size)
			}
		}
	}
	for _, l := range p.Links {
		if !seen[l.From] {
			return fmt.Errorf("搭接引用了不存在的任务：%s", l.From)
		}
		if !seen[l.To] {
			return fmt.Errorf("搭接引用了不存在的任务：%s", l.To)
		}
		switch l.Type {
		case FS, SS, FF, SF:
		default:
			return fmt.Errorf("搭接类型非法（%s→%s）：%s", l.From, l.To, l.Type)
		}
	}
	resSeen := make(map[string]bool, len(p.Resources))
	for _, r := range p.Resources {
		if strings.TrimSpace(r.ID) == "" {
			return fmt.Errorf("存在空 id 资源")
		}
		if resSeen[r.ID] {
			return fmt.Errorf("资源 id 重复：%s", r.ID)
		}
		resSeen[r.ID] = true
		switch r.Type {
		case ResWork, ResMaterial, ResCost:
		default:
			return fmt.Errorf("资源 %s 类型非法（work|material|cost）：%s", r.ID, r.Type)
		}
		for _, nv := range [2]struct {
			name string
			v    float64
		}{{"标准费率", r.StandardRate}, {"每次使用成本", r.CostPerUse}} {
			if nv.v < 0 || math.IsNaN(nv.v) || math.IsInf(nv.v, 0) {
				return fmt.Errorf("资源 %s %s 非法（须为非负有限数）：%v", r.ID, nv.name, nv.v)
			}
		}
		if r.MaxUnits != nil && (*r.MaxUnits < 0 || math.IsNaN(*r.MaxUnits) || math.IsInf(*r.MaxUnits, 0)) {
			return fmt.Errorf("资源 %s 可用上限非法（须为非负有限数）：%v", r.ID, *r.MaxUnits)
		}
	}
	pairSeen := make(map[string]bool, len(p.Assignments))
	for _, a := range p.Assignments {
		if !seen[a.TaskID] {
			return fmt.Errorf("分配引用了不存在的任务：%s", a.TaskID)
		}
		if !resSeen[a.ResourceID] {
			return fmt.Errorf("分配引用了不存在的资源：%s", a.ResourceID)
		}
		if !leaf[a.TaskID] {
			return fmt.Errorf("分组行 %s 禁止挂分配（汇总唯一口径为子孙求和）", a.TaskID)
		}
		pair := a.TaskID + "\x00" + a.ResourceID
		if pairSeen[pair] {
			return fmt.Errorf("分配重复（任务 %s ↔ 资源 %s）", a.TaskID, a.ResourceID)
		}
		pairSeen[pair] = true
		if a.Units != nil && (*a.Units < 0 || math.IsNaN(*a.Units) || math.IsInf(*a.Units, 0)) {
			return fmt.Errorf("分配（任务 %s ↔ 资源 %s）units 非法（须为非负有限数）：%v", a.TaskID, a.ResourceID, *a.Units)
		}
		if a.Quantity != nil && (*a.Quantity < 0 || math.IsNaN(*a.Quantity) || math.IsInf(*a.Quantity, 0)) {
			return fmt.Errorf("分配（任务 %s ↔ 资源 %s）数量非法（须为非负有限数）：%v", a.TaskID, a.ResourceID, *a.Quantity)
		}
		if a.Amount != nil && (*a.Amount < 0 || math.IsNaN(*a.Amount) || math.IsInf(*a.Amount, 0)) {
			return fmt.Errorf("分配（任务 %s ↔ 资源 %s）金额非法（须为非负有限数）：%v", a.TaskID, a.ResourceID, *a.Amount)
		}
	}
	if p.StartDate != "" && len(p.StartDate) != 10 {
		return fmt.Errorf("开工日期口径应为 YYYY-MM-DD：%s", p.StartDate)
	}
	if p.Deadline != "" && len(p.Deadline) != 10 {
		return fmt.Errorf("目标竣工日期口径应为 YYYY-MM-DD：%s", p.Deadline)
	}
	// AOA 手动布局（v4.123 刀1）：仅结构校验 pass-through——坐标非负有限/键数
	// 上限；锚点键业务合法性（是否命中当前事件）由前端裁决与清理。
	if p.AoaLayout != nil {
		if len(p.AoaLayout.Pins) > 5000 {
			return fmt.Errorf("手动布点数超上限（5000）：%d", len(p.AoaLayout.Pins))
		}
		for key, pt := range p.AoaLayout.Pins {
			if key == "" {
				return fmt.Errorf("存在空锚点键的布点")
			}
			if pt.X < 0 || pt.Y < 0 || pt.X > 100000 || pt.Y > 100000 {
				return fmt.Errorf("布点 %s 坐标越界（0~100000）：(%d,%d)", key, pt.X, pt.Y)
			}
		}
	}
	// 斑马复刻四块承载位（blocks.go）：检视 / 点-箭 / 图面参数 / 视图。
	// v1 只做结构校验与透传（CPM 不消费），缺省区块直接跳过——旧文件零迁移。
	if err := validateBlocks(p); err != nil {
		return err
	}
	return nil
}

// validateDuration 工期数值规则的**唯一实现**（批次十三 round15 收敛）：负工期
// 三条调用路径共用本函数，保证「对话写入」与「文件保存」对同一计划给出同一
// 合法性结论：
//   - Validate：文件装载/保存（fail-closed 闸）；
//   - ops.applyOne / upsert_task：对话路径整任务写入（批次十二实测缺口：
//     旧实现完全没有这道闸，ApplyOps{Duration:-5} 返回 nil 且把 -5 写进计划，
//     同一计划走 Save 才报「任务 N 工期为负」）；
//   - ops.applyOne / patch_task：对话路径部分更新（走「生效态」投射，先于任何
//     赋值校验，失败不留半改状态）。
//
// idInMsg 只控制错误文案是否带「任务 <id> 」前缀（判定规则完全一致，与
// validateDurationUnit 同一范式）：
//   - true  = 「任务 X 工期为负」（Validate 与 upsert_task 原文，agent 回执口径）；
//   - false = 「工期为负」（patch 通道历史文案，被 frontend/src/schedule/
//     ops_golden.fixture.json 的「patch 负工期」用例冻结）。
//
// 这是 ops 两条对话通道之间仅存的文案差异，已登记为余量。
func validateDuration(t Task, idInMsg bool) error {
	if t.Duration >= 0 {
		return nil
	}
	if idInMsg {
		return fmt.Errorf("任务 %s 工期为负", t.ID)
	}
	return fmt.Errorf("工期为负")
}

// validateDurationUnit 工期单位规则的**唯一实现**（v4.150 双工期刀1 + v4.151 刀2；
// 批次十二 IN3-01 收敛）：非空须 wd|cd；cd 仅限叶任务非里程碑（里程碑 effDur=0
// 口径不动，分组行汇总唯一口径为子孙求和）；cd 工期数值上限 3650（与 calendar
// 扫描上限同源防呆）。
//
// 三条调用路径共用本函数，保证「对话写入」与「文件保存」对同一计划给出同一
// 合法性结论：
//   - Validate：文件装载/保存（fail-closed 闸）；
//   - ops.applyOne / upsert_task：对话路径整任务写入；
//   - ops.applyOne / patch_task：对话路径部分更新（先投射「生效态」再校验，
//     避免「先改单位后改层级」的组合绕过 cd 约束）。
//
// idInMsg 只控制错误文案是否带「任务 <id>」前缀（判定规则完全一致）：
// true = 「任务 X 工期单位非法…」（Validate 与 upsert 原文，agent 回执口径）；
// false = 不带前缀（patch 通道历史文案，被 frontend/src/schedule/ops_golden.fixture.json
// 的 Go/TS 对拍冻结，本线足迹不含 frontend 故保持原样）。这是本次收敛后仅存的
// 文案差异，已登记为余量。
func validateDurationUnit(t Task, idInMsg bool) error {
	switch t.DurationUnit {
	case "", UnitWd, UnitCd:
	default:
		if idInMsg {
			return fmt.Errorf("任务 %s 工期单位非法（wd|cd）：%s", t.ID, t.DurationUnit)
		}
		return fmt.Errorf("工期单位非法（wd|cd）：%s", t.DurationUnit)
	}
	if t.DurationUnit == UnitCd {
		if t.Level == 0 {
			return fmt.Errorf("分组行 %s 禁止日历天（cd）工期（汇总唯一口径为子孙求和）", t.ID)
		}
		if t.IsMilestone {
			return fmt.Errorf("里程碑 %s 禁止日历天（cd）工期", t.ID)
		}
		if t.Duration > 3650 {
			if idInMsg {
				return fmt.Errorf("任务 %s 日历天工期超上限（3650）：%d", t.ID, t.Duration)
			}
			return fmt.Errorf("日历天工期超上限（3650）：%d", t.Duration)
		}
	}
	return nil
}

// Analyze CPM 分析（含关键链与近关键清单）——schedule_analyze 与 apply
// 回执共用的叙事数据。
func (p Project) Analyze() (CpmResult, Analysis) {
	cpm := ComputeCpmPlanCal(p.Tasks, p.Links, PlanFinish(&p), p.Calendar, p.StartDate)
	a := Analysis{Cpm: cpm}
	if !cpm.OK {
		return cpm, a
	}
	for i := range p.Tasks {
		t := p.Tasks[i]
		row := cpm.Rows[t.ID]
		if t.Level != 0 {
			a.LeafCount++
		}
		if t.Level != 0 && t.Mode != ModeManual {
			if row.Critical {
				a.Critical = append(a.Critical, t.Name)
			} else if row.TF <= 2 {
				a.NearCritical = append(a.NearCritical, NearCriticalTask{Name: t.Name, TF: row.TF})
			}
		}
		if t.IsMilestone {
			a.Milestones = append(a.Milestones, MilestoneInfo{Name: t.Name, Workday: row.ES})
		}
		// 日历天任务清单（v4.151 双工期刀2）：自然日数/等效工作日跨度/锚点日期。
		if t.DurationUnit == UnitCd && t.Level != 0 {
			a.CdTasks = append(a.CdTasks, CdTask{
				ID: t.ID, Name: t.Name, Duration: t.Duration, Span: row.EF - row.ES,
				Anchor: ISOOf(WdToDate(p.StartDate, row.ES, p.Calendar)),
			})
		}
	}
	return cpm, a
}
