package sidebarhost

import (
	"regexp"
	"strconv"
	"strings"
	"time"
)

// git 输出解析（上游 git.ts 的 parsePorcelainZ / parseStatusPorcelainV2Z /
// parseNumstat / parseWorktreeList / parseLogLines / parseBlamePorcelain 移植）。
// 全部对着 `-z` NUL 框架与单位分隔符格式解析，不依赖 locale 或颜色配置。

// lineCounts 是一条路径的行数摘要；二进制变体只有 binary:true（git 对它报 `-`/`-`，
// 根本没有行数，编一个 +0 −0 是在捏造）。
type lineCounts struct {
	Binary    bool `json:"binary,omitempty"`
	Additions *int `json:"additions,omitempty"`
	Deletions *int `json:"deletions,omitempty"`
}

// statusEntry 是一条状态行：xy 是 v1 约定的两列；staged/unstaged 两侧分开记、
// 永不相加（一个路径可以两侧都有改动，相加会把两边都看到的那一行重复计一次）。
type statusEntry struct {
	Path     string      `json:"path"`
	XY       string      `json:"xy"`
	Staged   *lineCounts `json:"staged,omitempty"`
	Unstaged *lineCounts `json:"unstaged,omitempty"`
}

type statusResult struct {
	IsRepo       bool          `json:"isRepo"`
	Branch       string        `json:"branch,omitempty"`
	Upstream     string        `json:"upstream,omitempty"`
	Ahead        *int          `json:"ahead,omitempty"`
	Behind       *int          `json:"behind,omitempty"`
	Detached     bool          `json:"detached,omitempty"`
	Operation    string        `json:"operation,omitempty"`
	Entries      []statusEntry `json:"entries"`
	Truncated    bool          `json:"truncated"`
	Root         string        `json:"root,omitempty"`
	Repositories []string      `json:"repositories"`
}

// logEntry 是一行 git log。
type logEntry struct {
	Hash     string   `json:"hash"`
	HashFull string   `json:"hashFull"`
	Parents  []string `json:"parents"`
	Subject  string   `json:"subject"`
	Author   string   `json:"author"`
	Date     string   `json:"date"`
	Refs     string   `json:"refs"`
}

// parsePorcelainZ 把 porcelain v1 -z 输出解成条目（改名/复制对折成一行）。
func parsePorcelainZ(output string) []statusEntry {
	tokens := strings.Split(output, "\x00")
	entries := []statusEntry{}
	for index := 0; index < len(tokens); {
		token := tokens[index]
		index++
		if token == "" {
			continue
		}
		xy, rest := token, ""
		if len(token) > 2 {
			xy = token[:2]
		}
		if len(token) > 3 {
			rest = token[3:]
		}
		entries = append(entries, statusEntry{Path: rest, XY: xy})
		// 改名/复制条目的下一个 NUL 字段是原路径；显示路径是文件现在的新名字。
		if xy != "" && (xy[0] == 'R' || xy[0] == 'C') && index < len(tokens) && tokens[index] != "" {
			index++
		}
	}
	return entries
}

type v2Token struct {
	meta      bool
	line      string
	xy        string
	path      string
	origin    string
	hasOrigin bool
}

