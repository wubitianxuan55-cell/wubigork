package app

// wenxue_chat_test.go — 图文会话态绑定最小测试面（2026-11-17 审查批4；此前
// wenxue_chat.go 747 行零测试）。复用死锁回归 harness（真实 Build，hermetic
// 脑目录+临时书根），覆盖：未选书拒新会话/建书后新会话/会话清单/历史空态/
// Rewind 桩诚实报错/命令清单非空/元数据形态。

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	ai "github.com/gaea/gaea/internal/ai"
	"github.com/gaea/gaea/internal/config"
	"github.com/gaea/gaea/internal/gaea/db"
	"github.com/gaea/gaea/internal/gaea/provider/bridge"

	gaeaConfig "github.com/gaea/gaea/internal/gaea/config"
)

func TestWenxueChatSessionBindingSmoke(t *testing.T) {
	// 图文脑目录隔离（同 wenxue_reload_deadlock_test.go：句柄不关=TempDir 清理失败）。
	prevBrain := wenxueBrainDirOverride
	wenxueBrainDirOverride = t.TempDir()
	brainDir := wenxueBrainDirOverride
	t.Cleanup(func() {
		wenxueBrainDirOverride = prevBrain
		db.CloseDatabase(brainDir)
	})

	cfg := gaeaConfig.Default()
	cfg.DefaultModel = "gaea"
	cfg.Providers = []gaeaConfig.ProviderEntry{{Name: "gaea", Kind: "wubigrok", Model: "", ContextWindow: 1_000_000}}
	cfg.Tools.Enabled = nil
	cfg.Sandbox.Bash = "off"
	gaeaConfig.SetLoader(func() (*gaeaConfig.Config, error) { return cfg, nil })
	t.Cleanup(func() { gaeaConfig.SetLoader(nil) })
	bridge.SetClient(ai.NewClient(config.Load()))
	t.Cleanup(func() { bridge.SetClient(nil) })

	a := &App{core: &core{cfg: config.Load()}}
	a.ctx = context.Background()
	t.Setenv("GAEA_TUWEN_ROOT", t.TempDir())
	t.Cleanup(func() {
		wx.mu.Lock()
		old := wx.ctrl
		wx.ctrl = nil
		wx.mu.Unlock()
		if old != nil {
			old.Close()
		}
	})

	if err := a.WenxueEngineInit(); err != nil {
		t.Fatalf("图文引擎首建失败: %v", err)
	}

	// 未选书：NewSession 诚实拒绝（wenxue_workspace.go 根守卫）。
	if err := a.WenxueNewSession(); err == nil || !strings.Contains(err.Error(), "小说") {
		t.Fatalf("未选书新建会话应被拒，got %v", err)
	}

	// 建书（自动切换工作空间）→ 新会话放行。
	if _, err := a.WenxueCreateNovel("围炉夜话", ""); err != nil {
		t.Fatalf("WenxueCreateNovel: %v", err)
	}
	if err := a.WenxueNewSession(); err != nil {
		t.Fatalf("选书后新建会话失败: %v", err)
	}

	// 会话清单含新建会话；历史只含引擎开场（无用户回合）。
	sessions := a.WenxueListSessions()
	if len(sessions) != 1 {
		t.Fatalf("会话清单 = %d 条, want 1", len(sessions))
	}
	for _, m := range a.WenxueHistory() {
		if m.Role == "user" {
			t.Fatalf("新会话不应有用户回合: %+v", m)
		}
	}

	// 运行态诚实 false；元数据工作区锚小说目录。
	if a.WenxueRunning() {
		t.Fatal("初始应非运行态")
	}
	if got := a.WenxuePendingDeniedActions(); len(got) != 0 {
		t.Fatalf("新图文引擎待追认账本应为空，got %+v", got)
	}
	a.WenxueApproveWithReason("missing", "deny", "测试理由")
	a.WenxueApproveDenied("missing")
	meta := a.WenxueMeta()
	if !strings.HasSuffix(strings.ReplaceAll(meta.Cwd, `\`, "/"), "/围炉夜话") {
		t.Fatalf("Meta.Cwd 应锚当前小说目录，got %q", meta.Cwd)
	}

	// Rewind scope 桩：诚实报错（错误文案指引替代路径）。
	done := make(chan error, 1)
	go func() { done <- a.WenxueRewind(1, "code") }()
	select {
	case err := <-done:
		if err == nil || !strings.Contains(err.Error(), "暂未支持") {
			t.Fatalf("Rewind code 桩应给出诚实错误，got %v", err)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("WenxueRewind 10s 未返回")
	}

	// 命令清单非空（任务模板/快捷命令在位）。
	if len(a.WenxueCommands()) == 0 {
		t.Fatal("WenxueCommands 不应为空")
	}
}

// TestWenxueRunning_IncludesSendPreflight 锁死 2026-11-24 假停止根因：
// WenxueSend 在本地引擎预检/冷启动期间尚未进入 ctrl.Send，WenxueRunning 仍须
// 报 true，不能让前端 30s watchdog 把正在启动的回合本地取消。
func TestWenxueRunning_IncludesSendPreflight(t *testing.T) {
	orig := wx
	wx = &wenxueRuntime{wire: newGaeaEventForwarder()}
	t.Cleanup(func() { wx = orig })

	a := &App{}
	if a.WenxueRunning() {
		t.Fatal("未发送时应为 false")
	}
	done := beginWenxueSend()
	if !a.WenxueRunning() {
		t.Fatal("发送预检在途时 WenxueRunning 应为 true")
	}
	done()
	if a.WenxueRunning() {
		t.Fatal("发送结束且 ctrl 空闲时应恢复 false")
	}
	done() // 幂等：defer/错误路径重复调用不得把在途计数减穿
	if got := wx.sends; got != 0 {
		t.Fatalf("sends = %d, want 0", got)
	}
}

// TestWenxueContextInsightsAnchorsWenxueSessions 洞察锚回归（2026-12-10
// 「洞察标签页是假的」根修）：文学洞察聚合的必须是**图文**会话目录族，
// 不是办公 cwd 的会话（此前直接委托 GaeaContextInsights，文学页展示
// 办公数据）。种子：书目录下一条最小会话（session 行 + gaea-log 行），
// 断言 folds 恰含该会话。
func TestWenxueContextInsightsAnchorsWenxueSessions(t *testing.T) {
	root := t.TempDir()
	t.Setenv("GAEA_TUWEN_ROOT", root)
	book := filepath.Join(root, "雾港来信")
	sessDir := filepath.Join(book, ".gaea", "sessions")
	if err := os.MkdirAll(sessDir, 0o755); err != nil {
		t.Fatal(err)
	}
	id := "20261210-000000-test"
	if err := os.WriteFile(filepath.Join(sessDir, id+".jsonl"),
		[]byte("{\"role\":\"user\",\"content\":\"文学会话种子\"}\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	logRows := "{\"seq\":1,\"ts\":1796830139,\"kind\":\"turn_started\",\"space\":\"work\",\"payload\":{\"trigger\":\"user\"}}\n" +
		"{\"seq\":2,\"ts\":1796830139,\"kind\":\"request_header\",\"space\":\"work\",\"payload\":{\"model\":\"test-model\"}}\n" +
		"{\"seq\":3,\"ts\":1796830140,\"kind\":\"user_message\",\"space\":\"work\",\"payload\":{\"content\":\"文学会话种子\"}}\n" +
		"{\"seq\":4,\"ts\":1796830150,\"kind\":\"turn_done\",\"space\":\"work\",\"payload\":{}}\n"
	if err := os.WriteFile(filepath.Join(sessDir, id+".gaea-log.jsonl"), []byte(logRows), 0o644); err != nil {
		t.Fatal(err)
	}
	wenxueWorkspaceOverride = book
	t.Cleanup(func() { wenxueWorkspaceOverride = "" })

	a := &App{}
	ins, err := a.WenxueContextInsights("all", false)
	if err != nil {
		t.Fatalf("WenxueContextInsights: %v", err)
	}
	if len(ins.Sessions) != 1 {
		t.Fatalf("文学洞察应恰含 1 个书内会话，got %d: %+v", len(ins.Sessions), ins.Sessions)
	}
	got := ins.Sessions[0].Path
	want := filepath.Join(sessDir, id+".jsonl")
	if got != want {
		t.Fatalf("洞察应锚书内会话 %s，got %s", want, got)
	}
}
