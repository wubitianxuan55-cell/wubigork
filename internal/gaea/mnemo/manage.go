package mnemo

// manage.go — 管理面的几个动作（面板用）：改名、相似连线、检索后端健康、召回轨迹。
//
// 引擎热路径不引用本文件：改名与连线只在面板里发生；健康探测由面板按需触发。

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/gaea/fileutil"
)

// Rename 改一条记忆的引用键（= 文件名）。旧版本目录与索引行一并跟过去；新名称
// 在同一可见范围内已有另一条（撞名）则拒绝，原样不动。改名不产生旧版本——
// 内容没变。
func (s *Store) Rename(ctx context.Context, l Loc, oldName, newName string) (Entry, error) {
	l, err := l.validate()
	if err != nil {
		return Entry{}, err
	}
	oldName, newName = normalizeRef(oldName), NormalizeName(newName)
	if !ValidName(oldName) {
		return Entry{}, ErrInvalidName
	}
	if !ValidName(newName) {
		return Entry{}, ErrInvalidName
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	e, _, ok, err := s.read(l, oldName)
	if err != nil {
		return Entry{}, err
	}
	if !ok {
		return Entry{}, ErrNotFound
	}
	if oldName == newName {
		return e, nil
	}
	// 新名称的落点：本目录里不能已有同名；板块级还要看各工作区（与 Save 同口径）。
	if _, _, exists, err := readEntryFile(s.path(l, newName), newName); err != nil {
		return Entry{}, err
	} else if exists {
		return Entry{}, &NameTakenError{Name: newName, At: l}
	}
	taken, err := s.nameTaken(l, newName, map[Loc]bool{})
	if err != nil {
		return Entry{}, err
	}
	if taken != nil {
		return Entry{}, &NameTakenError{Name: newName, At: *taken}
	}
	e.Name = newName
	e.Updated = s.now()
	data := renderEntryFile(&e)
	if err := fileutil.AtomicWrite(s.path(l, newName), data, 0o644); err != nil {
		return Entry{}, err
	}
	if err := os.Remove(s.path(l, oldName)); err != nil && !os.IsNotExist(err) {
		slog.Warn("mnemo: 改名后旧文件没删掉", "loc", l.String(), "name", oldName, "error", err)
	}
	// 旧版本目录跟过去（目标已存在就并进去：版本文件名带时间戳，顺延编号）。
	src, dst := s.historyDir(l, oldName), s.historyDir(l, newName)
	if files, _ := filepath.Glob(filepath.Join(src, "*.md")); len(files) > 0 {
		if err := os.MkdirAll(dst, 0o755); err == nil {
			for _, f := range files {
				target := filepath.Join(dst, filepath.Base(f))
				for i := 2; ; i++ {
					if _, err := os.Stat(target); os.IsNotExist(err) {
						break
					}
					target = filepath.Join(dst, strings.TrimSuffix(filepath.Base(f), ".md")+fmt.Sprintf("-%d.md", i))
				}
				_ = os.Rename(f, target)
			}
			_ = os.Remove(src)
		}
	}
	if ix, err := s.ix(); err == nil {
		if err := ix.renameRow(l, oldName, newName); err != nil {
			slog.Warn("mnemo: 改名后改索引行失败", "loc", l.String(), "name", oldName, "error", err)
		}
	}
	e.fp = hashBytes(data)
	s.afterWrite(ctx, l, &e)
	return e, nil
}

// Pair 是两条在用记忆之间的向量相似度（神经网络视图的连线）。
type Pair struct {
	A, B LocName
	Sim  float64 // 余弦
}

// SimilarPairs 在取数范围内的在用条目之间找余弦 ≥ minSim 的配对：每条至多
// maxPer 条最相似的，按相似度降序。没有向量的条目不参与（引擎没起时索引里
// 没有向量，返回空）。O(n²)：一个板块的在用条目在千条量级，够用。
func (s *Store) SimilarPairs(f Filter, minSim float64, maxPer int) ([]Pair, error) {
	if minSim <= 0 {
		minSim = 0.5
	}
	if maxPer <= 0 {
		maxPer = 3
	}
	cands, err := s.liveCands(f)
	if err != nil {
		return nil, err
	}
	vecs := s.vectorsFor(cands)
	type item struct {
		key LocName
		vec []float32
	}
	items := make([]item, 0, len(cands))
	for i := range cands {
		k := keyOf(cands[i].Loc, cands[i].Name)
		if v, ok := vecs[k]; ok {
			items = append(items, item{key: k, vec: v})
		}
	}
	seen := map[LocName]map[LocName]bool{}
	var out []Pair
	add := func(a, b LocName, sim float64) {
		if seen[a][b] || seen[b][a] {
			return
		}
		if seen[a] == nil {
			seen[a] = map[LocName]bool{}
		}
		seen[a][b] = true
		out = append(out, Pair{A: a, B: b, Sim: sim})
	}
	for i := range items {
		type near struct {
			j   int
			sim float64
		}
		var ns []near
		for j := range items {
			if j == i {
				continue
			}
			if c := cosine(items[i].vec, items[j].vec); c >= minSim {
				ns = append(ns, near{j: j, sim: c})
			}
		}
		sort.SliceStable(ns, func(x, y int) bool { return ns[x].sim > ns[y].sim })
		for _, n := range ns {
			if n.j < i && len(seen[items[n.j].key]) >= maxPer {
				continue // 对方已经连满：不因为这边缺邻居就重复计数
			}
			add(items[i].key, items[n.j].key, n.sim)
			if len(seen[items[i].key]) >= maxPer {
				break
			}
		}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Sim != out[j].Sim {
			return out[i].Sim > out[j].Sim
		}
		return out[i].A.Name < out[j].A.Name
	})
	return out, nil
}

