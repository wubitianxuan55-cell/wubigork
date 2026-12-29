// editfile.go — edit_file（精确替换 + 三档兜底定位）。
//
// V4 源：internal/gaea/tool/builtin/editfile.go（310 行）。逐字移植；缝：
//   - builtin 注册壳不迁（RegisterBuiltin init / WritePaths / CompactDescription /
//     CompactSchema——V5 旁车工具接口同名五件 Name/Description/Schema/ReadOnly/
//     Execute）；confine 的 roots 工作区限定不迁，相对路径锚构造器传入的 workDir
//     （resolveIn 语义保留）；
//   - evidence：V5 旁车 evidence 接口不同（Recorder 实例、无 StageBaseline /
//     RecordChange 包级函数），基线快照未接——V4 写前基线快照与变更记录两处
//     调用删除（Execute 内留注释）；
//   - tool.FindSequence / tool.NearestMatches 由同包 seek.go 提供（裸调用）。

package filetools

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strconv"
	"strings"
)

// EditFileTool replaces an exact old_string with new_string inside a file.
// workDir, when non-empty, is the directory a relative path resolves against
// (see resolveIn).
type EditFileTool struct{ workDir string }

// NewEditFileTool 构造（workDir=相对路径锚；空串按进程 cwd 解析）。
func NewEditFileTool(workDir string) *EditFileTool { return &EditFileTool{workDir: workDir} }

func (EditFileTool) Name() string { return "edit_file" }

func (EditFileTool) Description() string {
	// 并发写提示（2026-12-27 方案场自测 P2-10：并行子代理同改一个文件，不带
	// expected_revision 时互相覆盖、没有任何提示——CAS 是可选的，但并行场景必须带）。
	return "Replace an exact old_string with new_string in a file through JSON arguments, with no shell involved. Use this instead of bash heredocs/python -c when the replacement contains nested quotes, backslashes, literal \\n or \\t: those bytes arrive verbatim because the shell never interprets them. new_string may be empty to delete. Fails when old_string is missing or matches more than once (pass replace_all:true for all occurrences); when old_string is not found verbatim the error names the closest candidate lines. mode=insert_before/insert_after inserts new_string at a unique anchor (anchor kept); mode=append_end appends to the end of the file. Encoding (GB18030/UTF-16) and file permissions are preserved; inserted text takes the file's line-ending style. Binary files are refused. Concurrent writes: when several agents (parallel subagents, a workflow) may touch the same file, always pass expected_revision — the sha256 from the read_file trailer of the content you based this edit on; without it, changes another writer made since your read are silently built upon or overwritten and nothing tells either of you."
}

