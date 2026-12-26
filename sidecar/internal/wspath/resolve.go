package wspath

// 本文件是「工作区路径归一 / 穿越防护」的唯一真相源（审计 2026-10-02 AP5-09）：
// 收敛前同一语义在 17+ 处各写各的（Clean 前缀、Rel 前缀、段级 ".."、正白名单），
// 且 internal/app/gaea_lint.go 等站点零校验——`rel="../../x"` 经 filepath.Join
// 清洗后直接落到工作区外被 os.Stat/os.ReadFile 消费。
//
// 两个原语，两种语义层，不要互相替代：
//
//	Within(root, target)            「target 是否落在 root 内」（含 root 本身）——
//	                                绝对/相对皆可，多根站点循环调用；
//	ResolveRelWithin(root, rel)      「把工作区相对路径 rel 解析成 root 内的绝对
//	                                路径，越界即错」——rel 必须是相对形态。
//
// 为什么不做成同一个函数：Within 的入参是**已解析路径**（调用方自持根白名单策略，
// 如 imagePathWithinAny / withinReadRoots / builtin.confine），ResolveRelWithin 的
// 入参是**未解析的相对路径**且必须回传解析结果 + 具体错因（绝对路径 / 卷相对 /
// 穿越三类错误调用方要分头提示）。硬并会让「允许绝对路径」的站点（预览、列举、
// 论文转换、证据复核）被迫自造旁路，正是本批要消灭的重复来源。
//
// 已知不覆盖（留池，勿在本层偷偷加）：符号链接/目录联接逃逸（需 EvalSymlinks，
// 见 internal/gaea/tool/builtin/confine.go 的 realPath 口径）。

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// 三类拒绝原因（调用方 errors.Is 分辨，措辞由调用方自持）。
var (
	// ErrPathAbsolute rel 是绝对路径（含 Windows 盘符、UNC、`\\?\` 设备路径）。
	ErrPathAbsolute = errors.New("wspath: 绝对路径不是工作区相对路径")
	// ErrPathVolume rel 是卷相对路径（Windows `C:foo` 形态：带卷名但非绝对）。
	ErrPathVolume = errors.New("wspath: 卷相对路径不是工作区相对路径")
	// ErrPathEscape rel 归一后越出 root（`..` 穿越、跨盘符等）。
	ErrPathEscape = errors.New("wspath: 路径越出根目录")
)

// Within 判断 target 是否落在 root 内（target == root 或在其子树下）。
//
// 口径：两侧 Abs + Clean 后用 filepath.Rel 判定——跨盘符返回 false；靠
// Rel 而非字符串前缀，故 `C:\ws-other` 不算 `C:\ws` 之内（前缀法会误判）。
// Windows 上大小写不敏感由 filepath.Rel 承担（实测：Rel(`C:\ws`,`c:\WS\x`)
// = `x`），因此 `C:\WS\x` 判为在 `C:\ws` 内——与文件系统语义一致。
//
// root/target 为空或解析失败一律 false（fail-closed；空 root 不再是「无约束」）。
// 语义与 internal/gaea/tool/builtin 的 within(root,path) 逐条一致（该处已改为
// 转调本函数），两者输入的绝对化方式不同：本函数自行 Abs（相对入参按进程 cwd
// 解析），builtin 传入的是 realPath 结果。
func Within(root, target string) bool {
	if strings.TrimSpace(root) == "" || strings.TrimSpace(target) == "" {
		return false
	}
	absRoot, err := filepath.Abs(filepath.FromSlash(root))
	if err != nil {
		return false
	}
	absTarget, err := filepath.Abs(filepath.FromSlash(target))
	if err != nil {
		return false
	}
	rel, err := filepath.Rel(absRoot, absTarget)
	if err != nil {
		return false // 跨盘符等：不可比 → 不在内
	}
	return rel == "." || (rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator)))
}

