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
		var before workcost.Quota
		if err := json.Unmarshal(rec.Before, &before); err != nil {
			return "", err
		}
		if _, _, err := s.SaveQuotaWithRevision(before, nil, "rollback"); err != nil {
			return "", err
		}
		return t.rollbackReceipt(rec, fmt.Sprintf("定额 %s 已恢复（含全部含量行；引用需按 save_items 补挂）", before.Code))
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
		var before struct {
			ProjectID                int64            `json:"project_id"`
			Rates                    workcost.RateSet `json:"rates"`
			ProfitIncludesRegulatory bool             `json:"profit_includes_regulatory"`
			ControlPrice             float64          `json:"control_price"`
		}
		if err := json.Unmarshal(rec.Before, &before); err != nil {
			return "", err
		}
		if err := s.UpdateBillProjectRates(before.ProjectID, before.Rates, before.ProfitIncludesRegulatory, before.ControlPrice); err != nil {
			return "", err
		}
		return t.rollbackReceipt(rec, fmt.Sprintf("项目 #%d 费率已回放为 管=%g 规=%g 利=%g 税=%g",
			before.ProjectID, before.Rates.ManagementRate, before.Rates.RegulatoryRate, before.Rates.ProfitRate, before.Rates.TaxRate))
	case "save_items":
		var before struct {
			ProjectID int64 `json:"project_id"`
			Rows      []struct {
				Code  string                   `json:"code"`
				Item  *workcost.BillItem       `json:"item,omitempty"`
				Links []workcost.BillQuotaLink `json:"links,omitempty"`
			} `json:"rows"`
		}
		if err := json.Unmarshal(rec.Before, &before); err != nil {
			return "", err
		}
		restored, removed := 0, 0
		for _, row := range before.Rows {
			if row.Item == nil {
				// 该行当时是新行 → 删除
				if got, gerr := s.FindBillItem(before.ProjectID, row.Code); gerr == nil && got != nil {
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
			ins := make([]workcost.BillQuotaLinkInput, 0, len(row.Links))
			for _, l := range row.Links {
				ins = append(ins, workcost.BillQuotaLinkInput{QuotaCode: l.QuotaCode, Quantity: l.Quantity})
			}
			if _, err := s.SaveBillItemLinks(saved.ID, ins); err != nil {
				return "", err
			}
			restored++
		}
		return t.rollbackReceipt(rec, fmt.Sprintf("项目 #%d 清单已回放：恢复既有行 %d、删除当次新建行 %d", before.ProjectID, restored, removed))
	default:
		return "", fmt.Errorf("动作 %q 暂不支持回滚（可回滚：save_quota/delete_quota/save_resource/delete_resource/set_price/create_project/update_rates/save_items）", rec.Action)
	}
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
		if cur, err := s.GetQuota(code); err == nil && evidence.Hash(cur) != rec.AfterHash {
			return fmt.Sprintf("定额 %s 当前内容与记录时（%s）不同", code, rec.ID)
		}
	case "save_resource", "set_price":
		code := strings.TrimPrefix(rec.Target, "resource:")
		if cur, err := s.GetResourceByCode(code); err == nil && evidence.Hash(cur) != rec.AfterHash {
			return fmt.Sprintf("工料机 %s 当前内容与记录时（%s）不同", code, rec.ID)
		}
	case "update_rates":
		pid := projectIDFromTarget(rec.Target)
		if cur := findBillProject(s, pid); cur != nil && evidence.Hash(cur) != rec.AfterHash {
			return fmt.Sprintf("项目 #%d 当前封面与记录时（%s）不同", pid, rec.ID)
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
	return fmt.Sprintf("✅ 已回滚 %s：%s。\n（本次回滚已留证据卡 %s——回滚本身可再撤销：对它再做 rollback 即还原）", origID, what, undoID), nil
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