func (EditFileTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "path":{"type":"string","description":"File path"},
  "mode":{"type":"string","enum":["replace","insert_before","insert_after","append_end"],"description":"replace=把 old_string 换成 new_string（默认）；insert_before/insert_after=以 old_string 为锚点，把 new_string 整段插到锚点之前/之后（锚点本身保留，须唯一）；append_end=把 new_string 追加到文件末尾（old_string 不需要）"},
  "old_string":{"type":"string","description":"Exact text to replace (must be non-empty and unique unless replace_all). mode=insert_* 时作为锚点（同样须唯一）；mode=append_end 时忽略"},
  "new_string":{"type":"string","description":"Replacement text (empty string deletes old_string). mode=append_end 时为追加内容"},
  "replace_all":{"type":"boolean","description":"Replace every occurrence (default false)"},
  "expected_revision":{"type":"string","description":"Optional CAS guard: sha256 from the read_file trailer. Mismatch = REVISION_CONFLICT (file changed since you read it). 并行写同一文件时必带（多子代理 / workflow 同改一份文件）：不带的话，别的写入方在你读取之后改的内容会被你这次编辑悄悄踩掉，谁都不会得到提示。"}
},
"required":["path","new_string"]
}`)
}

func (EditFileTool) ReadOnly() bool { return false }

func (e EditFileTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Path             string `json:"path"`
		Mode             string `json:"mode,omitempty"`
		OldString        string `json:"old_string"`
		NewString        string `json:"new_string"`
		ReplaceAll       bool   `json:"replace_all"`
		ExpectedRevision string `json:"expected_revision,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("edit_file 参数解析失败: %w", err)
	}
	if p.Path == "" {
		return "", fmt.Errorf("path is required")
	}
	mode := p.Mode
	if mode == "" {
		mode = "replace"
	}
	if mode != "replace" && mode != "insert_before" && mode != "insert_after" && mode != "append_end" {
		return "", fmt.Errorf("mode 非法: %s（replace/insert_before/insert_after/append_end）", mode)
	}
	if mode == "append_end" {
		if strings.TrimSpace(p.NewString) == "" {
			return "", fmt.Errorf("append_end 需要 new_string（追加内容）")
		}
	} else if p.OldString == "" {
		// fbmy8qaohc-0（2026-12-29 安装工程册会话，日志 seq 1775 实证）：模型
		// 本意 append_end 却漏传 mode，默认按 replace 校验 old_string 报错——
		// 模型据此误判「append_end 强制 old_string」。报错点名 mode 没带。
		return "", fmt.Errorf("old_string is required and must be non-empty (pass new_string:\"\" to delete text, or use write_file to create a file)。本次调用没带 mode，按默认 replace 校验；若本意是追加到文末请带 mode:\"append_end\"（此时不需要 old_string），插入用 mode:\"insert_before\"/\"insert_after\"")
	}
	resolved, err := resolvePath(e.workDir, p.Path)
	if err != nil {
		return "", err
	}
	p.Path = resolved
	// 会话件围栏写侧对称面（V4 在 confine 内；confine 不迁，围栏保留）：
	// .gaea/sessions/ 是引擎内部事件流，写族一律不得落盘/改写。
	if SessionDirFenceRule(p.Path) {
		return "", SessionDirDeniedWrite("edit_file", p.Path)
	}
	// D4 写锁（dsh-ops bind-before-publish 蒸馏）：锁包住「读→CAS→写」整段——
	// CAS 防陈旧读（opt-in），锁防跨进程「CAS 通过→rename 前」TOCTOU；publish
	// 前 bind 重核 inode 身份。
	var (
		applied  editReceipt
		seekNote string
	)
	if err := WithFileLock(p.Path, func() error {
		bind, berr := bindFileLockTarget(p.Path)
		if berr != nil {
			return fmt.Errorf("stat %s: %w", p.Path, berr)
		}
		// 一次读原始字节：CAS 比「原始字节」哈希（与 read_file 尾标、write_file
		// 同源——2026-12-27 审计：此前比的是解码后内容，GB18030 / UTF-16 / 带 BOM
		// 的文件照 schema 用法传尾标必 REVISION_CONFLICT，重读再传照样被拒）。
		raw, rerr := os.ReadFile(p.Path)
		if rerr != nil {
			return fmt.Errorf("read %s: %w", p.Path, rerr)
		}
		// A3 revision CAS（dsh-ops 蒸馏）：内容在手即刻比对（""=零行为变化）。
		if p.ExpectedRevision != "" {
			if err := checkExpectedRevision(p.Path, raw, true, p.ExpectedRevision); err != nil {
				return err
			}
		}
		if verr := bind.verify(p.Path); verr != nil {
			return verr
		}
		enc, _ := Detect(raw)
		content := string(Decode(raw, enc))
		// 二进制拒绝（read_file 同款 NUL 探测，先解码再探）：x/text 的 GB18030
		// 解码器对乱字节几乎不报错，二进制件会被「成功」解码再编码——命中 needle
		// 时整个文件被静默改写（审计实测：needle 之外的字节也变了）。
		if nul := strings.IndexByte(content, 0); nul >= 0 && nul < 8192 {
			return fmt.Errorf("binary file %s (NUL byte detected) — edit_file 只改文本文件；Office/表格件改走 xlsx_apply / docx_apply / office_edit", p.Path)
		}
		newContent, appliedNow, note, nerr := applyEdit(content, mode, p.OldString, p.NewString, p.ReplaceAll)
		if nerr != nil {
			return fmt.Errorf("edit %s: %w", p.Path, nerr)
		}
		applied = appliedNow
		seekNote = note
		if werr := atomicWriteEncoded(p.Path, newContent, enc); werr != nil {
			return fmt.Errorf("write %s: %w", p.Path, werr)
		}
		return nil
	}); err != nil {
		return "", err
	}
	// V4 v4.1 此处有 evidence.RecordChange 变更记录；V5 旁车 evidence 接口不同，
	// 基线快照未接。
	msg := applied.receipt(p.Path, p.NewString, p.OldString)
	if seekNote != "" {
		// 三档兜底命中：告诉模型「没逐字节对上也找到了」，下次可继续给上下文块。
		msg += "\n" + seekNote
	}
	return msg, nil
}

