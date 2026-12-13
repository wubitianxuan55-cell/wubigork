// rollback.go — cost_library action=rollback：按证据卡回滚（M2.6 精简版）。
//
// 用法：{"action":"rollback"} 列出可回滚记录（新→旧，前 20 张）；
// {"action":"rollback","record_id":"ev-…","confirm":true} 执行回滚。
// 守卫（V4 审计 P0-3 修复口径）：当前状态 hash ≠ 记录时 after hash → 拒
// （「已被手工修改」，绝不覆盖用户编辑）；回滚自身再落一张 Tool=rollback 卡。
package costlib

import (
	"encoding/json"
	"fmt"
	"os"
	"sort"
	"strings"

	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/workcost"
)

// rollbackList 列出可回滚记录。
func (t LibraryTool) rollbackList() (string, error) {
	recs, err := t.rec.LoadRecords()
	if err != nil {
		return "", err
	}
	var out strings.Builder
	out.WriteString("**可回滚记录**（新→旧，带 before 快照的写入卡）：\n")
	n := 0
	for _, r := range recs {
		if !evidence.Rollbackable(r) {
			continue
		}
		fmt.Fprintf(&out, "- `%s` %s %s %s（%s）\n", r.ID, r.At, r.Tool, r.Action, r.Target)
		n++
		if n >= 20 {
			out.WriteString("- …（更早的看 journal 文件）\n")
			break
		}
	}
	if n == 0 {
		out.WriteString("（暂无——写动作落卡后这里才有记录）\n")
	}
	out.WriteString("\n回滚：{\"action\":\"rollback\",\"record_id\":\"ev-…\",\"confirm\":true}——当前状态与记录时不一致会被拒（防覆盖手工修改）。")
	return out.String(), nil
}

