// Package evidence — 造价写入的证据卡（精简版，V4 evidence/journal 的旁车移植
// + 结构审计 P0-3 修复：content hash 替代 8KB 截断摘要）。
//
// 口径：
//   - 变更记录 JSONL 追加落 <workRoot>/.gaea/work/journal/cost-<进程戳>.jsonl；
//   - 每张卡带 before/after 的 SHA-256（规范化 JSON）与完整 before 快照路径
//     （.gaea/work/rollback/<target>-<unixnano>.before.json）——回滚用快照回放，
//     不靠摘要；
//   - 回滚守卫：当前状态 hash ≠ 记录时的 after hash → 拒（「已被手工修改」，
//     绝不覆盖用户编辑）；回滚动作自身再落一张 Tool=rollback 卡（可撤销恢复）。
package evidence

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

// Record 一张证据卡。
type Record struct {
	ID           string          `json:"id"`
	At           string          `json:"at"`
	Tool         string          `json:"tool"`
	Action       string          `json:"action"`
	Target       string          `json:"target"`
	BeforeHash   string          `json:"beforeHash,omitempty"`
	AfterHash    string          `json:"afterHash,omitempty"`
	BaselineFile string          `json:"baselineFile,omitempty"`
	Before       json.RawMessage `json:"before,omitempty"`
	After        json.RawMessage `json:"after,omitempty"`
	Actor        string          `json:"actor"` // session|panel|rollback
	Note         string          `json:"note,omitempty"`
}

// evClock 本进程共用的单调纳秒源。本机 time.Now 的步进实测约 0.5ms（连取 20 万次
// 出现 5 次重复值），背靠背落的两张卡会拿到同一个值——而 ev-ID 与基线文件名都拿它
// 当身份：回滚查找按「同 id 取文件序第一条」解析（拿错卡 → 偶发「不可回滚」，或
// 「回滚了同 id 的另一张卡、本体没动」）；基线文件同名会互相覆盖（回滚时回放错
// 快照）。撞卡的实例还不止一个 recorder：apply / cost_library / panel 各持自己的
// Recorder 写同一目录（2026-12-30 TestAuditRegression 偶发 FAIL I 两种形态的实证
// 根因），所以计数必须进程级共享，per-recorder 不够。跨进程不设防：生产里同一
// workRoot 的证据写只发生在旁车一个进程。
var evClock struct {
	mu   sync.Mutex
	last int64
}

func evNanos() int64 {
	evClock.mu.Lock()
	defer evClock.mu.Unlock()
	n := time.Now().UnixNano()
	if n <= evClock.last {
		n = evClock.last + 1
	}
	evClock.last = n
	return n
}

// Recorder 追加式证据卡写入器（单进程内复用；目录懒建）。mu 护 file 的懒初始化
// （2026-12-19 审计）：session 记录器被并发工具调用共用，无锁时并发首写会各起
// 一个 journal 文件名且对 file 字段无同步读写（数据竞态）。
type Recorder struct {
	workRoot string
	actor    string
	mu       sync.Mutex
	file     string
}

// NewRecorder 构造；actor 标记写入来源（session / panel / rollback）。
func NewRecorder(workRoot, actor string) *Recorder {
	return &Recorder{workRoot: workRoot, actor: actor}
}

func (r *Recorder) journalFile() (string, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.file != "" {
		return r.file, nil
	}
	dir := filepath.Join(r.workRoot, ".gaea", "work", "journal")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", fmt.Errorf("创建证据目录失败: %w", err)
	}
	r.file = filepath.Join(dir, fmt.Sprintf("cost-%s.jsonl", time.Now().Format("20060102-150405.000")))
	return r.file, nil
}

// Hash 规范化 JSON 的 SHA-256（键排序；map 序列化天然有序，slice 保持原序）。
func Hash(v any) string {
	b, err := json.Marshal(v)
	if err != nil {
		return ""
	}
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:8])
}

// FileHash 文件内容 SHA-256（文件类证据卡 xlsx_apply / xlsx_recalc 的回滚守卫
// 用：与卡上记录的改后哈希比对，判断记录之后有没有被再改过）；读不了回空。
func FileHash(path string) string {
	raw, err := os.ReadFile(path)
	if err != nil {
		return ""
	}
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:])
}