// editReceipt 按模式给回执（2026-12-27 审计：append_end 曾把字节数当次数、
// insert 把锚点当被替换文本，两个数全错）。
type editReceipt struct {
	mode  string
	n     int // replace：替换处数；insert：恒 1；append：恒 1
	added int // 新写入的字节数（已按文件行尾换算）
}

func (r editReceipt) receipt(path, newString, oldString string) string {
	switch r.mode {
	case "append_end":
		return fmt.Sprintf("appended %d bytes to end of %s", r.added, path)
	case "insert_before", "insert_after":
		return fmt.Sprintf("edited %s: %s anchor, %d bytes inserted", path, r.mode, r.added)
	}
	return fmt.Sprintf("edited %s: %d occurrence(s) replaced (+%d/-%d bytes)",
		path, r.n, r.n*len(newString), r.n*len(oldString))
}

// fileEOL 文件行尾风格：探测到 CRLF 即 CRLF，否则 LF。
func fileEOL(content string) string {
	if strings.Contains(content, "\r\n") {
		return "\r\n"
	}
	return "\n"
}

// applyEdit 按 mode 分派：replace 走 V4 替换内核；insert_before/insert_after 以
// old_string 为唯一锚点整段插入（锚点保留；锚点没逐字对上时复用 replaceInContent
// 的行尾换算与三档兜底/候选提示）；append_end 追加到文件末尾（前置补换行，块尾
// 不加多余换行）。insert/append 的新内容按文件行尾换算——它们的典型用法（锚点行
// 前后整段插入、以 \n 开头）第一跳就是精确命中，replace 那套「精确命中不换算」
// 的取舍在这里不适用，否则 CRLF 文件里混进裸 LF（审计实测）。
func applyEdit(content, mode, old, insert string, replaceAll bool) (string, editReceipt, string, error) {
	eol := fileEOL(content)
	if mode == "append_end" {
		base := content
		added := ""
		if base != "" && !strings.HasSuffix(base, "\n") {
			base += eol
			added = eol
		}
		block := eolTo(insert, eol)
		return base + block, editReceipt{mode: mode, n: 1, added: len(block) + len(added)}, "", nil
	}
	if mode == "insert_before" || mode == "insert_after" {
		if n := strings.Count(content, old); n > 1 {
			return "", editReceipt{}, "", fmt.Errorf(
				"insert 锚点在文件里出现 %d 处，须唯一——多带上下文把锚点扩成唯一的一段（insert 不支持 replace_all）", n)
		}
		block := eolTo(insert, eol)
		rep := block + old
		if mode == "insert_after" {
			rep = old + block
		}
		out, _, note, err := replaceInContent(content, old, rep, false)
		if err != nil {
			return "", editReceipt{}, "", err
		}
		return out, editReceipt{mode: mode, n: 1, added: len(block)}, note, nil
	}
	out, n, note, err := replaceInContent(content, old, insert, replaceAll)
	if err != nil {
		return "", editReceipt{}, "", err
	}
	return out, editReceipt{mode: mode, n: n}, note, nil
}

