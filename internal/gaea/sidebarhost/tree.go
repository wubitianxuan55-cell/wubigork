package sidebarhost

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// 单层目录列表（上游 fs-tree.ts）。语义照搬：目录在前、名字大小写不敏感排序并
// 带确定性平局项、点开头标 hidden、符号链接 stat 一次（指向目录的链接当目录展开、
// 悬空的标 broken）、目录行再读一次自己的层以标记单链（compact，供面包屑折叠）。

const (
	// listLimit 是一层目录的行数上限（超出标 truncated）。
	listLimit = 1000
	// fsTreesMaxPaths 是一次 fs.trees 批请求的层数上限。
	fsTreesMaxPaths = 64

	directoryCacheTTL = 1500 * time.Millisecond
	directoryCacheMax = 512

	probeBudget = 32

	symlinkProbeConcurrency = 32
	compactProbeConcurrency = 32
	compactProbeMax         = 32
)

// FsEntry 是文件树的一行。
type FsEntry struct {
	Name      string `json:"name"`
	Path      string `json:"path"`
	IsDir     bool   `json:"isDir"`
	Hidden    bool   `json:"hidden"`
	IsSymlink bool   `json:"isSymlink"`
	Broken    bool   `json:"broken"`
	// Compact 只在目录行内容恰好一个有效子项时出现（折叠成一行面包屑）。
	Compact *bool `json:"compact,omitempty"`
}

// FsListing 是列出的一个层；fs.trees 的单层失败只报 Error（整批仍成功）。
type FsListing struct {
	Path      string    `json:"path"`
	Entries   []FsEntry `json:"entries"`
	Truncated bool      `json:"truncated"`
	Error     string    `json:"error,omitempty"`
}

var compactTrue = true

// compareEntries 是目录在前的名字序：小写名比较，原名做平局项（A 在 a 之前）。
func compareEntries(a, b FsEntry) int {
	if a.IsDir != b.IsDir {
		if a.IsDir {
			return -1
		}
		return 1
	}
	la, lb := strings.ToLower(a.Name), strings.ToLower(b.Name)
	if la != lb {
		if la < lb {
			return -1
		}
		return 1
	}
	switch {
	case a.Name == b.Name:
		return 0
	case a.Name < b.Name:
		return -1
	}
	return 1
}

type cacheEntry struct {
	at      time.Time
	listing FsListing
}

// dirCache 是层缓存：键是「绝对目录 + 上限 + 排除集身份」，短 TTL 吸收一次
// 重渲染带来的重复列表；任何写入方与目录监听都显式失效（invalidateDir）。
type dirCache struct {
	mu    sync.Mutex
	items map[string]*cacheEntry
	order []string
}

func newDirCache() *dirCache {
	return &dirCache{items: map[string]*cacheEntry{}}
}

func (c *dirCache) get(key string, now time.Time) (FsListing, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	entry, ok := c.items[key]
	if !ok || now.Sub(entry.at) >= directoryCacheTTL {
		return FsListing{}, false
	}
	return entry.listing, true
}

func (c *dirCache) put(key string, listing FsListing, now time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if _, exists := c.items[key]; !exists {
		c.order = append(c.order, key)
	}
	c.items[key] = &cacheEntry{at: now, listing: listing}
	for len(c.order) > directoryCacheMax {
		oldest := c.order[0]
		c.order = c.order[1:]
		delete(c.items, oldest)
	}
}

// invalidateDir 丢掉一个目录的缓存层；path 为空清空全部。
func (c *dirCache) invalidateDir(path string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if path == "" {
		c.items = map[string]*cacheEntry{}
		c.order = nil
		return
	}
	prefix := filepath.Clean(path) + "\x00"
	kept := c.order[:0]
	for _, key := range c.order {
		if strings.HasPrefix(key, prefix) {
			delete(c.items, key)
			continue
		}
		kept = append(kept, key)
	}
	c.order = kept
}

// InvalidateDir 是宿主面的缓存失效：外部写入工作区后调用，下一次 fs.tree
// 不会拿到写入前的层。
func (h *Host) InvalidateDir(path string) {
	h.cache.invalidateDir(path)
}

// probeGate 是一次列表请求各层共享的探测预算闸（fs.trees 批里各层不叠乘）。
type probeGate chan struct{}

func newProbeGate() probeGate {
	return make(probeGate, probeBudget)
}

func (g probeGate) run(fn func()) {
	g <- struct{}{}
	defer func() { <-g }()
	fn()
}

// listDirectory 经缓存列一层目录；读失败回 fs-error 且不缓存。
func (h *Host) listDirectory(dir string, maxEntries int, exclude *excludeMatcher, gate probeGate) (FsListing, error) {
	key := fmt.Sprintf("%s\x00%d\x00%s", dir, maxEntries, exclude.key())
	now := time.Now()
	if listing, ok := h.cache.get(key, now); ok {
		return listing, nil
	}
	listing, err := readDirectory(dir, maxEntries, exclude, gate)
	if err != nil {
		return FsListing{}, err
	}
	h.cache.put(key, listing, now)
	return listing, nil
}

