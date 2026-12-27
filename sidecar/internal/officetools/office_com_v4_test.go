// office_com_v4_test.go — V4 app/office_com_*_test.go（tools/settle/normalize/
// opname/unseen 五个文件）的移植批（V4 测试函数名原样保留，对账按函数名）。
// helper 调用全部走 stubCaller（docfamily_test.go 的同款桩；协议真进程测试在
// comhelper 包）。与 V4 断言不同处是 V5 有意差异，逐处注明：
//   - V5 旁车每会话一进程：ExecuteWithContext(SessionID) → Execute（told 记账用
//     常量 comSession）；「新会话再发一次清单」用非导出 execute(ctx, session, …)
//     直呼保住同款语义；
//   - 设置源 ga.cfg [office_com] 段 → GAEA_OFFICE_COM env 缝（officeComSettings
//     单点不变）；越界 render_width 是回默认（1100）不是夹到 2000；
//   - Journal 证据卡 → evidence.Recorder（appendOfficeEvidence 单点，无基线快照
//     =诚实缺省）；WritePathResolver 宿主接口 → 本文件本地等价接口断言；
//   - emit office_file_saved 前端事件、boot.OfficeLivePromptSection 提示词段是
//     V4 宿主面，V5 旁车无（见台账分片）。
package officetools

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"gaea-sidecar/internal/comhelper"
	"gaea-sidecar/internal/evidence"
)

// isolateOfficeWorkspace 造一个工作区根并注入 officeComWorkRoot 缝（V4 同名
// 帮手同形：Workspace cfg 装配在 V5 缝化成 SetOfficeComWorkRoot）。
func isolateOfficeWorkspace(t *testing.T) string {
	t.Helper()
	root := t.TempDir()
	SetOfficeComWorkRoot(root)
	return root
}

// docInfoStub 打桩 open 回执的文档信息（V4 同名帮手同形）。
func docInfoStub(how string, ws string) comhelper.DocInfo {
	path := filepath.Join(ws, "报告.docx")
	return comhelper.DocInfo{App: "word", Name: "报告.docx", Path: &path, Saved: false, How: how}
}

// writePathResolver WritePaths 声明面的本地等价接口（V4 是宿主
// tool.WritePathResolver；V5 旁车无宿主接口层，形状用本接口钉）。
type writePathResolver interface {
	WritePaths(json.RawMessage) ([]string, error)
}

func TestOfficeComRegistryShape(t *testing.T) {
	isolateOfficeWorkspace(t)
	type entry struct {
		tl interface {
			Name() string
			ReadOnly() bool
			Schema() json.RawMessage
			Description() string
		}
		readOnly bool
	}
	six := []entry{
		{(officeComOpenTool{}), false},
		{(officeComReadTool{}), true},
		{(officeComEditTool{}), false},
		{(officeComRenderTool{}), true},
		{(officeComSaveTool{}), false},
		{(officeComCloseTool{}), false},
	}
	for _, e := range six {
		name := e.tl.Name()
		if e.tl.ReadOnly() != e.readOnly {
			t.Fatalf("%s ReadOnly=%v, want %v", name, e.tl.ReadOnly(), e.readOnly)
		}
		schema := e.tl.Schema()
		if !json.Valid(schema) {
			t.Fatalf("%s schema 非 JSON: %s", name, schema)
		}
		if strings.TrimSpace(e.tl.Description()) == "" {
			t.Fatalf("%s description 为空", name)
		}
		_, hasResolver := e.tl.(writePathResolver)
		wantResolver := name == "office_open" || name == "office_save" || name == "office_close"
		if hasResolver != wantResolver {
			t.Fatalf("%s WritePathResolver=%v, want %v", name, hasResolver, wantResolver)
		}
	}
	if (officeComOpenTool{}).Name() != "office_open" || (officeComEditTool{}).Name() != "office_edit" ||
		(officeComSaveTool{}).Name() != "office_save" || (officeComReadTool{}).Name() != "office_read" {
		t.Fatal("工具名与上游协议名不一致")
	}
}

// TestOfficeReadStatusAndHelpMerge 2026-11-25 办公工具梳理二批 B3：office_status
// 与 office_help 并入 office_read——status:true / help:true 都不需要文档，不向
// helper 透传开关键；显式取过清单后同会话首次 open 不再重复发放。
func TestOfficeReadStatusAndHelpMerge(t *testing.T) {
	ws := isolateOfficeWorkspace(t)
	stub := &stubCaller{reply: func(cmd string, args map[string]any) (json.RawMessage, error) {
		switch cmd {
		case "status":
			// call 层会给 args 补 suite 等信封键；只钉「并入的两个开关没透传过来」。
			for _, k := range []string{"status", "help", "doc", "app"} {
				if _, ok := args[k]; ok {
					return nil, fmt.Errorf("status 不应透传 %s: %v", k, args)
				}
			}
			return stubJSON([]comhelper.AppStatus{{App: "word"}}), nil
		case "open":
			return stubJSON(docInfoStub("attached", ws)), nil
		}
		return nil, fmt.Errorf("unexpected cmd %s", cmd)
	}}
	resetOfficeComForTest(stub)
	ctx := context.Background()
	read := officeComReadTool{}

	// status:true：不依赖任何已打开文档（current 为空也成立）。
	out, err := read.Execute(ctx, json.RawMessage(`{"status":true}`))
	if err != nil {
		t.Fatalf("status: %v", err)
	}
	if strings.TrimSpace(out) == "" {
		t.Fatal("status 回执为空")
	}
	if stub.count("status") != 1 {
		t.Fatalf("status 应调 helper 一次，实际 %d", stub.count("status"))
	}
	// help:true：不调 helper，返回清单；记入「已发放」。
	out, err = read.Execute(ctx, json.RawMessage(`{"help":true,"app":"excel"}`))
	if err != nil {
		t.Fatalf("help: %v", err)
	}
	if !strings.Contains(out, "operations for office_edit") {
		t.Fatalf("help 应回执操作清单: %.200s", out)
	}
	if stub.count("status") != 1 || stub.count("open") != 0 {
		t.Fatal("help 不应触碰 helper 的 status/open")
	}
	// 同会话首次 open（excel）：清单不再重复发放——显式取过就算发放过。
	openOut, err := (officeComOpenTool{}).Execute(ctx, json.RawMessage(`{"path":"表.xlsx"}`))
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if stub.count("open") != 1 {
		t.Fatalf("open 应调 helper 一次，实际 %d", stub.count("open"))
	}
	if strings.Contains(openOut, "operations for office_edit") {
		t.Fatal("显式取过 excel 清单后，同会话首次 open 不应重复发放")
	}

	// help 未给 app 且没有最近文档：给字段名，不猜应用。
	resetOfficeComForTest(stub)
	_, err = read.Execute(ctx, json.RawMessage(`{"help":true}`))
	if err == nil || !strings.Contains(err.Error(), "app") {
		t.Fatalf("help 缺 app 应报错并点名 app，实际 %v", err)
	}
	// 开关为 false / 缺省：不拦文档读取路径（缺省目标仍由 target 报「先调 office_open」）。
	_, err = read.Execute(ctx, json.RawMessage(`{"status":false,"help":false}`))
	if err == nil || !strings.Contains(err.Error(), "office_open") {
		t.Fatalf("关着的开关不应改变读取路径，实际 %v", err)
	}
}

