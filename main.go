package main

import (
	"embed"
	"fmt"
	"log/slog"
	"os"
	"strings"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/windows"

	"github.com/gaea/gaea/internal/app"
	"github.com/gaea/gaea/internal/httpbridge"
)

//go:embed all:dist
var assets embed.FS

//go:embed all:prompts
var promptTemplates embed.FS

func main() {
	// CLI login 模式：不启动桌面，纯终端 OAuth
	if len(os.Args) >= 2 && os.Args[1] == "login" {
		app.CLILogin()
		return
	}

	// 启动桌面应用
	application := app.New()
	application.SetDistFS(assets)
	application.SetPromptFS(promptTemplates)

	// 网页/移动端调试桥接：设置 GAEA_HTTP_PORT（如 8080）后，浏览器页面
	// 可通过 /api/rpc + /api/stream 驱动同一个 Go 内核，与桌面端完全对齐。
	// 安全（S2-2）：桥接启用一次性 token 鉴权——GAEA_HTTP_TOKEN 未设置时
	// 每次启动自动生成随机 token 并打印在日志，/api/rpc 与 /api/stream
	// 必须携带（Authorization: Bearer / X-Gaea-Token / ?token=），
	// 防止本机浏览器页面（DNS rebinding/CSRF）无授权驱动内核。
	if port := os.Getenv("GAEA_HTTP_PORT"); port != "" {
		addr := "127.0.0.1:" + port
		token := httpbridge.SessionToken(os.Getenv("GAEA_HTTP_TOKEN"))
		go func() {
			slog.Info("HTTP 调试桥接已启动（一次性 token 鉴权）",
				"addr", addr, "token", maskToken(token))
			if err := httpbridge.ServeWithToken(addr, application, token); err != nil {
				slog.Error("HTTP 调试桥接退出", "error", err)
			}
		}()
	}

	// S2-2：WebView2 远程调试默认关闭。GAEA_WEBVIEW_DEBUG=1 只做「渲染器代码完整性
	// 禁用」，**不带** 127.0.0.1:9333 调试口：Wails v2.13 换成 Go WebView2Loader 后，
	// 创建环境时清空 WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS，windows.Options 也没有
	// AdditionalBrowserArgs，端口带不进去（2026-12-09 实测）。真壳取证走诊断口
	// 127.0.0.1:18123（/theme-probe、/sidebar-host-probe，见 internal/app）。
	debugWebView := os.Getenv("GAEA_WEBVIEW_DEBUG") == "1"
	if debugWebView {
		slog.Warn("GAEA_WEBVIEW_DEBUG=1：WebView2 渲染器代码完整性已禁用（仅调试用；本开关不带远程调试端口）")
	}

	// 语音对话麦克风放行（FE6-02 后续根因修）：壳内 WebView2 无
	// PermissionRequested 处理，getUserMedia 权限申请被默认拒绝 → 语音对话
	// 恒「麦克风不可用、未在采集」。追加 Chromium 旗标在本壳内自动放行媒体
	// 设备权限（仅作用本壳 WebView2 页面，本地 UI 无远程内容）。追加不覆盖：
	// 与调试旗标（--remote-debugging-port）或用户自设参数共存，重复启动幂等。
	const micPermFlag = "--use-fake-ui-for-media-stream"
	// 开机仪式音效需要在无用户手势时启动。该旗标只作用于本应用自己的
	// WebView2 页面，不改变系统浏览器；否则 Chromium 会把 AudioContext
	// 保持在 suspended，导致桌面端看起来“有音效开关但完全没声音”。
	const autoplayFlag = "--autoplay-policy=no-user-gesture-required"
	// 注（2026-11-23 取证）：wails v2.13 在 disable-features 非空时（msSmartScreenProtection
	// 恒在，上游无开关）会无条件追加 --remote-debugging-port=9333（恒开 CDP
	// 远程调试口）。曾尝试经本 env 放 --remote-debugging-port=0 反制，但
	// go-webview2 的 env_create.go 在创建环境时清空本变量（Setenv("")），
	// wails 组装的 args 恒覆盖——反制无效，只能接受现状或升/patch 上游
	// （挂拍板池）。攻击面评估：端口只绑本机回环，会话/配置本就是磁盘明文，
	// CDP 边际增量有限。GAEA_WEBVIEW_DEBUG=1 走查依赖同一端口，不受影响。
	extraArgs := os.Getenv("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS")
	addedFlag := false
	for _, flag := range []string{micPermFlag, autoplayFlag} {
		if strings.Contains(extraArgs, flag) {
			continue
		}
		if extraArgs == "" {
			extraArgs = flag
		} else {
			extraArgs += " " + flag
		}
		addedFlag = true
	}
	if addedFlag {
		_ = os.Setenv("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", extraArgs)
		slog.Info("WebView2 媒体权限与启动音效已放行（仅作用于本壳页面）")
	}

	err := wails.Run(&options.App{
		Title:     "gaea · 多功能 AI 助手",
		Width:     1280,
		Height:    800,
		MinWidth:  900,
		MinHeight: 600,
		Windows: &windows.Options{
			WebviewDisableRendererCodeIntegrity: debugWebView,
		},
		// Handler 收 Assets 未命中的 GET 与全部非 GET：/sidebar/* 路由（dsh-better-sidebar
		// 官方插件的宿主契约，实现见 internal/gaea/sidebarhost）挂在这里，静态资产链不变。
		AssetServer: &assetserver.Options{
			Assets:  assets,
			Handler: app.SidebarHandler(application),
		},
		OnStartup:  application.Startup,
		OnShutdown: application.Shutdown,
		// S2-3「App 绑定面拆分」：不再绑定单一 App 对象，改为 12 个板块门面
		// （core/office/memory/cost/model/voice/chat/novel/image/charlib/sin/pantheon），
		// 方法纯委托、逻辑零改动；前端经 gaea/lib/bridge.ts 单点路由。
		Bind: app.NewBindings(application),
	})

	if err != nil {
		fmt.Fprintf(os.Stderr, "启动失败: %v\n", err)
		os.Exit(1)
	}
}

// maskToken 日志脱敏：只保留 token 尾 4 位（如 ***abcd），避免一次性鉴权 token 明文落日志。
func maskToken(tok string) string {
	if len(tok) <= 4 {
		return "***"
	}
	return "***" + tok[len(tok)-4:]
}
