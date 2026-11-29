package app

// gaea_mnemo.go — 记忆库的进程级单例与引擎接线（2026-11-29 记忆体系从零重建）。
//
// 长期记忆只有一个库：%APPDATA%\gaea\memory\，各板块各占一个目录、互不可见。
// 桌面端在这里持进程级单例并注入各板块引擎（boot.Options.MemoryStore +
// MemoryBoard）；规则文档（AGENTS.md 层级）仍是各板块脑目录里的文件，由
// MemoryUserDir 带给引擎，不搬。
//
// 检索用的本地模型固定 bge-m3 + bge-reranker-v2-m3（阈值按它们校准，见
// mnemo.NewLocal），地址跟随本地引擎（Herdsman）；环境变量可显式改模型名。

import (
	"os"
	"path/filepath"
	"strings"
	"sync"

	gaeaConfig "github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/control"
	"github.com/gaea/gaea/internal/gaea/mnemo"
)

var (
	mnemoMu       sync.Mutex
	mnemoInstance *mnemo.Store
	// mnemoOverride 是测试注入的隔离记忆库（不碰真实用户目录）。
	mnemoOverride *mnemo.Store
)

// SetMnemoStoreForTest 注入隔离的记忆库（测试用）；nil = 恢复按真实环境装配
// （等同 ResetMnemoStoreForTest）。换库时关掉此前缓存的单例——Windows 上索引库
// 句柄不关，测试的临时目录删不掉。
func SetMnemoStoreForTest(st *mnemo.Store) {
	mnemoMu.Lock()
	defer mnemoMu.Unlock()
	if mnemoInstance != nil && mnemoInstance != st {
		_ = mnemoInstance.Close()
	}
	mnemoInstance = nil
	mnemoOverride = st
}

// ResetMnemoStoreForTest 关掉并清掉注入与缓存的单例（测试收尾用）。
func ResetMnemoStoreForTest() { SetMnemoStoreForTest(nil) }

// memoryStore 返回进程级记忆库。第一次调用时按当前环境装配，之后复用；记忆根
// 变了（用户目录换地方，目前只有测试会换）就关掉旧的按新根重开。
// 用户目录解析不了时返回 nil（引擎按「没装配记忆」处理，不落野目录）。
func (a *App) memoryStore() *mnemo.Store {
	mnemoMu.Lock()
	defer mnemoMu.Unlock()
	if mnemoOverride != nil {
		return mnemoOverride
	}
	userDir := strings.TrimSpace(gaeaConfig.MemoryUserDir())
	if userDir == "" {
		return nil
	}
	root := mnemo.RootUnder(userDir)
	if mnemoInstance != nil && !strings.EqualFold(mnemoInstance.Root(), filepath.Clean(root)) {
		_ = mnemoInstance.Close()
		mnemoInstance = nil
	}
	if mnemoInstance != nil {
		return mnemoInstance
	}
	o := a.memoryEngineOptions()
	o.Root = root
	st, err := mnemo.NewLocal(o)
	if err != nil {
		return nil
	}
	mnemoInstance = st
	return st
}

// memoryEngineOptions 算出记忆检索后端的地址与模型：地址跟随本地引擎
// （Herdsman），没有就取 [retrieval] 配置；向量模型可被 [retrieval].embed_model
// 与环境变量改写，精排模型固定（只认环境变量显式改写）。
func (a *App) memoryEngineOptions() mnemo.LocalOptions {
	cfg, err := gaeaConfig.Load()
	base := ""
	if a.engineMgr != nil {
		if eng, ok := a.engineMgr.GetEngine("herdsman"); ok && eng.Enabled && strings.TrimSpace(eng.BaseURL) != "" {
			base = strings.TrimSpace(eng.BaseURL)
		}
	}
	o := mnemo.LocalOptions{
		EmbedBaseURL:  base,
		EmbedModel:    mnemo.DefaultEmbedModel,
		RerankBaseURL: base,
		RerankModel:   mnemo.DefaultRerankModel,
	}
	if err == nil && cfg != nil {
		if o.EmbedBaseURL == "" {
			o.EmbedBaseURL = strings.TrimSpace(cfg.Retrieval.EmbedBaseURL)
		}
		if o.RerankBaseURL == "" {
			o.RerankBaseURL = strings.TrimSpace(cfg.Retrieval.RerankBaseURL)
		}
		if m := strings.TrimSpace(cfg.Retrieval.EmbedModel); m != "" {
			o.EmbedModel = m
		}
	}
	if m := strings.TrimSpace(os.Getenv("HERDSMAN_EMBED_MODEL")); m != "" {
		o.EmbedModel = m
	}
	if m := strings.TrimSpace(os.Getenv("HERDSMAN_RERANK_MODEL")); m != "" {
		o.RerankModel = m
	}
	return o
}

// boardCtrl 返回某个板块的引擎控制器（记忆会话挂在它上面）；引擎未就绪为 nil。
// 聊天与绘梦没有这一套控制器：聊天的记忆会话按角色各持一份（whisper_memory.go），
// 绘梦没有对话引擎。
func boardCtrl(board string) *control.Controller {
	switch board {
	case mnemo.BoardChat, mnemo.BoardHuimeng:
		return nil
	case mnemo.BoardWenxue:
		return wenxueCtrl()
	}
	return gaeaCtrl()
}

// boardWorkspace 返回某个板块当前引擎的工作区路径（空 = 未就绪或无工作区）。
// 优先取引擎记忆会话的归属（与引擎实际看到的范围一致），引擎未就绪时退回
// 板块自己的工作区配置。聊天以角色为工作区，没有唯一的「当前工作区」。
func boardWorkspace(board string) string {
	if board == mnemo.BoardChat {
		return ""
	}
	if c := boardCtrl(board); c != nil {
		if se := c.Memory(); se != nil {
			if ws := se.WorkspaceKey(); ws != "" {
				return mnemoUnslug(ws)
			}
			return ""
		}
	}
	if board == mnemo.BoardWenxue {
		return wenxueWorkspace()
	}
	return gaeaCwd()
}

// mnemoUnslug 由工作区键尽力逆推路径；逆不出就原样返回键。
func mnemoUnslug(key string) string {
	if p, ok := mnemo.UnslugWorkspace(key); ok {
		return p
	}
	return key
}

// memoryChanged 会话中途改了记忆之后调用：刷新该板块引擎的可见集（下一轮召回
// 与按名读立刻看得到），并排一条尾部提示让模型知道这次改动。前缀不动。
func (a *App) memoryChanged(board, note string) {
	if board == mnemo.BoardChat {
		// 聊天没有尾部提示队列：只刷新各角色会话的可见集，下一轮召回看得到。
		chatMemRefresh()
		return
	}
	if c := boardCtrl(board); c != nil {
		c.RefreshMemory()
		c.QueueMemory(note)
	}
}

// memoryRootDir 返回某个板块的目录（展示用）。
func memoryRootDir(st *mnemo.Store, board string) string {
	if st == nil {
		return ""
	}
	return filepath.Join(st.Root(), board)
}
