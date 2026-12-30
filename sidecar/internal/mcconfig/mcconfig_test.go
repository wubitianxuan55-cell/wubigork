package mcconfig

// mcconfig_test.go — 模型中心目录的解析顺序（2026-12-26：宿主拉起的旁车里 DSH_HOME 被上游抹掉，
// 兜底按装机布局推）。目录用临时目录摆出 <仓库>/runtime/bin/exe 与 <仓库>/home/storages/… 的布局。

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestModelCenterDirOrder(t *testing.T) {
	repo := t.TempDir()
	// 装机布局：<repo>/runtime/bin/gaea-x-sidecar.exe + <repo>/home/storages/gaea-modelcenter/
	if err := os.MkdirAll(filepath.Join(repo, "runtime", "bin"), 0o755); err != nil {
		t.Fatal(err)
	}
	mc := filepath.Join(repo, "home", "storages", "gaea-modelcenter")
	if err := os.MkdirAll(mc, 0o755); err != nil {
		t.Fatal(err)
	}
	exe := filepath.Join(repo, "runtime", "bin", "gaea-cost-sidecar.exe")
	exeOf := func() (string, error) { return exe, nil }

	t.Run("显式 DSH_HOME 优先", func(t *testing.T) {
		env := map[string]string{"DSH_HOME": filepath.Join(repo, "elsewhere")}
		got := modelCenterDirFor(func(k string) string { return env[k] }, exeOf, os.Stat)
		if want := filepath.Join(repo, "elsewhere", "storages", "gaea-modelcenter"); got != want {
			t.Fatalf("got %q want %q", got, want)
		}
	})
	t.Run("DSH_HOME 被抹掉：按装机布局推", func(t *testing.T) {
		got := modelCenterDirFor(func(string) string { return "" }, exeOf, os.Stat)
		if got != mc {
			t.Fatalf("got %q want %q", got, mc)
		}
	})
	t.Run("显式目录变量次之", func(t *testing.T) {
		env := map[string]string{"GAEA_MODEL_CENTER_DIR": filepath.Join(repo, "custom-mc")}
		got := modelCenterDirFor(func(k string) string { return env[k] }, exeOf, os.Stat)
		if got != filepath.Join(repo, "custom-mc") {
			t.Fatalf("got %q", got)
		}
	})
	t.Run("布局推不出（测试二进制在临时目录）= 未配置", func(t *testing.T) {
		got := modelCenterDirFor(func(string) string { return "" }, func() (string, error) { return filepath.Join(t.TempDir(), "test.exe"), nil }, os.Stat)
		if got != "" {
			t.Fatalf("got %q want empty", got)
		}
	})
	t.Run("取不到可执行路径 = 未配置", func(t *testing.T) {
		got := modelCenterDirFor(func(string) string { return "" }, func() (string, error) { return "", errors.New("nope") }, os.Stat)
		if got != "" {
			t.Fatalf("got %q want empty", got)
		}
	})
}

func TestEngineForCapabilityUnboundIsQuiet(t *testing.T) {
	t.Setenv("DSH_HOME", filepath.Join(t.TempDir(), "no-such-home"))
	if _, _, _, ok := EngineForCapability("embed"); ok {
		t.Fatal("没有配置文件时应当如实回未绑定")
	}
	if _, ok := CapabilityBinding("embed"); ok {
		t.Fatal("没有配置文件时绑定应当不存在")
	}
}


// TestHomeDirFor（fbmy8k8yj9-0 配套）：数据家定位的三条口径——显式 DSH_HOME
// 优先、模型中心目录上两级、装机布局推（runtime/bin → home）。
func TestHomeDirFor(t *testing.T) {
	repo := t.TempDir()
	home := filepath.Join(repo, "home")
	mc := filepath.Join(home, "storages", "gaea-modelcenter")
	if err := os.MkdirAll(mc, 0o755); err != nil {
		t.Fatal(err)
	}
	exeOf := func() (string, error) { return filepath.Join(repo, "runtime", "bin", "sidecar.exe"), nil }

	t.Run("显式 DSH_HOME 优先", func(t *testing.T) {
		env := map[string]string{"DSH_HOME": filepath.Join(repo, "elsewhere")}
		if got := homeDirFor(func(k string) string { return env[k] }, exeOf, os.Stat); got != filepath.Join(repo, "elsewhere") {
			t.Fatalf("got %q", got)
		}
	})
	t.Run("模型中心目录上两级", func(t *testing.T) {
		env := map[string]string{"GAEA_MODEL_CENTER_DIR": mc}
		if got := homeDirFor(func(k string) string { return env[k] }, exeOf, os.Stat); got != filepath.Clean(home) {
			t.Fatalf("got %q want %q", got, filepath.Clean(home))
		}
	})
	t.Run("装机布局推", func(t *testing.T) {
		if got := homeDirFor(func(string) string { return "" }, exeOf, os.Stat); got != filepath.Clean(home) {
			t.Fatalf("got %q want %q", got, filepath.Clean(home))
		}
	})
	t.Run("推不出回空", func(t *testing.T) {
		empty := t.TempDir()
		if got := homeDirFor(func(string) string { return "" }, func() (string, error) { return filepath.Join(empty, "x.exe"), nil }, os.Stat); got != "" {
			t.Fatalf("got %q want \"\"", got)
		}
	})
}