// ResolveRelWithin 把工作区相对路径 rel 解析为 root 内的绝对路径。
//
// 契约（逐条写清，别猜）：
//
//	rel == ""          → 返回 Clean(root) 本身（「工作区根」是合法落点，
//	                     与 GaeaListDir("") 的既有语义一致）
//	rel == "."         → 同上，返回 root 本身
//	rel == "sub/../b"  → 允许：Clean 后 `b` 仍在 root 内（不过度拒绝，
//	                     GaeaListDir 既有用例依赖 `sub/..\sub` 形态）
//	rel 含 `..` 逃逸    → ErrPathEscape（`..`、`../x`、`..\x`、`a/../../x`、
//	                     `C:\a\..\..\..\x` 归一后越界者）
//	rel 绝对路径        → ErrPathAbsolute（`C:\x`、`C:/x`、`\\srv\share\x`、`\\?\C:\x`）
//	rel 卷相对          → ErrPathVolume（`C:foo`：带卷名但非绝对）
//	rel 无卷根路径      → 允许且落在 root 内：Windows 上 `\x`/`/x` 的 IsAbs 为
//	                     false，filepath.Join 视作 root 下 `root\x`（不逃逸）
//	root 为空/不可解析  → 错误（fail-closed）
//
// 返回的是**未解析符号链接**的绝对路径（Clean + Abs 口径）；需要防符号链接
// 逃逸的站点自行再走 EvalSymlinks（见包注释的留池项）。
// 本函数不做 TrimSpace（调用方自持该口径：GaeaReadFile/GaeaWriteFile/
// resolveWorkspacePath 各自先 trim，其它站点不 trim）。
func ResolveRelWithin(root, rel string) (string, error) {
	if strings.TrimSpace(root) == "" {
		return "", fmt.Errorf("%w: 根目录为空", ErrPathEscape)
	}
	absRoot, err := filepath.Abs(filepath.FromSlash(root))
	if err != nil {
		return "", fmt.Errorf("wspath: 根目录解析失败 %q: %w", root, err)
	}
	slashed := filepath.FromSlash(rel)
	if filepath.IsAbs(slashed) {
		return "", fmt.Errorf("%w: %s", ErrPathAbsolute, rel)
	}
	if vol := filepath.VolumeName(slashed); vol != "" {
		return "", fmt.Errorf("%w: %s", ErrPathVolume, rel)
	}
	clean := "."
	if rel != "" {
		clean = filepath.Clean(slashed)
	}
	joined := filepath.Join(absRoot, clean)
	if !Within(absRoot, joined) {
		return "", fmt.Errorf("%w: %s", ErrPathEscape, rel)
	}
	return joined, nil
}

// RelIfWithin 声明写路径的宽容解析（2026-11-21 反馈 P2-11：同一批工具四种
// 路径口径互不兼容，output_path 传绝对路径被「须为工作区相对路径」拒）：
// 工作区内绝对路径自动转相对再走 ResolveRelWithin（工作区外仍拒）；相对
// 路径行为与旧口径逐字节一致。声明路径=实际落点 语义不变——只是入口不再
// 逼模型换写法。
func RelIfWithin(root, p string) (string, error) {
	q := strings.TrimSpace(p)
	if q == "" {
		return "", fmt.Errorf("%w: %s", ErrPathEscape, p)
	}
	fromSlash := filepath.FromSlash(q)
	if filepath.IsAbs(fromSlash) {
		absRoot, err := filepath.Abs(filepath.FromSlash(root))
		if err != nil {
			return "", fmt.Errorf("wspath: 根目录解析失败 %q: %w", root, err)
		}
		if !Within(absRoot, filepath.Clean(fromSlash)) {
			return "", fmt.Errorf("%w: %s（绝对路径须在工作区内；工作区外路径仍拒）", ErrPathEscape, p)
		}
		rel, err := filepath.Rel(absRoot, filepath.Clean(fromSlash))
		if err != nil {
			return "", fmt.Errorf("%w: %s", ErrPathEscape, p)
		}
		return ResolveRelWithin(root, rel)
	}
	return ResolveRelWithin(root, q)
}