// rollbackExecute 执行回滚。
func (t LibraryTool) rollbackExecute(s *workcost.Store, p costLibraryArgs) (string, error) {
	id := strings.TrimSpace(p.RecordID)
	if id == "" {
		return "", fmt.Errorf("rollback 需要 record_id（不带 record_id 的 rollback 列出可回滚记录）")
	}
	recs, err := t.rec.LoadRecords()
	if err != nil {
		return "", err
	}
	var rec *evidence.Record
	for i := range recs {
		if recs[i].ID == id {
			rec = &recs[i]
			break
		}
	}
	if rec == nil {
		return "", fmt.Errorf("证据卡 %s 不存在（rollback 不带 record_id 可列出）", id)
	}
	if !evidence.Rollbackable(*rec) {
		return "", fmt.Errorf("证据卡 %s 不可回滚（无 before 快照，或已是回滚卡）", id)
	}
	if msg := t.rollbackGuard(s, rec); msg != "" {
		return "", fmt.Errorf("拒绝回滚：%s。数据已变化时不回放旧快照——先核对现状，确要回退请先看当前数据再手工处理", msg)
	}
	switch rec.Action {
	case "save_quota":
		var before *workcost.Quota
		_ = json.Unmarshal(rec.Before, &before)
		code := strings.TrimPrefix(rec.Target, "quota:")
		if before == nil {
			if err := s.DeleteQuota(code); err != nil {
				return "", err
			}
			return t.rollbackReceipt(rec, "新建定额已删除（"+code+"）")
		}
		if _, _, err := s.SaveQuotaWithRevision(*before, nil, "rollback"); err != nil {
			return "", err
		}
		return t.rollbackReceipt(rec, fmt.Sprintf("定额 %s 已回放到记录前状态（含量整组替换）", code))
	case "delete_quota":
		st := decodeQuotaState(rec.Before)
		if st.Quota == nil {
			return "", fmt.Errorf("证据卡 %s 的 before 快照不是定额状态，无法恢复", rec.ID)
		}
		if _, _, err := s.SaveQuotaWithRevision(*st.Quota, nil, "rollback"); err != nil {
			return "", err
		}
		// 强删时被解除的挂接按卡上的引用清单补回（普通删除的卡没有引用清单）。
		reattached, missing := 0, 0
		for _, ref := range st.Usage {
			if reattachQuota(s, ref.ID, st.Quota.Code, ref.Quantity) {
				reattached++
			} else {
				missing++
			}
		}
		note := fmt.Sprintf("定额 %s 已恢复（含全部含量行）", st.Quota.Code)
		switch {
		case len(st.Usage) == 0:
			note += "；引用需按 save_items 补挂"
		case missing > 0:
			note += fmt.Sprintf("；原引用它的 %d 条清单项补挂 %d 条、%d 条清单项已不在未补挂", len(st.Usage), reattached, missing)
		default:
			note += fmt.Sprintf("；原引用它的 %d 条清单项已全部补挂", reattached)
		}
		return t.rollbackReceipt(rec, note)
	case "save_resource":
		var before *workcost.Resource
		_ = json.Unmarshal(rec.Before, &before)
		if before == nil {
			var after workcost.Resource
			_ = json.Unmarshal(rec.After, &after)
			if after.ID <= 0 {
				return "", fmt.Errorf("回滚缺定位信息（after 无 id）")
			}
			if err := s.DeleteResource(after.ID, true); err != nil {
				return "", err
			}
			return t.rollbackReceipt(rec, fmt.Sprintf("新建工料机已删除（#%d）", after.ID))
		}
		if _, err := s.SaveResource(*before); err != nil {
			return "", err
		}
		return t.rollbackReceipt(rec, fmt.Sprintf("工料机 %s 已回放到记录前状态", before.Code))
	case "delete_resource":
		var before workcost.Resource
		if err := json.Unmarshal(rec.Before, &before); err != nil {
			return "", err
		}
		if _, err := s.SaveResource(before); err != nil {
			return "", err
		}
		return t.rollbackReceipt(rec, fmt.Sprintf("工料机 %s「%s」已恢复", before.Code, before.Title))
	case "set_price":
		var before workcost.Resource
		if err := json.Unmarshal(rec.Before, &before); err != nil {
			return "", err
		}
		if _, err := s.SaveResource(before); err != nil {
			return "", err
		}
		return t.rollbackReceipt(rec, fmt.Sprintf("工料机 %s 现行价已回放为 %s（调价历史里的记录保留——价格事实不抹）", before.Code, clMoney(before.CurrentPrice)))
	case "create_project":
		var before *workcost.BillProject
		_ = json.Unmarshal(rec.Before, &before)
		pid := projectIDFromTarget(rec.Target)
		if before == nil {
			// 新建项目的卡：回滚=删项目。项目下已经有清单行就不删——回滚一张
			// 「建项目」卡不该连带删掉后来录入的全部清单（删除不可恢复）。
			if items, ierr := s.BillItems(pid); ierr == nil && len(items) > 0 {
				return "", fmt.Errorf("项目 #%d 下已有 %d 条清单行：回滚「建项目」会连同删除，拒绝。项目确实不要了请走 delete_project（会先演练、确认后执行）", pid, len(items))
			}
			if _, err := s.DeleteBillProject(pid); err != nil {
				return "", err
			}
			return t.rollbackReceipt(rec, fmt.Sprintf("新建项目 #%d 已删除（封面+清单+独占定额；共享定额与资源保留）", pid))
		}
		if err := s.UpdateBillProjectRates(pid, workcost.RateSet{
			ManagementRate: before.ManagementRate, RegulatoryRate: before.RegulatoryRate,
			ProfitRate: before.ProfitRate, TaxRate: before.TaxRate,
		}, before.ProfitIncludesRegulatory, before.ControlPrice); err != nil {
			return "", err
		}
		if err := s.UpdateBillProjectProfile(pid, before.Specialty, before.Region, before.PricePeriod); err != nil {
			return "", err
		}
		return t.rollbackReceipt(rec, fmt.Sprintf("项目 #%d 封面口径与费率已回放（清单行不在本卡范围，用 save_items 记录逐批回滚）", pid))
	case "update_rates":
		// 卡有两种形状：面板卡=项目封面 JSON；早期会话卡=扁平 map（project_id/
		// rates/…）。两种都认——此前按扁平形状解面板卡，解出全零、回滚成空操作
		// 却回「已回滚 项目 #0」。
		before, ok := ratesOfCard(rec.Before)
		if !ok {
			return "", fmt.Errorf("证据卡 %s 的费率快照无法解析", rec.ID)
		}
		pid := projectIDFromTarget(rec.Target)
		if err := s.UpdateBillProjectRates(pid, workcost.RateSet{
			ManagementRate: before.Management, RegulatoryRate: before.Regulatory,
			ProfitRate: before.Profit, TaxRate: before.Tax,
		}, before.ProfitIncludesRegulatory, before.ControlPrice); err != nil {
			return "", err
		}
		return t.rollbackReceipt(rec, fmt.Sprintf("项目 #%d 费率已回放为 管=%g 规=%g 利=%g 税=%g",
			pid, before.Management, before.Regulatory, before.Profit, before.Tax))
	case "save_items":
		var before struct {
			ProjectID int64 `json:"project_id"`
			Rows      []struct {
				Code  string                   `json:"code"`
				Item  *workcost.BillItem       `json:"item,omitempty"`
				Links []workcost.BillQuotaLink `json:"links,omitempty"`
			} `json:"rows"`
		}
		var after struct {
			Rows []workcost.BillItem `json:"rows"`
		}
		if err := json.Unmarshal(rec.Before, &before); err != nil {
			return "", err
		}
		_ = json.Unmarshal(rec.After, &after)
		restored, removed := 0, 0
		for i, row := range before.Rows {
			if row.Item == nil {
				// 该行当时是新行 → 删除。自动编号行（提交时 code 为空）的实际
				// 编码在 after 同位——按它找，否则这类行永远删不掉、回执却说删了。
				code := row.Code
				if code == "" && i < len(after.Rows) {
					code = after.Rows[i].Code
				}
				if got, gerr := s.FindBillItem(before.ProjectID, code); gerr == nil && got != nil {
					if err := s.DeleteBillItem(got.ID); err != nil {
						return "", err
					}
					removed++
				}
				continue
			}
			saved, err := s.SaveBillItem(*row.Item)
			if err != nil {
				return "", err
			}
			if _, err := s.SaveBillItemLinks(saved.ID, linkInputs(row.Links)); err != nil {
				return "", err
			}
			restored++
		}
		return t.rollbackReceipt(rec, fmt.Sprintf("项目 #%d 清单已回放：恢复既有行 %d、删除当次新建行 %d", before.ProjectID, restored, removed))
	case "save_bill":
		// 面板清单行写入卡：before 为空=当次新建 → 删除；否则整行（含定额挂接）回放。
		var before *BillState
		_ = json.Unmarshal(rec.Before, &before)
		if before == nil || before.Item == nil {
			var after BillState
			_ = json.Unmarshal(rec.After, &after)
			if after.Item == nil || after.Item.ID <= 0 {
				return "", fmt.Errorf("证据卡 %s 缺清单行定位信息，无法回滚", rec.ID)
			}
			if err := s.DeleteBillItem(after.Item.ID); err != nil {
				return "", err
			}
			return t.rollbackReceipt(rec, fmt.Sprintf("新建清单行 %s 已删除", after.Item.Code))
		}
		saved, err := restoreBillRow(s, before)
		if err != nil {
			return "", err
		}
		return t.rollbackReceipt(rec, fmt.Sprintf("清单行 %s 已回放到记录前状态（含 %d 条定额挂接）", saved.Code, len(before.Links)))
	case "delete_bill":
		var before BillState
		if err := json.Unmarshal(rec.Before, &before); err != nil || before.Item == nil {
			return "", fmt.Errorf("证据卡 %s 的 before 快照不是清单行状态，无法恢复", rec.ID)
		}
		if got, gerr := s.FindBillItem(before.Item.ProjectID, before.Item.Code); gerr == nil && got != nil {
			return "", fmt.Errorf("项目 #%d 已有同编码清单行 %s——恢复会覆盖它，拒绝；先核对现状", before.Item.ProjectID, before.Item.Code)
		}
		saved, err := restoreBillRow(s, &before)
		if err != nil {
			return "", err
		}
		return t.rollbackReceipt(rec, fmt.Sprintf("清单行 %s「%s」已恢复（含 %d 条定额挂接）", saved.Code, saved.Title, len(before.Links)))
	case "apply", "recalc":
		// 文件类工具（xlsx_apply / xlsx_recalc）：基线是整文件原始字节，盖回即还原。
		return t.rollbackFile(rec)
	default:
		return "", fmt.Errorf("动作 %q 暂不支持回滚（可回滚：save_quota/delete_quota/save_resource/delete_resource/set_price/create_project/update_rates/save_items/save_bill/delete_bill/apply/recalc）", rec.Action)
	}
}

