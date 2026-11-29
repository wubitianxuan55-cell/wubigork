package feedback_test

// 隔离守卫（2026-11-29 用户令）：AI 反馈是开发台账，不得当记忆注入上下文。
//
// 两层：
//
//  1. 结构：能把内容送进模型上下文的代码——记忆系统 mnemo、回合输入 control、
//     引擎循环 agent、聊天引擎 whisper、提示词装配 boot/sysprompt.go——都不得引用
//     feedback 包。（boot.go 的工具装配处引用它是合法的：那是把库交给 ai_feedback
//     工具，不是把内容交给上下文。）
//  2. 行为：同一个用户目录下写进反馈之后，四个板块的记忆会话——前缀、可见集、
//     召回、memory_search——都不含任何反馈内容；并用一条正常记忆做阳性对照，
//     证明查询本身是通的（不是空集假绿）。

import (
	"context"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/feedback"
	"github.com/gaea/gaea/internal/gaea/mnemo"
	"github.com/gaea/gaea/internal/gaea/tool/builtin"
)

const sentinel = "反馈隔离哨兵qz7f3a"

// contextDirs 是整目录受检的包（相对 internal/）。
var contextDirs = []string{"gaea/mnemo", "gaea/control", "gaea/agent", "whisper"}

// contextFiles 是单文件受检的提示词装配件。
var contextFiles = []string{"gaea/boot/sysprompt.go"}

func assertNoFeedbackImport(t *testing.T, path string) {
	t.Helper()
	f, err := parser.ParseFile(token.NewFileSet(), path, nil, parser.ImportsOnly)
	if err != nil {
		t.Errorf("解析 %s 失败: %v", path, err)
		return
	}
	for _, imp := range f.Imports {
		p, err := strconv.Unquote(imp.Path.Value)
		if err != nil {
			continue
		}
		if strings.HasSuffix(p, "/gaea/feedback") {
			t.Errorf("%s 引用了 feedback 包——反馈不得进上下文，能把内容送进模型的代码不许依赖它", path)
		}
	}
}

func TestFeedbackIsNeverImportedByContextPackages(t *testing.T) {
	internal := filepath.Join("..", "..")
	for _, rel := range contextDirs {
		dir := filepath.Join(internal, filepath.FromSlash(rel))
		entries, err := os.ReadDir(dir)
		if err != nil {
			t.Fatalf("读目录 %s: %v", dir, err)
		}
		for _, e := range entries {
			name := e.Name()
			if e.IsDir() || !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") {
				continue
			}
			assertNoFeedbackImport(t, filepath.Join(dir, name))
		}
	}
	for _, rel := range contextFiles {
		assertNoFeedbackImport(t, filepath.Join(internal, filepath.FromSlash(rel)))
	}
	// 记忆根与反馈根是平级的两个目录，互不包含。
	if strings.Contains(feedback.RootUnder(`C:\u`), string(filepath.Separator)+"memory"+string(filepath.Separator)) ||
		feedback.RootUnder(`C:\u`) == mnemo.RootUnder(`C:\u`) {
		t.Fatalf("反馈根不得落在记忆根之下：feedback=%s memory=%s", feedback.RootUnder(`C:\u`), mnemo.RootUnder(`C:\u`))
	}
}