// porcelainV2Tokens 走一遍 status --porcelain=v2 -z 的输出。定宽字段按个数数、
// 绝不按名字切——路径里可能有空格，第 N 个字段之后的全部是路径。被行数上限
// 截断的尾巴不成 token，走查从不因它抛错。
func porcelainV2Tokens(output string) []v2Token {
	fields := strings.Split(output, "\x00")
	tokens := []v2Token{}
	for index := 0; index < len(fields); index++ {
		field := fields[index]
		if field == "" {
			continue
		}
		switch {
		case strings.HasPrefix(field, "# "):
			tokens = append(tokens, v2Token{meta: true, line: field})
			continue
		case strings.HasPrefix(field, "? "):
			tokens = append(tokens, v2Token{xy: "??", path: field[2:]})
			continue
		case !strings.HasPrefix(field, "1 ") && !strings.HasPrefix(field, "2 ") && !strings.HasPrefix(field, "u "):
			continue
		}
		// 1 <XY> <sub> <mH> <mI> <mW> <hH> <hI> <path>              → 8 个定宽字段
		// 2 <XY> <sub> <mH> <mI> <mW> <hH> <hI> <X><score> <path>   → 9 个，下一个是原路径
		// u <XY> <sub> <m1> <m2> <m3> <mW> <h1> <h2> <h3> <path>    → 10 个
		fixed := 8
		switch {
		case strings.HasPrefix(field, "2 "):
			fixed = 9
		case strings.HasPrefix(field, "u "):
			fixed = 10
		}
		parts := strings.Split(field, " ")
		if len(parts) <= fixed {
			continue
		}
		path := strings.Join(parts[fixed:], " ")
		if path == "" {
			continue
		}
		// v2 用 `.` 表示干净的一侧；既有调用方消费的是 v1 的空格。
		token := v2Token{xy: strings.ReplaceAll(field[2:4], ".", " "), path: path}
		if strings.HasPrefix(field, "2 ") {
			if index+1 < len(fields) {
				index++
				if origin := fields[index]; origin != "" {
					token.origin = origin
					token.hasOrigin = true
				}
			}
		}
		tokens = append(tokens, token)
	}
	return tokens
}

var branchABRe = regexp.MustCompile(`^# branch\.ab \+(\d+) -(\d+)$`)

// parseStatusPorcelainV2Z 解 status --porcelain=v2 --branch -z：元数据行给出
// 分支身份、跟踪引用与 ahead/behind；文件记录沿用 v1 的 XY 约定。
func parseStatusPorcelainV2Z(output string) statusResult {
	result := statusResult{IsRepo: true, Entries: []statusEntry{}}
	for _, token := range porcelainV2Tokens(output) {
		if !token.meta {
			result.Entries = append(result.Entries, statusEntry{XY: token.xy, Path: token.path})
			continue
		}
		switch line := token.line; {
		case strings.HasPrefix(line, "# branch.head "):
			head := strings.TrimPrefix(line, "# branch.head ")
			result.Detached = head == "(detached)"
			if !result.Detached {
				result.Branch = head
			}
		case strings.HasPrefix(line, "# branch.upstream "):
			result.Upstream = strings.TrimPrefix(line, "# branch.upstream ")
		case strings.HasPrefix(line, "# branch.ab "):
			if counts := branchABRe.FindStringSubmatch(line); counts != nil {
				ahead, _ := strconv.Atoi(counts[1])
				behind, _ := strconv.Atoi(counts[2])
				result.Ahead, result.Behind = &ahead, &behind
			}
		}
	}
	return result
}

// resolveNumstatPath 把 --numstat 的一个路径字段解成文件现在的名字：普通
// （old => new）与花括号（src/{a => b}/x.ts）两种改名记法都折到新名字。
// 只有行框架的输出需要它：-z 框架下两个名字是独立的 NUL 字段，一个名字叫
// `a => b.txt` 的文件保留自己的名字。
func resolveNumstatPath(path string) string {
	arrow := strings.Index(path, " => ")
	if arrow == -1 {
		return path
	}
	if open := strings.Index(path, "{"); open != -1 && open < arrow {
		if close := strings.Index(path[arrow+4:], "}"); close != -1 {
			close += arrow + 4
			return path[:open] + path[arrow+4:close] + path[close+1:]
		}
	}
	return path[arrow+4:]
}

