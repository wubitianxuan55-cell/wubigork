package sidebarhost

import (
	"crypto/rand"
	"crypto/sha1"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"time"
)

// 文件读写与变更（上游 index.ts 的 readText/readPage、fs-operations.ts 的移植）。
//
// ⚠ 与上游现状一致不设工作区围栏：这些操作可达「宿主用户可达的一切」。仍然
// 强制的是请求的形状：重命名/新建目录的名字必须是单段、新文件名还要过 Windows
// 的非法字符与保留设备名、已存在的目的地拒绝而不是覆盖、会话根目录本身永远
// 不能改名或删除；删除是链接感知的（lstat 裁决），删一个链接行只删链接。

const (
	encodingSniffLimit = 64 << 10
	renameAttemptLimit = 10
)

func fileReadError(path string, err error) *Error {
	if errors.Is(err, fs.ErrNotExist) {
		return fsError("File not found: %q", path)
	}
	return fsError("cannot read %q: %s", path, messageOf(err))
}

func mtimeMsOf(info fs.FileInfo) int64 {
	return info.ModTime().UnixMilli()
}

func randomID() string {
	var buf [16]byte
	if _, err := rand.Read(buf[:]); err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}
	return hex.EncodeToString(buf[:])
}

// readResult 是 fs.read 的三种结局之一：可编辑的全文、二进制、或只读分页预览的
// too-large（reason: size / line）。binary 与 too-large 只带 4 KiB 嗅探头。
type readResult struct {
	Kind    string `json:"kind"`
	Content string `json:"content,omitempty"`
	Size    int64  `json:"size"`
	MTimeMs int64  `json:"mtimeMs"`
	Head    string `json:"head,omitempty"`
	Reason  string `json:"reason,omitempty"`
}

func headBase64(b []byte) string {
	return base64.StdEncoding.EncodeToString(b[:min(len(b), readHeadLimit)])
}

// readTextFile 为编辑器读一个文件。大小策略针对的是「能否编辑」而不是传输：
// 不超过 maxEditableBytes 给全文；超过给 too-large(size)；不超过但头部有一行
// 达到 maxEditableLineChars 也给 too-large(line)——CodeMirror 按行虚拟化，一行
// 几百 KB 会卡死渲染器。
func readTextFile(path string) (readResult, error) {
	info, err := os.Stat(path)
	if err != nil {
		return readResult{}, fileReadError(path, err)
	}
	if info.IsDir() {
		// 独立的码：客户端把标签页提升成插件的文件夹窗口，而不是渲染成错误。
		return readResult{}, newError("fs-directory", fmt.Sprintf("%q is a directory", path), http.StatusBadRequest)
	}
	size := info.Size()
	oversized := size > maxEditableBytes
	window := size
	if oversized {
		window = readHeadLimit
	}
	buf := make([]byte, window)
	if window > 0 {
		file, err := os.Open(path)
		if err != nil {
			return readResult{}, fileReadError(path, err)
		}
		n, err := file.ReadAt(buf, 0)
		_ = file.Close()
		if err != nil && !errors.Is(err, io.EOF) {
			return readResult{}, fileReadError(path, err)
		}
		buf = buf[:n]
	}
	out := readResult{Size: size, MTimeMs: mtimeMsOf(info)}
	decoded, ok := decodeTextBytes(buf, oversized)
	switch {
	case !ok:
		out.Kind = "binary"
		out.Head = headBase64(buf)
	case oversized:
		out.Kind = "too-large"
		out.Head = base64.StdEncoding.EncodeToString(buf)
		out.Reason = "size"
	case hasOverlongLine(decoded.content):
		out.Kind = "too-large"
		out.Head = headBase64(buf)
		out.Reason = "line"
	default:
		out.Kind = "text"
		out.Content = decoded.content
	}
	return out, nil
}

// pageResult 是大文本文件的一个字节窗口，裁到整行。
type pageResult struct {
	Kind       string `json:"kind"`
	Text       string `json:"text"`
	Offset     int64  `json:"offset"`
	NextOffset int64  `json:"nextOffset"`
	EOF        bool   `json:"eof"`
	Size       int64  `json:"size"`
	MTimeMs    int64  `json:"mtimeMs"`
	Encoding   string `json:"encoding"`
}

