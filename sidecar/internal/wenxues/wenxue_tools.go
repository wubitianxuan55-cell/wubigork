// Package wenxues 文学 21 工具的移植层（M4.1）：V4 internal/app/{wenxue_tools,
// wenxue_book_build,wenxue_funnel}.go 逐字拷贝，机械改写见下（均已声明）。
//
//   - workRoot() → 包级 workRoot()（main 启动注入 GAEA_WENXUE_WORKDIR →
//     DSH_HOME → cwd；V5 口径：文学会话工作区=小说目录，当前书概念由工作区承载）；
//   - builtin.SessionDirFenceRule/Denied/DeniedWrite → 包内 sessionFence 同语义
//     复刻（MCP 裸 error，无 tool.Failure）；
//   - a.wenxueCharlibByID/ByName → 包内函数（charLib 包级缝，main 注入只读库）；
//   - a.wenxueExportDeliverable → longdocs.ExportDeliverable（M3.4 交付链复用，
//     book_build 原本就与 longdoc_build 同链）；
//   - tool.Tool 接口 → 包内 Tool 最小接口（Name/Description/Schema/Execute）；
//     SpaceTag/CachePaths 装配面方法保留（无消费方，零害）；
//   - characterlib 导入路径改写：sidecar/internal/characterlib 只读瘦客户端
//     （同包名同型签名，工具代码零改动；偏离见其包头）。
package wenxues

// wenxue_tools.go — 图文专属 agent 工具四族（2026-11-15 刀3）。
//
// 章节 / 角色 / 时间线 / 统计，命名 wenxue_* 前缀，仅装配进图文独立引擎
//（wenxueExtraTools，办公引擎 ExtraTools 不含 → 办公会话零出现）。
// 目录约定见 wenxue-workbench 技能（宽容匹配中文/英文目录名）：
//   章节/|chapters/、角色/|characters/、时间线/|timeline/、设定/|worldview/。
// 路径安全：V5 P1-① 口径（wxResolve：绝对直通/相对锚 workRoot，见 seams.go）；
// 写侧带 overwrite 显式闸（缺省 false，已存在即拒——宁拒不误改）。
// 契约行：RegistryMap 十五行（extra-app/work——刀3 原九件+定稿刀三件+角色库
// 导入刀一件+候选稿两件；2026-11-15 众神殿首刀收口批改口径归一），装配面守卫=
// wenxue_surface_probe_test.go census 三例。

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"runtime/debug"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"

	"gaea-sidecar/internal/characterlib"
)

// ── 工具骨架 ────────────────────────────────────────────────────

// wenxueTool 图文专属工具通用骨架：自声明 work 空间（SpaceTaggedTool），
// exec 在 Execute 时解析当前小说工作空间（切换工作空间即新锚）。
type wenxueTool struct {
	name     string
	desc     string
	schema   string
	readOnly bool
	run      func(args json.RawMessage) (string, error)
}

func (t *wenxueTool) Name() string        { return t.name }
func (t *wenxueTool) Description() string { return t.desc }
func (t *wenxueTool) Schema() json.RawMessage {
	return json.RawMessage(t.schema)
}
func (t *wenxueTool) ReadOnly() bool { return t.readOnly }
func (t *wenxueTool) SpaceTag() string {
	return "work" // 图文板块 work 锚（与其余 work 工具同空间装配语义）
}
func (t *wenxueTool) CachePaths(args json.RawMessage) []string {
	if t.readOnly {
		return nil
	}
	// 书锚从本次调用的参数里解：此处若读包级 bookOverride，拿到的是「最近一次
	// Execute」留下的值——缓存装配层问的时候那次调用可能还没执行，或已是别的书。
	if root := strings.TrimSpace(workRootFor(bookAnchorOf(args))); root != "" {
		// 图文写族可能同时改动章节/角色/时间线；按整本工作区失效最稳妥，
		// 且每回合缓存规模很小。
		return []string{root}
	}
	return nil
}

// execMu 串行化工具执行：bookOverride 是包级状态、workRoot() 到处在读，并发
// 的两次调用会互相改写对方的书锚——A 调用的章节落进 B 的书目录。同一会话的
// 旁车进程内串行执行（同一棵书树上的读-改-写本就不该交错）。
var execMu sync.Mutex

func (t *wenxueTool) Execute(_ context.Context, args json.RawMessage) (out string, err error) {
	execMu.Lock()
	defer execMu.Unlock()
	applyBookOverride(args) // V5 书库根多书并存：可选 book 参数覆写本次调用的书锚
	defer func() {
		bookOverride = ""
		// 工具内部的 panic 兜成错误回执：此前一次空指针/越界就带走整个旁车
		// 进程，这一会话的文学工具面全断。
		if r := recover(); r != nil {
			fmt.Fprintf(os.Stderr, "[wenxue] tool %s panicked: %v\n%s", t.name, r, debug.Stack())
			out, err = "", fmt.Errorf("工具内部异常，已中止: %v（若发生在写盘中途，请先核对目标文件）", r)
		}
	}()
	if !t.readOnly {
		// 写族的书锚检查在入口统一做（9 个写工具一处收口）。
		if err := wenxueWriteAnchorCheck(); err != nil {
			return "", err
		}
	}
	out, err = t.run(args)
	// A2 缓解（2026-12-15 日本之家大修会话报告）：多书书库下读面漏传 book 时按书库根
	// 解析——结果要么空要么错，看似成功最伤人。回执头部强制警告，不许静默。
	// （schema 已把 book 声明进 properties，模型应常传；此警告兜漏网。）
	if err == nil && t.readOnly && multiBookRootNoAnchor() {
		out = "⚠ 未传 book：本次按书库根（" + workRootValue + "）解析，书库根是多书并存——后续 wenxue_* 调用请显式传 book（书目录名或书的绝对路径）。\n" + out
	}
	return out, err
}

// multiBookRootNoAnchor 本次调用是否处于「多书书库 + 未传 book」状态（只读告警面用）。
func multiBookRootNoAnchor() bool {
	if bookOverride != "" || wenxueRootLooksLikeBook(workRootValue) {
		return false
	}
	entries, err := os.ReadDir(workRootValue)
	if err != nil {
		return false
	}
	for _, e := range entries {
		if e.IsDir() && !strings.HasPrefix(e.Name(), ".") && wenxueRootLooksLikeBook(filepath.Join(workRootValue, e.Name())) {
			return true
		}
	}
	return false
}

// wenxueRootLooksLikeBook 根目录本身是不是一本书（旧式单书工作区：根下直接有
// 章节//定稿/ 或 书籍信息.md）。
func wenxueRootLooksLikeBook(root string) bool {
	if strings.TrimSpace(root) == "" {
		return false
	}
	if wenxueFindDir(root, "chapters") != "" || wenxueFindDir(root, "final") != "" {
		return true
	}
	info, err := os.Stat(filepath.Join(root, "书籍信息.md"))
	return err == nil && !info.IsDir()
}

// wenxueBookNames 列书库根下的书目录名（回执里给模型自查用，至多 12 个）。
func wenxueBookNames(root string) string {
	entries, err := os.ReadDir(root)
	if err != nil {
		return "（书库根读取失败）"
	}
	names := []string{}
	for _, e := range entries {
		if !e.IsDir() || strings.HasPrefix(e.Name(), ".") {
			continue
		}
		if wenxueRootLooksLikeBook(filepath.Join(root, e.Name())) {
			names = append(names, e.Name())
		}
		if len(names) >= 12 {
			names = append(names, "…")
			break
		}
	}
	if len(names) == 0 {
		return "（暂无）"
	}
	return strings.Join(names, "、")
}

// wenxueWriteAnchorCheck 写族的书锚检查：
//   - 没给 book：只有书库根本身就是一本书（旧式单书工作区）才放行。多书书库下
//     不指定 book 的写入会落进书库根自己的 章节/，成为哪本书都不属于的散章。
//   - 给了 book 但目录不存在：拒——书名打错时 wenxueEnsureDir 会在错名下凭空
//     建出一棵新书骨架；回执列出书库根下现有的书。
//   - 相对书名带 ..（越出书库根）：拒；绝对路径是显式意图，照旧直通。
func wenxueWriteAnchorCheck() error {
	if bookOverride == "" {
		if wenxueRootLooksLikeBook(workRootValue) {
			return nil
		}
		return fmt.Errorf("书库根（%s）是多书书库：写入必须指定 book（书目录名或书的绝对路径）。新书先在文学面板「新建书」，再以该书目录名调用。现有书：%s",
			workRootValue, wenxueBookNames(workRootValue))
	}
	if !filepath.IsAbs(bookOverride) {
		clean := filepath.Clean(filepath.FromSlash(bookOverride))
		if filepath.IsAbs(clean) || clean == ".." || strings.HasPrefix(clean, ".."+string(filepath.Separator)) {
			return fmt.Errorf("book 相对书名不得越出书库根: %s", bookOverride)
		}
	}
	root := workRoot()
	if info, err := os.Stat(root); err != nil || !info.IsDir() {
		return fmt.Errorf("book 指向的目录不存在: %s（现有书：%s）", root, wenxueBookNames(workRootValue))
	}
	return nil
}

// wenxueExtraTools 图文引擎专属工具装配单点（只进 wx boot.Build 的 ExtraTools）。
func WenxueExtraTools() []Tool {
	return []Tool{
		wenxueChapterListTool(),
		wenxueChapterReadTool(),
		wenxueBriefingTool(),
		wenxueChapterWriteTool(),
		wenxueCandidateWriteTool(),
		wenxueCandidatePromoteTool(),
		wenxueCharacterListTool(),
		wenxueCharacterReadTool(),
		wenxueCharacterWriteTool(),
		wenxueCharacterImportTool(),
		wenxueTimelineReadTool(),
		wenxueTimelineAppendTool(),
		wenxueStatsTool(),
		wenxueQualityCheckTool(),
		wenxueStyleReportTool(),
		wenxueFinalListTool(),
		wenxueFinalReadTool(),
		wenxueFinalWriteTool(),
		wenxueFinalSyncTool(),
		wenxueChapterDeliverTool(),
		wenxueBookBuildTool(),
	}
}

// ── 目录约定与共享 helper ────────────────────────────────────────

// wenxueDirCandidates 目录约定宽容匹配（中/英文目录名，按优先序）。
func wenxueDirCandidates(root, kind string) []string {
	switch kind {
	case "chapters":
		return []string{"章节", "chapters", "正文"}
	case "characters":
		return []string{"角色", "characters", "人物"}
	case "timeline":
		return []string{"时间线", "timeline"}
	case "settings":
		return []string{"设定", "worldview", "设定集"}
	case "final":
		// 定稿域（2026-11-15 阅读刀）：只放发布稿不放草稿；agent 经
		// wenxue_final_* 读写，阅读标签页据此生成目录与阅读窗。
		return []string{"定稿", "final", "finalized"}
	}
	return nil
}

// wenxueFindDir 返回工作区内第一个存在的约定目录（相对路径；无则空串）。
func wenxueFindDir(root, kind string) string {
	for _, name := range wenxueDirCandidates(root, kind) {
		rel := filepath.ToSlash(name)
		if abs, err := wxResolve(root, rel); err == nil {
			if info, err := os.Stat(abs); err == nil && info.IsDir() {
				return rel
			}
		}
	}
	return ""
}

// wenxueEnsureDir 取约定目录（无则建首选中文名），返回工作区相对路径。
func wenxueEnsureDir(root, kind string) string {
	if rel := wenxueFindDir(root, kind); rel != "" {
		return rel
	}
	rel := filepath.ToSlash(wenxueDirCandidates(root, kind)[0])
	abs, err := wxResolve(root, rel)
	if err == nil {
		_ = os.MkdirAll(abs, 0o755)
	}
	return rel
}

// wenxueCountWords 中文语感字数：非空白 rune 计数。
func wenxueCountWords(s string) int {
	n := 0
	for _, r := range s {
		if !unicode.IsSpace(r) {
			n++
		}
	}
	return n
}

// wenxueCountHanzi 纯汉字数：只数 Han 区字符（不含标点/空白/拉丁）。
// 2026-11-23 实测反馈：写作技能门禁按「正文汉字数」判定（3000 字线），
// 旧口径（非空白 rune 含标点）恒比汉字数虚高，模型对线会误判——回执双口径
// 并报，技能阈值一律对 hanzi。
func wenxueCountHanzi(s string) int {
	n := 0
	for _, r := range s {
		if unicode.Is(unicode.Han, r) {
			n++
		}
	}
	return n
}

const wenxueWordCountRule = "字数=Unicode 非空白字符数（rune；含标点，不含空格/换行/制表符）；hanzi=纯汉字数（只数 Han 区字符，不含标点/空白）——技能字数门禁（如 ≥3000）一律对 hanzi 对线；contentChars=全文含空白的 Unicode 字符数；三个口径均含章标题行（与外部脚本对账时注意扣除，实测差 7-10 字）"

// wenxueHanziGate 字数门禁（2026-11-23 实测反馈「不过线不要当成写完」）：
// minHanzi>0 且 hanzi 不达线时拒写；maxHanzi>0 且 hanzi 超线时拒写（2026-12-15
// 日本之家报告：第2章写到 9139 字超口径上限没人拦）。双线皆硬闸，宁拒不误标完成。
func wenxueHanziGate(tool, content string, minHanzi, maxHanzi int) error {
	if minHanzi <= 0 && maxHanzi <= 0 {
		return nil
	}
	hanzi := wenxueCountHanzi(content)
	if minHanzi > 0 && hanzi < minHanzi {
		return fmt.Errorf("字数门禁未过（%s）：正文汉字 %d < 要求 %d（口径：纯汉字不含标点/空白；扩写后再交，不要口头估算）", tool, hanzi, minHanzi)
	}
	if maxHanzi > 0 && hanzi > maxHanzi {
		return fmt.Errorf("字数门禁未过（%s）：正文汉字 %d > 上限 %d（口径：纯汉字不含标点/空白；超口径上限，删削或拆章后再交，不要口头估算）", tool, hanzi, maxHanzi)
	}
	return nil
}

// wenxueArchiveOverwritten 覆盖前把旧稿归档到 .gaea/archives/chapters/
// （2026-12-15 日本之家报告：直写覆盖丢旧稿靠手动备份；归档=候选转正的
// 「原稿-时间戳」同款惯例）。归档失败返回空串只降级，不阻断主流程。
// 每书保留最近 10 份（多代理报告 D：每次覆盖都新增归档会无限堆积——超出
// 按文件名时间戳序删最旧；失败忽略）。
func wenxueArchiveOverwritten(root, rel string) string {
	old, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(rel)))
	if err != nil {
		return ""
	}
	dir := filepath.Join(root, ".gaea", "archives", "chapters")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return ""
	}
	stem := strings.TrimSuffix(filepath.Base(rel), filepath.Ext(rel))
	name := fmt.Sprintf("%s-%s-%s.md", stem, time.Now().Format("20060102-150405"), randomSuffix(3))
	target := filepath.Join(dir, name)
	if err := os.WriteFile(target, old, 0o644); err != nil {
		return ""
	}
	const keep = 10
	if ents, err := os.ReadDir(dir); err == nil && len(ents) > keep {
		var names []string
		for _, e := range ents {
			if !e.IsDir() && strings.HasSuffix(e.Name(), ".md") {
				names = append(names, e.Name())
			}
		}
		sort.Strings(names) // 名字含时间戳前缀→字典序=时间序
		for _, n := range names[:len(names)-keep] {
			_ = os.Remove(filepath.Join(dir, n))
		}
	}
	if relArc, rerr := filepath.Rel(root, target); rerr == nil {
		return filepath.ToSlash(relArc)
	}
	return name
}

// wenxueIsUnderFinalDir 报告 rel 是否落在定稿域目录内（域隔离判据：章节
// 工具不写定稿、定稿工具只写定稿——草稿/定稿分离由工具域强制）。
func wenxueIsUnderFinalDir(root, rel string) bool {
	rel = filepath.ToSlash(strings.TrimSpace(rel))
	if rel == "" {
		return false
	}
	rel = strings.TrimSuffix(rel, "/") + "/"
	for _, cand := range wenxueDirCandidates(root, "final") {
		if strings.HasPrefix(rel, cand+"/") || rel == cand+"/" {
			return true
		}
	}
	return false
}

// wenxueIsUnderCandidateDir 候选稿域（<章节目录>/候选/）判据——chapter_write
// 对称定稿域闸（2026-11-17 审查批3）：否则 overwrite=true 可覆写候选文件，
// 绕过 wenxue_candidate_write 的 overwrite 闸。
func wenxueIsUnderCandidateDir(root, rel string) bool {
	rel = filepath.ToSlash(strings.TrimSpace(rel))
	if rel == "" {
		return false
	}
	rel = strings.TrimSuffix(rel, "/") + "/"
	for _, cand := range wenxueDirCandidates(root, "chapters") {
		if strings.HasPrefix(rel, cand+"/候选/") {
			return true
		}
	}
	return false
}

// wenxueChapterMeta 解析章节文件名：前导数字=章号，其后分隔符后=标题。
type wenxueChapterMeta struct {
	Path    string `json:"path"`
	Name    string `json:"name"`
	Number  int    `json:"number"`
	Title   string `json:"title"`
	Words   int    `json:"words"`
	ModTime int64  `json:"modTime"`
}

// wenxueStemNumber 从文件名 stem 提取章号与标题余部：前导 ASCII 数字=章号，
// 其后分隔符剥离=标题；无前导数字 → 章号 0、标题=整个 stem（ok=false）。
// 共享章号 helper（2026-11-15 众神殿首刀）：章节文件解析与告警单一来源——
// 中文序号（第一章.md）不可解析，落 Number=0，由 wenxueChapterWarnings 显式告警。
func wenxueStemNumber(stem string) (number int, title string, ok bool) {
	i := 0
	for i < len(stem) && stem[i] >= '0' && stem[i] <= '9' {
		i++
	}
	if i == 0 {
		return 0, strings.TrimSpace(stem), false
	}
	n, err := strconv.Atoi(stem[:i])
	if err != nil {
		return 0, strings.TrimSpace(stem), false
	}
	return n, strings.TrimSpace(strings.TrimLeft(stem[i:], "-_ .：:")), true
}

// wenxueParseChapterFile 解析单个章节文件（缺文件/目录/非法路径返回 ok=false）。
func wenxueParseChapterFile(root, rel string) (wenxueChapterMeta, bool) {
	abs, err := wxResolve(root, rel)
	if err != nil {
		return wenxueChapterMeta{}, false
	}
	info, err := os.Stat(abs)
	if err != nil || info.IsDir() {
		return wenxueChapterMeta{}, false
	}
	ext := strings.ToLower(filepath.Ext(abs))
	if ext != ".md" && ext != ".markdown" && ext != ".txt" {
		return wenxueChapterMeta{}, false
	}
	meta := wenxueChapterMeta{Path: filepath.ToSlash(rel), Name: filepath.Base(abs), ModTime: info.ModTime().UnixMilli()}
	stem := strings.TrimSuffix(meta.Name, filepath.Ext(meta.Name))
	meta.Number, meta.Title, _ = wenxueStemNumber(stem)
	if b, err := os.ReadFile(abs); err == nil {
		meta.Words = wenxueCountWords(string(b))
	}
	return meta, true
}

// wenxueListChaptersWithFallback 枚举约定章节目录全部章节（无约定目录时回退
// 工作区根一层的 md/txt），按 章号→文件名 排序；第二返回值报告是否走了根
// 目录回退（wenxue_chapter_list 告警判据）。
func wenxueListChaptersWithFallback(root string) ([]wenxueChapterMeta, bool) {
	out := []wenxueChapterMeta{}
	dir := wenxueFindDir(root, "chapters")
	fellBack := dir == ""
	scanDirs := []string{}
	if dir != "" {
		scanDirs = append(scanDirs, dir)
	} else {
		scanDirs = append(scanDirs, ".")
	}
	for _, d := range scanDirs {
		abs, err := wxResolve(root, d)
		if err != nil {
			continue
		}
		entries, err := os.ReadDir(abs)
		if err != nil {
			continue
		}
		for _, e := range entries {
			if e.IsDir() || strings.HasPrefix(e.Name(), ".") {
				continue
			}
			rel := e.Name()
			if d != "." {
				rel = d + "/" + e.Name()
			}
			if m, ok := wenxueParseChapterFile(root, rel); ok {
				out = append(out, m)
			}
		}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Number != out[j].Number {
			return out[i].Number < out[j].Number
		}
		return out[i].Name < out[j].Name
	})
	return out, fellBack
}

