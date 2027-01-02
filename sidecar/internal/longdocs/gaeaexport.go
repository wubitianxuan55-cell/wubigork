// gaeaexport.go — 统一交付导出链（V4 gaea_export.go 逐字拷贝，机械改写同包头注释）。
package longdocs

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/xuri/excelize/v2"

	"gaea-sidecar/internal/wspath"
)

// deliverableNameRe 是交付物文件名非法字符正则（刀E v4.249 普查#20：包级）。
var deliverableNameRe = regexp.MustCompile(`[\\/:*?"<>|]+`)

// BuiltinDocxTemplates 内置 docx 模板名（2026-12-24 太化南厂基坑支护实测反馈
// 2.1：原五模板里没有「正式技术方案」版式——报告/通用 1.5 行距 12pt 蓝标题成册
// 45~50 页，标书带正本/投标人与页眉框线，用户只能手写模板；2027-01-02 增
// 「报告（规范字号版）」——宋体+TNR 小四 12pt/1.5 行距、五级标题、表格样式、
// 三节页码，数值取自黄甲 styles_def.py 实测版）。
var BuiltinDocxTemplates = []string{"通用", "公文", "报告", "合同", "标书", "技术方案（正式）", "技术方案（精简）", "报告（规范字号版）"}

// ErrNoWorkspace 相对路径无法定位：推不出会话工作区（见 officetools 同名错误；
// 本包不依赖 officetools，各自声明、措辞同口径）。
var ErrNoWorkspace = fmt.Errorf("相对路径无法定位会话工作区")

// ExportDeliverableInput 是统一交付出口的入参：受控 Markdown + 目标格式。
type ExportDeliverableInput struct {
	Markdown string `json:"markdown"`
	Format   string `json:"format"` // docx | pptx | xlsx | md | pdf
	Title    string `json:"title"`
	Template string `json:"template"` // docx 模板：通用 | 公文 | 报告 | 合同 | 标书
	Cover    bool   `json:"cover"`
	TOC      bool   `json:"toc"`
	Header   string `json:"header"`
	Footer   string `json:"footer"`
	// 标书封面五要素（2026-11-21 反馈 P0-2）：Subtitle=包号、Author=投标人、
	// BidCopy=正本/副本标记、BidDate=落款日期（create_docx.py 标书主题消费）。
	Subtitle string `json:"subtitle"`
	Author   string `json:"author"`
	BidCopy  string `json:"bid_copy"`
	BidDate  string `json:"bid_date"`
	// TocEntries 静态目录条目（P0-2 建议③）：非空时代替 TOC 域渲染静态目录
	// （页码由 longdoc_build 两遍法回填）；md/pptx/xlsx 忽略。
	TocEntries []ExportTocEntry `json:"toc_entries,omitempty"`
	// HeadingNumbering 标题/图表编号联动开关（2026-11-24）：""=auto（docx 模板
	// 缺省，公文=字面）；"off"=全字面（文学成册——「序章」这类无编号章名被挂
	// 「第1章」是内容损伤）；"on"=强制标准三层编号。透传 create_docx.py。
	HeadingNumbering string `json:"heading_numbering,omitempty"`
	// OutputPath 声明写路径（工作区相对路径；P1a 结构化声明入口，2026-11-09
	// 众神殿裁决 action-3）：agent 侧 office_generate 必填，验收=声明路径与
	// 实际落点逐字节一致。空=历史默认（ExportsDir+时间戳命名），UI 绑定契约
	// 不变——默认分支让位方式：显式声明优先，缺省走旧路径。
	// 2026-12-24 起：相对路径必须有 Workspace 锚（见下），推不出即拒——旁车是
	// 常驻单例、启动根不是会话工作区，此前相对路径静默落到宿主根。
	OutputPath string `json:"output_path"`
	// Workspace 会话工作区根（绝对路径）：相对 OutputPath 的锚，也是登记模板
	// （.gaea/templates/docx/）与图片相对路径（--base-dir）的查找根。绝对
	// OutputPath 落在工作区内时由导出链自行推出，调用方可不填。
	Workspace string `json:"workspace,omitempty"`
	// TitleInBody 文档标题进正文首行（普通居中段落，不进目录、不编号，且其后
	// 首个标题不另起页）。缺省 false：标题只上封面/页眉——longdoc_build 此前
	// 把整册标题当一级标题拼在正文前，章另起页的模板里它独占一页、目录还多出
	// 一条（2026-12-24 太化南厂基坑支护实测反馈 4.1）。
	TitleInBody bool `json:"title_in_body,omitempty"`
}

