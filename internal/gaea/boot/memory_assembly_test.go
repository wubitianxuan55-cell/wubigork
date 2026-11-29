package boot

// memory_assembly_test.go — 记忆会话的装配断言（2026-11-29 记忆体系从零重建·步 3
// 的验证面）：前缀进系统提示词且确定、板块 / 工作区 / 运行模式三层隔离、记忆
// 总开关、两件记忆工具的实例化注册与子代理禁写、记忆库的生命周期。
//
// hermetic：记忆根全部显式传临时目录；记忆库由测试注入（不带向量引擎），只有
// 生命周期用例让 boot 自开（检索后端指向不可达地址，快速失败）。mock provider
// 同 boot_test 纪律。

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/gaea/gaea/internal/gaea/agent"
	"github.com/gaea/gaea/internal/gaea/agent/testutil"
	"github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/control"
	"github.com/gaea/gaea/internal/gaea/db"
	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/mnemo"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/tool"
	"github.com/gaea/gaea/internal/gaea/tool/builtin"
)

// memBuildKindSeq 本文件独立单调序号（provider 注册表全局唯一性由前缀+序号保证）。
var memBuildKindSeq atomic.Int64

type memBuildOpts struct {
	store  *mnemo.Store // nil = 让 boot 自开
	board  string       // "" = 办公
	mode   string
	enable bool
	// unreachable 为 true 时把检索后端指向不可达地址（boot 自开记忆库的用例）。
	unreachable bool
}

// memTestBuild 以给定记忆参数装配一个引擎，返回控制器与其工具面。
func memTestBuild(t *testing.T, opts memBuildOpts, memUserDir, projDir string) (*control.Controller, map[string]tool.Tool) {
	t.Helper()
	kind := fmt.Sprintf("test-mock-mnemo-%d", memBuildKindSeq.Add(1))
	provider.Register(kind, func(cfg provider.Config) (provider.Provider, error) {
		return testutil.NewMock("mock"), nil
	})
	cfg := config.Default()
	cfg.DefaultModel = "mock"
	cfg.Providers = []config.ProviderEntry{{
		Name: "mock", Kind: kind, Model: "grok-3", ContextWindow: 1_000_000,
	}}
	cfg.Tools.Enabled = nil
	cfg.Sandbox.Bash = "off"
	cfg.Memory.Enabled = opts.enable
	if opts.unreachable {
		cfg.Retrieval.EmbedBaseURL = "http://127.0.0.1:1"
		cfg.Retrieval.RerankBaseURL = "http://127.0.0.1:1"
	}
	config.SetLoader(func() (*config.Config, error) { return cfg, nil })
	t.Cleanup(func() { config.SetLoader(nil) })

	ctrl, err := Build(context.Background(), Options{
		Model:         "mock",
		RequireKey:    false,
		Sink:          event.FuncSink(func(event.Event) {}),
		Stderr:        io.Discard,
		SessionDir:    filepath.Join(projDir, ".gaea", "sessions"),
		Cwd:           projDir,
		MemoryUserDir: memUserDir,
		MemoryMode:    opts.mode,
		MemoryBoard:   opts.board,
		MemoryStore:   opts.store,
	})
	if err != nil {
		t.Fatalf("Build(board=%q mode=%q): %v", opts.board, opts.mode, err)
	}
	t.Cleanup(ctrl.Close)
	// 会话检索（sessionquery）仍按脑目录持 Hephaestus.db 句柄：TempDir 清理前关池
	// （GetDatabase 按目录单例持句柄，Windows 锁文件）。
	t.Cleanup(func() { _ = db.CloseDatabase(memUserDir) })
	byName := make(map[string]tool.Tool)
	for _, tl := range ctrl.Tools() {
		byName[tl.Name()] = tl
	}
	return ctrl, byName
}

// memTestStore 开一个不带向量引擎的记忆库（临时根）。
func memTestStore(t *testing.T) *mnemo.Store {
	t.Helper()
	st, err := mnemo.Open(mnemo.Options{Root: t.TempDir()})
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })
	return st
}

