package sidebarhost

import (
	"bytes"
	"encoding/binary"
	"fmt"
	"strings"
	"unicode/utf16"
	"unicode/utf8"

	"golang.org/x/text/encoding/simplifiedchinese"
	"golang.org/x/text/transform"
)

// 文本编码探测与回写（上游 text-encoding.ts 的移植）。编辑器传的是 JavaScript
// 字符串，而 Windows 上的脚本/配置仍常存成 ANSI 代码页（CP936/GBK）或 UTF-16：
// 读之前探测，保存前对磁盘上的文件再探一次，编辑永远不会把既有文件悄悄转成
// UTF-8，也不会把 CRLF 改成 LF。

const (
	encUTF8       = "utf8"
	encUTF8BOM    = "utf8-bom"
	encUTF16LE    = "utf16le"
	encUTF16LEBOM = "utf16le-bom"
	encUTF16BE    = "utf16be"
	encUTF16BEBOM = "utf16be-bom"
	encUTF32LEBOM = "utf32le-bom"
	encUTF32BEBOM = "utf32be-bom"
	encGBK        = "gbk"
	encGB18030    = "gb18030"
)

var (
	utf8BOM    = []byte{0xef, 0xbb, 0xbf}
	utf16LEBOM = []byte{0xff, 0xfe}
	utf16BEBOM = []byte{0xfe, 0xff}
	utf32LEBOM = []byte{0xff, 0xfe, 0x00, 0x00}
	utf32BEBOM = []byte{0x00, 0x00, 0xfe, 0xff}
	// U+FFFD 在 GB18030 里自己的合法四字节拼法。
	fffdGB18030 = []byte{0x84, 0x31, 0xa4, 0x37}
)

type decodedText struct {
	content  string
	encoding string
}

func decodeUTF16(b []byte, littleEndian bool) string {
	units := make([]uint16, (len(b)-len(b)%2)/2)
	for i := range units {
		if littleEndian {
			units[i] = uint16(b[2*i]) | uint16(b[2*i+1])<<8
		} else {
			units[i] = uint16(b[2*i])<<8 | uint16(b[2*i+1])
		}
	}
	return string(utf16.Decode(units))
}

func encodeUTF16(text string, littleEndian bool) []byte {
	units := utf16.Encode([]rune(text))
	out := make([]byte, len(units)*2)
	for i, unit := range units {
		if littleEndian {
			binary.LittleEndian.PutUint16(out[2*i:], unit)
		} else {
			binary.BigEndian.PutUint16(out[2*i:], unit)
		}
	}
	return out
}

func decodeUTF32(b []byte, littleEndian bool) string {
	var sb strings.Builder
	for offset := 0; offset+4 <= len(b); offset += 4 {
		var value uint32
		if littleEndian {
			value = binary.LittleEndian.Uint32(b[offset:])
		} else {
			value = binary.BigEndian.Uint32(b[offset:])
		}
		switch {
		case value > 0x10ffff, value >= 0xd800 && value <= 0xdfff:
			sb.WriteRune(utf8.RuneError)
		default:
			sb.WriteRune(rune(value))
		}
	}
	return sb.String()
}

func encodeUTF32(text string, littleEndian bool) []byte {
	out := make([]byte, 4*utf8.RuneCountInString(text))
	i := 0
	for _, r := range text {
		if littleEndian {
			binary.LittleEndian.PutUint32(out[i:], uint32(r))
		} else {
			binary.BigEndian.PutUint32(out[i:], uint32(r))
		}
		i += 4
	}
	return out
}

// isUTF16TextUnit 判一个 16 位码元像不像文本：制表/换行/回车、可打印 ASCII、
// U+00A0 以上（字母、CJK、全角标点）且不在代理区与 U+FFFE/FFFF 尾部。其余
// C0 控制符、DEL 与整个 C1 块不会出现在文本里，而一段 16 位数值流恰恰大量落在那里。
func isUTF16TextUnit(unit uint16) bool {
	if unit == 0x09 || unit == 0x0a || unit == 0x0d {
		return true
	}
	if unit >= 0x20 && unit <= 0x7e {
		return true
	}
	if unit >= 0xa0 && unit <= 0xd7ff {
		return true
	}
	return unit >= 0xe000 && unit <= 0xfffd
}

