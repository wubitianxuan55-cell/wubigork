package app

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"os"
	"sort"
	"sync"
	"time"

	"github.com/gaea/gaea/internal/gaea/agent/session"
)

// sidebarEventSource 是官方「变更」页签本轮透镜（changes.ops）的数据面。
//
// 上游这一路读的是会话事件日志里主会话自己的文件工具事件。gaea 的事实源是会话的
// 事件日志 <id>.gaea-log.jsonl（子代理的工具事件带 parentId 混在同一份里），这里
// 按行增量索引，取数时再译成官方词表。三条设计约定：
//
//   - 游标用行尾的字节偏移，不用日志行自带的 seq。seq 有两个写入器（回合内的 sink
//     与控制器写用户消息时的一次性写入器），真实日志里出现过重复与整体偏移，不能
//     当唯一键；日志是追加写的，字节偏移单调且唯一。
//   - 只留主会话自己的、参数已完整的文件读写（read / write / edit）。上游客户端的
//     折叠器（changes/ops.ts）只认这三类，别的事件送过去也会被丢掉，所以在这里筛。
//   - 行内容不入内存：索引只记每条事件在文件里的区间，取数时按区间回读。
type sidebarEventSource struct {
	sessions *sidebarSidechatService

	mu   sync.Mutex
	logs map[string]*sidebarLogIndex
	used uint64
}

const (
	// sidebarLogCacheLimit 是同时保留索引的会话日志数（切走的会话按最少使用淘汰）。
	sidebarLogCacheLimit = 32
	// sidebarLogReadChunk 是一次增量解析最多读入的字节；超出的下一轮再续。
	sidebarLogReadChunk = 64 << 20
	// sidebarEventsPollInterval 是等待新事件时的查库节奏。
	sidebarEventsPollInterval = 300 * time.Millisecond
	// sidebarEventsWaitMax 是一次 wait 请求最长挂多久（对齐上游 WAIT_MS）。
	sidebarEventsWaitMax = 25 * time.Second
)

// sidebarLogIndex 是一份会话日志的增量索引。
type sidebarLogIndex struct {
	path string
	// parsed 是已解析到的字节偏移（最后一条完整行的行尾）。
	parsed int64
	marks  []sidebarLogMark
	// calls：主会话自己的每次工具调用 id → 它的调用行在 marks 里的下标；不是文件
	// 操作的记 -1。结果行靠它认归属：查不到的 id 是子代理的调用（结果行不带
	// parentId，只有调用行带）。
	calls map[string]int
	used  uint64
}

// sidebarLogMark 是一条文件操作事件在日志里的位置。
type sidebarLogMark struct {
	start, end int64
	// time 是事件时刻（毫秒）。
	time int64
	call bool
	id   string
	// op 是官方词表里的操作名（read / write / edit）。
	op string
}

var sidebarEvents = &sidebarEventSource{}

func (s *sidebarEventSource) logPath(sessionID string) string {
	s.sessions.mu.Lock()
	sessionPath := s.sessions.sessions[sessionID].SessionPath
	s.sessions.mu.Unlock()
	if sessionPath == "" {
		return ""
	}
	return session.LogPathFor(sessionPath)
}

// indexOf 取（并刷新到最新）一份日志的索引。日志读不到（会话还没落过盘）回 nil。
func (s *sidebarEventSource) indexOf(path string) *sidebarLogIndex {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.used++
	log := s.logs[path]
	if log == nil {
		if len(s.logs) >= sidebarLogCacheLimit {
			var oldestPath string
			var oldest uint64
			for candidate, entry := range s.logs {
				if oldestPath == "" || entry.used < oldest {
					oldestPath, oldest = candidate, entry.used
				}
			}
			delete(s.logs, oldestPath)
		}
		log = &sidebarLogIndex{path: path, calls: map[string]int{}}
		if s.logs == nil {
			s.logs = map[string]*sidebarLogIndex{}
		}
		s.logs[path] = log
	}
	log.used = s.used
	if err := s.refresh(log); err != nil {
		return nil
	}
	return log
}

