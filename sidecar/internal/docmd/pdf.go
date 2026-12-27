package docmd

// pdf.go — PDF 文本提取与页数/分页解析实现（docmd.go 拆分）。
// 职责：页对象计数与页码归类（countPDFPages/findPageType/pdfPageTexts）、
// BT..ET 文本提取与十六进制串解码（extractPDFText/decodePDFHex）、原始文本
// 兜底（extractRawText）与非文本流剔除（stripNonTextStreams）。
// 扫描件 OCR 回退见 ocr.go；页码范围规格工具见 pagespec.go。

import (
	"bytes"
	"compress/zlib"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"strings"
	"unicode/utf16"
)

// pdfToMarkdown 提取 PDF 文本（含分页支持与 OCR 扫描件回退）。
func pdfToMarkdown(path string, pages string) (string, error) {
	md, _, _, err := pdfToMarkdownLimit(path, pages, 0, nil)
	return md, err
}

// pdfToMarkdownLimit 提取 PDF 文本；maxPages > 0 时按页数上限截断（配合扫描件
// 分页 OCR，避免整本超大 PDF 一次渲染/识别）。返回 markdown、总页数、是否被
// 上限截断、错误。progress 在逐页 OCR 时回调 (done, total)。
func pdfToMarkdownLimit(path, pages string, maxPages int, progress func(done, total int)) (string, int, bool, error) {
	return pdfToMarkdownLimitImages(path, pages, maxPages, progress, false, false)
}

// pdfToMarkdownLimitImages 是 pdfToMarkdownLimit 的完整形态。keepImages：PDF 经本机
// WPS 转换（见 wps.go）时保留 data URI 图片——format_convert 的 preserve_images 用；
// false 时去掉，检索索引、摘要等纯文本消费方不该吃 base64。preferWPS：文字层干净
// 的 PDF 也先经 WPS（format_convert：表格是真表格、图片保留）；false 时本地提取
// 通道不变，只有乱码的才上 WPS。
// PdfTextLayer 直读 PDF 文字层的纯文本（不走 WPS/OCR，无排版重组）——内容保真
// 对账的基准面（沿江包1 复盘刀4：对账要 fitz 式纯文字，WPS 转写会引入数字/标点
// 形变污染 n-gram 集）。子集字体乱码时如实报错；返回值含总页数供回执。
func PdfTextLayer(path string, maxPages int) (string, int, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return "", 0, err
	}
	decoded := decodeFlateStreams(string(data))
	content := stripNonTextStreams(decoded)
	totalPages := pdfTotalPages(string(data), content)
	if n := countPDFPages(string(data)) + countObjStmPages(decoded); n > totalPages {
		totalPages = n
	}
	effSpec, _, err := capPageSpec("", maxPages, totalPages)
	if err != nil {
		return "", totalPages, err
	}
	var texts []string
	for pageIdx, text := range pdfPageTexts(content) {
		if effSpec != "" && !pageInRange(pageIdx+1, effSpec) {
			continue
		}
		if strings.TrimSpace(text) != "" {
			texts = append(texts, text)
		}
	}
	result := strings.TrimSpace(strings.Join(texts, "\n"))
	if stampNoiseText(result) {
		result = ""
	}
	hard, soft := false, false
	if result != "" {
		hard, soft = pdfTextGarbled(result)
	}
	if result == "" || hard || soft {
		// 文字层第二读法（同 pdfToMarkdownLimitImages，2026-12-27 自测批 B4）：自写
		// 提取读空 / 读成乱码的，让 pdftotext 再读一遍——它出的就是这里要的纯文字；
		// 只接受读出来本身干净的结果。
		if pt := pdfTextLayerPoppler(path, effSpec, totalPages); pt != "" && !stampNoiseText(pt) {
			if h, s := pdfTextGarbled(pt); !h && !s {
				result, hard = pt, false
			}
		}
	}
	if result == "" {
		return "", totalPages, fmt.Errorf("PDF 没有可用的文字层（扫描件或空文本层）——内容对账需要带文字层的原件；扫描件请先 OCR 或换文字版原件")
	}
	if hard {
		return "", totalPages, fmt.Errorf("PDF 文字层无法解码（子集字体缺字体映射）——内容对账需要干净文字层；可用 WPS 转出的 md 作基准，或换文字版原件")
	}
	return result, totalPages, nil
}

