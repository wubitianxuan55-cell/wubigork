// Package sidebarhost 实现 dsh-better-sidebar 官方插件「宿主半」的线契约。
//
// 右栏插件的前端半是官方 npm 产物（原样运行），它通过 /sidebar/* 路由与
// /sidebar/ws/* 套接字驱动宿主。本包按上游 src/index.ts（buildApi 与各路由）、
// src/wire.ts、src/git.ts、src/fs-*.ts、src/text-encoding.ts 逐方法实现线格式；
// 上游升版时前端产物整体换新，这里的对账面由 contract_test.go 对着
// vendor.meta.json 的 contract 清单守住（每个方法必须已实现，或登记为
// 降级/缓期并写明原因）。
//
// 与上游的两处既定差异（均有实证，见 docs）：
//   - 路由挂在 Wails 资产服务上（同源，http://wails.localhost），响应整段缓冲，
//     所以大文件下载有内存上限，ETag 再验证永不触发（Wails 剥掉 If-None-Match）；
//   - 浏览器信任闸按 Fetch Metadata 判（见 fence.go）——gaea 页面内可以嵌远程
//     页面（BrowserPane 的沙箱 iframe），它们能向本路由发请求。
package sidebarhost

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
)

// Error 是 sidebar 线协议的一次失败：Code/Message 进响应体，Status 是配套的
// HTTP 状态。码表对齐上游 src/wire.ts 的 SidebarErrorCode。
type Error struct {
	Code    string
	Message string
	Status  int
}

func (e *Error) Error() string { return e.Code + ": " + e.Message }

func newError(code, message string, status int) *Error {
	return &Error{Code: code, Message: message, Status: status}
}

func badRequest(format string, args ...any) *Error {
	return newError("bad-request", fmt.Sprintf(format, args...), http.StatusBadRequest)
}

func fsError(format string, args ...any) *Error {
	return newError("fs-error", fmt.Sprintf(format, args...), http.StatusBadRequest)
}

// GitError 对应上游 GitCommandError：Message 是 git 自己的 stderr（或调用方的
// 说明），Code 区分 not-repo / graph-stale / graph-limit / bad-request，其余
// git-error。注入的 GitRunner 失败时可以返回它带出 code；普通 error 一律按
// git-error 处理。
type GitError struct {
	Code    string
	Message string
}

func (e *GitError) Error() string { return e.Message }

// gitFail 是带 code 的 git 失败；message 是成品文案（不做格式化）。
func gitFail(code, message string) *GitError {
	return &GitError{Code: code, Message: message}
}

// asGitError 把 runner 的失败归一成 *GitError；已经是它的原样返回。
func asGitError(err error) *GitError {
	var ge *GitError
	if errors.As(err, &ge) {
		return ge
	}
	return &GitError{Code: "git-error", Message: strings.TrimSpace(err.Error())}
}

// payload 是一次 JSON 请求体解出的对象（数字保留 json.Number）。
type payload map[string]any

// requireString 对应上游 wire.ts 的同名函数：取一个非空字符串，否则 bad-request。
func requireString(p payload, key string) (string, error) {
	if value, _ := p[key].(string); value != "" {
		return value, nil
	}
	return "", badRequest("missing or invalid %q", key)
}

// text 取一个可选字符串：不是字符串或为空一律回 ""。
func (p payload) text(key string) string {
	value, _ := p[key].(string)
	return value
}

// number 取一个有限数值（JSON 数字或等值的整数形态），不是数字回 false。
func (p payload) number(key string) (float64, bool) {
	switch value := p[key].(type) {
	case json.Number:
		f, err := value.Float64()
		return f, err == nil
	case float64:
		return value, true
	case int64:
		return float64(value), true
	}
	return 0, false
}

// readJSONBody 读并解析 JSON 请求体（有界；空体回空对象；坏体回 bad-request）。
func readJSONBody(r *http.Request, limit int64) (payload, error) {
	body, err := io.ReadAll(io.LimitReader(r.Body, limit+1))
	if err != nil {
		return nil, badRequest("cannot read the request body: %v", err)
	}
	if int64(len(body)) > limit {
		return nil, newError("too-large", "request body too large", http.StatusRequestEntityTooLarge)
	}
	if len(bytes.TrimSpace(body)) == 0 {
		return payload{}, nil
	}
	dec := json.NewDecoder(bytes.NewReader(body))
	dec.UseNumber()
	var raw any
	if err := dec.Decode(&raw); err != nil {
		return nil, badRequest("request body is not valid JSON")
	}
	// 非对象 JSON（数组、数字…）按上游语义读：字段一律取不到，由各方法报缺参。
	object, _ := raw.(map[string]any)
	if object == nil {
		object = map[string]any{}
	}
	return object, nil
}

type wireError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

type okEnvelope struct {
	OK    bool `json:"ok"`
	Value any  `json:"value"`
}

type errEnvelope struct {
	OK    bool      `json:"ok"`
	Error wireError `json:"error"`
}

// writeJSON 写一段 JSON 响应。
func writeJSON(w http.ResponseWriter, status int, body any) {
	data, err := json.Marshal(body)
	if err != nil {
		status = http.StatusInternalServerError
		data, _ = json.Marshal(errEnvelope{Error: wireError{Code: "internal", Message: err.Error()}})
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_, _ = w.Write(data)
}

func writeOk(w http.ResponseWriter, value any) {
	writeJSON(w, http.StatusOK, okEnvelope{OK: true, Value: value})
}

// writeError 对应上游 wire.ts 的 writeError：SidebarError 带自己的状态；
// git 失败是用户的状态/输入问题（not-repo 回 409 独立码，其余 400 git-error）；
// 其它一律 internal 500。
func writeError(w http.ResponseWriter, err error) {
	var we *Error
	if errors.As(err, &we) {
		writeJSON(w, we.Status, errEnvelope{Error: wireError{Code: we.Code, Message: we.Message}})
		return
	}
	var ge *GitError
	if errors.As(err, &ge) {
		status, code := http.StatusBadRequest, "git-error"
		if ge.Code == "not-repo" {
			status, code = http.StatusConflict, "not-repo"
		}
		writeJSON(w, status, errEnvelope{Error: wireError{Code: code, Message: ge.Message}})
		return
	}
	writeJSON(w, http.StatusInternalServerError, errEnvelope{Error: wireError{Code: "internal", Message: err.Error()}})
}

// methodFunc 是一条 JSON API 方法的实现：收请求体，回成功值或失败。
type methodFunc func(ctx context.Context, p payload) (any, error)

// messageOf 是未知错误的文案。
func messageOf(err error) string {
	if err == nil {
		return ""
	}
	return err.Error()
}
