// httpface.go — 方案库面板 HTTP 面（M3.5，仿造价域 httpface）：常驻守护
// （gaea-proposal-sidecar.exe -http 127.0.0.1:30967），回环监听；宿主代理
// （plugins/gaea-proposal/lib/index.js）剥 /gaea 前缀转发 /api/*，浏览器面板
// 同源 fetch。鉴权由宿主路由承担（应用会话凭证），本面只对回环。
//
// 端点：浏览（方案清单/元数据/标题树/小节阅读/检索/托管图片/索引状态）+ 编辑
// （元数据更新/删除——面板即确认，落证据卡 actor=panel）+ 运维日志查询。
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"gaea-sidecar/internal/db"
	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/panelface"
	"gaea-sidecar/internal/proposal"
	"gaea-sidecar/internal/xlog"
)

func logsDirForProposal(dbPath string) string {
	return filepath.Clean(filepath.Join(filepath.Dir(dbPath), "..", "..", "logs", "gaea-proposal"))
}

func runHTTPProposal(addr, dbPath, workRoot string) error {
	if err := panelface.RequireLoopback(addr); err != nil {
		return err
	}
	// dbPath 由 main 解析好传入（-db 在面板模式下同样生效；2026-12-19 审计——
	// 此处此前自行按缺省口径重解析，显式 -db 被忽略）。
	path := dbPath
	if _, err := os.Stat(path); err != nil {
		return fmt.Errorf("方案库不存在: %s", path)
	}
	// SQLite 页缓存与连接池同 stdio 侧口径（2026-12-26 审计 A6：2026-12-25 内存
	// 批只调了 stdio 主链，-http 常驻进程漏了——同享「每进程省约 30MB」口径；
	// DSN 参数对池内每条连接生效）。
	dbh, err := sql.Open("sqlite", path+"?_busy_timeout=5000&_foreign_keys=ON&_cache_size=-2000")
	if err != nil {
		return err
	}
	const maxConns = 2
	dbh.SetMaxOpenConns(maxConns)
	dbh.SetMaxIdleConns(maxConns)
	var version int
	if err := dbh.QueryRow("SELECT COALESCE(CAST(value AS INTEGER),0) FROM schema_meta WHERE key = 'user_version'").Scan(&version); err != nil {
		return fmt.Errorf("读取 schema 版本失败: %w", err)
	}
	if want := db.SchemaVersionCount(); version != want {
		return fmt.Errorf("schema 版本不齐: 库=%d 旁车=%d", version, want)
	}
	store, err := proposal.OpenWithAssets(dbh, filepath.Dir(path))
	if err != nil {
		return fmt.Errorf("方案库不可用: %w", err)
	}
	rec := evidence.NewRecorder(workRoot, "panel")
	httpLog := xlog.New(logsDirForProposal(path), "http")

	writeJSON := func(w http.ResponseWriter, v any) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_ = json.NewEncoder(w).Encode(v)
	}
	fail := func(w http.ResponseWriter, code int, e error) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(code)
		_ = json.NewEncoder(w).Encode(map[string]any{"ok": false, "error": e.Error()})
	}
	assetErr := func(w http.ResponseWriter, code int, e error) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.WriteHeader(code)
		_, _ = w.Write([]byte(e.Error()))
	}

	mux := http.NewServeMux()

	// ── 浏览（只读） ────────────────────────────────────────────────
	mux.HandleFunc("GET /api/proposals", func(w http.ResponseWriter, r *http.Request) {
		list, err := store.List()
		if err != nil {
			fail(w, 500, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "proposals": list})
	})
	mux.HandleFunc("GET /api/proposal", func(w http.ResponseWriter, r *http.Request) {
		p, err := store.Resolve(strings.TrimSpace(r.URL.Query().Get("name")))
		if err != nil {
			fail(w, 500, err)
			return
		}
		if p == nil {
			fail(w, 404, fmt.Errorf("方案不存在"))
			return
		}
		writeJSON(w, map[string]any{"ok": true, "proposal": p})
	})
	mux.HandleFunc("GET /api/outline", func(w http.ResponseWriter, r *http.Request) {
		p, err := store.Resolve(strings.TrimSpace(r.URL.Query().Get("name")))
		if err != nil {
			fail(w, 500, err)
			return
		}
		if p == nil {
			fail(w, 404, fmt.Errorf("方案不存在"))
			return
		}
		secs, err := store.Outline(p.ID)
		if err != nil {
			fail(w, 500, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "proposal": p, "sections": secs})
	})
	mux.HandleFunc("GET /api/section", func(w http.ResponseWriter, r *http.Request) {
		id, _ := strconv.ParseInt(r.URL.Query().Get("id"), 10, 64)
		if id <= 0 {
			fail(w, 400, fmt.Errorf("id 为必填"))
			return
		}
		opt := proposal.ReadOpt{Query: strings.TrimSpace(r.URL.Query().Get("query"))}
		if v := strings.TrimSpace(r.URL.Query().Get("limit")); v != "" {
			if n, err := strconv.Atoi(v); err == nil {
				opt.Limit = n
			}
		}
		if strings.TrimSpace(r.URL.Query().Get("scope")) == "subtree" {
			opt.Scope = "subtree"
		}
		res, err := store.Read(id, opt)
		if err != nil {
			fail(w, 400, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "read": res})
	})
	mux.HandleFunc("GET /api/search", func(w http.ResponseWriter, r *http.Request) {
		in := proposal.SearchInput{
			Query:       r.URL.Query().Get("query"),
			ProjectType: strings.TrimSpace(r.URL.Query().Get("project_type")),
			Year:        strings.TrimSpace(r.URL.Query().Get("year")),
			Proposal:    strings.TrimSpace(r.URL.Query().Get("proposal")),
		}
		if v := strings.TrimSpace(r.URL.Query().Get("offset")); v != "" {
			if n, err := strconv.Atoi(v); err == nil {
				in.Offset = n
			}
		}
		if v := strings.TrimSpace(r.URL.Query().Get("level")); v != "" {
			if n, err := strconv.Atoi(v); err == nil {
				in.Level = n
			}
		}
		if v := strings.TrimSpace(r.URL.Query().Get("under")); v != "" {
			if n, err := strconv.ParseInt(v, 10, 64); err == nil {
				in.Under = n
			}
		}
		if v := strings.TrimSpace(r.URL.Query().Get("limit")); v != "" {
			if n, err := strconv.Atoi(v); err == nil {
				in.TopN = n
			}
		}
		in.Facets = strings.TrimSpace(r.URL.Query().Get("facets")) == "1"
		if strings.TrimSpace(r.URL.Query().Get("sort")) == proposal.SortDoc {
			in.Sort = proposal.SortDoc
		}
		if strings.TrimSpace(r.URL.Query().Get("scope")) == "title" {
			in.Scope = proposal.ScopeTitle
		}
		res, err := store.HybridSearch(context.Background(), in, nil) // 关键词路（语义缝未接）
		if err != nil {
			fail(w, 500, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "result": res})
	})
	// 托管图片：返回 data URL（面板 <img> 直接消费；sha256 内容寻址）。
	mux.HandleFunc("GET /api/asset", func(w http.ResponseWriter, r *http.Request) {
		ref := strings.TrimSpace(r.URL.Query().Get("ref"))
		dataURL, err := store.AssetDataURL(ref)
		if err != nil {
			assetErr(w, 404, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "dataUrl": dataURL})
	})
	mux.HandleFunc("GET /api/index-status", func(w http.ResponseWriter, r *http.Request) {
		st, err := store.IndexStatus()
		if err != nil {
			fail(w, 500, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "status": st})
	})
	mux.HandleFunc("GET /api/twins", func(w http.ResponseWriter, r *http.Request) {
		id, _ := strconv.ParseInt(r.URL.Query().Get("id"), 10, 64)
		if id <= 0 {
			fail(w, 400, fmt.Errorf("id 为必填"))
			return
		}
		twins, err := store.Twins(id)
		if err != nil {
			fail(w, 400, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "twins": twins})
	})

	// ── 编辑（面板即确认；落证据卡 actor=panel） ────────────────────
	mux.HandleFunc("POST /api/meta/update", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Name        string   `json:"name"`
			Title       string   `json:"title"`
			ProjectType string   `json:"project_type"`
			Year        string   `json:"year"`
			Summary     string   `json:"summary"`
			Workspace   string   `json:"workspace"`
			Clear       []string `json:"clear"` // 置空这些字段（各字段空串本义=不改）
		}
		if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
			fail(w, 400, err)
			return
		}
		// before 快照进证据卡
		before, _ := store.Resolve(in.Name)
		meta := proposal.UpdateInput{}
		if v := optStr(in.Title); v != nil {
			meta.Title = v
		}
		if v := optStr(in.ProjectType); v != nil {
			meta.ProjectType = v
		}
		if v := optStr(in.Year); v != nil {
			meta.Year = v
		}
		if v := optStr(in.Summary); v != nil {
			meta.Summary = v
		}
		if v := optStr(in.Workspace); v != nil {
			meta.Workspace = v
		}
		// 清空：面板把原本有值、现在被清空的字段显式列出来（标题不可清空）。
		for _, field := range in.Clear {
			empty := ""
			switch field {
			case "project_type":
				meta.ProjectType = &empty
			case "year":
				meta.Year = &empty
			case "summary":
				meta.Summary = &empty
			case "workspace":
				meta.Workspace = &empty
			}
		}
		after, err := store.UpdateMeta(in.Name, meta)
		if err != nil {
			fail(w, 400, err)
			return
		}
		_, _ = rec.RecordWrite("panel_meta_update", "update", "proposal:"+in.Name, before, after, "方案库面板改元数据")
		writeJSON(w, map[string]any{"ok": true, "proposal": after})
	})
	mux.HandleFunc("POST /api/proposal/delete", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Name string `json:"name"`
		}
		if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
			fail(w, 400, err)
			return
		}
		before, _ := store.Resolve(in.Name)
		if before == nil {
			fail(w, 404, fmt.Errorf("方案不存在"))
			return
		}
		if err := store.Delete(in.Name); err != nil {
			fail(w, 400, err)
			return
		}
		_, _ = rec.RecordWrite("panel_proposal_delete", "delete", "proposal:"+in.Name, before, nil, "方案库面板删除（不可恢复；面板即确认）")
		writeJSON(w, map[string]any{"ok": true})
	})

	// ── 运维日志 ────────────────────────────────────────────────────
	mux.HandleFunc("GET /api/logs", func(w http.ResponseWriter, r *http.Request) {
		limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
		if limit <= 0 || limit > 1000 {
			limit = 200
		}
		entries, qerr := httpLog.Query(
			strings.TrimSpace(r.URL.Query().Get("tool")),
			strings.TrimSpace(r.URL.Query().Get("transport")),
			limit,
		)
		if qerr != nil {
			fail(w, 500, qerr)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "entries": entries})
	})

	wrap := func(h http.HandlerFunc) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			// /api/logs 自记录跳过（2026-12-19 审计，造价侧同款口径）：查询端点
			// 每次刷新都把自己写进所查的日志，日志被查询噪音灌满（避免自激）。
			if strings.HasPrefix(r.URL.Path, "/api/logs") {
				h(w, r)
				return
			}
			start := time.Now()
			sw := &statusWriter{ResponseWriter: w, code: 200}
			h(sw, r)
			httpLog.Log(xlog.Entry{Tool: r.Method + " " + r.URL.Path, DurationMS: time.Since(start).Milliseconds(), OK: sw.code < 400})
		}
	}
	srv := &http.Server{Addr: addr, Handler: panelface.Guard(addr, wrap(mux.ServeHTTP)), ReadHeaderTimeout: 10 * time.Second}
	err = srv.ListenAndServe()
	if err == http.ErrServerClosed {
		err = nil
	}
	if err != nil {
		err = fmt.Errorf("http serve: %w", err)
	}
	_ = dbh.Close()
	return err
}

func optStr(s string) *string {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil
	}
	return &s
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
