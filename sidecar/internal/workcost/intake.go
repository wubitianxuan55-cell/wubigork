package workcost

// intake.go — 入库体检与定额复用率（只读）。
//
// 2026-11-30 用户定调：清单 / 定额 / 工料机「核心是三者对工程的分解细度如何定边界」，
// 「能复用才是一个造价数据库的灵魂」；并立红线「清单只能挂定额，不直挂工料机」。
// 三层各沿自己的轴拆——清单沿实体、定额沿工序、工料机沿资源，换轴即错位。本文件
// 把错位**显形**成发现与建议，供导入回执、import_check、save_quota、health 使用；
// 只提示不拦（行为规矩走技能，机制层不设门）。
//
// 发现七类（IntakeFinding.Kind）：
//   same     同工序已在库——同专业、归一名称与单位全等，只是编码不同。此前导入只按
//            编码认人（ResolveQuota），同一道工序每个项目各建一条：真实库 6 天涨到
//            421 条、被两个以上项目用过的通用工序定额只有 9 条，主因在此。
//   near     疑似同工序——名称相近：去括注后全等、一方包含另一方（短的一方 ≥4 字）、
//            字符二元组 Jaccard ≥0.5。阈值拿真实库 421 条校准过（intake_test.go）。
//   param    名称带项目参数——尺寸、天数、运距、配比、「重庆版」这类项目专属信息。
//   whole    整件定额——单位是 项/座/套/台/个 且只有一两行含量：整件包价应拆成工序。
//            定额备注里声明了「单资源定额」的除外（2026-12-01 025B 实测：家具摊销、洗车
//            设备成套这类**有意的**单资源定额每轮演练都被点名，真问题反而被淹没）——
//            是不是可询价的成品 / 服务由使用模型按技能判断，内核只认它的显式声明。
//   bundle   包价工料机——含量行是「项」包价、以元计价、人工机械捆在一起的包干、
//            带工期的一次性摊销：不是能单独询价的资源。
//   empty    空定额——没有含量行。
//   noquota  清单未走定额——清单行下面没有定额块。

import (
	"fmt"
	"math"
	"regexp"
	"sort"
	"strings"
)

// 入库体检的发现类别。
const (
	IntakeSame    = "same"
	IntakeNear    = "near"
	IntakeParam   = "param"
	IntakeWhole   = "whole"
	IntakeBundle  = "bundle"
	IntakeEmpty   = "empty"
	IntakeTiny    = "tiny" // 明细含量 <0.001——单位没取扩大基数（2026-12-09 反馈 fb1796284340327070900-4）
	IntakeNoQuota = "noquota"

	IntakeNearMax = 3 // 疑似同工序每条最多列几个候选
)

// IntakeItem 入库体检看到的一条含量行。
type IntakeItem struct {
	ResourceCode string
	Title        string
	Unit         string
	Kind         string
	Quantity     float64
}

// IntakeQuota 入库体检看到的一个定额块。
type IntakeQuota struct {
	Code      string
	Title     string
	Unit      string
	Specialty string
	Items     []IntakeItem
	// Note 定额自己的备注（定额行「备注」列 / 库内 note）：认「单资源定额」声明用。
	Note string
}

// IntakeCandidateItem 候选定额的一条含量行（回执里与本次的并排对照用）。
type IntakeCandidateItem struct {
	Title    string  `json:"title"`
	Unit     string  `json:"unit"`
	Quantity float64 `json:"quantity"`
}

// IntakeCandidate 库内的候选定额。
type IntakeCandidate struct {
	Code     string                `json:"code"`
	Title    string                `json:"title"`
	Unit     string                `json:"unit"`
	Projects int                   `json:"projects"` // 被几个项目引用
	Exact    bool                  `json:"exact"`    // 归一名称与单位全等；否则只是名称相近
	Reason   string                `json:"reason,omitempty"`
	Items    []IntakeCandidateItem `json:"items,omitempty"` // 含量行（最多 8 行）：同工序就对照它，别凭感觉另建
}

// IntakeFinding 一条发现。
type IntakeFinding struct {
	Kind       string            `json:"kind"`
	Code       string            `json:"code"`
	Title      string            `json:"title"`
	Unit       string            `json:"unit"`
	Detail     string            `json:"detail"`
	Candidates []IntakeCandidate `json:"candidates,omitempty"`
}

// IntakeMerge 一条同名归并：簿里的定额块挂到库内同工序同规格的那一条上。
type IntakeMerge struct {
	From     string `json:"from"` // 簿里的定额码
	To       string `json:"to"`   // 库内定额码
	Title    string `json:"title"`
	Unit     string `json:"unit"`
	Projects int    `json:"projects"` // 库内那条被几个项目引用
	// ContentDiff 本簿含量与库内含量的行数或数值不同（含量以库内为准，差异如实显形）。
	ContentDiff bool   `json:"contentDiff"`
	Diff        string `json:"diff,omitempty"`
	// DiffRows 逐行差异（「普通工 库内 0.7 → 本簿 0.65」），最多 6 行。
	DiffRows []string `json:"diffRows,omitempty"`
}

