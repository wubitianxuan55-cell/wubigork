package app

import (
	"testing"

	"github.com/gaea/gaea/internal/modelengine"
)

// TestSyncManagedEngineCatalog_ReplacesAndClears 档位目录同步是整体替换：
// 目录退役（空）即清空模型清单；非空即换新——两种情况都不碰用户的 Enabled
// 与清单内的 DefaultModel 绑定（2026-12-06 审计 AI1-01：此前空清单被
// SaveEngine 的补丁守卫吃掉，退役档位一直留在模型中心）。
func TestSyncManagedEngineCatalog_ReplacesAndClears(t *testing.T) {
	c := newTestCore(t)
	if err := c.engineMgr.SaveEngine(modelengine.EngineConfig{
		ID:           "strata",
		Enabled:      true,
		Models:       []modelengine.ModelInfo{{ID: "qwen38fn_flash", Kind: "llm"}},
		DefaultModel: "qwen38fn_flash",
	}); err != nil {
		t.Fatal(err)
	}
	// 用户停用过这台引擎：同步不得顺手启用。
	if err := c.engineMgr.SaveEngine(modelengine.EngineConfig{ID: "strata", Enabled: false}); err != nil {
		t.Fatal(err)
	}

	c.syncManagedEngineCatalog("strata", []engineProfileOption{
		{ID: "qwen4_compact", Label: "Qwen4 Compact", ModelID: "qwen4-35b-a3b-compact"},
	}, []string{"qwen4-35b-a3b-compact"}, "qwen4_compact")
	e, ok := c.engineMgr.GetEngine("strata")
	if !ok {
		t.Fatal("strata 不在册")
	}
	if len(e.Models) != 1 || e.Models[0].ID != "qwen4-35b-a3b-compact" || e.Models[0].Status != "running" {
		t.Fatalf("目录替换后清单 = %+v", e.Models)
	}
	if e.Enabled {
		t.Fatal("同步改写了 Enabled（停用的引擎被启用）")
	}

	c.syncManagedEngineCatalog("strata", nil, nil, "")
	if e, _ = c.engineMgr.GetEngine("strata"); len(e.Models) != 0 || e.DefaultModel != "" {
		t.Fatalf("目录退役后清单 = %+v、默认 = %q，want 空", e.Models, e.DefaultModel)
	}
	if e.Enabled {
		t.Fatal("清空清单改写了 Enabled")
	}
}
