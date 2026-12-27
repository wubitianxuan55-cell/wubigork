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
