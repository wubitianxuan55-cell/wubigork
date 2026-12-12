// httpface.go — 文学面板 HTTP 面（M4.3，照造价/方案同款）：常驻守护
// （gaea-wenxue-sidecar.exe -http 127.0.0.1:30968），回环监听；宿主代理
// （plugins/gaea-wenxue/lib/index.js）剥 /gaea/wapi 前缀转发 /api/*。鉴权由
// 宿主路由承担。只读面：书架（tuwen 书目录扫描+逐书统计）+ 角色库（清单/
// 详情/立绘 data URL，V4 同款「库只读不回写」红线，无写端点）+ 运维日志。
package main

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
	"unicode"

	"gaea-sidecar/internal/characterlib"
	"gaea-sidecar/internal/wenxues"
	"gaea-sidecar/internal/xlog"
)

func logsDirForWenxueHTTP() string {
	home := strings.TrimSpace(os.Getenv("DSH_HOME"))
	if home == "" {
		home, _ = os.Getwd()
	}
	return filepath.Join(home, "logs", "gaea-wenxue")
}

// bookEntry 书架一条：书目录名 + 轻统计（章节数/总字数/定稿数/最后修改）。
type bookEntry struct {
	Name       string `json:"name"`
	Path       string `json:"path"`
	HasInfo    bool   `json:"hasInfo"`
	Chapters   int    `json:"chapters"`
	Words      int    `json:"words"`
	Finals     int    `json:"finals"`
	Characters int    `json:"characters"`
	ModTime    int64  `json:"modTime"`
	AdultLevel string `json:"adultLevel,omitempty"`
}

// scanShelf 扫书库根：子目录含 章节/|定稿/|书籍信息.md 之一即书；逐书轻统计。
func scanShelf(root string) []bookEntry {
	entries, err := os.ReadDir(root)
	if err != nil {
		return nil
	}
	var out []bookEntry
	for _, e := range entries {
		if !e.IsDir() || strings.HasPrefix(e.Name(), ".") {
			continue
		}
		dir := filepath.Join(root, e.Name())
		hasInfo := fileExists(dir, "书籍信息.md")
		hasChapters := fileExists(dir, "章节")
		hasFinals := fileExists(dir, "定稿")
		if !hasInfo && !hasChapters && !hasFinals {
			continue // 非书目录跳过
		}
		entry := bookEntry{Name: e.Name(), Path: dir, HasInfo: hasInfo}
		chapters := wenxues.ExportListChapters(dir)
		entry.Chapters = len(chapters)
		for _, c := range chapters {
			entry.Words += c.Words
		}
		entry.Finals = len(wenxues.ExportListFinalChapters(dir))
		if chars := listBookCharacters(dir); chars > 0 {
			entry.Characters = chars
		}
		if info, err := os.Stat(dir); err == nil {
			entry.ModTime = info.ModTime().Unix()
		}
		entry.AdultLevel = readAdultLevel(dir)
		out = append(out, entry)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ModTime > out[j].ModTime })
	return out
}

func fileExists(dir, name string) bool {
	_, err := os.Stat(filepath.Join(dir, name))
	return err == nil
}

// readAdultLevel 读书籍信息.md 的成人等级行（V4 wenxueAdultLevelFromInfo 同口径）。
func readAdultLevel(dir string) string {
	raw, err := os.ReadFile(filepath.Join(dir, "书籍信息.md"))
	if err != nil {
		return ""
	}
	for _, line := range strings.Split(string(raw), "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "- 成人等级：") {
			return strings.TrimSpace(strings.TrimPrefix(line, "- 成人等级："))
		}
	}
	return ""
}

