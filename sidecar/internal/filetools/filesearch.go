// filesearch.go — file_search 跨目录全文检索（2026-12-27 夜间自进化批
// fbmy4gi7h7-0：混合需求工作空间里方案档引用造价交付成果，缺跨模式检索口——
// bash grep 能顶但行号与多文件汇总不结构化）。给定文件/目录清单，全文大小写
// 不敏感检索，命中按 文件:行号:内容 列出。只读。
//
// 2026-12-27 审计重写（首版描述先于实现，四处失实/缺口）：
//   - 「.docx 自动转 md」此前没有转换路径——docx 是 deflate 压缩包，裸字节搜
//     等于静默零命中。现经 docmd.DocxText 纯 Go 抽取后检索，PDF 走文字层
//     （扫描件无文字层如实点名）。pptx/xlsx 等需要 markitdown 或表格语义的
//     仍跳过并点名（先 format_convert 转 md）。
//   - 编码：此前裸 string(raw)，GB18030 / UTF-16 的文本文件一律搜不中；现与
//     read_file 同一套 Detect/Decode。
//   - 体量护栏：此前除十个扩展名外全部整读进内存（.exe/.gguf 也读）；现单文件
//     16MB、单次调用 96MB 读取预算，二进制（解码后含 NUL）跳过并计数。
//   - 如实回执：此前路径不存在静默跳过、「达上限」在恰好 maxHits 条时也出现；
//     现不存在的路径逐条点名，只有确认还有更多命中才报截断。
//   - 读面围栏：凭据围栏 + 会话件围栏此前都没接（V4 grep 两条都拦）；现逐文件
//     判定，跳过数进回执。
package filetools

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"gaea-sidecar/internal/docmd"
)

type FileSearchTool struct{ workDir string }

func NewFileSearchTool(workDir string) *FileSearchTool {
	return &FileSearchTool{workDir: workDir}
}

func (FileSearchTool) Name() string { return "file_search" }

func (FileSearchTool) Description() string {
	return "Full-text search across given files and directories (case-insensitive literal match; read-only). Text files (.md/.txt/.json/.csv/code…; UTF-8/GB18030/UTF-16 decoded) are searched directly, .docx is converted to text and searched, .pdf uses its text layer (scanned PDFs are reported as unsearched); spreadsheets/pptx/binary/oversized files are skipped and named in the receipt. 跨模式工作空间里检索造价交付的清单整理表、方案章节等就用它——比 bash grep 多结构化行号与多文件汇总；要正则用 bash grep。Hits are capped (default 50); the receipt says so only when more matches exist. Non-existent paths are listed, never silently dropped."
}

