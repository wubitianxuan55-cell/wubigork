package proposaltools

// proposal_maintain_tools_test.go — V4 builtin/proposal_maintain_tools_test.go
// 原样移植（2026-12-27 测试移植批）。方案库维护三工具 + proposal_save 的
// 进度/演练/落点回执 + 清单目录列。全部走工具面（与模型调用同一条路径），不直连存储层。
// V5 断言改动（依据 helpers.go 重接线清单「confirm 写入闸」）：
//   - update / delete 无演练形态 → 未带 confirm 一律拒到确认（V4 直接执行）：
//     正式改动带 confirm:true；对删除/改动补一条预演断言钉住 V5 闸行为；
//   - export 的相对 output：V4 静默落 workDir → V5 须会话工作区锚
//     （wspath.ResolveNewFile，2026-12-26 审计 B5），测试带 workspace，落点不变；
//   - V4 的 WritePaths 断言（落点预告 [文件, -assets 目录]）→ V5 ExportTool 无此
//     帮手：落点口径由 wspath.ResolveNewFile 定、-assets 目录约定由
//     TestProposalExportCopiesManagedImages 实测覆盖（proposaltools/maintain.go 无
//     WritePaths，重接线清单「路径口径 P1-①」）。

import (
	"bytes"
	"context"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"gaea-sidecar/internal/proposal"
)

func maintainSetup(t *testing.T) (dir string, st *proposal.Store, save *SaveTool, update *UpdateTool, del *DeleteTool, exp *ExportTool, search *SearchTool) {
	t.Helper()
	st = proposalTestEnv(t)
	useFakeModels(t)
	dir = t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "bao3.md"), []byte(proposalMD), 0o644); err != nil {
		t.Fatal(err)
	}
	return dir, st, NewSaveTool(st, dir), NewUpdateTool(st, dir), NewDeleteTool(st), NewExportTool(st, dir), NewSearchTool(st)
}

func mustExec(t *testing.T, msg string, out string, err error) string {
	t.Helper()
	if err != nil {
		t.Fatalf("%s: %v", msg, err)
	}
	return toolMessage(t, out)
}

func mustContain(t *testing.T, msg, got string, wants ...string) {
	t.Helper()
	for _, w := range wants {
		if !strings.Contains(got, w) {
			t.Fatalf("%s：回执缺 %q\n%s", msg, w, got)
		}
	}
}

func sectionID(t *testing.T, st *proposal.Store, proposalName, title string) int64 {
	t.Helper()
	p, err := st.Resolve(proposalName)
	if err != nil || p == nil {
		t.Fatalf("resolve %s: %v", proposalName, err)
	}
	secs, err := st.Outline(p.ID)
	if err != nil {
		t.Fatal(err)
	}
	for _, s := range secs {
		if s.Title == title {
			return s.ID
		}
	}
	t.Fatalf("没有小节 %q", title)
	return 0
}

