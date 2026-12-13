// gaea-shell — Gaea 桌面端轻壳（WebView2，参考官方 desktop 的「壳 + Host 分离」思路的极简版）。
//
// 职责只有三件：起一个标题为 Gaea 的原生窗口（图标由 build 阶段嵌进 exe，
// 任务栏/窗口/Alt+Tab 全归 Gaea）；加载启动器传入的带凭据 URL；窗口关闭即退出
// （web 服务是独立进程，由 scripts/start-v5-app.ps1 保障，不随壳退出）。
//
// DataPath 固定在本机数据家旁（runtime 不入库）——WebView2 的本地存储（含
// dsh-boot-video 的片头选择这类 localStorage 偏好）跨启动持久。
//
// 用法：gaea-shell.exe <url>
// 构建见 build.mjs（-H windowsgui 隐藏控制台；go-winres 把 runtime/gaea.ico 嵌进 exe，
// IconId 与 go-winres simply 的图标资源 ID 对应）。
package main

import (
	"os"
	"path/filepath"

	"github.com/jchv/go-webview2"
)

const windowTitle = "Gaea"

func dataPath() string {
	// exe 同级的 runtime/shell-webview-data（exe 在 runtime/bin 下）；
	// 找不到就交由 WebView2 用自己的默认位置。
	if exe, err := os.Executable(); err == nil {
		return filepath.Join(filepath.Dir(filepath.Dir(exe)), "shell-webview-data")
	}
	return ""
}

func main() {
	url := ""
	if len(os.Args) > 1 {
		url = os.Args[1]
	}
	if url == "" {
		url = "http://127.0.0.1:3094/"
	}

	w := webview2.NewWithOptions(webview2.WebViewOptions{
		WindowOptions: webview2.WindowOptions{
			Title:  windowTitle,
			Width:  1440,
			Height: 900,
			Center: true,
			IconId: 1, // go-winres simply 的 RT_ICON 资源 ID（单尺寸 ICO = 1）
		},
		DataPath: dataPath(),
		Debug:    false,
	})
	if w == nil {
		os.Exit(1)
	}
	defer w.Destroy()
	w.SetTitle(windowTitle)
	w.Navigate(url)
	w.Run()
}
