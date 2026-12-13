// migrate.go — V5 方案库落位与数据迁移（M3.1，照造价域同款模式）。
//
//   - provision：按 V4 同款迁移链（SchemaV1..V47，含 proposal_* 六表）建出全新库；
//   - migrate-proposal-from <源库>：拷源库 proposal% 全部表 + 托管图片目录
//     （proposal-assets/objects 按 sha256 落盘的图片二进制），逐表对数 + 图片逐文件
//     对账 + foreign_key_check，任一不过即非零退出。
//
// 口径：源库一律 mode=ro 只读；V4 原库不动。方案域表名边界=前缀 proposal%
// （proposals + proposal_sections/fts/chunks/embed_meta/assets）。
package main

import (
	"database/sql"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"gaea-sidecar/internal/db"
	"gaea-sidecar/internal/dbcopy"
)

// proposalTablePrefix 方案域表名边界。
const proposalTablePrefix = "proposal"

// proposalCopyOrder 域内六张基表的拷贝顺序：父表先于子表（目标库外键开启，
// 字母序会把 proposal_assets 排到 proposals/proposal_sections 前面被 FK 拦）。
// FTS5 影子表（proposal_fts_config/content/data/docsize/idx）不拷——写入虚拟表
// proposal_fts 时由 FTS5 自动维护；虚拟表本身带 rowid 专拷（检索 JOIN
// f.rowid = 小节 id，丢 rowid 全索引错位）。
var proposalCopyOrder = []string{
	"proposals",
	"proposal_sections",
	"proposal_fts",
	"proposal_chunks",
	"proposal_embed_meta",
	"proposal_assets",
}

// ftsShadowSuffix FTS5 影子表后缀（proposal_fts + 后缀），迁移跳过。
var ftsShadowSuffix = []string{"_config", "_content", "_data", "_docsize", "_idx"}

// planTables 枚举源库 proposal% 表并规划拷贝清单：影子表丢弃；域内基表按
// proposalCopyOrder 排序；出现清单外的表直接报错（域边界需要人工确认，不静默丢表）。
func planTables(src *sql.DB) ([]string, error) {
	all, err := dbcopy.SourceTables(src, proposalTablePrefix)
	if err != nil {
		return nil, err
	}
	shadow := func(name string) bool {
		for _, suf := range ftsShadowSuffix {
			if name == "proposal_fts"+suf {
				return true
			}
		}
		return false
	}
	known := map[string]bool{}
	var out []string
	for _, t := range proposalCopyOrder {
		known[t] = false
	}
	for _, t := range all {
		if shadow(t) {
			continue
		}
		if _, ok := known[t]; !ok {
			return nil, fmt.Errorf("源库出现拷贝清单外的方案域表 %s：域边界变化，需人工确认后把表加进 proposalCopyOrder", t)
		}
		known[t] = true
	}
	for _, t := range proposalCopyOrder {
		if known[t] {
			out = append(out, t)
		}
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("源库没有任何方案域表（不是方案库？）")
	}
	return out, nil
}

// resolveProposalDBPath 定位 V5 方案库：显式指定（-db）优先，其次 GAEA_PROPOSAL_DB，
// 再次 $DSH_HOME/storages/gaea-proposal/Hephaestus.db。不回退 V4 AppData。
func resolveProposalDBPath(explicit string) (string, error) {
	p := strings.TrimSpace(explicit)
	if p == "" {
		p = strings.TrimSpace(os.Getenv("GAEA_PROPOSAL_DB"))
	}
	if p == "" {
		home := strings.TrimSpace(os.Getenv("DSH_HOME"))
		if home == "" {
			return "", fmt.Errorf("未指定方案库路径：用 -db 或 GAEA_PROPOSAL_DB，或设置 DSH_HOME")
		}
		p = filepath.Join(home, "storages", "gaea-proposal", "Hephaestus.db")
	}
	return p, nil
}

// provisionTarget 建目录并按迁移链建出目标库（已存在则原样打开、迁移到当前版本）。
func provisionTarget(dbPath string) (*sql.DB, error) {
	userDir := filepath.Dir(dbPath)
	if err := os.MkdirAll(userDir, 0o755); err != nil {
		return nil, fmt.Errorf("创建目录失败: %w", err)
	}
	norm := func(p string) string { return strings.ToLower(filepath.ToSlash(filepath.Clean(p))) }
	if got := norm(db.DatabasePath(userDir)); got != norm(dbPath) {
		return nil, fmt.Errorf("目标路径必须是 %s（GetDatabase 以 userDir/Hephaestus.db 落位）", db.DatabasePath(userDir))
	}
	tgt := db.GetDatabase(userDir)
	if tgt == nil {
		return nil, fmt.Errorf("目标库打开失败（迁移链执行出错，见 stderr 日志）")
	}
	return tgt, nil
}

// assetsDirFor 域数据目录：库所在目录即用户数据目录（V5 口径），托管图片在
// <域目录>/proposal-assets/objects/。
func assetsDirFor(dbPath string) string {
	return filepath.Join(filepath.Dir(dbPath), "proposal-assets")
}

