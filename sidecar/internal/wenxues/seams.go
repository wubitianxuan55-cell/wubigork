package wenxues

// seams.go — 文学 21 工具的宿主缝（V5 旁车新增，非 V4 原文件）。

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand"
	"path/filepath"
	"strings"
	"time"

	"gaea-sidecar/internal/characterlib"
	"gaea-sidecar/internal/longdocs"
)

// Tool 文学工具的最小注册接口（wenxueTool 满足；SpaceTag/CachePaths 装配面
// 方法保留但 V5 旁车无消费方）。
type Tool interface {
	Name() string
	Description() string
	Schema() json.RawMessage
	Execute(ctx context.Context, args json.RawMessage) (string, error)
}

// workRootValue 包级工作区根=当前小说目录（main 启动注入；V4 的「当前书」概念
// 由 V5 工作区承载：文学会话 cwd 即书目录）。
var workRootValue string

func workRoot() string { return workRootValue }

// SetWorkRoot 注入书目录（main 解析 GAEA_WENXUE_WORKDIR 后调用）。
func SetWorkRoot(root string) { workRootValue = root }

// CharLib 角色库只读客户端缝（main 注入；nil=未初始化，工具按 V4 同文案报）。
var CharLib *characterlib.Store

func charlibByID(id string) (*characterlib.Character, error) {
	if CharLib == nil {
		return nil, fmt.Errorf("角色库未初始化")
	}
	c, err := CharLib.Get(strings.TrimSpace(id))
	if err != nil {
		return nil, fmt.Errorf("角色库读取失败: %w", err)
	}
	if c == nil {
		return nil, fmt.Errorf("角色库无 id=%s 的角色", strings.TrimSpace(id))
	}
	return c, nil
}

func charlibByName(name string) (*characterlib.Character, error) {
	if CharLib == nil {
		return nil, fmt.Errorf("角色库未初始化")
	}
	name = strings.TrimSpace(name)
	if name == "" {
		return nil, fmt.Errorf("name 不能为空")
	}
	items, _, err := CharLib.List(name, "", false, 50, 0)
	if err != nil {
		return nil, fmt.Errorf("角色库查询失败: %w", err)
	}
	var exact []characterlib.Character
	for i := range items {
		if strings.EqualFold(strings.TrimSpace(items[i].Name), name) {
			exact = append(exact, items[i])
		}
	}
	switch len(exact) {
	case 1:
		return &exact[0], nil
	case 0:
		if len(items) == 0 {
			return nil, fmt.Errorf("角色库无「%s」——先在角色面板建库卡，或用 wenxue_character_write 从零撰写", name)
		}
		near := make([]string, 0, min(len(items), 5))
		for i, c := range items {
			if i >= 5 {
				break
			}
			near = append(near, c.Name)
		}
		return nil, fmt.Errorf("角色库无同名「%s」，近似命中：%s——可改传 id 精确导入", name, strings.Join(near, "、"))
	default:
		ids := make([]string, 0, len(exact))
		for _, c := range exact {
			ids = append(ids, c.ID)
		}
		return nil, fmt.Errorf("角色库命中多张同名卡（id: %s）——请传 id 精确导入", strings.Join(ids, "、"))
	}
}

// wenxueExportDeliverable 组装交付（V4 App 方法的旁车形态）：走 M3.4 移植的
// longdocs 交付链（create_docx.py 物化 + LibreOffice TOC 两遍法，book_build 与
// longdoc_build 原本同链）。返回（结果, 降级备注, 错误）。
func wenxueExportDeliverable(in ExportDeliverableInput) (ExportDeliverableResult, string, error) {
	return longdocs.ExportDeliverable(in)
}

// 交付链类型与帮手的本地别名（book_build 逐字代码用裸名）。
type (
	ExportDeliverableInput  = longdocs.ExportDeliverableInput
	ExportDeliverableResult = longdocs.ExportDeliverableResult
	ExportTocEntry          = longdocs.ExportTocEntry
)

func docxScriptSupports(script, flag string) bool { return longdocs.DocxScriptSupports(script, flag) }

func wenxueCreateDocxScript() string { return longdocs.FindCreateDocxScript() }

func measureTocEntries(in ExportDeliverableInput,
	export func(ExportDeliverableInput) (ExportDeliverableResult, error),
	resolve func(string) (string, error)) ([]ExportTocEntry, error) {
	return longdocs.MeasureTocEntries(in, export, resolve)
}

// sessionFenceHit 会话件围栏命中判定（V4 builtin.SessionDirFenceRule 同语义）。
func sessionFenceHit(p string) bool {
	lower := strings.ToLower(filepath.ToSlash(p))
	segs := strings.Split(strings.TrimPrefix(lower, "/"), "/")
	for i := 0; i+1 < len(segs); i++ {
		if segs[i] == ".gaea" && segs[i+1] == "sessions" {
			return true
		}
	}
	return false
}

// sessionFenceErr 会话件围栏拒绝（V4 builtin.SessionDirDenied* 的 MCP 裸 error
// 形态；V4 的 Failure 结构化字段在旁车无消费方）。
func sessionFenceErr(op, p string) error {
	return fmt.Errorf("SESSION_DENIED: 会话件围栏拒绝%s %s。.gaea/sessions/ 下是引擎内部事件流（逐行巨大必撞输出预算截断，且写改即污染会话历史）。正文与笔记落工作空间常规目录", op, p)
}

// shortHash 哈希展示截断（V4 office_longdoc_tools.go 同款）。
func shortHash(h string) string {
	if len(h) > 16 {
		return h[:16] + "…"
	}
	return h
}

// randomSuffix 短随机后缀（V4 gaea_data_backup.go 同款；staging 防同秒撞名）。
func randomSuffix(n int) string {
	const chars = "abcdefghijklmnopqrstuvwxyz0123456789"
	b := make([]byte, n)
	rng := rand.New(rand.NewSource(time.Now().UnixNano()))
	for i := range b {
		b[i] = chars[rng.Intn(len(chars))]
	}
	return string(b)
}
