// httpface.go — 文学面板 HTTP 面（M4.3，照造价/方案同款）：常驻守护
// （gaea-wenxue-sidecar.exe -http 127.0.0.1:30968），回环监听；宿主代理
// （plugins/gaea-wenxue/lib/index.js）剥 /gaea/wapi 前缀转发 /api/*。鉴权由
// 宿主路由承担。只读面：书架（tuwen 书目录扫描+逐书统计）+ 角色库（清单/
// 详情/立绘 data URL，V4 同款「库只读不回写」红线，无写端点）+ 运维日志。
package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode"

	"gaea-sidecar/internal/characterlib"
	"gaea-sidecar/internal/portraitgen"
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

type portraitGenerateInput struct {
	Source        string              `json:"source"`
	ID            string              `json:"id,omitempty"`
	Book          string              `json:"book,omitempty"`
	CharacterPath string              `json:"characterPath,omitempty"`
	Profile       portraitgen.Profile `json:"profile"`
}

type portraitSaveInput struct {
	Book          string `json:"book"`
	CharacterPath string `json:"characterPath"`
	DataURL       string `json:"dataUrl"`
}

type bookRelationshipNode struct {
	Path     string `json:"path"`
	Name     string `json:"name"`
	Relation string `json:"relation,omitempty"`
	Excerpt  string `json:"excerpt,omitempty"`
	Center   bool   `json:"center"`
	Degree   int    `json:"degree"`
}

type bookRelationshipEdge struct {
	Source string `json:"source"`
	Target string `json:"target"`
	Label  string `json:"label,omitempty"`
}

