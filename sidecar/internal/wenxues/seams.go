package wenxues

// seams.go — 文学工具族（wenxues 24 件 + md_validate 共 25 件）的宿主缝
// （V5 旁车新增，非 V4 原文件；2026-12-19 对账更新旧「21 工具」数）。

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand"
	"os"
	"path/filepath"
	"strings"
	"time"

	"gaea-sidecar/internal/characterlib"
	"gaea-sidecar/internal/longdocs"
)

// Tool 文学工具的最小注册接口（wenxueTool 满足；SpaceTag/CachePaths 装配面
// 方法保留但 V5 旁车无消费方）。ReadOnly 供注册口透传 MCP 只读注解
// （2026-12-19 审计：此前注解缺失）。
type Tool interface {
	Name() string
	Description() string
	Schema() json.RawMessage
	Execute(ctx context.Context, args json.RawMessage) (string, error)
	ReadOnly() bool
}

// workRootValue 包级工作区根（main 启动注入；M4.2 拍板=C:/AI/tuwen 书库根，
// 书=其子目录）。workRoot() 本体在文件尾「书库根多书锚」段（book 覆写版）。
var workRootValue string

// SetWorkRoot 注入书目录（main 解析 GAEA_WENXUE_WORKDIR 后调用）。
func SetWorkRoot(root string) { workRootValue = root }

// CharLib 角色库只读客户端缝（main 注入；nil=未初始化，工具按 V4 同文案报）。
var CharLib *characterlib.Store

// charlibHumanReason 角色库驱动错误 → 人话短因（2026-12-27 文学场反馈批
// findings L7：character_import 报错文案此前把驱动原文整段透传——「SQL logic
// error: no such column: COALESCE(…)」这类查询片段直接进模型上下文）。原始
// 错误进 stderr 日志，回执只给人话短因；已知形态逐类转译，未知形态不给原文。
func charlibHumanReason(err error) string {
	msg := err.Error()
	switch {
	case strings.Contains(msg, "unable to open database"):
		return "角色库文件不存在或不可读（路径/权限问题）"
	case strings.Contains(msg, "no such table"):
		return "角色库缺数据表（库未初始化或与当前版本不匹配）"
	case strings.Contains(msg, "no such column"):
		return "角色库结构与当前版本不匹配（缺列）"
	case strings.Contains(msg, "not a database"), strings.Contains(msg, "malformed"):
		return "角色库文件损坏或不是有效的 SQLite 库"
	case strings.Contains(msg, "locked"), strings.Contains(msg, "busy"):
		return "角色库被占用（稍后重试即可）"
	case strings.Contains(msg, "closed"):
		return "角色库连接已关闭（重启旁车后重试）"
	default:
		return "角色库内部错误（详情已记旁车日志）"
	}
}

func charlibByID(id string) (*characterlib.Character, error) {
	if CharLib == nil {
		return nil, fmt.Errorf("角色库未初始化")
	}
	id = strings.TrimSpace(id)
	c, err := CharLib.Get(id)
	if err != nil {
		fmt.Fprintf(os.Stderr, "[wenxue] charlib Get(id=%s) 失败: %v\n", id, err)
		return nil, fmt.Errorf("按 id 读取角色库卡「%s」失败：%s——先重试一次；仍失败检查角色库文件（角色面板可见），或改按 name 导入", id, charlibHumanReason(err))
	}
	if c == nil {
		return nil, fmt.Errorf("角色库无 id=%s 的角色", id)
	}
	return c, nil
}

func charlibByName(name string) (*characterlib.Character, error) {
	if CharLib == nil {
		return nil, fmt.Errorf("角色库未初始化")
	}
	name = strings.TrimSpace(name)
	if name == "" {
		return nil, fmt.Errorf("name 不能为空")
	}
	items, _, err := CharLib.List(name, "", false, 50, 0)
	if err != nil {
		fmt.Fprintf(os.Stderr, "[wenxue] charlib List(name=%s) 失败: %v\n", name, err)
		return nil, fmt.Errorf("按名查询角色库「%s」失败：%s——先重试一次；仍失败检查角色库文件（角色面板可见），或改传 id 精确导入", name, charlibHumanReason(err))
	}
	var exact []characterlib.Character
	for i := range items {
		if strings.EqualFold(strings.TrimSpace(items[i].Name), name) {
			exact = append(exact, items[i])
		}
	}
	switch len(exact) {
	case 1:
		return &exact[0], nil
	case 0:
		if len(items) == 0 {
			return nil, fmt.Errorf("角色库无「%s」——先在角色面板建库卡，或用 wenxue_character_write 从零撰写", name)
		}
		near := make([]string, 0, min(len(items), 5))
		for i, c := range items {
			if i >= 5 {
				break
			}
			near = append(near, c.Name)
		}
		return nil, fmt.Errorf("角色库无同名「%s」，近似命中：%s——可改传 id 精确导入", name, strings.Join(near, "、"))
	default:
		ids := make([]string, 0, len(exact))
		for _, c := range exact {
			ids = append(ids, c.ID)
		}
		return nil, fmt.Errorf("角色库命中多张同名卡（id: %s）——请传 id 精确导入", strings.Join(ids, "、"))
	}
}