// ExportImageMetric 一张内嵌图的落纸读数（create_docx.py 收尾回执）。
type ExportImageMetric struct {
	Path       string  `json:"path"`
	PxW        int     `json:"px_w"`
	PxH        int     `json:"px_h"`
	NativeIn   float64 `json:"native_in"`   // 原生印刷宽（英寸，按图片 dpi 元数据）
	InsertedCm float64 `json:"inserted_cm"` // 实际插入宽
	EffPPI     float64 `json:"eff_ppi"`     // 有效分辨率 = 像素宽 / 插入宽（英寸）
	Scale      float64 `json:"scale"`       // 插入宽 / 原生宽
}

// ExportDeliverableResult 是交付结果（工作区相对路径）。
type ExportDeliverableResult struct {
	Path   string `json:"path"`
	Name   string `json:"name"`
	Format string `json:"format"`
	Size   int64  `json:"size"`
	// AbsPath 实际落点的绝对路径（回执首行给它——模型/用户据此接着调 doc_render，
	// 不必自己再拼）；Workspace 本次用的会话工作区锚（空=没推出）。
	AbsPath   string `json:"absPath"`
	Workspace string `json:"workspace,omitempty"`
	// ImageMetrics docx：各内嵌图的落纸读数（脚本回执带 images_detail 时有）。
	ImageMetrics []ExportImageMetric `json:"imageMetrics,omitempty"`
	// Images docx：重开核验的内嵌图片数（create_docx.py 收尾回执）。ImagesKnown
	// =脚本回执解析成功——office_generate 回执拿它做图引对账（2026-12-09 反馈
	// fb1796301578841368900-1：回执此前只有 bytes，图片丢没丢看不出来）。
	Images      int  `json:"images,omitempty"`
	ImagesKnown bool `json:"imagesKnown,omitempty"`
	// ImageGroups docx：同排图组数（同一段落 ≥2 张 inline picture；脚本回执
	// image_groups，2027-01-02 图组线）。旧脚本回执没这个键=0（如实）。
	ImageGroups int `json:"imageGroups,omitempty"`
}

// ExportTocEntry 静态目录条目（P0-2：页码由渲染实测回填，占位「—」）。
type ExportTocEntry struct {
	Text  string `json:"text"`
	Level int    `json:"level"`
	Page  string `json:"page"`
}

// headingRe 从 markdown 抽首个标题行（交付名与 --title 源）。(?m) 必须带：
// Go 的 $ 无多行标志只匹配全文末尾，多行 markdown 的首个标题永远落不进
// 单行锚——2026-11-24 编号联动改造中暴露的存量 bug（title 恒=「gaea 交付物」
// 兜底，连带封面题名/缺省交付名全错）。
var headingRe = regexp.MustCompile(`(?m)^#{1,3}\s+(.+)$`)

