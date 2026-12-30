// mdvalidate.go — md_validate（Markdown/Office 文档编号机检，只读确定性）的
// 旁车移植。
//
// V4 源：internal/gaea/tool/builtin/md_validate.go + md_validate_content.go
// （2026-11-20 实测反馈①，9 子代理并行撞号；content=沿江包1 复盘刀4 内容保真
// 对账）。逐字移植；缝：builtin 壳 → officetools 四件套（V4 的 RegisterBuiltin/
// SpaceTag/ReadTarget/Compact* 访问系统声明面不迁），resolveIn→resolveIn
// （officetools 同名帮手，绝对直通 + 相对锚 workRoot）。
package officetools

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"unicode/utf8"

	"gaea-sidecar/internal/docmd"
	"gaea-sidecar/internal/longdocs"
)

// MdValidateTool Markdown/Office 文档编号机检（2026-11-20 实测反馈①：9 个子代理
// 并行写各自编各自的号——表1-4 撞 3 处、表1-8B 撞 3 处、图1-11 跳号，工具侧
// 无提示，只能事后写脚本全量重排返工 2 轮）。三类确定性检查，全只读：
//
//   - numbering：题注编号（表X-Y/图X-Y，含 Table/Figure）唯一性+同章内连续性
//   - orphans：正文引用↔题注双向对账（引用了不存在的表/图；题注从未被引用）
//   - table_columns：Markdown 表格块内各行列数一致性
//   - tone：内部口吻/过程口径词（2026-12-24 太化南厂基坑支护实测反馈 6.3，点名才跑）
//     ——词表与 longdoc_verify provenance 的 tone 共用，逐命中一条硬伤带行号
//   - content：内容保真对账（沿江包1 复盘刀4）——以 source_pdf 原件文字层为基准
//     做 12 字滑窗 n-gram 命中率对账（表格 <98%、段落缺失 >5% 列硬伤，附缺失片段）
//
// docx 输入经 docmd 转 md 后同管线校验（回执行号=md 行号）。
type MdValidateTool struct{ workRoot string }

// NewMdValidateTool 构造。
func NewMdValidateTool(workRoot string) *MdValidateTool {
	return &MdValidateTool{workRoot: workRoot}
}

func (MdValidateTool) Name() string { return "md_validate" }

func (MdValidateTool) Description() string {
	return "对 Markdown 文档（或 docx，自动转 md）做编号机检（只读，确定性，不经模型）：①题注编号唯一性+同章连续性（表1-4/图1-11 类，含 Table/Figure）②引用↔题注双向对账（孤立引用=正文引了不存在的表/图；未引用=题注从未被正文提及）③表格块内列数一致性。多代理并行编写或合并章节后必跑——撞号/跳号/漏引用当场暴露，不要等交付后返工。checks 可选，默认跑 numbering/orphans/table_columns（content 需 source；tone/words/images/headings/order/index_audit 点名才跑）。paths 传多文件=全册并集对账（跨章引用在他章题注中闭合即通过，撞号跨文件可检出）；单文件模式下本地无题注的引用归类为 cross_ref（跨章引用·待全册核验）不算硬伤——先跑单章不误报，交付前用 paths 全册复核。回执按硬伤/提示分级（撞号/跳号/孤立引用/列数不一致=硬伤，未引用题注=提示，hints=false 折叠提示）；传 baseline=旧版文档路径只报新增缺陷，直接回答「问题是原有的还是本次引入的」；传 source 跑内容保真对账（12 字滑窗 n-gram，表格命中率<98%/段落缺失>5% 列硬伤附缺失片段——错字丢字单看任一版本发现不了，录入派生 md 后必跑）。"
}