// ── shared replacement / write kernel (V4 edit_file 内核，逐字移植) ──

// replaceInContent replaces old with new inside content and returns the new
// content, the number of replacements made, and a locator note (非空=走了三档
// 兜底定位，调用方原样追加进工具结果). With replaceAll=false it demands exactly
// one match: zero occurrences falls back to three-tier line matching (T1)，
// and more than one is an error telling the model to widen the context or opt
// into replace_all.
//
// 行尾无关（2026-11-28 黄甲反馈）：精确零命中、而文件与 old_string 行尾风格不同
// （CRLF 文件对裸 \n 锚点，或反过来），按文件行尾换算后再精确匹配；替换块沿用
// 文件行尾，未触及区域原字节不动，不混行尾。此前这种情形一律报错、让模型「照抄
// 行尾或改用 edit_lines」——read_file 的输出不显示 \r，模型做不到；实测两次失败
// 后改走 python。办公工作区的 CRLF 多半来自 python 脚本在 Windows 上的文本模式写。
func replaceInContent(content, old, new string, replaceAll bool) (string, int, string, error) {
	if out, n, err := replaceExact(content, old, new, replaceAll); n > 0 {
		return out, n, "", err
	}
	if strings.Contains(content, "\r\n") && !strings.Contains(old, "\r\n") {
		if out, n, err := replaceExact(content, eolTo(old, "\r\n"), eolTo(new, "\r\n"), replaceAll); n > 0 {
			return out, n, "（文件是 CRLF 行尾：old_string 的换行已按 CRLF 匹配，替换块沿用 CRLF）", err
		}
	}
	if strings.Contains(old, "\r\n") && !strings.Contains(content, "\r\n") {
		if out, n, err := replaceExact(content, eolTo(old, "\n"), eolTo(new, "\n"), replaceAll); n > 0 {
			return out, n, "（文件是 LF 行尾：old_string 的 CRLF 已按 LF 匹配，替换块沿用 LF）", err
		}
	}
	// 三档行匹配兜底（codex 蒸馏 T1）：文件被无关改动后按上下文仍能定位。
	return seekReplace(content, old, new, replaceAll)
}

// replaceExact 纯子串替换：n 是 old 在 content 里的出现次数（多于一次且未开
// replace_all 时带着次数报错，让模型加宽上下文或改用 replace_all）。
func replaceExact(content, old, new string, replaceAll bool) (string, int, error) {
	n := strings.Count(content, old)
	if n > 1 && !replaceAll {
		return "", n, fmt.Errorf(
			"old_string matches %d locations; include more surrounding context to make it unique, "+
				"or pass replace_all:true to replace all %d occurrences", n, n)
	}
	if n == 0 {
		return "", 0, nil
	}
	if replaceAll {
		return strings.ReplaceAll(content, old, new), n, nil
	}
	return strings.Replace(content, old, new, 1), 1, nil
}

// eolTo 把 s 的行尾统一成 eol（CRLF 先归 LF，再换成目标行尾）。
func eolTo(s, eol string) string {
	return strings.ReplaceAll(strings.ReplaceAll(s, "\r\n", "\n"), "\n", eol)
}