// SummaryLimit 单条摘要/载荷上限（V4 evidence.SummaryLimit 同口径 8KB）：
// 超限的载荷不随卡落盘（宁漏勿误，避免截断 JSON 被误读）。
const SummaryLimit = 8 * 1024

// Baseline 把 before 快照落盘（.gaea/work/rollback/），返回文件路径。
func (r *Recorder) Baseline(target string, before any) (string, error) {
	dir := filepath.Join(r.workRoot, ".gaea", "work", "rollback")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", fmt.Errorf("创建回滚目录失败: %w", err)
	}
	name := fmt.Sprintf("%s-%d.before.json", sanitizeTarget(target), evNanos())
	p := filepath.Join(dir, name)
	b, err := json.Marshal(before)
	if err != nil {
		return "", err
	}
	if err := os.WriteFile(p, b, 0o644); err != nil {
		return "", fmt.Errorf("写基线快照失败: %w", err)
	}
	return p, nil
}

// Write 落一张卡（JSONL 追加）。
func (r *Recorder) Write(rec Record) (string, error) {
	f, err := r.journalFile()
	if err != nil {
		return "", err
	}
	if rec.ID == "" {
		rec.ID = fmt.Sprintf("ev-%d", evNanos())
	}
	rec.At = time.Now().Format(time.RFC3339)
	if rec.Actor == "" {
		rec.Actor = r.actor
	}
	b, err := json.Marshal(rec)
	if err != nil {
		return "", err
	}
	fh, err := os.OpenFile(f, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if err != nil {
		return "", err
	}
	defer fh.Close()
	if _, err := fh.Write(append(b, '\n')); err != nil {
		return "", err
	}
	return rec.ID, nil
}

// RecordWrite 便捷封装：before/after 状态 + 可选基线，一次落卡。
func (r *Recorder) RecordWrite(tool, action, target string, before, after any, note string) (string, error) {
	rec := Record{Tool: tool, Action: action, Target: target, Note: note}
	if before != nil {
		rec.BeforeHash = Hash(before)
		if b, err := json.Marshal(before); err == nil {
			rec.Before = b
			if p, berr := r.Baseline(target, before); berr == nil {
				rec.BaselineFile = p
			}
		}
	}
	if after != nil {
		rec.AfterHash = Hash(after)
		if b, err := json.Marshal(after); err == nil {
			rec.After = b
		}
	}
	return r.Write(rec)
}

// ── 回滚 ─────────────────────────────────────────────────────────────

// JournalFiles 列出证据目录里的 JSONL（新→旧）。
func (r *Recorder) JournalFiles() []string {
	dir := filepath.Join(r.workRoot, ".gaea", "work", "journal")
	ents, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	var out []string
	for _, e := range ents {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".jsonl") {
			out = append(out, filepath.Join(dir, e.Name()))
		}
	}
	sort.Sort(sort.Reverse(sort.StringSlice(out)))
	return out
}

// LoadRecords 读全部记录（新→旧）。
func (r *Recorder) LoadRecords() ([]Record, error) {
	var out []Record
	for _, f := range r.JournalFiles() {
		b, err := os.ReadFile(f)
		if err != nil {
			continue
		}
		lines := strings.Split(string(b), "\n")
		for i := len(lines) - 1; i >= 0; i-- {
			line := strings.TrimSpace(lines[i])
			if line == "" {
				continue
			}
			var rec Record
			if err := json.Unmarshal([]byte(line), &rec); err == nil {
				out = append(out, rec)
			}
		}
	}
	return out, nil
}

// RollbackRecord 可回滚的记录（带 before 快照与目标类型）。
type RollbackRecord struct {
	Record
	BeforeDoc map[string]any `json:"-"`
}

// Rollbackable 判定一张卡是否可回滚（有 before 快照、非回滚动作）。
func Rollbackable(rec Record) bool {
	return rec.Actor != "rollback" && len(rec.Before) > 0 && rec.BaselineFile != ""
}

func sanitizeTarget(t string) string {
	var b strings.Builder
	for _, r := range t {
		if strings.ContainsRune(`\/:*?"<>|`, r) || r < 32 {
			b.WriteRune('_')
			continue
		}
		b.WriteRune(r)
	}
	if len(b.String()) > 80 {
		return b.String()[:80]
	}
	return b.String()
}
