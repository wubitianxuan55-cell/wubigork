// readonly_command.go — 发布边界的事后归因（2026-11-30 太化南厂反馈分诊）。
//
// 发布边界靠「命令前后的 size/mtime 快照」发现正式件被写，但分不清是谁写的。
// 实弹：用户刚手改完交付件让代理同步，代理下一条命令是纯只读的 openpyxl 核对
// （load_workbook + print），那一两秒里用户正好保存——守卫把用户的手改件当成
// 「bash 越界改写」搬进了隔离区，exports 里那份没了。
//
// commandReadOnly 判一条命令文本是否「不可能写 durable 件」。只在有把握时回
// true，拿不准一律回 false（守卫行为不变）。判据三层：
//   - 骨架层：去掉 heredoc 正文与引号内容后的 shell 命令行里，每个简单命令的
//     头必须是无参数也只读的命令；出现重定向写（>/dev/null 与句柄复制除外）、
//     sed -i、awk -i、find -delete/-exec、sort -o 这类会写文件的用法即不算；
//     引号里的 $(…) 与反引号替换会真的执行，取出内层递归判；
//   - 内联脚本：python / node 的 -c 与 heredoc 正文不得出现写文件、起子进程、
//     动态执行的 API，import 的顶层模块必须都在只读安全名单里；
//   - 看不到内容的东西（python x.py、node x.js、source、xargs、git、npm …）
//     一律不算只读。
package builtin

import "strings"

// heredocMark splitHeredocs 把「<< 结束符」整体换成的占位记号。
const heredocMark = "«heredoc»"

// readOnlyShellCommands 骨架里允许出现的命令头。只收「不带特殊参数就只读」的；
// cp / mv / rm / touch / mkdir / tee / xargs / source 这类不收。
var readOnlyShellCommands = map[string]bool{
	"awk": true, "basename": true, "cat": true, "cd": true, "cksum": true, "column": true,
	"comm": true, "cmp": true, "cut": true, "date": true, "df": true, "diff": true,
	"dir": true, "dirname": true, "du": true, "echo": true, "env": true, "expr": true,
	"false": true, "file": true, "find": true, "grep": true, "egrep": true, "fgrep": true,
	"rg": true, "head": true, "hostname": true, "iconv": true, "id": true, "join": true,
	"jq": true, "ls": true, "md5sum": true, "nl": true, "nproc": true, "od": true,
	"printenv": true, "printf": true, "ps": true, "pwd": true, "pushd": true, "popd": true,
	"readlink": true, "realpath": true, "rev": true, "seq": true, "sed": true,
	"sha1sum": true, "sha256sum": true, "sha512sum": true, "shuf": true, "sleep": true,
	"sort": true, "stat": true, "strings": true, "tail": true, "tac": true,
	"tasklist": true, "test": true, "time": true, "tr": true, "true": true, "tree": true,
	"type": true, "uname": true, "uniq": true, "uptime": true, "wc": true, "where": true,
	"which": true, "whoami": true, "cygpath": true, "numfmt": true, "xxd": true,
	"base64": true, "bc": true, "cal": true, "free": true, "groups": true, "hexdump": true,
	"fold": true, "fmt": true, "expand": true, "unexpand": true, "paste": true, "sum": true,
	"yes": true,
}

// shellPrefixKeywords 命令头之前的前缀关键字：跳过后再找命令头。
var shellPrefixKeywords = map[string]bool{
	"time": true, "nohup": true, "command": true, "builtin": true, "exec": true,
	"env": true, "nice": true,
}

// shellStructuralKeywords shell 结构关键字：这些「简单命令」不执行外部程序，整句跳过
// （它们包裹的真正命令会被切成独立的小段另行判定）。
var shellStructuralKeywords = map[string]bool{
	"if": true, "then": true, "else": true, "elif": true, "fi": true, "for": true,
	"while": true, "until": true, "do": true, "done": true, "case": true, "esac": true,
	"select": true, "in": true, "function": true, "[": true, "[[": true, "((": true,
	"declare": true, "typeset": true, "local": true, "export": true, "readonly": true,
	"set": true, "unset": true, "shift": true, "trap": true, "return": true, "exit": true,
	"break": true, "continue": true, ":": true, "!": true,
}

