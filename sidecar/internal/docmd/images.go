package docmd

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

const maxConvertedImageBytes = 20 << 20

// ConvertPreservingImages converts DOCX/PPTX while retaining embedded image
// data URIs for a follow-up ExternalizeDataImages call. PDFs convert WPS-first
// (real tables, scanned pages via WPS online OCR; see wps.go). Other formats
// use the normal text converter and report zero images.
func ConvertPreservingImages(path, pages string, maxPages int) (md string, total int, truncated bool, images int, err error) {
	md, total, truncated, images, _, err = ConvertPreservingImagesReport(path, pages, maxPages)
	return md, total, truncated, images, err
}

// ConvertPreservingImagesReport 是 ConvertPreservingImages 加回 docx 结构报告
// （非 docx 为 nil）——format_convert 的结构完整性指标从这里出。
func ConvertPreservingImagesReport(path, pages string, maxPages int) (md string, total int, truncated bool, images int, rep *DocxRebuildReport, err error) {
	ext := strings.ToLower(filepath.Ext(path))
	switch ext {
	case ".docx", ".doc":
		if ext == ".docx" {
			// 路由同 ConvertLimitProgressReport：脏文档（合并网格/折行碎片/目录残表
			// 签名）走重建路线原生保图（data URI 与 markitdown 同契约）；干净文档仍
			// 走 markitdown keep-images。报告给回执的结构完整性指标。
			if md, rep, err := convertDocxSmart(path, true); err == nil {
				return md, 0, false, countImageDataURIs(md), rep, nil
			}
		}
		md, err = convertViaMarkItDownKeepImages(path)
		if err == nil {
			return md, 0, false, countImageDataURIs(md), nil, nil
		}
		if hasOfficeMedia(path) {
			return "", 0, false, 0, nil, fmt.Errorf("原文档含图片，但 markitdown 不可用，无法无损保留：%w", err)
		}
		md, err = docxToMarkdown(path)
		return md, 0, false, 0, nil, err
	case ".pptx", ".ppt":
		md, err = convertViaMarkItDownKeepImages(path)
		if err != nil {
			return "", 0, false, 0, nil, fmt.Errorf("pptx 保留图片需要 markitdown: %w", err)
		}
		return md, 0, false, countImageDataURIs(md), nil, nil
	default:
		if ext != ".pdf" {
			md, total, truncated, err = ConvertLimit(path, pages, maxPages)
			return md, total, truncated, 0, nil, err
		}
		// PDF 优先经本机 WPS 转换（wps.go；用户拍板「转换解析优先用 WPS」）：文字型出
		// 真表格、扫描件走在线 OCR，图片以 data URI 留在 Markdown 里，由调用方
		// ExternalizeDataImages 落盘；WPS 不可用时退回自写提取 / 本地 OCR——自写提取
		// 路径不产图片，计数为 0。
		md, total, truncated, err = pdfToMarkdownLimitImages(path, pages, maxPages, nil, true, true)
		return md, total, truncated, countImageDataURIs(md), nil, err
	}
}

// ImageRef 一处图片引用的外置结果（fbmy4gi7eu-0 页码溯源 sidecar 的原料）：
// File=落盘文件名（哈希名）；Context=引用处在 md 里的邻近文本（去 markdown
// 语法后的纯文本窗口，供溯源匹配）；Offset=引用在 md 里的字符偏移。
type ImageRef struct {
	File    string
	Context string
	Offset  int
}

// SkippedImage ExternalizeDataImages 跳过未导出的内嵌图（fbmya7tohk-0）：WDP
// （Word 高清照片）/EMF（矢量图）等格式不受支持，此前整次 preserve_images 转换
// 直接失败；现在跳过该图继续导出正文与其余图片，按格式聚合计数供回执交代。
type SkippedImage struct {
	Kind  string
	Count int
}

