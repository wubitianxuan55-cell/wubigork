package vision

import (
	"strings"
	"testing"
)

// 移植自 V4 internal/gaea/vision/vision_registry_test.go（2026-12-27 测试移植批）。
// V5 缝：SetVisionRuntime / DefaultBaseURL / DefaultModel 随缝撤（见 vision.go 包头
// 「V5 缝」段——后端配置改读模型中心能力绑定，未绑定如实报错不回落默认端点）。
// 受影响的断言逐条改到 V5 口径，测试名原样保留（对账按函数名）。

// TestVisionRegistry_AllKinds "openai" kind 经注册表构建为 *openAIProvider。
// V4 断言 DefaultBaseURL/DefaultModel → V5 字面量端点/模型（Default* 常量随缝撤），
// 依据：vision.go 包头注释「不再回落硬编码默认端点/模型——V4 的 Default* 常量随缝撤」。
func TestVisionRegistry_AllKinds(t *testing.T) {
	kinds := VisionProviderKinds()
	if len(kinds) != 1 || kinds[0] != VisionProviderKindOpenAI {
		t.Fatalf("VisionProviderKinds = %v, want [openai]", kinds)
	}
	p, err := NewVisionProvider(VisionProviderKindOpenAI, VisionProviderConfig{BaseURL: "http://127.0.0.1:8080/v1", Model: "vision-test-model"})
	if err != nil {
		t.Fatalf("NewVisionProvider(openai): %v", err)
	}
	if _, ok := p.(*openAIProvider); !ok {
		t.Fatalf("kind=openai 应返回 *openAIProvider, got %T", p)
	}
}

// TestVisionRegistry_ConfigRouting 同形配置 + 不同 kind 得到不同实现：
// 切换后端只改 kind，消费方（Provider 接口）零改动。
func TestVisionRegistry_ConfigRouting(t *testing.T) {
	var consumer func(kind string) (Provider, error)
	consumer = func(kind string) (Provider, error) {
		return NewVisionProvider(kind, VisionProviderConfig{BaseURL: "http://127.0.0.1:8080/v1"})
	}
	p, err := consumer(VisionProviderKindOpenAI)
	if err != nil {
		t.Fatalf("consumer(openai): %v", err)
	}
	if _, ok := p.(*openAIProvider); !ok {
		t.Errorf("consumer(openai) 应返回 *openAIProvider, got %T", p)
	}
}

// TestVisionRegistry_UnknownKindError 未知 kind fail-closed（附已注册列表）。
func TestVisionRegistry_UnknownKindError(t *testing.T) {
	_, err := NewVisionProvider("no-such-vision", VisionProviderConfig{BaseURL: "http://x"})
	if err == nil {
		t.Fatal("未知 kind 应报错")
	}
	if !strings.Contains(err.Error(), VisionProviderKindOpenAI) {
		t.Errorf("错误应附已注册 kind 列表: %v", err)
	}
}

// TestVisionRegistry_DuplicateKindPanics 互斥注册：重复即 panic。
func TestVisionRegistry_DuplicateKindPanics(t *testing.T) {
	defer func() {
		if r := recover(); r == nil {
			t.Fatal("重复注册应 panic")
		}
	}()
	RegisterVisionProvider(VisionProviderKindOpenAI, func(cfg VisionProviderConfig) (Provider, error) { return nil, nil })
}

// TestVisionRegistry_EmptyKindPanics 空 kind 注册直接 panic。
func TestVisionRegistry_EmptyKindPanics(t *testing.T) {
	defer func() {
		if r := recover(); r == nil {
			t.Fatal("空 kind 应 panic")
		}
	}()
	RegisterVisionProvider("", func(cfg VisionProviderConfig) (Provider, error) { return nil, nil })
}
