package builtin

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"

	"github.com/gaea/gaea/internal/gaea/tool"

	"github.com/gaea/gaea/internal/gaea/evidence"
	fileenc "github.com/gaea/gaea/internal/gaea/fileutil/encoding"
)

func init() { tool.RegisterBuiltin(writeFile{}) }

// writeFile writes a file. roots, when non-empty, confines the target to the
// workspace (see confine); the zero value registered at init is unconfined and
// is overridden per run by ConfineWriters. workDir, when non-empty, is the
// directory a relative path resolves against (see resolveIn).
type writeFile struct {
	roots   []string
	workDir string
}

func (writeFile) Name() string { return "write_file" }

func (writeFile) Description() string {
	return "Write content to a file at the given path (overwriting existing content). Creates parent directories as needed. " +
		"Pass \"overwrite\": true when intentionally rewriting a file you already wrote this turn — it skips the same-turn stale guard (no re-read needed); external modifications across turns are still detected."
}

func (writeFile) Schema() json.RawMessage {
	return json.RawMessage(`{"type":"object","properties":{"path":{"type":"string","description":"File path"},"content":{"type":"string","description":"Full content to write"},"expected_revision":{"type":"string","description":"Optional CAS guard: sha256 from read_file trailer, or \"absent\" to require the file does not exist (create-only). Mismatch = REVISION_CONFLICT."},"overwrite":{"type":"boolean","description":"Declare intent to rewrite a file modified earlier this turn: skips the same-turn stale guard. Still fails on external cross-turn modifications."},"allow_repeats":{"type":"boolean","description":"内容确有相邻重复行（歌词/台词复沓等）时声明：跳过退化内容硬拦"}},"required":["path","content"]}`)
}

func (writeFile) ReadOnly() bool { return false }

func (w writeFile) WritePaths(args json.RawMessage) ([]string, error) {
	var p struct {
		Path string `json:"path"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return nil, err
	}
	if strings.TrimSpace(p.Path) == "" {
		return nil, fmt.Errorf("path is required")
	}
	return []string{resolveIn(w.workDir, p.Path)}, nil
}

func (writeFile) CompactDescription() string     { return compactDesc["write_file"] }
func (writeFile) CompactSchema() json.RawMessage { return compactSchema["write_file"] }

func (w writeFile) Execute(ctx context.Context, args json.RawMessage) (string, error) {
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
	if err := confine(w.roots, p.Path); err != nil {
		return "", err
	}
	// 内容体检（2026-11-28 黄甲反馈）：相邻相同行达到阈值即生成层退化的硬指纹，
	// 落盘前拦下——此前 52KB 垃圾照常写盘、回执 ok=true。确属有意重复须显式声明。
	health := inspectContent(p.Content)
	if health.degenerate() && !p.AllowRepeats {
		return "", health.blockError()
	}
	// D4 写锁（dsh-ops bind-before-publish 蒸馏）+A3 CAS：锁包「CAS→编码保真→写」
	// 整段；**半写债收口**——原 writeFileEncoded 是原地 os.WriteFile（失败可半写，
	// executeOne 旧注释记载），改走 atomicWriteEncoded（temp+rename 收尾，失败=
	// 目标未动）。父目录创建由 AtomicWrite 内建。
	var (
		before   string // v4.1 证据链：旧文件原文（写前捕获，仅旧文件存在时）
		baseline string // v4.1b：整文件基线快照
	)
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
		enc := fileenc.UTF8 // new files default to UTF-8；覆写旧文件时保真原编码
		if _, err := os.Stat(p.Path); err == nil {
			if oldContent, existingEnc, rerr := readFileEncoded(p.Path); rerr == nil {
				enc = existingEnc
				before = oldContent
				baseline = evidence.StageBaseline(ctx, p.Path, []byte(oldContent))
			}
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
	// v4.1 证据链：整文件覆盖的 Before/After 原文摘要（Before 仅旧文件存在时）。
	evidence.RecordChange(ctx, evidence.ChangeRecord{
		Tool:          "write_file",
		Target:        p.Path,
		BeforeSummary: before,
		AfterSummary:  p.Content,
		BaselinePath:  baseline,
	})
	// 实测反馈⑦：覆盖旧文件时的写前快照此前完全静默——快照其实一直都在拍
	//（StageBaseline 上面 :104），但回执只报 wrote N bytes，用户以为「文件
	// 没有快照」。回执显式报快照路径，需要回看/恢复时可直接取。
	if baseline != "" {
		return fmt.Sprintf("wrote %d bytes to %s\nbaseline: %s（写前快照；rollback 目录内同前缀保留最近 %d 份）%s%s",
			len(p.Content), p.Path, baseline, evidence.BaselineKeepPerTarget, rewriteNote, health.receiptLine()), nil
	}
	return fmt.Sprintf("wrote %d bytes to %s%s%s", len(p.Content), p.Path, rewriteNote, health.receiptLine()), nil
}