// refresh 把日志新增的字节增量解析进索引。文件比已解析的还短 = 回卷 / 截断 /
// 轮转，整件重建。写到一半的尾行留在下次（解析偏移停在它的行首）。
func (s *sidebarEventSource) refresh(log *sidebarLogIndex) error {
	info, err := os.Stat(log.path)
	if err != nil {
		return err
	}
	if info.Size() < log.parsed {
		*log = sidebarLogIndex{path: log.path, calls: map[string]int{}, used: log.used}
	}
	if info.Size() == log.parsed {
		return nil
	}
	file, err := os.Open(log.path)
	if err != nil {
		return err
	}
	defer func() { _ = file.Close() }()
	if _, err := file.Seek(log.parsed, io.SeekStart); err != nil {
		return err
	}
	chunk, err := io.ReadAll(io.LimitReader(file, sidebarLogReadChunk))
	if err != nil {
		return err
	}
	lines := bytes.Split(chunk, []byte("\n"))
	offset := log.parsed
	// 最后一段是空（以换行结尾）或写了一半的行，两种都不消费。
	for _, line := range lines[:len(lines)-1] {
		log.consume(line, offset)
		offset += int64(len(line)) + 1
	}
	log.parsed = offset
	return nil
}

func (log *sidebarLogIndex) consume(line []byte, start int64) {
	var head struct {
		Ts      int64           `json:"ts"`
		Kind    string          `json:"kind"`
		Payload json.RawMessage `json:"payload"`
	}
	if json.Unmarshal(line, &head) != nil {
		return
	}
	mark := sidebarLogMark{start: start, end: start + int64(len(line)) + 1, time: head.Ts * 1000}
	switch head.Kind {
	case "tool_dispatch":
		var p struct {
			ID       string `json:"id"`
			Name     string `json:"name"`
			Args     string `json:"args"`
			Partial  bool   `json:"partial"`
			ParentID string `json:"parentId"`
		}
		if json.Unmarshal(head.Payload, &p) != nil || p.ID == "" {
			return
		}
		// 子代理的调用不属于主会话；流式预发的 partial 行没有参数，完整行随后就到。
		if p.ParentID != "" || p.Partial {
			return
		}
		index := -1
		if op, ok := dshFileOp(p.Name); ok && p.Args != "" {
			index = len(log.marks)
			mark.call, mark.id, mark.op = true, p.ID, op
			log.marks = append(log.marks, mark)
		}
		if _, exists := log.calls[p.ID]; !exists {
			log.calls[p.ID] = index
		}
	case "tool_result":
		var p struct {
			ID string `json:"id"`
		}
		if json.Unmarshal(head.Payload, &p) != nil || p.ID == "" {
			return
		}
		// 归属与归类都按调用行：查不到的 id 是子代理的调用，下标为 -1 的是别的工具。
		index, own := log.calls[p.ID]
		if !own || index < 0 {
			return
		}
		mark.call, mark.id, mark.op = false, p.ID, log.marks[index].op
		log.marks = append(log.marks, mark)
	}
}

// SessionEvents 返回游标之后最近 limit 条文件操作事件，以及新游标（窗口最后一条
// 的 seq；窗口为空时原样回游标）。游标越过文件尾（日志被回卷过）按「从头」算：
// 回当前完整的窗口，而不是一直空到文件长过旧游标。
func (s *sidebarEventSource) SessionEvents(sessionID string, afterSeq int64, limit int) ([]any, int64, error) {
	path := s.logPath(sessionID)
	if path == "" {
		return []any{}, afterSeq, nil
	}
	log := s.indexOf(path)
	if log == nil {
		return []any{}, afterSeq, nil
	}
	if limit <= 0 {
		limit = 1
	}
	// 游标越过已解析的文件尾：日志被回卷过，旧游标作废，按「从头」回当前窗口。
	low := 0
	if afterSeq <= log.parsed {
		low = sort.Search(len(log.marks), func(i int) bool { return log.marks[i].end > afterSeq })
	}
	if low >= len(log.marks) {
		return []any{}, afterSeq, nil
	}
	from := max(low, len(log.marks)-limit)
	window := log.marks[from:]
	file, err := os.Open(log.path)
	if err != nil {
		return []any{}, afterSeq, nil
	}
	defer func() { _ = file.Close() }()
	events := make([]any, 0, len(window))
	for _, mark := range window {
		if event := log.eventOf(file, mark); event != nil {
			events = append(events, event)
		}
	}
	if len(events) == 0 {
		return events, afterSeq, nil
	}
	return events, window[len(window)-1].end, nil
}

