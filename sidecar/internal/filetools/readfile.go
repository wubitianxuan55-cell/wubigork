// readfile.go — read_file（行分页 / 负 offset 尾窗 / Markdown section 锚定 /
// byte_window 字节窗口 / 编码探测 / 长行降级 / 二进制引导）。
//
// V4 源：internal/gaea/tool/builtin/readfile.go（707 行）。逐字移植；缝：
//   - builtin 注册壳不迁（RegisterBuiltin init / ReadTarget / Compact*）；相对
//     路径锚构造器传入的 workDir（resolveIn 语义保留）；
//   - V4 的 MarkdownConverter 注册表 + 运行时配置注入（boot 从 gaea.toml 注入
//     kind）在旁车无第二后端与注入点，收敛为直调 markitdown CLI（能力与两级
//     回退 markitdown → python -m markitdown 逐字保留，见文件尾）；
//   - proc.CommandEnv 改用旁车同名包（gaea-sidecar/internal/proc，确定性环境
//     同口径）；hideBashWindow 由本包平台件提供；
//   - 凭据/会话件围栏由同包 fences.go 提供（文案缝见该文件头）。

package filetools

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"golang.org/x/text/transform"

	"gaea-sidecar/internal/proc"
)

// ReadFileTool reads a text file. workDir, when non-empty, is the directory a
// relative path is resolved against (see resolveIn).
type ReadFileTool struct{ workDir string }

// NewReadFileTool 构造（workDir=相对路径锚；空串按进程 cwd 解析）。
func NewReadFileTool(workDir string) *ReadFileTool { return &ReadFileTool{workDir: workDir} }

const (
	readFileDefaultLimit    = 2000      // lines returned when limit is unset
	readFileBinaryPeek      = 8 * 1024  // bytes scanned for a NUL to flag binary
	readFileDetectSample    = 256 << 10 // bytes sampled for encoding detection
	readFileSectionMaxBytes = 64 << 20  // section 模式整载上限（防巨文件整读）
	readFileOutCap          = 96 << 10  // 单次输出上限（行分页三条路径共用）
)

// reMDHeading Markdown 标题行（ATX 形态 `#..###### 标题文本`）。
var reMDHeading = regexp.MustCompile(`^(#{1,6})[ \t]+(.+?)[ \t]*$`)

// mdSectionSpan 一个节窗口：lines[start:end)（0-based，含命中标题行，end 为
// 下一个同级或更高级标题行或文件尾）。level 为命中标题的 # 数。
type mdSectionSpan struct {
	start int
	end   int
	level int
	title string
}

// findMDSection 按选择子找首个命中标题（对标题文本大小写不敏感子串匹配，
// 支持编号 "3.2" 或文本 "风险评估"），返回其节窗口。
func findMDSection(lines []string, sel string) (mdSectionSpan, bool) {
	low := strings.ToLower(strings.TrimSpace(sel))
	if low == "" {
		return mdSectionSpan{}, false
	}
	for i, ln := range lines {
		m := reMDHeading.FindStringSubmatch(ln)
		if m == nil {
			continue
		}
		if strings.Contains(strings.ToLower(m[2]), low) {
			lvl := len(m[1])
			end := len(lines)
			for j := i + 1; j < len(lines); j++ {
				if m2 := reMDHeading.FindStringSubmatch(lines[j]); m2 != nil && len(m2[1]) <= lvl {
					end = j
					break
				}
			}
			return mdSectionSpan{start: i, end: end, level: lvl, title: m[2]}, true
		}
	}
	return mdSectionSpan{}, false
}

// noSectionMatchError 未命中时的错误：回显全文标题清单（行号+级别+文本，
// 最多 80 行）——一次调用即拿到文档大纲，选节不再盲猜。
func noSectionMatchError(path, sel string, lines []string) error {
	var b strings.Builder
	fmt.Fprintf(&b, "section %q 未命中 %s 的任何标题。标题清单（行号 级别 文本）：", sel, path)
	n := 0
	for i, ln := range lines {
		m := reMDHeading.FindStringSubmatch(ln)
		if m == nil {
			continue
		}
		if n >= 80 {
			fmt.Fprintf(&b, "\n  …（标题超 80 个，余略）")
			break
		}
		fmt.Fprintf(&b, "\n  %6d  %s  %s", i+1, m[1], m[2])
		n++
	}
	if n == 0 {
		b.WriteString("\n  （全文无 Markdown 标题——非结构化文档请用 offset/limit 翻页）")
	}
	return fmt.Errorf("%s", b.String())
}

