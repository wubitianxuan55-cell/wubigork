package mnemo

import (
	"bytes"
	"os"
	"reflect"
	"strings"
	"testing"
	"time"
)

func TestValidName(t *testing.T) {
	for _, ok := range []string{"prefers-concise-answers", "a1", "六表测算模版要套专业版式", "沿江包1-综合单价校核"} {
		if !ValidName(ok) {
			t.Errorf("应合法：%q", ok)
		}
	}
	for _, bad := range []string{"", "-abc", "abc-", "_board", "memory", "with space", "with/slash", "UPPER", "点.", strings.Repeat("a", 65)} {
		if ValidName(bad) {
			t.Errorf("应不合法：%q", bad)
		}
	}
}

func TestNormalizeNameAndDerive(t *testing.T) {
	cases := map[string]string{
		"Project Key Specs": "project-key-specs",
		"沿江包1 综合单价校核（底泥口径与含量修正）": "沿江包1-综合单价校核-底泥口径与含量修正",
		"ＡＢＣ １２３": "abc-123",
		"！！！":     "",
		"memory":  "",
		"MEMORY":  "",
	}
	for in, want := range cases {
		if got := NormalizeName(in); got != want {
			t.Errorf("NormalizeName(%q) = %q，want %q", in, got, want)
		}
	}
	if got := NormalizeName(strings.Repeat("长", 70)); len([]rune(got)) != maxNameRunes {
		t.Errorf("超长名称应截到 %d 字，got %d", maxNameRunes, len([]rune(got)))
	}
	// 标题折不出（全是标点）→ 摘要；都折不出 → 内容哈希；正文不当名称。
	if got := deriveName("！！！", "取费规矩", strings.Repeat("正文", 50)); got != "取费规矩" {
		t.Errorf("标题折不出应退到摘要，got %q", got)
	}
	if got := deriveName("？", "！", "一段正文"); !strings.HasPrefix(got, "m-") || len(got) != 8 {
		t.Errorf("都折不出应用哈希兜底，got %q", got)
	}
	if deriveName("？", "！", "甲") == deriveName("？", "！", "乙") {
		t.Error("不同内容哈希应不同")
	}
}

func TestEntryStatus(t *testing.T) {
	var e Entry
	if e.Status() != StatusActive || !e.Live() {
		t.Error("零值条目应是在用")
	}
	e.Pinned = true
	if e.Status() != StatusPinned || !e.Live() {
		t.Error("固化条目状态应为 pinned")
	}
	e.InvalidReason = "已被新事实推翻"
	if e.Status() != StatusInvalid || e.Live() {
		t.Error("带失效理由的条目应为失效、不在用")
	}
	e = Entry{SupersededBy: "new-rule"}
	if e.Status() != StatusInvalid {
		t.Error("带取代者的条目应为失效")
	}
	e = Entry{ArchivedAt: time.Now(), InvalidReason: "x"}
	if e.Status() != StatusArchived {
		t.Error("归档优先于失效")
	}
	// 模式可见：通用恒可见，其余只在本模式可见。
	general := Entry{}
	cost := Entry{Mode: "cost"}
	if !general.ModeVisible("") || !general.ModeVisible("proposal") || !cost.ModeVisible("cost") || cost.ModeVisible("") || cost.ModeVisible("proposal") {
		t.Error("模式可见性口径不对")
	}
}