func TestProposalMaintainToolsLifecycle(t *testing.T) {
	dir, st, save, update, del, exp, search := maintainSetup(t)
	ctx := context.Background()
	const title = "包3技术标 第三版"

	// 进度查询：库里还没有。V4 断言（WrapText 回执含「方案库里没有」）→ V5
	// tool.Failure → 裸 error（依据 proposaltools/helpers.go 重接线清单）。
	if _, err := save.Execute(ctx, toJSON(t, map[string]any{"action": "status", "title": title})); err == nil || !strings.Contains(err.Error(), "方案库里没有") {
		t.Fatalf("status(空库) 应报没有该方案，得到 err=%v", err)
	}
	if _, err := save.Execute(ctx, toJSON(t, map[string]any{"action": "status", "title": title, "outline": []map[string]any{{"level": 1, "title": "第1章"}}})); err == nil {
		t.Fatal("action=status 带录入内容应报错")
	}
	if _, err := save.Execute(ctx, toJSON(t, map[string]any{"action": "bogus", "title": title})); err == nil {
		t.Fatal("未知 action 应报错")
	}

	// 演练：校验照做、不写库
	batch := []map[string]any{
		{"level": 1, "title": "第1章 项目实施方案"},
		{"level": 2, "title": "1.1 总体部署"},
		{"level": 2, "title": "1.2 施工降水"},
	}
	out, err := save.Execute(ctx, toJSON(t, map[string]any{"title": title, "dry_run": true, "source_file": "bao3.md", "outline": batch}))
	mustContain(t, "dry-run", mustExec(t, "dry-run", out, err), "演练通过（未写库", "将新增 3 个标题节点", "正式写入后 1 份",
		// V4 断言「去掉 dry_run=true」→ V5 写入闸指引改为「去掉 dry_run、带 confirm:true 重发」，
		// 依据 proposaltools/save.go Execute 尾部闸提示。
		"带 confirm:true 重发同一批参数")
	// 同上：V5 演练后库里仍没有 → 裸 error（V4 是回执文案）。
	if _, err := save.Execute(ctx, toJSON(t, map[string]any{"action": "status", "title": title})); err == nil || !strings.Contains(err.Error(), "方案库里没有") {
		t.Fatalf("status(演练后) 应报没有该方案，得到 err=%v", err)
	}

	// 正式首批：回执带落点与库内总数。confirm:true（V5 写入闸，V4 直接落库）。
	out, err = save.Execute(ctx, toJSON(t, map[string]any{
		"title": title, "confirm": true, "project_type": "技术标", "year": "2026",
		"source_file": "bao3.md", "outline": batch,
	}))
	first := mustExec(t, "首批", out, err)
	mustContain(t, "首批", first, "已录入方案库", "**落点**: 工作区 "+dir, "**方案库**: 全库共 1 份（现行 0、录入中 1），含本方案")

	// 进度：已录到第几行、下一批从哪里接
	out, err = save.Execute(ctx, toJSON(t, map[string]any{"action": "status", "title": title}))
	mustContain(t, "status(录入中)", mustExec(t, "status", out, err),
		"录入中", "已录到第 13 行", "已录**: 3 个标题节点", "2 级「1.2 施工降水」", "下一步", "dry_run=true")

	// 清单：带目录列（末级目录名）
	out, err = search.Execute(ctx, toJSON(t, map[string]any{}))
	mustContain(t, "清单", mustExec(t, "清单", out, err), "| 标题 | 类型 | 年度 | 状态 | 标题节点 | 字数 | 语义索引 | 目录 | 来源 |", "| "+filepath.Base(dir)+" |")

	// 收尾。confirm:true（V5 写入闸）。
	out, err = save.Execute(ctx, toJSON(t, map[string]any{"title": title, "mode": "append", "confirm": true, "finalize": true, "source_file": "bao3.md", "outline": []map[string]any{
		{"level": 1, "title": "第4章 安全保障方案"},
		{"level": 2, "title": "4.3 危险源辨识"},
		{"level": 3, "title": "4.3.1 危险源清单"},
		{"level": 2, "title": "4.4 监测"},
	}}))
	mustExec(t, "收尾", out, err)
	out, err = save.Execute(ctx, toJSON(t, map[string]any{"action": "status", "title": title}))
	mustContain(t, "status(完成)", mustExec(t, "status", out, err), "现行", "7 个标题节点", "proposal_update")

	// 改元数据。V4 直接执行 → V5 未带 confirm 先给预演（钉住闸行为），confirm:true 才改。
	out, err = update.Execute(ctx, toJSON(t, map[string]any{"proposal": title, "title": "包3技术标 第四版", "project_type": "投标技术标", "workspace": `D:\新工作\沿江`}))
	mustContain(t, "update 预演", mustExec(t, "update 预演", out, err), "【V5 写入闸】", "标题 →「包3技术标 第四版」", "未写库", "confirm=true")
	out, err = update.Execute(ctx, toJSON(t, map[string]any{"proposal": title, "confirm": true, "title": "包3技术标 第四版", "project_type": "投标技术标", "workspace": `D:\新工作\沿江`}))
	mustContain(t, "update(meta)", mustExec(t, "update", out, err), "已修改方案信息", "包3技术标 第四版", "原名「"+title+"」", "投标技术标", `工作区 D:\新工作\沿江`)
	// V4「没有改动项应报错」→ V5 同守卫在确认路径（无 confirm 是预演回执不报错），
	// 带 confirm:true 断言原报错。依据 proposaltools/maintain.go UpdateTool。
	if _, err := update.Execute(ctx, toJSON(t, map[string]any{"proposal": "包3技术标 第四版", "confirm": true})); err == nil {
		t.Fatal("update 没有改动项应报错")
	}
	if _, err := update.Execute(ctx, toJSON(t, map[string]any{"proposal": "不存在", "year": "2027"})); err == nil || !strings.Contains(err.Error(), "没有《不存在》") {
		t.Fatalf("update 不存在的方案应报错，得到 err=%v", err)
	}

	// 增量修正某一节：改标题（录错一个字不必整册重录）。confirm:true（V5 写入闸）。
	sid := sectionID(t, st, "包3技术标 第四版", "1.1 总体部署")
	out, err = update.Execute(ctx, toJSON(t, map[string]any{"proposal": "包3技术标 第四版", "confirm": true, "section_id": sid, "section_title": "1.1 施工总体部署"}))
	mustContain(t, "update(section)", mustExec(t, "update", out, err),
		"已修正方案库小节", "「1.1 总体部署」→「1.1 施工总体部署」", "**路径**: 第1章 项目实施方案 › 1.1 施工总体部署")
	// 同上：给了 section_id 却没给改动的报错在确认路径。
	if _, err := update.Execute(ctx, toJSON(t, map[string]any{"proposal": "包3技术标 第四版", "confirm": true, "section_id": sid})); err == nil {
		t.Fatal("update 给了 section_id 却没给改动应报错")
	}

	// 整节替换正文。confirm:true（V5 写入闸）。
	out, err = update.Execute(ctx, toJSON(t, map[string]any{"proposal": "包3技术标 第四版", "confirm": true, "section_id": sid, "body": "分东、西两个施工区，先深后浅。\n"}))
	mustContain(t, "update(body)", mustExec(t, "update", out, err), "正文已整节替换")
	out, err = search.Execute(ctx, toJSON(t, map[string]any{"query": "先深后浅"}))
	mustContain(t, "search(新正文)", mustExec(t, "search", out, err), "方案库命中 1 条", "先深后浅")

	// 导出：按标题层级还原。V4 相对 output 静默落 workDir → V5 须 workspace 锚
	//（wspath.ResolveNewFile，2026-12-26 审计 B5；依据 proposaltools/maintain.go
	// ExportTool 注释），落点不变。
	outPath := filepath.Join("交付", "包3技术标 第四版.md")
	out, err = exp.Execute(ctx, toJSON(t, map[string]any{"proposal": "包3技术标 第四版", "output": outPath, "workspace": dir}))
	mustContain(t, "export", mustExec(t, "export", out, err), "已导出《包3技术标 第四版》", filepath.Join(dir, outPath), "7 个标题节点")
	raw, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(outPath)))
	if err != nil {
		t.Fatal(err)
	}
	md := string(raw)
	mustContain(t, "export 文件", md, "> 方案库导出：包3技术标 第四版（投标技术标 / 2026）", "\n# 第1章 项目实施方案\n", "\n## 1.1 施工总体部署\n", "分东、西两个施工区，先深后浅。", "\n### 4.3.1 危险源清单\n", "| 1 | 边坡失稳 | 分层开挖 |")
	// 非 .md：带 workspace 锚过落点解析，扩展名守卫照样拦（V4 同一断言）。
	if _, err := exp.Execute(ctx, toJSON(t, map[string]any{"proposal": "包3技术标 第四版", "output": "x.docx", "workspace": dir})); err == nil {
		t.Fatal("export 非 .md 应报错")
	}
	if _, err := exp.Execute(ctx, toJSON(t, map[string]any{"proposal": "不存在", "output": "a.md", "workspace": dir})); err == nil {
		t.Fatal("export 不存在的方案应报错")
	}
	// V4 的 WritePaths 断言此处移植为注释：V5 ExportTool 无该帮手（见文件头）。

	// 删除。V4 直接删除 → V5 未带 confirm 先给预演（钉住闸行为），confirm:true 才删。
	out, err = del.Execute(ctx, toJSON(t, map[string]any{"proposal": "包3技术标 第四版", "reason": "录错"}))
	mustContain(t, "delete 预演", mustExec(t, "delete 预演", out, err), "【V5 写入闸】", "**将删除**: 《包3技术标 第四版》", "不可恢复", "confirm=true")
	out, err = del.Execute(ctx, toJSON(t, map[string]any{"proposal": "包3技术标 第四版", "reason": "录错", "confirm": true}))
	mustContain(t, "delete", mustExec(t, "delete", out, err), "已从方案库删除《包3技术标 第四版》", "7 个标题节点", "方案库现有 0 份")
	if _, err := del.Execute(ctx, toJSON(t, map[string]any{"proposal": "包3技术标 第四版"})); err == nil {
		t.Fatal("delete 不存在的方案应报错")
	}
	if _, err := exp.Execute(ctx, toJSON(t, map[string]any{"output": "a.md", "workspace": dir})); err == nil {
		t.Fatal("export 缺 proposal 应报错")
	}
}

