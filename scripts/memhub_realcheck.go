//go:build ignore

// memhub_realcheck.go — 记忆中枢只读服务的真实数据探针（2026-11-28 记忆中枢重构）。
//
// 不启动壳、不写任何库：按 app 层同一套依赖装配 memhub 服务，对着本机真实数据
// 打印来源清单、工作区分布与各来源条数。用来核对「中枢看到的是不是真实库」——
// 图文脑「读错项目桶」那个 bug 就是靠这类核对发现的：线上图文脑只有一个
// 「天下第一」桶，旧实现按 gaea 进程目录找桶，恒读空。
//
// 用法（仓根）：
//
//	go run scripts/memhub_realcheck.go [-workspace <办公工作区路径>]
//
// 依赖装配与 internal/app/gaea_memhub.go 同一口径；那边改了这边要跟着改。
// 脚本独立 main，必须带 //go:build ignore（仓内先例：ctx_realcheck.go）。
package main

import (
	"database/sql"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"github.com/gaea/gaea/internal/config"
	gaeacfg "github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/db"
	"github.com/gaea/gaea/internal/gaea/memhub"
)

func main() {
	wsFlag := flag.String("workspace", "", "当前办公工作区路径（缺省取进程工作目录）")
	flag.Parse()

	userDir := gaeacfg.MemoryUserDir()
	current := strings.TrimSpace(*wsFlag)
	if current == "" {
		current, _ = os.Getwd()
	}
	officeWS := officeWorkspaces(current)
	wxDir := ""
	if userDir != "" {
		wxDir = filepath.Join(userDir, "wenxue-brain")
	}
	svc := memhub.New(memhub.Deps{
		Office: memhub.OfficeDeps{
			UserDir:          userDir,
			DB:               func() *sql.DB { return open(userDir) },
			CurrentWorkspace: current,
			Workspaces:       func() []memhub.Workspace { return officeWS },
		},
		Wenxue: memhub.WenxueDeps{
			Dir:        wxDir,
			DB:         func() *sql.DB { return open(wxDir) },
			Workspaces: wenxueWorkspaces,
		},
		Whisper:   memhub.WhisperDeps{Root: filepath.Join(config.DataRoot(), "whisper_data")},
		ProfileDB: func() *sql.DB { return open(userDir) },
	})

	fmt.Println("== 来源清单")
	for _, s := range svc.Sources() {
		note := s.Note
		if note == "" {
			note = "—"
		}
		fmt.Printf("  %-12s available=%-5v count=%-5d %s\n", s.Key, s.Available, s.Count, note)
	}

	for _, sc := range []string{memhub.SpaceWork, memhub.SpacePlay, ""} {
		label := sc
		if label == "" {
			label = "全部（显式）"
		}
		v, err := svc.Summary(memhub.Filter{Space: sc})
		if err != nil {
			fmt.Printf("== 汇总[%s] 读取失败：%v\n", label, err)
			continue
		}
		fmt.Printf("== 汇总[%s] 共 %d 条  按来源=%v  按状态=%v  按模式=%v\n", label, v.Total, v.BySource, v.ByStatus, v.ByMode)
		if sc == memhub.SpaceWork {
			fmt.Printf("   工作区分布（%d 个）：", len(v.Workspaces))
			for _, w := range v.Workspaces {
				name := w.Name
				if w.Unknown {
					name = "（对不回工作区：" + w.Path + "）"
				}
				tag := ""
				if w.Current {
					tag = "*"
				}
				fmt.Printf(" %s%s=%d", name, tag, w.Count)
			}
			fmt.Println()
			fmt.Printf("   同题重叠 %d 组 · 同库重复 %d 对 · 画像冲突 %d 条\n", len(v.Overlaps), len(v.Merges), len(v.Conflicts))
		}
	}

	wx, err := svc.List(memhub.Filter{Sources: []string{memhub.SourceWenxue}})
	fmt.Printf("== 图文记忆（跨书全览）：%d 条", wx.Total)
	if err != nil {
		fmt.Printf("（读取失败：%v）", err)
	}
	fmt.Println()
	for _, e := range wx.Entries {
		fmt.Printf("   [%s] %s（%s）\n", e.WorkspaceName, e.Title, e.Status)
	}
	fmt.Printf("== 归属未知的工作区桶里的办公记忆：%d 条\n", countUnknown(svc))
	if userDir != "" {
		_ = db.CloseDatabase(userDir)
	}
	if wxDir != "" {
		_ = db.CloseDatabase(wxDir)
	}
}

// officeWorkspaces 与 app 层 memHubOfficeWorkspaces 同口径：当前 + 最近工作区。
func officeWorkspaces(current string) []memhub.Workspace {
	seen := map[string]bool{}
	out := []memhub.Workspace{}
	add := func(p string) {
		if p == "" || seen[strings.ToLower(filepath.Clean(p))] {
			return
		}
		seen[strings.ToLower(filepath.Clean(p))] = true
		out = append(out, memhub.Workspace{Path: p, Name: filepath.Base(filepath.Clean(p)), Current: samePath(p, current)})
	}
	add(current)
	for _, r := range gaeacfg.LoadRecentWorkspaces() {
		add(r)
	}
	return out
}

// wenxueWorkspaces 与 app 层 memHubWenxueWorkspaces 同口径：图文根自己 + 根下
// 全部书目录，带隐藏标记。
func wenxueWorkspaces() []memhub.Workspace {
	root := strings.TrimSpace(os.Getenv("GAEA_TUWEN_ROOT"))
	if root == "" {
		root = `C:\AI\tuwen`
	}
	out := []memhub.Workspace{{Path: root, Name: "（未选书）"}}
	hidden := hiddenBooks()
	entries, err := os.ReadDir(root)
	if err != nil {
		return out
	}
	for _, e := range entries {
		if !e.IsDir() || strings.HasPrefix(e.Name(), ".") {
			continue
		}
		isHidden := false
		for _, h := range hidden {
			if strings.EqualFold(h, e.Name()) {
				isHidden = true
			}
		}
		out = append(out, memhub.Workspace{Path: filepath.Join(root, e.Name()), Name: e.Name(), Hidden: isHidden})
	}
	return out
}

func hiddenBooks() []string {
	cfg := config.Load()
	if cfg == nil || strings.TrimSpace(cfg.WenxuePrivacyHiddenBooks) == "" {
		return nil
	}
	var names []string
	if err := json.Unmarshal([]byte(cfg.WenxuePrivacyHiddenBooks), &names); err != nil {
		return nil
	}
	sort.Strings(names)
	return names
}

func open(dir string) *sql.DB {
	if dir == "" {
		return nil
	}
	return db.GetDatabase(dir)
}

func countUnknown(svc *memhub.Service) int {
	page, err := svc.List(memhub.Filter{Sources: []string{memhub.SourceOffice}})
	if err != nil {
		return -1
	}
	n := 0
	for _, e := range page.Entries {
		if e.WorkspaceUnknown {
			n++
		}
	}
	return n
}

func samePath(a, b string) bool {
	return strings.EqualFold(filepath.Clean(a), filepath.Clean(b))
}
