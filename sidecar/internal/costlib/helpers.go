// helpers.go — costlib 的宿主缝（V5 旁车新增，非 V4 原文件）。
//
// V4 的 wspath.ResolveRelWithin / spaces.ExportsDir / gaeaCwd / gaeaEffectiveSpace /
// gaea_preview.resolvePreviewPath / wenxue sanitizeFileName 在旁车里落到本文件：
// 工作区根 = LibraryTool.workRoot（启动时注入，取会话工作区绝对路径）。
package costlib

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/workcost"
)

// NewLibraryTool 构造 cost_library（store 须读写连接；workRoot=会话工作区绝对
// 路径，文件类参数（import_project 的 path、*_file、template.path）相对它解析，
// 拒越界；证据卡落 workRoot/.gaea/work/journal/）。
func NewLibraryTool(store *workcost.Store, workRoot string) *LibraryTool {
	return &LibraryTool{store: store, workRoot: workRoot, rec: evidence.NewRecorder(workRoot, "session")}
}

// clResolveWithin 路径解析：相对路径锚 workRoot，绝对路径限 workRoot 内；
// 拒「..」穿越（V4 wspath.ResolveRelWithin 同语义，放宽为接受根内绝对路径——
// DSH 会话工具调用惯例带绝对路径）。
func clResolveWithin(root, want string) (string, error) {
	if strings.TrimSpace(root) == "" {
		return "", fmt.Errorf("工作区根目录为空")
	}
	absRoot, err := filepath.Abs(root)
	if err != nil {
		return "", fmt.Errorf("根目录解析失败 %q: %w", root, err)
	}
	slashed := filepath.FromSlash(strings.TrimSpace(want))
	if !filepath.IsAbs(slashed) {
		slashed = filepath.Join(absRoot, slashed)
	}
	clean := filepath.Clean(slashed)
	rel, err := filepath.Rel(absRoot, clean)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return "", fmt.Errorf("路径越出工作区根目录：%s", want)
	}
	return clean, nil
}

// clExportsDir 工作区导出目录（V4 spaces.ExportsDir 的旁车口径：<root>/.gaea/exports）。
// 目录创建失败不拦（后续写文件时可见报错）。
func clExportsDir(root, space string) string {
	dir := filepath.Join(root, ".gaea", "exports")
	_ = os.MkdirAll(dir, 0o755)
	return dir
}

// resolvePreviewPath 资料路径解析（V4 gaea_preview.go 同语义）：绝对路径原样
// （工作区内校验在调用方），相对路径锚 workRoot、拒穿越；失败返回空路径。
func (t LibraryTool) resolvePreviewPath(rel string) (path, displayRel string) {
	if filepath.IsAbs(rel) {
		return filepath.Clean(rel), rel
	}
	p, err := clResolveWithin(t.workRoot, rel)
	if err != nil {
		return "", rel
	}
	return p, rel
}

// sanitizeFileName 文件名消毒：去非法字符与首尾空白（Windows 保留名兜底交给
// 系统 Create 报错；长度钳 60 rune）。
func sanitizeFileName(name string) string {
	name = strings.TrimSpace(name)
	var b strings.Builder
	for _, r := range name {
		if strings.ContainsRune(`\/:*?"<>|`, r) || r < 32 {
			b.WriteRune('_')
			continue
		}
		b.WriteRune(r)
	}
	out := strings.TrimSpace(b.String())
	r := []rune(out)
	if len(r) > 60 {
		out = string(r[:60])
	}
	if out == "" {
		out = "未命名"
	}
	return out
}

// workcostNotFound 判定 store 错误是否为「编码不存在」（V4 office_cost_tools.go
// 同款；costlib 与 costtools 各持一份，语义一致）。
func workcostNotFound(err error) bool {
	return err != nil && strings.Contains(err.Error(), "不存在")
}

// clProjectScope 项目口径的回显片段（V4 office_cost_tools.go 同款）。
func clProjectScope(specialty, region, period string) string {
	specialty = strings.TrimSpace(specialty)
	region = strings.TrimSpace(region)
	period = strings.TrimSpace(period)
	if specialty == "" && region == "" && period == "" {
		return ""
	}
	return fmt.Sprintf("｜专业 %s｜地区 %s｜计价期 %s", clDim(specialty, "未标注"), clDim(region, "未标注"), clDim(period, "未标注"))
}

// findBillProject 按 id 找项目封面（含费率）；不存在返回 nil（V4 同款）。
func findBillProject(s *workcost.Store, id int64) *workcost.BillProject {
	projects, err := s.BillProjects()
	if err != nil {
		return nil
	}
	for i := range projects {
		if projects[i].ID == id {
			return &projects[i]
		}
	}
	return nil
}
