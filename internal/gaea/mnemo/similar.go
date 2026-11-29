package mnemo

// similar.go — 存前查近邻。
//
// 模型经 remember 存一条之前，先看可见范围内是不是已经有「几乎是同一条」：
// 同名（在别的归属目录）、同标题是确定性信号；其余靠本地向量的余弦。撞上了
// 由确认卡让用户选「更新那一条还是新增」——判断在调用方，本包只给候选。

import (
	"context"
	"sort"
	"strings"
)

// nearDuplicate 是「几乎是同一条」的余弦门限（mcp-memory-service 同值：≥0.85
// 判语义重复，≥0.97 才算近乎相同）。
const nearDuplicate = 0.85

// Similar 是一个近邻候选。
type Similar struct {
	Entry
	Score    float64 // 余弦；同名 / 同标题兜底时为 1
	SameName bool    // 同名但在别的归属目录（存过去会让引用键产生歧义）
	Exact    bool    // 同标题
}

// Neighbors 在 l 的可见范围内找与 draft 相近的在用条目，最多 n 条（n ≤ 0 取 5）。
// 没有向量引擎时只剩同名与同标题两种确定性信号。
func (s *Store) Neighbors(ctx context.Context, l Loc, draft Entry, n int) ([]Similar, error) {
	l, err := l.validate()
	if err != nil {
		return nil, err
	}
	if n <= 0 {
		n = 5
	}
	dirs := []string{""}
	if l.Dir != "" && l.Dir != DirUnclaimed {
		dirs = append(dirs, l.Dir)
	} else {
		existing, err := s.existingDirs(l.Board)
		if err != nil {
			return nil, err
		}
		for _, d := range existing {
			if d != DirUnclaimed {
				dirs = append(dirs, d)
			}
		}
	}
	cands, err := s.liveCands(Filter{Board: l.Board, Dirs: dirs})
	if err != nil {
		return nil, err
	}

	name := NormalizeName(draft.Name)
	if name == "" {
		name = deriveName(draft.Title, draft.Summary, draft.Body)
	}
	title := strings.ToLower(oneLine(draft.Title))
	var pool []Entry
	var out []Similar
	for i := range cands {
		c := &cands[i]
		// 模式不同的两条各有各的归属（造价档与方案档各有一条「取费规矩」是合法的）。
		if c.Mode != "" && draft.Mode != "" && c.Mode != draft.Mode {
			continue
		}
		switch {
		case c.Name == name:
			// 同名：在同一个归属目录 = 按名更新那一条；在别的目录 = 存过去会撞名。
			out = append(out, Similar{Entry: *c, Score: 1, SameName: true, Exact: true})
		case title != "" && strings.ToLower(oneLine(c.Title)) == title:
			out = append(out, Similar{Entry: *c, Score: 1, Exact: true})
		default:
			pool = append(pool, *c)
		}
	}

	text := embedText(&draft)
	if qv := s.embedOne(ctx, text); len(qv) > 0 && len(pool) > 0 {
		vecs := s.vectorsFor(pool)
		for i := range pool {
			v, ok := vecs[keyOf(pool[i].Loc, pool[i].Name)]
			if !ok {
				continue
			}
			if c := cosine(qv, v); c >= nearDuplicate {
				out = append(out, Similar{Entry: pool[i], Score: c})
			}
		}
	}

	sort.SliceStable(out, func(i, j int) bool {
		a, b := out[i], out[j]
		if a.SameName != b.SameName {
			return a.SameName
		}
		if a.Exact != b.Exact {
			return a.Exact
		}
		if a.Score != b.Score {
			return a.Score > b.Score
		}
		return a.Name < b.Name
	})
	if len(out) > n {
		out = out[:n]
	}
	return out, nil
}