// wenxueExportDeliverable 组装交付（V4 App 方法的旁车形态）：走 M3.4 移植的
// longdocs 交付链（create_docx.py 物化 + LibreOffice TOC 两遍法，book_build 与
// longdoc_build 原本同链）。返回（结果, 降级备注, 错误）。
func wenxueExportDeliverable(in ExportDeliverableInput) (ExportDeliverableResult, string, error) {
	return longdocs.ExportDeliverable(in)
}

// 交付链类型与帮手的本地别名（book_build 逐字代码用裸名）。
type (
	ExportDeliverableInput  = longdocs.ExportDeliverableInput
	ExportDeliverableResult = longdocs.ExportDeliverableResult
	ExportTocEntry          = longdocs.ExportTocEntry
)

func docxScriptSupports(script, flag string) bool { return longdocs.DocxScriptSupports(script, flag) }

func wenxueCreateDocxScript() string { return longdocs.FindCreateDocxScript() }

func measureTocEntries(in ExportDeliverableInput,
	export func(ExportDeliverableInput) (ExportDeliverableResult, error),
	resolve func(string) (string, error)) ([]ExportTocEntry, error) {
	return longdocs.MeasureTocEntries(in, export, resolve)
}

// sessionFenceHit 会话件围栏命中判定（V4 builtin.SessionDirFenceRule 同语义）。
func sessionFenceHit(p string) bool {
	lower := strings.ToLower(filepath.ToSlash(p))
	segs := strings.Split(strings.TrimPrefix(lower, "/"), "/")
	for i := 0; i+1 < len(segs); i++ {
		if segs[i] == ".gaea" && segs[i+1] == "sessions" {
			return true
		}
	}
	return false
}

// sessionFenceErr 会话件围栏拒绝（V4 builtin.SessionDirDenied* 的 MCP 裸 error
// 形态；V4 的 Failure 结构化字段在旁车无消费方）。
func sessionFenceErr(op, p string) error {
	return fmt.Errorf("SESSION_DENIED: 会话件围栏拒绝%s %s。.gaea/sessions/ 下是引擎内部事件流（逐行巨大必撞输出预算截断，且写改即污染会话历史）。正文与笔记落工作空间常规目录", op, p)
}

// shortHash 哈希展示截断（V4 office_longdoc_tools.go 同款）。
func shortHash(h string) string {
	if len(h) > 16 {
		return h[:16] + "…"
	}
	return h
}

// randomSuffix 短随机后缀（V4 gaea_data_backup.go 同款；staging 防同秒撞名）。
func randomSuffix(n int) string {
	const chars = "abcdefghijklmnopqrstuvwxyz0123456789"
	b := make([]byte, n)
	rng := rand.New(rand.NewSource(time.Now().UnixNano()))
	for i := range b {
		b[i] = chars[rng.Intn(len(chars))]
	}
	return string(b)
}