// Health 是检索后端此刻的可用性（面板如实显示「语义检索不可用」）。
type Health struct {
	EmbedConfigured  bool   `json:"embedConfigured"`
	EmbedModel       string `json:"embedModel"`
	EmbedAvailable   bool   `json:"embedAvailable"`
	RerankConfigured bool   `json:"rerankConfigured"`
	RerankModel      string `json:"rerankModel"`
	RerankAvailable  bool   `json:"rerankAvailable"`
	// Indexed / Vectorized 是索引里的条目数与带向量的条目数（全库）。
	Indexed    int `json:"indexed"`
	Vectorized int `json:"vectorized"`
}

// Health 探测本地向量与精排引擎（各带 EmbedTimeout 时限），并统计索引规模。
func (s *Store) Health(ctx context.Context) Health {
	h := Health{
		EmbedConfigured:  s.opts.Embedder != nil,
		EmbedModel:       s.opts.EmbedModel,
		RerankConfigured: s.opts.Reranker != nil,
		RerankModel:      s.opts.RerankModel,
	}
	probe, cancel := context.WithTimeout(ctx, s.opts.Params.EmbedTimeout)
	defer cancel()
	if s.opts.Embedder != nil {
		h.EmbedAvailable = s.opts.Embedder.Available(probe)
	}
	if s.opts.Reranker != nil {
		h.RerankAvailable = s.opts.Reranker.Available(probe)
	}
	if ix, err := s.ix(); err == nil {
		h.Indexed, h.Vectorized = ix.counts()
	}
	return h
}

// ── 召回轨迹 ──────────────────────────────────────────────────────────

// RecallTrace 是最近一次逐轮召回的轨迹（面板「召回轨迹」用）：查询、装进块的
// 条目名、候选数、发生时间。只读快照，不进前缀、不落盘。
type RecallTrace struct {
	Query      string    `json:"query"`
	Names      []string  `json:"names"`
	Candidates int       `json:"candidates"`
	Reranked   bool      `json:"reranked"`
	At         time.Time `json:"at"`
}

// LastRecall 返回最近一次召回的轨迹；本会话还没召回过时 At 为零值。
func (se *Session) LastRecall() RecallTrace {
	se.mu.Lock()
	defer se.mu.Unlock()
	trace := se.trace
	trace.Names = append([]string(nil), se.trace.Names...)
	return trace
}