// looksLikeUTF16Text 判采样在给定字节序下像不像文本：至少九成码元是文本码元。
func looksLikeUTF16Text(b []byte, pairs int, littleEndian bool) bool {
	if pairs == 0 {
		return false
	}
	text := 0
	for index := 0; index < pairs; index++ {
		var unit uint16
		if littleEndian {
			unit = uint16(b[2*index]) | uint16(b[2*index+1])<<8
		} else {
			unit = uint16(b[2*index])<<8 | uint16(b[2*index+1])
		}
		if isUTF16TextUnit(unit) {
			text++
		}
	}
	return text*10 >= pairs*9
}

// bomlessUTF16 从脚本/配置典型的 NUL 字节车道上认出无 BOM 的 UTF-16。
//
// 光有车道不够：一段原始的 16 位小端流（采样表、音频缓冲）让每个小于 256 的值
// 高字节都是 0，车道完全吻合，而它的码元落在 C0/C1 控制块里——候选还必须读起来
// 像文本，否则一个二进制文件会被当可编辑缓冲打开，保存时被改写成 UTF-16。
func bomlessUTF16(b []byte) (string, bool) {
	if len(b) < 4 {
		return "", false
	}
	pairs := min(len(b)/2, 1024)
	evenZeros, oddZeros := 0, 0
	for i := 0; i < pairs; i++ {
		if b[2*i] == 0 {
			evenZeros++
		}
		if b[2*i+1] == 0 {
			oddZeros++
		}
	}
	minimumZeros := max(2, pairs/5)
	if oddZeros >= minimumZeros && oddZeros >= evenZeros*4 && looksLikeUTF16Text(b, pairs, true) {
		return encUTF16LE, true
	}
	if evenZeros >= minimumZeros && evenZeros >= oddZeros*4 && looksLikeUTF16Text(b, pairs, false) {
		return encUTF16BE, true
	}
	return "", false
}

// hasGB18030FourByteSequence 报告缓冲里有没有 GBK 子集之外的 GB18030 四字节序列。
func hasGB18030FourByteSequence(b []byte) bool {
	for i := 0; i+3 < len(b); i++ {
		if b[i] >= 0x81 && b[i] <= 0xfe && b[i+1] >= 0x30 && b[i+1] <= 0x39 &&
			b[i+2] >= 0x81 && b[i+2] <= 0xfe && b[i+3] >= 0x30 && b[i+3] <= 0x39 {
			return true
		}
	}
	return false
}

// hasIncompleteUTF8Tail 报告一次有界读是不是只因为把一个多字节字符切成了两半
// 而判不了 UTF-8：最长序列四字节，至多缺三个尾巴字节。
func hasIncompleteUTF8Tail(b []byte) bool {
	for start := max(0, len(b)-3); start < len(b); start++ {
		lead := b[start]
		size := 0
		switch {
		case lead >= 0xf0 && lead <= 0xf4:
			size = 4
		case lead >= 0xe0 && lead <= 0xef:
			size = 3
		case lead >= 0xc2 && lead <= 0xdf:
			size = 2
		}
		// 整个落在缓冲里的序列不是被切的尾巴：它被拒是编码的真实证据。
		if size == 0 || start+size <= len(b) {
			continue
		}
		incomplete := true
		for i := start + 1; i < len(b); i++ {
			if b[i] < 0x80 || b[i] > 0xbf {
				incomplete = false
				break
			}
		}
		if incomplete && utf8.Valid(b[:start]) {
			return true
		}
	}
	return false
}

// decodeLegacyFatal 按 WHATWG 的 GB18030 解码器严格解码（gbk 标签就是同一个
// 解码器）；任何无效序列回 false。x/text 的解码器不报错而是吐 U+FFFD，所以
// 严格性靠「输出里有没有替换号」来判。
func decodeLegacyFatal(b []byte) (string, bool) {
	out, _, err := transform.Bytes(simplifiedchinese.GB18030.NewDecoder(), b)
	if err != nil {
		return "", false
	}
	text := string(out)
	replacements := strings.Count(text, string(utf8.RuneError))
	if replacements == 0 {
		return text, true
	}
	// 只有当每个替换号都对应一个合法的 U+FFFD 四字节序列时才算有效。
	return text, replacements == bytes.Count(b, fffdGB18030)
}

// lossyUTF8 把无效字节换成替换号（Node 的 Buffer.toString('utf8') 同款宽松解码）。
func lossyUTF8(b []byte) string {
	return strings.ToValidUTF8(string(b), string(utf8.RuneError))
}