// 内联脚本语言：python / node；shell 表示 heredoc 正文本身是 shell，data 表示正文
// 只是喂给只读命令的数据。
const (
	langPython = "python"
	langNode   = "node"
	langShell  = "shell"
	langData   = "data"
)

func interpreterOf(head string) (lang string, isInterp bool) {
	lower := strings.ToLower(head)
	switch {
	case lower == "python" || lower == "py" || strings.HasPrefix(lower, "python3"):
		return langPython, true
	case lower == "node" || lower == "nodejs":
		return langNode, true
	}
	return "", false
}

// commandReadOnly 判一条 bash 命令文本是否不可能写 durable 件。
func commandReadOnly(cmd string) bool {
	if strings.TrimSpace(cmd) == "" {
		return false
	}
	skel, bodies, ok := splitHeredocs(cmd)
	if !ok {
		return false
	}
	langs, ok := shellSkeletonReadOnly(skel)
	if !ok {
		return false
	}
	for _, b := range bodies {
		switch b.lang {
		case langData: // 喂给 cat / sort / jq … 的数据，不是代码
		case langShell:
			if !commandReadOnly(b.code) {
				return false
			}
		case langPython, langNode:
			langs[b.lang] = true
		default:
			return false
		}
	}
	for lang := range langs {
		switch lang {
		case langPython:
			if !pythonInlineReadOnly(cmd) {
				return false
			}
		case langNode:
			if !nodeInlineReadOnly(cmd) {
				return false
			}
		}
	}
	return true
}

// heredocBody 一段 heredoc 正文与它的消费方语言。
type heredocBody struct {
	lang string
	code string
}

// splitHeredocs 把 heredoc 正文从命令里摘出来：骨架里「<< 结束符」换成 heredocMark，
// 正文按消费方归类返回。一行起多个 heredoc、结束符找不到、消费方看不懂，都回
// ok=false（保守：不判只读）。
func splitHeredocs(cmd string) (string, []heredocBody, bool) {
	lines := strings.Split(cmd, "\n")
	var skel []string
	var bodies []heredocBody
	for i := 0; i < len(lines); i++ {
		line := lines[i]
		start, end, delim, dash, ok := parseHeredocStart(line)
		if !ok {
			skel = append(skel, line)
			continue
		}
		lang, langOK := heredocLang(heredocConsumer(line[:start]))
		if !langOK {
			return "", nil, false
		}
		var body []string
		j := i + 1
		for ; j < len(lines); j++ {
			l := strings.TrimRight(lines[j], "\r")
			if dash {
				l = strings.TrimLeft(l, "\t")
			}
			if l == delim {
				break
			}
			body = append(body, lines[j])
		}
		if j >= len(lines) {
			return "", nil, false
		}
		bodies = append(bodies, heredocBody{lang: lang, code: strings.Join(body, "\n")})
		skel = append(skel, line[:start]+heredocMark+line[end:])
		i = j
	}
	return strings.Join(skel, "\n"), bodies, true
}

// parseHeredocStart 在一行里找 heredoc 起点：返回 "<<" 的位置、结束符之后的
// 位置、结束符、是否 <<-（正文可带制表符缩进）。
func parseHeredocStart(line string) (start, end int, delim string, dash, ok bool) {
	quote := byte(0)
	for i := 0; i < len(line); i++ {
		c := line[i]
		if quote != 0 {
			if c == '\\' && quote == '"' && i+1 < len(line) {
				i++
			} else if c == quote {
				quote = 0
			}
			continue
		}
		switch {
		case c == '\'' || c == '"':
			quote = c
		case c == '<' && i+2 < len(line) && line[i+1] == '<' && line[i+2] == '<':
			i += 2 // here-string：喂一段文本，不是 heredoc
		case c == '<' && i+1 < len(line) && line[i+1] == '<':
			if ok {
				return 0, 0, "", false, false // 一行多个 heredoc：不支持
			}
			j := i + 2
			if j < len(line) && line[j] == '-' {
				dash = true
				j++
			}
			for j < len(line) && (line[j] == ' ' || line[j] == '\t') {
				j++
			}
			q := byte(0)
			if j < len(line) && (line[j] == '\'' || line[j] == '"') {
				q = line[j]
				j++
			}
			k := j
			for k < len(line) && isIdentByte(line[k]) {
				k++
			}
			if k == j || !isIdentStart(line[j]) {
				i = k // 「<< 3」之类的位移：不是 heredoc
				continue
			}
			delimEnd := k
			if q != 0 {
				if k >= len(line) || line[k] != q {
					return 0, 0, "", false, false
				}
				delimEnd = k
				k++
			}
			start, end, delim, ok = i, k, line[j:delimEnd], true
			i = k
		}
	}
	return
}