// ExternalizeDataImages writes embedded image data URIs under assetDir and
// rewrites them to paths relative to markdownDir. 返回的 refs 按文档顺序给出
// 每处外置结果（fbmy4gi7eu-0：format_convert 用它落页码溯源 sidecar）。
// 不受支持格式的图片不报错：整段 ![…](…) 替换成注释标记后继续（fbmya7tohk-0）。
func ExternalizeDataImages(markdown, markdownDir, assetDir string) (string, int, []ImageRef, []SkippedImage, error) {
	refs := findImageTargets(markdown)
	if len(refs) == 0 {
		return markdown, 0, nil, nil, nil
	}
	hasData := false
	for _, ref := range refs {
		if strings.HasPrefix(strings.ToLower(ref.target), "data:image/") {
			hasData = true
			break
		}
	}
	if !hasData {
		return markdown, 0, nil, nil, nil
	}
	if err := os.MkdirAll(assetDir, 0o755); err != nil {
		return "", 0, nil, nil, fmt.Errorf("创建图片 sidecar 目录: %w", err)
	}
	out := markdown
	written := make(map[string]string)
	skipCount := make(map[string]int)
	count := 0
	var outRefs []ImageRef
	for i := len(refs) - 1; i >= 0; i-- {
		ref := refs[i]
		if !strings.HasPrefix(strings.ToLower(ref.target), "data:image/") {
			continue
		}
		raw, err := decodeBase64DataURI(ref.target)
		if err != nil {
			return "", 0, nil, nil, err
		}
		mime := detectedConvertedImageMime(raw)
		if mime == "" {
			kind := sniffUnsupportedImageKind(raw, ref.target)
			skipCount[kind]++
			out = out[:ref.fullStart] + skippedImageNote(kind) + out[ref.fullEnd:]
			continue
		}
		sum := sha256.Sum256(raw)
		hash := hex.EncodeToString(sum[:])
		rel := written[hash]
		if rel == "" {
			abs := filepath.Join(assetDir, hash+convertedImageExt(mime))
			if err := writeBytesAtomic(abs, raw); err != nil {
				return "", 0, nil, nil, fmt.Errorf("写入文档图片: %w", err)
			}
			rel, err = filepath.Rel(markdownDir, abs)
			if err != nil {
				return "", 0, nil, nil, fmt.Errorf("计算图片相对路径: %w", err)
			}
			rel = filepath.ToSlash(rel)
			written[hash] = rel
			count++
		}
		out = out[:ref.targetStart] + rel + out[ref.targetEnd:]
		outRefs = append(outRefs, ImageRef{
			File:    filepath.Base(rel),
			Context: mdContextText(out, ref.targetStart),
			Offset:  ref.targetStart,
		})
	}
	// outRefs 是倒序处理的，反转回文档顺序。
	for i, j := 0, len(outRefs)-1; i < j; i, j = i+1, j-1 {
		outRefs[i], outRefs[j] = outRefs[j], outRefs[i]
	}
	var skipped []SkippedImage
	for _, kind := range sortedStrings(skipCount) {
		skipped = append(skipped, SkippedImage{Kind: kind, Count: skipCount[kind]})
	}
	return out, count, outRefs, skipped, nil
}

// skippedImageNote 跳过图在产物里留下的位置标记（HTML 注释，渲染不可见，
// 但读源码与二次处理能看到这里原有图未导出）。
func skippedImageNote(kind string) string {
	return fmt.Sprintf("<!-- 文档图片未导出：格式 %s 不受支持（仅 PNG/JPEG/GIF/WebP） -->", kind)
}

// sniffUnsupportedImageKind 尽量认出不受支持图片的具体格式（回执要交代得清楚）：
// 先按魔数认 WDP（JPEG XR）/EMF/WMF，认不出退回 data URI 声明的 mime，再不行
// 如实报「未知格式」。
func sniffUnsupportedImageKind(raw []byte, dataURI string) string {
	// JPEG XR（HD Photo / .wdp）文件头：00 00 00 0C 'j' 'X' 'R' ' ' 0D 0A 87 0A
	if len(raw) >= 12 && bytes.Equal(raw[:12], []byte{0x00, 0x00, 0x00, 0x0C, 0x6A, 0x58, 0x52, 0x20, 0x0D, 0x0A, 0x87, 0x0A}) {
		return "WDP(JPEG XR)"
	}
	// EMF 头 offset 40 处签名 " EMF"（0x464D4520 小端）
	if len(raw) >= 44 && binary.LittleEndian.Uint32(raw[40:44]) == 0x464D4520 {
		return "EMF"
	}
	// WMF：placeable 头 D7 CD C6 9A 或标准头 01 00 09 00
	if len(raw) >= 4 && (bytes.Equal(raw[:4], []byte{0xD7, 0xCD, 0xC6, 0x9A}) || bytes.Equal(raw[:4], []byte{0x01, 0x00, 0x09, 0x00})) {
		return "WMF"
	}
	if i := strings.Index(dataURI, ";"); i > 5 {
		if dm := strings.ToLower(dataURI[5:i]); strings.HasPrefix(dm, "image/") {
			return dm
		}
	}
	return "未知格式"
}