func dirPrefix(dir string) string {
	if strings.HasSuffix(dir, string(filepath.Separator)) {
		return dir
	}
	return dir + string(filepath.Separator)
}

func readDirectory(dir string, maxEntries int, exclude *excludeMatcher, gate probeGate) (FsListing, error) {
	dirents, err := os.ReadDir(dir)
	if err != nil {
		return FsListing{}, fsError("cannot list %q: %s", dir, messageOf(err))
	}
	prefix := dirPrefix(dir)
	// 排除在截断之前：被排除的项不占这一层的行预算；折叠探测用同一份探针。
	visible := make([]fs.DirEntry, 0, len(dirents))
	for _, dirent := range dirents {
		if !exclude.test(prefix+dirent.Name(), dirent.Name()) {
			visible = append(visible, dirent)
		}
	}
	truncated := len(visible) > maxEntries
	kept := visible
	if truncated {
		kept = visible[:maxEntries]
	}
	rows := make([]FsEntry, len(kept))
	for index, dirent := range kept {
		rows[index] = FsEntry{
			Name:      dirent.Name(),
			Path:      prefix + dirent.Name(),
			IsDir:     dirent.IsDir(),
			IsSymlink: dirent.Type()&fs.ModeSymlink != 0,
			Hidden:    strings.HasPrefix(dirent.Name(), "."),
		}
	}
	probeSymlinkTargets(rows, gate)
	// 截断的层跳过折叠标记：屏上的行只是太宽一层的切片，折叠与否由上限而非
	// 目录本身决定。
	if !truncated {
		probeCompactRows(rows, exclude, gate)
	}
	sort.SliceStable(rows, func(i, j int) bool { return compareEntries(rows[i], rows[j]) < 0 })
	return FsListing{Path: dir, Entries: rows, Truncated: truncated}, nil
}

// forEachRow 用至多 concurrency 个 worker 按行序访问（两个探测器共用同一上界）。
func forEachRow(rows []FsEntry, concurrency int, visit func(row *FsEntry)) {
	workers := min(concurrency, len(rows))
	if workers <= 0 {
		return
	}
	next := atomic.Int64{}
	var wg sync.WaitGroup
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for {
				index := int(next.Add(1)) - 1
				if index >= len(rows) {
					return
				}
				visit(&rows[index])
			}
		}()
	}
	wg.Wait()
}

// probeSymlinkTargets 把每个符号链接行的目标 stat 一次：stat 跟随链接链，任何
// 失败（目标缺失、ELOOP、无权限）都让行留在「坏掉的文件形链接」上。
func probeSymlinkTargets(rows []FsEntry, gate probeGate) {
	forEachRow(rows, symlinkProbeConcurrency, func(row *FsEntry) {
		if !row.IsSymlink {
			return
		}
		var info fs.FileInfo
		gate.run(func() {
			var err error
			info, err = os.Stat(row.Path)
			if err != nil {
				info = nil
			}
		})
		row.IsDir = info != nil && info.IsDir()
		row.Broken = info == nil
	})
}

// probeCompactRows 给「内容恰好一个非链接子项」的目录行打 compact；一层最多
// 探测 compactProbeMax 个目录行（折叠只是装饰，宽层不为每行付一次 opendir）。
func probeCompactRows(rows []FsEntry, exclude *excludeMatcher, gate probeGate) {
	probed := atomic.Int64{}
	forEachRow(rows, compactProbeConcurrency, func(row *FsEntry) {
		if !row.IsDir || row.Broken {
			return
		}
		// 计的是探测数不是访问数：跳过的行不花预算，自增在 await 之前，并发 worker
		// 不会超发。
		if probed.Add(1) > compactProbeMax {
			return
		}
		var compact bool
		gate.run(func() { compact = hasSingletonChild(row.Path, exclude) })
		if compact {
			row.Compact = &compactTrue
		}
	})
}

// hasSingletonChild 报告 dir 是否恰好只有一个有效子项（点开头与被排除的不算），
// 且该子项不是符号链接（自指链接会让客户端的折叠链无限走下去）。
func hasSingletonChild(dir string, exclude *excludeMatcher) bool {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return false
	}
	var only fs.DirEntry
	for _, entry := range entries {
		if strings.HasPrefix(entry.Name(), ".") || exclude.test(dirPrefix(dir)+entry.Name(), entry.Name()) {
			continue
		}
		if only != nil {
			return false
		}
		only = entry
	}
	return only != nil && only.Type()&fs.ModeSymlink == 0
}
