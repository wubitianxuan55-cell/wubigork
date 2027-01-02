// docxscriptcaps.go — create_docx.py 扩展参数能力探测（V4 docx_script_caps.go 逐字拷贝）。
package longdocs

// create_docx.py 的扩展参数能力探测（2026-11-28 黄甲反馈）。
//
// 工作区播种的 docx 技能副本可能停在旧版（实测黄甲工作区 2026-08-09 的镜像不认
// --toc-spec / --subtitle / --author / --bid-copy / --bid-date / --heading-numbering /
// --template-file 七个参数）——封面参数让 longdoc_build 整单失败（exit status 2 +
// argparse usage），目录两遍法的 pass-1 报错后回落成空 TOC 域，回执里只剩一长串
// usage（实测一次硬失败、四次降级）。
//
// 2026-12-03 起 create_docx.py 随二进制内嵌（bundled_skills.go）：没播种的工作区
// 恒用现行脚本，外厂目录副本不再回落——本探测只剩「工作区自己播种了旧副本」
// 一种触发场景，机制保留。
//
// 做法：静态读脚本源码找 add_argument（不执行 python），不支持的扩展参数不发；
// 缺了哪些记成一句话备注，由调用方写进回执醒目位。基础参数（--spec/--title/
// --cover/--toc/--header/--footer/--font/--template）自初版就有，不探测。

import (
	"fmt"
	"os"
	"strings"
	"sync"
)

// docxExtFlag 一个需要探测的扩展参数：缺席时对应的能力用一句人话写进回执。
type docxExtFlag struct {
	flag string
	loss string
}

// docxExtFlags 需要探测的扩展参数，按引入先后排序（备注里按这个顺序列）。
var docxExtFlags = []docxExtFlag{
	{"--subtitle", "封面缺副标题"},
	{"--author", "封面缺编制单位"},
	{"--bid-copy", "封面缺正/副本标记"},
	{"--bid-date", "封面缺落款日期"},
	{"--toc-spec", "目录页码未回填（打开文档后全选再 F9 刷新）"},
	{"--heading-numbering", "标题编号联动未生效"},
	{"--template-file", "登记的格式模板未套用（退回内置模板）"},
	{"--base-dir", "图片相对路径未按工作区根解析（改绝对路径）"},
	{"--title-in-body", "文档标题未进正文首行（标题只上封面/页眉，两者都没配则整册无标题——longdoc_build 已不把标题拼进正文）"},
	// 内置「技术方案」两模板（2026-12-24）：旧脚本里没有这两个键，传了会静默
	// 落到「通用」——按名字探一次，缺席即退回并写进备注。
	{"技术方案（正式）", "内置「技术方案（正式）」模板未生效（退回标书）"},
	{"技术方案（精简）", "内置「技术方案（精简）」模板未生效（退回通用）"},
	// 内置「报告（规范字号版）」（2027-01-02 schema v2）：五级标题/表格样式/
	// 三节页码，旧脚本传了会静默落到「通用」——同款按名探测。
	{"报告（规范字号版）", "内置「报告（规范字号版）」模板未生效（退回通用）"},
}

type docxScriptCaps struct {
	size    int64
	modTime int64
	missing map[string]bool // nil=不裁剪（读不到，或不是 create_docx.py 形态）
}

var (
	docxCapsMu sync.Mutex
	docxCaps   = map[string]docxScriptCaps{}
)

// docxScriptMissing 返回 script 不支持的扩展参数（按引入先后排序）。读不到脚本、
// 或脚本里没有 add_argument 字样（不是 create_docx.py）时返回 nil——不做裁剪，
// 维持旧行为，由真实的 argparse 报错说话。结果按（路径、大小、修改时间）缓存。
func docxScriptMissing(script string) []string {
	if script == "" {
		return nil
	}
	fi, err := os.Stat(script)
	if err != nil || fi.IsDir() || fi.Size() > 4<<20 {
		return nil
	}
	docxCapsMu.Lock()
	rec, hit := docxCaps[script]
	docxCapsMu.Unlock()
	if !hit || rec.size != fi.Size() || rec.modTime != fi.ModTime().UnixNano() {
		rec = scanDocxScript(script, fi)
		docxCapsMu.Lock()
		docxCaps[script] = rec
		docxCapsMu.Unlock()
	}
	if rec.missing == nil {
		return nil
	}
	var out []string
	for _, f := range docxExtFlags {
		if rec.missing[f.flag] {
			out = append(out, f.flag)
		}
	}
	return out
}

// docxScriptSupports 报告 script 是否声明了 flag。
func docxScriptSupports(script, flag string) bool {
	return !containsString(docxScriptMissing(script), flag)
}

func scanDocxScript(script string, fi os.FileInfo) docxScriptCaps {
	rec := docxScriptCaps{size: fi.Size(), modTime: fi.ModTime().UnixNano()}
	raw, err := os.ReadFile(script)
	if err != nil {
		return rec
	}
	src := string(raw)
	if !strings.Contains(src, "add_argument") {
		return rec // 不是 create_docx.py 形态：不裁剪
	}
	rec.missing = map[string]bool{}
	for _, f := range docxExtFlags {
		if !strings.Contains(src, `"`+f.flag+`"`) && !strings.Contains(src, `'`+f.flag+`'`) {
			rec.missing[f.flag] = true
		}
	}
	return rec
}

// docxScriptDegradeNote 把「本次调用想用、但脚本不支持」的参数写成一句回执备注；
// 没有缺席的返回空串。
func docxScriptDegradeNote(script string, skipped []string) string {
	if len(skipped) == 0 {
		return ""
	}
	var losses []string
	for _, f := range docxExtFlags {
		if containsString(skipped, f.flag) {
			losses = append(losses, f.loss)
		}
	}
	return fmt.Sprintf("本机 create_docx.py 是旧版（%s，缺 %s）：%s。根治：该工作区自己播种的 .gaea/skills/docx/scripts/create_docx.py 停在旧版——更新它，或删掉这份副本以回落随包的现行脚本",
		script, strings.Join(skipped, " "), strings.Join(losses, "；"))
}
