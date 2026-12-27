// writefile.go — write_file（整文件写 / CAS 守卫 / 同轮重写声明 / 内容体检 /
// 编码保真覆写）。
//
// V4 源：internal/gaea/tool/builtin/writefile.go（155 行）。逐字移植；缝：
//   - builtin 注册壳不迁（RegisterBuiltin init / WritePaths / Compact*）；confine
//     的 roots 工作区限定不迁，相对路径锚构造器传入的 workDir（resolveIn 语义
//     保留）；
//   - evidence：V5 旁车 evidence 接口不同（Recorder 实例、无 StageBaseline /
//     RecordChange 包级函数），基线快照未接——V4 写前基线快照、变更记录与回执
//     的 baseline 路径行删除（Execute 内留注释）；覆写旧文件时的编码保真不受影响；
//   - 半写债收口（V4 已收）：写盘走 atomicWriteEncoded（temp+rename，失败=目标
//     未动），父目录创建由 AtomicWrite 内建。

package filetools

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

// WriteFileTool writes a file. workDir, when non-empty, is the directory a
// relative path resolves against (see resolveIn).
type WriteFileTool struct{ workDir string }

// NewWriteFileTool 构造（workDir=相对路径锚；空串按进程 cwd 解析）。
func NewWriteFileTool(workDir string) *WriteFileTool { return &WriteFileTool{workDir: workDir} }

func (WriteFileTool) Name() string { return "write_file" }

func (WriteFileTool) Description() string {
	return "Write content to a file at the given path (overwriting existing content). Creates parent directories as needed. " +
		"Pass \"overwrite\": true when intentionally rewriting a file you already wrote this turn — it skips the same-turn stale guard (no re-read needed); external modifications across turns are still detected."
}

func (WriteFileTool) Schema() json.RawMessage {
	return json.RawMessage(`{"type":"object","properties":{"path":{"type":"string","description":"File path"},"content":{"type":"string","description":"Full content to write"},"expected_revision":{"type":"string","description":"Optional CAS guard: sha256 from read_file trailer, or \"absent\" to require the file does not exist (create-only). Mismatch = REVISION_CONFLICT."},"overwrite":{"type":"boolean","description":"Declare intent to rewrite a file modified earlier this turn: skips the same-turn stale guard. Still fails on external cross-turn modifications."},"allow_repeats":{"type":"boolean","description":"内容确有相邻重复行（歌词/台词复沓等）时声明：跳过退化内容硬拦"}},"required":["path","content"]}`)
}

func (WriteFileTool) ReadOnly() bool { return false }

func (w WriteFileTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Path             string `json:"path"`
		Content          string `json:"content"`
		ExpectedRevision string `json:"expected_revision,omitempty"`
		AllowRepeats     bool   `json:"allow_repeats,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("write_file 参数解析失败: %w", err)
	}
	if p.Path == "" {
		return "", fmt.Errorf("path is required")
	}
	// fb-稚龙-1211 文风大修 P0#1：Windows 宿主上 /tmp/... 这类 POSIX 根锚定
	// 路径此前被 resolveIn 静默 join 进工作区（孺子帝/tmp/...），回执无对比
	// 语义——并行批量生产里两个代理各自「清自己的 /tmp」时互删草稿。治理：
	// ①根锚定 POSIX 路径直接拒绝（Windows 没有这个根，fail loud）；
	// ②路径被归一/改写时回执显式 requested→wrote。
	if runtime.GOOS == "windows" && strings.HasPrefix(p.Path, "/") && msysDrivePath(p.Path) == "" {
		return "", fmt.Errorf("%s 是 POSIX 根锚定路径，Windows 宿主没有这个根（此前会被静默写进工作区，已出过并发互删事故）；传盘符绝对路径（D:/... 或 D:\\...）或工作区相对路径", p.Path)
	}
	requested := p.Path
	p.Path = resolveIn(w.workDir, p.Path)
	rewriteNote := ""
	if filepath.ToSlash(filepath.Clean(requested)) != filepath.ToSlash(filepath.Clean(p.Path)) {
		rewriteNote = fmt.Sprintf("\nrequested %s → wrote（路径被归一/改写，落点以 wrote 为准）", requested)
	}
	// 会话件围栏写侧对称面（V4 在 confine 内；confine 不迁，围栏保留）：
	// .gaea/sessions/ 是引擎内部事件流，写族一律不得落盘/改写。
	if SessionDirFenceRule(p.Path) {
		return "", SessionDirDeniedWrite("write_file", p.Path)
	}
	// 内容体检（2026-11-28 黄甲反馈）：相邻相同行达到阈值即生成层退化的硬指纹，
	// 落盘前拦下——此前 52KB 垃圾照常写盘、回执 ok=true。确属有意重复须显式声明。
	health := inspectContent(p.Content)
	if health.degenerate() && !p.AllowRepeats {
		return "", health.blockError()
	}
	// D4 写锁（dsh-ops bind-before-publish 蒸馏）+A3 CAS：锁包「CAS→编码保真→写」
	// 整段；**半写债收口**——失败可半写的原地 os.WriteFile 已废弃，写盘走
	// atomicWriteEncoded（temp+rename 收尾，失败=目标未动）。父目录创建由
	// AtomicWrite 内建。
	if err := WithFileLock(p.Path, func() error {
		bind, berr := bindFileLockTarget(p.Path)
		if berr != nil {
			return fmt.Errorf("stat %s: %w", p.Path, berr)
		}
		// A3 revision CAS（dsh-ops 蒸馏）：expected_revision 传入时前置校验
		// （""=零行为变化；"absent"=create-only；64hex=内容哈希比对）。
		if p.ExpectedRevision != "" {
			var cur []byte
			exists := false
			if raw, rerr := os.ReadFile(p.Path); rerr == nil {
				cur, exists = raw, true
			} else if !os.IsNotExist(rerr) {
				return fmt.Errorf("stat %s: %w", p.Path, rerr)
			}
			if err := checkExpectedRevision(p.Path, cur, exists, p.ExpectedRevision); err != nil {
				return err
			}
		}
		enc := UTF8 // new files default to UTF-8；覆写旧文件时保真原编码
		if _, err := os.Stat(p.Path); err == nil {
			if _, existingEnc, rerr := readFileEncoded(p.Path); rerr == nil {
				enc = existingEnc
			}
			// V4 v4.1b 此处有 evidence.StageBaseline 写前整文件基线快照；V5 旁车
			// evidence 接口不同，基线快照未接。
		}
		if verr := bind.verify(p.Path); verr != nil {
			return verr
		}
		if werr := atomicWriteEncoded(p.Path, p.Content, enc); werr != nil {
			return fmt.Errorf("write %s: %w", p.Path, werr)
		}
		return nil
	}); err != nil {
		return "", err
	}
	// V4 v4.1 此处有 evidence.RecordChange 变更记录，回执在有基线时附 baseline
	// 路径行（rollback 目录同前缀保留份数）；V5 旁车 evidence 接口不同，基线
	// 快照未接——回执恒走无基线形态。
	return fmt.Sprintf("wrote %d bytes to %s%s%s", len(p.Content), p.Path, rewriteNote, health.receiptLine()), nil
}