func TestProposalExportCopiesManagedImages(t *testing.T) {
	st := proposalTestEnv(t)
	useFakeModels(t)
	ctx := context.Background()
	var buf bytes.Buffer
	img := image.NewRGBA(image.Rect(0, 0, 2, 2))
	img.Set(0, 0, color.RGBA{R: 255, A: 255})
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "fig.png"), buf.Bytes(), 0o644); err != nil {
		t.Fatal(err)
	}
	save := NewSaveTool(st, dir)
	// confirm:true（V5 写入闸，V4 直接落库）。
	out, err := save.Execute(ctx, toJSON(t, map[string]any{
		"title":   "带图方案",
		"confirm": true,
		"sections": []map[string]any{
			{"level": 1, "title": "一 平面布置", "body": "说明文字。\n\n![平面图](fig.png)\n"},
		},
	}))
	mustContain(t, "save", mustExec(t, "save", out, err), "已托管 1 张")

	// 相对 output 带 workspace 锚（V4 落 workDir → V5 锚口径，落点不变）。
	out, err = NewExportTool(st, dir).Execute(ctx, toJSON(t, map[string]any{"proposal": "带图方案", "output": "导出/带图方案.md", "workspace": dir}))
	msg := mustExec(t, "export", out, err)
	mustContain(t, "export", msg, "图片 1 张存到", filepath.Join(dir, "导出", "带图方案-assets"))
	raw, err := os.ReadFile(filepath.Join(dir, "导出", "带图方案.md"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(raw), "![平面图](带图方案-assets/") || strings.Contains(string(raw), "gaea-asset://") {
		t.Fatalf("导出文件里的图片应改为相对路径：%s", raw)
	}
	entries, err := os.ReadDir(filepath.Join(dir, "导出", "带图方案-assets"))
	if err != nil || len(entries) != 1 {
		t.Fatalf("应落 1 个图片文件：entries=%v err=%v", entries, err)
	}
}
