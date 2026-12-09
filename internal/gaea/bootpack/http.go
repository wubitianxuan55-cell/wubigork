// http.go — /boot/* 路由面：激活包优先、逐槽回落内置的资产服务。
//
// 挂在 Wails 资产服务 Handler 链上（main.go → app.SidebarHandler → 本包）。
// 信任闸与 sidebarhost 共用同一条同源判定（Trusted）；媒体服务语义对齐
// sidebarhost 的 serveFile（no-cache、Accept-Ranges、体积上限、嗅探 Content-Type）。
package bootpack

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"strings"

	"github.com/gaea/gaea/internal/gaea/sidebarhost"
)

// maxServeBytes 与 sidebarhost 的 maxInlineBytes 同口径：资产服务响应面上限。
const maxServeBytes = 256 << 20

// canonicalToSlot 把规范文件名（槽名+扩展名）反查回槽位。
var canonicalToSlot = func() map[string]string {
	m := map[string]string{}
	for slot, spec := range slotSpecs {
		for _, ext := range spec.exts {
			m[slot+ext] = slot
		}
	}
	return m
}()

// Handler 是 /boot/* 的 HTTP 面。
type Handler struct {
	store *Store
	log   *slog.Logger
}

// NewHandler 建路由面。
func NewHandler(store *Store, log *slog.Logger) *Handler {
	if log == nil {
		log = slog.Default()
	}
	return &Handler{store: store, log: log}
}

type wireError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

type errEnvelope struct {
	Error wireError `json:"error"`
}

func writeErr(w http.ResponseWriter, code int, codeTxt, msg string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(errEnvelope{Error: wireError{Code: codeTxt, Message: msg}})
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(v)
}

// ServeHTTP 处理 /boot/ 前缀的全部请求；其余路径一律 404（外层 mux 已保证）。
func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if !strings.HasPrefix(r.URL.Path, "/boot/") {
		writeErr(w, http.StatusNotFound, "not-found", "not a boot route")
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		writeErr(w, http.StatusMethodNotAllowed, "method", "only GET/HEAD are served")
		return
	}
	if !sidebarhost.Trusted(r) {
		// Info 级：拒闸意味着开机动画会黑屏跳过（用户可见故障），必须可观测。
		h.log.Info("bootpack: refused untrusted request",
			"path", r.URL.Path, "host", r.Host,
			"sec-fetch-site", r.Header.Get("Sec-Fetch-Site"),
			"origin", r.Header.Get("Origin"), "referer", r.Header.Get("Referer"))
		writeErr(w, http.StatusForbidden, "forbidden", "forbidden")
		return
	}
	rest := strings.TrimPrefix(r.URL.Path, "/boot/")
	switch {
	case rest == "manifest.json":
		writeJSON(w, h.store.Manifest())
	case strings.HasPrefix(rest, "pack/"):
		id, file, ok := strings.Cut(strings.TrimPrefix(rest, "pack/"), "/")
		slot, known := canonicalToSlot[file]
		if !known {
			// 裸槽名（如 /boot/pack/<id>/poster）：实际扩展名交 OpenFile 解析，
			// 管理面缩略图/预览无需感知包内文件的具体扩展名。
			slot = strings.ToLower(file)
			_, known = slotSpecs[slot]
		}
		if !ok || !known || !h.validID(id) {
			writeErr(w, http.StatusNotFound, "not-found", "unknown pack file")
			return
		}
		h.serveSlot(w, r, id, slot)
	default:
		slot, known := canonicalToSlot[rest]
		if !known {
			slot = strings.ToLower(rest)
			_, known = slotSpecs[slot]
		}
		if !known {
			writeErr(w, http.StatusNotFound, "not-found", "unknown boot file")
			return
		}
		id := h.store.ActiveID()
		if !h.store.HasFile(id, slot) {
			id = BuiltinID
		}
		h.serveSlot(w, r, id, slot)
	}
}

func (h *Handler) validID(id string) bool {
	if id == BuiltinID {
		return true
	}
	return idRe.MatchString(id)
}

// serveSlot 打开并响应一个槽位文件；open 失败回 404（回落只在活跃包分支做）。
func (h *Handler) serveSlot(w http.ResponseWriter, r *http.Request, id, slot string) {
	seeker, size, modTime, closer, err := h.store.OpenFile(id, slot)
	if err != nil {
		h.log.Info("bootpack: open slot failed", "id", id, "slot", slot, "error", err)
		writeErr(w, http.StatusNotFound, "not-found", "file missing")
		return
	}
	defer closer()
	if size > maxServeBytes {
		writeErr(w, http.StatusRequestEntityTooLarge, "too-large", "file too large to serve through the shell")
		return
	}
	w.Header().Set("Content-Type", sniffContentType(seeker))
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Referrer-Policy", "no-referrer")
	http.ServeContent(w, r, slot, modTime, seeker)
}

// sniffContentType 读文件头 512 字节嗅探，读后回卷。
func sniffContentType(seeker io.ReadSeeker) string {
	head := make([]byte, 512)
	n, _ := io.ReadFull(seeker, head)
	_, _ = seeker.Seek(0, io.SeekStart)
	if n == 0 {
		return "application/octet-stream"
	}
	return http.DetectContentType(head[:n])
}