// IntakeReport 一次入库（或全库）的体检报告。
type IntakeReport struct {
	Total    int             `json:"total"` // 定额块数（全库体检=定额条数）
	Reuse    int             `json:"reuse"` // 编码已在库（复用）+ 同名归并
	Merged   int             `json:"merged"`
	New      int             `json:"new"` // 将新建
	Merges   []IntakeMerge   `json:"merges,omitempty"`
	Findings []IntakeFinding `json:"findings"`
	// Declared 备注里声明了「单资源定额」的条数——不再当整件定额点名，只计数。
	Declared int `json:"declared,omitempty"`
	// NoChapter 没分章节的定额条数（只有全库体检填）。
	NoChapter int `json:"noChapter,omitempty"`
}

// CountBy 某一类发现的条数。
func (r *IntakeReport) CountBy(kind string) int {
	if r == nil {
		return 0
	}
	n := 0
	for _, f := range r.Findings {
		if f.Kind == kind {
			n++
		}
	}
	return n
}

// intakeWholeUnits 整件单位：按「一件」计量的东西，要么是可复用的消耗标准，要么是
// 项目专属包价——只有一两行含量时多半是后者，所以整件类只在这种情况下报。
var intakeWholeUnits = map[string]bool{"项": true, "座": true, "套": true, "台": true, "个": true}

// intakeInstallUnits 按个 / 按台计量的安装类工序豁免整件判定的单位档。
var intakeInstallUnits = map[string]bool{"个": true, "台": true}

// intakeInstallVerbRe 安装/敷设类工序动词：名字带它的个/台定额是工序不是整件包干。
var intakeInstallVerbRe = regexp.MustCompile(`安装|敷设|埋设|拆除|调试|焊接|接线|组装|油漆|刷油|保温|防腐|检测|试验|校验`)

// intakeParamRe 定额名称里的项目参数：尺寸相乘（5x8）、带计量单位的数（30km / 90天 /
// 0.6t；mm 之类规格、1.0m³斗 这类容量规格不算）、配比（3:1:6）、「（重庆版）」这类
// 项目后缀。
var intakeParamRe = regexp.MustCompile(`\d\s*[xX×*]\s*\d` +
	`|\d+(?:\.\d+)?\s*km(?:[^0-9A-Za-z]|$)` +
	`|\d+(?:\.\d+)?\s*m(?:[²³](?:[^0-9A-Za-z斗]|$)|[^0-9A-Za-z²³斗]|$)` +
	`|\d+(?:\.\d+)?\s*t(?:[^0-9A-Za-z]|$)` +
	`|\d+(?:\.\d+)?\s*(?:天|个月|月|日)` +
	`|\d+\s*:\s*\d+\s*:\s*\d+` +
	`|[（(][^）)]*版[）)]`)

// intakeCableSections 电缆/电线的标准截面档（mm²）：NxM 里 M 落在这些档上时，
// NxM 是芯数×截面（YJV-4x35、3x120+1x70）——材料规格留在名称里是规矩，不是
// 项目参数（2026-12-09 反馈 fb1796212782779380500-6：YJV-4x35 被子串 4x3 误报）。
var intakeCableSections = map[string]bool{
	"1.5": true, "2.5": true, "4": true, "6": true, "10": true, "16": true, "25": true,
	"35": true, "50": true, "70": true, "95": true, "120": true, "150": true, "185": true,
	"240": true, "300": true, "400": true, "500": true, "630": true,
}

// isASCIILetter 规格型号段（YJV-…）的字母面。
func isASCIILetter(c byte) bool {
	return c >= 'A' && c <= 'Z' || c >= 'a' && c <= 'z'
}

// intakeParamHit 项目参数命中（带规格豁免）：NxM 的 M 是标准截面、或命中段前面
// 贴着字母/「字母-」（型号-规格连写）时不算——那是材料规格，留在名称里。
func intakeParamHit(title string) string {
	for _, loc := range intakeParamRe.FindAllStringIndex(title, -1) {
		start := loc[0]
		if start > 0 {
			prev := title[start-1]
			if isASCIILetter(prev) || (prev == '-' && start > 1 && isASCIILetter(title[start-2])) {
				continue // 型号-规格连写：YJV-4x35
			}
		}
		if m := intakeParamRe.FindString(title[loc[0]:loc[1]]); strings.Contains(m, "x") || strings.Contains(m, "X") || strings.Contains(m, "×") || strings.Contains(m, "*") {
			// NxM：M 是标准截面档 → 芯数×截面，豁免。
			parts := regexp.MustCompile(`[xX×*]`).Split(m, 2)
			if len(parts) == 2 && intakeCableSections[strings.TrimSpace(parts[1])] {
				continue
			}
		}
		return title[loc[0]:loc[1]]
	}
	return ""
}