func (MdValidateTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "path":{"type":"string","description":"文档路径（建议绝对路径）：.md 或 .docx；与 paths 至少给一个。相对路径只在带 workspace 或同调用有能推出会话工作区的绝对路径时按会话工作区解析"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——path/paths 写相对路径时用它作锚"},
  "paths":{"type":"array","items":{"type":"string"},"description":"多文件全册模式（可单独给）：各章 md/docx 一起对账，跨章引用闭合即通过、撞号跨文件检出"},
  "checks":{"type":"array","items":{"type":"string","enum":["numbering","orphans","order","table_columns","content","tone","words","images","headings","index_audit"]},"description":"可选，默认跑 numbering/orphans/table_columns（content 需 source，没给则跳过）。tone=内部口吻与过程口径词（按用户…确认/已确认口径/底稿/过程稿/版本1222/本次修改/已删除 等，与 longdoc_verify provenance 的 tone 同一张词表）——正式方案交稿前必点名。words=逐文件回执汉字数（口径=longdoc_manifest words：只数汉字，数字/标点/英文不计），配 words_range 出篇幅判定——长文并行编制的篇幅闭环就用它，别再自写 pwsh 正则逐章数。images=图引存在性（md 里的 ![](路径) 逐个核到真实文件，缺图=硬伤；相对路径按 md 所在目录解析，http/data 跳过，认带 title 与 <角括号>、URL 编码路径）。headings=标题编号机检（跳号/重号/父级缺失/层级与编号段数不符；认点分编号——含「1.」尾句点与「# 文档标题 + ## 1 结论」起始层级偏移——与中文序号「一、」「第X章」「（一）」「（1）」，中文序号的重号/跳号只出提示）。order=题注出现顺序（同章同 kind 逆序检出；numbering 默认含它）。index_audit=章末图表索引与正文题注双向对账（漏行/多余/名称不符）——order 与 index_audit 都可脱离 numbering 单独点名（2026-12-27 审计：此前单独点名会被静默忽略）。未知 checks 名当场报错"},
  "words_range":{"type":"array","items":{"type":"integer"},"description":"可选（checks 含 words 时有效）：[下限, 上限] 两个整数且下限≤上限；给了逐文件判定并提示越界（提示不拦），不给只报数不判"},
  "allow_tone":{"type":"array","items":{"type":"string"},"description":"可选（checks 含 tone 时有效）：放行短语清单——所在行含任一短语则该行免 tone 判（项目耦合的正式术语放行口，provenance 的 allow 同款语义）"},
  "bad_words":{"type":"array","items":{"type":"string"},"description":"可选：项目耦合禁用词的正则清单（R 系列代号、造价金额、chN/figN_M 内部代号进正文等），逐行命中=硬伤；给了就扫，不依赖 checks 点名（2026-12-27 审计补声明：参数早已在收，schema 漏了）"},
  "required":{"type":"array","items":{"type":"string"},"description":"可选：本章必须出现的词清单（关键条款编号等），缺失=提示；给了就扫，不依赖 checks 点名"},
  "source":{"type":"string","description":"基准件路径（content 内容保真对账必填）：PDF 直读文字层；文字层乱码/扫描的原件先备一份基准 md/txt 再传。对派生 md 做逐表/逐段 12 字滑窗 n-gram 命中率对账，表格 <98%、段落缺失 >5% 列硬伤并附缺失片段——错字/丢字单看任一版本发现不了"},
  "hints":{"type":"boolean","description":"false=只报硬伤（撞号/跳号/孤立引用/列数/内容对账）；提示类（未引用题注/跨章待核）只报总数。默认 true 全报"},
  "baseline":{"type":"string","description":"基线文档路径（旧版 md/docx）：给出后按内容主键做差集，只报相对基线新增的缺陷——直接回答「这批问题是原有的还是本次引入的」"}
},
"required":[]
}`)
}

func (MdValidateTool) ReadOnly() bool { return true }

// mdvValidChecks checks 参数的合法名（与 Schema enum 一致）。2026-12-27 审计：
// 未知名此前被静默塞进 run 没人读——checks:["caption_order"] 这类笔误整次调用
// 什么都不跑、回执还报 OK；现在当场报错并列合法名。order 是本次审计新开放的
// 独立点名（原嵌在 numbering 里拆不出来）。
var mdvValidChecks = map[string]bool{
	"numbering": true, "orphans": true, "order": true, "table_columns": true,
	"content": true, "tone": true, "words": true, "images": true,
	"headings": true, "index_audit": true,
}

// ── 编号形态 ──────────────────────────────────────────────────
//
// 题注行：行首（容忍引用块 "> " 前缀）「表/图/Table/Figure + 编号」开头。
// 编号主干：数字段(-或–或—连接)+可选字母尾（表1-13A）；en/em-dash 归一为 -
//（2026-11-21 复盘 B6：中文排版长破折号「表1—3」此前只读到「表1」）。

var reMDVCaption = regexp.MustCompile(`^(?:>\s*)?(表|图|Table|Figure)\s*([0-9]+(?:[-–—][0-9]+)*[A-Za-z]?)\b`)
var reMDVRef = regexp.MustCompile(`(表|图|Table|Figure)\s*([0-9]+(?:[-–—][0-9]+)*[A-Za-z]?)`)

// reMDVDottedCaptionTail 点号编号题注的紧跟形态：编号主干后是「.数字」
// （图3.1、表3-1.2）——点号编号体系按整行跳过（2026-12-27 审计，见 mdvAnalyze）。
var reMDVDottedCaptionTail = regexp.MustCompile(`^[.．][0-9]`)

// mdvCaptionProse 题注编号后面的文字像不像正文而非题注名（2026-12-27 造价场自测
// fbmy5fdqaw-0）。题注名是短语：不带句内标点、不以「的」「如」这类虚词起头、不以逗号
// 冒号收尾、不会很长；「表 9-9 的数据如 表1-1 所示。」「表 3-5 的数据如下：」是以
// 引用开头的正文句。判成正文的行不当题注（否则多出一个幽灵题注，章节内连续性 /
// 逆序 / 索引对账都会被它带歪），整行照常抽引用。四道判据都取「题注名几乎不会
// 出现」的形态，宁可漏判（仍按旧行为当题注、只是引用不再丢）。
func mdvCaptionProse(rest string) (bool, string) {
	s := strings.TrimSpace(rest)
	if s == "" {
		return false, ""
	}
	if i := strings.IndexAny(s, "。；！？"); i >= 0 {
		return true, "题注名里带句内标点「" + string([]rune(s[i:])[0]) + "」"
	}
	if strings.HasSuffix(s, "，") || strings.HasSuffix(s, "：") || strings.HasSuffix(s, ":") {
		return true, "以逗号 / 冒号收尾"
	}
	first := string([]rune(s)[0])
	if strings.Contains("的所如之而则均皆也", first) {
		return true, "编号后紧跟虚词「" + first + "」"
	}
	if utf8.RuneCountInString(s) > 80 {
		return true, "超过 80 字"
	}
	return false, ""
}

// mdvCompoundPrefixes 复合词前缀（复盘 B6：「附图8」被读作内部引用「图8」、
// 一次报 13 项假阳性——这些是附录/外部编号体系，不参与本文档题注对账，引用
// 扫描前先行中性化）。题注行按行首锚定不受影响（「附图8 …」不以 图/表 起头）。
// 2026-11-28 黄甲反馈补两批：正文复合词（「代表 12 家单位」「施工总平面布置图 2 张」
// 这类被读成图表引用）与标准条文里的表图号（见 reMDVStdRef）。
var mdvCompoundPrefixes = []string{
	"附图", "附表", "插图", "图幅",
	"示意图", "流程图", "布置图", "路线图", "剖面图", "立面图", "断面图", "平面图",
	"管网图", "透视图", "效果图", "鸟瞰图", "框图", "意图", "企图", "宏图", "蓝图",
	"地图", "视图", "制图", "绘图", "试图", "版图",
	"代表", "列表", "报表", "表达", "表明", "表现", "表示", "表述", "表征", "表面",
	"表率", "表白", "表单", "填表", "发表", "秒表", "手表", "钟表", "电表",
	"水表", "气表", "抄表",
}

// reMDVStdRef 标准条文里的表/图号前缀：「GB 36600-2018 表 1」「HJ 25.1 表 2」
// 「DB51/2362 表 4.2」——以及标准号括在括号里的形态「（GB 36600-2018）表1」
// （fbmya7toi8-0：表号跟在闭合括号后，此前不在中和面，被误判孤立引用硬伤）。
// 引的是外部标准的表图，不参与本文档题注对账。前缀须含数字，「附录A 表 3」
// 这类不受影响。
var reMDVStdRef = regexp.MustCompile(`[A-Z]{1,8}[0-9]*(?:/[A-Z0-9]{1,8})?(?:[. ]?[0-9]+)*(?:[-–—][0-9]+)*\s*[）)]?\s*(表|图)`)

func mdvNeutralizeCompounds(ln string) string {
	for _, w := range mdvCompoundPrefixes {
		ln = strings.ReplaceAll(ln, w, "▢▢")
	}
	ln = reMDVStdRef.ReplaceAllStringFunc(ln, func(m string) string {
		r := []rune(m)
		if !strings.ContainsAny(string(r[:len(r)-1]), "0123456789") {
			return m
		}
		return string(r[:len(r)-1]) + "▢"
	})
	return ln
}

// mdvNormNum 编号归一（–/— → -）。
func mdvNormNum(s string) string {
	s = strings.ReplaceAll(s, "–", "-")
	return strings.ReplaceAll(s, "—", "-")
}

// mdvCaption 一个题注记录。
type mdvCaption struct {
	kind string // 归一化：表/Table→表；图/Figure→图
	num  string // 归一编号（en-dash→-）
	name string // 题注名称（编号后的标题文字，索引对账比对用）
	line int    // 1-based
	file string // 所属文件基名（多文件模式定位跨章题注）
}

// mdvRefLoc 一处引用的位置。
type mdvRefLoc struct {
	file string
	line int
}

// mdvKey 归一化主键（kind+num），撞号判定用。
func (c mdvCaption) key() string { return c.kind + c.num }

// mdvMain 编号主干数字段（"1-13A"→[1,13]，尾缀丢弃）。
func (c mdvCaption) main() []int {
	parts := strings.Split(mdvNormNum(c.num), "-")
	out := make([]int, 0, len(parts))
	for _, p := range parts {
		d := strings.TrimRight(p, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz")
		n, err := strconv.Atoi(d)
		if err != nil {
			return out
		}
		out = append(out, n)
	}
	return out
}

// mdvNormalizeKind 中英归一。
func mdvNormalizeKind(k string) string {
	switch k {
	case "Table":
		return "表"
	case "Figure":
		return "图"
	}
	return k
}

// mdvIssue 一条检出项。
type mdvIssue struct {
	kind     string // numbering / orphans / cross_ref / table_columns
	file     string // 多文件模式的归属（单文件可空）
	line     int
	summary  string
	severity string // "hard" 硬伤（撞号/跳号/孤立引用/列数不一致）｜"hint" 提示（未引用题注/跨章待核）——沿江包1 复盘 T2 分级
	key      string // 内容主键（版本无关）：基线对比按它去重，行号漂移不影响
	group    string // 聚合主键（2026-12-27 回执聚合批）：解析后的目标路径等——回执按它把同一条规则的大量同类硬伤合成一行；空=不参与聚合
}

const (
	mdvHard = "hard"
	mdvHint = "hint"
)

// Execute 跑所选检查，聚合回执。paths 多文件=全册并集对账（2026-11-21 反馈
// P1-4：单章模式把合法跨章引用误报「孤立引用」9 条，诱发把有效引用改成模糊
// 描述——单文件时本地无题注的引用改判 cross_ref 待核类，多文件时他章闭合即过）。
// mdvLoaded 一份已载入文本（md 行数组）。dir=源文件所在目录（images 检查用它
// 解析 ![](相对路径)——图引按 md 所在目录出发解析，2026-12-26 夜间自进化批）。
type mdvLoaded struct {
	name  string
	dir   string
	lines []string
}

// mdvLoadText 读一个 md/txt/docx 为文本（docx 经 docmd 转 md）。
func mdvLoadText(src string) (string, error) {
	ext := strings.ToLower(filepath.Ext(src))
	switch ext {
	case ".md", ".markdown", ".txt":
		raw, err := os.ReadFile(src)
		if err != nil {
			return "", fmt.Errorf("读取 %s 失败: %w", src, err)
		}
		return string(raw), nil
	case ".docx":
		md, _, _, err := docmd.ConvertLimit(src, "", 0)
		if err != nil {
			return "", fmt.Errorf("docx 转 md 失败: %w", err)
		}
		return md, nil
	case ".pdf":
		text, _, err := docmd.PdfTextLayer(src, 0)
		if err != nil {
			return "", fmt.Errorf("读 PDF 文字层失败（乱码/扫描件可先备一份基准 md/txt 作 source）: %w", err)
		}
		return text, nil
	default:
		return "", fmt.Errorf("暂支持 md/markdown/txt/docx/pdf（收到扩展名 %q，路径 %s）", ext, src)
	}
}

// mdvAnalyze 跑所选检查（题注编号/引用对账/表格列数/内容保真），返回检出项与
// 对账注记。contentGrams 非 nil 且 run[content] 时对每个派生文件做原件对账。
func mdvAnalyze(loaded []mdvLoaded, run map[string]bool, multi bool, contentGrams map[string]bool, allowTone []string) ([]mdvIssue, strings.Builder) {
	var issues []mdvIssue
	var bNote strings.Builder // 对账汇总注记（跨章闭合数等，非 issue）
	// 2026-12-27 审计：原门=run["numbering"]||run["orphans"]，题注逆序（order）与
	// index_audit 嵌在 `if run["numbering"]` 里——checks:["index_audit"] 单独点名时
	// 整块静默不跑、回执还报 OK。现在四个题注类检查共享题注解析，各自按点名触发
	//（需要题注就解析题注）。
	if run["numbering"] || run["orphans"] || run["order"] || run["index_audit"] {
		var captions []mdvCaption
		refs := map[string][]mdvRefLoc{} // 引用 key → 位置们
		dottedCaptions := 0
		for _, lf := range loaded {
			for i, ln := range lf.lines {
				trimmed := strings.TrimSpace(ln)
				// 2026-12-27 造价场自测（fbmy5fdqaw-0）：行首恰为「表 9-9」的正文行
				//（「表 9-9 的数据如 表1-1 所示。」）此前整行当题注后 continue，行内
				// 引用一个不收——既记下一个幽灵题注，又让「表1-1」丢了唯一的引用。
				// 现在：题注名像正文的（mdvCaptionProse）不当题注、整行照常抽引用；
				// 真题注行只摘掉行首自己的编号再抽——题注名里引了别的图表同样算
				// 引用，而题注自己不能算（否则每个题注都「自引」，未引用检查整项失效）。
				rest := trimmed
				if m := reMDVCaption.FindStringSubmatch(trimmed); m != nil {
					rest = strings.TrimPrefix(trimmed, m[0])
					if prose, _ := mdvCaptionProse(rest); prose {
						rest = trimmed
					} else if reMDVDottedCaptionTail.MatchString(rest) {
						// 2026-12-27 审计：编号后紧跟点号+数字（图3.1/表3-1.2）=点号编号
						// 体系——题注正则只收连字号，「图3.1」此前被读成「图3」，同章
						// 图3.1/图3.2 全部撞成「图3」刷硬伤洪水。按点号体系不参与题注
						// 对账（引用侧 reMDVDottedRef 同口径），回执注明条数。
						dottedCaptions++
					} else {
						captions = append(captions, mdvCaption{
							kind: mdvNormalizeKind(m[1]),
							num:  mdvNormNum(m[2]),
							name: strings.TrimSpace(rest),
							line: i + 1,
							file: lf.name,
						})
					}
				}
				for _, m := range mdvExtractRefs(rest) {
					k := mdvNormalizeKind(m[0]) + mdvNormNum(m[1])
					refs[k] = append(refs[k], mdvRefLoc{file: lf.name, line: i + 1})
				}
			}
		}
		if dottedCaptions > 0 {
			fmt.Fprintf(&bNote, "点号编号题注（图3.1 形态）%d 条未参与对账（点号编号体系不在本题注对账范围）。\n", dottedCaptions)
		}
		if run["numbering"] {
			issues = append(issues, mdvCheckDuplicates(captions)...)
			issues = append(issues, mdvCheckContinuity(captions)...)
		}
		// 题注出现顺序（fbmy4drurf-0：表5-8 排在表5-4 之前逆序无告警，子代理
		// grep 重排 3 轮）；章末图表索引对账（fbmy4drusi-0：索引漏行/名称写错
		// 靠人工 grep 发现）——2026-12-27 审计起 order / index_audit 可独立点名。
		if run["numbering"] || run["order"] {
			issues = append(issues, mdvCheckCaptionOrder(captions)...)
		}
		if run["index_audit"] {
			for _, lf := range loaded {
				issues = append(issues, mdvCheckIndexAudit(lf.name, lf, captions)...)
			}
		}
		if run["orphans"] {
			orphanIssues, crossClosed := mdvCheckOrphans(captions, refs, multi)
			issues = append(issues, orphanIssues...)
			if multi && crossClosed > 0 {
				fmt.Fprintf(&bNote, "跨章引用 %d 处已在全册并集闭合（不误报）。\n", crossClosed)
			}
		}
	}
	if run["headings"] {
		for _, lf := range loaded {
			issues = append(issues, mdvCheckHeadings(lf.name, lf.lines)...)
		}
	}
	if run["table_columns"] {
		for _, lf := range loaded {
			for _, is := range mdvCheckTables(lf.lines) {
				is.file = lf.name
				issues = append(issues, is)
			}
		}
	}
	if run["content"] && len(contentGrams) > 0 {
		for _, lf := range loaded {
			issues = append(issues, mdvCheckContent(lf.name, lf.lines, contentGrams)...)
		}
	}
	if run["tone"] {
		for _, lf := range loaded {
			issues = append(issues, mdvCheckTone(lf.name, lf.lines, allowTone)...)
		}
	}
	if run["images"] {
		for _, lf := range loaded {
			issues = append(issues, mdvCheckImages(lf.name, lf.dir, lf.lines)...)
		}
	}
	return issues, bNote
}

// mdvCheckImages 图引存在性（2026-12-26 夜间自进化批 fbmy4drut8-0/fbmy4drxb-0）：
// md 里的 ![](路径) 逐个核对指向的文件真实存在——分章写作中途就能发现「引用了
// 还没落盘的图」，不要等合并后人工翻目录。相对路径按 md 所在目录出发解析；绝对
// 路径原样；http(s)/data: 直跳过（外部资源不归本机管）。缺图=硬伤（引用了不存在
// 的文件与孤立引用同级）；存在的图不逐条列（回执尾部给一张计数行）。
// 2026-12-27 审计：解析前先剥 title（"…"/'…'）、去 <角括号>、做 URL 解码——
// `![流程](fig.png "图1 流程图")` 此前连 title 带引号一起当路径去 stat，必判
// 「不存在」；引用式图引 ![a][r1] 不匹配本正则，天然不检查、不误报。
var mdvImageRefRe = regexp.MustCompile(`!\[[^\]]*\]\(([^)]+)\)`)

// mdvParseImageRefTarget 图引圆括号内的目标解析：剥 title → 去角括号 → URL 解码。
func mdvParseImageRefTarget(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	// title 与路径之间以空白分隔、以引号包裹：剥掉第一个引号起的尾段。
	if i := strings.IndexAny(s, "\"'"); i >= 0 {
		s = strings.TrimSpace(s[:i])
	}
	if strings.HasPrefix(s, "<") && strings.HasSuffix(s, ">") {
		s = strings.TrimSpace(s[1 : len(s)-1])
	}
	if strings.Contains(s, "%") {
		if dec, err := url.PathUnescape(s); err == nil {
			s = dec
		}
	}
	return s
}

func mdvCheckImages(file, dir string, lines []string) []mdvIssue {
	var out []mdvIssue
	for i, ln := range lines {
		for _, m := range mdvImageRefRe.FindAllStringSubmatch(ln, -1) {
			ref := mdvParseImageRefTarget(m[1])
			if ref == "" || strings.HasPrefix(ref, "http://") || strings.HasPrefix(ref, "https://") || strings.HasPrefix(ref, "data:") {
				continue
			}
			target := ref
			if !filepath.IsAbs(target) {
				target = filepath.Join(dir, ref)
			}
			if _, err := os.Stat(target); err == nil {
				continue
			}
			out = append(out, mdvIssue{kind: "images", file: file, line: i + 1, severity: mdvHard,
				key:     "images:" + ref,
				group:   target, // 聚合主键=解析后的目标路径（2026-12-27 回执聚合批）：200 个图引指向同一个不存在的文件此前逐行刷 40KB
				summary: fmt.Sprintf("图引指向的文件不存在：%s（按 md 所在目录解析为 %s）——插图未落盘就先引了，落图或改引用", ref, target)})
		}
	}
	return out
}

// ── 同类硬伤聚合（2026-12-27 回执聚合批，实测反馈 fbmy5fk230-0）────────────
// 200 个图引指向同一个不存在的文件，回执曾逐行刷 40KB「图引指向的文件不存在：
// 同一个路径」。images 的发现带 group（=解析后的目标路径），回执输出前按
// 「规则+去重后的根因」聚合：每个缺失路径一行「×N → 同一路径 …（首例 L8，末例
// L3391）」；单条发现原样透传（信息不减）；缺失路径超过 mdvAggImageMax 个时
// 其余折叠。tone/bad_words 等其它检查的逐命中行嵌着该行独有的上下文摘录，且
// md_validate 无明细落盘参数可收容被折叠的内容——不在本批聚合，照旧逐条。

// mdvAggImageMax 回执里展开的缺失路径组数上限，其余折叠成一行。
const mdvAggImageMax = 20

// mdvAggregateImages images 硬伤按解析后的目标路径聚合成行。入参 issue 序列已按
// 文件/行号排序（Execute 的硬伤排前面那趟），组内首例/末例即按该序取。单条发现
// 与单条组原样透传；折叠行插在最后一个展开组之后。
func mdvAggregateImages(issues []mdvIssue) []mdvIssue {
	type imgGrp struct {
		firstIdx int
		idxs     []int
	}
	groups := map[string]*imgGrp{}
	var order []string
	for idx, is := range issues {
		if is.group == "" {
			continue
		}
		g := groups[is.group]
		if g == nil {
			g = &imgGrp{firstIdx: idx}
			groups[is.group] = g
			order = append(order, is.group)
		}
		g.idxs = append(g.idxs, idx)
	}
	if len(order) == 0 {
		return issues
	}
	skip := map[int]bool{}
	foldGroups, foldIssues := 0, 0
	lastFirstIdx := -1
	for gi, key := range order {
		g := groups[key]
		if gi >= mdvAggImageMax {
			// 折叠组：整组不展开（路径不点名），只在折叠行里给组数与处数。
			for _, ix := range g.idxs {
				skip[ix] = true
			}
			foldGroups++
			foldIssues += len(g.idxs)
			continue
		}
		lastFirstIdx = g.firstIdx
		if len(g.idxs) == 1 {
			continue // 单条发现：透传原文（首例行原样，信息不减）
		}
		for _, ix := range g.idxs[1:] {
			skip[ix] = true
		}
		first := issues[g.firstIdx]
		last := issues[g.idxs[len(g.idxs)-1]]
		loc := func(m mdvIssue) string {
			if m.file != "" && m.file != first.file {
				return m.file + " L" + strconv.Itoa(m.line)
			}
			return "L" + strconv.Itoa(m.line)
		}
		issues[g.firstIdx] = mdvIssue{kind: first.kind, severity: first.severity, group: first.group,
			summary: fmt.Sprintf("图引指向的文件不存在 ×%d → 同一路径 %s（首例 %s，末例 %s）——插图未落盘就先引了，落图或改引用",
				len(g.idxs), first.group, loc(first), loc(last))}
	}
	// 重建输出：被合并/折叠的组员行跳过（聚合行已取代首例）；折叠行插在最后
	// 一个展开组之后。此处必须无条件重建——只改首例不删组员会把 50 行原样留下。
	fold := mdvIssue{}
	if foldGroups > 0 {
		fold = mdvIssue{kind: "images", severity: mdvHard,
			summary: fmt.Sprintf("另有 %d 个缺失路径未展开（涉及 %d 处图引；先补上面 %d 个路径的图，重跑再看余下）", foldGroups, foldIssues, mdvAggImageMax)}
	}
	out := make([]mdvIssue, 0, len(issues))
	inserted := false
	for idx, is := range issues {
		if skip[idx] {
			continue
		}
		out = append(out, is)
		if foldGroups > 0 && idx == lastFirstIdx && !inserted {
			out = append(out, fold)
			inserted = true
		}
	}
	if foldGroups > 0 && !inserted {
		out = append(out, fold)
	}
	return out
}

// mdvCheckTone 内部口吻/过程口径词（词表=longdocs.LdvTonePatterns，与 longdoc_verify
// provenance 的 tone 同一张表）。按行匹配、逐命中一条硬伤带行号与上下文——md 是
// 源文件，行号即精确位置：起草阶段就该清掉，不要等进了 docx 才被 provenance 拦。
// 不跳过代码块/引用行：正式方案里这些位置同样不许出现。allowTone=项目级放行短语
// （fbmy49k0c5-0：所在行含任一短语则该行免判——正式行业术语按项目放行，不动共享词表）。
func mdvCheckTone(file string, lines []string, allowTone []string) []mdvIssue {
	var out []mdvIssue
	for i, ln := range lines {
		if mdvLineAllowed(ln, allowTone) {
			continue
		}
		for _, m := range longdocs.ToneMatches(ln) {
			label, word := m[0].(string), m[1].(string)
			// 2026-12-27 审计：撤销「疑似跨词边界误伤」标注。来历：词表原收「过程资
			// 料」，会命中「安全管理全过程资料」这类跨词边界子串，当时加了「命中两
			// 侧都是汉字就标注」供人工确认（fbmy4em43r-0 相关）。后来 fbmy49k0c5 把
			// 行业正式术语从词表摘除，剩下的都是完整复合词（内部口径/底稿/确认口径/
			// 版本1222…）——中文没有可判定的词界，「两侧都是汉字」对几乎所有真命中
			// 都成立（真命中也常嵌在长串里），标注刷在真命中上反而失去区分度；且可
			// 判定的误伤形态（命中是另一个更长词表词的子串）在本词表下不会出现——
			// ToneMatches 逐模式非重叠扫描、交替分支长词在前，包含形态不会各自命中。
			// 误伤治理回到两条正路：词级问题改共享词表（摘词），项目耦合的正式术语
			// 走 allow_tone 整行放行。
			summary := fmt.Sprintf("内部口吻/过程口径（%s）「%s」：%s——正式文本只写正式依据（文件名/标准号/设计口径），不写沟通过程、过程稿名与内部版本代号", label, word, mdvSnipLine(ln, word))
			out = append(out, mdvIssue{kind: "tone", file: file, line: i + 1, severity: mdvHard,
				key:     "tone:" + word + ":" + strings.TrimSpace(ln),
				summary: summary})
		}
	}
	return out
}

// mdvLineAllowed 项目级放行短语（fbmy49k0c5-0）：所在行含任一 allow_tone 短语则
// 该行免 tone 判——正式行业术语按项目放行，不动共享词表。
func mdvLineAllowed(ln string, allow []string) bool {
	for _, a := range allow {
		if strings.TrimSpace(a) != "" && strings.Contains(ln, a) {
			return true
		}
	}
	return false
}

// mdvSnipLine 命中处的上下文：命中词前后各 18 字（不越出行），命中词用【】标出。
func mdvSnipLine(ln, word string) string {
	rs := []rune(ln)
	ws := []rune(word)
	for i := 0; i+len(ws) <= len(rs); i++ {
		if string(rs[i:i+len(ws)]) == word {
			a, b := i, i+len(ws)
			for k := 0; k < 18 && a > 0; k++ {
				a--
			}
			for k := 0; k < 18 && b < len(rs); k++ {
				b++
			}
			out := string(rs[a:i]) + "【" + word + "】" + string(rs[i+len(ws):b])
			if a > 0 {
				out = "…" + out
			}
			if b < len(rs) {
				out += "…"
			}
			return out
		}
	}
	return word
}

// ── 引用抽取（fbmy4drurs-0 / 4elxbo / 4empgo 三条误报收紧，2026-12-27 夜间批）──
//
// 护栏顺序：复合词/标准条文中性化（原有）→ 范围列举整段中性化（「表5-1 至表5-3 /
// 图5-1 至 5-12」拆号报孤立的根因；明细缺题注由 numbering 连续性兜底）→ 来源文献
// 三层编号中性化（「图 3.1-2」x.y-z 含点=来源文献编号体系，本册题注正则本就不收
// 点号，引用侧同步对齐）→ 逐命中两道护栏：「表/图」前紧邻汉字（水表/电表）不命中、
// 编号后紧跟量词（只/张/套…）不认定。
var (
	reMDVDottedRef = regexp.MustCompile(`(表|图|Table|Figure)\s*[0-9]+\.[0-9]+(?:[-–—][0-9]+)*`)
	// 2026-12-27 审计：第二个 kind 的可选组原写成 (?:表 |图 |Table |Figure )——kind
	// 后必须带空格，紧凑无空格「表5-1至表5-3」整段漏网、被拆成两个孤立引用；改
	// (?:\s*(?:表|图|Table|Figure)\s*)?（带不带空格都收），连接符补全角「～」
	//（「表5-1～表5-3」同病同修）。
	reMDVRangeRef   = regexp.MustCompile(`(表|图|Table|Figure)\s*[0-9]+(?:[-–—][0-9]+)*\s*(?:至|~|～)\s*(?:\s*(?:表|图|Table|Figure)\s*)?[0-9]+(?:[-–—][0-9]+)*`)
	reMDVQuantifier = regexp.MustCompile(`^ *(只|张|套|个|台|组|次|份|根|处|项|块|部|片)`)
)

// mdvExtractRefs 行内图表引用抽取（带误报护栏），返回 [kind, num]。
func mdvExtractRefs(ln string) [][2]string {
	s := mdvNeutralizeCompounds(ln)
	s = reMDVDottedRef.ReplaceAllString(s, "▢")
	s = reMDVRangeRef.ReplaceAllString(s, "▢▢")
	var out [][2]string
	for _, loc := range reMDVRef.FindAllStringSubmatchIndex(s, -1) {
		end := loc[5]
		for end < len(s) && s[end] == ' ' {
			end++
		}
		if end < len(s) && reMDVQuantifier.MatchString(s[end:]) {
			continue // 编号后紧跟量词 = 数量表述（水表 2 只）不是引用
		}
		out = append(out, [2]string{s[loc[2]:loc[3]], s[loc[4]:loc[5]]})
	}
	return out
}

// ── 题注出现顺序（fbmy4drurf-0）────────────────────────────────────────
// 同文件、同 kind、同章（首段相同）内，题注按出现顺序的编号须不倒退——扩写把
// 新表排成表5-8 却出现在表5-4 之前，此前无任何告警。
func mdvCheckCaptionOrder(captions []mdvCaption) []mdvIssue {
	type groupKey struct{ file, kind, chapter string }
	prev := map[groupKey][]int{}
	var out []mdvIssue
	for _, c := range captions {
		main := c.main()
		if len(main) == 0 {
			continue
		}
		g := groupKey{c.file, c.kind, strconv.Itoa(main[0])}
		last := prev[g]
		if len(last) > 0 && mdvSegsLess(main, last) {
			out = append(out, mdvIssue{kind: "order", file: c.file, line: c.line, severity: mdvHard,
				// 2026-12-27 审计：原 key 混入文件名与行号——基线异名文件、行号漂移
				// 时同一缺陷被当新增，基线差集失效；改纯内容主键（kind+编号）。
				key:     "order:" + c.kind + c.num,
				summary: fmt.Sprintf("题注逆序：%s（L%d）出现在 %s 之后——扩写补表请按编号顺序插入或全局重排引用", c.kind+c.num, c.line, mdvJoinSegs(last))})
		}
		prev[g] = main
	}
	return out
}

// mdvSegsLess 段序列字典序比较（a < b 返回 true）。
func mdvSegsLess(a, b []int) bool {
	for i := range a {
		if i >= len(b) {
			return false
		}
		if a[i] != b[i] {
			return a[i] < b[i]
		}
	}
	return false
}

func mdvJoinSegs(segs []int) string {
	return mdvJoinSegsSep(segs, "-")
}

// mdvJoinSegsSep 段序列拼编号串（sep="-" 题注形态；sep="." 标题编号形态）。
func mdvJoinSegsSep(segs []int, sep string) string {
	parts := make([]string, 0, len(segs))
	for _, v := range segs {
		parts = append(parts, strconv.Itoa(v))
	}
	return strings.Join(parts, sep)
}

// ── 标题编号机检（fbmy4drjkb-0 / 4drus6-0；2026-12-27 四板块自测批扩：fbmy5fhss7-0 + 文学 L5）──
// 点分编号（1 / 3.1 / 2.4.4）的规则：
//
//	① 层级标记数 = 编号段数 + 文档偏移（「### 8.6」三级标记两段编号=误降级，实测连续
//	   3 个二级章被降级靠节计数异常才发现）；② 同父子号必须 +1 递进（2.4.4→2.4.7
//	   跳号）；③ 同父路径不得重复（重复「## 7.8」）；④ 父级标题须先出现（2.4.7 无
//	   2.4 前缀）；⑤ 子标题须比父标题恰深一级（「## 3.1」挂在「## 3」下=同级、
//	   「#### 3.1」跳级）。
//
// 文档偏移 = 本文最浅的编号标题（几段编号就对应几级标记）——「# 文档标题 + ## 1 结论
// + ### 3.1」是最常见的中文技术文档结构（说明书、工作区规范块都是），偏移一致不算错。
// 2026-12-27 起三件此前不认的：
//
//	· 「## 1. 结论」的尾句点不算空段——原正则要求数字后紧跟空白，遇到「1.」整行当
//	  未编号跳过，其下「### 3.1」反被报层级不符 + 父级缺失（造价场 fbmy5fhss7-0）；
//	· 一段编号挂在更浅的标题下（H1 书名下的「## 1 结论」、公文形态「（一）」下的
//	  「1. 甲」）只跟同一上级下的同级比（跳号 / 重号 / 层级一致是硬伤），不做绝对
//	  层级判定；
//	· 中文序号体系（文学 L5）：「一、」「第一章 / 第1章 / 第一回 / 第一卷…」「（一）」
//	  「（1）」的重号 / 跳号 / 上级缺失只出提示（卷结构重起号等有意为之很常见），
//	  同类编号直接挂在同类编号下、同上级下层级忽深忽浅这两类结构错才是硬伤；
//	  「第X章」「五、」同时充当点分编号的父（「### 1.1」挂在「## 第一章」下合法）。
//
// 未编号标题不查（概述/前言类合法），但它们是括号序号 / 公文形态的上位，参与父级链；
// 代码块里的「# 注释 / ## 示例」不是标题。
var (
	reMDVHeadingLine    = regexp.MustCompile(`^(#{1,6})\s+(.+?)\s*$`)
	reMDVHeadingClose   = regexp.MustCompile(`\s+#+$`)
	reMDVHeadingDot     = regexp.MustCompile(`^([0-9]+(?:[.．][0-9]+)*)(?:[.．](?:\s|$|[^\s0-9.．])|\s|$)`)
	reMDVHeadingYear    = regexp.MustCompile(`^年`)
	reMDVHeadingCnUnit  = regexp.MustCompile(`^第([0-9]+|[一二三四五六七八九十百千零〇两]+)(章|回|节|卷|篇|部|集|话|幕|折|册|讲|课|记|季|辑)(?:[\s　_＿]|$|[：:、，,．.（）()\-—－·])`)
	reMDVHeadingCnList  = regexp.MustCompile(`^([一二三四五六七八九十百千零〇两]+)(?:、|\s+)`)
	reMDVHeadingParenCn = regexp.MustCompile(`^[（(]([一二三四五六七八九十百千零〇两]+)[)）]`)
	reMDVHeadingParenAr = regexp.MustCompile(`^[（(]([0-9]{1,3})[)）](?:[\s　]|$|[：:、，,．.])`)
)