func pdfToMarkdownLimitImages(path, pages string, maxPages int, progress func(done, total int), keepImages, preferWPS bool) (string, int, bool, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return "", 0, false, err
	}

	raw := string(data)
	// FlateDecode 压缩文本流还原（数字型 PDF 的正文通常压缩在流里）：解压后
	// 再做 BT/ET 文本提取，数字型 PDF 不再被误判为扫描件。解压失败/非 Flate
	// 流保持原样，由 stripNonTextStreams 继续按文本/二进制判定。
	decoded := decodeFlateStreams(raw)
	// 剔除压缩流/图像/ICC 等非文本 stream 块，避免二进制里的假 BT/ET 与可打印垃圾
	// 混入正文（真实文本流含 BT，会被保留）。
	content := stripNonTextStreams(decoded)

	totalPages, objStmPages := pdfDeclaredPages(raw, content, decoded)
	pagesHidden := objStmPages > 0 // 页归属关系自写提取拿不到

	// 页数上限保护：把 pages 规格收敛到 maxPages 内（空规格 → 1-maxPages），
	// 超限部分不再进入正文；OCR 路径用同一规格只渲染需要的页。
	effSpec, truncated, err := capPageSpec(pages, maxPages, totalPages)
	if err != nil {
		return "", totalPages, false, err
	}

	// 提取 BT...ET 文本，按 /Type /Page 页对象归类页码：页码由页对象决定，
	// 不再由 BT 块自增（页内可有多个 BT..ET 块，BT 与页对象也非一一对应），
	// 页范围过滤因此不会错位。
	pageTexts := pdfPageTexts(content)
	// 一致性断言（IN3-11）：文本路径页码来自「文本流视图」的页对象序列，若它
	// 超出了声明的对外总页数，说明两套口径的页码空间已经分叉（对外总数偏小），
	// 渲染/OCR 与文本路径的页号可能错位 → 诚实告警，不假装合一。
	if len(pageTexts) > totalPages {
		slog.Warn("docmd: 文本路径页对象数超过声明总页数（页数口径分叉）",
			"path", path, "declaredTotal", totalPages, "textViewPages", len(pageTexts),
			"说明", "对外总页数取原始字节计数，文本路径页码取文本流视图计数")
	}
	var texts []string
	for pageIdx, text := range pageTexts {
		pageNum := pageIdx + 1
		if effSpec != "" && !pageInRange(pageNum, effSpec) {
			continue
		}
		if strings.TrimSpace(text) != "" {
			texts = append(texts, text)
		}
	}

	result := strings.TrimSpace(strings.Join(texts, "\n"))
	// 页码戳噪声闸：扫描件常带一点文本层（扫描仪页码戳、纯数字/符号戳记），
	// 第一步结果非空但只是戳记噪声时不算有文本层，落 extractRawText / OCR 兜底，
	// 否则这类扫描件永远不会触发 OCR。判定刻意从严（全行 ≤3 字符且无字母词且
	// 无 CJK 才算噪声）：meaningfulText 整档闸会误伤单行/稀疏合法正文
	// （2026-11-09 实测 6 例既有测试翻车后收窄）；CJK/词形戳记仍会漏检，挂后续。
	if stampNoiseText(result) {
		result = ""
	}
	// 文字层第二读法（2026-12-27 四板块自测批 B4）：自写提取读空（十六进制字形串 +
	// ToUnicode 的文字型 PDF——Word / LibreOffice / WPS 导出的常态）或读成乱码（子集
	// 字体缺映射）时，先让 poppler 的 pdftotext 读一遍（认 ToUnicode、毫秒级）。读到
	// 干净文字层后 WPS 优先的照旧先经 WPS（表格是真表格），WPS 没成就直接用这层文字
	// ——不再落 WPS 在线 OCR（按页计费，造价场实测 20 页 78.6 秒）与本地 OCR。只接受
	// pdftotext 读出来本身干净的结果：泰文这类 legitimately 落 soft 的小语种件，两边读的
	// 是同一段文字，保持原行为（有 WPS 就换，没有原样返回）。
	popplerText := func() (string, bool) {
		pt := pdfTextLayerPoppler(path, effSpec, totalPages)
		if pt == "" || stampNoiseText(pt) {
			return "", false
		}
		if h, s := pdfTextGarbled(pt); h || s {
			return "", false
		}
		return pt, true
	}
	hard := false
	var wpsErr error // WPS 这一轮没成的原因（成了就早退了）；兜底也失败时带给用户
	if result == "" {
		if pt, ok := popplerText(); ok {
			result = pt
		}
	}
	// 文字层乱码闸：自写提取没有字体映射这一层，子集字体的字形号会被硬解成乱码
	// （整本孟加拉文/天城文，见 wps.go）。读成乱码的先让 pdftotext 重读，仍是乱码的改走
	// 本机 WPS；指定了页范围而页对象又在压缩对象流里的，自写提取分不清哪段文字属于
	// 哪一页，也交给 WPS。
	if result != "" {
		var soft bool
		hard, soft = pdfTextGarbled(result)
		if hard || soft {
			if pt, ok := popplerText(); ok {
				result, hard, soft = pt, false, false
			}
		}
		// preferWPS：文字层干净也先经 WPS——表格是真表格、图片保留，自写提取只有
		// 平铺文字（2026-11-26 拍板「转换解析优先用 WPS」）。
		if hard || soft || (pages != "" && pagesHidden) || preferWPS {
			md, werr := wpsRescuePDF(path, pages, maxPages, &effSpec, &totalPages, &truncated, wpsRescueText)
			if werr == nil {
				if !keepImages {
					md = stripDataImages(md)
				}
				return md, totalPages, truncated, nil
			}
			wpsErr = werr // 同一份不重复拉起 WPS
		}
	}
	if hard {
		// 确定乱码：不能当正文返回，往下落 OCR / 如实报错。extractRawText 读的也是同一层
		// 坏文字，不是另一条路，不试。
		result = ""
	} else if result == "" {
		result = extractRawText(data)
		if result != "" && preferWPS {
			// BT/ET 读不出正文、原始字节兜底倒筛出了「文字」：这类 PDF 的文字层形态
			// 自写提取认不全，兜底结果的保真度没保证。format_convert 口径是 WPS 优先
			// （2026-11-26 拍板），先让 WPS 在线识别读一遍，没成再用兜底结果。
			md, werr := wpsRescuePDF(path, pages, maxPages, &effSpec, &totalPages, &truncated, wpsRescueScanned)
			if werr == nil {
				if !keepImages {
					md = stripDataImages(md)
				}
				return md, totalPages, truncated, nil
			}
			wpsErr = werr
		}
	}
	if result == "" {
		// 提取不到文字：扫描件，或字形号文字层（裸 <hex>Tj——自写提取只认 (...)Tj 与
		// [...] TJ 两种形态，2026-11-26 实弹 174 页整本提空）。先走 WPS 在线 OCR
		// （同一份实测 68 秒），WPS 不可用或失败才落本地 OCR——分钟到小时级、整条链
		// 不看取消信号，所以限页数（ocrMaxPages）。
		if wpsErr == nil { // 文字型通路没试过才试在线 OCR：同一份不重复拉起 WPS
			md, werr := wpsRescuePDF(path, pages, maxPages, &effSpec, &totalPages, &truncated, wpsRescueScanned)
			if werr == nil {
				if !keepImages {
					md = stripDataImages(md)
				}
				return md, totalPages, truncated, nil
			}
			wpsErr = werr
		}
		// 文本提取失败 → 回退 OCR（扫描件 PDF），只渲染 effSpec 覆盖的页。
		// OCR 分钟级，走进程内缓存（键=内容哈希+页规格+引擎序，data 已在内存
		// 直接哈希零重读；见 ocrcache.go）。
		first, last := pageBounds(effSpec, totalPages)
		slog.Warn("docmd: PDF 提取不到文字，走本地 OCR 兜底",
			"path", path, "pages", last-first+1, "wpsErr", fmt.Sprint(wpsErr))
		sum := sha256.Sum256(data)
		key := "pdf:" + hex.EncodeToString(sum[:16]) + ":" + effSpec + ":" + engineOrderKey()
		md, ocrErr := ocrCached(key, func() (string, error) {
			return ocrPDFRange(path, effSpec, first, last, totalPages, progress)
		})
		if ocrErr != nil {
			if wpsErr != nil {
				// 真因两头都带上：WPS 为什么没成、本地 OCR 为什么没成。只报本地 OCR 的
				// 原因会把刚失败过的路再指一遍（「请改用 WPS」），用户无从判断。
				ocrErr = fmt.Errorf("WPS 在线 OCR 没成功（%v）；本地 OCR 兜底也没成功：%w", wpsErr, ocrErr)
			}
			if hard {
				// 如实报错：以前这里会把乱码当正文返回（"做错了却报成功"）。
				return "", totalPages, truncated, fmt.Errorf("PDF 文字层无法解码（子集字体缺字体映射，提取结果是乱码；本机 WPS 不可用或转换失败），OCR 回退也失败: %w", ocrErr)
			}
			return "", totalPages, false, ocrErr
		}
		return md, totalPages, truncated, nil
	}
	return result, totalPages, truncated, nil
}