// intakeNorm 归一：上标转普通数字、全角括号与标点转 ASCII、去空白、转小写——
// 「m³」与「m3」、全角括号与半角括号是同一个写法。
func intakeNorm(s string) string {
	r := strings.NewReplacer("²", "2", "³", "3", "（", "(", "）", ")", "：", ":", "，", ",", "．", ".", "　", " ")
	return strings.ToLower(strings.Join(strings.Fields(r.Replace(s)), ""))
}

var intakeBracketRe = regexp.MustCompile(`[（(][^（）()]*[）)]`)

// intakeCore 去掉括注再归一——括注里常常是规格（留下比）也是项目参数（该去掉），
// 所以「去括注全等」只算疑似，不算同一道工序。
func intakeCore(s string) string {
	prev := ""
	for prev != s {
		prev, s = s, intakeBracketRe.ReplaceAllString(s, "")
	}
	return intakeNorm(s)
}

// IntakeQuotaIdentity 定额身份键：归一名称 + 归一单位（专业在外面比）。
func IntakeQuotaIdentity(title, unit string) string {
	return intakeNorm(title) + "\x1f" + normBillUnit(unit)
}

func intakeBigrams(s string) map[string]struct{} {
	rs := []rune(s)
	out := make(map[string]struct{}, len(rs))
	switch len(rs) {
	case 0:
	case 1:
		out[string(rs[0])] = struct{}{}
	default:
		for i := 0; i+1 < len(rs); i++ {
			out[string(rs[i:i+2])] = struct{}{}
		}
	}
	return out
}

// intakeJaccard 字符二元组的 Jaccard 相似度。
func intakeJaccard(a, b map[string]struct{}) float64 {
	if len(a) == 0 || len(b) == 0 {
		return 0
	}
	inter, union := 0, len(a)
	for k := range b {
		if _, ok := a[k]; ok {
			inter++
		} else {
			union++
		}
	}
	if union == 0 {
		return 0
	}
	return float64(inter) / float64(union)
}

// intakeBundleReason 含量行为什么不是能单独询价的资源（空串=没问题）。
func intakeBundleReason(it IntakeItem) string {
	u, t := strings.TrimSpace(it.Unit), it.Title
	switch {
	case u == "项":
		return "按「项」包价"
	case strings.HasPrefix(u, "元"):
		return "计价单位当资源单位"
	}
	if (it.Kind == KindMachine || it.Kind == KindMaterial) &&
		(strings.Contains(t, "包干") || strings.Contains(t, "含装车")) {
		return "人工机械捆在一起的包干"
	}
	if intakeWholeUnits[u] && (strings.Contains(t, "摊销") || strings.Contains(t, "租赁")) {
		return "带工期的一次性摊销"
	}
	return ""
}

// intakeLib 库内一条定额的预归一形态。
type intakeLib struct {
	q       Quota
	norm    string
	core    string
	bigrams map[string]struct{}
}

// intakeHit 一条候选及其相近程度。
type intakeHit struct {
	lib    *intakeLib
	exact  bool
	score  float64
	reason string
}

// match 入库定额的名称与这条库内定额是不是同一道工序 / 相近。
func (l *intakeLib) match(title string) (intakeHit, bool) {
	n := intakeNorm(title)
	if n == "" || l.norm == "" {
		return intakeHit{}, false
	}
	if n == l.norm {
		return intakeHit{lib: l, exact: true, score: 1}, true
	}
	c := intakeCore(title)
	ra, rb := []rune(c), []rune(l.core)
	if len(ra) == 0 || len(rb) == 0 {
		return intakeHit{}, false
	}
	if c == l.core {
		return intakeHit{lib: l, score: 0.9, reason: "去括注后同名"}, true
	}
	short, long, shortIsFirst := ra, rb, true
	if len(rb) < len(ra) {
		short, long, shortIsFirst = rb, ra, false
	}
	if len(short) >= 4 && strings.Contains(string(long), string(short)) {
		h := intakeHit{lib: l, score: 0.6 + 0.2*float64(len(short))/float64(len(long))}
		if shortIsFirst {
			h.reason = "库里的是更具体的叫法"
		} else {
			h.reason = "库里的是更一般的叫法"
		}
		return h, true
	}
	if j := intakeJaccard(intakeBigrams(c), l.bigrams); j >= 0.5 && len(ra) >= 4 && len(rb) >= 4 {
		return intakeHit{lib: l, score: j, reason: "名称相近"}, true
	}
	return intakeHit{}, false
}

// intakeIndex 库内定额的体检索引（一次载入，逐条比对）。
type intakeIndex struct {
	byCode  map[string]*intakeLib
	ordered []*intakeLib
	use     map[string]int
	bySpec  map[string][]*intakeLib
}