// sortedStrings map 键定序（跳过汇总的输出顺序要确定，不随 map 遍历漂）。
func sortedStrings(m map[string]int) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}

// mdContextText 取 markdown 里 offset 处前后的纯文本窗口（剥图片语法与常见
// markdown 标记，压空白）——溯源清单的邻近文本摘要。
func mdContextText(markdown string, offset int) string {
	start := offset - 400
	if start < 0 {
		start = 0
	}
	end := offset + 400
	if end > len(markdown) {
		end = len(markdown)
	}
	window := markdown[start:end]
	window = strings.ReplaceAll(window, "\r\n", "\n")
	window = mdStripImageSyntax(window)
	window = strings.Join(strings.Fields(window), " ")
	if len([]rune(window)) > 200 {
		window = string([]rune(window)[:200])
	}
	return strings.TrimSpace(window)
}

// mdStripImageSyntax 剥 md 图片语法（![alt](target) 与 data URI），窗口里
// 不该再有图语法噪声。
func mdStripImageSyntax(s string) string {
	var b strings.Builder
	for offset := 0; offset < len(s); {
		start := strings.Index(s[offset:], "![")
		if start < 0 {
			b.WriteString(s[offset:])
			return b.String()
		}
		start += offset
		closeRel := strings.IndexByte(s[start:], ')')
		if closeRel < 0 {
			b.WriteString(s[offset:])
			return b.String()
		}
		b.WriteString(s[offset:start])
		offset = start + closeRel + 1
	}
	return b.String()
}

type imageTarget struct {
	// fullStart/fullEnd 是整段 ![alt](target) 的跨度（'!' 到闭合 ')' 之后）——
	// 跳过不支持的图时整段一起替换成注释标记（fbmya7tohk-0）。
	fullStart   int
	fullEnd     int
	targetStart int
	targetEnd   int
	target      string
}

func findImageTargets(markdown string) []imageTarget {
	var out []imageTarget
	for offset := 0; offset < len(markdown); {
		start := strings.Index(markdown[offset:], "![")
		if start < 0 {
			break
		}
		start += offset
		altEnd := strings.Index(markdown[start+2:], "](")
		if altEnd < 0 {
			break
		}
		altEnd += start + 2
		targetStart := altEnd + 2
		for targetStart < len(markdown) && (markdown[targetStart] == ' ' || markdown[targetStart] == '\t') {
			targetStart++
		}
		if targetStart >= len(markdown) {
			break
		}
		var (
			target       string
			replaceStart int
			targetEnd    int
			closeParen   int
		)
		if markdown[targetStart] == '<' {
			end := strings.IndexByte(markdown[targetStart+1:], '>')
			if end < 0 {
				break
			}
			end += targetStart + 1
			target = markdown[targetStart+1 : end]
			closeRel := strings.IndexByte(markdown[end+1:], ')')
			if closeRel < 0 {
				break
			}
			closeParen = end + 1 + closeRel
			replaceStart = targetStart + 1
			targetEnd = end
		} else {
			closeRel := strings.IndexByte(markdown[targetStart:], ')')
			if closeRel < 0 {
				break
			}
			closeParen = targetStart + closeRel
			target = markdown[targetStart:closeParen]
			if i := strings.IndexAny(target, " \t\r\n"); i >= 0 {
				target = target[:i]
			}
			replaceStart = targetStart
			targetEnd = targetStart + len(target)
		}
		out = append(out, imageTarget{fullStart: start, fullEnd: closeParen + 1, targetStart: replaceStart, targetEnd: targetEnd, target: target})
		offset = closeParen + 1
	}
	return out
}

func countImageDataURIs(markdown string) int {
	n := 0
	for _, ref := range findImageTargets(markdown) {
		if strings.HasPrefix(strings.ToLower(ref.target), "data:image/") {
			n++
		}
	}
	return n
}

