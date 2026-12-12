// Package xlog — 旁车运维日志（M2.5 收尾：方便后续优化与查询）。
//
// 与证据卡分工：证据卡（internal/evidence）是**审计**口径——写了什么、能否回滚，
// 落会话工作区；本包是**运维**口径——谁在什么时候调了什么工具、耗时多少、成败，
// 落数据家 `home/logs/gaea-cost/calls-YYYYMMDD.jsonl`（按天分文件，JSONL 追加）。
// 查询：HTTP 面 GET /api/logs（面板「日志」页签）按工具/传输/条数过滤，新→旧。
package xlog

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

// Entry 一条工具调用记录。
type Entry struct {
	TS        string `json:"ts"`                 // RFC3339
	Transport string `json:"transport"`          // mcp | http
	Tool      string `json:"tool"`               // cost_project / GET /api/projects
	Action    string `json:"action,omitempty"`   // 入参里的 action（有时才填）
	DurationMS int64 `json:"durMs"`              // 耗时毫秒
	OK        bool   `json:"ok"`
	Err       string `json:"err,omitempty"`
	Args      string `json:"args,omitempty"`     // 入参摘要（截断）
}

// Logger 按天分文件的 JSONL 追加器（进程内单例使用；写互斥）。
type Logger struct {
	dir       string
	transport string
	mu        sync.Mutex
	day       string
	f         *os.File
}

// New 构造；dir=日志目录（<数据家>/logs/gaea-cost），transport 标来源。
func New(dir, transport string) *Logger {
	return &Logger{dir: dir, transport: transport}
}

func (l *Logger) todayFile() (string, error) {
	day := time.Now().Format("20060102")
	if l.f != nil && l.day == day {
		return l.f.Name(), nil
	}
	if l.f != nil {
		_ = l.f.Close()
		l.f = nil
	}
	dir := l.dir
	if dir == "" {
		dir = "logs"
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", fmt.Errorf("创建日志目录失败: %w", err)
	}
	f, err := os.OpenFile(filepath.Join(dir, "calls-"+day+".jsonl"), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if err != nil {
		return "", err
	}
	l.day = day
	l.f = f
	return f.Name(), nil
}

// Log 追加一条（截断 args 到 2000 字符；写失败静默——日志不该打断业务）。
func (l *Logger) Log(e Entry) {
	e.TS = time.Now().Format(time.RFC3339)
	e.Transport = l.transport
	if len(e.Args) > 2000 {
		e.Args = e.Args[:2000] + "…"
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	fName, err := l.todayFile()
	if err != nil {
		return
	}
	b, err := json.Marshal(e)
	if err != nil {
		return
	}
	f, err := os.OpenFile(fName, os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		return
	}
	defer f.Close()
	_, _ = f.Write(append(b, '\n'))
}

// Query 读运维日志（新→旧），tool/transport 空串=不过滤，limit 钳到 [1,1000]。
func (l *Logger) Query(tool, transport string, limit int) ([]Entry, error) {
	if limit <= 0 {
		limit = 100
	}
	if limit > 1000 {
		limit = 1000
	}
	dir := l.dir
	if dir == "" {
		dir = "logs"
	}
	ents, err := os.ReadDir(dir)
	if err != nil {
		return nil, err
	}
	var names []string
	for _, e := range ents {
		if !e.IsDir() && strings.HasPrefix(e.Name(), "calls-") && strings.HasSuffix(e.Name(), ".jsonl") {
			names = append(names, e.Name())
		}
	}
	sort.Sort(sort.Reverse(sort.StringSlice(names)))
	var out []Entry
	for _, name := range names {
		b, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			continue
		}
		lines := strings.Split(string(b), "\n")
		for i := len(lines) - 1; i >= 0; i-- {
			line := strings.TrimSpace(lines[i])
			if line == "" {
				continue
			}
			var e Entry
			if json.Unmarshal([]byte(line), &e) != nil {
				continue
			}
			if tool != "" && e.Tool != tool {
				continue
			}
			if transport != "" && e.Transport != transport {
				continue
			}
			out = append(out, e)
			if len(out) >= limit {
				return out, nil
			}
		}
	}
	return out, nil
}