func isIdentStart(c byte) bool {
	return c == '_' || c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z'
}

func isIdentByte(c byte) bool {
	return isIdentStart(c) || c >= '0' && c <= '9'
}

// heredocConsumer 找启动 heredoc 的那条简单命令的命令头（prefix 是 "<<" 之前的
// 同行文本）。
func heredocConsumer(prefix string) string {
	parts := strings.FieldsFunc(prefix, func(r rune) bool {
		return r == ';' || r == '|' || r == '&' || r == '(' || r == ')' || r == '`'
	})
	if len(parts) == 0 {
		return ""
	}
	toks := strings.Fields(parts[len(parts)-1])
	idx := 0
	for idx < len(toks) && (isAssignment(toks[idx]) || shellPrefixKeywords[strings.ToLower(toks[idx])]) {
		idx++
	}
	if idx >= len(toks) {
		return ""
	}
	return strings.Trim(toks[idx], "{}")
}

// heredocLang 消费方决定正文是什么：解释器 → 代码；只读命令 → 数据。
func heredocLang(consumer string) (string, bool) {
	if consumer == "" {
		return "", false
	}
	if lang, ok := interpreterOf(consumer); ok {
		return lang, true
	}
	switch strings.ToLower(consumer) {
	case "bash", "sh", "zsh", "dash", "ksh":
		return langShell, true
	}
	if readOnlyShellCommands[strings.ToLower(consumer)] {
		return langData, true
	}
	return "", false
}

func isAssignment(tok string) bool {
	i := strings.IndexByte(tok, '=')
	return i > 0 && isIdentStart(tok[0]) && !strings.ContainsAny(tok[:i], "-$.") &&
		isIdentBytes(tok[1:i])
}

func isIdentBytes(s string) bool {
	for i := 0; i < len(s); i++ {
		if !isIdentByte(s[i]) {
			return false
		}
	}
	return true
}

// shellSkeletonReadOnly 判骨架（已去掉 heredoc 正文）：没有重定向写，每个简单命令
// 的头都是只读命令，引号里的命令替换内层也只读。返回用到的内联脚本语言集合；
// ok=false 表示不算只读。
func shellSkeletonReadOnly(skel string) (langs map[string]bool, ok bool) {
	langs = map[string]bool{}
	scan := scanShell(skel)
	if scan.redirectsToFile || scan.nestedWrites {
		return nil, false
	}
	for _, toks := range scan.cmds {
		idx := 0
		for idx < len(toks) && (isAssignment(toks[idx]) || shellPrefixKeywords[strings.ToLower(toks[idx])]) {
			idx++
		}
		if idx >= len(toks) {
			continue
		}
		head := strings.Trim(strings.ToLower(toks[idx]), "{}")
		args := toks[idx+1:]
		if shellStructuralKeywords[head] {
			continue
		}
		if lang, isInterp := interpreterOf(head); isInterp {
			if !inlineInvocation(args) {
				return nil, false // python x.py / -m 模块：看不到内容
			}
			langs[lang] = true
			continue
		}
		if !readOnlyShellCommands[head] || commandWritesByFlag(head, args) {
			return nil, false
		}
	}
	return langs, true
}

