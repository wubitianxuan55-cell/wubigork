package costlib

// quota_dump.go — cost_library action=quota_dump（2026-12-16 025A 实测补）。
//
// 核对库内现行含量此前只能 cost_project action=quota 逐条轮询（025A 一轮 44 次、
// 40+ 次调用），quotas 列表刻意不带含量行（防「含量行 N=0」误读，2026-11-26）。
// 本动作按专业一次导出全部定额+含量行 JSON 落盘，供整批比对与留档。只读：不写
// 库，落盘的是导出件（路径圈定在 workRoot 内，clResolveWithin）。

import (
	"encoding/json"
	"fmt"
	"path/filepath"
	"strings"
	"time"

	"gaea-sidecar/internal/fileutil"
	"gaea-sidecar/internal/workcost"
)

// quotaDumpItem 导出的含量行。
type quotaDumpItem struct {
	ResourceCode string  `json:"resource_code"`
	Title        string  `json:"title"`
	Unit         string  `json:"unit"`
	Quantity     float64 `json:"quantity"`
	LossRate     float64 `json:"loss_rate"`
}

// quotaDumpQuota 导出的定额（含量行全量）。
type quotaDumpQuota struct {
	Code         string          `json:"code"`
	Title        string          `json:"title"`
	Unit         string          `json:"unit"`
	Specialty    string          `json:"specialty"`
	Chapter      string          `json:"chapter"`
	CategoryPath string          `json:"category_path"`
	Region       string          `json:"region"`
	PriceDate    string          `json:"price_date"`
	Note         string          `json:"note"`
	Items        []quotaDumpItem `json:"items"`
}

// quotaDump 按专业导出全部定额+含量行 JSON。specialty 空=全库。
func (t LibraryTool) quotaDump(s *workcost.Store, p costLibraryArgs) (string, error) {
	specialty := strings.TrimSpace(p.Specialty)
	quotas, err := s.ListQuotas(specialty, "")
	if err != nil {
		return "", err
	}
	if len(quotas) == 0 {
		return "", fmt.Errorf("定额库无可导出条目（specialty=%s）", clDim(specialty, "全部"))
	}
	out := make([]quotaDumpQuota, 0, len(quotas))
	rows := 0
	for _, q := range quotas {
		full, err := s.GetQuota(q.Code)
		if err != nil {
			return "", fmt.Errorf("读取定额 %s 失败: %w", q.Code, err)
		}
		dq := quotaDumpQuota{Code: full.Code, Title: full.Title, Unit: full.Unit, Specialty: full.Specialty,
			Chapter: full.Chapter, CategoryPath: full.CategoryPath, Region: full.Region, PriceDate: full.PriceDate,
			Note: full.Note, Items: make([]quotaDumpItem, 0, len(full.Items))}
		for _, it := range full.Items {
			dq.Items = append(dq.Items, quotaDumpItem{ResourceCode: it.ResourceCode, Title: it.Title,
				Unit: it.Unit, Quantity: it.Quantity, LossRate: it.LossRate})
		}
		rows += len(dq.Items)
		out = append(out, dq)
	}
	data, err := json.MarshalIndent(out, "", " ")
	if err != nil {
		return "", err
	}
	want := strings.TrimSpace(p.Out)
	if want == "" {
		name := "quota-dump"
		if specialty != "" {
			name += "-" + sanitizeFileName(specialty)
		}
		want = filepath.ToSlash(filepath.Join(".gaea", "exports", fmt.Sprintf("%s-%s.json", name, time.Now().Format("20060102-150405"))))
	}
	abs, err := clResolveWithin(t.workRoot, want)
	if err != nil {
		return "", fmt.Errorf("导出路径越界或非法：%s", want)
	}
	if err := fileutil.AtomicWrite(abs, data, 0o644); err != nil {
		return "", err
	}
	return fmt.Sprintf("**定额含量导出**: %s（专业=%s；定额 %d 条、含量行 %d 行，JSON 数组可直接 read）——整批核对含量用它，单条详情仍走 cost_project action=quota。\n",
		workspaceRelative(t.workRoot, abs), clDim(specialty, "全部"), len(out), rows), nil
}