type bookRelationshipCard struct {
	Path          string
	Name          string
	Excerpt       string
	Aliases       []string
	RelationLines []string
	Mentions      map[string]string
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
	portraitCfg := portraitgen.ConfigFromEnv()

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
		limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
		offset, _ := strconv.Atoi(r.URL.Query().Get("offset"))
		if limit <= 0 || limit > 200 {
			limit = 50
		}
		if offset < 0 {
			offset = 0
		}
		items, total, err := charLib.List(
			r.URL.Query().Get("query"),
			r.URL.Query().Get("kind"),
			false,
			limit,
			offset,
		)
		if err != nil {
			fail(w, 500, err)
			return
		}
		// 列表只传轻量索引；立绘按选中角色单独走 /api/portrait，避免每页响应
		// 携带大段 Base64 图片。
		for i := range items {
			items[i].PortraitURL = ""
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
		c.PortraitURL = ""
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
	mux.HandleFunc("GET /api/portrait/config", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		err := portraitgen.Check(ctx, portraitCfg)
		payload := map[string]any{
			"ok":        true,
			"available": err == nil,
			"backend":   portraitCfg.Backend,
			"model":     portraitCfg.Model,
		}
		if err != nil {
			payload["error"] = err.Error()
		}
		writeJSON(w, payload)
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
	characterFile := func(dir, target string) (string, string, error) {
		abs, err := inBook(dir, target)
		if err != nil {
			return "", "", err
		}
		rel, err := filepath.Rel(dir, abs)
		if err != nil {
			return "", "", err
		}
		rel = filepath.ToSlash(rel)
		charDir := strings.Trim(filepath.ToSlash(wenxues.ExportFindDir(dir, "characters")), "/")
		if charDir == "" || (rel != charDir && !strings.HasPrefix(rel, charDir+"/")) {
			return "", "", fmt.Errorf("角色卡路径不在“%s”目录内", charDir)
		}
		ext := strings.ToLower(filepath.Ext(abs))
		if ext != ".md" && ext != ".markdown" && ext != ".txt" {
			return "", "", fmt.Errorf("仅支持角色卡 .md/.markdown/.txt")
		}
		return abs, strings.TrimSuffix(filepath.Base(abs), filepath.Ext(abs)), nil
	}
	portraitDir := func(dir string) string {
		charDir := wenxues.ExportFindDir(dir, "characters")
		if charDir == "" {
			charDir = "角色"
		}
		return filepath.Join(dir, filepath.FromSlash(charDir), "剧照")
	}

	// ── AI 剧照：V4 同款半身人像提示词；共用库仅生成预览，不写回 ──
	mux.HandleFunc("POST /api/portrait/generate", func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
		var in portraitGenerateInput
		if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
			fail(w, 400, fmt.Errorf("剧照参数无效: %w", err))
			return
		}
		profile := in.Profile
		switch strings.TrimSpace(in.Source) {
		case "library":
			if charLib == nil {
				fail(w, 503, fmt.Errorf("角色库未初始化"))
				return
			}
			c, err := charLib.Get(strings.TrimSpace(in.ID))
			if err != nil {
				fail(w, 500, err)
				return
			}
			if c == nil {
				fail(w, 404, fmt.Errorf("角色不存在"))
				return
			}
			profile = portraitProfileFromCharacter(c)
		case "book":
			dir, err := bookDir(in.Book)
			if err != nil {
				fail(w, 400, err)
				return
			}
			abs, _, err := characterFile(dir, in.CharacterPath)
			if err != nil {
				fail(w, 400, err)
				return
			}
			raw, err := os.ReadFile(abs)
			if err != nil {
				fail(w, 400, fmt.Errorf("读取角色卡失败: %w", err))
				return
			}
			profile = mergePortraitProfile(profile, portraitProfileFromMarkdown(string(raw), strings.TrimSuffix(filepath.Base(abs), filepath.Ext(abs))))
		default:
			fail(w, 400, fmt.Errorf("source 必须是 library 或 book"))
			return
		}
		if strings.TrimSpace(profile.Name) == "" {
			fail(w, 400, fmt.Errorf("角色名称不能为空"))
			return
		}
		result, err := portraitgen.Generate(r.Context(), portraitCfg, profile)
		if err != nil {
			fail(w, 502, err)
			return
		}
		writeJSON(w, map[string]any{
			"ok":      true,
			"url":     result.URL,
			"backend": result.Backend,
			"model":   result.Model,
			"saved":   false,
		})
	})
	mux.HandleFunc("GET /api/book-portrait", func(w http.ResponseWriter, r *http.Request) {
		dir, err := bookDir(r.URL.Query().Get("book"))
		if err != nil {
			fail(w, 400, err)
			return
		}
		_, stem, err := characterFile(dir, r.URL.Query().Get("character"))
		if err != nil {
			fail(w, 400, err)
			return
		}
		path, err := latestBookPortrait(portraitDir(dir), stem)
		if err != nil {
			fail(w, 404, err)
			return
		}
		raw, err := os.ReadFile(path)
		if err != nil {
			fail(w, 404, fmt.Errorf("剧照文件缺失: %w", err))
			return
		}
		writeJSON(w, map[string]any{
			"ok":   true,
			"url":  bytesToImageDataURL(raw),
			"path": relPathSlash(dir, path),
		})
	})
	mux.HandleFunc("POST /api/book-portrait/save", func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, 48<<20)
		var in portraitSaveInput
		if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
			fail(w, 400, fmt.Errorf("保存剧照参数无效: %w", err))
			return
		}
		dir, err := bookDir(in.Book)
		if err != nil {
			fail(w, 400, err)
			return
		}
		_, stem, err := characterFile(dir, in.CharacterPath)
		if err != nil {
			fail(w, 400, err)
			return
		}
		raw, ext, err := decodeImageDataURL(in.DataURL)
		if err != nil {
			fail(w, 400, err)
			return
		}
		outDir := portraitDir(dir)
		if err := os.MkdirAll(outDir, 0o755); err != nil {
			fail(w, 500, fmt.Errorf("创建剧照目录失败: %w", err))
			return
		}
		name := fmt.Sprintf("%s-%s%s", sanitizeFileStem(stem), time.Now().Format("20060102-150405"), ext)
		target := filepath.Join(outDir, name)
		tmp, err := os.CreateTemp(outDir, ".portrait-*.tmp")
		if err != nil {
			fail(w, 500, fmt.Errorf("创建剧照临时文件失败: %w", err))
			return
		}
		tmpName := tmp.Name()
		defer func() { _ = os.Remove(tmpName) }()
		if _, err := tmp.Write(raw); err != nil {
			_ = tmp.Close()
			fail(w, 500, fmt.Errorf("写入剧照失败: %w", err))
			return
		}
		if err := tmp.Close(); err != nil {
			fail(w, 500, fmt.Errorf("关闭剧照文件失败: %w", err))
			return
		}
		if err := os.Rename(tmpName, target); err != nil {
			fail(w, 500, fmt.Errorf("提交剧照文件失败: %w", err))
			return
		}
		writeJSON(w, map[string]any{
			"ok":   true,
			"path": relPathSlash(dir, target),
			"url":  bytesToImageDataURL(raw),
		})
	})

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
	// 关系谱：以选中角色为中心，合并“当前角色提到别人”和“别人提到当前
	// 角色”的一跳关系；邻接角色之间若也有关系，再补成局部拓扑。
	mux.HandleFunc("GET /api/book-relationship-graph", func(w http.ResponseWriter, r *http.Request) {
		dir, err := bookDir(r.URL.Query().Get("book"))
		if err != nil {
			fail(w, 400, err)
			return
		}
		nodes, edges, err := buildBookRelationshipGraph(dir, r.URL.Query().Get("path"), characterFile)
		if err != nil {
			fail(w, 400, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "nodes": nodes, "edges": edges})
	})

	// ── 运维日志 ──
	mux.HandleFunc("GET /api/logs", func(w http.ResponseWriter, r *http.Request) {
		limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
		if limit <= 0 || limit > 1000 {
			limit = 200
		}
		entries, err := httpLog.Query(
			strings.TrimSpace(r.URL.Query().Get("tool")),
			strings.TrimSpace(r.URL.Query().Get("transport")),
			limit,
		)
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

func portraitProfileFromCharacter(c *characterlib.Character) portraitgen.Profile {
	return portraitgen.Profile{
		Name:        c.Name,
		Gender:      clipPortraitField(c.Gender, 80),
		Age:         clipPortraitField(c.Age, 80),
		Appearance:  clipPortraitField(c.Appearance, 700),
		Figure:      clipPortraitField(c.Figure, 400),
		Personality: clipPortraitField(c.Personality, 500),
		Tags:        c.Tags,
	}
}

// portraitProfileFromMarkdown extracts only visual/personality anchors from a
// book character card. Plot background and long notes are deliberately omitted.
func portraitProfileFromMarkdown(text, fallbackName string) portraitgen.Profile {
	name := fallbackName
	current := ""
	sections := map[string][]string{}
	for _, raw := range strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n") {
		line := strings.TrimSpace(raw)
		if line == "" {
			continue
		}
		if strings.HasPrefix(line, "# ") && !strings.HasPrefix(line, "## ") {
			if name == fallbackName {
				if value := strings.TrimSpace(strings.TrimPrefix(line, "# ")); value != "" {
					name = value
				}
			}
			continue
		}
		if strings.HasPrefix(line, "## ") {
			current = strings.TrimSpace(strings.TrimPrefix(line, "## "))
			continue
		}
		if current == "" {
			continue
		}
		line = strings.TrimSpace(strings.TrimPrefix(line, "- "))
		line = strings.TrimSpace(strings.TrimPrefix(line, "* "))
		line = strings.TrimSpace(strings.TrimPrefix(line, "+ "))
		if line != "" {
			sections[current] = append(sections[current], line)
		}
	}
	find := func(names ...string) string {
		for title, lines := range sections {
			for _, name := range names {
				if strings.Contains(title, name) {
					return strings.Join(lines, "；")
				}
			}
		}
		return ""
	}
	findLine := func(names ...string) string {
		for _, lines := range sections {
			for _, line := range lines {
				for _, name := range names {
					for _, sep := range []string{"：", ":"} {
						prefix := name + sep
						if strings.HasPrefix(line, prefix) {
							return strings.TrimSpace(strings.TrimPrefix(line, prefix))
						}
					}
				}
			}
		}
		return ""
	}
	tagText := find("标签", "特征")
	var tags []string
	for _, tag := range strings.FieldsFunc(tagText, func(r rune) bool {
		return r == ',' || r == '，' || r == '、' || r == ';' || r == '；' || r == '\n'
	}) {
		if tag = strings.TrimSpace(tag); tag != "" {
			tags = append(tags, tag)
		}
	}
	return portraitgen.Profile{
		Name:        name,
		Gender:      clipPortraitField(firstNonEmpty(findLine("性别"), find("性别")), 80),
		Age:         clipPortraitField(firstNonEmpty(findLine("年龄"), find("年龄")), 80),
		Appearance:  clipPortraitField(find("外貌", "外形", "长相", "容貌"), 700),
		Figure:      clipPortraitField(firstNonEmpty(findLine("身材", "体型"), find("身材", "体型")), 400),
		Personality: clipPortraitField(find("性格", "气质"), 500),
		Tags:        tags,
	}
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return value
		}
	}
	return ""
}