// pdfDeclaredPages PDF 的对外总页数与「藏在压缩对象流里的页对象数」。
// 页数单一判定点（IN3-11）：口径=页对象声明计数，取值面=原始字节（历史对外
// 口径，保持行为）；文本流视图的同一计数由 pdfTotalPages 一并比对并诚实告警。
// 页对象在压缩对象流（/ObjStm）里的 PDF（Word 2016 起导出的默认形态）在原始字节里
// 数不到页。只数对象流里的页对象——正文文字流里出现 /Type /Page 字样的伪命中不算
// （见 pdf_pages_consistency_test 的反方向探针），补进总页数，页范围与截断保护才有
// 依据（2026-11-24 实弹：233 页的风险评估报告被数成 1 页）。
func pdfDeclaredPages(raw, content, decoded string) (totalPages, objStmPages int) {
	totalPages = pdfTotalPages(raw, content)
	objStmPages = countObjStmPages(decoded)
	if n := countPDFPages(raw) + objStmPages; n > totalPages {
		totalPages = n
	}
	return totalPages, objStmPages
}

// PDFToMarkdownScanned 强制按扫描件处理：无视文字层，直接走 WPS 在线 OCR，WPS
// 不可用或失败才落本地 OCR。format_convert to=md 且 scanned=true 时用——文字层
// 是噪声 / 残缺、自动判断没认出扫描件时的手动出口（此前 scanned 对转 Markdown
// 不生效，2026-11-30 实弹：模型加了参数照样拿回原始字节流）。
// 返回值同 ConvertPreservingImagesReport：images 是产物里的 data URI 图片数（WPS
// 在线识别带图；本地 OCR 不产图），keepImages=false 时 md 里的图片已去掉。
func PDFToMarkdownScanned(path, pages string, maxPages int, keepImages bool) (md string, total int, truncated bool, images int, err error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return "", 0, false, 0, err
	}
	raw := string(data)
	decoded := decodeFlateStreams(raw)
	content := stripNonTextStreams(decoded)
	totalPages, _ := pdfDeclaredPages(raw, content, decoded)
	effSpec, truncated, err := capPageSpec(pages, maxPages, totalPages)
	if err != nil {
		return "", totalPages, false, 0, err
	}
	md, werr := wpsRescuePDF(path, pages, maxPages, &effSpec, &totalPages, &truncated, wpsRescueScanned)
	if werr == nil {
		images = countImageDataURIs(md)
		if !keepImages {
			md = stripDataImages(md)
		}
		return md, totalPages, truncated, images, nil
	}
	first, last := pageBounds(effSpec, totalPages)
	sum := sha256.Sum256(data)
	key := "pdf-scan:" + hex.EncodeToString(sum[:16]) + ":" + effSpec + ":" + engineOrderKey()
	md, ocrErr := ocrCached(key, func() (string, error) {
		return ocrPDFRange(path, effSpec, first, last, totalPages, nil)
	})
	if ocrErr != nil {
		// 真因两头都带上：WPS 为什么没成、本地 OCR 为什么没成。
		return "", totalPages, false, 0, fmt.Errorf("WPS 在线 OCR 没成功（%v）；本地 OCR 也没成功：%w", werr, ocrErr)
	}
	return md, totalPages, truncated, 0, nil
}

// LooksLikeRawPDFDump 转换产物开头是不是 PDF 文件头——转换器把原始字节当正文
// 返回的指纹。合法正文不会以 "%PDF-" 开头（文件头注释在 PDF 语法里就是注释）。
// format_convert 返回前过这道闸：宁可报「转换失败」也不把几 MB 二进制交给模型。
func LooksLikeRawPDFDump(md string) bool {
	head := md
	if len(head) > 64 {
		head = head[:64]
	}
	return strings.HasPrefix(head, "%PDF-")
}

// wpsRescueMode 两条 WPS 通路，对应自写提取的两种失败形态。
type wpsRescueMode int

const (
	// wpsRescueText：文字层读得出来但不可靠（乱码 / 页归属分不清）——让 WPS 默认
	// 引擎读文字层，表格成真表格。
	wpsRescueText wpsRescueMode = iota
	// wpsRescueScanned：提取不到文字（扫描件 / 字形号文字层）——走 WPS 在线 OCR 引擎。
	wpsRescueScanned
)

// wpsRescuePDF 把 PDF 交给本机 WPS 转成 Markdown（带 data URI 图片）。返回的 error 是
// WPS 不可用或转换失败的原因（同时写日志）——调用方走原有兜底，兜底也失败时把它带给
// 用户。页数以 WPS 本地引擎读到的为准（自写计数在压缩对象流的 PDF 上失真），页范围
// 上限与截断标记随之重算后再转换，回报的 truncated 才与产物一致。
func wpsRescuePDF(path, pages string, maxPages int, effSpec *string, totalPages *int, truncated *bool, mode wpsRescueMode) (string, error) {
	if !wpsPDFEnabled() {
		return "", errors.New("本机 WPS 通道已关闭（GAEA_WPS_PDF=0）")
	}
	if wpsSuspended() {
		slog.Debug("docmd: WPS 账号级失败后的静默期内，跳过 WPS 转换", "path", path)
		return "", errors.New("WPS 账号级失败后的静默期内（未登录 / 无会员 / 超配额），暂不重试")
	}
	cli := wpsCLILookup()
	if cli == "" {
		slog.Debug("docmd: 本机未找到 WPS wpscli", "path", path)
		return "", errors.New("本机未找到 WPS（wpscli）")
	}
	convert, cause := wpsPDFMarkdownFn, "PDF 文字层不可靠"
	if mode == wpsRescueScanned {
		convert, cause = wpsScannedPDFMarkdownFn, "PDF 提取不到文字"
	}
	known := 0 // WPS 读到的页数（0=没读到）
	if n := wpsPageCount(cli, path); n > 0 {
		known = n
		if n != *totalPages {
			eff, trunc, err := capPageSpec(pages, maxPages, n)
			if err != nil {
				slog.Debug("docmd: 按真实页数重算页范围失败", "path", path, "pages", n, "err", err.Error())
				return "", fmt.Errorf("按 WPS 读到的页数重算页范围失败: %w", err)
			}
			*totalPages, *effSpec, *truncated = n, eff, trunc
		}
	}
	md, err := convert(cli, path, *effSpec, known)
	if err != nil {
		slog.Warn("docmd: "+cause+"，WPS 转换失败", "path", path, "err", err.Error())
		return "", err
	}
	return md, nil
}

