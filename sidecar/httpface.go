// httpface.go — 造价库面板的本地 HTTP 面（M2.5，`-http <addr>` 模式）。
//
// 独立常驻进程（与每会话 stdio 旁车分开），只绑本机回环地址；浏览只读，
// 编辑端点直接执行（面板 UI 负责用户确认——用户在界面上点的就是确认）。
// 写动作同样落证据卡（actor=panel）。鉴权：回环面无 token——本机单用户口径；
// 面板流量经 DSH 宿主路由代理时已带应用会话凭证。
package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"gaea-sidecar/internal/costlib"
	"gaea-sidecar/internal/costtools"
	"gaea-sidecar/internal/db"
	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/workcost"
	"gaea-sidecar/internal/xlog"
)

func runHTTP(addr, workRoot string) error {
	path, err := resolveDBPath("")
	if err != nil {
		return err
	}
	if _, err := os.Stat(path); err != nil {
		return fmt.Errorf("造价库不存在: %s", path)
	}
	dbh, err := sql.Open("sqlite", path+"?_busy_timeout=5000&_foreign_keys=ON&_cache_size=-8000")
	if err != nil {
		return err
	}
	dbh.SetMaxOpenConns(4)
	dbh.SetMaxIdleConns(4)
	var version int
	if err := dbh.QueryRow("SELECT COALESCE(CAST(value AS INTEGER),0) FROM schema_meta WHERE key = 'user_version'").Scan(&version); err != nil {
		return fmt.Errorf("读取 schema 版本失败: %w", err)
	}
	if want := db.SchemaVersionCount(); version != want {
		return fmt.Errorf("schema 版本不齐: 库=%d 旁车=%d", version, want)
	}
	store := workcost.Open(dbh)
	if !store.Available() {
		return fmt.Errorf("工料机造价库不可用")
	}
	rec := evidence.NewRecorder(workRoot, "panel")
	lib := costlib.NewLibraryTool(store, workRoot)
	_ = lib
	httpLog := xlog.New(logsDirFor(path), "http")
	queryLog := xlog.New(logsDirFor(path), "")

	writeJSON := func(w http.ResponseWriter, v any) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_ = json.NewEncoder(w).Encode(v)
	}
	fail := func(w http.ResponseWriter, code int, e error) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(code)
		_ = json.NewEncoder(w).Encode(map[string]any{"ok": false, "error": e.Error()})
	}

	// ── 浏览（只读） ────────────────────────────────────────────────
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/projects", func(w http.ResponseWriter, r *http.Request) {
		projects, err := store.BillProjects()
		if err != nil {
			fail(w, 500, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "projects": projects})
	})
	mux.HandleFunc("GET /api/project", func(w http.ResponseWriter, r *http.Request) {
		id, _ := strconv.ParseInt(r.URL.Query().Get("id"), 10, 64)
		proj := panelFindProject(store, id)
		if proj == nil {
			fail(w, 404, fmt.Errorf("项目 #%d 不存在", id))
			return
		}
		items, _ := store.BillItems(id)
		writeJSON(w, map[string]any{"ok": true, "project": proj, "items": items})
	})
	mux.HandleFunc("GET /api/summary", func(w http.ResponseWriter, r *http.Request) {
		id, _ := strconv.ParseInt(r.URL.Query().Get("id"), 10, 64)
		out, err := costtools.SummarizeProject(store, id)
		if err != nil {
			fail(w, 400, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "text": out})
	})
	mux.HandleFunc("GET /api/quotas", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		list, err := store.ListQuotas(q.Get("specialty"), q.Get("keyword"))
		if err != nil {
			fail(w, 500, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "quotas": panelPage(list, q.Get("offset"))})
	})
	mux.HandleFunc("GET /api/quota", func(w http.ResponseWriter, r *http.Request) {
		code := strings.TrimSpace(r.URL.Query().Get("code"))
		q, err := store.GetQuota(code)
		if err != nil {
			fail(w, 404, err)
			return
		}
		compose, _, composeErr := store.ComposeQuota(code, nil)
		if composeErr != nil {
			compose = nil
		}
		writeJSON(w, map[string]any{"ok": true, "quota": q, "compose": compose})
	})
	mux.HandleFunc("GET /api/quota/usage", func(w http.ResponseWriter, r *http.Request) {
		usage, err := store.QuotaUsage(strings.TrimSpace(r.URL.Query().Get("code")))
		if err != nil {
			fail(w, 400, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "usage": usage})
	})
	mux.HandleFunc("GET /api/resources", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		list, err := store.ListResources(q.Get("kind"), q.Get("keyword"))
		if err != nil {
			fail(w, 500, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "resources": panelPage(list, q.Get("offset"))})
	})
	mux.HandleFunc("GET /api/resource", func(w http.ResponseWriter, r *http.Request) {
		id, _ := strconv.ParseInt(r.URL.Query().Get("id"), 10, 64)
		res, err := store.GetResource(id)
		if err != nil {
			fail(w, 404, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "resource": res})
	})
	mux.HandleFunc("GET /api/resource/prices", func(w http.ResponseWriter, r *http.Request) {
		id, _ := strconv.ParseInt(r.URL.Query().Get("id"), 10, 64)
		prices, err := store.ResourcePrices(id)
		if err != nil {
			fail(w, 400, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "prices": prices})
	})
	mux.HandleFunc("GET /api/resource/usage", func(w http.ResponseWriter, r *http.Request) {
		usage, err := store.ResourceUsage(strings.TrimSpace(r.URL.Query().Get("code")))
		if err != nil {
			fail(w, 400, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "usage": usage})
	})
	mux.HandleFunc("GET /api/dicts", func(w http.ResponseWriter, r *http.Request) {
		out := map[string]any{}
		for _, kind := range []string{"specialty", "region", "category"} {
			if list, err := store.DictList(kind); err == nil {
				out[kind] = list
			}
		}
		writeJSON(w, map[string]any{"ok": true, "dicts": out})
	})
	// 运维日志查询（面板「日志」页签）：GET /api/logs?tool=&transport=&limit=
	mux.HandleFunc("GET /api/logs", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		entries, err := queryLog.Query(q.Get("tool"), q.Get("transport"), atoiDefault(q.Get("limit"), 100))
		if err != nil {
			fail(w, 500, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "entries": entries})
	})

	// ── 编辑（面板即确认） ──────────────────────────────────────────
	post := func(w http.ResponseWriter, r *http.Request, dst any) bool {
		if err := json.NewDecoder(r.Body).Decode(dst); err != nil {
			fail(w, 400, err)
			return false
		}
		return true
	}
	mux.HandleFunc("POST /api/rates/save", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			ProjectID                int64   `json:"project_id"`
			ManagementRate           float64 `json:"management_rate"`
			RegulatoryRate           float64 `json:"regulatory_rate"`
			ProfitRate               float64 `json:"profit_rate"`
			TaxRate                  float64 `json:"tax_rate"`
			ProfitIncludesRegulatory bool    `json:"profit_includes_regulatory"`
			ControlPrice             float64 `json:"control_price"`
		}
		if !post(w, r, &in) {
			return
		}
		before := panelFindProject(store, in.ProjectID)
		err := store.UpdateBillProjectRates(in.ProjectID, workcost.RateSet{
			ManagementRate: in.ManagementRate, RegulatoryRate: in.RegulatoryRate,
			ProfitRate: in.ProfitRate, TaxRate: in.TaxRate,
		}, in.ProfitIncludesRegulatory, in.ControlPrice)
		if err != nil {
			fail(w, 400, err)
			return
		}
		after := panelFindProject(store, in.ProjectID)
		_, _ = rec.RecordWrite("panel", "update_rates", fmt.Sprintf("project:#%d", in.ProjectID), before, after, "")
		writeJSON(w, map[string]any{"ok": true})
	})
	mux.HandleFunc("POST /api/bill/save", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Item workcost.BillItem `json:"item"`
		}
		if !post(w, r, &in) {
			return
		}
		before := panelBillByID(store, in.Item.ProjectID, in.Item.ID)
		saved, err := store.SaveBillItem(in.Item)
		if err != nil {
			fail(w, 400, err)
			return
		}
		_, _ = rec.RecordWrite("panel", "save_bill", fmt.Sprintf("project:#%d[%s]", in.Item.ProjectID, in.Item.Code), before, saved, "")
		writeJSON(w, map[string]any{"ok": true, "item": saved})
	})
	mux.HandleFunc("POST /api/bill/delete", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			ProjectID int64 `json:"project_id"`
			ID        int64 `json:"id"`
		}
		if !post(w, r, &in) {
			return
		}
		before := panelBillByID(store, in.ProjectID, in.ID)
		if err := store.DeleteBillItem(in.ID); err != nil {
			fail(w, 400, err)
			return
		}
		_, _ = rec.RecordWrite("panel", "delete_bill", fmt.Sprintf("bill:#%d", in.ID), before, nil, "")
		writeJSON(w, map[string]any{"ok": true})
	})
	mux.HandleFunc("POST /api/quota/save", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Quota workcost.Quota `json:"quota"`
		}
		if !post(w, r, &in) {
			return
		}
		code := strings.TrimSpace(in.Quota.Code)
		before, _ := store.GetQuota(code)
		saved, _, err := store.SaveQuotaWithRevision(in.Quota, nil, "面板编辑")
		if err != nil {
			fail(w, 400, err)
			return
		}
		cur, _ := store.GetQuota(code)
		_, _ = rec.RecordWrite("panel", "save_quota", "quota:"+code, before, cur, "")
		writeJSON(w, map[string]any{"ok": true, "quota": saved})
	})
	mux.HandleFunc("POST /api/quota/delete", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Code  string `json:"code"`
			Force bool   `json:"force"`
		}
		if !post(w, r, &in) {
			return
		}
		before, _ := store.GetQuota(strings.TrimSpace(in.Code))
		if err := store.DeleteQuota(strings.TrimSpace(in.Code)); err != nil {
			fail(w, 400, err)
			return
		}
		_, _ = rec.RecordWrite("panel", "delete_quota", "quota:"+in.Code, before, nil, "")
		writeJSON(w, map[string]any{"ok": true})
	})
	mux.HandleFunc("POST /api/resource/save", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Resource workcost.Resource `json:"resource"`
		}
		if !post(w, r, &in) {
			return
		}
		before, _ := store.GetResource(in.Resource.ID)
		saved, err := store.SaveResource(in.Resource)
		if err != nil {
			fail(w, 400, err)
			return
		}
		_, _ = rec.RecordWrite("panel", "save_resource", "resource:"+saved.Code, before, saved, "")
		writeJSON(w, map[string]any{"ok": true, "resource": saved})
	})
	mux.HandleFunc("POST /api/resource/delete", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			ID    int64 `json:"id"`
			Force bool  `json:"force"`
		}
		if !post(w, r, &in) {
			return
		}
		before, _ := store.GetResource(in.ID)
		if err := store.DeleteResource(in.ID, in.Force); err != nil {
			fail(w, 400, err)
			return
		}
		_, _ = rec.RecordWrite("panel", "delete_resource", fmt.Sprintf("resource:#%d", in.ID), before, nil, "")
		writeJSON(w, map[string]any{"ok": true})
	})
	mux.HandleFunc("POST /api/resource/price", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			ResourceID int64   `json:"resource_id"`
			Price      float64 `json:"price"`
			Period     string  `json:"period"`
			Region     string  `json:"region"`
			Note       string  `json:"note"`
		}
		if !post(w, r, &in) {
			return
		}
		before, _ := store.GetResource(in.ResourceID)
		saved, err := store.UpdateResourcePrice(in.ResourceID, in.Price, in.Period, in.Region, "到场价", "面板调价", in.Note)
		if err != nil {
			fail(w, 400, err)
			return
		}
		_, _ = rec.RecordWrite("panel", "set_price", "resource:"+saved.Code, before, saved, "")
		writeJSON(w, map[string]any{"ok": true, "resource": saved})
	})

	ln, err := net.Listen("tcp", addr)
	if err != nil {
		return err
	}
	log.Printf("gaea-cost http face ready addr=%s db=%s schema=%d", addr, path, version)
	// 运维日志：每个请求落一条（方法+路径/耗时/状态码）；查询端点不落（避免自激）。
	logged := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/logs") {
			mux.ServeHTTP(w, r)
			return
		}
		start := time.Now()
		sw := &statusWriter{ResponseWriter: w, status: 200}
		mux.ServeHTTP(sw, r)
		httpLog.Log(xlog.Entry{Tool: r.Method + " " + r.URL.Path, DurationMS: time.Since(start).Milliseconds(), OK: sw.status < 400})
	})
	return http.Serve(ln, logged)
}

