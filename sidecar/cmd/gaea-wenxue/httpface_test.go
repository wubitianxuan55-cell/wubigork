package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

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
