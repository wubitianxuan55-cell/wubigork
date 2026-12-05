package app

import (
	"context"
	"fmt"

	"github.com/gaea/gaea/internal/ai"
	"github.com/gaea/gaea/internal/gaea/sidebarhost"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

type sidebarModelService struct {
	app *App
}

func (s sidebarModelService) Catalog(context.Context) sidebarhost.GitModelCatalog {
	catalog := sidebarhost.GitModelCatalog{
		Providers: []sidebarhost.GitModelProvider{},
		Recent:    []sidebarhost.GitModelRoute{},
	}
	if s.app == nil || s.app.engineMgr == nil {
		return catalog
	}
	models := s.app.GaeaModels()
	catalog.LLM = true
	providerIndex := map[string]int{}
	for _, model := range models {
		if model.Provider == "" || model.Model == "" {
			continue
		}
		index, ok := providerIndex[model.Provider]
		if !ok {
			index = len(catalog.Providers)
			providerIndex[model.Provider] = index
			catalog.Providers = append(catalog.Providers, sidebarhost.GitModelProvider{
				Provider: model.Provider,
				Name:     model.Provider,
				Models:   []sidebarhost.GitModelInfo{},
			})
		}
		name := model.Label
		if name == "" {
			name = model.Model
		}
		catalog.Providers[index].Models = append(catalog.Providers[index].Models, sidebarhost.GitModelInfo{
			ID: model.Model, Name: name,
		})
	}
	if route, ok := s.Current(""); ok {
		catalog.Recent = append(catalog.Recent, route)
		catalog.Default = &route
	}
	return catalog
}

func (s sidebarModelService) Current(_ string) (sidebarhost.GitModelRoute, bool) {
	if s.app == nil {
		return sidebarhost.GitModelRoute{}, false
	}
	provider := s.app.GetActiveEngine()
	model := s.app.GetActiveModel()
	if provider == "" || model == "" {
		return sidebarhost.GitModelRoute{}, false
	}
	return sidebarhost.GitModelRoute{Provider: provider, Model: model}, true
}

func (s sidebarModelService) GenerateCommitMessage(
	ctx context.Context,
	route sidebarhost.GitModelRoute,
	system string,
	user string,
) (string, error) {
	if s.app == nil || s.app.clientRef() == nil {
		return "", fmt.Errorf("AI client is unavailable")
	}
	return s.app.clientRef().ChatSimpleStreamWithOptions(ctx, route.Model, system, user, ai.ChatSimpleOptions{
		EngineID:        route.Provider,
		Feature:         "sidebar-commit",
		MaxTokens:       512,
		Temperature:     0.2,
		DisableThinking: true,
		DisableFailover: true,
	})
}

func (a *App) sidebarOpenExternal(action, target string) error {
	switch action {
	case "reveal":
		return a.GaeaRevealWorkspacePath(target)
	case "url":
		if a.ctx == nil {
			return fmt.Errorf("desktop browser is unavailable")
		}
		runtime.BrowserOpenURL(a.ctx, target)
		return nil
	default:
		return fmt.Errorf("unsupported external action %q", action)
	}
}

// GaeaSidebarSetSessionSubagents 把当前会话的子代理树快照喂给宿主数据面。
// 前端按每次 runs 变化推送；宿主只保留最新快照供 subagents.live 读取。
func (a *App) GaeaSidebarSetSessionSubagents(sessionID, payload string) error {
	host, err := a.sidebarHost()
	if err != nil {
		return err
	}
	return host.SetSessionSubagents(sessionID, payload)
}

// GaeaSidebarPushOpen 把 sidebar_open / 产物树定位动作投递给官方 agent-opens。
func (a *App) GaeaSidebarPushOpen(sessionID, kind, target, title string) error {
	host, err := a.sidebarHost()
	if err != nil {
		return err
	}
	return host.PushAgentOpenForSession(sessionID, kind, target, title)
}

// GaeaSidebarSetSessionContext 登记命名会话对应的板块与磁盘会话路径。
// sidechat/* 只拿到控制器会话 id；父历史 seed、子代理 transcript 和冷恢复
// 都依赖这张映射回到真实 .jsonl。
func (a *App) GaeaSidebarSetSessionContext(sessionID, board, sessionPath, title string) error {
	if sessionID == "" || sessionPath == "" {
		return fmt.Errorf("session id and path are required")
	}
	if sessionDirForPath(sessionPath) == "" {
		return fmt.Errorf("invalid session path")
	}
	sidebarSidechats.RememberSession(sessionID, board, sessionPath, title)
	return nil
}

// GaeaSidebarRemoveSession 在切会话 / 会话消失时注销宿主访问面。
func (a *App) GaeaSidebarRemoveSession(sessionID string) error {
	if sessionID == "" {
		return nil
	}
	host, err := a.sidebarHost()
	if err != nil {
		return err
	}
	host.RemoveSession(sessionID)
	sidebarSidechats.ForgetSession(sessionID)
	return nil
}