// stampNoiseText 判定 BT/ET 提取结果是否只是页码戳/序号类噪声：每行去空白后
// ≤3 字符、无字母词、无 CJK（纯数字/符号戳记）。任何一行像正文（较长/含词/
// 含汉字）即判非噪声——宁可漏检不可误伤，误伤=合法稀疏文本被推进分钟级 OCR。
func stampNoiseText(s string) bool {
	if strings.TrimSpace(s) == "" {
		return false
	}
	for _, line := range strings.Split(s, "\n") {
		l := strings.TrimSpace(line)
		if l == "" {
			continue
		}
		if len([]rune(l)) > 3 {
			return false
		}
		if alphaWordCount(l) > 0 {
			return false
		}
		for _, r := range l {
			if r >= 0x4E00 && r <= 0x9FFF {
				return false
			}
		}
	}
	return true
}

// pdfTotalPages PDF 对外总页数的**唯一判定点**（IN3-11）：
//
//   - 口径：页对象声明计数 countPDFPages（/Type /Page 精确匹配，排除 /Type /Pages）；
//   - 取值面：原始字节 raw —— 历史对外口径，capPageSpec / pageBounds / OCR 渲染
//     范围（first,last）全部由它驱动，本刀保持行为不变；
//   - 差异检测：同时取「文本流视图」（decodeFlateStreams + stripNonTextStreams
//     之后，即文本提取路径 pdfPageTexts 生成页码所用的那个字符串）的同一计数。
//     两视图不等（压缩/二进制流里的伪 /Type /Page 会让字面计数虚高，或反之）时
//     slog.Warn 诚实告警：对外总数与文本路径页码可能错位，OCR 路径另有产物侧
//     对账（见 ocrPDFRange）。
//   - 下限 1：无任何页对象声明的退化 PDF 按 1 页处理（历史行为）。
func pdfTotalPages(raw, content string) int {
	rawCount := countPDFPages(raw)
	textCount := countPDFPages(content)
	total := rawCount
	if total == 0 {
		total = 1
	}
	if textCount != rawCount {
		slog.Warn("docmd: PDF 页数口径不一致（原始字节 vs 文本流视图）",
			"rawPages", rawCount, "textViewPages", textCount,
			"说明", "对外总页数/渲染范围取原始字节计数，文本路径页码取文本流视图计数")
	}
	return total
}

// countPDFPages 统计 PDF 页对象数：/Type /Page 精确匹配（排除 /Type /Pages 数组
// 对象声明，避免总页数恒多 ≥1）。只统计未压缩对象字典；压缩对象流（ObjStm）不在
// 本实现支持范围内，与文本提取（仅未压缩文本流）保持一致。
//
// IN3-11：这是全仓唯一的页对象计数实现，raw 与文本流视图两个取值面都调用它；
// 调用方请勿再就地字符串统计 /Type /Page。
func countPDFPages(content string) int {
	n := 0
	for pos := 0; ; {
		i := findPageType(content[pos:])
		if i < 0 {
			break
		}
		n++
		pos += i + 1
	}
	return n
}

// findPageType 返回 s 中下一个页对象声明 /Type /Page 的位置（-1 表示没有）。
// 精确匹配规则：
//   - /Type 必须独立成 name（前面不是字母/数字/#，避免 /FontType 之类更长 name 的子串）
//   - 后面允许任意空白或直接跟 /Page（兼容 /Type/Page 无空格写法）
//   - /Page 后面不能是 name 字符（排除 /Pages、/PageMode 等更长 name）
func findPageType(s string) int {
	pos := 0
	for pos < len(s) {
		i := strings.Index(s[pos:], "/Type")
		if i < 0 {
			return -1
		}
		i += pos
		if i > 0 && isPDFNameChar(s[i-1]) {
			pos = i + len("/Type")
			continue
		}
		k := i + len("/Type")
		for k < len(s) && isPDFSpace(s[k]) {
			k++
		}
		if strings.HasPrefix(s[k:], "/Page") {
			after := k + len("/Page")
			if after >= len(s) || !isPDFNameChar(s[after]) {
				return i
			}
		}
		pos = i + len("/Type")
	}
	return -1
}

// isPDFNameChar 判断字节是否为 PDF name 字符（字母/数字/# 十六进制转义符）。
// 用于排除 /Type、/Page 作为更长 name（如 /Pages、/PageMode）子串的情况。
func isPDFNameChar(c byte) bool {
	return c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' || c == '#'
}

// isPDFSpace 判断字节是否为 PDF 空白字符。
func isPDFSpace(c byte) bool {
	return c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '\f'
}

// pageTypeMarks 一次性扫出 content 里全部页对象声明的位置（升序）——
// pdfPageTexts 的页对象游标用它，见那里的说明。
func pageTypeMarks(content string) []int {
	var marks []int
	off := 0
	for off < len(content) {
		i := findPageType(content[off:])
		if i < 0 {
			break
		}
		off += i
		marks = append(marks, off)
		off++ // 与旧循环 pos += relPG + 1 同口径：从命中处后一个字节起再找
	}
	return marks
}

// pdfPageTexts 按页对象提取文本：扫描时每遇到一个 /Type /Page 声明就推进当前页码，
// 其后出现的 BT..ET 块归入该页（页码由页对象决定，不再由 BT 块自增）。返回切片
// 下标 = 页码-1；无文本的页对应空串；未声明页对象时文本归入第 1 页。
//
// 2026-12-27（造价场工具自测：file_search 全工作区检索 168 秒）：页对象位置改为
// 一次扫出、游标推进（pageTypeMarks）。此前每遇到一个 BT..ET 块都从当前位置把
// 余下全文重新扫一遍找页对象——扫描件膨胀后的图像数据里有大量「BT」「ET」字节
// 对、又没有页对象，于是变成「块数 × 全文长度」的扫描：一份 12 MB 的扫描件要跑
// 57 秒（实测：两份投标施工方案 + 一份 .gaea/versions 快照 = 168 秒）。输出逐字
// 不变（同一串页对象位置、同一套归页规则），只是不再重复扫描。
func pdfPageTexts(content string) []string {
	pages := make([]string, 0, 16)
	curPage := -1
	pos := 0
	marks := pageTypeMarks(content)
	pg := 0
	for {
		relBT := strings.Index(content[pos:], "BT")
		for pg < len(marks) && marks[pg] < pos {
			pg++
		}
		relPG := -1
		if pg < len(marks) {
			relPG = marks[pg] - pos
		}
		// 页对象先于 BT 出现（或没有 BT）→ 推进页码后继续。
		if relPG >= 0 && (relBT < 0 || relPG < relBT) {
			curPage++
			pos += relPG + 1
			continue
		}
		if relBT < 0 {
			break
		}
		afterBT := pos + relBT + len("BT")
		etIdx := strings.Index(content[afterBT:], "ET")
		if etIdx < 0 {
			break
		}
		etPos := afterBT + etIdx
		text := extractPDFText(content[afterBT:etPos])
		if strings.TrimSpace(text) != "" {
			if curPage < 0 {
				curPage = 0 // 页对象缺失 → 文本归入第 1 页
			}
			for len(pages) <= curPage {
				pages = append(pages, "")
			}
			if pages[curPage] == "" {
				pages[curPage] = text
			} else {
				pages[curPage] += "\n" + text
			}
		}
		pos = etPos + len("ET")
	}
	return pages
}

