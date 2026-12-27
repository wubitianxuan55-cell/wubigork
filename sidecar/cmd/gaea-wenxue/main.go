// gaea-wenxue-sidecar — Gaea V5 文学旁车（M4.1）。
//
// MCP stdio 服务：把 V4 文学工具族（wenxues 24 件 + md_validate 共 25 件，
// 2026-12-19 对账更新——早先「21 工具」是 V4 移植时的旧数）挂进 DSH 会话
// （serverName=wenxue → 工具 mcp__wenxue__<tool>）。与造价/方案旁车同款形态：
// 每会话一个进程；stdout 是 MCP 通道，日志只写 stderr。
//
// 口径：
//   - 书=文学会话工作区（V5 工作区注册表取代 V4 的「当前书」）：工具全走
//     workRoot（GAEA_WENXUE_WORKDIR → DSH_HOME → cwd），书籍内容零 DB。
//   - 角色库=独立 characterlib.db 只读瘦客户端（同 V4「库只读不回写」红线）；
//     迁移经 -migrate-charlib-from（整库快照 + portraits 目录）。
//   - 25 工具全部确定性零 LLM；book_build 走 M3.4 交付链（confirm 闸），
//     依赖本机 python+LibreOffice（缺则如实报错回落）。
package main

import (
	"context"
	"encoding/json"
	"flag"
	"log"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	_ "modernc.org/sqlite"

	"gaea-sidecar/internal/characterlib"
	"gaea-sidecar/internal/longdocs"
	"gaea-sidecar/internal/memcap"
	"gaea-sidecar/internal/officetools"
	"gaea-sidecar/internal/wenxues"
	"gaea-sidecar/internal/xlog"
)

// logsDirForWenxue 运维日志目录：<数据家>/logs/gaea-wenxue。
func logsDirForWenxue() string {
	home := strings.TrimSpace(os.Getenv("DSH_HOME"))
	if home == "" {
		home, _ = os.Getwd()
	}
	return filepath.Join(home, "logs", "gaea-wenxue")
}

// resolveCharlibPath 角色库路径链：GAEA_WENXUE_CHARLIB_DB →
// $DSH_HOME/storages/gaea-wenxue/characterlib.db。
func resolveCharlibPath() string {
	if p := strings.TrimSpace(os.Getenv("GAEA_WENXUE_CHARLIB_DB")); p != "" {
		return p
	}
	home := strings.TrimSpace(os.Getenv("DSH_HOME"))
	if home == "" {
		return ""
	}
	return filepath.Join(home, "storages", "gaea-wenxue", "characterlib.db")
}

