package app

// WorkspaceSearchHit 是工作区全文搜索的一条命中（轻量 RAG）：统一检索入口
// GaeaUnifiedSearch 的关键词组，由 gaea_unified_search.go 的 workspaceSearchHits
// 产出。原绑定 GaeaWorkspaceSearch 只是它的透传壳，前端零调用，2026-12-06 审计
// AP4-08 删除。
type WorkspaceSearchHit struct {
	Path    string  `json:"path"`    // 工作区相对路径（/ 分隔）
	Name    string  `json:"name"`    // 文件名
	Size    int64   `json:"size"`    // 字节数
	ModTime int64   `json:"modTime"` // unix 毫秒
	Score   float64 `json:"score"`   // 相关度
	Snippet string  `json:"snippet"` // 命中片段
	// Truncated 标记正文被 20 万字符上限截断（索引不全）。
	Truncated bool `json:"truncated"`
	// Skipped 非空表示文件未索引（如 >5MB），展示可见原因。
	Skipped string `json:"skipped,omitempty"`
}