func runHTTPWenxue(addr, workRoot, charlibPath string) error {
	var charLib *characterlib.Store
	if chb := resolveCharlibPath(); chb != "" {
		charLib = characterlib.NewStore(chb)
	}
	_ = charlibPath
	httpLog := xlog.New(logsDirForWenxueHTTP(), "http")

	writeJSON := func(w http.ResponseWriter, v any) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_ = json.NewEncoder(w).Encode(v)
	}
	fail := func(w http.ResponseWriter, code int, e error) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(code)
		_ = json.NewEncoder(w).Encode(map[string]any{"ok": false, "error": e.Error()})
	}

	mux := http.NewServeMux()

	// ── 书架 ──
	mux.HandleFunc("GET /api/shelf", func(w http.ResponseWriter, r *http.Request) {
		books := scanShelf(workRoot)
		writeJSON(w, map[string]any{"ok": true, "root": workRoot, "books": books})
	})

	// ── 角色库（只读红线） ──
	mux.HandleFunc("GET /api/characters", func(w http.ResponseWriter, r *http.Request) {
		if charLib == nil {
			fail(w, 503, fmt.Errorf("角色库未初始化（-migrate-charlib-from 建库后可用）"))
			return
		}
		items, total, err := charLib.List(r.URL.Query().Get("query"), r.URL.Query().Get("kind"), false, 200, 0)
		if err != nil {
			fail(w, 500, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "characters": items, "total": total})
	})
	mux.HandleFunc("GET /api/character", func(w http.ResponseWriter, r *http.Request) {
		if charLib == nil {
			fail(w, 503, fmt.Errorf("角色库未初始化"))
			return
		}
		c, err := charLib.Get(strings.TrimSpace(r.URL.Query().Get("id")))
		if err != nil {
			fail(w, 500, err)
			return
		}
		if c == nil {
			fail(w, 404, fmt.Errorf("角色不存在"))
			return
		}
		writeJSON(w, map[string]any{"ok": true, "character": c})
	})
	// 立绘：portrait_url 为 portraits/ 相对路径 → 库目录下文件转 data URL；
	// data:/http(s): 直通（前端直接用）。
	mux.HandleFunc("GET /api/portrait", func(w http.ResponseWriter, r *http.Request) {
		if charLib == nil {
			fail(w, 503, fmt.Errorf("角色库未初始化"))
			return
		}
		c, err := charLib.Get(strings.TrimSpace(r.URL.Query().Get("id")))
		if err != nil || c == nil || strings.TrimSpace(c.PortraitURL) == "" {
			fail(w, 404, fmt.Errorf("无立绘"))
			return
		}
		u := c.PortraitURL
		lower := strings.ToLower(u)
		if strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://") || strings.HasPrefix(lower, "data:") {
			writeJSON(w, map[string]any{"ok": true, "url": u})
			return
		}
		rel := strings.TrimPrefix(strings.ReplaceAll(filepath.ToSlash(u), "\\", "/"), "/")
		if !strings.HasPrefix(rel, "portraits/") {
			fail(w, 404, fmt.Errorf("立绘路径不在托管目录内"))
			return
		}
		path := filepath.Join(filepath.Dir(resolveCharlibPath()), filepath.FromSlash(rel))
		raw, err := os.ReadFile(path)
		if err != nil {
			fail(w, 404, fmt.Errorf("立绘文件缺失: %v", err))
			return
		}
		ext := strings.ToLower(filepath.Ext(path))
		mime := map[string]string{".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp"}[ext]
		if mime == "" {
			fail(w, 415, fmt.Errorf("不支持的图片类型 %s", ext))
			return
		}
		writeJSON(w, map[string]any{"ok": true, "url": "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(raw)})
	})

	// ── 设定 / 阅读（书内只读；路径必须落在书目录内） ──

	// bookDir 解析 book 参数 → 书目录绝对路径（wxResolve 同口径：绝对直通/
	// 相对锚书库根），并做书库根内校验。
	bookDir := func(book string) (string, error) {
		book = strings.TrimSpace(book)
		if book == "" {
			return "", fmt.Errorf("book（书目录或书名）为必填")
		}
		var dir string
		if filepath.IsAbs(book) {
			dir = filepath.Clean(book)
		} else {
			dir = filepath.Clean(filepath.Join(workRoot, book))
		}
		absRoot, _ := filepath.Abs(workRoot)
		absDir, _ := filepath.Abs(dir)
		rel, rerr := filepath.Rel(absRoot, absDir)
		if rerr != nil || rel == "." || strings.HasPrefix(rel, "..") {
			return "", fmt.Errorf("书目录不在书库根 %s 内", workRoot)
		}
		if info, err := os.Stat(absDir); err != nil || !info.IsDir() {
			return "", fmt.Errorf("书目录不存在: %s", absDir)
		}
		return absDir, nil
	}
	// inBook 校验目标文件路径落在书目录内（防穿越），返回绝对路径。
	// target 相对书目录解析（书=锚；面板传的都是清单回执里的书相对路径）。
	inBook := func(bookDir, target string) (string, error) {
		target = strings.TrimSpace(target)
		if target == "" {
			return "", fmt.Errorf("path 为必填")
		}
		abs := target
		if !filepath.IsAbs(abs) {
			abs = filepath.Join(bookDir, filepath.FromSlash(target))
		}
		abs = filepath.Clean(abs)
		absDir, _ := filepath.Abs(bookDir)
		rel, rerr := filepath.Rel(absDir, abs)
		if rerr != nil || strings.HasPrefix(rel, "..") {
			return "", fmt.Errorf("路径越出书目录")
		}
		return abs, nil
	}

	// 设定清单：设定/（或 worldview/、设定集/）下的 md/txt 文档。
	mux.HandleFunc("GET /api/settings", func(w http.ResponseWriter, r *http.Request) {
		book := r.URL.Query().Get("book")
		dir, err := bookDir(book)
		if err != nil {
			fail(w, 400, err)
			return
		}
		relDir := wenxues.ExportFindDir(dir, "settings")
		type doc struct {
			Path  string `json:"path"`
			Name  string `json:"name"`
			Words int    `json:"words"`
		}
		out := []doc{}
		if relDir != "" {
			absDir := filepath.Join(dir, filepath.FromSlash(relDir))
			if files, ferr := os.ReadDir(absDir); ferr == nil {
				for _, f := range files {
					if f.IsDir() {
						continue
					}
					ext := strings.ToLower(filepath.Ext(f.Name()))
					if ext != ".md" && ext != ".txt" && ext != ".markdown" {
						continue
					}
					raw, rerr := os.ReadFile(filepath.Join(absDir, f.Name()))
					if rerr != nil {
						continue
					}
					words := 0
					for _, rr := range string(raw) {
						if !unicode.IsSpace(rr) {
							words++
						}
					}
					out = append(out, doc{Path: relDir + "/" + f.Name(), Name: strings.TrimSuffix(f.Name(), filepath.Ext(f.Name())), Words: words})
				}
			}
		}
		writeJSON(w, map[string]any{"ok": true, "dir": relDir, "settings": out})
	})
	// 设定文档内容。
	mux.HandleFunc("GET /api/setting", func(w http.ResponseWriter, r *http.Request) {
		dir, err := bookDir(r.URL.Query().Get("book"))
		if err != nil {
			fail(w, 400, err)
			return
		}
		abs, err := inBook(dir, r.URL.Query().Get("path"))
		if err != nil {
			fail(w, 400, err)
			return
		}
		content, err := wenxues.ExportReadBookFile(abs)
		if err != nil {
			fail(w, 400, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "content": content})
	})
	// 定稿清单（阅读窗目录）。
	mux.HandleFunc("GET /api/finals", func(w http.ResponseWriter, r *http.Request) {
		dir, err := bookDir(r.URL.Query().Get("book"))
		if err != nil {
			fail(w, 400, err)
			return
		}
		chapters := wenxues.ExportListFinalChapters(dir)
		writeJSON(w, map[string]any{"ok": true, "chapters": chapters})
	})
	// 定稿章节内容（阅读窗正文）。
	mux.HandleFunc("GET /api/final", func(w http.ResponseWriter, r *http.Request) {
		dir, err := bookDir(r.URL.Query().Get("book"))
		if err != nil {
			fail(w, 400, err)
			return
		}
		abs, err := inBook(dir, r.URL.Query().Get("path"))
		if err != nil {
			fail(w, 400, err)
			return
		}
		content, err := wenxues.ExportReadBookFile(abs)
		if err != nil {
			fail(w, 400, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "content": content})
	})

	// ── 新建书（宿主侧 mkdir；web 端无原生建目录能力） ──
	// 书骨架=五个标准目录（章节/角色/时间线/设定/定稿，V4 同约定）；书籍信息.md
	// 留给会话按用户口述补写（workbench 纪律）。
	mux.HandleFunc("POST /api/book/create", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Name string `json:"name"`
		}
		if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
			fail(w, 400, err)
			return
		}
		name := sanitizeBookName(in.Name)
		if name == "" {
			fail(w, 400, fmt.Errorf("书名无效（清洗后为空）"))
			return
		}
		dir := filepath.Join(workRoot, name)
		if _, err := os.Stat(dir); err == nil {
			fail(w, 409, fmt.Errorf("书目录已存在: %s", dir))
			return
		}
		for _, sub := range []string{"章节", "角色", "时间线", "设定", "定稿"} {
			if err := os.MkdirAll(filepath.Join(dir, sub), 0o755); err != nil {
				fail(w, 500, fmt.Errorf("建 %s 失败: %w", sub, err))
				return
			}
		}
		writeJSON(w, map[string]any{"ok": true, "path": dir, "name": name})
	})

	// ── 书内角色卡（单向：导入/自写落卡，不回写共用库） ──
	mux.HandleFunc("GET /api/book-characters", func(w http.ResponseWriter, r *http.Request) {
		dir, err := bookDir(r.URL.Query().Get("book"))
		if err != nil {
			fail(w, 400, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "cards": wenxues.ExportListBookCharacters(dir)})
	})
	mux.HandleFunc("GET /api/book-character", func(w http.ResponseWriter, r *http.Request) {
		dir, err := bookDir(r.URL.Query().Get("book"))
		if err != nil {
			fail(w, 400, err)
			return
		}
		abs, err := inBook(dir, r.URL.Query().Get("path"))
		if err != nil {
			fail(w, 400, err)
			return
		}
		content, err := wenxues.ExportReadBookFile(abs)
		if err != nil {
			fail(w, 400, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "content": content})
	})

	// ── 运维日志 ──
	mux.HandleFunc("GET /api/logs", func(w http.ResponseWriter, r *http.Request) {
		entries, err := httpLog.Query("", "", 200)
		if err != nil {
			fail(w, 500, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "entries": entries})
	})

	wrap := func(h http.HandlerFunc) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			sw := &statusWriter{ResponseWriter: w, code: 200}
			h(sw, r)
			httpLog.Log(xlog.Entry{Tool: r.Method + " " + r.URL.Path, DurationMS: time.Since(start).Milliseconds(), OK: sw.code < 400})
		}
	}
	srv := &http.Server{Addr: addr, Handler: wrap(mux.ServeHTTP), ReadHeaderTimeout: 10 * time.Second}
	err := srv.ListenAndServe()
	if err == http.ErrServerClosed {
		err = nil
	}
	if err != nil {
		err = fmt.Errorf("http serve: %w", err)
	}
	return err
}

// listBookCharacters 数书目录角色卡（角色/*.md；无目录返回 -1）。
func listBookCharacters(dir string) int {
	entries, err := os.ReadDir(filepath.Join(dir, "角色"))
	if err != nil {
		return -1
	}
	n := 0
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(strings.ToLower(e.Name()), ".md") {
			n++
		}
	}
	return n
}

// statusWriter 捕获状态码（日志用）。
type statusWriter struct {
	http.ResponseWriter
	code int
}

func (w *statusWriter) WriteHeader(code int) {
	w.code = code
	w.ResponseWriter.WriteHeader(code)
}

// sanitizeBookName 书名清洗（非法字符→下划线，首尾空白剥离）。
func sanitizeBookName(name string) string {
	name = strings.TrimSpace(name)
	var b strings.Builder
	for _, r := range name {
		if strings.ContainsRune(`\/:*?"<>|`, r) || r < 32 {
			b.WriteRune('_')
			continue
		}
		b.WriteRune(r)
	}
	return strings.TrimSpace(b.String())
}
