package costlib

// office_cost_template_sample.go — 测算样表的取用单点（2026-11-25 用户拍板
// 「删除渲染器思路，提供样本给模型，再进行约束」）。双层来源：
//  1. 工作区覆盖（改版式换文件、不等发版）；
//  2. 内嵌种子（skill 包 go:embed，随程序走，开箱即得）。
//
// 出口两处共用：cost_library action=template 与绑定 GaeaCostLibraryExport
// kind=template（板块「导出 → 测算模版」）。
//
// 2026-11-27 用户令「给成本测算表增加一个使用说明书 md，一个和他绑定」：样表
// 落盘时，旁边同时落一份《使用说明书》（<样表名>-使用说明.md）——样表的
// 「2 块 × 4 明细」只是示例槽位、加行配方、两道门与入库红线都在里面。说明书
// 也可被工作区同名文件覆盖。

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// costEstimateSample 拿样表字节：工作区覆盖优先，内嵌种子兜底。返回
// （字节, 来源说明, error）。
func (t LibraryTool) costEstimateSample() ([]byte, string, error) {
	if p, perr := clResolveWithin(t.workRoot, CostEstimateSampleOverrideRel); perr == nil {
		if b, rerr := os.ReadFile(p); rerr == nil && len(b) > 0 {
			return b, "工作区样表 " + CostEstimateSampleOverrideRel, nil
		}
	}
	b := CostEstimateSampleXLSX()
	if len(b) == 0 {
		return nil, "", fmt.Errorf("内置测算样表缺失（打包缺件，请反馈）")
	}
	return b, "内置样表", nil
}

// costEstimateManual 拿使用说明书字节：工作区覆盖优先，内嵌兜底。
func (t LibraryTool) costEstimateManual() []byte {
	if p, perr := clResolveWithin(t.workRoot, CostEstimateManualOverrideRel); perr == nil {
		if b, rerr := os.ReadFile(p); rerr == nil && len(b) > 0 {
			return b
		}
	}
	return CostEstimateManual()
}

// writeCostEstimateSample 把样表落到 out（自动建父目录），并把《使用说明书》
// 绑着落在旁边（<样表名>-使用说明.md）。返回（样表来源说明, 说明书工作区相对
// 路径, error）；说明书路径落在工作区外时给绝对路径。
func (t LibraryTool) writeCostEstimateSample(out string) (string, string, error) {
	// 目标已存在就不动：样表是空白骨架，盖到用户填过的工作簿上等于毁文件
	//（template 不设 confirm 闸、不留证据卡，覆盖了没有恢复口）。
	if _, serr := os.Stat(out); serr == nil {
		return "", "", fmt.Errorf("目标文件已存在，未覆盖：%s。换一个文件名；确认旧文件不要了就先删它再生成", workspaceRelative(t.workRoot, out))
	}
	data, source, err := t.costEstimateSample()
	if err != nil {
		return "", "", err
	}
	if err := os.MkdirAll(filepath.Dir(out), 0o755); err != nil {
		return "", "", fmt.Errorf("创建样表目录失败: %w", err)
	}
	if err := os.WriteFile(out, data, 0o644); err != nil {
		return "", "", fmt.Errorf("写出样表失败: %w", err)
	}
	manual := strings.TrimSuffix(out, filepath.Ext(out)) + "-使用说明.md"
	if err := os.WriteFile(manual, t.costEstimateManual(), 0o644); err != nil {
		// 说明书是样表的配套：写不出来不拦样表，只是回执里没有它。
		return source, "", nil
	}
	return source, workspaceRelative(t.workRoot, manual), nil
}

// workspaceRelative 能表示成工作区相对路径就给相对（正斜杠），否则给原路径。
func workspaceRelative(root, p string) string {
	if rel, err := filepath.Rel(root, p); err == nil && !strings.HasPrefix(rel, "..") {
		return filepath.ToSlash(rel)
	}
	return p
}