// wenxueListChapters 枚举章节（不关心回退判据的调用面）。
func wenxueListChapters(root string) []wenxueChapterMeta {
	out, _ := wenxueListChaptersWithFallback(root)
	return out
}

// wenxueChapterWarnings 章节清单窄告警（2026-11-15 众神殿首刀，列表级两条
// 上限、不逐文件重复；纯函数，挂 wenxue_chapter_list 回执 warnings 字段）：
// ① 存在章号未解析文件（前导无阿拉伯数字，含「第一章.md」式中文序号）→ 一条；
// ② 无约定目录走了根目录回退 → 一条。
func wenxueChapterWarnings(chapters []wenxueChapterMeta, fellBack bool) []string {
	var out []string
	unnumbered := 0
	for _, c := range chapters {
		if c.Number == 0 {
			unnumbered++
		}
	}
	if unnumbered > 0 {
		out = append(out, fmt.Sprintf("有 %d 个章节文件章号未解析（文件名需以阿拉伯数字开头，如 001-标题.md；中文序号如「第一章」不可解析）；这些文件按文件名排序", unnumbered))
	}
	if fellBack {
		out = append(out, "未找到约定章节目录（章节/chapters/正文），已回退扫描工作区根一层")
	}
	return out
}

// wenxueJSON 统一 JSON 回执（工具结果文本形态）。
func wenxueJSON(v any) (string, error) {
	b, err := json.Marshal(v)
	if err != nil {
		return "", err
	}
	return string(b), nil
}

// wenxueReadBody 读工作区文件全文（非法路径/缺文件返回错误）。会话件围栏：
// .gaea/sessions/ 子树结构化拒绝（历史会话走 @会话/session_search；同
// builtin 会话件围栏 2026-11-16）。
func wenxueReadBody(root, rel string) (string, os.FileInfo, error) {
	abs, err := wxResolve(root, rel)
	if err != nil {
		return "", nil, fmt.Errorf("非法工作区相对路径: %s", rel)
	}
	if sessionFenceHit(abs) {
		return "", nil, sessionFenceErr("图文读族工具读取", rel)
	}
	info, err := os.Stat(abs)
	if err != nil {
		return "", nil, fmt.Errorf("文件不存在: %s", rel)
	}
	if info.IsDir() {
		return "", nil, fmt.Errorf("目标是目录: %s", rel)
	}
	b, err := os.ReadFile(abs)
	if err != nil {
		return "", nil, err
	}
	return string(b), info, nil
}

func wenxueRevision(body string) string {
	sum := sha256.Sum256([]byte(body))
	return fmt.Sprintf("%x", sum[:])
}

// wenxueWriteFence 写侧会话件围栏（2026-11-17 审查批2 刀2，读侧 wenxueReadBody
// 同源对称面）：写族自由 path 参数不得落 .gaea/sessions/ 内部事件流。
// 候选/提升两工具路径由章节清单派生（有界）不过此闸。
func wenxueWriteFence(toolName, abs string) error {
	if sessionFenceHit(abs) {
		return sessionFenceErr(toolName+" 写入", abs)
	}
	return nil
}

// wenxueWriteFileAtomic 整文件原子替换：先写同目录临时文件再改名到位，不
// truncate 原文件（半截写入/中途被杀时原文件仍完好）。
func wenxueWriteFileAtomic(abs string, data []byte) error {
	dir := filepath.Dir(abs)
	tmp, err := os.CreateTemp(dir, "."+filepath.Base(abs)+".*.tmp")
	if err != nil {
		return err
	}
	tmpName := tmp.Name()
	_, werr := tmp.Write(data)
	cerr := tmp.Close()
	if werr == nil {
		werr = cerr
	}
	if werr == nil {
		werr = os.Rename(tmpName, abs)
	}
	if werr != nil {
		_ = os.Remove(tmpName)
		return werr
	}
	return nil
}

func wenxueLocateChapter(root, rawPath string, number int) (wenxueChapterMeta, string, error) {
	rel := filepath.ToSlash(strings.TrimSpace(rawPath))
	for _, c := range wenxueListChapters(root) {
		if (rel != "" && c.Path == rel) || (rel == "" && number > 0 && c.Number == number) {
			body, _, err := wenxueReadBody(root, c.Path)
			return c, body, err
		}
	}
	return wenxueChapterMeta{}, "", fmt.Errorf("未定位到章节（path=%q number=%d）；先用 wenxue_chapter_list 查看清单", rawPath, number)
}

// ── 章节族 ──────────────────────────────────────────────────────

func wenxueChapterListTool() *wenxueTool {
	return &wenxueTool{
		name: "wenxue_chapter_list",
		desc: "列出当前小说全部章节（章号/标题/字数/修改时间，按序号排序）。写作前用它把握全局进度。",
		// schema 无参数（众神殿首刀删假 dir：执行体从不解析输入目录，清单
		// 恒按约定目录自动探测；回执 dir 字段=探测结果）。
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			root := workRoot()
			chapters, fellBack := wenxueListChaptersWithFallback(root)
			total := 0
			for _, c := range chapters {
				total += c.Words
			}
			out := map[string]any{
				"dir":           wenxueFindDir(root, "chapters"),
				"count":         len(chapters),
				"totalWords":    total,
				"chapters":      chapters,
				"wordCountRule": wenxueWordCountRule,
			}
			if w := wenxueChapterWarnings(chapters, fellBack); len(w) > 0 {
				out["warnings"] = w // 仅告警非空时携带（低影响契约）
			}
			return wenxueJSON(out)
		},
	}
}

func wenxueChapterReadTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_chapter_read",
		desc:     "读一章正文：内容+章号/标题/字数+前后章接口（prevTail/nextHead）。回执带 words/hanzi 基线（门禁按 hanzi 对线）。按 path 或 number 定位。tail_chars 只取本章结尾 N 字（对齐接口不必整章读入）；max_chars 截断正文防大 JSON。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"path":{"type":"string","description":"章节文件工作区相对路径（优先）"},"number":{"type":"integer","description":"章号（path 缺省时按号定位）"},"prevTail":{"type":"integer","description":"附上一章结尾字符数，缺省 200"},"nextHead":{"type":"integer","description":"附下一章开头字符数（接口衔接），缺省 0 不附"},"tail_chars":{"type":"integer","description":"只取本章结尾 N 字（正文截尾，对齐下一章接口用；content 字段替换为结尾片段并带 truncated:true）"},"max_chars":{"type":"integer","description":"正文截断上限字符数（超限截断并带 truncated:true，防整章大 JSON）"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Path     string `json:"path"`
				Number   int    `json:"number"`
				PrevTail int    `json:"prevTail"`
				NextHead int    `json:"nextHead"`
				TailChars int  `json:"tail_chars"`
				MaxChars int  `json:"max_chars"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			root := workRoot()
			chapters := wenxueListChapters(root)
			idx := -1
			if in.Path != "" {
				for i, c := range chapters {
					if c.Path == filepath.ToSlash(strings.TrimSpace(in.Path)) {
						idx = i
						break
					}
				}
			} else if in.Number > 0 {
				for i, c := range chapters {
					if c.Number == in.Number {
						idx = i
						break
					}
				}
			}
			if idx < 0 {
				return "", fmt.Errorf("未定位到章节（path=%q number=%d）；先用 wenxue_chapter_list 查看清单", in.Path, in.Number)
			}
			body, _, err := wenxueReadBody(root, chapters[idx].Path)
			if err != nil {
				return "", err
			}
			// tail_chars/max_chars（2026-12-15 日本之家多代理报告 E：对齐接口只需章尾，
			// 整章近万字 JSON 白读）——截尾/截断都带 truncated 标记，统计口径仍按全文。
			truncated := false
			if in.TailChars > 0 {
				r := []rune(body)
				if len(r) > in.TailChars {
					body = string(r[len(r)-in.TailChars:])
					truncated = true
				}
			} else if in.MaxChars > 0 {
				r := []rune(body)
				if len(r) > in.MaxChars {
					body = string(r[:in.MaxChars]) + "…（截断）"
					truncated = true
				}
			}
			out := map[string]any{"chapter": chapters[idx], "content": body,
				// 字数基线（fb-稚龙-1211 fb…2）：words/hanzi 双口径同 write 回执，
				// 供设 min_hanzi 门禁时按 hanzi 原稿基线换算，不再拿 words 猜。
				"words": wenxueCountWords(body), "hanzi": wenxueCountHanzi(body)}
			if truncated {
				out["truncated"] = true
			}
			if in.PrevTail <= 0 {
				in.PrevTail = 200
			}
			if idx > 0 {
				prevBody, _, err := wenxueReadBody(root, chapters[idx-1].Path)
				if err == nil {
					r := []rune(prevBody)
					if len(r) > in.PrevTail {
						r = r[len(r)-in.PrevTail:]
					}
					out["prevTail"] = map[string]any{"chapter": chapters[idx-1].Number, "title": chapters[idx-1].Title, "text": string(r)}
				}
			}
			// 下一章开头（fb-稚龙-1211 #12 接口注入轻量版）：续写衔接的接口面
			// 一并给齐，子代理不再为核对接口越界读邻章。
			if in.NextHead > 0 && idx+1 < len(chapters) {
				nextBody, _, err := wenxueReadBody(root, chapters[idx+1].Path)
				if err == nil {
					r := []rune(nextBody)
					if len(r) > in.NextHead {
						r = r[:in.NextHead]
					}
					out["nextHead"] = map[string]any{"chapter": chapters[idx+1].Number, "title": chapters[idx+1].Title, "text": string(r)}
				}
			}
			return wenxueJSON(out)
		},
	}
}

func wenxueChapterWriteTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_chapter_write",
		desc:     "写/建一章：全量覆盖或新建。overwrite=false 时目标已存在即拒；回执带 words/hanzi 双口径与门禁判定、前后章衔接；min_hanzi/max_hanzi 双向字数硬门禁（不过线拒写）；overwrite=true 覆盖时旧稿自动归档到 .gaea/archives/chapters/（回执 archivedPrevious）；dry_run=true 只验证与计数不落盘（落盘前看字数/门禁，免草稿来回）。纯文字修订传 task_kind=revision，写回 stale 提示降级为 note。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"path":{"type":"string","description":"目标文件工作区相对路径（缺省按 number+title 在约定章节目录生成 序号-标题.md）"},"number":{"type":"integer","description":"章号（用于定位/命名）"},"title":{"type":"string","description":"章节标题（新建命名用）"},"content":{"type":"string","description":"章节正文全文"},"overwrite":{"type":"boolean","description":"允许覆盖已存在文件，缺省 false；覆盖时旧稿自动归档到 .gaea/archives/chapters/（每书保留最近 10 份）"},"min_hanzi":{"type":"integer","description":"字数硬门禁下限：正文纯汉字数最低线（如本书契约要求 3000 就传 3000）；不过线拒写，缺省不设线"},"max_hanzi":{"type":"integer","description":"字数硬门禁上限：正文纯汉字数最高线（如本书口径日常章 4200 上限就传 4200）；超线拒写，缺省不设线"},"target_hanzi":{"type":"integer","description":"字数目标（软带不拦）：回执给「距目标差/超 N 字」——硬边界之外的目标口径（如目标 4800–6500 传中值）"},"dry_run":{"type":"boolean","description":"只验证与计数、不落盘：已存在章不吃存在性拦截（带 needOverwrite 提示）；回执带目标路径/existed/门禁判定/双口径字数"},"writeback_off":{"type":"boolean","description":"关掉回执的回写提醒（writeback 段）——子代理只写章/同事件重写时派发侧显式关掉，免 stale 催写噪音"},"task_kind":{"type":"string","enum":["plot","revision"],"description":"任务性质（缺省 plot）：revision=纯文字修订，写回 stale 提示降级为 note"}},"required":["content"],"additionalProperties":false}`,
		readOnly: false,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Path         string `json:"path"`
				Number       int    `json:"number"`
				Title        string `json:"title"`
				Content      string `json:"content"`
				Overwrite    bool   `json:"overwrite"`
				MinHanzi     int    `json:"min_hanzi"`
				MaxHanzi     int    `json:"max_hanzi"`
				TargetHanzi  int    `json:"target_hanzi"`
				DryRun       bool   `json:"dry_run"`
				WritebackOff bool   `json:"writeback_off"`
				TaskKind     string `json:"task_kind"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			if strings.TrimSpace(in.Content) == "" {
				return "", fmt.Errorf("content 为空（清稿请明确 overwrite=true 且 content 给出占位说明）")
			}
			// 标题行自动补齐（fb-稚龙-1211 第三批 #1，high）：传 title 而正文
			// 首行无标题行时自动补「# title」——批次 33 实弹 title 与 content
			// 脱节丢标题行，回执无异常，靠父代理复核文件头才发现。
			titleInjected := false
			if strings.TrimSpace(in.Title) != "" {
				first := ""
				for _, ln := range strings.Split(in.Content, "\n") {
					if t := strings.TrimSpace(ln); t != "" {
						first = t
						break
					}
				}
				if !strings.HasPrefix(first, "#") {
					in.Content = "# " + strings.TrimSpace(in.Title) + "\n\n" + strings.TrimLeft(in.Content, "\n")
					titleInjected = true
				}
			}
			// 正文口径（第三批 #3）：不含标题行的 words/hanzi——外部脚本对账
			// 用（check_style 口径不含标题行，全文口径恒差 7-10 字）。
			bodyOnly := in.Content
			if strings.HasPrefix(strings.TrimSpace(bodyOnly), "#") {
				if i := strings.IndexByte(bodyOnly, '\n'); i >= 0 {
					bodyOnly = bodyOnly[i+1:]
				}
			}
			root := workRoot()
			rel := filepath.ToSlash(strings.TrimSpace(in.Path))
			if rel == "" {
				dir := ""
				if in.DryRun {
					// dry_run 不落盘：用约定目录候选名生成路径即可，不建目录
					//（此前走 wenxueEnsureDir，dry_run 会留下空的 章节/ 目录）。
					dir = wenxueDirCandidates(root, "chapters")[0]
				} else {
					dir = wenxueEnsureDir(root, "chapters")
				}
				num := in.Number
				title := strings.TrimSpace(in.Title)
				if title == "" {
					if num <= 0 {
						return "", fmt.Errorf("path 缺省时需提供 number 或 title（否则章节文件无法命名）")
					}
					title = "未命名"
				}
				// 同章号已有文件→沿用其文件名（保住原命名）；否则按全书既有
				// 风格生成新名（fb-wenxue-1210 #3：带中文序号段的书沿用同款）。
				if num > 0 {
					for _, c := range wenxueListChapters(root) {
						if c.Number == num {
							rel = c.Path
							break
						}
					}
				}
				if rel == "" {
					var existing []string
					for _, c := range wenxueListChapters(root) {
						existing = append(existing, c.Path)
					}
					rel = fmt.Sprintf("%s/%s.md", dir, wenxueNewChapterFilename(existing, num, title))
				}
			}
			// 绝对路径收编（fb-稚龙-1211 第三批 #7）：工作区内绝对路径直接转
			// 相对——原报「非法工作区相对路径」文案误导（收到的恰是绝对路径）；
			// 工作区外如实点名。
			if filepath.IsAbs(rel) {
				if r, rerr := filepath.Rel(root, filepath.Clean(rel)); rerr == nil && r != ".." && !strings.HasPrefix(r, ".."+string(filepath.Separator)) {
					rel = filepath.ToSlash(r)
				} else {
					return "", fmt.Errorf("仅接受工作区相对路径（如 章节/xxx.md），收到工作区外绝对路径: %s", rel)
				}
			}
			abs, err := wxResolve(root, rel)
			if err != nil {
				return "", fmt.Errorf("仅接受工作区相对路径（如 章节/xxx.md），无法解析入参: %s", rel)
			}
			if ferr := wenxueWriteFence("wenxue_chapter_write", abs); ferr != nil {
				return "", ferr
			}
			if wenxueIsUnderFinalDir(root, rel) {
				return "", fmt.Errorf("定稿目录（%s）请用 wenxue_final_write——章节工具不写定稿，防草稿入库", wenxueFindDir(root, "final"))
			}
			if wenxueIsUnderCandidateDir(root, rel) {
				return "", fmt.Errorf("候选稿域（章节/候选/）请用 wenxue_candidate_write——章节工具不写候选，防绕过候选 overwrite 闸")
			}
			if ext := strings.ToLower(filepath.Ext(abs)); ext != ".md" && ext != ".markdown" && ext != ".txt" {
				return "", fmt.Errorf("章节正文仅支持 md/markdown/txt，收到 %s", ext)
			}
			// 字数硬门禁（写盘前判，不过线不落盘不标完成）。
			if err := wenxueHanziGate("wenxue_chapter_write", in.Content, in.MinHanzi, in.MaxHanzi); err != nil {
				return "", err
			}
			existed := false
			if info, err := os.Stat(abs); err == nil {
				existed = true
				// dry_run 不吃存在性拦截（2026-12-15 多代理报告 A：干跑本意就是
				// 落盘前看数——已存在章给计数预览 + needOverwrite 提示，不拦）。
				if !in.Overwrite && !in.DryRun {
					return "", fmt.Errorf("目标已存在（%d 字节，%s）；确认覆盖请传 overwrite=true（旧稿会自动归档）", info.Size(), info.ModTime().Format("15:04:05"))
				}
			}
			// dry_run（2026-12-15 日本之家报告：落盘前看不到字数，草稿来回两趟）：
			// 门禁/路径闸都过了才到这——只回验证与计数，不建目录不落盘不记账。
			if in.DryRun {
				hz := wenxueCountHanzi(in.Content)
				out := map[string]any{
					"dryRun": true, "target": rel, "existed": existed,
					"words": wenxueCountWords(in.Content), "hanzi": hz,
					"wordsBody": wenxueCountWords(bodyOnly), "hanziBody": wenxueCountHanzi(bodyOnly),
					"contentChars": utf8.RuneCountInString(in.Content), "bytes": len(in.Content),
					"wordCountRule": wenxueWordCountRule,
				}
				if existed && !in.Overwrite {
					out["needOverwrite"] = "目标已存在：正式落盘需传 overwrite=true（旧稿自动归档）"
				}
				g := fmt.Sprintf("hanzi=%d", hz)
				if in.MinHanzi > 0 {
					g += fmt.Sprintf(" ≥ 下限%d 达标", in.MinHanzi)
				}
				if in.MaxHanzi > 0 {
					g += fmt.Sprintf(" ≤ 上限%d 达标", in.MaxHanzi)
				}
				if in.TargetHanzi > 0 {
					delta := hz - in.TargetHanzi
					if delta >= 0 {
						g += fmt.Sprintf("；距目标 %d：超 %d", in.TargetHanzi, delta)
					} else {
						g += fmt.Sprintf("；距目标 %d：差 %d", in.TargetHanzi, -delta)
					}
					out["hanziTarget"] = map[string]any{"target": in.TargetHanzi, "delta": delta}
				}
				if in.MinHanzi > 0 || in.MaxHanzi > 0 || in.TargetHanzi > 0 {
					out["hanziGate"] = g + "（口径：纯汉字）"
				}
				b, _ := json.Marshal(out)
				return string(b), nil
			}
			archived := ""
			if existed && in.Overwrite {
				archived = wenxueArchiveOverwritten(root, rel)
			}
			if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
				return "", err
			}
			prevWords := 0
			if b, err := os.ReadFile(abs); err == nil {
				prevWords = wenxueCountWords(string(b))
			}
			if err := os.WriteFile(abs, []byte(in.Content), 0o644); err != nil {
				return "", err
			}
			meta, _ := wenxueParseChapterFile(root, rel)
			chapters := wenxueListChapters(root)
			next := map[string]any{}
			prev := map[string]any{}
			var prevMeta wenxueChapterMeta
			for i, c := range chapters {
				if c.Path != meta.Path {
					continue
				}
				if i > 0 {
					prevMeta = chapters[i-1]
					prev["path"] = chapters[i-1].Path
					prev["number"] = chapters[i-1].Number
					prev["title"] = chapters[i-1].Title
				}
				if i+1 < len(chapters) {
					next["path"] = chapters[i+1].Path
					next["number"] = chapters[i+1].Number
					next["title"] = chapters[i+1].Title
				}
				break
			}
			// 回写警告回执（众神殿 pan_1795084662473 P0）：前一章待办三态 +
			// 仅 stale/dirty 时的 hint（替换原无条件静态句）；首章无前章省略整块。
			// writeback_off（2026-12-15 多代理报告 C）：子代理只写章/同事件重写时
			// stale 催写是噪音——派发侧显式关掉。
			var wb *wenxueWriteback
			if !in.WritebackOff {
				wb = wenxueWritebackReceipt(root, prevMeta)
			}
			kind := "create"
			if existed {
				kind = "rewrite"
			}
			wenxueFunnelAppend(root, wenxueFunnelEvent{
				Type: "body_write", Entry: "chapter_write", Kind: kind,
				Chapter: meta.Number, Path: meta.Path, Words: meta.Words,
				Delta: meta.Words - prevWords, Revision: wenxueRevision(in.Content),
				Writeback: wb,
			})
			hz := wenxueCountHanzi(in.Content)
			out := map[string]any{
				"saved": meta, "words": meta.Words, "hanzi": hz,
				"prevWords": prevWords,
				"delta":     meta.Words - prevWords, "prev": prev, "next": next,
				"revision":     wenxueRevision(in.Content),
				"contentChars": utf8.RuneCountInString(in.Content), "wordCountRule": wenxueWordCountRule,
				"bytes": len(in.Content), // fb-稚龙-1211 #18：磁盘验收口径（mtime 在 saved）
				// 正文口径双值（第三批 #3）：不含标题行，外部脚本对账用。
				"wordsBody": wenxueCountWords(bodyOnly), "hanziBody": wenxueCountHanzi(bodyOnly),
			}
			if titleInjected {
				out["titleInjected"] = true
			}
			if archived != "" {
				// 覆盖自动归档（2026-12-15 日本之家报告：直写覆盖丢旧稿）。
				out["archivedPrevious"] = archived
			}
			// 门禁判定显式声明（fb-稚龙-1211 fb…2）：达标侧此前无声，子代理只
			// 能从不报错反推「过了」；不达标侧本来就有 error 文案。
			if in.MinHanzi > 0 || in.MaxHanzi > 0 || in.TargetHanzi > 0 {
				g := fmt.Sprintf("hanzi=%d", hz)
				if in.MinHanzi > 0 {
					g += fmt.Sprintf(" ≥ 下限%d 达标", in.MinHanzi)
				}
				if in.MaxHanzi > 0 {
					g += fmt.Sprintf(" ≤ 上限%d 达标", in.MaxHanzi)
				}
				if in.TargetHanzi > 0 {
					delta := hz - in.TargetHanzi
					if delta >= 0 {
						g += fmt.Sprintf("；距目标 %d：超 %d（软带不拦，按口径取舍）", in.TargetHanzi, delta)
					} else {
						g += fmt.Sprintf("；距目标 %d：差 %d（软带不拦，建议扩写）", in.TargetHanzi, -delta)
					}
					out["hanziTarget"] = map[string]any{"target": in.TargetHanzi, "delta": delta}
				}
				out["hanziGate"] = g + "（口径：纯汉字）"
			}
			if v := wb.receiptView(); v != nil {
				// 回执降噪（fb-稚龙-1211 fb…6）：纯文字修订任务（task_kind=revision）
				// 不新增剧情不演进角色状态，逐章 stale 提示是回执噪音（《稚龙》100
				// 章每条都有，子代理被迫逐条声明「未碰角色/」）。降级为 note；账本
				// 事件行仍带全量 writeback 快照（观测面不动）。若确有状态变化，改传
				// task_kind=plot 或显式补回写。
				if in.TaskKind == "revision" {
					delete(v, "hint")
					v["note"] = "task_kind=revision：纯文字修订，stale 提示已降级——如确有状态变化请改传 task_kind=plot 或显式补回写"
				} else if existed && wb.Hint != "" {
					// 改写旧章指路（第三批 #8）：overwrite 的文风改写通常无需回写，
					// 提示尾带静默出口，子代理不再专门写段解释。
					v["hint"] = wb.Hint + "（改写旧章通常无需回写；纯文字修订可传 task_kind=revision 静默本提示）"
				}
				out["writeback"] = v
			}
			// 质检时机提示（fb-wenxue-1210 #12）：整十章点名跑一次全书体检
			//（零 LLM），早发现编号/漂移/时间线口径问题，不等收口才算账。
			if meta.Number > 0 && meta.Number%10 == 0 {
				out["hint"] = fmt.Sprintf("已写到第 %d 章：建议跑一次 wenxue_quality_check 全书体检（零 LLM，仅提示非阻断）", meta.Number)
			}
			return wenxueJSON(out)
		},
	}
}

// ── 开场快照（fb-wenxue-1210 #10 窄版）─────────────────────────
// 一次调用装配写作上下文底数：章节统计 + 时间线尾 N + 角色卡清单（含当前
// 状态节摘要）+ 设定文档清单。替代批量生产开场 13+ 次零散小文件读取；
// 细读仍按需（角色全卡 wenxue_character_read、正文 wenxue_chapter_read）。

// wenxueCardStatusSection 提取角色卡「当前状态」节正文：从「## 当前状态」
// 标题到下一个「## 」或文末，空白行丢弃，整段钳 maxRunes。
func wenxueCardStatusSection(body string, maxRunes int) string {
	inSec := false
	var sec []string
	for _, ln := range strings.Split(body, "\n") {
		t := strings.TrimSpace(ln)
		if strings.HasPrefix(t, "## ") {
			if inSec {
				break
			}
			inSec = strings.TrimSpace(strings.TrimPrefix(t, "## ")) == "当前状态"
			continue
		}
		if inSec && t != "" {
			sec = append(sec, t)
		}
	}
	out := strings.Join(sec, " ")
	r := []rune(out)
	if maxRunes > 0 && len(r) > maxRunes {
		out = string(r[:maxRunes]) + "…"
	}
	return out
}

func wenxueBriefingTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_briefing",
		desc:     "开场快照：一次调用返回写作上下文底数——workspace 绝对路径 + 章节统计（总数/总字数/最新3章/序号风格）+ 时间线最近 N 条（缺省 20）+ 角色卡清单（name / path 相对路径 / words / 当前状态摘要）+ 设定文档清单 + workFiles（.gaea/work 最近修改 Top5：进度/口径/场面规划等工艺文件断点，跨会话续作先看这）。批量生产开场用它替代逐件零散读取；细读按需（角色全卡 wenxue_character_read、正文 wenxue_chapter_read）。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"timelineTail":{"type":"integer","description":"时间线尾部条数（缺省 20）"},"statusMax":{"type":"integer","description":"单角色「当前状态」摘要字符上限（缺省 200）"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				TimelineTail int `json:"timelineTail"`
				StatusMax    int `json:"statusMax"`
			}
			_ = json.Unmarshal(args, &in)
			if in.TimelineTail <= 0 {
				in.TimelineTail = 20
			}
			if in.StatusMax <= 0 {
				in.StatusMax = 200
			}
			root := workRoot()
			chapters := wenxueListChapters(root)
			totalWords := 0
			styleCnt := map[string]int{}
			for _, c := range chapters {
				totalWords += c.Words
				if s := wenxueChapterStyleOf(c.Name); s != "" {
					styleCnt[s]++
				}
			}
			majStyle, majN := "", 0
			for s, n := range styleCnt {
				if n > majN {
					majStyle, majN = s, n
				}
			}
			latest := make([]map[string]any, 0, 3)
			for i := len(chapters) - 1; i >= 0 && len(latest) < 3; i-- {
				latest = append(latest, map[string]any{"number": chapters[i].Number, "title": chapters[i].Title, "path": chapters[i].Path})
			}
			entries := wenxueTimelineEntries(root)
			tail := entries
			if len(tail) > in.TimelineTail {
				tail = tail[len(tail)-in.TimelineTail:]
			}
			tl := make([]map[string]any, 0, len(tail))
			for _, e := range tail {
				tl = append(tl, map[string]any{"chapter": e.Chapter, "text": e.Text})
			}
			cards := make([]map[string]any, 0, 8)
			for _, m := range wenxueListCharacters(root) {
				p, _ := m["path"].(string)
				item := map[string]any{"name": m["name"], "path": p, "words": m["words"]}
				if body, _, err := wenxueReadBody(root, p); err == nil {
					if st := wenxueCardStatusSection(body, in.StatusMax); st != "" {
						item["status"] = st
					}
				}
				cards = append(cards, item)
			}
			settings := make([]map[string]any, 0, 8)
			for _, dir := range wenxueDirCandidates(root, "settings") {
				abs, err := wxResolve(root, dir)
				if err != nil {
					continue
				}
				ents, _ := os.ReadDir(abs)
				for _, e := range ents {
					if e.IsDir() {
						continue
					}
					if ext := strings.ToLower(filepath.Ext(e.Name())); ext != ".md" && ext != ".markdown" && ext != ".txt" {
						continue
					}
					rel := filepath.ToSlash(filepath.Join(dir, e.Name()))
					words := 0
					if body, _, err := wenxueReadBody(root, rel); err == nil {
						words = wenxueCountWords(body)
					}
					settings = append(settings, map[string]any{"path": rel, "words": words})
				}
			}
			// workFiles（2026-12-15 日本之家报告 B1：跨会话断点状态——进度/口径/场面规划
			// 等 .gaea/work 工艺文件没有注入通道，glob 全列 527 文件才重建断点）：带出
			// .gaea/work 最近修改 Top5，口径改口与进度断点开场即浮出。
			type wf struct {
				Path   string `json:"path"`
				MTime  int64  `json:"mtime"`
			}
			var workAll []wf
			workDir := filepath.Join(root, ".gaea", "work")
			_ = filepath.WalkDir(workDir, func(p string, d os.DirEntry, err error) error {
				if err != nil || d.IsDir() {
					return nil
				}
				if ext := strings.ToLower(filepath.Ext(d.Name())); ext != ".md" && ext != ".markdown" && ext != ".txt" {
					return nil
				}
				info, ierr := d.Info()
				if ierr != nil {
					return nil
				}
				rel, rerr := filepath.Rel(root, p)
				if rerr != nil {
					return nil
				}
				workAll = append(workAll, wf{Path: filepath.ToSlash(rel), MTime: info.ModTime().Unix()})
				return nil
			})
			sort.Slice(workAll, func(i, j int) bool { return workAll[i].MTime > workAll[j].MTime })
			if len(workAll) > 5 {
				workAll = workAll[:5]
			}
			out := map[string]any{
				// workspace 绝对路径（fb-稚龙-1211 fb…5）：wenxue_* 族以相对路径
				// 隐式锚定当前书，bash 是全盘绝对路径——多书板块下自建脚本此前
				// 只能靠回执偶然出现的路径反推，扫错过同一板块的另一本书。
				"workspace": root,
				"chapters": map[string]any{
					"count": len(chapters), "words": totalWords,
					"numberStyle": wenxueStyleName(majStyle), "latest": latest,
				},
				"timelineTail": tl, "characters": cards, "settings": settings,
				"workFiles": workAll,
			}
			return wenxueJSON(out)
		},
	}
}

func wenxueCandidateDir(root, chapterPath string) (string, error) {
	if wenxueIsUnderFinalDir(root, chapterPath) {
		return "", fmt.Errorf("候选稿只服务章节草稿，不能基于定稿目录生成")
	}
	stem := strings.TrimSuffix(filepath.Base(chapterPath), filepath.Ext(chapterPath))
	rel := filepath.ToSlash(filepath.Join(filepath.Dir(chapterPath), "候选", stem))
	if _, err := wxResolve(root, rel); err != nil {
		return "", err
	}
	return rel, nil
}

func wenxueCandidateWriteTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_candidate_write",
		desc:     "把同章候选稿写入 章节/候选/<章名>/ 下，供 A/B/C 方案比较；目标章须已在章节清单（新章先 wenxue_chapter_write 落正文占位）；不覆盖正文、不写定稿。label 建议 A/B/C 或简短方案名。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"path":{"type":"string","description":"目标章节相对路径（优先）"},"number":{"type":"integer","description":"章号（path 缺省时按号定位）"},"label":{"type":"string","description":"候选标签，如 A / B / 冷雨版"},"content":{"type":"string","description":"候选稿全文"},"overwrite":{"type":"boolean","description":"同名候选已存在时允许覆盖，缺省 false"}},"required":["label","content"],"additionalProperties":false}`,
		readOnly: false,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Path      string `json:"path"`
				Number    int    `json:"number"`
				Label     string `json:"label"`
				Content   string `json:"content"`
				Overwrite bool   `json:"overwrite"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			label := strings.TrimSpace(in.Label)
			if label == "" || strings.TrimSpace(in.Content) == "" {
				return "", fmt.Errorf("label 与 content 都必须非空")
			}
			root := workRoot()
			chapter, _, err := wenxueLocateChapter(root, in.Path, in.Number)
			if err != nil {
				return "", err
			}
			dir, err := wenxueCandidateDir(root, chapter.Path)
			if err != nil {
				return "", err
			}
			rel := dir + "/" + sanitizeFileName(label) + ".md"
			abs, err := wxResolve(root, rel)
			if err != nil {
				return "", err
			}
			if info, err := os.Stat(abs); err == nil && !in.Overwrite {
				return "", fmt.Errorf("候选已存在（%d 字节，%s）；换 label 或传 overwrite=true", info.Size(), info.ModTime().Format("15:04:05"))
			}
			if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
				return "", err
			}
			if err := os.WriteFile(abs, []byte(in.Content), 0o644); err != nil {
				return "", err
			}
			wenxueFunnelAppend(root, wenxueFunnelEvent{
				Type: "candidate_write", Chapter: chapter.Number,
				Path: filepath.ToSlash(rel), Label: label,
			})
			return wenxueJSON(map[string]any{
				"chapter": chapter.Path, "candidate": filepath.ToSlash(rel), "label": label,
				"words": wenxueCountWords(in.Content), "contentChars": utf8.RuneCountInString(in.Content),
				"revision": wenxueRevision(in.Content), "wordCountRule": wenxueWordCountRule,
				"hint": "候选稿不会自动进入正文；用户选定后用 wenxue_candidate_promote 提升",
			})
		},
	}
}

func wenxueCandidatePromoteTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_candidate_promote",
		desc:     "把章节目录下的候选稿提升为正文：先自动归档当前正文到同章候选目录，再写入选定候选。不会写定稿。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"candidatePath":{"type":"string","description":"wenxue_candidate_write 返回的候选路径"},"expectedRevision":{"type":"string","description":"可选：候选稿 revision；与当前候选不一致时拒绝"}},"required":["candidatePath"],"additionalProperties":false}`,
		readOnly: false,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				CandidatePath    string `json:"candidatePath"`
				ExpectedRevision string `json:"expectedRevision"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			root := workRoot()
			candidateRel := filepath.ToSlash(strings.TrimSpace(in.CandidatePath))
			if candidateRel == "" || wenxueIsUnderFinalDir(root, candidateRel) {
				return "", fmt.Errorf("candidatePath 必须位于章节草稿的候选目录")
			}
			ext := strings.ToLower(filepath.Ext(candidateRel))
			if ext != ".md" && ext != ".markdown" && ext != ".txt" {
				return "", fmt.Errorf("候选稿仅支持 md/markdown/txt，收到 %s", ext)
			}
			_, err := wxResolve(root, candidateRel)
			if err != nil {
				return "", fmt.Errorf("非法候选路径: %s", candidateRel)
			}
			candidateStem := filepath.Base(filepath.Dir(candidateRel))
			var chapter wenxueChapterMeta
			for _, c := range wenxueListChapters(root) {
				if strings.TrimSuffix(filepath.Base(c.Path), filepath.Ext(c.Path)) == candidateStem {
					chapter = c
					break
				}
			}
			if chapter.Path == "" {
				return "", fmt.Errorf("候选路径无法关联章节（期望 <章节目录>/候选/<章名>/<候选>.md）")
			}
			dir, err := wenxueCandidateDir(root, chapter.Path)
			if err != nil {
				return "", err
			}
			if !strings.HasPrefix(candidateRel, dir+"/") {
				return "", fmt.Errorf("candidatePath 必须位于 %s/ 下", dir)
			}
			candidateBody, _, err := wenxueReadBody(root, candidateRel)
			if err != nil {
				return "", err
			}
			candidateRevision := wenxueRevision(candidateBody)
			if in.ExpectedRevision != "" && in.ExpectedRevision != candidateRevision {
				return "", fmt.Errorf("REVISION_CONFLICT：候选稿在读取后已变化，请重新确认")
			}
			currentBody, _, err := wenxueReadBody(root, chapter.Path)
			if err != nil {
				return "", err
			}
			archiveRel := fmt.Sprintf("%s/原稿-%s-%s.md", dir, time.Now().Format("20060102-150405"), randomSuffix(3))
			archiveAbs, err := wxResolve(root, archiveRel)
			if err != nil {
				return "", err
			}
			if err := os.MkdirAll(filepath.Dir(archiveAbs), 0o755); err != nil {
				return "", err
			}
			if err := os.WriteFile(archiveAbs, []byte(currentBody), 0o644); err != nil {
				return "", err
			}
			chapterAbs, err := wxResolve(root, chapter.Path)
			if err != nil {
				return "", err
			}
			if err := os.WriteFile(chapterAbs, []byte(candidateBody), 0o644); err != nil {
				return "", err
			}
			saved, _ := wenxueParseChapterFile(root, chapter.Path)
			// 回写警告回执（与 chapter_write 同构，众神殿 pan_1795084662473 P0）：
			// promote 也是正文入口（本函数体写回章节正文），共用同一 helper。
			chapters := wenxueListChapters(root)
			var prevMeta wenxueChapterMeta
			for i, c := range chapters {
				if c.Path == saved.Path && i > 0 {
					prevMeta = chapters[i-1]
					break
				}
			}
			wb := wenxueWritebackReceipt(root, prevMeta)
			wenxueFunnelAppend(root, wenxueFunnelEvent{
				Type: "body_write", Entry: "promote", Kind: "rewrite",
				Chapter: saved.Number, Path: saved.Path, Words: saved.Words,
				Delta:    saved.Words - wenxueCountWords(currentBody),
				Revision: wenxueRevision(candidateBody), Writeback: wb,
			})
			out := map[string]any{
				"saved": saved, "candidate": candidateRel, "archivedPrevious": filepath.ToSlash(archiveRel),
				"previousRevision": wenxueRevision(currentBody), "revision": wenxueRevision(candidateBody),
				"wordCountRule": wenxueWordCountRule,
			}
			if v := wb.receiptView(); v != nil {
				out["writeback"] = v
			}
			return wenxueJSON(out)
		},
	}
}

// ── 角色族 ──────────────────────────────────────────────────────

// wenxueListCharacters 枚举角色卡（首行一级标题=角色名；摘要=正文前 80 字）。
func wenxueListCharacters(root string) []map[string]any {
	out := []map[string]any{}
	dir := wenxueFindDir(root, "characters")
	if dir == "" {
		return out
	}
	abs, err := wxResolve(root, dir)
	if err != nil {
		return out
	}
	entries, _ := os.ReadDir(abs)
	for _, e := range entries {
		if e.IsDir() || strings.HasPrefix(e.Name(), ".") {
			continue
		}
		ext := strings.ToLower(filepath.Ext(e.Name()))
		if ext != ".md" && ext != ".markdown" && ext != ".txt" {
			continue
		}
		rel := dir + "/" + e.Name()
		body, info, err := wenxueReadBody(root, rel)
		if err != nil {
			continue
		}
		name := strings.TrimSuffix(e.Name(), filepath.Ext(e.Name()))
		if line := wenxueFirstLine(body); strings.HasPrefix(line, "# ") {
			name = strings.TrimSpace(strings.TrimPrefix(line, "# "))
		}
		r := []rune(strings.TrimSpace(body))
		if len(r) > 80 {
			r = r[:80]
		}
		out = append(out, map[string]any{
			"path": rel, "name": name, "words": wenxueCountWords(body),
			"excerpt": string(r), "modTime": info.ModTime().UnixMilli(),
		})
	}
	sort.SliceStable(out, func(i, j int) bool {
		return out[i]["name"].(string) < out[j]["name"].(string)
	})
	return out
}

func wenxueCharacterListTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_character_list",
		desc:     "列出角色卡清单（名字/字数/摘要）+ 角色库同名命中（charlib_hits，可经 wenxue_character_import 全字段导入）。写新章前用它确认出场人物。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			root := workRoot()
			cards := wenxueListCharacters(root)
			res := map[string]any{"dir": wenxueFindDir(root, "characters"), "count": len(cards), "characters": cards, "wordCountRule": wenxueWordCountRule}
			// 库内同名命中（2026-11-16 导入刀）：提示 agent 库里有现成角色，
			// 不要只拿名字凭空造人。库未初始化/查询失败不拦清单——附带错误字段。
			if CharLib != nil && CharLib.Available() {
				cardNames := map[string]bool{}
				for _, c := range cards {
					if n, _ := c["name"].(string); n != "" {
						cardNames[strings.ToLower(strings.TrimSpace(n))] = true
					}
				}
				items, _, err := CharLib.List("", "", false, 500, 0)
				if err != nil {
					res["charlib_error"] = err.Error()
				} else {
					hits := []map[string]any{}
					for i := range items {
						c := &items[i]
						if cardNames[strings.ToLower(strings.TrimSpace(c.Name))] {
							hits = append(hits, map[string]any{"name": c.Name, "id": c.ID, "kind": c.Kind})
						}
					}
					res["charlib_hits"] = hits
					if len(hits) > 0 {
						res["charlib_hint"] = "以上角色在角色库有完整档案，建卡/补卡用 wenxue_character_import 全字段导入，不要只按名字重写"
					}
				}
			}
			return wenxueJSON(res)
		},
	}
}

// wenxueResolveCharacterCard 按名定位角色卡（2026-11-23 实测反馈放宽）：
// 三级匹配——① 卡名精确等值；② 文件名 stem 等值（卡内长标题覆盖 name 时兜底）；
// ③ 去括号等值+唯一子串（「舅妈」命中「舅妈（王秀芬）」；多张命中=歧义报名单）。
// 失败时列出目录里实际有的卡名，不给空口「不存在」。
func wenxueResolveCharacterCard(root, want string) (string, error) {
	want = strings.TrimSpace(want)
	if want == "" {
		return "", fmt.Errorf("name 为空；先用 wenxue_character_list")
	}
	cards := wenxueListCharacters(root)
	names := make([]string, 0, len(cards))
	for _, c := range cards {
		if n, _ := c["name"].(string); n != "" {
			names = append(names, n)
		}
	}
	stem := func(p string) string {
		return strings.TrimSuffix(filepath.Base(filepath.ToSlash(p)), filepath.Ext(p))
	}
	stripParen := func(s string) string {
		if i := strings.IndexAny(s, "（("); i > 0 {
			return strings.TrimSpace(s[:i])
		}
		return strings.TrimSpace(s)
	}
	// ① 卡名精确等值。
	for _, c := range cards {
		if n, _ := c["name"].(string); n == want {
			return c["path"].(string), nil
		}
	}
	for _, c := range cards {
		if p, _ := c["path"].(string); stem(p) == want {
			return p, nil
		}
	}
	for _, c := range cards {
		if n, _ := c["name"].(string); stripParen(n) == want && stripParen(n) != "" {
			return c["path"].(string), nil
		}
	}
	// ③b 唯一子串命中（任一方向包含）；多张命中=歧义。
	var hits []string
	for _, c := range cards {
		n, _ := c["name"].(string)
		if n != "" && (strings.Contains(n, want) || strings.Contains(want, n)) {
			hits = append(hits, c["path"].(string))
		}
	}
	if len(hits) == 1 {
		return hits[0], nil
	}
	if len(hits) > 1 {
		return "", fmt.Errorf("角色名 %q 命中 %d 张卡（歧义）；用 path 精确指定或换更全的名字。实际卡：%s", want, len(hits), strings.Join(hits, ", "))
	}
	preview := names
	if len(preview) > 8 {
		preview = append(preview[:8], "…")
	}
	return "", fmt.Errorf("未定位到角色卡（name=%q）；先用 wenxue_character_list。目录里实际有：%s", want, strings.Join(preview, ", "))
}

func wenxueCharacterReadTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_character_read",
		desc:     "读一张角色卡全文。按 path 或 name 定位；name 支持精确/文件名/去括号备注/唯一子串四级匹配，失败时返回实际卡名名单。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"path":{"type":"string","description":"角色卡相对路径（优先）"},"name":{"type":"string","description":"角色名（path 缺省时按名匹配）"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Path string `json:"path"`
				Name string `json:"name"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			root := workRoot()
			rel := filepath.ToSlash(strings.TrimSpace(in.Path))
			if rel == "" {
				resolved, err := wenxueResolveCharacterCard(root, in.Name)
				if err != nil {
					return "", err
				}
				rel = resolved
			}
			body, _, err := wenxueReadBody(root, rel)
			if err != nil {
				return "", err
			}
			return wenxueJSON(map[string]any{"path": rel, "content": body, "words": wenxueCountWords(body), "contentChars": utf8.RuneCountInString(body), "wordCountRule": wenxueWordCountRule})
		},
	}
}

func wenxueCharacterWriteTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_character_write",
		desc:     "建/更新角色卡（全量正文）。建新角色前先用 wenxue_character_import 查角色库——同名命中即全字段导入再本地化，未命中才从零撰写，不要只拿名字凭空造人。overwrite=false 时已存在即拒。写后回执带卡面字数。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"name":{"type":"string","description":"角色名（卡文件名与首行标题）"},"content":{"type":"string","description":"角色卡全文（建议分 设定/外貌/性格/口头禅/关系/当前状态 小节）"},"path":{"type":"string","description":"可选：自定义卡文件相对路径"},"overwrite":{"type":"boolean","description":"允许覆盖已存在卡，缺省 false"}},"required":["name","content"],"additionalProperties":false}`,
		readOnly: false,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Name      string `json:"name"`
				Content   string `json:"content"`
				Path      string `json:"path"`
				Overwrite bool   `json:"overwrite"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			name := strings.TrimSpace(in.Name)
			if name == "" || strings.TrimSpace(in.Content) == "" {
				return "", fmt.Errorf("name 与 content 必填")
			}
			root := workRoot()
			rel := filepath.ToSlash(strings.TrimSpace(in.Path))
			if rel == "" {
				rel = wenxueEnsureDir(root, "characters") + "/" + sanitizeFileName(name) + ".md"
			}
			abs, err := wxResolve(root, rel)
			if err != nil {
				return "", fmt.Errorf("非法工作区相对路径: %s", rel)
			}
			if ferr := wenxueWriteFence("wenxue_character_write", abs); ferr != nil {
				return "", ferr
			}
			if info, err := os.Stat(abs); err == nil && !in.Overwrite {
				return "", fmt.Errorf("角色卡已存在（%s，%d 字节）；确认覆盖请传 overwrite=true", rel, info.Size())
			}
			if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
				return "", err
			}
			content := in.Content
			if !strings.HasPrefix(strings.TrimSpace(content), "# ") {
				content = "# " + name + "\n\n" + content
			}
			if err := os.WriteFile(abs, []byte(content), 0o644); err != nil {
				return "", err
			}
			return wenxueJSON(map[string]any{
				"path": rel, "name": name, "words": wenxueCountWords(content),
				"contentChars": utf8.RuneCountInString(content), "wordCountRule": wenxueWordCountRule,
				"hint": "章节推进后记得更新「当前状态」小节（再次调用本工具 overwrite=true）",
			})
		},
	}
}

// ── 角色库导入（2026-11-16）────────────────────────────────────
//
// 角色工具此前与角色库零关联：agent 只能拿用户口述的名字凭空造人，库内
// 定位/背景/外貌/性格/动机/台词样例全丢。本刀补 wenxue_character_import——
// 库卡全字段映射六节落盘（卡面契约与前端 WenxueCharacterHub.cardFromLibraryChar
// 同源：设定←定位/标签/背景/动机，外貌←外貌/身材，性格←性格/弧线，
// 口头禅←台词样例，关系留白，当前状态←状态/备注），设定节末记来源 id。
// 同步语义=单向一次性快照：卡面「当前状态」随章节演进、库侧档案独立维护，
// 双向自动合并必打架——库侧更新要进卡须显式重导入（overwrite=true 整卡
// 覆盖，「当前状态」演进内容会丢，工具回执已提示）。库只读不回写（红线）。

// wenxueRoleTypeZh / wenxueCharStatusZh 库字段中文化（与前端 ROLE_TYPE_ZH /
// STATUS_ZH 同源对齐，改两处同批）。
var wenxueRoleTypeZh = map[string]string{
	"protagonist": "主角", "antagonist": "反派", "supporting": "配角", "minor": "龙套",
}

var wenxueCharStatusZh = map[string]string{
	"Alive": "存活", "Dead": "死亡", "Missing": "失踪", "Transformed": "转变",
}

func wenxueZhOf(m map[string]string, key string) string {
	if key == "" {
		return ""
	}
	if v, ok := m[key]; ok {
		return v
	}
	return key // 未知枚举如实透传（前端同口径 ?? c.roleType）
}

// wenxueCardFromLibraryChar 库卡 → 六节角色卡 md（与前端 cardFromLibraryChar
// 逐节同源；追加「来源」行记库 id，供对账与显式重导入）。
func wenxueCardFromLibraryChar(c *characterlib.Character) string {
	meta := []string{wenxueZhOf(wenxueRoleTypeZh, c.RoleType), c.Gender, c.Age}
	kept := meta[:0]
	for _, s := range meta {
		if strings.TrimSpace(s) != "" {
			kept = append(kept, strings.TrimSpace(s))
		}
	}
	setting := []string{}
	if len(kept) > 0 {
		setting = append(setting, "定位："+strings.Join(kept, " · "))
	}
	if len(c.Tags) > 0 {
		setting = append(setting, "标签："+strings.Join(c.Tags, "、"))
	}
	if strings.TrimSpace(c.Background) != "" {
		setting = append(setting, c.Background)
	}
	if strings.TrimSpace(c.Motivation) != "" {
		setting = append(setting, "动机："+c.Motivation)
	}
	setting = append(setting, "来源：角色库（id "+c.ID+"，单向快照不自动同步）")
	personality := []string{}
	if strings.TrimSpace(c.Personality) != "" {
		personality = append(personality, c.Personality)
	}
	if strings.TrimSpace(c.Arc) != "" {
		personality = append(personality, "弧线："+c.Arc)
	}
	status := []string{}
	if zh := wenxueZhOf(wenxueCharStatusZh, c.Status); zh != "" {
		status = append(status, "状态："+zh)
	}
	if strings.TrimSpace(c.Notes) != "" {
		status = append(status, c.Notes)
	}
	samples := make([]string, 0, len(c.DialogueSamples))
	for _, s := range c.DialogueSamples {
		if strings.TrimSpace(s) != "" {
			samples = append(samples, "- "+strings.TrimSpace(s))
		}
	}
	section := func(title, body string) string { return "## " + title + "\n\n" + body }
	bodyOf := func(lines []string, fallback string) string {
		filled := make([]string, 0, len(lines))
		for _, l := range lines {
			if t := strings.TrimSpace(l); t != "" {
				filled = append(filled, t)
			}
		}
		if len(filled) == 0 {
			return fallback
		}
		return strings.Join(filled, "\n")
	}
	samplesBody := "（待补）"
	if len(samples) > 0 {
		samplesBody = strings.Join(samples, "\n")
	}
	parts := []string{
		"# " + c.Name,
		section("设定", bodyOf(setting, "（待补）")),
		section("外貌", bodyOf([]string{c.Appearance, c.Figure}, "（待补）")),
		section("性格", bodyOf(personality, "（待补）")),
		section("口头禅", samplesBody),
		section("关系", "（留待书中发展）"),
		section("当前状态", bodyOf(status, "（待补）")),
	}
	return strings.Join(parts, "\n\n") + "\n"
}

// wenxueCharlibByID / wenxueCharlibByName 角色库精确取卡（import 数据面）。
// name 路径：List LIKE 粗筛后整名唯一匹配；零同名带近似提示，多同名要求 id。
func wenxueCharacterImportTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_character_import",
		desc:     "从角色库导入角色为工作空间角色卡（全字段落卡：定位/标签/背景/动机/外貌/性格/弧线/台词样例/状态→六节，设定节记来源 id；库只读不回写）。建新角色前先用本工具查库——同名命中即导入再本地化，未命中才用 wenxue_character_write 从零撰写。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"name":{"type":"string","description":"按名查角色库（须唯一同名命中）"},"id":{"type":"string","description":"角色库精确 id（与 name 二选一，优先级更高）"},"overwrite":{"type":"boolean","description":"允许覆盖已存在卡，缺省 false"}},"additionalProperties":false}`,
		readOnly: false,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Name      string `json:"name"`
				ID        string `json:"id"`
				Overwrite bool   `json:"overwrite"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			var (
				c   *characterlib.Character
				err error
			)
			if strings.TrimSpace(in.ID) != "" {
				c, err = charlibByID(in.ID)
			} else {
				c, err = charlibByName(in.Name)
			}
			if err != nil {
				return "", err
			}
			root := workRoot()
			rel := wenxueEnsureDir(root, "characters") + "/" + sanitizeFileName(c.Name) + ".md"
			abs, err := wxResolve(root, rel)
			if err != nil {
				return "", fmt.Errorf("非法工作区相对路径: %s", rel)
			}
			if info, err := os.Stat(abs); err == nil && !in.Overwrite {
				return "", fmt.Errorf("角色卡已存在（%s，%d 字节）；确认整卡覆盖请传 overwrite=true（「当前状态」章节演进内容会丢）", rel, info.Size())
			}
			if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
				return "", err
			}
			content := wenxueCardFromLibraryChar(c)
			if err := os.WriteFile(abs, []byte(content), 0o644); err != nil {
				return "", err
			}
			return wenxueJSON(map[string]any{
				"path": rel, "name": c.Name, "words": wenxueCountWords(content), "source_id": c.ID,
				"contentChars": utf8.RuneCountInString(content), "wordCountRule": wenxueWordCountRule,
				"hint": "单向快照：此后卡面随剧情演进、库侧档案独立；库侧有更新时再次本工具 overwrite=true 可整卡刷新（当前状态会丢，慎用）",
			})
		},
	}
}

// ── 时间线族 ────────────────────────────────────────────────────

// wenxueTimelineEntry 一条时间线事件（章节锚 + 文本 + 来源文件）。
type wenxueTimelineEntry struct {
	Chapter int    `json:"chapter"`
	Text    string `json:"text"`
	File    string `json:"file"`
	Line    int    `json:"line"`
}

// wenxueAnchorNumber 从行文本提取「第N章/话」章节锚（ASCII 数字）；无锚 → 0。
// 共享章号 helper（2026-11-15 众神殿首刀）：时间线解析/告警单一来源——中文
// 数字（第十二章）不可解析落 0，由 wenxueTimelineWarnings 显式告警，workbench
// 回写句已钉阿拉伯数字口径。
func wenxueAnchorNumber(text string) int {
	text = strings.TrimSpace(text)
	text = strings.TrimLeft(text, "-•*· ")
	if i := strings.Index(text, "第"); i >= 0 {
		// rune 索引扫描（byte 索引比较多字节 rune 会溢出）
		rs := []rune(text)
		start := len([]rune(text[:i]))
		j := start + 1
		for j < len(rs) && rs[j] >= '0' && rs[j] <= '9' {
			j++
		}
		if j > start+1 && j < len(rs) && (rs[j] == '章' || rs[j] == '话') {
			if n, err := strconv.Atoi(string(rs[start+1 : j])); err == nil {
				return n
			}
		}
	}
	return 0
}

// wenxueParseTimelineLine 从行文本提取章节锚与事件文本（宽容格式）。
func wenxueParseTimelineLine(line string) (int, string) {
	text := strings.TrimSpace(line)
	text = strings.TrimLeft(text, "-•*· ")
	return wenxueAnchorNumber(text), text
}

// wenxueTimelineWarnings 时间线窄告警（2026-11-15 众神殿首刀：聚合一条、附
// 文件:行号封顶 8 处；纯函数，挂 wenxue_timeline_read 回执 warnings 字段）。
func wenxueTimelineWarnings(entries []wenxueTimelineEntry) []string {
	var refs []string
	for _, e := range entries {
		if e.Chapter == 0 {
			refs = append(refs, fmt.Sprintf("%s:%d", e.File, e.Line))
			if len(refs) >= 8 {
				break
			}
		}
	}
	if len(refs) == 0 {
		return nil
	}
	return []string{fmt.Sprintf("有事件缺章号锚点（写法需「第12章 · 一句话事件」，章号用阿拉伯数字）：%s", strings.Join(refs, "、"))}
}

// wenxueTimelineEntries 全量时间线事件（按章节→文件→行序）。
func wenxueTimelineEntries(root string) []wenxueTimelineEntry {
	out := []wenxueTimelineEntry{}
	dir := wenxueFindDir(root, "timeline")
	if dir == "" {
		return out
	}
	abs, err := wxResolve(root, dir)
	if err != nil {
		return out
	}
	files, _ := os.ReadDir(abs)
	names := []string{}
	for _, f := range files {
		if !f.IsDir() && !strings.HasPrefix(f.Name(), ".") {
			ext := strings.ToLower(filepath.Ext(f.Name()))
			if ext == ".md" || ext == ".markdown" || ext == ".txt" {
				names = append(names, f.Name())
			}
		}
	}
	sort.Strings(names)
	for _, name := range names {
		rel := dir + "/" + name
		body, _, err := wenxueReadBody(root, rel)
		if err != nil {
			continue
		}
		for i, line := range strings.Split(body, "\n") {
			trimmed := strings.TrimSpace(line)
			if trimmed == "" || strings.HasPrefix(trimmed, "#") {
				// 空行与 Markdown 标题行（# 时间线）不是事件——2026-11-15
				// 众神殿首刀裁决：跳过，标题不进 events。
				continue
			}
			ch, text := wenxueParseTimelineLine(line)
			out = append(out, wenxueTimelineEntry{Chapter: ch, Text: text, File: rel, Line: i + 1})
		}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Chapter != out[j].Chapter {
			return out[i].Chapter < out[j].Chapter
		}
		if out[i].File != out[j].File {
			return out[i].File < out[j].File
		}
		return out[i].Line < out[j].Line
	})
	return out
}

func wenxueTimelineReadTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_timeline_read",
		desc:     "读时间线全部事件（章节序）。开新章/查连续性/排伏笔前先读。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"sinceChapter":{"type":"integer","description":"可选：只返回该章之后（含）的事件"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				SinceChapter int `json:"sinceChapter"`
			}
			_ = json.Unmarshal(args, &in)
			root := workRoot()
			entries := wenxueTimelineEntries(root)
			if in.SinceChapter > 0 {
				filtered := entries[:0:0]
				for _, e := range entries {
					if e.Chapter == 0 || e.Chapter >= in.SinceChapter {
						filtered = append(filtered, e)
					}
				}
				entries = filtered
			}
			out := map[string]any{"dir": wenxueFindDir(root, "timeline"), "count": len(entries), "events": entries}
			if w := wenxueTimelineWarnings(entries); len(w) > 0 {
				out["warnings"] = w // 仅告警非空时携带（低影响契约）
			}
			return wenxueJSON(out)
		},
	}
}

func wenxueTimelineAppendTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_timeline_append",
		desc:     "追加一条时间线事件（章节锚+一句话）。写完一章的固定回写动作；文件缺省 时间线/时间线.md（自动建）。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"chapter":{"type":"integer","description":"事件发生章节号"},"text":{"type":"string","description":"一句话事件（主语+动作+结果/影响）"},"file":{"type":"string","description":"可选：目标文件相对路径，缺省 时间线/时间线.md"}},"required":["text"],"additionalProperties":false}`,
		readOnly: false,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Chapter int    `json:"chapter"`
				Text    string `json:"text"`
				File    string `json:"file"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			text := strings.TrimSpace(in.Text)
			if text == "" {
				return "", fmt.Errorf("text 必填（一句话事件）")
			}
			root := workRoot()
			rel := filepath.ToSlash(strings.TrimSpace(in.File))
			if rel == "" {
				dir := wenxueEnsureDir(root, "timeline")
				rel = dir + "/时间线.md"
			}
			abs, err := wxResolve(root, rel)
			if err != nil {
				return "", fmt.Errorf("非法工作区相对路径: %s", rel)
			}
			if ferr := wenxueWriteFence("wenxue_timeline_append", abs); ferr != nil {
				return "", ferr
			}
			if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
				return "", err
			}
			line := "- "
			if in.Chapter > 0 {
				// 幂等去重（fb-wenxue-1210 #5）：调用方 text 自带同章前缀时
				// 不再叠加，防「第51章 · 第51章 ·」重复行落时间线。
				pfx := fmt.Sprintf("第%d章 · ", in.Chapter)
				if !strings.HasPrefix(strings.TrimSpace(text), pfx) {
					line += pfx
				}
			}
			line += text + "\n"
			// 排序插入（fb2 fb-3：多代理并行追加按完成序落盘，每批被迫脚本重排）：
			// 锁内「读-按章号稳定排序-重写」，新行归位到章序位置；结构行（标题/
			// 空行）原位保留，历史无前缀行按锚参与排序（读侧 wenxueTimelineEntries
			// 本就按 Chapter 升序——文件物理序自此与读侧语义一致）。
			wenxueTimelineWriteMu.Lock()
			existing, rerr := os.ReadFile(abs)
			if rerr != nil && !os.IsNotExist(rerr) {
				// 读失败即中止：此前把读错误吞成「空内容」再整文件重写——文件被
				// 别的程序占着/无权读的一次追加，就把整份时间线冲成一行。
				wenxueTimelineWriteMu.Unlock()
				return "", fmt.Errorf("时间线现有内容读取失败，本次未写入（原文件未动）: %w", rerr)
			}
			// 整文件重写走临时文件 + 改名：不 truncate 原文件（写到一半断电/被杀
			// 留下半份）。
			werr := wenxueWriteFileAtomic(abs, []byte(wenxueTimelineSortedInsert(string(existing), line)))
			wenxueTimelineWriteMu.Unlock()
			if werr != nil {
				return "", werr
			}
			out := map[string]any{"appended": strings.TrimRight(line, "\n"), "file": rel, "sorted": true}
			if in.Chapter == 0 {
				// 非章节事件（如全书纲要注意）合法保留弹性，但章节事件缺锚会
				// 在按章排序时失位——回执提示而非强制必填（众神殿首刀裁决）。
				out["hint"] = "本章事件应传 chapter（章号锚点用阿拉伯数字，落盘形如「第12章 · 事件」），否则时间线按章排序时无法归位"
			}
			return wenxueJSON(out)
		},
	}
}

// wenxueTimelineWriteMu 时间线写串行化（fb2 fb-3）：并行子代理各自 append 时
// 「读-排序-重写」必须互斥防丢行。单进程内全部工具调用共享本锁（写侧唯一入口
// 是本工具）。
var wenxueTimelineWriteMu sync.Mutex

// wenxueTimelineSortedInsert 新行按章号锚稳定排序插入既有时间线内容：
// 结构行（空行/# 标题）保持原位；条目行按 wenxueAnchorNumber 升序稳定排序
// （无锚行 Chapter=0 沉首、同键保持原序——与读侧排序键一致）。历史无前缀行
// 兼容（解析器 TrimLeft 前缀，锚照提）。existing 为空 = 新文件单行。
func wenxueTimelineSortedInsert(existing, newLine string) string {
	raw := strings.Split(strings.TrimRight(existing, "\n"), "\n")
	isEntry := func(l string) bool {
		t := strings.TrimSpace(l)
		return t != "" && !strings.HasPrefix(t, "#")
	}
	first, last := -1, -1
	for i, l := range raw {
		if isEntry(l) {
			if first < 0 {
				first = i
			}
			last = i
		}
	}
	if first < 0 {
		// 纯结构文件（只有标题/空行）：条目追加在末尾。
		return strings.TrimRight(existing, "\n") + "\n" + newLine
	}
	out := append([]string{}, raw[:first]...)
	entries := append(append([]string{}, raw[first:last+1]...), strings.TrimRight(newLine, "\n"))
	sort.SliceStable(entries, func(i, j int) bool {
		return wenxueAnchorNumber(entries[i]) < wenxueAnchorNumber(entries[j])
	})
	out = append(out, entries...)
	out = append(out, raw[last+1:]...)
	return strings.TrimRight(strings.Join(out, "\n"), "\n") + "\n"
}

// ── 统计族 ──────────────────────────────────────────────────────

func wenxueStatsTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_stats",
		desc:     "小说工作空间统计快照：总字数/章节字数分布/角色卡数/设定文件数/时间线事件数/最近修改。日更复盘与节奏检查用。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			root := workRoot()
			chapters := wenxueListChapters(root)
			total := 0
			dist := make([]map[string]any, 0, len(chapters))
			var lastMod int64
			for _, c := range chapters {
				total += c.Words
				if c.ModTime > lastMod {
					lastMod = c.ModTime
				}
				dist = append(dist, map[string]any{"number": c.Number, "title": c.Title, "words": c.Words})
			}
			characters := wenxueListCharacters(root)
			timeline := wenxueTimelineEntries(root)
			// 设定面：文件数与字数
			settingFiles, settingWords := 0, 0
			if dir := wenxueFindDir(root, "settings"); dir != "" {
				if abs, err := wxResolve(root, dir); err == nil {
					entries, _ := os.ReadDir(abs)
					for _, e := range entries {
						if e.IsDir() || strings.HasPrefix(e.Name(), ".") {
							continue
						}
						rel := dir + "/" + e.Name()
						if body, _, err := wenxueReadBody(root, rel); err == nil {
							settingFiles++
							settingWords += wenxueCountWords(body)
						}
					}
				}
			}
			wsInfo, _ := os.Stat(root)
			var wsMod int64
			if wsInfo != nil {
				wsMod = wsInfo.ModTime().UnixMilli()
			}
			if lastMod == 0 {
				lastMod = wsMod
			}
			return wenxueJSON(map[string]any{
				"workspace":      filepath.Base(root),
				"totalWords":     total,
				"chapterCount":   len(chapters),
				"avgWords":       avgOf(total, len(chapters)),
				"chapters":       dist,
				"characterCards": len(characters),
				"settingFiles":   settingFiles,
				"settingWords":   settingWords,
				"timelineEvents": len(timeline),
				"lastModified":   lastMod,
				"generatedAt":    time.Now().Format(time.RFC3339),
				"wordCountRule":  wenxueWordCountRule,
			})
		},
	}
}

// ── 定稿族（阅读刀 2026-11-15：只放发布稿不放草稿）──────────────

// wenxueListFinalChapters 枚举定稿目录章节（结构同 wenxueListChapters，域不同）。
func wenxueListFinalChapters(root string) []wenxueChapterMeta {
	out := []wenxueChapterMeta{}
	dir := wenxueFindDir(root, "final")
	if dir == "" {
		return out
	}
	abs, err := wxResolve(root, dir)
	if err != nil {
		return out
	}
	entries, err := os.ReadDir(abs)
	if err != nil {
		return out
	}
	for _, e := range entries {
		if e.IsDir() || strings.HasPrefix(e.Name(), ".") {
			continue
		}
		rel := dir + "/" + e.Name()
		if m, ok := wenxueParseChapterFile(root, rel); ok {
			out = append(out, m)
		}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Number != out[j].Number {
			return out[i].Number < out[j].Number
		}
		return out[i].Name < out[j].Name
	})
	return out
}

func wenxueFinalListTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_final_list",
		desc:     "列出定稿目录章节（发布稿，非草稿；章号/标题/字数）。写审校/前情回顾/发布对照前用它。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			root := workRoot()
			chapters := wenxueListFinalChapters(root)
			total := 0
			for _, c := range chapters {
				total += c.Words
			}
			return wenxueJSON(map[string]any{
				"dir":           wenxueFindDir(root, "final"),
				"count":         len(chapters),
				"totalWords":    total,
				"chapters":      chapters,
				"wordCountRule": wenxueWordCountRule,
			})
		},
	}
}

func wenxueFinalReadTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_final_read",
		desc:     "读一章定稿全文（发布稿口径）。按 path 或 number 定位；审校对照、前情摘要、风格参考用。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"path":{"type":"string","description":"定稿文件工作区相对路径（优先）"},"number":{"type":"integer","description":"章号（path 缺省时按号定位）"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Path   string `json:"path"`
				Number int    `json:"number"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			root := workRoot()
			chapters := wenxueListFinalChapters(root)
			idx := -1
			if in.Path != "" {
				for i, c := range chapters {
					if c.Path == filepath.ToSlash(strings.TrimSpace(in.Path)) {
						idx = i
						break
					}
				}
			} else if in.Number > 0 {
				for i, c := range chapters {
					if c.Number == in.Number {
						idx = i
						break
					}
				}
			}
			if idx < 0 {
				return "", fmt.Errorf("未定位到定稿章节（path=%q number=%d）；先用 wenxue_final_list", in.Path, in.Number)
			}
			body, _, err := wenxueReadBody(root, chapters[idx].Path)
			if err != nil {
				return "", err
			}
			out := map[string]any{"chapter": chapters[idx], "content": body,
				"words": wenxueCountWords(body), "hanzi": wenxueCountHanzi(body)}
			if idx+1 < len(chapters) {
				out["next"] = map[string]any{"path": chapters[idx+1].Path, "number": chapters[idx+1].Number, "title": chapters[idx+1].Title}
			}
			return wenxueJSON(out)
		},
	}
}

func wenxueFinalWriteTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_final_write",
		desc:     "写/更新定稿章节（发布稿专用；只允许写定稿目录）。用户明确说「定稿」「入库」「发布稿」时才用；草稿请用 wenxue_chapter_write。传 min_hanzi 时作字数硬门禁；回执附本章确定性体检（quality，仅提示非阻断）。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"path":{"type":"string","description":"定稿文件相对路径（须在定稿目录内；缺省按 number+title 生成 序号-标题.md）"},"number":{"type":"integer","description":"章号"},"title":{"type":"string","description":"章节标题（新建命名用）"},"content":{"type":"string","description":"定稿全文"},"overwrite":{"type":"boolean","description":"允许覆盖已存在定稿，缺省 false"},"min_hanzi":{"type":"integer","description":"字数硬门禁：正文纯汉字数最低线；不过线拒写，缺省不设线"}},"required":["content"],"additionalProperties":false}`,
		readOnly: false,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Path      string `json:"path"`
				Number    int    `json:"number"`
				Title     string `json:"title"`
				Content   string `json:"content"`
				Overwrite bool   `json:"overwrite"`
				MinHanzi  int    `json:"min_hanzi"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			if strings.TrimSpace(in.Content) == "" {
				return "", fmt.Errorf("content 为空")
			}
			// 标题行自动补齐（fb-稚龙-1211 第三批 #1）：同 chapter_write。
			titleInjected := false
			if strings.TrimSpace(in.Title) != "" {
				first := ""
				for _, ln := range strings.Split(in.Content, "\n") {
					if t := strings.TrimSpace(ln); t != "" {
						first = t
						break
					}
				}
				if !strings.HasPrefix(first, "#") {
					in.Content = "# " + strings.TrimSpace(in.Title) + "\n\n" + strings.TrimLeft(in.Content, "\n")
					titleInjected = true
				}
			}
			// 正文口径双值（第三批 #3）：同 chapter_write。
			bodyOnly := in.Content
			if strings.HasPrefix(strings.TrimSpace(bodyOnly), "#") {
				if i := strings.IndexByte(bodyOnly, '\n'); i >= 0 {
					bodyOnly = bodyOnly[i+1:]
				}
			}
			root := workRoot()
			rel := filepath.ToSlash(strings.TrimSpace(in.Path))
			if rel == "" {
				dir := wenxueEnsureDir(root, "final")
				title := strings.TrimSpace(in.Title)
				if title == "" {
					num0 := in.Number
					if num0 <= 0 {
						return "", fmt.Errorf("path 缺省时需提供 number 或 title（否则定稿文件无法命名）")
					}
					title = "未命名"
				}
				num := in.Number
				if num > 0 {
					for _, c := range wenxueListFinalChapters(root) {
						if c.Number == num {
							rel = c.Path
							break
						}
					}
				}
				if rel == "" {
					var existing []string
					for _, c := range wenxueListFinalChapters(root) {
						existing = append(existing, c.Path)
					}
					rel = fmt.Sprintf("%s/%s.md", dir, wenxueNewChapterFilename(existing, num, title))
				}
			}
			if !wenxueIsUnderFinalDir(root, rel) {
				return "", fmt.Errorf("wenxue_final_write 只允许写定稿目录内（%s）；草稿请用 wenxue_chapter_write", strings.Join(wenxueDirCandidates(root, "final"), "/"))
			}
			// 绝对路径收编（fb-稚龙-1211 第三批 #7）：同 chapter_write。
			if filepath.IsAbs(rel) {
				if r, rerr := filepath.Rel(root, filepath.Clean(rel)); rerr == nil && r != ".." && !strings.HasPrefix(r, ".."+string(filepath.Separator)) {
					rel = filepath.ToSlash(r)
				} else {
					return "", fmt.Errorf("仅接受工作区相对路径（如 定稿/xxx.md），收到工作区外绝对路径: %s", rel)
				}
			}
			abs, err := wxResolve(root, rel)
			if err != nil {
				return "", fmt.Errorf("仅接受工作区相对路径（如 定稿/xxx.md），无法解析入参: %s", rel)
			}
			if info, err := os.Stat(abs); err == nil && !in.Overwrite {
				return "", fmt.Errorf("定稿已存在（%d 字节，%s）；确认覆盖请传 overwrite=true", info.Size(), info.ModTime().Format("15:04:05"))
			}
			// 字数硬门禁（写盘前判）。
			if err := wenxueHanziGate("wenxue_final_write", in.Content, in.MinHanzi, 0); err != nil {
				return "", err
			}
			if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
				return "", err
			}
			prevWords := 0
			if b, err := os.ReadFile(abs); err == nil {
				prevWords = wenxueCountWords(string(b))
			}
			if err := os.WriteFile(abs, []byte(in.Content), 0o644); err != nil {
				return "", err
			}
			meta, _ := wenxueParseChapterFile(root, rel)
			wenxueFunnelAppend(root, wenxueFunnelEvent{
				Type: "final", Chapter: meta.Number, Path: meta.Path,
			})
			// 入库内联体检（2026-11-23 实测反馈）：对本章确定性检查（编号/正文
			// 体量），回执如实带结果——只有发现才携带，全绿省略；提示性非阻断
			// （全书级一致性仍走 wenxue_quality_check 与 book_build 硬闸）。
			quality := map[string]any{}
			if meta.Number <= 0 {
				quality["chapterNumber"] = "未编号（文件名无前导序号，阅读页按名称排序）"
			}
			if h := wenxueCountHanzi(in.Content); h < 500 {
				quality["thinChapter"] = fmt.Sprintf("正文汉字仅 %d（<500，疑似占位/断章）", h)
			}
			hz := wenxueCountHanzi(in.Content)
			out := map[string]any{
				"saved": meta, "words": meta.Words, "hanzi": hz,
				"prevWords":    prevWords,
				"delta":        meta.Words - prevWords,
				"contentChars": utf8.RuneCountInString(in.Content), "wordCountRule": wenxueWordCountRule,
				"bytes": len(in.Content),
				// 正文口径双值（第三批 #3）：同 chapter_write。
				"wordsBody": wenxueCountWords(bodyOnly), "hanziBody": wenxueCountHanzi(bodyOnly),
				"hint": "定稿已入库：阅读标签页刷新即见；阅读 tab 与 wenxue_final_list/read 共享此目录；" + wenxueChapterImageHint(rel),
			}
			if titleInjected {
				out["titleInjected"] = true
			}
			// 门禁判定显式声明（fb-稚龙-1211 fb…2）：同 chapter_write。
			if in.MinHanzi > 0 {
				out["hanziGate"] = fmt.Sprintf("hanzi=%d/门禁%d 达标（口径：纯汉字）", hz, in.MinHanzi)
			}
			out["chapterImages"] = wenxueChapterImagesFor(root, rel)
			if len(quality) > 0 {
				out["quality"] = quality
				out["hint"] = "定稿已入库，但体检有提示（见 quality）；阅读标签页刷新即见；" + wenxueChapterImageHint(rel)
			}
			return wenxueJSON(out)
		},
	}
}

// wenxueFinalSyncTool 批量定稿对齐（fb2 fb-2：100 章全量定稿被迫 bash 脚本绕过
// 工具层 = 绕过域闸/门禁/体检面）。预览先行：缺省 confirm=false 只出清单不写盘，
// confirm=true 才按清单覆盖漂移定稿/补缺章。以章节版为准；孤儿定稿只列不删。
func wenxueFinalSyncTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_final_sync",
		desc:     "批量对齐 章节/→定稿/（批量修订后的同步专用；单章定稿走 wenxue_final_write）。按章号配对出四类清单：added=定稿缺章、synced=内容漂移（以章节版为准）、same=已一致、extraFinal=定稿孤儿（只列不删）。confirm=true 是按章节版覆盖定稿（覆盖≠删除审批——本工具从不删文件）。缺省只预览；confirm=true 才写盘。同步后建议跑 wenxue_quality_check。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"confirm":{"type":"boolean","description":"传 true 才实际写盘；缺省 false=只预览清单"},"numbers":{"type":"array","items":{"type":"integer"},"description":"限定章号列表（缺省=全部章节）"}},"additionalProperties":false}`,
		readOnly: false,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Confirm bool  `json:"confirm"`
				Numbers []int `json:"numbers"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			filter := map[int]bool{}
			for _, n := range in.Numbers {
				if n > 0 {
					filter[n] = true
				}
			}
			want := func(n int) bool { return len(filter) == 0 || filter[n] }
			root := workRoot()
			finalDir := wenxueFindDir(root, "final")
			if finalDir == "" {
				return "", fmt.Errorf("定稿目录不存在（约定名 %s）——先建目录或用 wenxue_final_write 落首章", strings.Join(wenxueDirCandidates(root, "final"), "/"))
			}
			chapters := wenxueListChapters(root)
			finalNum := wenxueFinalByNum(root)
			type planItem struct {
				num     int
				chPath  string
				fRel    string
				chWords int
			}
			var added, synced []planItem
			var sameNums []int
			var fails []map[string]any
			var extraFinal []string
			isChapter := map[int]wenxueChapterMeta{}
			for _, c := range chapters {
				if c.Number > 0 {
					isChapter[c.Number] = c
				}
			}
			for _, c := range chapters {
				if c.Number <= 0 || !want(c.Number) {
					continue
				}
				fRel, ok := finalNum[c.Number]
				if !ok {
					// 补缺目标名按定稿域既有风格生成（中文序号段书沿用同款）；
					// 章节清单的 Title 已含「第X章」段，命名前剥掉防重复拼接。
					var finals []string
					for _, p := range finalNum {
						finals = append(finals, p)
					}
					bare := strings.TrimSpace(wenxueChapterTitleTrimRe.ReplaceAllString(c.Title, ""))
					fRel = finalDir + "/" + wenxueNewChapterFilename(finals, c.Number, bare) + ".md"
					added = append(added, planItem{num: c.Number, chPath: c.Path, fRel: fRel})
					continue
				}
				chBody, _, e1 := wenxueReadBody(root, c.Path)
				fBody, _, e2 := wenxueReadBody(root, fRel)
				if e1 != nil || e2 != nil {
					fails = append(fails, map[string]any{"number": c.Number, "chapter": c.Path, "final": fRel,
						"error": "读取失败（章节或定稿任一侧）"})
					continue
				}
				if strings.TrimSpace(chBody) == strings.TrimSpace(fBody) {
					sameNums = append(sameNums, c.Number)
					continue
				}
				synced = append(synced, planItem{num: c.Number, chPath: c.Path, fRel: fRel})
			}
			for num, fRel := range finalNum {
				if _, ok := isChapter[num]; !ok && want(num) {
					extraFinal = append(extraFinal, fRel)
				}
			}
			capList := func(items []planItem) []map[string]any {
				out := make([]map[string]any, 0, len(items))
				for i, p := range items {
					if i >= 40 {
						out = append(out, map[string]any{"note": fmt.Sprintf("…等共 %d 项", len(items))})
						break
					}
					out = append(out, map[string]any{"number": p.num, "chapter": p.chPath, "final": p.fRel})
				}
				return out
			}
			out := map[string]any{
				"confirm":    in.Confirm,
				"added":      capList(added),
				"synced":     capList(synced),
				"same":       sameNums,
				"extraFinal": extraFinal,
				"fails":      fails,
				"counts":     map[string]int{"added": len(added), "synced": len(synced), "same": len(sameNums), "extraFinal": len(extraFinal), "fail": len(fails)},
			}
			if in.Confirm {
				written, writeFails := 0, 0
				for _, group := range [][]planItem{added, synced} {
					for _, p := range group {
						body, _, err := wenxueReadBody(root, p.chPath)
						if err != nil {
							writeFails++
							continue
						}
						abs, err := wxResolve(root, p.fRel)
						if err != nil {
							writeFails++
							continue
						}
						if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
							writeFails++
							continue
						}
						if err := os.WriteFile(abs, []byte(body), 0o644); err != nil {
							writeFails++
							continue
						}
						written++
					}
				}
				out["written"] = written
				out["writeFails"] = writeFails
				out["hint"] = "同步完成：建议跑一次 wenxue_quality_check 终检（定稿漂移组应清零；定稿域体检仍以质检为准）"
			} else {
				out["hint"] = "预览清单（未写盘）：核对无误后传 confirm=true 执行；漂移章以章节版为准覆盖定稿"
			}
			return wenxueJSON(out)
		},
	}
}

func wenxueChapterDeliverTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_chapter_deliver",
		desc:     "单章交付（2026-11-23 实测反馈）：把一章正文复制成独立 md 交付件（不搬原稿、不进定稿）。缺省落 .gaea/exports/单章/，回执给绝对路径与 hanzi 汉字数；阅读页只扫定稿目录，交付件不会出现在阅读页（本回执已如实声明）。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"number":{"type":"integer","description":"章号（path 缺省时在章节/定稿目录按章号定位）"},"path":{"type":"string","description":"源章节文件相对路径（优先；章节/ 或 定稿/ 内）"},"source":{"type":"string","enum":["draft","final"],"description":"源目录：draft=章节目录（当前正文，缺省）/final=定稿目录"},"output_path":{"type":"string","description":"交付件落点（工作区内相对/绝对路径，须为 .md；缺省 .gaea/exports/单章/序号-标题.md）"}},"additionalProperties":false}`,
		readOnly: false,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Number     int    `json:"number"`
				Path       string `json:"path"`
				Source     string `json:"source"`
				OutputPath string `json:"output_path"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			root := workRoot()
			rel := filepath.ToSlash(strings.TrimSpace(in.Path))
			if rel == "" {
				if in.Number <= 0 {
					return "", fmt.Errorf("需提供 number 或 path（source=%s）", in.Source)
				}
				var chapters []wenxueChapterMeta
				if in.Source == "final" {
					chapters = wenxueListFinalChapters(root)
				} else {
					chapters = wenxueListChapters(root)
				}
				for _, c := range chapters {
					if c.Number == in.Number {
						rel = c.Path
						break
					}
				}
				if rel == "" {
					return "", fmt.Errorf("未定位到章（number=%d source=%s）；先用 wenxue_chapter_list / wenxue_final_list 核对", in.Number, in.Source)
				}
			}
			body, _, err := wenxueReadBody(root, rel)
			if err != nil {
				return "", fmt.Errorf("读取源章失败（%s）: %w", rel, err)
			}
			meta := wenxueParseChapterMeta(body, rel)
			// 落点：声明路径或默认 .gaea/exports/单章/；禁止写进定稿（交付件
			// 不回灌定稿域），禁止覆盖已有交付件（宁拒不误改）。
			outRel := filepath.ToSlash(strings.TrimSpace(in.OutputPath))
			if outRel == "" {
				outRel = fmt.Sprintf(".gaea/exports/单章/%03d-%s.md", meta.Number, sanitizeFileName(meta.Title))
			}
			if wenxueIsUnderFinalDir(root, outRel) {
				return "", fmt.Errorf("交付件不写定稿目录（%s）；缺省落 .gaea/exports/单章/", outRel)
			}
			if ext := strings.ToLower(filepath.Ext(outRel)); ext != ".md" && ext != ".markdown" {
				return "", fmt.Errorf("交付件仅支持 md/markdown，收到 %s", ext)
			}
			outAbs, err := wxResolve(root, outRel)
			if err != nil {
				return "", fmt.Errorf("非法交付路径: %s", outRel)
			}
			if _, err := os.Stat(outAbs); err == nil {
				return "", fmt.Errorf("交付件已存在（%s）；确认覆盖请换 output_path 或先删旧件", outRel)
			}
			if err := os.MkdirAll(filepath.Dir(outAbs), 0o755); err != nil {
				return "", err
			}
			if err := os.WriteFile(outAbs, []byte(body), 0o644); err != nil {
				return "", err
			}
			wenxueFunnelAppend(root, wenxueFunnelEvent{
				Type: "deliver", Entry: "chapter_deliver", Kind: in.Source,
				Chapter: meta.Number, Path: outRel, Words: meta.Words,
			})
			return wenxueJSON(map[string]any{
				"delivered": outAbs, "source": rel,
				"words": meta.Words, "hanzi": wenxueCountHanzi(body),
				"wordCountRule": wenxueWordCountRule,
				"hint":          "交付件独立于定稿：阅读页只扫定稿目录，不会收录本件；需要入库请走 wenxue_final_write",
			})
		},
	}
}

// wenxueParseChapterMeta 从正文与路径推导章元数据（标题优先首行一级标题，
// 无标题行用文件名 stem；供单章交付命名与记账，不触碰磁盘缓存）。
func wenxueParseChapterMeta(body, rel string) wenxueChapterMeta {
	slash := filepath.ToSlash(rel)
	stem := strings.TrimSuffix(filepath.Base(slash), filepath.Ext(slash))
	number, title, _ := wenxueStemNumber(stem)
	if t := strings.TrimSpace(wenxueFirstLine(body)); strings.HasPrefix(t, "# ") {
		title = strings.TrimSpace(strings.TrimPrefix(t, "# "))
	}
	return wenxueChapterMeta{
		Path: slash, Name: filepath.Base(slash),
		Number: number, Title: title, Words: wenxueCountWords(body),
	}
}

// ── 小 helper ───────────────────────────────────────────────────

// wenxueNormalizeTitle 标题文字比对归一：剥「第N章」段（阿拉伯/中文）与书名
// 号/冒号/空白——文件名「032-第32章：摊牌夜」与正文「# 摊牌夜」视为一致。
func wenxueNormalizeTitle(s string) string {
	s = wenxueChapterStyleReArabic.ReplaceAllString(s, "")
	s = wenxueChapterStyleReCN.ReplaceAllString(s, "")
	return strings.NewReplacer("《", "", "》", "", "：", "", ":", "", " ", "", "\t", "", "　", "").Replace(strings.TrimSpace(s))
}

// wenxueFirstLine 返回文本首个非空行（截 120 rune；gaea_export.firstLine 同名避开）。
func wenxueFirstLine(s string) string {
	for _, line := range strings.Split(s, "\n") {
		line = strings.TrimSpace(line)
		if line != "" {
			r := []rune(line)
			if len(r) > 120 {
				return string(r[:120])
			}
			return line
		}
	}
	return ""
}

func avgOf(total, n int) int {
	if n <= 0 {
		return 0
	}
	return total / n
}

// sanitizeFileName 文件名消毒：去非法字符与首尾空白（Windows 保留名兜底交给
// 系统 Create 报错；长度钳 60 rune）。
func sanitizeFileName(name string) string {
	name = strings.TrimSpace(name)
	var b strings.Builder
	for _, r := range name {
		if strings.ContainsRune(`\/:*?"<>|`, r) || r < 32 {
			b.WriteRune('_')
			continue
		}
		b.WriteRune(r)
	}
	out := strings.TrimSpace(b.String())
	r := []rune(out)
	if len(r) > 60 {
		out = string(r[:60])
	}
	if out == "" {
		out = "未命名"
	}
	return out
}

