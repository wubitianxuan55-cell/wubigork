package costlib

// pricered.go — import_project 演练的「缺价红牌」与演练回执全量落盘（V5 修订
// 2026-12-23 丰宁 2632 实测反馈 A3/B1）。
//
// A3 的实态：0 价此前混在「工作簿内对账不平」的 12 条截断里，与真金额链断裂
// 不可分——丰宁实测 27 处里 26 处是 0 价资源、1 处是暂列行，模型只能另写脚本
// 重组金额链才看清。现在 0 价独立红牌段（带消耗量与受影响清单合价，按影响排
// 序），对账不平段只留真断裂。
//
// B1 的实态：演练回执是纯文本、逐段 12 条截断、无结构化落盘。现在
// export_receipt=true 把全量清单写 .gaea/work/receipts/import-dryrun-<时间戳>.json
//（同秒连发递增后缀不覆盖，2026-12-26 审计 A14），终端只给计数与样例。

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"gaea-sidecar/internal/workcost"
)

// PriceRed 一条缺价红牌：价格表有编码没单价（综合单价按 0 计，金额=下限）。
type PriceRed struct {
	Code        string  `json:"code"`
	Title       string  `json:"title"`
	Unit        string  `json:"unit"`
	Consumption float64 `json:"consumption"` // 本簿消耗量合计（明细行含量；0=价格行没被引用）
	Items       int     `json:"items"`       // 涉及清单行数
	Affected    float64 `json:"affected"`    // 受影响清单行合价合计（工作簿缓存值；未重算=0）
}

// clPriceReds 从解析出的 bundle 造缺价红牌榜：按受影响清单合价降序，其次消耗量。
// 数据全来自工作簿缓存值——没重算的簿 Affected 恒 0，此时按消耗量降序兜底。
func clPriceReds(b *workcost.ProjectBundle) []PriceRed {
	reds := map[string]*PriceRed{}
	for _, r := range b.Resources {
		code := strings.TrimSpace(r.Code)
		if code == "" || strings.TrimSpace(r.Title) == "" || r.Price > 0 {
			continue
		}
		if _, dup := reds[code]; !dup {
			reds[code] = &PriceRed{Code: code, Title: strings.TrimSpace(r.Title), Unit: strings.TrimSpace(r.Unit)}
		}
	}
	itemsOf := map[string]map[string]bool{} // 资源码 → 清单码集
	for _, l := range b.Lines {
		red, ok := reds[strings.TrimSpace(l.ResourceCode)]
		if !ok {
			continue
		}
		red.Consumption += l.Quantity
		if itemsOf[red.Code] == nil {
			itemsOf[red.Code] = map[string]bool{}
		}
		itemsOf[red.Code][l.ItemCode] = true
	}
	amountOf := map[string]float64{}
	for i := range b.Items {
		amountOf[b.Items[i].Code] = b.Items[i].BillAmount
	}
	for _, red := range reds {
		red.Items = len(itemsOf[red.Code])
		for code := range itemsOf[red.Code] {
			red.Affected += amountOf[code]
		}
	}
	out := make([]PriceRed, 0, len(reds))
	for _, red := range reds {
		out = append(out, *red)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Affected != out[j].Affected {
			return out[i].Affected > out[j].Affected
		}
		if out[i].Consumption != out[j].Consumption {
			return out[i].Consumption > out[j].Consumption
		}
		return out[i].Code < out[j].Code
	})
	return out
}

// clCountSkips 统计带某原因前缀的跳过行数。
func clCountSkips(skipped []workcost.SkippedRow, reason string) int {
	n := 0
	for _, r := range skipped {
		if strings.HasPrefix(r.Reason, reason) {
			n++
		}
	}
	return n
}

// clDumpDryRunReceipt 演练回执全量落盘（export_receipt=true 时）。路径缺省
// <workRoot>/.gaea/work/receipts/import-dryrun-<时间戳>.json；返回落盘路径，
// 失败返回空串（落盘失败不拦演练，回执里不提）。
func clDumpDryRunReceipt(workRoot, display string, b *workcost.ProjectBundle, rejected []string, billRej []string, recon []workcost.ReconIssue, reds []PriceRed) string {
	if workRoot == "" {
		return ""
	}
	dir := filepath.Join(workRoot, ".gaea", "work", "receipts")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return ""
	}
	payload := map[string]any{
		"file":       display,
		"project":    b.Project,
		"exported_at": time.Now().Format("2006-01-02 15:04:05"),
		"counts": map[string]int{
			"resources":   len(b.Resources),
			"items":       len(b.Items),
			"lines":       len(b.Lines),
			"quota_blocks": len(b.QuotaBlocks),
			"skipped":     len(b.Skipped),
			"warnings":    len(b.Warnings),
			"overflows":   len(b.Overflows),
			"rejected_resources": len(rejected),
			"rejected_bills":     len(billRej),
			"recon":       len(recon),
			"price_reds":  len(reds),
		},
		"warnings":          b.Warnings,
		"skipped":           b.Skipped,
		"overflows":         b.Overflows,
		"rejected_resources": rejected,
		"rejected_bills":    billRej,
		"recon":             recon,
		"price_reds":        reds,
	}
	raw, err := json.MarshalIndent(payload, "", "  ")
	if err != nil {
		return ""
	}
	// 秒级时间戳命名同秒连发会互相覆盖（2026-12-26 审计 A14）——文件已存在
	// 就递增后缀 -2/-3…，旧回执保住。
	path := filepath.Join(dir, fmt.Sprintf("import-dryrun-%s.json", time.Now().Format("20060102-150405")))
	for i := 2; ; i++ {
		if _, err := os.Stat(path); err != nil {
			break // 名字没被占用就用它
		}
		path = filepath.Join(dir, fmt.Sprintf("import-dryrun-%s-%d.json", time.Now().Format("20060102-150405"), i))
	}
	if err := os.WriteFile(path, raw, 0o644); err != nil {
		return ""
	}
	return path
}
