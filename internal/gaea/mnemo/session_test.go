package mnemo

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestPrefixDeterministic(t *testing.T) {
	ctx := context.Background()
	emb := &fakeEmbedder{avail: true}
	s := newTestStore(t, emb, &fakeReranker{avail: true})
	wsPath := t.TempDir()
	l := Loc{Board: BoardOffice, Dir: WorkspaceKey(wsPath)}
	board := Loc{Board: BoardOffice}
	mustSave(t, s, l, sampleEntry("zz-last", "后写的", "摘要乙", "正文乙"))
	mustSave(t, s, board, sampleEntry("board-rule", "板块级", "摘要板", "正文板"))
	mustSave(t, s, l, sampleEntry("aa-first", "先写的", "摘要甲", "正文甲"))
	mustSave(t, s, l, Entry{Name: "pinned-one", Title: "固化条", Summary: "摘要固", Body: "固化正文内容", Type: TypeFeedback, Pinned: true})
	mustSave(t, s, l, Entry{Name: "cost-only", Title: "造价专属", Summary: "摘要造", Body: "正文造", Mode: "cost"})

	sc := Scope{Board: BoardOffice, Workspace: wsPath}
	se := openSession(t, s, sc)
	p1 := se.Prefix()
	if p1 == "" || !strings.HasPrefix(p1, "# Memory\n\n") {
		t.Fatalf("前缀形态不对：%q", p1)
	}
	if strings.Contains(p1, "2026-") || strings.Contains(p1, "cost-only") {
		t.Errorf("前缀不应含时间戳，也不应含别的模式的条目：%s", p1)
	}
	// 索引按名称升序，与写入顺序无关。
	if strings.Index(p1, "aa-first") > strings.Index(p1, "zz-last") || !strings.Contains(p1, "board-rule") {
		t.Errorf("索引应按名称升序：%s", p1)
	}

	// 触达、召回、刷新都不翻动前缀。
	se.Touch([]string{"aa-first", "zz-last"})
	se.Recall(ctx, "正文甲")
	if err := se.Refresh(); err != nil {
		t.Fatal(err)
	}
	if se.Prefix() != p1 {
		t.Error("触达 / 召回 / 刷新后前缀应逐字节不变")
	}
	// 会话中途新增：前缀不变，新条目立即可读、可召回。
	mustSave(t, s, l, sampleEntry("mm-mid", "会话中途存的", "摘要新", "会话中途新增的正文"))
	_ = se.Refresh()
	if se.Prefix() != p1 {
		t.Error("会话中途新增不应改前缀")
	}
	if _, ok := se.Get("mm-mid"); !ok {
		t.Error("会话中途新增的条目应可按名读取")
	}
	if block := se.Recall(ctx, "会话中途新增的正文"); !strings.Contains(block, "[MEM:mm-mid]") {
		t.Errorf("会话中途新增的条目应可召回：%q", block)
	}

	// 下一场会话才把新条目并入前缀。
	p2 := openSession(t, s, sc).Prefix()
	if p2 == p1 || !strings.Contains(p2, "mm-mid") {
		t.Error("重新开会话后前缀应并入新条目")
	}
	// 同一份数据换一个 Store 实例再装配：逐字节相同。
	root := s.Root()
	_ = s.Close()
	s2, err := Open(Options{Root: root, Embedder: emb, EmbedModel: "fake", Reranker: &fakeReranker{avail: true}, Now: testClock()})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = s2.Close() })
	if p3 := openSession(t, s2, sc).Prefix(); p3 != p2 {
		t.Errorf("同数据两次装配应逐字节相同：\n%s\n---\n%s", p2, p3)
	}
	// 没有任何记忆也没有规则文档：零注入，前缀是空串。
	empty := openSession(t, s2, Scope{Board: BoardHuimeng, Workspace: wsPath})
	if empty.Prefix() != "" || empty.Recall(ctx, "随便") != "" {
		t.Error("没有记忆时前缀与召回都应为空串")
	}
}

