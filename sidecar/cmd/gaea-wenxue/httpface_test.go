package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// TestShelfCacheMergesBursts — fbmy32bqtb-a（2026-12-26 夜间自进化批）：
// /api/shelf 的 15s TTL 缓存把请求突发合并成一次全量扫描；TTL 过期后重扫；
// 空根（nil 结果）不缓存，下一请求再扫（自愈「刚建第一本书」的可见性）。
func TestShelfCacheMergesBursts(t *testing.T) {
	calls := 0
	scan := func(root string) []bookEntry {
		calls++
		if calls == 1 {
			return []bookEntry{{Name: "日本之家", Path: root}}
		}
		return []bookEntry{{Name: "日本之家", Path: root}, {Name: "孺子帝", Path: root}}
	}
	c := newShelfCache(scan, 40*time.Millisecond)

	a := c.get("root")
	b := c.get("root")
	if calls != 1 {
		t.Fatalf("TTL 内两次请求应只扫一次，扫了 %d 次", calls)
	}
	if len(b) != 1 || b[0].Name != "日本之家" {
		t.Fatalf("TTL 内应吃到缓存：len=%d", len(b))
	}
	_ = a

	time.Sleep(60 * time.Millisecond)
	c2 := c.get("root")
	if calls != 2 {
		t.Fatalf("TTL 过期后应重扫，扫了 %d 次", calls)
	}
	if len(c2) != 2 {
		t.Fatalf("重扫应拿到新书（2 本），拿到 %d 本", len(c2))
	}

	// invalidate 写路径即时失效（2026-12-26 删书端点）：TTL 内的缓存被打掉后
	// 下一请求必须重扫，拿到的是新事实不是旧缓存。
	c3 := c.get("root")
	if calls != 2 {
		t.Fatalf("TTL 内不应重扫，扫了 %d 次", calls)
	}
	c.invalidate()
	_ = c.get("root")
	if calls != 3 {
		t.Fatalf("invalidate 后应重扫，扫了 %d 次", calls)
	}
	if len(c3) != 2 {
		t.Fatalf("invalidate 前最后一份缓存应仍是旧数据（2 本），拿到 %d 本", len(c3))
	}

	emptyCalls := 0
	empty := newShelfCache(func(root string) []bookEntry {
		emptyCalls++
		return nil
	}, time.Hour)
	if got := empty.get("root"); got != nil {
		t.Fatalf("空根应回 nil，拿到 %v", got)
	}
	_ = empty.get("root")
	if emptyCalls != 2 {
		t.Fatalf("nil 不缓存：两次请求应扫两次，扫了 %d 次", emptyCalls)
	}
}

func TestPortraitProfileFromMarkdownExtractsIdentityAnchors(t *testing.T) {
	raw := `# 林小满

## 设定
- 性别：女
- 年龄：十六七岁。
- 身份：高二学生。

## 外貌
校服湿透，瞳孔深处会闪过青蓝。

## 性格
怕，但不轻易喊。
`
	profile := portraitProfileFromMarkdown(raw, "角色卡")
	if profile.Name != "林小满" {
		t.Fatalf("name = %q", profile.Name)
	}
	if profile.Gender != "女" {
		t.Fatalf("gender = %q", profile.Gender)
	}
	if profile.Age != "十六七岁。" {
		t.Fatalf("age = %q", profile.Age)
	}
	if profile.Appearance == "" || profile.Personality == "" {
		t.Fatalf("missing visual anchors: %+v", profile)
	}
}

func TestMergePortraitProfilePrefersExplicitFields(t *testing.T) {
	got := mergePortraitProfile(
		portraitProfileFromMarkdown("## 性格\n冷淡", ""),
		portraitProfileFromMarkdown("# 沈雁\n\n## 设定\n- 年龄：27\n\n## 外貌\n短发", "角色卡"),
	)
	if got.Name != "沈雁" || got.Age != "27" || got.Appearance != "短发" || got.Personality != "冷淡" {
		t.Fatalf("unexpected merge: %+v", got)
	}
}

func TestRelationshipSectionParsing(t *testing.T) {
	raw := `# 林小满

## 关系
- 陈默：闯进他的店，把他当成唯一肯挡在前面的人。
- 苏晚晴 / 赵阔：正在被调查。

## 当前状态
- 不该进入关系谱。
`
	lines := relationshipSectionLines(raw)
	if len(lines) != 2 {
		t.Fatalf("relationship lines = %#v", lines)
	}
	aliases := relationshipAliases("陈默", "陈默")
	if !relationLineMentions(lines[0], aliases) {
		t.Fatalf("陈默 should be mentioned: %s", lines[0])
	}
	if got := relationLineDetail(lines[0]); got != "闯进他的店，把他当成唯一肯挡在前面的人。" {
		t.Fatalf("relation detail = %q", got)
	}
}

func TestBuildBookRelationshipGraph(t *testing.T) {
	book := t.TempDir()
	charDir := filepath.Join(book, "角色")
	if err := os.MkdirAll(charDir, 0o755); err != nil {
		t.Fatal(err)
	}
	cards := map[string]string{
		"林小满.md": `# 林小满

## 关系
- 陈默：唯一肯挡在前面的人。
- 苏晚晴 / 赵阔：调查她的人。
`,
		"陈默.md": `# 陈默

## 关系
- 林小满：把她护在店里。
`,
		"苏晚晴.md": `# 苏晚晴

## 关系
- 陈默：旧识。
- 赵阔：下属。
`,
		"赵阔.md": `# 赵阔

## 关系
- 苏晚晴：上司。
`,
	}
	for name, content := range cards {
		if err := os.WriteFile(filepath.Join(charDir, name), []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	resolve := func(dir, target string) (string, string, error) {
		abs := filepath.Join(dir, filepath.FromSlash(target))
		stem := strings.TrimSuffix(filepath.Base(abs), filepath.Ext(abs))
		return abs, stem, nil
	}
	nodes, edges, err := buildBookRelationshipGraph(book, "角色/林小满.md", resolve)
	if err != nil {
		t.Fatal(err)
	}
	if len(nodes) != 4 {
		t.Fatalf("nodes = %+v", nodes)
	}
	if !nodes[0].Center || nodes[0].Name != "林小满" {
		t.Fatalf("center = %+v", nodes[0])
	}
	if len(edges) < 4 {
		t.Fatalf("edges too sparse: %+v", edges)
	}
}