func (ReadFileTool) Name() string { return "read_file" }

// 字节窗口（byte_offset / max_bytes）的缺省长度、上限与文件体量上限。上限压在
// V4 输出层 read_file 的 32KiB 压缩线之内——窗口若超线会被再截一次头部，白读。
const (
	readFileByteWindowDefault = 16 * 1024
	readFileByteWindowMax     = 24 * 1024
	readFileByteWindowMaxFile = 64 << 20
)

// readFileByteWindow 按字节窗口读取解码后的文本（offset 从文本头起算，非原始
// 文件字节）：窗口两端对齐到 rune 边界，末尾给出续读游标。
func readFileByteWindow(path string, src io.Reader, offset, max int) (string, error) {
	if max <= 0 {
		max = readFileByteWindowDefault
	}
	// 越界钳制提示（同 limit 口径）：max_bytes 超上限此前静默钳到 24576。
	clampNote := ""
	if max > readFileByteWindowMax {
		clampNote = fmt.Sprintf("\n⚠ 参数已钳制：max_bytes %d→%d\n", max, readFileByteWindowMax)
		max = readFileByteWindowMax
	}
	if info, err := os.Stat(path); err == nil && info.Size() > readFileByteWindowMaxFile {
		return "", fmt.Errorf("byte_offset / max_bytes 只支持 ≤%d MB 的文件（%s 为 %d MB）", readFileByteWindowMaxFile>>20, path, info.Size()>>20)
	}
	all, err := io.ReadAll(src)
	if err != nil {
		return "", fmt.Errorf("read %s: %w", path, err)
	}
	total := len(all)
	if offset >= total {
		return appendClampNote(fmt.Sprintf("(byte_offset %d is past EOF — file has %d bytes)", offset, total), clampNote), nil
	}
	start := offset
	for start < total && !utf8.RuneStart(all[start]) {
		start++ // 游标落在多字节字符中间：进到下一个字符起点
	}
	if start >= total {
		return appendClampNote(fmt.Sprintf("(byte_offset %d is past EOF — file has %d bytes)", offset, total), clampNote), nil
	}
	end := start + max
	if end >= total {
		end = total
	} else {
		for end > start && !utf8.RuneStart(all[end]) {
			end-- // 窗口末尾退到字符边界，不切半个字
		}
	}
	var b strings.Builder
	b.Write(all[start:end])
	if end < total {
		fmt.Fprintf(&b, "\n[bytes %d..%d of %d; pass byte_offset=%d to continue (max_bytes up to %d)]\n", start, end, total, end, readFileByteWindowMax)
	} else {
		fmt.Fprintf(&b, "\n[bytes %d..%d of %d — EOF]\n", start, end, total)
	}
	if rev, rerr := RevisionSHA256(path); rerr == nil {
		fmt.Fprintf(&b, "[revision sha256:%s]\n", rev)
	}
	return appendClampNote(b.String(), clampNote), nil
}

func (ReadFileTool) Description() string {
	return "Read a text file with optional line offset/limit. By default each line is prefixed with its absolute 1-based line number (e.g. `   42→...`). Use a non-negative offset for forward pagination, or a negative offset to start from the end (`offset=-30` returns lines from 30 lines before EOF); `limit` still caps returned lines. Set line_numbers=false for raw text. For Markdown files, pass `section` (heading number or text, e.g. \"3.2\" or \"风险评估\") to return that whole section structurally — no sampling, exact numbers — instead of paging; offset (non-negative) then pages within the section. When no heading matches, the error lists all headings with line numbers so one call reveals the document outline."
}

