// longdocverify.go — longdoc_verify 五门（V4 office_longdoc_verify.go 逐字拷贝，
// 机械改写同包头注释，见 longdoctools.go 包头）。
package longdocs

// office_longdoc_verify.go — 方案档专属交付验证工具（2026-11-21 用户拍板：沿江
// 1公里技术标会话倒逼出的验证体系脚本收编为工具）。五脚本通用内核：
//
//   - chapter（verify_ch.py）：单章四对账——题注↔引用↔章末索引三方同步、图引
//     存在性、docx 内嵌图 md5 逐一比对+占位残留、禁用词（否定语境排除）；
//   - cross（cross_check.py）：跨章——图表编号唯一、禁用词全册、口径词×各章
//     矩阵、各章字数；
//   - book（verify_v1.py/acceptance_all.py）：整册 docx——内嵌数/占位文本、
//     章标题在册、styles.xml 字面量读数、页眉页脚域、分节数、源 md 完整性；
//   - ink（ink_color.py）：渲染页 PNG 暗部像素平均色+饱和度判色。
//
// 项目耦合的东西（期望图表数/禁用词/口径词）全部调用时传参，内核确定性零 LLM。
// 未收编：qc_geom（matplotlib 活体拦截进不了 Go，留技能纪律）、CPM 自算交叉
// 验证（引擎为权威，纪律在 schedule-edit 技能）。
//
// 装配/契约与 longdoc_manifest 同族：toolgroups 方案组+gaea_handler 装配+
// registrymap 契约行+spacetags 静态表四处同批；只读（无 WritePaths）。

import (
	"archive/zip"
	"context"
	"crypto/md5"
	"encoding/hex"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"image"
	_ "image/jpeg"
	"image/png"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"unicode"

	"gaea-sidecar/internal/docmd"
)

// ── 编号形态（与 md_validate 同思想，收窄到「章-序」两段项目规范形态）──────

var ldvCaptionRe = regexp.MustCompile(`^(?:>\s*)?(图|表)\s*(\d+)[-–—](\d+)[A-Za-z]?\s`)
var ldvRefRe = regexp.MustCompile(`(图|表)\s*(\d+)[-–—](\d+)[A-Za-z]?`)
var ldvIndexRowRe = regexp.MustCompile(`\|\s*(图|表)\s*(\d+)[-–—](\d+)[A-Za-z]?\s*\|`)
var ldvImageRe = regexp.MustCompile(`!\[[^\]]*\]\(([^)]+)\)`)
var ldvIndexHeadingRe = regexp.MustCompile(`图表索引`)
var ldvHanRe = regexp.MustCompile(`\p{Han}`)

// HanCount 长文口径汉字数（只数汉字，数字/标点/英文不计；表格与题注里的汉字也计）
// ——longdoc_manifest 的 words、longdoc_verify 与 md_validate 的 words 检查共用此
// 定义，别处不要再自写正则（2026-12-26 夜间自进化批 fbmy4drjjn-0 等四条：子代理
// 只能自起 pwsh 正则逐章统计，口径还容易漂）。
func HanCount(text string) int { return len(ldvHanRe.FindAllString(text, -1)) }

// ldvNegPrefixes 否定语境前缀：命中词**所在分句**（同一逗号/句号/顿号/冒号之内、
// 命中之前 30 字）含其一=反面引用，不计禁用。2026-12-24 太化南厂基坑支护实测反馈
// 6.2 之前是「命中前 30 字含其一」且作用在整份去标签文本上——跨段拼接会把上一段
// 的否定词算到下一段头上（该报的不报），「不设排桩」又不在表里（不该报的报了）。
// 分句内判：否定词只管它自己那半句。
var ldvNegPrefixes = []string{
	"不以", "避免", "禁止", "不得", "不能", "不宜", "无须", "无需",
	"不设", "不采用", "不使用", "不含", "不包括", "未设", "未采用", "取消", "不再",
}

// LdvTonePatterns 正式文本里的内部口吻 / 过程口径词（2026-12-24 太化南厂基坑支护实测
// 反馈 6.1：正文出现「按用户 2026-12-24 确认口径编制」「施工方案版本1222」「原归纳
// 底稿仅作过程资料」，用户两次指出——本次最严重的交付质量事故）。longdoc_verify
// provenance 的 tone=true 与 md_validate 的 checks=[tone] 共用这一份。投标文件里的
// 「我方 / 本单位 / 我公司」是正常称谓，不在表内；命中恒带位置与上下文，由人判。
// 2026-12-26 夜间自进化批（fbmy49k0c5-0）：施工/验收行业的正式术语不收——「施工
// 过程资料」「竣工验收资料」「接收（书面）确认意见」是行业正式叫法，此前整词命中
// 7 处全是此类（土壤类投标方案实测）。「确认口径/已确认口径/内部口径」的沟通过程
// 语感仍在；真要放行个别行，md_validate 的 tone 现在带 allow_tone 短语参数。
var LdvTonePatterns = []LdvTonePattern{
	// 只收「沟通过程」语感的组合：「满足用户要求」「用户反馈的问题」是正式表述，不收。
	{"内部称谓·用户", `按用户|经用户.{0,8}(确认|同意|要求)|与用户.{0,6}(沟通|确认|对接|商定)|向用户.{0,6}(确认|说明|汇报)|告知用户|用户.{0,10}(确认意见|确认口径|意见如下|反馈意见)`},
	{"内部称谓·对话", `本助手|AI ?助手|本次对话|会话中`},
	{"确认过程", `已确认口径|确认口径|内部口径|口径确认`},
	{"过程稿", `底稿|过程稿|归纳稿|工作稿|归纳仅作`},
	{"内部版本代号", `版本\s*\d{3,4}|版\s*\d{4}`},
	{"修改过程", `本次修改|本次调整|本次更新|本次删除|已删除|绘制与说明|已按要求(修改|调整)`},
}

type LdvTonePattern struct {
	Label string
	Re    string
}

var ldvToneRes = func() []struct {
	Label string
	Re    *regexp.Regexp
} {
	out := make([]struct {
		Label string
		Re    *regexp.Regexp
	}, 0, len(LdvTonePatterns))
	for _, p := range LdvTonePatterns {
		out = append(out, struct {
			Label string
			Re    *regexp.Regexp
		}{p.Label, regexp.MustCompile(p.Re)})
	}
	return out
}()

// ToneMatches 在一个文本块里找内部口吻词，返回（标签，命中原文，块内字节起点）。
// officetools.md_validate 的 tone 组与 provenance 共用（词表单一事实源）。
func ToneMatches(text string) [][3]any {
	var out [][3]any
	for _, p := range ldvToneRes {
		for _, loc := range p.Re.FindAllStringIndex(text, -1) {
			out = append(out, [3]any{p.Label, text[loc[0]:loc[1]], loc[0]})
		}
	}
	return out
}

// ldvDefaultPlaceholders docx 占位残留默认词（外加调用方自定义）。
var ldvDefaultPlaceholders = []string{"图片加载失败", "TODO", "【待补充】", "【占位"}

// ldvBand ink 采样条带（y 比例 0-1）；缺省带来自 ink_color.py 实战取位。
type ldvBand struct {
	Label  string  `json:"label"`
	Top    float64 `json:"top"`
	Bottom float64 `json:"bottom"`
}

var ldvDefaultBands = []ldvBand{
	{"页眉", 0.04, 0.07}, {"标题行", 0.093, 0.115}, {"正文上", 0.135, 0.16},
	{"正文中", 0.30, 0.33}, {"页脚", 0.93, 0.97},
}

// ldvParams 四门共用入参（解耦形态：字段按 action 取用）。
type ldvParams struct {
	Action       string    `json:"action"`
	Path         string    `json:"path"`
	Paths        []string  `json:"paths"`
	Docx         string    `json:"docx"`
	PNG          string    `json:"png"`
	Page         int       `json:"page"` // ink：docx 直入时渲染的页码（1-based，缺省 1）
	Bands        []ldvBand `json:"bands"`
	Forbidden    []string  `json:"forbidden"`
	Keys         []string  `json:"keys"`
	BadKeys      []string  `json:"bad_keys"`
	ExpectFigs   *int      `json:"expect_figs"`
	ExpectTabs   *int      `json:"expect_tabs"`
	Placeholders []string  `json:"placeholders"`
	Required     []string  `json:"required"`      // provenance：现行口径必备词（缺一 fail）
	Allow        []string  `json:"allow"`         // provenance：允许语境（命中所在分句含其一=不计）
	Tone         bool      `json:"tone"`          // provenance：扫内部口吻/过程口径词（LdvTonePatterns）
	DetailFile   string    `json:"detail_file"`   // layout：逐条明细落盘路径（可选；同类硬伤聚合成行后，逐条页码与数值全量写这里）
	PDF          string    `json:"pdf"`           // tables：可选——已渲染好的 PDF（给了直接读文字层免渲染；缺省 docx 内部转临时 PDF）
	ScopeChapter bool      `json:"scope_chapter"` // chapter/provenance：整册 docx 按本章标题切片对账（fbmyab80ki-0：整册校样里其他章的图片/占位词不再计入本章）
	// anchor 本次调用的会话工作区锚（Execute 里从 args 推，2026-12-26 审计 B6）；
	// 非入参字段（无 json 标签，Unmarshal 恒零值）。
	anchor longdocAnchor
}

type longdocVerifyTool struct{}

func (longdocVerifyTool) Name() string   { return "longdoc_verify" }
func (longdocVerifyTool) ReadOnly() bool { return true }

func (longdocVerifyTool) Description() string {
	return "方案档专属交付验证（只读、确定性、零 LLM；技术标实测验证体系工具化）。七门：chapter=单章验收（题注↔引用↔章末索引三方同步+图引存在性+docx 内嵌图 md5 逐一比对+占位残留+禁用词否定语境排除+口径词计数）；cross=跨章核查（图表编号跨章唯一+引用↔题注并集对账+跨章引用语义初筛〔引用句↔被引标题 bigram 重合，低重合=引用错表高疑标记，不判 fail〕+禁用词全册+口径词×各章出现矩阵+各章字数）；book=整册终验（docx 内嵌数/占位文本/章标题在册/styles.xml 颜色字号字面量读数〔只列在用标题样式〕/红字占位残留/页眉页脚域/分节数/源 md 完整）；ink=渲染页像素判色（doc_render 出图后暗部平均色，饱和度差>25 判彩色——标题改色是否真生效用它）；layout=版面机检（空白页/墨覆盖两口径〔整页面积与已占用版面分母同给〕/图片有效 ppi/文本越界 bbox/稀疏页 warn）；provenance=口径纯度门（禁用词/旧口径词/必备词对成册交付全文层扫描：docx 正文含表格+页眉+页脚、pdf 逐页文本；图内文字不在文本层，由技能纪律承接）；tables=表格完整性门（docx 正文表格逐表逐行逐格 ↔ 渲染 PDF 文字层去空白字符二元组覆盖率对账——整行丢失=缺行硬伤 fail、单格缺失或不确定=缺格 warn；可选 pdf= 直给已渲染件免渲染）。期望图表数/禁用词/口径词等项目耦合项全部调用时传参。清单结构机检另有 longdoc_manifest check；编号撞号跳号单章内形态用 md_validate（paths 多文件=全册并集对账）。"
}