func TestOfficeComResolvePathWorkspaceOnly(t *testing.T) {
	ws := isolateOfficeWorkspace(t)
	got, err := officeComResolvePath("报告/总结.docx")
	if err != nil {
		t.Fatal(err)
	}
	if got != filepath.Join(ws, "报告", "总结.docx") {
		t.Fatalf("got=%s want=%s", got, filepath.Join(ws, "报告", "总结.docx"))
	}
	// 工作区外绝对路径：单点拒绝（波1 口径）。
	outside := filepath.Join(filepath.Dir(ws), "外部.docx")
	if _, err := officeComResolvePath(outside); err == nil || !strings.Contains(err.Error(), "工作区外") {
		t.Fatalf("工作区外应拒绝: %v", err)
	}
	if _, err := officeComResolvePath(""); err == nil {
		t.Fatal("空路径应拒绝")
	}
}

func TestOfficeComOpenGuideOnceAndOwnTracking(t *testing.T) {
	ws := isolateOfficeWorkspace(t)
	stub := &stubCaller{reply: func(cmd string, args map[string]any) (json.RawMessage, error) {
		if cmd != "open" {
			return nil, fmt.Errorf("unexpected cmd %s", cmd)
		}
		if _, ok := args["path"].(string); !ok {
			return nil, fmt.Errorf("open 缺 path")
		}
		return stubJSON(docInfoStub("created", ws)), nil
	}}
	resetOfficeComForTest(stub)
	ctx := context.Background()
	open := officeComOpenTool{}

	// 首次 open：回执带 Word 操作清单（会话级发放）。
	out1, err := open.Execute(ctx, json.RawMessage(`{"path":"报告.docx"}`))
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if !strings.Contains(out1, "operations for office_edit") {
		t.Fatalf("首次 open 应附操作清单: %.200s", out1)
	}
	if !strings.Contains(out1, "Created") {
		t.Fatalf("created 回执: %.200s", out1)
	}
	// 同会话二次：清单不再发放。
	out2, err := open.Execute(ctx, json.RawMessage(`{"path":"报告.docx"}`))
	if err != nil {
		t.Fatalf("open2: %v", err)
	}
	if strings.Contains(out2, "operations for office_edit") {
		t.Fatal("第二次 open 不应重复发放清单")
	}
	// 新会话再发一次（V5 缝：每会话一进程，非导出 execute 带会话键直呼）。
	out3, _ := open.execute(ctx, "s2", json.RawMessage(`{"path":"报告.docx"}`))
	if !strings.Contains(out3, "operations for office_edit") {
		t.Fatal("新会话应重新发放清单")
	}
	// own 收编 + helper 收到绝对路径 + current 跟随。
	officeCom.mu.Lock()
	inOwn := len(officeCom.own) == 1
	current := officeCom.currentDoc
	officeCom.mu.Unlock()
	if !inOwn {
		t.Fatal("created 文档应收编进 own")
	}
	if current != filepath.Join(ws, "报告.docx") {
		t.Fatalf("current 应为打开路径: %q", current)
	}
	if stub.count("open") != 3 {
		t.Fatalf("open 调用次数=%d", stub.count("open"))
	}
}

func TestOfficeComSaveEvidenceAndFillGaps(t *testing.T) {
	ws := isolateOfficeWorkspace(t)
	stub := &stubCaller{reply: func(cmd string, args map[string]any) (json.RawMessage, error) {
		switch cmd {
		case "open":
			return stubJSON(docInfoStub("opened", ws)), nil
		case "edit": // 保存前的 fill_gaps 补空
			return stubJSON(comhelper.EditResult{Done: []string{"no page needed filling"}}), nil
		case "save":
			return stubJSON(map[string]any{"path": filepath.ToSlash(filepath.Join(ws, "报告.docx")), "bytes": 1234}), nil
		default:
			return nil, fmt.Errorf("unexpected cmd %s", cmd)
		}
	}}
	resetOfficeComForTest(stub)
	rec := evidence.NewRecorder(ws, "session")
	SetOfficeComEvidence(rec)
	t.Cleanup(func() { SetOfficeComEvidence(nil) })
	ctx := context.Background()

	// 先 open（Word 文档）建立 current，再 save。
	if _, err := (officeComOpenTool{}).Execute(ctx, json.RawMessage(`{"path":"报告.docx"}`)); err != nil {
		t.Fatalf("open: %v", err)
	}
	out, err := (officeComSaveTool{}).Execute(ctx, json.RawMessage(`{}`))
	if err != nil {
		t.Fatalf("save: %v", err)
	}
	if !strings.Contains(out, "Saved") {
		t.Fatalf("save 回执: %.200s", out)
	}
	// 复盘 A8：fill_gaps 改显式——默认保存不补空（edit 零调用）。
	if n := stub.count("edit"); n != 0 {
		t.Fatalf("默认保存不应隐式 fill_gaps（edit 调用=%d）", n)
	}
	// 显式 fill_gaps:true 才补空（edit 一次，回执带补空摘要）。
	out2, err := (officeComSaveTool{}).Execute(ctx, json.RawMessage(`{"fill_gaps":true}`))
	if err != nil {
		t.Fatalf("save fill_gaps: %v", err)
	}
	if n := stub.count("edit"); n != 1 {
		t.Fatalf("fill_gaps:true 应补空一次（edit 调用=%d）", n)
	}
	if !strings.Contains(out2, "Saved") {
		t.Fatalf("save fill_gaps 回执: %.200s", out2)
	}
	// 证据卡（office_save，无基线快照；落盘字节数在摘要里）。
	recs, lerr := rec.LoadRecords()
	if lerr != nil {
		t.Fatal(lerr)
	}
	var found bool
	for _, r := range recs {
		if r.Tool == "office_save" {
			found = true
			if strings.Contains(r.Note, "1234") {
				break
			}
			t.Fatalf("证据卡缺落盘信息: %+v", r)
		}
	}
	if !found {
		t.Fatalf("office_save 证据卡未落账: %+v", recs)
	}
}