func (ReadFileTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "path":{"type":"string","description":"File path"},
  "offset":{"type":"integer","description":"0-based forward line offset (default 0). Negative values start that many lines before EOF, e.g. -30 reads the final 30-line window (magnitude ≤ 10000)."},
  "limit":{"type":"integer","description":"Maximum lines to return (default 2000, max 10000; ≤0 = default). Single output is capped at 96KB — the trailer gives the offset to continue."},
  "line_numbers":{"type":"boolean","description":"Prefix each line with its 1-based line number (default true). Set false for raw text."},
  "section":{"type":"string","description":"Markdown heading selector: substring (case-insensitive) matched against heading text, e.g. \"3.2\" or \"风险评估\". Returns the whole section (heading line through just before the next same-or-higher level heading) with exact line numbers — for precise number-checking reads of long documents. Non-negative offset pages within the section. Non-Markdown or oversized files fall back with a clear error."},
  "byte_offset":{"type":"integer","description":"Byte-window start (0-based, in decoded text). Use with max_bytes to page through a very long single line (e.g. one-line JSON) — strict byte paging, no sampling. Exclusive with offset/section."},
  "max_bytes":{"type":"integer","description":"Byte-window length (default 16384, max 24576)."}
},
"required":["path"]
}`)
}

func (ReadFileTool) ReadOnly() bool { return true }

func (r ReadFileTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Path        string `json:"path"`
		Offset      int    `json:"offset,omitempty"`
		Limit       int    `json:"limit,omitempty"`
		LineNumbers *bool  `json:"line_numbers,omitempty"`
		Section     string `json:"section,omitempty"`
		ByteOffset  int    `json:"byte_offset,omitempty"`
		MaxBytes    int    `json:"max_bytes,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("read_file 参数解析失败: %w", err)
	}
	if p.Path == "" {
		return "", fmt.Errorf("path is required")
	}
	resolved, err := resolvePath(r.workDir, p.Path)
	if err != nil {
		return "", err
	}
	p.Path = resolved
	byteMode := p.ByteOffset != 0 || p.MaxBytes > 0
	if byteMode && (p.Section != "" || p.Offset != 0) {
		return "", fmt.Errorf("byte_offset / max_bytes（字节窗口）与 offset / section（行分页）互斥：单行超长内容用字节窗口，多行文件用行分页")
	}
	if byteMode && p.ByteOffset < 0 {
		return "", fmt.Errorf("byte_offset 不能为负（字节窗口从文件头起算）")
	}
	// 越界钳制提示（2026-12-27 工具自测反馈）：limit 超上限此前静默钳到 10000，
	// 回执看不出实际生效值——钳制时明示 from→to。≤0 走缺省不算钳制、不提示；
	// 字节窗口模式 limit 不消费，也不提示。
	limitClampNote := ""
	const readFileMaxLimit = 10000
	if p.Limit <= 0 {
		p.Limit = readFileDefaultLimit
	} else if p.Limit > readFileMaxLimit {
		limitClampNote = fmt.Sprintf("\n⚠ 参数已钳制：limit %d→%d\n", p.Limit, readFileMaxLimit)
		p.Limit = readFileMaxLimit
	}
	// V10.5: line_numbers defaults to true (backward-compatible)
	showLineNumbers := true
	if p.LineNumbers != nil {
		showLineNumbers = *p.LineNumbers
	}

	// A directory can be os.Open'd but not read as text — catch it up front with
	// an actionable message (and avoid the doubled "read X: read X:" the scanner's
	// error would otherwise produce) so the model switches to the ls tool.
	if info, err := os.Stat(p.Path); err == nil && info.IsDir() {
		return "", fmt.Errorf("%s is a directory, not a file — use the list_files tool to list it, or read a specific file inside it", p.Path)
	}

	// B1 凭据围栏（dsh-ops 蒸馏）：凭据形态路径结构化拒绝（错误即值+自愈指引）。
	if rule, hit := credentialFenceRule(p.Path); hit {
		return "", credentialDenied("read_file", p.Path, rule)
	}

	// 会话件围栏（2026-11-16 实弹）：.gaea/sessions/ 子树结构化拒绝——
	// 历史会话走结构化检索，生啃原始 jsonl 必撞输出预算。
	if SessionDirFenceRule(p.Path) {
		return "", SessionDirDenied("read_file", p.Path)
	}

	f, err := os.Open(p.Path)
	if err != nil {
		return "", fmt.Errorf("read %s: %w", p.Path, err)
	}
	defer func() { _ = f.Close() }()

	peek := make([]byte, readFileBinaryPeek)
	pn, perr := io.ReadFull(f, peek)
	peek = peek[:pn]
	peekEOF := perr != nil // whole file fit in the peek (EOF / ErrUnexpectedEOF)

	var src io.Reader

	// BOM check first: UTF-16 files contain 0x00 for every ASCII character, so a
	// naive NUL check would misidentify them as binary.
	if k := DetectQuick(peek); k != UTF8 {
		// UTF-16 is not self-synchronising — buffer it fully.
		rest, rerr := io.ReadAll(f)
		if rerr != nil {
			return "", fmt.Errorf("read %s: %w", p.Path, rerr)
		}
		src = bytes.NewReader(Decode(append(peek, rest...), DetectQuick(append(peek, rest...))))
	} else if k, ok := DetectUTF16NoBOM(peek); ok {
		// BOM-less UTF-16 (Windows source files) — recognise by NUL pattern.
		rest, rerr := io.ReadAll(f)
		if rerr != nil {
			return "", fmt.Errorf("read %s: %w", p.Path, rerr)
		}
		src = bytes.NewReader(Decode(append(peek, rest...), k))
	} else {
		// V5.9: 二进制文件 → 尝试用 markitdown 转为 Markdown
		if bytes.IndexByte(peek, 0) >= 0 {
			// 图片不在 markitdown 白名单里，直接给分工引导：
			// 提文字用 ocr（本地 ocr 链），看懂图用 vision。
			if isImageExt(p.Path) {
				return "", fmt.Errorf(
					"image file %s; call the \"ocr\" tool to extract its text (tables, receipts, scanned pages), or the \"vision\" tool to understand the picture",
					p.Path,
				)
			}
			if markdown, ok := tryMarkItDownFn(ctx, p.Path); ok {
				return markdown, nil
			}
			// 扫描件 PDF（无文本层）：markitdown 转不出文本。不在此真跑 OCR
			//（分钟级与快速读工具形态不符）——指给 format_convert（内置扫描件
			// OCR 兜底，可 pages 分段）；未装 markitdown 的文本 PDF 也顺带被引
			// 到正解入口。
			if strings.EqualFold(filepath.Ext(p.Path), ".pdf") {
				return "", fmt.Errorf(
					"binary file %s; text extraction failed — likely a scanned PDF (no text layer). Use the format_convert tool (auto-OCR for scanned PDFs, optional pages param)",
					p.Path,
				)
			}
			return "", fmt.Errorf(
				"binary file %s (NUL byte detected); install markitdown (pip install markitdown) to auto-convert PDF/Word/Excel/PPT to readable Markdown, or use `bash hexdump` for raw bytes",
				p.Path,
			)
		}

		// Read up to a bounded sample for encoding detection (GB18030/GBK).
		head := peek
		if !peekEOF {
			more := make([]byte, readFileDetectSample-len(peek))
			mn, _ := io.ReadFull(f, more)
			head = append(peek, more[:mn]...)
		}
		// 截断采样可能切在多字节 UTF-8 序列中间：utf8.Valid 对残尾判非，
		// Detect 级联随之误落 GB18030（宽松接受几乎任意字节）→ 整档按 GBK
		// 流式解码成系统性乱码（2026-11-20 实测：315KB 严格 UTF-8 中文文件
		// 256KB 边界切中汉字 → 「对象」变「瀵硅薄」，解码还「成功」——静默
		// 乱码比报错危险）。把采样尾回退到 rune 边界再判（只为判型，检测后的
		// 数据流始终从完整 head 起读，不受裁剪影响）。
		//
		// 2026-12-27 审计：旧回退只认「样本以续字节结尾」的形态；边界恰好落在
		// 汉字**首字节之后**时样本以悬空首字节结尾，旧循环不裁、utf8.Valid 仍
		// 判非、整档照样误落 GB18030（3 字节 ASCII 前缀 + 中文正文到 256KB 即
		// 复现，旧回归用前缀 "ab" 只钉住了续字节那一档）。改为直接按
		// utf8.Valid 判、至多回退 3 字节找边界：两种截断位置同一套逻辑。
		sample := head
		if !utf8.Valid(sample) {
			for i := 1; i <= utf8.UTFMax-1 && i < len(sample); i++ {
				if utf8.Valid(sample[:len(sample)-i]) {
					sample = sample[:len(sample)-i]
					break
				}
			}
		}
		enc, _ := Detect(sample)
		switch enc {
		case UTF8, LossyUTF8:
			// Plain UTF-8 — stream directly.
			src = io.MultiReader(bytes.NewReader(head), f)
		case GB18030:
			// GB18030/GBK — decode on the fly via streaming decoder.
			src = transform.NewReader(io.MultiReader(bytes.NewReader(head), f),
				Decoder(enc))
		default:
			// Other encodings — full decode via Decoder.
			src = io.MultiReader(bytes.NewReader(head), f)
			if dec := Decoder(enc); dec != nil {
				src = transform.NewReader(src, dec)
			}
		}
	}

	// 字节窗口模式（2026-11-27 AI 反馈 #5）：一行 26KB 的 JSON 之类单行超长内容，
	// 行分页无从下手，输出层的行采样对单行也不生效、只截头部。byte_offset /
	// max_bytes 按字节严格分页、不采样。
	if byteMode {
		return readFileByteWindow(p.Path, src, p.ByteOffset, p.MaxBytes)
	}

	// 1 MB per-line cap matches what other scanners in this package allow —
	// well above any reasonable source line.
	scanner := bufio.NewScanner(src)
	scanner.Buffer(make([]byte, 0, 64*1024), 1024*1024)

	// Check for cancellation before potentially long scan
	select {
	case <-ctx.Done():
		return "", ctx.Err()
	default:
	}

	var collected []string
	startLine := p.Offset + 1
	hasMore := false
	sectionMode := false
	longLineAt := 0 // 普通分页时读不动的超长行号（0=没遇到）
	if p.Section != "" {
		// section 模式（实测反馈③）：长文档混合采样对「精确核对数字」的任务
		// 危险（采样片段会被误读为连续原文），此前用户被迫 awk/sed 分段精读
		// 十余次。按标题结构整节返回，行号精确，一次到位。
		if p.Offset < 0 {
			return "", fmt.Errorf("section 不能与负 offset 组合（负 offset 是文件尾部窗口语义）；section 定位节首后用非负 offset 在节内翻页")
		}
		if info, err := os.Stat(p.Path); err == nil && info.Size() > readFileSectionMaxBytes {
			return "", fmt.Errorf("section 只支持 ≤%d MB 的文件（%s 为 %d MB），请改用 offset/limit 翻页", readFileSectionMaxBytes>>20, p.Path, info.Size()>>20)
		}
		var lines []string
		for scanner.Scan() {
			lines = append(lines, scanner.Text())
		}
		if err := scanner.Err(); err != nil {
			return "", readScanErr(p.Path, err)
		}
		span, ok := findMDSection(lines, p.Section)
		if !ok {
			return "", noSectionMatchError(p.Path, p.Section, lines)
		}
		sec := lines[span.start:span.end] // 含命中标题行
		if p.Offset >= len(sec) {
			return appendClampNote(fmt.Sprintf("(section %q has %d lines; offset %d is past its end)", p.Section, len(sec), p.Offset), limitClampNote), nil
		}
		win := sec[p.Offset:]
		if len(win) > p.Limit {
			win = win[:p.Limit]
			hasMore = true
		}
		collected = win
		startLine = span.start + p.Offset + 1
		sectionMode = true
	} else if p.Offset < 0 {
		tailLines := -p.Offset
		if tailLines > readFileMaxLimit {
			return "", fmt.Errorf("negative offset magnitude %d exceeds the supported %d-line tail window; use a smaller negative offset or page forward with a non-negative offset", tailLines, readFileMaxLimit)
		}
		ring := make([]string, tailLines)
		total := 0
		for scanner.Scan() {
			ring[total%tailLines] = scanner.Text()
			total++
		}
		if err := scanner.Err(); err != nil {
			return "", readScanErr(p.Path, err)
		}
		if total == 0 {
			return appendClampNote("(empty file)", limitClampNote), nil
		}
		start := total - tailLines
		if start < 0 {
			start = 0
		}
		n := total - start
		if n > p.Limit {
			n = p.Limit
		}
		collected = make([]string, 0, n)
		for i := 0; i < n; i++ {
			collected = append(collected, ring[(start+i)%tailLines])
		}
		startLine = start + 1
		hasMore = start+n < total
	} else {
		// Scan up to offset+limit+1 lines (the extra tells us whether another
		// line remains without draining large files).
		//
		// 2026-12-27 审计修 off-by-one：旧实现读满一页后 break，再额外 Scan 一次
		// 判续读——文件恰好只多 1 行时，那行已被上一次 Scan 读走却没收，这一次
		// Scan 直接 EOF，hasMore=false：第 offset+limit+1 行既不显示也没有续读
		// 提示（11 行文件 limit=10 实测丢第 11 行）。读到窗外那一行就是「还有」。
		upTo := p.Offset + p.Limit + 1
		lineNo := 0
		reachedUpTo := false
		for scanner.Scan() {
			lineNo++
			if lineNo > p.Offset && len(collected) < p.Limit {
				collected = append(collected, scanner.Text())
			}
			if lineNo >= upTo {
				reachedUpTo = true
				break
			}
		}
		scanErr := scanner.Err()
		if scanErr == nil {
			// 再探一行：窗没读满（EOF 收尾）时判有没有下一行；窗读满时这一探只为
			// 发现紧邻窗后的超长行（提示用），续读提示由 reachedUpTo 保证。
			hasMore = scanner.Scan()
			scanErr = scanner.Err()
		}
		if reachedUpTo {
			hasMore = true
		}
		if scanErr != nil {
			if !errors.Is(scanErr, bufio.ErrTooLong) {
				return "", readScanErr(p.Path, scanErr)
			}
			// 单行超 1MB（2026-11-28 黄甲反馈）：多半是转换产物里内嵌的 base64 图片。
			// 窗口里已经读到的行照常返回——此前窗口之后那一行超长也会让整次读取
			// 报错，模型对着这份文件一行都读不了（同一份素材 md 连撞 4 次）。
			if len(collected) == 0 {
				return "", readScanErr(p.Path, scanErr)
			}
			hasMore = true
			longLineAt = lineNo + 1
		}
		if lineNo == 0 && !hasMore {
			return appendClampNote("(empty file)", limitClampNote), nil
		}
		if len(collected) == 0 {
			return appendClampNote(fmt.Sprintf("(offset %d is past EOF — file has %d lines)", p.Offset, lineNo), limitClampNote), nil
		}
	}

	var b strings.Builder

	maxShown := startLine + len(collected) - 1
	w := len(fmt.Sprint(maxShown))
	lineCost := func(line string) int { return len(line) + 1 }
	if showLineNumbers {
		lineCost = func(line string) int { return w + 1 + len(line) + 1 }
	}
	// 单次输出上限（2026-12-27 审计）：V4 输出层有 32KiB 压缩线与行采样，旁车的
	// MCP 结果原样透传——2000 行 × 长行能把一条工具结果顶到几百 KB。超限截到
	// 行边界、给出准确的续读 offset；负 offset 尾窗保留**尾部**（最新的行）。
	keepFrom, keepTo := 0, len(collected)
	tailCut := false
	if len(collected) > 0 {
		fitsForward := func(from, to int) (int, bool) {
			used, cnt := 0, 0
			for i := from; i < to; i++ {
				c := lineCost(collected[i])
				if used+c > readFileOutCap {
					break
				}
				used += c
				cnt++
			}
			return cnt, cnt == to-from
		}
		tailMode := p.Section == "" && p.Offset < 0
		if cnt, ok := fitsForward(0, len(collected)); !ok {
			if tailMode {
				used := 0
				keepFrom = len(collected)
				for i := len(collected) - 1; i >= 0; i-- {
					c := lineCost(collected[i])
					if used+c > readFileOutCap && i < len(collected)-1 {
						break
					}
					used += c
					keepFrom = i
				}
				tailCut = keepFrom > 0
			} else {
				keepTo = cnt
			}
			if keepTo-keepFrom == 0 {
				keepTo = 1 // 单行就超限：留这一行，行内再截
			}
			hasMore = true
		}
	}
	kept := collected[keepFrom:keepTo]
	if showLineNumbers {
		// Right-align line numbers to the largest one we'll print, so the arrow
		// "→" column lines up.
		for i, line := range kept {
			if lineCost(line) > readFileOutCap {
				line = cutRuneBoundary(line, readFileOutCap-200) + " …[该行超长，已截断——用 byte_offset/max_bytes 字节窗口读]"
			}
			fmt.Fprintf(&b, "%*d→%s\n", w, startLine+keepFrom+i, line)
		}
	} else {
		// V10.5: raw text mode — no line numbers, useful for copying to edit_file
		for _, line := range kept {
			if lineCost(line) > readFileOutCap {
				line = cutRuneBoundary(line, readFileOutCap-200) + " …[该行超长，已截断——用 byte_offset/max_bytes 字节窗口读]"
			}
			b.WriteString(line)
			b.WriteByte('\n')
		}
	}

	if tailCut {
		fmt.Fprintf(&b, "\n[输出达 %dKB 上限，只显示第 %d–%d 行（保留了最新的行）；更早的行用 offset=%d limit=%d 读]\n",
			readFileOutCap>>10, startLine+keepFrom, startLine+keepTo-1, startLine-1, keepFrom)
	} else if hasMore {
		if sectionMode {
			// section 模式的 offset 是节内相对量，与普通模式的绝对行号提示
			// 语义不同，分开说以免误导翻页。
			fmt.Fprintf(&b, "\n[more lines in section %q; pass offset=%d (relative to section start) to continue]\n",
				p.Section, p.Offset+keepTo)
		} else {
			next := startLine - 1 + keepTo
			if keepTo < len(collected) {
				fmt.Fprintf(&b, "\n[输出达 %dKB 上限，显示到第 %d 行；pass offset=%d to continue]\n",
					readFileOutCap>>10, startLine+keepTo-1, next)
			} else {
				fmt.Fprintf(&b, "\n[more lines available; pass offset=%d to continue]\n", next)
			}
		}
	}
	if longLineAt > 0 {
		fmt.Fprintf(&b, "\n[第 %d 行单行超过 1MB 未读取（多半是内嵌的 base64 图片）；要看该行用 byte_offset/max_bytes 字节窗口，或重新 format_convert（默认已不带图片；需要图片用 preserve_images=true）]\n", longLineAt)
	}
	// 越界钳制提示（若有）恒在 revision 尾标之前：尾标是文件指纹、提示是本次
	// 调用的参数事实，两者互不吞行。
	if limitClampNote != "" {
		b.WriteString(limitClampNote)
	}
	// A3 revision 尾标（dsh-ops 蒸馏）：模型经此取 expected_revision 做 CAS 写。
	// marker 恒最后追加（hasMore 提示行之前的内容在两种截断形态下都可存活）；
	// 取不到哈希（竞态删除）静默省略——模型不传 expected_revision 即旧行为。
	if rev, rerr := RevisionSHA256(p.Path); rerr == nil {
		fmt.Fprintf(&b, "\n[revision sha256:%s]\n", rev)
	}
	return b.String(), nil
}