// inlineInvocation 解释器是不是内联形态：-c / -e、单个 -（读标准输入）、heredoc。
// 输入重定向（< 脚本文件）等于执行看不到内容的脚本，不算。
func inlineInvocation(args []string) bool {
	hasCode := false
	for _, a := range args {
		if a == "-c" || a == "-e" || a == "--eval" {
			hasCode = true // 代码就在参数里；标准输入重定向只是喂数据
		}
	}
	if !hasCode {
		for _, a := range args {
			if strings.HasPrefix(a, "<") {
				return false // 标准输入喂的是脚本文件：看不到内容
			}
		}
	}
	first := ""
	for _, a := range args {
		if a == heredocMark {
			return first == "" // heredoc 之前不能还有脚本文件名
		}
		if strings.HasPrefix(a, "-") {
			if a == "-" || a == "-c" || a == "-e" || a == "--eval" {
				return true
			}
			continue
		}
		if first == "" {
			first = a
		}
	}
	return first == ""
}

// commandWritesByFlag 只读命令带上了会写文件的参数。sed / awk 另收程序体交
// scriptProgramWrites 判。
func commandWritesByFlag(head string, args []string) bool {
	program := ""
	for i := 0; i < len(args); i++ {
		a := args[i]
		switch head {
		case "sed":
			switch {
			case strings.HasPrefix(a, "-i") || a == "--in-place" || a == "-f" || a == "--file":
				return true // 原地改写 / 程序在文件里
			case (a == "-e" || a == "--expression") && i+1 < len(args):
				program += " " + args[i+1]
				i++
			case strings.HasPrefix(a, "-"):
			default:
				program += " " + a // 第一个非选项参数是程序体
			}
		case "awk":
			switch {
			case a == "-f" || a == "--file":
				return true
			case (a == "-e" || a == "--source") && i+1 < len(args):
				program += " " + args[i+1]
				i++
			case (a == "-F" || a == "-v" || a == "--field-separator" || a == "--assign") && i+1 < len(args):
				i++ // 选项值是单独一个参数
			case strings.HasPrefix(a, "-"):
			default:
				program += " " + a
			}
		case "find":
			switch a {
			case "-delete", "-exec", "-execdir", "-ok", "-okdir", "-fprint", "-fprint0", "-fls", "-fprintf":
				return true
			}
		case "sort", "shuf", "iconv":
			if strings.HasPrefix(a, "-o") || a == "--output" {
				return true
			}
		case "date":
			if a == "-s" || a == "--set" {
				return true
			}
		}
	}
	return program != "" && scriptProgramWrites(head, program)
}

// scriptProgramWrites sed / awk 的程序体里有没有写文件 / 执行命令的语法。
// awk：print > 文件、print | 命令、system()、getline（可接命令）；sed：w 写文件
// 命令、e 执行命令。按子串判得粗——宁可把只读程序判成可能写。
func scriptProgramWrites(head, program string) bool {
	markers := []string{"w ", "w;", ";e", " e ", "/e", "exec", "system"}
	if head == "awk" {
		markers = []string{">", "|", "system", "getline", "close("}
	}
	for _, m := range markers {
		if strings.Contains(program, m) {
			return true
		}
	}
	return false
}

// shellScan 骨架扫描结果。
type shellScan struct {
	cmds            [][]string // 简单命令，每个是一串去引号内容的记号
	redirectsToFile bool       // 出现了写文件的重定向
	nestedWrites    bool       // 引号里的命令替换内层不是只读命令
}