// wideEncCacheMax 是宽编码缓存的上限（一次分页读只占几个条目）。
const wideEncCacheMax = 64

func (h *Host) readPageFile(path string, offset int64) (pageResult, error) {
	info, err := os.Stat(path)
	if err != nil {
		return pageResult{}, fileReadError(path, err)
	}
	if info.IsDir() {
		return pageResult{}, newError("fs-directory", fmt.Sprintf("%q is a directory", path), http.StatusBadRequest)
	}
	size := info.Size()
	mtimeMs := mtimeMsOf(info)
	if offset >= size {
		return pageResult{Kind: "text", Offset: offset, NextOffset: size, EOF: true, Size: size, MTimeMs: mtimeMs, Encoding: encUTF8}, nil
	}
	file, err := os.Open(path)
	if err != nil {
		return pageResult{}, fileReadError(path, err)
	}
	defer func() { _ = file.Close() }()
	buf := make([]byte, min(int64(pageBytes), size-offset))
	n, err := file.ReadAt(buf, offset)
	if err != nil && !errors.Is(err, io.EOF) {
		return pageResult{}, fileReadError(path, err)
	}
	slice := buf[:n]
	nextOffset := offset + int64(n)
	cacheKey := fmt.Sprintf("%s\x00%d\x00%d", path, size, mtimeMs)
	locked, lockedOK := h.pageEncoding(cacheKey)
	if nextOffset < size {
		// 裁回最后一个换行：一页是整数行（对 JSONL 就是整数条记录）；整个窗口
		// 没有换行的原样返回，由客户端拼回去。
		guess := encUTF8
		if lockedOK {
			guess = locked
		}
		if lastBreak := lastLineBreakEnd(slice, guess); lastBreak >= 0 {
			slice = slice[:lastBreak]
			nextOffset = offset + int64(lastBreak)
		}
	}
	decoded, ok := decodeTextBytes(slice, true)
	var encoding, text string
	if lockedOK {
		// 文件已证明的宽编码。只有偏移 0 能带 BOM，decodeTextBytes 是剥它的那个，
		// 所以第 0 页保留它的结果，后面每页按锁定的判定做无 BOM 解码。
		encoding = locked
		if offset == 0 && ok {
			text = decoded.content
		} else {
			text = decodeTextAs(slice, locked)
		}
	} else {
		encoding = encUTF8
		if ok {
			encoding = decoded.encoding
			text = decoded.content
		} else {
			text = decodeTextAs(slice, encUTF8)
		}
		if ok && isWideEncoding(decoded.encoding) {
			h.rememberPageEncoding(cacheKey, decoded.encoding)
		}
	}
	return pageResult{
		Kind: "text", Text: text, Offset: offset, NextOffset: nextOffset,
		EOF: nextOffset >= size, Size: size, MTimeMs: mtimeMs, Encoding: encoding,
	}, nil
}

func (h *Host) pageEncoding(key string) (string, bool) {
	h.pagesMu.Lock()
	defer h.pagesMu.Unlock()
	encoding, ok := h.pages[key]
	return encoding, ok
}

func (h *Host) rememberPageEncoding(key, encoding string) {
	h.pagesMu.Lock()
	defer h.pagesMu.Unlock()
	if h.pages == nil {
		h.pages = map[string]string{}
	}
	if _, exists := h.pages[key]; !exists {
		h.pageOrder = append(h.pageOrder, key)
	}
	h.pages[key] = encoding
	for len(h.pageOrder) > wideEncCacheMax {
		oldest := h.pageOrder[0]
		h.pageOrder = h.pageOrder[1:]
		delete(h.pages, oldest)
	}
}