// readScanErr 行读取错误换成能照着做的指引。单行超过 1MB 上限（实测是转换产物里
// 内嵌的 base64 图片，2026-11-28 黄甲反馈：同一份素材 md 连撞 4 次）此前只回一句
// token too long，模型只能自己写脚本剥图。
func readScanErr(path string, err error) error {
	if errors.Is(err, bufio.ErrTooLong) {
		return fmt.Errorf("read %s: 有单行超过 1MB 读取上限（多半是内嵌的 base64 图片）——按字节窗口读（byte_offset + max_bytes），或重新 format_convert（默认已不带图片；需要图片用 preserve_images=true）: %w", path, err)
	}
	return fmt.Errorf("read %s: %w", path, err)
}

// cutRuneBoundary 按字节上限截断并回退到 UTF-8 rune 边界（输出上限里的单行超长
// 截断用）。
func cutRuneBoundary(s string, max int) string {
	if len(s) <= max {
		return s
	}
	cut := max
	for cut > 0 && !utf8.RuneStart(s[cut]) {
		cut--
	}
	return s[:cut]
}

// appendClampNote 把越界钳制提示行贴到回执尾（note 为空原样返回）——钳制不
// 静默（2026-12-27 工具自测反馈：limit=10001 静默按 10000 返回，回执看不出）。
func appendClampNote(out, note string) string {
	if note == "" {
		return out
	}
	return out + note
}

