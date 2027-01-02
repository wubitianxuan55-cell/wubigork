// Package wenxues 文学 24 工具的移植层（M4.1；加 md_validate 共 25 件——
// 2026-12-19 对账更新，早先「21 工具」是 V4 移植时的旧数）：V4 internal/app/
// {wenxue_tools,wenxue_book_build,wenxue_funnel}.go 逐字拷贝，机械改写见下（均已声明）。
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
	"math"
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
	// W-07（2026-12-15《日本之家》大修第四批）：回执统一回显本次解析的书锚与
	// 绝对根——saved/archivedPrevious 都是书内相对路径，多书书库下单看回执无法
	// 证明落进哪本书，主会话只能再读磁盘复核。所有成功回执（JSON 对象）注入
	// book/root；非对象原样放行（防御，现工具面全是对象）。
	if err == nil {
		out = wenxueInjectAnchor(out)
	}
	// A2 缓解（2026-12-15 日本之家大修会话报告）：多书书库下读面漏传 book 时按书库根
	// 解析——结果要么空要么错，看似成功最伤人。回执头部强制警告，不许静默。
	// （schema 已把 book 声明进 properties，模型应常传；此警告兜漏网。）
	if err == nil && t.readOnly && multiBookRootNoAnchor() {
		out = "⚠ 未传 book：本次按书库根（" + workRootValue + "）解析，书库根是多书并存——后续 wenxue_* 调用请显式传 book（书目录名或书的绝对路径）。\n" + out
	}
	return out, err
}