// fileFormatOf 探一个文件在盘上的格式（字节编码 + 行尾）：每次保存前都重新探，
// 所以编辑永远不会把 GBK / UTF-16 / 带 BOM 的 UTF-8、或 CRLF 文件悄悄改写。
// 文件不存在回 UTF-8 + LF（新文件没有要保留的格式）。
func fileFormatOf(path string) (encoding, eol string, err error) {
	file, err := os.Open(path)
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return encUTF8, "lf", nil
		}
		return "", "", err
	}
	defer func() { _ = file.Close() }()
	info, err := file.Stat()
	if err != nil {
		return "", "", err
	}
	truncated := info.Size() > encodingSniffLimit
	buf := make([]byte, min(info.Size(), int64(encodingSniffLimit)))
	n, err := file.ReadAt(buf, 0)
	if err != nil && !errors.Is(err, io.EOF) {
		return "", "", err
	}
	decoded, ok := decodeTextBytes(buf[:n], truncated)
	if !ok {
		// 二进制读没有可保留的行结构；编辑器不可能正在显示它。
		return encUTF8, "lf", nil
	}
	return decoded.encoding, detectEol(decoded.content), nil
}

// writeWorkspaceText 把编辑器文档写回磁盘，保留文件自己的字节编码与行尾。
// expectedMtimeMs 非 nil 时是乐观并发闸：草稿所基于的文件在盘上变了、甚至没了，
// 都以 fs-conflict 拒绝，而不是静默覆盖。
func (h *Host) writeWorkspaceText(cwd, path, content string, expectedMtimeMs *float64) (*int64, error) {
	absolute, err := resolveTarget(cwd, path)
	if err != nil {
		return nil, err
	}
	encoding, eol, err := fileFormatOf(absolute)
	if err != nil {
		return nil, fileReadError(absolute, err)
	}
	if expectedMtimeMs != nil {
		// 数值基线只能来自一次读到过存在文件的成功读取，所以「stat 不到」不是
		// 「没什么可比」，而是路径在草稿打开期间被删了/改名了：拒绝，不替用户
		// 把删掉的文件重建出来。
		info, statErr := os.Stat(absolute)
		if statErr != nil {
			return nil, newError("fs-conflict",
				fmt.Sprintf("%q no longer exists on disk (expected mtime %v)", absolute, *expectedMtimeMs), http.StatusConflict)
		}
		if current := float64(mtimeMsOf(info)); current != *expectedMtimeMs {
			return nil, newError("fs-conflict",
				fmt.Sprintf("%q changed on disk since it was loaded (expected mtime %v, found %v)", absolute, *expectedMtimeMs, current),
				http.StatusConflict)
		}
	}
	// 每次请求独立的临时名（同上传）：带 pid 的固定名会让两个并发保存交错进同一个
	// 临时文件，失败路径的 rm 还可能删掉另一个写手在途的临时文件。
	tmp := filepath.Join(filepath.Dir(absolute), fmt.Sprintf(".%s.dsh-sidebar-tmp-%s.tmp", filepath.Base(absolute), randomID()))
	data, err := encodeText(restoreEol(content, eol), encoding)
	if err == nil {
		err = os.MkdirAll(filepath.Dir(absolute), 0o755)
	}
	if err == nil {
		err = writeExclusive(tmp, data)
	}
	if err == nil {
		err = os.Rename(tmp, absolute)
		if err != nil {
			_ = os.Remove(tmp)
		}
	} else {
		_ = os.Remove(tmp)
	}
	if err != nil {
		return nil, fsError("cannot write %q: %s", absolute, messageOf(err))
	}
	// Windows 毫秒粒度下乐观并发闸会失明（gaea 2026-11-13 实锤）：原子写落在打开
	// 基线的同一毫秒内时，下一次保存的过期判定会放过外部改动——把落盘 mtime 顶到
	// 基线之后，保基线链严格单调。
	if expectedMtimeMs != nil {
		if info, statErr := os.Stat(absolute); statErr == nil && float64(mtimeMsOf(info)) <= *expectedMtimeMs {
			next := time.UnixMilli(int64(*expectedMtimeMs) + 1)
			_ = os.Chtimes(absolute, next, next)
		}
	}
	h.cache.invalidateDir(filepath.Dir(absolute))
	// 成功保存后客户端采纳的新基线。
	info, statErr := os.Stat(absolute)
	if statErr != nil {
		return nil, nil
	}
	mtimeMs := mtimeMsOf(info)
	return &mtimeMs, nil
}