// rollbackFile 文件类证据卡回滚：当前文件哈希 = 卡上记录的改后哈希才盖回
// （记录之后又被改过就拒绝，不覆盖）；基线先写临时文件再换名，写坏不伤原文件。
func (t LibraryTool) rollbackFile(rec *evidence.Record) (string, error) {
	var after struct {
		Path     string `json:"path"`
		FileHash string `json:"fileHash"`
	}
	if err := json.Unmarshal(rec.After, &after); err != nil || after.Path == "" || after.FileHash == "" {
		return "", fmt.Errorf("证据卡 %s 缺文件定位信息，无法回滚", rec.ID)
	}
	baseline, err := os.ReadFile(rec.BaselineFile)
	if err != nil {
		return "", fmt.Errorf("读基线快照失败（%s）: %w", rec.BaselineFile, err)
	}
	cur := evidence.FileHash(after.Path)
	if cur == "" {
		return "", fmt.Errorf("文件已不在，无法回滚：%s", after.Path)
	}
	if cur != after.FileHash {
		return "", fmt.Errorf("文件在记录之后又被改过，拒绝覆盖——先核对现状：%s", after.Path)
	}
	tmp := after.Path + ".rollback-tmp"
	if err := os.WriteFile(tmp, baseline, 0o644); err != nil {
		return "", fmt.Errorf("写回滚临时文件失败: %w", err)
	}
	if err := os.Rename(tmp, after.Path); err != nil {
		_ = os.Remove(tmp)
		return "", fmt.Errorf("盖回原文件失败（文件被占用？先关掉 Excel/WPS 再试）: %w", err)
	}
	return t.rollbackReceipt(rec, fmt.Sprintf("文件已恢复到本次操作之前（基线 %s）", rec.BaselineFile))
}