func newIntakeIndex(lib []Quota, use map[string]int) *intakeIndex {
	ix := &intakeIndex{byCode: map[string]*intakeLib{}, use: use, bySpec: map[string][]*intakeLib{}}
	for i := range lib {
		l := &intakeLib{q: lib[i], norm: intakeNorm(lib[i].Title), core: intakeCore(lib[i].Title)}
		l.bigrams = intakeBigrams(l.core)
		ix.byCode[l.q.Code] = l
		ix.ordered = append(ix.ordered, l)
		sp := strings.TrimSpace(l.q.Specialty)
		ix.bySpec[sp] = append(ix.bySpec[sp], l)
	}
	return ix
}

// pool 与这个专业可比的库内定额：本专业的 + 未标专业的；入库定额自己没标专业时全库都比。
func (ix *intakeIndex) pool(specialty string) []*intakeLib {
	sp := strings.TrimSpace(specialty)
	if sp == "" {
		return ix.ordered
	}
	return append(append([]*intakeLib(nil), ix.bySpec[sp]...), ix.bySpec[""]...)
}

// sortHits 同工序在前，其次被更多项目用过的，再次更相近的。
func (ix *intakeIndex) sortHits(hits []intakeHit) {
	sort.SliceStable(hits, func(i, j int) bool {
		a, b := hits[i], hits[j]
		if a.exact != b.exact {
			return a.exact
		}
		if pa, pb := ix.use[a.lib.q.Code], ix.use[b.lib.q.Code]; pa != pb {
			return pa > pb
		}
		return a.score > b.score
	})
}

// intakeCandidateItemsMax 候选定额在回执里最多列几行含量。
const intakeCandidateItemsMax = 8

func (ix *intakeIndex) candidates(hits []intakeHit, max int) []IntakeCandidate {
	out := []IntakeCandidate{}
	for i, h := range hits {
		if i >= max {
			break
		}
		c := IntakeCandidate{Code: h.lib.q.Code, Title: h.lib.q.Title, Unit: h.lib.q.Unit,
			Projects: ix.use[h.lib.q.Code], Exact: h.exact, Reason: h.reason}
		for j, it := range h.lib.q.Items {
			if j >= intakeCandidateItemsMax {
				break
			}
			c.Items = append(c.Items, IntakeCandidateItem{Title: strings.TrimSpace(it.Title), Unit: strings.TrimSpace(it.Unit), Quantity: it.Quantity})
		}
		out = append(out, c)
	}
	return out
}

// matchFindings 库里有没有同工序 / 疑似同工序（一条定额最多报其中一类）。
func (ix *intakeIndex) matchFindings(q IntakeQuota) []IntakeFinding {
	unit := normBillUnit(q.Unit)
	var same, near []intakeHit
	for _, l := range ix.pool(q.Specialty) {
		if l.q.Code == q.Code || normBillUnit(l.q.Unit) != unit {
			continue
		}
		if h, ok := l.match(q.Title); ok {
			if h.exact {
				same = append(same, h)
			} else {
				near = append(near, h)
			}
		}
	}
	switch {
	case len(same) > 0:
		ix.sortHits(same)
		return []IntakeFinding{{Kind: IntakeSame, Code: q.Code, Title: q.Title, Unit: q.Unit,
			Candidates: ix.candidates(same, IntakeNearMax)}}
	case len(near) > 0:
		ix.sortHits(near)
		return []IntakeFinding{{Kind: IntakeNear, Code: q.Code, Title: q.Title, Unit: q.Unit,
			Candidates: ix.candidates(near, IntakeNearMax)}}
	}
	return nil
}

// intakeDeclaredSingle 定额备注里声明了「单资源定额」（一条含量行、资源是能单独询价的
// 成品或服务：家具一批、设备成套、运输服务）。判定的规矩在技能里，由使用模型下；
// 内核只认这句显式声明——声明了就不再当整件定额 / 包价工料机点名，只计数。
func intakeDeclaredSingle(q IntakeQuota) bool {
	return strings.Contains(intakeNorm(q.Note), "单资源")
}

// intakeWholeLike 形态上像整件定额：单位是 项/座/套/台/个 且只有一两行含量。
func intakeWholeLike(q IntakeQuota) bool {
	return intakeWholeUnits[normBillUnit(q.Unit)] && len(q.Items) <= 2
}