func mustMkdir(t *testing.T, dir string) string {
	t.Helper()
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	return dir
}

func saveMem(t *testing.T, st *mnemo.Store, l mnemo.Loc, e mnemo.Entry) {
	t.Helper()
	if _, err := st.Save(context.Background(), l, e); err != nil {
		t.Fatalf("Save %q: %v", e.Name, err)
	}
}

func memTool(t *testing.T, faces map[string]tool.Tool, name string) tool.Tool {
	t.Helper()
	tl, ok := faces[name]
	if !ok {
		t.Fatalf("装配缺 %s（工具面：%v）", name, faceNames(faces))
	}
	return tl
}

func faceNames(faces map[string]tool.Tool) []string {
	out := make([]string, 0, len(faces))
	for n := range faces {
		out = append(out, n)
	}
	return out
}

func TestBuildMemoryPrefixInSystemPrompt(t *testing.T) {
	home := t.TempDir()
	proj := mustMkdir(t, filepath.Join(home, "office"))
	brain := mustMkdir(t, filepath.Join(home, "brain"))
	st := memTestStore(t)
	ws := mnemo.Loc{Board: mnemo.BoardOffice, Dir: mnemo.WorkspaceKey(proj)}
	saveMem(t, st, ws, mnemo.Entry{Name: "export-format", Title: "交付格式", Summary: "交付文件一律导出 PDF", Body: "交付文件一律导出 PDF，不要 Word。", Type: mnemo.TypeProject})
	saveMem(t, st, ws, mnemo.Entry{Name: "self-check", Title: "交付前自检", Summary: "交付前先自检", Body: "交付前先跑一遍自检，再发给用户。", Type: mnemo.TypeFeedback, Pinned: true})
	saveMem(t, st, mnemo.Loc{Board: mnemo.BoardOffice}, mnemo.Entry{Name: "board-rule", Title: "板块级规矩", Summary: "本板块都遵守", Body: "板块级正文。", Type: mnemo.TypeProject})
	if err := os.WriteFile(filepath.Join(proj, "AGENTS.md"), []byte("# 项目规则\n\n交付前先核对清单。\n"), 0o644); err != nil {
		t.Fatal(err)
	}

	opts := memBuildOpts{store: st, enable: true}
	ctrl, _ := memTestBuild(t, opts, brain, proj)
	prompt := ctrl.SystemPrompt()
	prefix := ctrl.Memory().Prefix()
	if prefix == "" || !strings.Contains(prompt, prefix) {
		t.Fatalf("系统提示词应原样含记忆前缀块。\n前缀：%s\n提示词尾部：%s", prefix, tail(prompt, 600))
	}
	for _, want := range []string{"# Memory", "AGENTS.md", "交付前先核对清单", "【固化记忆】", "交付前先跑一遍自检", "[MEM:self-check]", "## 记忆索引", "export-format.md", "board-rule.md"} {
		if !strings.Contains(prompt, want) {
			t.Errorf("系统提示词应含 %q", want)
		}
	}
	// 固化条目正文已进前缀，不再在索引里重复列一遍；前缀不含时间戳。
	if strings.Count(prompt, "[MEM:self-check]") != 1 || strings.Contains(prefix, "2026-") {
		t.Errorf("同一批记忆只列一遍、前缀不含时间戳：%s", prefix)
	}
	// 记忆前缀在技能索引之前（与旧注入位次一致）。
	if i, j := strings.Index(prompt, "## 记忆索引"), strings.Index(prompt, "## Skills"); j >= 0 && i > j {
		t.Errorf("记忆索引应在技能索引之前（i=%d j=%d）", i, j)
	}

	// 确定性：同一份数据装配两次，系统提示词逐字节相同。
	ctrl2, _ := memTestBuild(t, opts, brain, proj)
	if ctrl2.SystemPrompt() != prompt {
		t.Errorf("同数据两次装配的系统提示词应逐字节相同")
	}
	// 召回与触达不翻动前缀：会话视图的前缀是冻结值。
	if _, err := memTool(t, toolFace(ctrl), "memory_search").Execute(context.Background(), json.RawMessage(`{"name":"export-format"}`)); err != nil {
		t.Fatal(err)
	}
	ctrl.Compose("交付文件导出什么格式")
	if ctrl.Memory().Prefix() != prefix || ctrl.SystemPrompt() != prompt {
		t.Error("召回与按名读取不应改前缀与系统提示词")
	}
}