// extractPDFText 从 BT...ET 块中提取文本
func extractPDFText(block string) string {
	var parts []string

	// 处理括号文本: (text) Tj
	remaining := block
	for {
		// 查找 ( 后跟文本 )
		parenStart := -1
		for i, c := range remaining {
			if c == '(' {
				// 检查前面不是反斜杠
				if i == 0 || remaining[i-1] != '\\' {
					parenStart = i
					break
				}
			}
		}
		if parenStart < 0 {
			break
		}

		// 查找匹配的 )
		depth := 1
		parenEnd := -1
		for i := parenStart + 1; i < len(remaining); i++ {
			if remaining[i] == '\\' {
				i++ // skip escaped char
				continue
			}
			if remaining[i] == '(' {
				depth++
			} else if remaining[i] == ')' {
				depth--
				if depth == 0 {
					parenEnd = i
					break
				}
			}
		}
		if parenEnd < 0 {
			break
		}

		text := remaining[parenStart+1 : parenEnd]
		// 检查后面是否有 Tj 操作符
		tail := remaining[parenEnd+1:]
		tail = strings.TrimSpace(tail)
		if strings.HasPrefix(tail, "Tj") || strings.HasPrefix(tail, "'") || strings.HasPrefix(tail, "\"") {
			parts = append(parts, text)
		}

		remaining = remaining[parenEnd+1:]
	}

	// 处理 TJ 数组: [(text1) num (text2)] TJ
	remaining = block
	for {
		brStart := strings.Index(remaining, "[(")
		brStartHex := strings.Index(remaining, "[<")
		if brStart < 0 || (brStartHex >= 0 && brStartHex < brStart) {
			brStart = brStartHex
		}
		if brStart < 0 {
			break
		}
		brEnd := strings.Index(remaining[brStart:], "] TJ")
		if brEnd < 0 {
			break
		}
		arrContent := remaining[brStart+1 : brStart+brEnd]
		remaining = remaining[brStart+brEnd+4:]

		var arrParts []string
		for {
			op := strings.Index(arrContent, "(")
			hx := strings.IndexByte(arrContent, '<')
			if op < 0 && hx < 0 {
				break
			}
			if hx >= 0 && (op < 0 || hx < op) {
				ce := strings.IndexByte(arrContent[hx+1:], '>')
				if ce < 0 {
					break
				}
				arrParts = append(arrParts, decodePDFHex(arrContent[hx+1:hx+1+ce]))
				arrContent = arrContent[hx+1+ce+1:]
				continue
			}
			cp := strings.Index(arrContent[op+1:], ")")
			if cp < 0 {
				break
			}
			arrParts = append(arrParts, arrContent[op+1:op+1+cp])
			arrContent = arrContent[op+1+cp+1:]
		}
		if len(arrParts) > 0 {
			parts = append(parts, strings.Join(arrParts, ""))
		}
	}

	// 解码转义字符
	var decoded []string
	for _, p := range parts {
		p = strings.ReplaceAll(p, "\\(", "(")
		p = strings.ReplaceAll(p, "\\)", ")")
		p = strings.ReplaceAll(p, "\\n", "\n")
		p = strings.ReplaceAll(p, "\\r", "\r")
		p = strings.ReplaceAll(p, "\\\\", "\\")
		decoded = append(decoded, p)
	}

	return strings.Join(decoded, " ")
}

// decodePDFHex 解析 PDF 十六进制字符串 <...>：CJK 文本多为 UTF-16BE（常带 FEFF
// BOM），按 UTF-16BE 解码失败时退回原始字节（Latin-1 语义）。
func decodePDFHex(hexStr string) string {
	hexStr = strings.Map(func(r rune) rune {
		if r == ' ' || r == '\t' || r == '\n' || r == '\r' {
			return -1
		}
		return r
	}, hexStr)
	if hexStr == "" {
		return ""
	}
	if len(hexStr)%2 == 1 {
		hexStr += "0"
	}
	raw, err := hex.DecodeString(hexStr)
	if err != nil {
		return hexStr
	}
	if len(raw) >= 2 {
		// 带 FEFF BOM → 一定是 UTF-16BE；否则先按 Latin-1，含控制字符再试 UTF-16BE。
		if raw[0] == 0xFE && raw[1] == 0xFF {
			return string(utf16.Decode(toUint16BE(raw[2:])))
		}
		if !hasControlByte(string(raw)) {
			return string(raw)
		}
		u := utf16.Decode(toUint16BE(raw))
		if !hasReplacementRune(u) {
			return string(u)
		}
	}
	return string(raw)
}

func toUint16BE(raw []byte) []uint16 {
	out := make([]uint16, 0, len(raw)/2)
	for i := 0; i+1 < len(raw); i += 2 {
		out = append(out, uint16(raw[i])<<8|uint16(raw[i+1]))
	}
	return out
}

func hasReplacementRune(rs []rune) bool {
	for _, r := range rs {
		if r == '\uFFFD' {
			return true
		}
	}
	return false
}

func hasControlByte(s string) bool {
	for i := 0; i < len(s); i++ {
		b := s[i]
		if b < 0x20 || b >= 0x7F && b <= 0x9F {
			return true
		}
	}
	return false
}