func TestSessionModeVisibility(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t, nil, nil)
	wsPath := t.TempDir()
	l := Loc{Board: BoardOffice, Dir: WorkspaceKey(wsPath)}
	mustSave(t, s, l, sampleEntry("general", "通用", "通用摘要", "通用正文"))
	mustSave(t, s, l, Entry{Name: "cost-only", Title: "造价", Summary: "造价摘要", Body: "造价正文", Mode: "cost"})
	mustSave(t, s, l, Entry{Name: "proposal-only", Title: "方案", Summary: "方案摘要", Body: "方案正文", Mode: "proposal"})

	names := func(sc Scope) string {
		var out []string
		for _, e := range openSession(t, s, sc).Visible() {
			out = append(out, e.Name)
		}
		return strings.Join(out, ",")
	}
	cases := []struct {
		mode string
		want string
	}{
		{"", "general"},
		{ModeStandard, "general"},
		{"cost", "cost-only,general"},
		{"proposal", "general,proposal-only"},
	}
	for _, c := range cases {
		sc := Scope{Board: BoardOffice, Workspace: wsPath, Mode: c.mode}
		if got := names(sc); got != c.want {
			t.Errorf("模式 %q 可见集 = %q，want %q", sc.Mode, got, c.want)
		}
		prefix := openSession(t, s, sc).Prefix()
		if strings.Contains(prefix, "proposal-only") != (sc.Mode == "proposal") || strings.Contains(prefix, "cost-only") != (sc.Mode == "cost") {
			t.Errorf("模式 %q 的前缀索引不对：%s", sc.Mode, prefix)
		}
		// 检索与按名读同样只在本模式可见的范围内。
		se := openSession(t, s, sc)
		if hits, _ := se.Search(ctx, "方案正文", 5); (len(hits) > 0) != (sc.Mode == "proposal") {
			t.Errorf("模式 %q 不应检索到别的模式的条目：%v", sc.Mode, hitNames(hits))
		}
		if _, ok := se.Get("cost-only"); ok != (sc.Mode == "cost") {
			t.Errorf("模式 %q 不应按名读到别的模式的条目", sc.Mode)
		}
	}
}

func TestPinnedInPrefixAndRecallDedupe(t *testing.T) {
	ctx := context.Background()
	s := newTestStore(t, nil, nil)
	wsPath := t.TempDir()
	l := Loc{Board: BoardOffice, Dir: WorkspaceKey(wsPath)}
	mustSave(t, s, l, Entry{Name: "pinned-one", Title: "固化条", Summary: "摘要固", Body: "固化正文内容", Type: TypeFeedback, Pinned: true})
	mustSave(t, s, l, sampleEntry("normal", "普通条", "摘要普", "普通正文内容"))
	// 固化但正文超长：前缀里只进得去截断的一段，索引里仍要列、召回里仍可取。
	long := strings.Repeat("长正文要点。", 80)
	mustSave(t, s, l, Entry{Name: "pinned-long", Title: "超长固化条", Summary: "摘要长", Body: long, Type: TypeFeedback, Pinned: true})

	se := openSession(t, s, Scope{Board: BoardOffice, Workspace: wsPath})
	p := se.Prefix()
	if !strings.Contains(p, "【固化记忆】\n") || !strings.Contains(p, "- 固化条 [MEM:pinned-one]：固化正文内容\n") {
		t.Errorf("固化正文应进前缀：%s", p)
	}
	idx := p[strings.Index(p, "## 记忆索引"):]
	// 正文完整进前缀的不再列索引（同一条只列一遍）；被截断的仍要列。
	if strings.Contains(idx, "pinned-one") || !strings.Contains(idx, "pinned-long") || !strings.Contains(idx, "normal") {
		t.Errorf("索引去重口径不对：%s", idx)
	}
	// 召回：正文已在场的不再重复；其余照常。
	block := se.Recall(ctx, "固化正文内容")
	if strings.Contains(block, "pinned-one") {
		t.Errorf("前缀已有的固化条不应再召回：%q", block)
	}
	if block = se.Recall(ctx, "超长固化条"); !strings.Contains(block, "pinned-long") {
		t.Errorf("被截断的固化条应仍可召回：%q", block)
	}
	if block = se.Recall(ctx, "普通正文内容"); !strings.Contains(block, "[MEM:normal]") || !strings.Contains(block, recallHeader) {
		t.Errorf("普通条应正常召回：%q", block)
	}

	// 固化块预算很小时：装不下的进溢出提示，仍列索引、仍可召回。
	tight := SessionOptions{Scope: Scope{Board: BoardOffice, Workspace: wsPath}, PinnedBudget: 60}
	se2, err := s.Session(context.Background(), tight)
	if err != nil {
		t.Fatal(err)
	}
	p2 := se2.Prefix()
	// 预算 60 字：装得下短的那条，但溢出提示放不下——把已发射的挪回去给提示腾位。
	if !strings.Contains(p2, "超出本块预算未入块") || strings.Contains(p2, "：固化正文内容") {
		t.Errorf("装不下应给溢出提示（提示优先于多塞一条）：%s", p2)
	}
	if idx := p2[strings.Index(p2, "## 记忆索引"):]; !strings.Contains(idx, "pinned-one") {
		t.Errorf("被挤出的固化条应回到索引：%s", idx)
	}
	if block := se2.Recall(ctx, "固化正文内容"); !strings.Contains(block, "pinned-one") {
		t.Errorf("被挤出的固化条应仍可召回（不能两处皆失）：%q", block)
	}
}

