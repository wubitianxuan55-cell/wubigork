package sidebarhost

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"os"
	"sync"

	"github.com/gaea/gaea/internal/gaea/fileutil"
)

// SettingsStore 是插件偏好的落盘文档 {revision, value}（上游 settings 服务面的
// 最小替身）。写入按顶层键浅合并、修订号自增；带 expectedRevision 的写入在
// 修订号不匹配时拒绝（settings-conflict 409）——过期的编辑器永远不会静默盖掉
// 一处并发改动。value 对宿主是不透明的 JSON 对象，校验归客户端的 parsePrefs。
type SettingsStore struct {
	mu       sync.Mutex
	path     string
	value    map[string]any
	revision int
}

func openSettings(path string) *SettingsStore {
	store := &SettingsStore{path: path, value: map[string]any{}}
	if path == "" {
		return nil
	}
	if raw, err := os.ReadFile(path); err == nil {
		var doc struct {
			Revision int            `json:"revision"`
			Value    map[string]any `json:"value"`
		}
		if json.Unmarshal(raw, &doc) == nil {
			if doc.Value != nil {
				store.value = doc.Value
			}
			store.revision = doc.Revision
		}
	}
	return store
}

func (s *SettingsStore) get() (map[string]any, int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.value, s.revision
}

func (s *SettingsStore) update(patch map[string]any, expected *float64) (map[string]any, int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if expected != nil && *expected != float64(s.revision) {
		return nil, 0, newError("settings-conflict",
			fmt.Sprintf("settings revision %d no longer matches the expected %v", s.revision, *expected), http.StatusConflict)
	}
	next := make(map[string]any, len(s.value)+len(patch))
	for key, value := range s.value {
		next[key] = value
	}
	for key, value := range patch {
		next[key] = value
	}
	revision := s.revision + 1
	raw, err := json.MarshalIndent(map[string]any{"revision": revision, "value": next}, "", "  ")
	if err == nil {
		err = fileutil.AtomicWriteSync(s.path, raw, 0o644)
	}
	if err != nil {
		return nil, 0, newError("settings-rejected", err.Error(), http.StatusBadRequest)
	}
	s.value, s.revision = next, revision
	return s.value, s.revision, nil
}

// settings.get：服务未挂载时回 undefined 值，客户端保持 schema 默认。
func (h *Host) settingsGet(context.Context, payload) (any, error) {
	if h.settings == nil {
		return map[string]any{"value": nil, "revision": nil, "externalDisable": false}, nil
	}
	value, revision := h.settings.get()
	return map[string]any{"value": value, "revision": revision, "externalDisable": false}, nil
}

func (h *Host) settingsUpdate(_ context.Context, p payload) (any, error) {
	if h.settings == nil {
		return nil, newError("settings-rejected", "the settings service is not mounted in this deployment", http.StatusServiceUnavailable)
	}
	patch, ok := p["patch"].(map[string]any)
	if !ok {
		return nil, badRequest("patch must be a plain object")
	}
	var expected *float64
	if value, ok := p.number("expectedRevision"); ok {
		expected = &value
	}
	value, revision, err := h.settings.update(patch, expected)
	if err != nil {
		return nil, err
	}
	return map[string]any{"value": value, "revision": revision}, nil
}

// changesOps 是 changes 标签页「会话透镜」的数据源：会话里 seq > afterSeq 的
// 文件工具事件。没有接事件源的宿主恒回空窗（lastSeq 回游标）。
func (h *Host) changesOps(ctx context.Context, p payload) (any, error) {
	sessionID, err := requireString(p, "sessionId")
	if err != nil {
		return nil, err
	}
	if err := h.requireRegisteredSession(sessionID); err != nil {
		return nil, err
	}
	afterSeq := -1.0
	if value, present := p["afterSeq"]; present && value != nil {
		number, ok := p.number("afterSeq")
		if !ok || number != math.Trunc(number) || number < -1 {
			return nil, badRequest("afterSeq must be an integer of at least -1")
		}
		afterSeq = number
	}
	if value, present := p["wait"]; present && value != nil {
		if _, isBool := value.(bool); !isBool {
			return nil, badRequest("wait must be a boolean")
		}
	}
	if h.events == nil {
		return map[string]any{"events": []any{}, "lastSeq": int64(afterSeq)}, nil
	}
	events, lastSeq, err := h.events.SessionEvents(sessionID, int64(afterSeq), eventsCap)
	if err != nil {
		return nil, newError("internal", err.Error(), http.StatusInternalServerError)
	}
	// 等到游标之后真有新事件再读一次（上游 WAIT_MS 内没有就回空窗）。
	if len(events) == 0 && p["wait"] == true && h.events.Wait(ctx, sessionID, int64(afterSeq)) {
		events, lastSeq, err = h.events.SessionEvents(sessionID, int64(afterSeq), eventsCap)
		if err != nil {
			return nil, newError("internal", err.Error(), http.StatusInternalServerError)
		}
	}
	if events == nil {
		events = []any{}
	}
	return map[string]any{"events": events, "lastSeq": lastSeq}, nil
}

const eventsCap = 4000