// GaeaExportDeliverable 统一交付出口：事实底座/对话成果的受控 Markdown →
// docx / pptx / xlsx / md / pdf，一稿多用、多形态一致。
// gaeaExportDeliverable 是 GaeaExportDeliverable 的内核，另返回降级备注（本机
// create_docx.py 是旧版时哪些能力没生效；空串=没降级）。绑定面契约不变，备注由
// 工具层（longdoc_build）写进回执醒目位。
func gaeaExportDeliverable(in ExportDeliverableInput) (ExportDeliverableResult, string, error) {
	if strings.TrimSpace(in.Markdown) == "" {
		return ExportDeliverableResult{}, "", fmt.Errorf("交付内容为空")
	}
	format := strings.ToLower(strings.TrimPrefix(in.Format, "."))
	switch format {
	case "docx", "pptx", "xlsx", "md", "pdf":
	default:
		return ExportDeliverableResult{}, "", fmt.Errorf("不支持的交付格式 %q（docx/pptx/xlsx/md/pdf）", in.Format)
	}
	if in.Template == "" {
		in.Template = "通用"
	}
	ws := strings.TrimSpace(in.Workspace)
	if !docxTemplateAllowed(in.Template, ws) {
		return ExportDeliverableResult{}, "", fmt.Errorf("不支持的模板 %q（内置：%s；或登记格式模板名——工作区 .gaea/templates/docx/<名>.json）。本次查找过的目录里都没有 %s.json：%s", in.Template, strings.Join(BuiltinDocxTemplates, "/"), in.Template, strings.Join(docxTemplateSearchedDirs(ws), " ｜ "))
	}

	title := strings.TrimSpace(in.Title)
	if title == "" {
		if m := headingRe.FindStringSubmatch(in.Markdown); m != nil {
			title = strings.TrimSpace(m[1])
		} else {
			title = "gaea 交付物"
		}
	}
	if in.Footer == "" {
		in.Footer = "第 {page} 页"
	}

	// 输出路径双分支（P1a 声明入口）：OutputPath 非空=声明路径（工作区内校验 +
	// 扩展名与 format 一致闸，声明路径=实际落点逐字节一致）；空=历史默认分支
	// （S4 产物路径分区：work 恒 .gaea/exports 现状不动，play 落 .gaea/play/exports）。
	var outPath string
	if strings.TrimSpace(in.OutputPath) != "" {
		// 声明写路径解析（2026-12-24 太化南厂基坑支护实测反馈 1.1 改口径）：
		// 绝对路径=显式意图直通（会话工作区随项目任意，常在其它盘符），并顺带
		// 推出所在工作区；相对路径必须有 Workspace 锚——旁车是常驻单例，启动根
		// 是宿主根而非会话工作区，旧口径「相对路径锚 workRoot」把交付物静默写到
		// 了 C:\AI\Gaea\方案\交付\ 下（当晚 22:44:43 的调用即此）。
		p := filepath.Clean(filepath.FromSlash(strings.TrimSpace(in.OutputPath)))
		if !filepath.IsAbs(p) {
			if ws == "" {
				boot := workRoot()
				if boot == "" {
					boot = "（旁车进程目录）"
				}
				return ExportDeliverableResult{}, "", fmt.Errorf("%w：output_path=%q 是相对路径，本次调用没有给出会话工作区（启动根 %s 不是会话工作区）。改传绝对路径（<会话工作目录>/方案/交付/x.docx），或带 workspace=<会话工作目录的绝对路径>", ErrNoWorkspace, in.OutputPath, boot)
			}
			p = filepath.Join(ws, p)
		} else if ws == "" {
			ws = wspath.InferWorkspace(p)
		}
		if ext := strings.ToLower(strings.TrimPrefix(filepath.Ext(p), ".")); ext != format {
			return ExportDeliverableResult{}, "", fmt.Errorf("output_path 扩展名 %q 与 format %q 不一致", ext, format)
		}
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			return ExportDeliverableResult{}, "", err
		}
		outPath = p
		in.Workspace = ws
	} else {
		exportsDir := filepath.Join(workRoot(), ".gaea", "exports")
		_ = os.MkdirAll(exportsDir, 0o755)
		if err := os.MkdirAll(exportsDir, 0o755); err != nil {
			return ExportDeliverableResult{}, "", err
		}
		stamp := time.Now().Format("20060102-150405")
		base := safeDeliverableName(title)
		outPath = filepath.Join(exportsDir, base+"-"+stamp+"."+format)
	}

	degrade := ""
	var docxImages, docxImagesKnown = -1, false
	var docxMetrics []ExportImageMetric
	var docxGroups int
	switch format {
	case "md":
		if err := os.WriteFile(outPath, []byte(in.Markdown), 0o644); err != nil {
			return ExportDeliverableResult{}, "", err
		}
	case "docx":
		note, images, metrics, groups, err := exportDocxNotes(in, title, outPath)
		if err != nil {
			return ExportDeliverableResult{}, "", err
		}
		degrade = note
		docxImages, docxImagesKnown = images, images >= 0
		docxMetrics = metrics
		docxGroups = groups
	case "pptx":
		if err := exportPptx(in, title, outPath); err != nil {
			return ExportDeliverableResult{}, "", err
		}
	case "xlsx":
		if err := exportXlsx(in, outPath); err != nil {
			return ExportDeliverableResult{}, "", err
		}
	case "pdf":
		// Markdown → docx（临时，复用交付模板链路）→ LibreOffice PDF
		if err := markdownToPdf(in, title, outPath); err != nil {
			return ExportDeliverableResult{}, "", err
		}
	}

	info, err := os.Stat(outPath)
	if err != nil {
		return ExportDeliverableResult{}, "", err
	}
	rel, rerr := filepath.Rel(workRoot(), outPath)
	display := outPath
	if rerr == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		display = filepath.ToSlash(rel)
	} else {
		display = filepath.ToSlash(outPath)
	}
	return ExportDeliverableResult{
		Path:         display,
		Name:         filepath.Base(outPath),
		Format:       format,
		Size:         info.Size(),
		AbsPath:      filepath.ToSlash(outPath),
		Workspace:    in.Workspace,
		Images:       docxImages,
		ImagesKnown:  docxImagesKnown,
		ImageMetrics: docxMetrics,
		ImageGroups:  docxGroups,
	}, degrade, nil
}