func TestFilterMatch(t *testing.T) {
	entries := []Entry{
		{Name: "a", Type: TypeProject, Loc: Loc{Board: BoardOffice}},
		{Name: "b", Type: TypeFeedback, Pinned: true, Loc: Loc{Board: BoardOffice, Dir: "w1"}},
		{Name: "c", ArchivedAt: time.Now(), Loc: Loc{Board: BoardWenxue}},
		{Name: "d", InvalidReason: "x", Mode: "cost", Loc: Loc{Board: BoardOffice}},
	}
	cases := []struct {
		f    Filter
		want []string
	}{
		{Filter{}, []string{"a", "b", "d"}},
		{Filter{Board: BoardWenxue}, nil},
		{Filter{Board: BoardWenxue, Status: StatusAll}, []string{"c"}},
		{Filter{Status: StatusArchived}, []string{"c"}},
		{Filter{Status: StatusInvalid}, []string{"d"}},
		{Filter{Status: StatusPinned}, []string{"b"}},
		{Filter{Dirs: []string{"w1"}}, []string{"b"}},
		{Filter{Type: TypeProject, Status: StatusAll}, []string{"a"}},
		{Filter{Mode: "cost"}, []string{"d"}},
		{Filter{Query: "  "}, []string{"a", "b", "d"}},
	}
	for _, c := range cases {
		var got []string
		for i := range entries {
			if c.f.match(&entries[i]) {
				got = append(got, entries[i].Name)
			}
		}
		if !reflect.DeepEqual(got, c.want) {
			t.Errorf("Filter%+v = %v，want %v", c.f, got, c.want)
		}
	}
	e := Entry{Name: "e", Title: "六表测算模版", Summary: "套专业版式"}
	if !(Filter{Query: "测算"}).match(&e) || (Filter{Query: "没有的词"}).match(&e) {
		t.Error("子串过滤应命中标题里的词")
	}
}

func TestWorkspaceKeyMatchesLegacySlug(t *testing.T) {
	// 与旧库 facts.project 同一算法：分隔符与盘符冒号折成连字符。
	legacy := func(abs string) string {
		r := strings.NewReplacer(string(os.PathSeparator), "-", "/", "-", "\\", "-", ":", "-")
		return r.Replace(abs)
	}
	for _, p := range []string{`C:\AI\wubigrok`, `D:\新工作\2630沿江一公里\包2`, "/home/me/proj"} {
		if got, want := WorkspaceKey(p), legacy(absOf(p)); got != want {
			t.Errorf("WorkspaceKey(%q) = %q，旧算法 %q", p, got, want)
		}
	}
	if WorkspaceKey("  ") != "" {
		t.Error("空路径应得空键")
	}
	// Windows 盘符形态可逆推。
	if os.PathSeparator == '\\' {
		if got, ok := UnslugWorkspace("C--AI-wubigrok"); !ok || got != `C:\AI\wubigrok` {
			t.Errorf("UnslugWorkspace = %q,%v", got, ok)
		}
	}
	if _, ok := UnslugWorkspace("随便"); ok {
		t.Error("非路径形态不应逆推")
	}
}

func TestSanitize(t *testing.T) {
	in := "Bearer abcdefghijklmnopq12345 sk-abcdefghijklmnopqrstuvwxyz123456 AKIAABCDEFGHIJKLMNOP api_key = \"abcdefgh123456\" password: hunter2hunter2"
	out, n := Sanitize(in)
	if n != 5 {
		t.Fatalf("应替换 5 处，got %d：%s", n, out)
	}
	for _, leak := range []string{"abcdefghijklmnopq12345", "sk-abcdef", "AKIAABC", "abcdefgh123456", "hunter2"} {
		if strings.Contains(out, leak) {
			t.Errorf("密钥片段未脱敏：%s", leak)
		}
	}
	if !strings.Contains(out, "api_key = \""+redactedPlaceholder+"\"") || !strings.Contains(out, "password: "+redactedPlaceholder) {
		t.Errorf("键名应保留：%s", out)
	}
}

func TestFrontmatterRoundTrip(t *testing.T) {
	at := time.Date(2026, 11, 28, 12, 39, 1, 0, time.UTC)
	e := Entry{
		Name: "cost-rule", Title: "编码对齐规则: 库码优先", Summary: "一句话钩子",
		Body: "**Why:** 库码是唯一口径\n\n**How to apply:** 先查库，再补新码",
		Type: TypeFeedback, Mode: "cost", Pinned: true, Tags: []string{"造价", "编码"},
		Origin: OriginAgent, Session: "sess-1",
		Created: at, Updated: at.Add(time.Hour), InvalidAt: at.Add(2 * time.Hour),
		SupersededBy: "new-rule", InvalidReason: "被新规矩取代", ArchivedAt: at.Add(3 * time.Hour),
	}
	data := renderEntryFile(&e)
	// 写出去的形态保持合法 YAML：带 `: ` 的值加了引号，键序固定。
	if !strings.Contains(string(data), `title: "编码对齐规则: 库码优先"`+"\n") {
		t.Errorf("含冒号的值应加引号：%s", data)
	}
	if !bytes.HasPrefix(data, []byte("---\nname: cost-rule\ntitle: ")) {
		t.Errorf("键序应固定：%s", data)
	}
	got := parseEntry(data, e.Name)
	if !bytes.Equal(renderEntryFile(&got), data) {
		t.Errorf("往返后字节不一致：\n%s\n---\n%s", data, renderEntryFile(&got))
	}
	if got.Status() != StatusArchived || !got.Pinned || got.Mode != "cost" || got.Origin != OriginAgent || got.Session != "sess-1" {
		t.Errorf("字段解析不对：%+v", got)
	}
	// 第二次渲染逐字节相同（索引指纹与旧版本比对靠它）。
	if !bytes.Equal(renderEntryFile(&e), data) {
		t.Error("同一份条目两次渲染应逐字节相同")
	}
}