// shapeFindings 这条定额自己的形态问题：名称带项目参数 / 整件 / 包价工料机 / 空定额。
func shapeFindings(q IntakeQuota) []IntakeFinding {
	var out []IntakeFinding
	unit := normBillUnit(q.Unit)
	declared := intakeDeclaredSingle(q)
	if m := intakeParamHit(q.Title); m != "" {
		out = append(out, IntakeFinding{Kind: IntakeParam, Code: q.Code, Title: q.Title, Unit: q.Unit, Detail: "命中「" + m + "」"})
	}
	// 按个 / 按台的安装工序（球阀安装 DN15：主材+人工两行）是国标正常计量，与
	// 「一座包干」不同类——带安装/敷设类工序动词的豁免（2026-12-09 反馈
	// fb1796212782779380500-6）；项 / 座 / 套 的整件判定不变。
	if !declared && intakeWholeUnits[unit] && len(q.Items) <= 2 && !(intakeInstallUnits[unit] && intakeInstallVerbRe.MatchString(q.Title)) {
		out = append(out, IntakeFinding{Kind: IntakeWhole, Code: q.Code, Title: q.Title, Unit: q.Unit})
	}
	var rows []string
	for _, it := range q.Items {
		if r := intakeBundleReason(it); r != "" {
			rows = append(rows, "「"+strings.TrimSpace(it.Title)+"」"+strings.TrimSpace(it.Unit)+"——"+r)
		}
	}
	// 声明了单资源定额的，它那一行成品 / 服务采购价就是定额本体，不当包价工料机。
	if len(rows) > 0 && !(declared && len(q.Items) == 1) {
		out = append(out, IntakeFinding{Kind: IntakeBundle, Code: q.Code, Title: q.Title, Unit: q.Unit, Detail: strings.Join(rows, "；")})
	}
	if len(q.Items) == 0 {
		out = append(out, IntakeFinding{Kind: IntakeEmpty, Code: q.Code, Title: q.Title, Unit: q.Unit})
	}
	// 含量读不出（2026-12-09 反馈 fb1796284340327070900-4）：明细含量 <0.001 多半是
	// 单位没取扩大基数（1m³ 计量算出 0.005 工日/m³）——「含量落在 0.1~100」是技能
	// 纪律，程序面兜一道，逐行点名给模型改单位重算的机会。
	var tiny []string
	for _, it := range q.Items {
		if it.Quantity > 0 && it.Quantity < 0.001 {
			tiny = append(tiny, fmt.Sprintf("「%s」%.6f", strings.TrimSpace(it.Title), it.Quantity))
		}
	}
	if len(tiny) > 0 {
		out = append(out, IntakeFinding{Kind: IntakeTiny, Code: q.Code, Title: q.Title, Unit: q.Unit,
			Detail: strings.Join(tiny, "；") + "——含量读不出来，多半是单位没取扩大基数（100/1000 计量），换扩大单位并把系数重算"})
	}
	return out
}

// QuotaProjectUse 每条定额被几个项目引用——挂接表为准，旧数据并上清单主定额列。
func (s *Store) QuotaProjectUse() (map[string]int, error) {
	if err := s.requireDB(); err != nil {
		return nil, err
	}
	rows, err := s.db.Query(`
SELECT code, COUNT(*) FROM (
  SELECT l.quota_code AS code, b.project_id AS pid
  FROM gf_bill_quota_links l JOIN gf_bill_items b ON b.id = l.bill_item_id
  UNION
  SELECT b.quota_code, b.project_id FROM gf_bill_items b
  WHERE COALESCE(b.quota_code,'') <> ''
    AND NOT EXISTS (SELECT 1 FROM gf_bill_quota_links l WHERE l.bill_item_id = b.id)
) GROUP BY code`)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	out := map[string]int{}
	for rows.Next() {
		var code string
		var n int
		if err := rows.Scan(&code, &n); err == nil {
			out[code] = n
		}
	}
	return out, rows.Err()
}

// ResolveQuotaIdentity 按定额身份键（同专业、归一名称与单位全等）找库内定额。
// excludeCode 是要排除的编码（通常是自己）。命中多条时取被更多项目用过的，再次按
// 编码升序——同一个库、同一个输入，结果稳定；导入演练、正式落库、save_quota 共用这一个
// 选择，三处口径一致。
//
// 这是 2026-11-30「同工序同规格只能有一条」的落点：此前定额只按编码认人，各项目的簿
// 各编各的码，同一道工序每个项目各建一条。
func (s *Store) ResolveQuotaIdentity(specialty, title, unit, excludeCode string) (string, bool, error) {
	if err := s.requireDB(); err != nil {
		return "", false, err
	}
	sp := strings.TrimSpace(specialty)
	if strings.TrimSpace(title) == "" {
		return "", false, nil
	}
	identity := IntakeQuotaIdentity(title, unit)
	// 自己没标专业时全库都比（与 ResolveQuota 的 sameSpecialty 口径一致）。
	q := `SELECT code, title, COALESCE(unit,''), COALESCE(specialty,'') FROM gf_quotas`
	if sp != "" {
		q += ` WHERE COALESCE(specialty,'') = '' OR COALESCE(specialty,'') = '` + strings.ReplaceAll(sp, "'", "''") + `'`
	}
	rows, err := s.db.Query(q + ` ORDER BY code`)
	if err != nil {
		return "", false, err
	}
	defer func() { _ = rows.Close() }()
	var hits []string
	for rows.Next() {
		var code, t, u, esp string
		if err := rows.Scan(&code, &t, &u, &esp); err != nil {
			continue
		}
		if code == excludeCode || esp != "" && sp != "" && esp != sp {
			continue
		}
		if IntakeQuotaIdentity(t, u) == identity {
			hits = append(hits, code)
		}
	}
	if len(hits) == 0 {
		return "", false, rows.Err()
	}
	if len(hits) > 1 {
		use, err := s.QuotaProjectUse()
		if err != nil {
			return "", false, err
		}
		sort.Slice(hits, func(i, j int) bool {
			if a, b := use[hits[i]], use[hits[j]]; a != b {
				return a > b
			}
			return hits[i] < hits[j]
		})
	}
	return hits[0], true, rows.Err()
}

