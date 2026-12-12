// gaea-proposal-sidecar — Gaea V5 方案旁车（M3.1）。
//
// MCP stdio 服务：把 V4 方案库域（internal/gaea/proposal 引擎 + 六工具）挂进
// DSH 会话（serverName=gaea-proposal → 工具 mcp__gaea-proposal__<tool>）。
// 与造价旁车同款形态：每会话一个进程；stdout 是 MCP 通道，日志只写 stderr。
//
// 口径：
//   - V5 方案库是 V5 自有数据（照造价域「V5 重新复刻打造、数据迁过来」同款）：
//     读写打开；写只经 proposal_save/update/delete（confirm 写入闸在工具层）。
//   - 检索语义缝未接（SemanticSource=nil）：纯关键词路，与造价 nil 向量同口径；
//     段落切块与向量表随迁移带过来，M5 接 embedding 时自动补齐。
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
	"gaea-sidecar/internal/longdocs"
	"gaea-sidecar/internal/proposal"
	"gaea-sidecar/internal/proposaltools"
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
		if err := runHTTPProposal(*httpAddr, workRoot); err != nil {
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

	dsn := path + "?_busy_timeout=5000&_foreign_keys=ON&_cache_size=-8000"
	dbh, err := sql.Open("sqlite", dsn)
	if err != nil {
		log.Fatalf("打开方案库失败: %v", err)
	}
	const maxConns = 4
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

	srv := mcp.NewServer(&mcp.Implementation{Name: "gaea-proposal-sidecar", Version: "0.1.0"}, nil)
	callLog := xlog.New(logsDirFor(path), "mcp")
	reg := func(name, desc string, schema json.RawMessage, ro bool, run func(ctx context.Context, args json.RawMessage) (string, error)) {
		srv.AddTool(&mcp.Tool{Name: name, Description: desc, InputSchema: schema, Annotations: &mcp.ToolAnnotations{ReadOnlyHint: ro}},
			func(ctx context.Context, req *mcp.CallToolRequest) (*mcp.CallToolResult, error) {
				start := time.Now()
				var probe struct {
					Action string `json:"action"`
				}
				_ = json.Unmarshal(req.Params.Arguments, &probe)
				out, err := run(ctx, req.Params.Arguments)
				callLog.Log(xlog.Entry{Tool: name, Action: probe.Action, DurationMS: time.Since(start).Milliseconds(), OK: err == nil, Args: string(req.Params.Arguments)})
				if err != nil {
					return nil, err
				}
				return &mcp.CallToolResult{Content: []mcp.Content{&mcp.TextContent{Text: out}}}, nil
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
	// 长文三件（M3.4）：清单/组装走 confirm 闸（工具层拒到 confirm），verify 只读；
	// build 的证据卡落会话工作区 journal（actor=session）。
	longdocs.SetWorkRoot(workRoot)
	longdocs.Evidence = evidence.NewRecorder(workRoot, "session")
	manifestTool := longdocs.NewLongdocManifestTool(workRoot)
	reg(manifestTool.Name(), manifestTool.Description(), json.RawMessage(manifestTool.Schema()), false, manifestTool.Execute)
	buildTool := longdocs.NewLongdocBuildTool(workRoot)
	reg(buildTool.Name(), buildTool.Description(), json.RawMessage(buildTool.Schema()), false, buildTool.Execute)
	verifyTool := longdocs.NewLongdocVerifyTool()
	reg(verifyTool.Name(), verifyTool.Description(), json.RawMessage(verifyTool.Schema()), true, verifyTool.Execute)

	slog.Info("gaea-proposal-sidecar ready", "db", path, "schema", version)
	if err := srv.Run(context.Background(), &mcp.StdioTransport{}); err != nil {
		log.Fatalf("MCP 服务退出: %v", err)
	}
	_ = dbh.Close()
}