// mdvHeadingNum 一个编号标题的编号解析。
type mdvHeadingNum struct {
	style  string // dot：阿拉伯点分｜cn：中文章节（第一章 / 一、）｜paren：括号序号（（一）/（1））
	label  string // 回执里的编号原文（点分归一成 "3.1"；尾句点不算）
	segs   []int  // dot：段序列
	val    int    // cn / paren：序号值
	series string // 体系键：dot / 第章 / 第回 … / 、 / （中） / （阿）
	arab   bool   // cn：序号原文是阿拉伯数字（第12章），回执照原样
}

func (h mdvHeadingNum) key() string {
	if h.style == "dot" {
		return "d:" + h.label
	}
	return "c:" + h.series + ":" + strconv.Itoa(h.val)
}

// mdvCnToInt 中文数字（一 / 十一 / 二十 / 一百零八 / 两百…）转整数，上限千级。
func mdvCnToInt(s string) (int, bool) {
	digits := map[rune]int{'零': 0, '〇': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9}
	units := map[rune]int{'十': 10, '百': 100, '千': 1000}
	total, num := 0, 0
	any := false
	for _, r := range s {
		if d, ok := digits[r]; ok {
			num, any = d, true
			continue
		}
		u, ok := units[r]
		if !ok {
			return 0, false
		}
		if u == 10 && num == 0 {
			num = 1 // 「十」= 10、「十一」= 11
		}
		total += num * u
		num = 0
		any = true
	}
	if !any {
		return 0, false
	}
	return total + num, true
}