// intakeDiffRowsMax 逐行差异最多列几行（V5 修订 2026-12-16：6→10——025A 实测
// 多档定额的小额差异易被截断，演练回执的同名归并段是差异的唯一显形处）。
const intakeDiffRowsMax = 10

// intakeContentDiff 本簿含量与库内含量的差异说明（空串=没差异）与逐行差异。此前只报
// 「库内 N 行 / 本簿 M 行」，行数相同、数值不同时什么都看不出来——同名归并把含量
// 以库内为准，差在哪里必须逐行显形（2026-12-01 025B 反馈 A2/A4）。
func intakeContentDiff(inq []IntakeItem, lib []QuotaItem) (string, []string) {
	qty := func(xs []float64) {
		sort.Float64s(xs)
	}
	a, b := make([]float64, 0, len(inq)), make([]float64, 0, len(lib))
	for _, it := range inq {
		a = append(a, it.Quantity)
	}
	for _, it := range lib {
		b = append(b, it.Quantity)
	}
	qty(a)
	qty(b)
	same := len(a) == len(b)
	for i := 0; same && i < len(a); i++ {
		if math.Abs(a[i]-b[i]) > 1e-6 {
			same = false
		}
	}
	if same {
		return "", nil
	}
	// 逐行对照按资源编码：库内有、本簿也有但数值不同；只在一侧有的单独点名。
	libRow := map[string]QuotaItem{}
	for _, it := range lib {
		libRow[strings.TrimSpace(it.ResourceCode)] = it
	}
	var rows []string
	seenIn := map[string]bool{}
	for _, it := range inq {
		c := strings.TrimSpace(it.ResourceCode)
		seenIn[c] = true
		l, ok := libRow[c]
		if !ok {
			continue
		}
		if math.Abs(l.Quantity-it.Quantity) > 1e-6 {
			rows = appendRows(rows, fmt.Sprintf("%s（%s）库内 %g → 本簿 %g", intakeRowTitle(it.Title, l.Title), c, l.Quantity, it.Quantity))
		}
	}
	for _, it := range inq {
		c := strings.TrimSpace(it.ResourceCode)
		if _, ok := libRow[c]; !ok {
			rows = appendRows(rows, fmt.Sprintf("%s（%s）仅本簿 %g", intakeRowTitle(it.Title, ""), c, it.Quantity))
		}
	}
	for _, l := range lib {
		c := strings.TrimSpace(l.ResourceCode)
		if !seenIn[c] {
			rows = appendRows(rows, fmt.Sprintf("%s（%s）仅库内 %g", intakeRowTitle(l.Title, ""), c, l.Quantity))
		}
	}
	return fmt.Sprintf("含量有差异：库内 %d 行 / 本簿 %d 行", len(b), len(a)), rows
}

func intakeRowTitle(a, b string) string {
	if t := strings.TrimSpace(a); t != "" {
		return t
	}
	return strings.TrimSpace(b)
}

func appendRows(rows []string, line string) []string {
	if len(rows) >= intakeDiffRowsMax {
		return rows
	}
	return append(rows, line)
}

// AuditIntake 体检一批待入库的定额块（只读），导入测算簿用：簿里的码不在库、但库内
// 已有同工序同规格的定额时记成「同名归并」（正式落库时自动挂到那一条，见
// ResolveQuota）。extra 是调用方已经算好的发现（如清单未走定额），排在最前面。
func (s *Store) AuditIntake(inq []IntakeQuota, extra []IntakeFinding) (*IntakeReport, error) {
	return s.auditIntake(inq, extra, true)
}