// scanShell 按分隔符（换行 ; | & 括号 花括号）把骨架切成简单命令；引号里的内容
// 丢弃（只留「这里有一段引号」这个事实）；# 注释丢到行尾。
func scanShell(s string) shellScan {
	var out shellScan
	var cur []string
	var tok strings.Builder
	inTok := false
	quote := byte(0)
	lastNonSpace := byte(0)
	flushTok := func() {
		if inTok {
			cur = append(cur, tok.String())
			tok.Reset()
			inTok = false
		}
	}
	flushCmd := func() {
		flushTok()
		if len(cur) > 0 {
			out.cmds = append(out.cmds, cur)
			cur = nil
		}
	}
	i := 0
	for i < len(s) {
		c := s[i]
		if quote != 0 {
			switch {
			case c == '\\' && quote == '"' && i+1 < len(s):
				tok.WriteByte(s[i+1])
				inTok = true
				i += 2
			case c == quote:
				quote = 0
				i++
			case quote == '"' && c == '$' && i+1 < len(s) && s[i+1] == '(':
				// 引号里的 $(…) 会真的执行：取出内层递归判。$((…)) 是算术，不执行。
				if i+2 < len(s) && s[i+2] == '(' {
					j := strings.Index(s[i+3:], "))")
					if j < 0 {
						out.nestedWrites = true
						return out
					}
					i += 3 + j + 2
					continue
				}
				end := matchParen(s, i+1)
				if end < 0 {
					out.nestedWrites = true
					return out
				}
				if !commandReadOnly(s[i+2 : end]) {
					out.nestedWrites = true
				}
				inTok = true
				i = end + 1
			case quote == '"' && c == '`':
				end := strings.IndexByte(s[i+1:], '`')
				if end < 0 {
					out.nestedWrites = true
					return out
				}
				if !commandReadOnly(s[i+1 : i+1+end]) {
					out.nestedWrites = true
				}
				inTok = true
				i += 2 + end
			default:
				// 引号内容留在记号里（sed / awk 的程序体要查有没有写命令；空格不切分）。
				if c != ' ' && c != '\t' && c != '\n' {
					lastNonSpace = c
				}
				tok.WriteByte(c)
				inTok = true
				i++
			}
			continue
		}
		switch {
		case c == '\'' || c == '"':
			quote = c
			inTok = true
			i++
		case c == '\\' && i+1 < len(s):
			tok.WriteByte(s[i+1])
			inTok = true
			i += 2
		case c == '#' && !inTok:
			flushCmd()
			for i < len(s) && s[i] != '\n' {
				i++
			}
		case c == '$' && i+2 < len(s) && s[i+1] == '(' && s[i+2] == '(':
			// 算术展开 $((…))：不执行命令，里面的 > 是比较。
			j := strings.Index(s[i+3:], "))")
			if j < 0 {
				out.redirectsToFile = true
				return out
			}
			i += 3 + j + 2
		case c == '`':
			// 反引号命令替换：内层递归判。
			end := strings.IndexByte(s[i+1:], '`')
			if end < 0 {
				out.nestedWrites = true
				return out
			}
			if !commandReadOnly(s[i+1 : i+1+end]) {
				out.nestedWrites = true
			}
			flushCmd()
			i += 2 + end
		case c == '\n' || c == ';' || c == '(' || c == ')' || c == '{' || c == '}':
			flushCmd()
			i++
		case c == '|' || c == '&':
			flushCmd()
			i++
			if i < len(s) && s[i] == c {
				i++
			}
		case c == ' ' || c == '\t' || c == '\r':
			flushTok()
			i++
		case c == '>':
			flushTok()
			i++
			for i < len(s) && s[i] == '>' {
				i++
			}
			// cat a 2>&1 / … >&2 是句柄复制；>& 文件、> 文件、>> 文件都是写。
			dup := lastNonSpace == '&'
			for i < len(s) && (s[i] == ' ' || s[i] == '\t') {
				i++
			}
			if i < len(s) && s[i] == '&' {
				i++
				dup = true
			}
			j := i
			for j < len(s) && !strings.ContainsRune(" \t\r\n;|&(){}", rune(s[j])) {
				j++
			}
			target := s[i:j]
			if target != "/dev/null" && target != "nul" &&
				!(dup && (target == "" || target == "-" || allDigits(target))) {
				out.redirectsToFile = true
			}
			i = j
			lastNonSpace = 0
		default:
			tok.WriteByte(c)
			inTok = true
			lastNonSpace = c
			i++
		}
	}
	flushCmd()
	return out
}

// matchParen 从 open（'(' 的位置）起找配对的 ')'，引号与嵌套括号都算进去。
func matchParen(s string, open int) int {
	depth := 0
	quote := byte(0)
	for i := open; i < len(s); i++ {
		c := s[i]
		if quote != 0 {
			if c == '\\' && quote == '"' && i+1 < len(s) {
				i++
			} else if c == quote {
				quote = 0
			}
			continue
		}
		switch c {
		case '\'', '"':
			quote = c
		case '(':
			depth++
		case ')':
			depth--
			if depth == 0 {
				return i
			}
		}
	}
	return -1
}