// wxResolve 书工作区路径解析（V5 P1-① 口径，costlib clResolveWithin 同语义，
// 对 V4 wspath.ResolveRelWithin 严格式的声明偏离）：
//   - 绝对路径=显式意图直通（书目录=文学会话工作区，随项目任意；旁车进程 cwd
//     防不住也不该防——M4.2 实机：DSH 起旁车 cwd=宿主根，严格式会把书外路径
//     全拒）；
//   - 相对路径锚 workRoot 兜底，.. 穿越越出 root 即拒（与 V4 相对路径语义一致）。
//     2026-12-27 审计补上：此前这里写的是「.. 穿越由调用方 Within 判定兜住」，而
//     chapter_write / chapter_patch / character_write / timeline_append 四个写入点与
//     读入口实际都没判——`{"path":"../逃逸.md"}` 会落到书目录之外（V4 回归
//     TestWenxueToolsRejectPathEscape 随测试移植回来才钉出来）。收在这里而不是
//     散在各调用点：产品代码里没有任何合法的 `../` 相对用法（书锚另有同款拒绝）。
func wxResolve(root, want string) (string, error) {
	slashed := filepath.FromSlash(strings.TrimSpace(want))
	if filepath.IsAbs(slashed) {
		return filepath.Clean(slashed), nil
	}
	if strings.TrimSpace(root) == "" {
		return "", fmt.Errorf("工作区根目录为空")
	}
	absRoot, err := filepath.Abs(root)
	if err != nil {
		return "", fmt.Errorf("根目录解析失败 %q: %w", root, err)
	}
	abs := filepath.Clean(filepath.Join(absRoot, slashed))
	if r, rerr := filepath.Rel(absRoot, abs); rerr != nil || r == ".." || strings.HasPrefix(r, ".."+string(filepath.Separator)) {
		return "", fmt.Errorf("相对路径越出工作区根（.. 穿越被拒）: %s——只接受书目录内的相对路径或绝对路径", want)
	}
	return abs, nil
}

// ── 书库根多书锚（V5 偏离：书库根=tuwen，书=子目录；取代 V4「当前书」选择）──

// bookOverride 本次调用的书锚（Execute 层从可选 book 参数解析；只在 execMu
// 保护下的单次执行期间有效——见 wenxue_tools.go 的 Execute）。
var bookOverride string

// applyBookOverride 解析可选 book 参数：绝对路径直存；相对名锚书库根。
func applyBookOverride(args json.RawMessage) {
	bookOverride = bookAnchorOf(args)
}

// bookAnchorOf 从一次调用的参数里解书锚，不碰包级状态（缓存装配层问 CachePaths
// 时，那次调用的 bookOverride 可能还没设、或已被并发调用改掉——读它会串书）。
func bookAnchorOf(args json.RawMessage) string {
	if len(args) == 0 {
		return ""
	}
	var p struct {
		Book string `json:"book"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return ""
	}
	return strings.TrimSpace(p.Book)
}

// workRoot 书工作区根：有 book 覆写时=书目录（绝对直通/相对锚书库根，不存在
// 也原样返回——调用方按「目录探测失败」如实报错，不给静默回根）；否则=书库根。
func workRoot() string {
	return workRootFor(bookOverride)
}

// workRootFor 给定书锚下的工作区根（语义同 workRoot）。
func workRootFor(book string) string {
	book = strings.TrimSpace(book)
	if book == "" {
		return workRootValue
	}
	if filepath.IsAbs(book) {
		return filepath.Clean(book)
	}
	return filepath.Clean(filepath.Join(workRootValue, book))
}

// ExportListChapters / ExportListFinalChapters 面板书架跨包口（逐书轻统计）。
// ChapterMeta 是章节元信息的包外别名（HTTP 面要给清单条目补字段，得能写出类型名）。
type ChapterMeta = wenxueChapterMeta

func ExportListChapters(root string) []ChapterMeta      { return wenxueListChapters(root) }
func ExportListFinalChapters(root string) []ChapterMeta { return wenxueListFinalChapters(root) }

// ExportFindDir / ExportReadBookFile 面板设定/阅读跨包口。
func ExportFindDir(root, kind string) string { return wenxueFindDir(root, kind) }

// ExportReadBookFile 读书内文本文件（设定/定稿页签）：绝对=直通（限书库根内
// 由调用方以 book 目录校验），相对锚 workRoot；上限 512KB 防巨文件。
func ExportReadBookFile(path string) (string, error) {
	abs, err := wenxueResolveBookPath(path)
	if err != nil {
		return "", err
	}
	info, err := os.Stat(abs)
	if err != nil {
		return "", err
	}
	if info.IsDir() {
		return "", fmt.Errorf("是目录不是文件: %s", path)
	}
	if info.Size() > 512<<10 {
		return "", fmt.Errorf("文件 %s 超过 512KB 上限（阅读面不收巨档）", path)
	}
	raw, err := os.ReadFile(abs)
	if err != nil {
		return "", err
	}
	return string(raw), nil
}

// ExportListBookCharacters 面板跨包口：书内角色卡清单（角色/*.md）。
func ExportListBookCharacters(root string) []map[string]any { return wenxueListCharacters(root) }
