// notes.go — xlsx 编辑落盘后的如实备注（V4 gaea_xlsx_edit.go xlsxAfterEditNotes
// 同款单一口径，W3 AP6-01 收敛；2026-12-12 随 officetools 移植）。
//
// 重算三分支：成功报公式错误 / 环境缺失报跳过 / 其余失败报「缓存值没刷新」——
// 真失败静默会让回执照常报成功，用户打开是满表空值（2026-11-27 AI 反馈 #7）。
// 另有缓存值完整性守卫（重算没做成时公式格可能是空的）。
//
// 2026-12-27（四场工具自测 B1）：xlsx_apply 不再每次隐式跑 LibreOffice 重算
// （1.1 MB 的簿写 20 格要 23 秒，主因就是它；且 xlsx_recalc 另有一道门）。实测
// excelize 写盘不丢公式缓存值（apply 后 noCached=0）——隐式重算保全的只是
// 「依赖被改格的公式刷新」。现在：recalc=true 才走 xlsxAfterEditNotes；默认走
// xlsxNoRecalcNote，按「本次改没改值」如实提示。
package officetools

import (
	"errors"
	"fmt"

	"gaea-sidecar/internal/xlsxedit"
)

// xlsxAfterEditNotes 编辑落盘后的如实备注（重算版：xlsx_apply recalc=true 时）。
func xlsxAfterEditNotes(path string) string {
	note := ""
	if rep, rerr := xlsxedit.Recalc(path); rerr == nil {
		if rep.TotalErrors > 0 {
			note = fmt.Sprintf("；重算发现 %d 处公式错误（%s）", rep.TotalErrors, rep.Status)
		}
	} else if errors.Is(rerr, xlsxedit.ErrRecalcUnavailable) {
		note = "；公式重算跳过（本机缺 LibreOffice 或 Python 环境）"
	} else {
		note = fmt.Sprintf("；公式重算失败（%v）——缓存值没刷新", rerr)
	}
	if h, herr := xlsxedit.Inspect(path); herr == nil && h.NoCachedValue > 0 {
		note += fmt.Sprintf("；⚠ %d 个公式格没有缓存值——交付前必须 xlsx_recalc（否则 Excel/WPS 打开是空值）", h.NoCachedValue)
	}
	return note
}

// xlsxNoRecalcNote 不重算时的如实备注（xlsx_apply 默认口径）：
//   - 本次只改版式（没碰任何值）→ 不提重算（公式缓存值不可能因此过期）；
//   - 改了值且簿里有公式 → 提示依赖公式的缓存值待刷新，指路 xlsx_recalc / recalc:true；
//   - 缓存值完整性守卫照旧（没有缓存值的公式格必须点名）。
//
// 不猜「哪些公式依赖本次改动」——那要依赖图分析；只报「簿里有 N 个公式格」
// 这个确定的事实。
func xlsxNoRecalcNote(path string, ops []xlsxedit.Op) string {
	h, err := xlsxedit.Inspect(path)
	if err != nil {
		return "" // 刚写完的簿读不了：ApplyOps 那头已经出过问题，这里不编
	}
	note := ""
	if xlsxedit.OpsChangeValues(ops) && h.Formulas > 0 {
		note = fmt.Sprintf("；未重算：本次改了内容，簿内 %d 个公式格里依赖它的缓存值要等重算才刷新——读值 / 对账 / 交付前跑 xlsx_recalc（或本次带 recalc:true）", h.Formulas)
	}
	if h.NoCachedValue > 0 {
		note += fmt.Sprintf("；⚠ %d 个公式格没有缓存值——交付前必须 xlsx_recalc（否则 Excel/WPS 打开是空值）", h.NoCachedValue)
	}
	return note
}
