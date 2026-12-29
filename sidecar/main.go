// gaea-cost-sidecar — Gaea V5 造价旁车。
//
// MCP stdio 服务：把 V4 的 workcost 工料机数据面挂进 DSH 会话，读写 V5 自有
// 造价库（serverName=gaea-cost → 工具 mcp__gaea-cost__cost_project 等造价域 8 件；另挂
//
//	办公文档族、文件工具族七件与 COM 实时档——2026-12-27 起 COM 可用时共 31 件）。
//
// 口径：
//   - 库读写打开（V5 自有数据，2026-12-12 用户拍板）；不跑迁移，schema 版本
//     不对即拒绝服务（迁移链建库走 -provision / -migrate-from，见 migrate.go）。
//   - 写入一律过 confirm 写入闸（costtools / costlib）并落证据卡（可回滚）。
//   - 检索是混合路：编码精确 → 关键词 → 向量 → 融合 → 精排（internal/workcost）。向量 / 精排
//     的模型依赖惰性读模型中心绑定、引擎按需叫醒（semantic.go，2026-12-26 接线）；没绑定或
//     引擎起不来时自然退化成关键词路，回执里如实注明。
//   - 每个会话一个进程（DSH dsh-mcp-client stdio 默认形态）；stdout 是 MCP
//     通道，日志只准写 stderr。
//
// 配置：库路径 -db → GAEA_COST_DB → $DSH_HOME/storages/gaea-cost/Hephaestus.db
// （见 migrate.go resolveDBPath）。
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

	"gaea-sidecar/internal/costlib"
	"gaea-sidecar/internal/costtools"
	"gaea-sidecar/internal/db"
	"gaea-sidecar/internal/diagtools"
	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/filetools"
	"gaea-sidecar/internal/memcap"
	"gaea-sidecar/internal/officetools"
	"gaea-sidecar/internal/vecindex"
	"gaea-sidecar/internal/workcost"
	"gaea-sidecar/internal/xlog"
)

// logsDirFor 运维日志目录：与库同家（<数据家>/logs/gaea-cost）。
func logsDirFor(dbPath string) string {
	return filepath.Clean(filepath.Join(filepath.Dir(dbPath), "..", "..", "logs", "gaea-cost"))
}