func TestOfficeComSaveWritePaths(t *testing.T) {
	ws := isolateOfficeWorkspace(t)
	// 显式 path。
	got, err := (officeComSaveTool{}).WritePaths(json.RawMessage(`{"path":"交付/报告.docx"}`))
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0] != filepath.Join(ws, "交付", "报告.docx") {
		t.Fatalf("WritePaths=%v", got)
	}
	// 既无 path 也无 current：拒绝。
	resetOfficeComForTest(&stubCaller{})
	if _, err := (officeComSaveTool{}).WritePaths(json.RawMessage(`{}`)); err == nil {
		t.Fatal("无落盘路径应拒绝")
	}
	// current 为绝对路径时缺省可用。
	officeCom.mu.Lock()
	officeCom.currentApp, officeCom.currentDoc = "word", filepath.Join(ws, "在案.docx")
	officeCom.mu.Unlock()
	got, err = (officeComSaveTool{}).WritePaths(json.RawMessage(`{}`))
	if err != nil || got[0] != filepath.Join(ws, "在案.docx") {
		t.Fatalf("current 缺省 WritePaths=%v err=%v", got, err)
	}
}

func TestOfficeComCloseOwnGuard(t *testing.T) {
	ws := isolateOfficeWorkspace(t)
	saved := true
	stub := &stubCaller{reply: func(cmd string, args map[string]any) (json.RawMessage, error) {
		switch cmd {
		case "open":
			return stubJSON(docInfoStub("created", ws)), nil
		case "status":
			docs := []comhelper.DocInfo{}
			if !saved {
				p := filepath.Join(ws, "报告.docx")
				docs = append(docs, comhelper.DocInfo{App: "word", Name: "报告.docx", Path: &p, Saved: false})
			}
			return stubJSON([]comhelper.AppStatus{{App: "word", Installed: true, Running: true, Documents: docs}}), nil
		case "close":
			return stubJSON("ok"), nil
		default:
			return nil, fmt.Errorf("unexpected cmd %s", cmd)
		}
	}}
	resetOfficeComForTest(stub)
	ctx := context.Background()

	// 非 own 文档：拒绝关闭。
	if _, err := (officeComCloseTool{}).Execute(ctx, json.RawMessage(`{"doc":"报告.docx"}`)); err == nil {
		t.Fatal("非 own 文档应拒绝关闭")
	}
	// open 收编 own 后：未保存未表态 → 要求明确 save。
	if _, err := (officeComOpenTool{}).Execute(ctx, json.RawMessage(`{"path":"报告.docx"}`)); err != nil {
		t.Fatalf("open: %v", err)
	}
	saved = false
	if _, err := (officeComCloseTool{}).Execute(ctx, json.RawMessage(`{"doc":"报告.docx"}`)); err == nil || !strings.Contains(err.Error(), "save") {
		t.Fatalf("未保存修改应要求明确 save: %v", err)
	}
	// save:false 放弃修改关闭。
	if out, err := (officeComCloseTool{}).Execute(ctx, json.RawMessage(`{"doc":"报告.docx","save":false}`)); err != nil {
		t.Fatalf("close save:false: %v", err)
	} else if !strings.Contains(out, "Closed") {
		t.Fatalf("close 回执: %.200s", out)
	}
	officeCom.mu.Lock()
	left := len(officeCom.own)
	officeCom.mu.Unlock()
	if left != 0 {
		t.Fatal("关闭后 own 应移除")
	}
}

// TestOfficeCloseFailsClosedWhenStatusUnavailable —— 没表态 save 时靠 status 查
// 「未保存修改」再决定；status 失败、回执坏了、清单里没这个文档，此前都掉到
// save=false 把文档关掉（2026-12-06 审计 AP3-01）。守卫 fail-closed：确认不了
// 就不关，也不发 close，回执让模型明确表态。
func TestOfficeCloseFailsClosedWhenStatusUnavailable(t *testing.T) {
	ws := isolateOfficeWorkspace(t)
	cases := []struct {
		name   string
		status func() (json.RawMessage, error)
	}{
		{"status 调用失败", func() (json.RawMessage, error) { return nil, fmt.Errorf("helper timeout") }},
		{"status 回执解析失败", func() (json.RawMessage, error) { return json.RawMessage(`{bad`), nil }},
		{"清单里没有该文档", func() (json.RawMessage, error) {
			return stubJSON([]comhelper.AppStatus{{App: "word", Installed: true, Running: true}}), nil
		}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			stub := &stubCaller{reply: func(cmd string, args map[string]any) (json.RawMessage, error) {
				switch cmd {
				case "open":
					return stubJSON(docInfoStub("created", ws)), nil
				case "status":
					return tc.status()
				case "close":
					return stubJSON("ok"), nil
				}
				return nil, fmt.Errorf("unexpected cmd %s", cmd)
			}}
			resetOfficeComForTest(stub)
			ctx := context.Background()
			if _, err := (officeComOpenTool{}).Execute(ctx, json.RawMessage(`{"path":"报告.docx"}`)); err != nil {
				t.Fatalf("open: %v", err)
			}
			before := stub.count("close")
			_, err := (officeComCloseTool{}).Execute(ctx, json.RawMessage(`{"doc":"报告.docx"}`))
			if err == nil {
				t.Fatal("确认不了是否有未保存修改时不应关闭")
			}
			if !strings.Contains(err.Error(), "save") {
				t.Fatalf("回执应让模型明确表态 save: %v", err)
			}
			if got := stub.count("close"); got != before {
				t.Fatalf("守卫失败仍发了 close（%d 次）", got-before)
			}
		})
	}
}

