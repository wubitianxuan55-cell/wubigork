package modelengine

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// TestSetEngineModels_ClearsRetiredCatalog 档位目录退役后整体替换成空清单就是
// 清空，并随 engines.json 落盘（2026-12-06 审计 AI1-01：此前目录同步经
// SaveEngine 传空清单，被它「空值=不改」的补丁守卫吃掉——模型中心继续显示
// 退役档位并随状态文件持久化）。
func TestSetEngineModels_ClearsRetiredCatalog(t *testing.T) {
	statePath := filepath.Join(t.TempDir(), "engines.json")
	m := NewManager("", "")
	if err := m.LoadState(statePath); err != nil {
		t.Fatalf("LoadState(空文件) = %v", err)
	}
	if err := m.SaveEngine(EngineConfig{ID: "strata", Enabled: true,
		Models:       []ModelInfo{{ID: "qwen38fn_flash", Kind: "llm"}},
		DefaultModel: "qwen38fn_flash"}); err != nil {
		t.Fatal(err)
	}
	// 用户停用过这台引擎：目录同步只换清单，不能顺手把它启用。
	if err := m.SaveEngine(EngineConfig{ID: "strata", Enabled: false}); err != nil {
		t.Fatal(err)
	}

	if err := m.SetEngineModels("strata", []ModelInfo{}); err != nil {
		t.Fatalf("SetEngineModels(空清单): %v", err)
	}
	e, ok := m.GetEngine("strata")
	if !ok {
		t.Fatal("strata 不在册")
	}
	if len(e.Models) != 0 {
		t.Fatalf("退役后清单 = %d 项，want 0", len(e.Models))
	}
	if e.DefaultModel != "" {
		t.Fatalf("清单清空后默认模型 = %q, want 空（宁空勿错）", e.DefaultModel)
	}
	if e.Enabled {
		t.Fatal("只换清单，Enabled 被改写")
	}

	// 落盘同样是空清单：重开不再复活退役档位。
	m2 := NewManager("", "")
	if err := m2.LoadState(statePath); err != nil {
		t.Fatalf("LoadState: %v", err)
	}
	if e2, _ := m2.GetEngine("strata"); len(e2.Models) != 0 || e2.DefaultModel != "" {
		t.Fatalf("重开后 strata 清单 = %d 项、默认 = %q，want 0 项、空", len(e2.Models), e2.DefaultModel)
	}

	// nil 清单等价空清单；不存在的引擎如实报错。
	if err := m.SetEngineModels("strata", []ModelInfo{{ID: "qwen4_compact", Kind: "llm"}}); err != nil {
		t.Fatal(err)
	}
	if err := m.SetEngineModels("strata", nil); err != nil {
		t.Fatalf("SetEngineModels(nil): %v", err)
	}
	if e, _ = m.GetEngine("strata"); len(e.Models) != 0 {
		t.Fatalf("nil 清单 = %d 项，want 0", len(e.Models))
	}
	if err := m.SetEngineModels("nope", nil); err == nil || !strings.Contains(err.Error(), "不存在") {
		t.Fatalf("不存在的引擎 err = %v, want 「不存在」", err)
	}
}

// 落盘失败必须如实返回给调用方（此前目录同步的保存错误被 `_ =` 丢弃）。
func TestSetEngineModels_ReportsSaveFailure(t *testing.T) {
	dir := t.TempDir()
	blocker := filepath.Join(dir, "blocker")
	if err := os.WriteFile(blocker, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	m := NewManager("", "")
	m.statePath = filepath.Join(blocker, "engines.json")
	if err := m.SetEngineModels("strata", []ModelInfo{}); err == nil {
		t.Fatal("状态写不进去时应报错")
	}
}