func (longdocVerifyTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object","required":["action"],
"properties":{
  "action":{"type":"string","enum":["chapter","cross","book","ink","layout","provenance","tables"],"description":"chapter=单章验收；cross=跨章核查；book=整册终验；ink=像素判色（png 或 docx 直入，内部渲染页图）；layout=版面机检（空白页/墨覆盖两口径/图片有效dpi/文本越界/稀疏页——docx 或 pdf 输入）；provenance=口径纯度（禁用词/旧口径词/必备词对 docx 正文+页眉+页脚或 pdf 逐页文本层全扫；逐段匹配不跨段拼接，命中带位置与前后文；tone=true 扫内部口吻与过程口径词）；tables=表格完整性（docx 表格逐行逐格 ↔ 渲染 PDF 文字层去空白字符二元组覆盖率对账——整行丢失=缺行 fail、单格缺失=warn；可选 pdf= 直给免渲染）"},
  "path":{"type":"string","description":"chapter：章节 md 路径；layout：也可用它指 docx 文件（与 docx 二选一）"},
  "paths":{"type":"array","items":{"type":"string"},"description":"cross/book：md 清单（book=各章源文件，用于章标题在册与源文件完整）"},
  "docx":{"type":"string","description":"chapter/book/layout/tables：docx 输入（chapter=单章导出件，book=整册，layout=版面机检对象，tables=表格对账对象）"},
  "png":{"type":"string","description":"ink：页 PNG 路径（可选；给了直用）"},
  "pdf":{"type":"string","description":"tables：可选——已渲染好的 PDF（给了直接读其文字层免渲染）；缺省把 docx 内部转临时 PDF 再取逐页文本"},
  "page":{"type":"integer","description":"ink：docx 直入时渲染的页码（1-based，缺省 1）"},
  "bands":{"type":"array","items":{"type":"object","properties":{"label":{"type":"string"},"top":{"type":"number"},"bottom":{"type":"number"}}},"description":"ink：水平采样条带（y 比例 0-1）；缺省 页眉/标题行/正文两段/页脚"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——path/docx/png/paths 写相对路径时用它作锚（与 longdoc_build 同口径，2026-12-26 审计 B6：模型按 build 的口径带了 workspace 却在 verify 里不生效）；不给且推不出时相对路径按旁车启动根解析（读语义：根不对=「不存在」，不会写错地方）"},
  "forbidden":{"type":"array","items":{"type":"string"},"description":"禁用词（真命中计 fail；前 30 字含否定语境——不以/避免/禁止/不得等——不计）"},
  "keys":{"type":"array","items":{"type":"string"},"description":"口径词（各文件出现次数矩阵，只报不判）"},
  "bad_keys":{"type":"array","items":{"type":"string"},"description":"旧口径残留词（出现即 fail；逐段匹配不跨段拼接，命中回执带位置与前后文）"},
	"allow":{"type":"array","items":{"type":"string"},"description":"provenance：允许语境（白名单）。允许短语本身含命中词=短语级放行，只放行落在该短语里的命中（排桩 只许出现在「带排桩方案比选图」里：allow=[\"带排桩方案比选图\"]，别处的 排桩 照报）；允许短语不含命中词=语境级放行，命中所在分句含它即不计"},
  "tone":{"type":"boolean","description":"provenance：扫内部口吻与过程口径词（按用户…确认/确认意见/已确认口径/底稿/过程稿/版本1222/本次修改/已删除 等）——正式交付里出现即 fail，带位置与上下文；交稿前必开"},
  "required":{"type":"array","items":{"type":"string"},"description":"provenance：现行口径必备词（正文/表格/页眉/页脚全文层缺一 fail，如现行成本版本号）"},
  "expect_figs":{"type":"integer","description":"chapter：期望图题注数（缺省只查连续性与对账不查总数）"},
  "expect_tabs":{"type":"integer","description":"chapter：期望表题注数"},
  "placeholders":{"type":"array","items":{"type":"string"},"description":"docx 占位残留词（默认 图片加载失败/TODO/【待补充】/【占位）"},
  "detail_file":{"type":"string","description":"可选（layout）：逐条明细落盘路径——大册同类硬伤（空白页/文本越界等）在回执里聚合成一行后，逐条页码与数值全量写这个文件，回执给路径。相对路径按会话工作区解析（锚=workspace 或 docx 所在工作区），推不出工作区即不落盘并在回执注明"},
  "scope_chapter":{"type":"boolean","description":"chapter/provenance：整册 docx 按本章切片对账——drawing/占位词/口径词只统计本章标题段到下一个一级标题段（章标题取源 md 一级标题 # ，其他章的图片与【待补】不再计入本章）。适用：拿全册校样验单章（此前要另建临时单章目录重出 docx）。chapter 的 md5 对照仍对全册媒体；provenance 切片模式下页眉页脚不扫（整册层）"}
}
}`)
}

// ldvAnchorFromArgs 从调用参数推会话工作区锚（2026-12-26 审计 B6）：显式
// workspace > docx/png/path/paths/pdf 里第一个能推出工作区的绝对路径。verify 的
// 入参里没有别的文件类参数（bands/词表都不是路径），keys 就这五个。
func ldvAnchorFromArgs(args json.RawMessage) longdocAnchor {
	return longdocCallAnchor(args, "docx", "png", "path", "paths", "pdf")
}

// ReadTarget 主读目标（访问策略面）：按 action 取 path/docx/png/paths[0]。
func (longdocVerifyTool) ReadTarget(args json.RawMessage) (string, bool) {
	var p ldvParams
	if err := json.Unmarshal(args, &p); err != nil {
		return "", false
	}
	primary := ""
	switch p.Action {
	case "chapter":
		primary = p.Path
	case "cross":
		if len(p.Paths) > 0 {
			primary = p.Paths[0]
		}
	case "book":
		primary = p.Docx
	case "ink":
		primary = p.PNG
		if strings.TrimSpace(primary) == "" {
			primary = p.Docx // docx 直入（V5：内部渲染）
		}
	case "layout":
		primary = p.Docx
		if strings.TrimSpace(primary) == "" {
			primary = p.Path // 模型按直觉给 layout 传 path：收作 docx 别名（2026-12-09 反馈 fb1796307448098503700-1，此前被报成 path access denied）
		}
	case "provenance":
		primary = p.Docx
		if strings.TrimSpace(primary) == "" {
			primary = p.Path
		}
	case "tables":
		primary = p.Docx // pdf= 是可选的渲染替代腿，主读对象恒是 docx
	}
	if strings.TrimSpace(primary) == "" {
		return "", false
	}
	// 相对路径按锚解析（workspace 在时生效）；锚推不出退回启动根（读语义）。
	abs, err := ldvAnchorFromArgs(args).resolveRead(primary, "path")
	if err != nil {
		return "", false
	}
	return abs, true
}

func (t longdocVerifyTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p ldvParams
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("longdoc_verify 参数解析失败: %w", err)
	}
	// 路径锚（2026-12-26 审计 B6）：workspace 在时相对路径按锚解析——此前 verify
	// 各门无视 workspace、恒锚启动根，模型按 longdoc_build 的口径带了 workspace
	// 却不生效。
	p.anchor = ldvAnchorFromArgs(args)
	switch p.Action {
	case "chapter":
		if strings.TrimSpace(p.Path) == "" {
			return "", fmt.Errorf("chapter 门需要 path（章节 md）")
		}
		return t.runChapter(&p)
	case "cross":
		if len(p.Paths) == 0 {
			return "", fmt.Errorf("cross 门需要 paths（≥2 个章节 md 才有跨章意义）")
		}
		return t.runCross(&p)
	case "book":
		if strings.TrimSpace(p.Docx) == "" {
			return "", fmt.Errorf("book 门需要 docx（整册文件）")
		}
		return t.runBook(&p)
	case "ink":
		// ink 支持 docx 直入，内部走同一 docmd 渲染链（docx→PDF→页 PNG），与
		// layout 门同款；给 png= 则直用。判色是确定性像素判定，不依赖视觉模型读图。
		if strings.TrimSpace(p.PNG) == "" {
			src := strings.TrimSpace(p.Docx)
			if src == "" {
				return "", fmt.Errorf("ink 门需要 png=<页 PNG> 或 docx=<docx 文件>（本版本由工具内部渲染页图）")
			}
			abs, rerr := p.anchor.resolveRead(src, "docx")
			if rerr != nil {
				return "", rerr
			}
			pdfPath := abs
			cleanupPDF := ""
			if strings.ToLower(filepath.Ext(abs)) != ".pdf" {
				tmp, terr := os.CreateTemp("", "gaea-ink-*.pdf")
				if terr != nil {
					return "", terr
				}
				cleanupPDF = tmp.Name()
				_ = tmp.Close()
				defer func() { _ = os.Remove(cleanupPDF) }()
				if cerr := docmd.ConvertToPdfFile(abs, cleanupPDF); cerr != nil {
					return "", fmt.Errorf("ink 门 docx→PDF 渲染失败: %w", cerr)
				}
				pdfPath = cleanupPDF
			}
			page := p.Page
			if page <= 0 {
				page = 1
			}
			pngDir, terr := os.MkdirTemp("", "gaea-ink-page")
			if terr != nil {
				return "", terr
			}
			defer func() { _ = os.RemoveAll(pngDir) }()
			// 页码区间（2026-12-26 审计 B2）：RenderPDFPageRange 的 first/last 是
			// **1-based 含端点**——此前传 page-1 当首页，page=3 时渲染 2~3 页、
			// pngs[0] 是第 2 页，判色的是错页（默认 page=1 碰巧正确，page≥2 全错
			// 且无任何提示）。
			pngs, rerr := ldvRenderPageRange(ctx, pdfPath, filepath.Join(pngDir, "page"), 110, page, page)
			if rerr != nil {
				return "", fmt.Errorf("ink 门渲染第 %d 页失败: %w", page, rerr)
			}
			if len(pngs) == 0 {
				return "", fmt.Errorf("ink 门渲染第 %d 页无输出（页码越界？）", page)
			}
			p.PNG = pngs[0]
		}
		return t.runInk(&p)
	case "layout":
		if strings.TrimSpace(p.Docx) == "" {
			p.Docx = p.Path // path 别名与 ReadTarget 同口径
		}
		if strings.TrimSpace(p.Docx) == "" {
			return "", fmt.Errorf("layout 门需要 docx=<docx 文件路径>（工作区内相对/绝对路径均可；path= 也收）")
		}
		return t.runLayout(ctx, &p)
	case "provenance":
		return t.runProvenance(&p)
	case "tables":
		if strings.TrimSpace(p.Docx) == "" {
			return "", fmt.Errorf("tables 门需要 docx=<整册或章节 docx>（可选 pdf=<已渲染 PDF> 免渲染）")
		}
		return t.runTables(&p)
	default:
		return "", fmt.Errorf("未知 action %q（chapter/cross/book/ink/layout/provenance/tables）", p.Action)
	}
}

// ldvReceipt 回执聚合器。
type ldvReceipt struct {
	lines  []string
	issues []string
	// 2026-12-27 回执聚合批（layout 门）：同类硬伤聚合成一行后，正文不再逐条
	// 刷屏，「验证未通过」段也改按规则给计数（summaryRules 非空即启用），不再
	// 把逐条内容原样重复一遍。其它门不登记 summaryRules，汇总行为不变。
	summaryRules []string
	detailPath   string // layout：逐条明细文件落点（detail_file 给了且写成功时非空）
}

func (r *ldvReceipt) line(format string, a ...any) {
	r.lines = append(r.lines, "  "+fmt.Sprintf(format, a...))
}
func (r *ldvReceipt) fail(format string, a ...any) {
	msg := fmt.Sprintf(format, a...)
	r.issues = append(r.issues, msg)
	r.lines = append(r.lines, "  ✗ "+msg)
}

// failRule 记一条（聚合后的）硬伤行，同时在汇总段登记规则级计数——「空白页
// 99 处」这样的规则口径。layout 门全部硬伤走这里。
func (r *ldvReceipt) failRule(ruleText, summaryRule string) {
	r.issues = append(r.issues, ruleText)
	r.lines = append(r.lines, "  ✗ "+ruleText)
	r.summaryRules = append(r.summaryRules, summaryRule)
}

func (r *ldvReceipt) String(title string) string {
	var b strings.Builder
	b.WriteString(title + "\n")
	b.WriteString(strings.Join(r.lines, "\n"))
	b.WriteString("\n")
	if len(r.issues) > 0 {
		if len(r.summaryRules) > 0 {
			// 聚合模式（layout 门）：逐条内容正文已列（明细可另落 detail_file），
			// 汇总只给规则级计数，不重复。
			fmt.Fprintf(&b, "✗ 验证未通过（修复后重跑本工具确认清零）——%s\n", strings.Join(r.summaryRules, "；"))
			if r.detailPath != "" {
				fmt.Fprintf(&b, "  逐条明细已落文件：%s\n", r.detailPath)
			}
			return b.String()
		}
		fmt.Fprintf(&b, "✗ 验证未通过 %d 项（修复后重跑本工具确认清零）：\n", len(r.issues))
		for _, is := range r.issues {
			b.WriteString("  - " + is + "\n")
		}
		return b.String()
	}
	b.WriteString("✓ 全部通过\n")
	return b.String()
}

// ldvNormSeg 编号段归一（–/— → -）。
func ldvNormSeg(s string) string {
	s = strings.ReplaceAll(s, "–", "-")
	return strings.ReplaceAll(s, "—", "-")
}

// ── chapter：单章四对账 ─────────────────────────────────────────────────────

func (t longdocVerifyTool) runChapter(p *ldvParams) (string, error) {
	mdPath, err := p.anchor.resolveRead(p.Path, "path")
	if err != nil {
		return "", err
	}
	raw, err := os.ReadFile(mdPath)
	if err != nil {
		return "", fmt.Errorf("读取章节失败: %w", err)
	}
	text := ldvNormSeg(string(raw))
	r := &ldvReceipt{}
	r.line("验收：%s（%d 字节，%d 汉字，%d 行）", mdPath, len(raw),
		len(ldvHanRe.FindAllString(text, -1)), strings.Count(text, "\n")+1)

	// ① 题注↔引用↔章末索引三方对账（索引区/题注行不算正文引用）。
	captions := map[string]int{} // key→行号（1-based）
	captionOrder := []string{}
	lines := strings.Split(text, "\n")
	indexZone := -1
	for i, ln := range lines {
		if indexZone < 0 && strings.HasPrefix(strings.TrimSpace(ln), "#") && ldvIndexHeadingRe.MatchString(ln) {
			indexZone = i
		}
		if m := ldvCaptionRe.FindStringSubmatch(strings.TrimSpace(ln)); m != nil {
			k := m[1] + m[2] + "-" + m[3]
			if prev, dup := captions[k]; dup {
				r.fail("题注撞号：%s（L%d 与 L%d）", k, prev, i+1)
			} else {
				captions[k] = i + 1
				captionOrder = append(captionOrder, k)
			}
		}
	}
	refs := map[string][]int{}
	for i, ln := range lines {
		if indexZone >= 0 && i >= indexZone {
			continue
		}
		if ldvCaptionRe.MatchString(strings.TrimSpace(ln)) {
			continue
		}
		for _, m := range ldvRefRe.FindAllStringSubmatch(ln, -1) {
			refs[m[1]+m[2]+"-"+m[3]] = append(refs[m[1]+m[2]+"-"+m[3]], i+1)
		}
	}
	nFig, nTab := 0, 0
	for _, k := range captionOrder {
		if strings.HasPrefix(k, "图") {
			nFig++
		} else {
			nTab++
		}
	}
	ldvContinuity(r, captions, captionOrder)
	r.line("[1] 题注 图 %d、表 %d；正文引用 图 %d 种、表 %d 种", nFig, nTab,
		ldvCountPrefix(refs, "图"), ldvCountPrefix(refs, "表"))
	if p.ExpectFigs != nil && *p.ExpectFigs != nFig {
		r.fail("图题注 %d ≠ 期望 %d", nFig, *p.ExpectFigs)
	}
	if p.ExpectTabs != nil && *p.ExpectTabs != nTab {
		r.fail("表题注 %d ≠ 期望 %d", nTab, *p.ExpectTabs)
	}
	// 引用二分：本章号引用=严格对账；跨章引用（引其他章的表/图）本章无法
	// 裁决——列信息不判 fail，对账责任在 cross 门（全册题注并集裁决）。
	localChapters := map[string]bool{}
	for _, k := range captionOrder {
		runes := []rune(k)
		var ch int
		if n, err := fmt.Sscanf(string(runes[1:]), "%d", &ch); err == nil && n == 1 {
			localChapters[string(runes[0])+fmt.Sprint(ch)] = true
		}
	}
	localRefs, crossRefs := map[string][]int{}, map[string][]int{}
	for k, at := range refs {
		runes := []rune(k)
		isLocal := false
		if len(runes) >= 3 {
			var ch int
			if n, err := fmt.Sscanf(string(runes[1:]), "%d", &ch); err == nil && n == 1 {
				isLocal = localChapters[string(runes[0])+fmt.Sprint(ch)]
			}
		}
		if isLocal {
			localRefs[k] = at
		} else {
			crossRefs[k] = at
		}
	}
	for k, at := range localRefs {
		if _, ok := captions[k]; !ok {
			r.fail("孤立引用：正文引 %s（L%v）但本章无此题注", k, at)
		}
	}
	if len(crossRefs) > 0 {
		keys := make([]string, 0, len(crossRefs))
		for k := range crossRefs {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		r.line("[1+] 跨章引用 %d 种（%s…）——本章不裁决，对账走 cross 门全册并集", len(crossRefs), strings.Join(keys[:min(3, len(keys))], "、"))
	}
	for _, k := range captionOrder {
		if _, ok := refs[k]; !ok {
			r.line("[1+] 题注 %s 本章正文未引用（可能被其他章引用——严格判定走 cross 门并集）", k)
		}
	}
	if indexZone >= 0 {
		idxSet := map[string]bool{}
		for i := indexZone; i < len(lines); i++ {
			if m := ldvIndexRowRe.FindStringSubmatch(lines[i]); m != nil {
				idxSet[m[1]+m[2]+"-"+m[3]] = true
			}
		}
		for _, k := range captionOrder {
			if !idxSet[k] {
				r.fail("章末索引缺条目：%s", k)
			}
		}
		for k := range idxSet {
			if _, ok := captions[k]; !ok {
				r.fail("章末索引多出正文没有的条目：%s", k)
			}
		}
		r.line("[1+] 章末图表索引 %d 条与题注对账", len(idxSet))
	} else {
		r.line("[1+] 无章末图表索引（按项目约定决定是否补——索引与题注同源）")
	}

	// ② 图引存在性（相对路径按章节目录解析；缺失=导出必然缺图）。
	chDir := filepath.Dir(mdPath)
	imgRefs := []string{}
	for _, m := range ldvImageRe.FindAllStringSubmatch(text, -1) {
		imgRefs = append(imgRefs, strings.TrimSpace(m[1]))
	}
	for _, ref := range imgRefs {
		if strings.HasPrefix(ref, "http://") || strings.HasPrefix(ref, "https://") {
			r.fail("图引是外链（导出链不拉取）：%s", ref)
			continue
		}
		img := ref
		if !filepath.IsAbs(img) {
			img = filepath.Join(chDir, ref)
		}
		if _, serr := os.Stat(img); serr != nil {
			r.fail("图引文件缺失：%s（按 %s 解析）", ref, img)
		}
	}
	r.line("[2] 图引 %d 处（相对 %d）；缺失见上", len(imgRefs), ldvCountRelative(imgRefs))

	// ③ docx 对照（给了才跑）：内嵌 md5 逐一比对+drawing 对账+占位残留。
	if strings.TrimSpace(p.Docx) != "" {
		dxPath, derr := p.anchor.resolveRead(p.Docx, "docx")
		if derr != nil {
			return "", derr
		}
		media, drawing, docText, zerr := ldvDocxFacts(dxPath)
		if zerr != nil {
			return "", fmt.Errorf("docx 读取失败: %w", zerr)
		}
		// scope_chapter（fbmyab80ki-0）：整册校样对单章——drawing/占位词只看本章
		// 切片（其他章的图片与【待补】不再计入本章）；md5 对照不动（本章源图须
		// 在整册媒体里，方向本来就是本章→全册）。
		if p.ScopeChapter {
			title := ""
			for _, ln := range lines {
				ln = strings.TrimSpace(ln)
				if strings.HasPrefix(ln, "# ") {
					title = strings.TrimSpace(strings.TrimPrefix(ln, "# "))
					break
				}
			}
			if title == "" {
				return "", fmt.Errorf("scope_chapter 需要源 md 有一级标题（# 行）——整册 docx 按它定位本章")
			}
			slice, ok, note := ldvChapterRawSlice(dxPath, title)
			if !ok {
				return "", fmt.Errorf("scope_chapter 切片失败：%s", note)
			}
			drawing = strings.Count(slice, "<w:drawing")
			docText = ldvStripTags(slice)
			r.line("[3] 整册 docx 按本章切片对账（%s）：drawing %d；md5 对照仍对全册媒体", note, drawing)
		}
		bad := 0
		for _, ref := range imgRefs {
			img := ref
			if !filepath.IsAbs(img) {
				img = filepath.Join(chDir, ref)
			}
			b, ferr := os.ReadFile(img)
			if ferr != nil {
				continue // 缺失已由 ② 报
			}
			sum := md5.Sum(b)
			if !media[hex.EncodeToString(sum[:])] {
				bad++
			}
		}
		r.line("[3] docx：内嵌媒体 %d、drawing %d；源图 md5 不符 %d（create_docx 原样内嵌口径）",
			len(media), drawing, bad)
		if bad > 0 {
			r.fail("docx 内嵌图与源文件 md5 不符 %d 处（导出件不是当前源图，重出）", bad)
		}
		if drawing != len(imgRefs) {
			r.fail("docx drawing %d ≠ 图引 %d", drawing, len(imgRefs))
		}
		ldvPlaceholders(r, docText, p.Placeholders)
	} else {
		r.line("[3] 未给 docx（单章 md 验收；导出后再跑可加 docx 对照）")
	}

	// ④ 禁用词（否定语境排除）+口径词+旧口径残留。
	ldvWordChecks(r, text, p.Forbidden, p.Keys, p.BadKeys)
	return r.String("longdoc_verify · chapter"), nil
}

// ldvContinuity 同 kind+章内序号 1..max 连续（跳号点名缺口）。
func ldvContinuity(r *ldvReceipt, captions map[string]int, order []string) {
	type seg struct{ no int }
	groups := map[string][]seg{}
	var gorder []string
	for _, k := range order {
		runes := []rune(k)
		if len(runes) < 3 {
			continue
		}
		var ch, no int
		// rune 切片：首 rune 是 图/表，其余形如 "3-1"。字节切片会把多字节
		// 汉字劈开（图=3 字节，k[1:] 是乱码前缀——实测踩过）。
		if _, err := fmt.Sscanf(string(runes[1:]), "%d-%d", &ch, &no); err != nil {
			continue
		}
		g := string(runes[0]) + fmt.Sprint(ch)
		if _, ok := groups[g]; !ok {
			gorder = append(gorder, g)
		}
		groups[g] = append(groups[g], seg{no})
	}
	for _, g := range gorder {
		maxNo, seen := 0, map[int]bool{}
		for _, s := range groups[g] {
			if s.no > maxNo {
				maxNo = s.no
			}
			seen[s.no] = true
		}
		for i := 1; i <= maxNo; i++ {
			if !seen[i] {
				r.fail("%s 章内跳号：缺 %s-%d（现有 1..%d）", g, g, i, maxNo)
			}
		}
	}
}

func ldvCountPrefix(refs map[string][]int, prefix string) int {
	n := 0
	for k := range refs {
		if strings.HasPrefix(k, prefix) {
			n++
		}
	}
	return n
}

func ldvCountRelative(refs []string) int {
	n := 0
	for _, r := range refs {
		if !filepath.IsAbs(r) && !strings.HasPrefix(r, "http://") && !strings.HasPrefix(r, "https://") {
			n++
		}
	}
	return n
}

// ldvPlaceholders docx 正文占位残留（默认词+自定义词）。
func ldvPlaceholders(r *ldvReceipt, docText string, extra []string) {
	words := append([]string{}, ldvDefaultPlaceholders...)
	words = append(words, extra...)
	found := 0
	for _, w := range words {
		if n := strings.Count(docText, w); n > 0 {
			r.fail("docx 正文残留「%s」%d 处", w, n)
			found += n
		}
	}
	if found == 0 {
		r.line("[3+] 占位残留 0（默认词+%d 自定义词）", len(extra))
	}
}

// ldvWordChecks 禁用词（否定语境排除）+口径词计数+旧口径残留。
func ldvWordChecks(r *ldvReceipt, text string, forbidden, keys, badKeys []string) {
	for _, w := range forbidden {
		hits, excluded := 0, 0
		for _, at := range ldvAllIndexes(text, w) {
			if ldvNegContext(text, at) {
				excluded++
				continue
			}
			hits++
		}
		if hits+excluded > 0 {
			r.line("[4] 禁用词「%s」：真命中 %d（否定语境排除 %d）", w, hits, excluded)
		}
		if hits > 0 {
			r.fail("禁用词「%s」真命中 %d 次", w, hits)
		}
	}
	for _, k := range keys {
		r.line("[4] 口径词「%s」出现 %d 次", k, strings.Count(text, k))
	}
	for _, b := range badKeys {
		if n := strings.Count(text, b); n > 0 {
			r.fail("旧口径残留「%s」%d 处", b, n)
		}
	}
}

// ldvClauseDelims 分句边界（标点、制表符、换行）。词表的否定语境与白名单都只在
// 分句之内生效。
const ldvClauseDelims = "。；！？\t\n，、："

// ldvClauseBefore 命中词所在分句里、命中之前的那段文字（最多回看 30 字）。
func ldvClauseBefore(text string, byteAt int) string {
	rs := []rune(text[:byteAt])
	i := len(rs)
	for i > 0 && !strings.ContainsRune(ldvClauseDelims, rs[i-1]) {
		i--
	}
	if len(rs)-i > 30 {
		i = len(rs) - 30
	}
	return string(rs[i:])
}

// ldvNegContext 命中词所在分句（命中之前）是否含否定语境前缀。
func ldvNegContext(text string, byteAt int) bool {
	ctx := ldvClauseBefore(text, byteAt)
	for _, n := range ldvNegPrefixes {
		if strings.Contains(ctx, n) {
			return true
		}
	}
	return false
}

func ldvAllIndexes(s, sub string) []int {
	var out []int
	for i := 0; ; {
		j := strings.Index(s[i:], sub)
		if j < 0 {
			return out
		}
		out = append(out, i+j)
		i += j + len(sub)
	}
}

// ldvDocxFacts 打开 docx：media md5 集、document.xml 的 drawing 数、去标签正文。
func ldvDocxFacts(path string) (map[string]bool, int, string, error) {
	zr, err := zip.OpenReader(path)
	if err != nil {
		return nil, 0, "", err
	}
	defer func() { _ = zr.Close() }()
	media := map[string]bool{}
	doc := ""
	for _, f := range zr.File {
		switch {
		case strings.HasPrefix(f.Name, "word/media/"):
			if rc, oerr := f.Open(); oerr == nil {
				b, _ := io.ReadAll(rc)
				_ = rc.Close()
				sum := md5.Sum(b)
				media[hex.EncodeToString(sum[:])] = true
			}
		case f.Name == "word/document.xml":
			if rc, oerr := f.Open(); oerr == nil {
				b, _ := io.ReadAll(rc)
				_ = rc.Close()
				doc = string(b)
			}
		}
	}
	return media, strings.Count(doc, "<w:drawing"), ldvStripTags(doc), nil
}

var ldvTagRe = regexp.MustCompile(`<[^>]+>`)

func ldvStripTags(s string) string { return ldvTagRe.ReplaceAllString(s, "") }

// ── cross：跨章核查 ─────────────────────────────────────────────────────────

func (t longdocVerifyTool) runCross(p *ldvParams) (string, error) {
	type chText struct {
		base string
		text string
	}
	var chs []chText
	for _, raw := range p.Paths {
		abs, err := p.anchor.resolveRead(raw, "paths")
		if err != nil {
			return "", err
		}
		b, err := os.ReadFile(abs)
		if err != nil {
			return "", fmt.Errorf("读取 %s 失败: %w", raw, err)
		}
		chs = append(chs, chText{filepath.Base(abs), ldvNormSeg(string(b))})
	}
	r := &ldvReceipt{}
	// ① 图表编号跨章唯一 + 全册引用↔题注并集双向对账（chapter 门不裁决的
	// 跨章引用与仅被他章引用的题注，在这里闭合）。
	seen := map[string]string{}
	capTitle := map[string]string{} // 题注 key → 题注行全文（语义初筛用）
	allNums := 0
	unionRefs := map[string]string{} // 引用 key → 首现文件
	for _, c := range chs {
		indexZone := false
		for _, ln := range strings.Split(c.text, "\n") {
			trimmed := strings.TrimSpace(ln)
			if strings.HasPrefix(trimmed, "#") && ldvIndexHeadingRe.MatchString(ln) {
				indexZone = true
			}
			if m := ldvCaptionRe.FindStringSubmatch(trimmed); m != nil {
				k := m[1] + m[2] + "-" + m[3]
				allNums++
				if prev, dup := seen[k]; dup {
					r.fail("图表编号跨章重复：%s（%s 与 %s）", k, prev, c.base)
				} else {
					seen[k] = c.base
					capTitle[k] = trimmed
				}
				continue
			}
			if indexZone {
				continue // 索引区不算正文引用
			}
			for _, m := range ldvRefRe.FindAllStringSubmatch(ln, -1) {
				k := m[1] + m[2] + "-" + m[3]
				if _, ok := unionRefs[k]; !ok {
					unionRefs[k] = c.base
				}
			}
		}
	}
	r.line("[1] 图表编号共 %d 个，重复 %d", allNums, len(r.issues))
	for k, where := range unionRefs {
		if _, ok := seen[k]; !ok {
			r.fail("孤立引用（全册并集）：%s 引用 %s 但全册无此题注", where, k)
		}
	}
	for k := range seen {
		if _, ok := unionRefs[k]; !ok {
			r.fail("题注全册未被引用：%s", k)
		}
	}
	r.line("[1+] 引用↔题注并集对账：引用 %d 种、题注 %d 个", len(unionRefs), len(seen))
	// ①半 语义初筛（2026-11-21 反馈 P0-3）：「引用错表」=编号存在/连续/对账齐
	// 但被引内容已换（并行子代理沿用重排前旧号）——三道存在性门全绿仍漏。对每处
	// 跨章引用输出被引标题+引用句上下文+汉字 bigram 重合初筛；低重合=标记请核对
	// （不判 fail——初筛有误报率，裁决留给人/AI 复核）。
	type crossRefCase struct {
		key, file, seg string
	}
	var crossRefs []crossRefCase
	for _, c := range chs {
		indexZone := false
		for _, ln := range strings.Split(c.text, "\n") {
			trimmed := strings.TrimSpace(ln)
			if strings.HasPrefix(trimmed, "#") && ldvIndexHeadingRe.MatchString(ln) {
				indexZone = true
			}
			if ldvCaptionRe.MatchString(trimmed) || indexZone {
				continue
			}
			for _, m := range ldvRefRe.FindAllStringSubmatch(ln, -1) {
				k := m[1] + m[2] + "-" + m[3]
				if where, ok := seen[k]; ok && where != c.base {
					crossRefs = append(crossRefs, crossRefCase{k, c.base, ldvRefSentence(ln, m[0])})
				}
			}
		}
	}
	if len(crossRefs) > 0 {
		flagged, passed := 0, 0
		var lines []string
		for _, cr := range crossRefs {
			shared := ldvSharedBigrams(cr.seg, capTitle[cr.key])
			line := fmt.Sprintf("    %s ← %s「%s」 ↔ 被引「%s」", cr.key, cr.file, ldvShort(cr.seg, 42), ldvShort(capTitle[cr.key], 28))
			if len(shared) > 0 {
				passed++
				shown := shared
				if len(shown) > 3 {
					shown = shown[:3]
				}
				lines = append(lines, line+fmt.Sprintf(" 重合%d（%s）", len(shared), strings.Join(shown, "·")))
			} else {
				flagged++
				lines = append(lines, line+" 重合0【低重合·请核对：引用语境与被引标题疑似不符】")
			}
		}
		r.line("[1s] 跨章引用语义初筛：%d 处（重合≥1 过筛 %d、低重合标记 %d，不判 fail）", len(crossRefs), passed, flagged)
		for _, l := range lines {
			r.line("%s", l)
		}
	}
	// ② 禁用词全册（否定语境排除）。
	for _, w := range p.Forbidden {
		tot, exc := 0, 0
		per := map[string]int{}
		for _, c := range chs {
			for _, at := range ldvAllIndexes(c.text, w) {
				if ldvNegContext(c.text, at) {
					exc++
					continue
				}
				tot++
				per[c.base]++
			}
		}
		r.line("[2] 禁用词「%s」全册真命中 %d（否定语境排除 %d）：%s", w, tot, exc, ldvFmtCounts(per))
		if tot > 0 {
			r.fail("禁用词「%s」全册真命中 %d 次", w, tot)
		}
	}
	// ③ 口径词矩阵+旧口径残留。
	if len(p.Keys) > 0 {
		r.line("[3] 口径词 × 各文件出现矩阵：")
		for _, k := range p.Keys {
			per := map[string]int{}
			for _, c := range chs {
				per[c.base] = strings.Count(c.text, k)
			}
			r.line("    %-16s %s", k, ldvFmtCounts(per))
		}
	}
	for _, b := range p.BadKeys {
		for _, c := range chs {
			if n := strings.Count(c.text, b); n > 0 {
				r.fail("「%s」残留于 %s %d 处（旧口径）", b, c.base, n)
			}
		}
	}
	// ④ 各章字数。
	r.line("[4] 各章规模：")
	tot := 0
	for _, c := range chs {
		n := len(ldvHanRe.FindAllString(c.text, -1))
		tot += n
		r.line("    %-30s %6d 汉字", c.base, n)
	}
	r.line("    合计 %d 汉字（%d 文件）", tot, len(chs))
	return r.String("longdoc_verify · cross"), nil
}

// ldvRefSentence 取引用所在的句片段（句读边界 [。；;！？!?] 内含引用词的段，
// 截 60 rune）——语义初筛的引用语境展示。
func ldvRefSentence(ln, ref string) string {
	at := strings.Index(ln, ref)
	if at < 0 {
		return ldvShort(strings.TrimSpace(ln), 60)
	}
	start, end := at, at+len(ref)
	for start > 0 && !strings.ContainsRune("。；;！？!?", rune(ln[start-1])) {
		start--
	}
	for end < len(ln) && !strings.ContainsRune("。；;！？!?", rune(ln[end])) {
		end++
	}
	return ldvShort(strings.TrimSpace(ln[start:end]), 60)
}

// ldvShort 显示截断（rune 边界）。
func ldvShort(s string, n int) string {
	rs := []rune(s)
	if len(rs) <= n {
		return s
	}
	return string(rs[:n]) + "…"
}

// ldvCJKBigrams 汉字 bigram 集合（语义初筛的重合度量——无分词依赖，共享双字
// 词（里程碑/监测/频次）即计重合）。
func ldvCJKBigrams(s string) map[string]bool {
	var cjk []rune
	for _, r := range s {
		if unicode.Is(unicode.Han, r) {
			cjk = append(cjk, r)
		}
	}
	set := make(map[string]bool, len(cjk))
	for i := 0; i+1 < len(cjk); i++ {
		set[string(cjk[i:i+2])] = true
	}
	return set
}

// ldvSharedBigrams 引用句与被引标题的共享 bigram（确定性序输出）。
func ldvSharedBigrams(sentence, title string) []string {
	sb, tb := ldvCJKBigrams(sentence), ldvCJKBigrams(title)
	var shared []string
	for k := range sb {
		if tb[k] {
			shared = append(shared, k)
		}
	}
	sort.Strings(shared)
	return shared
}

func ldvFmtCounts(per map[string]int) string {
	names := make([]string, 0, len(per))
	for k := range per {
		names = append(names, k)
	}
	sort.Strings(names)
	parts := make([]string, 0, len(names))
	for _, k := range names {
		parts = append(parts, fmt.Sprintf("%s=%d", k, per[k]))
	}
	if len(parts) == 0 {
		return "全部 0"
	}
	return strings.Join(parts, " ")
}

// ── book：整册终验 ───────────────────────────────────────────────────────────

func (t longdocVerifyTool) runBook(p *ldvParams) (string, error) {
	dxPath, err := p.anchor.resolveRead(p.Docx, "docx")
	if err != nil {
		return "", err
	}
	media, drawing, docText, zerr := ldvDocxFacts(dxPath)
	if zerr != nil {
		return "", fmt.Errorf("docx 读取失败: %w", zerr)
	}
	r := &ldvReceipt{}
	fi, _ := os.Stat(dxPath)
	size := int64(0)
	if fi != nil {
		size = fi.Size()
	}
	r.line("整册：%s（%.1f MB；内嵌媒体 %d，drawing %d，正文 %d 汉字）",
		dxPath, float64(size)/1024/1024, len(media), drawing,
		len(ldvHanRe.FindAllString(docText, -1)))
	// ① 占位残留。
	ldvPlaceholders(r, docText, p.Placeholders)
	// ② 各章源文件：在盘+章标题（首个一级标题）在整册正文中。
	for _, raw := range p.Paths {
		abs, aerr := p.anchor.resolveRead(raw, "paths")
		if aerr != nil {
			return "", aerr
		}
		b, ferr := os.ReadFile(abs)
		if ferr != nil {
			r.fail("源 md 缺失：%s", raw)
			continue
		}
		title := ""
		for _, ln := range strings.Split(string(b), "\n") {
			ln = strings.TrimSpace(ln)
			if strings.HasPrefix(ln, "# ") {
				title = strings.TrimSpace(strings.TrimPrefix(ln, "# "))
				break
			}
		}
		if title == "" {
			r.fail("%s 无一级标题（清单漂移风险）", filepath.Base(abs))
			continue
		}
		if !strings.Contains(docText, title) {
			// 编号联动（2026-11-24）：docx 标题编号改样式层多级列表后，标题
			// 文字不再携带字面编号——字面全文不中时按裸题名对账。
			bare := longdocStripHeadingNumber(title)
			if bare == "" || !strings.Contains(docText, bare) {
				r.fail("章标题未出现在整册正文：%s（%s）", title, filepath.Base(abs))
			} else {
				r.line("[2] 章标题在册：%s（字面编号已由多级编号引擎取代，按裸题名对账）", bare)
			}
		} else {
			r.line("[2] 章标题在册：%s", title)
		}
	}
	// ③ styles.xml 字面量读数（heading 系颜色/字号/另起页——证据非判定）。
	// 只列正文在用的标题样式；声明了但没引用的（模板默认样式残留）给计数不逐条
	// 列（2026-12-23 太化南厂反馈 5.5：Heading 3~9 全量入列是噪音）。
	usedStyles := ldvUsedParaStyles(dxPath)
	if styles, unused := ldvReadStyles(dxPath, usedStyles); len(styles) > 0 || unused > 0 {
		r.line("[3] 样式表读数（解包字面量，最终事实源——run 级直接格式仍可能覆盖，判色用 ink 门；只列在用标题样式）：")
		for _, s := range styles {
			r.line("    %s", s)
		}
		if unused > 0 {
			r.line("    另有未使用的内置标题样式 %d 个（默认样式残留，不算问题）", unused)
		}
	}
	// ③b 段落级另起页读数（fbmyb6zf8z-0）：章的另起页常是段落级直接格式
	// （w:pPr 里的 pageBreakBefore），样式层读数看不见——只看 [3] 会把「实际
	// 每章起新页」读成「另起页=否」。字面量证据行补上这一层。
	if pb := ldvParaPageBreakReadout(dxPath); pb != "" {
		r.line("    段落级另起页：%s（样式层读数=否时以这里为准——实际分页行为由段落级直接格式决定）", pb)
	}
	// ③c 红字读数（反馈批 2027-01-02）：FF0000 run = <red> 占位红字标记，正式
	// 交付前必须清零——此前只有生成器 warnings 里有这一眼，成册复验时没人看。
	// 字面量读数（warn 不 fail）；N=0 只出计数行。
	if n, paras, rerr := ldvRedTextRuns(dxPath); rerr != nil {
		r.line("[3+] 红字占位读数不可用（%v）", rerr)
	} else {
		r.line("[3+] 红字占位 %d 处", n)
		if n > 0 {
			shown := paras
			if len(shown) > 8 {
				shown = shown[:8]
			}
			locs := make([]string, 0, len(shown))
			for _, no := range shown {
				locs = append(locs, fmt.Sprintf("第%d段", no))
			}
			more := ""
			if len(paras) > 8 {
				more = fmt.Sprintf(" 等 %d 处", n)
			}
			r.line("    [warn] 红字占位残留 %d 处（%s%s）——交付前清零（红字=占位标记，正式文本不带）", n, strings.Join(locs, "、"), more)
		}
	}
	// ④ 页眉页脚与分节（存在性+域指令；分节数=页码连续性口径）。
	hasHdr, ftr, sects := ldvHeaderFooterSections(dxPath)
	r.line("[4] 页眉 %s；页脚 %s；分节数 %d（单节=页码连续口径）",
		ldvYesNo(hasHdr), ldvYesNo(ftr != ""), sects)
	if ftr != "" {
		r.line("    页脚域：%s", ftr)
	}
	return r.String("longdoc_verify · book"), nil
}

func ldvYesNo(b bool) string {
	if b {
		return "有"
	}
	return "无"
}

var ldvStyleBlockRe = regexp.MustCompile(`(?s)<w:style [^>]*w:styleId="([^"]+)"[^>]*>(.*?)</w:style>`)
var ldvColorRe = regexp.MustCompile(`<w:color w:val="([^"]+)"`)
var ldvSzRe = regexp.MustCompile(`<w:sz w:val="(\d+)"`)
var ldvStyleNameRe = regexp.MustCompile(`<w:name w:val="([^"]+)"`)
var ldvPStyleRe = regexp.MustCompile(`<w:pStyle w:val="([^"]+)"`)

