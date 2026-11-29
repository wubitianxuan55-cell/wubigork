package feedback

// similar.go — 报错签名与疑似重复。
//
// 聚合只认确定性证据：同一工具 + 归一后的同一报错首行。不用向量做自动合并
// （并错了丢信息）；措辞不同但说的是同一件事的，由 Suggestions 列成「疑似重复」
// 交给用户在面板里一键并入。

import (
	"regexp"
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

var (
	sigDigits    = regexp.MustCompile(`[0-9]+`)
	sigWinPath   = regexp.MustCompile(`[A-Za-z]:[\\/][^\s"'<>|]*`)
	sigSlashPath = regexp.MustCompile(`[^\s"']*/[^\s"']*/[^\s"']*`)
	sigSpaces    = regexp.MustCompile(`\s+`)
)

// maxSigRunes 是签名里报错文本的长度上限。
const maxSigRunes = 200

// Signature 返回「同一工具同一报错」的签名。工具名或报错为空时返回空串——没有
// 确定性证据就不聚合。报错归一：全角标点折半角、路径与数字折成占位符、去掉全部
// 空白（换个文件、换个行号、中英标点混用，仍是同一个错）。
func Signature(tool, errMsg string) string {
	tool = strings.ToLower(strings.TrimSpace(tool))
	if tool == "" {
		return ""
	}
	msg := normalizeError(errMsg)
	if msg == "" {
		return ""
	}
	return tool + "\x00" + msg
}

// normalizeError 归一报错首行：NFKC 折全角、折路径与数字、转小写、去空白、截到上限。
func normalizeError(errMsg string) string {
	line := strings.TrimSpace(errMsg)
	if i := strings.IndexByte(line, '\n'); i >= 0 {
		line = line[:i]
	}
	line = norm.NFKC.String(line)
	line = sigWinPath.ReplaceAllString(line, "<path>")
	line = sigSlashPath.ReplaceAllString(line, "<path>")
	line = sigDigits.ReplaceAllString(line, "#")
	line = strings.ToLower(sigSpaces.ReplaceAllString(line, ""))
	if r := []rune(line); len(r) > maxSigRunes {
		line = string(r[:maxSigRunes])
	}
	return line
}

// Pair 是一对疑似重复的反馈。
type Pair struct {
	A     string  `json:"a"`
	B     string  `json:"b"`
	Score float64 `json:"score"`
}

// SuggestMinScore 是疑似重复的 token 重合度下限。
const SuggestMinScore = 0.5

// Suggestions 在未结反馈里找疑似重复：标题 + 正文的 token 集合 Jaccard 相似度
// ≥ minScore 的配对，相似度高的在前，至多 limit 对。token = 汉字二元组 + 英文 /
// 数字词。结果恒非 nil。
func (s *Store) Suggestions(minScore float64, limit int) []Pair {
	if minScore <= 0 {
		minScore = SuggestMinScore
	}
	if limit <= 0 {
		limit = 30
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	items := s.list(false)
	var open []Item
	for _, it := range items {
		if openStatus(it.Status) {
			open = append(open, it)
		}
	}
	toks := make([]map[string]bool, len(open))
	for i := range open {
		toks[i] = tokens(open[i].Title + "\n" + open[i].Detail)
	}
	var out []Pair
	for i := range open {
		for j := i + 1; j < len(open); j++ {
			score := jaccard(toks[i], toks[j])
			if score >= minScore {
				out = append(out, Pair{A: open[i].ID, B: open[j].ID, Score: score})
			}
		}
	}
	// 稳定序：相似度降序，并列按 ID。
	for i := 1; i < len(out); i++ {
		for j := i; j > 0; j-- {
			if out[j].Score > out[j-1].Score || out[j].Score == out[j-1].Score && out[j].A < out[j-1].A {
				out[j-1], out[j] = out[j], out[j-1]
				continue
			}
			break
		}
	}
	if len(out) > limit {
		out = out[:limit]
	}
	if out == nil {
		out = []Pair{}
	}
	return out
}

// openStatus 报告状态是否未结（未结的才值得找重复）。
func openStatus(s string) bool { return s == StatusNew || s == StatusTriaging }

// tokens 把文本切成 token 集合：汉字二元组、连续的字母数字词（≥2 字符）。
func tokens(text string) map[string]bool {
	set := map[string]bool{}
	var word strings.Builder
	var prev rune
	flush := func() {
		if word.Len() >= 2 {
			set[strings.ToLower(word.String())] = true
		}
		word.Reset()
	}
	for _, r := range strings.ToLower(text) {
		switch {
		case unicode.Is(unicode.Han, r):
			flush()
			if prev != 0 {
				set[string([]rune{prev, r})] = true
			}
			prev = r
		case unicode.IsLetter(r) || unicode.IsDigit(r) || r == '-' || r == '_':
			prev = 0
			word.WriteRune(r)
		default:
			flush()
			prev = 0
		}
	}
	flush()
	return set
}

// jaccard 是两个集合的交并比；任一为空返回 0。
func jaccard(a, b map[string]bool) float64 {
	if len(a) == 0 || len(b) == 0 {
		return 0
	}
	inter := 0
	for k := range a {
		if b[k] {
			inter++
		}
	}
	return float64(inter) / float64(len(a)+len(b)-inter)
}