func buildBookRelationshipGraph(
	dir string,
	centerPath string,
	characterFile func(string, string) (string, string, error),
) ([]bookRelationshipNode, []bookRelationshipEdge, error) {
	centerPath = filepath.ToSlash(strings.TrimSpace(centerPath))
	if centerPath == "" {
		return nil, nil, fmt.Errorf("path 为必填")
	}
	rawCards := wenxues.ExportListBookCharacters(dir)
	cards := make([]*bookRelationshipCard, 0, len(rawCards))
	byPath := make(map[string]*bookRelationshipCard, len(rawCards))
	for _, item := range rawCards {
		path, _ := item["path"].(string)
		name, _ := item["name"].(string)
		excerpt, _ := item["excerpt"].(string)
		path = filepath.ToSlash(strings.TrimSpace(path))
		if path == "" || strings.TrimSpace(name) == "" {
			continue
		}
		abs, stem, err := characterFile(dir, path)
		if err != nil {
			continue
		}
		info, err := os.Stat(abs)
		if err != nil || info.Size() > 512<<10 {
			continue
		}
		raw, err := os.ReadFile(abs)
		if err != nil {
			continue
		}
		card := &bookRelationshipCard{
			Path:          path,
			Name:          strings.TrimSpace(name),
			Excerpt:       clipGraphText(excerpt, 150),
			Aliases:       relationshipAliases(name, stem),
			RelationLines: relationshipSectionLines(string(raw)),
			Mentions:      map[string]string{},
		}
		cards = append(cards, card)
		byPath[path] = card
	}
	center := byPath[centerPath]
	if center == nil {
		return nil, nil, fmt.Errorf("角色卡不存在: %s", centerPath)
	}
	for _, card := range cards {
		for _, target := range cards {
			if card.Path == target.Path {
				continue
			}
			for _, line := range card.RelationLines {
				if relationLineMentions(line, target.Aliases) {
					card.Mentions[target.Path] = clipGraphText(relationLineDetail(line), 180)
					break
				}
			}
		}
	}

	included := map[string]bool{center.Path: true}
	for _, card := range cards {
		if card.Path == center.Path {
			continue
		}
		if center.Mentions[card.Path] != "" || card.Mentions[center.Path] != "" {
			included[card.Path] = true
		}
	}

	ordered := []*bookRelationshipCard{center}
	related := make([]*bookRelationshipCard, 0, len(included)-1)
	for _, card := range cards {
		if card.Path != center.Path && included[card.Path] {
			related = append(related, card)
		}
	}
	sort.SliceStable(related, func(i, j int) bool {
		return related[i].Name < related[j].Name
	})
	ordered = append(ordered, related...)

	edges := []bookRelationshipEdge{}
	degree := map[string]int{}
	for i := 0; i < len(ordered); i++ {
		for j := i + 1; j < len(ordered); j++ {
			source, target := ordered[i], ordered[j]
			label := source.Mentions[target.Path]
			if label == "" {
				label = target.Mentions[source.Path]
			}
			if label == "" {
				continue
			}
			edges = append(edges, bookRelationshipEdge{Source: source.Path, Target: target.Path, Label: label})
			degree[source.Path]++
			degree[target.Path]++
		}
	}

	nodes := make([]bookRelationshipNode, 0, len(ordered))
	for _, card := range ordered {
		relation := ""
		if card.Path != center.Path {
			relation = center.Mentions[card.Path]
			if relation == "" {
				relation = card.Mentions[center.Path]
			}
		}
		nodes = append(nodes, bookRelationshipNode{
			Path:     card.Path,
			Name:     card.Name,
			Relation: relation,
			Excerpt:  card.Excerpt,
			Center:   card.Path == center.Path,
			Degree:   degree[card.Path],
		})
	}
	return nodes, edges, nil
}