// ldvPageBreakBeforeRe 另起页元素（含可选 w:val）。OOXML 语义：元素缺省=开，
// w:val 取 0/false/off=关、其余（含缺省/1/true/on）=开（2026-11-21 反馈 P1-5：
// 此前按元素出现即读「是」，val="0" 被反向读成另起页，驱动了错误写法）。
var ldvPageBreakBeforeRe = regexp.MustCompile(`<w:pageBreakBefore(?:\s+w:val="([^"]*)")?\s*/>`)
var ldvInstrRe = regexp.MustCompile(`<w:instrText[^>]*>([^<]*)</w:instrText>`)

// ldvReadZipEntry 读 zip 内单个条目（缺件返回 ""）。
func ldvReadZipEntry(zr *zip.ReadCloser, name string) string {
	for _, f := range zr.File {
		if f.Name != name {
			continue
		}
		if rc, err := f.Open(); err == nil {
			b, _ := io.ReadAll(rc)
			_ = rc.Close()
			return string(b)
		}
	}
	return ""
}

// ldvUsedParaStyles 正文里实际引用的段落样式集（w:pStyle val=styleId）——
// book 样式段只列在用样式（太化南厂反馈 5.5：模板声明过的 Heading 3~9 默认
// 样式全量入列是噪音）。
func ldvUsedParaStyles(path string) map[string]bool {
	used := map[string]bool{}
	zr, err := zip.OpenReader(path)
	if err != nil {
		return used
	}
	defer func() { _ = zr.Close() }()
	for _, m := range ldvPStyleRe.FindAllStringSubmatch(ldvReadZipEntry(zr, "word/document.xml"), -1) {
		used[m[1]] = true
	}
	return used
}