// mdvIntToCn 整数转中文数字（回执里「期望「三、」」用），万级以上退回阿拉伯数字。
func mdvIntToCn(n int) string {
	if n <= 0 || n >= 10000 {
		return strconv.Itoa(n)
	}
	d := []rune("零一二三四五六七八九")
	out := ""
	th, hu := n/1000, n/100%10
	te, on := n/10%10, n%10
	if th > 0 {
		out += string(d[th]) + "千"
	}
	if hu > 0 {
		out += string(d[hu]) + "百"
	}
	if te > 0 {
		if out != "" && hu == 0 && th > 0 {
			out += "零"
		}
		if te > 1 || out != "" {
			out += string(d[te])
		}
		out += "十"
	}
	if on > 0 {
		if out != "" && te == 0 {
			out += "零"
		}
		out += string(d[on])
	}
	return out
}

// mdvSeriesShow 体系内第 v 号怎么写（「三、」「第12章」「（一）」「（2）」）。
func mdvSeriesShow(series string, v int, arab bool) string {
	switch {
	case series == "、":
		return mdvIntToCn(v) + "、"
	case series == "（中）":
		return "（" + mdvIntToCn(v) + "）"
	case series == "（阿）":
		return "（" + strconv.Itoa(v) + "）"
	}
	if arab {
		return "第" + strconv.Itoa(v) + strings.TrimPrefix(series, "第")
	}
	return "第" + mdvIntToCn(v) + strings.TrimPrefix(series, "第")
}