// wenxueCnOrdinalNameRe 既有章节文件名带中文序号段的风格（051-第五十一章 哑钟.md）。
var wenxueCnOrdinalNameRe = regexp.MustCompile(`^\d+-第[零一二三四五六七八九十百千两]+章`)

// wenxueChapterTitleTrimRe 剥标题里已有的「第X章」段（final_sync 补缺命名防
// 重复拼接：章节清单 Title="第三章 备嫁" → 命名用 "备嫁"）。
var wenxueChapterTitleTrimRe = regexp.MustCompile(`^第[零一二三四五六七八九十百千两0-9]+章[\s·:：_-]*`)

// wenxueNewChapterFilename 新章自动命名（fb-wenxue-1210 #3）：既有书文件名
// 带「第X章」中文序号段时沿用同款（051-第五十一章 哑钟.md），避免自动命名
// 与全书既有风格断裂、每章被迫手工 mv 改名。章号非法/无既有样本 → 回落
// %03d-标题。paths 传既有章节（或定稿）清单的 Path 面。
func wenxueNewChapterFilename(paths []string, num int, title string) string {
	base := fmt.Sprintf("%03d-%s", num, sanitizeFileName(title))
	if num <= 0 {
		return base
	}
	for _, p := range paths {
		if wenxueCnOrdinalNameRe.MatchString(filepath.Base(p)) {
			return fmt.Sprintf("%03d-第%s章 %s", num, wenxueCnOrdinal(num), sanitizeFileName(title))
		}
	}
	return base
}

// wenxueYearTokenRe 年份 token：数字串紧跟「年」（阿拉伯 1–4 位或中文 1–7 字）。
// 「三个月」类月距不命中（月≠年）；「去年/同年/多年」类非数字前置不命中。
var wenxueYearTokenRe = regexp.MustCompile(`([0-9]{1,4}|[零一二三四五六七八九十百千两]{1,7})年`)

// wenxueYearList 年份集合的稳定展示串（升序、顿号分隔）——质检项回执用。
func wenxueYearList(m map[int]bool) string {
	vals := make([]int, 0, len(m))
	for y := range m {
		vals = append(vals, y)
	}
	sort.Ints(vals)
	parts := make([]string, 0, len(vals))
	for _, v := range vals {
		parts = append(parts, strconv.Itoa(v))
	}
	return strings.Join(parts, "、")
}

// wenxueFinalByNum 定稿目录章号→相对路径映射（质检第⑦组与 wenxue_final_sync
// 共用配对面）：只认 .md 且 stem 前导数字可解析的定稿文件。
func wenxueFinalByNum(root string) map[int]string {
	m := map[int]string{}
	finalDir := wenxueFindDir(root, "final")
	if finalDir == "" {
		return m
	}
	abs, err := wxResolve(root, finalDir)
	if err != nil {
		return m
	}
	entries, _ := os.ReadDir(abs)
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(strings.ToLower(e.Name()), ".md") {
			continue
		}
		num, _, ok := wenxueStemNumber(strings.TrimSuffix(e.Name(), filepath.Ext(e.Name())))
		if !ok || num <= 0 {
			continue
		}
		m[num] = filepath.ToSlash(filepath.Join(finalDir, e.Name()))
	}
	return m
}

// ── 质检族（2026-11-17 审查批8 开工，原挂池项）────────────────────────
// 全书确定性体检（零 LLM）：按图文 md 工作区约定全新自建——不背 novelgate
// 的 JSON 项目数据模型（随小说板退役删除）。分组回执仅非空携带（窄告警
// 口径），items 封顶。

// wenxueQualityItem 单条发现（path=工作区相对路径或文件:行）。
type wenxueQualityItem struct {
	Path    string `json:"path,omitempty"`
	Message string `json:"message"`
}

// wenxueQualityGroup 分组发现集（仅非空携带进回执）。
type wenxueQualityGroup struct {
	Name     string              `json:"name"`
	Severity string              `json:"severity"` // warn | info
	Count    int                 `json:"count"`
	Items    []wenxueQualityItem `json:"items"`
}

// wenxueQualityItemCap 单组回执封顶（窄告警口径：全量在文件里，回执给信号）。
const wenxueQualityItemCap = 8

// wenxueCardSections 角色卡六节骨架（与 character 卡契约/前端 hub 同源）。
var wenxueCardSections = []string{"设定", "外貌", "性格", "口头禅", "关系", "当前状态"}