// ldvParaPageBreakReadout 段落级另起页读数（fbmyb6zf8z-0）：章的另起页常是
// 段落级直接格式（w:pPr 里的 pageBreakBefore），styles.xml 读数看不见。按段落
// 扫 document.xml：统计显式开启的段落级另起页总数与所挂段落样式的分布（字面量
// 证据，非判定）。无段落级另起页返回空串（读数行不出现=没有这一层）。
func ldvParaPageBreakReadout(path string) string {
	zr, err := zip.OpenReader(path)
	if err != nil {
		return ""
	}
	defer func() { _ = zr.Close() }()
	doc := ldvReadZipEntry(zr, "word/document.xml")
	if doc == "" {
		return ""
	}
	styles := ldvReadZipEntry(zr, "word/styles.xml")
	styleName := map[string]string{}
	for _, m := range ldvStyleBlockRe.FindAllStringSubmatch(styles, -1) {
		if nm := ldvStyleNameRe.FindStringSubmatch(m[2]); nm != nil {
			styleName[m[1]] = nm[1]
		} else {
			styleName[m[1]] = m[1]
		}
	}
	// 段落切分（字面量）：w:p 不能嵌套 w:p，非贪婪切片安全；<w:pPr> 等同前缀
	// 标签因「p 后必须紧跟空白或 >」天然不匹配。
	paraRe := regexp.MustCompile(`(?s)<w:p(?:\s[^>]*)?>.*?</w:p>`)
	byStyle := map[string]int{}
	total, noStyle := 0, 0
	for _, pm := range paraRe.FindAllStringSubmatch(doc, -1) {
		pbm := ldvPageBreakBeforeRe.FindStringSubmatch(pm[0])
		if pbm == nil {
			continue
		}
		switch strings.ToLower(pbm[1]) {
		case "0", "false", "off": // 显式关：不算
			continue
		}
		total++
		if sm := ldvPStyleRe.FindStringSubmatch(pm[0]); sm != nil {
			nm := sm[1]
			if n, ok := styleName[sm[1]]; ok {
				nm = n
			}
			byStyle[nm]++
		} else {
			noStyle++
		}
	}
	if total == 0 {
		return ""
	}
	ids := make([]string, 0, len(byStyle))
	for k := range byStyle {
		ids = append(ids, k)
	}
	sort.Strings(ids)
	parts := make([]string, 0, len(ids)+1)
	for _, k := range ids {
		parts = append(parts, fmt.Sprintf("%s×%d", k, byStyle[k]))
	}
	if noStyle > 0 {
		parts = append(parts, fmt.Sprintf("无样式×%d", noStyle))
	}
	return fmt.Sprintf("%d 处（%s）", total, strings.Join(parts, "、"))
}

// ldvRedTextRuns 数 document.xml 里 FF0000（红字占位标记，<red> 行内标记的渲染
// 形态）的 run：返回（总数，所在段号序表）。大小写不敏感（Word/WPS 存盘会出
// 小写 ff0000）；位置口径同 ldvDocxParagraphs 的 paraNo（w:p 首层出现序，表格内
// 段落也计，文本框嵌套段不另计）。只数 run 内的 w:color（pPr 段落标记位 rPr 里的
// 同色不算 run）；一个 run 只计一次。
func ldvRedTextRuns(docxPath string) (int, []int, error) {
	zr, err := zip.OpenReader(docxPath)
	if err != nil {
		return 0, nil, err
	}
	defer func() { _ = zr.Close() }()
	doc := ldvReadZipEntry(zr, "word/document.xml")
	if doc == "" {
		return 0, nil, fmt.Errorf("document.xml 缺失")
	}
	dec := xml.NewDecoder(strings.NewReader(doc))
	n, pDepth, rDepth, paraNo := 0, 0, 0, 0
	runCounted := false
	var paras []int
	for {
		tok, err := dec.Token()
		if err != nil {
			break
		}
		switch t := tok.(type) {
		case xml.StartElement:
			switch t.Name.Local {
			case "p":
				pDepth++
				if pDepth == 1 {
					paraNo++
				}
			case "r":
				rDepth++
				runCounted = false
			case "color":
				if pDepth >= 1 && rDepth >= 1 && !runCounted {
					for _, a := range t.Attr {
						if a.Name.Local == "val" && strings.EqualFold(strings.TrimSpace(a.Value), "FF0000") {
							runCounted = true
							n++
							paras = append(paras, paraNo)
						}
					}
				}
			}
		case xml.EndElement:
			switch t.Name.Local {
			case "p":
				if pDepth > 0 {
					pDepth--
				}
			case "r":
				if rDepth > 0 {
					rDepth--
				}
			}
		}
	}
	return n, paras, nil
}

// ldvChapterRawSlice 整册 docx 按本章标题切片（fbmyab80ki-0）：取 document.xml
// 里本章标题段起到下一个一级标题段止的原始 XML。段界=字面量正则切分（w:p 不嵌套），
// 段样式与文本各自正则提取；一级标题段=样式名是 heading 1/标题 1 的段（styles.xml
// 按 styleId 反查）。标题段定位：标题样式段文本含 title（字面编号联动改样式层时
// 按裸题名对账，同 book 门口径）。找不到本章标题段返回 ok=false（调用方如实报，
// 不静默回整册口径）。
func ldvChapterRawSlice(path, title string) (string, bool, string) {
	zr, err := zip.OpenReader(path)
	if err != nil {
		return "", false, "docx 打不开"
	}
	defer func() { _ = zr.Close() }()
	doc := ldvReadZipEntry(zr, "word/document.xml")
	if doc == "" {
		return "", false, "document.xml 缺失"
	}
	// 一级标题的 styleId 集（styles.xml name 含 heading 1 / 标题 1）。
	h1 := map[string]bool{}
	for _, m := range ldvStyleBlockRe.FindAllStringSubmatch(ldvReadZipEntry(zr, "word/styles.xml"), -1) {
		if nm := ldvStyleNameRe.FindStringSubmatch(m[2]); nm != nil {
			l := strings.ToLower(nm[1])
			if strings.Contains(l, "heading 1") || strings.Contains(nm[1], "标题 1") || strings.Contains(nm[1], "标题1") {
				h1[m[1]] = true
			}
		}
	}
	paraRe := regexp.MustCompile(`(?s)<w:p(?:\s[^>]*)?>.*?</w:p>`)
	paras := paraRe.FindAllString(doc, -1)
	texts := make([]string, len(paras))
	styles := make([]string, len(paras))
	for i, p := range paras {
		texts[i] = strings.TrimSpace(ldvStripTags(p))
		if sm := ldvPStyleRe.FindStringSubmatch(p); sm != nil {
			styles[i] = sm[1]
		}
	}
	// 本章标题段：标题样式段文本含 title（或裸题名）。标题样式集为空（模板没配
	// heading 1 名称）时退回「文本含 title 的段」。
	bare := longdocStripHeadingNumber(title)
	start := -1
	for i := range paras {
		isH1 := h1[styles[i]]
		hit := strings.Contains(texts[i], title) || (bare != "" && strings.Contains(texts[i], bare))
		if hit && (isH1 || len(h1) == 0) {
			start = i
			break
		}
	}
	if start < 0 {
		return "", false, "整册里没有找到本章标题段（" + title + "）——核对章标题是否与源 md 一致"
	}
	end := len(paras)
	for i := start + 1; i < len(paras); i++ {
		if h1[styles[i]] {
			end = i
			break
		}
	}
	return strings.Join(paras[start:end], ""), true, fmt.Sprintf("段 %d..%d（全册 %d 段）", start+1, end, len(paras))
}