// mdvParseHeadingNum 标题文字起头的编号：认点分（含「1.」尾句点形态）、中文章节
// （第X章/回/节/卷…）、「一、」、括号序号；「2024 年…」是年份不是编号。
func mdvParseHeadingNum(text string) (mdvHeadingNum, bool) {
	var h mdvHeadingNum
	if m := reMDVHeadingDot.FindStringSubmatch(text); m != nil {
		if reMDVHeadingYear.MatchString(strings.TrimPrefix(text, m[0])) {
			return h, false
		}
		for _, p := range strings.Split(strings.ReplaceAll(m[1], "．", "."), ".") {
			n, _ := strconv.Atoi(p)
			h.segs = append(h.segs, n)
		}
		h.style, h.series = "dot", "dot"
		h.label = mdvJoinSegsSep(h.segs, ".")
		return h, true
	}
	if m := reMDVHeadingCnUnit.FindStringSubmatch(text); m != nil {
		n, ok := mdvNumToInt(m[1])
		if !ok {
			return h, false
		}
		h.style, h.val, h.series = "cn", n, "第"+m[2]
		h.label, h.arab = "第"+m[1]+m[2], m[1][0] >= '0' && m[1][0] <= '9'
		return h, true
	}
	if m := reMDVHeadingCnList.FindStringSubmatch(text); m != nil {
		if n, ok := mdvCnToInt(m[1]); ok {
			h.style, h.val, h.series, h.label = "cn", n, "、", m[1]+"、"
			return h, true
		}
	}
	if m := reMDVHeadingParenCn.FindStringSubmatch(text); m != nil {
		if n, ok := mdvCnToInt(m[1]); ok {
			h.style, h.val, h.series, h.label = "paren", n, "（中）", "（"+m[1]+"）"
			return h, true
		}
	}
	if m := reMDVHeadingParenAr.FindStringSubmatch(text); m != nil {
		n, _ := strconv.Atoi(m[1])
		h.style, h.val, h.series, h.label = "paren", n, "（阿）", "（"+m[1]+"）"
		return h, true
	}
	return h, false
}

// mdvNumToInt 阿拉伯或中文数字串转整数。
func mdvNumToInt(s string) (int, bool) {
	if n, err := strconv.Atoi(s); err == nil {
		return n, true
	}
	return mdvCnToInt(s)
}

func mdvCheckHeadings(file string, lines []string) []mdvIssue {
	type node struct {
		num      mdvHeadingNum
		level    int
		line     int
		numbered bool
		key      string // 自身身份：编号的=体系:编号；不编号的=上位链/标题#第几次
		parent   string // 上位标题的身份（""=前面没有更浅的标题）
		pSeries  string // 上位是编号标题时的体系（""=上位不编号 / 没有上位）
		pSegs    int    // 上位是点分编号时的段数（一章「## 2 方法」= 1）
	}
	// 第一遍：按标题层级维护一条上位链——每个标题的「上位」是它前面最近的更浅标题
	//（编号的或不编号的都算；不编号的按「上位链 + 标题 + 第几次」给唯一身份，各章
	// 反复出现的「小结」互不相干）。
	var nodes []node
	var stack []node
	unnumSeen := map[string]int{}
	fence := ""
	for i, ln := range lines {
		trimmed := strings.TrimSpace(ln)
		if strings.HasPrefix(trimmed, "```") || strings.HasPrefix(trimmed, "~~~") {
			if fence == "" {
				fence = trimmed[:3]
			} else if strings.HasPrefix(trimmed, fence) {
				fence = ""
			}
			continue
		}
		if fence != "" {
			continue
		}
		m := reMDVHeadingLine.FindStringSubmatch(trimmed)
		if m == nil {
			continue
		}
		text := reMDVHeadingClose.ReplaceAllString(m[2], "")
		for len(stack) > 0 && stack[len(stack)-1].level >= len(m[1]) {
			stack = stack[:len(stack)-1]
		}
		n := node{level: len(m[1]), line: i + 1}
		if len(stack) > 0 {
			n.parent = stack[len(stack)-1].key
			if stack[len(stack)-1].numbered {
				n.pSeries = stack[len(stack)-1].num.series
				n.pSegs = len(stack[len(stack)-1].num.segs)
			}
		}
		if num, ok := mdvParseHeadingNum(text); ok {
			n.num, n.numbered = num, true
			n.key = num.key()
		} else {
			birth := n.parent + "\x00" + text
			unnumSeen[birth]++
			n.key = n.parent + "/u:" + text + "#" + strconv.Itoa(unnumSeen[birth])
		}
		nodes = append(nodes, n)
		stack = append(stack, n)
	}

	// 文档偏移 k：拿「自成体系」的点分编号算——两段以上的全算；一段编号里前面没有
	// 更浅标题的、或挂在无编号标题下的（H1 书名下的「## 1 结论」）算，挂在别的编号
	// 标题下的（公文形态「（一）」下的「1. 甲」）不算。最浅的编号标题几段编号，它就
	// 该是几级标记。章必须算进来：只拿小节算的话，「#### 3.1」这种整个文档只有它
	// 一处降级会被 k 自己吸收掉。
	k, minLevel, minSegs := 0, 7, 7
	baseMark := ""
	for i := range nodes {
		n := &nodes[i]
		if !n.numbered || n.num.style != "dot" {
			continue
		}
		if len(n.num.segs) == 1 && n.parent != "" && n.pSeries != "" {
			continue
		}
		if n.level < minLevel {
			minLevel, baseMark = n.level, strings.Repeat("#", n.level)+" "+n.num.label
		}
		if len(n.num.segs) < minSegs {
			minSegs = len(n.num.segs)
		}
	}
	if minLevel < 7 {
		k = minLevel - minSegs
	}

	var out []mdvIssue
	issue := func(n *node, key, summary string, hard bool) {
		sev := mdvHard
		if !hard {
			sev = mdvHint
		}
		out = append(out, mdvIssue{kind: "headings", file: file, line: n.line, severity: sev, key: key, summary: summary})
	}
	seen := map[string]int{}      // 点分编号 / 章节号 → 最浅首见级别（「3.1」找父「3」）
	dupSeen := map[string]bool{}  // 已出现过的（体系 + 上位 + 编号）
	lastChild := map[string]int{} // 同上级下上一个子号
	// remember 章节号登记进点分父表，同级取更浅的（一章在公文形态下也可能有深层的「1.」）。
	remember := func(label string, level int) {
		if lv, ok := seen[label]; !ok || level < lv {
			seen[label] = level
		}
	}
	for i := range nodes {
		n := &nodes[i]
		if !n.numbered {
			continue
		}
		h := n.num
		shown := strings.Repeat("#", n.level) + " " + h.label
		if h.style == "dot" && len(h.segs) == 1 && n.parent != "" {
			// 一段编号挂在更浅的标题下：H1 书名下的「## 1 结论」、公文形态「（一）」下
			// 的「1. 甲」——只跟同一上级下的同级比。
			path := "dot|" + n.parent
			if n.pSeries == "dot" && n.pSegs == 1 {
				// 章直接挂在章下（「### 3. 分类明细」紧跟在「## 2. 方法」后）——H1 标题
				// 结构里章被锚点回填降了一级，层级偏移把绝对判定让掉了，靠这条补上。
				issue(n, "head:nest:dot|"+strconv.Itoa(h.segs[0]), fmt.Sprintf("同类编号嵌套：%s 直接挂在同为点分编号的上位标题下——应是同级的 %s（编辑器锚点回填时层级最易写错）",
					shown, strings.Repeat("#", n.level-1)), true)
			}
			v := h.segs[0]
			if n.pSeries == "" || n.pSeries == "dot" {
				remember(h.label, n.level)
			}
			id := path + "|" + h.label
			if dupSeen[id] {
				issue(n, "head:dup:"+id, fmt.Sprintf("标题重号：%s（同一上级下更早处已有）——重复标题通常是锚点回填错位", shown), true)
				continue
			}
			if last, ok := lastChild[path]; ok && v != last+1 {
				rel := "跳号"
				if v < last {
					rel = "顺序倒退"
				}
				issue(n, "head:seq:"+path+":"+strconv.Itoa(v), fmt.Sprintf("编号%s：同级上一个编号 %d，本标题 %s（期望 %d）", rel, last, h.label, last+1), true)
			}
			dupSeen[id] = true
			lastChild[path] = v
			continue
		}
		if h.style == "dot" {
			if n.level != len(h.segs)+k {
				issue(n, "head:level:"+h.label, fmt.Sprintf("标题层级与编号段数不符：%s（%d 级标记、%d 段编号）——本文档最浅的编号标题是「%s」，%d 段编号应是 %d 级标记；编辑器锚点回填时层级最易写错",
					shown, n.level, len(h.segs), baseMark, len(h.segs), len(h.segs)+k), true)
			}
			// 2026-12-27 审计：head:dup / head:seq 的 key 原混入行下标（:i）——同一缺陷
			// 整体下移几行后 key 变了，基线差集失效（注释与基线逻辑都声称「行号漂移不
			// 影响」）。行下标不构成内容差异，已从下面各类主键里去掉。
			for d := 1; d < len(h.segs); d++ {
				anc := mdvJoinSegsSep(h.segs[:d], ".")
				if _, ok := seen[anc]; !ok {
					note := ""
					if want := d + k; want >= 1 && want <= 6 {
						note = fmt.Sprintf("（按本文档的层级应是 %d 级标记「%s %s …」）", want, strings.Repeat("#", want), anc)
					}
					issue(n, "head:parent:"+h.label, fmt.Sprintf("父级标题缺失：%s 出现前没有 %s 标题%s", h.label, anc, note), true)
				}
			}
			parent := mdvJoinSegsSep(h.segs[:len(h.segs)-1], ".")
			if pl, ok := seen[parent]; ok {
				switch {
				case n.level <= pl:
					issue(n, "head:depth:"+h.label, fmt.Sprintf("子标题与父标题同级或更浅：%s（%d 级标记）的父标题「%s」也是 %d 级标记——应深一级用 %s",
						shown, n.level, parent, pl, strings.Repeat("#", pl+1)), true)
				case n.level > pl+1:
					issue(n, "head:depth:"+h.label, fmt.Sprintf("子标题跳级：%s（%d 级标记）的父标题「%s」是 %d 级标记——应紧随一级用 %s",
						shown, n.level, parent, pl, strings.Repeat("#", pl+1)), true)
				}
			}
			if dupSeen[h.label] {
				issue(n, "head:dup:"+h.label, fmt.Sprintf("标题重号：%s（首次见于此文件更早处）——重复标题通常是锚点回填错位", h.label), true)
				continue
			}
			parentPath := ""
			if len(h.segs) > 1 {
				parentPath = parent + "."
			}
			v := h.segs[len(h.segs)-1]
			if last, ok := lastChild[parentPath]; ok && v != last+1 {
				rel := "跳号"
				if v < last {
					rel = "顺序倒退"
				}
				issue(n, "head:seq:"+parentPath+":"+strconv.Itoa(v), fmt.Sprintf("编号%s：同级上一个编号 %s%d，本标题 %s（期望 %s%d）", rel, parentPath, last, h.label, parentPath, last+1), true)
			}
			dupSeen[h.label] = true
			lastChild[parentPath] = v
			remember(h.label, n.level)
			continue
		}
		// 中文序号体系（「一、」「第X章」「（一）」「（1）」）。
		path := h.series + "|" + n.parent
		if n.pSeries == h.series {
			issue(n, "head:nest:"+h.series+"|"+strconv.Itoa(h.val), fmt.Sprintf("同类编号嵌套：%s 直接挂在同为「%s」编号的上位标题下——应是同级的 %s（编辑器锚点回填时层级最易写错）",
				shown, h.series, strings.Repeat("#", n.level-1)), true)
		}
		if n.parent == "" && h.style == "paren" {
			issue(n, "head:orphan:"+h.series+"|"+strconv.Itoa(h.val), fmt.Sprintf("上级标题缺失：%s 前面没有任何更浅的标题——括号序号一般挂在章节标题下", shown), false)
		}
		id := path + "|" + strconv.Itoa(h.val)
		if dupSeen[id] {
			issue(n, "head:dup:"+id, fmt.Sprintf("编号重号：%s 在同一上级下重复出现（卷结构 / 番外有意重起号可忽略）", shown), false)
			continue
		}
		if last, ok := lastChild[path]; ok && h.val != last+1 {
			rel := "跳号"
			if h.val < last {
				rel = "顺序倒退"
			}
			issue(n, "head:seq:"+path+":"+strconv.Itoa(h.val), fmt.Sprintf("编号%s：同一上级下上一个序号是「%s」，本标题「%s」（期望「%s」；卷结构 / 番外有意重起号可忽略）",
				rel, mdvSeriesShow(h.series, last, h.arab), h.label, mdvSeriesShow(h.series, last+1, h.arab)), false)
		}
		dupSeen[id] = true
		lastChild[path] = h.val
		// 「第X章 / 第1章」「五、」同时是点分编号的父：「### 1.1」挂在「## 第一章」下、
		// 「### 5.1」挂在「## 五、综合单价表」下都合法（说明书就是中文章号配阿拉伯小节号）。
		if strings.HasPrefix(h.series, "第") || h.series == "、" {
			remember(strconv.Itoa(h.val), n.level)
		}
	}
	return out
}

