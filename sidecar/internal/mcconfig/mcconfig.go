// Package mcconfig — 模型中心共享配置读取器（V5 自有，2026-12-14 能力消费接线批）。
//
// 读模型中心配置目录（缺省 $DSH_HOME/storages/gaea-modelcenter/；宿主拉起的旁车里 DSH_HOME 被
// 上游抹掉，按装机布局兜底——见 modelCenterDir）：
//   - config.json 的 capabilities 七路绑定（image/vision/tts/asr/ocr/embed/rerank，
//     各 {engine, model}；gaea-modelcenter lib/caps.js 同源同形）；
//   - engines.json 的引擎行（engines.<id>：baseUrl/enabled/models——与
//     gaea-modelcenter lib/engines.js 的 save 落盘同形，引擎嵌在 engines 键下）。
//
// 消费方（旁车侧）：vision 工具、ocr 腿链、方案语义路、cad_ask 视觉问答。
// 文件缺席/键缺席/解析失败一律按「未配置」处理（ok=false），不报错——能力
// 消费是增强面，不许拖死工具；配置了但引擎 disabled 也如实不可用。
package mcconfig

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
)

// Capability 是 config.json capabilities.<名> 的绑定行。
type Capability struct {
	Engine string `json:"engine"`
	Model  string `json:"model"`
}

type configFile struct {
	Capabilities map[string]Capability `json:"capabilities"`
}

type engineRow struct {
	BaseURL string `json:"baseUrl"`
	Enabled bool   `json:"enabled"`
	Models  []struct {
		ID string `json:"id"`
	} `json:"models"`
}

type enginesFile struct {
	Engines map[string]engineRow `json:"engines"`
}

// modelCenterDir 模型中心的配置目录；推不出来返回 ""（按未配置处理）。
//
// 取用顺序：显式 $DSH_HOME → 显式 $GAEA_MODEL_CENTER_DIR → 按装机布局推（旁车 exe 在
// <仓库>/runtime/bin/，数据家在 <仓库>/home/）。
//
// 为什么要兜底（2026-12-26 造价旁车接线活体实测才发现）：宿主拉起 MCP 子进程时会把全部 DSH_*
// 环境变量抹掉（上游 dsh-subprocess 的 scrubbedParentEnv——宿主身份不经环境外泄，要转发得在
// MCP 行的 env 里显式写）。所以宿主拉起的旁车里 $DSH_HOME 是空的，这个读取器一直回「未配置」：
// 方案库语义检索因此在生产里从没生效过，日志里也不报（只是悄悄走了关键词路）。
func modelCenterDir() string {
	return modelCenterDirFor(os.Getenv, os.Executable, os.Stat)
}

// modelCenterDirFor modelCenterDir 的纯函数形态（测试直接调）。
func modelCenterDirFor(getenv func(string) string, executable func() (string, error), stat func(string) (os.FileInfo, error)) string {
	if home := strings.TrimSpace(getenv("DSH_HOME")); home != "" {
		return filepath.Join(home, "storages", "gaea-modelcenter")
	}
	if dir := strings.TrimSpace(getenv("GAEA_MODEL_CENTER_DIR")); dir != "" {
		return dir
	}
	exe, err := executable()
	if err != nil {
		return ""
	}
	dir := filepath.Clean(filepath.Join(filepath.Dir(exe), "..", "..", "home", "storages", "gaea-modelcenter"))
	if st, err := stat(dir); err == nil && st.IsDir() {
		return dir
	}
	return ""
}

// CapabilityBinding 读一路能力绑定（engine/model 是否都已配置）。
func CapabilityBinding(name string) (Capability, bool) {
	dir := modelCenterDir()
	if dir == "" {
		return Capability{}, false
	}
	raw, err := os.ReadFile(filepath.Join(dir, "config.json"))
	if err != nil {
		return Capability{}, false
	}
	var f configFile
	if err := json.Unmarshal(raw, &f); err != nil {
		return Capability{}, false
	}
	cap, ok := f.Capabilities[name]
	if !ok || strings.TrimSpace(cap.Engine) == "" || strings.TrimSpace(cap.Model) == "" {
		return Capability{}, false
	}
	return cap, true
}

// Engine 读引擎行：baseUrl / enabled / 模型 id 清单。
func Engine(id string) (baseURL string, enabled bool, models []string, ok bool) {
	dir := modelCenterDir()
	if dir == "" {
		return "", false, nil, false
	}
	raw, err := os.ReadFile(filepath.Join(dir, "engines.json"))
	if err != nil {
		return "", false, nil, false
	}
	var f enginesFile
	if err := json.Unmarshal(raw, &f); err != nil {
		return "", false, nil, false
	}
	row, ok := f.Engines[id]
	if !ok {
		return "", false, nil, false
	}
	ids := make([]string, 0, len(row.Models))
	for _, m := range row.Models {
		ids = append(ids, m.ID)
	}
	return row.BaseURL, row.Enabled, ids, true
}

// EngineForCapability 能力绑定 → 引擎端点与模型（绑定了但引擎缺席/disabled
// 都返回 false，消费方如实报「引擎不可用」）。
func EngineForCapability(name string) (baseURL, model string, models []string, ok bool) {
	cap, ok := CapabilityBinding(name)
	if !ok {
		return "", "", nil, false
	}
	baseURL, enabled, models, ok := Engine(cap.Engine)
	if !ok || !enabled || strings.TrimSpace(baseURL) == "" {
		return "", "", nil, false
	}
	return baseURL, cap.Model, models, true
}

// HomeDir Gaea 数据家（<仓库>/home/）——xai-oauth.json 这类「数据家顶层凭据」
// 的定位口。推不出口径同 modelCenterDir（显式 $DSH_HOME → $GAEA_MODEL_CENTER_DIR
// 的上级 → 装机布局推），返回 "" 按未配置处理。
func HomeDir() string {
	return homeDirFor(os.Getenv, os.Executable, os.Stat)
}

// HomeDirFor HomeDir 的纯函数形态（测试直接调）。
func homeDirFor(getenv func(string) string, executable func() (string, error), stat func(string) (os.FileInfo, error)) string {
	if home := strings.TrimSpace(getenv("DSH_HOME")); home != "" {
		return home
	}
	if dir := strings.TrimSpace(getenv("GAEA_MODEL_CENTER_DIR")); dir != "" {
		// <dir>=<home>/storages/gaea-modelcenter → 上两级。
		return filepath.Clean(filepath.Join(dir, "..", ".."))
	}
	exe, err := executable()
	if err != nil {
		return ""
	}
	dir := filepath.Clean(filepath.Join(filepath.Dir(exe), "..", "..", "home"))
	if st, err := stat(dir); err == nil && st.IsDir() {
		return dir
	}
	return ""
}