// ldvReadStyles heading 系样式的字面量读数（颜色/字号/另起页）。在用的逐条
// 列出；声明了但正文没引用的内置标题样式只给计数（默认样式残留不算问题）。
func ldvReadStyles(path string, used map[string]bool) ([]string, int) {
	zr, err := zip.OpenReader(path)
	if err != nil {
		return nil, 0
	}
	defer func() { _ = zr.Close() }()
	src := ldvReadZipEntry(zr, "word/styles.xml")
	var out []string
	unused := 0
	for _, m := range ldvStyleBlockRe.FindAllStringSubmatch(src, -1) {
		name := m[1]
		if nm := ldvStyleNameRe.FindStringSubmatch(m[2]); nm != nil {
			name = nm[1]
		}
		if !strings.Contains(strings.ToLower(name), "heading") && !strings.Contains(name, "标题") {
			continue
		}
		color, size, pb := "-", "-", "否"
		if c := ldvColorRe.FindStringSubmatch(m[2]); c != nil {
			color = c[1]
		}
		if s := ldvSzRe.FindStringSubmatch(m[2]); s != nil {
			size = s[1]
		}
		if pbm := ldvPageBreakBeforeRe.FindStringSubmatch(m[2]); pbm != nil {
			switch strings.ToLower(pbm[1]) {
			case "0", "false", "off":
				// 显式关：元素在但 val 否定——读「否」。
			default:
				pb = "是"
			}
		}
		if used != nil && len(used) > 0 && !used[m[1]] {
			unused++ // 声明了但正文没引用（默认样式残留）——只计数
			continue
		}
		out = append(out, fmt.Sprintf("%-14s 颜色=%-8s 字号(半磅)=%-4s 另起页=%s", name, color, size, pb))
	}
	return out, unused
}

// ── provenance 门（口径纯度，2026-12-23 太化南厂反馈 2.2/5.4；2026-12-24 逐段化）──

// ldvBlock 词表匹配的最小单位：docx=一个段落（表格单元格里的段落各算一块；手工
// 换行再切），pdf=一页里的一个段落（空行分段；段内软换行拼接）。块内文本连续，
// 块与块之间永不拼接——此前把整份 document.xml 去标签拼成一个大字符串做子串
// 匹配，上一段末尾「回填完成」+ 下一段开头「本章图表索引」拼出「成本」，
// bad_keys=["成本"] 误报（2026-12-24 太化南厂基坑支护实测反馈 6.2）。
type ldvBlock struct {
	Where string // 层名：正文（含表格）/ 页眉 header1.xml / 第N页
	Loc   string // 块内位置：第N段 / 第N段（表K·行M）
	Text  string
}

// ldvDocxParagraphs 按段落切出一个 docx 部件（document / header / footer）的文本块。
// 只收 w:t（域指令 instrText、修订删除文本 delText 不算正文）；w:tab→制表符，
// w:br / w:cr→块边界。文本框里的嵌套段落并入外层段落。
func ldvDocxParagraphs(xmlData, where string) []ldvBlock {
	dec := xml.NewDecoder(strings.NewReader(xmlData))
	var out []ldvBlock
	pDepth, tblDepth, tblIdx, rowIdx, paraNo := 0, 0, 0, 0, 0
	inT := false
	var cur strings.Builder
	flush := func() {
		for _, part := range strings.Split(cur.String(), "\n") {
			if txt := strings.TrimSpace(part); txt != "" {
				loc := fmt.Sprintf("第%d段", paraNo)
				if tblDepth >= 1 {
					loc = fmt.Sprintf("第%d段（表%d·行%d）", paraNo, tblIdx, rowIdx)
				}
				out = append(out, ldvBlock{Where: where, Loc: loc, Text: txt})
			}
		}
		cur.Reset()
	}
	for {
		tok, err := dec.Token()
		if err != nil {
			break
		}
		switch t := tok.(type) {
		case xml.StartElement:
			switch t.Name.Local {
			case "p":
				pDepth++
				if pDepth == 1 {
					paraNo++
					cur.Reset()
				}
			case "tbl":
				tblDepth++
				if tblDepth == 1 {
					tblIdx++
					rowIdx = 0
				}
			case "tr":
				if tblDepth >= 1 {
					rowIdx++
				}
			case "t":
				inT = true
			case "tab":
				if pDepth >= 1 {
					cur.WriteByte('\t')
				}
			case "br", "cr":
				if pDepth >= 1 {
					cur.WriteByte('\n')
				}
			}
		case xml.EndElement:
			switch t.Name.Local {
			case "t":
				inT = false
			case "p":
				if pDepth == 1 {
					flush()
				}
				if pDepth > 0 {
					pDepth--
				}
			case "tbl":
				if tblDepth > 0 {
					tblDepth--
				}
			}
		case xml.CharData:
			if inT && pDepth >= 1 {
				cur.Write(t)
			}
		}
	}
	return out
}

// ldvDocxBlocks docx 的文本块：正文（含表格）+ 全部页眉 + 全部页脚。页眉页脚的正文
// 此前没有任何工具能扫（book 只查存在性与页脚域指令）。
func ldvDocxBlocks(path string) []ldvBlock {
	zr, err := zip.OpenReader(path)
	if err != nil {
		return nil
	}
	defer func() { _ = zr.Close() }()
	var out []ldvBlock
	if doc := ldvReadZipEntry(zr, "word/document.xml"); doc != "" {
		out = append(out, ldvDocxParagraphs(doc, "正文（含表格）")...)
	}
	for _, f := range zr.File {
		var where string
		switch {
		case strings.HasPrefix(f.Name, "word/header"):
			where = "页眉 " + strings.TrimPrefix(f.Name, "word/")
		case strings.HasPrefix(f.Name, "word/footer"):
			where = "页脚 " + strings.TrimPrefix(f.Name, "word/")
		default:
			continue
		}
		rc, oerr := f.Open()
		if oerr != nil {
			continue
		}
		b, _ := io.ReadAll(rc)
		_ = rc.Close()
		out = append(out, ldvDocxParagraphs(string(b), where)...)
	}
	return out
}

// ldvPdfBlocks pdf 的文本块：逐页取文字层，页内按空行分段，段内软换行拼接。
func ldvPdfBlocks(pages []string) []ldvBlock {
	var out []ldvBlock
	for i, pg := range pages {
		where := fmt.Sprintf("第%d页", i+1)
		for n, para := range regexp.MustCompile(`\n\s*\n`).Split(pg, -1) {
			if txt := strings.TrimSpace(strings.ReplaceAll(para, "\n", "")); txt != "" {
				out = append(out, ldvBlock{Where: where, Loc: fmt.Sprintf("第%d段", n+1), Text: txt})
			}
		}
	}
	return out
}

// ldvAsciiBoundaryOK 纯 ASCII 字母数字的词表项要求两侧不是 ASCII 字母数字
// （bad_keys=["AI"] 不许命中「SAID」）。CJK 词无词边界，恒真。
func ldvAsciiBoundaryOK(text string, at, n int) bool {
	key := text[at : at+n]
	for _, r := range key {
		if !(r >= '0' && r <= '9' || r >= 'A' && r <= 'Z' || r >= 'a' && r <= 'z') {
			return true
		}
	}
	isAlnum := func(b byte) bool { return b >= '0' && b <= '9' || b >= 'A' && b <= 'Z' || b >= 'a' && b <= 'z' }
	if at > 0 && isAlnum(text[at-1]) {
		return false
	}
	if at+n < len(text) && isAlnum(text[at+n]) {
		return false
	}
	return true
}

// ldvAllowHit 白名单（allow）两种写法，按短语与命中词的关系自动区分：
//   - 允许短语本身含命中词 → 短语级放行：只放行落在该短语某次出现之内的命中
//     （allow=["带排桩方案比选图"] 放行「排桩」在这几个字里的出现，别处的
//     「排桩」照报——实测反馈 6.2 点名的那种精确放行）；
//   - 允许短语不含命中词 → 语境级放行：命中所在分句含该短语即放行
//     （allow=["经监理批准"]）。
func ldvAllowHit(text string, at, n int, allow []string) bool {
	if len(allow) == 0 {
		return false
	}
	hit := text[at : at+n]
	for _, a := range allow {
		if a = strings.TrimSpace(a); a == "" {
			continue
		}
		if strings.Contains(a, hit) {
			for _, s := range ldvAllIndexes(text, a) {
				if s <= at && at+n <= s+len(a) {
					return true
				}
			}
			continue
		}
		if ldvClauseOf(text, at, n, a) {
			return true
		}
	}
	return false
}

// ldvClauseOf 命中词所在分句（逗号/句号/顿号/冒号之内）是否含 sub。
func ldvClauseOf(text string, at, n int, sub string) bool {
	rs := []rune(text)
	start := len([]rune(text[:at]))
	end := start + len([]rune(text[at:at+n]))
	i, j := start, end
	for i > 0 && !strings.ContainsRune(ldvClauseDelims, rs[i-1]) {
		i--
	}
	for j < len(rs) && !strings.ContainsRune(ldvClauseDelims, rs[j]) {
		j++
	}
	return strings.Contains(string(rs[i:j]), sub)
}

// ldvContext 命中处的前后文（各 16 字，不越出本块），命中词用【】标出。
func ldvContext(text string, at, n int) string {
	rs := []rune(text)
	start := len([]rune(text[:at]))
	end := start + len([]rune(text[at:at+n]))
	i, j := start, end
	for k := 0; k < 16 && i > 0; k++ {
		i--
	}
	for k := 0; k < 16 && j < len(rs); k++ {
		j++
	}
	return string(rs[i:start]) + "【" + text[at:at+n] + "】" + string(rs[end:j])
}

// ldvProvenanceScan 逐块扫禁用/旧口径词：真命中 fail（带位置与上下文），否定语境
// 与白名单排除各记一行 info（排除也看得见，不许悄悄放过）。返回真命中总数。
func ldvProvenanceScan(r *ldvReceipt, blocks []ldvBlock, bad, allow []string) int {
	const maxShown = 6
	hits := 0
	for _, w := range bad {
		w = strings.TrimSpace(w)
		if w == "" {
			continue
		}
		real, neg, alw, shown := 0, 0, 0, 0
		for _, b := range blocks {
			for _, at := range ldvAllIndexes(b.Text, w) {
				if !ldvAsciiBoundaryOK(b.Text, at, len(w)) {
					continue
				}
				switch {
				case ldvAllowHit(b.Text, at, len(w), allow):
					alw++
					r.line("[info] 白名单语境排除「%s」：%s · %s：「%s」", w, b.Where, b.Loc, ldvContext(b.Text, at, len(w)))
				case ldvNegContext(b.Text, at):
					neg++
					r.line("[info] 否定语境排除「%s」：%s · %s：「%s」", w, b.Where, b.Loc, ldvContext(b.Text, at, len(w)))
				default:
					real++
					if shown < maxShown {
						shown++
						r.fail("旧口径/禁用词「%s」：%s · %s：「%s」", w, b.Where, b.Loc, ldvContext(b.Text, at, len(w)))
					}
				}
			}
		}
		if real > maxShown {
			r.fail("旧口径/禁用词「%s」另有 %d 处（共 %d 处，上面只列前 %d）", w, real-maxShown, real, maxShown)
		}
		hits += real
		if real == 0 && neg+alw > 0 {
			r.line("[4] 禁用词「%s」：真命中 0（否定语境排除 %d，白名单排除 %d）", w, neg, alw)
		}
	}
	return hits
}

// ldvToneScan 内部口吻/过程口径词：出现即 fail，带标签、位置与上下文。
func ldvToneScan(r *ldvReceipt, blocks []ldvBlock) int {
	const maxShownPer = 8
	total := 0
	shownBy := map[string]int{}
	for _, b := range blocks {
		for _, m := range ToneMatches(b.Text) {
			label, word, at := m[0].(string), m[1].(string), m[2].(int)
			total++
			if shownBy[label] < maxShownPer {
				shownBy[label]++
				r.fail("内部口吻/过程口径（%s）「%s」：%s · %s：「%s」——正式文本只写正式依据（文件名/标准号/设计口径），不写沟通过程、过程稿名与内部版本代号", label, word, b.Where, b.Loc, ldvContext(b.Text, at, len(word)))
			}
		}
	}
	if total == 0 {
		r.line("✓ 内部口吻/过程口径词 %d 组：0 命中", len(LdvTonePatterns))
	}
	return total
}

// runProvenance 口径纯度门：bad_keys/forbidden（禁用与旧口径词）+ required
// （现行口径必备词）+ tone（内部口吻）对成册交付做全文层扫描。docx=正文（含
// 表格）+全部页眉+全部页脚；pdf=逐页文本层。逐段匹配，块间不拼接。图内文字
// （PNG 像素）不在文本层——回执点名，走技能纪律（图源清单/OCR）。
// ldvChapterScopeBlocks provenance 的 scope_chapter 切片（fbmyab80ki-0）：章标题
// 取 path 源 md 的一级标题；切片正文块经 ldvDocxParagraphs 正经解析（表格/文本框
// 口径与整册模式一致）。
func ldvChapterScopeBlocks(dxPath string, p *ldvParams) ([]ldvBlock, string, error) {
	title := ""
	if strings.TrimSpace(p.Path) != "" {
		if mdPath, err := p.anchor.resolveRead(p.Path, "path"); err == nil {
			if b, rerr := os.ReadFile(mdPath); rerr == nil && !(len(b) >= 4 && string(b[:4]) == "PK\x03\x04") {
				for _, ln := range strings.Split(ldvNormSeg(string(b)), "\n") {
					ln = strings.TrimSpace(ln)
					if strings.HasPrefix(ln, "# ") {
						title = strings.TrimSpace(strings.TrimPrefix(ln, "# "))
						break
					}
				}
			}
		}
	}
	if title == "" {
		return nil, "", fmt.Errorf("scope_chapter 需要给 path=<本章源 md>（一级标题 # 用于整册定位本章；当前 path 缺失或不是 md）")
	}
	slice, ok, note := ldvChapterRawSlice(dxPath, title)
	if !ok {
		return nil, "", fmt.Errorf("scope_chapter 切片失败：%s", note)
	}
	return ldvDocxParagraphs(slice, "正文（本章切片）"), note, nil
}