// BillState 清单行 + 其定额挂接的整体状态（面板清单行写入/删除卡的载荷）。
type BillState struct {
	Item  *workcost.BillItem       `json:"item"`
	Links []workcost.BillQuotaLink `json:"links,omitempty"`
}

// CaptureBillState 取清单行当前状态（行不存在回 nil）。存卡与守卫都走这里：
// 同一读口出的快照哈希才可比。
func CaptureBillState(s *workcost.Store, projectID, id int64) *BillState {
	if projectID <= 0 || id <= 0 {
		return nil
	}
	items, err := s.BillItems(projectID)
	if err != nil {
		return nil
	}
	for i := range items {
		if items[i].ID != id {
			continue
		}
		st := &BillState{Item: &items[i]}
		if links, lerr := s.BillQuotaLinks(id); lerr == nil {
			st.Links = links
		}
		return st
	}
	return nil
}

func linkInputs(links []workcost.BillQuotaLink) []workcost.BillQuotaLinkInput {
	ins := make([]workcost.BillQuotaLinkInput, 0, len(links))
	for _, l := range links {
		ins = append(ins, workcost.BillQuotaLinkInput{QuotaCode: l.QuotaCode, Quantity: l.Quantity})
	}
	return ins
}

// sameLinks 两组挂接的定额码与工程量是否逐项相同（顺序敏感）。
func sameLinks(a, b []workcost.BillQuotaLink) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i].QuotaCode != b[i].QuotaCode || a[i].Quantity != b[i].Quantity {
			return false
		}
	}
	return true
}

// restoreBillRow 按快照恢复一条清单行（同项目同编码已存在则原地更新）及其挂接。
func restoreBillRow(s *workcost.Store, st *BillState) (workcost.BillItem, error) {
	saved, err := s.SaveBillItem(*st.Item)
	if err != nil {
		return saved, err
	}
	if len(st.Links) > 0 {
		if _, err := s.SaveBillItemLinks(saved.ID, linkInputs(st.Links)); err != nil {
			return saved, fmt.Errorf("清单行已恢复，但定额挂接没写回: %w", err)
		}
	}
	return saved, nil
}

// QuotaState 定额 + 引用它的清单项（面板「强制删除并解除挂接」卡的载荷）。
type QuotaState struct {
	Quota *workcost.Quota     `json:"quota"`
	Usage []workcost.UsageRef `json:"usage,omitempty"`
}

// decodeQuotaState 认两种 before 形状：{quota, usage} 包装（强删卡）与裸定额 JSON。
func decodeQuotaState(raw json.RawMessage) QuotaState {
	var st QuotaState
	if json.Unmarshal(raw, &st) == nil && st.Quota != nil && st.Quota.Code != "" {
		return st
	}
	var plain workcost.Quota
	if json.Unmarshal(raw, &plain) == nil && plain.Code != "" {
		st = QuotaState{Quota: &plain}
	}
	return st
}