// resolveDocxTemplateIn 登记格式模板解析（2026-11-24 方案格式模板线）：同名
// 模板 工作区 .gaea/templates/docx/ 优先（项目自有格式），其次技能自带
// format_templates/（随仓分发的种子模板），都不在=空（走内置五模板名）。
// base 抽出便于测试。
func resolveDocxTemplateIn(base, name string) string {
	n := strings.TrimSpace(name)
	if n == "" {
		return ""
	}
	rel := []string{filepath.Join(".gaea", "templates", "docx", n+".json"),
		filepath.Join(".gaea", "templates", "docx", n),
		filepath.Join(".gaea", "skills", "docx", "scripts", "format_templates", n+".json"),
		filepath.Join(".gaea", "skills", "docx", "scripts", "format_templates", n)}
	for _, r := range rel {
		c := filepath.Join(base, r)
		if info, err := os.Stat(c); err == nil && !info.IsDir() {
			return c
		}
	}
	return ""
}

// docxTemplateRoots 模板查找根：会话工作区优先，其次启动根。
func docxTemplateRoots(ws string) []string {
	ws = strings.TrimSpace(ws)
	if ws == "" || strings.EqualFold(filepath.Clean(ws), filepath.Clean(workRoot())) {
		return []string{workRoot()}
	}
	return []string{ws, workRoot()}
}

// resolveDocxTemplate 登记模板解析：ws（会话工作区）> workRoot（启动根）。
// 2026-12-24 太化南厂基坑支护实测反馈 1.1：此前只查启动根——模板 JSON 放在
// 会话工作区 .gaea/templates/docx/ 下报「不支持的模板」，复制到宿主根才生效
// （宿主根因此多出一份「模板两份」）。
func resolveDocxTemplateWs(ws, name string) string {
	for _, root := range docxTemplateRoots(ws) {
		if c := resolveDocxTemplateIn(root, name); c != "" {
			return c
		}
	}
	return ""
}

// docxTemplateSearchedDirs 报「不支持的模板」时列出的查找目录（供模型自诊断）。
func docxTemplateSearchedDirs(ws string) []string {
	var out []string
	for _, root := range docxTemplateRoots(ws) {
		if strings.TrimSpace(root) == "" {
			continue
		}
		out = append(out, filepath.ToSlash(filepath.Join(root, ".gaea", "templates", "docx")))
	}
	return out
}

// docxTemplateAllowed 内置模板名或已登记格式模板（会话工作区 / 启动根下的
// .gaea/templates/docx 与技能 format_templates）。
func docxTemplateAllowed(name, ws string) bool {
	if isBuiltinDocxTemplate(name) {
		return true
	}
	return resolveDocxTemplateWs(ws, name) != ""
}

// isBuiltinDocxTemplate 内置模板名（初版五个 + 2026-12-24 的技术方案两档）。
func isBuiltinDocxTemplate(name string) bool {
	return containsString(BuiltinDocxTemplates, name)
}

// docxLegacyBuiltinTemplates 初版脚本就有的五个内置模板名（其后的内置名要按
// 名字探测工作区播种的旧脚本认不认，见 docxExtFlags）。
var docxLegacyBuiltinTemplates = []string{"通用", "公文", "报告", "合同", "标书"}

// exportDocx 经 create_docx.py（python-docx）从 Markdown 排版 Word。
func exportDocx(in ExportDeliverableInput, title, outPath string) error {
	_, _, _, _, err := exportDocxNotes(in, title, outPath)
	return err
}

// officeCreateDocxScript 本工作区实际会用到的 create_docx.py（空=没找到）。
func officeCreateDocxScript() string { return findSkillScript("docx", "scripts", "create_docx.py") }