func TestRecallBudgetAndFloor(t *testing.T) {
	s := newTestStore(t, nil, nil)
	l := Loc{Board: BoardOffice}
	var hits []Hit
	for _, n := range []string{"one", "two", "three"} {
		e := mustSave(t, s, l, sampleEntry(n, "标题"+n, "摘要", strings.Repeat("字", 300)))
		hits = append(hits, Hit{Entry: e})
	}
	// 每行约 310 字：预算 700 装得下头两条，第三条装不下就跳过。
	block := packRecall(hits, 760, 400)
	if !strings.Contains(block, "[MEM:one]") || !strings.Contains(block, "[MEM:two]") || strings.Contains(block, "[MEM:three]") {
		t.Errorf("按名次贪心装预算不对：%q", block)
	}
	// 全都装不下：保底给第一条（返回空块与「没有相关记忆」无法区分）。
	block = packRecall(hits, 100, 400)
	if !strings.Contains(block, "[MEM:one]") || strings.Contains(block, "[MEM:two]") {
		t.Errorf("全放不下应保底给第一条：%q", block)
	}
	// 单条正文超上限：截断并留尾标。
	block = packRecall(hits[:1], 100000, 50)
	if utf8Count(block) > 300 || !strings.Contains(block, recallTruncMark) {
		t.Errorf("超长正文应截到上限并留尾标：%q", block)
	}
	if packRecall(nil, 760, 400) != "" || packRecall(hits, 0, 400) != "" {
		t.Error("没有命中或没有预算应返回空串")
	}
	// 没有相关记忆时召回是空串，不带块头。
	if block := openSession(t, s, Scope{Board: BoardOffice}).Recall(context.Background(), "今天天气"); block != "" {
		t.Errorf("无关查询不应产出召回块：%q", block)
	}
}

