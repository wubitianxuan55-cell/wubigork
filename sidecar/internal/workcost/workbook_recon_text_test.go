package workcost

// workbook_recon_text_test.go — coef_family 回执走简短格式（2026-12-26 审计
// p10 #15）：系数不是金额，此前落入金额链口径把系数输出成「表内 1.00 / 应为
// 100.00（差 +99.00）」，Detail 里又重复一遍期望/实际系数——同一行两种口径，
// 易被读成金额。

import (
	"strings"
	"testing"
)

func TestCoefFamilyTextShortFormat(t *testing.T) {
	is := ReconIssue{Kind: "coef_family", Code: "Q01", Row: 4, Shown: 1, Expect: 100,
		Detail: "定额 DT01「地砖」单位 100m²，清单单位 m² → 期望系数 0.01，实际 1（偏离 100 倍）"}
	line := is.Text()
	if strings.Contains(line, "表内") || strings.Contains(line, "应为") || strings.Contains(line, "差 +") {
		t.Fatalf("coef_family 不应走金额链口径（系数会被读成金额）: %s", line)
	}
	if !strings.Contains(line, "期望系数 0.01") {
		t.Fatalf("简短口径应带 Detail（期望/实际系数在 Detail 里）: %s", line)
	}
}

func TestCoefFamilyReceiptTextViaRecon(t *testing.T) {
	// 端到端：WorkbookRecon 产出的 coef_family 经 Text() 也不得出现金额链字样。
	for _, is := range WorkbookRecon(factorBundle("m²", "100m²", 1)) {
		if is.Kind == "coef_family" && strings.Contains(is.Text(), "表内") {
			t.Fatalf("coef_family Text() 不应走金额链: %s", is.Text())
		}
	}
}
