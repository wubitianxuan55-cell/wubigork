package sidebarhost

import (
	"context"
	"net/http"
	"net/url"
	"strings"
)

// ExternalOpener 执行文件定位与浏览器打开。app 层负责把路径限制在已知工作区，
// 这里只做 wire 形状与 URL 协议校验。
type ExternalOpener func(action, target string) error

func (h *Host) openExternal(_ context.Context, p payload) (any, error) {
	action, err := requireString(p, "action")
	if err != nil {
		return nil, err
	}
	if h.opts.External == nil {
		return nil, newError("unavailable", "external open is unavailable", 503)
	}
	switch action {
	case "reveal":
		target, err := requireString(p, "path")
		if err != nil {
			return nil, err
		}
		if containsControl(target) {
			return nil, badRequest("path contains a control character")
		}
		target, err = requireAbsolute(target)
		if err != nil {
			return nil, err
		}
		if !h.withinRegisteredRoots(target) {
			return nil, newError("forbidden", "external reveal target is outside registered workspaces", http.StatusForbidden)
		}
		if err := h.opts.External(action, target); err != nil {
			return nil, newError("open-external", err.Error(), 502)
		}
	case "url":
		target, err := requireString(p, "url")
		if err != nil {
			return nil, err
		}
		if containsControl(target) {
			return nil, badRequest("url contains a control character")
		}
		parsed, err := url.Parse(target)
		if err != nil || parsed.Scheme == "" || !strings.Contains(target, "://") {
			return nil, badRequest("url must be a custom-scheme URL")
		}
		if parsed.Scheme == "http" || parsed.Scheme == "https" {
			return nil, badRequest("only custom-scheme urls can be opened externally")
		}
		if err := h.opts.External(action, target); err != nil {
			return nil, newError("open-external", err.Error(), 502)
		}
	default:
		return nil, badRequest("action must be reveal or url")
	}
	return map[string]any{"started": true}, nil
}

func containsControl(value string) bool {
	return strings.IndexFunc(value, func(r rune) bool {
		return r < 0x20 || (r >= 0x7f && r <= 0x9f)
	}) >= 0
}