func writeExclusive(path string, data []byte) error {
	file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		return err
	}
	_, err = file.Write(data)
	closeErr := file.Close()
	if err != nil {
		return err
	}
	return closeErr
}

// isRenameContention 报告一次改名失败是不是 Windows 上「另一个改名恰好落在同一
// 目的地」的瞬时拒绝（说的是竞争，不是裁定）。
func isRenameContention(err error) bool {
	return errors.Is(err, fs.ErrPermission) || errors.Is(err, syscall.EPERM) || errors.Is(err, syscall.EACCES) ||
		errors.Is(err, syscall.EBUSY) || errors.Is(err, syscall.Errno(32)) || errors.Is(err, syscall.Errno(5))
}

// renameIntoPlace 把 from 改名到 to，只对上面的竞争性拒绝重试（有界：目的地真被
// 占住时照样失败，而不是挂死）。
func renameIntoPlace(from, to string) error {
	for attempt := 1; ; attempt++ {
		err := os.Rename(from, to)
		if err == nil {
			return nil
		}
		if attempt >= renameAttemptLimit || !isRenameContention(err) {
			return err
		}
		// 让给循环：竞争的改名已在途，只需要等它们落定。
		time.Sleep(10 * time.Millisecond)
	}
}

// writeWorkspaceUpload 把请求体流进 dir/relativePath：唯一命名的临时兄弟文件先
// 收字节、再改名到位，父目录按需创建。没有大小上限（请求体流式读）；失败、
// 中止都不留半截文件，也不留临时文件。
func (h *Host) writeWorkspaceUpload(cwd, dir, relativePath string, body io.Reader) (string, int64, error) {
	base, err := resolveTarget(cwd, dir)
	if err != nil {
		return "", 0, err
	}
	segments := strings.Split(strings.ReplaceAll(relativePath, `\`, "/"), "/")
	if relativePath == "" || strings.HasPrefix(relativePath, "/") || strings.HasPrefix(relativePath, `\`) {
		return "", 0, badRequest("relativePath must stay below the upload directory")
	}
	for _, part := range segments {
		if part == "" || part == "." || part == ".." {
			return "", 0, badRequest("relativePath must stay below the upload directory")
		}
	}
	target := filepath.Join(append([]string{base}, segments...)...)
	safeTarget, err := resolveTarget(cwd, target)
	if err != nil {
		return "", 0, err
	}
	parent := filepath.Dir(safeTarget)
	tmp := filepath.Join(parent, fmt.Sprintf(".%s.dsh-upload-%s.tmp", filepath.Base(safeTarget), randomID()))
	cleanup := func(err error) (string, int64, error) {
		_ = os.Remove(tmp)
		return "", 0, err
	}
	if err := os.MkdirAll(parent, 0o755); err != nil {
		return cleanup(err)
	}
	file, err := os.OpenFile(tmp, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		return cleanup(err)
	}
	size, copyErr := io.Copy(file, body)
	closeErr := file.Close()
	if copyErr != nil {
		return cleanup(copyErr)
	}
	if closeErr != nil {
		return cleanup(closeErr)
	}
	if err := renameIntoPlace(tmp, safeTarget); err != nil {
		return cleanup(err)
	}
	info, err := os.Stat(safeTarget)
	if err != nil {
		return target, size, nil
	}
	// 目标所在的那一层（新文件夹时还有它的父层）现在过期了。
	h.cache.invalidateDir(parent)
	return target, info.Size(), nil
}

// sameSpelling 是 Windows 自己比较两条路径拼写的办法：扩展长度前缀不算名字，
// 大小写自由。只在卷回答不了 inode 时（FAT/exFAT、部分网络共享）走到这里。
func sameSpelling(a, b string) bool {
	strip := func(value string) string { return strings.TrimPrefix(value, `\\?\`) }
	left, right := strip(a), strip(b)
	if runtime.GOOS == "windows" {
		return strings.EqualFold(left, right)
	}
	return left == right
}

// isWorkspaceRoot 判 target 是否就是会话根目录。只比拼写不够：一条大小写变体、
// 一个 \\?\ 前缀、一个 8.3 短名、一个映射盘符都曾走过字符串比较把「删这一行」
// 变成「递归删整个项目」。dev+ino 是文件系统自己的身份，不看拼写。lstat 是
// 刻意的（和下面删除用同一个调用）：问的是「这一项」是不是根，链接有它自己的
// 身份，指到根的链接照样可删——只删链接，不递归。
func isWorkspaceRoot(target, root string) bool {
	entry, entryErr := os.Lstat(target)
	base, baseErr := os.Lstat(root)
	if entryErr != nil || baseErr != nil {
		return sameSpelling(target, root)
	}
	return os.SameFile(entry, base)
}

// assertSingleSegmentName 是每个变更共用的名字形状：单段、无分隔符、无 `.`/`..`。
func assertSingleSegmentName(name string) error {
	if name == "" || name == "." || name == ".." || strings.Contains(name, "/") || strings.Contains(name, `\`) {
		return badRequest("name must be a single path segment")
	}
	return nil
}

func pathExists(target string) (bool, error) {
	if _, err := os.Stat(target); err == nil {
		return true, nil
	} else if errors.Is(err, fs.ErrNotExist) {
		return false, nil
	} else {
		return false, err
	}
}

// renameWorkspaceEntry 在目录内改名一行：path → <parent>/<name>。
func (h *Host) renameWorkspaceEntry(cwd, path, name string) (any, error) {
	if err := assertSingleSegmentName(name); err != nil {
		return nil, err
	}
	absolute, err := resolveTarget(cwd, path)
	if err != nil {
		return nil, err
	}
	realCwd, err := requireAbsolute(cwd)
	if err != nil {
		return nil, err
	}
	if isWorkspaceRoot(absolute, realCwd) {
		return nil, fsError("cannot rename the workspace root")
	}
	if filepath.Base(absolute) == name {
		return map[string]any{"path": absolute}, nil
	}
	destination, err := resolveTarget(cwd, filepath.Join(filepath.Dir(absolute), name))
	if err != nil {
		return nil, err
	}
	exists, err := pathExists(destination)
	if err != nil {
		return nil, fsError("cannot rename %q to %q: %s", path, name, messageOf(err))
	}
	if exists {
		return nil, newError("fs-error", fmt.Sprintf("%q already exists", name), http.StatusConflict)
	}
	if err := os.Rename(absolute, destination); err != nil {
		return nil, fsError("cannot rename %q to %q: %s", path, name, messageOf(err))
	}
	h.cache.invalidateDir(filepath.Dir(destination))
	return map[string]any{"path": destination}, nil
}

// mkdirWorkspaceEntry 在一个已有的目录行里建一个目录：<path>/<name>。
func (h *Host) mkdirWorkspaceEntry(cwd, path, name string) (any, error) {
	if err := assertSingleSegmentName(name); err != nil {
		return nil, err
	}
	parent, err := resolveTarget(cwd, path)
	if err != nil {
		return nil, err
	}
	destination, err := resolveTarget(cwd, filepath.Join(parent, name))
	if err != nil {
		return nil, err
	}
	exists, err := pathExists(destination)
	if err != nil {
		return nil, fsError("cannot create %q: %s", name, messageOf(err))
	}
	if exists {
		return nil, newError("fs-error", fmt.Sprintf("%q already exists", name), http.StatusConflict)
	}
	if err := os.Mkdir(destination, 0o755); err != nil {
		if errors.Is(err, fs.ErrExist) {
			return nil, newError("fs-error", fmt.Sprintf("%q already exists", name), http.StatusConflict)
		}
		return nil, fsError("cannot create %q: %s", name, messageOf(err))
	}
	// 父层多了一行；新目录自己的那一层是空的。
	h.cache.invalidateDir(parent)
	return map[string]any{"path": destination}, nil
}

// reservedFileNames 是 Windows 在任何目录都保留的设备名（带不带扩展名都是）。
var reservedFileNames = func() map[string]bool {
	names := map[string]bool{"con": true, "prn": true, "aux": true, "nul": true}
	for i := 1; i <= 9; i++ {
		names[fmt.Sprintf("com%d", i)] = true
		names[fmt.Sprintf("lpt%d", i)] = true
	}
	return names
}()

// assertCreatableFileName 是新文件的名字规则：单段之外再加两条 Windows 拒绝项
// （非法字符与保留设备名）。在这里按形状错误拒绝，行内编辑器才能说清是哪条
// 规则，而不是在某平台甩出一句裸的 EPERM。全平台都查：在 macOS 上愉快建出来的
// 行，不能到了 Windows 宿主上打不开。
func assertCreatableFileName(name string) error {
	if err := assertSingleSegmentName(name); err != nil {
		return err
	}
	for _, char := range name {
		if strings.ContainsRune(`<>:"|?*`, char) || char < 0x20 {
			return badRequest("name contains a character that is not allowed in a file name: %q", string(char))
		}
	}
	if reservedFileNames[strings.ToLower(strings.SplitN(name, ".", 2)[0])] {
		return badRequest("%q is a reserved device name on Windows", name)
	}
	return nil
}