func (t longdocVerifyTool) runProvenance(p *ldvParams) (string, error) {
	src := strings.TrimSpace(p.Docx)
	if src == "" {
		src = strings.TrimSpace(p.Path)
	}
	if src == "" {
		return "", fmt.Errorf("provenance 门需要 docx=<成册文件>（.docx 或 .pdf；path= 亦可）")
	}
	bad := append(append([]string{}, p.BadKeys...), p.Forbidden...)
	if len(bad) == 0 && len(p.Required) == 0 && !p.Tone {
		return "", fmt.Errorf("provenance 门需要词表：bad_keys/forbidden（禁用与旧口径词）与 required（现行口径必备词）至少给其一；或 tone=true 扫内部口吻")
	}
	abs, err := p.anchor.resolveRead(src, "docx")
	if err != nil {
		return "", err
	}
	var blocks []ldvBlock
	mediaCount := 0
	switch ext := strings.ToLower(filepath.Ext(abs)); ext {
	case ".docx":
		if p.ScopeChapter {
			// 整册校样对单章（fbmyab80ki-0）：正文块只取本章切片，其他章的
			// 【待补】【待核】不再计入；页眉页脚是全册层，切片模式下不扫（回执
			// 注明），标题定位取 path 源 md 的一级标题。
			blocks, note, serr := ldvChapterScopeBlocks(abs, p)
			if serr != nil {
				return "", serr
			}
			r := &ldvReceipt{}
			r.line("扫描面：本章切片 %d 个文本块（%s；页眉页脚不扫——整册层）", len(blocks), note)
			ldvProvenanceScan(r, blocks, bad, p.Allow)
			if p.Tone {
				ldvToneScan(r, blocks)
			}
			return r.String("longdoc_verify · provenance"), nil
		}
		blocks = ldvDocxBlocks(abs)
		if len(blocks) == 0 {
			return "", fmt.Errorf("docx 读取失败（不是 docx 或包坏了）：%s", src)
		}
		if media, _, _, zerr := ldvDocxFacts(abs); zerr == nil {
			mediaCount = len(media)
		}
	case ".pdf":
		pages, terr := docmd.PDFPageTexts(abs)
		if terr != nil {
			return "", fmt.Errorf("pdf 文本层读取失败: %w", terr)
		}
		blocks = ldvPdfBlocks(pages)
	default:
		return "", fmt.Errorf("provenance 门收 .docx 或 .pdf，收到 %s", ext)
	}
	r := &ldvReceipt{}
	r.line("扫描面：%d 个文本块（逐段匹配，段与段不拼接；命中带位置与前后文）", len(blocks))
	ldvProvenanceScan(r, blocks, bad, p.Allow)
	if p.Tone {
		ldvToneScan(r, blocks)
	}
	for _, req := range p.Required {
		req = strings.TrimSpace(req)
		found := false
		for _, b := range blocks {
			for _, at := range ldvAllIndexes(b.Text, req) {
				if ldvAsciiBoundaryOK(b.Text, at, len(req)) {
					found = true
					break
				}
			}
		}
		if !found {
			r.fail("必备口径词「%s」未出现——现行口径没写进交付（正文/表格/页眉/页脚全扫过）", req)
		}
	}
	if mediaCount > 0 {
		r.line("内嵌图 %d 个：图内文字不在文本层扫描面——逐张 OCR 或按图源清单核对后随附口径说明", mediaCount)
	}
	if len(r.issues) == 0 {
		toneNote := ""
		if p.Tone {
			toneNote = "、内部口吻词"
		}
		r.line("✓ 口径纯度：禁用/旧口径词 %d 个、必备口径词 %d 个%s全部通过", len(bad), len(p.Required), toneNote)
	}
	return r.String("longdoc_verify · provenance"), nil
}

// ldvHeaderFooterSections 页眉/页脚存在与页脚域指令、分节数。
func ldvHeaderFooterSections(path string) (bool, string, int) {
	zr, err := zip.OpenReader(path)
	if err != nil {
		return false, "", 0
	}
	defer func() { _ = zr.Close() }()
	hdr, ftr := false, ""
	sects := strings.Count(ldvReadZipEntry(zr, "word/document.xml"), "<w:sectPr")
	for _, f := range zr.File {
		switch {
		case strings.HasPrefix(f.Name, "word/header"):
			hdr = true
		case strings.HasPrefix(f.Name, "word/footer"):
			if rc, oerr := f.Open(); oerr == nil {
				b, _ := io.ReadAll(rc)
				_ = rc.Close()
				var instr []string
				for _, m := range ldvInstrRe.FindAllStringSubmatch(string(b), -1) {
					instr = append(instr, strings.TrimSpace(m[1]))
				}
				ftr = "有"
				if len(instr) > 0 {
					ftr = strings.Join(instr, "；")
				}
			}
		}
	}
	return hdr, ftr, sects
}

// ── tables：表格完整性门（fbmya7t2iq-0；反馈批 2027-01-02 §1.7）────────────
//
// layout 门只查空白页/越界/ppi/稀疏页，「渲染后整行丢失」不在任何门内——本门
// 从 document.xml 逐表逐行逐格取文本，与渲染 PDF 文字层对账。对账口径：去全部
// 空白后做字符二元组覆盖率——对表格内多行单元格被 pdftotext 逐行交错、单元格
// 内折行都稳（行序打乱不影响格内连字段的在否，只丢折行边界的一两个 bigram）。
// 覆盖率 ≥0.85 判在、<0.5 判缺、其间判不确定；行内可判定格（去空白 ≥4 字）
// 全部判缺=缺行（硬伤，同表相邻缺行并区间）；部分判缺或不确定=缺格（warn）；
// 无可判定格的行只计数不判。只看正文（页眉页脚是独立部件，本就不在 document.xml）。

// ldvTableText document.xml 里的一张表：逐行逐格文本。格文本=该格全部 w:t 拼接
// （多 run/多段照并）；gridSpan 锚格照常携带文本；vMerge 续格（w:val 缺省或
// "continue"）当空文本——渲染器不画续格内容，但 PDF 转 docx、WPS 存盘等来源
// 会在续格里留下文字，照并进格文本会让「整行只有续格带字」被误判缺行
// （2027-01-02 审查补）。嵌套表（格内表）的文本并入外层格，行格结构只按最外层表切。
type ldvTableText struct {
	Rows [][]string
}

// ldvDocxTables 读 word/document.xml 逐表逐行逐格文本。
func ldvDocxTables(docxPath string) ([]ldvTableText, error) {
	zr, err := zip.OpenReader(docxPath)
	if err != nil {
		return nil, err
	}
	defer func() { _ = zr.Close() }()
	doc := ldvReadZipEntry(zr, "word/document.xml")
	if doc == "" {
		return nil, fmt.Errorf("document.xml 缺失（不是 docx 或包坏了）")
	}
	dec := xml.NewDecoder(strings.NewReader(doc))
	var tables []ldvTableText
	var curTable ldvTableText
	var curRow []string
	var curCell strings.Builder
	tblDepth, inCell, inT, vmContinue := 0, false, false, false
	for {
		tok, err := dec.Token()
		if err != nil {
			break
		}
		switch t := tok.(type) {
		case xml.StartElement:
			switch t.Name.Local {
			case "tbl":
				tblDepth++
				if tblDepth == 1 {
					curTable = ldvTableText{}
				}
			case "tr":
				if tblDepth == 1 {
					curRow = nil
				}
			case "tc":
				if tblDepth == 1 {
					inCell = true
					curCell.Reset()
					vmContinue = false
				}
			case "vMerge":
				// 续格置位（val 缺省=continue；restart 与无 vMerge 照常收文）。
				// 只看最外层格——嵌套表自己的 vMerge 与外层格无关。
				if tblDepth == 1 && inCell {
					val := ""
					for _, a := range t.Attr {
						if a.Name.Local == "val" {
							val = a.Value
						}
					}
					if val == "" || strings.EqualFold(strings.TrimSpace(val), "continue") {
						vmContinue = true
					}
				}
			case "t":
				inT = true
			}
		case xml.EndElement:
			switch t.Name.Local {
			case "t":
				inT = false
			case "tc":
				if tblDepth == 1 && inCell {
					curRow = append(curRow, curCell.String())
					inCell = false
				}
			case "tr":
				if tblDepth == 1 {
					curTable.Rows = append(curTable.Rows, curRow)
				}
			case "tbl":
				if tblDepth == 1 {
					tables = append(tables, curTable)
				}
				if tblDepth > 0 {
					tblDepth--
				}
			}
		case xml.CharData:
			// 嵌套表（格内表）的 w:t 也并进外层格（inCell 只在外层 tc 上置位）；
			// 续格内容不收（渲染器不画，收了会假缺行/假缺格）。
			if inT && inCell && !vmContinue {
				curCell.Write(t)
			}
		}
	}
	return tables, nil
}

// ldvCellState 单格判定：在 / 缺 / 不确定（覆盖率 ≥0.85 在、<0.5 缺、其间不确定）。
type ldvCellState int

const (
	ldvCellPresent ldvCellState = iota
	ldvCellMissing
	ldvCellUncertain
)

// ldvCellVerdict 一个可判定格的对账结果（Table/Row/Col 均 1-based）。
type ldvCellVerdict struct {
	Table, Row, Col int
	Text            string // 去空白后的格文本
	Cover           float64
	State           ldvCellState
}

// ldvMissingRowRange 同表相邻缺行合并成的区间（Table/From/To 均 1-based）；
// Preview=区间首行首个可判定格文本预览（去空白，≤16 字）。
type ldvMissingRowRange struct {
	Table, From, To int
	Preview         string
}

// ldvTableStat 逐表读数：行数 / 可判定行数 / 无可判定格行数。
type ldvTableStat struct {
	Rows      int
	Judgeable int
	NoJudge   int
}

// ldvTablesVerdict tables 门对账结论（纯函数输出，直喂样本可判）。
type ldvTablesVerdict struct {
	Tables        int
	Rows          int
	JudgeableRows int
	NoJudgeRows   int
	PDFPages      int
	PerTable      []ldvTableStat
	MissingRows   []ldvMissingRowRange
	MissingRowsN  int // 缺行总行数（并区间后的行数合计）
	MissingCells  []ldvCellVerdict
}

// ldvDropSpace 判定归一：去全部空白（格文本与 PDF 语料同一口径）。
func ldvDropSpace(s string) string {
	return strings.Map(func(r rune) rune {
		if unicode.IsSpace(r) {
			return -1 // strings.Map 负值=丢字符
		}
		return r
	}, s)
}

// ldvTablesReconcile 对账核心（纯函数，便于直喂样本）：docx 表格文本 + PDF 逐页
// 文本 → 判定结构。语料=全部页文本拼接去空白建字符二元组集；格=去空白后 ≥4 字
// 才可判定，算其二元组覆盖率（折行/交错只丢边界对，不误伤整格）。
func ldvTablesReconcile(tables []ldvTableText, pdfPages []string) ldvTablesVerdict {
	corpus := ldvDropSpace(strings.Join(pdfPages, "\n"))
	cr := []rune(corpus)
	bigrams := make(map[string]bool, len(cr))
	for i := 0; i+1 < len(cr); i++ {
		bigrams[string(cr[i:i+2])] = true
	}
	v := ldvTablesVerdict{Tables: len(tables), PDFPages: len(pdfPages)}
	for ti, tbl := range tables {
		st := ldvTableStat{Rows: len(tbl.Rows)}
		prevMiss := 0 // 同表上一个缺行的行号（1-based；0=上一行不是缺行）
		for ri, row := range tbl.Rows {
			v.Rows++
			var decidable []ldvCellVerdict
			for ci, cell := range row {
				norm := ldvDropSpace(cell)
				nr := []rune(norm)
				if len(nr) < 4 {
					continue // 短格不可判定
				}
				total := len(nr) - 1
				hit := 0
				for i := 0; i+1 < len(nr); i++ {
					if bigrams[string(nr[i:i+2])] {
						hit++
					}
				}
				cover := float64(hit) / float64(total)
				state := ldvCellPresent
				switch {
				case cover < 0.5:
					state = ldvCellMissing
				case cover < 0.85:
					state = ldvCellUncertain
				}
				decidable = append(decidable, ldvCellVerdict{Table: ti + 1, Row: ri + 1, Col: ci + 1, Text: norm, Cover: cover, State: state})
			}
			if len(decidable) == 0 {
				st.NoJudge++ // 无可判定格的行：只计数不判
				v.NoJudgeRows++
				prevMiss = 0
				continue
			}
			st.Judgeable++
			v.JudgeableRows++
			allMissing := true
			for _, c := range decidable {
				if c.State != ldvCellMissing {
					allMissing = false
				}
			}
			if allMissing {
				v.MissingRowsN++
				if prevMiss == ri { // 上一行（行号 ri）就是缺行 → 相邻，并区间
					v.MissingRows[len(v.MissingRows)-1].To = ri + 1
				} else {
					v.MissingRows = append(v.MissingRows, ldvMissingRowRange{Table: ti + 1, From: ri + 1, To: ri + 1, Preview: ldvShort(decidable[0].Text, 16)})
				}
				prevMiss = ri + 1
				continue
			}
			prevMiss = 0
			for _, c := range decidable {
				if c.State != ldvCellPresent {
					v.MissingCells = append(v.MissingCells, c)
				}
			}
		}
		v.PerTable = append(v.PerTable, st)
	}
	return v
}

// ldvTablesMissingRuleLine 缺行聚合行：≤4 个区间逐个列（区间+格文预览 ≤16 字），
// 更多列前 4 个+「等 N 个区间」。缺行通常少量；大批缺行也聚合成一行防刷屏
// （2026-12-27 回执聚合批同思想）。
func ldvTablesMissingRuleLine(ranges []ldvMissingRowRange, nRows int) string {
	const maxShown = 4
	parts := make([]string, 0, min(maxShown, len(ranges)))
	for i, m := range ranges {
		if i >= maxShown {
			break
		}
		seg := fmt.Sprintf("表 %d·行 %d", m.Table, m.From)
		if m.To > m.From {
			seg += fmt.Sprintf("–%d", m.To)
		}
		parts = append(parts, fmt.Sprintf("%s（格文「%s」）", seg, m.Preview))
	}
	more := ""
	if len(ranges) > maxShown {
		more = fmt.Sprintf(" 等 %d 个区间", len(ranges))
	}
	return fmt.Sprintf("表格缺行 ×%d：%s%s——整行内容没有出现在渲染 PDF 文字层（渲染后整行丢失）", nRows, strings.Join(parts, "；"), more)
}

