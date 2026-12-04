package app

import (
	"os"
	"path/filepath"
	"testing"
)

func TestManagedCatalogModels_MarksOnlyActiveProfileRunning(t *testing.T) {
	// 2026-10-18 随批修正：35B 档退役后 llamaProfiles 只剩 2 档，原硬编码
	// 下标 [3] 越界；改为按末档判定，意图不变（仅活跃档 running，其余 stopped）。
	active := llamaProfiles[len(llamaProfiles)-1]
	served := []string{active.ModelID}
	models := managedCatalogModels(llamaProfiles, served, active.ID)
	if len(models) != len(llamaProfiles) {
		t.Fatalf("catalog size = %d, want %d", len(models), len(llamaProfiles))
	}
	for _, m := range models {
		want := "stopped"
		if m.ID == served[0] {
			want = "running"
		}
		if m.Status != want {
			t.Fatalf("model %s status = %q, want %q", m.ID, m.Status, want)
		}
		if m.Kind != "llm" {
			t.Fatalf("model %s kind = %q, want llm", m.ID, m.Kind)
		}
	}
}

func TestManagedCatalogModels_StoppedEngineKeepsFullCatalog(t *testing.T) {
	models := managedCatalogModels(strataProfiles, nil, "")
	if len(models) != len(strataProfiles) {
		t.Fatalf("catalog size = %d, want %d", len(models), len(strataProfiles))
	}
	for _, m := range models {
		if m.Status != "stopped" {
			t.Fatalf("stopped engine model %s status = %q", m.ID, m.Status)
		}
	}
}

func TestManagedProfileForModel_MatchesIdAndModelId(t *testing.T) {
	for _, profiles := range [][]engineProfileOption{llamaProfiles, strataProfiles} {
		for _, p := range profiles {
			if got, ok := managedProfileForModel(profiles, p.ID); !ok || got.ID != p.ID {
				t.Fatalf("profile id %q not matched: %+v", p.ID, got)
			}
			if got, ok := managedProfileForModel(profiles, p.ModelID); !ok || got.ID != p.ID {
				t.Fatalf("model id %q not matched: %+v", p.ModelID, got)
			}
		}
	}
}

func TestLlamaProfileFromModels_RecognizesAliasesAndGGUFPaths(t *testing.T) {
	tests := []struct {
		served string
		want   string
	}{
		{served: "qwen35", want: "qwen35"},
		{served: filepath.Join(`C:\AI\models`, "qwen35-uncensored", qwen35ModelFile), want: "qwen35"},
		{served: "gemma4_26b_a4b", want: "gemma4_26b_a4b"},
		{served: filepath.Join(`C:\AI\models`, gemma4_26BModelDir, gemma4_26BModelFile), want: "gemma4_26b_a4b"},
		{served: "qwen4_35b_a3b", want: "qwen4_35b_a3b"},
		{served: "qwen4", want: "qwen4_35b_a3b"},
		{served: filepath.Join(`C:\AI\models`, qwen4ModelDir, qwen4ModelFile), want: "qwen4_35b_a3b"},
		// 反向碰撞：qwen35 与 qwen4 的 id 互不误匹配
		{served: "qwen35", want: "qwen35"},
	}
	for _, tt := range tests {
		if got := llamaProfileFromModels([]string{tt.served}); got != tt.want {
			t.Errorf("llamaProfileFromModels(%q) = %q, want %q", tt.served, got, tt.want)
		}
	}
}

func TestLlamaProfile_Gemma26UsesQATAndMTP(t *testing.T) {
	p, ok := engineProfileByID(llamaProfiles, "gemma4_26b_a4b")
	if !ok {
		t.Fatal("gemma4_26b_a4b profile missing")
	}
	wantModel := filepath.Join(`C:\AI\models`, gemma4_26BModelDir, gemma4_26BModelFile)
	if got := llamaProfileModelPath(p); got != wantModel {
		t.Fatalf("Gemma 26B model path = %q, want %q", got, wantModel)
	}
	wantMTP := filepath.Join(`C:\AI\models`, gemma4_26BModelDir, gemma4_26BMTPFile)
	if got := llamaProfileDraftModelPath(p); got != wantMTP {
		t.Fatalf("Gemma 26B MTP path = %q, want %q", got, wantMTP)
	}
	if p.SpecType != "draft-mtp" || p.SpecDraftNMax != 2 {
		t.Fatalf("Gemma 26B speculative config = (%q,%d), want (draft-mtp,2)", p.SpecType, p.SpecDraftNMax)
	}
}

func TestLlamaProfile_Qwen35UsesEmbeddedMTP(t *testing.T) {
	p, ok := engineProfileByID(llamaProfiles, "qwen35")
	if !ok {
		t.Fatal("qwen35 profile missing")
	}
	if p.SpecType != "draft-mtp" || p.SpecDraftNMax != 3 {
		t.Fatalf("Qwen MTP config = (%q,%d), want (draft-mtp,3)", p.SpecType, p.SpecDraftNMax)
	}
	if got := llamaProfileDraftModelPath(p); got != "" {
		t.Fatalf("Qwen embedded MTP should not use external draft file, got %q", got)
	}
}

// TestManagedProfileMmprojPathIn_ModelsRootPriority 锁 mmproj 解析顺序：
// 档位独立 ModelsRoot 优先命中；空 legacyRoot 跳过不做相对路径探测。
func TestManagedProfileMmprojPathIn_ModelsRootPriority(t *testing.T) {
	root := t.TempDir()
	p := engineProfileOption{ModelDir: "m", MMProj: "mm.gguf", ModelsRoot: root}
	if err := os.MkdirAll(filepath.Join(root, "m"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "m", "mm.gguf"), []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := managedProfileMmprojPathIn(root, "", p); got == "" {
		t.Fatal("ModelsRoot 内 mmproj 未命中")
	}
	// 文件不在位 → 空串（纯文本降级），且空 legacyRoot 不得产生相对路径误报
	if got := managedProfileMmprojPathIn(root, "", engineProfileOption{ModelDir: "m", MMProj: "missing.gguf", ModelsRoot: root}); got != "" {
		t.Fatalf("缺失 mmproj 应返回空串, got %q", got)
	}
}