func decodeBase64DataURI(value string) ([]byte, error) {
	comma := strings.IndexByte(value, ',')
	if comma < 0 || !strings.Contains(strings.ToLower(value[:comma]), ";base64") {
		return nil, fmt.Errorf("文档图片 data URI 无效")
	}
	encoded := value[comma+1:]
	encoded = strings.Map(func(r rune) rune {
		if r == '\r' || r == '\n' || r == ' ' || r == '\t' {
			return -1
		}
		return r
	}, encoded)
	if int64(base64.StdEncoding.DecodedLen(len(encoded))) > maxConvertedImageBytes {
		return nil, fmt.Errorf("文档图片超过 20 MB")
	}
	raw, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return nil, fmt.Errorf("文档图片 base64 解码失败")
	}
	if len(raw) == 0 || len(raw) > maxConvertedImageBytes {
		return nil, fmt.Errorf("文档图片大小异常")
	}
	return raw, nil
}

func detectedConvertedImageMime(raw []byte) string {
	head := raw
	if len(head) > 512 {
		head = head[:512]
	}
	mime := strings.ToLower(strings.Split(http.DetectContentType(head), ";")[0])
	if convertedImageExt(mime) == "" {
		return ""
	}
	return mime
}

func convertedImageExt(mime string) string {
	switch mime {
	case "image/png":
		return ".png"
	case "image/jpeg":
		return ".jpg"
	case "image/gif":
		return ".gif"
	case "image/webp":
		return ".webp"
	default:
		return ""
	}
}

func writeBytesAtomic(path string, raw []byte) error {
	if info, err := os.Stat(path); err == nil && info.Mode().IsRegular() && info.Size() == int64(len(raw)) {
		existing, readErr := os.ReadFile(path)
		if readErr == nil {
			want := sha256.Sum256(raw)
			got := sha256.Sum256(existing)
			if want == got {
				return nil
			}
		}
		_ = os.Remove(path)
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), ".docmd-image-*.tmp")
	if err != nil {
		return err
	}
	name := tmp.Name()
	ok := false
	defer func() {
		if !ok {
			_ = os.Remove(name)
		}
	}()
	if _, err := tmp.Write(raw); err != nil {
		_ = tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	if err := os.Rename(name, path); err != nil {
		if _, statErr := os.Stat(path); statErr == nil {
			_ = os.Remove(name)
			ok = true
			return nil
		}
		return err
	}
	ok = true
	return nil
}

func hasOfficeMedia(path string) bool {
	r, err := zip.OpenReader(path)
	if err != nil {
		return false
	}
	defer func() { _ = r.Close() }()
	for _, f := range r.File {
		if strings.HasPrefix(f.Name, "word/media/") || strings.HasPrefix(f.Name, "ppt/media/") {
			return true
		}
	}
	return false
}

// MatchPageByContext 页码溯源匹配（fbmy4gi7eu-0）：拿图片引用的邻近文本，在源
// PDF 的逐页文字层里找最佳匹配页（0 起算）。best-effort——WPS pdf2word 与
// pdftotext 两套提取器的文本有空格/换行差异，逐页归一空白后用「最长公共上下文
// 片段」判；匹配不上如实返回 false，页码留空由人工确认，不编页码。
func MatchPageByContext(pages []string, context string) (int, bool) {
	fragments := contextFragments(context)
	if len(fragments) == 0 {
		return 0, false
	}
	norm := make([]string, len(pages))
	for i, p := range pages {
		norm[i] = normalizePageText(p)
	}
	best, bestScore := 0, 0
	for i, pn := range norm {
		score := 0
		for _, f := range fragments {
			if strings.Contains(pn, f) {
				score += len([]rune(f))
			}
		}
		if score > bestScore {
			best, bestScore = i, score
		}
	}
	if bestScore < minMatchScore {
		return 0, false
	}
	return best, true
}

// contextFragments 从邻近文本抽判别片段：≥8 字的非空白连续串，取最长的前 3 条
//（短碎片太常见，什么都匹配得上就失去判别力）。
func contextFragments(context string) []string {
	fields := strings.Fields(context)
	var cands []string
	for _, f := range fields {
		f = strings.Trim(f, "。、》；：“”‘’（）[]【】|/-—+.0123456789")
		rn := []rune(f)
		if len(rn) >= 8 {
			cands = append(cands, f)
		}
	}
	sort.Slice(cands, func(i, j int) bool { return len([]rune(cands[i])) > len([]rune(cands[j])) })
	if len(cands) > 3 {
		cands = cands[:3]
	}
	return cands
}

func normalizePageText(s string) string {
	return strings.Join(strings.Fields(s), "")
}

const minMatchScore = 24 // ≥3 片段×8 字