func TestOfficeComEditOpsPassthroughAndGuard(t *testing.T) {
	ws := isolateOfficeWorkspace(t)
	src := filepath.Join(ws, "报告.docx")
	var gotOps string
	stub := &stubCaller{reply: func(cmd string, args map[string]any) (json.RawMessage, error) {
		if cmd != "edit" {
			return nil, fmt.Errorf("unexpected cmd %s", cmd)
		}
		if raw, ok := args["ops"].(string); ok {
			gotOps = raw
		} else if raw, mErr := json.Marshal(args["ops"]); mErr == nil {
			gotOps = string(raw)
		}
		return stubJSON(comhelper.EditResult{Done: []string{"set_text OK"}, Total: 1}), nil
	}}
	resetOfficeComForTest(stub)
	ctx := context.Background()

	out, err := (officeComEditTool{}).Execute(ctx,
		json.RawMessage(`{"doc":`+jsonMarshal(src)+`,"ops":[{"op":"set_text","para":3,"expect":"原开头","text":"新文本"}]}`))
	if err != nil {
		t.Fatalf("edit: %v", err)
	}
	if !strings.Contains(out, "1 operation(s) applied") {
		t.Fatalf("edit 回执: %.200s", out)
	}
	if !strings.Contains(gotOps, "set_text") || !strings.Contains(gotOps, "原开头") {
		t.Fatalf("ops 未透传: %s", gotOps)
	}
	// 空数组/超限拒绝。
	if _, err := (officeComEditTool{}).Execute(ctx, json.RawMessage(`{"doc":`+jsonMarshal(src)+`,"ops":[]}`)); err == nil {
		t.Fatal("空 ops 应拒绝")
	}
	many := "["
	for i := 0; i < 201; i++ {
		if i > 0 {
			many += ","
		}
		many += `{"op":"noop"}`
	}
	many += "]"
	if _, err := (officeComEditTool{}).Execute(ctx, json.RawMessage(`{"doc":`+jsonMarshal(src)+`,"ops":`+many+`}`)); err == nil {
		t.Fatal("超 200 ops 应拒绝")
	}
}

func TestOfficeComRenderPathsUnderWorkspace(t *testing.T) {
	ws := isolateOfficeWorkspace(t)
	stub := &stubCaller{reply: func(cmd string, args map[string]any) (json.RawMessage, error) {
		if cmd != "render" {
			return nil, fmt.Errorf("unexpected cmd %s", cmd)
		}
		outPath, _ := args["out"].(string)
		if err := os.WriteFile(outPath, []byte("png"), 0o644); err != nil { // helper 会写文件
			return nil, err
		}
		return stubJSON(map[string]any{"what": "Word page 1", "total": 3, "width": 1100.0, "height": 1500.0}), nil
	}}
	resetOfficeComForTest(stub)
	ctx := context.Background()

	out, err := (officeComRenderTool{}).Execute(ctx, json.RawMessage(`{"doc":"报告.docx","page":1}`))
	if err != nil {
		t.Fatalf("render: %v", err)
	}
	var payload struct {
		Pages  []string `json:"pages"`
		Vision string   `json:"vision"`
	}
	if json.Unmarshal([]byte(out), &payload) != nil || len(payload.Pages) != 1 {
		t.Fatalf("render 回执: %.400s", out)
	}
	for _, p := range payload.Pages {
		if !strings.HasPrefix(p, filepath.Join(ws, ".gaea", "renders", "office")) {
			t.Fatalf("渲染产物应落工作区 .gaea/renders/office: %s", p)
		}
		if _, statErr := os.Stat(p); statErr != nil {
			t.Fatalf("渲染产物不存在: %s", p)
		}
	}
	if !strings.Contains(payload.Vision, "vision") {
		t.Fatalf("缺 vision 交接提示: %s", payload.Vision)
	}
}

func TestOfficeComTargetFallbackAndAppOf(t *testing.T) {
	ws := isolateOfficeWorkspace(t)
	officeCom.mu.Lock()
	officeCom.currentApp, officeCom.currentDoc = "", ""
	officeCom.mu.Unlock()
	// 无 current 无 doc：报错（不是 panic）。
	if _, _, err := officeCom.target("", ""); err == nil {
		t.Fatal("无目标应报错")
	}
	// 扩展名推断 app。
	kind, target, err := officeCom.target("", filepath.Join(ws, "表.xlsx"))
	if err != nil || kind != "excel" {
		t.Fatalf("appOf=%s err=%v", kind, err)
	}
	if target != filepath.Join(ws, "表.xlsx") {
		t.Fatalf("target=%s", target)
	}
	// current 复用：doc 缺省回退。
	officeCom.mu.Lock()
	officeCom.currentApp, officeCom.currentDoc = "word", filepath.Join(ws, "报告.docx")
	officeCom.mu.Unlock()
	kind, target, err = officeCom.target("", "")
	if err != nil || kind != "word" || target != filepath.Join(ws, "报告.docx") {
		t.Fatalf("current 复用 kind=%s target=%s err=%v", kind, target, err)
	}
}

// TestOfficeComEditCarriesMathMap 波2 WPS 公式预转 math 腿：ops 里含 $…$ 公式的
// edit 调用，args 必须带 math map（键 i:/d: + source，值为 OMML）；无公式不带键。
// fail-soft 语义的另一半（helper 查不到保留原文）在 omml/comhelper 层覆盖。
func TestOfficeComEditCarriesMathMap(t *testing.T) {
	ws := isolateOfficeWorkspace(t)
	src := filepath.Join(ws, "报告.docx")
	var sawMathKey bool
	var gotMath map[string]string
	stub := &stubCaller{reply: func(cmd string, args map[string]any) (json.RawMessage, error) {
		if cmd != "edit" {
			return nil, fmt.Errorf("unexpected cmd %s", cmd)
		}
		if _, present := args["math"]; present {
			sawMathKey = true
			if raw, mErr := json.Marshal(args["math"]); mErr == nil {
				_ = json.Unmarshal(raw, &gotMath)
			}
		}
		return stubJSON(comhelper.EditResult{Done: []string{"set_text OK"}, Total: 1}), nil
	}}
	resetOfficeComForTest(stub)
	ctx := context.Background()

	// 含行内公式：math 键名带 i: 前缀 source，值为 oMath 包裹的 OMML。
	if _, err := (officeComEditTool{}).Execute(ctx,
		json.RawMessage(`{"doc":`+jsonMarshal(src)+`,"ops":[{"op":"set_text","para":1,"expect":"原","text":"行内 $E=mc^2$ 混排"}]}`)); err != nil {
		t.Fatalf("edit: %v", err)
	}
	if !sawMathKey {
		t.Fatal("含公式的 edit 调用 args 应带 math 键")
	}
	om, ok := gotMath["i:E=mc^2"]
	if !ok {
		t.Fatalf("math 键名应为 i: 前缀 source：%v", gotMath)
	}
	if !strings.HasPrefix(om, "<m:oMath>") || !strings.Contains(om, "mc") {
		t.Fatalf("math 值应为 OMML：%.200s", om)
	}

	// 无公式：不得携带 math 键（不递空表）。
	sawMathKey = false
	gotMath = nil
	if _, err := (officeComEditTool{}).Execute(ctx,
		json.RawMessage(`{"doc":`+jsonMarshal(src)+`,"ops":[{"op":"set_text","para":1,"expect":"原","text":"无公式文本"}]}`)); err != nil {
		t.Fatalf("edit 无公式: %v", err)
	}
	if sawMathKey {
		t.Fatal("无公式不应携带 math 键")
	}
}