// seekReplace 三档行匹配兜底：把 old/new 拆成逻辑行，FindSequence 逐档
// 定位后按行首偏移整段拼接替换。未触及区域保留原始字节（含各自行尾符），
// 替换块用文件的行尾风格（CRLF 文件探测到 \r\n 即整块用 CRLF）。
// 未命中时错误附「最接近的候选」行号（首行匹配度前 3）。
func seekReplace(content, old, new string, replaceAll bool) (string, int, string, error) {
	pat := splitLogicalLines(old)
	lines := splitLinesKeepEnds(content)
	logical := make([]string, len(lines))
	for i, l := range lines {
		logical[i] = strings.TrimRight(l, "\r\n")
	}
	// 反复定位收集全部非重叠命中（FindSequence 恒取最低档位，同输入同结果）。
	type hit struct {
		idx, tier int
	}
	var hits []hit
	for at := 0; ; {
		idx, tier := FindSequence(logical, pat, at)
		if idx < 0 {
			break
		}
		hits = append(hits, hit{idx, tier})
		at = idx + len(pat)
	}
	if len(hits) == 0 {
		hint := ""
		if cands := NearestMatches(logical, pat, 3); len(cands) > 0 {
			parts := make([]string, len(cands))
			for i, c := range cands {
				parts[i] = strconv.Itoa(c)
			}
			hint = " 三档匹配（忽略行尾/两侧空白）仍未命中；最接近的候选在第 " +
				strings.Join(parts, "、") + " 行"
		}
		return "", 0, "", fmt.Errorf(
			"old_string not found in file (0 occurrences). Re-read the file with read_file "+
				"and retry with the exact current content.%s", hint)
	}
	if len(hits) > 1 && !replaceAll {
		return "", 0, "", fmt.Errorf(
			"old_string matches %d locations under whitespace-tolerant matching; include more "+
				"surrounding context to make it unique, or pass replace_all:true to replace all %d occurrences",
			len(hits), len(hits))
	}
	// 行首偏移表：starts[i] 是第 i 行在 content 里的字节偏移。
	starts := make([]int, len(lines)+1)
	for i, l := range lines {
		starts[i+1] = starts[i] + len(l)
	}
	eol := "\n"
	if strings.Contains(content, "\r\n") {
		eol = "\r\n"
	}
	block := strings.ReplaceAll(strings.ReplaceAll(new, "\r\n", "\n"), "\n", eol)
	out := content
	// 从后往前替换，前面的偏移不受影响。
	for i := len(hits) - 1; i >= 0; i-- {
		last := hits[i].idx + len(pat) - 1
		start, end := starts[hits[i].idx], starts[last]+len(logical[last])
		out = out[:start] + block + out[end:]
	}
	note := ""
	if tier := hits[0].tier; tier > 0 {
		name := "忽略行尾空白"
		if tier == 2 {
			name = "忽略两侧空白"
		}
		note = fmt.Sprintf("（按第 %d 档[%s]定位到第 %d 行）", tier, name, hits[0].idx+1)
	}
	return out, len(hits), note, nil
}

// splitLogicalLines 把模型给的块拆成逻辑行（剥 \r 行尾；尾随空行保留，
// 它承载「删到行尾」的语义）。
func splitLogicalLines(s string) []string {
	parts := strings.Split(s, "\n")
	for i := range parts {
		parts[i] = strings.TrimSuffix(parts[i], "\r")
	}
	return parts
}

// splitLinesKeepEnds 按行拆分但保留每行行尾符（末行可能无行尾符）。
func splitLinesKeepEnds(s string) []string {
	var lines []string
	for len(s) > 0 {
		i := strings.IndexByte(s, '\n')
		if i < 0 {
			lines = append(lines, s)
			break
		}
		lines = append(lines, s[:i+1])
		s = s[i+1:]
	}
	return lines
}

// atomicWriteEncoded encodes content back to the file's original encoding and
// writes it atomically (temp file + rename), preserving the original file's
// permission bits. Missing files get UTF-8 / 0644. readFileEncoded/Encode stay
// paired here so a GB18030 or UTF-16 file is never silently re-coded.
func atomicWriteEncoded(path, content string, enc Kind) error {
	perm := os.FileMode(0o644)
	if fi, err := os.Stat(path); err == nil {
		perm = fi.Mode().Perm()
	}
	return AtomicWrite(path, Encode(content, enc), perm)
}