// ── 章末图表索引对账（fbmy4drusi-0）───────────────────────────────────
// 「图表索引」标题之后的表格行逐行收（| 图5-1 | 名称 | 形态），与本文件题注
// 双向差集：题注未进索引=硬伤（漏行实测发生过）；索引行无题注=硬伤；名称不符
// =提示。索引区到下一个标题行为止。
var reMDVIndexRow = regexp.MustCompile(`^\|\s*(表|图)\s*([0-9]+(?:[-–—][0-9]+)*)\s*\|([^|]*)\|`)

func mdvCheckIndexAudit(file string, loaded mdvLoaded, captions []mdvCaption) []mdvIssue {
	inIndex := false
	index := map[string]string{} // 归一 key → 索引名称
	for i, ln := range loaded.lines {
		trimmed := strings.TrimSpace(ln)
		if strings.HasPrefix(trimmed, "#") {
			inIndex = strings.Contains(trimmed, "图表索引")
			continue
		}
		if !inIndex {
			continue
		}
		if m := reMDVIndexRow.FindStringSubmatch(trimmed); m != nil {
			key := mdvNormalizeKind(m[1]) + mdvNormNum(m[2])
			name := strings.TrimSpace(m[3])
			index[key] = strings.TrimSuffix(strings.TrimSpace(name), " |")
		}
		_ = i
	}
	if len(index) == 0 {
		return nil // 本文件没有图表索引节，不对账
	}
	capName := map[string]string{}
	for _, c := range captions {
		if c.file == file {
			capName[c.key()] = strings.TrimSpace(c.name)
		}
	}
	var out []mdvIssue
	for _, c := range captions {
		if c.file != file {
			continue
		}
		if _, ok := index[c.key()]; !ok {
			out = append(out, mdvIssue{kind: "index_audit", file: file, line: c.line, severity: mdvHard,
				key:     "index:missing:" + c.key(),
				summary: fmt.Sprintf("题注 %s 未进章末图表索引（漏行）——索引条数应与正文题注数一致", c.key())})
			continue
		}
	}
	for key, name := range index {
		if _, ok := capName[key]; !ok {
			out = append(out, mdvIssue{kind: "index_audit", file: file, severity: mdvHint,
				key:     "index:extra:" + key,
				summary: fmt.Sprintf("图表索引行 %s 无对应正文题注（多余或跨章）", key)})
			continue
		}
		if mdvNormText(name) != mdvNormText(capName[key]) {
			out = append(out, mdvIssue{kind: "index_audit", file: file, severity: mdvHint,
				key:     "index:name:" + key,
				summary: fmt.Sprintf("图表索引名称与题注不符：索引「%s」 vs 题注「%s」", name, capName[key])})
		}
	}
	return out
}

// mdvNormText 名称比对用归一：去空白与全角空格。
func mdvNormText(s string) string {
	r := strings.NewReplacer(" ", "", "\t", "", "　", "")
	return r.Replace(s)
}

// mdvOKSummary 全部通过时回执的摘要：只列本次真正跑过的检查（2026-12-27 审计，
// 配合 checks 白名单与 index_audit/order 独立点名）。
func mdvOKSummary(run map[string]bool) string {
	parts := make([]string, 0, 10)
	add := func(on bool, s string) {
		if on {
			parts = append(parts, s)
		}
	}
	add(run["numbering"], "题注编号唯一且连续")
	add(run["order"], "题注顺序无逆序")
	add(run["orphans"], "引用↔题注对账通过")
	add(run["table_columns"], "表格列数一致")
	add(run["images"], "图引全部落盘")
	add(run["headings"], "标题编号机检通过")
	add(run["index_audit"], "章末图表索引与题注对账一致")
	add(run["tone"], "内部口吻词零命中")
	add(run["content"], "内容保真对账通过")
	add(run["words"], "汉字数统计完成")
	if len(parts) == 0 {
		parts = append(parts, "所选检查完成")
	}
	return strings.Join(parts, "；")
}