// ── markitdown 集成（V5.9）────────────────────────────────────────────
//
// V4 的 MarkdownConverter 注册表 + 运行时配置注入（MarkdownConverterKindCLI 唯一
// 后端）在旁车无第二后端与配置注入点，收敛为直调；能力与两级回退（markitdown
// CLI → `python -m markitdown`）逐字保留。tryMarkItDownFn 是 seam（包级变量以便
// 测试堵住 markitdown 路径：扫描件 PDF 指引分支的机器无关覆盖——真 markitdown
// 装没装因机而异）。
var tryMarkItDownFn = tryMarkItDown

// tryMarkItDown 尝试用 markitdown 把二进制文件转为 Markdown。
// 返回 (markdown, true) 表示成功，(_, false) 表示不可用或转换失败
// （调用方沿用旧错误提示路径）。
func tryMarkItDown(ctx context.Context, path string) (string, bool) {
	ctx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()
	result, err := (&markitdownCLIConverter{}).Convert(ctx, path)
	if err != nil {
		return "", false
	}
	result = strings.TrimSpace(result)
	if result == "" {
		return "", false
	}
	return result, true
}

// markitdownCLIConverter 支持的文档扩展名列表。
//
// effect 声明（2026-11-08 T0 effect 审计，docs/archive/gaea-t0-effect-audit-2026-11-08.md）：
// 对 pdf/docx 等二进制文档起 markitdown 子进程做「转 markdown 文本」的只读
// 转换。动作=子进程+stdout 捕获；位置=目标文件路径经 argv 直传（不经 shell，
// 无注入面）；无写面、无网络。子进程只读输入文件——与 ReadOnly() 一致。
type markitdownCLIConverter struct{}

