package config

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// TestSaveUnderHostLoaderWritesUserConfig 宿主接管加载（SetLoader，桌面端
// GaeaInit 同款）时，Save 必须写用户配置文件（2026-12-06 审计 GA7-01）。
// 此前 Save 按 CLI 口径找「来源文件」：cwd 有 gaea.toml 就写它，用户配置
// 不存在就新建 ./gaea.toml。桌面端只读 UserConfigPath——首装机第一次
// 「始终允许」/「永久此主机」/添加 MCP 会在安装目录落一个再也不读的
// gaea.toml，当前进程生效、重启即丢，之后的回写也再也到不了用户配置。
func TestSaveUnderHostLoaderWritesUserConfig(t *testing.T) {
	appdata := t.TempDir()
	t.Setenv("APPDATA", appdata)
	t.Setenv("XDG_CONFIG_HOME", appdata)
	t.Chdir(t.TempDir()) // cwd 无 gaea.toml、用户配置不存在：首装机形态
	SetLoader(func() (*Config, error) { return Default(), nil })
	t.Cleanup(func() { SetLoader(nil) })

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if err := cfg.AddPermissionRuleForSpace("", "allow", "write_file"); err != nil {
		t.Fatalf("AddPermissionRuleForSpace: %v", err)
	}
	if err := cfg.Save(); err != nil {
		t.Fatalf("Save: %v", err)
	}
	want := UserConfigPath()
	if want == "" {
		t.Fatal("测试需要可解析的用户配置目录")
	}
	b, err := os.ReadFile(want)
	if err != nil {
		t.Fatalf("回写没有落到用户配置 %s: %v", want, err)
	}
	if !strings.Contains(string(b), `"write_file"`) {
		t.Fatalf("用户配置里没有刚回写的规则:\n%s", b)
	}
	if _, err := os.Stat("gaea.toml"); !os.IsNotExist(err) {
		t.Fatalf("回写落到了 ./gaea.toml（桌面端不读这个文件）: err=%v", err)
	}

	// cwd 里即使躺着一个 gaea.toml（上次版本落下的死文件），宿主接管时照样
	// 写用户配置，不碰它。
	decoy := filepath.Join(".", "gaea.toml")
	if err := os.WriteFile(decoy, []byte("# decoy\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	cfg2, err := Load()
	if err != nil {
		t.Fatalf("Load #2: %v", err)
	}
	if err := cfg2.AddPermissionRuleForSpace("", "deny", "bash(rm -rf*)"); err != nil {
		t.Fatalf("AddPermissionRuleForSpace #2: %v", err)
	}
	if err := cfg2.Save(); err != nil {
		t.Fatalf("Save #2: %v", err)
	}
	if b, err := os.ReadFile(decoy); err != nil || string(b) != "# decoy\n" {
		t.Fatalf("cwd 的 gaea.toml 被改写: %q err=%v", b, err)
	}
	b, err = os.ReadFile(want)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(b), `"bash(rm -rf*)"`) {
		t.Fatalf("第二条规则没有落进用户配置:\n%s", b)
	}
}

// 宿主接管加载而用户配置目录取不到时，Save 必须报错——不能悄悄退回
// 写一个宿主不读的 ./gaea.toml。
func TestSaveUnderHostLoaderWithoutUserDirFails(t *testing.T) {
	for _, k := range []string{"APPDATA", "XDG_CONFIG_HOME", "HOME"} {
		t.Setenv(k, "")
	}
	if userConfigPath() != "" {
		t.Skip("本平台无法模拟用户配置目录不可用")
	}
	t.Chdir(t.TempDir())
	SetLoader(func() (*Config, error) { return Default(), nil })
	t.Cleanup(func() { SetLoader(nil) })

	if err := Default().Save(); err == nil {
		t.Fatal("用户配置目录不可用时 Save 应报错")
	}
	if _, err := os.Stat("gaea.toml"); !os.IsNotExist(err) {
		t.Fatalf("Save 退回写了 ./gaea.toml: err=%v", err)
	}
}