func (FileSearchTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "paths":{"type":"array","items":{"type":"string"},"description":"文件或目录路径（建议绝对路径；目录递归走，.git/node_modules 等噪音目录自动跳过，.gaea/renders 与 .gaea/versions（工具产物、交付快照）默认也跳——要搜它们就把路径显式写进来；不存在的路径会在回执里点名）"},
  "query":{"type":"string","description":"检索词（字面量，大小写不敏感；不给正则——正则用 bash grep）"},
  "max_hits":{"type":"integer","description":"最多返回多少条命中（默认 50）；确实还有更多命中时回执会写明"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——相对路径用它作锚"}
},
"required":["paths","query"]
}`)
}

func (FileSearchTool) ReadOnly() bool { return true }

const (
	fileSearchDefaultHits   = 50
	fileSearchMaxFileBytes  = 16 << 20 // 单文件读取上限
	fileSearchMaxTotalBytes = 96 << 20 // 单次调用读取预算
	fileSearchMaxConvert    = 200      // docx/pdf 转文本的件数上限
	fileSearchBinaryPeek    = 8 << 10  // 二进制探测窗口（解码后的字节）
)

// fileSearchOfficeSkip 需要表格语义或 markitdown 才能取文本的扩展名——跳过并
// 指给 format_convert（xlsx 清单整理表要检索就先转 md）。
var fileSearchOfficeSkip = map[string]bool{
	".xlsx": true, ".xls": true, ".xlsm": true,
	".pptx": true, ".ppt": true, ".doc": true, ".vsd": true, ".vsdx": true,
}

// fileSearchBinarySkip 明确的二进制/媒体/压缩包/可执行体扩展名——不读、按
// 「二进制」计数。
var fileSearchBinarySkip = map[string]bool{
	".png": true, ".jpg": true, ".jpeg": true, ".gif": true, ".webp": true, ".bmp": true,
	".tif": true, ".tiff": true, ".ico": true,
	".mp4": true, ".mov": true, ".avi": true, ".mkv": true, ".webm": true,
	".mp3": true, ".wav": true, ".flac": true, ".m4a": true,
	".zip": true, ".7z": true, ".rar": true, ".tar": true, ".gz": true, ".bz2": true, ".xz": true, ".zst": true,
	".exe": true, ".dll": true, ".so": true, ".dylib": true, ".bin": true, ".dat": true,
	".class": true, ".jar": true, ".pyc": true, ".o": true, ".a": true, ".lib": true,
	".gguf": true, ".safetensors": true, ".pt": true, ".pth": true, ".onnx": true, ".ckpt": true,
	".db": true, ".sqlite": true, ".sqlite3": true, ".db-wal": true, ".db-shm": true, ".gpkg": true,
	".dwg": true, ".dwf": true, ".psd": true, ".ttf": true, ".otf": true, ".woff": true, ".woff2": true,
	".iso": true, ".img": true, ".vhd": true, ".vhdx": true,
}

// fileSearchNoiseDirs 目录递归时整枝跳过的噪音目录（V5 工作空间的 .gaea/work
// 是过程件正当地盘，不在此列；.gaea/sessions 由会话件围栏单独拦）。
var fileSearchNoiseDirs = map[string]bool{
	".git": true, ".svn": true, ".hg": true, "node_modules": true, ".venv": true, "venv": true,
	"__pycache__": true, ".next": true, ".nuxt": true, "target": true, ".turbo": true, ".devenv": true,
	".cache": true, ".codegraph": true, "coverage": true, ".pytest_cache": true, ".mypy_cache": true,
}

// fileSearchArtifactDirs 工作区 .gaea/ 下的过程产物目录（2026-12-27 造价场自测：
// 全工作区检索连 .gaea/renders 的几百张页图、.gaea/versions 的交付快照一起扫）。
// 递归时默认整枝跳过：它们是工具产物不是工作内容，versions 里还是交付件的重复
// 拷贝（同一份文件会被读好几遍）。paths 里显式指到它们（或其子目录）时不跳。
var fileSearchArtifactDirs = map[string]bool{"renders": true, "versions": true}

// underFileSearchArtifactDir 路径是否落在某个 .gaea/renders 或 .gaea/versions 之内。
func underFileSearchArtifactDir(p string) bool {
	parts := strings.Split(filepath.ToSlash(filepath.Clean(p)), "/")
	for i := 0; i+1 < len(parts); i++ {
		if parts[i] == ".gaea" && fileSearchArtifactDirs[parts[i+1]] {
			return true
		}
	}
	return false
}

// fileSearchStats 单次检索的账（跳过原因逐类计数，进回执）。
type fileSearchStats struct {
	scanned     int            // 真正检索过的文件数
	converted   int            // docx/pdf 转文本成功的件数（含缓存命中）
	cached      int            // 转文本结果来自缓存的件数
	readBytes   int64          // 已读取的字节（预算）
	skippedExt  map[string]int // office 类按扩展名
	binary      int
	oversize    int
	budget      int
	pdfNoText   int
	convertFail int
	convertCap  int
	fenced      int
	sessioned   int
	artifactDir int // 默认跳过的 .gaea/renders、.gaea/versions 目录数
}

// ── 转文本结果缓存（2026-12-27）────────────────────────────────────────────
//
// docx 抽取 / PDF 文字层是检索里唯一的重活；「无文字层」的判定更是读完整个文件
// 才知道。旁车是常驻单例，按（路径、大小、mtime）把结果留在进程里：同一次检索
// 里 .gaea/versions 的重复拷贝、后续换词再搜、别的会话搜同一份，都不再重读。
// 文件一改（大小 / mtime 变）键就变，不会读到旧文本。只放缓存里放得下的
// （单条 ≤ 8MB、总量 ≤ 64MB），放不下就不缓存——不影响正确性。

const (
	fileSearchCacheEntryMax = 8 << 20
	fileSearchCacheTotalMax = 64 << 20
)

type fileSearchCacheEntry struct {
	text string
	tag  string
	skip string
	size int
}

var fileSearchConvCache = struct {
	mu      sync.Mutex
	entries map[string]fileSearchCacheEntry
	bytes   int
}{entries: map[string]fileSearchCacheEntry{}}

func fileSearchCacheKey(path string, fi os.FileInfo) string {
	return path + "|" + strconv.FormatInt(fi.Size(), 10) + "|" + strconv.FormatInt(fi.ModTime().UnixNano(), 10)
}

func fileSearchCacheGet(key string) (fileSearchCacheEntry, bool) {
	fileSearchConvCache.mu.Lock()
	defer fileSearchConvCache.mu.Unlock()
	e, ok := fileSearchConvCache.entries[key]
	return e, ok
}

func fileSearchCachePut(key string, e fileSearchCacheEntry) {
	if len(e.text) > fileSearchCacheEntryMax {
		return
	}
	fileSearchConvCache.mu.Lock()
	defer fileSearchConvCache.mu.Unlock()
	if _, dup := fileSearchConvCache.entries[key]; dup {
		return
	}
	if fileSearchConvCache.bytes+len(e.text) > fileSearchCacheTotalMax {
		return // 放不下就不缓存（条目数有上限地慢慢长，键随文件变化自然失效）
	}
	fileSearchConvCache.entries[key] = e
	fileSearchConvCache.bytes += len(e.text)
}

// fileSearchClearCache 测试用：清空转文本缓存。
func fileSearchClearCache() {
	fileSearchConvCache.mu.Lock()
	fileSearchConvCache.entries = map[string]fileSearchCacheEntry{}
	fileSearchConvCache.bytes = 0
	fileSearchConvCache.mu.Unlock()
}

// fileSearchLoadText 读一个文件为可检索文本。返回 skipReason 非空表示没检索
// （调用方按原因计数）；tag 非空表示走了转文本路径（行号是转出文本的行号）。
func fileSearchLoadText(path, ext string, st *fileSearchStats) (text, tag, skip string) {
	fi, err := os.Stat(path)
	if err != nil {
		return "", "", "stat"
	}
	if !fi.Mode().IsRegular() {
		return "", "", "irregular"
	}
	if fi.Size() > fileSearchMaxFileBytes {
		return "", "", "oversize"
	}
	if st.readBytes+fi.Size() > fileSearchMaxTotalBytes {
		return "", "", "budget"
	}
	if ext == ".docx" || ext == ".pdf" {
		if st.converted >= fileSearchMaxConvert {
			return "", "", "convert-cap"
		}
		key := fileSearchCacheKey(path, fi)
		if e, ok := fileSearchCacheGet(key); ok {
			st.readBytes += fi.Size() // 缓存命中不读盘，预算照记（口径=处理过的体量）
			st.cached++
			if e.skip == "" {
				st.converted++
				return e.text, e.tag, ""
			}
			return "", "", e.skip
		}
		text, tag, skip := fileSearchExtractDoc(path, ext)
		fileSearchCachePut(key, fileSearchCacheEntry{text: text, tag: tag, skip: skip, size: int(fi.Size())})
		if skip != "" {
			return "", "", skip
		}
		st.readBytes += fi.Size()
		st.converted++
		return text, tag, ""
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return "", "", "read-fail"
	}
	st.readBytes += int64(len(raw))
	enc, _ := Detect(raw)
	decoded := Decode(raw, enc)
	// 二进制探测（read_file 同款思路，但先解码再探：UTF-16 文本的 ASCII 字节间
	// 本来就有 NUL，解码后就没了）。x/text 的 GB18030 解码器几乎不报错，二进制
	// 会被「成功」解码成乱码——靠 NUL 兜住。
	peek := decoded
	if len(peek) > fileSearchBinaryPeek {
		peek = peek[:fileSearchBinaryPeek]
	}
	if bytes.IndexByte(peek, 0) >= 0 {
		return "", "", "binary"
	}
	return string(decoded), "", ""
}

// fileSearchExtractDoc docx / pdf 的转文本真身（结果进缓存；skip 非空=没检索）。
func fileSearchExtractDoc(path, ext string) (text, tag, skip string) {
	if ext == ".docx" {
		md, err := docmd.DocxText(path)
		if err != nil {
			return "", "", "convert-fail"
		}
		return md, "docx 转文本", ""
	}
	layer, _, err := docmd.PdfTextLayer(path, 0)
	if err != nil {
		// 扫描件 / 无文字层 / 子集字体乱码：不是「没有命中」。
		return "", "", "pdf-no-text"
	}
	return layer, "PDF 文字层", ""
}

func (t FileSearchTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var q struct {
		Paths     []string `json:"paths"`
		Query     string   `json:"query"`
		MaxHits   int      `json:"max_hits,omitempty"`
		Workspace string   `json:"workspace,omitempty"`
	}
	if err := json.Unmarshal(args, &q); err != nil {
		return "", fmt.Errorf("file_search 参数解析失败: %w", err)
	}
	query := strings.TrimSpace(q.Query)
	if query == "" {
		return "", fmt.Errorf("query is required")
	}
	if len(q.Paths) == 0 {
		return "", fmt.Errorf("paths is required")
	}
	needle := strings.ToLower(query)
	maxHits := q.MaxHits
	if maxHits <= 0 {
		maxHits = fileSearchDefaultHits
	}
	start := time.Now()

	// ── 收集候选文件 ────────────────────────────────────────────────
	var (
		seen         = map[string]bool{}
		files        []string
		missing      []string
		artifactDirs int // 默认跳过的 .gaea/renders、.gaea/versions 目录数
	)
	for _, raw := range q.Paths {
		if strings.TrimSpace(raw) == "" {
			continue
		}
		fp, err := resolvePath(t.workDir, raw)
		if err != nil {
			return "", err
		}
		if q.Workspace != "" && !filepath.IsAbs(fp) {
			if fp, err = resolvePath(q.Workspace, raw); err != nil {
				return "", err
			}
		}
		if seen[fp] {
			continue
		}
		seen[fp] = true
		fi, err := os.Stat(fp)
		if err != nil {
			missing = append(missing, fp) // 不存在不是「没有命中」——点名
			continue
		}
		if !fi.IsDir() {
			files = append(files, fp)
			continue
		}
		// paths 显式指到过程产物目录（或其子目录）= 要搜它们：递归时不再跳。
		explicitArtifact := underFileSearchArtifactDir(fp)
		_ = filepath.WalkDir(fp, func(walk string, d fs.DirEntry, err error) error {
			if err != nil || walk == fp {
				return nil // 不可读子树跳过，不炸整列
			}
			if d.IsDir() {
				if fileSearchNoiseDirs[d.Name()] {
					return filepath.SkipDir
				}
				if !explicitArtifact && d.Name() == ".gaea" {
					// .gaea 本身要进（work/ 等是过程件正当地盘）；它的 renders /
					// versions 两个子目录在下面按「父目录是 .gaea」判。
					return nil
				}
				if !explicitArtifact && filepath.Base(filepath.Dir(walk)) == ".gaea" && fileSearchArtifactDirs[d.Name()] {
					artifactDirs++
					return filepath.SkipDir
				}
				return nil
			}
			if d.Type()&fs.ModeSymlink != 0 {
				return nil // junction / 符号链接不跟随
			}
			files = append(files, walk)
			return nil
		})
	}
	sort.Strings(files)

	// ── 逐文件检索 ─────────────────────────────────────────────────
	st := fileSearchStats{skippedExt: map[string]int{}}
	type hit struct{ line string }
	var hits []hit
	truncated := false
search:
	for _, f := range files {
		ext := strings.ToLower(filepath.Ext(f))
		if fileSearchOfficeSkip[ext] {
			st.skippedExt[ext]++
			continue
		}
		if fileSearchBinarySkip[ext] {
			st.binary++
			continue
		}
		// 读面围栏（V4 grep 口径）：凭据形态路径与会话件子树不读，计数进回执。
		if _, hitFence := credentialFenceRule(f); hitFence {
			st.fenced++
			continue
		}
		if SessionDirFenceRule(f) {
			st.sessioned++
			continue
		}
		text, tag, skip := fileSearchLoadText(f, ext, &st)
		if skip != "" {
			switch skip {
			case "oversize":
				st.oversize++
			case "budget":
				st.budget++
			case "pdf-no-text":
				st.pdfNoText++
			case "convert-fail", "read-fail":
				st.convertFail++
			case "convert-cap":
				st.convertCap++
			case "binary":
				st.binary++
			}
			continue
		}
		st.scanned++
		lines := strings.Split(text, "\n")
		for i, ln := range lines {
			if !strings.Contains(strings.ToLower(ln), needle) {
				continue
			}
			clean := strings.TrimSpace(ln)
			if r := []rune(clean); len(r) > 160 {
				clean = string(r[:160]) + "…"
			}
			where := fmt.Sprintf("%s:%d", filepath.ToSlash(f), i+1)
			if tag != "" {
				// 转文本文件的行号是转出文本的行号，不是原件页码/行号——标清。
				where = fmt.Sprintf("%s⟨%s L%d⟩", filepath.ToSlash(f), tag, i+1)
			}
			hits = append(hits, hit{line: where + ": " + clean})
			if len(hits) > maxHits {
				truncated = true // 多探到一条：确实还有更多
				break search
			}
		}
	}
	if truncated {
		hits = hits[:maxHits]
	}

	// ── 回执 ───────────────────────────────────────────────────────
	elapsed := time.Since(start).Milliseconds()
	var b strings.Builder
	if truncated {
		// 早停口径写明白（2026-12-27 造价场自测 fbmy5g1mo5-0：「检索 354 个文件」
		// 读起来像「只扫了 354 个」的上限缺陷，测试时被误判、复核两轮才排除）。
		fmt.Fprintf(&b, "file_search %q：%d 处命中——达到 max_hits=%d 后早停：已检索 %d 个文件、候选共 %d 个，后面的没看（调大 max_hits 或收窄 query / paths 可继续）",
			query, len(hits), maxHits, st.scanned, len(files))
	} else {
		fmt.Fprintf(&b, "file_search %q：%d 处命中（检索 %d 个文件）", query, len(hits), st.scanned)
	}
	fmt.Fprintf(&b, "；耗时 %d ms", elapsed)
	b.WriteString("\n")
	for _, h := range hits {
		b.WriteString(h.line + "\n")
	}
	var notes []string
	if len(st.skippedExt) > 0 {
		exts := make([]string, 0, len(st.skippedExt))
		for ext, n := range st.skippedExt {
			exts = append(exts, fmt.Sprintf("%s×%d", ext, n))
		}
		sort.Strings(exts)
		notes = append(notes, "表格/演示类 "+strings.Join(exts, "、")+"——需要检索先 format_convert 转 md")
	}
	if st.binary > 0 {
		notes = append(notes, fmt.Sprintf("二进制文件 %d 个", st.binary))
	}
	if st.pdfNoText > 0 {
		notes = append(notes, fmt.Sprintf("PDF 无可用文字层 %d 个（扫描件先 ocr 或 format_convert）", st.pdfNoText))
	}
	if st.oversize > 0 {
		notes = append(notes, fmt.Sprintf("超过 %dMB 的文件 %d 个", fileSearchMaxFileBytes>>20, st.oversize))
	}
	if st.budget > 0 {
		notes = append(notes, fmt.Sprintf("读取预算（单次 %dMB）用完后未读的文件 %d 个——收窄 paths", fileSearchMaxTotalBytes>>20, st.budget))
	}
	if st.convertFail > 0 {
		notes = append(notes, fmt.Sprintf("读取/转换失败 %d 个", st.convertFail))
	}
	if st.convertCap > 0 {
		notes = append(notes, fmt.Sprintf("转文本件数超过 %d 后未检索 %d 个——收窄 paths", fileSearchMaxConvert, st.convertCap))
	}
	if len(notes) > 0 {
		b.WriteString("（未检索：" + strings.Join(notes, "；") + "）\n")
	}
	if artifactDirs > 0 {
		b.WriteString(fmt.Sprintf("（默认跳过过程产物目录 %d 个（.gaea/renders、.gaea/versions）——要搜它们就把路径显式写进 paths）\n", artifactDirs))
	}
	if st.cached > 0 {
		b.WriteString(fmt.Sprintf("（转文本结果来自缓存 %d 份，未重读）\n", st.cached))
	}
	if st.fenced > 0 || st.sessioned > 0 {
		b.WriteString(fmt.Sprintf("（围栏跳过：凭据形态 %d、会话件 %d——不读，不计数为命中）\n", st.fenced, st.sessioned))
	}
	if len(missing) > 0 {
		b.WriteString("（路径不存在：" + strings.Join(missing, "、") + "）\n")
	}
	return b.String(), nil
}
