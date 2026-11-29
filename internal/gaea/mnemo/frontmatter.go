package mnemo

// frontmatter.go — 条目文件头（`---` 围栏里的「键: 值」行）的解析与序列化。
//
// 不引 YAML 库：只认单行 `键: 值`、行内列表 `键: [a, b]` 与紧随其后的
// `- 项` 多行列表。值两侧成对引号会剥掉。认不出的头行原样留着，写回时跟在已知
// 键后面——用户手加的键不会因为保存一次就丢。
//
// 写出去的形态保持合法 YAML：值里有 `: `、` #`，或以 YAML 有含义的字符起头、
// 形似数字 / 布尔时加双引号。键序固定，所以同一份条目永远写出同一串字节
// （索引指纹与旧版本比对都靠这个）。

import (
	"regexp"
	"strconv"
	"strings"
)

var fmKeyRe = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*$`)

// fmQuotedRe 是不加引号就会被 YAML 读成数字的头面。
var fmNumberLike = regexp.MustCompile(`^[-+]?(\.[0-9]+|[0-9]+(\.[0-9]*)?)([eE][-+]?[0-9]+)?$`)

// fmItem 是头里一个键连同它的原始行（多行列表连项行一起）。
type fmItem struct {
	key   string
	lines []string
}

// parsedFile 是一个文件拆开后的样子。
type parsedFile struct {
	hasFM  bool
	values map[string]string
	lists  map[string][]string
	items  []fmItem // 头里每个键的原始行：未知键写回时原样带回
	junk   []string // 认不出键的非空行（原样）
	body   string
}

func (p parsedFile) get(key string) string { return p.values[key] }

func (p parsedFile) list(key string) []string { return p.lists[key] }

// splitFrontmatter 把文件内容拆成头与正文。没有围栏、或围栏没闭合时，整份都是正文。
func splitFrontmatter(data []byte) parsedFile {
	s := strings.ReplaceAll(string(data), "\r\n", "\n")
	lines := strings.Split(s, "\n")
	out := parsedFile{values: map[string]string{}, lists: map[string][]string{}}
	if len(lines) == 0 || strings.TrimSpace(lines[0]) != "---" {
		out.body = s
		return out
	}
	end := -1
	for i := 1; i < len(lines); i++ {
		if strings.TrimSpace(lines[i]) == "---" {
			end = i
			break
		}
	}
	if end < 0 {
		out.body = s // 开了没闭合：按正文处理，不做半截解析
		return out
	}
	out.hasFM = true
	out.body = strings.Join(lines[end+1:], "\n")
	head := lines[1:end]
	for j := 0; j < len(head); {
		line := head[j]
		rawKey, val, ok := strings.Cut(line, ":")
		key := strings.ToLower(strings.TrimSpace(rawKey))
		if !ok || !fmKeyRe.MatchString(key) {
			if strings.TrimSpace(line) != "" {
				out.junk = append(out.junk, strings.TrimSpace(line))
			}
			j++
			continue
		}
		start := j
		val = strings.TrimSpace(val)
		switch {
		case strings.HasPrefix(val, "[") && strings.HasSuffix(val, "]"):
			out.lists[key] = splitList(val[1 : len(val)-1])
		case val == "":
			// 空值：紧随其后的 `- 项` 行是它的列表。
			var items []string
			for j+1 < len(head) {
				item, isItem := strings.CutPrefix(strings.TrimSpace(head[j+1]), "-")
				if !isItem {
					break
				}
				items = append(items, unquote(strings.TrimSpace(item)))
				j++
			}
			if len(items) > 0 {
				out.lists[key] = items
			}
		default:
			out.values[key] = unquote(val)
		}
		item := fmItem{key: key}
		for _, l := range head[start : j+1] {
			item.lines = append(item.lines, strings.TrimSpace(l))
		}
		out.items = append(out.items, item)
		j++
	}
	return out
}

// splitList 拆行内列表的内容（逗号分隔，项两侧引号剥掉）。
func splitList(inner string) []string {
	if strings.TrimSpace(inner) == "" {
		return nil
	}
	var out []string
	for _, part := range strings.Split(inner, ",") {
		part = unquote(strings.TrimSpace(part))
		if part != "" {
			out = append(out, part)
		}
	}
	return out
}

// unquote 剥掉成对的外层引号，并还原里面的转义。
func unquote(v string) string {
	if len(v) >= 2 {
		if v[0] == '"' && v[len(v)-1] == '"' {
			return strings.NewReplacer(`\"`, `"`, `\\`, `\`).Replace(v[1 : len(v)-1])
		}
		if v[0] == '\'' && v[len(v)-1] == '\'' {
			return strings.ReplaceAll(v[1:len(v)-1], `''`, `'`)
		}
	}
	return v
}

// fmScalar 渲染一个单行值：压成一行，必要时加引号保持合法 YAML。
func fmScalar(s string) string {
	s = oneLine(s)
	if s == "" || !fmNeedsQuote(s) {
		return s
	}
	return strconv.Quote(s)
}