// statusWriter 记录响应状态码供日志用。
type statusWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusWriter) WriteHeader(code int) {
	w.status = code
	w.ResponseWriter.WriteHeader(code)
}

func panelFindProject(store *workcost.Store, id int64) *workcost.BillProject {
	projects, err := store.BillProjects()
	if err != nil {
		return nil
	}
	for i := range projects {
		if projects[i].ID == id {
			return &projects[i]
		}
	}
	return nil
}

func panelBillByID(store *workcost.Store, projectID, id int64) *workcost.BillItem {
	if projectID <= 0 || id <= 0 {
		return nil
	}
	items, err := store.BillItems(projectID)
	if err != nil {
		return nil
	}
	for i := range items {
		if items[i].ID == id {
			return &items[i]
		}
	}
	return nil
}

// panelPage 简单 offset 翻页（limit 固定 200，回执带 hasMore）。
func panelPage[T any](list []T, offsetStr string) map[string]any {
	off := 0
	if v, err := strconv.Atoi(offsetStr); err == nil && v > 0 {
		off = v
	}
	const limit = 200
	if off > len(list) {
		off = len(list)
	}
	end := off + limit
	hasMore := false
	if end < len(list) {
		hasMore = true
	} else {
		end = len(list)
	}
	return map[string]any{"items": list[off:end], "total": len(list), "offset": off, "hasMore": hasMore}
}

func atoiDefault(s string, def int) int {
	if v, err := strconv.Atoi(strings.TrimSpace(s)); err == nil {
		return v
	}
	return def
}