// exportDocxNotes 同 exportDocx，并返回降级备注（空串=没降级）、重开核验的
// 内嵌图片数、各图落纸读数与同排图组数：本机脚本不支持的扩展参数不发——发了
// 就是 argparse 报错整单失败（2026-11-28 黄甲反馈：封面参数让 longdoc_build
// 硬失败，目录两遍法 pass-1 报错后回落成空 TOC 域）。
func exportDocxNotes(in ExportDeliverableInput, title, outPath string) (string, int, []ExportImageMetric, int, error) {
	script := officeCreateDocxScript()
	if script == "" {
		return "", -1, nil, -1, fmt.Errorf("未找到 create_docx.py（.gaea/skills/docx/scripts）")
	}
	// 中间 md 用随机临时名（2026-11-21 复盘 A1/A2：旧实现落 <输出stem>.md 再删，
	// 输出名与章节源 md 同 stem 时先覆写后删除，源文件 11 次丢失——中间文件只许
	// 是自己创建的临时件，绝不允许与任何既有文件同名）。落输出同目录：图片相对
	// 路径的解析基点之一=输出 docx 同目录（另两个是进程 cwd 与 --base-dir 工作区根，
	// 见脚本 resolve_image_path；2026-12-03 前脚本只按进程 cwd 解析，这条注释当时
	// 并不成立）。
	tmp, err := os.CreateTemp(filepath.Dir(outPath), ".gaea-tmp-md-*.md")
	if err != nil {
		return "", -1, nil, -1, err
	}
	mdPath := tmp.Name()
	if _, err := tmp.Write([]byte(in.Markdown)); err != nil {
		_ = tmp.Close()
		_ = os.Remove(mdPath)
		return "", -1, nil, -1, err
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(mdPath)
		return "", -1, nil, -1, err
	}
	defer func() { _ = os.Remove(mdPath) }()

	args := []string{script, mdPath, outPath, "--title", title}
	if in.Cover {
		args = append(args, "--cover")
	}
	if in.TOC {
		args = append(args, "--toc")
	}
	if in.Header != "" {
		args = append(args, "--header", in.Header)
	}
	if in.Footer != "" {
		args = append(args, "--footer", in.Footer)
	}
	// 扩展参数按脚本能力发（见 docx_script_caps.go）；没发的记进降级备注。
	var skipped []string
	want := func(flag string) bool {
		if docxScriptSupports(script, flag) {
			return true
		}
		skipped = append(skipped, flag)
		return false
	}
	if in.Subtitle != "" && want("--subtitle") {
		args = append(args, "--subtitle", in.Subtitle)
	}
	if in.Author != "" && want("--author") {
		args = append(args, "--author", in.Author)
	}
	if in.BidCopy != "" && want("--bid-copy") {
		args = append(args, "--bid-copy", in.BidCopy)
	}
	if in.BidDate != "" && want("--bid-date") {
		args = append(args, "--bid-date", in.BidDate)
	}
	if len(in.TocEntries) > 0 && want("--toc-spec") {
		spec, serr := json.Marshal(in.TocEntries)
		if serr != nil {
			return "", -1, nil, -1, serr
		}
		tocTmp, terr := os.CreateTemp(filepath.Dir(outPath), ".gaea-tmp-toc-*.json")
		if terr != nil {
			return "", -1, nil, -1, terr
		}
		tocPath := tocTmp.Name()
		if _, werr := tocTmp.Write(spec); werr != nil {
			_ = tocTmp.Close()
			_ = os.Remove(tocPath)
			return "", -1, nil, -1, werr
		}
		if cerr := tocTmp.Close(); cerr != nil {
			_ = os.Remove(tocPath)
			return "", -1, nil, -1, cerr
		}
		defer func() { _ = os.Remove(tocPath) }()
		args = append(args, "--toc-spec", tocPath)
	}
	// 登记格式模板（会话工作区 / 启动根的 .gaea/templates/docx 命中）→
	// --template-file；未命中、或脚本太旧不认 → 内置模板名（登记名不是内置名时
	// 退回「通用」）。
	if tf := resolveDocxTemplateWs(in.Workspace, in.Template); tf != "" && want("--template-file") {
		args = append(args, "--template-file", tf)
	} else {
		name := builtinDocxTemplateName(in.Template)
		// 工作区自己播种的旧脚本不认识后加的内置模板名（按名字探测）：传了会
		// 静默落到「通用」——退回最接近的旧模板并写进降级备注。
		switch {
		case containsString(docxLegacyBuiltinTemplates, name), want(name):
		case name == "技术方案（正式）":
			name = "标书" // 同为章另起页的正式口径
		default:
			name = "通用"
		}
		args = append(args, "--template", name)
	}
	if hn := strings.TrimSpace(in.HeadingNumbering); hn != "" && want("--heading-numbering") {
		args = append(args, "--heading-numbering", hn)
	}
	// 文档标题进正文首行（longdoc_build 无封面时的缺省；见 ExportDeliverableInput
	// .TitleInBody）。旧脚本不认不发——标题只上封面/页眉，两者都没配则整册无
	// 标题（longdoc_build 已不把标题拼进正文，2026-12-26 审计 B17 措辞对齐）。
	if in.TitleInBody && want("--title-in-body") {
		args = append(args, "--title-in-body")
	}
	// 图片相对路径的第三解析基点=会话工作区根（另两个恒为进程 cwd 与输出 docx
	// 同目录）：模型按 output_path 同口径写 `![](测试输出/x.png)`，旧脚本只按进程
	// cwd 解析找不到，只能改绝对路径（2026-12-03 实弹）。2026-12-24 起根=会话
	// 工作区（此前是启动根——工作区里的图按相对路径写同样找不到）。
	baseDir := strings.TrimSpace(in.Workspace)
	if baseDir == "" {
		baseDir = workRoot()
	}
	if docxScriptSupports(script, "--base-dir") && baseDir != "" {
		args = append(args, "--base-dir", baseDir)
	}
	// 300s：整册（>6 万字 + 几十图几十表）python-docx 生成曾实测贴着 120s 超时
	// 四连败（2026-12-09 反馈 fb1795953297340458800-1，同一 manifest 前日成功）；
	// 本链是 python 子进程不是 Word COM，不存在「冷启动」一说，纯粹是大文档慢。
	out, err := runPythonOut(args, 300)
	if err != nil {
		return "", -1, nil, -1, fmt.Errorf("Word 导出失败（python-docx 生成阶段）: %w", err)
	}
	// 脚本收尾回执 JSON 里的 images = 重开文件核验的内嵌图片数——office_generate
	// 回执拿它做「原文图引 ↔ 内嵌」对账（2026-12-09 反馈 fb1796301578841368900-1：
	// 此前回执只有 bytes，图片丢没丢看不出来）。
	images, metrics, groups := docxScriptReceipt(out)
	return docxScriptDegradeNote(script, skipped), images, metrics, groups, nil
}