// wenxueQualityCheckTool 全书确定性体检。
func wenxueQualityCheckTool() *wenxueTool {
	const name = "wenxue_quality_check"
	return &wenxueTool{
		name:     name,
		desc:     "全书确定性体检（零 LLM）：章节编号连续性、角色卡六节完整性、时间线未锚/中文序号/前缀混用、设定空文档、孤儿候选、序号风格一致性、标题体例（文件名↔正文标题/零引号章）、定稿↔章节漂移、时间口径（年份对账/相邻倒退）；回执 groupsChecked 恒列全部已检组、groups 仅非空携带，items 封顶 8。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			root := workRoot()
			var groups []wenxueQualityGroup
			var groupsChecked []string
			add := func(gName, severity string, items []wenxueQualityItem) {
				// 组可见性（fb2 fb-5）：回执恒带全部已检组名（groupsChecked）——
				// groups 仅非空携带的设计让「组缺失」（如定稿目录不在位整组跳过）
				// 与「全绿」不可区分，质检绿灯制造虚假安全感。
				groupsChecked = append(groupsChecked, gName)
				if len(items) == 0 {
					return
				}
				g := wenxueQualityGroup{Name: gName, Severity: severity, Count: len(items), Items: items}
				if len(g.Items) > wenxueQualityItemCap {
					g.Items = g.Items[:wenxueQualityItemCap]
				}
				groups = append(groups, g)
			}

			// 1) 章节编号：跳号/重号/未编号（清单按章号升序对照）。
			chapters := wenxueListChapters(root)
			{
				var items []wenxueQualityItem
				seen := map[int]string{}
				prev := 0
				for _, c := range chapters {
					if c.Number == 0 {
						items = append(items, wenxueQualityItem{Path: c.Path, Message: "未编号章（文件名无前导序号）"})
						continue
					}
					if first, dup := seen[c.Number]; dup {
						items = append(items, wenxueQualityItem{Path: c.Path, Message: fmt.Sprintf("章号 %d 重号（与 %s）", c.Number, first)})
						continue
					}
					seen[c.Number] = c.Path
					if prev > 0 && c.Number > prev+1 {
						items = append(items, wenxueQualityItem{Path: c.Path, Message: fmt.Sprintf("章号跳号：%d 之后直接 %d（缺 %d-%d）", prev, c.Number, prev+1, c.Number-1)})
					}
					prev = c.Number
				}
				add("章节编号", "warn", items)
			}

			// 1.5) 高频重复（2026-12-15 日本之家报告：同章高频短语只能事后临时脚本）：
			// 同章 4-gram ≥4 次=复写信号（连续汉字段内计数，不跨标点），按次数降序封顶 8。
			{
				var items []wenxueQualityItem
				type gv struct {
					path string
					n    int
					gram string
				}
				var all []gv
				for _, c := range chapters {
					body, _, err := wenxueReadBody(root, c.Path)
					if err != nil {
						continue
					}
					counts := map[string]int{}
					for _, seg := range wenxueHanSegs(body) {
						for i := 0; i+4 <= len(seg); i++ {
							counts[string(seg[i:i+4])]++
						}
					}
					for g, n := range counts {
						if n >= 4 {
							all = append(all, gv{path: c.Path, n: n, gram: g})
						}
					}
				}
				sort.Slice(all, func(i, j int) bool {
					if all[i].n != all[j].n {
						return all[i].n > all[j].n
					}
					return all[i].gram < all[j].gram
				})
				for _, e := range all {
					items = append(items, wenxueQualityItem{Path: e.path, Message: fmt.Sprintf("高频 4-gram「%s」×%d（同章复写信号，改写或删削；明细用 style_report mode=ngram）", e.gram, e.n)})
				}
				add("高频重复", "warn", items)
			}

			// 2) 角色卡：六节骨架缺节（全无节头=自由格式卡，info 如实）。
			{
				var items []wenxueQualityItem
				for _, m := range wenxueListCharacters(root) {
					p, _ := m["path"].(string)
					if p == "" {
						continue
					}
					body, _, err := wenxueReadBody(root, p)
					if err != nil {
						continue
					}
					has := map[string]bool{}
					anySection := false
					for _, line := range strings.Split(body, "\n") {
						t := strings.TrimSpace(line)
						if !strings.HasPrefix(t, "## ") {
							continue
						}
						anySection = true
						has[strings.TrimSpace(strings.TrimPrefix(t, "## "))] = true
					}
					if !anySection {
						items = append(items, wenxueQualityItem{Path: p, Message: "自由格式卡（无节结构，hub 按原文回退展示）"})
						continue
					}
					var missing []string
					for _, sec := range wenxueCardSections {
						if !has[sec] {
							missing = append(missing, sec)
						}
					}
					if len(missing) > 0 {
						items = append(items, wenxueQualityItem{Path: p, Message: "缺节：" + strings.Join(missing, "、")})
					}
				}
				add("角色卡", "warn", items)
			}

			// 3) 时间线：未锚/中文序号行（机器不可排序；回写纪律=阿拉伯数字）。
			{
				var items []wenxueQualityItem
				entries := wenxueTimelineEntries(root)
				for _, e := range entries {
					if e.Chapter == 0 {
						items = append(items, wenxueQualityItem{
							Path:    fmt.Sprintf("%s:%d", e.File, e.Line),
							Message: "未锚/中文序号事件行（第N章锚缺失或中文数字不可解析）",
						})
					}
				}
				// 前缀格式混用（fb2 fb-4）：历史行无 `- ` 前缀、新行恒带——外部
				// 窄校验（行首 `- 第N章`）会误判缺行。解析两侧都兼容，warn 提示
				// 归一即可，不强制改历史。
				{
					linesByFile := map[string][]string{}
					withPrefix, without := 0, 0
					for _, e := range entries {
						if e.Chapter <= 0 {
							continue
						}
						if _, ok := linesByFile[e.File]; !ok {
							linesByFile[e.File] = nil
							if b, _, err := wenxueReadBody(root, e.File); err == nil {
								linesByFile[e.File] = strings.Split(b, "\n")
							}
						}
						ls := linesByFile[e.File]
						if e.Line-1 < 0 || e.Line-1 >= len(ls) {
							continue
						}
						if strings.HasPrefix(strings.TrimSpace(ls[e.Line-1]), "-") {
							withPrefix++
						} else {
							without++
						}
					}
					if withPrefix > 0 && without > 0 {
						items = append(items, wenxueQualityItem{Path: "时间线",
							Message: fmt.Sprintf("前缀格式混用：%d 行带 `- ` 前缀、%d 行裸「第N章」开头（外部窄校验会误判缺行，建议归一为带前缀）", withPrefix, without)})
					}
				}
				add("时间线", "warn", items)
			}

			// 4) 设定：空文档/无一级标题。
			{
				var items []wenxueQualityItem
				dir := wenxueFindDir(root, "settings")
				if dir != "" {
					if abs, err := wxResolve(root, dir); err == nil {
						entries, _ := os.ReadDir(abs)
						for _, e := range entries {
							if e.IsDir() || !strings.HasSuffix(e.Name(), ".md") {
								continue
							}
							rel := filepath.ToSlash(filepath.Join(dir, e.Name()))
							body, _, err := wenxueReadBody(root, rel)
							if err != nil {
								continue
							}
							if strings.TrimSpace(body) == "" {
								items = append(items, wenxueQualityItem{Path: rel, Message: "空文档"})
							} else if !strings.Contains(body, "\n# ") && !strings.HasPrefix(body, "# ") {
								items = append(items, wenxueQualityItem{Path: rel, Message: "无一级标题（大纲/渲染按首行标题兜底）"})
							}
						}
					}
				}
				add("设定", "info", items)
			}

			// 5) 孤儿候选：章节/候选/<stem>/ 的 stem 不在任何章节清单里。
			{
				var items []wenxueQualityItem
				stems := map[string]bool{}
				for _, c := range chapters {
					stems[strings.TrimSuffix(filepath.Base(c.Path), filepath.Ext(c.Path))] = true
				}
				for _, dir := range wenxueDirCandidates(root, "chapters") {
					candRel := filepath.ToSlash(filepath.Join(dir, "候选"))
					abs, err := wxResolve(root, candRel)
					if err != nil {
						continue
					}
					entries, _ := os.ReadDir(abs)
					for _, e := range entries {
						if !e.IsDir() {
							continue
						}
						if !stems[e.Name()] {
							items = append(items, wenxueQualityItem{
								Path:    filepath.ToSlash(filepath.Join(candRel, e.Name())),
								Message: "孤儿候选目录（对应章不在章节清单）",
							})
						}
					}
				}
				add("孤儿候选", "warn", items)
			}

			// 6) 序号风格一致性（fb 批 P2-7①）：文件名标题段与正文首个章标题的
			// 「第N章」数字风格（阿拉伯/中文）全书主流外= Minority 告警——
			// 032-第32章 vs 033-第三十三章 混排时 chapter_list 可解析但呈现混乱。
			{
				fileStyle := map[string]string{}
				bodyStyle := map[string]string{}
				for _, c := range chapters {
					if c.Number == 0 {
						continue
					}
					fileStyle[c.Path] = wenxueChapterStyleOf(c.Name)
					body, _, err := wenxueReadBody(root, c.Path)
					if err != nil {
						continue
					}
					bodyStyle[c.Path] = wenxueChapterStyleOf(body)
				}
				majority := func(m map[string]string) string {
					cnt := map[string]int{}
					for _, s := range m {
						if s != "" {
							cnt[s]++
						}
					}
					best, bestN := "", 0
					for s, n := range cnt {
						if n > bestN {
							best, bestN = s, n
						}
					}
					return best
				}
				majFile, majBody := majority(fileStyle), majority(bodyStyle)
				var items []wenxueQualityItem
				for _, c := range chapters {
					if s := fileStyle[c.Path]; s != "" && majFile != "" && s != majFile {
						items = append(items, wenxueQualityItem{Path: c.Path, Message: "文件名章序风格与全书主流不一致（" + wenxueStyleName(s) + "，主流 " + wenxueStyleName(majFile) + "）"})
					}
					if s := bodyStyle[c.Path]; s != "" && majBody != "" && s != majBody {
						items = append(items, wenxueQualityItem{Path: c.Path, Message: "正文标题章序风格与全书主流不一致（" + wenxueStyleName(s) + "，主流 " + wenxueStyleName(majBody) + "）"})
					}
				}
				add("序号风格", "warn", items)
			}

			// 6b) 标题体例（fb-稚龙-1211 文风大修 #17）：①文件名标题段 vs 正文
			// H1 文字一致性（实弹：交接按旧印象写《雪夜》，磁盘实际《摊牌夜》
			// ——标题失配=派发信息与磁盘脱节）；②零引号章告警（对话占比 0 的
			// 机器信号，日记/纯叙事章可忽略——只出线索不下结论）。书内豁免
			// （2026-12-15 多代理报告 G）：书籍信息.md 写明「对白不加引号/无引号
			// 对话」的整书关闭该告警（《日本之家》白描对话体被 49 章刷屏）。
			{
				var items []wenxueQualityItem
				noQuoteExempt := false
				if infoBody, _, ierr := wenxueReadBody(root, "书籍信息.md"); ierr == nil {
					t := strings.ToLower(infoBody)
					if strings.Contains(t, "对白不加引号") || strings.Contains(t, "无引号对话") || strings.Contains(t, "对白不用引号") {
						noQuoteExempt = true
					}
				}
				for _, c := range chapters {
					body, _, err := wenxueReadBody(root, c.Path)
					if err != nil {
						continue
					}
					if line := wenxueFirstLine(body); strings.HasPrefix(line, "# ") {
						h1 := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(line), "#"))
						fileTitle := strings.TrimSpace(c.Title)
						if h1 != "" && fileTitle != "" && wenxueNormalizeTitle(h1) != wenxueNormalizeTitle(fileTitle) {
							items = append(items, wenxueQualityItem{Path: c.Path, Message: fmt.Sprintf("文件名标题《%s》与正文标题《%s》不一致（派发信息请以磁盘为准）", fileTitle, h1)})
						}
					}
					if !noQuoteExempt && !strings.ContainsAny(body, "「」『』“”‘’") {
						items = append(items, wenxueQualityItem{Path: c.Path, Message: "全文无引号（对话占比为 0 的机器信号；日记/纯叙事章可忽略；对白不加引号的书在 书籍信息.md 写「对白不加引号」可整书豁免）"})
					}
				}
				add("标题体例", "warn", items)
			}

			// 7) 定稿↔章节漂移（fb 批 P2-7②/P0-1 可见性钩子）：同名号定稿与章节
			// 内容不一致——章节较定稿新=修订后提升未跟上（P0 实弹「旧快照」形态）；
			// 定稿孤儿=章节清单无对应章（来历不明定稿文件的机器可见入口）。
			// （比对以内容 TrimSpace 相等为准，mtime 只定方向；配对面与
			// wenxue_final_sync 共用 wenxueFinalByNum。）
			{
				var items []wenxueQualityItem
				if finalDir := wenxueFindDir(root, "final"); finalDir != "" {
					finalNum := wenxueFinalByNum(root)
					byNum := map[int]wenxueChapterMeta{}
					for _, c := range chapters {
						if c.Number > 0 {
							byNum[c.Number] = c
						}
					}
					for num, ch := range byNum {
						fRel, ok := finalNum[num]
						if !ok {
							continue
						}
						chBody, chInfo, err1 := wenxueReadBody(root, ch.Path)
						fBody, fInfo, err2 := wenxueReadBody(root, fRel)
						if err1 != nil || err2 != nil {
							continue
						}
						if strings.TrimSpace(chBody) == strings.TrimSpace(fBody) {
							continue
						}
						if chInfo.ModTime().After(fInfo.ModTime()) {
							items = append(items, wenxueQualityItem{Path: fRel, Message: fmt.Sprintf("第%d章：章节较定稿新且内容漂移（修订后提升未跟上，重走 wenxue_final_write 或 wenxue_final_sync）", num)})
						} else {
							items = append(items, wenxueQualityItem{Path: ch.Path, Message: fmt.Sprintf("第%d章：定稿较章节新且内容漂移（定稿修订未回写章节）", num)})
						}
					}
					for num, fRel := range finalNum {
						if _, ok := byNum[num]; !ok {
							items = append(items, wenxueQualityItem{Path: fRel, Message: fmt.Sprintf("定稿孤儿：第%d章在章节清单无对应章（定稿文件来历需核对）", num)})
						}
					}
				}
				add("定稿漂移", "warn", items)
			}

			// 8) 时间口径对账（fb-wenxue-1210 #11 窄版，零 LLM）：逐章从正文与
			// 时间线行提取年份 token（数字+年，阿拉伯/中文数字），两个确定性
			// 检查：①同章正文↔时间线年份集合完全无交集=口径疑似漂移（《稚龙》
			// 批量生产实测「十四年应为四年」类时距算术错全靠子代理人工发现）；
			// ②相邻章最小年份倒退（倒叙需人工确认）。仅 warn 不拒写——语义
			// 判断仍归模型，机检只给线索。
			{
				var items []wenxueQualityItem
				yearTokens := func(s string) map[int]bool {
					out := map[int]bool{}
					for _, m := range wenxueYearTokenRe.FindAllStringSubmatch(s, -1) {
						if v, ok := wenxueParseYearToken(m[1]); ok {
							out[v] = true
						}
					}
					return out
				}
				minYear := func(m map[int]bool) int {
					mn := 0
					for y := range m {
						if mn == 0 || y < mn {
							mn = y
						}
					}
					return mn
				}
				tlByChapter := map[int]string{}
				for _, e := range wenxueTimelineEntries(root) {
					tlByChapter[e.Chapter] += " " + e.Text
				}
				prevMin, prevNum := 0, 0
				for _, c := range chapters {
					if c.Number <= 0 {
						continue
					}
					body, _, err := wenxueReadBody(root, c.Path)
					if err != nil {
						continue
					}
					bYears := yearTokens(body)
					tYears := yearTokens(tlByChapter[c.Number])
					if len(bYears) > 0 && len(tYears) > 0 {
						overlap := false
						for y := range bYears {
							if tYears[y] {
								overlap = true
								break
							}
						}
						if !overlap {
							items = append(items, wenxueQualityItem{Path: c.Path,
								Message: fmt.Sprintf("第%d章 年份口径：正文与时间线年份集合无交集（正文 %s / 时间线 %s），时距/年号算术需人工核对", c.Number, wenxueYearList(bYears), wenxueYearList(tYears))})
						}
					}
					if mn := minYear(bYears); mn > 0 {
						if prevMin > 0 && mn < prevMin {
							items = append(items, wenxueQualityItem{Path: c.Path,
								Message: fmt.Sprintf("第%d章 最小年份 %d 小于第%d章 %d（时间倒退，倒叙需人工确认）", c.Number, mn, prevNum, prevMin)})
						}
						prevMin, prevNum = mn, c.Number
					}
				}
				add("时间口径", "warn", items)
			}

			checked := map[string]int{
				"chapters": len(chapters), "characters": len(wenxueListCharacters(root)),
				"timeline": len(wenxueTimelineEntries(root)),
			}
			// M4 质检调用频次记账（全书 scope；只记频次证据，不称覆盖率）。
			groupNames := make([]string, 0, len(groups))
			for _, g := range groups {
				groupNames = append(groupNames, g.Name)
			}
			wenxueFunnelAppend(root, wenxueFunnelEvent{
				Type: "quality_check", Scope: "book",
				Chapters: len(chapters), Groups: groupNames,
			})
			return wenxueJSON(map[string]any{"ok": true, "checked": checked, "groupsChecked": groupsChecked, "groups": groups})
		},
	}
}

// ── 文风族（2026-11-17 审查批9 开工，挂池项）────────────────────────
// 确定性指标报告路线（与质检族同哲学，零 LLM）：退役的 novelstyle
// digest/fingerprint 与 project 模型深耦合不可廉价包装，本件按图文 md 约定
// 重建——指标报告 + 书内基线快照差值（文风漂移检测的确定性形态）。

// wenxueStyleStart 高频句首（AI 腔自查信号：同一句首两字连用过多）。
type wenxueStyleStart struct {
	Start string `json:"start"`
	Count int    `json:"count"`
}

// wenxueStyleRow 单章指标行（确定性口径：字数=非空白 rune，同 wenxueCountWords）。
type wenxueStyleRow struct {
	Path           string  `json:"path"`
	Number         int     `json:"number"`
	Title          string  `json:"title"`
	Chars          int     `json:"chars"`
	Sentences      int     `json:"sentences"`
	Paragraphs     int     `json:"paragraphs"`
	AvgSentenceLen float64 `json:"avgSentenceLen"`
	AvgParaLen     float64 `json:"avgParaLen"`
	DialogueRatio  float64 `json:"dialogueRatio"`
	ExclaimPer1k   float64 `json:"exclaimPer1k"`
	QuestionPer1k  float64 `json:"questionPer1k"`

	// SentLenSum 句长总和不序列化——汇总端用原始和重算全书均值，不再经每章
	// 均值 int 舍入回乘（fb-稚龙-1211 #4：舍入漂移）。
	SentLenSum int `json:"-"`
}

// wenxueStyleBaseline 书内基线快照（.gaea/style-baseline.json；对比=差值）。
type wenxueStyleBaseline struct {
	SavedAt        int64   `json:"savedAt"`
	Chapters       int     `json:"chapters"`
	AvgSentenceLen float64 `json:"avgSentenceLen"`
	AvgParaLen     float64 `json:"avgParaLen"`
	DialogueRatio  float64 `json:"dialogueRatio"`
	ExclaimPer1k   float64 `json:"exclaimPer1k"`
	QuestionPer1k  float64 `json:"questionPer1k"`
}

// wenxueStyleTopStarts 句首两字频次 TopN（N=5；排序稳定：频次降序+字典序）。
func wenxueStyleTopStarts(starts map[string]int, n int) []wenxueStyleStart {
	type kv struct {
		k string
		v int
	}
	arr := make([]kv, 0, len(starts))
	for k, v := range starts {
		arr = append(arr, kv{k, v})
	}
	sort.Slice(arr, func(i, j int) bool {
		if arr[i].v != arr[j].v {
			return arr[i].v > arr[j].v
		}
		return arr[i].k < arr[j].k
	})
	if len(arr) > n {
		arr = arr[:n]
	}
	out := make([]wenxueStyleStart, 0, len(arr))
	for _, e := range arr {
		out = append(out, wenxueStyleStart{Start: e.k, Count: e.v})
	}
	return out
}

// wenxueStyleCompute 单篇正文确定性指标（title 行以 # 开头不计入正文段）。
func wenxueStyleCompute(body string) (row wenxueStyleRow, starts map[string]int) {
	starts = map[string]int{}
	rowChars, rowSent, rowParas, dialParas, exclaim, question := 0, 0, 0, 0, 0, 0
	sentLenSum := 0
	for _, para := range strings.Split(body, "\n") {
		t := strings.TrimSpace(para)
		if t == "" || strings.HasPrefix(t, "#") {
			continue
		}
		rowParas++
		// 对话段判定引号族（fb-稚龙-1211 第三批 #2）：「『“" 全族——直引号章
		// 此前对话占比恒 0（《稚龙》100 章实弹误判超标整轮返工）；' 不进
		//（英文缩写 don't 会误判）。弯/直角闭引号不需判——有开必有闭段。
		if strings.ContainsAny(t, "「『“\"") {
			dialParas++
		}
		runes := []rune(t)
		rowChars += len(runes)
		for _, r := range runes {
			switch r {
			case '！', '!':
				exclaim++
			case '？', '?':
				question++
			}
		}
		// 句切分：。！？…（省略号按单句计）；句首两字频次。
		cur := []rune{}
		flush := func() {
			s := strings.TrimFunc(string(cur), func(r rune) bool {
				return unicode.IsSpace(r) || unicode.IsPunct(r)
			})
			if s != "" {
				rowSent++
				sentLenSum += len([]rune(s))
				rs := []rune(s)
				two := string(rs[:min(2, len(rs))])
				starts[two]++
			}
			cur = cur[:0]
		}
		for _, r := range runes {
			if r == '。' || r == '！' || r == '？' || r == '…' || r == '!' || r == '?' {
				flush()
			} else {
				cur = append(cur, r)
			}
		}
		flush()
	}
	if rowSent > 0 {
		row.AvgSentenceLen = float64(sentLenSum) / float64(rowSent)
	}
	if rowParas > 0 {
		row.AvgParaLen = float64(rowChars) / float64(rowParas)
		row.DialogueRatio = float64(dialParas) / float64(rowParas)
	}
	if rowChars > 0 {
		row.ExclaimPer1k = float64(exclaim) * 1000 / float64(rowChars)
		row.QuestionPer1k = float64(question) * 1000 / float64(rowChars)
	}
	row.Sentences, row.Paragraphs = rowSent, rowParas
	row.SentLenSum = sentLenSum
	return row, starts
}

// ── 标点与词表细扫（fb-稚龙-1211 fb…4）────────────────────────────
// 全书审校的确定性细粒度检查此前只能靠主会话手写 python：AI 腔套话词频、
// 半角标点残留（后期章节通篇半角约 2000 处）、引号风格与配对——初扫还漏过
// ASCII 直引号（U+0022）这个最大盲区（第 4 章子代理漏转 90 个直引号，靠自建
// 终扫才兜住）。punct 模式一次调用产出全书计数；词表从工作区文件加载
//（领域词表不进内核，走技能化红线）。

// wenxuePunctRow 单章标点计数行。只给计数不下结论——配对差值的解读留给
// 调用方（多段连对话体可能天然不齐）。
type wenxuePunctRow struct {
	Path          string `json:"path"`
	Number        int    `json:"number"`
	Title         string `json:"title"`
	ASCIIQuote2   int    `json:"asciiDoubleQuote"` // U+0022 直双引号（最大盲区）
	ASCIIQuote1   int    `json:"asciiSingleQuote"` // U+0027 直单引号
	CornerOpen    int    `json:"cornerQuoteOpen"`  // 「『
	CornerClose   int    `json:"cornerQuoteClose"` // 」』
	CurlyOpen     int    `json:"curlyQuoteOpen"`   // “‘
	CurlyClose    int    `json:"curlyQuoteClose"`  // ”’
	HalfPunct     int    `json:"halfwidthPunct"`   // 半角标点残留（连续同类串记 1）
	HalfPunctHits string `json:"halfwidthPunctSamples,omitempty"`
}

// wenxueLexiconWord 词表条目：一行一词，# 开头为注释；`词<TAB>级别` 可标
// 信号级（如 强/中——两级词表是《稚龙》实弹的用法）。
type wenxueLexiconWord struct {
	Word  string
	Level string
}

// wenxueLexiconParse 解析词表文本（空白分隔词与可选级别；重复词首现为准）。
func wenxueLexiconParse(text string) []wenxueLexiconWord {
	var out []wenxueLexiconWord
	seen := map[string]bool{}
	for _, ln := range strings.Split(text, "\n") {
		ln = strings.TrimSpace(ln)
		if ln == "" || strings.HasPrefix(ln, "#") {
			continue
		}
		f := strings.Fields(ln)
		if seen[f[0]] {
			continue
		}
		seen[f[0]] = true
		lv := ""
		if len(f) > 1 {
			lv = f[1]
		}
		out = append(out, wenxueLexiconWord{Word: f[0], Level: lv})
	}
	return out
}

// wenxueHalfPunctScan 半角标点残留计数（零 LLM）：集合 [,.;:!?()]。数字夹住
// 的 , 与 .（千分位/小数）不算；连续同类串（如 ...）记 1 处。带前 8 处行内
// 样例（定位残留用）。md 标题行（# 开头）不计。
func wenxueHalfPunctScan(body string) (int, string) {
	isHalf := func(r rune) bool {
		switch r {
		case ',', '.', ';', ':', '!', '?', '(', ')':
			return true
		}
		return false
	}
	isDigit := func(r rune) bool { return r >= '0' && r <= '9' }
	count := 0
	var samples []string
	for li, ln := range strings.Split(body, "\n") {
		trimmed := strings.TrimSpace(ln)
		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			continue
		}
		rs := []rune(ln)
		for i, r := range rs {
			if !isHalf(r) || (i > 0 && rs[i-1] == r) {
				continue
			}
			if (r == ',' || r == '.') && i > 0 && i+1 < len(rs) && isDigit(rs[i-1]) && isDigit(rs[i+1]) {
				continue
			}
			count++
			if len(samples) < 8 {
				lo, hi := i-10, i+7
				if lo < 0 {
					lo = 0
				}
				if hi > len(rs) {
					hi = len(rs)
				}
				samples = append(samples, fmt.Sprintf("L%d:%s", li+1, string(rs[lo:hi])))
			}
		}
	}
	return count, strings.Join(samples, "  ")
}