func main() {
	// stdout 是 MCP 通道：全部日志走 stderr。
	log.SetFlags(0)
	log.SetOutput(os.Stderr)
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, nil)))
	memcap.Apply()

	dbPath := flag.String("db", "", "V5 造价库 Hephaestus.db 路径（缺省读 GAEA_COST_DB，再缺省 $DSH_HOME/storages/gaea-cost/）")
	provision := flag.Bool("provision", false, "建库（按迁移链建出全新 schema 后退出）")
	migrateFrom := flag.String("migrate-from", "", "把该源库（V4 Hephaestus.db）的 gf_* 数据迁移进目标库后退出")
	httpAddr := flag.String("http", "", "面板 HTTP 面监听地址（如 127.0.0.1:30966；常驻进程，与 stdio 互斥）")
	flag.Parse()

	// workRoot 提前算（HTTP 面与证据卡共用）：GAEA_COST_WORKDIR → DSH_HOME → cwd。
	workRoot := strings.TrimSpace(os.Getenv("GAEA_COST_WORKDIR"))
	if workRoot == "" {
		workRoot = strings.TrimSpace(os.Getenv("DSH_HOME"))
	}
	if workRoot == "" {
		workRoot, _ = os.Getwd()
	}

	if *httpAddr != "" {
		if err := runHTTP(*httpAddr, *dbPath, workRoot); err != nil {
			log.Fatalf("HTTP 面退出: %v", err)
		}
		return
	}

	path, err := resolveDBPath(*dbPath)
	if err != nil {
		log.Fatalf("%v", err)
	}

	if *migrateFrom != "" {
		if err := runMigrate(*migrateFrom, path); err != nil {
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
		fmt.Printf("V5 造价库已就位: %s\n", path)
		return
	}

	if _, err := os.Stat(path); err != nil {
		log.Fatalf("造价库不存在: %s（先 -provision / -migrate-from 建库，或用 GAEA_COST_DB 指定路径）", path)
	}

	// V5 库是 V5 自有数据（2026-12-12 用户拍板），读写打开：读工具照旧只读，
	// 写只经 cost_project_apply（confirm 写入闸 + 写前硬闸）。DSN 参数对池内
	// 每条连接生效；库文件本身是 WAL（迁移链建库时落定）。2026-12-25 内存批：
	// 页缓存 8MB→2MB/连接、池 4→2（本地单文件库，读工具是小查询，重算与
	// 文档转换走 soffice 子进程不吃这个池）——每进程最高可省约 30MB。
	dsn := path + "?_busy_timeout=5000&_foreign_keys=ON&_cache_size=-2000"
	dbh, err := sql.Open("sqlite", dsn)
	if err != nil {
		log.Fatalf("打开造价库失败: %v", err)
	}
	const maxConns = 2
	dbh.SetMaxOpenConns(maxConns)
	dbh.SetMaxIdleConns(maxConns)

	// schema 版本对表：旁车不迁移，版本不齐就让 V4 先升（fail-closed）。
	var version int
	err = dbh.QueryRow("SELECT COALESCE(CAST(value AS INTEGER),0) FROM schema_meta WHERE key = 'user_version'").Scan(&version)
	if err != nil {
		log.Fatalf("读取 schema 版本失败（不是 Hephaestus.db？）: %v", err)
	}
	if want := db.SchemaVersionCount(); version != want {
		log.Fatalf("造价库 schema 版本不齐: 库=%d 旁车=%d——请先用 V4 应用打开一次完成迁移，再启动旁车", version, want)
	}

	store := workcost.Open(dbh)
	if !store.Available() {
		log.Fatalf("工料机造价库不可用（workcost.Open 后 Available=false）")
	}
	// 混合检索的模型依赖（semantic.go，2026-12-26）：向量索引存在库文件里；embedder / reranker
	// 每次检索按模型中心的现行绑定惰性取；后台索引器把三类条目向量化、写入后增量对账。
	sem := newSemantic(dbh, store)
	sem.run()
	searcher := workcost.NewSearcher(store, vecindex.Open(dbh), sem.embedder, sem.reranker)
	readTool := costtools.NewTool(store, searcher)
	// cost_library 文件参数（import_project 的 path、*_file、template.path）的
	// 解析根：GAEA_COST_WORKDIR → DSH_HOME → 进程 cwd。越界防护圈定在该根内
	// （workRoot 已在 main 顶部解析）。
	libTool := costlib.NewLibraryTool(store, workRoot)
	applyTool := costtools.NewApplyTool(store, workRoot)
	auditTool := costtools.NewAuditTool(store)
	cadTool := costtools.NewCadAskTool(workRoot)
	sessionRec := evidence.NewRecorder(workRoot, "session")
	xlsxApplyTool := officetools.NewXlsxApplyTool(workRoot, sessionRec)
	xlsxRecalcTool := officetools.NewXlsxRecalcTool(workRoot, sessionRec)
	xlsxAuditTool := officetools.NewXlsxAuditTool(workRoot)

	srv := mcp.NewServer(&mcp.Implementation{Name: "gaea-cost-sidecar", Version: "0.6.0"}, nil)
	callLog := xlog.New(logsDirFor(path), "mcp")
	reg := func(name, desc string, schema json.RawMessage, ro bool, run func(ctx context.Context, args json.RawMessage) (string, error)) {
		srv.AddTool(&mcp.Tool{Name: name, Description: desc, InputSchema: schema, Annotations: &mcp.ToolAnnotations{ReadOnlyHint: ro}},
			func(ctx context.Context, req *mcp.CallToolRequest) (*mcp.CallToolResult, error) {
				start := time.Now()
				var probe struct {
					Action string `json:"action"`
				}
				_ = json.Unmarshal(req.Params.Arguments, &probe)
				// 工具体兜底 recover：第三方解析器（go-cad / excelize）遇到畸形文件
				// 可能 panic——不兜底会带走整个会话旁车进程（8 个工具全没）。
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
	reg(readTool.Name(), readTool.Description(), json.RawMessage(readTool.Schema()), true, readTool.Execute)
	reg(applyTool.Name(), applyTool.Description(), json.RawMessage(applyTool.Schema()), false, applyTool.Execute)
	reg(auditTool.Name(), auditTool.Description(), json.RawMessage(auditTool.Schema()), true, auditTool.Execute)
	reg(libTool.Name(), libTool.Description(), json.RawMessage(libTool.Schema()), false, libTool.Execute)
	// ReadOnlyHint 如实标注：cad_ask 落渲染 PNG、xlsx_recalc 原地重写工作簿，都不是只读。
	reg(cadTool.Name(), cadTool.Description(), json.RawMessage(cadTool.Schema()), false, cadTool.Execute)
	reg(xlsxApplyTool.Name(), xlsxApplyTool.Description(), json.RawMessage(xlsxApplyTool.Schema()), false, xlsxApplyTool.Execute)
	reg(xlsxRecalcTool.Name(), xlsxRecalcTool.Description(), json.RawMessage(xlsxRecalcTool.Schema()), false, xlsxRecalcTool.Execute)
	reg(xlsxAuditTool.Name(), xlsxAuditTool.Description(), json.RawMessage(xlsxAuditTool.Schema()), true, xlsxAuditTool.Execute)
	// 统计图（2026-12-29 用户令）：matplotlib 出图，只落工作区文件（可恢复），不闸。
	// 图型带造价语境（量差归因瀑布 / 敏感性 tornado）；与方案 exe 同一 diagtools 包。
	chartTool := diagtools.NewChartGen(workRoot)
	reg(chartTool.Name(), chartTool.Description(), json.RawMessage(chartTool.Schema()), false, chartTool.Execute)

	// 文件工具族（2026-12-27 用户令：造价/方案屏蔽上游 read/edit/write/glob/pwsh
	// 后的替换口——V4 同类工具移植，见 internal/filetools）：read_file（分页/
	// 续读游标/编码保持）、edit_file（三档匹配+最接近候选+replace_all 计数）、
	// write_file、list_files（目录与文件列举，中文路径可靠）、bash（Git Bash 加固）。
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

	// 办公文档族（2026-12-14，V4 对齐·文档工具族整族迁入；与方案旁车同族，
	// 造价侧同样需要 office_generate 测算说明 / docx_apply 报告修订 / 扫描件 OCR）：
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

	slog.Info("gaea-cost-sidecar ready", "db", path, "schema", version)
	if err := srv.Run(context.Background(), &mcp.StdioTransport{}); err != nil {
		log.Fatalf("MCP 服务退出: %v", err)
	}
	_ = dbh.Close()
}