func relationshipSectionLines(text string) []string {
	current := false
	var out []string
	for _, raw := range strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n") {
		line := strings.TrimSpace(raw)
		if line == "" {
			continue
		}
		if strings.HasPrefix(line, "#") {
			title := strings.TrimSpace(strings.TrimLeft(line, "#"))
			current = strings.Contains(title, "关系")
			continue
		}
		if current {
			out = append(out, cleanMarkdownBullet(line))
		}
	}
	return out
}

func cleanMarkdownBullet(line string) string {
	line = strings.TrimSpace(line)
	for _, prefix := range []string{"- ", "* ", "+ "} {
		if strings.HasPrefix(line, prefix) {
			return strings.TrimSpace(strings.TrimPrefix(line, prefix))
		}
	}
	dot := strings.Index(line, ". ")
	if dot > 0 {
		if _, err := strconv.Atoi(line[:dot]); err == nil {
			return strings.TrimSpace(line[dot+2:])
		}
	}
	return line
}

func relationshipAliases(name, stem string) []string {
	candidates := []string{
		name,
		stem,
		strings.TrimSpace(strings.SplitN(name, "（", 2)[0]),
		strings.TrimSpace(strings.SplitN(name, "(", 2)[0]),
		strings.TrimSpace(strings.SplitN(stem, "（", 2)[0]),
		strings.TrimSpace(strings.SplitN(stem, "(", 2)[0]),
	}
	out := make([]string, 0, len(candidates))
	seen := map[string]bool{}
	for _, value := range candidates {
		value = normalizeRelationshipText(value)
		if value == "" || seen[value] {
			continue
		}
		seen[value] = true
		out = append(out, value)
	}
	return out
}

