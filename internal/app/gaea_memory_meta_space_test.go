package app

// gaea_memory_meta_space_test.go — 查重与合并不跨空间（2026-11-28 记忆中枢重构）。
//
// GaeaMemoryDuplicates 的输出直接喂 GaeaMemoryMerge。此前它不按空间分区：一对
// 分属工位 / 乐园的「重复」可以被合并，等于乐园记忆并进工位（或反之）。两条
// 路径都钉死：查重不报跨空间对，合并跳过跨空间来源。

import (
	"testing"

	"github.com/gaea/gaea/internal/gaea/memory"
)

func TestGaeaMemoryDuplicatesAndMergeNeverCrossSpaces(t *testing.T) {
	store := newOfficeMemoryTestEnv(t)
	a := &App{}
	for _, m := range []memory.Memory{
		{Name: "w-same", Title: "取费口径", Description: "按 2020 定额", Body: "二类工程", Space: "work"},
		{Name: "p-same", Title: "取费口径", Description: "按 2020 定额", Body: "二类工程", Space: "play"},
		{Name: "w-other", Title: "别的规矩", Description: "定稿先确认", Body: "x", Space: "work"},
	} {
		if _, err := store.Save(m); err != nil {
			t.Fatalf("save %s: %v", m.Name, err)
		}
	}

	if dups := a.GaeaMemoryDuplicates(0.5); len(dups) != 0 {
		t.Fatalf("跨空间的一对不应报重复: %+v", dups)
	}

	// 直接点名合并也不并：乐园那条原样保留，工位那条正文不变。
	if _, err := a.GaeaMemoryMerge("w-same", []string{"p-same"}); err != nil {
		t.Fatalf("merge: %v", err)
	}
	byName := map[string]memory.Memory{}
	for _, m := range store.List() {
		byName[m.Name] = m
	}
	if len(byName) != 3 {
		t.Fatalf("合并后应有 3 条，实际 %d: %v", len(byName), byName)
	}
	if p, ok := byName["p-same"]; !ok || p.Body != "二类工程" {
		t.Errorf("乐园条被动了: %+v", p)
	}
	if w := byName["w-same"]; w.Body != "二类工程" {
		t.Errorf("工位条被动了: %+v", w)
	}

	// 同空间照常：这对是确定性重复（同名异写），合并照旧生效。
	for _, m := range []memory.Memory{
		{Name: "dup-one", Title: "同名异写", Body: "a", Space: "work"},
		{Name: "dupone", Title: "同名异写", Body: "b", Space: "work"},
	} {
		if _, err := store.Save(m); err != nil {
			t.Fatalf("save %s: %v", m.Name, err)
		}
	}
	found := false
	for _, d := range a.GaeaMemoryDuplicates(0.5) {
		if d.Keep == "dup-one" && d.Dup == "dupone" {
			found = true
		}
	}
	if !found {
		t.Error("同空间的同名异对应照常报重复")
	}
}