// 参数错误三要素（灵犀 advantages #12）：COM 族解析失败必须以
// 「<工具名> 参数解析失败: <底层错误>」呈现——工具名指明该重读哪份 schema，
// 字段路径与期望类型由底层 json 错误携带。坏参在触碰 COM/会话态之前返回。
func TestOfficeParseErrorsCarryToolName(t *testing.T) {
	isolateOfficeWorkspace(t)
	ctx := context.Background()
	cases := []struct {
		tool string
		run  func() error
	}{
		{"office_open", func() error { _, err := (officeComOpenTool{}).Execute(ctx, json.RawMessage(`{bad`)); return err }},
		{"office_read", func() error { _, err := (officeComReadTool{}).Execute(ctx, json.RawMessage(`{bad`)); return err }},
		{"office_edit", func() error { _, err := (officeComEditTool{}).Execute(ctx, json.RawMessage(`{bad`)); return err }},
		{"office_render", func() error { _, err := (officeComRenderTool{}).Execute(ctx, json.RawMessage(`{bad`)); return err }},
		{"office_save", func() error { _, err := (officeComSaveTool{}).Execute(ctx, json.RawMessage(`{bad`)); return err }},
		{"office_close", func() error { _, err := (officeComCloseTool{}).Execute(ctx, json.RawMessage(`{bad`)); return err }},
		{"office_selection", func() error { _, err := (officeComSelectionTool{}).Execute(ctx, json.RawMessage(`{bad`)); return err }},
	}
	for _, tc := range cases {
		err := tc.run()
		if err == nil {
			t.Fatalf("%s：坏参数应报错", tc.tool)
		}
		if !strings.Contains(err.Error(), tc.tool) || !strings.Contains(err.Error(), "参数解析失败") {
			t.Fatalf("%s 解析错误缺工具名或固定短语（错误三要素守卫），实际：%v", tc.tool, err)
		}
	}
}

// 失败语义族（batch2-plan B2）：包装后的错误必须①带后续行为指令②保
// ComError 类型链（IsBusy/Code 的 errors.As 判定不断）。
func TestOfficeComWrapErrSemantics(t *testing.T) {
	busy := &comhelper.ComError{Code: "BUSY", Message: "The Office app is busy."}
	wrapped := officeComWrapErr(busy)
	if !comhelper.IsBusy(wrapped) {
		t.Fatalf("包装后 IsBusy 判定必须仍成立: %v", wrapped)
	}
	if !strings.Contains(wrapped.Error(), "稍等 10~30 秒重试") {
		t.Fatalf("BUSY 错误缺稍候重试指令: %v", wrapped)
	}

	nf := officeComWrapErr(&comhelper.ComError{Code: "NOT_FOUND", Message: "doc not found"})
	if comhelper.Code(nf) != "NOT_FOUND" {
		t.Fatalf("包装后 Code 判定必须仍成立: %v", nf)
	}
	if !strings.Contains(nf.Error(), "office_read status:true") {
		t.Fatalf("NOT_FOUND 错误缺查清单指令: %v", nf)
	}

	un := officeComWrapErr(fmt.Errorf("office helper 初始化失败"))
	if !strings.Contains(un.Error(), "技能/脚本路线") || !strings.Contains(un.Error(), "不要编造") {
		t.Fatalf("通道不可用错误缺降级路线+禁编造指令: %v", un)
	}
}

// ── V4 office_com_normalize_test.go：office_open path 归一 ────────────────

func TestOfficeComNormalizeOpenPath(t *testing.T) {
	ws := isolateOfficeWorkspace(t)

	// 空 path + title → 默认目录 + <title>.<ext>（语义名，用户按主题查找）
	p, norm, err := officeComNormalizeOpenPath("", "word", "季度总结")
	if err != nil {
		t.Fatal(err)
	}
	if !norm {
		t.Fatal("空 path 应为归一改写")
	}
	if p != filepath.Join(ws, "交互文件", "季度总结.docx") {
		t.Fatalf("title 语义名落点错: %s", p)
	}

	// 空 path + title 含非法字符 → 清洗
	p1, _, _ := officeComNormalizeOpenPath("", "word", `方案:v2?/终稿`)
	if strings.ContainsAny(filepath.Base(p1), `:?/`) {
		t.Fatalf("非法字符应清洗: %s", filepath.Base(p1))
	}

	// 空 path + 空 title → 回退 Office-<kind>-<日期>
	p2, _, _ := officeComNormalizeOpenPath("", "word", "")
	if !strings.Contains(filepath.Base(p2), "Office-word-") {
		t.Fatalf("无 title 回退命名错: %s", filepath.Base(p2))
	}

	// 纯文件名 → 收编进默认目录（缺扩展名按 kind 补）
	p2, norm2, err := officeComNormalizeOpenPath("总结.docx", "word", "")
	if err != nil || !norm2 {
		t.Fatalf("纯文件名应收编: %v %v", p2, norm2)
	}
	if p2 != filepath.Join(ws, "交互文件", "总结.docx") {
		t.Fatalf("收编落点错: %s", p2)
	}
	p3, _, _ := officeComNormalizeOpenPath("表", "excel", "")
	if p3 != filepath.Join(ws, "交互文件", "表.xlsx") {
		t.Fatalf("缺扩展名应按 kind 补: %s", p3)
	}

	// 带目录相对路径 → 尊重原意（不改写）
	p4, norm4, err := officeComNormalizeOpenPath(filepath.Join("交付", "正式报告.docx"), "word", "")
	if err != nil || norm4 {
		t.Fatalf("带目录应尊重原意: %v %v", p4, norm4)
	}
	if p4 != filepath.Join(ws, "交付", "正式报告.docx") {
		t.Fatalf("带目录落点错: %s", p4)
	}

	// 工作区内绝对路径 → 尊重（不改写）。
	p5, norm5, err := officeComNormalizeOpenPath(filepath.Join(ws, "在案.docx"), "word", "")
	if err != nil || norm5 {
		t.Fatalf("工作区内绝对路径不应改写: %v %v %v", p5, norm5, err)
	}
}