func toolFace(ctrl *control.Controller) map[string]tool.Tool {
	out := map[string]tool.Tool{}
	for _, tl := range ctrl.Tools() {
		out[tl.Name()] = tl
	}
	return out
}

func tail(s string, n int) string {
	if len(s) > n {
		cut := len(s) - n
		for cut < len(s) && s[cut]&0xC0 == 0x80 {
			cut++
		}
		return s[cut:]
	}
	return s
}

func TestBuildMemoryBoardIsolation(t *testing.T) {
	home := t.TempDir()
	st := memTestStore(t)
	officeProj := mustMkdir(t, filepath.Join(home, "office"))
	novelProj := mustMkdir(t, filepath.Join(home, "novel"))
	officeBrain := mustMkdir(t, filepath.Join(home, "brain-office"))
	novelBrain := mustMkdir(t, filepath.Join(home, "brain-novel"))

	office, officeFace := memTestBuild(t, memBuildOpts{store: st, enable: true}, officeBrain, officeProj)
	novel, novelFace := memTestBuild(t, memBuildOpts{store: st, board: mnemo.BoardWenxue, enable: true}, novelBrain, novelProj)

	if _, err := memTool(t, officeFace, "remember").Execute(context.Background(), json.RawMessage(
		`{"name":"office-only","description":"办公专属约束","body":"办公专属约束的正文。","type":"project"}`)); err != nil {
		t.Fatalf("办公 remember: %v", err)
	}
	if _, err := memTool(t, novelFace, "remember").Execute(context.Background(), json.RawMessage(
		`{"name":"novel-only","description":"文学专属设定","body":"文学专属设定的正文。","type":"project"}`)); err != nil {
		t.Fatalf("文学 remember: %v", err)
	}
	// 文件各落各的板块目录；板块键空 = 办公。
	if _, err := os.Stat(filepath.Join(st.Root(), "office", mnemo.WorkspaceKey(officeProj), "office-only.md")); err != nil {
		t.Errorf("办公条目应落 office/<工作区键>：%v", err)
	}
	if _, err := os.Stat(filepath.Join(st.Root(), "wenxue", mnemo.WorkspaceKey(novelProj), "novel-only.md")); err != nil {
		t.Errorf("文学条目应落 wenxue/<工作区键>：%v", err)
	}
	if office.Memory().Board() != mnemo.BoardOffice || novel.Memory().Board() != mnemo.BoardWenxue {
		t.Errorf("板块键：office=%q novel=%q", office.Memory().Board(), novel.Memory().Board())
	}
	// 互不可见：前缀、检索、按名读三向。
	assertBlind(t, "文学引擎", novelFace, novel.Memory().Prefix(), "office-only", "办公专属约束")
	assertBlind(t, "办公引擎", officeFace, office.Memory().Prefix(), "novel-only", "文学专属设定")
	// 自己的看得见：会话中途写入的条目立刻可按名读；下一场会话才并入前缀。
	for name, c := range map[string]*control.Controller{"office-only": office, "novel-only": novel} {
		if _, ok := c.Memory().Get(name); !ok {
			t.Errorf("写入后本引擎应能按名读到 %s", name)
		}
		if strings.Contains(c.Memory().Prefix(), name) {
			t.Errorf("%s 是会话中途写入的，前缀应不变（下一场会话才并入）", name)
		}
	}
	office2, _ := memTestBuild(t, memBuildOpts{store: st, enable: true}, officeBrain, officeProj)
	novel2, _ := memTestBuild(t, memBuildOpts{store: st, board: mnemo.BoardWenxue, enable: true}, novelBrain, novelProj)
	if !strings.Contains(office2.Memory().Prefix(), "office-only") || strings.Contains(office2.Memory().Prefix(), "novel-only") {
		t.Errorf("重新装配后办公前缀应只含自己的条目：%s", office2.Memory().Prefix())
	}
	if !strings.Contains(novel2.Memory().Prefix(), "novel-only") || strings.Contains(novel2.Memory().Prefix(), "office-only") {
		t.Errorf("重新装配后文学前缀应只含自己的条目：%s", novel2.Memory().Prefix())
	}
}