// wenxueInjectAnchor 回执注入 book（书锚名；未传 book 时根本身是旧式单书则给
// 目录名，多书书库根给空串——该状态读面另有 ⚠ 头、写面直接拒）与 root（本次
// 解析出的书目录/书库根绝对路径）。
func wenxueInjectAnchor(out string) string {
	trimmed := strings.TrimSpace(out)
	if !strings.HasPrefix(trimmed, "{") {
		return out
	}
	var m map[string]any
	if err := json.Unmarshal([]byte(trimmed), &m); err != nil || m == nil {
		return out
	}
	root := workRoot()
	book := bookOverride
	if book == "" && wenxueRootLooksLikeBook(root) {
		book = filepath.Base(root)
	}
	m["book"] = book
	m["root"] = root
	b, err := json.Marshal(m)
	if err != nil {
		return out
	}
	return string(b)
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

// wenxueBookDirCheck 读面书锚校验（2026-12-27 文学场反馈批 fbmy5frv2k /
// fbmy5frv3z④，显式传 book 的体检/开场快照专用）：
//   - 显式 book 且解析出的目录不存在 → 报错（此前 wenxue_quality_check 对
//     不存在的书名回 ok:true 全 0 组——绿得理直气壮，比报错更伤人）；
//   - 目录存在但不像一本书（wenxueRootLooksLikeBook=false：无 章节/定稿 目录
//     也无 书籍信息.md，如书库根本身/普通目录）→ 报错——书库根没有约定章节
//     目录时章节枚举回退扫根层 md，书库根的 AGENTS.md 会被当成「第 0 章」，
//     体检与开场快照出垃圾还带 ok:true；
//   - 没传 book 不在此收窄（旧式单书根直接可用；多书根漏传 book 的读面 ⚠ 头
//     在 Execute 层已有——workFiles 观测面等裸根用例照旧）。
func wenxueBookDirCheck(root string) error {
	if bookOverride == "" {
		return nil
	}
	info, err := os.Stat(root)
	if err != nil {
		return fmt.Errorf("book 指向的目录不存在: %s（现有书：%s）", root, wenxueBookNames(workRootValue))
	}
	if !info.IsDir() {
		return fmt.Errorf("book 指向的不是目录: %s", root)
	}
	if !wenxueRootLooksLikeBook(root) {
		return fmt.Errorf("%s 不像一本书的目录（缺 章节/定稿 目录与 书籍信息.md）——book 应传书目录名或书的绝对路径，不是书库根本身或普通目录。现有书：%s",
			root, wenxueBookNames(workRootValue))
	}
	return nil
}

// wenxueExtraTools 图文引擎专属工具装配单点（只进 wx boot.Build 的 ExtraTools）。
func WenxueExtraTools() []Tool {
	return []Tool{
		wenxueChapterListTool(),
		wenxueChapterReadTool(),
		wenxueBriefingTool(),
		wenxueChapterBriefTool(),
		wenxueChapterWriteTool(),
		wenxueChapterPatchTool(),
		wenxueCountTool(),
		wenxueCandidateWriteTool(),
		wenxueCandidatePromoteTool(),
		wenxueCharacterListTool(),
		wenxueCharacterReadTool(),
		wenxueCharacterWriteTool(),
		wenxueCharacterPatchTool(),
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

// 回执短口径行（第四批 W-04：《日本之家》大修报告——原 120 字说明每次回执
// 重复是噪音，words 字面还被子代理当汉字数读）。
//   - 门禁/字数目标一律对 hanzi（纯汉字）对线；
//   - nonSpaceChars=Unicode 非空白字符（含标点，不含空格/换行/制表符）——不是
//     汉字数不是词数，勿按汉字数读；三个口径均含章标题行（hanziBody 不含）。
//   - prevHanzi/prevNonSpaceChars=覆写前旧稿的同一对口径（fbmybm33ki-0：多代理
//     对账时两个数字都长得像「字数」，字段级口径标注进 wordUnits，别再靠猜）。
const wenxueWordCountRule = "门禁对 hanzi（纯汉字）对线；nonSpaceChars=含标点的非空白字符（勿当汉字数读）；prevHanzi/prevNonSpaceChars=覆写前旧稿同口径；口径均含章标题行"

// wenxueWordUnits 字段级口径标注（fbmybm33ki-0）：chapter_write 回执带上，跨代
// 理对账不再需要口头约定口径。
func wenxueWordUnits() map[string]string {
	return map[string]string{
		"hanzi":             "新稿纯汉字数（不含标点/空白，含章标题行；门禁对它对线）",
		"nonSpaceChars":     "新稿非空白字符数（含标点，勿当汉字数读）",
		"hanziBody":         "新稿正文纯汉字数（不含标题行）",
		"prevHanzi":         "旧稿纯汉字数（覆写前）",
		"prevNonSpaceChars": "旧稿非空白字符数（覆写前）",
		"delta":             "旧稿→新稿的非空白字符差",
	}
}

// wenxueBodyOnly 正文口径（第三批 #3）：去掉首个标题行后的正文——回执
// hanziBody/nonSpaceCharsBody 与分段统计都按它算；无标题行原样返回。
func wenxueBodyOnly(text string) string {
	body := text
	if strings.HasPrefix(strings.TrimSpace(body), "#") {
		if i := strings.IndexByte(body, '\n'); i >= 0 {
			body = body[i+1:]
		}
	}
	return body
}

// wenxueSplitParas 按空行切段（wenxueParagraphHanzi / wenxueParagraphStats
// 共用切法）：段=空行（仅空白行）分隔的非空行块，返回各段合并文本。
func wenxueSplitParas(content string) []string {
	var paras []string
	var cur []string
	for _, line := range strings.Split(content, "\n") {
		if strings.TrimSpace(line) == "" {
			if len(cur) > 0 {
				paras = append(paras, strings.Join(cur, "\n"))
				cur = nil
			}
			continue
		}
		cur = append(cur, line)
	}
	if len(cur) > 0 {
		paras = append(paras, strings.Join(cur, "\n"))
	}
	return paras
}

// wenxueParagraphHanzi 正文按空行切段的逐段汉字数（fbmybxm4dn-0）：配平/删削
// 时写手要知道砍哪儿，此前回执只有全章总数——子代理只能自己切段手工量，白耗
// 一轮上下文。段=空行分隔的非空行块；预览=该段前 10 字。
func wenxueParagraphHanzi(content string) []map[string]any {
	paras := wenxueSplitParas(content)
	out := make([]map[string]any, 0, len(paras))
	for i, text := range paras {
		preview := wenxueParaPreview(text)
		out = append(out, map[string]any{"seg": i + 1, "hanzi": wenxueCountHanzi(text), "preview": preview})
	}
	return out
}

// wenxueParaPreview 段预览（前 10 rune，超出带省略号）。
func wenxueParaPreview(text string) string {
	preview := text
	if r := []rune(preview); len(r) > 10 {
		preview = string(r[:10]) + "…"
	}
	return preview
}

// wenxueParagraphStats 分段统计回执（W4 fbmycwtqx5-0）：count=段数；top=按段
// hanzi 降序的前 topN 段（并列按段号升序），每段带 nonSpaceChars 与 share
// （该段 hanzi 占正文总 hanzi 比例，4 位小数；正文总 hanzi 为 0 时 share=0）。
// topN 由调用口限 0~50（0=明确不附 Top，只给段数）。
func wenxueParagraphStats(content string, topN int) map[string]any {
	paras := wenxueSplitParas(content)
	type segStat struct {
		seg, hanzi, nsc int
		preview         string
	}
	rows := make([]segStat, 0, len(paras))
	total := 0
	for i, text := range paras {
		h := wenxueCountHanzi(text)
		total += h
		rows = append(rows, segStat{seg: i + 1, hanzi: h, nsc: wenxueCountWords(text), preview: wenxueParaPreview(text)})
	}
	sort.SliceStable(rows, func(i, j int) bool { return rows[i].hanzi > rows[j].hanzi })
	if topN < 0 {
		topN = 0
	}
	if topN < len(rows) {
		rows = rows[:topN]
	}
	top := make([]map[string]any, 0, len(rows))
	for _, r := range rows {
		share := 0.0
		if total > 0 {
			share = math.Round(float64(r.hanzi)/float64(total)*10000) / 10000
		}
		top = append(top, map[string]any{"seg": r.seg, "hanzi": r.hanzi, "nonSpaceChars": r.nsc, "share": share, "preview": r.preview})
	}
	return map[string]any{"count": len(paras), "top": top}
}

// wenxueHanziBoundsCheck 字数门禁配置矛盾闸（2026-12-27 文学场反馈批
// fbmy5frv3z②）：min_hanzi > max_hanzi 的双线自相矛盾——此前两条线各自判定
// （min=5000/max=3000 下任何稿子两头都不过线），工具不报配置错误。矛盾在进
// 正文判定前就拒；chapter_write（含 dry_run）/chapter_patch/wenxue_count 入口
// 各调一次，wenxueHanziGate 内再兜一道（写族正式路径）。
func wenxueHanziBoundsCheck(tool string, minHanzi, maxHanzi int) error {
	if minHanzi > 0 && maxHanzi > 0 && minHanzi > maxHanzi {
		return fmt.Errorf("%s 字数门禁配置矛盾：min_hanzi=%d > max_hanzi=%d（min 不得大于 max）——两条线分别判定任何稿子都过不了；改 min 或 max 使 min≤max", tool, minHanzi, maxHanzi)
	}
	return nil
}

// wenxueHanziGate 字数门禁（2026-11-23 实测反馈「不过线不要当成写完」）：
// minHanzi>0 且 hanzi 不达线时拒写；maxHanzi>0 且 hanzi 超线时拒写（2026-12-15
// 日本之家报告：第2章写到 9139 字超口径上限没人拦）。双线皆硬闸，宁拒不误标完成。
func wenxueHanziGate(tool, content string, minHanzi, maxHanzi int) error {
	if minHanzi <= 0 && maxHanzi <= 0 {
		return nil
	}
	if err := wenxueHanziBoundsCheck(tool, minHanzi, maxHanzi); err != nil {
		return err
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
	// 原子替换（2026-12-19 审计）：归档是覆盖前的唯一快照，不吃半截写入。
	if err := wenxueWriteFileAtomic(target, []byte(old)); err != nil {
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
// Hanzi（fbmyd89szx-0，W1 口径统一）：清单条目与 words 并报纯汉字数——words
// 是含标点的非空白字符，门禁/配额对线从来只认 hanzi，此前清单里看不到。
type wenxueChapterMeta struct {
	Path    string `json:"path"`
	Name    string `json:"name"`
	Number  int    `json:"number"`
	Title   string `json:"title"`
	Words   int    `json:"words"`
	Hanzi   int    `json:"hanzi"`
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
		meta.Hanzi = wenxueCountHanzi(string(b))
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
		return "", nil, fmt.Errorf("非法工作区相对路径 %s: %v", rel, err)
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
		desc: "列出当前小说全部章节（章号/标题/字数/汉字数/修改时间，按序号排序）。写作前用它把握全局进度。",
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
		desc:     "读一章正文：内容+章号/标题/字数+前后章接口（prevTail/nextHead）。回执带 hanzi/nonSpaceChars 基线（门禁按 hanzi 对线）。按 path 或 number 定位。轻读三件：tail_chars 只取本章结尾 N 字（对齐接口）；head_chars 只取开头 N 字；max_chars 截断正文防大 JSON（截读统计恒按全文）。summary_only=true 走核对模式：不回正文，回字数+首尾各 100 字+revision+前后章指针。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"path":{"type":"string","description":"章节文件工作区相对路径（优先）"},"number":{"type":"integer","description":"章号（path 缺省时按号定位）"},"prevTail":{"type":"integer","description":"附上一章结尾字符数；缺省（不传）200，0=明确不附（第四批 R-01：0 不再回落缺省）；负数拒绝"},"nextHead":{"type":"integer","description":"附下一章开头字符数（接口衔接），缺省（不传）0 不附；负数拒绝"},"tail_chars":{"type":"integer","description":"只取本章结尾 N 字（正文截尾，对齐下一章接口用；content 字段替换为结尾片段并带 truncated:true）；0=不截（回全文）；负数拒绝"},"head_chars":{"type":"integer","description":"只取本章开头 N 字（content 字段替换为开头片段并带 truncated:true）；0=不截（回全文）；负数拒绝"},"max_chars":{"type":"integer","description":"正文截断上限字符数（超限截断并带 truncated:true，防整章大 JSON）；0=不截断；负数拒绝"},"summary_only":{"type":"boolean","description":"核对模式：不回正文，回字数口径+首尾各 100 字+revision+前后章指针——落盘核对/对账用，省整章返回体"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Path        string `json:"path"`
				Number      int    `json:"number"`
				PrevTail    *int   `json:"prevTail"`
				NextHead    int    `json:"nextHead"`
				TailChars   int    `json:"tail_chars"`
				HeadChars   int    `json:"head_chars"`
				MaxChars    int    `json:"max_chars"`
				SummaryOnly bool   `json:"summary_only"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			// 2026-12-27 文学场反馈批 findings L13：tail_chars=-1 此前被静默忽略
			//（负数过不了 >0 闸，正文原样返回，调用方以为截了）——轻读三件负数
			// 一律拒绝；0=不截（回全文）。
			if in.TailChars < 0 || in.HeadChars < 0 || in.MaxChars < 0 {
				return "", fmt.Errorf("tail_chars/head_chars/max_chars 负数无效（收到 tail=%d head=%d max=%d）：0=不截（回全文），正数=截取字符数", in.TailChars, in.HeadChars, in.MaxChars)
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
			// 字数基线按全文计（fb-稚龙-1211 fb…2 + 第四批口径修正：截读只截
			// content 展示面，统计若跟着截就与注释承诺的「口径仍按全文」相悖——
			// 门禁换算基线必须稳定）。
			fullWords, fullHanzi := wenxueCountWords(body), wenxueCountHanzi(body)
			// R-02 残项（第五批）：summary_only 核对模式——落盘核对/对账不要整章
			// 返回体（续批四路各白读 4000–10000 字）。prev/next 给指针不给正文。
			if in.SummaryOnly {
				r := []rune(body)
				head, tail := string(r), string(r)
				if len(r) > 100 {
					head, tail = string(r[:100]), string(r[len(r)-100:])
				}
				neighborPtrs := func(off int) map[string]any {
					j := idx + off
					if j < 0 || j >= len(chapters) {
						return nil
					}
					return map[string]any{"number": chapters[j].Number, "title": chapters[j].Title, "path": chapters[j].Path}
				}
				out := map[string]any{"chapter": chapters[idx], "summaryOnly": true,
					"hanzi": fullHanzi, "nonSpaceChars": fullWords,
					"contentChars": utf8.RuneCountInString(body),
					"head":         head, "tail": tail, "revision": wenxueRevision(body),
					"wordCountRule": wenxueWordCountRule}
				if p := neighborPtrs(-1); p != nil {
					out["prev"] = p
				}
				if n := neighborPtrs(1); n != nil {
					out["next"] = n
				}
				return wenxueJSON(out)
			}
			// 轻读三件（第三批 E tail_chars/max_chars + 第五批 head_chars）——截尾/
			// 截头/截断都带 truncated 标记，统计恒按全文。
			truncated := false
			if in.TailChars > 0 {
				r := []rune(body)
				if len(r) > in.TailChars {
					body = string(r[len(r)-in.TailChars:])
					truncated = true
				}
			} else if in.HeadChars > 0 {
				r := []rune(body)
				if len(r) > in.HeadChars {
					body = string(r[:in.HeadChars]) + "…（截断）"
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
				// W-04（第四批）：words 改名 nonSpaceChars——字面不再像汉字数。
				"nonSpaceChars": fullWords, "hanzi": fullHanzi}
			if truncated {
				out["truncated"] = true
			}
			// R-01（第四批）：prevTail 用指针区分「没传」（缺省 200）与「传 0」
			//（明确不附）——原实现 0 被当 falsy 回落 200，想省上下文省不掉。
			// 2026-12-27 反馈批：负数拒绝（此前静默当「不附」）。
			prevTail := 200
			if in.PrevTail != nil {
				if *in.PrevTail < 0 {
					return "", fmt.Errorf("prevTail 负数无效（收到 %d）：0=明确不附，缺省（不传）=200", *in.PrevTail)
				}
				prevTail = *in.PrevTail
			}
			if in.NextHead < 0 {
				return "", fmt.Errorf("nextHead 负数无效（收到 %d）：0=不附（缺省即 0），正数=附下一章开头字符数", in.NextHead)
			}
			if prevTail > 0 && idx > 0 {
				prevBody, _, err := wenxueReadBody(root, chapters[idx-1].Path)
				if err == nil {
					r := []rune(prevBody)
					if len(r) > prevTail {
						r = r[len(r)-prevTail:]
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
		desc:     "写/建一章：全量覆盖或新建。正文传 content 全文，或传 content_path 指向书工作区内草稿文件（含 .gaea/work）——改稿循环免整篇内联重发。overwrite=false 时目标已存在即拒；回执带 hanzi/nonSpaceChars 口径与门禁判定、前后章衔接；min_hanzi/max_hanzi 双向字数硬门禁（不过线拒写）；overwrite=true 覆盖时旧稿自动归档到 .gaea/archives/chapters/（回执 archivedPrevious）；dry_run=true 只验证与计数不落盘（已存在章不吃存在性拦截，带相邻章接口预览）。task_kind：revision=纯文字微调、rewrite=整章重写——两者都把写回 stale 提示降级为 note，账本可区分。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"path":{"type":"string","description":"目标文件工作区相对路径（缺省按 number+title 在约定章节目录生成 序号-标题.md）；number 与 path 章号不一致会被拒绝"},"number":{"type":"integer","description":"章号（用于定位/命名；与 path 同传时必须一致）"},"title":{"type":"string","description":"章节标题（新建命名用）"},"content":{"type":"string","description":"章节正文全文（与 content_path 二选一）"},"content_path":{"type":"string","description":"正文来源文件的书工作区内相对路径（含 .gaea/work 草稿；绝对路径收编为相对）——工具直接读文件写入与计数，改稿循环只传路径免整篇重发；与 content 二选一"},"overwrite":{"type":"boolean","description":"允许覆盖已存在文件，缺省 false；覆盖时旧稿自动归档到 .gaea/archives/chapters/（每书保留最近 10 份）"},"min_hanzi":{"type":"integer","description":"字数硬门禁下限：正文纯汉字数最低线（如本书契约要求 3000 就传 3000）；不过线拒写，缺省不设线；min 不得大于 max（矛盾即拒，含 dry_run）"},"max_hanzi":{"type":"integer","description":"字数硬门禁上限：正文纯汉字数最高线（如本书口径日常章 4200 上限就传 4200）；超线拒写，缺省不设线"},"target_hanzi":{"type":"integer","description":"字数目标（软带不拦）：回执给「距目标差/超 N 字」——硬边界之外的目标口径（如目标 4800–6500 传中值）"},"dry_run":{"type":"boolean","description":"只验证与计数、不落盘：已存在章不吃存在性拦截（带 needOverwrite 提示）；回执带目标路径/existed/门禁判定/双口径字数/逐段字数（paragraphHanzi+paragraphStats 分段 Top）/相邻章接口预览"},"top_paragraphs":{"type":"integer","description":"分段统计 Top 段数（0~50，缺省 10；0=明确不附 Top 只给段数；按段 hanzi 降序）——仅 dry_run 回执的 paragraphStats 生效；负数与超 50 拒绝"},"writeback_off":{"type":"boolean","description":"关掉回执的回写提醒（writeback 段）——子代理只写章/同事件重写时派发侧显式关掉，免 stale 催写噪音"},"task_kind":{"type":"string","enum":["plot","revision","rewrite"],"description":"任务性质（缺省 plot）：revision=纯文字微调；rewrite=整章重写（自动归档不变，回写提示同 revision 降级，账本区分重写与微调）；plot=新剧情（回写提醒全量）"}},"additionalProperties":false}`,
		readOnly: false,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Path          string `json:"path"`
				Number        int    `json:"number"`
				Title         string `json:"title"`
				Content       string `json:"content"`
				ContentPath   string `json:"content_path"`
				Overwrite     bool   `json:"overwrite"`
				MinHanzi      int    `json:"min_hanzi"`
				MaxHanzi      int    `json:"max_hanzi"`
				TargetHanzi   int    `json:"target_hanzi"`
				DryRun        bool   `json:"dry_run"`
				TopParagraphs *int   `json:"top_paragraphs"`
				WritebackOff  bool   `json:"writeback_off"`
				TaskKind      string `json:"task_kind"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			if in.TaskKind != "" && in.TaskKind != "plot" && in.TaskKind != "revision" && in.TaskKind != "rewrite" {
				return "", fmt.Errorf("task_kind 只支持 plot/revision/rewrite，收到 %q", in.TaskKind)
			}
			// fbmy5frv3z②：min/max 配置矛盾即拒——dry_run 也拒（配置错误不该
			// 等到正文判定才被发现）。
			if err := wenxueHanziBoundsCheck("wenxue_chapter_write", in.MinHanzi, in.MaxHanzi); err != nil {
				return "", err
			}
			// W4 fbmycwtqx5-0：分段 Top 段数上限（回执常驻文本成本封顶）。
			topParas := 10
			if in.TopParagraphs != nil {
				if *in.TopParagraphs < 0 || *in.TopParagraphs > 50 {
					return "", fmt.Errorf("top_paragraphs 取值 0~50（0=明确不附 Top 只给段数），收到 %d", *in.TopParagraphs)
				}
				topParas = *in.TopParagraphs
			}
			// content_path（第四批 W-02：《日本之家》大修报告——干跑/正式/改后
			// 重干跑每趟整篇内联 14–23KB 白烧 token，且「干跑一份、落盘另一份」
			// 的漂移没有机器约束。书工作区内文件直读（含 .gaea/work 草稿），改稿
			// 循环只传路径；与 content 二选一。
			if cp := strings.TrimSpace(in.ContentPath); cp != "" {
				if strings.TrimSpace(in.Content) != "" {
					return "", fmt.Errorf("content 与 content_path 二选一，不要同时传")
				}
				r0 := workRoot()
				rel0 := filepath.ToSlash(cp)
				if filepath.IsAbs(rel0) {
					if rr, rerr := filepath.Rel(r0, filepath.Clean(rel0)); rerr == nil && rr != ".." && !strings.HasPrefix(rr, ".."+string(filepath.Separator)) {
						rel0 = filepath.ToSlash(rr)
					} else {
						return "", fmt.Errorf("content_path 仅接受书工作区内路径（含 .gaea/work 草稿），收到工作区外路径: %s", cp)
					}
				}
				abs0, rerr := wxResolve(r0, rel0)
				if rerr != nil {
					return "", fmt.Errorf("content_path 仅接受书工作区内路径（含 .gaea/work 草稿），无法解析入参: %s", cp)
				}
				// W2 一致性补口（fbmyd89t0e-0 批）：content_path 源读取此前走裸
				// os.ReadFile，不过 .gaea/sessions/ 会话件围栏（读族入口
				// sessionFenceHit 有、这条路径漏）——会话事件流既不该当稿源，
				// 也不该被整篇读进上下文。
				if sessionFenceHit(abs0) {
					return "", sessionFenceErr("wenxue_chapter_write content_path 源读取", abs0)
				}
				b0, rderr := os.ReadFile(abs0)
				if rderr != nil {
					return "", fmt.Errorf("content_path 读不到文件: %s（先把草稿写到盘上再调用，或改传 content 全文）", cp)
				}
				if strings.TrimSpace(string(b0)) == "" {
					return "", fmt.Errorf("content_path 指向的文件为空: %s", cp)
				}
				in.Content = string(b0)
			}
			if strings.TrimSpace(in.Content) == "" {
				return "", fmt.Errorf("正文为空：传 content 全文，或传 content_path 指向书工作区内的草稿文件（含 .gaea/work）")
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
			bodyOnly := wenxueBodyOnly(in.Content)
			root := workRoot()
			pathGiven := strings.TrimSpace(in.Path) != ""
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
			// path/number 一致性（第四批 W-06：《日本之家》ch9 干跑 number=14、
			// path=009-… 工具静默按 path 执行——回执照常「达标」，正式落盘时
			// 归档/邻章接口是否错位全看实现。写闸前咬住，干跑同样拒绝）。
			if in.Number > 0 && pathGiven {
				stem := strings.TrimSuffix(filepath.Base(rel), filepath.Ext(filepath.Base(rel)))
				if n, _, _ := wenxueStemNumber(stem); n > 0 && n != in.Number {
					return "", fmt.Errorf("number=%d 与 path 指向的章号 %d 不一致（path=%s）——两者必须同章，请改正后重试（干跑同样拒绝）", in.Number, n, rel)
				}
			}
			abs, err := wxResolve(root, rel)
			if err != nil {
				return "", fmt.Errorf("仅接受工作区相对路径（如 章节/xxx.md），无法解析入参 %s: %v", rel, err)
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
			// 字数硬门禁（写盘前判，不过线不落盘不标完成）。干跑不吃硬拒
			//（第六批 W-08：超/欠门禁的干跑此前走 -32603 异常，调用方只能从
			// 报错字符串抠汉字数）——门禁状态进干跑回执（hanziGate 未达标 +
			// gateFail=true），正式写照旧硬拒。
			if !in.DryRun {
				if err := wenxueHanziGate("wenxue_chapter_write", in.Content, in.MinHanzi, in.MaxHanzi); err != nil {
					return "", err
				}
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
					// W-04（第四批）：words→nonSpaceChars，字面不再像汉字数。
					"nonSpaceChars": wenxueCountWords(in.Content), "hanzi": hz,
					"nonSpaceCharsBody": wenxueCountWords(bodyOnly), "hanziBody": wenxueCountHanzi(bodyOnly),
					"contentChars": utf8.RuneCountInString(in.Content), "bytes": len(in.Content),
					"wordCountRule": wenxueWordCountRule,
					// W4 fbmycwtqx5-0：dry_run 补与正式回执同款的逐段字数 + 同款
					// 分段 Top（配平/删削落盘前就定位砍哪儿，不必先写再补）。
					"paragraphHanzi": wenxueParagraphHanzi(bodyOnly),
					"paragraphStats": wenxueParagraphStats(bodyOnly, topParas),
				}
				if existed && !in.Overwrite {
					out["needOverwrite"] = "目标已存在：正式落盘需传 overwrite=true（旧稿自动归档）"
				}
				if g, ti, gateOk := wenxueHanziGateText(hz, in.MinHanzi, in.MaxHanzi, in.TargetHanzi, false); g != "" {
					out["hanziGate"] = g
					if ti != nil {
						out["hanziTarget"] = ti
					}
					if !gateOk {
						out["gateFail"] = true // W-08：干跑门禁未过走回执不走异常
					}
				}
				// R-03（第四批）：干跑附相邻章接口预览（各 100 字）——想看接口
				// 不必再另调 chapter_read 整章（ch7 为此白读过近万字）。
				targetNum := in.Number
				if targetNum <= 0 {
					stem := strings.TrimSuffix(filepath.Base(rel), filepath.Ext(filepath.Base(rel)))
					targetNum, _, _ = wenxueStemNumber(stem)
				}
				if targetNum > 0 {
					chapters := wenxueListChapters(root)
					prev, next := wenxueNeighborByNumber(chapters, targetNum)
					if prev != nil {
						if pb, _, perr := wenxueReadBody(root, prev.Path); perr == nil {
							r := []rune(pb)
							if len(r) > 100 {
								r = r[len(r)-100:]
							}
							out["prevTail"] = map[string]any{"chapter": prev.Number, "title": prev.Title, "text": string(r)}
						}
					}
					if next != nil {
						if nb, _, nerr := wenxueReadBody(root, next.Path); nerr == nil {
							r := []rune(nb)
							if len(r) > 100 {
								r = r[:100]
							}
							out["nextHead"] = map[string]any{"chapter": next.Number, "title": next.Title, "text": string(r)}
						}
					}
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
			prevWords, prevHanzi := 0, 0
			if b, err := os.ReadFile(abs); err == nil {
				prevWords = wenxueCountWords(string(b))
				prevHanzi = wenxueCountHanzi(string(b))
			}
			// 原子替换（2026-12-19 审计）：正文落盘先写临时件再改名（同
			// wenxue_chapter_images 回写），半截写入不留残章。
			if err := wenxueWriteFileAtomic(abs, []byte(in.Content)); err != nil {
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
				TaskKind:  in.TaskKind,
				Writeback: wb,
			})
			hz := wenxueCountHanzi(in.Content)
			out := map[string]any{
				"saved": meta, "hanzi": hz,
				// W-04（第四批）：顶层 words→nonSpaceChars（saved 清单条目的 words
				// 口径不动——清单/漏斗/账本同构）；prevWords 旁补 prevHanzi，
				// 不同口径不再只能硬猜着比。
				"nonSpaceChars": meta.Words, "hanziBody": wenxueCountHanzi(bodyOnly),
				"prevNonSpaceChars": prevWords, "prevHanzi": prevHanzi,
				"delta": meta.Words - prevWords, "prev": prev, "next": next,
				"revision":     wenxueRevision(in.Content),
				"contentChars": utf8.RuneCountInString(in.Content), "wordCountRule": wenxueWordCountRule,
				"bytes": len(in.Content), // fb-稚龙-1211 #18：磁盘验收口径（mtime 在 saved）
				// 正文口径双值（第三批 #3）：不含标题行，外部脚本对账用。
				"nonSpaceCharsBody": wenxueCountWords(bodyOnly),
				// W-07（第四批）：落盘绝对路径（saved.path 是书内相对路径，多书
				// 书库下单看回执无法证明落进哪本书；root 已由 Execute 统一注入）。
				"absPath": abs,
				// 字段级口径标注（fbmybm33ki-0）+ 逐段汉字数（fbmybxm4dn-0）：
				// 配平/删削写手直接看段号砍字，不再自己切段手工量。
				"wordUnits":      wenxueWordUnits(),
				"paragraphHanzi": wenxueParagraphHanzi(bodyOnly),
			}
			if in.TaskKind != "" {
				out["taskKind"] = in.TaskKind // T-01（第四批）：回显任务性质
			}
			if titleInjected {
				out["titleInjected"] = true
			}
			if archived != "" {
				// 覆盖自动归档（2026-12-15 日本之家报告：直写覆盖丢旧稿）。
				out["archivedPrevious"] = archived
				out["archivedPreviousAbs"] = filepath.Join(root, filepath.FromSlash(archived))
			}
			// 门禁判定显式声明（fb-稚龙-1211 fb…2）：达标侧此前无声，子代理只
			// 能从不报错反推「过了」；不达标侧本来就有 error 文案。
			if g, ti, gateOk := wenxueHanziGateText(hz, in.MinHanzi, in.MaxHanzi, in.TargetHanzi, true); g != "" {
				out["hanziGate"] = g
				if ti != nil {
					out["hanziTarget"] = ti
				}
				if !gateOk {
					out["gateFail"] = true
					// 超限删削指路（fbmybxm4dn-0）：点名最长的三段，写手直接知道
					// 砍哪儿，不用再倒推配额。
					type segLen struct {
						seg   int
						hanzi int
					}
					top := make([]segLen, 0, 3)
					if paras, ok := out["paragraphHanzi"].([]map[string]any); ok {
						for _, p := range paras {
							h, _ := p["hanzi"].(int)
							s, _ := p["seg"].(int)
							top = append(top, segLen{s, h})
						}
					}
					sort.Slice(top, func(a, b int) bool { return top[a].hanzi > top[b].hanzi })
					if len(top) > 3 {
						top = top[:3]
					}
					parts := make([]string, 0, len(top))
					for _, t := range top {
						parts = append(parts, fmt.Sprintf("段%d（%d 汉字）", t.seg, t.hanzi))
					}
					out["trimHint"] = "超限删削参考——最长段：" + strings.Join(parts, "、") + "（逐段明细见 paragraphHanzi）"
				}
			}
			if v := wb.receiptView(); v != nil {
				// 回执降噪（fb-稚龙-1211 fb…6）：纯文字修订任务（task_kind=
				// revision/rewrite，T-01 后两者同降级）不新增剧情不演进角色状态，
				// 逐章 stale 提示是回执噪音（《稚龙》100 章每条都有，子代理被迫
				// 逐条声明「未碰角色/」）。降级为 note；账本事件行仍带全量
				// writeback 快照（观测面不动）。若确有状态变化，改传 task_kind=plot
				// 或显式补回写。
				if in.TaskKind == "revision" || in.TaskKind == "rewrite" {
					delete(v, "hint")
					v["note"] = "task_kind=" + in.TaskKind + "：回写 stale 提示已降级——如确有状态变化请改传 task_kind=plot 或显式补回写"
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

// wenxueHanziGateText 门禁判定行（第四批 W-03 批后归并：chapter_write 干跑/
// 正式、chapter_patch 与 wenxue_count 同构复用）。formal=正式写回执（目标带
// 子句带取舍指引后缀）。第三返回值=硬门禁（min/max）是否全过——W-08（第六批）
// ：判定写实，未达标带差/超量；干跑不吃硬拒异常（-32603），门禁状态进回执
// （gateFail=true），正式写照旧硬拒。无任何门禁线时返回空串（回执不设字段）。
func wenxueHanziGateText(hz, minH, maxH, target int, formal bool) (string, map[string]any, bool) {
	if minH <= 0 && maxH <= 0 && target <= 0 {
		return "", nil, true
	}
	g := fmt.Sprintf("hanzi=%d", hz)
	ok := true
	if minH > 0 {
		if hz < minH {
			g += fmt.Sprintf(" ≥ 下限%d 未达标（差 %d）", minH, minH-hz)
			ok = false
		} else {
			g += fmt.Sprintf(" ≥ 下限%d 达标", minH)
		}
	}
	if maxH > 0 {
		if hz > maxH {
			g += fmt.Sprintf(" ≤ 上限%d 未达标（超 %d）", maxH, hz-maxH)
			ok = false
		} else {
			g += fmt.Sprintf(" ≤ 上限%d 达标", maxH)
		}
	}
	var ti map[string]any
	if target > 0 {
		delta := hz - target
		if delta >= 0 {
			g += fmt.Sprintf("；距目标 %d：超 %d", target, delta)
			if formal {
				g += "（软带不拦，按口径取舍）"
			}
		} else {
			g += fmt.Sprintf("；距目标 %d：差 %d", target, -delta)
			if formal {
				g += "（软带不拦，建议扩写）"
			}
		}
		ti = map[string]any{"target": target, "delta": delta}
	}
	return g + "（口径：纯汉字）", ti, ok
}

// wenxueNeighborByNumber 按章号找相邻章（不含自身章号——覆盖重写 N 时 N 自己
// 也在清单里，接口预览要的是 N-1/N+1）。prev=章号最大的小者，next=章号最小
// 的大者；清单乱序时按号比不按下标。
func wenxueNeighborByNumber(chapters []wenxueChapterMeta, num int) (prev, next *wenxueChapterMeta) {
	for i := range chapters {
		c := &chapters[i]
		if c.Number <= 0 || c.Number == num {
			continue
		}
		if c.Number < num && (prev == nil || c.Number > prev.Number) {
			prev = c
		}
		if c.Number > num && (next == nil || c.Number < next.Number) {
			next = c
		}
	}
	return prev, next
}

// wenxueWorkFilesTop .gaea/work 最近修改 md/txt Top N（B1 断点恢复；briefing 与
// chapter_brief 共用）。路径为书工作区相对。
func wenxueWorkFilesTop(root string, n int) []map[string]any {
	type wf struct {
		Path  string
		MTime int64
	}
	var all []wf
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
		all = append(all, wf{Path: filepath.ToSlash(rel), MTime: info.ModTime().Unix()})
		return nil
	})
	sort.Slice(all, func(i, j int) bool { return all[i].MTime > all[j].MTime })
	if n > 0 && len(all) > n {
		all = all[:n]
	}
	out := make([]map[string]any, 0, len(all))
	for _, w := range all {
		out = append(out, map[string]any{"path": w.Path, "mtime": w.MTime})
	}
	return out
}

// wenxueBookInfoInjection 书籍信息注入面（第五批 E3）：《日本之家》大修报告——
// 分级/契约口径静默丢失是最危险的失败态。V5 注入通道=briefing 开场必调，回执
// 恒带书籍信息关键口径行（成人等级/契约/豁免），丢不了；书根 AGENTS.md 存在
// 时核对是否引用 书籍信息.md（报告原文的断链形态，缺引用给 warn）。
func wenxueBookInfoInjection(root string) map[string]any {
	out := map[string]any{"infoPresent": false}
	infoBody, _, err := wenxueReadBody(root, "书籍信息.md")
	if err != nil {
		out["warn"] = "书籍信息.md 缺失——分级/契约口径无处落，建书骨架或手工补齐"
		return out
	}
	out["infoPresent"] = true
	keyWords := []string{"成人等级", "恒守线", "契约", "复写豁免", "对白不加引号", "无引号对话", "对白不用引号"}
	var keyLines []string
	for _, ln := range strings.Split(infoBody, "\n") {
		t := strings.TrimSpace(ln)
		if t == "" {
			continue
		}
		for _, kw := range keyWords {
			if strings.Contains(t, kw) {
				keyLines = append(keyLines, t)
				break
			}
		}
		if len(keyLines) >= 6 {
			break
		}
	}
	if len(keyLines) > 0 {
		out["keyLines"] = keyLines
	}
	if ag, _, aerr := wenxueReadBody(root, "AGENTS.md"); aerr == nil && ag != "" {
		ref := strings.Contains(ag, "书籍信息")
		out["agentsReferencesInfo"] = ref
		if !ref {
			out["warn"] = "书根 AGENTS.md 未引用 书籍信息.md（分级口径断链风险）——在 AGENTS.md 补一行「必读书籍信息.md」"
		}
	}
	return out
}

// wenxueOutlineLine 大纲行扫描（第五批 B3）：写一章要「目录大纲该行」，但大纲
// 文件各书各异——按命名约定做一次有界尽力扫（书根+设定/+work 下 大纲/目录
// 命名的 md/txt，至多 12 个文件），命中「第N章」行即返回。未命中不报错（返回
// nil，回执缺该字段=没扫到，模型按需自读）。
func wenxueOutlineLine(root string, num int) map[string]any {
	if num <= 0 {
		return nil
	}
	var candidates []string
	addCandidate := func(rel string) {
		for _, c := range candidates {
			if c == rel {
				return
			}
		}
		candidates = append(candidates, rel)
	}
	roots := []string{"", "设定/", ".gaea/work/"}
	for _, base := range roots {
		abs := filepath.Join(root, filepath.FromSlash(base))
		ents, err := os.ReadDir(abs)
		if err != nil {
			continue
		}
		for _, e := range ents {
			if e.IsDir() {
				continue
			}
			name := e.Name()
			ext := strings.ToLower(filepath.Ext(name))
			if ext != ".md" && ext != ".markdown" && ext != ".txt" {
				continue
			}
			stem := strings.TrimSuffix(name, filepath.Ext(name))
			if strings.Contains(stem, "大纲") || strings.Contains(stem, "目录") {
				addCandidate(base + name)
			}
		}
	}
	if len(candidates) > 12 {
		candidates = candidates[:12]
	}
	needle := fmt.Sprintf("第%d章", num)
	for _, rel := range candidates {
		body, _, err := wenxueReadBody(root, rel)
		if err != nil {
			continue
		}
		for _, ln := range strings.Split(body, "\n") {
			if strings.Contains(ln, needle) {
				return map[string]any{"file": rel, "line": strings.TrimSpace(ln)}
			}
		}
	}
	return nil
}

// ── wenxue_count 只读字数预检（第四批 W-02/X-02）───────────────
// 《日本之家》大修四路全把 cua_run_code 当文本计数器用（语义错位），且落盘
// 前快查字数要整篇走 chapter_write 干跑。本工具传 content 或 path（书工作区
// 内文件，含 .gaea/work 草稿）即回口径与门禁线，零落盘零副作用。
func wenxueCountTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_count",
		desc:     "只读字数与门禁预检：传 content 全文或 path（书工作区内文件，含 .gaea/work 草稿），回 hanzi/hanziBody/nonSpaceChars/contentChars 与 min/max/target 门禁线判定，并带 paragraphStats 分段统计（正文按空行切段：段数 + 最长段 Top，配平/删削定位用）。落盘前快查不必走 chapter_write 干跑；本地计数也不必再借桌面自动化的 run_code（X-02）。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"content":{"type":"string","description":"待统计的正文全文（与 path 二选一）"},"path":{"type":"string","description":"待统计文件的书工作区内相对路径（含 .gaea/work 草稿；绝对路径收编为相对）——与 content 二选一"},"min_hanzi":{"type":"integer","description":"模拟硬门禁下限（纯汉字），回执给达标判定；min 不得大于 max（矛盾即拒）"},"max_hanzi":{"type":"integer","description":"模拟硬门禁上限（纯汉字），回执给达标判定"},"target_hanzi":{"type":"integer","description":"模拟目标带（软带不拦），回执给距目标差/超 N 字"},"top_paragraphs":{"type":"integer","description":"分段统计 Top 段数（0~50，缺省 10；0=明确不附 Top 只给段数；按段 hanzi 降序）；负数与超 50 拒绝"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Content       string `json:"content"`
				Path          string `json:"path"`
				MinHanzi      int    `json:"min_hanzi"`
				MaxHanzi      int    `json:"max_hanzi"`
				TargetHanzi   int    `json:"target_hanzi"`
				TopParagraphs *int   `json:"top_paragraphs"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			// fbmy5frv3z②：min/max 配置矛盾即拒（同 chapter_write）。
			if err := wenxueHanziBoundsCheck("wenxue_count", in.MinHanzi, in.MaxHanzi); err != nil {
				return "", err
			}
			// W4 fbmycwtqx5-0：分段 Top 段数上限（0=明确不附 Top；回执封顶 50 段）。
			topParas := 10
			if in.TopParagraphs != nil {
				if *in.TopParagraphs < 0 || *in.TopParagraphs > 50 {
					return "", fmt.Errorf("top_paragraphs 取值 0~50（0=明确不附 Top 只给段数），收到 %d", *in.TopParagraphs)
				}
				topParas = *in.TopParagraphs
			}
			root := workRoot()
			out := map[string]any{"wordCountRule": wenxueWordCountRule}
			text := in.Content
			if p := strings.TrimSpace(in.Path); p != "" {
				if strings.TrimSpace(text) != "" {
					return "", fmt.Errorf("content 与 path 二选一，不要同时传")
				}
				rel := filepath.ToSlash(p)
				if filepath.IsAbs(rel) {
					if rr, rerr := filepath.Rel(root, filepath.Clean(rel)); rerr == nil && rr != ".." && !strings.HasPrefix(rr, ".."+string(filepath.Separator)) {
						rel = filepath.ToSlash(rr)
					} else {
						return "", fmt.Errorf("path 仅接受书工作区内路径（含 .gaea/work 草稿），收到工作区外路径: %s", p)
					}
				}
				abs, rerr := wxResolve(root, rel)
				if rerr != nil {
					return "", fmt.Errorf("path 仅接受书工作区内路径（含 .gaea/work 草稿），无法解析入参: %s", p)
				}
				// 会话件围栏（编排会话审查补口，与 chapter/character 的 content_path
				// 同款）：.gaea/sessions/ 下的引擎事件流不当统计源读进上下文。
				if sessionFenceHit(abs) {
					return "", sessionFenceErr("wenxue_count 读取", abs)
				}
				b, rderr := os.ReadFile(abs)
				if rderr != nil {
					return "", fmt.Errorf("读不到文件: %s（先落盘再统计，或改传 content）", p)
				}
				text = string(b)
				out["path"] = rel
			}
			if strings.TrimSpace(text) == "" {
				return "", fmt.Errorf("待统计文本为空：传 content 全文或 path 文件路径")
			}
			bodyOnly := wenxueBodyOnly(text)
			hz := wenxueCountHanzi(text)
			out["hanzi"] = hz
			out["hanziBody"] = wenxueCountHanzi(bodyOnly)
			out["nonSpaceChars"] = wenxueCountWords(text)
			out["nonSpaceCharsBody"] = wenxueCountWords(bodyOnly)
			out["contentChars"] = utf8.RuneCountInString(text)
			out["bytes"] = len(text)
			// W4 fbmycwtqx5-0：分段统计（正文按空行切段；此前逐段能力只在
			// chapter_write/chapter_patch 回执，落盘前快查看不到）。
			out["paragraphStats"] = wenxueParagraphStats(bodyOnly, topParas)
			if g, ti, gateOk := wenxueHanziGateText(hz, in.MinHanzi, in.MaxHanzi, in.TargetHanzi, false); g != "" {
				out["hanziGate"] = g
				if ti != nil {
					out["hanziTarget"] = ti
				}
				if !gateOk {
					out["gateFail"] = true // W-08：只读预检如实报未达标（原恒写「达标」是真 bug）
				}
			}
			return wenxueJSON(out)
		},
	}
}

// ── wenxue_chapter_patch 增量修订（第五批 D-patch）──────────────
// 《日本之家》多代理报告 D（欠账）：小改也要整章重传；apply_patch（基座会话
// 工具）长段须整行匹配、报错行号是补丁内序号。本工具=章节域自己的增量接口：
// expectedRevision 防锚错/防并发，old/new 片段级替换（不必整行），dry_run 预演，
// 回执回传逐条 diff。不归档（增量修订非覆盖重写，revision 守卫护住基线）。
func wenxueChapterPatchTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_chapter_patch",
		desc:     "章节增量修订：expectedRevision（当前正文 sha256，从 chapter_read/summary_only 或上次写回执 revision 取）守卫基线，edits 按 old/new 片段替换（不必整行；old 须唯一命中，多处命中传 replace_all=true，零命中如实拒绝）。dry_run=true 只出 diff 预演不落盘。回执带逐条 diff/新 revision/字数口径/门禁复检。小改免整章重传；改前先 summary_only 拿 revision。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"path":{"type":"string","description":"目标章节工作区相对路径（优先）"},"number":{"type":"integer","description":"章号（path 缺省时按号定位）"},"expectedRevision":{"type":"string","description":"必填：当前正文 sha256（chapter_read summary_only 回执 revision 字段，或上次写回执 revision）；与磁盘不符拒绝——防基于旧稿打补丁"},"edits":{"type":"array","items":{"type":"object","properties":{"old":{"type":"string","description":"待替换片段（原文字面子串，须唯一命中；含换行按字面）"},"new":{"type":"string","description":"替换为（可为空串=删除）"},"replace_all":{"type":"boolean","description":"old 多处命中时全部替换（缺省 false=仅唯一命中才动手）"}},"required":["old","new"]},"description":"修订清单（1~20 条，按序应用）"},"dry_run":{"type":"boolean","description":"只预演：出逐条 diff 与改后字数，不落盘不记账"},"min_hanzi":{"type":"integer","description":"改后字数硬门禁下限（可选复检）；min 不得大于 max（矛盾即拒，含 dry_run）"},"max_hanzi":{"type":"integer","description":"改后字数硬门禁上限（可选复检）"},"target_hanzi":{"type":"integer","description":"改后目标带（软带不拦，回执给差/超）"},"task_kind":{"type":"string","enum":["plot","revision","rewrite"],"description":"任务性质（缺省 revision——增量修订天然是修订；回写 stale 提示降级）"}},"required":["expectedRevision","edits"],"additionalProperties":false}`,
		readOnly: false,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Path             string `json:"path"`
				Number           int    `json:"number"`
				ExpectedRevision string `json:"expectedRevision"`
				Edits            []struct {
					Old        string `json:"old"`
					New        string `json:"new"`
					ReplaceAll bool   `json:"replace_all"`
				} `json:"edits"`
				DryRun      bool   `json:"dry_run"`
				MinHanzi    int    `json:"min_hanzi"`
				MaxHanzi    int    `json:"max_hanzi"`
				TargetHanzi int    `json:"target_hanzi"`
				TaskKind    string `json:"task_kind"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			if in.TaskKind == "" {
				in.TaskKind = "revision"
			}
			if len(in.Edits) == 0 || len(in.Edits) > 20 {
				return "", fmt.Errorf("edits 需 1~20 条，收到 %d", len(in.Edits))
			}
			// fbmy5frv3z②：min/max 配置矛盾即拒（同 chapter_write）。
			if err := wenxueHanziBoundsCheck("wenxue_chapter_patch", in.MinHanzi, in.MaxHanzi); err != nil {
				return "", err
			}
			root := workRoot()
			meta, body, err := wenxueLocateChapter(root, in.Path, in.Number)
			if err != nil {
				return "", err
			}
			if strings.TrimSpace(in.ExpectedRevision) == "" {
				return "", fmt.Errorf("expectedRevision 必填（防基于旧稿打补丁）——先 wenxue_chapter_read summary_only=true 取 revision")
			}
			curRev := wenxueRevision(body)
			if curRev != strings.TrimSpace(in.ExpectedRevision) {
				// W6 fbmydb3900-0：revision 是 64 位 sha256，报错截 12 位没法核对
				// 是不是拿错了稿——磁盘值与传入值都回显完整 64 位（仅此一处调用
				// 点改，其余 wenxueClip 调用点不动）。
				return "", fmt.Errorf("expectedRevision 与磁盘不符（磁盘 %s，传入 %s）——正文已被改过，先重新读取再打补丁", curRev, strings.TrimSpace(in.ExpectedRevision))
			}
			abs, aerr := wxResolve(root, meta.Path)
			if aerr != nil {
				return "", aerr
			}
			if ferr := wenxueWriteFence("wenxue_chapter_patch", abs); ferr != nil {
				return "", ferr
			}
			if wenxueIsUnderFinalDir(root, meta.Path) {
				return "", fmt.Errorf("定稿目录请走 wenxue_final_write/final_sync——章节补丁不碰定稿域")
			}
			if wenxueIsUnderCandidateDir(root, meta.Path) {
				return "", fmt.Errorf("候选稿域请用 wenxue_candidate_write——章节补丁不碰候选域")
			}
			// 逐条应用（渐进打在 working 上，任一条未命中即整批拒绝——原子语义
			// 与基座 apply_patch 一致，无副作用）。
			working := body
			type diffRow struct {
				Old  string `json:"old"`
				New  string `json:"new"`
				Hits int    `json:"hits"`
			}
			diffs := make([]diffRow, 0, len(in.Edits))
			for i, e := range in.Edits {
				if strings.TrimSpace(e.Old) == "" {
					return "", fmt.Errorf("edits[%d].old 为空", i)
				}
				hits := strings.Count(working, e.Old)
				if hits == 0 {
					return "", fmt.Errorf("edits[%d].old 未命中（正文可能已被改过——重读 revision 后重试）：%s", i, wenxueClip(e.Old, 60))
				}
				if hits > 1 && !e.ReplaceAll {
					return "", fmt.Errorf("edits[%d].old 命中 %d 处（须唯一，或传 replace_all=true）：%s", i, hits, wenxueClip(e.Old, 60))
				}
				if e.ReplaceAll {
					working = strings.ReplaceAll(working, e.Old, e.New)
				} else {
					working = strings.Replace(working, e.Old, e.New, 1)
				}
				diffs = append(diffs, diffRow{Old: wenxueClip(e.Old, 120), New: wenxueClip(e.New, 120), Hits: hits})
			}
			// 门禁复检（改后口径，可选）。干跑不吃硬拒（第六批 W-08，同
			// chapter_write）——状态进回执 gateFail，正式补丁照旧拒。
			hz := wenxueCountHanzi(working)
			if !in.DryRun && (in.MinHanzi > 0 || in.MaxHanzi > 0) {
				if err := wenxueHanziGate("wenxue_chapter_patch", working, in.MinHanzi, in.MaxHanzi); err != nil {
					return "", err
				}
			}
			out := map[string]any{
				"dryRun": in.DryRun, "target": meta.Path, "editsApplied": len(diffs),
				"diff":         diffs,
				"revisionPrev": curRev, "revision": wenxueRevision(working),
				"hanzi": hz, "hanziBody": wenxueCountHanzi(working),
				"nonSpaceChars": wenxueCountWords(working),
				"contentChars":  utf8.RuneCountInString(working),
				"taskKind":      in.TaskKind,
				"wordCountRule": wenxueWordCountRule,
				// 字段级口径标注（fbmybm33ki-0）+ 逐段汉字数（fbmybxm4dn-0）——
				// 与 chapter_write 回执同构，补丁改后稿同样能定位砍哪儿。
				"wordUnits":      wenxueWordUnits(),
				"paragraphHanzi": wenxueParagraphHanzi(working),
			}
			if g, ti, gateOk := wenxueHanziGateText(hz, in.MinHanzi, in.MaxHanzi, in.TargetHanzi, true); g != "" {
				out["hanziGate"] = g
				if ti != nil {
					out["hanziTarget"] = ti
				}
				if !gateOk {
					out["gateFail"] = true
					// 超限删削指路（fbmybxm4dn-0，与 chapter_write 同构）：点名
					// 最长的三段。
					type segLen struct {
						seg   int
						hanzi int
					}
					top := make([]segLen, 0, 3)
					if paras, ok := out["paragraphHanzi"].([]map[string]any); ok {
						for _, p := range paras {
							h, _ := p["hanzi"].(int)
							s, _ := p["seg"].(int)
							top = append(top, segLen{s, h})
						}
					}
					sort.Slice(top, func(a, b int) bool { return top[a].hanzi > top[b].hanzi })
					if len(top) > 3 {
						top = top[:3]
					}
					parts := make([]string, 0, len(top))
					for _, t := range top {
						parts = append(parts, fmt.Sprintf("段%d（%d 汉字）", t.seg, t.hanzi))
					}
					out["trimHint"] = "超限删削参考——最长段：" + strings.Join(parts, "、") + "（逐段明细见 paragraphHanzi）"
				}
			}
			if in.DryRun {
				b, _ := json.Marshal(out)
				return string(b), nil
			}
			if werr := wenxueWriteFileAtomic(abs, []byte(working)); werr != nil {
				return "", werr
			}
			saved, _ := wenxueParseChapterFile(root, meta.Path)
			wenxueFunnelAppend(root, wenxueFunnelEvent{
				Type: "body_write", Entry: "chapter_patch", Kind: "patch",
				Chapter: meta.Number, Path: meta.Path, Words: saved.Words,
				Delta: saved.Words - wenxueCountWords(body), Revision: out["revision"].(string),
				TaskKind: in.TaskKind,
			})
			out["patched"] = true
			out["saved"] = saved
			out["absPath"] = abs
			// 前章回写观测（与 chapter_write 同构——补丁也可能动到状态相关句）
			chapters := wenxueListChapters(root)
			var prevMeta wenxueChapterMeta
			for i, c := range chapters {
				if c.Path == meta.Path && i > 0 {
					prevMeta = chapters[i-1]
					break
				}
			}
			if wb := wenxueWritebackReceipt(root, prevMeta); wb != nil {
				v := wb.receiptView()
				if in.TaskKind == "revision" || in.TaskKind == "rewrite" {
					delete(v, "hint")
					v["note"] = "task_kind=" + in.TaskKind + "：回写 stale 提示已降级——如确有状态变化请改传 task_kind=plot 或显式补回写"
				}
				out["writeback"] = v
			}
			b, _ := json.Marshal(out)
			return string(b), nil
		},
	}
}

// wenxueClip 长片段截断（diff 回传用，rune 安全）。
func wenxueClip(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n]) + "…"
}

// ── wenxue_chapter_brief 单章上下文一次拼装（第五批 B3）─────────
// 《日本之家》报告 B3：写一章凑上下文要 5~7 次零散读取（三章 18 次）。本工具
// 一次给齐：章元数据+字数基线+前后章接口+时间线该章行+出场角色卡摘要+大纲行
// （命名约定尽力扫）+work 工艺文件 Top5。
func wenxueChapterBriefTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_chapter_brief",
		desc:     "单章写作上下文一次拼装（批量生产开场用）：章元数据+字数基线+prevTail/nextHead 接口+时间线该章行+本章出场角色卡（名字命中正文的卡，带当前状态摘要）+大纲行（按 大纲/目录 命名约定尽力扫）+.gaea/work 工艺文件 Top5。替代逐件零散读取；细读仍按需（角色全卡 wenxue_character_read）。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"number":{"type":"integer","description":"章号（path 缺省时必传）"},"path":{"type":"string","description":"章节相对路径（优先）"},"prevTail":{"type":"integer","description":"附上一章结尾字符数，缺省（不传）200；0=不附；负数拒绝"},"nextHead":{"type":"integer","description":"附下一章开头字符数，缺省（不传）100；0=不附；负数拒绝"},"statusMax":{"type":"integer","description":"单卡「当前状态」摘要字符上限（缺省 160）"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Number    int    `json:"number"`
				Path      string `json:"path"`
				PrevTail  *int   `json:"prevTail"`
				NextHead  *int   `json:"nextHead"`
				StatusMax int    `json:"statusMax"`
			}
			_ = json.Unmarshal(args, &in)
			prevTail := 200
			if in.PrevTail != nil {
				if *in.PrevTail < 0 {
					return "", fmt.Errorf("prevTail 负数无效（收到 %d）：0=明确不附上一章接口，缺省（不传）=200", *in.PrevTail)
				}
				prevTail = *in.PrevTail
			}
			nextHead := 100
			if in.NextHead != nil {
				if *in.NextHead < 0 {
					return "", fmt.Errorf("nextHead 负数无效（收到 %d）：0=明确不附下一章接口，缺省（不传）=100", *in.NextHead)
				}
				nextHead = *in.NextHead
			}
			if in.StatusMax <= 0 {
				in.StatusMax = 160
			}
			root := workRoot()
			chapters := wenxueListChapters(root)
			idx := -1
			rel := filepath.ToSlash(strings.TrimSpace(in.Path))
			for i, c := range chapters {
				if (rel != "" && c.Path == rel) || (rel == "" && in.Number > 0 && c.Number == in.Number) {
					idx = i
					break
				}
			}
			if idx < 0 {
				return "", fmt.Errorf("未定位到章节（path=%q number=%d）——新章先落占位或用 chapter_list 查清单", in.Path, in.Number)
			}
			c := chapters[idx]
			body, _, err := wenxueReadBody(root, c.Path)
			if err != nil {
				return "", err
			}
			out := map[string]any{
				"chapter":       c,
				"hanzi":         wenxueCountHanzi(body),
				"nonSpaceChars": wenxueCountWords(body),
				"workFiles":     wenxueWorkFilesTop(root, 5),
				"bookInfo":      wenxueBookInfoInjection(root),
			}
			if ol := wenxueOutlineLine(root, c.Number); ol != nil {
				out["outlineLine"] = ol
			}
			// 时间线该章行
			var tlRows []map[string]any
			for _, e := range wenxueTimelineEntries(root) {
				if e.Chapter == c.Number {
					tlRows = append(tlRows, map[string]any{"chapter": e.Chapter, "text": e.Text, "file": e.File, "line": e.Line})
				}
			}
			if tlRows != nil {
				out["timelineRows"] = tlRows
			}
			// 前后章接口（按清单下标取邻章——与 write 回执 prev/next 同口径）
			if prevTail > 0 && idx > 0 {
				if pb, _, perr := wenxueReadBody(root, chapters[idx-1].Path); perr == nil {
					r := []rune(pb)
					if len(r) > prevTail {
						r = r[len(r)-prevTail:]
					}
					out["prevTail"] = map[string]any{"chapter": chapters[idx-1].Number, "title": chapters[idx-1].Title, "text": string(r)}
				}
			}
			if nextHead > 0 && idx+1 < len(chapters) {
				if nb, _, nerr := wenxueReadBody(root, chapters[idx+1].Path); nerr == nil {
					r := []rune(nb)
					if len(r) > nextHead {
						r = r[:nextHead]
					}
					out["nextHead"] = map[string]any{"chapter": chapters[idx+1].Number, "title": chapters[idx+1].Title, "text": string(r)}
				}
			}
			// 出场角色卡：名字命中本章正文的卡，带当前状态摘要（cap 8）。
			// 单字名（如「九」「霞」）走 ≥2 次命中——直接子串匹配会误命中
			// 常用字；双字以上 ≥1 次即可。
			var cast []map[string]any
			for _, m := range wenxueListCharacters(root) {
				name, _ := m["name"].(string)
				p, _ := m["path"].(string)
				if name == "" {
					continue
				}
				minHits := 1
				if len([]rune(name)) < 2 {
					minHits = 2
				}
				if strings.Count(body, name) < minHits {
					continue
				}
				item := map[string]any{"name": name, "path": p}
				if cb, _, cerr := wenxueReadBody(root, p); cerr == nil {
					if st := wenxueCardStatusSection(root, cb, in.StatusMax); st != "" {
						item["status"] = st
					}
				}
				cast = append(cast, item)
				if len(cast) >= 8 {
					break
				}
			}
			if cast != nil {
				out["characters"] = cast
			}
			return wenxueJSON(out)
		},
	}
}

// ── 开场快照（fb-wenxue-1210 #10 窄版）─────────────────────────
// 一次调用装配写作上下文底数：章节统计 + 时间线尾 N + 角色卡清单（含当前
// 状态节摘要）+ 设定文档清单。替代批量生产开场 13+ 次零散小文件读取；
// 细读仍按需（角色全卡 wenxue_character_read、正文 wenxue_chapter_read）。

// wenxueCardStatusSection 提取角色卡「状态节」正文：节名=当前状态 或其别名
// （状态 / 当前进度），书级「角色卡骨架：」声明含状态位时同集定位（编排会话
// 审查补口——此前全等「当前状态」，别名卡摘要恒空、滞后组漏检）；从节标题到
// 下一个「## 」或文末，空白行丢弃，整段钳 maxRunes。声明骨架无状态节 → 返回
// 空串（该书不设状态节）。root 用于读书级声明，空串退化为内置口径。
func wenxueCardStatusSection(root, body string, maxRunes int) string {
	statusNames := wenxueCardStatusNames(root)
	if len(statusNames) == 0 {
		return ""
	}
	nameSet := map[string]bool{}
	for _, n := range statusNames {
		nameSet[n] = true
	}
	inSec := false
	var sec []string
	for _, ln := range strings.Split(body, "\n") {
		t := strings.TrimSpace(ln)
		if strings.HasPrefix(t, "## ") {
			if inSec {
				break
			}
			inSec = nameSet[strings.TrimSpace(strings.TrimPrefix(t, "## "))]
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
		desc:     "开场快照：一次调用返回写作上下文底数——workspace 绝对路径 + 章节统计（总数/总字数/最新3章/序号风格）+ 时间线最近 N 条（缺省 20；0=明确不附时间线）+ 角色卡清单（name / path 相对路径 / words / 当前状态摘要）+ 设定文档清单 + workFiles（.gaea/work 最近修改 Top5：进度/口径/场面规划等工艺文件断点，跨会话续作先看这）。批量生产开场用它替代逐件零散读取；细读按需（角色全卡 wenxue_character_read、正文 wenxue_chapter_read）。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"timelineTail":{"type":"integer","description":"时间线尾部条数；缺省（不传）20，0=明确不附时间线（第四批 R-01 同款，传 0 不再回落缺省）；负数拒绝"},"statusMax":{"type":"integer","description":"单角色「当前状态」摘要字符上限（缺省 200）"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				TimelineTail *int `json:"timelineTail"`
				StatusMax    int  `json:"statusMax"`
			}
			_ = json.Unmarshal(args, &in)
			// fbmy5frv39：timelineTail 0=明确不附时间线（此前 0 被当 falsy 回落
			// 缺省 20，约 2 万字白进上下文——与 chapter_read prevTail R-01 同病）。
			// 指针区分「没传」（缺省 20）与「传 0」（不附）；负数拒绝。
			timelineTail := 20
			if in.TimelineTail != nil {
				if *in.TimelineTail < 0 {
					return "", fmt.Errorf("timelineTail 负数无效（收到 %d）：0=明确不附时间线，缺省（不传）=20", *in.TimelineTail)
				}
				timelineTail = *in.TimelineTail
			}
			if in.StatusMax <= 0 {
				in.StatusMax = 200
			}
			root := workRoot()
			// fbmy5frv3z④：显式 book=书库根时根级 md（AGENTS.md）会被章节枚举
			// 回退当成「第 0 章」——非书目录如实报错。
			if err := wenxueBookDirCheck(root); err != nil {
				return "", err
			}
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
			tl := []map[string]any{}
			if timelineTail > 0 {
				tail := entries
				if len(tail) > timelineTail {
					tail = tail[len(tail)-timelineTail:]
				}
				for _, e := range tail {
					tl = append(tl, map[string]any{"chapter": e.Chapter, "text": e.Text})
				}
			}
			cards := make([]map[string]any, 0, 8)
			for _, m := range wenxueListCharacters(root) {
				p, _ := m["path"].(string)
				item := map[string]any{"name": m["name"], "path": p, "words": m["words"]}
				if body, _, err := wenxueReadBody(root, p); err == nil {
					if st := wenxueCardStatusSection(root, body, in.StatusMax); st != "" {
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
				"workFiles": wenxueWorkFilesTop(root, 5),
				// E3（第五批）：书籍信息注入校验——分级/契约口径的静默丢失是最危险
				// 的失败态；V5 注入通道=本工具开场必调（persona 钉），回执恒带关键
				// 口径行，丢不了。书根 AGENTS.md 存在时核对是否引用 书籍信息.md。
				"bookInfo": wenxueBookInfoInjection(root),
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
			// 原子替换（2026-12-19 审计）：同 chapter_write，半截写入不留残稿。
			if err := wenxueWriteFileAtomic(abs, []byte(in.Content)); err != nil {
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
			// 原子替换（2026-12-19 审计）：归档旧稿与提正同批落盘，半截写入会
			// 同时毁掉归档与正稿两份。
			if err := wenxueWriteFileAtomic(archiveAbs, []byte(currentBody)); err != nil {
				return "", err
			}
			chapterAbs, err := wxResolve(root, chapter.Path)
			if err != nil {
				return "", err
			}
			if err := wenxueWriteFileAtomic(chapterAbs, []byte(candidateBody)); err != nil {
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
			// W1 fbmyd89szx-0：清单条目与 words 并报纯汉字数（words 含标点，
			// 口径名对齐 wordCountRule 的 nonSpaceChars）。
			"hanzi":   wenxueCountHanzi(body),
			"excerpt": string(r), "modTime": info.ModTime().UnixMilli(),
		})
	}
	sort.SliceStable(out, func(i, j int) bool {
		return out[i]["name"].(string) < out[j]["name"].(string)
	})
	return out
}

// wenxueStripParenNote 去掉括号备注（「崔氏（皇后）」→「崔氏」；半角括号同款）。
// 显示名带备注是建卡常态，正文引用的从来是主名——孤儿卡判定按主名算。
func wenxueStripParenNote(s string) string {
	if i := strings.IndexAny(s, "（("); i > 0 {
		return strings.TrimSpace(s[:i])
	}
	return strings.TrimSpace(s)
}

// wenxueCharacterAliasKeys 从角色卡正文扫别名（2026-12-27 文学场反馈批 fbmy5f63s5：
// 卡名全串在正文零命中不等于角色没出场——正文引用的是主名/别名）。卡契约没有
// 独立别名节，按行内约定尽力扫：「别名：/曾用名：/亦称：/又称：/也称：」行，
// 行内多值按 、，,;；/／ 分隔；每个别名再去一次括号备注。至多 8 个，防异常卡。
func wenxueCharacterAliasKeys(body string) []string {
	out := []string{}
	add := func(v string) {
		v = strings.TrimSpace(v)
		if v == "" || len([]rune(v)) > 30 {
			return
		}
		for _, have := range out {
			if have == v {
				return
			}
		}
		if len(out) >= 8 {
			return
		}
		out = append(out, v)
	}
	for _, ln := range strings.Split(body, "\n") {
		t := strings.TrimSpace(strings.TrimLeft(strings.TrimSpace(ln), "#-•* "))
		idx := -1
		for _, kw := range []string{"别名", "曾用名", "亦称", "又称", "也称"} {
			if strings.HasPrefix(t, kw) {
				idx = len(kw)
				break
			}
		}
		if idx < 0 {
			continue
		}
		rest := strings.TrimSpace(t[idx:])
		rest = strings.TrimPrefix(rest, "：")
		rest = strings.TrimPrefix(rest, ":")
		for _, tok := range strings.FieldsFunc(rest, func(r rune) bool {
			return strings.ContainsRune("、，,;；/／", r)
		}) {
			add(tok)
			if main := wenxueStripParenNote(tok); main != "" && main != tok {
				add(main)
			}
		}
	}
	return out
}

// wenxueCharacterMatchKeys 角色卡在正文里的引用匹配键全集：显示名 + 去括号
// 主名 + 文件名 stem 及其去括号名 + 卡内别名（含各自去括号名）。全去重非空——
// 孤儿卡判定按「任一键命中即非孤儿」，检查项文案附实际用键供核对。
func wenxueCharacterMatchKeys(name, path, body string) []string {
	out := []string{}
	add := func(v string) {
		v = strings.TrimSpace(v)
		if v == "" {
			return
		}
		for _, have := range out {
			if have == v {
				return
			}
		}
		out = append(out, v)
	}
	add(name)
	if main := wenxueStripParenNote(name); main != "" {
		add(main)
	}
	if stem := strings.TrimSuffix(filepath.Base(filepath.ToSlash(path)), filepath.Ext(path)); stem != "" {
		add(stem)
		if main := wenxueStripParenNote(stem); main != "" {
			add(main)
		}
	}
	for _, a := range wenxueCharacterAliasKeys(body) {
		add(a)
	}
	return out
}

func wenxueCharacterListTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_character_list",
		desc:     "列出角色卡清单（名字/字数/汉字数/摘要）+ 角色库同名命中（charlib_hits，可经 wenxue_character_import 全字段导入）。写新章前用它确认出场人物。",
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
					// findings L7 同批：驱动原文（含 SQL 逻辑错误/查询片段）不进
					// 模型上下文——人话短因 + stderr 记原文。
					fmt.Fprintf(os.Stderr, "[wenxue] charlib List(charlib_hits) 失败: %v\n", err)
					res["charlib_error"] = charlibHumanReason(err)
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
		desc:     "读一张角色卡全文。按 path 或 name 定位；name 支持精确/文件名/去括号备注/唯一子串四级匹配，失败时返回实际卡名名单。回执带 hanzi/hanziBody 双口径与 revision（sha256，打 wenxue_character_patch 前从这里取基线）。",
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
			// W1 fbmyd6ihkf-0：与 chapter_read 同口径——hanzi/hanziBody 双口径 +
			// revision（卡面 sha256，wenxue_character_patch 的基线）。
			return wenxueJSON(map[string]any{
				"path": rel, "content": body, "words": wenxueCountWords(body),
				"hanzi":        wenxueCountHanzi(body),
				"hanziBody":    wenxueCountHanzi(wenxueBodyOnly(body)),
				"revision":     wenxueRevision(body),
				"contentChars": utf8.RuneCountInString(body), "wordCountRule": wenxueWordCountRule,
			})
		},
	}
}

func wenxueCharacterWriteTool() *wenxueTool {
	return &wenxueTool{
		name:     "wenxue_character_write",
		desc:     "建/更新角色卡（全量正文）。建新角色前先用 wenxue_character_import 查角色库——同名命中即全字段导入再本地化，未命中才从零撰写，不要只拿名字凭空造人。正文传 content 全文，或传 content_path 指向书工作区内草稿文件（含 .gaea/work）——改卡循环免整篇内联重发。overwrite=false 时已存在即拒。min_hanzi/max_hanzi 卡文字数硬门禁（不过线拒写，min>max 拒）；dry_run=true 只验证与计数不落盘。小改走 wenxue_character_patch（expectedRevision 增量修订），不必整卡重发。写后回执带 hanzi/hanziBody/nonSpaceChars 双口径。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"name":{"type":"string","description":"角色名（卡文件名与首行标题）"},"content":{"type":"string","description":"角色卡全文（与 content_path 二选一；建议分 设定/外貌/性格/口头禅/关系/当前状态 小节——外貌可作 皮囊/容貌/形象、性格可作 性格与算计/性格特点、当前状态可作 状态/当前进度，骨架节名可用书籍信息.md「角色卡骨架：」行整书定制）"},"content_path":{"type":"string","description":"卡文来源文件的书工作区内相对路径（含 .gaea/work 草稿；绝对路径收编为相对；.gaea/sessions/ 会话件一律拒）——工具直接读文件写入与计数，改卡循环只传路径免整篇重发；与 content 二选一"},"path":{"type":"string","description":"可选：自定义卡文件相对路径"},"overwrite":{"type":"boolean","description":"允许覆盖已存在卡，缺省 false"},"min_hanzi":{"type":"integer","description":"卡文字数硬门禁下限（纯汉字）：不过线拒写，缺省不设线；min 不得大于 max（矛盾即拒，含 dry_run）"},"max_hanzi":{"type":"integer","description":"卡文字数硬门禁上限（纯汉字）：超线拒写，缺省不设线"},"dry_run":{"type":"boolean","description":"只验证与计数、不落盘：已存在卡不吃存在性拦截（带 needOverwrite 提示）；回执带目标路径/existed/门禁判定/双口径字数"}},"required":["name"],"additionalProperties":false}`,
		readOnly: false,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Name        string `json:"name"`
				Content     string `json:"content"`
				ContentPath string `json:"content_path"`
				Path        string `json:"path"`
				Overwrite   bool   `json:"overwrite"`
				MinHanzi    int    `json:"min_hanzi"`
				MaxHanzi    int    `json:"max_hanzi"`
				DryRun      bool   `json:"dry_run"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			name := strings.TrimSpace(in.Name)
			if name == "" {
				return "", fmt.Errorf("name 必填")
			}
			// W1 fbmyd6ihkf-0：卡文字数硬门禁（语义同 chapter_write）——入口
			// 矛盾闸（min>max 即拒，dry_run 同拒），落盘前硬闸（干跑不吃硬拒，
			// 门禁状态进回执）。
			if err := wenxueHanziBoundsCheck("wenxue_character_write", in.MinHanzi, in.MaxHanzi); err != nil {
				return "", err
			}
			// W2 fbmyd89t0e-0：content_path（围栏照 chapter_write 同款——书工作
			// 区内相对路径含 .gaea/work；绝对路径收编为相对；工作区外拒；
			// .gaea/sessions/ 会话件一律拒；与 content 二选一）。
			if cp := strings.TrimSpace(in.ContentPath); cp != "" {
				if strings.TrimSpace(in.Content) != "" {
					return "", fmt.Errorf("content 与 content_path 二选一，不要同时传")
				}
				r0 := workRoot()
				rel0 := filepath.ToSlash(cp)
				if filepath.IsAbs(rel0) {
					if rr, rerr := filepath.Rel(r0, filepath.Clean(rel0)); rerr == nil && rr != ".." && !strings.HasPrefix(rr, ".."+string(filepath.Separator)) {
						rel0 = filepath.ToSlash(rr)
					} else {
						return "", fmt.Errorf("content_path 仅接受书工作区内路径（含 .gaea/work 草稿），收到工作区外路径: %s", cp)
					}
				}
				abs0, rerr := wxResolve(r0, rel0)
				if rerr != nil {
					return "", fmt.Errorf("content_path 仅接受书工作区内路径（含 .gaea/work 草稿），无法解析入参: %s", cp)
				}
				if sessionFenceHit(abs0) {
					return "", sessionFenceErr("wenxue_character_write content_path 源读取", abs0)
				}
				b0, rderr := os.ReadFile(abs0)
				if rderr != nil {
					return "", fmt.Errorf("content_path 读不到文件: %s（先把草稿写到盘上再调用，或改传 content 全文）", cp)
				}
				if strings.TrimSpace(string(b0)) == "" {
					return "", fmt.Errorf("content_path 指向的文件为空: %s", cp)
				}
				in.Content = string(b0)
			}
			if strings.TrimSpace(in.Content) == "" {
				return "", fmt.Errorf("卡文为空：传 content 全文，或传 content_path 指向书工作区内的草稿文件（含 .gaea/work）")
			}
			root := workRoot()
			rel := filepath.ToSlash(strings.TrimSpace(in.Path))
			if rel == "" {
				// dry_run 不落盘也不建目录（同 chapter_write：约定目录候选名生成
				// 路径即可，dry_run 不留空的角色/ 目录）。
				dir := wenxueFindDir(root, "characters")
				if dir == "" {
					if in.DryRun {
						dir = wenxueDirCandidates(root, "characters")[0]
					} else {
						dir = wenxueEnsureDir(root, "characters")
					}
				}
				rel = dir + "/" + sanitizeFileName(name) + ".md"
			}
			abs, err := wxResolve(root, rel)
			if err != nil {
				return "", fmt.Errorf("非法工作区相对路径 %s: %v", rel, err)
			}
			if ferr := wenxueWriteFence("wenxue_character_write", abs); ferr != nil {
				return "", ferr
			}
			existed := false
			if info, err := os.Stat(abs); err == nil {
				existed = true
				// dry_run 不吃存在性拦截（同 chapter_write：干跑本意是落盘前看数）。
				if !in.Overwrite && !in.DryRun {
					return "", fmt.Errorf("角色卡已存在（%s，%d 字节）；确认覆盖请传 overwrite=true", rel, info.Size())
				}
			}
			// 首行无标题时补「# 角色名」（干跑同样按落盘形态计数）。
			content := in.Content
			if !strings.HasPrefix(strings.TrimSpace(content), "# ") {
				content = "# " + name + "\n\n" + content
			}
			bodyOnly := wenxueBodyOnly(content)
			hz := wenxueCountHanzi(content)
			if in.DryRun {
				out := map[string]any{
					"dryRun": true, "target": rel, "existed": existed,
					"words":         wenxueCountWords(content),
					"nonSpaceChars": wenxueCountWords(content), "hanzi": hz,
					"hanziBody":    wenxueCountHanzi(bodyOnly),
					"contentChars": utf8.RuneCountInString(content), "bytes": len(content),
					"wordCountRule": wenxueWordCountRule,
				}
				if existed && !in.Overwrite {
					out["needOverwrite"] = "目标已存在：正式落盘需传 overwrite=true"
				}
				if g, _, gateOk := wenxueHanziGateText(hz, in.MinHanzi, in.MaxHanzi, 0, true); g != "" {
					out["hanziGate"] = g
					if !gateOk {
						out["gateFail"] = true
					}
				}
				return wenxueJSON(out)
			}
			// 硬门禁（写盘前判，不过线不落盘）。
			if err := wenxueHanziGate("wenxue_character_write", content, in.MinHanzi, in.MaxHanzi); err != nil {
				return "", err
			}
			if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
				return "", err
			}
			// 原子替换（2026-12-19 审计）：角色卡半截写入不留残卡。
			if err := wenxueWriteFileAtomic(abs, []byte(content)); err != nil {
				return "", err
			}
			out := map[string]any{
				"path": rel, "name": name,
				// W1 fbmyd6ihkf-0：words=含标点非空白字符（口径名 nonSpaceChars
				// 同值并报），门禁对 hanzi 对线——卡面从此三个口径齐。
				"words":         wenxueCountWords(content),
				"nonSpaceChars": wenxueCountWords(content), "hanzi": hz,
				"hanziBody":    wenxueCountHanzi(bodyOnly),
				"contentChars": utf8.RuneCountInString(content), "wordCountRule": wenxueWordCountRule,
				"hint": "章节推进后记得更新「当前状态」小节（再次调用本工具 overwrite=true；小改走 wenxue_character_patch）",
			}
			if g, _, gateOk := wenxueHanziGateText(hz, in.MinHanzi, in.MaxHanzi, 0, true); g != "" {
				out["hanziGate"] = g
				if !gateOk {
					out["gateFail"] = true
				}
			}
			return wenxueJSON(out)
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
				return "", fmt.Errorf("非法工作区相对路径 %s: %v", rel, err)
			}
			if info, err := os.Stat(abs); err == nil && !in.Overwrite {
				return "", fmt.Errorf("角色卡已存在（%s，%d 字节）；确认整卡覆盖请传 overwrite=true（「当前状态」章节演进内容会丢）", rel, info.Size())
			}
			if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
				return "", err
			}
			content := wenxueCardFromLibraryChar(c)
			// 原子替换（2026-12-19 审计）：同上，库侧快照落盘不吃半截写入。
			if err := wenxueWriteFileAtomic(abs, []byte(content)); err != nil {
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
		desc:     "读时间线事件（章节序）。开新章/查连续性/排伏笔前先读。sinceChapter/untilChapter 圈章号区间，limit 截尾 N 条——只要本章上下文时圈住区间，别整册灌入（第六批 R-05）。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"sinceChapter":{"type":"integer","description":"可选：只返回该章之后（含）的事件"},"untilChapter":{"type":"integer","description":"可选：只返回该章之前（含）的事件（第六批 R-05）"},"limit":{"type":"integer","description":"可选：过滤后只留最后 N 条（区间太长时截尾）"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				SinceChapter int `json:"sinceChapter"`
				UntilChapter int `json:"untilChapter"`
				Limit        int `json:"limit"`
			}
			_ = json.Unmarshal(args, &in)
			root := workRoot()
			total := len(wenxueTimelineEntries(root))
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
			if in.UntilChapter > 0 {
				filtered := entries[:0:0]
				for _, e := range entries {
					if e.Chapter == 0 || e.Chapter <= in.UntilChapter {
						filtered = append(filtered, e)
					}
				}
				entries = filtered
			}
			if in.Limit > 0 && len(entries) > in.Limit {
				entries = entries[len(entries)-in.Limit:]
			}
			out := map[string]any{"dir": wenxueFindDir(root, "timeline"), "count": len(entries), "events": entries, "total": total}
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
				return "", fmt.Errorf("非法工作区相对路径 %s: %v", rel, err)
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
			// 绝对路径收编（fb-稚龙-1211 第三批 #7）：同 chapter_write。收编
			// 放在定稿域检查之前（2026-12-19 审计）：域检查吃的是相对前缀，
			// 工作区内绝对路径先被它拒掉，收编块永远轮不到执行。
			if filepath.IsAbs(rel) {
				if r, rerr := filepath.Rel(root, filepath.Clean(rel)); rerr == nil && r != ".." && !strings.HasPrefix(r, ".."+string(filepath.Separator)) {
					rel = filepath.ToSlash(r)
				} else {
					return "", fmt.Errorf("仅接受工作区相对路径（如 定稿/xxx.md），收到工作区外绝对路径: %s", rel)
				}
			}
			if !wenxueIsUnderFinalDir(root, rel) {
				return "", fmt.Errorf("wenxue_final_write 只允许写定稿目录内（%s）；草稿请用 wenxue_chapter_write", strings.Join(wenxueDirCandidates(root, "final"), "/"))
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
			// 原子替换（2026-12-19 审计）：同 chapter_write，定稿半截写入不留残章。
			if err := wenxueWriteFileAtomic(abs, []byte(in.Content)); err != nil {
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
						// 原子替换（2026-12-19 审计）：批量落章同理，半截写入计 fail。
						if err := wenxueWriteFileAtomic(abs, []byte(body)); err != nil {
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
			// 原子替换（2026-12-19 审计）：交付件半截写入不留残件。
			if err := wenxueWriteFileAtomic(outAbs, []byte(body)); err != nil {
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

// wenxueCardSectionAliases 节名别名组（W5 fbmyd7wvsh-0）：实弹卡节名存在同义
// 写法（「皮囊」就是外貌节），此前 `## ` 全等匹配把别名卡全判缺节。内置三组；
// 命中任一别名即算有节。其余节（设定/口头禅/关系）实弹无异名，不设。
var wenxueCardSectionAliases = map[string][]string{
	"外貌":   {"皮囊", "容貌", "形象"},
	"性格":   {"性格与算计", "性格特点"},
	"当前状态": {"状态", "当前进度"},
}

// wenxueCardHasSection 卡是否有某节（节名全等或任一别名命中）。
func wenxueCardHasSection(has map[string]bool, sec string) bool {
	if has[sec] {
		return true
	}
	for _, a := range wenxueCardSectionAliases[sec] {
		if has[a] {
			return true
		}
	}
	return false
}

// wenxueCardDeclaredSections 书级骨架声明节清单（W5 fbmyd7wvsh-0）：书籍信息.md
// 写一行「角色卡骨架：」+ 顿号/逗号分隔节名即整书覆盖内置六节（形态同
// 复写豁免行）。仅收第一个声明行；found=false=无声明（调用方按内置骨架处理）。
func wenxueCardDeclaredSections(root string) (declared []string, found bool) {
	if body, _, err := wenxueReadBody(root, "书籍信息.md"); err == nil {
		for _, ln := range strings.Split(body, "\n") {
			i := strings.Index(ln, "角色卡骨架")
			if i < 0 {
				continue
			}
			rest := strings.TrimLeft(ln[i+len("角色卡骨架"):], "：:　 ")
			fields := strings.FieldsFunc(rest, func(r rune) bool {
				return strings.ContainsRune("、，,；;", r)
			})
			var out []string
			for _, f := range fields {
				if f = strings.TrimSpace(f); f != "" {
					out = append(out, f)
				}
			}
			if len(out) > 0 {
				return out, true
			}
		}
	}
	return nil, false
}

// wenxueCardSectionRequired 骨架节清单：书级声明优先，无声明用内置六节。
func wenxueCardSectionRequired(root string) []string {
	if declared, ok := wenxueCardDeclaredSections(root); ok {
		return declared
	}
	return wenxueCardSections
}

// wenxueCardStatusNames 状态节定位名集（编排会话审查补口，W5 fbmyd7wvsh-0
// 同族）：当前状态 ≡ 状态 / 当前进度——骨架组认别名、状态提取却全等匹配的话，
// 「状态」节的卡摘要恒空、滞后组漏检。书级声明列出状态位（声明名命中内置名/
// 别名）时定位集不变；声明骨架不含任何状态名 → 返回 nil（该书不设状态节），
// 滞后组据此整书跳过并如实注明。
func wenxueCardStatusNames(root string) []string {
	names := []string{"当前状态", "状态", "当前进度"}
	declared, ok := wenxueCardDeclaredSections(root)
	if !ok {
		return names
	}
	for _, d := range declared {
		for _, n := range names {
			if d == n {
				return names
			}
		}
	}
	return nil
}

// wenxueQualityCheckTool 全书确定性体检。
func wenxueQualityCheckTool() *wenxueTool {
	const name = "wenxue_quality_check"
	return &wenxueTool{
		name:     name,
		desc:     "全书确定性体检（零 LLM）：章节编号连续性、角色卡骨架完整性（节名带别名组——外貌≡皮囊/容貌/形象、性格≡性格与算计/性格特点、当前状态≡状态/当前进度；书籍信息.md「角色卡骨架：」行可整书定制节清单）、时间线未锚/中文序号/前缀混用、设定空文档、孤儿候选、序号风格一致性、标题体例（文件名↔正文标题/零引号章）、引号体例（「」/“”混用——书籍信息.md「对白引号：弯引号/角引号」声明基准，无声明按章多数派；对白不加引号的书整组豁免）、定稿↔章节漂移、时间口径（年份对账/相邻倒退）、高频 4-gram 复写、禁表命中（书根 禁表.md 一行一禁词）、事实锚包含性（书根 锚清单.md 行=锚串，可带第N章：前缀）、孤儿卡（卡名正文零引用，提示级）、角色卡滞后（状态节含别名与书级声明口径，登记章号落后全书 ≥2 章提示级；声明骨架无状态节的书整组跳过并注明未检）；回执 groupsChecked 恒列全部已检组、groups 仅非空携带，items 封顶 8。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"}},"additionalProperties":false}`,
		readOnly: true,
		run: func(args json.RawMessage) (string, error) {
			root := workRoot()
			// fbmy5frv2k：显式 book 指向不存在/不像书的目录时如实报错，
			// 不回 ok:true 全 0 组（书库根还会把根级 md 认成「第 0 章」）。
			if err := wenxueBookDirCheck(root); err != nil {
				return "", err
			}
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
			// 书级豁免（第四批 Q-02）：书籍信息.md「复写豁免：」行命中的规定词组不计。
			{
				var items []wenxueQualityItem
				copyExempts := wenxueCopyExempts(root)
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
						mask := wenxueExemptMask(seg, copyExempts)
						for i := 0; i+4 <= len(seg); i++ {
							if len(copyExempts) > 0 && (mask[i] || mask[i+1] || mask[i+2] || mask[i+3]) {
								continue
							}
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

			// 2) 角色卡：骨架缺节（全无节头=自由格式卡，info 如实）。W5
			// fbmyd7wvsh-0：节名按别名组匹配（外貌≡皮囊/容貌/形象、性格≡性格与
			// 算计/性格特点、当前状态≡状态/当前进度）；书籍信息.md「角色卡骨架：」
			// 行整书覆盖内置六节。
			{
				var items []wenxueQualityItem
				secs := wenxueCardSectionRequired(root)
				secsFromBook := !strings.EqualFold(strings.Join(secs, ","), strings.Join(wenxueCardSections, ","))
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
					for _, sec := range secs {
						if !wenxueCardHasSection(has, sec) {
							missing = append(missing, sec)
						}
					}
					if len(missing) > 0 {
						msg := "缺节：" + strings.Join(missing, "、")
						if secsFromBook {
							msg += "（骨架=书籍信息.md「角色卡骨架」声明）"
						}
						items = append(items, wenxueQualityItem{Path: p, Message: msg})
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

			// ── 第五批四组（欠账清账 2026-12-15）────────────────────────
			// 章正文一次读入，禁表/事实锚/孤儿卡三组共用。
			chapterBodies := map[string]string{}
			for _, c := range chapters {
				if b, _, err := wenxueReadBody(root, c.Path); err == nil {
					chapterBodies[c.Path] = b
				}
			}

			// 6c) 引号体例（W5 fbmyctenyu-0）：逐章数「」/“”（含『』/‘’）。
			// 书基准=书籍信息.md「对白引号：弯引号/角引号」声明行；无声明按章
			// 多数派。与基准不一致且少数派 ≥5 处、或本章两种各 ≥5 处 → 一条。
			// 「对白不加引号」的书整组跳过（白描对话体的合法体例）。
			{
				var items []wenxueQualityItem
				noQuoteExempt := false
				quoteBaseline := "" // "corner"=角引号 | "curly"=弯引号 | ""=无声明
				if infoBody, _, ierr := wenxueReadBody(root, "书籍信息.md"); ierr == nil {
					t := strings.ToLower(infoBody)
					if strings.Contains(t, "对白不加引号") || strings.Contains(t, "无引号对话") || strings.Contains(t, "对白不用引号") {
						noQuoteExempt = true
					}
					for _, ln := range strings.Split(infoBody, "\n") {
						if !strings.Contains(ln, "对白引号") {
							continue
						}
						if strings.Contains(ln, "弯引号") {
							quoteBaseline = "curly"
							break
						}
						if strings.Contains(ln, "角引号") {
							quoteBaseline = "corner"
							break
						}
					}
				}
				quoteStyleName := func(s string) string {
					if s == "corner" {
						return "角引号（「」『』）"
					}
					return "弯引号（“”‘’）"
				}
				if !noQuoteExempt {
					type qcount struct {
						corner, curly int
					}
					per := map[string]qcount{}
					cornerChapters, curlyChapters := 0, 0
					for _, c := range chapters {
						body := chapterBodies[c.Path]
						q := qcount{
							corner: strings.Count(body, "「") + strings.Count(body, "」") + strings.Count(body, "『") + strings.Count(body, "』"),
							curly:  strings.Count(body, "“") + strings.Count(body, "”") + strings.Count(body, "‘") + strings.Count(body, "’"),
						}
						per[c.Path] = q
						if q.corner == 0 && q.curly == 0 {
							continue
						}
						if q.corner >= q.curly {
							cornerChapters++
						} else {
							curlyChapters++
						}
					}
					majority := ""
					if cornerChapters > curlyChapters {
						majority = "corner"
					} else if curlyChapters > cornerChapters {
						majority = "curly"
					}
					for _, c := range chapters {
						q := per[c.Path]
						if q.corner == 0 && q.curly == 0 {
							continue
						}
						// 本章两种各 ≥5 处：体例混用信号（与基准无关）。
						if q.corner >= 5 && q.curly >= 5 {
							items = append(items, wenxueQualityItem{Path: c.Path,
								Message: fmt.Sprintf("引号体例混用：角引号 %d 处、弯引号 %d 处（两式各 ≥5）——统一为一种体例；可在 书籍信息.md 写「对白引号：角引号/弯引号」声明全书基准", q.corner, q.curly)})
							continue
						}
						base := quoteBaseline
						baseSrc := "书籍信息.md 声明"
						if base == "" {
							base = majority
							baseSrc = "全书多数章"
						}
						if base == "" {
							continue // 声明与多数派都定不下来（多数章打平）不判
						}
						minority, minorityName := q.curly, "弯引号"
						if base == "curly" {
							minority, minorityName = q.corner, "角引号"
						}
						if minority >= 5 {
							items = append(items, wenxueQualityItem{Path: c.Path,
								Message: fmt.Sprintf("引号体例与基准不一致：%s %d 处（基准=%s，来源=%s）——统一为 %s", minorityName, minority, quoteStyleName(base), baseSrc, quoteStyleName(base))})
						}
					}
				}
				add("引号体例", "warn", items)
			}

			// 8) 禁表命中（C1②）：书根 禁表.md/禁表.txt（或 .gaea/work/禁表.md），
			//    一行一禁词（空白分隔可带级别标记）——口径固化在书内，任何会话一行
			//    复验，不依赖临时脚本。无禁表文件=组已检零项（groupsChecked 可见）。
			{
				type taboo struct {
					word  string
					level string
				}
				var taboos []taboo
				loaded := ""
				for _, cand := range []string{"禁表.md", "禁表.txt", ".gaea/work/禁表.md"} {
					if b, _, err := wenxueReadBody(root, cand); err == nil && strings.TrimSpace(b) != "" {
						for _, ln := range strings.Split(b, "\n") {
							t := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(ln), "-"))
							if t == "" || strings.HasPrefix(t, "#") {
								continue
							}
							f := strings.Fields(t)
							w := strings.Trim(f[0], "|、，,;；")
							if len([]rune(w)) < 2 {
								continue
							}
							lv := ""
							if len(f) > 1 {
								lv = f[1]
							}
							taboos = append(taboos, taboo{word: w, level: lv})
						}
						loaded = cand
						break
					}
				}
				var items []wenxueQualityItem
				if loaded != "" && len(taboos) > 0 {
					for _, c := range chapters {
						body := chapterBodies[c.Path]
						for _, tb := range taboos {
							if n := strings.Count(body, tb.word); n > 0 {
								lv := tb.level
								if lv == "" {
									lv = "—"
								}
								items = append(items, wenxueQualityItem{Path: c.Path,
									Message: fmt.Sprintf("禁表命中「%s」×%d（级别 %s；禁表=%s）", tb.word, n, lv, loaded)})
							}
						}
					}
				}
				add("禁表", "warn", items)
			}

			// 9) 事实锚包含性（C1②）：书根 锚清单.md/锚清单.txt（或 work 下同名），
			//    行=锚串；可带「第N章：」或「N：」前缀限定章。锚串未出现在目标正文
			//    （限章章或全书任一章）=warn——时间线数字/接口原句类口径验收的机器面。
			{
				type anchor struct {
					num  int
					text string
				}
				var anchors []anchor
				loaded := ""
				reChap := regexp.MustCompile(`^第(\d+)章[：:、\s]*`)
				reNum := regexp.MustCompile(`^(\d+)[：:、\s]+`)
				for _, cand := range []string{"锚清单.md", "锚清单.txt", ".gaea/work/锚清单.md"} {
					if b, _, err := wenxueReadBody(root, cand); err == nil && strings.TrimSpace(b) != "" {
						for _, ln := range strings.Split(b, "\n") {
							t := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(ln), "-"))
							if t == "" || strings.HasPrefix(t, "#") {
								continue
							}
							num := 0
							if m := reChap.FindStringSubmatch(t); m != nil {
								num, _ = strconv.Atoi(m[1])
								t = strings.TrimSpace(t[len(m[0]):])
							} else if m := reNum.FindStringSubmatch(t); m != nil {
								num, _ = strconv.Atoi(m[1])
								t = strings.TrimSpace(t[len(m[0]):])
							}
							if len([]rune(t)) < 2 {
								continue
							}
							anchors = append(anchors, anchor{num: num, text: t})
						}
						loaded = cand
						break
					}
				}
				var items []wenxueQualityItem
				if loaded != "" && len(anchors) > 0 {
					for _, a := range anchors {
						found := false
						for _, c := range chapters {
							if a.num > 0 && c.Number != a.num {
								continue
							}
							if strings.Contains(chapterBodies[c.Path], a.text) {
								found = true
								break
							}
						}
						if !found {
							scope := "全书"
							if a.num > 0 {
								scope = fmt.Sprintf("第%d章", a.num)
							}
							items = append(items, wenxueQualityItem{
								Message: fmt.Sprintf("事实锚未命中（%s）：%s（锚清单=%s）", scope, wenxueClip(a.text, 60), loaded)})
						}
					}
				}
				add("事实锚", "warn", items)
			}

			// 10) 孤儿卡（D1）：卡名全书正文零引用=外书混入或未出场角色——提示级
			//     （info，不自动删除）。书不足 3 章不检（预导入演员表是正常形态）。
			//     单字名也检（零计数即有效信号；正文出现的单字名不会误报）。
			//     2026-12-27 文学场反馈批 fbmy5f63s5：匹配键按「主名+别名」——
			//     带括号备注的显示名（「崔氏（皇后）」）按全串 Count 必然零命中，
			//     正文引用的是主名（第43章「崔氏」5 处）——显示名/去括号主名/文件
			//     名 stem/卡内别名行 任一键命中即非孤儿；文案附实际用键供核对。
			{
				var items []wenxueQualityItem
				if len(chapters) >= 3 {
					for _, m := range wenxueListCharacters(root) {
						name, _ := m["name"].(string)
						p, _ := m["path"].(string)
						if name == "" {
							continue
						}
						body, _, err := wenxueReadBody(root, p)
						if err != nil {
							body = ""
						}
						keys := wenxueCharacterMatchKeys(name, p, body)
						hits := 0
						for _, key := range keys {
							for _, b := range chapterBodies {
								hits += strings.Count(b, key)
							}
						}
						if hits == 0 {
							items = append(items, wenxueQualityItem{Path: p,
								Message: fmt.Sprintf("孤儿卡：《%s》全书正文零引用（匹配键：%s；外书混入或未出场角色；确认后移出或留待出场——仅提示不自动删）", name, strings.Join(keys, "、"))})
						}
					}
				}
				add("孤儿卡", "info", items)
			}

			// 11) 角色卡滞后（D2）：卡状态节（当前状态 ≡ 状态 / 当前进度，见
			//     wenxueCardStatusSection）登记章号落后全书最大章 ≥2 章、或全书有
			//     正文而状态未登记任何章号——回写执行纪律的机器兜底（提示级）。
			//     书级声明骨架不含状态节 → 该书整体跳过，回执如实注明未检
			//     （编排会话审查补口：不设状态节是合法形态，不该报「未登记章号」）。
			{
				var items []wenxueQualityItem
				if len(wenxueCardStatusNames(root)) == 0 {
					items = append(items, wenxueQualityItem{Path: "书籍信息.md",
						Message: "骨架无状态节（书籍信息.md 声明），未检"})
				} else if len(chapters) >= 3 {
					maxNum := 0
					for _, c := range chapters {
						if c.Number > maxNum {
							maxNum = c.Number
						}
					}
					lagRe := regexp.MustCompile(`第(\d+)章`)
					for _, m := range wenxueListCharacters(root) {
						name, _ := m["name"].(string)
						p, _ := m["path"].(string)
						if name == "" || p == "" {
							continue
						}
						body, _, err := wenxueReadBody(root, p)
						if err != nil {
							continue
						}
						st := wenxueCardStatusSection(root, body, 600)
						if strings.TrimSpace(st) == "" {
							continue
						}
						maxRef := 0
						for _, mm := range lagRe.FindAllStringSubmatch(st, -1) {
							if n, e := strconv.Atoi(mm[1]); e == nil && n > maxRef {
								maxRef = n
							}
						}
						if maxRef == 0 {
							items = append(items, wenxueQualityItem{Path: p,
								Message: fmt.Sprintf("角色卡《%s》当前状态未登记任何章号（全书已至第%d章）——状态滞后，回写兜底提醒", name, maxNum)})
						} else if maxNum-maxRef >= 2 {
							items = append(items, wenxueQualityItem{Path: p,
								Message: fmt.Sprintf("角色卡《%s》当前状态登记至第%d章，全书已至第%d章（滞后 ≥2 章）", name, maxRef, maxNum)})
						}
					}
				}
				add("角色卡滞后", "info", items)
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

// wenxueCopyExempts 书级复写豁免词组（第四批 Q-02：《日本之家》——规定口吻
// 要求称谓进特定对白，由此高频复现的固定词组是规定动作的副产品，不是复写
// 缺陷；同款豁免形态见 G 的「对白不加引号」）。书籍信息.md 写一行
// 「复写豁免：」+ 顿号/逗号分隔词组即整书生效；无该行返回空。
func wenxueCopyExempts(root string) []string {
	body, _, err := wenxueReadBody(root, "书籍信息.md")
	if err != nil {
		return nil
	}
	for _, ln := range strings.Split(body, "\n") {
		i := strings.Index(ln, "复写豁免")
		if i < 0 {
			continue
		}
		rest := strings.TrimLeft(ln[i+len("复写豁免"):], "：:　 ")
		fields := strings.FieldsFunc(rest, func(r rune) bool {
			return strings.ContainsRune("、，,；;/　 ", r)
		})
		var out []string
		for _, f := range fields {
			f = strings.TrimSpace(f)
			if len([]rune(f)) >= 2 {
				out = append(out, f)
			}
		}
		return out
	}
	return nil
}

// wenxueExemptMask 规定词组覆盖掩码（第四批 Q-02）：在连续汉字段上标记豁免
// 词组命中的下标——滑窗碎片（「他推开那扇」的「开那扇破」「那扇破门」）与
// 词组本体同属一个规定窗口，必须一并豁免，只按 4-gram 字面比对挡不住滑窗。
func wenxueExemptMask(seg []rune, exempts []string) []bool {
	mask := make([]bool, len(seg))
	for _, e := range exempts {
		n := len([]rune(e))
		if n <= 0 || n > len(seg) {
			continue
		}
		for i := 0; i+n <= len(seg); i++ {
			if string(seg[i:i+n]) == e {
				for j := i; j < i+n && j < len(mask); j++ {
					mask[j] = true
				}
			}
		}
	}
	return mask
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
	// 缺省 k=3（2026-12-19 审计）。越界（<2 / >4）在 style_report 工具入口拒绝
	//（2026-12-27 反馈批）——函数体不再静默钳位，直调方按入口契约传值。
	if k == 0 {
		k = 3
	}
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
	// 4-gram
	gramCounts := map[string]int{}
	copyExempts := wenxueCopyExempts(root)
	for _, seg := range wenxueHanSegs(body) {
		mask := wenxueExemptMask(seg, copyExempts)
		for i := 0; i+4 <= len(seg); i++ {
			if len(copyExempts) > 0 && (mask[i] || mask[i+1] || mask[i+2] || mask[i+3]) {
				continue
			}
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
		"chapter":       map[string]any{"path": target.Path, "number": target.Number, "title": target.Title},
		"fourGrams":     fourGrams,
		"sentenceHeads": wenxueTopEntries(headCounts, headSamples, top),
		"sentenceTails": wenxueTopEntries(tailCounts, tailSamples, top),
		"note":          "4-gram 只在连续汉字段内计数（不跨标点）；句首/句尾骨架按。！？；…切句后取首/末 k 个汉字——高频句架（如「她不应」「妈妈说」开头）直接看 sentenceHeads 样例",
	}
	if len(copyExempts) > 0 {
		// Q-02（第四批）：豁免透明——滤掉了哪些规定词组回执可见。
		out["copyExempt"] = copyExempts
	}
	b, _ := json.Marshal(out)
	return string(b), nil
}

// wenxueSentenceReport 句式细扫模式（第五批 C1①：《日本之家》报告——「不是X，
// 是Y」≤1 句、连续三短句合并这类句式禁令没有机器面）。每章给：句数/均长/
// 句长分布桶（≤10 / 11-20 / 21-40 / 41-60 / >60 rune）/连续短句游程（≤15 字算
// 短句：最长连排与 ≥3 连排的游程数）；全书聚合给句首词频 Top N（句界与 ngram
// 同款：。！？；…\n，收束引号剥除）。
func wenxueSentenceReport(root string, chapters []wenxueChapterMeta, pick func(wenxueChapterMeta) bool, top, k int) (string, error) {
	// 缺省 k=3（2026-12-19 审计）。越界（<2 / >4）在 style_report 工具入口拒绝
	//（2026-12-27 反馈批）——函数体不再静默钳位，直调方按入口契约传值。
	if k == 0 {
		k = 3
	}
	const shortMax = 15
	type row struct {
		Path        string  `json:"path"`
		Number      int     `json:"number"`
		Title       string  `json:"title"`
		Sentences   int     `json:"sentences"`
		AvgLen      float64 `json:"avgLen"`
		LenLe10     int     `json:"lenLe10"`
		Len11_20    int     `json:"len11_20"`
		Len21_40    int     `json:"len21_40"`
		Len41_60    int     `json:"len41_60"`
		LenGt60     int     `json:"lenGt60"`
		ShortRunMax int     `json:"shortRunMax"`
		ShortRuns   int     `json:"shortRuns"`
	}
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
	rows := make([]row, 0, 8)
	headCounts := map[string]int{}
	headSamples := map[string]string{}
	totalSent, totalLen := 0, 0
	for _, c := range chapters {
		if !pick(c) {
			continue
		}
		body, _, err := wenxueReadBody(root, c.Path)
		if err != nil {
			continue
		}
		sents := splitSentences(body)
		r := row{Path: c.Path, Number: c.Number, Title: c.Title, Sentences: len(sents)}
		run := 0
		rowLenSum := 0
		for _, s := range sents {
			n := len([]rune(s))
			totalSent++
			totalLen += n
			rowLenSum += n
			switch {
			case n <= 10:
				r.LenLe10++
			case n <= 20:
				r.Len11_20++
			case n <= 40:
				r.Len21_40++
			case n <= 60:
				r.Len41_60++
			default:
				r.LenGt60++
			}
			// 连续短句游程
			if n <= shortMax {
				run++
				if run > r.ShortRunMax {
					r.ShortRunMax = run
				}
			} else {
				if run >= 3 {
					r.ShortRuns++
				}
				run = 0
			}
			// 句首词频（前 k 个汉字）
			rr := []rune(s)
			var han []rune
			for _, x := range rr {
				if unicode.Is(unicode.Han, x) {
					han = append(han, x)
					if len(han) >= k {
						break
					}
				}
			}
			if len(han) >= k {
				key := string(han)
				headCounts[key]++
				if _, ok := headSamples[key]; !ok {
					headSamples[key] = s
					if len([]rune(headSamples[key])) > 24 {
						headSamples[key] = wenxueClip(s, 24)
					}
				}
			}
		}
		if run >= 3 {
			r.ShortRuns++
		}
		if r.Sentences > 0 {
			r.AvgLen = float64(rowLenSum) / float64(r.Sentences)
		}
		rows = append(rows, r)
	}
	if len(rows) == 0 {
		return "", fmt.Errorf("未定位到章节（sentence 模式；number/path 收窄或确认章节清单非空）")
	}
	out := map[string]any{
		"ok": true, "mode": "sentence", "chapters": rows,
		"sentenceHeads": wenxueTopEntries(headCounts, headSamples, top),
		"shortMax":      shortMax,
		"note":          "短句阈值 ≤15 字；ShortRuns=连续 ≥3 短句的游程数（「连续三短句合并」类句式禁令的机器信号）；句首词频取每句前 k 个汉字",
	}
	if totalSent > 0 {
		out["summary"] = map[string]any{"sentences": totalSent, "avgLen": float64(totalLen) / float64(totalSent)}
	}
	b, _ := json.Marshal(out)
	return string(b), nil
}

// wenxueStyleReportTool 文风指标报告（确定性；基线差值=漂移检测）。
func wenxueStyleReportTool() *wenxueTool {
	const name = "wenxue_style_report"
	return &wenxueTool{
		name:     name,
		desc:     "文风确定性报告（零 LLM）。macro（缺省）：句长/段长/对话占比/叹问密度/高频句首，save_baseline 存基线；存过基线的后续调用回执带 baselineDelta（与基线的差值，值=当前−基线；基线本体在 .gaea/style-baseline.json——2026-12-27 前该字段误名 baseline）。punct：标点细扫——半角标点残留/ASCII 直引号/直角/弯引号计数（配对差值只给数）；lexicon=词表（一行一词，可标级）出全书词频。ngram：单章重复度——4-gram 高频短语 Top N + 句首/句尾骨架 Top N（带样例句，句架复现直接可读）。sentence：句式细扫——句长分布/连续短句游程（≤15 字句连排，「连续三短句合并」类句式禁令的机器面）/句首词频 Top N。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"mode":{"type":"string","enum":["macro","punct","ngram","sentence"],"description":"macro=宏观指标（缺省）；punct=标点与词表细扫；ngram=单章 4-gram 高频短语+句首/句尾骨架（需 number/path 指定单章）；sentence=句长分布+连续短句游程+句首词频"},"number":{"type":"integer","description":"只报告指定章（缺省=全书各章+汇总；ngram 模式必须指定单章）"},"save_baseline":{"type":"boolean","description":"把当前全书汇总指标存为书内基线（仅 macro 全书口径）"},"path":{"type":"string","description":"按路径指定单章（与 number 互斥，path 优先）"},"lexicon":{"type":"string","description":"词表文件相对路径（punct 可选）：一行一词，可标级"},"top":{"type":"integer","description":"ngram/sentence 模式：各清单条数上限（缺省 10）"},"k":{"type":"integer","description":"ngram/sentence 模式：句首/句尾骨架取字数（缺省（不传）3，可 2~4；0=缺省 3；越界即拒，此前被静默钳位）"},"min_count":{"type":"integer","description":"ngram 模式：4-gram 最低次数过滤（缺省 1=不过滤；传 3 只看出现≥3 次的）"}},"additionalProperties":false}`,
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
			if in.Mode != "" && in.Mode != "macro" && in.Mode != "punct" && in.Mode != "ngram" && in.Mode != "sentence" {
				return "", fmt.Errorf("mode 只支持 macro/punct/ngram/sentence（收到 %q）", in.Mode)
			}
			// fbmy5frv3z①：k 越界即拒——schema 承诺「可 2~4」，此前 5 被静默钳到
			// 4、负数/1 被钳到 2，模型拿到的骨架口径与传参不符。0=缺省 3。
			if (in.Mode == "ngram" || in.Mode == "sentence") && in.K != 0 && (in.K < 2 || in.K > 4) {
				return "", fmt.Errorf("k 越界（收到 %d）：ngram/sentence 模式 k 只支持 2~4（0=缺省 3）", in.K)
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
			if in.Mode == "sentence" {
				return wenxueSentenceReport(root, chapters, pick, in.Top, in.K)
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
					// 原子替换（2026-12-19 审计）：文风基线是后续对账的基准，不吃半截写入。
					if werr := wenxueWriteFileAtomic(basePath, []byte(body)); werr != nil {
						return "", fmt.Errorf("基线落盘失败: %w", werr)
					}
					resp["baselineSaved"] = filepath.ToSlash(filepath.Join(".gaea", "style-baseline.json"))
				}
				if raw, rerr := os.ReadFile(basePath); rerr == nil && !in.SaveBaseline {
					var base wenxueStyleBaseline
					if jerr := json.Unmarshal(raw, &base); jerr == nil && base.Chapters > 0 {
						// findings L4（2026-12-27 反馈批）：字段原误名 baseline，内容
						// 实为与基线的差值——改名 baselineDelta 如实（值=当前−基线，
						// 基线本体在 .gaea/style-baseline.json）。
						resp["baselineDelta"] = map[string]any{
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