func allDigits(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}

// pythonWriteMarkers 内联 Python 里一出现就不算只读的记号：写文件、起子进程、
// 动态执行。按子串判，宁可误判成「可能写」。
var pythonWriteMarkers = []string{
	"save(", "savez", "savetxt(", "imwrite(", "save_workbook(", "memmap(",
	"write_text(", "write_bytes(", ".write(", ".writelines(", ".mkdir(", ".unlink(",
	".rmdir(", ".touch(", ".symlink_to(", ".utime(", ".rename(",
	"shutil", "subprocess", "os.system(", "os.popen(", "os.exec", "os.spawn",
	"os.remove(", "os.unlink(", "os.rename(", "os.replaces(", "os.rmdir(", "os.mkdir(",
	"os.makedirs(", "os.truncate(", "os.link(", "os.symlink(", "os.utime(",
	"exec(", "eval(", "__import__", "importlib", "getattr(", "setattr(",
	"globals()", "ctypes", "pickle", "shelve", "sqlite3", "dbm", "dump(",
	"ExcelWriter(", "HDFStore(", "ZipFile(", "urlretrieve(", "Popen(", "xlwings",
	"win32com", "Dispatch(", "xlsxwriter", "xlwt", "threading", "multiprocessing",
	"asyncio", "runpy", "webbrowser", "tempfile", "breakpoint(", "__getattribute__",
	"__globals__", "__subclasses__",
}

// pandasReadonlyTo pandas 里只读的 .to_xxx 方法；其余 .to_xxx 都是导出写文件。
var pandasReadonlyTo = map[string]bool{
	"to_dict": true, "to_string": true, "to_list": true, "to_numpy": true,
	"to_records": true, "to_frame": true, "to_timestamp": true, "to_datetime": true,
}

// safePythonModules 内联 Python 允许 import 的顶层模块。名单外的（本地模块、
// 第三方写库）一概视为看不到内容的代码。
var safePythonModules = map[string]bool{
	"openpyxl": true, "pandas": true, "pd": true, "numpy": true, "np": true, "json": true,
	"re": true, "os": true, "sys": true, "math": true, "collections": true,
	"itertools": true, "datetime": true, "time": true, "pathlib": true, "io": true,
	"csv": true, "statistics": true, "decimal": true, "fractions": true, "glob": true,
	"fnmatch": true, "typing": true, "dataclasses": true, "functools": true, "hashlib": true,
	"xlrd": true, "chardet": true, "charset_normalizer": true, "codecs": true,
	"unicodedata": true, "textwrap": true, "copy": true, "operator": true, "string": true,
	"random": true, "binascii": true, "base64": true, "struct": true, "hmac": true,
	"uuid": true, "calendar": true, "locale": true, "pprint": true, "warnings": true,
	"traceback": true, "numbers": true, "abc": true, "enum": true, "types": true,
	"zlib": true, "gzip": true, "bz2": true, "lzma": true, "tabulate": true,
	"prettytable": true,
}

// pythonInlineReadOnly 内联 Python 代码（连同整条命令文本）没有写操作。
func pythonInlineReadOnly(text string) bool {
	for _, m := range pythonWriteMarkers {
		if strings.Contains(text, m) {
			return false
		}
	}
	if !pythonOpenModesReadOnly(text) || !pythonImportsSafe(text) ||
		pandasToWrites(text) || pathReplaceWrites(text) || bareCallWrites(text) {
		return false
	}
	return true
}

// bareCallWrites 不带点的内置调用：compile( / breakpoint( 这类能编译执行代码、
// 起调试器的。re.compile 是只读的，带点的不算。
func bareCallWrites(text string) bool {
	for _, name := range []string{"compile(", "breakpoint("} {
		for i := 0; ; {
			j := strings.Index(text[i:], name)
			if j < 0 {
				break
			}
			j += i
			if j == 0 || (!isIdentByte(text[j-1]) && text[j-1] != '.') {
				return true
			}
			i = j + 1
		}
	}
	return false
}