// parseNumstat 把一份 git diff --numstat 解成「路径 → 行数」。行框架与 -z 框架
// 都认。改名记到新路径上：那是文件现在的样子，也正是 git status 报同一条改动的
// 路径，行数因此落在面板渲染的那一行上。
func parseNumstat(output string) map[string]*lineCounts {
	counts := map[string]*lineCounts{}
	framed := strings.Contains(output, "\x00")
	separator := "\n"
	if framed {
		separator = "\x00"
	}
	records := strings.Split(output, separator)
	for index := 0; index < len(records); {
		record := records[index]
		index++
		if record == "" {
			continue
		}
		addedEnd := strings.IndexByte(record, '\t')
		deletedEnd := -1
		if addedEnd != -1 {
			if offset := strings.IndexByte(record[addedEnd+1:], '\t'); offset != -1 {
				deletedEnd = addedEnd + 1 + offset
			}
		}
		// 不是 numstat 记录（一行杂散输出，或被截断的答案）。
		if deletedEnd == -1 {
			continue
		}
		added, deleted := record[:addedEnd], record[addedEnd+1:deletedEnd]
		path := record[deletedEnd+1:]
		if framed && path == "" {
			// 改名：原路径与新名字是接下来的两个 NUL 字段。
			if index+1 >= len(records) {
				continue
			}
			path = records[index+1]
			index += 2
		} else if !framed {
			path = resolveNumstatPath(path)
		}
		if path == "" {
			continue
		}
		if added == "-" || deleted == "-" {
			counts[path] = &lineCounts{Binary: true}
			continue
		}
		additions, errAdded := strconv.Atoi(added)
		deletions, errDeleted := strconv.Atoi(deleted)
		if errAdded != nil || errDeleted != nil {
			continue
		}
		counts[path] = &lineCounts{Additions: &additions, Deletions: &deletions}
	}
	return counts
}

// worktreeRecord 是一条原始的 worktree list 记录；可修剪的检出目录已经没了，
// 不能成为可选的命令目标；锁定的检出仍可用。
type worktreeRecord struct {
	path     string
	branch   string
	locked   bool
	prunable bool
}

// parseWorktreeList 解 git worktree list --porcelain（-z 与行框架都认）。
func parseWorktreeList(output string) []worktreeRecord {
	rows := []worktreeRecord{}
	have := false
	path, branch := "", "HEAD"
	locked, prunable := false, false
	flush := func() {
		if have {
			rows = append(rows, worktreeRecord{path: path, branch: branch, locked: locked, prunable: prunable})
		}
		have, path, branch, locked, prunable = false, "", "HEAD", false, false
	}
	separator := "\n"
	if strings.Contains(output, "\x00") {
		separator = "\x00"
	}
	if !strings.HasSuffix(output, separator) {
		output += separator
	}
	for _, line := range strings.Split(output, separator) {
		switch {
		case line == "":
			flush()
		case strings.HasPrefix(line, "worktree "):
			path = strings.TrimPrefix(line, "worktree ")
			have = true
		case strings.HasPrefix(line, "branch refs/heads/"):
			branch = strings.TrimPrefix(line, "branch refs/heads/")
		case line == "locked" || strings.HasPrefix(line, "locked "):
			locked = true
		case line == "prunable" || strings.HasPrefix(line, "prunable "):
			prunable = true
		}
	}
	return rows
}

// parseLogLines 解 git log --pretty=format:%h%x1f%s%x1f%an%x1f%ai%x1f%H%x1f%D%x1f%P。
func parseLogLines(output string) []logEntry {
	rows := []logEntry{}
	for _, line := range strings.Split(output, "\n") {
		if line == "" {
			continue
		}
		parts := strings.Split(line, "\x1f")
		if len(parts) < 2 {
			continue
		}
		row := logEntry{Hash: parts[0], Subject: parts[1], Parents: []string{}}
		if len(parts) > 2 {
			row.Author = parts[2]
		}
		if len(parts) > 3 {
			row.Date = parts[3]
		}
		row.HashFull = row.Hash
		if len(parts) > 4 {
			row.HashFull = parts[4]
		}
		if len(parts) > 5 {
			row.Refs = parts[5]
		}
		if len(parts) > 6 {
			for _, parent := range strings.Split(parts[6], " ") {
				if parent != "" {
					row.Parents = append(row.Parents, parent)
				}
			}
		}
		rows = append(rows, row)
	}
	return rows
}