// runTables 表格完整性门：docx 表格 ↔ 渲染 PDF 文字层对账。pdf= 直给已渲染件
// 免渲染；缺省按 runLayout 手法转临时 PDF 再取逐页文本——渲染两步走量页 seam
// longdocConvertToPdf / longdocPDFPageTexts（longdoctools.go；测试可替换）。
func (t longdocVerifyTool) runTables(p *ldvParams) (string, error) {
	dxPath, err := p.anchor.resolveRead(p.Docx, "docx")
	if err != nil {
		return "", err
	}
	tables, terr := ldvDocxTables(dxPath)
	if terr != nil {
		return "", fmt.Errorf("docx 表格读取失败: %w", terr)
	}
	r := &ldvReceipt{}
	if len(tables) == 0 {
		r.line("docx 无表格（tables 门无可对账对象）")
		return r.String("longdoc_verify · tables"), nil
	}
	var pages []string
	if strings.TrimSpace(p.PDF) != "" {
		pdfPath, perr := p.anchor.resolveRead(p.PDF, "pdf")
		if perr != nil {
			return "", perr
		}
		pages, err = longdocPDFPageTexts(pdfPath)
		if err != nil {
			return "", fmt.Errorf("tables 门 PDF 文字层读取失败: %w", err)
		}
	} else {
		tmp, cerr := os.CreateTemp("", "gaea-tables-*.pdf")
		if cerr != nil {
			return "", cerr
		}
		tmpPath := tmp.Name()
		_ = tmp.Close()
		defer func() { _ = os.Remove(tmpPath) }()
		if cerr := longdocConvertToPdf(dxPath, tmpPath); cerr != nil {
			return "", fmt.Errorf("tables 门 docx→PDF 渲染失败: %w", cerr)
		}
		pages, err = longdocPDFPageTexts(tmpPath)
		if err != nil {
			return "", fmt.Errorf("tables 门 PDF 文字层读取失败: %w", err)
		}
	}
	v := ldvTablesReconcile(tables, pages)
	r.line("对账概览：docx 表 %d 张、行 %d、可判定行 %d；PDF %d 页（格文本 ↔ 文字层去空白字符二元组覆盖率：≥0.85 在／<0.5 缺／其间不确定）",
		v.Tables, v.Rows, v.JudgeableRows, v.PDFPages)
	for i, st := range v.PerTable {
		if st.NoJudge > 0 {
			r.line("[1] 表 %d：行 %d（可判定 %d，无可判定格行 %d 只计数）", i+1, st.Rows, st.Judgeable, st.NoJudge)
		} else {
			r.line("[1] 表 %d：行 %d（可判定 %d）", i+1, st.Rows, st.Judgeable)
		}
	}
	if len(v.MissingRows) > 0 {
		r.failRule(ldvTablesMissingRuleLine(v.MissingRows, v.MissingRowsN),
			fmt.Sprintf("表格缺行 %d 行（%d 个区间）", v.MissingRowsN, len(v.MissingRows)))
	}
	if len(v.MissingCells) > 0 {
		if len(v.MissingCells) <= 6 {
			for _, c := range v.MissingCells {
				verdict := "缺"
				if c.State == ldvCellUncertain {
					verdict = "不确定"
				}
				r.line("    [warn] 缺格：表 %d·行 %d 格 %d「%s」（覆盖率 %.2f，%s——单格缺失或被折行打散，目视确认）",
					c.Table, c.Row, c.Col, ldvShort(c.Text, 16), c.Cover, verdict)
			}
		} else {
			parts := make([]string, 0, 3)
			for i, c := range v.MissingCells {
				if i >= 3 {
					break
				}
				parts = append(parts, fmt.Sprintf("表 %d·行 %d 格 %d「%s」", c.Table, c.Row, c.Col, ldvShort(c.Text, 16)))
			}
			r.line("    [warn] 缺格 ×%d：%s 等 %d 处（单格缺失或介于判定线之间——逐格核对）", len(v.MissingCells), strings.Join(parts, "、"), len(v.MissingCells))
		}
	}
	if len(v.MissingRows) == 0 {
		r.line("✓ 表格完整性通过（缺行 0）")
	}
	r.line("tables 门说明：只对 docx 正文表格（document.xml 的 w:tbl；格=全部 w:t 拼接，合并格续格无文本只计一次）；去空白 <4 字的格不可判定；缺行=渲染后整行丢失（硬伤），缺格=warn 不拦门。")
	return r.String("longdoc_verify · tables"), nil
}

// ── ink：像素判色 ───────────────────────────────────────────────────────────

// ldvRenderPageRange 渲染缝（2026-12-26 审计 B2 回归钉用；生产=docmd 真链）。
var ldvRenderPageRange = docmd.RenderPDFPageRange

// ldvMaxDecodePixels 判色图解码的像素总数上限（2026-12-19 审计）：image.Decode
// 按声明尺寸整幅解压，超大图（伪造的宽高头）会把内存打爆。先 DecodeConfig
// 读头核尺寸再解码；上限 40M 像素（≈ A4@300dpi 的 4.6 倍，正常渲染页远够用）。
const ldvMaxDecodePixels = 40_000_000

// ldvDecodeImage 先探尺寸再解码的 image.Decode（ink 门与 pngDecode 共用）：
// 超限拒绝，不进整幅解压。
func ldvDecodeImage(f *os.File) (image.Image, error) {
	cfg, _, err := image.DecodeConfig(f)
	if err != nil {
		return nil, err
	}
	if cfg.Width <= 0 || cfg.Height <= 0 || int64(cfg.Width)*int64(cfg.Height) > ldvMaxDecodePixels {
		return nil, fmt.Errorf("图片尺寸超限（%dx%d，像素总数上限 %d）——解码拒绝", cfg.Width, cfg.Height, ldvMaxDecodePixels)
	}
	if _, err := f.Seek(0, io.SeekStart); err != nil {
		return nil, err
	}
	img, _, err := image.Decode(f)
	return img, err
}

func (t longdocVerifyTool) runInk(p *ldvParams) (string, error) {
	pngPath, err := p.anchor.resolveRead(p.PNG, "png")
	if err != nil {
		return "", err
	}
	f, err := os.Open(pngPath)
	if err != nil {
		return "", fmt.Errorf("读取图片失败: %w", err)
	}
	defer func() { _ = f.Close() }()
	img, err := ldvDecodeImage(f)
	if err != nil {
		return "", fmt.Errorf("解码图片失败（ink 门吃 doc_render 出的 PNG）: %w", err)
	}
	bounds := img.Bounds()
	w, h := bounds.Dx(), bounds.Dy()
	bands := p.Bands
	if len(bands) == 0 {
		bands = ldvDefaultBands
	}
	r := &ldvReceipt{}
	r.line("判色：%s（%d×%d，暗部阈值 lum≤110，饱和度差>25 判彩色）", pngPath, w, h)
	for _, b := range bands {
		y0 := int(float64(h) * b.Top)
		y1 := int(float64(h) * b.Bottom)
		if b.Top < 0 || b.Bottom > 1 || y1 <= y0 {
			r.fail("条带 %s 比例区间非法（%v-%v，须 0-1 且下大于上）", b.Label, b.Top, b.Bottom)
			continue
		}
		var rs, gs, bs float64
		n := 0
		for y := y0; y < y1; y++ {
			for x := 0; x < w; x++ {
				cr, cg, cb, _ := img.At(bounds.Min.X+x, bounds.Min.Y+y).RGBA()
				r8, g8, b8 := float64(cr>>8), float64(cg>>8), float64(cb>>8)
				if 0.299*r8+0.587*g8+0.114*b8 <= 110 {
					rs += r8
					gs += g8
					bs += b8
					n++
				}
			}
		}
		if n == 0 {
			r.line("%-6s 无暗部像素（该带没有文字/线条？确认条带取位）", b.Label)
			continue
		}
		avg := []float64{rs / float64(n), gs / float64(n), bs / float64(n)}
		sat := avg[0]
		minv := avg[0]
		for _, v := range avg {
			if v > sat {
				sat = v
			}
			if v < minv {
				minv = v
			}
		}
		sat -= minv
		verdict := "黑色"
		if sat > 25 {
			verdict = "蓝/彩色"
		}
		r.line("%-6s 平均色 RGB=(%.0f,%.0f,%.0f) 饱和度差 %.0f 暗像素 %d → %s",
			b.Label, avg[0], avg[1], avg[2], sat, n, verdict)
	}
	r.line("判读：标题改色是否真生效看「标题行」带；与 book 门样式表读数交叉印证。")
	return r.String("longdoc_verify · ink"), nil
}

// 接口钉（编译期锁 family 形态）。

// ── layout：版面机检（P1-6，2026-11-21 沿江反馈：图文占比全靠自写脚本量，
// 三版口径 43%→19.2%→24.6% 能差一倍）──────────────────────────────────
//
// 确定性面四件（零 LLM，poppler 三件套）：①空白页（72dpi 墨像素<0.5%）②墨
// 覆盖两口径（整页面积分母=默认公布口径；已占用版面分母=墨 bbox——两数同给
// 不打架）③图片清单+有效 ppi（<96 warn=插入尺寸放大致糊）④文本越界（bbox
// xMax>页宽=物理裁切）。表格断表/图题同页等语义面留技能层（qc_geom）。