// docxScriptReceipt 从 create_docx.py 的 stdout 末段 JSON 回执里取 images（重开
// 核验的 inline_shapes 数）、images_detail（各图落纸读数）与 image_groups（同排
// 图组数，2027-01-02 图组线）；解析不出 = -1 / nil / -1（不阻塞交付）。
func docxScriptReceipt(stdout string) (int, []ExportImageMetric, int) {
	images, groups := -1, -1
	var metrics []ExportImageMetric
	for _, line := range strings.Split(strings.TrimSpace(stdout), "\n") {
		line = strings.TrimSpace(line)
		if !strings.HasPrefix(line, "{") {
			continue
		}
		var receipt struct {
			OK           bool                `json:"ok"`
			Images       int                 `json:"images"`
			ImagesDetail []ExportImageMetric `json:"images_detail"`
			ImageGroups  int                 `json:"image_groups"`
		}
		if json.Unmarshal([]byte(line), &receipt) == nil && receipt.OK {
			images = receipt.Images
			metrics = receipt.ImagesDetail
			groups = receipt.ImageGroups
		}
	}
	return images, metrics, groups
}

// docxTemplateSpec 调 create_docx.py --template-spec 取归一后的 v2 模板规格
// （模板规格的单一出口，Go 不镜像内置模板表；2027-01-02）。Go 消费 toc.levels
// 与 sections 在不在——拿不到（脚本旧不认 --template-spec / 模板不存在 / 解析
// 失败）→ ok=false，调用方按缺省口径处理（目录 2 级、无分节）。
func docxTemplateSpec(template, ws string) (map[string]any, bool) {
	script := officeCreateDocxScript()
	if script == "" {
		return nil, false
	}
	name := strings.TrimSpace(template)
	if name == "" {
		return nil, false
	}
	if !isBuiltinDocxTemplate(name) {
		if tf := resolveDocxTemplateWs(ws, name); tf != "" {
			name = tf
		} else {
			return nil, false
		}
	}
	out, err := runPythonOut([]string{script, "--template-spec", name}, 120)
	if err != nil {
		return nil, false
	}
	// --template-spec 打印的是整段缩进 JSON（indent=2 多行）——先整段解析；
	// 逐行扫描只作兜底（未来改成紧凑单行回执时同构）。
	trimmed := strings.TrimSpace(out)
	var spec map[string]any
	if json.Unmarshal([]byte(trimmed), &spec) == nil {
		return spec, true
	}
	for _, line := range strings.Split(trimmed, "\n") {
		line = strings.TrimSpace(line)
		if !strings.HasPrefix(line, "{") {
			continue
		}
		var one map[string]any
		if json.Unmarshal([]byte(line), &one) == nil {
			return one, true
		}
	}
	return nil, false
}