// decodeTextBytes 对应上游同名函数：解一段文本缓冲；含 NUL 且不是 UTF-16/32
// 的回 false（二进制）。truncated 说明缓冲是更大文件的前缀，读上限切在字符
// 中间不改变判出的编码。
func decodeTextBytes(b []byte, truncated bool) (decodedText, bool) {
	switch {
	case bytes.HasPrefix(b, utf32LEBOM):
		return decodedText{decodeUTF32(b[4:], true), encUTF32LEBOM}, true
	case bytes.HasPrefix(b, utf32BEBOM):
		return decodedText{decodeUTF32(b[4:], false), encUTF32BEBOM}, true
	case bytes.HasPrefix(b, utf8BOM):
		return decodedText{lossyUTF8(b[3:]), encUTF8BOM}, true
	case bytes.HasPrefix(b, utf16LEBOM):
		return decodedText{decodeUTF16(b[2:], true), encUTF16LEBOM}, true
	case bytes.HasPrefix(b, utf16BEBOM):
		return decodedText{decodeUTF16(b[2:], false), encUTF16BEBOM}, true
	}
	if encoding, ok := bomlessUTF16(b); ok {
		return decodedText{decodeUTF16(b, encoding == encUTF16LE), encoding}, true
	}
	if bytes.IndexByte(b, 0) >= 0 {
		return decodedText{}, false
	}
	if utf8.Valid(b) {
		return decodedText{string(b), encUTF8}, true
	}
	if truncated && hasIncompleteUTF8Tail(b) {
		return decodedText{lossyUTF8(b), encUTF8}, true
	}
	if text, ok := decodeLegacyFatal(b); ok {
		// WHATWG 把 GBK 定义为 GB18030 解码器，所以一次成功的 GBK 解码分不出
		// 普通的 CP936 数据与 GB18030 的子集：带四字节序列才标 gb18030。
		if hasGB18030FourByteSequence(b) {
			return decodedText{text, encGB18030}, true
		}
		return decodedText{text, encGBK}, true
	}
	return decodedText{lossyUTF8(b), encUTF8}, true
}

// decodeTextAs 在已知编码下解一段窗口，不再嗅探（分页读后续页用这个，否则一个
// 恰好纯 ASCII 的窗口会被当成 UTF-8、同一份 GBK 文档的下一页又当成 GBK）。
func decodeTextAs(b []byte, encoding string) string {
	switch encoding {
	case encUTF8, encUTF8BOM:
		if utf8.Valid(b) {
			return string(b)
		}
		return lossyUTF8(b)
	case encUTF16LE, encUTF16LEBOM:
		return decodeUTF16(b, true)
	case encUTF16BE, encUTF16BEBOM:
		return decodeUTF16(b, false)
	case encUTF32LEBOM:
		return decodeUTF32(b, true)
	case encUTF32BEBOM:
		return decodeUTF32(b, false)
	case encGBK, encGB18030:
		out, _, err := transform.Bytes(simplifiedchinese.GB18030.NewDecoder(), b)
		if err != nil {
			return lossyUTF8(b)
		}
		return string(out)
	}
	return lossyUTF8(b)
}

// encodeText 按给定编码把文档编回字节；字符在该编码里表示不了时回错误。
func encodeText(text, encoding string) ([]byte, error) {
	switch encoding {
	case encUTF8:
		return []byte(text), nil
	case encUTF8BOM:
		return append(append([]byte{}, utf8BOM...), text...), nil
	case encUTF16LE:
		return encodeUTF16(text, true), nil
	case encUTF16LEBOM:
		return append(append([]byte{}, utf16LEBOM...), encodeUTF16(text, true)...), nil
	case encUTF16BE:
		return encodeUTF16(text, false), nil
	case encUTF16BEBOM:
		return append(append([]byte{}, utf16BEBOM...), encodeUTF16(text, false)...), nil
	case encUTF32LEBOM:
		return append(append([]byte{}, utf32LEBOM...), encodeUTF32(text, true)...), nil
	case encUTF32BEBOM:
		return append(append([]byte{}, utf32BEBOM...), encodeUTF32(text, false)...), nil
	case encGBK:
		return encodeLegacy(text, simplifiedchinese.GBK.NewEncoder(), encoding)
	case encGB18030:
		return encodeLegacy(text, simplifiedchinese.GB18030.NewEncoder(), encoding)
	}
	return nil, fmt.Errorf("unknown text encoding %q", encoding)
}

func encodeLegacy(text string, encoder transform.Transformer, encoding string) ([]byte, error) {
	out, _, err := transform.Bytes(encoder, []byte(text))
	if err != nil {
		return nil, fmt.Errorf("text contains a character not representable in %s", encoding)
	}
	return out, nil
}