func main() {
	// stdout 是 MCP 通道：全部日志走 stderr。
	log.SetFlags(0)
	log.SetOutput(os.Stderr)
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, nil)))
	memcap.Apply()

	migrateCharlib := flag.String("migrate-charlib-from", "", "把该 V4 角色库（characterlib.db）整库快照迁进目标路径后退出")
	httpAddr := flag.String("http", "", "面板 HTTP 面监听地址（如 127.0.0.1:30968；常驻进程，与 stdio 互斥）")
	flag.Parse()

	// workRoot（书库根）：GAEA_WENXUE_WORKDIR → C:\AI\tuwen（M4.2 用户拍板：
	// 文学新建工作区强制在此根下，方便管理）→ DSH_HOME → cwd。命中 tuwen 时
	// 尽力建目录（多书并存：书=tuwen 的子目录，书内操作给绝对路径）。
	workRoot := strings.TrimSpace(os.Getenv("GAEA_WENXUE_WORKDIR"))
	if workRoot == "" {
		workRoot = `C:\AI\tuwen`
	}
	if err := os.MkdirAll(workRoot, 0o755); err != nil {
		slog.Warn("书库根创建失败，回落 DSH_HOME", "root", workRoot, "error", err)
		if home := strings.TrimSpace(os.Getenv("DSH_HOME")); home != "" {
			workRoot = home
		} else {
			workRoot, _ = os.Getwd()
		}
	}

	if *httpAddr != "" {
		if err := runHTTPWenxue(*httpAddr, workRoot, resolveCharlibPath()); err != nil {
			log.Fatalf("HTTP 面退出: %v", err)
		}
		return
	}

	if *migrateCharlib != "" {
		dst := resolveCharlibPath()
		if dst == "" {
			log.Fatalf("未指定角色库目标路径：用 GAEA_WENXUE_CHARLIB_DB 或设置 DSH_HOME")
		}
		if err := runMigrateCharlib(*migrateCharlib, dst); err != nil {
			log.Fatalf("角色库迁移失败: %v", err)
		}
		return
	}

	wenxues.SetWorkRoot(workRoot)
	// 交付链（longdocs）同锚书目录：book_build 的 OutputPath 校验/缺省落点都要它。
	longdocs.SetWorkRoot(workRoot)
	charlibPath := resolveCharlibPath()
	charLib := characterlib.NewStore(charlibPath)
	if charlibPath == "" {
		slog.Info("characterlib path unset", "charlib", "unavailable")
	} else if charLib.Available() {
		slog.Info("characterlib open (ro)", "db", charlibPath)
	} else {
		slog.Info("characterlib not present yet", "db", charlibPath, "hint", "-migrate-charlib-from")
	}
	wenxues.CharLib = charLib

	srv := mcp.NewServer(&mcp.Implementation{Name: "gaea-wenxue-sidecar", Version: "0.1.0"}, nil)
	callLog := xlog.New(logsDirForWenxue(), "mcp")
	tools := wenxues.WenxueExtraTools()
	for _, t := range tools {
		tool := t
		// 补 MCP 只读注解（2026-12-19 审计）：工具自带 readOnly 口径，此前
		// 没透传给 MCP 层，客户端看不到 ReadOnlyHint。
		srv.AddTool(&mcp.Tool{Name: tool.Name(), Description: tool.Description(), InputSchema: tool.Schema(),
			Annotations: &mcp.ToolAnnotations{ReadOnlyHint: tool.ReadOnly()}},
			func(ctx context.Context, req *mcp.CallToolRequest) (*mcp.CallToolResult, error) {
				start := time.Now()
				var probe struct {
					Action string `json:"action"`
				}
				_ = json.Unmarshal(req.Params.Arguments, &probe)
				out, err := tool.Execute(ctx, req.Params.Arguments)
				callLog.Log(xlog.Entry{Tool: tool.Name(), Action: probe.Action, DurationMS: time.Since(start).Milliseconds(), OK: err == nil, Args: string(req.Params.Arguments)})
				if err != nil {
					return nil, err
				}
				return &mcp.CallToolResult{Content: []mcp.Content{&mcp.TextContent{Text: xlog.WithElapsed(out, time.Since(start))}}}, nil
			})
	}
	// md_validate（2026-12-14，V4 对齐·文档工具族）：多代理并行编章的撞号/跳号/
	// 引用对账/列数/内容保真机检（V4 文学多代理并行场景的实测来源），只读。
	// 书工作区文件给绝对路径（C:\AI\tuwen\<书名>\...）；workRoot 兜底相对路径。
	mdValidateTool := officetools.NewMdValidateTool(workRoot)
	// md_validate 只读（同 officetools 注册口径），补 MCP 只读注解（2026-12-19 审计）。
	srv.AddTool(&mcp.Tool{Name: mdValidateTool.Name(), Description: mdValidateTool.Description(), InputSchema: mdValidateTool.Schema(),
		Annotations: &mcp.ToolAnnotations{ReadOnlyHint: true}},
		func(ctx context.Context, req *mcp.CallToolRequest) (*mcp.CallToolResult, error) {
			start := time.Now()
			var probe struct {
				Action string `json:"action"`
			}
			_ = json.Unmarshal(req.Params.Arguments, &probe)
			out, err := mdValidateTool.Execute(ctx, req.Params.Arguments)
			callLog.Log(xlog.Entry{Tool: mdValidateTool.Name(), Action: probe.Action, DurationMS: time.Since(start).Milliseconds(), OK: err == nil, Args: string(req.Params.Arguments)})
			if err != nil {
				return nil, err
			}
			return &mcp.CallToolResult{Content: []mcp.Content{&mcp.TextContent{Text: xlog.WithElapsed(out, time.Since(start))}}}, nil
		})
	slog.Info("gaea-wenxue-sidecar ready", "workRoot", workRoot, "charlib", charlibPath, "tools", len(tools))
	if err := srv.Run(context.Background(), &mcp.StdioTransport{}); err != nil {
		log.Fatalf("MCP 服务退出: %v", err)
	}
}