func TestStripDanglingAndTouch(t *testing.T) {
	s := newTestStore(t, nil, nil)
	l := Loc{Board: BoardOffice}
	mustSave(t, s, l, sampleEntry("live-one", "在用", "s", "正文"))
	mustSave(t, s, l, sampleEntry("invalid-one", "失效", "s", "正文"))
	mustSave(t, s, l, sampleEntry("archived-one", "归档", "s", "正文"))
	_ = s.Invalidate(l, "invalid-one", "过时", "")
	_ = s.Archive(l, "archived-one")

	se := openSession(t, s, Scope{Board: BoardOffice})
	text := "采纳了 [MEM:live-one]、[MEM:nope] 和 [MEM:invalid-one]。"
	cleaned, dangling := se.StripDangling(text)
	if cleaned != "采纳了 [MEM:live-one]、 和。" {
		t.Errorf("悬空键应剥掉：%q", cleaned)
	}
	if strings.Join(dangling, ",") != "nope,invalid-one" {
		t.Errorf("被剥的键应如实带回：%v", dangling)
	}
	if cleaned, dangling = se.StripDangling("没有引用的回复 [备注]"); cleaned != "没有引用的回复 [备注]" || dangling != nil {
		t.Errorf("没有引用键应原样返回：%q %v", cleaned, dangling)
	}
	// 引用对大小写不敏感；归档条目同样算悬空。
	if cleaned, dangling = se.StripDangling("见 [MEM:LIVE-ONE] 与 [MEM:archived-one]。"); cleaned != "见 [MEM:LIVE-ONE] 与。" || len(dangling) != 1 {
		t.Errorf("大小写不敏感与归档判定不对：%q %v", cleaned, dangling)
	}
	// 触达只记在用条目。
	if got := se.Touch([]string{"live-one", "live-one", "nope", "invalid-one"}); strings.Join(got, ",") != "live-one,live-one" {
		t.Errorf("触达应只记在用条目：%v", got)
	}
	e, _ := se.Get("live-one")
	if e.UseCount != 2 || e.LastUsed.IsZero() {
		t.Errorf("触达后使用痕迹应更新：%+v", e)
	}
	_ = se.Refresh()
	e, _ = se.Get("live-one")
	if e.UseCount != 2 {
		t.Errorf("刷新后使用痕迹应从索引读回：%+v", e)
	}
}

func utf8Count(s string) int {
	n := 0
	for range s {
		n++
	}
	return n
}

