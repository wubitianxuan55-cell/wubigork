package mnemo

// session.go — 会话视图：一个会话「看得见哪些记忆、怎么注入」。
//
// 两个温区，前缀缓存口径不变：
//
//	前缀  会话开头拼一次就冻结（Prefix）：规则文档 + 固化条目正文 + 索引行。
//	      按名称排序、不含时间戳，所以触达与召回都不会翻动它。
//	尾部  每轮按本轮输入召回（Recall），注在当轮消息里。会话中途的改动只进
//	      尾部；下一场会话才并入前缀。
//
// 可见集 = 本板块的板块级目录 ∪ 本工作区目录，再按模式过滤（通用 + 本模式）。
// 跨板块没有查询入口。

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"unicode/utf8"
)

// 前缀预算（与旧注入面同口径）。
const (
	// DefaultPrefixBudget 是前缀整块的字节阈值：超出后规则文档只列路径与首行。
	DefaultPrefixBudget = 4096
	// DefaultPinnedBudget 是固化正文块的总预算（rune）。
	DefaultPinnedBudget = 1200
	// pinnedBodyCap 是单条固化正文的 rune 上限。
	pinnedBodyCap = 400
	// DefaultIndexBudget 是索引行的字节上限。
	DefaultIndexBudget = 4096
	// docMaxBytes 是单个规则文档的字节上限（对齐 codex project_doc_max_bytes）。
	docMaxBytes = 32 * 1024
)

// SessionOptions 配置一个会话视图。
type SessionOptions struct {
	Scope        Scope  // 可见范围
	DocUserDir   string // 规则文档的用户级目录（板块脑目录）；空 = 不加载用户级文档
	PrefixBudget int    // 前缀整块阈值（字节）；0 = DefaultPrefixBudget
	PinnedBudget int    // 固化正文块预算（rune）；0 = DefaultPinnedBudget
	IndexBudget  int    // 索引行预算（字节）；0 = DefaultIndexBudget
}

// Session 是一个会话的记忆视图。
type Session struct {
	store  *Store
	opts   SessionOptions
	board  string
	ws     string // 工作区键；"" = 无工作区
	wsPath string // 工作区原始路径或标识（第一次往该目录落条目时写进 _workspace.json）
	wsName string // 工作区展示名；"" = 取路径末段
	named  bool   // 归属不是文件路径（Scope.WorkspaceKey 给的）：元数据原样记标识
	mode   string // "" = 通用

	prefix   string          // 冻结的前缀块
	inPrefix map[string]bool // 正文已完整进前缀的条目名（召回时去重）
	docs     *Docs

	mu      sync.Mutex
	entries []Entry        // 模式可见的条目（未归档，含失效）
	byName  map[string]int // 名称 → entries 下标
	vecs    map[LocName][]float32
	trace   RecallTrace // 最近一次召回的轨迹（面板用）
}

// Session 为一个会话打开记忆视图：先把可见范围的索引补齐（缺向量的条目趁
// 开会话时算，引擎没起就留空），再装配并冻结前缀。
func (s *Store) Session(ctx context.Context, opts SessionOptions) (*Session, error) {
	board, err := NormalizeBoard(opts.Scope.Board)
	if err != nil {
		return nil, err
	}
	if opts.PrefixBudget <= 0 {
		opts.PrefixBudget = DefaultPrefixBudget
	}
	if opts.PinnedBudget <= 0 {
		opts.PinnedBudget = DefaultPinnedBudget
	}
	if opts.IndexBudget <= 0 {
		opts.IndexBudget = DefaultIndexBudget
	}
	se := &Session{
		store:    s,
		opts:     opts,
		board:    board,
		wsPath:   strings.TrimSpace(opts.Scope.Workspace),
		wsName:   strings.TrimSpace(opts.Scope.WorkspaceName),
		mode:     NormalizeMode(opts.Scope.Mode),
		inPrefix: map[string]bool{},
	}
	if key := strings.TrimSpace(opts.Scope.WorkspaceKey); key != "" {
		// 具名工作区：目录键由调用方给（归属不是文件路径）。键不合法当没有工作区。
		if safeDirKey(key) && key != DirUnclaimed {
			se.ws, se.named, se.wsPath = key, true, key
		} else {
			slog.Warn("mnemo: 具名工作区键不合法，按无工作区处理", "board", board, "key", key)
		}
	} else {
		se.ws = s.workspaceKey(board, opts.Scope.Workspace)
	}
	if se.ws != "" {
		// 工作区目录已在而没有 _workspace.json：用会话手里的真实路径补上
		// （只补已有目录，不为空工作区新起目录）。
		if _, err := os.Stat(s.dir(Loc{Board: board, Dir: se.ws})); err == nil {
			if err := s.ensureWorkspace(Loc{Board: board, Dir: se.ws}, se.workspaceMeta()); err != nil {
				slog.Warn("mnemo: 补工作区元数据失败", "loc", se.ws, "error", err)
			}
		}
	}
	if _, err := s.Sync(ctx, Filter{Board: board, Dirs: se.dirs()}); err != nil {
		slog.Warn("mnemo: 会话开会话时对齐索引失败，只走字面臂", "error", err)
	}
	if err := se.load(); err != nil {
		return nil, err
	}
	se.docs = LoadDocs(opts.Scope.Workspace, opts.DocUserDir)
	se.prefix = se.buildPrefix()
	return se, nil
}