// pandasToWrites .to_xxx 里出现导出类方法（to_csv / to_excel …）。
func pandasToWrites(text string) bool {
	for i := 0; ; {
		j := strings.Index(text[i:], ".to_")
		if j < 0 {
			return false
		}
		j += i
		k := j + 1
		for k < len(text) && isIdentByte(text[k]) {
			k++
		}
		name := text[j+1 : k]
		if !pandasReadonlyTo[name] && k < len(text) && text[k] == '(' {
			return true
		}
		i = k
	}
}

// pathReplaceWrites Path.replace(目标) 只有一个参数（改名写盘）；str.replace
// 至少两个参数，不算。
func pathReplaceWrites(text string) bool {
	for i := 0; ; {
		j := strings.Index(text[i:], ".replace(")
		if j < 0 {
			return false
		}
		j += i
		end := matchParen(text, j+len(".replace"))
		if end < 0 {
			return true
		}
		if !strings.Contains(text[j+len(".replace("):end], ",") {
			return true
		}
		i = end
	}
}

// pythonOpenModesReadOnly open(...) 的模式参数里没有 w / a / x / +。
func pythonOpenModesReadOnly(text string) bool {
	for i := 0; ; {
		j := strings.Index(text[i:], "open(")
		if j < 0 {
			return true
		}
		j += i
		end := matchParen(text, j+len("open"))
		if end < 0 {
			return false
		}
		if quotedShortTokenHas(text[j:end], "wax+") {
			return false
		}
		i = end
	}
}

// quotedShortTokenHas 报告 s 里有没有「不超过 3 个字符、且含这些字母」的引号串
// ——文件打开模式 'w' 'rb+' 'wt' 之类。文件名不会只有两三个字母，不会误伤。
func quotedShortTokenHas(s, letters string) bool {
	for i := 0; i < len(s); i++ {
		if s[i] != '\'' && s[i] != '"' {
			continue
		}
		q := s[i]
		j := i + 1
		for j < len(s) && s[j] != q {
			j++
		}
		if j >= len(s) {
			return false // 引号没闭合：判不准，按可能写处理
		}
		if inner := s[i+1 : j]; len(inner) <= 3 && strings.ContainsAny(inner, letters) {
			return true
		}
		i = j
	}
	return false
}

// pythonImportsSafe 文本里 import / from … import 的顶层模块都在安全名单。
func pythonImportsSafe(text string) bool {
	words := strings.FieldsFunc(text, func(r rune) bool { return r == ' ' || r == '\t' || r == ';' })
	skip := map[int]bool{}
	for i := 0; i < len(words); i++ {
		w := strings.Trim(words[i], "\"'")
		if w == "from" {
			if i+2 < len(words) && strings.Trim(words[i+2], "\"'") == "import" {
				skip[i+2] = true // from a import b：import 归这条语句，不另算
				if !safePythonModules[topModule(words[i+1])] {
					return false
				}
			}
			continue
		}
		if w != "import" || skip[i] || i+1 >= len(words) {
			continue
		}
		if !safePythonModules[topModule(words[i+1])] {
			return false
		}
		// 同一句里逗号续写的模块：import a, b as c, d
		for j := i + 1; j < len(words) && strings.HasSuffix(words[j], ","); j++ {
			if j+1 < len(words) && !safePythonModules[topModule(words[j+1])] {
				return false
			}
		}
	}
	return true
}

func topModule(w string) string {
	w = strings.Trim(w, ",;\"'")
	if i := strings.IndexByte(w, '.'); i >= 0 {
		return w[:i]
	}
	return w
}

// nodeWriteMarkers 内联 JS/Node 里一出现就不算只读的记号。
var nodeWriteMarkers = []string{
	"fs.", "fs)", "'fs'", `"fs"`, "child_process", "writeFile", "appendFile", "mkdir",
	"unlink", "rename", "rmSync", "rmdir", "copyFile", "createWriteStream", "execSync",
	"spawn", "eval(", "Function(", "process.binding", "import ",
}

func nodeInlineReadOnly(text string) bool {
	for _, m := range nodeWriteMarkers {
		if strings.Contains(text, m) {
			return false
		}
	}
	return true
}
