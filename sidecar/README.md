# gaea-sidecar — Gaea V5 造价旁车（Go / MCP stdio）

V4 造价域引擎的 V5 旁车形态：一个 exe，经 MCP stdio 按 `serverName=gaea-cost`
把工具挂进 DSH 会话（工具全名 `mcp__gaea-cost__<tool>`）。系统规划
`docs/gaea-v5-system-plan-2026-12-12.md` §3.10 定的落点。

## M2.1 范围

- `cost_project` 只读统一读口（projects/items/summary/quotas/quota/resources/bills）
- 库**绝对只读**（SQLite `mode=ro`），不跑迁移；schema 版本不对即退出，
  迁移由 V4 应用负责
- 检索：关键词路（向量依赖传 nil，`workcost.NewSearcher` 天然退化）

## 来源与同步规矩

`internal/` 下除 `costtools/` 与 `db/schema_version.go` 外，全部逐字节拷贝自
V4 仓库 `C:\AI\wubigrok`（2026-12-12），仅做机械改动：

1. 导入路径重写 `github.com/gaea/gaea/internal/gaea/X` → `gaea-sidecar/internal/X`
2. 只拷非 `_test.go` 文件；`workcost/testdata`、`retrieval` 包（仅测试引用）未拷

| sidecar 目录 | V4 来源 |
|---|---|
| `internal/db/` | `internal/gaea/db/`（schema 47 版迁移链 + `schema_version.go` 旁车新增） |
| `internal/strutil/` | `internal/gaea/strutil/`（含 embed 的 `output_budget.json`） |
| `internal/vecindex/` | `internal/gaea/vecindex/`（当前未接线，语义检索时启用） |
| `internal/workcost/` | `internal/gaea/workcost/`（领域内核，只依赖 db 句柄） |
| `internal/costtools/` | 移植层：V4 `internal/app/office_cost_tools.go` 的 cost_project + 帮手函数，重接线 `hubWorkcostStore/costSearcher` → 注入的 `store/searcher` |

V4 侧这些文件变更时**人工同步**：重拷 + 重放同样的机械改动 + `costtools/`
逻辑比对。V4 仓库保持只读，V5 不反向改它。

## 配置

| 环境变量 | 含义 | 缺省 |
|---|---|---|
| `GAEA_COST_DB` | Hephaestus.db 路径 | `os.UserConfigDir()/gaea/Hephaestus.db`（同 V4） |
| `-db` 启动参数 | 同上（优先级更高） | — |

## 构建与冒烟

```bash
node sidecar/build.mjs          # go vet + go build → runtime/bin/gaea-cost-sidecar.exe
node scripts/mcp-smoke.mjs         # initialize → tools/list → tools/call projects
node scripts/mcp-smoke.mjs "" '{"action":"summary","project_id":22}'   # 现算汇总
```

## 后续增量

- M2.2：`cost_project_apply` + `cost_audit`（写路径；dry_run 保留；确认卡→MCP 审批）
- M2.3：`cost_library`（~30 actions）与导入链
- M2.4：CAD 解析渲染（cad_ask 拆分形态）
- 语义检索：接入 `vecindex` + embedding 客户端（依赖本地 bge-m3 服务）