func TestOfficeComOpenWritePathsNormalized(t *testing.T) {
	ws := isolateOfficeWorkspace(t)
	tl := officeComOpenTool{}

	// 纯文件名新建 → WritePaths 声明收编落点（与 Execute 同判据）。
	got, err := tl.WritePaths(json.RawMessage(`{"path":"草稿.docx"}`))
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0] != filepath.Join(ws, "交互文件", "草稿.docx") {
		t.Fatalf("WritePaths=%v", got)
	}

	// path 缺省+app+title → 声明语义名落点。
	got, err = tl.WritePaths(json.RawMessage(`{"app":"excel","title":"成本测算"}`))
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0] != filepath.Join(ws, "交互文件", "成本测算.xlsx") {
		t.Fatalf("title 缺省声明=%v", got)
	}

	// 已存在文件（附着打开）→ 不声明写路径。
	target := filepath.Join(ws, "已有.docx")
	if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(target, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	got, err = tl.WritePaths(json.RawMessage(`{"path":"` + filepath.ToSlash(target) + `"}`))
	if err != nil || len(got) != 0 {
		t.Fatalf("附着打开不应声明: %v %v", got, err)
	}
}

// ── V4 office_com_opname_test.go：操作名归一与 caption 剥离 ───────────────

// 2026-11-26 造价反馈（旺平 #1）：模型把 write_range 发成 "wrİte_range"（İ=带点
// 大写 I），helper 按序数比对报 Unknown Excel operation，四次全废。Go 侧下发前
// 归一，并在回执里报出改写。
func TestNormalizeOpName(t *testing.T) {
	cases := []struct{ in, want string }{
		{"wrİte_range", "write_range"}, // 实测形态
		{"  Write_Range ", "write_range"},
		{"write_range", "write_range"}, // 已规范的原样
		{"set_fórmula", "set_formula"}, // 拉丁附加符
		{"", ""},
		{"写范围", "写范围"}, // 非 ASCII 不动
	}
	for _, tc := range cases {
		if got := normalizeOpName(tc.in); got != tc.want {
			t.Errorf("normalizeOpName(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

// 批级归一（V4 的 normalizeOpNames 在 V5 并进 normalizeOps，多返回 caption
// 备注——本测试断言其中操作名归一半边，caption 半边在下一个测试）。
func TestNormalizeOpNames(t *testing.T) {
	ops := []json.RawMessage{
		json.RawMessage(`{"op": "wrİte_range", "range": "封面!A16", "values": [["x"]]}`),
		json.RawMessage(`{"op":"write_range","range":"B2","values":[[1],[2]]}`),
	}
	out, notes, _ := normalizeOps(ops)
	if len(notes) != 1 || !strings.Contains(notes[0], "→write_range") {
		t.Fatalf("应只报出被改写的一条，实得 %v", notes)
	}
	// 下发文本必须是合法 JSON 数组，且操作名已归一、其余字段原样。
	var sent []map[string]any
	if err := json.Unmarshal([]byte(out), &sent); err != nil {
		t.Fatalf("下发文本不是合法 JSON: %v\n%s", err, out)
	}
	if len(sent) != 2 || sent[0]["op"] != "write_range" || sent[0]["range"] != "封面!A16" {
		t.Fatalf("首条应归一并保留其余字段，实得 %v", sent[0])
	}
	if sent[1]["op"] != "write_range" || sent[1]["values"] == nil {
		t.Fatalf("未改写的 op 应原样透传，实得 %v", sent[1])
	}
	// 没有改写时逐字节等于原 ops 拼接（不惊动正常调用）。
	same, none, _ := normalizeOps(ops[1:])
	if len(none) != 0 || same != `[{"op":"write_range","range":"B2","values":[[1],[2]]}]` {
		t.Fatalf("无改写时应原样透传，实得 %s / %v", same, none)
	}
}

// 2026-12-03 实弹四坑之③：模型把「图1 龙港区…」整句当 caption 传，Word
// InsertCaption 再加一层「图 1」，成品成了「图 1 图1 …」。工具侧剥离自带编号并报出。
func TestNormalizeOpsStripsCaptionLabel(t *testing.T) {
	cases := []struct {
		op, caption, want string
		changed           bool
	}{
		{"insert_image", "图1 龙港区农用地土壤重金属超标点位分布（测试样例）", "龙港区农用地土壤重金属超标点位分布（测试样例）", true}, // 实测形态
		{"insert_image", "图 1-1 各标段季度产值完成情况", "各标段季度产值完成情况", true},
		{"insert_image", "图\u30002\u3000工艺流程", "工艺流程", true}, // 全角空格
		{"insert_image", "图二、工艺流程", "工艺流程", true},
		{"insert_image", "图1．工艺流程", "工艺流程", true}, // 全白句点
		{"insert_table", "表 2-3 主要设备清单", "主要设备清单", true},
		{"insert_image", "图论分析法示意", "图论分析法示意", false},       // 「图」后非编号
		{"insert_image", "图1:500 地形图", "图1:500 地形图", false}, // 比例写法，标签后无空白
		{"insert_image", "图1.5 倍示意", "图1.5 倍示意", false},     // 小数不是编号标签
		{"insert_table", "图1 误把图号给了表", "图1 误把图号给了表", false}, // 编号词与操作不符
		{"insert_image", "各工序计划工程量", "各工序计划工程量", false},     // 本就规范
		{"picture", "图1 实验装置", "图1 实验装置", false},            // 幻灯片字面标签，不剥
	}
	for _, tc := range cases {
		op := json.RawMessage(`{"op":"` + tc.op + `","caption":` + jsonMarshal(tc.caption) + `,"path":"a.png"}`)
		out, nameNotes, captionNotes := normalizeOps([]json.RawMessage{op})
		var sent []map[string]any
		if err := json.Unmarshal([]byte(out), &sent); err != nil || len(sent) != 1 {
			t.Fatalf("%s: 下发文本不是合法单元素数组: %v %s", tc.op, err, out)
		}
		if got := sent[0]["caption"]; got != tc.want {
			t.Errorf("%s caption=%q: got %q, want %q", tc.op, tc.caption, got, tc.want)
		}
		if sent[0]["path"] != "a.png" {
			t.Errorf("%s: 其余字段应原样保留: %v", tc.op, sent[0])
		}
		if len(nameNotes) != 0 {
			t.Errorf("%s: 不该报操作名改写: %v", tc.op, nameNotes)
		}
		if (len(captionNotes) == 1) != tc.changed || len(captionNotes) > 1 {
			t.Errorf("%s caption=%q: changed=%v notes=%v", tc.op, tc.caption, tc.changed, captionNotes)
		}
	}
	// 没带 caption / caption 非字符串：原样透传
	plain := json.RawMessage(`{"op":"insert_image","caption":123}`)
	out, _, notes := normalizeOps([]json.RawMessage{plain})
	if out != "["+string(plain)+"]" || len(notes) != 0 {
		t.Errorf("caption 非字符串应原样透传: %s %v", out, notes)
	}
}

// ── V4 office_com_settle_test.go：设置与收尾钩子 ──────────────────────────

// TestOfficeComSettings 设置单点：无配置回默认、值透传、非法归一。（V5 缝：设置
// 源 ga.cfg [office_com] 段 → GAEA_OFFICE_COM env；越界 render_width V5 是回
// 默认 1100 而非夹到 2000——有意差异，按 V5 现行为断言。）
func TestOfficeComSettings(t *testing.T) {
	t.Setenv("GAEA_OFFICE_COM", "")
	// 无配置（测试态/启动早期）：上游 DEFAULTS 口径。
	s := officeComSettings()
	if s.suite != "auto" || s.silent || !s.follow || !s.typing || s.renderWidth != 1100 {
		t.Fatalf("无配置应回上游默认值: %+v", s)
	}

	// 值透传（合法段原样）。
	t.Setenv("GAEA_OFFICE_COM", `{"suite":"wps","silent":true,"follow":false,"typing":false,"render_width":900}`)
	s = officeComSettings()
	if s.suite != "wps" || !s.silent || s.follow || s.typing || s.renderWidth != 900 {
		t.Fatalf("配置值应透传: %+v", s)
	}

	// 非法 suite 回 auto；越界宽度回默认（V5 有意差异：不夹 [600,2000]）。
	t.Setenv("GAEA_OFFICE_COM", `{"suite":"libre","render_width":5000}`)
	s = officeComSettings()
	if s.suite != "auto" || s.silent || s.renderWidth != 1100 {
		t.Fatalf("非法值应归一: %+v", s)
	}
}

// TestOfficeComSettleSavesSilentDocs 静默 open 后收尾钩子直接调
// maybeOfficeComSettle：发 settle+card、证据卡落 office_save 账、记账清空、
// 二连调零命令（单飞节流）。（V5 缝：TurnDone 回合事件 → 常驻 ticker 每拍调
// 同一入口；Journal → evidence.Recorder；前端 office_file_saved 事件不迁。）
func TestOfficeComSettleSavesSilentDocs(t *testing.T) {
	ws := isolateOfficeWorkspace(t)
	t.Setenv("GAEA_OFFICE_COM", `{"suite":"auto","silent":true}`)
	var (
		openSilent, openShow, openCard bool
		cardArgs                       map[string]any
	)
	stub := &stubCaller{reply: func(cmd string, args map[string]any) (json.RawMessage, error) {
		switch cmd {
		case "open":
			openSilent, _ = args["silent"].(bool)
			openShow, _ = args["show"].(bool)
			openCard, _ = args["card"].(bool)
			return stubJSON(docInfoStub("created", ws)), nil
		case "settle":
			// helper Settle() 实测回执形态：纯文本说明行数组（无结构化路径字段）。
			return stubJSON([]string{
				"saved and closed " + filepath.Join(ws, "报告.docx"),
				"closed " + filepath.Join(ws, "已关.docx"),
				"left open " + filepath.Join(ws, "别处.docx") + " (the user has it on screen)",
			}), nil
		case "card":
			cardArgs = args
			return stubJSON("ok"), nil
		default:
			return nil, fmt.Errorf("unexpected cmd %s", cmd)
		}
	}}
	resetOfficeComForTest(stub)
	rec := evidence.NewRecorder(ws, "session")
	SetOfficeComEvidence(rec)
	t.Cleanup(func() { SetOfficeComEvidence(nil) })

	// 静默模式 open（不传 show）：args 应 silent=true/show=false，文档记入
	// silentOpen，open 成功 stamp 活动时刻。
	if _, err := (officeComOpenTool{}).Execute(context.Background(), json.RawMessage(`{"path":"报告.docx"}`)); err != nil {
		t.Fatalf("open: %v", err)
	}
	if !openSilent || openShow || openCard {
		t.Fatalf("静默 open args 应 silent=true/show=false/card=false: got %v/%v/%v", openSilent, openShow, openCard)
	}
	officeCom.mu.Lock()
	silenced := len(officeCom.silentOpen) == 1
	officeCom.mu.Unlock()
	if !silenced {
		t.Fatal("静默 open 应记入 silentOpen")
	}

	// 收尾入口直接调（ticker 每拍同款）。
	maybeOfficeComSettle()

	if stub.count("settle") != 1 || stub.count("card") != 1 {
		t.Fatalf("应收发 settle+card 各一次: settle=%d card=%d", stub.count("settle"), stub.count("card"))
	}
	if text, _ := cardArgs["text"].(string); text != "AI 已完成" {
		t.Fatalf("card text 应为「AI 已完成」: %v", cardArgs["text"])
	}
	if hold, _ := cardArgs["hold"].(bool); hold {
		t.Fatalf("card hold 应为 false: %v", cardArgs["hold"])
	}

	// 证据卡：office_save 同账，Target=静默文档 rel，说明行落账（helper settle
	// 回执无结构化路径字段）。
	recs, lerr := rec.LoadRecords()
	if lerr != nil {
		t.Fatal(lerr)
	}
	var found bool
	for _, r := range recs {
		if r.Tool == "office_save" && r.Target == "报告.docx" &&
			strings.Contains(r.Note, "saved and closed") {
			found = true
			break
		}
	}
	if !found {
		t.Fatalf("settle 保存应落 office_save 证据卡: %+v", recs)
	}

	// 收尾完成：静默记账清空；二连调零新命令（lastSettle 已 stamp + 无静默文档）。
	officeCom.mu.Lock()
	left := len(officeCom.silentOpen)
	officeCom.mu.Unlock()
	if left != 0 {
		t.Fatalf("settle 后 silentOpen 应清空: %d", left)
	}
	stub.mu.Lock()
	stub.calls = nil
	stub.mu.Unlock()
	maybeOfficeComSettle()
	if stub.count("settle") != 0 || stub.count("card") != 0 {
		t.Fatalf("紧随的二连调应零命令（守卫节流）: settle=%d card=%d", stub.count("settle"), stub.count("card"))
	}
}

// TestOfficeComSettleIdleZeroCommands 无活动（call 空+无静默文档）：收尾钩子
// 触发也不发任何 helper 命令（含不创建 client、不拉起 helper 进程）。
func TestOfficeComSettleIdleZeroCommands(t *testing.T) {
	isolateOfficeWorkspace(t)
	stub := &stubCaller{reply: func(cmd string, args map[string]any) (json.RawMessage, error) {
		return stubJSON("ok"), nil
	}}
	resetOfficeComForTest(stub)
	maybeOfficeComSettle()
	stub.mu.Lock()
	defer stub.mu.Unlock()
	if len(stub.calls) != 0 {
		t.Fatalf("无活动应零命令: %+v", stub.calls)
	}
}

// ── V4 office_com_unseen_test.go：unseen 交付前检查闭环 ───────────────────

// TestOfficeComUnseenLifecycle：edit 置位 → save 触发总览+Final check 段 →
// save 后清除；render 清除（看过再 save 不多调 render）；close 清除。
func TestOfficeComUnseenLifecycle(t *testing.T) {
	ws := isolateOfficeWorkspace(t)
	docPath := filepath.Join(ws, "报告.docx")
	var renderCalls int
	stub := &stubCaller{reply: func(cmd string, args map[string]any) (json.RawMessage, error) {
		switch cmd {
		case "open":
			return stubJSON(docInfoStub("opened", ws)), nil
		case "edit":
			return stubJSON(comhelper.EditResult{Done: []string{"set_text OK"}, Total: 1}), nil
		case "render":
			renderCalls++
			if outPath, _ := args["out"].(string); outPath != "" {
				_ = os.WriteFile(outPath, []byte("png"), 0o644)
			}
			from := 1
			if v, ok := args["from"].(float64); ok {
				from = int(v)
			}
			return stubJSON(comhelper.RenderResult{What: fmt.Sprintf("Word pages %d-%d of 3", from, from+5), Total: 3, Width: 640, Height: 800}), nil
		case "save":
			return stubJSON(map[string]any{"path": filepath.ToSlash(docPath), "bytes": 42}), nil
		case "close":
			return stubJSON("ok"), nil
		default:
			return nil, fmt.Errorf("unexpected cmd %s", cmd)
		}
	}}
	resetOfficeComForTest(stub)
	ctx := context.Background()
	docJSON := `{"doc":"` + filepath.ToSlash(docPath) + `"`
	editJSON := func(expect, text string) json.RawMessage {
		return json.RawMessage(docJSON + `,"ops":[{"op":"set_text","para":1,"expect":"` + expect + `","text":"` + text + `"}]}`)
	}

	// edit 成功 → unseen 置位。
	if _, err := (officeComEditTool{}).Execute(ctx, editJSON("x", "y")); err != nil {
		t.Fatalf("edit: %v", err)
	}
	officeCom.unseenMu.Lock()
	wasUnseen := officeCom.unseen[officeComKey("word", docPath)]
	officeCom.unseenMu.Unlock()
	if !wasUnseen {
		t.Fatal("edit 成功后 unseen 应置位")
	}

	// save（未看过）→ 保存后自动 overview（render 被调）+ Final check 段，随后清除。
	out, err := (officeComSaveTool{}).Execute(ctx, json.RawMessage(`{}`))
	if err != nil {
		t.Fatalf("save: %v", err)
	}
	if renderCalls == 0 {
		t.Fatal("unseen 置位时 save 应自动跑总览 render")
	}
	if !strings.Contains(out, "Final check") || !strings.Contains(out, "vision") {
		t.Fatalf("save 回执缺交付前检查段: %.300s", out)
	}
	officeCom.unseenMu.Lock()
	_, still := officeCom.unseen[officeComKey("word", docPath)]
	officeCom.unseenMu.Unlock()
	if still {
		t.Fatal("save 后 unseen 应清除")
	}

	// 再 edit → render（看过）→ save：不自动总览。
	if _, err = (officeComEditTool{}).Execute(ctx, editJSON("y", "z")); err != nil {
		t.Fatalf("edit2: %v", err)
	}
	if _, err = (officeComRenderTool{}).Execute(ctx, json.RawMessage(docJSON+`,"page":1}`)); err != nil {
		t.Fatalf("render: %v", err)
	}
	before := renderCalls
	if _, err = (officeComSaveTool{}).Execute(ctx, json.RawMessage(`{}`)); err != nil {
		t.Fatalf("save2: %v", err)
	}
	if renderCalls != before {
		t.Fatal("看过渲染图后 save 不应再自动总览")
	}

	// 再 edit → close：unseen 不残留（close 前须 open 收编 own——用户文档拒绝
	// 关闭是 own 守卫语义，测试同守卫）。
	if _, err = (officeComOpenTool{}).Execute(ctx, json.RawMessage(`{"path":"`+filepath.ToSlash(docPath)+`"}`)); err != nil {
		t.Fatalf("open: %v", err)
	}
	if _, err = (officeComEditTool{}).Execute(ctx, editJSON("z", "w")); err != nil {
		t.Fatalf("edit3: %v", err)
	}
	if _, err = (officeComCloseTool{}).Execute(ctx, json.RawMessage(docJSON+`,"save":false}`)); err != nil {
		t.Fatalf("close: %v", err)
	}
	officeCom.unseenMu.Lock()
	_, left := officeCom.unseen[officeComKey("word", docPath)]
	officeCom.unseenMu.Unlock()
	if left {
		t.Fatal("close 后 unseen 应清除")
	}
}