// extractRawText 从 PDF 二进制中提取可读文本
func extractRawText(data []byte) string {
	// 移除 stream 和 endstream 之间的二进制内容
	content := stripNonTextStreams(string(data))

	// 提取所有可打印ASCII和中文
	var buf bytes.Buffer
	runes := []rune(content)
	for i := 0; i < len(runes); i++ {
		r := runes[i]
		if r >= 32 && r <= 126 {
			buf.WriteRune(r)
		} else if r >= 0x4E00 && r <= 0x9FFF {
			buf.WriteRune(r)
		} else if r == '\n' || r == '\r' || r == '\t' {
			buf.WriteRune(r)
		}
	}

	text := buf.String()
	// 移除PDF关键行
	var lines []string
	for _, line := range strings.Split(text, "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		// 跳过PDF内部指令
		if isPDFKeyword(line) || isPDFNoiseLine(line) {
			continue
		}
		lines = append(lines, line)
	}

	out := strings.Join(lines, "\n")
	if !meaningfulText(out) {
		// 只剩 PDF 结构垃圾（对象字典/trailer 等）说明是扫描件，返回空让上层走 OCR。
		return ""
	}
	if rawTextJunky(out) {
		// 结构垃圾之外的二进制可打印残渣（图像流里漏出来的 JPEG 字节）：同样回空，
		// 让上层走 WPS 在线 OCR / 本地 OCR，不把乱码当正文报成功。
		return ""
	}
	return out
}

// streamSpan 定位一个「真」stream..endstream 块：stream 关键字前面最近的
// 非空白字符是对象字典结尾 '>'。decodeFlateStreams 与 stripNonTextStreams
// 共用这套定位（IN3-10），语义差异（解压替换/剔除非文本流）留在各自消费侧。
type streamSpan struct {
	dictEnd   int // 流声明字典结尾 '>' 的位置（紧邻关键字，中间只隔空白）
	kwStart   int // "stream" 关键字起点
	bodyStart int // 流体首字节（关键字后的 \r\n 换行已跳过）
	end       int // "endstream" 关键字起点
}

// streamScanner 增量定位 PDF 字节序列中的 stream..endstream 块。isWS 是关键字
// 边界判定的空白类：decode 路径用 isPDFSpace（含 \f），strip 路径只认
// 空格/\t/\r/\n 四种 —— 两条历史路径的判定差异原样保留，不做统一。
type streamScanner struct {
	s    string
	pos  int
	trim int // 伪命中丢弃线：最近一次伪命中关键字之后的偏移（仅 strip 消费侧使用）
	isWS func(byte) bool
}

func newStreamScanner(s string, isWS func(byte) bool) *streamScanner {
	return &streamScanner{s: s, isWS: isWS}
}

// seek 重定扫描起点：消费侧拒绝/处理完一个块后从任意偏移继续（decode 路径
// 字典无 FlateDecode 时只消费关键字、流体原地留在扫描线上；成功或解压失败
// 时从 endstream 关键字继续，让其以误命中方式原样保留）。
func (sc *streamScanner) seek(p int) {
	sc.pos = p
	sc.trim = p
}

// next 定位下一个块。伪命中 "stream"（前面不是 '>'，如 endstream 内的子串、
// 二进制按字节出现的 stream）只推进内部位置：decode 消费侧把伪命中原样写回，
// strip 消费侧从 trim 线起才保留（伪命中及其前导文本一并丢弃的历史行为）。
// 真流找不到 endstream 时终止整个扫描 —— 与两条历史路径的 break 行为一致。
func (sc *streamScanner) next() (streamSpan, bool) {
	trim := sc.pos
	for sc.pos < len(sc.s) {
		i := strings.Index(sc.s[sc.pos:], "stream")
		if i < 0 {
			return streamSpan{}, false
		}
		i += sc.pos
		// 真正的 stream 关键字：前面最近的非空白字符是对象字典结尾 '>'。
		pre := i
		for pre > 0 && sc.isWS(sc.s[pre-1]) {
			pre--
		}
		if pre == 0 || sc.s[pre-1] != '>' {
			sc.pos = i + len("stream")
			trim = sc.pos
			continue
		}
		bodyStart := i + len("stream")
		for bodyStart < len(sc.s) && (sc.s[bodyStart] == '\r' || sc.s[bodyStart] == '\n') {
			bodyStart++
		}
		end := findEndstream(sc.s, bodyStart, sc.isWS)
		if end < 0 {
			return streamSpan{}, false
		}
		sc.pos = end + len("endstream")
		sc.trim = trim
		return streamSpan{dictEnd: pre - 1, kwStart: i, bodyStart: bodyStart, end: end}, true
	}
	return streamSpan{}, false
}

// decodeFlateStreams 还原 PDF 中带 /Filter /FlateDecode 的压缩流：把流内二进制
// 原位替换为 zlib 解压后的内容（保持 stream/endstream 结构），后续 BT/ET 提取器
// 与 stripNonTextStreams 都能读到解压后的正文。数字型 PDF 文本多压缩在文本流里，
// 不还原就会整段被剔除，导致文本提取失败而误判为扫描件。
// 解压失败（非 zlib 封装/损坏）或非 FlateDecode 流保持原样不动。
func decodeFlateStreams(s string) string {
	var b strings.Builder
	sc := newStreamScanner(s, isPDFSpace)
	pos := 0
	for {
		span, ok := sc.next()
		if !ok {
			break
		}
		// span 之前的正文与伪命中关键字原样复制。
		b.WriteString(s[pos:span.kwStart])
		// 流声明字典是否含 FlateDecode 过滤器（向前定位字典起点 '<<'）。
		if dictStart := findDictStart(s, span.dictEnd); dictStart >= 0 &&
			strings.Contains(s[dictStart:span.dictEnd], "FlateDecode") {
			dec, err := flateDecompress([]byte(s[span.bodyStart:span.end]))
			if err == nil && len(dec) > 0 {
				// 原位替换：字典+关键字原样复制，流体换成解压内容；
				// endstream 从 span.end 起被当误命中扫描，原样保留在输出里。
				b.WriteString(s[span.kwStart:span.bodyStart])
				b.Write(dec)
				pos = span.end
				sc.seek(pos)
				continue
			}
			// 解压失败：保留原流体，由 stripNonTextStreams 决定去留。
			b.WriteString(s[span.kwStart:span.end])
			pos = span.end
			sc.seek(pos)
			continue
		}
		// 非 Flate 流：原样复制并只消费关键字，流体原地留给扫描器继续。
		b.WriteString(s[span.kwStart : span.kwStart+len("stream")])
		pos = span.kwStart + len("stream")
		sc.seek(pos)
	}
	b.WriteString(s[pos:])
	return b.String()
}

// findDictStart 从字典结尾 '>>' 向前定位字典起点 '<<'（支持嵌套字典）。
// 找不到返回 -1。
func findDictStart(s string, dictEnd int) int {
	depth := 0
	for i := dictEnd - 1; i >= 0; i-- {
		if s[i] == '>' && i > 0 && s[i-1] == '>' {
			depth++
			i--
			continue
		}
		if s[i] == '<' && i > 0 && s[i-1] == '<' {
			if depth > 0 {
				depth--
				i--
				continue
			}
			return i
		}
	}
	return -1
}