func (v MdValidateTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Path       string   `json:"path"`
		Paths      []string `json:"paths,omitempty"`
		Checks     []string `json:"checks,omitempty"`
		Source     string   `json:"source,omitempty"`
		Hints      *bool    `json:"hints,omitempty"`
		Baseline   string   `json:"baseline,omitempty"`
		WordsRange []int    `json:"words_range,omitempty"`
		AllowTone  []string `json:"allow_tone,omitempty"`
		BadWords   []string `json:"bad_words,omitempty"`
		Required   []string `json:"required,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("md_validate 参数解析失败: %w", err)
	}
	// checks 名校验（2026-12-27 审计：未知名当场报错，不静默吞）。
	for _, c := range p.Checks {
		if !mdvValidChecks[c] {
			return "", fmt.Errorf("未知 checks 名 %q——合法名：numbering, orphans, order, table_columns, content, tone, words, images, headings, index_audit", c)
		}
	}
	// 路径锚（2026-12-24 太化南厂基坑支护实测反馈 1.1）：相对路径按同一次调用里的
	// 绝对路径所在工作区解析（显式 workspace 优先）；推不出退回启动根。
	base := newPathBase(v.workRoot, args, "path", "paths", "source", "baseline")
	if strings.TrimSpace(p.Path) == "" && len(p.Paths) == 0 {
		return "", fmt.Errorf("path 与 paths 至少给一个")
	}
	// 多文件模式（paths 覆盖 path）；去重保序。
	files := p.Paths
	if len(files) == 0 {
		files = []string{p.Path}
	}
	seen := map[string]bool{}
	var uniq []string
	for _, f := range files {
		if strings.TrimSpace(f) == "" || seen[f] {
			continue
		}
		seen[f] = true
		uniq = append(uniq, f)
	}
	// 目录自动展开（fb-稚龙-1211 fb…3）：path/paths 传目录时展开其中受支持的
	// 文件（.md/.markdown/.txt/.docx，按目录序，不递归——章节/候选/ 这类子
	// 目录不整本卷入）。路径不存在与类型不支持分开报，类型位回显实际入参——
	// 此前目录经 filepath.Ext 得空串，报「暂支持 md/txt/docx（当前 ）」无从
	// 自诊断，100 章机检被迫手写 100 项 paths（约 3KB 参数）。
	var files2 []string
	for _, f := range uniq {
		src := base.read(f)
		info, err := os.Stat(src)
		if err != nil {
			if os.IsNotExist(err) {
				return "", fmt.Errorf("路径不存在: %s（入参 %s）%s%s", src, f, posixStylePathHint(f), base.noAnchorNote(f))
			}
			return "", fmt.Errorf("读取 %s 失败: %w%s", src, err, posixStylePathHint(f))
		}
		if !info.IsDir() {
			files2 = append(files2, f)
			continue
		}
		ents, rerr := os.ReadDir(src)
		if rerr != nil {
			return "", fmt.Errorf("读取目录 %s 失败: %w", src, rerr)
		}
		prefix := strings.Trim(strings.TrimRight(filepath.ToSlash(strings.TrimSpace(f)), "/"), "/")
		n := 0
		for _, e := range ents {
			if e.IsDir() {
				continue
			}
			switch strings.ToLower(filepath.Ext(e.Name())) {
			case ".md", ".markdown", ".txt", ".docx":
				files2 = append(files2, prefix+"/"+e.Name())
				n++
			}
		}
		if n == 0 {
			return "", fmt.Errorf("目录 %s 内没有 md/markdown/txt/docx 文件", src)
		}
	}
	if len(files2) > 500 {
		return "", fmt.Errorf("目录展开后共 %d 个文件，超过单次上限 500——分批跑或收窄目录", len(files2))
	}
	multi := len(files2) > 1

	var loaded []mdvLoaded
	for _, f := range files2 {
		src := base.read(f)
		ext := strings.ToLower(filepath.Ext(src))
		var text string
		switch ext {
		case ".md", ".markdown", ".txt":
			raw, err := os.ReadFile(src)
			if err != nil {
				return "", fmt.Errorf("读取 %s 失败: %w%s", src, err, posixStylePathHint(f))
			}
			text = string(raw)
		case ".docx":
			md, _, _, err := docmd.ConvertLimit(src, "", 0)
			if err != nil {
				return "", fmt.Errorf("docx 转 md 失败: %w", err)
			}
			text = md
		default:
			return "", fmt.Errorf("暂支持 md/markdown/txt/docx（收到扩展名 %q，入参 %s）", ext, f)
		}
		loaded = append(loaded, mdvLoaded{name: filepath.Base(src), dir: filepath.Dir(src), lines: strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n")})
	}

	run := map[string]bool{}
	for _, c := range p.Checks {
		run[c] = true
	}
	if len(run) == 0 {
		run["numbering"], run["orphans"], run["table_columns"] = true, true, true
	}
	// 内容保真对账（刀4）：要原件文字层。默认全跑时没给 source_pdf 就跳过 content
	//（显式点名 content 却没给原件=参数错，当场报）。
	contentGrams := map[string]bool{}
	if run["content"] {
		if strings.TrimSpace(p.Source) == "" {
			if len(p.Checks) > 0 {
				return "", fmt.Errorf("content 检查需要 source（基准件：PDF 原件或基准 md/txt）——没有基准就别点名 content")
			}
			delete(run, "content")
		} else {
			src := base.read(p.Source)
			baseText, err := mdvLoadText(src)
			if err != nil {
				return "", err
			}
			contentGrams = mdvGramSet(baseText)
		}
	}

	// words 检查（2026-12-26 夜间自进化批 fbmy4drjjn-0/4dr4f4/4dr4ws/4elxb1 四条）：
	// 逐文件回执汉字数（口径=longdocs.HanCount，与 longdoc_manifest words 同一定义），
	// 给了 words_range 按区间判（越界=提示不拦，配额是目标不是硬约束）。写作循环内
	// 闭环篇幅，子代理不再自起 pwsh 正则逐章统计（实测 ch01 一轮增补统计 8 次）。
	wordsLines := ""
	if run["words"] {
		lo, hi := 0, 0
		if len(p.WordsRange) == 2 && p.WordsRange[0] <= p.WordsRange[1] {
			lo, hi = p.WordsRange[0], p.WordsRange[1]
		} else if len(p.WordsRange) > 0 {
			return "", fmt.Errorf("words_range 非法（须 [下限, 上限] 两个整数且下限≤上限）")
		}
		var wb strings.Builder
		total := 0
		for _, ld := range loaded {
			text := strings.Join(ld.lines, "\n")
			n := longdocs.HanCount(text)
			total += n
			judge := ""
			if lo > 0 || hi > 0 {
				switch {
				case n < lo:
					judge = fmt.Sprintf("——低于区间 [%d, %d]，复核篇幅规划", lo, hi)
				case hi > 0 && n > hi:
					judge = fmt.Sprintf("——超出区间 [%d, %d]，复核篇幅规划", lo, hi)
				default:
					judge = fmt.Sprintf("——在区间 [%d, %d] 内", lo, hi)
				}
			}
			fmt.Fprintf(&wb, "汉字数 %s：%d%s\n", ld.name, n, judge)
		}
		if len(loaded) > 1 {
			fmt.Fprintf(&wb, "汉字数合计：%d\n", total)
		}
		wordsLines = wb.String()
	}

	// 项目耦合禁用词/必备词（fbmy4empgd-0）：bad_words=正则清单（R 系列代号、
	// 造价金额、chN/figN_M 内部代号进正文等），逐行命中=硬伤；required=本章必须
	// 出现的词（关键条款编号等），缺失=提示。给了就扫，不依赖 checks 点名。
	compileBad := func(pat string) *regexp.Regexp {
		re, err := regexp.Compile(pat)
		if err != nil {
			return nil
		}
		return re
	}
	var badRes []*regexp.Regexp
	for _, pat := range p.BadWords {
		re := compileBad(pat)
		if re == nil {
			return "", fmt.Errorf("bad_words 正则编译失败 %q——请给合法 Go 正则（如 ch[0-9]+、fig[0-9]+_[0-9]+）", pat)
		}
		badRes = append(badRes, re)
	}

	issues, bNote := mdvAnalyze(loaded, run, multi, contentGrams, p.AllowTone)

	if len(badRes) > 0 || len(p.Required) > 0 {
		for _, lf := range loaded {
			joined := strings.Join(lf.lines, "\n")
			for i, ln := range lf.lines {
				for bi, re := range badRes {
					if m := re.FindString(ln); m != "" {
						issues = append(issues, mdvIssue{kind: "bad_words", file: lf.name, line: i + 1, severity: mdvHard,
							key:     "bad_words:" + p.BadWords[bi] + ":" + strings.TrimSpace(ln),
							summary: fmt.Sprintf("命中项目禁用词（正则 %s）「%s」：%s——内部代号不许进正文", p.BadWords[bi], m, mdvSnipLine(ln, m))})
					}
				}
			}
			for _, req := range p.Required {
				if strings.TrimSpace(req) != "" && !strings.Contains(joined, req) {
					issues = append(issues, mdvIssue{kind: "required", file: lf.name, severity: mdvHint,
						key:     "required:" + req,
						summary: fmt.Sprintf("required 词未出现：%s（项目要求本章必须提到——漏写靠人工复读才会发现）", req)})
				}
			}
		}
	}

	// 基线对比（沿江包1 复盘 T2：直接回答「这批问题是原有的还是转换引入的」）：
	// 基线文档跑同一套检查，按内容主键（非行号）做差集，只列新增。
	hasBaseline := strings.TrimSpace(p.Baseline) != ""
	baseKeys := map[string]bool{}
	if strings.TrimSpace(p.Baseline) != "" {
		baseSrc := base.read(p.Baseline)
		baseText, err := mdvLoadText(baseSrc)
		if err != nil {
			return "", err
		}
		baseLoaded := []mdvLoaded{{name: filepath.Base(baseSrc), lines: strings.Split(strings.ReplaceAll(baseText, "\r\n", "\n"), "\n")}}
		baseIssues, _ := mdvAnalyze(baseLoaded, run, false, contentGrams, p.AllowTone)
		for _, is := range baseIssues {
			if is.key != "" {
				baseKeys[is.key] = true
			}
		}
	}
	if hasBaseline {
		fresh := issues[:0]
		kept := 0
		for _, is := range issues {
			if is.key != "" && baseKeys[is.key] {
				kept++
				continue
			}
			fresh = append(fresh, is)
		}
		issues = fresh
		// 基线把行号冲掉后按内容主键去重一遍（同一缺陷两处行可能都报）。
		seenKey := map[string]bool{}
		deduped := issues[:0]
		for _, is := range issues {
			if is.key != "" {
				if seenKey[is.key] {
					continue
				}
				seenKey[is.key] = true
			}
			deduped = append(deduped, is)
		}
		issues = deduped
		_ = kept
	}
	// 提示项折叠（hints=false）：硬伤照列，提示只报总数（复盘 P0-1「可关闭」）。
	hintsOn := p.Hints == nil || *p.Hints
	hintCount := 0
	if !hintsOn {
		kept := issues[:0]
		for _, is := range issues {
			if is.severity == mdvHint {
				hintCount++
				continue
			}
			kept = append(kept, is)
		}
		issues = kept
	}

	// 硬伤排前（复盘 T2：别让真硬伤淹没在体例噪声里），同级按文件/行号。
	sort.Slice(issues, func(i, j int) bool {
		if issues[i].severity != issues[j].severity {
			return issues[i].severity == mdvHard
		}
		if issues[i].file != issues[j].file {
			return issues[i].file < issues[j].file
		}
		if issues[i].line != issues[j].line {
			return issues[i].line < issues[j].line
		}
		return issues[i].kind < issues[j].kind
	})

	scope := loaded[0].name
	if multi {
		scope = fmt.Sprintf("%d 文件并集（%s 等）", len(loaded), loaded[0].name)
	}
	hardCount, hintListed := 0, 0
	for _, is := range issues {
		if is.severity == mdvHint {
			hintListed++
		} else {
			hardCount++
		}
	}
	var b strings.Builder
	if wordsLines != "" {
		b.WriteString(wordsLines)
	}
	if len(issues) == 0 {
		if hasBaseline {
			fmt.Fprintf(&b, "OK: %s — 较基线无新增缺陷（基线已有 %d 条，本次均未复发）", scope, len(baseKeys))
		} else {
			// 2026-12-27 审计：OK 回执只列真正跑过的检查——原话术无条件宣称
			// 「编号唯一且连续；引用↔题注对账通过；表格列数一致」，checks 只点
			// index_audit 之类时是假 OK。
			fmt.Fprintf(&b, "OK: %s — %s", scope, mdvOKSummary(run))
			if multi {
				b.WriteString("（撞号跨文件可检出）")
			}
		}
		if s := strings.TrimRight(bNote.String(), "\n"); s != "" {
			b.WriteString("\n" + s)
		}
		return b.String(), nil
	}
	if hasBaseline {
		fmt.Fprintf(&b, "md_validate: %s — 较基线新增 %d 条（硬伤 %d / 提示 %d）；基线已有 %d 条未逐条列\n", scope, len(issues), hardCount, hintListed, len(baseKeys))
	} else {
		fmt.Fprintf(&b, "md_validate: %s — 共 %d 条（硬伤 %d / 提示 %d）\n", scope, len(issues), hardCount, hintListed)
	}
	if !hintsOn && hintCount > 0 {
		fmt.Fprintf(&b, "（另有提示 %d 条已折叠——hints=false；要逐条看传 hints=true）\n", hintCount)
	}
	// 逐条输出前把 images 的同类硬伤按解析路径聚合成行（2026-12-27 回执聚合批）；
	// 头部的条数统计仍按聚合前的原始发现数（「硬伤 200」+「×200」互相印证）。
	listed := mdvAggregateImages(issues)
	for _, is := range listed {
		sev := "提示"
		if is.severity == mdvHard {
			sev = "硬伤"
		}
		if is.line <= 0 {
			// 聚合行/无行号条目（折叠行、index_audit 多余行等）：位置已写在
			// summary 里，不再带 L0 前缀。
			if multi && is.file != "" {
				fmt.Fprintf(&b, "[%s·%s] %s %s\n", is.kind, sev, is.file, is.summary)
			} else {
				fmt.Fprintf(&b, "[%s·%s] %s\n", is.kind, sev, is.summary)
			}
			continue
		}
		if multi && is.file != "" {
			fmt.Fprintf(&b, "[%s·%s] %s L%d %s\n", is.kind, sev, is.file, is.line, is.summary)
		} else {
			fmt.Fprintf(&b, "[%s·%s] L%d %s\n", is.kind, sev, is.line, is.summary)
		}
	}
	if s := strings.TrimRight(bNote.String(), "\n"); s != "" {
		b.WriteString(s + "\n")
	}
	if hasBaseline {
		b.WriteString("新增项才是本次引入的，先修它们；基线已有项属源文档固有（要逐条看就跑无基线版）。")
	} else {
		crossHints := 0
		for _, is := range issues {
			if is.kind == "cross_ref" {
				crossHints++
			}
		}
		if hardCount == 0 && crossHints > 0 && crossHints == hintListed {
			// 单章模式只剩 cross_ref 待核提示（fbmy4empgo-0）：这类不是缺陷，
			// 单章子代理永远「清不了零」，话术要如实。
			b.WriteString("cross_ref 类为跨章引用·待全册 paths 模式闭合核验，不计入清零项——硬伤为零即本章通过。")
		} else {
			b.WriteString("修复后重跑本工具确认清零；撞号须全局重排（勿只改当前行——其他子代理可能引用了旧号）。")
		}
	}
	return b.String(), nil
}

// mdvCheckDuplicates 撞号：同 key 多个题注（多文件模式下跨文件撞号直接点名两侧）。
func mdvCheckDuplicates(captions []mdvCaption) []mdvIssue {
	seen := map[string]mdvCaption{}
	var out []mdvIssue
	for _, c := range captions {
		if first, dup := seen[c.key()]; dup {
			where := fmt.Sprintf("L%d", first.line)
			if first.file != c.file {
				where = fmt.Sprintf("%s L%d", first.file, first.line)
			}
			out = append(out, mdvIssue{kind: "numbering", file: c.file, line: c.line, severity: mdvHard, key: "dup:" + c.key(),
				summary: fmt.Sprintf("%s 撞号：与 %s 重复（多代理并行编号未对账的典型形态）", c.key(), where)})
			continue
		}
		seen[c.key()] = c
	}
	return out
}

// mdvCheckContinuity 跳号：同 kind+同章（首段相同）内序号排序后相邻差>1。
// 仅对两段以上主干（X-Y 形态）判；单段编号（表3）形态太自由不判。
func mdvCheckContinuity(captions []mdvCaption) []mdvIssue {
	groups := map[string][]mdvCaption{} // kind+章 → 题注
	for _, c := range captions {
		main := c.main()
		if len(main) < 2 {
			continue
		}
		key := fmt.Sprintf("%s-%d", c.kind, main[0])
		groups[key] = append(groups[key], c)
	}
	var out []mdvIssue
	for _, g := range groups {
		sorted := append([]mdvCaption(nil), g...)
		sort.Slice(sorted, func(i, j int) bool {
			mi, mj := sorted[i].main(), sorted[j].main()
			for k := 0; k < len(mi) && k < len(mj); k++ {
				if mi[k] != mj[k] {
					return mi[k] < mj[k]
				}
			}
			return sorted[i].num < sorted[j].num
		})
		for i := 1; i < len(sorted); i++ {
			prev, cur := sorted[i-1].main(), sorted[i].main()
			if len(prev) >= 2 && len(cur) >= 2 && cur[1]-prev[1] > 1 {
				out = append(out, mdvIssue{kind: "numbering", file: sorted[i].file, line: sorted[i].line, severity: mdvHard,
					key: fmt.Sprintf("skip:%s-%d:%d", sorted[i].kind, cur[0], cur[1]),
					summary: fmt.Sprintf("%s%d 章内跳号：序号 %d(L%d) 之后直接 %d(L%d)，缺 %s%d-%d..%s%d-%d",
						sorted[i].kind, cur[0],
						prev[1], sorted[i-1].line, cur[1], sorted[i].line,
						sorted[i].kind, cur[0], prev[1]+1, sorted[i].kind, cur[0], cur[1]-1)})
			}
		}
		// 建议顺移映射（fbmy4em43r-0①）：同章序号确有跳号时，给「旧号→建议新号」
		// 清单（提示级）。2026-12-27 审计：原实现无条件按「组内第 N 个→N」重排——
		// 合法的 表5-12/表5-12A/表5-13 被建议改成 5-1/5-2/5-3、完整无跳号的
		// 表5-3/表5-4/表5-5（单文件跑章的后半）也被建议重排，模型照做会改坏正确
		// 编号。现只在真跳号（排序后相邻序号差>1）时产出；字母尾变体与三段及以上
		// 编号不参与；同号重复不重复计数（撞号由 numbering 另报）。
		if hints := mdvRenumberMap(sorted); hints != "" {
			out = append(out, mdvIssue{kind: "renumber", file: sorted[0].file, line: sorted[0].line, severity: mdvHint,
				key:     "renumber:" + sorted[0].kind + ":" + sorted[0].num,
				summary: "建议顺移映射（建议项，编号体系合法时不改；应用需同步改正文引用）：" + hints})
		}
	}
	return out
}

// mdvIsPlainTwoSeg 编号是两段纯数字主干（"5-12"）——顺移映射的参与形态；
// 字母尾变体（5-12A）与三段及以上编号（1-2-3）不参与。
func mdvIsPlainTwoSeg(num string) bool {
	parts := strings.Split(num, "-")
	if len(parts) != 2 {
		return false
	}
	for _, p := range parts {
		if p == "" {
			return false
		}
		for _, r := range p {
			if r < '0' || r > '9' {
				return false
			}
		}
	}
	return true
}

// mdvRenumberMap 同章序号确有跳号（排序去重后相邻差>1）时，以组内第一个实际号
// 为基准顺次 +1，给出「旧号→新号」建议映射；编号已连续（合法）返回空串不动。
func mdvRenumberMap(sorted []mdvCaption) string {
	var seq []int // 参与顺移的实际序号（升序、去重）
	seen := map[int]bool{}
	for _, c := range sorted {
		if !mdvIsPlainTwoSeg(c.num) {
			continue
		}
		main := c.main()
		if len(main) != 2 || seen[main[1]] {
			continue
		}
		seen[main[1]] = true
		seq = append(seq, main[1])
	}
	if len(seq) < 2 {
		return ""
	}
	hasGap := false
	for i := 1; i < len(seq); i++ {
		if seq[i]-seq[i-1] > 1 {
			hasGap = true
			break
		}
	}
	if !hasGap {
		return "" // 编号体系合法：不出映射，别把正确编号改坏
	}
	base := seq[0]
	pos := map[int]int{}
	for i, n := range seq {
		pos[n] = i
	}
	var parts []string
	done := map[string]bool{}
	for _, c := range sorted {
		if !mdvIsPlainTwoSeg(c.num) {
			continue
		}
		main := c.main()
		if len(main) != 2 {
			continue
		}
		want := base + pos[main[1]]
		if want == main[1] {
			continue
		}
		pair := fmt.Sprintf("%s%d-%d→%s%d-%d", c.kind, main[0], main[1], c.kind, main[0], want)
		if !done[pair] {
			done[pair] = true
			parts = append(parts, pair)
		}
	}
	return strings.Join(parts, "；")
}

// mdvCheckOrphans 引用↔题注双向对账。multi=全册并集模式：他章闭合的跨章引用
// 通过（计一条汇总），并集仍无=真孤立（error 面）；单文件模式：本地无题注的
// 引用归类 cross_ref（跨章引用·待全册核验）不算硬伤——2026-11-21 反馈 P1-4：
// 单章模式曾把合法跨章引用混进 orphans 报 9 条误报，诱发把有效引用改成模糊描述。
func mdvCheckOrphans(captions []mdvCaption, refs map[string][]mdvRefLoc, multi bool) ([]mdvIssue, int) {
	var out []mdvIssue
	capWhere := map[string]string{} // key → 题注所在文件
	for _, c := range captions {
		capWhere[c.key()] = c.file
	}
	crossClosed := 0
	keys := make([]string, 0, len(refs))
	for k := range refs {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		where, ok := capWhere[k]
		if !ok {
			locs := refs[k]
			first := locs[0]
			if multi {
				// 全册并集仍无此题注：真失锚（引用错号或题注被改号）。
				out = append(out, mdvIssue{kind: "orphans", file: first.file, line: first.line, severity: mdvHard, key: "missing:" + k,
					summary: fmt.Sprintf("孤立引用（全册并集）：引用 %s（L%d 等 %d 处）但全册无此题注", k, first.line, len(locs))})
			} else {
				// 单文件模式：可能是跨章引用（合法）也可能是失锚笔误——
				// 不冒充硬伤，归类待全册核验。
				lines := make([]int, 0, len(locs))
				for _, l := range locs {
					lines = append(lines, l.line)
				}
				out = append(out, mdvIssue{kind: "cross_ref", line: first.line, severity: mdvHint, key: "cross:" + k,
					summary: fmt.Sprintf("跨章引用（待全册核验）：本地无题注 %s（L%v）——若为跨章/附录编号属正常，勿改成文字描述；用 paths 多文件模式闭合核验，失锚则修号", k, lines)})
			}
			continue
		}
		if multi {
			// 他章闭合的跨章引用：通过，不进 issue（汇总一条在回执尾）。
			for _, l := range refs[k] {
				if l.file != where {
					crossClosed++
				}
			}
		}
	}
	// 未引用：题注存在但正文零引用（warning 面：疑似漏挂引用或孤儿图表）。
	// 撞号的同 key 题注只报一次——同一缺陷报 N 遍正是体例噪声的来源（复盘 T2）。
	unrefSeen := map[string]bool{}
	for _, c := range captions {
		if _, ok := refs[c.key()]; !ok {
			if unrefSeen[c.key()] {
				continue
			}
			unrefSeen[c.key()] = true
			out = append(out, mdvIssue{kind: "orphans", file: c.file, line: c.line, severity: mdvHint, key: "unref:" + c.key(),
				summary: fmt.Sprintf("未引用：题注 %s 存在但正文从未引用（孤立图表或漏挂引用）", c.key())})
		}
	}
	return out, crossClosed
}

// mdvCheckTables Markdown 表格块内列数一致性。表格块=连续含 | 的行；块内
// 每行按 | 分隔计数（首尾空段剔除），分隔行（全 -/:/空格）跳过。
func mdvCheckTables(lines []string) []mdvIssue {
	var out []mdvIssue
	i := 0
	for i < len(lines) {
		if !strings.Contains(lines[i], "|") {
			i++
			continue
		}
		j := i
		for j < len(lines) && strings.Contains(lines[j], "|") {
			j++
		}
		if j-i >= 2 { // 单行竖线不算表格
			var cols int
			var firstLine int
			var headerSig string
			for k := i; k < j; k++ {
				if isMDVSeparatorRow(lines[k]) {
					continue
				}
				n := mdvColumnCount(lines[k])
				if cols == 0 {
					cols, firstLine = n, k+1
					headerSig = "cols:" + mdvTableKey(lines[k])
					continue
				}
				if n != cols {
					out = append(out, mdvIssue{kind: "table_columns", line: k + 1, severity: mdvHard, key: headerSig,
						summary: fmt.Sprintf("表格块内列数不一致：L%d=%d 列，L%d=%d 列（同表各行必须同列数）", firstLine, cols, k+1, n)})
				}
			}
		}
		i = j
	}
	return out
}

// mdvTableKey 表格块的内容签名（表头行归一）：基线对比按它对齐同一张表——
// 行号在两版之间必然漂移，表头不会。
func mdvTableKey(headerLine string) string {
	fields := strings.FieldsFunc(headerLine, func(r rune) bool { return r == '|' || r == '\n' })
	var b strings.Builder
	for _, f := range fields {
		b.WriteString(strings.TrimSpace(f))
	}
	runes := []rune(b.String())
	if len(runes) > 60 {
		runes = runes[:60]
	}
	return string(runes)
}

// isMDVSeparatorRow 表格分隔行（|---|---| 类）识别。
func isMDVSeparatorRow(ln string) bool {
	s := strings.ReplaceAll(strings.ReplaceAll(ln, "|", ""), " ", "")
	if s == "" {
		return true
	}
	for _, ch := range s {
		if ch != '-' && ch != ':' {
			return false
		}
	}
	return true
}

func mdvColumnCount(ln string) int {
	trimmed := strings.Trim(strings.TrimSpace(ln), "|")
	if trimmed == "" {
		return 0
	}
	return strings.Count(trimmed, "|") + 1
}