// ── 会话工作区锚（2026-12-24 太化南厂基坑支护实测反馈 1.1）──────────────────
//
// 旁车是宿主开机拉起的常驻单例，MCP 链不送会话 cwd——进程级的「工作区根」在 V5
// 实为启动根（宿主根），技能让模型写「方案/交付/x.docx」这类工作区相对路径时，
// 文件就落到了 C:\AI\Gaea\ 下。会话工作区只有模型知道，旁车只能从本次调用的
// 参数里推：绝对路径向上找含 .gaea 子目录的祖先。

// MarkerDir 工作区标记目录：Gaea 工作空间规范在工作区根播种 .gaea/（work/、
// templates/、skills/…）。
const MarkerDir = ".gaea"

// workspaceSigns 工作区特征：只有 .gaea 不够——用户主目录也有一份 ~/.gaea
// （用户级技能目录），单看它会一路找到 C:\Users\<用户> 把主目录认成工作区
// （本函数首版即被单测当场拦下）。带以下之一才算工作区根。
var workspaceSigns = []string{
	filepath.Join(MarkerDir, "work"), // 播种的过程件目录
	"AGENTS.md",                      // 工作区规范（播种器写入 / 用户自建）
	"项目文件台账.md",                      // 播种的根台账
}

// InferWorkspace 从绝对路径向上找最近一个「含 .gaea 且带工作区特征」的祖先目录；
// 找不到返回空串（调用方按「推不出工作区」处理，不许猜）。路径本身不存在也可以
// 推（新建的落点）——只看目录链。用户主目录不认（那里的 .gaea 是技能目录）。
func InferWorkspace(absPath string) string {
	p := strings.TrimSpace(absPath)
	if p == "" || !filepath.IsAbs(filepath.FromSlash(p)) {
		return ""
	}
	dir := filepath.Clean(filepath.FromSlash(p))
	if fi, err := os.Stat(dir); err == nil && !fi.IsDir() {
		dir = filepath.Dir(dir)
	}
	home, _ := os.UserHomeDir()
	for {
		// 主目录排除（2026-12-26 审计 B9）：Windows 路径大小写不敏感——
		// UserHomeDir 给 C:\Users\X 而入参是 c:\users\x 时按 != 比较排除失效，
		// 主目录（用户级 ~/.gaea + 自建 AGENTS.md 是现实组合）会被认成工作区
		// 锚。EqualFold 归一；UserHomeDir 出错（home=""）时不排除——没法排，
		// 特征判定（.gaea+工作区特征）兜着，这里只不装作排过了。
		if !sameHomeDir(dir, home) && isWorkspaceRoot(dir) {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return ""
		}
		dir = parent
	}
}

// sameHomeDir 目录等同（2026-12-26 审计 B9）：Clean + 大小写不敏感（Windows
// 文件系统语义，与 Within 的 Rel 判定口径一致）；任一侧为空=取不到主目录，
// 不视为同目录（不排除）。
func sameHomeDir(a, b string) bool {
	if strings.TrimSpace(a) == "" || strings.TrimSpace(b) == "" {
		return false
	}
	return strings.EqualFold(filepath.Clean(filepath.FromSlash(a)), filepath.Clean(filepath.FromSlash(b)))
}

func isWorkspaceRoot(dir string) bool {
	if fi, err := os.Stat(filepath.Join(dir, MarkerDir)); err != nil || !fi.IsDir() {
		return false
	}
	for _, s := range workspaceSigns {
		if _, err := os.Stat(filepath.Join(dir, s)); err == nil {
			return true
		}
	}
	return false
}

// AnchorFromPaths 依次对候选路径调 InferWorkspace，返回第一个推得的工作区
// （空=都推不出）。相对路径与空串跳过。
func AnchorFromPaths(cands ...string) string {
	for _, c := range cands {
		if ws := InferWorkspace(c); ws != "" {
			return ws
		}
	}
	return ""
}