// Wait 等到游标之后出现新的文件操作事件、ctx 取消或到时；回是否等到了。
func (s *sidebarEventSource) Wait(ctx context.Context, sessionID string, afterSeq int64) bool {
	path := s.logPath(sessionID)
	if path == "" {
		return false
	}
	deadline := time.Now().Add(sidebarEventsWaitMax)
	ticker := time.NewTicker(sidebarEventsPollInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return false
		case <-ticker.C:
			if time.Now().After(deadline) {
				return false
			}
			log := s.indexOf(path)
			if log == nil {
				continue
			}
			if low := sort.Search(len(log.marks), func(i int) bool { return log.marks[i].end > afterSeq }); low < len(log.marks) {
				return true
			}
		}
	}
}

// eventOf 回读一条事件的原始行，译成官方 changes.ops 的事件（SidebarSessionEvent）。
func (log *sidebarLogIndex) eventOf(file *os.File, mark sidebarLogMark) map[string]any {
	line := log.readLine(file, mark)
	if len(line) == 0 {
		return nil
	}
	event := map[string]any{"seq": mark.end, "time": mark.time}
	if mark.call {
		var p struct {
			Args string `json:"args"`
		}
		if json.Unmarshal(line, &p) != nil || p.Args == "" {
			return nil
		}
		event["type"] = "tool/call"
		event["data"] = map[string]any{
			"callId": mark.id, "name": mark.op, "arguments": dshToolArgs(mark.op, p.Args),
		}
		return event
	}
	var p struct {
		Output string `json:"output"`
		Err    string `json:"err"`
	}
	if json.Unmarshal(line, &p) != nil {
		return nil
	}
	// 结果行没有参数；edit 的落地 diff 要从调用行的参数取。
	args := ""
	if index, ok := log.calls[mark.id]; ok && index >= 0 && index < len(log.marks) && log.marks[index].call {
		if call := log.readLine(file, log.marks[index]); len(call) > 0 {
			var callPayload struct {
				Args string `json:"args"`
			}
			if json.Unmarshal(call, &callPayload) == nil {
				args = dshToolArgs(mark.op, callPayload.Args)
			}
		}
	}
	result := translateToolResult(mark.op, args, p.Output)
	message := map[string]any{
		"role":       "tool",
		"source":     map[string]any{"kind": "tool", "callId": mark.id},
		"toolCallId": mark.id,
		"content":    []any{map[string]any{"type": "text", "text": result.Text}},
	}
	// 日志的 err 是失败与被拦的权威标记（信封有时是裸文本，信得过 err 信不过输出）。
	if result.IsError || p.Err != "" {
		message["isError"] = true
	}
	data := map[string]any{"message": message}
	if result.Meta != nil {
		data["meta"] = result.Meta
	}
	event["type"] = "tool/result"
	event["data"] = data
	return event
}

// readLine 按区间回读一条事件的 payload。行是 {"seq","ts","kind","payload"}，
// 这里只要 payload。
func (log *sidebarLogIndex) readLine(file *os.File, mark sidebarLogMark) []byte {
	length := mark.end - mark.start - 1
	if length <= 0 || length > sidebarLogReadChunk {
		return nil
	}
	raw := make([]byte, length)
	if _, err := io.ReadFull(io.NewSectionReader(file, mark.start, length), raw); err != nil {
		return nil
	}
	var entry struct {
		Payload json.RawMessage `json:"payload"`
	}
	if json.Unmarshal(raw, &entry) != nil || len(entry.Payload) == 0 {
		return nil
	}
	return entry.Payload
}