func TestFrontmatterParseTolerance(t *testing.T) {
	// CRLF、未知键原样保留、多行列表、成对引号。
	src := "---\r\nname: a\r\ntitle: \"线路: 甲乙\"\r\nsummary: 'it''s here'\r\ntags:\r\n  - x\r\n  - y\r\ncustom_key: 1\r\ncreated: 2026-11-01\r\n---\r\n正文一\r\n\r\n正文二\r\n"
	e := parseEntry([]byte(src), "a")
	if e.Title != "线路: 甲乙" || e.Summary != "it's here" || e.Body != "正文一\n\n正文二" {
		t.Errorf("解析不对：%+q %+q %+q", e.Title, e.Summary, e.Body)
	}
	if !reflect.DeepEqual(e.Tags, []string{"x", "y"}) || e.Created.IsZero() {
		t.Errorf("列表或日期解析不对：%v %v", e.Tags, e.Created)
	}
	if !reflect.DeepEqual(e.extra, []string{"custom_key: 1"}) {
		t.Errorf("未知键应原样保留：%v", e.extra)
	}
	if out := renderEntryFile(&e); !strings.HasSuffix(string(out), "custom_key: 1\n---\n正文一\n\n正文二\n") {
		t.Errorf("未知键应写回：%s", out)
	}
	// 行内列表两种引号形态。
	e = parseEntry([]byte("---\nname: a\ntags: [\"x\", 'y', z]\n---\n正文"), "a")
	if !reflect.DeepEqual(e.Tags, []string{"x", "y", "z"}) {
		t.Errorf("行内列表解析不对：%v", e.Tags)
	}
	// 没有围栏 / 围栏没闭合：整份都是正文。
	for _, src := range []string{"只是正文", "---\nname: a\n没闭合的正文"} {
		if e := parseEntry([]byte(src), "a"); e.Body != src || e.Title != "" {
			t.Errorf("无围栏应整体作正文：%+q", e.Body)
		}
	}
	// 形似数字 / 布尔的值加引号，读回不变。
	for _, v := range []string{"2026", "true", "-3.5", "1e5", "null"} {
		e := Entry{Name: "n", Title: v, Body: "正文"}
		if got := parseEntry(renderEntryFile(&e), "n"); got.Title != v {
			t.Errorf("标题 %q 往返后变成 %q", v, got.Title)
		}
	}
}

func TestTokenizeChinese(t *testing.T) {
	cases := []struct {
		in   string
		want []string
	}{
		{"综合单价取费标准", []string{"综合", "合单", "单价", "价取", "取费", "费标", "标准"}},
		{"造价", []string{"造价"}},
		{"程序员的咖啡", []string{"程序", "序员", "的咖", "咖啡"}},
		{"一个问题", []string{"个问"}},
		{"了", nil}, // 单字停用字
		{"ＡＢＣ１２３", []string{"abc123"}},
		{"Use Node.js and Python 3 for xlsx_audit", []string{"use", "node", "js", "python", "for", "xlsx", "audit"}},
		{"  ", nil},
	}
	for _, c := range cases {
		if got := Tokenize(c.in); !reflect.DeepEqual(got, c.want) {
			t.Errorf("Tokenize(%q) = %q，want %q", c.in, got, c.want)
		}
	}
}