// CallAnchor 从工具调用参数里推会话工作区锚：显式 workspace（须是绝对路径）>
// keys 依序取第一个能推出工作区的绝对路径。keys 的值可以是字符串、字符串数组
// 或对象数组（longdoc_manifest 的 chapters[].sources 这类——深度优先收集其中的
// 字符串值，对象内按键名排序保证稳定）。返回（工作区锚；非法的 workspace 原值），
// 推不出时工作区锚为空串。
func CallAnchor(args json.RawMessage, keys ...string) (string, string) {
	var m map[string]any
	if err := json.Unmarshal(args, &m); err != nil {
		return "", ""
	}
	if ws, ok := m["workspace"].(string); ok && strings.TrimSpace(ws) != "" {
		ws = strings.TrimSpace(ws)
		if filepath.IsAbs(filepath.FromSlash(ws)) {
			return filepath.Clean(filepath.FromSlash(ws)), ""
		}
		return "", ws
	}
	for _, k := range keys {
		if v, ok := m[k]; ok {
			if ws := anchorInValue(v); ws != "" {
				return ws, ""
			}
		}
	}
	return "", ""
}

// ErrNoWorkspace 新文件落点推不出会话工作区（ResolveNewFile 返回；调用方
// errors.Is 分辨）。措辞与 officetools/longdocs 各自的旧 sentinel 同口径——
// 那两处是独立实例（声明顺序早于本帮手），不强行合并。
var ErrNoWorkspace = errors.New("相对路径无法定位会话工作区")

// ResolveNewFile 新文件落点的路径解析（2026-12-26 审计 B5：把 officetools
// pathBase.writeNew 的口径提成本包共享帮手——diagram_gen / chart_gen /
// proposal_export 这些 2026-12-24 新口径落地时漏掉的写点统一换上）。语义与
// writeNew 逐字一致：
//
//	绝对路径                          → 直通（显式意图，Clean 归一）
//	相对 + 锚（显式 workspace，或 keys 里推出的绝对路径）→ 锚下解析
//	相对 + workspace 给了但不是绝对路径 → 报错（ErrNoWorkspace）
//	相对 + 推不出锚                   → 报错并指路——不再静默落启动根
//	                                    （旁车是常驻单例，启动根是宿主根不是会话
//	                                    工作区；缺省名 chart.png/diagram.png 这类
//	                                    相对名同样按本口径拒绝并指路）
//
// 锚只在本次调用的参数里推（CallAnchor），进程级不留「上次的工作区」。
func ResolveNewFile(boot string, args json.RawMessage, raw, what string, keys ...string) (string, error) {
	q := strings.TrimSpace(raw)
	if q == "" {
		return "", fmt.Errorf("缺少 %s", what)
	}
	fromSlash := filepath.FromSlash(q)
	if filepath.IsAbs(fromSlash) {
		return filepath.Clean(fromSlash), nil
	}
	ws, badWs := CallAnchor(args, keys...)
	if ws != "" {
		return filepath.Join(ws, fromSlash), nil
	}
	if badWs != "" {
		return "", fmt.Errorf("%w：workspace 必须是会话工作目录的绝对路径，收到 %q", ErrNoWorkspace, badWs)
	}
	bootName := strings.TrimSpace(boot)
	if bootName == "" {
		bootName = "（旁车进程目录）"
	}
	return "", fmt.Errorf("%w：%s=%q 是相对路径，本次调用推不出会话工作区（启动根 %s 不是会话工作区）。改传绝对路径（<会话工作目录>/%s），或带 workspace=<会话工作目录的绝对路径>", ErrNoWorkspace, what, raw, bootName, q)
}

func anchorInValue(v any) string {
	switch t := v.(type) {
	case string:
		return InferWorkspace(t)
	case []any:
		for _, e := range t {
			if ws := anchorInValue(e); ws != "" {
				return ws
			}
		}
	case map[string]any:
		keys := make([]string, 0, len(t))
		for k := range t {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for _, k := range keys {
			if k == "markdown" || k == "content" || k == "text" {
				continue // 正文大字段不是路径
			}
			if ws := anchorInValue(t[k]); ws != "" {
				return ws
			}
		}
	}
	return ""
}
