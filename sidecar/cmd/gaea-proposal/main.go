// gaea-proposal-sidecar — Gaea V5 方案旁车（M3.1）。
//
// MCP stdio 服务：把 V4 方案库域（internal/gaea/proposal 引擎 + 方案六件，后续
// 又挂图件四件/长文三件/办公文档族）挂进 DSH 会话（serverName=gaea-proposal →
// 工具 mcp__gaea-proposal__<tool>）。与造价旁车同款形态：每会话一个进程；
// stdout 是 MCP 通道，日志只写 stderr。
//
// 口径：
//   - V5 方案库是 V5 自有数据（照造价域「V5 重新复刻打造、数据迁过来」同款）：
//     读写打开；写只经 proposal_save/update/delete（confirm 写入闸在工具层）。
//   - 检索语义缝已接（2026-12-14 能力消费接线，注释更新 2026-12-19）：模型中心
//     embed/rerank 绑定 → retrieval 客户端 → proposal.Semantic；任一路未绑定
//     = nil = 纯关键词路（如实退化）。
//   - 托管图片根 = <库目录>/proposal-assets（迁移时从 V4 整树拷入）。
//   - schema 版本对表 fail-closed（旁车不迁移；-provision / -migrate-proposal-from
//     负责建库与迁数）。
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	_ "modernc.org/sqlite"

	"gaea-sidecar/internal/db"
	"gaea-sidecar/internal/diagtools"
	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/filetools"
	"gaea-sidecar/internal/longdocs"
	"gaea-sidecar/internal/mcconfig"
	"gaea-sidecar/internal/memcap"
	"gaea-sidecar/internal/officetools"
	"gaea-sidecar/internal/proposal"
	"gaea-sidecar/internal/proposaltools"
	"gaea-sidecar/internal/retrieval"
	"gaea-sidecar/internal/xlog"
)

// logsDirFor 运维日志目录：与库同家（<数据家>/logs/gaea-proposal）。
func logsDirFor(dbPath string) string {
	return filepath.Clean(filepath.Join(filepath.Dir(dbPath), "..", "..", "logs", "gaea-proposal"))
}

