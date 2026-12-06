package sidebarhost

import (
	"archive/zip"
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"github.com/gaea/gaea/internal/gaea/wspath"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const (
	archiveMaxMembers = 20_000
	archiveTTL        = 10 * time.Minute
	archiveBuildLimit = 10 * time.Minute
)

type archiveTask struct {
	id        string
	sessionID string
	name      string
	path      string
	state     string
	bytes     int64
	errText   string
	createdAt time.Time
}

type archiveManager struct {
	mu     sync.Mutex
	tasks  map[string]*archiveTask
	closed bool
	sem    chan struct{}
}

func newArchiveManager() *archiveManager {
	return &archiveManager{
		tasks: map[string]*archiveTask{},
		sem:   make(chan struct{}, 2),
	}
}

func archiveID() string {
	raw := make([]byte, 12)
	if _, err := rand.Read(raw); err != nil {
		return fmt.Sprintf("%x", time.Now().UnixNano())
	}
	return hex.EncodeToString(raw)
}

func (m *archiveManager) add(task *archiveTask) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.closed {
		return fmt.Errorf("archive service is closed")
	}
	m.tasks[task.id] = task
	return nil
}

func (m *archiveManager) get(sessionID, id string) (archiveTask, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	task := m.tasks[id]
	if task == nil || task.sessionID != sessionID {
		return archiveTask{}, false
	}
	snapshot := *task
	if task.state == "building" {
		if info, err := os.Stat(task.path); err == nil {
			snapshot.bytes = info.Size()
		}
	}
	return snapshot, true
}

func (m *archiveManager) finish(task *archiveTask, state string, bytes int64, errText string) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	if current := m.tasks[task.id]; current != nil {
		current.state = state
		current.bytes = bytes
		current.errText = errText
		return true
	}
	return false
}

func (m *archiveManager) take(sessionID, id string) (archiveTask, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	task := m.tasks[id]
	if task == nil || task.sessionID != sessionID || task.state != "ready" {
		return archiveTask{}, false
	}
	delete(m.tasks, id)
	return *task, true
}

func (m *archiveManager) remove(id string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	delete(m.tasks, id)
}

func (m *archiveManager) close() {
	m.mu.Lock()
	if m.closed {
		m.mu.Unlock()
		return
	}
	m.closed = true
	paths := make([]string, 0, len(m.tasks))
	for _, task := range m.tasks {
		paths = append(paths, task.path)
	}
	m.tasks = map[string]*archiveTask{}
	m.mu.Unlock()
	for _, path := range paths {
		_ = os.Remove(path)
	}
}

type archiveMember struct {
	source string
	name   string
}

func safeArchiveStem(raw string) (string, error) {
	stem := strings.TrimSpace(raw)
	if stem == "" || strings.ContainsAny(stem, `/\`) {
		return "", badRequest("archive name must be a file stem")
	}
	stem = strings.TrimSuffix(stem, filepath.Ext(stem))
	if stem == "" || stem == "." || stem == ".." {
		return "", badRequest("archive name is required")
	}
	if strings.ContainsAny(stem, `/\:*?"<>|`) {
		return "", badRequest("archive name contains an invalid character")
	}
	for _, r := range stem {
		if r < 0x20 {
			return "", badRequest("archive name contains a control character")
		}
	}
	return stem, nil
}

