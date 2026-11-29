package mnemo

// local.go — 接本地检索引擎的记忆库构造。
//
// 检索阈值（SearchParams）是按 bge-m3 + bge-reranker-v2-m3 实弹校准的（2026-11-29，
// 见 docs/gaea-mnemo-retrieval-calibration-2026-11.md）。换了向量模型，MinDense 的
// 刻度可能不同；换了精排模型，MinRerank 可能形同虚设（qwen3-reranker 经本机引擎
// 转出来是 1e-13 量级）。所以记忆检索**固定**用这两个模型，不跟随别处的「已装
// 模型自动升级」；地址随本地引擎走。

import (
	"strings"

	"github.com/gaea/gaea/internal/gaea/retrieval"
)

// 记忆检索固定的本地模型名。
const (
	DefaultEmbedModel  = "bge-m3"
	DefaultRerankModel = "bge-reranker-v2-m3"
)

// LocalOptions 是接本地引擎（Herdsman 等 OpenAI 兼容 /v1）的配置。
type LocalOptions struct {
	Root          string // 记忆根目录（必填）
	EmbedBaseURL  string // 向量引擎地址；空 = 不接稠密臂
	EmbedModel    string // 空 = bge-m3
	RerankBaseURL string // 精排引擎地址；空 = 不接精排
	RerankModel   string // 空 = bge-reranker-v2-m3
}

// NewLocal 按本地引擎配置开一个记忆库。构造不碰网络：引擎起没起、模型在不在，
// 每次检索时各自探测，没起就只走字面匹配。
func NewLocal(o LocalOptions) (*Store, error) {
	opts := Options{Root: o.Root}
	if u := strings.TrimSpace(o.EmbedBaseURL); u != "" {
		m := strings.TrimSpace(o.EmbedModel)
		if m == "" {
			m = DefaultEmbedModel
		}
		opts.Embedder, opts.EmbedModel = retrieval.NewEmbedder(u, m), m
	}
	if u := strings.TrimSpace(o.RerankBaseURL); u != "" {
		m := strings.TrimSpace(o.RerankModel)
		if m == "" {
			m = DefaultRerankModel
		}
		opts.Reranker, opts.RerankModel = retrieval.New(u, m), m
	}
	return Open(opts)
}
