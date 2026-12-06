package app

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gaea/gaea/internal/gaea/db"
	"github.com/gaea/gaea/internal/gaea/retrieval"
	"github.com/gaea/gaea/internal/gaea/semantic"
	"github.com/gaea/gaea/internal/gaea/tasks"
)

func TestGaeaFileIndexRebuildAndSearch(t *testing.T) {
	root := t.TempDir()
	old, _ := os.Getwd()
	if err := os.Chdir(root); err != nil {
		t.Fatal(err)
	}
	defer func() { _ = os.Chdir(old) }()

	_ = os.WriteFile(filepath.Join(root, "说明.md"), []byte("振动锤选型要点 桩基施工"), 0o644)
	_ = os.WriteFile(filepath.Join(root, "水泥.md"), []byte("P.O 42.5 水泥 吨 480"), 0o644)

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/v1/models" {
			_, _ = w.Write([]byte(`{"data":[{"id":"bge-m3"}]}`))
			return
		}
		var req struct {
			Input []string `json:"input"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		data := make([]map[string]any, 0, len(req.Input))
		for i, s := range req.Input {
			vec := []float32{0, 0}
			if strings.Contains(s, "锤") || strings.Contains(s, "桩") {
				vec[0] = 1
			}
			if strings.Contains(s, "水泥") {
				vec[1] = 1
			}
			data = append(data, map[string]any{"index": i, "embedding": vec})
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"data": data})
	}))
	defer srv.Close()

	dbDir := t.TempDir()
	gdb := db.GetDatabase(dbDir)
	if gdb == nil {
		t.Fatal("GetDatabase nil")
	}
	t.Cleanup(func() {
		db.CloseDatabase(dbDir)
		SetAppSemanticStoreForTest(nil)
		SetAppEmbedderForTest(nil)
	})
	SetAppSemanticStoreForTest(semantic.Open(gdb))
	SetAppEmbedderForTest(retrieval.NewEmbedder(srv.URL, "bge-m3"))

	a := &App{officeState: &officeState{core: &core{}}}
	m := tasks.New(gdb, nil, tasks.Options{})
	m.Register(tasks.KindFileIndex, a.fileIndexTaskHandler)
	if _, err := m.Start(); err != nil {
		t.Fatalf("task manager start: %v", err)
	}
	t.Cleanup(m.Close)
	a.officeState.tasks = m

	tk, err := a.submitFileIndexTaskIn(fileIndexSpace(), "", "工作区语义索引", "manual")
	if err != nil || tk == nil {
		t.Fatalf("rebuild submit failed: tk=%v err=%v", tk, err)
	}
	done, err := m.Wait(context.Background(), tk.ID, 30*time.Second)
	if err != nil {
		t.Fatalf("rebuild wait: %v", err)
	}
	if done.Status != "succeeded" {
		t.Fatalf("rebuild failed: %s (%s)", done.Status, done.Error)
	}
	var res struct {
		Total   int `json:"total"`
		Skipped int `json:"skipped"`
	}
	_ = json.Unmarshal([]byte(done.Result), &res)
	if res.Total != 2 {
		t.Fatalf("indexed %d, want 2", res.Total)
	}

	hits, err := a.fileSemanticHits("打桩锤", 5)
	if err != nil {
		t.Fatalf("semantic search failed: %v", err)
	}
	if len(hits) != 1 || !strings.Contains(hits[0].Path, "说明.md") {
		t.Errorf("hits = %+v, want 说明.md", hits)
	}
}