func (h *Host) collectArchiveMembers(cwd string, paths []string) ([]archiveMember, error) {
	if len(paths) == 0 {
		return nil, badRequest("paths must contain at least one entry")
	}
	rootAbs, err := filepath.Abs(cwd)
	if err != nil {
		return nil, badRequest("invalid workspace root")
	}
	rootReal, err := wspath.RealPath(rootAbs)
	if err != nil {
		return nil, fsError("cannot resolve workspace root")
	}
	members := make([]archiveMember, 0)
	seen := map[string]bool{}
	for _, raw := range paths {
		if strings.TrimSpace(raw) == "" {
			return nil, badRequest("archive paths must not be empty")
		}
		target, err := resolveTarget(rootAbs, raw)
		if err != nil {
			return nil, err
		}
		if !wspath.Within(rootAbs, target) {
			return nil, newError("forbidden", "archive path is outside the session workspace", http.StatusForbidden)
		}
		// 存在性是 archive 的前置（打包的是已存在的成员）。旧实现靠
		// EvalSymlinks 的 ENOENT 顺带给出；RealPath 对不存在的路径按
		// 「最近存在祖先」设计为成功，这里显式补回（审计 GA9-03 用例）。
		if _, err := os.Stat(target); err != nil {
			return nil, fileReadError(target, err)
		}
		targetReal, err := wspath.RealPath(target)
		if err != nil {
			return nil, fileReadError(target, err)
		}
		if !wspath.Within(rootReal, targetReal) {
			return nil, newError("forbidden", "archive path resolves outside the session workspace", http.StatusForbidden)
		}
		err = filepath.WalkDir(targetReal, func(path string, entry os.DirEntry, walkErr error) error {
			if walkErr != nil {
				return walkErr
			}
			if entry.Type()&os.ModeSymlink != 0 {
				if entry.IsDir() {
					return filepath.SkipDir
				}
				return nil
			}
			if entry.IsDir() {
				return nil
			}
			if !entry.Type().IsRegular() {
				return nil
			}
			rel, err := filepath.Rel(rootReal, path)
			if err != nil || strings.HasPrefix(rel, "..") {
				return newError("forbidden", "archive member resolves outside the session workspace", http.StatusForbidden)
			}
			name := filepath.ToSlash(rel)
			if name == "." || name == "" {
				return nil
			}
			key := strings.ToLower(name)
			if seen[key] {
				return nil
			}
			seen[key] = true
			members = append(members, archiveMember{source: path, name: name})
			if len(members) > archiveMaxMembers {
				return newError("too-large", "archive contains too many files", http.StatusRequestEntityTooLarge)
			}
			return nil
		})
		if err != nil {
			return nil, err
		}
	}
	if len(members) == 0 {
		return nil, newError("archive-empty", "the selected paths contain no regular files", http.StatusBadRequest)
	}
	return members, nil
}

func writeZipArchive(ctx context.Context, path string, members []archiveMember) (int64, error) {
	file, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600)
	if err != nil {
		return 0, err
	}
	writer := zip.NewWriter(file)
	fail := func(cause error) (int64, error) {
		_ = writer.Close()
		_ = file.Close()
		_ = os.Remove(path)
		return 0, cause
	}
	for _, member := range members {
		select {
		case <-ctx.Done():
			return fail(ctx.Err())
		default:
		}
		info, err := os.Stat(member.source)
		if err != nil {
			return fail(err)
		}
		header, err := zip.FileInfoHeader(info)
		if err != nil {
			return fail(err)
		}
		header.Name = member.name
		header.Method = zip.Deflate
		entry, err := writer.CreateHeader(header)
		if err != nil {
			return fail(err)
		}
		source, err := os.Open(member.source)
		if err != nil {
			return fail(err)
		}
		_, copyErr := io.Copy(entry, source)
		closeErr := source.Close()
		if copyErr != nil {
			return fail(copyErr)
		}
		if closeErr != nil {
			return fail(closeErr)
		}
	}
	if err := writer.Close(); err != nil {
		_ = file.Close()
		_ = os.Remove(path)
		return 0, err
	}
	if err := file.Close(); err != nil {
		_ = os.Remove(path)
		return 0, err
	}
	info, err := os.Stat(path)
	if err != nil {
		return 0, err
	}
	if info.Size() > maxInlineBytes {
		_ = os.Remove(path)
		return 0, fmt.Errorf("archive is too large to serve through the shell (%d bytes)", info.Size())
	}
	return info.Size(), nil
}