// auditIntake autoMerge=true 时同身份记归并（导入测算簿）；false 时记成「同工序已在库」
// 的发现（模型读表导入、save_quota：那两条路不自动归并，要模型改码）。
func (s *Store) auditIntake(inq []IntakeQuota, extra []IntakeFinding, autoMerge bool) (*IntakeReport, error) {
	lib, err := s.allQuotasWithItems()
	if err != nil {
		return nil, err
	}
	use, err := s.QuotaProjectUse()
	if err != nil {
		return nil, err
	}
	ix := newIntakeIndex(lib, use)
	rep := &IntakeReport{Total: len(inq), Findings: append([]IntakeFinding{}, extra...)}
	for _, q := range inq {
		if _, ok := ix.byCode[strings.TrimSpace(q.Code)]; ok {
			rep.Reuse++
			continue
		}
		ms := ix.matchFindings(q)
		if len(ms) > 0 && ms[0].Kind == IntakeSame {
			if !autoMerge {
				rep.New++
				rep.Findings = append(rep.Findings, ms...)
				rep.Findings = append(rep.Findings, shapeFindings(q)...)
				rep.noteDeclared(q)
				continue
			}
			// 同名归并：与 ResolveQuota 同一个选择（被更多项目用过的在前）。
			c := ms[0].Candidates[0]
			m := IntakeMerge{From: q.Code, To: c.Code, Title: q.Title, Unit: q.Unit, Projects: c.Projects}
			if l := ix.byCode[c.Code]; l != nil {
				m.Diff, m.DiffRows = intakeContentDiff(q.Items, l.q.Items)
				m.ContentDiff = m.Diff != ""
			}
			rep.Reuse++
			rep.Merged++
			rep.Merges = append(rep.Merges, m)
			// 形态问题照报：并进去之前，名称与含量的毛病仍然要处理。
			rep.Findings = append(rep.Findings, shapeFindings(q)...)
			rep.noteDeclared(q)
			continue
		}
		rep.New++
		rep.Findings = append(rep.Findings, ms...)
		rep.Findings = append(rep.Findings, shapeFindings(q)...)
		rep.noteDeclared(q)
	}
	return rep, nil
}

// noteDeclared 形态上像整件定额、但备注声明了「单资源定额」的只计数（shapeFindings
// 已经不再把它报成 whole）。
func (r *IntakeReport) noteDeclared(q IntakeQuota) {
	if intakeWholeLike(q) && intakeDeclaredSingle(q) {
		r.Declared++
	}
}

// AuditImportStaged 模型读表导入的暂存区体检：暂存的定额行 + 没挂定额的清单行。
// 这条路不自动归并（入暂存时同身份的行已被退回），所以同身份报成「同工序已在库」。
func (s *Store) AuditImportStaged(quotas []ImportQuota, bills []ImportBill, specialty string) (*IntakeReport, error) {
	idx, err := s.ResourceIndex()
	if err != nil {
		return nil, err
	}
	inq := make([]IntakeQuota, 0, len(quotas))
	for _, q := range quotas {
		iq := IntakeQuota{Code: strings.TrimSpace(q.Code), Title: q.Title, Unit: q.Unit,
			Specialty: firstNonEmpty(strings.TrimSpace(q.Specialty), strings.TrimSpace(specialty)),
			Note:      strings.TrimSpace(q.Note)}
		for _, it := range q.Items {
			ii := IntakeItem{ResourceCode: strings.TrimSpace(it.ResourceCode), Quantity: it.Quantity}
			if r, ok := idx[ii.ResourceCode]; ok {
				ii.Title, ii.Unit, ii.Kind = r.Title, r.Unit, r.Kind
			}
			iq.Items = append(iq.Items, ii)
		}
		inq = append(inq, iq)
	}
	var extra []IntakeFinding
	for _, b := range bills {
		if len(b.links()) == 0 {
			extra = append(extra, IntakeFinding{Kind: IntakeNoQuota, Code: strings.TrimSpace(b.Code), Title: b.Title, Unit: b.Unit})
		}
	}
	return s.auditIntake(inq, extra, false)
}