func fmNeedsQuote(s string) bool {
	if strings.ContainsAny(s[:1], "-?:,[]{}#&*!|>'\"%@` ") || strings.Contains(s, ": ") || strings.Contains(s, " #") {
		return true
	}
	if fmNumberLike.MatchString(s) {
		return true
	}
	switch strings.ToLower(strings.SplitN(s, " ", 2)[0]) {
	case "true", "false", "null", "yes", "no", "on", "off", "~":
		return true
	}
	return false
}

// fmKnownKeys 是条目头里本包认的键；其余键写回时原样保留。
var fmKnownKeys = map[string]bool{
	"name": true, "title": true, "summary": true, "type": true, "mode": true, "pinned": true,
	"tags": true, "origin": true, "session": true, "created": true, "updated": true,
	"invalid_at": true, "superseded_by": true, "invalid_reason": true, "archived": true,
}

// parseEntry 从文件内容解析条目。name 是文件名（去扩展名）——它是身份，头里的
// name 只作参考。
func parseEntry(data []byte, name string) Entry {
	p := splitFrontmatter(data)
	e := Entry{
		Name:          name,
		Title:         oneLine(p.get("title")),
		Summary:       oneLine(p.get("summary")),
		Body:          strings.Trim(p.body, "\n"),
		Type:          NormalizeType(p.get("type")),
		Mode:          NormalizeMode(p.get("mode")),
		Pinned:        isTruthy(p.get("pinned")),
		Tags:          p.list("tags"),
		Origin:        NormalizeOrigin(p.get("origin")),
		Session:       oneLine(p.get("session")),
		Created:       parseTime(p.get("created")),
		Updated:       parseTime(p.get("updated")),
		InvalidAt:     parseTime(p.get("invalid_at")),
		SupersededBy:  NormalizeName(p.get("superseded_by")),
		InvalidReason: oneLine(p.get("invalid_reason")),
		ArchivedAt:    parseTime(p.get("archived")),
	}
	for _, it := range p.items {
		if !fmKnownKeys[it.key] {
			e.extra = append(e.extra, it.lines...)
		}
	}
	e.extra = append(e.extra, p.junk...)
	e.Tags = cleanTags(e.Tags)
	if e.Updated.IsZero() {
		e.Updated = e.Created
	}
	if e.Created.IsZero() {
		e.Created = e.Updated
	}
	return e
}

func isTruthy(s string) bool {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "true", "yes", "on", "1":
		return true
	}
	return false
}

var tagBadRe = regexp.MustCompile(`[,[]'"\\\r\n]`)

// cleanTags 清洗标签：压成单行、去掉会破坏行内列表的字符、去重、限个数。
func cleanTags(tags []string) []string {
	var out []string
	for _, t := range tags {
		t = strings.TrimSpace(tagBadRe.ReplaceAllString(strings.ReplaceAll(t, "\n", " "), ""))
		t = strings.TrimLeft(t, "-?:,[]{}#&*!|>'\"%@` \t")
		if t == "" || containsString(out, t) {
			continue
		}
		out = append(out, t)
		if len(out) >= maxTags {
			break
		}
	}
	return out
}

// maxTags 是单条记忆的标签数上限。
const maxTags = 20

// renderEntryFile 把条目写成文件内容（键序固定，同一份条目同一串字节）。
func renderEntryFile(e *Entry) []byte {
	var b strings.Builder
	b.WriteString("---\n")
	fmKey(&b, "name", e.Name)
	fmKey(&b, "title", e.Title)
	fmKey(&b, "summary", e.Summary)
	fmKey(&b, "type", e.Type)
	if e.Mode != "" {
		fmKey(&b, "mode", e.Mode)
	}
	if e.Pinned {
		b.WriteString("pinned: true\n")
	}
	if len(e.Tags) > 0 {
		b.WriteString("tags: [" + strings.Join(e.Tags, ", ") + "]\n")
	}
	fmKey(&b, "origin", e.Origin)
	if e.Session != "" {
		fmKey(&b, "session", e.Session)
	}
	fmKey(&b, "created", fmtTime(e.Created))
	fmKey(&b, "updated", fmtTime(e.Updated))
	if !e.InvalidAt.IsZero() {
		fmKey(&b, "invalid_at", fmtTime(e.InvalidAt))
	}
	if e.SupersededBy != "" {
		fmKey(&b, "superseded_by", e.SupersededBy)
	}
	if e.InvalidReason != "" {
		fmKey(&b, "invalid_reason", e.InvalidReason)
	}
	if !e.ArchivedAt.IsZero() {
		fmKey(&b, "archived", fmtTime(e.ArchivedAt))
	}
	for _, line := range e.extra {
		b.WriteString(line + "\n")
	}
	b.WriteString("---\n")
	body := strings.Trim(e.Body, "\n")
	if body != "" {
		b.WriteString(body + "\n")
	}
	return []byte(b.String())
}

func fmKey(b *strings.Builder, key, val string) {
	b.WriteString(key + ": " + fmScalar(val) + "\n")
}