// findEndstream 从 from 起定位独立的 endstream 关键字位置（-1 表示没有）。
// isWS 决定关键字后跟什么字节才算独立（decode/strip 两条路径的空白类不同，
// 见 streamScanner）。
func findEndstream(s string, from int, isWS func(byte) bool) int {
	search := from
	for search < len(s) {
		j := strings.Index(s[search:], "endstream")
		if j < 0 {
			return -1
		}
		j += search
		after := j + len("endstream")
		if after >= len(s) || isWS(s[after]) {
			return j
		}
		search = j + len("endstream")
	}
	return -1
}

// flateDecompress zlib 解压（PDF FlateDecode 即 zlib 封装）；上限 64MB 防恶意放大。
func flateDecompress(data []byte) ([]byte, error) {
	zr, err := zlib.NewReader(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	defer zr.Close()
	return io.ReadAll(io.LimitReader(zr, 64<<20))
}

// isStreamSepWS stripNonTextStreams 定位 stream/endstream 关键字用的空白类：
// 历史行为不把 \f 当空白，与 isPDFSpace（decode 路径用）不同，原样保留。
func isStreamSepWS(c byte) bool {
	return c == ' ' || c == '\t' || c == '\r' || c == '\n'
}

// stripNonTextStreams 移除 PDF 中所有 stream...endstream 块，仅保留包含 "BT"
// 的文本内容流（未压缩文本流由 BT/ET 提取器读取）。压缩流、图像流、ICC 配置文件等
// 二进制块一旦被剔除，就不会再污染原始文本提取，也不会产生假 BT/ET 命中。
func stripNonTextStreams(s string) string {
	var b strings.Builder
	sc := newStreamScanner(s, isStreamSepWS)
	pos := 0
	for {
		span, ok := sc.next()
		if !ok {
			// 伪命中推进同样作用于丢弃边界（与历史 pos 前进方式一致）。
			pos = sc.pos
			break
		}
		dict := ""
		if ds := findDictStart(s, span.dictEnd); ds >= 0 {
			dict = s[ds : span.dictEnd+1]
		}
		if isTextStreamBody(dict, s[span.bodyStart:span.end]) {
			// 文本内容流：整段保留给 BT/ET 提取
			b.WriteString(s[sc.trim : span.end+len("endstream")])
		} else {
			// 非文本流：字典保留，stream 关键字到 endstream 整块剔除。
			b.WriteString(s[sc.trim:span.kwStart])
		}
	}
	b.WriteString(s[pos:])
	return b.String()
}

// isTextStreamBody 判断流内容是否为文本内容流：流字典不是图像 / 字体 / 元数据这类
// 二进制流，且流体里 BT/ET 文本块与 Tj/TJ 文本操作符都独立成记号，体积在合理范围内。
//
// 两条判定都是被实弹逼出来的（2026-11-30 太化南厂：68 页复印机扫描件的
// format_convert 吐出 7MB 原始字节还报成功）——行扫描仪一页 JPEG 四五百 KB，
// 随机字节里几乎必然凑齐 "BT""ET""Tj" 三个子串（那份文件 136 个流里 45 个
// DCTDecode 流被判成文字流），所以不能只认子串，先看字典。
func isTextStreamBody(dict, body string) bool {
	if len(body) > 1<<20 {
		return false
	}
	if isBinaryStreamDict(dict) {
		return false
	}
	return hasPDFToken(body, "BT") && hasPDFToken(body, "ET") &&
		(hasPDFToken(body, "Tj") || hasPDFToken(body, "TJ"))
}

// binaryStreamDictKeys 流字典里一出现就判定为二进制流的过滤器 / 键：图像、
// 内嵌字体程序（Length1~3 是字体三段的长度键）、传真与 JBIG2 图像。
var binaryStreamDictKeys = []string{
	"/DCTDecode", "/JPXDecode", "/CCITTFaxDecode", "/JBIG2Decode",
	"/FontFile", "/Length1", "/Length2", "/Length3",
}

// isBinaryStreamDict 流字典声明的是图像 / 字体 / 元数据等二进制流。
func isBinaryStreamDict(dict string) bool {
	for _, k := range binaryStreamDictKeys {
		if strings.Contains(dict, k) {
			return true
		}
	}
	return hasPDFNamePair(dict, "/Subtype", "/Image")
}

// hasPDFNamePair 报告 s 里是否有「key 后只隔空白就跟 value」的两个 PDF 名字
// （如 "/Subtype /Image" / "/Subtype/Image"）。
func hasPDFNamePair(s, key, value string) bool {
	for i := 0; ; {
		j := strings.Index(s[i:], key)
		if j < 0 {
			return false
		}
		j += i
		k := j + len(key)
		for k < len(s) && isPDFSpace(s[k]) {
			k++
		}
		if strings.HasPrefix(s[k:], value) {
			return true
		}
		i = j + len(key)
	}
}

// hasPDFToken 报告 body 里是否有独立成记号的 tok：前面是开头、后面是结尾，
// 或紧邻 PDF 分隔符 / 空白。内容流操作符一定被分隔；二进制流体里碰巧出现的
// 字母组合多半黏在别的字节上。
func hasPDFToken(body, tok string) bool {
	for i := 0; ; {
		j := strings.Index(body[i:], tok)
		if j < 0 {
			return false
		}
		j += i
		end := j + len(tok)
		if (j == 0 || isPDFDelimiter(body[j-1])) && (end == len(body) || isPDFDelimiter(body[end])) {
			return true
		}
		i = j + 1
	}
}

// isPDFDelimiter PDF 的分隔符与空白（含 NUL）：记号的边界。
func isPDFDelimiter(c byte) bool {
	switch c {
	case 0, ' ', '\t', '\r', '\n', '\f',
		'(', ')', '<', '>', '[', ']', '{', '}', '/', '%':
		return true
	}
	return false
}

// rawTextJunky 判定 extractRawText 的产物是不是「二进制里筛出来的可打印垃圾」。
// meaningfulText 的英文支线只数「像词的记号」，JPEG 可打印字节里随机也能凑够；
// 这里看两个真文本不会破的性状：
//   - 符号占比：中文全角标点早被 extractRawText 滤掉，英文标点也就几个点；
//     随机可打印字节里符号（非字母数字）占三成上下；
//   - 词间空格：真英文的空格约字母数的一成半，表格行的编码 / 名称 / 数字之间
//     也有空格；随机可打印字节里空格不到百分之一。纯数字 / 纯汉字内容不受此条
//     约束（字母不足 20 个不判）。
func rawTextJunky(s string) bool {
	var letters, digits, symbols, cjk, spaces int
	for _, r := range s {
		if r == '\n' || r == '\r' {
			continue
		}
		switch {
		case r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z':
			letters++
		case r >= '0' && r <= '9':
			digits++
		case r == ' ' || r == '\t':
			spaces++
		case r >= 0x4E00 && r <= 0x9FFF:
			cjk++
		case r < 0x80:
			symbols++
		}
	}
	word := letters + digits + symbols
	if symbols*10 > word*3 {
		return true
	}
	if letters >= 20 && cjk*10 < word && spaces*100 < word*6 {
		return true
	}
	return false
}

func isPDFKeyword(s string) bool {
	keywords := []string{"endstream", "stream", "obj", "endobj", "xref", "trailer",
		"BT", "ET", "Tj", "TJ", "Td", "Tm", "cm", "Do", "gs", "rg", "RG", "k", "K",
		"w", "J", "j", "M", "d", "ri", "sh", "EI", "BDC", "BMC", "EMC", "MP", "DP"}
	for _, kw := range keywords {
		if s == kw || strings.HasPrefix(s, kw+" ") || strings.HasSuffix(s, " "+kw) {
			return true
		}
	}
	return false
}

// pdfNoisePrefixes 是 PDF 结构行的特征前缀：对象字典、交叉引用表、流声明等，
// 出现在扫描件 PDF 的二进制里，会被 extractRawText 误当文本。
var pdfNoisePrefixes = []string{
	"/Type", "/Subtype", "/Length", "/Filter", "/Width", "/Height",
	"/BitsPerComponent", "/ColorSpace", "/Root", "/Info", "/ID", "/Size",
	"/Pages", "/Count", "/MediaBox", "/Kids", "/Resources", "/Font",
	"/ProcSet", "/XObject", "/Image", "/DCTDecode", "/FlateDecode", "/Name",
	"/Parent", "/CropBox", "/Rotate", "/StructTreeRoot", "startxref", "%%EOF",
	"endstream", "stream", "trailer", "xref",
}

func isPDFNoiseLine(line string) bool {
	// PDF 对象字典 <</...>> 与交叉引用表偏移行（0000000172 00000 n）
	if strings.Contains(line, "<<") || strings.Contains(line, ">>") || isXrefEntry(line) {
		return true
	}
	for _, p := range pdfNoisePrefixes {
		if strings.HasPrefix(line, p) || strings.Contains(line, " "+p) {
			return true
		}
	}
	// 纯数字/十六进制偏移（xref 表行）也是结构噪声。
	if isDigitsOrHex(line) {
		return true
	}
	return false
}

func isXrefEntry(s string) bool {
	digits := 0
	for _, r := range s {
		if r >= '0' && r <= '9' {
			digits++
			continue
		}
		if r == ' ' || r == '\t' || r == 'n' || r == 'f' {
			continue
		}
		return false
	}
	return digits >= 4
}

func isDigitsOrHex(s string) bool {
	if s == "" {
		return false
	}
	digits := 0
	for _, r := range s {
		if r >= '0' && r <= '9' || r >= 'a' && r <= 'f' || r >= 'A' && r <= 'F' || r == 'x' || r == '<' || r == '>' {
			if r >= '0' && r <= '9' {
				digits++
			}
			continue
		}
		return false
	}
	return digits >= 4
}

// meaningfulText 判断提取结果是否包含真实可读内容（中文字符或成段英文），
// 避免把 PDF 结构/二进制垃圾当成正文。词按空白切分并要求是常规字母词
// （拒绝高熵符号串），只有真正成句的内容才能通过。
//
// 双闸（2026-10-28 实弹：Chrome 图片型 PDF 解压流垃圾 30 万字符里随机蹦出
// 1088 个汉字，仅凭 cjk>=5 绝对数闸被放行入库成乱码，OCR 回退被短路）：
//  1. 符号垃圾闸：含 3+ 连续 ASCII 符号的行占比 >30% 直接判垃圾——压缩流
//     垃圾 56% 的行长这样（`xy<;tnKERQ`），真文本（中/英/字面串）实测 0%；
//  2. 密度闸：中文支线要求汉字占比 ≥2%（实弹垃圾 0.37%，真中文文档 ≥20%，
//     两侧各留数量级余量）；英文支线（≥8 字母词且 ≥2 成句行）口径不变。
//
// 两闸任一不过 → 上层视提取失败回空串，走 OCR（图片型 PDF 的正解出口）。
func meaningfulText(s string) bool {
	cjk := 0
	total := 0
	totalWords := 0
	proseLines := 0
	lines := 0
	junkyLines := 0
	for _, line := range strings.Split(s, "\n") {
		if strings.TrimSpace(line) == "" {
			continue
		}
		lines++
		symRun := 0
		junky := false
		for _, r := range line {
			total++
			if r >= 0x4E00 && r <= 0x9FFF {
				cjk++
			}
			if isASCIISymbol(r) {
				symRun++
				if symRun >= 3 {
					junky = true
				}
			} else {
				symRun = 0
			}
		}
		if junky {
			junkyLines++
		}
		n := alphaWordCount(line)
		totalWords += n
		if n >= 2 {
			proseLines++
		}
	}
	if lines == 0 || total == 0 {
		return false
	}
	if junkyLines*10 > lines*3 {
		return false
	}
	return (cjk >= 5 && cjk*50 >= total) || (totalWords >= 8 && proseLines >= 2)
}

// isASCIISymbol 判断是否可打印 ASCII 符号（非字母数字非空白）。
func isASCIISymbol(r rune) bool {
	return r >= 33 && r <= 126 && !(r >= '0' && r <= '9') &&
		!(r >= 'a' && r <= 'z') && !(r >= 'A' && r <= 'Z')
}

// alphaWordCount 统计一行里由空白分隔的常规字母词数量（词只含字母与少量标点，
// 至少 2 个字母），过滤 PDF 二进制噪声。
func alphaWordCount(line string) int {
	n := 0
	for _, tok := range strings.Fields(line) {
		alpha := 0
		ok := true
		for _, r := range tok {
			switch {
			case r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z':
				alpha++
			case r == '-' || r == '\'' || r == '.' || r == ',' || r == ':' || r == '(' || r == ')':
				// 常规词内标点
			default:
				ok = false
			}
			if !ok {
				break
			}
		}
		if ok && alpha >= 2 {
			n++
		}
	}
	return n
}