// copyAssets 托管图片整树拷贝。布局：objects/<hash[:2]>/<hash>.<ext>（引擎
// assetPath 按文件名前两级寻址），递归整树走。内容寻址：目标已存在的同名文件
// 直接跳过（sha256 同名即同内容）。返回拷入的（文件数, 字节）。源目录不存在
// 视为零资产（老库可能没有图片）。
func copyAssets(srcRoot, dstRoot string) (int64, int64, error) {
	srcObj := filepath.Join(srcRoot, "objects")
	if _, err := os.Stat(srcObj); err != nil {
		if os.IsNotExist(err) {
			return 0, 0, nil
		}
		return 0, 0, fmt.Errorf("读源图片目录失败: %w", err)
	}
	var files, bytes int64
	err := filepath.WalkDir(srcObj, func(p string, d os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			return nil
		}
		rel, err := filepath.Rel(srcObj, p)
		if err != nil {
			return err
		}
		dstPath := filepath.Join(dstRoot, "objects", rel)
		if info, err := os.Stat(dstPath); err == nil && info.Mode().IsRegular() && info.Size() > 0 {
			return nil
		}
		if err := os.MkdirAll(filepath.Dir(dstPath), 0o755); err != nil {
			return fmt.Errorf("建图片目录失败: %w", err)
		}
		in, err := os.Open(p)
		if err != nil {
			return fmt.Errorf("读源图片 %s 失败: %w", rel, err)
		}
		tmpPath := dstPath + ".tmp"
		out, err := os.Create(tmpPath)
		if err != nil {
			_ = in.Close()
			return fmt.Errorf("写图片 %s 失败: %w", rel, err)
		}
		n, cerr := io.Copy(out, in)
		cerr2 := out.Close()
		cerr3 := in.Close()
		if cerr != nil || cerr2 != nil || cerr3 != nil {
			_ = os.Remove(tmpPath)
			return fmt.Errorf("拷图片 %s 失败: %v", rel, cerr)
		}
		if err := os.Rename(tmpPath, dstPath); err != nil {
			_ = os.Remove(tmpPath)
			return fmt.Errorf("落图片 %s 失败: %w", rel, err)
		}
		files++
		bytes += n
		return nil
	})
	if err != nil {
		return files, bytes, err
	}
	return files, bytes, nil
}

// verifyAssets 图片逐文件对账：源 objects 树下每个文件在目标必须存在且等长
// （sha256 同名即同内容，长度相等即内容一致）。任一缺失/不等长即 fail-closed。
func verifyAssets(srcRoot, dstRoot string) (int, error) {
	srcObj := filepath.Join(srcRoot, "objects")
	if _, err := os.Stat(srcObj); err != nil {
		if os.IsNotExist(err) {
			return 0, nil
		}
		return 0, err
	}
	n := 0
	err := filepath.WalkDir(srcObj, func(p string, d os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			return nil
		}
		rel, err := filepath.Rel(srcObj, p)
		if err != nil {
			return err
		}
		si, err := d.Info()
		if err != nil {
			return err
		}
		di, err := os.Stat(filepath.Join(dstRoot, "objects", rel))
		if err != nil {
			return fmt.Errorf("图片 %s 迁移后缺失: %w", rel, err)
		}
		if si.Size() != di.Size() {
			return fmt.Errorf("图片 %s 对账不平：源 %d 字节 目标 %d 字节", rel, si.Size(), di.Size())
		}
		n++
		return nil
	})
	return n, err
}

// runMigrateProposal 方案域迁移主流程：provision → 拷表 → 序列 → 表对数 →
// 图片拷贝与逐文件对账 → 外键自检。
func runMigrateProposal(sourcePath, dbPath string) error {
	if dbcopy.SameFile(sourcePath, dbPath) {
		return fmt.Errorf("源库与目标库是同一个文件（%s）——迁移是把别的库拷进本库，不能自拷贝：REPLACE 先删后插，父表一拷，级联外键会把小节/图片行清空，随后对数 0=0 假全绿", dbPath)
	}
	tgt, err := provisionTarget(dbPath)
	if err != nil {
		return err
	}
	defer tgt.Close()
	if _, err := os.Stat(sourcePath); err != nil {
		return fmt.Errorf("源库不存在: %s", sourcePath)
	}
	src, err := dbcopy.OpenSourceRO(sourcePath)
	if err != nil {
		return err
	}
	defer src.Close()

	tables, err := planTables(src)
	if err != nil {
		return err
	}
	fmt.Printf("源库方案域表 %d 张（影子表除外，父表先行）：%s\n", len(tables), strings.Join(tables, " "))

	total := int64(0)
	for _, t := range tables {
		var n int64
		if t == "proposal_fts" {
			n, err = dbcopy.CopyTableColumns(src, tgt, t,
				[]string{"rowid", "title", "body", "proposal_id", "section_id"},
				[]string{"rowid", "title", "body", "proposal_id", "section_id"})
		} else {
			n, err = dbcopy.CopyTable(src, tgt, t)
		}
		if err != nil {
			return err
		}
		total += n
	}
	if err := dbcopy.SyncSequences(src, tgt, tables); err != nil {
		return err
	}
	if err := dbcopy.VerifyCounts(src, tgt, tables); err != nil {
		return err
	}

	// 托管图片：源=源库同目录的 proposal-assets，目标=本库同目录。
	srcAssets := filepath.Join(filepath.Dir(sourcePath), "proposal-assets")
	dstAssets := assetsDirFor(dbPath)
	files, bytes, err := copyAssets(srcAssets, dstAssets)
	if err != nil {
		return err
	}
	verified, err := verifyAssets(srcAssets, dstAssets)
	if err != nil {
		return err
	}
	fmt.Printf("托管图片：拷入 %d 个（%s），逐文件对账 %d/%d → %s\n", files, humanBytes(bytes), verified, verified, dstAssets)

	if err := dbcopy.ForeignKeyCheck(tgt); err != nil {
		return err
	}
	fmt.Printf("迁移完成：方案域表 %d 张、共 %d 行 → %s\n", len(tables), total, dbPath)
	return nil
}

func humanBytes(n int64) string {
	switch {
	case n >= 1<<20:
		return fmt.Sprintf("%.1f MB", float64(n)/(1<<20))
	case n >= 1<<10:
		return fmt.Sprintf("%.1f KB", float64(n)/(1<<10))
	default:
		return fmt.Sprintf("%d B", n)
	}
}
