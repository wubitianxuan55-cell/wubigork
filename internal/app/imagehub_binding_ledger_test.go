package app

// ── AP7-05 台账 backend/model 如实登记用例 ────────────────────────
//
// 审计原文：recordImageHubGeneratedFor 固定取全局 m.cfg.ImageBackend，另有传空
// backend 与硬编码 model 的消费方，imagehub_usage.go 按 {model,backend} 分组 ⇒
// 同一后端被拆成多行、消耗报表失真。
//
// 本用例钉住生成链的登记口径：backend 是本链生效后端（全局 ImageBackend），
// model 是本轮真正下发的模型名——显式 model 非空时不得记全局 ImageModel。
// 历史注：原罪插图的独立绑定通道（clientOverride / backendOverride）随板块
// 2026-11-15 退役、2026-12-06 审计 AP6-02 清掉，对应用例一并删除。

import (
	"testing"

	"github.com/gaea/gaea/internal/ai"
	"github.com/gaea/gaea/internal/config"
)

// TestGenerateImageInternalLedgerRecordsGlobalBackendAndExplicitModel 本链恒走
// 全局客户端：backend = 全局 ImageBackend；model = 本轮显式下发的模型名，未给
// 时才是全局 ImageModel。
func TestGenerateImageInternalLedgerRecordsGlobalBackendAndExplicitModel(t *testing.T) {
	ws, restore := s4SpaceIsolate(t, "play")
	defer restore()

	origGate := imageHubLedgerRuntimeCheck
	imageHubLedgerRuntimeCheck = func() bool { return true }
	defer func() { imageHubLedgerRuntimeCheck = origGate }()

	fake := &flakyImageBackend{}
	c := &ai.Client{}
	c.SetImageBackend(fake, "comfyui")

	ms := &mediaState{core: &core{cfg: &config.Config{
		ImageBackend: "comfyui",
		ImageModel:   "krea2",
		ImageSaveDir: t.TempDir(),
	}, client: c}}

	res, err := ms.generateImageInternal(imageGenInternal{prompt: "外景", n: 1, model: "qwen-image"})
	if err != nil {
		t.Fatalf("generateImageInternal: %v", err)
	}
	if res["error"] != nil {
		t.Fatalf("不应失败: %v", res["error"])
	}
	recs := newImageHubLedger(ws).list("play", 0)
	if len(recs) != 1 {
		t.Fatalf("应登记 1 条台账，got %d", len(recs))
	}
	if recs[0].Meta.Backend != "comfyui" || recs[0].Meta.Model != "qwen-image" {
		t.Fatalf("台账 backend/model = %q/%q, want comfyui/qwen-image（生效后端 + 本轮下发模型）",
			recs[0].Meta.Backend, recs[0].Meta.Model)
	}
	if recs[0].Meta.SourceBoard != "imagegen" {
		t.Fatalf("来源板块 = %q, want imagegen", recs[0].Meta.SourceBoard)
	}
}
