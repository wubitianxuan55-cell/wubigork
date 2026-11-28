package app

// ── 记忆中枢只读服务绑定（2026-11-28 记忆中枢重构·包1）────────────────
//
// 服务本体在 internal/gaea/memhub（只读：列 / 汇总，归属与隐私在服务内强制）。
// 本文件只按当前环境装配依赖并开三个只读绑定；写操作不在这个面上，沿用各库
// 既有绑定。

import (
	"database/sql"
	"path/filepath"
	"runtime"
	"strings"

	"github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/db"
	"github.com/gaea/gaea/internal/gaea/memhub"
)

// memHubDepsOverride 测试注入的服务依赖（避免触碰真实用户库）。
var memHubDepsOverride *memhub.Deps

// SetMemHubDepsForTest 注入记忆中枢只读服务的依赖（测试用）；nil = 恢复按真实
// 环境装配。
func SetMemHubDepsForTest(d *memhub.Deps) { memHubDepsOverride = d }

// memHub 按当前环境装配只读服务。工作区可切换，每次调用重新构造、不缓存。
func (a *App) memHub() *memhub.Service {
	if memHubDepsOverride != nil {
		return memhub.New(*memHubDepsOverride)
	}
	userDir := config.MemoryUserDir()
	wxDir := wenxueBrainDir()
	open := func(dir string) *sql.DB {
		if dir == "" {
			return nil
		}
		return db.GetDatabase(dir)
	}
	return memhub.New(memhub.Deps{
		Office: memhub.OfficeDeps{
			UserDir:          userDir,
			DB:               func() *sql.DB { return open(userDir) },
			CurrentWorkspace: gaeaCwd(),
			Workspaces:       memHubOfficeWorkspaces,
		},
		Wenxue: memhub.WenxueDeps{
			Dir:        wxDir,
			DB:         func() *sql.DB { return open(wxDir) },
			Workspaces: memHubWenxueWorkspaces,
		},
		Whisper: memhub.WhisperDeps{
			Root:        a.whisperDataRootSafe(),
			AdultMode:   false, // 中枢是工位面板上的只读透镜，恒按关闭处理
			PersonaName: a.memHubPersonaName,
		},
		ProfileDB: func() *sql.DB { return open(userDir) },
		Docs:      memHubDocs,
	})
}

// memHubOfficeWorkspaces 已知办公工作区（当前 + 最近），与数据库库页同口径
// （databaseRoots：归一去重、过滤已不存在的目录）。它同时是跨工作区读取的白名单。
func memHubOfficeWorkspaces() []memhub.Workspace {
	cur := gaeaCwd()
	roots := databaseRoots()
	out := make([]memhub.Workspace, 0, len(roots))
	for _, root := range roots {
		out = append(out, memhub.Workspace{
			Path:    root,
			Name:    filepath.Base(filepath.Clean(root)),
			Current: memHubSamePath(root, cur),
		})
	}
	return out
}

// memHubWenxueWorkspaces 全部书工作空间，带隐藏标记——中枢据此判断图文脑里的
// 项目桶哪些属于隐藏作品。
func memHubWenxueWorkspaces() []memhub.Workspace {
	views := wenxueAllWorkspaces()
	out := make([]memhub.Workspace, 0, len(views)+1)
	// 没选书时引擎的 Cwd 是图文根本身，记忆落在「根」这个桶里——它也算一本
	// 「书」。不列进来，这部分事实就成了对不回的桶，被当作不可证明不隐藏而隐藏。
	root, current := wenxueWorkspaceRoot(), wenxueWorkspace()
	out = append(out, memhub.Workspace{
		Path:    root,
		Name:    "（未选书）",
		Current: wenxueSamePath(root, current),
	})
	for _, v := range views {
		out = append(out, memhub.Workspace{
			Path:    v.Path,
			Name:    v.Name,
			Current: v.Current,
			Hidden:  wenxuePrivacyBookHidden(v.Name),
		})
	}
	return out
}

// memHubSamePath 工作区路径相等判定：Windows 大小写不敏感，其余平台敏感。
func memHubSamePath(a, b string) bool {
	x, y := filepath.Clean(a), filepath.Clean(b)
	if runtime.GOOS == "windows" {
		return strings.EqualFold(x, y)
	}
	return x == y
}

// memHubPersonaName 人格 id → 展示名；查不到给回 id。
func (a *App) memHubPersonaName(id string) string {
	if a.whisperState == nil {
		return id
	}
	for _, p := range a.WhisperGetPersonalities() {
		if p.ID == id && strings.TrimSpace(p.Label) != "" {
			return p.Label
		}
	}
	return id
}

// memHubDocs 当前工作区的板块脑文档；办公引擎未就绪时 ok=false。
func memHubDocs() ([]memhub.Doc, bool) {
	c := gaeaCtrl()
	if c == nil {
		return nil, false
	}
	set := c.Memory()
	if set == nil {
		return nil, false
	}
	out := make([]memhub.Doc, 0, len(set.Docs))
	for _, d := range set.Docs {
		out = append(out, memhub.Doc{Path: d.Path, Scope: string(d.Scope), Body: d.Body})
	}
	return out, true
}

// GaeaMemorySources 返回各记忆来源（办公 / 板块脑文档 / 画像 / 图文 / 聊天）的
// 可用性与规模。只读。
func (a *App) GaeaMemorySources() []memhub.SourceView {
	return nonNilSlice(a.memHub().Sources())
}

// GaeaMemoryEntries 按范围列各来源的记忆（统一条目模型）。只读；Workspace 必须
// 在已知工作区清单内，否则报错——不按任意路径去读项目桶。
func (a *App) GaeaMemoryEntries(f memhub.Filter) (memhub.Page, error) {
	return a.memHub().List(f)
}

// GaeaMemorySummary 按范围出确定性汇总：计数、同题重叠、同库重复、画像冲突、
// 新建时间线。零 LLM、零写入。
func (a *App) GaeaMemorySummary(f memhub.Filter) (memhub.SummaryView, error) {
	return a.memHub().Summary(f)
}