func TestDocsDiscovery(t *testing.T) {
	// 版本库根 → 子目录 → 项目：三层。根文档用 @引入带进一个片段。
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, ".git"), 0o755); err != nil {
		t.Fatal(err)
	}
	proj := filepath.Join(root, "sub", "proj")
	for name, body := range map[string]string{
		filepath.Join(root, "AGENTS.md"):                "# 根规则\n\n@notes/common.md\n",
		filepath.Join(root, "notes", "common.md"):       "公共片段",
		filepath.Join(proj, ".gaea", "AGENTS.md"):       "项目记忆",
		filepath.Join(proj, "AGENTS.local.md"):          "本地覆盖",
		filepath.Join(root, "sub", "TIANXUAN.local.md"): "子目录本地覆盖",
		filepath.Join(root, "CLAUDE.md"):                "跨工具约定",
	} {
		if err := writeFile(name, []byte(body)); err != nil {
			t.Fatal(err)
		}
	}
	userDir := t.TempDir()
	if err := writeFile(filepath.Join(userDir, "AGENTS.md"), []byte("用户级")); err != nil {
		t.Fatal(err)
	}

	d := LoadDocs(proj, userDir)
	var got []string
	for _, doc := range d.List {
		got = append(got, filepath.Base(doc.Path)+"("+doc.Scope+")")
	}
	// 升序优先级：用户级 → 祖先（根：平铺名在前、.gaea 在后；子目录）→ 项目 → 本地。
	want := "AGENTS.md(user) AGENTS.md(ancestor) CLAUDE.md(ancestor) AGENTS.md(project) AGENTS.local.md(local)"
	if strings.Join(got, " ") != want {
		t.Fatalf("发现顺序不对：\n got %s\nwant %s", strings.Join(got, " "), want)
	}
	// 子目录自己的本地覆盖不加载（只认项目根的）；@引入已展开。
	for _, doc := range d.List {
		if strings.Contains(doc.Path, "TIANXUAN.local.md") {
			t.Error("子目录的本地覆盖不应加载")
		}
		if filepath.Base(doc.Path) == "AGENTS.md" && doc.Scope == "ancestor" && !strings.Contains(doc.Body, "公共片段") {
			t.Error("@引入应展开")
		}
	}
	// 没有版本库：只看 cwd 一层，不往上走。
	lone := t.TempDir()
	nested := filepath.Join(lone, "a", "b")
	if err := writeFile(filepath.Join(lone, "AGENTS.md"), []byte("越界")); err != nil {
		t.Fatal(err)
	}
	if d := LoadDocs(nested, ""); len(d.List) != 0 {
		t.Errorf("没有 git 根时不应越过工作目录往上找：%+v", d.List)
	}
	if d := LoadDocs("", userDir); len(d.List) != 1 {
		t.Errorf("没有工作区时只应加载用户级：%+v", d.List)
	}

	// 可写范围：各层规范文件 + 已发现的文档；其他路径拒绝。
	if p := d.Path(DocScopeUser); p != filepath.Join(userDir, "AGENTS.md") {
		t.Errorf("用户级规范文件不对：%s", p)
	}
	if p := d.Path(DocScopeProject); p != filepath.Join(proj, "AGENTS.md") {
		t.Errorf("项目根没有平铺记忆文件时应取通行默认名：%s", p)
	}
	if p := d.Path(DocScopeLocal); p != filepath.Join(proj, "AGENTS.local.md") {
		t.Errorf("本地覆盖应沿用已有的：%s", p)
	}
	if _, err := d.Write(filepath.Join(root, "别的文件.md"), "x"); err == nil {
		t.Error("不在允许清单的路径应拒绝写入")
	}
	if _, err := d.Append(filepath.Join(proj, ".gaea", "AGENTS.md"), "快捷添加的笔记"); err != nil {
		t.Fatal(err)
	}
	if b, _ := os.ReadFile(filepath.Join(proj, ".gaea", "AGENTS.md")); !strings.Contains(string(b), quickAddHeading) || !strings.Contains(string(b), "- 快捷添加的笔记") {
		t.Errorf("追加应落在 Notes 节：%s", b)
	}
}

func TestPrefixDocsFullAndCompact(t *testing.T) {
	s := newTestStore(t, nil, nil)
	proj := t.TempDir()
	if err := writeFile(filepath.Join(proj, "AGENTS.md"), []byte("# 项目规则\n\n第一条规则。")); err != nil {
		t.Fatal(err)
	}
	userDir := t.TempDir()
	if err := writeFile(filepath.Join(userDir, "AGENTS.md"), []byte("# 用户级\n\n第二条规则。")); err != nil {
		t.Fatal(err)
	}
	sc := Scope{Board: BoardOffice, Workspace: proj}
	full := openSession(t, s, sc).Prefix() // 没传文档目录：只有项目文档
	if !strings.Contains(full, "## "+filepath.Join(proj, "AGENTS.md")+" (project)\n\n# 项目规则\n\n第一条规则。") {
		t.Errorf("规则文档全文应进前缀：%s", full)
	}
	withUser, err := s.Session(context.Background(), SessionOptions{Scope: sc, DocUserDir: userDir})
	if err != nil {
		t.Fatal(err)
	}
	p := withUser.Prefix()
	if strings.Index(p, "用户级") > strings.Index(p, "项目规则") {
		t.Error("用户级文档应排在项目文档之前（越具体越靠后）")
	}
	// 整块超过阈值：规则文档只列路径与首行，索引照常完整。
	big, err := s.Session(context.Background(), SessionOptions{Scope: sc, DocUserDir: userDir, PrefixBudget: len(p) - 1})
	if err != nil {
		t.Fatal(err)
	}
	if bp := big.Prefix(); !strings.Contains(bp, "Docs available:\n\n- AGENTS.md (user): # 用户级\n") || strings.Contains(bp, "第二条规则") {
		t.Errorf("超阈值应收成文档清单：%s", bp)
	}
}