// createWorkspaceFile 在一个已有的目录行里建一个空文件：<path>/<name>。
func (h *Host) createWorkspaceFile(cwd, path, name string) (any, error) {
	if err := assertCreatableFileName(name); err != nil {
		return nil, err
	}
	parent, err := resolveTarget(cwd, path)
	if err != nil {
		return nil, err
	}
	destination, err := resolveTarget(cwd, filepath.Join(parent, name))
	if err != nil {
		return nil, err
	}
	exists, err := pathExists(destination)
	if err != nil {
		return nil, fsError("cannot create %q: %s", name, messageOf(err))
	}
	if exists {
		return nil, newError("fs-error", fmt.Sprintf("%q already exists", name), http.StatusConflict)
	}
	file, err := os.OpenFile(destination, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		if errors.Is(err, fs.ErrExist) {
			return nil, newError("fs-error", fmt.Sprintf("%q already exists", name), http.StatusConflict)
		}
		return nil, fsError("cannot create %q: %s", name, messageOf(err))
	}
	_ = file.Close()
	h.cache.invalidateDir(parent)
	return map[string]any{"path": destination}, nil
}

// removeWorkspaceEntry 永久删除一行（宿主没有回收站）：文件 unlink、目录递归
// 删除、符号链接/目录联接行只解掉链接本身（lstat 裁决，不会顺着链接递归进目标）。
func (h *Host) removeWorkspaceEntry(cwd, path string) (any, error) {
	absolute, err := resolveTarget(cwd, path)
	if err != nil {
		return nil, err
	}
	realCwd, err := requireAbsolute(cwd)
	if err != nil {
		return nil, err
	}
	if isWorkspaceRoot(absolute, realCwd) {
		return nil, fsError("cannot remove the workspace root")
	}
	info, err := os.Lstat(absolute)
	if err != nil {
		return nil, fsError("cannot remove %q: %s", path, messageOf(err))
	}
	if info.Mode()&fs.ModeSymlink != 0 || !info.IsDir() {
		// 链接行：删的是链接，不是它的目标。
		err = os.Remove(absolute)
	} else {
		err = os.RemoveAll(absolute)
	}
	if err != nil {
		return nil, fsError("cannot remove %q: %s", path, messageOf(err))
	}
	h.cache.invalidateDir(filepath.Dir(absolute))
	return map[string]any{"path": absolute}, nil
}

// shortHash 是 sha1 内容哈希的前 12 位十六进制（ETag 用）。
func shortHash(input []byte) string {
	sum := sha1.Sum(input)
	return hex.EncodeToString(sum[:])[:12]
}