// IntakeFromBundle 从解析结果里取定额块，并记下没有定额块的清单行（不落库）。
// 分组口径与 ApplyProjectBundle 一致：消耗行按（清单编码, 定额码）归块；同一清单重复
// 挂同一条定额只取第一个。
func IntakeFromBundle(b *ProjectBundle) ([]IntakeQuota, []IntakeFinding) {
	type qkey struct{ item, quota string }
	grouped := map[qkey][]IntakeItem{}
	for _, l := range b.Lines {
		k := qkey{l.ItemCode, strings.TrimSpace(l.QuotaCode)}
		grouped[k] = append(grouped[k], IntakeItem{ResourceCode: strings.TrimSpace(l.ResourceCode),
			Title: l.ResourceTitle, Unit: l.Unit, Kind: l.Kind, Quantity: l.Quantity})
	}
	known := map[string]bool{}
	for _, it := range b.Items {
		known[it.Code] = true
	}
	blocks := map[string][]ProjectQuotaBlock{}
	seen := map[string]bool{}
	for _, blk := range b.QuotaBlocks {
		code := strings.TrimSpace(blk.Code)
		if code == "" || !known[blk.ItemCode] {
			continue
		}
		dk := blk.ItemCode + "\x00" + code
		if seen[dk] {
			continue
		}
		seen[dk] = true
		blocks[blk.ItemCode] = append(blocks[blk.ItemCode], blk)
	}
	var out []IntakeQuota
	var noQuota []IntakeFinding
	for _, it := range b.Items {
		bs := blocks[it.Code]
		if len(bs) == 0 {
			noQuota = append(noQuota, IntakeFinding{Kind: IntakeNoQuota, Code: it.Code, Title: it.Title, Unit: it.Unit})
			continue
		}
		for _, blk := range bs {
			code := strings.TrimSpace(blk.Code)
			out = append(out, IntakeQuota{
				Code:  code,
				Title: firstNonEmpty(blk.Title, strings.TrimSpace(it.Title)),
				Unit:  firstNonEmpty(blk.Unit, strings.TrimSpace(it.Unit)),
				Items: grouped[qkey{it.Code, code}],
				Note:  strings.TrimSpace(blk.Note),
			})
		}
	}
	return out, noQuota
}

// LibraryIntake 全库体检（只读），给 health 用：同工序按身份组报（一组一条，列出各成员
// 与被几个项目用过），疑似同工序按簇报（一个还没被报过的定额带出它的近似候选），
// 名称带项目参数 / 整件定额 / 包价工料机 / 空定额逐条报；另计没分章节的条数。
func (s *Store) LibraryIntake() (*IntakeReport, error) {
	lib, err := s.allQuotasWithItems()
	if err != nil {
		return nil, err
	}
	use, err := s.QuotaProjectUse()
	if err != nil {
		return nil, err
	}
	ix := newIntakeIndex(lib, use)
	rep := &IntakeReport{Total: len(lib), Findings: []IntakeFinding{}}
	var noChapter int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM gf_quotas WHERE COALESCE(chapter,'')=''`).Scan(&noChapter); err == nil {
		rep.NoChapter = noChapter
	}

	// ① 同工序：同专业同身份的归成一组。
	groups := map[string][]*intakeLib{}
	var keys []string
	covered := map[string]bool{}
	for _, l := range ix.ordered {
		if l.norm == "" {
			continue
		}
		k := strings.TrimSpace(l.q.Specialty) + "\x00" + IntakeQuotaIdentity(l.q.Title, l.q.Unit)
		if _, ok := groups[k]; !ok {
			keys = append(keys, k)
		}
		groups[k] = append(groups[k], l)
	}
	for _, k := range keys {
		g := groups[k]
		if len(g) < 2 {
			continue
		}
		f := IntakeFinding{Kind: IntakeSame, Code: g[0].q.Code, Title: g[0].q.Title, Unit: g[0].q.Unit,
			Detail: fmt.Sprintf("同专业 %d 条同名同单位", len(g))}
		for _, l := range g {
			f.Candidates = append(f.Candidates, IntakeCandidate{Code: l.q.Code, Title: l.q.Title, Unit: l.q.Unit,
				Projects: ix.use[l.q.Code], Exact: true})
			covered[l.q.Code] = true
		}
		rep.Findings = append(rep.Findings, f)
	}

	// ② 疑似同工序：还没被①覆盖的定额，带出它的近似候选。
	for _, l := range ix.ordered {
		if covered[l.q.Code] || l.norm == "" {
			continue
		}
		covered[l.q.Code] = true
		var near []intakeHit
		unit := normBillUnit(l.q.Unit)
		for _, o := range ix.pool(l.q.Specialty) {
			if o.q.Code == l.q.Code || normBillUnit(o.q.Unit) != unit {
				continue
			}
			if h, ok := o.match(l.q.Title); ok && !h.exact {
				near = append(near, h)
			}
		}
		if len(near) > 0 {
			ix.sortHits(near)
			rep.Findings = append(rep.Findings, IntakeFinding{Kind: IntakeNear, Code: l.q.Code, Title: l.q.Title,
				Unit: l.q.Unit, Candidates: ix.candidates(near, IntakeNearMax)})
		}
	}

	// ③ 形态问题逐条。
	for _, l := range ix.ordered {
		q := IntakeQuota{Code: l.q.Code, Title: l.q.Title, Unit: l.q.Unit, Specialty: l.q.Specialty, Note: l.q.Note}
		for _, it := range l.q.Items {
			q.Items = append(q.Items, IntakeItem{ResourceCode: it.ResourceCode, Title: it.Title, Unit: it.Unit,
				Kind: it.Kind, Quantity: it.Quantity})
		}
		rep.Findings = append(rep.Findings, shapeFindings(q)...)
		rep.noteDeclared(q)
	}
	return rep, nil
}
