// helpers.go — 文件工具族共享帮手（路径解析 / 编码感知读写 / 错误码）。
//
// 各函数的 V4 来源（内联移植，V5 简报「用到的内联」）：
//   - resolveIn / msysDrivePath：internal/gaea/tool/builtin/confine.go 与
//     bash_delete.go（confine 的 roots 工作区限定不迁——V5 旁车会话工作区锚由
//     路径参数自洽，只保留相对路径锚 workDir 的解析语义）；
//   - readFileEncoded：internal/gaea/tool/builtin/encoding_helpers.go；
//   - codedError：internal/gaea/tool/builtin/errcode.go（U1 蒸馏契约：
//     形态 `Error [CODE]: message`，模型按 code 路由恢复路径）。
package filetools

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

// resolveIn resolves a path relative to workDir if the path is relative.
// workDir defaults to cwd when empty.
func resolveIn(workDir, p string) string {
	// MSYS 盘符挂载形态（/d/foo → D:\foo；2026-11-21 造价门实测 2.2）：write_file
	// 收 /d/... 时 filepath.IsAbs=false，Join 出「工作区\d\...」镜像目录树——
	// bash 壳的路径方言在文件工具侧统一翻译，三个工具三种语义的裂缝在此收口。
	// 非 Windows 宿主 /d/ 是真实绝对路径，不动。
	if runtime.GOOS == "windows" {
		if vol := msysDrivePath(p); vol != "" {
			return vol
		}
		// 正斜杠盘符绝对路径（D:/x/y.md）归一为反斜杠（2026-11-21 沿江反馈
		// P2-11：md_validate 收正斜杠失败、提示语只给反斜杠写法——filepath.IsAbs
		// 认 D:/ 但下游消费方不一，此处统一翻译，两种斜杠都认）。
		if vol := filepath.VolumeName(p); len(vol) == 2 && vol[1] == ':' && strings.Contains(p, "/") {
			return filepath.Clean(filepath.FromSlash(p))
		}
	}
	if workDir == "" || filepath.IsAbs(p) {
		return p
	}
	return filepath.Join(workDir, p)
}

// resolvePath 文件工具族统一的路径入口：POSIX 根锚定路径闸 + resolveIn。
//
// Windows 宿主上 /tmp/... 这类 POSIX 根锚定路径此前只有 write_file 拒（V4
// fb-稚龙-1211 P0#1：被 resolveIn 静默 join 进工作区，并行生产里两个代理各自
// 「清自己的 /tmp」互删草稿），read_file / edit_file / move_file / bash cwd 照样
// 静默解析成「旁车启动根\tmp\…」——2026-12-27 审计实测：edit_file 传
// /tmp/x/g.txt 会改到镜像树里的文件并回报成功。旁车拿不到会话工作区，启动根
// = 宿主仓库根，这种落点尤其危险；闸口收到全族（fail loud，指引给盘符写法）。
// //server/share 形态的 UNC（正斜杠）与 MSYS 盘符挂载（/d/foo）不算 POSIX 根。
func resolvePath(workDir, p string) (string, error) {
	if runtime.GOOS == "windows" && strings.HasPrefix(p, "/") &&
		!strings.HasPrefix(p, "//") && msysDrivePath(p) == "" {
		return "", fmt.Errorf("%s 是 POSIX 根锚定路径，Windows 宿主没有这个根（此前会被静默解析到旁车启动根下，已出过并发互删事故）；传盘符绝对路径（D:/... 或 D:\\...）或工作区相对路径", p)
	}
	return resolveIn(workDir, p), nil
}

// msysDrivePath 识别 MSYS 盘符挂载形态（/d/foo → D:\foo），非该形态返回空串。
func msysDrivePath(p string) string {
	if len(p) < 3 || p[0] != '/' || p[2] != '/' {
		return ""
	}
	c := p[1]
	if !(c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z') {
		return ""
	}
	return strings.ToUpper(string(c)) + ":" + strings.ReplaceAll(p[2:], "/", "\\")
}

// ── Encoding-aware file I/O ────────────────────────────────────────────

// readFileEncoded reads a file and decodes its encoding to UTF-8.
func readFileEncoded(path string) (content string, enc Kind, err error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return "", 0, err
	}
	enc, _ = Detect(b)
	return string(Decode(b, enc)), enc, nil
}

// codedError U1 蒸馏契约：office 域工具错误码，形态 `Error [CODE]: message`，
// 模型按 code 路由恢复路径，不解析自然语言。
func codedError(code, format string, args ...any) error {
	return fmt.Errorf("Error [%s]: %s", code, fmt.Sprintf(format, args...))
}