// workspaceKey 把工作区路径落成目录键。Windows 路径不分大小写：同一工作区
// 大小写不同的写法归到已有目录，不会另起一个桶。
func (s *Store) workspaceKey(board, path string) string {
	path = strings.TrimSpace(path)
	if path == "" {
		return ""
	}
	key := WorkspaceKey(path)
	existing, err := s.existingDirs(board)
	if err == nil {
		for _, d := range existing {
			if d == key {
				return key
			}
		}
		for _, d := range existing {
			if strings.EqualFold(d, key) {
				return d
			}
		}
	}
	return key
}

// dirs 是会话可见的归属目录键：板块级 + 本工作区。
func (se *Session) dirs() []string {
	if se.ws == "" {
		return []string{""}
	}
	return []string{"", se.ws}
}

// load 从文件重读可见集（未归档，含失效）与它们的向量。
func (se *Session) load() error {
	all, err := se.store.List(Filter{Board: se.board, Dirs: se.dirs()})
	if err != nil {
		return err
	}
	entries := make([]Entry, 0, len(all))
	for i := range all {
		if all[i].ModeVisible(se.mode) {
			entries = append(entries, all[i])
		}
	}
	// 同名条目（板块级与工作区级各一条，只有手放文件才会出现）：工作区级更具体，优先。
	byName := make(map[string]int, len(entries))
	for i := range entries {
		byName[entries[i].Name] = i
	}
	vecs := se.store.vectorsFor(entries)
	se.mu.Lock()
	se.entries, se.byName, se.vecs = entries, byName, vecs
	se.mu.Unlock()
	return nil
}

// Refresh 重读可见集（会话中途写入后调用）。前缀不动——它到下一场会话才更新。
func (se *Session) Refresh() error { return se.load() }

// Board 返回会话板块。
func (se *Session) Board() string { return se.board }

// WorkspaceKey 返回会话的工作区目录键；"" = 无工作区。
func (se *Session) WorkspaceKey() string { return se.ws }

// Mode 返回会话模式键；"" = 通用。
func (se *Session) Mode() string { return se.mode }

// Docs 返回会话加载的规则文档。
func (se *Session) Docs() *Docs { return se.docs }

// Prefix 返回冻结的前缀块：规则文档 + 固化条目正文 + 索引行。会话开头拼进
// 系统提示词，之后不变（RebuildPrefix 除外）；没有可注入的内容时返回空串。
func (se *Session) Prefix() string {
	se.mu.Lock()
	defer se.mu.Unlock()
	return se.prefix
}