// assertBlind 断言一个引擎对某条记忆三向不可见（前缀 / 检索 / 按名读）。
func assertBlind(t *testing.T, who string, faces map[string]tool.Tool, prefix, name, query string) {
	t.Helper()
	ctx := context.Background()
	if strings.Contains(prefix, name) {
		t.Errorf("%s 的前缀不应含 %s", who, name)
	}
	out, err := memTool(t, faces, "memory_search").Execute(ctx, json.RawMessage(mapJSON(t, "query", query)))
	if err != nil || strings.Contains(out, name) {
		t.Errorf("%s 不应检索到 %s：%q %v", who, name, out, err)
	}
	if _, err := memTool(t, faces, "memory_search").Execute(ctx, json.RawMessage(mapJSON(t, "name", name))); err == nil {
		t.Errorf("%s 不应读得到 %s", who, name)
	}
}

func mapJSON(t *testing.T, kv ...string) string {
	t.Helper()
	m := map[string]string{}
	for i := 0; i+1 < len(kv); i += 2 {
		m[kv[i]] = kv[i+1]
	}
	b, err := json.Marshal(m)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func TestBuildMemoryWorkspaceIsolation(t *testing.T) {
	home := t.TempDir()
	st := memTestStore(t)
	brain := mustMkdir(t, filepath.Join(home, "brain"))
	projA := mustMkdir(t, filepath.Join(home, "proj-a"))
	projB := mustMkdir(t, filepath.Join(home, "proj-b"))
	saveMem(t, st, mnemo.Loc{Board: mnemo.BoardOffice, Dir: mnemo.WorkspaceKey(projA)}, mnemo.Entry{
		Name: "proj-a-secret", Title: "甲项目约束", Summary: "甲项目的专属约束正文", Body: "甲项目的专属约束正文。", Type: mnemo.TypeProject})
	saveMem(t, st, mnemo.Loc{Board: mnemo.BoardOffice}, mnemo.Entry{
		Name: "board-wide", Title: "板块通用", Summary: "本板块全部工作区都生效", Body: "板块级正文。", Type: mnemo.TypeUser})

	a, aFace := memTestBuild(t, memBuildOpts{store: st, enable: true}, brain, projA)
	b, bFace := memTestBuild(t, memBuildOpts{store: st, enable: true}, brain, projB)
	assertBlind(t, "乙工作区引擎", bFace, b.Memory().Prefix(), "proj-a-secret", "甲项目的专属约束")
	for _, c := range []*control.Controller{a, b} {
		if !strings.Contains(c.Memory().Prefix(), "board-wide") {
			t.Errorf("板块级条目应对本板块所有工作区可见：%s", c.Memory().Prefix())
		}
	}
	if !strings.Contains(a.Memory().Prefix(), "proj-a-secret") {
		t.Errorf("甲工作区引擎应看到自己的条目")
	}
	// 甲工作区的 remember 默认落自己的工作区目录。
	if _, err := memTool(t, aFace, "remember").Execute(context.Background(), json.RawMessage(
		`{"name":"proj-a-new","description":"甲工作区新存","body":"正文。","type":"project"}`)); err != nil {
		t.Fatal(err)
	}
	assertBlind(t, "乙工作区引擎", bFace, "", "proj-a-new", "甲工作区新存")
}

func TestBuildMemoryModeIsolation(t *testing.T) {
	home := t.TempDir()
	st := memTestStore(t)
	brain := mustMkdir(t, filepath.Join(home, "brain"))
	proj := mustMkdir(t, filepath.Join(home, "office"))
	ws := mnemo.Loc{Board: mnemo.BoardOffice, Dir: mnemo.WorkspaceKey(proj)}
	saveMem(t, st, ws, mnemo.Entry{Name: "general-fact", Title: "通用条目", Summary: "通用", Body: "b"})
	saveMem(t, st, ws, mnemo.Entry{Name: "cost-fact", Title: "造价条目", Summary: "造价", Body: "b", Mode: "cost"})
	saveMem(t, st, ws, mnemo.Entry{Name: "proposal-fact", Title: "方案条目", Summary: "方案", Body: "b", Mode: "proposal"})

	// 模式维度未启用（""）与标准档同口径：只看通用条目（mnemo.NormalizeMode）。
	cases := []struct {
		mode     string
		has      []string
		lacks    []string
		modeTags int
	}{
		{"", []string{"general-fact"}, []string{"cost-fact", "proposal-fact"}, 0},
		{"standard", []string{"general-fact"}, []string{"cost-fact", "proposal-fact"}, 0},
		{"cost", []string{"general-fact", "cost-fact"}, []string{"proposal-fact"}, 1},
		{"proposal", []string{"general-fact", "proposal-fact"}, []string{"cost-fact"}, 1},
	}
	for _, c := range cases {
		ctrl, _ := memTestBuild(t, memBuildOpts{store: st, enable: true, mode: c.mode}, brain, proj)
		prefix := ctrl.Memory().Prefix()
		for _, want := range c.has {
			if !strings.Contains(prefix, want+".md)") {
				t.Errorf("mode=%q 前缀缺 %s：%s", c.mode, want, prefix)
			}
		}
		for _, ban := range c.lacks {
			if strings.Contains(prefix, ban) {
				t.Errorf("mode=%q 前缀不该含 %s：%s", c.mode, ban, prefix)
			}
		}
		if got := strings.Count(prefix, "〔"); got != c.modeTags {
			t.Errorf("mode=%q 前缀模式标签数 = %d, want %d：%s", c.mode, got, c.modeTags, prefix)
		}
		if c.mode == "cost" && !strings.Contains(prefix, "— 造价〔造价〕") {
			t.Errorf("造价档索引应给造价条目打「造价」标签：%s", prefix)
		}
		prompt := ctrl.SystemPrompt()
		if strings.Contains(prompt, "【工作记忆晨报】") || strings.Contains(prompt, "## Project fact sheet") {
			t.Errorf("mode=%q 系统提示词不该再注入晨报块/项目事实单", c.mode)
		}
		// 索引行形如 [cost-fact](cost-fact.md)：按链接形态计数——可见的档恰好一次，
		// 不可见的档零次。
		if n := strings.Count(prompt, "(cost-fact.md)"); (c.mode == "cost" && n != 1) || (c.mode != "cost" && n != 0) {
			t.Errorf("mode=%q 系统提示词里 cost-fact 应出现 %d 次，实际 %d", c.mode, map[string]int{"cost": 1}[c.mode], n)
		}
	}
}

// TestBuildRememberStampsMode 造价档引擎里 remember 存的项目记忆默认归造价；
// 方案档装配读不到那条；退役的三个记忆工具不再单独注册。
func TestBuildRememberStampsMode(t *testing.T) {
	home := t.TempDir()
	st := memTestStore(t)
	brain := mustMkdir(t, filepath.Join(home, "brain"))
	proj := mustMkdir(t, filepath.Join(home, "office"))
	ctrl, faces := memTestBuild(t, memBuildOpts{store: st, enable: true, mode: "cost"}, brain, proj)
	remember := memTool(t, faces, "remember")
	if _, err := remember.Execute(context.Background(), json.RawMessage(
		`{"name":"cost-rule","description":"取费规矩","body":"管理费 5%","type":"project"}`)); err != nil {
		t.Fatalf("remember: %v", err)
	}
	if e, ok := ctrl.Memory().Get("cost-rule"); !ok || e.Mode != "cost" {
		t.Fatalf("造价档存的项目记忆应归造价，得到 ok=%v mode=%q", ok, e.Mode)
	}
	proposal, proposalFace := memTestBuild(t, memBuildOpts{store: st, enable: true, mode: "proposal"}, brain, proj)
	assertBlind(t, "方案档引擎", proposalFace, proposal.Memory().Prefix(), "cost-rule", "取费规矩 管理费")
	for _, gone := range []string{"forget", "memory_get", "promote_session_facts"} {
		if _, ok := proposalFace[gone]; ok {
			t.Errorf("%s 已并入 remember / memory_search，不应再单独注册", gone)
		}
	}
}

func TestBuildMemoryToolsAreEngineInstances(t *testing.T) {
	home := t.TempDir()
	st := memTestStore(t)
	brain := mustMkdir(t, filepath.Join(home, "brain"))
	proj := mustMkdir(t, filepath.Join(home, "office"))
	ctrl, faces := memTestBuild(t, memBuildOpts{store: st, enable: true}, brain, proj)
	remember := memTool(t, faces, "remember")
	search := memTool(t, faces, "memory_search")
	if _, ok := remember.(*builtin.Remember); !ok {
		t.Errorf("remember 应是绑定本引擎会话的 *builtin.Remember，得到 %T", remember)
	}
	if _, ok := search.(*builtin.MemorySearch); !ok {
		t.Errorf("memory_search 应是绑定本引擎会话的 *builtin.MemorySearch，得到 %T", search)
	}
	if tool.IsPersistWrite(search) || !search.ReadOnly() {
		t.Error("memory_search 应是只读工具")
	}
	if !tool.IsPersistWrite(remember) {
		t.Error("remember 应标记为持久化写入")
	}
	// 两个引擎各自的工具实例不是同一个：双引擎不串仓。
	_, faces2 := memTestBuild(t, memBuildOpts{store: st, board: mnemo.BoardWenxue, enable: true}, brain, proj)
	if memTool(t, faces2, "memory_search") == search || memTool(t, faces2, "remember") == remember {
		t.Error("另一台引擎应持有自己的记忆工具实例")
	}
	// 子代理拿不到 remember（持久化写入），但拿得到 memory_search。
	reg := tool.NewRegistry()
	for _, tl := range ctrl.Tools() {
		reg.Add(tl)
	}
	sub := agent.FilterRegistry(reg, nil, agent.SubagentMetaTools()...)
	if _, ok := sub.Get("remember"); ok {
		t.Error("子代理注册表不应包含 remember")
	}
	if _, ok := sub.Get("memory_search"); !ok {
		t.Error("子代理注册表应保留 memory_search")
	}
}

func TestBuildMemoryDisabled(t *testing.T) {
	home := t.TempDir()
	st := memTestStore(t)
	brain := mustMkdir(t, filepath.Join(home, "brain"))
	proj := mustMkdir(t, filepath.Join(home, "office"))
	saveMem(t, st, mnemo.Loc{Board: mnemo.BoardOffice}, mnemo.Entry{Name: "some-fact", Title: "在用条目", Summary: "在用条目", Body: "正文。", Type: mnemo.TypeProject})
	ctrl, faces := memTestBuild(t, memBuildOpts{store: st, enable: false}, brain, proj)
	if ctrl.Memory() != nil {
		t.Error("记忆总开关关闭时控制器不应持有记忆会话")
	}
	prompt := ctrl.SystemPrompt()
	if strings.Contains(prompt, "# Memory") || strings.Contains(prompt, "some-fact") {
		t.Errorf("记忆关闭时系统提示词不应含记忆：%s", tail(prompt, 400))
	}
	for _, gone := range []string{"remember", "memory_search"} {
		if _, ok := faces[gone]; ok {
			t.Errorf("记忆关闭时不应装配 %s", gone)
		}
	}
	if got := ctrl.Compose("some-fact"); got != "some-fact" {
		t.Errorf("记忆关闭时不应召回：%q", got)
	}
	// 重新打开后的新装配即恢复。
	on, _ := memTestBuild(t, memBuildOpts{store: st, enable: true}, brain, proj)
	if !strings.Contains(on.SystemPrompt(), "some-fact") {
		t.Error("重新开启后下一次装配应恢复注入")
	}
}

func TestBuildMemoryStoreLifecycle(t *testing.T) {
	home := t.TempDir()
	brain := mustMkdir(t, filepath.Join(home, "brain"))
	proj := mustMkdir(t, filepath.Join(home, "office"))

	// 注入的记忆库：控制器关闭后仍可用（归注入方所有）。
	st := memTestStore(t)
	ctrl, _ := memTestBuild(t, memBuildOpts{store: st, enable: true}, brain, proj)
	ctrl.Close()
	if ctrl.Memory().Root() != st.Root() {
		t.Errorf("会话应挂在注入的记忆库上：%s != %s", ctrl.Memory().Root(), st.Root())
	}
	if es, err := st.List(mnemo.Filter{Board: mnemo.BoardOffice, Status: mnemo.StatusAll}); err != nil || len(es) != 0 {
		t.Errorf("控制器关闭后注入的记忆库应仍可用：%v %v", es, err)
	}

	// 自开：根落 <脑目录>\memory，随控制器关闭（关闭后临时目录可整删——
	// Windows 上索引库句柄不关就删不掉）。
	selfBrain := mustMkdir(t, filepath.Join(home, "self-brain"))
	ctrl2, _ := memTestBuild(t, memBuildOpts{enable: true, unreachable: true}, selfBrain, proj)
	if ctrl2.Memory() == nil || ctrl2.Memory().Root() != filepath.Join(selfBrain, "memory") {
		t.Fatalf("没注入记忆库时 boot 应自开并落在 <脑目录>\\memory：%v", ctrl2.Memory())
	}
	remember, _ := toolFace(ctrl2)["remember"]
	if remember == nil {
		t.Fatal("自开记忆库的引擎也应装配 remember")
	}
	if _, err := remember.Execute(context.Background(), json.RawMessage(
		`{"name":"self-store","description":"自开库探针","body":"正文。","type":"project"}`)); err != nil {
		t.Fatalf("remember: %v", err)
	}
	if _, err := os.Stat(filepath.Join(selfBrain, "memory", "office", mnemo.WorkspaceKey(proj), "self-store.md")); err != nil {
		t.Errorf("自开库的条目应落在 <脑目录>\\memory 下：%v", err)
	}
	ctrl2.Close()
	// 注入的库最后关；自开的已随控制器关闭——它的记忆根（含索引库）整目录可删。
	// （脑目录下的 Hephaestus.db 归会话检索的连接池，由清理钩子关，不在此断言。）
	_ = st.Close()
	if err := os.RemoveAll(filepath.Join(selfBrain, "memory")); err != nil {
		t.Errorf("控制器关闭后自开的记忆库句柄应已释放：%v", err)
	}
	// 未知板块键在装配期报错（不静默落到别的板块）。
	if _, _, err := openMemorySession(context.Background(), &config.Config{Memory: config.MemoryConfig{Enabled: true}}, Options{MemoryBoard: "nope"}, home, proj); err == nil {
		t.Error("未知板块键应报错")
	}
	// 记忆总开关关闭：不开会话、也不开库（临时目录保持原样）。
	offBrain := mustMkdir(t, filepath.Join(home, "off-brain"))
	se, own, err := openMemorySession(context.Background(), &config.Config{Memory: config.MemoryConfig{Enabled: false}}, Options{}, offBrain, proj)
	if se != nil || own || err != nil {
		t.Errorf("记忆关闭时应返回 nil 会话：%v %v %v", se, own, err)
	}
	if entries, _ := os.ReadDir(offBrain); len(entries) != 0 {
		t.Errorf("记忆关闭时不应落任何文件：%v", entries)
	}
}