// wenxuePunctScanReport punct 模式全书报告：逐章标点计数 + 汇总 + 可选词表
// 词频（lexiconRel 为工作区相对路径）。章节清单为空由调用方先行拦截。
func wenxuePunctScanReport(root string, chapters []wenxueChapterMeta, pick func(wenxueChapterMeta) bool, lexiconRel string) (string, error) {
	var lex []wenxueLexiconWord
	lexLevel := map[string]string{}
	if strings.TrimSpace(lexiconRel) != "" {
		abs, err := wxResolve(root, filepath.ToSlash(strings.TrimSpace(lexiconRel)))
		if err != nil {
			return "", fmt.Errorf("词表路径非法: %s", lexiconRel)
		}
		raw, err := os.ReadFile(abs)
		if err != nil {
			return "", fmt.Errorf("读词表失败: %w", err)
		}
		lex = wenxueLexiconParse(string(raw))
		if len(lex) == 0 {
			return "", fmt.Errorf("词表为空（%s）：一行一词，# 开头为注释，可「词<TAB>级别」标信号级", lexiconRel)
		}
		for _, w := range lex {
			lexLevel[w.Word] = w.Level
		}
	}
	rows := make([]wenxuePunctRow, 0, len(chapters))
	tot := map[string]int{}
	lexTot := map[string]int{}
	lexSamples := map[string][]string{}
	type chapterLex struct {
		Path string         `json:"path"`
		Hits map[string]int `json:"hits"`
	}
	var chapterLexHits []chapterLex
	for _, c := range chapters {
		if !pick(c) {
			continue
		}
		body, _, err := wenxueReadBody(root, c.Path)
		if err != nil {
			continue
		}
		row := wenxuePunctRow{Path: c.Path, Number: c.Number, Title: c.Title}
		row.ASCIIQuote2 = strings.Count(body, "\"")
		row.ASCIIQuote1 = strings.Count(body, "'")
		row.CornerOpen = strings.Count(body, "「") + strings.Count(body, "『")
		row.CornerClose = strings.Count(body, "」") + strings.Count(body, "』")
		row.CurlyOpen = strings.Count(body, "“") + strings.Count(body, "‘")
		row.CurlyClose = strings.Count(body, "”") + strings.Count(body, "’")
		row.HalfPunct, row.HalfPunctHits = wenxueHalfPunctScan(body)
		rows = append(rows, row)
		tot["asciiDoubleQuote"] += row.ASCIIQuote2
		tot["asciiSingleQuote"] += row.ASCIIQuote1
		tot["cornerQuoteOpen"] += row.CornerOpen
		tot["cornerQuoteClose"] += row.CornerClose
		tot["curlyQuoteOpen"] += row.CurlyOpen
		tot["curlyQuoteClose"] += row.CurlyClose
		tot["halfwidthPunct"] += row.HalfPunct
		if len(lex) > 0 {
			hits := map[string]int{}
			for _, w := range lex {
				if n := strings.Count(body, w.Word); n > 0 {
					hits[w.Word] = n
					lexTot[w.Word] += n
					// 上下文样例（fb-稚龙-1211 #5/#6）：「不是A是B」变体、「格」
					// 三分类这类口径需要人判——工具只出片段不下结论。每词全书
					// 最多 2 处（控体积）。
					if len(lexSamples[w.Word]) < 2 {
						if s := wenxueLexiconSample(body, w.Word); s != "" {
							lexSamples[w.Word] = append(lexSamples[w.Word], fmt.Sprintf("第%d章:%s", c.Number, s))
						}
					}
				}
			}
			if len(hits) > 0 {
				chapterLexHits = append(chapterLexHits, chapterLex{Path: c.Path, Hits: capLexHits(hits, 20)})
			}
		}
	}
	if len(rows) == 0 {
		return "", fmt.Errorf("未定位到章节；先用 wenxue_chapter_list 查看清单")
	}
	resp := map[string]any{"ok": true, "mode": "punct", "chapters": rows, "summary": tot}
	if len(lex) > 0 {
		type lexRow struct {
			Word    string   `json:"word"`
			Level   string   `json:"level,omitempty"`
			Count   int      `json:"count"`
			Samples []string `json:"samples,omitempty"`
		}
		all := make([]lexRow, 0, len(lexTot))
		for w, n := range lexTot {
			all = append(all, lexRow{Word: w, Level: lexLevel[w], Count: n, Samples: lexSamples[w]})
		}
		sort.Slice(all, func(i, j int) bool {
			if all[i].Count != all[j].Count {
				return all[i].Count > all[j].Count
			}
			return all[i].Word < all[j].Word
		})
		if len(all) > 50 {
			all = all[:50]
		}
		resp["lexicon"] = map[string]any{"source": filepath.ToSlash(strings.TrimSpace(lexiconRel)), "words": len(lex), "totals": all, "chapterHits": chapterLexHits}
	}
	return wenxueJSON(resp)
}

// wenxueLexiconSample 词首处命中的上下文片段（前后各 10 rune，TrimSpace）——
// 口径判断的原料，不是结论。
func wenxueLexiconSample(body, word string) string {
	i := strings.Index(body, word)
	if i < 0 {
		return ""
	}
	rs := []rune(body)
	ri := len([]rune(body[:i]))
	lo, hi := ri-10, ri+len([]rune(word))+10
	if lo < 0 {
		lo = 0
	}
	if hi > len(rs) {
		hi = len(rs)
	}
	return strings.TrimSpace(string(rs[lo:hi]))
}

// capLexHits 按计数降序截前 n 个词（逐章词面控制体积；全书总量在 summary）。
func capLexHits(hits map[string]int, n int) map[string]int {
	type kv struct {
		k string
		v int
	}
	arr := make([]kv, 0, len(hits))
	for k, v := range hits {
		arr = append(arr, kv{k, v})
	}
	sort.Slice(arr, func(i, j int) bool {
		if arr[i].v != arr[j].v {
			return arr[i].v > arr[j].v
		}
		return arr[i].k < arr[j].k
	})
	if len(arr) > n {
		arr = arr[:n]
	}
	out := make(map[string]int, len(arr))
	for _, e := range arr {
		out[e.k] = e.v
	}
	return out
}

// wenxueNgramEntry ngram 模式条目（骨架统计的通用形状）。
type wenxueNgramEntry struct {
	Text   string `json:"text"`
	Count  int    `json:"count"`
	Sample string `json:"sample,omitempty"`
}

// wenxueHanSegs 连续汉字段（4-gram 不跨标点/空白——跨段的「组合重复」是噪音）。
func wenxueHanSegs(text string) [][]rune {
	var segs [][]rune
	var cur []rune
	for _, r := range text {
		if unicode.Is(unicode.Han, r) {
			cur = append(cur, r)
			continue
		}
		if len(cur) > 0 {
			segs = append(segs, cur)
			cur = nil
		}
	}
	if len(cur) > 0 {
		segs = append(segs, cur)
	}
	return segs
}

// wenxueTopEntries 计数 Top N（平频按字典序，确定性回执）。
func wenxueTopEntries(counts map[string]int, samples map[string]string, top int) []wenxueNgramEntry {
	type kv struct {
		k string
		v int
	}
	arr := make([]kv, 0, len(counts))
	for k, v := range counts {
		arr = append(arr, kv{k, v})
	}
	sort.Slice(arr, func(i, j int) bool {
		if arr[i].v != arr[j].v {
			return arr[i].v > arr[j].v
		}
		return arr[i].k < arr[j].k
	})
	if top <= 0 {
		top = 10
	}
	if len(arr) > top {
		arr = arr[:top]
	}
	out := make([]wenxueNgramEntry, 0, len(arr))
	for _, e := range arr {
		out = append(out, wenxueNgramEntry{Text: e.k, Count: e.v, Sample: samples[e.k]})
	}
	return out
}

// wenxueNgramReport 单章重复度与句架统计（2026-12-15 日本之家报告：高频短语
// 事后临时脚本、去 AI 味词表管不到「她不应」「妈妈说」这类句架复现）：
//   - fourGrams：连续汉字段内 4-gram Top N（同章高频短语=复写信号）；
//   - sentenceHeads / sentenceTails：按。！？；…切句，句首/句尾前 k 个汉字
//     （k=3，可调 2~4）Top N 带「一句样例」——句架复现直接可读。
func wenxueNgramReport(root string, chapters []wenxueChapterMeta, pick func(wenxueChapterMeta) bool, top, k, minCount int) (string, error) {
	var target *wenxueChapterMeta
	for i := range chapters {
		if pick(chapters[i]) {
			if target != nil {
				return "", fmt.Errorf("ngram 模式一次只看一章：number/path 收窄到单章（当前匹配到多章）")
			}
			target = &chapters[i]
		}
	}
	if target == nil {
		return "", fmt.Errorf("未定位到章节——ngram 模式需传 number 或 path 指定单章（先用 wenxue_chapter_list 查看清单）")
	}
	body, _, err := wenxueReadBody(root, target.Path)
	if err != nil {
		return "", err
	}
	if k < 2 {
		k = 2
	}
	if k > 4 {
		k = 4
	}
	// 4-gram
	gramCounts := map[string]int{}
	for _, seg := range wenxueHanSegs(body) {
		for i := 0; i+4 <= len(seg); i++ {
			gramCounts[string(seg[i:i+4])]++
		}
	}
	// 切句（句界=。！？；…\n 与收束引号；样例取首 24 字）
	splitSentences := func(text string) []string {
		raw := strings.FieldsFunc(text, func(r rune) bool {
			return strings.ContainsRune("。！？；…\n", r)
		})
		out := make([]string, 0, len(raw))
		for _, s := range raw {
			s = strings.TrimSpace(strings.Trim(s, "「」『』\"\"''（）()——"))
			if s != "" {
				out = append(out, s)
			}
		}
		return out
	}
	headCounts := map[string]int{}
	tailCounts := map[string]int{}
	headSamples := map[string]string{}
	tailSamples := map[string]string{}
	hanRunes := func(s string) []rune {
		var rs []rune
		for _, r := range s {
			if unicode.Is(unicode.Han, r) {
				rs = append(rs, r)
			}
		}
		return rs
	}
	for _, s := range splitSentences(body) {
		rs := hanRunes(s)
		if len(rs) < k {
			continue
		}
		h := string(rs[:k])
		t := string(rs[len(rs)-k:])
		if headCounts[h] == 0 {
			if v := []rune(s); len(v) > 30 {
				headSamples[h] = string(v[:30]) + "…"
			} else {
				headSamples[h] = string(v)
			}
		}
		if tailCounts[t] == 0 {
			v := []rune(s)
			if len(v) > 30 {
				tailSamples[t] = "…" + string(v[len(v)-30:])
			} else {
				tailSamples[t] = string(v)
			}
		}
		headCounts[h]++
		tailCounts[t]++
	}
	fourGrams := wenxueTopEntries(gramCounts, nil, top)
	if minCount > 1 {
		filt := fourGrams[:0]
		for _, e := range fourGrams {
			if e.Count >= minCount {
				filt = append(filt, e)
			}
		}
		fourGrams = filt
	}
	out := map[string]any{
		"ok": true, "mode": "ngram",
		"chapter":     map[string]any{"path": target.Path, "number": target.Number, "title": target.Title},
		"fourGrams":   fourGrams,
		"sentenceHeads": wenxueTopEntries(headCounts, headSamples, top),
		"sentenceTails": wenxueTopEntries(tailCounts, tailSamples, top),
		"note":        "4-gram 只在连续汉字段内计数（不跨标点）；句首/句尾骨架按。！？；…切句后取首/末 k 个汉字——高频句架（如「她不应」「妈妈说」开头）直接看 sentenceHeads 样例",
	}
	b, _ := json.Marshal(out)
	return string(b), nil
}

// wenxueStyleReportTool 文风指标报告（确定性；基线差值=漂移检测）。
func wenxueStyleReportTool() *wenxueTool {
	const name = "wenxue_style_report"
	return &wenxueTool{
		name:     name,
		desc:     "文风确定性报告（零 LLM）。macro（缺省）：句长/段长/对话占比/叹问密度/高频句首，save_baseline 存基线附差值。punct：标点细扫——半角标点残留/ASCII 直引号/直角/弯引号计数（配对差值只给数）；lexicon=词表（一行一词，可标级）出全书词频。ngram：单章重复度——4-gram 高频短语 Top N + 句首/句尾骨架 Top N（带样例句，句架复现直接可读）。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"mode":{"type":"string","enum":["macro","punct","ngram"],"description":"macro=宏观指标（缺省）；punct=标点与词表细扫；ngram=单章 4-gram 高频短语+句首/句尾骨架（需 number/path 指定单章）"},"number":{"type":"integer","description":"只报告指定章（缺省=全书各章+汇总；ngram 模式必须指定单章）"},"save_baseline":{"type":"boolean","description":"把当前全书汇总指标存为书内基线（仅 macro 全书口径）"},"path":{"type":"string","description":"按路径指定单章（与 number 互斥，path 优先）"},"lexicon":{"type":"string","description":"词表文件相对路径（punct 可选）：一行一词，可标级"},"top":{"type":"integer","description":"ngram 模式：各清单条数上限（缺省 10）"},"k":{"type":"integer","description":"ngram 模式：句首/句尾骨架取字数（缺省 3，可 2~4）"},"min_count":{"type":"integer","description":"ngram 模式：4-gram 最低次数过滤（缺省 1=不过滤；传 3 只看出现≥3 次的）"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Mode         string `json:"mode"`
				Number       int    `json:"number"`
				SaveBaseline bool   `json:"save_baseline"`
				Path         string `json:"path"`
				Lexicon      string `json:"lexicon"`
				Top          int    `json:"top"`
				K            int    `json:"k"`
				MinCount     int    `json:"min_count"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			if in.Mode != "" && in.Mode != "macro" && in.Mode != "punct" && in.Mode != "ngram" {
				return "", fmt.Errorf("mode 只支持 macro/punct/ngram（收到 %q）", in.Mode)
			}
			root := workRoot()
			chapters := wenxueListChapters(root)
			if len(chapters) == 0 {
				return "", fmt.Errorf("章节清单为空——先用 wenxue_chapter_write 落正文")
			}
			pick := func(c wenxueChapterMeta) bool {
				if strings.TrimSpace(in.Path) != "" {
					return c.Path == strings.TrimSpace(in.Path)
				}
				if in.Number > 0 {
					return c.Number == in.Number
				}
				return true
			}
			if in.Mode == "punct" {
				return wenxuePunctScanReport(root, chapters, pick, in.Lexicon)
			}
			if in.Mode == "ngram" {
				return wenxueNgramReport(root, chapters, pick, in.Top, in.K, in.MinCount)
			}
			rows := make([]wenxueStyleRow, 0, len(chapters))
			agg := struct {
				chars, sent, paras, dial int
				sentLenSum               int
				exclaim, question        int
				starts                   map[string]int
			}{starts: map[string]int{}}
			for _, c := range chapters {
				if !pick(c) {
					continue
				}
				body, _, err := wenxueReadBody(root, c.Path)
				if err != nil {
					continue
				}
				row, starts := wenxueStyleCompute(body)
				row.Path, row.Number, row.Title = c.Path, c.Number, c.Title
				row.Chars = wenxueCountWords(body)
				rows = append(rows, row)
				agg.chars += row.Chars
				agg.sent += row.Sentences
				agg.paras += row.Paragraphs
				agg.sentLenSum += row.SentLenSum
				agg.dial += int(row.DialogueRatio * float64(row.Paragraphs))
				agg.exclaim += int(row.ExclaimPer1k * float64(row.Chars) / 1000)
				agg.question += int(row.QuestionPer1k * float64(row.Chars) / 1000)
				for k, v := range starts {
					agg.starts[k] += v
				}
			}
			if len(rows) == 0 {
				return "", fmt.Errorf("未定位到章节（number=%d path=%q）；先用 wenxue_chapter_list 查看清单", in.Number, in.Path)
			}
			summary := wenxueStyleBaseline{
				Chapters: len(rows),
			}
			if agg.sent > 0 {
				summary.AvgSentenceLen = float64(agg.sentLenSum) / float64(agg.sent)
			}
			if agg.paras > 0 {
				summary.AvgParaLen = float64(agg.chars) / float64(agg.paras)
				summary.DialogueRatio = float64(agg.dial) / float64(agg.paras)
			}
			if agg.chars > 0 {
				summary.ExclaimPer1k = float64(agg.exclaim) * 1000 / float64(agg.chars)
				summary.QuestionPer1k = float64(agg.question) * 1000 / float64(agg.chars)
			}
			scopeAll := strings.TrimSpace(in.Path) == "" && in.Number <= 0

			resp := map[string]any{"ok": true, "scope": map[string]bool{"all": scopeAll}, "summary": summary, "chapters": rows}
			// 单章口径附句首 Top5（全书口径行数多，Top5 只给汇总）。
			if !scopeAll {
				resp["topStarts"] = wenxueStyleTopStarts(agg.starts, 5)
			} else {
				resp["topStarts"] = wenxueStyleTopStarts(agg.starts, 10)
			}

			basePath, berr := wxResolve(root, filepath.ToSlash(filepath.Join(".gaea", "style-baseline.json")))
			if berr == nil {
				if in.SaveBaseline {
					if !scopeAll {
						return "", fmt.Errorf("save_baseline 仅支持全书口径（当前为单章报告）")
					}
					if err := os.MkdirAll(filepath.Dir(basePath), 0o755); err != nil {
						return "", fmt.Errorf("基线目录创建失败: %w", err)
					}
					body, jerr := wenxueJSON(summary)
					if jerr != nil {
						return "", fmt.Errorf("基线序列化失败: %w", jerr)
					}
					if werr := os.WriteFile(basePath, []byte(body), 0o644); werr != nil {
						return "", fmt.Errorf("基线落盘失败: %w", werr)
					}
					resp["baselineSaved"] = filepath.ToSlash(filepath.Join(".gaea", "style-baseline.json"))
				}
				if raw, rerr := os.ReadFile(basePath); rerr == nil && !in.SaveBaseline {
					var base wenxueStyleBaseline
					if jerr := json.Unmarshal(raw, &base); jerr == nil && base.Chapters > 0 {
						resp["baseline"] = map[string]any{
							"savedAt":        base.SavedAt,
							"chapters":       base.Chapters,
							"avgSentenceLen": summary.AvgSentenceLen - base.AvgSentenceLen,
							"avgParaLen":     summary.AvgParaLen - base.AvgParaLen,
							"dialogueRatio":  summary.DialogueRatio - base.DialogueRatio,
							"exclaimPer1k":   summary.ExclaimPer1k - base.ExclaimPer1k,
							"questionPer1k":  summary.QuestionPer1k - base.QuestionPer1k,
						}
					}
				}
			}
			return wenxueJSON(resp)
		},
	}
}

// wenxueChapterStyleReArabic / ReCN 「第N章」段风格判定（fb 批 P2-7①）。
var (
	wenxueChapterStyleReArabic = regexp.MustCompile(`第[0-9]+章`)
	wenxueChapterStyleReCN     = regexp.MustCompile(`第[零一二三四五六七八九十百两]+章`)
)

// wenxueChapterStyleOf 归类文本中首个「第…章」段风格：arabic/cn/""（无段）。
// 中文序号段优先判定——「第三十二章」不含阿拉伯数字段，两正交不歧义。
func wenxueChapterStyleOf(s string) string {
	switch {
	case wenxueChapterStyleReCN.MatchString(s):
		return "cn"
	case wenxueChapterStyleReArabic.MatchString(s):
		return "arabic"
	}
	return ""
}

// wenxueStyleName 风格显示名。
func wenxueStyleName(style string) string {
	if style == "cn" {
		return "中文序号"
	}
	return "阿拉伯数字"
}