var markitdownExtensions = map[string]bool{
	".pdf": true, ".docx": true, ".xlsx": true, ".xls": true,
	".pptx": true, ".epub": true, ".html": true, ".htm": true,
	".csv": true, ".ipynb": true,
}

// isImageExt 按扩展名判断是否为图片文件（read_file 对图片不走 markitdown，
// 直接给 ocr/vision 分工引导）。
func isImageExt(path string) bool {
	switch strings.ToLower(filepath.Ext(path)) {
	case ".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".tiff", ".tif":
		return true
	}
	return false
}

// Convert 优先用 markitdown CLI，未安装则回退到 `python -m markitdown`。
func (c *markitdownCLIConverter) Convert(ctx context.Context, path string) (string, error) {
	ext := strings.ToLower(filepath.Ext(path))
	if !markitdownExtensions[ext] {
		return "", fmt.Errorf("unsupported extension %q", ext)
	}
	var out []byte
	var runErr error
	if p, err := exec.LookPath("markitdown"); err == nil {
		cmd := exec.CommandContext(ctx, p, path)
		cmd.Env = proc.CommandEnv()
		hideBashWindow(cmd)
		out, runErr = cmd.Output()
	} else if p, err := exec.LookPath("python3"); err == nil {
		cmd := exec.CommandContext(ctx, p, "-m", "markitdown", path)
		cmd.Env = proc.CommandEnv()
		hideBashWindow(cmd)
		out, runErr = cmd.Output()
	} else if p, err := exec.LookPath("python"); err == nil {
		cmd := exec.CommandContext(ctx, p, "-m", "markitdown", path)
		cmd.Env = proc.CommandEnv()
		hideBashWindow(cmd)
		out, runErr = cmd.Output()
	} else {
		return "", fmt.Errorf("markitdown 未安装（pip install markitdown）")
	}
	if runErr != nil {
		return "", runErr
	}
	return string(out), nil
}