// unitWidth 是一种编码一个字符的固定宽度（字节导向的编码都是 1）。
func unitWidth(encoding string) int {
	switch encoding {
	case encUTF16LE, encUTF16LEBOM, encUTF16BE, encUTF16BEBOM:
		return 2
	case encUTF32LEBOM, encUTF32BEBOM:
		return 4
	}
	return 1
}

// isWideEncoding 报告编码是否 UTF-16/32：宽编码是整个文件的属性，不能被一个
// 恰好不含 NUL 的窗口重新裁定。
func isWideEncoding(encoding string) bool {
	return unitWidth(encoding) != 1
}

func unitLittleEndian(encoding string) bool {
	return encoding == encUTF16LE || encoding == encUTF16LEBOM || encoding == encUTF32LEBOM
}

// lastLineBreakEnd 是 bytes 里最后一个完整换行之后的字节偏移，没有换行回 -1。
// 按编码自己的字符宽度判：UTF-16LE 里 U+0A41 的低字节也是 0x0A，朴素的字节
// 搜索会把字符切成两半。
func lastLineBreakEnd(b []byte, encoding string) int {
	width := unitWidth(encoding)
	littleEndian := unitLittleEndian(encoding)
	for index := len(b) - 1; index >= 0; index-- {
		if b[index] != 0x0a {
			continue
		}
		if width == 1 {
			return index + 1
		}
		within := index % width
		if !littleEndian {
			within = width - 1 - within
		}
		if within != 0 {
			continue
		}
		if littleEndian {
			return index + width
		}
		return index + 1
	}
	return -1
}

// detectEol 是开头 EOL_SNIFF_LIMIT 个字符里的多数票：只有 CRLF 对多于裸 LF 才判
// crlf；一行孤零零的结尾 CRLF 夹在许多 LF 行里读作 LF。
func detectEol(text string) string {
	sample := firstUnits(text, 4096)
	crlf := strings.Count(sample, "\r\n")
	lines := strings.Count(sample, "\n")
	if crlf > lines-crlf {
		return "crlf"
	}
	return "lf"
}

// restoreEol 把编辑器的 LF 文档还原成文件自己的风格。先归一 CRLF，所以既有的
// 对永远不会变成 \r\r\n。
func restoreEol(text, eol string) string {
	if eol != "crlf" {
		return text
	}
	return strings.ReplaceAll(strings.ReplaceAll(text, "\r\n", "\n"), "\n", "\r\n")
}

// firstUnits 取字符串按 UTF-16 码元计的前 n 个码元（与上游 text.slice 同尺）。
func firstUnits(text string, n int) string {
	units := 0
	for i, r := range text {
		width := 1
		if r > 0xffff {
			width = 2
		}
		if units+width > n {
			return text[:i]
		}
		units += width
	}
	return text
}

const (
	maxEditableBytes     = 5 << 20
	maxEditableLineChars = 20_000
	lineProbeUnits       = 64 << 10
	readHeadLimit        = 4096
	pageBytes            = 128 << 10
	writeBodyGuardBytes  = 8 << 20
	jsonBodyLimit        = 1 << 20
)

// hasOverlongLine 报告文档头部是否有一行达到 maxEditableLineChars：CodeMirror
// 按行虚拟化，一行几百 KB 会在一帧里解析、上色、排版，渲染器直接卡死。只看前
// lineProbeUnits 个码元（要防的文件长行都从零号字节开始）。
func hasOverlongLine(text string) bool {
	unitLen := func(s string) int {
		n := 0
		for _, r := range s {
			n++
			if r > 0xffff {
				n++
			}
		}
		return n
	}
	end := unitLen(text)
	if end > lineProbeUnits {
		end = lineProbeUnits
	}
	unitStart, byteStart := 0, 0
	for unitStart < end {
		index := strings.IndexByte(text[byteStart:], '\n')
		var line string
		if index < 0 {
			line = text[byteStart:]
		} else {
			line = text[byteStart : byteStart+index]
		}
		lineUnits := unitLen(line)
		if index < 0 || unitStart+lineUnits >= end {
			// 这一行量到窗口尾（或文本尾）为止。
			if min(unitStart+lineUnits, end)-unitStart >= maxEditableLineChars {
				return true
			}
			return false
		}
		if lineUnits >= maxEditableLineChars {
			return true
		}
		unitStart += lineUnits + 1
		byteStart += index + 1
	}
	return false
}