func TestFeedbackNeverEntersMemoryContext(t *testing.T) {
	userDir := t.TempDir()
	fb, err := feedback.OpenAt(userDir)
	if err != nil {
		t.Fatal(err)
	}
	// 写进四条反馈：带不带工具报错、带不带板块都写，哨兵出现在标题 / 正文 / 报错里。
	// 报错用不同的词而不是不同的数字——签名归一会把数字折成占位符，数字不同的
	// 同一处报错本来就该聚合成一条。
	for i, board := range []string{"office", "wenxue", "chat", "huimeng"} {
		_, err := fb.Add(feedback.Draft{
			Title: sentinel + " 标题", Detail: "当时在做 " + sentinel, Category: "bug", Severity: "high",
			Context: feedback.Context{Source: feedback.ContextSourceProgram, Board: board, Tool: "bash", Error: sentinel + " 报错" + []string{"甲", "乙", "丙", "丁"}[i]},
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	if got := fb.List(); len(got) != 4 {
		t.Fatalf("前置条件：四条反馈应各自成条（报错不同不聚合），实际 %d", len(got))
	}

	ctx := context.Background()
	st, err := mnemo.Open(mnemo.Options{Root: mnemo.RootUnder(userDir)})
	if err != nil {
		t.Fatal(err)
	}
	// Windows 上索引库句柄不关，临时目录删不掉。
	t.Cleanup(func() { _ = st.Close() })
	for _, board := range mnemo.Boards() {
		se, err := st.Session(ctx, mnemo.SessionOptions{
			Scope:      mnemo.Scope{Board: board, Workspace: filepath.Join(t.TempDir(), "ws")},
			DocUserDir: userDir,
		})
		if err != nil {
			t.Fatalf("%s 开会话: %v", board, err)
		}
		if prefix := se.Prefix(); strings.Contains(prefix, sentinel) {
			t.Errorf("%s：前缀里出现了反馈内容", board)
		}
		for _, e := range se.Visible() {
			if strings.Contains(e.Title+e.Summary+e.Body, sentinel) {
				t.Errorf("%s：可见集里出现了反馈 %q", board, e.Name)
			}
		}
		if recall := se.Recall(ctx, sentinel); strings.Contains(recall, sentinel+" 标题") || strings.Contains(recall, "当时在做") {
			t.Errorf("%s：召回带出了反馈内容: %q", board, recall)
		}
		hits, err := se.Search(ctx, sentinel, 10)
		if err != nil {
			t.Fatalf("%s 检索: %v", board, err)
		}
		if len(hits) != 0 {
			t.Errorf("%s：按反馈内容检索记忆不应命中，实际 %d 条", board, len(hits))
		}
		out, err := builtin.NewMemorySearch(se).Execute(ctx, []byte(`{"action":"search","query":"`+sentinel+`"}`))
		if err != nil {
			t.Fatalf("%s memory_search: %v", board, err)
		}
		if strings.Contains(out, "当时在做") || strings.Contains(out, sentinel+" 标题") {
			t.Errorf("%s：memory_search 带出了反馈内容: %q", board, out)
		}
	}
}

// 阳性对照：同一条查询对「真的写进记忆库的内容」是能命中的——证明上面的零命中
// 来自隔离，而不是查询本身不通。
func TestSentinelQueryDoesReachRealMemories(t *testing.T) {
	userDir := t.TempDir()
	fb, err := feedback.OpenAt(userDir)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := fb.Add(feedback.Draft{Title: sentinel + " 标题", Detail: "当时在做 " + sentinel, Category: "bug",
		Context: feedback.Context{Board: "office", Tool: "bash", Error: sentinel + " 报错"}}); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	st, err := mnemo.Open(mnemo.Options{Root: mnemo.RootUnder(userDir)})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = st.Close() })
	se, err := st.Session(ctx, mnemo.SessionOptions{Scope: mnemo.Scope{Board: mnemo.BoardOffice, Workspace: filepath.Join(t.TempDir(), "ws")}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := se.Save(ctx, mnemo.LevelWorkspace, mnemo.Entry{Name: "对照记忆", Title: sentinel + " 标题", Summary: "当时在做 " + sentinel, Body: "正文", Type: mnemo.TypeProject}); err != nil {
		t.Fatal(err)
	}
	if err := se.Refresh(); err != nil {
		t.Fatal(err)
	}
	hits, err := se.Search(ctx, sentinel, 10)
	if err != nil || len(hits) == 0 {
		t.Fatalf("对照记忆应能被同一条查询命中（否则零命中不能说明隔离）: %v %v", hits, err)
	}
	for _, it := range fb.List() {
		if it.Context.Tool == "" {
			t.Fatal("前置条件被改坏：对照用的反馈应带工具报错")
		}
	}
}
