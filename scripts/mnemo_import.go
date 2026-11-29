//go:build ignore

// mnemo_import.go — 旧记忆库（Hephaestus.db）导入新记忆体系的工具（2026-11-29
// 记忆体系从零重建·步 1 导入器 / 步 5 真导）。
//
// 旧库只读打开；默认 DryRun 只出报告、一个字节都不写。用户看过报告（尤其是
// 待认领的桶与建议候选）并确认后，才用 -apply 真导：真导前自动整库备份，重跑
// 幂等（已有同名一律跳过）。带上 -alias 可以把上一轮落进待认领的桶认领到现
// 工作区。
//
// 用法（仓根）：
//
//	go run scripts/mnemo_import.go                      # 只读报告（基准时刻 = 2026-11-28 当天收盘）
//	go run scripts/mnemo_import.go -apply -yes 导入     # 真导（先备份旧库）
//	go run scripts/mnemo_import.go -apply -yes 导入 -alias "D--新工作-沿江一公里-南岸=D:\新工作\南岸"
//
// 可选：-db（旧库路径）、-asof（「在用」判定基准时刻，RFC3339）、-root（记忆根，
// 缺省 %APPDATA%\gaea\memory）、-board（目标板块，缺省 office）。
//
// 依赖装配与步 3 引擎接线同一口径；脚本独立 main，必须带 //go:build ignore。
package main

import (
	"context"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/mnemo"
)

func main() {
	var (
		db      = flag.String("db", filepath.Join(config.MemoryUserDir(), "Hephaestus.db"), "旧库路径")
		asOf    = flag.String("asof", "2026-11-28T23:59:59+08:00", "「在用」判定基准时刻（用户看到 53 条的那天收盘）")
		root    = flag.String("root", mnemo.RootUnder(config.MemoryUserDir()), "记忆根")
		board   = flag.String("board", mnemo.BoardOffice, "目标板块")
		apply   = flag.Bool("apply", false, "真导（缺省只读报告）")
		aliases = flag.String("alias", "", "搬迁表：目录键=现工作区路径，多对用 ; 分隔")
		yes     = flag.String("yes", "", "真导确认暗号：必须是 导入")
	)
	flag.Parse()
	if err := run(*db, *asOf, *root, *board, *apply, *aliases, *yes); err != nil {
		fmt.Println("失败:", err)
		os.Exit(1)
	}
}

func run(dbPath, asOfRaw, root, board string, apply bool, aliases, yes string) error {
	asOf, err := time.Parse(time.RFC3339, asOfRaw)
	if err != nil {
		return fmt.Errorf("-asof 不是 RFC3339 时刻: %w", err)
	}
	alias, err := parseAliases(aliases)
	if err != nil {
		return err
	}
	store, err := mnemo.Open(mnemo.Options{Root: root})
	if err != nil {
		return err
	}
	defer store.Close()

	// 默认只读报告；真导必须显式 -apply，并且带对暗号（写的是用户持久化数据）。
	if apply && yes != "导入" {
		return fmt.Errorf("-apply 会写入记忆根并在旧库旁落备份，须再加 -yes 导入 确认")
	}
	opts := mnemo.ImportOptions{
		LegacyDB:        dbPath,
		Board:           board,
		AsOf:            asOf,
		KnownWorkspaces: knownWorkspaces(),
		WorkspaceAlias:  alias,
		DryRun:          !apply,
	}
	rep, err := store.ImportLegacy(context.Background(), opts)
	if err != nil {
		return err
	}
	printReport(rep)
	if apply && !rep.DryRun {
		fmt.Printf("\n已写入记忆根：%s\n", root)
	}
	return nil
}

// knownWorkspaces 与旧中枢同口径：当前 + 最近工作区。
func knownWorkspaces() []string {
	seen := map[string]bool{}
	var out []string
	add := func(p string) {
		p = strings.TrimSpace(p)
		if p == "" || seen[strings.ToLower(filepath.Clean(p))] {
			return
		}
		seen[strings.ToLower(filepath.Clean(p))] = true
		out = append(out, p)
	}
	if wd, err := os.Getwd(); err == nil {
		add(wd)
	}
	for _, p := range config.LoadRecentWorkspaces() {
		add(p)
	}
	return out
}

func parseAliases(raw string) (map[string]string, error) {
	out := map[string]string{}
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return out, nil
	}
	for _, pair := range strings.Split(raw, ";") {
		k, v, ok := strings.Cut(strings.TrimSpace(pair), "=")
		if !ok || strings.TrimSpace(k) == "" || strings.TrimSpace(v) == "" {
			return nil, fmt.Errorf("-alias 每一项应是 目录键=路径，收到 %q", pair)
		}
		out[strings.TrimSpace(k)] = strings.TrimSpace(v)
	}
	return out, nil
}

func printReport(rep mnemo.ImportReport) {
	mode := "只读报告（未写入任何文件）"
	if !rep.DryRun {
		mode = "真导"
	}
	fmt.Printf("== 旧记忆库导入 · %s\n", mode)
	fmt.Printf("   目标板块 %s · 基准时刻 %s\n", mnemo.BoardLabel(firstBoard(rep)), rep.AsOf.Format("2006-01-02 15:04:05Z07:00"))
	fmt.Printf("   旧库 facts 全量 %d：在用 %d、衰减不导 %d、失效不导 %d、归档不导 %d\n",
		rep.LegacyTotal, len(rep.Items), rep.Decaying, rep.Invalid, rep.Archived)
	if rep.DryRun {
		fmt.Printf("   真导时将写入 %d 条\n", len(rep.Items))
	} else {
		fmt.Printf("   已导入 %d、跳过 %d（目标已有同名）\n", rep.Imported, rep.Skipped)
		if rep.Backup != "" {
			fmt.Printf("   旧库备份：%s\n", rep.Backup)
		}
	}
	byLoc := map[string][]mnemo.ImportItem{}
	var order []string
	for _, it := range rep.Items {
		k := it.To.String()
		if _, ok := byLoc[k]; !ok {
			order = append(order, k)
		}
		byLoc[k] = append(byLoc[k], it)
	}
	sort.Strings(order)
	for _, k := range order {
		items := byLoc[k]
		pinned := 0
		for _, it := range items {
			if it.Pinned {
				pinned++
			}
		}
		fmt.Printf("   → %s：%d 条", k, len(items))
		if pinned > 0 {
			fmt.Printf("（其中 %d 条原为常驻规则，导入为固化）", pinned)
		}
		fmt.Println()
	}
	for _, b := range rep.Unclaimed {
		fmt.Printf("   ！待认领 %s：%d 条\n", b.Bucket, len(b.Names))
		for _, n := range b.Names {
			fmt.Printf("       %s\n", n)
		}
		if len(b.Suggest) > 0 {
			fmt.Printf("      建议候选（末段同名，需用户确认后用 -alias 指定）：\n")
			for _, s := range b.Suggest {
				fmt.Printf("       %s\n", s)
			}
		}
	}
	skipped := map[string]int{}
	for _, it := range rep.Items {
		if it.Skipped != "" {
			skipped[it.Skipped]++
		}
	}
	if len(skipped) > 0 {
		fmt.Println("   跳过明细：")
		for reason, n := range skipped {
			fmt.Printf("       %d 条：%s\n", n, reason)
		}
	}
}

func firstBoard(rep mnemo.ImportReport) string {
	for _, it := range rep.Items {
		return it.To.Board
	}
	return mnemo.BoardOffice
}
