// notes.go — xlsx 编辑落盘后的如实备注（V4 gaea_xlsx_edit.go xlsxAfterEditNotes
// 同款单一口径，W3 AP6-01 收敛；2026-12-12 随 officetools 移植）。
//
// 重算三分支：成功报公式错误 / 环境缺失报跳过 / 其余失败报「缓存值没刷新」——
// 真失败静默会让回执照常报成功，用户打开是满表空值（2026-11-27 AI 反馈 #7）。
// 另有缓存值完整性守卫（excelize 写盘丢缓存值，重算没做成时公式格就是空的）。
package officetools

import (
	"errors"
	"fmt"

	"gaea-sidecar/internal/xlsxedit"
)

// xlsxAfterEditNotes 编辑落盘后的如实备注。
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