// builtinDocxTemplateName 给只认内置模板名的旧脚本用的模板名：登记的格式模板名
// 不是内置模板之一时退回「通用」。
func builtinDocxTemplateName(name string) string {
	if isBuiltinDocxTemplate(name) {
		return name
	}
	return "通用"
}

// exportPptx 把 Markdown 转成简单 slides spec，经 create_pptx.py 出 16:9 演示文稿。
func exportPptx(in ExportDeliverableInput, title, outPath string) error {
	script := findSkillScript("pptx", "scripts", "create_pptx.py")
	if script == "" {
		return fmt.Errorf("未找到 create_pptx.py（.gaea/skills/pptx/scripts）")
	}
	spec := markdownToSlides(in.Markdown, title)
	// 同 A1/A2：中间 spec 用随机临时名，不再落 <输出stem>.json（与既有同名文件互踩）。
	tmp, err := os.CreateTemp(filepath.Dir(outPath), ".gaea-tmp-spec-*.json")
	if err != nil {
		return err
	}
	specPath := tmp.Name()
	b, err := json.MarshalIndent(spec, "", "  ")
	if err != nil {
		_ = tmp.Close()
		_ = os.Remove(specPath)
		return err
	}
	if _, err := tmp.Write(b); err != nil {
		_ = tmp.Close()
		_ = os.Remove(specPath)
		return err
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(specPath)
		return err
	}
	defer func() { _ = os.Remove(specPath) }()
	if err := runPython([]string{script, specPath, outPath}, 300); err != nil {
		return fmt.Errorf("PPT 导出失败（python-pptx 生成阶段）: %w", err)
	}
	return nil
}

// markdownToSlides 简单转换：# 开头开启新幻灯片，- / 数字列表与段落作为要点。
func markdownToSlides(md, title string) map[string]interface{} {
	type slide struct {
		Title  string        `json:"title"`
		Points []interface{} `json:"points"`
	}
	slides := []slide{}
	var cur *slide
	flush := func() {
		if cur != nil {
			if cur.Points == nil {
				cur.Points = []interface{}{}
			}
			if len(cur.Points) > 0 || cur.Title != "" {
				slides = append(slides, *cur)
			}
		}
	}
	for _, line := range strings.Split(md, "\n") {
		line = strings.TrimRight(line, " \t")
		if line == "" {
			continue
		}
		if m := headingRe.FindStringSubmatch(line); m != nil {
			flush()
			cur = &slide{Title: strings.TrimSpace(m[1]), Points: []interface{}{}}
			continue
		}
		if strings.HasPrefix(line, "|") {
			// 表格行并入要点（去管道符与分隔行）
			if strings.Contains(line, "---") {
				continue
			}
			cells := strings.Split(strings.Trim(line, "|"), "|")
			for i := range cells {
				cells[i] = strings.TrimSpace(cells[i])
			}
			text := strings.Join(cells, " ｜ ")
			if text != "" {
				if cur == nil {
					cur = &slide{Points: []interface{}{}}
				}
				cur.Points = append(cur.Points, text)
			}
			continue
		}
		text := strings.TrimSpace(line)
		text = strings.TrimLeft(text, "-*123456789. ")
		text = strings.TrimSpace(text)
		if text == "" {
			continue
		}
		if cur == nil {
			cur = &slide{Points: []interface{}{}}
		}
		cur.Points = append(cur.Points, text)
	}
	flush()
	if len(slides) == 0 {
		slides = append(slides, slide{Title: title})
	}
	return map[string]interface{}{
		"title":    title,
		"subtitle": "由 gaea 基于事实底座生成",
		"author":   "gaea",
		"slides":   slides,
	}
}