// blameLine 是 git blame --porcelain 的一行（编辑器悬停 blame 用）。
type blameLine struct {
	Line    int    `json:"line"`
	Hash    string `json:"hash"`
	Author  string `json:"author"`
	Date    string `json:"date"`
	Summary string `json:"summary"`
}

var (
	blameHeaderRe   = regexp.MustCompile(`^([0-9a-f]{40,64}) \d+ (\d+)(?: \d+)?$`)
	blameZoneRe     = regexp.MustCompile(`^([+-])(\d{2})(\d{2})$`)
	blameSummaryKey = "summary "
)

// isoWithOffset 把 epoch 秒加 `+HHMM`/`-HHMM` 时区格式化成 ISO 8601（带作者
// 自己的时区偏移，值不随宿主机器时区变）。
func isoWithOffset(seconds int64, timezone string) string {
	zone := blameZoneRe.FindStringSubmatch(timezone)
	if zone == nil {
		return time.Unix(seconds, 0).UTC().Format("2006-01-02T15:04:05Z")
	}
	sign := 1
	if zone[1] == "-" {
		sign = -1
	}
	hours, _ := strconv.Atoi(zone[2])
	minutes, _ := strconv.Atoi(zone[3])
	shifted := time.Unix(seconds+int64(sign*(hours*60+minutes))*60, 0)
	return shifted.UTC().Format("2006-01-02T15:04:05") + zone[1] + zone[2] + ":" + zone[3]
}

// parseBlamePorcelain 把 git blame --porcelain -L <a>,<b> 解成每个被归属的行
// 一条记录。同一提交的第二行起只重复 `<hash> <orig> <final>` 头（author/
// committer/summary 块每次运行每提交只出一次），所以元数据按哈希带下去；每条
// 记录以 `\t` 开头的内容行收尾，走查在那里恢复。未知行跳过，从不致命。
func parseBlamePorcelain(output string) []blameLine {
	rows := []blameLine{}
	seen := map[string]blameLine{}
	lines := strings.Split(output, "\n")
	index := 0
	for index < len(lines) {
		header := blameHeaderRe.FindStringSubmatch(lines[index])
		if header == nil {
			index++
			continue
		}
		hash := header[1]
		line, _ := strconv.Atoi(header[2])
		index++
		author, date, summary := "", "", ""
		for index < len(lines) && !strings.HasPrefix(lines[index], "\t") {
			text := lines[index]
			index++
			switch {
			case strings.HasPrefix(text, "author "):
				author = strings.TrimPrefix(text, "author ")
			case strings.HasPrefix(text, "author-time "):
				seconds, err := strconv.ParseInt(strings.TrimPrefix(text, "author-time "), 10, 64)
				zone := ""
				if index < len(lines) {
					if tz := strings.TrimPrefix(lines[index], "author-tz "); tz != lines[index] {
						zone = tz
					}
				}
				if err == nil {
					date = isoWithOffset(seconds, zone)
				}
			case strings.HasPrefix(text, blameSummaryKey):
				summary = strings.TrimPrefix(text, blameSummaryKey)
			}
		}
		// 这条记录的内容行；下一个头跟在它后面。
		if index < len(lines) && strings.HasPrefix(lines[index], "\t") {
			index++
		}
		if known, ok := seen[hash]; ok {
			rows = append(rows, blameLine{Line: line, Hash: hash, Author: known.Author, Date: known.Date, Summary: known.Summary})
			continue
		}
		record := blameLine{Line: line, Hash: hash, Author: author, Date: date, Summary: summary}
		seen[hash] = record
		rows = append(rows, record)
	}
	return rows
}
