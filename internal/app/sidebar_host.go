package app

import (
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/gaea/gaea/internal/config"
	"github.com/gaea/gaea/internal/gaea/bootpack"
	"github.com/gaea/gaea/internal/gaea/sidebarhost"
)

// dsh-better-sidebar 官方插件的「宿主半」接线：/sidebar/* 路由挂在 Wails 资产
// 服务上（同源 http://wails.localhost），WebSocket 走回环监听。实现全在
// internal/gaea/sidebarhost（线契约对着上游 src/index.ts 逐方法移植）；这里只做
// 三件事——注入 gaea 的 git 出口、给默认会话根、给偏好落盘位。
//
// 宿主懒建：资产服务收到第一条 /sidebar 请求或前端取宿主信息时才起监听；
// 测试进程不走这两条路。

var (
	sidebarOnce sync.Once
	sidebarInst *sidebarhost.Host
	sidebarErr  error
)

// sidebarGitRunner 把 sidebarhost 的调用档映射到 gaea 既有的 hardened git 出口
// （exec 列表、超时、输出预算、-c 硬化对、clean filter 中和）。git 报「不是仓库」
// 归到 not-repo 码——客户端据此渲染本地化的「不是仓库」文案，而不是当成崩溃。
func sidebarGitRunner(cwd string, kind sidebarhost.GitKind, args []string) (string, error) {
	var out string
	var err error
	switch kind {
	case sidebarhost.GitWrite:
		out, err = gitRunWrite(cwd, args...)
	case sidebarhost.GitStrict:
		out, err = gitRunBudgeted(cwd, 10*time.Second, gitReadBudget, args...)
	default:
		out, err = gitRunAt(cwd, args...)
	}
	if err != nil {
		var ge *gitError
		if errors.As(err, &ge) && strings.Contains(ge.detail, "not a git repository") {
			return "", &sidebarhost.GitError{Code: "not-repo", Message: ge.Error()}
		}
		return "", err
	}
	return out, nil
}

// SidebarHandler 是挂到 assetserver.Options.Handler 的路由面。包级函数
// 而不是 *App 的导出方法：*App 的导出方法都会被绑定生成器算进绑定面。
// 当前两段：/boot/* 开机动画资产包（internal/gaea/bootpack），其余 /sidebar/*
// 官方侧栏宿主。资产服务只把「嵌入资产未命中」的请求送到这里，/boot/* 已随
// 默认资产迁入 go:embed（bootpack/assets），所以换包请求必达。
func SidebarHandler(a *App) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/boot/") {
			a.bootPackHandler().ServeHTTP(w, r)
			return
		}
		host, err := a.sidebarHost()
		if err != nil {
			http.NotFound(w, r)
			return
		}
		host.Handler().ServeHTTP(w, r)
	})
}

var (
	bootPackOnce sync.Once
	bootPackInst *bootpack.Handler
)

// bootPackHandler 懒建开机动画包路由面；store 的激活态读写回调接主配置键。
func (a *App) bootPackHandler() http.Handler {
	bootPackOnce.Do(func() {
		bootPackInst = bootpack.NewHandler(a.bootPackStore(), slog.Default())
	})
	return bootPackInst
}

// bootPackStore 懒建包存储；激活包 id 的读写挂 boot_pack_active 配置键。
func (a *App) bootPackStore() *bootpack.Store {
	storeOnce.Do(func() {
		bootPackStoreInst = bootpack.NewStore(
			filepath.Join(config.DataRoot(), "boot-packs"),
			slog.Default(),
			func() string {
				if a.cfg != nil {
					return a.cfg.BootPackActive
				}
				return ""
			},
			func(id string) error {
				if err := config.Save(config.KeyBootPackActive, id); err != nil {
					return err
				}
				if a.cfg != nil {
					a.cfg.BootPackActive = id
				}
				return nil
			},
		)
	})
	return bootPackStoreInst
}

var (
	storeOnce         sync.Once
	bootPackStoreInst *bootpack.Store
)

// sidebarHost 懒建宿主并启动回环监听；失败只发生一次，之后恒返回同一个错误。
func (a *App) sidebarHost() (*sidebarhost.Host, error) {
	sidebarOnce.Do(func() {
		sidebarSidechats.SetApp(a)
		sidebarEvents.sessions = sidebarSidechats
		sidebarInst, sidebarErr = sidebarhost.New(sidebarhost.Options{
			Assets:   a.distFS,
			Git:      sidebarGitRunner,
			Models:   sidebarModelService{app: a},
			Sidechat: sidebarSidechats,
			// 「变更」页签本轮透镜的数据面：读会话事件日志里的主会话文件读写。
			Events:                sidebarEvents,
			External:              a.sidebarOpenExternal,
			RequireRegisteredRoot: true,
			// 插件偏好是用户数据：跟 whisper_data 同一个用户数据根下的 plugins/。
			SettingsPath: filepath.Join(config.DataRoot(), "plugins", "dsh-better-sidebar", "settings.json"),
			// 页面 origin：Windows 生产壳恒为 http://wails.localhost（wails dev 走
			// Vite 开发服务器，资产服务不在请求链上，本路由不生效）。
			AllowedOrigins: []string{"http://wails.localhost"},
		})
		if sidebarErr != nil {
			slog.Error("dsh-better-sidebar 宿主未就绪（/sidebar 路由不可用）", "error", sidebarErr)
			return
		}
		// 未登记会话的默认根跟随当前办公工作区。
		sidebarInst.SetDefaultRootFunc(gaeaCwd)
		if err := sidebarInst.Listen(); err != nil {
			slog.Warn("dsh-better-sidebar 回环 WebSocket 监听启动失败（文件树实时刷新与推送不可用）", "error", err)
		}
	})
	return sidebarInst, sidebarErr
}

// SidebarHostInfo 是插件传输层要的宿主信息。
type SidebarHostInfo struct {
	// WsBaseUrl 回环 WebSocket 基地址（ws://127.0.0.1:端口），官方产物的
	// /sidebar/ws/* 连到这里。空 = 监听没起来：文件树实时刷新与宿主推送不可用，
	// 其余走 HTTP 的功能照常。
	WsBaseUrl string `json:"wsBaseUrl"`
}

// GaeaSidebarHostInfo 给前端插件的宿主信息。
func (a *App) GaeaSidebarHostInfo() SidebarHostInfo {
	host, err := a.sidebarHost()
	if err != nil {
		return SidebarHostInfo{}
	}
	return SidebarHostInfo{WsBaseUrl: host.WSBaseUrl()}
}

// GaeaSidebarSetSessionRoot 登记一个会话的工作根。插件的会话域功能（文件树、Git、
// HTML 预览的取数基准）按会话 id 取根；没登记的会话退到默认根（当前办公工作区）。
func (a *App) GaeaSidebarSetSessionRoot(sessionID string, root string) error {
	if strings.TrimSpace(sessionID) == "" {
		return errors.New("会话 id 不能为空")
	}
	if strings.TrimSpace(root) == "" {
		return errors.New("工作根不能为空")
	}
	host, err := a.sidebarHost()
	if err != nil {
		return err
	}
	absolute, err := filepath.Abs(root)
	if err != nil {
		return err
	}
	info, err := os.Stat(absolute)
	if err != nil {
		return err
	}
	if !info.IsDir() {
		return fmt.Errorf("工作根不是目录：%s", absolute)
	}
	host.SetSessionRoot(sessionID, absolute)
	return nil
}