func (h *Host) archiveBuild(_ context.Context, p payload) (any, error) {
	sessionID, err := requireString(p, "sessionId")
	if err != nil {
		return nil, err
	}
	rawPaths, ok := p["paths"].([]any)
	if !ok {
		return nil, badRequest("paths must be an array of strings")
	}
	paths := make([]string, 0, len(rawPaths))
	for _, raw := range rawPaths {
		value, ok := raw.(string)
		if !ok {
			return nil, badRequest("paths must be an array of strings")
		}
		paths = append(paths, value)
	}
	name, err := requireString(p, "name")
	if err != nil {
		return nil, err
	}
	stem, err := safeArchiveStem(name)
	if err != nil {
		return nil, err
	}
	cwd, err := h.cwdOf(p)
	if err != nil {
		return nil, err
	}
	members, err := h.collectArchiveMembers(cwd, paths)
	if err != nil {
		return nil, err
	}
	temp, err := os.CreateTemp("", "gaea-sidebar-archive-*.zip")
	if err != nil {
		return nil, fsError("cannot allocate archive temp file")
	}
	path := temp.Name()
	if err := temp.Close(); err != nil {
		_ = os.Remove(path)
		return nil, fsError("cannot prepare archive temp file")
	}
	_ = os.Remove(path) // let writeZipArchive claim the path with O_EXCL
	id := archiveID()
	fileName := stem + ".zip"
	task := &archiveTask{
		id: id, sessionID: sessionID, name: fileName, path: path,
		state: "building", createdAt: time.Now(),
	}
	if err := h.archives.add(task); err != nil {
		return nil, newError("archive-error", err.Error(), http.StatusServiceUnavailable)
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), archiveBuildLimit)
		defer cancel()
		select {
		case h.archives.sem <- struct{}{}:
			defer func() { <-h.archives.sem }()
		case <-ctx.Done():
			h.archives.finish(task, "error", 0, "archive build timed out")
			return
		}
		bytes, buildErr := writeZipArchive(ctx, path, members)
		if buildErr != nil {
			if !h.archives.finish(task, "error", 0, buildErr.Error()) {
				_ = os.Remove(path)
			}
			return
		}
		if !h.archives.finish(task, "ready", bytes, "") {
			_ = os.Remove(path)
			return
		}
		time.AfterFunc(archiveTTL, func() {
			if snapshot, ok := h.archives.get(sessionID, id); ok && snapshot.state == "ready" {
				h.archives.remove(id)
				_ = os.Remove(path)
			}
		})
	}()
	return map[string]any{"id": id, "name": fileName, "entries": len(members)}, nil
}

func (h *Host) archiveStatus(_ context.Context, p payload) (any, error) {
	sessionID, err := requireString(p, "sessionId")
	if err != nil {
		return nil, err
	}
	id, err := requireString(p, "id")
	if err != nil {
		return nil, err
	}
	task, ok := h.archives.get(sessionID, id)
	if !ok {
		return nil, newError("not-found", "archive build not found", http.StatusNotFound)
	}
	out := map[string]any{"state": task.state, "bytes": task.bytes}
	if task.state == "error" {
		out["error"] = task.errText
	}
	return out, nil
}

func (h *Host) serveArchive(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	sessionID := r.URL.Query().Get("sessionId")
	id := r.URL.Query().Get("id")
	if sessionID == "" || id == "" {
		writeError(w, badRequest("sessionId and id are required"))
		return
	}
	task, ok := h.archives.take(sessionID, id)
	if !ok {
		writeError(w, newError("not-found", "archive is not ready", http.StatusNotFound))
		return
	}
	defer func() { _ = os.Remove(task.path) }()
	file, err := os.Open(task.path)
	if err != nil {
		writeError(w, fsError("archive file is no longer available"))
		return
	}
	defer func() { _ = file.Close() }()
	info, err := file.Stat()
	if err != nil {
		writeError(w, fsError("cannot stat archive file"))
		return
	}
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Length", fmt.Sprintf("%d", info.Size()))
	w.Header().Set("Content-Disposition", `attachment; filename*=UTF-8''`+url.PathEscape(task.name))
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusOK)
	_, _ = io.CopyN(w, file, info.Size())
}