func main() {
	// stdout 是 MCP 通道：全部日志走 stderr。
	log.SetFlags(0)
	log.SetOutput(os.Stderr)
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, nil)))
	memcap.Apply()

	dbPath := flag.String("db", "", "V5 方案库 Hephaestus.db 路径（缺省读 GAEA_PROPOSAL_DB，再缺省 $DSH_HOME/storages/gaea-proposal/）")
	provision := flag.Bool("provision", false, "建库（按迁移链建出全新 schema 后退出）")
	migrateFrom := flag.String("migrate-proposal-from", "", "把该源库（V4 Hephaestus.db）的 proposal_* 数据与托管图片迁进目标库后退出")
	httpAddr := flag.String("http", "", "面板 HTTP 面监听地址（如 127.0.0.1:30967；常驻进程，与 stdio 互斥）")
	flag.Parse()

	// workRoot（文件类参数的相对路径兜底根）：GAEA_PROPOSAL_WORKDIR → DSH_HOME → cwd。
	// 与造价同口径：绝对路径直通，相对路径锚 workRoot。
	workRoot := strings.TrimSpace(os.Getenv("GAEA_PROPOSAL_WORKDIR"))
	if workRoot == "" {
		workRoot = strings.TrimSpace(os.Getenv("DSH_HOME"))
	}
	if workRoot == "" {
		workRoot, _ = os.Getwd()
	}

	path, err := resolveProposalDBPath(*dbPath)
	if err != nil {
		log.Fatalf("%v", err)
	}

	if *httpAddr != "" {
		// -db 在面板模式下同样生效（2026-12-19 审计，造价侧同款修复）：此前
		// 面板恒开缺省库，显式 -db 被忽略。
		if err := runHTTPProposal(*httpAddr, path, workRoot); err != nil {
			log.Fatalf("HTTP 面退出: %v", err)
		}
		return
	}

	if *migrateFrom != "" {
		if err := runMigrateProposal(*migrateFrom, path); err != nil {
			log.Fatalf("迁移失败: %v", err)
		}
		return
	}
	if *provision {
		tgt, err := provisionTarget(path)
		if err != nil {
			log.Fatalf("建库失败: %v", err)
		}
		_ = tgt.Close()
		fmt.Printf("V5 方案库已就位: %s\n", path)
		return
	}

	if _, err := os.Stat(path); err != nil {
		log.Fatalf("方案库不存在: %s（先 -provision / -migrate-proposal-from 建库，或用 GAEA_PROPOSAL_DB 指定路径）", path)
	}

	// 2026-12-25 内存批：页缓存 8MB→2MB/连接、池 4→2（本地单文件库，方案
	// 工具是小查询；重算与文档转换走 soffice 子进程不吃这个池），口径与
	// 造价域一致。
	dsn := path + "?_busy_timeout=5000&_foreign_keys=ON&_cache_size=-2000"
	dbh, err := sql.Open("sqlite", dsn)
	if err != nil {
		log.Fatalf("打开方案库失败: %v", err)
	}
	const maxConns = 2
	dbh.SetMaxOpenConns(maxConns)
	dbh.SetMaxIdleConns(maxConns)

	// schema 版本对表：旁车不迁移，版本不齐 fail-closed。
	var version int
	err = dbh.QueryRow("SELECT COALESCE(CAST(value AS INTEGER),0) FROM schema_meta WHERE key = 'user_version'").Scan(&version)
	if err != nil {
		log.Fatalf("读取 schema 版本失败（不是 Hephaestus.db？）: %v", err)
	}
	if want := db.SchemaVersionCount(); version != want {
		log.Fatalf("方案库 schema 版本不齐: 库=%d 旁车=%d——请先 -provision / -migrate-proposal-from 重建", version, want)
	}

	userDir := filepath.Dir(path)
	store, err := proposal.OpenWithAssets(dbh, userDir)
	if err != nil {
		log.Fatalf("方案库不可用: %v", err)
	}

	srv := mcp.NewServer(&mcp.Implementation{Name: "gaea-proposal-sidecar", Version: "0.2.0"}, nil)
	callLog := xlog.New(logsDirFor(path), "mcp")
	reg := func(name, desc string, schema json.RawMessage, ro bool, run func(ctx context.Context, args json.RawMessage) (string, error)) {
		srv.AddTool(&mcp.Tool{Name: name, Description: desc, InputSchema: schema, Annotations: &mcp.ToolAnnotations{ReadOnlyHint: ro}},
			func(ctx context.Context, req *mcp.CallToolRequest) (*mcp.CallToolResult, error) {
				start := time.Now()
				var probe struct {
					Action string `json:"action"`
				}
				_ = json.Unmarshal(req.Params.Arguments, &probe)
				// 工具体兜底 recover（2026-12-19 审计，造价根 main.go 同款）：
				// 第三方解析器（excelize/python 链）遇到畸形文件可能 panic——
				// 不兜底会带走整个会话旁车进程。
				out, callErr := func() (out string, err error) {
					defer func() {
						if r := recover(); r != nil {
							err = fmt.Errorf("工具内部错误（panic 已兜住，旁车仍在）: %v", r)
						}
					}()
					return run(ctx, req.Params.Arguments)
				}()
				errText := ""
				if callErr != nil {
					errText = callErr.Error()
				}
				callLog.Log(xlog.Entry{Tool: name, Action: probe.Action, DurationMS: time.Since(start).Milliseconds(), OK: callErr == nil, Err: errText, Args: string(req.Params.Arguments)})
				if callErr != nil {
					return nil, callErr
				}
				return &mcp.CallToolResult{Content: []mcp.Content{&mcp.TextContent{Text: xlog.WithElapsed(out, time.Since(start))}}}, nil
			})
	}
	saveTool := proposaltools.NewSaveTool(store, workRoot)
	reg(saveTool.Name(), saveTool.Description(), json.RawMessage(saveTool.Schema()), false, saveTool.Execute)
	searchTool := proposaltools.NewSearchTool(store)
	reg(searchTool.Name(), searchTool.Description(), json.RawMessage(searchTool.Schema()), true, searchTool.Execute)
	readTool := proposaltools.NewReadTool(store)
	reg(readTool.Name(), readTool.Description(), json.RawMessage(readTool.Schema()), true, readTool.Execute)
	updateTool := proposaltools.NewUpdateTool(store, workRoot)
	reg(updateTool.Name(), updateTool.Description(), json.RawMessage(updateTool.Schema()), false, updateTool.Execute)
	deleteTool := proposaltools.NewDeleteTool(store)
	reg(deleteTool.Name(), deleteTool.Description(), json.RawMessage(deleteTool.Schema()), false, deleteTool.Execute)
	exportTool := proposaltools.NewExportTool(store, workRoot)
	reg(exportTool.Name(), exportTool.Description(), json.RawMessage(exportTool.Schema()), false, exportTool.Execute)
	// 图件三件（M3.3）：matplotlib 出图，只落工作区文件（可恢复），不闸。
	diagramTool := diagtools.NewDiagramGen(workRoot)
	reg(diagramTool.Name(), diagramTool.Description(), json.RawMessage(diagramTool.Schema()), false, diagramTool.Execute)
	chartTool := diagtools.NewChartGen(workRoot)
	reg(chartTool.Name(), chartTool.Description(), json.RawMessage(chartTool.Schema()), false, chartTool.Execute)
	siteTool := diagtools.NewSitePlan(workRoot)
	reg(siteTool.Name(), siteTool.Description(), json.RawMessage(siteTool.Schema()), false, siteTool.Execute)
	// 地图底图图件（2026-12-14 蒸馏自 dsh-plugin-genui/paseo-plugin-genui 的
	// 高德中文瓦片底图机制）：区位图/多点位分布/交通路线示意。
	mapFigureTool := diagtools.NewMapFigure(workRoot)
	reg(mapFigureTool.Name(), mapFigureTool.Description(), json.RawMessage(mapFigureTool.Schema()), false, mapFigureTool.Execute)
	// 长文三件（M3.4）：清单/组装走 confirm 闸（工具层拒到 confirm），verify 只读；
	// build 的证据卡落会话工作区 journal（actor=session）。
	longdocs.SetWorkRoot(workRoot)
	sessionRec := evidence.NewRecorder(workRoot, "session")
	longdocs.Evidence = sessionRec
	manifestTool := longdocs.NewLongdocManifestTool(workRoot)
	reg(manifestTool.Name(), manifestTool.Description(), json.RawMessage(manifestTool.Schema()), false, manifestTool.Execute)
	buildTool := longdocs.NewLongdocBuildTool(workRoot)
	reg(buildTool.Name(), buildTool.Description(), json.RawMessage(buildTool.Schema()), false, buildTool.Execute)
	verifyTool := longdocs.NewLongdocVerifyTool()
	reg(verifyTool.Name(), verifyTool.Description(), json.RawMessage(verifyTool.Schema()), true, verifyTool.Execute)
	// docx 版式规范化（2027-01-02 反馈批 L3）：既有 docx 初稿 → 样式分离/域可更新
	// 正式排版；识别重排在内嵌脚本，Go 编排两遍法目录；confirm 写入闸在工具层。
	retypesetTool := longdocs.NewDocxRetypesetTool(workRoot)
	reg(retypesetTool.Name(), retypesetTool.Description(), json.RawMessage(retypesetTool.Schema()), retypesetTool.ReadOnly(), retypesetTool.Execute)

	// 方案语义路（2026-12-14 能力消费接线）：模型中心 embed/rerank 绑定
	// （config.json capabilities）→ retrieval 客户端 → proposal.Semantic。
	// 任一路未绑定/引擎缺席 = 缺省 nil = 纯关键词路（如实退化，绑上即亮）。
	proposaltools.SemanticSource = func() *proposal.Semantic {
		sem := &proposal.Semantic{}
		if baseURL, model, _, ok := mcconfig.EngineForCapability("embed"); ok {
			sem.Embed = retrieval.NewEmbedder(baseURL, model)
			sem.Model = model
		}
		if baseURL, model, _, ok := mcconfig.EngineForCapability("rerank"); ok {
			sem.Rerank = retrieval.New(baseURL, model)
		}
		if sem.Embed == nil && sem.Rerank == nil {
			return nil
		}
		return sem
	}

	// 办公文档族（2026-12-14，V4 对齐·文档工具族整族迁入）：无头 OOXML 八件 +
	// COM 实时档七件（probe 过才注册——本机无 Office/WPS 则整族不出现，无头
	// 管线不受影响；证据卡与会话工作区同根）。
	docxApplyTool := officetools.NewDocxApplyTool(workRoot, sessionRec)
	reg(docxApplyTool.Name(), docxApplyTool.Description(), json.RawMessage(docxApplyTool.Schema()), false, docxApplyTool.Execute)
	pptxApplyTool := officetools.NewPptxApplyTool(workRoot, sessionRec)
	reg(pptxApplyTool.Name(), pptxApplyTool.Description(), json.RawMessage(pptxApplyTool.Schema()), false, pptxApplyTool.Execute)
	officeGenTool := officetools.NewOfficeGenerateTool(sessionRec)
	reg(officeGenTool.Name(), officeGenTool.Description(), json.RawMessage(officeGenTool.Schema()), false, officeGenTool.Execute)
	formatConvTool := officetools.NewFormatConvertTool(workRoot)
	reg(formatConvTool.Name(), formatConvTool.Description(), json.RawMessage(formatConvTool.Schema()), false, formatConvTool.Execute)
	docRenderTool := officetools.NewDocRenderTool(workRoot)
	reg(docRenderTool.Name(), docRenderTool.Description(), json.RawMessage(docRenderTool.Schema()), true, docRenderTool.Execute)
	mdValidateTool := officetools.NewMdValidateTool(workRoot)
	reg(mdValidateTool.Name(), mdValidateTool.Description(), json.RawMessage(mdValidateTool.Schema()), true, mdValidateTool.Execute)
	// 图件台账生成/核验（2026-12-26 夜间自进化批 fbmy4gi7fd-0 等四条合并）：章节
	// md 的图题注×图引用逐图对账（存在性/像素/相对路径），并行分章插图核验用。
	figInvTool := officetools.NewFigInventoryTool(workRoot)
	// 只读标注取工具自己的口径（export_dir 会写盘，2027-01-02 起不再钉 true）。
	reg(figInvTool.Name(), figInvTool.Description(), json.RawMessage(figInvTool.Schema()), figInvTool.ReadOnly(), figInvTool.Execute)
	// 文件工具族（2026-12-27 用户令：方案屏蔽上游 read/edit/write/glob/pwsh 后的
	// 替换口——V4 同类工具移植，见 internal/filetools；说明见 persona 文件工具族段）。
	readFileTool := filetools.NewReadFileTool(workRoot)
	reg(readFileTool.Name(), readFileTool.Description(), json.RawMessage(readFileTool.Schema()), true, readFileTool.Execute)
	editFileTool := filetools.NewEditFileTool(workRoot)
	reg(editFileTool.Name(), editFileTool.Description(), json.RawMessage(editFileTool.Schema()), false, editFileTool.Execute)
	writeFileTool := filetools.NewWriteFileTool(workRoot)
	reg(writeFileTool.Name(), writeFileTool.Description(), json.RawMessage(writeFileTool.Schema()), false, writeFileTool.Execute)
	listFilesTool := filetools.NewListFilesTool(workRoot)
	reg(listFilesTool.Name(), listFilesTool.Description(), json.RawMessage(listFilesTool.Schema()), true, listFilesTool.Execute)
	bashTool := filetools.NewBashTool(workRoot)
	fileSearchTool := filetools.NewFileSearchTool(workRoot)
	reg(fileSearchTool.Name(), fileSearchTool.Description(), json.RawMessage(fileSearchTool.Schema()), true, fileSearchTool.Execute)
	moveFileTool := filetools.NewMoveFileTool(workRoot)
	reg(moveFileTool.Name(), moveFileTool.Description(), json.RawMessage(moveFileTool.Schema()), false, moveFileTool.Execute)
	reg(bashTool.Name(), bashTool.Description(), json.RawMessage(bashTool.Schema()), false, bashTool.Execute)
	ocrTool := officetools.NewOcrTool(workRoot)
	reg(ocrTool.Name(), ocrTool.Description(), json.RawMessage(ocrTool.Schema()), true, ocrTool.Execute)
	visionTool := officetools.NewVisionTool(workRoot)
	reg(visionTool.Name(), visionTool.Description(), json.RawMessage(visionTool.Schema()), true, visionTool.Execute)
	officeBatchTool := officetools.NewOfficeBatchTool(workRoot)
	reg(officeBatchTool.Name(), officeBatchTool.Description(), json.RawMessage(officeBatchTool.Schema()), false, officeBatchTool.Execute)
	if officetools.OfficeComAvailable() {
		officetools.SetOfficeComWorkRoot(workRoot)
		officetools.SetOfficeComEvidence(sessionRec)
		comOpen := &officetools.OfficeComOpenTool{}
		reg(comOpen.Name(), comOpen.Description(), json.RawMessage(comOpen.Schema()), false, comOpen.Execute)
		comRead := &officetools.OfficeComReadTool{}
		reg(comRead.Name(), comRead.Description(), json.RawMessage(comRead.Schema()), true, comRead.Execute)
		comEdit := &officetools.OfficeComEditTool{}
		reg(comEdit.Name(), comEdit.Description(), json.RawMessage(comEdit.Schema()), false, comEdit.Execute)
		comRender := &officetools.OfficeComRenderTool{}
		reg(comRender.Name(), comRender.Description(), json.RawMessage(comRender.Schema()), true, comRender.Execute)
		comSave := &officetools.OfficeComSaveTool{}
		reg(comSave.Name(), comSave.Description(), json.RawMessage(comSave.Schema()), false, comSave.Execute)
		comClose := &officetools.OfficeComCloseTool{}
		reg(comClose.Name(), comClose.Description(), json.RawMessage(comClose.Schema()), false, comClose.Execute)
		comSel := &officetools.OfficeComSelectionTool{}
		reg(comSel.Name(), comSel.Description(), json.RawMessage(comSel.Schema()), true, comSel.Execute)
		slog.Info("office COM tools registered", "count", 7)
	} else {
		slog.Info("office COM tools skipped (no Office/WPS suite detected)")
	}

	slog.Info("gaea-proposal-sidecar ready", "db", path, "schema", version)
	if err := srv.Run(context.Background(), &mcp.StdioTransport{}); err != nil {
		log.Fatalf("MCP 服务退出: %v", err)
	}
	_ = dbh.Close()
}