// Visible 返回会话看得见的条目（未归档，含失效），按名称排序。
func (se *Session) Visible() []Entry {
	se.mu.Lock()
	defer se.mu.Unlock()
	out := make([]Entry, len(se.entries))
	copy(out, se.entries)
	sort.SliceStable(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out
}

// Get 按名称取一条可见记忆（未归档，含失效）。
func (se *Session) Get(name string) (Entry, bool) {
	se.mu.Lock()
	defer se.mu.Unlock()
	i, ok := se.byName[normalizeRef(name)]
	if !ok {
		return Entry{}, false
	}
	return se.entries[i], true
}

// Search 在会话可见集里做混合检索，最多 n 条（n ≤ 0 取默认上限）。
func (se *Session) Search(ctx context.Context, query string, n int) ([]Hit, error) {
	hits, err := se.rank(ctx, query)
	if err != nil {
		return nil, err
	}
	if n > 0 && n < len(hits) {
		hits = hits[:n]
	}
	return hits, nil
}

// rank 用会话快照跑一遍检索管线。
func (se *Session) rank(ctx context.Context, query string) ([]Hit, error) {
	se.mu.Lock()
	cands := make([]Entry, 0, len(se.entries))
	for i := range se.entries {
		if se.entries[i].Live() {
			cands = append(cands, se.entries[i])
		}
	}
	vecs := se.vecs
	se.mu.Unlock()
	if len(cands) == 0 {
		return nil, nil
	}
	return se.store.rank(ctx, rankScope{board: se.board, dirs: se.dirs(), cands: cands, vecs: vecs}, query)
}

// Recall 返回本轮的召回块：正文已完整进前缀的固化条目不再重复；没有相关
// 记忆时返回空串。顺手记一条召回轨迹（LastRecall，面板用；不进前缀、不落盘）。
func (se *Session) Recall(ctx context.Context, query string) string {
	block, _ := se.RecallNames(ctx, query)
	return block
}

// RecallNames 同 Recall，另外返回本轮注入的记忆名（聊天引擎的回合追踪拿它当
// 「注入清单」；办公 / 文学引擎由回复里的 [MEM:name] 记触达，不需要这个）。
func (se *Session) RecallNames(ctx context.Context, query string) (string, []string) {
	hits, err := se.rank(ctx, query)
	if err != nil {
		slog.Warn("mnemo: 召回失败，本轮不注入记忆", "error", err)
		return "", nil
	}
	se.mu.Lock()
	inPrefix := se.inPrefix
	rest := make([]Hit, 0, len(hits))
	for i := range hits {
		if !inPrefix[hits[i].Name] {
			rest = append(rest, hits[i])
		}
	}
	se.mu.Unlock()
	block, packed := packRecallTraced(rest, se.store.opts.Params.RecallBudget, se.store.opts.Params.RecallEntryCap)
	trace := RecallTrace{Query: truncateRunes(strings.Join(strings.Fields(query), " "), 120), Candidates: len(rest), At: se.store.now()}
	names := make([]string, 0, len(packed))
	for i := range packed {
		trace.Names = append(trace.Names, packed[i].Name)
		names = append(names, packed[i].Name)
	}
	if len(hits) > 0 {
		trace.Reranked = hits[0].Reranked
	}
	se.mu.Lock()
	se.trace = trace
	se.mu.Unlock()
	return block, names
}

// ── 引用 ──────────────────────────────────────────────────────────────

// citationRe 匹配回复里的引用键 [MEM:name]（不分大小写，代码侧归一为小写）。
var citationRe = regexp.MustCompile(`(?i)\[MEM:([^\[\]\s:]{1,80})\]`)

// ExtractCitationNames 按出现顺序提取文本里的引用键并去重（小写）。
func ExtractCitationNames(text string) []string {
	if text == "" {
		return nil
	}
	matches := citationRe.FindAllStringSubmatch(text, -1)
	if len(matches) == 0 {
		return nil
	}
	seen := map[string]bool{}
	out := make([]string, 0, len(matches))
	for _, m := range matches {
		name := strings.ToLower(m[1])
		if seen[name] {
			continue
		}
		seen[name] = true
		out = append(out, name)
	}
	return out
}

// StripDangling 剥掉回复里解析不到的 [MEM:] 键（连同紧邻的一个前导空白）：
// 模型可能幻觉出不存在的名称，发给用户前清掉。命中与否以会话可见集里的在用
// 条目为准。返回清洗后的文本与被剥掉的键。
func (se *Session) StripDangling(text string) (string, []string) {
	names := ExtractCitationNames(text)
	if len(names) == 0 {
		return text, nil
	}
	var dangling []string
	for _, name := range names {
		if e, ok := se.Get(name); !ok || !e.Live() {
			dangling = append(dangling, name)
		}
	}
	if len(dangling) == 0 {
		return text, nil
	}
	cleaned := text
	for _, name := range dangling {
		re := regexp.MustCompile(`(?i)\s?\[MEM:` + regexp.QuoteMeta(name) + `\]`)
		cleaned = re.ReplaceAllString(cleaned, "")
	}
	return cleaned, dangling
}

// Touch 给本轮被引用的记忆各记一次使用（次数 +1、刷新最近使用）。返回实际
// 记上的名称。
func (se *Session) Touch(names []string) []string {
	now := se.store.now()
	se.mu.Lock()
	groups := map[Loc][]string{}
	var resolved []string
	for _, raw := range names {
		i, ok := se.byName[normalizeRef(raw)]
		if !ok || !se.entries[i].Live() {
			continue
		}
		e := &se.entries[i]
		groups[e.Loc] = append(groups[e.Loc], e.Name)
		resolved = append(resolved, e.Name)
		e.UseCount++
		e.LastUsed = now
	}
	se.mu.Unlock()
	if len(groups) == 0 {
		return nil
	}
	if ix, err := se.store.ix(); err == nil {
		for l, ns := range groups {
			if err := ix.touch(l, ns, now); err != nil {
				slog.Warn("mnemo: 记使用痕迹失败", "loc", l.String(), "error", err)
			}
		}
	}
	return resolved
}

// ── 前缀装配 ──────────────────────────────────────────────────────────

// buildPrefix 装配前缀块。整块（规则文档全文 + 固化 + 索引）不超阈值就全量；
// 超了规则文档只列路径与首行。
func (se *Session) buildPrefix() string {
	se.mu.Lock()
	live := make([]Entry, 0, len(se.entries))
	for i := range se.entries {
		if se.entries[i].Live() {
			live = append(live, se.entries[i])
		}
	}
	se.mu.Unlock()
	return se.renderPrefix(live, se.inPrefix)
}

// RebuildPrefix 按当前可见集重算前缀并原子替换（连同「哪些条目已完整进前缀」
// 的去重集）。会话很短的引擎不需要它——前缀到下一场会话才更新；进程级长存的
// 会话（聊天板块的引擎实例、普通对话的记忆会话）靠它让后来固化 / 取消固化
// 的条目尽快生效，代价是下一轮引擎前缀缓存失效一次。重算结果仍是确定的
// （按名排序、不含时间戳）。
func (se *Session) RebuildPrefix() {
	se.mu.Lock()
	live := make([]Entry, 0, len(se.entries))
	for i := range se.entries {
		if se.entries[i].Live() {
			live = append(live, se.entries[i])
		}
	}
	se.mu.Unlock()
	inPrefix := make(map[string]bool)
	prefix := se.renderPrefix(live, inPrefix)
	se.mu.Lock()
	se.prefix, se.inPrefix = prefix, inPrefix
	se.mu.Unlock()
}

// renderPrefix 渲染前缀：规则文档 + 固化条目正文 + 索引行。正文完整进固化块的
// 条目名记进 inPrefix（召回去重的唯一依据）。
func (se *Session) renderPrefix(live []Entry, inPrefix map[string]bool) string {
	docsFull, docsCompact := "", ""
	if se.docs != nil && len(se.docs.List) > 0 {
		var cf, cc strings.Builder
		cc.WriteString("Docs available:\n\n")
		for _, d := range se.docs.List {
			body := strings.TrimSpace(d.Body)
			fmt.Fprintf(&cf, "\n## %s (%s)\n\n%s\n", d.Path, d.Scope, body)
			cc.WriteString("- " + filepath.Base(d.Path) + " (" + string(d.Scope) + "): " + firstLine(body) + "\n")
		}
		cc.WriteString("\n")
		docsFull, docsCompact = cf.String(), cc.String()
	}
	pinned := se.pinnedBlock(live, inPrefix)
	index := se.indexBlock(live, inPrefix)
	if docsFull == "" && pinned == "" && index == "" {
		return ""
	}
	const header = "# Memory\n\n"
	if full := header + docsFull + pinned + index; len(full) <= se.opts.PrefixBudget {
		return full
	}
	return header + docsCompact + pinned + index
}

// firstLine 取正文首行，超过 160 字节在 UTF-8 边界截断。
func firstLine(body string) string {
	first := body
	if i := strings.Index(first, "\n"); i >= 0 {
		first = first[:i]
	}
	first = strings.TrimSpace(first)
	if len(first) > 160 {
		cut := 160
		for cut > 0 && first[cut]&0xC0 == 0x80 {
			cut--
		}
		first = first[:cut] + "…"
	}
	return first
}

// pinnedBlock 渲染固化正文块：只取固化且有正文的在用条目，按名称升序（前缀
// 稳定），单行化、截到单条上限。装不下的跳过继续，并在块尾追加溢出提示。
// 正文完整进块的条目名记进 inPrefix（召回去重的唯一依据）；被截断或被挤出的
// 不记——它们仍要走召回，不能两处皆失。
func (se *Session) pinnedBlock(live []Entry, inPrefix map[string]bool) string {
	pinned := make([]Entry, 0, len(live))
	for i := range live {
		if live[i].Pinned && strings.TrimSpace(live[i].Body) != "" {
			pinned = append(pinned, live[i])
		}
	}
	if len(pinned) == 0 {
		return ""
	}
	sort.SliceStable(pinned, func(i, j int) bool { return pinned[i].Name < pinned[j].Name })
	const header = "【固化记忆】\n"
	type cand struct {
		name string
		line string
		cut  bool
	}
	cands := make([]cand, 0, len(pinned))
	for i := range pinned {
		body := strings.Join(strings.Fields(pinned[i].Body), " ")
		cut := utf8.RuneCountInString(body) > pinnedBodyCap
		if cut {
			body = string([]rune(body)[:pinnedBodyCap-1]) + "…"
		}
		cands = append(cands, cand{name: pinned[i].Name, cut: cut,
			line: "- " + pinned[i].DisplayTitle() + " [MEM:" + pinned[i].Name + "]：" + body + "\n"})
	}
	written := utf8.RuneCountInString(header)
	if written >= se.opts.PinnedBudget {
		return ""
	}
	// 按名次贪心装预算：整行放不下就跳过、记溢出（不切行，后面更短的行仍可能
	// 装得下）。
	var emitted []cand
	var omitted []string
	for _, c := range cands {
		n := utf8.RuneCountInString(c.line)
		if written+n > se.opts.PinnedBudget {
			omitted = append(omitted, c.name)
			continue
		}
		written += n
		emitted = append(emitted, c)
	}
	// 溢出提示计入预算：放不下就逐级缩短点名数；所有形态都放不下时从已发射
	// 尾部逐条挪回溢出。内容优先于提示的点名数，但提示不能丢——「固化 = 必然
	// 在场」失守时，模型和用户都要看得到。
	notice := ""
	if len(omitted) > 0 {
		for {
			if n, ok := pinnedOverflowNotice(omitted, se.opts.PinnedBudget-written); ok {
				notice = n
				break
			}
			if len(emitted) == 0 {
				break // 挪空仍放不下：放弃提示，溢出名单如实留给召回侧
			}
			last := emitted[len(emitted)-1]
			emitted = emitted[:len(emitted)-1]
			written -= utf8.RuneCountInString(last.line)
			omitted = append([]string{last.name}, omitted...) // 尾部条目名称最大，升序保持
		}
	}
	if len(emitted) == 0 && notice == "" {
		return "" // 没有条目入块、提示也没挤进预算：零注入
	}
	var b strings.Builder
	b.WriteString(header)
	for _, c := range emitted {
		b.WriteString(c.line)
		if !c.cut {
			inPrefix[c.name] = true // 正文完整进块的才从召回去重
		}
	}
	b.WriteString(notice)
	return b.String()
}

// pinnedOverflowNotice 渲染块级溢出提示（点名至多三条），取放得下 budgetRunes
// 的最长形态；连最短形态都放不下返回 ok=false。
func pinnedOverflowNotice(omitted []string, budgetRunes int) (string, bool) {
	if len(omitted) == 0 {
		return "", true
	}
	maxShown := len(omitted)
	if maxShown > 3 {
		maxShown = 3
	}
	for shown := maxShown; shown >= 0; shown-- {
		var b strings.Builder
		fmt.Fprintf(&b, "（另有 %d 条固化记忆超出本块预算未入块", len(omitted))
		if shown > 0 {
			b.WriteString("：" + strings.Join(omitted[:shown], "、"))
			if shown < len(omitted) {
				b.WriteString(" 等")
			}
		}
		b.WriteString("；正文可用 memory_search 按名读取）\n")
		if utf8.RuneCountInString(b.String()) <= budgetRunes {
			return b.String(), true
		}
	}
	return "", false
}

// indexHint 是索引块的读法说明。
const indexHint = "以往会话沉淀的记忆。文件名即引用键——采纳某条时在句末标注 [MEM:名称]；正文每轮按相关度自动注入，也可用 memory_search 按名读取。"

// indexBlock 渲染索引行：在用条目一行一条、按名称升序，不含时间戳。正文已
// 完整进固化块的条目不再列（同一批记忆只列一遍）。超预算按行边界截断并追加提示。
func (se *Session) indexBlock(live []Entry, inPrefix map[string]bool) string {
	items := make([]Entry, 0, len(live))
	for i := range live {
		if !inPrefix[live[i].Name] {
			items = append(items, live[i])
		}
	}
	if len(items) == 0 {
		return ""
	}
	sort.SliceStable(items, func(i, j int) bool { return items[i].Name < items[j].Name })
	var lines strings.Builder
	for i := range items {
		lines.WriteString(indexLine(&items[i]) + "\n")
	}
	idx := strings.TrimSuffix(lines.String(), "\n")
	if len(idx) > se.opts.IndexBudget {
		idx = truncateIndexByLines(idx, se.opts.IndexBudget) + "\n…（记忆索引已截断，其余条目可用 memory_search 查询）"
	}
	return "\n## 记忆索引\n\n" + indexHint + "\n\n" + idx + "\n"
}

// truncateIndexByLines 在预算字节数内按行边界截断 s：只保留完整行，且不在
// 悬空的 markdown 链接处断开。只在 '\\n'（ASCII）处切，不会产生半个字。
func truncateIndexByLines(s string, budgetBytes int) string {
	if len(s) <= budgetBytes {
		return s
	}
	cut := strings.LastIndexByte(s[:budgetBytes], '\n')
	if cut < 0 {
		return "" // 预算内没有换行（首行就超预算）：宁丢整行，不切半个字
	}
	kept := s[:cut]
	for {
		start := unclosedLinkLineStart(kept)
		if start < 0 {
			break
		}
		kept = kept[:start]
		if kept == "" {
			break
		}
	}
	return strings.TrimSuffix(kept, "\n")
}

// unclosedLinkLineStart 返回 s 内第一个未闭合 markdown 链接的起始行偏移，没有
// 返回 -1。
func unclosedLinkLineStart(s string) int {
	i := 0
	for i < len(s) {
		rel := strings.IndexByte(s[i:], '[')
		if rel < 0 {
			return -1
		}
		open := i + rel
		relClose := strings.IndexByte(s[open+1:], ']')
		if relClose < 0 {
			return lineStartByte(s, open)
		}
		close := open + 1 + relClose
		relParen := strings.IndexByte(s[close+1:], '(')
		if relParen < 0 {
			i = close + 1 // 成对的方括号文本，不是链接
			continue
		}
		paren := close + 1 + relParen
		relEnd := strings.IndexByte(s[paren+1:], ')')
		if relEnd < 0 {
			return lineStartByte(s, open)
		}
		i = paren + 1 + relEnd + 1
	}
	return -1
}

// lineStartByte 返回 s 中包含 pos 的那一行的起始字节偏移。
func lineStartByte(s string, pos int) int {
	if nl := strings.LastIndexByte(s[:pos], '\n'); nl >= 0 {
		return nl + 1
	}
	return 0
}
