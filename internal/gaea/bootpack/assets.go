// assets.go — 内置默认包的嵌入资产（星谷成片 + 海报 + 玻璃 G 标 + 六秒配乐）。
// 原 frontend/public/boot/ 与 public/boot-gaea-launch-6s.wav 迁入此处：资产服务
// 的自定义路由只收「嵌入资产未命中」的 GET，/boot/* 必须不在 dist 里才能被
// 激活包动态接管（main.go 资产服务注释同源结论）。
package bootpack

import (
	"bytes"
	"embed"
	"fmt"
	"io"
	"time"
)

//go:embed assets
var assetsFS embed.FS

// openBuiltin 打开内置包槽位文件。embed 文件支持按需读定位（Range 不整读），
// 万一运行环境裁掉 Seek 再整读兜底——内置四件合计约 8MB，兜底路径可接受。
func openBuiltin(slot string) (io.ReadSeeker, int64, time.Time, func(), error) {
	canonical, ok := builtinFiles[slot]
	if !ok {
		return nil, 0, time.Time{}, nil, fmt.Errorf("未知槽位 %q", slot)
	}
	f, err := assetsFS.Open("assets/" + canonical)
	if err != nil {
		return nil, 0, time.Time{}, nil, err
	}
	if seeker, ok := f.(io.ReadSeeker); ok {
		info, err := f.Stat()
		if err != nil {
			f.Close()
			return nil, 0, time.Time{}, nil, err
		}
		return seeker, info.Size(), time.Time{}, func() { _ = f.Close() }, nil
	}
	data, err := io.ReadAll(f)
	_ = f.Close()
	if err != nil {
		return nil, 0, time.Time{}, nil, err
	}
	return bytes.NewReader(data), int64(len(data)), time.Time{}, func() {}, nil
}