func (t longdocVerifyTool) runLayout(ctx context.Context, p *ldvParams) (string, error) {
	src, err := p.anchor.resolveRead(p.Docx, "docx")
	if err != nil {
		return "", err
	}
	// docx → 临时 PDF（pdf 直读）。
	pdfPath := src
	cleanup := ""
	switch strings.ToLower(filepath.Ext(src)) {
	case ".pdf":
	case ".docx", ".doc":
		tmp, terr := os.CreateTemp("", "gaea-layout-*.pdf")
		if terr != nil {
			return "", terr
		}
		cleanup = tmp.Name()
		_ = tmp.Close()
		defer func() { _ = os.Remove(cleanup) }()
		if cerr := docmd.ConvertToPdfFile(src, cleanup); cerr != nil {
			return "", fmt.Errorf("layout 门 docx→PDF 失败: %w", cerr)
		}
		pdfPath = cleanup
	default:
		return "", fmt.Errorf("layout 门输入须为 docx 或 pdf（当前 %s）", filepath.Ext(src))
	}
	r := &ldvReceipt{}
	// 逐条明细（detail_file 给了才落盘；2026-12-27 回执聚合批）。
	var detail []string

	// ① 像素面：72dpi 渲染逐页墨覆盖。页 PNG 落每次独立临时目录（2026-12-19
	// 审计）：固定名共享目录会被并发 verify 互删互踩（pdftoppm 按同名落页、
	// RenderPDFPageRange 先清同前缀旧页）。
	pageDir, derr := os.MkdirTemp("", "gaea-layout-page-*")
	if derr != nil {
		return "", derr
	}
	defer func() { _ = os.RemoveAll(pageDir) }()
	pngs, perr := docmd.RenderPDFPageRange(ctx, pdfPath, filepath.Join(pageDir, "page"), 72, 0, 0)
	var inks []ldvInkRow
	var blanks []ldvInkRow // 空白页命中（聚合成一行，2026-12-27 回执聚合批）
	if perr == nil {
		// 逐页 PNG 的清理由上方 RemoveAll(pageDir) 统一承担（2026-12-19 审计改）。
		for i, png := range pngs {
			ink, pctPage, pctOcc := ldvPageInk(png)
			if ink < 0 {
				// 解码失败页不猜数，但要写明这一页没查（此前静默跳过）。
				r.line("[warn] 第 %d 页 PNG 解码失败，该页未查空白页", i+1)
				continue
			}
			inks = append(inks, ldvInkRow{Page: i + 1, InkPctPage: pctPage, InkPctOcc: pctOcc})
			if ink < 0.005 {
				blanks = append(blanks, inks[len(inks)-1])
				continue
			}
			// 稀疏页判定挪到 ⑤（相对全册正文页中位数判，并豁免图面占页——像素面
			// 与图片面都齐了才算）。
		}
		if len(blanks) > 0 {
			// 同一条规则的大量同类硬伤不再逐条 fail（200 页册 99 个近空白页曾把
			// 回执刷到 15KB、汇总段还原样重复）——聚合成一行，逐条落明细。
			r.failRule(ldvBlankRuleLine(blanks), fmt.Sprintf("空白页 %d 处", len(blanks)))
			detail = append(detail, fmt.Sprintf("空白页（%d 处，<0.5%%）：", len(blanks)))
			for _, k := range blanks {
				detail = append(detail, fmt.Sprintf("  第 %d 页墨覆盖 %.2f%%", k.Page, k.InkPctPage*100))
			}
		}
	} else {
		// 硬检面没执行不能算通过（2026-12-06 审计 AP3-02）：poppler 缺席或超时时
		// 空白页这一项硬伤没查，此前只记一行信息，回执结论却是「✓ 全部通过」。
		r.failRule(fmt.Sprintf("版面机检未执行：像素面不可用（%v）——空白页 / 墨覆盖没查，本回执不代表版面通过", perr), "版面机检未执行（像素面不可用）")
	}

	// ② 文本面：bbox 越界。
	pages, terr := docmd.PDFTextBBoxes(pdfPath)
	if terr == nil {
		var overflowPages []int
		var overflowItems []string
		for pi, pg := range pages {
			for _, w := range pg.Words {
				if w.XMax > pg.Width+0.5 || w.XMin < -0.5 {
					overflowPages = append(overflowPages, pi+1)
					overflowItems = append(overflowItems, fmt.Sprintf("第 %d 页词 %q xMax=%.1f 超页宽 %.1f", pi+1, ldvShort(w.Text, 16), w.XMax, pg.Width))
				}
			}
		}
		if len(overflowItems) > 0 {
			r.failRule(ldvOverflowRuleLine(overflowPages, overflowItems), fmt.Sprintf("文本越界 %d 处", len(overflowItems)))
			detail = append(detail, fmt.Sprintf("文本越界（%d 处）：", len(overflowItems)))
			for _, it := range overflowItems {
				detail = append(detail, "  "+it)
			}
		}
	} else {
		// 同上：文本越界是硬伤，没查就是没通过。
		r.failRule(fmt.Sprintf("版面机检未执行：文本 bbox 面不可用（%v）——文本越界没查，本回执不代表版面通过", terr), "版面机检未执行（文本 bbox 面不可用）")
	}

	// ③ 图片面：有效 ppi + 图面折算占版（逐页图面同时留给 ⑤ 的稀疏页豁免）。
	var imgs []docmd.PDFImageInfo
	imgs, ierr := docmd.PDFImagesInfo(pdfPath)
	if ierr == nil {
		low := 0
		var lowItems []string
		var imgAreaPt float64
		var pagesAreaPt float64
		for _, pg := range pages {
			pagesAreaPt += pg.Width * pg.Height
		}
		// 源图清晰度纪律（fbmyab70cs-0）：有效 ppi 按渲染输出像素计——重采样
		// 放大的低清源图（旧稿缩略图 PIL 拉大后插入）同样合格，输出 ppi 合格
		// ≠ 源图清晰。确定性「源图原始像素 vs 落纸宽度」审计归 fig_inventory
		// docx 能力件；这里把口径钉在回执里防机检误导验收。
		if strings.EqualFold(filepath.Ext(strings.TrimSpace(p.Docx)), ".docx") && len(imgs) > 0 {
			r.line("    [warn] 有效 ppi 按渲染输出像素计——重采样放大的低清源图同样合格（输出 ppi 合格≠源图清晰）；老图小图按原始像素×落纸宽度折算真 ppi 核对")
		}
		for _, im := range imgs {
			// 插入尺寸（in）=像素/ppi → ×72 折 pt²。此前分子按 in²、分母按 pt²
			// （且只取第一页），差 72²=5184 倍——真实 16% 占版报成 0.0%（太化南厂
			// 实测，2026-12-23 修）。分母=全册逐页版面合计；页数据缺席时如实说
			// 不可算，不报 0%。
			if im.XPPI > 0 && im.YPPI > 0 {
				imgAreaPt += (float64(im.Width) / im.XPPI * 72) * (float64(im.Height) / im.YPPI * 72)
			}
			if im.XPPI < 96 || im.YPPI < 96 {
				low++
				lowItems = append(lowItems, fmt.Sprintf("第 %d 页图片 %d×%d 有效 %.0fppi", im.Page, im.Width, im.Height, (im.XPPI+im.YPPI)/2))
			}
		}
		// 低 ppi 图片同属「同一条消息刷屏」形态（2026-12-27 回执聚合批）：≤3 条
		// 逐条列（信息不减），更多聚合成一行（页码列表截 10 个），逐条落明细。
		if len(lowItems) > 0 {
			if len(lowItems) <= 3 {
				for _, it := range lowItems {
					r.line("    [warn] %s（<96=插入尺寸放大，打印可能糊）", it)
				}
			} else {
				lowPages := make([]int, 0, len(lowItems))
				for _, im := range imgs {
					if im.XPPI < 96 || im.YPPI < 96 {
						lowPages = append(lowPages, im.Page)
					}
				}
				pagesStr, truncated := ldvAggPages(lowPages, ldvAggListMax)
				more := ""
				if truncated {
					more = fmt.Sprintf("…等 %d 处", len(lowItems))
				}
				r.line("    [warn] 低 ppi 图片 ×%d：第 %s 页%s（有效 ppi<96=插入尺寸放大，打印可能糊）", len(lowItems), pagesStr, more)
			}
			detail = append(detail, fmt.Sprintf("低 ppi 图片（%d 张，<96ppi）：", len(lowItems)))
			detail = append(detail, lowItems...)
		}
		if pagesAreaPt > 0 {
			r.line("[3] 图片 %d 张（有效 ppi<96 共 %d 张）；图面折算占版 %.1f%%（图面合计 %.0f pt² / 全册版面 %.0f pt²；同位图重叠按上界计）", len(imgs), low, imgAreaPt/pagesAreaPt*100, imgAreaPt, pagesAreaPt)
		} else {
			r.line("[3] 图片 %d 张（有效 ppi<96 共 %d 张）；图面折算占版不可算（无页面积数据）", len(imgs), low)
		}
	} else {
		r.line("[3] 图片面不可用（%v）", ierr)
	}

	// ④ 墨覆盖两口径总览（默认公布口径=整页面积分母；已占用版面分母同给）。
	if len(inks) > 0 {
		r.line("[4] 逐页墨覆盖（页面积%% / 已占用版面%%——对外报数注明口径）：")
		// 回执仍截 40 页；全册逐页两口径进明细文件（2026-12-27 回执聚合批）。
		for i, k := range inks {
			if i >= 40 {
				r.line("    …余 %d 页略", len(inks)-i)
				break
			}
			r.line("    P%-3d %5.1f%%  %5.1f%%", k.Page, k.InkPctPage*100, k.InkPctOcc*100)
		}
		detail = append(detail, fmt.Sprintf("逐页墨覆盖（%d 页，页面积%% / 已占用版面%%）：", len(inks)))
		for _, k := range inks {
			detail = append(detail, fmt.Sprintf("  P%-3d %5.1f%%  %5.1f%%", k.Page, k.InkPctPage*100, k.InkPctOcc*100))
		}
	}
	// ⑤ 稀疏页（2026-12-23 太化南厂反馈 5.2 起；2026-12-25 改相对口径）：旧口径
	// 「正文页墨覆盖 <8% 绝对线」在五号字正文册上把 38 页里的 35 页都报成稀疏页
	// （太化南厂基坑支护实测——满页文字的墨覆盖本来就只有 5~7%，那条线只对上一份
	// 字号更大的册子碰巧合适）。现在线 = 全册正文页墨覆盖中位数的一半（夹在
	// [0.5%, 8%]）：只报「不到半页」的正文页；封面（前 2 页）、目录页（按点线引导符
	// 认，跨页的尾部也算）与尾页豁免；图面占该页 ≥25% 的页豁免（线条图墨少，但版面
	// 是被占着的）。warn 不 fail。
	if len(inks) > 0 {
		imgArea := map[int]float64{}
		for _, im := range imgs {
			if im.XPPI > 0 && im.YPPI > 0 {
				imgArea[im.Page] += (float64(im.Width) / im.XPPI * 72) * (float64(im.Height) / im.YPPI * 72)
			}
		}
		isToc := func(page int) bool { return page <= len(pages) && ldvTocPage(pages[page-1]) }
		var body []float64
		for _, k := range inks {
			if k.Page > 2 && k.Page < len(inks) && !isToc(k.Page) && k.InkPctPage >= 0.005 {
				body = append(body, k.InkPctPage)
			}
		}
		limit := ldvSparseLimit(body)
		byPage := map[int]ldvInkRow{}
		for _, k := range inks {
			byPage[k.Page] = k
		}
		exempt := func(page int) bool {
			if isToc(page) {
				return true
			}
			if page > len(pages) {
				return false // 页尺寸数据缺席：不豁免
			}
			return imgArea[page] >= 0.25*pages[page-1].Width*pages[page-1].Height
		}
		sparse := ldvSparsePages(inks, limit, len(inks), exempt)
		r.line("[5] 稀疏页 %d 页（线=正文页墨覆盖中位数的一半=%.1f%%；封面/目录/尾页与图面占页 ≥25%% 的页豁免）", len(sparse), limit*100)
		if len(sparse) > 8 {
			// 同上（2026-12-27 回执聚合批）：>8 页不再逐页刷 warn 行，聚合成一行
			//（页码列表截 10 个+墨覆盖范围），逐条落明细。
			minv, maxv := byPage[sparse[0]].InkPctPage, byPage[sparse[0]].InkPctPage
			for _, p := range sparse {
				if byPage[p].InkPctPage < minv {
					minv = byPage[p].InkPctPage
				}
				if byPage[p].InkPctPage > maxv {
					maxv = byPage[p].InkPctPage
				}
			}
			pagesStr, truncated := ldvAggPages(sparse, ldvAggListMax)
			more := ""
			if truncated {
				more = fmt.Sprintf("…等 %d 页", len(sparse))
			}
			r.line("    [warn] 疑似稀疏页 ×%d：第 %s 页%s（墨覆盖 %.1f%%~%.1f%%／线 %.1f%%——不到半页，多半由图表整体换页造成，目视确认）", len(sparse), pagesStr, more, minv*100, maxv*100, limit*100)
		} else {
			for _, p := range sparse {
				r.line("    [warn] 疑似稀疏页：第 %d 页墨覆盖 %.1f%%／已占用版面 %.1f%%——不到半页，多半由图表整体换页造成，目视确认", p, byPage[p].InkPctPage*100, byPage[p].InkPctOcc*100)
			}
		}
		if len(sparse) > 0 {
			detail = append(detail, fmt.Sprintf("稀疏页（%d 页，线 %.1f%%；封面/目录/尾页与图面占页豁免）：", len(sparse), limit*100))
			for _, p := range sparse {
				detail = append(detail, fmt.Sprintf("  第 %d 页墨覆盖 %.1f%%／已占用版面 %.1f%%", p, byPage[p].InkPctPage*100, byPage[p].InkPctOcc*100))
			}
		}
	}
	// detail_file（可选，layout 门独有，2026-12-27 回执聚合批）：同类硬伤在回执
	// 聚合成行后，逐条页码与数值全量写这里。落点解析与 longdoc_build 的
	// output_path 同一套（锚=workspace 或 docx 推得的工作区；相对路径推不出
	// 锚=拒绝，不落别处）。落盘失败不拦验证结论，回执如实注明。
	if strings.TrimSpace(p.DetailFile) != "" && len(detail) > 0 {
		abs, werr := p.anchor.resolve(p.DetailFile, "detail_file")
		if werr != nil {
			r.line("[warn] detail_file 解析失败（%v）——逐条明细只保留在上方回执", werr)
		} else {
			body := strings.Join(append([]string{fmt.Sprintf("longdoc_verify · layout 逐条明细（输入 %s）", src), ""}, detail...), "\n") + "\n"
			// 父目录不存在就建（与同包 manifest 落盘同一惯例）。
			if werr := os.MkdirAll(filepath.Dir(abs), 0o755); werr != nil {
				r.line("[warn] detail_file 建父目录失败（%v）——逐条明细只保留在上方回执", werr)
			} else if werr := os.WriteFile(abs, []byte(body), 0o644); werr != nil {
				r.line("[warn] detail_file 写入失败（%v）——逐条明细只保留在上方回执", werr)
			} else {
				r.line("逐条明细已落文件：%s", abs)
				r.detailPath = abs
			}
		}
	}
	r.line("layout 门说明：空白页/文本越界=硬伤；低 ppi 图片与稀疏页（正文页墨覆盖不足全册正文页中位数的一半，封面/目录/尾页豁免）=warn；表格断表/图题同页等语义面留技能层。")
	return r.String("longdoc_verify · layout"), nil
}

// ldvAggListMax 聚合行里最多展开的位置数（chart_gen 排版自检「展开前 5、余数
// 注明」同思想的 layout 口径，2026-12-27 回执聚合批取 10）。
const ldvAggListMax = 10

// ldvAggPages 页码列表串（"4,6,8" 形态）：最多列 maxN 个；截断时返回
// truncated=true，调用方自行补「…等 N 处」。
func ldvAggPages(pages []int, maxN int) (string, bool) {
	list := pages
	if len(list) > maxN {
		list = list[:maxN]
	}
	parts := make([]string, 0, len(list))
	for _, pg := range list {
		parts = append(parts, strconv.Itoa(pg))
	}
	return strings.Join(parts, ","), len(pages) > maxN
}

// ldvBlankRuleLine 空白页聚合行（2026-12-27 回执聚合批）：同一条规则的大量同类
// 硬伤此前逐条 fail、汇总段还原样重复（200 页册 99 个近空白页，回执约 15KB）。
// ≤10 条逐条全列（页码+各自数值，信息不减）；更多列前 10 个页码+墨覆盖范围。
func ldvBlankRuleLine(blanks []ldvInkRow) string {
	n := len(blanks)
	if n <= ldvAggListMax {
		parts := make([]string, 0, n)
		for _, k := range blanks {
			parts = append(parts, fmt.Sprintf("第 %d 页墨覆盖 %.2f%%", k.Page, k.InkPctPage*100))
		}
		return fmt.Sprintf("空白页 ×%d：%s（<0.5%%）——成册出现空白页=分页/空段问题", n, strings.Join(parts, "、"))
	}
	min, max := blanks[0].InkPctPage, blanks[0].InkPctPage
	pages := make([]int, 0, n)
	for _, k := range blanks {
		if k.InkPctPage < min {
			min = k.InkPctPage
		}
		if k.InkPctPage > max {
			max = k.InkPctPage
		}
		pages = append(pages, k.Page)
	}
	pagesStr, truncated := ldvAggPages(pages, ldvAggListMax)
	more := ""
	if truncated {
		more = fmt.Sprintf("…等 %d 处", n)
	}
	return fmt.Sprintf("空白页 ×%d：第 %s 页%s（墨覆盖 %.2f%%~%.2f%%，<0.5%%）——成册出现空白页=分页/空段问题", n, pagesStr, more, min*100, max*100)
}

// ldvOverflowRuleLine 文本越界聚合行（2026-12-27 回执聚合批）：此前前 8 条逐条
// fail+一条计数行、汇总段再全部重复；现 ≤3 条逐条全列（页码+词+数值），更多
// 聚合成一行（页码列表截 10 个），逐词明细落明细文件。
func ldvOverflowRuleLine(pages []int, items []string) string {
	n := len(items)
	if n <= 3 {
		return fmt.Sprintf("文本越界 ×%d：%s（物理裁切，渲染才能看到）", n, strings.Join(items, "、"))
	}
	pagesStr, truncated := ldvAggPages(pages, ldvAggListMax)
	more := ""
	if truncated {
		more = fmt.Sprintf("…等 %d 处", n)
	}
	return fmt.Sprintf("文本越界 ×%d：第 %s 页%s（词 bbox 超页宽=物理裁切，渲染才能看到）", n, pagesStr, more)
}

// ldvPageInk 单页墨覆盖：整页面积分母 / 已占用版面（墨 bbox）分母两个口径。
type ldvInkRow struct {
	Page                  int
	InkPctPage, InkPctOcc float64
}

// ldvSparseLimit 稀疏页判定线 = 正文页墨覆盖中位数的一半，夹在 [0.5%, 8%]；没有
// 正文页数据时给 4%（与旧绝对线同量级的保守值）。
func ldvSparseLimit(body []float64) float64 {
	if len(body) == 0 {
		return 0.04
	}
	sorted := append([]float64(nil), body...)
	sort.Float64s(sorted)
	med := sorted[len(sorted)/2]
	if len(sorted)%2 == 0 {
		med = (sorted[len(sorted)/2-1] + med) / 2
	}
	limit := med * 0.5
	if limit < 0.005 {
		limit = 0.005
	}
	if limit > 0.08 {
		limit = 0.08
	}
	return limit
}

// ldvSparsePages 稀疏页页码（升序）：墨覆盖在 [0.5%, 线) 之间的正文页（前 2 页与
// 第 last 页豁免；空白页归硬伤不在这里重复；刚好在线上=正好半页，不报）；exempt=true
// 的页豁免。
func ldvSparsePages(inks []ldvInkRow, limit float64, last int, exempt func(page int) bool) []int {
	var out []int
	for _, k := range inks {
		if k.Page <= 2 || k.Page >= last || k.InkPctPage < 0.005 || k.InkPctPage >= limit {
			continue
		}
		if exempt != nil && exempt(k.Page) {
			continue
		}
		out = append(out, k.Page)
	}
	return out
}

// ldvTocPage 目录页判定：静态目录行的点线引导符在 pdftotext -bbox 里是带一串点号的
// 词（「编制说明.......4」），一页上这种词 ≥3 个即目录页——目录跨页时尾部那几行也认
// 得出来（太化南厂实测：目录第 2 页只有 10 来条，按「前 2 页豁免」会把它当稀疏页）；
// 正文里不会连出三个带点线引导符的词。
func ldvTocPage(pg docmd.PDFPageText) bool {
	n := 0
	for _, w := range pg.Words {
		if strings.Contains(w.Text, "........") {
			n++
		}
	}
	return n >= 3
}

// ldvPageInk 单页墨分析：返回 (墨像素占比, 整页分母覆盖, 已占用分母覆盖)；
// 解码失败返回 -1。
func ldvPageInk(png string) (float64, float64, float64) {
	f, err := os.Open(png)
	if err != nil {
		return -1, 0, 0
	}
	defer func() { _ = f.Close() }()
	img, err := pngDecode(f)
	if err != nil {
		return -1, 0, 0
	}
	b := img.Bounds()
	total := 0
	ink := 0
	minX, minY, maxX, maxY := b.Dx(), b.Dy(), 0, 0
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			rr, gg, bb, _ := img.At(x, y).RGBA()
			total++
			// 墨判定：任一通道低于 75%亮度（灰框/淡色都算墨——版面占用语义）。
			if rr>>8 < 192 || gg>>8 < 192 || bb>>8 < 192 {
				ink++
				if x < minX {
					minX = x
				}
				if x > maxX {
					maxX = x
				}
				if y < minY {
					minY = y
				}
				if y > maxY {
					maxY = y
				}
			}
		}
	}
	if total == 0 || ink == 0 {
		return 0, 0, 0
	}
	pctPage := float64(ink) / float64(total)
	bbox := (maxX - minX + 1) * (maxY - minY + 1)
	pctOcc := float64(ink) / float64(bbox)
	return pctPage, pctPage, pctOcc
}

// pngDecode image.Decode 的 png 特化（ink 门同款管线）；同样先探尺寸再解码
// （2026-12-19 审计：png.Decode 也不吃超大宽高头的解压炸弹）。
func pngDecode(f *os.File) (image.Image, error) {
	cfg, err := png.DecodeConfig(f)
	if err != nil {
		return nil, err
	}
	if cfg.Width <= 0 || cfg.Height <= 0 || int64(cfg.Width)*int64(cfg.Height) > ldvMaxDecodePixels {
		return nil, fmt.Errorf("图片尺寸超限（%dx%d，像素总数上限 %d）——解码拒绝", cfg.Width, cfg.Height, ldvMaxDecodePixels)
	}
	if _, err := f.Seek(0, io.SeekStart); err != nil {
		return nil, err
	}
	return png.Decode(f)
}
