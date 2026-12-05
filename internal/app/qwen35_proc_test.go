package app

import (
	"path/filepath"
	"strings"
	"testing"
)

// TestLlamaEnsureRequiresExplicitProfile 锁死「引擎启动不捆绑默认模型」：
// 空档位直接返回 model-required，不允许隐式拉起 qwen35。
func TestLlamaEnsureRequiresExplicitProfile(t *testing.T) {
	a := &App{}
	got := a.llamaEnsure("")
	if started, _ := got["started"].(bool); started {
		t.Fatalf("空 profile 不应启动模型: %#v", got)
	}
	if got["reason"] != "model-required" {
		t.Fatalf("reason = %#v, want model-required", got["reason"])
	}
}

// TestLlamaProfile_Qwen4UsesExternalMTP 锁 qwen4 档位形态：外挂 MTP draft
// （qwen35 内嵌形态的反例）+ 统一模型根单副本 + 分片首件加载 + 官方采样旗面。
func TestLlamaProfile_Qwen4UsesExternalMTP(t *testing.T) {
	p, ok := engineProfileByID(llamaProfiles, "qwen4_35b_a3b")
	if !ok {
		t.Fatal("qwen4_35b_a3b profile missing")
	}
	if p.SpecType != "draft-mtp" || p.DraftModel == "" {
		t.Fatalf("Qwen4 spec config = (%q,%q), want (draft-mtp,外挂 draft)", p.SpecType, p.DraftModel)
	}
	wantModel := filepath.Join(voiceV2ModelsRoot, qwen4ModelDir, qwen4ModelFile)
	if got := llamaProfileModelPath(p); got != wantModel {
		t.Fatalf("Qwen4 model path = %q, want %q", got, wantModel)
	}
	wantDraft := filepath.Join(voiceV2ModelsRoot, qwen4ModelDir, qwen4MTPFile)
	if got := llamaProfileDraftModelPath(p); got != wantDraft {
		t.Fatalf("Qwen4 MTP path = %q, want %q", got, wantDraft)
	}
	if !strings.Contains(p.ModelFile, "00001-of-00002") {
		t.Fatalf("Qwen4 必须以分片首件为入口, got %q", p.ModelFile)
	}
	// 服务端默认采样=官方思考套件（qwen4 缺省开思考；非思考套件由请求漏斗配对）
	for _, flag := range []string{"--temp 1.0", "--top-p 0.95", "--top-k 20", "--presence-penalty 0.0"} {
		if !strings.Contains(p.SamplingArgs, flag) {
			t.Fatalf("Qwen4 官方思考采样旗面缺 %q: %s", flag, p.SamplingArgs)
		}
	}
	if p.Reasoning != "auto" || p.ReasoningFormat != "deepseek" {
		t.Fatalf("Qwen4 reasoning = (%q,%q), want (auto,deepseek)", p.Reasoning, p.ReasoningFormat)
	}
	if qwen4CtxSize != 131072 || p.CtxSize != 131072 {
		t.Fatalf("Qwen4 context = constant %d / profile %d, want 131072 both", qwen4CtxSize, p.CtxSize)
	}
}

// TestLlamaServerArgs_Qwen4WiresDraftAndMmproj 锁启动参数组装：qwen4 外挂
// draft（-md）、mmproj 与官方默认采样旗面都要进旗面；路径由调用方校验存在后传入。
func TestLlamaServerArgs_Qwen4WiresDraftAndMmproj(t *testing.T) {
	p, _ := engineProfileByID(llamaProfiles, "qwen4_35b_a3b")
	args := llamaServerArgs(p, "model.gguf", "mtp.gguf", "mmproj.gguf", qwen4CtxSize)
	joined := strings.Join(args, " ")
	for _, flag := range []string{
		"--ctx-size 131072",
		"--spec-type draft-mtp", "-md mtp.gguf", "--spec-draft-ngl 99",
		"--mmproj mmproj.gguf", "--alias qwen4_35b_a3b",
		"--reasoning auto", "--reasoning-format deepseek",
		"--temp 1.0", "--top-p 0.95", "--top-k 20", "--min-p 0.0", "--presence-penalty 0.0",
	} {
		if !strings.Contains(joined, flag) {
			t.Fatalf("qwen4 启动参数缺 %q: %s", flag, joined)
		}
	}
}

// TestLlamaReasoningModeDefaultOff 锁 qwen35 现役语义：档位不带 Reasoning 字段
// 时服务级恒 --reasoning off（显式开思考走请求漏斗 ctk，2026-11-11 先例不动）。
func TestLlamaReasoningModeDefaultOff(t *testing.T) {
	p, _ := engineProfileByID(llamaProfiles, "qwen35")
	if got := llamaReasoningMode(p); got != "off" {
		t.Fatalf("qwen35 --reasoning = %q, want off", got)
	}
	if p.SamplingArgs != "" {
		t.Fatalf("qwen35 不应带服务端采样旗面（保持 llama 全局默认）, got %q", p.SamplingArgs)
	}
}