// reattachQuota 把定额补挂回一条清单项（追加在现有挂接之后，主定额不动）。
// 清单项已不在或定额写不回时回 false。
func reattachQuota(s *workcost.Store, billItemID int64, code string, quantity float64) bool {
	links, err := s.BillQuotaLinks(billItemID)
	if err != nil {
		return false
	}
	ins := linkInputs(links)
	for _, l := range links {
		if l.QuotaCode == code {
			return true // 还挂着
		}
	}
	ins = append(ins, workcost.BillQuotaLinkInput{QuotaCode: code, Quantity: quantity})
	_, err = s.SaveBillItemLinks(billItemID, ins)
	return err == nil
}

// ratesKey 费率卡的比对键：只含卡会覆盖的字段。
type ratesKey struct {
	Management, Regulatory, Profit, Tax float64
	ProfitIncludesRegulatory            bool
	ControlPrice                        float64
}

func ratesOfProject(p *workcost.BillProject) ratesKey {
	return ratesKey{p.ManagementRate, p.RegulatoryRate, p.ProfitRate, p.TaxRate, p.ProfitIncludesRegulatory, p.ControlPrice}
}

// ratesOfCard 从费率卡的快照取比对键：面板卡是项目封面 JSON，早期会话卡是扁平
// map（project_id/rates/…）——两种形状都认。
func ratesOfCard(raw json.RawMessage) (ratesKey, bool) {
	var doc struct {
		workcost.BillProject
		ProjectID     int64            `json:"project_id"`
		Rates         workcost.RateSet `json:"rates"`
		ProfitInclFla bool             `json:"profit_includes_regulatory"`
	}
	if err := json.Unmarshal(raw, &doc); err != nil {
		return ratesKey{}, false
	}
	if doc.ProjectID > 0 {
		return ratesKey{doc.Rates.ManagementRate, doc.Rates.RegulatoryRate, doc.Rates.ProfitRate, doc.Rates.TaxRate, doc.ProfitInclFla, doc.ControlPrice}, true
	}
	return ratesOfProject(&doc.BillProject), true
}

// billRowKey 清单行里用户可编辑的落库字段（save_items 守卫比对用）。只比这些：
// id / 库内码 / 读时聚合的挂接清单 / 提交时未带的 sort 与专业不进比对，
// 免得无关差异造成假拒绝。
type billRowKey struct {
	Title, Unit, Division, QuantityExpr, QuotaCode, Feature string
	Quantity, PriceOverride, ListPrice                      float64
}

func billRowKeyOf(it *workcost.BillItem) billRowKey {
	return billRowKey{it.Title, it.Unit, it.Division, it.QuantityExpr, it.QuotaCode, it.Feature, it.Quantity, it.PriceOverride, it.ListPrice}
}

// saveItemsGuard save_items 守卫：卡上每一行的当前内容必须仍等于记录时的内容，
// 否则回放快照会覆盖用户后来的修改。行已不在则无从覆盖，放行。
func saveItemsGuard(s *workcost.Store, rec *evidence.Record) string {
	var before struct {
		ProjectID int64 `json:"project_id"`
		Rows      []struct {
			Code string             `json:"code"`
			Item *workcost.BillItem `json:"item"`
		} `json:"rows"`
	}
	var after struct {
		Rows []workcost.BillItem `json:"rows"`
	}
	if json.Unmarshal(rec.Before, &before) != nil || json.Unmarshal(rec.After, &after) != nil {
		return ""
	}
	for i, row := range before.Rows {
		if i >= len(after.Rows) {
			break
		}
		code := row.Code
		if code == "" {
			code = after.Rows[i].Code
		}
		cur, err := s.FindBillItem(before.ProjectID, code)
		if err != nil || cur == nil {
			continue
		}
		if billRowKeyOf(cur) != billRowKeyOf(&after.Rows[i]) {
			return fmt.Sprintf("项目 #%d 清单行 %s 在记录之后又改过（%s）", before.ProjectID, code, rec.ID)
		}
	}
	return ""
}

