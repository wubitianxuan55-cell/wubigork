package costlib

// cost_measure_assets.go — 计量单位归一表（2026-11-30 用户定调「清单和定额都要以这个
// 标准，它其实就是计量单位的归一标准」）。
//
// 国家标准是领域知识：表随技能走，不进内核。这里只做两件事——把表读出来、给调用方。
//
//   - assets/gbt50854-2024-measure-items.tsv：《房屋建筑与装饰工程工程量计算标准》
//     GB/T 50854-2024 附录 A～R 全部 472 个清单项目（编码 / 附录章节 / 名称 / 计量单位 /
//     项目特征 / 工程量计算规则 / 工作内容），2025-09-01 实施，取代 GB 50854-2013。
//     由公开全文页面的表格按 rowspan 还原；转写时丢了上标的 24 处单位按该行「工程量
//     计算规则」（体积 / 面积 / 长度 / 质量）修正，「钢筋网片」按面积×理论质量定为 t。
//   - assets/cost-measure-supplement.tsv：标准里没有的项目（围挡、板房、临时道路、
//     施工大棚、洗车台、监测检测、土壤修复各道工序、处置），按同一格式写成「库内补充
//     项目」（B 开头），**草案，待用户确认**；依据栏写明参照哪个标准项目或 4.1.4 补充
//     项目规则。末列 parent 是它所拆自的国标措施项目编码——国标附录 R 的措施项目都按
//     「项」，那是招投标口径；**成本测算不按项**（2026-11-30 用户定调），措施项拆成
//     可计量的量（围挡 m²、降水井 口、机械进出场 台次……）。
//
// 用途：清单的名称、计量单位、项目特征按表写；定额的计量单位跟标准项目的分法走
// （浇筑 m³、钢筋 t、模板 m²、面层与地坪 m²、土方 m³）。模型用 cost_library
// action=measure 查表后自己判断沿用哪一条、还是新增；程序不替它判。

import (
	_ "embed"
	"fmt"
	"hash/fnv"
	"strings"
	"sync"
)

//go:embed assets/gbt50854-2024-measure-items.tsv
var measureItemsTSV string

//go:embed assets/cost-measure-supplement.tsv
var measureSupplementTSV string

// MeasureSourceGB / MeasureSourceSupplement 是 MeasureItem.Source 的两个取值。
const (
	MeasureSourceGB         = "GB/T 50854-2024"
	MeasureSourceSupplement = "库内补充项目（草案）"
)

// MeasureItem 一个计量标准项目：标准附录里的一行，或库内补充项目的一行。
type MeasureItem struct {
	Code     string `json:"code"`
	Name     string `json:"name"`
	Unit     string `json:"unit"`
	Features string `json:"features"`
	Rule     string `json:"rule"`
	Work     string `json:"work"`
	Appendix string `json:"appendix"` // 标准项目：附录.节（E.2）；补充项目为空
	Source   string `json:"source"`
	Parent   string `json:"parent"` // 补充项目：所拆自的国标措施项目编码（011601006）；其余为空
}

var (
	measureOnce   sync.Once
	measureStd    []MeasureItem
	measureSup    []MeasureItem
	measureStdErr error
	measureSupErr error
)

// parseMeasureTSV 解析 7 列（标准）或 6 列（补充）的 TSV：第一行表头。
func parseMeasureTSV(text, source string) ([]MeasureItem, error) {
	var out []MeasureItem
	for i, line := range strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n") {
		if strings.TrimSpace(line) == "" {
			continue
		}
		p := strings.Split(line, "\t")
		if i == 0 && p[0] == "code" {
			continue
		}
		switch len(p) {
		case 7:
			out = append(out, MeasureItem{Code: p[0], Appendix: p[1], Name: p[2], Unit: p[3], Features: p[4],
				Rule: p[5], Work: p[6], Source: source})
		case 6:
			out = append(out, MeasureItem{Code: p[0], Name: p[1], Unit: p[2], Features: p[3],
				Rule: p[4], Source: source, Parent: p[5]})
		default:
			return nil, fmt.Errorf("计量标准表第 %d 行列数 %d 不对", i+1, len(p))
		}
	}
	return out, nil
}

// MeasureItems GB/T 50854-2024 附录 A～R 的全部清单项目（解析一次，之后缓存）。
func MeasureItems() ([]MeasureItem, error) {
	measureOnce.Do(func() {
		measureStd, measureStdErr = parseMeasureTSV(measureItemsTSV, MeasureSourceGB)
		measureSup, measureSupErr = parseMeasureTSV(measureSupplementTSV, MeasureSourceSupplement)
	})
	return measureStd, measureStdErr
}

// MeasureSupplement 库内补充项目（草案）。
func MeasureSupplement() ([]MeasureItem, error) {
	if _, err := MeasureItems(); err != nil {
		return nil, err
	}
	return measureSup, measureSupErr
}

// MeasureAll 标准项目 + 库内补充项目。
func MeasureAll() ([]MeasureItem, error) {
	std, err := MeasureItems()
	if err != nil {
		return nil, err
	}
	sup, err := MeasureSupplement()
	if err != nil {
		return nil, err
	}
	return append(append([]MeasureItem(nil), std...), sup...), nil
}

// MeasureRevision 两张表的指纹：随技能走的表变了，造价库里的内置计量项目要重新同步。
func MeasureRevision() string {
	if _, err := MeasureAll(); err != nil {
		return ""
	}
	h := fnv.New64a()
	_, _ = h.Write([]byte(measureItemsTSV))
	_, _ = h.Write([]byte(measureSupplementTSV))
	return fmt.Sprintf("m%x", h.Sum64())
}