func normalizeRelationshipText(value string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(strings.TrimSpace(value)) {
		if unicode.IsLetter(r) || unicode.IsNumber(r) {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func relationLineMentions(line string, aliases []string) bool {
	normalizedLine := normalizeRelationshipText(line)
	prefix := line
	if idx := strings.IndexAny(prefix, "：:"); idx >= 0 {
		prefix = prefix[:idx]
	}
	normalizedPrefix := normalizeRelationshipText(prefix)
	prefixTokens := map[string]bool{}
	for _, token := range strings.FieldsFunc(prefix, func(r rune) bool {
		return r == '/' || r == '、' || r == ',' || r == '，' || r == ';' || r == '；' || r == '&' || r == '＆'
	}) {
		if token = normalizeRelationshipText(token); token != "" {
			prefixTokens[token] = true
		}
	}
	for _, alias := range aliases {
		if alias == "" {
			continue
		}
		if normalizedPrefix == alias || prefixTokens[alias] {
			return true
		}
		if len([]rune(alias)) >= 2 && (strings.Contains(normalizedPrefix, alias) || strings.Contains(normalizedLine, alias)) {
			return true
		}
	}
	return false
}

func relationLineDetail(line string) string {
	line = cleanMarkdownBullet(line)
	for _, sep := range []string{"：", ":"} {
		if idx := strings.Index(line, sep); idx >= 0 {
			if detail := strings.TrimSpace(line[idx+len(sep):]); detail != "" {
				return detail
			}
		}
	}
	return line
}

func clipGraphText(value string, maxRunes int) string {
	runes := []rune(strings.TrimSpace(value))
	if len(runes) <= maxRunes {
		return string(runes)
	}
	return string(runes[:maxRunes]) + "…"
}

func mergePortraitProfile(primary, fallback portraitgen.Profile) portraitgen.Profile {
	if strings.TrimSpace(primary.Name) == "" {
		primary.Name = fallback.Name
	}
	if strings.TrimSpace(primary.Gender) == "" {
		primary.Gender = fallback.Gender
	}
	if strings.TrimSpace(primary.Age) == "" {
		primary.Age = fallback.Age
	}
	if strings.TrimSpace(primary.Appearance) == "" {
		primary.Appearance = fallback.Appearance
	}
	if strings.TrimSpace(primary.Figure) == "" {
		primary.Figure = fallback.Figure
	}
	if strings.TrimSpace(primary.Personality) == "" {
		primary.Personality = fallback.Personality
	}
	seen := map[string]bool{}
	tags := make([]string, 0, len(primary.Tags)+len(fallback.Tags))
	for _, tag := range append(append([]string{}, primary.Tags...), fallback.Tags...) {
		tag = strings.TrimSpace(tag)
		if tag == "" || seen[tag] {
			continue
		}
		seen[tag] = true
		tags = append(tags, tag)
	}
	primary.Tags = tags
	return primary
}

func clipPortraitField(value string, maxRunes int) string {
	runes := []rune(strings.TrimSpace(value))
	if len(runes) <= maxRunes {
		return string(runes)
	}
	return string(runes[:maxRunes]) + "…"
}

func latestBookPortrait(dir, stem string) (string, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return "", fmt.Errorf("尚无剧照")
	}
	prefix := sanitizeFileStem(stem) + "-"
	var latest string
	var latestTime time.Time
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasPrefix(entry.Name(), prefix) || !isPortraitExt(filepath.Ext(entry.Name())) {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			continue
		}
		if latest == "" || info.ModTime().After(latestTime) {
			latest = filepath.Join(dir, entry.Name())
			latestTime = info.ModTime()
		}
	}
	if latest == "" {
		return "", fmt.Errorf("尚无剧照")
	}
	return latest, nil
}

func isPortraitExt(ext string) bool {
	switch strings.ToLower(ext) {
	case ".png", ".jpg", ".jpeg", ".webp", ".gif":
		return true
	default:
		return false
	}
}

func decodeImageDataURL(value string) ([]byte, string, error) {
	value = strings.TrimSpace(value)
	if !strings.HasPrefix(value, "data:image/") {
		return nil, "", fmt.Errorf("剧照必须是 image data URL")
	}
	comma := strings.Index(value, ",")
	if comma < 0 {
		return nil, "", fmt.Errorf("剧照 data URL 缺少图片负载")
	}
	header := value[:comma]
	mime := strings.TrimPrefix(strings.SplitN(strings.TrimPrefix(header, "data:"), ";", 2)[0], "image/")
	ext := map[string]string{"png": ".png", "jpeg": ".jpg", "jpg": ".jpg", "webp": ".webp", "gif": ".gif"}[strings.ToLower(mime)]
	if ext == "" {
		return nil, "", fmt.Errorf("不支持的剧照格式: %s", mime)
	}
	raw, err := base64.StdEncoding.DecodeString(value[comma+1:])
	if err != nil {
		return nil, "", fmt.Errorf("剧照 base64 解码失败: %w", err)
	}
	if len(raw) == 0 {
		return nil, "", fmt.Errorf("剧照图片为空")
	}
	if len(raw) > 24<<20 {
		return nil, "", fmt.Errorf("剧照超过 24MB 上限")
	}
	if detected := http.DetectContentType(raw); !strings.HasPrefix(detected, "image/") {
		return nil, "", fmt.Errorf("剧照负载不是有效图片")
	}
	return raw, ext, nil
}

func bytesToImageDataURL(raw []byte) string {
	mime := http.DetectContentType(raw)
	if !strings.HasPrefix(mime, "image/") {
		mime = "image/png"
	}
	return "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(raw)
}

func relPathSlash(root, target string) string {
	rel, err := filepath.Rel(root, target)
	if err != nil {
		return filepath.ToSlash(target)
	}
	return filepath.ToSlash(rel)
}

func sanitizeFileStem(name string) string {
	name = strings.TrimSpace(name)
	var b strings.Builder
	for _, r := range name {
		if strings.ContainsRune(`\/:*?"<>|`, r) || r < 32 {
			b.WriteRune('_')
			continue
		}
		b.WriteRune(r)
	}
	name = strings.Trim(strings.TrimSpace(b.String()), ".")
	if name == "" {
		return "角色"
	}
	return name
}