// rollbackGuard 回滚守卫：能重算 after 的动作逐一比对当前状态 hash；删/建类
// （无 after 形态）放行。返回空=放行；非空=拒绝原因。
func (t LibraryTool) rollbackGuard(s *workcost.Store, rec *evidence.Record) string {
	if rec.AfterHash == "" || len(rec.After) == 0 {
		return ""
	}
	switch rec.Action {
	case "save_quota":
		code := strings.TrimPrefix(rec.Target, "quota:")
		if string(rec.Before) == "null" {
			// 新建定额的卡：回滚=删除。已被清单引用就不删——删了会留下悬空挂接。
			if usage, uerr := s.QuotaUsage(code); uerr == nil && len(usage) > 0 {
				return fmt.Sprintf("定额 %s 已被 %d 条清单项引用：回滚这张卡等于删掉它、会留下悬空挂接——先把这些清单行改挂，或先回滚它们的写入卡", code, len(usage))
			}
			return ""
		}
		// 只比内容：UsageCount 是读时聚合的引用数，别的项目套用这条定额也会变，
		// 进哈希会把没改过的定额误判成「被改过」。
		if cur, err := s.GetQuota(code); err == nil && evidence.Hash(QuotaContent(cur)) != rec.AfterHash {
			return fmt.Sprintf("定额 %s 当前内容与记录时（%s）不同", code, rec.ID)
		}
	case "save_resource", "set_price":
		code := strings.TrimPrefix(rec.Target, "resource:")
		if cur, err := s.GetResourceByCode(code); err == nil && evidence.Hash(cur) != rec.AfterHash {
			return fmt.Sprintf("工料机 %s 当前内容与记录时（%s）不同", code, rec.ID)
		}
	case "update_rates":
		// 只比费率字段：项目封面的 ItemCount / UpdatedAt 会随后续录入变化，
		// 整个封面进哈希会让「存费率后又加了清单行」的卡永远回滚不了。
		pid := projectIDFromTarget(rec.Target)
		cur := findBillProject(s, pid)
		if cur == nil {
			return ""
		}
		after, ok := ratesOfCard(rec.After)
		if !ok {
			return ""
		}
		if ratesOfProject(cur) != after {
			return fmt.Sprintf("项目 #%d 的费率在记录之后又改过（%s）", pid, rec.ID)
		}
	case "save_items":
		return saveItemsGuard(s, rec)
	case "save_bill":
		var after BillState
		if json.Unmarshal(rec.After, &after) != nil || after.Item == nil {
			return ""
		}
		cur := CaptureBillState(s, after.Item.ProjectID, after.Item.ID)
		if cur == nil {
			return "" // 行已不在（多半被单独删除）：回放=把它按记录前状态恢复
		}
		// 只比内容字段与挂接，不比整行哈希：库内码（gcode / stdCode）每次保存
		// 都会重新分配，进哈希会把「没改过」误判成「改过」。
		if billRowKeyOf(cur.Item) != billRowKeyOf(after.Item) || !sameLinks(cur.Links, after.Links) {
			return fmt.Sprintf("清单行 %s 在记录之后又改过（%s）", after.Item.Code, rec.ID)
		}
	case "create_project":
		if before := rec.Before; len(before) > 0 {
			var bp workcost.BillProject
			if json.Unmarshal(before, &bp) == nil && bp.Name != "" {
				return "" // 封面回放幂等，且名称可能被改——不卡
			}
		}
	}
	return ""
}

func (t LibraryTool) rollbackReceipt(rec *evidence.Record, what string) (string, error) {
	origID := rec.ID
	undoRec := evidence.Record{Tool: "cost_library", Action: "rollback", Target: rec.Target, Actor: "rollback",
		Note: "回滚 " + origID + "：" + what, Before: rec.After, After: rec.Before}
	undoID, _ := t.rec.Write(undoRec)
	return fmt.Sprintf("✅ 已回滚 %s：%s。\n（本次回滚已留痕，证据卡 %s；回滚卡只做留痕、不能再对它回滚——需要恢复请重新执行原操作）", origID, what, undoID), nil
}

// QuotaContent 定额的内容面（引用数 UsageCount 清零）：存卡与守卫都用它算哈希。
func QuotaContent(q *workcost.Quota) workcost.Quota {
	out := *q
	out.UsageCount = 0
	return out
}

func projectIDFromTarget(target string) int64 {
	s := strings.TrimPrefix(target, "project:#")
	var id int64
	for _, ch := range s {
		if ch < '0' || ch > '9' {
			break
		}
		id = id*10 + int64(ch-'0')
	}
	return id
}

// sortRecsByID 按 id 倒序（新→旧）。
func sortRecsByID(recs []evidence.Record) {
	sort.Slice(recs, func(i, j int) bool { return recs[i].ID > recs[j].ID })
}
