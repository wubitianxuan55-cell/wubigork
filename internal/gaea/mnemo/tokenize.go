package mnemo

// tokenize.go — 汉字二元组分词（口径照 Nebula Memory，MIT；调研文档 §2.6）。
//
// 中文没有第三方分词词典时，用「连续汉字二元组 + ≤4 字整词 + 单字兜底 + 英文
// 数字词」。二元组保留词序信息；停用过滤同时按单字和双字词两个粒度做，避免
// 「的了吗呢」污染索引。这里的 token 直接喂给 SQLite FTS5（空格分隔，unicode61
// 不再切分），排序交给内置 bm25——本包不写打分公式。
//
// 全部是纯函数，不碰磁盘。

import (
	"regexp"
	"strings"

	"golang.org/x/text/unicode/norm"
)

// 单字停用字。
var stopChar = runeSet("的了吗呢吧啊我你他她它是在有和就不都一个上也很到说要去会着没看好自己这那什么怎么呀哦嗯哈嘛呗被把给对与及或而但却还又再才已经过得地之其此该每各些样能让从向")

// 双字以上停用词。
var stopword = map[string]bool{
	"没有": true, "一个": true, "什么": true, "怎么": true, "自己": true, "这个": true, "那个": true, "哪个": true,
	"这些": true, "那些": true, "我们": true, "你们": true, "他们": true, "她们": true, "它们": true, "咱们": true,
	"大家": true, "别人": true, "就是": true, "不是": true, "还是": true, "也是": true, "都是": true, "但是": true,
	"因为": true, "所以": true, "如果": true, "虽然": true, "然后": true, "而且": true, "并且": true, "或者": true,
	"可以": true, "可能": true, "应该": true, "需要": true, "必须": true, "已经": true, "正在": true, "这样": true,
	"那样": true, "怎么样": true, "为什么": true, "是不是": true, "有没有": true, "一下": true, "一点": true,
	"一些": true, "一样": true, "一起": true, "一直": true, "一定": true, "一般": true, "一边": true, "时候": true,
	"现在": true, "刚才": true, "马上": true, "立刻": true, "突然": true, "终于": true, "其实": true, "当然": true,
	"知道": true, "觉得": true, "认为": true, "感觉": true, "希望": true, "打算": true, "准备": true, "开始": true,
	"结束": true, "东西": true, "事情": true, "地方": true, "方面": true, "问题": true, "情况": true, "样子": true,
	"意思": true, "好的": true, "好吧": true, "行吧": true, "谢谢": true, "你好": true, "您好": true, "再见": true,
	"拜拜": true, "非常": true, "特别": true, "十分": true, "比较": true, "有点": true, "真的": true, "确实": true,
}

// 以这些字起头的二元组基本都是噪音（「么人」「哈啊」）。
var edgeNoise = runeSet("么什怎哪谁哈啊哦嗯呀嘛吧呢吗")

// 结构助词：以它们收尾的二元组是短语而不是词。
var particle = runeSet("的了吗呢吧啊着过")

// 英文虚词。
var asciiStop = map[string]bool{
	"a": true, "i": true, "an": true, "the": true, "of": true, "to": true, "is": true, "it": true,
	"and": true, "or": true, "in": true, "on": true, "at": true, "by": true, "be": true, "as": true,
	"my": true, "me": true, "we": true, "us": true, "do": true,
}

var (
	reASCIIWord = regexp.MustCompile(`[a-z0-9]+`)
	reCJKRun    = regexp.MustCompile(`[\p{Han}]+`)
)

// isRepeated 报告整段是不是同一个字叠出来的（「哈哈哈哈」不算一个词）。
func isRepeated(run []rune) bool {
	for _, r := range run[1:] {
		if r != run[0] {
			return false
		}
	}
	return true
}

func runeSet(s string) map[rune]bool {
	out := make(map[rune]bool, len(s))
	for _, r := range s {
		out[r] = true
	}
	return out
}

// isStopBigram 报告一个汉字二元组是否该丢：整词命中停用词、以疑问语气字起头、
// 以结构助词收尾、或两个字都是停用字。只丢「双停用字」是为了保住「上网」
// 「下午」这类以虚词起头的实义词。
func isStopBigram(a, b rune) bool {
	if stopword[string([]rune{a, b})] || edgeNoise[a] || particle[b] {
		return true
	}
	return stopChar[a] && stopChar[b]
}

// Tokenize 返回文本的 token 序列（可含重复，供词频统计）：汉字二元组 + ≤4 字
// 整词 + 单字兜底 + 英文数字词；全角折半角、不分大小写。
func Tokenize(text string) []string {
	s := strings.ToLower(norm.NFKC.String(text))
	if strings.TrimSpace(s) == "" {
		return nil
	}
	var out []string
	for _, w := range reASCIIWord.FindAllString(s, -1) {
		// 单个数字与英文虚词是噪音。
		if asciiStop[w] || (len(w) == 1 && w[0] >= '0' && w[0] <= '9') {
			continue
		}
		out = append(out, w)
	}
	for _, run := range reCJKRun.FindAllString(s, -1) {
		out = append(out, cjkTokens([]rune(run))...)
	}
	return out
}

// cjkTokens 切一段纯汉字：二元组为主，整词与单字兜底。
func cjkTokens(run []rune) []string {
	n := len(run)
	if n == 0 {
		return nil
	}
	if n == 1 {
		if !stopChar[run[0]] {
			return []string{string(run)}
		}
		return nil
	}
	var out []string
	seen := make(map[string]bool, n)
	produced := 0
	for i := 0; i < n-1; i++ {
		bi := string(run[i : i+2])
		if isStopBigram(run[i], run[i+1]) || seen[bi] {
			continue
		}
		seen[bi] = true
		out = append(out, bi)
		produced++
	}
	// 短词整段也留一份（「程序员」「咖啡」整词命中更准）。
	whole := string(run)
	wholeUsable := n <= 4 && !stopword[whole] && !seen[whole] && !stopChar[run[0]] && !isRepeated(run)
	for _, r := range run {
		if particle[r] {
			wholeUsable = false
		}
	}
	if wholeUsable {
		out = append(out, whole)
		produced++
	}
	// 单字兜底：整段都被停用词吃掉时，退回非停用单字，避免完全检索不到。
	if produced == 0 {
		for _, r := range run {
			if !stopChar[r] {
				out = append(out, string(r))
			}
		}
	}
	return out
}

// distinctTokens 返回去重后的 token（覆盖率统计用）。
func distinctTokens(tokens []string) []string {
	var out []string
	for _, t := range tokens {
		if !containsString(out, t) {
			out = append(out, t)
		}
	}
	return out
}