// exportXlsx 把 Markdown 中的表格提取为工作表：正文文本落「摘要」页标题下，
// 首张表落「数据」页、其余落「表2+」；无表时「摘要」页整页更名「数据」。
// （2026-12-19 审计修复：此前正文恒写「数据」页，而该页只在首张表 flush 时
// 才存在——表前正文与无表文档的正文全部静默丢失，写入错误被 `_ =` 吞掉。）
func exportXlsx(in ExportDeliverableInput, outPath string) error {
	f := excelize.NewFile()
	defer func() { _ = f.Close() }()
	_ = f.SetSheetName("Sheet1", "摘要")
	_ = f.SetCellValue("摘要", "A1", firstLine(in.Title))

	tableIdx := 0
	var curTable []string
	flushTable := func() {
		if len(curTable) == 0 {
			return
		}
		tableIdx++
		sheet := "表" + strconv.Itoa(tableIdx)
		if tableIdx == 1 {
			sheet = "数据"
		}
		_, _ = f.NewSheet(sheet)
		for ri, line := range curTable {
			line = strings.Trim(line, "|")
			cells := strings.Split(line, "|")
			for ci, c := range cells {
				axis, _ := excelize.CoordinatesToCellName(ci+1, ri+1)
				_ = f.SetCellValue(sheet, axis, strings.TrimSpace(c))
			}
		}
		curTable = nil
	}

	bodyRow := 2
	for _, line := range strings.Split(in.Markdown, "\n") {
		if strings.HasPrefix(strings.TrimSpace(line), "|") {
			if strings.Contains(line, "---") {
				continue
			}
			curTable = append(curTable, line)
			continue
		}
		flushTable()
		text := strings.TrimSpace(line)
		if text != "" && !strings.HasPrefix(text, "#") {
			_ = f.SetCellValue("摘要", "A"+strconv.Itoa(bodyRow), text)
			bodyRow++
		}
	}
	flushTable()
	if tableIdx == 0 {
		_ = f.SetSheetName("摘要", "数据")
	}
	return f.SaveAs(outPath)
}

func runPython(args []string, timeoutSec int) error {
	return runProcess("python", args, timeoutSec)
}

// safeDeliverableName 生成交付物文件名（保留中文，去掉非法路径字符）。截断按
// rune（2026-12-26 审计 B11）：按字节截 60 会把双字节汉字劈半，Go 写盘时坏序
// 列变 U+FFFD，交付文件名带乱码字符——同包 ldvShort 是现成的 rune 截法。
func safeDeliverableName(s string) string {
	re := deliverableNameRe
	s = re.ReplaceAllString(s, "-")
	s = strings.TrimSpace(s)
	if rs := []rune(s); len(rs) > 60 {
		s = string(rs[:60])
	}
	if s == "" {
		s = "deliverable"
	}
	return s
}

func firstLine(s string) string {
	if i := strings.IndexByte(s, '\n'); i >= 0 {
		return strings.TrimSpace(s[:i])
	}
	return strings.TrimSpace(s)
}

// FormatImageMetrics 图片落纸读数的回执文本（office_generate 与 longdoc_build
// 共用；没有读数回空串）。缩放 <0.75（图内字被压到四分之三以下）或有效分辨率
// <110ppi（放大插入）给 warn。图内字号脚本不知道，按「若图内 8pt」举例折算。
func FormatImageMetrics(ms []ExportImageMetric) string {
	if len(ms) == 0 {
		return ""
	}
	var b strings.Builder
	warns := 0
	const maxRows = 40
	for i, m := range ms {
		flag := ""
		switch {
		case m.Scale > 0 && m.Scale < 0.75:
			flag = fmt.Sprintf("  ⚠ 缩至 %.0f%%：图内 8pt 字落纸约 %.1fpt——按版心宽度重绘（diagram_gen/chart_gen 文档用图 width_in≈6.3～7.2in、标注≥7.6pt）", m.Scale*100, 8*m.Scale)
			warns++
		case m.EffPPI > 0 && m.EffPPI < 110:
			flag = fmt.Sprintf("  ⚠ 放大插入，有效 %0.fppi（<110 打印可能糊）", m.EffPPI)
			warns++
		}
		if i < maxRows {
			name := m.Path
			if j := strings.LastIndexAny(name, "/\\"); j >= 0 {
				name = name[j+1:]
			}
			fmt.Fprintf(&b, "  图 %d %s：%d×%dpx，原生 %.1fin，插入 %.1fcm，有效 %0.fppi，缩放 %.2f%s\n",
				i+1, name, m.PxW, m.PxH, m.NativeIn, m.InsertedCm, m.EffPPI, m.Scale, flag)
		}
	}
	head := fmt.Sprintf("图片落纸（%d 张）：\n", len(ms))
	if len(ms) > maxRows {
		head = fmt.Sprintf("图片落纸（%d 张，列前 %d 张）：\n", len(ms), maxRows)
	}
	if warns > 0 {
		head = fmt.Sprintf("图片落纸（%d 张，%d 张告警 ⚠）：\n", len(ms), warns)
	}
	return head + b.String()
}
